// BossBase — marco de JEFES de la EXPANSIÓN 2.0 (dueño: agente bosses-a).
// Extiende el jefe v1 (entities/Boss.js): los niveles SIN bossType siguen usando Boss tal cual.
// Entrada de nivel: {type:'boss', bossType:'golem', x, y, hp?, questionsToDefeat?, bossName?, ...overrides}
//
// Qué aporta (todo configurable con `static config` en cada subclase, ver DEFAULTS):
//  - FASES por vida (until: ratio de vida) o por aciertos (answers: n). Cada fase puede forzar tablas
//    (tables/factors → getQuestionConstraints), traer sus ataques, regenerar escudo y dar invulnerabilidad.
//  - ATAQUES con AVISO previo (anillo/flecha de ui/Telegraph) y luego la acción. Incluidos:
//    rebuild (levanta un bloque), shield (regenera escudo), summon (invoca un gremlin, máx. maxSummons),
//    quake (temblor sin daño), heal (cura poca vida, sin pasar de la fase). Las subclases añaden más en
//    `static attacks = {id: {target(boss)→{x,y,radius,arrow?}, run(boss, target)}}`.
//  - ESCUDO (shield) y ARMADURA (armor: placas) que solo rompen ciertos orígenes (breakBy).
//  - PUNTOS DÉBILES (weakPoints) con multiplicador de daño. Ventanas de INVULNERABILIDAD (solo física).
//  - MATEMÁTICAS: acierto → golpe matemático (Boss.mathStrike; el escudo lo absorbe y se rompe);
//    racha ≥ streakToBreak → defensas abajo; fallo → contraataque NO punitivo (nunca derrota por sí solo).
//  - HUD grande en pantalla (nombre + barra + marcas por acierto + chapas de fase).
//  - INTRO cinemática (cámara, rótulo con el nombre, música 'boss') y SECUENCIA DE DERROTA
//    (cámara lenta, explosiones, confeti) — canWin() espera a que termine.
//  - Recompensa exclusiva: onBossDefeated(boss) llega a todos los sistemas (RewardsSystem) con
//    boss.bossType y boss.cfg.reward.
//  - REGLA DE REFUERZOS (jugabilidad 8-9 años): si se acaban los pájaros con el jefe vivo, llegan
//    `refillBirds` (por defecto 2 Rojos) hasta `refills` veces (por defecto 3). Ver EXPANSION_SPEC.
//    (bosses-a: también si el jefe ya cayó pero quedan gremlins de su guardia: nunca "ganar al jefe y perder").
//
// AÑADIDOS de bosses-a (todo opcional y compatible: sin estos campos el jefe se comporta como antes):
//  - config: noRotate, spriteScale, streakMode ('atLeast' | 'every'), explosionHitsParts, maxHitRatio,
//    maxTurnRatio, impactScale, layers[], introMs, mercyOnRefill/mercyTurns (tregua con los refuerzos:
//    mercy(), inMercy(), onMercy()), guardsFleeOnDefeat (su guardia huye al caer). Piezas de armadura: spin, cover, mathBlock, mathDamage,
//    explosionMult, label, drawArc. Fases: until:'event' (solo avanza con advancePhase()).
//  - Capas animables: addLayer(key, {u, v, scale, depth, part, anim, orbit, angle, alpha, flipX, proc}),
//    layerFor(partId), hideLayer(l, {fling}), showLayer(l), bodyIsProcedural().
//  - Piezas: damagePart(part, amount, source, point), partById(id), intactParts(), restorePart(id, ratio).
//  - Ganchos nuevos para subclases: absorbMath(), onPartBroken(part), onStreakBreak(streak), chooseCounter(),
//    onAttackStart(id, target), onIntro(), statusText() (texto sobre la barra del HUD), debugState().
//  - mathDamageMult (multiplica el golpe matemático), boltAt(x, y), hud.setStatus(text|{text,color}).
//  - Música: bossTheme({...}) crea temas propios para AudioManager.registerMusic.

import Boss from '../Boss.js';
import { DEPTHS, FONTS, GAME_W, GAME_H, GROUND_Y, COLORS } from '../../config/constants.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { getCosmetic, isOwned } from '../../data/cosmetics.js';

const M = () => Phaser.Physics.Matter.Matter;

/** Configuración por defecto de cualquier jefe */
export const DEFAULTS = {
  name: 'JEFE',
  title: '¡Cuidado!', // subtítulo del rótulo de la intro
  texture: 'boss_king',
  hurtTexture: 'boss_king_hurt',
  radius: 66,
  hp: 400,
  density: 0.003,
  points: 25000,
  vulnerability: 0.6,
  questionsToDefeat: 5,
  music: 'boss',
  color: 0x7e57c2, // color de la barra del HUD
  phases: [{ name: 'Fase 1' }], // [{name, until?, answers?, tables?, factors?, attacks?, shield?, invulnerableMs?}]
  attackEvery: 2, // ataca cada N turnos resueltos (0 = nunca)
  counterOnWrong: 'rebuild', // ataque tras un fallo (o null)
  shield: null, // {hp: 1 (golpes), breakBy: ['explosion','math','streak'], regen: true}
  armor: [], // [{id, angle (grados, 180 = mirando al tirachinas), arc: 70, hp: 80, breakBy: []}]
  weakPoints: [], // [{dx, dy (en radios), r (en radios), mult: 2}]
  streakToBreak: 3,
  refills: 3,
  refillBirds: ['red', 'red'],
  maxSummons: 2,
  summonType: 'basic',
  intro: true,
  reward: null, // {id, type} recompensa exclusiva (la entrega RewardsSystem)
  // ---- añadidos de bosses-a (todos opcionales; los valores por defecto = comportamiento anterior) ----
  noRotate: false, // true = el jefe no rueda (se mantiene de pie: piezas y capas siempre en su sitio)
  streakMode: 'atLeast', // 'atLeast' = racha ≥ streakToBreak rompe defensas en CADA acierto; 'every' = solo en 3, 6, 9…
  explosionHitsParts: false, // true = una explosión daña TODAS las piezas intactas (con su explosionMult)
  layers: [], // capas animables [{key, u, v, scale, depth, part, anim, orbit}] (ver addLayer)
  spriteScale: 1, // dibujo más grande que el cuerpo físico (jefes gigantes)
  maxTurnRatio: 0, // >0: tope de daño FÍSICO por disparo (fracción de la vida máxima); se reinicia al lanzar
  maxHitRatio: 0, // >0: ningún golpe físico quita más de esa fracción de la vida máxima (evita "un TNT y fuera")
  guardsFleeOnDefeat: false, // true = al caer el jefe, los gremlins que queden huyen (desaparecen)
  mercyOnRefill: false, // true = con cada oleada de refuerzos caen sus defensas (ver mercy())
  mercyTurns: 2,
  // 4.0 (auditoría): PÁJARO CARGADO. {keep: 0.4, lastPhases: 1, ascendedLastPhases: 2}: en las últimas fases el rayo
  // del acierto solo descarga `keep` de su fuerza; el resto CARGA al pájaro, que lo suelta si toca al jefe (o una de sus
  // piezas). Si no le da, esa parte se pierde (sin castigo). Con la tregua de los refuerzos el rayo vuelve a ser completo.
  charge: null,
  impactScale: 1, // daño de choques sin pájaro: los de otro objeto se multiplican por esto; contra el suelo/estáticos
  //                 (el propio jefe asentándose, empujado…) no hacen nada si impactScale < 1
};

/** ¿Encaja el origen de daño con alguna etiqueta de breakBy? (vacío = cualquiera) */
export function sourceMatches(source, list) {
  if (!list || !list.length || list.includes('any')) return true;
  if (!source) return list.includes('impact');
  const t = source.type;
  return list.some((tag) => {
    if (tag === t) return true;
    if (tag === 'ability' && source.ability) return true;
    if (tag.startsWith('ability:')) return source.ability === tag.slice(8);
    if (tag.startsWith('bird:')) return source.birdId === tag.slice(5);
    if (tag.startsWith('explosion:')) return t === 'explosion' && source.by === tag.slice(10);
    return false;
  });
}

