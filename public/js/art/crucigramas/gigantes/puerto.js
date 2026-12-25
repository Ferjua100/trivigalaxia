// Mapa 9 · El puerto: el submarino amarillo y turquesa, asomando entre las olas.
import { P, C, E, R, g, stroke, tint, shade, starD } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-146-24Q-168-110-108-150Q-84-164-54-166L-50-224H-26V-290H-14Q-14-326 30-326H48V-292H14V-224H50L58-166Q104-164 122-138L128-168H154V-54H128Q142-20 150 4Q0 24-150 4Z';

export function hito(k) {
  const am = '#FFC22E', ia = '#8A4E00', tq = '#1FA3A8', it = '#0B4A55', cara = (x, piel, pelo, gorro) => [C(x, -92, 30, k.r('#D8F6FF', 0.3, 0.1), stroke(ia, 5)), g({ transform: `translate(${x} -84)` }, [P('M-20 16Q-20-6 0-6Q20-6 20 16Q0 26-20 16Z', gorro), C(0, -6, 14, k.r(piel, 0.3, 0.14), k.o(piel, 3)), P('M-14-8Q-14-24 0-23Q14-24 14-8Q6-16-14-8Z', pelo), C(-5, -6, 2.4, '#2A2350'), C(5, -6, 2.4, '#2A2350'), P('M-4 0Q0 4 4 0', null, stroke('#2A2350', 2.2))]), C(x, -92, 30, null, stroke(ia, 13)), C(x, -92, 30, null, stroke('#FFE9A8', 6.5)), P(`M${x - 20} -100Q${x - 15} -112 ${x - 4} -114`, null, stroke('#FFFFFF', 4.4))];
  return [
    // hélice y timón
    P('M112-112L132-164H154V-58H132Z', k.v(tq), stroke(it, 6)), P('M140-154V-68', null, stroke('#FFFFFF', 4, { opacity: 0.4 })),
    // torre y periscopio
    P('M-20-222V-296Q-20-314 0-314H34', null, stroke(it, 21)), P('M-20-222V-296Q-20-314 0-314H34', null, stroke('#3FC1C9', 11)), R(28, -330, 22, 32, 6, k.v(tq), stroke(it, 5)), E(47, -314, 5, 11, '#FFF3B8', stroke(it, 3)), P('M-23-232V-290', null, stroke('#FFFFFF', 3.4, { opacity: 0.6 })),
    P('M22-222V-262', null, stroke(it, 7)), P('M24-262L52-250L24-238Z', k.v('#FF6B6B'), k.o('#C2372C', 4)),
    P('M-56-156L-50-226H50L58-156Z', k.v(tq, 0.26, 0.2), stroke(it, 6)), R(-58, -234, 116, 16, 7, k.v('#3FC1C9'), stroke(it, 5)), casillas(k, 1, -190, { n: 3, s: 25, borde: it }),
    // casco
    P('M-154-74Q-150-164-20-166Q92-168 134-92Q142-60 124-28Q100 10-20 10Q-146 8-154-74Z', k.v(am, 0.42, 0.18), stroke(ia, 7)), P('M-132-112Q-104-150-30-151', null, stroke('#FFFFFF', 9, { opacity: 0.75 })), P('M-154-62Q-10-34 134-58Q136-40 124-26Q100 10-20 10Q-140 8-153-50Z', k.v(tq, 0.2, 0.2), stroke(it, 4)), P('M-150-58Q-10-32 132-55', null, stroke('#FFFFFF', 5, { opacity: 0.75 })),
    cara(-92, '#F2C09A', '#6B432C', '#E2504A'), cara(-16, '#A9714B', '#2B1F2B', '#FFFFFF'), cara(60, '#F2C9A8', '#E2743C', '#3F7FE0'),
    P(starD(112, -96, 13, 6.2), '#FFFFFF', stroke(ia, 3.4)),
    // agua
    P('M-166-14Q-140-34-114-14T-62-14T-10-14T42-14T94-14T146-14L166-6V16H-166Z', k.vv('#5CC3D6', '#2A86A8'), { opacity: 0.94 }), P('M-160-12Q-140-32-114-14T-62-14T-10-14T42-14T94-14T146-14', null, stroke('#FFFFFF', 6, { opacity: 0.9 })), P('M-120 4H-76M-30 6H30M74 3H112', null, stroke('#FFFFFF', 4.6, { opacity: 0.6 })),
  ];
}
