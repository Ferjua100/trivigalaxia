// MODIFICADORES de élite (4.0). Dueño: agente `elites`. Formato de entities/behaviors/index.js
// (`this` = {enemy, scene, api, cfg, anims}). Tipos en data/enemies/v4elites.js, sonidos en audio/v4elites.js
// (prefijo el_), texturas de efecto en core/procedural/v4elites.js (fx_elite_*).
// Son comportamientos normales: se añaden con `mods: ['id', {id, ...cfg}]` en el tipo o en la entrada del nivel y
// conviven con la variante (entities/behaviors/v4variants.js).
//
// Ids (todos configurables con {id, ...cfg}):
//   berserker   Cada golpe que aguanta le da furia (hasta `max`): −15 % de daño por punto, crece y, al acabar el
//               turno, embiste por su plataforma (más lejos y más rápido con más furia). Un turno sin golpes lo
//               calma un punto.                                          cfg {max, reduce, dash}
//   summoner    Cada `every` turnos invoca un esbirro (arañita / esqueleto pequeño) con aviso. Máx. `alive` vivos
//               y `total` en la partida. Al morir él, sus esbirros se desvanecen (dan sus puntos).
//                                                                         cfg {every, alive, total, minions}
//   sentinel    Dispara UNA bala avisada por turno al pájaro que llega de frente: lo frena y lo empuja (nunca lo
//               elimina). Con racha ≥ `streak`, pájaro potenciado o habilidad activa, la bala se DESVÍA y vuelve.
//                                                                         cfg {range, chargeMs, speed, slow, streak, reflect}
//   parasite    Se pega (unión física) al bloque que pisa y REFUERZA los bloques cercanos (reciben `mult` del
//               daño; se ven verdes y con zarcillos). Un golpe ≥ `knock`, perder su bloque o morir lo despega.
//                                                                         cfg {radius, count, mult, knock}
//   mirror      Copia el comportamiento del enemigo especial más cercano (lista COPYABLE) y enseña su reflejo.
//               Si el original muere, pierde la copia; al acabar el turno busca otro.   cfg {range}
//   reinforced  Cúpula con `charges` cargas: los ALIADOS de dentro (él no) no reciben golpes y solo `explosionMult`
//               de las explosiones. Cada golpe parado y cada acierto en racha gastan una carga.
//                                                                         cfg {radius, charges, explosionMult, streak}
//   hunter      Volador: marca al pájaro que entra en su zona y lo persigue; si lo toca, lo frena y lo desvía.
//               Lanzado, el choque con el pájaro solo le hace `ramMult` (0,35). Tras perseguir queda CANSADO todo el
//               turno siguiente (recibe ×1,25, no persigue).            cfg {range, speed, leash, push, chaseMs, ramMult}
//   regen       Al acabar un turno SIN recibir golpes recupera `heal` de su vida máxima. Corazón encendido = va
//               a curarse.                                                cfg {heal}
//   giantBomb   Al ser derrotado: aviso (anillo) y gran explosión que daña bloques y a sus propios aliados.
//                                                                         cfg {radius, damage, force, fuseMs}
//   shifter     Tres formas: piedra (resiste pájaros), fuego (resiste explosiones), hielo (resiste bloques).
//               Al acabar el turno adopta la forma que resiste lo que más daño le hizo. Lo no resistido ×`weak`.
//                                                                         cfg {form, resist, weak}
//
// Reglas (8-9 años): todo se AVISA (flecha, anillo, icono, texto), todo tiene contrajuego, nada elimina al pájaro
// ni castiga un fallo matemático. Lo que ocurre «de turno» usa onTurnResolved → {waitMs, focusX} (la cámara lo enseña).
// Cada comportamiento expone qa() → datos planos para las pruebas (window.__MB.elites()).

import AudioManager from '../../core/AudioManager.js';
import EventBus from '../../core/EventBus.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GROUND_Y, WORLD_W } from '../../config/constants.js';
import { HOOKS } from '../../systems/SystemManager.js';
import { helpers } from './general.js';
import { segDist } from '../../systems/util.js';
import * as EnemyAnims from '../EnemyAnims.js';
import { MINI_SKELETON, ELITE_IDS, eliteInfo } from '../../data/enemies/v4elites.js';
import { getEnemy } from '../../data/enemies.js';
import { getVariant } from '../../data/variants.js';

const M = () => Phaser.Physics.Matter.Matter;
const { settled, turnAction } = helpers;
const sfx = (name, opts) => AudioManager.play(name, opts);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isHit = (source) => !!source && (source.type === 'bird' || source.type === 'impact');
const OWN_HOOKS = new Set(['update', 'create', 'destroy', 'prepareLevel']);

function fxImage(scene, key, x, y, depth = DEPTHS.fx) {
  PlaceholderFactory.ensure(scene, key);
  return scene.add.image(x, y, key).setDepth(depth);
}

/** Pista de mecánica una sola vez por partida y por clave (cola de scene.api.hint: solo se ve al apuntar) */
const HINTS = new WeakMap();
function hintOnce(beh, key, text, color = 0x7e57c2) {
  const owner = beh.scene.systems || beh.scene;
  let set = HINTS.get(owner);
  if (!set) HINTS.set(owner, (set = new Set()));
  if (set.has(key) || set.size >= 4) return; // como mucho 4 pistas de élite por partida: no se hace cola eterna
  set.add(key);
  if (beh.api && beh.api.hint) beh.api.hint(text, { color });
}

// ---------------------------------------------------------------------------------------------------------------
// Añadir / quitar un comportamiento a un enemigo YA creado (lo usa el Espejo). Rehace el adaptador del bus igual
// que Enemy.initBehaviors, para que los ganchos nuevos (onAnswer, onTurnResolved…) lleguen.
// ---------------------------------------------------------------------------------------------------------------
function rebuildBus(enemy) {
  const sys = enemy.scene.systems;
  if (!sys) return;
  if (enemy.busAdapter) sys.remove(enemy.busAdapter);
  enemy.busAdapter = null;
  const adapter = {};
  for (const h of HOOKS) {
    if (OWN_HOOKS.has(h)) continue;
    if (!enemy.behaviors.some((b) => typeof b[h] === 'function')) continue;
    adapter[h] = (...args) => {
      let last;
      for (const b of enemy.behaviors) {
        if (typeof b[h] !== 'function') continue;
        const r = enemy.safeCall(b, h, ...args);
        if (r !== undefined) last = r;
      }
      return last;
    };
  }
  if (Object.keys(adapter).length) {
    enemy.busAdapter = adapter;
    sys.add(adapter, { priority: 60, name: `enemy:${enemy.type}` });
  }
}

/**
 * Añade el comportamiento `id` a un enemigo vivo. Devuelve la instancia (o null).
 * def: definición del comportamiento (por defecto, la de este archivo; para copiar el de otro enemigo se pasa el
 * prototipo de su instancia: así no hace falta importar el registro y no hay import circular).
 */
export function addBehavior(enemy, id, cfg = {}, def = null) {
  const bdef = def || ELITE_BEHAVIORS[id];
  if (!bdef || !enemy || enemy.dead) return null;
  const inst = Object.create(bdef);
  Object.assign(inst, { enemy, scene: enemy.scene, api: enemy.scene.api, cfg: { ...cfg, id }, id, anims: EnemyAnims });
  enemy.behaviors = [...enemy.behaviors, inst];
  rebuildBus(enemy);
  if (typeof inst.spawn === 'function') enemy.safeCall(inst, 'spawn');
  return inst;
}

/** Quita una instancia de comportamiento de un enemigo (llama a su destroy) */
export function removeBehavior(enemy, inst) {
  if (!enemy || !inst || !enemy.behaviors.includes(inst)) return false;
  enemy.behaviors = enemy.behaviors.filter((b) => b !== inst);
  if (typeof inst.destroy === 'function') enemy.safeCall(inst, 'destroy');
  if (!enemy.dead) rebuildBus(enemy);
  return true;
}

/**
 * Gesto de REPOSO propio de cada élite (solo visual, sin tweens ni objetos): se llama desde update() DESPUÉS de que
 * Enemy coloque el sprite. g = {dx: [amplitud, velocidad], dy: […], rot: […]}. Quieto y despierto solamente.
 */
