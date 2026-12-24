// TriviGalaxia — los mensajes de sus clases que un profe tiene por revisar, dichos en una línea (docs/CRUCIGRAMAS.md §12.4).
// Lo usan Inicio, Mis clases y la clase. Va aparte para que Inicio no cargue Mis clases.

import { plural } from '/js/core/dom.js';

/** `a`: { n, help } (GET /api/groups). Una posible petición de ayuda va siempre por delante: con prisa, un número a secas se deja para otro día. */
export function porRevisar({ n = 0, help = 0 } = {}) {
  const otros = n - help;
  if (!help) return n ? `${plural(n, 'mensaje', 'mensajes')} por revisar` : '';
  return `Puede que alguien pida ayuda${otros > 0 ? ` · ${plural(otros, 'mensaje más', 'mensajes más').replace(' ', '\u00a0')} por revisar` : ''}`;
}
/** Suma los avisos de varias clases. */
export const sumarAvisos = (list) => list.reduce((s, a) => ({ n: s.n + a.n, help: s.help + a.help }), { n: 0, help: 0 });
