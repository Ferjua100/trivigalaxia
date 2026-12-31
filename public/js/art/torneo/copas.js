// TriviGalaxia · Arte — LAS COPAS DEL TORNEO (docs/TORNEO.md §12.1). Mismo pie, mismo tamaño y mismo detalle en todas. En las tres que se ganan
// en su final solo cambian la figura y el color de la gema, turquesa, coral o violeta: ninguna es de oro, plata ni bronce, y así ninguna parece mejor que
// otra. La Copa Galaxia (§24) sí es dorada, porque no compite con ellas: es de toda la clase, por equipos.
//
//   import { copaEl, emblemaEl, CUP_ART } from '/js/art/torneo/copas.js';
//   copaEl('cometa' | 'estrella' | 'luna' | 'galaxia', { size, animated, title, hollow })   la copa entera (proporción 1:1,2). hollow: solo su sombra
//                                                                               (la pinta css/views/torneo-piezas.css)
//   emblemaEl(id, { size, title })                                              su chapa redonda, que se lee desde 22 px
//   CUP_ART[id]                                                                 { c, hi, lo, ink }: sus colores, para el CSS de quien la enseña

import { g, P, C, E, R, f, stroke, root, defs, tint, starD, spark, eye, cheeks } from '../core.js';

export const CUP_ART = Object.freeze({
  cometa: { c: '#17CFC0', hi: '#A8FFF1', lo: '#0A7F8C', ink: '#043B45' },
  estrella: { c: '#FF6B8B', hi: '#FFD0DA', lo: '#C42A5E', ink: '#570C2C' },
  luna: { c: '#9A7BFF', hi: '#E2D8FF', lo: '#5A3BD0', ink: '#24125F' },
  galaxia: { c: '#FFD34D', hi: '#FFF6C9', lo: '#B86A00', ink: '#4A2B00' },
});
const ORO = ['#FFF6C9', '#FFD34D', '#E8920C'], OI = '#7A4600';
const brillo = (d, w, op = 0.8) => P(d, null, stroke('#FFFFFF', w, { opacity: op }));
const tw = (a, x = '') => (a ? `tga-twinkle ${x}`.trim() : null);

/** Pie común: peana de noche con cenefa de oro y la placa. */
function pie(d, K, oro) {
  const noche = d.lin([[0, '#4A4FA8'], [0.5, '#2A2E78'], [1, '#171A4E']]);
  return g(null, [
    E(120, 279, 74, 8, '#050822', { opacity: 0.35 }),
    P('M62 246H178Q184 246 185 252L190 270Q192 278 184 278H56Q48 278 50 270L55 252Q56 246 62 246Z', noche, stroke('#0E1038', 4)),
    P('M66 252H150', null, stroke('#FFFFFF', 3, { opacity: 0.35 })),
    P('M74 231H166Q172 231 173 237L175 247H65L67 237Q68 231 74 231Z', oro, stroke(OI, 3.6)),
    brillo('M76 236.500H140', 2.6),
    P('M90 255H150Q154 255 154 259V267Q154 271 150 271H90Q86 271 86 267V259Q86 255 90 255Z', oro, stroke(OI, 2.6)),
    P(starD(120, 263, 6.6, 3.2), K.c, stroke(K.ink, 1.6)),
    P('M95 263H106M134 263H145', null, stroke(OI, 2.6, { opacity: 0.55 })),
  ]);
}
const cara = (x, y, s, K, mood = 'happy') => g(null, [eye(x - s * 1.15, y, s * 0.62, { color: K.ink, mood }), eye(x + s * 1.15, y, s * 0.62, { color: K.ink, mood }), cheeks(x, y + s * 0.95, s * 1.95, s * 0.36, '#FF4F86', 0.5), P(`M${f(x - s * 0.5)} ${f(y + s * 0.7)}Q${f(x)} ${f(y + s * 1.45)} ${f(x + s * 0.5)} ${f(y + s * 0.7)}`, null, stroke(K.ink, s * 0.28))]);

