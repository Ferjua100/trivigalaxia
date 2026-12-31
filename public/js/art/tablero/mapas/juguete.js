// TriviGalaxia · «El Gran Viaje» · MAPA «juguete» (Circuito de juguete) · ASPECTO.
//
// Un tablero de JUGUETE sobre una mesa de juegos: un circuito de raíles de madera en forma de ocho tendido sobre un
// tapete, casillas como botones de caramelo con su pegatina, estaciones montadas en engranajes que giran, peonzas que
// hacen de remolino, cometas sobre un muelle, Lumi en su caja sorpresa, una rampa dorada hasta la Gran Estrella y, donde
// descansa el dado, la maquinaria de cuerda que lo mueve todo.
//
// Un mapa es DATOS + ASPECTO (docs/TABLERO-MAPAS.md, «Interfaz de un mapa»):
//   ./juguete-datos.js             DATOS: id, name, blurb, layout(), spec(), reachable() (puros, sin DOM)
//   ./juguete.js                   ASPECTO (este): css, palette, paint(), icon(), thumb() y tunnelD()
//   /css/tablero-juguete.css       sus estilos, todos bajo .tb-mapa-juguete o con clases tb-juguete-*
// Lo demás (fichas, dado, emblemas, pistas, cámara, ceremonias…) es común: ../piezas.js, ../nucleo.js, ../momentos.js.
// Se ve en /dev/tablero.html?mapa=juguete y se comprueba en /dev/tablero-mapas.html.
import { g, P, C, E, R, f, stroke, root, defs, tint, shade, ink, mix, lum, rng, starD, spark, eye } from '../../core.js';
import { rocketEl } from '../../scenes.js';
import { TAU, RAD, FONT_BODY, GOLD_INK, tr, nest, outlined, poly, circleD } from '../base.js';
import { WORM_COLORS, shortName, textW, boxAt, boxHit, circleHit, outside, bodyR, placeOn } from '../reglas.js';
import { usePlanet, useLumi, SEAL_OF, sealD, sealMark, emblemNodes, ribbon, wormMark, greatStar, stationPlanet, cellsNode, wormsNode, gateNode, sharedIcon, THUMB_TONES } from '../piezas.js';
import { name, layout } from './juguete-datos.js';

export * from './juguete-datos.js';
/** Hoja de estilos propia: la enlaza loadMap(). Todo lo que hay dentro va bajo .tb-mapa-juguete o usa clases tb-juguete-*. */
export const css = '/css/tablero-juguete.css';
/** Paleta del mapa: para su miniatura y para teñir su tarjeta en la pantalla de elegir mapa. */
export const palette = { sky: ['#5148E0', '#3B34BD', '#27218C'], path: '#EFCB93', edge: '#8A5424', accent: '#FFD23F', glow: '#FF8A5B' };

// maderas, sombras y plásticos de la casa de juguetes
const WOOD = ['#F7DDB0', '#EFCB93', '#D9A866', '#B77A3C'], WOOD_INK = '#6B3F16', SHADE = '#120C4A';
const TOY = ['#FF5B8A', '#35C8F5', '#FFC93C', '#3DDC84', '#B58CFF', '#FF8A3D'];

// ═════════════════════════ Casillas: botones de caramelo ═════════════════════════
const LIP = 0.25;    // altura del canto, en radios: son botones gordos
const under = (r, w = 1.06) => E(0, r * (LIP + 0.2), r * w, r * 0.94, SHADE, { opacity: 0.42 });
const gloss = (r, op = 0.8) => [
  P(`M${f(-r * 0.76)} ${f(-r * 0.26)}A${f(r * 0.82)} ${f(r * 0.82)} 0 0 1 ${f(-r * 0.12)} ${f(-r * 0.8)}`, null, stroke('#FFFFFF', Math.max(2.6, r * 0.13), { opacity: op })),
  C(r * 0.2, -r * 0.76, Math.max(1.5, r * 0.055), '#FFFFFF', { opacity: op }),
];
/** Botón de caramelo: sombra, canto y tapa (el «hundirse» al caer una ficha lo pinta el tablero en el lienzo de juego). */
const candy = (r, sideFill, sideInk, cap) => [under(r), C(0, r * LIP, r, sideFill, stroke(sideInk, 2.8)), g({ class: 'tb-cap' }, cap)];
const ringD = (y, rx, ry) => `M${f(-rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(rx * 2)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-rx * 2)} 0`;

