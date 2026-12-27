// Clásicos · DIBUJA Y ADIVINA: rellenar con el cubo, y que salga IGUAL en todos los aparatos (docs/DIBUJA.md).
//
// Por la red solo viaja dónde se ha tocado y con qué color. Mirar los píxeles de la pantalla no sirve: cada aparato suaviza los bordes a su manera y a uno
// se le saldría el color por donde a otro no. Así que cada cual lleva la cuenta en un MAPA propio de 800 × 600 casillas sin suavizar, hecho desde los datos
// y solo con sumas, productos, divisiones y raíces, que dan lo mismo en todos los navegadores (nada de seno, hypot ni potencias).
//
// Los huecos: con 6 años casi ningún redondel se cierra del todo. Una rendija de hasta 2 × GAP cuenta como cerrada: el color se para en medio de ella.
// En un dibujo pequeñito se cierran rendijas más pequeñas: nunca más anchas que el propio dibujo.
//
//   createMap()              una casilla por punto de la lámina: 0 papel, o color + 1
//   stain(map, op)           pasa una orden al mapa: un trazo, la goma o un relleno ya calculado
//   leaked(op)               ¿un relleno ya calculado se ha salido por un hueco?
//   pour(map, op, paper)     calcula un relleno y lo cuelga de su orden: op.runs, qué casillas, y op.loops, su contorno para pintarlo. Una vez por orden y aparato
import { ERASER, SHEET, widthOf } from './tinta.js';

const W = SHEET.w, H = SHEET.h, N = W * H;
export const GAP = 10;

export const createMap = () => new Uint8Array(N);

/* ═════════ los trazos ═════════ */

/** Un tramo recto con las puntas redondas: las casillas cuyo centro cae dentro. */
function capsule(cells, ax, ay, bx, by, r, color) {
  const top = Math.max(0, Math.ceil(Math.min(ay, by) - r - 0.5)), bottom = Math.min(H - 1, Math.floor(Math.max(ay, by) + r - 0.5));
  const dx = bx - ax, dy = by - ay, long = Math.sqrt(dx * dx + dy * dy), nx = long ? (-dy / long) * r : 0, ny = long ? (dx / long) * r : 0;
  // las cuatro esquinas de la franja entre los dos redondeles
  const x1 = ax + nx, y1 = ay + ny, x2 = bx + nx, y2 = by + ny, x3 = bx - nx, y3 = by - ny, x4 = ax - nx, y4 = ay - ny;
  for (let y = top; y <= bottom; y += 1) {
    const cy = y + 0.5;
    let left = Infinity, right = -Infinity, t = cy - ay, s = r * r - t * t;
    if (s >= 0) { s = Math.sqrt(s); left = ax - s; right = ax + s; }
    t = cy - by; s = r * r - t * t;
    if (s >= 0) { s = Math.sqrt(s); if (bx - s < left) left = bx - s; if (bx + s > right) right = bx + s; }
    if (long) {
      if ((y1 <= cy) !== (y2 <= cy)) { t = x1 + ((cy - y1) * (x2 - x1)) / (y2 - y1); if (t < left) left = t; if (t > right) right = t; }
      if ((y2 <= cy) !== (y3 <= cy)) { t = x2 + ((cy - y2) * (x3 - x2)) / (y3 - y2); if (t < left) left = t; if (t > right) right = t; }
      if ((y3 <= cy) !== (y4 <= cy)) { t = x3 + ((cy - y3) * (x4 - x3)) / (y4 - y3); if (t < left) left = t; if (t > right) right = t; }
      if ((y4 <= cy) !== (y1 <= cy)) { t = x4 + ((cy - y4) * (x1 - x4)) / (y1 - y4); if (t < left) left = t; if (t > right) right = t; }
    }
    const from = Math.max(0, Math.ceil(left - 0.5)), to = Math.min(W - 1, Math.floor(right - 0.5));
    for (let i = y * W + from, end = y * W + to; i <= end; i += 1) cells[i] = color;
  }
}
/** El trazo, con la MISMA curva que se pinta: de medio en medio, y cada punto tira de ella (pintor.js). */
function stroke(cells, op) {
  const { pts } = op, n = pts.length, r = widthOf(op) / 2, color = op.c === ERASER ? 0 : op.c + 1;
  let ax = pts[0], ay = pts[1];
  capsule(cells, ax, ay, ax, ay, r, color);
  for (let i = 2; i < n; i += 2) {
    const px = pts[i], py = pts[i + 1], cx = pts[i - 2], cy = pts[i - 1], mx = (cx + px) / 2, my = (cy + py) / 2;
    if (i === 2) capsule(cells, ax, ay, mx, my, r, color);
    else {
      const bend = Math.abs(ax - 2 * cx + mx) + Math.abs(ay - 2 * cy + my), steps = Math.max(1, Math.ceil(Math.sqrt(bend)));
      let fx = ax, fy = ay;
      for (let k = 1; k <= steps; k += 1) {
        const t = k / steps, u = 1 - t, x = u * u * ax + 2 * u * t * cx + t * t * mx, y = u * u * ay + 2 * u * t * cy + t * t * my;
        capsule(cells, fx, fy, x, y, r, color);
        fx = x; fy = y;
      }
    }
    ax = mx; ay = my;
  }
  if (n > 2) capsule(cells, ax, ay, pts[n - 2], pts[n - 1], r, color);
}

