// Mapa 4 · La isla pirata. Mediodía en el trópico: la cala, el galeón fondeado, la selva y la cueva del tesoro. La senda es la línea roja del mapa.
import { P, C, E, R, g, stroke, tint, shade, spark, starD, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.pirata;

const palmera = (k, x, y, s, { sx = 1, cocos = true, c = '#3FAE5F' } = {}) => {
  const hoja = (a, l, cc) => g({ transform: `translate(46 -236) rotate(${a})` }, [P(`M0 0Q${l * 0.4}-44 ${l} ${18}Q${l * 0.72} 8 ${l * 0.62} 24Q${l * 0.5} 6 ${l * 0.42} 20Q${l * 0.3} 2 ${l * 0.22} 12Q10 0 0 0Z`, k.v(cc, 0.26, 0.2), k.o(cc, 4)), P(`M4-3Q${l * 0.42}-30 ${l * 0.9} 10`, null, stroke(tint(cc, 0.55), 4, { opacity: 0.6 }))]);
  return g({ transform: `translate(${x} ${y}) scale(${s * sx} ${s})` }, [
    k.sombra(8, 2, 66, 12), P('M-14 2Q-12-130 34-236L58-230Q22-120 18 2Z', k.h('#C79A63'), k.o('#9A6A3C', 5)),
    P('M-11-34Q4-26 18-34M-8-74Q6-66 21-72M-2-114Q12-104 27-110M8-154Q22-144 36-150M20-194Q32-184 46-190', null, stroke('#8E6236', 5)),
    hoja(-168, 130, shade(c, 0.16)), hoja(-14, 134, shade(c, 0.16)), hoja(-140, 118, c), hoja(-42, 120, c), hoja(166, 112, tint(c, 0.1)), hoja(24, 116, tint(c, 0.1)),
    cocos ? [C(36, -222, 13, k.r('#9A6440'), k.o('#6B4326', 4)), C(60, -218, 12, k.r('#9A6440'), k.o('#6B4326', 4)), C(48, -206, 12, k.r('#9A6440'), k.o('#6B4326', 4))] : null,
  ]);
};
const loro = (k, x, y, s, { sx = 1 } = {}) => g({ transform: `translate(${x} ${y}) scale(${s * sx} ${s})` }, [
  P('M-10 0L-30 46L-4 30L4 50L10 4Z', k.v('#3F7FE0'), k.o('#2A55A8', 4)), P('M-24-10Q-28-66 6-70Q38-70 36-36Q32 6 2 10Q-20 10-24-10Z', k.r('#F0473F'), k.o('#B3262C', 4.5)),
  P('M-20-22Q-8-34 6-20Q6 2-8 10Q-20 4-20-22Z', k.v('#FFC93C'), k.o('#D98A1F', 3.5)), P('M-18-4Q-8-6 2-2L-8 12Z', '#3F7FE0'), C(16, -46, 14, '#FFFFFF'), C(18, -46, 5.6, '#2A2350'), C(16, -48, 2, '#FFFFFF'),
  P('M30-54Q52-52 46-28Q40-36 28-36Z', k.v('#3A3550'), k.o('#2A2440', 3.5)), P('M6-68Q-2-84-12-82Q-6-76-6-66', '#FFC93C', k.o('#D98A1F', 3)),
]);
const cangrejo = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [k.sombra(0, 2, 44, 8), P('M-26-8L-42 0M-24-4L-36 8M26-8L42 0M24-4L36 8', null, k.o('#E2513F', 6)), P('M-30-20Q-52-26-50-44M30-20Q52-26 50-44', null, k.o('#E2513F', 7)), C(-50, -50, 13, k.r('#FF7A5C'), k.o('#C2372C', 4)), C(50, -50, 13, k.r('#FF7A5C'), k.o('#C2372C', 4)), P('M-54-64L-48-50L-42-62M54-64L48-50L42-62', '#F7D6A0', { opacity: 0.001 }), E(0, -18, 33, 21, k.r('#FF7A5C'), k.o('#C2372C', 4.5)), P('M-10-36V-46M10-36V-46', null, k.o('#E2513F', 4)), C(-10, -50, 8, '#FFFFFF', k.o('#C2372C', 3)), C(10, -50, 8, '#FFFFFF', k.o('#C2372C', 3)), C(-9, -50, 3.6, '#2A2350'), C(11, -50, 3.6, '#2A2350'), P('M-9-16Q0-7 9-16', null, stroke('#7A1F1A', 3.5))]);

