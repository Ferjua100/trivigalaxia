// TriviGalaxia · «El Gran Viaje» · MAPA «solar» (Sistema solar) · ASPECTO.
//
// Un SISTEMA SOLAR visto en perspectiva: dos órbitas de plataformas que flotan alrededor de la Gran Estrella, con los
// planetas de la partida repartidos por fuera (los de la órbita grande) y entre las dos (los de la pequeña). Lo de
// delante es mayor que lo del fondo y tapa a lo de detrás; debajo de cada plataforma queda su luz sobre el plano.
// Dos puentes de luz cruzan de una órbita a otra por encima de los carriles, los remolinos dejan su estela por el suelo y
// una rampa dorada sube en espiral desde la órbita pequeña hasta la Gran Estrella.
//
// Un mapa es DATOS + ASPECTO (docs/TABLERO-MAPAS.md, «Interfaz de un mapa»):
//   ./solar-datos.js             DATOS: id, name, blurb, layout(), spec(), reachable() (puros, sin DOM)
//   ./solar.js                   ASPECTO (este): css, palette, paint(), icon(), thumb() y tunnelD()
//   /css/tablero-solar.css       sus estilos, todos bajo .tb-mapa-solar
// Lo demás (fichas, dado, emblemas, pistas, cámara, ceremonias, puertas, Gran Estrella…) es común: ../piezas.js,
// ../nucleo.js, ../momentos.js. Se ve en /dev/tablero.html?mapa=solar y se comprueba en /dev/tablero-mapas.html.
import { g, P, C, E, R, f, stroke, root, defs, tint, shade, ink, mix, lum, rng, starD, spark, sparkD } from '../../core.js';
import { rocketEl } from '../../scenes.js';
import { TAU, RAD, FONT_BODY, GOLD_INK, tr, nest, outlined, smooth, rockD, circleD } from '../base.js';
import { WORM_COLORS, shortName, textW, boxAt, boxHit, circleHit, outside, bodyR } from '../reglas.js';
import { usePlanet, useLumi, SEAL_OF, sealD, sealMark, emblemNodes, ribbon, wormMark, startFlag, trayNodes, greatStar, starRibbon, stationPlanet, cellArt, cellsNode, wormsNode, gateNode, sharedIcon, THUMB_TONES } from '../piezas.js';

import { name, layout, nearOf } from './solar-datos.js';

export * from './solar-datos.js';
/** Hoja de estilos propia: la enlaza loadMap(). Todo lo que hay dentro va bajo .tb-mapa-solar. */
export const css = '/css/tablero-solar.css';
/** Paleta del mapa: para su miniatura y para teñir su tarjeta en la pantalla de elegir mapa. */
export const palette = { sky: ['#05071F', '#10134A', '#2A1050'], path: '#4A54D6', edge: '#B9C2FF', accent: '#FFD23F', glow: '#FF9F1C' };

// ═════════════════════════ El plano de las órbitas ═════════════════════════
/** Semiejes de la elipse que queda a la altura `e` entre las dos órbitas (0 = la grande, 1 = la pequeña; fuera de 0…1, más allá). */
const axes = (L, e) => [L.orbit.out[0] + (L.orbit.inn[0] - L.orbit.out[0]) * e, L.orbit.out[1] + (L.orbit.inn[1] - L.orbit.out[1]) * e];
/** Punto del plano: a la altura `e` y en el ángulo `th` (0 = al fondo; crece en el sentido del reloj). */
const onPlane = (L, e, th) => { const [a, b] = axes(L, e); return [L.orbit.x + a * Math.sin(th), L.orbit.y - b * Math.cos(th)]; };
/** Ángulo de una casilla en su órbita. */
const angleOf = (L, c) => { const [a, b] = axes(L, c.orbit === 1 ? 1 : 0); return Math.atan2((c.x - L.orbit.x) / a, -(c.y - L.orbit.y) / b); };
const ellD = (x, y, rx, ry) => `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(rx * 2)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-rx * 2)} 0Z`;
/**
 * Camino del túnel entre dos remolinos: una espiral sobre el plano, de una órbita a la otra (o, si los dos están en la
 * misma órbita, un arco que se abre por fuera). Lo usa el tablero para las pistas y para el viaje, y este mapa para
 * dejar la estela pintada en el suelo.
 */
export function tunnelD(L, A, B) {
  return smooth(tunnelPts(L, A, B, 22));
}
/** Los puntos de esa espiral, en N tramos. */
function tunnelPts(L, A, B, N) {
  const eA = A.orbit === 1 ? 1 : 0, eB = B.orbit === 1 ? 1 : 0, tA = angleOf(L, A);
  let dt = angleOf(L, B) - tA; while (dt > Math.PI) dt -= TAU; while (dt < -Math.PI) dt += TAU;
  const pts = [];
  for (let i = 0; i <= N; i++) { const u = i / N, s = u * u * (3 - 2 * u); pts.push(onPlane(L, eA + (eB - eA) * s - (eA === eB ? 0.25 * Math.sin(Math.PI * u) : 0), tA + dt * u)); }
  return pts;
}

// ═════════════════════════ Plataformas (las casillas) ═════════════════════════
const LIP = 0.25;    // grosor del canto, en radios
const rimArc = (r, op = 0.6) => P(`M${f(-r * 0.8)} ${f(-r * 0.3)}A${f(r * 0.86)} ${f(r * 0.86)} 0 0 1 ${f(-r * 0.2)} ${f(-r * 0.83)}`, null, stroke('#FFFFFF', Math.max(2.4, r * 0.09), { opacity: op }));
/** Las tres luces de posición del canto (una sola forma). */
const lampsD = (r) => circleD(0, r * (LIP + 0.86), r * 0.075) + circleD(-r * 0.6, r * (LIP + 0.66), r * 0.06) + circleD(r * 0.6, r * (LIP + 0.66), r * 0.06);
/**
 * Plataforma que flota: su luz sobre el plano, el canto con sus luces de posición y la tapa (el «hundirse» al caer una
 * ficha lo pinta el tablero en el lienzo de juego).
 */
const under = (K, r, glow) => [E(0, r * 1.28, r * 1.16, r * 0.5, K.glow(glow, 0.8), { class: 'tb-solar-under' }), C(0, r * (LIP + 0.15), r * 0.93, tint(glow, 0.35), { opacity: 0.9, class: 'tb-solar-under' })];
const platform = (K, r, glow, sideFill, sideInk, cap) => [
  under(K, r, glow),
  C(0, r * LIP, r, sideFill, stroke(sideInk, 2.8)),
  P(lampsD(r), '#EAF6FF', { opacity: 0.92 }),
  g({ class: 'tb-cap' }, cap),
];
/** Marcas del aro de una plataforma (rayitas alrededor, como una pista de aterrizaje). */
const ticks = (r, color, op = 0.5) => C(0, 0, r, null, { stroke: color, 'stroke-width': f(r * 0.09), 'stroke-dasharray': `${f(r * 0.05)} ${f(r * 0.212)}`, opacity: op });

