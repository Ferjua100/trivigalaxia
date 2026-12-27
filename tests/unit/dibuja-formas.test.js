// «Dibuja y adivina»: la línea recta y el círculo (public/js/views/dibuja/formas.js), y que en el registro sean un trazo como los demás.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shapePoints } from '../../public/js/views/dibuja/formas.js';
import { LIMITS, createWriter, drawingFrom } from '../../shared/clasicos/dibuja/tinta.js';
import { createMap, pour, stain } from '../../shared/clasicos/dibuja/relleno.js';

const write = (pts, c = 0, g = 0) => { const w = createWriter(); let d = w.begin(c, g, pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) d += w.point(pts[i], pts[i + 1]); return d + w.lift(); };

test('la recta va de punta a punta, y si casi está tumbada o de pie, lo está', () => {
  assert.deepEqual(shapePoints('recta', 10, 20, 300, 200), [10, 20, 300, 200]);
  assert.deepEqual(shapePoints('recta', 10, 20, 300, 35), [10, 20, 300, 20]); assert.deepEqual(shapePoints('recta', 10, 20, 2, 300), [10, 20, 10, 300]);
  assert.deepEqual(shapePoints('recta', 10, 20, 300, 60), [10, 20, 300, 60], 'cuesta abajo es cuesta abajo');
  assert.equal(write(shapePoints('recta', 10, 20, 700, 500)).length, 13);
});

test('el círculo es redondo, cierra donde empezó y pasa por la mano', () => {
  for (const r of [6, 15, 40, 90, 200, 420]) {
    const pts = shapePoints('redondel', 400, 300, 400 + r * 0.6, 300 - r * 0.8);
    assert.deepEqual(pts.slice(0, 2), [400 + r * 0.6, 300 - r * 0.8]); assert.deepEqual(pts.slice(-2), pts.slice(0, 2));
    // la curva de tinta: de medio en medio de los puntos, y cada punto tira de ella (pintor.js)
    let worst = 0;
    for (let i = 2; i < pts.length - 2; i += 2) {
      const [ax, ay, cx, cy, bx, by] = pts.slice(i - 2, i + 4), from = i === 2 ? [ax, ay] : [(ax + cx) / 2, (ay + cy) / 2], to = i === pts.length - 4 ? [bx, by] : [(cx + bx) / 2, (cy + by) / 2];
      for (let k = 0; k <= 8; k += 1) { const t = k / 8, u = 1 - t, x = u * u * from[0] + 2 * u * t * cx + t * t * to[0], y = u * u * from[1] + 2 * u * t * cy + t * t * to[1]; worst = Math.max(worst, Math.abs(Math.hypot(x - 400, y - 300) - r)); }
    }
    assert.ok(worst < 0.35, `r ${r}: se aparta ${worst.toFixed(2)}`);
    for (let i = 2; i < pts.length; i += 2) assert.ok(Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]) < 31, `r ${r}: puntos cercanos, de dos letras`);
  }
});

test('en el registro es un trazo como los demás, pesa poco, y el cubo no se escapa', () => {
  const sun = write(shapePoints('redondel', 300, 300, 355, 300)), huge = write(shapePoints('redondel', 400, 300, 1500, 300));
  assert.ok(sun.length < 70, `un sol, ${sun.length} letras`); assert.ok(huge.length < LIMITS.batch / 3, `el más grande que se puede, ${huge.length}`);
  assert.equal(drawingFrom(huge).ops[0].done, true); assert.equal(drawingFrom(huge).log, huge);
  const { ops } = drawingFrom(`${sun}${createWriter().fill(5, 300, 300)}`), map = createMap(); stain(map, ops[0]); pour(map, ops[1]);
  let cells = 0; for (let i = 0; i < ops[1].runs.length; i += 3) cells += ops[1].runs[i + 2] - ops[1].runs[i + 1] + 1;
  assert.ok(Math.abs(cells - Math.PI * 51 * 51) < 500, `${cells} casillas`);
});
