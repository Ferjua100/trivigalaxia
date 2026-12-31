// Torres · los dibujos de elegir: un emblema por mazo, un paisaje por campo y las torres del nivel. Propios y ligeros: los del juego solo se bajan al jugar.
//
//   emblema('valientes')   paisaje('reino_aprendices')   dureza('normal')   estrellas(2)
import { root, defs, P, C, E, R, stroke, starD } from '/js/art/core.js';

const svg = (caja, cls, ...nodos) => { const s = root(caja, { cls }); s.append(...nodos.flat()); return s; };
const borde = (c) => stroke(c, 4);

const EMBLEMAS = {
  valientes: () => [P('M50 10 84 21V48Q84 76 50 92Q16 76 16 48V21Z', '#4E8DFF', borde('#1B3DBE')), P('M50 10 84 21V48Q84 76 50 92Z', '#2F66DB'), P('M50 22 73 29V48Q73 67 50 79Q27 67 27 48V29Z', null, stroke('#CFE0FF', 4)), P(starD(50, 49, 18, 8, 5), '#FFD23F', borde('#B97A00'))],
  fanfarria: () => [P('M14 40H34L82 16V80L34 58H14Z', '#FFC93C', borde('#A86400')), P('M34 40V58', null, stroke('#A86400', 4)), E(82, 48, 7, 32, '#FFE89A', borde('#A86400')), P('M24 58V74Q24 84 34 84H40Q48 84 48 74V65', null, stroke('#E08A00', 7)), P('M44 28 40 10M60 18 60 4', null, stroke('#FFF1C4', 5))],
  bosque: () => [P('M50 92V46', null, stroke('#7A4A1F', 7)), P('M50 58Q14 60 14 24Q50 22 50 58Z', '#59C36A', borde('#1F7A3E')), P('M50 48Q86 50 88 12Q50 10 50 48Z', '#2FA85C', borde('#1F7A3E')), P('M24 33Q38 40 47 55M78 21Q64 30 54 45', null, stroke('#D3F7C8', 4)), E(50, 92, 26, 5, '#7A4A1F')],
  dragones: () => [P('M52 6Q58 26 74 40Q88 54 82 72Q74 94 50 94Q24 94 18 70Q14 50 30 36Q30 50 40 52Q34 26 52 6Z', '#FF7A2E', borde('#A83208')), P('M52 44Q56 56 64 64Q70 74 62 83Q52 91 41 83Q32 74 40 62Q42 70 48 70Q45 56 52 44Z', '#FFD23F'), P(starD(84, 22, 9, 3.5, 4), '#FFF1C4'), P(starD(15, 26, 7, 3, 4), '#FFF1C4')],
};
export const emblema = (id) => svg('0 0 100 100', 'torres-dib', EMBLEMAS[id]());

const CAMPOS = {
  reino_aprendices: { cielo: ['#7CCBF5', '#DDF6FF'], lejos: '#7DC987', suelo: ['#A6DE63', '#6DB944'], rio: '#46B9EE', cosas: () => [P('M34 72V46H40V52H46V46H52V52H58V46H64V72Z', '#F1EDFF', stroke('#7C78A8', 3)), P('M49 46V30L64 35 49 40', '#4E8DFF', stroke('#1B3DBE', 2.5)), ...[[176, 70], [190, 78], [160, 80]].map(([x, y]) => [P(`M${x} ${y + 14}V${y}`, null, stroke('#7A4A1F', 4)), C(x, y - 6, 11, '#4FA84B')]).flat()] },
  bosque_encantado: { cielo: ['#2A6F7F', '#8FD6B5'], lejos: '#2F7E5B', suelo: ['#4FA05A', '#2C6E3F'], rio: '#2BB9A6', cosas: () => [...[[28, 74, 1.1], [58, 68, 0.85], [186, 72, 1.1], [160, 66, 0.8]].map(([x, y, k]) => [P(`M${x} ${y + 8}V${y - 20 * k}`, null, stroke('#4A2F1B', 6 * k)), C(x, y - 30 * k, 19 * k, '#1F6B43'), C(x - 5, y - 35 * k, 9 * k, '#3F9A5E')]).flat(), P('M104 76V66', null, stroke('#FFF3DC', 6)), P('M90 67Q104 46 118 67Z', '#E8506A', stroke('#8E1F3A', 2.5)), C(100, 60, 2.4, '#fff'), C(109, 62, 2, '#fff'), ...[[80, 34], [132, 42], [120, 24]].map(([x, y]) => C(x, y, 2.6, '#FFF59D'))] },
  volcan_dragones: { cielo: ['#4A1F47', '#F08A4B'], lejos: '#7A3A3A', suelo: ['#8B5A48', '#5B3A36'], rio: '#FF7A2E', cosas: () => [P('M62 76 96 26Q110 34 124 26L160 76Z', '#6B3432', stroke('#40191E', 3)), P('M96 26Q110 34 124 26L128 32Q122 40 118 38Q115 52 110 52Q106 52 105 40Q98 42 92 32Z', '#FFB02E'), C(108, 13, 7, '#D9B6B6', { opacity: 0.7 }), C(121, 6, 5, '#D9B6B6', { opacity: 0.6 }), P('M24 80 34 60 44 80ZM178 80 190 56 204 80Z', '#40191E')] },
};
export function paisaje(id) {
  const c = CAMPOS[id], d = defs();
  const s = svg('0 12 220 74', 'torres-dib', d.el, R(0, 0, 220, 110, 0, d.lin(c.cielo)), P('M0 62Q40 44 92 58T220 50V110H0Z', c.lejos), P('M0 76Q110 60 220 76V110H0Z', d.lin(c.suelo)), c.cosas(), P('M0 90Q60 82 110 90T220 90V102Q160 108 110 102T0 102Z', c.rio), P('M20 96h18M70 95h14M176 97h18', null, stroke('#fff', 2.5, { opacity: 0.6 })), P('M112 86H134V106H112Z', '#C98B4B', stroke('#7A4A1F', 2.5)));
  s.setAttribute('preserveAspectRatio', 'xMidYMid slice');      // llena la tarjeta, sea como sea de ancha
  return s;
}

const TORRE = 'M4 44V20H1V6H8V12H13V6H20V12H25V6H32V20H29V44Z';
/** Cuántas torres llenas de tres: 1, fácil; 3, difícil. */
export const dureza = (id) => svg('0 0 112 48', 'torres-dib', [0, 1, 2].map((i) => P(TORRE, 'currentColor', { transform: `translate(${i * 39} 0)`, opacity: i <= ['facil', 'normal', 'dificil'].indexOf(id) ? 1 : 0.22 })));
export const estrellas = (n) => svg('0 0 156 52', 'torres-dib', [0, 1, 2].map((i) => P(starD(26 + i * 52, 27, 23, 10.5, 5), i < n ? '#FFD23F' : 'rgba(255,255,255,.12)', stroke(i < n ? '#B97A00' : 'rgba(255,255,255,.35)', 3.5))));
