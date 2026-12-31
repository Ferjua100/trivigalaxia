// MODO SUPERVIVENCIA (4.0, petición §11). Dueño: agente `tower-survival`.
// Oleadas sucesivas en el coliseo DENTRO de una misma partida: al caer el último enemigo se monta la oleada
// siguiente sin salir (estructura nueva, pájaros de refuerzo) y, tras determinadas oleadas, se elige UNA de tres
// mejoras temporales que se acumulan durante la carrera. Cada 10 oleadas, un JEFE FINAL en su propia arena (partida
// aparte que conserva la carrera). La carrera termina al quedarse sin pájaros. Guardado: save.endgame.survival.
//
// CALENDARIO DE OLEADAS (se repite cada 10; cada ciclo es más duro, con tope suave):
//    1 normal · 2 normal* · 3 especiales (voladores y enemigos con truco) · 4 normal* · 5 ÉLITE · 6 especiales* ·
//    7 MINIJEFE (enemigo legendario con escolta) · 8 normal* · 9 ÉLITE con escolta · 10 JEFE FINAL*
//    (* = al superarla se elige una mejora).  Dificultad: d(oleada) = 1 + 7 · (1 − e^(−(oleada−1)/12))  → 1 … 8.
//
//   Survival.plan(wave, seed) → {wave, kind: 'normal'|'special'|'elite'|'miniboss'|'boss', label, difficulty, pool,
//                                elite?, miniboss?, boss?, upgradeAfter: bool, tables, hidden}
//   Survival.buildWave(wave, seed, {avoid, birds}) → nivel   ·   Survival.start(scene, {wave, seed, resume})
//   Survival.current() → carrera guardada (se guarda al empezar cada oleada) | null   ·   Survival.abandon()
//   Survival.records() → {bestWave, runs, kills, rewards, coins, waves, milestones, lastRun, bestRun}
//   Survival.rewardFor(wave) → cofre de esa oleada | null (cada 5: plata · cada 10: oro)
//   Survival.MILESTONES → recompensas ÚNICAS por alcanzar oleadas nuevas
//   Survival.UPGRADES → [{id, name, icon, desc, max}]   ·   Survival.levels(run) → {power, precision, resist, ability, coins}
//   Survival.offer(wave, seed, run) → tres mejoras a elegir   ·   Survival.applyPick(run, id) → run con la mejora
//   showUpgradeChoice(scene, options, levels, onPick) → {destroy()} panel de elección (partida y pantalla de jefe)
// Eventos: 'survival:wave' {wave, isRecord, kills, kind} · 'survival:end' {wave, kills, isRecord} ·
//          'survival:upgrade' {id, level, wave}
import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import Modes from '../core/Modes.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { GAME_W, GAME_H, GROUND_Y, DEPTHS, COLORS } from '../config/constants.js';
import { makeRng } from '../systems/util.js';
import { generateLevel } from '../data/levels/generator.js';
import { foe } from '../data/levels/helpers.js';
import { bossArena } from '../data/levels/lairs.js';
import { getEndgameBoss } from '../data/endgameBosses.js';
import { ENEMIES } from '../data/enemies.js';
import { elitesForDepth, pickElite } from '../data/enemies/v4elites.js';
import BlockFactory from '../physics/BlockFactory.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Transitions from '../ui/Transitions.js';
import Progression from './Progression.js';
import Chests from './Chests.js';
import Tower, { classicBossArena } from './Tower.js';

const sv = (s = SaveManager.get()) => s.endgame.survival;

export const UPGRADES = [
  { id: 'power', name: 'Potencia', icon: 'up_power', max: 5, desc: 'Tus pájaros golpean un 15 % más fuerte.' },
  { id: 'precision', name: 'Precisión', icon: 'up_precision', max: 2, desc: 'Línea de puntería más larga.', desc2: 'Una mira marca dónde chocará el pájaro.' },
  { id: 'resist', name: 'Resistencia', icon: 'up_resist', max: 5, desc: 'Un pájaro extra ahora, otro más en cada oleada y sitio para uno más en la cola.' },
  { id: 'ability', name: 'Habilidad mejorada', icon: 'up_ability', max: 4, desc: 'Las habilidades especiales pegan más fuerte y sueltan una onda al chocar.' },
  { id: 'coins', name: 'Bonificación de monedas', icon: 'up_coins', max: 5, desc: 'Un 30 % más de monedas por oleada y monedas por cada enemigo.' },
];
const UP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** Recompensas ÚNICAS por alcanzar una oleada por primera vez */
export const MILESTONES = [
  { wave: 3, coins: 50, text: '¡Tres oleadas seguidas!' },
  { wave: 5, coins: 100, text: '¡Primer élite del coliseo!' },
  { wave: 8, coins: 150, chest: 'silver', text: 'Oleada 8: gladiador' },
  { wave: 10, coins: 200, chest: 'gold', text: '¡Primer jefe final derrotado!' },
  { wave: 15, coins: 300, chest: 'gold', text: 'Oleada 15: campeón del coliseo' },
  { wave: 20, coins: 400, chest: 'epic', text: '¡Segundo jefe final derrotado!' },
  { wave: 25, coins: 500, chest: 'epic', text: 'Oleada 25: leyenda del coliseo' },
  { wave: 30, coins: 800, chest: 'legend', text: '¡Tercer jefe final derrotado!' },
];

