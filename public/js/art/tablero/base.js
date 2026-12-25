// TriviGalaxia · «El Gran Viaje» · CAJA DE HERRAMIENTAS de dibujo del tablero, común a las piezas y a todos los mapas.
// Atajos de SVG y de texto, curvas, la «caja de pinturas» de cada lienzo (kit) y el creador de elementos HTML.
// No dibuja nada por sí sola ni toca el documento al cargarse.
import { el, f, tint, shade, mix } from '../core.js';

export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const FONT = 'Fredoka, Nunito, system-ui, sans-serif', FONT_BODY = 'Nunito, system-ui, sans-serif';
export const INK = '#141038', NIGHT = '#03051C';
export const GOLD = ['#FFF3B0', '#FFD23F', '#F08A00'], GOLD_INK = '#7A4B00';
export const tr = (x, y, s) => `translate(${f(x)} ${f(y)})${s != null ? ` scale(${f(s * 100) / 100})` : ''}`;
export const nest = (node, x, y, w, h = w) => { node.setAttribute('x', f(x)); node.setAttribute('y', f(y)); node.setAttribute('width', f(w)); node.setAttribute('height', f(h)); return node; };
export const text = (x, y, str, size, fill, more) => el('text', { x: f(x), y: f(y), 'font-family': FONT, 'font-size': size, 'font-weight': 600, 'text-anchor': 'middle', fill, ...more }, str);
export const outlined = (x, y, str, size, fill, line = INK, w = size * 0.28, more) => text(x, y, str, size, fill, { stroke: line, 'stroke-width': f(w), 'stroke-linejoin': 'round', 'paint-order': 'stroke', ...more });
export const italic = (x, y, str, size, more) => el('text', { x: f(x), y: f(y), 'font-family': FONT_BODY, 'font-size': size, 'font-style': 'italic', 'font-weight': 800, fill: '#C9D0FF', 'text-anchor': 'middle', ...more }, str);
export const poly = (pts, close) => pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('') + (close ? 'Z' : '');
/** Curva suave (Catmull-Rom) que pasa por todos los puntos. */
export function smooth(pts) {
  if (pts.length < 3) return poly(pts);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}
/** Roca o mancha irregular cerrada. */
export function rockD(rnd, cx, cy, r, n = 7, v = 0.28) {
  const pts = [], a0 = rnd() * TAU;
  for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n, k = 1 - v + rnd() * v * 2; pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k * 0.86]); }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  let m = mid(pts[n - 1], pts[0]), d = `M${f(m[0])} ${f(m[1])}`;
  for (let i = 0; i < n; i++) { m = mid(pts[i], pts[(i + 1) % n]); d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(m[0])} ${f(m[1])}`; }
  return d + 'Z';
}
export const wait = (ms) => new Promise((res) => setTimeout(res, ms));
export const calm = () => typeof matchMedia === 'function' && (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'));
/** Elemento HTML. props: class, text, on<evento>, y el resto atributos. */
export const h = (tag, props, kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of [].concat(kids ?? [])) if (c != null && c !== false) e.append(c);
  return e;
};
export const circleD = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0`;

// ═════════════════════════ Caja de pinturas (degradados y símbolos compartidos por lienzo) ═════════════════════════
/**
 * Caja de pinturas de un lienzo: reparte degradados SIN repetirlos (memo) sobre el gestor de <defs> `d` de ese <svg>.
 * Cada lienzo tiene la suya; un mapa recibe tres en paint(): { fixed, live, top }.
 */
export function kit(d) {
  const cache = new Map();
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  return {
    d, memo,
    ball: (c) => memo(`ball${c}`, () => d.rad([[0, tint(c, 0.55)], [0.5, c], [1, shade(c, 0.38)]])),
    glow: (c, op = 0.5) => memo(`glow${c}${op}`, () => d.rad([[0, c, op], [0.5, c, op * 0.42], [1, c, 0]], 0.5, 0.5, 0.5)),
    vert: (a, b, c2) => memo(`v${a}${b}${c2}`, () => d.lin(c2 ? [[0, a], [0.5, b], [1, c2]] : [[0, a], [1, b]])),
    gold: () => memo('gold', () => d.lin([[0, GOLD[0]], [0.5, GOLD[1]], [1, GOLD[2]]], 0.2, 0, 0.8, 1)),
    /** Tapa de una casilla: la luz viene de arriba a la izquierda, como en los botones del juego. */
    cap: (c0, c1) => memo(`cap${c0}${c1}`, () => d.rad([[0, tint(c0, 0.62)], [0.5, c0], [1, mix(c0, c1, 0.82)]], 0.34, 0.26, 0.9)),
    /** Canto de una casilla (el «labio» de los botones). */
    side: (c1) => memo(`side${c1}`, () => d.lin([[0, shade(c1, 0.3)], [0.32, tint(c1, 0.12)], [0.62, c1], [1, shade(c1, 0.6)]], 0, 0, 1, 0)),
    goldSide: () => memo('goldside', () => d.lin([[0, '#A85F00'], [0.3, '#FFC93C'], [0.62, '#E0900A'], [1, '#7A4300']], 0, 0, 1, 0)),
  };
}
