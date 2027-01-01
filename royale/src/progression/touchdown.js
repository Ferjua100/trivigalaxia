// Touchdown Royale (3.0) — progresión SEPARADA. LÓGICA PURA y determinista (sin DOM, sin ctx, sin Date.now):
// estado guardado save.touchdown (TD_SCHEMA), migración idempotente, estadios por récord de trofeos, trofeos de
// Touchdown (con protección para niños y suelo de estadio), estadísticas por partido, cofre cada N victorias,
// camino de trofeos, nivel de la IA y ayudas derivadas (porcentaje de victorias…).
// La usa src/progression/touchdownSystem.js (ctx.touchdown). Nunca lee ni escribe los campos del modo clásico
// (trofeos clásicos, save.stats, save.missions, save.competitive).
//
// `td` en todas las funciones = content.touchdown ya construido por buildTouchdownContent (touchdownContent.js).
// También se acepta el content completo (se usa content.touchdown) o el JSON crudo de touchdown.json.

import { normalizePrizeRound } from './touchdownMath.js';

export const TD_SCHEMA = 1;
export const TD_HISTORY_MAX = 20;
export const TD_DEFAULT_STADIUM = 'td_estadio_real';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const nonNegInt = (v) => Math.max(0, Math.round(num(v)));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const uniqStrings = (arr) => (Array.isArray(arr) ? [...new Set(arr.filter((x) => typeof x === 'string' && x))] : []);
const round1 = (v) => Math.round(num(v) * 10) / 10;

const TROPHY_DEFAULTS = { win: 30, shutoutBonus: 5, loss: 15, protectionBelow: 300, draw: 0, max: 0 };
const AI_DEFAULTS = { skillBase: 0.1, skillPer2000: 0.85, skillMax: 0.95, skillMin: 0.1, streakNudge: 0.05, streakMin: 3,
  levelOffset: { easy: -1, normal: 0, hard: 0 },
  difficulties: [{ id: 'easy', name: 'Fácil', maxSkill: 0.35 }, { id: 'normal', name: 'Normal', maxSkill: 0.75 }, { id: 'hard', name: 'Difícil', maxSkill: 1 }] };
const STAT_KEYS = ['battles', 'wins', 'losses', 'draws', 'winStreak', 'bestWinStreak', 'lossStreak', 'touchdownsScored', 'touchdownsConceded',
  'mostTouchdownsInMatch', 'shutoutWins', 'overtimeWins', 'comebackWins', 'abandons'];
/** Rendición antes de estos segundos: sin recompensa de oro/XP (misma regla que el clásico, MIN_SURRENDER_REWARD_SEC). */
export const TD_MIN_SURRENDER_REWARD_SEC = 30;

/** Acepta content completo, content.touchdown construido o touchdown.json crudo. */
function tdOf(c) {
  if (!isObj(c)) return null;
  if (isObj(c.touchdown) && (c.touchdown.stadiums || c.touchdown.trophyRoad)) return c.touchdown;
  return c;
}
function stadiumsOf(c) {
  const td = tdOf(c);
  return [...(td?.stadiums || [])].filter(isObj).sort((a, b) => num(a.trophies) - num(b.trophies) || num(a.order) - num(b.order));
}
function roadOf(c) {
  const td = tdOf(c);
  return [...(td?.road || td?.trophyRoad || [])].filter(isObj)
    .map((st) => ({ ...st, id: st.id || `r${num(st.trophies)}` }))
    .sort((a, b) => num(a.trophies) - num(b.trophies));
}
export function trophyRules(c) { return { ...TROPHY_DEFAULTS, ...(tdOf(c)?.trophies || {}) }; }
export function aiRules(c) { return { ...AI_DEFAULTS, ...(tdOf(c)?.ai || {}) }; }
function firstStadiumId(c) { return stadiumsOf(c)[0]?.id || TD_DEFAULT_STADIUM; }

// ------------------------------------------------------------------ Estado guardado (save.touchdown)

