// Clásicos · DIBUJA Y ADIVINA: el papel. Pinta lo que dice el registro (shared/clasicos/dibuja/tinta.js) y nada más, así que quien dibuja, quien mira, la
// repetición y la miniatura ven lo mismo. Lo usan lienzo.js (dibujar) y lamina.js (mirar).
//
//   const paper = createPaper({ log })
//     paper.el                  la hoja: dos lienzos, uno encima de otro. Abajo, lo que ya no cambia; arriba, la punta que se mueve
//     paper.fit(width)          a qué ancho se ve, en puntos de pantalla. Se vuelve a pintar entero: el dibujo no se guarda en píxeles
//     paper.add(d)              añade un lote al registro → { kept } o { error }. No pinta: eso, reveal()
//     paper.reveal(units)       avanza ese trecho por el camino del lápiz; Infinity, hasta el final
//     paper.left()              el trecho que queda por enseñar
//     paper.tail(points)        quien dibuja: de lo último escrito a donde está el dedo. Con [] la quita
//     paper.sketch(op)          quien dibuja: una forma a medio poner, que aún no está en el registro
//     paper.head                { x, y, op }: por dónde va el lápiz. null, si no hay nada
//     paper.load(log) · rewind()  cambia de dibujo · vuelve a la hoja en blanco sin perderlo, para repetirlo
//     paper.release()           suelta la memoria de los lienzos
//   paintDrawing(canvas, ops)   un dibujo quieto en un lienzo suelto: las miniaturas
import { h } from '/js/core/dom.js';
import { COLORS, ERASER, SHEET, add, drawingFrom, paperOf, startOf, widthOf } from '/shared/clasicos/dibuja/tinta.js';
import { createMap, pour, stain } from '/shared/clasicos/dibuja/relleno.js';

/** Más ancho que esto, en píxeles de verdad, no se nota, y los aparatos viejos se quedan sin memoria. */
const MAX_PIXELS = 1600;
/** Lo que tarda en enseñarse un punto suelto o un relleno: como si el lápiz recorriera este trecho. */
const DOT = 30, POUR = 260;
/** Del contorno de un relleno, en medias casillas: lo que ya es un lado y no un escalón, y lo que un lado se empieza a torcer antes de llegar a un escalón. */
const LONG = 7, EASE = 24;

/* ═════════ pintar una orden ═════════ */

function dress(ctx, op, color) {
  ctx.globalCompositeOperation = color || op.c !== ERASER ? 'source-over' : 'destination-out';
  ctx.strokeStyle = ctx.fillStyle = color ?? (op.c === ERASER ? '#000' : COLORS[op.c].hex);
  ctx.lineWidth = widthOf(op); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
}
const midX = (pts, i) => (pts[2 * i - 2] + pts[2 * i]) / 2, midY = (pts, i) => (pts[2 * i - 1] + pts[2 * i + 1]) / 2;
/**
 * De un trazo, los puntos desde el `a` hasta antes del `b`. La curva va de medio en medio y cada punto tira de ella: así, lo ya pintado no cambia con lo que
 * venga después. Es la misma cuenta que hace relleno.js: si se cambia aquí, se cambia allí. `end`: y además, hasta el último punto.
 */
function trace(ctx, pts, a, b, end) {
  if (a === 0 && b > 0) { ctx.beginPath(); ctx.arc(pts[0], pts[1], ctx.lineWidth / 2, 0, 7); ctx.fill(); a = 1; }
  if (b < 2 || (a >= b && !end)) return;
  ctx.beginPath();
  if (a === 1) ctx.moveTo(pts[0], pts[1]); else ctx.moveTo(midX(pts, a - 1), midY(pts, a - 1));
  for (let i = a; i < b; i += 1) { if (i === 1) ctx.lineTo(midX(pts, 1), midY(pts, 1)); else ctx.quadraticCurveTo(pts[2 * i - 2], pts[2 * i - 1], midX(pts, i), midY(pts, i)); }
  if (end) ctx.lineTo(pts[2 * b - 2], pts[2 * b - 1]);
  ctx.stroke();
}
/** Una vuelta suele empezar y acabar a mitad de un escalón: sin los puntos que sobran donde se cierra. */
function closed(loop) {
  const straight = (a, b, c) => (loop[b] - loop[a]) * (loop[c + 1] - loop[b + 1]) === (loop[b + 1] - loop[a + 1]) * (loop[c] - loop[b]);
  let from = 0, to = loop.length;
  if (straight(to - 2, 0, 2)) from = 2;
  if (straight(to - 4, to - 2, from)) to -= 2;
  return loop.subarray(from, to);
}
/**
 * El contorno de un relleno va a escalones de una casilla. De los tramos cortos se toma el medio, y los largos se tuercen un poco antes del escalón: una raya
 * inclinada sale lisa, y las esquinas de verdad se quedan.
 */
