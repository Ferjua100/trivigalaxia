// TriviGalaxia · «El Gran Viaje» · MAPA ESTELAR (id «estelar»): el mapa principal y el modelo para hacer otros.
//
// Un MAPA ESTELAR ilustrado: un sendero cerrado de 32 casillas que serpentea entre los planetas de la partida, dos
// pasarelas doradas en espiral que llevan a la Gran Estrella, remolinos que hacen de atajo y bichos por los rincones.
//
// Un mapa es DATOS + ASPECTO (docs/TABLERO-MAPAS.md, «Interfaz de un mapa»). Este módulo exporta la interfaz completa:
//   DATOS (./estelar-datos.js: puros, sin DOM y sin más import que ../reglas.js; están en shared/tablero/)
//     id · name · blurb
//     layout({ vertical, planets })   casillas, enlaces, puertas, salida, bandeja del dado (apaisado 1500×1080 o de pie 1040×1500)
//     spec(layout, packs)             reparte estaciones, planetas y casillas especiales y coloca los rótulos (3, 4 o 6 planetas)
//     reachable(spec, from, steps, o) a dónde llego con N pasos (aquí, la regla común)
//   ASPECTO (este archivo)
//     css · palette
//     paint(spec, K)                  → { fixed, live, names }: lo que va en el lienzo fijo, en el vivo y los rótulos de las estaciones
//     icon(K, kind, o)                cada tipo de casilla, suelto, para leyendas y botones
//     thumb(o)                        miniatura para la pantalla de elegir mapa
// Lo demás (fichas, dado, emblemas, pistas, cámara, ceremonias…) es común: ../piezas.js, ../nucleo.js, ../momentos.js.
import { g, P, C, E, R, f, stroke, root, defs, tint, shade, ink, mix, lum, rng, starD, spark, sparkD, polar, eye } from '../../core.js';
import { rocketEl, ufoEl, chestEl } from '../../scenes.js';
import { TAU, RAD, FONT_BODY, NIGHT, GOLD_INK, tr, nest, outlined, italic, poly, smooth, rockD, circleD } from '../base.js';
import { WORM_COLORS, shortName, textW, boxAt, boxHit, circleHit, outside, bodyR, placeOn } from '../reglas.js';
import { usePlanet, useLumi, SEAL_OF, sealD, sealMark, emblemNodes, ribbon, wormMark, startFlag, trayNodes, greatStar, stationPlanet, cellsNode, wormsNode, gateNode, sharedIcon, THUMB_TONES } from '../piezas.js';

import { name, layout } from './estelar-datos.js';

export * from './estelar-datos.js';
/** Hoja de estilos propia del mapa (ruta desde la raíz) o null. Este usa solo /css/tablero.css. */
export const css = null;
/** Paleta del mapa: para su miniatura y para quien quiera teñir su tarjeta en la pantalla de elegir mapa. */
export const palette = { sky: ['#0B0E3A', '#141A5C', '#0A0C30'], path: '#3A46C2', edge: '#B7C4FF', accent: '#FFD23F', glow: '#7B4DFF' };

// ═════════════════════════ ASPECTO ═════════════════════════
// ═════════════════════════ Casillas ═════════════════════════
const LIP = 0.2;    // altura del canto, en radios
const shadowUnder = (r) => E(0, r * (LIP + 0.2), r * 1.07, r * 0.96, NIGHT, { opacity: 0.5 });
const glossArc = (r, op = 0.6) => [
  P(`M${f(-r * 0.8)} ${f(-r * 0.3)}A${f(r * 0.86)} ${f(r * 0.86)} 0 0 1 ${f(-r * 0.2)} ${f(-r * 0.83)}`, null, stroke('#FFFFFF', Math.max(2.4, r * 0.1), { opacity: op })),
  C(-r * 0.84, -r * 0.06, Math.max(1.4, r * 0.05), '#FFFFFF', { opacity: op }),
];
/** Casilla con relieve: sombra, canto y tapa (el «hundirse» al caer una ficha lo pinta press() en el lienzo de juego). */
const candy = (r, sideFill, sideInk, cap) => [shadowUnder(r), C(0, r * LIP, r, sideFill, stroke(sideInk, 2.8)), g({ class: 'tb-cap' }, cap)];

