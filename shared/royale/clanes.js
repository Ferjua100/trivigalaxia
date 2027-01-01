// Operation Royale en línea · LOS CLANES: los números que comparten el servidor (server/realtime/royale-lib/piezas/clanes.js) y el juego (royale/src/net/clanLogic.js).
// El juego de origen es para cientos de jugadores que entran a diario. Esto es una clase de unos veinte que juega uno o dos días por semana (docs/ROYALE-EN-LINEA.md, Clanes).

const DIA_MS = 86_400_000;

/** Con 50 por clan cabría la clase entera en uno, y no habría guerra. Un pedido de 24 horas se cerraría antes de la clase siguiente, y a los 7 días sin venir aún no se ha ido nadie. */
export const DE_CLASE = Object.freeze({ maxMembers: 8, leaderTakeoverDays: 21, openHours: 8 * 24, requestKeepDays: 10 });
/** Batallas de guerra al día, con uno o con varios mazos. */
export const BATALLAS_AL_DIA = 4;

/** Quién manda en un clan cuando se va su líder: el de más rango, luego el que entró antes, luego el de uid menor. @param {Record<string, { r: number, jt: number }>} miembros */
export function sucesor(miembros, seVa) {
  const quedan = Object.entries(miembros ?? {}).filter(([uid]) => uid !== seVa);
  quedan.sort(([ua, a], [ub, b]) => b.r - a.r || a.jt - b.jt || (ua < ub ? -1 : 1));
  return quedan[0]?.[0] ?? null;
}

const DURA = { lunes: 4 * DIA_MS, semana: 7 * DIA_MS };
/** La semana del juego: cambia el lunes a las 00:00 UTC. */
export const semanaDe = (t) => Math.floor((t - DURA.lunes) / DURA.semana);
export const diaDe = (t) => Math.floor(t / DIA_MS);
