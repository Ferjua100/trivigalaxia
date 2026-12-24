// TriviGalaxia · «El Gran Viaje» · MAPA ESTELAR (id «estelar») · DATOS.
//
// El mapa como datos: un sendero cerrado de 32 casillas que ondula alrededor del centro, dos pasarelas en espiral de 5
// casillas hasta la Gran Estrella, dos parejas de remolinos, cometas y casillas de Lumi.
// Funciones PURAS: ni DOM ni dibujo, y sin más import que ../reglas.js (se pueden cargar en Node tal cual). El día del
// motor este archivo se muda a shared/ con reglas.js para que el servidor diga a dónde se puede ir.
// El aspecto de este mapa está en ./estelar.js, que reexporta todo lo de aquí. Contrato: docs/TABLERO-MAPAS.md.
import { tripPacks, cloneCells, dealPlanets, sampleCurve, labelSpot, reachable as commonReachable } from '../reglas.js';

export const id = 'estelar';
/** Nombre visible y descripción de una línea (para la pantalla de elegir mapa). */
export const name = 'Mapa estelar', blurb = 'Un sendero entre nebulosas con pasarelas doradas hasta la Gran Estrella.', article = 'el';
const TAU = Math.PI * 2, RAD = Math.PI / 180;

/** Radios base, en unidades del mapa apaisado: casilla, estación y casilla de pasarela. */
export const CELL_R = 40, PAD_R = 61, ARM_R = 36;
export const LOOP_N = 32, ARM_N = 5, STAR_ID = LOOP_N + ARM_N * 2;
/** Casilla de salida (la puerta de arriba) y las dos puertas de las pasarelas. */
export const START_ID = 24, GATE_TOP = 24, GATE_BOTTOM = 8;
const ANCHOR_T = [0, 1, 3, 4, 5, 7], GAPS = [3, 7, 3, 3, 7, 3];
/** Qué anclas llevan estación según cuántos planetas se juegan (0 = punta derecha, y siguen en el sentido del reloj). */
const STATIONS_FOR = { 6: [5, 0, 1, 2, 3, 4], 4: [5, 1, 2, 4], 3: [5, 1, 3] };
const WORM = { 22: 'a', 10: 'a', 26: 'b', 6: 'b' }, WORM_MATE = { 22: 10, 10: 22, 26: 6, 6: 26 };
const SPECIAL = { 2: 'comet', 18: 'comet', 14: 'lumi', 30: 'lumi' };
const SPARE = ['comet', 'lumi', 'comet'];      // lo que ponen las anclas que se quedan sin estación

/**
 * El mapa: un sendero cerrado de 32 casillas que ondula alrededor del centro (cuatro salientes y cuatro entrantes,
 * donde se asoman los planetas) y dos pasarelas en espiral de 5 casillas que acaban en la Gran Estrella.
 * Las estaciones son más anchas que las casillas: cada tramo reparte su hueco entre las que tiene.
 * @param {{vertical?:boolean, planets?:3|4|6}} o   vertical: el mismo mapa transpuesto, para pantallas de pie
 */
