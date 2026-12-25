// Mapa 1 · El barrio: el quiosco de música, con su bombo y los banderines.
import { P, C, E, R, g, stroke, tint, shade, starD } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-140 6L-124-50H-116V-176L-150-184Q-80-226-48-262V-280Q-46-306-8-314V-346H46V-322H8V-314Q46-306 48-280V-262Q80-226 150-184L116-176V-50H124L140 6Z';

export function hito(k) {
  const rojo = '#E2504A', crema = '#FFF3DC', poste = (x) => [R(x - 7, -182, 14, 136, 5, k.h('#3E8E8A'), k.o('#3E8E8A', 4)), R(x - 11, -60, 22, 14, 4, k.v('#3E8E8A'), k.o('#3E8E8A', 3.5)), R(x - 11, -186, 22, 12, 4, k.v('#3E8E8A'), k.o('#3E8E8A', 3.5))];
  return [
    P('M-112-176H112V-48H-112Z', k.vv('#2B4A6E', '#5D7FA0')), k.halo(0, -128, 92, '#FFE39A', 0.75),
    // bombo y trompeta
    k.sombra(0, -48, 60, 7, 0.3), C(-8, -84, 33, k.r('#FFFDF4'), k.o('#C2453F', 11)), C(-8, -84, 33, null, stroke('#F0665F', 5.5)), P(starD(-8, -83, 17, 8), '#FFC22E', k.o('#FFC22E', 3)),
    P('M32-52L46-104', null, k.o('#8E5E40', 7)), P('M32-52L46-104', null, stroke('#C98F5A', 3)), C(47, -107, 8, k.r('#FF9B6A'), k.o('#E2643F', 3)),
    P('M58-70H86Q96-70 96-80Q96-90 86-90H66', null, k.o('#D99A1E', 9)), P('M58-70H86Q96-70 96-80Q96-90 86-90H66', null, stroke('#FFD23F', 4.6)), P('M62-104V-76L36-84V-96Z', k.v('#FFD23F'), k.o('#D99A1E', 4)),
    poste(-104), poste(104),
    // barandilla
    P('M-104-74H-54M54-74H104', null, k.o('#3E8E8A', 8)), P('M-104-74H-54M54-74H104', null, stroke('#6CC0B8', 3.6)), P('M-90-72V-48M-74-72V-48M-60-74V-48M60-74V-48M74-72V-48M90-72V-48', null, stroke('#2F6F6C', 4)),
    // tejado
    P('M-150-184Q-80-226-46-264H46Q80-226 150-184Q0-160-150-184Z', k.v(rojo, 0.26, 0.2), k.o(rojo, 6)),
    P('M-150-184Q-80-226-46-264H-26Q-50-222-88-175Q-126-179-150-184ZM-8-264H12Q20-222 32-171Q0-169-28-171Q-14-222-8-264ZM46-264Q80-226 150-184Q124-178 92-175Q54-222 30-264Z', crema, { opacity: 0.92 }), P('M-150-184Q-80-226-46-264H46Q80-226 150-184Q0-160-150-184Z', null, k.o(rojo, 6)), P('M-118-196Q-76-224-46-256', null, stroke('#FFFFFF', 6, { opacity: 0.6 })),
    // cupulín
    R(-34, -286, 68, 24, 5, k.v('#FFE9BE'), k.o('#C98F5A', 4.5)), P('M-22-266V-282M-8-266V-282M8-266V-282M22-266V-282', null, stroke('#7FB7D9', 6)), P('M-46-284Q-34-312 0-318Q34-312 46-284Z', k.v(rojo), k.o(rojo, 5)), P('M0-318V-346', null, k.o('#8E5E40', 6)), P('M2-346L44-335L2-322Z', k.v('#FFC22E'), k.o('#D98A1F', 4)),
    k.guirnalda(-98, -166, 98, -166, { n: 9, cae: 17, modo: 'tela', cs: ['#FFD166', '#4ECDC4', '#FF8FB1'], cable: '#5B3B52' }),
    // plataforma
    P('M-140 4L-124-48H124L140 4Z', k.v('#E9D3AC', 0.25, 0.16), k.o('#A9825A', 6)), P('M-122-38H122', null, stroke('#FFFFFF', 5, { opacity: 0.6 })),
    casillas(k, 0, -20, { n: 7, s: 27 }),
  ];
}
