// TORRE DEL CAOS (4.0, petición §10). Dueño: agente `tower-survival`.
// Modo infinito por pisos: cada piso es un nivel generado con semilla (data/levels/generator.js) que GameScene juega
// con el modo inyectable 'tower' (core/Modes.js). Guardado: save.endgame.tower.
//
//   Tower.info(floor, seed?) → {floor, kind: 'normal'|'elite'|'boss'|'legendBoss', label, elite?, boss?: {id, variant,
//        classic, name}, modifiers: [{id, name, desc, icon}], archetype, archetypeName, difficulty, worlds: [9…12],
//        tables, hidden, reward: categoría de cofre | null, milestone: {…} | null}
//        cada 5 pisos un élite · cada 10 un jefe · cada 20 un jefe legendario
//   Tower.plan(floor, seed) → lo mismo + los datos internos del generador (pool, viento, fondo…)
//   Tower.buildFloor(floor, seed) → nivel (lleva level.tower = plan resumido)
//   Tower.difficulty(floor) → 1…9: sube deprisa al principio y SE APLANA (tope suave; ver CURVA más abajo)
//   Tower.start(scene, {floor, seed, resume}) → lanza la partida (por defecto continúa la guardada, o piso 1)
//   Tower.current() → carrera a medias {floor, seed, kills, timeMs, startedAt, coins, xp, chests, floors} | null
//   Tower.abandon() → cierra la carrera a medias (cuenta como partida) · Tower.lastRun() → resumen de la última
//   Tower.records() → {bestFloor, runs, bestTime, kills, rewards, coins, floors, milestones, lastRun, bestRun}
//   Tower.rewardFor(floor) → categoría de cofre de ese piso | null (5: plata · 10: oro · 20: épico)
//   Tower.MILESTONES → hitos con recompensa ÚNICA (la primera vez que se supera ese piso)
//   Tower.MODIFIERS → catálogo de modificadores de piso
// Eventos: 'tower:floor' {floor, isRecord, kills, timeMs, chest, modifiers} · 'tower:end' {floor, kills, timeMs, isRecord}
//
// CURVA DE DIFICULTAD (documentada; la comprueba la prueba de 25 pisos):
//   d(piso) = 1 + 8 · (1 − e^(−(piso−1)/16))   → piso 1: 1 · 5: 2,8 · 10: 4,4 · 20: 6,6 · 30: 7,7 · 50: 8,6 · ∞: 9
//   enemigos = 2 + 0,45·d (2 → 6, nunca más de 6 + 2 del modificador) · pájaros = amenaza real + 2 (4…9)
//   Los tipos de enemigo entran por franjas (cada 3-5 pisos una franja nueva; los mundos 9, 10, 11 y 12 llegan en los
//   pisos 6, 12, 18 y 26). Tablas: 2-5 y 10 al empezar, todas (2-12) desde el piso 13; factor oculto desde el piso 6
//   (5 %) hasta un máximo del 35 %.
import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import Modes from '../core/Modes.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { GAME_W, DEPTHS } from '../config/constants.js';
import { makeRng } from '../systems/util.js';
import { generateLevel, pickArchetype, archetypeName } from '../data/levels/generator.js';
import { getLevel, getFinalLevelIndex } from '../data/levels/index.js';
import { bossArena } from '../data/levels/lairs.js';
import { LAIR_BOSS_IDS, getEndgameBoss } from '../data/endgameBosses.js';
import { ENEMIES } from '../data/enemies.js';
import { elitesForDepth, pickElite } from '../data/enemies/v4elites.js';
import Progression from './Progression.js';
import Chests from './Chests.js';

const tw = (s = SaveManager.get()) => s.endgame.tower;