export function emptyTouchdownStats() {
  const s = Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  s.fastestTouchdownSec = 0; // 0 = todavía ninguno
  s.cardTouchdowns = {};
  return s;
}

/** Estado inicial de save.touchdown. `content` opcional (para el id del primer estadio). */
export function defaultTouchdownState(content = null) {
  const first = firstStadiumId(content);
  return {
    version: TD_SCHEMA, introSeen: false,
    trophies: 0, bestTrophies: 0, floor: 0,
    stadiumsUnlocked: [first], stadiumSelected: null, celebratedStadiums: [first],
    roadClaimed: [],
    stats: emptyTouchdownStats(),
    chestWins: 0,
    missions: { daily: { key: null, list: [] }, weekly: { key: null, list: [] } },
    coachBoard: { day: 0, done: false },
    history: [],
    pendingMatch: null,
    lastMatch: null,
    // Multiplicaciones de Touchdown: aciertos en calentamientos, rondas de premio y retos de cofres Touchdown (contador de la
    // presentación) y la Ronda de premio del último partido (una sola vez: el oro extra nunca se da dos veces).
    mathCorrect: 0,
    prizeRound: null,
    // Espejos para los logros por stat path (touchdown.wins, touchdown.touchdownsScored…).
    wins: 0, touchdownsScored: 0, bestWinStreak: 0,
  };
}

function syncMirrors(st) {
  st.wins = st.stats.wins;
  st.touchdownsScored = st.stats.touchdownsScored;
  st.bestWinStreak = st.stats.bestWinStreak;
  return st;
}

function normalizeStats(src) {
  const out = { ...emptyTouchdownStats(), ...(isObj(src) ? src : {}) };
  for (const k of STAT_KEYS) out[k] = nonNegInt(out[k]);
  out.bestWinStreak = Math.max(out.bestWinStreak, out.winStreak);
  out.fastestTouchdownSec = Math.max(0, round1(out.fastestTouchdownSec));
  const ct = {};
  if (isObj(src?.cardTouchdowns)) for (const [k, v] of Object.entries(src.cardTouchdowns)) { const n = nonNegInt(v); if (k && n > 0) ct[k] = n; }
  out.cardTouchdowns = ct;
  return out;
}

function normalizeMissionSlot(v) {
  const o = isObj(v) ? { ...v } : {};
  o.key = o.key ?? null;
  o.list = Array.isArray(o.list) ? o.list.filter(isObj) : [];
  return o;
}

/**
 * Completa y sanea un estado (partidas antiguas, a medias o corruptas). No borra nada (las claves desconocidas se
 * conservan), limita números, quita duplicados y reconstruye los espejos. Con `content`, además asegura que todos los
 * estadios alcanzados por el récord están desbloqueados y recalcula el suelo. Devuelve un objeto NUEVO.
 */
