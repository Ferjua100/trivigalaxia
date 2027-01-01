// Online (design/online/ARCHITECTURE.md §11): lo que el juego guarda de las partidas en directo contra compañeros.
// save.online = { nick, classCode, stats: { classic: {wins, losses, draws}, touchdown: {...} }, friendly: { classic, touchdown },
//                 history: [...20], pending, roads }
//   roads = Caminos Online (copas Online Clásico / Touchdown y premios cobrados): ver onlineRoad.js (3.2, migración 13 → 14).
//   pending = partida online empezada y no terminada { mode, room, classCode, rivalNick, at, friendly?, war?, ev?, evId?, league? }
//   (ev = clave del desafío online de un evento y evId = id del evento; recargar = derrota
//   online, salvo que vuelva a la partida antes de que pase el tiempo de desconexión).
//   friendly = estadísticas de las partidas AMISTOSAS (sin trofeos), aparte: las de «stats» (con trofeos) no cambian con ellas.
//   En el historial, las amistosas llevan friendly: true.
//   ELECCIÓN (design/draft): siempre amistosa. Cuenta en online.friendly y su línea del historial lleva friendly + draft
//   (chip 🃏 «Elección»); pending.draft = true. Campos opcionales: sin migración.
//   COMPETITIVO ONLINE (design/competitive_online): league = 1 (por liga) | 2 (amistosa de Competitivo). Por liga: solo su
//   línea en el historial ({ league: true }); sus puntos y estadísticas van en save.onlineLeague (ctx.onlineLeague) y NO toca
//   las copas Online ni online.stats. Amistosa de Competitivo: cuenta en online.friendly.classic y su línea lleva
//   { friendly: true, league: true }. pending.league = 1 | 2. Campos opcionales: sin migración.
//   2 VS 2 (design/two_v_two): solo su línea en el historial ({ duo: true, mate, rivalNick: 'Sara y Hugo' }); sus copas y
//   estadísticas van en save.duo (ctx.duo) y NO toca las copas Online, online.stats ni online.friendly. pending.duo = true
//   (con mate y rivals). Campos opcionales: sin migración.
// Puro salvo las funciones que reciben ctx (usan ctx.store). Nada de esto sale del dispositivo: el servidor solo ve el apodo
// (y, en la presencia y la sala, las copas Online de la modalidad elegida).
import { normalizeOnlineRoads, applyOnlineRoadResult, onlineTrophyRules } from './onlineRoad.js';

export const ONLINE_MODES = ['classic', 'touchdown'];
export const ONLINE_HISTORY_MAX = 20;

const emptyStats = () => ({ wins: 0, losses: 0, draws: 0 });

/** Estado online normalizado (idempotente; nunca borra datos). */
export function normalizeOnline(o) {
  const src = o && typeof o === 'object' ? o : {};
  const stats = src.stats && typeof src.stats === 'object' ? src.stats : {};
  const friendly = src.friendly && typeof src.friendly === 'object' ? src.friendly : {};
  const fix = (s) => {
    const x = s && typeof s === 'object' ? s : {};
    const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
    return { ...x, wins: n(x.wins), losses: n(x.losses), draws: n(x.draws) };
  };
  return {
    ...src,
    nick: typeof src.nick === 'string' ? src.nick : null,
    classCode: typeof src.classCode === 'string' ? src.classCode : null,
    stats: { ...stats, classic: fix(stats.classic || emptyStats()), touchdown: fix(stats.touchdown || emptyStats()) },
    friendly: { ...friendly, classic: fix(friendly.classic || emptyStats()), touchdown: fix(friendly.touchdown || emptyStats()) },
    history: Array.isArray(src.history) ? src.history.slice(0, ONLINE_HISTORY_MAX) : [],
    pending: src.pending && typeof src.pending === 'object' ? src.pending : null,
    roads: normalizeOnlineRoads(src.roads),
  };
}

export function defaultOnlineState() { return normalizeOnline({}); }

/**
 * Aplica un resultado online a save.online (muta y devuelve el estado). result: 'win' | 'lose' | 'draw'.
 * friendly: partida Amistosa → cuenta en online.friendly (las estadísticas con trofeos no cambian) y el historial lo marca.
 * draft: partida de Elección → siempre amistosa (aunque friendly no llegue) y el historial la marca con draft: true.
 */
