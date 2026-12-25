// TriviGalaxia · Arte — «El Gran Viaje»: LOS OBJETOS (trucos del dado), dibujados por código. Se distinguen por la silueta a 24 px.
//   itemEl(id, { size, title, cls })   'dados': dos dados que saltan · 'empujon': una manopla con muelle · 'carta': un dado servido en bandeja
//   itemSlotEl({ size, title })        el hueco vacío          dieFaceEl(n, { size, color })   la cara de un dado, para los botones de elegir
// Las partes que se mueven al usarlos llevan clase (it-a, it-b, it-campana, it-muelle, it-puno): las anima css/views/viaje-minis.css.
import { g, P, C, E, R, stroke, root, defs, spark, starD } from '../core.js';
import { PIPS } from '../tablero/piezas.js';

const INK = '#2A1F7A';
const NAMES = { dados: 'Dos dados', empujon: 'Empujón', carta: 'Dado a la carta' };
/** Cara de dado con relieve, de 40×40, con la esquina en (0, 0). */
const die = (d, n, { gold = false } = {}) => g(null, [
  R(0, 5, 40, 40, 10, gold ? '#B86A00' : '#6F63D6', stroke(gold ? '#6B3F00' : INK, 4)), R(0, 0, 40, 40, 10, gold ? d.lin([[0, '#FFF6CF'], [0.5, '#FFD23F'], [1, '#F5A016']]) : d.lin([[0, '#FFFFFF'], [1, '#DDE1FF']]), stroke(gold ? '#6B3F00' : INK, 4)),
  ...(n ? PIPS[n].map(([x, y]) => C(x * 40, y * 40, 4.3, gold ? '#6B3F00' : INK)) : [P(starD(20, 20.5, 12, 6), '#FFFFFF', stroke('#6B3F00', 3))]),
]);
const DRAW = {
  dados: (d) => [
    P('M8 30Q12 12 30 8M92 62Q92 80 78 90', null, stroke('#FFD23F', 5, { opacity: 0.95 })),
    g({ class: 'it-a' }, [g({ transform: 'translate(8 34) rotate(-14 20 20) scale(1.12)' }, [die(d, 5)])]), g({ class: 'it-b' }, [g({ transform: 'translate(47 14) rotate(13 20 20) scale(1.12)' }, [die(d, 3)])]),
    spark(82, 9, 8, '#FFF3B0', stroke('#8A5200', 1.5)), spark(12, 90, 6.5, '#FFF3B0', stroke('#8A5200', 1.5)),
  ],
  empujon: (d) => [
    R(4, 34, 13, 44, 6, '#8F98E8', stroke('#232B63', 4)), P('M9 42V68', null, stroke('#FFFFFF', 3.5, { opacity: 0.8 })),
    g({ class: 'it-muelle' }, [P('M17 56L24 40L31 72L38 40L45 72L52 48', null, stroke('#232B63', 9)), P('M17 56L24 40L31 72L38 40L45 72L52 48', null, stroke('#C9D0FF', 4.5))]),
    g({ class: 'it-puno' }, [P('M52 34Q58 18 76 20Q97 24 96 52Q95 80 72 82Q54 82 52 72Z', d.rad([[0, '#FFB3C6'], [0.45, '#FF5B77'], [1, '#C22745']], 0.4, 0.28, 0.85), stroke('#5E0A20', 4.5)), P('M58 34Q50 16 66 13Q78 12 78 26Q78 36 68 38', '#FF7F97', stroke('#5E0A20', 4.5)), R(46, 40, 13, 34, 5, '#FFFFFF', stroke('#5E0A20', 4)), P('M82 34Q90 42 89 54', null, stroke('#FFFFFF', 5, { opacity: 0.75 })), P('M66 60H78M72 54V66', null, stroke('#FFFFFF', 5))]),
  ],
  carta: (d) => [
    E(50, 88, 46, 7, '#232B63', { opacity: 0.35 }),
    P('M4 74H96Q92 88 76 88H24Q8 88 4 74Z', d.lin([[0, '#FFFFFF'], [0.5, '#C2C8F6'], [1, '#8F98E8']]), stroke('#232B63', 4.5)),
    g({ transform: 'translate(30 33)' }, [die(d, 0, { gold: true })]),
    g({ class: 'it-campana' }, [P('M16 36C10 6 46 -8 74 10C84 17 88 26 88 34L20 52Q16 46 16 36Z', d.lin([[0, '#FFFFFF'], [0.55, '#D5D9FF'], [1, '#8F98E8']], 0, 0, 0.6, 1), stroke('#232B63', 4.5)), P('M26 32Q30 14 48 10', null, stroke('#FFFFFF', 5)), C(46, 0, 6, '#FFD23F', stroke('#6B3F00', 4))]),
  ],
};
const alive = (svg, d, kids) => { svg.append(d.el, g(null, kids)); return svg; };
/** Para la hoja de cada pasaporte y los botones. */
export function itemEl(id, { size = null, title = NAMES[id], cls = '' } = {}) {
  const d = defs();
  return alive(root('0 -8 100 104', { size, title, cls: `it it--${id} ${cls}`.trim() }), d, (DRAW[id] ?? DRAW.dados)(d));
}
export const itemSlotEl = ({ size = null, title } = {}) => alive(root('0 -8 100 104', { size, title, cls: 'it it--hueco' }), defs(), [R(12, 6, 76, 76, 20, '#05081F', { opacity: 0.45, stroke: '#B9C0F5', 'stroke-width': 5, 'stroke-dasharray': '11 10', 'stroke-linecap': 'round' }), P(starD(50, 45, 17, 8.4), null, stroke('#B9C0F5', 4.5, { opacity: 0.75 }))]);
export const dieFaceEl = (n, { size = null, gold = false, title } = {}) => { const d = defs(); return alive(root('-3 -3 46 52', { size, title, cls: 'it it--cara' }), d, [die(d, n, { gold })]); };
