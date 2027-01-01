// LIGA ONLINE — Competitivo Online (design/competitive_online/SPEC.md y ARCHITECTURE.md §3). Sistema PROPIO e independiente
// del Competitivo contra la IA (competitive.js, save.competitive): aquí solo hay partidas contra compañeros de clase.
// save.onlineLeague (todo opcional; sin migración: normalizeLeagueState(undefined) da el estado inicial):
//   { version, unlocked, unlockedAt, celebrated, points,
//     season: { index, battles, wins, losses, draws, bestPoints, bestLeague }, lifetime: { …, seasonsPlayed },
//     reached: [ids], claimed: [ids] (NUNCA se borran), pendingSeasonReward: [premios] | null, history: [temporadas],
//     day: { n, wins, lost } (día UTC: premios y tope de puntos perdidos), pending: { room, opp, at } | null,
//     rooms: [últimas salas ya aplicadas] (idempotencia), lastResult, pub: { code, season, p, at } | null }
// La moneda son «puntos de liga» (nunca copas ni trofeos). Los puntos los calcula ESTE dispositivo, como las copas Online.
// PURO: sin DOM, sin ctx, sin red y sin Date.now() (quien llama pasa `now`, en ms de la hora del servidor).

export const LEAGUE_SCHEMA = 1;
export const LEAGUE_ROOMS_MAX = 12;          // ids de sala recordados (idempotencia)
export const LEAGUE_HISTORY_MAX = 12;        // temporadas en el historial
export const LEAGUE_KIND = { ranked: 1, friendly: 2 };
/** Id sintético del modo de combate (nunca 'competitive': así nada del Competitivo contra la IA se entera). */
export const LEAGUE_MODE_ID = 'onlineLeague';
export const LEAGUE_POINTS_MAX = 100000;
/** Topes de publicación de la fila del ranking: los MISMOS números que las reglas (tools/rules/league.mjs). */
export const LEAGUE_PUBLISH_LIMITS = { gain: 50, perMs: 60000, startMax: 2000, pointsMax: LEAGUE_POINTS_MAX };
export const LEAGUE_DAY_MS = 86400000;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => v !== null && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v));
const int = (v, d = 0) => (fin(v) ? Math.floor(Number(v)) : d);
const nonNeg = (v, max = Number.MAX_SAFE_INTEGER) => Math.max(0, Math.min(max, int(v)));
const pts = (v) => nonNeg(v, LEAGUE_POINTS_MAX);
const strList = (l) => [...new Set((Array.isArray(l) ? l : []).filter((x) => typeof x === 'string' && x))];
/** Número con separador de miles («3.200»), también con 4 cifras. */
export const fmtLeagueN = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const DEFAULT_LEAGUE = { id: 'bronce', name: 'Bronce', artFrom: 'bronce', minPoints: 0, win: 30, loss: 0, softResetTo: 0, firstReward: {}, seasonReward: {} };
const DEFAULT_MATCH_REWARDS = { win: { gold: 50, xp: 25 }, winAfterCap: { xp: 10 }, lose: { xp: 8 }, draw: { gold: 15, xp: 12 }, dailyRewardedWins: 5 };
const DEFAULT_SEASON_NAMES = ['Temporada de la Liga Online'];
const DEFAULT_EPOCH = Date.UTC(2026, 10, 30);

function cleanReward(r) {
  const src = isObj(r) ? r : {};
  const out = {};
  if (nonNeg(src.gold) > 0) out.gold = nonNeg(src.gold);
  if (nonNeg(src.gems) > 0) out.gems = nonNeg(src.gems);
  if (nonNeg(src.xp) > 0) out.xp = nonNeg(src.xp);
  if (typeof src.chest === 'string' && src.chest) out.chest = src.chest;
  const cos = strList(src.cosmetics);
  if (cos.length) out.cosmetics = cos;
  return out;
}
const goldXp = (r) => ({ gold: nonNeg(r?.gold), xp: nonNeg(r?.xp) });

/** Hora UTC (ms) de una fecha «AAAA-MM-DD» o null. Pura. */
export function leagueEpochMs(epoch) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(epoch || ''));
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(t);
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? t : null;
}

/**
 * content.competitiveOnline normalizado (valores por defecto, ligas ordenadas con index y arte resuelto desde leagues.json).
 * Nunca lanza: con el contenido ausente o roto devuelve enabled: false y una sola liga, para que nada pinte «undefined».
 */
