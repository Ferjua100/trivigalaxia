// lairKit — base común de los SEIS JEFES ADICIONALES 4.0 (Reina Araña, Coloso Mecánico, Fénix Oscuro, Kraken de
// Cristal, Rey Esqueleto y Devorador de Meteoritos). Dueño: agente `bosses`.
//
// `LairBoss extends BossBase` añade lo que comparten los seis (cada jefe solo escribe sus reglas):
//  · PIEZAS de combate (`bp_*`): objetos con dibujo propio y, si son sólidos, cuerpo propio que SOLO choca con los
//    pájaros (telarañas, brazos, cañones, tentáculos, orbes, meteoritos…). Tienen vida en GOLPES (1-3): un pájaro
//    = 1 golpe, una explosión = 2. Así un niño sabe siempre cuánto le falta (puntitos sobre la pieza).
//      addPiece({key, x, y, size, hits, solid, label, onBreak, onTouch, touchR, …}) · hitPiece · breakPiece · removePiece
//  · PROYECTILES visuales con parábola (`shoot`) y golpes a las estructuras (`blast`): los ataques del jefe actúan
//    sobre el escenario y las defensas, nunca «quitan vidas»: un fallo no castiga.
//  · RUEDA DE ATAQUES: `wheel()` → ids; se elige el primero que hoy tenga objetivo. Todos avisan (anillo o flecha).
//  · SUELO DE VIDA (`hpFloor`): las fases no se saltan aunque un turno salga redondo.
//  · ACERTAR A LA PRIMERA (`this.firstTry`): efecto extra propio de cada jefe (quemar una telaraña, frenar un meteorito…).
//    Tras un fallo el juego explica la cuenta y vuelve a preguntar: el acierto del reintento da el golpe matemático normal.
//  · VARIANTE LEGENDARIA (`this.legend`: variant 'legendary' o 'ascended'): `static legendPhases` sustituye las fases
//    y cada jefe añade ataques; en la última fase las preguntas son de factor oculto (7 × ? = 56).
//  · Jefe clavado en su sitio (`homeX`; con `hoverY` flota), aturdimiento por turnos (`stunFor`), esbirros (`summon`),
//    explosiones que alcanzan a las piezas, limpieza completa en destroy().
//  · Estado para pruebas: debugState() (lo expone __MB.bossState(), ver v4/index.js).
import BossBase, { bossTheme } from '../BossBase.js';
import AudioManager from '../../../core/AudioManager.js';
import PlaceholderFactory from '../../../core/PlaceholderFactory.js';
import * as Telegraph from '../../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y } from '../../../config/constants.js';
import { markBird, BIRD_BIT, DOME_CAT } from '../../../systems/mechanics/v3util.js';

export const M = () => Phaser.Physics.Matter.Matter;
export const sfx = (name, opts) => AudioManager.play(name, opts);
export { Telegraph, GROUND_Y, DEPTHS, PlaceholderFactory };