/** Casilla de planeta: una tecla del color del planeta con el planeta en pequeño dentro (se reconoce por el dibujo). */
function planetCell(K, pack, r, { gold = false } = {}) {
  const [c0, c1] = pack.colors, I = ink(c1, 0.45);
  return candy(r, gold ? K.goldSide() : K.side(c1), gold ? GOLD_INK : I, [
    gold ? C(0, 0, r, K.gold(), stroke(GOLD_INK, 2.8)) : C(0, 0, r, K.cap(c0, c1), stroke(I, 2.8)),
    gold ? C(0, 0, r * 0.84, K.cap(c0, c1), stroke(I, 2.2)) : null,
    P(sealD(r * 0.7, SEAL_OF(pack)), mix(shade(c1, 0.55), '#0B0E33', 0.62), stroke(tint(c0, 0.55), 2, { opacity: 0.9 })),
    usePlanet(pack, r * (pack.style === 'rings' ? 1.86 : 1.56)),
    glossArc(r),
  ]);
}
/** Remolino (agujero de gusano). Devuelve { base: lo fijo, live: los brazos que giran }. */
function wormCell(K, pair, r) {
  const [c, lo] = WORM_COLORS[pair], n = pair === 'a' ? 3 : 2;
  const arm = (j, r0, r1, turn, w, col, op) => {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12, rr = r0 + (r1 - r0) * u, a = j * TAU / n + u * turn; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    return P(smooth(pts), null, stroke(col, w, { opacity: op }));
  };
  const arms = [];
  for (let j = 0; j < n; j++) arms.push(arm(j, r * 0.16, r * 0.8, 3.3, r * 0.3, lo, 1), arm(j, r * 0.16, r * 0.8, 3.3, r * 0.16, c, 1), arm(j, r * 0.2, r * 0.68, 3.1, r * 0.05, '#FFFFFF', 0.85));
  return {
    base: [
      shadowUnder(r), C(0, 0, r * 1.5, K.glow(c, 0.4)),
      C(0, r * LIP, r, K.side(lo), stroke(ink(lo, 0.4), 2.8)),
      C(0, 0, r, '#0A0B2E', stroke(c, 3.4)),
      C(0, 0, r * 0.9, K.memo(`worm${pair}`, () => K.d.rad([[0, '#05031C'], [0.55, '#1D1260'], [1, mix(c, '#1D1260', 0.45)]], 0.5, 0.5, 0.5))),
    ],
    live: [g({ class: 'tb-spin tb-spin--worm' }, arms), C(0, 0, r * 0.19, '#05061A', stroke(tint(c, 0.6), 1.6))],
    badge: g({ transform: tr(r * 0.72, -r * 0.72) }, [C(0, 0, r * 0.36, ink(lo, 0.4)), C(0, 0, r * 0.3, c), wormMark(pair, r * 0.19, '#FFFFFF')]),
  };
}
/** Cometa: tiras otra vez. */
function cometCell(K, r) {
  const tail = K.memo('comtail', () => K.d.lin([[0, '#7BE7F7', 0], [0.6, '#7BE7F7', 0.8], [1, '#FFFFFF', 1]], 0, 0, 1, 0));
  return candy(r, K.side('#2B6FD6'), '#12306B', [
    C(0, 0, r, K.cap('#DDF6FF', '#6FC3F5'), stroke('#12306B', 2.8)),
    C(0, 0, r * 0.74, K.vert('#2B3FA8', '#141B5C'), stroke('#12306B', 1.8)),
    g({ transform: 'rotate(-38)' }, [
      P(`M${f(r * 0.3)} ${f(-r * 0.3)}Q${f(-r * 0.5)} ${f(-r * 0.42)} ${f(-r * 0.98)} ${f(-r * 0.1)}Q${f(-r * 0.5)} 0 ${f(-r * 0.9)} ${f(r * 0.26)}Q${f(-r * 0.4)} ${f(r * 0.32)} ${f(r * 0.3)} ${f(r * 0.3)}Z`, tail),
      P(`M${f(r * 0.1)} ${f(-r * 0.1)}L${f(-r * 0.6)} ${f(-r * 0.04)}M${f(r * 0.1)} ${f(r * 0.12)}L${f(-r * 0.5)} ${f(r * 0.1)}`, null, stroke('#FFFFFF', 1.8, { opacity: 0.7 })),
      C(r * 0.26, 0, r * 0.33, K.memo('comhead', () => K.d.rad([[0, '#FFFFFF'], [0.55, '#FFF3B0'], [1, '#FFC93C']])), stroke('#B36B00', 2.2)),
      E(r * 0.18, -r * 0.11, r * 0.12, r * 0.07, '#FFFFFF', { opacity: 0.9 }),
    ]),
    spark(-r * 0.3, r * 0.44, r * 0.14, '#FFFFFF'), spark(r * 0.42, -r * 0.46, r * 0.11, '#9BE8FF'),
    glossArc(r, 0.5),
  ]);
}
/** Lumi: eliges el planeta. La mascota asoma de la casilla. */
function lumiCell(K, r) {
  return candy(r, K.side('#1FA98C'), '#0B5E50', [
    C(0, 0, r, K.cap('#B8FFE4', '#2FC9A0'), stroke('#0B5E50', 2.8)),
    C(0, 0, r * 0.74, '#0F3F52', { ...stroke('#0B5E50', 1.8), 'fill-opacity': 0.8 }),
    g({ transform: `translate(${f(-r * 0.98)} ${f(-r * 1.42)})` }, [useLumi(r * 1.96)]),
    glossArc(r, 0.45),
  ]);
}
/** Estación: plataforma grande con bisel dorado y remaches, y dentro el emblema que se gana ahí. */
function padCell(K, pack, r) {
  const [c0, c1] = pack.colors, I = ink(c1, 0.45), rivets = [];
  for (let i = 0; i < 8; i++) { const [x, y] = polar(0, 0, r * 0.895, i * 45 + 22.5); rivets.push(C(x, y, r * 0.05, '#B86A00'), C(x - r * 0.012, y - r * 0.016, r * 0.024, '#FFF8D0')); }
  return [
    E(0, r * 0.36, r * 1.1, r * 1.0, NIGHT, { opacity: 0.55 }),
    C(0, r * 0.24, r, K.goldSide(), stroke(GOLD_INK, 3.2)),
    g({ class: 'tb-cap' }, [
      C(0, 0, r, K.gold(), stroke(GOLD_INK, 3.2)),
      C(0, 0, r * 0.955, null, stroke('#FFFBE0', 2, { opacity: 0.8 })),
      rivets,
      C(0, 0, r * 0.79, K.cap(c0, c1), stroke(I, 2.8)),
      C(0, 0, r * 0.62, K.vert('#2A2F8A', '#0F1245'), stroke(I, 2.4)),
      g({ transform: `scale(${f(r * 0.56 / 50 * 100) / 100})` }, emblemNodes(K, pack, 50)),
      P(`M${f(-r * 0.86)} ${f(-r * 0.3)}A${f(r * 0.91)} ${f(r * 0.91)} 0 0 1 ${f(-r * 0.3)} ${f(-r * 0.86)}`, null, stroke('#FFFFFF', 3.4, { opacity: 0.75 })),
    ]),
  ];
}