export function leagueConfig(content) {
  const src = isObj(content?.competitiveOnline) ? content.competitiveOnline : null;
  const art = (id) => content?.competitive?.ranksById?.[id] || (content?.competitive?.ranks || []).find?.((r) => r?.id === id) || null;
  const rawLeagues = (Array.isArray(src?.leagues) ? src.leagues : []).filter((l) => isObj(l) && typeof l.id === 'string' && l.id);
  const list = (rawLeagues.length ? rawLeagues : [DEFAULT_LEAGUE]).map((l) => ({ ...l, minPoints: pts(l.minPoints) })).sort((a, b) => a.minPoints - b.minPoints);
  list[0].minPoints = 0;
  const leagues = list.map((l, index) => {
    const a = art(l.artFrom || l.id) || {};
    return {
      id: l.id, index, name: typeof l.name === 'string' && l.name ? l.name : l.id,
      emoji: l.emoji || a.emoji || '🏆', emblem: l.emblem || a.emblem || null, color: l.color || a.color || '#90a4ae', accent: l.accent || a.accent || '#eceff1',
      minPoints: l.minPoints, win: nonNeg(l.win ?? 30), loss: nonNeg(Math.abs(Number(l.loss) || 0)), softResetTo: Math.min(l.minPoints, pts(l.softResetTo)),
      firstReward: cleanReward(l.firstReward), seasonReward: cleanReward(l.seasonReward),
    };
  });
  const se = isObj(src?.seasons) ? src.seasons : {};
  const lengthDays = Math.max(1, Math.min(366, int(se.lengthDays, 28) || 28));
  const names = strList(se.names);
  const mr = isObj(src?.matchRewards) ? src.matchRewards : {};
  const rk = isObj(src?.ranking) ? src.ranking : {};
  const need = int(src?.unlock?.onlineTrophies, 5000);
  return {
    enabled: !!src && rawLeagues.length > 0,
    name: typeof src?.name === 'string' && src.name ? src.name : 'Liga Online',
    unlock: { onlineTrophies: need > 0 ? need : 5000 },
    battle: { rulesFrom: typeof src?.battle?.rulesFrom === 'string' ? src.battle.rulesFrom : 'competitive', level: Math.max(1, Math.min(15, int(src?.battle?.level, 9) || 9)) },
    seasons: { lengthDays, lengthMs: lengthDays * LEAGUE_DAY_MS, epochMs: leagueEpochMs(se.epoch) ?? DEFAULT_EPOCH, names: names.length ? names : DEFAULT_SEASON_NAMES },
    leagues, leaguesById: Object.fromEntries(leagues.map((l) => [l.id, l])),
    protection: { lossCapPerDay: fin(src?.protection?.lossCapPerDay) ? nonNeg(src.protection.lossCapPerDay) : 40 },
    matchRewards: {
      win: goldXp(mr.win ?? DEFAULT_MATCH_REWARDS.win), winAfterCap: goldXp(mr.winAfterCap ?? DEFAULT_MATCH_REWARDS.winAfterCap),
      lose: goldXp(mr.lose ?? DEFAULT_MATCH_REWARDS.lose), draw: goldXp(mr.draw ?? DEFAULT_MATCH_REWARDS.draw),
      dailyRewardedWins: fin(mr.dailyRewardedWins) ? nonNeg(mr.dailyRewardedWins) : DEFAULT_MATCH_REWARDS.dailyRewardedWins,
    },
    ranking: { maxRows: Math.max(1, Math.min(200, int(rk.maxRows, 50) || 50)), refreshMinMs: Math.max(0, Number(rk.refreshMinSec ?? 3) || 0) * 1000 },
    texts: isObj(src?.texts) ? src.texts : {},
  };
}

// ---------------------------------------------------------------------------------------------- estado

const emptyTally = () => ({ battles: 0, wins: 0, losses: 0, draws: 0, bestPoints: 0, bestLeague: 0 });
function tally(x) {
  const s = isObj(x) ? x : {};
  return { ...s, battles: nonNeg(s.battles), wins: nonNeg(s.wins), losses: nonNeg(s.losses), draws: nonNeg(s.draws), bestPoints: pts(s.bestPoints), bestLeague: nonNeg(s.bestLeague, 99) };
}