// ---------------------------------------------------------------------------------------------------------------
// MÚSICA PROPIA de cada jefe adicional (bossTheme de BossBase): seis temas distintos
// ---------------------------------------------------------------------------------------------------------------
const THEMES = {
  // Reina Araña: vals siniestro y juguetón, pizzicato que «corretea»
  lair_spider: { root: 52, scale: [0, 2, 3, 5, 7, 8, 11], bpm: 132, leadType: 'triangle', bassType: 'triangle', drums: 'rock', prog: [0, 0, 3, 4], bass: [0, null, 4, null, 0, null, 4, 2, 0, null, 4, null, 2, null, 4, null], lead: [7, null, 6, 7, 9, null, 7, null, 4, null, 2, 4, 6, null, 4, null, 7, 9, 11, null, 9, 7, 6, null, 4, null, 6, null, 7, null, null, null] },
  // Coloso Mecánico: marcha de fábrica, onda cuadrada y bajo de sierra
  lair_colossus: { root: 45, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 118, leadType: 'square', bassType: 'sawtooth', drums: 'march', prog: [0, 0, 3, 5], bass: [0, 0, null, 0, 4, null, 0, null, 0, 0, null, 0, 7, null, 4, null], lead: [0, null, null, 2, 4, null, 2, null, 0, null, null, null, 4, null, 7, null, 6, null, null, 4, 2, null, 4, null, 0, null, 2, null, 0, null, null, null] },
  // Fénix Oscuro: rápido y dramático, arpegios que suben como llamas
  lair_phoenix: { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 152, leadType: 'sawtooth', bassType: 'triangle', drums: 'rock', prog: [0, 5, 3, 4], bass: [0, null, 0, 4, null, 0, null, 4, 0, null, 0, 4, null, 7, null, 4], lead: [0, 2, 4, 7, 9, 7, 4, 2, 0, 2, 4, 7, 11, 9, 7, 4, 9, null, 7, null, 4, null, 2, null, 4, 7, 9, 11, 14, null, null, null] },
  // Fénix renacido: el mismo motivo en mayor, luminoso
  lair_phoenix2: { root: 53, scale: [0, 2, 4, 5, 7, 9, 11], bpm: 160, leadType: 'triangle', bassType: 'triangle', drums: 'rock', prog: [0, 4, 5, 3], bass: [0, null, 0, 4, null, 0, null, 4, 0, null, 0, 4, null, 7, null, 4], lead: [0, 2, 4, 7, 9, 7, 4, 2, 0, 2, 4, 7, 11, 9, 7, 4, 9, null, 7, null, 4, null, 2, null, 4, 7, 9, 11, 14, null, null, null] },
  // Kraken de Cristal: profundo y ondulante, campanas de cristal
  lair_kraken: { root: 48, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 108, leadType: 'sine', bassType: 'sine', drums: 'rock', prog: [0, 3, 0, 4], bass: [0, null, null, 0, null, null, 4, null, 0, null, null, 0, null, 2, 4, null], lead: [9, null, 7, null, 4, null, 7, null, 9, null, 11, null, 9, null, null, null, 7, null, 4, null, 2, null, 4, null, 7, null, 9, null, 7, null, null, null] },
  // Rey Esqueleto: danza macabra de xilófono (huesos)
  lair_skeleton: { root: 47, scale: [0, 2, 3, 5, 7, 8, 11], bpm: 140, leadType: 'square', bassType: 'triangle', drums: 'march', prog: [0, 0, 4, 3], bass: [0, null, 7, null, 0, null, 7, null, 0, null, 7, null, 4, null, 7, null], lead: [7, 7, null, 7, 9, null, 7, null, 4, 4, null, 4, 6, null, 4, null, 7, null, 9, 11, 9, null, 7, null, 6, null, 4, null, 7, null, null, null] },
  // Devorador de Meteoritos: épica espacial pesada
  lair_meteor: { root: 43, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 126, leadType: 'sawtooth', bassType: 'sawtooth', drums: 'rock', prog: [0, 3, 5, 4], bass: [0, null, 0, null, 0, 0, null, 4, 0, null, 0, null, 7, null, 4, null], lead: [4, null, null, null, 7, null, null, 4, 9, null, null, null, 7, null, 4, null, 2, null, null, null, 4, null, 7, null, 11, null, 9, null, 7, null, null, null] },
};
for (const [id, def] of Object.entries(THEMES)) AudioManager.registerMusic(id, bossTheme(def));

export default class LairBoss extends BossBase {
  static bossId = 'lairBase';
  static legendPhases = null;
  static config = {
    density: 0.006,
    points: 36000,
    spriteScale: 1.25,
    noRotate: true,
    streakMode: 'every',
    mercyOnRefill: true,
    guardsFleeOnDefeat: true,
    maxHitRatio: 0.06, // los pájaros ayudan, pero el combate lo deciden los aciertos y las mecánicas de cada jefe
    maxTurnRatio: 0.09, // (los «golpes dobles» de un jefe aturdido doblan también estos topes; legendario: ×0,75)
    impactScale: 0.35,
    attackEvery: 1, // actúa (avisando) al final de cada turno; aturdido se salta turnos
    counterOnWrong: null, // un fallo no trae castigo: solo se pierde el golpe matemático
    // auditoría 4.0: PÁJARO CARGADO en todo el combate (ver BossBase): el acierto solo no basta; hay que golpear al
    // jefe, a una de sus piezas o a un esbirro con el pájaro de ese turno para soltar toda la descarga
    charge: { keep: 0.5, lastPhases: 99 },
    refills: 4,
    introMs: 2400,
    refillBirds: ['red', 'black'],
  };

