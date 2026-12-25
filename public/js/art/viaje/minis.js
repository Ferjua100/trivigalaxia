// TriviGalaxia · Arte — «El Gran Viaje»: lo que se dibuja alrededor de los minijuegos y los dos dibujos de «Con todo» y «Solo el tablero» de
// crear sala. Lo de cada minijuego, en su archivo (cielo, motor, fila, luces, estrellas, caza); el fondo, en escenas.js; los objetos, en objetos.js.
//   extrasEl('todo' | 'tablero')      miniIconEl(id)   la chapa de cada minijuego      handEl()   el guante que enseña a jugar en la explicación
import { g, P, C, E, R, stroke, root, defs, tint, ink, starD, spark, eye } from '../core.js';
import { faceNodes, nightcap } from './escenas.js';

/** Un trocito de tablero visto de lado: camino, casillas y la Gran Estrella al fondo. */
const board = (d) => {
  const path = 'M18 112C46 86 62 128 96 112S132 70 162 92S214 104 226 66', cell = (x, y, c) => g({ transform: `translate(${x} ${y})` }, [E(0, 5, 14, 9, ink(c)), E(0, 0, 14, 9, c, stroke(ink(c), 3)), E(-3, -2.5, 6, 2.6, '#FFFFFF', { opacity: 0.6 })]);
  return [P(path, null, stroke('#0A0C34', 34)), P(path, null, stroke('#B7C4FF', 28)), P(path, null, stroke('#3B4BC8', 23)), cell(24, 108, '#4FD6C2'), cell(60, 108, '#FFA94D'), cell(97, 112, '#FF7A9A'), cell(133, 90, '#8F78FF'), cell(168, 94, '#5CCBF7'), cell(203, 92, '#9BE07A'),
    P(starD(222, 48, 27, 14.5), d.lin([[0, '#FFFBD1'], [0.5, '#FFD23F'], [1, '#F59A1A']]), stroke('#7A4B00', 4.5)), g({ transform: 'translate(222 47)' }, [faceNodes(7, { mood: 'feliz' })])];
};
const ficha = (x, y, c) => g({ transform: `translate(${x} ${y})` }, [E(0, 10, 15, 5, '#03051C', { opacity: 0.4 }), P('M-15 6Q0 -4 15 6Q12 13 0 13T-15 6Z', c, stroke(ink(c), 3)), C(0, -8, 11, tint(c, 0.55), stroke(ink(c), 3)), eye(-4, -8, 2), eye(4, -8, 2)]);
/** El dibujo de una de las dos opciones del interruptor: 'todo' | 'tablero'. Lo usa views/viaje.js. */
export function extrasEl(id, { size = null, title } = {}) {
  const d = defs(), svg = root('0 0 260 140', { size, title, cls: `vm-extras vm-extras--${id}` }), all = id === 'todo';
  svg.append(d.el, R(3, 3, 254, 134, 22, d.lin(all ? [[0, '#14165A'], [1, '#5A35B8']] : [[0, '#121A52'], [1, '#22358C']]), stroke(all ? '#C9BBFF' : '#7D93FF', 4)),
    P('M22 24h.1M70 40h.1M120 20h.1M150 48h.1M30 64h.1M104 60h.1M184 22h.1M246 108h.1', null, stroke('#FFFFFF', 4, { opacity: 0.6 })), g(null, board(d)), ficha(60, 92, '#EE3F7F'), ficha(133, 75, '#35C8F5'));
  if (all) svg.append(
    // la ballena, el tren y un objeto se cuelan en la fiesta
    g({ transform: 'translate(8 18)' }, [P('M8 26C8 6 40 0 58 14C64 19 68 22 74 20L84 8L90 24L82 36C74 46 60 50 42 48C20 48 8 42 8 26Z', d.lin([[0, '#8FC7FF'], [1, '#3F6DFF']]), stroke('#14246B', 4)), P('M14 36Q30 46 52 42', null, stroke('#D9ECFF', 5)), eye(24, 24, 3.4), P('M36 6Q34 -6 26 -8M36 6Q38 -8 48 -7', null, stroke('#BFF3FF', 4))]),
    g({ transform: 'translate(108 6) rotate(7)' }, [R(4, 8, 26, 30, 5, '#EE3F7F', stroke('#6B1230', 4)), R(28, 18, 34, 20, 7, '#3F6DFF', stroke('#14246B', 4)), R(42, 4, 10, 16, 3, '#4FD6C2', stroke('#0E5A55', 3.5)), R(10, 14, 13, 11, 3, '#BFF3FF'), C(14, 40, 8, '#FFD23F', stroke('#7A4B00', 3.5)), C(48, 40, 8, '#FFD23F', stroke('#7A4B00', 3.5)), C(56, -4, 5, '#FFFFFF', { opacity: 0.85 }), C(66, -10, 7, '#FFFFFF', { opacity: 0.6 })]),
    g({ transform: 'translate(208 92) rotate(10)' }, [R(0, 4, 32, 32, 8, '#6F63D6', stroke('#2A1F7A', 4)), R(0, 0, 32, 32, 8, '#FFFFFF', stroke('#2A1F7A', 4)), ...[[8, 8], [24, 24], [16, 16]].map(([x, y]) => C(x, y, 3.4, '#2A1F7A'))]), spark(196, 18, 9, '#FFF3B0'), spark(94, 74, 7, '#FFF3B0'), spark(248, 84, 7, '#FFF3B0'));
  else svg.append(g({ transform: 'translate(34 34)' }, [C(0, 0, 19, '#FFE9A8', stroke('#8A5A12', 4)), g({ transform: 'translate(0 -2)' }, [faceNodes(6.5, { mood: 'sueno' })]), g({ transform: 'translate(3 -15) rotate(8)' }, [nightcap(30, '#8F78FF')])]));
  return svg;
}

