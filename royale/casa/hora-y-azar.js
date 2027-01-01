// La hora y los dados del juego, iguales en el ordenador y en el servidor (docs/ROYALE.md §6). Al juntarlo, todo `Date` y todo `Math.random` del juego llegan aquí.
//
//   · La hora es la del servidor y va por el reloj de España: adelantar el reloj del portátil no abre un cofre ni cambia la tienda de día.
//   · Mientras corre una orden (ordenes.js), la hora está quieta y los dados salen de su número: el servidor, con los mismos, saca lo mismo.
const Nativa = globalThis['Date'], alAzar = globalThis['Math']['random'], HORA = 3_600_000;
export const momento = { desfase: 0, fijo: null, dado: null };
const ahora = () => momento.fijo ?? Nativa.now() + momento.desfase;
export const __azar = () => (momento.dado ? momento.dado() : alAzar());

/** Cuánto va España por delante de la hora universal: 2 h del último domingo de marzo al último de octubre, cambiando a la 1:00 universal; si no, 1 h. */
const cambios = new Map();
function cambio(año, mes) { const k = año * 12 + mes; if (!cambios.has(k)) { const d = new Nativa(Nativa.UTC(año, mes, 31, 1)); d.setUTCDate(31 - d.getUTCDay()); cambios.set(k, d.getTime()); } return cambios.get(k); }
function desfase(ms) { const año = new Nativa(ms).getUTCFullYear(); return Number.isNaN(año) ? 0 : ms >= cambio(año, 2) && ms < cambio(año, 9) ? 2 * HORA : HORA; }
/** De lo que marca el reloj de aquí a la hora universal. */
const deAqui = (ms) => ms - desfase(ms - desfase(ms - HORA));
const SIN_ZONA = /^\d{4}-\d\d-\d\dT[\d:.]+$/;
const analiza = (t) => (SIN_ZONA.test(t) ? deAqui(Nativa.parse(`${t}Z`)) : Nativa.parse(t));

export class __Fecha extends Nativa {
  constructor(...a) { super(a.length === 0 ? ahora() : a.length > 1 ? deAqui(Nativa.UTC(...a)) : typeof a[0] === 'string' ? analiza(a[0]) : a[0]); }
  static now() { return ahora(); }
  static parse(t) { return analiza(String(t)); }
  getTimezoneOffset() { return -desfase(this.getTime()) / 60_000; }
}
for (const q of ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds']) {
  __Fecha.prototype[`get${q}`] = function lee() { const t = this.getTime(); return new Nativa(t + desfase(t))[`getUTC${q}`](); };
  if (q !== 'Day') __Fecha.prototype[`set${q}`] = function pon(...v) { const t = this.getTime(), d = new Nativa(t + desfase(t)); d[`setUTC${q}`](...v); return this.setTime(deAqui(d.getTime())); };
}
for (const q of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) __Fecha.prototype[q] = function enLetra(idioma, o) { return Nativa.prototype[q].call(this, idioma, { timeZone: 'Europe/Madrid', ...o }); };

/** Unos dados que salen siempre igual de la misma semilla (mulberry32, como los del juego). */
export function dados(texto) {
  let a = 2166136261;
  for (let i = 0; i < texto.length; i++) a = Math.imul(a ^ texto.charCodeAt(i), 16777619);
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