  // ------------------------------------------------------------------ montaje
  init() {
    const s = this.scene;
    this.legend = this.variant === 'legendary' || this.variant === 'ascended';
    if (this.legend) {
      this.refillsLeft += 1; // combate más largo: una tanda más de refuerzos (cada una trae su tregua)
      this.cfg.maxHitRatio *= 0.75;
      this.cfg.maxTurnRatio *= 0.75;
    }
    this.missed = false; // ¿ha fallado alguna pregunta en este turno?
    this.firstTry = false; // el último acierto, ¿fue a la primera? (da el efecto extra de cada jefe)
    const LP = this.constructor.legendPhases;
    if (this.legend && LP && LP.length) {
      const extra = LP.length - this.phases.length;
      this.phases = LP;
      if (extra > 0 && this.hud && this.hud.phaseText) this.hud.phaseText.x -= 30 * extra;
    }
    if (this.hud && this.hud.name && this.hud.phaseText) {
      // nombres largos («EL DEVORADOR DE METEORITOS»): letra menor para no pisar el nombre de la fase
      const long = String(this.bossName || '').length > 21;
      this.hud.name.setFontSize(long ? 17 : 22);
      this.hud.phaseText.setFontSize(long ? 16 : 19);
    }
    // la vida pasa por hpFloor(): las fases no se saltan
    let hp = this.hp;
    Object.defineProperty(this, 'hp', {
      configurable: true,
      enumerable: true,
      get: () => hp,
      set: (v) => {
        hp = this.filterHp(Math.max(v, this.hpFloor()), hp);
      },
    });
    this.homeX = this.body.position.x;
    this.hoverY = null;
    this.pieces = [];
    this.shots = [];
    this.minions = [];
    this.timers = [];
    this.cache = { turn: -1 };
    this.stunTurns = 0;
    this.phaseTurn = -1;
    this.seen = {}; // ataques y fases observados (pruebas)
    this.lastShotPath = []; // por dónde voló el último pájaro (telarañas, brazo que tapa…)
    this.path = [];
    this.pathAt = 0;
    // las explosiones (pájaro bomba, TNT) también alcanzan a las piezas: se envuelve explode() de ESTA escena
    const d = s.destruction;
    if (d && typeof d.explode === 'function' && !d.__lairWrap) {
      const orig = d.explode;
      const own = Object.prototype.hasOwnProperty.call(d, 'explode');
      const wrapped = (x, y, o = {}) => {
        const r = orig.call(d, x, y, o);
        if (!this.dead && !this.defeating) this.onExplosion(x, y, o || {});
        return r;
      };
      d.explode = wrapped;
      d.__lairWrap = () => {
        if (own) d.explode = orig;
        else delete d.explode;
        delete d.__lairWrap;
      };
    }
    s.api.birds().forEach(markBird);
    this.setup();
  }

  /** Para cada jefe: piezas iniciales, capas… */
  setup() {}

  /** Para jefes con reglas propias sobre la vida (el Fénix no muere la primera vez) */
  filterHp(v) {
    return v;
  }

  /** SUELO DE VIDA (como Kronos): una fase intermedia dura al menos el turno en que empieza y el siguiente */
  hpFloor() {
    if (this.dead || this.defeating || !this.phases) return -Infinity;
    const last = this.phases.length - 1;
    const ph = this.phases[this.phase] || {};
    const age = this.phase > 0 ? this.turns - this.phaseTurn : 99;
    if (this.phase >= last) return age === 0 ? 1 : -Infinity;
    if (age <= 1 && typeof ph.until === 'number') return ph.until * this.maxHp + 1;
    const next = this.phases[this.phase + 1] || {};
    if (typeof next.until === 'number') return next.until * this.maxHp + 1;
    return typeof ph.until === 'number' ? ph.until * this.maxHp * 0.5 : 1;
  }

  enterPhase(i) {
    this.phaseTurn = this.turns;
    this.attackIdx = 0; // cada fase empieza por su ataque propio (el primero de su rueda)
    this.seen[`phase${i}`] = true;
    super.enterPhase(i);
  }

  get lastPhase() {
    return this.phase >= this.phases.length - 1;
  }

  getQuestionConstraints() {
    const base = super.getQuestionConstraints();
    // legendario, fase final: factor oculto (7 × ? = 56)
    if (!this.dead && this.legend && this.lastPhase) return { ...(base || {}), hidden: true };
    return base;
  }

  // ------------------------------------------------------------------ utilidades
  after(ms, fn) {
    const s = this.scene;
    const t = s.time.delayedCall(ms, () => {
      if (s.sys.isActive() && !this.dead) fn();
    });
    this.timers.push(t);
    return t;
  }

