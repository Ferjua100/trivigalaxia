// Mapa 11 · La juguetería. Estanterías de colores hasta el techo y, en la alfombra, el tren de cuerda, las construcciones,
// los peluches y las peonzas. La senda es la vía del tren.
import { el as nodo, P, C, E, R, g, stroke, tint, shade, starD, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.jugueteria;
const VIVOS = ['#F0566F', '#FFC23C', '#46B9D6', '#7CCB5E', '#9A7BE8', '#FF8A4A'];

const letra = (l) => nodo('text', { x: 0, y: -18, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': 38, fill: '#4A3560' }, l);

/** Osito de peluche sentado. */
const oso = (k, x, y, s, c, { lazo = '#E2513F', mood = 'open' } = {}) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [
  k.sombra(0, 2, 64, 11), E(-40, -14, 22, 17, k.r(c), k.o(c, 5)), E(40, -14, 22, 17, k.r(c), k.o(c, 5)), E(-46, -14, 11, 10, tint(c, 0.6)), E(46, -14, 11, 10, tint(c, 0.6)),
  P('M-40-10Q-48-76 0-78T40-10Q20 6 0 6T-40-10Z', k.r(c), k.o(c, 5)), E(0, -32, 24, 26, tint(c, 0.5)), P('M-36-62Q-62-54-58-30M36-62Q62-54 58-30', null, k.o(c, 24)), P('M-36-62Q-62-54-58-30M36-62Q62-54 58-30', null, stroke(c, 15)),
  C(-34, -136, 17, k.r(c), k.o(c, 5)), C(34, -136, 17, k.r(c), k.o(c, 5)), C(-34, -136, 8, tint(c, 0.6)), C(34, -136, 8, tint(c, 0.6)), E(0, -110, 44, 38, k.r(c), k.o(c, 5)), E(0, -98, 20, 15, tint(c, 0.6)), k.cara(0, -114, 1.15, { boca: false, mood }), E(0, -104, 6.5, 4.5, '#4A2A2A'), P('M0-100V-95M-7-92Q0-87 7-92', null, stroke('#4A2A2A', 3.5)),
  P('M0-74L-24-86V-60ZM0-74L24-86V-60Z', k.v(lazo), k.o(lazo, 4)), C(0, -73, 7, lazo, k.o(lazo, 3.5)),
]);
const cubo = (k, x, y, w, c, l, a = 0) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [R(-w / 2, -w, w, w, w * 0.14, k.v(c), k.o(c, 5)), R(-w * 0.34, -w * 0.84, w * 0.68, w * 0.68, w * 0.1, tint(c, 0.75)), l]);
/** Ladrillo de construcción con botones. */
const bloque = (k, x, y, n, c) => [Array.from({ length: n }, (_, i) => R(x + 6 + i * 28, y - 38, 16, 12, 3, k.v(c), k.o(c, 3.5))), R(x, y - 30, n * 28, 30, 4, k.v(c), k.o(c, 4)), P(`M${x + 6} ${y - 24}H${x + n * 28 - 8}`, null, stroke('#FFFFFF', 3.5, { opacity: 0.5 }))];
const peonza = (k, c, c2) => [P('M0 0L-46-56Q-50-78 0-80T46-56Z', k.v(c), k.o(c, 6)), P('M-46-56Q0-36 46-56L38-46Q0-28-38-46Z', c2), P('M-28-34Q0-20 28-34L22-26Q0-14-22-26Z', '#FFFFFF', { opacity: 0.8 }), E(0, -66, 46, 14, k.v(tint(c, 0.3)), k.o(c, 5)), E(0, -68, 26, 7, c2), R(-5, -104, 10, 38, 4, k.h('#FFD166'), k.o('#C2822A', 4)), C(0, -106, 8, '#FFD166', k.o('#C2822A', 4))];
const locomotora = (k) => [
  k.sombra(0, 10, 118, 12, 0.35), R(-92, -60, 176, 46, 8, k.v('#F0566F'), k.o('#A82038', 6)), R(-20, -96, 96, 50, 20, k.v('#46B9D6'), k.o('#1F7F9C', 6)), P('M10-94V-50M44-92V-50', null, stroke('#FFD166', 7)),
  R(-94, -136, 78, 84, 8, k.v('#F0566F'), k.o('#A82038', 6)), R(-80, -122, 50, 38, 6, k.vv('#FFF3B8', '#FFC66B'), k.o('#A82038', 4)), R(-104, -150, 98, 18, 7, k.v('#FFC23C'), k.o('#C2822A', 5)), P('M38-94L32-132H64L58-94Z', k.v('#3E4664'), k.o('#262B42', 5)), R(26, -142, 44, 14, 6, k.v('#FFC23C'), k.o('#C2822A', 4)), C(76, -72, 11, '#FFF6C9', k.o('#C2822A', 4)), P('M84-28L112 0H76Z', k.v('#FFC23C'), k.o('#C2822A', 5)),
  ...[[-66, 24], [-10, 18], [40, 18]].map(([x, r]) => [C(x, -r + 12, r, k.r('#3E4664'), k.o('#262B42', 5)), C(x, -r + 12, r * 0.62, null, stroke('#FFD166', 5)), C(x, -r + 12, 4, '#FFD166')]), P('M-66-4H40', null, stroke('#D9DFEC', 7)),
  // llave de cuerda
  P('M-94-40H-116', null, k.o('#C2822A', 8)), P('M-116-40Q-134-66-142-48Q-146-40-142-32Q-134-14-116-40Z', k.v('#FFD166'), k.o('#C2822A', 4.5)),
];
const vagon = (k, c, carga) => [k.sombra(0, 10, 74, 10, 0.35), P('M66-22H92', null, k.o('#3E4664', 9)), carga, P('M-68-64H68L60-14H-60Z', k.v(c), k.o(c, 6)), P('M-60-44H60', null, stroke('#FFFFFF', 6, { opacity: 0.6 })), ...[-36, 36].map((x) => [C(x, -2, 15, k.r('#3E4664'), k.o('#262B42', 5)), C(x, -2, 7, null, stroke('#FFD166', 4))])];

export function pinta(k) {
  const { d } = k;
  // pared a rayas y techo con cometas
  k.pinta(R(0, 0, 2400, 800, 0, d.lin(['#FFE3EC', [1, '#FFC4D8']])), P(Array.from({ length: 24 }, (_, i) => `M${i * 100} 0h50v800h-50Z`).join(''), '#FFF6EA', { opacity: 0.75 }));

  // escaparate de la izquierda: la calle al atardecer
  k.pinta(R(60, 250, 440, 430, 14, d.lin(['#6FA8E8', [0.6, '#FFCFA0'], [1, '#FF9E8A']]), k.o('#8E4A6E', 14)), P('M66 590L120 520L180 580V480H250V560L310 500L370 570V450H440V590L494 540V676H66Z', '#7A5A9E', { opacity: 0.6 }), g({ fill: '#FFE39A' }, [[200, 510], [222, 540], [390, 480], [414, 520], [130, 560], [320, 560]].map(([x, y]) => R(x, y, 11, 15, 2))));
  k.pinta(R(60, 250, 440, 430, 14, null, stroke('#FFF6EA', 12)), P('M280 256V676M66 440H494', null, stroke('#FFF6EA', 9)), P('M100 400L170 290M330 400L400 290M130 410L190 320', null, stroke('#FFFFFF', 11, { opacity: 0.5 })), k.toldo(36, 196, 488, 56, '#F0566F', '#FFFFFF', 10), R(40, 672, 480, 22, 8, k.v('#FFF6EA'), k.o('#8E4A6E', 5)));
  k.pinta(oso(k, 160, 672, 0.62, '#D9A06A', { lazo: '#46B9D6' }), cubo(k, 262, 672, 44, '#7CCB5E', P(starD(0, -22, 12, 6), '#4E9A3A')), g({ transform: 'translate(360 668) scale(.72)' }, peonza(k, '#9A7BE8', '#FFC23C')), k.pajaro(430, 666, 0.9, '#FF8A4A'));
  k.pinta(k.guirnalda(0, 60, 560, 70, { modo: 'banderin', n: 11, cae: 40, cs: VIVOS }), k.guirnalda(1240, 50, 1830, 60, { n: 12, cae: 40, cable: '#B06A8E' }));

  // estantería corrida
  const est = (x, w, c, filas) => { k.pinta(R(x, 170, w, 590, 12, k.v(shade(c, 0.12), 0.1, 0.1), k.o(c, 8)), R(x + 16, 186, w - 32, 560, 6, k.vv(shade(c, 0.4), shade(c, 0.28)))); filas.forEach((y) => k.pinta(R(x + 8, y, w - 16, 20, 5, k.v(tint(c, 0.25)), k.o(c, 5)))); k.pinta(R(x - 10, 156, w + 20, 26, 8, k.v(tint(c, 0.25)), k.o(c, 6))); };
  est(590, 560, '#46A9A8', [330, 530]); est(1200, 560, '#F0A050', [330, 530]); est(1810, 560, '#8C6BC9', [330, 530]);

  // estantería de construcciones
  k.pinta([[0, 4, '#F0566F'], [1, 3, '#FFC23C'], [2, 3, '#46B9D6'], [3, 2, '#7CCB5E']].map(([j, n, c]) => bloque(k, 630 + j * 14, 330 - j * 30, n, c)), bloque(k, 770, 330, 2, '#9A7BE8'), bloque(k, 776, 300, 1, '#FF8A4A'));
  k.pinta(cubo(k, 890, 330, 62, '#F0566F', letra('A')), cubo(k, 958, 330, 62, '#46B9D6', letra('B')), cubo(k, 924, 268, 58, '#FFC23C', letra('Ñ')), k.sombra(1070, 330, 40, 6), P('M1030 330V250L1070 214L1110 250V330Z', k.v('#FFF6EA'), k.o('#C98F5A', 5)), P('M1020 254L1070 206L1120 254Z', k.v('#F0566F'), k.o('#A82038', 5)), k.ventana(1046, 266, 20, 26, { poyo: false }), k.puerta(1078, 278, 22, 50, '#46A9A8'));
  // muñecas y títere de resorte
  k.pinta([[656, '#F0566F'], [724, '#46B9D6'], [782, '#FFC23C'], [830, '#7CCB5E']].map(([x, c], i) => g({ transform: `translate(${x} 530) scale(${1 - i * 0.17})` }, [P('M-32 0Q-46-52-24-74Q-30-120 0-122T24-74Q46-52 32 0Z', k.v(c), k.o(c, 5)), E(0, -88, 21, 22, '#FFE3C9', k.o('#C98F5A', 3)), P('M-20-94Q-10-114 0-104Q10-114 20-94Q10-104 0-100T-20-94Z', '#6B432C'), k.cara(0, -88, 0.72, { mood: 'happy' }), k.flor(0, -34, 1.5, '#FFFFFF')])));
  k.pinta(R(900, 460, 76, 70, 8, k.v('#9A7BE8'), k.o('#6A4BC0', 5)), P(starD(938, 495, 20, 9), '#FFE27A'), P('M938 460q-20-8 0-14t0-14t0-14', null, stroke('#D9DFEC', 7)), C(938, 402, 24, k.r('#FFE3C9'), k.o('#C98F5A', 4)), P('M914 396L904 366L930 382L938 354L946 382L972 366L962 396Z', k.v('#F0566F'), k.o('#A82038', 4)), k.cara(938, 406, 0.8, { mood: 'happy' }));
  k.pinta(C(1050, 494, 35, k.r('#FFFFFF'), k.o('#A9A2BC', 5)), P('M1050 459Q1030 494 1050 529M1016 486Q1050 504 1084 486', null, stroke('#F0566F', 9)), C(1050, 494, 35, null, k.o('#A9A2BC', 5)));
  k.pinta([0, 1, 2, 3, 4].map((i) => R(628 + (i % 2) * 8, 706 - i * 34, 170 - i * 8, 34, 5, k.v(VIVOS[i]), k.o(VIVOS[i], 4.5))), [0, 1, 2, 3, 4].map((i) => R(650, 714 - i * 34, 90, 10, 4, '#FFFFFF', { opacity: 0.75 })), k.sombra(970, 738, 120, 8), P('M848 740L866 640H1084L1102 740Z', k.v('#D9A06A'), k.o('#8E5E40', 6)), P('M858 690H1094', null, stroke('#B4804C', 6)), C(910, 632, 28, k.r('#46B9D6'), k.o('#1F7F9C', 4)), C(966, 622, 32, k.r('#FFC23C'), k.o('#C2822A', 4)), C(1030, 630, 28, k.r('#7CCB5E'), k.o('#4E9A3A', 4)), P('M866 640H1084', null, k.o('#8E5E40', 13)), P('M866 640H1084', null, stroke('#E0B078', 8)));

  // estantería de peluches
  const orejas = (x, y, s, c) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [P('M-22-88Q-34-156-18-158Q-4-150-8-90M22-88Q34-156 18-158Q4-150 8-90', k.v(c), k.o(c, 5)), P('M-18-100Q-22-138-17-142M18-100Q22-138 17-142', null, stroke('#FF9EB8', 6)), P('M-34 0Q-44-54 0-56T34 0Z', k.r(c), k.o(c, 5)), C(0, -72, 34, k.r(c), k.o(c, 5)), k.cara(0, -72, 1.05), E(0, -20, 18, 16, tint(c, 0.6))]);
  k.pinta(orejas(1262, 330, 0.72, '#F7F2FF'), oso(k, 1352, 330, 0.76, '#C98F5A'), oso(k, 1456, 330, 0.58, '#8FB8E8', { lazo: '#FFC23C' }), orejas(1534, 330, 0.7, '#FFC2DE'), k.gato(1620, 330, 0.88, '#8C7BA8'), oso(k, 1712, 330, 0.5, '#7CCB9E', { lazo: '#F0566F', mood: 'closed' }));
  k.pinta(g({ transform: 'translate(1290 530)' }, [P('M-52 0V-40Q-60-90 0-92Q52-92 54-44V0H26V-22H-22V0Z', k.r('#9FB4D9'), k.o('#6078A8', 5)), P('M-34-84Q-86-92-80-44Q-60-30-34-44Z', k.r('#B9CAE8'), k.o('#6078A8', 5)), P('M-52-52Q-84-34-76 0Q-66 6-62-6Q-64-24-44-30', k.v('#9FB4D9'), k.o('#6078A8', 5)), k.cara(-28, -58, 0.8, { boca: false })]), oso(k, 1420, 530, 0.8, '#E9D0A8', { lazo: '#9A7BE8' }), oso(k, 1530, 530, 0.8, '#5A4A5E', { lazo: '#FFC23C' }), P('M1600 530Q1596 440 1650 436T1706 530Z', k.r('#FFD166'), k.o('#C2822A', 5)), k.cara(1652, 484, 1.2, { boca: false }), P('M1638 492H1668L1653 508Z', '#FF8A4A', k.o('#B9501E', 3.5)));
  k.pinta(oso(k, 1300, 736, 0.94, '#F2A6B8', { lazo: '#46B9D6' }), orejas(1416, 738, 0.92, '#D9C2F2'), k.gato(1520, 738, 1.05, '#F2A65A'), oso(k, 1650, 736, 1.06, '#A8703F', { lazo: '#F0566F', mood: 'happy' }));

  // estantería de peonzas, juegos y muñecos de cuerda
  k.pinta([['#F0566F', '#FFC23C'], ['#46B9D6', '#FFFFFF'], ['#7CCB5E', '#9A7BE8'], ['#FF8A4A', '#46B9D6']].map(([a, b], i) => g({ transform: `translate(${1876 + i * 84} 328) scale(${0.78 - (i % 2) * 0.12})` }, peonza(k, a, b))), C(2250, 286, 40, k.r('#F0566F'), k.o('#A82038', 5)), C(2250, 286, 22, null, stroke('#FFFFFF', 7)), C(2250, 286, 8, '#FFC23C'), P('M2250 326Q2290 330 2296 300T2330 290', null, stroke('#FFF6EA', 4)));
  k.pinta(R(1850, 442, 130, 88, 6, k.v('#FFF6EA'), k.o('#8E6AA8', 5)), P(k.tiles(Array.from({ length: 12 }, (_, i) => [1868 + (i % 6) * 19, 462 + Math.floor(i / 6) * 38, 0, 19, 19]).filter((_, i) => (i + Math.floor(i / 6)) % 2 === 0), 0), '#3E4664'), C(1900, 500, 9, '#F0566F'), C(1944, 480, 9, '#46B9D6'), R(2010, 452, 78, 78, 14, k.v('#FFFFFF'), k.o('#A9A2BC', 5)), [[2030, 472], [2068, 472], [2049, 491], [2030, 510], [2068, 510]].map(([x, y]) => C(x, y, 7, '#F0566F')), R(2120, 488, 100, 42, 6, k.v('#46B9D6'), k.o('#1F7F9C', 5)), R(2130, 458, 80, 30, 5, k.v('#FFC23C'), k.o('#C2822A', 4)), k.pajaro(2280, 524, 1.15, '#FFC23C'));
  k.pinta(g({ transform: 'translate(1910 738)' }, [P('M-60 0Q-40-24 0-24T60 0', null, k.o('#C2822A', 12)), P('M-60 0Q-40-24 0-24T60 0', null, stroke('#FFC23C', 7)), P('M-40-20L-30-60M36-20L28-60', null, k.o('#D9A06A', 12)), P('M-52-60Q-60-92-30-92H20L40-130Q64-134 70-104L58-94L50-60Q0-46-52-60Z', k.v('#FFF6EA'), k.o('#C98F5A', 5)), P('M22-92L44-130Q24-126 14-94Z', '#F0566F', k.o('#A82038', 4)), P('M-20-90H8V-68H-20Z', '#46B9D6', k.o('#1F7F9C', 4)), C(52, -112, 4, '#2A2350')]), R(2020, 640, 110, 100, 10, k.v('#F0566F'), k.o('#A82038', 6)), P('M2020 678H2130M2074 640V740', null, stroke('#FFC23C', 11)), P('M2074 640Q2040 600 2044 626T2074 640Q2110 600 2104 626T2074 640Z', '#FFC23C', k.o('#C2822A', 4)), g({ transform: 'translate(2236 738)' }, [R(-44, -96, 88, 74, 12, k.v('#7CCB5E'), k.o('#4E9A3A', 6)), R(-30, -148, 60, 48, 12, k.v('#A9DE8E'), k.o('#4E9A3A', 5)), k.cara(0, -126, 1, {}), P('M0-148V-166', null, k.o('#4E9A3A', 5)), C(0, -170, 7, '#F0566F', k.o('#A82038', 3)), R(-34, -22, 24, 22, 5, k.v('#4E9A3A'), k.o('#2F6A24', 4)), R(10, -22, 24, 22, 5, k.v('#4E9A3A'), k.o('#2F6A24', 4)), C(0, -60, 15, '#FFF6EA', k.o('#4E9A3A', 4)), P('M0-60L7-69', null, stroke('#F0566F', 4))]));

  // suelo: madera clara y alfombra de juego con calles
  k.pinta(R(0, 780, 2400, 470, 0, d.lin(['#F2C99A', [1, '#C98A5E']])), P('M0 838H2400M0 912H2400M0 1010H2400M0 1130H2400', null, stroke('#A8683E', 4, { opacity: 0.3 })), P(Array.from({ length: 24 }, (_, i) => `M${(i * 217) % 2400} ${[780, 838, 912, 1010, 1130][i % 5]}v${[58, 74, 98, 120, 110][i % 5]}`).join(''), null, stroke('#A8683E', 4, { opacity: 0.3 })), R(0, 760, 2400, 24, 0, k.v('#FFF6EA'), k.o('#C98FA8', 5)));
  const alf = 'M90 880H2310Q2350 880 2356 920L2400 1190Q2400 1226 2360 1226H40Q0 1226 2 1190L44 920Q50 880 90 880Z';
  k.pinta(P(alf, '#7A4A34', { transform: 'translate(0 10)', opacity: 0.35 }), P(alf, d.lin(['#A9DDC4', [1, '#6FBFA0']]), k.o('#4E9C86', 6)), P(alf, null, stroke('#FFFFFF', 5, { 'stroke-dasharray': '18 16', opacity: 0.8, transform: 'translate(48 56) scale(.96 .945)' })));
  for (const [x, y, rx, ry, c, s] of [[620, 1110, 120, 60, '#FFD9A0', 3], [1200, 950, 130, 52, '#FFC2D8', 4], [1770, 1010, 130, 80, '#C9B8F2', 5], [2250, 950, 80, 46, '#FFD9A0', 6], [250, 950, 120, 40, '#C9B8F2', 7]]) k.pinta(P(k.spot(x, y, rx, ry, s), c, { opacity: 0.6 }));

  // la vía: balasto, traviesas y dos carriles
  const ruta = [[-60, 1080], ...puntos, [2460, 1010]];
  k.pinta(k.senda(ruta, [['#3E7A66', 94, { transform: 'translate(0 9)', opacity: 0.35 }], ['#D9B08A', 86], ['#F5DDBE', 76]]));
  k.pinta(P(k.tiles(k.along(ruta, 32).map((p) => [p.x, p.y, p.a, 15, 70]), 4), k.vv('#C98F5A', '#A8703F'), stroke('#7A4A2C', 3)));
  const carril = (v) => { const L = k.along(ruta, 12).map((p) => k.side(p, v).map(f).join(' ')); return `M${L.join('L')}`; };
  k.pinta(P(carril(21) + carril(-21), null, stroke('#4E5678', 11)), P(carril(21) + carril(-21), null, stroke('#C3CCE6', 6)));

  // cosas en la alfombra
  k.pinta(P('M170 1000V900Q170 830 260 830T350 900V1000H306V930Q306 880 260 880T214 930V1000Z', k.v('#9A7BE8'), k.o('#6A4BC0', 6)), P('M170 936H214M306 936H350M190 870L224 896M330 870L296 896M260 830V880', null, stroke('#6A4BC0', 5, { opacity: 0.6 })), P('M214 1000V930Q214 880 260 880T306 930V1000Z', '#3E2A5E'));
  k.pinta(k.sombra(655, 1130, 100, 14), bloque(k, 570, 1130, 6, '#46B9D6'), bloque(k, 584, 1100, 2, '#F0566F'), bloque(k, 668, 1100, 2, '#F0566F'), bloque(k, 570, 1070, 6, '#FFC23C'), bloque(k, 584, 1040, 2, '#7CCB5E'), bloque(k, 668, 1040, 2, '#7CCB5E'), bloque(k, 612, 1010, 3, '#F0566F'), bloque(k, 640, 980, 1, '#FF8A4A'), P('M654 942V900', null, k.o('#8E5E40', 6)), P('M654 902L690 914L654 926Z', '#FFC23C', k.o('#C2822A', 3.5)));
  k.pinta(k.vecino(860, 1180, 1.1, { ropa: '#FF8A4A', piel: '#F2C09A', pelo: '#6B432C', brazo: 'sube', mood: 'happy' }), bloque(k, 770, 1192, 2, '#7CCB5E'), bloque(k, 930, 1200, 2, '#9A7BE8'));
  k.pinta(oso(k, 1200, 988, 1.02, '#C98F5A', { lazo: '#F0566F', mood: 'happy' }), k.sombra(1270, 984, 44, 7), E(1290, 976, 22, 7, '#FFFFFF', k.o('#A9A2BC', 3)), P('M1276 972Q1276 950 1290 950T1304 972Z', k.v('#FF9EC0'), k.o('#D9447E', 3)));
  k.pinta(oso(k, 1772, 1040, 1.5, '#D9A06A', { lazo: '#46B9D6' }), k.vecino(1650, 1190, 1.06, { ropa: '#46B9D6', piel: '#8A5A3C', pelo: '#2B1F2B', melena: true, mood: 'happy' }), orejas(1722, 1196, 0.6, '#F7F2FF'));
  k.pinta(C(1330, 1212, 14, k.r('#46B9D6'), k.o('#1F7F9C', 3)), C(1370, 1200, 12, k.r('#F0566F'), k.o('#A82038', 3)), C(1400, 1216, 13, k.r('#FFC23C'), k.o('#C2822A', 3)), C(480, 1204, 13, k.r('#7CCB5E'), k.o('#4E9A3A', 3)), C(440, 1192, 12, k.r('#9A7BE8'), k.o('#6A4BC0', 3)));
  // peonzas que bailan
  for (const [x, y, s, a, b, dl] of [[2190, 1010, 0.9, '#F0566F', '#FFC23C', 0], [2290, 976, 0.68, '#46B9D6', '#FFFFFF', 0.7], [2060, 1196, 0.82, '#9A7BE8', '#7CCB5E', 1.2]]) { k.pinta(k.sombra(x, y + 2, 40 * s, 8 * s, 0.35), E(x, y, 62 * s, 13 * s, null, stroke('#FFFFFF', 3, { opacity: 0.5 }))); k.figura([x - 60 * s, y - 120 * s, 120 * s, 124 * s], [g({ transform: `translate(${x} ${y}) scale(${s})` }, peonza(k, a, b))], 'cru-baila', { dur: 2.2, dl, origen: '50% 97%' }); }

  // el tren, saliendo del túnel, y una cometa en el techo
  k.figura([240, 930, 480, 200], [g({ transform: 'translate(0 0)' }, [g({ transform: 'translate(308 1066) rotate(-2) scale(.62)' }, vagon(k, '#7CCB5E', [oso(k, -4, -56, 0.42, '#C98F5A')])), g({ transform: 'translate(424 1010) rotate(-46) scale(.68)' }, locomotora(k))])], 'cru-traquetea', { dur: 0.9 });
  k.figura([1090, 10, 220, 130], [g({ transform: 'translate(530 -10)' }, [P('M570 40Q660 8 760 60Q700 66 672 100Q640 60 570 40Z', k.v('#FFC23C'), k.o('#C2822A', 5)), P('M672 100Q690 120 676 140', null, stroke('#F0566F', 5)), P('M600 44Q650 50 672 92', null, stroke('#F0566F', 7))])], 'cru-mece', { dur: 6 });
  k.figura([1725, 0, 120, 200], [g({ transform: 'translate(235 0)' }, [P('M1550 0V40', null, stroke('#B06A8E', 4)), P('M1500 100Q1500 40 1550 40T1600 100Q1550 116 1500 100Z', k.v('#F0566F'), k.o('#A82038', 5)), P('M1526 104Q1526 60 1550 40Q1574 60 1574 104Q1550 112 1526 104Z', '#FFF6EA'), P('M1504 104L1538 146M1596 104L1562 146', null, stroke('#8E4A6E', 3)), R(1532, 146, 36, 28, 6, k.v('#C98F5A'), k.o('#8E5E40', 4))])], 'cru-flota', { dur: 7 });
  k.pinta(k.ambiente('#FFF6DC', 0.24, '#5A1E4E', 0.26));
}

