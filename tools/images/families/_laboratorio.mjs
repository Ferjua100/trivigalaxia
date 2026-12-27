// Piezas que comparten los dibujos de Planeta Probeta: cosas de cada material, letras, flechas, agua y gente. La física está en _fisica.mjs.
import { C, P, circ, elip, linea, mover as lleva, pinta, polar, poli, rect } from './_trazo.mjs';
import { lamina, letra } from './_fino.mjs';
import { PRODUCTOS } from './_productos.mjs';
import { FISICA } from './_fisica.mjs';

/** Lo que se dibuja solo a veces se escribe `condición && dibujo`: aquí se quitan los `false` que quedan. */
const limpio = (cuerpo) => [cuerpo].flat(9).filter((x) => x !== false);
export const mover = (cuerpo, ...donde) => lleva(limpio(cuerpo), ...donde);
export const p = (fill, w = 5, s = C.tinta) => pinta(fill, w, s);
export const L = (d, c = C.tinta, w = 5, o = {}) => P(d, { ...p('none', w, c), ...o });
/** Trazo con borde de tinta: cables, cuerdas, muelles, alambres. */
export const cable = (d, c = C.naranja, w = 6, b = 5) => L(d, C.tinta, w + b * 2) + L(d, c, w);
export const AGUA = '#BDE6FB', VIDRIO = '#EAF7FF', METAL = '#C9CEE2', MADERA = '#E8B878', BARRO = '#D9774B';
const deProducto = (k) => PRODUCTOS[k][2];

