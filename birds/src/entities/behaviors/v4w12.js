// Comportamientos de los enemigos del MUNDO 12 «El Universo Legendario» (4.0). Dueño: agente `world12`.
// Formato y ganchos: entities/behaviors/index.js (spawn, update, onDamage, onHit, onDeath, destroy + ganchos del bus).
// `this` = instancia: this.enemy, this.scene, this.api (scene.api), this.cfg (parámetros), this.anims.
//
// Ids (configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   w12Soldier   FORMACIÓN: con otro soldado vivo a menos de `range` px recibe `factor` del daño de golpes   cfg {range=235, factor=0.5}
//   w12Colossus  blindaje (golpes de pájaro × `armor`); cada acierto afloja un tornillo y con `bolts` queda
//                sobrecargado `overTurns` turnos (× `overload`); pisotón avisado cada `every` turnos           cfg {armor=0.35, bolts=3, overTurns=2, overload=1.5, every=2, stompRadius=230}
//   w12Alien     telequinesis: cada `every` turnos levanta `lift` px a un compañero cercano; lo suelta (y se
//                estrella) si golpean o vencen al alienígena o con un acierto a la primera                    cfg {every=2, lift=140, range=430}
//   w12Hunter    vuela; esquiva al primer pájaro que se acerca saltando a otro de sus `spots`; después recarga
//                un turno entero. Un acierto a la primera le atasca el jetpack ese turno                      cfg {spots:[[x, y]…], sense=200}
//   w12Guard     postura 'front' (para los tiros directos) o 'top' (para los que caen de arriba); cambia en
//                cada turno. Golpe en el escudo × `block`; por el hueco × `open`                              cfg {start='front', block=0.15, open=1.25}
//   w12Eater     flota y atrae un poco a los pájaros; cada turno sin recibir golpes se come una estrella
//                (+`grow` de vida, hasta `max`); al caer las suelta (puntos y monedas)                        cfg {max=3, grow=12, pull=0.9, range=210}
//
// Reglas (8-9 años): todo se avisa, ningún enemigo elimina pájaros ni hace perder la partida, y cada uno tiene al
// menos dos formas de vencerlo (una de ellas, acertar las multiplicaciones).

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';
import { helpers } from './general.js';
import { addTrajMod } from '../../systems/mechanics/v4w11.js';
import { pullAccel } from '../../systems/mechanics/v4w12.js';
import { BIRD_FRICTION_AIR } from '../Bird.js';

const M = () => Phaser.Physics.Matter.Matter;
const { turnAction } = helpers;
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};
function img(scene, key, x, y, depth = DEPTHS.enemies - 0.5) {
  PlaceholderFactory.ensure(scene, key);
  return scene.add.image(x, y, key).setDepth(depth);
}
const fit = (im, size) => im.setScale(size / Math.max(im.width, im.height));
const FA = 1 - BIRD_FRICTION_AIR;
const DT2 = (1000 / 60) * (1000 / 60);

/**
 * Pista de un enemigo: una por tipo y partida (aunque haya varios iguales), como mucho dos veces por sesión (en el
 * nivel que lo presenta y en el siguiente) y siempre DESPUÉS de las pistas de las mecánicas del nivel.
 */
const HINT_SHOWN = {};
const hintOnce = (beh, key, text) => {
  const s = beh.scene;
  if (!s.__w12hints || s.__w12hints.sys !== s.systems) s.__w12hints = { sys: s.systems, seen: {} };
  if (s.__w12hints.seen[key]) return;
  s.__w12hints.seen[key] = true;
  if ((HINT_SHOWN[key] || 0) >= 2 && !beh.cfg.hint) return;
  HINT_SHOWN[key] = (HINT_SHOWN[key] || 0) + 1;
  beh.api.after(60, () => beh.api.hint(beh.cfg.hint || text));
};
/** Registro por partida (se rehace solo cuando la escena arranca otra partida) */
const shared = (scene, key, make) => {
  if (!scene[key] || scene[key].sys !== scene.systems) scene[key] = { sys: scene.systems, ...make() };
  return scene[key];
};
const isHit = (amount, source) => amount >= 3 && source && source.type !== 'math';
/** Los que «no ruedan» tienen inercia infinita: un giro (una explosión…) los pondría a rodar como una rueda. Se les quita. */
const noSpin = (e) => {
  if (e.body && e.body.angularVelocity) M().Body.setAngularVelocity(e.body, 0);
};
const fromBird = (source) => !!source && source.type === 'bird';

