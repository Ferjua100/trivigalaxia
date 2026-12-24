// Mapa 9 · El puerto. Amanecer con bruma: la lonja, las redes, las grúas y el faro. La senda es un pantalán de madera sobre el agua.
import { P, C, E, R, g, stroke, tint, shade, rng, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.puerto;

/** Barca de pesca. */
const barca = (k, c, { red = true, luz = true } = {}) => [
  P('M10-70V-196', null, k.o('#8E5E40', 9)), P('M10-70V-196', null, stroke('#C98F5A', 5)), P('M10-190L96-96M10-190L-104-78', null, stroke('#6B7A94', 3)),
  R(-56, -124, 76, 66, 8, k.v('#FFF6E6'), k.o('#8FA3B8', 5)), R(-64, -134, 92, 16, 6, k.v(c), k.o(c, 5)), R(-44, -106, 22, 26, 5, luz ? k.vv('#FFF3B8', '#FFB84A') : '#8FD3F0', k.o('#8FA3B8', 4)), R(-12, -106, 22, 26, 5, luz ? k.vv('#FFF3B8', '#FFB84A') : '#8FD3F0', k.o('#8FA3B8', 4)),
  P('M-128-66Q-116 0-84 6H86Q120 0 142-76Q80-54 0-54T-128-66Z', k.v(c, 0.2, 0.24), k.o(c, 6)), P('M-122-44Q0-24 132-54', null, stroke('#FFF6E6', 9)), P('M-100-6H104', null, stroke(shade(c, 0.3), 5, { opacity: 0.6 })),
  C(-86, -24, 11, null, stroke('#FFFFFF', 7)), C(-86, -24, 11, null, stroke('#F0705C', 7, { 'stroke-dasharray': '8.6 8.6' })), red ? [P('M40-58Q52-92 84-86Q116-84 112-62Z', '#4FA98F', k.o('#2F7A66', 3.5)), P('M50-66l50-14M56-82l46 18M70-88l10 26M90-88l-8 26', null, stroke('#BFEBDD', 2.5))] : null,
];
const boya = (k, x, y, s, c) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [E(0, 4, 36, 8, '#1D5570', { opacity: 0.35 }), P('M-26 0Q-30-26-12-34H12Q30-26 26 0Q0 10-26 0Z', k.v(c), k.o(c, 5)), P('M-28-14Q0-4 28-14', null, stroke('#FFFFFF', 8)), P('M-9-34L-5-66H5L9-34Z', k.v(c), k.o(c, 4)), C(0, -72, 8, '#FFE27A', k.o('#E09A1F', 3.5))]);
const pez = (x, y, s, c, a = 0) => g({ transform: `translate(${x} ${y}) rotate(${a}) scale(${s})` }, [P('M-26 0Q-6-18 18 0Q-6 18-26 0ZM14 0L32-12V12Z', c, stroke(shade(c, 0.35), 3.5)), C(-14, -3, 2.6, '#2A2350'), P('M-4-7Q0 0-4 7', null, stroke(shade(c, 0.3), 2.5))]);
const caja = (k, x, y, w, dentro) => [k.sombra(x + w / 2, y + 3, w * 0.6, 8), R(x, y - 34, w, 34, 4, k.v('#D9A66E'), k.o('#8E5E40', 4.5)), P(`M${x + 3} ${y - 18}H${x + w - 3}`, null, stroke('#A8723F', 4)), dentro];

