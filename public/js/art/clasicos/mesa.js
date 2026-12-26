// Clásicos · LOS DIBUJOS DE LA MESA que no son cartas (contrato: docs/CLASICOS.md §10.4 y §2.5).
//
//   SEAT_COLORS               el color de cada asiento: el aro de su cara y el borde de su nombre
//   turnRing()                → { el, set(parte) }     el aro que se gasta alrededor de quien juega (de 1 a 0)
//   stepArt(id, { back })     los dibujos de «Cómo se juega»: 'match' · 'draw' · 'last' · 'win' · 'calc'
import { el, g, P, C, R, root, stroke, starD } from '/js/art/core.js';
import { cartaEl, reversoEl } from './cartas.js';

export const SEAT_COLORS = Object.freeze(['#FF5D8F', '#36D58A', '#38BDF8', '#FFB020', '#B58CFF', '#FF8A4C', '#7BE7F7', '#F472D0']);

export function turnRing() {
  const s = root('0 0 40 40', { cls: 'cme__aro' }), ring = { cx: 20, cy: 20, r: 18.2, fill: 'none', 'stroke-width': 3.6 };
  const left = el('circle', { ...ring, stroke: '#FFD23F', 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': '100 100', transform: 'rotate(-90 20 20)' });
  s.append(el('circle', { ...ring, stroke: 'rgba(0,0,0,.45)' }), left);
  let shown = 100;
  return { el: s, set(part) { const n = Math.round(Math.max(0, Math.min(1, part)) * 100); if (n !== shown) left.setAttribute('stroke-dasharray', `${shown = n} 100`); } };
}

/** Una carta metida en un dibujo más grande. */
const put = (card, x, y, w, turn = 0) => {
  for (const [k, v] of Object.entries({ x, y, width: w, height: w * 1.5 })) card.setAttribute(k, v);
  return g({ transform: `rotate(${turn} ${x + w / 2} ${y + w * 0.75})` }, [R(x + 2, y + 4, w, w * 1.5, w * 0.12, '#060720', { opacity: 0.35 }), card]);
};
const c = (color, sign, op) => cartaEl({ color, sign, op }, { title: false });
const arrow = (d, tip) => [P(d, null, stroke('#FFD23F', 8)), P(tip, '#FFD23F', stroke('#FFD23F', 4))];
const pill = (x, y, w, label, fill, ink) => [R(x, y, w, 40, 20, fill, { stroke: '#FFFFFF', 'stroke-width': 3 }), el('text', { x: x + w / 2, y: y + 27.5, 'text-anchor': 'middle', 'font-size': 23, 'font-weight': 700, 'font-family': 'Fredoka, Nunito, sans-serif', fill: ink }, label)];
const SCENES = {
  match: () => [put(c('red', '5'), 196, 20, 88, 4), put(c('red', '7'), 22, 40, 66, -10), put(c('green', '5'), 74, 42, 66, 6), ...arrow('M146 62Q168 44 184 58', 'M190 66L174 62L186 50Z')],
  draw: (back) => [put(reversoEl(back), 60, 22, 84), put(reversoEl(back), 54, 16, 84), put(c('blue', '2'), 200, 34, 74, 7), ...arrow('M146 92Q164 74 180 86', 'M190 93L172 92L182 78Z')],
  last: () => [put(c('yellow', '9'), 126, 32, 76, -4), ...pill(170, 14, 128, '¡Última!', '#E22B33', '#FFFFFF'), P('M196 54L188 70L212 54Z', '#E22B33')],
  win: () => [C(160, 88, 62, '#FFD23F', { opacity: 0.2 }), P('M112 118L100 58L134 82L160 44L186 82L220 58L208 118Z', '#FFD23F', stroke('#B97A00', 5)), R(112, 118, 96, 16, 6, '#FFB020', { stroke: '#B97A00', 'stroke-width': 5 }), C(160, 100, 8, '#E22B33'), C(132, 104, 6, '#1F66E5'), C(188, 104, 6, '#1FA24D'),
    P(starD(58, 56, 13, 6, 5) + starD(264, 48, 11, 5, 5) + starD(250, 128, 9, 4, 5) + starD(74, 130, 8, 4, 5), '#FFE99C')],
  calc: () => [put(c('red', '7', { text: '7 × 8', mark: 0 }), 40, 14, 96, -4), ...pill(172, 62, 104, '= 56', '#4ADE80', '#05361B')],
};
export function stepArt(id, { back = 'galaxia' } = {}) {
  const s = root('0 0 320 170', { cls: 'cmp-paso__dibujo' });
  s.append(...SCENES[id](back));
  return s;
}
