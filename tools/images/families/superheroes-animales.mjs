// Planeta Súper, animales de verdad con habilidades que parecen poderes: camuflaje, redes, planeo, oído, nariz… Cada especie, con las partes que la distinguen.
import { C, L, LETRAS, P, busto, chapa, circ, elip, fallo, letra, linea, mover, n, p, poli, rect, suelo, tubo, vineta } from './_superheroes.mjs';
import { recta } from './_laboratorio.mjs';
import { azar, polar } from './_trazo.mjs';
import { lamina } from './_fino.mjs';

const VERDE = '#62B94E', VERDE_OSC = '#2F7D38', RAMA = '#9A6A3F', ARENA = '#F1DDB0', MAR = '#CDEBFA';
const rama = (d, w = 15) => tubo(d, RAMA, w);
const ojo = (x, y, r, m = 0) => [circ(x, y, r, { fill: C.tinta }), circ(x - r * 0.3 + m, y - r * 0.36, r * 0.32, { fill: '#fff' })];
/** Fila de pinchos sobre una curva `f(t)` (t de 0 a 1), hacia fuera del punto (cx, cy). */
const pinchos = (f, k, largo, ancho, cx, cy, color, w = 4) => Array.from({ length: k }, (_, i) => { const [x, y] = f(k > 1 ? i / (k - 1) : 0), d = Math.hypot(x - cx, y - cy), u = (x - cx) / d, v = (y - cy) / d; return poli([[x - v * ancho, y + u * ancho], [x + u * largo, y + v * largo], [x + v * ancho, y - u * ancho]], p(color, w)); });
const arco = (cx, cy, rx, ry, a, b) => (t) => { const g = ((a + (b - a) * t) * Math.PI) / 180; return [cx + rx * Math.cos(g), cy + ry * Math.sin(g)]; };
const alga = (x, y, h, c = '#5DAE7B') => L(`M${x} ${y}q-14 ${-h * 0.25} 0 ${-h * 0.5}t0 ${-h * 0.5}`, c, 9);
const pez = (x, y, k = 1, color = C.naranja, giro = 0) => mover([P('M18 0L38-13V13Z', p(color, 4)), elip(0, 0, 23, 13, p(color, 4)), circ(-11, -3, 3, { fill: C.tinta })], x, y, k, giro);

// ---------- Insecto hoja ----------
const HOJA = 'M-112 0C-96-34-52-62-10-52C14-46 30-28 36-13V13C30 28 14 46-10 52C-52 62-96 34-112 0Z';
const nervios = 'M-108 0H34M-76-2L-58-30M-46-2L-26-40M-14-2L6-32M-76 2L-58 30M-46 2L-26 40M-14 2L6 32';
/** Visto desde arriba, con la cabeza a la derecha y unos 200 de largo. */
const insectoHoja = (color = VERDE) => [
  // patas de atrás y de en medio, con sus láminas; las de delante, abiertas como hojitas
  [-1, 1].map((s) => [L(`M10 ${s * 30}L-8 ${s * 74}L-40 ${s * 92}M30 ${s * 20}L40 ${s * 70}L18 ${s * 96}`, C.tinta, 11), L(`M10 ${s * 30}L-8 ${s * 74}L-40 ${s * 92}M30 ${s * 20}L40 ${s * 70}L18 ${s * 96}`, '#8FD06F', 4), P(`M58 ${s * 10}L84 ${s * 26}Q110 ${s * 30} 114 ${s * 54}Q92 ${s * 58} 78 ${s * 40}Q58 ${s * 34} 58 ${s * 10}Z`, p('#8FD06F')), L(`M113 ${s * 53}l12 ${s * 10}`, C.tinta, 5)]),
  P(HOJA, p(color)), L(nervios, VERDE_OSC, 4), P('M-88-24q8 8 16-10M-88 26q10-4 18 8', p('none', 6, '#A9713B')), P('M34-16H60Q72-14 72 0T60 16H34Z', p('#7CC95E')), elip(84, 0, 17, 14, p('#8FD06F')), circ(90, -11, 5, p(C.dorado, 3)), circ(90, 11, 5, p(C.dorado, 3)), L('M98-5L116-14M98 5L116 14', C.tinta, 4)];
/** De lado, de pie sobre sus patas en (0, 0). */
const hojaLado = () => [L('M-34-40L-46-14L-40 0M4-42L0-16L10 0M44-44L58-20L54 0', C.tinta, 11), L('M-34-40L-46-14L-40 0M4-42L0-16L10 0M44-44L58-20L54 0', '#8FD06F', 4), P('M-104-62C-84-104-30-112 14-88Q40-74 58-62Q46-40 14-34C-30-26-80-34-104-62Z', p(VERDE)), L('M-100-62Q-20-56 52-62M-66-62L-50-86M-34-60L-16-90M-2-60L16-80M-66-60L-54-40M-34-58L-22-36M-2-58L10-42', VERDE_OSC, 4), L('M-86-78q10 6 14-8', '#A9713B', 6), elip(70, -64, 17, 14, p('#8FD06F')), circ(76, -68, 5, p(C.dorado, 3)), L('M82-74L100-88M84-70L104-76', C.tinta, 4)];
const hojita = (x, y, giro, k = 1) => mover([L('M0 0H14', C.tinta, 6), P('M10 0C28-34 76-40 112 0C76 40 28 34 10 0Z', p(VERDE)), L('M14 0H106M40-2L56-19M66-2L82-16M40 2L56 19M66 2L82 16', VERDE_OSC, 4)], x, y, k, giro);
const conPatas = (x, y, giro, k = 1) => mover([L('M36-20L26-46L38-58M60-24V-50L74-58M82-18L94-42L108-44M36 20L26 46L38 58M60 24V50L74 58M82 18L94 42L108 44', C.tinta, 6), P('M10 0C28-34 76-40 112 0C76 40 28 34 10 0Z', p(VERDE)), L('M14 0H106M40-2L56-19M66-2L82-16M40 2L56 19M66 2L82 16', VERDE_OSC, 4)], x, y, k, giro);

