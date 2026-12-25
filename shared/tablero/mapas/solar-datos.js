// TriviGalaxia · «El Gran Viaje» · MAPA «solar» (Sistema solar) · DATOS.
//
// El mapa como datos: un sistema solar visto en perspectiva, con plataformas que flotan en dos órbitas alrededor de la
// Gran Estrella. La órbita GRANDE (20 casillas) lleva cuatro estaciones, una en cada esquina del mapa; la PEQUEÑA (10)
// lleva las otras dos, una a cada lado. De una a otra se pasa por dos PUENTES DE LUZ de un solo sentido, uno que entra
// y otro que sale, y por dos parejas de remolinos que saltan de órbita. De la órbita pequeña sale la rampa dorada, de
// cuatro casillas, que sube en espiral hasta la Gran Estrella; al otro lado de la estrella descansa el dado.
//
//    0 … 19   órbita grande, en el sentido del reloj (0: la salida, al fondo)
//   20 … 29   órbita pequeña, igual (25: la puerta dorada, delante)
//   30        puente que ENTRA: de la 6 a la 23          31   puente que SALE: de la 28 a la 16
//   32 … 35   la rampa dorada (tramo final)              36   la Gran Estrella
//
// Los puentes van en un solo sentido y desembocan «hacia delante» (como el carril de una autopista: lo dice el `through`
// de la casilla de llegada). Así una tirada da dos o tres destinos justos (y cuatro como mucho con todos los emblemas); las paradas en estaciones suman hasta seis.
//
// La forma está ajustada para que una partida dure parecido a la del mapa estelar. Simulado sin navegador, con miles de
// partidas (3, 4 y 6 planetas; 2, 4 y 6 jugadores): las cifras, en docs/TABLERO-MAPAS.md.
//
// Funciones PURAS: ni DOM ni dibujo, y sin más import que ../reglas.js (se cargan en Node tal cual). Vive en
// shared/ con reglas.js. El aspecto está en public/js/art/tablero/mapas/solar.js, que reexporta todo lo de aquí.
// Contrato de datos: docs/TABLERO-MAPAS.md («Interfaz de un mapa»). Se comprueba en /dev/tablero-mapas.html (checkSpec).
import { tripPacks, cloneCells, dealPlanets, sampleCurve, labelSpot, tokenBox, boxAt, boxHit, circleHit, outside, bodyR, reachable as commonReachable } from '../reglas.js';

export const id = 'solar';
/** Nombre visible y descripción de una línea (para la pantalla de elegir mapa). */
export const name = 'Sistema solar', blurb = 'Plataformas que flotan en dos órbitas alrededor de la Gran Estrella, con puentes de luz.', article = 'el';
/** Cómo se llama aquí el tramo final. */
export const words = { arm: 'Rampa' };
const TAU = Math.PI * 2, RAD = Math.PI / 180;

// ═════════════════════════ La forma: qué casilla es cuál y con cuál se une (igual en apaisado y de pie) ═════════════════════════
export const OUTER_N = 20, INNER_N = 10;
const I0 = OUTER_N;
/** Los puentes de luz: una casilla cada uno, en un solo sentido (de `from` a `to`). */
const BRIDGES = [{ id: 30, from: 6, to: 23 }, { id: 31, from: 28, to: 16 }];
export const START_ID = 0, GATE_ID = 25, ARM_IDS = [32, 33, 34, 35], STAR_ID = 36;
/** Las seis anclas, en el sentido del reloj: cuatro en la órbita grande (las esquinas) y dos en la pequeña (los lados). Y cuáles llevan
 *  estación según los planetas: siempre dos en la pequeña, la que gira, para que su sorpresa sirva también con 3 y con 4 emblemas. */