/** Cosas para probar: cada una centrada en (0, 0) y dentro de un cuadro de 100 × 100. Las largas van tumbadas para cerrar un circuito. */
export const DIBUJOS = {
  clavo: () => [rect(-46, -17, 11, 34, p(METAL), 3), P('M-35-7H28L46 0L28 7H-35Z', p(METAL))],
  tornillo: () => [P('M-46-13L-34-19V19L-46 13Z', p(METAL)), P('M-34-9H34L46 0L34 9H-34Z', p(METAL)), L('M-22-9l-7 18M-7-9l-7 18M8-9l-7 18M23-9l-7 18', C.tinta, 4)],
  clip: () => [cable('M-22 9H22a9 9 0 0 0 0-18H-28a17 17 0 0 0 0 34H34', METAL, 6, 4)],
  tuerca: () => [P('M-40 0L-20-35H20L40 0L20 35H-20Z', p(METAL)), circ(0, 0, 16, p('#fff'))],
  llave: () => [circ(-27, 0, 20, p(C.dorado)), circ(-30, 0, 7, p('#fff', 4)), P('M-8-6H46V14H37V6H29V16H20V6H-8Z', p(C.dorado))],
  moneda: () => [circ(0, 0, 38, p(C.dorado)), circ(0, 0, 25, p(METAL, 4)), P('M0-16l5 10l11 1l-8 8l2 11l-10-5l-10 5l2-11l-8-8l11-1Z', { fill: C.grisOsc })],
  cuchara: () => [P('M-10-5C10-6 30-9 46-9V9C30 9 10 6-10 5Z', p(METAL)), elip(-27, 0, 20, 14, p(METAL)), L('M-36-3q4-5 11-5', '#fff', 4)],
  anillo: () => [circ(0, 10, 29, p('none', 21)), circ(0, 10, 29, p('none', 11, C.amarillo)), P('M-14-34H14L22-24L0-6L-22-24Z', p(C.celeste, 4))],
  aluminio: () => [P('M-46-8L-30-24L-8-17L14-26L38-16L46 4L34 20L10 15L-14 25L-38 16Z', p('#E3E7F2')), L('M-30-24L-20 2L-38 16M-20 2L10 15L14-26M10 15L38-16M-8-17L-20 2', C.grisOsc, 3)],
  cobre: () => [cable('M-46 0H-30q6-22 12 0t12 0t12 0t12 0t12 0H46', '#D9773A', 7, 4)],
  lata: () => [P('M-24-34V34Q0 48 24 34V-34Z', p(C.gris)), P('M-24-14V20Q0 32 24 20V-14Q0-2-24-14Z', p(C.verde, 4)), elip(0, -34, 24, 9, p('#E3E7F2')), L('M-6-35h12', C.tinta, 4)],
  palo: () => [rect(-47, -11, 94, 22, p(MADERA), 11), L('M-30-2H4M10 3H32', C.marron, 3)],
  tronco: () => [P('M-38-26H32V26H-38C-52 26-52-26-38-26Z', p(C.marron)), elip(32, 0, 14, 26, p('#EBC08A')), elip(32, 0, 6, 13, p('none', 3, C.marronOsc)), L('M-34-10H0M-28 8H10M-36 18H-10', C.marronOsc, 4)],
  lapiz: deProducto('lapiz'),
  corcho: () => [P('M-24-36H24L18 38H-18Z', p('#D9A566')), [[-8, -20], [10, -8], [-6, 6], [8, 20], [-4, 28], [14, -26]].map(([x, y]) => circ(x, y, 3.5, { fill: C.marron }))],
  goma: deProducto('goma'), regla: deProducto('regla'),
  boton: () => [circ(0, 0, 36, p(C.rosa)), circ(0, 0, 25, p('none', 4)), [[-8, -8], [8, -8], [-8, 8], [8, 8]].map(([x, y]) => circ(x, y, 4.5, { fill: C.tinta }))],
  tapon: () => [P('M-34-18H34V22H-34Z', p(C.azul)), elip(0, -18, 34, 11, p(C.agua)), L('M-22-2v18M-11 0v18M0 1v18M11 0v18M22-2v18', C.azulOsc, 4), L('M-34 22H34')],
  canica: () => [circ(0, 0, 32, p('#CFF1FF')), P('M-24-10C-6-30 4 12 25 6C14 26-10 22-24-10Z', { fill: C.azul }), P('M-14 22C-4 6 8 26 18 20C8 30-6 30-14 22Z', { fill: C.verde }), circ(-10, -17, 5, { fill: '#fff' })],
  vaso: () => [P('M-30-40H30L22 40H-22Z', p(VIDRIO)), L('M-18-24L-14 20', '#fff', 6)],
  piedra: () => [P('M-44 14C-46-10-26-32-2-34C24-36 44-14 44 12C44 32 20 34-4 34S-42 34-44 14Z', p('#9EA5BF')), L('M-22-8q8-12 20-13M14 14h14', '#C9CEE2', 5)],
  ladrillo: () => [P('M-46-12L-28-30H46V10L30 28H-46Z', p('#D9653F')), L('M-46-12H30V28M30-12L46-30'), elip(-26, -21, 7, 3.5, { fill: C.tinta }), elip(0, -21, 7, 3.5, { fill: C.tinta }), elip(26, -21, 7, 3.5, { fill: C.tinta })],
  pluma: () => [P('M-38 34C-34-4 0-40 42-42C42-6 14 24-26 26Z', p(C.lila)), L('M-46 44L24-26', C.tinta, 4), L('M-14 12L-8-12M4-6L10-26M-10 8L16 4M8-10L30-14', C.morado, 3)],
  hoja: () => [P('M-34 26C-46-14 0-42 42-38C44 4 10 40-34 26Z', p(C.verde)), L('M-46 40L22-20M-14 12L-14-10M2-2L26-2', C.verdeOsc, 4)],
  papel: () => [P('M-46-12Q-24-26 0-12T46-12V12Q24 26 0 12T-46 12Z', p('#fff')), L('M-34-4Q-20-10-6-4M8 4q14 7 28 1', C.celeste, 4)],
  cuerda: () => [cable('M-44 14C-30-30-10-30 0 0S30 30 44-14', '#EBC08A', 8, 4)],
  lana: () => [circ(0, 0, 33, p(C.rosa)), L('M-30-10Q0-30 30-10M-33 4Q0-14 33 4M-26 20Q0 2 26 20M-14-30Q-26 0-10 31M12-31Q0 0 16 29', '#C93F78', 4), L('M24 24Q44 34 46 20', C.tinta, 5)],
  pelota: deProducto('pelota'), globo: deProducto('globo'), vela: deProducto('vela'),
  hielo: () => [P('M-32-14L0-32L32-14V18L0 36L-32 18Z', p('#D9F3FF')), L('M-32-14L0 4L32-14M0 4V36', C.tinta, 4), L('M-22 2v10M14 8l8-5', '#fff', 5)],
  manzana: deProducto('manzana'), naranja: deProducto('naranja'), patata: deProducto('patata'), huevo: deProducto('huevo'),
  'naranja-pelada': () => [circ(0, 2, 38, p('#FFB25E')), L('M0-36C-26-20-26 24 0 40M0-36C26-20 26 24 0 40M0-36V40M-37-4q-3 10 6 20M37-4q3 10-6 20', '#FFF1DC', 5), circ(0, -30, 6, p('#FFF1DC', 3))],
  uva: () => [L('M0-26Q2-40 14-44', C.verdeOsc, 7), elip(0, 6, 29, 35, p('#A9D85A')), L('M-14-4q3-12 11-15', '#fff', 6)],
  'bola-plastilina': () => [circ(0, 0, 36, p(C.rojo)), L('M-18-14q6-9 14-11M8 14q8-2 12-9', '#FF9A92', 6)],
  'barco-plastilina': () => [P('M-46-8Q-40 30 0 30T46-8Z', p(C.rojo)), elip(0, -8, 46, 14, p('#C2404A')), L('M-24 12q10 8 22 9', '#FF9A92', 5)],
  barco: () => [P('M-44 14H44L30 36H-30Z', p(C.marron)), L('M0 14V-42', C.tinta, 6), P('M6-38L36 4H6Z', p('#fff')), P('M-6-28L-28 4H-6Z', p(C.amarillo))],
};
export const pon = (k, x, y, lado = 100, giro = 0) => mover(DIBUJOS[k](), x, y, lado / 100, giro);

