// Clásicos · LOS DORSOS de las cartas (contrato: docs/CLASICOS.md §8 y BACKS de shared/clasicos/premios.js). Se piden solos desde cartas.js.
//
//   REVERSOS[id]() → nodos de un lienzo de 200 × 300
//
// Cada uno se dibuja una vez y se guarda como imagen: nada de letras de la web ni de clases, solo trazos y atributos. Se ven igual del derecho y
// del revés (media carta y la misma girada): un dorso que se distingue diría cuál es la carta.
import { el, g, P, C, E, R, defs, stroke, starD, rng } from '/js/art/core.js';
import { COLOR_ART, galaxia } from './cartas.js';

const M = 13, W = 174, H = 274;
const turned = (node) => g({ transform: 'rotate(180 100 150)' }, [node.cloneNode(true)]);
/** Marco blanco, fondo, media carta repetida del revés y lo del centro. */
function back(fill, half, middle, line = '#FFFFFF') {
  const d = defs(), clip = d.clip(R(M, M, W, H, 15)), one = g(null, half?.(d) ?? []);
  return [d.el, R(1, 1, 198, 298, 25, '#FFFFFF', { stroke: '#C9CEE6', 'stroke-width': 2 }), R(M, M, W, H, 15, typeof fill === 'function' ? fill(d) : fill), g({ 'clip-path': clip }, [one, turned(one)]),
    R(M + 8, M + 8, W - 16, H - 16, 10, null, { stroke: line, 'stroke-width': 2, opacity: 0.6 }), ...(middle?.(d) ?? [])];
}
const seal = (r, fill, edge) => [C(100, 150, r + 5, edge), C(100, 150, r, fill)];
const COLORS = Object.values(COLOR_ART);