/** Casilla de planeta: plataforma del color del planeta con su ventana (la silueta de su sello) y el planeta dentro. */
function planetCell(K, pack, r, { gold = false } = {}) {
  const [c0, c1] = pack.colors, I = ink(c1, 0.45);
  return platform(K, r, gold ? '#FFD98A' : tint(c0, 0.3), gold ? K.goldSide() : K.side(mix(c1, '#27306E', 0.35)), gold ? GOLD_INK : ink(c1, 0.5), [
    gold ? C(0, 0, r, K.gold(), stroke(GOLD_INK, 2.8)) : C(0, 0, r, K.vert(tint(c0, 0.78), tint(c0, 0.34), mix(c0, c1, 0.6)), stroke(I, 2.8)),
    ticks(r * 0.9, gold ? GOLD_INK : I, gold ? 0.45 : 0.4),
    C(0, 0, r * 0.8, K.cap(c0, c1), stroke(I, 2.2)),
    P(sealD(r * 0.62, SEAL_OF(pack)), mix(shade(c1, 0.55), '#0B0E33', 0.62), stroke(tint(c0, 0.55), 2, { opacity: 0.9 })),
    usePlanet(pack, r * (pack.style === 'rings' ? 1.66 : 1.4)),
    rimArc(r),
  ]);
}
/** Estación: muelle grande y dorado, con sus luces de aterrizaje alrededor y, dentro, el emblema que se gana ahí. */
function padCell(K, pack, r) {
  const [c0, c1] = pack.colors, I = ink(c1, 0.45);
  let lights = '';
  for (let i = 0; i < 12; i++) lights += circleD(Math.cos((i * 30 + 15) * RAD) * r * 0.9, Math.sin((i * 30 + 15) * RAD) * r * 0.9, r * (i % 2 ? 0.04 : 0.052));
  return [
    under(K, r, tint(c0, 0.3)),
    C(0, r * LIP, r, K.goldSide(), stroke(GOLD_INK, 3.2)),
    P(lampsD(r), '#FFFBE0', { opacity: 0.95 }),
    g({ class: 'tb-cap' }, [
      C(0, 0, r, K.gold(), stroke(GOLD_INK, 3.2)),
      C(0, 0, r * 0.955, null, stroke('#FFFBE0', 2, { opacity: 0.8 })),
      P(lights, '#FFFFFF', stroke('#B86A00', 1.2)),
      C(0, 0, r * 0.8, K.cap(c0, c1), stroke(I, 2.8)),
      ticks(r * 0.71, '#FFFFFF', 0.55),
      C(0, 0, r * 0.62, K.vert('#232B86', '#0C1040'), stroke(I, 2.4)),
      g({ transform: `scale(${f(r * 0.56 / 50 * 100) / 100})` }, emblemNodes(K, pack, 50)),
      P(`M${f(-r * 0.86)} ${f(-r * 0.3)}A${f(r * 0.91)} ${f(r * 0.91)} 0 0 1 ${f(-r * 0.3)} ${f(-r * 0.86)}`, null, stroke('#FFFFFF', 3.4, { opacity: 0.75 })),
    ]),
  ];
}
/** Remolino (agujero de gusano): un portal. Devuelve { base: lo fijo · live: los brazos que giran · badge: la marca de su pareja }. */
function wormCell(K, pair, r) {
  const [c, lo] = WORM_COLORS[pair], n = pair === 'a' ? 3 : pair === 'b' ? 2 : 4;
  const arm = (j, w, col, op, r0 = 0.16, r1 = 0.78) => {
    const pts = [];
    for (let i = 0; i <= 11; i++) { const u = i / 11, rr = r * (r0 + (r1 - r0) * u), a = j * TAU / n + u * 3.2; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    return P(smooth(pts), null, stroke(col, w, { opacity: op }));
  };
  const arms = [];
  for (let j = 0; j < n; j++) arms.push(arm(j, r * 0.24, c, 1), arm(j, r * 0.07, '#FFFFFF', 0.9, 0.2, 0.66));
  return {
    base: [
      under(K, r, c),
      C(0, r * LIP, r, K.side(lo), stroke(ink(lo, 0.4), 2.8)),
      P(lampsD(r), tint(c, 0.6), { opacity: 0.95 }),
      C(0, 0, r, K.vert(tint(c, 0.5), c, lo), stroke(ink(lo, 0.4), 2.8)),
      C(0, 0, r * 0.84, K.memo(`sworm${pair}`, () => K.d.rad([[0, '#03021A'], [0.5, '#1A1058'], [1, mix(c, '#1A1058', 0.4)]], 0.5, 0.5, 0.5)), stroke(ink(lo, 0.5), 2)),
    ],
    live: [g({ class: 'tb-spin tb-spin--worm' }, arms), C(0, 0, r * 0.17, '#03021A', stroke(tint(c, 0.6), 1.6))],
    badge: g({ transform: tr(r * 0.72, -r * 0.72) }, [C(0, 0, r * 0.36, ink(lo, 0.4)), C(0, 0, r * 0.3, c), wormMark(pair, r * 0.19, '#FFFFFF')]),
  };
}
/** Cometa: tiras otra vez. Una plataforma de hielo con el cometa pasando por encima. */
function cometCell(K, r) {
  const tail = K.memo('scomtail', () => K.d.lin([[0, '#9BE8FF', 0], [0.55, '#9BE8FF', 0.85], [1, '#FFFFFF', 1]], 0, 0, 1, 0));
  return platform(K, r, '#9BE8FF', K.side('#2B6FD6'), '#12306B', [
    C(0, 0, r, K.vert('#F2FCFF', '#BFEFFF', '#63B8F0'), stroke('#12306B', 2.8)),
    ticks(r * 0.9, '#12306B', 0.35),
    C(0, 0, r * 0.8, K.vert('#2536A0', '#101650'), stroke('#12306B', 2)),
    g({ transform: 'rotate(-34)' }, [
      P(`M${f(r * 0.34)} ${f(-r * 0.3)}Q${f(-r * 0.4)} ${f(-r * 0.5)} ${f(-r * 1.02)} ${f(-r * 0.16)}Q${f(-r * 0.5)} ${f(-r * 0.04)} ${f(-r * 0.94)} ${f(r * 0.3)}Q${f(-r * 0.36)} ${f(r * 0.36)} ${f(r * 0.34)} ${f(r * 0.3)}Z`, tail),
      P(`M${f(r * 0.12)} ${f(-r * 0.1)}L${f(-r * 0.62)} ${f(-r * 0.06)}M${f(r * 0.12)} ${f(r * 0.12)}L${f(-r * 0.52)} ${f(r * 0.12)}`, null, stroke('#FFFFFF', 1.8, { opacity: 0.7 })),
      C(r * 0.3, 0, r * 0.33, K.memo('scomhead', () => K.d.rad([[0, '#FFFFFF'], [0.55, '#FFF3B0'], [1, '#FFC93C']])), stroke('#B36B00', 2.2)),
      E(r * 0.21, -r * 0.11, r * 0.12, r * 0.07, '#FFFFFF', { opacity: 0.9 }),
    ]),
    P(sparkD(-r * 0.28, r * 0.46, r * 0.14) + sparkD(r * 0.44, -r * 0.48, r * 0.11), '#FFFFFF'),
    rimArc(r, 0.5),
  ]);
}
/** Lumi: eliges el planeta. La mascota espera subida a su plataforma. */
function lumiCell(K, r) {
  return platform(K, r, '#7CF5C4', K.side('#1FA98C'), '#0B5E50', [
    C(0, 0, r, K.vert('#E4FFF4', '#9DF3D2', '#2FC9A0'), stroke('#0B5E50', 2.8)),
    ticks(r * 0.9, '#0B5E50', 0.35),
    C(0, 0, r * 0.8, '#0F3F52', { ...stroke('#0B5E50', 2), 'fill-opacity': 0.85 }),
    g({ transform: `translate(${f(-r * 0.98)} ${f(-r * 1.42)})` }, [useLumi(r * 1.96)]),
    rimArc(r, 0.45),
  ]);
}

// ═════════════════════════ Fondo: espacio profundo (lienzo fijo) ═════════════════════════
function sky(K, L) {
  const { W, H } = L, d = K.d, rnd = rng('cielo-sistema-solar'), out = [], M = Math.max(W, H);
  out.push(R(0, 0, W, H, 34, d.lin([[0, palette.sky[0]], [0.52, palette.sky[1]], [1, palette.sky[2]]], 0.2, 0, 0.8, 1)));
  const clip = d.clip(R(0, 0, W, H, 34));
  // nebulosas en las esquinas, lejos del sistema: racimos de luz suave (degradados radiales, sin filtros)
  const neb = [[0.02, 0.06, 0.3, '#3B6BFF', 0.3], [0.2, -0.02, 0.2, '#7B4DFF', 0.26], [0.99, 0.1, 0.28, '#B14DFF', 0.28], [0.8, -0.03, 0.18, '#E0489B', 0.2],
    [0.0, 0.96, 0.3, '#E0489B', 0.22], [0.22, 1.03, 0.2, '#7B4DFF', 0.2], [1.0, 0.92, 0.3, '#19B8E6', 0.22], [0.78, 1.04, 0.2, '#1FD6A8', 0.16]]
    .map(([x, y, r, col, op]) => C(x * W, y * H, r * M, K.glow(col, op)));
  // polvo de estrellas (tres trazos) y una vía láctea en diagonal, más densa
  const dust = (n, w, col, op, band) => { let dd = ''; for (let i = 0; i < n; i++) { const x = rnd.r(8, W - 8), y = band ? H * 0.5 - (x - W * 0.5) * 0.42 * H / W * 1.4 + rnd.r(-1, 1) * rnd.r(0, 1) * H * 0.22 : rnd.r(8, H - 8); dd += `M${f(x)} ${f(clampN(y, 8, H - 8))}h0`; } return P(dd, null, { stroke: col, 'stroke-width': w, 'stroke-linecap': 'round', opacity: op }); };
  out.push(g({ 'clip-path': clip }, [
    neb,
    dust(Math.round(W * H / 7000), 1.5, '#C9D4FF', 0.7), dust(Math.round(W * H / 9000), 1.4, '#E8DCFF', 0.6, true), dust(Math.round(W * H / 20000), 2.4, '#FFFFFF', 0.8), dust(Math.round(W * H / 70000), 3.6, '#FFF3C4', 0.9),
  ]));
  // el marco: la ventana de la nave, fina
  out.push(
    R(4, 4, W - 8, H - 8, 31, null, { stroke: '#1B2166', 'stroke-width': 8, opacity: 0.95 }),
    R(1.5, 1.5, W - 3, H - 3, 33, null, { stroke: '#8C97F5', 'stroke-width': 2, opacity: 0.7 }),
    R(8.5, 8.5, W - 17, H - 17, 27, null, { stroke: '#B9C2FF', 'stroke-width': 1.4, opacity: 0.32 }),
  );
  return out;
}
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));

