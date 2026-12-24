// Mapa 8 · La agencia de detectives. Visto desde arriba: el corcho del despacho con el caso de la tarta desaparecida.
// La senda es el hilo rojo que une las pistas, con chinchetas.
import { el as nodo, P, C, E, R, g, stroke, starD, rng, f } from '../kit.js';
import { POINTS } from '../puntos.js';

const puntos = POINTS.detectives;
const TINTA = '#4A3A3E';

/** Papel con sombra, girado. */
const papel = (k, x, y, w, h, a, dentro, { c = '#FFFDF4', o = '#C9B48E', chin = '#E2513F', r = 4 } = {}) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [
  R(-w / 2 + 7, -h / 2 + 12, w, h, r, '#3A2010', { opacity: 0.32 }), R(-w / 2, -h / 2, w, h, r, c, k.o(o, 3.5)), dentro,
  chin ? [C(3, -h / 2 + 15, 10, '#3A2010', { opacity: 0.3 }), C(0, -h / 2 + 10, 10, k.r(chin), k.o(chin, 3)), C(-3, -h / 2 + 7, 3, '#FFFFFF', { opacity: 0.8 })] : null,
]);
/** Foto instantánea. */
const foto = (k, x, y, w, a, fondo, dentro, chin) => papel(k, x, y, w, w * 1.18, a, [R(-w / 2 + 10, -w * 0.59 + 10, w - 20, w - 24, 3, fondo), dentro], { chin });
const renglones = (x, y, anchos, c = '#A99B8C') => P(anchos.map((w, i) => `M${x} ${y + i * 17}h${w}`).join(''), null, stroke(c, 5));
const huella = (x, y, a, s, c) => g({ transform: `translate(${f(x)} ${f(y)}) rotate(${f(a)}) scale(${s})`, fill: c }, [E(0, 8, 14, 12), C(-15, -8, 6), C(-5, -16, 6.5), C(7, -15, 6.500), C(16, -6, 6)]);
/** Lupa grande. */
const lupa = (k, x, y, r, a, dentro) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [
  g({ transform: 'translate(9 14)', opacity: 0.3 }, [C(0, 0, r, null, stroke('#2A1408', r * 0.2)), P(`M0 ${r}V${r * 2.3}`, null, stroke('#2A1408', r * 0.32))]),
  P(`M0 ${r * 1.06}V${r * 1.3}`, null, k.o('#D9A34A', r * 0.3)), P(`M0 ${r * 1.3}V${r * 2.3}`, null, k.o('#7A3F2A', r * 0.38)), P(`M0 ${r * 1.3}V${r * 2.3}`, null, stroke('#A85A3A', r * 0.24)), P(`M${-r * 0.05} ${r * 1.4}V${r * 2.2}`, null, stroke('#E0A080', r * 0.05)),
  C(0, 0, r, '#DFF4FA', { opacity: 0.55 }), dentro, C(0, 0, r, null, k.o('#D9A34A', r * 0.22)), C(0, 0, r, null, stroke('#F2C860', r * 0.13)), P(`M${-r * 0.62} ${-r * 0.28}A${r * 0.68} ${r * 0.68} 0 0 1 ${-r * 0.1} ${-r * 0.67}`, null, stroke('#FFFFFF', r * 0.11, { opacity: 0.85 })),
]);
const tarta = (k, x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [E(0, 24, 46, 12, '#FFFFFF', k.o('#A9B4CC', 4)), P('M-32 22V-6Q0-16 32-6V22Q0 34-32 22Z', k.v('#F7C9A0'), k.o('#B4742E', 4)), P('M-34-6Q0-24 34-6V4Q26 14 18 4T2 6T-14 4T-34 2Z', k.v('#FF9EC0'), k.o('#D9447E', 4)), C(0, -20, 8, '#E2402F', k.o('#A8261C', 3))]);
const letra = (l, w) => nodo('text', { x: 0, y: w * 0.27, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 600, 'font-size': f(w * 0.76), fill: '#5A3412' }, l);
const ficha = (k, x, y, w, l, a) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [R(-w / 2 + 3, -w / 2 + 6, w, w, 7, '#3A2010', { opacity: 0.3 }), R(-w / 2, -w / 2, w, w, 7, k.v('#FFF0CE', 0.3, 0.1), k.o('#C9964E', 3.5)), letra(l, w)]);

