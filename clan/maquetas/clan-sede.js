// MAQUETA · La sede del clan: una isla que flota en el espacio y crece con cada nivel. Un solo dibujo para todos los niveles y dos encuadres.
//   sedeEl({ nivel, alto, escudo, globo, adornos, temporada })   alto: móvil (780 × 800) · si no, ancho (1500 × 640)
import { root, defs, g, P, C, E, R, stroke, tint, shade, ink, rng, starD, spark, eye, el, f } from '/js/art/core.js';
import { kit } from '/js/art/crucigramas/kit.js';
import { rocketEl } from '/js/art/scenes.js';
import { planetEl } from '/js/art/planets.js';
import { citizenEl } from '/js/art/escalera.js';
import { globoEl } from '/js/art/deberes.js';
import { cartaEl } from '/js/art/clasicos/cartas.js';
import { escudoEl } from './clan-escudos.js';

export const NIVELES = [
  [1, 'El aterrizaje', 'La cápsula y la bandera'], [2, 'Las primeras luces', 'Farolas y un camino'], [3, 'El huerto', 'Un invernadero con plantas de otros mundos'],
  [4, 'El observatorio', 'Para mirar todos los planetas del Trivial'], [5, 'La torre de las palabras', 'Hecha con letras de crucigrama'], [6, 'La casa de los juegos', 'Con cartas y piezas de ajedrez'],
  [7, 'El puerto', 'Con un cohete y sitio para el globo'], [8, 'La plaza', 'Una fuente de luz y sitio para todo el clan'], [9, 'El faro', 'Se ve desde toda la galaxia'], [10, 'La ciudad de las estrellas', 'El gran arco de luz y dos islas más'],
];
const meter = (svg, x, y, w, h, cls) => { svg.setAttribute('x', f(x)); svg.setAttribute('y', f(y)); svg.setAttribute('width', f(w)); svg.setAttribute('height', f(h)); if (cls) svg.classList.add(cls); return svg; };
const letra = (l, x, y, size, fill) => el('text', { x, y, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 600, 'font-size': size, fill }, l);

