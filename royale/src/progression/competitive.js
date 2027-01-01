// Competitivo — Arena de Campeones (2.0). LÓGICA PURA y determinista (sin DOM, sin ctx, sin red):
// puntos, ligas y divisiones, protecciones para niños, temporadas por calendario, soft reset, recompensas,
// emparejamiento contra la IA, clasificación local (tú + 49 Rivales IA) y migración del guardado.
// La usan src/progression/competitiveSystem.js (ctx.competitive), src/progression/competitiveProvider.js y la UI.
// REGLA DE ORO: nada de aquí toca trofeos, arenas, cartas ni cosméticos del jugador. Todo es contra la IA.
import { createRng, hashString } from '../core/rng.js';
import { isExclusiveCard } from '../core/util.js';

export const COMPETITIVE_SCHEMA = 1;
export const UNLOCK_TROPHIES_DEFAULT = 10000;
export const RECENT_MAX = 50;
export const HISTORY_MAX = 24;
export const LEADERBOARD_BOTS = 49;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clone = (o) => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------------ Estado guardado (save.competitive)

export function emptySeasonStats(index = -1) {
  return { index, bestRankIndex: 0, bestPoints: 0, battles: 0, wins: 0, losses: 0, draws: 0, mathCorrect: 0, mathTotal: 0, bestStreak: 0, crowns: 0, cards: {} };
}
export function emptyLifetime() {
  return { wins: 0, losses: 0, draws: 0, battles: 0, seasonsPlayed: 0, bestRankIndex: 0, bestPoints: 0, bestStreak: 0, legendSeasons: 0, bestSeasonAccuracy: 0, bestSeasonRankIndex: 0 };
}
export function defaultCompetitiveState() {
  return {
    version: COMPETITIVE_SCHEMA, unlocked: false, unlockedAt: null, celebrated: false,
    points: 0, shield: 0, streak: 0, lossStreak: 0, graceUsed: 0, chestWins: 0,
    lossToday: { day: 0, points: 0 },
    season: emptySeasonStats(-1), lifetime: emptyLifetime(),
    history: [], ranksReached: [], pendingSeasonReward: null, recent: [],
    match: null, active: null, lastResult: null, lastArchetype: null,
    // Espejos para los logros (stat «competitive.wins», «competitive.bestRankIndex», «competitive.seasonsPlayed»).
    wins: 0, bestRankIndex: 0, seasonsPlayed: 0,
  };
}

/** Completa/sanea un estado (partidas antiguas o a medias). No borra nada. Devuelve un objeto nuevo. */
export function normalizeCompetitiveState(s) {
  const d = defaultCompetitiveState();
  const src = s && typeof s === 'object' ? s : {};
  const out = { ...d, ...src };
  out.version = COMPETITIVE_SCHEMA;
  for (const k of ['points', 'shield', 'streak', 'lossStreak', 'graceUsed', 'chestWins']) out[k] = Math.max(0, Math.round(num(out[k])));
  out.unlocked = !!out.unlocked; out.celebrated = !!out.celebrated;
  out.lossToday = { day: num(src.lossToday?.day), points: Math.max(0, num(src.lossToday?.points)) };
  out.season = { ...emptySeasonStats(-1), ...(src.season || {}) };
  out.season.cards = out.season.cards && typeof out.season.cards === 'object' ? out.season.cards : {};
  out.lifetime = { ...emptyLifetime(), ...(src.lifetime || {}) };
  out.history = Array.isArray(src.history) ? src.history.slice(0, HISTORY_MAX) : [];
  out.ranksReached = Array.isArray(src.ranksReached) ? [...new Set(src.ranksReached.filter((x) => typeof x === 'string'))] : [];
  out.recent = Array.isArray(src.recent) ? src.recent.slice(0, RECENT_MAX) : [];
  syncMirrors(out);
  return out;
}
function syncMirrors(st) {
  st.wins = st.lifetime.wins; st.bestRankIndex = st.lifetime.bestRankIndex; st.seasonsPlayed = st.lifetime.seasonsPlayed;
}