/** Casilla de planeta: un botón del color del planeta con su pegatina (la silueta de su sello) y el planeta en pequeño. */
function planetCell(K, pack, r, { gold = false } = {}) {
  const [c0, c1] = pack.colors, I = ink(c1, 0.45);
  return candy(r, gold ? K.goldSide() : K.side(c1), gold ? GOLD_INK : I, [
    gold ? C(0, 0, r, K.gold(), stroke(GOLD_INK, 2.8)) : C(0, 0, r, K.cap(c0, c1), stroke(I, 2.8)),
    gold ? C(0, 0, r * 0.84, K.cap(c0, c1), stroke(I, 2.2)) : C(0, 0, r * 0.87, null, stroke(tint(c0, 0.65), 1.8, { opacity: 0.6 })),
    P(sealD(r * (gold ? 0.58 : 0.64), SEAL_OF(pack)), '#FFF9E8', stroke(I, 2.2)),
    usePlanet(pack, r * (pack.style === 'rings' ? 1.62 : 1.34) * (gold ? 0.92 : 1)),
    gloss(r),
  ]);
}
/** Engranaje (path): n dientes hasta el radio R, con un agujero en el centro si se pide (fill-rule evenodd). */
function gearD(R0, n, depth = R0 * 0.2, hole = 0) {
  const p = (a, rr) => `${f(Math.cos(a) * rr)} ${f(Math.sin(a) * rr)}`, st = TAU / n;
  let d = '';
  for (let i = 0; i < n; i++) { const a = i * st; d += `${i ? 'L' : 'M'}${p(a - st * 0.31, R0 - depth)}L${p(a - st * 0.17, R0)}L${p(a + st * 0.17, R0)}L${p(a + st * 0.31, R0 - depth)}`; }
  return `${d}Z${hole ? circleD(0, 0, hole) : ''}`;
}
/** Corona dentada que rodea una estación (gira despacio en el lienzo vivo). */
const padGear = (K, r, k = r / 61) => [
  P(gearD(r + 13 * k, 16, 11 * k, r - 3 * k), '#F0A417', { ...stroke(GOLD_INK, 2.6), 'fill-rule': 'evenodd' }),
  C(0, 0, r + 0.5 * k, null, stroke('#FFE9A8', 2, { opacity: 0.85, 'stroke-dasharray': `${f(2 * k)} ${f(8.4 * k)}` })),
];
/** Estación: una plataforma dorada con el emblema que se gana ahí, encajada en su corona dentada. */
function padCell(K, pack, r) {
  const [c0, c1] = pack.colors, I = ink(c1, 0.45), R1 = r * 0.86, bolts = [];
  for (let i = 0; i < 6; i++) { const a = (i * 60 + 30) * RAD, x = Math.cos(a) * R1 * 0.9, y = Math.sin(a) * R1 * 0.9; bolts.push(C(x, y, r * 0.05, '#B86A00'), C(x - r * 0.012, y - r * 0.016, r * 0.022, '#FFF8D0')); }
  return [
    E(0, r * 0.34, r * 1.3, r * 1.16, SHADE, { opacity: 0.4 }),
    C(0, r * 0.03, r * 1.02, '#7A4300', { opacity: 0.55 }),
    C(0, r * 0.07, R1, K.goldSide(), stroke(GOLD_INK, 3)),
    g({ class: 'tb-cap', transform: `translate(0 ${f(-r * 0.05)})` }, [
      C(0, 0, R1, K.gold(), stroke(GOLD_INK, 3)),
      C(0, 0, R1 * 0.95, null, stroke('#FFFBE0', 2, { opacity: 0.8 })),
      bolts,
      C(0, 0, R1 * 0.8, K.cap(c0, c1), stroke(I, 2.6)),
      g({ transform: `scale(${f(R1 * 0.7 / 50 * 100) / 100})` }, emblemNodes(K, pack, 50)),
      P(`M${f(-R1 * 0.86)} ${f(-R1 * 0.3)}A${f(R1 * 0.91)} ${f(R1 * 0.91)} 0 0 1 ${f(-R1 * 0.3)} ${f(-R1 * 0.86)}`, null, stroke('#FFFFFF', 3.4, { opacity: 0.75 })),
    ]),
  ];
}
/** Remolino: una peonza de aspas. Devuelve { base: lo fijo, live: las aspas que giran, badge: la marca de su pareja }. */
function wormCell(K, pair, r) {
  const [c, lo] = WORM_COLORS[pair], Rb = r * 0.8, p = (deg, rr) => `${f(Math.cos(deg * RAD) * rr)} ${f(Math.sin(deg * RAD) * rr)}`;
  const blade = (a) => `M0 0L${p(a, Rb)}A${f(Rb)} ${f(Rb)} 0 0 1 ${p(a + 42, Rb)}Q${p(a + 50, Rb * 0.42)} 0 0Z`;
  return {
    base: [
      under(r), C(0, r * LIP, r, K.side(lo), stroke(ink(lo, 0.4), 2.8)),
      C(0, 0, r, '#0A0B2E', stroke(c, 3.6)),
      C(0, 0, r * 0.88, K.memo(`peonza${pair}`, () => K.d.rad([[0, '#05031C'], [0.6, '#1D1260'], [1, mix(c, '#1D1260', 0.4)]], 0.5, 0.5, 0.5))),
    ],
    live: [
      g({ class: 'tb-spin tb-spin--worm' }, [
        P([0, 120, 240].map(blade).join(''), c, stroke(ink(lo, 0.45), 1.6)),
        P([60, 180, 300].map(blade).join(''), tint(c, 0.78), stroke(ink(lo, 0.45), 1.6)),
      ]),
      C(0, 0, r * 0.2, K.gold(), stroke(GOLD_INK, 1.8)), C(-r * 0.05, -r * 0.06, r * 0.07, '#FFFBE0'),
    ],
    badge: g({ transform: tr(r * 0.74, -r * 0.74) }, [C(0, 0, r * 0.37, ink(lo, 0.4)), C(0, 0, r * 0.31, c), wormMark(pair, r * 0.19, '#FFFFFF')]),
  };
}
/** Cometa: tiras otra vez. Un botón montado sobre un muelle: ¡boing! */
function cometCell(K, r) {
  const tail = K.memo('cometa-cola', () => K.d.lin([[0, '#35C8F5', 0], [0.5, '#35C8F5'], [1, '#6C4DF6']], 0, 0, 1, 1));
  const coils = ringD(r * 0.9, r * 0.68, r * 0.2) + ringD(r * 1.08, r * 0.7, r * 0.2) + ringD(r * 1.26, r * 0.72, r * 0.2);
  return [
    E(0, r * 1.46, r * 0.98, r * 0.3, SHADE, { opacity: 0.42 }),
    E(0, r * 1.38, r * 0.8, r * 0.22, '#2B3A9E', stroke('#141B5C', 2.4)),
    P(coils, null, stroke('#141B5C', r * 0.17)), P(coils, null, stroke('#DDE6FF', r * 0.085)),
    g({ class: 'tb-cap' }, [
      C(0, 0, r, K.cap('#FFFFFF', '#A9D4FF'), stroke('#1E3A8A', 2.8)),
      C(0, 0, r * 0.87, null, stroke('#FFFFFF', 1.8, { opacity: 0.8 })),
      g({ transform: `scale(${f(r / 27 * 100) / 100})` }, [
        P('M-21 -19C-11 -17 0 -11 9 -3L1 8C-6 -1 -14 -11 -21 -19Z', tail),
        P('M-16 -7C-10 -4 -5 1 -1 6M-8 -19C-1 -15 5 -11 10 -6', null, stroke('#7B8CFF', 2.4, { opacity: 0.75 })),
        P(starD(7, 5, 12.5, 6.2, 5, -66), '#FFD23F', stroke(GOLD_INK, 2, { 'paint-order': 'stroke' })),
        C(4.2, 2, 2.4, '#FFFFFF', { opacity: 0.85 }),
      ]),
      gloss(r, 0.95),
    ]),
  ];
}
/** Lumi: eliges el planeta. La mascota asoma de su caja sorpresa, que tiene manivela. */
function lumiCell(K, r) {
  const crank = `M${f(r * 0.86)} ${f(r * 0.34)}H${f(r * 1.26)}V${f(r * 0.02)}`;
  return [
    under(r),
    P(crank, null, stroke('#7A1548', r * 0.17)), P(crank, null, stroke('#FFC93C', r * 0.085)), C(r * 1.26, -r * 0.04, r * 0.12, '#FF5B8A', stroke('#7A1548', 2)),
    C(0, r * LIP, r, K.side('#E0336B'), stroke('#7A1548', 2.8)),
    g({ class: 'tb-cap' }, [
      C(0, 0, r, K.cap('#B8FFE4', '#2FC9A0'), stroke('#0B5E50', 2.8)),
      C(0, 0, r * 0.74, '#0F3F52', stroke('#0B5E50', 1.8)),
      P(ringD(r * 0.36, r * 0.46, r * 0.13) + ringD(r * 0.18, r * 0.42, r * 0.12), null, stroke('#BFEFFF', r * 0.07, { opacity: 0.75 })),
      g({ transform: `translate(${f(-r * 0.98)} ${f(-r * 1.46)})` }, [useLumi(r * 1.96)]),
      gloss(r, 0.5),
    ]),
  ];
}