export function pinta(k) {
  const { d } = k, q = rng('detectives');
  // corcho con su marco
  k.pinta(R(0, 0, 2400, 1240, 0, d.rad([[0, '#E9B981'], [0.5, '#D09A62'], [1, '#A46C42']], 0.52, 0.42, 0.75)));
  const m = [[], [], []]; for (let i = 0; i < 620; i++) { const r = q.r(2, 7), x = q.r(0, 2400), y = q.r(0, 1240); m[i % 3].push(`M${f(x - r)} ${f(y)}a${f(r)} ${f(r * 0.6)} ${q.i(0, 90)} 1 0 ${f(r * 2)} 0a${f(r)} ${f(r * 0.6)} 0 1 0 ${f(-r * 2)} 0`); }
  k.pinta(P(m[0].join(''), '#8E5A34', { opacity: 0.35 }), P(m[1].join(''), '#F7D3A0', { opacity: 0.45 }), P(m[2].join(''), '#B47A48', { opacity: 0.6 }));

  // plano del barrio, grande, de fondo
  k.pinta(papel(k, 560, 660, 560, 420, -4, [R(-266, -196, 532, 392, 3, '#DCEBD0'), P('M-266-60Q-120-90-40-20T266 0M-140-196Q-110-40-160 196M90-196Q70-40 130 196M-266 110Q0 90 266 130', null, stroke('#FFFDF4', 24)), P('M-266-60Q-120-90-40-20T266 0M-140-196Q-110-40-160 196M90-196Q70-40 130 196M-266 110Q0 90 266 130', null, stroke('#F0D79A', 13)), [[-230, -160, 60, 60], [-90, -170, 70, 90], [10, -160, 50, 70], [150, -160, 90, 90], [-240, 0, 60, 70], [-90, 10, 130, 60], [160, 40, 90, 60], [-90, 130, 80, 50], [30, 130, 60, 50], [180, 150, 70, 36]].map(([x, y, w, h], i) => R(x, y, w, h, 6, ['#F2A58E', '#B7CDE8', '#F7D38A', '#CDB8E4'][i % 4], stroke('#FFFDF4', 4))), P('M150 60Q190 40 220 70T240 96H150Z', '#8FCBE4'), P('M-90-196L-90 196M90-196V196M-266 0H266', null, stroke('#A9B88E', 3, { opacity: 0.5 }))], { chin: null }));
  k.pinta(C(312, 482, 11, k.r('#3F7FE0'), k.o('#2A55A8', 3)), C(826, 446, 11, k.r('#3F7FE0'), k.o('#2A55A8', 3)));

  // ── el caso: la tarta que falta ──
  k.pinta(papel(k, 156, 300, 230, 150, -3, [R(-104, -56, 208, 26, 3, TINTA), P('M-92-43h60M-20-43h110', null, stroke('#FFFDF4', 8)), R(-104, -20, 90, 76, 2, '#D9CDBB'), tarta(k, -60, 14, 0.62), renglones(0, -12, [96, 90, 98, 80, 60])], { c: '#F4EAD8', o: '#A9977C', chin: '#F2B632' }));
  k.pinta(foto(k, 400, 420, 150, 7, '#BFE3EC', [E(0, 6, 56, 18, '#FFFFFF', k.o('#A9B4CC', 4)), E(0, 4, 38, 10, '#EDF1F8'), g({ fill: '#C98A5A' }, [[-16, 2, 4], [6, 6, 5], [18, 0, 3], [-4, -2, 3], [28, 8, 3]].map(([x, y, r]) => C(x, y, r))), P('M26-44Q28-62 44-60Q60-56 54-42Q50-34 43-30V-20M43-8V-6', null, stroke('#E2513F', 8))], '#E2513F'));
  k.pinta(papel(k, 126, 1010, 170, 200, 5, [P('M-66-60H66M-66-30H66M-66 0H66M-66 30H66M-66 60H66', null, stroke('#BFD4EC', 3)), R(-62, -76, 90, 12, 5, '#3F6FC4'), renglones(-62, -44, [110, 84, 118, 60, 100, 72], '#7A6A6A'), P('M-70-34L-62-26L-50-44', null, stroke('#2FAE6A', 6))], { c: '#FFF7B8', o: '#D9B84A', chin: '#3F9E7C' }));
  k.pinta(g({ transform: 'translate(300 1112) rotate(-6)' }, [C(28, 14, 64, '#3A2010', { opacity: 0.32 }), P('M-20-30Q-70-40-72-6Q-70 30-24 22', null, k.o('#46A9C9', 22)), P('M-20-30Q-70-40-72-6Q-70 30-24 22', null, stroke('#5FC0DE', 12)), C(20, 0, 62, k.r('#5FC0DE'), k.o('#2A7592', 6)), C(20, 0, 46, k.r('#8E5A3E', 0.24, 0.2), k.o('#2A7592', 4)), E(8, -10, 15, 11, '#FFFFFF', { transform: 'rotate(-20 8 -10)' }), E(36, 8, 13, 10, '#FFF3E8'), E(16, 18, 10, 8, '#FFFFFF')]));

  // ── las huellas ──
  k.pinta([[600, 330, 60], [660, 296, 66], [716, 336, 80], [776, 304, 84], [836, 352, 100], [890, 330, 110], [930, 396, 128]].map(([x, y, a], i) => huella(x, y, a, 1.3, i % 2 ? '#8E5A38' : '#7A4A2C')));
  k.pinta(foto(k, 730, 1120, 140, -9, '#F7D9B0', [huella(0, -12, 0, 1.7, '#A8623C'), P('M-46 36H46M-46 30v12M-23 32v8M0 30v12M23 32v8M46 30v12', null, stroke('#7A5A4A', 3))], '#3F7FE0'));
  k.pinta(lupa(k, 1100, 850, 92, -38, [huella(4, -4, 30, 3, '#B4703F')]));
  k.pinta(papel(k, 1080, 1130, 220, 120, 3, [R(-96, -44, 82, 88, 4, '#EFE3F7', k.o('#A98CC9', 3)), P('M-55-32Q-82-30-82 0T-55 34Q-28 30-28 0T-55-32M-55-20Q-70-18-70 2T-60 24M-55-20Q-40-18-40 4T-48 26M-55-8Q-60 6-54 18', null, stroke('#7A55A8', 4)), renglones(2, -26, [84, 70, 88, 50], '#A99B8C')], { chin: '#F2B632' }));
  // gabardina: sombrero y bigote
  k.pinta(g({ transform: 'translate(760 610) rotate(-10)' }, [E(8, 36, 124, 38, '#3A2010', { opacity: 0.3 }), E(0, 20, 120, 36, k.v('#A8764A'), k.o('#6B4326', 6)), P('M-70 14Q-74-66-34-70Q0-50 34-70Q74-66 70 14Q0 34-70 14Z', k.v('#C08A58'), k.o('#6B4326', 6)), P('M-71-2Q0 20 71-2V16Q0 36-71 16Z', k.v('#5E3A2A'), k.o('#3E2418', 4)), P('M-52-44Q-46-56-34-56', null, stroke('#F0C898', 7, { opacity: 0.8 }))]));

  // ── el mensaje en clave ──
  k.pinta(papel(k, 1500, 420, 270, 210, 4, [renglones(-110, -70, [120], '#7A6A6A'), ['▲', '●', '◆', '■', '★', '▲'].map((_, i) => { const x = -100 + i * 40, y = -16, c = ['#E2513F', '#3F7FE0', '#2FAE6A', '#F2A632', '#8C6BE0', '#E2513F'][i]; return [[P(`M${x} ${y - 14}L${x + 15} ${y + 12}H${x - 15}Z`, c), C(x, y, 14, c), P(`M${x} ${y - 16}L${x + 15} ${y}L${x} ${y + 16}L${x - 15} ${y}Z`, c), R(x - 13, y - 13, 26, 26, 3, c), P(starD(x, y, 17, 8), c), P(`M${x} ${y - 14}L${x + 15} ${y + 12}H${x - 15}Z`, c)][i], P(`M${x - 14} ${y + 46}h28`, null, stroke(TINTA, 5))]; }), P('M-110 74Q-60 58-20 74T70 70', null, stroke('#3F6FC4', 5))], { chin: '#2FAE6A' }));
  // rueda de cifrar que gira
  k.pinta(C(1586, 734, 122, '#3A2010', { opacity: 0.3 }), C(1578, 720, 120, k.r('#F2C860'), k.o('#A8741C', 7)), Array.from({ length: 24 }, (_, i) => { const a = i * 15 * Math.PI / 180; return P(`M${f(1578 + Math.cos(a) * 94)} ${f(720 + Math.sin(a) * 94)}L${f(1578 + Math.cos(a) * 112)} ${f(720 + Math.sin(a) * 112)}`, null, stroke('#8E5E18', 5)); }));
  k.figura([1488, 630, 180, 180], [C(1578, 720, 84, k.r('#FFF0CE'), k.o('#A8741C', 5)), Array.from({ length: 8 }, (_, i) => { const a = i * 45, r = 60, x = 1578 + Math.cos(a * Math.PI / 180) * r, y = 720 + Math.sin(a * Math.PI / 180) * r, c = ['#E2513F', '#3F7FE0', '#2FAE6A', '#F2A632'][i % 4]; return i % 2 ? C(x, y, 11, c) : P(starD(x, y, 14, 7), c); }), C(1578, 720, 18, k.r('#C98A2E'), k.o('#8E5E18', 4)), P('M1578 700L1586 654L1570 654Z', '#8E5E18')], 'cru-gira', { dur: 40 });
  k.pinta(['P', 'I', 'S', 'T', 'A'].map((l, i) => ficha(k, 1240 + i * 62, 1130 + (i % 2) * 14, 56, l, [-8, 5, -4, 9, -6][i])), ficha(k, 1600, 1110, 52, '?', 12), ficha(k, 1390, 690, 50, 'Ñ', -14), ficha(k, 1180, 640, 48, 'A', 10));
  // libreta con lápiz
  k.pinta(g({ transform: 'translate(1770 1130) rotate(8)' }, [R(-70, -92, 150, 190, 8, '#3A2010', { opacity: 0.32, transform: 'translate(8 12)' }), R(-76, -96, 150, 190, 8, k.v('#2F6F78'), k.o('#1B4048', 6)), R(-62, -84, 124, 166, 5, '#FFFDF4'), P('M-48-62H48M-48-40H48M-48-18H30M-48 4H44M-48 26H20', null, stroke('#B9AEC0', 5)), [-60, -36, -12, 12, 36, 60].map((x) => P(`M${x} -104V-82`, null, stroke('#E9EDF4', 7)))]), g({ transform: 'translate(1838 1090) rotate(38)' }, [P('M-9-90H9V60L0 86L-9 60Z', '#3A2010', { opacity: 0.3, transform: 'translate(12 4)' }), R(-9, -80, 18, 136, 2, k.h('#F2B632'), k.o('#A8741C', 4)), R(-9, -98, 18, 18, 5, k.v('#FF8FB1'), k.o('#D9447E', 3.5)), P('M-9 56L0 84L9 56Z', '#F7DDB8', k.o('#A8741C', 3.5)), P('M-3 75L0 84L3 75Z', TINTA)]));

  // ── la solución ──
  k.pinta(foto(k, 1990, 1080, 180, -5, '#CFE6D6', [g({ transform: 'translate(0 26)' }, [P('M-44 36Q-46-4 0-8T44 36Z', k.v('#D9A56B'), k.o('#8E5E40', 4)), C(0, -30, 38, k.r('#E9BE8A'), k.o('#8E5E40', 4)), P('M-30-54Q-56-50-52-16Q-38-10-34-32ZM30-54Q56-50 52-16Q38-10 34-32Z', k.v('#A8703F'), k.o('#8E5E40', 4)), k.cara(0, -36, 1.2, { boca: false }), E(0, -22, 9, 6, '#4A2A1C'), P('M-20-14Q0-2 20-14Q22 4 0 4T-20-14Z', '#FFFFFF', stroke('#E9DDF0', 3)), C(16, -44, 7, '#FFFFFF')])], '#E2513F'));
  k.pinta(P('M1996 1064m-104 0a104 96 0 1 0 208 0a100 92 0 1 0-206 10', null, stroke('#E2402F', 9, { opacity: 0.9 })));
  k.pinta(foto(k, 2280, 300, 140, 8, '#F2D9E6', [k.gato(0, 26, 0.72, '#8C7BA8')], '#3F7FE0'), P('M2238 262L2322 344M2322 262L2238 344', null, stroke('#E2402F', 8, { opacity: 0.85 })), foto(k, 1870, 300, 140, -7, '#D9E6F7', [g({ transform: 'translate(0 26)' }, [k.pajaro(0, 0, 1.2, '#46B9A8')])], '#F2B632'), P('M1828 262L1912 344M1912 262L1828 344', null, stroke('#E2402F', 8, { opacity: 0.85 })));
  // sobre con lacre y llave
  k.pinta(g({ transform: 'translate(2070 690) rotate(6)' }, [R(-92, -56, 190, 124, 6, '#3A2010', { opacity: 0.32, transform: 'translate(6 10)' }), R(-95, -62, 190, 124, 6, k.v('#F7E3C0'), k.o('#B4915A', 5)), P('M-93-60L0 14L93-60', null, k.o('#B4915A', 5)), C(0, 14, 24, k.r('#D9343F'), k.o('#8E1F2E', 5)), P(starD(0, 14, 13, 6), '#FF9AA0')]));
  k.pinta(g({ transform: 'translate(2318 740) rotate(24)' }, [g({ transform: 'translate(6 10)', opacity: 0.3 }, [C(0, -40, 30, null, stroke('#3A2010', 15)), P('M0-10V80M0 50H26M0 74H20', null, stroke('#3A2010', 15))]), C(0, -40, 30, null, k.o('#A8741C', 19)), P('M0-10V80M0 50H26M0 74H20', null, k.o('#A8741C', 19)), C(0, -40, 30, null, stroke('#F2C860', 11)), P('M0-10V80M0 50H26M0 74H20', null, stroke('#F2C860', 11))]));
  // linterna, con su haz
  k.pinta(g({ transform: 'translate(2264 1130) rotate(-36)' }, [R(-34, -16, 150, 48, 14, '#3A2010', { opacity: 0.32, transform: 'translate(6 14)' }), R(-10, -20, 130, 40, 12, k.v('#D9343F'), k.o('#8E1F2E', 6)), P('M-10-22L-46-36V36L-10 22Z', k.v('#F2C860'), k.o('#A8741C', 6)), P('M-46-36Q-58 0-46 36', '#FFFBE0', k.o('#A8741C', 5)), R(30, -28, 34, 12, 5, k.v('#3A3550'), k.o('#1E1A30', 4)), P('M84-18V18M98-18V18', null, stroke('#8E1F2E', 5))]));
  // Ratón ayudante con gorra
  k.pinta(g({ transform: 'translate(1330 260)' }, [E(6, 10, 60, 14, '#3A2010', { opacity: 0.3 }), P('M50 0Q96 10 100-26', null, stroke('#E89AAE', 7)), P('M-36 0Q-52-52-6-58Q46-60 48-14Q48 4 36 4H-30Z', k.r('#B9B4C7'), k.o('#6E6684', 5)), C(-26, -62, 17, '#F0B9C6', k.o('#6E6684', 5)), C(6, -66, 17, '#F0B9C6', k.o('#6E6684', 5)), P('M-56-26Q-46-58-10-54Q18-46 12-20Q-10 2-42-10Z', k.r('#CDC8DA'), k.o('#6E6684', 5)), C(-30, -34, 5.5, '#2A2350'), C(-55, -25, 6, '#FF8FB1'), P('M-46-50Q-34-84 0-78Q22-72 16-48Q-14-60-46-50Z', k.v('#A8764A'), k.o('#6B4326', 5)), P('M-46-50Q-64-52-66-42Q-50-38-34-48Z', k.v('#8E5E3A'), k.o('#6B4326', 4))]));

  // el hilo rojo con chinchetas
  const ruta = [...puntos], D = `M${ruta.map((p) => p.join(' ')).join('L')}`;
  k.pinta(P(D, null, stroke('#2A1408', 15, { transform: 'translate(8 15)', opacity: 0.32 })), P(D, null, stroke('#8E1220', 17)), P(D, null, stroke('#E23A3F', 11)), P(k.along(ruta, 15, 0).map((p) => { const [a, b] = k.side(p, -4, 4), [c, e] = k.side(p, 4, -4); return `M${f(a)} ${f(b)}L${f(c)} ${f(e)}`; }).join(''), null, stroke('#FF9A94', 3.5)));
  k.pinta(ruta.map(([x, y]) => [C(x + 8, y + 14, 46, '#2A1408', { opacity: 0.28 }), C(x, y, 45, k.r('#FFF6E0', 0.2, 0.08), k.o('#C9964E', 4))]));

  // marco de madera y luz del flexo
  k.pinta(P('M0 0H2400V1240H0ZM26 26V1214H2374V26Z', k.v('#8E5636', 0.16, 0.2), { 'fill-rule': 'evenodd', ...k.o('#5E3420', 5) }), P('M8 10H2392', null, stroke('#D99A62', 5, { opacity: 0.6 })));
  k.pinta(R(0, 0, 2400, 1240, 0, d.rad([[0, '#FFF3C4', 0.34], [0.5, '#FFE9A8', 0.08], [0.72, '#2A1420', 0.12], [1, '#1E0E1C', 0.66]], 0.5, 0.44, 0.68)));
}