export function defaultLeagueState() {
  return {
    version: LEAGUE_SCHEMA, unlocked: false, unlockedAt: null, celebrated: false, points: 0,
    season: { index: -1, ...emptyTally() }, lifetime: { ...emptyTally(), seasonsPlayed: 0 },
    reached: [], claimed: [], pendingSeasonReward: null, history: [], day: { n: 0, wins: 0, lost: 0 },
    pending: null, rooms: [], lastResult: null, pub: null,
  };
}

/** Normaliza (idempotente; conserva campos desconocidos; nunca borra premios cobrados). Devuelve un objeto NUEVO. */
export function normalizeLeagueState(s) {
  const src = isObj(s) ? s : {};
  const season = tally(src.season);
  season.index = fin(src.season?.index) ? Math.max(-1, int(src.season.index)) : -1;
  const lifetime = tally(src.lifetime);
  lifetime.seasonsPlayed = nonNeg(src.lifetime?.seasonsPlayed);
  const psr = Array.isArray(src.pendingSeasonReward) ? src.pendingSeasonReward : (isObj(src.pendingSeasonReward) ? [src.pendingSeasonReward] : []);
  const pending = isObj(src.pending) && typeof src.pending.room === 'string' && src.pending.room ? src.pending : null;
  const pub = isObj(src.pub) && typeof src.pub.code === 'string' && fin(src.pub.season) ? { ...src.pub, season: int(src.pub.season), p: pts(src.pub.p), at: Math.max(0, Number(src.pub.at) || 0) } : null;
  const day = isObj(src.day) ? src.day : {};
  return {
    ...src,
    version: LEAGUE_SCHEMA,
    unlocked: src.unlocked === true, unlockedAt: fin(src.unlockedAt) && Number(src.unlockedAt) > 0 ? Number(src.unlockedAt) : null, celebrated: src.celebrated === true,
    points: pts(src.points), season, lifetime,
    reached: strList(src.reached), claimed: strList(src.claimed),
    pendingSeasonReward: psr.filter(isObj).length ? psr.filter(isObj) : null,
    history: (Array.isArray(src.history) ? src.history : []).filter(isObj).slice(0, LEAGUE_HISTORY_MAX),
    day: { ...day, n: nonNeg(day.n), wins: nonNeg(day.wins), lost: nonNeg(day.lost) },
    pending, rooms: strList(src.rooms).slice(-LEAGUE_ROOMS_MAX),
    lastResult: isObj(src.lastResult) ? src.lastResult : null, pub,
  };
}

// ---------------------------------------------------------------------------------------------- desbloqueo

/** Récord de copas Online que cuenta para desbloquear: el mayor de los dos (Clásico Online o Touchdown Online). */
export function onlineBestTrophies(save) {
  const r = save?.online?.roads;
  const b = (m) => Math.max(nonNeg(r?.[m]?.best), nonNeg(r?.[m]?.trophies));
  return Math.max(b('classic'), b('touchdown'));
}

/** → { best, bestClassic, bestTouchdown, need, left, pct, unlocked } (unlocked = ya guardado, o récord ≥ umbral). */
export function leagueUnlockProgress(cfg, save) {
  const r = save?.online?.roads;
  const b = (m) => Math.max(nonNeg(r?.[m]?.best), nonNeg(r?.[m]?.trophies));
  const bestClassic = b('classic'); const bestTouchdown = b('touchdown');
  const best = Math.max(bestClassic, bestTouchdown);
  const need = cfg.unlock.onlineTrophies;
  const unlocked = save?.onlineLeague?.unlocked === true || best >= need;
  return { best, bestClassic, bestTouchdown, need, left: unlocked ? 0 : Math.max(0, need - best), pct: unlocked ? 100 : Math.max(0, Math.min(100, Math.floor((best / need) * 100))), unlocked };
}

// ---------------------------------------------------------------------------------------------- ligas y temporada

/** Liga de esos puntos (la más alta cuyo mínimo se alcanza). */
export function leagueFor(cfg, points) {
  const p = pts(points);
  let out = cfg.leagues[0];
  for (const l of cfg.leagues) if (p >= l.minPoints) out = l;
  return out;
}

