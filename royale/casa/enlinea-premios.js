// LO QUE DA UNA BATALLA EN LÍNEA (docs/ROYALE-EN-LINEA.md §10). Quién ha ganado lo dice el árbitro del servidor, que lo apunta como un ENCARGO en la cuenta de cada uno
// (server/services/royale/encargos.js). Aquí se cobra, con las mismas piezas que en origen repartían los premios al acabar la batalla (onEnd() de ui/screens/onlineBattle.js).
// Es una orden más (ordenes.js): la hace el ordenador al momento y la repite el servidor, que pone SU encargo en lugar del que le llega y solo una vez.
import { processBattleResult, settleAbandonedBattle } from '../src/battle/battleResults.js';
import { applyClaim, applyWarResult } from '../src/progression/clanWar.js';
import { leagueResultLine } from '../src/progression/onlineLeague.js';
import { friendlyGranted, onlineMatchStakes, recordOnlineResult } from '../src/progression/onlineStats.js';

const entero = (n, max) => Math.min(max, Math.max(0, Math.floor(Number(n) || 0)));
/** Lo único que dice la pantalla de su batalla: las cuentas que ha contestado (caja.js mira que sea verdad) y las cartas que ha jugado, para su historial. */
export const loDeMiPantalla = (x) => ({
  mathCorrect: entero(x?.mathCorrect, 300), mathWrong: entero(x?.mathWrong, 300),
  playedCardIds: (Array.isArray(x?.playedCardIds) ? x.playedCardIds : []).filter((id) => typeof id === 'string' && id.length <= 60).slice(0, 60),
});

/** Se ha ido o se ha rendido a medias: derrota sin premio, como en origen. */
function abandona(ctx, que) {
  if (que.modo === 'touchdown') {
    ctx.touchdown.markStarted({ stadiumId: que.estadio, opponent: que.rival.nick, online: true });
    ctx.touchdown.settleAbandoned({ force: true });
    ctx.touchdown.consumeAbandonNotice?.();
    return;
  }
  ctx.store.update((s) => { s.pendingBattle = { modeId: 'ladder', arenaId: ctx.arenas.current()?.id ?? null, difficulty: null, raceStage: null, opponentTrophies: que.rival.trophies, t: que.t, online: true }; });
  settleAbandonedBattle(ctx);
}

function premiosDeSiempre(ctx, que, pantalla, online) {
  const summary = { ...que.resumen, ...(que.motivo === 'rivalLeft' && { reason: 'rivalLeft' }), ...pantalla };
  if (que.modo === 'touchdown') return ctx.touchdown.finishMatch({ ...summary, key: `enlinea:${que.sala}`, opponent: que.rival.nick, stadiumId: que.estadio, practice: false, difficulty: null, modeId: 'touchdown', handlerId: 'touchdown', online });
  return processBattleResult(ctx, ctx.caja.batalla({ ...summary, modeId: 'ladder', handlerId: 'online', arenaId: ctx.arenas.current()?.id ?? null, opponent: que.rival.nick || 'Compañero', opponentTrophies: que.rival.trophies, online }));
}