export function tarjeta(k) {
  const { d } = k, q = rng('d-t'), m = [];
  k.pinta(R(0, 0, 300, 380, 0, d.rad([[0, '#E9B981'], [0.6, '#C98F58'], [1, '#8E5A38']], 0.45, 0.4, 0.8)));
  for (let i = 0; i < 70; i++) { const r = q.r(1.5, 4); m.push(`M${f(q.r(0, 300))} ${f(q.r(0, 380))}a${f(r)} ${f(r * 0.6)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r * 0.6)} 0 1 0 ${f(-r * 2)} 0`); }
  k.pinta(P(m.join(''), '#8E5A34', { opacity: 0.4 }), foto(k, 84, 96, 118, -8, '#BFE3EC', [tarta(k, 0, -10, 0.95)], '#F2B632'), papel(k, 226, 92, 112, 120, 7, [renglones(-42, -26, [80, 60, 84, 48]), P('M-42 44h50', null, stroke('#E2513F', 5))], { c: '#FFF7B8', o: '#D9B84A', chin: '#3F9E7C' }));
  k.pinta(P('M84 42L226 38L246 226L52 330', null, stroke('#2A1408', 7, { transform: 'translate(3 6)', opacity: 0.3 })), P('M84 42L226 38L246 226L52 330', null, stroke('#8E1220', 8)), P('M84 42L226 38L246 226L52 330', null, stroke('#E23A3F', 5)), C(246, 226, 9, k.r('#3F7FE0'), k.o('#2A55A8', 3)), C(52, 330, 9, k.r('#F2B632'), k.o('#A8741C', 3)));
  k.pinta(huella(216, 320, 20, 1.1, '#7A4A2C'), huella(258, 296, 30, 1.1, '#7A4A2C'), huella(246, 350, 24, 1.1, '#7A4A2C'), lupa(k, 126, 226, 66, -36, [huella(2, -2, 20, 2.3, '#B4703F')]));
  k.pinta(R(0, 0, 300, 380, 0, d.rad([[0, '#FFF3C4', 0.2], [0.6, '#2A1420', 0], [1, '#1E0E1C', 0.45]], 0.45, 0.4, 0.8)));
}
