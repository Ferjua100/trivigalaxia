// Misiones diarias: 3 al día (una de cada grupo de data/missions.js), elegidas con una semilla
// basada en la fecha. Guardado: save.missions = {date:'YYYY-MM-DD', list:[{id, group, type, target,
// table?, title, progress, done, claimed, reward:{coins, chest}}], weekly}.
// Al reclamar una misión completada: monedas + cofre (de madera o dorado).
//
// EXPANSIÓN 2.0:
//  - Misiones SEMANALES: save.missions.weekly = {week:'YYYY-MM-DD' (lunes), list:[… igual que las diarias,
//    reward:{coins, gems, chest:'gold'}]}. 3 por semana, más grandes. API: ensureWeek(), getWeekly(),
//    claimWeekly(i), msUntilWeekReset(), weeklyClaimableCount().
//  - track(type, n, meta) actualiza diarias Y semanales. Tipos nuevos: perfect, birdTypes, boss, discover,
//    cosmetic, challenge, secret (ver data/missions.js).
//  - Este módulo escucha por su cuenta (EventBus) lo que progression/index.js no cuenta: niveles sin fallos
//    (answer + level:complete), boss:defeated, collection:discovered y secret:found. ChallengeSystem (en
//    todas las partidas) llama a levelStart(), trackBird(id) y track('cosmetic'|'challenge').
//  - levelStart() guarda una foto del progreso semanal: weeklyReport() da el antes/después para Victoria.

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { MISSION_GROUPS, GROUP_REWARDS, MISSION_TABLES, WEEKLY_GROUPS, WEEKLY_REWARDS } from '../data/missions.js';
import { ENEMIES } from '../data/enemies.js';
import { SECRETS } from '../data/secrets.js';
import Progression, { ensureSchema, bumpCounter, persistSoon } from './Progression.js';
import { Overlay } from '../scenes/OverlayScene.js';
import Exploration from './Exploration.js'; // 3.0: objetos ocultos y niveles secretos

/** Fecha local 'YYYY-MM-DD' */
export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Semana local: fecha del lunes 'YYYY-MM-DD' */
export function weekKey(d = new Date()) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return todayKey(m);
}

