// Zonas que no vienen de un atlas (mares, océanos, Europa y Asia dentro de Rusia, franjas de relieve): se decide punto a punto a qué zona
// pertenece cada sitio y de ahí salen los contornos. Como cada frontera se traza una sola vez, las zonas encajan sin pisarse.
import { thin } from './_base.mjs';

/** Máscara de unos trozos cerrados (par-impar), con un punto cada `step` unidades: Uint8Array de cols × rows. */
export function mask(rings, w, h, step = 0.5) {
  const cols = Math.round(w / step), rows = Math.round(h / step), out = new Uint8Array(cols * rows), cross = Array.from({ length: rows }, () => []);
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    if (ay === by) continue;
    const from = Math.max(0, Math.ceil(Math.min(ay, by) / step - 0.5)), to = Math.min(rows - 1, Math.ceil(Math.max(ay, by) / step - 0.5) - 1);
    for (let r = from; r <= to; r += 1) cross[r].push(ax + ((bx - ax) * ((r + 0.5) * step - ay)) / (by - ay));
  }
  cross.forEach((xs, r) => {
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) out.fill(1, r * cols + Math.max(0, Math.min(cols, Math.ceil(xs[k] / step - 0.5))), r * cols + Math.max(0, Math.min(cols, Math.ceil(xs[k + 1] / step - 0.5))));
  });
  return out;
}

/**
 * Contornos de una rejilla de números de zona (0 = nada).
 * @param {ArrayLike<number>} grid cols × rows  @param {{ step?: number, tol?: number, specks?: number }} [o] specks = trozos con menos área que esa, fuera
 * @returns {Map<number, [number, number][][]>} número → trozos cerrados
 */
export function traceZones(grid, cols, rows, { step = 0.5, tol = 0.6, specks = 6 } = {}) {
  const at = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows ? 0 : grid[r * cols + c]), W = cols + 1;
  // Lados entre dos casillas distintas. Vértice = c + r·W; por cada uno, a qué vecinos sale: 1 arriba, 2 derecha, 4 abajo, 8 izquierda.
  const sides = new Uint8Array(W * (rows + 1));
  for (let r = 0; r <= rows; r += 1) for (let c = 0; c <= cols; c += 1) {
    if (r < rows && at(c - 1, r) !== at(c, r)) { sides[c + r * W] |= 4; sides[c + (r + 1) * W] |= 1; }
    if (c < cols && at(c, r - 1) !== at(c, r)) { sides[c + r * W] |= 2; sides[c + 1 + r * W] |= 8; }
  }
  const JUMP = { 1: -W, 2: 1, 4: W, 8: -1 }, BACK = { 1: 4, 2: 8, 4: 1, 8: 2 }, left = new Uint8Array(sides);
  const isNode = (v) => { const s = sides[v]; return s && !(s === 5 || s === 10 || s === 3 || s === 6 || s === 12 || s === 9); };
  const pairOf = (v, dir) => { const c = v % W, r = (v - c) / W; return dir === 1 ? [at(c - 1, r - 1), at(c, r - 1)] : dir === 4 ? [at(c, r), at(c - 1, r)] : dir === 2 ? [at(c, r - 1), at(c, r)] : [at(c - 1, r), at(c - 1, r - 1)]; };
  const arcs = [];
  const walk = (start, dir) => {
    const path = [start], pair = pairOf(start, dir);
    let v = start, go = dir;
    for (;;) {
      left[v] &= ~go; v += JUMP[go]; left[v] &= ~BACK[go]; path.push(v);
      if (v === start || isNode(v)) break;
      go = sides[v] & ~BACK[go];
    }
    arcs.push({ pair, path });
  };
  for (const closed of [false, true]) for (let v = 0; v < sides.length; v += 1) while (left[v] && (closed || isNode(v))) walk(v, left[v] & -left[v]);

  const X = (v) => [(v % W) * step, Math.floor(v / W) * step];
  for (const arc of arcs) {
    const points = arc.path.map(X);
    if (points.length > 4 && arc.path[0] === arc.path.at(-1)) { const half = points.length >> 1; arc.points = [...thin(points.slice(0, half + 1), tol).slice(0, -1), ...thin(points.slice(half), tol)]; } else arc.points = thin(points, tol);
  }
  const zones = new Map();
  for (const label of new Set(arcs.flatMap((arc) => arc.pair))) {
    if (!label) continue;
    const mine = arcs.filter(({ pair }) => pair[0] === label || pair[1] === label).map((arc) => ({ a: arc.path[0], b: arc.path.at(-1), points: arc.points })), ends = new Map();
    for (const arc of mine) for (const v of [arc.a, arc.b]) ends.set(v, [...(ends.get(v) ?? []), arc]);
    const used = new Set(), rings = [];
    for (const first of mine) {
      if (used.has(first)) continue;
      used.add(first);
      let ring = [...first.points], end = first.b;
      while (end !== first.a) {
        const next = ends.get(end).find((arc) => !used.has(arc));
        if (!next) throw new Error('un contorno no se cierra');
        used.add(next);
        ring = ring.concat((next.a === end ? next.points : [...next.points].reverse()).slice(1)); end = next.a === end ? next.b : next.a;
      }
      ring.pop();
      if (ring.length > 2 && Math.abs(areaOf(ring)) >= specks) rings.push(ring);
    }
    zones.set(label, rings.sort((p, q) => Math.abs(areaOf(q)) - Math.abs(areaOf(p))));
  }
  return zones;
}
export const areaOf = (ring) => ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + x * b - a * y; }, 0) / 2;

/**
 * Lo mismo desde una función: labelOf(x, y) da la clave de la zona de ese punto, o ''.
 * @returns {Record<string, [number, number][][]>} clave → trozos
 */
export function traceAreas(w, h, labelOf, { step = 0.5, ...options } = {}) {
  const cols = Math.round(w / step), rows = Math.round(h / step), grid = new Uint8Array(cols * rows), keys = [''];
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const key = labelOf((c + 0.5) * step, (r + 0.5) * step, c, r);
    if (!key) continue;
    let i = keys.indexOf(key);
    if (i < 0) i = keys.push(key) - 1;
    grid[r * cols + c] = i;
  }
  return Object.fromEntries([...traceZones(grid, cols, rows, { step, ...options })].map(([i, rings]) => [keys[i], rings]));
}