// ═════════════════════════ La mesa: marco de madera y tapete (lienzo fijo) ═════════════════════════
function table(K, L) {
  const { W, H } = L, d = K.d, rnd = rng('tapete-de-juguete'), out = [];
  out.push(
    R(0, 0, W, H, 34, d.lin([[0, '#F0C283'], [0.45, '#D9A05B'], [1, '#B4763A']], 0, 0, 1, 1)),
    R(4, 4, W - 8, H - 8, 30, null, { stroke: '#FCE3B4', 'stroke-width': 3, opacity: 0.75 }),
    R(1.5, 1.5, W - 3, H - 3, 33, null, { stroke: WOOD_INK, 'stroke-width': 3 }),
  );
  // vetas del marco: rayas largas a lo largo de cada listón
  let grain = '';
  for (const y of [9, 16, H - 16, H - 9]) grain += `M${f(rnd.r(40, 120))} ${y}H${f(W - rnd.r(40, 120))}`;
  for (const x of [9, 16, W - 16, W - 9]) grain += `M${x} ${f(rnd.r(40, 120))}V${f(H - rnd.r(40, 120))}`;
  out.push(P(grain, null, { stroke: '#8A5424', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.35 }));
  // el tapete, hundido en el marco
  out.push(
    R(23, 23, W - 46, H - 46, 20, '#5A3210'),
    R(27, 28, W - 54, H - 55, 17, d.rad([[0, '#584FE6'], [0.6, '#3F38C4'], [1, '#2A2494']], 0.5, 0.46, 0.75)),
    R(27, 28, W - 54, H - 55, 17, null, { stroke: SHADE, 'stroke-width': 5, opacity: 0.35 }),
    R(40, 41, W - 80, H - 81, 9, null, { stroke: '#B9B4FF', 'stroke-width': 2.4, 'stroke-dasharray': '11 9', 'stroke-linecap': 'round', opacity: 0.45 }),
  );
  // estampado del tapete: lunares, estrellitas y anillos
  let dots = '', stars = '', rings = '';
  const n = Math.round(W * H / 21000);
  for (let i = 0; i < n; i++) {
    const x = rnd.r(60, W - 60), y = rnd.r(60, H - 60), kind = i % 5;
    if (kind < 3) dots += `M${f(x)} ${f(y)}h0`; else if (kind === 3) stars += starD(x, y, rnd.r(6, 9), undefined, 5, rnd.r(0, 72)); else rings += circleD(x, y, rnd.r(5, 8));
  }
  out.push(
    P(dots, null, { stroke: '#C9C4FF', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.3 }),
    P(stars, '#FFE9A8', { opacity: 0.32 }),
    P(rings, null, { stroke: '#8FE3FF', 'stroke-width': 2.2, opacity: 0.3 }),
  );
  // tornillos del marco
  for (const [x, y] of [[13, 13], [W - 13, 13], [13, H - 13], [W - 13, H - 13], [W / 2, 12], [W / 2, H - 12]]) out.push(C(x, y, 6.5, '#8A5424', stroke(WOOD_INK, 1.6)), P(`M${f(x - 3.6)} ${f(y - 2.4)}L${f(x + 3.6)} ${f(y + 2.4)}`, null, stroke('#FCE3B4', 1.8)));
  return out;
}

// ═════════════════════════ Raíles de madera, cruce giratorio y rampa dorada (lienzo fijo) ═════════════════════════
function rails(K, L) {
  const k = L.k, w = L.r.cell * 2 + 22 * k, dd = poly(L.track, true), out = [];
  // juntas entre tablas: una raya atravesada a medio camino entre cada dos casillas del circuito
  let joints = '';
  const ring = L.cells.filter((c) => c.arm == null && !c.star);
  for (const c of ring) for (const nid of c.next) {
    const o = L.cells[nid];
    if (o.arm != null || o.star || o.id < c.id) continue;
    const mx = (c.x + o.x) / 2, my = (c.y + o.y) / 2, m = Math.hypot(o.x - c.x, o.y - c.y), nx = -(o.y - c.y) / m * (w / 2 - 3), ny = (o.x - c.x) / m * (w / 2 - 3);
    joints += `M${f(mx - nx)} ${f(my - ny)}L${f(mx + nx)} ${f(my + ny)}`;
  }
  out.push(g({ class: 'tb-juguete-rail' }, [
    P(dd, null, stroke(SHADE, w + 14, { opacity: 0.4, transform: 'translate(0 9)', class: 'tb-juguete-rail__extra' })),
    P(dd, null, stroke(palette.edge, w + 7, { class: 'tb-juguete-rail__edge' })),
    P(dd, null, stroke(palette.path, w, { class: 'tb-juguete-rail__fill' })),
    g({ class: 'tb-juguete-rail__extra' }, [
      P(dd, null, stroke(WOOD[0], w - 12 * k, { opacity: 0.5 })),
      P(dd, null, stroke('#C08A4B', 58 * k)), P(dd, null, stroke(WOOD[1], 48 * k)),
      P(joints, null, stroke('#9A6530', 3, { opacity: 0.8 })),
    ]),
  ]));
  // la rampa dorada: de la puerta a la Gran Estrella
  const { x0, y0, x1, y1 } = L.ramp, wa = L.r.arm * 2 + 16 * k, rd = `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`, arm = L.cells.filter((c) => c.arm != null);
  let chev = '';
  const seq = [...arm, L.cells[L.star]];
  for (let i = 0; i < seq.length - 1; i++) {
    const p = seq[i], q = seq[i + 1], far = q.star ? p.r + 22 * k : Math.hypot(q.x - p.x, q.y - p.y) / 2, an = Math.atan2(q.y - p.y, q.x - p.x), c = Math.cos(an), s = Math.sin(an), mx = p.x + c * far, my = p.y + s * far;
    const pt = (u, v) => `${f(mx + u * c - v * s)} ${f(my + u * s + v * c)}`;
    chev += `M${pt(-7, -12)}L${pt(4, 0)}L${pt(-7, 12)}`;
  }
  out.push(g({ class: 'tb-juguete-ramp' }, [
    P(rd, null, stroke(SHADE, wa + 14, { opacity: 0.4, transform: 'translate(0 8)', 'stroke-linecap': 'butt', class: 'tb-juguete-rail__extra' })),
    P(rd, null, stroke('#8A4B00', wa + 7, { 'stroke-linecap': 'butt', class: 'tb-juguete-ramp__edge' })),
    P(rd, null, stroke('#FFC21A', wa, { 'stroke-linecap': 'butt', class: 'tb-juguete-ramp__fill' })),
    g({ class: 'tb-juguete-rail__extra' }, [
      P(rd, null, stroke('#FFF3B0', wa - 16 * k, { opacity: 0.55, 'stroke-linecap': 'butt' })),
      P(rd, null, stroke('#D98E00', wa - 8 * k, { 'stroke-dasharray': `${f(3 * k)} ${f(13 * k)}`, 'stroke-linecap': 'butt', opacity: 0.75 })),
    ]),
    P(chev, null, stroke('#8A4B00', 9)), P(chev, null, stroke('#FFFBE0', 4.6)),
  ]));
  // el cruce: una plataforma giratoria con cuatro flechas, una por camino
  const hub = L.cells[L.start];
  out.push(g({ class: 'tb-juguete-hub', transform: tr(hub.x, hub.y) }, turntable(K, L.r.hub + 9 * k, k, hub.next.map((nid) => Math.atan2(L.cells[nid].y - hub.y, L.cells[nid].x - hub.x)))));
  return out;
}
/** Plataforma giratoria: un disco de madera con una flecha hacia cada camino (angles, en radianes). Centrada en (0,0). */
function turntable(K, rh, k, angles) {
  let arrows = '';
  for (const an of angles) {
    const c = Math.cos(an), s = Math.sin(an), u = rh - 10 * k, pt = (a, b) => `${f(a * c - b * s)} ${f(a * s + b * c)}`;
    arrows += `M${pt(u - 8 * k, -8 * k)}L${pt(u + 3 * k, 0)}L${pt(u - 8 * k, 8 * k)}Z`;
  }
  return [
    E(0, 9 * k, rh * 1.04, rh, SHADE, { opacity: 0.4, class: 'tb-juguete-rail__extra' }),
    C(0, 0, rh, K.vert(WOOD[2], WOOD[3]), stroke(WOOD_INK, 3.4, { class: 'tb-juguete-hub__disc' })),
    C(0, 0, rh - 5 * k, null, stroke(WOOD[0], 2.2, { opacity: 0.7 })),
    C(0, 0, rh - 20 * k, null, stroke(WOOD_INK, 2, { opacity: 0.5, 'stroke-dasharray': `${f(2 * k)} ${f(7 * k)}` })),
    P(arrows, '#FFF9E8', stroke(WOOD_INK, 2)),
  ];
}
/** El pedestal de la Gran Estrella: un tambor de juguete, con sus tachuelas. */
function podium(K) {
  const R0 = 122;
  return [
    E(0, 26, R0 * 1.06, R0, SHADE, { opacity: 0.42 }),
    C(0, 15, R0, K.side('#E0336B'), stroke('#7A1548', 3)),
    C(0, 15, R0 - 6, null, stroke('#FFFFFF', 7, { opacity: 0.5, 'stroke-dasharray': '10 14.2' })),
    C(0, 0, R0, K.vert(WOOD[0], WOOD[2]), stroke(WOOD_INK, 3)),
    C(0, 0, R0 - 9, null, stroke('#FFFFFF', 2.4, { opacity: 0.6 })),
    C(0, 0, R0 - 18, K.memo('tambor', () => K.d.rad([[0, '#FFE9A8'], [0.7, '#FFC93C'], [1, '#F08A00']], 0.5, 0.5, 0.5)), stroke('#8A4B00', 2.4)),
  ];
}
/** Donde descansa el dado: un cuenco de madera con el fondo de fieltro. */
function bowl(K, r) {
  return [
    E(0, r * 0.24, r * 1.1, r * 1.0, SHADE, { opacity: 0.45 }),
    C(0, r * 0.14, r, K.vert(WOOD[3], '#8A5424'), stroke(WOOD_INK, 3)),
    C(0, 0, r, K.vert(WOOD[0], WOOD[2]), stroke(WOOD_INK, 3)),
    C(0, 0, r * 0.94, null, stroke('#FFFFFF', 2, { opacity: 0.6 })),
    C(0, 0, r * 0.82, K.memo('fieltro', () => K.d.rad([[0, '#2FD0A8'], [0.7, '#14917A'], [1, '#0B5E50']], 0.5, 0.42, 0.62)), stroke('#0B3F36', 3)),
    C(0, r * 0.04, r * 0.69, null, stroke('#FFFFFF', 1.8, { 'stroke-dasharray': '2 9', opacity: 0.4 })),
    P(`M${f(-r * 0.86)} ${f(-r * 0.3)}A${f(r * 0.91)} ${f(r * 0.91)} 0 0 1 ${f(-r * 0.3)} ${f(-r * 0.86)}`, null, stroke('#FFFFFF', 3.2, { opacity: 0.75 })),
  ];
}

