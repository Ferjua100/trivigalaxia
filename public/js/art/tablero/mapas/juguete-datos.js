// TriviGalaxia · «El Gran Viaje» · MAPA «juguete» (Circuito de juguete) · DATOS.
//
// El mapa como datos: un circuito de madera en forma de OCHO. Los dos lazos (15 casillas cada uno) se cruzan en una
// plataforma giratoria que hace de salida; en la punta del lazo de la izquierda está la puerta dorada, de la que sale
// una rampa de 3 casillas hasta la Gran Estrella, que vive dentro de ese lazo. El dado descansa dentro del otro. Dos
// parejas de remolinos (peonzas) llevan de un lazo al otro.
//
//   0                 el cruce (plataforma giratoria): la salida
//   1 … 15            lazo de la derecha, saliendo del cruce hacia arriba y volviendo por abajo (la 8 es su punta)
//   16 … 30           lazo de la izquierda, igual (la 23 es su punta: la puerta dorada)
//   31 … 33           la rampa dorada (tramo final)
//   34                la Gran Estrella
//
// EL CRUCE: quien PASA por él sigue recto, de un lazo al otro, como un tren; quien EMPIEZA su turno en él elige entre
// sus cuatro caminos. No es otra regla: es la común, que mira el `through` de la casilla (reachable(), en ../reglas.js).
//
// Duración: simulada con miles de partidas, dura prácticamente lo mismo que el mapa estelar (las cifras, en
// docs/TABLERO-MAPAS.md, «Cuánto dura una partida»).
//
// Funciones PURAS: ni DOM ni dibujo, y sin más import que ../reglas.js (se cargan en Node tal cual). El día del motor
// este archivo se muda a shared/ con reglas.js. El aspecto de este mapa está en ./juguete.js, que reexporta todo lo de
// aquí. Contrato de datos: docs/TABLERO-MAPAS.md («Interfaz de un mapa»); se comprueba en /dev/tablero-mapas.html.
import { tripPacks, cloneCells, dealPlanets, sampleCurve, labelSpot, boxAt, boxHit, outside, reachable as commonReachable } from '../reglas.js';

export const id = 'juguete';
/** Nombre visible y descripción de una línea (para la pantalla de elegir mapa). */
export const name = 'Circuito de juguete', blurb = 'Un circuito de madera en forma de ocho, con cruce giratorio, muelles y engranajes.', article = 'el';
const TAU = Math.PI * 2;

/** Radios base, en unidades del mapa apaisado: casilla, estación y casilla de la rampa. */
const CELL_R = 40, PAD_R = 61, ARM_R = 36;
/** Tamaño de los planetas de las estaciones (lado de su caja): los de las esquinas y los que van junto al cruce. */
const CORNER_SIZE = 240, NOTCH_SIZE = 226;
/** Casillas de cada lazo, casillas de la rampa y los ids que salen de ahí. */
const LOBE_N = 15, ARM_N = 3, HUB_ID = 0, ARM_ID = 2 * LOBE_N + 1, STAR_ID = ARM_ID + ARM_N, GATE_ID = LOBE_N + 8;
/**
 * Las seis casillas que pueden ser estación y hacia dónde asoma su planeta: las cuatro «esquinas» de los lazos (el
 * planeta va hacia la esquina del mapa) y una a cada lado del cruce (el planeta se mete en el hueco entre los dos
 * lazos, por arriba o por abajo). Con 3 y 4 planetas, las que sobran son casillas especiales y su sitio es de un juguete.
 */
const ANCHORS = { 2: 'notch', 6: 'corner', 10: 'corner', 21: 'corner', 25: 'corner', 29: 'notch' };
/** Qué casillas llevan estación según cuántos planetas se juegan (el orden es el de los planetas de la partida). */
const STATIONS_FOR = { 6: [21, 2, 6, 10, 29, 25], 4: [21, 6, 10, 25], 3: [21, 6, 29] };
/** Lo que pone cada una cuando se queda sin estación. */
const SPARE = { 2: 'comet', 29: 'lumi', 10: 'lumi', 25: 'comet' };
const WORM = { 8: 'a', 22: 'a', 14: 'b', 24: 'b' }, WORM_MATE = { 8: 22, 22: 8, 14: 24, 24: 14 };
const SPECIAL = { 12: 'comet', 19: 'comet', 5: 'lumi', 26: 'lumi' };

