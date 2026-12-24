// Mapa 3 · El parque de atracciones. Al atardecer, con todas las luces encendidas: entrada, tiovivo, noria y montaña rusa.
import { P, C, E, R, g, stroke, tint, shade, ink, starD, rng, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.atracciones;
const VIVOS = ['#FF5D8F', '#FFC93C', '#37C6D9', '#8C6BE0', '#7ED957', '#FF8A3C'];
const bombillas = (k, pts, r = 6, c = '#FFE27A') => [g({ opacity: 0.4, fill: '#FFC93C' }, pts.map(([x, y]) => C(x, y, r * 2.1))), g({ fill: '#FFF6C9', ...stroke('#E09A1F', 2) }, pts.map(([x, y]) => C(x, y, r)))];

/** Caballito del tiovivo. */
const caballo = (k, x, y, s, c, silla) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [
  P('M0-120V70', null, stroke('#C98A1F', 8)), P('M0-120V70', null, stroke('#FFE08A', 4)),
  P('M-46 6Q-58 26-46 42L-36 40Q-40 24-30 14L20 14Q34 24 26 42L36 44Q50 26 38 4L42-18Q52-20 62-14Q74-16 70-28L50-54Q46-64 40-58Q22-50 14-24H-34Q-52-22-60-2Q-54 0-46 6Z', k.v(c, 0.4, 0.1), k.o(shade(c, 0.1), 4.5)),
  P('M40-58Q18-52 10-24Q22-30 24-38Q32-40 32-48Q40-50 40-58Z', silla, k.o(silla, 3)), P('M-46-18Q-66-20-66 10Q-54 4-46-4Z', silla, k.o(silla, 3)), P('M-18-26H10L6-6H-16Z', k.v(silla), k.o(silla, 3.5)), C(53, -36, 3.6, '#2A2350'),
]);

function noria(k, cx, cy, r) {
  const n = 12, out = [];
  k.pinta(k.halo(cx, cy, r * 1.35, '#FFB7D5', 0.45));
  k.pinta(P(`M${cx - 20} ${cy}L${cx - 190} ${cy + r + 90}M${cx + 20} ${cy}L${cx + 190} ${cy + r + 90}`, null, k.o('#5B3F9E', 30)), P(`M${cx - 20} ${cy}L${cx - 190} ${cy + r + 90}M${cx + 20} ${cy}L${cx + 190} ${cy + r + 90}`, null, stroke('#8C6BE0', 20)), P(`M${cx - 24} ${cy + 6}L${cx - 186} ${cy + r + 70}`, null, stroke('#C9B4FF', 5)));
  // rueda
  const rad = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; rad.push(`M${cx} ${cy}L${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`); }
  const luces = []; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; luces.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  const luces2 = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; luces2.push([cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62]); }
  out.push(P(rad.join(''), null, k.o('#D9447E', 12)), P(rad.join(''), null, stroke('#FFB7D5', 5)), C(cx, cy, r, null, k.o('#D9447E', 22)), C(cx, cy, r, null, stroke('#FF6FA5', 12)), C(cx, cy, r * 0.62, null, k.o('#D9447E', 13)), C(cx, cy, r * 0.62, null, stroke('#FF8FB9', 6)), bombillas(k, luces, 6), bombillas(k, luces2, 4.5),
    C(cx, cy, 52, k.r('#FFC93C'), k.o('#E09A1F', 7)), P(starD(cx, cy, 36, 17), '#FFF6D6', k.o('#E09A1F', 4)));
  k.figura([cx - r - 30, cy - r - 30, 2 * r + 60, 2 * r + 60], out, 'cru-gira', { dur: 80 });
  // cabinas: van rectas porque giran al revés que la rueda (la figura gira y cada cabina compensa)
  for (let i = 0; i < n; i++) {
    const c = VIVOS[i % VIVOS.length], a = i / n * 360;
    k.figura([cx - 42, cy - 20, 84, 104], [P(`M${cx} ${cy}V${cy + 22}`, null, stroke('#5B3F9E', 5)), P(`M${cx - 34} ${cy + 40}Q${cx - 32} ${cy + 16} ${cx} ${cy + 16}Q${cx + 32} ${cy + 16} ${cx + 34} ${cy + 40}Z`, k.v(shade(c, 0.1)), k.o(c, 4)), P(`M${cx - 26} ${cy + 40}V${cy + 58}M${cx + 26} ${cy + 40}V${cy + 58}`, null, stroke(ink(c), 4)), P(`M${cx - 36} ${cy + 56}H${cx + 36}L${cx + 28} ${cy + 80}H${cx - 28}Z`, k.v(c), k.o(c, 4)), i % 3 ? [C(cx - 8, cy + 46, 9, ['#F2C09A', '#A9714B', '#F3C7A3'][i % 3], stroke('#6B432C', 2.5)), C(cx + 11, cy + 47, 8, ['#8A5A3C', '#F2C09A', '#F2C09A'][i % 3], stroke('#6B432C', 2.5))] : null], 'cru-noria', { origen: `50% ${f(20 / 104 * 100)}%`, dur: 80, '--r': `${f(r / 84 * 100)}%`, '--g': `${f(a)}deg` });
  }
}