export function pinta(k) {
  const { d } = k, q = rng('puerto');
  k.pinta(R(0, 0, 2400, 760, 0, d.lin(['#7FB4D9', [0.35, '#BFD9E2'], [0.7, '#FFD9B8'], [1, '#FFB99A']])));
  k.pinta(k.halo(980, 560, 480, '#FFF0C0', 0.9), C(980, 560, 78, '#FFF6DC'));
  const tira = (x, y, w, h, c, o) => R(x, y, w, h, h / 2, c, { opacity: o });
  k.pinta(tira(120, 250, 420, 24, '#FFFFFF', 0.4), tira(260, 286, 360, 18, '#FFFFFF', 0.35), tira(1300, 180, 460, 26, '#FFFFFF', 0.4), tira(1460, 220, 340, 18, '#FFFFFF', 0.35), tira(700, 380, 420, 20, '#FFF0E0', 0.5), tira(1700, 330, 380, 20, '#FFF0E0', 0.45));
  k.pinta(P('M0 640Q180 540 380 600T760 590T1100 640H0Z', '#9DB8CC', { opacity: 0.7 }), P('M1300 640Q1500 560 1720 610T2400 560V660H1300Z', '#9DB8CC', { opacity: 0.6 }));
  // gaviotas en vuelo
  const vuelo = (x, y, s) => P(`M${x} ${y}Q${x + 14 * s} ${y - 22 * s} ${x + 34 * s} ${y - 6 * s}Q${x + 54 * s} ${y - 26 * s} ${x + 70 * s} ${y - 2 * s}`, null, stroke('#FFFFFF', 7 * s));
  k.figura([1100, 240, 220, 120], [vuelo(1120, 300, 1), vuelo(1210, 340, 0.8), vuelo(1230, 270, 0.7)], 'cru-flota', { dur: 7 });
  // mar
  k.pinta(R(0, 630, 2400, 620, 0, d.lin(['#F7C9A8', [0.1, '#9CCBD2'], [0.4, '#4F9DB5'], [1, '#235E80']])));
  k.pinta(g({ fill: '#FFF3D0' }, [[980, 650, 130, 5], [968, 672, 96, 6], [996, 698, 120, 7], [972, 730, 80, 8], [990, 772, 100, 8]].map(([x, y, rx, ry], i) => E(x, y, rx, ry, null, { fill: '#FFF3D0', opacity: 0.75 - i * 0.1 }))));

  // carguero al fondo, con cara de buena persona
  k.pinta(g({ transform: 'translate(10 48)' }, [
    E(1390, 652, 200, 12, '#3F7F98', { opacity: 0.4 }), P('M1206 566H1580Q1570 640 1530 650H1260Q1220 640 1206 566Z', k.v('#5B6FA8'), k.o('#3A4A7E', 6)), P('M1226 616H1562', null, stroke('#F0705C', 12)),
    R(1240, 476, 76, 92, 6, k.v('#FFF6E6'), k.o('#8FA3B8', 5)), R(1228, 462, 100, 18, 5, k.v('#F0705C'), k.o('#B9403A', 5)), R(1252, 492, 18, 20, 4, '#8FD3F0', k.o('#8FA3B8', 3)), R(1284, 492, 18, 20, 4, '#8FD3F0', k.o('#8FA3B8', 3)),
    [[1334, 536, '#F2B632'], [1394, 536, '#46A9C9'], [1454, 536, '#6FBF73'], [1514, 536, '#F0705C'], [1360, 504, '#8C6BE0'], [1420, 504, '#F0705C'], [1480, 504, '#F2B632'], [1390, 472, '#6FBF73'], [1450, 472, '#46A9C9']].map(([x, y, c]) => R(x, y, 58, 31, 3, k.v(c), k.o(c, 3.5))), k.cara(1536, 596, 0.9, { c: '#1F2A50' }),
  ]));

  // muelle del fondo
  k.pinta(P('M0 690H1180V772H0Z', k.v('#A8A3B8', 0.2, 0.2), k.o('#6E6884', 6)), P('M1180 700H1800V780H1180Z', k.v('#A8A3B8', 0.2, 0.2), k.o('#6E6884', 6)), P(Array.from({ length: 20 }, (_, i) => `M${40 + i * 92} ${i > 12 ? 712 : 702}v60`).join(''), null, stroke('#7F7994', 4, { opacity: 0.6 })), P('M0 700H1176M1186 710H1796', null, stroke('#FFFFFF', 6, { opacity: 0.35 })));
  k.pinta([60, 250, 640, 860, 1060, 1300, 1560, 1740].map((x) => [C(x, 740, 22, null, k.o('#3A3F55', 15)), C(x, 740, 22, null, stroke('#5A617E', 8))]));

  // ── lonja ──
  k.pinta(R(40, 420, 500, 274, 6, k.v('#F7DDB4', 0.2, 0.1), k.o('#B4814A', 6)), P('M16 430L70 330H510L564 430Z', k.v('#3F86A8'), k.o('#2A5F7C', 7)), P('M44 400H536M58 370H522', null, stroke('#2A5F7C', 5, { opacity: 0.5 })), P('M76 340H504', null, stroke('#FFFFFF', 6, { opacity: 0.45 })));
  k.pinta([0, 1, 2].map((i) => [P(`M${70 + i * 156} 694V540Q${70 + i * 156} 480 ${136 + i * 156} 480T${202 + i * 156} 540V694Z`, k.vv('#4A6A86', '#6E8FA8'), k.o('#B4814A', 7)), k.halo(136 + i * 156, 560, 60, '#FFE39A', 0.5)]));
  k.pinta(R(206, 440, 168, 30, 10, k.v('#FFF6E6'), k.o('#2A5F7C', 5)), pez(290, 455, 0.8, '#5FB0CC'));
  k.pinta(k.vecino(136, 690, 1.0, { ropa: '#FFFFFF', piel: '#F2C09A', pelo: '#5A3A2A', brazo: 'sube', mood: 'happy', extra: P('M-16-42H16V-8H-16Z', '#3F86A8', k.o('#2A5F7C', 3)) }), k.vecino(452, 690, 0.94, { ropa: '#F2B632', piel: '#8A5A3C', pelo: '#2B1F2B', melena: true }));
  k.pinta([[90, '#F0705C'], [196, '#5FB0CC'], [356, '#F2A65A']].map(([x, c]) => [caja(k, x, 700, 88, null), [0, 1, 2, 3].map((i) => pez(x + 22 + (i % 2) * 40, 662 - Math.floor(i / 2) * 13, 0.72, c, i % 2 ? 12 : -10))]), k.gato(320, 700, 0.62, '#8C7BA8'));

  // ── redes y pesqueros ──
  k.pinta(P('M640 692V500M1130 692V500', null, k.o('#8E5E40', 14)), P('M640 692V500M1130 692V500', null, stroke('#C98F5A', 8)), P('M640 516Q885 600 1130 516', null, stroke('#8E5E40', 6)));
  const red = []; for (let i = 0; i <= 16; i++) { const x = 660 + i * 28, y = 516 + 42 * (1 - ((x - 885) / 245) ** 2) * 1.0; red.push(`M${x} ${f(y)}L${x + 34} ${f(y + 96)}M${x} ${f(y)}L${x - 34} ${f(y + 96)}`); }
  k.pinta(P(red.join(''), null, stroke('#3F9E8A', 4, { opacity: 0.9 })), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => C(674 + i * 60, f(530 + 40 * (1 - ((674 + i * 60 - 885) / 245) ** 2)), 8, '#F2A632', k.o('#B4702A', 3))));
  k.pinta(k.vecino(1010, 690, 1, { ropa: '#3F6FA8', piel: '#F3C7A3', pelo: '#EDE9F4', gorro: [P('M-28-82Q-26-108 0-108Q26-108 28-82Z', k.v('#F2B632'), k.o('#B4702A', 4)), P('M-40-82Q0-94 40-82Q34-74 0-80T-40-82Z', k.v('#F2B632'), k.o('#B4702A', 4))], extra: P('M-18-58Q0-34 18-58Q14-50 0-50T-18-58Z', '#EDE9F4', k.o('#B9B4C7', 3)) }));

  // ── grúas ──
  const grua = (x, c, s) => [P(`M${x - 60} 704L${x - 34} 330M${x + 60} 704L${x + 34} 330`, null, k.o(c, 18)), P(`M${x - 60} 704L${x - 34} 330M${x + 60} 704L${x + 34} 330`, null, stroke(c, 11)), P(`M${x - 56} 650L${x + 46} 520M${x + 56} 650L${x - 46} 520M${x - 46} 520L${x + 38} 400M${x + 46} 520L${x - 38} 400M${x - 56} 650H${x + 56}M${x - 46} 520H${x + 46}`, null, stroke(shade(c, 0.12), 7)),
    P(`M${x - 40} 332H${x + 40}V270H${x - 40}Z`, k.v(c), k.o(c, 6)), R(x - 26, 284, 34, 30, 5, '#8FD3F0', k.o(c, 4)), P(`M${x} 270V190L${x + s * 280} 262M${x} 190L${x - s * 110} 262`, null, stroke(ink2(c), 5)), P(`M${x - s * 120} 266H${x + s * 300}`, null, k.o(c, 22)), P(`M${x - s * 120} 266H${x + s * 300}`, null, stroke(c, 14)), P(`M${x - s * 100} 266h${s * 28}M${x + s * 60} 266h${s * 28}M${x + s * 130} 266h${s * 28}M${x + s * 200} 266h${s * 28}`, null, stroke(tint(c, 0.4), 6)), R(x - s * 118 - 22, 272, 44, 38, 5, k.v('#6E7A9C'), k.o('#3F4A6E', 5))];
  const ink2 = (c) => shade(c, 0.45);
  k.pinta(grua(1480, '#F0813C', -1), grua(1700, '#E2513F', 1));
  k.figura([1190, 262, 120, 220], [P('M1250 268V392M1250 392L1206 424M1250 392L1294 424', null, stroke('#3F4A6E', 5)), R(1194, 424, 112, 52, 4, k.v('#46B9A8'), k.o('#2A8276', 5)), P('M1214 430V470M1234 430V470M1254 430V470M1274 430V470M1292 430V470', null, stroke('#2A8276', 4, { opacity: 0.6 }))], 'cru-mece', { origen: '50% 0', dur: 6 });
  k.pinta([[1330, 664, '#46A9C9'], [1420, 664, '#F2B632'], [1560, 664, '#6FBF73'], [1376, 624, '#8C6BE0'], [1600, 624, '#F0705C'], [1210, 664, '#F0705C']].map(([x, y, c]) => [R(x, y, 86, 40, 3, k.v(c), k.o(c, 5)), P(`M${x + 16} ${y + 6}v28M${x + 32} ${y + 6}v28M${x + 48} ${y + 6}v28M${x + 64} ${y + 6}v28`, null, stroke(shade(c, 0.24), 4, { opacity: 0.7 }))]));

  // ── faro ──
  k.pinta(P('M1980 800Q2010 640 2100 610Q2180 560 2280 590Q2400 600 2440 700V850Q2300 884 2180 868T1960 846Q1960 820 1980 800Z', k.v('#8E92A8', 0.2, 0.24), k.o('#5E6280', 7)), P('M2060 620Q2160 560 2290 592Q2380 604 2420 660Q2300 630 2200 640T2060 620Z', k.v('#7CC47F'), k.o('#4F9C5E', 5)), P('M2030 720L2060 690L2050 740M2340 720L2370 760M2180 700L2210 730', null, stroke('#6E7288', 7, { opacity: 0.7 })));
  k.pinta(P('M1930 850Q1990 834 2060 862T2200 874T2330 868T2440 852', null, stroke('#E9FBFF', 9, { opacity: 0.8 })), P('M1950 872Q2040 868 2100 886T2300 890', null, stroke('#BFEAF0', 6, { opacity: 0.6 })));
  k.figura([1500, 90, 1500, 400], [P('M2250 262L1540 120V360Z', d.lin([[0, '#FFF3B8', 0], [1, '#FFF3B8', 0.75]], 0, 0, 1, 0)), P('M2250 262L2960 150V380Z', d.lin([[0, '#FFF3B8', 0.75], [1, '#FFF3B8', 0]], 0, 0, 1, 0))], 'cru-luz', { dur: 6 });
  k.pinta(P('M2190 620L2212 312H2288L2310 620Z', k.h('#FFFFFF', 0, 0.16), k.o('#8FA3B8', 7)), P('M2197 520L2203 440H2297L2303 520ZM2209 356L2212 312H2288L2291 356ZM2191 600L2190 620H2310L2309 600Z', k.h('#E2513F'), k.o('#A8342C', 5)), P('M2176 312H2324V296H2176Z', k.v('#5A617E'), k.o('#3A3F55', 5)), R(2216, 232, 68, 66, 5, k.vv('#FFFBE0', '#FFD25C'), k.o('#3A3F55', 6)), P('M2238 234V296M2262 234V296', null, stroke('#3A3F55', 4)), P('M2204 236L2250 184L2296 236Z', k.v('#E2513F'), k.o('#A8342C', 6)), C(2250, 180, 8, '#FFE27A', k.o('#E09A1F', 4)), P('M2182 296V276M2210 296V276M2290 296V276M2318 296V276M2178 276H2322', null, stroke('#3A3F55', 5)), k.halo(2250, 264, 120, '#FFE9A0', 0.8));
  k.pinta(k.puerta(2230, 552, 42, 70, '#3F86A8', { arco: true }), k.ventana(2236, 390, 28, 38, { arco: true, poyo: false }), k.ventana(2236, 468, 28, 38, { arco: true, poyo: false }));
  k.pinta(R(2070, 552, 92, 80, 5, k.v('#FFF6E6'), k.o('#B4814A', 5)), P('M2058 558L2116 506L2174 558Z', k.v('#3F86A8'), k.o('#2A5F7C', 5)), k.ventana(2084, 576, 28, 30, { poyo: false }), k.puerta(2124, 572, 26, 60, '#E2513F'), k.mata(2030, 648, 0.5, '#6DBB66', { flores: '#FFFFFF' }), k.gaviota(2350, 616, 0.7, { sx: -1 }));

  // agua cercana: ondas, barcas y boyas
  const on = [[], []]; for (let i = 0; i < 60; i++) on[i % 2].push(`M${q.i(0, 2360)} ${q.i(800, 1225)}q18-12 36 0t36 0`);
  k.pinta(P(on[0].join(''), null, stroke('#BFEAF0', 5, { opacity: 0.5 })), P(on[1].join(''), null, stroke('#1D5570', 5, { opacity: 0.4 })));
  const flotar = (x, y, s, c, o, dl) => k.figura([x - 150 * s, y - 220 * s, 310 * s, 250 * s], [E(x, y + 6 * s, 134 * s, 15 * s, '#1D5570', { opacity: 0.35 }), g({ transform: `translate(${x} ${y}) scale(${s})` }, barca(k, c, o))], 'cru-mareja', { dur: 5 + dl, dl, origen: '50% 88%' });
  flotar(720, 844, 0.72, '#46A9C9', {}, 1); flotar(950, 1000, 0.8, '#E2513F', {}, 2); flotar(1596, 1004, 0.8, '#6FBF73', { red: false }, 0.5); flotar(1990, 1096, 0.86, '#8C6BE0', {}, 1.6); flotar(236, 958, 0.68, '#F2B632', { red: false }, 2.4);

  // el pantalán: pilotes, tablas y cabos
  const ruta = [[-60, 1000], ...puntos, [2440, 690]];
  const pil = k.along(ruta, 118);
  k.pinta(pil.map((p) => { const [x, y] = k.side(p, p.a > -90 ? 34 : -34); return [E(x, y + 40, 20, 6, '#BFEAF0', { opacity: 0.6 }), R(x - 9, y - 10, 18, 50, 5, k.h('#7A5136'), k.o('#4E3220', 4))]; }));
  k.pinta(P(k.smooth(ruta), null, stroke('#123F58', 90, { transform: 'translate(0 18)', opacity: 0.35 })), P(k.smooth(ruta), null, stroke('#5E3E2A', 90)), P(k.smooth(ruta), null, stroke('#8E6242', 84)));
  const tab = k.along(ruta, 23);
  k.pinta(P(k.tiles(tab.filter((p) => p.n % 3).map((p) => [p.x, p.y, p.a, 20, 80]), 3), k.vv('#E3BD92', '#C99A6C'), stroke('#7A5136', 2.5)), P(k.tiles(tab.filter((p) => p.n % 3 === 0).map((p) => [p.x, p.y, p.a, 20, 80]), 3), k.vv('#D3A97C', '#B98A5E'), stroke('#7A5136', 2.5)));
  k.pinta(P(tab.flatMap((p) => [k.side(p, 31), k.side(p, -31)]).map(([x, y]) => `M${f(x - 2)} ${f(y)}a2 2 0 1 0 4 0a2 2 0 1 0-4 0`).join(''), '#6B4730'));
  k.pinta(pil.filter((p) => p.n % 2).map((p) => { const [x, y] = k.side(p, 40); return [C(x, y, 10, k.r('#5A617E'), k.o('#3A3F55', 4)), C(x, y, 4, '#8E95B4')]; }));

  // detalles delante
  k.pinta(boya(k, 70, 910, 0.86, '#E2513F'), boya(k, 1120, 1180, 1, '#F2B632'), boya(k, 1290, 1010, 0.8, '#E2513F'), boya(k, 2060, 1190, 0.9, '#46B9A8'));
  k.pinta(k.gaviota(470, 912, 0.82), k.gaviota(1400, 892, 0.76, { sx: -1 }));
  k.pinta(g({ transform: 'translate(530 1160)' }, [E(0, 12, 84, 14, '#1D5570', { opacity: 0.35 }), P('M-70 0Q-80-20-60-30Q-30-76 30-60Q62-52 72-30Q100-50 104-70Q116-40 98-20Q80 6 40 10H-40Q-62 10-70 0Z', k.v('#5A7FB8'), k.o('#3A5788', 6)), P('M-68-4Q-20 14 50 2Q30 12-40 10Q-62 8-68-4Z', '#DCEBFA'), k.cara(-32, -28, 0.95, { boca: false }), P('M-52-14Q-34-4-14-12', null, stroke('#2A2350', 3.5)), P('M-14-62Q-20-86-34-88M-14-62Q-8-88 6-90', null, stroke('#DFF6FF', 7))]));
  k.pinta(g({ transform: 'translate(1390 1190)' }, [E(0, 10, 70, 12, '#1D5570', { opacity: 0.35 }), P('M-52 6Q-60-30-34-44Q-44-86 0-88Q44-86 34-44Q60-30 52 6Q40 14 30 2Q18 14 6 4Q-6 14-18 4Q-32 14-52 6Z', k.r('#F08FB4'), k.o('#B9507E', 6)), k.cara(0, -56, 1.15, { mood: 'happy' }), C(-22, -10, 5, '#FFC2D8'), C(4, -16, 5, '#FFC2D8'), C(26, -10, 5, '#FFC2D8')]));
  k.pinta(P('M-20 1260V1180Q60 1150 130 1190T260 1260Z', k.v('#6E7288'), k.o('#4B4F68', 6)), P('M2200 1260Q2240 1170 2320 1180T2440 1140V1260Z', k.v('#6E7288'), k.o('#4B4F68', 6)), P('M20 1190q20-14 50-10M2320 1190q30-8 50-20', null, stroke('#A9AEC4', 6)), P('M100 1200Q90 1170 104 1150M118 1204Q124 1176 112 1160', null, stroke('#4F9C7E', 7)));
  k.pinta(g({ transform: 'translate(2290 1172)' }, [k.sombra(0, 2, 40, 7), P('M-30-6L-44 2M30-6L44 2M-24-2L-34 10M24-2L34 10', null, k.o('#E2743C', 6)), C(-38, -36, 11, k.r('#F2935C'), k.o('#B9502A', 4)), C(38, -36, 11, k.r('#F2935C'), k.o('#B9502A', 4)), E(0, -16, 32, 19, k.r('#F2935C'), k.o('#B9502A', 4.5)), k.cara(0, -20, 0.8)]));
  // bruma baja
  const bru = d.rad([[0, '#FFFFFF', 0.55], [1, '#FFFFFF', 0]], 0.5, 0.5, 0.5);
  k.figura([-200, 560, 1500, 130], [E(500, 640, 660, 40, bru), E(900, 606, 420, 28, bru)], 'cru-bruma', { dur: 26 });
  k.pinta(k.ambiente('#FFE3C0', 0.3, '#0F3450', 0.3));
}

