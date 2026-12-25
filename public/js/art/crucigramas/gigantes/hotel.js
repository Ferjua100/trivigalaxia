// Mapa 6 · El Gran Hotel: la tarta de cinco pisos del comedor, en su carrito dorado.
import { P, C, E, R, g, stroke, shade, tint, starD } from '../kit.js';
import { casillas } from './piezas.js';

export const silueta = 'M-104 8V-34H-134V-60H-116V-124H-92V-178H-68V-228H-44V-268Q-40-280-24-282L-32-314L0-348L32-314L24-282Q40-280 44-268V-228H68V-178H92V-124H116V-60H134V-34H104V8Z';

export function hito(k) {
  const piso = (w, y, h, c, crema, gota) => {
    let D = `M${-w - 3} ${y - h - 4}H${w + 3}`; const n = Math.round(w / 9), paso = (2 * w + 6) / n;
    for (let i = 0; i < n; i++) { const x = w + 3 - i * paso, b = gota * [0.62, 1, 0.45, 0.8][i % 4]; D += `${i ? '' : `V${y - h + 6}`}C${x} ${y - h + 8 + b} ${x - paso} ${y - h + 8 + b} ${x - paso} ${y - h + 6}`; }
    return [R(-w, y - h, 2 * w, h, 8, k.h(c, 0.22, 0.2), k.o(c, 5.5)), P(`${D}Z`, k.vv(tint(crema, 0.5), crema), k.o(crema, 4)), P(`M${-w + 10} ${y - h + 1}H${-w + 34}`, null, stroke('#FFFFFF', 5, { opacity: 0.8 }))];
  };
  const guinda = (x, y, s = 1) => [C(x, y, 9 * s, k.r('#E8323F'), k.o('#A3182A', 3.6)), C(x - 3 * s, y - 3 * s, 2.4 * s, '#FFFFFF', { opacity: 0.9 }), P(`M${x} ${y - 8 * s}Q${x + 3 * s} ${y - 18 * s} ${x + 10 * s} ${y - 20 * s}`, null, stroke('#4E8A3A', 3))];
  const vela = (x, y) => [k.halo(x, y - 28, 20, '#FFE27A', 0.9), R(x - 4, y - 18, 8, 20, 2, k.v('#7BD3F2'), k.o('#3E8FB8', 3)), P(`M${x} ${y - 38}Q${x + 7} ${y - 26} ${x} ${y - 20}Q${x - 7} ${y - 26} ${x} ${y - 38}Z`, '#FFB52E', k.o('#E2743C', 2.4))];
  return [
    // carrito
    C(-78, -6, 13, '#5E4326', k.o('#5E4326', 4)), C(78, -6, 13, '#5E4326', k.o('#5E4326', 4)), C(-78, -6, 5, '#FFD98A'), C(78, -6, 5, '#FFD98A'), P('M-104-36V-18H104V-36', null, k.o('#B8862B', 11)), P('M-104-36V-18H104V-36', null, stroke('#F2C24E', 5)),
    P('M-128-36Q-112-10-96-36Q-80-10-64-36Q-48-10-32-36Q-16-10 0-36Q16-10 32-36Q48-10 64-36Q80-10 96-36Q112-10 128-36L130-50H-130Z', k.vv('#FFFFFF', '#DDE6F2'), k.o('#A7B4CE', 4.5)), E(0, -54, 130, 13, k.vv('#FFF3B8', '#E0A62E'), k.o('#A8761E', 5)),
    piso(110, -58, 62, '#F4A6B7', '#FFF6E8', 26), casillas(k, 0, -76, { n: 7, s: 25, borde: '#8E3E58' }),
    piso(86, -122, 54, '#9BD8C8', '#FFFFFF', 22), piso(62, -178, 48, '#FFD98A', '#F78FA7', 20), piso(38, -228, 42, '#B9A4EE', '#FFF6E8', 18),
    vela(-96, -124), vela(96, -124), vela(-73, -180), vela(73, -180), guinda(-48, -236, 0.86), guinda(48, -236, 0.86),
    k.flor(-46, -148, 1.1, '#FF8FB1'), k.flor(0, -146, 1.25, '#FFB0C8'), k.flor(46, -148, 1.1, '#FF8FB1'), [-34, 0, 34].map((x) => C(x, -198, 5.5, '#FFFFFF', k.o('#E08A3C', 2.6))),
    // remate: campanilla de recepción con una estrella
    k.halo(0, -300, 56, '#FFF0B0', 0.85), P('M-28-272H28', null, k.o('#A8323F', 9)), P('M-28-272H28', null, stroke('#D9505C', 4)), P('M-26-277Q-26-304 0-304Q26-304 26-277Z', k.v('#FFD24A', 0.4, 0.25), k.o('#B8862B', 4.5)), P(starD(0, -325, 20, 9.6), k.vv('#FFF3B8', '#FFC22E'), k.o('#D98A1F', 4.5)), P('M-17-286Q-14-296-4-298', null, stroke('#FFFFFF', 4, { opacity: 0.85 })),
  ];
}