/** → { league, next, from, to, pct, toGo, points } (next null y pct 100 en la última liga). */
export function leagueProgress(cfg, points) {
  const p = pts(points);
  const league = leagueFor(cfg, p);
  const next = cfg.leagues[league.index + 1] || null;
  if (!next) return { league, next: null, from: league.minPoints, to: league.minPoints, pct: 100, toGo: 0, points: p };
  const span = Math.max(1, next.minPoints - league.minPoints);
  return { league, next, from: league.minPoints, to: next.minPoints, pct: Math.max(0, Math.min(100, Math.floor(((p - league.minPoints) / span) * 100))), toGo: next.minPoints - p, points: p };
}

/** Día UTC (entero) de una hora en ms. */
/**
 * ¿Hay que poner a 0 los contadores diarios? Sí al pasar a un día posterior, y también si el día guardado está MÁS de un día
 * por delante del actual (quedó en el futuro por un reloj adelantado). Un día hacia atrás no los reinicia (no se regala nada
 * con un pequeño desajuste de reloj). Puro.
 */
export function leagueDayChanged(stored, today) { const a = Number(stored) || 0; const b = Number(today) || 0; return b > a || b < a - 1; }
export function leagueDay(nowMs) { return Math.max(0, Math.floor((Number(nowMs) || 0) / LEAGUE_DAY_MS)); }

/** Índice de temporada de una hora del servidor (≥ 0). */
export function leagueSeasonIndex(cfg, nowMs) {
  return Math.max(0, Math.floor(((Number(nowMs) || 0) - cfg.seasons.epochMs) / cfg.seasons.lengthMs));
}
export function leagueSeasonName(cfg, index) {
  const names = cfg.seasons.names;
  return names[((int(index) % names.length) + names.length) % names.length];
}

/** → { index, name, lengthDays, daysLeft, startMs, endMs }. minIndex = temporada guardada (el reloj nunca va hacia atrás). */
export function leagueSeasonInfo(cfg, nowMs, { minIndex = 0 } = {}) {
  const index = Math.max(leagueSeasonIndex(cfg, nowMs), int(minIndex));
  const startMs = cfg.seasons.epochMs + index * cfg.seasons.lengthMs;
  const endMs = startMs + cfg.seasons.lengthMs;
  const daysLeft = Math.max(1, Math.min(cfg.seasons.lengthDays, Math.ceil((endMs - (Number(nowMs) || 0)) / LEAGUE_DAY_MS)));
  return { index, name: leagueSeasonName(cfg, index), lengthDays: cfg.seasons.lengthDays, daysLeft, startMs, endMs };
}

/** Puntos al empezar la temporada siguiente: como mucho el «softResetTo» de su liga (nunca suben). */
export function leagueSoftReset(cfg, points) {
  const p = pts(points);
  return Math.min(p, leagueFor(cfg, p).softResetTo);
}

/** Ligas alcanzadas alguna vez: las guardadas y las que dan los puntos (la primera, siempre). */
function reachedIds(cfg, s) {
  const top = Math.max(s.points, s.lifetime.bestPoints);
  const set = new Set(s.reached);
  for (const l of cfg.leagues) if (top >= l.minPoints) set.add(l.id);
  return set;
}

/**
 * Cambio de temporada. Idempotente (mismo índice o uno menor: nada). Solo se cierra la última temporada JUGADA
 * (battles > 0): entrada de historial + premio pendiente (se ACUMULA con los anteriores sin reclamar) + bajada de puntos.
 * → { state, changed, closed: entrada | null }
 */
export function rolloverLeagueSeason(cfg, state, nowIndex) {
  const s = normalizeLeagueState(state);
  const idx = int(nowIndex, -1);
  if (!(idx >= 0) || idx <= s.season.index) return { state: s, changed: false, closed: null };
  let closed = null;
  if (s.season.index >= 0 && s.season.battles > 0) {
    const best = cfg.leagues[Math.min(s.season.bestLeague, cfg.leagues.length - 1)] || cfg.leagues[0];
    const after = leagueSoftReset(cfg, s.points);
    closed = {
      seasonIndex: s.season.index, seasonName: leagueSeasonName(cfg, s.season.index), leagueId: best.id, leagueName: best.name,
      bestPoints: s.season.bestPoints, pointsBefore: s.points, pointsAfter: after,
      battles: s.season.battles, wins: s.season.wins, losses: s.season.losses, draws: s.season.draws,
    };
    const rw = best.seasonReward || {};
    const reward = { seasonIndex: closed.seasonIndex, seasonName: closed.seasonName, leagueId: best.id, gold: nonNeg(rw.gold), gems: nonNeg(rw.gems), chest: rw.chest || null };
    s.pendingSeasonReward = [...(s.pendingSeasonReward || []), reward];
    s.history = [closed, ...s.history].slice(0, LEAGUE_HISTORY_MAX);
    s.lifetime = { ...s.lifetime, seasonsPlayed: s.lifetime.seasonsPlayed + 1 };
    s.points = after;
  }
  s.season = { index: idx, ...emptyTally(), bestPoints: s.points, bestLeague: leagueFor(cfg, s.points).index };
  return { state: s, changed: true, closed };
}

