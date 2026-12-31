// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · lo que comparten sus pantallas (docs/TORNEO-AJEDREZ.md §6.1 a §6.3 y §6.5). Sale de las muestras aprobadas
// (public/dev/torneo-ajedrez.alumno.js), con los mismos nombres de clase; los estilos, en css/views/torneo-ajedrez.css.
//
// Cada pantalla es una función (env, s) → { el, destroy? }, y se rehace entera cuando cambia lo que enseña (la decide views/torneo-ajedrez.js).
//   s    { tour, you, host }: lo último de `ct_state`
//   env  { ctx, ct, quien(id), cada(ms, fn), modo, ir(modo), ultima, salir(), mesa(n), hoy }
//          quien(id) → { id, name, equipped }, o «Alguien» · cada: un intervalo que muere con la pantalla · ir: cambia lo que se hace mientras se espera
//          ultima: la partida que acaba de jugar en ESTE portátil ({ round, moves, colour, won: 'w'|'b'|'draw', reason, rewards }), o null
import { h, mount } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { RewardChips, glyph } from '/js/ui/index.js';
import { Cara, encogeNombre, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { COLORES, copaAjedrez, cuantos, diasDe, ganadas, mini, punto, rey } from '/js/ui/torneo-ajedrez/piezas.js';

export { COLORES };
export const Nombre = (p, tag = 'b') => h(tag, { dataset: { fit: '' } }, nombreEl(p.name));
/** Lo de arriba de la sala: su cara, cómo va y, a la derecha, lo que queda o lo que se lleva. */
export const Cabeza = ({ cara, titulo, sub, extra }) => h('header.ta-sala__cab', h('span.ta-sala__cara', cara), h('div', h('h1', { tabindex: '-1' }, titulo), sub ? h('p', sub) : null), extra);
/** Una pantalla de la sala. `cls`: las del `section` · `dos`: sus dos paneles, o lo que lleve debajo de la cabeza. */
export const Sala = (cls, ...kids) => h('section.ta-sala', { class: cls, style: COLORES }, kids);
/** Tras montarla: los nombres largos se encogen hasta caber. */
export const ajusta = (host) => encogeNombre(host, '[data-fit]', { min: 0.6, minPx: 15 });

/* ───── palabras ───── */
const junta = (a, b) => (a === b ? String(a) : `${a} o ${b}`);
/** «Te quedan 2 o 3 partidas» (`you.left`, de gamesLeft): nunca un número escrito a mano, ni la promesa de que jugará siempre (§6.5). */
export function quedanTxt([a, b] = [0, 0]) {
  if (b <= 0) return '';
  if (a === 0) return 'Te queda una partida, si no te toca descansar.';
  return `Te ${b === 1 ? 'queda' : 'quedan'} ${junta(a, b)} ${b === 1 ? 'partida' : 'partidas'}.`;
}
/** Sus puntos, en una chapa. Nunca un 0: sin puntos, las partidas jugadas. Desde que hay cuadro (`half` ya no viene), las ganadas (§6.5). */
export function Puntos(you, { mas = null } = {}) {
  if (mas) return h('span.ta-punto', mas, h('small', 'punto'));
  const jugadas = you.log.filter((x) => x.rival !== null).length, chapa = (n, t, cls = '') => h('span.ta-punto.es-total', { class: cls }, String(n), h('small', t));
  if (you.half === undefined) return you.wins ? chapa(you.wins, ganadas(you.wins).replace(/^\d+ /, '')) : jugadas ? chapa(jugadas, jugadas === 1 ? 'partida jugada' : 'partidas jugadas', 'es-jugadas') : null;
  if (!you.half) return jugadas ? chapa(jugadas, jugadas === 1 ? 'partida jugada' : 'partidas jugadas', 'es-jugadas') : null;
  const [n, t] = cuantos(you.half / 2).split(' ');
  return chapa(n, t);
}
/** «Ya llevas 2 puntos», o lo que toque decir sin un cero. */
export function llevas(you) {
  const jugadas = you.log.filter((x) => x.rival !== null).length;
  if (you.half === undefined) return you.wins ? `Llevas ${ganadas(you.wins)}.` : jugadas ? `Llevas ${jugadas} ${jugadas === 1 ? 'partida jugada' : 'partidas jugadas'}.` : '';
  return you.half ? `Ya llevas ${cuantos(you.half / 2)}.` : jugadas ? `Llevas ${jugadas} ${jugadas === 1 ? 'partida jugada' : 'partidas jugadas'}.` : '';
}
/**
 * Por dónde va el calendario (`tour.days`), sin mirar la fecha: los días son un plan, no un candado, y si un día no se juega el servidor los corre (§13).
 * @returns {{ ahora: number, viene: number, sigue: number, corto: string, final: boolean }} índices en `tour.days` (-1: no lo hay): el día de lo último que se ha jugado, el de lo
 *   siguiente que se juega y el próximo día de clase (al cerrar el día, lo que quedara pasa al siguiente) · corto: «Ronda 3», «Las semifinales», «La Gran Final»
 */
export function calendario(tour) {
  const days = tour.days ?? [], next = tour.round + 1, semisHechas = tour.cup?.semis ? tour.cup.semis.every((g) => g.state === 'done') : tour.semis === false;
  const enRondas = tour.rounds === null || tour.rounds === undefined || (tour.stage === 'rounds' && tour.round < tour.rounds), final = !enRondas && (tour.semis === false || semisHechas);
  const viene = days.findLastIndex((d) => (enRondas ? d.rounds.includes(next) : final ? d.final : d.semis));      // el último: unas semifinales que se acaban hoy salen también en su primer día
  const ahora = tour.round < 1 ? -1 : days.findIndex((d) => (tour.round <= (tour.rounds ?? 99) ? d.rounds.includes(tour.round) : tour.stage === 'final' && (tour.cup?.final?.state !== 'wait' || tour.semis === false) ? d.final : d.semis));
  // al cerrar el día, y al abrir el siguiente, lo que quedara de ese día pasa al próximo
  const deHoy = days.findIndex((d) => d.today);      // en la sala de espera, lo de hoy es lo que el servidor dice que es hoy
  const sigue = tour.phase === 'lobby' && deHoy >= 0 ? deHoy : ['dayend', 'lobby'].includes(tour.phase) && ahora >= 0 && viene <= ahora ? (ahora + 1 < days.length ? ahora + 1 : -1) : viene;
  return { ahora, viene, sigue, corto: enRondas ? `Ronda ${next}` : final ? 'La Gran Final' : 'Las semifinales', final };
}
/**
 * Lo siguiente que se juega en el torneo, con su día: { que: 'Ronda 3 y semifinales', corto: 'Ronda 3', dia: 'el martes 19' | '', hoy, final }. Sin días (un torneo de «Hoy»),
 * `dia` va vacío. `hoy`: se juega en esta misma clase.
 */
export function queViene(tour) {
  const c = calendario(tour), d = c.sigue >= 0 ? diasDe(tour.days)[c.sigue] : null, otro = tour.phase === 'dayend' || (tour.phase !== 'lobby' && c.viene !== c.ahora && c.ahora >= 0);
  return { que: d && c.sigue === c.viene ? d.que : c.corto, corto: c.corto, dia: d ? `el ${d.texto}` : '', hoy: !otro, final: c.final };
}
/** El día de la Gran Final: «el jueves 21», o '' si no se sabe. */
export const diaFinal = (tour) => { const i = (tour.days ?? []).findIndex((d) => d.final); return i < 0 ? '' : tour.days[i].today ? 'hoy' : `el ${diasDe(tour.days)[i].texto}`; };
/** El día que faltó: «El jueves no estabas», o '' si no ha faltado (una ronda sin rival y con medio punto es una falta; descansar da uno). */
export function faltaste(tour, you) {
  const round = you.log.findLast((x) => x.rival === null && x.got === 1)?.round;
  if (!round) return '';
  const i = (tour.days ?? []).findIndex((d) => d.rounds.includes(round) || (round > (tour.rounds ?? 99) && (d.semis || d.final)));
  return i >= 0 ? `El ${diasDe(tour.days)[i].dia} no estabas` : 'Un día no estabas';
}
/** Los minutos de esta partida: los de la Gran Final, si es la suya; los 3 de la cortita, y si no, los del torneo. */
export const minutosDe = (tour, you) => (tour.stage === 'final' && you.cup === 'final' ? tour.cup?.minutes ?? tour.minutes : tour.minutes);
/** Su partida del cuadro (Game de §8.2), o null. */
export const miJuego = (tour, id) => [...(tour.cup?.semis ?? []), tour.cup?.final].find((g) => g && g.state !== 'done' && g.ids.includes(id)) ?? null;

/* ───── piezas de la sala ───── */
/** Lo que queda de esto: el momento (cuenta atrás de `phaseEndsAt`) o, en una ronda, lo que les queda como mucho a las mesas que se ven. */
export function Quedan(env, s, que) {
  const b = h('b'), el = h('span.ta-quedan', icon('reloj', { size: 24 }), que, b);
  const pinta = () => {
    const { tour } = env.ct.state ?? s;
    let text = '';
    if (tour.paused) text = 'En pausa';
    else if (tour.phaseEndsAt) text = String(Math.ceil(env.ct.left(tour.phaseEndsAt) / 1000));
    else { const ms = Math.max(0, ...[...env.ct.boards.values()].filter((x) => tour.tables.find((t) => t.n === x.n)?.state === 'playing').map((x) => env.ct.clock(x, 'w') + env.ct.clock(x, 'b'))); if (ms > 0) text = `Quedan ${Math.max(1, Math.ceil(ms / 60_000))} min`; }
    if (b.textContent !== text) b.textContent = text;
  };
  pinta(); env.cada(1000, pinta);
  return el;
}
/** Una mesa que se puede mirar: entera es un botón, con su tablero en pequeño, que se repinta cuando cambia. */
export function Mirar(env, table, { on = false, semi = false, final = false, onClick }) {
  const white = env.quien(table.white), black = env.quien(table.black), jaque = h('i', { hidden: true }, '¡Jaque!');
  let seen = null, tab = mini({ b: '.'.repeat(64), t: 'w', label: '' });
  const el = h('button.ta-mirar', { type: 'button', class: { 'es-on': on, 'es-semi': semi || final }, dataset: { mesa: table.n }, aria: { label: `Mirar el tablero ${table.n}: ${white.name} y ${black.name}`, pressed: String(on) }, 'on:click': () => onClick(table.n) }, tab,
    h('span.ta-mirar__n', [white, black].map((p, i) => h('span', rey(i ? 'b' : 'w'), h('b', { dataset: { fit: '' } }, nombreEl(p.name)))), jaque), semi || final ? h('i.ta-mirar__s', final ? 'Gran Final' : 'Semifinal') : null);
  const pinta = () => { const one = env.ct.boards.get(table.n), key = one ? `${one.b}${one.l}${one.k}` : ''; if (!one || key === seen) return; seen = key; const next = mini({ ...one, label: '' }); tab.replaceWith(next); tab = next; jaque.hidden = !one.k; };
  pinta();
  return Object.assign(el, { pinta });
}
/** «Te llevas», si esta partida ha dado algo. */
export const Premio = (rewards) => (rewards && (rewards.coins || rewards.xp || rewards.gems) ? h('span.ta-llevas', h('small', 'Te llevas'), RewardChips(rewards, { size: 'sm' })) : null);
/** Lo que viene, en una línea con su dibujo: [arte, título, cuándo]. */
export const Viene = ([arte, t, sub]) => h('p.ta-viene', arte, h('span', h('b', t), sub ? h('small', sub) : null));
export const Copita = () => h('span.ta-viene__copa', copaAjedrez());
export { copaAjedrez, glyph, icon, punto, rayos, Cara };