// ═════════════════════════ Fondo: cielo, nebulosas y carta de navegación (lienzo fijo) ═════════════════════════
function sky(K, L) {
  const { W, H } = L, place = (x, y) => placeOn(L, x, y), d = K.d, rnd = rng('cielo-gran-viaje'), out = [];
  out.push(R(0, 0, W, H, 34, d.lin([[0, '#0B0E3A'], [0.5, '#141A5C'], [1, '#0A0C30']], 0, 0, 1, 1)));
  const clip = d.clip(R(0, 0, W, H, 34));
  // nebulosas: racimos de luz suave (degradados radiales, sin filtros)
  const NEB = [
    ['#7B4DFF', 0.36, [[250, 190, 330], [90, 330, 220], [470, 60, 210]]],
    ['#E0489B', 0.28, [[1260, 200, 300], [1420, 420, 230], [1040, 70, 190]]],
    ['#22C7EE', 0.26, [[260, 890, 320], [70, 680, 200], [520, 1030, 210]]],
    ['#1FD6A8', 0.2, [[1230, 890, 300], [1440, 720, 190], [990, 1030, 190]]],
    ['#3A6BFF', 0.22, [[750, 110, 230], [750, 980, 230]]],
    ['#FF8A5B', 0.1, [[1100, 540, 210], [400, 540, 210]]],
  ];
  const neb = [];
  for (const [col, op, puffs] of NEB) for (const [x, y, r] of puffs) { const [px, py] = place(x, y); neb.push(C(px, py, r, K.glow(col, op))); }
  // nubes ilustradas: racimos de bolas con un borde de luz, como en un mapa dibujado (tres trazos por nube)
  const cloud = (x, y, sc, col) => {
    const [px, py] = place(x, y), pf = [];
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + rnd.r(-0.3, 0.3); pf.push([Math.cos(a) * 58 * rnd.r(0.7, 1.1), Math.sin(a) * 30 * rnd.r(0.7, 1.1), rnd.r(24, 40)]); }
    pf.push([0, 0, 44]);
    return g({ transform: tr(px, py, sc) }, [
      P(pf.map(([x2, y2, r]) => circleD(x2, y2, r + 5)).join(''), tint(col, 0.35), { opacity: 0.1 }),
      P(pf.map(([x2, y2, r]) => circleD(x2, y2, r)).join(''), col, { opacity: 0.2 }),
      P(pf.map(([x2, y2, r]) => circleD(x2 - r * 0.16, y2 - r * 0.2, r * 0.66)).join(''), tint(col, 0.5), { opacity: 0.12 }),
    ]);
  };
  neb.push(cloud(912, 806, 1.5, '#E0489B'), cloud(604, 300, 1.45, '#8B5CF6'), cloud(1336, 150, 1.0, '#C77DFF'), cloud(178, 1000, 0.95, '#22C7EE'), cloud(700, 46, 0.9, '#E0489B'), cloud(1200, 1020, 1.0, '#8B5CF6'), cloud(48, 560, 0.8, '#E0489B'));
  // polvo de estrellas: tres trazos con cientos de puntos
  const dust = (n, w, col, op) => { let dd = ''; for (let i = 0; i < n; i++) dd += `M${f(rnd.r(8, W - 8))} ${f(rnd.r(8, H - 8))}h0`; return P(dd, null, { stroke: col, 'stroke-width': w, 'stroke-linecap': 'round', opacity: op }); };
  let grid = '';
  for (let x = 125; x < W; x += 125) grid += `M${x} 14V${H - 14}`;
  for (let y = 125; y < H; y += 125) grid += `M14 ${y}H${W - 14}`;
  out.push(g({ 'clip-path': clip }, [
    neb,
    P(grid, null, { stroke: '#9AA6FF', 'stroke-width': 1, opacity: 0.07 }),
    dust(Math.round(W * H / 5600), 1.5, '#C9D4FF', 0.7), dust(Math.round(W * H / 17000), 2.4, '#FFFFFF', 0.8), dust(Math.round(W * H / 64000), 3.6, '#FFF3C4', 0.9),
  ]));
  // marco de carta náutica: fino, para dejarle el sitio a las casillas
  out.push(
    R(4, 4, W - 8, H - 8, 31, null, { stroke: '#2B3399', 'stroke-width': 8, opacity: 0.95 }),
    R(4, 4, W - 8, H - 8, 31, null, { stroke: '#C7CEFF', 'stroke-width': 8, 'stroke-dasharray': '62.5 62.5', opacity: 0.2 }),
    R(1.5, 1.5, W - 3, H - 3, 33, null, { stroke: '#8C97F5', 'stroke-width': 2, opacity: 0.7 }),
  );
  return out;
}
/** Constelación dibujada: estrellas unidas con líneas y su nombre en pequeño. pts en una caja de ~100. */
function constellation(x, y, s, [pts, edges], name, rot = 0) {
  return g({ transform: `translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${s})`, opacity: 0.62 }, [
    P(edges.map(([a, b]) => `M${pts[a][0]} ${pts[a][1]}L${pts[b][0]} ${pts[b][1]}`).join(''), null, stroke('#C9D4FF', 1.4 / s, { opacity: 0.55, 'stroke-dasharray': `${f(5 / s)} ${f(4 / s)}` })),
    P(pts.map((p, i) => (i % 3 === 0 ? sparkD(p[0], p[1], 6 / s) : circleD(p[0], p[1], 2.6 / s))).join(''), '#FFFFFF'),
    name ? italic(name[1], name[2], name[0], f(13 / s), { opacity: 0.85, transform: `rotate(${-rot} ${name[1]} ${name[2]})` }) : null,
  ]);
}
const CONSTEL = {
  gato: [[[10, 40], [18, 8], [34, 26], [58, 26], [74, 8], [82, 40], [66, 66], [26, 66], [38, 44], [54, 44]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0]]],
  corona: [[[6, 60], [0, 14], [26, 38], [46, 4], [66, 38], [92, 14], [86, 60]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]]],
  pez: [[[0, 30], [24, 10], [58, 12], [78, 30], [98, 12], [98, 50], [78, 30], [58, 50], [24, 52]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 7], [7, 8], [8, 0]]],
  carro: [[[0, 10], [26, 18], [50, 30], [72, 28], [78, 56], [108, 60], [112, 30]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]],
};