/* ───────── piezas: todas apoyadas en el 0,0 ───────── */
const PIEZAS = {
  capsula: (k) => [k.sombra(0, 2, 92, 18, 0.35), P('M-52-22L-74 0M52-22L74 0', null, k.o('#8A97B8', 14)), P('M-52-22L-74 0M52-22L74 0', null, stroke('#C9D3EA', 6)),
    P('M-66-20Q-62-92-26-122Q0-138 26-122Q62-92 66-20Q0-4-66-20Z', k.h('#F4F6FF', 0, 0.2), k.o('#8A97B8', 6)), P('M-64-34Q0-18 64-34L66-20Q0-4-66-20Z', '#FF8A4A', k.o('#D9622B', 4)), P('M-32-118Q0-104 32-118Q14-138 0-137Q-14-138-32-118Z', '#FF8A4A', k.o('#D9622B', 4)),
    k.halo(30, -74, 34, '#FFE39A', 0.6), C(30, -74, 16, k.vv('#FFF6C8', '#FFC45A'), k.o('#6B7BA5', 6)), P('M-36-16V-58A16 16 0 0 1-4-58V-12Q-20-11-36-16Z', k.vv('#5A79E8', '#2C3F9E'), k.o('#465178', 5)), C(-11, -34, 2.500, '#FFD166'), P('M-44-96Q-30-114-16-120', null, stroke('#FFFFFF', 6, { opacity: 0.9 })),
    P('M0-137V-162', null, k.o('#6B7BA5', 6)), C(0, -164, 6, '#FF5D73', k.o('#A82038', 3))],
  bandera: (k, o) => [k.sombra(0, 2, 34, 9, 0.35), P('M-22 0Q-16-16 0-18Q16-16 22 0Z', k.v('#8D9AC4'), k.o('#4B577D', 4)), P('M0-8V-262', null, k.o('#6B7BA5', 13)), P('M0-8V-262', null, stroke('#DDE5FA', 6)), C(0, -266, 9, k.r('#FFD166'), k.o('#C98A12', 3.500)),
    g({ class: 'tga-wave' }, [P('M6-252Q50-268 92-250T176-250V-150Q134-134 92-150T6-150Z', k.v(o.tela[0], 0.12, 0.22), k.o(o.tela[1], 5)), P('M6-162Q50-146 92-162T176-162V-150Q134-134 92-150T6-150Z', o.tela[2], { opacity: 0.9 }), P('M20-244Q50-256 84-246', null, stroke('#FFFFFF', 5, { opacity: 0.55 })), meter(escudoEl({ ...o.escudo, nivel: o.nivel }), 46, -254, 92, 102)])],
  farola: (k) => k.farola(0, 0, 118, { c: '#4B5A8F', op: 0.7 }),
  huerto: (k) => { const hoja = (x, y, s, c) => P(`M${x} ${y}Q${x - 14 * s} ${y - 20 * s} ${x} ${y - 38 * s}Q${x + 14 * s} ${y - 20 * s} ${x} ${y}Z`, k.v(c), k.o(c, 3)); return [k.sombra(0, 4, 132, 22, 0.35), P('M-112-14A112 104 0 0 1 112-14Z', '#0F3B4A', { opacity: 0.55 }),
    P('M-96-16Q-50-30 0-26T96-16V-6H-96Z', '#7A4A30'), [[-78, 1, '#5CD68A'], [-58, 1.350, '#3DB872'], [-30, 1.050, '#FF8FC0'], [-6, 1.650, '#5CD68A'], [22, 1.150, '#FFC45A'], [48, 1.450, '#3DB872'], [76, 1, '#A98BFF']].map(([x, s, c]) => [hoja(x - 7, -20, s * 0.8, shade(c, 0.12)), hoja(x + 7, -20, s * 0.8, c), hoja(x, -20, s, c)]), C(-30, -66, 9, '#FFE27A', k.o('#E0A21E', 3)), C(48, -76, 8, '#FF7A8F', k.o('#C2304B', 3)),
    P('M-112-14A112 104 0 0 1 112-14Z', k.d.lin([['0', '#D8FFF4', 0.5], [0.6, '#7BE7F7', 0.16], [1, '#7BE7F7', 0.3]]), k.o('#4FA9B8', 6)), P('M0-118V-14M-60-102Q-74-60-72-14M60-102Q74-60 72-14', null, stroke('#BFF3F2', 3.500, { opacity: 0.75 })), P('M-92-44Q-82-86-46-104', null, stroke('#FFFFFF', 8, { opacity: 0.85 })),
    R(-120, -18, 240, 22, 11, k.v('#E8EDFA'), k.o('#7E8DB8', 5)), P('M-104-8H104', null, stroke('#7CF5C4', 4, { 'stroke-dasharray': '3 15' }))]; },
  observatorio: (k) => [k.sombra(0, 4, 100, 20, 0.35), P('M-78 0L-70-92H70L78 0Q0 16-78 0Z', k.h('#E8E4FF', 0, 0.22), k.o('#7A6FC0', 6)), P('M-75-28Q0-14 75-28L76-14Q0 0-76-14Z', '#8F78FF'), k.halo(-34, -56, 30, '#FFE39A', 0.5), k.halo(36, -56, 30, '#FFE39A', 0.5), R(-46, -72, 24, 30, 12, k.vv('#FFF6C8', '#FFC45A'), k.o('#6B5FB8', 4)), R(24, -72, 24, 30, 12, k.vv('#FFF6C8', '#FFC45A'), k.o('#6B5FB8', 4)), P('M-14 6V-34A14 14 0 0 1 14-34V6Z', k.v('#6C4DF6'), k.o('#4326C4', 4)),
    g({ transform: 'translate(20 -146) rotate(-34)' }, [R(0, -17, 82, 34, 9, k.v('#FFD166'), k.o('#C98A12', 5)), R(76, -23, 17, 46, 6, k.v('#8F78FF'), k.o('#4326C4', 5)), P('M10-9H66', null, stroke('#FFFFFF', 5, { opacity: 0.7 }))]),
    P('M-82-92A82 84 0 0 1 82-92Q0-76-82-92Z', k.v('#8F78FF', 0.32, 0.18), k.o('#4326C4', 6)), P('M14-174Q30-140 34-84L66-87Q60-142 40-164Z', '#2A1D78', k.o('#4326C4', 4)), P('M-64-112Q-52-150-22-162', null, stroke('#FFFFFF', 8, { opacity: 0.75 })), R(-88, -98, 176, 15, 7, k.v('#FFFFFF', 0, 0.1), k.o('#7A6FC0', 4.500))],
  palabras: (k) => { const T = 44, col = ['#EE3F7F', '#3F6DFF', '#EE7A0E', '#0FA391', '#9B59E8'], filas = ['SOL', 'MAR', 'RED', 'LUZ']; return [k.sombra(0, 4, 96, 18, 0.35), R(-80, -20, 160, 24, 9, k.v('#E8EDFA'), k.o('#7E8DB8', 5)),
    filas.map((w, r) => [...w].map((c, i) => { const x = -T * 1.5 + i * T + (r % 2 ? 5 : -5), y = -20 - (r + 1) * T, q = col[(r * 2 + i) % 5]; return r === 0 && i === 1 ? [R(x, y, T, T, 5, k.vv('#FFF6C8', '#FFB84A'), k.o('#8A5B34', 5)), P(`M${x + 9} ${y + T}V${y + 22}A13 13 0 0 1 ${x + 35} ${y + 22}V${y + T}Z`, k.v('#7A4A30'), k.o('#7A4A30', 3)), C(x + 29, y + 30, 2.500, '#FFD166')] : [R(x, y, T, T, 8, k.v(q, 0.24, 0.16), k.o(q, 4.500)), P(`M${x + 9} ${y + 6.500}H${x + T - 9}`, null, stroke('#FFFFFF', 3.500, { opacity: 0.55 })), letra(c, x + T / 2, y + 33, 30, '#FFFFFF')]; })),
    g({ transform: `translate(-5 ${-20 - 4 * T})` }, [P('M-76 0L0-56L76 0Z', k.v('#FFD166'), k.o('#C98A12', 6)), P('M-44-10L0-42L44-10', null, stroke('#FFFFFF', 4, { opacity: 0.6 })), P('M0-56V-84', null, k.o('#C98A12', 7)), P('M0-84L32-75L0-64Z', '#EE3F7F', k.o('#A81650', 3.500))])]; },
  juegos: (k) => [k.sombra(0, 4, 132, 22, 0.35), g({ transform: 'translate(-96 0)' }, [P('M-28 0L-24-128H24L28 0Q0 8-28 0Z', k.h('#FFF3DA', 0, 0.2), k.o('#B98E55', 5)), P('M-36-128V-158H-22V-146H-8V-158H8V-146H22V-158H36V-128Q0-118-36-128Z', k.v('#FFF3DA'), k.o('#B98E55', 5)), R(-10, -100, 20, 30, 10, k.vv('#FFF6C8', '#FFB84A'), k.o('#B98E55', 4))]),
    R(-82, -96, 184, 98, 12, k.v('#C2305A', 0.22, 0.2), k.o('#8A1E3E', 6)), k.toldo(-88, -100, 196, 26, '#FFC23C', '#FFF8EC', 8), R(-62, -58, 40, 34, 7, k.vv('#FFF6C8', '#FFB84A'), k.o('#8A1E3E', 4)), R(52, -58, 36, 34, 7, k.vv('#FFF6C8', '#FFB84A'), k.o('#8A1E3E', 4)), k.puerta(-4, -58, 42, 60, '#6B2A1E', { arco: true }),
    g({ transform: 'rotate(-13 20 -140)' }, [meter(cartaEl({ color: 'blue', sign: '7' }), -34, -192, 64, 92)]), g({ transform: 'rotate(12 60 -140)' }, [meter(cartaEl({ color: 'red', sign: '+2' }), 26, -194, 64, 92)])],
  puerto: (k, o) => [k.sombra(0, 6, 120, 20, 0.3), P('M-104-6L-92-28H92L104-6Q0 18-104-6Z', k.v('#8D9AC4'), k.o('#4B577D', 6)), P('M-84-22H84', null, stroke('#FFD166', 6, { 'stroke-dasharray': '16 12' })), k.halo(-6, -30, 70, '#FF9F5A', 0.4), meter(rocketEl({ size: null, animated: false, flame: false }), -96, -218, 190, 200), P('M70-24V-150', null, k.o('#6B7BA5', 9)), P('M70-24V-150M70-110H34', null, stroke('#C9D3EA', 5)), C(70, -154, 7, '#7CF5C4', k.o('#128A4B', 3))],
  globo: (k, o) => [P('M0 0V-26', null, stroke('#E9D9A8', 3)), k.sombra(0, 2, 20, 5, 0.3), R(-12, -8, 24, 11, 4, k.v('#B98657'), k.o('#8A5B34', 3)), g({ class: 'tga-bob' }, [meter(globoEl({ etapa: o.globo }), -72, -222, 144, 196)])],
  plaza: (k) => [k.sombra(0, 4, 122, 24, 0.3), E(0, -6, 110, 28, k.v('#E8EDFA'), k.o('#7E8DB8', 6)), E(0, -12, 92, 20, k.vv('#7BE7F7', '#2F9BD8'), k.o('#2B6FA8', 4)), P('M-60-12q10-6 20 0M20-8q10-6 20 0M-14-4q8-5 16 0', null, stroke('#FFFFFF', 3.500, { opacity: 0.8 })), P('M-16-12L-10-54H10L16-12Z', k.h('#FFFFFF', 0, 0.16), k.o('#7E8DB8', 5)), E(0, -56, 40, 10, k.v('#FFFFFF', 0, 0.14), k.o('#7E8DB8', 5)), P('M-34-54Q-46-30-42-14M34-54Q46-30 42-14M-16-54Q-24-34-20-14M16-54Q24-34 20-14', null, stroke('#BFF3FF', 6, { opacity: 0.85 })), k.halo(0, -94, 88, '#FFE39A', 0.9), P(starD(0, -94, 36, 17), k.r('#FFD23F'), k.o('#E39A00', 5)), eye(-8, -94, 3.600), eye(8, -94, 3.600), P('M-5-84Q0-79 5-84', null, stroke('#8A5200', 3))],
  faro: (k) => [k.sombra(0, 4, 74, 16, 0.35), g({ opacity: 0.55, class: 'tga-neon' }, [P('M0-318L-420-410V-240Z', k.d.lin([[0, '#FFF3B0', 0], [1, '#FFF3B0', 0.9]], 0, 0, 1, 0)), P('M0-318L420-400V-226Z', k.d.lin([[0, '#FFF3B0', 0.9], [1, '#FFF3B0', 0]], 0, 0, 1, 0))]), P('M-50 0L-28-278H28L50 0Q0 12-50 0Z', k.h('#FFFFFF', 0, 0.2), k.o('#7E8DB8', 6)),
    P('M-46.500-44L-43-90Q0-80 43-90L46.500-44Q0-34-46.500-44ZM-39.500-134L-36-180Q0-172 36-180L39.500-134Q0-125-39.500-134ZM-32.500-224L-29-268Q0-262 29-268L32.500-224Q0-216-32.500-224Z', k.h('#22C6B4', 0.2, 0.2)), R(-9, -124, 18, 28, 9, k.vv('#FFF6C8', '#FFB84A'), k.o('#7E8DB8', 4)), R(-9, -212, 18, 26, 9, k.vv('#FFF6C8', '#FFB84A'), k.o('#7E8DB8', 4)), P('M-15 4V-28A15 15 0 0 1 15-28V4Z', k.v('#4326C4'), k.o('#4326C4', 4)),
    R(-42, -290, 84, 14, 6, k.v('#465178'), k.o('#2B3350', 4)), k.halo(0, -318, 90, '#FFF3B0', 0.95), R(-24, -340, 48, 50, 8, k.vv('#FFFDE0', '#FFD23F'), k.o('#465178', 6)), P('M-36-338Q0-388 36-338Z', k.v('#FF5D73'), k.o('#A82038', 6)), C(0, -372, 6, '#FFD166', k.o('#C98A12', 3))],
  // ── adornos: los dan las misiones ──
  robot: (k) => [k.sombra(0, 2, 34, 8, 0.35), P('M-10-14V0M10-14V0', null, k.o('#5E6E84', 11)), P('M-24-46L-42-34M24-48L42-72', null, k.o('#8FA3B8', 9)), R(-24, -58, 48, 46, 11, k.v('#FFD166'), k.o('#C98A12', 5)), R(-28, -98, 56, 42, 13, k.v('#8FD6E8'), k.o('#2F7F9C', 5)), R(-20, -90, 40, 24, 9, '#1D2E5C'), eye(-9, -78, 4.500, { color: '#7CF5C4', mood: 'happy' }), eye(9, -78, 4.500, { color: '#7CF5C4', mood: 'happy' }), P('M0-98V-110', null, k.o('#5E6E84', 5)), C(0, -112, 5, '#F0566F', k.o('#A82038', 3))],
  estatua: (k) => [k.sombra(0, 2, 40, 9, 0.35), P('M-32 0L-26-34H26L32 0Q0 8-32 0Z', k.h('#D9C6FF', 0, 0.2), k.o('#8A6FD0', 5)), P(starD(0, -68, 34, 16), k.r('#B58CFF'), k.o('#6F3FE0', 5)), spark(-12, -80, 8)],
  antena: (k) => [k.sombra(0, 2, 44, 10, 0.35), P('M-24 0L0-46L24 0M0-46V-62', null, k.o('#6B7BA5', 9)), P('M-24 0L0-46L24 0', null, stroke('#C9D3EA', 4)), g({ transform: 'translate(0 -80) rotate(-28)' }, [E(0, 0, 52, 24, k.v('#F4F6FF', 0, 0.2), k.o('#7E8DB8', 5)), E(0, -3, 38, 14, '#B9C6E8'), P('M0-4V-44', null, k.o('#7E8DB8', 5)), C(0, -46, 6, '#FF5D73', k.o('#A82038', 3))])],
  tobogan: (k) => [k.sombra(16, 2, 84, 13, 0.3), P('M-48 0V-96M-16 0V-96M-48-22H-16M-48-46H-16M-48-70H-16', null, k.o('#4B5A8F', 7)), P('M-52-96H-10Q24-90 34-48T92-6', null, k.o('#EE7A0E', 28)), P('M-52-96H-10Q24-90 34-48T92-6', null, stroke('#FFAE4D', 18)), P('M-46-100H-10Q26-94 38-54', null, stroke('#FFFFFF', 4, { opacity: 0.6 })), P('M-54-96V-122M-10-96V-122M-54-122H-10', null, k.o('#EE3F7F', 6))],
  arbol: (k) => k.arbol(0, 0, 0.62, '#3FC9A4', { tronco: '#8A5B8F', frutos: '#FFD166' }),
  cristal: (k) => [k.sombra(0, 2, 40, 9, 0.3), k.halo(0, -34, 60, '#7BE7F7', 0.5), P('M-30 0L-36-30L-22-54L-10-28L-12 2ZM8 2L4-32L20-58L36-26L28 0Z', k.v('#7BE7F7'), k.o('#2B8FB8', 4)), P('M-14 4L-18-52L0-88L18-50L14 4Z', k.v('#A9F3FF', 0.3, 0.25), k.o('#2B8FB8', 5)), P('M-6-10L-8-50L0-70', null, stroke('#FFFFFF', 4, { opacity: 0.85 }))],
  tienda: (k) => [k.sombra(0, 2, 60, 12, 0.3), P('M-54 0L0-78L54 0Q0 12-54 0Z', k.v('#FF9F5A'), k.o('#D9622B', 5)), P('M-14 5L0-60L16 5Z', '#5A2A1E'), P('M0-78V-92', null, k.o('#D9622B', 5))],
};