const CALENDAR = ['normal', 'normal', 'special', 'normal', 'elite', 'special', 'miniboss', 'normal', 'elite', 'boss'];
const UPGRADE_AFTER = new Set([2, 4, 6, 8, 10]);
const KIND_LABEL = { normal: '', special: 'Especiales', elite: 'Élite', miniboss: 'Minijefe', boss: 'Jefe final' };
/** Minijefes (variante legendaria: su escudo cae al encadenar 2 aciertos) por ciclo */
const MINIBOSSES = ['helmet', 'abyssgolem', 'lavaguard', 'dimdestroyer', 'cosmicguard', 'colossusbot'];
/** Jefes finales por ciclo: uno clásico y uno nuevo, alternando */
const BOSSES = [
  { id: 'golem', classic: true, world: 2, name: 'Gólem de Piedra' },
  { id: 'spiderQueen' },
  { id: 'iceQueen', classic: true, world: 3, name: 'Reina de Hielo' },
  { id: 'skeletonKing' },
  { id: 'lavaDragon', classic: true, world: 5, name: 'Dragón de Lava' },
  { id: 'kraken' },
  { id: 'robot', classic: true, world: 6, name: 'Robot Destructor' },
  { id: 'colossus' },
  { id: 'darkPhoenix' },
  { id: 'meteorEater' },
];
const SPECIAL = new Set(['flyer', 'fast', 'explosive', 'titanbat', 'worm', 'stonescorp', 'skeleton', 'medic', 'flydragon', 'salamander', 'fireknight', 'shiftspecter', 'gravgremlin', 'dimdup', 'clone', 'mage', 'galhunter', 'ancientalien', 'stareater', 'squire']);
const FLOCK = ['yellow', 'black', 'blue', 'red', 'black', 'yellow', 'red', 'blue'];
const START_BIRDS = 3;
const MAX_QUEUE = 10;

const seedFor = (seed, wave, salt = 0) => (((Number(seed) || 1) * 977 + wave * 104729 + salt * 7919) >>> 0) || 1;
const flockAt = (i) => FLOCK[((i % FLOCK.length) + FLOCK.length) % FLOCK.length];