// ───── bichos y cosas escondidas: cada uno es { still: lo que no se mueve, bob: clase de balanceo } ─────
function whale(K) {
  const I = '#132A6B';
  return [
    P('M-50 -2C-66 -8 -74 -22 -88 -24C-84 -12 -82 -3 -73 3C-82 8 -88 18 -90 28C-74 24 -62 14 -50 6Z', K.vert('#6FB6FF', '#2B55C9'), stroke(I, 2.6)),
    P('M-56 0C-56 -34 -10 -42 30 -31C53 -25 63 -8 61 6C59 24 30 34 -6 32C-36 30 -56 20 -56 0Z', K.vert('#7CC3FF', '#3566DB', '#2748B0'), stroke(I, 2.8)),
    P('M-44 16C-20 30 30 32 56 14C50 26 28 33 -6 32C-28 31 -40 24 -44 16Z', '#D6EEFF', { opacity: 0.9 }),
    P('M4 20C6 32 16 38 26 36C22 30 20 24 20 20Z', K.vert('#5AA5F5', '#2748B0'), stroke(I, 2.2)),
    eye(36, -6, 4.2), E(42, 3, 5, 3, '#FF8FB1', { opacity: 0.6 }),
    P('M44 10Q50 14 56 9', null, stroke(I, 2)),
    P('M-34 -18C-18 -30 8 -32 24 -27', null, stroke('#FFFFFF', 3, { opacity: 0.45 })),
    P(circleD(-20, -6, 1.6) + circleD(-6, -12, 1.2) + circleD(6, -2, 1.5) + circleD(-30, 4, 1.2), '#FFFFFF', { opacity: 0.9 }),
    P(sparkD(10, -52, 7) + sparkD(-2, -44, 4.5) + sparkD(22, -42, 4), '#FFFFFF'),
    P('M10 -34Q8 -40 10 -44', null, stroke('#BFE9FF', 2, { opacity: 0.8 })),
  ];
}
function sleepyMoon(K) {
  const I = '#7A5A12';
  return [
    C(0, 0, 46, K.glow('#FFE9A8', 0.32)),
    P('M10 -30A31 31 0 1 0 22 22A25 25 0 0 1 10 -30Z', K.vert('#FFF6CF', '#FFD98A'), stroke(I, 2.6)),
    P('M-14 -4Q-9 1 -4 -3', null, stroke(I, 2.4)), E(-12, 6, 5, 3, '#FF8FB1', { opacity: 0.6 }), P('M-6 9Q-2 12 2 8', null, stroke(I, 2)),
    P('M-2 -30C8 -44 26 -44 34 -30C24 -32 16 -28 10 -22Z', K.vert('#FF8FB1', '#E0489B'), stroke('#7A1548', 2.4)), C(36, -28, 5, '#FFFFFF', stroke('#7A1548', 2)),
    outlined(40, -2, 'z', 15, '#FFFFFF', '#3B2A7A', 3.5, { class: 'tb-zz' }), outlined(52, -16, 'z', 11, '#FFFFFF', '#3B2A7A', 3, { class: 'tb-zz tb-zz--b' }),
  ];
}
function jelly(K, col = '#C77DFF') {
  const I = ink(col, 0.4);
  return [
    C(0, 0, 34, K.glow(col, 0.3)),
    P('M-13 2Q-17 14 -12 26M-4 4Q-7 18 -2 30M5 4Q9 17 4 28M13 2Q18 13 13 24', null, stroke(tint(col, 0.35), 2.6, { opacity: 0.9 })),
    P('M-18 4A18 19 0 0 1 18 4Q9 9 0 5Q-9 9 -18 4Z', K.vert(tint(col, 0.5), col), stroke(I, 2.4)),
    E(-7, -8, 5, 3, '#FFFFFF', { opacity: 0.6, transform: 'rotate(-30 -7 -8)' }),
    eye(-6, -2, 2.6), eye(6, -2, 2.6),
  ];
}
function treasure(K) {
  const rnd = rng('tesoro-gran-viaje');
  return [
    P('M-74 -40Q-56 -54 -40 -40T-8 -44', null, stroke('#FF6B6B', 3, { 'stroke-dasharray': '2 9', opacity: 0.9 })),
    P('M-91 -41L-77 -27M-77 -41L-91 -27', null, stroke('#7A1020', 7)), P('M-91 -41L-77 -27M-77 -41L-91 -27', null, stroke('#FF6B6B', 3.6)),
    P(rockD(rnd, 0, 22, 48, 9, 0.16), K.vert('#9A8FD0', '#5A4E9E'), stroke('#2A2160', 2.8)),
    P(circleD(-24, 28, 6) + circleD(22, 36, 4) + circleD(30, 18, 3), '#5A4E9E', { opacity: 0.8 }),
    nest(chestEl('gold', { size: null, open: true }), -32, -44, 64, 57.6),
    P(sparkD(30, -40, 7) + sparkD(-32, -30, 5), '#FFFFFF'),
  ];
}
function ufoCamp() {
  return [nest(ufoEl({ size: null, animated: false, color: '#8B5CF6' }), -56, -50, 112, 101.8)];
}
function asteroidField(K) {
  const rnd = rng('asteroides-gran-viaje'), out = [];
  const ROCKS = [[-62, -30, 24], [-8, -50, 17], [44, -34, 27], [78, 12, 15], [-84, 22, 14], [-30, 20, 34], [36, 34, 21], [-2, 58, 13], [72, 54, 10], [-70, 60, 10]];
  for (const [x, y, r] of ROCKS) {
    const col = rnd.pick(['#9A8FD0', '#8D99C4', '#B49BD8']);
    out.push(P(rockD(rnd, x, y, r, 8, 0.2), K.vert(tint(col, 0.25), shade(col, 0.35)), stroke('#2A2160', 2.6)), P(circleD(x + r * 0.2, y + r * 0.2, r * 0.2) + circleD(x - r * 0.3, y + r * 0.3, r * 0.12), '#2A2160', { opacity: 0.3 }), E(x - r * 0.3, y - r * 0.36, r * 0.3, r * 0.14, '#FFFFFF', { opacity: 0.5 }));
  }
  return [
    C(0, 0, 120, K.glow('#9A8FD0', 0.24)), out,
    P('M-30 -6V-46', null, stroke('#2A2160', 5)), P('M-30 -6V-46', null, stroke('#FFFFFF', 2.4)), P('M-30 -46L-4 -38L-30 -29Z', '#FF5B8A', stroke('#7A1548', 2.2)),   // alguien ya ha estado aquí
    P(sparkD(-90, -58, 8) + sparkD(96, -40, 6) + sparkD(60, 78, 5), '#FFFFFF'),
  ];
}
function compass(K) {
  const pt = (rot, len, w, a, b) => g({ transform: `rotate(${rot})` }, [P(`M0 ${-len}L${w} 0L0 0Z`, a), P(`M0 ${-len}L${-w} 0L0 0Z`, b), P(`M0 ${-len}L${w} 0L0 0L${-w} 0Z`, null, stroke('#4A3410', 1.6))]);
  let ticks = ''; for (let i = 0; i < 32; i++) { const [x1, y1] = polar(0, 0, 44, i * 11.25), [x2, y2] = polar(0, 0, i % 4 ? 48 : 51, i * 11.25); ticks += `M${x1} ${y1}L${x2} ${y2}`; }
  return [
    C(0, 0, 56, '#0B0E33', { opacity: 0.55 }),
    C(0, 0, 54, null, stroke('#FFD98A', 2, { opacity: 0.85 })), C(0, 0, 41, null, stroke('#FFD98A', 1.4, { opacity: 0.7 })),
    P(ticks, null, stroke('#FFD98A', 1.4, { opacity: 0.8 })),
    [45, 135, 225, 315].map((r) => pt(r, 30, 7, '#E7B24A', '#9A6A1A')), [90, 180, 270].map((r) => pt(r, 44, 9.5, '#FFF3C4', '#D89B2B')), pt(0, 50, 10.5, '#FF8FA3', '#D93B5E'),
    C(0, 0, 6, K.gold(), stroke('#4A3410', 1.8)), P(starD(0, -66, 9, 4.2, 5), K.gold(), stroke('#4A3410', 1.6)),
  ];
}
// box: la caja del dibujo en sus propias unidades [x0, y0, x1, y1] (para comprobar que no pisa el sendero)
const LANDMARKS = [
  { make: (K) => whale(K), name: 'La Ballena Viajera', s: 1.5, home: [92, 250, 0.8], bob: 'tb-bob tb-bob--slow', box: [-90, -56, 62, 38] },
  { make: (K) => treasure(K), name: 'Isla del Tesoro', s: 1.45, home: [1408, 770, 0.84], bob: 'tb-bob tb-bob--slow', box: [-94, -52, 50, 70] },
  { make: (K) => asteroidField(K), name: 'Campo de Asteroides', s: 1.25, home: null, bob: 'tb-bob tb-bob--slow', box: [-100, -66, 104, 84] },
  { make: () => ufoCamp(), name: 'Aquí hay marcianos', s: 1.5, home: [1408, 80, 0.9], bob: 'tb-bob', box: [-56, -50, 56, 52] },
];
/**
 * Sitio de un paraje grande junto a un ancla sin estación: se aleja de la casilla y, si hace falta, encoge, hasta que ni
 * su dibujo ni su rótulo tocan ninguna casilla ni se salen del mapa. Devuelve { x, y, s, label: {x, y} }.
 */