  /** Objetivo de un ataque calculado UNA vez por turno (la rueda y attack() lo piden dos veces) */
  targetFor(id, fn) {
    if (this.cache.turn !== this.turns) this.cache = { turn: this.turns };
    if (!(id in this.cache)) this.cache[id] = fn();
    return this.cache[id];
  }

  /** x libre en el suelo entre lo y hi (sin bloques ni enemigos a menos de r) */
  freeX(lo, hi, r = 60, y = GROUND_Y - 40) {
    const api = this.scene.api;
    for (let k = 0; k < 14; k++) {
      const x = Phaser.Math.Between(Math.round(lo), Math.round(hi));
      if (this.scene.terrain && this.scene.terrain.holeAt && this.scene.terrain.holeAt(x)) continue;
      if (api.blocksInRadius(x, y, r).length || api.enemiesInRadius(x, y, r + 10).length) continue;
      if (this.pieces.some((p) => !p.dead && Math.abs(p.x - x) < r + p.r && Math.abs(p.y - y) < r + p.r)) continue;
      return x;
    }
    return null;
  }

  /** Bloques sueltos que el jugador tiene delante del jefe, agrupados: centro del montón más alto (o null) */
  structureSpot(avoidX = null) {
    const list = this.scene.api
      .blocks()
      .filter((b) => !b.dead && !b.body.isStatic && !b.invulnerable && b.material !== 'tnt' && !b.lairOwn && b.x > 1150 && b.x < this.x - this.radius - 60 && (avoidX == null || Math.abs(b.x - avoidX) > 150))
      .sort((a, b) => a.y - b.y);
    if (!list.length) return null;
    const top = list[0];
    const group = list.filter((b) => Math.abs(b.x - top.x) < 90);
    return { x: group.reduce((n, b) => n + b.x, 0) / group.length, y: Math.min(group.reduce((n, b) => n + b.y, 0) / group.length, GROUND_Y - 50) };
  }

  /** Golpe a las estructuras de un radio (nunca al TNT ni a lo invulnerable) */
  blast(x, y, R = 110, dmg = 150, { lift = -4, tint = 0xffffff, src = null } = {}) {
    const s = this.scene;
    const source = src || { type: 'boss', id: this.bossType };
    s.api.burst('dust', x, y + 20, 14, tint);
    for (const b of s.api.blocksInRadius(x, y, R)) {
      if (b.invulnerable || b.body.isStatic || b.material === 'tnt') continue;
      const d = Math.hypot(b.x - x, b.y - y);
      s.api.damage(b, dmg * (1 - (d / R) * 0.5), source);
      if (!b.dead) M().Body.setVelocity(b.body, { x: (b.x - x) * 0.04, y: lift });
    }
    if (s.destruction) s.destruction.wakeAll();
  }

  /** Proyectil visual: vuela en parábola de (x0,y0) a (x1,y1) y llama a onHit al llegar */
  shoot({ key, x0, y0, x1, y1, ms = 700, size = 70, arc = 120, spin = 0.15, tint = null, add = false, trail = null, onHit = null }) {
    const s = this.scene;
    PlaceholderFactory.ensure(s, key);
    const im = s.add.image(x0, y0, key).setDepth(DEPTHS.fx + 1);
    im.setScale(size / Math.max(im.width, im.height, 1));
    if (tint != null) im.setTint(tint);
    if (add) im.setBlendMode('ADD');
    const o = { t: 0 };
    const shot = { im, tween: null };
    shot.tween = s.tweens.add({
      targets: o,
      t: 1,
      duration: ms,
      onUpdate: () => {
        if (!im.scene) return;
        im.x = x0 + (x1 - x0) * o.t;
        im.y = y0 + (y1 - y0) * o.t - arc * 4 * o.t * (1 - o.t);
        im.rotation += spin;
        if (trail && Math.random() < 0.5) s.api.burst('spark', im.x, im.y, 1, trail);
      },
      onComplete: () => {
        if (im.scene) im.destroy();
        this.shots = this.shots.filter((x) => x !== shot);
        if (onHit && s.sys.isActive() && !this.dead) onHit(x1, y1);
      },
    });
    this.shots.push(shot);
    return shot;
  }

  /** Invoca un esbirro (se lleva la cuenta en this.minions) */
  summon(def, anim = 'portal') {
    this.scene.api.spawnEnemy(def, { anim, onCreated: (e) => this.minions.push(e) });
  }

