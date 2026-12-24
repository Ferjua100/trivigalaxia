// Mapa 10 · El jardín secreto. A la altura de los bichos: flores gigantes, la verja, el huerto, el estanque y el laberinto de setos.
// La senda son losas entre la hierba, bajo rayos de sol que cruzan las hojas.
import { P, C, E, R, g, stroke, tint, shade, rng, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.jardin;
const V1 = '#5DB85F', V2 = '#3E9A55', V3 = '#2C7D4B';

const tallo = (k, x1, y1, cx, cy, x2, y2, w = 16, c = V2) => [P(`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`, null, k.o(c, w + 9)), P(`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`, null, stroke(c, w)), P(`M${x1 - 3} ${y1}Q${cx - 3} ${cy} ${x2 - 3} ${y2}`, null, stroke(tint(c, 0.4), w * 0.25))];
const hojota = (k, x, y, s, a, c = V1) => g({ transform: `translate(${x} ${y}) rotate(${a}) scale(${s})` }, [P('M0 0Q-54-60-20-150Q-8-176 0-184Q8-176 20-150Q54-60 0 0Z', k.v(c, 0.24, 0.2), k.o(c, 5)), P('M0-8V-160M0-50L-24-82M0-50L24-82M0-92L-20-120M0-92L20-120', null, stroke(tint(c, 0.4), 4.5, { opacity: 0.7 }))]);
/** Margarita gigante (cabeza). */
const margarita = (k, x, y, r, c, centro = '#FFC93C', cara = false) => [
  g({ fill: k.r(c, 0.3, 0.12), ...k.o(c, 5) }, Array.from({ length: 11 }, (_, i) => E(0, 0, r * 0.3, r * 0.62, null, { fill: k.r(c, 0.3, 0.12), transform: `translate(${x} ${y}) rotate(${i * 360 / 11}) translate(0 ${-r * 0.72})` }))),
  C(x, y, r * 0.46, k.r(centro), k.o(centro, 5)), cara ? k.cara(x, y - 2, r / 58) : P(Array.from({ length: 9 }, (_, i) => { const a = i * 40 * Math.PI / 180, q = r * (i % 2 ? 0.28 : 0.16); return `M${f(x + Math.cos(a) * q - 3)} ${f(y + Math.sin(a) * q)}a3 3 0 1 0 6 0a3 3 0 1 0-6 0`; }).join(''), shade(centro, 0.24)),
];
const tulipan = (k, x, y, s, c) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [P('M-46-50Q-60 30 0 40Q60 30 46-50Q26-34 18-14Q10-56 0-76Q-10-56-18-14Q-26-34-46-50Z', k.v(c), k.o(c, 5.5)), P('M-18-14Q-22 16-8 36M18-14Q22 16 8 36', null, stroke(shade(c, 0.24), 5, { opacity: 0.6 })), P('M-38-26Q-42 6-26 22', null, stroke('#FFFFFF', 6, { opacity: 0.5 }))]);
const seta = (k, x, y, s, c) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [k.sombra(0, 2, 50, 10), P('M-20 2Q-14-40-18-66H18Q14-40 20 2Z', k.h('#FFF3DE'), k.o('#C9A27A', 5)), P('M-70-58Q-66-130 0-132T70-58Q0-40-70-58Z', k.r(c), k.o(c, 6)), g({ fill: '#FFFFFF', opacity: 0.92 }, [E(-34, -86, 12, 10), E(6, -106, 15, 11), E(40, -80, 11, 9), E(0, -68, 9, 6)]), k.cara(0, -30, 0.66)]);
const mariquita = (k, x, y, s, a = 0) => g({ transform: `translate(${x} ${y}) rotate(${a}) scale(${s})` }, [P('M-20 0L-28 10M0 2V12M20 0L28 10', null, stroke('#2A2350', 5)), C(32, -16, 14, k.r('#3A3550'), k.o('#1E1A30', 4)), P('M38-28Q42-42 52-42M32-30Q30-44 38-50', null, stroke('#2A2350', 3.5)), C(37, -19, 4, '#FFFFFF'), C(38, -19, 2, '#2A2350'), P('M-34-2Q-34-40 0-42T34-2Q0 8-34-2Z', k.r('#F0473F'), k.o('#A8261C', 5)), P('M0-42V4', null, stroke('#7A1F1A', 4)), C(-17, -22, 6, '#2A2350'), C(15, -26, 6, '#2A2350'), C(-14, -6, 5, '#2A2350'), C(18, -9, 5, '#2A2350')]);
const caracol = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [k.sombra(6, 3, 74, 9), P('M-66 0Q-60-16-20-14H50Q66-16 66-52Q66-72 84-72T100-50Q98 0 60 0Z', k.v('#F2D29A'), k.o('#B98A4A', 5)), P('M78-70L70-98M92-70L100-96', null, k.o('#F2D29A', 6)), C(70, -100, 7, '#FFFFFF', k.o('#B98A4A', 3.5)), C(101, -98, 7, '#FFFFFF', k.o('#B98A4A', 3.5)), C(71, -100, 3.2, '#2A2350'), C(102, -98, 3.2, '#2A2350'), P('M76-46Q84-38 94-46', null, stroke('#7A5A2A', 3.5)), C(-4, -48, 42, k.r('#C77BD9'), k.o('#8E4AA8', 5.5)), P('M-4-48Q8-60 16-46Q18-24-6-22Q-34-26-32-54Q-26-80 2-78', null, stroke('#8E4AA8', 6.5))]);

