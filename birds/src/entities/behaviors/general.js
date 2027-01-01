// Comportamientos de enemigo — GENERAL (dueño: agente enemies). Familia "Tragacifras".
// Formato y ganchos: entities/behaviors/index.js y docs/EXPANSION_SPEC.md §5.
// `this` = instancia: this.enemy, this.scene, this.api (scene.api), this.cfg (parámetros), this.anims.
//
// Ids (todos configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   patrol    Explorador: entre disparos salta a otra torre o al suelo        cfg {every, minDist, maxDist, minX}
//   armored   Blindado: placa frontal que bloquea golpes de frente             cfg {front:'left'|'right', arc, frontMult, backMult, explosionMult}
//   fast      Veloz: carreras a izquierda/derecha sobre su plataforma          cfg {range, dashes, rest, every, dashMs}
//   giant     Gigante: pisotón al caer o al recibir golpes; débil a bloques    cfg {blockMult, birdMult, fallMult, radius, power}
//   hider     Escurridizo: se resguarda tras un bloque y se asoma a ratos      cfg {hideMs, peekMs, hiddenMult}
//   builder   Constructor: repara bloques al final del turno; reconstruye 1    cfg {radius, amount, rebuild}
//   shielder  Escudero: burbuja de 1 golpe al aliado más cercano               cfg {range, firstDelay}
//   bomber    Explosivo: golpe fuerte → mecha → explosión (y al morir)         cfg {fuseAt, fuseMs, radius, force, damage}
//   flying    Volador: vuela en onda; un golpe lo marea y lo hace caer         cfg {range, amp, speed, phase, knockMs}
//   healer    Médico: onda verde de curación al final del turno                cfg {radius, amount}
//   mage      Mago: muros mágicos (barreras rompibles) que desaparecen con él  cfg {dist, w, h, wallHp, lifeMs, everyTurns, max}
//   thief     Ladrón: guarda monedas del nivel en su saco; al vencerlo vuelven cfg {startCoins, amount, every, bonus}
//   invisible Camuflado: aparece y desaparece; solo recibe daño si se ve       cfg {visibleMs, hiddenMs, hiddenAlpha, threshold}
//   splitter  Multiplicador: al morir se divide en 2 copias (que no se dividen) cfg {copy, copyHp, copyPoints, copyScale}
//   freezer   Congelador: bola de nieve lenta que congela un momento al pájaro cfg {range, chargeMs, ballSpeed, ballLife, freezeMs, resume}
//
// Reglas de diseño (8-9 años): todo se AVISA antes (agacharse, brillo, mecha), las acciones "de turno"
// se hacen con la cámara mirando (onTurnResolved → {waitMs, focusX}) y nada provoca perder la partida.

import AudioManager from '../../core/AudioManager.js';
import { DEPTHS, FONTS, GROUND_Y, WORLD_W, GAME_W } from '../../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;
const GRACE = 1700; // ms de simulación sin acciones (las torres se asientan)

