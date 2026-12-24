// Mapa 1 · El barrio. Una mañana de sol: la plaza, las tiendas, el mercado y la cuesta del reloj. La senda es una calle de adoquines.
import { P, C, E, R, g, stroke, tint, shade, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.barrio;

/** Casa con tejado. o: { pisos, cols, tejado: 'dos' | 'plano' | 'buhardilla', luz } */
function casa(k, x, y, w, h, c, t, { cols = 2, filas = 2, tipo = 'dos', luz = [], baja = null, chimenea = true } = {}) {
  const top = y - h, out = [];
  if (chimenea && tipo !== 'plano') out.push(R(x + w * 0.7, top - 78, 28, 60, 3, k.v('#C9745A'), k.o('#C9745A', 4)), R(x + w * 0.7 - 5, top - 86, 38, 13, 4, k.v('#A95842'), k.o('#A95842', 4)));
  out.push(R(x, top, w, h, 4, k.v(c, 0.22, 0.1), k.o(c, 5)));
  out.push(R(x + w - 26, top + 6, 22, h - 10, 2, shade(c, 0.2), { opacity: 0.35 }));
  out.push(P(`M${x + 14} ${top + 34}h20M${x + 22} ${top + 44}h20M${x + w - 60} ${y - h * 0.42}h20M${x + 16} ${y - h * 0.5}h16`, null, stroke(shade(c, 0.22), 4, { opacity: 0.55 })));
  if (tipo === 'dos') {
    out.push(P(`M${x - 18} ${top + 6}L${f(x + w / 2)} ${top - 74}L${x + w + 18} ${top + 6}Z`, k.v(t, 0.2, 0.16), k.o(t, 5)));
    out.push(P(`M${f(x + w / 2)} ${top - 62}L${x + 8} ${top - 2}`, null, stroke(tint(t, 0.6), 5, { opacity: 0.6 })));
    out.push(C(x + w / 2, top - 26, 14, '#8FD3F0', stroke('#FFF6E6', 5)));
  } else if (tipo === 'buhardilla') {
    out.push(P(`M${x - 14} ${top + 6}L${x + 14} ${top - 62}H${x + w - 14}L${x + w + 14} ${top + 6}Z`, k.v(t, 0.2, 0.16), k.o(t, 5)));
    for (let i = 0; i < 3; i++) out.push(P(`M${x + 2 + i * 5} ${top - 12 - i * 17}H${x + w - 2 - i * 5}`, null, stroke(shade(t, 0.24), 3, { opacity: 0.5 })));
    out.push(P(`M${x + w / 2 - 26} ${top - 4}V${top - 38}Q${x + w / 2} ${top - 66} ${x + w / 2 + 26} ${top - 38}V${top - 4}Z`, k.v('#FFF6E6'), k.o(t, 4)), R(x + w / 2 - 14, top - 36, 28, 30, 5, '#8FD3F0', k.o('#8FD3F0', 3)));
  } else out.push(R(x - 8, top - 14, w + 16, 20, 5, k.v(t), k.o(t, 5)), P(`M${x} ${top - 6}H${x + w * 0.6}`, null, stroke('#FFFFFF', 3, { opacity: 0.5 })));
  const vh = 50, vw = Math.min(40, w / cols * 0.5), hueco = h - (baja ? 128 : 0);
  for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
    const vx = x + w * (i + 0.5) / cols - vw / 2, vy = top + 26 + j * (hueco - 20) / filas;
    out.push(k.ventana(vx, vy, vw, vh, { luz: luz.includes(j * cols + i), arco: tipo === 'buhardilla' }));
    if ((i + j) % 2 === 0) out.push(R(vx - 6, vy + vh + 4, vw + 12, 12, 4, k.v('#B96B4A'), k.o('#B96B4A', 3)), [0, 1, 2].map((n) => C(vx + 4 + n * (vw - 8) / 2, vy + vh + 1, 7, ['#FF7FA5', '#FFD166', '#FF9B6A'][(n + i + j) % 3], stroke('#4C8B4F', 2))));
  }
  return out;
}
/** Escaparate de tienda con toldo y rótulo con dibujo. */
function tienda(k, x, y, w, c, toldoC, icono, genero) {
  return [
    R(x + 8, y - 116, w - 16, 116, 4, k.v(shade(c, 0.3)), k.o(c, 4)),
    R(x + 20, y - 86, w * 0.52, 66, 6, k.vv('#FFF4C9', '#FFCF7D'), k.o(c, 4)), genero,
    k.puerta(x + w * 0.68, y - 92, w * 0.22, 92, shade(c, 0.1), { cristal: true }),
    P(`M${x + 30} ${y - 40}L${x + 52} ${y - 78}`, null, stroke('#FFFFFF', 6, { opacity: 0.55 })),
    k.toldo(x - 6, y - 126, w + 12, 32, toldoC, '#FFF8EC', 7),
    R(x + w / 2 - 34, y - 168, 68, 38, 12, k.v('#FFF6E6'), k.o('#C98A4A', 4)), g({ transform: `translate(${x + w / 2} ${y - 149})` }, icono),
  ];
}
const PAN = (k) => [P('M-22 6Q-24-12 0-12Q24-12 22 6Q0 13-22 6Z', k.v('#E9A44C'), k.o('#E9A44C', 3)), P('M-10-8L-5 4M1-10L6 4M11-8L15 3', null, stroke('#FFE1A8', 3))];
const PERA = (k) => [C(0, 2, 11, k.r('#FF6B5A'), k.o('#FF6B5A', 3)), P('M0-9Q2-16 9-16', null, stroke('#4C8B4F', 4))];
const RAMO = (k) => [k.flor(-9, 1, 0.9, '#FF8FB1'), k.flor(10, -1, 0.9, '#B79CFF')];
const CARTA = (k) => [R(-18, -12, 36, 24, 4, '#FFFFFF', k.o('#FF6B5A', 3)), P('M-17-10L0 3L17-10', null, k.o('#FF6B5A', 3))];