// ---------------------------------------------------------------------------
// Música de jefe (añadido bosses-a): crea un tema propio con batería, bajo ostinato y riff.
//   bossTheme({root, scale, bpm, bass:[grados|null ×16], lead:[grados|null ×32], leadType, bassType, pad, drums})
// Devuelve una definición para AudioManager.registerMusic(tema, def) (usa el gancho step()).
// ---------------------------------------------------------------------------
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
export function bossTheme({ root = 57, scale = [0, 2, 3, 5, 7, 8, 10], bpm = 140, bass, lead, leadType = 'square', bassType = 'sawtooth', pad = true, drums = 'rock', prog = [0, 0, 5, 3] }) {
  const deg = (d) => {
    const n = scale.length;
    const oct = Math.floor(d / n);
    return root + scale[((d % n) + n) % n] + oct * 12;
  };
  return {
    root,
    scale,
    bpm,
    lead: leadType,
    bass: bassType,
    prog,
    step(step, delay, stepDur, dest) {
      const i16 = step % 16;
      const bar = Math.floor(step / 16) % prog.length;
      const tr = prog[bar];
      // batería: bombo, caja y charles
      const kick = drums === 'march' ? i16 % 4 === 0 : i16 === 0 || i16 === 6 || i16 === 8 || i16 === 11;
      if (kick) {
        this.tone({ freq: 140, to: 42, dur: 0.16, type: 'sine', vol: 0.5, delay, dest });
        this.noise({ dur: 0.03, vol: 0.06, filter: 'lowpass', freq: 900, delay, dest });
      }
      if (i16 === 4 || i16 === 12) this.noise({ dur: 0.13, vol: 0.14, filter: 'bandpass', freq: 1900, q: 0.9, delay, dest });
      if (drums === 'march' && (i16 === 14 || i16 === 15)) this.noise({ dur: 0.06, vol: 0.07, filter: 'bandpass', freq: 2400, q: 1, delay, dest });
      this.noise({ dur: 0.025, vol: i16 % 2 ? 0.025 : 0.045, filter: 'highpass', freq: 8000, delay, dest });
      // bajo ostinato
      const b = bass ? bass[i16 % bass.length] : i16 % 2 ? null : 0;
      if (b != null) this.tone({ freq: NOTE(deg(b + tr) - 24), dur: stepDur * 0.9, type: bassType, vol: 0.16, delay, dest, attack: 0.005 });
      // acorde de fondo al principio de cada compás
      if (pad && i16 === 0)
        [0, 2, 4].forEach((o) => this.tone({ freq: NOTE(deg(tr + o) - 12), dur: stepDur * 15, type: 'triangle', vol: 0.045, delay, dest, attack: 0.2 }));
      // riff principal
      const l = lead ? lead[step % lead.length] : null;
      if (l != null) this.tone({ freq: NOTE(deg(l + tr)), dur: stepDur * 0.95, type: leadType, vol: leadType === 'sine' || leadType === 'triangle' ? 0.11 : 0.05, delay, dest, attack: 0.01 });
    },
  };
}

// ---------------------------------------------------------------------------
// Ataques incluidos (no punitivos)
// ---------------------------------------------------------------------------
export const BASE_ATTACKS = {
  rebuild: {
    target(boss) {
      const s = boss.scene;
      for (let k = 0; k < 5; k++) {
        const x = boss.x - boss.radius * 1.8 - k * 70;
        const y = GROUND_Y - 26;
        if (x < 1120) break;
        const busy = s.api.blocksInRadius(x, y, 60).length || s.api.enemiesInRadius(x, y, 70).length;
        if (!busy) return { x, y, radius: 60 };
      }
      return null;
    },
    run(boss, t) {
      boss.scene.api.spawnBlock({ m: boss.cfg.rebuildMaterial || 'stone', x: t.x, y: t.y, w: 52, h: 52 });
      Telegraph.banner(boss.scene, '¡Reconstruye su muralla!', { size: 40, y: 200, ms: 1100 });
    },
  },
  shield: {
    target(boss) {
      return boss.cfg.shield && !boss.shieldUp() ? { x: boss.x, y: boss.y, radius: boss.radius * 1.5 } : null;
    },
    run(boss) {
      boss.raiseShield();
    },
  },
  summon: {
    target(boss) {
      if (boss.summoned >= boss.cfg.maxSummons) return null;
      const x = boss.x - boss.radius * 2.6;
      if (x < 1130 || boss.scene.api.enemiesInRadius(x, GROUND_Y - 40, 80).length) return null;
      return { x, y: GROUND_Y - 40, radius: 70 };
    },
    run(boss, t) {
      boss.summoned++;
      boss.scene.api.spawnEnemy({ type: boss.cfg.summonType, x: t.x, y: GROUND_Y - 30 }, { anim: 'portal' });
      Telegraph.banner(boss.scene, '¡Llama a un ayudante!', { size: 40, y: 200, ms: 1100 });
    },
  },
  quake: {
    target(boss) {
      return { x: boss.x - 250, y: GROUND_Y - 30, radius: 260 };
    },
    run(boss) {
      const s = boss.scene;
      s.cameras.main.shake(500, 0.012);
      AudioManager.play('stone', { intensity: 1 });
      for (const b of s.api.blocksInRadius(boss.x, GROUND_Y, 700)) {
        if (b.body.isStatic) continue;
        M().Body.setVelocity(b.body, { x: b.body.velocity.x, y: b.body.velocity.y - 2.5 });
      }
      s.destruction.wakeAll();
    },
  },
  heal: {
    target(boss) {
      return boss.hp < boss.maxHp * 0.95 ? { x: boss.x, y: boss.y, radius: boss.radius * 1.3 } : null;
    },
    run(boss) {
      // nunca por encima del umbral de la fase actual (no se "deshacen" fases)
      const ph = boss.phases[boss.phase - 1];
      const cap = ph && typeof ph.until === 'number' ? boss.maxHp * ph.until : boss.maxHp;
      const amount = Math.max(0, Math.min(boss.maxHp * 0.06, cap - boss.hp - 1));
      if (amount > 0) boss.heal(amount);
      boss.scene.api.burst('star', boss.x, boss.y - boss.radius, 8, 0x8bff8b);
    },
  },
};

