// Comportamientos de los enemigos de ENCUENTROS ESPECIALES (3.0, petición §7). Completado por el agente
// enemies-b. Formato en entities/behaviors/index.js. La aparición, la huida, la regla "solo un pájaro
// concreto", el cofre y las recompensas las gestiona systems/EncountersSystem.js; aquí va lo PROPIO de
// cada enemigo:
//   goldenRunner  Gremlin dorado: nervioso, da saltitos a un lado y a otro entre disparos y va soltando
//                 destellos de oro.                                          cfg {range, every}
//   ogreSleepy    Ogro dormilón: duerme (Zzz). El primer golpe mientras duerme hace más daño (x1,5);
//                 se despierta con un pisotón que sacude los bloques cercanos. Débil a los bloques.
//                 cfg {sleepMult, blockMult, stompRadius, stompDamage}
//   chestKeeper   Guardián misterioso: su capa mágica (burbuja morada) para el primer golpe.
//   runeGuard     Gólem del candado: las runas brillan; cuando rebota un pájaro equivocado, tiembla y
//                 suena a piedra (la regla de daño la aplica EncountersSystem.lockToBird).
//   ambushHide    Gremlin emboscado: sale mareado de su escondite y, entre disparos, salta a otro sitio.
//                 cfg {every, maxHops}

import AudioManager from '../../core/AudioManager.js';
import { GROUND_Y, WORLD_W } from '../../config/constants.js';
import { helpers } from './general.js';

const { settled, betweenShots } = helpers;
const sfx = (name, opts) => AudioManager.play(name, opts);

