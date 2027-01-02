// LAS ÓRDENES: todo lo que mueve monedas, cartas, cofres o trofeos (docs/ROYALE.md §6).
//
// El juego las hace al momento, como en origen, y las apunta con su hora, su número y cómo estaba la partida. El servidor las repite con ESTE mismo código sobre lo que él
// tiene guardado: con la misma hora y los mismos dados sale lo mismo. Lo que vale es lo suyo; si no cuadra, el juego se queda con lo del servidor.
import { processBattleResult, settleAbandonedBattle } from '../src/battle/battleResults.js';
import { challengeReward, resolveChallenge, trainingRewardDecision } from '../src/math/challenges.js';
import { dayKey } from '../src/core/time.js';
import { emptySummary } from '../src/economy/rewards.js';
import { normalizeDuoState } from '../src/progression/duoRoad.js';
import { normalizeLeagueState } from '../src/progression/onlineLeague.js';
import { normalizeOnline } from '../src/progression/onlineStats.js';
import { cobraEncargo } from './enlinea-premios.js';
import { dados, momento } from './hora-y-azar.js';

/** Lo que solo cambia con una orden: del resto de la partida (mazos, ajustes, progreso de las misiones…) manda el ordenador. */
export const DEL_SERVIDOR = Object.freeze(['cards', 'chests', 'pendingChests', 'shop', 'trophies']);
/** Y de estas secciones, solo estos campos. */
export const TROZOS = Object.freeze({
  towerTroops: ['levels', 'best'], cosmetics: ['owned', 'pity'], profile: ['level', 'xp'], stats: ['highestTrophies'], math: ['training', 'challengeRewards'],
  arenas: ['unlocked', 'bestTrophies', 'floor', 'roadClaimed', 'roadGot'],
  touchdown: ['trophies', 'bestTrophies', 'floor', 'stadiumsUnlocked', 'roadClaimed', 'chestWins', 'prizeRound'],
  competitive: ['unlocked', 'unlockedAt', 'points', 'shield', 'streak', 'lossStreak', 'graceUsed', 'chestWins', 'lossToday', 'season', 'lifetime', 'history', 'ranksReached', 'pendingSeasonReward', 'wins', 'bestRankIndex', 'seasonsPlayed'],
  // El juego en línea: copas y caminos, la Liga, 2 contra 2 y los desafíos (docs/ROYALE-EN-LINEA.md §10)
  online: ['roads', 'stats', 'friendly', 'history'], duo: ['version', 'trophies', 'best', 'claimed', 'season', 'updatedAt', 'stats', 'rooms', 'lastResult'], events: ['challenges', 'challengesDone'],
  onlineLeague: ['version', 'unlocked', 'unlockedAt', 'celebrated', 'points', 'season', 'lifetime', 'reached', 'claimed', 'pendingSeasonReward', 'history', 'day', 'rooms', 'lastResult'],
});

/** Los métodos del juego que son órdenes. */
const METODOS = ['shop.buy', 'chests.open', 'chests.speedUp', 'chests.finishNow', 'chests.recordExpressAnswer', 'chests.setTimersMode', 'chests.releaseKeptTimers', 'chests.deliverPending',
  'cards.upgrade', 'towerTroops.upgrade', 'towerTroops.syncUnlocks', 'missions.claim', 'achievements.claim', 'arenas.claimRoad', 'daily.complete', 'events.refresh', 'events.claimStep', 'events.claimAll', 'events.buy',
  'tutorial.onPracticeEnd', 'tutorial.finish', 'tutorial.grantGift', 'competitive.ensure', 'competitive.claimSeasonReward', 'competitive.findOpponent', 'competitive.settleAbandoned',
  'touchdown.finishMatch', 'touchdown.settleAbandoned', 'touchdown.claimRoad', 'touchdown.claimAllRoad', 'touchdown.claimPrizeRound', 'touchdown.missions.claim', 'touchdown.coachBoard.answer',
  'onlineRoad.claim', 'onlineRoad.claimAll', 'onlineLeague.ensure', 'onlineLeague.markCelebrated', 'onlineLeague.claimFirst', 'onlineLeague.claimSeason', 'duo.claim', 'duo.claimAll', 'eventChallenge.enter', 'eventChallenge.retry'];

/** El premio de una tabla o uno suelto, con lo que se añade por acierto (en origen, grantSafe() de ui/components/mathPrompt.js). */
function premio(ctx, { tableId, reward, mult = 1, bonus = null }, source) {
  const rw = tableId ? ctx.rewards.rollTable(tableId, { arenaId: ctx.arenas?.current?.()?.id }) : reward;
  if (!rw) return null;
  return ctx.rewards.grant({ ...rw, gold: Math.round((rw.gold || 0) * mult) + (bonus?.gold || 0), xp: Math.round((rw.xp || 0) * mult) + (bonus?.xp || 0) }, source);
}