/**
 * El mapa: un ocho tumbado (de pie, el mismo mapa transpuesto). Cada lazo reparte su hueco entre las casillas que
 * tiene; las estaciones son más anchas que las demás.
 * @param {{vertical?:boolean, planets?:3|4|6}} o   vertical: el mismo mapa transpuesto, para pantallas de pie
 */
export function layout({ vertical = false, planets = 6 } = {}) {
  const W0 = 1500, H0 = vertical ? 1040 : 1080, k = vertical ? 1.07 : 1;
  const cx0 = 750, cy0 = H0 / 2, A = vertical ? 652 : 642, B = vertical ? 340 : 352, SKEW = 0.7, NS = 1440;
  const r = { cell: CELL_R * k, pad: PAD_R * k, arm: ARM_R * k, hub: 56 * k, k };
  // el ocho: t = 0 es el cruce; de 0 a π, el lazo de la derecha (sale hacia arriba); de π a 2π, el de la izquierda
  const curve = (t) => { const s = Math.sin(t); return [cx0 + A * (SKEW * s + (1 - SKEW) * s ** 3), cy0 - B * Math.sin(2 * t)]; };
  const { S, len, at: atLen } = sampleCurve((u) => curve(u * TAU), NS), half = S[NS / 2][2];
  const stationIds = STATIONS_FOR[planets] ?? STATIONS_FOR[6];
  const rOf = (id) => (stationIds.includes(id) ? r.pad : r.cell);
  // el cruce: quien PASA por él sigue recto (de un lazo al otro); quien EMPIEZA en él elige entre sus cuatro caminos
  const cells = [{ id: HUB_ID, s: 0, hub: true, r: r.cell, next: [1, LOBE_N + 1, LOBE_N, 2 * LOBE_N], through: { [LOBE_N]: LOBE_N + 1, [LOBE_N + 1]: LOBE_N, [2 * LOBE_N]: 1, 1: 2 * LOBE_N } }];
  for (let lobe = 0; lobe < 2; lobe++) {
    const base = lobe * LOBE_N, s0 = lobe * half, tip = (LOBE_N + 1) / 2;
    // cada medio lazo (del cruce a la punta y de la punta al cruce) reparte su hueco por separado: la punta no se mueve
    const spread = (from, to, sA, rA, sB, rB) => {
      const ids = []; for (let i = from; i <= to; i++) ids.push(base + i);
      const gap = (sB - sA - rA - rB - 2 * ids.reduce((sum, id) => sum + rOf(id), 0)) / (ids.length + 1);
      let s = sA + rA;
      for (const id of ids) { s += gap + rOf(id); cells[id] = { id, s, lobe, r: rOf(id), next: [id - base === LOBE_N ? HUB_ID : id + 1, id - base === 1 ? HUB_ID : id - 1] }; s += rOf(id); }
    };
    const sTip = s0 + half / 2, rTip = rOf(base + tip);
    cells[base + tip] = { id: base + tip, s: sTip, lobe, r: rTip, next: [base + tip + 1, base + tip - 1] };
    spread(1, tip - 1, s0, r.hub, sTip, rTip);
    spread(tip + 1, LOBE_N, sTip, rTip, s0 + half, r.hub);
  }
  for (const c of cells) {
    const p = atLen(c.s);
    c.x = p[0]; c.y = p[1];
    if (ANCHORS[c.id]) c.anchor = ANCHORS[c.id];
  }
  // la rampa dorada: de la puerta (la punta del lazo de la izquierda) hacia dentro, hasta la Gran Estrella
  const gate = cells[GATE_ID], d1 = r.cell + r.arm + 34 * k, step = 2 * r.arm + 6 * k;
  for (let i = 0; i < ARM_N; i++) cells.push({ id: ARM_ID + i, x: gate.x + d1 + step * i, y: gate.y, arm: 0, step: i + 1, r: r.arm, next: [i ? ARM_ID + i - 1 : GATE_ID, i === ARM_N - 1 ? STAR_ID : ARM_ID + i + 1] });
  gate.next.push(ARM_ID); gate.gate = 0;
  const star = { id: STAR_ID, x: gate.x + d1 + step * (ARM_N - 1) + r.arm + 118, y: gate.y, star: true, r: 96, next: [STAR_ID - 1] };
  cells.push(star);
  const ramp = { x0: gate.x, y0: gate.y, x1: star.x, y1: star.y };
  const door = { x: gate.x + (r.cell + d1 - r.arm) / 2, y: gate.y, ang: 0, sign: { x: gate.x + d1 + step * 0.5, y: gate.y + r.arm + (vertical ? 64 : 50) * k } };
  const tray = { x: cx0 + A * 0.53, y: cy0, r: 74 * k };
  // el nido de cada ancla: dónde va su planeta (o su juguete, si se queda sin estación). Pegado a la casilla, por el
  // lado que más despejado queda de las demás casillas, del raíl, de la rampa, de la bandeja y del borde del mapa
  const segD = (px, py, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], u = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(px - a[0] - vx * u, py - a[1] - vy * u); };
  const rail = S.filter((_, i) => i % 12 === 0);
  for (const c of cells) {
    if (!c.anchor) continue;
    const size = (c.anchor === 'notch' ? NOTCH_SIZE : CORNER_SIZE) * k, R0 = size * 0.33, D = R0 + r.pad + 7 * k, m = R0 + 34 * k;
    const lobeX = cx0 + (c.lobe ? -1 : 1) * A * 0.5, want = c.anchor === 'notch' ? Math.atan2(c.y - cy0, (cx0 - c.x) * 0.6) : Math.atan2((c.y - cy0) * 1.25, c.x - lobeX);
    let best = null;
    for (let deg = 0; deg < 360; deg += 3) {
      const an = deg * Math.PI / 180;
      let turn = Math.abs(an - want) % TAU; if (turn > Math.PI) turn = TAU - turn;
      if (c.anchor === 'corner' && turn > 1.2) continue;               // los de las esquinas, siempre hacia fuera del lazo
      const x = Math.min(W0 - m, Math.max(m, c.x + Math.cos(an) * D)), y = Math.min(H0 - m, Math.max(m, c.y + Math.sin(an) * D));
      let free = Math.hypot(x - c.x, y - c.y) - D;                       // lo que el borde del mapa lo empuja contra su casilla
      for (const o of cells) if (o !== c) free = Math.min(free, Math.hypot(x - o.x, y - o.y) - (o.star ? 122 : o.r + 5 * k) - R0);
      free = Math.min(free, Math.hypot(x - tray.x, y - tray.y) - tray.r - 12 * k - R0, segD(x, y, [gate.x, gate.y], [star.x, star.y]) - r.arm - 10 * k - R0);
      let side = 1e9; for (const p of rail) side = Math.min(side, Math.hypot(x - p[0], y - p[1]));
      free = Math.min(free, side - r.cell - R0 + 6 * k);
      // la cúpula de una ficha parada en la estación (queda por encima de la casilla) no debe tapar la cara del planeta
      const dome = Math.max(0, R0 * 0.85 + 46 * k - (vertical ? Math.hypot(x - c.x + 52 * k, y - c.y) : Math.hypot(x - c.x, y - c.y + 52 * k)));
      const score = Math.min(free, 26 * k) * 3 - turn * 22 * k - dome * 0.9;
      if (!best || score > best.score) best = { x, y, size, score };
    }
    c.nest = { x: best.x, y: best.y, size };
  }
  const flag = { x: cx0 + 122 * k, y: cy0 + 42 * k };                  // el cartel de «Salida», junto al cruce
  const track = S.filter((_, i) => i % 8 === 0).map((p) => [p[0], p[1]]);
  const pockets = [[gate.x + d1 + step * 1.1, cy0 - 142 * k], [gate.x + d1 + step * 1.05, cy0 + 176 * k]];   // huecos libres a los lados de la rampa
  let W = W0, H = H0, cx = cx0, cy = cy0;
  if (vertical) {
    const sw = (p) => { const t = p[0]; p[0] = p[1]; p[1] = t; }, swo = (o) => { const t = o.x; o.x = o.y; o.y = t; };
    cells.forEach((c) => { swo(c); if (c.nest) swo(c.nest); });
    track.forEach(sw); pockets.forEach(sw); swo(tray); swo(flag); swo(door); swo(door.sign); door.ang = Math.PI / 2 - door.ang;
    [ramp.x0, ramp.y0, ramp.x1, ramp.y1] = [ramp.y0, ramp.x0, ramp.y1, ramp.x1];
    [W, H, cx, cy] = [H0, W0, cy0, cx0];
  }
  return {
    W, H, cx, cy, vertical, planets, cells, r, k,
    start: HUB_ID, star: STAR_ID, gates: [GATE_ID],
    crowd: vertical ? { rows: 2, dy: 74 } : { rows: 2, dx: 66, dy: 24 },      // al empezar, las fichas se juntan en dos filas hacia el lado del dado: la Gran Estrella queda a la vista
    tray,
    track, ramp, door, flag, pockets,                       // propio de este mapa: el trazado del ocho, la rampa, la puerta, el cartel de salida y los huecos junto a la rampa
  };
}