export function applyOnlineResult(online, { mode, result, rivalNick = null, reason = null, at = Date.now(), friendly = false, war = false, ev = false, draft = false, league = 0, duo = null } = {}) {
  const o = normalizeOnline(online);
  // 2 vs 2: solo la línea del historial (nunca en salas de guerra, desafío, liga, Elección ni amistosas).
  if (duo) {
    const names = (Array.isArray(duo.rivals) ? duo.rivals : []).filter((x) => typeof x === 'string' && x).map((x) => x.slice(0, 12)).slice(0, 2);
    o.history.unshift({ mode: 'classic', duo: true, rivalNick: names.length ? names.join(' y ') : (rivalNick ? String(rivalNick).slice(0, 27) : null),
      ...(typeof duo.mate === 'string' && duo.mate ? { mate: duo.mate.slice(0, 12) } : {}), result: result === 'win' || result === 'lose' ? result : 'draw', ...(reason ? { reason: String(reason) } : {}), at });
    if (o.history.length > ONLINE_HISTORY_MAX) o.history.length = ONLINE_HISTORY_MAX;
    o.pending = null;
    return o;
  }
  if (draft && !war && !ev) friendly = true;
  // Competitivo Online (nunca en salas de guerra o desafío): siempre clásica. 1 = por liga (solo historial); 2 = amistosa.
  const lg = !war && !ev && (league === 1 || league === 2) ? league : 0;
  if (lg) { draft = false; friendly = lg === 2; }
  const m = lg ? 'classic' : (mode === 'touchdown' ? 'touchdown' : 'classic');
  // Batalla de guerra de clanes: solo su línea en el historial (sus estadísticas van en save.clanWar.stats).
  // Partida del desafío online de un evento: igual, solo su línea (su progreso va en save.events, ctx.eventChallenge).
  if (!war && !ev && lg !== 1) {
    const st = friendly ? o.friendly[m] : o.stats[m];
    if (result === 'win') st.wins++;
    else if (result === 'lose') st.losses++;
    else st.draws++;
  }
  o.history.unshift({ mode: m, rivalNick: rivalNick ? String(rivalNick).slice(0, 12) : null, result: result === 'win' || result === 'lose' ? result : 'draw',
    ...(reason ? { reason: String(reason) } : {}), ...(friendly && !war && !ev ? { friendly: true } : {}), ...(draft && !war && !ev ? { draft: true } : {}), ...(war ? { war: true } : {}), ...(ev && !war ? { ev: true } : {}), ...(lg ? { league: true } : {}), at });
  if (o.history.length > ONLINE_HISTORY_MAX) o.history.length = ONLINE_HISTORY_MAX;
  o.pending = null;
  return o;
}

/** Totales de las dos modalidades. */
export function onlineTotals(online) {
  const o = normalizeOnline(online);
  const a = o.stats.classic; const b = o.stats.touchdown;
  return { wins: a.wins + b.wins, losses: a.losses + b.losses, draws: a.draws + b.draws };
}

/** Línea de texto «Contra compañeros: X victorias · Y derrotas» (de una modalidad o de las dos). */
export function onlineStatsLine(online, mode = null) {
  const o = normalizeOnline(online);
  const s = mode ? o.stats[mode === 'touchdown' ? 'touchdown' : 'classic'] : onlineTotals(o);
  const v = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  return `Contra compañeros: ${v(s.wins, 'victoria', 'victorias')} · ${v(s.losses, 'derrota', 'derrotas')}${s.draws ? ` · ${v(s.draws, 'empate', 'empates')}` : ''}`;
}

/** Línea «Amistosas: X victorias · Y derrotas» (de una modalidad o de las dos). Puro. */
export function friendlyStatsLine(online, mode = null) {
  const o = normalizeOnline(online);
  const f = o.friendly;
  const s = mode ? f[mode === 'touchdown' ? 'touchdown' : 'classic']
    : { wins: f.classic.wins + f.touchdown.wins, losses: f.classic.losses + f.touchdown.losses, draws: f.classic.draws + f.touchdown.draws };
  const v = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  return `Amistosas: ${v(s.wins, 'victoria', 'victorias')} · ${v(s.losses, 'derrota', 'derrotas')}${s.draws ? ` · ${v(s.draws, 'empate', 'empates')}` : ''}`;
}

