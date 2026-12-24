// Mapa 6 · El Gran Hotel. El gran vestíbulo verde y dorado, de la puerta giratoria al comedor. La senda es la alfombra roja.
import { P, C, E, R, g, stroke, tint, shade, spark, starD, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.hotel;
const ORO = '#E9B949', ORO_O = '#A8741C', VERDE = '#2F8F78', MARFIL = '#FFF4DE';

const columna = (k, x, y1, y2, w = 58) => [k.sombra(x, y2 + 4, w * 0.9, 10, 0.25), R(x - w / 2, y1, w, y2 - y1, 4, k.h(MARFIL, 0.2, 0.2), k.o('#C9A46B', 5)), P(`M${x - w * 0.24} ${y1 + 40}V${y2 - 40}M${x} ${y1 + 40}V${y2 - 40}M${x + w * 0.24} ${y1 + 40}V${y2 - 40}`, null, stroke('#D9BE8E', 5, { opacity: 0.7 })), R(x - w * 0.72, y1 - 6, w * 1.44, 24, 5, k.v(ORO), k.o(ORO_O, 4)), P(`M${x - w * 0.56} ${y1 + 18}Q${x - w * 0.8} ${y1 + 44} ${x - w * 0.5} ${y1 + 48}M${x + w * 0.56} ${y1 + 18}Q${x + w * 0.8} ${y1 + 44} ${x + w * 0.5} ${y1 + 48}`, null, stroke(ORO, 8)), R(x - w * 0.72, y2 - 26, w * 1.44, 28, 5, k.v(ORO), k.o(ORO_O, 4))];
const maleta = (k, x, y, w, h, c, { asa = true, pegatina } = {}) => [asa ? P(`M${x + w * 0.36} ${y - h}V${y - h - 12}Q${x + w / 2} ${y - h - 22} ${x + w * 0.64} ${y - h - 12}V${y - h}`, null, k.o('#6B4028', 7)) : null, R(x, y - h, w, h, 9, k.v(c), k.o(c, 5)), R(x + w * 0.16, y - h, 10, h, 2, shade(c, 0.24)), R(x + w * 0.84 - 10, y - h, 10, h, 2, shade(c, 0.24)), pegatina ? [C(x + w * 0.5, y - h * 0.52, Math.min(w, h) * 0.2, pegatina, k.o(pegatina, 2.5)), P(starD(x + w * 0.5, y - h * 0.52, Math.min(w, h) * 0.12, Math.min(w, h) * 0.06), '#FFFFFF')] : null];
const arana = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [
  k.halo(0, 40, 210, '#FFE9A8', 0.7), P('M0-140V0', null, k.o(ORO, 8)), P('M0-140V0', null, stroke(ORO, 4)), C(0, -6, 17, k.r(ORO), k.o(ORO_O, 4)),
  P('M0 0Q-70 70-120 20M0 0Q-40 90-64 50M0 0Q70 70 120 20M0 0Q40 90 64 50M0 0V66', null, k.o(ORO, 11)), P('M0 0Q-70 70-120 20M0 0Q-40 90-64 50M0 0Q70 70 120 20M0 0Q40 90 64 50M0 0V66', null, stroke(ORO, 6)),
  [[-120, 18], [-64, 48], [0, 60], [64, 48], [120, 18]].map(([a, b]) => [R(a - 7, b - 24, 14, 26, 3, '#FFFBEA', k.o('#D9BE8E', 2.5)), P(`M${a} ${b - 48}Q${a + 11} ${b - 32} ${a} ${b - 25}Q${a - 11} ${b - 32} ${a} ${b - 48}Z`, '#FFC93C', stroke('#F08A24', 2.5)), k.halo(a, b - 34, 30, '#FFF3B8', 0.8)]),
  [[-94, 58], [-34, 86], [34, 86], [94, 58], [0, 104]].map(([a, b]) => P(`M${a} ${b}L${a + 8} ${b + 14}L${a} ${b + 30}L${a - 8} ${b + 14}Z`, '#DDF7FF', stroke('#8FC7DB', 2.5))),
]);
const planta = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [k.sombra(0, 2, 50, 10), [-62, -34, 34, 62, 0, -14, 16].map((a, i) => P('M0 0Q-26-60 0-150Q26-60 0 0Z', k.v(i % 2 ? '#3FAE6F' : '#2F8F5C', 0.2, 0.2), { transform: `translate(0 -50) rotate(${a}) scale(${i > 3 ? 1.1 : 0.94})`, ...k.o('#2F8F5C', 4) })), P('M-36-62H36L26 0H-26Z', k.v('#E9F4F2'), k.o('#6FA8A0', 5)), P('M-30-34H30', null, stroke(ORO, 8))]);

