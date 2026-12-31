// TriviGalaxia — EL MAPA DE JUEGOS · dónde va cada mundo y adónde lleva cada flecha (docs/MAPA-JUEGOS.md §6). Solo cuentas, sin DOM: tests/unit/mapa-pantalla.test.js.
//
//   placeWorlds(4, 1050, 440)   → { size, foot, height, big, scroll, spots: [{ x, y }] }   (x, y: la esquina del mundo; la caja mide size × (size·ART + foot))
//   nextFrom(rect, rects, 'down') → el índice de la caja a la que lleva la flecha, o -1

/** El dibujo ocupa esta parte del lado en alto; debajo, el rótulo. */
export const ART = 0.88;
const MIN = 100, MAX = 330, BIG = 186, GAP = 12;

/**
 * Los mundos, lo más grandes que quepan: en una fila en zigzag si hay pocos y sitio de sobra, y si no en varias, en camino de ida y vuelta.
 * Si ni así caben con un tamaño decente, el mapa se desplaza. `k`: cuánto más grande de lo normal es la letra. `ribbon`: hay una cinta bajo un rótulo.
 */
export function placeWorlds(n, width, height, { k = 1, ribbon = false } = {}) {
  const footOf = (size) => (size >= BIG ? 62 : 50) * k + (ribbon ? 24 * k : 0);
  /** El lado mayor con ese número de filas. Una sola deja un quinto de alto para el zigzag. */
  const fit = (rows) => {
    const cols = Math.ceil(n / rows), tall = (rows === 1 && n > 2 ? height * 0.8 : height / rows - GAP), wide = (width / cols) * (rows === 1 ? 1 : 0.92);
    const size = Math.min(MAX, wide, (tall - 62 * k - (ribbon ? 24 * k : 0)) / ART);
    return size >= BIG ? { rows, cols, size } : { rows, cols, size: Math.min(BIG - 1, wide, (tall - footOf(0)) / ART) };
  };
  let best = null;
  for (let rows = 1; rows <= n; rows++) { const one = fit(rows); if (!best || one.size > best.size + 4) best = one; }
  const scroll = best.size < MIN;
  if (scroll) {
    const cols = Math.min(n, Math.max(2, Math.floor(width / 190)));
    best = { cols, rows: Math.ceil(n / cols), size: Math.max(MIN, Math.min(176, (width / cols) * 0.9)) };
  }
  const { rows, cols, size } = best, foot = footOf(size), box = size * ART + foot, room = Math.max(0, height - rows * (box + GAP)) / rows;
  const swing = rows === 1 ? Math.min(height - box, box * 0.62) : Math.min(scroll ? 14 : room * 0.6, size * 0.14);
  const lead = scroll ? 14 : rows === 1 ? (height - box - swing) / 2 : Math.max(0, room - swing) / 2;
  const spots = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols), here = Math.min(cols, n - row * cols), col = row % 2 ? here - 1 - (i % cols) : i % cols;
    const odd = here > 1 && col % 2 === 1;
    return { x: (width / here) * (col + 0.5) - size / 2, y: row * (box + GAP + (scroll ? 14 : room)) + lead + (odd ? swing : 0) };
  });
  return { size, foot, height: scroll ? rows * (box + GAP + 14) + 28 : height, big: size >= BIG, scroll, rows, spots };
}

const AXES = { right: [1, 'x'], left: [-1, 'x'], down: [1, 'y'], up: [-1, 'y'] };
/** La caja más cercana hacia ese lado; la que queda justo enfrente gana a la que está en diagonal. */
export function nextFrom(from, rects, way) {
  const [sign, axis] = AXES[way], cross = axis === 'x' ? 'y' : 'x', len = { x: 'width', y: 'height' };
  const mid = (r, a) => r[a] + r[len[a]] / 2;
  let best = -1, mark = Infinity;
  rects.forEach((to, i) => {
    const shared = Math.min(from[cross] + from[len[cross]], to[cross] + to[len[cross]]) - Math.max(from[cross], to[cross]);
    const gap = sign > 0 ? to[axis] - from[axis] - from[len[axis]] : from[axis] - to[axis] - to[len[axis]];
    if (gap < -0.3 * Math.min(from[len[axis]], to[len[axis]])) return;
    const note = Math.max(0, gap) + Math.abs(mid(to, cross) - mid(from, cross)) * 0.35 + (shared > Math.min(from[len[cross]], to[len[cross]]) * 0.2 ? 0 : 500 - Math.min(0, shared));
    if (note < mark) { mark = note; best = i; }
  });
  return best;
}