const ANCHORS = [3, 22, 7, 13, 27, 17];
export const STATIONS_FOR = { 6: [0, 1, 2, 3, 4, 5], 4: [0, 1, 3, 4], 3: [1, 3, 4] };
/** Remolinos: las dos parejas saltan de una órbita a la otra, delante del todo y al fondo. */
const WORM = { 9: ['a', 24], 24: ['a', 9], 19: ['b', 20], 20: ['b', 19] };
const SPECIAL = { 1: 'comet', 11: 'comet', 29: 'comet', 5: 'lumi', 15: 'lumi' };
const SPARE = ['comet', 'lumi', 'comet'];      // lo que ponen las anclas que se quedan sin estación

// ═════════════════════════ El encaje: dónde cae cada cosa en apaisado y de pie ═════════════════════════
// out / inn: semiejes de las dos órbitas (centro en cx, oy) · turn: dónde cae la primera casilla, en grados desde el
// fondo y en el sentido del reloj · sun: la Gran Estrella [x, y, escala], tray: la bandeja del dado [x, y, radio] y
// arm: las casillas de la rampa, todo respecto al centro de las órbitas
const GEO = {
  h: { W: 1500, H: 1080, k: 1, cx: 750, oy: 552, turn: 18, out: [634, 396], inn: [376, 220], sun: [16, -40, 0.84], tray: [206, 34, 60], arm: [[-124, 92], [-208, 64], [-232, -20], [-160, -76]] },
  // de pie, el sistema entero gira un cuarto de vuelta: las estaciones de la órbita pequeña quedan arriba y abajo
  // (donde hay sitio para sus planetas), y la rampa y el dado, uno debajo y otro encima de la Gran Estrella
  v: { W: 1040, H: 1500, k: 1.03, cx: 520, oy: 742, turn: -72, out: [430, 630], inn: [230, 376], sun: [-4, -42, 0.86], tray: [0, -226, 60], arm: [[102, 118], [66, 202], [-26, 206], [-72, 124]] },
};
/** Radios base: casilla, estación, casilla de puente y de rampa (los de la órbita crecen de atrás adelante). */
export const CELL_R = 45.5, PAD_R = 60.5, BRIDGE_R = 38, ARM_R = 36;
const DEPTH = [0.92, 1.1];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Lo cerca que está de quien mira algo a la altura `y` (0 = al fondo de la órbita grande, 1 = delante del todo). */
export const nearOf = (L, y) => clamp((y - (L.orbit.y - L.orbit.out[1])) / (2 * L.orbit.out[1]), 0, 1);

/**
 * Reparte N casillas por una elipse, en el sentido del reloj. La primera cae en el ángulo `turn` (0 = lo más alto) y
 * las demás reparten el hueco por igual. El radio de cada una depende de su altura (lo de delante, mayor), así que
 * hacen falta unas vueltas para que encaje.
 */
function ring(cx, oy, a, b, N, radius, turn) {
  const { len, at } = sampleCurve((u) => { const t = turn + u * TAU; return [cx + a * Math.sin(t), oy - b * Math.cos(t)]; }, 720);
  let pos = Array.from({ length: N }, (_, i) => i / N * len), rs = [];
  for (let it = 0; it < 10; it++) {
    rs = pos.map((s, i) => radius(i, at(s)[1]));
    const gap = (len - 2 * rs.reduce((x, y) => x + y, 0)) / N;
    for (let i = 1; i < N; i++) pos[i] = pos[i - 1] + rs[i - 1] + gap + rs[i];
  }
  return pos.map((s, i) => { const p = at(s); return { x: p[0], y: p[1], r: rs[i] }; });
}

/**
 * El mapa: dos órbitas (elipses) con la Gran Estrella en medio, dos puentes y una rampa. Las casillas caen siempre en el
 * mismo sitio, se juegue con 3, 4 o 6 planetas: las anclas guardan el hueco de una estación aunque no la lleven.
 * @param {{vertical?:boolean, planets?:3|4|6}} o   vertical: el mismo mapa encajado en una pantalla de pie
 */
