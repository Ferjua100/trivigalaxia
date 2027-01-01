// Planeta Golazo, lo que se ve desde arriba: el campo y sus partes, ¿ha entrado?, fuera de juego y pizarras.
// El campo va a escala (105 × 68 m). Los equipos se distinguen por color y por forma: redondas naranjas y cuadradas azules.
import { AZUL, C, CAL, HIERBA, HIERBA2, L, MARCA, NARANJA, P, balonEn, bola, campo, chapa, circ, elip, ficha, flecha, letra, linea, marcaLetra, n, p, rect, sueltos } from './_futbol.mjs';

const letras = (pts, r = 15) => ({ X, Y }) => pts.map(([x, y], i) => marcaLetra('ABCD'[i], X(x), Y(y), r));
const parte = (nombre, marca, mas = {}) => [`Campo desde arriba, con ${nombre}`, () => campo({ marca, ...mas })];
/** Pista de sala (40 × 20 m): las áreas son curvas. */
const sala = () => { const k = 9.4, m = 16, w = 40 * k + m * 2, h = 20 * k + m * 2, X = (v) => m + v * k, Y = (v) => m + v * k, cal = p('none', 4, CAL);
  const area = (x, s) => P(`M${n(X(x))} ${n(Y(2.5))}A${6 * k} ${6 * k} 0 0 ${s > 0 ? 1 : 0} ${n(X(x + s * 6))} ${n(Y(8.5))}V${n(Y(11.5))}A${6 * k} ${6 * k} 0 0 ${s > 0 ? 1 : 0} ${n(X(x))} ${n(Y(17.5))}`, { ...cal, fill: '#F2B97A' });
  return [w, h, [rect(2, 2, w - 4, h - 4, p('#E8A35E', 4), 12), L(Array.from({ length: 8 }, (_, i) => `M4 ${n(26 + i * 25)}H${n(w - 4)}`).join(''), '#D9924C', 2), rect(X(0), Y(0), 40 * k, 20 * k, cal), linea(X(20), Y(0), X(20), Y(20), 4, CAL), circ(X(20), Y(10), 3 * k, cal), circ(X(20), Y(10), 4, { fill: CAL }), area(0, 1), area(40, -1), [[0, -9], [40, 0]].map(([x, d]) => rect(X(x) + d, Y(8.5), 9, 3 * k, p('#fff', 3))), [[6, 1], [34, 1], [10, 1], [30, 1]].map(([x]) => circ(X(x), Y(10), 4, { fill: CAL }))]]; };

const CAMPOS = {
  'area-grande': parte('el área grande pintada', 'area-grande'), 'area-pequena': parte('el área pequeña pintada', 'area-pequena'), circulo: parte('el círculo del centro pintado', 'circulo'), punto: parte('un punto del área pintado', 'punto'),
  'media-luna': parte('la línea curva del borde del área pintada', 'media-luna'), esquina: parte('una esquina pintada', 'esquina'),
  faltas: ['Campo desde arriba con dos equipos y cuatro letras', () => campo({ cuerpo: ({ X, Y }) => [ficha(X(26), Y(12), '', { rival: true }), ficha(X(28), Y(52), '', { rival: true }), ficha(X(38), Y(26), '', { rival: true }), ficha(X(36), Y(44)), ficha(X(60), Y(22)), ficha(X(66), Y(48)), ficha(X(4), Y(34), '', { rival: true }), marcaLetra('A', X(52), Y(56)), marcaLetra('B', X(10), Y(19.5)), marcaLetra('C', X(23), Y(34)), marcaLetra('D', X(70), Y(34))] })],
  sale: ['Campo desde arriba: el balón sale junto a una portería, y cuatro letras', () => campo({ x0: 52.5, k: 5, cuerpo: ({ X, Y }) => [ficha(X(83), Y(21)), ficha(X(92), Y(14), '', { rival: true }), flecha(X(85.5), Y(20), X(90), Y(16.5), { trazos: false }), flecha(X(94), Y(13), X(105.8), Y(9)), ficha(X(103), Y(34), '', { rival: true }), marcaLetra('A', X(103), Y(3)), marcaLetra('B', X(101.5), Y(42)), marcaLetra('C', X(94), Y(34)), marcaLetra('D', X(103), Y(65))] })],
  sala: ['Una pista con las áreas curvas', sala],
  antiguo: ['Campo desde arriba, con una línea que lo cruza de lado a lado delante de cada portería', () => campo({ antiguo: true })],
};

