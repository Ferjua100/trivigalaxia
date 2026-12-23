// TriviGalaxia — glifos SVG internos del sistema de diseño (moneda, gema, estrella, corazón,
// llama, formas de respuesta, flechas...). Son los mínimos que necesitan los componentes para
// funcionar solos; la iconografía completa del juego la aporta js/art (icon(name)).
//
//   import { glyph } from '/js/ui/glyphs.js';
//   glyph('coin')                 → <svg> de 1em (hereda tamaño por CSS)
//   glyph('gem', { size: 32 })    → con width/height fijos en px
//   glyph('check', { title: 'Correcto' })   // accesible; sin title lleva aria-hidden

import { s } from '../core/dom.js';
import { safeArt, isArtIcon } from '../core/art.js';

const P = (d, attrs = {}) => s('path', { d, ...attrs });
const C = (cx, cy, r, attrs = {}) => s('circle', { cx, cy, r, ...attrs });
const STAR = 'M16 2.6l3.9 8.3 9 1.2-6.6 6.3 1.7 9-8-4.4-8 4.4 1.7-9L3.1 12.1l9-1.2z';
const HEART = 'M16 28.2C6.5 21.6 2.6 16.4 2.6 11.3 2.6 7.2 5.8 4 9.8 4c2.5 0 4.8 1.3 6.2 3.3C17.4 5.3 19.7 4 22.2 4c4 0 7.2 3.2 7.2 7.3 0 5.1-3.9 10.3-13.4 16.9z';
const line = { fill: 'none', stroke: 'currentColor', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

const DRAW = {
  /* ---- monedas y premios (a todo color) ---- */
  coin: () => [
    C(16, 17.4, 13, { fill: '#B86A00' }),
    C(16, 15, 13, { fill: '#FFC93C' }),
    P('M16 2a13 13 0 0 1 13 13H3A13 13 0 0 1 16 2z', { fill: '#FFDD6B' }),
    C(16, 15, 9.2, { fill: 'none', stroke: '#E08A00', 'stroke-width': 1.8 }),
    P('M16 8.4l2 4.2 4.6.6-3.4 3.2.9 4.6-4.1-2.3-4.1 2.3.9-4.6-3.4-3.2 4.6-.6z', { fill: '#FFF1B0', stroke: '#E08A00', 'stroke-width': 1, 'stroke-linejoin': 'round' }),
    P('M6.2 11.5A10.6 10.6 0 0 1 12.6 5', { fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: .9 }),
  ],
  gem: () => [
    P('M16 30.5L2.5 13.5 8.6 4.5h14.8l6.1 9z', { fill: '#0E6FC4' }),
    P('M16 28L2.5 12 8.6 3h14.8l6.1 9z', { fill: '#5CE1FF' }),
    P('M2.5 12h27L16 28z', { fill: '#2BB3F3' }),
    P('M11 12l5 16 5-16z', { fill: '#7BEAFF' }),
    P('M8.6 3L11 12H2.5zM23.4 3L21 12h8.5z', { fill: '#9BEFFF' }),
    P('M8.6 3h14.8L21 12H11z', { fill: '#D9FAFF' }),
    P('M16 28L2.5 12 8.6 3h14.8l6.1 9z', { fill: 'none', stroke: '#fff', 'stroke-width': 1.2, 'stroke-linejoin': 'round', opacity: .65 }),
  ],
  star: () => [
    P(STAR, { fill: '#E39A00', stroke: '#E39A00', 'stroke-width': 3, 'stroke-linejoin': 'round', transform: 'translate(0 1.6)' }),
    P(STAR, { fill: '#FFD23F', stroke: '#FFD23F', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    P('M16 2.6l3.9 8.3 9 1.2-3 2.9H6.1l-3-2.9 9-1.2z', { fill: '#FFE680', stroke: '#FFE680', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    s('ellipse', { cx: 11.6, cy: 10.4, rx: 2.6, ry: 1.5, fill: '#fff', opacity: .85, transform: 'rotate(-32 11.6 10.4)' }),
  ],
  starEmpty: () => [
    P(STAR, { fill: 'rgba(3,5,25,.45)', stroke: 'rgba(255,255,255,.3)', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }),
  ],
  heart: () => [
    P(HEART, { fill: '#B81E3F', transform: 'translate(0 1.6)' }),
    P(HEART, { fill: '#FF5B77' }),
    P('M16 7.3C14.6 5.3 12.3 4 9.8 4 5.8 4 2.6 7.2 2.6 11.3c0 1 .2 2 .5 3h25.8c.3-1 .5-2 .5-3C29.4 7.2 26.2 4 22.2 4c-2.5 0-4.8 1.3-6.2 3.3z', { fill: '#FF7F96' }),
    s('ellipse', { cx: 9.4, cy: 9.4, rx: 2.8, ry: 1.8, fill: '#fff', opacity: .8, transform: 'rotate(-35 9.4 9.4)' }),
  ],
  heartEmpty: () => [
    P(HEART, { fill: 'rgba(3,5,25,.45)', stroke: 'rgba(255,255,255,.3)', 'stroke-width': 2.2, 'stroke-linejoin': 'round' }),
  ],
  flame: () => [
    P('M16 1.5c1 5.5 9.5 9 9.5 18A9.6 9.6 0 0 1 16 30.5 9.6 9.6 0 0 1 6.5 19.5c0-3.4 1.6-5.6 3.2-7.6.6 2.2 1.6 3.3 2.9 3.9C12 10.5 13.5 5.5 16 1.5z', { fill: '#FF6B1A' }),
    P('M16 9.5c.8 4 6 6.2 6 11.5a6 6 0 0 1-12 0c0-2.2 1-3.6 2-4.9.4 1.4 1.1 2.1 1.9 2.5-.3-3.6.6-6.4 2.1-9.1z', { fill: '#FFB020' }),
    P('M16 17.5c.5 2.2 3 3.3 3 5.8a3 3 0 0 1-6 0c0-2.5 2.5-3.6 3-5.8z', { fill: '#FFF1B0' }),
  ],
  bolt: () => [ // XP
    C(16, 16, 14, { fill: '#6F3FE0' }), C(16, 15, 13, { fill: '#B58CFF' }),
    P('M16 2a13 13 0 0 1 13 13H3A13 13 0 0 1 16 2z', { fill: '#CDB1FF' }),
    P('M18.5 5.5L9 17h5.5l-2 9.5L22.5 14H17z', { fill: '#fff', stroke: '#6F3FE0', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }),
  ],
  trophy: () => [
    P('M9 4h14v8a7 7 0 0 1-14 0z', { fill: '#FFC93C' }),
    P('M9 6H4.5c0 5 2 8 6 8.5M23 6h4.5c0 5-2 8-6 8.5', { fill: 'none', stroke: '#E08A00', 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    P('M9 4h14v3H9z', { fill: '#FFE89A' }),
    P('M14 18.5h4V23h-4z', { fill: '#E08A00' }),
    P('M9.5 23h13a1.5 1.5 0 0 1 1.5 1.5V28h-16v-3.5A1.5 1.5 0 0 1 9.5 23z', { fill: '#B86A00' }),
    P('M12.5 7v5.5', { fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: .8 }),
  ],
  crown: () => [
    P('M4 24L2.5 9.5l7.5 6L16 5l6 10.5 7.5-6L28 24z', { fill: '#FFC93C', stroke: '#E08A00', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }),
    P('M4 24h24v3.5H4z', { fill: '#E08A00' }),
    C(16, 5, 2.2, { fill: '#FF5B77' }), C(2.5, 9.5, 1.8, { fill: '#5CE1FF' }), C(29.5, 9.5, 1.8, { fill: '#5CE1FF' }),
    P('M8.5 20.5h15', { fill: 'none', stroke: '#FFF1B0', 'stroke-width': 2, 'stroke-linecap': 'round' }),
  ],
  /* ---- formas de las respuestas (blancas) ---- */
  tri: () => [P('M16 4.5L29 26.5H3z', { fill: '#fff', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round' })],
  diamond: () => [P('M16 3l12 13-12 13L4 16z', { fill: '#fff', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round' })],
  circle: () => [C(16, 16, 12.5, { fill: '#fff' })],
  square: () => [s('rect', { x: 4.5, y: 4.5, width: 23, height: 23, rx: 4.5, fill: '#fff' })],
  /* ---- trazos (heredan currentColor) ---- */
  check: () => [P('M6 17l7 7L26.5 9', { ...line, 'stroke-width': 5 })],
  cross: () => [P('M8 8l16 16M24 8L8 24', { ...line, 'stroke-width': 5 })],
  back: () => [P('M19.5 6L9 16l10.5 10', { ...line, 'stroke-width': 5 })],
  next: () => [P('M12.5 6L23 16 12.5 26', { ...line, 'stroke-width': 5 })],
  up: () => [P('M6 20l10-10 10 10', line)],
  down: () => [P('M6 12l10 10 10-10', line)],
  close: () => [P('M8 8l16 16M24 8L8 24', { ...line, 'stroke-width': 5 })],
  plus: () => [P('M16 6v20M6 16h20', { ...line, 'stroke-width': 5 })],
  minus: () => [P('M6 16h20', { ...line, 'stroke-width': 5 })],
  backspace: () => [P('M12 6h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H12L3 16z', { ...line, 'stroke-width': 3 }), P('M15 12l8 8M23 12l-8 8', { ...line, 'stroke-width': 3 })],
  lock: () => [
    P('M10 14V10a6 6 0 0 1 12 0v4', { fill: 'none', stroke: 'currentColor', 'stroke-width': 3.6, 'stroke-linecap': 'round' }),
    s('rect', { x: 6, y: 13.5, width: 20, height: 15, rx: 4, fill: 'currentColor' }),
    C(16, 20, 2.2, { fill: 'rgba(3,5,25,.55)' }), P('M16 21v3.5', { stroke: 'rgba(3,5,25,.55)', 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
  ],
  sound: () => [P('M5 12h5l7-6v20l-7-6H5z', { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round' }), P('M21.5 11.5a6.5 6.5 0 0 1 0 9M25 8a11.5 11.5 0 0 1 0 16', { ...line, 'stroke-width': 3 })],
  mute: () => [P('M5 12h5l7-6v20l-7-6H5z', { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round' }), P('M22 12.5l7 7M29 12.5l-7 7', { ...line, 'stroke-width': 3 })],
  music: () => [P('M12 23V7l14-3v16', { ...line, 'stroke-width': 3 }), C(8.5, 23, 4, { fill: 'currentColor' }), C(22.5, 20, 4, { fill: 'currentColor' })],
  speak: () => [P('M4 8a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H14l-7 6v-6a4 4 0 0 1-3-4z', { fill: 'currentColor' }), P('M10 11h12M10 15.5h8', { fill: 'none', stroke: 'rgba(3,5,25,.6)', 'stroke-width': 2.6, 'stroke-linecap': 'round' })],
  zoom: () => [C(13.5, 13.5, 8.5, { fill: 'none', stroke: 'currentColor', 'stroke-width': 3.8 }), P('M20 20l7.5 7.5M13.5 10v7M10 13.5h7', { ...line, 'stroke-width': 3.4 })],
  clock: () => [C(16, 17, 11.5, { fill: 'none', stroke: 'currentColor', 'stroke-width': 3.6 }), P('M16 10.5V17l4.5 3M12.5 3h7', { ...line, 'stroke-width': 3.4 })],
  info: () => [C(16, 16, 13, { fill: 'currentColor' }), P('M16 14.5V23', { stroke: 'rgba(3,5,25,.7)', 'stroke-width': 3.6, 'stroke-linecap': 'round' }), C(16, 9.5, 2.1, { fill: 'rgba(3,5,25,.7)' })],
  warn: () => [P('M16 3.5L30 27.5H2z', { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linejoin': 'round' }), P('M16 12v7.5', { stroke: 'rgba(3,5,25,.7)', 'stroke-width': 3.4, 'stroke-linecap': 'round' }), C(16, 23.5, 2, { fill: 'rgba(3,5,25,.7)' })],
  gear: () => [P('M13.5 2.5h5l.8 3.7 2.7 1.2 3.3-1.9 3.5 3.5-1.9 3.3 1.2 2.7 3.7.8v5l-3.7.8-1.2 2.7 1.9 3.3-3.5 3.5-3.3-1.9-2.7 1.2-.8 3.7h-5l-.8-3.7-2.7-1.2-3.3 1.9-3.5-3.5 1.9-3.3-1.2-2.7-3.7-.8v-5l3.7-.8 1.2-2.7-1.9-3.3 3.5-3.5 3.3 1.9 2.7-1.2z', { fill: 'currentColor', transform: 'translate(1.6 1.6) scale(.9)' }), C(16, 16, 4.5, { fill: 'rgba(3,5,25,.6)' })],
  dots: () => [C(7, 16, 3, { fill: 'currentColor' }), C(16, 16, 3, { fill: 'currentColor' }), C(25, 16, 3, { fill: 'currentColor' })],
  robot: () => [s('rect', { x: 6, y: 10, width: 20, height: 16, rx: 5, fill: 'currentColor' }), C(12, 17, 2.4, { fill: 'rgba(3,5,25,.7)' }), C(20, 17, 2.4, { fill: 'rgba(3,5,25,.7)' }), P('M16 10V5', { ...line, 'stroke-width': 2.6 }), C(16, 4, 2.2, { fill: 'currentColor' })],
};

/** Nombres disponibles. */
export const GLYPHS = Object.keys(DRAW);

// La moneda y la gema son las ILUSTRADAS del arte (coinEl / gemEl): una sola moneda en todo el juego.
// Si el arte fallara, se dibuja el glifo interno de respaldo.
const ART_GLYPH = { coin: 'coinEl', gem: 'gemEl' };

/**
 * Devuelve un <svg>. opts: { size (px o cadena CSS), title, class }.
 * Sin `size` mide 1em × 1em (o lo que diga el CSS del componente que lo aloja).
 */
export function glyph(name, opts = {}) {
  const size = opts.size;
  const cls = ['glyph', `glyph--${name}`, ...String(opts.class ?? '').split(/\s+/).filter(Boolean)];
  if (ART_GLYPH[name]) {
    const a = safeArt(ART_GLYPH[name], { size: null, title: opts.title });
    if (a) { a.classList.add(...cls); a.setAttribute('width', size ?? '1em'); a.setAttribute('height', size ?? '1em'); return a; }
  }
  const draw = DRAW[name] ?? DRAW.dots;
  const el = s('svg', {
    viewBox: '0 0 32 32', class: cls,
    width: size ?? '1em', height: size ?? '1em',
    ...(opts.title ? { role: 'img', 'aria-label': opts.title } : { 'aria-hidden': 'true' }),
    focusable: 'false',
  }, draw());
  return el;
}

/** Formas de las cuatro respuestas, en orden: ▲ ◆ ● ■ */
export const ANSWER_SHAPES = ['tri', 'diamond', 'circle', 'square'];
export const ANSWER_SHAPE_NAMES = ['triángulo', 'rombo', 'círculo', 'cuadrado'];

/**
 * Convierte un «icono» flexible en nodo. Acepta, por este orden:
 *   nodo → tal cual · función → su resultado · nombre de glifo interno ('check', 'back', 'coin'...) → glifo ·
 *   nombre de icono del arte ('tienda', 'misiones', 'cofre-oro', 'fifty'...; ver icon() en /js/art/icons.js) → icono ilustrado ·
 *   cualquier otra cadena (emoji) → <span class="emoji">.
 * Así, en TODOS los componentes, `icon: 'tienda'` pinta el icono propio del juego.
 */
export function iconNode(icon) {
  if (icon == null || icon === false) return null;
  if (icon instanceof Node) return icon;
  if (typeof icon === 'function') return iconNode(icon());
  if (typeof icon === 'string' && DRAW[icon]) return glyph(icon);
  if (isArtIcon(icon)) { const a = safeArt('icon', icon, { size: null }); if (a) { a.classList.add('icon-art'); return a; } }
  const span = document.createElement('span');
  span.className = 'emoji'; span.setAttribute('aria-hidden', 'true'); span.textContent = String(icon);
  return span;
}

/** Icono del arte por nombre, dimensionado por CSS (1.3em por defecto). artIcon('tienda') · artIcon('fuego', { size: 28, mono: true }) */
export function artIcon(name, opts = {}) {
  const a = safeArt('icon', name, { size: null, ...opts });
  if (a) { a.classList.add('icon-art'); return a; }
  return iconNode('dots');
}