export const REVERSOS = Object.freeze({
  galaxia,
  rayas: () => back('#FFF4F7', () => [P([-3, -1, 1, 3, 5, 7].map((i) => `M${i * 44 - 60} 310L${i * 44 + 130}-10H${i * 44 + 152}L${i * 44 - 38} 310Z`).join(''), '#F04E7C', { opacity: 0.5 })],
    () => [...seal(47, '#FFFFFF', '#C22456'), P('M100 114a36 36 0 0 1 31 18L100 150ZM131 168a36 36 0 0 1-31 18L100 150ZM69 168a36 36 0 0 1 0-36L100 150Z', '#F04E7C'), C(100, 150, 38, null, { stroke: '#F04E7C', 'stroke-width': 5 })], '#C22456'),
  confeti: () => back((d) => d.lin([[0, '#19B5C9'], [1, '#0B6A8E']], 0, 0, 1, 1), () => {
    const q = rng('confeti'), tone = ['#FFD23F', '#FF6F91', '#FFFFFF', '#9BF06B', '#FFA24C'];
    return Array.from({ length: 34 }, (_, i) => { const x = q.r(20, 180), y = q.r(20, 146), a = Math.round(q.r(0, 180)), c = tone[i % 5]; return i % 3 === 0 ? C(x, y, q.r(3, 5.5), c) : i % 3 === 1 ? g({ transform: `rotate(${a} ${x} ${y})` }, [R(x - 7, y - 3, 14, 6, 2, c)]) : P(`M${x - 8} ${y}q4-8 8 0t8 0`, null, stroke(c, 3.4, { transform: `rotate(${a} ${x} ${y})` })); });
  }, () => [...seal(40, '#0E7F9E', '#FFFFFF'), P(starD(100, 150, 30, 14, 5), '#FFD23F', stroke('#FFFFFF', 4)), P(starD(100, 150, 30, 14, 5), '#FFD23F', { transform: 'rotate(180 100 150)', opacity: 0.55 })]),
  cometa: () => back((d) => d.lin([[0, '#0B1B4D'], [1, '#1F4FA8']], 0, 0, 0.6, 1), (d) => {
    const q = rng('cometa'), tail = d.lin([[0, '#7FE3FF', 0], [1, '#E6FBFF', 1]], 0, 0, 1, 0);
    return [P(Array.from({ length: 22 }, () => starD(q.r(24, 176), q.r(24, 146), q.r(1.4, 4), 0.8, 4)).join(''), '#FFFFFF', { opacity: 0.8 }),
      g({ transform: 'translate(118 92) rotate(-38)' }, [P('M-104 7Q-40-15 0-15A15 15 0 0 1 0 15Q-40 15-104 7Z', tail), C(0, 0, 15, '#FFF3C4'), P(starD(0, 0, 12, 5.5, 5), '#FFB020')])];
  }, null, '#9FD6FF'),
  lince: () => back((d) => d.rad([[0, '#FFB14A'], [0.7, '#D9661E'], [1, '#8E3510']], 0.5, 0.5, 0.75), () => [P([[34, 52], [66, 40], [98, 56], [132, 38], [164, 58], [48, 92], [84, 88], [120, 92], [156, 98]].map(([x, y]) => `M${x - 6} ${y}q6-9 12 0t-3 9q-9 3-9-9Z`).join(''), '#5E1F08', { opacity: 0.55 })],
    () => [P('M28 150Q100 78 172 150Q100 222 28 150Z', '#5E1F08'), P('M38 150Q100 90 162 150Q100 210 38 150Z', '#E8FF9A'), C(100, 150, 29, '#7CC52E'), E(100, 150, 9, 25, '#1D1230'), C(109, 137, 6, '#FFFFFF')], '#FFE3B0'),
  mascaras: () => back((d) => d.lin([[0, '#3B1260'], [0.5, '#7B2A9E'], [1, '#3B1260']], 0, 0, 1, 1), () => {
    const rows = [36, 72, 108, 144], cols = [24, 62, 100, 138, 176];
    return [P(rows.flatMap((y, r) => cols.map((x) => { const at = x + (r % 2 ? 19 : 0); return `M${at} ${y - 13}L${at + 9} ${y}L${at} ${y + 13}L${at - 9} ${y}Z`; })).join(''), '#D98CFF', { opacity: 0.3 })];
  }, () => {
    const mask = () => g(null, [P('M56 104Q100 118 144 104Q150 146 100 148Q50 146 56 104Z', '#FFF4DC', stroke('#FFC93C', 5)), P('M70 120q10-9 19 1q-10 7-19-1ZM130 120q-10-9-19 1q10 7 19-1Z', '#3B1260'), P('M84 134Q100 143 116 134', null, stroke('#D8365E', 4.5))]);
    return [C(100, 150, 60, '#2A0B47', { stroke: '#FFC93C', 'stroke-width': 4 }), mask(), g({ transform: 'rotate(180 100 150)' }, [mask()])];
  }, '#FFC93C'),
  arcoiris: () => back((d) => d.lin([[0, '#BDE9FF'], [1, '#7FBEF5']], 0, 0, 0, 1), () => {
    const bands = ['#E22B33', '#FF8A2B', '#FFC41F', '#1FA24D', '#1F66E5', '#8B4CE0'];
    return [...bands.map((c, i) => C(M, M, 128 - i * 15, null, { stroke: c, 'stroke-width': 15.5 })), P('M128 122q4-17 20-12q9-15 23-4q15-1 14 15q-3 11-18 10h-28q-15 1-11-9Z', '#FFFFFF', { opacity: 0.95 })];
  }, null),
  pizarra: () => back('#1E5B47', () => {
    const chalk = (dd, x, y, k = 1, o = 0.85) => P(dd, null, stroke('#F4FFF4', 4 / k, { transform: `translate(${x} ${y}) scale(${k})`, opacity: o }));
    const plus = 'M0-9V9M-9 0H9', times = 'M-7-7L7 7M7-7L-7 7', minus = 'M-9 0H9', equals = 'M-9-4H9M-9 5H9', seven = 'M-8-13H8L-3 14', eight = 'M0-1a6 6 0 1 0-.1 0a7.500 7.500 0 1 0 .2 0Z', four = 'M4 14V-13L-9 6H10', two = 'M-7-7a7.500 7 0 1 1 13 5L-8 13H8';
    return [chalk(seven, 48, 52, 1.2), chalk(times, 76, 54), chalk(eight, 104, 54, 1.2), chalk(equals, 134, 54), chalk(plus, 160, 84, 1, 0.6), chalk(four, 52, 100, 1.1, 0.75), chalk(minus, 78, 100, 1, 0.75), chalk(two, 104, 100, 1.1, 0.75), chalk(times, 150, 122, 0.9, 0.45), chalk(plus, 36, 132, 0.8, 0.45)];
  }, () => [...seal(33, '#174A39', '#D9A25F'), P('M100 130V170M80 150H120', null, stroke('#FFE27A', 8))], '#D9A25F'),
  cuadricula: () => back('#FDFBF3', () => COLORS.flatMap(({ base }, c) => [0, 1, 2, 3].map((i) => { const x = 27 + i * 38, y = 27 + c * 31; return R(x, y, 32, 25, 6, base, { opacity: [0.9, 0.62, 0.38, 0.2][(i + c) % 4] }); })),
    () => [...seal(34, '#2B1B7A', '#FFFFFF'), P('M86 136L114 164M114 136L86 164', null, stroke('#FFD23F', 9))], '#2B1B7A'),
  dorado: () => back((d) => d.lin([[0, '#FFF3B8'], [0.35, '#FFD24A'], [0.65, '#E89A12'], [1, '#B86A00']], 0, 0, 1, 1), () => [
    el('path', { d: Array.from({ length: 12 }, (_, i) => { const a = (i * 15 + 7.5) * Math.PI / 180, b = a + 0.12; return `M100 150L${(100 - Math.cos(a) * 190).toFixed(1)} ${(150 - Math.sin(a) * 190).toFixed(1)}L${(100 - Math.cos(b) * 190).toFixed(1)} ${(150 - Math.sin(b) * 190).toFixed(1)}Z`; }).join(''), fill: '#FFFFFF', opacity: 0.32 }),
    P('M28 28Q62 32 66 66Q32 62 28 28ZM172 28Q138 32 134 66Q168 62 172 28Z', '#FFF6D0', stroke('#A85F00', 3))],
  () => [...seal(48, '#8A4B00', '#FFF6D0'), C(100, 150, 41, '#FFC93C'), P('M66 160L58 128L82 143L100 116L118 143L142 128L134 160Z', '#FFF6D0', stroke('#A85F00', 4)), P('M68 172H132', null, stroke('#A85F00', 6))], '#8A4B00'),
});