// ═════════════════════════ Juguetes por el tapete ═════════════════════════
/** Rueda dentada de plástico (gira en el lienzo vivo). rot: giro de partida, para que engrane con su vecina. */
function toyGear(K, R0, n, color, cls, rot = 0) {
  const I = ink(color, 0.45);
  let holes = '';
  for (let i = 0; i < 3 + (n > 9 ? 2 : 0); i++) { const a = i * TAU / (3 + (n > 9 ? 2 : 0)); holes += circleD(Math.cos(a) * R0 * 0.5, Math.sin(a) * R0 * 0.5, R0 * 0.13); }
  return [
    E(0, 7, R0 * 1.02, R0 * 0.98, SHADE, { opacity: 0.35 }),
    g({ class: `tb-spin ${cls}` }, [g({ transform: `rotate(${f(rot)})` }, [
      P(gearD(R0, n, R0 * 0.2) + holes, K.vert(tint(color, 0.3), shade(color, 0.12)), { ...stroke(I, 2.6), 'fill-rule': 'evenodd' }),
      C(0, 0, R0 * 0.74, null, stroke('#FFFFFF', 2, { opacity: 0.45 })),
    ])]),
    C(0, 0, R0 * 0.2, K.gold(), stroke(GOLD_INK, 2)), C(-R0 * 0.05, -R0 * 0.06, R0 * 0.07, '#FFFBE0'),
  ];
}
/** Llave de cuerda, vista desde arriba: una mariposa dorada que da vueltas sin parar. */
function windKey(K) {
  const wing = 'M0 0C-9 -19 -40 -19 -40 0C-40 19 -9 19 0 0Z', wings = `${wing}M0 0C9 -19 40 -19 40 0C40 19 9 19 0 0Z`;
  return [
    E(0, 8, 40, 17, SHADE, { opacity: 0.35 }),
    C(0, 0, 13, K.goldSide(), stroke(GOLD_INK, 2.4)),
    g({ class: 'tb-spin tb-juguete-llave' }, [
      P(wings, K.gold(), stroke(GOLD_INK, 2.6)),
      P(circleD(-25, 0, 7) + circleD(25, 0, 7), '#3F38C4', stroke(GOLD_INK, 2)),
      P('M-34 -6Q-28 -12 -19 -10M16 -10Q25 -13 33 -7', null, stroke('#FFFFFF', 2.4, { opacity: 0.8 })),
    ]),
    C(0, 0, 7.5, '#FFE9A8', stroke(GOLD_INK, 2)), C(-2, -2, 2.4, '#FFFFFF'),
  ];
}
/** Locomotora de madera, de lado, con su humo. */
function loco(K) {
  const I = '#3B2A7A';
  return [
    E(2, 40, 62, 8, SHADE, { opacity: 0.4 }),
    P('M22 -10V-28H16L13 -38H37L34 -28H28V-10Z', K.vert('#FFE39C', '#FFB020'), stroke('#7A4B00', 2.4)),
    R(-14, -12, 60, 32, 15, K.vert('#7BDCFF', '#1E9AD6'), stroke('#0E4A7A', 2.6)),
    R(-50, -36, 38, 56, 7, K.vert('#FF8FB1', '#E0336B'), stroke('#7A1548', 2.6)),
    R(-56, -45, 50, 12, 6, K.vert('#FFD98A', '#F0A417'), stroke('#7A4B00', 2.4)),
    R(-43, -27, 24, 19, 5, '#DDF6FF', stroke('#7A1548', 2.2)),
    R(-54, 16, 104, 11, 5.5, K.vert(WOOD[1], WOOD[3]), stroke(WOOD_INK, 2.4)),
    P(circleD(-32, 28, 13.5) + circleD(2, 28, 13.5) + circleD(33, 28, 13.5), K.vert('#B58CFF', '#6E48D9'), stroke(I, 2.6)),
    P(circleD(-32, 28, 4.5) + circleD(2, 28, 4.5) + circleD(33, 28, 4.5), '#FFF3B0', stroke(I, 1.6)),
    eye(16, 0, 3.6), eye(31, 0, 3.6), P('M19 9Q23.5 13 28 9', null, stroke('#0E2A5C', 2)),
    C(46, 6, 5.5, '#FFC93C', stroke('#7A4B00', 2)),
    P('M-6 -8Q14 -16 34 -8', null, stroke('#FFFFFF', 2.6, { opacity: 0.6 })),
    C(27, -52, 8.5, '#FFFFFF', { opacity: 0.9, class: 'tb-zz' }), C(40, -68, 6.5, '#FFFFFF', { opacity: 0.9, class: 'tb-zz tb-zz--b' }),
  ];
}
/** Peonza de cuerda, de pie sobre su punta: se tambalea. */
function spinTop(K) {
  return [
    E(0, 44, 30, 7, SHADE, { opacity: 0.4 }),
    P('M-44 40Q-30 50 -14 44M16 46Q32 52 46 40', null, stroke('#FFFFFF', 2.4, { opacity: 0.5 })),
    g({ class: 'tb-juguete-wobble' }, [
      P('M-4 -42H4V-22H-4Z', K.vert(WOOD[1], WOOD[3]), stroke(WOOD_INK, 2.2)), C(0, -44, 6.5, '#FF5B8A', stroke('#7A1548', 2)),
      P('M-38 -14C-38 -26 38 -26 38 -14C38 6 12 22 0 42C-12 22 -38 6 -38 -14Z', K.vert('#FFD98A', '#F0A417'), stroke('#7A4B00', 2.6)),
      P('M-36 -6C-20 2 20 2 36 -6C34 2 30 7 26 11C12 17 -12 17 -26 11C-30 7 -34 2 -36 -6Z', '#35C8F5', stroke('#0E4A7A', 2)),
      P('M-19 18C-8 22 8 22 19 18L12 27C6 29 -6 29 -12 27Z', '#FF5B8A', stroke('#7A1548', 2)),
      E(-16, -15, 12, 3.4, '#FFFFFF', { opacity: 0.6 }),
    ]),
  ];
}
/** Canicas: tres bolas de cristal. */
function marbles(K) {
  const one = (x, y, r, c) => [E(x + 1, y + r * 0.9, r, r * 0.3, SHADE, { opacity: 0.35 }), C(x, y, r, K.ball(c), stroke(ink(c, 0.45), 2)), P(`M${f(x - r * 0.5)} ${f(y + r * 0.2)}Q${f(x)} ${f(y - r * 0.5)} ${f(x + r * 0.55)} ${f(y + r * 0.1)}`, null, stroke('#FFFFFF', r * 0.2, { opacity: 0.55 })), C(x - r * 0.36, y - r * 0.4, r * 0.2, '#FFFFFF', { opacity: 0.9 })];
  return [one(-20, 4, 14, TOY[1]), one(8, -8, 11, TOY[0]), one(16, 12, 9, TOY[3])];
}
/** Cubos de madera con su dibujo: de uno en uno o apilados. */
function block(K, x, y, s, color, mark, rot = 0) {
  return g({ transform: `translate(${f(x)} ${f(y)}) rotate(${rot})` }, [
    R(-s / 2, -s / 2 + s * 0.14, s, s, s * 0.16, shade(color, 0.42), stroke(ink(color, 0.45), 2.4)),
    R(-s / 2, -s / 2, s, s, s * 0.16, K.vert(tint(color, 0.3), color), stroke(ink(color, 0.45), 2.4)),
    R(-s * 0.36, -s * 0.36, s * 0.72, s * 0.72, s * 0.1, '#FFF9E8', { opacity: 0.92 }),
    mark === 'star' ? P(starD(0, 0, s * 0.27, s * 0.13), color) : mark === 'heart' ? P(`M0 ${f(s * 0.24)}C${f(-s * 0.4)} ${f(-s * 0.03)} ${f(-s * 0.2)} ${f(-s * 0.31)} 0 ${f(-s * 0.11)}C${f(s * 0.2)} ${f(-s * 0.31)} ${f(s * 0.4)} ${f(-s * 0.03)} 0 ${f(s * 0.24)}Z`, color) : mark === 'moon' ? P(`M${f(s * 0.08)} ${f(-s * 0.25)}A${f(s * 0.26)} ${f(s * 0.26)} 0 1 0 ${f(s * 0.25)} ${f(s * 0.1)}A${f(s * 0.2)} ${f(s * 0.2)} 0 0 1 ${f(s * 0.08)} ${f(-s * 0.25)}Z`, color) : C(0, 0, s * 0.22, color),
  ]);
}
const blocks = (K) => [E(0, 30, 54, 9, SHADE, { opacity: 0.4 }), block(K, -22, 8, 38, TOY[4], 'moon', -6), block(K, 20, 12, 34, TOY[3], 'dot', 8)];
function tower(K) {
  return [
    E(0, 58, 50, 9, SHADE, { opacity: 0.4 }),
    block(K, 0, 34, 46, TOY[1], 'star'), block(K, -3, -9, 40, TOY[0], 'heart', -4), block(K, 2, -47, 34, TOY[2], 'moon', 5),
    P('M2 -64V-92', null, stroke(WOOD_INK, 4)), P('M2 -92L26 -84L2 -75Z', TOY[3], stroke('#0B5E50', 2)),
  ];
}
/** Robot de hojalata, con su llave de cuerda en la espalda. */
function robot(K) {
  const I = '#12306B';
  return [
    E(0, 60, 44, 8, SHADE, { opacity: 0.4 }),
    g({ transform: 'translate(40 6)' }, [P('M0 0H16', null, stroke(GOLD_INK, 6)), P('M0 0H16', null, stroke('#FFD23F', 3)), P('M16 0C22 -14 34 -12 32 -2C31 3 24 3 16 0C24 -3 31 -3 32 2C34 12 22 14 16 0Z', K.gold(), stroke(GOLD_INK, 2))]),
    P('M-18 40V56M18 40V56', null, stroke(I, 12)), P('M-18 40V56M18 40V56', null, stroke('#9DB8E8', 7)),
    R(-28, 52, 22, 10, 5, '#FF5B8A', stroke('#7A1548', 2)), R(6, 52, 22, 10, 5, '#FF5B8A', stroke('#7A1548', 2)),
    P('M-34 4L-48 26M34 4L48 26', null, stroke(I, 10)), P('M-34 4L-48 26M34 4L48 26', null, stroke('#9DB8E8', 5.4)),
    P(circleD(-49, 29, 6.5) + circleD(49, 29, 6.5), '#FFC93C', stroke('#7A4B00', 2)),
    R(-32, -8, 64, 52, 12, K.vert('#BFE3FF', '#5C9BE0'), stroke(I, 2.8)),
    R(-19, 6, 38, 22, 6, '#12306B'), P(circleD(-9, 17, 4.6) + circleD(9, 17, 4.6), '#3DDC84'), P('M-2 17H2', null, stroke('#FFC93C', 4)),
    P('M0 -50V-66', null, stroke(I, 4)), C(0, -69, 6, '#FF5B8A', stroke('#7A1548', 2)),
    R(-26, -52, 52, 40, 12, K.vert('#DDF1FF', '#7FB4EE'), stroke(I, 2.8)),
    eye(-10, -34, 5.4), eye(10, -34, 5.4), P('M-8 -21Q0 -15 8 -21', null, stroke(I, 2.4)),
    P('M-20 -44Q-12 -50 -2 -48', null, stroke('#FFFFFF', 2.6, { opacity: 0.8 })),
  ];
}
/** Cohete de juguete sobre su muelle: salta. */
function springRocket() {
  const coils = ringD(44, 20, 5.5) + ringD(53, 22, 5.5) + ringD(62, 24, 5.5);
  return [
    E(0, 70, 36, 7, SHADE, { opacity: 0.4 }),
    P(coils, null, stroke('#141B5C', 6.4)), P(coils, null, stroke('#DDE6FF', 3.2)),
    g({ class: 'tb-bob' }, [nest(rocketEl({ size: null, animated: false, flame: false }), -44, -66, 88, 105.6)]),
  ];
}
// box: la caja del dibujo en sus propias unidades [x0, y0, x1, y1]
const LANDMARKS = [
  { make: (K) => robot(K), name: 'El Robot de Cuerda', box: [-56, -76, 60, 64], bob: 'tb-bob tb-bob--slow' },
  { make: () => springRocket(), name: 'El Cohete Saltarín', box: [-44, -66, 44, 74], bob: null },
  { make: (K) => tower(K), name: 'La Torre de Cubos', box: [-30, -94, 30, 64], bob: null },
];

