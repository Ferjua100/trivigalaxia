// Clásicos · LOS DIBUJOS DE LAS PANTALLAS: la escena del portal, el abanico de cartas, los juegos que vendrán y el pedestal del final
// (contrato: docs/CLASICOS.md §2, §10.2 y §10.5).
//
//   sceneClassics()                   lo que va dentro de su tarjeta en «¿A qué jugamos hoy?» (art/crucigramas/portal.js), 640 × 460
//   fanEl(cartas, { turn })           un abanico: [{ color, sign, op }]. Lo coloca .cla-abanico (css/views/clasicos.css y, en el portal, portal.css) · FAN
//   dieEl(cara, color) · pawnEl(color) · dominoEl(arriba, abajo) · chessEl('horse' | 'rook', color, borde)
//   drawingEl() · lettersEl()         los que vendrán: una lámina con un dibujo a medias y su lápiz, y tres fichas de colores con letras que se cruzan
//   podiumEl(caras)                   el pedestal con corona para quien gana, o para quienes empatan. Sin número: los demás no quedan «segundos»
import { h } from '../../core/dom.js';
import { root, P, C, E, R, g, el, defs, starD, stroke, rng } from '../core.js';
import { kit } from '../crucigramas/kit.js';
import { guideEl } from '../guias/index.js';
import { COLOR_ART, cartaEl } from './cartas.js';

const put = (svg, ...nodes) => { for (const n of nodes.flat(5)) if (n) svg.append(n); return svg; };
const SHADOW = '#1B0A1A';

