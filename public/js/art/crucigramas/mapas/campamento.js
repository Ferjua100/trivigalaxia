// Mapa 2 · El campamento. De noche: tiendas encendidas, la fogata, el lago con la luna y el mirador. La senda son rodajas de tronco.
import { P, C, E, R, g, stroke, tint, shade, spark, rng, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.campamento;

/** Tienda de campaña iluminada por dentro. */
function tienda(k, x, y, s, c, { abierta = true, sombra } = {}) {
  return g({ transform: `translate(${x} ${y}) scale(${s})` }, [
    k.sombra(0, 4, 140, 20, 0.4), k.halo(0, -40, 190, '#FFC766', 0.42),
    P('M-128 0L-40-140L20-146L132 0Z', k.v(shade(c, 0.12), 0.1, 0.2), k.o(c, 6)), P('M-128 0L-40-140L52 0Z', d3(k, c), k.o(c, 6)),
    P('M-40-140L-92 0M-40-140L14 0', null, stroke(shade(c, 0.24), 4, { opacity: 0.55 })),
    abierta ? [P('M-40-116Q-62-50-78 0H6Q-14-60-40-116Z', k.vv('#FFF2B0', '#FFA53C'), k.o(c, 5)), P('M-40-116Q-30-54 6 0H-10Q-34-40-40-116Z', k.v(c), k.o(c, 4))] : P('M-40-116V0', null, stroke(shade(c, 0.4), 4)),
    sombra ?? null, P('M-40-140L-40-160M20-146V-164', null, stroke('#D9B48A', 6)), P('M-128 0L-158 10M132 0L162 10', null, stroke('#D8D2E8', 3)), P('M-108-10L-46-122', null, stroke('#FFFFFF', 5, { opacity: 0.45 })),
  ]);
}
const d3 = (k, c) => k.vv(tint(c, 0.32), c);
const llama = (k) => [
  P('M0 0C-52 0-60-40-40-72C-30-56-24-58-22-70C-26-108 0-130 4-160C26-130 22-112 36-96C42-104 40-112 40-120C64-88 62 0 0 0Z', k.vv('#FFB02E', '#FF5A2A'), stroke('#C2341B', 5)),
  P('M2-2C-30-2-34-30-20-50C-14-40-8-44-6-54C-8-80 8-92 10-104C30-74 40-4 2-2Z', k.vv('#FFF1A0', '#FFC02E')), P('M4-4C-12-4-14-20-4-32C6-26 18-6 4-4Z', '#FFFDE6'),
];
/** Tronco para sentarse. */
const tronco = (k, x, y, w) => [k.sombra(x, y + 4, w * 0.56, 11, 0.4), R(x - w / 2, y - 30, w, 32, 15, k.v('#8E5E40', 0.2, 0.3), k.o('#8E5E40', 5)), E(x - w / 2 + 12, y - 14, 11, 15, '#E2B384', k.o('#8E5E40', 4)), E(x - w / 2 + 12, y - 14, 5, 7, null, stroke('#B9835A', 2.5)), P(`M${x - w * 0.24} ${y - 20}H${x + w * 0.2}`, null, stroke('#6F452E', 3))];

export function pinta(k) {
  const { d } = k, q = rng('campamento');
  k.pinta(R(0, 0, 2400, 800, 0, d.lin(['#0B1A40', [0.4, '#16386A'], [0.75, '#2C6E86'], [1, '#6FB79A']])));
  // vía láctea, estrellas y luna
  const via = k.along([[640, -20], [1000, 130], [1260, 330], [1420, 560]], 60);
  k.pinta(via.map((p, i) => k.halo(p.x, p.y, 120 + (i % 3) * 34, '#8FB4F2', 0.2)), g({ fill: '#FFFFFF' }, via.flatMap((p, i) => [0, 1, 2, 3, 4].map((n) => { const [x, y] = k.side(p, q.r(-70, 70), q.r(-30, 30)); return C(x, y, q.r(0.9, 2.2), null, { fill: '#FFFFFF', opacity: 0.8 }); }))));
  const est = [[], []]; for (let i = 0; i < 170; i++) { const x = q.r(0, 2400), y = q() ** 1.4 * 560; est[i % 6 ? 0 : 1].push([x, y, q.r(1.2, 3)]); }
  k.pinta(g({ fill: '#E9F1FF', opacity: 0.85 }, est[0].map(([x, y, r]) => C(x, y, r))), est[1].map(([x, y, r]) => spark(x, y, r * 4.4, '#FFFFFF', { opacity: 0.9 })));
  k.pinta(k.halo(1580, 210, 330, '#DDEBFF', 0.6), C(1580, 210, 84, k.r('#F4EFD2', 0.5, 0.1)), C(1556, 188, 15, '#DCD3AE', { opacity: 0.7 }), C(1608, 226, 21, '#DCD3AE', { opacity: 0.6 }), C(1586, 166, 9, '#DCD3AE', { opacity: 0.6 }), C(1552, 244, 11, '#DCD3AE', { opacity: 0.6 }));
  k.figura([1000, 90, 260, 90], [P('M1010 170L1200 104', null, stroke(d.lin([[0, '#FFFFFF', 0], [1, '#FFFFFF', 0.95]], 0, 1, 1, 0), 6)), spark(1206, 102, 16, '#FFFFFF')], 'cru-fugaz', { dur: 9 });
  // montañas
  k.pinta(P('M-20 700L220 400L330 500L520 330L720 560L900 420L1080 590L1290 380L1500 590L1700 450L1900 610L2120 370L2300 520L2420 430V760H-20Z', k.vv('#5B7FA8', '#3F7F8C')));
  k.pinta(P('M220 400L170 462L206 452L226 478L262 446L282 456ZM520 330L452 398L494 388L524 424L560 384L598 414ZM900 420L858 462L892 456L914 476L946 460ZM1290 380L1232 438L1276 428L1300 458L1336 420L1356 440ZM1700 450L1662 486L1700 478L1730 492L1740 476ZM2120 370L2060 442L2106 430L2134 462L2170 414L2190 430Z', '#DCEBFA', { opacity: 0.9 }));
  k.pinta(P('M-20 740Q260 560 520 640T1080 620T1640 650T2420 590V800H-20Z', '#2A6470'));
  const fila = (y, n, s1, s2, c, seed) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => k.pino((i + r.r(-0.3, 0.3)) * 2460 / n, y + r.r(-14, 14), r.r(s1, s2), c, { lejos: true })); };
  k.pinta(fila(690, 44, 0.42, 0.7, '#22586A', 'a'), fila(730, 36, 0.6, 0.95, '#184A56', 'b'));
  // prado
  k.pinta(P('M0 716Q600 676 1200 716T2000 690Q2240 610 2400 590V1240H0Z', d.lin(['#2F7A5C', [0.4, '#226350'], [1, '#133E3E']])));
  k.pinta(P('M1890 760Q2130 620 2400 584V860Q2100 880 1950 1000Q1880 900 1890 760Z', k.vv('#4C9C6B', '#246652'), { opacity: 0.9 }));
  k.pinta(P(k.spot(300, 1010, 330, 120, 3), '#3C8C62', { opacity: 0.5 }), P(k.spot(1100, 1150, 280, 60, 4), '#3C8C62', { opacity: 0.35 }), P(k.spot(2080, 1130, 260, 80, 9), '#3C8C62', { opacity: 0.35 }));
  for (let i = 0; i < 46; i++) k.pinta(k.hierba(q.r(0, 2400), q.r(780, 1230), q.r(0.5, 0.95), i % 2 ? '#1C5A48' : '#4FA574'));

  // el lago, con el reflejo de la luna
  k.pinta(P('M1150 830Q1200 730 1420 728Q1700 720 1790 810Q1860 900 1760 1000Q1620 1070 1420 1050Q1190 1040 1140 950Q1120 890 1150 830Z', k.vv('#12404A', '#0E333F'), { transform: 'translate(0 12)' }));
  k.pinta(P('M1150 830Q1200 730 1420 728Q1700 720 1790 810Q1860 900 1760 1000Q1620 1070 1420 1050Q1190 1040 1140 950Q1120 890 1150 830Z', d.lin(['#8AD6D6', [0.35, '#3E93AE'], [1, '#1C5480']]), stroke('#CFEAD6', 7, { 'stroke-opacity': 0.55 })));
  k.pinta(P('M1230 772Q1300 742 1400 748L1380 776Q1300 772 1250 796Z', '#2A6470', { opacity: 0.45 }), g({ fill: '#FFF7D6' }, [[1580, 756, 60, 5], [1574, 778, 44, 5], [1588, 800, 56, 5], [1580, 824, 34, 5], [1590, 848, 46, 5], [1580, 872, 26, 4], [1588, 1010, 38, 4], [1580, 1030, 24, 4]].map(([x, y, rx, ry], i) => E(x, y, rx, ry, null, { fill: '#FFF7D6', opacity: 0.85 - i * 0.06 }))));
  k.pinta(P('M1240 1000h70M1330 1022h50M1660 1006h64M1700 800h44M1210 860h40M1460 790h50M1440 1020h40', null, stroke('#DFF6F4', 5, { opacity: 0.5 })));
  // canoa
  k.figura([1390, 760, 190, 90], [E(1484, 836, 84, 8, '#0E333F', { opacity: 0.4 }), P('M1400 796Q1412 838 1450 838H1520Q1560 838 1570 794Q1548 812 1484 812T1400 796Z', k.v('#E2643F'), k.o('#E2643F', 5)), P('M1420 818Q1480 828 1550 816', null, stroke('#FFE2B0', 5)), P('M1452 772L1530 832', null, stroke('#C9925E', 6)), E(1534, 836, 13, 6, '#C9925E', { transform: 'rotate(38 1534 836)' })], 'cru-flota', { dur: 6 });
  k.pinta(g({ fill: '#5FB36A', ...stroke('#24664A', 3) }, [[1200, 930, 22], [1240, 950, 15], [1716, 870, 20], [1748, 892, 14]].map(([x, y, r]) => P(`M${x} ${y}L${x + r} ${y - r * 0.2}A${r} ${r * 0.42} 0 1 1 ${x + r * 0.7} ${y - r * 0.36}Z`))), k.flor(1204, 922, 0.6, '#FFD9EC'));

  // bosque en los lados
  k.pinta(k.pino(24, 800, 1.05, '#2C7A5C'), k.pino(120, 762, 0.85, '#256B55'), k.pino(612, 790, 0.95, '#2C7A5C'), k.pino(690, 748, 0.75, '#256B55'), k.pino(1900, 770, 0.9, '#256B55'), k.pino(1850, 830, 0.72, '#2C7A5C'), k.pino(1165, 760, 0.7, '#256B55'));
  // tiendas de campaña
  k.pinta(tienda(k, 210, 868, 0.92, '#F0703F', { sombra: P('M-46 0V-22Q-46-46-30-46Q-14-46-14-22V0Z', '#A4491F', { opacity: 0.55 }) }), tienda(k, 470, 768, 0.78, '#3FA7C9', { abierta: true }), tienda(k, 450, 1130, 1.02, '#F2B632'));
  k.pinta(k.guirnalda(118, 690, 420, 640, { n: 9, cae: 26, cable: '#20433F' }), k.guirnalda(420, 640, 622, 640, { n: 6, cae: 22, cable: '#20433F' }));
  k.pinta(k.vecino(316, 1140, 0.95, { ropa: '#7CCB66', piel: '#F2C09A', pelo: '#C9743C', mood: 'happy', brazo: 'sube', gorro: [P('M-30-84Q-26-112 0-112Q26-112 30-84Z', k.v('#E2643F'), k.o('#E2643F', 4)), E(0, -84, 38, 7, k.v('#E2643F'), k.o('#E2643F', 4))] }));
  // tendal con mochila y farolillo
  k.pinta(k.sombra(92, 958, 40, 8, 0.4), P('M66 954V912Q66 886 92 886Q118 886 118 912V954Z', k.v('#8C6BE0'), k.o('#8C6BE0', 5)), R(74, 922, 36, 26, 7, k.v('#A98CF0'), k.o('#8C6BE0', 4)), R(62, 872, 60, 18, 9, k.v('#FFD166'), k.o('#E0A030', 4)));
  // la fogata
  k.pinta(k.halo(880, 940, 330, '#FFB057', 0.62), E(880, 985, 150, 44, '#D98B45', { opacity: 0.35 }));
  k.pinta(tronco(k, 730, 965, 130), tronco(k, 1010, 850, 110));
  k.pinta(k.vecino(716, 944, 0.92, { ropa: '#FF8FB1', piel: '#A9714B', pelo: '#33222B', mood: 'happy', melena: true }), k.vecino(764, 948, 0.86, { ropa: '#5AB6F0', piel: '#F3C7A3', pelo: '#E2A33C', brazo: 'sube' }), P('M796 900L846 916', null, stroke('#8E5E40', 5)), R(842, 906, 17, 17, 6, '#FFFFFF', stroke('#C9A27A', 3)));
  k.pinta([-62, -34, 0, 34, 62].map((x, i) => k.piedra(880 + x, 998 + (i % 2 ? 6 : i === 2 ? 10 : -4), 36, '#8D93A8')), P('M828 992L930 966M932 992L830 966', null, stroke('#4A2A1C', 20)), P('M828 992L930 966M932 992L830 966', null, stroke('#94603F', 12)));
  k.figura([806, 806, 150, 180], [g({ transform: 'translate(880 980) scale(1.02)' }, llama(k))], 'cru-llama');
  k.figura([820, 660, 130, 170], [[850, 800, 4], [900, 760, 5], [874, 720, 4], [916, 700, 3], [860, 690, 3], [930, 790, 3]].map(([x, y, r]) => C(x, y, r, '#FFD36B')), 'cru-humo', { dur: 3.6 });
  // guitarra y conejo curioso
  k.pinta(k.vecino(1030, 834, 0.86, { ropa: '#8C6BE0', piel: '#F2C09A', pelo: '#5A3A2A', mood: 'closed', extra: [P('M10-14L66-46', null, k.o('#8E5E40', 13)), P('M10-14L66-46', null, stroke('#C98A55', 6)), E(2, -16, 21, 15, k.r('#E9A44C'), k.o('#B4702A', 4)), C(4, -17, 6, '#5A2E12')] }));
  // cartel de madera
  k.pinta(k.sombra(1130, 1062, 30, 7, 0.4), R(1122, 940, 16, 122, 4, k.h('#9A6A45'), k.o('#8E5E40', 4)), P('M1070 948H1166L1186 966L1166 984H1070Z', k.v('#C58F5E'), k.o('#8E5E40', 4)), P('M1190 992H1096L1078 1008L1096 1024H1190Z', k.v('#C58F5E'), k.o('#8E5E40', 4)), P('M1086 966H1146M1110 1008H1174', null, stroke('#7A4B2C', 5)));
  // embarcadero y mirador
  k.pinta(k.sombra(2292, 650, 90, 10, 0.3), P('M2216 652V560M2368 640V552', null, k.o('#8E5E40', 14)), P('M2216 652V560M2368 640V552', null, stroke('#B9835A', 8)), P('M2196 566L2292 494L2388 558Z', k.v('#C5533F'), k.o('#C5533F', 5)), P('M2204 610H2380', null, k.o('#8E5E40', 12)), P('M2204 610H2380', null, stroke('#D0A072', 6)));
  k.pinta(k.vecino(2256, 650, 0.8, { ropa: '#FFD166', piel: '#8A5A3C', pelo: '#2B1F2B' }), P('M2320 650L2336 602L2352 650M2336 602V640', null, stroke('#3A3F63', 5)), P('M2306 606L2366 570L2376 586L2316 622Z', k.v('#7FB6E8'), k.o('#4B79B8', 4)));
  // un búho en su tocón
  k.pinta(k.sombra(2120, 1186, 56, 12, 0.4), P('M2092 1182L2100 1124H2142L2150 1182Z', k.h('#8E5E40'), k.o('#8E5E40', 5)), E(2121, 1124, 22, 9, '#D9A878', k.o('#8E5E40', 4)));
  k.pinta(g({ transform: 'translate(2121 1122)' }, [P('M-26 0Q-34-60 0-62Q34-60 26 0Q0 10-26 0Z', k.v('#A9805C'), k.o('#8E5E40', 4)), P('M-26-52L-30-74L-10-60ZM26-52L30-74L10-60Z', k.v('#A9805C'), k.o('#8E5E40', 4)), E(0, -14, 14, 16, '#E9D3B4'), C(-11, -40, 11, '#FFF3D0', k.o('#8E5E40', 3)), C(11, -40, 11, '#FFF3D0', k.o('#8E5E40', 3)), C(-11, -40, 5, '#2A2350'), C(11, -40, 5, '#2A2350'), P('M-4-32L0-24L4-32Z', '#FFB52E')]));
  k.pinta(tienda(k, 2210, 1010, 0.86, '#8C6BE0', { abierta: true }), k.arbol(2380, 1130, 0.9, '#2E8560'), k.mata(1830, 1010, 0.6, '#2F8560', { flores: '#CDEBFF' }));

  // la senda: tierra y rodajas de tronco
  k.pinta(k.senda([[-60, 1140], ...puntos, [2460, 640]], [['#0D3036', 88, { transform: 'translate(0 9)', opacity: 0.45 }], ['#6A4A38', 82], ['#A47C58', 70], ['#B98F68', 52]]));
  // la pasarela sobre el lago
  const pas = k.along(puntos.slice(9, 15), 22).filter((p) => p.x > 1158 && p.x < 1770);
  k.pinta(P(k.tiles(pas.map((p) => [p.x, p.y + 9, p.a, 19, 92]), 3), '#0B2B38', { opacity: 0.5 }), P(k.tiles(pas.map((p) => [p.x, p.y, p.a, 19, 90]), 3), k.vv('#D3A271', '#B07C50'), k.o('#8E5E40', 3.4)), P(k.tiles(pas.map((p) => [p.x, p.y, p.a, 3, 74]), 0), '#8E5E40', { opacity: 0.35 }));
  const rod = k.along([[-60, 1140], ...puntos, [2460, 640]], 38).filter((p) => p.x < 1150 || p.x > 1780);
  k.pinta(rod.map((p) => { const [x, y] = k.side(p, p.n % 2 ? 14 : -14), r = 15 + p.n % 3 * 2; return [E(x, y + 4, r, r * 0.74, '#5A3A28'), E(x, y, r, r * 0.74, '#DDB182', stroke('#7A5136', 3)), E(x, y, r * 0.52, r * 0.38, null, stroke('#B58358', 2.4))]; }));

  // primer plano oscuro y luciérnagas
  k.pinta(k.pino(-20, 1290, 1.35, '#123F40'), k.pino(2420, 1300, 1.5, '#123F40'), k.mata(610, 1248, 1.3, '#174B46'), k.mata(1330, 1252, 1.5, '#174B46', { flores: '#A9D9FF' }), k.mata(1720, 1250, 1.1, '#174B46'), k.mata(160, 1254, 1.2, '#174B46'));
  [[380, 960], [600, 1130], [1010, 1150], [1290, 1130], [1880, 930], [2120, 960], [1500, 1130], [120, 1010]].forEach(([x, y], i) => k.figura([x - 40, y - 40, 80, 80], [k.halo(x, y, 34, '#E6FF9A', 0.9), C(x, y, 5, '#FBFFD6')], 'cru-luz', { dl: i * 0.7, dur: 2.6 + i % 3 }));
  k.pinta(k.ambiente('#8FC7E8', 0.12, '#04121F', 0.42));
}