export function layout({ vertical = false, planets = 6 } = {}) {
  let W = 1500, H = vertical ? 1040 : 1080, cx = 750, cy = vertical ? 524 : 552;
  const k = vertical ? 1.07 : 1, RX = vertical ? 578 : 572, RY = vertical ? 372 : 392, AMP = 0.15, NS = 960;
  const r = { cell: CELL_R * k, pad: PAD_R * k, arm: ARM_R * k, k };
  const raw = (t) => { const w = Math.cos(4 * t), q = 1 + AMP * w - 0.125 * Math.max(0, w) ** 2 * Math.sin(t) ** 2 + 0.012 * Math.sin(3 * t + 0.6); return [cx + RX * Math.cos(t) * q, cy + RY * Math.sin(t) * q]; };
  const { S, len: L, at: atLen } = sampleCurve((u) => raw(u * TAU), NS);
  const lenAt = (t) => S[Math.round(t / TAU * NS)][2];
  const stationAnchors = STATIONS_FOR[planets] ?? STATIONS_FOR[6];
  const rOf = (a) => (stationAnchors.includes(a) ? r.pad : r.cell);
  const cells = [];
  ANCHOR_T.forEach((tk, a) => {
    const s0 = lenAt(tk * Math.PI / 4), s1 = a < 5 ? lenAt(ANCHOR_T[a + 1] * Math.PI / 4) : L, n = GAPS[a];
    const rA = rOf(a), rB = rOf((a + 1) % 6), gap = (s1 - s0 - rA - rB - 2 * r.cell * n) / (n + 1);
    cells.push({ s: s0, anchor: a, inside: a === 0 || a === 3, station: stationAnchors.includes(a) });
    for (let i = 1; i <= n; i++) cells.push({ s: s0 + rA + gap * i + r.cell * (2 * i - 1) });
  });
  cells.forEach((c, i) => {
    const p = atLen(c.s), q = atLen(c.s + 6);
    Object.assign(c, { id: i, x: p[0], y: p[1], ang: Math.atan2(q[1] - p[1], q[0] - p[0]), loop: true, r: c.station ? r.pad : r.cell, next: [(i + 1) % LOOP_N, (i + LOOP_N - 1) % LOOP_N] });
  });

  // pasarelas: de la puerta dorada (arriba / abajo) a la Gran Estrella, girando las dos en el mismo sentido
  const SWEEP = 122 * RAD, R1 = 176, arms = [];
  [GATE_TOP, GATE_BOTTOM].forEach((gate, n) => {
    const G0 = cells[gate], r0 = Math.hypot(G0.x - cx, G0.y - cy), a0 = Math.atan2(G0.y - cy, G0.x - cx);
    const at = (u) => { const e = 1 - (1 - u) ** 2, rr = r0 + (R1 - r0) * e, a = a0 + SWEEP * u ** 1.45; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
    const pts = []; let La = 0;
    for (let i = 0; i <= 240; i++) { const p = at(i / 240); if (i) La += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); pts.push([p[0], p[1], La]); }
    const s0 = r.cell + r.arm + 34 * k;                   // deja sitio a la puerta entre el sendero y la primera casilla
    for (let i = 1; i <= ARM_N; i++) {
      const s = s0 + (La - s0) * (i - 1) / (ARM_N - 1), j = pts.findIndex((p) => p[2] >= s - 1e-6), id = LOOP_N + n * ARM_N + i - 1;
      cells.push({ id, x: pts[j][0], y: pts[j][1], arm: n, step: i, r: r.arm, next: [i === 1 ? gate : id - 1, i === ARM_N ? STAR_ID : id + 1] });
    }
    cells[gate].next.push(LOOP_N + n * ARM_N);
    cells[gate].gate = n;
    const jg = pts.findIndex((p) => p[2] >= (r.cell + s0 - r.arm) / 2 + 2), pg = pts[jg], pg2 = pts[jg + 4];
    // sitios posibles para el cartel del candado: junto a la puerta o junto al primer tramo de la pasarela, a un lado o al otro
    const signs = [];
    for (const s of [pg[2], s0 + (La - s0) / (ARM_N - 1) * 0.5, s0 + (La - s0) / (ARM_N - 1) * 1.5]) {
      const j = pts.findIndex((p) => p[2] >= s), a = pts[j], b = pts[Math.min(240, j + 4)], an = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (const sg of [1, -1]) signs.push({ x: a[0] - Math.sin(an) * (r.arm + 64 * k) * sg, y: a[1] + Math.cos(an) * (r.arm + 64 * k) * sg, far: signs.length >> 1 });
    }
    arms.push({ pts: pts.filter((_, i) => i % 6 === 0).map((p) => [p[0], p[1]]), gate, door: { x: pg[0], y: pg[1], ang: Math.atan2(pg2[1] - pg[1], pg2[0] - pg[0]), signs } });
  });
  cells.push({ id: STAR_ID, x: cx, y: cy, star: true, r: 96, next: [LOOP_N + ARM_N - 1, LOOP_N + ARM_N * 2 - 1] });

  // el cartel del candado va fuera del camino: en el sitio más despejado (lejos de las casillas, la bandeja del dado y la Gran Estrella)
  for (const a of arms) {
    const free = (p) => Math.min(Math.hypot(606 - p.x, 322 * H / 1080 - p.y) - 150 * k, ...cells.map((c) => Math.hypot(c.x - p.x, c.y - p.y) - c.r - (c.star ? 70 : c.loop ? 34 * k : 0))) - p.far * 14 * k;
    a.door.sign = a.door.signs.reduce((best, p) => (free(p) > free(best) ? p : best));
    delete a.door.signs;
  }
  const loopPts = S.filter((_, i) => i % 8 === 0).map((p) => [p[0], p[1]]);
  const H0 = H;
  if (vertical) {
    const sw = (p) => { const t = p[0]; p[0] = p[1]; p[1] = t; };
    cells.forEach((c) => { const t = c.x; c.x = c.y; c.y = t; if (c.ang != null) c.ang = Math.PI / 2 - c.ang; });
    loopPts.forEach(sw); arms.forEach((a) => { a.pts.forEach(sw); const t = a.door.x; a.door.x = a.door.y; a.door.y = t; a.door.ang = Math.PI / 2 - a.door.ang; const s = a.door.sign; [s.x, s.y] = [s.y, s.x]; });
    [W, H, cx, cy] = [H, W, cy, cx];
  }
  const [tx, ty] = vertical ? [322 * H0 / 1080, 606] : [606, 322];
  return {
    W, H, cx, cy, vertical, planets, cells, r, k,
    start: START_ID, star: STAR_ID, gates: [GATE_TOP, GATE_BOTTOM],
    tray: { x: tx, y: ty, r: 74 * k },                     // la bandeja del dado
    loopPts, arms,                                         // propio de este mapa: el trazado del sendero y de las pasarelas
  };
}