/** ¿Ha jugado alguna amistosa (de una modalidad o de las dos)? Puro. */
export function hasFriendlyGames(online, mode = null) {
  const f = normalizeOnline(online).friendly;
  const t = (x) => x.wins + x.losses + x.draws;
  return mode ? t(f[mode === 'touchdown' ? 'touchdown' : 'classic']) > 0 : t(f.classic) + t(f.touchdown) > 0;
}

/**
 * Lo que da una partida online según su tipo (puro). Amistosa: NADA (ni copas Online, ni cofres, oro, experiencia, cartas,
 * misiones o logros, ni Ronda de premio): solo su línea en el historial y las estadísticas de amistosas. Con copas: premios de
 * la partida de siempre y copas Online de la modalidad (onlineRoad); desde la 3.2 NUNCA trofeos clásicos ni Touchdown (ni
 * estadísticas de la Subida de trofeos): `trophies` y `abandonPenalty` se refieren a las copas Online.
 */
export function onlineMatchStakes(friendly, { war = false, ev = false, league = 0, duo = false } = {}) {
  // 2 VS 2: ni copas Online, ni premios de processBattleResult, ni Ronda de premio, ni penalización de copas Online por
  // abandonar. Sus copas 2 vs 2, su oro y su experiencia los da ctx.duo (una vez por sala).
  if (duo && !war && !ev) return { trophies: false, onlineRoad: false, rewards: false, ladderStats: false, prizeRound: false, abandonPenalty: false, history: true, statsKey: null, duo: true };
  // Competitivo Online POR LIGA: ni copas Online, ni premios de las tablas battle_*, ni Ronda de premio, ni penalización de
  // copas por abandonar. Sus puntos de liga y sus premios propios los da ctx.onlineLeague (una vez por sala).
  if (!war && !ev && league === 1) return { trophies: false, onlineRoad: false, rewards: false, ladderStats: false, prizeRound: false, abandonPenalty: false, history: true, statsKey: null, league: true };
  // Amistosa de Competitivo: lo de cualquier amistosa (nada salvo su línea y las estadísticas de amistosas).
  if (!war && !ev && league === 2) friendly = true;
  // Guerra de clanes: no cambia NINGÚN trofeo ni copa (ni abandono con copas, ni Ronda de premio); da el oro y la
  // experiencia de una partida online normal y su línea en el historial. Los puntos de guerra van aparte (ctx.clanWar).
  if (war) return { trophies: false, onlineRoad: false, rewards: true, ladderStats: false, prizeRound: false, abandonPenalty: false, history: true, statsKey: null, war: true };
  // Desafío online de un evento: tampoco cambia ningún trofeo ni copa (ni penalización de copas por abandonar: el abandono
  // es una derrota del desafío); da el oro y la experiencia de una partida online normal. El progreso va en ctx.eventChallenge.
  if (ev) return { trophies: false, onlineRoad: false, rewards: true, ladderStats: false, prizeRound: false, abandonPenalty: false, history: true, statsKey: null, ev: true };
  const f = !!friendly;
  return { trophies: !f, onlineRoad: !f, rewards: !f, ladderStats: false, prizeRound: !f, abandonPenalty: !f, history: true, statsKey: f ? 'friendly' : 'stats' };
}

/** «Premios» de una amistosa: todo a cero (las pantallas de resultados lo enseñan como «sin trofeos»). Puro. */
export function friendlyGranted() {
  return { gold: 0, gems: 0, xp: 0, cards: [], chests: [], items: [], trophyDelta: 0, newArenas: [], newStadiums: [], cosmetics: [], friendly: true };
}

/**
 * Parámetros de la pantalla Online para «⚔️ Otra amistosa» (mismo rival y modalidad; vuelve a la sala o al clan, según de
 * dónde salió la partida). online = params.online de los resultados. → params | null (sin rival conocido). Puro.
 */
