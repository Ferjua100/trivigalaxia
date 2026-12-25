// Mapa 7 · El teatro: el piano de cola, con la tapa abierta y las notas saliendo.
import { P, C, E, R, g, stroke, tint, shade, starD } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-140 6V-96H-152V-146L-128-154Q-130-300-28-336Q36-340 82-262Q128-256 146-200Q150-150 142-96H112V6H84V-84H-84V6Z';

export function hito(k) {
  const c = '#3F2A8C', cl = '#6A4FC9', oro = '#FFC93C', io = '#1E1250';
  const nota = (x, y, s, cc, doble) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [P(doble ? 'M-6 0V-34L26-42V-8' : 'M6 0V-36Q22-30 20-16', null, stroke('#FFFFFF', 13)), E(-13 + (doble ? 0 : 12), 2, 10, 8, '#FFFFFF', stroke('#FFFFFF', 7)), doble ? E(19, -6, 10, 8, '#FFFFFF', stroke('#FFFFFF', 7)) : null, P(doble ? 'M-6 0V-34L26-42V-8' : 'M6 0V-36Q22-30 20-16', null, stroke(cc, 6)), E(-13 + (doble ? 0 : 12), 2, 10, 8, cc), doble ? E(19, -6, 10, 8, cc) : null]);
  return [
    // tapa
    P('M-124-150Q-126-296-30-330Q28-336 74-262Q120-256 138-204L132-150Z', k.v(cl, 0.24, 0.3), stroke(io, 7)), P('M-104-154Q-106-282-28-310Q18-314 58-246Q104-240 120-200L116-154Z', k.vv('#F3C36B', '#B86B2E'), stroke(io, 4)), P('M-80-160L-18-296M-54-160L4-292M-26-160L26-274M4-160L48-252M36-160L74-236M68-160L98-222', null, stroke('#FFF0C4', 3, { opacity: 0.7 })), P('M96-150L74-226', null, stroke(io, 9)), P('M96-150L74-226', null, stroke(oro, 4)),
    P('M-108-196Q-96-288-34-318', null, stroke('#FFFFFF', 6, { opacity: 0.5 })),
    // patas
    [[-128, 1], [98, 1]].map(([x]) => [P(`M${x - 13} -92H${x + 13}L${x + 7} -10H${x - 7}Z`, k.h(c), stroke(io, 5.5)), C(x, -2, 8, oro, k.o('#B8761E', 4))]), P('M-22-92V-26M10-92V-26', null, stroke(io, 11)), P('M-22-92V-26M10-92V-26', null, stroke(oro, 5)), P('M-34-20H22', null, stroke(io, 13)), P('M-34-20H22', null, stroke(oro, 6)),
    // cuerpo y teclado
    P('M-134-150H132Q148-150 146-128L140-92H-134Z', k.v(c, 0.3, 0.25), stroke(io, 7)), P('M-120-143H122', null, stroke('#FFFFFF', 4, { opacity: 0.45 })),
    P('M-150-118H60V-92H-150Z', '#FFFDF4', stroke(io, 5.5)), P('M-134-116V-94M-117-116V-94M-100-116V-94M-83-116V-94M-66-116V-94M-49-116V-94M-32-116V-94M-15-116V-94M2-116V-94M19-116V-94M36-116V-94M49-116V-94', null, stroke('#B9B4C7', 2.4)), P('M-134-116V-105M-117-116V-105M-83-116V-105M-66-116V-105M-49-116V-105M-15-116V-105M2-116V-105M36-116V-105', null, stroke('#241A4E', 8, { 'stroke-linecap': 'butt' })),
    casillas(k, 104, -118, { n: 3, s: 23, borde: io }),
    // candelabro y partitura
    P('M-104-150L-98-194H-40L-46-150Z', '#FFFDF4', stroke(io, 4.5)), P('M-88-182H-54M-90-172H-56M-92-162H-60', null, stroke('#9A8FC8', 3)), C(-74, -176, 4, '#E2504A'), C(-66, -166, 4, '#E2504A'),
    P(starD(0, -128, 11, 5.4), oro), P(starD(-40, -132, 7, 3.4), oro), P(starD(36, -132, 7, 3.4), oro),
    // taburete
    P('M34-4L42-34M86-4L78-34', null, stroke(io, 8)), P('M26-38H94', null, stroke(io, 19)), P('M26-38H94', null, stroke('#D9365C', 12)), P('M30-41H70', null, stroke('#FF8FA8', 3.6)),
    nota(-126, -262, 0.95, '#FF6FA0', true), nota(112, -290, 0.9, '#3FC1C9', false), nota(-66, -330, 0.62, '#FFB52E', false),
  ];
}