/**
 * Reparte los planetas de la partida por el mapa.
 * @param {object} layout  layout({ planets: packs.length })
 * @param {Array<{id:string,name:string,colors:string[],style:string}>} packs  3, 4 o 6 planetas del manifiesto
 */
export function spec(layout, packs) {
  packs = tripPacks(packs);
  const { cx, cy, r } = layout, cells = cloneCells(layout.cells), stations = [], spares = [];      // sobre una copia: el mismo layout vale para muchas partidas
  for (const c of cells) c.kind = c.star ? 'star' : 'planet';
  let si = 0, sp = 0;
  const order = STATIONS_FOR[packs.length] ?? STATIONS_FOR[6];
  const spot = (c, size) => {   // dónde va el planeta (o el paraje) de un ancla: hacia fuera en las esquinas, hacia dentro en las puntas
    const dx = c.x - cx, dy = c.y - cy, m = Math.hypot(dx, dy), sg = c.inside ? -1 : 1, D = size * 0.33 + c.r - (c.inside ? 2 : 8) * r.k;
    return { x: c.x + sg * dx / m * D, y: c.y + sg * dy / m * D, size };
  };
  for (const a of order) {
    const c = cells.find((x) => x.anchor === a), pack = packs[si++ % packs.length];
    c.kind = 'station'; c.pack = pack;
    c.planet = spot(c, (c.inside ? 232 : 262) * r.k);
    stations.push(c);
  }
  for (const c of cells) {
    if (c.anchor == null || c.kind === 'station') continue;
    c.kind = SPARE[sp++ % SPARE.length];
    spares.push({ cell: c, ...spot({ ...c, r: r.pad }, 240 * r.k) });
  }
  for (const c of cells) {
    if (c.kind !== 'planet') continue;
    if (WORM[c.id]) { c.kind = 'worm'; c.pair = WORM[c.id]; c.mate = WORM_MATE[c.id]; } else if (SPECIAL[c.id]) c.kind = SPECIAL[c.id];
  }
  dealPlanets(cells, packs);
  const spec = { ...layout, cells, packs, stations, spares, samples: SAMPLES };
  for (const st of stations) st.label = labelSpot(spec, st, { weight: 1.4 });
  // lo que las etiquetas de las fichas no deben tapar: los carteles de las dos puertas
  spec.signs = layout.arms.map((a) => ({ x: a.door.sign.x, y: a.door.sign.y, w: 100 * r.k, h: 46 * r.k }));
  return spec;
}
/** Casillas de muestra para la página de desarrollo y las capturas (ver sampleSpots() en ../reglas.js). */
const SAMPLES = { mid: [24, 27, 13, 27, 19, 3], ask: 25, worm: [23, 22], comet: [3, 2], lumi: [29, 30] };
/** A dónde se llega con el dado: este mapa usa la regla común tal cual. */
export const reachable = commonReachable;