/* ═════════ rellenar ═════════ */

// Hojas en sucio, las mismas para todos los mapas: solo hacen falta mientras se calcula un relleno (unos 5 MB, y solo si alguien usa el cubo).
let zone = null, far = null, queue = null;
/** `zone`: 0 no se puede pintar · FREE del color que se cambia · THIN y WIDE, además, unido a donde se ha tocado: lo estrecho y lo ancho · MINE lo que se pinta. */
const FREE = 1, THIN = 2, WIDE = 3, MINE = 4;

/** Desde `seed`, todo lo unido que valga `from` pasa a valer `to`. Por tramos de fila. Devuelve cuántas casillas; en `box`, hasta dónde llega. */
function flood(seed, from, to, box = {}) {
  let top = 0, count = 0, x0 = W, x1 = 0, y0 = H, y1 = 0;
  queue[top++] = seed;
  while (top) {
    const at = queue[--top];
    if (zone[at] !== from) continue;
    const y = (at / W) | 0, row = y * W;
    let a = at, b = at;
    while (a > row && zone[a - 1] === from) a -= 1;
    while (b < row + W - 1 && zone[b + 1] === from) b += 1;
    count += b - a + 1;
    x0 = Math.min(x0, a - row); x1 = Math.max(x1, b - row); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    for (let i = a, up = false, down = false; i <= b; i += 1) {
      zone[i] = to;
      const above = y > 0 && zone[i - W] === from, below = y < H - 1 && zone[i + W] === from;
      if (above && !up) queue[top++] = i - W;
      if (below && !down) queue[top++] = i + W;
      up = above; down = below;
    }
  }
  Object.assign(box, { x0: Math.max(0, x0 - 1), x1: Math.min(W - 1, x1 + 1), y0: Math.max(0, y0 - 1), y1: Math.min(H - 1, y1 + 1) });      // con una casilla de más, para verle el borde
  return count;
}
/** `far`: a cuántas casillas, también en diagonal, queda lo que no se puede pintar. El borde de la lámina no cuenta: ahí no hay raya. */
function measure({ x0, x1, y0, y1 }) {
  for (let y = y0; y <= y1; y += 1) for (let x = x0, i = y * W + x0; x <= x1; x += 1, i += 1) {
    if (zone[i] !== THIN) { far[i] = 0; continue; }
    let d = x > x0 ? far[i - 1] : 254;
    if (y > y0) { d = Math.min(d, far[i - W]); if (x > x0) d = Math.min(d, far[i - W - 1]); if (x < x1) d = Math.min(d, far[i - W + 1]); }
    far[i] = Math.min(d, 254) + 1;
  }
  for (let y = y1; y >= y0; y -= 1) for (let x = x1, i = y * W + x1; x >= x0; x -= 1, i -= 1) {
    if (!far[i]) continue;
    let d = far[i] - 1;
    if (x < x1) d = Math.min(d, far[i + 1]);
    if (y < y1) { d = Math.min(d, far[i + W]); if (x < x1) d = Math.min(d, far[i + W + 1]); if (x > x0) d = Math.min(d, far[i + W - 1]); }
    far[i] = d + 1;
  }
}
/** De donde se ha tocado hacia dentro, alejándose siempre de las rayas: el centro de ese sitio, o cerca. */
function middle(seed, { x0, x1, y0, y1 }) {
  for (let at = seed; ;) {
    const x = at % W, y = (at / W) | 0;
    let best = at;
    for (let v = Math.max(y0, y - 1); v <= Math.min(y1, y + 1); v += 1) for (let u = Math.max(x0, x - 1); u <= Math.min(x1, x + 1); u += 1) if (far[v * W + u] > far[best]) best = v * W + u;
    if (best === at) return at;
    at = best;
  }
}

