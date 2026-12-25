// TriviGalaxia · «El Gran Viaje» · Los tres dibujos de lo que mueve el mapa entre turno y turno (el tren, la órbita y la ballena), en pequeño:
// para la tarjeta de turno y el cartel de encima del mapa. Los de verdad, los que se mueven, están en art/tablero/sorpresas/.
import { C, E, P, R, g, root, stroke } from '/js/art/core.js';

const INK = '#1B1F6B', pic = (kids) => { const s = root('0 0 64 64', { size: null }); s.append(...kids); return s; };

export const trainPic = () => pic([
  P('M4 54H60', null, stroke('#8A5424', 4)), P('M12 54V59M24 54V59M36 54V59M48 54V59', null, stroke('#8A5424', 4)),
  C(47, 12, 5, '#FFFFFF', stroke('#9AA4E8', 2)), C(55, 6, 3.5, '#FFFFFF', stroke('#9AA4E8', 2)),
  P('M8 16H29V28H42V19H40V14H51V19H49V28Q57 30 57 38V44H8Z', '#E0336B', stroke(INK, 3)), R(13, 21, 11, 10, 2, '#BFF0FF', stroke(INK, 2.4)), R(8, 38, 49, 6, 2, '#FFD23F', stroke(INK, 2)),
  ...[17, 32, 47].flatMap((x) => [C(x, 47, 7, '#6E48D9', stroke(INK, 2.6)), C(x, 47, 2.4, '#FFF3B0')]),
]);
export const orbitPic = () => pic([
  E(32, 34, 27, 12, null, { ...stroke('#5CB8FF', 3.4), 'stroke-dasharray': '7 5' }), C(32, 33, 11, '#FFC93C', stroke(INK, 3)), P('M25 29Q32 24 39 29', null, stroke('#FFF3B0', 3)),
  C(12, 41, 6, '#5AE3C2', stroke(INK, 2.6)), C(53, 27, 6, '#FF7AB5', stroke(INK, 2.6)),
  P('M30 46H43', null, stroke(INK, 8)), P('M30 46H43', null, stroke('#FFFFFF', 3.6)), P('M42 38L53 46L42 54Z', '#FFFFFF', stroke(INK, 2.8)),
]);
export const whalePic = () => pic([
  P('M24 16Q24 8 17 8M24 16Q24 8 31 8', null, stroke('#7BE7F7', 4)), P('M52 30Q50 20 42 18Q52 20 54 24Q57 17 62 18Q61 28 55 32Q56 52 32 53Q5 53 5 36Q6 21 23 20Q38 20 43 33Q48 38 52 30Z', '#4C8DFF', stroke(INK, 3)),
  P('M9 42Q22 52 38 48Q33 53 28 53Q14 52 9 42Z', '#DDF3FF'), g(null, [C(17, 34, 3.4, '#16133F'), C(18.2, 32.8, 1.2, '#FFFFFF')]), P('M12 41Q17 44 22 41', null, stroke('#16133F', 2.4)),
]);
