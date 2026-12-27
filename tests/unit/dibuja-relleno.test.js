// «Dibuja y adivina»: el cubo (shared/clasicos/dibuja/relleno.js). Rellenar no se sale por las rendijas de siempre, y da LO MISMO en todas partes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../server/lib/rng.js';
import { GAP, createMap, leaked, pour, stain } from '../../shared/clasicos/dibuja/relleno.js';
import { COLORS, ERASER, SHEET, createWriter, drawingFrom } from '../../shared/clasicos/dibuja/tinta.js';

const W = SHEET.w, H = SHEET.h;
/** Pasa un registro al mapa. Devuelve el mapa y sus órdenes, con los rellenos calculados. */
function paint(log) {
  const map = createMap(), { ops } = drawingFrom(log);
  let paper = -1;
  for (const op of ops) { if (op.k === 'paper') paper = op.c; if (op.k === 'fill') pour(map, op, paper); stain(map, op); }
  return { map, ops, at: (x, y) => map[y * W + x] - 1 };
}
/** Un redondel a mano alzada, abierto `gap` medidas por la derecha. */
function round(w, cx, cy, r, { gap = 0, c = 0, g = 0 } = {}) {
  const open = gap / r / 2, steps = Math.max(12, Math.round(r / 3));
  let log = '';
  for (let k = 0; k <= steps; k += 1) { const a = open + ((2 * Math.PI - 2 * open) * k) / steps, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); log += k ? w.point(x, y) : w.begin(c, g, x, y); }
  return log + w.lift();
}
const cells = (op) => { let n = 0; for (let k = 0; k < op.runs.length; k += 3) n += op.runs[k + 2] - op.runs[k + 1] + 1; return n; };

test('un redondel cerrado se rellena entero y no se sale nada', () => {
  const w = createWriter(), { ops, at } = paint(round(w, 400, 300, 120) + w.fill(3, 400, 300));
  assert.equal(at(400, 300), 3); assert.equal(at(400 - 110, 300), 3); assert.equal(at(400, 300 + 112), 3);
  assert.equal(at(400 + 140, 300), -1); assert.equal(at(5, 5), -1); assert.equal(at(280, 300), 0, 'la raya sigue siendo raya');
  const n = cells(ops[1]);
  assert.ok(Math.abs(n - Math.PI * 116 * 116) < 900, `${n} casillas`);
});

test('casi ningún redondel se cierra del todo: por una rendija no se escapa, por un hueco de verdad sí', () => {
  for (const gap of [0, 14, 18, 24]) {
    const w = createWriter(), { ops, at } = paint(round(w, 300, 300, 100, { gap }) + w.fill(5, 280, 310));
    assert.equal(at(300, 300), 5); assert.equal(at(700, 100), -1, `rendija de ${gap}`);
    assert.ok(cells(ops[1]) < 40_000);
  }
  const w = createWriter(), { at } = paint(round(w, 300, 300, 100, { gap: 60 }) + w.fill(5, 280, 310));
  assert.equal(at(700, 100), 5, 'abierto del todo: se pinta también lo de fuera');
});

test('si el color se sale por un hueco se nota, y en un fondo de verdad no', () => {
  const w = createWriter(), fill = (log, x, y) => paint(log + w.fill(5, x, y)).ops.at(-1), frog = (gap) => round(w, 400, 300, 150, { gap });
  for (const gap of [40, 60, 110]) assert.equal(leaked(fill(frog(gap), 390, 310)), true, `hueco de ${gap}`);
  assert.equal(leaked(fill(frog(0), 390, 310)), false, 'cerrado');
  assert.equal(leaked(fill(frog(0), 60, 60)), false, 'el fondo'); assert.equal(leaked(fill(frog(60), 60, 300)), false);
  const ground = w.begin(0, 1, -10, 420) + w.point(810, 420) + w.lift(); assert.equal(leaked(fill(ground, 400, 200)), false, 'el cielo'); assert.equal(leaked(fill(ground, 400, 500)), false, 'el suelo');
});

test('en un dibujo pequeño también se rellena, y las puntas se pintan enteras', () => {
  const w = createWriter(), eye = paint(round(w, 100, 100, 11) + w.fill(8, 100, 100));
  assert.equal(eye.at(100, 100), 8); assert.equal(eye.at(103, 103), 8); assert.equal(eye.at(130, 100), -1);
  const tips = [[400, 100], [430, 300], [700, 320], [430, 340], [400, 560], [370, 340], [100, 320], [370, 300], [400, 100]];
  let star = w.begin(0, 0, ...tips[0]);
  for (let i = 1; i < tips.length; i += 1) for (let k = 1; k <= 12; k += 1) star += w.point(tips[i - 1][0] + ((tips[i][0] - tips[i - 1][0]) * k) / 12, tips[i - 1][1] + ((tips[i][1] - tips[i - 1][1]) * k) / 12);
  const { at } = paint(star + w.lift() + w.fill(6, 400, 320));
  assert.equal(at(400, 150), 6, 'la punta de arriba'); assert.equal(at(600, 320), 6); assert.equal(at(200, 320), 6); assert.equal(at(300, 200), -1);
});