const DIBUJO = {
  // Cometa: la bola sube a toda velocidad y la estela, en llamas de tres capas, la sostiene sobre el pie.
  cometa(d, K, oro, a) {
    const gema = d.rad([[0, '#F4FFFD'], [0.3, K.hi], [0.66, K.c], [1, K.lo]]), l1 = d.lin([[0, K.c], [1, K.lo]], 1, 0, 0, 1), l2 = d.lin([[0, '#FFFFFF'], [1, K.hi]], 1, 0, 0, 1);
    const fuera = 'M126 36C92 38 46 60 12 96C32 92 48 94 58 100C38 116 26 140 24 168C42 152 58 146 72 150C62 166 60 184 66 204C88 178 130 166 176 128Z';
    const oroL = 'M124 48C98 56 70 74 50 96C60 96 72 98 80 104C64 118 54 134 50 150C64 142 78 140 90 144C84 154 82 164 82 176C104 156 134 146 164 122Z';
    const dentro = 'M126 62C108 72 92 84 80 96C92 98 100 102 104 108C92 118 84 128 80 138C94 134 106 134 114 138C112 142 111 146 111 150C126 140 140 134 154 120Z';
    return [
      P('M106 160H134L140 232H100Z', oro, stroke(OI, 4)), E(120, 206, 21, 7.5, oro, stroke(OI, 3.4)), brillo('M110 214L108 226', 3),
      g({ class: a ? 'tga-pulse-soft' : null }, [C(150, 82, 84, d.rad([[0, K.hi, 0.7], [0.6, K.c, 0.2], [1, K.c, 0]], 0.5, 0.5, 0.5))]),
      P(fuera, l1, stroke(K.ink, 4.4)), P(oroL, oro, stroke(OI, 2.6)), P(dentro, l2, stroke(K.lo, 2)),
      brillo('M38 86C58 70 82 58 104 50', 4, 0.75), brillo('M36 146C42 134 50 124 60 116', 3.4, 0.6),
      // anillo de oro que abraza la bola
      C(152, 82, 50, null, { stroke: OI, 'stroke-width': 10.500 }), C(152, 82, 50, null, { stroke: oro, 'stroke-width': 5 }),
      C(152, 82, 45.500, gema, stroke(K.ink, 3.6)),
      P('M116 72A38 38 0 0 1 138 46', null, stroke('#FFFFFF', 6, { opacity: 0.95 })), C(148, 43.500, 3.3, '#FFFFFF'),
      C(182, 98, 5.4, K.lo, { opacity: 0.35 }), C(170, 114, 3.4, K.lo, { opacity: 0.35 }), C(184, 66, 3.6, K.lo, { opacity: 0.3 }),
      cara(152, 82, 13, K, 'open'),
      spark(214, 32, 12, '#FFF6C9', { ...stroke(OI, 2), class: tw(a) }), spark(40, 40, 9, '#FFFFFF', { class: tw(a, 'tga-d3') }), spark(200, 160, 9, K.hi, { class: tw(a, 'tga-d2') }), C(84, 24, 4, '#FFF6C9'), C(222, 116, 3.4, '#FFFFFF'), C(168, 188, 3, '#FFFFFF'),
    ];
  },
  // Estrella: estrella gordita con alas de luz sobre una copa abierta.
  estrella(d, K, oro, a) {
    const gema = d.rad([[0, '#FFF7F9'], [0.3, K.hi], [0.68, K.c], [1, K.lo]]), copa = d.lin([[0, K.hi], [0.42, K.c], [1, K.lo]], 0, 0, 1, 0.4);
    const est = (r, k) => starD(120, 82, r, r * k, 5);
    const ala = 'M74 104C46 104 22 86 14 56C27 64 38 66 48 64C38 54 33 42 33 28C46 44 62 52 78 56Z', aIn = 'M66 92C50 88 38 80 31 70M68 74C58 70 50 63 45 54';
    const asa = 'M74 146C46 138 40 176 78 180';
    return [
      [0, 1].map((m) => g(m ? { transform: 'translate(240 0) scale(-1 1)' } : null, [P(ala, d.lin([[0, '#FFFFFF'], [1, K.hi]]), stroke(K.ink, 4)), P(aIn, null, stroke(K.c, 3, { opacity: 0.75 })), P(asa, null, stroke(OI, 15)), P(asa, null, stroke(oro, 8.4)), P('M66 148C54 150 52 164 62 170', null, stroke('#FFFFFF', 2.6, { opacity: 0.8 }))])),
      P('M108 196H132L137 232H103Z', oro, stroke(OI, 4)), E(120, 208, 19, 7, oro, stroke(OI, 3.4)),
      P('M66 136H174C174 176 152 198 120 198C88 198 66 176 66 136Z', copa, stroke(K.ink, 4.4)), brillo('M80 150C82 170 92 182 106 188', 5, 0.7), P('M160 150C159 168 150 180 140 186', null, stroke(K.lo, 5, { opacity: 0.5 })),
      R(58, 126, 124, 17, 8.5, oro, stroke(OI, 4)), brillo('M68 132H140', 2.8),
      g({ class: a ? 'tga-pulse-soft' : null }, [C(120, 82, 74, d.rad([[0, '#FFFFFF', 0.7], [0.5, K.hi, 0.3], [1, K.c, 0]], 0.5, 0.5, 0.5))]),
      P(est(58, 0.6), K.ink, stroke(K.ink, 24)), P(est(58, 0.6), oro, stroke(oro, 15)), P(est(50, 0.6), gema, stroke(gema, 13)),
      P('M95 58Q104 54 110 42', null, stroke('#FFFFFF', 6, { opacity: 0.95 })), C(84, 71, 3.4, '#FFFFFF', { opacity: 0.95 }),
      cara(120, 82, 13, K, 'happy'),
      spark(204, 128, 10, '#FFF6C9', { ...stroke(OI, 2), class: tw(a) }), spark(28, 130, 8, '#FFFFFF', { class: tw(a, 'tga-d2') }), spark(178, 14, 8, K.hi, { class: tw(a, 'tga-d4') }), C(62, 16, 4, '#FFF6C9'), C(214, 30, 3.2, '#FFFFFF'),
    ];
  },
  // Luna: luna menguante de pie, con un farolito-estrella colgado y su anillo de oro.
  luna(d, K, oro, a) {
    const gema = d.lin([[0, '#F6F1FF'], [0.35, K.hi], [0.7, K.c], [1, K.lo]], 0.1, 0, 0.8, 1);
    const L = 'M150 16C98 4 42 44 42 106C42 170 98 206 152 190C166 186 178 178 186 168C146 176 108 148 108 106C108 72 126 44 156 32C164 28 160 18 150 16Z';
    return [
      P('M106 188H134L140 232H100Z', oro, stroke(OI, 4)), E(120, 206, 21, 7.5, oro, stroke(OI, 3.4)), brillo('M110 214L108 226', 3),
      g({ class: a ? 'tga-pulse-soft' : null }, [C(120, 106, 100, d.rad([[0, K.hi, 0.5], [0.6, K.c, 0.18], [1, K.c, 0]], 0.5, 0.5, 0.5))]),
      // anillo por detrás
      P('M210 92C216 70 176 74 126 94C74 114 24 146 30 160', null, stroke(OI, 13)), P('M210 92C216 70 176 74 126 94C74 114 24 146 30 160', null, stroke(oro, 7)),
      P(L, gema, stroke(K.ink, 4.6)),
      brillo('M58 82C66 52 92 30 122 26', 6, 0.95), C(53, 98, 3.6, '#FFFFFF'),
      C(88, 160, 9, K.lo, { opacity: 0.32 }), C(112, 178, 5, K.lo, { opacity: 0.32 }), C(98, 36, 5, K.lo, { opacity: 0.22 }), C(130, 176, 3.2, K.lo, { opacity: 0.32 }),
      // anillo por delante
      P('M30 160C36 172 84 162 132 142C164 128 204 106 210 92', null, stroke(OI, 13)), P('M30 160C36 172 84 162 132 142C164 128 204 106 210 92', null, stroke(oro, 7)), P('M40 162C62 162 96 152 128 139', null, stroke('#FFFFFF', 2.4, { opacity: 0.8 })),
      g({ transform: 'rotate(-10 78 106)' }, [cara(76, 102, 11.5, K, 'closed')]),
      // farolito
      P('M152 31V58', null, stroke(OI, 3.4)), g({ class: a ? 'tga-wob' : null }, [C(152, 78, 30, d.rad([[0, '#FFF6C9', 0.9], [1, '#FFD34D', 0]], 0.5, 0.5, 0.5)), P(starD(152, 78, 15, 8.4), OI, stroke(OI, 9)), P(starD(152, 78, 15, 8.4), oro, stroke(oro, 4)), C(147, 73, 2.4, '#FFFFFF')]),
      spark(202, 40, 11, '#FFF6C9', { ...stroke(OI, 2), class: tw(a) }), spark(30, 40, 8, '#FFFFFF', { class: tw(a, 'tga-d3') }), spark(208, 146, 9, K.hi, { class: tw(a, 'tga-d2') }), C(184, 14, 3.4, '#FFFFFF'), C(26, 196, 4, '#FFF6C9'),
    ];
  },
  // Galaxia: un planeta con los colores de las otras tres, su anillo de oro y una copa grande que lo sostiene.
  galaxia(d, K, oro, a) {
    const noche = '#24125F', gema = d.rad([[0, '#E9E1FF'], [0.35, '#9A7BFF'], [0.7, '#4B63E0'], [1, '#17CFC0']], 0.35, 0.3, 0.8), giro = { transform: 'rotate(-14 120 88)' };
    const detras = 'M22 88A98 22 0 0 1 218 88', delante = 'M22 88A98 22 0 0 0 218 88';
    return [
      P('M108 182H132L138 232H102Z', oro, stroke(OI, 4)), E(120, 206, 21, 7.5, oro, stroke(OI, 3.4)), brillo('M110 214L108 226', 3),
      P('M44 118C44 168 80 192 120 192S196 168 196 118Z', oro, stroke(OI, 4.4)), brillo('M64 136C70 160 86 174 104 180', 5, 0.7),
      g({ class: a ? 'tga-pulse-soft' : null }, [C(120, 82, 84, d.rad([[0, '#FFFFFF', 0.6], [0.6, K.c, 0.25], [1, K.c, 0]], 0.5, 0.5, 0.5))]),
      g(giro, [P(detras, null, stroke(OI, 13)), P(detras, null, stroke(oro, 7.6))]),
      C(120, 82, 58, gema, stroke(noche, 4.4)), C(150, 104, 7, noche, { opacity: 0.18 }), C(92, 116, 5, noche, { opacity: 0.18 }), C(156, 52, 4.4, noche, { opacity: 0.16 }),
      P('M84 62Q96 40 118 36', null, stroke('#FFFFFF', 6, { opacity: 0.9 })), C(78, 76, 3.3, '#FFFFFF', { opacity: 0.9 }),
      cara(120, 68, 13, { ink: noche }, 'happy'),
      g(giro, [P(delante, null, stroke(OI, 13)), P(delante, null, stroke(oro, 7.6)), P('M44 100A98 22 0 0 0 112 109.500', null, stroke('#FFFFFF', 2.4, { opacity: 0.8 }))]),
      spark(206, 44, 13, '#FFF6C9', { ...stroke(OI, 2), class: tw(a) }), spark(32, 44, 9, '#FFFFFF', { class: tw(a, 'tga-d3') }), spark(214, 150, 9, K.hi, { class: tw(a, 'tga-d2') }), C(24, 150, 4, '#FFF6C9'), C(184, 14, 3.4, '#FFFFFF'),
    ];
  },
};

