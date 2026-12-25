// Mapa 2 · El campamento: la casa del árbol, con su escala de cuerda y las luces encendidas.
import { P, C, E, R, g, stroke, tint, shade, blob } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-72 8Q-42-14-42-100H-110V-146Q-152-152-154-196Q-154-242-112-258Q-88-312-34-322Q-12-350 34-346Q62-332 74-314Q126-298 138-252Q164-218 150-178Q132-160 110-150V-100H96L98 6H62Q46-2 42-20Q48 2 74 8Z';

export function hito(k) {
  const v = '#3E9A5B', m = '#B57A48', copa = (pts, c) => P(blob(pts), k.r(c, 0.26, 0.26), k.o(c, 5.5));
  return [
    copa([[-140, -210], [-112, -272], [-34, -318], [48, -326], [120, -280], [146, -214], [112, -160], [0, -140], [-112, -158]], shade(v, 0.18)),
    // tronco y raíces
    P('M-70 6Q-34-16-36-120L-44-196H44L36-120Q36-16 72 6Q36-6 22 4Q0-8-20 4Q-38-6-70 6Z', k.h('#9A6440'), k.o('#7A4A2C', 6)), P('M-16-14Q-22-60-18-96M12-10Q18-50 14-92', null, stroke('#6B3F25', 5, { opacity: 0.55 })), P('M-26-60Q-16-52-22-40', null, stroke('#D9A06C', 5, { opacity: 0.7 })),
    // riostras y suelo
    P('M-30-56L-88-108M30-56L88-108', null, k.o('#7A4A2C', 14)), P('M-30-56L-88-108M30-56L88-108', null, stroke('#B57A48', 7)),
    // cabaña
    P('M-82-220H82V-116H-82Z', k.v(m, 0.24, 0.18), k.o('#7A4A2C', 6)), P('M-80-196H80M-80-170H80M-80-144H80', null, stroke('#7A4A2C', 3.4, { opacity: 0.5 })),
    k.halo(38, -164, 62, '#FFE39A', 0.8), k.ventana(16, -186, 46, 42, { marco: '#F7DDAE', luz: true }),
    P('M-58-116V-162A23 23 0 0 1-12-162V-116Z', k.v('#3F8FA8'), k.o('#2A6578', 5)), C(-22, -138, 4, '#FFD23F', k.o('#D98A1F', 2)), P('M-48-160A13 13 0 0 1-22-160V-150H-48Z', '#FFE9A8', k.o('#2A6578', 3)),
    P('M-104-212L-6-292H6L104-212L92-198L0-272L-92-198Z', k.v('#D9563F'), k.o('#A8372A', 6)), P('M-92-208L0-282L92-208L0-268Z', k.v('#E8745A')), P('M-70-226L-8-278', null, stroke('#FFFFFF', 5, { opacity: 0.55 })), C(0, -240, 13, '#FFE9A8', k.o('#A8372A', 5)),
    // plataforma y barandilla
    R(-106, -120, 212, 18, 6, k.v(m), k.o('#7A4A2C', 5)), P('M-98-120V-148M98-120V-148M-98-144H-64M98-144H68', null, k.o('#7A4A2C', 9)), P('M-98-120V-148M98-120V-148M-98-144H-64M98-144H68', null, stroke('#D9A06C', 4)),
    k.guirnalda(-104, -108, 104, -108, { n: 7, cae: 10, cable: '#4E2F1E' }),
    // escala
    P('M54-102L62 2M86-102L94 2', null, stroke('#5B3B24', 7)), P('M54-102L62 2M86-102L94 2', null, stroke('#E8CFA0', 3.4)), P('M56-82H88M58-60H90M60-38H92M61-16H94', null, k.o('#7A4A2C', 10)), P('M56-82H88M58-60H90M60-38H92M61-16H94', null, stroke('#D9A06C', 5)),
    // copa de delante
    copa([[-152, -196], [-138, -238], [-104, -250], [-92, -214], [-104, -172], [-134, -164]], v), copa([[100, -232], [128, -252], [152, -222], [148, -180], [116, -168], [96, -196]], v), copa([[-52, -318], [-14, -346], [34, -342], [66, -316], [30, -296], [-20, -294]], v),
    P('M-140-206A22 22 0 0 1-114-234M110-222A20 20 0 0 1 132-232M-30-322A26 26 0 0 1 8-334', null, stroke(tint(v, 0.6), 6, { opacity: 0.8 })),
    casillas(k, -52, -58, { n: 4 - 1, s: 26, vertical: false, giro: -4 }),
  ];
}