export function tarjeta(k) {
  const { d } = k;
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#7FB4D9', [0.4, '#CFE0E0'], [0.7, '#FFCFA8']])), k.halo(70, 220, 130, '#FFF0C0', 0.95), C(70, 214, 26, '#FFF6DC'), R(40, 60, 120, 9, 4, '#FFFFFF', { opacity: 0.5 }), R(10, 78, 90, 7, 3, '#FFFFFF', { opacity: 0.45 }));
  k.pinta(R(0, 246, 300, 140, 0, d.lin(['#9CCBD2', [0.4, '#4F9DB5'], [1, '#235E80']])), P('M50 256h50M40 268h66M56 282h40', null, stroke('#FFF3D0', 5, { opacity: 0.7 })));
  k.pinta(P('M214 90L20 40V130Z', d.lin([[0, '#FFF3B8', 0], [1, '#FFF3B8', 0.8]], 0, 0, 1, 0)), P('M150 270Q170 226 220 224Q280 220 320 262V290H146Z', k.v('#8E92A8'), k.o('#5E6280', 5)), P('M162 246Q200 214 260 222T316 256Q250 240 162 246Z', k.v('#7CC47F'), k.o('#4F9C5E', 4)));
  k.pinta(P('M186 236L200 112H240L254 236Z', k.h('#FFFFFF', 0, 0.16), k.o('#8FA3B8', 5)), P('M190 200L194 162H246L250 200ZM198 134L200 112H240L242 134Z', k.h('#E2513F'), k.o('#A8342C', 4)), R(180, 104, 80, 10, 3, k.v('#5A617E'), k.o('#3A3F55', 4)), R(202, 66, 36, 38, 4, k.vv('#FFFBE0', '#FFD25C'), k.o('#3A3F55', 4.5)), P('M194 68L220 40L246 68Z', k.v('#E2513F'), k.o('#A8342C', 5)), k.halo(220, 86, 66, '#FFE9A0', 0.8), k.puerta(209, 202, 22, 36, '#3F86A8', { arco: true }));
  k.pinta(E(98, 346, 88, 10, '#1D5570', { opacity: 0.35 }), g({ transform: 'translate(96 340) scale(.66)' }, barca(k, '#E2513F')), boya(k, 254, 350, 0.72, '#F2B632'), P('M10 366q12-8 24 0t24 0M200 374q12-8 24 0t24 0', null, stroke('#BFEAF0', 4, { opacity: 0.6 })));
}
