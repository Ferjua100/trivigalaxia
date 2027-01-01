// Planeta Libros: las partes de un libro por fuera y los poemas que hacen un dibujo con sus letras.
import { C, CORAL, CREMA, CUERO, CUEROOSC, HOJA, L, ORO, P, TAPA, azar, cerrado, circ, hoja, letra, n, p, polar, pon, rect, recta, sueltos, tubo, viejo } from './_libros.mjs';

const dibujito = (x, y, k = 1) => pon([P('M-44 30L-10-22L12 8L26-10L50 30Z', p('#3DA86B', 4)), circ(28, -34, 12, p(C.amarillo, 4))], x, y, k);
const cubierta = [L('M62 40H166M78 62H150', '#fff', 9), rect(56, 86, 118, 100, p('#BFE6FF', 4), 6), dibujito(114, 148, 1.05), L('M84 208H146', '#fff', 7)];
const libro = (extra = '', antes = '') => [300, 300, [antes, pon(cerrado(196, 234, { dibujo: cubierta }), 46, 24), extra]];
const PARTES = sueltos('libro-partes', 'Un libro por fuera, con una flecha o con una pieza de más.', {
  cubierta: ['La tapa de delante de un libro, señalada con una flecha', () => [360, 300, [pon(cerrado(196, 234, { dibujo: cubierta }), 26, 24), recta(344, 150, 214, 150, C.senal, 13, 32)]]],
  cinta: ['Un libro con una cinta que cuelga, señalada con una flecha', () => [360, 320, [P('M118 250V302L128 290L138 302V250Z', p(CORAL)), pon(cerrado(196, 234, { dibujo: cubierta }), 26, 18), recta(330, 308, 158, 290, C.senal, 13, 32)]]],
  'con-cinta': ['Un libro con una cinta que cuelga', () => [300, 330, libro('', P('M146 250V318L160 304L174 318V250Z', p(CORAL)))[2]]],
  faja: ['Un libro abrazado por una tira de papel', () => libro([P('M40 168H248V232H40Z', p('#FFE14D', 6)), P('M240 168L254 176V240L248 232V168Z', p('#D9A80F', 4)), L('M76 190H212M96 212H192', C.tinta, 8)])],
  broche: ['Un libro antiguo con un cierre de metal', () => [320, 300, [pon(viejo(196, 234, { dibujo: [P('M120 84L146 117L120 150L94 117Z', p(ORO, 4))] }), 40, 22), rect(196, 116, 66, 40, p('#8C4F2B')), rect(188, 110, 24, 52, p(ORO), 5), circ(200, 124, 4, { fill: C.tinta }), circ(200, 148, 4, { fill: C.tinta }), P('M244 106H268V166H244Q256 136 244 106Z', p(ORO))]]],
  cantoneras: ['Un libro antiguo con una pieza de metal en cada esquina', () => [300, 300, [pon(viejo(200, 234, { dibujo: [circ(122, 117, 24, p(ORO, 4)), circ(122, 117, 8, p(CUERO, 4))] }), 44, 22), [[44, 22, 1, 1], [244, 22, -1, 1], [44, 256, 1, -1], [244, 256, -1, -1]].map(([x, y, a, b]) => [P(`M${x - 4 * a} ${y - 4 * b}H${x + 58 * a}Q${x + 50 * a} ${y + 24 * b} ${x + 28 * a} ${y + 26 * b}Q${x + 26 * a} ${y + 50 * b} ${x - 4 * a} ${y + 58 * b}Z`, p(ORO)), circ(x + 14 * a, y + 14 * b, 5, p('#FFF0CC', 3))])]]],
  cabezada: ['Un libro visto desde arriba, con una flecha en la tirita de hilos del lomo', () => [420, 250, [
    P('M70 62H376V198H70Q24 130 70 62Z', p(TAPA, 6)), P('M84 80H376V180H84Q52 130 84 80Z', p(HOJA, 4)), L('M100 96H372M104 113H372M105 130H372M104 147H372M100 164H372', '#CDBF9A', 4),
    tubo('M88 82Q58 130 88 178', CORAL, 12, 5), L('M78 90l14 5M71 105l15 4M67 121l16 2M67 138l16-1M71 154l15-4M78 169l14-5', '#fff', 6), recta(196, 22, 92, 110, C.senal, 13, 32)]]],
  nervios: ['El lomo de un libro antiguo con cuatro bultos, uno señalado con una flecha', () => [340, 320, [rect(70, 16, 110, 288, p(CUERO, 6), 12), L('M86 28V292', '#C98250', 7), [64, 124, 196, 256].map((y) => [P(`M62 ${y - 11}H188Q198 ${y} 188 ${y + 11}H62Q52 ${y} 62 ${y - 11}Z`, p('#B87345')), L(`M72 ${y - 4}H170`, '#E3A878', 4)]), rect(92, 144, 68, 34, p(CUEROOSC, 3), 3), L('M102 154H150M110 168H142', ORO, 5), recta(324, 124, 206, 124, C.senal, 13, 32)]]],
});