// ---------------------------------------------------------------------------------------------- resultado de una partida

const neutralOutcome = (cfg, s, o, extra = {}) => {
  const lg = leagueFor(cfg, s.points);
  return { result: o?.result === 'win' || o?.result === 'lose' ? o.result : 'draw', before: s.points, after: s.points, delta: 0, leagueBefore: lg.id, leagueAfter: lg.id,
    leagueUp: false, leagueDown: false, protectedBy: null, newLeagues: [], reward: { gold: 0, xp: 0, capped: false }, winsToday: s.day.wins,
    abandoned: !!o?.abandoned, room: typeof o?.room === 'string' ? o.room : null, at: Number(o?.now) || 0, seasonClosed: null, ...extra };
};

/**
 * Resultado de UNA partida por liga. Pura (no muta `state`).
 * o = { result: 'win'|'lose'|'draw', room: string, opp?: uid, now: ms del servidor, abandoned?: bool, trusted?: bool }
 * Si o.room ya está en state.rooms → { state (sin cambios), outcome (el guardado de esa sala, o uno neutro), duplicate: true }.
 * → { state, duplicate: false, outcome: { result, before, after, delta, leagueBefore, leagueAfter, leagueUp, leagueDown,
 *      protectedBy: 'league' | 'cap' | null, newLeagues: [ids alcanzados por primera vez], reward: { gold, xp, capped },
 *      winsToday, abandoned, room, at, seasonClosed: entrada | null } }
 * Reglas: victoria +liga.win; derrota −liga.loss (0 en ligas con loss 0 ⇒ protectedBy 'league'), recortada por
 * protection.lossCapPerDay (día UTC ⇒ 'cap') y nunca por debajo de 0; empate 0. Premio según matchRewards y el contador diario
 * (solo cuenta victorias; abandoned ⇒ sin premio). Si la temporada ha cambiado, primero se cierra (la partida cuenta en la nueva).
 */