const Survival = {
  UPGRADES,
  MILESTONES,
  CALENDAR,

  difficulty(wave) {
    const w = Math.max(1, Math.floor(wave));
    return Math.round((1 + 7 * (1 - Math.exp(-(w - 1) / 12))) * 10) / 10;
  },

  levels(run) {
    const out = { power: 0, precision: 0, resist: 0, ability: 0, coins: 0 };
    for (const id of (run && run.upgrades) || []) if (id in out) out[id]++;
    return out;
  },

  plan(wave, seed = 1) {
    const w = Math.max(1, Math.floor(wave));
    const cyc = Math.floor((w - 1) / 10);
    const pos = ((w - 1) % 10) + 1;
    const kind = CALENDAR[pos - 1];
    const d = this.difficulty(w);
    const rng = makeRng(seedFor(seed, w, 1));
    const { pool, worlds } = Tower.poolFor(Math.max(1, Math.round(w * 1.4)));
    const math = Tower.mathFor(Math.max(1, Math.round(w * 1.2)));
    const p = { wave: w, cycle: cyc, pos, kind, difficulty: d, pool, worlds, tables: math.tables, hidden: math.hidden, upgradeAfter: UPGRADE_AFTER.has(pos), label: `Oleada ${w}${KIND_LABEL[kind] ? ` · ${KIND_LABEL[kind]}` : ''}`, reward: this.rewardFor(w) };
    if (kind === 'special') {
      const sp = pool.filter((t) => SPECIAL.has(t));
      if (sp.length >= 2) p.pool = sp;
    } else if (kind === 'elite') p.elite = pickElite(rng, { only: elitesForDepth(w + 4) });
    else if (kind === 'miniboss') p.miniboss = MINIBOSSES.filter((t) => ENEMIES[t])[cyc % MINIBOSSES.length] || 'helmet';
    else if (kind === 'boss') {
      const b = BOSSES[cyc % BOSSES.length];
      const e = b.classic ? null : getEndgameBoss(b.id);
      p.boss = { ...b, classic: !!b.classic, name: b.name || (e && (e.short || e.name)) || b.id, variant: cyc >= BOSSES.length ? 'legendary' : null };
      p.label = `Oleada ${w} · Jefe final: ${p.boss.name}`;
    }
    return p;
  },

  /** Pájaros de refuerzo al empezar una oleada: lo que pide la oleada (amenaza real) + los de Resistencia */
  /** Tope de la cola de pájaros: 10, y 11 con la mejora «Resistencia» */
  maxQueue(run) {
    return MAX_QUEUE + (this.levels(run).resist > 0 ? 1 : 0);
  },

  /**
   * Pájaros de refuerzo al empezar una oleada. `carried` = pájaros que te quedan (null = no se tiene en cuenta).
   * Auditoría 4.0: desde la oleada 7 el refuerzo depende de lo que guardas (la cola ya no se llena sola hasta el tope):
   * se repone hasta «lo que pide la oleada + 1», con un mínimo de 2. Cada nivel de «Resistencia» suma 1 a todo.
   */
  grantFor(level, run, first = false, carried = null) {
    const lv = this.levels(run);
    // las seis primeras oleadas son más generosas (que nadie caiga nada más empezar); después, lo justo
    const early = (run && run.wave ? run.wave : 1) <= 6;
    const need = (level.birds || []).length;
    let base = Math.max(early ? 3 : 2, Math.min(7, need - (early ? 1 : 2)));
    if (!early && carried != null) base = Math.max(2, Math.min(base, need + 1 - carried));
    return base + lv.resist + (first ? START_BIRDS : 0);
  },

  buildWave(wave, seed = 1, opts = {}) {
    const p = this.plan(wave, seed);
    const name = 'Supervivencia';
    if (p.boss) {
      let lv = p.boss.classic ? classicBossArena(p.boss, { id: `S-${p.wave}`, name: p.label, tables: p.tables, hidden: p.hidden }) : null;
      if (!lv) lv = bossArena(p.boss.classic ? 'spiderQueen' : p.boss.id, { variant: p.boss.variant, id: `S-${p.wave}`, name: p.label, tables: p.tables, hidden: Math.max(0.2, p.hidden) });
      lv.survival = { wave: p.wave, kind: 'boss', boss: p.boss };
      return lv;
    }
    const d = p.difficulty;
    const base = { seed: seedFor(seed, p.wave, 0), difficulty: d, id: `S-${p.wave}`, name, bg: 'bg_survival', world: 10, ground: 'ground_world2', pool: p.pool, hidden: p.hidden, tables: p.tables, noMechanics: true, avoid: opts.avoid || null, objective: `${p.label}. ¡Aguanta en el coliseo!` };
    let level;
    if (p.kind === 'elite') level = generateLevel({ ...base, elite: p.elite, count: p.pos === 9 ? Math.round(1 + d * 0.4) : Math.round(d * 0.35) });
    else if (p.kind === 'miniboss') level = generateLevel({ ...base, frontYard: false, count: 2, extra: [foe(p.miniboss, 1230, GROUND_Y, { variant: 'legendary' })] });
    else if (p.kind === 'special') level = generateLevel({ ...base, count: Math.round(2 + d * 0.35), airMax: 2 });
    else level = generateLevel({ ...base, count: Math.round(2 + d * 0.4) });
    level.music = 'survival';
    if (p.kind === 'miniboss') level.birds = [...level.birds, 'black', 'yellow'];
    level.survival = { wave: p.wave, kind: p.kind, elite: p.elite || null, miniboss: p.miniboss || null, grant: level.birds.length };
    if (Array.isArray(opts.birds)) level.birds = opts.birds.slice();
    return level;
  },

  rewardFor(wave) {
    if (wave % 10 === 0) return 'gold';
    if (wave % 5 === 0) return 'silver';
    return null;
  },

  milestoneDone(wave) {
    const m = sv().milestones;
    return !!(m && m[wave]);
  },

  /** Tres mejoras a elegir tras una oleada (deterministas con la semilla; nunca una que ya esté al máximo) */
  offer(wave, seed, run) {
    const lv = this.levels(run);
    const rng = makeRng(seedFor(seed, wave, 5));
    const list = UPGRADES.filter((u) => lv[u.id] < u.max).map((u) => ({ u, k: rng() })).sort((a, b) => a.k - b.k).map((e) => e.u);
    return list.slice(0, 3).map((u) => ({ id: u.id, name: u.name, icon: u.icon, level: lv[u.id], max: u.max, desc: u.id === 'precision' && lv.precision >= 1 ? u.desc2 : u.desc }));
  },

  applyPick(run, id) {
    if (!UP[id]) return run;
    const lv = this.levels(run);
    if (lv[id] >= UP[id].max) return run;
    run.upgrades = [...(run.upgrades || []), id];
    SaveManager.update((s) => {
      const r = sv(s);
      if (!r.upgradesPicked || typeof r.upgradesPicked !== 'object') r.upgradesPicked = {};
      r.upgradesPicked[id] = (r.upgradesPicked[id] || 0) + 1;
      if (r.current && typeof r.current === 'object') r.current.upgrades = run.upgrades.slice();
    });
    EventBus.emit('survival:upgrade', { id, level: lv[id] + 1, wave: run.wave });
    return run;
  },

  current() {
    const c = sv().current;
    return c && typeof c === 'object' && c.wave >= 1 ? { kills: 0, coins: 0, xp: 0, timeMs: 0, waves: 0, chests: {}, upgrades: [], ...c } : null;
  },

  records() {
    const r = sv();
    return {
      bestWave: r.bestWave || 0,
      runs: r.runs || 0,
      kills: r.kills || 0,
      rewards: { ...(r.rewards || {}) },
      coins: r.coins || 0,
      waves: r.waves || 0,
      milestones: { ...(r.milestones || {}) },
      lastRun: r.lastRun && typeof r.lastRun === 'object' ? { ...r.lastRun } : null,
      bestRun: r.bestRun && typeof r.bestRun === 'object' ? { ...r.bestRun } : null,
      upgradesPicked: { ...(r.upgradesPicked || {}) },
    };
  },

  newRun(opts = {}) {
    return { wave: Math.max(1, Math.floor(opts.wave || 1)), seed: opts.seed || Math.floor(Math.random() * 1e6) + 1, kills: 0, upgrades: Array.isArray(opts.upgrades) ? opts.upgrades.slice() : [], coins: 0, xp: 0, timeMs: 0, waves: 0, chests: {}, birds: null, startedAt: Date.now(), flock: 0 };
  },

  saveCurrent(run) {
    SaveManager.update((s) => (sv(s).current = JSON.parse(JSON.stringify(run))));
  },

  /**
   * Oleada superada: récords, recompensas (monedas ya pagadas aquí salvo `pay: false`), cofres e hitos.
   * Devuelve el resumen {wave, coins, xp, chests, milestone, isRecord}.
   */
  completeWave(run, { kills = 0, levelCoins = 0, pay = true, timeMs = 0 } = {}) {
    const wave = run.wave;
    const lv = this.levels(run);
    const p = this.plan(wave, run.seed);
    const prevBest = sv().bestWave || 0;
    const isRecord = wave > prevBest;
    const ms = MILESTONES.find((m) => m.wave === wave);
    const milestone = ms && !this.milestoneDone(wave) ? ms : null;
    const base = Math.min(40, 8 + wave * 2) + (p.kind === 'elite' ? 10 : p.kind === 'miniboss' ? 15 : p.kind === 'boss' ? 30 : 0);
    const coins = Math.round(base * (1 + 0.3 * lv.coins)) + Math.max(0, Math.round(levelCoins)) + (milestone ? milestone.coins : 0);
    const xp = 8 + (p.kind === 'boss' ? 12 : p.kind === 'normal' ? 0 : 4);
    const chests = [];
    const c = this.rewardFor(wave);
    if (c) chests.push(c);
    if (milestone && milestone.chest) chests.push(milestone.chest);
    run.kills = (run.kills || 0) + kills;
    run.coins = (run.coins || 0) + coins;
    run.xp = (run.xp || 0) + xp;
    run.waves = (run.waves || 0) + 1;
    run.timeMs = (run.timeMs || 0) + timeMs;
    run.record = !!run.record || isRecord;
    run.chests = { ...(run.chests || {}) };
    for (const t of chests) run.chests[t] = (run.chests[t] || 0) + 1;
    SaveManager.update((s) => {
      const r = sv(s);
      r.bestWave = Math.max(prevBest, wave);
      r.kills = (r.kills || 0) + kills;
      r.coins = (r.coins || 0) + coins;
      r.waves = (r.waves || 0) + 1;
      if (!r.rewards || typeof r.rewards !== 'object') r.rewards = {};
      for (const t of chests) r.rewards[t] = (r.rewards[t] || 0) + 1;
      if (milestone) {
        if (!r.milestones || typeof r.milestones !== 'object') r.milestones = {};
        r.milestones[wave] = Date.now();
      }
      if (isRecord) r.bestRun = { wave, kills: run.kills, coins: run.coins, upgrades: (run.upgrades || []).slice(), at: Date.now() };
      if (pay) s.player.coins += coins;
    });
    if (pay) EventBus.emit('coins:changed', { coins: SaveManager.get().player.coins, delta: coins });
    for (const t of chests) Chests.grant(t, t === 'gold' ? 'survival10' : 'survival');
    Progression.addXP(xp, 'survival');
    EventBus.emit('survival:wave', { wave, isRecord, kills: run.kills, kind: p.kind });
    return { wave, kind: p.kind, coins, xp, chests, milestone: milestone ? { ...milestone } : null, isRecord, bestWave: Math.max(prevBest, wave) };
  },

  /** Cierra la carrera (derrota o abandono) y guarda su resumen */
  endRun(run, reason = 'lose') {
    const best = sv().bestWave || 0;
    const reached = Math.max(0, (run.wave || 1) - 1);
    const sum = { wave: reached, lostAt: run.wave || 1, kills: run.kills || 0, coins: run.coins || 0, xp: run.xp || 0, timeMs: run.timeMs || 0, chests: { ...(run.chests || {}) }, upgrades: (run.upgrades || []).slice(), reason, endedAt: Date.now(), isRecord: !!run.record && reached >= best && reached > 0 };
    SaveManager.update((s) => {
      const r = sv(s);
      r.runs = (r.runs || 0) + 1;
      r.current = null;
      r.lastRun = sum;
    });
    EventBus.emit('survival:end', { wave: reached, kills: sum.kills, isRecord: sum.isRecord });
    return sum;
  },

  abandon() {
    const c = this.current();
    if (!c) return false;
    this.endRun(c, 'abandon');
    return true;
  },

  start(scene, opts = {}) {
    const cur = opts.resume ? this.current() : null;
    const run = cur || this.newRun(opts);
    this.saveCurrent(run);
    scene.scene.start('Game', { mode: 'survival', run });
  },
};