export function friendlyAgainParams(online) {
  const r = online?.rival;
  // «⚔️ Otra amistosa» de Competitivo: el mismo reto amistoso de Competitivo (league 2).
  if (online?.league === 2 && r?.uid) {
    return { direct: { kind: 'challenge', origin: 'lobby', mode: 'classic', league: 2, rival: { uid: r.uid, nick: r.nick || null, avatar: r.avatar || null, code: r.code || null } } };
  }
  if (online?.league === 1) return null;
  if (!(online?.friendly || online?.draft) || !r?.uid) return null;
  // «🃏 Otra Elección»: el mismo reto, de Elección.
  return { direct: { kind: 'challenge', origin: online.origin === 'clan' ? 'clan' : 'lobby', mode: online.mode === 'touchdown' ? 'touchdown' : 'classic',
    ...(online.draft ? { draft: true } : {}),
    rival: { uid: r.uid, nick: r.nick || null, avatar: r.avatar || null, code: r.code || null } } };
}

// ---------------------------------------------------------------- con ctx (store)

export function getOnline(ctx) { return normalizeOnline(ctx?.store?.get?.()?.online); }

export function recordOnlineResult(ctx, info) {
  let out = null;
  ctx.store.update((s) => { s.online = applyOnlineResult(s.online, info); out = s.online; });
  try { ctx.store.saveNow?.(); } catch { /* nada */ }
  if (info.duo) { try { ctx.bus?.emit?.('online:ended', { mode: 'classic', result: info.result, friendly: false, duo: true }); } catch { /* nada */ } return out; }
  const lg = !info.war && !info.ev && (info.league === 1 || info.league === 2) ? info.league : 0;
  try { ctx.bus?.emit?.('online:ended', { mode: lg ? 'classic' : info.mode, result: info.result, friendly: lg ? lg === 2 : (!!info.friendly || !!info.draft), ...(info.draft && !lg ? { draft: true } : {}), ...(info.war ? { war: true } : {}), ...(info.ev ? { ev: true } : {}), ...(lg ? { league: lg } : {}) }); } catch { /* nada */ }
  return out;
}

export function markOnlinePending(ctx, pending) {
  ctx.store.update((s) => { s.online = normalizeOnline(s.online); s.online.pending = { ...pending, at: pending.at ?? Date.now() }; });
  try { ctx.store.saveNow?.(); } catch { /* nada */ }
}

export function clearOnlinePending(ctx) {
  ctx.store.update((s) => { if (s.online) s.online.pending = null; });
  try { ctx.store.saveNow?.(); } catch { /* nada */ }
}

/** ¿Partida online a medias a la que aún se puede volver (menos de windowMs desde la última señal)? */
export function freshOnlinePending(save, windowMs = 20000, now = Date.now()) {
  const p = save?.online?.pending;
  if (!p || !p.room || !p.classCode) return null;
  return now - (Number(p.at) || 0) <= windowMs ? p : null;
}

/**
 * Copas Online por abandonar (recarga, cierre o conexión perdida) una partida online con copas: −loss en ESA modalidad, con
 * la misma protección por debajo de protectionBelow. Usa ctx.onlineRoad si existe (emite onlineRoad:trophies); si no, lo
 * aplica directamente sobre save.online.roads. → { mode, before, after, delta, protected }
 */
export function penalizeOnlineAbandon(ctx, mode, now = null) {
  const m = mode === 'touchdown' ? 'touchdown' : 'classic';
  if (ctx?.onlineRoad?.penalizeAbandon) return ctx.onlineRoad.penalizeAbandon(m, now);
  let out = null;
  ctx.store.update((s) => {
    s.online = normalizeOnline(s.online);
    const r = applyOnlineRoadResult(s.online.roads, m, 'lose', onlineTrophyRules(ctx.content), Number(now) > 0 ? Number(now) : Date.now());
    s.online.roads = r.roads;
    out = { mode: m, before: r.before, after: r.after, delta: r.delta, protected: r.protected };
  });
  return out;
}

/**
 * Partida online abandonada (recarga o cierre sin volver a tiempo): cuenta como derrota online y, si era con copas, quita
 * las copas Online de su modalidad (penalizeOnlineAbandon; desde la 3.2 los trofeos clásicos y Touchdown NO cambian: la
 * marca de combate empezado de la modalidad va etiquetada online y su liquidación solo cuenta la derrota).
 * Una Amistosa no quita copas: es solo una derrota amistosa. Competitivo Online por liga: derrota en la Liga Online
 * (→ leagueResult), sin tocar las copas Online. 2 vs 2: derrota en las copas 2 vs 2 (→ duoResult). now = hora del servidor si hay sesión (opcional). → pending (+ onlineRoad: cambio de copas) | null
 */
