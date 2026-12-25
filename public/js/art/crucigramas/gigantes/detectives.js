// Mapa 8 · La agencia de detectives: la caja fuerte, con su rueda de números y las bisagras de latón.
import { P, C, E, R, g, stroke, tint, shade, starD } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-120 6V-20H-142V-268Q-142-290-120-290H-52Q-50-330 0-332Q50-330 52-290H120Q142-290 142-268V-20H120V6H76V-16H-76V6Z';

export function hito(k) {
  const c = '#2F8890', io = '#123A42', lat = '#F0B94A', il = '#8A5A14';
  const radio = Array.from({ length: 24 }, (_, i) => { const a = i * 15 * Math.PI / 180, r = i % 2 ? 58 : 54; return `M${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}L${(Math.cos(a) * 64).toFixed(1)} ${(Math.sin(a) * 64).toFixed(1)}`; }).join('');
  return [
    // sombrero encima
    R(-122, -24, 46, 30, 6, k.v(shade(c, 0.2)), stroke(io, 6)), R(76, -24, 46, 30, 6, k.v(shade(c, 0.2)), stroke(io, 6)),
    R(-142, -286, 284, 268, 24, k.v(c, 0.26, 0.24), stroke(io, 8)), P('M-126-262Q-124-276-108-276H60', null, stroke('#FFFFFF', 6, { opacity: 0.55 })),
    P('M-62-288Q-60-326-34-326Q-18-326 0-318Q18-328 34-326Q58-324 62-288Z', k.v('#A8713F', 0.24, 0.2), stroke('#4E2E14', 6)), P('M-63-300Q0-286 63-300V-288H-63Z', '#5E3A1E'), E(0, -288, 100, 13, k.v('#B9804C', 0.2, 0.2), stroke('#4E2E14', 6)), P('M-78-291Q-40-297-4-297', null, stroke('#FFE3B8', 4, { opacity: 0.7 })),
    // puerta
    R(-112, -256, 224, 208, 16, k.v(tint(c, 0.16), 0.2, 0.18), stroke(io, 6)), R(-100, -244, 200, 184, 11, null, stroke(tint(c, 0.5), 3.5, { opacity: 0.8 })),
    [-206, -98].map((y) => [R(-134, y - 22, 34, 44, 7, k.h(lat), stroke(il, 5)), C(-117, y - 9, 3.4, il), C(-117, y + 9, 3.4, il)]), [[-88, -232], [88, -232], [88, -72], [-88, -72]].map(([x, y]) => C(x, y, 5.5, k.r(lat), stroke(il, 3))),
    // rueda
    g({ transform: 'translate(-4 -162)' }, [C(0, 0, 70, k.r('#FFF9E8', 0.2, 0.08), stroke(io, 6)), C(0, 0, 70, null, stroke(lat, 3)), P(radio, null, stroke(io, 3.6)), P('M0-48V48M-41.6-24L41.6 24M-41.6 24L41.6-24', null, stroke(il, 14)), P('M0-48V48M-41.6-24L41.6 24M-41.6 24L41.6-24', null, stroke(lat, 7.4)), [[0, -48], [0, 48], [-41.6, -24], [41.6, 24], [-41.6, 24], [41.6, -24]].map(([x, y]) => C(x, y, 9, k.r(lat, 0.5), stroke(il, 4))), C(0, 0, 17, k.r(lat, 0.55), stroke(il, 5)), C(-5, -5, 4.4, '#FFFFFF', { opacity: 0.85 }), P('M-7-76H7L0-62Z', '#E2402F', stroke('#7F1D1D', 2.6))]),
    casillas(k, 0, -66, { n: 5, s: 27, borde: io }),
    // etiqueta que cuelga
    g({ transform: 'translate(98 -190) rotate(12)' }, [P('M0-20V-4', null, stroke('#F4E6CC', 3)), P('M-17 4L0-9L17 4V48H-17Z', k.v('#FFF3D6'), stroke('#8E6236', 4)), C(0, 2, 3.4, '#8E6236'), P('M-7 22Q-7 13 1 13Q9 13 8 21Q7 27 0 29V34', null, stroke('#E2402F', 5)), C(0, 41, 2.8, '#E2402F')]),
  ];
}