export function pinta(k) {
  const { d } = k, q = rng('jardin');
  // luz filtrada entre hojas
  k.pinta(R(0, 0, 2400, 900, 0, d.lin(['#CFF0B4', [0.4, '#A9E0A0'], [0.8, '#6FC48A'], [1, '#4FA873']])));
  k.pinta(k.halo(760, 180, 560, '#FFFBD0', 0.95), Array.from({ length: 22 }, () => C(q.r(0, 2400), q.r(40, 560), q.r(18, 60), '#FFFFFF', { opacity: q.r(0.08, 0.22) })));
  // follaje lejano desenfocado de color
  k.pinta(P('M0 620Q100 380 260 470Q360 340 520 450Q640 350 760 470Q900 390 1020 480Q1180 360 1320 470Q1460 370 1620 460Q1760 350 1900 460Q2060 360 2200 450Q2320 380 2400 440V900H0Z', '#7FCB8E', { opacity: 0.75 }), P('M0 700Q160 520 320 600Q460 500 620 600Q800 530 960 610Q1120 520 1300 610Q1500 520 1680 600Q1860 520 2040 600Q2240 520 2400 590V900H0Z', '#57B274', { opacity: 0.85 }));
  // muro de ladrillo con hiedra y verja abierta
  k.pinta(R(-20, 380, 560, 360, 0, k.vv('#D9977A', '#B4684E'), k.o('#8E4A34', 6)), P(Array.from({ length: 45 }, (_, i) => { const r = Math.floor(i / 6), x = (i % 6) * 100 - 20 + (r % 2) * 50; return `M${x} ${392 + r * 44}h${Math.max(0, Math.min(88, 534 - x))}v34H${x}Z`; }).join(''), '#C98066', { opacity: 0.6 }));
  k.pinta(P('M150 744V470Q150 330 276 330T402 470V744Z', d.lin(['#F2FFD0', [1, '#8FDB8F']]), k.o('#7A6A8E', 20)), P('M150 744V470Q150 330 276 330T402 470V744Z', null, stroke('#B9ACCB', 11)), P('M200 730Q250 600 300 560Q320 640 380 730Z', '#C9E8A0', { opacity: 0.7 }));
  const reja = (x, s) => [P(`M${x} 742V440Q${x + s * 40} 380 ${x + s * 96} 402V742`, null, k.o('#3F6F6A', 10)), P([0.25, 0.5, 0.75].map((t) => `M${x + s * 96 * t} 742V${430 - t * 40}`).join('') + `M${x} 560H${x + s * 96}M${x} 690H${x + s * 96}`, null, k.o('#3F6F6A', 7)), C(x + s * 48, 620, 22, null, stroke('#3F6F6A', 7)), P(`M${x + s * 48} 598q${s * 18} 22 0 44q${s * -18}-22 0-44`, null, stroke('#3F6F6A', 5))];
  k.pinta(reja(162, 1));
  const hiedra = (x, y, n, w, h, sd) => { const r = rng(sd); return Array.from({ length: n }, () => P('M0 0Q-16-6-13-20Q-4-15 0-26Q4-15 13-20Q16-6 0 0Z', r.pick([V1, V2, '#7BCB6A', V3]), { transform: `translate(${f(x + r.r(0, w))} ${f(y + r.r(0, h))}) rotate(${r.i(-90, 200)}) scale(${f(r.r(0.9, 1.5))})`, stroke: '#24603C', 'stroke-width': 2.5 })); };
  k.pinta(hiedra(-10, 380, 50, 140, 260, 'h1'), hiedra(410, 372, 40, 130, 210, 'h2'), hiedra(130, 316, 34, 290, 40, 'h3'), k.flor(60, 470, 1.4, '#FF8FB1'), k.flor(110, 400, 1.2, '#FFFFFF'), k.flor(470, 430, 1.4, '#FF8FB1'), k.flor(200, 336, 1.1, '#FFFFFF'), k.flor(356, 340, 1.2, '#FF8FB1'));

  // laberinto de setos, en alto a la derecha
  k.pinta(P('M1820 700L1960 440H2440V760H1800Z', k.vv('#A9DD8A', '#7CC46E')));
  const seto = (x, y, w, h = 58) => [R(x, y - h, w, h, 8, k.v(V2, 0.24, 0.26), k.o(V3, 5)), R(x + 4, y - h + 3, w - 8, 16, 8, tint(V2, 0.32)), P(Array.from({ length: Math.floor(w / 34) }, (_, i) => `M${x + 12 + i * 34} ${y - 26 + (i % 2) * 8}q8-9 16 0`).join(''), null, stroke(V3, 4, { opacity: 0.6 }))];
  k.pinta(seto(1984, 500, 416, 44), seto(1964, 566, 90, 50), seto(2110, 560, 130, 48), seto(2300, 566, 120, 50), seto(1920, 640, 200, 56), seto(2180, 634, 100, 54), seto(2340, 640, 90, 56), seto(1880, 724, 110, 62), seto(2060, 720, 210, 62), seto(2330, 724, 110, 62));
  k.pinta(P('M2262 474V396', null, k.o('#8E5E40', 7)));
  k.figura([2260, 388, 70, 46], [P('M2262 392H2320L2306 408L2320 424H2262Z', k.v('#FF6B8A'), k.o('#D9447E', 4))], 'cru-ondea', { origen: '0 50%' });

  // suelo de hierba
  k.pinta(P('M0 730Q500 690 1100 730T2400 740V1240H0Z', d.lin(['#8FD67A', [0.35, '#5DB865'], [1, '#2F8050']])));
  for (const [x, y, rx, ry, s] of [[300, 1080, 260, 80, 2], [980, 1150, 260, 70, 5], [1720, 1130, 260, 80, 7], [2200, 960, 180, 60, 8]]) k.pinta(P(k.spot(x, y, rx, ry, s), '#8FD67A', { opacity: 0.4 }));

  // ── huerto: verduras gigantes y regadera ──
  k.pinta(P('M600 800Q620 740 700 744H1080Q1130 750 1130 800Q1120 830 860 834T600 800Z', k.vv('#A8703F', '#7A4A2C'), k.o('#5E3A22', 5)), P('M640 780q120-20 220-6M700 812q160-20 360-4', null, stroke('#5E3A22', 6, { opacity: 0.4 })));
  k.pinta([[656, 0.8], [760, 1]].map(([x, s]) => g({ transform: `translate(${x} 780) scale(${s})` }, [hojota(k, -4, -36, 0.62, -34), hojota(k, 4, -36, 0.7, 4), hojota(k, 8, -34, 0.62, 38), P('M-38-20Q-44-52 0-52T38-20Q34 12 0 14T-38-20Z', k.v('#F2853C'), k.o('#B9501E', 6)), P('M-26-30h18M8-22h20M-16-8h16', null, stroke('#B9501E', 5, { opacity: 0.7 }))])));
  k.pinta(g({ transform: 'translate(890 786)' }, [P('M-70 0Q-86-50-46-70Q-30-96 0-92Q34-98 50-70Q86-48 70 0Q0 20-70 0Z', k.r('#8FD67A'), k.o(V3, 6)), P('M-46-66Q-30-30-40 4M0-90V6M50-68Q32-30 42 2M-66-24Q-40-34-34-10M66-26Q42-34 36-12', null, stroke('#D9F5B8', 6)), k.cara(0, -28, 1.2, { mood: 'happy' })]));
  k.pinta(tallo(k, 1050, 790, 1010, 560, 1060, 410, 15), hojota(k, 1030, 660, 0.66, -66), hojota(k, 1032, 590, 0.62, 60, V2), [[1010, 520], [1078, 480], [1022, 430]].map(([x, y]) => [C(x, y, 27, k.r('#F0473F'), k.o('#A8261C', 5)), P(`M${x - 16} ${y - 20}L${x} ${y - 14}L${x + 16} ${y - 20}M${x} ${y - 14}V${y - 34}`, null, stroke(V3, 7)), P(`M${x - 13} ${y - 4}Q${x - 11} ${y - 13} ${x - 3} ${y - 15}`, null, stroke('#FFFFFF', 5, { opacity: 0.8 }))]));
  // regadera enorme volcada sobre el huerto
  k.figura([560, 380, 330, 260], [g({ transform: 'translate(700 520) rotate(-14)' }, [P('M60-50Q120-80 120-10T66 40', null, k.o('#3F86A8', 18)), P('M60-50Q120-80 120-10T66 40', null, stroke('#5FB0CC', 10)), P('M-56 40L-128-36L-108-52L-52-6Z', k.v('#5FB0CC'), k.o('#3F86A8', 6)), P('M-136-24L-146-52L-96-78L-92-46Z', k.v('#F2C860'), k.o('#A8741C', 5)), P('M-58-62H66L72 62H-60Z', k.h('#5FB0CC'), k.o('#3F86A8', 7)), E(4, -62, 62, 14, k.v('#8FD3E8'), k.o('#3F86A8', 6)), k.flor(6, 2, 1.8, '#FFFFFF')])], 'cru-mece', { origen: '60% 60%', dur: 6 });
  k.figura([540, 490, 90, 250], [[562, 520], [580, 560], [556, 600], [590, 640], [566, 690], [604, 580], [612, 700]].map(([x, y]) => P(`M${x} ${y}q-7 14 0 19q7-5 0-19Z`, '#7FD6F2', stroke('#3F9EC4', 2.5))), 'cru-gotas', { dur: 1.5 });
  // pala clavada en la tierra
  k.pinta(g({ transform: 'translate(966 792) rotate(7)' }, [P('M0-150V-30', null, k.o('#8E5E40', 14)), P('M0-150V-30', null, stroke('#C98F5A', 8)), P('M-20-152H20', null, k.o('#E2513F', 15)), P('M-20-152H20', null, stroke('#F0705C', 9)), P('M-26-50H26V-14Q24 6 0 8Q-24 6-26-14Z', k.v('#C3CDE4'), k.o('#6E7A9C', 5))]));

  // ── estanque ──
  k.pinta(P(k.spot(1470, 850, 270, 92, 11, 0.08), '#2A6E62', { transform: 'translate(0 12)' }), P(k.spot(1470, 850, 270, 92, 11, 0.08), d.lin(['#BFF2EA', [0.4, '#5FC4CC'], [1, '#2F86A0']]), stroke('#DDF5C9', 9)));
  k.pinta(P('M1300 850h60M1420 890h70M1560 830h70M1480 800h50M1380 920h50', null, stroke('#FFFFFF', 5, { opacity: 0.6 })), [[1330, 880, 44], [1590, 868, 52], [1420, 826, 34]].map(([x, y, r]) => P(`M${x} ${y}L${x + r} ${y - r * 0.24}A${r} ${r * 0.44} 0 1 1 ${x + r * 0.66} ${y - r * 0.38}Z`, k.v('#6FCB6A'), k.o(V3, 4.5))));
  k.pinta(g({ transform: 'translate(1420 818)' }, [g({ ...k.o('#F29AC4', 4) }, [-52, -26, 26, 52, 0].map((a) => P('M0 0Q-15-24 0-46Q15-24 0 0Z', k.v('#FFC2DE'), { transform: `rotate(${a})` }))), C(0, -4, 7, '#FFD94F')]));
  k.figura([1530, 770, 120, 104], [g({ transform: 'translate(1590 862)' }, [P('M-44 0Q-56-34-30-44Q0-58 30-44Q56-34 44 0Q0 12-44 0Z', k.r('#7BCB5E'), k.o('#3F8A3C', 5)), C(-20, -52, 15, k.r('#7BCB5E'), k.o('#3F8A3C', 5)), C(20, -52, 15, k.r('#7BCB5E'), k.o('#3F8A3C', 5)), C(-20, -54, 9, '#FFFFFF'), C(20, -54, 9, '#FFFFFF'), C(-18, -54, 4.6, '#2A2350'), C(22, -54, 4.6, '#2A2350'), P('M-24-24Q0-6 24-24', null, stroke('#2F6A2C', 5)), E(-32, -24, 7, 4.5, '#FF9EB0', { opacity: 0.8 }), E(32, -24, 7, 4.5, '#FF9EB0', { opacity: 0.8 }), E(0, -4, 24, 9, '#DDF5B0')])], 'cru-salta', { dur: 4 });
  k.pinta(tallo(k, 1250, 830, 1230, 600, 1270, 440, 9), tallo(k, 1290, 840, 1300, 640, 1310, 500, 9), R(1258, 380, 24, 84, 12, k.h('#A8623C'), k.o('#6B3A22', 5)), R(1299, 440, 22, 76, 11, k.h('#A8623C'), k.o('#6B3A22', 5)), hojota(k, 1240, 830, 1.05, -22, V2), hojota(k, 1310, 836, 0.9, 22, V2));
  // libélula
  k.figura([1420, 560, 190, 120], [g({ transform: 'translate(1510 620) rotate(-12)' }, [g({ fill: '#E4FBFF', opacity: 0.8, ...stroke('#6FB9D0', 3) }, [E(-14, -26, 13, 36, null, { fill: '#E4FBFF', transform: 'rotate(-34 -14 -26)' }), E(18, -28, 13, 38, null, { fill: '#E4FBFF', transform: 'rotate(18 18 -28)' })]), P('M-76 2Q-20-8 24 0', null, k.o('#46B9A8', 13)), P('M-76 2Q-20-8 24 0', null, stroke('#5FD6C4', 7)), C(32, 0, 14, k.r('#5FD6C4'), k.o('#2A8276', 4)), C(38, -4, 4, '#2A2350')])], 'cru-pasea', { dur: 14, '--a': '70%' });

  // flores gigantes que enmarcan
  k.pinta(tallo(k, 590, 860, 560, 560, 566, 330, 20), hojota(k, 570, 760, 0.94, -52), hojota(k, 574, 660, 0.9, 48, V2), margarita(k, 566, 300, 106, '#FF8FB1', '#FFC93C', true));
  k.pinta(tallo(k, 1200, 830, 1200, 500, 1160, 270, 17), hojota(k, 1196, 640, 0.8, -58, V2), hojota(k, 1190, 560, 0.76, 56));
  k.pinta(tulipan(k, 1158, 262, 1.36, '#F2B632'));
  k.pinta(tallo(k, 1760, 800, 1790, 500, 1750, 240, 20), hojota(k, 1770, 640, 0.95, 52), hojota(k, 1768, 520, 0.86, -56, V2), margarita(k, 1748, 222, 98, '#FFFFFF', '#FFB52E', true));
  k.pinta(tallo(k, 1660, 790, 1690, 620, 1660, 440, 14), hojota(k, 1666, 640, 0.62, -50), tulipan(k, 1660, 424, 1.02, '#E2563F'));

  // la senda: losas sobre tierra clara
  const ruta = [[-60, 1130], ...puntos, [2460, 930]];
  k.pinta(k.senda(ruta, [['#1F5E3C', 98, { transform: 'translate(0 8)', opacity: 0.35 }], ['#B98F5E', 88], ['#E3C596', 78]]));
  const losa = k.along(ruta, 47);
  k.pinta(losa.map((p) => { const r = rng(`l${p.n}`), [x, y] = k.side(p, r.r(-9, 9)); return [P(k.spot(x, y + 6, 26, 21, p.n + 40, 0.14), '#7A6F8E', { opacity: 0.55 }), P(k.spot(x, y, 26, 21, p.n + 40, 0.14), k.r(['#D3CBE0', '#C4BCD6', '#DDD6E6'][p.n % 3], 0.3, 0.16), stroke('#8E83A6', 3.5))]; }));

  // bichos y cosas entre curvas
  k.pinta(seta(k, 360, 1120, 1.1, '#F0473F'), seta(k, 280, 1150, 0.72, '#F2A632'), caracol(k, 130, 900, 0.86), mariquita(k, 640, 1010, 1.1, -8));
  k.pinta(hojota(k, 640, 1200, 0.7, -36), hojota(k, 660, 1206, 0.8, 10), hojota(k, 690, 1202, 0.66, 48, V2), k.flor(960, 1010, 2.2, '#8FA9F2', '#FFE27A'), k.flor(1030, 1050, 1.7, '#FF8FB1'), k.flor(930, 1080, 1.6, '#FFFFFF', '#FFB52E'));
  k.pinta(P('M940 1180Q954 1150 980 1168T1020 1160T1062 1170T1100 1150', null, k.o('#8FCB5E', 27)), P('M940 1180Q954 1150 980 1168T1020 1160T1062 1170T1100 1150', null, stroke('#A9DE78', 19)), P('M958 1158v22M990 1160v20M1022 1150v22M1054 1158v22', null, stroke('#6FAE48', 5)), C(1108, 1138, 23, k.r('#A9DE78'), k.o('#6FAE48', 5)), k.cara(1110, 1138, 0.9), P('M1100 1118Q1094 1100 1082 1100M1116 1116Q1120 1098 1132 1100', null, stroke('#6FAE48', 4.5)));
  k.pinta(seta(k, 1300, 1180, 0.8, '#C77BD9'), mariquita(k, 1470, 1000, 0.9, 6), k.flor(1560, 1180, 2.1, '#FFD166', '#E2743C'), k.flor(1620, 1210, 1.6, '#FF8FB1'));
  k.pinta(g({ transform: 'translate(1900 1040)' }, [k.sombra(0, 4, 76, 12), P('M-60 0Q-74-54-24-62Q36-70 50-24Q54 0 40 2Z', k.r('#A8805E'), k.o('#6B4A34', 5)), P('M-52-22l-18-14M-46-42l-14-18M-28-56l-6-20M-6-62l2-20M16-60l10-18M34-48l16-14', null, stroke('#6B4A34', 7)), P('M26-6Q30-46 62-40Q88-34 98-14Q84 2 40 2Q26 2 26-6Z', k.r('#F2D9B8'), k.o('#6B4A34', 5)), C(98, -15, 7, '#3A2A3E'), C(64, -24, 5, '#2A2350'), E(56, -12, 7, 4.5, '#FF9EB0', { opacity: 0.8 })]));
  k.pinta(k.sombra(2180, 1010, 70, 12), P('M2136 1010L2144 950H2216L2224 1010Z', k.v('#D9804E'), k.o('#A8502A', 6)), R(2130, 934, 100, 22, 6, k.v('#E8976A'), k.o('#A8502A', 5)), P('M2180 934Q2176 900 2160 884M2180 934Q2186 890 2206 876', null, stroke(V2, 8)), hojota(k, 2162, 888, 0.3, -40), hojota(k, 2204, 880, 0.34, 40), k.cara(2180, 984, 0.9, { mood: 'happy' }));

  // mariposas y rayos de sol
  const mari = (x, y, c) => [P(`M${x} ${y}Q${x - 34} ${y - 40} ${x - 40} ${y - 8}Q${x - 38} ${y + 10} ${x} ${y}Q${x - 28} ${y + 34} ${x - 10} ${y + 32}Q${x} ${y + 26} ${x} ${y}Q${x + 34} ${y - 40} ${x + 40} ${y - 8}Q${x + 38} ${y + 10} ${x} ${y}Q${x + 28} ${y + 34} ${x + 10} ${y + 32}Q${x} ${y + 26} ${x} ${y}Z`, k.v(c), k.o(c, 4)), C(x - 24, y - 12, 5, '#FFFFFF', { opacity: 0.8 }), C(x + 24, y - 12, 5, '#FFFFFF', { opacity: 0.8 }), P(`M${x} ${y - 12}V${y + 20}`, null, stroke('#4A3550', 6))];
  k.figura([850, 300, 110, 100], mari(904, 350, '#FF9B4A'), 'cru-aletea', { dur: 3.6 }); k.figura([1890, 330, 110, 100], mari(1944, 380, '#8FA9F2'), 'cru-aletea', { dur: 4.4, dl: 1 }); k.figura([420, 740, 110, 100], mari(474, 790, '#C77BD9'), 'cru-aletea', { dur: 4, dl: 2 });
  k.pinta(g({ opacity: 0.55 }, [[620, 760, 300, 520], [800, 900, 640, 880], [960, 1030, 1020, 1200]].map(([a, b, c, e]) => P(`M${a} -20H${b}L${e} 1100H${c}Z`, d.lin([[0, '#FFFBD0', 0.4], [1, '#FFFBD0', 0]])))));
  k.figura([500, 500, 900, 500], Array.from({ length: 14 }, () => C(q.r(520, 1380), q.r(520, 980), q.r(3, 6), '#FFFBD0', { opacity: 0.85 })), 'cru-flota', { dur: 9 });
  // primer plano
  k.pinta(hojota(k, 40, 1300, 1.5, -28, V3), hojota(k, 110, 1310, 1.4, 16, V2), hojota(k, -10, 1290, 1.3, 6, V3), hojota(k, 2380, 1310, 1.7, 14, V3), hojota(k, 2300, 1310, 1.4, -26, V2), hojota(k, 2440, 1290, 1.3, -10, V3), Array.from({ length: 26 }, (_, i) => k.hierba(q.r(0, 2400), 1246, q.r(1.4, 2.6), i % 2 ? V3 : V2)), mariquita(k, 2270, 1160, 0.8, -30));
  k.pinta(k.ambiente('#FFFBD0', 0.2, '#0C3A28', 0.36));
}