function idle(beh, t, g) {
  const e = beh.enemy;
  if (e.isMoving || e.body.speed > 0.5) return;
  const sp = e.sprite;
  const k = t + e.breathPhase * 400;
  if (g.dx) sp.x += Math.sin(k * g.dx[1]) * g.dx[0];
  if (g.dy) sp.y += Math.sin(k * g.dy[1]) * g.dy[0];
  if (g.rot) sp.rotation += Math.sin(k * g.rot[1]) * g.rot[0];
}

/**
 * Retira un adorno propio al quitar el comportamiento de un enemigo VIVO (el Espejo que pierde su copia). Si el
 * enemigo ha muerto no hace nada: Enemy.kill() desvanece todos sus adornos.
 */
function drop(beh, obj) {
  if (obj && obj.scene && beh.enemy && !beh.enemy.dead) beh.enemy.detach(obj, true);
}

/** Tinte permanente del sprite (sobrevive al destello de daño y a la congelación: Enemy usa variantTint) */
function setTint(enemy, tint) {
  enemy.variantTint = tint;
  if (!enemy.sprite || !enemy.sprite.scene || enemy.frozen) return;
  if (tint == null) enemy.sprite.clearTint();
  else enemy.sprite.setTint(tint);
}

// Habilidades que el Espejo sabe copiar → nombre que enseña
const COPYABLE = {
  berserker: 'Furia',
  summoner: 'Invocar',
  sentinel: 'Cañonazo',
  reinforced: 'Cúpula',
  regen: 'Rebrote',
  giantBomb: 'Gran explosión',
  shifter: 'Cambio de forma',
  shielder: 'Burbuja',
  healer: 'Curación',
  bomber: 'Explosión',
};

const SHIFT_FORMS = {
  stone: { resist: 'bird', icon: 'fx_elite_form_bird', tint: 0xc4c9d6, label: 'PIEDRA', color: '#CFD4DE', what: 'los pájaros' },
  fire: { resist: 'explosion', icon: 'fx_elite_form_blast', tint: 0xffb080, label: 'FUEGO', color: '#FFAB6B', what: 'las explosiones' },
  ice: { resist: 'impact', icon: 'fx_elite_form_block', tint: 0x9fe0ff, label: 'HIELO', color: '#9FE0FF', what: 'los bloques' },
};
const FORM_BY_RESIST = { bird: 'stone', explosion: 'fire', impact: 'ice' };

