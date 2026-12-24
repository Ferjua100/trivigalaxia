// Mapa 12 · La ciudad de los robots. Tarde de cobre: el taller, la plaza de los engranajes, la central de pilas y la torre de antenas.
// La senda es una cinta transportadora.
import { P, C, E, R, g, stroke, tint, shade, spark, rng, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.robots;
const TURQ = '#3FA9A5', COBRE = '#D9823F', CREMA = '#FFF0D2', ACERO = '#8FA3B8', LUZ = '#8FF0DC';

/** Engranaje: contorno con n dientes. */
const dientes = (cx, cy, r, n, alto = r * 0.18) => { let D = ''; const paso = Math.PI * 2 / n; for (let i = 0; i < n; i++) { const a = i * paso, p = (rr, t) => `${f(cx + Math.cos(a + paso * t) * rr)} ${f(cy + Math.sin(a + paso * t) * rr)}`; D += `${i ? 'L' : 'M'}${p(r, 0)}L${p(r + alto, 0.14)}L${p(r + alto, 0.42)}L${p(r, 0.56)}`; } return D + 'Z'; };
const engranaje = (k, cx, cy, r, n, c, { radios = 5 } = {}) => [P(dientes(cx, cy, r, n), k.r(c, 0.3, 0.2), k.o(c, 6)), C(cx, cy, r * 0.74, null, stroke(shade(c, 0.2), 5, { opacity: 0.6 })), Array.from({ length: radios }, (_, i) => { const a = i * Math.PI * 2 / radios; return C(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5, r * 0.15, shade(c, 0.45), k.o(c, 3)); }), C(cx, cy, r * 0.22, k.r(CREMA), k.o(c, 5)), P(`M${f(cx - r * 0.62)} ${f(cy - r * 0.4)}A${f(r * 0.76)} ${f(r * 0.76)} 0 0 1 ${f(cx - r * 0.1)} ${f(cy - r * 0.74)}`, null, stroke('#FFFFFF', r * 0.07, { opacity: 0.5 }))];
const engr = (k, x, y, r, c = '#FFC23C') => [P(dientes(x, y, r, 8), k.r(c), k.o(c, 4)), C(x, y, r * 0.36, shade(c, 0.45))];
const tornillo = (x, y, r = 7) => [C(x, y, r, '#E9EDF4', stroke('#5E6E84', 2.5)), P(`M${x - r * 0.5} ${y - r * 0.5}L${x + r * 0.5} ${y + r * 0.5}`, null, stroke('#5E6E84', 2.5))];
/** Robot vecino. tipo: 'caja' | 'bote' | 'bola' */
function robot(k, x, y, s, c, { tipo = 'caja', brazo = 'baja', mood = 'open', ojo = LUZ, extra, sx = 1 } = {}) {
  const pant = tipo === 'bola' ? E(0, -104, 28, 19, '#22384E', k.o(c, 4)) : R(-29, -124, 58, 38, 12, '#22384E', k.o(c, 4));
  const o = mood === 'happy' ? P('M-19-103Q-12-115-5-103M5-103Q12-115 19-103', null, stroke(ojo, 5)) : [E(-12, -106, 6, 7.5, ojo), E(12, -106, 6, 7.5, ojo), C(-14, -109, 2.2, '#FFFFFF'), C(10, -109, 2.2, '#FFFFFF')];
  return g({ transform: `translate(${x} ${y}) scale(${f(s * sx * 100) / 100} ${s})` }, [
    k.sombra(0, 2, 46, 9), tipo === 'bola' ? [R(-34, -20, 68, 22, 11, k.v('#4E5A70'), k.o('#2F3A50', 4.5)), C(-20, -9, 6, ACERO), C(0, -9, 6, ACERO), C(20, -9, 6, ACERO)] : [P('M-16-26V-6M16-26V-6', null, k.o(ACERO, 13)), P('M-16-26V-6M16-26V-6', null, stroke(ACERO, 8)), P('M-30 0Q-30-12-16-12T-2 0ZM2 0Q2-12 16-12T30 0Z', k.v('#5E6E84'), k.o('#3A485E', 4))],
    P(brazo === 'sube' ? 'M34-62Q58-70 56-98' : 'M34-62Q56-54 50-30', null, k.o(ACERO, 13)), P(brazo === 'sube' ? 'M34-62Q58-70 56-98' : 'M34-62Q56-54 50-30', null, stroke(ACERO, 7)), C(brazo === 'sube' ? 56 : 50, brazo === 'sube' ? -103 : -26, 9, k.r(c), k.o(c, 4)),
    P('M-34-62Q-56-54-50-30', null, k.o(ACERO, 13)), P('M-34-62Q-56-54-50-30', null, stroke(ACERO, 7)), C(-50, -26, 9, k.r(c), k.o(c, 4)),
    tipo === 'bote' ? P('M-32-24Q-38-50-32-76H32Q38-50 32-24Q0-14-32-24Z', k.h(c), k.o(c, 5)) : tipo === 'bola' ? C(0, -48, 36, k.r(c), k.o(c, 5)) : R(-36, -78, 72, 56, 10, k.v(c), k.o(c, 5)),
    R(-15, -62, 30, 22, 5, CREMA, k.o(c, 3.5)), C(-6, -51, 4, '#F0566F'), C(6, -51, 4, '#FFC23C'),
    R(-7, -88, 14, 12, 3, ACERO, k.o(ACERO, 3)), tipo === 'bola' ? E(0, -106, 40, 32, k.r(c), k.o(c, 5)) : R(-40, -136, 80, 56, tipo === 'bote' ? 26 : 14, k.v(c), k.o(c, 5)), pant, o, mood === 'happy' ? null : P('M-6-94Q0-89 6-94', null, stroke(ojo, 3)),
    P('M0-136V-156', null, k.o(ACERO, 5)), C(0, -160, 8, k.r('#F0566F'), k.o('#A82038', 3.5)), extra ?? null,
  ]);
}
const pila = (k, x, y, w, h, c, nivel = 0.7) => [k.sombra(x + w / 2, y + 2, w * 0.7, 10), R(x + w * 0.3, y - h - 18, w * 0.4, 22, 5, k.h(ACERO), k.o(ACERO, 5)), R(x, y - h, w, h, 14, k.h('#3E4C66'), k.o('#22304A', 7)), R(x + w * 0.16, y - h + 22, w * 0.68, h - 44, 8, '#1C2A40', k.o('#22304A', 3)), Array.from({ length: 5 }, (_, i) => R(x + w * 0.22, y - 34 - (i + 1) * (h - 62) / 5 + 6, w * 0.56, (h - 62) / 5 - 7, 5, i < nivel * 5 ? c : '#33445F', i < nivel * 5 ? { opacity: 0.95 } : null)), P(`M${x + w * 0.1} ${y - h + 30}V${y - 30}`, null, stroke('#FFFFFF', 6, { opacity: 0.35 }))];

export function pinta(k) {
  const { d } = k, q = rng('robots');
  k.pinta(R(0, 0, 2400, 900, 0, d.lin(['#F2A65A', [0.35, '#FFCB7D'], [0.7, '#FFE7B0'], [1, '#F7DDA0']])));
  k.pinta(k.halo(1080, 300, 430, '#FFF6CF', 0.95), C(1080, 300, 86, '#FFF3C2'), P(dientes(1080, 300, 98, 18, 12), null, stroke('#FFE39A', 5, { opacity: 0.8 })));
  k.pinta(k.nube(420, 130, 0.9, '#FFF6E3', 0.8), k.nube(1500, 110, 1.1, '#FFF6E3', 0.8), k.nube(2060, 210, 0.7, '#FFF6E3', 0.7));
  // ciudad lejana de tubos y cúpulas
  k.pinta(P('M0 760V470H50V420Q90 370 130 420V520H190V360H260V520H320V440L370 390L420 440V540H500V330H530V290H550V330H580V500H660V430Q720 370 780 430V560H860V400H930V540H1010V470H1090V560H1170V380H1250V500H1330V430Q1380 380 1430 430V560H1520V350H1590V510H1680V450L1720 410L1760 450V560H1850V400H1920V530H2000V360Q2050 310 2100 360V540H2180V440H2260V520H2330V400H2400V760Z', '#E3A468', { opacity: 0.6 }));
  k.pinta(P('M0 780V590H80V540H170V610H260V560Q310 510 360 560V640H460V570H560V620H650V540H740V640H850V590H960V630H1070V550Q1120 500 1170 550V640H1290V580H1400V630H1500V540H1600V620H1720V580H1820V640H1930V560H2040V620H2150V570Q2200 530 2250 570V640H2400V780Z', '#B98A6E', { opacity: 0.7 }), g({ fill: '#FFF3C2', opacity: 0.8 }, Array.from({ length: 34 }, () => R(q.i(0, 2380), q.i(590, 690), 12, 16, 3))));
  // dirigible
  k.figura([600, 90, 330, 200], [P('M620 180Q640 110 770 110T916 180Q900 246 770 246T620 180Z', k.v(TURQ, 0.3, 0.2), k.o('#22706E', 7)), P('M628 160Q770 130 910 160M626 204Q770 230 912 204M770 110V246', null, stroke('#22706E', 5, { opacity: 0.5 })), P('M626 180L600 140V222Z', k.v(COBRE), k.o('#8E4A1C', 5)), R(726, 246, 92, 34, 12, k.v(COBRE), k.o('#8E4A1C', 5)), [742, 768, 794].map((x) => C(x + 4, 263, 8, '#FFF3B8', k.o('#8E4A1C', 3))), k.cara(850, 178, 1.15, { c: '#14403E' })], 'cru-flota', { dur: 8 });
  k.figura([1880, 280, 90, 80], [g({ transform: 'translate(1924 326)' }, [P('M-36-16H36', null, stroke('#5E6E84', 5)), E(-34, -18, 18, 4, '#FFFFFF', { opacity: 0.7 }), E(34, -18, 18, 4, '#FFFFFF', { opacity: 0.7 }), R(-22, -14, 44, 30, 12, k.v('#F0566F'), k.o('#A82038', 4)), E(0, 1, 13, 9, '#22384E'), C(0, 1, 4.5, LUZ)])], 'cru-pasea', { dur: 18, '--a': '240%' });

  // suelo de placas
  k.pinta(P('M0 740H2400V1240H0Z', d.lin(['#E8B981', [0.3, '#CF9A66'], [1, '#8E5E48']])));
  const pl = []; for (let j = 0, y = 760; y < 1240; j++, y += 60 + j * 12) for (let i = -1; i < 14; i++) pl.push(`M${i * 200 + (j % 2) * 100} ${y}h190v${50 + j * 12}h-190Z`);
  k.pinta(P(pl.join(''), null, stroke('#8E5E48', 4, { opacity: 0.35 })), P(pl.filter((_, i) => i % 5 === 0).join(''), '#F2CB95', { opacity: 0.28 }), P('M0 742H2400', null, stroke('#7A4E3C', 7)));

  // ── taller ──
  k.pinta(R(30, 430, 500, 316, 12, k.v(TURQ, 0.24, 0.14), k.o('#22706E', 8)), P('M30 440L60 360H150L170 430M196 430L226 350H316L336 430M362 430L392 360H482L520 440', k.v(COBRE), k.o('#8E4A1C', 7)), [[74, 376], [240, 366], [406, 376]].map(([x, y]) => R(x, y, 60, 38, 6, k.vv('#FFF3B8', '#FFC66B'), k.o('#8E4A1C', 4))));
  k.pinta(R(64, 500, 220, 246, 10, k.vv('#2E4A62', '#4A6A82'), k.o('#22706E', 7)), k.halo(174, 540, 90, '#FFE39A', 0.6), P('M64 520H284M64 542H284', null, stroke('#6E8AA0', 5)), tornillo(80, 480), tornillo(270, 480), tornillo(500, 480), tornillo(310, 480));
  k.pinta(robot(k, 130, 744, 0.8, '#FFC23C', { tipo: 'bote' }), P('M236 746V690L200 640L226 590', null, k.o(COBRE, 21)), P('M236 746V690L200 640L226 590', null, stroke(COBRE, 13)), C(236, 690, 12, CREMA, k.o('#8E4A1C', 4)), C(200, 640, 12, CREMA, k.o('#8E4A1C', 4)), P('M214 586L206 562M236 590L246 566', null, k.o(ACERO, 9)));
  k.figura([166, 516, 100, 70], [spark(206, 552, 22, '#FFF3B8'), spark(232, 540, 14, '#FFFFFF'), spark(190, 536, 11, '#FFE27A')], 'cru-luz', { dur: 1.1 });
  k.pinta(k.puerta(420, 600, 80, 146, COBRE, { arco: true, cristal: true }), R(314, 506, 86, 66, 10, '#22384E', k.o('#22706E', 6)), P('M330 548l14-20 14 12 14-22 14 18', null, stroke(LUZ, 5)), R(318, 610, 76, 100, 8, k.v(CREMA), k.o('#B98A4A', 5)), [0, 1, 2].map((i) => [C(338, 634 + i * 26, 8, ['#F0566F', '#FFC23C', '#7CCB5E'][i], k.o('#B98A4A', 3)), P(`M354 ${634 + i * 26}h28`, null, stroke('#B98A4A', 5))]));
  k.pinta(R(74, 280, 34, 90, 6, k.h(ACERO), k.o(ACERO, 6)), R(66, 268, 50, 18, 6, k.v(ACERO), k.o(ACERO, 5)));
  k.figura([50, 150, 90, 120], [C(92, 256, 16, '#FFF6E3', { opacity: 0.9 }), C(104, 220, 21, '#FFF6E3', { opacity: 0.7 }), C(90, 180, 16, '#FFF6E3', { opacity: 0.5 })], 'cru-humo', { dur: 4 });

  // ── plaza de los engranajes: gira de verdad ──
  k.pinta(P('M640 746L700 660H1100L1160 746Z', k.v('#B9A08E'), k.o('#6E5A50', 7)), P('M700 700H1100', null, stroke('#6E5A50', 4, { opacity: 0.5 })), R(884, 380, 30, 290, 6, k.h(ACERO), k.o(ACERO, 6)));
  k.figura([740, 370, 260, 260], engranaje(k, 870, 500, 104, 14, COBRE), 'cru-gira', { dur: 28 });
  k.figura([952, 470, 190, 190], engranaje(k, 1047, 565, 72, 10, TURQ), 'cru-gira', { dur: 20, '--vuelta': '-360deg' });
  k.figura([636, 500, 160, 160], engranaje(k, 716, 580, 58, 8, '#FFC23C', { radios: 4 }), 'cru-gira', { dur: 16, '--vuelta': '-360deg' });
  k.figura([900, 324, 130, 130], engranaje(k, 965, 389, 46, 8, '#F0566F', { radios: 3 }), 'cru-gira', { dur: 16, '--vuelta': '-360deg' });
  k.pinta(robot(k, 610, 742, 0.72, '#F0566F', { tipo: 'bola', brazo: 'sube', mood: 'happy' }), robot(k, 1160, 742, 0.78, '#7CCB5E', { tipo: 'caja' }));

  // ── central de pilas ──
  k.pinta(P('M1240 430Q1300 340 1420 380T1660 350Q1760 330 1780 440', null, k.o('#22304A', 15)), P('M1240 430Q1300 340 1420 380T1660 350Q1760 330 1780 440', null, stroke('#5E6E84', 8)));
  k.pinta(pila(k, 1236, 746, 120, 320, '#7CE0A8', 1), pila(k, 1396, 746, 140, 390, '#FFC23C', 0.8), pila(k, 1576, 746, 120, 340, '#5FD0F0', 0.6), pila(k, 1722, 746, 84, 240, '#FF7F9A', 0.4));
  k.pinta(P('M1478 470L1444 540H1470L1454 600L1500 520H1472Z', '#FFFFFF', k.o('#C2822A', 5)));
  k.figura([1330, 330, 90, 110], [P('M1352 350L1380 380L1364 386L1394 424', null, stroke('#FFFFFF', 9)), P('M1352 350L1380 380L1364 386L1394 424', null, stroke('#5FD0F0', 4))], 'cru-chispa', { dur: 2.2 });
  k.figura([1530, 320, 90, 110], [P('M1590 334L1562 368L1580 374L1550 412', null, stroke('#FFFFFF', 9)), P('M1590 334L1562 368L1580 374L1550 412', null, stroke('#FFC23C', 4))], 'cru-chispa', { dur: 2.8, dl: 1.1 });
  k.pinta(k.cara(1296, 576, 1.7, { c: '#0F2A2A' }), k.cara(1636, 640, 1.7, { c: '#0F2A3A', mood: 'happy' }));

  // ── torre de antenas ──
  k.pinta(P('M2030 746L2090 260H2170L2230 746Z', k.h('#C9D4E4', 0.2, 0.2), k.o('#5E6E84', 8)), P('M2044 640H2216M2058 530H2202M2070 430H2190M2082 340H2178M2036 700L2208 640M2050 600L2200 530M2064 490L2188 430', null, stroke('#5E6E84', 6, { opacity: 0.55 })), R(2060, 440, 140, 90, 22, k.v(TURQ), k.o('#22706E', 7)), R(2082, 462, 96, 44, 14, '#22384E', k.o('#22706E', 4)), P('M2098 490Q2108 472 2118 490M2142 490Q2152 472 2162 490', null, stroke(LUZ, 6)), k.puerta(2100, 646, 60, 100, COBRE, { arco: true }));
  const parab = (x, y, s, a, c) => g({ transform: `translate(${x} ${y}) rotate(${a}) scale(${s})` }, [P('M0 0V46', null, k.o(ACERO, 12)), P('M-62-26Q0 58 62-26Z', k.v(c), k.o(c, 6)), E(0, -26, 62, 14, k.v(tint(c, 0.4)), k.o(c, 5)), P('M0-24V-66', null, k.o(ACERO, 6)), C(0, -70, 9, k.r('#F0566F'), k.o('#A82038', 4))]);
  k.pinta(parab(2030, 356, 0.8, -42, COBRE), parab(2240, 330, 0.95, 38, '#FFC23C'), parab(1990, 556, 0.56, -50, '#F0566F'), P('M2130 260V130', null, k.o(ACERO, 14)), P('M2130 260V130', null, stroke(ACERO, 8)), P('M2100 226H2160M2108 190H2152M2116 158H2144', null, k.o(ACERO, 8)), C(2130, 122, 15, k.r('#F0566F'), k.o('#A82038', 5)));
  k.figura([2010, 2, 240, 240], [C(2130, 122, 44, null, stroke('#FFFFFF', 6, { opacity: 0.9 })), C(2130, 122, 76, null, stroke('#FFFFFF', 5, { opacity: 0.6 })), C(2130, 122, 108, null, stroke('#FFFFFF', 4, { opacity: 0.35 }))], 'cru-onda', { dur: 2.6 });
  k.pinta(R(1870, 610, 130, 136, 10, k.v('#F2C98E'), k.o('#A8703F', 7)), P('M1862 614Q1870 540 1935 540T2008 614Z', k.v('#F0566F'), k.o('#A82038', 6)), k.ventana(1890, 640, 36, 42, { luz: true, arco: true }), k.puerta(1944, 660, 40, 86, TURQ), C(1935, 532, 8, '#FFC23C', k.o('#C2822A', 4)), R(2270, 560, 140, 186, 12, k.v('#7CCB9E'), k.o('#3F8F68', 7)), P('M2264 566L2280 500H2410V566Z', k.v(COBRE), k.o('#8E4A1C', 6)), k.ventana(2296, 600, 40, 46, { luz: true }), k.ventana(2360, 600, 40, 46, { luz: true }), k.puerta(2320, 664, 46, 82, '#F0566F'));

  // la cinta transportadora
  const ruta = [[-60, 980], ...puntos, [2460, 780]];
  const pat = k.along(ruta, 150);
  k.pinta(P(pat.map((p) => `M${f(p.x)} ${f(p.y + 30)}v46`).join(''), null, stroke('#3A485E', 17)), P(pat.map((p) => `M${f(p.x)} ${f(p.y + 30)}v44`).join(''), null, stroke(ACERO, 9)));
  k.pinta(k.senda(ruta, [['#4A2E28', 98, { transform: 'translate(0 14)', opacity: 0.35 }], ['#8E4A1C', 94], [COBRE, 86], ['#22304A', 70], ['#3A4A64', 62]]));
  k.pinta(P(k.along(ruta, 20).map((p) => { const [a, b] = k.side(p, -29), [c, e] = k.side(p, 29); return `M${f(a)} ${f(b)}L${f(c)} ${f(e)}`; }).join(''), null, stroke('#22304A', 4)));
  k.pinta(P(k.along(ruta, 60).map((p) => { const z = (u, v) => k.side(p, v, u).map(f).join(' '); return `M${z(-9, -15)}L${z(8, 0)}L${z(-9, 15)}`; }).join(''), null, stroke('#FFC23C', 7)));
  const tor = k.along(ruta, 50).flatMap((p) => [k.side(p, 39), k.side(p, -39)]);
  k.pinta(P(tor.map(([x, y]) => `M${f(x - 4)} ${f(y)}a4 4 0 1 0 8 0a4 4 0 1 0-8 0`).join(''), CREMA, stroke('#8E4A1C', 2)));

  // vecinos y cacharros entre curvas
  k.pinta(robot(k, 350, 1010, 0.92, TURQ, { tipo: 'bote', brazo: 'sube', mood: 'happy' }), R(120, 900, 72, 54, 6, k.v('#D9A66E'), k.o('#8E5E40', 5)), P('M120 926H192', null, stroke('#A8723F', 5)), tornillo(140, 890, 12), engr(k, 172, 884, 18));
  k.pinta(g({ transform: 'translate(720 1010)' }, [k.sombra(0, 4, 60, 10), R(-40, -60, 80, 60, 12, k.v('#F2C98E'), k.o('#A8703F', 5)), E(0, -60, 40, 10, k.v('#FFE3B8'), k.o('#A8703F', 4)), P('M0-64Q-6-90-24-98M0-64Q6-96 24-106', null, stroke(ACERO, 6)), g({ transform: 'translate(-28 -106)' }, engr(k, 0, 0, 17)), g({ transform: 'translate(28 -114)' }, engr(k, 0, 0, 21, '#F0566F')), k.cara(0, -28, 0.9)]));
  k.pinta(robot(k, 800, 1140, 1.0, '#9A7BE8', { tipo: 'bola' }), g({ transform: 'translate(900 1160)' }, [k.sombra(0, 2, 50, 9), R(-38, -44, 66, 30, 12, k.v(COBRE), k.o('#8E4A1C', 5)), R(16, -70, 42, 34, 10, k.v(COBRE), k.o('#8E4A1C', 5)), P('M20-68L12-88L32-76ZM52-68L58-88L42-76Z', k.v(COBRE), k.o('#8E4A1C', 4)), C(30, -54, 4.5, LUZ), C(46, -54, 4.5, LUZ), P('M-28-16V0M-12-16V0M10-16V0M22-16V0', null, k.o(ACERO, 8)), P('M-38-34Q-60-44-52-66', null, k.o(ACERO, 6)), C(-52, -70, 6, '#F0566F')]));
  k.pinta(robot(k, 1500, 1030, 0.98, '#FFC23C', { brazo: 'sube' }), g({ transform: 'translate(1610 1040)' }, [k.sombra(0, 2, 52, 9), R(-42, -52, 84, 50, 9, k.v('#5FB0CC'), k.o('#2F7592', 5)), P('M-22-52V-66H22V-52', null, k.o('#2F7592', 8)), P('M-10-40L-20-22H-6L-12-8L10-28H-2L8-40Z', '#FFE27A', k.o('#C2822A', 3))]));
  k.pinta(robot(k, 1380, 1190, 0.86, '#F0566F', { tipo: 'bote', sx: -1 }), robot(k, 2010, 990, 0.9, '#5FB0CC', { tipo: 'bola', brazo: 'sube', mood: 'happy' }), robot(k, 2250, 1130, 1.04, COBRE, { mood: 'happy' }), k.farola(1880, 940, 150, { c: '#5E6E84', luz: LUZ }), k.farola(580, 1190, 170, { c: '#5E6E84', luz: LUZ }), k.farola(1150, 950, 150, { c: '#5E6E84', luz: LUZ }));
  // primer plano: tuberías y engranajes a medio asomar
  k.pinta(P(dientes(60, 1270, 110, 14), k.v('#7A4A3A'), k.o('#4A2A22', 8)), C(60, 1270, 78, null, stroke('#A8684E', 7)), C(60, 1270, 40, '#4A2A22'), P(dientes(2360, 1290, 130, 16), k.v('#7A4A3A'), k.o('#4A2A22', 8)), C(2360, 1290, 92, null, stroke('#A8684E', 7)), C(2360, 1290, 46, '#4A2A22'), P('M1040 1250V1200Q1040 1180 1060 1180H1240Q1260 1180 1260 1200V1250', null, k.o('#5E6E84', 34)), P('M1040 1250V1200Q1040 1180 1060 1180H1240Q1260 1180 1260 1200V1250', null, stroke('#7F92AA', 22)), P('M1066 1174H1236', null, stroke('#C9D4E4', 5)), R(1130, 1158, 40, 44, 6, k.v(COBRE), k.o('#8E4A1C', 5)));
  k.pinta(k.ambiente('#FFF3C9', 0.24, '#3A1E2E', 0.34));
}

export function tarjeta(k) {
  const { d } = k;
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#F2A65A', [0.5, '#FFD592'], [1, '#FFE7B0']])), k.halo(70, 90, 120, '#FFF6CF', 0.95), C(70, 90, 26, '#FFF3C2'), P('M0 290V180H30V150Q54 122 78 150V210H120V130H156V220H200V160L226 134L252 160V220H300V290Z', '#D9A06E', { opacity: 0.75 }));
  k.pinta(engranaje(k, 236, 96, 52, 11, TURQ), engranaje(k, 166, 58, 24, 8, '#F0566F', { radios: 3 }), R(0, 286, 300, 100, 0, k.vv('#CF9A66', '#8E5E48')), P('M0 288H300', null, stroke('#7A4E3C', 5)));
  k.pinta(pila(k, 14, 300, 56, 130, '#7CE0A8', 1), robot(k, 156, 326, 1.32, COBRE, { brazo: 'sube', mood: 'happy' }));
  k.pinta(R(-10, 330, 320, 44, 0, '#8E4A1C'), R(-10, 334, 320, 36, 0, '#3A4A64'), P(Array.from({ length: 16 }, (_, i) => `M${i * 20} 334v36`).join(''), null, stroke('#22304A', 3.5)), P([40, 100, 160, 220, 280].map((x) => `M${x - 7} 342l12 10l-12 10`).join(''), null, stroke('#FFC23C', 6)), R(-10, 326, 320, 9, 4, k.v(COBRE), k.o('#8E4A1C', 3)), R(-10, 368, 320, 9, 4, k.v(COBRE), k.o('#8E4A1C', 3)));
}
