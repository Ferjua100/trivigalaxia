// Mapa 7 · El teatro. A media luz, con focos: vestíbulo, escenario, títeres y camerinos. La senda es una cinta de estrellas con candilejas.
import { P, C, E, R, g, stroke, tint, shade, starD, rng, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.teatro;
const ORO = '#F0BE4A', ORO_O = '#A8741C', ROJO = '#B3244A';

const foco = (d, x1, w1, x2, w2, y1, y2, c = '#FFF0B0', op = 0.45) => P(`M${x1 - w1} ${y1}L${x1 + w1} ${y1}L${x2 + w2} ${y2}H${x2 - w2}Z`, d.lin([[0, c, op], [0.75, c, op * 0.4], [1, c, 0.02]]));
/** Telón recogido a un lado. s = 1 izquierda, −1 derecha. */
const telon = (k, x, y1, y2, w, s, c = ROJO) => {
  const m = (u) => x + s * u, out = [P(`M${x} ${y1}H${m(w)}Q${m(w * 0.92)} ${y1 + (y2 - y1) * 0.36} ${m(w * 0.42)} ${y1 + (y2 - y1) * 0.62}Q${m(w * 0.66)} ${y1 + (y2 - y1) * 0.8} ${m(w * 0.6)} ${y2}H${x}Z`, k.v(c, 0.14, 0.28), k.o(c, 6))];
  for (const t of [0.2, 0.42, 0.64, 0.84]) out.push(P(`M${m(w * t)} ${y1 + 6}Q${m(w * t * 0.96)} ${y1 + (y2 - y1) * 0.36} ${m(w * t * 0.44)} ${y1 + (y2 - y1) * 0.61}Q${m(w * t * 0.62)} ${y1 + (y2 - y1) * 0.8} ${m(w * t * 0.6)} ${y2 - 4}`, null, stroke(shade(c, 0.36), 8, { opacity: 0.5 })), P(`M${m(w * t - w * 0.08)} ${y1 + 6}Q${m(w * t * 0.9)} ${y1 + (y2 - y1) * 0.34} ${m(w * t * 0.4)} ${y1 + (y2 - y1) * 0.6}`, null, stroke(tint(c, 0.4), 6, { opacity: 0.4 })));
  out.push(P(`M${x} ${y1 + (y2 - y1) * 0.6}Q${m(w * 0.24)} ${y1 + (y2 - y1) * 0.67} ${m(w * 0.46)} ${y1 + (y2 - y1) * 0.61}`, null, k.o(ORO_O, 17)), P(`M${x} ${y1 + (y2 - y1) * 0.6}Q${m(w * 0.24)} ${y1 + (y2 - y1) * 0.67} ${m(w * 0.46)} ${y1 + (y2 - y1) * 0.61}`, null, stroke(ORO, 11)), P(`M${m(w * 0.4)} ${y1 + (y2 - y1) * 0.63}l${s * 6} 34h${s * -22}l${s * 4}-32Z`, k.v(ORO), k.o(ORO_O, 4)));
  return out;
};
const mascara = (k, x, y, s, c, alegre, a) => g({ transform: `translate(${x} ${y}) rotate(${a}) scale(${s})` }, [P('M-46-50Q0-66 46-50Q50 10 22 38Q0 58-22 38Q-50 10-46-50Z', k.v(c), k.o(c, 6)), P(alegre ? 'M-32-16Q-20-32-8-16M8-16Q20-32 32-16' : 'M-32-24Q-20-10-8-22M8-22Q20-10 32-24', null, stroke('#3A1740', 8)), P(alegre ? 'M-24 8Q0 14 24 8Q18 38 0 38T-24 8Z' : 'M-18 30Q0 10 18 30', alegre ? '#3A1740' : null, stroke('#3A1740', 7)), P('M-30-46Q-10-54 10-54', null, stroke('#FFFFFF', 6, { opacity: 0.6 }))]);

export function pinta(k) {
  const { d } = k, q = rng('teatro');
  k.pinta(R(0, 0, 2400, 900, 0, d.lin(['#2A0F3E', [0.6, '#5B1D52'], [1, '#7E2A56']])));

  // ── vestíbulo ──
  k.pinta(R(0, 150, 600, 680, 0, k.vv('#8E2F5E', '#B24A62')), P(Array.from({ length: 30 }, (_, i) => { const x = 30 + (i % 6) * 108, y = 210 + Math.floor(i / 6) * 112; return `M${x} ${y - 24}Q${x + 20} ${y} ${x} ${y + 24}Q${x - 20} ${y} ${x} ${y - 24}Z`; }).join(''), '#D9708A', { opacity: 0.28 }), R(0, 640, 600, 190, 0, k.vv('#6B2242', '#541836')), R(0, 630, 600, 16, 0, k.v(ORO), k.o(ORO_O, 4)));
  k.pinta(P('M20 668h120v136h-120ZM170 668h120v136h-120ZM470 668h110v136h-110Z', null, stroke(ORO, 5, { opacity: 0.5 })));
  const cartel = (x, y, c, dib) => [R(x, y, 104, 146, 4, k.v(c), k.o(ORO_O, 13)), R(x, y, 104, 146, 4, null, stroke(ORO, 6)), dib, R(x + 14, y + 112, 76, 8, 4, '#FFFFFF', { opacity: 0.8 }), R(x + 26, y + 126, 52, 7, 3, '#FFFFFF', { opacity: 0.6 })];
  k.pinta(cartel(26, 420, '#3F6FC4', [C(78, 474, 27, '#FFE9A8'), P('M46 520L78 470L110 520Z', '#2B4A8E'), P(starD(104, 446, 9, 4), '#FFFFFF')]), cartel(480, 420, '#3F9E7C', [P('M500 520Q500 470 532 462Q564 470 564 520Z', '#FFE3B0'), P('M514 462L532 432L550 462Z', '#D9447E', k.o('#D9447E', 3)), k.cara(532, 486, 0.8)]));
  k.pinta(mascara(k, 120, 330, 0.86, '#F0BE4A', true, -10), mascara(k, 178, 350, 0.72, '#E9DDF4', false, 12));
  // taquilla
  k.pinta(k.sombra(310, 836, 130, 14, 0.35), R(196, 480, 228, 352, 10, k.v('#F7E3C0', 0.2, 0.12), k.o(ORO_O, 7)), P('M182 486Q186 400 310 392Q434 400 438 486Z', k.v(ROJO), k.o('#6B1230', 7)), P(starD(310, 440, 30, 14), '#FFE27A', k.o(ORO_O, 5)), [200, 240, 280, 340, 380, 420].map((x) => [k.halo(x, 484, 22, '#FFE39A', 0.8), C(x, 484, 7, '#FFF6C9', stroke(ORO_O, 2.5))]));
  k.pinta(P('M226 690V580Q226 526 310 526T394 580V690Z', k.vv('#5B2A6E', '#8E4A8E'), k.o(ORO_O, 6)), k.vecino(310, 706, 1.2, { ropa: '#3F9E7C', piel: '#F2C09A', pelo: '#C9743C', mood: 'happy', melena: true }), P('M226 580Q226 526 310 526T394 580', null, stroke(ORO, 4)), R(210, 686, 200, 20, 6, k.v(ORO), k.o(ORO_O, 5)), R(222, 716, 176, 100, 6, null, stroke(ROJO, 6)), P(starD(310, 766, 28, 13), ROJO));
  k.pinta(g({ transform: 'translate(364 682) rotate(-14)' }, [R(-24, -14, 48, 24, 4, k.v('#FFD98A'), k.o(ORO_O, 3)), P('M10-13V9', null, stroke(ORO_O, 2.5, { 'stroke-dasharray': '3 4' })), P(starD(-8, -2, 7, 3), ROJO)]));
  k.pinta(R(0, 130, 600, 26, 0, k.v(ORO), k.o(ORO_O, 5)));

  // ── escenario ──
  k.pinta(R(600, 120, 640, 640, 0, d.lin(['#1B2A6B', [0.55, '#5A5FC0'], [1, '#F2A0A8']])), g({ fill: '#FFFFFF' }, Array.from({ length: 26 }, () => P(starD(q.r(760, 1080), q.r(200, 420), q.r(5, 10), 3), '#FFF3B0'))));
  k.pinta(P('M1040 120V262M838 120V330', null, stroke('#C9C2E0', 3)));
  k.figura([980, 220, 130, 130], [P('M1070 236A52 52 0 1 0 1088 316A62 62 0 0 1 1070 236Z', k.v('#FFE9A8'), k.o(ORO_O, 5)), k.cara(1030, 296, 0.6, { mood: 'closed' })], 'cru-mece', { origen: '46% -80%', dur: 6 });
  k.figura([774, 316, 130, 80], [k.nube(838, 362, 0.52, '#F7F2FF')], 'cru-mece', { origen: '50% -200%', dur: 7 });
  k.pinta(P('M600 640Q700 560 820 610T1060 590T1240 620V760H600Z', '#4FA98A'), P('M600 690Q760 620 920 670T1240 660V760H600Z', '#3F8F73'));
  // castillo de cartón
  k.pinta(P('M850 720V520H870V500H890V520H910V500H930V520H950V440H962V424H980V440H996V424H1014V440H1026V520H1044V500H1064V520H1084V500H1104V520H1122V720Z', k.v('#E9DDF4'), k.o('#8E7AB8', 6)), P('M944 440L988 360L1032 440Z', k.v('#F0705C'), k.o('#A8342C', 5)), P('M950 720V640Q950 600 988 600T1026 640V720Z', k.v('#8E5A3E'), k.o('#5E3420', 5)), P('M870 560h34M1070 580h34M880 640h34M1064 650h34M964 480h40', null, stroke('#B9A6D9', 6)), k.ventana(974, 470, 28, 44, { arco: true, luz: true, poyo: false }), P('M854 724L830 760M1118 724L1142 760', null, stroke('#8E5A3E', 9)));
  // dragón de tela y caballero
  k.figura([700, 560, 170, 200], [P('M724 752Q704 690 746 666Q722 640 746 604Q780 576 812 606Q838 612 836 636Q816 648 790 642Q800 690 830 706Q846 738 820 752Z', k.v('#5DC46E'), k.o('#2F8F4C', 6)), P('M746 604L736 584L760 592L768 572L784 590M740 664L720 654M728 700L708 696', null, k.o('#F0705C', 9)), P('M746 604L736 584L760 592L768 572L784 590M740 664L720 654M728 700L708 696', null, stroke('#F0705C', 5)), C(786, 614, 9, '#FFFFFF', k.o('#2F8F4C', 3)), C(788, 614, 4, '#2A2350'), P('M752 700Q772 724 768 750H738Q730 720 752 700Z', '#C9F0B8'), P('M836 628L862 618L852 632L866 640Z', k.v('#FF9B3C'), k.o('#E2513F', 3))], 'cru-mece', { origen: '50% 100%', dur: 3.6 });
  k.pinta(k.vecino(1068, 756, 1.15, { sx: -1, ropa: '#9AA7C9', piel: '#A9714B', pelo: '#2B1F2B', brazo: 'sube', mood: 'happy', gorro: [P('M-29-80Q-28-108 0-108T29-80L20-86Q0-94-20-86Z', k.v('#C3CDE4'), k.o('#6E7A9C', 4)), P('M0-108Q4-136 28-132Q16-124 12-106Z', k.v('#F0705C'), k.o('#A8342C', 3.5))], extra: [P('M38-70L62-124', null, k.o(ORO_O, 9)), P('M38-70L62-124', null, stroke('#E9EEF8', 5)), P('M30-76L48-68', null, stroke(ORO_O, 6))] }));
  // tablas del escenario, concha y telones
  k.pinta(P('M590 756H1250V806H590Z', k.v('#B9794A'), k.o('#6B3A22', 6)), P('M640 760V802M720 760V802M800 760V802M880 760V802M960 760V802M1040 760V802M1120 760V802M1200 760V802', null, stroke('#8E5636', 4, { opacity: 0.6 })), [660, 760, 860, 1000, 1100, 1190].map((x) => [k.halo(x, 752, 50, '#FFE9A8', 0.55), P(`M${x - 20} 774A20 20 0 0 1 ${x + 20} 774Z`, k.v(ORO), k.o(ORO_O, 4))]));
  k.pinta(telon(k, 596, 130, 790, 190, 1), telon(k, 1244, 130, 790, 158, -1));
  k.pinta(P(`M586 100H1256V190Q1200 240 1146 190Q1092 240 1036 190Q980 240 926 190Q870 240 816 190Q760 240 706 190Q646 240 586 190Z`, k.v(ROJO, 0.2, 0.2), k.o('#6B1230', 7)), P('M586 184Q646 234 706 184Q760 234 816 184Q870 234 926 184Q980 234 1036 184Q1092 234 1146 184Q1200 234 1256 184', null, stroke(ORO, 10)), R(576, 76, 690, 34, 8, k.v(ORO), k.o(ORO_O, 6)), P(starD(921, 92, 38, 18), '#FFE27A', k.o(ORO_O, 5)));

  // ── títeres ──
  k.pinta(R(1260, 150, 540, 680, 0, k.vv('#34406E', '#5A4A86')), P(Array.from({ length: 24 }, (_, i) => { const x = 1290 + (i % 6) * 96 + (Math.floor(i / 6) % 2) * 40, y = 210 + Math.floor(i / 6) * 130; return starD(x, y, 12, 5); }).join(''), '#8E8AD0', { opacity: 0.5 }));
  k.pinta(k.sombra(1530, 838, 190, 16, 0.35), R(1370, 430, 320, 404, 8, k.v('#E2513F'), k.o('#7A1A2A', 7)), P('M1370 640h64v64h-64ZM1498 640h64v64h-64ZM1626 640h64v64h-64ZM1434 704h64v64h-64ZM1562 704h64v64h-64ZM1370 768h64v64h-64ZM1498 768h64v64h-64ZM1626 768h64v64h-64Z', '#FFE3B0'), R(1370, 430, 320, 404, 8, null, k.o('#7A1A2A', 7)), R(1404, 470, 252, 170, 6, k.vv('#1F2F6B', '#5A7FD0'), k.o('#7A1A2A', 6)));
  k.pinta(P('M1346 440L1400 340Q1530 290 1660 340L1714 440Z', k.v('#F2B632'), k.o(ORO_O, 7)), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => P(`M${1346 + i * 46} 440h46v16a23 20 0 0 1-46 0Z`, i % 2 ? '#FFF4DE' : '#E2513F', k.o('#7A1A2A', 4))), P(starD(1530, 372, 26, 12), '#FFFFFF', k.o(ORO_O, 4)));
  k.figura([1420, 480, 110, 170], [P('M1450 640Q1446 566 1474 562Q1502 566 1498 640Z', k.v('#46B9A8'), k.o('#2A8276', 5)), C(1474, 536, 30, k.r('#FFD9B8'), k.o('#C98A6A', 5)), P('M1440 532L1474 484L1508 532Q1474 516 1440 532Z', k.v('#E2513F'), k.o('#A8342C', 5)), C(1474, 484, 7, '#FFE27A', k.o(ORO_O, 3)), k.cara(1474, 538, 1, { mood: 'happy' }), P('M1452 590L1428 570M1496 590L1520 572', null, k.o('#46B9A8', 12)), P('M1452 590L1428 570M1496 590L1520 572', null, stroke('#46B9A8', 6))], 'cru-salta', { dur: 2.6 });
  k.figura([1530, 480, 120, 170], [P('M1562 640Q1558 570 1588 566Q1618 570 1614 640Z', k.v('#8C6BE0'), k.o('#5B3F9E', 5)), P('M1556 546Q1552 498 1568 512L1578 520H1598L1608 512Q1624 498 1620 546Q1616 576 1588 576T1556 546Z', k.r('#C9A07A'), k.o('#8E5E40', 5)), k.cara(1588, 542, 0.95), E(1588, 550, 8, 5, '#5A3A2A'), P('M1566 594L1544 612M1610 594L1634 576', null, k.o('#8C6BE0', 12)), P('M1566 594L1544 612M1610 594L1634 576', null, stroke('#8C6BE0', 6))], 'cru-salta', { dur: 2.6, dl: 1.3 });
  k.pinta(R(1394, 628, 272, 20, 5, k.v('#FFE3B0'), k.o('#7A1A2A', 5)), P('M1404 470H1450Q1448 540 1420 566Q1432 600 1428 628H1404ZM1656 470H1610Q1612 540 1640 566Q1628 600 1632 628H1656Z', k.v('#F2B632'), k.o(ORO_O, 5)));

  // ── camerinos ──
  k.pinta(R(1800, 150, 600, 680, 0, k.vv('#3F7F86', '#5A9E9A')), P(Array.from({ length: 12 }, (_, i) => `M${1826 + i * 50} 150V830`).join(''), null, stroke('#2F6A72', 8, { opacity: 0.35 })), R(1800, 690, 600, 140, 0, k.vv('#2F5E68', '#24505A')), R(1800, 682, 600, 14, 0, k.v(ORO), k.o(ORO_O, 4)));
  k.pinta(R(1850, 380, 210, 250, 14, k.v('#F7E3C0'), k.o(ORO_O, 7)), R(1876, 406, 158, 198, 8, d.lin(['#EAF8FF', [0.5, '#A9DCEB'], [1, '#D6F2FA']], 0, 0, 1, 1), k.o(ORO_O, 4)), P('M1900 560L1960 440M1930 580L2010 420', null, stroke('#FFFFFF', 10, { opacity: 0.7 })));
  k.pinta([[1863, 400], [1863, 456], [1863, 512], [1863, 568], [2047, 400], [2047, 456], [2047, 512], [2047, 568], [1905, 393], [1955, 393], [2005, 393]].map(([x, y]) => [k.halo(x, y, 30, '#FFE9A8', 0.75), C(x, y, 9, '#FFFBE0', stroke(ORO_O, 3))]));
  k.pinta(k.sombra(1960, 836, 130, 12, 0.35), P('M1846 832V690M2076 832V690', null, k.o('#6B3A22', 15)), P('M1846 832V690M2076 832V690', null, stroke('#B9794A', 8)), R(1826, 662, 270, 30, 8, k.v('#D99A62'), k.o('#6B3A22', 6)), R(1856, 632, 20, 30, 4, k.h('#D9447E'), k.o('#8E1F4A', 3)), P('M1890 662V640H1916V662Z', k.v('#8FC7E8'), k.o('#4E8FB4', 3.5)), P('M1896 640L1890 604M1904 640V600M1910 640L1920 608', null, stroke('#8E5A3E', 5)), E(2030, 654, 32, 10, k.v('#F2B632'), k.o(ORO_O, 4)), P('M2000 652Q2000 604 2030 604T2060 652Z', k.v('#7A4FBF'), k.o('#4E2E8E', 5)), P('M2002 640Q2030 650 2058 640', null, stroke(ORO, 7)));
  // perchero con disfraces
  k.pinta(k.sombra(2250, 838, 130, 12, 0.35), P('M2150 832V430H2360V832M2130 832H2170M2340 832H2380', null, k.o(ORO_O, 13)), P('M2150 832V430H2360V832M2130 832H2170M2340 832H2380', null, stroke(ORO, 7)));
  const traje = (x, c, dib) => g({ transform: `translate(${x} 430)` }, [P('M0 0V16L-32 34H32L0 16', null, stroke('#8E9AB4', 5)), P('M-34 36L-50 88L-32 96L-28 80V240Q0 256 28 240V80L32 96L50 88L34 36Q0 52-34 36Z', k.v(c), k.o(c, 5)), dib]);
  k.pinta(traje(2196, '#D9447E', [90, 140, 190].map((y) => P(starD(0, y, 13, 6), '#FFE27A'))), traje(2254, '#F2B632', P('M-28 110H28M-28 150H28M-28 190H28', null, stroke('#7A4A1C', 10))), traje(2314, '#5A7FD0', [[-10, 100], [12, 130], [-8, 160], [10, 194]].map(([x, y]) => C(x, y, 8, '#FFFFFF'))));
  k.pinta(mascara(k, 2140, 270, 0.72, '#F0BE4A', true, -8), mascara(k, 2230, 256, 0.7, '#FF8FB1', true, 6), mascara(k, 2320, 272, 0.72, '#8FD6E8', false, 12));
  // tabiques
  for (const x of [1256, 1800]) k.pinta(R(x - 18, 130, 36, 706, 0, k.h('#8E4A34', 0.24, 0.24), k.o('#5E2F1C', 6)), R(x - 26, 800, 52, 36, 4, k.v(ORO), k.o(ORO_O, 5)));
  k.pinta(R(1240, 120, 1160, 26, 0, k.v(ORO), k.o(ORO_O, 5)), R(0, 0, 580, 132, 0, '#1E0A2E', { opacity: 0.5 }));

  // suelo de tablas con charcos de luz
  k.pinta(R(0, 826, 2400, 420, 0, d.lin(['#8E4A3E', [0.3, '#9E5644'], [1, '#5A2438']])));
  const lin = []; for (let i = -14; i <= 14; i++) lin.push(`M${1200 + i * 92} 826L${1200 + i * 190} 1240`);
  k.pinta(P(lin.join('') + 'M0 880H2400M0 960H2400M0 1080H2400', null, stroke('#4A1B2E', 4, { opacity: 0.35 })), R(0, 822, 2400, 14, 0, k.v('#6B2A34'), k.o('#4A1B2E', 4)));
  k.pinta(E(320, 1030, 260, 74, '#FFE9A8', { opacity: 0.2 }), E(900, 960, 330, 80, '#FFE9A8', { opacity: 0.24 }), E(1520, 1000, 270, 76, '#BFD9FF', { opacity: 0.2 }), E(2060, 1000, 300, 76, '#FFD0E6', { opacity: 0.2 }));

  // la cinta de estrellas con candilejas
  const ruta = [[-60, 880], ...puntos, [2460, 1080]];
  k.pinta(k.senda(ruta, [['#2A0A22', 94, { transform: 'translate(0 9)', opacity: 0.45 }], [ORO_O, 90], [ORO, 83], ['#2B2360', 70], ['#3E3488', 56]]));
  k.pinta(P(k.along(ruta, 44).map((p) => starD(p.x, p.y, 13, 6, 5, p.a - 90)).join(''), '#FFE27A'), P(k.along(ruta, 44, 1, 22).map((p) => { const [x, y] = k.side(p, p.n % 2 ? 14 : -14); return `M${f(x - 3)} ${f(y)}a3 3 0 1 0 6 0a3 3 0 1 0-6 0`; }).join(''), '#B7B0F0'));
  const luz = k.along(ruta, 66).flatMap((p) => [k.side(p, 41), k.side(p, -41)]);
  k.pinta(g({ fill: '#FFE39A', opacity: 0.4 }, luz.map(([x, y]) => C(x, y, 13))), g({ fill: '#FFFBE0', ...stroke(ORO_O, 2) }, luz.map(([x, y]) => C(x, y, 6))));

  // delante: baúl de magia con conejo, público en butacas, apuntador, violín
  k.pinta(k.sombra(1380, 1046, 90, 14, 0.4), P('M1306 1040V972H1454V1040Z', k.v('#3E3488'), k.o('#1F1850', 6)), P('M1296 976Q1300 944 1380 944T1464 976Z', k.v('#5A4FB0'), k.o('#1F1850', 6)), P(starD(1380, 1008, 20, 9), '#FFE27A'), P(starD(1328, 1000, 9, 4), '#FFFFFF'), P(starD(1432, 1016, 9, 4), '#FFFFFF'));
  k.pinta(g({ transform: 'translate(1880 1180)' }, [k.sombra(0, 2, 66, 12, 0.4), P('M-46 0V-74H46V0Q0 14-46 0Z', k.v('#2B2360'), k.o('#120C38', 6)), E(0, -74, 66, 15, k.v('#3E3488'), k.o('#120C38', 5)), E(0, -76, 44, 9, '#120C38'), P('M-46-22Q0-8 46-22', null, stroke('#D9447E', 14))]));
  k.figura([1826, 1000, 110, 112], [P('M1858 1108Q1850 1046 1880 1044T1904 1108Z', k.r('#FFFFFF'), k.o('#A9A2BC', 5)), P('M1866 1052Q1850 1006 1862 1004Q1876 1010 1876 1048M1890 1050Q1898 1004 1908 1008Q1914 1020 1900 1056', '#FFFFFF', k.o('#A9A2BC', 5)), C(1882, 1066, 25, k.r('#FFFFFF'), k.o('#A9A2BC', 5)), k.cara(1882, 1064, 0.9)], 'cru-salta', { dur: 3.4 });
  const butaca = (x, y, s, quien) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [quien, P('M-46 20V-34Q-46-66 0-66T46-34V20Z', k.v('#8E1F3E'), k.o('#4A0F28', 6)), P('M-30-26Q-26-48 0-50', null, stroke('#D9547A', 6, { opacity: 0.8 }))]);
  const nuca = (c, extra) => [C(0, -84, 27, k.v(c), k.o(c, 5)), extra ?? null];
  k.pinta([[60, 1262, '#6B432C'], [170, 1270, '#E2A33C'], [560, 1262, '#2B1F2B'], [670, 1268, '#C9743C'], [780, 1264, '#EDE9F4'], [1080, 1268, '#5A3A2A'], [1190, 1262, '#2B1F2B'], [1460, 1264, '#E2A33C'], [1570, 1270, '#6B432C'], [1680, 1262, '#C9743C'], [2050, 1268, '#2B1F2B'], [2160, 1262, '#EDE9F4'], [2300, 1268, '#6B432C']].map(([x, y, c], i) => butaca(x, y, 1.05, nuca(c, i % 4 === 1 ? P('M-20-104L-34-124L-8-112ZM20-104L34-124L8-112Z', '#FF8FB1', k.o('#D9447E', 3)) : null))));
  // haces de los focos, por encima de todo
  k.figura([640, -20, 420, 900], [foco(d, 760, 16, 890, 130, 20, 860)], 'cru-barre', { origen: '28% 4%', dur: 11, '--de': '-3deg', '--a': '6deg' });
  k.figura([960, -20, 420, 900], [foco(d, 1110, 16, 1070, 120, 20, 860, '#FFD0E6', 0.36)], 'cru-barre', { origen: '36% 4%', dur: 13, '--de': '7deg', '--a': '-3deg' });
  k.pinta(foco(d, 1530, 18, 1530, 190, 150, 860, '#BFD9FF', 0.26));
  const proy = (x, a) => g({ transform: `translate(${x} 30) rotate(${a})` }, [R(-9, -40, 18, 34, 3, '#3A3550', k.o('#1E1A30', 4)), P('M-28-10H28L36 34H-36Z', k.v('#4A4468'), k.o('#1E1A30', 5)), E(0, 34, 35, 8, '#FFFBE0', k.o('#1E1A30', 4))]);
  k.pinta(proy(760, -8), proy(1110, 5), proy(1530, 0));
  k.pinta(k.ambiente('#FFDFA0', 0.12, '#14051E', 0.44));
}