// ---------------------------------------------------------------------------
// HUD del jefe (pantalla): nombre, barra grande, marcas por acierto y chapas de fase
// ---------------------------------------------------------------------------
export class BossHud {
  constructor(scene, boss) {
    this.scene = scene;
    this.boss = boss;
    // abajo en el centro: no tapa la cola de pájaros, la barra de estrellas ni la tarjeta de pregunta
    this.w = 620;
    this.h = 30;
    this.y = GAME_H - 34;
    this.root = scene.add.container(GAME_W / 2, this.y).setScrollFactor(0).setDepth(DEPTHS.modal + 5);
    this.g = scene.add.graphics().setScrollFactor(0);
    this.root.add(this.g);
    this.name = scene.add
      .text(-this.w / 2 + 4, -this.h / 2 - 22, boss.bossName, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 6 })
      .setOrigin(0, 0.5)
      .setScrollFactor(0);
    this.root.add(this.name);
    this.phaseText = scene.add
      .text(this.w / 2 - 20 - 30 * Math.max(0, (boss.phases || []).length), -this.h / 2 - 22, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: '#FFE082', stroke: '#2B2D42', strokeThickness: 5 })
      .setOrigin(1, 0.5)
      .setScrollFactor(0);
    this.root.add(this.phaseText);
    // línea de estado (añadido bosses-a): "Escudos: 2", "¡VULNERABLE!"… escrita sobre la propia barra
    this.statusLabel = scene.add
      .text(0, 1, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);
    this.root.add(this.statusLabel);
    this.statusValue = null;
    this.shown = boss.hp;
    this.root.setAlpha(0);
    scene.tweens.add({ targets: this.root, alpha: 1, duration: 400, delay: 300 });
  }

  /** Texto de estado opcional: string o {text, color} (null = vacío) */
  setStatus(st) {
    const text = st == null ? '' : typeof st === 'string' ? st : st.text || '';
    const color = st && typeof st === 'object' && st.color ? st.color : '#FFFFFF';
    const key = text + color;
    if (key === this.statusValue) return;
    this.statusValue = key;
    this.statusLabel.setText(text).setColor(color);
    if (text) {
      this.statusLabel.setScale(1.3);
      this.scene.tweens.add({ targets: this.statusLabel, scale: 1, duration: 220, ease: 'Back.easeOut' });
    }
  }

  update() {
    const b = this.boss;
    this.shown += (Math.max(0, b.hp) - this.shown) * 0.12;
    const { w, h } = this;
    const g = this.g;
    const x = -w / 2,
      y = -h / 2;
    g.clear();
    g.fillStyle(0x000000, 0.3).fillRoundedRect(x - 6, y - 2, w + 12, h + 12, 18);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(x - 6, y - 6, w + 12, h + 12, 18);
    g.fillStyle(b.cfg.color, 1).fillRoundedRect(x - 3, y - 3, w + 6, h + 6, 15);
    g.fillStyle(0x3a2a4a, 1).fillRoundedRect(x, y, w, h, 13);
    const ratio = Phaser.Math.Clamp(this.shown / b.maxHp, 0, 1);
    // verde/amarillo/rojo como la barra v1 (se lee al instante); el color del jefe enmarca la barra
    const col = ratio > 0.5 ? 0x2ecc71 : ratio > 0.25 ? 0xffc93c : 0xff5a5f;
    if (ratio > 0) g.fillStyle(col, 1).fillRoundedRect(x, y, Math.max(h, w * ratio), h, 13);
    g.fillStyle(0xffffff, 0.3).fillRoundedRect(x + 6, y + 4, Math.max(0, w * ratio - 12), 7, 4);
    // marcas: una por golpe matemático necesario
    g.lineStyle(3, 0x2b2d42, 0.55);
    for (let i = 1; i < b.questionsToDefeat; i++) {
      const mx = x + (w / b.questionsToDefeat) * i;
      g.lineBetween(mx, y + 3, mx, y + h - 3);
    }
    // escudo: borde azul brillante
    if (b.shieldUp()) g.lineStyle(5, 0x64b5f6, 1).strokeRoundedRect(x - 3, y - 3, w + 6, h + 6, 15);
    // chapas de fase
    const n = b.phases.length;
    if (n > 1) {
      for (let i = 0; i < n; i++) {
        const px = w / 2 - 14 - (n - 1 - i) * 30;
        const py = -h / 2 - 22;
        g.fillStyle(COLORS.border, 1).fillCircle(px, py, 12);
        g.fillStyle(i <= b.phase ? 0xffc93c : 0x8a8f98, 1).fillCircle(px, py, 9);
      }
    }
    const ph = b.phases[b.phase];
    this.phaseText.setText(n > 1 ? (ph && ph.name) || `Fase ${b.phase + 1}` : '');
  }

  destroy() {
    const r = this.root;
    if (!r.scene) return;
    this.scene.tweens.add({ targets: r, alpha: 0, duration: 400, onComplete: () => r.destroy() });
  }
}

// ---------------------------------------------------------------------------
// BossBase
// ---------------------------------------------------------------------------
export default class BossBase extends Boss {
  static bossId = 'base';
  static config = {};
  static attacks = {};

  /** Configuración final = DEFAULTS ← config de cada clase de la cadena ← entrada del nivel */
  static resolveConfig(Cls, def = {}) {
    const chain = [];
    for (let c = Cls; c && c !== Boss; c = Object.getPrototypeOf(c)) if (Object.prototype.hasOwnProperty.call(c, 'config')) chain.unshift(c.config);
    const cfg = Object.assign({}, DEFAULTS, ...chain);
    const lvl = def.bossConfig || {};
    Object.assign(cfg, lvl);
    if (Number(def.hp) > 0) cfg.hp = Number(def.hp);
    if (Number(def.questionsToDefeat) > 0) cfg.questionsToDefeat = Number(def.questionsToDefeat);
    if (def.bossName) cfg.name = def.bossName;
    return cfg;
  }

  constructor(scene, def) {
    const Cls = new.target;
    const cfg = BossBase.resolveConfig(Cls, def);
    PlaceholderFactory.ensure(scene, cfg.texture);
    PlaceholderFactory.ensure(scene, cfg.hurtTexture);
    super(scene, {
      ...def,
      hp: cfg.hp,
      questionsToDefeat: cfg.questionsToDefeat,
      bossName: cfg.name,
      data: { name: cfg.name, texture: cfg.texture, hurtTexture: cfg.hurtTexture, radius: cfg.radius, hp: cfg.hp, density: cfg.density, points: cfg.points, vulnerability: cfg.vulnerability, noRotate: !!cfg.noRotate, spriteScale: cfg.spriteScale || 1 },
    });
    this.cfg = cfg;
    this.bossType = Cls.bossId;
    // ataques: los incluidos ← los de cada clase de la cadena (la subclase manda)
    const chain = [];
    for (let c = Cls; c && c !== Boss; c = Object.getPrototypeOf(c)) if (Object.prototype.hasOwnProperty.call(c, 'attacks')) chain.unshift(c.attacks);
    this.attackDefs = Object.assign({}, BASE_ATTACKS, ...chain);
    // la barra flotante v1 se sustituye por el HUD de pantalla
    this.bar.setVisible(false);
    this.label.setVisible(false);
    this.phases = cfg.phases && cfg.phases.length ? cfg.phases : DEFAULTS.phases;
    this.phase = 0;
    this.correctAnswers = 0;
    this.turns = 0;
    this.attackIdx = 0;
    this.refillsLeft = cfg.refills;
    this.summoned = 0;
    this.pendingCounter = false;
    this.defeating = false;
    this.invulnerableUntil = 0;
    this.shield = null;
    this.parts = (cfg.armor || []).map((p, i) => ({
      id: p.id || `armor${i}`,
      angle: p.angle ?? 180,
      arc: p.arc ?? 70,
      hp: p.hp ?? 80,
      maxHp: p.hp ?? 80,
      breakBy: p.breakBy || [],
      color: p.color ?? 0x8d8d8d,
      broken: false,
      // añadidos (opcionales): giro del arco (grados/s), pieza que cubre el cuerpo entero (cover),
      // pieza que frena los golpes matemáticos (mathBlock: cada acierto le quita mathDamage·vida),
      // multiplicador contra explosiones, nombre para los textos y si se dibuja el arco (drawArc)
      spin: p.spin || 0,
      cover: !!p.cover,
      mathBlock: !!p.mathBlock,
      mathDamage: p.mathDamage ?? 0.5,
      explosionMult: p.explosionMult ?? 1,
      label: p.label || null,
      drawArc: p.drawArc ?? !p.cover,
    }));
    this.weakPoints = (cfg.weakPoints || []).map((w) => ({ dx: w.dx ?? 0, dy: w.dy ?? -0.6, r: w.r ?? 0.35, mult: w.mult ?? 2 }));
    this.fxG = scene.add.graphics().setDepth(DEPTHS.enemies + 1);
    this.layers = [];
    this.mathDamageMult = 1; // las subclases lo cambian (p.ej. dragón en vuelo = golpe a medias)
    if (cfg.shield) this.raiseShield(true);
    this.hud = new BossHud(scene, this);
    for (const l of cfg.layers || []) this.addLayer(l.key, l);
    this.init();
  }

  /** Para subclases: se llama al final del constructor */
  init() {}

  // ------------------------------------------------------------------ estado
  shieldUp() {
    return !!(this.shield && this.shield.hp > 0);
  }

  raiseShield(silent = false) {
    const sh = this.cfg.shield;
    if (!sh) return;
    this.shield = { hp: sh.hp ?? 1, breakBy: sh.breakBy || ['explosion', 'math', 'streak'] };
    if (!silent) {
      AudioManager.play('ability');
      Telegraph.banner(this.scene, '¡Escudo activado!', { size: 40, y: 200, ms: 1000, stroke: '#0D47A1' });
    }
  }