function shapeOf(loops) {
  const path = new Path2D();
  for (const loop of loops.map(closed)) {
    const n = loop.length, side = (i) => { const a = (i + n) % n, b = (a + 2) % n; return [loop[b] - loop[a], loop[b + 1] - loop[a + 1]]; };
    /** ¿Lo que hay entre dos lados, el `m`, es solo un escalón de una casilla, y después se sigue hacia donde se iba? */
    const isStep = (m) => { const [mx, my] = side(m); if (n < 8 || mx * mx + my * my > 8) return false; const [ax, ay] = side(m - 2), [bx, by] = side(m + 2); return ax * by === ay * bx && ax * bx + ay * by > 0; };
    path.moveTo((loop[n - 2] + loop[0]) / 4, (loop[n - 1] + loop[1]) / 4);
    for (let i = 0; i < n; i += 2) {
      const ax = loop[i], ay = loop[i + 1], [dx, dy] = side(i), long = Math.sqrt(dx * dx + dy * dy);
      if (long <= LONG) { path.lineTo((2 * ax + dx) / 4, (2 * ay + dy) / 4); continue; }
      const ease = Math.min(0.5, EASE / long), from = isStep(i - 2) ? ease : 0, to = isStep(i + 2) ? 1 - ease : 1;
      path.lineTo((ax + dx * from) / 2, (ay + dy * from) / 2); path.lineTo((ax + dx * to) / 2, (ay + dy * to) / 2);
    }
    path.closePath();
  }
  return path;
}
/** `k`: píxeles por medida de la lámina. En pequeño, el relleno se ensancha un pelo: si no, junto a la raya queda un filo claro. */
function flood(ctx, op, k) {
  op.shape ??= shapeOf(op.loops);
  dress(ctx, op);
  ctx.fill(op.shape, 'evenodd');
  if (k < 1) { ctx.lineWidth = 1.5 / k; ctx.stroke(op.shape); }
}

/** Calcula los rellenos cuando toca pintarlos (relleno.js), una vez cada uno. Si nadie usa el cubo, no hace nada ni gasta memoria. */
function createFiller() {
  let map = null, from = 0, upTo = 0;
  return {
    /** De las órdenes que había solo siguen estas: si el mapa había pasado de ahí, ya no vale. */
    cut(kept) { if (upTo > kept) upTo = -1; },
    ready(ops, i) {
      if (ops[i].runs) return;
      const start = startOf(ops.slice(0, i));
      if (!map || upTo < 0 || upTo > i || from !== start) { if (map) map.fill(0); else map = createMap(); from = upTo = start; }
      let paper = -1;
      for (let j = start; j < i; j += 1) { if (ops[j].k === 'paper') paper = ops[j].c; if (j >= upTo) stain(map, ops[j]); }
      upTo = i;
      pour(map, ops[i], paper);
    },
  };
}

/** ¿Es `op` el mismo trazo que `was`, pero acabado antes? Su último punto puede no estar en el otro. */
const isStart = (op, was) => op?.k === 'stroke' && op.done && was?.k === 'stroke' && op.c === was.c && op.g === was.g && op.pts.length <= was.pts.length + 2 && op.pts.slice(0, -2).every((v, n) => v === was.pts[n]);