export function applyLeagueResult(cfg, state, o = {}) {
  let s = normalizeLeagueState(state);
  const room = typeof o.room === 'string' && o.room ? o.room : null;
  const result = o.result === 'win' || o.result === 'lose' ? o.result : 'draw';
  if (room && s.rooms.includes(room)) {
    const saved = s.lastResult?.room === room ? s.lastResult : neutralOutcome(cfg, s, { ...o, result });
    return { state: s, outcome: { ...saved, duplicate: true }, duplicate: true };
  }
  const now = Number(o.now) > 0 ? Number(o.now) : 0;
  // o.trusted === false: `now` no viene del servidor (p. ej. un abandono liquidado al arrancar, sin sesión). Entonces NO se
  // cambia de temporada si ya hay una guardada: un reloj del dispositivo adelantado no puede cerrar temporadas ni dejar la
  // partida guardada en una temporada futura (su fila del ranking sería rechazada hasta entonces).
  const keepSeason = o.trusted === false && s.season.index >= 0;
  const roll = rolloverLeagueSeason(cfg, s, now > 0 && !keepSeason ? Math.max(leagueSeasonIndex(cfg, now), s.season.index, 0) : Math.max(s.season.index, 0));
  s = roll.state;
  // El día de los contadores diarios tampoco se mueve con una hora que no es de fiar (un reloj adelantado los dejaría
  // «congelados» en una fecha futura). Y si aun así hubiera quedado adelantado, la hora del servidor lo corrige
  // (leagueDayChanged).
  const d = now > 0 && !(o.trusted === false && s.day.n > 0) ? leagueDay(now) : s.day.n;
  if (leagueDayChanged(s.day.n, d)) s.day = { n: d, wins: 0, lost: 0 };
  const reachedBefore = reachedIds(cfg, s);
  const before = s.points;
  const lb = leagueFor(cfg, before);
  let delta = 0; let protectedBy = null;
  if (result === 'win') delta = lb.win;
  else if (result === 'lose') {
    if (lb.loss <= 0) protectedBy = 'league';
    else {
      const room4 = Math.max(0, cfg.protection.lossCapPerDay - s.day.lost);
      const lost = Math.min(lb.loss, room4, before);
      if (room4 < lb.loss) protectedBy = 'cap';
      delta = -lost;
      s.day = { ...s.day, lost: s.day.lost + lost };
    }
  }
  const after = pts(before + delta);
  delta = after - before;
  const la = leagueFor(cfg, after);
  s.points = after;
  // Estadísticas de la temporada y de siempre.
  const bump = (t) => ({ ...t, battles: t.battles + 1, wins: t.wins + (result === 'win' ? 1 : 0), losses: t.losses + (result === 'lose' ? 1 : 0), draws: t.draws + (result === 'draw' ? 1 : 0),
    bestPoints: Math.max(t.bestPoints, after), bestLeague: Math.max(t.bestLeague, la.index) });
  s.season = bump(s.season);
  s.lifetime = bump(s.lifetime);
  const reachedAfter = reachedIds(cfg, s);
  const newLeagues = cfg.leagues.filter((l) => reachedAfter.has(l.id) && !reachedBefore.has(l.id)).map((l) => l.id);
  s.reached = cfg.leagues.filter((l) => reachedAfter.has(l.id)).map((l) => l.id).concat(s.reached.filter((id) => !cfg.leaguesById[id]));
  // Premio de la partida (con límite diario de victorias premiadas).
  const mr = cfg.matchRewards;
  let reward = { gold: 0, xp: 0, capped: false };
  if (!o.abandoned) {
    if (result === 'win') {
      if (s.day.wins < mr.dailyRewardedWins) { reward = { ...mr.win, capped: false }; s.day = { ...s.day, wins: s.day.wins + 1 }; }
      else reward = { ...mr.winAfterCap, capped: true };
    } else if (result === 'lose') reward = { ...mr.lose, capped: false };
    else reward = { ...mr.draw, capped: false };
  }
  const outcome = {
    result, before, after, delta, leagueBefore: lb.id, leagueAfter: la.id, leagueUp: la.index > lb.index, leagueDown: la.index < lb.index,
    protectedBy, newLeagues, reward, winsToday: s.day.wins, abandoned: !!o.abandoned, room, at: now, seasonClosed: roll.closed,
  };
  if (room) s.rooms = [...s.rooms, room].slice(-LEAGUE_ROOMS_MAX);
  if (s.pending && (!room || s.pending.room === room)) s.pending = null;
  s.lastResult = outcome;
  return { state: s, outcome, duplicate: false };
}

/** Marca la partida por liga empezada (informativo: la liquidación del abandono usa save.online.pending). Pura. */
export function markLeagueBattle(state, { room, opp = null, at = 0 } = {}) {
  const s = normalizeLeagueState(state);
  if (typeof room !== 'string' || !room || s.rooms.includes(room)) return s;
  s.pending = { room, opp: typeof opp === 'string' && opp ? opp : null, at: Number(at) || 0 };
  return s;
}

// ---------------------------------------------------------------------------------------------- premios

function claimError(code) { const e = new Error(`premio de liga: ${code}`); e.code = code; return e; }

/** Premio de primera vez de una liga (una sola vez). → { state, league } o lanza Error con .code 'unknown'|'locked'|'claimed'. */
export function claimLeagueFirstReward(cfg, state, leagueId) {
  const s = normalizeLeagueState(state);
  const league = cfg.leaguesById[leagueId];
  if (!league) throw claimError('unknown');
  if (s.claimed.includes(league.id)) throw claimError('claimed');
  if (!reachedIds(cfg, s).has(league.id)) throw claimError('locked');
  s.claimed = [...s.claimed, league.id];
  if (!s.reached.includes(league.id)) s.reached = [...s.reached, league.id];
  return { state: s, league };
}