/** Generador pseudoaleatorio determinista (mulberry32) a partir de un texto */
export function seededRandom(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Datos del jugador para decidir qué plantillas pueden salir (req) */
export function missionInfo(save = SaveManager.get()) {
  const birds = ((save.birds && save.birds.unlocked) || ['red']).length;
  const cos = save.cosmetics || {};
  const cosmetics = ((cos.owned && cos.owned.length) || 0) + ((save.skins && save.skins.owned && save.skins.owned.length) || 0);
  const seen = (save.collection && save.collection.enemiesSeen) || {};
  const undiscovered = Object.keys(ENEMIES).filter((t) => t !== 'boss' && !seen[t]).length;
  const found = (save.collection && save.collection.secrets) || {};
  const secretsLeft = SECRETS.filter((s) => !found[s.id]).length;
  const levelsDone = Object.values((save.progress && save.progress.levels) || {}).filter((l) => l && l.done).length;
  // 3.0
  let pickupsLeft = 0;
  let secretLevels = 0;
  try {
    pickupsLeft = Exploration.catalog().objects.filter((o) => !o.got).length;
    secretLevels = Object.keys((save.secretLevels && save.secretLevels.discovered) || {}).length;
  } catch (e) {
    /* sin catálogo (pruebas en Node) */
  }
  // 4.0: las misiones del endgame solo salen con la segunda campaña abierta (y las de ascendido / guaridas, con algo abierto)
  const eg = save.endgame || {};
  const endgame = !!(eg.unlocked || eg.unlockAll);
  const ascended = endgame && (!!eg.unlockAll || Object.values(eg.ascended || {}).some((a) => a && a.unlocked));
  const lairs = endgame && (!!eg.unlockAll || !!((save.progress && save.progress.levels) || {})['9-14']?.done);
  return { birds, cosmetics, undiscovered, secretsLeft, levelsDone, pickupsLeft, secretLevels, endgame, ascended, lairs };
}

function pick(groups, rewards, seed, prefix, info) {
  const rnd = seededRandom(seed);
  return Object.keys(groups).map((group) => {
    const all = groups[group];
    const pool = all.filter((t) => !t.req || t.req(info));
    const tpl = (pool.length ? pool : all)[Math.floor(rnd() * (pool.length || all.length))];
    const m = { id: `${prefix}_${tpl.id}`, group, type: tpl.type, target: tpl.target, title: tpl.title, progress: 0, done: false, claimed: false, reward: { ...rewards[group] } };
    if (tpl.type === 'table') {
      m.table = MISSION_TABLES[Math.floor(rnd() * MISSION_TABLES.length)];
      m.title = tpl.title.replace('{n}', m.table);
    }
    if (tpl.type === 'birdTypes') m.seen = [];
    return m;
  });
}

/** Las 3 misiones de una fecha (siempre las mismas para el mismo día y el mismo jugador) */
export function generateMissions(date, info = missionInfo()) {
  return pick(MISSION_GROUPS, GROUP_REWARDS, `mb-${date}`, date, info);
}

/** Las 3 misiones semanales de una semana */
export function generateWeekly(week, info = missionInfo()) {
  return pick(WEEKLY_GROUPS, WEEKLY_REWARDS, `mbw-${week}`, `w${week}`, info);
}

/** Aplica progreso a una lista de misiones. Devuelve las que se acaban de completar. */
function applyTrack(list, type, amount, meta) {
  const fresh = [];
  let changed = false;
  for (const m of list) {
    if (m.type !== type || m.done) continue;
    if (type === 'table' && !(meta.tables || [meta.table]).includes(m.table)) continue;
    const before = m.progress;
    if (type === 'birdTypes') {
      if (!Array.isArray(m.seen)) m.seen = [];
      if (meta.birdId && !m.seen.includes(meta.birdId)) m.seen.push(meta.birdId);
      m.progress = m.seen.length;
    } else m.progress = type === 'streak' ? Math.max(m.progress, amount) : m.progress + amount;
    m.progress = Math.min(m.target, m.progress);
    if (m.progress !== before) changed = true;
    if (m.progress >= m.target) {
      m.done = true;
      fresh.push(m);
    }
  }
  return { changed, fresh };
}

const DailyMissions = {
  /** Se puede sustituir en pruebas para simular otro día */
  today: () => todayKey(),
  /** Se puede sustituir en pruebas para simular otra semana */
  thisWeek: () => weekKey(),

  /** Renueva las misiones si ha cambiado el día. Devuelve la lista. */
  ensureToday() {
    const s = ensureSchema();
    const d = this.today();
    if (!s.missions || s.missions.date !== d || !Array.isArray(s.missions.list) || s.missions.list.length !== 3) {
      // se conservan las semanales (y cualquier otro campo)
      s.missions = { ...(s.missions || {}), date: d, list: generateMissions(d) };
      SaveManager.save();
    }
    return s.missions.list;
  },

  /** Renueva las semanales si ha cambiado la semana. Devuelve la lista. */
  ensureWeek() {
    const s = ensureSchema();
    if (!s.missions || typeof s.missions !== 'object') this.ensureToday();
    const w = this.thisWeek();
    const wk = s.missions.weekly;
    if (!wk || wk.week !== w || !Array.isArray(wk.list) || wk.list.length !== 3) {
      s.missions.weekly = { week: w, list: generateWeekly(w) };
      SaveManager.save();
    }
    return s.missions.weekly.list;
  },

  getList() {
    return this.ensureToday().map((m) => ({ ...m }));
  },

  getWeekly() {
    return this.ensureWeek().map((m) => ({ ...m }));
  },

  /** Milisegundos hasta las nuevas misiones (medianoche local) */
  msUntilReset() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return next - now;
  },

  /** Milisegundos hasta las nuevas misiones semanales (lunes a medianoche) */
  msUntilWeekReset() {
    const now = new Date();
    const days = 7 - ((now.getDay() + 6) % 7);
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    return next - now;
  },

  /**
   * Suma progreso a las misiones (diarias y semanales) de un tipo.
   * @param {string} type
   * @param {number} amount cantidad a sumar (para 'streak' es el valor actual: se guarda el máximo)
   * @param {object} [meta] {tables:[a,b]} para 'table' (cuenta si cualquiera de los factores es la tabla);
   *                        {birdId} para 'birdTypes'
   */
  track(type, amount = 1, meta = {}) {
    const d = applyTrack(this.ensureToday(), type, amount, meta);
    const w = applyTrack(this.ensureWeek(), type, amount, meta);
    for (const m of d.fresh) {
      EventBus.emit('mission:completed', { id: m.id });
      if (!Progression.quiet) Overlay.notify({ kind: 'mission', title: '¡Misión completada!', text: m.title, icon: 'icon_medal' });
    }
    for (const m of w.fresh) {
      EventBus.emit('mission:completed', { id: m.id, weekly: true });
      if (!Progression.quiet) Overlay.notify({ kind: 'mission', title: '¡Misión semanal completada!', text: m.title, icon: 'icon_trophy' });
    }
    const changed = d.changed || w.changed;
    if (changed) persistSoon();
    return changed;
  },

  /** Pájaro lanzado (para "usa N pájaros diferentes") */
  trackBird(birdId) {
    if (!birdId) return false;
    return this.track('birdTypes', 1, { birdId });
  },

  /** Lo llama ChallengeSystem al empezar cada partida: reinicia "nivel sin fallos" y la foto semanal */
  levelStart() {
    this.levelWrong = 0;
    this.weeklyStart = {};
    for (const m of this.ensureWeek()) this.weeklyStart[m.id] = m.progress;
  },

  /** Progreso semanal de la partida (antes/después) para la escena Victoria */
  weeklyReport() {
    const start = this.weeklyStart || {};
    return this.getWeekly().map((m) => {
      const before = start[m.id] ?? m.progress;
      return { id: m.id, title: m.title, target: m.target, before, after: m.progress, done: m.done, claimed: m.claimed, justDone: m.done && before < m.target, weekly: true };
    });
  },

  /** Reclama la misión diaria `index` (0-2). Devuelve {coins, chest} o null. */
  claim(index) {
    const list = this.ensureToday();
    const m = list[index];
    if (!m || !m.done || m.claimed) return null;
    m.claimed = true;
    bumpCounter('missionsDone');
    SaveManager.save();
    Progression.addCoins(m.reward.coins, 'mission');
    const chest = Progression.chestsApi ? Progression.chestsApi.add(m.reward.chest, 'mission') : null;
    EventBus.emit('mission:claimed', { id: m.id });
    return { coins: m.reward.coins, chest };
  },

  /** Reclama la misión semanal `index` (0-2). Devuelve {coins, gems, chest} o null. */
  claimWeekly(index) {
    const list = this.ensureWeek();
    const m = list[index];
    if (!m || !m.done || m.claimed) return null;
    m.claimed = true;
    bumpCounter('weeklyDone');
    SaveManager.save();
    Progression.addCoins(m.reward.coins, 'weeklyMission');
    if (m.reward.gems) Progression.addGems(m.reward.gems, 'weeklyMission');
    const chest = Progression.chestsApi ? Progression.chestsApi.add(m.reward.chest || 'gold', 'weeklyMission') : null;
    EventBus.emit('mission:claimed', { id: m.id, weekly: true });
    EventBus.emit('weeklyMission:claimed', { id: m.id });
    return { coins: m.reward.coins, gems: m.reward.gems || 0, chest };
  },

  dailyClaimableCount() {
    return this.ensureToday().filter((m) => m.done && !m.claimed).length;
  },

  weeklyClaimableCount() {
    return this.ensureWeek().filter((m) => m.done && !m.claimed).length;
  },

  /** Diarias + semanales por cobrar (globo rojo del Menú) */
  claimableCount() {
    return this.dailyClaimableCount() + this.weeklyClaimableCount();
  },
};