/**
 * Calcula un relleno sobre el mapa tal y como está justo antes de esa orden, y lo cuelga de ella. No toca el mapa: eso, stain().
 * @param {{ c: number, x: number, y: number }} op   @param {number} paper  el número del color del papel, si es uno de los de pintar; si no, −1
 */
export function pour(map, op, paper = -1) {
  op.runs = []; op.loops = [];
  // Pintura del mismo color que el papel no se distingue de él: cuentan como lo mismo.
  const plain = (cell) => (cell === paper + 1 ? 0 : cell), seed = op.y * W + op.x, from = plain(map[seed]), same = from === 0 ? paper + 1 : from;
  if (from === plain(op.c + 1)) return op;
  zone ??= new Uint8Array(N); far ??= new Uint8Array(N); queue ??= new Int32Array(2 * N);
  for (let i = 0; i < N; i += 1) zone[i] = map[i] === from || map[i] === same ? FREE : 0;
  const box = {};
  flood(seed, FREE, THIN, box);
  measure(box);
  const { x0, x1, y0, y1 } = box, start = middle(seed, box), gap = Math.min(GAP, far[start] - 1);
  let wide = 0, tail = 0, least = THIN;
  for (let y = y0; y <= y1; y += 1) for (let i = y * W + x0, end = y * W + x1; i <= end; i += 1) if (far[i] > gap) { zone[i] = WIDE; wide += 1; }
  // Si todo lo ancho está junto, no hay rendijas y se pinta todo lo unido, las puntas también. Si no, lo estrecho se lo queda lo ancho que llega antes:
  // una punta se pinta entera y en una rendija el color se para a medio camino.
  if (flood(start, WIDE, MINE) < wide) {
    least = MINE;
    for (let y = y0; y <= y1; y += 1) for (let i = y * W + x0, end = y * W + x1; i <= end; i += 1) if (far[i] === gap + 1) queue[tail++] = i;
    for (let head = 0; head < tail; head += 1) {
      const i = queue[head], x = i % W, kind = zone[i];
      if (x > 0 && zone[i - 1] === THIN) { zone[i - 1] = kind; queue[tail++] = i - 1; }
      if (x < W - 1 && zone[i + 1] === THIN) { zone[i + 1] = kind; queue[tail++] = i + 1; }
      if (i >= W && zone[i - W] === THIN) { zone[i - W] = kind; queue[tail++] = i - W; }
      if (i < N - W && zone[i + W] === THIN) { zone[i + W] = kind; queue[tail++] = i + W; }
    }
  }
  const runs = [];
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0, row = y * W; x <= x1; x += 1) {
      if (zone[row + x] < least) continue;
      const a = x;
      while (x < x1 && zone[row + x + 1] >= least) x += 1;
      runs.push(y, a, x);
    }
  }
  op.runs = Int16Array.from(runs);
  op.loops = outline(op.runs, box);
  return op;
}

/**
 * ¿Se ha salido el color por un hueco? Desde donde se ha tocado, a casi todos los lados hay raya, pero el color ha llegado al borde de la lámina. En un fondo de verdad no pasa:
 * ahí se ve el borde desde muchos lados. No cambia el dibujo: es para avisar a quien rellena.
 */