export function normalizeTouchdownState(s, content = null) {
  const d = defaultTouchdownState(content);
  const src = isObj(s) ? JSON.parse(JSON.stringify(s)) : {};
  const out = { ...d, ...src };
  out.version = TD_SCHEMA;
  out.introSeen = !!out.introSeen;
  out.trophies = nonNegInt(out.trophies);
  out.bestTrophies = Math.max(nonNegInt(out.bestTrophies), out.trophies);
  out.floor = nonNegInt(out.floor);
  out.chestWins = nonNegInt(out.chestWins);
  out.stats = normalizeStats(src.stats);
  out.stadiumsUnlocked = uniqStrings([...d.stadiumsUnlocked, ...uniqStrings(src.stadiumsUnlocked)]);
  out.celebratedStadiums = uniqStrings([...d.celebratedStadiums, ...uniqStrings(src.celebratedStadiums)]);
  out.roadClaimed = uniqStrings(src.roadClaimed);
  out.stadiumSelected = typeof out.stadiumSelected === 'string' && out.stadiumSelected ? out.stadiumSelected : null;
  const ms = isObj(src.missions) ? src.missions : {};
  out.missions = { ...ms, daily: normalizeMissionSlot(ms.daily), weekly: normalizeMissionSlot(ms.weekly) };
  out.coachBoard = isObj(src.coachBoard) ? { ...src.coachBoard, day: num(src.coachBoard.day), done: !!src.coachBoard.done } : { ...d.coachBoard };
  out.history = Array.isArray(src.history) ? src.history.filter(isObj).slice(0, TD_HISTORY_MAX) : [];
  out.pendingMatch = isObj(src.pendingMatch) ? src.pendingMatch : null;
  out.lastMatch = isObj(src.lastMatch) ? src.lastMatch : null;
  out.mathCorrect = nonNegInt(src.mathCorrect);
  out.prizeRound = normalizePrizeRound(src.prizeRound);
  const list = stadiumsOf(content);
  if (list.length) {
    for (const st of list) if (out.bestTrophies >= num(st.trophies) && !out.stadiumsUnlocked.includes(st.id)) out.stadiumsUnlocked.push(st.id);
    out.floor = floorFor(out, content);
    if (out.trophies < out.floor) out.trophies = out.floor;
    if (out.stadiumSelected && !out.stadiumsUnlocked.includes(out.stadiumSelected)) out.stadiumSelected = null;
  }
  return syncMirrors(out);
}

/**
 * Migración del guardado (la llama migrations.js al subir de esquema). Idempotente: crea save.touchdown si falta o lo
 * normaliza si existe. Nunca borra ni toca los campos del clásico. → save.touchdown
 */
export function migrateTouchdown(save, content = null) {
  if (!isObj(save)) return defaultTouchdownState(content);
  const st = normalizeTouchdownState(save.touchdown, content);
  save.touchdown = st;
  return st;
}

// ------------------------------------------------------------------ Estadios

/** Estadio que corresponde a unos trofeos (el más alto alcanzado). */
export function stadiumFor(trophies, content) {
  const list = stadiumsOf(content);
  let cur = list[0] || null;
  for (const s of list) if (num(trophies) >= num(s.trophies)) cur = s;
  return cur;
}

/** Estadios desbloqueados (por récord: nunca se pierden) en orden. */
export function unlockedStadiums(state, content) {
  const best = num(state?.bestTrophies);
  const saved = new Set(state?.stadiumsUnlocked || []);
  return stadiumsOf(content).filter((s) => best >= num(s.trophies) || saved.has(s.id));
}

/** Estadio activo: el elegido si está desbloqueado; si no, el más alto desbloqueado. */
export function currentStadium(state, content) {
  const un = unlockedStadiums(state, content);
  return un.find((s) => s.id === state?.stadiumSelected) || un[un.length - 1] || stadiumsOf(content)[0] || null;
}

/** Siguiente estadio por desbloquear (o null) y lo que falta. */
export function nextStadium(state, content) {
  const best = num(state?.bestTrophies);
  const next = stadiumsOf(content).find((s) => num(s.trophies) > best) || null;
  return next ? { stadium: next, trophies: num(next.trophies), missing: num(next.trophies) - best } : null;
}

/** Suelo de trofeos: umbral del estadio más alto desbloqueado (nunca por debajo de 0). */
export function floorFor(state, content) {
  const un = unlockedStadiums(state, content);
  return Math.max(0, ...un.map((s) => num(s.trophies)));
}

// ------------------------------------------------------------------ Trofeos

/**
 * Cambio de trofeos de un resultado (sin aplicar el suelo). Victoria +win (+shutoutBonus si el rival no anotó);
 * derrota -loss (0 mientras trofeos < protectionBelow); empate draw (0).
 */
export function trophyDelta(result, { trophies = 0, shutout = false } = {}, content = null) {
  const r = trophyRules(content);
  if (result === 'win') return num(r.win) + (shutout ? num(r.shutoutBonus) : 0);
  if (result === 'lose' || result === 'loss') return num(trophies) < num(r.protectionBelow) ? 0 : -Math.abs(num(r.loss));
  return num(r.draw);
}