  /** Esbirros vivos: los que invocó y, si la clase declara `static minionType`, todos los de ese tipo que haya en la arena */
  minionsAlive() {
    this.minions = this.minions.filter((e) => e && !e.dead);
    const type = this.constructor.minionType;
    if (!type) return this.minions.length;
    return (this.scene.enemies || []).filter((e) => e && !e.dead && e.type === type).length;
  }

  /** Aturdido n turnos (no ataca) con estrellitas */
  stunFor(turns = 1, ms = 2200) {
    this.stunTurns = Math.max(this.stunTurns, turns);
    this.stun(ms);
  }

  // ------------------------------------------------------------------ piezas
  addPiece(o) {
    const s = this.scene;
    PlaceholderFactory.ensure(s, o.key);
    const sp = s.add.image(o.x, o.y, o.key).setDepth(DEPTHS.enemies + (o.depth ?? 0.7));
    if (o.flipX) sp.setFlipX(true);
    if (o.flipY) sp.setFlipY(true);
    if (o.tint != null) sp.setTint(o.tint);
    if (o.add) sp.setBlendMode('ADD');
    const size = o.size || 100;
    const p = {
      id: o.id || o.key,
      kind: o.kind || o.key,
      key: o.key,
      sprite: sp,
      x: o.x,
      y: o.y,
      size,
      r: o.r ?? size * 0.4,
      hits: o.hits ?? 1,
      maxHits: o.hits ?? 1,
      rot: o.rot || 0,
      spin: o.spin || 0,
      alpha: o.alpha ?? 1,
      pop: 0.1,
      flash: 0,
      bob: o.bob ?? 5,
      phase: Math.random() * 6.28,
      dead: false,
      solid: o.solid !== false,
      explodable: o.explodable !== false,
      label: o.label || null,
      color: o.color ?? 0xffffff,
      onBreak: o.onBreak || null,
      onTouch: o.onTouch || null,
      touchR: o.touchR ?? size * 0.4,
      touched: new Set(),
      lastHit: -1e9,
      body: null,
      data: o.data || {},
    };
    if (p.solid) {
      const body = s.matter.add.circle(o.x, o.y, p.r, { isStatic: true, label: 'lair_piece', restitution: 0.3, friction: 0.4, collisionFilter: { category: DOME_CAT, mask: BIRD_BIT, group: 0 } }, 18);
      body.mbEntity = {
        kind: 'bossPart',
        dead: false,
        get x() {
          return p.x;
        },
        get y() {
          return p.y;
        },
        radius: p.r,
        takeDamage: (amount, source) => {
          if (amount >= 1 && !(s.destruction && s.destruction.inGrace())) this.hitPiece(p, 1, source && source.type === 'bird' ? 'bird' : 'impact');
          return false;
        },
      };
      p.body = body;
    }
    s.tweens.add({ targets: p, pop: 1, duration: 380, ease: 'Back.easeOut' });
    this.pieces.push(p);
    return p;
  }

  piecesOf(kind) {
    return this.pieces.filter((p) => !p.dead && p.kind === kind);
  }

  /** Golpe a una pieza: n golpes; why = 'bird' | 'impact' | 'explosion' | 'math' | 'streak' | 'mercy' */
  hitPiece(p, n = 1, why = 'bird') {
    if (!p || p.dead || this.dead || this.defeating) return false;
    const now = this.scene.gameTime || 0;
    if ((why === 'bird' || why === 'impact') && now - p.lastHit < 350) return false; // un choque = un golpe
    p.lastHit = now;
    if (why === 'bird' || why === 'explosion') this.chargeTouched = true; // pájaro cargado: romper sus piezas también descarga
    p.hits -= n;
    p.flash = 1;
    this.scene.api.burst('spark', p.x, p.y, 8, p.color);
    if (p.hits <= 0) {
      this.breakPiece(p, why);
      return true;
    }
    sfx('lair_piece_hit', { minGap: 0.08 });
    this.scene.api.floatText(p.x, p.y - p.size * 0.55, p.hits === 1 ? '¡Un golpe más!' : `¡Faltan ${p.hits} golpes!`, { color: '#FFE082', size: 26 });
    return false;
  }