/** Decoración: { fixed: va al lienzo fijo, live: lo que se mueve, en el lienzo vivo }. `train`: con la sorpresa encendida, dentro de cada lazo queda libre el andén del tren (../sorpresas/tren.js). */
function decor(KF, KL, L, train = false) {
  const { k, tray, vertical } = L, fixed = [], live = [], taken = [];
  const star = L.cells[L.star];
  const boxOf = (x, y, b, s) => ({ x0: x + b[0] * s, y0: y + b[1] * s, x1: x + b[2] * s, y1: y + b[3] * s });
  /** Sitio que ocupa de verdad cada casilla (la estación, con su corona; el cometa, con su muelle). */
  const reach = (c) => (c.star ? 150 : c.kind === 'station' ? c.r + 16 * k : c.r * (c.kind === 'comet' ? 1.5 : 1.3));
  /** ¿Cabe una caja sin tocar casillas, planetas, cintas, carteles, la bandeja, la Gran Estrella ni otro juguete? */
  const clearBox = (b, pad = 6 * k) => outside(b, L, 44 * k) === 0
    && L.cells.every((c) => circleHit(b, c.x, c.y, reach(c) + pad) === 0)
    && L.stations.every((st) => circleHit(b, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size) + pad) === 0 && !boxHit(b, st.label.box))
    && L.signs.every((s) => !boxHit(b, boxAt(s.x, s.y, s.w + 12, s.h + 12)))
    && circleHit(b, tray.x, tray.y, tray.r + 14 * k) === 0 && taken.every((t) => !boxHit(b, t));
  /** Lo mismo para algo redondo (las ruedas dentadas). */
  const clearDisc = (x, y, rr) => L.cells.every((c) => Math.hypot(c.x - x, c.y - y) > reach(c) + rr + 4 * k) && Math.hypot(tray.x - x, tray.y - y) > tray.r + rr + 16 * k && taken.every((t) => circleHit(t, x, y, rr) === 0);
  const put = (list, x, y, s, nodes, cls) => list.push(g({ transform: tr(x, y, s) }, [cls ? g({ class: cls }, nodes) : nodes]));
  const off = (dx, dy) => (vertical ? [dy, dx] : [dx, dy]);

  // la maquinaria de cuerda, junto al cuenco del dado: tres ruedas que engranan y la llave que les da cuerda
  {
    const R1 = 56 * k, R2 = 37 * k, R3 = 28 * k, pitch = 0.9;
    const [ax, ay] = off(150 * k, 104 * k), A = { x: tray.x + ax, y: tray.y + ay };
    const an2 = (vertical ? 150 : 300) * RAD, B = { x: A.x + Math.cos(an2) * (R1 + R2) * pitch, y: A.y + Math.sin(an2) * (R1 + R2) * pitch };
    const an3 = (vertical ? 280 : 170) * RAD, D = { x: A.x + Math.cos(an3) * (R1 + R3) * pitch, y: A.y + Math.sin(an3) * (R1 + R3) * pitch };
    // B y D engranan con A: un diente de A cae en un hueco de la otra
    const mesh = (an, n, nA) => { const a = an / RAD, tooth = Math.round(a / (360 / nA)) * (360 / nA); return a + 180 + 180 / n - (a - tooth) * nA / n; };
    const all = [[A, R1, 12, TOY[5], 'tb-juguete-g12', 0], [B, R2, 8, TOY[1], 'tb-juguete-g8', mesh(an2, 8, 12)], [D, R3, 6, TOY[3], 'tb-juguete-g6', mesh(an3, 6, 12)]];
    if (all.every(([p, rr]) => clearDisc(p.x, p.y, rr))) for (const [p, rr, n, col, cls, rot] of all) { put(live, p.x, p.y, 1, toyGear(KL, rr, n, col, cls, rot)); taken.push(boxAt(p.x, p.y, rr * 2 + 8, rr * 2 + 8)); }
    const [kx, ky] = off(128 * k, -128 * k), key = boxOf(tray.x + kx, tray.y + ky, [-42, -42, 42, 42], 1.1 * k);
    if (!train && clearBox(key, 0)) { put(live, tray.x + kx, tray.y + ky, 1.1 * k, windKey(KL)); taken.push(key); }
  }
  // en los huecos junto a la rampa: la locomotora (si no está en su andén) y la peonza
  {
    for (const [i, [x0, y0]] of L.pockets.entries()) {
      if (i === 0 && train) continue;
      const toy = i === 0 ? { nodes: () => loco(KL), box: [-60, -74, 62, 48], s: 1.12 } : { nodes: () => spinTop(KL), box: [-48, -52, 48, 52], s: 1.05 };
      fit: for (const s of [toy.s, toy.s * 0.88, toy.s * 0.76, toy.s * 0.64]) for (const [dx, dy] of [[0, 0], [18, 0], [0, 14], [18, 14], [-14, 0], [0, -14], [30, 8], [40, 0], [54, 0], [54, 14], [66, 6]]) {
        const [ox, oy] = off(dx * k, dy * k * (i ? 1 : -1)), x = x0 + ox, y = y0 + oy, b = boxOf(x, y, toy.box, s * k);
        if (!clearBox(b, 0)) continue;
        put(live, x, y, s * k, toy.nodes()); taken.push(b);
        break fit;
      }
    }
  }
  // los juguetes grandes, con su nombre, donde no hay planeta (partidas a 3 y a 4)
  L.spares.forEach((sp, i) => {
    const lm = LANDMARKS[i % LANDMARKS.length], fs = 24 * k, lw = textW(lm.name, fs) * 1.04 + 14;
    for (const s of [1.12, 0.98, 0.84, 0.72]) {
      const b = boxOf(sp.x, sp.y, lm.box, s * k);
      if (!clearBox(b, 0)) continue;
      put(live, sp.x, sp.y, s * k, lm.make(KL), lm.bob); taken.push(b);
      for (const ly of [b.y1 + fs * 0.9, b.y0 - fs * 0.45]) {
        const lb = boxAt(sp.x, ly - fs * 0.32, lw, fs * 1.25);
        if (!clearBox({ x0: lb.x0, y0: lb.y0 + 14 * k, x1: lb.x1, y1: lb.y1 - 14 * k }, 0)) continue;
        live.push(g({ class: 'tb-landmark' }, [outlined(sp.x, ly, lm.name, fs, '#FFF3C4', '#27218C', 5, { 'font-family': FONT_BODY, 'font-style': 'italic', 'font-weight': 800 })])); taken.push(lb);
        break;
      }
      break;
    }
  });
  // cosas sueltas por el tapete: canicas y cubos donde quede sitio
  const loose = [[410, 74, 'm'], [1090, 1004, 'm'], [1090, 76, 'b'], [410, 1006, 'b']];
  for (const [x0, y0, what] of loose) {
    const [x, y] = placeOn(L, x0, y0), b = boxOf(x, y, what === 'm' ? [-38, -24, 30, 26] : [-48, -22, 44, 42], 0.9 * k);
    if (!clearBox(b, 2 * k)) continue;
    put(fixed, x, y, 0.9 * k, what === 'm' ? marbles(KF) : blocks(KF)); taken.push(b);
  }
  // destellos
  const rnd = rng('destellos-de-juguete');
  for (let i = 0, n = 0; i < 40 && n < 3; i++) {
    const x = rnd.r(70, L.W - 70), y = rnd.r(70, L.H - 70), r0 = rnd.r(7, 11);
    if (!clearBox(boxAt(x, y, r0 * 2, r0 * 2), 10 * k) || Math.hypot(x - star.x, y - star.y) < 190) continue;
    live.push(spark(x, y, r0, n % 2 ? '#FFE9A8' : '#FFFFFF', { class: `tga-twinkle tga-d${n % 5 + 1}` })); n++;
  }
  return { fixed, live };
}

