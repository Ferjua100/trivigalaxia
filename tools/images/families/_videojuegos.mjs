// Piezas que comparten los dibujos de Planeta Píxel: cuadros, fichas, flechas y la gente de las pantallas.
// Todo es propio y genérico: ni personajes, ni consolas, ni logotipos de nadie. Los colores son los del planeta.
import { C, L, P, chapa, circ, elip, letra, linea, mover, p, poli, rect } from './_laboratorio.mjs';
import { fallo, g, lista, n, polar } from './_trazo.mjs';
import { lamina } from './_fino.mjs';

export const AZUL = '#2E2A6B', NOCHE = '#3D3886', REJA = '#544EA3', AGUA = '#35D0BA', ROSA = '#FF6B9A', SOL = '#FFC94A', NARANJA = '#FF9250', CIELO = '#62B6FF', LILA = '#B58CFF', LIMA = '#A6DE5B', CLARO = '#F1EFFF';
/** Los siete colores de las piezas: no son los de los juegos conocidos. */
export const FICHA = ['', SOL, AGUA, ROSA, LILA, CIELO, NARANJA, LIMA];
export const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];
/** Un cuadro de pieza con su brillo. */
export const bloque = (x, y, s, color, b = 4) => [rect(x, y, s, s, p(color, b), s * 0.16), L(`M${n(x + s * 0.24)} ${n(y + s * 0.44)}V${n(y + s * 0.24)}H${n(x + s * 0.5)}`, '#fff', Math.max(3, s * 0.1))];
/** Tablero oscuro con su rejilla. */
export const panel = (x, y, c, f, s, { fondo = AZUL, reja = NOCHE, marco = 10 } = {}) => [
  rect(x - marco, y - marco, c * s + marco * 2, f * s + marco * 2, p(fondo), 16),
  Array.from({ length: f * c }, (_, i) => rect(x + (i % c) * s + 2, y + Math.floor(i / c) * s + 2, s - 4, s - 4, { fill: reja }, s * 0.12))];
export const duda = (x, y, r = 26) => [circ(x, y, r, { ...p('#FFE4EE', 4, C.senal), strokeDasharray: '8 9' }), letra('?', x, y, r * 1.5, { color: C.senal, peso: 16 })];
/** Flecha gorda que apunta a `giro` grados (0 = arriba), de unos 2·r de largo. */
export const flechon = (x, y, r, giro, color = SOL, b = 5) => mover(poli([[0, -r], [r * 0.9, -r * 0.05], [r * 0.38, -r * 0.05], [r * 0.38, r * 0.9], [-r * 0.38, r * 0.9], [-r * 0.38, -r * 0.05], [-r * 0.9, -r * 0.05]], p(color, b)), x, y, 1, giro);
export const GIRO = { arriba: 0, derecha: 90, abajo: 180, izquierda: 270 };
/** Flecha fina de un sitio a otro, para decir «se convierte en» o «va hacia». */
export function raya(x1, y1, x2, y2, color = C.tinta, w = 7, puntos = false) {
  const a = Math.atan2(y2 - y1, x2 - x1), k = w * 2.6, o = puntos ? { strokeDasharray: `1 ${n(w * 2.2)}` } : {};
  const al = (d) => `${n(x2 - k * Math.cos(a + d))} ${n(y2 - k * Math.sin(a + d))}`;
  return [L(`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`, color, w, o), L(`M${al(0.6)}L${n(x2)} ${n(y2)}L${al(-0.6)}`, color, w)];
}
export const ojos = (x, y, d, r, mx = 0, my = 0) => [-1, 1].map((s) => [circ(x + s * d, y, r, { fill: '#fff' }), circ(x + s * d + mx, y + my, r * 0.55, { fill: C.tinta })]);
/** El muñeco de las pantallas: una gota con botas y visera. (0, 0) es el suelo; mide unos 100 de alto. `mira`: 1 derecha, -1 izquierda. */
export const gota = ({ color = AGUA, mira = 1, atras = false, paso = 0, casco = ROSA } = {}) => [
  [-1, 1].map((s) => mover([P('M-11-20H9V-8Q24-7 23 4H-12Z', p('#5B4BD0', 4))], s * 15 + (paso ? s * paso * 0.5 : 0), -4 - (s === 1 ? Math.max(0, paso) : Math.max(0, -paso)) * 0.35, mira, 0)),
  P('M0-100C20-78 38-62 38-42C38-22 20-14 0-14S-38-22-38-42C-38-62-20-78 0-100Z', p(color)),
  L('M-24-46q2-14 11-22', '#fff', 6),
  atras ? [P('M-30-66Q0-52 30-66L24-76Q0-66-24-76Z', p(casco, 4)), P('M14-62l26 10l-22 6Z', p(casco, 4))] : [P('M-31-62Q0-50 31-62L24-77Q0-68-24-77Z', p(casco, 4)), ojos(6 * mira, -42, 11, 9, 3 * mira, 0), L(`M${6 * mira - 7}-25q7 7 14 0`, C.tinta, 4)]];
/** Árbol redondo, casa y nube, para los paisajes de las pantallas. (0, 0): el suelo. */
export const arbol = (x, y, k = 1, color = '#4FBF7B') => mover([rect(-7, -32, 14, 34, p('#9A6A3F', 4), 3), circ(0, -58, 32, p(color, 4)), L('M-16-62q3-12 13-14', '#CFF3DA', 5)], x, y, k);
export const nube = (x, y, k = 1) => mover(P('M-46 14Q-62 12-58-4Q-54-18-38-14Q-30-38-6-32Q14-42 26-22Q50-28 54-6Q56 14 38 14Z', p('#fff', 4)), x, y, k);
export const recorte = (x, y, w, h, cuerpo, { fondo = '#fff', borde = 6, r = 0 } = {}) => [
  `<svg x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}">${[rect(0, 0, w, h, { fill: fondo }), cuerpo].flat(12).filter((t) => t !== false).join('')}</svg>`, rect(x, y, w, h, p('none', borde), r)];
export { C, L, P, chapa, circ, elip, fallo, g, lamina, letra, linea, lista, mover, n, p, polar, poli, rect };
