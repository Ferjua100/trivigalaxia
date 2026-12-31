// Clásicos · AJEDREZ · TORNEO · EL CALENDARIO, con palabras (docs/TORNEO-AJEDREZ.md §4.3 y §13): qué toca cada día y cuándo es, para «Así será» al
// crear, para la tarjeta del torneo (el menú del Ajedrez y Mis clases) y para la pestaña «Torneos» del docente. Ni DOM ni servidor: las cuentas son las
// de shared/clasicos/ajedrez/torneo.js, y aquí solo se les pone fecha. Los días salen con la forma de `tour.days` (§8.2), la que pintan diasDe() y Dias().
//
//   iso(fecha) · deIso('2027-01-19')               el día, en hora del aula (no en UTC: a las 23:30 sigue siendo hoy)
//   proximos(dias, cuantos, desde)                 los próximos días de clase: `dias`, 1 lunes … 7 domingo. Hoy cuenta
//   calendario({ people, rounds, perDay, days, from })     → [{ day, rounds: [1, 2], semis, final }]: el plan entero, de la ronda 1 a la Gran Final
//   hechos(dias, round)                            cuántos de esos días se han jugado ya, sabiendo la última ronda empezada
//   loQueQueda({ people, rounds, perDay, days, round, semis, from })   un torneo ya empezado: → { hechos: n, quedan: [días con fecha] }
//   elDia('2027-01-19', hoy, { largo })            «hoy» · «mañana» · «el martes» · «el martes 19» · «el martes 2 de febrero»
//   fechas(dias)                                   lo que va a la derecha en «Así será»: «jueves 14», y «4 de febrero» cuando el mes ya es otro
//   planDias(o) · planHoy(o)                       lo que se enseña en «Así será» y lo que se manda en `ct_create`
import { AROUND, LESSON, SETUP, dayMinutes, daysPlan, extra, fitDay, fits, hasCup, minRounds, proposal, roundMinutes, roundsFor } from '/shared/clasicos/ajedrez/torneo.js';

const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAY = 86_400_000, dos = (n) => String(n).padStart(2, '0');

export const iso = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const deIso = (day) => { const [y, m, n] = String(day).split('-').map(Number); return new Date(y, m - 1, n); };
/** 1, lunes … 7, domingo: como `days` en `ct_create`. */
export const diaSemana = (d = new Date()) => d.getDay() || 7;
/** Las letras de los botones y su nombre entero, para quien no ve la pantalla. */
export const LETRAS = Object.freeze([[1, 'L', 'lunes'], [2, 'M', 'martes'], [3, 'X', 'miércoles'], [4, 'J', 'jueves'], [5, 'V', 'viernes'], [6, 'S', 'sábado'], [7, 'D', 'domingo']]);

/** @param {number[]} dias 1..7 @returns {string[]} los `cuantos` días que vienen, `desde` incluido. Sin días elegidos, ninguno. */
export function proximos(dias, cuantos, desde = new Date()) {
  const out = [], d = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  if (!dias?.length) return out;
  for (let i = 0; out.length < cuantos && i < 7 * cuantos + 7; i++) { if (dias.includes(diaSemana(d))) out.push(iso(d)); d.setDate(d.getDate() + 1); }
  return out;
}
/**
 * El plan entero, con fecha. `rounds`: las de antes del cuadro; sin decirlas, las que tocan con esa gente. La final va siempre en su día (daysPlan).
 * @param {{ people: number, rounds?: number|null, perDay: number, days: number[], from?: Date }} o
 */
export function calendario({ people, rounds = null, perDay, days, from = new Date() }) {
  const plan = daysPlan(people, rounds ?? roundsFor(people), perDay), when = proximos(days, plan.length, from);
  return when.map((day, i) => ({ day, rounds: plan[i].filter((x) => typeof x === 'number'), semis: plan[i].includes('semis'), final: plan[i].includes('final') }));
}
/**
 * Cuántos días se han jugado ya. `round` cuenta de corrido, también en las semifinales (rounds + 1) y la final (rounds + 2): un día está hecho cuando
 * se ha empezado lo último que tenía. Es un plan y no un candado (§13): si el servidor manda los días ya corridos, vale igual.
 */
export function hechos(dias, round, rounds = null) {
  const antes = rounds ?? Math.max(0, ...dias.flatMap((d) => d.rounds ?? []));
  const ultimo = (d) => (d.final ? antes + (dias.some((x) => x.semis) ? 2 : 1) : d.semis ? antes + 1 : Math.max(0, ...(d.rounds ?? [])));
  let n = 0;
  for (const d of dias) { if (ultimo(d) > 0 && ultimo(d) <= round) n += 1; else break; }
  return n;
}
/**
 * Un torneo ya empezado, del que solo se sabe por dónde va (`round`: la última ronda empezada, de corrido). Lo jugado no tiene fecha aquí (el servidor no
 * la manda); lo que queda se reparte desde hoy en los días elegidos, que es lo que hace el calendario cuando un día no se juega: correrse solo (§13).
 * @param {{ people: number, rounds?: number|null, perDay: number, days: number[], round: number, semis?: boolean|null, from?: Date }} o
 * @returns {{ hechos: number, quedan: { day: string, rounds: number[], semis: boolean, final: boolean }[] }} hechos: cuántos días se han jugado ya, a `perDay` cada uno
 */