// ---------- Arañas ----------
const pelos = (r1, r2, k, cx, cy, ry = 1) => `M${Array.from({ length: k * 2 }, (_, i) => { const [x, y] = polar(0, 0, i % 2 ? r1 : r2, (i * 180) / k); return `${n(cx + x)} ${n(cy + y * ry)}`; }).join('L')}Z`;
/** Araña saltarina de frente. (0, 0): centro de la cara, de unos 150 de ancho. */
const saltarina = (m = 0) => [
  P(pelos(66, 74, 26, 0, -34, 0.86), p('#8A5A3A')),
  [-1, 1].map((s) => ['M46 10Q84-46 118-14Q134 8 130 50', 'M52 20Q98-16 112 22Q118 44 106 66', 'M44 34Q74 20 82 50Q84 66 74 78', 'M58-8Q104-84 148-40Q164-10 164 34'].map((d) => { const q = s < 0 ? d.replace(/([MQ ])(-?\d+) ?(-?\d+)/g, (_, c, x, y) => `${c}${-x} ${y}`) : d; return [L(q, C.tinta, 25), L(q, '#A8714A', 15)]; })),
  P(pelos(76, 83, 30, 0, 4, 0.7), p('#A8714A')), P('M-24 40Q-30 66-14 74Q-2 62-2 42ZM24 40Q30 66 14 74Q2 62 2 42Z', p('#2FB39A')),
  [-1, 1].map((s) => [P(`M${s * 34} 40Q${s * 54} 48 ${s * 46} 72Q${s * 34} 80 ${s * 28} 66Z`, p('#F0DCC0', 4)), circ(s * 60, 0, 14, p(C.tinta, 4)), circ(s * 57 + m / 3, -4, 4, { fill: '#fff' }), circ(s * 40, -32, 5.5, { fill: C.tinta }), circ(s * 56, -38, 9, { fill: C.tinta }), circ(s * 25, 8, 25, p('#1E2F3D', 6)), circ(s * 25 + m, 9, 15, { fill: '#0E1420' }), circ(s * 25 - 7 + m, -2, 8, { fill: '#fff' }), circ(s * 25 + 8 + m, 17, 4, { fill: '#7FD6E8' })])];
/** Araña lanzarredes, colgada boca abajo: el cuerpo es largo y fino, y la red va entre las patas de delante. */
const lanzarredes = (x, y) => mover([
  L('M-60-130V-86M60-130V-86M0-130V-100', '#9AA3C4', 4),
  ['M-8-26L-52-54L-60-104', 'M8-26L52-54L60-104', 'M-6-16L-66-14L-34-78L-20-108', 'M6-16L66-14L34-78L20-108'].map((d) => cable2(d, '#A57B52')),
  P('M-10-14Q-17-54-10-98Q0-110 10-98Q17-54 10-14Z', p('#B98D60')), L('M0-94V-34M-6-74l6 7l6-7M-6-54l6 7l6-7', '#7A5636', 4),
  // la red: un rectángulo de hilos rizados
  rect(-52, 66, 104, 58, { fill: '#F2F7FF' }), L([0, 1, 2, 3, 4, 5].map((i) => `M${-52 + i * 20.8} 66V124`).join('') + [0, 1, 2, 3].map((i) => `M-52 ${66 + i * 19.3}H52`).join(''), '#8E9BD0', 4), rect(-52, 66, 104, 58, p('none', 4, '#5F6CA8')),
  ['M-12 6L-70 14L-52 66', 'M12 6L70 14L52 66', 'M-10 12L-88 48L-52 124', 'M10 12L88 48L52 124'].map((d) => cable2(d, '#A57B52')),
  elip(0, 2, 22, 20, p('#B98D60')), [-1, 1].map((s) => [circ(s * 10, 12, 11, p('#1E2F3D', 4)), circ(s * 10 - 3, 9, 3.6, { fill: '#fff' }), circ(s * 14, -6, 3, { fill: C.tinta })])], x, y, 1);
const cable2 = (d, c) => [L(d, C.tinta, 12), L(d, c, 5)];

