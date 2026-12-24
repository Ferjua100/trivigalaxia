// TriviGalaxia · «El Gran Viaje» · ELEGIR MAPA · REGLAS (funciones PURAS: sin DOM, sin imports y sin azar sin semilla).
//
// Al crear la sala se decide cómo sale el mapa: SORTEO, VOTACIÓN de los jugadores o un MAPA CONCRETO
// (docs/TABLERO-MAPAS.md, «Elegir mapa»). Aquí están las cuentas: quién gana una votación, cuándo hay empate, entre
// quiénes se sortea y por dónde salta la luz del sorteo. El día del motor online este archivo se muda a shared/ con
// reglas.js, para que el recuento y el sorteo los haga el SERVIDOR y cada pantalla solo los enseñe.
// Se puede cargar en Node tal cual.
//
//   MAP_MODES                         las tres maneras: 'sorteo' · 'voto' · 'fijo'
//   VOTE_SECONDS · VOTE_SECONDS_CLASS · VOTE_GRACE_MS      duraciones de la votación (PROVISIONALES: las decide el dueño)
//   tallyVotes(ids, votos)            recuento → { counts, voted, max, leaders, tie, nobody }
//   resolveVote(ids, votos, rnd)      recuento y, si hace falta, sorteo entre los empatados → { …, drawn, winner }
//   resolveChoice(eleccion, ids, rnd) lo mismo para 'sorteo' y 'fijo' → { winner, drawn, among }
//   pickMap(candidatos, rnd)          uno al azar
//   drawHops(candidatos, ganador, rnd, n) · drawTimes(n)   por dónde salta la luz del sorteo y cada cuánto

/** Las tres maneras de decidir el mapa al crear la sala. */
export const MAP_MODES = Object.freeze(['sorteo', 'voto', 'fijo']);
/** Lo que dura la votación entre jugadores, en segundos. PROVISIONAL. */
export const VOTE_SECONDS = 15;
/** Lo que dura la votación de una clase entera (hasta 40 alumnos, cada uno en su ordenador). PROVISIONAL. */
export const VOTE_SECONDS_CLASS = 25;
/** Cuando ya han votado todos, lo que se espera antes de cerrar (por si alguien cambia de idea), en ms. PROVISIONAL. */
export const VOTE_GRACE_MS = 2000;

const valuesOf = (votes) => (votes instanceof Map ? [...votes.values()] : Array.isArray(votes) ? votes : Object.values(votes ?? {}));

/**
 * Recuento de una votación. Cada votante tiene UN voto (el último que dio); quien no vota no cuenta; un voto a un
 * mapa que no está en la lista tampoco.
 * @param {string[]} mapIds  los mapas que se votan, en su orden
 * @param {Map<any,string>|Object<string,string>|string[]} votes  votante → id de mapa (o la lista de votos)
 * @returns {{counts:Object<string,number>, voted:number, max:number, leaders:string[], tie:boolean, nobody:boolean}}
 *   leaders: los más votados (si nadie vota, TODOS los mapas) · tie: hay votos y empatan varios · nobody: no votó nadie
 */
export function tallyVotes(mapIds, votes) {
  const counts = Object.fromEntries(mapIds.map((id) => [id, 0]));
  let voted = 0;
  for (const v of valuesOf(votes)) if (v != null && Object.hasOwn(counts, v)) { counts[v]++; voted++; }
  const max = Math.max(0, ...Object.values(counts));
  const leaders = voted ? mapIds.filter((id) => counts[id] === max) : [...mapIds];
  return { counts, voted, max, leaders, tie: voted > 0 && leaders.length > 1, nobody: voted === 0 };
}
/** Lo mismo cuando solo se conocen los totales por mapa (la pizarra de una clase no sabe qué votó cada alumno). */
export function tallyCounts(mapIds, counts) {
  const votes = [];
  for (const id of mapIds) for (let i = 0; i < Math.max(0, Math.floor(counts?.[id] ?? 0)); i++) votes.push(id);
  return tallyVotes(mapIds, votes);
}
/** Uno de los candidatos, al azar. `rnd`: generador en [0, 1) (con semilla, el sorteo se puede repetir y comprobar). */
export const pickMap = (candidates, rnd = Math.random) => candidates[Math.min(candidates.length - 1, Math.floor(rnd() * candidates.length))];
/**
 * Cierra una votación: gana el más votado; si empatan varios se sortea SOLO entre los empatados; si no ha votado
 * nadie, se sortea entre todos.
 * @param {Object} [tally]  un recuento ya hecho (tallyVotes o tallyCounts); si no, se hace con `votes`
 * @returns {{counts, voted, max, leaders, tie, nobody, drawn:boolean, winner:string}}  drawn: hubo que sortear
 */
export function resolveVote(mapIds, votes, rnd = Math.random, tally = tallyVotes(mapIds, votes)) {
  const drawn = tally.leaders.length > 1;
  return { ...tally, drawn, winner: drawn ? pickMap(tally.leaders, rnd) : tally.leaders[0] };
}
/**
 * Lo que sale cuando no se vota: en 'fijo', el mapa elegido (si no vale, el primero); en 'sorteo', uno al azar.
 * @param {{modo:string, mapa?:string|null}} choice   @returns {{winner:string, drawn:boolean, among:string[]}}
 */
export function resolveChoice({ modo, mapa = null }, mapIds, rnd = Math.random) {
  if (modo === 'fijo' || mapIds.length < 2) return { winner: mapIds.includes(mapa) ? mapa : mapIds[0], drawn: false, among: [] };
  if (modo !== 'sorteo') throw new Error(`Manera de elegir el mapa que resolveChoice() no conoce: «${modo}» (una votación se cierra con resolveVote).`);
  return { winner: pickMap(mapIds, rnd), drawn: true, among: [...mapIds] };
}
/**
 * Por dónde salta la luz del sorteo: `n` saltos entre los candidatos, sin repetir dos veces seguidas el mismo, que
 * acaban en el ganador. El ganador se decide ANTES (pickMap); esto solo es el espectáculo.
 */
export function drawHops(candidates, winner, rnd = Math.random, n = 13) {
  if (candidates.length < 2) return [winner];
  const seq = [winner];
  while (seq.length < n) { const rest = candidates.filter((id) => id !== seq[0]); seq.unshift(rest[Math.min(rest.length - 1, Math.floor(rnd() * rest.length))]); }
  return seq;
}
/** Cuánto dura cada salto, en ms: empieza deprisa y se va frenando (13 saltos: 2,8 s del primero al último). */
export function drawTimes(n, { first = 130, grow = 1.1 } = {}) {
  return Array.from({ length: n }, (_, i) => Math.round(first * grow ** i));
}