function galeon(k) {
  const m = '#9A5B36';
  return [
    // mástiles y velas
    P('M-120 0V-330M20 0V-400M150-10V-300', null, k.o('#7A4A2C', 17)), P('M-120 0V-330M20 0V-400M150-10V-300', null, stroke('#B37A4A', 10)),
    P('M-200-120L20-396M250-30L20-396M-120-326L-230-60M150-296L250-40', null, stroke('#6B4A3A', 3, { opacity: 0.7 })),
    ...[[-120, -300, 74, 92], [-120, -196, 88, 110], [20, -370, 84, 96], [20, -260, 108, 128], [150, -272, 66, 84], [150, -176, 80, 96]].map(([x, y, w, h], i) => [
      P(`M${x - w} ${y}Q${x} ${y + 14} ${x + w} ${y}Q${x + w + 22} ${y + h * 0.55} ${x + w - 4} ${y + h}Q${x} ${y + h - 20} ${x - w + 4} ${y + h}Q${x - w + 22} ${y + h * 0.5} ${x - w} ${y}Z`, k.vv('#FFFDF2', '#F1DDB4'), k.o('#C9A46B', 5)),
      i % 2 ? P(`M${x - w + 12} ${y + h * 0.4}Q${x} ${y + h * 0.4 + 12} ${x + w + 16} ${y + h * 0.4}L${x + w + 12} ${y + h * 0.66}Q${x} ${y + h * 0.66 + 4} ${x - w + 16} ${y + h * 0.66}Z`, '#E2513F', { opacity: 0.85 }) : null,
      P(`M${x - w - 8} ${y}H${x + w + 8}`, null, k.o('#7A4A2C', 11)), P(`M${x - w - 8} ${y}H${x + w + 8}`, null, stroke('#B37A4A', 5)),
    ]),
    g({ transform: 'translate(24 -326)' }, [C(0, -6, 9, null, stroke('#2F6E86', 7)), P('M0 4V44M-14 14H14M-26 28Q-20 48 0 48Q20 48 26 28', null, stroke('#2F6E86', 7))]),
    // casco
    P('M-250-40Q-214 10-190 84H190Q236 60 262-70L200-60Q196-6 150-4H-110Q-160-6-170-40Z', k.v(m, 0.2, 0.3), k.o(m, 7)),
    P('M-196 26H226M-186 54H206', null, stroke(shade(m, 0.28), 6, { opacity: 0.6 })), P('M-170-40Q-160-6-110-4H150Q196-6 200-60', null, stroke('#FFC93C', 8)),
    P('M196-66L212-128H272L262-66Z', k.v('#C9744A'), k.o(m, 6)), R(222, -116, 16, 22, 4, '#FFE39A', k.o(m, 3)), R(246, -116, 16, 22, 4, '#FFE39A', k.o(m, 3)),
    [-120, -60, 0, 60, 120].map((x) => [R(x - 13, 8, 26, 24, 4, '#5A2E1C', k.o('#FFC93C', 4)), C(x, 20, 7, '#3A3550')]),
    P('M-250-40L-330-86', null, k.o('#7A4A2C', 13)), P('M-250-40L-330-86', null, stroke('#B37A4A', 7)), C(-244, -30, 13, '#FFC93C', k.o('#D98A1F', 4)),
  ];
}