export function pinta(k) {
  const { d } = k, q = rng('atracciones');
  k.pinta(R(0, 0, 2400, 860, 0, d.lin(['#3B1A6B', [0.3, '#8A2F86'], [0.6, '#F0657C'], [0.85, '#FFB066'], [1, '#FFDf9A']])));
  k.pinta(g({ fill: '#FFFFFF', opacity: 0.8 }, Array.from({ length: 60 }, () => C(q.r(0, 2400), q.r(0, 260), q.r(1, 2.6)))));
  k.pinta(k.halo(560, 700, 520, '#FFE27A', 0.75), C(560, 690, 100, '#FFF0B0'));
  const nubeT = (x, y, s, c, o) => g({ opacity: o }, [E(x, y, 190 * s, 20 * s, c), E(x + 70 * s, y - 16 * s, 110 * s, 18 * s, c), E(x - 80 * s, y + 14 * s, 130 * s, 14 * s, c)]);
  k.pinta(nubeT(900, 300, 1.1, '#FF9DB0', 0.55), nubeT(260, 420, 0.9, '#FFC08A', 0.6), nubeT(2100, 250, 1, '#D9609A', 0.5), nubeT(1160, 520, 0.8, '#FFC08A', 0.6));
  // ciudad y carpas lejanas
  k.pinta(P('M0 720Q200 640 420 690T900 660T1400 690T1900 650T2400 680V860H0Z', '#B5497F', { opacity: 0.75 }), P('M0 800V700L60 640L120 700H190L260 610L330 700H420V740H560L620 660L680 740H800L880 620L960 740H1100L1160 660L1220 740H1330V800Z', '#8E3A82', { opacity: 0.9 }));
  k.pinta(g({ fill: '#FFD98A', opacity: 0.9 }, [[60, 632], [260, 602], [620, 652], [880, 612], [1160, 652]].map(([x, y]) => C(x, y, 5))));
  // montaña rusa: primero los soportes, luego la vía
  const via = [[1760, 760], [1830, 640], [1900, 400], [1990, 250], [2080, 300], [2130, 520], [2190, 680], [2280, 640], [2340, 470], [2420, 330]];
  const sop = k.along(via, 46);
  k.pinta(P(sop.map((p) => `M${f(p.x)} ${f(p.y)}V800`).join('') + 'M1800 720H2400M1860 600H2130M1900 480H2110M1940 360H2090M2290 600H2400', null, stroke('#5A2A78', 9)), P(sop.map((p) => `M${f(p.x - 2)} ${f(p.y)}V800`).join(''), null, stroke('#A66BC9', 3.5)), P('M1860 790L1950 600M1950 790L1900 600M1940 600L2060 380M2060 600L1950 380M2200 790L2320 640M2320 790L2220 690', null, stroke('#7C4699', 5)));
  k.pinta(P(k.smooth(via), null, k.o('#E0326B', 26)), P(k.smooth(via), null, stroke('#FF5D8F', 17)), P(k.smooth(via), null, stroke('#FFC2D6', 4, { transform: 'translate(-2 -5)' })), bombillas(k, k.along(via, 44).map((p) => k.side(p, 15)), 5));
  const vag = (x, y, a, c, cara) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [C(-20, -8, 9, '#3B2A5E'), C(20, -8, 9, '#3B2A5E'), C(-10, -56, 14, ['#F2C09A', '#A9714B', '#F3C7A3'][cara], stroke('#6B432C', 3)), P('M-24-60Q-22-76-10-74Q4-76 4-60Q-10-66-24-60Z', ['#6B432C', '#2B1F2B', '#E2A33C'][cara]), P('M-24-44L-34-72M2-44L14-74', null, stroke(['#F2C09A', '#A9714B', '#F3C7A3'][cara], 7)), eye2(-14, -55), eye2(-5, -55), P('M-14-48Q-9-41-5-48Z', '#7A2540'), P('M-38-14V-40Q-30-46-18-40H20Q36-42 38-14Z', k.v(c), k.o(c, 4.5)), P('M-30-28H28', null, stroke('#FFF3C9', 5))]);
  const eye2 = (x, y) => C(x, y, 2.4, '#2A2350');
  k.figura([1840, 210, 280, 260], [vag(1898, 398, -68, '#37C6D9', 2), vag(1932, 316, -62, '#FFC93C', 1), vag(1980, 252, -32, '#7ED957', 0)], 'cru-sube', { dur: 6 });
  k.pinta(P('M1980 214V130', null, k.o('#5A2A78', 8)));
  k.figura([1978, 122, 76, 46], [P('M1982 126H2046L2030 144L2046 162H1982Z', k.v('#FFC93C'), k.o('#E09A1F', 4))], 'cru-ondea', { origen: '0 50%' });

  // suelo de feria
  k.pinta(P('M0 780Q600 760 1200 776T2400 770V1240H0Z', d.lin(['#F7B48A', [0.25, '#D97E8E'], [1, '#7A3578']])));
  k.pinta(E(300, 1000, 300, 60, '#FFD9A6', { opacity: 0.35 }), E(900, 930, 280, 56, '#FFD9A6', { opacity: 0.35 }), E(1480, 960, 330, 60, '#FFD9A6', { opacity: 0.3 }), E(2080, 960, 280, 60, '#FFD9A6', { opacity: 0.25 }));
  const conf = [[], [], []]; for (let i = 0; i < 90; i++) conf[i % 3].push([q.r(0, 2400), q.r(830, 1230), q.r(0, 180), 13, 7]);
  k.pinta(conf.map((l, i) => P(k.tiles(l, 2), ['#FFE27A', '#8FE6F0', '#FFB7D5'][i], { opacity: 0.6 })));

  // entrada con dos torres
  k.pinta(k.sombra(290, 806, 250, 18, 0.25));
  for (const [x, c] of [[90, '#37C6D9'], [420, '#8C6BE0']]) k.pinta(R(x, 520, 92, 284, 6, k.v('#FFE9C9', 0.2, 0.1), k.o('#D98A5E', 5)), [0, 1, 2].map((i) => R(x + 8 + i * 28, 530, 14, 266, 3, c, { opacity: 0.65 })), P(`M${x - 14} 524L${x + 46} 400L${x + 106} 524Z`, k.v(c), k.o(c, 5)), P(`M${x + 40} 420L${x + 4} 506`, null, stroke('#FFFFFF', 6, { opacity: 0.5 })), C(x + 46, 396, 10, '#FFC93C', k.o('#E09A1F', 4)), k.ventana(x + 28, 590, 36, 56, { luz: true, arco: true }));
  k.pinta(P('M160 560Q300 430 444 560V640Q300 520 160 640Z', k.v('#FF5D8F'), k.o('#D9447E', 6)), P(starD(302, 548, 36, 17), '#FFE27A', k.o('#E09A1F', 5)), P(starD(222, 582, 18, 9), '#FFF3C9'), P(starD(382, 582, 18, 9), '#FFF3C9'), bombillas(k, [[172, 562], [200, 538], [232, 516], [266, 502], [302, 498], [338, 502], [372, 516], [404, 538], [432, 562]], 7));
  // taquilla
  k.pinta(R(196, 690, 90, 114, 6, k.v('#FFF3E0'), k.o('#D98A5E', 5)), k.toldo(186, 662, 110, 30, '#FF5D8F', '#FFF8EC', 6), R(212, 712, 58, 40, 5, k.vv('#5B3F9E', '#8C6BE0'), k.o('#5B3F9E', 4)), k.gato(241, 756, 0.44, '#F2F0FF'), R(204, 752, 74, 10, 4, k.v('#D98A5E'), k.o('#B0603E', 3)));
  // algodón de azúcar y cola
  k.pinta(k.vecino(556, 822, 0.9, { ropa: '#7ED957', piel: '#A9714B', pelo: '#33222B', brazo: 'sube', mood: 'happy', melena: true }), P('M590 762L588 724', null, stroke('#E9C9A0', 5)), P('M560 716Q554 690 578 686Q590 664 608 682Q632 688 622 712Q612 734 590 730Q568 734 560 716Z', k.r('#FF9ECD'), k.o('#E86AA8', 4)));

  // tiovivo
  const tx = 860, ty = 790;
  k.pinta(k.halo(tx, ty - 130, 300, '#FFD27A', 0.5), k.sombra(tx, ty + 16, 220, 26, 0.3), E(tx, ty, 212, 38, k.v('#8C6BE0'), k.o('#5B3F9E', 6)), E(tx, ty - 14, 206, 36, k.v('#FFE3B0'), k.o('#D98A5E', 5)));
  k.pinta(R(tx - 46, ty - 230, 92, 214, 8, k.h('#FFC2D6'), k.o('#D9447E', 5)), [0, 1, 2].map((i) => R(tx - 34 + i * 26, ty - 214, 16, 180, 6, '#FFF3E0', { opacity: 0.8 })));
  k.pinta(P(`M${tx - 170} ${ty - 14}V${ty - 230}M${tx + 170} ${ty - 14}V${ty - 230}`, null, k.o('#E09A1F', 11)), P(`M${tx - 170} ${ty - 14}V${ty - 230}M${tx + 170} ${ty - 14}V${ty - 230}`, null, stroke('#FFE08A', 5)));
  k.pinta(k.figura && null);
  k.figura([tx - 190, ty - 240, 130, 230], [caballo(k, tx - 116, ty - 90, 0.9, '#FFFFFF', '#FF5D8F')], 'cru-trota', { dur: 3 });
  k.figura([tx - 40, ty - 236, 130, 240], [caballo(k, tx + 14, ty - 74, 0.98, '#FFD98A', '#37C6D9')], 'cru-trota', { dur: 3, dl: 1 });
  k.figura([tx + 60, ty - 240, 130, 230], [caballo(k, tx + 124, ty - 90, 0.9, '#C9B4FF', '#FFC93C')], 'cru-trota', { dur: 3, dl: 2 });
  k.figura([tx - 232, ty - 420, 464, 220], [
    P(`M${tx - 220} ${ty - 238}Q${tx - 120} ${ty - 320} ${tx} ${ty - 372}Q${tx + 120} ${ty - 320} ${tx + 220} ${ty - 238}Z`, k.v('#FF5D8F'), k.o('#D9447E', 6)),
    [-150, -52, 52, 150].map((a, i) => P(`M${tx} ${ty - 370}Q${tx + a * 0.6} ${ty - 300} ${tx + a * 1.2 - 22} ${ty - 240}H${tx + a * 1.2 + 24}Q${tx + a * 0.7} ${ty - 300} ${tx} ${ty - 370}Z`, '#FFF3E0', { opacity: 0.92 })),
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => P(`M${tx - 220 + i * 55} ${ty - 238}h55v14a27.5 24 0 0 1-55 0Z`, i % 2 ? '#FFC93C' : '#37C6D9', k.o('#5B3F9E', 3))), bombillas(k, Array.from({ length: 9 }, (_, i) => [tx - 212 + i * 53, ty - 240]), 6), C(tx, ty - 380, 13, '#FFE27A', k.o('#E09A1F', 5)),
  ], '');

  noria(k, 1470, 440, 290);
  k.pinta(k.sombra(1470, 834, 230, 18, 0.3), R(1262, 806, 416, 26, 8, k.v('#5B3F9E'), k.o('#5B3F9E', 5)), bombillas(k, Array.from({ length: 11 }, (_, i) => [1286 + i * 37, 819]), 5));

  // el camino: tablas con bombillas a los lados
  const ruta = [[-60, 1130], ...puntos, [2460, 930]];
  k.pinta(k.senda(ruta, [['#4A1E5C', 96, { transform: 'translate(0 10)', opacity: 0.45 }], ['#5B3F9E', 92], ['#B99AF0', 82]]), P(k.tiles(k.along(ruta, 24).map((p) => [p.x, p.y, p.a, 20, 72]), 3), k.vv('#FFE3B0', '#F2BE86'), stroke('#C98A5E', 2.5)));
  k.pinta(bombillas(k, k.along(ruta, 62).flatMap((p) => [k.side(p, 41), k.side(p, -41)]), 5.5));

  // puestos y detalles entre curvas
  const puesto = (x, y, s, c, dentro) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [k.sombra(0, 4, 110, 16, 0.3), k.halo(0, -90, 130, '#FFE27A', 0.5), R(-86, -150, 172, 150, 6, k.vv('#6A3A9E', '#8C4FB0'), k.o('#5B3F9E', 5)), dentro, R(-94, -62, 188, 62, 6, k.v('#FFE3B0'), k.o('#D98A5E', 5)), [0, 1, 2, 3].map((i) => P(starD(-66 + i * 44, -31, 14, 7), c)), k.toldo(-106, -192, 212, 48, c, '#FFF8EC', 8), bombillas(k, Array.from({ length: 6 }, (_, i) => [-90 + i * 36, -196]), 5)]);
  k.pinta(puesto(440, 1080, 0.92, '#FF8A3C', [-56, 0, 56].map((x, i) => [C(x, -112, 20, k.r(['#FF9ECD', '#9BE7F0', '#FFE27A'][i]), k.o(['#E86AA8', '#37A6C9', '#E09A1F'][i], 3.5)), k.cara(x, -112, 0.7), C(x - 14, -130, 7, ['#FF9ECD', '#9BE7F0', '#FFE27A'][i]), C(x + 14, -130, 7, ['#FF9ECD', '#9BE7F0', '#FFE27A'][i])])));
  k.pinta(puesto(1232, 1126, 0.95, '#37C6D9', [E(-46, -84, 26, 16, '#FFF3E0', k.o('#D98A5E', 3)), [-60, -46, -32].map((x) => C(x, -100, 11, '#FFF6D6', stroke('#E0B060', 2.5))), P('M20-66L30-120H64L74-66Z', k.v('#FF5D8F'), k.o('#D9447E', 3.5)), [34, 48, 62].map((x, i) => C(x, -124 - i % 2 * 8, 12, '#FFF6D6', stroke('#E0B060', 2.5)))]));
  // espejos que deforman
  k.pinta(k.sombra(1860, 1090, 120, 14, 0.3), [[1770, 0.8], [1860, 1.25], [1945, 0.95]].map(([x, w], i) => [P(`M${x - 34} 1086V990Q${x - 34} 950 ${x} 950Q${x + 34} 950 ${x + 34} 990V1086Z`, d.lin(['#E6FBFF', [0.5, '#9AD9EC'], [1, '#D9F5FF']], 0, 0, 1, 1), k.o('#E09A1F', 9)), P(`M${x - 34} 1086V990Q${x - 34} 950 ${x} 950Q${x + 34} 950 ${x + 34} 990V1086Z`, null, stroke('#FFD166', 4)), g({ transform: `translate(${x} 1078) scale(${w * 0.62} ${[0.95, 0.6, 0.78][i]})`, opacity: 0.85 }, [k.vecino(0, 0, 1, { ropa: '#FFC93C', piel: '#F2C09A', mood: i === 1 ? 'happy' : 'open' })])]));
  k.pinta(k.vecino(1900, 1190, 0.98, { ropa: '#FFC93C', piel: '#F2C09A', mood: 'happy', brazo: 'sube' }));
  k.pinta(k.farola(690, 960, 180, { c: '#5B3F9E' }), k.farola(1590, 1000, 170, { c: '#5B3F9E' }), k.farola(2150, 900, 180, { c: '#5B3F9E' }));
  k.pinta(k.vecino(1090, 1120, 0.94, { ropa: '#FF8A3C', piel: '#F3C7A3', pelo: '#C9743C', mood: 'surprised' }), k.vecino(120, 960, 0.95, { ropa: '#37C6D9', piel: '#8A5A3C', pelo: '#2B1F2B', brazo: 'sube' }));
  k.figura([134, 700, 130, 200], [[160, 750, '#FF5D8F'], [196, 730, '#FFC93C'], [226, 760, '#37C6D9']].map(([x, y, c]) => [P(`M${x} ${y + 34}Q${x - 4} 860 158 892`, null, stroke('#FFF3E0', 2.5)), E(x, y, 25, 31, k.r(c), k.o(c, 4)), P(`M${x - 11} ${y - 6}Q${x - 9} ${y - 17} ${x} ${y - 20}`, null, stroke('#FFFFFF', 4.5, { opacity: 0.8 }))]), 'cru-mece', { origen: '20% 100%' });
  // arbustos y verja en primer plano
  k.pinta(k.guirnalda(0, 640, 96, 520, { n: 4, cae: 10 }), k.guirnalda(514, 520, 660, 560, { n: 6, cae: 34 }), k.guirnalda(1080, 560, 1190, 610, { n: 5, cae: 24 }));
  k.pinta(k.mata(40, 1250, 1.4, '#5A2A6E', { flores: ['#FF9ECD', '#FFE27A'] }), k.mata(730, 1250, 1.2, '#5A2A6E', { flores: '#FFE27A' }), k.mata(1620, 1252, 1.4, '#5A2A6E', { flores: ['#8FE6F0', '#FF9ECD'] }), k.mata(2350, 1246, 1.5, '#5A2A6E', { flores: '#FFE27A' }), k.mata(1020, 1256, 1, '#5A2A6E'));
  k.pinta(k.ambiente('#FFE0A0', 0.2, '#2A0A3E', 0.4));
}