/** Mejor marca de trofeos de la partida (los trofeos solo los mueve la Subida; aquí solo se leen). */
export function bestTrophiesOf(save) {
  return Math.max(num(save?.trophies), num(save?.arenas?.bestTrophies), num(save?.stats?.highestTrophies));
}

/**
 * Migración del guardado (la llama migrations.js 5 → 6). Idempotente. Crea save.competitive si falta y lo desbloquea si
 * la partida ya tiene ≥ 10.000 trofeos de récord (la celebración saldrá una vez: celebrated sigue en false).
 * Nunca toca trofeos. → save.competitive
 */
export function migrateCompetitive(save, { unlockTrophies = UNLOCK_TROPHIES_DEFAULT } = {}) {
  if (!save || typeof save !== 'object') return defaultCompetitiveState();
  const st = normalizeCompetitiveState(save.competitive);
  if (!st.unlocked && bestTrophiesOf(save) >= unlockTrophies) st.unlocked = true;
  save.competitive = st;
  return st;
}

// ------------------------------------------------------------------ Ligas y divisiones

export function divisionFor(comp, points) {
  const divs = comp?.divisions || [];
  let d = divs[0] || null;
  for (const x of divs) if (num(points) >= x.minPoints) d = x;
  return d;
}
export function rankFor(comp, points) {
  const d = divisionFor(comp, points);
  return d ? comp.ranks[d.rankIndex] : (comp?.ranks?.[0] || null);
}
export function rankIndexFor(comp, points) { return rankFor(comp, points)?.index ?? 0; }

/** Progreso hacia la siguiente división: { division, rank, next, nextRank, from, to, pct, toGo } (next null en Leyenda). */
export function progressFor(comp, points) {
  const p = Math.max(0, num(points));
  const division = divisionFor(comp, p);
  const next = division ? comp.divisions[division.index + 1] || null : null;
  const from = division?.minPoints || 0;
  const to = next ? next.minPoints : from;
  const pct = next && to > from ? clamp((p - from) / (to - from), 0, 1) : 1;
  return { division, rank: rankFor(comp, p), next, nextRank: next ? comp.ranks[next.rankIndex] : null, from, to, pct, toGo: next ? Math.max(0, to - p) : 0, points: p };
}

// ------------------------------------------------------------------ Temporadas (calendario local, sin red)

/** Número de día de una fecha LOCAL (Y-M-D), independiente de la hora y del huso. */
export function dayNumber(date) {
  const d = date instanceof Date ? date : new Date(date);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}
function epochDay(comp) {
  const [y, m, d] = String(comp?.seasons?.epoch || '2026-11-30').split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000);
}
export function seasonIndexFor(comp, date) {
  const len = Math.max(1, num(comp?.seasons?.lengthDays, 28));
  return Math.max(0, Math.floor((dayNumber(date) - epochDay(comp)) / len));
}
export function seasonName(comp, index) {
  const names = comp?.seasons?.names || [];
  return names.length ? names[((index % names.length) + names.length) % names.length] : `Temporada ${index + 1}`;
}
/** Información de la temporada de una fecha: { index, number, name, lengthDays, dayInSeason, daysLeft, start, end } (start/end = Date locales). */
export function seasonInfo(comp, date, { minIndex = 0 } = {}) {
  const len = Math.max(1, num(comp?.seasons?.lengthDays, 28));
  // minIndex = temporada guardada: las temporadas nunca van hacia atrás. Si el reloj del dispositivo retrocede (p. ej. se
  // cambia la fecha), se sigue en la temporada guardada (su nombre y su premio) y quedan los días REALES hasta que acabe.
  const index = Math.max(seasonIndexFor(comp, date), Math.max(0, Math.floor(num(minIndex))));
  const startDay = epochDay(comp) + index * len;
  const today = dayNumber(date);
  const dayInSeason = clamp(today - startDay, 0, len - 1);
  const daysLeft = Math.max(1, startDay + len - Math.min(today, startDay + len - 1));
  const toLocal = (dn) => { const u = new Date(dn * 86400000); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); };
  // aheadOfClock: la temporada guardada va por delante del reloj (la fecha del aparato se adelantó y luego se atrasó): los días
  // que quedan pueden ser más que lo que dura una temporada; la interfaz lo explica en vez de decir «Quedan 52 días».
  const aheadOfClock = index > seasonIndexFor(comp, date);
  return { index, number: index + 1, name: seasonName(comp, index), lengthDays: len, dayInSeason, daysLeft, start: toLocal(startDay), end: toLocal(startDay + len - 1), aheadOfClock };
}
export function daysLeftText(n) { return n <= 1 ? '¡Último día!' : `Quedan ${n} días`; }

