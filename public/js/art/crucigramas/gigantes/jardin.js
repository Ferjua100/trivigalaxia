// Mapa 10 · El jardín secreto: el invernadero de cristal, lleno de plantas.
import { P, C, E, R, g, stroke, tint, shade } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-144 6V-40H-134V-150Q-134-250-28-288V-306Q-30-346 0-348Q30-346 28-306V-288Q134-250 134-150V-40H144V6Z';

export function hito(k) {
  const v = '#2F8F63', iv = '#0F4A34', b = '#F4FFF6', cup = 'M-128-44V-150Q-128-276 0-284Q128-276 128-150V-44Z';
  const barras = 'M-128-150H128M-86-44V-244M86-44V-244M-44-150Q-44-250 0-284M44-150Q44-250 0-284M-44-44V-150M44-44V-150M-106-216Q0-236 106-216';
  const hojon = (x, y, s, a, c) => P('M0 0Q-34-46 0-112Q34-46 0 0Z', k.v(c, 0.2, 0.2), { transform: `translate(${x} ${y}) rotate(${a}) scale(${s})`, ...k.o(c, 4) });
  return [
    P(cup, k.vv('#E9FFF4', '#A9E8D8')), k.halo(-30, -200, 110, '#FFFBD0', 0.8),
    // plantas
    [[-96, -46, 1, -30, '#4FB86A'], [-96, -46, 1.2, 0, '#3F9E57'], [-96, -46, 1, 28, '#57C27A'], [100, -46, 0.95, -30, '#3F9E57'], [100, -46, 1.15, 4, '#57C27A'], [100, -46, 0.95, 32, '#4FB86A']].map((h) => hojon(...h)),
    P('M-62-46Q-70-120-60-176', null, k.o('#3F9E57', 10)), P('M-62-46Q-70-120-60-176', null, stroke('#6CCB74', 5)), k.flor(-60, -186, 2.3, '#FF7FB0'), P('M66-46Q74-130 62-202', null, k.o('#3F9E57', 10)), P('M66-46Q74-130 62-202', null, stroke('#6CCB74', 5)), k.flor(62, -208, 2.1, '#B58CFF'),
    k.mata(-64, -46, 0.62, '#4FB86A', { flores: ['#FFD23F', '#FF9B6A'] }), k.mata(70, -46, 0.62, '#4FB86A', { flores: ['#FF8FB1', '#FFFFFF'] }), k.flor(-108, -168, 1.3, '#FF9B4A'), k.flor(110, -160, 1.2, '#FFD23F', '#E2743C'),
    // cristal y hierro
    P(cup, '#FFFFFF', { opacity: 0.14 }), P(barras, null, stroke(iv, 9)), P(barras, null, stroke(b, 4.6)), P(cup, null, stroke(iv, 14)), P(cup, null, stroke(b, 7.5)), P('M-110-176Q-98-232-54-258M-112-60V-120', null, stroke('#FFFFFF', 9, { opacity: 0.75 })), P('M100-172Q96-196 84-212', null, stroke('#FFFFFF', 7, { opacity: 0.55 })),
    // puerta
    P('M-40-40V-104A40 40 0 0 1 40-104V-40Z', k.v(v, 0.24, 0.2), stroke(iv, 7)), P('M-29-48V-102A29 29 0 0 1-4-131V-48ZM29-48V-102A29 29 0 0 0 4-131V-48Z', k.vv('#EFFFF8', '#A9E8D8'), stroke(iv, 3.4)), P('M-29-84H-4M4-84H29', null, stroke(iv, 3.4)), C(-9, -66, 4, '#FFD23F', stroke('#9A5A00', 2)), C(9, -66, 4, '#FFD23F', stroke('#9A5A00', 2)),
    // remate
    R(-30, -300, 60, 18, 6, k.v(v), stroke(iv, 5)), k.flor(0, -322, 2.5, '#FF7FB0'),
    // zócalo de ladrillo
    R(-142, -46, 284, 50, 8, k.v('#D98A6A', 0.2, 0.18), stroke('#7A3B2A', 6)), P('M-138-21H-100M100-21H138M-120-42V-22M120-42V-22M-128-20V0M128-20V0', null, stroke('#7A3B2A', 3.4, { opacity: 0.6 })), casillas(k, 0, -20, { n: 7, s: 27 }),
  ];
}