  breakShield(why = '') {
    if (!this.shieldUp()) return;
    this.shield.hp = 0;
    AudioManager.play('glass', { intensity: 1 });
    this.scene.api.burst('spark', this.x, this.y, 20, 0x90caf9);
    this.scene.api.floatText(this.x, this.y - this.radius * 2, why === 'streak' ? '¡Racha! Escudo roto' : '¡Escudo roto!', { color: '#90CAF9', size: 34 });
  }

  setInvulnerable(ms) {
    this.invulnerableUntil = (this.scene.gameTime || 0) + ms;
  }

  get isInvulnerable() {
    return (this.scene.gameTime || 0) < this.invulnerableUntil;
  }

  // ------------------------------------------------------------------ daño
  /** Daño físico (impactos, explosiones). Escudo, armadura, puntos débiles e invulnerabilidad. */
  takeDamage(amount, source = null, point = null) {
    if (this.dead || this.defeating) return false;
    // PÁJARO CARGADO: cualquier golpe de un pájaro (o de su explosión) suelta la descarga (se aplica en update())
    if (this.charge > 0 && source && (source.type === 'bird' || source.type === 'explosion' || source.ability)) this.chargeTouched = true;
    if (source && source.type === 'impact' && this.cfg.impactScale !== 1) {
      // un jefe muy pesado se haría daño solo al moverse: los choques contra el suelo no cuentan
      if (!source.entity || (source.entity.kind === 'block' && source.entity.body && source.entity.body.isStatic)) return false;
      amount *= this.cfg.impactScale;
    }
    if (this.isInvulnerable) {
      if (amount > 5) this.scene.api.burst('spark', this.x, this.y - this.radius, 4, 0xffffff);
      return false;
    }
    if (this.shieldUp()) {
      if (sourceMatches(source, this.shield.breakBy) && amount > 6) {
        this.shield.hp -= 1;
        if (this.shield.hp <= 0) this.breakShield();
      } else if (amount > 6) this.scene.api.burst('spark', this.x, this.y, 5, 0x90caf9);
      return false;
    }
    // armadura: el golpe en el arco de una placa intacta lo recibe la placa
    if (this.parts.length) {
      const isExplosion = source && source.type === 'explosion';
      if (isExplosion && this.cfg.explosionHitsParts && this.parts.some((p) => !p.broken)) {
        // explosión: daña todas las piezas intactas a la vez (muy eficaz contra armaduras de roca)
        const covered = this.parts.some((p) => !p.broken && p.cover && sourceMatches(source, p.breakBy));
        let hitAny = false;
        for (const part of this.parts) {
          if (part.broken || !sourceMatches(source, part.breakBy)) continue;
          this.damagePart(part, amount * part.explosionMult, source);
          hitAny = true;
        }
        // el cuerpo solo recibe la explosión si ninguna pieza "cover" lo protegía antes de la explosión
        if (hitAny && covered) return false;
      } else if (point) {
        const ang = Phaser.Math.RadToDeg(Math.atan2(point.y - this.y, point.x - this.x));
        const part =
          this.parts.find((p) => !p.broken && !p.cover && Math.abs(Phaser.Math.Angle.ShortestBetween(ang, p.angle)) <= p.arc / 2) ||
          this.parts.find((p) => !p.broken && p.cover);
        if (part) {
          if (sourceMatches(source, part.breakBy)) this.damagePart(part, isExplosion ? amount * part.explosionMult : amount, source, point);
          else if (amount > 6) this.scene.api.burst('spark', point.x, point.y, 4, 0xffffff);
          return false;
        }
      }
    }
    // puntos débiles
    if (point && this.weakPoints.length) {
      for (const w of this.weakPoints) {
        const p = this.weakPointPos(w);
        if (Math.hypot(point.x - p.x, point.y - p.y) <= w.r * this.radius + 12) {
          amount *= w.mult;
          this.scene.api.floatText(p.x, p.y - 30, '¡Punto débil!', { color: '#FFE082', size: 30 });
          break;
        }
      }
    }
    if (this.cfg.maxHitRatio > 0) amount = Math.min(amount, this.maxHp * this.cfg.maxHitRatio);
    if (this.cfg.maxTurnRatio > 0) {
      const room = this.maxHp * this.cfg.maxTurnRatio - (this.turnDamage || 0);
      if (room <= 0.5) {
        if (amount > 6) this.scene.api.burst('spark', this.x, this.y - this.radius * 0.5, 4, 0xffffff);
        return false;
      }
      amount = Math.min(amount, room);
      this.turnDamage = (this.turnDamage || 0) + amount;
    }
    // OJO: Enemy.takeDamage trata `this.shield` como su burbuja de escudero (hits); el escudo de jefe
    // (aunque esté roto, hp 0) no debe confundirse con ella: se aparta durante la llamada.
    const sh = this.shield;
    this.shield = null;
    let killed = false;
    try {
      killed = super.takeDamage(amount, source, point);
    } finally {
      this.shield = sh;
    }
    this.checkPhase();
    return killed;
  }