/** Lo que en origen hacía la pantalla por su cuenta. */
const sueltas = (ctx) => ({
  arranque() { ctx.bus.emit('app:ready', {}); ctx.caja.debido(); return settleAbandonedBattle(ctx); },
  batalla: (summary) => processBattleResult(ctx, ctx.caja.batalla(summary)),
  abandono: () => settleAbandonedBattle(ctx),
  entreno({ correct }) {
    const today = dayKey(), tr = ctx.store.get().math?.training, todayCount = tr?.day === today ? tr.rewarded || 0 : 0;
    const decision = trainingRewardDecision({ correct: ctx.caja.acertadas(correct), todayCount, tables: ctx.content?.rewards?.tables || {}, mode: ctx.content?.modesById?.training });
    if (!decision.eligible) return { decision, granted: null };
    const granted = premio(ctx, decision, 'training');
    ctx.store.update((s) => { s.math.training = { day: today, rewarded: todayCount + 1 }; });
    return { decision, granted };
  },
  reto({ modeId, id, stars, correct, tope }) {
    const today = dayKey(), day = ctx.store.get().math.challengeRewards, count = day?.day === today ? day.count : 0;
    const decision = challengeReward(resolveChallenge(ctx.content?.modesById?.[modeId] ?? null, id), stars, ctx.content?.rewards?.tables || {}, ctx.caja.acertadas(correct));
    if (!decision || count >= Math.min(tope, 10)) return { granted: null, capped: !!decision };
    const granted = premio(ctx, decision, 'challenge');
    ctx.store.update((s) => { s.math.challengeRewards = { day: today, count: count + 1 }; });
    return { granted, capped: false };
  },
  encargo: (que, pantalla) => cobraEncargo(ctx, que, pantalla),
});

const donde = (ctx, nombre) => { const p = nombre.split('.'), metodo = p.pop(); return [p.reduce((o, k) => o?.[k], ctx), metodo]; };
export const NOMBRES = new Set([...METODOS, 'arranque', 'batalla', 'abandono', 'entreno', 'reto', 'encargo']);

/** Lo que manda el servidor, sacado de una partida. */
export function suyo(save) {
  const out = {};
  for (const k of DEL_SERVIDOR) out[k] = save[k];
  for (const [k, campos] of Object.entries(TROZOS)) { out[k] = {}; for (const c of campos) if (save[k]?.[c] !== undefined) out[k][c] = save[k][c]; }
  return out;
}
/** Y puesto en otra. */
export function ponSuyo(save, mio) {
  for (const k of DEL_SERVIDOR) if (mio[k] === undefined) delete save[k]; else save[k] = mio[k];
  for (const [k, campos] of Object.entries(TROZOS)) {
    const suyos = mio[k] ?? {};
    if (!save[k] && !Object.keys(suyos).length) continue;
    save[k] ||= {}; for (const c of campos) if (suyos[c] === undefined) delete save[k][c]; else save[k][c] = suyos[c];
  }
  return save;
}
/** Para comparar las dos: sin lo que cambia solo con el reloj (un cofre que se queda listo, la tienda al pasar de día) ni el orden de las claves. */
export function huellaDe(save) {
  const s = suyo(save), orden = (x) => (Array.isArray(x) ? x.map(orden) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, orden(x[k])])) : x);
  delete s.shop;      // si una compra no vale, se nota en lo comprado y en el monedero
  s.chests = (s.chests ?? []).map((c) => [c.uid, c.chestId, c.cutSec || 0, c.expressAnswered || 0]); s.pendingChests = (s.pendingChests ?? []).map((c) => c.chestId);
  // una partida de antes no trae lo del juego en línea, y el juego se lo pone a cero con solo mirarlo: es lo mismo
  s.online = normalizeOnline(s.online); s.events = { ...s.events.challenges, hechos: Object.keys(s.events.challengesDone ?? {}) };
  for (const [k, normal] of [['duo', normalizeDuoState], ['onlineLeague', normalizeLeagueState]]) { s[k] = normal(s[k]); delete s[k].pending; delete s[k].pub; }
  return JSON.stringify(orden(s));
}

/** Corre algo con la hora quieta y los dados de la orden. */
export function corre({ t, dado }, hace) {
  const antes = { ...momento };
  Object.assign(momento, { fijo: t, dado: dados(dado) });
  try { return hace(); } finally { Object.assign(momento, { fijo: antes.fijo, dado: antes.dado }); }
}

/** Todo lo que se da pasa por aquí: si ese premio ya se dio (caja.js), ni monedas, ni cartas, ni cofres. */
function cadaPremioUnaVez({ rewards, chests, caja }) {
  const { grant } = rewards, { add } = chests;
  rewards.grant = (reward, source = 'unknown', o) => (caja.da(source) ? grant(reward, source, o) : emptySummary());
  chests.add = (id, source = 'unknown', o) => (caja.da(source) ? add(id, source, o) : false);
}

/**
 * Pone las órdenes en su sitio. `aparte(nombre, args, hace)`: quién las corre. En el servidor, sin él: se llaman tal cual.
 * @returns {Record<string, Function>} nombre → lo que hace, sin envolver
 */
export function ponOrdenes(ctx, aparte = null) {
  const hacen = {}, propias = sueltas(ctx);
  cadaPremioUnaVez(ctx);
  ctx.ordenes = {};
  for (const [n, f] of Object.entries(propias)) { hacen[n] = f; ctx.ordenes[n] = aparte ? (...a) => aparte(n, a, () => f(...a)) : f; }
  for (const n of METODOS) {
    const [obj, m] = donde(ctx, n), f = obj?.[m];
    if (typeof f !== 'function') throw new Error(`La orden ${n} no está en el juego`);
    hacen[n] = (...a) => f.apply(obj, a);
    if (aparte) obj[m] = (...a) => aparte(n, a, () => f.apply(obj, a));
  }
  return hacen;
}

/** Lo que el servidor no acepta tal cual llega. */
export const LIMPIA = {
  'chests.open': ([uid, o]) => [String(uid), { goldBonusPct: Math.min(0.1, Math.max(0, Number(o?.goldBonusPct) || 0)) }],
  // la temporada de la Liga cambia con la hora del servidor, que es la que corre aquí
  'onlineLeague.ensure': ([o]) => [{ now: o?.now ? Date.now() : null }],
  'daily.complete': ([id, score]) => [String(id), score == null ? undefined : Number(score) || 0],
};