export function pinta(k) {
  const { d } = k;
  k.pinta(R(0, 0, 2400, 560, 0, d.lin(['#27B3E6', [0.55, '#8CE3F5'], [1, '#E8FBEF']])));
  k.pinta(k.halo(300, 330, 360, '#FFF7C2', 0.7), k.nube(1220, 150, 1.5), k.nube(1420, 210, 0.9, '#FFFFFF', 0.85), k.nube(330, 380, 0.9, '#FFFFFF', 0.85), k.nube(2060, 120, 1.05, '#FFFFFF', 0.9));
  k.figura([500, 280, 240, 110], [k.nube(620, 340, 0.75, '#FFFFFF', 0.95)], 'cru-cruza', { dur: 110, '--de': '-250%', '--a': '700%', dl: 30 });
  // mar
  k.pinta(R(0, 500, 2400, 420, 0, d.lin(['#1C9CCB', [0.4, '#2FC2CE'], [1, '#8FF0DC']])));
  k.pinta(P('M60 506Q160 430 260 506ZM230 506Q300 456 380 506Z', '#5FB8C9'), P('M100 480Q160 446 214 478', null, stroke('#8FD8DA', 8, { opacity: 0.7 })));
  k.pinta(P('M80 560h90M260 590h140M420 548h70M520 620h110M40 640h120M1080 560h110M1200 600h90M610 560h60M180 700h90M330 670h70', null, stroke('#FFFFFF', 6, { opacity: 0.55 })));
  // galeón
  k.figura([500, 96, 700, 580], [E(860, 632, 270, 22, '#0F6E92', { opacity: 0.35 }), g({ transform: 'translate(850 546) scale(.98)' }, galeon(k))], 'cru-mareja', { dur: 7, origen: '50% 90%' });
  k.figura([866, 116, 100, 56], [P('M870 122Q900 108 924 122T958 120V160Q930 174 906 160T870 164Z', k.v('#E2513F'), k.o('#B3262C', 5)), P(starD(912, 141, 12, 6), '#FFE27A')], 'cru-ondea', { origen: '0 50%' });
  k.pinta(P('M560 648Q700 626 850 642T1160 636L1140 660Q900 676 640 668Z', '#C9FFF2', { opacity: 0.55 }));

  // montaña con la cueva y selva del fondo
  k.pinta(P('M1180 560Q1260 430 1380 420Q1460 300 1600 330Q1740 300 1800 420L1880 640H1180Z', '#6FC7A4'), P('M1700 640Q1740 380 1900 300Q1960 210 2080 230Q2220 200 2290 300Q2400 330 2440 440V760H1700Z', k.v('#8FA3A6', 0.25, 0.2)));
  k.pinta(P('M1900 300Q1960 210 2080 230Q2220 200 2290 300Q2220 268 2150 300Q2080 262 2020 300Q1950 280 1900 300Z', '#57B36B'), P('M1800 500Q1850 460 1890 380M1980 420Q2010 370 2000 320M2330 470Q2300 400 2310 350', null, stroke('#6E8288', 9, { opacity: 0.6 })));
  // cascada
  k.pinta(P('M1884 690L1896 372Q1916 356 1938 372L1962 700Z', d.lin(['#F2FEFF', [1, '#8FE3EE']]), stroke('#6FC3D2', 4, { 'stroke-opacity': 0.5 })), P('M1904 390L1900 680M1918 384V690M1930 396L1942 684', null, stroke('#FFFFFF', 6, { opacity: 0.8 })), P('M1870 372Q1916 334 1960 374', null, stroke('#57B36B', 14)), E(1922, 650, 70, 14, '#8FE3EE', stroke('#FFFFFF', 4)));
  k.figura([1864, 606, 120, 60], [[1890, 640, 15], [1922, 646, 19], [1954, 640, 14]].map(([x, y, r]) => C(x, y, r, '#FFFFFF', { opacity: 0.8 })), 'cru-chorro');
  k.pinta(P('M2060 420l24 22-8 30M2300 380l-16 30 20 24M2200 330l12 26', null, stroke('#6E8288', 6, { opacity: 0.6 })), P('M1740 560q30-20 60 0M2360 540q24-16 50-4', null, stroke('#57B36B', 13)));

  // playa
  const costa = 'M-20 820Q140 748 330 776Q520 806 700 742Q900 668 1080 716Q1240 640 1420 660T1800 650T2420 640V1260H-20Z';
  k.pinta(P(costa, '#CFFFF0', { transform: 'translate(0 -26)', opacity: 0.55 }), P(costa, '#FFFFFF', { transform: 'translate(0 -11)', opacity: 0.85 }), P(costa, d.lin(['#FFF0C2', [0.4, '#F7D792'], [1, '#E0AC62']])));
  k.pinta(P('M1180 720Q1300 650 1440 676T1800 660T2420 650V850Q2200 770 2020 780T1640 760Q1440 740 1320 800Q1220 830 1180 720Z', k.vv('#7ED07A', '#4FAE62'), { opacity: 0.95 }), P('M1500 1240Q1520 1160 1640 1168T1900 1180Q1960 1200 1980 1240Z', '#5DB866', { opacity: 0.9 }));
  k.pinta(P('M100 900q30-14 60 0M540 890q30-14 60 0M420 1200q34-14 68 0M1080 900q30-14 60 0M860 1130q34-14 68 0M1240 1180q30-14 60 0M2120 1190q34-14 68 0M1540 960q30-12 56 0', null, stroke('#D9A45A', 6, { opacity: 0.55 })));
  // plantas del fondo de la selva
  const hoja = (x, y, s, a, c) => P('M0 0Q-46-60 0-150Q46-60 0 0Z', k.v(c, 0.2, 0.22), { transform: `translate(${x} ${y}) rotate(${a}) scale(${s})`, ...k.o(c, 4) });
  k.pinta(palmera(k, 1220, 760, 0.95, { sx: -1 }), palmera(k, 1440, 712, 1.1), palmera(k, 1330, 730, 0.7), palmera(k, 1610, 740, 0.9, { sx: -1 }), palmera(k, 1700, 760, 1.05), palmera(k, 540, 780, 0.9), palmera(k, 1130, 780, 0.7));
  k.pinta([[1290, 790, 0.7, -34], [1290, 790, 0.8, 0], [1290, 790, 0.7, 34], [1560, 776, 0.7, -38], [1560, 776, 0.8, -4], [1560, 776, 0.7, 30], [1500, 1180, 0.8, -40], [1500, 1180, 0.9, 0], [1500, 1180, 0.8, 38]].map(([x, y, s, a], i) => hoja(x, y, s, a, i % 3 === 1 ? '#57B95F' : '#3F9E57')));
  k.pinta(k.flor(1300, 756, 1.1, '#FF6B8A'), k.flor(1572, 744, 1, '#FF8FE0'), k.flor(1512, 1140, 1.1, '#FF9B4A'), loro(k, 1524, 516, 0.9));

  // cueva del tesoro
  const liana = (x, y, l, c) => [P(`M${x} ${y}q-8 ${l * 0.5} 0 ${l}`, null, stroke(shade(c, 0.2), 6)), [0.25, 0.5, 0.75, 1].map((t, i) => P(`M0 0Q${i % 2 ? 18 : -18}-6 ${i % 2 ? 22 : -22} 12Q${i % 2 ? 6 : -6} 14 0 0Z`, c, { transform: `translate(${x - 4} ${f(y + l * t - 6)})` }))];
  k.pinta(k.sombra(2170, 752, 190, 20, 0.25), P('M1996 748Q1980 560 2070 500Q2170 440 2270 500Q2366 566 2350 744Q2170 780 1996 748Z', k.v('#A9B8B6', 0.25, 0.2), k.o('#6E8288', 7)), P('M2060 748Q2050 610 2110 572Q2172 540 2236 572Q2296 614 2286 746Q2170 768 2060 748Z', k.vv('#2A1F3E', '#5A3A2E'), k.o('#4B5A60', 6)));
  k.pinta(P('M1996 640Q1990 560 2070 500Q2170 440 2270 500Q2330 540 2350 640Q2320 590 2290 584Q2250 520 2170 520T2050 590Q2010 600 1996 640Z', k.v('#6CC274'), k.o('#4FAE62', 5)), liana(2082, 560, 70, '#4FAE62'), liana(2130, 526, 46, '#57B96B'), liana(2226, 528, 58, '#4FAE62'), liana(2276, 566, 90, '#57B96B'), k.flor(2110, 520, 0.9, '#FF8FE0'), k.flor(2246, 516, 1, '#FFD166', '#E08A3C'));
  k.pinta(k.halo(2172, 712, 120, '#FFD23F', 0.85), P('M2016 640Q2010 580 2060 540M2296 530Q2336 580 2334 640', null, stroke('#DCE6E2', 8, { opacity: 0.7 })));
  k.pinta(P('M2092 746Q2110 700 2150 708Q2180 684 2214 706Q2248 704 2262 746Z', k.vv('#FFF0A0', '#FFB52E'), k.o('#D98A1F', 4)), [[2120, 726], [2150, 716], [2186, 706], [2220, 722], [2240, 736], [2168, 734], [2204, 738]].map(([x, y]) => E(x, y, 11, 8, '#FFD94F', k.o('#D98A1F', 3))), P('M2134 712L2146 694L2162 700L2166 716Z', k.v('#FF5D7A'), k.o('#C2245A', 3.5)), P('M2228 706L2240 692L2252 704L2242 720Z', k.v('#46D3C0'), k.o('#1E8F86', 3.5)));
  k.pinta(P('M2160 686V668L2170 678L2180 660L2190 678L2200 668V686Z', k.v('#FFD94F'), k.o('#D98A1F', 4)));
  k.figura([2100, 640, 150, 70], [spark(2120, 690, 15, '#FFFFFF'), spark(2222, 668, 18, '#FFFFFF'), spark(2176, 652, 11, '#FFFFFF')], 'cru-luz', { dur: 2.4 });

  // la senda: arena pisada y la línea roja de trazos del mapa
  const ruta = [[-60, 1120], ...puntos, [2350, 880]];
  k.pinta(k.senda(ruta, [['#C98F48', 80, { transform: 'translate(0 7)', opacity: 0.45 }], ['#D9A45A', 78], ['#FBE5AE', 68]]));
  const pasos = k.along(ruta, 27);
  k.pinta(P(pasos.map((p) => { const [x, y] = k.side(p, p.n % 2 ? 19 : -19); return `M${f(x - 6)} ${f(y)}a6 4 0 1 0 12 0a6 4 0 1 0-12 0`; }).join(''), '#D9A45A', { opacity: 0.75 }));
  k.pinta(P(k.tiles(k.along(ruta, 42).map((p) => [p.x, p.y, p.a, 25, 10]), 5), '#E2402F', stroke('#A8261C', 2.5)));

  // cala: bote, castillo, botella y cangrejo
  k.pinta(k.sombra(120, 934, 110, 14), g({ transform: 'translate(120 930) rotate(-6)' }, [P('M-106-44Q-90 4-60 4H54Q90 4 108-50Q60-34 0-34T-106-44Z', k.v('#46A9C9'), k.o('#2A7592', 6)), P('M-96-26Q0-6 98-32', null, stroke('#FFF3D6', 7)), P('M-50-36L-44-14M10-36L14-12', null, stroke('#8E5E40', 8)), P('M-20-50L74 4', null, k.o('#B37A4A', 9)), P('M-20-50L74 4', null, stroke('#E0B078', 5))]));
  k.pinta(k.sombra(440, 984, 80, 12), P('M372 982V922H386V910H398V922H412V882H424V870H438V882H452V870H466V882H480V982Z', k.v('#F2C983', 0.25, 0.12), k.o('#C98F48', 5)), P('M412 982V956Q426 934 440 956V982Z', '#B37A3C'), P('M445 870V836', null, stroke('#8E5E40', 5)), P('M445 836L470 846L445 856Z', '#FF6B8A', k.o('#D9447E', 3)));
  k.pinta(cangrejo(k, 282, 1160, 0.9), g({ transform: 'translate(600 1180) rotate(-22)' }, [R(-38, -17, 60, 32, 14, k.vv('#CFF5EE', '#7FD6C9'), k.o('#3E9C90', 4)), R(20, -9, 20, 16, 4, k.vv('#CFF5EE', '#7FD6C9'), k.o('#3E9C90', 4)), R(38, -7, 12, 12, 4, '#C98F5A', k.o('#8E5E40', 3)), R(-26, -8, 38, 14, 4, '#FFF3D6', k.o('#C9A46B', 2.5))]));
  k.pinta(P(starD(720, 1190, 25, 13, 5, -70), k.r('#FF9B6A'), k.o('#E2643F', 4)), P(starD(60, 1000, 17, 9, 5, -40), k.r('#FFC96A'), k.o('#E0912F', 3.5)), k.gaviota(960, 830, 0.7), k.gaviota(330, 900, 0.62, { sx: -1 }));
  // tripulación y barriles
  k.pinta(k.sombra(840, 1030, 90, 14), ...[[800, 0], [868, 0], [834, -58]].map(([x, dy]) => g({ transform: `translate(${x} ${1026 + dy})` }, [P('M-30 0Q-40-34-30-66H30Q40-34 30 0Z', k.h('#C28650'), k.o('#8E5E40', 5)), P('M-36-20H36M-36-46H36', null, stroke('#5E6B80', 7)), E(0, -66, 30, 8, '#DDA96E', k.o('#8E5E40', 4))])));
  k.pinta(k.vecino(930, 1190, 1.05, { ropa: '#FFFFFF', piel: '#F2C09A', pelo: '#E2743C', brazo: 'sube', mood: 'happy', gorro: [P('M-30-82Q-28-106 0-106Q28-106 30-82Z', k.v('#E2402F'), k.o('#A8261C', 4)), P('M-28-84Q-46-78-44-62L-30-76Z', k.v('#E2402F'), k.o('#A8261C', 3.5)), C(-10, -94, 3.5, '#FFFFFF'), C(6, -97, 3.5, '#FFFFFF'), C(18, -90, 3.5, '#FFFFFF')], extra: P('M-22-30H22M-24-18H24', null, stroke('#3F7FE0', 6)) }));
  k.pinta(k.sombra(1480, 1010, 70, 12), g({ transform: 'translate(1480 1006)' }, [P('M-64-10L-46-62L6-46L58-64L66-8L8 8Z', k.v('#FFF0C9'), k.o('#C98F48', 5)), P('M-20-54L-14-2M32-54L40 0', null, stroke('#E0B878', 3)), P('M-46-26Q-26-46-8-26T30-28', null, stroke('#E2402F', 5, { 'stroke-dasharray': '9 9' })), P('M36-40L52-24M52-40L36-24', null, stroke('#E2402F', 6))]));
  k.pinta(k.mata(1790, 860, 0.8, '#4FAE62', { flores: ['#FF6B8A', '#FFD166'] }), k.piedra(2050, 770, 60, '#A9B8B6'), k.piedra(2360, 1070, 74, '#A9B8B6'));
  // cofre y capitana cerca de la cueva
  k.pinta(k.vecino(2140, 1010, 1.08, { ropa: '#7A4FBF', piel: '#A9714B', pelo: '#2B1F2B', melena: true, brazo: 'sube', gorro: [P('M-44-84Q-30-104-26-116Q0-130 26-116Q30-104 44-84Q0-98-44-84Z', k.v('#3A3550'), k.o('#2A2440', 4)), P('M-42-85Q0-99 42-85', null, stroke('#FFC93C', 4)), P(starD(0, -106, 8, 4), '#FFE27A')], extra: P('M-22-24H22', null, stroke('#FFC93C', 6)) }), loro(k, 2098, 962, 0.44));
  k.pinta(g({ transform: 'translate(-60 40)' }, [P('M2262 1090L2306 1134M2306 1090L2262 1134', null, k.o('#E2402F', 21)), P('M2262 1090L2306 1134M2306 1090L2262 1134', null, stroke('#F0564A', 13)), P('M2348 1140L2336 1060', null, k.o('#8E5E40', 11)), P('M2348 1140L2336 1060', null, stroke('#C98F5A', 6)), P('M2324 1062L2350 1058L2346 1020Q2330 1004 2318 1024Z', k.v('#9AA7C0'), k.o('#5E6B80', 4))]));

  // primer plano: hojas grandes y rocas
  k.pinta([[-10, 1270, 1.5, 18, '#2F8A55'], [60, 1290, 1.3, 40, '#3F9E57'], [-30, 1290, 1.2, -10, '#3F9E57'], [2400, 1280, 1.6, -20, '#2F8A55'], [2340, 1290, 1.3, -44, '#3F9E57'], [2430, 1290, 1.3, 8, '#3F9E57']].map(([x, y, s, a, c]) => hoja(x, y, s, a, c)));
  k.pinta(k.piedra(1330, 1244, 130, '#8FA3A6'), k.piedra(1420, 1250, 90, '#A9B8B6'), cangrejo(k, 1336, 1184, 0.62));
  k.pinta(k.ambiente('#FFFBE0', 0.22, '#0F4A5C', 0.22));
}