export default {
  // ===================================================================== GREMLIN DORADO
  goldenRunner: {
    spawn() {
      this.home = this.enemy.x;
      this.next = (this.scene.gameTime || 0) + 1600;
      this.dir = Math.random() < 0.5 ? -1 : 1;
    },
    update(t) {
      const e = this.enemy;
      if (e.isMoving || t < this.next || !settled(this.scene) || !betweenShots(this.scene, this.api)) return;
      this.next = t + (this.cfg.every ?? 2100) + Math.random() * 700;
      if (!e.isGrounded()) return;
      const range = this.cfg.range ?? 80;
      let x = e.x + this.dir * (40 + Math.random() * 30);
      if (Math.abs(x - this.home) > range) {
        this.dir *= -1;
        x = e.x + this.dir * 50;
      }
      if (x < 780 || x > WORLD_W - 90 || !e.isSpotFree(x, e.y - 2, e.radius * 0.9)) {
        this.dir *= -1;
        return;
      }
      e.sprite.setFlipX(x > e.x);
      this.api.burst('star', e.x, e.y - e.radius * 0.4, 2, 0xffd54f);
      sfx('eb_gold_step', { minGap: 0.2 });
      e.hopTo(x, e.y, { ms: 340, height: 34, onDone: () => e.sprite.scene && e.sprite.setFlipX(false) });
    },
  },

  // ===================================================================== OGRO DORMILÓN
  ogreSleepy: {
    spawn() {
      this.asleep = true;
      this.nextZ = 0;
      this.stomps = 0;
    },
    update(t) {
      const e = this.enemy;
      if (!this.asleep || t < this.nextZ) return;
      this.nextZ = t + 1500;
      this.api.floatText(e.x + e.radius * 0.6, e.y - e.radius - 18, 'Zzz', { color: '#B3E5FC', size: 30 });
    },
    onDamage(amount, source) {
      let a = amount;
      if (source && source.type === 'impact' && source.entity && source.entity.kind === 'block') a *= this.cfg.blockMult ?? 1.8;
      if (this.asleep && a >= 2) {
        a *= this.cfg.sleepMult ?? 1.5;
        this.wake();
      }
      return a;
    },
    wake() {
      const e = this.enemy;
      this.asleep = false;
      e.bark('¡¿Quién me despierta?!', '#FFCC80', 0, 30);
      this.anims.shake(e, 500, 6);
      this.api.after(520, () => {
        if (e.dead) return;
        this.stomp();
      });
    },
    /** Pisotón (avisado por el temblor): sacude y daña un poco los bloques cercanos */
    stomp() {
      const e = this.enemy;
      const R = this.cfg.stompRadius ?? 230;
      this.stomps++;
      this.anims.jumpUp(e, 40, 300);
      this.api.after(300, () => {
        if (e.dead) return;
        sfx('enemy_stomp');
        this.api.shake(260, 0.01);
        this.anims.pulse(this.scene, e.x, e.y + e.radius * 0.8, R, 0xffcc80, 520);
        this.api.burst('dust', e.x, e.y + e.radius, 18, 0xd7ccc8);
        for (const b of this.api.blocksInRadius(e.x, e.y, R)) this.api.damage(b, this.cfg.stompDamage ?? 22, { type: 'enemy', id: 'ogre' });
        if (this.scene.destruction) this.scene.destruction.wakeAll();
      });
    },
  },

  // ===================================================================== GUARDIÁN MISTERIOSO
  chestKeeper: {
    spawn() {
      const e = this.enemy;
      this.api.after(650, () => {
        if (e.dead) return;
        e.giveShield({ hits: 1, by: e, tint: 0xb388ff });
        this.cloak = 'on';
        sfx('enemy_shield', { minGap: 0.2 });
      });
      this.nextGlow = 0;
    },
    // la capa para el primer GOLPE entero: los rebotes del mismo disparo tampoco le hacen daño
    onHit() {
      if (this.cloak === 'on' && !this.enemy.shield) this.cloak = 'spent';
    },
    onDamage(amount) {
      if (this.cloak === 'on' && !this.enemy.shield) this.cloak = 'spent';
      return this.cloak === 'spent' ? 0 : amount;
    },
    onTurnResolved() {
      if (this.cloak === 'spent') {
        this.cloak = 'off';
        this.enemy.bark('¡Mi capa!', '#D1C4E9');
      }
      return null;
    },
    update(t) {
      // ojos brillantes: un destello de vez en cuando
      if (t < this.nextGlow) return;
      this.nextGlow = t + 2600 + Math.random() * 1500;
      const e = this.enemy;
      this.api.burst('spark', e.x - e.radius * 0.1, e.y - e.radius * 0.35, 2, 0xffee58);
    },
  },

  // ===================================================================== GÓLEM DEL CANDADO
  runeGuard: {
    spawn() {
      this.nextRune = 0;
    },
    update(t) {
      if (t < this.nextRune) return;
      this.nextRune = t + 1400;
      const e = this.enemy;
      this.anims.pulse(this.scene, e.x, e.y, e.radius * 1.5, 0x80d8ff, 700);
    },
    onHit(other, vRel) {
      if (!other || other.kind !== 'bird' || vRel < 2) return;
      const e = this.enemy;
      if (e.runeBirdId && other.id !== e.runeBirdId) {
        sfx('eb_rune_clank', { minGap: 0.15 });
        this.anims.shake(e, 260, 4);
        this.api.burst('spark', e.x - e.radius * 0.5, e.y, 8, 0x80d8ff);
      }
    },
  },

  // ===================================================================== GREMLIN EMBOSCADO
  ambushHide: {
    spawn() {
      const e = this.enemy;
      this.hops = 0;
      this.canHop = false;
      this.api.after(500, () => {
        if (!e.dead) e.stun(1500); // sale mareado: un momento para darle
      });
    },
    onLaunch() {
      this.canHop = true;
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || !this.canHop || this.hops >= (this.cfg.maxHops ?? 2) || !e.isGrounded()) return null;
      const spot = this.pickSpot();
      if (!spot) return null;
      this.canHop = false;
      this.hops++;
      this.anims.crouch(e, 300);
      this.api.after(320, () => {
        if (e.dead) return;
        sfx('enemy_hop');
        e.bark('¡A esconderse!', '#C5E1A5');
        e.hopTo(spot.x, spot.y, {
          ms: 650,
          height: Math.max(90, e.y - spot.y + 90),
          onDone: () => {
            sfx('enemy_land');
            this.api.burst('dust', e.x, e.y + e.radius, 8, 0xa5d6a7);
          },
        });
      });
      return { waitMs: 1200, focusX: Math.max(0, e.x - 640) };
    },
    /** Prefiere esconderse detrás (a la derecha) de un bloque alto; si no, un hueco en el suelo */
    pickSpot() {
      const e = this.enemy;
      const r = e.radius;
      const y = GROUND_Y - r - 2;
      const cands = [];
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isSensor || b.mover) continue;
        const bb = b.body.bounds;
        if (bb.max.y < GROUND_Y - 8 || bb.max.y - bb.min.y < r * 1.6) continue;
        cands.push({ x: bb.max.x + r + 6, y });
      }
      for (const dx of [-260, -170, 170, 260]) cands.push({ x: e.x + dx, y });
      const ok = cands.filter((s) => Math.abs(s.x - e.x) > 90 && Math.abs(s.x - e.x) < 460 && s.x > 800 && s.x < WORLD_W - 90 && e.isSpotFree(s.x, s.y, r * 0.95));
      return ok.length ? ok[0] : null;
    },
  },
};