export function layout({ vertical = false, planets = 6 } = {}) {
  const G = vertical ? GEO.v : GEO.h, { W, H, k, cx, oy } = G, orbit = { x: cx, y: oy, out: G.out, inn: G.inn };
  const depth = (y) => DEPTH[0] + (DEPTH[1] - DEPTH[0]) * nearOf({ orbit }, y);
  const stationIds = (STATIONS_FOR[planets] ?? STATIONS_FOR[6]).map((a) => ANCHORS[a]);
  const cells = [], put = (cid, p, more) => { const a = ANCHORS.indexOf(cid), st = stationIds.includes(cid); cells.push({ id: cid, x: p.x, y: p.y, r: (st ? PAD_R : CELL_R) * k * depth(p.y), ...more, ...(a >= 0 ? { anchor: a, station: st } : null) }); };
  const room = (first) => (i, y) => (ANCHORS.includes(first + i) ? PAD_R : CELL_R) * k * depth(y);
  ring(cx, oy, ...G.out, OUTER_N, room(0), G.turn * RAD).forEach((p, i) => put(i, p, { orbit: 0, zone: 'órbita grande', next: [(i + 1) % OUTER_N, (i + OUTER_N - 1) % OUTER_N] }));
  ring(cx, oy, ...G.inn, INNER_N, room(I0), G.turn * RAD).forEach((p, j) => put(I0 + j, p, { orbit: 1, zone: 'órbita pequeña', next: [I0 + (j + 1) % INNER_N, I0 + (j + INNER_N - 1) % INNER_N] }));
  for (const b of BRIDGES) {
    const A = cells[b.from], B = cells[b.to], d = Math.hypot(B.x - A.x, B.y - A.y), u = (A.r + (d - A.r - B.r) / 2) / d;      // en medio del hueco que dejan las dos orillas
    cells.push({ id: b.id, x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u, r: BRIDGE_R * k, bridge: true, oneway: true, via: 'por el puente', zone: 'el puente de luz', next: [b.to] });
    A.next.push(b.id);
    B.through = { ...B.through, [b.id]: B.next[0] };        // al salir del puente se sigue hacia delante
  }
  // la rampa dorada: de la puerta a la Gran Estrella
  G.arm.forEach(([dx, dy], n) => cells.push({ id: ARM_IDS[n], x: cx + dx, y: oy + dy, r: ARM_R * k, arm: 0, step: n + 1, next: [n === G.arm.length - 1 ? STAR_ID : ARM_IDS[n + 1], n ? ARM_IDS[n - 1] : GATE_ID] }));
  cells[GATE_ID].next.push(ARM_IDS[0]); cells[GATE_ID].gate = 0;
  const star = { id: STAR_ID, x: cx + G.sun[0], y: oy + G.sun[1], star: true, r: 100 * G.sun[2], next: [ARM_IDS[ARM_IDS.length - 1]] };
  cells.push(star);

  const tray = { x: cx + G.tray[0], y: oy + G.tray[1], r: G.tray[2] * k, s: 0.88 * k };
  // la puerta: entre la casilla de la órbita y la primera de la rampa; su cartel, en el hueco despejado más cercano, donde
  // tampoco lo tape la ficha de quien esté en la puerta, en sus vecinas o empezando la rampa
  const g0 = cells[GATE_ID], a1 = cells[ARM_IDS[0]], dg = Math.hypot(a1.x - g0.x, a1.y - g0.y), ux = (a1.x - g0.x) / dg, uy = (a1.y - g0.y) / dg, dm = (g0.r + dg - a1.r) / 2;
  const door = { x: g0.x + ux * dm, y: g0.y + uy * dm, ang: Math.atan2(uy, ux), hw: (ARM_R + 9) * k };
  const sw = 96 * k, sh = 44 * k, domes = [GATE_ID, GATE_ID - 1, GATE_ID + 1, ...ARM_IDS.slice(0, 2)].map((cid) => tokenBox(cells[cid], k));
  let best = null;
  for (let gx = -240; gx <= 240; gx += 6) for (let gy = -240; gy <= 240; gy += 6) {
    const x = door.x + gx * k, y = door.y + gy * k, b = boxAt(x, y, sw + 12 * k, sh + 12 * k);
    let cost = Math.hypot(gx, gy) + circleHit(b, tray.x, tray.y, tray.r + 6 * k) * 40 + circleHit(b, door.x, door.y, door.hw + 14 * k) * 20 + outside(b, { W, H }) * 40;
    for (const c of cells) cost += circleHit(b, c.x, c.y, c.star ? 118 * G.sun[2] : c.r + 2) * 30;
    for (const t of domes) cost += boxHit(b, t) * 0.02;
    if (!best || cost < best.cost) best = { x, y, cost };
  }
  door.sign = { x: best.x, y: best.y, w: sw, h: sh };
  return {
    W, H, cx: star.x, cy: star.y, vertical, planets, cells, k,
    r: { cell: CELL_R * k * DEPTH[0], pad: PAD_R * k * DEPTH[0], arm: ARM_R * k, k },
    start: START_ID, star: STAR_ID, gates: [GATE_ID],
    tray, crowd: { rows: 2 },
    // propio de este mapa: el plano de las órbitas, la escala de la Gran Estrella, la puerta y los puentes
    orbit, sun: G.sun[2], door, bridges: BRIDGES,
  };
}