/** Aplica un cambio de trofeos respetando suelo y tope. → { trophies, delta, floorApplied, protected } */
export function applyTrophies(state, rawDelta, content = null) {
  const r = trophyRules(content);
  const before = nonNegInt(state?.trophies);
  const floor = Math.max(0, num(state?.floor), stadiumsOf(content).length ? floorFor(state, content) : 0);
  let after = before + Math.round(num(rawDelta));
  let floorApplied = false;
  if (after < floor) { after = floor; floorApplied = rawDelta < 0; }
  if (after < 0) after = 0;
  const max = num(r.max);
  if (max > 0 && after > max) after = Math.max(before, max); // tope del camino (nunca quita lo que ya se tenía)
  return { trophies: after, delta: after - before, floorApplied };
}

// ------------------------------------------------------------------ Partido

/** Línea de tiempo de anotaciones (ambos lados) desde el resumen, ordenada por tiempo. side 0 = jugador. */
function timelineOf(summary, side = 0) {
  const mine = Array.isArray(summary?.touchdowns) ? summary.touchdowns : [];
  let all = Array.isArray(summary?.allTouchdowns) ? summary.allTouchdowns
    : Array.isArray(summary?.timeline) ? summary.timeline : null;
  if (!all) {
    const theirs = Array.isArray(summary?.enemyTouchdowns) ? summary.enemyTouchdowns : [];
    all = [...mine.map((t) => ({ side, ...t })), ...theirs.map((t) => ({ side: 1 - side, ...t }))];
  }
  return all.filter(isObj).map((t, i) => ({ ...t, _i: i })).sort((a, b) => num(a.time) - num(b.time) || a._i - b._i);
}

/** ¿El jugador fue por detrás en algún momento? (summary.wasBehind manda si viene). */
function wasBehindOf(summary, timeline, side = 0) {
  if (typeof summary?.wasBehind === 'boolean') return summary.wasBehind;
  let a = 0; let b = 0;
  for (const t of timeline) {
    if (t.side === side) a++; else b++;
    if (b > a) return true;
  }
  return false;
}

/**
 * Segundos de juego que tardó cada touchdown propio desde el inicio de su ronda. El reloj se para durante la
 * celebración y el saque, así que el inicio de la ronda es el touchdown anterior (de cualquiera) o 0.
 * Si el touchdown trae roundElapsed/elapsed explícito, se usa ese.
 */
function ownTouchdownTimes(timeline, side = 0) {
  const out = [];
  let roundStart = 0;
  for (const t of timeline) {
    const time = num(t.time);
    const explicit = Number.isFinite(Number(t.roundElapsed)) ? Number(t.roundElapsed) : Number.isFinite(Number(t.elapsed)) ? Number(t.elapsed) : null;
    const el = explicit != null ? explicit : time - roundStart;
    if (t.side === side && el > 0) out.push(round1(el));
    roundStart = time;
  }
  return out;
}

function normalizeResult(summary) {
  const r = summary?.result;
  if (r === 'win' || r === 'lose' || r === 'draw') return r;
  if (r === 'loss') return 'lose';
  const a = num(summary?.score); const b = num(summary?.enemyScore);
  return a > b ? 'win' : a < b ? 'lose' : 'draw';
}

/**
 * Aplica un partido terminado. PURA: no modifica `state`.
 * summary: { result:'win'|'lose'|'draw', score, enemyScore, touchdowns:[{side,cardId,air,time,overtime,round}] (propios),
 *   enemyTouchdowns? | allTouchdowns? (para remontada y tiempos), wasBehind?, overtime, reason, durationSec, stadiumId,
 *   opponent?, abandoned? }
 * opts: { now (ms, lo pone quien llama), side (0), noTrophies (partida online con copas, 3.2: los trofeos Touchdown, el récord,
 *   los estadios y el suelo NO cambian; delta 0. Estadísticas, cofre cada N victorias e historial, como siempre) }
 * → { state, delta, rawDelta, floorApplied, protected, newStadiums:[ids], chestEarned:(chestId|null), statsDiff,
 *     result, shutout, comeback, overtimeWin, rewardTable, rewardsEligible, historyEntry }
 */
