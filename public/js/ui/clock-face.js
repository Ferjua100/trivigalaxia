// TriviGalaxia — el dibujo de los relojes de «poner el reloj» (docs/HACER.md §7): la esfera, las agujas y las cifras del digital. Solo pinta: lo
// que se toca está en clock.js, y las cuentas, en /shared/hands.js. Mismo aire que los dibujos `reloj:` (tools/images/families/reloj.mjs).
//
// El radio de la esfera mide 100 y el centro está en (0, 0): así las medidas de DIAL se leen en tantos por ciento.

import { h, s } from '../core/dom.js';
import { DIAL, clockAngles, clockDigits, isDigital } from '/shared/hands.js';

const INK = '#1D1747', YELLOW = '#FFD03A';
const ROMANS = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
/** Medio lado del dibujo: la esfera (100), el aro amarillo y la punta de la larga, que asoma por él. */
export const HALF = 114;
export const SHORT_AT = DIAL.short * 100, LONG_AT = DIAL.long * 100;
/** Punto a `r` del centro con el ángulo de un reloj: 0 arriba, 90 a la derecha. */
export const polar = (r, degrees) => [r * Math.sin((degrees * Math.PI) / 180), -r * Math.cos((degrees * Math.PI) / 180)];
const fix = (n) => Number(n.toFixed(2));

/** Aro, esfera, rayitas y números. `face`: numeros, romanos o rayas. */
export function dialArt(face, { small = false } = {}) {
  const bare = face === 'rayas', ticks = [];
  for (let i = 0; i < 60; i += 1) {
    const five = i % 5 === 0;
    if (small && !five) continue;
    const [x1, y1] = polar(97, i * 6), [x2, y2] = polar(bare && five ? 82 : five ? 90 : 92.5, i * 6);
    ticks.push(s('path', { d: `M${fix(x1)} ${fix(y1)}L${fix(x2)} ${fix(y2)}`, stroke: five ? INK : '#7C82A3', 'stroke-width': bare && five ? 5.4 : five ? 3.4 : 1.5, 'stroke-linecap': 'round' }));
  }
  const names = bare ? [] : Array.from({ length: 12 }, (_, i) => {
    const r = face === 'romanos' ? 79 : i === 10 ? 76.5 : i === 11 ? 78.5 : 80.5;      // el 10 y el 11, más adentro: no pisan su raya
    const [x, y] = polar(r, i * 30), flip = i > 3 && i < 9 ? 180 : 0;
    return s('text', { class: ['clk__num', face === 'romanos' ? 'clk__num--roman' : null], x: 0, y: 0, dy: '.355em', 'text-anchor': 'middle', transform: `translate(${fix(x)} ${fix(y)})${face === 'romanos' ? ` rotate(${i * 30 + flip})` : ''}` }, face === 'romanos' ? ROMANS[i] : String(i || 12));
  });
  return s('g', s('circle', { class: 'clk__rim', r: 106, fill: YELLOW, stroke: INK, 'stroke-width': 4 }), s('path', { d: 'M-78-66A102 102 0 0 1-20-100', fill: 'none', stroke: '#FFF0B3', 'stroke-width': 5, 'stroke-linecap': 'round' }),
    s('circle', { class: 'clk__plate', r: 100, fill: '#fff', stroke: INK, 'stroke-width': 2.6 }), ticks, names);
}