/** Premio(s) de temporada pendientes (se dan todos). → { state, rewards: [{ seasonIndex, seasonName, leagueId, gold, gems, chest }] } */
export function claimLeagueSeasonReward(state) {
  const s = normalizeLeagueState(state);
  const rewards = s.pendingSeasonReward || [];
  s.pendingSeasonReward = null;
  return { state: s, rewards };
}

/**
 * Para la pantalla de premios. → { first: [{ league, reached, claimed, claimable }], season: { rewards, gold, gems, chests } | null
 * (pendiente de reclamar), current: { league, reward } | null (lo que tocaría si la temporada acabara hoy), count }.
 */
export function leagueRewardsState(cfg, state) {
  const s = normalizeLeagueState(state);
  const reached = reachedIds(cfg, s);
  const first = cfg.leagues.map((league) => {
    const r = reached.has(league.id); const c = s.claimed.includes(league.id);
    return { league, reached: r, claimed: c, claimable: r && !c };
  });
  const pend = s.pendingSeasonReward || [];
  const season = pend.length ? { rewards: pend, gold: pend.reduce((n, r) => n + nonNeg(r.gold), 0), gems: pend.reduce((n, r) => n + nonNeg(r.gems), 0), chests: pend.map((r) => r.chest).filter(Boolean) } : null;
  const bl = cfg.leagues[Math.min(s.season.bestLeague, cfg.leagues.length - 1)] || cfg.leagues[0];
  const current = s.season.index >= 0 && s.season.battles > 0 ? { league: bl, reward: bl.seasonReward } : null;
  return { first, season, current, count: first.filter((f) => f.claimable).length + (season ? 1 : 0) };
}

// ---------------------------------------------------------------------------------------------- ranking de la clase

const AVATAR_RE = /^[A-Za-z0-9_.-]{1,60}$/;
const cleanNick = (n) => (typeof n === 'string' ? n.replace(/\s+/g, ' ').trim().slice(0, 12) : '');

/** Mi fila tal como debe publicarse ({ n, a?, p, l, w, g, s }), o null si no he jugado esta temporada (o no hay apodo). */
export function leagueRow(cfg, state, { nick, avatar = null } = {}) {
  const s = normalizeLeagueState(state);
  const n = cleanNick(nick);
  if (s.season.index < 0 || s.season.battles <= 0 || n.length < 2) return null;
  const row = { n, p: s.points, l: leagueFor(cfg, s.points).index, w: Math.min(s.season.wins, s.season.battles), g: s.season.battles, s: s.season.index };
  if (typeof avatar === 'string' && AVATAR_RE.test(avatar)) row.a = avatar;
  return row;
}

/**
 * Puntos que las reglas aceptarían AHORA dado lo último publicado (misma fórmula que tools/rules/league.mjs): sin fila
 * anterior, hasta startMax; con ella, prev.p + gain + gain por cada perMs transcurrido. Bajar siempre se puede.
 * marginMs: colchón por si el reloj del servidor va algo por detrás del nuestro. prev = { p, at } | null.
 */
export function publishablePoints(row, prev, nowMs, limits = LEAGUE_PUBLISH_LIMITS, marginMs = 1500) {
  const want = Math.min(pts(row?.p), limits.pointsMax);
  if (!prev || !fin(prev.p)) return Math.min(want, limits.startMax);
  const elapsed = Math.max(0, (Number(nowMs) || 0) - (Number(prev.at) || 0) - marginMs);
  const cap = Math.floor(pts(prev.p) + limits.gain + (elapsed * limits.gain) / limits.perMs);
  return Math.max(0, Math.min(want, cap));
}

/**
 * Filas para pintar. node = valor de leagueRank/$code/s$season; mine = leagueRow local (manda sobre lo publicado).
 * Descarta filas mal formadas (o de otra temporada); ordena por puntos, victorias y apodo; los empatados a puntos comparten
 * puesto. → { rows: [{ uid, nick, avatar, points, league, wins, games, pos, isMe }] (≤ maxRows, + la mía si queda fuera), me, total }
 */