/** El disco del sistema: la luz de la Gran Estrella sobre el plano, el cinturón de asteroides entre las órbitas y las estelas de los remolinos. */
function plane(K, L, trails = true) {
  const o = L.orbit, d = K.d, k = L.k, rnd = rng('plano-sistema-solar'), out = [], [ax, ay] = axes(L, -0.42);
  out.push(E(o.x, o.y, ax, ay, d.rad([[0, '#FFC21A', 0.36], [0.17, '#FF9F1C', 0.2], [0.4, '#8F78FF', 0.2], [0.74, '#5B4DE6', 0.12], [1, '#5B4DE6', 0]], 0.5, f(0.5 - (o.y - L.cy) / (2 * ay)), 0.5)));
  // los rayos largos de la Gran Estrella sobre el plano (quietos)
  let rays = '';
  for (let i = 0; i < 12; i++) { const a = (i * 30 + 8) * RAD, w = (i % 2 ? 2.2 : 3.6) * RAD, len = (i % 2 ? 0.72 : 0.96) * L.orbit.inn[i % 6 < 2 || i % 6 > 4 ? 0 : 0], p = (an, r) => `${f(L.cx + Math.cos(an) * r)} ${f(L.cy + Math.sin(an) * r * (L.vertical ? 1.2 : 0.66))}`; rays += `M${p(a - w, 60)}L${p(a, len)}L${p(a + w, 60)}Z`; }
  out.push(P(rays, d.rad([[0, '#FFE680', 0.85], [0.45, '#FFC23F', 0.4], [1, '#FF9F1C', 0]], 0.5, 0.5, 0.5), { class: 'tb-solar-soft' }));
  // órbitas lejanas, solo dibujadas: dan escala
  for (const [e, op] of [[-0.34, 0.16], [-0.62, 0.09]]) { const [a, b] = axes(L, e); out.push(E(o.x, o.y, a, b, null, { stroke: '#B9C2FF', 'stroke-width': 1.6, 'stroke-dasharray': '2 13', 'stroke-linecap': 'round', opacity: op })); }
  // cinturón de asteroides: polvo y piedras entre las dos órbitas
  let small = '', big = '';
  for (let i = 0; i < 150; i++) { const [x, y] = onPlane(L, 0.5 + rnd.r(-1, 1) * rnd.r(0.02, 0.17), rnd.r(0, TAU)); if (i % 5) small += `M${f(x)} ${f(y)}h0`; else big += `M${f(x)} ${f(y)}h0`; }
  out.push(P(small, null, { stroke: '#C9D2FF', 'stroke-width': 2.2 * k, 'stroke-linecap': 'round', opacity: 0.5 }), P(big, null, { stroke: '#FFE2B0', 'stroke-width': 4.2 * k, 'stroke-linecap': 'round', opacity: 0.55 }));
  // la estela de cada pareja de remolinos que salta de órbita, en espiral por el suelo
  if (trails) for (const [c, m] of crossings(L)) out.push(trailNodes(k, WORM_COLORS[c.pair][0]).map((p) => { p.setAttribute('d', tunnelD(L, c, m)); return p; }));
  return out;
}
/** Las parejas de remolinos que saltan de una órbita a la otra: [la de la grande, la de la pequeña]. */
const crossings = (L) => L.cells.filter((c) => c.kind === 'worm' && c.orbit === 0 && L.cells[c.mate].orbit === 1).map((c) => [c, L.cells[c.mate]]);
/** La estela de una pareja, sin su camino. */
const trailNodes = (k, col) => [P(null, null, stroke(col, 20 * k, { opacity: 0.1 })), P(null, null, stroke(col, 4.6 * k, { opacity: 0.6, 'stroke-dasharray': `0.1 ${f(15 * k)}` }))];
/**
 * Con la sorpresa encendida, la órbita pequeña gira (../sorpresas/orbita.js): sus casillas y las estelas que llevan a ella
 * salen del lienzo fijo y van sueltas en el vivo. Cada plataforma se dibuja centrada en (0,0), al tamaño de su sitio de salida.
 * @returns {{ under:object, cells:object, over:object, plats:Array<{home:number, nodes:object[]}>, docks:object[], trails:{ node:object, draw(spec):void } }}
 *   under · cells · over: los grupos que van en el lienzo vivo · plats: las que giran (`nodes`: la plataforma y, si es un remolino, lo que da vueltas) · docks: los muelles, quietos
 */