export default {
  // ===================================================================== SOLDADO ESTELAR
  w12Soldier: {
    spawn() {
      const s = this.scene;
      this.reg = shared(s, '__w12soldiers', () => ({ list: new Set() }));
      this.reg.list.add(this);
      this.g = s.add.graphics().setDepth(DEPTHS.enemies - 0.6);
      this.said = 0;
      this.blocked = 0;
      hintOnce(this, 'soldier', '¡Soldados estelares! Un hilo de estrellas une a los que están juntos: en formación solo reciben la mitad del daño. ¡Sepáralos o usa una explosión!');
    },
    partners() {
      const e = this.enemy;
      const range = this.cfg.range ?? 235;
      const out = [];
      for (const o of this.reg.list) {
        if (o === this || o.enemy.dead || o.enemy.frozen) continue;
        if (Math.hypot(o.enemy.x - e.x, o.enemy.y - e.y) <= range) out.push(o);
      }
      return out;
    },
    inFormation() {
      return !this.enemy.dead && !this.enemy.frozen && !this.enemy.stunned && this.partners().length > 0;
    },
    update(t) {
      const e = this.enemy;
      const g = this.g;
      noSpin(e);
      if (!alive(g)) return;
      g.clear();
      // reposo: marca el paso (un saltito corto y seco cada poco)
      if (!e.isMoving && e.body.speed < 0.4) {
        const k = ((t + e.breathPhase * 300) % 1700) / 260;
        e.animOffsetY = k < 1 ? -Math.sin(k * Math.PI) * 4 : 0;
      }
      if (e.stunned) return;
      // hilo de estrellas hacia cada compañero (lo dibuja el de más a la izquierda de cada pareja)
      for (const o of this.partners()) {
        if (o.enemy.x < e.x || (o.enemy.x === e.x && o.enemy.y < e.y)) continue;
        const ax = e.x;
        const ay = e.y - e.radius * 0.2;
        const bx = o.enemy.x;
        const by = o.enemy.y - o.enemy.radius * 0.2;
        g.lineStyle(3, 0xffe082, 0.28 + 0.14 * Math.sin(t * 0.006));
        g.lineBetween(ax, ay, bx, by);
        const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 46));
        for (let i = 0; i < n; i++) {
          const k = (i + ((t * 0.0006) % 1)) / n;
          g.fillStyle(0xfff59d, 0.85).fillCircle(ax + (bx - ax) * k, ay + (by - ay) * k, 3.5);
        }
      }
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (amount > 3) sfx('w12_soldier_hit', { minGap: 0.2 });
      if (!isHit(amount, source) || source.type === 'explosion' || source.type === 'mechanic') return amount;
      if (!this.inFormation()) return amount;
      this.blocked++;
      const now = this.api.time;
      if (now > this.said) {
        this.said = now + 1500;
        this.api.floatText(e.x, e.y - e.radius - 50, '¡Formación! Mitad de daño', { color: '#FFE082', size: 26 });
      }
      return amount * (this.cfg.factor ?? 0.5);
    },
    onDeath() {
      const e = this.enemy;
      sfx('w12_soldier_down');
      this.api.burst('star', e.x, e.y, 6);
      const left = this.partners();
      this.reg.list.delete(this);
      for (const o of left) if (!o.partners().length) o.enemy.bark('¡Me he quedado solo!', '#FFE082', 0, 26);
    },
    qa() {
      return { formation: this.inFormation(), partners: this.partners().length, blocked: this.blocked };
    },
    destroy() {
      if (this.reg) this.reg.list.delete(this);
      kill(this.g);
    },
  },

  // ===================================================================== ROBOT COLOSAL
  w12Colossus: {
    spawn() {
      const s = this.scene;
      this.max = this.cfg.bolts ?? 3;
      this.bolts = this.max;
      this.over = 0; // turnos de sobrecarga que le quedan
      this.turns = 0;
      this.stomps = 0;
      this.said = 0;
      this.g = s.add.graphics().setDepth(DEPTHS.enemies + 0.4);
      hintOnce(this, 'colossus', '¡Robot colosal! Los golpes rebotan en su blindaje. Cada ACIERTO le afloja un tornillo (mira sus tres luces): sin tornillos se sobrecarga y cae enseguida');
    },
    update(t) {
      const e = this.enemy;
      const g = this.g;
      noSpin(e);
      if (!alive(g)) return;
      g.clear();
      // tres luces sobre la cúpula: verdes = tornillos apretados
      const y = e.y - e.radius * 1.55;
      for (let i = 0; i < this.max; i++) {
        const x = e.x + (i - (this.max - 1) / 2) * 20;
        g.fillStyle(0x2b2d42, 1).fillCircle(x, y, 8);
        const on = i < this.bolts && !this.over;
        g.fillStyle(this.over ? (Math.sin(t * 0.03 + i) > 0 ? 0xff5a5f : 0x5a2a2a) : on ? 0x7dff8b : 0x4a4f5a, 1).fillCircle(x, y, 5.5);
      }
      if (this.over) {
        // sobrecargado: tiembla y echa chispas
        e.animOffsetX = Math.sin(t * 0.09) * 3;
        if (t > (this.nextSpark || 0)) {
          this.nextSpark = t + 260;
          this.api.burst('spark', e.x + (Math.random() - 0.5) * e.radius, e.y - e.radius * 0.6, 2, 0xfff59d);
        }
      } else if (!e.isMoving && e.body.speed < 0.4) {
        // reposo: sube y baja los puños, pesado
        e.animOffsetX = 0;
        e.scaleMul.y = 1 + Math.sin(t * 0.0022 + e.breathPhase) * 0.035;
      }
    },
    overload() {
      const e = this.enemy;
      if (this.over || e.dead) return;
      this.over = this.cfg.overTurns ?? 2;
      this.overloads = (this.overloads || 0) + 1;
      e.variantTint = 0xffb0a0;
      if (alive(e.sprite)) e.sprite.setTint(e.variantTint);
      sfx('w12_bot_overload');
      this.anims.shake(e, 500, 6);
      e.bark('¡SOBRECARGA!', '#FF8A80', 0, 32);
      this.api.burst('spark', e.x, e.y - e.radius, 16, 0xfff59d);
    },
    recover() {
      const e = this.enemy;
      this.over = 0;
      this.bolts = this.max;
      e.animOffsetX = 0;
      e.variantTint = null;
      if (alive(e.sprite) && !e.dead) e.sprite.clearTint();
      sfx('w12_bot_bolt', { minGap: 0.2 });
      e.bark('Tornillos apretados', '#B0BEC5', 0, 26);
    },
    onAnswer({ correct }) {
      const e = this.enemy;
      if (!correct || e.dead || this.over) return;
      this.bolts = Math.max(0, this.bolts - 1);
      sfx('w12_bot_bolt', { minGap: 0.1 });
      this.api.burst('spark', e.x, e.y - e.radius * 1.5, 5, 0x7dff8b);
      if (this.bolts <= 0) this.overload();
      else e.bark(this.bolts === 1 ? '¡Solo me queda un tornillo!' : '¡Se me afloja un tornillo!', '#B9FFB0', 0, 26);
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (amount > 3) sfx('w12_bot_hit', { minGap: 0.2 });
      if (!isHit(amount, source)) return amount;
      if (this.over) return amount * (this.cfg.overload ?? 1.5);
      if (source.type !== 'bird' && source.type !== 'impact') return amount; // explosiones, meteoritos, imanes
      const now = this.api.time;
      if (now > this.said) {
        this.said = now + 1500;
        this.api.floatText(e.x, e.y - e.radius - 60, '¡Clonc! Blindado', { color: '#B0BEC5', size: 26 });
      }
      return amount * (this.cfg.armor ?? 0.35);
    },
    stomp() {
      const e = this.enemy;
      const s = this.scene;
      if (e.dead) return;
      this.stomps++;
      const R = this.cfg.stompRadius ?? 230;
      this.anims.jumpUp(e, 26, 300);
      this.api.after(300, () => {
        if (e.dead) return;
        sfx('w12_bot_stomp');
        this.api.shake(220, 0.008);
        this.anims.pulse(s, e.x, e.y + e.radius, R, 0xb0bec5, 500);
        this.api.burst('dust', e.x, e.y + e.radius, 12, 0xcfd8dc);
        if (s.destruction) s.destruction.wakeAll();
        this.api.hazard(3000);
        for (const b of this.api.blocksInRadius(e.x, e.y, R)) {
          if (b.body.isStatic) continue;
          M().Body.setVelocity(b.body, { x: b.body.velocity.x + (b.x < e.x ? -0.6 : 0.6), y: b.body.velocity.y - 3.2 });
        }
      });
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen) return null;
      if (this.over) {
        if (--this.over <= 0) this.recover();
        return null;
      }
      if (e.stunned) return null;
      this.turns++;
      const every = this.cfg.every ?? 2;
      if (every <= 0 || this.turns % every) return null;
      this.api.warnRing(e.x, e.y + e.radius - 10, this.cfg.stompRadius ?? 230, { ms: 760, color: 0xb0bec5 });
      e.bark('¡PISOTÓN!', '#CFD8DC', 0, 28);
      return turnAction(this, () => this.stomp(), 1500);
    },
    onDeath() {
      const e = this.enemy;
      sfx('w12_bot_down');
      this.api.burst('spark', e.x, e.y, 18, 0xfff59d);
      this.api.burst('shard_stone', e.x, e.y, 10, 0xb0bec5);
    },
    qa() {
      return { bolts: this.bolts, over: this.over, overloads: this.overloads || 0, stomps: this.stomps, turns: this.turns };
    },
    destroy() {
      kill(this.g);
    },
  },

  // ===================================================================== ALIENÍGENA ANCESTRAL
  w12Alien: {
    spawn() {
      const s = this.scene;
      this.held = null;
      this.turns = 0;
      this.lifts = 0;
      this.drops = 0;
      this.missed = false;
      this.g = s.add.graphics().setDepth(DEPTHS.enemies + 0.3);
      this.stepHandler = () => this.step();
      s.matter.world.on('beforeupdate', this.stepHandler);
      hintOnce(this, 'alien', '¡Alienígena ancestral! Levanta a un compañero con la mente para apartarlo del tiro. Golpéalo o acierta a la primera: pierde la concentración ¡y lo que levitaba se estrella!');
    },
    /** Compañero cercano al que puede levantar (con sitio libre encima) */
    pick() {
      const e = this.enemy;
      const lift = this.cfg.lift ?? 140;
      const range = this.cfg.range ?? 430;
      let best = null;
      for (const o of this.api.enemies()) {
        if (o === e || o.kind === 'boss' || o.w12Held || o.orbitRider || o.body.ignoreGravity || o.body.isStatic || o.frozen) continue;
        if (o.type === 'ancientalien' || o.body.speed > 0.6) continue;
        const d = Math.hypot(o.x - e.x, o.y - e.y);
        if (d > range) continue;
        if (!o.isSpotFree(o.x, o.y - lift, o.radius + 4) || !o.isSpotFree(o.x, o.y - lift / 2, o.radius)) continue;
        if (!best || d < best.d) best = { o, d };
      }
      return best ? best.o : null;
    },
    lift(o) {
      const e = this.enemy;
      if (e.dead || !o || o.dead || o.w12Held) return false;
      this.held = { e: o, x: o.x, y: o.y, toY: o.y - (this.cfg.lift ?? 140) };
      o.w12Held = this;
      o.body.ignoreGravity = true;
      this.lifts++;
      sfx('w12_alien_lift');
      this.anims.cast(e, 0xce93d8, 600);
      e.bark('¡Arriba!', '#E1BEE7', 0, 26);
      if (this.scene.destruction) this.scene.destruction.wakeAll();
      return true;
    },
    step() {
      const h = this.held;
      if (!h) return;
      const o = h.e;
      if (o.dead) {
        this.held = null;
        return;
      }
      h.y = Math.max(h.toY, h.y - 2.6);
      const Body = M().Body;
      Body.setPosition(o.body, { x: h.x, y: h.y });
      Body.setVelocity(o.body, { x: 0, y: 0 });
    },
    /** Pierde la concentración: lo que sujetaba cae (y se hace daño al llegar al suelo) */
    drop(text = null) {
      const h = this.held;
      if (!h) return false;
      this.held = null;
      const o = h.e;
      o.w12Held = null;
      if (o.dead) return false;
      this.drops++;
      o.body.ignoreGravity = false;
      M().Sleeping.set(o.body, false);
      M().Body.setVelocity(o.body, { x: 0, y: 3 });
      sfx('w12_alien_drop', { minGap: 0.1 });
      this.api.floatText(o.x, o.y - o.radius - 40, text || '¡Se le cae!', { color: '#E1BEE7', size: 30 });
      if (this.scene.destruction) this.scene.destruction.wakeAll();
      return true;
    },
    update(t) {
      const e = this.enemy;
      const g = this.g;
      noSpin(e);
      if (!alive(g)) return;
      g.clear();
      // reposo: levita un poquito y mece el bastón
      if (!e.isMoving && e.body.speed < 0.4) {
        e.animOffsetY = -3 + Math.sin(t * 0.003 + e.breathPhase) * 3;
        e.sprite.rotation += Math.sin(t * 0.002 + e.breathPhase) * 0.04;
      }
      const h = this.held;
      if (!h || h.e.dead) return;
      const o = h.e;
      // rayo mental del bastón a la burbuja
      const sx = e.x + e.radius * 0.75;
      const sy = e.y - e.radius * 1.1;
      g.lineStyle(4, 0xce93d8, 0.35 + 0.2 * Math.sin(t * 0.01));
      g.beginPath();
      g.moveTo(sx, sy);
      for (let i = 1; i <= 8; i++) g.lineTo(sx + ((o.x - sx) * i) / 8 + Math.sin(t * 0.012 + i) * 7, sy + ((o.y - sy) * i) / 8 + Math.cos(t * 0.01 + i) * 7);
      g.strokePath();
      g.fillStyle(0xce93d8, 0.16).fillCircle(o.x, o.y, o.radius * 1.35);
      g.lineStyle(3, 0xe1bee7, 0.6 + 0.3 * Math.sin(t * 0.008)).strokeCircle(o.x, o.y, o.radius * 1.35);
    },
    onAnswer({ correct }) {
      if (this.enemy.dead) return;
      if (!correct) {
        this.missed = true;
        return;
      }
      if (this.missed || !this.held) return;
      this.enemy.bark('¡He perdido la concentración!', '#FFF59D', 0, 26);
      this.drop('¡Tu acierto lo distrae!');
    },
    onDamage(amount, source) {
      if (amount > 3) sfx('w12_alien_hit', { minGap: 0.2 });
      if (amount >= 3 && this.held) this.api.after(40, () => this.drop());
      return amount;
    },
    onTurnResolved() {
      const e = this.enemy;
      this.missed = false;
      if (e.dead || e.frozen || e.stunned || this.held) return null;
      this.turns++;
      const every = this.cfg.every ?? 2;
      if ((this.turns - 1) % every) return null;
      const o = this.pick();
      if (!o) return null;
      this.api.warnRing(o.x, o.y, o.radius * 1.6, { ms: 460, color: 0xce93d8 });
      return turnAction(this, () => this.lift(o), 1400);
    },
    onDeath() {
      sfx('w12_alien_down');
      this.api.burst('spark', this.enemy.x, this.enemy.y, 12, 0xce93d8);
      this.drop('¡Sin alienígena, se cae!');
    },
    qa() {
      return { held: this.held ? { type: this.held.e.type, y: Math.round(this.held.e.y), toY: Math.round(this.held.toY) } : null, lifts: this.lifts, drops: this.drops, turns: this.turns };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (err) {
        /* escena cerrada */
      }
      if (this.held && this.held.e && !this.held.e.dead && this.held.e.body) {
        this.held.e.body.ignoreGravity = false;
        this.held.e.w12Held = null;
      }
      this.held = null;
      kill(this.g);
    },
  },

  // ===================================================================== CAZADOR GALÁCTICO
  w12Hunter: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      const spots = (this.cfg.spots || []).map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }));
      this.spots = [{ x: e.x, y: e.y }, ...spots];
      if (this.spots.length < 2) this.spots.push({ x: e.x, y: Math.max(170, e.y - 150) });
      this.idx = 0;
      this.pos = { x: e.x, y: e.y };
      this.state = 'ready'; // ready | cooling (acaba de esquivar: recarga hasta el final del turno SIGUIENTE) | jammed
      this.cool = 0;
      this.dodges = 0;
      this.missed = false;
      this.flame = img(s, 'fx4_blueflame', e.x, e.y, DEPTHS.enemies - 0.2);
      this.flameK = 38 / Math.max(this.flame.width, this.flame.height);
      this.flame.setScale(this.flameK).setFlipY(true);
      this.g = s.add.graphics().setDepth(DEPTHS.enemies - 0.7);
      hintOnce(this, 'hunter', '¡Cazador galáctico! Esquiva de un acelerón al primer pájaro que se le acerca… pero luego su jetpack necesita un turno entero para recargarse. ¡Ese es tu momento!');
    },
    canDodge() {
      const e = this.enemy;
      return this.state === 'ready' && !e.dead && !e.frozen && !e.stunned;
    },
    update(t) {
      const e = this.enemy;
      if (e.dead || e.frozen) return;
      const to = this.spots[this.idx];
      const k = this.fast && t < this.fast ? 0.3 : 0.06;
      this.pos.x += (to.x - this.pos.x) * k;
      this.pos.y += (to.y - this.pos.y) * k;
      const sink = this.state === 'ready' ? 0 : 10;
      const y = this.pos.y + sink + Math.sin(t * 0.004 + e.breathPhase) * (this.state === 'ready' ? 6 : 2);
      M().Body.setPosition(e.body, { x: this.pos.x, y });
      M().Body.setVelocity(e.body, { x: 0, y: 0 });
      const f = this.flame;
      if (alive(f)) {
        const on = this.state === 'ready';
        f.setPosition(e.x + e.radius * 0.55, e.y + e.radius * 0.95);
        f.setScale(this.flameK * (on ? 1 + 0.25 * Math.sin(t * 0.03) : 0.35));
        f.setAlpha(on ? 0.95 : 0.35 + 0.25 * Math.sin(t * 0.02));
      }
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      if (this.state === 'ready') {
        // estela punteada hacia el sitio al que saltará si esquiva
        const n = this.spots[(this.idx + 1) % this.spots.length];
        g.fillStyle(0x80d8ff, 0.4);
        for (let i = 1; i <= 5; i++) g.fillCircle(e.x + ((n.x - e.x) * i) / 6, e.y + ((n.y - e.y) * i) / 6, 3);
        g.lineStyle(2, 0x80d8ff, 0.35 + 0.2 * Math.sin(t * 0.008)).strokeCircle(n.x, n.y, e.radius * 0.8);
      } else {
        // recargando: un arco gris sobre la cabeza
        g.lineStyle(5, 0x2b2d42, 0.8).strokeCircle(e.x, e.y - e.radius * 1.7, 11);
        g.fillStyle(this.state === 'jammed' ? 0xff8a80 : 0xffe082, 0.9).fillCircle(e.x, e.y - e.radius * 1.7, 7 * (0.6 + 0.4 * Math.abs(Math.sin(t * 0.006))));
      }
    },
    onBirdUpdate(bird) {
      if (!this.canDodge() || !bird || bird.state !== 'flying' || !bird.body) return;
      const e = this.enemy;
      const v = bird.body.velocity;
      const dx = e.x - bird.x;
      const dy = e.y - bird.y;
      const d = Math.hypot(dx, dy);
      if (d > (this.cfg.sense ?? 200) || Math.hypot(v.x, v.y) < 3) return;
      if (v.x * dx + v.y * dy <= 0) return; // se aleja
      this.dodge();
    },
    dodge() {
      const e = this.enemy;
      this.idx = (this.idx + 1) % this.spots.length;
      this.state = 'cooling';
      this.cool = 2; // el resto de este turno y el siguiente entero
      this.dodges++;
      this.fast = this.api.time + 700;
      sfx('w12_hunter_dodge');
      this.api.burst('spark', e.x, e.y + e.radius, 8, 0x80d8ff);
      e.bark('¡Fiu! ¡Esquivado!', '#80D8FF', 0, 28);
      this.api.after(900, () => !e.dead && this.state === 'cooling' && e.bark('Jetpack recargando…', '#FFE082', 0, 24));
    },
    onAnswer({ correct }) {
      const e = this.enemy;
      if (e.dead) return;
      if (!correct) {
        this.missed = true;
        return;
      }
      if (this.missed || this.state !== 'ready') return;
      this.state = 'jammed';
      this.cool = 1;
      this.jams = (this.jams || 0) + 1;
      sfx('w12_hunter_jam', { minGap: 0.2 });
      this.api.burst('dust', e.x + e.radius * 0.5, e.y + e.radius, 8, 0x90a4ae);
      e.bark('¡Mi jetpack se ha atascado!', '#FF8A80', 0, 26);
    },
    onTurnResolved() {
      this.missed = false;
      if (this.state !== 'ready' && --this.cool <= 0) {
        this.state = 'ready';
        if (!this.enemy.dead) sfx('w12_hunter_ready', { minGap: 0.3 });
      }
      return null;
    },
    onDamage(amount) {
      if (amount > 3) sfx('w12_hunter_hit', { minGap: 0.2 });
      return amount;
    },
    onDeath() {
      const e = this.enemy;
      sfx('w12_hunter_down');
      this.api.burst('dust', e.x, e.y, 10, 0x90a4ae);
      this.api.burst('spark', e.x, e.y, 10, 0x80d8ff);
      kill(this.flame);
      kill(this.g);
    },
    qa() {
      return { state: this.state, cool: this.cool, idx: this.idx, dodges: this.dodges, jams: this.jams || 0, spots: this.spots };
    },
    destroy() {
      kill(this.flame);
      kill(this.g);
    },
  },

  // ===================================================================== GUARDIÁN CÓSMICO
  w12Guard: {
    spawn() {
      const s = this.scene;
      this.stance = this.cfg.start === 'top' ? 'top' : 'front';
      this.show = this.stance === 'top' ? 1 : 0; // 0 = al frente … 1 = arriba (para girar el escudo con suavidad)
      this.hitDir = null;
      this.hitAt = -1e9;
      this.blocked = 0;
      this.opened = 0;
      this.said = 0;
      this.g = s.add.graphics().setDepth(DEPTHS.enemies + 0.4);
      hintOnce(this, 'guard', '¡Guardián cósmico! Mira su escudo de luz: si lo tiene AL FRENTE, tira por alto y que el pájaro le caiga encima; si lo tiene ARRIBA, dispárale directo. Cambia en cada turno');
    },
    /** Lado por el que llega un golpe según el punto de contacto */
    sideOf(point) {
      const e = this.enemy;
      if (!point) return 'front';
      const dx = point.x - e.x;
      const dy = point.y - e.y;
      if (dy < -e.radius * 0.5 && Math.abs(dx) < e.radius * 0.8) return 'top';
      return dx <= 0 ? 'front' : 'back';
    },
    onHit(other, vRel, point) {
      if (!other || other.kind !== 'bird') return;
      this.hitDir = this.sideOf(point);
      this.hitAt = this.api.time;
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (amount > 3) sfx('w12_guard_hit', { minGap: 0.2 });
      if (!isHit(amount, source) || !fromBird(source) || e.frozen || e.stunned) return amount;
      const now = this.api.time;
      if (now - this.hitAt > 300) return amount;
      if (this.hitDir === this.stance) {
        this.blocked++;
        if (now > this.said) {
          this.said = now + 1400;
          sfx('w12_guard_block', { minGap: 0.2 });
          this.api.floatText(e.x, e.y - e.radius - 54, this.stance === 'front' ? '¡Escudo! Prueba por arriba' : '¡Escudo! Prueba de frente', { color: '#FFE082', size: 26 });
        }
        return amount * (this.cfg.block ?? 0.15);
      }
      this.opened++;
      if (now > this.said) {
        this.said = now + 1400;
        this.api.floatText(e.x, e.y - e.radius - 54, '¡Por el hueco!', { color: '#B9FFB0', size: 28 });
      }
      return amount * (this.cfg.open ?? 1.25);
    },
    onAimStart(bird, turn) {
      const e = this.enemy;
      if (e.dead || e.frozen || turn <= 1) return;
      this.stance = this.stance === 'front' ? 'top' : 'front';
      this.swaps = (this.swaps || 0) + 1;
      sfx('w12_guard_swap', { minGap: 0.25 });
    },
    update(t) {
      const e = this.enemy;
      const g = this.g;
      noSpin(e);
      if (!alive(g)) return;
      g.clear();
      const want = this.stance === 'top' ? 1 : 0;
      this.show += (want - this.show) * 0.12;
      if (!e.isMoving && e.body.speed < 0.4) e.scaleMul.x = 1 + Math.sin(t * 0.0026 + e.breathPhase) * 0.025;
      // escudo de luz: un arco de 110° que mira a la izquierda (frente) o hacia arriba
      const mid = Math.PI + (Math.PI / 2) * this.show; // 180° → 270°
      const a0 = mid - 0.96;
      const a1 = mid + 0.96;
      const r = e.radius * 1.38;
      const p = 0.5 + 0.5 * Math.sin(t * 0.007);
      g.lineStyle(13, 0x2b2d42, 0.85).beginPath().arc(e.x, e.y, r, a0, a1).strokePath();
      g.lineStyle(9, 0xffd54f, 0.75 + 0.25 * p).beginPath().arc(e.x, e.y, r, a0, a1).strokePath();
      g.lineStyle(3, 0xffffff, 0.7).beginPath().arc(e.x, e.y, r - 2, a0 + 0.12, a1 - 0.12).strokePath();
      g.fillStyle(0xffe082, 0.08 + 0.05 * p).slice(e.x, e.y, r, a0, a1).fillPath();
    },
    onDeath() {
      sfx('w12_guard_down');
      this.api.burst('star', this.enemy.x, this.enemy.y, 8);
      kill(this.g);
    },
    qa() {
      return { stance: this.stance, blocked: this.blocked, opened: this.opened, swaps: this.swaps || 0 };
    },
    destroy() {
      kill(this.g);
    },
  },

  // ===================================================================== DEVORADOR DE ESTRELLAS
  w12Eater: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      this.home = { x: e.x, y: e.y };
      this.stars = 0;
      this.grow = 1;
      this.hitTurn = false;
      this.eats = 0;
      this.field = { x: e.x, y: e.y, R: this.cfg.range ?? 210, k: this.cfg.pull ?? 0.9 };
      this.g = s.add.graphics().setDepth(DEPTHS.enemies - 0.7);
      this.pips = s.add.graphics().setDepth(DEPTHS.enemies + 0.4);
      this.stepHandler = () => this.step();
      s.matter.world.on('beforeupdate', this.stepHandler);
      this.offTraj = addTrajMod(s, (st) => {
        if (e.dead) return;
        const a = pullAccel(this.field, st.x, st.y);
        if (!a) return;
        st.vx += a.ax / FA;
        st.vy += a.ay / FA;
      });
      hintOnce(this, 'eater', '¡Devorador de estrellas! Cada turno que pasa sin recibir un golpe se come una estrella y crece. Dale pronto… y cuando caiga soltará todas las que se comió');
    },
    step() {
      const e = this.enemy;
      const s = this.scene;
      if (e.dead || e.frozen) return;
      for (const b of s.flyingBirds || []) {
        if (b.state !== 'flying' || !b.body || b.body.isStatic || b.frozen) continue;
        const a = pullAccel(this.field, b.body.position.x, b.body.position.y);
        if (!a) continue;
        b.body.force.x += (b.body.mass * a.ax) / DT2;
        b.body.force.y += (b.body.mass * a.ay) / DT2;
      }
    },
    update(t) {
      const e = this.enemy;
      if (e.dead || e.frozen) return;
      // flota en su sitio, bamboleándose
      const y = this.home.y + Math.sin(t * 0.002 + e.breathPhase) * 6;
      M().Body.setPosition(e.body, { x: this.home.x + Math.sin(t * 0.0011 + e.breathPhase) * 3, y });
      M().Body.setVelocity(e.body, { x: 0, y: 0 });
      const want = 1 + 0.13 * this.stars;
      this.grow += (want - this.grow) * 0.1;
      e.scaleMul.x = e.scaleMul.y = this.grow * (1 + 0.03 * Math.sin(t * 0.006));
      e.sprite.rotation = Math.sin(t * 0.0014 + e.breathPhase) * 0.1;
      const g = this.g;
      if (alive(g)) {
        g.clear();
        for (let i = 0; i < 2; i++) {
          const k = 1 - (((t * 0.0004 + i / 2) % 1) + 1) % 1;
          g.lineStyle(2, 0xb388ff, 0.3 * Math.sin((1 - k) * Math.PI)).strokeCircle(e.x, e.y, e.radius + (this.field.R - e.radius) * k);
        }
      }
      const p = this.pips;
      if (alive(p)) {
        p.clear();
        const max = this.cfg.max ?? 3;
        for (let i = 0; i < max; i++) {
          const x = e.x + (i - (max - 1) / 2) * 18;
          const py = e.y - e.radius * this.grow * 1.25 - 16;
          p.fillStyle(0x2b2d42, 0.9).fillCircle(x, py, 7);
          p.fillStyle(i < this.stars ? 0xffe082 : 0x5a5f6e, 1).fillCircle(x, py, 4.5);
        }
      }
    },
    eat() {
      const e = this.enemy;
      const s = this.scene;
      if (e.dead) return;
      const grow = this.cfg.grow ?? 12;
      this.stars++;
      this.eats++;
      e.maxHp += grow;
      e.hp += grow;
      sfx('w12_eater_eat');
      const st = img(s, 'fx4_star', e.x - 30, e.y - 330, DEPTHS.fx);
      fit(st, 46);
      s.tweens.add({ targets: st, x: e.x, y: e.y, scale: st.scale * 0.2, angle: 360, duration: 420, ease: 'Quad.easeIn', onComplete: () => st.destroy() });
      this.api.after(430, () => {
        if (e.dead) return;
        this.anims.shake(e, 240, 3);
        e.bark(`¡Ñam! +${grow} de vida`, '#FFE082', 0, 26);
      });
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (amount > 3) sfx('w12_eater_hit', { minGap: 0.2 });
      if (amount >= 3) this.hitTurn = true;
      return amount;
    },
    onLaunch() {
      this.hitTurn = false;
    },
    onTurnResolved() {
      const e = this.enemy;
      const hit = this.hitTurn;
      this.hitTurn = false;
      if (e.dead || e.frozen || e.stunned || hit) return null;
      if (this.stars >= (this.cfg.max ?? 3)) return null;
      return turnAction(this, () => this.eat(), 1150);
    },
    onDeath() {
      const e = this.enemy;
      const s = this.scene;
      sfx('w12_eater_down');
      this.api.burst('spark', e.x, e.y, 14, 0xb388ff);
      const n = this.stars;
      if (n > 0) {
        this.api.floatText(e.x, e.y - e.radius - 60, n === 1 ? '¡Suelta una estrella!' : `¡Suelta ${n} estrellas!`, { color: '#FFE082', size: 32 });
        for (let i = 0; i < n; i++) {
          const st = img(s, 'fx4_star', e.x, e.y, DEPTHS.fx);
          fit(st, 44);
          const ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.7;
          s.tweens.add({ targets: st, x: e.x + Math.cos(ang) * 130, y: e.y + Math.sin(ang) * 130, angle: 300, alpha: 0, duration: 800, ease: 'Quad.easeOut', onComplete: () => st.destroy() });
          this.api.addScore(2500, e.x + (i - (n - 1) / 2) * 50, e.y - 30);
        }
        this.api.addLevelCoins(n * 3, e.x, e.y - e.radius - 100);
      }
      kill(this.g);
      kill(this.pips);
    },
    qa() {
      return { stars: this.stars, eats: this.eats, hitTurn: this.hitTurn, maxHp: this.enemy.maxHp };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (err) {
        /* escena cerrada */
      }
      if (this.offTraj) this.offTraj();
      kill(this.g);
      kill(this.pips);
    },
  },
};