export function tarjeta(k) {
  const { d } = k, q = rng('camp-t');
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#0F2350', [0.5, '#245E80'], [1, '#6FB79A']])), g({ fill: '#FFFFFF' }, Array.from({ length: 34 }, () => C(q.r(0, 300), q.r(0, 170), q.r(0.8, 2)))), k.halo(220, 70, 110, '#DDEBFF', 0.6), C(220, 70, 28, '#FFF6D6'), C(212, 64, 5, '#DCD3AE', { opacity: 0.7 }), C(229, 78, 7, '#DCD3AE', { opacity: 0.6 }));
  k.pinta(P('M-10 240L70 130L130 200L200 120L310 230V300H-10Z', '#3F7F8C'), P('M70 130L48 162L68 156L78 170L94 158ZM200 120L172 154L198 146L212 162L232 150Z', '#DCEBFA'));
  k.pinta([10, 52, 96, 150, 196, 244, 290].map((x, i) => k.pino(x, 262 + (i % 2) * 8, 0.42 + (i % 3) * 0.08, '#1B5360', { lejos: true })), P('M0 256Q150 238 300 256V380H0Z', k.vv('#2F7A5C', '#133E3E')));
  k.pinta(k.pino(30, 292, 0.6, '#2C7A5C'), tienda(k, 172, 296, 0.74, '#F0703F'), k.halo(80, 326, 100, '#FFB057', 0.75), P('M52 348L112 334M112 348L52 334', null, stroke('#4A2A1C', 15)), P('M52 348L112 334M112 348L52 334', null, stroke('#94603F', 9)), g({ transform: 'translate(82 340) scale(.52)' }, llama(k)), k.mata(280, 384, 0.8, '#174B46'), k.mata(8, 388, 0.7, '#174B46'));
}