  breakPiece(p, why = 'bird') {
    if (!p || p.dead) return;
    const s = this.scene;
    p.dead = true;
    p.hits = 0;
    this.dropBody(p);
    sfx('lair_piece_break', { minGap: 0.05 });
    s.api.burst('spark', p.x, p.y, 16, p.color);
    s.api.burst('star', p.x, p.y, 4, p.color);
    if (p.label) s.api.floatText(p.x, p.y - p.size * 0.5, p.label, { color: '#FFFFFF', size: 28 });
    const sp = p.sprite;
    if (sp && sp.scene) {
      const dir = p.x < this.x ? -1 : 1;
      s.tweens.add({ targets: sp, x: sp.x + dir * 90, y: sp.y - 120, angle: sp.angle + dir * 200, alpha: 0, scaleX: sp.scaleX * 0.5, scaleY: sp.scaleY * 0.5, duration: 520, ease: 'Quad.easeOut', onComplete: () => sp.destroy() });
    }
    this.pieces = this.pieces.filter((x) => x !== p);
    if (p.onBreak) p.onBreak(why, p);
    this.onPieceBroken(p, why);
  }

  /** Quita una pieza sin contarla como rota (se retira, se la come, cambia de sitio…) */
  removePiece(p, { fade = 260 } = {}) {
    if (!p || p.dead) return;
    p.dead = true;
    this.dropBody(p);
    const sp = p.sprite;
    if (sp && sp.scene) {
      if (fade > 0 && this.scene.sys.isActive()) this.scene.tweens.add({ targets: sp, alpha: 0, scaleX: sp.scaleX * 0.4, scaleY: sp.scaleY * 0.4, duration: fade, onComplete: () => sp.destroy() });
      else sp.destroy();
    }
    this.pieces = this.pieces.filter((x) => x !== p);
  }

  dropBody(p) {
    const body = p.body;
    if (!body) return;
    p.body = null;
    body.collisionFilter.mask = 0;
    if (body.mbEntity) body.mbEntity.dead = true;
    const s = this.scene;
    const rm = () => {
      try {
        s.matter.world.remove(body);
      } catch (e) {
        /* ya eliminado */
      }
    };
    // nunca dentro del paso de física (puede venir de un choque)
    if (s.api && s.sys.isActive()) s.api.defer(rm);
    else rm();
  }

  /** Para cada jefe */
  onPieceBroken(piece, why) {}

  onExplosion(x, y, o) {
    const R = (o.radius || 200) * 0.85;
    for (const p of this.pieces.slice()) {
      if (p.dead || !p.explodable) continue;
      if (Math.hypot(p.x - x, p.y - y) <= R + p.r) this.hitPiece(p, 2, 'explosion');
    }
  }