/** Recompensa de fin de temporada para la MEJOR liga alcanzada. */
export function seasonRewardFor(comp, bestRankIndex) {
  const r = comp?.ranks?.[clamp(num(bestRankIndex), 0, (comp?.ranks?.length || 1) - 1)];
  return r ? { rankId: r.id, rankIndex: r.index, gold: num(r.seasonReward?.gold), gems: num(r.seasonReward?.gems), chest: r.seasonReward?.chest || null } : null;
}
/** Puntos tras el soft reset (nunca sube; Aspirante no cambia). */
export function softResetPoints(comp, points) {
  const rank = rankFor(comp, points);
  const t = comp?.seasons?.softReset?.table?.[rank?.id];
  const to = t ?? rank?.softResetTo ?? null;
  return to == null ? num(points) : Math.min(num(points), to);
}

/**
 * Cambio de temporada. Idempotente: con el mismo índice no hace nada; si el reloj va hacia atrás, tampoco.
 * Si se saltaron varias temporadas, solo se cierra la última JUGADA (una entrada de historial, una recompensa y UN soft reset).
 * NUNCA toca trofeos, arenas, cartas ni cosméticos. → { state, changed, closed: entrada|null, reward|null }
 */
export function rolloverSeason(comp, state, nowIndex) {
  const st = normalizeCompetitiveState(clone(state));
  const cur = st.season.index;
  if (cur === nowIndex) return { state: st, changed: false, closed: null, reward: null };
  if (cur >= 0 && nowIndex < cur) return { state: st, changed: false, closed: null, reward: null };   // reloj hacia atrás: se espera
  let closed = null; let reward = null;
  if (cur >= 0 && st.season.battles > 0) {
    const s = st.season;
    const acc = s.mathTotal ? Math.round((s.mathCorrect / s.mathTotal) * 100) : null;
    reward = seasonRewardFor(comp, s.bestRankIndex);
    closed = { index: cur, name: seasonName(comp, cur), bestRankIndex: s.bestRankIndex, bestPoints: s.bestPoints, finalPoints: st.points,
      wins: s.wins, losses: s.losses, draws: s.draws, battles: s.battles, bestStreak: s.bestStreak, mathAccuracy: acc, rewardsClaimed: false };
    st.history = [closed, ...st.history.filter((h) => h.index !== cur)].slice(0, HISTORY_MAX);
    // Una recompensa pendiente anterior sin reclamar NO se pierde: se entrega junto a la nueva (se acumula).
    const prev = st.pendingSeasonReward;
    // finalPoints/resetPoints: para explicar el reinicio suave en el aviso de fin de temporada («tus puntos bajan de … a …»).
    st.pendingSeasonReward = { seasonIndex: cur, seasonName: closed.name, ...reward, finalPoints: st.points, resetPoints: softResetPoints(comp, st.points),
      extra: prev ? [prev, ...(prev.extra || [])].map(({ extra, ...x }) => x) : [] };
    st.lifetime.seasonsPlayed += 1;
    if (s.bestRankIndex >= (comp?.ranks?.length || 10) - 1) st.lifetime.legendSeasons += 1;
    if (acc != null && s.mathTotal >= 10) st.lifetime.bestSeasonAccuracy = Math.max(st.lifetime.bestSeasonAccuracy, acc);
    st.lifetime.bestSeasonRankIndex = Math.max(st.lifetime.bestSeasonRankIndex, s.bestRankIndex);
    st.points = softResetPoints(comp, st.points);
    st.streak = 0; st.lossStreak = 0; st.graceUsed = 0;
  }
  st.season = emptySeasonStats(nowIndex);
  st.season.bestRankIndex = rankIndexFor(comp, st.points);
  st.season.bestPoints = st.points;
  syncMirrors(st);
  return { state: st, changed: true, closed, reward };
}

