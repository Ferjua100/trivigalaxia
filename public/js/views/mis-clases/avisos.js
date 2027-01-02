// TriviGalaxia — lo que un profe tiene pendiente con los mensajes de sus clases, dicho en una línea (docs/CRUCIGRAMAS.md §12.4).
// Lo usan Inicio, Mis clases y la clase. Va aparte para que Inicio no cargue Mis clases.

import { plural } from '/js/core/dom.js';

/**
 * `a`: { n, help, waiting } (GET /api/groups). Una posible petición de ayuda va siempre por delante: con prisa, un número a secas se deja para otro
 * día. Quienes esperan el visto bueno, al final (`waiting` es 0 con los mensajes escritos y el clan apagados). `clan`, solo si hay: lo que hay que mirar en el chat del clan.
 */
export function porRevisar({ n = 0, help = 0, waiting = 0, clan = 0 } = {}) {
  return [mensajes(n, help), clan ? enElClan(clan) : '', waiting ? `${plural(waiting, 'alumno espera', 'alumnos esperan').replace(' ', '\u00a0')} tu visto bueno` : ''].filter(Boolean).join(' · ');
}
const enElClan = (n) => `${plural(n, 'cosa', 'cosas').replace(' ', '\u00a0')} que mirar en el clan`;
function mensajes(n, help) {
  const otros = n - help;
  if (!help) return n ? `${plural(n, 'mensaje', 'mensajes')} por revisar` : '';
  return `Puede que alguien pida ayuda${otros > 0 ? ` · ${plural(otros, 'mensaje más', 'mensajes más').replace(' ', '\u00a0')} por revisar` : ''}`;
}
/** Suma los avisos de varias clases. */
export const sumarAvisos = (list) => list.reduce((s, a) => ({ n: s.n + a.n, help: s.help + a.help, waiting: s.waiting + (a.waiting ?? 0) }), { n: 0, help: 0, waiting: 0 });
