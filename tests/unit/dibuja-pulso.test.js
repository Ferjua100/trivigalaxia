// «Dibuja y adivina»: de la mano a la tinta (public/js/views/dibuja/pulso.js). Quita el temblor sin comerse las esquinas, escribe pocos puntos y acaba donde se levanta el dedo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPulse } from '../../public/js/views/dibuja/pulso.js';

/** Pasa por el pulso unos puntos [x, y, ms] y devuelve los que se escriben, el de apoyar incluido. */
function write(path, { perPixel = 2, every = 0 } = {}) {
  const pulse = createPulse({ perPixel }), out = [[path[0][0], path[0][1]]]; let next = every;
  pulse.down(...path[0]);
  for (const p of path.slice(1)) { out.push(...pulse.move(...p)); if (every && p[2] >= next) { out.push(...pulse.now()); next += every; } }
  out.push(...pulse.up());
  return out;
}
const far = ([x, y], [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + t * dx - x, ay + t * dy - y); };
const off = (point, line) => Math.min(...line.slice(1).map((b, i) => far(point, line[i], b)));
/** Una recta de (100, 300) a (700, 300) a `speed` medidas por segundo, con la mano temblando. */
const shaky = (speed, tremor) => { const n = Math.round((600 / speed) * 60); return Array.from({ length: n + 1 }, (_, i) => [100 + (600 * i) / n, 300 + (i && i < n ? tremor * Math.sin(i * 0.95) : 0), i * 16.667]); };

test('un punto es un punto', () => {
  assert.deepEqual(write([[50, 60, 0]]), [[50, 60]]);
});

test('despacio y temblando, la raya sale recta; y pesa poco', () => {
  const path = shaky(150, 5), out = write(path, { every: 125 });
  const worst = Math.max(...out.slice(3, -2).map(([, y]) => Math.abs(y - 300)));
  assert.ok(worst < 2.5, `se aparta ${worst.toFixed(1)}, y la mano se apartaba 5`);
  assert.ok(out.length < path.length / 3, `${out.length} puntos de ${path.length}`);
  assert.deepEqual(out.at(-1), [700, 300]);
});

test('deprisa, las esquinas se quedan en su sitio', () => {
  const corners = [[100, 100], [600, 100], [600, 450], [100, 450], [100, 100]], path = []; let ms = 0;
  for (let i = 1; i < corners.length; i += 1) for (let k = i === 1 ? 0 : 1; k <= 14; k += 1) { path.push([corners[i - 1][0] + ((corners[i][0] - corners[i - 1][0]) * k) / 14, corners[i - 1][1] + ((corners[i][1] - corners[i - 1][1]) * k) / 14, ms]); ms += 16.667; }
  const out = write(path, { every: 125 });
  for (const corner of corners) assert.ok(off(corner, out) < 14, `la esquina ${corner} queda a ${off(corner, out).toFixed(1)}`);
});

test('lo escrito no se aparta de lo que hace la mano, y acaba donde se levanta', () => {
  const path = Array.from({ length: 160 }, (_, i) => [400 + 200 * Math.cos(i / 25), 300 + 200 * Math.sin(i / 25), i * 16.667]), out = write(path, { every: 125 });
  assert.ok(Math.max(...path.map((p) => off(p, out))) < 9);
  assert.deepEqual(out.at(-1), path.at(-1).slice(0, 2)); assert.ok(out.length < 60, `${out.length}`);
});

test('al mandar un lote solo se escribe si ha avanzado', () => {
  const pulse = createPulse({ perPixel: 2 });
  pulse.down(100, 100, 0);
  assert.deepEqual(pulse.now(), []);
  pulse.move(103, 100, 16); assert.deepEqual(pulse.now(), [], 'tres medidas no merecen un punto');
  for (let i = 2; i < 12; i += 1) pulse.move(100 + 3 * i, 100, 16 * i);
  assert.equal(pulse.now().length, 1); assert.deepEqual(pulse.now(), [], 'y no se repite');
  assert.deepEqual(pulse.tail.at(-1), [133, 100], 'de lo escrito al dedo');
});

test('relojes raros: dos eventos a la misma hora, o uno que va hacia atrás', () => {
  const out = write([[100, 100, 50], [130, 100, 50], [160, 100, 40], [190, 100, 41], [220, 100, 5000]]);
  for (const [x, y] of out) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); assert.ok(x >= 100 && x <= 220); }
  assert.deepEqual(out.at(-1), [220, 100]);
});

test('con ratón se alisa más, y las esquinas siguen en su sitio', () => {
  // más temblor y el doble de deprisa, como va un ratón sobre una hoja grande
  const n = 180, path = Array.from({ length: n + 1 }, (_, i) => [100 + (600 * i) / n, 300 + (i && i < n ? 3 * Math.sin(i * 0.95) : 0), i * 16.667]);
  const wave = (mouse) => { const pulse = createPulse({ perPixel: 1, mouse }), out = []; pulse.down(...path[0]); for (const p of path.slice(1)) out.push(...pulse.move(...p)); out.push(...pulse.up()); return { n: out.length, off: Math.max(...out.slice(2, -2).map(([, y]) => Math.abs(y - 300)), 0) }; };
  const finger = wave(false), mouse = wave(true);
  assert.ok(mouse.off < 1.3, `se aparta ${mouse.off.toFixed(2)}`); assert.ok(mouse.off < finger.off, `${mouse.off} < ${finger.off}`); assert.ok(mouse.n <= finger.n);
  const pulse = createPulse({ perPixel: 1, mouse: true }), corner = []; pulse.down(100, 100, 0); let ms = 0;
  for (let i = 1; i <= 40; i += 1) corner.push(...pulse.move(100 + 10 * i, 100, (ms += 16.667))); for (let i = 1; i <= 30; i += 1) corner.push(...pulse.move(500, 100 + 10 * i, (ms += 16.667))); corner.push(...pulse.up());
  assert.ok(off([500, 100], [[100, 100], ...corner]) < 14, `${off([500, 100], [[100, 100], ...corner])}`);
});

test('si la mano se para en una esquina, la raya llega hasta allí', () => {
  // como en un panel táctil: una pasada que arranca y frena, una parada para recolocar el dedo, y otra pasada
  const swipe = (pulse, [ax, ay], [bx, by], from) => { const out = []; let ms = from; for (let i = 1; i <= 45; i += 1) { const u = i / 45, e = u * u * (3 - 2 * u); ms = from + i * 8; out.push(...pulse.move(ax + (bx - ax) * e, ay + (by - ay) * e, ms)); } return [out, ms]; };
  const cut = (pause) => {
    const pulse = createPulse({ perPixel: 1, mouse: true }), ink = [[100, 100]]; pulse.down(100, 100, 0);
    const [a, t] = swipe(pulse, [100, 100], [300, 100], 0), [b] = swipe(pulse, [300, 100], [300, 260], t + pause); ink.push(...a, ...b, ...pulse.up());
    return off([300, 100], ink);
  };
  assert.ok(cut(280) < 1.5, `con parada, a ${cut(280).toFixed(2)}`); assert.ok(cut(280) < cut(0) / 1.5, `${cut(280).toFixed(2)} y sin parar ${cut(0).toFixed(2)}`);
});