// ---------- ¿Ha entrado? Desde arriba: el campo, a la izquierda; la portería, a la derecha ----------
const gol = (x, aire = false) => [340, 220, [rect(3, 3, 334, 214, p(HIERBA), 12), rect(40, 5, 50, 210, { fill: HIERBA2 }), rect(208, 30, 118, 160, { fill: '#EAF4FF' }), L(Array.from({ length: 6 }, (_, i) => `M${224 + i * 17} 30V190`).join('') + Array.from({ length: 9 }, (_, i) => `M208 ${46 + i * 16}H326`).join(''), '#B7C2DD', 2), L('M208 30H326V190H208', C.tinta, 5), rect(184, 4, 24, 212, { fill: CAL }), [30, 190].map((y) => rect(182, y - 13, 28, 26, p('#fff'), 4)), aire ? elip(x, 130, 24, 8, { fill: '#1D1747', fillOpacity: 0.25 }) : '', balonEn(x, 110, 27)]];
const GOLES = {
  dentro: ['El balón, pasada la raya', () => gol(252)], pisa: ['El balón, encima de la raya', () => gol(196)], casi: ['El balón toca un poco la raya por dentro de la portería', () => gol(226)], fuera: ['El balón, antes de la raya', () => gol(118)],
  // de lado: el poste, la raya y el balón por el aire
  aire: ['De lado: el balón, por el aire, pasada la raya, y una portera que lo toca', () => [340, 250, [rect(3, 3, 334, 244, p('#D8F0FF'), 12), rect(5, 200, 330, 45, { fill: HIERBA }), linea(5, 200, 335, 200, 5), rect(112, 200, 20, 45, { fill: CAL }), L('M122 30L300 60V200', '#9DABCF', 5), L('M122 62L300 88M122 96L300 116M122 130L300 144M122 164L300 172M166 38V200M210 46V200M254 53V200', '#B7C2DD', 2), rect(113, 24, 18, 178, p('#fff'), 4), L('M126 160L150 132M28 110Q90 74 158 96', C.tinta, 0), P('M22 116Q82 62 158 92', { ...p('none', 4, C.senal), strokeDasharray: '9 10' }), balonEn(194, 104, 27), [[[236, 198], [252, 150], [226, 108]], [[262, 198], [256, 150], [230, 124]]].map(([a, b, c]) => [L(`M${a}L${b}`, C.tinta, 0)]), L('M290 198Q286 150 240 122', C.tinta, 27), L('M290 198Q286 150 240 122', '#8A5CF0', 17), circ(230, 114, 19, p(MARCA)), L('M222 104v11M231 101v12M239 105v10', C.tinta, 3.5)]]],
};

/** Flecha de pase entre dos fichas, sin taparlas. */
const entre = (a, b, X, Y) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), t = (m) => [a[0] + ((b[0] - a[0]) * m) / d, a[1] + ((b[1] - a[1]) * m) / d], i = t(5.4), f = t(d - 6); return flecha(X(i[0]), Y(i[1]), X(f[0]), Y(f[1])); };

// ---------- Fuera de juego: atacan las redondas naranjas, hacia la derecha ----------
const jugada = (o) => campo({ x0: o.x0 ?? 57, k: 5, cuerpo: ({ X, Y }) => [o.azul.map(([x, y, t]) => ficha(X(x), Y(y), t ?? '', { rival: true, r: 20 })), o.pases ? '' : entre(o.de, o.a, X, Y), ficha(X(o.de[0]), Y(o.de[1]), '10', { r: 20 }), bola(X(o.de[0] + 3.4), Y(o.de[1] + 4.6), 10), (o.mas ?? []).map(([x, y, t]) => ficha(X(x), Y(y), t ?? '', { r: 20 })), o.pases ? '' : ficha(X(o.a[0]), Y(o.a[1]), '9', { r: 20, aro: true }), (o.letras ?? []).map(([t, x, y]) => marcaLetra(t, X(x), Y(y), 19))] });
const PORTERA = [102, 34, '1'];
const FUERAS = {
  si: ['Campo con fichas: la 9 recibe un pase más adelantada que los defensas', () => jugada({ azul: [PORTERA, [82, 18], [80, 46]], de: [64, 40], a: [90, 28] })],
  no: ['Campo con fichas: la 9 recibe un pase con una defensa más cerca de la portería', () => jugada({ azul: [PORTERA, [94, 46], [80, 16]], de: [64, 40], a: [84, 30] })],
  'en-linea': ['Campo con fichas: la 9 recibe un pase a la misma altura que una defensa', () => jugada({ azul: [PORTERA, [86, 48], [78, 14]], de: [64, 40], a: [86, 26] })],
  'propio-campo': ['Campo con fichas: la 9 recibe un pase antes de la línea del medio', () => jugada({ x0: 30, azul: [PORTERA, [62, 18], [60, 50]], de: [36, 44], a: [48, 28] })],
  'tras-balon': ['Campo con fichas: la 10 tiene el balón cerca de la portería y pasa hacia atrás a la 9', () => jugada({ azul: [[99, 30, '1'], [78, 20], [76, 52]], de: [97, 46], a: [88, 24] })],
  pase: ['Campo con fichas: la 10 lleva el balón y hay cuatro compañeras con letras', () => jugada({ pases: true, azul: [PORTERA, [84, 22], [82, 44]], de: [62, 36], letras: [['A', 93, 30], ['B', 90, 52], ['C', 76, 15], ['D', 96, 12]] })],
  linea: ['Campo con fichas: la 10 lleva el balón y hay cuatro compañeras con letras', () => jugada({ pases: true, azul: [PORTERA, [88, 41], [78, 6], [74, 62]], de: [66, 34], letras: [['A', 84, 27], ['B', 73, 48], ['C', 95, 54], ['D', 88, 14]] })],
};