function looseRing(K, L) {
  const o = L.orbit, k = L.k, mine = L.cells.filter((c) => c.orbit === 1), docks = [], plats = [], over = g({ class: 'tb-solar-ring__over' });
  for (const c of mine) {
    const node = g({ class: `tb-cell tb-cell--${c.kind}`, 'data-cell': c.id }, cellArt(K, c, DRAW));
    if (c.kind === 'station') { node.setAttribute('transform', tr(c.x, c.y)); docks.push(node); continue; }
    const nodes = [node];
    if (c.kind === 'worm') { const w = wormCell(K, c.pair, c.r), top = g(null, [w.live, w.badge]); over.append(top); nodes.push(top); }
    for (const n of nodes) n.style.transform = `translate(${f(c.x)}px, ${f(c.y)}px)`;
    plats.push({ home: c.id, nodes });
  }
  // las estelas van por el suelo: solo se ven en el hueco entre las dos órbitas, sin pisar puentes ni casillas (en el lienzo fijo ya las tapan los carriles)
  const w = 58 * k, inside = (x, y, i, e) => ((x - o.x) / (o[i][0] + e)) ** 2 + ((y - o.y) / (o[i][1] + e)) ** 2 < 1;
  const bridges = L.bridges.map((b) => bridgeOf(L, b)), solid = L.cells.filter((c) => c.orbit != null || c.bridge);
  const seen = (x, y) => inside(x, y, 'out', -w) && !inside(x, y, 'inn', w) && solid.every((c) => Math.hypot(c.x - x, c.y - y) > c.r + 10 * k)
    && bridges.every((B) => { const c = Math.cos(B.ang * RAD), s = Math.sin(B.ang * RAD), dx = x - B.A.x, dy = y - B.A.y, u = dx * c + dy * s; return u < -B.hw || u > B.len + B.hw || Math.abs(dy * c - dx * s) > B.hw * 1.12; });
  const pairs = crossings(L).map(([c]) => ({ id: c.id, lines: trailNodes(k, WORM_COLORS[c.pair][0]) })), trails = g({ class: 'tb-solar-trails' }, pairs.map((p) => p.lines));
  const draw = (spec) => {
    for (const p of pairs) {
      const c = spec.cells[p.id], pts = tunnelPts(spec, c, spec.cells[c.mate], 160);
      let on = false, band = '', dots = '', way = 0;
      pts.forEach(([x, y], i) => {
        if (i) way += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
        if (!seen(x, y)) { on = false; return; }
        band += `${on ? 'L' : 'M'}${f(x)} ${f(y)}`; on = true;
        if (way >= 15 * k) { dots += `M${f(x)} ${f(y)}h0`; way = 0; }
      });
      p.lines[0].setAttribute('d', band); p.lines[1].setAttribute('d', dots); p.lines[1].removeAttribute('stroke-dasharray');
    }
  };
  draw(L);
  const cells = g({ class: 'tb-solar-ring' }, [...plats.flatMap((p) => p.nodes[0]), ...docks]);
  return { under: trails, cells, over, plats, docks, trails: { node: trails, draw } };
}

/** El camino que sube por la rampa dorada, de la puerta a la Gran Estrella (una curva suave). */
const rampD = (L, from) => { const star = L.cells[L.star]; return smooth([from, ...L.cells.filter((c) => c.arm != null).map((c) => [c.x, c.y]), [star.x, star.y]]); };
/** Los ejes de un puente: de dónde a dónde va, su largo, su giro y lo que ocupan las casillas de sus orillas. */
function bridgeOf(L, b) {
  const A = L.cells[b.from], B = L.cells[b.to], M = L.cells[b.id], len = Math.hypot(B.x - A.x, B.y - A.y);
  return { A, B, M, len, ang: Math.atan2(B.y - A.y, B.x - A.x) / RAD, hw: 66 * L.k };
}
/**
 * Un puente de luz, para que se lea de lejos: una pasarela clara y ancha que cruza por ENCIMA de las dos órbitas, de
 * orilla a orilla, con barandillas blancas, cuatro faroles y flechas que dicen hacia dónde va. Ejes locales: x a lo
 * largo del puente (de la entrada a la salida).
 */
function bridgeNodes(K, L, { len, hw }) {
  const k = L.k, x0 = -hw * 0.42, x1 = len + hw * 0.42, mid = len / 2, waist = hw * 0.86, rail = (sg) => `M${f(x0)} ${f(sg * hw)}Q${f(mid)} ${f(sg * (2 * waist - hw))} ${f(x1)} ${f(sg * hw)}`;
  const deck = `${rail(-1)}Q${f(x1 + hw * 0.3)} 0 ${f(x1)} ${f(hw)}Q${f(mid)} ${f(2 * waist - hw)} ${f(x0)} ${f(hw)}Q${f(x0 - hw * 0.3)} 0 ${f(x0)} ${f(-hw)}Z`;
  let planks = '';
  for (let x = x0 + 9 * k; x < x1; x += 15 * k) planks += `M${f(x)} ${f(-waist + 4 * k)}V${f(waist - 4 * k)}`;
  const post = (x, y) => [C(x, y, 17 * k, K.glow('#D6FAFF', 0.8), { class: 'tb-solar-soft' }), C(x, y, 9.5 * k, '#FFFFFF', stroke('#0E3F7A', 3.4 * k))];
  return [
    P(deck, null, stroke('#8DEBFA', 40 * k, { opacity: 0.22, class: 'tb-solar-soft' })),
    P(deck, null, stroke('#070C34', 18 * k, { opacity: 0.6, class: 'tb-solar-soft' })),
    P(deck, K.memo('sbridge', () => K.d.lin([[0, '#2AA5DA'], [0.5, '#8CEBFA'], [1, '#2AA5DA']], 0, 0, 0, 1)), { class: 'tb-solar-bridge__fill' }),
    P(planks, null, stroke('#0E5E96', 3 * k, { opacity: 0.4, class: 'tb-solar-soft' })),
    P(rail(-1) + rail(1), null, stroke('#0E3F7A', 13 * k)), P(rail(-1) + rail(1), null, stroke('#FFFFFF', 7 * k, { class: 'tb-solar-bridge__edge' })),
    [[x0, -hw], [x0, hw], [x1, -hw], [x1, hw]].map(([x, y]) => post(x, y)),
  ];
}
/** Las flechas de un puente, una a cada lado de su casilla (van en el lienzo vivo: se encienden por turno). */
function bridgeArrows(L, b) {
  const k = L.k, len = b.len, arrow = (x, cls) => { const dd = `M${f(x - 9 * k)} ${f(-19 * k)}L${f(x + 8 * k)} 0L${f(x - 9 * k)} ${f(19 * k)}`; return g({ class: `tb-solar-arrow ${cls}` }, [P(dd, null, stroke('#0B3566', 14 * k)), P(dd, null, stroke('#FFFFFF', 7.5 * k))]); };
  const mid = Math.hypot(b.M.x - b.A.x, b.M.y - b.A.y);
  return g({ transform: `translate(${f(b.A.x)} ${f(b.A.y)}) rotate(${f(b.ang)})` }, [arrow((b.A.r + mid - b.M.r) / 2, ''), arrow((mid + b.M.r + len - b.B.r) / 2, 'tb-solar-arrow--b')]);
}