// ------------------------------------------------------------------ Puntos por partida

/** Ajuste por la fuerza del rival: rival más fuerte → ganas más / pierdes menos. → número con signo (positivo = a tu favor). */
export function mmrAdjust(comp, mmr, opponentRating) {
  const cfg = comp?.points?.mmrAdjust || {};
  if (opponentRating == null || mmr == null) return 0;
  const max = num(cfg.max, 5);
  return Math.round(clamp(((num(opponentRating) - num(mmr)) / 100) * num(cfg.per100, 2.5), -max, max));
}
/** Bonus de racha para la victoria número `streak` seguida (+4, +8, +12…). */
export function streakBonus(comp, streak) {
  const cfg = comp?.points?.streak || {};
  const from = num(cfg.from, 2);
  if (streak < from) return 0;
  return Math.min(num(cfg.max, 12), num(cfg.bonusPerWin, 4) * (streak - from + 1));
}

/**
 * Aplica el resultado de una batalla competitiva. Pura: devuelve un estado nuevo y el desenlace.
 * opts: { result: 'win'|'lose'|'draw', opponentRating?, mmr?, day (número de día), crowns?, mathCorrect?, mathTotal?, cards?: [ids], t? }
 * → { state, outcome: { result, before, after, delta, base, bonus, adjust, rankBefore, rankAfter, divisionBefore, divisionAfter,
 *      rankUp, rankDown, divisionUp, divisionDown, protectedBy: 'shield'|'league'|'division'|'cap'|'noLoss'|null, shieldLeft,
 *      streak, newRanks: [ids], chestEarned, message } }
 */
