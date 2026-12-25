// TriviGalaxia — el dibujo de las monedas y los billetes de «pagar con monedas» (docs/HACER.md §8): sencillos y propios, como los de `dinero:`
// (tools/images/families/medida.mjs), nunca copias. Se distinguen por tamaño, borde y número, también sin ver los colores.

import { s } from '../core/dom.js';
import { isNote } from '/shared/hands.js';

const INK = '#1D1747';
/** Lo que mide cada una respecto a la de 2 €: el orden es el de verdad (la de 5 céntimos es más grande que la de 10). Los billetes, su alto. */
const SIZES = { 1: 0.7, 2: 0.76, 10: 0.8, 5: 0.84, 20: 0.88, 100: 0.92, 50: 0.96, 200: 1, 500: 0.84, 1000: 0.88, 2000: 0.92, 5000: 0.96, 10000: 1, 20000: 1 };
const NOTE_RATIO = 1.72;
const NOTES = { 500: ['#D5D9E3', '#5F677D'], 1000: ['#F8B4AE', '#A93329'], 2000: ['#B0D3F8', '#23599B'], 5000: ['#FBCF98', '#9C5608'], 10000: ['#BCE4B0', '#2F6E26'], 20000: ['#F8E596', '#7C6107'] };

/** Lo que ocupa una pieza si la moneda de 2 € mide `unit` píxeles. @returns {{ w: number, h: number }} */
export function pieceSize(value, unit) {
  const tall = SIZES[value] * unit;
  return { w: isNote(value) ? tall * NOTE_RATIO : tall, h: tall };
}
/** La más pequeña de unas cuantas, en partes de la de 2 €. */
export const smallest = (values) => Math.min(...values.map((value) => SIZES[value]));

const text = (value, x, y, size, color = INK) => s('text', { class: 'piece__text', x, y, dy: '.355em', 'font-size': size, fill: color, 'text-anchor': 'middle' }, value);
/** Contorno ondulado: el borde de las de 20 y 50 céntimos. */
function wavy(r, waves, depth) {
  const steps = waves * 6;
  return `${Array.from({ length: steps }, (_, i) => { const a = (i / steps) * Math.PI * 2, at = r - depth + depth * Math.cos(a * waves); return `${i ? 'L' : 'M'}${(at * Math.sin(a)).toFixed(1)} ${(-at * Math.cos(a)).toFixed(1)}`; }).join('')}Z`;
}
const EDGE = { 20: wavy(47, 7, 3.2), 50: wavy(47, 18, 2.2) };

function coin(value) {
  const copper = value <= 5, golden = value >= 10 && value <= 50, euros = value >= 100;
  const out = copper ? '#D0804E' : golden || value === 100 ? '#F0BE35' : '#CBD1E1', inner = copper ? '#EDB08A' : golden ? '#FCE394' : value === 100 ? '#E8ECF5' : '#F8D968';
  const body = { fill: out, stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' };
  return s('svg', { class: 'piece__svg', viewBox: '-50 -50 100 100', 'aria-hidden': 'true', focusable: 'false' },
    EDGE[value] ? s('path', { ...body, d: EDGE[value] }) : s('circle', { ...body, r: 47 }), s('circle', { r: euros ? 34 : 37.5, fill: inner, ...(euros && { stroke: INK, 'stroke-width': 1.6, 'stroke-opacity': 0.35 }) }),
    s('path', { d: 'M-33-20A38.500 38.500 0 0 1-12-36.500', fill: 'none', stroke: '#fff', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.75 }),
    euros ? [text(String(value / 100), -9, 1, 52), text('€', 17, 2, 31)] : [text(String(value), 0, -8, value > 9 ? 44 : 48), text('cént.', 0, 21, 19)]);
}
function note(value) {
  const [paper, dark] = NOTES[value], label = String(value / 100), w = 172, size = label.length > 2 ? 44 : 54;
  return s('svg', { class: 'piece__svg', viewBox: '0 0 172 100', 'aria-hidden': 'true', focusable: 'false' },
    s('rect', { x: 2.5, y: 2.5, width: w - 5, height: 95, rx: 9, fill: paper, stroke: INK, 'stroke-width': 4.5 }), s('rect', { x: 10, y: 10, width: w - 20, height: 80, rx: 4, fill: 'none', stroke: dark, 'stroke-width': 2.5, opacity: 0.65 }),
    s('path', { d: 'M126 82V44a16 16 0 0 1 32 0v38M121 82h42', fill: '#fff', 'fill-opacity': 0.75, stroke: dark, 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    text(label, label.length > 2 ? 50 : label.length > 1 ? 44 : 38, 51, size, dark), text('€', label.length > 2 ? 100 : label.length > 1 ? 92 : 72, 52, 36, dark));
}
/** El dibujo de una moneda o un billete. */
export const pieceArt = (value) => (isNote(value) ? note(value) : coin(value));

/** La caja registradora que se abre al acertar: el cajón (`.register__drawer`) lo mueve pay.js, y lo que marca lo pone quien la pinta. */
export function registerArt(amount) {
  const o = { stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' };
  return s('svg', { class: 'register', viewBox: '0 0 220 172', 'aria-hidden': 'true', focusable: 'false' },
    s('g', { class: 'register__drawer' }, s('path', { ...o, d: 'M22 128h176l12 34H10z', fill: '#B87333' }), s('path', { d: 'M34 134h152l7 20H27z', fill: '#5C3413' }),
      [[52, '#CBD1E1'], [80, '#F0BE35'], [108, '#D0804E'], [136, '#F0BE35'], [164, '#CBD1E1']].map(([x, fill]) => s('ellipse', { cx: x, cy: 145, rx: 13, ry: 7, fill, stroke: INK, 'stroke-width': 2.5 }))),
    s('path', { ...o, d: 'M24 82h172l12 46H12z', fill: '#8A5CF0' }), s('path', { ...o, d: 'M12 126h196v14H12z', fill: '#6427C9' }), s('path', { ...o, d: 'M44 58h132l14 24H30z', fill: '#A581FF' }),
    s('rect', { ...o, x: 48, y: 6, width: 124, height: 48, rx: 10, fill: '#1C2344' }), s('path', { ...o, d: 'M102 54h16v8h-16z', fill: '#1C2344' }),
    s('text', { class: 'register__sum', x: 110, y: 31, dy: '.355em', 'text-anchor': 'middle', fill: '#38E2B0', 'font-size': amount.length > 9 ? 20 : amount.length > 7 ? 23 : 29 }, amount),
    [0, 1, 2, 3, 4].flatMap((i) => [0, 1].map((k) => s('rect', { x: 46 + i * 27 - k * 3, y: 89 + k * 17, width: 20, height: 12, rx: 4, fill: ['#FFD03A', '#fff', '#fff', '#FF82B2', '#4DBB5A'][(i + k) % 5], stroke: INK, 'stroke-width': 2 }))));
}