/** Los carriles: la banda de cada órbita, los puentes de luz y la rampa dorada. */
function lanes(K, L) {
  const o = L.orbit, d = K.d, k = L.k, out = [];
  [[o.out, 55], [o.inn, 53]].forEach(([[a, b], hw], n) => {
    const w = hw * k, s = 3.5 * k;
    out.push(g({ class: 'tb-solar-lane' }, [
      E(o.x, o.y + s * 2.4, a, b + w * 0.1, null, { stroke: '#03051C', 'stroke-width': f(w * 2 + 20 * k), opacity: 0.4, class: 'tb-solar-soft' }),
      P(ellD(o.x, o.y + s, a + w, b + w * 0.9 + s) + ellD(o.x, o.y - s, a - w, b - w * 0.9 - s), K.memo(`lane${n}`, () => d.lin(n ? [[0, '#6A46C8'], [1, '#8A5BEA']] : [[0, '#2F3FB4'], [1, '#4A5CE6']])), { 'fill-rule': 'evenodd', class: 'tb-solar-lane__fill' }),
      E(o.x, o.y + s, a + w, b + w * 0.9 + s, null, { stroke: n ? '#E3CCFF' : '#C3D0FF', 'stroke-width': 4.6 * k, class: 'tb-solar-lane__edge' }),
      E(o.x, o.y - s, a - w, b - w * 0.9 - s, null, { stroke: n ? '#E3CCFF' : '#C3D0FF', 'stroke-width': 4 * k, class: 'tb-solar-lane__edge' }),
      E(o.x, o.y, a, b, null, { stroke: '#FFFFFF', 'stroke-width': 4, 'stroke-dasharray': '0.1 17', 'stroke-linecap': 'round', opacity: 0.55 }),
    ]));
  });
  // rampa dorada: de la puerta a la Gran Estrella, con sus galones
  const gate = L.cells[L.gates[0]], arm = L.cells.filter((c) => c.arm != null), star = L.cells[L.star], dd = rampD(L, [gate.x, gate.y]), w = L.r.arm * 2 + 10 * k;
  out.push(g({ class: 'tb-solar-ramp' }, [
    P(dd, null, stroke('#FFB347', w + 34 * k, { opacity: 0.2, class: 'tb-solar-soft' })),
    P(dd, null, stroke('#5A3200', w + 16 * k, { class: 'tb-solar-soft' })),
    P(dd, null, stroke('#FFD23F', w + 9 * k, { class: 'tb-solar-ramp__edge' })),
    P(dd, null, stroke('#4B2A80', w, { class: 'tb-solar-ramp__fill' })),
    P(dd, null, stroke('#FFE39C', 3.4, { 'stroke-dasharray': '0.1 14', opacity: 0.8 })),
  ]));
  let chev = '';
  const way = [...arm, star];
  for (let i = 0; i < way.length - 1; i++) {
    const p = way[i], q = way[i + 1], dq = Math.hypot(q.x - p.x, q.y - p.y), u = (p.r + (dq - p.r - (q.star ? 92 * L.sun : q.r)) / 2) / dq, mx = p.x + (q.x - p.x) * u, my = p.y + (q.y - p.y) * u, an = Math.atan2(q.y - p.y, q.x - p.x), c = Math.cos(an), s = Math.sin(an);
    const pt = (a, b) => `${f(mx + (a * c - b * s) * k)} ${f(my + (a * s + b * c) * k)}`;
    chev += `M${pt(-7, -15)}L${pt(5, 0)}L${pt(-7, 15)}`;
  }
  out.push(P(chev, null, stroke('#3B1E66', 10 * k)), P(chev, null, stroke('#FFE066', 5.4 * k)));
  // los puentes, por encima de los carriles
  for (const b of L.bridges) { const B = bridgeOf(L, b); out.push(g({ class: 'tb-solar-bridge', transform: `translate(${f(B.A.x)} ${f(B.A.y)}) rotate(${f(B.ang)})` }, bridgeNodes(K, L, B))); }
  return out;
}

// ═════════════════════════ Estaciones: el planeta flotando junto a su muelle ═════════════════════════
/**
 * Escenario de una estación (KF pinta en el lienzo fijo, K en el vivo y KT en el de juego).
 * { fixed: su luz en el plano y el haz hasta el muelle · live: el planeta, quieto, con su órbita y su luna · label: la cinta con su nombre }
 */
function stationScene(KF, K, st, L, KT, n) {
  const pack = st.pack, [c0, c1, c2] = pack.colors, k = L.k, { x: px, y: py, size } = st.planet, R0 = bodyR(pack, size);
  const dx = st.x - px, dy = st.y - py, m = Math.hypot(dx, dy) || 1, nx = -dy / m, ny = dx / m, w0 = R0 * 0.5, w1 = st.r * 1.1;
  const beam = P(`M${f(px + nx * w0)} ${f(py + ny * w0)}L${f(st.x + nx * w1)} ${f(st.y + ny * w1)}A${f(w1)} ${f(w1)} 0 0 0 ${f(st.x - nx * w1)} ${f(st.y - ny * w1)}L${f(px - nx * w0)} ${f(py - ny * w0)}Z`,
    KF.d.lin([[0, tint(c0, 0.4), 0], [0.55, tint(c0, 0.4), 0.5], [1, tint(c0, 0.6), 0.78]], f(px), f(py), f(st.x), f(st.y), true));
  // su propia órbita con una luna que le da vueltas: media órbita por detrás del planeta y media por delante (los de
  // anillo ya llevan el suyo). La luna recorre un círculo de radio 100 que aquí se aplasta hasta ser la elipse; en la
  // media vuelta de detrás se apaga (tablero-solar.css). Es lo único que se mueve de un planeta que no está en juego.
  const rx = R0 * 1.42, ry = R0 * 0.34, ring = pack.style !== 'rings' && Math.abs(dy) > Math.abs(dx) * 0.8 && px - rx > 14 * k && px + rx < L.W - 14 * k, col = tint(c2, 0.35), mr = 10.5 * k * (0.9 + 0.2 * nearOf(L, py));
  const back = ring ? E(0, R0 * 0.08, rx, ry, null, { stroke: col, 'stroke-width': 2.2 * k, opacity: 0.5 }) : null;
  const front = ring ? g({ transform: `translate(${f(px)} ${f(py + R0 * 0.08)})` }, [
    P(`M${f(-rx)} 0A${f(rx)} ${f(ry)} 0 0 0 ${f(rx)} 0`, null, stroke(col, 2.2 * k, { opacity: 0.75 })),
    g({ transform: `scale(${(rx / 100).toFixed(4)} ${(ry / 100).toFixed(4)})` }, [g({ class: `tb-solar-moon tb-solar-moon--${'abcd'[n % 4]}` }, [g({ transform: `scale(${(100 / rx).toFixed(4)} ${(100 / ry).toFixed(4)})` }, [
      C(0, 0, mr, K.ball(tint(c2, 0.2)), stroke(ink(c2, 0.45), 2)),
      P(circleD(-mr * 0.3, mr * 0.2, mr * 0.22) + circleD(mr * 0.32, -mr * 0.24, mr * 0.16), shade(c2, 0.2), { opacity: 0.7 }),
    ])])]),
  ]) : null;
  return {
    y: py,
    fixed: [
      E(px, py + R0 * 0.9, R0 * 1.5, R0 * 0.62, KF.glow(c0, 0.42)),
      C(px, py, R0 * 1.7, KF.glow(c0, 0.34)),
      beam,
    ],
    live: [stationPlanet(st, back), front],
    label: ribbon(KT, st.label.x, st.label.y, shortName(pack), lum(c1) > 0.62 ? shade(c1, 0.35) : c1, st.label.fs, { mark: sealMark(KT, pack, st.label.fs * 0.46) }),
  };
}

