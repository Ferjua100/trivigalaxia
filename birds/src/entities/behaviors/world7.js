// Comportamientos de enemigo — MUNDO 7, El Reino de las Sombras (dueño: agente world7).
// Formato y ganchos: entities/behaviors/index.js y docs/EXPANSION_SPEC.md §5.
// `this` = instancia: this.enemy, this.scene, this.api (scene.api), this.cfg (parámetros), this.anims.
//
// Ids (todos configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   ghost        Fantasma: flota y ATRAVIESA bloques y suelo; alterna fase sólida (se le puede golpear)
//                y fase transparente (los pájaros le pasan a través, no recibe daño).
//                cfg {solidMs=3600, etherealMs=1600, fadeMs=450, etherealAlpha=0.28, range=22, amp=10, speed}
//   swoop        Murciélago: vuela en círculos alrededor de su sitio (en bandada si hay varios) y de vez
//                en cuando hace una pirueta en picado. Un golpe lo marea y cae.
//                cfg {radius, speed, every, depth, diveMs, phase, knockMs}
//   reassemble   Esqueleto constructor: entre turnos levanta vallas de hueso delante de él; el primer golpe
//                que lo vencería lo DESMONTA (montón de huesos con poca vida); si nadie lo remata, al final
//                del turno se recompone con media vida. Solo una vez por partida.
//                cfg {wallEvery, maxWalls, wallH, pileHp, reassembleHp}
//   shadowShield Caballero oscuro: escudo de sombra delante (golpes de frente casi no le hacen nada; dos golpes
//                fuertes lo rompen); entre turnos carga hacia delante sobre su plataforma.
//                cfg {front, arc, frontMult, shieldHits, chargeEvery, chargeDist}
//   teleporter   Brujo de las sombras: levanta muros de sombra (barreras que desaparecen con él o con el
//                tiempo) y teletransporta a un amigo a otro escondite (aviso con anillo antes).
//                cfg {firstDelay, wallHp, wallLifeMs, w, h, dist, max}
//
// Reglas (8-9 años): todo se avisa (brillo, anillo, texto), las acciones de turno se hacen con la cámara
// mirando (onTurnResolved → {waitMs, focusX}) y nada provoca perder la partida.

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GROUND_Y, GAME_W, WORLD_W } from '../../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;
const GRACE = 1700; // ms de simulación sin acciones (las torres se asientan)

// Filtros de colisión del fantasma: su categoría solo choca con la "marca" que se añade a los pájaros
// en vuelo, así atraviesa bloques, suelo y otros enemigos pero los pájaros pueden golpearle.
export const GHOST_CAT = 0x0100;
export const BIRD_BIT = 0x0200;

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------
const settled = (scene) => (scene.physTime || 0) > GRACE;
const betweenShots = (scene, api) => ['QUESTION', 'AIM', 'EXPLAIN'].includes(scene.state) && api.birds().length === 0;
const sfx = (name, opts) => AudioManager.play(name, opts);

/** Marca los pájaros en vuelo para que puedan chocar con los fantasmas (idempotente) */
export function markBirds(api) {
  for (const b of api.birds()) {
    const f = b.body && b.body.collisionFilter;
    if (f && !(f.category & BIRD_BIT)) f.category |= BIRD_BIT;
  }
}