export function applyResult(comp, state, opts = {}) {
  const st = normalizeCompetitiveState(clone(state));
  const prot = comp?.protection || {};
  const result = ['win', 'lose', 'draw'].includes(opts.result) ? opts.result : 'lose';
  const before = st.points;
  const rank0 = rankFor(comp, before); const div0 = divisionFor(comp, before);
  const adj = mmrAdjust(comp, opts.mmr ?? before, opts.opponentRating);
  let delta = 0; let base = 0; let bonus = 0; let protectedBy = null; let message = null;
  const kind = prot.kindMessages || {};
  if (result === 'win') {
    st.streak += 1; st.lossStreak = 0; st.graceUsed = 0;
    base = num(rank0?.points?.win, 30);
    bonus = streakBonus(comp, st.streak);
    delta = Math.max(num(comp?.points?.minDeltaOnWin, 10), Math.round(base + bonus + adj));
  } else if (result === 'lose') {
    st.streak = 0; st.lossStreak += 1;
    base = num(rank0?.points?.loss, 0);
    let loss = base > 0 ? Math.max(0, Math.round(base - adj)) : 0;
    if (base <= 0) protectedBy = 'noLoss';
    if (loss > 0 && st.shield > 0) { st.shield -= 1; loss = 0; protectedBy = 'shield'; message = kind.shieldUsed || null; }
    if (loss > 0 && (prot.noDemotionRanks || []).includes(rank0?.id)) {
      const lim = Math.max(0, before - num(rank0.minPoints));
      if (loss > lim) { loss = lim; protectedBy = 'league'; }
    }
    if (loss > 0 && prot.divisionFloor?.enabled !== false && div0) {
      const lim = Math.max(0, before - div0.minPoints);
      if (loss > lim && st.graceUsed < num(prot.divisionFloor?.graceLosses, 1)) { loss = lim; st.graceUsed += 1; protectedBy = 'division'; }
    }
    const cap = num(prot.lossCapPerDay?.points, 0);
    if (cap > 0) {
      const day = num(opts.day);
      if (st.lossToday.day !== day) st.lossToday = { day, points: 0 };
      const left = Math.max(0, cap - st.lossToday.points);
      if (loss > left) { loss = left; protectedBy = 'cap'; message = kind.capReached || null; }
      st.lossToday.points += loss;
    }
    delta = -loss;
    if (!message) { const list = kind.loss || []; message = list.length ? list[(st.lifetime.losses + st.season.battles) % list.length] : null; }
  }
  st.points = Math.max(0, before + delta);
  delta = st.points - before;
  const after = st.points;
  const rank1 = rankFor(comp, after); const div1 = divisionFor(comp, after);
  const rankUp = (rank1?.index ?? 0) > (rank0?.index ?? 0);
  const rankDown = (rank1?.index ?? 0) < (rank0?.index ?? 0);
  if (rankUp) st.shield = num(prot.rankShield?.losses, 3);
  if ((div1?.index ?? 0) !== (div0?.index ?? 0)) st.graceUsed = 0;
  const newRanks = [];
  for (let i = 0; i <= (rank1?.index ?? 0); i++) { const id = comp.ranks[i]?.id; if (id && !st.ranksReached.includes(id)) { st.ranksReached.push(id); newRanks.push(id); } }
  // Estadísticas
  const s = st.season; const L = st.lifetime;
  s.battles += 1; L.battles += 1;
  if (result === 'win') { s.wins += 1; L.wins += 1; } else if (result === 'lose') { s.losses += 1; L.losses += 1; } else { s.draws += 1; L.draws += 1; }
  s.crowns += Math.max(0, num(opts.crowns));
  s.mathCorrect += Math.max(0, num(opts.mathCorrect)); s.mathTotal += Math.max(0, num(opts.mathTotal));
  for (const id of opts.cards || []) if (typeof id === 'string') s.cards[id] = (s.cards[id] || 0) + 1;
  s.bestStreak = Math.max(s.bestStreak, st.streak); L.bestStreak = Math.max(L.bestStreak, st.streak);
  s.bestPoints = Math.max(s.bestPoints, after); L.bestPoints = Math.max(L.bestPoints, after);
  s.bestRankIndex = Math.max(s.bestRankIndex, rank1?.index ?? 0); L.bestRankIndex = Math.max(L.bestRankIndex, rank1?.index ?? 0);
  st.recent = [{ r: result, d: delta, t: num(opts.t, 0), opp: opts.opponentRating ?? null }, ...st.recent].slice(0, RECENT_MAX);
  let chestEarned = false;
  if (result === 'win') { st.chestWins += 1; const every = Math.max(1, num(comp?.winChestEvery, 3)); if (st.chestWins % every === 0) chestEarned = true; }
  syncMirrors(st);
  const outcome = { result, before, after, delta, base, bonus, adjust: adj, rankBefore: rank0?.id, rankAfter: rank1?.id, rankIndexBefore: rank0?.index ?? 0, rankIndexAfter: rank1?.index ?? 0,
    divisionBefore: div0?.id, divisionAfter: div1?.id, rankUp, rankDown, divisionUp: (div1?.index ?? 0) > (div0?.index ?? 0), divisionDown: (div1?.index ?? 0) < (div0?.index ?? 0),
    protectedBy, shieldLeft: st.shield, streak: st.streak, newRanks, chestEarned, message };
  return { state: st, outcome };
}

// ------------------------------------------------------------------ Emparejamiento (contra la IA)