const ELITE_BEHAVIORS = {
  // ============================================================================================ BERSERKER
  berserker: {
    spawn() {
      this.rage = 0;
      this.max = Number(this.cfg.max) || 3;
      this.hitThisTurn = false;
      this.lastGain = -9999;
      this.dashes = 0;
      this.dir = -1;
      this.mark = null;
    },
    qa() {
      return { rage: this.rage, max: this.max, dashes: this.dashes, mult: 1 - (this.cfg.reduce ?? 0.15) * this.rage };
    },
    show() {
      const e = this.enemy;
      const k = 1 + 0.07 * this.rage;
      e.scaleMul = { x: k, y: k };
      setTint(e, [null, 0xffd6d6, 0xffa8a8, 0xff7b7b][Math.min(3, this.rage)]);
      if (this.rage > 0 && !this.mark) {
        this.mark = fxImage(this.scene, 'fx_elite_rage', e.x, e.y, DEPTHS.enemies + 2);
        e.attach(this.mark, { dx: e.radius * 0.75, dy: -e.radius * 0.95 });
      }
      if (this.mark && this.mark.scene) {
        this.mark.setVisible(this.rage > 0);
        this.mark.setScale((e.radius * (0.4 + 0.16 * this.rage)) / 64);
      }
    },
    update(t) {
      if (this.mark && this.mark.visible) this.mark.rotation = Math.sin(t * 0.02) * 0.25;
      // reposo: resopla; con furia, tiembla de rabia
      if (this.rage > 0) idle(this, t, { dx: [0.8 * this.rage, 0.06], rot: [0.012 * this.rage, 0.045] });
      else idle(this, t, { rot: [0.03, 0.0022] });
    },
    onDamage(amount, source) {
      if (amount < 2 || (source && source.type === 'math')) return amount;
      const e = this.enemy;
      const out = amount * (1 - (this.cfg.reduce ?? 0.15) * this.rage);
      this.hitThisTurn = true;
      const now = this.api.time;
      // la furia sube como mucho una vez cada 300 ms: un choque con varios contactos cuenta como UN golpe
      if (this.rage < this.max && out < e.hp && now - this.lastGain > 300) {
        this.lastGain = now;
        this.rage += 1;
        this.show();
        e.bark(this.rage >= this.max ? '¡FURIA MÁXIMA!' : '¡Se enfurece!', '#FF5A5F', 600);
        this.api.burst('spark', e.x, e.y - e.radius, 6, 0xff5a5f);
        sfx('el_rage', { minGap: 0.15 });
        hintOnce(this, 'berserker', 'Cada golpe enfurece al Berserker y lo hace más duro.\n¡Mejor un golpe fuerte que muchos flojos!', 0xc62828);
      }
      return out;
    },
    /** Sitio al que puede embestir (sin salirse de su apoyo ni chocar) o null */
    dashTarget(dir, dist) {
      const e = this.enemy;
      const r = e.radius;
      const sup = e.findSupport();
      if (!sup) return null;
      let lo = e.x - dist;
      let hi = e.x + dist;
      if (!sup.ground) {
        lo = Math.max(lo, sup.minX + r * 0.8);
        hi = Math.min(hi, sup.maxX - r * 0.8);
      }
      lo = Math.max(lo, 1000);
      hi = Math.min(hi, WORLD_W - 120);
      const target = clamp(e.x + dir * dist, lo, hi);
      if (Math.abs(target - e.x) < 24) return null;
      const steps = Math.ceil(Math.abs(target - e.x) / (r * 0.7));
      for (let i = 1; i <= steps; i++) {
        const x = e.x + ((target - e.x) * i) / steps;
        if (!e.isSpotFree(x, e.y - 3, r * 0.9)) return null;
      }
      return target;
    },
    charge() {
      const e = this.enemy;
      if (e.dead || e.frozen || !e.isGrounded()) return;
      const dist = (this.cfg.dash ?? 34) * this.rage + 30;
      let target = this.dashTarget(this.dir, dist);
      if (target == null) {
        this.dir *= -1;
        target = this.dashTarget(this.dir, dist);
      }
      if (target == null) {
        this.anims.shake(e, 500, 3); // sin sitio: patalea
        return;
      }
      this.dashes++;
      sfx('el_charge', { minGap: 0.2 });
      this.api.burst('dust', e.x, e.y + e.radius * 0.8, 8, 0xffcdd2);
      e.slideTo(target, { ms: Math.max(180, 460 - 90 * this.rage) });
      this.dir *= -1;
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead) return null;
      const hit = this.hitThisTurn;
      this.hitThisTurn = false;
      if (!hit) {
        if (this.rage > 0) {
          this.rage -= 1;
          this.show();
          e.bark('Se calma un poco…', '#FFCDD2', 0, 24);
        }
        return null;
      }
      if (this.rage <= 0 || this.cfg.dash === 0) return null;
      return turnAction(this, () => this.charge(), 1150);
    },
    destroy() {
      drop(this, this.mark);
      this.mark = null;
    },
  },

  // ============================================================================================ INVOCADOR
  summoner: {
    spawn() {
      this.turn = 0;
      this.minions = [];
      this.summoned = 0;
      this.pending = 0;
      this.next = 0;
    },
    update(t) {
      idle(this, t, { dy: [2.5, 0.003], rot: [0.035, 0.0016] }); // reposo: mece el bastón
    },
    qa() {
      return { turn: this.turn, summoned: this.summoned, alive: this.alive().length, minions: this.minions.filter((m) => !m.dead).map((m) => m.type) };
    },
    alive() {
      this.minions = this.minions.filter((m) => !m.dead);
      return this.minions;
    },
    minionDef(kind, x, y) {
      if (kind === 'skeleton') return { ...MINI_SKELETON, data: { ...MINI_SKELETON.data }, x, y };
      return { type: kind, x, y };
    },
    minionRadius(kind) {
      if (kind === 'skeleton') return MINI_SKELETON.data.radius;
      return 20;
    },
    /** Sitio libre y apoyado cerca del invocador */
    findSpot(mr) {
      const e = this.enemy;
      const y = e.y + e.radius - mr - 1;
      const bodies = e.solidBodies();
      const step = e.radius + mr + 16;
      for (const k of [-1, 1, -2, 2]) {
        const x = e.x + k * step;
        if (x < 1050 || x > WORLD_W - 100) continue;
        if (!e.isSpotFree(x, y, mr + 3)) continue;
        const under = M().Query.point(bodies, { x, y: y + mr + 7 }).some((bd) => !(bd.mbEntity && (bd.mbEntity.kind === 'bird' || bd.mbEntity.dead)));
        const under2 = M().Query.point(bodies, { x: x - mr * 0.7, y: y + mr + 7 }).length && M().Query.point(bodies, { x: x + mr * 0.7, y: y + mr + 7 }).length;
        if (under && under2) return { x, y };
      }
      return this.api.findGroundSpot(mr, { minX: Math.max(1100, e.x - 340), maxX: Math.min(WORLD_W - 150, e.x + 340), step: 40 });
    },
    summon() {
      const e = this.enemy;
      if (e.dead || e.frozen) return false;
      const kinds = this.cfg.minions || ['spiderling', 'skeleton'];
      const kind = kinds[this.summoned % kinds.length];
      const mr = this.minionRadius(kind);
      const spot = this.findSpot(mr);
      if (!spot) {
        e.bark('¡No hay sitio!', '#D1B3FF', 0, 24);
        return false;
      }
      this.summoned++;
      this.pending++;
      this.anims.cast(e, 0xb388ff, 700);
      this.anims.jumpUp(e, 12, 300);
      sfx('el_summon', { minGap: 0.2 });
      e.bark('¡Ven a mí!', '#D1B3FF', 0, 26);
      this.api.warnRing(spot.x, spot.y, mr + 16, { ms: 600, color: 0xb388ff });
      this.anims.beam(this.scene, e.x - e.radius * 0.6, e.y - e.radius * 0.9, spot.x, spot.y, 0xb388ff, 600);
      this.api.after(600, () => {
        this.pending--;
        if (e.dead) return;
        this.api.spawnEnemy(this.minionDef(kind, spot.x, spot.y), {
          anim: 'portal',
          onCreated: (m) => {
            m.summonedBy = e;
            this.minions.push(m);
          },
        });
      });
      hintOnce(this, 'summoner', 'El Invocador trae esbirros cada 2 turnos.\n¡Véncelo a él y se irán todos!', 0x5e35b1);
      return true;
    },
    onTurnResolved() {
      const e = this.enemy;
      this.turn++;
      if (e.dead || e.frozen) return null;
      const every = Math.max(1, Number(this.cfg.every) || 2);
      if (this.turn % every !== 0) return null;
      if (this.summoned >= (this.cfg.total ?? 4) || this.alive().length + this.pending >= (this.cfg.alive ?? 2)) return null;
      return turnAction(this, () => this.summon(), 1700);
    },
    onDeath() {
      const d = this.scene.destruction;
      const list = this.alive();
      this.api.burst('spark', this.enemy.x, this.enemy.y - this.enemy.radius * 0.8, 12, 0xb388ff); // se apaga el orbe
      if (!list.length) return;
      sfx('el_unsummon');
      this.api.floatText(this.enemy.x, this.enemy.y - this.enemy.radius - 50, '¡Sus esbirros se van!', { color: '#D1B3FF', size: 26 });
      list.forEach((m, i) => this.api.after(160 + i * 140, () => !m.dead && d && d.killEnemy(m)));
      this.minions = [];
    },
  },

  // ============================================================================================ CENTINELA
  sentinel: {
    spawn() {
      const e = this.enemy;
      this.ball = null;
      this.charging = false;
      this.firedThisTurn = false;
      this.streak = 0;
      this.fired = 0;
      this.hits = 0;
      this.deflected = 0;
      // el cañón del arte apunta a la derecha: el centinela mira hacia el tirachinas
      if (e.type === 'elite_sentinel' && e.sprite) e.sprite.setFlipX(true);
    },
    qa() {
      return { fired: this.fired, hits: this.hits, deflected: this.deflected, ball: !!this.ball, streak: this.streak, firedThisTurn: this.firedThisTurn };
    },
    mouth() {
      const e = this.enemy;
      return { x: e.x - e.radius * 1.05, y: e.y - e.radius * 0.55 };
    },
    onAnswer(ev) {
      this.streak = ev && ev.correct ? ev.streak || 0 : 0;
    },
    canDeflect(bird) {
      return this.streak >= (this.cfg.streak ?? 2) || !!bird.abilityActive || !!bird.powered;
    },
    update(t, dt) {
      const e = this.enemy;
      if (this.ball) this.stepBall(dt);
      // reposo: vigila (balanceo lento); al cargar, tiembla el cañón
      if (this.charging) idle(this, t, { dx: [1.6, 0.07] });
      else idle(this, t, { rot: [0.04, 0.0014] });
      if (this.charging || this.ball || this.firedThisTurn || !settled(this.scene)) return;
      const bird = this.api.currentBird();
      if (!bird || !bird.body || bird.frozen) return;
      // solo ve al pájaro que llega de frente (por la izquierda); los tiros altos se le escapan
      const dx = e.x - bird.x;
      const dy = e.y - bird.y;
      if (dx < 90 || Math.hypot(dx, dy) > (this.cfg.range ?? 900)) return;
      if (dy > dx * 0.9) return;
      this.fire(bird);
    },
    fire(bird) {
      const e = this.enemy;
      this.charging = true;
      this.firedThisTurn = true;
      const ms = this.cfg.chargeMs ?? 320;
      this.anims.cast(e, 0xb388ff, ms + 120);
      sfx('el_cannon_charge', { minGap: 0.2 });
      e.bark('¡Apunten…!', '#D1B3FF', 0, 24);
      const m = this.mouth();
      this.api.warnArrow(m.x, m.y, m.x + (bird.x - m.x) * 0.5, m.y + (bird.y - m.y) * 0.5, { ms, color: 0xb388ff });
      this.api.after(ms, () => {
        this.charging = false;
        if (e.dead || e.frozen) return;
        this.shoot(bird);
      });
      hintOnce(this, 'sentinel', 'El Centinela dispara a tu pájaro (mira la flecha).\n¡Con 2 aciertos seguidos le devuelves la bala!', 0x5e35b1);
    },
    shoot(bird) {
      const e = this.enemy;
      const m = this.mouth();
      const speed = this.cfg.speed ?? 540;
      let ang = Math.PI;
      if (bird && bird.state === 'flying' && bird.body) {
        // apunta un poco por delante del pájaro (sin perseguirlo después: se puede esquivar)
        const d = Math.hypot(bird.x - m.x, bird.y - m.y);
        const lead = clamp(d / speed, 0, 0.5) * 60 * 0.6; // pasos de física
        ang = Math.atan2(bird.y + bird.body.velocity.y * lead - m.y, bird.x + bird.body.velocity.x * lead - m.x);
      }
      const img = fxImage(this.scene, 'fx_elite_ball', m.x, m.y, DEPTHS.fx).setScale(0.62);
      this.ball = { img, x: m.x, y: m.y, ang, speed, life: this.cfg.life ?? 1900, back: false, seen: new Map() };
      this.fired++;
      this.anims.lunge(e, 1, 12, 140); // retroceso
      this.api.burst('dust', m.x, m.y, 6, 0xb0bec5);
      sfx('el_cannon');
    },
    stepBall(dt) {
      const b = this.ball;
      const e = this.enemy;
      b.life -= dt;
      if (b.life <= 0 || !b.img.scene) return this.endBall(true);
      if (b.back) b.ang = Math.atan2(e.y - b.y, e.x - b.x); // devuelta: vuelve hacia el centinela
      else {
        // corrige un poco la puntería hacia el pájaro (giro limitado: un tiro alto o un quiebro la esquivan)
        const tgt = this.api.currentBird();
        if (tgt && tgt.x < b.x + 40) {
          const diff = Phaser.Math.Angle.Wrap(Math.atan2(tgt.y - b.y, tgt.x - b.x) - b.ang);
          const lim = (this.cfg.turn ?? 0.006) * dt;
          b.ang += clamp(diff, -lim, lim);
        }
      }
      const step = (b.speed * dt) / 1000;
      const px = b.x;
      const py = b.y;
      b.x += Math.cos(b.ang) * step;
      b.y += Math.sin(b.ang) * step;
      b.img.setPosition(b.x, b.y);
      b.img.rotation += 0.012 * dt;
      if (b.back) {
        if (Math.random() < 0.5) this.api.burst('spark', b.x, b.y, 1, 0xffe082);
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.radius + 14) {
          this.api.burst('spark', b.x, b.y, 16, 0xffe082);
          this.api.floatText(e.x, e.y - e.radius - 46, '¡Toma tu bala!', { color: '#FFE082', size: 30 });
          sfx('el_ball_hit');
          this.endBall(false);
          this.api.damage(e, e.maxHp * (this.cfg.reflect ?? 0.45), { type: 'reflect', id: 'sentinel' });
        }
        return;
      }
      for (const bird of this.api.birds()) {
        if (!bird.body) continue;
        // choque BARRIDO (bala y pájaro se cruzan muy deprisa: con pocos fps no deben atravesarse sin tocarse)
        const last = b.seen.get(bird) || { x: bird.x, y: bird.y };
        b.seen.set(bird, { x: bird.x, y: bird.y });
        if (segDist(0, 0, last.x - px, last.y - py, bird.x - b.x, bird.y - b.y) > (bird.radius || 20) + 24) continue;
        if (this.canDeflect(bird)) {
          this.deflected++;
          b.back = true;
          b.speed *= 1.35;
          b.life = 2200;
          b.img.setTint(0xffe082);
          this.api.burst('spark', b.x, b.y, 14, 0xffe082);
          this.api.floatText(b.x, b.y - 46, '¡Bala devuelta!', { color: '#FFE082', size: 32 });
          sfx('el_deflect');
          return;
        }
        const k = this.cfg.slow ?? 0.55;
        const v = bird.body.velocity;
        M().Body.setVelocity(bird.body, { x: v.x * k + Math.cos(b.ang) * 3, y: v.y * k + Math.sin(b.ang) * 3 - 2 });
        this.hits++;
        this.api.burst('spark', b.x, b.y, 12, 0xb388ff);
        this.api.burst('dust', b.x, b.y, 8, 0x757575);
        this.api.floatText(b.x, b.y - 46, '¡Pum!', { color: '#D1B3FF', size: 32 });
        sfx('el_ball_hit');
        return this.endBall(false);
      }
      // se deshace contra un bloque o contra el suelo (no rompe nada)
      const blocks = this.api.blocks().filter((bl) => bl.body && !bl.body.isSensor);
      const hit = M().Query.point(
        blocks.map((bl) => bl.body),
        { x: b.x, y: b.y },
      )[0];
      if (hit || b.y > GROUND_Y - 6 || b.x < 200 || b.x > WORLD_W) {
        this.api.burst('dust', b.x, b.y, 6, 0x9e9e9e);
        this.endBall(true);
      }
    },
    endBall(fade) {
      const b = this.ball;
      this.ball = null;
      if (!b || !b.img.scene) return;
      if (fade) this.scene.tweens.add({ targets: b.img, alpha: 0, scale: 0.2, duration: 200, onComplete: () => b.img.destroy() });
      else b.img.destroy();
    },
    onTurnResolved() {
      this.firedThisTurn = false;
      return null;
    },
    onDeath() {
      this.endBall(true);
    },
    destroy() {
      if (this.ball && this.ball.img.scene) this.ball.img.destroy();
      this.ball = null;
    },
  },

  // ============================================================================================ PARASITARIO
  parasite: {
    spawn() {
      this.attached = false;
      this.done = false; // ya lo despegaron: no vuelve a pegarse
      this.host = null;
      this.link = null;
      this.hosts = new Map(); // bloque → {filter, dot}
      this.gfx = null;
      this.blocked = 0;
    },
    qa() {
      return { attached: this.attached, done: this.done, hosts: this.hosts.size, blocked: this.blocked, mult: this.cfg.mult ?? 0.35 };
    },
    attachNow() {
      const e = this.enemy;
      const s = this.scene;
      const R = this.cfg.radius ?? 190;
      const sup = e.findSupport();
      let host = sup && sup.entity && sup.entity.kind === 'block' && !sup.entity.dead ? sup.entity : null;
      const near = this.api
        .blocksInRadius(e.x, e.y, R)
        .filter((b) => b.body && !b.body.isSensor && !b.invulnerable && b.material !== 'tnt' && !b.mover)
        .sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y));
      if (!host) host = near.find((b) => Math.hypot(b.x - e.x, b.y - e.y) < e.radius + 90) || null;
      if (!host) {
        this.done = true; // sin estructura a la que pegarse: es una baba corriente
        return;
      }
      this.host = host;
      this.attached = true;
      // unión física con su bloque: no se cae con los temblores
      try {
        this.link = s.matter.add.constraint(e.body, host.body, Math.hypot(host.x - e.x, host.y - e.y), 0.7, { damping: 0.2 });
      } catch (err) {
        this.link = null;
      }
      const list = [host, ...near.filter((b) => b !== host)].slice(0, this.cfg.count ?? 5);
      for (const b of list) this.reinforce(b);
      this.gfx = s.add.graphics().setDepth(DEPTHS.enemies - 1);
      sfx('el_stick', { minGap: 0.2 });
      e.bark('¡Pegado!', '#B9F6CA', 0, 24);
      hintOnce(this, 'parasite', 'Los bloques verdes están reforzados por la baba.\n¡Dale a ella para despegarla!', 0x2e7d32);
    },
    reinforce(block) {
      if (this.hosts.has(block)) return;
      const mult = this.cfg.mult ?? 0.35;
      const filter = (amount) => {
        if (!this.attached || this.enemy.dead) return amount;
        if (amount >= 6) {
          this.blocked++;
          sfx('el_slime_block', { minGap: 0.15 });
          this.api.burst('dust', block.x, block.y, 2, 0x9be36b);
        }
        return amount * mult;
      };
      if (!block.damageFilters) block.damageFilters = [];
      block.damageFilters.push(filter);
      if (block.sprite && block.sprite.scene) block.sprite.setTint(0xa5e887);
      const dot = fxImage(this.scene, 'fx_elite_slime', block.x, block.y, DEPTHS.enemies - 0.5).setScale(0.5);
      this.hosts.set(block, { filter, dot });
    },
    release(block) {
      const h = this.hosts.get(block);
      if (!h) return;
      this.hosts.delete(block);
      if (block.damageFilters) block.damageFilters = block.damageFilters.filter((f) => f !== h.filter);
      if (!block.dead && block.sprite && block.sprite.scene) block.sprite.clearTint();
      if (h.dot && h.dot.scene) h.dot.destroy();
    },
    detachAll(reason) {
      if (!this.attached && !this.hosts.size) return;
      const e = this.enemy;
      this.attached = false;
      this.done = true;
      for (const b of [...this.hosts.keys()]) this.release(b);
      if (this.link) {
        try {
          this.scene.matter.world.removeConstraint(this.link);
        } catch (err) {
          /* ya quitada */
        }
        this.link = null;
      }
      if (this.gfx && this.gfx.scene) this.gfx.destroy();
      this.gfx = null;
      this.host = null;
      if (reason && !e.dead) {
        sfx('el_unstick', { minGap: 0.2 });
        this.api.floatText(e.x, e.y - e.radius - 40, '¡Despegado!', { color: '#B9F6CA', size: 30 });
        this.api.burst('dust', e.x, e.y, 10, 0x9be36b);
        e.stun(1400);
      }
    },
    update(t) {
      const e = this.enemy;
      // reposo: tiembla como gelatina (más ancha, más baja, y vuelta)
      const j = Math.sin(t * 0.006 + e.breathPhase) * 0.05;
      e.scaleMul = { x: 1 + j, y: 1 - j };
      if (!this.attached) {
        if (!this.done && settled(this.scene)) this.attachNow();
        return;
      }
      if (!this.host || this.host.dead) return this.detachAll('host');
      for (const [b, h] of this.hosts) {
        if (b.dead) {
          this.release(b);
          continue;
        }
        h.dot.setPosition(b.x, b.y);
        h.dot.setScale(0.5 + Math.sin(t * 0.006 + b.x) * 0.05);
      }
      // zarcillos de baba hasta cada bloque reforzado
      const g = this.gfx;
      if (g && g.scene) {
        g.clear();
        g.lineStyle(5, 0x5cbf2a, 0.75);
        for (const b of this.hosts.keys()) {
          const mx = (e.x + b.x) / 2;
          const my = (e.y + b.y) / 2 + 14 + Math.sin(t * 0.004 + b.y) * 5;
          const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(e.x, e.y), new Phaser.Math.Vector2(mx, my), new Phaser.Math.Vector2(b.x, b.y));
          curve.draw(g, 10);
        }
      }
    },
    onDamage(amount, source) {
      if (this.attached && amount >= (this.cfg.knock ?? 6) && amount < this.enemy.hp && (isHit(source) || (source && source.type === 'explosion'))) {
        // fuera del paso de física (se quita una unión)
        this.api.defer(() => this.detachAll('hit'));
      }
      return amount;
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('dust', e.x, e.y, 14, 0x7ed63a); // ¡chof!
      sfx('el_unstick', { minGap: 0.2 });
      this.detachAll(null);
    },
    destroy() {
      this.detachAll(null);
    },
  },

  // ============================================================================================ ESPEJO
  mirror: {
    spawn() {
      this.src = null;
      this.copy = null;
      this.copyId = null;
      this.image = null;
      this.copies = 0;
      this.tried = false;
    },
    qa() {
      return { copyId: this.copyId, from: this.src && !this.src.dead ? this.src.type : null, copies: this.copies };
    },
    candidates() {
      const e = this.enemy;
      const range = this.cfg.range ?? 900;
      const out = [];
      for (const o of this.api.enemies()) {
        if (o === e || o.kind !== 'enemy' || o.summonedBy) continue;
        const beh = (o.behaviors || []).find((b) => COPYABLE[b.id] && !b.mirrored);
        if (!beh) continue;
        const d = Math.hypot(o.x - e.x, o.y - e.y);
        if (d <= range) out.push({ o, beh, d });
      }
      return out.sort((a, b) => a.d - b.d);
    },
    reflect() {
      const e = this.enemy;
      if (e.dead || this.copy) return false;
      const c = this.candidates()[0];
      if (!c) return false;
      const cfg = { ...c.beh.cfg };
      const inst = addBehavior(e, c.beh.id, cfg, Object.getPrototypeOf(c.beh));
      if (!inst) return false;
      inst.mirrored = true; // otra copia no puede copiar una copia
      this.src = c.o;
      this.copy = inst;
      this.copyId = c.beh.id;
      this.copies++;
      // el copiado se ve reflejado en el espejo
      const tex = c.o.data.texture;
      PlaceholderFactory.ensure(this.scene, tex);
      const img = this.scene.add.image(e.x, e.y, tex).setDepth(DEPTHS.enemies + 1).setAlpha(0);
      const src = img.texture.getSourceImage();
      img.setScale((e.radius * 0.95) / Math.max(src.width, src.height));
      img.setFlipX(true); // el reflejo mira al revés
      e.attach(img, { dx: e.radius * 0.12, dy: -e.radius * 0.08, rotate: true });
      this.image = img;
      this.scene.tweens.add({ targets: img, alpha: 0.9, duration: 350 });
      this.anims.beam(this.scene, c.o.x, c.o.y, e.x, e.y, 0xe1f5fe, 450);
      this.anims.cast(e, 0xe1f5fe, 500);
      sfx('el_mirror', { minGap: 0.2 });
      this.api.floatText(e.x, e.y - e.radius - 44, `¡Copia: ${COPYABLE[c.beh.id]}!`, { color: '#E1F5FE', size: 28 });
      hintOnce(this, 'mirror', 'El Espejo copia la habilidad del enemigo que refleja.\n¡Vence al original y se quedará sin ella!', 0x0277bd);
      return true;
    },
    lose() {
      const e = this.enemy;
      const inst = this.copy;
      this.copy = null;
      this.copyId = null;
      this.src = null;
      if (inst) removeBehavior(e, inst);
      const img = this.image;
      this.image = null;
      if (img && img.scene) {
        e.attachments = e.attachments.filter((a) => a.obj !== img);
        this.scene.tweens.add({ targets: img, alpha: 0, duration: 250, onComplete: () => img.destroy() });
      }
      // restos visuales de la copia (furia, forma…)
      e.scaleMul = { x: 1, y: 1 };
      setTint(e, e.variantDef && e.variantDef.tint != null ? e.variantDef.tint : null);
      if (!e.dead) {
        sfx('el_mirror_lost', { minGap: 0.2 });
        e.bark('¡Sin reflejo!', '#E1F5FE', 0, 26);
        this.api.burst('spark', e.x, e.y, 10, 0xe1f5fe);
      }
    },
    update(t) {
      const e = this.enemy;
      idle(this, t, { rot: [0.035, 0.0018] }); // reposo: ladea el espejo
      if (t > (this.nextGlint || 0)) {
        // destello en el cristal de vez en cuando
        if (this.nextGlint) this.api.burst('spark', e.x + e.radius * 0.1 + (Math.random() - 0.5) * e.radius * 0.6, e.y - e.radius * 0.3, 1, 0xffffff);
        this.nextGlint = t + 1800 + Math.random() * 1600;
      }
      if (this.copy) {
        if (!this.src || this.src.dead) this.lose();
        return;
      }
      if (!this.tried && settled(this.scene)) {
        this.tried = true;
        this.reflect();
      }
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || this.copy || !this.candidates().length) return null;
      return turnAction(this, () => this.reflect(), 1200);
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('spark', e.x, e.y - e.radius * 0.2, 16, 0xe1f5fe); // el espejo se hace añicos
      sfx('el_mirror_lost', { minGap: 0.2 });
    },
    destroy() {
      this.image = null; // el adorno lo limpia el enemigo; la copia se destruye con el resto de comportamientos
      this.copy = null;
      this.src = null;
    },
  },

  // ============================================================================================ REFORZADO
  reinforced: {
    spawn() {
      const e = this.enemy;
      const s = this.scene;
      this.R = this.cfg.radius ?? 200;
      this.max = Math.max(1, Number(this.cfg.charges) || 3);
      this.charges = this.max;
      this.on = false;
      this.ready = false;
      this.level = 0;
      this.protected = new Map();
      this.nextScan = 0;
      this.lastUse = -9999;
      this.blocked = 0;
      this.dome = fxImage(s, 'fx_elite_dome', e.x, e.y, DEPTHS.enemies + 3).setAlpha(0);
      this.domeScale = (this.R * 2) / 256;
      this.dome.setScale(this.domeScale * 0.2);
      this.pips = [];
      for (let i = 0; i < this.max; i++) {
        const p = fxImage(s, 'fx_elite_pip', e.x, e.y, DEPTHS.enemies + 4).setScale(0.75).setTint(0xce93ff);
        e.attach(p, { dx: (i - (this.max - 1) / 2) * 20, dy: e.radius + 14, follow: 'body' });
        this.pips.push(p);
      }
    },
    qa() {
      return { on: this.on, charges: this.charges, protected: this.protected.size, blocked: this.blocked, radius: this.R };
    },
    spend(reason) {
      if (!this.on || this.charges <= 0) return;
      this.charges -= 1;
      const p = this.pips[this.charges];
      if (p && p.scene) p.setTint(0x555066).setAlpha(0.6);
      if (this.dome && this.dome.scene) this.dome.setAlpha(1);
      if (this.charges <= 0) return this.breakDome();
      sfx('el_dome_hit', { minGap: 0.1 });
      this.enemy.bark(reason === 'math' ? `¡Acierto! Cúpula: ${this.charges}` : `Cúpula: ${this.charges}`, '#CE93FF', 300, 24);
    },
    breakDome() {
      const e = this.enemy;
      this.on = false;
      this.clearAll();
      sfx('el_dome_break');
      this.api.burst('spark', e.x, e.y, 20, 0xce93ff);
      this.api.floatText(e.x, e.y - e.radius - 46, '¡Cúpula rota!', { color: '#CE93FF', size: 30 });
    },
    makeFilter() {
      return (amount, source, point, target) => {
        if (!this.on || this.enemy.dead || !source) return amount;
        if (source.type === 'explosion') return amount * (this.cfg.explosionMult ?? 0.5);
        if (!isHit(source)) return amount;
        if (amount >= 3) {
          const now = this.api.time;
          this.blocked++;
          target.bark('¡Protegido!', '#CE93FF', 600, 24);
          const p = point || target;
          this.api.burst('spark', p.x, p.y, 8, 0xce93ff);
          this.anims.pulse(this.scene, target.x, target.y, target.radius * 1.6, 0xab47ff, 350);
          // un mismo choque (varios contactos seguidos) gasta UNA carga
          if (now - this.lastUse > 350) {
            this.lastUse = now;
            this.spend('hit');
          }
        }
        return 0;
      };
    },
    scan() {
      const e = this.enemy;
      const inside = new Set(this.api.enemiesInRadius(e.x, e.y, this.R).filter((o) => o !== e && o.kind === 'enemy'));
      for (const [o, f] of this.protected) {
        if (inside.has(o) && !o.dead) continue;
        if (o.damageFilters) o.damageFilters = o.damageFilters.filter((x) => x !== f);
        this.protected.delete(o);
      }
      if (!this.on) return;
      for (const o of inside) {
        if (this.protected.has(o)) continue;
        const f = this.makeFilter();
        if (!o.damageFilters) o.damageFilters = [];
        o.damageFilters.push(f);
        this.protected.set(o, f);
      }
    },
    clearAll() {
      for (const [o, f] of this.protected) if (o.damageFilters) o.damageFilters = o.damageFilters.filter((x) => x !== f);
      this.protected.clear();
    },
    update(t, dt) {
      const e = this.enemy;
      if (!this.ready) {
        if (!settled(this.scene)) return;
        this.ready = true;
        this.on = true;
        this.anims.cast(e, 0xab47ff, 600);
        if ((this.scene.physTime || 0) > 2600) sfx('el_dome_on', { minGap: 0.2 });
      }
      if (t >= this.nextScan) {
        this.nextScan = t + 200;
        this.scan();
      }
      idle(this, t, { rot: [0.02, 0.0011], dy: [1.5, 0.0022] }); // reposo: se balancea, pesado
      this.level += ((this.on ? 1 : 0) - this.level) * Math.min(1, dt * 0.008);
      const d = this.dome;
      if (!d || !d.scene) return;
      d.setPosition(e.x, e.y);
      d.setScale(this.domeScale * (0.2 + 0.8 * this.level) * (1 + Math.sin(t * 0.004) * 0.015));
      const target = this.level * (0.6 + 0.1 * Math.sin(t * 0.004));
      d.setAlpha(d.alpha + (target - d.alpha) * 0.12);
      const top = d.y - 128 * d.scaleY;
      d.setCrop(0, 0, 256, clamp((GROUND_Y + 6 - top) / d.scaleY, 1, 256)); // no se dibuja bajo el suelo
    },
    onAimStart() {
      if (this.on) hintOnce(this, 'reinforced', 'La cúpula morada protege a los de dentro (3 cargas).\n¡Cada acierto en racha le quita una! A él no lo protege.', 0x6a1b9a);
    },
    onAnswer(ev) {
      if (!this.on || !ev || !ev.correct) return;
      if ((ev.streak || 0) >= (this.cfg.streak ?? 2)) this.spend('math');
    },
    onDeath() {
      const e = this.enemy;
      const was = this.on;
      this.on = false;
      this.clearAll();
      if (was) {
        this.api.burst('spark', e.x, e.y, 18, 0xce93ff);
        sfx('el_dome_break');
      }
      const d = this.dome;
      this.dome = null;
      if (d && d.scene) this.scene.tweens.add({ targets: d, scale: d.scale * 1.2, alpha: 0, duration: 320, onComplete: () => d.destroy() });
    },
    destroy() {
      this.on = false;
      this.clearAll();
      if (this.dome && this.dome.scene) this.dome.destroy();
      this.dome = null;
      for (const p of this.pips || []) drop(this, p);
      this.pips = [];
    },
  },

  // ============================================================================================ CAZADOR AÉREO
  hunter: {
    spawn() {
      const e = this.enemy;
      e.body.ignoreGravity = true;
      this.home = { x: e.x, y: e.y };
      this.mode = 'perch'; // perch | alert | chase | return
      this.tired = false;
      this.chasedThisTurn = false;
      this.chases = 0;
      this.catches = 0;
      this.target = null;
      this.mark = null;
      this.until = 0;
      this.mask = e.body.collisionFilter.mask;
    },
    qa() {
      return { mode: this.mode, tired: this.tired, chases: this.chases, catches: this.catches, home: { x: Math.round(this.home.x), y: Math.round(this.home.y) } };
    },
    dropMark() {
      const m = this.mark;
      this.mark = null;
      if (m && m.scene) m.destroy();
    },
    startReturn() {
      const e = this.enemy;
      this.dropMark();
      this.target = null;
      this.mode = 'return';
      this.ret = { x: e.x, y: e.y, t: 0 };
      e.body.collisionFilter.mask = 0; // vuelve a su sitio sin chocar con nada
    },
    update(t, dt) {
      const e = this.enemy;
      const b = e.body;
      const Body = M().Body;
      e.animOffsetY = Math.sin(t * (this.tired ? 0.006 : 0.014)) * (this.tired ? 2 : 4); // aleteo
      if (this.mode === 'return') {
        const r = this.ret;
        r.t = Math.min(1, r.t + dt / 900);
        const k = 0.5 - 0.5 * Math.cos(Math.PI * r.t);
        Body.setPosition(b, { x: r.x + (this.home.x - r.x) * k, y: r.y + (this.home.y - r.y) * k });
        Body.setVelocity(b, { x: 0, y: 0 });
        Body.setAngle(b, b.angle * 0.85);
        Body.setAngularVelocity(b, 0);
        e.sprite.setFlipX(this.home.x > r.x + 4);
        if (r.t >= 1) {
          b.collisionFilter.mask = this.mask;
          this.mode = 'perch';
          e.sprite.setFlipX(false);
        }
        return;
      }
      if (this.mode === 'knocked') {
        // tras el choque: un instante a la deriva (frenando) y vuelve
        Body.setVelocity(b, { x: b.velocity.x * 0.92, y: b.velocity.y * 0.92 });
        if (t >= this.until) this.startReturn();
        return;
      }
      if (this.mode === 'chase') {
        const bird = this.target;
        const leash = this.cfg.leash ?? 460;
        const far = Math.hypot(e.x - this.home.x, e.y - this.home.y) > leash;
        if (!bird || bird.state !== 'flying' || !bird.body || t >= this.until || far || e.y > GROUND_Y - e.radius - 6) {
          Body.setVelocity(b, { x: 0, y: 0 });
          return this.startReturn();
        }
        const dx = bird.x - e.x;
        const dy = bird.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = this.cfg.speed ?? 6.5; // px por paso de física (el pájaro va bastante más rápido)
        Body.setVelocity(b, { x: (dx / d) * sp, y: (dy / d) * sp });
        Body.setAngle(b, 0);
        e.sprite.setFlipX(dx > 0);
        if (this.mark && this.mark.scene) {
          this.mark.setPosition(bird.x, bird.y);
          this.mark.rotation += 0.004 * dt;
        }
        if (M().Sleeping && b.isSleeping) M().Sleeping.set(b, false);
        return;
      }
      // en su sitio (perch / alert): se mantiene flotando
      if (b.speed > 0.01 || Math.abs(b.position.x - this.home.x) > 0.5 || Math.abs(b.position.y - this.home.y) > 0.5) {
        Body.setPosition(b, { x: this.home.x, y: this.home.y });
        Body.setVelocity(b, { x: 0, y: 0 });
        Body.setAngle(b, 0);
        Body.setAngularVelocity(b, 0);
      }
      if (this.mode !== 'perch' || this.tired || this.chasedThisTurn || !settled(this.scene)) return;
      const bird = this.api.currentBird();
      if (!bird || !bird.body || bird.frozen || bird.x < 650) return;
      if (Math.hypot(bird.x - e.x, bird.y - e.y) > (this.cfg.range ?? 560)) return;
      // ¡lo ha visto! aviso corto y sale a por él
      this.mode = 'alert';
      this.chasedThisTurn = true;
      this.target = bird;
      this.chases++;
      sfx('el_hunt', { minGap: 0.2 });
      e.bark('¡Te veo!', '#FF8A80', 0, 26);
      this.mark = fxImage(this.scene, 'fx_elite_mark', bird.x, bird.y, DEPTHS.fx + 1).setScale(0.7);
      this.api.warnArrow(e.x, e.y, e.x + (bird.x - e.x) * 0.4, e.y + (bird.y - e.y) * 0.4, { ms: 260, color: 0xff5a5f });
      this.api.after(this.cfg.alertMs ?? 260, () => {
        if (e.dead || this.mode !== 'alert') return;
        this.mode = 'chase';
        this.until = this.api.time + (this.cfg.chaseMs ?? 2400);
        sfx('el_swoop', { minGap: 0.2 });
      });
      hintOnce(this, 'hunter', 'El Cazador aéreo persigue a tu pájaro para desviarlo.\nDespués se queda cansado un turno entero: ¡aprovecha!', 0xc62828);
    },
    onBirdUpdate(bird) {
      if (this.mode === 'alert' && bird === this.target && this.mark && this.mark.scene) this.mark.setPosition(bird.x, bird.y);
    },
    onHit(other, vRel) {
      const e = this.enemy;
      if (e.dead || !other || other.kind !== 'bird' || (this.mode !== 'chase' && this.mode !== 'alert')) return;
      // ¡alcanzado! frena y desvía al pájaro (nunca lo elimina); él queda a la deriva un instante
      this.catches++;
      const k = this.cfg.push ?? 0.6;
      if (other.body) {
        const v = other.body.velocity;
        M().Body.setVelocity(other.body, { x: v.x * k, y: v.y * k + 1.5 });
      }
      this.api.floatText(e.x, e.y - e.radius - 40, '¡Choque!', { color: '#FF8A80', size: 30 });
      this.api.burst('feather', e.x, e.y, 6);
      this.dropMark();
      this.mode = 'knocked';
      this.until = this.api.time + 450;
    },
    onDamage(amount, source) {
      if (this.tired) return amount * 1.25; // cansado: su momento flojo
      // lanzado a por el pájaro: el choque le duele mucho menos (va preparado para el golpe)
      if ((this.mode === 'chase' || this.mode === 'alert' || this.mode === 'knocked') && source && source.type === 'bird') return amount * (this.cfg.ramMult ?? 0.35);
      return amount;
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead) return null;
      if (this.mode === 'chase' || this.mode === 'alert' || this.mode === 'knocked') this.startReturn();
      const was = this.tired;
      this.tired = this.chasedThisTurn;
      this.chasedThisTurn = false;
      if (this.tired) {
        sfx('el_tired', { minGap: 0.3 });
        e.bark('¡Uf! Está cansado', '#B3E5FC', 0, 24);
        setTint(e, 0xb7c6d9);
      } else if (was) {
        e.bark('¡Listo otra vez!', '#FF8A80', 0, 24);
        setTint(e, e.variantDef && e.variantDef.tint != null ? e.variantDef.tint : null);
      }
      return null;
    },
    onDeath() {
      this.dropMark();
    },
    destroy() {
      this.dropMark();
      if (this.enemy.body) this.enemy.body.collisionFilter.mask = this.mask;
    },
  },

  // ============================================================================================ REGENERADOR
  regen: {
    spawn() {
      const e = this.enemy;
      this.hitThisTurn = false;
      this.healed = 0;
      this.heals = 0;
      this.heart = fxImage(this.scene, 'fx_elite_heart', e.x, e.y, DEPTHS.enemies + 2);
      this.heartScale = (e.radius * 0.62) / 64;
      this.heart.setScale(this.heartScale);
      e.attach(this.heart, { dx: -e.radius * 0.85, dy: -e.radius * 1.0, follow: 'body' });
    },
    qa() {
      return { hitThisTurn: this.hitThisTurn, healed: Math.round(this.healed), heals: this.heals, willHeal: !this.hitThisTurn && this.enemy.hp < this.enemy.maxHp };
    },
    update(t) {
      const h = this.heart;
      const e = this.enemy;
      idle(this, t, { rot: [0.045, 0.0019], dx: [1.5, 0.0019] }); // reposo: se mece como una planta
      if (!h || !h.scene) return;
      if (this.hitThisTurn) {
        h.setAlpha(0.35).setScale(this.heartScale * 0.85).setTint(0x777777);
      } else if (e.hp < e.maxHp) {
        h.clearTint();
        h.setAlpha(1).setScale(this.heartScale * (1 + Math.max(0, Math.sin(t * 0.008)) * 0.22)); // latido: se va a curar
      } else {
        h.clearTint();
        h.setAlpha(0.8).setScale(this.heartScale);
      }
    },
    onDamage(amount, source) {
      if (amount >= 2 && !(source && source.type === 'math')) {
        if (!this.hitThisTurn) {
          this.hitThisTurn = true;
          if (amount < this.enemy.hp) {
            this.enemy.bark('¡Así no se cura!', '#B9F6CA', 900, 24);
            sfx('el_regen_stop', { minGap: 0.3 });
          }
        }
      }
      return amount;
    },
    heal() {
      const e = this.enemy;
      if (e.dead) return;
      const n = e.heal(Math.ceil(e.maxHp * (this.cfg.heal ?? 0.3)));
      if (n <= 0) return;
      this.healed += n;
      this.heals++;
      this.anims.pulse(this.scene, e.x, e.y, e.radius * 2.2, 0x69f0ae, 600);
      this.anims.jumpUp(e, 12, 320);
      this.api.burst('star', e.x, e.y - e.radius, 6, 0x69f0ae);
      this.api.floatText(e.x, e.y - e.radius - 44, `+${Math.round(n)} de vida`, { color: '#69F0AE', size: 30 });
      sfx('el_regen', { minGap: 0.2 });
      hintOnce(this, 'regen', 'El Regenerador se cura si pasa un turno sin golpes.\n¡Dale cada turno para apagar su corazón!', 0x2e7d32);
    },
    onTurnResolved() {
      const e = this.enemy;
      const hit = this.hitThisTurn;
      this.hitThisTurn = false;
      if (e.dead || e.frozen || hit || e.hp >= e.maxHp) return null;
      return turnAction(this, () => this.heal(), 1250);
    },
    onDeath() {
      this.api.burst('feather', this.enemy.x, this.enemy.y, 8, 0x66bb6a); // lluvia de hojas
    },
    destroy() {
      drop(this, this.heart);
      this.heart = null;
    },
  },

  // ============================================================================================ EXPLOSIVO GIGANTE
  giantBomb: {
    spawn() {
      this.exploded = false;
      this.nextSpark = 0;
    },
    qa() {
      return { exploded: this.exploded, radius: this.cfg.radius ?? 300, damage: this.cfg.damage ?? 150 };
    },
    update(t) {
      const e = this.enemy;
      const hurt = 1 - clamp(e.hp / e.maxHp, 0, 1);
      // cuanto más herido, más se hincha y más chispea la mecha
      const k = 1 + 0.14 * hurt + (hurt > 0.5 ? Math.sin(t * 0.02) * 0.02 : 0);
      e.scaleMul = { x: k, y: k };
      if (t > this.nextSpark) {
        this.nextSpark = t + 520 - 400 * hurt;
        const a = e.body.angle;
        const fx = e.x + Math.cos(a) * e.radius * 0.35 + Math.sin(a) * e.radius * 1.2;
        const fy = e.y - Math.cos(a) * e.radius * 1.2 + Math.sin(a) * e.radius * 0.35;
        this.api.burst('spark', fx, fy, hurt > 0.5 ? 3 : 1, 0xffc107);
      }
    },
    onAimStart() {
      hintOnce(this, 'giantBomb', 'El Explosivo gigante estalla al caer… ¡y daña a sus amigos!\nVéncelo cuando esté bien rodeado.', 0xe65100);
    },
    onDeath() {
      if (this.exploded) return;
      this.exploded = true;
      const e = this.enemy;
      const s = this.scene;
      const api = this.api;
      const x = e.x;
      const y = e.y;
      const R = this.cfg.radius ?? 300;
      const ms = this.cfg.fuseMs ?? 520;
      const cfg = this.cfg;
      // aviso: anillo del tamaño real de la explosión + el gigante que se hincha
      api.warnRing(x, y, R, { ms, color: 0xff8a3d });
      sfx('el_bigfuse');
      const ghost = fxImage(s, e.data.texture, x, y, DEPTHS.fx).setTint(0xff8a65);
      const src = ghost.texture.getSourceImage();
      const k = (e.radius * 2.3) / Math.max(src.width, src.height);
      ghost.setScale(k);
      s.tweens.add({ targets: ghost, scale: k * 1.5, duration: ms, ease: 'Quad.easeIn', onComplete: () => ghost.destroy() });
      api.after(ms, () => {
        sfx('el_bigboom');
        api.shake(320, 0.012);
        api.explode(x, y, { radius: R, force: cfg.force ?? 30, damage: cfg.damage ?? 150, source: 'enemy', tint: 0xff8a3d, tag: { enemy: 'giantBomb' } });
        api.floatText(x, y - 80, '¡BUUUM!', { color: '#FFAB40', size: 44 });
      });
    },
  },

  // ============================================================================================ CAMBIAFORMAS
  shifter: {
    spawn() {
      const e = this.enemy;
      this.form = SHIFT_FORMS[this.cfg.form] ? this.cfg.form : 'stone';
      this.tally = { bird: 0, explosion: 0, impact: 0 };
      this.shifts = 0;
      this.resisted = 0;
      const f = SHIFT_FORMS[this.form];
      this.icon = fxImage(this.scene, f.icon, e.x, e.y, DEPTHS.enemies + 2);
      for (const k of Object.keys(SHIFT_FORMS)) PlaceholderFactory.ensure(this.scene, SHIFT_FORMS[k].icon);
      this.iconScale = (e.radius * 0.78) / 72;
      this.icon.setScale(this.iconScale);
      e.attach(this.icon, { dx: e.radius * 0.9, dy: -e.radius * 1.0, follow: 'body' });
      setTint(e, f.tint);
    },
    qa() {
      return { form: this.form, resists: SHIFT_FORMS[this.form].resist, shifts: this.shifts, resisted: this.resisted, tally: { ...this.tally } };
    },
    kindOf(source) {
      if (!source) return null;
      if (source.type === 'bird') return 'bird';
      if (source.type === 'explosion') return 'explosion';
      if (source.type === 'impact') return 'impact';
      return null;
    },
    update(t) {
      if (this.icon && this.icon.scene) this.icon.setScale(this.iconScale * (1 + Math.sin(t * 0.005) * 0.06));
      idle(this, t, { rot: [0.022, 0.0012], dy: [2, 0.0024] }); // reposo: respira hondo
      if (t > (this.nextMote || 0)) {
        // motas del color de su forma
        const e = this.enemy;
        if (this.nextMote) this.api.burst('spark', e.x + (Math.random() - 0.5) * e.radius, e.y - e.radius * 0.6, 1, SHIFT_FORMS[this.form].tint);
        this.nextMote = t + 900 + Math.random() * 700;
      }
    },
    onAimStart() {
      hintOnce(this, 'shifter', `El escudo del Cambiaformas enseña lo que resiste (ahora: ${SHIFT_FORMS[this.form].what}).\n¡Atácalo con otra cosa!`, 0x455a64);
    },
    onDamage(amount, source) {
      const kind = this.kindOf(source);
      if (!kind || amount < 0.5) return amount;
      const f = SHIFT_FORMS[this.form];
      let out;
      if (kind === f.resist) {
        out = amount * (this.cfg.resist ?? 0.35);
        if (amount >= 3) {
          this.resisted++;
          this.enemy.bark('¡Lo resiste!', f.color, 800, 26);
          sfx('el_resist', { minGap: 0.2 });
          if (this.icon && this.icon.scene) this.scene.tweens.add({ targets: this.icon, angle: { from: -18, to: 0 }, duration: 260 });
        }
      } else {
        out = amount * (this.cfg.weak ?? 1.25);
      }
      this.tally[kind] += amount;
      return out;
    },
    setForm(id) {
      const e = this.enemy;
      if (e.dead || !SHIFT_FORMS[id] || id === this.form) return;
      this.form = id;
      this.shifts++;
      const f = SHIFT_FORMS[id];
      setTint(e, f.tint);
      if (this.icon && this.icon.scene) {
        this.icon.setTexture(f.icon);
        this.scene.tweens.add({ targets: this.icon, scaleX: { from: 0.01, to: this.iconScale }, duration: 260, ease: 'Back.easeOut' });
      }
      this.anims.cast(e, f.tint, 600);
      this.anims.jumpUp(e, 14, 320);
      this.api.burst('spark', e.x, e.y, 14, f.tint);
      this.api.floatText(e.x, e.y - e.radius - 46, `¡Forma de ${f.label}!\nResiste ${f.what}`, { color: f.color, size: 26 });
      sfx('el_shift', { minGap: 0.2 });
    },
    onTurnResolved() {
      const e = this.enemy;
      const tl = this.tally;
      this.tally = { bird: 0, explosion: 0, impact: 0 };
      if (e.dead || e.frozen) return null;
      let best = null;
      for (const k of Object.keys(tl)) if (tl[k] > 0 && (!best || tl[k] > tl[best])) best = k;
      if (!best) return null;
      const next = FORM_BY_RESIST[best];
      if (next === this.form) return null;
      return turnAction(this, () => this.setForm(next), 1300);
    },
    onDeath() {
      const e = this.enemy;
      for (const k of Object.keys(SHIFT_FORMS)) this.api.burst('spark', e.x, e.y, 8, SHIFT_FORMS[k].tint); // se deshace en piedra, fuego y hielo
    },
    destroy() {
      drop(this, this.icon);
      this.icon = null;
    },
  },
};