// ═════════════════════════ Estaciones: el planeta en su peana, junto a su plataforma ═════════════════════════
function stationScene(KF, K, st, L, KT = K) {
  const pack = st.pack, [c0, c1] = pack.colors, { x: px, y: py, size } = st.planet, R0 = bodyR(pack, size);
  // peana de madera bajo el planeta (se pinta por debajo de él)
  const stand = [
    E(0, R0 * 1.12, R0 * 0.78, R0 * 0.2, SHADE, { opacity: 0.4 }),
    P(`M${f(-R0 * 0.34)} ${f(R0 * 0.7)}H${f(R0 * 0.34)}L${f(R0 * 0.5)} ${f(R0 * 1.02)}H${f(-R0 * 0.5)}Z`, K.vert(WOOD[1], WOOD[3]), stroke(WOOD_INK, 2.6)),
    E(0, R0 * 1.02, R0 * 0.62, R0 * 0.15, K.vert(WOOD[0], WOOD[2]), stroke(WOOD_INK, 2.6)),
  ];
  return {
    fixed: [C(px, py, R0 * 1.75, KF.glow(tint(c0, 0.2), 0.42))],
    live: stationPlanet(st, stand),
    gear: g({ transform: tr(st.x, st.y), 'data-pack': st.pack.id }, [g({ class: `tb-spin tb-spin--mid${st.id % 2 ? ' tb-spin--rev' : ''}` }, padGear(K, st.r))]),
    label: ribbon(KT, st.label.x, st.label.y, shortName(pack), lum(c1) > 0.62 ? shade(c1, 0.35) : c1, st.label.fs, { mark: sealMark(KT, pack, st.label.fs * 0.46) }),
  };
}
/** Cartel de «Salida»: una flecha de madera pintada, clavada junto al cruce. */
function startSign(K, L) {
  const hub = L.cells[L.start], { x, y } = L.flag, k = L.k, deg = Math.atan2(hub.y - y, hub.x - x) / RAD;
  return g({ transform: tr(x, y, k) }, [
    E(0, 21, 30, 5, SHADE, { opacity: 0.35 }),
    g({ transform: `rotate(${f(deg)})` }, [P('M26 -9H48V-17L64 0L48 17V9H26Z', K.vert('#FFE39C', '#FFB020'), stroke('#7A4B00', 2.4))]),
    R(-45, -16, 90, 32, 9, '#7A1548', { transform: 'translate(0 4)' }),
    R(-45, -16, 90, 32, 9, K.vert('#FF8FB1', '#E0336B'), stroke('#7A1548', 2.6)),
    R(-40, -12, 80, 9, 4.5, '#FFFFFF', { opacity: 0.3 }),
    outlined(0, 8, 'Salida', 24, '#FFFFFF', '#7A1548', 4.4),
  ]);
}