export function tarjeta(k) {
  const { d } = k;
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#FFE3EC', [1, '#FFC4D8']])), P(Array.from({ length: 6 }, (_, i) => `M${i * 50} 0h25v300h-25Z`).join(''), '#FFF6EA', { opacity: 0.8 }), k.guirnalda(-6, 14, 306, 14, { modo: 'banderin', n: 9, cae: 16, cs: VIVOS }));
  k.pinta(R(14, 150, 272, 13, 4, k.v('#46A9A8'), k.o('#2A7A78', 4)), P('M40 163V182M260 163V182', null, k.o('#2A7A78', 8)), g({ transform: 'translate(66 150) scale(.66)' }, peonza(k, '#9A7BE8', '#FFC23C')), cubo(k, 140, 150, 42, '#F0566F', g({ transform: 'scale(.7)' }, [letra('A')])), cubo(k, 184, 150, 42, '#46B9D6', g({ transform: 'scale(.7)' }, [letra('Ñ')])), k.pajaro(246, 146, 0.85, '#FFC23C'));
  k.pinta(R(0, 292, 300, 90, 0, k.vv('#A9DDC4', '#6FBFA0')), R(0, 284, 300, 12, 0, k.v('#FFF6EA'), k.o('#C98FA8', 3)), oso(k, 204, 324, 1.02, '#D9A06A', { lazo: '#46B9D6', mood: 'happy' }));
  k.pinta(P('M-10 356H310', null, stroke('#F5DDBE', 38)), P(k.tiles(Array.from({ length: 13 }, (_, i) => [8 + i * 24, 357, 0, 11, 34]), 3), '#B47A48', stroke('#7A4A2C', 2)), P('M-10 348H310M-10 366H310', null, stroke('#4E5678', 7)), P('M-10 348H310M-10 366H310', null, stroke('#C3CCE6', 3.5)), g({ transform: 'translate(84 350) scale(.76)' }, locomotora(k)));
}