function landmarkSpot(L, lm, sp, taken) {
  const k = L.k, c = sp.cell, dx = sp.x - c.x, dy = sp.y - c.y, m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m, fs = 19 * k, lw = textW(lm.name, fs) * 1.04 + 16;
  let best = null;
  for (const s of [lm.s, lm.s * 0.88, lm.s * 0.76, lm.s * 0.66, lm.s * 0.56]) {
    for (const more of [0, 24, 48, 76, 104, 136]) {
      const x = c.x + ux * (m + more * k), y = c.y + uy * (m + more * k), [bx0, by0, bx1, by1] = lm.box.map((v) => v * s * k);
      const art = { x0: x + bx0, y0: y + by0, x1: x + bx1, y1: y + by1 };
      for (const below of [uy >= 0, uy < 0]) {     // el rótulo, al lado contrario de la casilla si se puede
        const ly = below ? art.y1 + fs * 0.95 : art.y0 - fs * 0.5, lb = boxAt((art.x0 + art.x1) / 2, ly - fs * 0.32, lw, fs * 1.25);
        let cost = (lm.s - s) * 90 + more * 0.12 + (outside(art, L, 14) + outside(lb, L, 14)) * 40;
        for (const o of L.cells) cost += (circleHit(art, o.x, o.y, o.r + 10 * k) + circleHit(lb, o.x, o.y, o.r + 6 * k)) * 12;
        for (const st of L.stations) cost += (circleHit(art, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size) + 8) + circleHit(lb, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size))) * 10 + (boxHit(art, st.label.box) + boxHit(lb, st.label.box)) * 0.3;
        for (const t of taken) cost += boxHit(art, t) * 0.2 + boxHit(lb, t) * 0.4;
        if (!best || cost < best.cost - 1e-6) best = { x, y, s, cost, art, lb, label: { x: (art.x0 + art.x1) / 2, y: ly } };
      }
    }
  }
  taken.push(best.art, best.lb);
  return best;
}
/** Decoración: { fixed: va al lienzo fijo, live: se balancea en el lienzo vivo }. Los grandes se mudan a los parajes libres. */
function decor(K, L) {
  const { k } = L, place = (x, y) => placeOn(L, x, y), fixed = [], live = [];
  const at = (x, y, nodes, s = 1, cls = null) => { const [px, py] = place(x, y); return g({ transform: tr(px, py, s * k) }, [cls ? g({ class: cls }, nodes) : nodes]); };
  const co = (name, x, y, s, label, rot = 0) => { const [px, py] = place(x, y); return constellation(px, py, s, CONSTEL[name], label, rot); };
  /** ¿Cabe algo de radio r en (x, y) sin tocar casillas, planetas ni parajes? (los adornos pequeños que estorban no se pintan) */
  const taken = [];
  const clear = (x, y, r) => L.cells.every((c) => Math.hypot(c.x - x, c.y - y) > c.r + r) && L.stations.every((st) => Math.hypot(st.planet.x - x, st.planet.y - y) > bodyR(st.pack, st.planet.size) + r * 0.7 && !boxHit(boxAt(x, y, r * 2, r * 2), st.label.box)) && taken.every((t) => !boxHit(boxAt(x, y, r * 2, r * 2), t));
  fixed.push(co('gato', 470, 30, 0.6, ['El Gato', 46, 92]), co('corona', 990, 26, 0.56, ['La Corona', 46, 92]), co('pez', 450, 1002, 0.6, ['El Pez', 49, 80]), co('carro', 990, 1004, 0.56, ['El Carro', 56, 84]));
  // los personajes grandes: en su rincón o, si hay parajes sin planeta (partidas a 3 y 4), allí y a lo grande, con su nombre
  const spares = [...(L.spares ?? [])]; let home = null;      // home: el rincón de la ballena, de donde sale a buscar a la gente (../sorpresas/ballena.js)
  LANDMARKS.forEach((lm, i) => {
    const sp = spares.length && (lm.home == null || i < 3 || spares.length > 1) ? spares.shift() : null;
    if (sp) {
      const spot = landmarkSpot(L, lm, sp, taken);
      live.push(g({ transform: tr(spot.x, spot.y, spot.s * k), class: 'tb-landmark' }, [lm.bob ? g({ class: lm.bob }, lm.make(K)) : lm.make(K)])); if (!i) home = { node: live.at(-1), x: spot.x, y: spot.y, s: spot.s * k };
      live.push(outlined(spot.label.x, spot.label.y, lm.name, 19 * k, '#E4E8FF', '#141A5C', 5, { 'font-family': FONT_BODY, 'font-style': 'italic', 'font-weight': 800 }));
    } else if (lm.home) { const [hx, hy] = place(lm.home[0], lm.home[1]); if (clear(hx, hy, 52 * lm.home[2] * k)) { live.push(at(lm.home[0], lm.home[1], lm.make(K), lm.home[2], lm.bob)); if (!i) home = { node: live.at(-1), x: hx, y: hy, s: lm.home[2] * k }; } }
  });
  { // la luna dormilona y el rótulo de su nebulosa: donde no haya casillas
    const [nx, ny] = place(904, 792);
    if (clear(nx, ny, 50 * k)) {
      live.push(at(904, 792, sleepyMoon(K), 1.25, 'tb-bob tb-bob--slow'));
      const fits = (dy) => L.cells.every((c) => circleHit(boxAt(nx, ny + dy * k - 5 * k, 200 * k, 24 * k), c.x, c.y, c.r) === 0), dy = [-68, 82].find(fits);
      if (dy != null) fixed.push(italic(nx, ny + dy * k, 'Nebulosa de Algodón', 14 * k, { 'letter-spacing': 1.5, opacity: 0.55 }));
    }
  }
  fixed.push(at(100, 986, compass(K), 0.82));
  for (const [x, y, col, s, cls] of [[78, 760, '#FF8FD0', 1, 'tb-bob'], [1426, 330, '#7CF5C4', 0.86, 'tb-bob tb-bob--b']]) { const [jx, jy] = place(x, y); if (clear(jx, jy, 30 * k)) live.push(at(x, y, jelly(K, col), s, cls)); }
  const [sx0, sy] = place(1396, 1026), sx = Math.min(sx0, L.W - 84);
  fixed.push(g({ transform: tr(sx, sy), opacity: 0.75 }, [   // escala del mapa
    P('M-56 0H56M-56 -6V6M-28 -4V4M0 -6V6M28 -4V4M56 -6V6', null, stroke('#C9D4FF', 1.8)), P('M-56 -3h28v6h-28ZM0 -3h28v6h-28Z', '#C9D4FF'),
    italic(0, 24, '1 salto = 1 casilla', 13),
  ]));
  // destellos y estrellas fugaces
  const rnd = rng('destellos-gran-viaje');
  for (let i = 0; i < 7; i++) (i < 4 ? live : fixed).push(spark(rnd.r(60, L.W - 60), rnd.r(50, L.H - 50), rnd.r(6, 10), i % 3 === 0 ? '#FFE9A8' : '#FFFFFF', i < 4 ? { class: `tga-twinkle tga-d${i % 5 + 1}` } : { opacity: 0.8 }));
  const shoot = K.memo('shoot', () => K.d.lin([[0, '#FFFFFF', 1], [1, '#FFFFFF', 0]], 1, 0, 0, 0));
  live.push(g({ class: 'tb-shoot' }, [P('M0 0L-70 26', null, stroke(shoot, 3)), spark(0, 0, 6, '#FFFFFF')]));
  // un cohete pequeño cruza el mapa de vez en cuando
  live.push(g({ class: 'tb-fly' }, [g({ transform: `${tr(...place(430, 930))} rotate(62)` }, [nest(rocketEl({ size: null, animated: false }), -24, -29, 48, 57.6)])]));
  return { fixed, live, home };
}