// ---------- Letras, dudas y flechas ----------
export const chapa = (t, x, y, r = 21, color = C.morado) => [circ(x, y, r, p(color, 4)), letra(t, x, y, r * 1.5, { color: '#fff', peso: 17 })];
export const duda = (x, y, r = 24) => [circ(x, y, r, { ...p('#FFE4EE', 4, C.senal), strokeDasharray: '8 9' }), letra('?', x, y, r * 1.5, { color: C.senal, peso: 16 })];
/** Flecha recta de (x1, y1) a (x2, y2): fuerza, movimiento o rayo de luz. */
export function recta(x1, y1, x2, y2, color = C.senal, w = 9, punta = 20) {
  const a = (Math.atan2(x2 - x1, y1 - y2) * 180) / Math.PI, [bx, by] = polar(x2, y2, punta * 0.8, a + 180), [ix, iy] = polar(bx, by, punta * 0.62, a - 90), [dx, dy] = polar(bx, by, punta * 0.62, a + 90);
  return linea(x1, y1, bx, by, w, color) + poli([[x2, y2], [ix, iy], [dx, dy]], p(color, 3, color));
}
/** Flecha en arco alrededor de (x, y): `h` como el reloj, `a` al revés. Los ángulos se cuentan como en un reloj. */
export function giro(x, y, r, sentido, { a0 = -130, a1 = 100, color = C.senal, w = 9, punta = 20 } = {}) {
  const [ini, fin] = sentido === 'h' ? [a0, a1] : [-a0, -a1], s = sentido === 'h' ? 1 : -1, [x0, y0] = polar(x, y, r, ini), [x1, y1] = polar(x, y, r, fin), [tx, ty] = polar(x1, y1, punta, fin + 90 * s), [ix, iy] = polar(x, y, r - punta * 0.62, fin), [dx, dy] = polar(x, y, r + punta * 0.62, fin);
  return P(`M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${Math.abs(fin - ini) > 180 ? 1 : 0} ${s > 0 ? 1 : 0} ${x1.toFixed(1)} ${y1.toFixed(1)}`, p('none', w, color)) + poli([[tx, ty], [ix, iy], [dx, dy]], p(color, 3, color));
}

// ---------- Cosas que salen en muchos dibujos ----------
export const mesa = (x, y, w, h = 14) => rect(x, y, w, h, p(MADERA), 4);
export const gota = (x, y, k = 1) => mover(P('M0-26C12-8 20 2 20 12A20 20 0 0 1-20 12C-20 2-12-8 0-26Z', p(C.agua)), x, y, k);
export const sol = (x, y, r = 26, k = 8) => [L(Array.from({ length: k }, (_, i) => { const [a, b] = polar(x, y, r + 9, (i * 360) / k), [c, d] = polar(x, y, r + 20, (i * 360) / k); return `M${a.toFixed(0)} ${b.toFixed(0)}L${c.toFixed(0)} ${d.toFixed(0)}`; }).join(''), C.dorado, 7), circ(x, y, r, p(C.amarillo))];
/** Mano que empuja o tira, vista de lado; mira hacia abajo con giro 0. */
export const mano = (x, y, k = 1, giroMano = 0, color = '#D99A6C') => mover([rect(-15, -52, 30, 30, p(C.azul), 5), P('M-17-24H17V-2C24-4 27 4 21 10L10 22C4 28-12 28-16 20C-20 12-17-6-17-24Z', p(color)), L('M-6 6v12M3 6v10', C.tinta, 3)], x, y, k, giroMano);
/** Mechero, no: aquí lo que calienta es agua caliente o el Sol. Vapor de una cosa caliente. */
export const vapor = (x, y, k = 1) => mover(L('M-16 0q-9-12 0-22t0-22M4 0q-9-12 0-22t0-22M24 0q-9-12 0-22t0-22', C.grisOsc, 5), x, y, k);

/** Una familia con física: valida con _fisica.mjs, dibuja con sus datos y nunca enseña la respuesta si no se pide (`:resuelto`). */
export const familia = ({ id, help, ejemplos, di, pinta: dibuja }) => ({
  id, help: `${help} La respuesta de cualquiera: \`node tools/images/respuesta.mjs ${id}:…\`.`, list: () => ejemplos, names: (q) => di(FISICA[id](q), q), respuesta: (q) => FISICA[id](q).texto,
  render(q) { const [w, h, cuerpo] = dibuja(FISICA[id](q), q); return lamina(w, h, limpio(cuerpo)); },
});
export { C, P, circ, elip, letra, linea, polar, poli, rect };