// ═════════════════════════ El mapa entero: qué va en cada lienzo ═════════════════════════
/** Los dibujos de casilla de este mapa (los monta cellsNode()). */
const DRAW = { planet: planetCell, station: padCell, worm: wormCell, comet: cometCell, lumi: lumiCell };
/**
 * Pinta el mapa de una partida. El tablero (../nucleo.js) pone encima lo común: pistas, dado, fichas, etiquetas y efectos.
 * @param {object} L  spec()
 * @param {{fixed:object, live:object, top:object}} K  la caja de pinturas (kit) de cada lienzo
 * @param {{surprise?:boolean}} [o]  con la sorpresa encendida, la locomotora no se pinta en su rincón: va suelta (`loose.loco`) y la lleva ../sorpresas/tren.js
 * @returns {{fixed:Array, live:Array, names:Array, loose:{loco:Array}|null}}
 *   fixed: lienzo FIJO (mesa, raíles, cuenco del dado, casillas): se pinta una vez y no se anima nunca
 *   live:  lienzo VIVO (puerta, planetas de las estaciones, Gran Estrella, juguetes, coronas dentadas, peonzas)
 *   names: rótulos de las estaciones; van en el lienzo de JUEGO, por encima de las fichas
 */
export function paint(L, { fixed: KF, live: KL, top: KT }, { surprise = false } = {}) {
  const k = L.k, tray = L.tray, star = L.cells[L.star];
  const dec = decor(KF, KL, L, surprise), scenes = L.stations.map((st) => stationScene(KF, KL, st, L, KT));
  const fixed = [
    g({ class: 'tb-l-sky' }, table(KF, L)),
    g({ class: 'tb-l-halos' }, [scenes.map((s) => s.fixed), g({ transform: tr(star.x, star.y) }, greatStar(KF, { name: false }).halo)]),
    g({ class: 'tb-l-decor' }, dec.fixed),
    rails(KF, L),
    g({ transform: tr(star.x, star.y), class: 'tb-juguete-podium' }, podium(KF)),
    g({ transform: tr(tray.x, tray.y) }, bowl(KF, tray.r)),
    // de arriba abajo: el canto y el muelle de una casilla nunca tapan a la de debajo
    cellsNode(KF, L, DRAW, (a, b) => a.y - b.y || a.id - b.id),
  ];
  const door = L.door, ca = Math.cos(door.ang), sa = Math.sin(door.ang);
  const gate = gateNode(KL, L, door, `M${f(door.x + ca * 8)} ${f(door.y + sa * 8)}L${f(star.x - ca * 96)} ${f(star.y - sa * 96)}`, L.r.arm + 13 * k);
  // la cinta de la Gran Estrella: debajo o, si pisa una casilla, un poco al lado o encima
  const sun = greatStar(KL, { name: false }), rs = 21 * k, rw = textW('Gran Estrella', rs) + rs * 3.4;
  const fits = ([dx, dy]) => L.cells.reduce((sum, c) => sum + (c.star ? 0 : circleHit(boxAt(star.x + dx, star.y + dy, rw, rs * 1.7), c.x, c.y, c.r * 1.12 + 6)), 0);
  const [rx, ry] = [[0, 112], [0, 124], [-22, 116], [22, 116], [0, -116], [-22, -118], [22, -118], [-40, 120], [40, 120], [0, -98], [0, 100]].reduce((best, p) => (fits(p) < fits(best) - 0.01 ? p : best));
  // primero lo quieto y después lo que se mueve: así el navegador no tiene que partir el lienzo en decenas de capas
  const live = [
    g({ class: 'tb-l-gates' }, gate),
    scenes.map((s) => s.live),
    startSign(KL, L),
    g({ transform: tr(star.x, star.y), class: 'tb-sun' }, [sun.rays, sun.body, ribbon(KL, rx, ry, 'Gran Estrella', '#E08A00', rs, { textFill: '#FFF8DC' })]),
    g({ class: 'tb-l-decor' }, dec.live),
    scenes.map((s) => s.gear),
    wormsNode(KL, L, DRAW),
  ];
  return { fixed, live, names: scenes.map((s) => s.label), loose: surprise ? { loco: loco(KT) } : null };
}