export function pinta(k) {
  const { d } = k;
  // fuera: anochecer y fachada; dentro: pared verde con paneles
  k.pinta(R(0, 0, 640, 900, 0, d.lin(['#1F2F6B', [0.5, '#6A4E9E'], [1, '#F59A7A']])), g({ fill: '#FFFFFF', opacity: 0.8 }, [[60, 60], [180, 260], [300, 60], [420, 230], [520, 90], [90, 330], [240, 320]].map(([x, y]) => C(x, y, 2.4))));
  k.pinta(P('M0 760V560H50V500H110V600H170V460H200V430H214V460H246V640H320V540H400V760Z', '#4B3A78', { opacity: 0.8 }), g({ fill: '#FFD98A' }, [[66, 530], [86, 560], [186, 490], [220, 520], [340, 570], [366, 600], [200, 580]].map(([x, y]) => R(x, y, 10, 14, 2))));
  k.pinta(R(600, 0, 1800, 920, 0, d.lin(['#1C5F54', [0.5, VERDE], [1, '#257463']])));
  const pan = []; for (let i = 0; i < 9; i++) pan.push(`M${636 + i * 200} 700h140v170h-140Z`);
  const dam = []; for (let i = 0; i < 23; i++) for (let j = 0; j < 6; j++) dam.push(`M${636 + i * 78 + (j % 2) * 39} ${250 + j * 66}q16 18 0 40q-16-22 0-40Z`);
  k.pinta(P(dam.join(''), '#4FB396', { opacity: 0.3 }), R(600, 668, 1800, 230, 0, k.vv('#24685A', '#1B5145')), P(pan.join(''), null, stroke(ORO, 5, { opacity: 0.6 })), R(600, 656, 1800, 18, 0, k.v(ORO), k.o(ORO_O, 4)));
  // galería del primer piso con puertas numeradas
  k.pinta(R(600, 36, 1800, 190, 0, k.vv('#8E3A4E', '#B25A62')), P(Array.from({ length: 30 }, (_, i) => `M${620 + i * 62} 36V226`).join(''), null, stroke('#7A2F42', 6, { opacity: 0.4 })));
  for (let i = 0; i < 8; i++) { const x = 1010 + i * 176; k.pinta(k.puerta(x, 88, 62, 138, i % 2 ? '#7A4A34' : '#8E5A3E', { pomo: ORO }), R(x + 18, 104, 26, 16, 4, k.v(ORO), k.o(ORO_O, 2.5)), k.halo(x + 104, 118, 44, '#FFE39A', 0.6), P(`M${x + 94} 128L${x + 98} 104H${x + 112}L${x + 116} 128Z`, '#FFF0B8', k.o(ORO, 3.5))); }
  k.pinta(R(600, 0, 1800, 40, 0, k.v(MARFIL), k.o('#C9A46B', 5)), P(Array.from({ length: 36 }, (_, i) => `M${610 + i * 50} 40h30v10h-30Z`).join(''), '#F0DDB4', k.o('#C9A46B', 3)));
  k.pinta(P(Array.from({ length: 47 }, (_, i) => `M${612 + i * 38} 176q9 24 0 48`).join(''), null, stroke(ORO_O, 8)), P(Array.from({ length: 47 }, (_, i) => `M${612 + i * 38} 176q9 24 0 48`).join(''), null, stroke(ORO, 4)), R(600, 162, 1800, 16, 4, k.v('#7A4A34'), k.o('#4E2A1C', 4)), R(600, 222, 1800, 30, 0, k.v(MARFIL), k.o('#C9A46B', 5)), P('M600 246H2400', null, stroke(ORO, 5)));
  k.pinta(k.vecino(1140, 226, 0.92, { ropa: '#FFD166', piel: '#8A5A3C', pelo: '#2B1F2B', brazo: 'sube', mood: 'happy' }), P(Array.from({ length: 4 }, (_, i) => `M${1068 + i * 38} 176q9 24 0 48`).join(''), null, stroke(ORO, 4)), R(1060, 162, 130, 16, 0, k.v('#7A4A34')), P('M1058 162H1192M1058 178H1192', null, stroke('#4E2A1C', 4)));

  // suelo de mármol en damero con perspectiva
  k.pinta(P('M0 896H2400V1240H0Z', d.lin(['#D9E6DA', [1, '#F5F1E2']])));
  const losas = []; const ys = [896, 922, 958, 1008, 1078, 1172, 1300], sx = (i, y) => 1200 + (i * 100) * (0.62 + (y - 896) / 345 * 0.86);
  for (let j = 0; j < 6; j++) for (let i = -24; i < 24; i++) if (((i + j) & 1) === 0) losas.push(`M${f(sx(i, ys[j]))} ${ys[j]}L${f(sx(i + 1, ys[j]))} ${ys[j]}L${f(sx(i + 1, ys[j + 1]))} ${ys[j + 1]}L${f(sx(i, ys[j + 1]))} ${ys[j + 1]}Z`);
  k.pinta(P(losas.join(''), d.lin(['#6FAF9C', [1, '#3F8F7C']]), { opacity: 0.75 }), R(0, 886, 2400, 14, 0, k.v(ORO), k.o(ORO_O, 3)));
  k.pinta(P('M0 900H720V1240H0Z', d.lin([[0, '#6B5796', 0.6], [0.78, '#6B5796', 0.5], [1, '#6B5796', 0]], 0, 0, 1, 0)));

  // ── entrada: puerta giratoria, marquesina, taxi de maletas ──
  k.pinta(R(396, 0, 222, 896, 0, k.v(MARFIL, 0.2, 0.14), k.o('#C9A46B', 6)), k.ventana(470, 120, 76, 130, { luz: true, arco: true }), P('M408 330H606', null, stroke(ORO, 10)));
  k.pinta(P('M418 890V600Q418 500 508 500T598 600V890Z', k.vv('#FFF0B8', '#F5B95E'), k.o(ORO_O, 14)), P('M418 890V600Q418 500 508 500T598 600V890Z', null, stroke(ORO, 7)), P('M508 502V890M418 640H598', null, k.o(ORO_O, 11)), P('M508 502V890M418 640H598', null, stroke(ORO, 5)), P('M440 700L480 660M530 820L580 760', null, stroke('#FFFFFF', 8, { opacity: 0.7 })), R(478, 740, 9, 60, 4, ORO, k.o(ORO_O, 3)), R(528, 740, 9, 60, 4, ORO, k.o(ORO_O, 3)));
  k.pinta(P('M300 470H640L616 400H336Z', k.v('#B8323F'), k.o('#7A1A2A', 6)), Array.from({ length: 9 }, (_, i) => P(`M${302 + i * 37.5} 470h37.500v16a18.750 17 0 0 1-37.500 0Z`, i % 2 ? '#FFF4DE' : '#D9444F', k.o('#7A1A2A', 3.5))), P('M350 414H604', null, stroke('#FF9AA0', 6, { opacity: 0.7 })), [0, 1, 2, 3, 4].map((i) => P(starD(396 + i * 46, 438, 15, 7), '#FFE27A', k.o(ORO_O, 3))), P('M312 486V890', null, k.o(ORO_O, 13)), P('M312 486V890', null, stroke(ORO, 7)));
  k.pinta([0, 1, 2, 3, 4, 5, 6].map((i) => [k.halo(320 + i * 50, 396, 24, '#FFE39A', 0.8), C(320 + i * 50, 396, 7, '#FFF6C9', stroke(ORO_O, 2.5))]));
  k.pinta(planta(k, 372, 906, 0.8), planta(k, 640, 900, 0.7), k.farola(60, 930, 260, { c: '#2F4A5C' }));
  k.pinta(k.vecino(232, 930, 1.14, { ropa: '#B8323F', piel: '#F2C09A', pelo: '#5A3A2A', brazo: 'sube', gorro: [R(-26, -108, 52, 24, 6, k.v('#B8323F'), k.o('#7A1A2A', 4)), P('M-28-86H28', null, stroke(ORO, 6))], extra: [P('M0-46V-10', null, stroke(ORO, 4)), [-40, -28, -16].map((y) => [C(-9, y, 3, ORO), C(9, y, 3, ORO)])] }));
  // carrito de maletas
  // ── recepción ──
  k.pinta(columna(k, 690, 256, 892), columna(k, 1168, 256, 892));
  k.pinta(R(790, 330, 300, 300, 12, k.v('#8E5A3E'), k.o('#4E2A1C', 7)), R(790, 330, 300, 300, 12, null, stroke(ORO, 4, { opacity: 0.6 })));
  const cas = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) cas.push([808 + i * 45, 352 + j * 66]);
  k.pinta(cas.map(([x, y], i) => [R(x, y, 38, 54, 5, '#5E3420', k.o('#4E2A1C', 3)), i % 3 === 0 ? [R(x + 7, y + 20, 24, 30, 2, '#FFFDF4', { transform: `rotate(-6 ${x + 19} ${y + 35})` })] : [C(x + 19, y + 14, 5, null, stroke(ORO, 3)), P(`M${x + 19} ${y + 19}V${y + 40}M${x + 19} ${y + 34}h7`, null, stroke(ORO, 3.5))]]));
  k.pinta(C(940, 288, 38, '#FFFDF4', k.o(ORO_O, 8)), C(940, 288, 38, null, stroke(ORO, 4)), P('M940 288V264M940 288H960', null, stroke('#3A2A2A', 5)));
  k.pinta(k.vecino(916, 812, 1.24, { ropa: '#2F5F8F', piel: '#A9714B', pelo: '#2B1F2B', melena: true, mood: 'happy', brazo: 'sube', extra: P('M-8-50L0-36L8-50Z', '#FFFFFF') }));
  k.pinta(k.sombra(940, 900, 200, 16, 0.3), P('M752 896V772H1128V896Z', k.v('#8E5A3E'), k.o('#4E2A1C', 7)), R(736, 750, 408, 28, 8, k.v(MARFIL), k.o('#C9A46B', 5)), [0, 1, 2, 3].map((i) => R(772 + i * 88, 796, 72, 84, 6, null, stroke(ORO, 5))), P(starD(940, 838, 22, 10), '#FFE27A', k.o(ORO_O, 3)));
  k.pinta(P('M1040 750Q1040 718 1066 718Q1092 718 1092 750Z', k.v(ORO), k.o(ORO_O, 4)), C(1066, 714, 6, ORO, k.o(ORO_O, 3)), R(1030, 744, 72, 10, 5, k.v(ORO), k.o(ORO_O, 3)), R(784, 730, 82, 20, 4, k.v('#B8323F'), k.o('#7A1A2A', 4)), R(790, 724, 70, 10, 3, '#FFFDF4', k.o('#C9A46B', 2.5)));
  k.pinta(k.flor(1118, 716, 1.2, '#FF8FB1'), k.flor(1136, 706, 1.1, '#FFD166', '#E08A3C'), R(1112, 720, 26, 30, 5, k.v('#8FC7E8'), k.o('#4E8FB4', 4)));

  // ── ascensor ──
  k.pinta(columna(k, 1290, 256, 892, 50), columna(k, 1690, 256, 892, 50));
  k.pinta(P('M1366 892V470Q1366 350 1490 350T1614 470V892Z', k.v(ORO, 0.3, 0.2), k.o(ORO_O, 8)), P('M1390 892V478Q1390 374 1490 374T1590 478V892Z', k.vv('#4A2A44', '#7A3A4E'), k.o(ORO_O, 5)));
  k.pinta(P('M1436 326A54 54 0 0 1 1544 326Z', k.v(MARFIL), k.o(ORO_O, 6)), [0, 1, 2, 3, 4].map((i) => { const a = (180 + 22 + i * 34) * Math.PI / 180; return C(1490 + Math.cos(a) * 40, 326 + Math.sin(a) * 40, 4, '#7A1A2A'); }), C(1490, 324, 6, '#B8323F'));
  k.figura([1482, 278, 16, 50], [P('M1490 324L1490 286', null, stroke('#B8323F', 5))], 'cru-barre', { origen: '50% 92%', dur: 6, '--de': '-62deg', '--a': '62deg' });
  k.figura([1400, 500, 180, 330], [R(1408, 520, 164, 300, 8, k.vv('#FFF3C9', '#F5B95E'), k.o('#8E5A3E', 5)), k.vecino(1454, 812, 1.12, { ropa: '#46B9A8', piel: '#F3C7A3', pelo: '#E2A33C', mood: 'happy' }), k.vecino(1528, 812, 0.94, { ropa: '#FF8FB1', piel: '#8A5A3C', pelo: '#2B1F2B', melena: true })], 'cru-ascensor', { dur: 9 });
  k.pinta(P(Array.from({ length: 10 }, (_, i) => `M${1396 + i * 21} 400V890`).join('') + 'M1390 560L1590 760M1590 560L1390 760', null, stroke(ORO, 3.5, { opacity: 0.9 })), P('M1392 846H1588', null, stroke(ORO, 7)));
  k.pinta(R(1636, 600, 24, 54, 8, k.v(MARFIL), k.o(ORO_O, 4)), C(1648, 618, 6, '#FFC93C', k.o(ORO_O, 2.5)), C(1648, 638, 6, '#F0564A', k.o('#7A1A2A', 2.5)));
  k.pinta(k.sombra(1236, 912, 60, 10), maleta(k, 1196, 908, 74, 66, '#E2743C', { pegatina: '#8FE6F0' }), planta(k, 1744, 906, 0.76));

  // ── comedor ──
  k.pinta(P('M1850 660V360Q1850 270 1960 270T2070 360V660ZM2130 660V360Q2130 270 2240 270T2350 360V660Z', d.lin(['#2A3F86', [0.55, '#8E5FAE'], [1, '#FFB07A']]), k.o(ORO_O, 14)), P('M1850 620L1900 560L1950 610L2010 530L2070 600V660H1850ZM2130 600L2190 540L2240 600L2300 550L2350 610V660H2130Z', '#3F3A78'), C(2000, 340, 22, '#FFF6D6'), P('M1850 660V360Q1850 270 1960 270T2070 360V660ZM2130 660V360Q2130 270 2240 270T2350 360V660Z', null, stroke(ORO, 7)), P('M1960 272V660M1850 470H2070M2240 272V660M2130 470H2350', null, stroke(ORO, 6)));
  const cort = (x, s) => P(`M${x} 262H${x + s * 70}Q${x + s * 50} 420 ${x + s * 10} 520Q${x + s * 34} 600 ${x + s * 28} 662H${x - s * 6}Z`, k.v('#C24A56'), k.o('#7A1A2A', 5));
  k.pinta(cort(1836, 1), cort(2084, -1), cort(2116, 1), cort(2364, -1), P('M1826 258H2094M2106 258H2374', null, k.o(ORO_O, 12)), P('M1826 258H2094M2106 258H2374', null, stroke(ORO, 7)), P('M1838 520H1868M2082 520H2052M2118 520H2148M2362 520H2332', null, stroke(ORO, 9)));
  const mesa = (x, y, s, arriba) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [k.sombra(0, 4, 100, 14, 0.3), P('M-92-96Q-108-30-84 0Q-56 10-28 0Q0 10 28 0Q56 10 84 0Q108-30 92-96Z', k.vv('#FFFFFF', '#E3DCEE'), k.o('#B9AECB', 5)), P('M-56-84Q-62-30-54-4M0-80V2M56-84Q62-30 54-4', null, stroke('#C9BFDA', 4)), E(0, -96, 100, 22, k.vv('#FFFFFF', '#F2ECF6'), k.o('#B9AECB', 5)), arriba]);
  k.pinta(mesa(1960, 850, 0.86, [E(-44, -98, 26, 8, '#FFFFFF', k.o(ORO, 3)), P('M-62-104Q-44-128-26-104Z', k.v('#F2B632'), k.o('#C2822A', 3.5)), R(-6, -148, 12, 44, 3, '#FFFBEA', k.o('#D9BE8E', 3)), P('M0-172Q10-158 0-150Q-10-158 0-172Z', '#FFC93C', stroke('#F08A24', 3)), k.halo(0, -160, 40, '#FFE9A8', 0.8), P('M34-102L38-138H62L66-102Z', k.vv('#FFD98A', '#FF9B3C'), k.o('#E08A3C', 3.5)), P('M56-138L66-160', null, stroke('#E2513F', 4))]));
  k.pinta(mesa(2262, 856, 0.9, [E(-40, -98, 28, 9, '#FFFFFF', k.o(ORO, 3)), [0, 1, 2].map((i) => E(-40, -106 - i * 8, 24, 7, k.v('#F2C06A'), k.o('#B4742E', 3))), P('M-60-122Q-40-134-22-120L-26-106Q-34-114-40-104Z', '#B8323F'), E(42, -98, 26, 8, '#FFFFFF', k.o(ORO, 3)), P('M22-104Q24-136 42-136T62-104Z', k.v('#D9DFEC'), k.o('#8E9AB4', 4)), C(42, -139, 5, '#D9DFEC', k.o('#8E9AB4', 3))]));
  // camarero pingüino con bandeja
  k.pinta(g({ transform: 'translate(2116 900)' }, [k.sombra(0, 0, 40, 8), E(-14, -2, 13, 7, '#FFB52E', k.o('#E08A3C', 3)), E(14, -2, 13, 7, '#FFB52E', k.o('#E08A3C', 3)), P('M-40-50Q-42-130 0-132Q42-130 40-50Q38-4 0-4T-40-50Z', k.r('#3E4C78'), k.o('#262F52', 5)), P('M-25-46Q-28-96 0-100Q28-96 25-46Q22-12 0-12T-25-46Z', '#FFFFFF'), k.cara(0, -100, 0.9, { boca: false }), P('M-8-94H8L0-82Z', '#FFB52E', k.o('#E08A3C', 3)), P('M-12-70L0-62L12-70V-52L0-60L-12-52Z', k.v('#B8323F'), k.o('#7A1A2A', 3)), P('M38-74Q60-90 62-118', null, k.o('#3E4C78', 15)), P('M38-74Q60-90 62-118', null, stroke('#4E5E90', 9)), E(66, -124, 36, 8, k.v('#D9DFEC'), k.o('#8E9AB4', 4)), P('M50-128Q50-150 66-150T82-128Z', k.v('#FF8FB1'), k.o('#D9447E', 3.5)), C(66, -154, 6, '#E2402F', k.o('#A8261C', 2.5)), P('M-38-74Q-56-50-46-34', null, k.o('#3E4C78', 14)), P('M-38-74Q-56-50-46-34', null, stroke('#4E5E90', 8))]));

  // lámparas de araña
  k.pinta(arana(k, 1120, 392, 0.72), arana(k, 1744, 392, 0.72));

  // alfombra roja con ribete dorado y varillas
  const ruta = [[-60, 960], ...puntos, [2460, 1050]];
  k.pinta(k.senda(ruta, [['#1B3A34', 96, { transform: 'translate(0 9)', opacity: 0.4 }], [ORO_O, 94], [ORO, 86], ['#8E1F33', 72], ['#C8323F', 66], ['#DE4A54', 40, { transform: 'translate(-2 -4)', opacity: 0.55 }]]));
  k.pinta(P(k.along(ruta, 34).map((p) => { const q = (u, v) => k.side(p, v, u).map(f).join(' '); return `M${q(-9, 0)}L${q(0, -13)}L${q(9, 0)}L${q(0, 13)}Z`; }).join(''), '#F6CF7C', { opacity: 0.55 }), P(k.tiles(k.along(ruta, 17).flatMap((p) => [[...k.side(p, 39.5), p.a, 8, 3], [...k.side(p, -39.5), p.a, 8, 3]]), 0), ORO_O));

  k.pinta(g({ transform: 'translate(492 -34)' }, [k.sombra(110, 1150, 104, 14), P('M30 1130V1000Q30 950 110 950T190 1000V1130', null, k.o(ORO_O, 13)), P('M30 1130V1000Q30 950 110 950T190 1000V1130', null, stroke(ORO, 7)), R(14, 1120, 194, 18, 6, k.v('#B8323F'), k.o('#7A1A2A', 5)), C(40, 1146, 13, '#3A3F55', k.o('#3A3F55', 4)), C(180, 1146, 13, '#3A3F55', k.o('#3A3F55', 4)), maleta(k, 42, 1118, 70, 62, '#46A9C9', { pegatina: '#FFD166' }), maleta(k, 118, 1118, 62, 48, '#F2B632'), maleta(k, 66, 1054, 78, 36, '#8C6BE0', { pegatina: '#FF8FB1' })]));
  // delante: postes con cordón, turistas, perrito y campanilla
  const poste = (x, y) => [k.sombra(x, y + 2, 22, 6), P(`M${x} ${y}V${y - 78}`, null, k.o(ORO_O, 11)), P(`M${x} ${y}V${y - 78}`, null, stroke(ORO, 6)), E(x, y, 19, 6, k.v(ORO), k.o(ORO_O, 4)), C(x, y - 82, 9, k.r(ORO), k.o(ORO_O, 4))];
  k.pinta(P('M640 1112Q700 1172 760 1112M460 1122Q550 1186 640 1112', null, k.o('#B8323F', 14)), P('M640 1112Q700 1172 760 1112M460 1122Q550 1186 640 1112', null, stroke('#DE4A54', 8)), poste(460, 1200), poste(640, 1190), poste(760, 1190));
  k.pinta(k.vecino(330, 1204, 1.06, { ropa: '#FFD166', piel: '#F2C09A', pelo: '#8A5A3C', mood: 'surprised', extra: [P('M-20-46Q0-34 20-46', null, stroke('#3A3F55', 4)), R(-14, -36, 28, 19, 5, k.v('#4A5278'), k.o('#2F3556', 3.5)), C(0, -27, 6, '#A9DDF0', stroke('#FFFFFF', 2))], gorro: [E(0, -92, 40, 8, k.v('#FFF4DE'), k.o('#C9A46B', 4)), P('M-24-92Q-22-116 0-116T24-92Z', k.v('#FFF4DE'), k.o('#C9A46B', 4)), P('M-23-95H23', null, stroke('#E2743C', 6))] }));
  k.pinta(k.sombra(1020, 960, 70, 12), g({ transform: 'translate(1010 960)' }, [P('M-34 0Q-40-46-6-48Q34-46 34 0Z', k.r('#FFFFFF'), k.o('#A9A2BC', 4)), P('M34-14Q56-20 52-40', null, k.o('#A9A2BC', 12)), P('M34-14Q56-20 52-40', null, stroke('#FFFFFF', 7)), C(-14, -64, 26, k.r('#FFFFFF'), k.o('#A9A2BC', 4)), P('M-36-78Q-52-74-46-48Q-34-46-34-64ZM8-78Q24-74 18-48Q6-46 6-64Z', k.v('#C98F5A'), k.o('#8E5E40', 4)), k.cara(-14, -64, 0.9), P('M-30-42Q-12-32 6-42', null, stroke('#B8323F', 7)), C(-12, -34, 5, ORO, k.o(ORO_O, 2.5))]));
  k.pinta(k.sombra(1340, 1184, 120, 14), maleta(k, 1238, 1180, 104, 90, '#B8323F', { pegatina: '#FFD166' }), maleta(k, 1350, 1180, 80, 66, '#46B9A8', { pegatina: '#FFF4DE' }), maleta(k, 1262, 1086, 70, 40, '#F2B632'), k.pajaro(1396, 1114, 0.6, '#FF9B4A'));
  k.pinta(k.vecino(1660, 1000, 1.02, { ropa: '#B8323F', piel: '#8A5A3C', pelo: '#2B1F2B', gorro: [R(-26, -108, 52, 24, 6, k.v('#B8323F'), k.o('#7A1A2A', 4)), P('M-28-86H28', null, stroke(ORO, 6))], extra: [P('M0-46V-10', null, stroke(ORO, 4)), maleta(k, 24, 2, 40, 34, '#8C6BE0')] }));
  k.pinta(planta(k, 1960, 1206, 1.05), planta(k, 2060, 1190, 0.7));
  k.pinta(planta(k, 24, 1270, 1.3), planta(k, 2384, 1290, 1.5));
  k.pinta(k.ambiente('#FFE9A8', 0.24, '#0B2420', 0.36));
}