/** % de victorias reciente suavizado (con pocas partidas se acerca a 0,5): no castiga a quien empieza. */
export function recentWinRate(recent = [], n = 20, k = 4) {
  const list = recent.filter((x) => x?.r === 'win' || x?.r === 'lose').slice(0, n);
  const w = list.filter((x) => x.r === 'win').length;
  return (w + 0.5 * k) / (list.length + k);
}
export function mathAccuracyOf(history = [], n = 50) {
  const list = (Array.isArray(history) ? history : []).slice(-n);
  if (!list.length) return 0.75;
  return list.filter((x) => x?.ok).length / list.length;
}
/** mmr = puntos + desfase por habilidad (victorias recientes ±150, precisión matemática ±50). */
export function playerRating(comp, state, mathHistory = []) {
  const wr = recentWinRate(state?.recent || []);
  const acc = mathAccuracyOf(mathHistory);
  const offset = clamp((wr - 0.5) * 400, -150, 150) + clamp((acc - 0.75) * 200, -50, 50);
  return { mmr: Math.max(0, Math.round(num(state?.points) + offset)), offset: Math.round(offset), winRate: wr, mathAccuracy: acc };
}
/** Habilidad de la IA (0,4..1): banda de la liga + forma reciente; tras 3 derrotas seguidas, −0,08 (ayuda honesta). */
export function aiSkillFor(comp, state) {
  const p = num(state?.points);
  const rank = rankFor(comp, p);
  const next = comp?.ranks?.[(rank?.index ?? 0) + 1];
  const lo = rank?.aiSkill?.[0] ?? 0.5; const hi = rank?.aiSkill?.[1] ?? lo;
  const frac = next ? clamp((p - rank.minPoints) / Math.max(1, next.minPoints - rank.minPoints), 0, 1) : 1;
  let s = lo + (hi - lo) * frac + (recentWinRate(state?.recent || []) - 0.5) * 0.2;
  if (num(state?.lossStreak) >= 3) s -= 0.08;
  return Math.round(clamp(s, 0.4, 1) * 1000) / 1000;
}

/**
 * Rival IA para la próxima batalla. Determinista con la semilla.
 * opts: { seed, mathHistory, archetypes: [{id, cards, minTrophies}], cardsById, fallbackPool: [ids], unlockTrophies, buildDeck(pool, rng) }
 * → { id, name, isAI: true, rating, rankId, rankIndex, skill, deck, archetype, level, mmr }
 */
export function buildMatch(comp, state, opts = {}) {
  const seed = (num(opts.seed) >>> 0) || hashString(`comp:${state?.season?.index}:${state?.lifetime?.battles}`);
  const rng = createRng(seed);
  const { mmr, offset } = playerRating(comp, state, opts.mathHistory);
  const rating = Math.max(0, Math.round(mmr + rng.range(-80, 80)));
  const rank = rankFor(comp, rating);
  const myRank = rankFor(comp, num(state?.points));
  const byId = opts.cardsById || {};
  const okDeck = (a) => Array.isArray(a?.cards) && a.cards.length >= 8 && a.cards.every((id) => byId[id] && !isExclusiveCard(byId[id]));   // 3.3: nunca exclusivas del Camino Online
  const maxT = num(opts.unlockTrophies, UNLOCK_TROPHIES_DEFAULT);
  let pool = (opts.archetypes || []).filter((a) => okDeck(a) && num(a.minTrophies) <= maxT);
  const diamond = comp?.ranksById?.diamante?.index ?? 5;
  if ((myRank?.index ?? 0) >= diamond) { const v2 = pool.filter((a) => String(a.id).startsWith('a2_')); if (v2.length) pool = v2; }
  if (pool.length > 1 && state?.lastArchetype) pool = pool.filter((a) => a.id !== state.lastArchetype);
  const arch = pool.length ? rng.pick(pool) : null;
  let deck = arch ? arch.cards.slice(0, 8) : null;
  if (!deck && typeof opts.buildDeck === 'function') deck = opts.buildDeck(opts.fallbackPool || [], rng);
  const names = comp?.rivals?.names || comp?.matchmaking?.aiNames || ['Robotín'];
  const suffix = comp?.rivals?.suffix ?? ' (IA)';
  const name = `${rng.pick(names)}${suffix}`;
  const level = num(comp?.battle?.levelNormalization?.cards, 9);
  return { id: `m${seed.toString(36)}`, seed, name, isAI: true, rating, rankId: rank?.id, rankIndex: rank?.index ?? 0, skill: aiSkillFor(comp, state),
    deck: deck || [], archetype: arch?.id || null, archetypeName: arch?.name || null, level, mmr, skillOffset: offset };
}