// ═════════════════════════ Sendero y pasarelas (lienzo fijo) ═════════════════════════
function trail(K, L) {
  const w = L.r.cell * 2 + 14, out = [];
  const band = (dd, width, edge, fill, dots, glow) => [
    P(dd, null, stroke(NIGHT, width + 22, { opacity: 0.45 })),
    P(dd, null, stroke(glow, width + 34, { opacity: 0.12 })),
    P(dd, null, stroke(edge, width + 9)),
    P(dd, null, stroke(fill, width)),
    P(dd, null, stroke('#FFFFFF', width - 26, { opacity: 0.07 })),
    P(dd, null, stroke(dots, 3.4, { 'stroke-dasharray': '0.1 14', opacity: 0.8 })),
  ];
  for (const a of L.arms) {
    const gate = L.cells[a.gate], dd = smooth([[gate.x, gate.y], ...a.pts.slice(1), [L.cx, L.cy]]);
    out.push(g({ class: 'tb-arm' }, band(dd, L.r.arm * 2 + 12, '#FFD23F', '#4B2A80', '#FFE39C', '#FFB347')));
    // galones dorados: por aquí se va a la Gran Estrella
    const cs = L.cells.filter((c) => c.arm === L.arms.indexOf(a));
    let chev = '';
    for (let i = 0; i < cs.length - 1; i++) {
      const p = cs[i], q = cs[i + 1], mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, an = Math.atan2(q.y - p.y, q.x - p.x), c = Math.cos(an), s = Math.sin(an);
      const pt = (u, v) => `${f(mx + u * c - v * s)} ${f(my + u * s + v * c)}`;
      chev += `M${pt(-9, -13)}L${pt(4, 0)}L${pt(-9, 13)}`;
    }
    out.push(P(chev, null, stroke('#3B1E66', 9)), P(chev, null, stroke('#FFE066', 4.6)));
  }
  out.push(g({ class: 'tb-loop' }, band(poly(L.loopPts, true), w, '#B7C4FF', '#3A46C2', '#DCE4FF', '#7B8CFF')));
  return out;
}
/** Polvo de galaxia alrededor de la Gran Estrella: dos brazos de adorno entre las pasarelas. */
function galaxy(K, L) {
  const { cx, cy } = L, rnd = rng('galaxia-gran-viaje'), out = [];
  out.push(C(cx, cy, 330, K.glow('#FFB347', 0.2)));
  for (const a of L.arms) {
    const pts = a.pts.slice(4).map(([x, y]) => [cx - (y - cy) * 0.84, cy + (x - cx) * 0.84]), dd = smooth(pts);
    out.push(P(dd, null, stroke('#8FB8FF', 70, { opacity: 0.07 })), P(dd, null, stroke('#D8C2FF', 28, { opacity: 0.09 })));
    let dust = '';
    for (const p of pts) for (let i = 0; i < 4; i++) dust += `M${f(p[0] + rnd.r(-32, 32))} ${f(p[1] + rnd.r(-32, 32))}h0`;
    out.push(P(dust, null, { stroke: '#DCE6FF', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.7 }));
  }
  return out;
}