test('rellenar cambia un color por otro, y dos veces lo mismo no hace nada', () => {
  const w = createWriter(), circle = round(w, 400, 300, 90), { ops, at } = paint(circle + w.fill(3, 400, 300) + w.fill(3, 390, 290) + w.fill(8, 400, 300) + w.fill(4, 10, 10));
  assert.deepEqual([at(400, 300), at(10, 10)], [8, 4]);
  assert.equal(ops[2].runs.length, 0); assert.equal(ops[2].loops.length, 0);
  assert.equal(cells(ops[1]), cells(ops[3]), 'el mismo sitio');
  assert.ok(cells(ops[4]) > W * H * 0.9, 'el fondo');
  const line = paint(circle + w.fill(9, 310, 300));
  assert.equal(line.at(310, 300), 9, 'tocando la raya se pinta la raya'); assert.equal(line.at(400, 300), -1);
});

test('la goma abre, y pintura del color del papel cuenta como papel', () => {
  const w = createWriter(), circle = round(w, 400, 300, 90), cut = w.begin(ERASER, 1, 490, 300) + w.lift();
  assert.equal(paint(circle + cut + w.fill(3, 400, 300)).at(20, 20), 3, 'por donde se ha borrado, se sale');
  const sky = w.paper(7) + circle;
  assert.equal(paint(sky + w.fill(7, 400, 300)).ops[2].runs.length, 0, 'azul sobre papel azul: nada');
  const patch = sky + w.begin(7, 2, 100, 100) + w.point(200, 100) + w.lift() + w.fill(3, 20, 20), { at } = paint(patch);
  assert.deepEqual([at(150, 100), at(20, 20), at(400, 300)], [3, 3, -1], 'lo que no se distingue se rellena junto');
});

test('el contorno tapa todo lo que se rellena y se mete un poco debajo de la raya', () => {
  const rnd = createRng('contorno'), w = createWriter();
  for (let k = 0; k < 6; k += 1) {
    const { ops } = paint(round(w, 200 + rnd() * 400, 150 + rnd() * 300, 30 + rnd() * 110) + round(w, 200 + rnd() * 400, 150 + rnd() * 300, 30 + rnd() * 90) + w.fill(3, rnd() * 799, rnd() * 599)), op = ops[2];
    // área con signo de las vueltas, en medias casillas: las de fuera suman y los agujeros restan
    let area = 0;
    for (const loop of op.loops) { assert.equal(loop.length % 2, 0); for (let i = 0; i < loop.length; i += 2) { const j = (i + 2) % loop.length; area += loop[i] * loop[j + 1] - loop[j] * loop[i + 1]; } }
    const wide = Math.abs(area) / 8, n = cells(op);
    assert.ok(wide > n && wide < n + 9000, `${n} casillas y ${wide} de contorno`);
  }
});

/** La huella de todo lo que sale: qué casillas, qué contornos y cómo queda el mapa. */
function print(log) {
  const { map, ops } = paint(log);
  let hash = 2166136261;
  const eat = (n) => { hash = Math.imul(hash ^ (n & 255), 16777619); hash = Math.imul(hash ^ ((n >> 8) & 255), 16777619); };
  for (const op of ops) if (op.k === 'fill') { op.runs.forEach(eat); for (const loop of op.loops) loop.forEach(eat); }
  for (let i = 0; i < map.length; i += 1) hash = Math.imul(hash ^ map[i], 16777619);
  return (hash >>> 0).toString(16);
}
function doodle(seed) {
  const rnd = createRng(seed), w = createWriter();
  let log = rnd() < 0.3 ? w.paper(Math.floor(rnd() * COLORS.length)) : '';
  for (let k = 0; k < 9; k += 1) {
    let x = rnd() * W, y = rnd() * H;
    log += w.begin(rnd() < 0.15 ? ERASER : Math.floor(rnd() * COLORS.length), Math.floor(rnd() * 3), x, y);
    for (let n = 4 + rnd() * 40; n > 0; n -= 1) { x += (rnd() - 0.5) * 130; y += (rnd() - 0.5) * 130; log += w.point(x, y); }
    log += w.lift();
    if (rnd() < 0.8) log += w.fill(Math.floor(rnd() * COLORS.length), rnd() * (W - 1), rnd() * (H - 1));
  }
  return log;
}
test('IGUAL en todas partes: estas huellas son las mismas en los tres motores (Node, Chromium y el de Safari)', () => {
  // Si esto falla es que ha cambiado la cuenta: una pantalla con la versión anterior y otra con la nueva verían rellenos distintos. Si es a propósito, se copian las nuevas.
  assert.deepEqual(['a', 'b', 'c', 'd', 'e', 'f'].map((seed) => print(doodle(seed))), ['fc37dff9', '5ca4a786', '9d6ccbaa', '273de84b', 'f1dad81d', '6abbccc']);
});

test('el peor dibujo que se puede mandar no atasca un aparato', () => {
  const w = createWriter(), rnd = createRng('peor');
  let log = '';
  for (let k = 0; k < 60; k += 1) { log += w.begin(k % 11, 0, rnd() * W, rnd() * H); for (let n = 0; n < 60; n += 1) log += w.point(rnd() * W, rnd() * H); log += w.lift() + w.fill((k + 1) % 11, rnd() * 799, rnd() * 599); }
  const before = process.cpuUsage(), { ops } = paint(log), { user } = process.cpuUsage(before);
  assert.equal(ops.length, 120);
  assert.ok(user / 1000 < 60 * 250, `60 rellenos en ${Math.round(user / 1000)} ms de procesador`);
});