export function settleOnlinePending(ctx, { now = null } = {}) {
  const p = ctx?.store?.get?.()?.online?.pending;
  if (!p) return null;
  // 2 vs 2: derrota en las copas 2 vs 2 (ctx.duo.settleAbandon, una sola vez por sala); las copas Online no cambian.
  if (p.duo === true) {
    const duo = { mate: p.mate || null, rivals: Array.isArray(p.rivals) ? p.rivals : [] };
    // Se cerró en la cuenta atrás, antes del primer tick (started: false; los guardados antiguos no lo tienen): la partida
    // no llegó a empezar (SPEC §6.5): ni derrota ni copas.
    if (p.started === false) {
      try { ctx.duo?.cancelBattle?.(p.room); } catch { /* nada */ }
      clearOnlinePending(ctx);
      return { ...p, duoResult: { notStarted: true, delta: 0 }, notStarted: true };
    }
    // El motor ya había terminado la partida (ended: resultado de MI asiento) y se recargó mientras se apuntaba: vale ESE
    // resultado, no una derrota por abandono. Una sola vez por sala (recordResult es idempotente).
    const e = p.ended && typeof p.ended === 'object' ? p.ended : null;
    if (e && ['win', 'lose', 'draw'].includes(e.result) && e.iLeft !== true) {
      recordOnlineResult(ctx, { mode: 'classic', result: e.result, reason: typeof e.reason === 'string' ? e.reason : null, duo, rivalNick: p.rivalNick || null });
      let duoResult = null;
      try { duoResult = ctx.duo?.recordResult?.({ room: p.room, result: e.result, mateLeft: e.mateLeft === true, solo: e.mateLeft === true, now }) || null; } catch (err) { console.warn('[online] 2 vs 2 terminado', err); }
      return { ...p, duoResult, duoEnded: true };
    }
    recordOnlineResult(ctx, { mode: 'classic', result: 'lose', reason: 'abandoned', duo, rivalNick: p.rivalNick || null });
    let duoResult = null;
    try { duoResult = ctx.duo?.settleAbandon?.(p, { now }) || null; } catch (err) { console.warn('[online] 2 vs 2 abandonado', err); }
    return { ...p, duoResult };
  }
  let onlineRoad = null;
  // Una batalla de guerra abandonada tampoco quita copas (sus 0 puntos los pone ctx.clanWar.settle).
  // Una partida del desafío online de un evento tampoco: es una derrota del desafío (ctx.eventChallenge.settleAbandon).
  const ev = typeof p.ev === 'string' && !!p.ev;
  const draft = p.draft === true;
  // Competitivo Online: una partida POR LIGA abandonada no quita copas Online: es una derrota de la Liga Online
  // (ctx.onlineLeague.settleAbandon, una sola vez por sala). Una amistosa de Competitivo es solo una derrota amistosa.
  const league = p.war !== true && !ev && (p.league === 1 || p.league === 2) ? p.league : 0;
  if (p.friendly !== true && !draft && p.war !== true && !ev && !league) { try { onlineRoad = penalizeOnlineAbandon(ctx, p.mode, now); } catch (e) { console.warn('[online] copas por abandono', e); } }
  recordOnlineResult(ctx, { mode: p.mode, result: 'lose', rivalNick: p.rivalNick || null, reason: 'abandoned', friendly: p.friendly === true || draft, war: p.war === true, ev, draft, league });
  if (league === 1) {
    let leagueResult = null;
    try { leagueResult = ctx.onlineLeague?.settleAbandon?.(p, { now }) || null; } catch (e) { console.warn('[online] liga abandonada', e); }
    return { ...p, leagueResult };
  }
  let evResult = null;
  if (ev) { try { evResult = ctx.eventChallenge?.settleAbandon?.(p) || null; } catch (e) { console.warn('[online] desafío abandonado', e); } }
  if (ev) return { ...p, evResult };
  return onlineRoad ? { ...p, onlineRoad } : p;
}

export function setOnlineIdentity(ctx, { nick, classCode }) {
  ctx.store.update((s) => {
    s.online = normalizeOnline(s.online);
    if (nick != null) s.online.nick = String(nick).slice(0, 12);
    if (classCode != null) s.online.classCode = classCode;
  });
}
