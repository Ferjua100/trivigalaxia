// TriviGalaxia · Arte — logotipo e icono de la app.
//   logoEl({ size = 480, variant = 'horizontal' | 'stacked', animated = false, brand = 'multi' | 'trivi', title })
//     'multi', el de la web (MultiGalaxia); 'trivi', el de su juego de preguntas (TriviGalaxia)
//   appIconEl({ size = 128, maskable = false, title })
// El lettering está dibujado con trazos propios (no depende de ninguna fuente): funciona igual en el
// favicon, en la PWA y antes de que carguen las tipografías. `size` es el ANCHO en px.
import { el, g, P, C, E, R, f, stroke, root, defs, use, starD, spark } from './core.js';

// Trazos de cada letra en una caja de 100 de alto (línea base y=88, altura de la x y=50). [path, avance]
const SW = 24;
const GLYPH = {
  M: ['M13 88V17L48 57L83 17V88', 96],
  u: ['M12 51V68A20 19 0 0 0 52 68M52 51V88', 64],
  t: ['M22 24V71Q22 88 40 87M12 51H38', 53],
  T: ['M13 17H69M41 17V88', 82],
  r: ['M12 51V88M12 68Q13 50 35 51', 47],
  i: ['M12 51V88', 24],
  v: ['M12 51L33 88L54 51', 66],
  G: ['M73.600 28.900A36 36 0 1 0 81 60.500H55', 95],
  a: ['M51 69A19 19 0 1 0 51 69.100M51 51V88', 63],
  l: ['M12 15V88', 24],
  x: ['M12 51L46 88M46 51L12 88', 58],
};
const FIRST = {
  multi: { text: 'Multi', tilt: [-4, 3, -2, 4, -2], dy: [0, 2, 0, 1, 0] },
  trivi: { text: 'Trivi', tilt: [-4, 3, -3, 4, -2], dy: [0, 2, -1, 2, 0] },
};
const WORDS = (brand) => [
  { ...FIRST[brand], stops: ['#FFFBD1', '#FFD84A', '#FF9A1F'] },
  { text: 'Galaxia', tilt: [-3, 2, -2, 3, -3, 2, -2], dy: [0, 2, 0, 1, 2, -1, 1], stops: ['#E4FFF6', '#7CF5C4', '#18BFE0'] },
];
const GAP = 3;
const wordWidth = (w) => [...w.text].reduce((s, ch) => s + GLYPH[ch][1] + GAP, -GAP);

/**
 * Logotipo de la web o el de su juego de preguntas. variant 'horizontal' (≈4,8:1) o 'stacked' (dos líneas, ≈1,7:1).
 */