/** Puesto de mercado con toldo y cajas de género. */
function puesto(k, x, y, c, cajas) {
  return [
    k.sombra(x + 90, y + 2, 112, 16), P(`M${x + 8} ${y}V${y - 150}M${x + 172} ${y}V${y - 150}`, null, k.o('#B47A4C', 13)), P(`M${x + 8} ${y}V${y - 150}M${x + 172} ${y}V${y - 150}`, null, stroke('#C98E5E', 7)),
    R(x - 4, y - 66, 188, 64, 6, k.v('#D79A63'), k.o('#B47A4C', 5)), P(`M${x + 2} ${y - 34}H${x + 178}`, null, stroke('#A86C40', 4, { opacity: 0.6 })),
    ...cajas.map((cc, i) => [R(x + 4 + i * 60, y - 92, 54, 30, 4, k.v('#EBB67E'), k.o('#B47A4C', 4)), [0, 1, 2, 3, 4].map((n) => C(x + 14 + i * 60 + (n % 3) * 17 + (n > 2 ? 8 : 0), y - 94 - (n > 2 ? 12 : 0), 10, k.r(cc), k.o(cc, 2.5)))]),
    k.toldo(x - 16, y - 192, 212, 46, c, '#FFF8EC', 8),
  ];
}

export function pinta(k) {
  const { d } = k;
  // cielo de mañana y sol
  k.pinta(R(0, 0, 2400, 760, 0, d.lin(['#4FB4EE', [0.45, '#9ADAF6'], [0.8, '#FFE9C4'], [1, '#FFD9A6']])));
  k.pinta(k.halo(1470, 210, 420, '#FFF3B8', 0.85), C(1470, 210, 62, k.vv('#FFFBE0', '#FFD95C')));
  k.pinta(k.nube(1010, 170, 1.15, '#FFFFFF', 0.95), k.nube(2050, 130, 0.9, '#FFFFFF', 0.9), k.nube(1720, 330, 0.55, '#FFFFFF', 0.75), k.nube(620, 360, 0.6, '#FFFFFF', 0.7));
  k.figura([-150, 210, 280, 120], [k.nube(-10, 280, 0.8, '#FFFFFF', 0.9)], 'cru-cruza', { dur: 90, dl: 20 });
  // cometa
  k.figura([1240, 250, 130, 190], [P('M1300 262L1346 312L1300 384L1258 312Z', k.v('#FF6B8A'), k.o('#FF6B8A', 4)), P('M1300 262V384M1258 312H1346', null, stroke('#FFFFFF', 3, { opacity: 0.7 })), P('M1300 384Q1280 404 1302 418T1296 440', null, stroke('#FFFFFF', 4)), P('M1290 398l-14-8 2 16ZM1302 418l15-6-4 16Z', '#FFD166')], 'cru-mece', { origen: '50% 0%', dur: 5 });
  // la ciudad, lejos
  const lejos = '#A9C9E6', med = '#8DB4D8';
  k.pinta(P('M0 640V500H70V450H130V520H210L250 470L290 520H350V430H420V540H520V480H600V560H700V500L745 455L790 500V560H880V470H950V540H1060V440H1120V400H1150V440H1210V560H1330V490H1420V540H1500V460H1580V560H1690V500H1770V430H1830V540H1950V480L2000 430L2050 480V560H2150V470H2230V520H2330V450H2400V760H0Z', lejos, { opacity: 0.8 }));
  k.pinta(P('M0 720V600H60V560H150V620H260V570H330V640H470V590H560V630H680V580H760V640H900V600H1000V560H1090V640H1240V590H1330V630H1480V570H1560V640H1700V590H1800V620H1900V560H2010V640H2160V580H2260V620H2400V760H0Z', med, { opacity: 0.75 }));
  k.pinta(g({ fill: '#FFF3C9', opacity: 0.75 }, [[90, 590], [120, 590], [285, 600], [345, 470], [372, 470], [500, 620], [720, 610], [905, 510], [1080, 470], [1100, 500], [1290, 620], [1520, 500], [1545, 530], [1790, 470], [1935, 600], [1965, 600], [2180, 510], [2290, 610]].map(([x, y]) => R(x, y, 13, 18, 2))));

  // suelo: acera clara, manzanas de césped y la cuesta del reloj a la derecha
  k.pinta(P('M0 742Q600 716 1200 734T1780 690Q2050 610 2400 640V1240H0Z', d.lin(['#F6DDB4', [0.35, '#EFCB98'], [1, '#D8A877']])));
  k.pinta(P('M1760 706Q2050 612 2400 640V840Q2100 760 1840 800Z', k.vv('#B8DE8A', '#8CC873'), { opacity: 0.95 }));
  const cesped = (x, y, rx, ry, n) => { const dd = k.spot(x, y, rx, ry, n, 0.1); return [P(dd, null, stroke('#B98458', 16, { transform: 'translate(0 8)', opacity: 0.7 })), P(dd, k.vv('#A6DB82', '#67B863'), stroke('#FFF1D6', 11)), P(dd, null, stroke('#5B9E56', 2.5, { opacity: 0.6 })), k.hierba(x - rx * 0.6, y + ry * 0.5, 0.7, '#5CAA58'), k.hierba(x + rx * 0.55, y - ry * 0.3, 0.6, '#5CAA58')]; };
  // acera de baldosas y sombras largas de las casas
  k.pinta(R(0, 742, 2400, 40, 0, k.vv('#C98E5E', '#E9C08C', 0.5, 0)));
  const bald = []; for (let y = 800, j = 0; y < 1240; y += 46 + j * 3, j++) for (let x = (j % 2) * 60; x < 2400; x += 120) if ((x * 7 + y * 3) % 5 < 2) bald.push([x, y, 0, 84, 22]);
  k.pinta(P(k.tiles(bald, 6), '#C08F62', { opacity: 0.16 }));
  k.pinta(cesped(210, 880, 160, 88, 1), cesped(555, 1085, 130, 82, 2), cesped(925, 935, 82, 58, 3), cesped(1235, 1085, 118, 88, 4), cesped(1590, 960, 92, 52, 5), cesped(1950, 1065, 128, 96, 6), cesped(2270, 1120, 90, 60, 7));

  // edificios de la fila de atrás
  k.pinta(casa(k, 20, 760, 150, 220, '#FFB38A', '#D9644F', { cols: 2, filas: 2 }), k.puerta(74, 672, 42, 88, '#3F8F8B', { arco: true }));
  k.pinta(casa(k, 186, 752, 130, 280, '#8FD0C8', '#3F8F8B', { tipo: 'buhardilla', filas: 3, luz: [2] }), k.puerta(232, 670, 38, 82, '#C9574B'));
  k.pinta(casa(k, 332, 748, 168, 200, '#FFD98A', '#E08A3C', { filas: 1, cols: 3, baja: 1 }), k.puerta(392, 660, 46, 88, '#7A5BC7', { arco: true }), k.ventana(346, 660, 36, 44), k.ventana(450, 660, 36, 44));
  // tiendas
  k.pinta(casa(k, 600, 748, 190, 300, '#F4908A', '#B94E55', { filas: 2, cols: 3, baja: 1, tipo: 'buhardilla' }), tienda(k, 600, 748, 190, '#C9574B', '#FFB03A', PAN(k), [0, 1, 2].map((i) => E(640 + i * 30, 716 - (i % 2) * 14, 15, 9, k.v('#E9A44C'), k.o('#E9A44C', 2.5)))));
  k.pinta(casa(k, 806, 744, 176, 250, '#FFE3AE', '#5C8FD6', { filas: 1, cols: 3, baja: 1 }), tienda(k, 806, 744, 176, '#5C8FD6', '#46B98A', PERA(k), ['#FF6B5A', '#FFB52E', '#8CCB5E'].map((c, i) => C(842 + i * 28, 712, 11, k.r(c), k.o(c, 2.5)))));
  k.pinta(casa(k, 998, 742, 184, 320, '#B9A3EA', '#6E55B8', { filas: 2, cols: 3, baja: 1, tipo: 'plano', luz: [1] }), tienda(k, 998, 742, 184, '#6E55B8', '#FF7FA5', RAMO(k), [0, 1, 2].map((i) => k.flor(1036 + i * 28, 704, 0.9, ['#FF8FB1', '#FFD166', '#FF9B6A'][i]))));
  // correos y casa de vecinos
  k.pinta(casa(k, 1246, 744, 176, 230, '#FFC46B', '#C9574B', { filas: 1, cols: 3, baja: 1 }), tienda(k, 1246, 744, 176, '#C9574B', '#FFD166', CARTA(k), [R(1290, 690, 44, 30, 4, '#D9A56B', k.o('#B47A4C', 3)), R(1306, 672, 30, 22, 4, '#EBC08E', k.o('#B47A4C', 3))]));
  k.pinta(casa(k, 1440, 738, 150, 290, '#9AD4F0', '#3E6FB0', { filas: 3, cols: 2, tipo: 'buhardilla', luz: [3] }), k.puerta(1494, 652, 42, 86, '#E08A3C', { arco: true }));
  k.pinta(casa(k, 1606, 730, 140, 190, '#FFB38A', '#8C5BB0', { filas: 1, cols: 2, baja: 1 }), k.puerta(1656, 644, 42, 86, '#3F8F8B'));
  // ayuntamiento con su torre del reloj, en lo alto de la cuesta
  k.pinta(k.sombra(2130, 690, 260, 20, 0.2), casa(k, 1980, 690, 300, 170, '#FFF1D6', '#D9644F', { filas: 1, cols: 5, tipo: 'plano', baja: 1 }));
  k.pinta([0, 1, 2, 3].map((i) => k.ventana(2002 + (i > 1 ? 146 : 0) + (i % 2) * 58, 606, 34, 60, { arco: true })));
  k.pinta(R(2086, 330, 88, 360, 4, k.v('#FFE3AE', 0.3, 0.12), k.o('#D9A56B', 5)), R(2150, 340, 18, 344, 2, '#D9A56B', { opacity: 0.35 }), P('M2070 336L2130 220L2190 336Z', k.v('#D9644F'), k.o('#D9644F', 5)), P('M2130 236L2092 324', null, stroke('#FFFFFF', 6, { opacity: 0.4 })), R(2074, 330, 112, 18, 5, k.v('#FFF6E6'), k.o('#D9A56B', 4)));
  k.pinta(C(2130, 412, 34, '#FFFFFF', k.o('#5C8FD6', 7)), C(2130, 412, 27, null, stroke('#C9DDF4', 3)), P('M2130 412V392M2130 412L2146 420', null, stroke('#3A2F63', 6)), C(2130, 412, 4, '#D9644F'), k.ventana(2114, 476, 32, 54, { arco: true }), k.puerta(2104, 592, 52, 98, '#7A4F9E', { arco: true }));
  k.pinta(P('M2130 222V170', null, k.o('#7C6A94', 6)));
  k.figura([2128, 166, 74, 44], [P('M2130 170H2190L2176 186L2190 202H2130Z', k.v('#FF6B8A'), k.o('#FF6B8A', 4)), C(2150, 186, 7, '#FFFFFF')], 'cru-ondea', { origen: '0 50%' });
  k.pinta(P('M2070 700H2190L2206 722H2054ZM2054 722H2206L2224 746H2036Z', k.v('#F0D4AC'), k.o('#C98E5E', 4)));
  k.pinta(k.pino(1890, 716, 0.62, '#4FA36A'), k.pino(2330, 700, 0.8, '#4FA36A'), k.mata(1950, 706, 0.6, '#6DBB66'), k.mata(2290, 706, 0.55, '#6DBB66'));

  // tendedero entre dos casas (con un calcetín suelto)
  k.pinta(P('M500 520Q556 552 604 520', null, stroke('#6B5A86', 3)));
  k.figura([506, 526, 92, 66], [P('M514 532h26l6 10-9 6v26h-20v-26l-9-6Z', k.v('#FF8FB1'), k.o('#FF8FB1', 3)), P('M556 540h18v24l12 8-4 8h-20l-6-8Z', k.v('#7FD6B8'), k.o('#7FD6B8', 3))], 'cru-ondea', { origen: '50% 0' });

  // la calle de adoquines
  k.pinta(k.senda([[-60, 940], ...puntos, [2460, 880]], [['#A9764E', 98, { transform: 'translate(0 9)', opacity: 0.5 }], ['#B98A62', 92], ['#F6EAD8', 82], ['#DCC5AC', 68]]));
  const adoq = [[], [], []];
  k.along([[-60, 940], ...puntos, [2460, 880]], 21).forEach((p) => [-23, -1, 21].forEach((v, i) => adoq[(p.n * 2 + i * (p.n % 3)) % 3].push([...k.side(p, v + (p.n % 2) * 3), p.a, 16, 17])));
  k.pinta(adoq.map((list, i) => P(k.tiles(list, 5), ['#CDB196', '#E9D7C0', '#C3A586'][i])));

  // la plaza: fuente, bancos y árboles
  k.pinta(k.arbol(120, 880, 0.82, '#63BD62'), k.arbol(330, 868, 0.68, '#7CCB66', { frutos: '#FFB03A' }));
  k.pinta(k.sombra(222, 936, 112, 22), E(222, 922, 104, 32, k.v('#B7A6C9'), k.o('#8D7BA8', 5)), E(222, 914, 104, 32, k.v('#E3D9EE'), k.o('#8D7BA8', 5)), E(222, 914, 88, 24, k.vv('#7FDCF2', '#3FAEDB'), k.o('#4E9CC4', 3)),
    P('M210 914L214 850H230L234 914Z', k.h('#D6CAE4'), k.o('#8D7BA8', 4)), E(222, 850, 44, 12, k.v('#E3D9EE'), k.o('#8D7BA8', 4)), P('M150 912Q170 904 190 912M250 920Q272 912 292 918', null, stroke('#FFFFFF', 4, { opacity: 0.8 })));
  k.figura([160, 780, 124, 132], [P('M222 846Q222 800 222 796M222 800Q190 790 176 900M222 800Q254 790 268 900M222 806Q204 806 198 896M222 806Q240 806 246 896', null, stroke('#DDF7FF', 7, { opacity: 0.85 }))], 'cru-chorro', { origen: '50% 100%' });
  k.pinta(k.farola(392, 870, 190), k.pajaro(288, 868, 0.55, '#7E8FB8'), k.pajaro(150, 958, 0.6, '#9AA7C9'), k.vecino(56, 1130, 1.05, { ropa: '#FF8A5C', pelo: '#E9E4F0', piel: '#F3C7A3', extra: P('M-32-10V2', null, stroke('#8A5A3C', 5)) }));
  // parquecito con columpio y niña del globo
  k.pinta(k.mata(470, 1150, 0.8, '#6DBB66', { flores: ['#FF8FB1', '#FFD166'] }), k.arbol(645, 1120, 0.8, '#5DB673'), k.vecino(540, 1128, 0.95, { ropa: '#FFD166', piel: '#A9714B', pelo: '#3A2A2A', melena: true, brazo: 'sube' }));
  k.figura([540, 930, 90, 150], [P('M576 1062Q584 1030 580 1002', null, stroke('#6B5A86', 3)), P('M580 940Q548 940 548 970Q552 996 580 1004Q608 996 612 970Q612 940 580 940Z', k.r('#FF5D7A'), k.o('#FF5D7A', 4)), P('M560 966Q562 954 572 950', null, stroke('#FFFFFF', 5, { opacity: 0.8 }))], 'cru-mece', { origen: '40% 100%' });
  // calle de las tiendas
  k.pinta(k.farola(640, 800, 170), k.arbol(960, 930, 0.72, '#63BD62'), k.gato(900, 930, 0.6, '#8C7BA8'), k.vecino(870, 800, 0.86, { ropa: '#7CCB66', pelo: '#C9743C', piel: '#F2C09A', extra: [R(-46, -12, 22, 22, 5, k.v('#FFB03A'), k.o('#C98A4A', 3)), P('M-40-12Q-35-24-30-12', null, k.o('#C98A4A', 3))] }));
  const bici = 'M-46-22L-16-66H26L46-22M-16-66L6-22H-46M6-22L26-66L20-84H38M-20-66L-26-80H-8';
  k.pinta(k.sombra(1010, 1174, 66, 12), g({ transform: 'translate(1000 1170)' }, [C(-46, -22, 24, null, stroke('#2F3350', 9)), C(46, -22, 24, null, stroke('#2F3350', 9)), C(-46, -22, 24, null, stroke('#8E97BE', 2.5)), C(46, -22, 24, null, stroke('#8E97BE', 2.5)), P(bici, null, stroke('#8E2A33', 12)), P(bici, null, stroke('#FF6B5A', 6.5)), R(24, -108, 38, 26, 5, k.v('#EBB67E'), k.o('#B47A4C', 4)), k.flor(34, -114, 0.75), k.flor(52, -112, 0.75, '#B79CFF')]));
  // el mercado
  k.pinta(puesto(k, 1140, 1130, '#FF7A6B', ['#FF6B5A', '#8CCB5E', '#FFB52E']));
  k.pinta(k.vecino(1366, 1190, 1, { ropa: '#FFFFFF', piel: '#F2C09A', pelo: '#8A5A3C', mood: 'happy', brazo: 'sube', extra: P('M-15-42H15V-10H-15Z', '#46B98A', k.o('#46B98A', 3)) }));
  k.pinta(puesto(k, 1510, 966, '#4FA9E0', ['#B79CFF', '#FFD166', '#FF9B6A']), k.farola(1480, 830, 170), k.gato(1720, 1180, 0.72, '#F2A65A'), k.pajaro(1330, 830, 0.55, '#7E8FB8', { sx: -1 }));
  // el buzón y la cuesta
  k.pinta(k.sombra(1660, 1186, 30, 7), R(1638, 1112, 44, 72, 14, k.h('#FF5D5D'), k.o('#D93F4C', 5)), R(1646, 1132, 28, 7, 3, '#7A1F33'), R(1648, 1148, 24, 16, 3, '#FFF6E6'));
  k.pinta(k.arbol(1900, 1080, 0.78, '#7CCB66', { frutos: '#FF6B5A' }), k.arbol(2010, 1130, 0.9, '#4FAE6E'), k.mata(1880, 1160, 0.7, '#6DBB66', { flores: '#FFFFFF' }), k.farola(1990, 850, 160), k.vecino(2220, 850, 0.86, { ropa: '#6E8BFF', piel: '#8A5A3C', pelo: '#2B1F2B', gorro: [P('M-28-82Q-26-108 0-108Q26-108 28-82Z', k.v('#3E5BC9'), k.o('#3E5BC9', 4)), R(-30, -86, 66, 9, 4, '#2B3F94')], brazo: 'sube' }));
  k.pinta(k.arbol(2370, 840, 0.72, '#63BD62'));
  // tejados en primer plano, para dar fondo
  k.pinta(P('M-20 1240V1206L60 1160L150 1206V1240Z', k.v('#8E3F55'), k.o('#8E3F55', 6)), P('M2140 1240V1196L2250 1128L2400 1210V1240Z', k.v('#8E3F55'), k.o('#8E3F55', 6)), P('M2250 1140L2160 1196', null, stroke('#FFB38A', 6, { opacity: 0.5 })), R(2300, 1110, 34, 74, 4, k.v('#C9745A'), k.o('#C9745A', 5)), k.gato(2230, 1156, 0.72, '#5A4B78', { sx: -1 }));
  k.figura([2290, 1010, 70, 100], [C(2318, 1090, 12, '#FFFFFF', { opacity: 0.7 }), C(2328, 1062, 16, '#FFFFFF', { opacity: 0.5 }), C(2320, 1030, 12, '#FFFFFF', { opacity: 0.3 })], 'cru-humo');
  k.pinta(k.mata(-10, 1236, 1.3, '#3E8F5E'), k.mata(820, 1246, 1.1, '#4FA36A', { flores: ['#FFD166', '#FF8FB1'] }), k.mata(1490, 1250, 1.2, '#4FA36A', { flores: '#FFFFFF' }));
  k.pinta(k.guirnalda(790, 470, 1000, 440, { modo: 'banderin', n: 8, cae: 20 }), k.guirnalda(1182, 470, 1246, 520, { modo: 'banderin', n: 3, cae: 8 }), k.guirnalda(1422, 520, 1448, 470, { modo: 'banderin', n: 1, cae: 2 }));
  k.pinta(k.ambiente('#FFF6C9', 0.22, '#6B2F5A', 0.22));
}