// ═════════════════════════ Estaciones: el planeta pegado a su plataforma ═════════════════════════
function moon(K, x, y, r, color, base) {
  const I = ink(color, 0.45);
  return g({ transform: tr(x, y) }, [
    C(0, 0, r, K.ball(color), stroke(I, 2.2)),
    P(circleD(-r * 0.3, r * 0.2, r * 0.22) + circleD(r * 0.34, -r * 0.24, r * 0.15) + circleD(r * 0.18, r * 0.46, r * 0.11), shade(color, 0.22), { opacity: 0.8 }),
    E(-r * 0.36, -r * 0.44, r * 0.26, r * 0.13, '#FFFFFF', { opacity: 0.6, transform: `rotate(-30 ${f(-r * 0.36)} ${f(-r * 0.44)})` }),
    base ? g({ transform: `translate(0 ${f(-r * 0.92)})` }, [   // base lunar: cúpula con antena
      P(`M${f(-r * 0.52)} 2A${f(r * 0.52)} ${f(r * 0.56)} 0 0 1 ${f(r * 0.52)} 2Z`, '#BFEFFF', { ...stroke('#1D3A6B', 2), 'fill-opacity': 0.9 }),
      R(-r * 0.62, 0, r * 1.24, r * 0.2, r * 0.1, '#E8ECFF', stroke('#1D3A6B', 1.8)),
      P(`M${f(r * 0.3)} ${f(-r * 0.4)}V${f(-r * 0.95)}`, null, stroke('#1D3A6B', 1.8)), C(r * 0.3, -r * 1.02, r * 0.11, '#FF5B77'),
    ]) : null,
  ]);
}
/**
 * Escenario de una estación (KF pinta en el lienzo fijo, K en el vivo y KT en el de juego).
 * { fixed: halo y haz de luz hasta la plataforma · live: el planeta con cara y su luna · label: la cinta con su nombre y su marca }
 * La cinta va en el lienzo de juego, por encima de las fichas, en el sitio que eligió labelSpot().
 */
function stationScene(KF, K, st, L, KT = K) {
  const pack = st.pack, [c0, c1, c2] = pack.colors, rnd = rng(`escena:${pack.id}`), k = L.k;
  const { x: px, y: py, size } = st.planet, R0 = bodyR(pack, size);
  const dx = st.x - px, dy = st.y - py, m = Math.hypot(dx, dy), ux = dx / m, uy = dy / m, nx = -uy, ny = ux;
  // haz de luz del planeta a su plataforma
  const w0 = R0 * 0.5, w1 = st.r * 1.16;
  const beam = P(`M${f(px + nx * w0)} ${f(py + ny * w0)}L${f(st.x + nx * w1)} ${f(st.y + ny * w1)}A${f(w1)} ${f(w1)} 0 0 0 ${f(st.x - nx * w1)} ${f(st.y - ny * w1)}L${f(px - nx * w0)} ${f(py - ny * w0)}Z`,
    KF.d.lin([[0, tint(c0, 0.4), 0], [0.55, tint(c0, 0.4), 0.5], [1, tint(c0, 0.6), 0.75]], f(px), f(py), f(st.x), f(st.y), true));
  // la luna va al lado contrario de la plataforma
  const far = (deg, dist) => [Math.cos(Math.atan2(-uy, -ux) + deg * RAD) * dist, Math.sin(Math.atan2(-uy, -ux) + deg * RAD) * dist];
  const [mx, my] = far(rnd.r(-62, -40), R0 + 34 * k);
  return {
    fixed: [
      C(px, py, R0 * 1.9, KF.glow(c0, 0.38)),
      beam,
      C(st.x, st.y, st.r * 1.5, KF.glow(tint(c0, 0.3), 0.55)),
    ],
    live: stationPlanet(st, moon(K, mx, my, 15 * k, tint(c2, 0.2), true)),
    label: ribbon(KT, st.label.x, st.label.y, shortName(pack), lum(c1) > 0.62 ? shade(c1, 0.35) : c1, st.label.fs, { mark: sealMark(KT, pack, st.label.fs * 0.46) }),
  };
}

// ═════════════════════════ El mapa entero: qué va en cada lienzo ═════════════════════════
/** Los dibujos de casilla de este mapa (los monta cellsNode()). */
const DRAW = { planet: planetCell, station: padCell, worm: wormCell, comet: cometCell, lumi: lumiCell };
/**
 * Pinta el mapa de una partida. El tablero (../nucleo.js) pone encima lo común: pistas, dado, fichas, etiquetas y efectos.
 * @param {object} L  spec()
 * @param {{fixed:object, live:object, top:object}} K  la caja de pinturas (kit) de cada lienzo
 * @param {{surprise?:boolean}} [o]  con la sorpresa encendida, devuelve también `loose.home`: el dibujo pequeño de la ballena y su sitio (null si no cabe)
 * @returns {{fixed:Array, live:Array, names:Array, loose:{home:object|null}|null}}
 *   fixed: lienzo FIJO (cielo, sendero, bandeja, casillas): se pinta una vez y no se anima nunca
 *   live:  lienzo VIVO (puertas, planetas de las estaciones, banderín, Gran Estrella, bichos, remolinos): lo poco que se mueve
 *   names: rótulos de las estaciones; van en el lienzo de JUEGO, por encima de las fichas
 */