// ------------------------------------------------------------------------------------------------ catálogos
/** Franjas de enemigos: `from` = primer piso en el que pueden salir; `world` = mundo especial al que pertenecen */
export const BANDS = [
  { from: 1, types: ['basic', 'bucket', 'helmet', 'scout'] },
  { from: 3, types: ['fast', 'armored', 'explosive', 'flyer'] },
  { from: 6, world: 9, types: ['miner', 'stonescorp', 'worm', 'titanbat'] },
  { from: 9, world: 9, types: ['deepguard', 'abyssgolem', 'skeleton', 'medic'] },
  { from: 12, world: 10, types: ['dragonling', 'fireknight', 'salamander', 'flydragon'] },
  { from: 15, world: 10, types: ['armordragon', 'lavaguard', 'darkknight', 'squire'] },
  { from: 18, world: 11, types: ['dimdup', 'shiftspecter', 'gravgremlin', 'clone'] },
  { from: 22, world: 11, types: ['portalguard', 'dimdestroyer', 'ironknight', 'mage'] },
  { from: 26, world: 12, types: ['starsoldier', 'ancientalien', 'galhunter', 'cosmicguard'] },
  { from: 31, world: 12, types: ['stareater', 'colossusbot', 'crystalgolem', 'armoredrobot'] },
];

/** Modificadores de piso (petición §10). `from` = primer piso en el que pueden salir */
export const MODIFIERS = {
  lowgrav: { id: 'lowgrav', from: 2, name: 'Gravedad reducida', icon: 'mod_lowgrav', color: 0x7e57c2, desc: 'Todo pesa menos: los pájaros vuelan más lejos. Fíjate en la línea de puntería.' },
  wind: { id: 'wind', from: 2, name: 'Viento', icon: 'mod_wind', color: 0x26a69a, desc: 'El viento empuja a tus pájaros. La línea de puntería ya lo tiene en cuenta.' },
  reinforced: { id: 'reinforced', from: 3, name: 'Estructuras reforzadas', icon: 'mod_reinforced', color: 0x78909c, desc: 'Los bloques están reforzados y aguantan más golpes.' },
  extra: { id: 'extra', from: 3, name: 'Enemigos adicionales', icon: 'mod_extra', color: 0xef5350, desc: 'Hay dos enemigos más de lo normal (y un pájaro más para ti).' },
  obstacles: { id: 'obstacles', from: 4, name: 'Obstáculos móviles', icon: 'mod_obstacles', color: 0xffa726, desc: 'Hay bloques que se mueven y estorban: espera el momento de lanzar.' },
  regen: { id: 'regen', from: 6, name: 'Enemigos regenerativos', icon: 'mod_regen', color: 0x66bb6a, desc: 'Dos enemigos se curan si pasan un turno sin recibir golpes.' },
  limited: { id: 'limited', from: 7, name: 'Lanzamientos limitados', icon: 'mod_limited', color: 0x5c6bc0, desc: 'Tienes menos pájaros de lo normal: afina la puntería.' },
};
export const MODIFIER_IDS = Object.keys(MODIFIERS);

/** Jefes de los pisos 10, 30, 50… (uno clásico de la 2.0 y uno nuevo, alternando) */
const BOSS_SEQ = [
  { id: 'golem', classic: true, world: 2, name: 'Gólem de Piedra' },
  { id: 'kraken' },
  { id: 'iceQueen', classic: true, world: 3, name: 'Reina de Hielo' },
  { id: 'skeletonKing' },
  { id: 'lavaDragon', classic: true, world: 5, name: 'Dragón de Lava' },
  { id: 'colossus' },
  { id: 'robot', classic: true, world: 6, name: 'Robot Destructor' },
  { id: 'meteorEater' },
];
/** Jefes LEGENDARIOS de los pisos 20, 40, 60… (variante 'legendary' del agente bosses) */
const LEGEND_SEQ = ['spiderQueen', 'darkPhoenix', 'skeletonKing', 'kraken', 'colossus', 'meteorEater'];

/** Hitos: recompensa ÚNICA la primera vez que se supera ese piso (además del cofre normal del piso) */
export const MILESTONES = [
  { floor: 5, coins: 100, text: '¡Primer élite superado!' },
  { floor: 10, coins: 150, chest: 'silver', text: '¡Primer jefe de la Torre!' },
  { floor: 15, coins: 200, chest: 'gold', text: 'Piso 15: escalador experto' },
  { floor: 20, coins: 300, chest: 'epic', text: '¡Jefe legendario derrotado!' },
  { floor: 25, coins: 300, chest: 'gold', text: 'Piso 25: la cima se acerca' },
  { floor: 30, coins: 400, chest: 'epic', text: 'Piso 30: maestro de la Torre' },
  { floor: 40, coins: 500, chest: 'legend', text: 'Piso 40: leyenda de la Torre' },
  { floor: 50, coins: 800, chest: 'legend', text: 'Piso 50: ¡más allá del caos!' },
];

