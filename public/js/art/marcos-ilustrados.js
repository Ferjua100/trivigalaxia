// TriviGalaxia · Arte — los marcos de los gigantes de los ocho últimos mapas de crucigramas (castillo… granja) y el del ajedrez. Las reglas, en marcos-gigantes.js.
// Se piden solo cuando hay que pintar uno (avatars.js): la primera carga del juego no pesa más por ellos.
import { g, P, C, E, f, stroke, tint, shade, ink, starD, spark, polar, use } from './core.js';
import { around, at, recto, arco, brillo, banda } from './marcos-gigantes.js';

export const GIANT_FRAMES_2 = {
  /* El castillo: muralla con sus almenas, dos torres con bandera y el portón con el rastrillo. */
  castle({ cs, d, anim }) {
    const [piedra, osc, rojo, oro] = cs, ip = ink(osc, 0.62), lg = d.lin([[0, tint(piedra, 0.5)], [0.5, piedra], [1, tint(osc, 0.15)]], 0.15, 0, 0.85, 1);
    const almena = d.sym(g(null, [P('M-5.4 2V-6.4Q-5.4-8-3.8-8H3.8Q5.4-8 5.4-6.4V2Z', d.lin([[0, tint(piedra, 0.5)], [1, piedra]]), stroke(ip, 1.9)), P('M-2.6-5.4H1.6', null, stroke('#FFFFFF', 1.5, { opacity: 0.7 }))]));
    const torre = (sg) => [
      P('M0-15V-29', null, stroke(ip, 3.6)), P('M0-15V-29', null, stroke(tint(oro, 0.3), 1.6)), g({ transform: `scale(${sg} 1)` }, [g({ class: anim ? 'tga-flick' : null }, [P('M.8-29.6Q6-32.4 10-29T17.4-29L14-24.6L17.4-20.2Q13-18 9.4-20.4T.8-20.6Z', d.lin([[0, tint(rojo, 0.25)], [1, rojo]]), stroke(ink(rojo, 0.5), 1.7))])]),
      P('M-9.6 9V-10H9.6V9Z', d.lin([[0, tint(piedra, 0.35)], [0.45, piedra], [1, osc]], 0, 0, 1, 0), stroke(ip, 2)), P('M-12-8V-16.6H-6.8V-13.4H-2.7V-16.6H2.7V-13.4H6.8V-16.6H12V-8Z', d.lin([[0, tint(piedra, 0.55)], [1, piedra]]), stroke(ip, 2)), P('M0-3.6V3', null, stroke(ip, 4)),
    ];
    return [
      around(18, (i, a) => at(a, 54.4, [use(almena)], { s: 1.12 }), -90),
      banda(50.4, 9, lg, ip, false),
      P(around(20, (i, a) => `M${polar(50, 50, 46.2, a).join(' ')}L${polar(50, 50, 50.4, a).join(' ')}M${polar(50, 50, 50.4, a + 9).join(' ')}L${polar(50, 50, 54.6, a + 9).join(' ')}`).join(''), null, stroke(ip, 1.2, { opacity: 0.6 })), C(50, 50, 50.4, null, { stroke: ip, 'stroke-width': 1.1, opacity: 0.55 }), brillo(53, 1.7, 0.7),
      recto(218, 57, torre(-1), { s: 0.86 }), recto(322, 57, torre(1), { s: 0.86 }),
      // portón
      recto(90, 52, [P('M-16 13V-3A16 16 0 0 1 16-3V13Z', d.lin([[0, tint(piedra, 0.5)], [1, piedra]]), stroke(ip, 2.2)), P('M-10.6 13V-2.6A10.6 10.6 0 0 1 10.6-2.6V13Z', '#6B3F1E', stroke('#3A1E0C', 1.8)), P('M-5.4-10.6V13M0-13V13M5.4-10.6V13M-10-2H10M-10.4 5H10.4', null, stroke(tint(oro, 0.12), 1.9)), P('M-13.4-6L-11-7.6M13.4-6L11-7.6M-6-15L-5-12.4M6-15L5-12.4', null, stroke(ip, 1.3, { opacity: 0.6 })), P('M-6.6-15.6H6.6V-9.4Q6.6-4.6 0-2.4Q-6.6-4.6-6.6-9.4Z', d.lin([[0, tint(rojo, 0.25)], [1, rojo]]), stroke(tint(oro, 0.1), 2)), P(starD(0, -9.8, 3.7, 1.8), oro)]),
    ];
  },

  /* La pastelería: bizcocho con glaseado que chorrea, fideos de colores, frutas y tres velas encendidas. */
  cake({ cs, d, anim }) {
    const [rosa, crema, choco, fresa] = cs, ic = ink(choco, 0.6), ir = '#B3447A', confites = ['#FFD23F', '#5CC8E8', '#8E5BD0', '#FFFFFF', '#6BCB5E'];
    const gotas = Array.from({ length: 15 }, (_, i) => [i * 24 + ((i * 7) % 5) * 1.2, [1.6, 5.4, 3, 6.4, 2.4][(i * 3) % 5]]);
    // cada gota baja recta hacia fuera y acaba en redondo; entre dos, el borde del glaseado
    const borde = gotas.map(([a, l], i) => { const q = (r, x) => polar(50, 50, r, x).join(' '), R0 = 53, R1 = 52.4 + l; return `${i ? 'L' : 'M'}${q(R0, a - 6.6)}Q${q(R0 + 0.8, a - 4.2)} ${q(R0 + 2, a - 4)}L${q(R1, a - 3.8)}A3.6 3.6 0 0 1 ${q(R1, a + 3.8)}L${q(R0 + 2, a + 4)}Q${q(R0 + 0.8, a + 4.2)} ${q(R0, a + 6.6)}`; }).join('');
    const vela = (c) => [P('M-2.7 5V-9.4Q-2.7-10.4-1.7-10.4H1.7Q2.7-10.4 2.7-9.4V5Z', c, stroke(ink(c, 0.5), 1.6)), P('M-2.4-2.6L2.4-5.6M-2.4 2.4L2.4-.6', null, stroke('#FFFFFF', 1.7)), g({ class: anim ? 'tga-flick' : null }, [C(0, -15, 7, d.rad([[0, '#FFE27A', 0.7], [1, '#FFE27A', 0]], 0.5, 0.5, 0.5)), P('M0-21.4C4.4-17 3.8-11.6 0-11.4C-3.8-11.6-4.4-17 0-21.4Z', d.lin([[0, '#FF8A2B'], [1, '#FFD23F']]), stroke('#B3481A', 1.4)), P('M0-16.4Q1.8-14 0-12.8Q-1.8-14 0-16.4Z', '#FFF8DC')])];
    const fresita = [P('M0 9.6Q-9.4 4-8.4-2.6Q-6.4-7.4 0-5.6Q6.4-7.4 8.4-2.6Q9.4 4 0 9.6Z', d.lin([[0, tint(fresa, 0.2)], [1, shade(fresa, 0.12)]]), stroke(ink(fresa, 0.5), 1.8)), P('M-3.6 0V1.4M3.6 0V1.4M0 3.4V4.8M0-2.4V-1', null, stroke('#FFE9A8', 1.5)), P('M0-4.6L-6.6-4.2L-3.6-8.4L0-11L3.6-8.4L6.6-4.2Z', '#5DBB4F', stroke('#2C6B2A', 1.5))];
    return [
      
      C(50, 50, 51, null, { stroke: ic, 'stroke-width': 13.2 }), C(50, 50, 51, null, { stroke: d.lin([[0, tint(choco, 0.3)], [1, choco]]), 'stroke-width': 10.4 }),
      P(`${borde}ZM4 50A46 46 0 1 0 96 50A46 46 0 1 0 4 50Z`, d.lin([[0, tint(rosa, 0.25)], [0.6, rosa], [1, shade(rosa, 0.1)]], 0.15, 0, 0.85, 1), { ...stroke(ir, 2), 'fill-rule': 'evenodd' }), C(50, 50, 46, null, { stroke: ir, 'stroke-width': 3.6 }), C(50, 50, 46, null, { stroke: crema, 'stroke-width': 1.8 }),
      brillo(51, 2, 0.85), recto(249, 50, vela('#5CC8E8'), { s: 0.72 }), recto(270, 50.4, vela(tint(fresa, 0.12)), { s: 0.72 }), recto(291, 50, vela('#A884E8'), { s: 0.72 }),
      P(k5(24, 50.6).map(([x, y, a], i) => (i % 5 ? '' : `M${x} ${y}l${f(Math.cos(a) * 3)} ${f(Math.sin(a) * 3)}`)).join(''), null, stroke(confites[0], 2.2)), [1, 2, 3, 4].map((n) => P(k5(24, 50.6).map(([x, y, a], i) => (i % 5 === n ? `M${x} ${y}l${f(Math.cos(a) * 3)} ${f(Math.sin(a) * 3)}` : '')).join(''), null, stroke(confites[n], 2.2))),
      recto(90, 53, fresita, { s: 1.24 }), recto(62, 53.6, [C(0, 0, 5.4, d.rad([[0, '#8FA8F5'], [1, '#4058B8']]), stroke('#222E6E', 1.6)), P(starD(0, -0.6, 2.6, 1.2), '#222E6E')], { s: 1.15 }), recto(118, 53.6, [C(0, 0, 5.4, d.rad([[0, '#8FA8F5'], [1, '#4058B8']]), stroke('#222E6E', 1.6)), P(starD(0, -0.6, 2.6, 1.2), '#222E6E')], { s: 1.15 }),
      recto(8, 54, fresita.map((n) => n.cloneNode(true)), { s: 0.84, giro: 14 }), recto(172, 54, fresita.map((n) => n.cloneNode(true)), { s: 0.84, giro: -14 }),
    ];
  },

  /* La aldea de la nieve: aro de hielo con nieve encima, copos y una bufanda anudada abajo. */
  snow({ cs, d, anim, tw }) {
    const [hielo, azul, rojo] = cs, ia = '#2B6E9E', ir = ink(rojo, 0.5);
    const copo = (r) => { let D = ''; for (let i = 0; i < 6; i++) { const a = i * 60 - 90, q = (x, b) => polar(0, 0, x, b).join(' '); D += `M0 0L${q(r, a)}M${q(r * 0.92, a - 24)}L${q(r * 0.56, a)}L${q(r * 0.92, a + 24)}`; } return [P(D, null, stroke(ia, 4.6)), P(D, null, stroke('#FFFFFF', 2.3))]; };
    const nieve = 'M15 14Q12 4 22 2Q24-6 34-4Q40-12 50-9Q60-13 67-4Q77-6 79 2Q88 4 85 14Q80 9 74 11Q68 3 60 6Q50 0 40 6Q32 3 26 11Q20 9 15 14Z';
    return [
      [200, 232, 308, 340, 28, 152].map((a, i) => recto(a, 58, copo([7.4, 8.8, 8.8, 7.4, 8, 8][i]), { cls: anim ? `tga-wob tga-d${(i % 5) + 1}` : null })),
      banda(49.8, 7.4, d.lin([[0, '#FFFFFF'], [0.45, hielo], [1, azul]], 0.15, 0, 0.85, 1), ia, false),
      P([190, 216, 330, 356, 20, 44, 136, 160].map((a) => `M${polar(50, 50, 47.4, a).join(' ')}L${polar(50, 50, 52, a + 5).join(' ')}`).join(''), null, stroke('#FFFFFF', 1.8, { opacity: 0.9 })),
      P(nieve, d.lin([[0, '#FFFFFF'], [1, '#D3ECFB']]), stroke(ia, 2)), P('M27-1Q31-2 33 0M44-5Q50-8 55-5', null, stroke('#A9D6EF', 1.7)),
      // bufanda
      P('M42 98L32 109.6L41.4 113L51 103Z', d.lin([[0, rojo], [1, shade(rojo, 0.15)]]), stroke(ir, 1.9)), P('M54 101L59 113L68.4 109.4L62 97Z', d.lin([[0, tint(rojo, 0.15)], [1, rojo]]), stroke(ir, 1.9)), P('M37 104.6L45.4 107.8M57.4 107.8L65.4 104.8', null, stroke('#FFFFFF', 3)),
      P(arco(50.2, 40, 140), null, stroke(ir, 12.8, { 'stroke-linecap': 'butt' })), P(arco(50.2, 41.4, 138.6), null, stroke(d.lin([[0, tint(rojo, 0.2)], [1, rojo]]), 9.4, { 'stroke-linecap': 'butt' })), P([48, 60, 72, 108, 120, 132].map((a) => `M${polar(50, 50, 46, a).join(' ')}L${polar(50, 50, 54.4, a).join(' ')}`).join(''), null, stroke('#FFFFFF', 3.2, { 'stroke-linecap': 'butt' })),
      P('M42 95.4Q50 92 58 95.4Q61 101 57.6 106Q50 109 42.4 106Q39 101 42 95.4Z', d.lin([[0, tint(rojo, 0.3)], [1, rojo]]), stroke(ir, 2)), P('M45 98.4Q50 96.4 55 98.4', null, stroke('#FFFFFF', 1.6, { opacity: 0.7 })),
      g({ fill: '#FFFFFF', stroke: ia, 'stroke-width': 0.6 }, [spark(...polar(50, 50, 51, 214), 3.8, false, { class: tw(1) }), spark(...polar(50, 50, 51, 4), 3.4, false, { class: tw(3) })]),
    ];
  },

  /* El oeste: la rueda de la diligencia, con su llanta de hierro, los radios y una herradura de la suerte. */
  wagon({ cs, d }) {
    const [madera, osc, oro] = cs, im = ink(osc, 0.7), io = ink(oro, 0.5), lm = d.lin([[0, tint(madera, 0.5)], [0.55, tint(madera, 0.1)], [1, osc]], 0.15, 0, 0.85, 1);
    const radio = d.sym(g(null, [P('M-2.6 4V-10H2.6V4Z', d.lin([[0, tint(madera, 0.45)], [1, osc]], 0, 0, 1, 0), stroke(im, 1.8))]));
    const herradura = 'M-9.6 9.6Q-15-8 0-10.4Q15-8 9.6 9.6L4.6 8.6Q8-4 0-5Q-8-4-4.6 8.6Z';
    return [
      around(12, (i, a) => at(a, 52, [use(radio)], { s: 1.1 }), -75),
      C(50, 50, 60.6, null, { stroke: im, 'stroke-width': 8 }), C(50, 50, 59.6, null, { stroke: lm, 'stroke-width': 4.4 }), C(50, 50, 63, null, { stroke: '#8D97AE', 'stroke-width': 2.2 }), P(arco(63, 200, 262), null, stroke('#E4E9F2', 1.7)),
      P(around(7, (i, a) => `M${polar(50, 50, 57.6, a).join(' ')}L${polar(50, 50, 61.8, a).join(' ')}`, -60).join(''), null, stroke(im, 1.5, { opacity: 0.8 })),
      g({ fill: '#E4E9F2', stroke: '#3A4256', 'stroke-width': 1 }, around(12, (i, a) => C(...polar(50, 50, 59.6, a), 1.5, false), -75)),
      banda(48, 4.2, d.lin([[0, tint(oro, 0.5)], [0.5, oro], [1, shade(oro, 0.25)]], 0.15, 0, 0.85, 1), io, false), brillo(48.6, 1.3, 0.8),
      recto(90, 53.4, [P(herradura, d.lin([[0, tint(oro, 0.6)], [0.5, oro], [1, shade(oro, 0.22)]]), stroke(io, 2.2)), g({ fill: io }, [[-9.8, 2.4], [-9, -4], [-4.4, -7.8], [4.4, -7.8], [9, -4], [9.8, 2.4]].map(([x, y]) => C(x, y, 1.15, false))), P('M-10.6-3Q-8.6-8.6-3-9.4', null, stroke('#FFFFFF', 1.3, { opacity: 0.8 }))], { s: 1.12 }),
    ];
  },

  /* El tren nocturno: una vía que da la vuelta al cielo, con estrellas y la locomotora de frente. */
  rails({ cs, d, anim, tw }) {
    const [noche, acero, oro] = cs, io = ink(oro, 0.48), it = '#4A2A12';
    const traviesa = d.sym(P('M-3-8.4H3V8.4H-3Z', d.lin([[0, '#C98A52'], [1, '#8E5426']]), stroke(it, 1.5)));
    const carril = (r) => [C(50, 50, r, null, { stroke: '#141B36', 'stroke-width': 4.6 }), C(50, 50, r, null, { stroke: d.lin([[0, '#F4F7FC'], [0.5, acero], [1, shade(acero, 0.25)]], 0.15, 0, 0.85, 1), 'stroke-width': 2.4 })];
    const loco = [
      P('M-13 6L-15.6 13H15.6L13 6Z', d.lin([[0, '#E2514A'], [1, '#B3262C']]), stroke('#5E1014', 1.9)), P('M-8 7L-9 12.6M-2.8 7V12.6M2.8 7V12.6M8 7L9 12.6', null, stroke('#5E1014', 1.3)),
      P('M-4.6-13L-6.6-20H6.6L4.6-13Z', '#3A4A62', stroke('#141B36', 1.9)), P('M-7.6-20H7.6', null, stroke(oro, 2.8)),
      C(0, -2.6, 12.6, d.rad([[0, '#5CC79A'], [0.6, '#2F8A62'], [1, '#1F5B42']]), stroke('#0F3526', 2.2)), C(0, -2.6, 9.4, null, stroke(oro, 1.5)),
      C(0, -2.6, 5.6, d.rad([[0, '#FFFFFF'], [0.6, '#FFF3B0'], [1, oro]]), stroke(io, 1.7)), P('M-9.6 7.4A3 3 0 1 0-9.5 7.4M9.5 7.4A3 3 0 1 0 9.6 7.4', null, stroke(oro, 1.5)),
    ];
    return [
      C(50, 50, 53, null, { stroke: '#0E1530', 'stroke-width': 19.6 }), C(50, 50, 53, null, { stroke: d.lin([[0, tint(noche, 0.25)], [1, noche]]), 'stroke-width': 16.6 }),
      around(26, (i, a) => at(a, 53, [use(traviesa)])), carril(48.6), carril(57.4),
      [[238, 1], [302, 1], [206, 0.72], [334, 0.72], [270, 1.24]].map(([a, s], i) => recto(a, 55, [P(starD(0, 0, 9, 4.3), d.lin([[0, '#FFF6C9'], [1, oro]]), stroke(io, 1.9))], { s, cls: anim ? `tga-wob tga-d${i + 1}` : null })),
      g({ fill: '#FFF6D0', opacity: anim ? null : 1 }, [[20, 2.2], [160, 2.2], [44, 1.7], [136, 1.7]].map(([a, r], i) => C(...polar(50, 50, 53, a), r, false, { class: tw(i), stroke: '#0E1530', 'stroke-width': 1.2 }))),
      C(50, 100, 24, d.rad([[0, '#FFF3B0', 0.6], [1, '#FFF3B0', 0]], 0.5, 0.5, 0.5)), recto(90, 49.6, loco, { s: 0.98 }),
    ];
  },

  /* El aeropuerto: el cielo con sus nubes y un avión que da la vuelta dejando su estela. */
  plane({ cs, d, anim }) {
    const [cielo, blanco, azul, naranja] = cs, ia = '#24528C';
    const nube = d.sym(g(null, [P('M-13 6Q-18 5-17-.4Q-15.6-5-10.6-4Q-8-12 0-10.4Q5-13 9-7.4Q16-8 16.6-1.4Q17 5 12 6Z', d.lin([[0, blanco], [1, '#CFE6F7']]), stroke(ia, 2)), P('M-9.6-.6Q-8-4.6-4.6-5M2-7Q5-8 7-5.4', null, stroke('#9CC6E8', 1.4))]));
    const avion = [
      P('M-2.4-2L-15 8V12L-2.2 7.4ZM2.4-2L15 8V12L2.2 7.4Z', d.lin([[0, tint(naranja, 0.25)], [1, naranja]]), stroke(ink(naranja, 0.42), 1.9)), P('M-1.6 13L-7 17.6V20.4L0 18.6L7 20.4V17.6L1.6 13Z', d.lin([[0, tint(naranja, 0.25)], [1, naranja]]), stroke(ink(naranja, 0.42), 1.8)),
      P('M0-17Q4.4-13 4.4-5L3.2 16Q0 19-3.2 16L-4.4-5Q-4.4-13 0-17Z', d.lin([[0, '#FFFFFF'], [1, '#DDE8F5']], 0, 0, 1, 0), stroke(ia, 2)), P('M-2.8-10.4Q0-12.6 2.8-10.4L2.6-8Q0-9.4-2.6-8Z', azul), P('M0-4V11', null, stroke(naranja, 1.7)),
    ];
    return [
      banda(50.2, 8.2, d.lin([[0, '#6FC2F5'], [0.55, cielo], [1, '#8AD0F7']], 0.15, 0, 0.85, 1), ia, false), brillo(52.6, 1.6, 0.9),
      P(arco(51, 120, 294), null, stroke('#FFFFFF', 3.2, { 'stroke-dasharray': '6 6.4' })), P(arco(51, 340, 410), null, stroke('#FFFFFF', 1.8, { opacity: 0.75, 'stroke-dasharray': '.1 5.4' })),
      recto(204, 55, [use(nube)], { s: 0.86, cls: anim ? 'tga-sway tga-d1' : null }), recto(250, 56, [use(nube)], { s: 0.66, cls: anim ? 'tga-sway tga-d3' : null }), recto(8, 53, [use(nube)], { s: 0.68, cls: anim ? 'tga-sway tga-d2' : null }),
      recto(68, 55, [use(nube)], { s: 0.92 }), recto(112, 55, [use(nube)], { s: 0.92 }), recto(90, 55.6, [use(nube)], { s: 1.24 }),
      at(316, 57, avion, { s: 0.96, giro: 90, cls: anim ? 'tga-wob' : null }),
    ];
  },

  /* La escuela de magia: aro encantado con estrellas, una varita que suelta chispas y un frasco. */
  sparks({ cs, d, anim, tw }) {
    const [morado, lila, oro] = cs, im = ink(morado, 0.42), io = ink(oro, 0.46);
    const onda = (fase, r = 50.2, k = 4) => { let D = ''; for (let i = 0; i <= 90; i++) D += `${i ? 'L' : 'M'}${polar(50, 50, r + k * Math.sin((i / 90 * 7 + fase) * Math.PI * 2), i * 4).join(' ')}`; return `${D}Z`; };
    const varita = [P('M0 16V-20', null, stroke('#3A1E0C', 7.6)), P('M0 16V-20', null, stroke('#A8683A', 4.4)), P('M-1 13V-14', null, stroke('#E2B07A', 1.4)), P('M0 16V8', null, stroke(io, 8.4)), P('M0 15.6V8.4', null, stroke(oro, 5)), P('M0-16V-20', null, stroke('#FFFFFF', 4)),
      g({ class: anim ? 'tga-wob' : null }, [P(starD(0, -25, 11.4, 5.2), d.lin([[0, '#FFFBE0'], [1, oro]]), stroke(io, 2)), C(-2.4, -28, 1.5, '#FFFFFF')])];
    const frasco = [P('M-3.6-13H3.6V-5.6Q11-2.4 11 5Q11 12.6 0 12.6Q-11 12.6-11 5Q-11-2.4-3.6-5.6Z', '#E9F7FF', stroke(im, 2.2)), P('M-9 4.4Q-4.6 2 0 4.4T9 4.4Q9 10.8 0 10.8Q-9 10.8-9 4.4Z', d.lin([[0, '#7CF5C4'], [1, '#2FA08F']])), C(-3, 7.4, 1.5, '#FFFFFF', { opacity: 0.8 }), C(3.4, 6.4, 1.1, '#FFFFFF', { opacity: 0.8 }), P('M-4.4-15H4.4V-11.6H-4.4Z', '#C98A52', stroke('#5A3416', 1.8)), P('M-7.4 1.8Q-6.8-1.4-3.4-3', null, stroke('#FFFFFF', 1.8))];
    return [
      P(onda(0.5), null, stroke(im, 6.4)), P(onda(0.5), null, stroke(lila, 3.6)), P(onda(0), null, stroke(im, 7)), P(onda(0), null, stroke(d.lin([[0, tint(morado, 0.35)], [1, morado]]), 4.2)), P(onda(0), null, stroke('#FFFFFF', 1.1, { opacity: 0.55 })),
      C(50, 50, 45.6, null, { stroke: im, 'stroke-width': 3.2 }), C(50, 50, 45.6, null, { stroke: lila, 'stroke-width': 1.5 }),
      [[270, 1.3], [232, 0.84], [196, 1.05], [164, 0.72]].map(([a, s], i) => recto(a, 53.4, [P(starD(0, 0, 9, 4.2), d.lin([[0, '#FFF9D8'], [1, oro]]), stroke(io, 1.9))], { s, giro: i * 11 - 10, cls: anim ? `tga-wob tga-d${i + 1}` : null })),
      g({ fill: '#FFFFFF', stroke: im, 'stroke-width': 0.7 }, [spark(...polar(50, 50, 59, 250), 4.4, false, { class: tw(0) }), spark(...polar(50, 50, 59, 214), 3.8, false, { class: tw(2) }), spark(...polar(50, 50, 60, 296), 5, false, { class: tw(1) }), spark(...polar(50, 50, 59, 344), 4.4, false, { class: tw(4) }), spark(...polar(50, 50, 55, 14), 3.6, false, { class: tw(3) })]),
      recto(38, 60, varita, { s: 0.94, giro: 24 }), recto(108, 54, frasco, { s: 1.02, giro: -8 }),
    ];
  },

  /* La granja: corona de espigas atada abajo, con girasoles. */
  wheat({ cs, d, anim }) {
    const [oro, osc, verde] = cs, io = ink(oro, 0.42), iv = ink(verde, 0.45);
    const grano = d.sym(g(null, [P('M0 5Q-4.6 1-3.4-5Q-2-10 0-12Q2-10 3.4-5Q4.6 1 0 5Z', d.lin([[0, tint(oro, 0.45)], [1, shade(oro, 0.08)]]), stroke(io, 1.5)), P('M0 2V-7', null, stroke(shade(oro, 0.25), 1))]));
    const hoja = d.sym(g(null, [P('M0 4Q-6-4 0-15Q6-4 0 4Z', d.lin([[0, tint(verde, 0.35)], [1, verde]]), stroke(iv, 1.7)), P('M0 1V-10', null, stroke(tint(verde, 0.6), 1.1))]));
    const girasol = () => [g({ fill: d.lin([[0, '#FFE27A'], [1, oro]]), ...stroke(io, 1.5) }, Array.from({ length: 12 }, (_, i) => P('M0-5Q-4.4-10 0-15.4Q4.4-10 0-5Z', false, { transform: `rotate(${i * 30})` }))), C(0, 0, 7.4, d.rad([[0, tint(osc, 0.2)], [1, shade(osc, 0.3)]]), stroke(ink(osc, 0.4), 1.7)), g({ fill: tint(osc, 0.45) }, [[-2.6, -2.4], [2.4, -2.8], [0, 0.6], [-3.4, 2], [3.4, 1.8], [0, 4.4], [0, -4.6]].map(([x, y]) => C(x, y, 0.95, false)))];
    const rama = (sg) => Array.from({ length: 11 }, (_, i) => { const a = 90 + sg * (24 + i * 13.6), s = 1.06 - i * 0.022, g0 = sg > 0 ? 90 : -90;
      return [-1, 1].map((l) => at(a, 50.4 + l * 2.6, [use(grano)], { s, giro: g0 + l * sg * 32 })); });
    return [
      P(arco(50.2, 96, 254) + arco(50.2, 84, -74), null, stroke(io, 5.6)), P(arco(50.2, 96, 254) + arco(50.2, 84, -74), null, stroke('#D9A13A', 3)),
      [[142, 40], [38, -40], [178, 60], [2, -60]].map(([a, gi]) => at(a, 54, [use(hoja)], { giro: gi, s: 0.95, cls: null })),
      rama(1), rama(-1), at(258, 51, [use(grano)], { giro: 90, s: 1 }), at(282, 51, [use(grano)], { giro: -90, s: 1 }),
      P('M43 100L33 112L42 111L45 115L52 103ZM57 100L67 112L58 111L55 115L48 103Z', '#E2514A', stroke('#7F1D1D', 1.8)),
      recto(90, 51.5, [g({ class: anim ? 'tga-wob' : null }, girasol())], { s: 1.06 }), recto(232, 53.4, girasol(), { s: 0.68 }), recto(318, 53.4, girasol(), { s: 0.8 }),
    ];
  },

  /* El ajedrez (docs/AJEDREZ.md §9.3): dos filas de casillas, un peón de cada color y la corona del rey. */
  chess({ cs, tw }) {
    const [c0, c1, c2] = cs;
    const n = 28, step = 360 / n, cell = (r0, r1, i) => `M${polar(50, 50, r0, i * step).join(' ')}L${polar(50, 50, r1, i * step).join(' ')}A${r1} ${r1} 0 0 1 ${polar(50, 50, r1, (i + 1) * step).join(' ')}L${polar(50, 50, r0, (i + 1) * step).join(' ')}A${r0} ${r0} 0 0 0 ${polar(50, 50, r0, i * step).join(' ')}Z`;
    const row = (r0, r1, odd) => Array.from({ length: n / 2 }, (_, i) => cell(r0, r1, i * 2 + odd)).join('');
    const pawn = (a, fill, edge, shine) => g({ transform: `translate(${polar(50, 50, 52.5, a).join(' ')}) scale(1.02)` }, [
      P('M-7 10.5C-7 7.4-4.4 6.4-3.4 1.6H3.4C4.4 6.4 7 7.4 7 10.5Z', fill, { ...stroke(edge, 1.7), 'stroke-linejoin': 'round' }), E(0, 1.4, 4.7, 1.7, fill, stroke(edge, 1.5)),
      C(0, -4.6, 5, fill, stroke(edge, 1.7)), C(-1.7, -6.2, 1.5, shine, { opacity: 0.85 }),
    ]);
    const gold = cs[3] ?? '#FFD166', rim = ink(gold, 0.55);
    return [
      C(50, 50, 50.5, null, { stroke: c1, 'stroke-width': 13 }), C(50, 50, 50.5, null, { stroke: c2, 'stroke-width': 10 }),
      P(row(45.5, 50.5, 0) + row(50.5, 55.5, 1), c0), C(50, 50, 50.5, null, { stroke: c1, 'stroke-width': 0.8, opacity: 0.55 }),
      P(`M${polar(50, 50, 54.4, 192).join(' ')}A54.4 54.4 0 0 1 ${polar(50, 50, 54.4, 250).join(' ')}`, null, stroke('#FFFFFF', 1.5, { opacity: 0.6 })),
      pawn(128, '#FFF3DA', '#4A2A12', '#FFFFFF'), pawn(52, '#3B355E', '#0F0D1F', '#D6D0F2'),
      g({ transform: 'translate(50 -1.2)' }, [P('M-10 7.5L-12-4.6L-5.4-.4L0-8.6L5.4-.4L12-4.6L10 7.5Z', gold, { ...stroke(rim, 1.7), 'stroke-linejoin': 'round' }), P('M-8.6 4.3H8.6', null, stroke(rim, 1.1, { opacity: 0.6 })),
        [[-12, -5.6], [0, -9.6], [12, -5.6]].map(([x, y], i) => C(x, y, 2, i === 1 ? '#EE3F5F' : tint(gold, 0.4), { ...stroke(rim, 1.2), class: tw(i) }))]),
    ];
  },
};
/** Sitios de los fideos de la tarta: [x, y, giro] repartidos por el anillo. */
function k5(n, r) { return Array.from({ length: n }, (_, i) => [...polar(50, 50, r + (i % 3 - 1) * 1.9, i * 360 / n + 4), i * 2.4]); }