// ---------- Matamata ----------
const CORTEZA = '#8C6A42', PIEL = '#A98455';
/** Cabeza vista desde arriba: un triángulo plano, con flecos y un hocico como una pajita. Mira a la derecha desde (0, 0). */
const cabezaMata = () => [P('M-70-20Q-40-30-14-26L-2-34L10-26C18-44 32-60 44-54Q62-38 76-12L112-6V6L76 12Q62 38 44 54C32 60 18 44 10 26L-2 34L-14 26Q-40 30-70 20Z', p(PIEL)), L('M-54-26l-6-12M-36-28l-4-14M-18-26l-2-14M-54 26l-6 12M-36 28l-4 14M-18 26l-2 14', C.tinta, 6), L('M36-52l-10-14M36 52l-10 14', C.tinta, 6), L('M-60 0H10M18 0q20-20 34-30M18 0q20 20 34 30', '#7A5A34', 5), ojo(74, -13, 5), ojo(74, 13, 5)];
const matamata = () => [
  [[-86, -66, -140], [54, -78, -50], [-86, 66, 140], [54, 78, 50]].map(([x, y, a]) => mover([P('M-24-14Q14-24 40-16L52-8L42 0L52 8L38 15Q10 22-24 14Z', p(PIEL))], x, y, 1, a)), mover(cabezaMata(), 158, 0, 1),
  P('M-136 0Q-138-28-124-34L-126-54L-104-56L-98-78L-76-74L-58-94L-38-84L-14-98L8-84L32-90L44-70L68-66L74-44L92-34Q100-16 100 0T92 34L74 44L68 66L44 70L32 90L8 84L-14 98L-38 84L-58 94L-76 74L-98 78L-104 56L-126 54L-124 34Q-138 28-136 0Z', p(CORTEZA)),
  [[-90, -40, 0.82], [-34, -50, 0.94], [26, -44, 0.82], [-90, 40, 0.82], [-34, 50, 0.94], [26, 44, 0.82], [-96, 0, 0.86], [-38, 0, 1.04], [26, 0, 0.94], [74, 0, 0.6]].map(([x, y, k]) => mover([P('M-30 0L-18-24H16L30 0L16 24H-18Z', p('#B98D55', 4)), P('M-30 0L-18-24H16L4-4Z', { fill: '#DDB980' }), P('M4-4L30 0L16 24H-18Z', { fill: '#9C7444' }), L('M-30 0L4-4L16-24M4-4L30 0M4-4L-18 24M4-4L16 24M4-4L-18-24', '#5E452A', 3), P('M-30 0L-18-24H16L30 0L16 24H-18Z', p('none', 4))], x, y, k)), L('M-112-46q10-8 18-2M66 50q-10 8-18 2M-60 78q12 8 22 0', '#5C9A52', 7)];
const hojaSeca = (x, y, a, c = '#C98B4A', k = 1) => mover([P('M-34 0Q-8-22 34 0Q-8 22-34 0Z', p(c, 4)), L('M-30 0H28', '#7A4F28', 3)], x, y, k, a);

// ---------- Lagarto cornudo ----------
const LAG = '#E0B27A';
const lagartoArriba = () => [
  P('M-92-14Q-140-10-164 4Q-138 14-92 14Z', p(LAG)), pinchos((t) => [-100 - t * 44, -12 + t * 8], 4, 9, 4, -110, 30, '#FFF0D2', 3), pinchos((t) => [-100 - t * 44, 12 - t * 6], 4, 9, 4, -110, -30, '#FFF0D2', 3),
  ['M-56-56L-88-100L-108-96', 'M44-58L62-100L86-106', 'M-56 56L-88 100L-108 96', 'M44 58L62 100L86 106'].map((d, i) => { const [x, y] = d.split('L').at(-1).split(/(?=-)| /).filter(Boolean).map(Number), s = i < 2 ? -1 : 1, u = Math.sign(x); return [L(d, C.tinta, 28), L(`M${x} ${y}l${u * 18} ${s * -4}M${x} ${y}l${u * 16} ${s * 8}M${x} ${y}l${u * 5} ${s * 16}`, C.tinta, 6), L(d, LAG, 18)]; }),
  pinchos(arco(-20, 0, 86, 72, 198, 330), 10, 15, 6, -20, 0, '#FFF0D2'), pinchos(arco(-20, 0, 86, 72, 30, 162), 10, 15, 6, -20, 0, '#FFF0D2'), elip(-20, 0, 86, 72, p(LAG)),
  [[-66, -24], [-32, -36], [6, -34], [-66, 24], [-32, 36], [6, 34]].map(([x, y]) => elip(x, y, 13, 9, { fill: '#A8673C' })), L('M-96 0H40', '#FFF0D2', 7), [[-80, -44], [-50, -6], [-14, -14], [-14, 14], [-50, 50], [24, 10], [24, -12], [-14, 56], [-14, -56]].map(([x, y]) => poli([[x - 5, y + 4], [x, y - 7], [x + 5, y + 4]], p('#FFF0D2', 3))),
  pinchos((t) => [66 + Math.abs(t - 0.5) * 24, -42 + t * 84], 7, 32, 9, 110, 0, '#FFF0D2'), P('M58-30Q66-44 92-40Q122-30 134-8V8Q122 30 92 40Q66 44 58 30Z', p('#EBC38F')), circ(104, -28, 7, p('#fff', 3)), circ(104, 28, 7, p('#fff', 3)), circ(105, -29, 3.4, { fill: C.tinta }), circ(105, 29, 3.4, { fill: C.tinta }), circ(124, -5, 2.6, { fill: C.tinta }), circ(124, 5, 2.6, { fill: C.tinta })];
