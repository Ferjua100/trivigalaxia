// TriviGalaxia · Arte — «Todos en fila»: LO QUE TIRA DEL CONVOY. Un remolcador espacial, un velero solar o una locomotora, según el mapa, con el
// grupo asomado. Cada hueco de la fila es un vagón (lo pinta el CSS).
//   tugEl(mapa, { crew: [avatares] }) → <svg>
import { g, P, C, E, R, stroke, root, defs, starD } from '../core.js';
import { avatarUse } from '../tablero/piezas.js';
import { nest } from '../tablero/base.js';
import { faceNodes } from './escenas.js';

const FRONT = {
  estelar: (d) => [P('M150 58C196 60 222 78 228 100C222 124 196 138 150 140H34Q16 140 16 122V84Q16 66 34 64Z', d.lin([[0, '#FFFFFF'], [0.5, '#D5D9FF'], [1, '#8F98E8']]), stroke('#232B63', 6)), P('M40 64L20 30Q16 22 28 24L78 62Z', '#6C4DF6', stroke('#232B63', 5)), P('M22 122H224', null, stroke('#EE3F7F', 9, { opacity: 0.95 })), P('M46 78H140', null, stroke('#FFFFFF', 6, { opacity: 0.9 })), P(starD(236, 96, 12, 6), '#FFD23F', stroke('#7A4B00', 3)), P('M16 90L-2 84V116L16 110Z', '#8F78FF', stroke('#232B63', 5))],
  solar: (d) => [P('M96 64V4', null, stroke('#0B2350', 7)), P('M100 8Q170 10 164 58H100Z', d.lin([[0, '#FFE28A'], [1, '#FF9F43']], 0, 0, 1, 1), stroke('#7A3A00', 5)), P('M92 16Q46 24 44 58H92Z', '#FFF3C4', stroke('#7A3A00', 5)), P('M12 66H226Q222 138 160 140H62Q18 138 12 66Z', d.lin([[0, '#F4FCFF'], [0.5, '#9FD6F2'], [1, '#4C93CC']]), stroke('#0B2350', 6)), P('M22 96H216', null, stroke('#FF9F43', 9)), C(214, 76, 7, '#FFD23F', stroke('#7A4B00', 3))],
  juguete: (d) => [R(150, 26, 30, 44, 7, '#4FD6C2', stroke('#0E5A55', 5)), R(142, 16, 46, 16, 8, '#FFD23F', stroke('#7A4B00', 5)), P('M100 66H198Q228 70 228 100Q228 126 206 130H100Z', d.lin([[0, '#9FC0FF'], [0.5, '#3F6DFF'], [1, '#1B3DBE']]), stroke('#14246B', 6)), R(20, 24, 92, 108, 12, d.lin([[0, '#FF9FBE'], [1, '#EE3F7F']]), stroke('#6B1230', 6)), R(8, 12, 116, 20, 10, '#FFD23F', stroke('#7A4B00', 5)), P('M204 130L240 142H190Z', '#FFD23F', stroke('#7A4B00', 5)), P('M116 80H190', null, stroke('#FFFFFF', 6, { opacity: 0.6 }))],
};
export function tugEl(mapa, { crew = [] } = {}) {
  const d = defs(), svg = root('-10 -10 260 180', { cls: 'vm-tug' }), toy = mapa === 'juguete';
  const n = Math.min(4, crew.length), size = toy ? [0, 66, 46, 40, 38][n] : [0, 52, 48, 44, 36][n], at = toy ? [[66], [42, 90], [42, 90, 66], [42, 90, 42, 90]][n - 1] : [[92], [62, 118], [46, 92, 138], [42, 78, 114, 150]][n - 1];
  const people = crew.slice(0, 4).map((a, i) => { const x = at[i], y = toy ? (n <= 2 ? 74 : i < 2 ? 56 : 98) : 94; return g({ class: 'vm-tug__pas' }, [C(x, y, size / 2 + 4, '#FFFFFF', stroke('#1D1747', 3.5)), nest(avatarUse(a), x - size / 2, y - size / 2, size)]); });
  svg.append(d.el, g({ class: 'vm-tug__body' }, [(FRONT[mapa] ?? FRONT.estelar)(d), people, g({ transform: toy ? 'translate(176 96)' : 'translate(190 98)' }, [faceNodes(12, { mood: 'feliz' })])]),
    ...(toy ? [54, 104, 172, 210].map((x, i) => { const r = i < 2 ? 22 : 16; return g({ transform: `translate(${x} ${158 - r})` }, [g({ class: 'vm-wheel' }, [C(0, 0, r, '#FFD23F', stroke('#7A4B00', 5)), P(`M${-r + 5} 0H${r - 5}M0 ${-r + 5}V${r - 5}`, null, stroke('#7A4B00', 4)), C(0, 0, 4, '#7A4B00')])]); })
      : [70, 170].map((x) => g({ class: 'vm-tug__jet' }, [E(x, 156, 20, 7, '#FFD23F', { opacity: 0.55 }), E(x, 148, 15, 6, '#FFF3B0')]))));
  return svg;
}