/* ───────── dónde va cada cosa: [x, y, escala] desde el centro de la isla. Primero en ancho, después en alto ───────── */
const SITIO = [
  // desde, pieza, ancho, alto, solo antes de…
  [1, 'capsula', [-150, 10, 1.15], [-118, 22, 1.2], 4], [4, 'capsula', [-150, 10, 1.15], [-104, 16, 0.92]], [1, 'bandera', [4, 34, 1.05], [40, 48, 1.05], 4], [4, 'bandera', [4, 34, 1.05], [20, 0, 0.86]], [1, 'tienda', [176, 34, 0.85], [130, 128, 0.85], 3], [1, 'cristal', [-230, 62, 0.6], [-186, 110, 0.6], 6],
  [2, 'farola', [-60, 88, 0.9], [-78, 156, 0.85], 8], [2, 'farola', [130, 96, 0.9], [92, 166, 0.85], 8],
  [3, 'huerto', [226, 44, 1], [212, 92, 0.9], 5], [4, 'observatorio', [-296, 6, 1.05], [-228, -30, 0.95], 5],
  [5, 'huerto', [350, 78, 1], [232, 74, 0.86]], [5, 'observatorio', [-372, 4, 1.1], [-244, -44, 0.95]], [5, 'palabras', [268, -34, 1], [248, -64, 0.86]],
  [6, 'juegos', [-300, 104, 1.02], [-204, 142, 0.92]], [7, 'puerto', [470, -8, 1.02], [192, 206, 0.78]], [7, 'globo', [384, -84, 0.9], [336, 26, 0.72]], [8, 'plaza', [20, 128, 1.05], [16, 120, 0.8]],
  [9, 'faro', [-64, -78, 0.8], [-66, -122, 0.76]],
];
const ADORNOS = { robot: [[120, 142, 0.9], [50, 226, 0.8]], estatua: [[-110, 150, 0.85], [-104, 226, 0.75]], antena: [[-468, 60, 0.9], [-316, 40, 0.62]], tobogan: [[186, 158, 0.85], [-36, 236, 0.6]], arbol: [[-196, 28, 0.9], [126, -92, 0.7]], cristal: [[492, 62, 0.7], [300, 24, 0.65]] };

