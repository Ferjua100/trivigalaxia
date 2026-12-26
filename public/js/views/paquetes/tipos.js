// TriviGalaxia — los ocho tipos de pregunta del editor de paquetes: su dibujo, su nombre corto y un ejemplo de un vistazo.
//
//   const sel = TypePicker({ value: 'multiple', onChange: (t) => … });      // grupo de radio: un toque elige; flechas ← → ↑ ↓
//   sel.setValue('clock') · sel.value
//   TypeArt('tap')                                                           // el dibujo suelto (la lista de preguntas)

import { h, s } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { FORMAT_NAMES } from '/shared/formats.js';

/** Tipo → nombre corto, ejemplo mínimo (cabe bajo el nombre) y enunciado de muestra (el del campo vacío). */
export const TYPES = Object.freeze({
  multiple: { name: 'Elegir', hint: 'A, B, C o D', example: '¿Cuál es el río más largo de España?' },
  truefalse: { name: 'V o F', hint: '¿Es cierto?', example: 'El Tajo es el río más largo de España.' },
  match: { name: 'Unir', hint: 'vaca – leche', example: 'Une cada animal con lo que nos da.' },
  order: { name: 'Ordenar', hint: '1.º, 2.º, 3.º', example: 'Ordena estos números de menor a mayor.' },
  write: { name: 'Escribir', hint: '7 × 8 = 56', example: '¿Cuánto es 7 × 8?' },
  tap: { name: 'Mapa', hint: 'Toca Aragón', example: 'Toca Aragón.' },
  clock: { name: 'Reloj', hint: 'Pon las 4:30', example: 'Pon el reloj a las cuatro y media.' },
  pay: { name: 'Pagar', hint: 'Paga 3,40 €', example: 'Un cuento cuesta 3,40 €. Paga justo.' },
});

const INK = '#1D1747';
const box = (x, y, w, hh, fill, r = 3) => s('rect', { x, y, width: w, height: hh, rx: r, fill, stroke: INK, 'stroke-width': 2 });
const line = (d, stroke = INK, width = 2.4) => s('path', { d, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const dot = (cx, cy, r, fill) => s('circle', { cx, cy, r, fill, stroke: INK, 'stroke-width': 2 });
const word = (x, y, size, text, fill = INK) => s('text', { x, y, 'text-anchor': 'middle', 'font-size': size, fill, class: 'pqe-type__word' }, text);
const ART = {
  multiple: () => [box(3, 5, 19, 13, '#FF5B77'), box(26, 5, 19, 13, '#3D83F5'), box(3, 22, 19, 13, '#FFD23F'), box(26, 22, 19, 13, '#21C077'), line('M31 28.500l3.200 3.200 6-6.400', '#fff', 3)],
  truefalse: () => [dot(14, 20, 11.5, '#21C077'), line('M8.500 20.500l4 4 7-8', '#fff', 3.4), dot(35, 20, 11.5, '#FF5B77'), line('M30.500 15.500l9 9M39.500 15.500l-9 9', '#fff', 3.4)],
  match: () => [line('M16 11C24 11 24 29 32 29', '#FFD23F', 4), line('M16 29C24 29 24 11 32 11', '#4CC9F0', 4), box(3, 5, 13, 12, '#fff'), box(3, 23, 13, 12, '#fff'), box(32, 5, 13, 12, '#4CC9F0'), box(32, 23, 13, 12, '#FFD23F')],
  order: () => [box(4, 24, 11, 11, '#4CC9F0'), box(18.5, 15, 11, 20, '#FFD23F'), box(33, 5, 11, 30, '#FF9F1C'), word(9.5, 33, 9, '1'), word(24, 33, 9, '2'), word(38.5, 33, 9, '3')],
  write: () => [box(3, 10, 42, 21, '#fff', 5), word(16, 26.5, 15, '56'), line('M28 15v11', '#C2410C', 2.6), s('path', { d: 'M33 24.500L42.500 11l4 2.800L37 27.300l-4.600 1.700z', fill: '#FFD23F', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' })],
  tap: () => [s('path', { d: 'M4 10l13-5 14 5 13-5v26l-13 5-14-5-13 5z', fill: '#7FD6A4', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' }), s('path', { d: 'M17 5l14 5v26l-14-5z', fill: '#CDEFD6', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    s('path', { d: 'M24 28c-3-5-7-8-7-13a7 7 0 0 1 14 0c0 5-4 8-7 13z', fill: '#FF5B77', stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round' }), s('circle', { cx: 24, cy: 15, r: 2.6, fill: '#fff' })],
  clock: () => [dot(24, 20, 16, '#FFD23F'), s('circle', { cx: 24, cy: 20, r: 12, fill: '#fff' }), line('M24 20V11.500', '#3D83F5', 3), line('M24 20l5.500 4', '#F0524B', 3.6), s('circle', { cx: 24, cy: 20, r: 2, fill: INK }), line('M24 9.500v1M24 29.500v1M13.500 20h1M33.500 20h1', INK, 1.8)],
  pay: () => [box(3, 14, 28, 17, '#8FD3A5', 2), s('circle', { cx: 13, cy: 22.5, r: 4.5, fill: '#CDEFD6', stroke: INK, 'stroke-width': 1.6 }), dot(33, 22, 11.5, '#C9CED9'), s('circle', { cx: 33, cy: 22, r: 7.2, fill: '#FFD23F', stroke: INK, 'stroke-width': 1.4 }), word(33, 26.4, 11, '€')],
};
export const TypeArt = (t, cls = '') => s('svg', { class: ['pqe-type__art', cls], viewBox: '0 0 48 40', 'aria-hidden': 'true', focusable: 'false' }, ART[t]());

export function TypePicker({ value = 'multiple', onChange, label = 'Tipo de pregunta', class: cls } = {}) {
  const ids = Object.keys(TYPES);
  const buttons = ids.map((t) => h('button.pqe-type', { type: 'button', role: 'radio', title: FORMAT_NAMES[t], dataset: { t }, aria: { label: `${FORMAT_NAMES[t]}. Por ejemplo: ${TYPES[t].hint}` }, 'on:click': () => { if (t !== value) { sfx.play('select'); set(t); onChange?.(t); } } },
    TypeArt(t), h('span.pqe-type__name', TYPES[t].name), h('span.pqe-type__hint', TYPES[t].hint)));
  const el = h('div.pqe-types', { class: cls, role: 'radiogroup', aria: { label } }, buttons);
  function set(t) { value = t; buttons.forEach((btn, i) => { btn.setAttribute('aria-checked', String(ids[i] === t)); btn.tabIndex = ids[i] === t ? 0 : -1; }); }
  el.addEventListener('keydown', (e) => {
    const columns = buttons.filter((btn) => btn.offsetTop === buttons[0].offsetTop).length, at = ids.indexOf(value);
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = ids[(at + by + ids.length) % ids.length];
    sfx.play('select'); set(next); onChange?.(next); buttons[ids.indexOf(next)].focus();
  });
  el.setValue = (t) => { set(t); return el; };
  Object.defineProperty(el, 'value', { get: () => value });
  set(value);
  return el;
}