// ------------------------------------------------------------------------------------------------ elección de mejora
/** Panel «Elige una mejora» (tres cartas). Vale en la partida y en la pantalla de jefe. Devuelve {destroy()} */
export function showUpgradeChoice(scene, options, onPick, { title = '¡Elige una mejora!', subtitle = 'Dura toda la carrera y se acumula.' } = {}) {
  const root = scene.add.container(0, 0).setDepth(DEPTHS.modal + 20).setScrollFactor(0);
  root.isUi = true;
  const dim = scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.62).setScrollFactor(0).setInteractive();
  dim.isUi = true;
  root.add(dim);
  root.add(Theme.title(scene, GAME_W / 2, 150, title, 64).setScrollFactor(0));
  root.add(Theme.text(scene, GAME_W / 2, 215, subtitle, { size: 28, color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 6 }).setScrollFactor(0));
  const n = options.length;
  const W = 380;
  const H = 470;
  const gap = 40;
  let done = false;
  const api = {
    options,
    pick(i) {
      const o = typeof i === 'string' ? options.find((x) => x.id === i) : options[i];
      if (!o || done) return false;
      done = true;
      AudioManager.play('sv_upgrade');
      root.destroy();
      onPick(o.id, o);
      return true;
    },
    destroy() {
      done = true;
      if (root.scene) root.destroy();
    },
  };
  options.forEach((o, i) => {
    const x = GAME_W / 2 + (i - (n - 1) / 2) * (W + gap);
    const y = 500;
    const g = scene.add.graphics().setScrollFactor(0);
    Theme.drawPanel(g, x - W / 2, y - H / 2, W, H, { radius: 26, borderWidth: 6, shadow: 10 });
    root.add(g);
    PlaceholderFactory.ensure(scene, o.icon);
    const im = scene.add.image(x, y - 145, o.icon).setScrollFactor(0);
    im.setScale(136 / Math.max(im.width, im.height));
    root.add(im);
    root.add(Theme.text(scene, x, y - 36, o.name, { size: 29, style: 'heading', color: '#2B2D42', wrap: W - 40 }).setScrollFactor(0));
    root.add(Theme.text(scene, x, y + 50, o.desc, { size: 22, color: '#5D3A1A', wrap: W - 50 }).setScrollFactor(0));
    // nivel: puntitos (los llenos = lo que ya tienes; el siguiente parpadea)
    const pg = scene.add.graphics().setScrollFactor(0);
    for (let k = 0; k < o.max; k++) {
      const px = x + (k - (o.max - 1) / 2) * 26;
      pg.fillStyle(0x5d3a1a, 1).fillCircle(px, y + 120, 10);
      pg.fillStyle(k < o.level ? COLORS.gold : k === o.level ? COLORS.ok : 0xe8d8b8, 1).fillCircle(px, y + 120, 7);
    }
    root.add(pg);
    const b = new Button(scene, x, y + 185, { text: 'Elegir', width: 250, height: 76, fontSize: 32, color: 'ok', onClick: () => api.pick(i) });
    b.setScrollFactor(0);
    root.add(b);
    im.setScale(0.01);
    scene.tweens.add({ targets: im, scale: 136 / Math.max(im.width, im.height), duration: 320, delay: 80 * i, ease: 'Back.easeOut' });
  });
  AudioManager.play('sv_choice');
  scene.upgradeChoice = api;
  return api;
}