const lagartoLado = () => [
  P('M-118-34Q-166-30-186-6Q-150-12-112-10Z', p(LAG)), pinchos((t) => [-126 - t * 44, -34 + t * 20], 4, 13, 5, -130, 20, '#FFF0D2', 3),
  [-64, 62].map((x) => [L(`M${x} -26L${x + (x < 0 ? -26 : 16)} 0h22`, C.tinta, 26), L(`M${x} -26L${x + (x < 0 ? -26 : 16)} 0h22`, LAG, 16)]),
  pinchos(arco(-14, -28, 116, 72, 192, 322), 11, 22, 8, -14, -10, '#FFF0D2'), P('M-132-26C-124-84-66-104-14-102C52-100 96-74 104-36Q92-8 40-6H-76Q-124-6-132-26Z', p(LAG)),
  [[-84, -58], [-42, -76], [6, -78], [50, -62]].map(([x, y]) => elip(x, y, 17, 10, { fill: '#A8673C' })), [[-106, -40], [-64, -42], [-22, -54], [26, -52], [66, -40], [-40, -24], [4, -30]].map(([x, y]) => poli([[x - 8, y + 6], [x, y - 11], [x + 8, y + 6]], p('#FFF0D2', 3))), P('M-124-20Q-10 0 96-22', p('none', 5, '#FFF0D2')),
  pinchos((t) => [104 + t * 34, -76 - t * 18], 3, 40, 10, 150, -20, '#FFF0D2'), pinchos(() => [104, -46], 1, 32, 9, 150, -46, '#FFF0D2'), P('M92-48Q92-88 132-94Q170-94 190-58Q196-38 180-30H116Q94-30 92-48Z', p('#EBC38F')), L('M190-46Q168-38 146-42', C.tinta, 4), circ(148, -68, 9, p('#fff', 4)), circ(150, -68, 4.6, { fill: C.tinta }), circ(182, -58, 2.6, { fill: C.tinta })];

// ---------- Dragón de mar ----------
const DRAG = '#C9B63E', FRONDA = '#7FA63A';
const fronda = (x, y, a, k = 1) => mover([L('M0 0Q14-6 26 0', C.tinta, 9), L('M0 0Q14-6 26 0', DRAG, 3), P('M24-3Q34-30 58-34Q62-22 50-12Q72-18 88-4Q76 8 56 6Q66 14 62 28Q36 26 24 5Z', p(FRONDA, 4)), L('M32 0Q50 0 74-4M34-3L50-24M36 3L54 18', '#5C8C2A', 3)], x, y, k, a);
const CUERPO_D = 'M128-66Q104-74 88-50Q74-22 36-8Q-20 14-66-6Q-116-28-150 10Q-172 40-160 74';
const dragonMar = (mueve) => [
  fronda(84, -76, -112, 0.86), fronda(34, -26, -98, 0.95), mueve ? '' : [fronda(-28, -16, -108, 0.92), fronda(-86, -28, -112, 0.9)], fronda(-146, 0, -160, 0.95), fronda(-166, 46, 170, 0.9), fronda(-160, 74, 74, 0.86), fronda(70, -10, 68, 0.95), fronda(4, 14, 88, 1.02), fronda(-58, 6, 102, 0.96), fronda(-116, 0, 110, 0.84),
  L(CUERPO_D, C.tinta, 30), L(CUERPO_D, DRAG, 20), L('M96-54Q80-18 38-2M20 4Q-20 14-58 2M-78-6Q-116-20-142 14', '#E8DA7A', 5), P('M92-46Q104-10 74 4Q30 30-18 14Q24-10 60-22Q80-34 92-46Z', p('#D8C653')),
  L('M88-26l-12-8M72-12l-10-9M50 2l-8-10M26 10l-4-11', '#8C7A22', 5),
  P('M104-84Q122-98 142-88Q152-80 162-74L204-66L212-72Q220-62 214-50L204-54L158-55Q134-44 112-52Q98-64 104-84Z', p(DRAG)), circ(136, -74, 9.5, p('#fff', 4)), circ(138, -74, 4.6, { fill: C.tinta }), fronda(116, -92, -78, 0.62),
  mueve ? [mover([P('M0 0C2-34 34-52 60-40C62-14 34 10 0 0Z', { ...p('#fff', 5, '#1F8CC4'), fillOpacity: 0.85 }), L('M8-6L46-34M8-1L56-20', '#1F8CC4', 3)], 92, -40, 1.05, 84), mover([P('M0 0Q10-46 44-42Q80-46 92 0Z', { ...p('#fff', 5, '#1F8CC4'), fillOpacity: 0.85 }), L('M16-3V-28M36-3V-38M56-3V-38M76-3V-28', '#1F8CC4', 3)], -102, -36, 1, 10), L('M146-10q14 12 6 28M164-22q20 16 10 44M-92-88q14-12 32-6M-92-108q20-16 46-6', C.senal, 6)] : ''];

