// Mapa 11 · La juguetería: la jirafa de peluche más alta de la tienda, con sus cubos.
import { P, C, E, R, g, stroke, tint, shade, eye } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-126 6Q-140-44-92-54Q-96-120-40-142L-32-226Q-86-222-94-252Q-96-276-54-290Q-52-306-66-318Q-62-342-44-338Q-34-330-34-308Q-16-316 2-310Q8-338 26-338Q42-328 28-306Q46-300 62-304Q72-284 40-268Q46-230 48-142Q96-120 92-54Q140-44 126 6Z';

export function hito(k) {
  const c = '#FFC65A', m = '#C9763A', ic = '#8A4A12', mancha = (x, y, a, b, r = 0) => E(x, y, a, b, m, { transform: `rotate(${r} ${x} ${y})`, opacity: 0.92 });
  return [
    // orejas y cuernecillos
    P('M22-296Q48-312 64-302Q62-276 30-274Z', k.v(c), stroke(ic, 5)), P('M-50-300L-56-326M20-306L24-326', null, stroke(ic, 13)), P('M-50-300L-56-326M20-306L24-326', null, stroke(c, 6)), C(-57, -330, 10, k.r(m), stroke(ic, 4.5)), C(25, -331, 10, k.r(m), stroke(ic, 4.5)),
    // cuerpo
    P('M-84-26Q-104-128-34-152H42Q106-128 84-26Q0 14-84-26Z', k.r(c, 0.36, 0.16), stroke(ic, 7)), E(0, -62, 46, 46, tint(c, 0.55)),
    P('M-36-128L-28-280H34L46-128Q0-110-36-128Z', k.h(c, 0.3, 0.16), stroke(ic, 7)), P('M-40-136Q4-114 50-136L48-118Q0-100-40-118Z', c),
    mancha(-14, -224, 12, 15, 12), mancha(26, -196, 14, 17, -10), mancha(-16, -168, 14, 16, -8), mancha(74, -96, 13, 19, -14), mancha(-72, -92, 13, 18, 16), mancha(66, -48, 12, 11), mancha(28, -148, 11, 9),
    P('M44-262Q56-200 58-140', null, stroke(ic, 13)), P('M44-262Q56-200 58-140', null, stroke(m, 7, { 'stroke-dasharray': '7 7', 'stroke-linecap': 'butt' })),
    // cabeza
    P('M-34-306Q30-320 40-274Q44-240 8-234Q-10-218-54-220Q-94-222-94-250Q-92-278-52-286Q-48-300-34-306Z', k.r(c, 0.4, 0.14), stroke(ic, 6.5)), P('M-92-256Q-86-276-56-274Q-32-268-34-244Q-40-224-60-221Q-90-222-92-256Z', tint(c, 0.62)), C(-76, -254, 3.4, ic), C(-56, -256, 3.4, ic), P('M-80-238Q-66-226-48-238', null, stroke(ic, 5)), eye(-32, -278, 9), eye(8, -276, 9), E(18, -256, 10, 6.4, '#FF7FA5', { opacity: 0.6 }), mancha(20, -296, 9, 7, 10),
    // pajarita
    P('M4-132C-16-156-46-150-42-130C-42-110-16-108 4-132C24-156 54-150 50-130C50-110 24-108 4-132Z', k.v('#3F8FE0'), k.o('#2A55A8', 5)), C(4, -131, 10, k.r('#6FB2F5'), k.o('#2A55A8', 4)), P('M-32-138Q-26-144-18-140', null, stroke('#FFFFFF', 4, { opacity: 0.7 })),
    // patas con sus costuras
    [[-80, 1], [80, -1]].map(([x]) => [E(x, -22, 44, 30, k.r(c, 0.32, 0.16), stroke(ic, 6.5)), E(x, -18, 24, 17, tint(c, 0.6), stroke(m, 3)), P(`M${x - 10} -20V-10M${x} -22V-9M${x + 10} -20V-10`, null, stroke(m, 3.4))]),
    P('M-78-58Q-52-34-36-40M78-58Q52-34 36-40', null, stroke(ic, 27)), P('M-78-58Q-52-34-36-40M78-58Q52-34 36-40', null, stroke(c, 16)),
    casillas(k, 0, -34, { n: 3, s: 36 }),
  ];
}