export function logoEl({ size = 480, variant = 'horizontal', animated = false, brand = 'multi', title } = {}) {
  const words = WORDS(brand);
  if (title === undefined) title = words.map((w) => w.text).join('');
  const d = defs();
  const stacked = variant === 'stacked';
  const w0 = wordWidth(words[0]), w1 = wordWidth(words[1]);
  // colocación de las dos palabras
  const s0 = stacked ? 1.22 : 1;
  const W = stacked ? Math.max(w0 * s0, w1) + 44 : w0 + w1 + GAP + 40;
  const H = stacked ? 262 : 150;
  const pos = stacked
    ? [{ x: (W - w0 * s0) / 2 - 6, y: 30, s: s0 }, { x: (W - w1) / 2 + 4, y: 150, s: 1 }]
    : [{ x: 20, y: 38, s: 1 }, { x: 20 + w0 + GAP, y: 38, s: 1 }];
  const s = root(`0 0 ${f(W)} ${H}`, { size, title, cls: 'tga-logo' });
  s.appendChild(d.el);
  const ids = {};
  for (const ch of new Set(words.flatMap((w) => [...w.text]))) ids[ch] = d.sym(P(GLYPH[ch][0], null));
  const grads = words.map((w) => d.lin([[0, w.stops[0]], [0.45, w.stops[1]], [1, w.stops[2]]], 0, 6, 0, 98, true));

  // lista de letras con su transformación
  const letters = [];
  let n = 0;
  words.forEach((w, wi) => {
    let x = 0;
    [...w.text].forEach((ch, i) => {
      const adv = GLYPH[ch][1];
      letters.push({ ch, wi, n: n++, tr: `translate(${f(pos[wi].x + x * pos[wi].s)} ${f(pos[wi].y + w.dy[i] * 2)}) scale(${pos[wi].s}) rotate(${w.tilt[i]} ${adv / 2} 60)`, adv });
      x += adv + GAP;
    });
  });
  const cls = (L) => (animated ? `tga-lg tga-lg${L.n}` : null);
  const layer = (attrs, pick = () => true, extra = '') => g({ fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...attrs },
    letters.filter(pick).map((L) => g({ transform: L.tr + extra }, [use(ids[L.ch], { class: cls(L) })])));
  const deco = (L, node) => g({ transform: L.tr }, [g({ class: cls(L) }, [node])]);
  const iLetters = letters.filter((L) => L.ch === 'i'), middle = iLetters.slice(1, -1);
  const planetG = d.rad([[0, '#FFC2E2'], [0.5, '#FF6FB5'], [1, '#B5179E']]);

  s.appendChild(g(null, [
    layer({ stroke: '#120B3E', 'stroke-width': SW + 13, opacity: 0.55 }, undefined, ' translate(0 13)'),
    layer({ stroke: '#7B5CFA', 'stroke-width': SW + 19 }),
    layer({ stroke: '#1C1259', 'stroke-width': SW + 12 }, undefined, ' translate(0 7)'),
    layer({ stroke: '#2B1B7A', 'stroke-width': SW + 12 }),
    layer({ stroke: grads[0], 'stroke-width': SW }, (L) => L.wi === 0),
    layer({ stroke: grads[1], 'stroke-width': SW }, (L) => L.wi === 1),
    layer({ stroke: '#FFFFFF', 'stroke-width': 4.6, opacity: 0.62, 'stroke-dasharray': '22 400' }, undefined, ' translate(-3.5 -5.5)'),
    // puntos de las íes: la primera, estrella; la última, planeta con anillo; si hay otra, punto
    deco(iLetters[0], g(null, [
      C(12, 19, 22, d.rad([[0, '#FFE66D', 0.7], [1, '#FFE66D', 0]], 0.5, 0.5, 0.5)),
      g({ class: animated ? 'tga-logo-star' : null }, [P(starD(12, 18, 21.5, 11.5, 5, -84), d.lin([[0, '#FFFBD1'], [1, '#FFC21A']]), stroke('#2B1B7A', 4.6)), E(7.5, 12.5, 3.6, 2.3, '#FFFFFF', { opacity: 0.9, transform: 'rotate(-30 7.500 12.500)' })]),
    ])),
    ...middle.map((L) => deco(L, g(null, [C(12, 21, 17.5, '#2B1B7A'), C(12, 21, 12, grads[0]), E(8.6, 16.6, 4.4, 2.8, '#FFFFFF', { opacity: 0.7, transform: 'rotate(-30 8.600 16.600)' })]))),
    deco(iLetters[iLetters.length - 1], g({ transform: 'translate(12 14)' }, [g({ class: animated ? 'tga-logo-planet' : null }, [
      g({ transform: 'rotate(-20)' }, [P('M-29 0A29 8.500 0 0 1 29 0', null, stroke('#2B1B7A', 9.5)), P('M-29 0A29 8.500 0 0 1 29 0', null, stroke('#FFD84A', 4.4))]),
      C(0, 0, 18, planetG, stroke('#2B1B7A', 5)),
      P('M-13-6Q-2-12 12-9M-15 4Q0-3 16 2', null, stroke('#FFFFFF', 3, { opacity: 0.35 })),
      E(-6.5, -8, 5, 3, '#FFFFFF', { opacity: 0.75, transform: 'rotate(-32 -6.500 -8)' }),
      g({ transform: 'rotate(-20)' }, [P('M-29 0A29 8.500 0 0 0 29 0', null, stroke('#2B1B7A', 9.5)), P('M-29 0A29 8.500 0 0 0 29 0', null, stroke('#FFD84A', 4.4)), P('M-24 4A26 7 0 0 0 0 8.300', null, stroke('#FFFBD1', 1.6, { opacity: 0.9 }))]),
    ])])),
    // destellos
    g({ fill: '#FFFFFF', stroke: '#2B1B7A', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, stacked
      ? [spark(34, 40, 12, undefined, { class: animated ? 'tga-twinkle' : null }), spark(W - 30, 124, 9, undefined, { class: animated ? 'tga-twinkle tga-d2' : null }), spark(W - 64, 34, 6, '#FFE66D', { class: animated ? 'tga-twinkle tga-d3' : null }), spark(24, 222, 6, undefined, { class: animated ? 'tga-twinkle tga-d4' : null })]
      : [spark(W - 16, 34, 10, undefined, { class: animated ? 'tga-twinkle' : null }), spark(8.5, 112, 7, undefined, { class: animated ? 'tga-twinkle tga-d3' : null }), spark(w0 + 8, 16, 6, '#FFE66D', { class: animated ? 'tga-twinkle tga-d2' : null })]),
  ]));
  return s;
}

/**
 * Icono cuadrado de la app (favicon / PWA): Lumi convertido en planeta con anillo sobre el espacio.
 * maskable=true → fondo a sangre sin esquinas redondeadas y motivo dentro de la zona segura (80 %).
 */
export function appIconEl({ size = 128, maskable = false, title } = {}) {
  const d = defs();
  const s = root('0 0 512 512', { size, title, cls: 'tga-appicon' });
  s.appendChild(d.el);
  const INK = '#14806F', NAVY = '#232B63';
  const BODY = 'M256 92C294 96 326 134 350 182C372 224 386 264 386 306C386 388 330 436 256 436C182 436 126 388 126 306C126 264 140 224 162 182C186 134 218 96 256 92Z';
  const clip = d.clip(P(BODY));
  const ring = (sweep) => [
    P(`M40 322A216 62 0 0 ${sweep} 472 322`, null, stroke('#3A1466', 46)),
    P(`M40 322A216 62 0 0 ${sweep} 472 322`, null, stroke(d.lin([[0, '#FFF3B0'], [0.5, '#FFD23F'], [1, '#FF9A1F']], 0, 260, 0, 390, true), 28)),
    P(`M52 322A204 50 0 0 ${sweep} 460 322`, null, stroke('#FFFBD1', 5, { opacity: 0.85 })),
  ];
  const eyeG = d.lin([[0, '#1B2152'], [0.55, NAVY], [1, '#3B56C9']]);
  const eye = (x) => [E(x, 262, 31, 38, eyeG, stroke('#141A45', 3)), E(x, 282, 19, 12, '#6E93FF', { opacity: 0.55 }), C(x - 10, 247, 11.5, '#FFFFFF'), C(x + 11, 276, 5.4, '#FFFFFF', { opacity: 0.9 })];
  const motif = g({ transform: maskable ? 'translate(256 262) scale(0.78) translate(-256 -256)' : 'translate(0 6)' }, [
    C(256, 270, 230, d.rad([[0, '#7CF5C4', 0.5], [0.6, '#7CF5C4', 0.12], [1, '#7CF5C4', 0]], 0.5, 0.5, 0.5)),
    g({ transform: 'rotate(-16 256 322)' }, ring(1)),
    P('M254 100Q246 52 286 34', null, stroke(INK, 17)), P('M254 100Q246 52 286 34', null, stroke('#7CF5C4', 7.5)),
    C(292, 30, 44, d.rad([[0, '#FFE66D', 0.8], [1, '#FFE66D', 0]], 0.5, 0.5, 0.5)),
    P(starD(292, 30, 27, 13.500, 5, -78), d.lin([[0, '#FFFBD1'], [1, '#FFD23F']]), stroke('#C98A00', 5.5)),
    P(BODY, d.rad([[0, '#E6FFF5'], [0.38, '#7CF5C4'], [1, '#2EC4A6']], 0.34, 0.26, 0.86), stroke(INK, 8)),
    g({ 'clip-path': clip }, [
      E(256, 392, 92, 58, '#E9FFF7', { opacity: 0.6 }),
      P(BODY, null, { stroke: '#FFFFFF', 'stroke-width': 16, opacity: 0.55, transform: 'translate(10 11)' }),
      P(BODY, null, { stroke: '#0E7C6B', 'stroke-width': 26, opacity: 0.2, transform: 'translate(-11 -13)' }),
      E(196, 178, 38, 20, '#FFFFFF', { opacity: 0.75, transform: 'rotate(-48 196 178)' }),
    ]),
    g({ fill: '#FF8FB1', opacity: 0.65 }, [E(178, 318, 26, 17), E(334, 318, 26, 17)]),
    eye(202), eye(310),
    P('M230 318Q256 346 282 318', null, stroke(NAVY, 9.5)),
    g({ transform: 'rotate(-16 256 322)' }, ring(0)),
    g({ fill: '#FFFFFF', stroke: '#2B1B7A', 'stroke-width': 3, 'stroke-linejoin': 'round' }, [spark(430, 122, 30), spark(84, 178, 17)]),
  ]);
  s.appendChild(g(null, [
    R(0, 0, 512, 512, maskable ? 0 : 116, d.rad([[0, '#5B3FE0'], [0.5, '#2A1F8F'], [1, '#0F0B3F']], 0.3, 0.2, 0.95)),
    g({ 'clip-path': d.clip(R(0, 0, 512, 512, maskable ? 0 : 116, null)) }, [
      C(420, 60, 210, d.rad([[0, '#22D3EE', 0.4], [1, '#22D3EE', 0]], 0.5, 0.5, 0.5)),
      C(60, 470, 230, d.rad([[0, '#F72585', 0.32], [1, '#F72585', 0]], 0.5, 0.5, 0.5)),
      g({ fill: '#FFFFFF' }, [C(70, 70, 5), C(150, 40, 3), C(52, 300, 3.5), C(462, 250, 4), C(440, 430, 5), C(380, 478, 3), C(110, 432, 3), C(210, 472, 2.5), C(476, 150, 2.5)]),
    ]),
    maskable ? null : R(5, 5, 502, 502, 111, null, { stroke: '#FFFFFF', 'stroke-width': 4, opacity: 0.16 }),
    motif,
  ]));
  return s;
}