// ---------- Otros ----------
const topo = () => [
  P('M-96 60C-100-50-52-94 0-94S100-50 96 60Z', p('#4B4560')), [-1, 1].map((s) => [P(`M${s * 50} 8C${s * 84}-14 ${s * 132}-6 ${s * 142} 26C${s * 146} 52 ${s * 112} 66 ${s * 84} 58Q${s * 58} 48 ${s * 50} 8Z`, p('#E9A08E')), [[134, 6, -36], [148, 24, -8], [146, 44, 18], [128, 60, 48], [104, 66, 72]].map(([x, y, a]) => mover(P('M-4-8L30 0L-4 8Z', p('#FFF4E0', 4)), s * x, y, 1, s > 0 ? a : 180 - a)), circ(s * 28, -44, 4.6, { fill: C.tinta })]),
  Array.from({ length: 22 }, (_, i) => { const a = 8.2 + i * 16.36, [x, y] = polar(0, 0, i % 2 ? 48 : 42, a), [u, v] = polar(0, 0, 16, a); return `M${n(u)} ${n(v)}L${n(x)} ${n(y)}`; }).map((d) => [L(d, C.tinta, 15), L(d, '#FF8FA9', 8)]), circ(0, 0, 18, p('#FF8FA9')), elip(-7, 0, 3.6, 5.5, { fill: '#8E2F45' }), elip(7, 0, 3.6, 5.5, { fill: '#8E2F45' })];
const anemona = (x, y, k = 1) => mover([Array.from({ length: 11 }, (_, i) => { const [a, b] = polar(0, 0, 36, 180 + i * 18 + 0.1), [c, d] = polar(0, 0, 14, 180 + i * 18); return `M${n(c)} ${n(d)}Q${n((a + c) / 2 + 5)} ${n((b + d) / 2)} ${n(a)} ${n(b)}`; }).map((d) => [L(d, C.tinta, 11), L(d, '#FFF1B8', 5)]), P('M-18-6Q0-20 18-6L14 14H-14Z', p('#F4C95D'))], x, y, k);
const pinza = (s, x, y) => mover([P('M0 12C-18 8-24-14-12-32L-4-14L4-36C22-26 24 4 0 12Z', p('#E9825A'))], x, y, 1, s * 12);
const cangrejo = () => [
  [-1, 1].map((s) => [0, 1, 2].map((i) => { const d = `M${s * 56} ${8 + i * 12}Q${s * (98 + i * 2)} ${-10 + i * 18} ${s * (112 - i * 10)} ${44 + i * 14}`; return [L(d, C.tinta, 18), L(d, i % 2 ? '#F7D9B0' : '#E9825A', 9)]; })),
  [-1, 1].map((s) => { const d = `M${s * 46}-18Q${s * 84}-24 ${s * 88}-58`; return [L(d, C.tinta, 23), L(d, '#E9825A', 13), pinza(s, s * 90, -66)]; }), anemona(-96, -110, 1.12),
  P('M-64-14Q-58-46 0-48T64-14Q62 34 30 44H-30Q-62 34-64-14Z', p('#F7D9B0')), P('M-48-24L-20-36L0-14L20-36L48-24L36 2L52 18L26 34L0 14L-26 34L-52 18L-36 2Z', p('#C95B4B', 4)), [-1, 1].map((s) => [L(`M${s * 18}-46V-62`, C.tinta, 6), ojo(s * 18, -66, 8)])];
const sengi = () => [
  L('M-104-22Q-160-26-196 8', C.tinta, 13), L('M-104-22Q-160-26-196 8', '#B9835A', 5), L('M-66-20L-96 12L-66 40M-62 40H-30M52-6L46 40M34-6L28 40M46 40h18M28 40h16', C.tinta, 13), L('M-66-20L-96 12L-66 40M-62 40H-30M52-6L46 40M34-6L28 40M46 40h18M28 40h16', '#B9835A', 5),
  P('M-112-20C-114-74-56-94 0-84Q36-78 56-52Q70-20 40-4Q-10 12-70 8Q-108 4-112-20Z', p('#C79468')), P('M-60 4Q0 12 42-6Q20-22-20-18T-60 4Z', { fill: '#F3DDC0' }), mover([elip(0, -18, 15, 25, p('#C79468')), elip(0, -16, 7, 15, { fill: '#F2B5A5' })], 62, -84, 1, -14),
  P('M38-66Q52-98 86-92Q112-84 128-62Q156-46 170-14Q172-2 162-2Q150-30 118-40Q96-20 64-26Q38-38 38-66Z', p('#C79468')), circ(92, -66, 13, p('#FFF4E0', 4)), circ(94, -66, 8, { fill: C.tinta }), circ(91, -69, 2.6, { fill: '#fff' }), circ(166, -6, 5.5, p('#8E4A3F', 3)), L('M136-42l16-12M142-36l20-6', C.tinta, 3)];