/**
 * Reparte los planetas de la partida por el mapa.
 * @param {object} layout  layout({ planets: packs.length })
 * @param {Array<{id:string,name:string,colors:string[],style:string}>} packs  3, 4 o 6 planetas del manifiesto
 */
export function spec(layout, packs) {
  packs = tripPacks(packs);
  const { k } = layout, cells = cloneCells(layout.cells), stations = [], spares = [];      // sobre una copia: el mismo layout vale para muchas partidas
  for (const c of cells) c.kind = c.star ? 'star' : 'planet';
  const order = STATIONS_FOR[packs.length] ?? STATIONS_FOR[6];
  order.forEach((cid, i) => {
    const c = cells[cid];
    c.kind = 'station'; c.pack = packs[i % packs.length];
    c.planet = { x: c.nest.x, y: c.nest.y, size: c.nest.size };
    if (c.pack.style === 'rings') {      // los anillos son más anchos que el planeta: que no se salgan del tapete
      const mx = c.nest.size * 0.5 + 24 * k, my = c.nest.size * 0.3 + 30 * k;
      c.planet.x = Math.min(layout.W - mx, Math.max(mx, c.planet.x)); c.planet.y = Math.min(layout.H - my, Math.max(my, c.planet.y));
    }
    stations.push(c);
  });
  for (const cid of Object.keys(ANCHORS)) {
    const c = cells[cid];
    if (c.kind === 'station') continue;
    c.kind = SPARE[cid] ?? 'comet';
    spares.push({ cell: c, x: c.nest.x, y: c.nest.y, size: c.nest.size });
  }
  for (const c of cells) {
    if (c.kind !== 'planet') continue;
    if (WORM[c.id]) { c.kind = 'worm'; c.pair = WORM[c.id]; c.mate = WORM_MATE[c.id]; } else if (SPECIAL[c.id]) c.kind = SPECIAL[c.id];
  }
  dealPlanets(cells, packs, 1);
  const out = { ...layout, cells, packs, stations, spares, samples: SAMPLES };
  // lo que las etiquetas de las fichas no deben tapar: el cartel de la puerta y el de la salida
  const sg = layout.door.sign;
  out.signs = [{ x: sg.x, y: sg.y, w: 100 * k, h: 46 * k }, { x: layout.flag.x, y: layout.flag.y, w: 92 * k, h: 34 * k }];
  for (const st of stations) st.label = labelSpot(out, st, labelOpts(out));
  return out;
}
/** Casillas de muestra para la página de desarrollo y las capturas (ver sampleSpots() en ../reglas.js). */
const SAMPLES = { mid: [2, 17, 9, 17, 27, 13], ask: 1, worm: [9, 8], comet: [11, 12], lumi: [4, 5] };
/**
 * A dónde se llega con el dado: la regla común. Lo propio de este mapa lo dice la casilla del cruce en `through`: quien
 * PASA por la plataforma giratoria sigue recto, como un tren; quien EMPIEZA su turno en ella elige entre sus cuatro
 * caminos. Así casi siempre hay dos destinos, como en los demás mapas, y cuatro solo desde el cruce.
 */
export const reachable = commonReachable;
/** Lo que la leyenda y la ayuda explican además de las casillas de siempre (icono: icon(K, kind)). */
export const legend = [{ kind: 'hub', title: 'Cruce', text: 'si empiezas aquí, eliges camino; si pasas, sigues recto' }];
/** Cómo se llama aquí el tramo final. */
export const words = { arm: 'Rampa' };

/** Lo que este mapa añade al buscar sitio para las cintas: más aire con el marco de madera y los carteles sin tapar. */
const labelOpts = (sp) => ({
  more: ({ R0, dy }) => [[-R0 * 1.1, -dy], [R0 * 1.1, -dy]],
  radius: (c) => (c.star ? 118 : c.kind === 'station' ? c.r + 13 * sp.k : c.r) + 4,
  margin: 10 * sp.k,
  extra: (b) => outside(b, sp, 30 * sp.k) * 1.5 + sp.signs.reduce((sum, g) => sum + boxHit(b, boxAt(g.x, g.y, g.w, g.h)) * 0.2, 0),
});