// ------------------------------------------------------------------------------------------------ en la partida
/** Sistema de la partida: oleadas encadenadas, mejoras temporales y refuerzos */
class SurvivalSystem {
  static systemName = 'SurvivalSystem';

  constructor(scene, run) {
    this.scene = scene;
    this.run = run;
    this.wave = run.wave;
    this.plan = Survival.plan(run.wave, run.seed);
    this.bossMatch = this.plan.kind === 'boss';
    this.busy = false;
    this.cleared = false;
    this.zeroSince = 0;
    this.pendingChoice = false;
    this.lastArch = scene.level.archetype || null;
    this.waveKills = 0;
    this.waveStart = 0;
    this.coinsBase = 0;
    this.objs = [];
    this.broken = [];
    this.choice = null;
    this.lv = Survival.levels(run);
    for (const b of scene.waitingBirds || []) this.buffBird(b);
    this.hud();
    this.applyPrecision();
    if (!this.bossMatch) {
      scene.time.delayedCall(350, () => {
        if (!scene.sys.isActive()) return;
        AudioManager.play('sv_wave');
        const b = scene.api.banner(this.plan.label.toUpperCase(), { ms: 1900, y: 250, size: 62, stroke: '#7A1F1F' });
        this.objs.push(b.text);
      });
    }
  }

  // ---- mejoras
  buffBird(b) {
    if (!b || b.__svBuff === this.lv.power) return;
    const base = b.__svBase ?? b.baseDamageMult ?? 1;
    b.__svBase = base;
    b.__svBuff = this.lv.power;
    b.baseDamageMult = base * (1 + 0.15 * this.lv.power);
    b.damageMult = b.baseDamageMult * (b.powered ? 1.2 : 1);
  }

  onBirdSpawn(bird) {
    this.buffBird(bird);
  }

  onLaunch(bird) {
    this.buffBird(bird);
    if (this.mark) this.mark.setVisible(false);
  }

  onAbility(bird) {
    const n = this.lv.ability;
    if (!n || !bird) return;
    bird.damageMult *= 1 + 0.2 * n;
    bird.__svWave = true;
  }

  onBirdImpact(bird, other, vRel, point) {
    const n = this.lv.ability;
    if (!n || !bird || !bird.__svWave || vRel < 2) return;
    bird.__svWave = false;
    const p = point || { x: bird.x, y: bird.y };
    this.scene.api.after(40, () => this.scene.api.explode(p.x, p.y, { radius: 90 + 30 * n, damage: 30 + 25 * n, force: 8 + 2 * n, source: 'ability', tint: 0x7fd4ff }));
  }

  onBlockBroken(block) {
    if (block && !this.bossMatch) this.broken.push(block); // su sprite oculto y su cuerpo-sensor se retiran al limpiar el coliseo
  }

  onEnemyKilled(enemy) {
    this.waveKills++;
    const n = this.lv.coins;
    if (n > 0 && enemy) this.scene.api.addLevelCoins(n, enemy.x, enemy.y - (enemy.radius || 30) - 34);
  }

  applyPrecision() {
    const s = this.scene;
    const base = this.lv.precision >= 1 ? 1 : 0.55;
    if (s.aimDotLimit == null || s.aimDotLimit > base || (this.lastBase != null && s.aimDotLimit === this.lastBase && base > this.lastBase)) s.aimDotLimit = base;
    this.lastBase = base;
  }