export function tarjeta(k) {
  const { d } = k, q = rng('t-t');
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#1B2A6B', [0.6, '#5A5FC0'], [1, '#F2A0A8']])), Array.from({ length: 16 }, () => P(starD(q.r(40, 260), q.r(60, 180), q.r(4, 8), 2.6), '#FFF3B0')));
  k.pinta(P('M186 96A44 44 0 1 0 204 162A52 52 0 0 1 186 96Z', k.v('#FFE9A8'), k.o(ORO_O, 4)), P('M150-10L150 80', null, stroke('#C9C2E0', 2)), P('M0 262Q80 226 160 252T300 244V310H0Z', '#4FA98A'));
  k.pinta(foco(d, 60, 8, 150, 92, 10, 330, '#FFF0B0', 0.5), R(0, 296, 300, 90, 0, k.vv('#B9794A', '#7A3F34')), P('M40 296L0 380M100 296L80 380M160 296V380M220 296L240 380M270 296L310 380', null, stroke('#6B3A22', 3, { opacity: 0.5 })), E(150, 322, 100, 18, '#FFE9A8', { opacity: 0.5 }));
  k.pinta(mascara(k, 116, 230, 1.12, '#F0BE4A', true, -12), mascara(k, 194, 252, 0.94, '#E9DDF4', false, 12));
  k.pinta(telon(k, -6, 20, 330, 104, 1), telon(k, 306, 20, 330, 104, -1), P('M-10 0H310V44Q272 78 232 44Q192 78 150 44Q110 78 70 44Q30 78-10 44Z', k.v(ROJO, 0.2, 0.2), k.o('#6B1230', 5)), P('M-10 40Q30 74 70 40Q110 74 150 40Q192 74 232 40Q272 74 310 40', null, stroke(ORO, 7)));
  k.pinta([50, 100, 150, 200, 250].map((x) => [k.halo(x, 350, 34, '#FFE9A8', 0.7), P(`M${x - 15} 372A15 15 0 0 1 ${x + 15} 372Z`, k.v(ORO), k.o(ORO_O, 3.5))]));
}