/**
 * El túnel entre dos remolinos: un arco que salta por fuera del circuito, por encima o por debajo (hacia el lado al que
 * caen las dos peonzas), más alto cuanto más lejos están.
 */
export function tunnelD(L, A, B) {
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
  let nx = -(B.y - A.y) / len, ny = (B.x - A.x) / len;
  if (nx * (mx - L.cx) + ny * (my - L.cy) < 0) { nx = -nx; ny = -ny; }
  const bow = Math.min(len * 0.62, (L.vertical ? L.W : L.H) * 0.6);
  return `M${f(A.x)} ${f(A.y)}Q${f(mx + nx * bow)} ${f(my + ny * bow)} ${f(B.x)} ${f(B.y)}`;
}

/**
 * Una casilla suelta con el aspecto de este mapa, para leyendas y botones (la monta cellIconEl()). Cabe en una caja de
 * 112×116 centrada en (0,0). kind: 'planet' | 'station' | 'worm' | 'comet' | 'lumi' | 'star' | 'gate' y, propio de este
 * mapa, 'hub' (el cruce giratorio: por si la leyenda quiere explicarlo).
 * @param {object} K  caja de pinturas del icono   @param {{pack?:object, pair?:string, n?:number}} o  n: emblemas que pide la puerta
 */
export function icon(K, kind, { pack, pair = 'a', n = 6 } = {}) {
  if (kind === 'star' || kind === 'gate') return sharedIcon(K, kind, { n });
  if (kind === 'station') return [padCell(K, pack, 42), padGear(K, 42)];
  if (kind === 'worm') { const w = wormCell(K, pair, 40); return [w.base, w.live, w.badge]; }
  if (kind === 'comet') return g({ transform: 'translate(0 -10)' }, cometCell(K, 37));
  if (kind === 'lumi') return g({ transform: 'translate(-4 9)' }, lumiCell(K, 38));
  if (kind === 'hub') return [turntable(K, 50, 0.8, [-60, 60, 120, -120].map((a) => a * RAD)), C(0, 0, 22, K.vert(WOOD[0], WOOD[2]), stroke(WOOD_INK, 2.6)), P(starD(0, 0, 13, 5.5, 4, 45), '#FFF9E8', stroke(WOOD_INK, 1.8))];
  return planetCell(K, pack, 42);
}

/**
 * Miniatura del mapa para la pantalla de elegir mapa: ligera, sin animaciones y reconocible a 160 px de ancho por su
 * silueta (el ocho de madera con su cruce, la rampa hasta la Gran Estrella y el dado en el otro lazo), no por el color.
 * @param {{size?:number|null, title?:string}} o  size: ancho en px (null = lo dimensiona el CSS)
 */
export function thumb({ size = 160, title = name } = {}) {
  const L = layout({ planets: 6 }), d = defs(), s = root(`0 0 ${L.W} ${L.H}`, { size, title, cls: 'tb-thumb tb-thumb--juguete' });
  const loop = poly(L.track.filter((_, i) => i % 3 === 0), true), star = L.cells[L.star], hub = L.cells[L.start], { x0, y0, x1, y1 } = L.ramp;
  const pads = L.cells.filter((c) => c.anchor);
  s.appendChild(d.el);
  s.appendChild(g(null, [
    R(0, 0, L.W, L.H, 90, '#D9A05B'),
    R(46, 46, L.W - 92, L.H - 92, 56, d.lin(palette.sky.map((c, i) => [i / 2, c]), 0, 0, 1, 1), { stroke: '#6B3F16', 'stroke-width': 12 }),
    P(loop, null, stroke(palette.edge, 132)), P(loop, null, stroke(palette.path, 100)),
    P(loop, null, stroke('#B77A3C', 14, { 'stroke-dasharray': '0.1 60' })),
    P(`M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`, null, stroke('#8A4B00', 112)), P(`M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`, null, stroke(palette.accent, 80)),
    pads.map((c, i) => C(c.x, c.y, 66, THUMB_TONES[i % 3], stroke('#FFFFFF', 14))),
    C(hub.x, hub.y, 78, '#B77A3C', stroke('#6B3F16', 12)), P(starD(hub.x, hub.y, 50, 20, 4, 45), '#FFF9E8'),
    C(star.x, star.y, 140, '#E0336B', stroke('#7A1548', 12)),
    P(starD(star.x, star.y, 132, 70, 12), '#FFB020'),
    C(star.x, star.y, 84, '#FFE066', stroke('#E67E00', 10)),
    P(starD(star.x, star.y - 4, 54, 26, 5), '#FFFBE0'),
    C(L.tray.x, L.tray.y, 104, '#14917A', stroke('#F7DDB0', 26)),
    R(L.tray.x - 46, L.tray.y - 46, 92, 92, 22, '#FFFFFF', { stroke: '#3B2FA8', 'stroke-width': 10 }),
    P(circleD(L.tray.x - 20, L.tray.y - 20, 11) + circleD(L.tray.x + 20, L.tray.y + 20, 11) + circleD(L.tray.x, L.tray.y, 11), '#3B2FA8'),
    R(14, 14, L.W - 28, L.H - 28, 78, null, { stroke: '#6B3F16', 'stroke-width': 14 }),
  ]));
  return s;
}
