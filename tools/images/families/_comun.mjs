// Paleta y utilidades SVG que comparten todas las familias de dibujos.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** Colores del juego. `tinta` para trazos y números; los demás, para rellenos. */
export const C = {
  tinta: '#1D1747', gris: '#7C7FA3', grisClaro: '#D9DCEF', papel: '#FFFFFF', papel2: '#EEF0FF',
  rosa: '#EE3F7F', azul: '#3F6DFF', naranja: '#EE7A0E', verde: '#0FA391', violeta: '#6C4DF6', amarillo: '#FFC93C',
  rojo: '#E5383B', celeste: '#4CC9F0', lima: '#8BC34A', marron: '#9A6236',
  rosaClaro: '#FFD3E2', azulClaro: '#D5E0FF', naranjaClaro: '#FFE0BF', verdeClaro: '#C9F0EA', violetaClaro: '#E2DBFF', amarilloClaro: '#FFF0C2',
};
/** Colores bien distintos entre sí, en orden, para series (sectores, barras…). */
export const SERIE = [C.azul, C.rosa, C.amarillo, C.verde, C.naranja, C.violeta, C.celeste, C.lima];

/** Número corto para el SVG: 12.3456 → 12.35 */
export const n = (x) => String(Math.round(x * 100) / 100);

/** Envuelve el contenido en un SVG completo y devuelve lo que pide la interfaz de familia. */
export const lienzo = (w, h, cuerpo) => ({
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}">${[cuerpo].flat(9).join('')}</svg>`,
  w: Math.round(w), h: Math.round(h),
});

/** Etiqueta SVG: el('circle', { cx: 5, cy: 5, r: 2, 'stroke-width': 3 }) */
export const el = (tag, attrs = {}, hijos = '') => {
  const a = Object.entries(attrs).filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => ` ${k}="${typeof v === 'number' ? n(v) : v}"`).join('');
  const dentro = [hijos].flat(9).join('');
  return dentro ? `<${tag}${a}>${dentro}</${tag}>` : `<${tag}${a}/>`;
};
export const circulo = (cx, cy, r, attrs) => el('circle', { cx, cy, r, ...attrs });
export const rect = (x, y, width, height, attrs) => el('rect', { x, y, width, height, ...attrs });
export const linea = (x1, y1, x2, y2, attrs) => el('line', { x1, y1, x2, y2, stroke: C.tinta, 'stroke-width': 4, 'stroke-linecap': 'round', ...attrs });
export const trazo = (d, attrs) => el('path', { d, ...attrs });
export const poligono = (puntos, attrs) => el('polygon', { points: puntos.map(([x, y]) => `${n(x)},${n(y)}`).join(' '), 'stroke-linejoin': 'round', ...attrs });
export const grupo = (hijos, attrs) => el('g', attrs, hijos);

/** Punto a `grados` desde las 12 en punto, en el sentido del reloj. */
export const polar = (cx, cy, r, grados) => {
  const a = (grados - 90) * Math.PI / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
/** Sector circular («quesito») entre dos ángulos contados como en polar(). */
export const sector = (cx, cy, r, desde, hasta, attrs) => {
  if (hasta - desde >= 360) return circulo(cx, cy, r, attrs);
  const [x1, y1] = polar(cx, cy, r, desde), [x2, y2] = polar(cx, cy, r, hasta);
  return trazo(`M${n(cx)} ${n(cy)}L${n(x1)} ${n(y1)}A${n(r)} ${n(r)} 0 ${hasta - desde > 180 ? 1 : 0} 1 ${n(x2)} ${n(y2)}Z`, { 'stroke-linejoin': 'round', ...attrs });
};

// ---------- Texto con contornos (en <img> no se cargan las fuentes de la página) ----------
const fuentes = {};
function fuente(peso) {
  if (!fuentes[peso]) {
    const buf = readFileSync(require.resolve(`@fontsource/fredoka/files/fredoka-latin-${peso}-normal.woff`));
    fuentes[peso] = require('opentype.js').parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  return fuentes[peso];
}
/** Ancho que ocupará un texto. Pesos: 400, 500, 600 y 700. */
export const anchoTexto = (s, size, peso = 600) => fuente(peso).getAdvanceWidth(String(s), size);
/**
 * Texto dibujado como trazado. (x, y) es el centro por defecto.
 * ancla: 'middle' | 'start' | 'end'. Con `base: true`, y es la línea base en vez del centro.
 */
export function texto(s, x, y, size, { color = C.tinta, ancla = 'middle', peso = 600, base = false, ...attrs } = {}) {
  s = String(s);
  const f = fuente(peso);
  for (const ch of s) if (ch !== ' ' && f.charToGlyphIndex(ch) === 0) throw new Error(`La tipografía no tiene el carácter «${ch}»`);
  const ancho = f.getAdvanceWidth(s, size);
  const x0 = ancla === 'middle' ? x - ancho / 2 : ancla === 'end' ? x - ancho : x;
  const alto = 0.7 * size;   // altura de las mayúsculas y las cifras
  return trazo(f.getPath(s, x0, base ? y : y + alto / 2, size).toPathData(2), { fill: color, ...attrs });
}

// ---------- Parámetros ----------
/** Entero dentro de unos límites, o un error que se entiende. */
export function entero(v, min, max, que = 'el número') {
  if (!/^-?\d{1,7}$/.test(v ?? '') || Number(v) < min || Number(v) > max) throw new Error(`${que} debe ser un entero de ${min} a ${max} (hay «${v ?? ''}»)`);
  return Number(v);
}
/** Uno de una lista, o un error con las opciones. */
export function unoDe(v, lista, que = 'el valor') {
  if (!lista.includes(v)) throw new Error(`${que} «${v ?? ''}» no existe; vale: ${lista.slice(0, 40).join(', ')}${lista.length > 40 ? '…' : ''}`);
  return v;
}
/** «Camaleón pequeño» → «camaleon-pequeno» */
export const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Cambia los id de un SVG ajeno para poder juntar varios en un mismo dibujo. Devuelve su contenido y su viewBox. */
export function incrustar(svg, prefijo) {
  const [, attrs, dentro] = /<svg([^>]*)>([\s\S]*)<\/svg>/.exec(svg);
  const caja = /viewBox="([^"]+)"/.exec(attrs)[1].split(/[\s,]+/).map(Number);
  return {
    caja,
    dentro: dentro.replace(/\bid="([^"]+)"/g, `id="${prefijo}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefijo}$1)`).replace(/href="#([^"]+)"/g, `href="#${prefijo}$1"`),
  };
}