  /** Mira de impacto (Precisión 2): primer punto de la trayectoria prevista que toca un enemigo, un bloque o el suelo */
  updateMark() {
    const s = this.scene;
    const sl = s.slingshot;
    if (this.lv.precision < 2 || !sl || !sl.dragging || !sl.bird) {
      if (this.mark) this.mark.setVisible(false);
      return;
    }
    const v = sl.velocityFor(sl.pull);
    const pts = sl.predict(v.x, v.y, sl.pocket.x, sl.pocket.y, 220);
    let hit = pts[pts.length - 1] || null;
    outer: for (let i = 4; i < pts.length; i += 2) {
      const p = pts[i];
      for (const e of s.enemies) {
        if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) < e.radius + 12) {
          hit = p;
          break outer;
        }
      }
      for (const b of s.blocks) {
        if (b.dead || !b.body) continue;
        const bb = b.body.bounds;
        if (p.x > bb.min.x - 10 && p.x < bb.max.x + 10 && p.y > bb.min.y - 10 && p.y < bb.max.y + 10) {
          hit = p;
          break outer;
        }
      }
    }
    if (!hit) return;
    if (!this.mark) {
      PlaceholderFactory.ensure(s, 'sv_crosshair');
      this.mark = s.add.image(0, 0, 'sv_crosshair').setDepth(DEPTHS.trajectory + 1);
      this.objs.push(this.mark);
    }
    this.mark.setPosition(hit.x, Math.min(hit.y, GROUND_Y - 4)).setVisible(true).setScale(0.8 + 0.08 * Math.sin(s.gameTime / 120));
  }

  // ---- HUD
  hud() {
    const s = this.scene;
    for (const o of this.hudObjs || []) if (o && o.scene) o.destroy();
    this.hudObjs = [];
    const add = (o) => {
      o.setScrollFactor(0).setDepth(DEPTHS.hud + 2);
      this.hudObjs.push(o);
      return o;
    };
    // en la partida del jefe el nombre del nivel ya dice la oleada
    if (!this.bossMatch) add(Theme.text(s, GAME_W / 2, 128, Survival.plan(this.wave, this.run.seed).label, { size: 30, style: 'heading', color: '#FFFFFF', stroke: '#7A1F1F', strokeThickness: 7 }));
    const have = UPGRADES.filter((u) => this.lv[u.id] > 0);
    have.forEach((u, i) => {
      const x = GAME_W / 2 + (i - (have.length - 1) / 2) * 66;
      PlaceholderFactory.ensure(s, u.icon);
      const im = add(s.add.image(x, 178, u.icon));
      im.setScale(48 / Math.max(im.width, im.height));
      add(Theme.text(s, x + 20, 196, `${this.lv[u.id]}`, { size: 22, style: 'heading', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 5 }));
    });
  }

  // ---- oleadas
  alive() {
    return this.scene.enemies.filter((e) => !e.dead).length;
  }

  objectiveMet() {
    return this.bossMatch ? null : false; // en el coliseo nunca se «gana»: siempre viene otra oleada
  }

  onOutOfBirds() {
    // el último pájaro limpió la oleada justo al final: no es una derrota, llegan los refuerzos de la siguiente
    if (this.bossMatch || this.alive() > 0) return null;
    return [flockAt((this.run.flock = (this.run.flock || 0) + 1))];
  }

  update(time) {
    const s = this.scene;
    this.applyPrecision();
    this.updateMark();
    if (this.bossMatch || this.busy || s.state === 'WIN' || s.state === 'LOSE' || s.state === 'INTRO') return;
    if (this.alive() > 0) {
      this.zeroSince = 0;
      return;
    }
    if (!this.zeroSince) this.zeroSince = time;
    if (this.cleared || time - this.zeroSince < 650) return;
    this.finishWave();
    // sin disparo en curso (cayó por un derrumbe mientras se preguntaba o se apuntaba): la siguiente llega ya
    if (s.state === 'QUESTION' || s.state === 'EXPLAIN' || s.state === 'AIM') {
      const next = Survival.plan(this.wave + 1, this.run.seed);
      if (next.kind !== 'boss') {
        this.pendingChoice = this.pendingChoice || this.plan.upgradeAfter;
        this.spawnWave(this.wave + 1);
      }
    }
  }

  onTurnResolved() {
    const s = this.scene;
    if (this.bossMatch || this.busy) return;
    if (this.alive() === 0) {
      if (!this.cleared) this.finishWave();
      this.transition();
    } else if (this.pendingChoice) {
      this.hold();
      this.choose(() => this.release());
    }
    return undefined;
  }

  /** Pausa el flujo de turnos de GameScene (continueAfterTurn no hace nada si el estado no es RESOLVE) */
  hold() {
    this.busy = true;
    this.scene.state = 'WAVE';
  }

  release() {
    const s = this.scene;
    this.busy = false;
    if (!s.sys.isActive() || s.state !== 'WAVE') return;
    s.state = 'RESOLVE';
    s.continueAfterTurn();
  }

  finishWave() {
    const s = this.scene;
    this.cleared = true;
    const lc = Math.max(0, (s.levelCoins || 0) - this.coinsBase);
    this.coinsBase = s.levelCoins || 0;
    const sum = Survival.completeWave(this.run, { kills: this.waveKills, levelCoins: lc, timeMs: Math.round((s.gameTime || 0) - this.waveStart) });
    this.waveStart = s.gameTime || 0;
    this.waveKills = 0;
    this.lastSummary = sum;
    AudioManager.play('sv_clear');
    const b = s.api.banner(`¡OLEADA ${sum.wave} SUPERADA!`, { ms: 1500, y: 250, size: 58, color: '#FFE082', stroke: '#1B5E20' });
    this.objs.push(b.text);
    const lines = [`+${sum.coins} monedas`];
    if (sum.chests.length) lines.push(sum.chests.map((t) => Chests.TIER_INFO[t].name).join(' + '));
    if (sum.milestone) lines.push(sum.milestone.text);
    if (sum.isRecord) lines.push('¡Nuevo récord!');
    const b2 = s.api.banner(lines.join('  ·  '), { ms: 1900, y: 330, size: 32, color: '#FFFFFF', stroke: '#2B2D42' });
    this.objs.push(b2.text);
  }

  transition() {
    const s = this.scene;
    this.hold();
    const next = Survival.plan(this.wave + 1, this.run.seed);
    const wantChoice = this.pendingChoice || this.plan.upgradeAfter;
    const go = () => {
      if (!s.sys.isActive()) return;
      if (next.kind === 'boss') return this.toBoss();
      this.spawnWave(this.wave + 1);
      s.panTo(760, 700);
      s.time.delayedCall(1700, () => this.release());
    };
    s.time.delayedCall(1500, () => {
      if (!s.sys.isActive()) return;
      if (wantChoice) this.choose(go);
      else go();
    });
  }

  choose(then) {
    const s = this.scene;
    this.pendingChoice = false;
    const options = Survival.offer(this.wave - (this.cleared ? 0 : 1), this.run.seed, this.run);
    if (!options.length) return then();
    this.choice = showUpgradeChoice(s, options, (id) => {
      this.choice = null;
      this.pick(id);
      then();
    });
    return null;
  }

  /** Aplica una mejora a la carrera y a esta partida */
  pick(id) {
    const s = this.scene;
    const before = this.lv[id] || 0;
    Survival.applyPick(this.run, id);
    this.lv = Survival.levels(this.run);
    if (this.lv[id] === before) return false;
    for (const b of s.waitingBirds || []) this.buffBird(b);
    if (s.slingshot && s.slingshot.bird) this.buffBird(s.slingshot.bird);
    if (id === 'resist') this.giveBirds(1);
    this.applyPrecision();
    this.hud();
    s.api.toast(`${UP[id].name}: nivel ${this.lv[id]}`, { color: COLORS.ok, duration: 1200, y: 240 });
    return true;
  }

  giveBirds(n) {
    const s = this.scene;
    const room = Math.max(0, Survival.maxQueue(this.run) - s.waitingBirds.length);
    const k = Math.min(n, room);
    const ids = [];
    for (let i = 0; i < k; i++) ids.push(flockAt(this.run.flock = (this.run.flock || 0) + 1));
    if (ids.length) s.addBirds(ids);
    return ids.length;
  }

  /** Limpia el coliseo: bloques que queden (y los cuerpos-sensor de los rotos) fuera, sin fugas */
  clearArena() {
    const s = this.scene;
    for (const b of s.blocks) {
      if (b.dead) continue;
      if (s.destruction) s.destruction.burst('dust', b.x, b.y, 3, b.mat && b.mat.dustTint);
      b.destroy();
    }
    s.blocks = [];
    s.movers = [];
    for (const b of this.broken) {
      if (b.sprite && b.sprite.scene) b.sprite.destroy();
      if (b.glow && b.glow.scene) b.glow.destroy();
    }
    this.broken = [];
    try {
      const world = s.matter.world;
      for (const body of world.localWorld.bodies.slice()) {
        const e = body.mbEntity;
        if (e && e.kind === 'block' && e.dead) world.remove(body);
      }
    } catch (e) {
      /* mundo cerrado */
    }
  }

  spawnWave(wave) {
    const s = this.scene;
    this.wave = wave;
    this.run.wave = wave;
    this.plan = Survival.plan(wave, this.run.seed);
    this.cleared = false;
    this.zeroSince = 0;
    const level = Survival.buildWave(wave, this.run.seed, { avoid: this.lastArch });
    this.lastArch = level.archetype;
    this.objs = this.objs.filter((o) => o && o.scene);
    this.clearArena();
    for (const def of level.blocks) {
      const b = BlockFactory.create(s, def);
      s.blocks.push(b);
      if (b.mover) s.movers.push(b);
      const sx = b.sprite.scaleX;
      const sy = b.sprite.scaleY;
      b.sprite.setScale(sx * 0.2, sy * 0.2);
      s.tweens.add({ targets: b.sprite, scaleX: sx, scaleY: sy, duration: 260, ease: 'Back.easeOut' });
    }
    for (const def of level.enemies) {
      const e = s.createEnemy({ ...def });
      s.enemies.push(e);
      if (e.anims && e.anims.appear) e.anims.appear(e, { from: 'pop' });
    }
    if (s.destruction) s.destruction.wakeAll();
    // la mezcla de multiplicaciones sube con las oleadas
    if (s.qgen) {
      try {
        s.qgen.hiddenShare = Math.max(0, Math.min(0.6, this.plan.hidden));
        if (typeof s.qgen.resolveTables === 'function') s.qgen.tables = s.qgen.resolveTables(this.plan.tables.slice());
      } catch (e) {
        /* generador sin esos campos */
      }
    }
    const given = this.giveBirds(Survival.grantFor({ birds: Array(level.survival.grant).fill(0) }, this.run, false, (s.waitingBirds || []).length));
    this.snapshot();
    this.hud();
    AudioManager.play('sv_wave');
    const b = s.api.banner(this.plan.label.toUpperCase(), { ms: 1700, y: 250, size: 62, stroke: '#7A1F1F' });
    this.objs.push(b.text);
    if (given) s.api.toast(`+${given} ${given === 1 ? 'pájaro' : 'pájaros'} de refuerzo`, { color: COLORS.blue, duration: 1200, y: 330 });
    if (this.plan.kind === 'miniboss') s.api.hint('¡Minijefe! Su escudo morado cae si encadenas 2 aciertos seguidos.', { duration: 4200 });
  }

  /** Guarda la carrera tal como está al empezar esta oleada (para «Continuar») */
  snapshot() {
    const s = this.scene;
    const birds = [...(s.birdQueue || [])];
    if (s.slingshot && s.slingshot.bird) birds.unshift(s.slingshot.bird.id || 'red');
    this.run.birds = birds;
    this.run.grantedWave = this.wave;
    Survival.saveCurrent(this.run);
  }

  toBoss() {
    const s = this.scene;
    this.run.wave = this.wave + 1;
    this.run.birds = [...(s.birdQueue || [])];
    Survival.saveCurrent(this.run);
    AudioManager.play('sv_boss');
    const b = s.api.banner('¡LLEGA EL JEFE FINAL!', { ms: 1500, y: 280, size: 70, color: '#FFAB91', stroke: '#4A148C' });
    this.objs.push(b.text);
    s.time.delayedCall(1500, () => {
      if (s.sys.isActive()) Transitions.go(s, 'Game', { mode: 'survival', run: JSON.parse(JSON.stringify(this.run)) });
    });
  }

  qa() {
    const s = this.scene;
    return { wave: this.wave, kind: this.plan.kind, label: this.plan.label, busy: this.busy, cleared: this.cleared, choice: this.choice ? this.choice.options.map((o) => o.id) : null, levels: { ...this.lv }, upgrades: (this.run.upgrades || []).slice(), aimDotLimit: s.aimDotLimit, birds: s.waitingBirds.length + (s.slingshot.bird ? 1 : 0), birdMult: (s.waitingBirds[0] || s.slingshot.bird || {}).baseDamageMult || null, blocks: s.blocks.length, bodies: s.matter.world.localWorld.bodies.length, coins: this.run.coins, kills: this.run.kills, mark: !!(this.mark && this.mark.visible), bossMatch: this.bossMatch };
  }

  destroy() {
    if (this.choice) this.choice.destroy();
    this.choice = null;
    for (const o of [...this.objs, ...(this.hudObjs || [])]) if (o && o.scene) o.destroy();
    this.objs = [];
    this.hudObjs = [];
    this.mark = null;
    if (this.scene) this.scene.aimDotLimit = 1;
  }
}