// ------------------------------------------------------------------ Clasificación local (tú + 49 Rivales IA)

/** Puntos deterministas de cada bot en un día de la temporada. Los bots no reaccionan al jugador. */
export function botsFor(comp, seasonIndex, dayInSeason, count = LEADERBOARD_BOTS) {
  const names = comp?.rivals?.names || comp?.matchmaking?.aiNames || ['Robotín'];
  const suffix = comp?.rivals?.suffix ?? ' (IA)';
  const d = Math.max(0, num(dayInSeason)) + 1;
  const out = [];
  for (let i = 0; i < count; i++) {
    const r = createRng(hashString(`lb:${seasonIndex}:${i}`));
    const v = r.range(0.6, 1.4);
    const ceil = Math.round(300 + (4900 * i) / Math.max(1, count - 1) + r.range(-60, 60));
    const noise = createRng(hashString(`lbn:${seasonIndex}:${i}:${d}`)).int(-15, 15);
    const pts = Math.max(0, Math.min(ceil, Math.round(ceil * (1 - Math.exp((-v * d) / 10)))) + noise);
    const nm = names[i % names.length]; const n = Math.floor(i / names.length);
    out.push({ id: `bot_${i}`, name: `${nm}${n ? ` ${n + 1}` : ''}${suffix}`, isAI: true, points: pts });
  }
  return out;
}
/**
 * Filas de la clasificación: { rows (todas, ordenadas con pos), top (10), around (2 arriba / 2 abajo del jugador), me }.
 */
export function leaderboard(comp, { seasonIndex, dayInSeason, player = {} } = {}) {
  const me = { id: 'me', name: player.name || 'Tú', isAI: false, isMe: true, points: Math.max(0, num(player.points)) };
  const rows = [...botsFor(comp, seasonIndex, dayInSeason), me]
    .sort((a, b) => b.points - a.points || (a.isMe ? -1 : b.isMe ? 1 : a.id.localeCompare(b.id)))
    .map((r, i) => ({ ...r, pos: i + 1, rankId: rankFor(comp, r.points)?.id }));
  const mine = rows.find((r) => r.isMe);
  const top = rows.slice(0, 10);
  const around = rows.filter((r) => r.pos >= mine.pos - 2 && r.pos <= mine.pos + 2 && r.pos > 10);
  return { rows, top, around, me: mine };
}

// ------------------------------------------------------------------ Estadísticas

export function favoriteCard(seasonCards = {}) {
  let best = null; let n = 0;
  for (const [id, c] of Object.entries(seasonCards || {})) if (c > n || (c === n && best && id < best)) { best = id; n = c; }
  return best;
}
/** Récords personales para la pantalla de estadísticas. */
export function personalBests(comp, state) {
  const L = state?.lifetime || emptyLifetime();
  const seasonAcc = state?.season?.mathTotal >= 10 ? Math.round((state.season.mathCorrect / state.season.mathTotal) * 100) : 0;
  return {
    bestRank: comp?.ranks?.[L.bestRankIndex] || null,
    bestPoints: L.bestPoints, bestStreak: L.bestStreak,
    bestAccuracy: Math.max(L.bestSeasonAccuracy || 0, seasonAcc),
    legendSeasons: L.legendSeasons, seasonsPlayed: L.seasonsPlayed,
  };
}
export function rankLabel(comp, points) {
  const d = divisionFor(comp, points);
  return d?.name || comp?.ranks?.[0]?.name || '';
}