export function tarjeta(k) {
  const { d } = k;
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#1C5F54', [0.6, VERDE], [1, '#257463']])), P(Array.from({ length: 28 }, (_, n) => { const i = n % 7, j = Math.floor(n / 7); return `M${20 + i * 44 + (j % 2) * 22} ${20 + j * 56}q12 14 0 32q-12-18 0-32Z`; }).join(''), '#4FB396', { opacity: 0.35 }));
  k.pinta(columna(k, 26, 20, 300, 42), columna(k, 276, 20, 300, 42));
  const sx = (i, y) => 150 + i * 34 * (0.6 + (y - 296) / 84 * 0.9), ys = [296, 308, 326, 352, 390], l = [];
  k.pinta(R(0, 296, 300, 90, 0, '#F1EFDF')); for (let j = 0; j < 4; j++) for (let i = -9; i < 9; i++) if (((i + j) & 1) === 0) l.push(`M${f(sx(i, ys[j]))} ${ys[j]}L${f(sx(i + 1, ys[j]))} ${ys[j]}L${f(sx(i + 1, ys[j + 1]))} ${ys[j + 1]}L${f(sx(i, ys[j + 1]))} ${ys[j + 1]}Z`);
  k.pinta(P(l.join(''), '#4F9F8B'), P('M70 298V150Q70 76 150 76T230 150V298Z', k.v(ORO, 0.3, 0.2), k.o(ORO_O, 6)), P('M86 298V156Q86 94 150 94T214 156V298Z', k.vv('#FFF3C9', '#F5B95E'), k.o(ORO_O, 4)));
  k.pinta(P('M116 74A34 34 0 0 1 184 74Z', k.v(MARFIL), k.o(ORO_O, 5)), P('M150 72L164 52', null, stroke('#B8323F', 4)), g({ transform: 'translate(150 296) scale(1.36)' }, [k.vecino(0, 0, 1, { ropa: '#B8323F', piel: '#F2C09A', pelo: '#5A3A2A', brazo: 'sube', mood: 'happy', gorro: [R(-26, -108, 52, 24, 6, k.v('#B8323F'), k.o('#7A1A2A', 4)), P('M-28-86H28', null, stroke(ORO, 6))], extra: [P('M0-46V-10', null, stroke(ORO, 4)), [-40, -28, -16].map((y) => [C(-9, y, 3, ORO), C(9, y, 3, ORO)])] })]));
  k.pinta(P('M96 388L120 298H180L204 388Z', k.v('#C8323F'), k.o(ORO_O, 7)), P('M103 388L125 300M197 388L175 300', null, stroke(ORO, 5)), maleta(k, 206, 366, 72, 62, '#46A9C9', { pegatina: '#FFD166' }), maleta(k, 216, 302, 54, 32, '#F2B632'), planta(k, 40, 372, 0.6));
}
