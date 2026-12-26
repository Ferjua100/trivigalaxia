// TriviGalaxia · Arte — los tres marcos del modo torneo (docs/TORNEO.md §11.2). Los usa avatars.js.
//
// Cada estilo recibe { cs, d, anim, tw } y devuelve nodos en el lienzo de los marcos: el avatar es un disco de radio 47 con centro en (50, 50) y
// se ve de −15 a 115. Las reglas son las de marcos-gigantes.js: nada entra más de 5 unidades en el disco por encima de y = 72, las piezas que dan
// nombre al marco miden 13 unidades o más y los colores salen de shared/catalog.js.
import { g, P, C, E, f, stroke, tint, shade, ink, starD, spark, polar, use } from './core.js';

const around = (n, make, off = 0) => Array.from({ length: n }, (_, i) => make(i, off + i * 360 / n));
const at = (a, r, nodes, { s = 1, giro = 0, cls } = {}) => { const [x, y] = polar(50, 50, r, a); return g({ transform: `translate(${x} ${y}) rotate(${f(a + 90 + giro)})${s === 1 ? '' : ` scale(${s})`}` }, cls ? [g({ class: cls }, nodes)] : nodes); };
const arco = (r, a0, a1) => `M${polar(50, 50, r, a0).join(' ')}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${polar(50, 50, r, a1).join(' ')}`;