export function tarjeta(k) {
  const { d } = k;
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#27B3E6', [0.5, '#A9ECF7'], [1, '#E8FBEF']])), k.halo(40, 70, 110, '#FFF7C2', 0.9), k.nube(74, 70, 0.4), k.nube(262, 110, 0.32), R(0, 226, 300, 90, 0, d.lin(['#1C9CCB', [0.6, '#2FC2CE'], [1, '#8FF0DC']])), P('M10 246h40M230 240h44M20 268h30M250 262h30', null, stroke('#FFFFFF', 4, { opacity: 0.6 })));
  k.pinta(g({ transform: 'translate(152 230) scale(.41)' }, galeon(k)), P('M20 262Q150 246 280 260L270 270Q140 262 30 272Z', '#C9FFF2', { opacity: 0.7 }), P('M-10 316Q70 272 170 292T310 276V390H-10Z', '#FFFFFF', { transform: 'translate(0 -7)' }), P('M-10 316Q70 272 170 292T310 276V390H-10Z', k.vv('#FFF0C2', '#E8B96E')));
  k.pinta(palmera(k, 268, 330, 0.72, { sx: -1 }), P('M-6 362Q70 312 140 340T226 344', null, stroke('#E2402F', 7, { 'stroke-dasharray': '13 12' })), P('M222 332L244 354M244 332L222 354', null, k.o('#E2402F', 13)), P('M222 332L244 354M244 332L222 354', null, stroke('#F0564A', 8)), cangrejo(k, 66, 366, 0.5));
}