export function applyMatch(state, summary = {}, content = null, opts = {}) {
  const side = opts.side ?? 0;
  const td = tdOf(content);
  const st = normalizeTouchdownState(state, content);
  const before = JSON.parse(JSON.stringify(st.stats));
  const result = normalizeResult(summary);
  const score = nonNegInt(summary.score);
  const enemyScore = nonNegInt(summary.enemyScore);
  const timeline = timelineOf(summary, side);
  const ownTds = timeline.filter((t) => t.side === side);
  const scored = Math.max(score, ownTds.length);
  // Sin encajar = partido jugado sin goles del rival. Una victoria porque el rival se fue o se rindió no cuenta.
  const shutout = result === 'win' && enemyScore === 0 && summary.reason !== 'rivalLeft' && summary.reason !== 'surrender';
  const overtimeWin = result === 'win' && (!!summary.overtime || summary.reason === 'overtime');
  const comeback = result === 'win' && wasBehindOf(summary, timeline, side);

  // --- estadísticas
  const s = st.stats;
  s.battles += 1;
  if (result === 'win') {
    s.wins += 1; s.winStreak += 1; s.lossStreak = 0;
    s.bestWinStreak = Math.max(s.bestWinStreak, s.winStreak);
    if (shutout) s.shutoutWins += 1;
    if (overtimeWin) s.overtimeWins += 1;
    if (comeback) s.comebackWins += 1;
  } else if (result === 'lose') {
    s.losses += 1; s.winStreak = 0; s.lossStreak += 1;
    if (summary.abandoned) s.abandons += 1;
  } else {
    s.draws += 1; s.winStreak = 0; s.lossStreak = 0;
  }
  s.touchdownsScored += scored;
  s.touchdownsConceded += enemyScore;
  s.mostTouchdownsInMatch = Math.max(s.mostTouchdownsInMatch, scored);
  const times = ownTouchdownTimes(timeline, side);
  if (times.length) {
    const fastest = Math.min(...times);
    s.fastestTouchdownSec = s.fastestTouchdownSec > 0 ? Math.min(s.fastestTouchdownSec, fastest) : fastest;
  }
  for (const t of ownTds) {
    const id = t.cardId || t.unitDefId;
    if (typeof id === 'string' && id) s.cardTouchdowns[id] = (s.cardTouchdowns[id] || 0) + 1;
  }

  // --- trofeos (+ suelo) y estadios
  const trophiesBefore = st.trophies;
  const noTrophies = !!opts.noTrophies;
  const rawDelta = noTrophies ? 0 : trophyDelta(result, { trophies: trophiesBefore, shutout }, content);
  const isProtected = !noTrophies && result === 'lose' && rawDelta === 0 && num(trophyRules(content).loss) > 0;
  const tr = noTrophies ? { trophies: trophiesBefore, delta: 0, floorApplied: false } : applyTrophies(st, rawDelta, content);
  st.trophies = tr.trophies;
  st.bestTrophies = Math.max(st.bestTrophies, st.trophies);
  const newStadiums = [];
  if (!noTrophies) {
    for (const sd of stadiumsOf(content)) {
      if (st.bestTrophies >= num(sd.trophies) && !st.stadiumsUnlocked.includes(sd.id)) { st.stadiumsUnlocked.push(sd.id); newStadiums.push(sd.id); }
    }
    if (stadiumsOf(content).length) st.floor = floorFor(st, content);
  }

  // --- cofre cada N victorias
  let chestEarned = null;
  if (result === 'win') {
    const every = Math.max(1, Math.round(num(td?.winChestEvery, 3)) || 3);
    st.chestWins += 1;
    if (st.chestWins >= every) {
      st.chestWins = 0;
      chestEarned = td?.winChest || td?.chests?.[0]?.id || null;
    }
  }

  // --- historial y espejos
  const rewardsEligible = !(result === 'lose' && summary.reason === 'surrender' && num(summary.durationSec) < TD_MIN_SURRENDER_REWARD_SEC) && !summary.abandoned;
  const historyEntry = {
    t: num(opts.now ?? summary.t, 0), result, score: [score, enemyScore], opponent: summary.opponent ?? null,
    stadiumId: summary.stadiumId ?? st.pendingMatch?.stadiumId ?? null, trophyDelta: tr.delta,
    durationSec: nonNegInt(summary.durationSec), overtime: !!summary.overtime, reason: summary.reason ?? null,
  };
  st.history = [historyEntry, ...st.history].slice(0, TD_HISTORY_MAX);
  st.pendingMatch = null;
  st.lastMatch = { ...historyEntry, shutout, comeback, newStadiums: [...newStadiums], chestEarned };
  syncMirrors(st);

  const statsDiff = {};
  for (const k of STAT_KEYS) if (s[k] !== before[k]) statsDiff[k] = s[k] - before[k];
  if (s.fastestTouchdownSec !== before.fastestTouchdownSec) statsDiff.fastestTouchdownSec = s.fastestTouchdownSec;
  const cardDiff = {};
  for (const [k, v] of Object.entries(s.cardTouchdowns)) if (v !== (before.cardTouchdowns[k] || 0)) cardDiff[k] = v - (before.cardTouchdowns[k] || 0);
  if (Object.keys(cardDiff).length) statsDiff.cardTouchdowns = cardDiff;

  const tableKey = result === 'win' ? 'td_win' : result === 'lose' ? 'td_lose' : 'td_draw';
  return {
    state: st, result, delta: tr.delta, rawDelta, floorApplied: tr.floorApplied, protected: isProtected,
    trophiesBefore, trophiesAfter: st.trophies,
    newStadiums, chestEarned, statsDiff, shutout, comeback, overtimeWin, scored,
    rewardTable: rewardsEligible ? tableKey : null, rewardsEligible, historyEntry,
  };
}