export function paint(L, { fixed: KF, live: KL, top: KT }, { surprise = false } = {}) {
  const k = L.k, tray = L.tray;
  const dec = decor(KF, L), scenes = L.stations.map((st) => stationScene(KF, KL, st, L, KT)), sun = greatStar(KL, { ribbonSize: 21 * k });
  const fixed = [
    g({ class: 'tb-l-sky' }, sky(KF, L)),
    g({ class: 'tb-l-galaxy' }, galaxy(KF, L)),
    g({ class: 'tb-l-decor' }, dec.fixed),
    g({ class: 'tb-l-halos' }, [scenes.map((s) => s.fixed), g({ transform: tr(L.cx, L.cy) }, greatStar(KF, { name: false }).halo)]),
    trail(KF, L),
    g({ transform: tr(tray.x, tray.y) }, trayNodes(KF, tray.r)),
    cellsNode(KF, L, DRAW),
  ];
  const gates = L.arms.map((a) => {
    const gate = L.cells[a.gate], far = Math.hypot(a.door.x - gate.x, a.door.y - gate.y) + 6;
    return gateNode(KL, L, a.door, smooth([[a.door.x, a.door.y], ...a.pts.filter((p) => Math.hypot(p[0] - gate.x, p[1] - gate.y) > far), [L.cx, L.cy]]), L.r.arm + 12 * k);
  });
  const start = L.cells[L.start];
  // primero lo quieto y después lo que se mueve: así el navegador no tiene que partir el lienzo en decenas de capas
  const live = [
    g({ class: 'tb-l-gates' }, gates),
    scenes.map((s) => s.live),
    g({ transform: tr(start.x, start.y) }, [startFlag(KL, start.r)]),
    g({ transform: tr(L.cx, L.cy), class: 'tb-sun' }, [sun.rays, sun.body]),
    g({ class: 'tb-l-decor' }, dec.live),
    wormsNode(KL, L, DRAW),
  ];
  return { fixed, live, names: scenes.map((s) => s.label), loose: surprise ? { home: dec.home } : null };
}

/**
 * Una casilla suelta con el aspecto de este mapa, para leyendas y botones (la monta cellIconEl()). Cabe en una caja de
 * 112×116 centrada en (0,0). kind: 'planet' | 'station' | 'worm' | 'comet' | 'lumi' | 'star' | 'gate'.
 * @param {object} K  caja de pinturas del icono   @param {{pack?:object, pair?:string, n?:number}} o  n: emblemas que pide la puerta
 */
export function icon(K, kind, { pack, pair = 'a', n = 6 } = {}) {
  if (kind === 'star' || kind === 'gate') return sharedIcon(K, kind, { n });
  if (kind === 'station') return padCell(K, pack, 46);
  if (kind === 'worm') { const w = wormCell(K, pair, 40); return [w.base, w.live, w.badge]; }
  if (kind === 'comet') return cometCell(K, 42);
  if (kind === 'lumi') return g({ transform: 'translate(0 8)' }, lumiCell(K, 40));
  return planetCell(K, pack, 42);
}

/**
 * Miniatura del mapa para la pantalla de elegir mapa: ligera (una veintena de nodos), sin animaciones y reconocible a
 * 160 px de ancho por su silueta (el sendero ondulado, las dos pasarelas en espiral y la Gran Estrella), no por el color.
 * @param {{size?:number|null, title?:string}} o  size: ancho en px (null = lo dimensiona el CSS)
 */
export function thumb({ size = 160, title = name } = {}) {
  const L = layout({ planets: 6 }), d = defs(), s = root(`0 0 ${L.W} ${L.H}`, { size, title, cls: 'tb-thumb tb-thumb--estelar' }), rnd = rng('miniatura-estelar');
  const loop = poly(L.loopPts, true), arms = L.arms.map((a) => smooth([[L.cells[a.gate].x, L.cells[a.gate].y], ...a.pts.slice(1), [L.cx, L.cy]])).join('');
  let dust = '';
  for (let i = 0; i < 34; i++) dust += `M${f(rnd.r(40, L.W - 40))} ${f(rnd.r(40, L.H - 40))}h0`;
  const anchors = L.cells.filter((c) => c.anchor != null), cols = THUMB_TONES;
  s.appendChild(d.el);
  s.appendChild(g(null, [
    R(0, 0, L.W, L.H, 90, d.lin(palette.sky.map((c, i) => [i / 2, c]), 0, 0, 1, 1)),
    C(250, 200, 330, palette.glow, { opacity: 0.3 }), C(1260, 880, 320, '#22C7EE', { opacity: 0.2 }), C(1280, 200, 280, '#E0489B', { opacity: 0.22 }),
    P(dust, null, { stroke: '#FFFFFF', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.8 }),
    P(loop, null, stroke(palette.edge, 104)), P(loop, null, stroke(palette.path, 82)),
    P(arms, null, stroke(palette.accent, 84)), P(arms, null, stroke('#4B2A80', 60)),
    P(loop, null, stroke('#FFFFFF', 12, { 'stroke-dasharray': '0.1 58', opacity: 0.85 })),
    anchors.map((c, i) => C(c.x, c.y, 62, cols[i % cols.length], stroke('#FFFFFF', 12))),
    C(L.cx, L.cy, 150, '#FF9A10', { opacity: 0.45 }),
    P(starD(L.cx, L.cy, 122, 64, 12), '#FFB020'),
    C(L.cx, L.cy, 86, '#FFE066', stroke('#E67E00', 10)),
    P(starD(L.cx, L.cy - 4, 56, 27, 5), '#FFFBE0'),
    R(14, 14, L.W - 28, L.H - 28, 78, null, { stroke: '#8C97F5', 'stroke-width': 28 }),
  ]));
  return s;
}