export function sedeEl({ nivel = 1, alto = false, escudo, tela = ['#4B5BE0', '#2B2F9E', '#FFD166'], globo = 2, adornos = [], vecinos = null, title } = {}) {
  const W = alto ? 780 : 1500, H = alto ? 860 : 640, d = defs(), k = kit(d), s = root(`0 0 ${W} ${H}`, { title, cls: 'clan-sede__dibujo' }), q = rng('sede');
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const crece = (nivel - 1) / 9, rx = alto ? 262 + 96 * Math.min(1, crece * 1.600) : 330 + 220 * Math.min(1, crece * 1.500), ry = alto ? rx * 0.62 : rx * 0.31, cx = W / 2, cy = alto ? 430 : 396, fondo = alto ? 180 + 60 * crece : 150 + 50 * crece;
  const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) s.append(n); };
  s.append(d.el);
  // el cielo
  put([R(0, 0, W, H, 0, d.lin([[0, '#0E1040'], [0.45, '#2A2478'], [0.8, '#5B3BA8'], [1, '#8A4BC4']])), k.halo(W * 0.16, H * 0.24, 320, '#22D3EE', 0.28), k.halo(W * 0.86, H * 0.2, 340, '#FF7BD0', 0.3), k.halo(cx, cy + 60, rx * 1.250, '#7CF5E0', 0.2 + 0.2 * crece),
    P(Array.from({ length: 110 }, () => starD(q.r(0, W), q() ** 1.300 * H, q.r(1.200, 4), 0.9)).join(''), '#FFFFFF', { opacity: 0.8 }), Array.from({ length: 7 }, (_, i) => g({ class: `tga-twinkle tga-d${i % 4}` }, [spark(q.r(30, W - 30), q.r(20, H * 0.45), q.r(6, 11), i % 2 ? '#FFF3B0' : '#FFFFFF')]))]);
  if (nivel >= 10) put([['#7CF5C4', 0, 0.500], ['#7BB8FF', 26, 0.450], ['#D17BFF', 52, 0.400]].map(([c, y, op]) => P(`M-20 ${150 + y}Q${W * 0.2} ${40 + y} ${W * 0.42} ${110 + y}T${W * 0.78} ${70 + y}T${W + 20} ${120 + y}V${196 + y}Q${W * 0.8} ${120 + y} ${W * 0.6} ${180 + y}T${W * 0.24} ${120 + y}T-20 ${230 + y}Z`, d.lin([[0, c, 0], [0.5, c, op], [1, c, 0]]))));
  put([meter(planetEl({ id: 'anillo', colors: ['#7FA8FF', '#4256C9', '#CDE0FF'], style: 'rings' }, { size: null, animated: false }), alto ? 560 : 1230, alto ? 24 : 30, alto ? 190 : 200, alto ? 190 : 200), meter(planetEl({ id: 'luna', colors: ['#FFD9A8', '#D98A5A', '#FFF1D8'], style: 'craters' }, { size: null, animated: false }), alto ? 40 : 130, alto ? 74 : 60, alto ? 92 : 104, alto ? 92 : 104)]);
  // la isla
  const isla = (x, y, a, b, h, cls) => g({ class: cls }, [
    P(`M${f(x - a)} ${y}Q${f(x - a * 0.86)} ${f(y + h * 0.42)} ${f(x - a * 0.56)} ${f(y + b * 0.8 + h * 0.3)}Q${f(x - a * 0.42)} ${f(y + b + h * 0.62)} ${f(x - a * 0.2)} ${f(y + b + h * 0.5)}Q${f(x - a * 0.06)} ${f(y + b + h * 1.050)} ${f(x + a * 0.12)} ${f(y + b + h * 0.6)}Q${f(x + a * 0.3)} ${f(y + b + h * 0.76)} ${f(x + a * 0.46)} ${f(y + b * 0.9 + h * 0.36)}Q${f(x + a * 0.84)} ${f(y + h * 0.5)} ${f(x + a)} ${y}Z`, d.lin([[0, '#6F54C9'], [0.5, '#4B3A9E'], [1, '#2C2470']]), k.o('#4B3A9E', 6)),
    P(`M${f(x - a * 0.72)} ${f(y + b * 0.86)}L${f(x - a * 0.5)} ${f(y + b * 1.050 + h * 0.12)}M${f(x - a * 0.3)} ${f(y + b * 1.120)}L${f(x - a * 0.22)} ${f(y + b + h * 0.36)}M${f(x + a * 0.16)} ${f(y + b * 1.120)}L${f(x + a * 0.1)} ${f(y + b + h * 0.42)}M${f(x + a * 0.56)} ${f(y + b)}L${f(x + a * 0.42)} ${f(y + b + h * 0.2)}`, null, stroke('#9B86F0', 7, { opacity: 0.4 })),
    E(x, y + 13, a, b, '#1E8C8A', k.o('#1E8C8A', 6)), E(x, y, a, b, d.rad([[0, '#B8F5DA'], [0.5, '#6FDCC0'], [1, '#36AFA6']], 0.42, 0.25, 0.85), k.o('#2A9A94', 4)),
    [[-0.62, 0.36, 0.1], [0.66, -0.34, 0.08], [-0.2, 0.66, 0.09], [0.34, 0.6, 0.12], [-0.4, -0.6, 0.07], [0.8, 0.22, 0.05]].map(([u, v, r]) => [E(x + a * u, y + b * v, a * r, a * r * 0.34, '#2F9F98', { opacity: 0.55 }), E(x + a * u, y + b * v + 3, a * r * 0.86, a * r * 0.26, '#8CEBCF', { opacity: 0.5 })]),
  ]);
  if (nivel >= 10) {      // dos islas más, el puente y el gran arco
    const [i1, i2] = alto ? [[92, 700, 74, 30, 60], [694, 690, 74, 30, 60]] : [[150, 440, 96, 28, 66], [1356, 446, 96, 28, 66]];
    put([isla(...i1, 'tga-bob'), isla(...i2, 'tga-bob')]);
    const mini = (x, y, p, e) => g({ transform: `translate(${x} ${y}) scale(${e})` }, PIEZAS[p](k, {}));
    put([mini(i1[0], i1[1] + 4, 'arbol', 0.950), mini(i2[0], i2[1] + 6, 'cristal', 1)]);
    const ar = alto ? 316 : 322, ay = cy - ry * 0.3;
    put([k.halo(cx, ay - ar * 0.5, ar * 1.100, '#FFE39A', 0.25), P(`M${cx - ar} ${ay}A${ar} ${ar * 0.92} 0 0 1 ${cx + ar} ${ay}`, null, k.o('#5B4BE0', 34)), P(`M${cx - ar} ${ay}A${ar} ${ar * 0.92} 0 0 1 ${cx + ar} ${ay}`, null, stroke(d.lin(['#7CF5C4', '#7BB8FF', '#D17BFF', '#FF8FC0'], 0, 0, 1, 0), 21)), P(`M${cx - ar} ${ay}A${ar} ${ar * 0.92} 0 0 1 ${cx + ar} ${ay}`, null, stroke('#FFFFFF', 7, { 'stroke-dasharray': '2 26' }))]);
  }
  put(isla(cx, cy, rx, ry, fondo));
  // el camino: aparece con las luces
  if (nivel >= 2) { const dd = alto ? `M${cx - rx * 0.36} ${cy + 34}Q${cx - 40} ${cy + 110} ${cx + 20} ${cy + 92}T${cx + rx * 0.62} ${cy + 104}M${cx} ${cy + 96}Q${cx - 10} ${cy + 160} ${cx - 30} ${cy + ry * 0.94}` : `M${cx - rx * 0.62} ${cy + 26}Q${cx - 120} ${cy + 84} ${cx + 30} ${cy + 66}T${cx + rx * 0.66} ${cy + 60}M${cx + 10} ${cy + 66}Q${cx + 20} ${cy + 110} ${cx} ${cy + ry * 0.95}`; put([P(dd, null, stroke('#2A9A94', 40, { opacity: 0.5 })), P(dd, null, stroke('#FFF1CF', 31)), P(dd, null, stroke('#E3C896', 4, { 'stroke-dasharray': '4 22', opacity: 0.9 }))]); }
  // las piezas, de lejos a cerca
  const i = alto ? 3 : 2, cosas = SITIO.filter((x) => nivel >= x[0] && !(x[4] && nivel >= x[4])).map((x) => [x[1], x[i]]);
  for (const a of adornos) cosas.push([a, ADORNOS[a][alto ? 1 : 0]]);
  if (nivel >= 8) cosas.push(['farola', alto ? [-92, 150, 0.75] : [-130, 128, 0.8]], ['farola', alto ? [124, 150, 0.75] : [172, 128, 0.8]]);
  const n = vecinos ?? Math.min(9, 1 + Math.floor(nivel * 0.9)), donde = alto ? [[-20, 96], [116, 74], [-78, 196], [100, 196], [-152, 66], [-10, 182], [96, 128], [-60, 120], [150, 100]] : [[-40, 70], [118, 66], [-190, 112], [70, 104], [270, 116], [-60, 140], [-240, 60], [160, 112], [340, 100]];
  donde.slice(0, n).forEach(([x, y], j) => cosas.push([`vecino${j}`, [x, y, 1]]));
  cosas.sort((a, b) => a[1][1] - b[1][1]);
  const o = { escudo, nivel, tela, globo };
  for (const [p, [x, y, e]] of cosas) {
    if (p.startsWith('vecino')) { const j = Number(p.slice(6)); put([k.sombra(cx + x, cy + y, 19, 5, 0.35), meter(citizenEl(j, { size: null, mood: ['cheer', 'idle', 'cheer', 'idle', 'vote'][j % 5], animated: true }), cx + x - 27, cy + y - 61, 54, 63)]); continue; }
    if (p === 'globo' && globo === null) continue;
    put(g({ transform: `translate(${f(cx + x)} ${f(cy + y)}) scale(${e})` }, PIEZAS[p](k, o)));
  }
  if (false) put(alto ? k.guirnalda(cx - 250, cy - 210, cx + 60, cy - 214, { modo: 'tela', n: 10, cae: 34 }) : k.guirnalda(cx - 330, cy - 160, cx + 30, cy - 222, { modo: 'tela', n: 12, cae: 42 }));
  return s;
}
/** Un adorno suelto, para las misiones y la lista de lo conseguido. */
export function adornoEl(id) { const d = defs(), k = kit(d), s = root(id === 'tobogan' ? '-80 -132 200 144' : id === 'arbol' ? '-66 -138 132 146' : id === 'antena' ? '-72 -136 132 146' : '-62 -118 124 130', { cls: 'clan-adorno' }); s.append(d.el); const put = (n) => { if (Array.isArray(n)) n.forEach(put); else if (n) s.append(n); }; put(PIEZAS[id](k, {})); return s; }