// ---------- Poemas con forma ----------
const ALFABETO = 'aeosrnildutcmpbgvhfzj';
/** Una tira de letras sueltas a lo largo de unos puntos: no forman palabras. */
const suelta = (r) => ALFABETO[Math.floor(r() * ALFABETO.length)];
const relleno = (dentro, w, h, r, { paso = 19, alto = 25, color = C.tinta, cuerpo = 23 } = {}) => { const s = []; for (let y = alto; y < h; y += alto) for (let x = 12; x < w; x += paso) if (dentro(x, y)) s.push(letra(suelta(r), x, y, cuerpo, { color, peso: 15 })); return s; };
const enLinea = (pts, r, o = {}) => pts.map(([x, y]) => letra(suelta(r), x, y, o.cuerpo ?? 25, { color: o.color ?? C.tinta, peso: 15 }));
const CALIGRAMAS = sueltos('caligrama', 'Un poema que hace un dibujo con sus letras. Las letras van sueltas, sin formar palabras.', {
  gato: ['Letras que forman un gato sentado', () => { const r = azar(7), cara = (x, y) => Math.hypot((x - 150) / 76, (y - 102) / 54) < 1, oreja = (x, y) => y > 22 && y < 72 && (Math.abs(x - 94) < (y - 16) * 0.5 || Math.abs(x - 206) < (y - 16) * 0.5), cuerpo = (x, y) => y > 150 && y < 292 && Math.abs(x - 150) < 42 + (y - 150) * 0.28; const ojos = (x, y) => !(Math.hypot(x - 122, y - 96) < 17 || Math.hypot(x - 178, y - 96) < 17);
    return hoja(330, 330, [P('M78 20L112 52Q150 40 188 52L222 20L230 104Q226 142 192 152Q232 210 236 296H64Q68 210 108 152Q74 142 70 104Z', { fill: '#FFDDB5' }), relleno((x, y) => (cara(x, y) || oreja(x, y) || cuerpo(x, y)) && ojos(x, y), 320, 300, r, { paso: 15, alto: 19, cuerpo: 22, color: '#9C3A14' }), [122, 178].map((x) => [circ(x, 97, 10, p('#B7E36B', 3)), circ(x, 97, 4, { fill: C.tinta })]), enLinea([[250, 286], [268, 276], [282, 260], [288, 240], [284, 220], [272, 204]], r, { color: '#B4481F', cuerpo: 26 }), L('M72 116H26M74 130L32 142M228 116H274M226 130L268 142', '#B4481F', 4)]); }],
  lluvia: ['Letras que caen por la página en cinco hilos inclinados', () => { const r = azar(4); return hoja(300, 340, [0, 1, 2, 3, 4].map((k) => enLinea(Array.from({ length: 12 - (k % 2) * 2 }, (_, i) => [44 + k * 44 + i * 4 + Math.sin(i * 0.8 + k) * 3, 34 + i * 24 + (k % 2) * 16]), r, { color: '#2457B8', cuerpo: 26 }))); }],
  huevo: ['Renglones de letras que forman un huevo', () => { const r = azar(9); return hoja(280, 340, relleno((x, y) => { const t = (y - 165) / 142; return Math.abs(t) < 1 && Math.abs(x - 133) < 98 * Math.sqrt(1 - t * t) * (1 + t * 0.17); }, 270, 320, r, { paso: 18, alto: 25, cuerpo: 24, color: '#7A3E9D' })); }],
  molino: ['Letras colocadas en cuatro aspas y una torre', () => { const r = azar(12), aspa = (a) => Array.from({ length: 6 }, (_, i) => { const [x, y] = polar(150, 118, 30 + i * 18, a); const [dx, dy] = polar(0, 0, 19, a + 90); return i > 1 ? [[x, y], [x + dx, y + dy]] : [[x, y]]; }).flat(); return hoja(310, 350, [[45, 135, 225, 315].map((a) => enLinea(aspa(a), r, { color: '#C22F3A', cuerpo: 25 })), circ(150, 118, 8, p(C.amarillo, 3)), relleno((x, y) => y > 190 && y < 322 && Math.abs(x - 150) < 24 + (y - 190) * 0.24, 300, 330, r, { paso: 17, alto: 21, cuerpo: 23, color: '#2457B8' })]); }],
});
export const familias = [PARTES, CALIGRAMAS];