const WORLD_BG = { 9: ['bg_w9_mines', 'bg_w9_crystals'], 10: ['bg_w10_castle', 'bg_w10_mountains'], 11: ['bg_w11_fortress', 'bg_w11_maze'], 12: ['bg_w12_fortress', 'bg_w12_city'] };
const WORLD_NAME = { 9: 'del Abismo', 10: 'del Reino de los Dragones', 11: 'de la Dimensión del Caos', 12: 'del Universo Legendario' };

const seedFor = (seed, floor, salt = 0) => (((Number(seed) || 1) * 131 + floor * 7919 + salt * 104729) >>> 0) || 1;

/** Copia jugable del nivel final de un jefe clásico (2.0) para un piso de la Torre o una oleada de Supervivencia */
export function classicBossArena(boss, opts = {}) {
  const lv = getLevel(boss.world, getFinalLevelIndex(boss.world));
  if (!lv || !(lv.enemies || []).some((e) => e.type === 'boss')) return null;
  for (const k of ['id', 'name', 'tables', 'music']) if (opts[k] != null) lv[k] = opts[k];
  if (opts.hidden != null) lv.math = { ...(lv.math || {}), hidden: opts.hidden };
  if (opts.variant) for (const e of lv.enemies) if (e.type === 'boss') e.variant = opts.variant;
  lv.kind = 'boss';
  lv.archetype = 'jefe';
  delete lv.unlock;
  delete lv.secret;
  delete lv.entrances;
  delete lv.pickups;
  delete lv.ascended;
  return lv;
}