export function tarjeta(k) {
  const { d } = k, r = rng('j-t');
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#D9F5BC', [0.5, '#8FD68F'], [1, '#4FA873']])), k.halo(60, 60, 170, '#FFFBD0', 0.95), P('M0 210Q60 150 130 190T300 170V300H0Z', '#57B274', { opacity: 0.8 }));
  k.pinta(P('M70 300V150Q70 66 150 66T230 150V300Z', d.lin(['#F7FFDC', [1, '#9FE09A']]), k.o('#7A6A8E', 15)), P('M70 300V150Q70 66 150 66T230 150V300Z', null, stroke('#B9ACCB', 8)), P('M112 300Q130 240 150 226Q170 250 196 300Z', '#E3C596'));
  k.pinta(P('M80 298V146Q104 104 144 112V298M224 298V146Q200 104 188 108V298', null, k.o('#3F6F6A', 7)), P('M96 298V128M112 298V118M128 298V112M80 190H144M80 262H144M206 298V118M188 190H224M188 262H224', null, stroke('#3F6F6A', 5)));
  k.pinta(P('M0 296Q150 280 300 296V380H0Z', k.vv('#8FD67A', '#2F8050')), P('M100 392Q130 330 150 296Q180 330 216 392Z', k.v('#E3C596'), k.o('#B98F5E', 4)), [[152, 320, 15], [146, 346, 19], [164, 372, 23]].map(([x, y, q], i) => P(k.spot(x, y, q, q * 0.62, i + 3), k.r('#D3CBE0'), stroke('#8E83A6', 3))));
  k.pinta(Array.from({ length: 40 }, () => { const a = r.r(Math.PI, 2 * Math.PI), R0 = r.r(80, 98); return P('M0 0Q-16-6-13-20Q-4-15 0-26Q4-15 13-20Q16-6 0 0Z', r.pick([V1, V2, '#7BCB6A', V3]), { transform: `translate(${f(150 + Math.cos(a) * R0)} ${f(148 + Math.sin(a) * R0)}) rotate(${r.i(0, 360)}) scale(${f(r.r(0.6, 1))})`, stroke: '#24603C', 'stroke-width': 2.5 }); }));
  k.pinta(tallo(k, 36, 380, 30, 260, 44, 190, 9), hojota(k, 34, 320, 0.4, 50), margarita(k, 46, 176, 50, '#FF8FB1', '#FFC93C', true), seta(k, 254, 366, 0.72, '#F0473F'), mariquita(k, 86, 358, 0.7, -6), k.flor(210, 70, 1, '#FFFFFF'), k.flor(92, 84, 0.9, '#FF8FB1'));
}