Modes.register('survival', {
  label: 'Supervivencia',
  buildLevel(data) {
    const run = data.run || {};
    const first = !Array.isArray(run.birds);
    const level = Survival.buildWave(run.wave || 1, run.seed || 1);
    if (level.survival.kind !== 'boss' && !first && run.grantedWave === run.wave && run.birds.length) {
      level.birds = run.birds.slice(0, Survival.maxQueue(run)); // «Continuar»: los pájaros de esta oleada ya se repartieron
    } else if (level.survival.kind !== 'boss') {
      const cap = Survival.maxQueue(run);
      const n = Math.min(cap, Survival.grantFor(level, run, first, first ? null : run.birds.length) + (first ? 0 : run.birds.length));
      const carried = first ? [] : run.birds.slice(0, cap);
      const birds = carried.slice();
      for (let i = 0; birds.length < n; i++) birds.push(flockAt((run.flock || 0) + i));
      level.birds = birds;
    }
    return level;
  },
  worldId: (data, level) => level.world || 10,
  onStart(scene) {
    // copia propia: «Reiniciar» repite la partida desde el estado con el que empezó
    scene.run = { ...Survival.newRun(), ...JSON.parse(JSON.stringify(scene.run || {})) };
    if (!Array.isArray(scene.run.birds)) scene.run.birds = scene.level.birds.slice();
    scene.run.flock = (scene.run.flock || 0) + scene.level.birds.length;
    scene.run.birds = scene.level.birds.slice();
    scene.run.grantedWave = scene.run.wave;
    Survival.saveCurrent(scene.run);
    scene.survivalSystem = scene.systems.add(new SurvivalSystem(scene, scene.run), { name: 'SurvivalSystem', priority: 40 });
  },
  // solo se «gana» la partida del jefe final: su oleada cuenta y se vuelve al coliseo pasando por la elección de mejora
  onWin(result, scene) {
    const run = scene && scene.run ? scene.run : { ...Survival.newRun(), ...(result.run || {}) };
    const sum = Survival.completeWave(run, { kills: result.kills || 0, levelCoins: result.coins || 0, pay: false, timeMs: result.timeMs || 0 });
    result.coins = sum.coins; // GameScene paga result.coins
    for (const t of sum.chests) result.rewards.push({ type: 'chest', tier: t, name: Chests.TIER_INFO[t].name, texture: `${Chests.TIER_INFO[t].texture}_closed` });
    result.isNewBest = sum.isRecord;
    const next = JSON.parse(JSON.stringify(run));
    next.wave = run.wave + 1;
    Survival.saveCurrent(next);
    result.extra.survival = { ...sum, kills: next.kills };
    result.nextRun = next;
    return { scene: 'Survival', data: { view: 'boss', summary: sum, run: next } };
  },
  onLose(info, scene) {
    const sys = scene && scene.survivalSystem;
    const run = scene && scene.run ? scene.run : { ...Survival.newRun(), ...(info.run || {}) };
    // enemigos y monedas de la oleada que no se terminó también cuentan
    const kills = sys && !sys.bossMatch ? sys.waveKills : info.kills || 0;
    const lc = scene ? Math.max(0, (scene.levelCoins || 0) - ((sys && sys.coinsBase) || 0)) : 0;
    run.kills = (run.kills || 0) + kills;
    run.coins = (run.coins || 0) + lc;
    run.timeMs = (run.timeMs || 0) + Math.round((scene ? scene.gameTime || 0 : info.timeMs || 0) - ((sys && sys.waveStart) || 0));
    SaveManager.update((s) => {
      const r = sv(s);
      r.kills = (r.kills || 0) + kills;
      r.coins = (r.coins || 0) + lc;
      s.player.coins += lc;
    });
    if (lc) EventBus.emit('coins:changed', { coins: SaveManager.get().player.coins, delta: lc });
    const sum = Survival.endRun(run, 'lose');
    info.extra = { ...(info.extra || {}), survival: { wave: run.wave, reached: sum.wave, bestWave: sv().bestWave || 0 } };
    return { scene: 'Survival', data: { view: 'end', summary: { ...sum, enemiesLeft: info.enemiesLeft } } };
  },
  nav(data, outcome, result) {
    const exit = { scene: 'Survival', data: {}, label: 'Supervivencia' };
    if (outcome === 'win') return { exit, retry: null, next: { scene: 'Game', data: { mode: 'survival', run: (result && result.nextRun) || data.run }, label: 'Siguiente oleada' } };
    if (outcome === 'lose') return { exit, retry: { scene: 'Game', data: { mode: 'survival', run: Survival.newRun() }, label: 'Otra vez' }, next: null };
    return { exit };
  },
});

// ganchos de QA (docs/V4_SPEC.md §11)
EventBus.on('qa:ready', (MB) => {
  const sys = () => {
    const g = MB.scene && MB.scene('Game');
    return g && g.sys.isActive() && g.survivalSystem ? g.survivalSystem : null;
  };
  Object.assign(MB, {
    survivalPlan: (wave = 1, seed = 12345) => Survival.plan(wave, seed),
    /** Estado de la partida de supervivencia en curso (oleada, mejoras, elección abierta…) */
    survivalState: () => (sys() ? sys().qa() : null),
    /** Elige una carta de la elección abierta (índice o id). En la pantalla de jefe también vale. */
    survivalPick(i = 0) {
      const scenes = ['Game', 'Survival'].map((k) => MB.scene(k)).filter((s) => s && s.sys.isActive() && s.upgradeChoice);
      return scenes.length ? scenes[0].upgradeChoice.pick(i) : false;
    },
    /** Da una mejora directamente a la partida en curso: survivalGive('power') */
    survivalGive: (id) => (sys() ? sys().pick(id) : false),
  });
});

export default Survival;
export { Survival, SurvivalSystem };