/**
 * Partido abandonado (recarga/cierre a mitad): cuenta como derrota solo en Touchdown. Sin pendingMatch, no hace nada.
 * Partida ONLINE (pendingMatch.online, 3.2): cuenta la derrota en las estadísticas pero no quita trofeos Touchdown (las copas
 * Online las cobra settleOnlinePending).
 */
export function applyAbandon(state, content = null, opts = {}) {
  const st = normalizeTouchdownState(state, content);
  if (!st.pendingMatch) return null;
  const pm = st.pendingMatch;
  return applyMatch(st, { result: 'lose', score: 0, enemyScore: 0, touchdowns: [], reason: 'abandon', abandoned: true,
    stadiumId: pm.stadiumId ?? null, opponent: pm.opponent ?? null, durationSec: 0 }, content, { ...opts, ...(pm.online ? { noTrophies: true } : {}) });
}

/** Marca el inicio de un partido (para contar el abandono). PURA. */
export function startMatch(state, { now = 0, stadiumId = null, opponent = null } = {}, content = null) {
  const st = normalizeTouchdownState(state, content);
  st.pendingMatch = { t: num(now), stadiumId, opponent, trophiesAtStart: st.trophies };
  return st;
}

// ------------------------------------------------------------------ IA y derivados

/**
 * Habilidad de la IA (0..1), determinista: base + récord/2000 · per2000, con empujón ± por racha (≥ streakMin).
 * Usa trophiesAtStart del partido pendiente si existe (para que no cambie a mitad).
 */
