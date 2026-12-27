// Clásicos · DIBUJA Y ADIVINA: las láminas de una mesa, como las guarda el servidor (docs/DIBUJA.md). Quién puede dibujar en cada una, quién la ve, y qué se admite.
//
// Ni relojes ni conexiones: la hora se la dan, y quien habla por la red es tables-lib/ink.js. Lo que cambia es `ink`, que va en la mesa AL LADO de la partida y fuera de su
// estado: ni viaja en `tb_room` ni cuenta para sus 64 KB. Es JSON, así que un reinicio del servidor la guarda con la mesa sin hacer nada más. Se borra con ella.
//
//   ink = { game, sheets: { '<dibujo>.<asiento>': { v, log, pen, spare, at } } }
//     game   de qué partida son: con otra, se empieza de cero
//     v      cuántas veces la ha borrado el profe. Quien tenga otra, la que tiene no vale
//     log, pen     el registro (tinta.js) y por dónde va el lápiz          spare, at     cuántas letras se le admiten ahora, y desde cuándo
//
//   drawsOn(state, seat)       la lámina en la que puede dibujar ahora ese asiento, o null
//   sees(state, id, seat)      ¿puede ver esa lámina? Con seat null, quien mira
//   isAside(state, id)         ¿se guarda aparte? La mesa ya no la ve, pero el profe sí, y se puede avisar
//   take(ink, state, id, msg, now)     llega tinta: { at, d } lo nuevo, o { no, at } por qué no
//   read(ink, id, msg)         lo que le falta a quien pregunta          wipe(ink, id)      el profe la deja en blanco
import { teamOf } from './reglas.js';
import { LIMITS, check, newPen, sheetId } from './tinta.js';

const SHEET_ID = /^([1-9]\d{0,3})\.(0|[1-9]\d?)$/;
/** @returns {{ n:number, who:number } | null} */
export function readId(id) {
  const parts = typeof id === 'string' ? SHEET_ID.exec(id) : null;
  return parts && { n: Number(parts[1]), who: Number(parts[2]) };
}

export const drawsOn = (state, seat) => (!state.end && state.phase === 'draw' && state.drawers.includes(seat) ? sheetId(state.n, seat) : null);
/**
 * El dibujo que hay lo ve toda la mesa; en «¡Todos a la vez!», mientras se dibuja, cada equipo el suyo, y quien mira (y la pizarra), todos. Los de antes no se vuelven a
 * enseñar hasta el final, y solo los que cuentan: uno que ha parado el profe no se ve más.
 */
export function sees(state, id, seat) {
  const { n, who } = readId(id) ?? {};
  if (state.end) return counted(state, n, who);
  return n === state.n && state.drawers.includes(who) && (state.phase !== 'draw' || !state.all || seat === null || teamOf(state, seat) === teamOf(state, who));
}
const counted = (state, n, who) => state.log.some((one) => one.n === n && one.drawers.includes(who));
/** Anulado, o de quien se ha quedado sin lápiz a mitad: la mesa ya no lo ve, pero el profe sí, y se puede avisar. */
export function isAside(state, id) { const at = readId(id); return Boolean(at) && state.aside.some((one) => one.n === at.n && one.seat === at.who); }

export const newInk = (game) => ({ game, sheets: {} });
const blank = (now, v = 0) => ({ v, log: '', pen: newPen(), spare: LIMITS.burst, at: now });

/** Una lámina que se estrena. Antes se olvidan las que ya no va a ver nadie; y si entre todas pesan demasiado, las más viejas. */
function open(ink, state, id, now) {
  const { sheets } = ink;
  for (const old of Object.keys(sheets)) { const { n, who } = readId(old); if (!isAside(state, old) && (n !== state.n ? !counted(state, n, who) : !state.drawers.includes(who))) delete sheets[old]; }
  let total = LIMITS.log;                                   // la nueva, por si se llena
  for (const old of Object.keys(sheets).reverse()) { const { n } = readId(old); if ((total += sheets[old].log.length) > LIMITS.room && n !== state.n) delete sheets[old]; }
  return (sheets[id] = blank(now));
}

/** Esa lámina, o null. El nombre puede venir de un mensaje: «constructor» no es ninguna. */
const own = (ink, id) => (Object.hasOwn(ink.sheets, id) ? ink.sheets[id] : null);
const isAt = (n) => Number.isSafeInteger(n) && n >= 0;
/**
 * Llega un trozo del registro de quien dibuja: `d`, desde la letra `at`. Se numera por letras, así que lo que llega dos veces no se repite y lo que falta se nota. O entero o nada.
 * @returns {{ at:number, d:string } | { no:'gap'|'again'|'fast'|'full'|'bad', at:number }}
 *   at, d: lo nuevo, y desde dónde ('' si ya lo tenía) · gap: falta algo antes, que siga desde `at` · again: lo suyo no es lo de aquí, que pida la lámina · fast: demasiado
 *   deprisa, que espere · full: no cabe más · bad: no se entiende
 */
export function take(ink, state, id, { v = 0, at, d }, now) {
  const sheet = ink.sheets[id] ?? open(ink, state, id, now), { log } = sheet, no = (why) => ({ no: why, at: log.length });
  if (!isAt(at) || typeof d !== 'string' || !d || d.length > LIMITS.batch) return no('bad');
  if (v !== sheet.v) return no('again');
  if (at > log.length) return no('gap');
  const known = log.length - at;
  if (known && log.slice(at, at + d.length) !== d.slice(0, known)) return no('again');
  if (d.length <= known) return { at: log.length, d: '' };
  const fresh = known ? d.slice(known) : d, spare = Math.min(LIMITS.burst, sheet.spare + (Math.max(0, now - sheet.at) * LIMITS.second) / 1000);
  if (fresh.length > spare) return no('fast');
  const { pen, error } = check(sheet.pen, fresh);
  if (error) return no(error === 'full' ? 'full' : 'bad');
  Object.assign(sheet, { log: log + fresh, pen, spare: spare - fresh.length, at: now });
  return { at: log.length, d: fresh };
}

/** Lo que le falta a quien ya tiene `have` letras: { v, at, d }. Si lo suyo es de antes de borrarla, todo. */
export function read(ink, id, { v = 0, have = 0 } = {}) {
  const sheet = own(ink, id);
  if (!sheet) return { v: 0, at: 0, d: '' };
  const at = v === sheet.v && isAt(have) && have <= sheet.log.length ? have : 0;
  return { v: sheet.v, at, d: sheet.log.slice(at) };
}
/** El profe la deja en blanco: lo que había no vuelve, ni deshaciendo. */
export function wipe(ink, id, now) {
  const sheet = own(ink, id);
  if (sheet) ink.sheets[id] = blank(now, sheet.v + 1);
  return read(ink, id);
}