const cuervo = () => [L('M-14 0V24M10 0V24M-24 26h20M0 26h20', C.tinta, 6), P('M-84 18L-60-18C-52-66-12-90 26-86L44-60C52-20 26 6-14 6Q-44 8-84 18Z', p('#2A2E45')), P('M-72 8C-60-46-20-56 10-46C16-20-14 0-72 8Z', p('#3E4568', 4)), circ(36, -92, 31, p('#2A2E45')), P('M60-104Q88-104 104-84Q84-82 62-78Z', p('#5B617F')), circ(46, -98, 8, p('#fff', 3)), circ(48, -98, 4, { fill: C.tinta })];
const pulpo = () => {
  // primero, el cuerpo; detrás, los ocho brazos juntos, que se afilan como la cola de una hoja
  const A = [[-34, -66, -26, -178], [34, 66, 26, -178], [-24, -46, -18, -198], [24, 46, 18, -198], [-15, -28, -11, -212], [15, 28, 11, -212], [-5, -9, -4, -222], [5, 9, 4, -222]].map(([a, b, c, x]) => `M44 ${a}C-10 ${b * 1.3}-90 ${b}${x} ${c}`);
  return [A.map((d) => [L(d, C.tinta, 31), L(d, '#8F5A3E', 21), L(d, '#FFF4E0', 21).replace('<path ', '<path stroke-dasharray="12 20" stroke-linecap="butt" ')]),
    [-1, 1].map((s) => [P(`M46 ${s * 30}Q44 ${s * 66} 62 ${s * 66}Q80 ${s * 64} 78 ${s * 30}Z`, p('#8F5A3E')), circ(62, s * 51, 9, p('#fff', 4)), circ(64, s * 51, 4.500, { fill: C.tinta })]),
    P('M30-32Q60-46 100-46Q150-40 166 0Q150 40 100 46Q60 46 30 32Q42 0 30-32Z', p('#8F5A3E')), L('M66-38Q76 0 66 38M96-40Q108 0 96 40M126-34Q136 0 126 34', '#FFF4E0', 11)];
};
const rana = () => [
  P('M-84 34C-116 24-112-14-76-20C-60-66 60-66 76-20C112-14 116 24 84 34Q0 54-84 34Z', p('#7FA65A')), P('M-54 34Q0 4 54 34Q0 50-54 34Z', p('#E9E3B8', 4)), [-1, 1].map((s) => [P(`M${s * 96} 2Q${s * 66}-2 ${s * 56} 22Q${s * 74} 40 ${s * 98} 28Z`, p('#6B9148', 4)), L(`M${s * 34} 26q${s * 4} 10 ${s * 16} 10m${s * -16}-10q${s * -4} 10 ${s * -10} 11`, C.tinta, 6), circ(s * 34, -44, 16, p('#7FA65A')), L(`M${s * 34 - 9}-43q9 8 18 0`, C.tinta, 5)]), L('M-32-14Q0-2 32-14', C.tinta, 5), circ(-7, -28, 2.4, { fill: C.tinta }), circ(7, -28, 2.4, { fill: C.tinta })];
const grieta = (x, y, k = 1) => mover(L('M-46 0L-20 6L-8-2L14 8L44 0M-20 6L-26 22M14 8L10 26L20 36', '#9B6A3C', 4), x, y, k);
const huevoSemilla = (x, y, k = 1, a = 0) => mover([P('M-22 0Q-22-20 0-20T22 0Q22 20 0 20T-22 0Z', p('#8A5330', 4)), P('M18-9L32-6V6L18 9Z', p('#D9A05B', 4)), L('M-14-6Q0-12 12-6M-15 3H13M-10 11Q2 14 10 10', '#5B3520', 3)], x, y, k, a);

