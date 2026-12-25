// Mapa 12 · La ciudad de los robots: el robot más grande, sentado y saludando.
import { P, C, E, R, g, stroke, tint, shade } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-134 6V-40H-96L-100-70Q-150-60-152-110Q-152-168-92-172V-186H-86V-196H-104V-250H-86Q-86-292-50-292H-14V-316Q-20-346 2-346Q24-344 14-316V-292H50Q86-292 86-250H104L112-280Q104-322 134-322Q164-318 154-280Q156-190 96-158L96-40H134V6Z';

export function hito(k) {
  const c = '#38A6B8', ic = '#0E3E50', na = '#FF9B3D', ina = '#8A3E06', gris = '#C9D6E2';
  const rueda = (x, y, r, cc) => { let D = ''; for (let i = 0; i < 8; i++) { const a = i * 45, p = (q, b) => `${(x + Math.cos(b * Math.PI / 180) * q).toFixed(1)} ${(y + Math.sin(b * Math.PI / 180) * q).toFixed(1)}`; D += `${i ? 'L' : 'M'}${p(r * 0.74, a - 14)}L${p(r, a - 9)}L${p(r, a + 9)}L${p(r * 0.74, a + 14)}`; } return [P(`${D}Z`, k.r(cc), k.o(cc, 4.5)), C(x, y, r * 0.32, tint(cc, 0.6), k.o(cc, 4))]; };
  return [
    // brazo que saluda
    P('M88-150Q134-172 130-250', null, stroke(ic, 31)), P('M88-150Q134-172 130-250', null, stroke(gris, 19)), P('M97-142L110-160M114-172L128-178M118-198L136-196M121-222L139-220', null, stroke(ic, 4, { opacity: 0.6 })), C(131, -262, 21, k.r(na), stroke(ina, 5.5)), P('M116-276L110-300M131-282V-310M146-276L152-298', null, stroke(ina, 18)), P('M116-276L110-300M131-282V-310M146-276L152-298', null, stroke(na, 9)),
    // antena
    P('M0-290V-318', null, stroke(ic, 11)), P('M0-290V-318', null, stroke(gris, 5)), k.halo(0, -330, 32, '#FF9BA0', 0.7), C(0, -330, 14, k.r('#FF5A5F'), stroke('#7F1D1D', 4.5)), C(-4, -335, 3.6, '#FFFFFF', { opacity: 0.9 }),
    // orejas y cabeza
    R(-106, -252, 24, 48, 8, k.h(na), stroke(ina, 5)), R(82, -252, 24, 48, 8, k.h(na), stroke(ina, 5)), R(-88, -292, 176, 114, 30, k.v(c, 0.34, 0.2), stroke(ic, 7)), P('M-70-268Q-66-281-50-281H20', null, stroke('#FFFFFF', 6, { opacity: 0.6 })),
    R(-68, -268, 136, 72, 22, k.vv('#0F2C40', '#1C4A60'), stroke(ic, 5)), P('M-46-228Q-32-252-18-228M18-228Q32-252 46-228', null, stroke('#8FF0DC', 9)), P('M-14-214Q0-202 14-214', null, stroke('#8FF0DC', 6)), E(-50, -212, 9, 5, '#FF7FA5', { opacity: 0.75 }), E(50, -212, 9, 5, '#FF7FA5', { opacity: 0.75 }),
    R(-26, -182, 52, 18, 5, k.h(gris), stroke(ic, 5)),
    // tronco con su panel de casillas
    P('M-86-168H86Q100-168 98-152L92-32H-92L-98-152Q-100-168-86-168Z', k.v(c, 0.28, 0.22), stroke(ic, 7)), P('M-80-157H40', null, stroke('#FFFFFF', 5, { opacity: 0.5 })), R(-80, -132, 160, 46, 11, k.vv('#0F2C40', '#1C4A60'), stroke(ic, 5)), casillas(k, 0, -109, { n: 5, s: 27, borde: ic }),
    [-54, -30, -6].map((x, i) => C(x, -60, 8, k.r(['#7CF5A4', '#FFD23F', '#FF6B8A'][i]), stroke(ic, 3.4))), rueda(50, -60, 22, na),
    // brazo que descansa
    P('M-92-148Q-138-138-128-92Q-122-66-96-62', null, stroke(ic, 31)), P('M-92-148Q-138-138-128-92Q-122-66-96-62', null, stroke(gris, 19)), P('M-108-150L-103-134M-131-128L-114-120M-138-96L-120-95', null, stroke(ic, 4, { opacity: 0.6 })), C(-92, -58, 18, k.r(na), stroke(ina, 5.5)),
    // pies
    [[-84, 0], [84, 0]].map(([x]) => [P(`M${x - 48} 4V-14Q${x - 46} -42 ${x} -42Q${x + 46} -42 ${x + 48} -14V4Z`, k.v(na, 0.34, 0.2), stroke(ina, 6)), P(`M${x - 34} -18Q${x - 28} -31 ${x - 8} -32`, null, stroke('#FFFFFF', 5, { opacity: 0.6 })), P(`M${x - 46} -5H${x + 46}`, null, stroke(ina, 3.4, { opacity: 0.6 }))]),
  ];
}