export function dieEl(face = 5, color = '#E22B33') {
  const d = defs(), k = kit(d), dots = { 1: [[0, 0]], 3: [[-1, -1], [0, 0], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]] }[face];
  return put(root('0 0 100 104'), d.el, E(50, 96, 40, 7, SHADOW, { opacity: 0.35 }), R(10, 10, 80, 80, 20, k.v('#FFFFFF', 0, 0.12), k.o('#B9A9C6', 5)), R(18, 16, 64, 14, 7, '#FFFFFF', { opacity: 0.9 }), dots.map(([x, y]) => C(50 + x * 20, 51 + y * 20, 8.5, k.r(color))));
}
export function pawnEl(color = '#1F66E5') {
  const d = defs(), k = kit(d);
  return put(root('0 0 80 120'), d.el, E(40, 112, 34, 7, SHADOW, { opacity: 0.35 }), P('M12 108Q10 92 24 84Q32 66 30 52H50Q48 66 56 84Q70 92 68 108Q40 116 12 108Z', k.v(color, 0.24, 0.2), k.o(color, 5)), C(40, 32, 23, k.r(color), k.o(color, 5)), E(32, 23, 8, 5.5, '#fff', { opacity: 0.75, transform: 'rotate(-30 32 23)' }), P('M24 92Q40 98 56 92', null, stroke('#fff', 3.5, { opacity: 0.4 })));
}
export function dominoEl(top = [[0, 0]], bottom = [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
  const d = defs(), k = kit(d), dots = (list, y) => list.map(([x, z]) => C(38 + x * 15, y + z * 15, 6.5, '#2B1B4E'));
  return put(root('0 0 76 136'), d.el, R(5, 9, 66, 124, 14, SHADOW, { opacity: 0.35 }), R(5, 4, 66, 124, 14, k.v('#FFF9EA', 0, 0.12), k.o('#C7A97B', 4.5)), P('M16 66H60', null, stroke('#C7A97B', 4)), dots(top, 36), dots(bottom, 97));
}
export function chessEl(piece = 'horse', color = '#FFF3DA', edge = '#B98E55') {
  const d = defs(), k = kit(d), fill = k.v(color, 0.1, 0.18), o = k.o(edge, 5);
  const body = piece === 'horse' ? [P('M30 98Q34 78 46 66Q34 68 27 74Q17 74 14 64Q22 42 38 28L36 12L52 22Q82 28 82 62Q82 82 74 98Z', fill, o), C(42, 40, 4.5, edge), P('M62 30Q74 46 70 72', null, stroke(edge, 4, { opacity: 0.55 }))]
    : [P('M24 16H38V26H44V16H58V26H64V16H78V44L70 52L74 98H28L32 52L24 44Z', fill, o), P('M32 52H70', null, stroke(edge, 4))];
  return put(root('0 0 100 130'), d.el, E(50, 122, 40, 7, SHADOW, { opacity: 0.35 }), body, R(18, 96, 66, 22, 9, fill, o), P('M26 103H74', null, stroke('#fff', 3.5, { opacity: 0.5 })));
}

/** «Dibuja y adivina»: una lámina con un gato, un sol y el lápiz acabando el suelo. */
export function drawingEl() {
  const d = defs(), k = kit(d), line = (path, w = 4.6) => P(path, null, stroke('#5B3FC4', w));
  return put(root('0 0 128 112'), d.el, E(50, 105, 44, 6, SHADOW, { opacity: 0.35 }), g({ transform: 'rotate(-4 50 54)' }, [
    R(6, 10, 88, 90, 12, k.v('#FFFDF4', 0, 0.08), k.o('#C9B79A', 4.5)), C(76, 27, 7.5, '#FFC93C', stroke('#F09A1A', 2.6)),
    line('M22 56L20 33L34 42Q42 39 50 42L64 33L62 56Q63 74 42 76Q21 74 22 56Z'), C(34, 56, 3.6, '#5B3FC4'), C(50, 56, 3.6, '#5B3FC4'), line('M36 65Q39 69 42 65Q45 69 48 65', 3.6)]),
    line('M17 90Q40 83 68 88'), g({ transform: 'translate(81.5 71.9) rotate(40)' }, [P('M-10-2L0 21L10-2Z', '#FFE3B8', k.o('#C98A3A', 4)), P('M-4.2 11.4L0 21L4.2 11.4Q0 9 -4.2 11.4Z', '#5B3FC4'), R(-10, -46, 20, 45, 3, k.v('#FF7A59', 0.12, 0.12), k.o('#B8412A', 4)), P('M-3.2-42V-5', null, stroke('#FFFFFF', 3.2, { opacity: 0.45 })), R(-10, -58, 20, 14, 5, '#FFB3C7', k.o('#C75A7C', 4))]));
}
/** «Letras cruzadas»: tres fichas en esquina, cada una de un color. Se leen SÍ a lo ancho y SO a lo largo. */
export function lettersEl() {
  const d = defs(), k = kit(d);
  const tile = (x, y, color, edge, letter, turn) => g({ transform: `translate(${x} ${y}) rotate(${turn})` }, [R(-24, -21, 48, 48, 12, edge), R(-24, -25, 48, 47, 12, k.v(color, 0.16, 0.12), k.o(edge, 4)), R(-17, -20, 34, 8, 4, '#FFFFFF', { opacity: 0.35 }),
    el('text', { x: 0, y: 12, 'text-anchor': 'middle', 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': 36, fill: '#FFFFFF', stroke: edge, 'stroke-width': 5, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }, letter)]);
  return put(root('0 0 112 112'), d.el, E(31, 106, 27, 5.5, SHADOW, { opacity: 0.35 }), tile(30, 80, '#22B07D', '#0E6B4A', 'O', 3), tile(83, 32, '#FF8A3D', '#B0501A', 'Í', 4), tile(30, 29, '#4C7DFF', '#2445B0', 'S', -4));
}

/** Las cinco de la portada: un número de cada color, los signos y el comodín. */
export const FAN = Object.freeze([{ color: 'red', sign: '7' }, { color: 'yellow', sign: '+2' }, { color: 'green', sign: '3' }, { color: 'blue', sign: 'turn' }, { color: null, sign: 'wild' }]);
export const fanEl = (cards = FAN, { turn = 14 } = {}) => h('span.cla-abanico', { aria: { hidden: 'true' } }, cards.map((card, i) => h('span', { style: { transform: `rotate(${((i - (cards.length - 1) / 2) * turn).toFixed(1)}deg)` } }, cartaEl(card, { title: false }))));

/* ───────── una mesa de juego por la noche: banderines, tapete, cartas, dados y fichas ───────── */
const piece = (cls, node) => h('span.cru-juego__pieza', { class: cls }, node);
export function sceneClassics() {
  const sheet = () => { const s = root('0 0 640 460', { cls: 'cru-juego__lamina' }); s.setAttribute('preserveAspectRatio', 'xMidYMid slice'); return s; };
  const d = defs(), k = kit(d), q = rng('clasicos'), flags = [[52, 50, 12], [116, 64, 6], [182, 66, -6], [250, 57, -10], [392, 34, -6], [458, 34, 6], [524, 40, 8], [592, 38, -4]], colors = Object.values(COLOR_ART);
  const back = put(sheet(), d.el, R(0, 0, 640, 460, 0, d.lin(['#4A0E3A', [0.5, '#A3274E'], [1, '#E0644F']])), k.halo(320, 150, 330, '#FFD98A', 0.75), k.halo(90, 420, 220, '#FF9A5A', 0.4),
    P(Array.from({ length: 34 }, () => starD(q.r(0, 640), q.r(0, 250), q.r(1.6, 4.6), 1)).join(''), '#FFF3D0', { opacity: 0.75 }),
    P('M-10 26Q160 96 320 44T650 30', null, stroke('#FFE3B0', 4)),
    flags.map(([x, y, a], i) => { const { base, lo } = colors[i % 4]; return g({ transform: `translate(${x} ${y}) rotate(${a})` }, [P('M-19 0H19L0 38Z', k.v(base, 0.2, 0.1), k.o(lo, 3.5))]); }));
  const dm = defs(), m = kit(dm);
  const table = put(sheet(), dm.el, E(320, 452, 372, 128, '#2A0618', { opacity: 0.4 }), E(320, 436, 366, 124, m.v('#D99A55', 0.2, 0.25), m.o('#9A5A2A', 6)), E(320, 424, 366, 120, m.v('#E8AE68', 0.2, 0.1), m.o('#9A5A2A', 5)),
    E(320, 426, 334, 102, m.v('#1F8A5B', 0.12, 0.16), m.o('#12583A', 5)), E(320, 426, 312, 90, null, { stroke: '#BFF5D8', 'stroke-width': 3, 'stroke-dasharray': '10 11', opacity: 0.45 }), m.halo(320, 380, 210, '#D8FFC8', 0.35));
  // Lumi se mece entero (una capa), como en las otras tarjetas: animado por dentro pesa en un ordenador modesto
  return [back, piece('es-lumi', guideEl({ size: null, mood: 'cheer', animated: false })), table, piece('es-abanico', fanEl()), piece('es-dado-1', dieEl(5)), piece('es-dado-2', dieEl(3, '#1F66E5')), piece('es-domino', dominoEl()), piece('es-peon', pawnEl('#1F66E5')), piece('es-caballo', chessEl())];
}

/* ───────── el pedestal del final ───────── */
/** @param {Node[]} faces  los <svg> de sus caras, sin medida */
export function podiumEl(faces) {
  const d = defs(), k = kit(d), n = Math.max(1, faces.length), step = n > 3 ? 62 : 84, size = n > 3 ? 66 : n > 1 ? 82 : 100, W = Math.max(210, step * n + 70), mid = W / 2;
  const s = put(root(`0 0 ${W} 230`, { cls: 'cla-pedestal__svg' }), d.el, E(mid, 214, W / 2 - 6, 13, SHADOW, { opacity: 0.4 }),
    P(`M26 152H${W - 26}L${W - 14} 210H14Z`, k.v('#FFC93C', 0.16, 0.24), k.o('#B97A00', 5)), R(12, 136, W - 24, 24, 9, k.v('#FFE08A', 0.2, 0.06), k.o('#B97A00', 5)), P(`M24 143H${W - 24}`, null, stroke('#FFFFFF', 4, { opacity: 0.7 })),
    P(starD(mid, 184, 19, 9, 5), '#FFF6D0', k.o('#B97A00', 3.5)), ...[-1, 1].map((x) => P(starD(mid + x * 46, 186, 9, 4.4, 5), '#FFF6D0', { opacity: 0.85 })));
  faces.forEach((face, i) => {
    const x = mid + (i - (n - 1) / 2) * step, top = 134 - size;
    s.append(C(x, top + size / 2, size / 2 + 5, '#FFD23F', k.o('#B97A00', 3)));
    for (const [key, v] of Object.entries({ x: x - size / 2, y: top, width: size, height: size })) face.setAttribute(key, v);
    s.append(face, el('path', { d: 'M-20 12L-25-10L-10 0L0-17L10 0L25-10L20 12Z', transform: `translate(${x} ${top - 8}) scale(${n > 3 ? 0.62 : n > 1 ? 0.78 : 1})`, fill: k.v('#FFD84A', 0.2, 0.2), 'stroke-linejoin': 'round', stroke: '#B97A00', 'stroke-width': 3.6 }));
  });
  return s;
}