// ---------------------------------------------------------------------------
// Oyentes propios (una sola vez aunque el módulo se evalúe de nuevo en caliente)
// ---------------------------------------------------------------------------
const HOOK_FLAG = '__mbMissions2Hooked';
if (!EventBus[HOOK_FLAG]) {
  EventBus[HOOK_FLAG] = true;
  DailyMissions.levelWrong = 0;
  EventBus.on('answer', (ev = {}) => {
    if (ev.correct === false) DailyMissions.levelWrong = (DailyMissions.levelWrong || 0) + 1;
  });
  EventBus.on('level:complete', () => {
    if (!DailyMissions.levelWrong) DailyMissions.track('perfect', 1);
    DailyMissions.levelWrong = 0;
  });
  EventBus.on('level:fail', () => (DailyMissions.levelWrong = 0));
  EventBus.on('boss:defeated', () => DailyMissions.track('boss', 1));
  EventBus.on('collection:discovered', (ev = {}) => {
    const n = ((ev && ev.types) || []).filter((t) => ENEMIES[t] && t !== 'boss').length;
    if (n) DailyMissions.track('discover', n);
  });
  EventBus.on('secret:found', () => DailyMissions.track('secret', 1));
  // VERSIÓN 3.0
  EventBus.on('pickup:collected', () => DailyMissions.track('pickup', 1));
  EventBus.on('secretLevel:completed', () => DailyMissions.track('secretLevel', 1));
  EventBus.on('event:started', () => DailyMissions.track('event', 1));
  EventBus.on('structure:destroyed', (ev = {}) => ev.isNew && DailyMissions.track('structure', 1));
  // VERSIÓN 4.0 (endgame)
  EventBus.on('answer', (ev = {}) => ev.correct && ev.hidden && DailyMissions.track('hidden', 1));
  EventBus.on('enemy:killed', (ev = {}) => !ev.bossType && ((ev.variant && ev.variant !== 'normal') || String(ev.type || '').startsWith('elite_')) && DailyMissions.track('elite', 1));
  EventBus.on('tower:floor', () => DailyMissions.track('towerFloor', 1));
  EventBus.on('survival:wave', () => DailyMissions.track('survivalWave', 1));
  EventBus.on('endgame:ascendedLevel', () => DailyMissions.track('ascended', 1));
  EventBus.on('endgame:lairWin', () => DailyMissions.track('lair', 1));
}

export default DailyMissions;
export { DailyMissions };