// ---------------------------------------------------------------------------
// Sonidos (sintetizados; mismo motor que la v1)
// ---------------------------------------------------------------------------
const SFX = {
  enemy_hop(k) {
    this.tone({ freq: 300, to: 720, dur: 0.16, type: 'triangle', vol: 0.16 * k });
  },
  enemy_land(k) {
    this.tone({ freq: 180, to: 90, dur: 0.1, type: 'sine', vol: 0.18 * k });
  },
  enemy_clang(k) {
    this.tone({ freq: 1250, dur: 0.35, type: 'square', vol: 0.06 * k });
    this.tone({ freq: 1870, dur: 0.28, type: 'sine', vol: 0.1 * k, delay: 0.005 });
    this.noise({ dur: 0.08, vol: 0.18 * k, filter: 'highpass', freq: 3000 });
  },
  enemy_dash(k) {
    this.noise({ dur: 0.22, vol: 0.12 * k, filter: 'bandpass', freq: 900, to: 2400, q: 2 });
  },
  enemy_stomp(k) {
    this.tone({ freq: 90, to: 38, dur: 0.4, type: 'sine', vol: 0.45 * k });
    this.noise({ dur: 0.35, vol: 0.3 * k, filter: 'lowpass', freq: 500, to: 120 });
  },
  enemy_peek(k) {
    this.tone({ freq: 700, to: 1100, dur: 0.08, type: 'sine', vol: 0.12 * k });
    this.tone({ freq: 1100, to: 900, dur: 0.08, type: 'sine', vol: 0.1 * k, delay: 0.09 });
  },
  enemy_repair(k) {
    for (let i = 0; i < 3; i++) this.tone({ freq: 1500, dur: 0.05, type: 'square', vol: 0.06 * k, delay: i * 0.12 });
    this.tone({ freq: 660, to: 990, dur: 0.25, type: 'triangle', vol: 0.12 * k, delay: 0.36 });
  },
  enemy_shield(k) {
    this.tone({ freq: 400, to: 1200, dur: 0.35, type: 'sine', vol: 0.15 * k });
    this.tone({ freq: 800, to: 1600, dur: 0.3, type: 'triangle', vol: 0.06 * k, delay: 0.05 });
  },
  enemy_shield_pop(k) {
    this.noise({ dur: 0.12, vol: 0.25 * k, filter: 'bandpass', freq: 2500, q: 3 });
    this.tone({ freq: 900, to: 300, dur: 0.15, type: 'sine', vol: 0.15 * k });
  },
  enemy_fuse(k) {
    this.noise({ dur: 0.9, vol: 0.12 * k, filter: 'highpass', freq: 4000 });
    this.tone({ freq: 880, dur: 0.08, type: 'square', vol: 0.05 * k });
    this.tone({ freq: 880, dur: 0.08, type: 'square', vol: 0.05 * k, delay: 0.3 });
    this.tone({ freq: 880, dur: 0.08, type: 'square', vol: 0.05 * k, delay: 0.6 });
  },
  enemy_heal(k) {
    [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'sine', vol: 0.12 * k, delay: i * 0.07 }));
  },
  enemy_magic(k) {
    for (let i = 0; i < 6; i++) this.tone({ freq: 1200 + i * 180, dur: 0.12, type: 'triangle', vol: 0.06 * k, delay: i * 0.04 });
    this.tone({ freq: 200, to: 400, dur: 0.4, type: 'sine', vol: 0.12 * k });
  },
  enemy_steal(k) {
    this.tone({ freq: 1300, to: 900, dur: 0.1, type: 'square', vol: 0.05 * k });
    this.tone({ freq: 500, to: 300, dur: 0.2, type: 'triangle', vol: 0.12 * k, delay: 0.08 });
  },
  enemy_fade(k) {
    this.tone({ freq: 900, to: 450, dur: 0.4, type: 'sine', vol: 0.08 * k });
  },
  enemy_split(k) {
    this.tone({ freq: 500, to: 900, dur: 0.12, type: 'square', vol: 0.07 * k });
    this.tone({ freq: 750, to: 1350, dur: 0.12, type: 'square', vol: 0.07 * k, delay: 0.12 });
  },
  enemy_charge(k) {
    this.tone({ freq: 600, to: 1500, dur: 0.4, type: 'sine', vol: 0.1 * k });
  },
  enemy_iceblast(k) {
    this.noise({ dur: 0.3, vol: 0.15 * k, filter: 'bandpass', freq: 3000, to: 1200, q: 2 });
  },
  enemy_freeze(k) {
    for (let i = 0; i < 5; i++) this.tone({ freq: 2200 + Math.random() * 1800, dur: 0.18, type: 'sine', vol: 0.06 * k, delay: i * 0.03 });
    this.noise({ dur: 0.25, vol: 0.18 * k, filter: 'highpass', freq: 3500 });
  },
};
for (const [name, fn] of Object.entries(SFX)) AudioManager.registerSfx(name, fn);

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------
const settled = (scene) => (scene.physTime || 0) > GRACE;
/** Entre disparos: nadie vuela y el jugador está respondiendo o apuntando */
const betweenShots = (scene, api) => ['QUESTION', 'AIM', 'EXPLAIN'].includes(scene.state) && api.birds().length === 0;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Pide a GameScene un "interludio" con la cámara sobre el enemigo y hace fn cuando llega */
function turnAction(beh, fn, waitMs = 1250) {
  const e = beh.enemy;
  const scene = beh.scene;
  beh.api.after(480, () => {
    if (!e.dead) fn();
  });
  // si actúan varios enemigos en el mismo turno, la cámara se centra en el punto medio de todos
  // (GameScene usa el focusX del primero: el getter lo calcula cuando ya han respondido todos)
  const now = scene.physTime || 0;
  if (!scene.__enTurn || scene.__enTurn.t !== now) scene.__enTurn = { t: now, xs: [] };
  const shared = scene.__enTurn;
  shared.xs.push(e.x);
  return {
    waitMs,
    get focusX() {
      const xs = shared.xs;
      return (Math.min(...xs) + Math.max(...xs)) / 2 - GAME_W / 2;
    },
  };
}
/** ¿Está libre un rectángulo (con ángulo en grados)? Ignora pájaros, sensores y muertos */
function rectFree(scene, x, y, w, h, angleDeg = 0) {
  const a = (angleDeg * Math.PI) / 180;
  const hw = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2;
  const hh = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2;
  const bodies = scene.matter.world.localWorld.bodies.filter((bd) => !bd.isSensor && bd.collisionFilter.mask !== 0);
  const hits = M().Query.region(bodies, { min: { x: x - hw + 2, y: y - hh + 2 }, max: { x: x + hw - 2, y: y + hh - 2 } });
  return !hits.some((bd) => !(bd.mbEntity && (bd.mbEntity.kind === 'bird' || bd.mbEntity.dead)));
}
function sfx(name, opts) {
  AudioManager.play(name, opts);
}

export const helpers = { settled, betweenShots, turnAction, rectFree };