// ═════════════════════════ Adornos: lo que se ve por el sistema ═════════════════════════
function satellite(K) {
  const I = '#16224F', panel = (sg) => g({ transform: `translate(${sg * 31} 0)` }, [R(-17, -11, 34, 22, 3, K.vert('#5FA8FF', '#2748B0'), stroke(I, 2.2)), P('M-6 -11V11M5 -11V11M-17 0H17', null, stroke('#BFE0FF', 1.4, { opacity: 0.8 }))]);
  return [
    P('M-14 0H14', null, stroke(I, 5)), panel(-1), panel(1),
    R(-12, -15, 24, 30, 6, K.vert('#F4F6FF', '#B9C2F2'), stroke(I, 2.4)),
    C(0, -3, 6.5, '#35C8F5', stroke(I, 2)), C(-2, -5, 2, '#FFFFFF', { opacity: 0.9 }),
    P('M0 15V23', null, stroke(I, 3)), P('M-10 23A10 8 0 0 0 10 23Z', K.vert('#F4F6FF', '#B9C2F2'), stroke(I, 2.2)),
    P('M0 -15V-25', null, stroke(I, 2.4)), C(0, -27, 3.4, '#FF5B77', stroke(I, 1.6)),
  ];
}
function spaceStation(K) {
  const I = '#16224F';
  return [
    C(0, 0, 60, K.glow('#8FB0FF', 0.26)),
    E(0, 4, 50, 17, null, stroke(I, 12)), E(0, 4, 50, 17, null, stroke('#DDE3FF', 7)), E(0, 4, 50, 17, null, { stroke: '#7B8CFF', 'stroke-width': 7, 'stroke-dasharray': '4 15', opacity: 0.9 }),
    P('M-50 4H50M0 -13V21', null, stroke(I, 6)), P('M-50 4H50M0 -13V21', null, stroke('#B9C2F2', 3)),
    C(0, 0, 19, K.vert('#F4F6FF', '#AEB8EE'), stroke(I, 2.6)),
    C(0, -2, 9.5, K.vert('#7CE0FF', '#2B6FD6'), stroke(I, 2.2)), E(-3, -5, 3.2, 2, '#FFFFFF', { opacity: 0.9 }),
    P('M0 -19V-36', null, stroke(I, 2.6)), C(0, -38, 4, '#FFD23F', stroke(I, 1.8)),
    P(sparkD(44, -30, 6) + sparkD(-52, -22, 4.5), '#FFFFFF'),
  ];
}
function rocks(K) {
  const rnd = rng('rocas-sistema-solar'), out = [C(0, 0, 84, K.glow('#B49BD8', 0.22))];
  for (const [x, y, r] of [[-46, -20, 22], [-2, -36, 14], [36, -18, 25], [58, 22, 13], [-60, 26, 12], [-18, 22, 30], [30, 34, 17], [2, 56, 10]]) {
    const col = rnd.pick(['#9A8FD0', '#8D99C4', '#B49BD8']);
    out.push(P(rockD(rnd, x, y, r, 8, 0.2), K.vert(tint(col, 0.25), shade(col, 0.35)), stroke('#2A2160', 2.6)), P(circleD(x + r * 0.2, y + r * 0.2, r * 0.2) + circleD(x - r * 0.3, y + r * 0.3, r * 0.12), '#2A2160', { opacity: 0.3 }));
  }
  out.push(P(sparkD(-66, -44, 7) + sparkD(70, -30, 5), '#FFFFFF'));
  return out;
}
function farComet(K) {
  return [
    P('M0 -9C-40 -14 -86 -6 -120 14C-84 8 -44 8 0 9Z', K.memo('sfarcomet', () => K.d.lin([[0, '#9BE8FF', 0], [1, '#DFF8FF', 0.9]], 0, 0, 1, 0))),
    C(0, 0, 11, K.memo('sfarhead', () => K.d.rad([[0, '#FFFFFF'], [0.6, '#C8F3FF'], [1, '#5CC8F5']])), stroke('#1C7FC2', 2)),
    P(sparkD(-40, -16, 5) + sparkD(-76, 18, 4), '#FFFFFF'),
  ];
}
/** Planeta lejano con anillo y galaxia espiral: van en el lienzo fijo, de fondo. */
const farPlanet = (K) => [E(0, 0, 46, 11, null, { stroke: '#7BE7F7', 'stroke-width': 4, opacity: 0.45, transform: 'rotate(-18)' }), C(0, 0, 21, K.memo('sfarpl', () => K.d.rad([[0, '#9BE7FF'], [1, '#2B4FB8']], 0.35, 0.3, 0.8))), P('M-44 13.6A46 11 -18 0 0 44 -13.6', null, stroke('#BDF0FF', 4, { opacity: 0.8 }))];
const farGalaxy = (K) => [E(0, 0, 70, 24, K.glow('#B58CFF', 0.6)), E(0, 0, 34, 11, K.glow('#FFFFFF', 0.75)), E(0, 0, 56, 18, null, { stroke: '#DCC8FF', 'stroke-width': 2, 'stroke-dasharray': '22 18', opacity: 0.5 })];

// box: la caja del dibujo en sus propias unidades [x0, y0, x1, y1]
const LANDMARKS = [
  { make: (K) => spaceStation(K), name: 'La Estación Espacial', s: 1.7, bob: 'tb-bob tb-bob--slow', box: [-64, -46, 64, 30] },
  { make: (K) => rocks(K), name: 'Las Rocas Bailonas', s: 1.3, bob: 'tb-bob tb-bob--slow tb-bob--b', box: [-74, -52, 74, 68] },
  { make: (K) => satellite(K), name: 'El Satélite Cotilla', s: 1.8, bob: 'tb-bob', box: [-50, -32, 50, 32] },
];
/**
 * Sitio de un paraje junto a un ancla sin estación: en el hueco de su planeta y, si hace falta, más lejos o más pequeño,
 * hasta que ni su dibujo ni su rótulo tocan ninguna casilla, ningún planeta ni el borde. → { x, y, s, label: {x, y} }
 */