const ICONS = {
  cielo: () => [P(starD(50, 53, 34, 17), '#FFD23F', stroke('#7A4B00', 5)), g({ transform: 'translate(50 54)' }, [faceNodes(9, { mood: 'fiesta' })])],
  motor: () => [P('M50 10Q72 30 68 64H32Q28 30 50 10Z', '#FFFFFF', stroke('#232B63', 5)), P('M32 48L16 68L32 66M68 48L84 68L68 66', '#EE3F7F', stroke('#6B1230', 5)), P('M38 68Q36 84 50 94Q64 84 62 68Z', '#FF9A1F', stroke('#7A3A00', 4)), C(50, 40, 10, '#35C8F5', stroke('#232B63', 4.5))],
  fila: () => [0, 1, 2].map((i) => g({ transform: `translate(${3 + i * 32} ${60 - i * 24}) scale(1.24)` }, [R(0, 0, 25, 26, 6, ['#4FD6C2', '#FFD166', '#FF7A9A'][i], stroke('#1D1747', 4.5)), P(['M12.5 7V19', 'M8 9Q17 5 16 12L8 19H17', 'M8 8Q17 5 16 11Q15 13 12 13Q17 13 17 17Q15 21 8 18'][i], null, stroke('#1D1747', 3.4))])),
  luces: () => [P('M50 8V20', null, stroke('#B7C4FF', 5)), P('M32 34Q34 18 50 18T68 34Z', '#EE7A0E', stroke('#5E2A00', 5)), C(50, 54, 25, '#FFF1B0', stroke('#5E2A00', 5)), g({ transform: 'translate(50 52)' }, [faceNodes(9, { mood: 'pillo' })]), P('M10 54H16M84 54H90M20 24L25 29M80 24L75 29', null, stroke('#FFE28A', 5))],
  estrellas: () => [P(starD(48, 58, 32, 19), '#5AA2FF', stroke('#143A94', 5)), g({ transform: 'translate(48 60)' }, [faceNodes(9, { mood: 'sueno' })]), g({ transform: 'translate(50 34) rotate(10)' }, [nightcap(38, '#FF7AB6')])],
  caza: () => [P('M60 24C40 26 18 48 8 88C34 78 60 66 74 48Z', '#7BE7F7', stroke('#0B4F7A', 5)), P('M54 40Q34 54 22 74', null, stroke('#FFFFFF', 5)), C(64, 38, 22, '#FFE08A', stroke('#7A4B00', 5)), g({ transform: 'translate(65 37)' }, [faceNodes(8, { mood: 'pillo' })])],
};
export function miniIconEl(id, { size = null, title } = {}) { const svg = root('0 0 100 100', { size, title, cls: 'vm-icon' }); svg.append(g(null, (ICONS[id] ?? ICONS.cielo)())); return svg; }
/** El guante blanco que toca las cosas en la explicación. La punta del dedo está arriba, a la izquierda. */
export const handEl = () => { const s = root('0 0 80 92', { cls: 'vm-hand' }); s.append(P('M14 8Q22 0 29 9L40 36Q46 28 54 34Q62 30 67 38Q76 38 76 50V66Q74 84 54 86H40Q28 86 22 74L8 52Q6 42 16 44L24 52L11 17Q10 11 14 8Z', '#FFFFFF', stroke('#1D1747', 5)), P('M46 44V56M58 44V56', null, stroke('#C5C9EA', 4)), R(30, 80, 38, 12, 6, '#7CF5C4', stroke('#1D1747', 4.5))); return s; };