// Las agujas, apuntando a las 12. La corta es gruesa y acaba en un asa llena, con una «h»; la larga es fina y su asa es un aro: por el agujero se
// lee el número que señala, y la punta sale por el borde del reloj para contar rayitas.
const SHORT_STEM = 'M-7 13L-8-38H8L7 13Q0 18-7 13Z', SHORT_TIP = `M-8.500-${SHORT_AT + 13}L0-${SHORT_AT + 24}L8.500-${SHORT_AT + 13}Z`;
const LONG_STEM = 'M-4.500 20L-4-68H4L4.500 20Q0 24-4.500 20Z', LONG_TIP = 'M-7.500-109.500L0-97L7.500-109.500Q0-114-7.500-109.500Z';
const KNOB = 16.4;
export function shortHand({ knob = true } = {}) {
  return s('g', { class: 'clk__hand clk__hand--short' }, s('path', { class: 'clk__fill', d: SHORT_STEM }), knob ? s('path', { class: 'clk__fill', d: SHORT_TIP }) : s('path', { class: 'clk__fill', d: 'M-8-30L0-56L8-30Z' }),
    knob ? s('circle', { class: 'clk__halo', cy: -SHORT_AT, r: KNOB + 3.6 }) : null, knob ? s('circle', { class: 'clk__fill clk__knob', cy: -SHORT_AT, r: KNOB }) : null);
}
export function longHand({ knob = true } = {}) {
  return s('g', { class: 'clk__hand clk__hand--long' }, s('path', { class: 'clk__fill', d: LONG_STEM }), knob ? s('path', { class: 'clk__fill clk__tip', d: LONG_TIP }) : s('path', { class: 'clk__fill', d: 'M-4.500-60L0-92L4.500-60Z' }),
    knob ? s('circle', { class: 'clk__halo', cy: -LONG_AT, r: KNOB + 3 }) : null, knob ? s('circle', { class: 'clk__ring-in', cy: -LONG_AT, r: KNOB - 2.4 }) : null, knob ? s('circle', { class: 'clk__ring', cy: -LONG_AT, r: KNOB - 2.4 }) : null);
}
export const hubArt = () => s('g', s('circle', { r: 8.5, fill: INK }), s('circle', { r: 3, fill: YELLOW }));
export const dialSvg = (cls, ...nodes) => s('svg', { class: cls, viewBox: `${-HALF} ${-HALF} ${HALF * 2} ${HALF * 2}`, 'aria-hidden': 'true', focusable: 'false' }, ...nodes);

/** Un reloj de agujas quieto, para miniaturas: `kind` 'ok' | 'bad' pinta el aro. */
function dialThumb(n, face, kind) {
  const { short, long } = clockAngles(n), a = shortHand({ knob: false }), b = longHand({ knob: false });
  a.setAttribute('transform', `rotate(${short})`); b.setAttribute('transform', `rotate(${long})`);
  return dialSvg(`clkthumb__svg${kind ? ` is-${kind}` : ''}`, dialArt(face, { small: true }), b, a, hubArt());
}

// Siete segmentos: a arriba, b y c derecha, d abajo, e y f izquierda, g centro. Como en `reloj-digital:`.
const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const PLACES = { a: [0, 0, 0], g: [0, 60, 0], d: [0, 120, 0], f: [-3, 3, 1], b: [57, 3, 1], e: [-3, 63, 1], c: [57, 63, 1] };
const bar = (key) => { const [x, y, up] = PLACES[key]; return up ? `M${x} ${y + 3}l7 7v37l-7 7l-7-7v-37z` : `M${x + 3} ${y}l7-7h37l7 7l-7 7h-37z`; };
/** Una cifra de siete segmentos: `set(7)` la cambia y `set(null)` la apaga. */
export function digit() {
  const parts = Object.fromEntries(Object.keys(PLACES).map((key) => [key, s('path', { class: 'dig__seg', d: bar(key) })]));
  const el = s('svg', { class: 'dig__digit', viewBox: '-13 -10 80 140', 'aria-hidden': 'true', focusable: 'false' }, Object.values(parts));
  el.set = (value) => { for (const [key, node] of Object.entries(parts)) node.classList.toggle('is-on', value !== null && SEGMENTS[value].includes(key)); return el; };
  return el;
}
/** Dos cifras juntas; si la hora solo tiene una, el hueco se queda apagado. */
export function pair(text) {
  const nodes = [digit(), digit()], el = h('span.dig__pair', nodes);
  el.set = (value) => { const [a, b] = String(value).padStart(2, ' '); nodes[0].set(a === ' ' ? null : Number(a)); nodes[1].set(Number(b)); return el; };
  return el.set(text);
}
export const colon = () => h('span.dig__colon', { aria: { hidden: 'true' } }, h('i'), h('i'));
export function screen(n, face) {
  const [hour, minute] = clockDigits(n, face);
  return h('span.dig__screen', pair(hour), colon(), pair(minute));
}

/** El reloj de una hora en pequeño, el que toque según la esfera. */
export const clockArt = (n, face, kind = null) => (isDigital(face) ? h('span', { class: ['clkthumb__dig', kind ? `is-${kind}` : null], aria: { hidden: 'true' } }, screen(n, face)) : dialThumb(n, face, kind));