export const TOURNAMENT_FRAMES = {
  /* La cuerda de luz de los duelos: media de cada color, trenzadas, con la estrella en medio y el nudo abajo. */
  cord({ cs, d, anim, tw }) {
    const [azul, naranja, oro] = cs, R0 = 50.4, io = ink(oro, 0.5);
    // Media cuerda, de abajo (90°) arriba (270°), por la izquierda o por la derecha: un tubo con sus hebras en diagonal y un brillo.
    const media = (c, sg) => {
      const tinta = ink(c, 0.5), a0 = 90, a1 = 90 + sg * 180;
      const hebras = Array.from({ length: 13 }, (_, i) => { const a = a0 + sg * (7 + i * 13.8), from = polar(50, 50, R0 - 3.9, a - sg * 4.4), mid = polar(50, 50, R0, a), to = polar(50, 50, R0 + 3.9, a + sg * 4.4); return `M${from.join(' ')}Q${mid.join(' ')} ${to.join(' ')}`; }).join('');
      return [
        P(arco(R0, a0, a1), null, stroke(tinta, 11.4)), P(arco(R0, a0, a1), null, stroke(d.lin([[0, tint(c, 0.42)], [0.55, c], [1, shade(c, 0.16)]]), 8.6)),
        P(hebras, null, stroke(tinta, 1.5, { opacity: 0.62 })), P(arco(R0 + 1.7, a0 + sg * 24, a1 - sg * 26), null, stroke('#FFFFFF', 1.5, { opacity: 0.62, 'stroke-dasharray': '5.4 6.6' })),
      ];
    };
    const bombilla = d.sym(g(null, [C(0, 0, 6, d.rad([[0, '#FFF6C9', 0.95], [1, '#FFF6C9', 0]], 0.5, 0.5, 0.5)), C(0, 0, 2.7, '#FFFBE6', stroke(io, 1.1))]));
    const nudo = (c, sg) => { const tinta = ink(c, 0.5); return [P(`M${sg * 2} 0C${sg * 7}-8.6 ${sg * 17}-7 ${sg * 14.6} 0C${sg * 12.6} 6 ${sg * 6} 4.6 0 0`, null, stroke(tinta, 8)), P(`M${sg * 2} 0C${sg * 7}-8.6 ${sg * 17}-7 ${sg * 14.6} 0C${sg * 12.6} 6 ${sg * 6} 4.6 0 0`, null, stroke(tint(c, 0.12), 5.2))]; };
    return [
      C(50, 50, R0, null, { stroke: oro, 'stroke-width': 17, opacity: 0.2 }), media(azul, 1), media(naranja, -1),
      around(8, (i, a) => use(bombilla, { transform: `translate(${polar(50, 50, R0, a).join(' ')})`, class: tw(i) }), 112.5).filter((_, i) => i !== 3 && i !== 4),
      g({ transform: 'translate(50 102)' }, [
        P('M-1.6 1C-4 5-6.6 7.4-10.4 9.6', null, stroke(ink(naranja, 0.5), 7.6)), P('M-1.6 1C-4 5-6.6 7.4-10.4 9.6', null, stroke(naranja, 4.8)),
        P('M1.6 1C4 5 6.6 7.4 10.4 9.6', null, stroke(ink(azul, 0.5), 7.6)), P('M1.6 1C4 5 6.6 7.4 10.4 9.6', null, stroke(azul, 4.8)),
        nudo(azul, -1), nudo(naranja, 1), E(0, 0, 5.6, 5, d.lin([[0, tint(oro, 0.5)], [1, oro]]), stroke(io, 1.7)), P('M-2.4-1.9Q-.6-3 1.2-2.6', null, stroke('#FFFFFF', 1.3, { opacity: 0.85 })),
      ]),
      g({ class: anim ? 'tga-pulse-soft' : null }, [C(50, -0.6, 17, d.rad([[0, oro, 0.75], [1, oro, 0]], 0.5, 0.5, 0.5))]),
      P(starD(50, 0.6, 12.6, 6.7), io, stroke(io, 4.4)), P(starD(50, -0.2, 12.4, 6.6), d.lin([[0, tint(oro, 0.6)], [0.55, oro], [1, shade(oro, 0.12)]]), stroke(tint(oro, 0.1), 2)), P('M44.2-3.6L48.2-4.4L50-8.2', null, stroke('#FFFFFF', 1.8, { opacity: 0.95 })),
    ];
  },

  /* El cielo que se dibuja entre todos: noche, una constelación que da la vuelta y, abajo, la ballena ya a todo color. */
  sky({ cs, d, anim, tw }) {
    const [noche, lila, oro, menta] = cs, tinta = ink(noche, 0.45), io = ink(oro, 0.5), R0 = 51.4;
    const puntos = [[134, 51], [156, 54], [176, 50], [197, 54.6], [218, 50.2], [240, 54.8], [262, 50.6], [287, 54.8], [311, 50], [333, 54.4], [354, 50.2], [15, 54.2], [37, 50], [52, 52.6]].map(([a, r]) => polar(50, 50, r, a));
    const grande = (i) => i % 3 === 1;
    const fugaz = at(-49, 58.5, [
      P('M1.6-3.2C-8-7.6-19-7.8-29-3.6C-19-4.2-10-2.2-1 3.4Z', d.lin([[0, '#FFFFFF', 0], [1, '#FFFFFF', 0.95]], 0, 0, 1, 0)), P('M1-1.6C-7-4.6-15-5-22.4-2.8C-15-3-8-1.2-1 2.2Z', tint(oro, 0.25)),
      P(starD(2, 0, 7.6, 3.9, 5, -70), oro, stroke(io, 1.7)), C(0.6, -1.4, 1.3, '#FFFFFF', { opacity: 0.9 }),
    ], { giro: -18 });
    const im = ink(menta, 0.42);
    const ballena = g({ transform: 'translate(49 104)' }, [
      C(0, -5, 16, d.rad([[0, menta, 0.5], [1, menta, 0]], 0.5, 0.5, 0.5)),
      P('M-13-3C-17-4.6-21-8.6-20.6-14C-17-14.4-14-12.6-12.6-9.8C-11.4-13-8.6-15-5-14.6C-4.6-10-7-6.4-9.6-4Z', d.lin([[0, tint(lila, 0.3)], [1, lila]]), stroke(im, 1.8)),
      P('M-14.6-5.6C-9-11.4 3-14.6 12-11.4C20-8.6 22.6-1 18 4C12 10.2-2 9.4-8.6 4C-11.6 1.6-14.2-1.6-14.6-5.6Z', d.lin([[0, tint(menta, 0.45)], [0.6, menta], [1, shade(menta, 0.22)]]), stroke(im, 1.9)),
      P('M-5.6 6C1 8.6 11 8.8 18 4C12.6 3.6 4 4.4-5.6 6Z', '#FFFFFF', { opacity: 0.75 }), P('M2.6 2.6C.6 6-2.6 8.2-5.4 8.2C-5 5-3 2-.4.8Z', shade(menta, 0.14), stroke(im, 1.5)),
      C(12.4, -3.4, 2.3, im), C(11.7, -4.2, 0.8, '#FFFFFF'), P('M14.6 1Q16.8 1.6 18.6.2', null, stroke(im, 1.4)), P('M-8-7.6Q-1-11.6 6-11', null, stroke('#FFFFFF', 1.8, { opacity: 0.75 })),
      g({ class: tw(1) }, [P('M5-14.6C4.6-18.6 1.8-19.6 0-18.2M5-14.6C5.4-18.6 8.2-19.6 10-18.2', null, stroke(im, 3.6)), P('M5-14.6C4.6-18.6 1.8-19.6 0-18.2M5-14.6C5.4-18.6 8.2-19.6 10-18.2', null, stroke('#DDF8FF', 1.9))]),
    ]);
    return [
      C(50, 50, R0, null, { stroke: tinta, 'stroke-width': 14.6 }), C(50, 50, R0, null, { stroke: d.lin([[0, tint(noche, 0.1)], [0.55, noche], [1, lila]], 0.2, 0, 0.8, 1), 'stroke-width': 12 }),
      C(50, 50, 46, null, { stroke: tint(lila, 0.45), 'stroke-width': 1.1, opacity: 0.75 }), P(arco(56.2, 200, 250), null, stroke('#FFFFFF', 1.3, { opacity: 0.5 })),
      g({ fill: '#FFFFFF' }, around(26, (i, a) => C(...polar(50, 50, 47.6 + (i * 37 % 80) / 10, a + (i * 53 % 11)), i % 4 ? 0.55 : 0.95, false, { opacity: i % 3 ? 0.55 : 0.9 }))),
      P(puntos.map((p, i) => `${i ? 'L' : 'M'}${p.join(' ')}`).join(''), null, stroke(tint(oro, 0.45), 1.3, { opacity: 0.85 })),
      puntos.map(([x, y], i) => [C(x, y, grande(i) ? 7.4 : 4.6, d.rad([[0, oro, 0.7], [1, oro, 0]], 0.5, 0.5, 0.5)), grande(i) ? P(starD(x, y, 4.9, 2.6, 5, i * 31), tint(oro, 0.25), stroke(io, 1.2, { class: tw(i) })) : C(x, y, 1.9, '#FFF9DC', stroke(io, 0.7))]),
      fugaz, ballena,
    ];
  },

  /* La copa: quien la lleva puesta es el cuenco. Asas a los lados, pie abajo, luz arriba y una gema de cada copa. */
  cup({ cs, d, anim, tw }) {
    const [oro, cobre, ...gemas] = cs, io = '#7A4600', metal = d.lin([[0, tint(oro, 0.72)], [0.3, oro], [0.68, cobre], [1, tint(oro, 0.18)]], 0.1, 0, 0.9, 1);
    const asaD = 'M91 27C99.6 14.6 111 20 108.6 36.4C106.6 50 99 57.6 90.6 63.6';
    const asa = g(null, [P(asaD, null, stroke(io, 11.6)), P(asaD, null, stroke(cobre, 8.6)), P(asaD, null, stroke(oro, 5.4)), P('M94.6 25.8C100 19.4 107 22 106 32', null, stroke('#FFFFFF', 2, { opacity: 0.85 })), C(91.4, 27, 4.3, tint(oro, 0.3), stroke(io, 1.7)), C(91, 63.4, 4.3, oro, stroke(io, 1.7))]);
    const rayos = g({ class: anim ? 'tga-pulse-soft' : null }, [228, 243, 257, 270, 283, 297, 312].map((a, i) => { const largo = i === 3 ? 62.5 : i % 2 ? 66 : 63, [x0, y0] = polar(50, 50, 50, a - 3.4), [x1, y1] = polar(50, 50, 50, a + 3.4), [x2, y2] = polar(50, 50, largo, a + 1.4), [x3, y3] = polar(50, 50, largo, a - 1.4); return P(`M${x0} ${y0}L${x3} ${y3}L${x2} ${y2}L${x1} ${y1}Z`, i % 2 ? '#FFF6C9' : tint(oro, 0.35), stroke(cobre, 1)); }));
    const gema = (c, x, y, r) => [P(`M${x} ${f(y - r)}L${f(x + r * 0.92)} ${f(y - r * 0.15)}L${x} ${f(y + r)}L${f(x - r * 0.92)} ${f(y - r * 0.15)}Z`, d.lin([[0, tint(c, 0.5)], [1, c]]), stroke(ink(c, 0.45), 1.5)), P(`M${f(x - r * 0.45)} ${f(y - r * 0.2)}L${x} ${f(y - r * 0.62)}`, null, stroke('#FFFFFF', 1.2, { opacity: 0.9 }))];
    const [gx1, gy1] = polar(50, 50, 50, 122), [gx3, gy3] = polar(50, 50, 50, 58);
    return [
      rayos, asa, g({ transform: 'matrix(-1 0 0 1 100 0)' }, [asa.cloneNode(true)]),
      P('M41 98C44 103 43.6 105 38.6 107.6H61.4C56.4 105 56 103 59 98Z', metal, stroke(io, 1.9)), P('M31 113.2C31 109 33.6 106.4 38 106.4H62C66.4 106.4 69 109 69 113.2Z', metal, stroke(io, 1.9)), P('M37 109.2H48', null, stroke('#FFFFFF', 1.7, { opacity: 0.8 })),
      C(50, 50, 50, null, { stroke: io, 'stroke-width': 10.6 }), C(50, 50, 50, null, { stroke: metal, 'stroke-width': 7.6 }), C(50, 50, 47.4, null, { stroke: io, 'stroke-width': 0.9, opacity: 0.45 }),
      P(arco(51.4, 192, 250), null, stroke('#FFFFFF', 2.2, { opacity: 0.85 })), P(arco(51.4, 256, 262), null, stroke('#FFFFFF', 2.2, { opacity: 0.85 })),
      gema(gemas[0], gx1, gy1, 6.4), gema(gemas[2], gx3, gy3, 6.4), gema(gemas[1], 50, 100, 7.4),
      C(50, -1, 15, d.rad([[0, '#FFF6C9', 0.9], [1, '#FFF6C9', 0]], 0.5, 0.5, 0.5)), P(starD(50, 0.6, 10.8, 5.7), io, stroke(io, 4)), P(starD(50, 0, 10.6, 5.6), d.lin([[0, '#FFFBE6'], [0.6, oro], [1, cobre]]), stroke(oro, 1.4)), P('M45.4-3L48.6-3.6L50-6.6', null, stroke('#FFFFFF', 1.6)),
      g({ fill: '#FFFFFF', stroke: io, 'stroke-width': 0.6 }, [spark(...polar(50, 50, 63, 206), 4.6, false, { class: tw(0) }), spark(...polar(50, 50, 64, 326), 5.2, false, { class: tw(2) }), spark(82, 104, 4, false, { class: tw(3) })]),
    ];
  },
};
export const TOURNAMENT_FRAME_STYLES = Object.keys(TOURNAMENT_FRAMES);