export function leaked({ x, y, runs }) {
  const rows = new Map();
  let out = false;
  for (let k = 0; k < runs.length; k += 3) { const [row, a, b] = [runs[k], runs[k + 1], runs[k + 2]]; if (!rows.has(row)) rows.set(row, []); rows.get(row).push([a, b]); out ||= a === 0 || b === W - 1 || row === 0 || row === H - 1; }
  if (!out) return false;
  const painted = (px, py) => rows.get(py)?.some(([a, b]) => px >= a && px <= b) ?? false;
  let shut = 0;
  for (const [dx, dy] of WAYS) { let px = x, py = y; while (px >= 0 && py >= 0 && px < W && py < H && painted(Math.round(px), Math.round(py))) { px += dx; py += dy; } if (px >= 0 && py >= 0 && px < W && py < H) shut += 1; }
  return shut >= WAYS.length * 0.7;
}
/** Dieciséis direcciones, todo alrededor. */
const WAYS = [[1, 0], [1, 0.4], [0.7, 0.7], [0.4, 1]].flatMap(([a, b]) => [[a, b], [-b, a], [-a, -b], [b, -a]]);

/* ═════════ el contorno ═════════ */

const EAST = 0, SOUTH = 1, WEST = 2, STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/**
 * El borde de lo que se rellena, con una casilla de más por cada lado: se mete un poco debajo de la raya y no queda un filo del color de antes.
 * Son vueltas cerradas, en medias casillas y con las esquinas matadas; los agujeros también son vueltas (se pintan con la regla «evenodd»).
 */
function outline(runs, { x0, x1, y0, y1 }) {
  const mask = far, loops = [];
  mask.fill(0);
  for (let k = 0; k < runs.length; k += 3) for (let y = Math.max(0, runs[k] - 1); y <= Math.min(H - 1, runs[k] + 1); y += 1) mask.fill(1, y * W + Math.max(0, runs[k + 1] - 1), y * W + Math.min(W - 1, runs[k + 2] + 1) + 1);
  const on = (x, y) => x >= 0 && x < W && y >= 0 && y < H && mask[y * W + x] > 0;
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    if (mask[y * W + x] !== 1 || on(x, y - 1)) continue;      // aquí empieza una vuelta: el lado de arriba de una casilla, sin recorrer (2: recorrido)
    const loop = [];
    let px = x, py = y, way = EAST;
    do {
      const [dx, dy] = STEP[way], sx = px, sy = py;
      let turn = 0;
      do {                                                    // todo seguido hasta que toque girar. Lo pintado queda siempre a la derecha
        if (way === EAST) mask[py * W + px] = 2;
        px += dx; py += dy;
        const right = way === EAST ? on(px, py) : way === SOUTH ? on(px - 1, py) : way === WEST ? on(px - 1, py - 1) : on(px, py - 1);
        const left = way === EAST ? on(px, py - 1) : way === SOUTH ? on(px, py) : way === WEST ? on(px - 1, py) : on(px - 1, py - 1);
        turn = !right ? 1 : left ? 3 : 0;
      } while (!turn);
      corner(loop, 2 * sx + dx, 2 * sy + dy); corner(loop, 2 * px - dx, 2 * py - dy);
      way = (way + turn) % 4;
    } while (px !== x || py !== y || way !== EAST);
    loops.push(Int16Array.from(loop));
  }
  return loops;
}
/** Añade una esquina; si sigue en línea recta con las dos de antes, sustituye a la última. */
function corner(loop, x, y) {
  const n = loop.length;
  if (n >= 2 && loop[n - 2] === x && loop[n - 1] === y) return;
  if (n >= 4 && (loop[n - 2] - loop[n - 4]) * (y - loop[n - 1]) === (loop[n - 1] - loop[n - 3]) * (x - loop[n - 2])) { loop[n - 2] = x; loop[n - 1] = y; } else loop.push(x, y);
}

/** Pasa una orden al mapa. Un relleno, ya calculado. */
export function stain(map, op) {
  if (op.k === 'stroke') stroke(map, op);
  if (op.k !== 'fill') return;
  for (let k = 0; k < op.runs.length; k += 3) map.fill(op.c + 1, op.runs[k] * W + op.runs[k + 1], op.runs[k] * W + op.runs[k + 2] + 1);
}