function landmarkSpot(L, lm, sp, taken) {
  const k = L.k, c = sp.cell, dx = sp.x - c.x, dy = sp.y - c.y, m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m, fs = 19 * k, lw = textW(lm.name, fs) * 1.04 + 16;
  let best = null;
  // de pie, los huecos están en las esquinas: también se prueba más arriba o más abajo, y se esquivan los puentes
  const corner = L.vertical ? [0, 40, 80, 120, 160, 200] : [0], away = Math.sign(sp.y - L.H / 2) || 1, rails = L.vertical ? L.bridges.map((b) => bridgeOf(L, b)).flatMap((B) => Array.from({ length: 9 }, (_, i) => { const u = B.len * i / 8; return [B.A.x + u * Math.cos(B.ang * RAD), B.A.y + u * Math.sin(B.ang * RAD), B.hw + 8 * k]; })) : [], sizes = [1, 0.88, 0.76, 0.66]; if (L.vertical) sizes.push(0.56);
  for (const s of sizes.map((q) => lm.s * q)) for (const more of [0, 18, 36, 58, -14]) for (const lift of corner) {
    const x = c.x + ux * (m + more * k), y = c.y + uy * (m + more * k) + away * lift * k, [bx0, by0, bx1, by1] = lm.box.map((v) => v * s * k), art = { x0: x + bx0, y0: y + by0, x1: x + bx1, y1: y + by1 };
    for (const below of [true, false]) {
      const ly = below ? art.y1 + fs * 0.95 : art.y0 - fs * 0.5, lb = boxAt((art.x0 + art.x1) / 2, ly - fs * 0.32, lw, fs * 1.25);
      let cost = (lm.s - s) * 90 + Math.abs(more) * 0.12 + (below ? 0 : 3) + (outside(art, L, 14) + outside(lb, L, 14)) * 40;
      for (const q of rails) cost += (circleHit(art, ...q) + circleHit(lb, ...q)) * 6;
      if (lift) cost += lift * 0.05;
      for (const o of L.cells) cost += (circleHit(art, o.x, o.y, (o.star ? 112 * L.sun : o.r) + 8 * k) + circleHit(lb, o.x, o.y, (o.star ? 112 * L.sun : o.r) + 6 * k)) * 12;
      cost += (circleHit(art, L.tray.x, L.tray.y, L.tray.r + 8 * k) + circleHit(lb, L.tray.x, L.tray.y, L.tray.r + 8 * k)) * 12;
      for (const st of L.stations) cost += (circleHit(art, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size) + 8) + circleHit(lb, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size))) * 10 + (boxHit(art, st.label.box) + boxHit(lb, st.label.box)) * 0.3;
      for (const t of taken) cost += boxHit(art, t) * 0.2 + boxHit(lb, t) * 0.4;
      if (!best || cost < best.cost - 1e-6) best = { x, y, s, cost, art, lb, label: { x: (art.x0 + art.x1) / 2, y: ly } };
    }
  }
  taken.push(best.art, best.lb);
  return best;
}
/** Decoración: { fixed: va al lienzo fijo · live: se mueve en el lienzo vivo }. Con 3 y 4 planetas, los parajes ocupan el sitio de los planetas que faltan. */
function decor(K, KL, L) {
  const { W, H, k } = L, fixed = [], live = [], taken = [];
  /** ¿Cabe algo de radio r en (x, y) sin tocar casillas, planetas, cintas, la bandeja ni los parajes? (lo que estorba no se pinta) */
  const clear = (x, y, r) => L.cells.every((c) => Math.hypot(c.x - x, c.y - y) > (c.star ? 150 * L.sun : c.r * 1.3) + r) && Math.hypot(L.tray.x - x, L.tray.y - y) > L.tray.r + r + 8
    && L.stations.every((st) => Math.hypot(st.planet.x - x, st.planet.y - y) > st.planet.size * 0.36 + r && !boxHit(boxAt(x, y, r * 2, r * 2), st.label.box)) && taken.every((t) => !boxHit(boxAt(x, y, r * 2, r * 2), t))
    && !boxHit(boxAt(x, y, r * 2, r * 2), boxAt(L.door.sign.x, L.door.sign.y, L.door.sign.w, L.door.sign.h)) && x > r + 12 && y > r + 12 && x < W - r - 12 && y < H - r - 12;
  const used = new Set();
  (L.spares ?? []).forEach((sp, i) => {
    const lm = LANDMARKS[i % LANDMARKS.length], spot = landmarkSpot(L, lm, sp, taken); used.add(lm);
    live.push(g({ transform: tr(spot.x, spot.y, spot.s * k), class: 'tb-landmark' }, [g({ class: lm.bob }, lm.make(KL))]));
    live.push(outlined(spot.label.x, spot.label.y, lm.name, 19 * k, '#E4E8FF', '#10134A', 5, { 'font-family': FONT_BODY, 'font-style': 'italic', 'font-weight': 800, class: 'tb-landmark' }));
  });
  // lo pequeño, donde quepa: al fondo (arriba) queda lo lejano; delante, lo cercano
  const tryAt = (list, to, r, make) => { for (const [fx, fy] of list) { const x = fx * W, y = fy * H; if (clear(x, y, r * k)) { to.push(make(x, y)); taken.push(boxAt(x, y, r * 2 * k, r * 2 * k)); return true; } } return false; };
  tryAt(L.vertical ? [[0.3, 0.045], [0.72, 0.045]] : [[0.4, 0.05], [0.6, 0.05], [0.5, 0.045]], fixed, 50, (x, y) => g({ transform: `${tr(x, y, 0.9 * k)} rotate(-16)`, opacity: 0.85 }, farGalaxy(K)));
  tryAt(L.vertical ? [[0.72, 0.05], [0.3, 0.05], [0.5, 0.955]] : [[0.62, 0.052], [0.4, 0.052], [0.035, 0.5]], fixed, 34, (x, y) => g({ transform: tr(x, y, 0.8 * k), opacity: 0.9 }, farPlanet(K)));
  if (!used.has(LANDMARKS[2])) tryAt(L.vertical ? [[0.5, 0.05], [0.5, 0.5]] : [[0.5, 0.048], [0.965, 0.5], [0.035, 0.5]], live, 34, (x, y) => g({ transform: tr(x, y, 0.72 * k) }, [g({ class: 'tb-bob' }, satellite(KL))]));
  tryAt(L.vertical ? [[0.08, 0.5], [0.92, 0.5], [0.9, 0.04]] : [[0.035, 0.44], [0.965, 0.44], [0.3, 0.94], [0.7, 0.94]], live, 30, (x, y) => g({ transform: `${tr(x, y, 0.62 * k)} rotate(${x < W / 2 ? -150 : -30})` }, [g({ class: 'tb-bob tb-bob--b' }, farComet(KL))]));
  if (!used.has(LANDMARKS[0])) tryAt(L.vertical ? [[0.8, 0.955], [0.2, 0.955]] : [[0.71, 0.94], [0.29, 0.94]], live, 46, (x, y) => g({ transform: tr(x, y, 0.74 * k) }, [g({ class: 'tb-bob tb-bob--slow' }, spaceStation(KL))]));
  // destellos (cuatro parpadean) y una estrella fugaz
  const rnd = rng('destellos-sistema-solar');
  for (let i = 0, n = 0; i < 40 && n < 8; i++) { const x = rnd.r(50, W - 50), y = rnd.r(40, H - 40), r = rnd.r(6, 10); if (!clear(x, y, r + 6)) continue; (n < 4 ? live : fixed).push(spark(x, y, r, n % 3 === 0 ? '#FFE9A8' : '#FFFFFF', n < 4 ? { class: `tga-twinkle tga-d${n % 5 + 1}` } : { opacity: 0.8 })); n++; }
  const shoot = KL.memo('sshoot', () => KL.d.lin([[0, '#FFFFFF', 1], [1, '#FFFFFF', 0]], 1, 0, 0, 0));
  live.push(g({ class: 'tb-shoot' }, [P('M0 0L-70 26', null, stroke(shoot, 3)), spark(0, 0, 6, '#FFFFFF')]));
  // un cohete pequeño cruza el sistema de vez en cuando
  live.push(g({ class: 'tb-fly' }, [g({ transform: `translate(${f(W * 0.3)} ${f(H * 0.86)}) rotate(62)` }, [nest(rocketEl({ size: null, animated: false }), -24, -29, 48, 57.6)])]));
  return { fixed, live };
}

// ═════════════════════════ El mapa entero: qué va en cada lienzo ═════════════════════════
/** Los dibujos de casilla de este mapa (los monta cellsNode()). */
const DRAW = { planet: planetCell, station: padCell, worm: wormCell, comet: cometCell, lumi: lumiCell };
/**
 * Pinta el mapa de una partida. El tablero (../nucleo.js) pone encima lo común: pistas, dado, fichas, etiquetas y efectos.
 * @param {object} L  spec()
 * @param {{fixed:object, live:object, top:object}} K  la caja de pinturas (kit) de cada lienzo
 * @param {{surprise?:boolean}} [o]  con la sorpresa encendida, la órbita pequeña va suelta en el lienzo vivo (`loose`: looseRing())
 * @returns {{fixed:Array, live:Array, names:Array, loose:object|null}}
 *   fixed: lienzo FIJO (espacio, plano, carriles, bandeja y plataformas): se pinta una vez y no se anima nunca
 *   live:  lienzo VIVO (puerta, planetas de las estaciones, banderín, Gran Estrella, adornos, remolinos): lo poco que se mueve
 *   names: rótulos de las estaciones; van en el lienzo de JUEGO, por encima de las fichas
 */