// ---------- Pizarras: el equipo ataca hacia la derecha ----------
const LINEAS = (ns) => ns.map((c, i) => Array.from({ length: c }, (_, j) => [24 + (i * 62) / (ns.length - 1 || 1), 34 + (j - (c - 1) / 2) * (c > 4 ? 13 : c > 3 ? 16 : c > 2 ? 18 : 24) ])).flat();
const pizarra = (pts, { letras: ls = {}, mas = () => '' } = {}) => { const k = 3.7, X = (m) => 14 + m * k, Y = (m) => 14 + m * k; const [w, h, c] = campo({ k }); return [w, h, [c, mas({ X, Y }), [[5, 34], ...pts].map(([x, y], i) => (ls[i] ? marcaLetra(ls[i], X(x), Y(y), 16) : ficha(X(x), Y(y), i ? '' : '1', { r: 14, color: i ? NARANJA : MARCA })))]]; };
const contra = (ns) => `Pizarra con una portera y ${ns.reduce((a, b) => a + b)} fichas`;
const T = (ns, o) => [contra(ns), () => pizarra(LINEAS(ns), o)];
const ROMBO = [[22, 10], [22, 26], [22, 42], [22, 58], [42, 34], [55, 18], [55, 50], [68, 34], [88, 24], [88, 44]];
const TACTICAS = {
  '4-3-3': T([4, 3, 3]), '5-3-2': T([5, 3, 2]), '5-4-1': T([5, 4, 1]), '4-4-1': T([4, 4, 1]),
  rombo: ['Pizarra con las cuatro fichas del medio unidas por una línea', () => pizarra(ROMBO, { mas: ({ X, Y }) => P(`M${X(42)} ${Y(34)}L${X(55)} ${Y(18)}L${X(68)} ${Y(34)}L${X(55)} ${Y(50)}Z`, { ...p('#fff', 5, C.senal), fillOpacity: 0.45 }) })],
  carrileros: ['Pizarra con tres, cuatro y tres fichas, y dos flechas hacia atrás', () => pizarra(LINEAS([3, 4, 3]), { mas: ({ X, Y }) => [flecha(X(51), Y(10), X(28), Y(7), { trazos: false }), flecha(X(51), Y(58), X(28), Y(61), { trazos: false })] })],
  portera: ['Un equipo en el campo, con cuatro letras', () => pizarra(LINEAS([4, 4, 2]), { letras: { 0: 'B', 2: 'C', 5: 'A', 9: 'D' } })],
  puestos: ['Pizarra con cuatro fichas señaladas con letras', () => pizarra(LINEAS([4, 3, 3]), { letras: { 1: 'A', 2: 'B', 6: 'C', 9: 'D' } })],
};

// ---------- Cuadro de una copa, con una ronda señalada ----------
const cuadro = (ronda) => () => { const xs = [14, 104, 194, 284], w = 66, h = 22, ys = [Array.from({ length: 8 }, (_, i) => 14 + i * 30), [29, 89, 149, 209], [59, 179], [119]]; const col = { cuartos: 0, semis: 1, final: 2 }[ronda];
  return [366, 262, [xs.map((x, c) => ys[c].map((y, i) => [c < 3 ? L(`M${x + w} ${y + h / 2}H${x + w + 12}V${ys[c + 1][Math.floor(i / 2)] + h / 2}H${xs[c + 1]}`, '#8A90B0', 4) : ''])), xs.map((x, c) => ys[c].map((y) => rect(x, y, w, h, p(c === col ? MARCA : c === 3 ? '#fff' : '#DCE4F7', c === col ? 5 : 4), 6))), L('M300 78Q288 78 290 88T302 96M334 78Q346 78 344 88T332 96', C.tinta, 5), P('M299 72H335V88Q334 100 321 102V108H330V115H304V108H313V102Q300 100 299 88Z', p(C.amarillo, 4))]]; };
const CUADROS = { semis: ['Cuadro de una copa de ocho equipos, con una ronda de cuatro huecos pintada', cuadro('semis')], final: ['Cuadro de una copa de ocho equipos, con dos huecos pintados', cuadro('final')] };

export const familias = [
  sueltos('campo', 'El campo de fútbol desde arriba, a escala, con una parte pintada o con letras:', CAMPOS), sueltos('gol', 'El balón y la raya de gol, de cerca:', GOLES),
  sueltos('fuera-de-juego', 'Fichas en el campo: las naranjas atacan hacia la derecha y la 10 pasa a la 9:', FUERAS), sueltos('tactica', 'Pizarra con la portera (amarilla, con un 1) y las demás fichas; atacan hacia la derecha:', TACTICAS), sueltos('cuadro', 'Eliminatoria de ocho equipos con una ronda pintada:', CUADROS),
];