  updatePieces(time, dt) {
    const birds = this.scene.api.birds();
    for (const p of this.pieces) {
      if (p.dead) continue;
      const sp = p.sprite;
      if (!sp.scene) continue;
      if (p.spin) p.rot += (p.spin * dt) / 1000;
      const y = p.y + (p.bob ? Math.sin(time * 0.003 + p.phase) * p.bob : 0);
      let x = p.x;
      if (p.flash > 0) {
        p.flash = Math.max(0, p.flash - dt / 260);
        x += Math.sin(time * 0.09) * 5 * p.flash;
        if (p.flash > 0.5) sp.setTintFill(0xffffff);
        else if (p.tintBase != null) sp.setTint(p.tintBase);
        else sp.clearTint();
      }
      sp.setPosition(x, y);
      sp.rotation = p.rot;
      sp.setScale((p.size / Math.max(sp.width, sp.height, 1)) * p.pop);
      sp.setAlpha(p.alpha);
      if (p.body) M().Body.setPosition(p.body, { x: p.x, y: p.y });
      if (p.onTouch) {
        for (const b of birds) {
          if (!b || b.dead || !b.body || p.touched.has(b)) continue;
          if (Math.hypot(b.x - p.x, b.y - p.y) <= p.touchR + (b.radius || 20)) {
            p.touched.add(b);
            p.onTouch(b, p);
            if (p.dead) break;
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------ daño
  /** Multiplicador de daño físico según el estado del jefe (aturdido, oculto…). 0 = no le llega. */
  dmgMult() {
    return 1;
  }

  takeDamage(amount, source = null, point = null) {
    if (this.dead || this.defeating) return false;
    const m = this.dmgMult(source, point);
    if (m <= 0) {
      if (amount > 6 && point) this.scene.api.burst('spark', point.x, point.y, 4, 0xffffff);
      return false;
    }
    if (m === 1) return super.takeDamage(amount, source, point);
    // el multiplicador también mueve los topes por golpe y por turno (si no, «golpes dobles» no se notaría)
    const c = this.cfg;
    const hit = c.maxHitRatio;
    const turn = c.maxTurnRatio;
    c.maxHitRatio = hit * m;
    c.maxTurnRatio = turn * Math.max(1, m);
    try {
      return super.takeDamage(amount * m, source, point);
    } finally {
      c.maxHitRatio = hit;
      c.maxTurnRatio = turn;
    }
  }

  // ------------------------------------------------------------------ turnos
  wheel() {
    return [];
  }

  nextScheduledAttack() {
    const list = this.wheel();
    for (let k = 0; k < list.length; k++) {
      const id = list[(this.attackIdx + k) % list.length];
      const def = this.attackDefs[id];
      if (def && (!def.target || def.target(this))) {
        this.attackIdx += k + 1;
        return id;
      }
    }
    this.attackIdx++;
    return this.idleAttack();
  }

  /** Ataque «de relleno» cuando ninguno de la rueda tiene objetivo (null = no hace nada) */
  idleAttack() {
    return null;
  }

  attack(id, opts) {
    const ms = super.attack(id, opts);
    if (ms) this.seen[id] = (this.seen[id] || 0) + 1;
    return ms;
  }

  /** Para cada jefe: lo que pasa al acabar el turno ANTES de atacar (meteoritos que avanzan…). → ms extra de espera */
  turnStep() {
    return 0;
  }

  /** ACERTAR A LA PRIMERA (sin fallar antes en este turno) activa el efecto extra de cada jefe: this.firstTry */
  onAnswer(info) {
    if (this.dead) return;
    if (!info.correct) this.missed = true;
    this.firstTry = !!info.correct && !this.missed;
    super.onAnswer(info);
  }

  onBirdUpdate(bird, time) {
    if (!bird || bird.dead || time - this.pathAt < 90 || bird !== this.scene.api.currentBird()) return;
    this.pathAt = time;
    if (this.path.length < 80) this.path.push({ x: bird.x, y: bird.y });
  }

  /** Altura por la que pasó el último pájaro al cruzar x (o null) */
  pathYAt(x) {
    let best = null;
    for (const p of this.lastShotPath) if (best == null || Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
    return best && Math.abs(best.x - x) < 140 ? best.y : null;
  }

  onTurnResolved() {
    if (this.path.length > 3) this.lastShotPath = this.path;
    this.path = [];
    this.missed = false;
    if (this.dead || this.defeating) return null;
    const extra = this.turnStep() || 0;
    const focus = { waitMs: extra + 200, focusX: this.x - 960 };
    if (this.dead || this.defeating) return null;
    if (this.stunTurns > 0) {
      this.stunTurns--;
      this.turns++;
      this.pendingCounter = false;
      if (this.stunTurns === 0) this.onStunEnd();
      return extra ? focus : null;
    }
    const r = super.onTurnResolved();
    if (!r) return extra ? focus : null;
    return { waitMs: r.waitMs + extra, focusX: r.focusX };
  }

  onStunEnd() {}

  onLaunch(bird) {
    super.onLaunch(bird);
    if (this.path.length > 3) this.lastShotPath = this.path;
    if (bird === this.scene.api.currentBird()) this.path = [];
    this.scene.api.birds().forEach(markBird);
    if (bird) markBird(bird);
  }

  onBirdSpawn() {
    this.scene.api.birds().forEach(markBird);
  }

  onMercy() {
    for (const p of this.pieces.slice()) if (p.data && p.data.defense) this.breakPiece(p, 'mercy');
    this.stunTurns = 0;
  }

  // ------------------------------------------------------------------ por frame
  update(time, dt) {
    const b = this.body;
    if (!this.dead && b && this.homeX != null) {
      if (this.hoverY != null) {
        b.ignoreGravity = true;
        M().Body.setPosition(b, { x: this.homeX, y: this.hoverY });
        M().Body.setVelocity(b, { x: 0, y: 0 });
      } else if (Math.abs(b.position.x - this.homeX) > 0.5 || Math.abs(b.velocity.x) > 0.01) {
        M().Body.setPosition(b, { x: this.homeX, y: b.position.y });
        M().Body.setVelocity(b, { x: 0, y: b.velocity.y });
      }
    }
    // pájaro cargado: derribar a un esbirro durante el vuelo también suelta la descarga
    if (this.minions.some((e) => e && e.dead)) {
      if (this.charge > 0 && this.scene.state === 'FLIGHT') this.chargeTouched = true;
      this.minions = this.minions.filter((e) => e && !e.dead);
    }
    super.update(time, dt);
    if (!this.dead) this.updatePieces(time, dt);
  }

  drawFx(time) {
    super.drawFx(time);
    const g = this.fxG;
    // puntitos de vida de las piezas con más de un golpe
    for (const p of this.pieces) {
      if (p.dead || p.maxHits < 2 || p.hidePips) continue;
      const w = 14;
      const x0 = p.x - ((p.maxHits - 1) * w) / 2;
      const y = p.y - p.size * 0.5 - 8;
      for (let i = 0; i < p.maxHits; i++) {
        g.fillStyle(0x2b2d42, 1).fillCircle(x0 + i * w, y, 6);
        g.fillStyle(i < p.hits ? 0xffc93c : 0x6b7280, 1).fillCircle(x0 + i * w, y, 4);
      }
    }
    this.drawExtra(g, time);
  }

  drawExtra() {}

  // ------------------------------------------------------------------ pruebas
  extraState() {
    return {};
  }

  debugState() {
    return {
      id: this.bossType,
      phase: this.phase,
      phases: this.phases.length,
      phaseName: (this.phases[this.phase] || {}).name,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      variant: this.variant,
      legend: this.legend,
      turns: this.turns,
      stun: this.stunTurns,
      shield: this.shieldUp(),
      pieces: this.pieces.filter((p) => !p.dead).map((p) => ({ id: p.id, kind: p.kind, hits: p.hits, x: Math.round(p.x), y: Math.round(p.y) })),
      minions: this.minionsAlive(),
      seen: { ...this.seen },
      dead: this.dead,
      ...this.extraState(),
    };
  }

  // ------------------------------------------------------------------ final
  /** Trocitos que saltan (derrotas, piezas grandes) */
  chunk(key, x, y, { scale = 0.1, tint = null } = {}) {
    const s = this.scene;
    PlaceholderFactory.ensure(s, key);
    const c = s.add.image(x, y, key).setDepth(DEPTHS.fx);
    c.setScale(scale * Phaser.Math.FloatBetween(0.7, 1.3));
    if (tint != null) c.setTint(tint);
    const vx = Phaser.Math.Between(-260, 260);
    const vy = -Phaser.Math.Between(250, 520);
    const o = { t: 0 };
    s.tweens.add({
      targets: o,
      t: 1,
      duration: 900,
      onUpdate: () => {
        c.x = x + vx * o.t;
        c.y = y + vy * o.t + 1100 * o.t * o.t;
        c.rotation += 0.2;
        c.setAlpha(1 - Math.max(0, o.t - 0.75) * 4);
      },
      onComplete: () => c.destroy(),
    });
  }

  /** Quita todas las piezas sin avisar a onPieceBroken (final del combate o cierre de la escena). fly = salen volando */
  clearPieces(fly = false) {
    const alive = this.scene && this.scene.sys.isActive();
    for (const p of this.pieces.slice()) {
      p.dead = true;
      this.dropBody(p);
      const sp = p.sprite;
      if (!sp || !sp.scene) continue;
      if (fly && alive) this.scene.tweens.add({ targets: sp, y: sp.y - 100, angle: sp.angle + 160, alpha: 0, duration: 500, onComplete: () => sp.destroy() });
      else sp.destroy();
    }
    this.pieces = [];
  }

  clearShots() {
    for (const sh of this.shots) {
      if (sh.tween) sh.tween.remove();
      if (sh.im && sh.im.scene) sh.im.destroy();
    }
    this.shots = [];
  }

  kill() {
    if (this.dead) return;
    this.seen.defeated = true;
    this.clearShots();
    this.clearPieces(true);
    if (this.body) this.body.ignoreGravity = this.hoverY != null;
    super.kill();
  }

  destroy() {
    for (const t of this.timers || []) if (t && t.remove) t.remove(false);
    this.timers = [];
    this.clearShots();
    this.clearPieces(false);
    const d = this.scene && this.scene.destruction;
    if (d && d.__lairWrap) d.__lairWrap();
    if (this.scene && this.scene.tweens) this.scene.tweens.killTweensOf(this);
    super.destroy();
  }
}