export function paint(L, { fixed: KF, live: KL, top: KT }, { surprise = false } = {}) {
  const k = L.k, tray = L.tray, byDepth = (p, q) => p.y - q.y;
  const scenes = L.stations.map((st, n) => stationScene(KF, KL, st, L, KT, n)), dec = decor(KF, KL, L), sun = greatStar(KL, { name: false });
  const ring = surprise ? looseRing(KL, L) : null, apart = ring && ((c) => c.orbit === 1);
  const fixed = [
    g({ class: 'tb-l-sky' }, sky(KF, L)),
    g({ class: 'tb-l-galaxy' }, plane(KF, L, !ring)),
    g({ class: 'tb-l-decor' }, dec.fixed),
    g({ class: 'tb-l-halos' }, [scenes.map((s) => s.fixed), g({ transform: tr(L.cx, L.cy, L.sun) }, greatStar(KF, { name: false }).halo)]),
    lanes(KF, L),
    g({ transform: tr(tray.x, tray.y) }, trayNodes(KF, tray.r)),
    // de atrás adelante: la plataforma de delante tapa a la de detrás
    cellsNode(KF, L, DRAW, byDepth, apart),
  ];
  const door = L.door, gate = gateNode(KL, L, door, rampD(L, [door.x, door.y]), door.hw);
  const start = L.cells[L.start];
  // primero lo quieto y después lo que se mueve: así el navegador no tiene que partir el lienzo en decenas de capas
  const live = [
    ring?.under, ring?.cells,
    g({ class: 'tb-l-gates' }, [gate]),
    g({ class: 'tb-solar-arrows' }, L.bridges.map((b) => bridgeArrows(L, bridgeOf(L, b)))),
    g({ transform: tr(start.x, start.y) }, [startFlag(KL, start.r, L.vertical ? { side: 1, lift: 0.5 } : { side: 1, lift: 0.62 })]),
    [...scenes].sort(byDepth).map((s) => s.live),
    g({ transform: tr(L.cx, L.cy), class: 'tb-sun' }, [g({ transform: `scale(${L.sun})` }, [sun.rays, sun.body, starRibbon(KL, 21 * k, { y: 1.1 })])]),
    g({ class: 'tb-l-decor' }, dec.live),
    wormsNode(KL, L, DRAW, apart), ring?.over,
  ];
  return { fixed, live, names: scenes.map((s) => s.label), loose: ring };
}

/**
 * Una casilla suelta con el aspecto de este mapa, para leyendas y botones (la monta cellIconEl()). Cabe en una caja de
 * 112×116 centrada en (0,0). kind: 'planet' | 'station' | 'worm' | 'comet' | 'lumi' | 'star' | 'gate'.
 * @param {object} K  caja de pinturas del icono   @param {{pack?:object, pair?:string, n?:number}} o  n: emblemas que pide la puerta
 */
export function icon(K, kind, { pack, pair = 'a', n = 6 } = {}) {
  if (kind === 'star' || kind === 'gate') return sharedIcon(K, kind, { n });
  const up = (r, nodes, dy = -r * 0.2) => g({ transform: `translate(0 ${f(dy)})` }, nodes);
  if (kind === 'station') return up(42, padCell(K, pack, 42));
  if (kind === 'worm') { const w = wormCell(K, pair, 38); return up(38, [w.base, w.live, w.badge]); }
  if (kind === 'comet') return up(39, cometCell(K, 39));
  if (kind === 'lumi') return up(37, lumiCell(K, 37), 4);
  if (kind === 'bridge') {
    const dd = 'M-15 -15L5 0L-15 15M9 -15L29 0L9 15';
    return g({ transform: 'rotate(-24) scale(0.8)' }, [g({ transform: 'translate(-34 0)' }, bridgeNodes(K, { k: 0.9 }, { len: 68, hw: 38 })), P(dd, null, stroke('#0B3566', 14)), P(dd, null, stroke('#FFFFFF', 7.5))]);
  }
  return up(39, planetCell(K, pack, 39));
}

/**
 * Miniatura del mapa para la pantalla de elegir mapa: ligera, sin animaciones y reconocible a 160 px de ancho por su
 * silueta (dos órbitas inclinadas, una dentro de otra, con sus plataformas sueltas y la Gran Estrella en medio).
 * @param {{size?:number|null, title?:string}} o  size: ancho en px (null = lo dimensiona el CSS)
 */
export function thumb({ size = 160, title = name } = {}) {
  const L = layout({ planets: 6 }), o = L.orbit, d = defs(), s = root(`0 0 ${L.W} ${L.H}`, { size, title, cls: 'tb-thumb tb-thumb--solar' }), rnd = rng('miniatura-solar');
  let dust = '', small = '', big = '';
  for (let i = 0; i < 30; i++) dust += `M${f(rnd.r(40, L.W - 40))} ${f(rnd.r(40, L.H - 40))}h0`;
  for (const c of L.cells) { if (c.star || c.arm != null) continue; if (c.station) big += circleD(c.x, c.y, 60); else small += circleD(c.x, c.y, 37); }
  const cols = THUMB_TONES, gate = L.cells[L.gates[0]];
  const planets = L.cells.filter((c) => c.station).map((c, i) => { const out = c.orbit === 0, a = Math.atan2((c.y - o.y) / o.out[1] ** 2, (c.x - o.x) / o.out[0] ** 2), dd = out ? 150 : 118; return C(Math.min(L.W - 116, Math.max(116, c.x + Math.cos(a) * dd)), Math.min(L.H - 116, Math.max(116, c.y + Math.sin(a) * dd * (out ? 1 : 0))), out ? 88 : 60, cols[i % 3], stroke('#FFFFFF', 11)); });
  let bridges = '';
  for (const b of L.bridges) bridges += `M${f(L.cells[b.from].x)} ${f(L.cells[b.from].y)}L${f(L.cells[b.to].x)} ${f(L.cells[b.to].y)}`;
  s.appendChild(d.el);
  s.appendChild(g(null, [
    R(0, 0, L.W, L.H, 90, d.lin(palette.sky.map((c, i) => [i / 2, c]), 0.2, 0, 0.8, 1)),
    P(dust, null, { stroke: '#FFFFFF', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.8 }),
    E(o.x, o.y, o.out[0] + 130, o.out[1] + 100, d.rad([[0, '#FF9F1C', 0.5], [0.45, '#7B5CFF', 0.3], [1, '#5B4DE6', 0]], 0.5, 0.45, 0.5)),
    E(o.x, o.y, o.out[0], o.out[1], null, stroke(palette.edge, 104)), E(o.x, o.y, o.out[0], o.out[1], null, stroke(palette.path, 82)),
    E(o.x, o.y, o.inn[0], o.inn[1], null, stroke(palette.edge, 100)), E(o.x, o.y, o.inn[0], o.inn[1], null, stroke('#8A5BEA', 78)),
    P(bridges, null, stroke('#FFFFFF', 92, { 'stroke-linecap': 'butt' })), P(bridges, null, stroke('#35C8E8', 62, { 'stroke-linecap': 'butt' })),
    P(rampD(L, [gate.x, gate.y]), null, stroke(palette.accent, 76)), P(rampD(L, [gate.x, gate.y]), null, stroke('#4B2A80', 50)),
    planets,
    P(small, '#FFFFFF', { opacity: 0.92 }), P(big, palette.accent, stroke('#FFFFFF', 12)),
    C(L.cx, L.cy, 150, '#FF9A10', { opacity: 0.45 }),
    P(starD(L.cx, L.cy, 124, 70, 12), '#FFB020'),
    C(L.cx, L.cy, 86, '#FFE066', stroke('#E67E00', 10)),
    P(starD(L.cx, L.cy - 4, 56, 27, 5), '#FFFBE0'),
    R(14, 14, L.W - 28, L.H - 28, 78, null, { stroke: '#8C97F5', 'stroke-width': 28 }),
  ]));
  return s;
}