const artOf = (id) => CUP_ART[id] ?? CUP_ART.cometa;

export function copaEl(id, { size = 160, animated = false, title, hollow = false } = {}) {
  const name = CUP_ART[id] ? id : 'cometa', d = defs(), s = root('0 0 240 288', { size, title, cls: `tor-copa${hollow ? ' is-hollow' : ''}` });
  s.append(d.el);
  const oro = d.lin([[0, ORO[0]], [0.45, ORO[1]], [1, ORO[2]]], 0.1, 0, 0.9, 1);
  s.append(g(null, [pie(d, artOf(name), oro), DIBUJO[name](d, artOf(name), oro, animated)]));
  return s;
}

/** Chapa redonda de la copa: solo la silueta, para nombres, pestañas y cuadros. */
export function emblemaEl(id, { size = 32, title } = {}) {
  const K = artOf(id), d = defs(), s = root('0 0 48 48', { size, title, cls: 'tor-emblema' });
  s.append(d.el);
  const m = '#FFFFFF';
  s.append(g(null, [
    C(24, 24, 21.6, d.lin([[0, tint(K.c, 0.35)], [0.5, K.c], [1, K.lo]]), stroke(K.ink, 2.8)), C(24, 24, 18.4, null, { stroke: '#FFD34D', 'stroke-width': 2.2 }),
    id === 'estrella' ? P(starD(24, 24.8, 11, 6), m, stroke(m, 3.4))
      : id === 'luna' ? P('M27 11.500C18 10.500 11.500 17 11.500 24.500C11.500 33 19 38.500 27 37C30 36.400 32.500 35 34 33C27 33 22.500 29 22.500 23.500C22.500 18.500 25.500 15.500 29 14C30.500 13.200 29 11.700 27 11.500Z', m, stroke(m, 1.6))
        : id === 'galaxia' ? [C(24, 24, 8.6, m), E(24, 24, 15.6, 4, null, { ...stroke(K.ink, 5.4), transform: 'rotate(-16 24 24)' }), E(24, 24, 15.6, 4, null, { ...stroke(m, 2.6), transform: 'rotate(-16 24 24)' }), P('M15.500 23.500A8.600 8.600 0 0 1 32.200 21', m)]
        : [P('M23 16L9.500 32.500L20 27L15 37.500L33 27Z', m, stroke(m, 2)), C(29, 19, 8.4, m), C(29, 19, 4.2, K.c)],
  ]));
  return s;
}