export function tarjeta(k) {
  const { d } = k, cx = 176, cy = 150, r = 92;
  k.pinta(R(0, 0, 300, 380, 0, d.lin(['#4A1F78', [0.35, '#B23A86'], [0.7, '#FF8A6B'], [1, '#FFD98A']])), k.halo(60, 250, 150, '#FFE27A', 0.8), C(60, 246, 30, '#FFF0B0'));
  k.pinta(P('M0 270V230L30 200L60 230H90L124 190L160 230H300V290H0Z', '#9A3E86', { opacity: 0.8 }));
  k.pinta(P(`M${cx} ${cy}L${cx - 62} 300M${cx} ${cy}L${cx + 62} 300`, null, k.o('#5B3F9E', 14)), P(`M${cx} ${cy}L${cx - 62} 300M${cx} ${cy}L${cx + 62} 300`, null, stroke('#8C6BE0', 8)));
  const pt = (i, n, R0) => [cx + Math.cos(i / n * Math.PI * 2 - 0.2) * R0, cy + Math.sin(i / n * Math.PI * 2 - 0.2) * R0];
  k.pinta(P(Array.from({ length: 10 }, (_, i) => `M${cx} ${cy}L${pt(i, 10, r).map(f).join(' ')}`).join(''), null, stroke('#FFB7D5', 4)), C(cx, cy, r, null, k.o('#D9447E', 13)), C(cx, cy, r, null, stroke('#FF6FA5', 7)), C(cx, cy, r * 0.55, null, stroke('#FF8FB9', 5)), bombillas(k, Array.from({ length: 20 }, (_, i) => pt(i, 20, r)), 3.4), C(cx, cy, 19, k.r('#FFC93C'), k.o('#E09A1F', 4)));
  k.pinta(Array.from({ length: 10 }, (_, i) => { const [x, y] = pt(i, 10, r), c = VIVOS[i % 6]; return g({ transform: `translate(${f(x)} ${f(y)}) scale(.62)` }, [P('M-26 24Q-24 6 0 6Q24 6 26 24Z', k.v(shade(c, 0.1)), k.o(c, 4)), P('M-28 32H28L22 52H-22Z', k.v(c), k.o(c, 4)), P('M-20 24V34M20 24V34', null, stroke(ink(c), 4))]); }));
  k.pinta(P('M0 296Q150 280 300 296V380H0Z', k.vv('#E88F8E', '#7A3578')));
  k.pinta(g({ transform: 'translate(70 352) scale(.68)' }, [k.halo(0, -90, 120, '#FFE27A', 0.6), R(-86, -150, 172, 150, 6, k.v('#6A3A9E'), k.o('#5B3F9E', 5)), R(-94, -62, 188, 62, 6, k.v('#FFE3B0'), k.o('#D98A5E', 5)), [-40, 0, 40].map((x, i) => P(starD(x, -31, 15, 7), VIVOS[i])), [-46, 4, 50].map((x, i) => [C(x, -100, 22, k.r(['#FF9ECD', '#9BE7F0', '#FFE27A'][i]), k.o('#E86AA8', 3)), k.cara(x, -100, 0.7)]), k.toldo(-106, -192, 212, 48, '#FF5D8F', '#FFF8EC', 8)]));
  k.pinta(k.mata(270, 388, 0.8, '#5A2A6E', { flores: '#FFE27A' }), k.vecino(210, 362, 0.72, { ropa: '#FFC93C', brazo: 'sube', mood: 'happy' }));
}