/** Un dibujo entero en un lienzo suelto, del tamaño que tenga. */
export function paintDrawing(canvas, ops) {
  const ctx = canvas.getContext('2d'), k = canvas.width / SHEET.w, filler = createFiller();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, SHEET.w, SHEET.h);
  for (let i = startOf(ops); i < ops.length; i += 1) {
    const op = ops[i];
    if (op.k === 'stroke') { dress(ctx, op); trace(ctx, op.pts, 0, op.pts.length / 2, true); }
    if (op.k === 'fill') { filler.ready(ops, i); flood(ctx, op, k); }
  }
  ctx.globalCompositeOperation = 'destination-over';        // el papel, por debajo de todo: la goma deja ver el papel
  ctx.fillStyle = paperOf(ops);
  ctx.fillRect(0, 0, SHEET.w, SHEET.h);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

/* ═════════ el papel ═════════ */

export function createPaper({ log = '' } = {}) {
  const base = h('canvas.li-tinta'), live = h('canvas.li-viva'), el = h('div.li-hoja', { aria: { hidden: 'true' } }, base, live), ink = base.getContext('2d'), top = live.getContext('2d');
  let drawing = drawingFrom(log), filler = createFiller(), k = 0, dirty = null, head = null, debt = 0;
  // Hasta dónde se ve: las órdenes de antes de `i` y, de ella, los tramos de antes de `p` y una parte `t` de ese. El tramo n va del medio de los puntos n−2 y n−1 al de los puntos n−1 y n.
  let i = 0, p = 0, t = 0;

  const paperNow = () => paperOf(drawing.ops.slice(0, i));
  const wipeTop = () => { if (dirty) top.clearRect(...dirty); dirty = null; };
  /** La punta, en el lienzo de arriba: `points` es [x, y…] y se pinta desde el `a`. Ahí la goma pinta del color del papel. */
  function tip(op, points, a, draw = () => trace(top, points, a, points.length / 2, true)) {
    wipeTop();
    dress(top, op, op.c === ERASER ? paperNow() : undefined);
    draw();
    const r = widthOf(op) / 2 + 2, xs = points.filter((_, n) => n % 2 === 0), ys = points.filter((_, n) => n % 2), x = Math.min(...xs) - r, y = Math.min(...ys) - r;
    dirty = [x, y, Math.max(...xs) + r - x, Math.max(...ys) + r - y];
  }
  const show = (x, y, op) => { head = { x, y, op }; };
  const tint = () => { el.style.setProperty('--papel', paperNow()); };

  /** Todo otra vez, hasta donde iba. */
  function repaint() {
    wipeTop();
    ink.clearRect(-1, -1, SHEET.w + 2, SHEET.h + 2);
    const { ops } = drawing;
    for (let j = startOf(ops.slice(0, i)); j < i; j += 1) {
      const op = ops[j];
      if (op.k === 'stroke') { dress(ink, op); trace(ink, op.pts, 0, op.pts.length / 2, true); }
      if (op.k === 'fill') { filler.ready(ops, j); flood(ink, op, k); }
    }
    if (p) { dress(ink, ops[i]); trace(ink, ops[i].pts, 0, p, false); }
    tint();
  }

  /* ── por dónde va el lápiz ── */

  /** Los tres puntos del tramo `n`: de dónde sale, el que tira y a dónde va. Si aún no ha llegado el siguiente, `to` es null y se va recto hasta el último. */
  function leg(op, n) {
    const { pts } = op, count = pts.length / 2, pull = [pts[2 * n - 2], pts[2 * n - 1]];
    return { from: n === 1 ? pull : [midX(pts, n - 1), midY(pts, n - 1)], pull, to: n < count ? [midX(pts, n), midY(pts, n)] : null };
  }
  const far = (a, b) => Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]));
  /** Lo que mide un tramo. El último, a medias, cuenta doble de su mitad: así, cuando llega el punto que faltaba, se sigue desde donde se iba. */
  function longOf(op, n) {
    if (n === 0) return DOT;
    const { from, pull, to } = leg(op, n);
    return Math.max(0.5, far(from, pull) + (to ? far(pull, to) : far(from, pull)));
  }
  /** Hasta qué parte del tramo se puede ir ya. */
  const reach = (op, n) => (n < op.pts.length / 2 ? 1 : n > 1 ? 0.5 : 0);

  function tipAt(op) {
    const { from, pull, to } = leg(op, p), s = to ? t : Math.min(1, 2 * t), lerp = (a, b) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], c = lerp(from, pull), end = to ? lerp(c, lerp(pull, to)) : c;
    tip(op, [...from, ...c, ...end], 0, () => { top.beginPath(); top.moveTo(...from); if (to) top.quadraticCurveTo(...c, ...end); else top.lineTo(...end); top.stroke(); });
    show(...end, op);
  }

  const paper = {
    el,
    get drawing() { return drawing; },
    get head() { return head; },
    fit(width) {
      const w = Math.min(MAX_PIXELS, Math.round(width * Math.min(3, window.devicePixelRatio || 1)));
      if (!w || w === base.width && k) return;
      k = w / SHEET.w;
      for (const [canvas, ctx] of [[base, ink], [live, top]]) { canvas.width = w; canvas.height = Math.round(k * SHEET.h); ctx.setTransform(k, 0, 0, k, 0, 0); }
      dirty = null;
      repaint();
    },
    add(d) {
      const before = d.includes('<') ? [...drawing.ops] : null, got = add(drawing, d);
      if (got.error) return got;
      filler.cut(got.kept);
      if (i > got.kept || (i === got.kept && p)) {              // se ha deshecho algo que ya se veía
        i = got.kept; p = t = debt = 0;
        if (before && isStart(drawing.ops[i], before[i])) i += 1;      // y si es solo el final de un trazo, lo demás no se vuelve a dibujar: se queda
        repaint();
      }
      return got;
    },
    left() {
      const { ops } = drawing;
      let sum = -t * (ops[i]?.k === 'stroke' && p ? longOf(ops[i], p) : 0) + debt;
      for (let j = i; j < ops.length; j += 1) {
        const op = ops[j];
        if (op.k === 'fill') sum += POUR;
        if (op.k !== 'stroke') continue;
        const n = op.pts.length / 2;
        for (let m = j === i ? p : 0; m < n; m += 1) sum += longOf(op, m);
        if (n > 1) sum += longOf(op, n) / 2;
      }
      return Math.max(0, sum);
    },
    reveal(units = Infinity) {
      const { ops } = drawing;
      units -= debt; debt = 0;
      while (units > 0 && i < ops.length) {
        const op = ops[i];
        if (op.k !== 'stroke') {
          if (op.k === 'fill') { filler.ready(ops, i); flood(ink, op, k); show(op.x, op.y, op); units -= POUR; }
          i += 1;
          if (op.k === 'paper') tint(); else if (op.k !== 'fill') repaint();
          continue;
        }
        const n = op.pts.length / 2, a = p;
        while (p < n && units > 0) {
          const need = longOf(op, p) * (1 - t);
          if (need > units) { t += units / longOf(op, p); units = 0; } else { units -= need; p += 1; t = 0; }
        }
        if (p === n && t < reach(op, n) && units > 0) { const need = longOf(op, n) * (reach(op, n) - t), go = Math.min(need, units); units -= go; t = go === need ? reach(op, n) : t + go / longOf(op, n); }
        const end = op.done && p === n && t >= reach(op, n);
        if (p > a || end) { dress(ink, op); trace(ink, op.pts, a, p, end); }
        if (!end) { if (p) { if (t) tipAt(op); else { wipeTop(); const { from } = leg(op, p); show(...from, op); } } break; }
        wipeTop();
        show(op.pts[2 * n - 2], op.pts[2 * n - 1], op);
        i += 1; p = t = 0;
      }
      if (units < 0) debt = -units;
    },
    tail(points) {
      const op = drawing.ops[drawing.ops.length - 1];
      if (!points.length || !drawing.pen.open) { wipeTop(); return; }
      const n = op.pts.length, last = op.pts.slice(Math.max(0, n - 4));
      tip(op, [...last, ...points.flat()], last.length / 2);
    },
    sketch(op) { tip(op, op.pts, 0); },
    rewind() { i = p = t = debt = 0; head = null; repaint(); },
    load(log) { drawing = drawingFrom(log); filler = createFiller(); i = p = t = debt = 0; head = null; if (k) repaint(); },
    release() { base.width = live.width = 0; k = 0; },
  };
  return paper;
}