/**
 * Reparte los planetas de la partida por el mapa.
 * @param {object} layout  layout({ planets: packs.length })
 * @param {Array<{id:string,name:string,colors:string[],style:string}>} packs  3, 4 o 6 planetas del manifiesto
 */
export function spec(layout, packs) {
  packs = tripPacks(packs);
  const cells = cloneCells(layout.cells), stations = [], spares = [], k = layout.k;      // sobre una copia: el mismo layout vale para muchas partidas
  for (const c of cells) c.kind = c.star ? 'star' : 'planet';
  const order = STATIONS_FOR[packs.length] ?? STATIONS_FOR[6];
  order.forEach((a, n) => { const c = cells[ANCHORS[a]]; c.kind = 'station'; c.pack = packs[n % packs.length]; stations.push(c); });
  let sp = 0;
  for (const a of ANCHORS) { const c = cells[a]; if (c.kind !== 'station') { c.kind = SPARE[sp++ % SPARE.length]; spares.push({ cell: c }); } }
  for (const c of cells) {
    if (c.kind !== 'planet') continue;
    if (WORM[c.id]) { c.kind = 'worm'; [c.pair, c.mate] = WORM[c.id]; } else if (SPECIAL[c.id]) c.kind = SPECIAL[c.id];
  }
  dealPlanets(cells, packs);
  const out = { ...layout, cells, packs, stations, spares, samples: SAMPLES };
  const taken = [], sign = boxAt(layout.door.sign.x, layout.door.sign.y, layout.door.sign.w, layout.door.sign.h);
  for (const c of [...stations].sort((p, q) => p.orbit - q.orbit || p.y - q.y)) { c.planet = planetSpot(out, c, taken, bodyR(c.pack, 1) / 0.33); taken.push(c.planet); }
  for (const s of spares) { Object.assign(s, planetSpot(out, s.cell, taken, 0.9)); taken.push(s); }
  for (const st of stations) st.label = labelSpot(out, st, {
    more: ({ R0, h, dy, side }) => { const far = R0 + h * 0.5 + 6 * k; return [[-side, -R0 * 0.66], [side, -R0 * 0.66], [-side * 1.25, R0 * 0.2], [side * 1.25, R0 * 0.2], [0, far], [0, -far], [-R0 * 0.8, far], [R0 * 0.8, far], [-R0 * 0.8, -far], [R0 * 0.8, -far], [-side * 1.5, R0 * 0.5], [side * 1.5, R0 * 0.5], [-R0 * 1.1, -dy], [R0 * 1.1, -dy], ...[-0.4, 0.4, -0.55, 0.55, -1, 1].flatMap((u) => [far, far + 16 * k, -far, -far - 16 * k, dy * 0.8, -dy * 0.9].map((v) => [R0 * u, v]))]; },
    radius: (c) => (c.star ? 112 * layout.sun : c.r) + 2,
    extra: (b) => boxHit(b, sign) * 0.2 + stations.reduce((sum, s) => sum + boxHit(b, tokenBox(s, k)) * 0.012, 0),
  });
  // lo que las etiquetas de las fichas no deben tapar: el cartel de la puerta
  out.signs = [{ ...layout.door.sign }];
  return out;
}
/** Casillas de muestra para la página de desarrollo y las capturas (ver sampleSpots() en ../reglas.js). */
const SAMPLES = { mid: [0, 28, 8, 28, 12, 4], ask: 2, worm: [10, 9], comet: [0, 1], lumi: [4, 5] };
/** A dónde se llega con el dado: la regla común (los puentes lo dicen con `oneway` y `through`). */
export const reachable = commonReachable;
/** Lo que la leyenda y la ayuda explican además de las casillas de siempre (icono: icon(K, kind)). */
export const legend = [{ kind: 'bridge', title: 'Puente de luz', text: 'pasas a la otra órbita; solo va hacia un lado' }];