/** Estampa pequeña (300 × 380) para tarjetas y sellos. */
export function tarjeta(k) {
  const { d } = k;
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#5CBDF0', [0.5, '#BFE8F6'], [1, '#FFE3B0']])), k.halo(236, 66, 120, '#FFF3B8', 0.9), C(236, 66, 25, '#FFE27A'), k.nube(70, 84, 0.42), k.nube(280, 140, 0.3));
  k.pinta(P('M0 260V170H30V140H64V190H110V150H150V200H200V130H230V180H300V290H0Z', '#9CC4E4', { opacity: 0.8 }));
  k.pinta(P('M0 268Q150 250 300 268V380H0Z', k.vv('#F6DDB4', '#D8A877')));
  k.pinta(g({ transform: 'translate(20 96) scale(.8)' }, casa(k, 0, 226, 126, 200, '#F4908A', '#B94E55', { filas: 1, cols: 2, baja: 1, tipo: 'buhardilla' })), g({ transform: 'translate(20 96) scale(.8)' }, tienda(k, -4, 226, 134, '#C9574B', '#FFB03A', PAN(k), [0, 1].map((i) => E(36 + i * 28, 192, 13, 8, k.v('#E9A44C'), k.o('#E9A44C', 2.5))))));
  k.pinta(g({ transform: 'translate(166 60) scale(.8)' }, [casa(k, 0, 266, 124, 176, '#FFE3AE', '#5C8FD6', { filas: 1, cols: 2, baja: 1 }), k.puerta(42, 180, 42, 86, '#3F8F8B', { arco: true })]));
  k.pinta(P('M-10 360Q90 300 170 330T320 296', null, stroke('#B98A62', 50)), P('M-10 360Q90 300 170 330T320 296', null, stroke('#F2E2CC', 42)), P(k.tiles(k.along([[-10, 360], [90, 316], [170, 330], [320, 296]], 15).map((p) => [...k.side(p, p.n % 2 ? 8 : -8), p.a, 13, 13]), 4), '#D8C0A5'));
  k.pinta(k.arbol(268, 306, 0.6, '#63BD62'), k.farola(152, 306, 130), k.gato(92, 366, 0.7, '#F2A65A'), k.mata(20, 384, 0.8, '#4FA36A', { flores: ['#FF8FB1', '#FFD166'] }));
}