export function aiSkillFor(state, content = null) {
  const a = aiRules(content);
  const best = Math.max(num(state?.bestTrophies), num(state?.pendingMatch?.trophiesAtStart));
  let skill = num(a.skillBase) + (best / 2000) * num(a.skillPer2000);
  const ws = num(state?.stats?.winStreak); const ls = num(state?.stats?.lossStreak);
  if (ws >= num(a.streakMin, 3)) skill += num(a.streakNudge);
  else if (ls >= num(a.streakMin, 3)) skill -= num(a.streakNudge);
  return Math.round(clamp(skill, num(a.skillMin, 0.1), num(a.skillMax, 0.95)) * 1000) / 1000;
}

/** Dificultad (id + nombre en español) de una habilidad. */
export function difficultyFor(skill, content = null) {
  const list = [...(aiRules(content).difficulties || AI_DEFAULTS.difficulties)].sort((x, y) => num(x.maxSkill) - num(y.maxSkill));
  return list.find((d) => num(skill) < num(d.maxSkill)) || list[list.length - 1];
}

/** Nivel de las cartas del rival (R20): media del mazo del jugador + desplazamiento por dificultad, mínimo 1. */
export function rivalLevel(avgDeckLevel, skill, content = null) {
  const d = difficultyFor(skill, content);
  const off = num(aiRules(content).levelOffset?.[d?.id], 0);
  return Math.max(1, Math.round(num(avgDeckLevel, 1)) + off);
}

/** Porcentaje de victorias (0..100, entero). */
export function winRate(stateOrStats) {
  const s = stateOrStats?.stats || stateOrStats || {};
  const total = num(s.wins) + num(s.losses) + num(s.draws);
  return total > 0 ? Math.round((num(s.wins) / total) * 100) : 0;
}

/** Carta con más touchdowns (o null). Empate → id menor (determinista). */
export function topScoringCard(state) {
  const ct = state?.stats?.cardTouchdowns || {};
  let best = null;
  for (const [id, n] of Object.entries(ct).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) if (!best || n > best.count) best = { cardId: id, count: n };
  return best;
}

// ------------------------------------------------------------------ Camino de trofeos

/** Pasos del camino con su estado: reached (récord ≥ umbral), claimed, claimable. */
export function roadState(state, content = null) {
  const best = num(state?.bestTrophies);
  const claimed = new Set(state?.roadClaimed || []);
  const steps = roadOf(content).map((st) => {
    const reached = best >= num(st.trophies);
    const isClaimed = claimed.has(st.id);
    return { ...st, reached, claimed: isClaimed, claimable: reached && !isClaimed };
  });
  const claimableIds = steps.filter((x) => x.claimable).map((x) => x.id);
  const next = steps.find((x) => !x.reached) || null;
  const max = steps.length ? num(steps[steps.length - 1].trophies) : 0;
  return { steps, claimable: claimableIds, claimableCount: claimableIds.length, next, max, progress: max > 0 ? clamp(best / max, 0, 1) : 0 };
}

/** Pasos que se pueden reclamar ahora. */
export function claimableSteps(state, content = null) {
  return roadState(state, content).steps.filter((x) => x.claimable);
}

/**
 * Reclama un paso del camino. PURA: → { ok, state, step, reward } o { ok:false, reason:'unknown'|'locked'|'claimed' }.
 * La entrega (oro, cofres, cosméticos) la hace touchdownSystem con ctx.rewards/ctx.chests/ctx.cosmetics.
 */
export function claimRoadStep(state, stepId, content = null) {
  const step = roadOf(content).find((x) => x.id === stepId);
  if (!step) return { ok: false, reason: 'unknown' };
  const st = normalizeTouchdownState(state, content);
  if (st.roadClaimed.includes(step.id)) return { ok: false, reason: 'claimed' };
  if (st.bestTrophies < num(step.trophies)) return { ok: false, reason: 'locked' };
  st.roadClaimed.push(step.id);
  return { ok: true, state: st, step, reward: { ...(step.reward || {}) } };
}