/** Interludio con la cámara sobre el enemigo; fn se ejecuta cuando la cámara llega */
function turnAction(beh, fn, waitMs = 1250) {
  const e = beh.enemy;
  const scene = beh.scene;
  beh.api.after(480, () => {
    if (!e.dead) fn();
  });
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

/** ¿Está libre un rectángulo? Ignora pájaros, sensores, muertos y cuerpos sin colisión */
function rectFree(scene, x, y, w, h) {
  const bodies = scene.matter.world.localWorld.bodies.filter((bd) => !bd.isSensor && bd.collisionFilter.mask !== 0 && bd.collisionFilter.category !== GHOST_CAT);
  const hits = M().Query.region(bodies, { min: { x: x - w / 2 + 2, y: y - h / 2 + 2 }, max: { x: x + w / 2 - 2, y: y + h / 2 - 2 } });
  return !hits.some((bd) => !(bd.mbEntity && (bd.mbEntity.kind === 'bird' || bd.mbEntity.dead)));
}

/** Quita un muro/valla con un brillo (sin puntos: no lo ha roto el jugador) */
function fadeOutBlock(beh, b, tint = 0xb388ff) {
  if (!b || b.dead || b.fading) return;
  b.fading = true;
  beh.api.burst('star', b.x, b.y, 10, tint);
  beh.scene.tweens.add({
    targets: b.sprite,
    alpha: 0,
    scaleX: b.sprite.scaleX * 0.2,
    duration: 280,
    onComplete: () => beh.api.defer(() => !b.dead && b.destroy()),
  });
}

/** Vuelo "atado" a una ruta (murciélago): golpe → cae mareado → vuelve volando sin chocar */
function knockAndReturn(beh, t, dt, pathPos) {
  const e = beh.enemy;
  const b = e.body;
  const Body = M().Body;
  if (beh.mode === 'knocked') {
    if (t < beh.until) return true;
    beh.mode = 'return';
    beh.ret = { x: e.x, y: e.y, t: 0, mask: b.collisionFilter.mask };
    b.collisionFilter.mask = 0;
    b.ignoreGravity = true;
  }
  if (beh.mode === 'return') {
    const r = beh.ret;
    r.t = Math.min(1, r.t + dt / 1000);
    const p = pathPos();
    const k = 0.5 - 0.5 * Math.cos(Math.PI * r.t);
    Body.setPosition(b, { x: r.x + (p.x - r.x) * k, y: r.y + (p.y - r.y) * k });
    Body.setVelocity(b, { x: 0, y: 0 });
    Body.setAngle(b, 0);
    if (r.t >= 1) {
      b.collisionFilter.mask = r.mask;
      beh.mode = 'fly';
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Sonidos propios (sintetizados)
// ---------------------------------------------------------------------------
const SFX = {
  w7_ghost_fade(k) {
    this.tone({ freq: 700, to: 300, dur: 0.5, type: 'sine', vol: 0.09 * k });
    this.tone({ freq: 1050, to: 450, dur: 0.45, type: 'triangle', vol: 0.04 * k, delay: 0.05 });
  },
  w7_ghost_solid(k) {
    [660, 880, 1320].forEach((f, i) => this.tone({ freq: f, dur: 0.18, type: 'sine', vol: 0.07 * k, delay: i * 0.05 }));
  },
  w7_bat(k) {
    this.tone({ freq: 2600, to: 3400, dur: 0.06, type: 'square', vol: 0.03 * k });
    this.tone({ freq: 3000, to: 2400, dur: 0.06, type: 'square', vol: 0.03 * k, delay: 0.08 });
  },
  w7_bones(k) {
    for (let i = 0; i < 6; i++) this.tone({ freq: 500 + Math.random() * 700, dur: 0.05, type: 'square', vol: 0.05 * k, delay: i * 0.05 });
    this.noise({ dur: 0.2, vol: 0.12 * k, filter: 'bandpass', freq: 1800, q: 3 });
  },
  w7_rebuild(k) {
    for (let i = 0; i < 4; i++) this.tone({ freq: 400 + i * 160, dur: 0.07, type: 'triangle', vol: 0.09 * k, delay: i * 0.08 });
  },
  w7_charge(k) {
    this.noise({ dur: 0.35, vol: 0.14 * k, filter: 'bandpass', freq: 700, to: 2200, q: 2 });
    this.tone({ freq: 220, to: 440, dur: 0.3, type: 'sawtooth', vol: 0.05 * k });
  },
  w7_shield_break(k) {
    this.noise({ dur: 0.3, vol: 0.2 * k, filter: 'highpass', freq: 2400 });
    [1200, 900, 600].forEach((f, i) => this.tone({ freq: f, dur: 0.15, type: 'triangle', vol: 0.08 * k, delay: i * 0.06 }));
  },
  w7_teleport(k) {
    this.tone({ freq: 300, to: 1500, dur: 0.35, type: 'sine', vol: 0.12 * k });
    this.tone({ freq: 1500, to: 300, dur: 0.35, type: 'triangle', vol: 0.06 * k, delay: 0.3 });
  },
  w7_wall(k) {
    this.tone({ freq: 160, to: 320, dur: 0.45, type: 'sine', vol: 0.16 * k });
    for (let i = 0; i < 4; i++) this.tone({ freq: 900 + i * 220, dur: 0.1, type: 'triangle', vol: 0.05 * k, delay: 0.1 + i * 0.05 });
  },
};
for (const [name, fn] of Object.entries(SFX)) AudioManager.registerSfx(name, fn);

// ---------------------------------------------------------------------------
// Comportamientos
// ---------------------------------------------------------------------------
export default {
  // ===================================================================== FANTASMA
  ghost: {
    spawn() {
      const e = this.enemy;
      const b = e.body;
      b.ignoreGravity = true;
      b.collisionFilter.category = GHOST_CAT;
      b.collisionFilter.mask = BIRD_BIT; // sólido solo para los pájaros
      e.w7Ghost = true; // las mecánicas de invisibilidad no lo tocan (ya tiene la suya)
      this.home = { x: e.x, y: e.y };
      this.ph = this.cfg.phase ?? Math.random() * Math.PI * 2;
      this.state = 'solid';
      const t = this.api.time;
      this.next = t + (this.cfg.solidMs ?? 3600) + Math.random() * 900;
      this.mode = 'fly';
    },
    pathPos(ph) {
      const R = this.cfg.range ?? 22,
        A = this.cfg.amp ?? 10;
      return { x: this.home.x + Math.sin(ph) * R, y: this.home.y + Math.sin(ph * 2) * A };
    },
    update(t, dt) {
      const e = this.enemy;
      const b = e.body;
      const Body = M().Body;
      markBirds(this.api);
      // deriva suave (atraviesa todo, así que no hace falta comprobar huecos)
      this.ph += (this.cfg.speed ?? 0.0011) * dt;
      const p = this.pathPos(this.ph);
      const dx = p.x - b.position.x;
      Body.setPosition(b, p);
      Body.setVelocity(b, { x: 0, y: 0 });
      Body.setAngle(b, 0);
      Body.setAngularVelocity(b, 0);
      if (Math.abs(dx) > 0.05) e.sprite.setFlipX(dx > 0);
      e.animOffsetY = Math.sin(t * 0.004) * 4; // "flota"
      // transparencia controlada aquí (determinista): se ve exactamente lo que se puede golpear
      const fade = this.cfg.fadeMs ?? 450;
      const low = this.cfg.etherealAlpha ?? 0.28;
      if (this.state === 'fading') e.visualAlpha = 1 - Phaser.Math.Clamp((t - this.since) / fade, 0, 1) * (1 - low);
      else if (this.state === 'ethereal') e.visualAlpha = low;
      else if (this.state === 'appearing') e.visualAlpha = low + Phaser.Math.Clamp((t - this.since) / (fade * 0.6), 0, 1) * (1 - low);
      else e.visualAlpha = 1;
      if (t < this.next) return;
      if (this.state === 'solid') {
        // se vuelve transparente (aviso: se desvanece poco a poco; durante el fundido aún se le puede dar)
        this.state = 'fading';
        this.since = t;
        this.next = t + fade;
        sfx('w7_ghost_fade', { minGap: 0.4 });
        if (Math.random() < 0.5) e.bark('¡Buuu!', '#E1D5FF', 1500, 24);
      } else if (this.state === 'fading') {
        this.state = 'ethereal';
        b.collisionFilter.mask = 0;
        this.next = t + (this.cfg.etherealMs ?? 1600);
      } else if (this.state === 'ethereal') {
        // no se solidifica encima de un pájaro (evita empujones bruscos)
        const busy = this.api.birds().some((bd) => Math.hypot(bd.x - e.x, bd.y - e.y) < e.radius + (bd.radius || 25) + 4);
        if (busy) {
          this.next = t + 120;
          return;
        }
        this.state = 'appearing';
        this.since = t;
        b.collisionFilter.mask = BIRD_BIT; // ya se le puede golpear mientras reaparece
        this.api.burst('star', e.x, e.y, 6, 0xe1d5ff);
        sfx('w7_ghost_solid', { minGap: 0.4 });
        this.next = t + fade * 0.6;
      } else if (this.state === 'appearing') {
        this.state = 'solid';
        this.next = t + (this.cfg.solidMs ?? 3600);
      }
    },
    onDamage(amount) {
      const e = this.enemy;
      if (this.state === 'ethereal') {
        if (amount >= 3) {
          e.bark('¡Lo atraviesa!', '#E1D5FF', 700, 24);
          this.api.burst('spark', e.x, e.y, 5, 0xe1d5ff);
        }
        return 0;
      }
      return amount;
    },
    onLaunch(bird) {
      const f = bird && bird.body && bird.body.collisionFilter;
      if (f) f.category |= BIRD_BIT;
    },
    /** Estado para QA */
    debug() {
      return { state: this.state, mask: this.enemy.body.collisionFilter.mask };
    },
  },

  // ===================================================================== MURCIÉLAGO
  swoop: {
    spawn() {
      const e = this.enemy;
      e.body.ignoreGravity = true;
      this.home = { x: e.x, y: e.y };
      this.ph = this.cfg.phase ?? Math.random() * Math.PI * 2;
      this.dir = 1;
      this.mode = 'fly';
      this.dive = null;
      this.nextDive = this.api.time + (this.cfg.firstDelay ?? 2500) + Math.random() * (this.cfg.every ?? 5200);
    },
    pathPos(ph = this.ph) {
      const R = this.cfg.radius ?? 46;
      let x = this.home.x + Math.cos(ph) * R,
        y = this.home.y + Math.sin(ph) * R * 0.45;
      if (this.dive) {
        // pirueta en picado: baja y vuelve a subir haciendo un bucle hacia el tirachinas
        const k = this.dive.k;
        const s = Math.sin(Math.PI * k);
        x += -Math.sin(Math.PI * 2 * k) * 36;
        y += s * (this.cfg.depth ?? 90);
      }
      return { x, y };
    },
    update(t, dt) {
      const e = this.enemy;
      const b = e.body;
      const Body = M().Body;
      e.animOffsetY = Math.sin(t * 0.03 + this.ph) * 3; // aleteo rápido
      if (knockAndReturn(this, t, dt, () => this.pathPos())) return;
      // pirueta de vez en cuando (solo entre disparos y con la torre asentada)
      if (!this.dive && t > this.nextDive && settled(this.scene) && betweenShots(this.scene, this.api)) {
        this.dive = { k: 0 };
        sfx('w7_bat', { minGap: 0.3 });
      }
      if (this.dive) {
        this.dive.k += dt / (this.cfg.diveMs ?? 1300);
        if (this.dive.k >= 1) {
          this.dive = null;
          this.nextDive = t + (this.cfg.every ?? 5200) * (0.7 + Math.random() * 0.6);
        }
      }
      const nph = this.ph + this.dir * (this.cfg.speed ?? 0.0024) * dt;
      const save = this.ph;
      this.ph = nph;
      const p = this.pathPos();
      if (!e.isSpotFree(p.x, p.y, e.radius * 0.9)) {
        this.ph = save;
        this.dir *= -1; // algo tapa el camino: da la vuelta
        this.dive = null;
        Body.setVelocity(b, { x: 0, y: 0 });
        return;
      }
      const dx = p.x - b.position.x;
      Body.setPosition(b, p);
      Body.setVelocity(b, { x: 0, y: 0 });
      Body.setAngle(b, 0);
      Body.setAngularVelocity(b, 0);
      if (Math.abs(dx) > 0.05) e.sprite.setFlipX(dx > 0);
    },
    onHit(other, vRel) {
      const e = this.enemy;
      if (this.mode !== 'fly' || e.dead || !other || other.kind !== 'bird' || vRel < 1.5) return;
      this.mode = 'knocked';
      this.dive = null;
      const ms = this.cfg.knockMs ?? 1100;
      this.until = this.api.time + ms;
      e.body.ignoreGravity = false;
      e.stun(ms);
    },
  },

  // ===================================================================== ESQUELETO CONSTRUCTOR
  reassemble: {
    spawn() {
      this.walls = [];
      this.turns = 0;
      this.pile = false;
      this.used = this.cfg.reassemble === false;
      PlaceholderFactory.ensure(this.scene, 'fx_w7_bonepile');
      PlaceholderFactory.ensure(this.scene, 'fx_w7_bone');
    },
    onDamage(amount) {
      const e = this.enemy;
      if (this.pile || this.used || amount < e.hp) return amount;
      // golpe que lo vencería: se desmonta (montón de huesos con poca vida)
      this.used = true;
      this.pile = true;
      e.hp = this.cfg.pileHp ?? 4;
      e.sprite.setTexture('fx_w7_bonepile');
      e.fitSprite();
      e.bark('¡Me desmonto!', '#FFF8E1', 0, 28);
      this.api.burst('dust', e.x, e.y, 12, 0xf4eedc);
      this.api.burst('star', e.x, e.y - e.radius, 4, 0xffffff);
      sfx('w7_bones', { minGap: 0.1 });
      return 0;
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen) return null;
      this.turns++;
      if (this.pile) {
        return turnAction(this, () => {
          if (e.dead || !this.pile) return;
          this.pile = false;
          e.sprite.setTexture(e.data.texture);
          e.fitSprite();
          e.hp = Math.max(e.hp, e.maxHp * (this.cfg.reassembleHp ?? 0.5));
          sfx('w7_rebuild');
          this.anims.jumpUp(e, 26, 360);
          this.api.burst('dust', e.x, e.y, 10, 0xf4eedc);
          e.bark('¡Otra vez de pie!', '#FFF8E1', 0, 28);
        });
      }
      this.walls = this.walls.filter((b) => b && !b.dead);
      if (this.walls.length >= (this.cfg.maxWalls ?? 2) || this.turns % (this.cfg.wallEvery ?? 2) !== 0) return null;
      const spot = this.wallSpot();
      if (!spot) return null;
      return turnAction(this, () => this.makeWall(spot));
    },
    /** Sitio para una valla de hueso delante de él (lado del tirachinas), sobre su misma superficie */
    wallSpot() {
      const e = this.enemy;
      const sup = e.findSupport();
      if (!sup) return null;
      const h = this.cfg.wallH ?? 70,
        w = 22;
      const top = sup.ground ? GROUND_Y : sup.top;
      for (const off of [26, 56, 86]) {
        const x = e.x - e.radius - off;
        if (!sup.ground && (x - w / 2 < sup.minX + 1 || x + w / 2 > sup.maxX - 1)) continue;
        const y = top - h / 2 - 0.5;
        if (y - h / 2 < 80 || !rectFree(this.scene, x, y, w + 4, h)) continue;
        return { x, y, w, h };
      }
      return null;
    },
    makeWall(spot) {
      const e = this.enemy;
      if (e.dead || this.pile) return;
      if (!rectFree(this.scene, spot.x, spot.y, spot.w + 4, spot.h)) return;
      sfx('w7_rebuild');
      this.anims.lunge(e, -1, 14, 140);
      this.anims.beam(this.scene, e.x, e.y, spot.x, spot.y, 0xfff8e1, 380);
      e.bark('¡Valla de hueso!', '#FFF8E1', 0, 26);
      this.api.spawnBlock(
        { m: 'wood', x: spot.x, y: spot.y, w: spot.w, h: spot.h, texture: 'fx_w7_bone', tag: 'w7_bone', hp: 38 },
        { anim: true, onCreated: (b) => this.walls.push(b) },
      );
    },
    debug() {
      return { pile: this.pile, used: this.used, walls: this.walls.filter((b) => !b.dead).length };
    },
  },

  // ===================================================================== CABALLERO OSCURO
  shadowShield: {
    spawn() {
      const e = this.enemy;
      this.shieldHp = this.cfg.shieldHits ?? 2;
      this.turns = 0;
      this.dir = -1;
      PlaceholderFactory.ensure(this.scene, 'fx_w7_shield');
      const r = e.radius;
      const img = this.scene.add.image(e.x, e.y, 'fx_w7_shield').setDepth(DEPTHS.enemies + 0.3).setBlendMode('ADD');
      img.setScale((r * 2.5) / 144);
      this.shieldImg = e.attach(img, { dx: -r * 0.95, dy: 0, inheritAlpha: true });
      this.glowTween = this.scene.tweens.add({ targets: img, scaleX: img.scaleX * 1.06, duration: 600, yoyo: true, repeat: -1 });
    },
    get shieldUp() {
      return this.shieldHp > 0;
    },
    breakShield() {
      const e = this.enemy;
      this.shieldHp = 0;
      sfx('w7_shield_break');
      e.bark('¡Escudo roto!', '#D1C4E9', 0, 28);
      if (this.shieldImg) {
        const img = this.shieldImg;
        this.api.burst('spark', img.x, img.y, 14, 0xb388ff);
        this.api.burst('star', img.x, img.y, 6, 0xe1d5ff);
        if (this.glowTween) this.glowTween.stop();
        e.detach(img, false);
        this.scene.tweens.add({ targets: img, alpha: 0, scaleX: img.scaleX * 1.8, scaleY: img.scaleY * 1.3, duration: 300, onComplete: () => img.destroy() });
        this.shieldImg = null;
      }
    },
    onDamage(amount, source, point) {
      const e = this.enemy;
      if (!source) return amount;
      if (source.type === 'explosion') {
        if (this.shieldUp && amount >= 6) this.hitShield();
        return amount * 1.3;
      }
      if (source.type !== 'bird' && source.type !== 'impact') return amount;
      if (!this.shieldUp || !point) return amount * (this.shieldUp ? 1 : 1.15);
      const front = this.cfg.front === 'right' ? 0 : Math.PI;
      const a = Math.atan2(point.y - e.y, point.x - e.x);
      const diff = Math.abs(Phaser.Math.Angle.Wrap(a - front));
      if (diff <= (this.cfg.arc ?? 1.15)) {
        if (amount >= 3) {
          this.api.burst('spark', point.x, point.y, 8, 0xd1b3ff);
          e.bark('¡Clang!', '#D1C4E9', 500, 26);
        }
        if (amount >= 6) this.hitShield();
        return amount * (this.cfg.frontMult ?? 0.15);
      }
      if (amount >= 3) e.bark(point.y < e.y - e.radius * 0.4 ? '¡Por arriba!' : '¡Por detrás!', '#FFD54F', 900, 24);
      return amount * 1.2;
    },
    hitShield() {
      this.shieldHp--;
      if (this.shieldHp <= 0) this.breakShield();
      else if (this.shieldImg) this.anims.hurtFlash({ sprite: this.shieldImg, scene: this.scene, dead: false }, 0xffffff, 90);
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen) return null;
      this.turns++;
      if (this.turns % (this.cfg.chargeEvery ?? 2) !== 0 || e.isMoving || !e.isGrounded()) return null;
      const target = this.chargeTarget();
      if (target == null) return null;
      return turnAction(this, () => {
        if (e.dead || e.isMoving) return;
        sfx('w7_charge', { minGap: 0.3 });
        e.bark(this.dir < 0 ? '¡A la carga!' : '¡Atrás!', '#D1C4E9', 0, 26);
        this.api.burst('dust', e.x - this.dir * e.radius * 0.6, e.y + e.radius * 0.8, 8, 0xb39ddb);
        e.slideTo(target, { ms: 420 });
      });
    },
    /** Destino de la carga sobre su plataforma (si no cabe, cambia de sentido) */
    chargeTarget() {
      const e = this.enemy;
      const sup = e.findSupport();
      const r = e.radius;
      const dist = this.cfg.chargeDist ?? 80;
      const tryDir = (dir) => {
        let lo = e.x - dist,
          hi = e.x + dist;
        if (sup && !sup.ground) {
          lo = Math.max(lo, sup.minX + r * 0.85);
          hi = Math.min(hi, sup.maxX - r * 0.85);
        }
        const target = Phaser.Math.Clamp(e.x + dir * dist, lo, hi);
        if (Math.abs(target - e.x) < 24) return null;
        const steps = Math.ceil(Math.abs(target - e.x) / (r * 0.6));
        for (let i = 1; i <= steps; i++) if (!e.isSpotFree(e.x + ((target - e.x) * i) / steps, e.y - 3, r * 0.9)) return null;
        return target;
      };
      let t = tryDir(this.dir);
      if (t == null) {
        this.dir *= -1;
        t = tryDir(this.dir);
      }
      return t;
    },
    destroy() {
      if (this.glowTween) this.glowTween.stop();
    },
    debug() {
      return { shieldHp: this.shieldHp };
    },
  },

  // ===================================================================== BRUJO DE LAS SOMBRAS
  teleporter: {
    spawn() {
      this.walls = [];
      this.turns = 0;
      PlaceholderFactory.ensure(this.scene, 'fx_w7_barrier');
      this.api.after(this.cfg.firstDelay ?? 2300, () => this.makeWall());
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
        h = this.cfg.h ?? 130;
      const feet = e.y + e.radius;
      for (const off of [0, -40, -80, 40]) {
        const x = e.x - e.radius - (this.cfg.dist ?? 60) + off;
        const y = feet - h / 2 - 2;
        if (y - h / 2 < 60 || !rectFree(this.scene, x, y, w, h)) continue;
        sfx('w7_wall');
        this.anims.cast(e, 0x7c4dff, 600);
        this.anims.beam(this.scene, e.x - e.radius * 0.6, e.y + e.radius * 0.3, x, y, 0xb388ff, 500);
        this.api.burst('star', x, y, 10, 0xb388ff);
        e.bark('¡Muro de sombra!', '#D1B3FF', 0, 26);
        this.api.createBarrier(
          { x, y, w, h, hp: this.cfg.wallHp ?? 55, m: 'stone', texture: 'fx_w7_barrier', static: true, tag: 'w7_shadow_wall' },
          { onCreated: (b) => this.walls.push({ b, until: this.api.time + (this.cfg.wallLifeMs ?? 16000) }) },
        );
        return true;
      }
      return false;
    },
    update(t) {
      for (const w of this.walls) if (!w.b.dead && t > w.until) fadeOutBlock(this, w.b);
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen) return null;
      this.turns++;
      this.prune();
      // turnos alternos: teletransportar a un amigo / levantar un muro si no hay
      if (this.turns % 2 === 1) {
        const plan = this.planTeleport();
        if (plan) {
          this.api.warnRing(plan.spot.x, plan.spot.y, plan.ally.radius * 1.3, { ms: 900, color: 0xb388ff });
          return turnAction(this, () => this.teleport(plan), 1500);
        }
      }
      if (!this.walls.length) return turnAction(this, () => this.makeWall(), 1200);
      return null;
    },
    /** Elige un amigo que esté en el suelo/plataforma y un sitio libre encima de un bloque plano */
    planTeleport() {
      const e = this.enemy;
      const allies = this.api
        .enemies()
        .filter((o) => o !== e && o.kind === 'enemy' && !o.dead && !o.isMoving && !o.body.ignoreGravity && !o.w7Ghost && o.type !== 'boss' && o.body.speed < 0.5);
      if (!allies.length) return null;
      const ally = allies[Math.floor(Math.random() * allies.length)];
      const r = ally.radius;
      const spots = [];
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isSensor || b.mover || b.def.static || b.def.texture === 'fx_w7_barrier') continue;
        if (Math.abs(Math.sin(2 * b.body.angle)) > 0.15) continue;
        const bw = b.body.bounds.max.x - b.body.bounds.min.x;
        if (bw < r * 1.6) continue;
        const s = { x: b.x, y: b.body.bounds.min.y - r - 1.5 };
        if (Math.abs(s.x - ally.x) < 120 || s.y < 120 || s.x < 900 || s.x > WORLD_W - 80) continue;
        if (!ally.isSpotFree(s.x, s.y, r * 0.98)) continue;
        spots.push(s);
      }
      if (!spots.length) return null;
      return { ally, spot: spots[Math.floor(Math.random() * spots.length)] };
    },
    teleport({ ally, spot }) {
      const e = this.enemy;
      if (e.dead || ally.dead || ally.isMoving || !ally.isSpotFree(spot.x, spot.y, ally.radius * 0.98)) return;
      sfx('w7_teleport');
      this.anims.cast(e, 0xb388ff, 600);
      this.anims.beam(this.scene, e.x, e.y, ally.x, ally.y, 0xd1b3ff, 450);
      e.bark('¡Teletransporte!', '#D1B3FF', 0, 26);
      this.api.burst('star', ally.x, ally.y, 10, 0xb388ff);
      const Body = M().Body;
      Body.setPosition(ally.body, spot);
      Body.setVelocity(ally.body, { x: 0, y: 0 });
      Body.setAngle(ally.body, 0);
      Body.setAngularVelocity(ally.body, 0);
      ally.softLandUntil = (this.scene.gameTime || 0) + 600;
      if (this.scene.destruction) this.scene.destruction.wakeAll();
      this.anims.appear(ally, { from: 'portal', duration: 380 });
    },
    onDeath() {
      for (const w of this.walls) fadeOutBlock(this, w.b);
      this.walls = [];
    },
    debug() {
      this.prune();
      return { walls: this.walls.length };
    },
  },
};