/** → lo que enseña la pantalla de resultados: { granted, liga?, copas?, duo?, desafio? } */
function batalla(ctx, que, pantalla) {
  const { resultado: result, modo, t, guerra, desafio, liga, duo } = que, rivalNick = que.rival?.nick ?? null;
  ctx.caja.arbitrada(que.segundos);
  if (duo) {
    const outcome = ctx.duo.recordResult({ room: que.sala, result, mateLeft: duo.mateFue, solo: duo.mateFue, abandoned: que.meFui, now: t });
    recordOnlineResult(ctx, { mode: 'classic', result, reason: que.meFui ? 'abandoned' : que.motivo, duo: { mate: duo.mate, rivals: duo.rivales }, at: t });
    return { duo: outcome, granted: { ...friendlyGranted(), friendly: false, gold: outcome.granted?.gold || 0, xp: outcome.granted?.xp || 0, duo: outcome } };
  }
  const friendly = que.amistosa || que.eleccion || liga === 2, da = onlineMatchStakes(friendly, { war: !!guerra, ev: !!desafio, league: liga }), sale = {};
  const online = { mode: modo, rivalNick, reason: que.motivo, ...(que.eleccion && { draft: true }), ...(liga && { league: liga }), ...(friendly && { friendly: true }), ...(guerra && { war: true }), ...(desafio && { ev: true }) };
  if (liga === 1 && !ctx.onlineLeague.isUnlocked()) sale.granted = friendlyGranted();      // aún no le toca la Liga: esa puerta es la de su partida, no la de su pantalla
  else if (liga === 1) {
    sale.liga = ctx.onlineLeague.recordResult({ room: que.sala, result, opp: que.rival.uid, now: t, abandoned: que.meFui });
    sale.granted = { ...friendlyGranted(), friendly: false, gold: sale.liga.granted?.gold || 0, xp: sale.liga.granted?.xp || 0, league: sale.liga, trophyNote: leagueResultLine(ctx.onlineLeague.config(), sale.liga) };
  } else if (!da.rewards) sale.granted = friendlyGranted();
  else if (que.meFui) { if (da.abandonPenalty) abandona(ctx, que); sale.granted = { ...friendlyGranted(), friendly: false }; }
  else sale.granted = premiosDeSiempre(ctx, que, pantalla, online);
  if (da.onlineRoad) { sale.copas = ctx.onlineRoad.recordResult(modo, result, t); sale.granted = { ...sale.granted, onlineRoad: sale.copas }; }
  recordOnlineResult(ctx, { mode: modo, result, rivalNick, reason: que.meFui ? 'abandoned' : que.motivo, friendly, war: !!guerra, ev: !!desafio, draft: que.eleccion, league: liga, at: t });
  if (guerra) ctx.store.update((s) => { applyWarResult(s, { outcome: result, points: guerra.puntos }); if (s.clanWar.pending?.room === que.sala) s.clanWar.pending = null; });
  if (desafio) {
    const suyo = ctx.eventChallenge.list().find(({ key }) => key === desafio);      // si el evento ya se ha acabado, no cuenta
    if (suyo) sale.desafio = { eventId: suyo.eventId, key: desafio, ...ctx.eventChallenge.recordResult(suyo.eventId, { result, opp: que.rival.uid, room: que.sala }) };
  }
  return sale;
}

const HACE = {
  batalla,
  /** Su profe ha empezado un curso nuevo: copas en línea y de 2 contra 2 a cero. Lo cobrado se queda. */
  curso: (ctx, { curso }) => ({ curso: ctx.onlineRoad.applySeason(curso) }),
  /** El cofre de una guerra de clanes que ya ha acabado: el puesto lo ha contado el servidor. */
  cofre(ctx, { semana, puesto, extra, premio }) {
    let nuevo = false;
    ctx.store.update((s) => { nuevo = applyClaim(s, semana, puesto, Date.now(), { bonusPct: extra }); });
    return { nuevo, granted: nuevo ? ctx.rewards.grant(premio, `clanWar:${semana}`, { modifiers: false }) : null };
  },
  /** Algo que da el servidor (una donación de su clan): `clave` no se repite. */
  da: (ctx, { premio, clave }) => ({ granted: ctx.rewards.grant(premio, `encargo:${clave}`, { modifiers: false }) }),
};

/** La orden. Sin encargo (ya se cobró, o no lo hay), nada. */
export function cobraEncargo(ctx, que, pantalla) {
  const hace = Object.hasOwn(HACE, que?.tipo) ? HACE[que.tipo] : null;
  const sale = hace ? hace(ctx, que, loDeMiPantalla(pantalla)) : null;
  ctx.onlineRoad.syncClock(Date.now());      // se ha apuntado con la hora a la que acabó: el reloj del juego vuelve a la de ahora
  return sale;
}
