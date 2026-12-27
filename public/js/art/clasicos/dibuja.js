// Clásicos · DIBUJA Y ADIVINA: el arte del juego, dibujado en SVG, sin un solo archivo de imagen (docs/DIBUJA.md).
//
//   rotuloDibujaEl({ size, title, lines })   «Dibuja y adivina»: en dos líneas, o en una para las cabeceras. Los puntos de las íes son gotas de pintura
//   tallerEl()                               el dibujo de su tarjeta en el menú: una lámina a medio hacer, los lápices y quien intenta adivinarla
//   borronEl(id, { title })                  un borrón de pintura con el dibujo de su tipo: los TYPES de opciones.js, las materias de clase, 'lista' (la del profe) y 'todos'
//   BORRONES                                 { id: color } de todos los de arriba, para lo que acompaña al borrón
//   equipoEl(id, { title })                  la ficha de un equipo: 'ceras' redonda · 'rotus' cuadrada · 'tizas' en triángulo · 'pinceles' en gota
//   EQUIPOS                                  { id: { color, dark, light } }
//   dadoEl(n) · estucheEl() · marcoEl()      el dado de 1 a 6, la salida y la meta del camino. HUECO: dónde va el dibujo dentro del marco, en tanto por uno
//   dorsoEl()                                el dorso de la tarjeta de la palabra
//   reglaEl('voz' | 'gestos' | 'letras')     lo que no vale mientras se dibuja
//   queEl('dibuja' | 'adivina' | 'espera' | 'todos')   qué me toca hacer, en un dibujo: el lápiz, el bocadillo, el reloj de arena o los dos lápices
//   puntaEl() · cabezaEl()                   las dos puntas del lápiz que se gasta: el reloj del dibujo (public/css/views/dibuja.css)
//   confetiEl(seed)                          confeti quieto, para encima de la lámina cuando se acierta (y para quien no quiere movimiento)
//   celoEl()                                 un trozo de celo de colores, para sujetar una lámina
//
// El camino está en dibuja-camino.js y los marcos de la galería, en dibuja-marcos.js. Los botones de dibujar, en dibuja-utiles.js.
// Nada depende del color: cada equipo tiene su forma y su dibujo, y cada tipo de palabra, el suyo.
import { el, g, P, C, E, R, root, defs, rng, stroke, spark, shade, starD } from '../core.js';
import { blob, kit, smooth, spot } from '../crucigramas/kit.js';

const put = (svg, ...nodes) => { for (const n of nodes.flat(6)) if (n) svg.append(n); return svg; };
const PAPEL = '#FFFDF4', SOMBRA = '#1B0A2E', VIOLETA = '#5B2FB8', CREMA = '#FFF8E6';

/* ───────── los útiles: de pie, con la punta abajo, en (0, 0) ───────── */
const lapiz = (k, c, L = 130, w = 24) => {
  const a = w / 2, t = w * 1.2;
  return [P(`M${-a} ${-t}L0 0L${a} ${-t}Z`, '#FFE3B8', k.o('#C98A3A', 3.4)), P(`M${-a * 0.44} ${-t * 0.44}L0 0L${a * 0.44} ${-t * 0.44}Q0 ${-t * 0.28} ${-a * 0.44} ${-t * 0.44}Z`, shade(c, 0.12)),
    P(`M${-a} ${-t}Q${-a * 0.6} ${-t - 7} ${-a * 0.3} ${-t}Q0 ${-t - 7} ${a * 0.34} ${-t}Q${a * 0.66} ${-t - 7} ${a} ${-t}V${-L}H${-a}Z`, k.h(c, 0.2, 0.2), k.o(c, 3.6)), P(`M${-a * 0.36} ${-L + 3}V${-t - 9}`, null, stroke('#FFFFFF', w * 0.16, { opacity: 0.5, 'stroke-linecap': 'butt' })), P(`M${a * 0.44} ${-L + 3}V${-t - 7}`, null, stroke(shade(c, 0.35), w * 0.12, { opacity: 0.4, 'stroke-linecap': 'butt' })),
    R(-a, -L - w * 0.36, w, w * 0.38, 2, k.h('#D9DEEE', 0.4, 0.2), k.o('#8C93AE', 3)), P(`M${-a} ${-L - w * 0.36}V${-L - w * 0.66}Q${-a} ${-L - w} ${-a * 0.3} ${-L - w}H${a * 0.3}Q${a} ${-L - w} ${a} ${-L - w * 0.66}V${-L - w * 0.36}Z`, k.h('#FFB3C7', 0.3, 0.14), k.o('#C75A7C', 3.2))];
};
const cera = (k, c, L = 96, w = 28) => {
  const a = w / 2, t = w * 0.86;
  return [P(`M${-a * 0.78} ${-t}L${-a * 0.3} -3Q0 4 ${a * 0.3} -3L${a * 0.78} ${-t}Z`, k.h(c, 0.2, 0.2), k.o(c, 3.4)), R(-a, -L, w, L - t + 2, 4, k.h(c, 0.22, 0.18), k.o(c, 3.6)),
    P(`M${-a + 1.5} ${-t - 8}H${a - 1.5}M${-a + 1.5} ${-L + 9}H${a - 1.5}`, null, stroke(shade(c, 0.38), 3, { 'stroke-linecap': 'butt' })), P(`M${-a + 4} ${-L * 0.62}q${w * 0.13} -7 ${w * 0.26} 0t${w * 0.26} 0t${w * 0.24} 0`, null, stroke('#FFFFFF', 3, { opacity: 0.8 })), P(`M${-a * 0.5} ${-L + 14}V${-L * 0.72}`, null, stroke('#FFFFFF', w * 0.14, { opacity: 0.55 }))];
};
const pincel = (k, c, L = 150, w = 20) => {
  const a = w / 2;
  return [P(`M${-a * 0.8} ${-L * 0.36}Q${-a * 0.2} ${-L * 0.7} ${-a * 0.3} ${-L + 4}Q0 ${-L - 5} ${a * 0.3} ${-L + 4}Q${a * 0.2} ${-L * 0.7} ${a * 0.8} ${-L * 0.36}Z`, k.h('#F2B45A', 0.25, 0.2), k.o('#A8652E', 3.2)), P(`M${-a * 0.9} -22Q${-a * 1.5} -10 0 4Q${a * 1.5} -10 ${a * 0.9} -22Z`, k.h(c, 0.25, 0.2), k.o(c, 3.2)), P(`M${-a * 0.9} -21H${a * 0.9}V-27H${-a * 0.9}Z`, '#6B4526'), R(-a, -L * 0.37, w, L * 0.37 - 25, 3, k.h('#D9DEEE', 0.4, 0.2), k.o('#8C93AE', 3)), P(`M${-a + 2} ${-L * 0.27}H${a - 2}`, null, stroke('#8C93AE', 2.4))];
};
const rotu = (k, c, L = 116, w = 26) => {
  const a = w / 2;
  return [P(`M${-a * 0.32} -9L${-a * 0.2} 0H${a * 0.2}L${a * 0.32} -9Z`, shade(c, 0.25)), P(`M${-a * 0.62} -20L${-a * 0.36} -7H${a * 0.36}L${a * 0.62} -20Z`, '#F4F6FF', k.o('#8C93AE', 3)), R(-a, -L, w, L - 20, 5, k.h('#F4F6FF', 0.2, 0.12), k.o('#8C93AE', 3.4)), R(-a, -L, w, L * 0.24, 5, k.h(c, 0.2, 0.2), k.o(c, 3.4)), R(-a + 1.4, -L * 0.42, w - 2.8, L * 0.12, 0, c), P(`M${-a * 0.48} ${-L * 0.72}V${-28}`, null, stroke('#FFFFFF', w * 0.16, { opacity: 0.9 }))];
};
const en = (x, y, a, nodes, s = 1) => g({ transform: `translate(${x} ${y}) rotate(${a})${s === 1 ? '' : ` scale(${s})`}` }, nodes);