export default ELITE_BEHAVIORS;

// ---------------------------------------------------------------------------------------------------------------
// Ganchos de QA (docs/V4_SPEC.md §11): se añaden a window.__MB sin tocar main.js
// ---------------------------------------------------------------------------------------------------------------
EventBus.on('qa:ready', (MB) => {
  const game = () => {
    const g = MB.scene && MB.scene('Game');
    return g && g.sys && g.sys.isActive() ? g : null;
  };
  Object.assign(MB, {
    eliteIds: () => ELITE_IDS.slice(),
    eliteInfo: (id) => eliteInfo(id),
    /** Estado de los enemigos de la partida con sus modificadores: [{i, type, variant, hp, maxHp, x, y, radius, mods: {id: qa()}}] */
    elites() {
      const g = game();
      if (!g) return [];
      return g.enemies.map((e, i) => {
        const mods = {};
        for (const b of e.behaviors || []) if (typeof b.qa === 'function') mods[b.id] = b.qa();
        return { i, type: e.type, variant: e.variant || 'normal', dead: !!e.dead, hp: Math.round(e.hp * 10) / 10, maxHp: e.maxHp, x: Math.round(e.x), y: Math.round(e.y), radius: e.radius, points: e.points, mods };
      });
    },
    /** Daño directo con etiqueta de origen: hitEnemy(0, 20, 'bird' | 'explosion' | 'impact') → vida que queda */
    hitEnemy(i, amount = 10, type = 'bird') {
      const g = game();
      const e = g && g.enemies[i];
      if (!e || e.dead) return null;
      g.destruction.applyDamage(e, amount, { x: e.x, y: e.y }, { type, birdId: 'red', by: 'qa' });
      return e.dead ? 0 : Math.round(e.hp * 10) / 10;
    },
    /** Daño directo a un bloque (índice en scene.blocks) → vida que queda */
    hitBlock(i, amount = 10, type = 'bird') {
      const g = game();
      const b = g && g.blocks[i];
      if (!b || b.dead) return null;
      g.destruction.applyDamage(b, amount, { x: b.x, y: b.y }, { type, birdId: 'red', by: 'qa' });
      return b.dead ? 0 : Math.round(b.hp * 10) / 10;
    },
    /** Crea un enemigo APOYADO en el suelo (con su radio y su variante reales): spawnOnGround('helmet', 1500, {variant: 'elite'}) */
    spawnOnGround(type, x = 1500, extra = {}) {
      const g = game();
      if (!g) return false;
      const d = getEnemy(type);
      const v = getVariant(extra.variant || d.variant || 'normal');
      const r = Math.round(((extra.data && extra.data.radius) || d.radius) * (v.scale || 1));
      g.api.spawnEnemy({ type, x, y: GROUND_Y - r - 1, ...extra }, { anim: null });
      return true;
    },
    /** Simula el final de un turno para los enemigos (sin lanzar): llama a onTurnResolved del bus */
    endTurn() {
      const g = game();
      if (!g) return false;
      g.systems.call('onTurnResolved');
      return true;
    },
    /** Laboratorio de élites: gotoEliteLab('all' | 'variants' | 'elite_regen' …) (data/levels/elitesLab.js) */
    async gotoEliteLab(id = 'all') {
      const { ELITE_LAB } = await import('../../data/levels/elitesLab.js');
      const level = ELITE_LAB[id];
      if (!level) return false;
      return MB.goto('Game', { worldId: 9, levelIndex: 0, customLevel: level });
    },
    async eliteLabIds() {
      const { ELITE_LAB } = await import('../../data/levels/elitesLab.js');
      return Object.keys(ELITE_LAB);
    },
  });
});