// ------------------------------------------------------------------------------------------------ núcleo
const Tower = {
  MODIFIERS,
  MILESTONES,
  BANDS,

  difficulty(floor) {
    const f = Math.max(1, Math.floor(floor));
    // INTEGRACIÓN: curva más suave (τ 16 → 22). El bot de pruebas perdía 7 de los pisos 11-25; para niños de 8-9 años
    // la subida debe notarse sin cortar la carrera tan pronto: piso 11 ≈ 3,9 · piso 20 ≈ 5,6 · piso 40 ≈ 7,6 · tope 9.
    return Math.round((1 + 8 * (1 - Math.exp(-(f - 1) / 22))) * 10) / 10;
  },

  /** Tablas y factor oculto del piso: cada vez más exigentes, con tope */
  mathFor(floor) {
    const tables = floor <= 3 ? [2, 3, 4, 5, 10] : floor <= 7 ? [2, 3, 4, 5, 6, 7, 8, 10] : floor <= 12 ? [2, 3, 4, 5, 6, 7, 8, 9, 10] : [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const hidden = floor < 6 ? 0 : Math.min(0.35, Math.round((0.05 + (floor - 6) * 0.015) * 100) / 100);
    return { tables, hidden };
  },

  /** Tipos de enemigo que pueden salir en un piso (se filtran los que no existan) */
  poolFor(floor) {
    const open = BANDS.filter((b) => floor >= b.from);
    let bands;
    if (open.length <= 3) bands = open;
    else if (floor < 34) bands = open.slice(-3);
    else {
      // muy arriba: rotan las franjas de los cuatro mundos para que sigan saliendo todos
      const eg = BANDS.filter((b) => b.world);
      const k = Math.floor(floor / 3) % eg.length;
      bands = [eg[k], eg[(k + 3) % eg.length], eg[(k + 5) % eg.length]];
    }
    const types = bands.flatMap((b) => b.types);
    const filler = floor < 12 ? ['basic', 'bucket', 'helmet'] : ['helmet', 'armored'];
    const pool = [...new Set([...types, ...filler])].filter((t) => ENEMIES[t]);
    return { pool, worlds: [...new Set(bands.map((b) => b.world).filter(Boolean))] };
  },

  kindOf(floor) {
    if (floor % 20 === 0) return 'legendBoss';
    if (floor % 10 === 0) return 'boss';
    if (floor % 5 === 0) return 'elite';
    return 'normal';
  },

  bossFor(floor) {
    if (floor % 20 === 0) {
      const id = LEGEND_SEQ[(floor / 20 - 1) % LEGEND_SEQ.length];
      const b = getEndgameBoss(id);
      return { id, variant: 'legendary', classic: false, name: (b && (b.short || b.name)) || id };
    }
    // auditoría 4.0: el jefe de este piso nunca repite al jefe legendario del piso de jefe anterior ni al del siguiente
    const legendAt = (f) => (f >= 20 ? LEGEND_SEQ[(f / 20 - 1) % LEGEND_SEQ.length] : null);
    const near = [legendAt(floor - 10), legendAt(floor + 10)];
    let k = ((floor - 10) / 20) % BOSS_SEQ.length;
    // (se salta media lista: así tampoco repite al jefe normal de dos pisos de jefe antes)
    for (let i = 0; i < BOSS_SEQ.length && near.includes(BOSS_SEQ[k].id); i++) k = (k + (i === 0 ? BOSS_SEQ.length / 2 : 1)) % BOSS_SEQ.length;
    const b = BOSS_SEQ[k];
    if (b.classic) return { ...b, variant: null };
    const e = getEndgameBoss(b.id);
    return { id: b.id, variant: null, classic: false, name: (e && (e.short || e.name)) || b.id };
  },

  /** Modificadores del piso (deterministas con la semilla): 0 en el piso 1 y en los de jefe, 1 desde el 2, 1-2 desde el 9 */
  modifiersFor(floor, seed) {
    const kind = this.kindOf(floor);
    if (floor <= 1 || kind === 'boss' || kind === 'legendBoss') return [];
    const rng = makeRng(seedFor(seed, floor, 3));
    let ids = MODIFIER_IDS.filter((id) => floor >= MODIFIERS[id].from);
    if (kind === 'elite') ids = ids.filter((id) => !['extra', 'limited', 'regen'].includes(id));
    const n = floor >= 9 && kind !== 'elite' && rng() < 0.5 ? 2 : 1;
    const out = [];
    while (out.length < n && ids.length) {
      const id = ids[Math.floor(rng() * ids.length)];
      out.push(id);
      ids = ids.filter((x) => x !== id);
      // combinaciones que serían demasiado: menos pájaros + más enemigos / más aguante
      if (id === 'limited') ids = ids.filter((x) => !['extra', 'reinforced', 'regen'].includes(x));
      if (['extra', 'reinforced', 'regen'].includes(id)) ids = ids.filter((x) => x !== 'limited');
    }
    return out;
  },

  /** Estructura del piso: nunca la misma que la del piso anterior (se calcula en cadena desde el último jefe) */
  archetypeFor(floor, seed) {
    let start = floor;
    while (start > 1 && (start - 1) % 10 !== 0) start--;
    let prev = null;
    let arch = null;
    for (let f = start; f <= floor; f++) {
      if (f % 10 === 0) {
        prev = arch = 'jefe';
        continue;
      }
      arch = pickArchetype(makeRng(seedFor(seed, f, 1)), { avoid: prev });
      prev = arch;
    }
    return arch;
  },

  plan(floor, seed = 1) {
    const f = Math.max(1, Math.floor(floor));
    const kind = this.kindOf(f);
    const d = this.difficulty(f);
    const { pool, worlds } = this.poolFor(f);
    const math = this.mathFor(f);
    const mods = this.modifiersFor(f, seed);
    const rng = makeRng(seedFor(seed, f, 2));
    const p = { floor: f, seed: Number(seed) || 1, kind, difficulty: d, pool, worlds, tables: math.tables, hidden: math.hidden, modifiers: mods, reward: this.rewardFor(f), milestone: MILESTONES.find((m) => m.floor === f) || null };
    // fondo: interior de la torre abajo, pisos altos arriba; algunos pisos se asoman a los mundos especiales
    const w = worlds.length ? worlds[worlds.length - 1] : 0;
    const view = w && (f % 5 === 3 || f % 5 === 2) && rng() < 0.7;
    p.bg = view ? WORLD_BG[w][f % 2] : (f - 1) % 20 >= 10 ? 'bg_tower_b' : 'bg_tower_a';
    p.world = view ? w : 11;
    p.ground = view ? `ground_world${w}` : (f - 1) % 20 >= 10 ? 'ground_world11' : 'ground_world7';
    if (kind === 'boss' || kind === 'legendBoss') {
      p.boss = this.bossFor(f);
      p.archetype = 'jefe';
      p.label = `${kind === 'legendBoss' ? 'Jefe legendario' : 'Jefe'}: ${p.boss.name}`;
      return p;
    }
    p.archetype = this.archetypeFor(f, seed);
    if (kind === 'elite') {
      p.elite = pickElite(rng, { only: elitesForDepth(f) });
      p.label = `Piso de élite: ${(ENEMIES[p.elite] && ENEMIES[p.elite].name) || 'Élite'}`;
    } else p.label = `Piso ${f}`;
    if (mods.includes('wind')) p.wind = (rng() < 0.5 ? -1 : 1) * (0.16 + Math.round(rng() * 8) / 100);
    return p;
  },

  info(floor, seed = null) {
    const cur = this.current();
    const p = this.plan(floor, seed ?? (cur ? cur.seed : 1));
    return {
      floor: p.floor,
      kind: p.kind,
      label: p.label,
      elite: p.elite || null,
      boss: p.boss || null,
      modifiers: p.modifiers.map((id) => ({ ...MODIFIERS[id] })),
      archetype: p.archetype,
      archetypeName: p.archetype === 'jefe' ? 'Sala del jefe' : archetypeName(p.archetype),
      difficulty: p.difficulty,
      worlds: p.worlds,
      worldNames: p.worlds.map((w) => WORLD_NAME[w]),
      tables: p.tables,
      hidden: p.hidden,
      reward: p.reward,
      milestone: p.milestone && !this.milestoneDone(p.floor) ? { ...p.milestone } : null,
      bg: p.bg,
      wind: p.wind || 0,
    };
  },

  buildFloor(floor, seed = 1) {
    const p = this.plan(floor, seed);
    const f = p.floor;
    const name = `Torre del Caos · Piso ${f}`;
    let level = null;
    if (p.boss) {
      if (p.boss.classic) level = classicBossArena(p.boss, { id: `T-${f}`, name, tables: p.tables, hidden: p.hidden });
      if (!level) {
        const id = p.boss.classic ? LAIR_BOSS_IDS[0] : p.boss.id;
        level = bossArena(id, { variant: p.boss.variant, id: `T-${f}`, name, tables: p.tables, hidden: Math.max(p.hidden, p.boss.variant ? 0.3 : 0.2) });
      }
    }
    if (!level) {
      const mods = p.modifiers;
      level = generateLevel({
        seed: seedFor(p.seed, f, 0),
        difficulty: p.difficulty,
        id: `T-${f}`,
        name,
        bg: p.bg,
        ground: p.ground,
        world: p.world,
        pool: p.pool,
        archetype: p.archetype,
        elite: p.elite || null,
        tables: p.tables,
        hidden: p.hidden,
        extraEnemies: mods.includes('extra') ? 2 : 0,
        birdsDelta: (mods.length >= 2 ? 1 : 0) + (f >= 9 ? 1 : 0), // dos modificadores a la vez: un pájaro de más; desde el piso 9, otro (integración)
        minBirds: 4,
        maxBirds: mods.includes('extra') ? 11 : 10,
        reinforced: mods.includes('reinforced') ? 0.7 : 0,
        regen: mods.includes('regen') ? 2 : 0,
        obstacles: mods.includes('obstacles') ? (f >= 16 ? 2 : 1) : 0,
        gravity: mods.includes('lowgrav') ? { y: 0.72 } : null,
        objective: p.kind === 'elite' ? '¡Piso de élite! El del aura dorada es más duro: guárdale un buen golpe.' : `Piso ${f} de la Torre del Caos. ¡Derriba a todos!`,
      });
      level.music = 'tower';
      // lanzamientos limitados: dos pájaros menos de lo normal, pero nunca menos que enemigos + 1 (ni menos de 4)
      if (mods.includes('limited')) level.birds = level.birds.slice(0, Math.min(level.birds.length, Math.max(4, level.enemies.length + 1, level.birds.length - 2)));
    }
    level.tower = { floor: f, seed: p.seed, kind: p.kind, modifiers: p.modifiers.slice(), wind: p.wind || 0, elite: p.elite || null, boss: p.boss || null, archetype: p.archetype };
    return level;
  },

  rewardFor(floor) {
    if (floor % 20 === 0) return 'epic';
    if (floor % 10 === 0) return 'gold';
    if (floor % 5 === 0) return 'silver';
    return null;
  },

  milestoneDone(floor) {
    const m = tw().milestones;
    return !!(m && m[floor]);
  },

  current() {
    const c = tw().current;
    return c && typeof c === 'object' && c.floor >= 1 ? { kills: 0, timeMs: 0, coins: 0, xp: 0, floors: 0, chests: {}, ...c } : null;
  },

  lastRun() {
    const r = tw().lastRun;
    return r && typeof r === 'object' ? { ...r } : null;
  },

  records() {
    const t = tw();
    return {
      bestFloor: t.bestFloor || 0,
      runs: t.runs || 0,
      bestTime: t.bestTime || 0,
      kills: t.kills || 0,
      rewards: { ...(t.rewards || {}) },
      coins: t.coins || 0,
      floors: t.floors || 0,
      milestones: { ...(t.milestones || {}) },
      lastRun: this.lastRun(),
      bestRun: t.bestRun && typeof t.bestRun === 'object' ? { ...t.bestRun } : null,
    };
  },

  abandon() {
    const c = this.current();
    if (!c) return false;
    this.endRun(c.floor - 1, c, 'abandon');
    return true;
  },

  /** Cierra la carrera en curso (derrota o abandono): cuenta la partida, guarda el resumen y avisa */
  endRun(floorReached, run, reason = 'lose') {
    const best = tw().bestFloor || 0;
    const reached = Math.max(0, floorReached);
    const sum = { floor: reached, kills: (run && run.kills) || 0, timeMs: (run && run.timeMs) || 0, coins: (run && run.coins) || 0, xp: (run && run.xp) || 0, chests: { ...((run && run.chests) || {}) }, reason, endedAt: Date.now(), isRecord: reached >= best && reached > 0 && !!(run && run.record) };
    SaveManager.update((s) => {
      const t = tw(s);
      t.runs = (t.runs || 0) + 1;
      t.current = null;
      t.lastRun = sum;
    });
    EventBus.emit('tower:end', { floor: reached, kills: sum.kills, timeMs: sum.timeMs, isRecord: sum.isRecord });
    return sum;
  },

  newRun(opts = {}) {
    return { floor: Math.max(1, Math.floor(opts.floor || 1)), seed: opts.seed || Math.floor(Math.random() * 1e6) + 1, kills: 0, timeMs: 0, startedAt: Date.now(), coins: 0, xp: 0, floors: 0, chests: {} };
  },

  start(scene, opts = {}) {
    const cur = opts.resume !== false ? this.current() : null;
    const run = cur && !opts.floor ? cur : this.newRun(opts);
    if (opts.floor) run.floor = Math.max(1, Math.floor(opts.floor));
    SaveManager.update((s) => (tw(s).current = { ...run }));
    const go = () => scene.scene.start('Game', { mode: 'tower', run });
    if (opts.transition && scene.cameras && scene.cameras.main) {
      scene.cameras.main.fadeOut(220, 11, 22, 48);
      scene.cameras.main.once('camerafadeoutcomplete', go);
    } else go();
  },
};

// ------------------------------------------------------------------------------------------------ en la partida
/** Sistema de la partida: aplica y anuncia los modificadores del piso (viento, refuerzo…) y enseña sus fichas */
class TowerSystem {
  static systemName = 'TowerSystem';

  constructor(scene, info) {
    this.scene = scene;
    this.info = info || {};
    this.objs = [];
    this.unwind = null;
    const mods = this.info.modifiers || [];
    // viento real (solo empuja a los pájaros; la trayectoria prevista lo tiene en cuenta)
    if (mods.includes('wind') && this.info.wind) this.unwind = scene.api.addWind(this.info.wind);
    // refuerzo visible: los bloques reforzados (dmgMult < 1) llevan un tono de acero
    if (mods.includes('reinforced')) for (const b of scene.blocks) if (b.dmgMult < 1 && b.sprite) b.sprite.setTint(0xb9c7dd);
    this.chips(mods);
    this.announce(mods);
  }

  chips(mods) {
    const s = this.scene;
    const n = mods.length;
    mods.forEach((id, i) => {
      const m = MODIFIERS[id];
      PlaceholderFactory.ensure(s, m.icon);
      const x = GAME_W / 2 + (i - (n - 1) / 2) * 76;
      const im = s.add.image(x, 138, m.icon).setScrollFactor(0).setDepth(DEPTHS.hud + 2);
      im.setScale(60 / Math.max(im.width, im.height));
      if (id === 'wind' && this.info.wind < 0) im.setFlipX(true);
      this.objs.push(im);
    });
  }

  announce(mods) {
    const s = this.scene;
    const kind = this.info.kind;
    const head = kind === 'legendBoss' ? '¡JEFE LEGENDARIO!' : kind === 'boss' ? '¡PISO DE JEFE!' : kind === 'elite' ? `PISO ${this.info.floor} · ÉLITE` : `PISO ${this.info.floor}`;
    AudioManager.play('tw_floor');
    const b1 = s.api.banner(head, { ms: 1900, y: 250, size: 70, stroke: '#311B92' });
    this.objs.push(b1.text);
    if (mods.length) {
      const names = mods.map((id) => (id === 'wind' ? `${MODIFIERS[id].name} ${this.info.wind < 0 ? 'en contra' : 'a favor'}` : MODIFIERS[id].name)).join('  +  ');
      const b2 = s.api.banner(names, { ms: 2600, y: 340, size: 38, color: '#FFE082', stroke: '#4A148C' });
      this.objs.push(b2.text);
      s.time.delayedCall(2900, () => {
        if (!s.sys.isActive() || !s.api) return;
        s.api.hint(mods.map((id) => MODIFIERS[id].desc).join('\n'), { duration: 5200 });
      });
    }
  }

  qa() {
    const s = this.scene;
    return { floor: this.info.floor, modifiers: (this.info.modifiers || []).slice(), wind: (s.wind && s.wind.x) || 0, gravity: s.gravity ? s.gravity.y : 1, reinforced: s.blocks.filter((b) => b.dmgMult < 1).length, movers: s.movers.length, regen: s.enemies.filter((e) => e.getBehavior && e.getBehavior('regen')).length, birds: s.level.birds.length };
  }

  destroy() {
    if (this.unwind) this.unwind();
    this.unwind = null;
    for (const o of this.objs) if (o && o.scene) o.destroy();
    this.objs = [];
  }
}

Modes.register('tower', {
  label: 'Torre del Caos',
  buildLevel: (data) => Tower.buildFloor((data.run || {}).floor || 1, (data.run || {}).seed || 1),
  worldId: (data, level) => level.world || 11,
  onStart(scene) {
    const info = (scene.level && scene.level.tower) || { floor: (scene.run || {}).floor || 1, modifiers: [] };
    scene.towerSystem = scene.systems.add(new TowerSystem(scene, info), { name: 'TowerSystem', priority: 40 });
    const seen = info.modifiers || [];
    if (seen.length) {
      SaveManager.update((s) => {
        const t = tw(s);
        if (!t.modifiersSeen || typeof t.modifiersSeen !== 'object') t.modifiersSeen = {};
        for (const id of seen) t.modifiersSeen[id] = (t.modifiersSeen[id] || 0) + 1;
      });
    }
  },
  onWin(result) {
    const run = { ...Tower.newRun(), ...(result.run || {}) };
    const floor = run.floor;
    const plan = Tower.plan(floor, run.seed);
    const prevBest = tw().bestFloor || 0;
    const isRecord = floor > prevBest;
    const chest = Tower.rewardFor(floor);
    const milestone = plan.milestone && !Tower.milestoneDone(floor) ? plan.milestone : null;
    // monedas del piso: la fórmula de nivel + un extra que crece con la altura (con tope) y por modificador
    const bonus = Math.min(30, 4 + floor) + plan.modifiers.length * 6 + (plan.boss ? 20 : 0);
    result.coins = Math.round((result.coins || 0) + bonus + (milestone ? milestone.coins : 0));
    const xp = 12 + (floor % 5 === 0 ? 10 : 0) + (plan.boss ? 15 : 0);
    const chests = [];
    if (chest) chests.push(chest);
    if (milestone && milestone.chest) chests.push(milestone.chest);
    const runChests = { ...(run.chests || {}) };
    for (const c of chests) runChests[c] = (runChests[c] || 0) + 1;
    const next = { ...run, floor: floor + 1, kills: (run.kills || 0) + (result.kills || 0), timeMs: (run.timeMs || 0) + (result.timeMs || 0), coins: (run.coins || 0) + result.coins, xp: (run.xp || 0) + xp, floors: (run.floors || 0) + 1, chests: runChests, record: !!run.record || isRecord };
    SaveManager.update((s) => {
      const t = tw(s);
      t.bestFloor = Math.max(prevBest, floor);
      t.kills = (t.kills || 0) + (result.kills || 0);
      t.coins = (t.coins || 0) + result.coins;
      t.floors = (t.floors || 0) + 1;
      if (isRecord) {
        t.bestTime = next.timeMs; // tiempo total de la carrera que marcó el récord
        t.bestRun = { floor, kills: next.kills, timeMs: next.timeMs, coins: next.coins, at: Date.now() };
      }
      if (!t.rewards || typeof t.rewards !== 'object') t.rewards = {};
      for (const c of chests) t.rewards[c] = (t.rewards[c] || 0) + 1;
      if (milestone) {
        if (!t.milestones || typeof t.milestones !== 'object') t.milestones = {};
        t.milestones[floor] = Date.now();
      }
      t.current = { ...next };
    });
    for (const c of chests) {
      Chests.grant(c, c === 'epic' ? 'tower20' : c === 'gold' ? 'tower10' : 'tower');
      result.rewards.push({ type: 'chest', tier: c, name: Chests.TIER_INFO[c].name, texture: `${Chests.TIER_INFO[c].texture}_closed` });
    }
    Progression.addXP(xp, 'tower');
    result.isNewBest = isRecord;
    const summary = { floor, stars: result.stars, score: result.score, coins: result.coins, bonus, xp, chests, milestone: milestone ? { ...milestone } : null, isRecord, bestFloor: Math.max(prevBest, floor), kills: result.kills || 0, timeMs: result.timeMs || 0, correct: result.correct || 0, wrong: result.wrong || 0, modifiers: plan.modifiers.slice(), kind: plan.kind, boss: plan.boss || null, run: { kills: next.kills, timeMs: next.timeMs, coins: next.coins, xp: next.xp, floors: next.floors, chests: runChests } };
    result.extra.tower = { ...summary, chest, next: Tower.info(floor + 1, run.seed) };
    result.nextRun = next;
    EventBus.emit('tower:floor', { floor, isRecord, kills: next.kills, timeMs: next.timeMs, chest, modifiers: plan.modifiers.slice() });
    return { scene: 'Tower', data: { view: 'floor', summary } };
  },
  onLose(info) {
    const run = { ...Tower.newRun(), ...(info.run || {}) };
    const full = { ...run, kills: (run.kills || 0) + (info.kills || 0), timeMs: (run.timeMs || 0) + (info.timeMs || 0) };
    SaveManager.update((s) => (tw(s).kills = (tw(s).kills || 0) + (info.kills || 0)));
    const sum = Tower.endRun(run.floor - 1, full, 'lose');
    info.extra = { ...(info.extra || {}), tower: { floor: run.floor, reached: run.floor - 1, bestFloor: tw().bestFloor || 0 } };
    return { scene: 'Tower', data: { view: 'end', summary: { ...sum, lostAt: run.floor, enemiesLeft: info.enemiesLeft } } };
  },
  nav(data, outcome, result) {
    const exit = { scene: 'Tower', data: {}, label: 'Torre' };
    if (outcome === 'win') return { exit, retry: null, next: { scene: 'Game', data: { mode: 'tower', run: (result && result.nextRun) || { ...(data.run || {}), floor: ((data.run || {}).floor || 1) + 1 } }, label: 'Subir' } };
    if (outcome === 'lose') return { exit, retry: { scene: 'Game', data: { mode: 'tower', run: Tower.newRun() }, label: 'Otra vez' }, next: null };
    return { exit };
  },
});

// ganchos de QA (docs/V4_SPEC.md §11)
EventBus.on('qa:ready', (MB) =>
  Object.assign(MB, {
    /** Plan de un piso: towerPlan(7, 12345) → {kind, modifiers, archetype, pool, …} */
    towerPlan: (floor = 1, seed = 12345) => Tower.plan(floor, seed),
    towerInfo: (floor = 1, seed = 12345) => Tower.info(floor, seed),
    /** Estado de los modificadores en la partida actual (viento, gravedad, bloques reforzados…) */
    towerState() {
      const g = MB.scene && MB.scene('Game');
      return g && g.towerSystem && g.sys.isActive() ? g.towerSystem.qa() : null;
    },
  }),
);

export default Tower;
export { Tower, TowerSystem };