/* ───────── el rótulo ───────── */
/** Fredoka 700 a 100 px, medido. La jota va dibujada: la letra sin punto no está en la fuente. */
const ANCHO = { D: 65.5, ı: 24, b: 55.4, u: 56.8, j: 28, a: 55.7, y: 57.6, v: 57.7, n: 56.6, d: 55.4, ' ': 24 };
const TILT = [-4, 3, -3, 4, -2, 3, -3], DY = [0, 2, -1, 2, 0, 1, -1], GAP = 7;
const EDGE = '#3A1168', HALO = '#C99BFF', SHADE = '#1B0633', TINTAS = ['#FF5A7A', '#FFC928', '#3ED38A', '#45C1FF'];
/** Una gota de pintura con su salpicadura: el punto de la i y de la jota. */
const gota = (color, i) => g({ transform: `rotate(${[12, -16, 8, -10][i % 4]})` }, [P(spot(0, 0, 16.5, 15.5, i + 3, 0.1), color), C(-5, -6, 4.4, '#FFFFFF', { opacity: 0.85 })]);

export function rotuloDibujaEl({ size = null, title = 'Dibuja y adivina', lines = 2 } = {}) {
  const rows = lines === 1 ? [{ t: 'Dıbuja y adıvına', s: 1 }] : [{ t: 'Dıbuja', s: 1.28 }, { t: 'y adıvına', s: 0.9 }], d = defs(), k = kit(d);
  const wide = (t) => [...t].reduce((n, ch) => n + ANCHO[ch] + GAP, -GAP), ws = rows.map((r) => wide(r.t) * r.s), pad = 32, tail = lines === 1 ? 0 : 40;
  const W = Math.round(Math.max(...ws) + pad * 2), H = Math.round(rows.reduce((n, r) => n + 108 * r.s, 0) + 46 + tail), s = root(`0 0 ${W} ${H}`, { size, title, cls: 'dib-rotulo' });
  const L = [];
  let y = 14, dot = 0;
  rows.forEach((r, row) => {
    let x = (W - ws[row]) / 2;
    [...r.t].forEach((ch, i) => {
      if (ch !== ' ') L.push({ ch, w: ANCHO[ch], dot: 'ıj'.includes(ch) ? dot++ : -1, at: `translate(${x.toFixed(1)} ${(y + DY[i % 7] * 2 * r.s).toFixed(1)}) scale(${r.s}) rotate(${TILT[i % 7]} ${ANCHO[ch] / 2} 60)` });
      x += (ANCHO[ch] + GAP) * r.s;
    });
    y += 108 * r.s;
  });
  const letter = (l, color, w, attrs) => (l.ch === 'j' ? P('M17 41V84Q17 105 -3 104', null, stroke(color, 17.5 + w, attrs)) : el('text', { x: 0, y: 88, 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': 100, 'stroke-linejoin': 'round', fill: color, stroke: color, 'stroke-width': w, ...attrs }, l.ch));
  const mid = (l) => (l.ch === 'j' ? 18 : l.w / 2), layer = (color, w, attrs, extra = '') => g(attrs, L.map((l) => g({ transform: l.at + extra }, [letter(l, color, w), l.dot >= 0 ? C(mid(l), 18, 15 + w / 2, color) : null])));
  // la raya que deja el lápiz debajo, en dos líneas
  const raya = `M${W * 0.13} ${H - 34}C${W * 0.26} ${H - 52} ${W * 0.3} ${H - 18} ${W * 0.44} ${H - 34}S${W * 0.62} ${H - 22} ${W * 0.78} ${H - 39}`, swash = (color, w, attrs) => (tail ? P(raya, null, stroke(color, w, attrs)) : null);
  put(s, d.el, swash(SHADE, 22, { opacity: 0.5, transform: 'translate(0 9)' }), layer(SHADE, 16, { opacity: 0.55 }, ' translate(0 13)'), layer(HALO, 25), swash(EDGE, 24), layer(EDGE, 17, null, ' translate(0 7)'), layer(EDGE, 17), swash('#FF6FA5', 11), swash('#FFC1DA', 3.4, { transform: 'translate(0 -2.6)', opacity: 0.9 }));
  for (const l of L) {
    const paint = d.lin([[0, '#FFFFFF'], [0.42, '#FFF0C2'], [1, '#FFC766']], 0, 14, 0, 100, true), top = d.clip(R(-20, -20, 200, 68, 0));
    put(s, g({ transform: l.at }, [letter(l, paint, 3), g({ 'clip-path': top }, [letter(l, '#FFFFFF', 0, { opacity: 0.2 })]), l.dot >= 0 ? g({ transform: `translate(${mid(l)} 18)` }, [gota(TINTAS[l.dot % 4], l.dot)]) : null]));
  }
  if (tail) put(s, en(W * 0.79, H - 40, 52, lapiz(k, '#FFB52E', 74, 21)));
  put(s, spark(16, lines === 1 ? 40 : 46, 9, '#FFFFFF', stroke(EDGE, 1.6)), spark(W - 14, lines === 1 ? H - 40 : 92, 8, '#FFE66D', stroke(EDGE, 1.6)));
  return s;
}

/* ───────── los borrones: un color y un dibujo por tipo de palabra ───────── */
/** Cada dibujo, dentro de ±27. `w`: relleno claro con su borde · `o`: solo raya. */
const signos = (edge, k) => {
  const w = (d, more) => P(d, CREMA, { stroke: edge, 'stroke-width': 3.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...more }), o = (d, n = 4, c = edge, more) => P(d, null, stroke(c, n, more)), doble = (d, n) => [o(d, n + 6), o(d, n, CREMA)], p = (x, y, r, c = edge, more) => C(x, y, r, c, more);
  return {
    vivos: () => [w('M-22 -4L-23 -25L-9 -17Q0 -20 9 -17L23 -25L22 -4Q24 21 0 22Q-24 21 -22 -4Z'), P('M-18.500 -17L-18 -9L-12 -13Z', '#FF9DB8'), P('M18.500 -17L18 -9L12 -13Z', '#FF9DB8'), p(-9, 0, 3.6), p(9, 0, 3.6), o('M-6 9Q-3 13 0 9Q3 13 6 9', 3)],
    rico: () => [P('M-14 1L0 28L14 1Z', '#FFC675', { stroke: edge, 'stroke-width': 3.4, 'stroke-linejoin': 'round' }), o('M-7 4L4 17M7 4L-4 17', 2.4, '#B4682A'), w('M-18 3Q-23 -1 -18 -7Q-19 -25 0 -25Q19 -25 18 -7Q23 -1 18 3Q14 7 10 2Q5 9 0 3Q-5 9 -10 2Q-14 7 -18 3Z'), p(4, -25, 4.8, '#FF4D6D', { stroke: edge, 'stroke-width': 2.6 }), o('M-10 -14Q-8 -18 -4 -19', 3.2, '#FFB3C7')],
    trastos: () => [...doble('M-9 5L11 -24M9 5L-11 -24', 6), p(0, -8, 2.4), C(-12, 14, 8, null, { stroke: edge, 'stroke-width': 11.5 }), C(12, 14, 8, null, { stroke: edge, 'stroke-width': 11.5 }), C(-12, 14, 8, null, { stroke: '#FFC928', 'stroke-width': 5.6 }), C(12, 14, 8, null, { stroke: '#FFC928', 'stroke-width': 5.6 })],
    fuera: () => [p(12, -15, 9, '#FFD84A', { stroke: edge, 'stroke-width': 3 }), w('M-28 20L-9 -14Q-7 -18 -4 -14L6 4L10 -2Q12 -5 14 -2L28 20Q0 26 -28 20Z'), P('M-13 -7L-9 -14Q-7 -18 -4 -14L0 -7L-4 -3L-7 -7L-10 -3Z', '#9FE3FF', { stroke: edge, 'stroke-width': 2.4, 'stroke-linejoin': 'round' })],
    hacer: () => [...doble('M2 -9L-4 7L8 14L4 26M-4 7L-10 17L-22 16M1 -7L-14 -8L-20 1M1 -7L12 1L22 -5', 5.4), p(7, -19, 8, edge), p(7, -19, 5.6, CREMA)],
    cuento: () => [w('M-23 22V-12H-17V-6H-12V-12H-7V-1H7V-12H12V-6H17V-12H23V22Z'), o('M0 -1V-22', 3), P('M0 -23L14 -18L0 -12Z', '#FFC928', { stroke: edge, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }), P('M-6 22V13A6 6 0 0 1 6 13V22Z', edge), p(-15, 5, 2.8), p(15, 5, 2.8)],
    naturales: () => [w('M-21 20Q-27 -16 23 -24Q28 22 -10 18Z'), o('M-23 24Q-8 4 12 -12M-6 7L-8 -6M4 -3L3 -14M-4 8L10 9', 3)],
    cuerpo: () => [w('M-9 15Q-6 24 -14 25Q-20 25 -20 19Q-27 18 -25 11Q-22 6 -15 9L9 -15Q6 -24 14 -25Q20 -25 20 -19Q27 -18 25 -11Q22 -6 15 -9Z')],
    sociales: () => [w('M-26 -9L0 -25L26 -9Z'), w('M-20 -7H-12V14H-20ZM-4 -7H4V14H-4ZM12 -7H20V14H12Z', { 'stroke-width': 3 }), w('M-26 15H26V23H-26Z')],
    geografia: () => [p(0, 0, 23, CREMA, { stroke: edge, 'stroke-width': 3.4 }), P('M-17 -14Q-6 -24 4 -21Q6 -13 -3 -10Q-6 -2 -14 -2Q-22 -6 -17 -14ZM3 4Q14 -2 21 4Q18 17 8 21Q1 14 3 4ZM-16 8Q-10 6 -8 12Q-10 17 -12 17Z', '#46C46A', { stroke: edge, 'stroke-width': 2, 'stroke-linejoin': 'round' })],
    geometria: () => [w('M-22 22V-23L25 22ZM-12 12H4L-12 -4Z', { 'fill-rule': 'evenodd' }), o('M-19 -8H-15M-19 3H-15M-10 19V15M2 19V15', 2.4)],
    musica: () => [...doble('M-9 13V-17L16 -22V8', 6), P('M-12 -20L19 -26V-16L-12 -10Z', CREMA, { stroke: edge, 'stroke-width': 3.2, 'stroke-linejoin': 'round' }), E(-14, 15, 8.4, 6.6, CREMA, { stroke: edge, 'stroke-width': 3.2 }), E(11, 10, 8.4, 6.6, CREMA, { stroke: edge, 'stroke-width': 3.2 })],
    oficios: () => [w('M-21 9Q-23 -18 0 -20Q23 -18 21 9Z'), P('M-6 -19Q0 -24 6 -19V-5H-6Z', '#FFC928', { stroke: edge, 'stroke-width': 3 }), w('M-27 15Q-28 7 -21 8H21Q28 7 27 15Q0 22 -27 15Z')],
    deporte: () => [p(0, 0, 23, CREMA, { stroke: edge, 'stroke-width': 3.4 }), P(starD(0, 0, 10, 8.1, 5), edge), o('M0 -10V-22M9.500 -3L21 -8M6 8L13 18M-6 8L-13 18M-9.500 -3L-21 -8', 3)],
    frases: () => [w('M-24 -14Q-24 -23 -15 -23H15Q24 -23 24 -14V3Q24 12 15 12H-2L-14 24L-13 12H-15Q-24 12 -24 3Z'), p(-11, -5, 3.6), p(0, -5, 3.6), p(11, -5, 3.6)],
    lista: () => [w('M-18 -23H11L19 -15V24H-18Z'), o('M-1 -11H12M-1 2H12M-1 15H12', 3), o('M-12 -11L-10 -8L-6 -14M-12 2L-10 5L-6 -1M-12 15L-10 18L-6 12', 2.8, '#1FA24D')],
    todos: () => [en(-1, 25, -34, lapiz(k, '#FF5A7A', 42, 14)), en(1, 25, 34, lapiz(k, '#2F86FF', 42, 14))],
  };
};
export const BORRONES = Object.freeze({
  vivos: '#2C9E4B', rico: '#E8415F', trastos: '#2F78E6', fuera: '#0E97A6', hacer: '#EE7A12', cuento: '#8B45D6',
  naturales: '#2C9E4B', cuerpo: '#E8415F', sociales: '#A8642C', geografia: '#0E97A6', geometria: '#2F78E6', musica: '#8B45D6', oficios: '#EE7A12', deporte: '#C23A9B', frases: '#5B62D9', lista: '#6E7391', todos: '#FFC928',
});
/** @param {{ title?: string, seed?: number, cls?: string }} o  `seed`: para que dos seguidos no salgan iguales */
export function borronEl(id, { title, seed = 1, cls = '' } = {}) {
  const c = BORRONES[id] ?? BORRONES.lista, d = defs(), k = kit(d), s = root('-50 -50 100 100', { title, cls: `dib-borron ${cls}` }), all = id === 'todos', edge = shade(c, 0.55);
  const shape = all ? starD(0, 1, 46, 35, 11, -90 + seed * 9) : spot(0, 0, 37, 36, seed * 7 + 2, 0.09), gotas = all ? [] : [[39, -26, 5.6], [-41, 22, 4.6], [33, 34, 3.6]].map(([x, y, r], i) => C(x * (i % 2 ? 1 : (seed % 3) * 0.04 + 0.96), y, r, c));
  return put(s, d.el, gotas, P(shape, shade(c, 0.4), { transform: 'translate(0 4)', opacity: 0.55 }), P(shape, k.r(c, 0.3, 0.14), all ? stroke('#A86A00', 3.4) : null), P(all ? 'M-24 -24Q-14 -33 0 -33' : 'M-25 -13Q-20 -26 -7 -29', null, stroke('#FFFFFF', 4.6, { opacity: 0.5 })), signos(all ? '#7A4A00' : edge, k)[id in BORRONES ? id : 'lista']());
}

/* ───────── los equipos ───────── */
export const EQUIPOS = Object.freeze({
  ceras: { color: '#FF6A3D', dark: '#A3300F', light: '#FFE1D2' }, rotus: { color: '#2F8DFF', dark: '#124A9E', light: '#D9EBFF' },
  tizas: { color: '#22B573', dark: '#0B6540', light: '#D5F7E4' }, pinceles: { color: '#E455B4', dark: '#8C1F68', light: '#FFDFF3' },
});
const FORMA = {
  ceras: 'M50 5A44 44 0 1 1 49.900 5Z', rotus: 'M24 7H76Q93 7 93 24V74Q93 91 76 91H24Q7 91 7 74V24Q7 7 24 7Z',
  tizas: 'M50 3Q58 3 62 10L97 75Q104 91 87 92H13Q-4 91 3 75L38 10Q42 3 50 3Z', pinceles: 'M50 1Q54 1 57 6Q66 19 80 35Q92 49 91 62Q88 92 50 93Q12 92 9 62Q8 49 20 35Q34 19 43 6Q46 1 50 1Z',
};
const cara = (x, y, s = 1, ink = '#2A1140') => g({ transform: `translate(${x} ${y}) scale(${s})` }, [E(-6.4, 0, 2.7, 3.4, ink), E(6.4, 0, 2.7, 3.4, ink), C(-7.4, -1.3, 1, '#FFFFFF'), C(5.4, -1.3, 1, '#FFFFFF'), P('M-4 6Q0 10.500 4 6', null, stroke(ink, 2.4)), C(-10.5, 5, 2.2, '#FF7A9A', { opacity: 0.7 }), C(10.5, 5, 2.2, '#FF7A9A', { opacity: 0.7 })]);
/** Quien da nombre al equipo, con cara: una cera, un rotulador, una tiza y un pincel. De pie, con los pies en (0, 0). */
const PERSONAJE = {
  ceras: (k, { color: c, dark }) => [P('M-10 -47L-4 -63Q0 -68 4 -63L10 -47Z', k.h(c, 0.25, 0.15), stroke(dark, 3.2)), R(-15, -48, 30, 48, 6, k.h(c, 0.25, 0.12), stroke(dark, 3.2)), P('M-13.400 -40H13.400M-13.400 -7H13.400', null, stroke(dark, 2.6, { 'stroke-linecap': 'butt' })), R(-13.4, -38, 26.8, 29, 0, '#FFF3E6', { opacity: 0.92 }), cara(0, -26)],
  rotus: (k, { color: c, dark }) => [P('M-4 -55L-3 -64H3L4 -55Z', dark), P('M-9 -45L-6 -57H6L9 -45Z', '#FFFFFF', stroke(dark, 3)), R(-15, -46, 30, 46, 7, k.h('#FFFFFF', 0, 0.1), stroke(dark, 3.2)), P('M-13.400 -12H13.400V-6Q13.400 -1.600 8 -1.600H-8Q-13.400 -1.600 -13.400 -6Z', c), R(-13.4, -44.4, 26.8, 6, 3, c), cara(0, -27)],
  tizas: (k, { color: c, dark }) => [P('M-14 -52Q-12 -57 -6 -56L8 -59Q14 -59 14 -53V-6Q14 0 8 0H-8Q-14 0 -14 -6Z', k.h('#E9FFF3', 0.3, 0.1), stroke(dark, 3.2)), P('M-12.400 -14H12.400V-6Q12.400 -1.600 8 -1.600H-8Q-12.400 -1.600 -12.400 -6Z', c), P('M-8 -51L7 -54', null, stroke(c, 3.4)), cara(0, -32, 0.94)],
  pinceles: (k, { color: c, dark }) => [P('M-11 -45Q-15 -60 0 -72Q4 -62 10 -58Q14 -52 11 -45Z', k.h(c, 0.3, 0.12), stroke(dark, 3.2)), P('M-4 -58Q-2 -62 0 -64', null, stroke('#FFFFFF', 3, { opacity: 0.7 })), R(-12, -46, 24, 11, 3, k.h('#D9DEEE', 0.4, 0.2), stroke(dark, 3)), P('M-14 -35H14L11 -5Q10 0 5 0H-5Q-10 0 -11 -5Z', k.h('#FFD18A', 0.25, 0.12), stroke(dark, 3.2)), cara(0, -21, 0.94)],
};
/** @param {{ title?: string, solo?: boolean, cls?: string }} o  `solo`: el personaje sin ficha, con brazos y piernas, de fiesta */
export function equipoEl(id, { title, solo = false, cls = '' } = {}) {
  const T = EQUIPOS[id], d = defs(), k = kit(d);
  if (solo) {
    const s = root('0 0 100 116', { title, cls: `dib-equipo es-solo ${cls}` }), limb = (path) => [P(path, null, stroke(T.dark, 7.4)), P(path, null, stroke(T.color, 3.2))];
    return put(s, d.el, E(50, 110, 26, 4.6, SOMBRA, { opacity: 0.35 }), limb('M43 92V105H38'), limb('M57 92V105H62'), limb('M36 66Q22 62 17 44'), limb('M64 66Q78 62 83 44'), en(50, 95, 0, PERSONAJE[id](k, T), 1.06));
  }
  const s = root('0 0 100 100', { title, cls: `dib-equipo ${cls}` }), low = { ceras: 84, rotus: 83, tizas: 87, pinceles: 86 }[id], size = { ceras: 1.02, rotus: 1.06, tizas: 0.92, pinceles: 0.93 }[id], clip = d.clip(P(FORMA[id]));
  return put(s, d.el, P(FORMA[id], T.dark, { transform: 'translate(0 6)' }), P(FORMA[id], k.v(T.color, 0.16, 0.12), stroke('#FFFFFF', 4)), g({ transform: `translate(50 ${id === 'tizas' ? 60 : id === 'pinceles' ? 57 : 49}) scale(.8) translate(-50 ${id === 'tizas' ? -60 : id === 'pinceles' ? -57 : -49})` }, [P(FORMA[id], T.light)]), g({ 'clip-path': clip }, [en(50, low, 0, PERSONAJE[id](k, T), size)]));
}

/* ───────── el dado, el estuche y el marco ───────── */
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
/** Una goma de borrar con puntos de lápiz. */
export function dadoEl(n = 6, { title, cls = '' } = {}) {
  const d = defs(), k = kit(d), s = root('0 0 100 108', { title, cls: `dib-dado ${cls}` }), dots = ['#E8415F', '#2F78E6', '#2C9E4B', '#EE7A12', '#8B45D6', '#0E97A6'];
  return put(s, d.el, E(50, 101, 40, 6, SOMBRA, { opacity: 0.35 }), R(8, 12, 84, 84, 22, '#C75A7C'), R(8, 6, 84, 84, 22, k.v('#FFF6F8', 0, 0.1), k.o('#C75A7C', 4)), P('M8 66Q50 74 92 66V68Q92 90 70 90H30Q8 90 8 68Z', '#FFB3C7', { opacity: 0.9 }), R(18, 13, 64, 12, 6, '#FFFFFF', { opacity: 0.9 }), PIPS[n].map(([x, y], i) => [C(50 + x * 22, 49 + y * 22, 9.4, shade(dots[i], 0.3)), C(50 + x * 22, 47.6 + y * 22, 9, dots[i]), C(47 + x * 22, 44.6 + y * 22, 2.6, '#FFFFFF', { opacity: 0.75 })]));
}
/** La salida: un estuche abierto, con los útiles asomando. */
export function estucheEl({ title, cls = '' } = {}) {
  const d = defs(), k = kit(d), s = root('0 0 170 150', { title, cls: `dib-estuche ${cls}` });
  return put(s, d.el, E(85, 143, 72, 7, SOMBRA, { opacity: 0.3 }), g({ transform: 'rotate(180 85 70)' }, [en(134, 116, -18, lapiz(k, '#FFC928', 92, 19)), en(108, 128, -7, rotu(k, '#2F8DFF', 92, 21)), en(82, 132, 3, cera(k, '#FF6A3D', 82, 23)), en(56, 124, 12, pincel(k, '#E455B4', 98, 17)), en(34, 112, 22, lapiz(k, '#22B573', 84, 19))]),
    P('M12 78Q12 66 24 66H146Q158 66 158 78L163 124Q164 141 146 141H24Q6 141 7 124Z', k.v('#8B5CF6', 0.14, 0.2), stroke('#3D1C8C', 5)), P('M10 84H160', null, stroke('#3D1C8C', 9)), P('M14 84H156', null, stroke('#FFE08A', 4, { 'stroke-dasharray': '5 5', 'stroke-linecap': 'butt' })), R(128, 80, 13, 22, 5, k.v('#FFC928'), stroke('#8A5200', 3)), C(134.5, 95, 3, '#8A5200'),
    P(starD(70, 113, 14, 6.6, 5), '#FFFFFF', { opacity: 0.92 }), P('M22 74H90', null, stroke('#FFFFFF', 4.4, { opacity: 0.45 })));
}
/** Dónde queda el dibujo dentro de marcoEl: x, y, ancho y alto, en tanto por uno. Es una lámina de 4 × 3. */
export const HUECO = Object.freeze({ x: 38 / 200, y: 68 / 190, w: 124 / 200, h: 93 / 190 });
/** La meta: un marco colgado de un clavo, vacío hasta que alguien llega. */
export function marcoEl({ title, lleno = false, cls = '' } = {}) {
  const d = defs(), k = kit(d), s = root('0 0 200 190', { title, cls: `dib-marco ${cls}` });
  return put(s, d.el, P('M44 60L100 16L156 60', null, stroke('#6B4526', 4)), C(100, 15, 7, k.r('#D9DEEE'), stroke('#5C6280', 3)), R(20, 57, 160, 124, 12, SOMBRA, { opacity: 0.28 }), R(20, 50, 160, 129, 12, k.v('#FFC23C', 0.2, 0.22), stroke('#8A5200', 5)), R(27, 57, 146, 115, 8, null, { stroke: '#FFF0B8', 'stroke-width': 3, opacity: 0.85 }), R(36, 66, 128, 97, 3, PAPEL, stroke('#A86A00', 4)),
    [[31, 61], [169, 61], [31, 168], [169, 168]].map(([x, y]) => P(starD(x, y, 9, 4.6, 6), '#FFF6D0', stroke('#A86A00', 2.6))), lleno ? null : el('text', { x: 100, y: 137, 'text-anchor': 'middle', 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': 62, fill: '#E7D9B4' }, '?'));
}

/* ───────── la tarjeta de la palabra ───────── */
/** Garabatos de cuaderno, para fondos: una estrella, una espiral, un sol, una casita… */
const GARABATOS = ['M0 -15L4 -5L15 -4L7 3L9 14L0 8L-9 14L-7 3L-15 -4L-4 -5Z', 'M0 0Q5 -5 8 1Q9 9 -1 9Q-12 7 -10 -4Q-6 -15 6 -13Q18 -9 16 5', 'M-12 14V-2L0 -14L12 -2V14ZM-3 14V5H4V14', 'M-15 0Q-10 -10 -5 0T5 0T15 0M-15 8Q-10 -2 -5 8T5 8T15 8', 'M0 12C-22 -4 -8 -16 0 -5C8 -16 22 -4 0 12Z', 'M-14 6Q-20 -4 -9 -6Q-8 -16 2 -13Q12 -14 11 -4Q20 1 13 8Q0 12 -14 6Z', 'M-12 12L-14 -8L-6 0L0 -12L6 0L14 -8L12 12Z', 'M-10 10Q-14 -12 0 -12Q14 -12 10 10L5 5L0 10L-5 5ZM-4 -3V-2M4 -3V-2'];
export const garabatos = (list, color, w = 3, opacity = 1) => g({ fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity }, list.map(([i, x, y, a = 0, z = 1]) => P(GARABATOS[i % GARABATOS.length], undefined, { transform: `translate(${x} ${y}) rotate(${a}) scale(${z})` })));
export function dorsoEl({ title, cls = '' } = {}) {
  const d = defs(), k = kit(d), s = root('0 0 520 340', { title, cls: `dib-dorso ${cls}` });
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  return put(s, d.el, R(0, 0, 520, 340, 0, d.lin(['#7B3FD9', '#4A1A96'], 0, 0, 1, 1)), k.halo(260, 138, 230, '#C99BFF', 0.5),
    garabatos([[0, 62, 58, -10, 1.5], [1, 150, 44, 0, 1.3], [3, 366, 50, -6, 1.5], [4, 456, 60, 10, 1.4], [5, 50, 168, 0, 1.5], [6, 474, 172, 6, 1.5], [7, 66, 280, -8, 1.5], [0, 156, 296, 12, 1.2], [5, 372, 296, 0, 1.4], [2, 460, 284, 8, 1.4], [4, 138, 112, -12, 1], [3, 388, 104, 10, 1.1], [6, 136, 216, 8, 1], [7, 390, 214, 0, 1.1]], '#D9B8FF', 3.4, 0.55),
    P(spot(260, 136, 92, 86, 5, 0.08), '#2A0B57', { opacity: 0.45, transform: 'translate(0 8)' }), P(spot(260, 136, 92, 86, 5, 0.08), k.v('#FFC928', 0.2, 0.14), stroke('#8A5200', 5)), P('M196 98Q210 70 240 64', null, stroke('#FFFFFF', 9, { opacity: 0.55 })),
    en(214, 200, 28, lapiz(k, '#FF5A7A', 112, 30)), en(306, 200, -28, lapiz(k, '#2F86FF', 112, 30)));
}

/* ───────── lo que no vale ───────── */
export function reglaEl(id, { title, cls = '' } = {}) {
  const d = defs(), k = kit(d), s = root('0 0 72 72', { title, cls: `dib-regla ${cls}` }), ink = '#2A1758';
  const art = {
    voz: () => [P('M10 30Q10 18 24 18H42Q54 18 54 30Q54 42 42 42H32L22 52L23 42Q10 42 10 30Z', '#FFFFFF', stroke(ink, 3.6)), P('M21 30H43', null, stroke(ink, 4, { 'stroke-dasharray': '1 8' }))],
    gestos: () => [P('M24 53Q14 42 15 36Q18 32 23 37L26 41V20Q26 15 30 15T34 20V33V17Q34 12 38 12T42 17V33V21Q42 17 45.500 17T49 21V38Q50 53 41 56H30Q26 56 24 53Z', '#FFD9B8', stroke(ink, 3.4))],
    dibujo: () => [P('M14 45Q18 24 28 33T36 41T46 27T58 40', null, stroke(ink, 5))],
    letras: () => [el('text', { x: 34, y: 48, 'text-anchor': 'middle', 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': 36, fill: ink }, 'A3')],
  }[id]();
  return put(s, d.el, C(36, 36, 33, k.v('#FFFDF4', 0, 0.06)), art, P('M17 55L55 17', null, stroke('#FFFDF4', 11, { 'stroke-linecap': 'butt' })), P('M13 59L59 13', null, stroke('#E8324F', 6.4)), C(36, 36, 32, null, { stroke: '#E8324F', 'stroke-width': 6 }));
}

/* ───────── qué me toca ───────── */
/** Se entiende sin leer y sin color: un lápiz que pinta, un bocadillo con su duda, un reloj de arena. */
export function queEl(id, { title, cls = '' } = {}) {
  const d = defs(), k = kit(d), s = root('0 0 100 100', { title, cls: `dib-que ${cls}` }), ink = '#2A1758';
  const art = {
    dibuja: () => [R(5, 9, 90, 86, 20, '#B9A9E6'), R(5, 4, 90, 86, 20, k.v('#FFFFFF', 0, 0.06), stroke(ink, 4)), P('M20 66Q28 44 38 60T58 62Q66 64 70 74', null, stroke('#FF5A8C', 8)), en(36, 65, 41, lapiz(k, '#FFB52E', 53, 20))],
    adivina: () => [P('M24 12H76Q94 12 94 30V56Q94 74 76 74H46L24 94L27 74H24Q6 74 6 56V30Q6 12 24 12Z', '#B9A9E6', { transform: 'translate(0 4)' }), P('M24 8H76Q94 8 94 26V52Q94 70 76 70H46L24 90L27 70H24Q6 70 6 52V26Q6 8 24 8Z', k.v('#FFFFFF', 0, 0.06), stroke(ink, 4)), el('text', { x: 50, y: 59, 'text-anchor': 'middle', 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': 56, fill: '#E8415F', stroke: ink, 'stroke-width': 5, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, '¿?')],
    espera: () => [R(5, 4, 90, 90, 45, '#262C7A', stroke('#FFFFFF', 4)), P('M34 22H66M34 78H66', null, stroke('#FFC928', 7)), P('M38 24Q38 42 47 49Q38 56 38 76H62Q62 56 53 49Q62 42 62 24Z', '#E9F0FF', stroke('#FFC928', 4)), P('M43 34H57Q55 42 50 46Q45 42 43 34ZM42 74Q43 64 50 62Q57 64 58 74Z', '#FF9F45')],
    todos: () => [P(starD(50, 50, 49, 38, 11, -90), '#8A5200', { transform: 'translate(0 4)' }), P(starD(50, 48, 48, 38, 11, -90), k.r('#FFC928', 0.3, 0.14), stroke('#8A5200', 4)), en(47, 78, -34, lapiz(k, '#FF5A7A', 50, 17)), en(53, 78, 34, lapiz(k, '#2F86FF', 50, 17))],
  }[id]();
  return put(s, d.el, art);
}

/* ───────── el lápiz que se gasta y el celo ───────── */
/** La punta, hacia la derecha. El palo lo pone el CSS, para que encoja sin deformarse. */
export function puntaEl() {
  const s = root('0 0 34 28', { cls: 'dib-reloj__punta' });
  s.setAttribute('preserveAspectRatio', 'none');
  return put(s, P('M0 0L32 12.500Q34 14 32 15.500L0 28Q7 23 1 18.700Q7 14 1 9.300Q7 5 0 0Z', '#FFE3B8'), P('M22 8.600L32 12.500Q34 14 32 15.500L22 19.400Q26 14 22 8.600Z', '#3A2A5C'), P('M4 3.500L20 9.800', null, stroke('#FFFFFF', 2, { opacity: 0.7 })));
}
export function cabezaEl() {
  const s = root('0 0 34 28', { cls: 'dib-reloj__cabeza' });
  s.setAttribute('preserveAspectRatio', 'none');
  return put(s, P('M20 0H9Q0 0 0 9V19Q0 28 9 28H20Z', '#FF9DB8'), P('M20 0H9Q3 0 1 5H20Z', '#FFFFFF', { opacity: 0.4 }), P('M20 28H9Q3 28 1 23H20Z', '#C75A7C', { opacity: 0.4 }), R(18, 0, 16, 28, 0, '#D9DEEE'), P('M23 0V28M29 0V28', null, stroke('#8C93AE', 2, { 'stroke-linecap': 'butt' })), P('M18 3H34', null, stroke('#FFFFFF', 4, { 'stroke-linecap': 'butt', opacity: 0.8 })));
}
const CELOS = ['#FF9DC2', '#7FD8FF', '#FFE07A', '#A6EFC0'];
export function celoEl(i = 0) {
  const c = CELOS[i % CELOS.length], s = root('0 0 110 40', { cls: 'dib-celo' });
  return put(s, P('M4 4L0 9L4 14L0 19L4 24L0 29L4 36H106L110 30L106 25L110 20L106 15L110 10L106 4Z', c, { opacity: 0.92 }), i % 2 ? P('M12 4L4 20M30 4L14 36M48 4L32 36M66 4L50 36M84 4L68 36M102 4L86 36M106 32L104 36', null, stroke('#FFFFFF', 6, { opacity: 0.42, 'stroke-linecap': 'butt' })) : [18, 38, 58, 78, 98].map((x, j) => C(x - 3, j % 2 ? 26 : 14, 4.6, '#FFFFFF', { opacity: 0.55 })));
}

/** Trocitos de papel de colores por los bordes: en medio se tiene que ver el dibujo. */
export function confetiEl(seed = 1, n = 54) {
  const q = rng(`c${seed}`), s = root('0 0 800 600', { cls: 'dib-confeti' }), colors = ['#FF5A7A', '#FFC928', '#3ED38A', '#45C1FF', '#A67BFF', '#FF8A3D'];
  s.setAttribute('preserveAspectRatio', 'none');
  for (let i = 0; i < n; i += 1) {
    const side = i % 3, x = side === 0 ? q.r(8, 96) : side === 1 ? q.r(704, 792) : q.r(20, 780), y = side === 2 ? q.r(6, 52) : q.r(10, 540), c = colors[i % colors.length], at = `translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${q.r(0, 180).toFixed(0)})`;
    s.append(i % 4 === 0 ? P('M-13 0Q-7 -9 0 0T13 0', null, stroke(c, 5, { transform: at })) : i % 4 === 1 ? C(0, 0, 5.6, c, { transform: at }) : R(-8, -4.6, 16, 9.2, 2, c, { transform: at }));
  }
  return s;
}

/* ───────── el dibujo de su tarjeta en el menú ───────── */
/** Un «tiburón en la bañera» hecho con el dedo en el propio juego, pasado a trazos. */
const TIBURON = [
  ['M215 355 205 348 194 327 191 304 198 273 201 245 210 216 218 187 240 156 251 143 275 127 298 115 328 105 350 99 381 95 404 92 433 96 462 101 488 114 502 122 527 151 542 175 552 201 561 221 572 251 582 276 592 304 595 332 589 348 552 362 503 361 445 357 392 359 318 366 256 363 217 358Z', '#8E94A8', '#241F33', 8],
  ['M404 98 425 67 441 46 462 30 469 31 474 38 485 68 492 98 498 129 502 139 500 134', '#8E94A8', '#241F33', 8], ['M340 161 352 173 352 181 337 190 323 179 326 164 343 162Z', '#FFFFFF', '#FFFFFF', 18], ['M338 151 354 160 362 172 356 187 338 196 320 186 313 169 318 151 330 144 342 152', null, '#241F33', 8], ['M342 180V180', null, '#241F33', 18],
  ['M213 226 235 237 266 250 309 256 362 252 414 233 418 232 416 262 411 271 380 301 338 323 312 323 271 308 238 257 214 228', '#E3263B', '#241F33', 8], ['M240 253 253 265 272 256M291 259 302 271 322 260M340 257 352 268 372 250', null, '#FFFFFF', 18], ['M297 309 306 298 320 308', null, '#FFFFFF', 8],
  ['M125 350 122 368 121 397 129 450 149 496 185 520 271 531 350 539 429 541 506 540 591 526 636 502 652 462 668 383 674 348', '#5CC5F5', '#241F33', 18], ['M92 349 171 350 248 354 352 352 465 345 596 350 705 351 706 344', null, '#241F33', 18], ['M195 532 184 558 190 570 212 572M594 531 606 563 602 569 580 572', null, '#241F33', 18],
  ['M723 345 724 296 719 221 716 208 661 204 647 207 652 244', null, '#8E94A8', 18], ['M704 195 742 196', null, '#E3263B', 18], ['M652 265 650 276M653 290 650 302M651 315 650 328', null, '#2557D6', 8],
  ['M167 305 170 318 165 336 146 349 127 345 118 321 131 303 150 301ZM186 281 200 293 202 311 185 321 165 314 163 296 173 283ZM128 272 131 290 116 299 101 292 99 274 113 266ZM603 298 626 306 632 322 613 341 598 338 589 312ZM645 294 651 312 638 317 629 302 640 290ZM166 246 177 254 170 267 157 263 156 250ZM98 228 104 239 95 250 83 243 85 229Z', null, '#5CC5F5', 8],
  ['M448 344 459 320 484 317 501 295 517 295 526 307 519 330 521 349 465 349 451 346', '#FFD21A', '#241F33', 8], ['M532 301 552 306', null, '#FF8A1E', 18], ['M514 298V298', null, '#241F33', 8],
];
/** Los puntos, en curvas: «M x y x y… M…», cerrado con Z. Un punto suelto se queda como está. */
const suave = (d) => (d.includes('V') ? d : d.split('M').filter(Boolean).map((part) => {
  const n = part.replace('Z', '').trim().split(' ').map(Number), pts = n.flatMap((x, i) => (i % 2 ? [] : [[x, n[i + 1]]]));
  return part.endsWith('Z') ? blob(pts) : smooth(pts, 0.8);
}).join(''));
const globo = (x, y, a, color, edge, text, tail, w = 86) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [P(`M${-w / 2} -16Q${-w / 2} -34 ${-w / 2 + 20} -34H${w / 2 - 20}Q${w / 2} -34 ${w / 2} -16V10Q${w / 2} 28 ${w / 2 - 20} 28H${tail > 0 ? 24 : 4}L${tail > 0 ? 30 : -30} 48L${tail > 0 ? 2 : -24} 28H${-w / 2 + 20}Q${-w / 2} 28 ${-w / 2} 10Z`, color, stroke(edge, 5)), el('text', { x: 0, y: 14, 'text-anchor': 'middle', 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': 47, fill: edge }, text)]);
export function tallerEl({ title, cls = '' } = {}) {
  const d = defs(), k = kit(d), s = root('0 0 460 400', { title, cls: `dib-taller ${cls}` }), hoja = d.clip(R(0, 0, 800, 600, 18));
  return put(s, d.el, E(226, 372, 190, 20, SOMBRA, { opacity: 0.35 }),
    // el bote de los lápices, detrás
    g({ transform: 'rotate(5 392 210)' }, [g({ transform: 'rotate(180 392 128)' }, [en(364, 222, 16, lapiz(k, '#22B573', 120, 24)), en(420, 214, -16, lapiz(k, '#FF5A7A', 112, 24)), en(393, 236, 1, pincel(k, '#8B45D6', 138, 22))]),
      P('M348 142H440L430 246Q429 256 418 256H370Q359 256 358 246Z', k.h('#36B6F2', 0.25, 0.2), stroke('#0E4F86', 5)), E(394, 142, 46, 11, '#0E4F86'), P('M352 172H437M357 228H431', null, stroke('#FFFFFF', 5, { opacity: 0.45 }))]),
    // la lámina, sujeta con celo
    g({ transform: 'rotate(-5 200 210)' }, [R(24, 84, 352, 268, 12, SOMBRA, { opacity: 0.3 }), R(22, 72, 356, 269, 12, '#CDB88F'), R(22, 68, 356, 267, 12, PAPEL), g({ transform: 'translate(22 68) scale(.445)', 'clip-path': hoja }, TIBURON.map(([path, fill, color, w]) => P(suave(path), fill, stroke(color, w)))),
      ...[[34, 76, -38, '#FF9DC2'], [366, 76, 38, '#FFE07A']].map(([x, y, a, c]) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [R(-34, -11, 68, 22, 2, c, { opacity: 0.94 }), P('M-22 -11L-32 8M-6 -11L-18 11M10 -11L-2 11M26 -11L14 11', null, stroke('#FFFFFF', 4, { opacity: 0.5, 'stroke-linecap': 'butt' }))]))]),
    // el lápiz que lo acaba y lo que hay por la mesa
    en(338, 262, -141 + 180, lapiz(k, '#FFB52E', 134, 28)), en(58, 372, 80, cera(k, '#FF6A3D', 96, 28)), g({ transform: 'translate(-6 4) rotate(-10 280 344)' }, [R(246, 328, 66, 34, 10, '#7C2B4C', { transform: 'translate(0 5)', opacity: 0.5 }), R(246, 328, 66, 34, 10, k.v('#FFB3C7', 0.2, 0.14), stroke('#A8406A', 4)), P('M272 328H302Q312 328 312 338V352Q312 362 302 362H272Z', k.v('#4C9BFF', 0.14, 0.1), stroke('#1F4E9E', 4)), P('M256 336H266', null, stroke('#FFFFFF', 4, { opacity: 0.8 }))]),
    globo(66, 56, -9, '#FFFFFF', '#2A1758', '¿?', 1), globo(262, 42, 7, '#FFD23F', '#5A3400', '¡!', -1, 78));
}