const marco = (w, h, fondo, cuerpo) => vineta(4, 4, w, h, cuerpo, { fondo });
const FAUNA = {
  'insecto-hoja': ['Insecto verde y plano con forma de hoja', 290, 240, () => mover(insectoHoja(), 138, 120, 1.08)],
  'rama-tres-escondidos': ['Una rama con muchas hojas verdes; algunas tienen patas', 760, 330, () => [rama('M8 170Q190 144 380 168T752 158', 17), [[64, 160, -104], [118, 160, 84], [262, 156, 96], [306, 160, -78], [462, 170, 76], [570, 168, 84], [598, 166, -100], [694, 160, 90]].map(([x, y, a]) => hojita(x, y, a, 1.12)), conPatas(188, 156, -90, 1.16), conPatas(354, 164, 90, 1.16), conPatas(474, 170, -86, 1.16)]],
  'arana-saltarina': ['Araña peluda de frente, con ocho ojos de distinto tamaño', 344, 206, () => mover(saltarina(), 172, 108, 0.98)],
  'arana-saltarina-rama': ['Araña de ojos enormes en la punta de una rama', 600, 300, () => marco(592, 292, '#E3F5E1', [rama('M-20 262Q80 236 226 232', 22), hojita(40, 238, -80, 0.8), hojita(100, 250, 70, 0.6), rama('M620 206Q540 196 452 222', 20), hojita(520, 198, -100, 0.8), hojita(560, 206, 90, 0.7), mover(saltarina(5), 176, 150, 0.86)])],
  'topo-estrella': ['Topo con nariz de estrella y patas como palas', 440, 310, () => marco(432, 302, '#DDF1FF', [suelo(190, 432, '#A9744A'), P('M-10 214Q60 170 108 220Q150 262 216 258T326 220Q376 172 446 214V320H-10Z', p('#8A5A38')), mover(topo(), 216, 156, 1.08), [[60, 262, 9], [120, 284, 7], [330, 280, 10], [392, 250, 7], [214, 288, 8]].map(([x, y, r]) => circ(x, y, r, { fill: '#6B4329' }))])],
  matamata: ['Tortuga de agua con caparazón de picos y cabeza de hoja', 500, 310, () => marco(492, 302, '#B7D9C6', [P('M-10 250Q120 230 250 256T510 246V320H-10Z', { fill: '#C9A873' }), hojaSeca(62, 56, 24), hojaSeca(420, 262, -14, '#A9713B', 1.1), hojaSeca(300, 40, -30, '#A9713B', 0.9), hojaSeca(90, 268, 10, '#D9A05B', 0.9), mover(matamata(), 184, 152, 1.08)])],
  'lenguado-cuatro': ['Fondo de arena en cuatro cuadros con letras', 560, 440, () => {
    const ptos = []; const al = azar('arena'); for (let i = 0; i < 150; i++) { const x = al() * 552, y = al() * 432; ptos.push(circ(x, y, 3 + (i % 3) * 1.6, { fill: ['#CFA869', '#B98F55', '#FFF3D0'][i % 3] })); }
    return [marco(552, 432, ARENA, [L('M30 60q30-14 60 0t60 0M330 170q30-14 60 0t60 0M340 380q30-14 60 0t60 0M330 60q24-12 48 0', '#DDBF85', 6), P('M36 334C60 286 150 272 206 306L240 290Q234 330 242 360L206 348C150 378 60 372 36 334Z', { ...p('#EFD9A8', 4, '#D2AE70') }), L('M66 300Q130 262 196 296M70 362Q130 388 190 356', '#D9B97E', 5), ptos, [[78, 316], [104, 304]].map(([x, y]) => [circ(x, y, 13, p('#E3C58B', 5)), circ(x, y, 6, { fill: C.tinta })])]), linea(280, 4, 280, 436, 7), linea(4, 220, 556, 220, 7), LETRAS.slice(0, 4).map((t, i) => chapa(t, 40 + (i % 2) * 276, 42 + Math.floor(i / 2) * 216, 26))];
  }],
  'lagarto-cornudo': ['Lagarto redondo y aplastado, con cuernos y pinchos', 440, 230, () => marco(432, 222, '#FFF1D2', [suelo(164, 432, '#E7C68E'), mover(lagartoLado(), 214, 184, 1.04)])],
  'lagarto-cornudo-arriba': ['Lagarto ancho y con pinchos, visto desde arriba', 380, 300, () => mover(lagartoArriba(), 204, 150, 1.1)],
  'dragon-de-mar': ['Pez cubierto de tiras como hojas, entre algas', 520, 360, () => marco(512, 352, MAR, [alga(40, 360, 150), alga(74, 360, 100, '#7FBF6B'), alga(478, 360, 190), alga(446, 360, 120, '#7FBF6B'), mover(dragonMar(), 246, 182, 1)])],
  'dragon-nadando': ['El mismo pez, con unas aletas transparentes que se mueven', 520, 360, () => marco(512, 352, MAR, [L('M20 60q20-12 40 0t40 0M400 310q20-12 40 0t40 0', '#93CFEA', 6), mover(dragonMar(true), 246, 182, 1)])],
  'arana-red': ['Araña colgada boca abajo con una red pequeña entre las patas', 340, 380, () => marco(332, 372, '#E8E4FA', [rama('M-20 22Q160 6 360 26', 14), mover(lanzarredes(0, 0), 166, 182, 1.2)])],
  'arana-red-manchas': ['La misma araña, sobre una hoja con manchitas blancas', 340, 470, () => marco(332, 462, '#E8E4FA', [rama('M-20 18Q160 4 360 22', 14), mover(lanzarredes(0, 0), 166, 160, 1.12), P('M10 402C70 336 250 330 322 396C260 456 80 462 10 402Z', p('#5FAE52')), L('M20 400Q160 388 314 396M90 394L120 364M150 392L184 356M210 392L240 366M90 400L120 432M150 398L184 440M210 398L240 426', '#3B7F38', 4), [[142, 384, 13], [170, 398, 17], [198, 380, 11], [180, 420, 9]].map(([x, y, r]) => elip(x, y, r * 1.3, r * 0.8, p('#fff', 4)))])],
  'matamata-boca': ['Tortuga con cabeza de hoja que abre muchísimo la boca ante unos peces', 540, 310, () => marco(532, 302, '#B7D9C6', [
    P('M-10 262Q140 246 280 268T560 256V320H-10Z', { fill: '#C9A873' }), P('M-60 60Q30 20 70 90L96 104L82 128L100 156L78 176L86 204L40 226H-60Z', p(CORTEZA)), L('M-10 80L30 110L10 150L44 180M30 110L70 96M10 150L74 146', '#5E452A', 6),
    P('M70 120Q130 92 196 104L232 66Q300 40 366 62L352 84Q300 92 276 150Q300 214 356 226L364 248Q290 262 236 226L190 208Q130 212 74 186Z', p(PIEL)), P('M276 150Q282 100 340 84Q300 92 276 150ZM276 150Q290 210 352 226Q300 214 276 150Z', { fill: PIEL }), P('M340 82Q258 88 250 150T344 228Q296 206 292 152T340 82Z', p('#F2A6A0')), L('M120 100l-6-18M150 98l-4-20M182 100l-2-18M120 206l-8 18M152 210l-6 20M184 210l-2 18', C.tinta, 7), ojo(300, 70, 7), L('M100 150H220', '#7A5A34', 5),
    pez(360, 150, 0.9), pez(424, 114, 0.85, '#F4C542', -10), pez(430, 194, 0.85, '#F07A9A', 12), pez(490, 152, 0.8), L('M500 92Q470 82 440 86M506 214Q476 226 446 222M398 152h-14', '#fff', 7)])],
  'insecto-hoja-andando': ['Insecto con forma de hoja que se balancea al andar por una rama', 640, 250, () => [rama('M8 208H632', 18), [[118, -13], [324, 0], [530, 13]].map(([x, a]) => mover(hojaLado(), x, 200, 0.98, a)), L('M190 44Q222 26 254 44M396 44Q428 26 460 44', C.senal, 7), L('M190 62l-2-19l19 0M460 62l2-19l-19 0', C.senal, 7)]],
  'cangrejo-anemona': ['Cangrejo con una anémona en una pinza y la otra vacía', 330, 300, () => marco(322, 292, MAR, [P('M-10 232Q80 214 160 236T340 226V310H-10Z', p(ARENA)), mover(cangrejo(), 166, 176, 1.02)])],
  'serpiente-planea': ['Serpiente de cuerpo plano, en forma de S, en el aire entre dos árboles', 580, 340, () => { const d = 'M150 108C190 68 236 84 232 124S170 176 200 206S300 194 302 154S262 96 300 82S386 110 376 156S352 218 404 214'; return marco(572, 332, '#DDF1FF', [
    rect(-20, -10, 78, 360, p('#9A6A3F')), rama('M50 84Q100 78 128 92', 14), hojita(100, 80, -60, 0.6), rect(514, -10, 80, 360, p('#9A6A3F')), rama('M524 262Q480 258 452 268', 14), hojita(494, 256, -75, 0.6), circ(30, 0, 70, p('#5FAE52')), circ(548, 0, 76, p('#5FAE52')), circ(96, -20, 50, p('#6CBD5E')), circ(470, -20, 54, p('#6CBD5E')), 
    L(d, C.tinta, 31), L(d, '#4DA85A', 21), L(d, '#FFE27A', 6), P('M396 198Q424 192 446 212Q444 230 424 234Q402 234 392 226Z', p('#4DA85A')), ojo(428, 208, 5), L('M446 222l18 6m-6-2l8-6', C.rojo, 4), L('M120 150q-18 14-30 34M150 236q-12 18-14 36M252 246q-6 14-6 30M330 238q0 16 6 30', '#8FBFE0', 6)]); }],
  'cuervo-y-persona': ['Un cuervo en una valla mira a una persona', 460, 310, () => marco(452, 302, '#DDF1FF', [suelo(270, 452, '#BFE6A8'), [30, 110, 190].map((x) => rect(x, 176, 24, 130, p('#C98F55'))), rect(-10, 196, 250, 22, p('#D9A266')), mover(cuervo(), 116, 170, 1.12), mover(busto('otra', { mira: -6 }), 342, 176, 1.32)])],
  'musarana-elefante': ['Animalito de patas largas con la nariz muy larga y doblada hacia abajo', 430, 230, () => marco(422, 222, '#FFF1D2', [suelo(176, 422, '#E7C68E'), mover(sengi(), 212, 144, 1.03)])],
  'pulpo-plano': ['Pulpo a rayas que nada con los brazos juntos hacia atrás', 460, 250, () => marco(452, 242, MAR, [P('M-10 190Q110 172 230 194T470 184V260H-10Z', { fill: ARENA }), elip(214, 210, 166, 14, { fill: '#D9BF8A' }), mover(pulpo(), 252, 110, 1.02)])],
  'insecto-hoja-huevos': ['Insecto hoja en una rama y huevos marrones con pico en el suelo', 440, 380, () => marco(432, 372, '#E3F5E1', [rama('M-20 142Q200 122 450 150', 16), mover(hojaLado(), 206, 130, 1.05), suelo(272, 432, '#C99F6B'), huevoSemilla(96, 312, 1.25, -12), huevoSemilla(206, 330, 1.35, 8), huevoSemilla(322, 308, 1.2, -20), L('M206 182v18M206 216v18M206 250v10', C.grisOsc, 5)])],
  'rana-bajo-tierra': ['Corte del suelo seco: abajo, una rana dentro de una funda fina', 440, 370, () => marco(432, 362, '#FFE9C2', [circ(364, 46, 24, p(C.amarillo)), rect(-6, 96, 444, 280, p('#D9A266')), grieta(70, 122), grieta(210, 116, 0.9), grieta(350, 124), rect(0, 176, 432, 200, { fill: '#B97F48' }), linea(0, 176, 432, 176, 4, '#9B6A3C'), elip(216, 266, 160, 84, p('#7A4F2C')), elip(216, 266, 144, 70, { ...p('#FBF3E0', 5), strokeDasharray: 'none' }), mover(rana(), 216, 272, 1), P('M84 262C96 206 160 198 216 198S338 206 348 262', p('none', 5, '#D8C9A8')), L('M112 236q8-10 18-14M312 228q-6-8-16-12', '#fff', 7), [[40, 220], [46, 320], [396, 226], [388, 330], [70, 196], [370, 196]].map(([x, y], i) => circ(x, y, 7 + (i % 3) * 2, { fill: '#8F5D34' }))])],
};
const fauna = {
  id: 'fauna', help: `Animales de verdad con habilidades sorprendentes, con las partes que los distinguen: ${Object.entries(FAUNA).map(([k, v]) => `\`fauna:${k}\` (${v[0][0].toLowerCase()}${v[0].slice(1)})`).join('; ')}.`,
  list: () => Object.keys(FAUNA), names: (k) => FAUNA[k]?.[0] ?? k,
  render(k) { if (!Object.hasOwn(FAUNA, k)) fallo('fauna', k, `solo hay ${Object.keys(FAUNA).join(', ')}`); const [, w, h, f] = FAUNA[k]; return lamina(w, h, f()); },
};
export const familias = [fauna];