/**
 * Dónde va el planeta grande de un ancla: por fuera de su órbita, pegado a su plataforma y sin quedar detrás de la ficha
 * que se pose en ella. Los del fondo son algo más pequeños que los de delante. Si no cabe (borde del mapa, otra casilla,
 * otro planeta), gira un poco, se aleja o encoge.
 * @returns {{x:number, y:number, size:number}}
 */
function planetSpot(L, c, taken, fat = 1) {
  const { k, orbit: o } = L, nx0 = (c.x - o.x) / o.out[0] ** 2, ny0 = (c.y - o.y) / o.out[1] ** 2, a0 = Math.atan2(ny0, nx0), dome = tokenBox(c, k);
  const base = ((c.orbit ? 204 : 218) + 44 * nearOf(L, c.y)) * k;
  let best = null;
  for (const sc of [1, 0.94, 0.88, 0.82, 0.76, 0.7]) for (const rot of [0, 10, -10, 20, -20, 32, -32, 45, -45, 60, -60, 75, -75]) for (const ov of [9, 0, -14, -30]) {
    const size = base * sc, R = size * 0.33, an = a0 + rot * RAD, d = R + c.r - ov * k + (fat < 0.95 ? R * 0.34 * Math.abs(Math.cos(an)) : 0), x = c.x + Math.cos(an) * d, y = c.y + Math.sin(an) * d;      // los de anillo, de lado, un poco más lejos: su anillo no tapa el muelle
    // el dibujo del planeta: su cuerpo (los de anillo son más anchos que altos)
    const b = boxAt(x, y, R * 2 * (fat < 0.95 ? 1.46 : 1), R * 2 * (fat < 0.95 ? 0.9 : 1));
    let cost = (1 - sc) * 420 + Math.abs(rot) * 0.8 + (9 - ov) * 0.6 + outside(b, L, 10 * k) * 60 + circleHit(dome, x, y, R * 0.72) * 3;
    for (const q of L.cells) if (q !== c) cost += Math.max(0, R + (q.star ? 118 * L.sun : q.r) + 5 * k - Math.hypot(q.x - x, q.y - y)) * 14;
    for (const t of taken) cost += Math.max(0, R + t.size * 0.33 + 16 * k - Math.hypot(t.x - x, t.y - y)) * 14;
    if (!best || cost < best.cost - 1e-6) best = { x, y, size, cost };
  }
  return { x: best.x, y: best.y, size: best.size };
}
