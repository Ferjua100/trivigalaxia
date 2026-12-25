// Mapa 3 · El parque de atracciones: la gran carpa de rayas, con las bombillas encendidas.
import { P, C, R, stroke, starD, g } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-134 6V-104H-154V-132Q-60-176-10-286V-348H54V-318H10V-286Q60-176 154-132V-104H134V6Z';

export function hito(k) {
  const rosa = '#F0447E', crema = '#FFF6E6', azul = '#3FB8E8', io = '#7A1646';
  const techo = (a, b) => `M0-292Q${a * 0.4}-176 ${a}-128Q${(a + b) / 2}-122 ${b}-128Q${b * 0.4}-176 0-292Z`;
  return [
    R(-134, -120, 268, 124, 6, k.v(crema, 0, 0.12), stroke(io, 6)), [-134, -58, 20, 96].map((x, i) => R(x, -118, 38, 120, 0, k.v(rosa, 0.15, 0.2))), R(-134, -120, 268, 124, 6, null, stroke(io, 6)),
    // entrada: dos paños recogidos y la pista dentro
    P('M-54 4V-60Q-54-100 0-100Q54-100 54-60V4Z', k.vv('#2B1147', '#7A2B7E'), stroke(io, 6)), k.halo(0, -34, 58, '#FFE39A', 0.95), P('M-30 3Q0-14 30 3Z', '#FFD98A'), P(starD(0, -34, 20, 9.6), k.vv('#FFF3B8', '#FFC22E'), k.o('#D98A1F', 4)),
    P('M-54 4V-60Q-54-100 0-100Q-18-56-44-44Q-36-20-38 4ZM54 4V-60Q54-100 0-100Q18-56 44-44Q36-20 38 4Z', k.v(azul), k.o('#1F7FB0', 5)), P('M-47-43H-33M47-43H33', null, stroke('#FFD23F', 7)),
    // techo de gajos
    P('M0-292Q-60-176-150-128Q0-116 150-128Q60-176 0-292Z', k.v(crema, 0, 0.1), stroke(io, 6)), [[-150, -92], [-32, 32], [92, 150]].map(([a, b]) => P(techo(a, b), k.v(rosa, 0.25, 0.15))), P('M0-292Q-60-176-150-128Q0-116 150-128Q60-176 0-292Z', null, stroke(io, 6)), P('M-20-246Q-62-182-120-148', null, stroke('#FFFFFF', 7, { opacity: 0.65 })),
    // faldón
    Array.from({ length: 8 }, (_, i) => P(`M${-152 + i * 38}-130H${-114 + i * 38}V-112A19 16 0 0 1 ${-152 + i * 38}-112Z`, i % 2 ? crema : k.v(azul, 0.2, 0.12), stroke(io, 4))), P('M-146-126H146', null, stroke('#FFFFFF', 4, { opacity: 0.6 })),
    Array.from({ length: 9 }, (_, i) => [k.halo(-152 + i * 38, -130, 17, '#FFE27A', 0.7), C(-152 + i * 38, -130, 6, '#FFF3B8', stroke('#C98A1E', 2.4))]),
    // mástil y bandera
    P('M0-290V-348', null, stroke(io, 8)), P('M0-290V-348', null, stroke('#FFD23F', 3.4)), P('M3-347Q28-352 52-342L44-332L52-320Q28-328 3-320Z', k.v(azul), k.o('#1F7FB0', 4)), C(0, -291, 9, '#FFD23F', stroke('#9A5A00', 4)),
    casillas(k, 0, -196, { n: 3, s: 28 }),
  ];
}