export function loQueQueda({ people, rounds = null, perDay, days, round = 0, semis = null, from = new Date() }) {
  const n = rounds ?? roundsFor(people), cup = semis ?? hasCup(people), todo = [...Array.from({ length: n }, (_, i) => i + 1), ...(cup ? ['semis'] : []), 'final'];
  const falta = todo.slice(Math.min(round, todo.length)), final = falta.includes('final'), antes = falta.filter((x) => x !== 'final'), plan = [];
  for (let i = 0; i < antes.length; i += perDay) plan.push(antes.slice(i, i + perDay));
  if (final) plan.push(['final']);
  const when = proximos(days, plan.length, from);
  return { hechos: Math.ceil(Math.min(round, todo.length) / perDay), quedan: when.map((day, i) => ({ day, rounds: plan[i].filter((x) => typeof x === 'number'), semis: plan[i].includes('semis'), final: plan[i].includes('final') })) };
}
/** «el martes», si cae en los seis días que vienen; si no, con su número, y con su mes si ya es otro. `largo`: siempre con su número («el martes 19»). */
export function elDia(day, hoy = new Date(), { largo = false } = {}) {
  const d = deIso(day), t = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()), lejos = Math.round((d - t) / DAY);
  if (lejos === 0) return 'hoy';
  if (lejos === 1) return 'mañana';
  const otroMes = d.getMonth() !== t.getMonth() || d.getFullYear() !== t.getFullYear();
  if (lejos > 1 && lejos < 7 && !largo) return `el ${SEMANA[d.getDay()]}`;
  return `el ${SEMANA[d.getDay()]} ${d.getDate()}${otroMes ? ` de ${MESES[d.getMonth()]}` : ''}`;
}
/** «jueves 14»; y desde que el mes ya no es el del primer día, con su mes y sin el día de la semana, para que quepa en una línea: «4 de febrero» (§13). */
export function fechas(dias) {
  const primero = dias.length ? deIso(dias[0].day).getMonth() : 0;
  return dias.map(({ day }) => { const d = deIso(day); return d.getMonth() !== primero ? `${d.getDate()} de ${MESES[d.getMonth()]}` : `${SEMANA[d.getDay()]} ${d.getDate()}`; });
}

/**
 * Por jornadas: los días, lo que ocupa cada uno y si cabe en la clase. `lesson`: null con amigos (no hay timbre).
 * @returns {{ rounds: number, cup: boolean, days: object[], each: number, over: number }} each: minutos de un día de rondas · over: 0 si cabe; si no, los
 *   minutos que harían falta, contando encender («Con encender, 52 min: no cabe»). Con amigos, los de un día si pasa de 45
 */
export function planDias({ people, perDay, minutes, days, lesson = LESSON.usual, from = new Date() }) {
  const each = dayMinutes(perDay, minutes), over = lesson === null ? (each > LESSON.usual ? each : 0) : fits(each, lesson) ? 0 : each + SETUP;
  return { rounds: roundsFor(people), cup: hasCup(people), days: calendario({ people, perDay, days, from }), each, over };
}
/**
 * Hoy, todo seguido. `free`: minutos hasta la hora de acabar; null, sin hora (con amigos). `short`: con amigos, «Más corto».
 * Con hora y los minutos elegidos, las rondas que quepan, sin bajar de las que hacen falta para que nadie con todo ganado se quede fuera (minRounds).
 * @returns {{ rounds: number, cup: boolean, each: number, total: number, fits: boolean, long: boolean, less: number }} less: las rondas de «Más corto»
 */
export function planHoy({ people, minutes, free = null, short = false }) {
  const want = roundsFor(people), least = minRounds(people), cup = hasCup(people), each = roundMinutes(minutes), total = (r) => AROUND + (r + extra(people)) * each;
  if (free === null) { const rounds = short ? Math.min(want, least) : want; return { rounds, cup, each, total: total(rounds), fits: true, long: !short && want > least && total(want) > 60, less: least }; }
  let rounds = want;
  while (rounds > least && total(rounds) > free) rounds -= 1;
  return { rounds, cup, each, total: total(rounds), fits: total(rounds) <= free, long: false, less: least };
}
/** Lo que viene elegido en «Hoy» al cambiar la hora: los minutos por persona con los que cabe entero (proposal). */
export const minutosHoy = (people, free) => proposal(people, free).minutes;
/** Lo que viene elegido por jornadas con esa clase: lo primero que quepa (fitDay). */
export const diaQueCabe = (lesson) => fitDay(lesson);