// ---------------------------------------------------------------------------
// Comportamientos
// ---------------------------------------------------------------------------
export default {
  // ===================================================================== EXPLORADOR
  patrol: {
    spawn() {
      const e = this.enemy;
      this.home = { x: e.x, y: e.y };
      this.canHop = true; // un salto entre cada disparo
      this.nextHop = (this.cfg.firstDelay ?? 3200) + Math.random() * 600;
      this.nextLook = 1500;
      this.lookUntil = 0;
    },
    onLaunch() {
      this.canHop = true;
    },
    update(t) {
      const e = this.enemy;
      // mirar con los prismáticos a un lado y a otro
      if (!e.isMoving) {
        if (t > this.nextLook) {
          this.nextLook = t + 2600 + Math.random() * 2200;
          this.lookUntil = t + 900;
          e.sprite.setFlipX(true);
        } else if (this.lookUntil && t > this.lookUntil) {
          this.lookUntil = 0;
          e.sprite.setFlipX(false);
        }
      }
      if (!this.canHop || e.isMoving || t < this.nextHop || !settled(this.scene)) return;
      if (!betweenShots(this.scene, this.api) || !e.isGrounded()) return;
      const spot = this.pickSpot();
      this.nextHop = t + (this.cfg.every ?? 4500);
      if (!spot) return;
      this.canHop = false;
      this.anims.crouch(e, 300);
      this.api.after(300, () => {
        if (e.dead || e.frozen) return;
        e.sprite.setFlipX(spot.x > e.x);
        sfx('enemy_hop');
        const height = Math.max(90, e.y - spot.y + 90);
        e.hopTo(spot.x, spot.y, {
          ms: 700,
          height,
          onDone: () => {
            e.sprite.setFlipX(false);
            sfx('enemy_land');
            this.api.burst('dust', e.x, e.y + e.radius, 8, 0xd7ccc8);
            this.anims.moveSquash(e, 0.25);
          },
        });
      });
    },
    /** Sitios donde puede ponerse de pie: encima de bloques horizontales o en el suelo */
    pickSpot() {
      const e = this.enemy;
      const r = e.radius;
      const minD = this.cfg.minDist ?? 110,
        maxD = this.cfg.maxDist ?? 430,
        minX = this.cfg.minX ?? 700;
      const sup = e.findSupport();
      const spots = [];
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isSensor || b.mover) continue;
        if (Math.abs(Math.sin(2 * b.body.angle)) > 0.2) continue; // solo bloques rectos (0° o 90°)
        const bw = b.body.bounds.max.x - b.body.bounds.min.x;
        if (bw < r * 1.5) continue;
        if (sup && sup.entity === b) continue;
        spots.push({ x: b.x, y: b.body.bounds.min.y - r - 2 });
      }
      for (const dx of [-300, -180, 180, 300]) spots.push({ x: this.home.x + dx, y: GROUND_Y - r - 2, ground: true });
      const ok = spots.filter((s) => {
        const d = Math.abs(s.x - e.x);
        return d >= minD && d <= maxD && s.x >= minX && s.x <= WORLD_W - 80 && s.y > 120 && e.isSpotFree(s.x, s.y, r * 0.95);
      });
      if (!ok.length) return null;
      // prefiere las torres (más divertido) y, entre ellas, una al azar
      const towers = ok.filter((s) => !s.ground);
      const list = towers.length ? towers : ok;
      return list[Math.floor(Math.random() * list.length)];
    },
  },

  // ===================================================================== BLINDADO
  armored: {
    onDamage(amount, source, point) {
      const e = this.enemy;
      if (!source) return amount;
      if (source.type === 'explosion') {
        if (amount >= 3) e.bark('¡Buum!', '#FFAB40');
        return amount * (this.cfg.explosionMult ?? 1.5);
      }
      if (source.type !== 'bird' && source.type !== 'impact') return amount; // matemáticas, mecánicas, jefes
      if (!point) return amount;
      const front = this.cfg.front === 'right' ? 0 : Math.PI;
      const a = Math.atan2(point.y - e.y, point.x - e.x) - e.body.angle;
      const diff = Math.abs(Phaser.Math.Angle.Wrap(a - front));
      if (diff <= (this.cfg.arc ?? 1.1)) {
        // ¡clang! la placa frontal se lo traga casi todo
        if (amount >= 3) {
          this.api.burst('spark', point.x, point.y, 10, 0xfff59d);
          sfx('enemy_clang', { minGap: 0.15 });
          e.bark('¡Clang!', '#ECEFF1', 500);
          this.anims.shake(e, 220, 3);
        }
        return amount * (this.cfg.frontMult ?? 0.12);
      }
      if (amount >= 3) e.bark(point.y < e.y - e.radius * 0.4 ? '¡Por arriba!' : '¡Por detrás!', '#FFD54F', 900, 24);
      return amount * (this.cfg.backMult ?? 1.25);
    },
  },

  // ===================================================================== VELOZ
  fast: {
    spawn() {
      this.home = { x: this.enemy.x };
      this.dir = -1;
      this.count = 0;
      this.next = 2000;
    },
    update(t) {
      const e = this.enemy;
      if (e.isMoving || t < this.next || !settled(this.scene)) return;
      if (!e.isGrounded()) {
        this.next = t + 300;
        return;
      }
      if (this.count >= (this.cfg.dashes ?? 3)) {
        // descanso: jadea, se puede apuntar con calma
        this.count = 0;
        this.next = t + (this.cfg.rest ?? 2200);
        e.bark('¡Uf, uf!', '#B3E5FC', 0, 22);
        this.anims.shake(e, 500, 1.5);
        return;
      }
      const sup = e.findSupport();
      const r = e.radius;
      const range = this.cfg.range ?? 150;
      let lo = this.home.x - range,
        hi = this.home.x + range;
      if (sup && !sup.ground) {
        lo = Math.max(lo, sup.minX + r * 0.8);
        hi = Math.min(hi, sup.maxX - r * 0.8);
      }
      const tryDir = (dir) => {
        const target = Phaser.Math.Clamp(e.x + dir * (80 + Math.random() * 80), lo, hi);
        if (Math.abs(target - e.x) < 30) return null;
        const steps = Math.ceil(Math.abs(target - e.x) / (r * 0.7));
        for (let i = 1; i <= steps; i++) {
          const x = e.x + ((target - e.x) * i) / steps;
          if (!e.isSpotFree(x, e.y - 3, r * 0.9)) return null;
        }
        return target;
      };
      let target = tryDir(this.dir);
      if (target == null) {
        this.dir *= -1;
        target = tryDir(this.dir);
      }
      this.next = t + (this.cfg.every ?? 950);
      if (target == null) return;
      e.sprite.setFlipX(target > e.x);
      sfx('enemy_dash', { minGap: 0.2 });
      this.api.burst('dust', e.x - this.dir * r * 0.6, e.y + r * 0.8, 6, 0xe1bee7);
      e.slideTo(target, { ms: this.cfg.dashMs ?? 380, onDone: () => e.sprite.setFlipX(false) });
      this.dir *= -1;
      this.count++;
    },
  },

  // ===================================================================== GIGANTE
  giant: {
    spawn() {
      this.lastStomp = -9999;
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (!source) return amount;
      if (source.type === 'impact') {
        const o = source.entity;
        // ¿le ha caído un bloque ENCIMA (débil) o es él quien ha caído (casi no le hace nada)?
        const blockFell = o && o.kind === 'block' && o.body && o.y < e.y - e.radius * 0.2 && o.body.speed >= e.body.speed * 0.7;
        if (blockFell) {
          const k = this.cfg.blockMult ?? 3;
          if (amount * k >= 6) e.bark('¡Pum! ¡Eso duele!', '#FFD54F', 800, 24);
          return amount * k;
        }
        if (!o || o.kind === 'block' || o.kind === 'ground') return amount * (this.cfg.fallMult ?? 0.1); // su propia caída
        return amount;
      }
      if (source.type === 'bird') return amount * (this.cfg.birdMult ?? 0.6);
      return amount;
    },
    onHit(other, vRel) {
      const e = this.enemy;
      if (!settled(this.scene) || e.dead) return;
      const falling = e.body.velocity.y > 2.2;
      if ((other.kind === 'ground' || other.kind === 'block') && falling && vRel > 2.8) this.api.defer(() => this.stomp(0.8));
      else if (other.kind === 'bird' && vRel > 4) this.api.after(260, () => this.stomp(1));
    },
    stomp(power = 1) {
      const e = this.enemy;
      const t = this.api.time;
      if (e.dead || e.frozen || t - this.lastStomp < 1100) return;
      this.lastStomp = t;
      this.anims.jumpUp(e, 18, 260);
      this.api.after(250, () => {
        if (e.dead) return;
        const R = this.cfg.radius ?? 260;
        sfx('enemy_stomp');
        this.api.shake(260, 0.01);
        this.anims.pulse(this.scene, e.x, e.y + e.radius, R, 0xbcaaa4, 600);
        this.api.burst('dust', e.x, e.y + e.radius, 16, 0xd7ccc8);
        e.bark('¡PISOTÓN!', '#FFCC80', 0, 30);
        this.scene.destruction.wakeAll();
        // la torre tiembla: pequeño impulso hacia arriba a los bloques cercanos (sin daño directo)
        const Body = M().Body;
        const pw = power * (this.cfg.power ?? 1.3);
        for (const b of this.api.blocksInRadius(e.x, e.y, R)) {
          if (!b.body || b.body.isStatic) continue;
          const f = 1 - Math.min(1, dist(b, e) / R);
          Body.setVelocity(b.body, { x: b.body.velocity.x + (Math.random() - 0.5) * pw * f, y: b.body.velocity.y - pw * f });
          Body.setAngularVelocity(b.body, b.body.angularVelocity + (Math.random() - 0.5) * 0.02 * f);
        }
      });
    },
  },

  // ===================================================================== ESCURRIDIZO
  hider: {
    spawn() {
      this.hidden = false;
      this.next = 1800;
      this.sheltered = false;
      this.baseDepth = this.enemy.sprite.depth;
    },
    update(t) {
      const e = this.enemy;
      if (!settled(this.scene)) return;
      if (!this.sheltered) {
        this.sheltered = true;
        this.findShelter();
      }
      if (e.isMoving || t < this.next) return;
      if (this.hidden) this.peek(t);
      else this.hide(t);
    },
    /** Busca un bloque a su izquierda (entre él y el tirachinas) y se pega detrás */
    findShelter() {
      const e = this.enemy;
      const r = e.radius;
      const feet = e.y + r;
      let best = null;
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isSensor) continue;
        const bb = b.body.bounds;
        if (Math.abs(bb.max.y - feet) > 14) continue; // apoyado en la misma superficie
        if (bb.max.y - bb.min.y < r * 1.6) continue; // suficientemente alto para taparle
        const tx = bb.max.x + r + 3;
        const d = Math.abs(tx - e.x);
        if (d > 220 || d < 4) continue;
        if (!best || d < best.d) best = { tx, d };
      }
      if (!best) return;
      const steps = Math.ceil(best.d / (r * 0.7));
      for (let i = 1; i <= steps; i++) if (!e.isSpotFree(e.x + ((best.tx - e.x) * i) / steps, e.y - 3, r * 0.9)) return;
      e.sprite.setFlipX(best.tx > e.x);
      e.slideTo(best.tx, { ms: 500, onDone: () => e.sprite.setFlipX(false) });
    },
    hide(t) {
      const e = this.enemy;
      this.hidden = true;
      this.next = t + (this.cfg.hideMs ?? 2600);
      // se agacha en su montón de pelo y se dibuja DETRÁS de los bloques
      e.sprite.setDepth(DEPTHS.blocks - 1);
      this.scene.tweens.add({ targets: e.scaleMul, y: 0.55, duration: 220, ease: 'Quad.easeOut' });
      this.scene.tweens.add({ targets: e, animOffsetY: e.radius * 0.5, visualAlpha: 0.85, duration: 220 });
    },
    peek(t) {
      const e = this.enemy;
      this.hidden = false;
      this.next = t + (this.cfg.peekMs ?? 2200);
      e.sprite.setDepth(this.baseDepth);
      sfx('enemy_peek', { minGap: 0.3 });
      this.scene.tweens.add({ targets: e.scaleMul, y: 1, duration: 200, ease: 'Back.easeOut' });
      this.scene.tweens.add({ targets: e, animOffsetY: 0, visualAlpha: 1, duration: 200 });
      if (Math.random() < 0.5) e.bark('¡Cucú!', '#FFFFFF', 3000, 22);
    },
    onDamage(amount, source) {
      if (this.hidden && !(source && source.type === 'explosion')) {
        if (amount >= 3) this.enemy.bark('¡Escondido!', '#E1BEE7', 900, 22);
        return amount * (this.cfg.hiddenMult ?? 0.35);
      }
      return amount;
    },
  },

  // ===================================================================== CONSTRUCTOR
  builder: {
    spawn() {
      this.broken = [];
      this.rebuilt = this.cfg.rebuild === false;
    },
    onBlockBroken(block) {
      const e = this.enemy;
      if (this.rebuilt || e.dead || !block || !block.def) return;
      if (block.material === 'tnt' || block.def.static || block.def.move || block.def.sensor || block.def.texture === 'fx_barrier') return;
      if (dist(block, e) > (this.cfg.radius ?? 300)) return;
      const angle = ((block.body ? block.body.angle : 0) * 180) / Math.PI;
      this.broken.push({ ...block.def, x: block.x, y: block.y, angle });
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen) return null;
      const R = this.cfg.radius ?? 300;
      const damaged = this.api.blocksInRadius(e.x, e.y, R).filter((b) => b.hp < b.maxHp * 0.97 && !b.invulnerable && !(b.def && b.def.texture === 'fx_barrier'));
      let rebuild = null;
      if (!this.rebuilt) {
        for (let i = this.broken.length - 1; i >= 0; i--) {
          const d = this.broken[i];
          if (rectFree(this.scene, d.x, d.y, d.w, d.h, d.angle)) {
            rebuild = d;
            break;
          }
        }
      }
      if (!damaged.length && !rebuild) return null;
      return turnAction(this, () => {
        sfx('enemy_repair');
        this.anims.lunge(e, -1, 16, 140);
        this.anims.cast(e, 0xffd54f, 600);
        for (const b of damaged) {
          if (b.dead) continue;
          b.repair(b.maxHp * (this.cfg.amount ?? 0.5));
          this.api.burst('spark', b.x, b.y, 8, 0xffe082);
          this.anims.beam(this.scene, e.x, e.y, b.x, b.y, 0xffd54f, 400);
        }
        if (rebuild && !this.rebuilt && rectFree(this.scene, rebuild.x, rebuild.y, rebuild.w, rebuild.h, rebuild.angle)) {
          this.rebuilt = true;
          const def = { ...rebuild };
          delete def.hp;
          this.api.spawnBlock(def, { anim: true });
          this.anims.beam(this.scene, e.x, e.y, rebuild.x, rebuild.y, 0xffd54f, 500);
          e.bark('¡Reconstruido!', '#FFE082', 0, 28);
        } else e.bark('¡Reparado!', '#FFE082', 0, 28);
      });
    },
  },

  // ===================================================================== ESCUDERO
  shielder: {
    spawn() {
      this.target = null;
      this.api.after(this.cfg.firstDelay ?? 2000, () => this.cast());
    },
    candidates() {
      const e = this.enemy;
      const range = this.cfg.range ?? 460;
      return this.api
        .enemies()
        .filter((o) => o !== e && o.kind === 'enemy' && !o.hasShield && typeof o.giveShield === 'function' && dist(o, e) <= range)
        .sort((a, b) => (a.type === e.type) - (b.type === e.type) || dist(a, e) - dist(b, e));
    },
    cast() {
      const e = this.enemy;
      if (e.dead || e.frozen) return false;
      const t = this.candidates()[0];
      if (!t) return false;
      this.target = t;
      this.anims.cast(e, 0x80d8ff, 500);
      this.anims.beam(this.scene, e.x - e.radius, e.y, t.x, t.y, 0x80d8ff, 500);
      sfx('enemy_shield');
      t.giveShield({ hits: 1, by: e });
      this.api.floatText(t.x, t.y - t.radius - 30, '¡Escudo!', { color: '#80D8FF', size: 26 });
      return true;
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen) return null;
      if (this.target && !this.target.dead && this.target.hasShield) return null;
      if (!this.candidates().length) return null;
      return turnAction(this, () => this.cast(), 1100);
    },
    onDeath() {
      const e = this.enemy;
      let n = 0;
      for (const o of this.api.enemies()) {
        if (o.shield && o.shield.by === e) {
          o.breakShield(true);
          n++;
        }
      }
      if (n) this.api.floatText(e.x, e.y - e.radius - 50, '¡Adiós, burbujas!', { color: '#80D8FF', size: 26 });
    },
  },

  // ===================================================================== EXPLOSIVO
  bomber: {
    spawn() {
      this.lit = false;
      this.exploded = false;
      this.nextSpark = 0;
    },
    update(t) {
      const e = this.enemy;
      // chispitas en la mecha (más rápidas con la mecha encendida)
      if (t > this.nextSpark) {
        this.nextSpark = t + (this.lit ? 90 : 420);
        const a = e.body.angle;
        const fx = e.x + Math.sin(a) * e.radius * 1.55 + Math.cos(a) * e.radius * 0.15;
        const fy = e.y - Math.cos(a) * e.radius * 1.55;
        this.api.burst('spark', fx, fy, this.lit ? 3 : 1, 0xffc107);
      }
    },
    onDamage(amount) {
      const e = this.enemy;
      if (!this.lit && settled(this.scene) && amount >= (this.cfg.fuseAt ?? 6) && amount < e.hp) this.light();
      return amount;
    },
    light() {
      const e = this.enemy;
      this.lit = true;
      sfx('enemy_fuse');
      e.bark('¡Mecha encendida!', '#FF8A65', 0, 28);
      const ms = this.cfg.fuseMs ?? 1200;
      this.anims.shake(e, ms, 3);
      // parpadeo rojo de aviso
      let on = false;
      const blink = this.scene.time.addEvent({
        delay: 130,
        repeat: Math.floor(ms / 130),
        callback: () => {
          if (e.dead || !e.sprite.scene) return blink.remove();
          on = !on;
          if (on) e.sprite.setTint(0xff6e6e);
          else e.sprite.clearTint();
        },
      });
      this.api.after(ms, () => {
        if (!e.dead && this.scene.destruction) this.scene.destruction.killEnemy(e);
      });
    },
    onDeath() {
      if (this.exploded) return;
      this.exploded = true;
      const e = this.enemy;
      const x = e.x,
        y = e.y;
      // fuera del paso de física y con un pelín de retardo: reacciones en cadena vistosas
      this.api.after(140, () =>
        this.api.explode(x, y, {
          radius: this.cfg.radius ?? 170,
          force: this.cfg.force ?? 22,
          damage: this.cfg.damage ?? 120,
          source: 'enemy',
          tint: 0xff8a3d,
          tag: { enemy: 'explosive' },
        }),
      );
    },
  },

  // ===================================================================== VOLADOR
  flying: {
    spawn() {
      const e = this.enemy;
      e.body.ignoreGravity = true;
      this.home = { x: e.x, y: e.y };
      this.ph = this.cfg.phase ?? 0;
      this.dir = 1;
      this.mode = 'fly';
    },
    pathPos(ph) {
      const R = this.cfg.range ?? 170,
        A = this.cfg.amp ?? 45;
      return { x: this.home.x + Math.sin(ph) * R, y: this.home.y + Math.sin(ph * 2) * A * 0.6 + Math.sin(ph * 3.3) * A * 0.4 };
    },
    update(t, dt) {
      const e = this.enemy;
      const b = e.body;
      const Body = M().Body;
      e.animOffsetY = Math.sin(t * 0.014) * 3; // aleteo
      if (this.mode === 'knocked') {
        if (t < this.until) return;
        // se recupera y vuelve volando a su ruta (sin chocar mientras sube)
        this.mode = 'return';
        this.ret = { x: e.x, y: e.y, t: 0, mask: b.collisionFilter.mask };
        b.collisionFilter.mask = 0;
        b.ignoreGravity = true;
        e.bark('¡Otra vez arriba!', '#FFFFFF', 0, 22);
      }
      if (this.mode === 'return') {
        const r = this.ret;
        r.t = Math.min(1, r.t + dt / 1000);
        const p = this.pathPos(this.ph);
        const k = 0.5 - 0.5 * Math.cos(Math.PI * r.t);
        Body.setPosition(b, { x: r.x + (p.x - r.x) * k, y: r.y + (p.y - r.y) * k });
        Body.setVelocity(b, { x: 0, y: 0 });
        Body.setAngle(b, b.angle * 0.9);
        if (r.t >= 1) {
          b.collisionFilter.mask = r.mask;
          this.mode = 'fly';
        }
        return;
      }
      const speed = this.cfg.speed ?? 0.0012; // rad/ms
      const nph = this.ph + this.dir * speed * dt;
      const p = this.pathPos(nph);
      if (!e.isSpotFree(p.x, p.y, e.radius * 0.9)) {
        this.dir *= -1; // algo le tapa el camino: da la vuelta
        Body.setVelocity(b, { x: 0, y: 0 });
        return;
      }
      const dx = p.x - b.position.x;
      this.ph = nph;
      Body.setPosition(b, p);
      Body.setVelocity(b, { x: 0, y: 0 });
      Body.setAngle(b, 0);
      Body.setAngularVelocity(b, 0);
      if (Math.abs(dx) > 0.05) e.sprite.setFlipX(dx > 0);
    },
    onHit(other, vRel) {
      const e = this.enemy;
      if (this.mode !== 'fly' || e.dead || !other || other.kind !== 'bird' || vRel < 1.5) return;
      // ¡tocado en el aire! cae mareado un rato
      this.mode = 'knocked';
      const ms = this.cfg.knockMs ?? 1000;
      this.until = this.api.time + ms;
      e.body.ignoreGravity = false;
      e.stun(ms);
    },
  },

  // ===================================================================== MÉDICO
  healer: {
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen) return null;
      const R = this.cfg.radius ?? 300;
      const hurt = this.api.enemiesInRadius(e.x, e.y, R).filter((o) => o !== e && o.kind === 'enemy' && o.hp < o.maxHp - 0.5);
      if (!hurt.length) return null;
      return turnAction(this, () => {
        sfx('enemy_heal');
        this.anims.cast(e, 0x69f0ae, 700);
        this.anims.pulse(this.scene, e.x, e.y, R, 0x69f0ae, 850);
        e.bark('¡Curación!', '#8BFF8B', 0, 28);
        for (const o of hurt) {
          if (o.dead) continue;
          const h = o.heal(Math.max(6, o.maxHp * (this.cfg.amount ?? 0.3)));
          if (h <= 0) continue;
          const cross = this.scene.add.image(o.x, o.y - o.radius, 'fx_en_heal').setDepth(DEPTHS.fx).setScale(0.6);
          this.scene.tweens.add({ targets: cross, y: cross.y - 60, alpha: 0, duration: 900, onComplete: () => cross.destroy() });
          this.api.floatText(o.x, o.y - o.radius - 20, `+${Math.round(h)}`, { color: '#8BFF8B', size: 26 });
          this.api.burst('star', o.x, o.y, 4, 0x8bff8b);
        }
      });
    },
  },

  // ===================================================================== MAGO
  mage: {
    spawn() {
      this.walls = [];
      this.turns = 0;
      this.api.after(this.cfg.firstDelay ?? 2200, () => this.makeWall());
    },
    prune() {
      this.walls = this.walls.filter((w) => w.b && !w.b.dead);
    },
    makeWall() {
      const e = this.enemy;
      if (e.dead || e.frozen) return false;
      this.prune();
      if (this.walls.length >= (this.cfg.max ?? 1)) return false;
      const w = this.cfg.w ?? 26,
        h = this.cfg.h ?? 150;
      const feet = e.y + e.radius;
      for (const off of [0, -40, -80, 40]) {
        const x = e.x - e.radius - (this.cfg.dist ?? 70) + off;
        const y = feet - h / 2 - 2;
        if (y - h / 2 < 60 || !rectFree(this.scene, x, y, w, h)) continue;
        sfx('enemy_magic');
        this.anims.cast(e, 0xb388ff, 600);
        this.anims.beam(this.scene, e.x - e.radius * 0.8, e.y - e.radius * 0.6, x, y, 0xd1b3ff, 500);
        this.api.burst('star', x, y, 10, 0xd1b3ff);
        e.bark('¡Muro mágico!', '#D1B3FF', 0, 28);
        this.api.createBarrier(
          { x, y, w, h, hp: this.cfg.wallHp ?? 60, m: 'stone', texture: 'fx_barrier', static: true, tag: 'mage_wall' },
          { onCreated: (b) => this.walls.push({ b, until: this.api.time + (this.cfg.lifeMs ?? 15000) }) },
        );
        return true;
      }
      return false;
    },
    update(t) {
      for (const w of this.walls) if (!w.b.dead && t > w.until) this.removeWall(w.b);
    },
    onTurnResolved() {
      const e = this.enemy;
      this.turns++;
      if (e.dead || e.frozen) return null;
      this.prune();
      if (this.walls.length || this.turns % (this.cfg.everyTurns ?? 2) !== 0) return null;
      return turnAction(this, () => this.makeWall(), 1200);
    },
    onDeath() {
      for (const w of this.walls) this.removeWall(w.b);
      this.walls = [];
    },
    /** Quita un muro con un brillo (sin puntos: no lo ha roto el jugador) */
    removeWall(b) {
      if (!b || b.dead || b.fading) return;
      b.fading = true;
      this.api.burst('star', b.x, b.y, 12, 0xd1b3ff);
      this.api.burst('spark', b.x, b.y, 10, 0xb388ff);
      this.scene.tweens.add({
        targets: b.sprite,
        alpha: 0,
        scaleX: b.sprite.scaleX * 0.2,
        duration: 260,
        onComplete: () => this.api.defer(() => !b.dead && b.destroy()),
      });
    },
  },

  // ===================================================================== LADRÓN
  thief: {
    spawn() {
      const e = this.enemy;
      this.bag = this.cfg.startCoins ?? 5;
      this.nextSteal = this.cfg.firstDelay ?? 7000;
      // saco con contador de monedas sobre la cabeza
      const s = this.scene;
      this.coinImg = s.add.image(0, 0, 'icon_coin').setDepth(DEPTHS.floatText - 2);
      this.coinImg.setScale(26 / Math.max(1, this.coinImg.width));
      this.label = s.add
        .text(0, 0, String(this.bag), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFE082', stroke: '#4E342E', strokeThickness: 5 })
        .setOrigin(0, 0.5)
        .setDepth(DEPTHS.floatText - 2);
      e.attach(this.coinImg, { dx: -12, dy: -e.radius * 1.55, follow: 'body' });
      e.attach(this.label, { dx: 4, dy: -e.radius * 1.55, follow: 'body' });
    },
    update(t) {
      const e = this.enemy;
      if (!settled(this.scene) || t < this.nextSteal) return;
      this.nextSteal = t + (this.cfg.every ?? 8000);
      const k = this.api.stealCoins(this.cfg.amount ?? 3, e.x, e.y - e.radius * 2.2);
      this.anims.jumpUp(e, 16, 300);
      if (k > 0) {
        sfx('enemy_steal');
        this.bag += k;
        this.label.setText(String(this.bag));
        e.bark('¡Mías!', '#FFE082', 0, 24);
        // moneda que vuela hasta el saco
        const coin = this.scene.add.image(e.x - 160, e.y - 220, 'icon_coin').setDepth(DEPTHS.fx).setScale(0.3);
        this.scene.tweens.add({ targets: coin, x: e.x + e.radius, y: e.y, scale: 0.15, duration: 500, ease: 'Quad.easeIn', onComplete: () => coin.destroy() });
      } else {
        // no hay monedas sueltas: cuenta su botín (animación de aviso)
        this.scene.tweens.add({ targets: this.label, scale: 1.4, duration: 150, yoyo: true });
      }
    },
    onDeath() {
      const e = this.enemy;
      const total = this.bag + (this.cfg.bonus ?? 5);
      const x = e.x,
        y = e.y;
      this.api.addLevelCoins(total, x, y - e.radius - 30);
      // lluvia de monedas
      for (let i = 0; i < Math.min(12, total); i++) {
        const c = this.scene.add.image(x, y, 'icon_coin').setDepth(DEPTHS.fx).setScale(0.22);
        const tx = x + (Math.random() - 0.5) * 220,
          ty = y - 80 - Math.random() * 120;
        this.scene.tweens.add({ targets: c, x: tx, y: ty, duration: 380, ease: 'Quad.easeOut' });
        this.scene.tweens.add({ targets: c, y: ty + 140, alpha: 0, delay: 380, duration: 520, ease: 'Quad.easeIn', onComplete: () => c.destroy() });
      }
      this.api.toast(`¡Recuperas ${total} monedas del ladrón!`, { icon: 'icon_coin', color: 0xffc93c });
    },
  },

  // ===================================================================== CAMUFLADO
  invisible: {
    spawn() {
      this.shown = true;
      this.next = this.cfg.visibleMs ?? 2800;
      this.nextShimmer = 0;
    },
    update(t) {
      const e = this.enemy;
      if (t >= this.next) {
        const fade = 500;
        if (this.shown) {
          this.shown = false;
          this.next = t + fade + (this.cfg.hiddenMs ?? 2400);
          this.anims.fadeTo(e, this.cfg.hiddenAlpha ?? 0.16, fade);
          sfx('enemy_fade', { minGap: 0.3 });
        } else {
          this.shown = true;
          this.next = t + fade + (this.cfg.visibleMs ?? 2800);
          this.anims.fadeTo(e, 1, fade);
        }
      }
      // brillitos mientras está camuflado (pista para encontrarlo)
      if (!this.shown && t > this.nextShimmer) {
        this.nextShimmer = t + 220;
        const a = Math.random() * Math.PI * 2,
          d = Math.random() * e.radius;
        this.api.burst('spark', e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 1, 0xe1f5fe);
      }
    },
    onDamage(amount) {
      const e = this.enemy;
      if (e.visualAlpha < (this.cfg.threshold ?? 0.6)) {
        if (amount >= 3) {
          e.bark('¡Camuflado!', '#E1F5FE', 700, 24);
          this.api.burst('spark', e.x, e.y, 6, 0xe1f5fe);
        }
        return 0;
      }
      return amount;
    },
  },

  // ===================================================================== MULTIPLICADOR
  splitter: {
    spawn() {
      this.bornAt = this.api.time;
      if (this.cfg.copy) this.enemy.bark('×1', '#F3E5FF', 0, 22);
    },
    onDamage(amount, source) {
      // las copias recién nacidas no se hacen daño al caer
      if (this.cfg.copy && this.api.time - this.bornAt < 700 && source && source.type === 'impact') return 0;
      return amount;
    },
    onDeath() {
      if (this.cfg.copy) return;
      const e = this.enemy;
      const x = e.x,
        y = e.y;
      const r2 = Math.max(14, Math.round(e.radius * (this.cfg.copyScale ?? 0.68)));
      sfx('enemy_split');
      this.anims.pulse(this.scene, x, y, e.radius * 3, 0xe1bee7, 500);
      this.api.floatText(x, y - e.radius - 30, '×2', { color: '#F3E5FF', size: 54 });
      for (const s of [-1, 1]) {
        this.api.spawnEnemy(
          {
            type: e.type,
            x: x + s * r2 * 1.15,
            y: y - 4,
            behavior: { id: 'splitter', copy: true },
            data: { radius: r2, hp: this.cfg.copyHp ?? 10, points: this.cfg.copyPoints ?? 3000 },
          },
          { anim: 'pop', onCreated: (c) => M().Body.setVelocity(c.body, { x: s * 1.2, y: -1.4 }) },
        );
      }
    },
  },

  // ===================================================================== CONGELADOR
  freezer: {
    spawn() {
      this.firedFor = null;
      this.ball = null;
      this.charging = false;
    },
    onLaunch() {
      this.firedFor = null;
    },
    update(t, dt) {
      const e = this.enemy;
      if (this.ball) this.stepBall(dt);
      const bird = this.api.currentBird();
      if (!bird || bird.frozen || this.firedFor === bird || this.ball || this.charging) return;
      // solo a un pájaro que se ACERCA por la izquierda y está a tiro
      if (bird.x > e.x + 30 || dist(bird, e) > (this.cfg.range ?? 650)) return;
      this.firedFor = bird;
      this.charging = true;
      this.anims.cast(e, 0x81d4fa, 450);
      sfx('enemy_charge', { minGap: 0.3 });
      this.api.after(this.cfg.chargeMs ?? 420, () => {
        this.charging = false;
        if (!e.dead && !e.frozen) this.shoot(bird);
      });
    },
    shoot(bird) {
      const e = this.enemy;
      if (!bird || bird.state !== 'flying') return;
      const x = e.x - e.radius * 1.1,
        y = e.y + e.radius * 0.1;
      const img = this.scene.add.image(x, y, 'fx_en_iceball').setDepth(DEPTHS.fx).setScale(0.75);
      this.ball = { img, x, y, target: bird, life: this.cfg.ballLife ?? 2200, speed: this.cfg.ballSpeed ?? 560 };
      this.anims.lunge(e, -1, 12, 120);
      sfx('enemy_iceblast');
    },
    stepBall(dt) {
      const b = this.ball;
      const tgt = b.target;
      b.life -= dt;
      if (!tgt || tgt.state !== 'flying' || tgt.frozen || b.life <= 0 || !b.img.scene) return this.endBall(true);
      const dx = tgt.x - b.x,
        dy = tgt.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = (b.speed * dt) / 1000;
      b.x += (dx / d) * step;
      b.y += (dy / d) * step;
      b.img.setPosition(b.x, b.y);
      b.img.rotation += dt * 0.01;
      if (Math.random() < 0.5) this.api.burst('spark', b.x, b.y, 1, 0xb3e5fc);
      if (d < (tgt.radius || 20) + 16) {
        // ¡brrr! se congela un momento y sigue casi a la misma velocidad (nunca injusto)
        if (typeof tgt.freeze === 'function') tgt.freeze(this.cfg.freezeMs ?? 800, { resume: this.cfg.resume ?? 0.85 });
        else this.api.freezeBird(this.cfg.freezeMs ?? 800, tgt);
        sfx('enemy_freeze');
        this.api.burst('spark', b.x, b.y, 14, 0xe1f5fe);
        this.api.floatText(b.x, b.y - 40, '¡Brrr!', { color: '#B3E5FC', size: 30 });
        this.endBall(false);
      }
    },
    endBall(fade) {
      const b = this.ball;
      this.ball = null;
      if (!b || !b.img.scene) return;
      if (fade) this.scene.tweens.add({ targets: b.img, alpha: 0, scale: 0.2, duration: 250, onComplete: () => b.img.destroy() });
      else b.img.destroy();
    },
    onDeath() {
      this.endBall(true);
    },
    destroy() {
      if (this.ball && this.ball.img.scene) this.ball.img.destroy();
      this.ball = null;
    },
  },
};