export function leagueRankingRows(cfg, node, { uid = null, mine = null, season = null } = {}) {
  const all = [];
  const add = (id, r, isMe) => {
    if (!isObj(r)) return;
    const nick = cleanNick(r.n);
    if (nick.length < 2 || !fin(r.p) || Number(r.p) < 0 || Number(r.p) > LEAGUE_POINTS_MAX) return;
    if (season != null && fin(r.s) && int(r.s) !== int(season)) return;
    const points = pts(r.p);
    const games = nonNeg(r.g);
    if (games < 1) return;
    all.push({ uid: id, nick, avatar: typeof r.a === 'string' && AVATAR_RE.test(r.a) ? r.a : null, points, league: leagueFor(cfg, points), wins: Math.min(nonNeg(r.w), games), games, pos: 0, isMe: !!isMe });
  };
  for (const [id, r] of Object.entries(isObj(node) ? node : {})) {
    if (uid && id === uid) { if (!mine) add(id, r, true); continue; }
    add(id, r, false);
  }
  if (mine) add(uid || 'me', mine, true);
  all.sort((a, b) => b.points - a.points || b.wins - a.wins || a.nick.localeCompare(b.nick, 'es') || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
  all.forEach((r, i) => { r.pos = i > 0 && all[i - 1].points === r.points ? all[i - 1].pos : i + 1; });
  const me = all.find((r) => r.isMe) || null;
  const rows = all.slice(0, cfg.ranking.maxRows);
  if (me && !rows.includes(me)) rows.push(me);
  return { rows, me, total: all.length };
}

// ---------------------------------------------------------------------------------------------- textos puros

/** Línea de resultados: «🏆 Liga Online: +30 puntos → Oro (380 pts).» y variantes (SPEC §3.5). Nunca «null»/«undefined». */
export function leagueResultLine(cfg, outcome) {
  const name = cfg.name;
  if (!outcome) return `🏆 ${name}`;
  const la = cfg.leaguesById[outcome.leagueAfter] || leagueFor(cfg, outcome.after);
  const tail = `→ ${la.name} (${fmtLeagueN(outcome.after)} pts).`;
  const n = Math.abs(Number(outcome.delta) || 0);
  const unit = n === 1 ? 'punto' : 'puntos';
  if (outcome.delta > 0) {
    if (outcome.leagueUp) return `🏆 ${name}: +${fmtLeagueN(n)} ${unit}. ¡Subes a ${la.name}!${(outcome.newLeagues || []).length ? ' 🎁 Tienes un premio por reclamar.' : ''}`;
    return `🏆 ${name}: +${fmtLeagueN(n)} ${unit} ${tail}`;
  }
  if (outcome.delta < 0) return `🏆 ${name}: −${fmtLeagueN(n)} ${unit} ${tail}${outcome.leagueDown ? ` Bajas a ${la.name}.` : ''}`;
  if (outcome.result === 'lose' && outcome.protectedBy === 'league') return `🏆 ${name}: 0 puntos. ${cfg.texts.protectedLeague || '🛡️ En las primeras ligas no se pierden puntos.'}`;
  if (outcome.result === 'lose' && outcome.protectedBy === 'cap') return `🏆 ${name}: 0 puntos. ${cfg.texts.protectedCap || '¡Por hoy ya no pierdes más puntos! Mañana más y mejor.'}`;
  return `🏆 ${name}: 0 puntos ${tail}`;
}

/** «Liga Online: 12 victorias · 7 derrotas · mejor liga: Oro» (perfil). */
export function leagueStatsLine(cfg, state) {
  const s = normalizeLeagueState(state);
  const t = s.lifetime;
  const v = (n, one, many) => `${fmtLeagueN(n)} ${n === 1 ? one : many}`;
  const best = cfg.leagues[Math.min(t.bestLeague, cfg.leagues.length - 1)] || cfg.leagues[0];
  return `${cfg.name}: ${v(t.wins, 'victoria', 'victorias')} · ${v(t.losses, 'derrota', 'derrotas')}${t.draws ? ` · ${v(t.draws, 'empate', 'empates')}` : ''}${t.battles ? ` · mejor liga: ${best.name}` : ''}`;
}

/** «¡Último día!» | «Quedan N días». */
export function leagueDaysLeftText(n) {
  const d = Math.max(1, int(n, 1));
  return d <= 1 ? '¡Último día!' : `Quedan ${d} días`;
}

/** Texto del candado: «3.200 / 5.000 copas Online». */
export function leagueLockText(progress) {
  return `${fmtLeagueN(progress?.best)} / ${fmtLeagueN(progress?.need)} copas Online`;
}