  /** Daño a una pieza de armadura (las subclases pueden sobrescribirlo para reaccionar) */
  damagePart(part, amount, source = null, point = null) {
    if (part.broken || amount <= 0) return false;
    part.hp -= amount;
    const layer = this.layerFor(part.id);
    if (layer && layer.sprite.scene) {
      layer.sprite.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => layer.sprite.scene && layer.sprite.clearTint());
      layer.shake = 1;
    }
    if (part.hp <= 0) {
      this.breakPart(part);
      return true;
    }
    return false;
  }

  partById(id) {
    return this.parts.find((p) => p.id === id) || null;
  }

  intactParts() {
    return this.parts.filter((p) => !p.broken);
  }

  /** Vuelve a montar una pieza rota (ataque "recomponer" de algunos jefes) */
  restorePart(id, ratio = 1) {
    const part = this.partById(id);
    if (!part || this.dead) return false;
    const wasBroken = part.broken;
    part.broken = false;
    part.hp = Math.max(part.hp, part.maxHp * ratio);
    const layer = this.layers.find((l) => l.part === id);
    if (layer && wasBroken) this.showLayer(layer);
    return true;
  }

  breakPart(part) {
    if (part.broken) return;
    part.hp = 0;
    part.broken = true;
    const flying = this.layerFor(part.id);
    if (flying) this.hideLayer(flying, { fling: true });
    AudioManager.play('stone', { intensity: 1 });
    const a = Phaser.Math.DegToRad(part.angle);
    const px = this.x + Math.cos(a) * this.radius,
      py = this.y + Math.sin(a) * this.radius;
    this.scene.api.burst('shard_stone', px, py, 12);
    this.scene.api.floatText(px, py - 30, part.label ? `¡${part.label} roto!` : '¡Armadura rota!', { color: '#FFFFFF', size: 30 });
    this.onPartBroken(part);
  }

  /** Para subclases: una pieza de armadura se ha roto */
  onPartBroken(part) {}

  weakPointPos(w) {
    const a = this.body.angle;
    const dx = w.dx * this.radius,
      dy = w.dy * this.radius;
    return { x: this.x + dx * Math.cos(a) - dy * Math.sin(a), y: this.y + dx * Math.sin(a) + dy * Math.cos(a) };
  }

  /** Golpe matemático: el escudo lo absorbe (y se rompe); si no, quita 1/questionsToDefeat */
  mathStrike() {
    if (this.dead || this.defeating) return false;
    if (this.shieldUp()) {
      this.boltAt(this.x, this.y);
      this.breakShield('math');
      return false;
    }
    // pieza que protege del rayo (p.ej. el pecho de roca del Gólem): el rayo la agrieta
    const blocker = this.parts.find((p) => !p.broken && p.mathBlock);
    if (blocker) {
      const a = Phaser.Math.DegToRad(blocker.angle);
      const lay = this.layerFor(blocker.id);
      const bx = lay ? lay.sprite.x : blocker.cover ? this.x : this.x + Math.cos(a) * this.radius;
      const by = lay ? lay.sprite.y : blocker.cover ? this.y : this.y + Math.sin(a) * this.radius;
      this.boltAt(bx, by);
      const broke = this.damagePart(blocker, blocker.maxHp * blocker.mathDamage + 0.01, { type: 'math' });
      if (!broke) this.scene.api.floatText(bx, by - 50, '¡Se agrieta!', { color: '#FFF59D', size: 32 });
      return false;
    }
    // gancho para subclases: true = este golpe lo ha absorbido algo propio del jefe
    if (this.absorbMath()) return false;
    const before = this.hp;
    const charging = this.chargeActive();
    let killed = super.mathStrike();
    const mult = this.mathDamageMult ?? 1;
    if (charging && !this.dead) {
      // PÁJARO CARGADO: el rayo descarga solo una parte; el resto viaja con el pájaro de este turno
      const keep = Phaser.Math.Clamp(this.cfg.charge.keep ?? 0.4, 0.1, 1);
      const total = (this.maxHp / this.questionsToDefeat + 0.01) * mult;
      this.hp = before - total * keep;
      killed = this.hp <= 0;
      if (!killed) this.storeCharge(total * (1 - keep));
    } else if (mult !== 1 && !this.dead) {
      const dealt = before - this.hp;
      this.hp = before - dealt * mult;
      killed = this.hp <= 0;
      const txt = mult > 1 ? '¡Golpe doble!' : '¡Golpe a medias!';
      this.scene.api.floatText(this.x, this.y - this.radius * 1.7, txt, { color: mult > 1 ? '#FFE082' : '#B0BEC5', size: 30 });
    }
    this.checkPhase();
    return killed;
  }

  // ------------------------------------------------------------------ PÁJARO CARGADO (4.0, auditoría)
  /** ¿Está activo el reparto «rayo + pájaro cargado»? Solo en las últimas fases y nunca durante la tregua. */
  chargeActive() {
    const c = this.cfg.charge;
    if (!c || this.dead || this.defeating || this.inMercy()) return false;
    const hard = this.variant === 'ascended' || this.variant === 'legendary';
    const n = (hard && c.ascendedLastPhases) || c.lastPhases || 1;
    return this.phase >= this.phases.length - n;
  }

  /** Guarda la parte del rayo que viaja con el pájaro de este turno */
  storeCharge(amount) {
    const s = this.scene;
    this.charge = amount;
    this.chargeTouched = false;
    this.chargeShot = s.shotsFired || 0;
    this.chargeStats = this.chargeStats || { stored: 0, released: 0, lost: 0 };
    this.chargeStats.stored++;
    s.api.floatText(this.x, this.y - this.radius * 1.7, '¡Rayo a medias! El resto va en tu pájaro', { color: '#FFF59D', size: 30 });
    if (!this.chargeHinted) {
      this.chargeHinted = true;
      s.time.delayedCall(700, () => s.sys.isActive() && !this.dead && s.api.hint('¡PÁJARO CARGADO! Tu acierto llena de energía al pájaro: golpea al jefe con él y soltará toda la descarga'));
    }
    if (!this.chargeGlow || !this.chargeGlow.scene) {
      PlaceholderFactory.ensure(s, 'fx_flash');
      this.chargeGlow = s.add.image(0, 0, 'fx_flash').setDepth(DEPTHS.bird + 0.5).setBlendMode('ADD').setTint(0xfff176).setVisible(false);
    }
  }

  /** El pájaro cargado ha tocado al jefe (o una pieza suya): suelta la descarga */
  releaseCharge() {
    const amt = this.charge || 0;
    this.charge = 0;
    this.chargeTouched = false;
    if (!(amt > 0) || this.dead || this.defeating) return false;
    const s = this.scene;
    this.chargeStats.released++;
    this.boltAt(this.x, this.y - this.radius * 0.4);
    s.cameras.main.shake(220, 0.012);
    s.api.floatText(this.x, this.y - this.radius * 2.2, '¡DESCARGA!', { color: '#FFF59D', size: 44 });
    this.hp -= amt;
    if (this.sprite && this.sprite.scene) {
      this.sprite.setTintFill(0xfff59d);
      s.time.delayedCall(120, () => !this.dead && this.sprite && this.sprite.scene && this.sprite.clearTint());
    }
    if (this.hp <= 0) {
      if (s.destruction) s.destruction.killEnemy(this);
    } else this.checkPhase();
    return true;
  }

  /** Por frame: el brillo sigue al pájaro cargado; descarga al tocar; la carga se pierde al acabar el turno */
  updateCharge(time) {
    const s = this.scene;
    const glow = this.chargeGlow;
    if (!(this.charge > 0)) {
      if (glow && glow.visible) glow.setVisible(false);
      return;
    }
    const flying = (s.flyingBirds || []).filter((b) => b && b.state === 'flying' && b.body);
    if (!this.chargeTouched) {
      const reach = this.radius * (this.cfg.chargeReach ?? 1.05);
      for (const b of flying) if (Math.hypot(b.x - this.x, b.y - this.y) <= reach + (b.radius || 24)) this.chargeTouched = true;
    }
    if (this.chargeTouched) return void this.releaseCharge();
    // turno terminado (ya se lanzó el pájaro de esta carga y vuelve a haber pregunta): la carga se escapa, sin castigo
    if ((s.shotsFired || 0) > this.chargeShot && (s.state === 'QUESTION' || s.state === 'AIM')) {
      this.charge = 0;
      this.chargeStats.lost++;
      if (this.chargeStats.lost <= 3) s.api.floatText(this.x, this.y - this.radius * 1.9, 'La carga se escapó… ¡apunta al jefe!', { color: '#CFD8DC', size: 28 });
      if (glow) glow.setVisible(false);
      return;
    }
    const bird = flying[0] || s.currentBird || (s.slingshot && s.slingshot.bird) || s.hoppingBird;
    const sp = bird && (bird.sprite && bird.sprite.scene ? bird.sprite : null);
    if (glow && glow.scene) {
      if (!sp) glow.setVisible(false);
      else glow.setVisible(true).setPosition(sp.x, sp.y).setScale(1.25 + 0.2 * Math.sin(time * 0.012)).setAlpha(0.5 + 0.2 * Math.sin(time * 0.02));
    }
  }

  /** Rayo decorativo (sin daño) sobre un punto: golpes absorbidos por escudos o piezas */
  boltAt(x, y) {
    const s = this.scene;
    const bolt = s.add.image(x, y - 400, 'fx_bolt').setDepth(DEPTHS.fx + 2).setScale(1.2, 2.2).setAlpha(0);
    s.tweens.add({ targets: bolt, alpha: 1, y: y - 160, duration: 120, yoyo: true, hold: 120, onComplete: () => bolt.destroy() });
    AudioManager.play('bolt');
    if (s.destruction) s.destruction.burst('spark', x, y, 14, 0xfff59d);
  }

  /** Para subclases: devolver true si el golpe matemático lo absorbe algo propio (ya con sus efectos) */
  absorbMath() {
    return false;
  }

  // ------------------------------------------------------------------ fases
  checkPhase() {
    if (this.dead) return;
    const ratio = this.hp / this.maxHp;
    while (this.phase < this.phases.length - 1) {
      const ph = this.phases[this.phase];
      const byHp = typeof ph.until === 'number' && ratio <= ph.until; // until:'event' = solo advancePhase()
      const byAnswers = ph.answers != null && this.correctAnswers >= ph.answers;
      if (!byHp && !byAnswers) break;
      this.enterPhase(this.phase + 1);
    }
  }

  enterPhase(i) {
    this.phase = i;
    const ph = this.phases[i] || {};
    Telegraph.banner(this.scene, ph.banner || `¡${ph.name || `Fase ${i + 1}`}!`, { size: 54, y: 240, ms: 1300 });
    AudioManager.play('bolt');
    this.scene.cameras.main.shake(300, 0.008);
    if (ph.shield) this.raiseShield(true);
    if (ph.invulnerableMs) this.setInvulnerable(ph.invulnerableMs);
    if (ph.music) AudioManager.playMusic(ph.music);
    this.onPhase(i, ph);
    if (this.scene.systems) this.scene.systems.call('onBossPhase', this, i, ph);
  }

  /** Pasa a la fase siguiente (fases con until:'event', p.ej. "armadura rota") */
  advancePhase() {
    if (this.dead || this.phase >= this.phases.length - 1) return false;
    this.enterPhase(this.phase + 1);
    this.checkPhase();
    return true;
  }

  /** Para subclases */
  onPhase(i, phase) {}

  // ------------------------------------------------------------------ ataques
  /** Lanza un ataque por id: aviso (anillo/flecha) y después la acción. Devuelve la duración (ms) o 0. */
  attack(id, { warnMs = 900 } = {}) {
    const def = this.attackDefs[id];
    if (!def || this.dead) return 0;
    const t = def.target ? def.target(this) : { x: this.x, y: this.y, radius: this.radius };
    if (!t) return 0;
    const done = () => !this.dead && this.scene.sys.isActive() && def.run(this, t);
    if (t.arrow) Telegraph.arrow(this.scene, this.x, this.y - this.radius, t.x, t.y, { ms: warnMs, onDone: done });
    else Telegraph.ring(this.scene, t.x, t.y, t.radius || 60, { ms: warnMs, color: t.color ?? 0xff5a5f, onDone: done });
    // pequeño "rugido" de anticipación
    this.scene.tweens.add({ targets: this.sprite, scaleY: this.sprite.scaleY * 1.12, duration: 160, yoyo: true, repeat: 1 });
    this.onAttackStart(id, t);
    // extraMs: ataques largos (proyectiles que vuelan…) piden más espera antes de la siguiente pregunta
    return warnMs + 600 + (t.extraMs ?? def.extraMs ?? 0);
  }

  /** Para subclases: empieza el aviso de un ataque (pose, sonido…) */
  onAttackStart(id, target) {}

  nextScheduledAttack() {
    const list = (this.phases[this.phase] && this.phases[this.phase].attacks) || this.cfg.attacks || ['rebuild'];
    if (!list.length) return null;
    const id = list[this.attackIdx % list.length];
    this.attackIdx++;
    return id;
  }

  // ------------------------------------------------------------------ ganchos del bus
  getQuestionConstraints() {
    if (this.dead) return null;
    const ph = this.phases[this.phase] || {};
    const out = {};
    if (Array.isArray(ph.tables) && ph.tables.length) out.tables = ph.tables.slice();
    if (Array.isArray(ph.factors) && ph.factors.length) out.factors = ph.factors.slice();
    return Object.keys(out).length ? out : null;
  }

  onAnswer({ correct, streak }) {
    if (this.dead) return;
    if (correct) {
      this.correctAnswers++;
      const k = this.cfg.streakToBreak;
      const hit = this.cfg.streakMode === 'every' ? streak > 0 && streak % k === 0 : streak >= k;
      if (hit && (this.shieldUp() || this.parts.some((p) => !p.broken))) {
        this.breakShield('streak');
        this.parts.forEach((p) => !p.broken && this.breakPart(p));
        this.onStreakBreak(streak);
      }
      this.checkPhase();
    } else if (this.cfg.counterOnWrong) this.pendingCounter = true; // se hará al terminar el turno (no punitivo)
  }

  /** Cada lanzamiento reinicia el tope de daño físico por disparo */
  onLaunch() {
    // los clones (Trío) se lanzan justo después: no reinician el tope del disparo
    const now = this.scene.gameTime || 0;
    if (now - (this.lastLaunchAt ?? -1e9) < 2500) return;
    this.lastLaunchAt = now;
    this.turnDamage = 0;
  }

  /** Para subclases: la racha acaba de tirar las defensas */
  onStreakBreak(streak) {}

  /** Ataque de respuesta tras un fallo (no punitivo). Las subclases pueden elegir otro. */
  chooseCounter() {
    return this.cfg.shield && !this.shieldUp() && this.cfg.shield.regen !== false ? 'shield' : this.cfg.counterOnWrong;
  }

  /** Tras cada disparo: a veces el jefe actúa. Devuelve {waitMs, focusX} para que la cámara lo muestre. */
  onTurnResolved() {
    if (this.dead || this.defeating) return null;
    this.turns++;
    // tregua tras la llegada de refuerzos: el jefe no contraataca ni se defiende
    if (this.inMercy()) {
      this.pendingCounter = false;
      return null;
    }
    let id = null;
    if (this.pendingCounter) {
      this.pendingCounter = false;
      id = this.chooseCounter();
    } else if (this.cfg.attackEvery > 0 && this.turns % this.cfg.attackEvery === 0) id = this.nextScheduledAttack();
    if (!id) return null;
    const ms = this.attack(id);
    return ms ? { waitMs: ms + 200, focusX: this.x - GAME_W * 0.6 } : null;
  }

  /**
   * TREGUA (cfg.mercyOnRefill, añadido bosses-a): con los refuerzos, las defensas del jefe caen y durante
   * `mercyTurns` turnos no se regeneran ni contraataca. Así un niño que falla mucho o apunta poco
   * siempre puede terminar el combate solo con aciertos.
   */
  mercy() {
    this.mercyUntilTurn = this.turns + (this.cfg.mercyTurns || 2);
    this.breakShield('streak');
    this.parts.forEach((p) => !p.broken && this.breakPart(p));
    this.pendingCounter = false;
    this.scene.time.delayedCall(900, () => Telegraph.banner(this.scene, '¡Los refuerzos rompen sus defensas!', { size: 42, y: 240, ms: 1500, color: '#FFE082' }));
    this.onMercy();
  }

  inMercy() {
    return this.turns < (this.mercyUntilTurn || 0);
  }

  /** Para subclases: empieza una tregua */
  onMercy() {}

  /** Regla de refuerzos: pájaros extra si se acaban con el jefe vivo (o ya vencido pero con gremlins en pie) */
  onOutOfBirds() {
    if (this.refillsLeft <= 0) return null;
    // también si el jefe ya cayó pero quedan gremlins: vencer al jefe y perder sería injusto para un niño
    const others = (this.scene.enemies || []).some((e) => e !== this && !e.dead);
    if (this.dead && !others) return null;
    this.refillsLeft--;
    if (!this.dead && this.cfg.mercyOnRefill) this.mercy();
    const msg = this.dead ? '¡Llegan refuerzos! Derriba a los últimos gremlins' : '¡Llegan refuerzos! El jefe todavía no ha caído';
    this.scene.time.delayedCall(200, () => this.scene.api.toast(msg, { color: COLORS.primary, icon: 'icon_heart', duration: 1800 }));
    return this.cfg.refillBirds.slice();
  }

  canWin() {
    return !this.defeating;
  }

  questionSubtitle() {
    if (this.shieldUp()) return '¡Acierta para romper su escudo!';
    if (this.chargeActive()) return '¡Acierta para cargar tu pájaro de energía!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  // ------------------------------------------------------------------ intro cinemática
  /** La llama GameScene durante la intro: cámara al jefe, rótulo y música. done() al terminar. */
  playIntro(done) {
    const s = this.scene;
    const cam = s.cameras.main;
    AudioManager.playMusic(this.cfg.music || 'boss');
    if (!this.cfg.intro) return done();
    s.tweens.add({
      targets: cam,
      scrollX: Phaser.Math.Clamp(this.x - GAME_W / 2, 0, s.maxScrollX ?? 800),
      duration: 1100,
      delay: 400,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (!s.sys.isActive()) return;
        this.introBanner = Telegraph.banner(s, this.bossName, { size: 72, y: 250, ms: 1500, color: '#FFE082', stroke: '#4A148C' });
        this.introSub = Telegraph.banner(s, this.cfg.title, { size: 36, y: 320, ms: 1500 });
        AudioManager.play('bolt');
        cam.shake(350, 0.006);
        s.tweens.add({ targets: this.sprite, scaleX: this.baseScale * 1.15, scaleY: this.baseScale * 0.9, duration: 180, yoyo: true, repeat: 2 });
        this.onIntro();
        this.introTimer = s.time.delayedCall(this.cfg.introMs || 1700, () => done());
      },
    });
  }

  /** Para subclases: momento estelar de la intro (rótulo en pantalla) */
  onIntro() {}

  /** Tocar para saltar la intro */
  skipIntro() {
    if (this.introBanner) this.introBanner.cancel();
    if (this.introSub) this.introSub.cancel();
    if (this.introTimer) this.introTimer.remove(false);
    this.introBanner = this.introSub = this.introTimer = null;
  }

  // ------------------------------------------------------------------ por frame
  update(time, dt) {
    super.update(time, dt);
    if (this.dead) return;
    // piezas que giran (escudos orbitales…)
    for (const p of this.parts) if (p.spin && !p.broken) p.angle = ((p.angle + (p.spin * dt) / 1000 + 540) % 360) - 180;
    this.updateLayers(time, dt);
    this.updateCharge(time);
    if (this.dead) return;
    this.hud.setStatus(this.charge > 0 ? { text: '¡Pájaro cargado! Golpea al jefe', color: '#FFF59D' } : this.statusText());
    this.hud.update();
    this.drawFx(time);
  }

  /** Texto de estado del HUD (p.ej. "Escudos: 2"). null = nada. Para subclases. */
  statusText() {
    return null;
  }

  // ------------------------------------------------------------------ capas animables
  /**
   * Capa de dibujo pegada al jefe (brazo, casco, escudo orbital…). Se coloca en coordenadas de la
   * TEXTURA del jefe (u, v ∈ 0..1), así encaja igual con el arte de Higgsfield y con el respaldo.
   * opts: {u=0.5, v=0.5, scale=1 (relativa al tamaño del jefe: 1 = ancho del jefe), depth=+1 (−1 = detrás),
   *        part: id de pieza de armadura (al romperse, la capa sale volando), anim: 'bob'|'sway'|'pulse'|'spin',
   *        orbit: radio (en radios) para capas que siguen el ángulo de su pieza (escudos orbitales),
   *        angle (grados), alpha, flipX}
   */
  addLayer(key, opts = {}) {
    const s = this.scene;
    PlaceholderFactory.ensure(s, key);
    // composición alternativa cuando el cuerpo es el dibujo de respaldo (opts.proc = {u, v, scale})
    if (opts.proc && this.bodyIsProcedural()) opts = { ...opts, ...opts.proc };
    const sp = s.add.image(this.x, this.y, key).setDepth(DEPTHS.enemies + (opts.depth ?? 1) * 0.5);
    if (opts.flipX) sp.setFlipX(true);
    const layer = {
      key,
      sprite: sp,
      u: opts.u ?? 0.5,
      v: opts.v ?? 0.5,
      scale: opts.scale ?? 0.3,
      part: opts.part || null,
      anim: opts.anim || null,
      orbit: opts.orbit || 0,
      angle: opts.angle || 0,
      alpha: opts.alpha ?? 1,
      phase: Math.random() * Math.PI * 2,
      shake: 0,
      hidden: false,
      pop: 1,
    };
    sp.setAlpha(layer.alpha);
    this.layers.push(layer);
    this.placeLayer(layer, s.gameTime || 0, 16);
    return layer;
  }

  /** ¿El cuerpo usa el dibujo por código (respaldo) en vez del arte del manifest? */
  bodyIsProcedural() {
    try {
      const src = this.scene.textures.get(this.sprite.texture.key).source[0];
      return !!(src && src.isCanvas);
    } catch (e) {
      return false;
    }
  }

  layerFor(partId) {
    return this.layers.find((l) => l.part === partId && !l.hidden) || null;
  }

  /** Coloca una capa según el sprite del jefe (escala de respiración, rotación, desplazamientos) */
  placeLayer(l, time, dt) {
    const sp = this.sprite;
    if (!sp || !sp.scene || !l.sprite.scene) return;
    const tex = sp.texture.getSourceImage();
    const tw = tex.width || 256,
      th = tex.height || 256;
    const dispW = this.radius * 2 * 1.15 * (this.data.spriteScale || 1); // ancho de dibujo del jefe (ver Enemy.fitSprite)
    let lx, ly;
    if (l.orbit) {
      const part = l.part ? this.partById(l.part) : null;
      const a = Phaser.Math.DegToRad(part ? part.angle : l.angle);
      lx = Math.cos(a) * l.orbit * this.radius;
      ly = Math.sin(a) * l.orbit * this.radius - this.radius * 0.1;
      l.sprite.x = this.x + lx;
      l.sprite.y = this.y + ly;
      l.sprite.rotation = a + Math.PI; // la cara del escudo mira hacia fuera
    } else {
      lx = (l.u - sp.originX) * tw * sp.scaleX;
      if (sp.flipX) lx = -lx; // cuerpo volteado (mirando al otro lado): las capas se reflejan
      ly = (l.v - sp.originY) * th * sp.scaleY;
      const r = sp.rotation,
        c = Math.cos(r),
        si = Math.sin(r);
      l.sprite.x = sp.x + lx * c - ly * si;
      l.sprite.y = sp.y + lx * si + ly * c;
      l.sprite.rotation = r + Phaser.Math.DegToRad(l.angle);
    }
    let k = (dispW * l.scale) / (l.sprite.width || 128);
    const t = time * 0.001 + l.phase;
    if (l.anim === 'bob') l.sprite.y += Math.sin(t * 3) * this.radius * 0.04;
    else if (l.anim === 'sway') l.sprite.rotation += Math.sin(t * 2.4) * 0.12;
    else if (l.anim === 'pulse') k *= 1 + Math.sin(t * 5) * 0.06;
    else if (l.anim === 'spin') l.sprite.rotation += t * 1.5;
    if (l.shake > 0) {
      l.shake = Math.max(0, l.shake - dt / 300);
      l.sprite.x += Math.sin(time * 0.09) * 5 * l.shake;
    }
    l.sprite.setScale(k * l.pop);
    if (this.visualAlpha != null && this.fx2) l.sprite.setAlpha(l.alpha * this.visualAlpha);
  }

  updateLayers(time, dt) {
    for (const l of this.layers) if (!l.hidden) this.placeLayer(l, time, dt);
  }

  /** Oculta una capa; fling = sale volando con giro (pieza rota) */
  hideLayer(l, { fling = false } = {}) {
    if (!l || l.hidden) return;
    l.hidden = true;
    const s = this.scene;
    const sp = l.sprite;
    if (!sp.scene) return;
    if (!fling) {
      s.tweens.add({ targets: sp, alpha: 0, duration: 250, onComplete: () => sp.setVisible(false) });
      return;
    }
    // copia que vuela (la capa original queda oculta por si la pieza se recompone)
    const fly = s.add.image(sp.x, sp.y, sp.texture.key).setDepth(DEPTHS.fx).setScale(sp.scaleX).setRotation(sp.rotation).setFlipX(sp.flipX);
    sp.setVisible(false);
    const dir = sp.x < this.x ? -1 : 1;
    const o = { t: 0 };
    const x0 = sp.x,
      y0 = sp.y,
      vx = dir * Phaser.Math.Between(180, 320),
      vy = -Phaser.Math.Between(380, 560);
    s.tweens.add({
      targets: o,
      t: 1,
      duration: 1100,
      onUpdate: () => {
        const tt = o.t * 1.1;
        fly.x = x0 + vx * tt;
        fly.y = y0 + vy * tt + 900 * tt * tt;
        fly.rotation += dir * 0.18;
        fly.setAlpha(1 - Math.max(0, o.t - 0.7) / 0.3);
      },
      onComplete: () => fly.destroy(),
    });
    if (s.destruction) s.destruction.burst('dust', sp.x, sp.y, 8, 0xbcaaa4);
  }

  /** Vuelve a mostrar una capa (pieza recompuesta) con un "pop" */
  showLayer(l) {
    if (!l) return;
    l.hidden = false;
    const sp = l.sprite;
    if (!sp.scene) return;
    sp.setVisible(true).setAlpha(l.alpha);
    l.pop = 0.2;
    this.scene.tweens.add({ targets: l, pop: 1, duration: 380, ease: 'Back.easeOut' });
    if (this.scene.destruction) this.scene.destruction.burst('dust', sp.x, sp.y, 8, 0xd7ccc8);
  }

  destroyLayers() {
    for (const l of this.layers) if (l.sprite && l.sprite.scene) l.sprite.destroy();
    this.layers = [];
  }

  /** Escudo, placas de armadura y puntos débiles */
  drawFx(time) {
    const g = this.fxG;
    g.clear();
    const x = this.x,
      y = this.y,
      r = this.radius;
    if (this.shieldUp()) {
      const p = 0.5 + 0.5 * Math.sin(time * 0.005);
      g.fillStyle(0x64b5f6, 0.12 + 0.08 * p).fillCircle(x, y - r * 0.1, r * 1.45);
      g.lineStyle(5, 0x90caf9, 0.6 + 0.3 * p).strokeCircle(x, y - r * 0.1, r * 1.45);
      g.lineStyle(2, 0xffffff, 0.5).strokeCircle(x, y - r * 0.1, r * 1.38);
    }
    for (const part of this.parts) {
      if (part.broken || part.drawArc === false) continue;
      const a0 = Phaser.Math.DegToRad(part.angle - part.arc / 2);
      const a1 = Phaser.Math.DegToRad(part.angle + part.arc / 2);
      const k = Math.max(0.25, part.hp / part.maxHp);
      g.lineStyle(18, 0x2b2d42, 1).beginPath().arc(x, y, r * 1.12, a0, a1).strokePath();
      g.lineStyle(12, part.color, 0.6 + 0.4 * k).beginPath().arc(x, y, r * 1.12, a0, a1).strokePath();
      g.lineStyle(3, 0xffffff, 0.5).beginPath().arc(x, y, r * 1.08, a0 + 0.05, a1 - 0.05).strokePath();
    }
    for (const w of this.weakPoints) {
      const p = this.weakPointPos(w);
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.008);
      g.lineStyle(4, 0xffe082, 0.6 + 0.4 * pulse).strokeCircle(p.x, p.y, w.r * r * (0.9 + 0.2 * pulse));
      g.lineStyle(2, 0xff5a5f, 0.8).strokeCircle(p.x, p.y, w.r * r * 0.45);
    }
    if (this.isInvulnerable) g.lineStyle(6, 0xffffff, 0.5 + 0.3 * Math.sin(time * 0.02)).strokeCircle(x, y, r * 1.3);
  }

  // ------------------------------------------------------------------ derrota
  /** Secuencia de derrota: cámara lenta, explosiones y confeti. canWin() espera a que termine. */
  kill() {
    if (this.dead) return;
    const s = this.scene;
    this.dead = true;
    this.defeating = true;
    this.body.isSensor = true;
    // el destello blanco del último golpe no debe quedarse pegado durante la secuencia
    s.time.delayedCall(140, () => this.sprite && this.sprite.scene && this.sprite.clearTint());
    this.bar.destroy();
    this.label.destroy();
    this.fxG.destroy();
    this.hud.destroy();
    this.charge = 0;
    if (this.chargeGlow && this.chargeGlow.scene) this.chargeGlow.destroy();
    this.chargeGlow = null;
    // las capas (piezas, escudos…) salen volando
    for (const l of this.layers) if (!l.hidden) this.hideLayer(l, { fling: true });
    const engine = s.matter.world.engine;
    engine.timing.timeScale = 0.35;
    const sx = this.x,
      sy = this.y,
      r = this.radius;
    for (let i = 0; i < 6; i++) {
      s.time.delayedCall(120 + i * 190, () => {
        const ex = sx + Phaser.Math.Between(-r, r),
          ey = sy + Phaser.Math.Between(-r, r * 0.5);
        const fl = s.add.image(ex, ey, 'fx_flash').setDepth(DEPTHS.fx + 2).setScale(0.3).setBlendMode('ADD');
        s.tweens.add({ targets: fl, scale: 1.6, alpha: 0, duration: 380, onComplete: () => fl.destroy() });
        if (s.destruction) {
          s.destruction.burst('spark', ex, ey, 14);
          s.destruction.burst('star', ex, ey, 4);
        }
        AudioManager.play('explosion', { intensity: 0.5, minGap: 0.05 });
        s.cameras.main.shake(140, 0.006);
      });
    }
    s.tweens.add({ targets: this.sprite, angle: { from: -6, to: 6 }, duration: 90, yoyo: true, repeat: 6 });
    s.time.delayedCall(1300, () => {
      engine.timing.timeScale = 1;
      const sp = this.sprite;
      s.tweens.add({ targets: sp, scaleX: sp.scaleX * 1.5, scaleY: sp.scaleY * 0.2, alpha: 0, duration: 380, ease: 'Back.easeIn', onComplete: () => sp.destroy() });
      // confeti
      const conf = s.add.particles(sx, sy - r, 'particle_star', {
        speed: { min: 200, max: 520 },
        angle: { min: 200, max: 340 },
        gravityY: 700,
        lifespan: 1600,
        scale: { start: 0.8, end: 0.2 },
        rotate: { start: 0, end: 360 },
        tint: [0xffc93c, 0xff8a00, 0x2ecc71, 0x4fc3f7, 0xff5a5f, 0xce93d8],
        emitting: false,
      });
      conf.setDepth(DEPTHS.fx + 3);
      conf.explode(70);
      s.time.delayedCall(1800, () => conf.destroy());
      Telegraph.banner(s, '¡Jefe derrotado!', { size: 64, y: 260, ms: 1400, color: '#FFE082', stroke: '#1E9E54' });
      // recompensa exclusiva (si el catálogo de cosméticos la tiene y aún no es tuya)
      const rw = this.cfg.reward;
      try {
        const item = rw && rw.type === 'cosmetic' ? getCosmetic(rw.id) : null;
        if (item && !isOwned(item.id)) Telegraph.banner(s, `¡Recompensa exclusiva: ${item.name}!`, { size: 38, y: 330, ms: 1600, color: '#FFFFFF', stroke: '#6A1B9A' });
      } catch (e) {
        /* catálogo no disponible */
      }
      AudioManager.play('victory', { intensity: 0.6 });
      // (cfg.guardsFleeOnDefeat) su guardia huye: vencer al jefe gana el nivel
      if (this.cfg.guardsFleeOnDefeat) {
        const guards = (s.enemies || []).filter((e) => e !== this && !e.dead);
        if (guards.length) Telegraph.banner(s, '¡Su guardia huye!', { size: 40, y: 400, ms: 1200, color: '#E1BEE7' });
        guards.forEach((e, i) => s.time.delayedCall(250 + i * 160, () => !e.dead && s.destruction && s.destruction.killEnemy(e)));
      }
      s.time.delayedCall(700, () => (this.defeating = false));
    });
    this.holdFlowWhileDefeating();
    this.onDefeated();
    if (s.systems) s.systems.call('onBossDefeated', this);
  }

  /**
   * Si quedan gremlins vivos, la partida seguiría (cámara al tirachinas) en mitad de la secuencia de
   * derrota. Mientras dura, se aplazan loadNextBird/continueAfterTurn de ESTA escena (solo esta
   * instancia, se restauran solas). Ver NOTAS DE INTEGRACIÓN (mejor: que GameScene espere a canWin()).
   */
  holdFlowWhileDefeating() {
    const s = this.scene;
    for (const name of ['loadNextBird', 'continueAfterTurn']) {
      if (typeof s[name] !== 'function' || s[name].__bossHold) continue;
      const own = Object.prototype.hasOwnProperty.call(s, name);
      const orig = s[name];
      const boss = this;
      const held = function (...args) {
        if (boss.defeating && s.sys.isActive()) {
          s.time.delayedCall(200, () => s[name](...args));
          return undefined;
        }
        if (own) s[name] = orig;
        else delete s[name];
        return orig.apply(s, args);
      };
      held.__bossHold = true;
      s[name] = held;
    }
  }

  /** Para subclases (recompensas visuales propias…) */
  onDefeated() {}

  /** Al cerrar la escena (bus): deja la física a velocidad normal */
  destroy() {
    this.destroyLayers();
    if (this.chargeGlow && this.chargeGlow.scene) this.chargeGlow.destroy();
    this.chargeGlow = null;
    try {
      const w = this.scene && this.scene.matter && this.scene.matter.world;
      if (w && w.engine) w.engine.timing.timeScale = 1;
    } catch (e) {
      /* escena cerrada */
    }
  }
}
