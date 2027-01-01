// Dibujos de Planeta Píxel: se pintan todos, ninguno sobra, pesan poco y los tableros de las preguntas dan de verdad la respuesta que se marca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let tools = null, F = null;
try { tools = await import('../../tools/images/build.mjs'); F = await tools.cargarFamilias(); } catch (e) { if (!/MODULE_NOT_FOUND/.test(e.code)) throw e; /* sin las herramientas de dibujo instaladas */ }
const skip = F ? false : 'faltan las herramientas de dibujo';
const FAMILIES = ['cacharro', 'mandos-pila', 'flechas', 'teclas', 'botones', 'partes-de-mando', 'baile', 'truco', 'vista', 'partida', 'ritmo', 'barras-vida', 'corazones', 'trozos', 'receta', 'tiro', 'capas-fondo', 'bolas-triangulos', 'piramide', 'fachada', 'bicho-juego',
  'pixel', 'pixel-tallas', 'pixel-espejo', 'pasos', 'baldosas', 'cajas-choque', 'tetro', 'giros', 'tetris', 'minas', 'culebra', 'sokoban', 'burbujas', 'fichas', 'luces', 'pong', 'ladrillos', 'rocas', 'suelo-pintado', 'enraya', 'solitario'];
const svg = (ref) => tools.dibujar(F, ref).svg;
const read = (folder) => JSON.parse(readFileSync(new URL(`../../content/${folder}/videojuegos.json`, import.meta.url), 'utf8')).questions;
const images = read('image-questions'), pictures = (questions) => questions.flatMap((q) => [q.img, ...(q.oi ?? [])]).filter(Boolean);
const withBoard = (family) => images.filter((q) => q.img?.startsWith(`${family}:`)).map((q) => ({ q, parts: q.img.split(':').slice(1), right: q.t === 'truefalse' ? q.a : q.o[q.a] }));
const byId = (n) => images.find((q) => q.id === `videojuegos-${n}`);

test('todos los dibujos de Píxel se pintan, sin letra suelta y por debajo del tope de peso', { skip }, async () => {
  for (const ref of new Set([...FAMILIES.flatMap((id) => F.get(id).list().map((name) => `${id}:${name}`)), ...pictures(images)])) {
    if (!FAMILIES.includes(ref.split(':')[0])) { assert.ok(svg(ref), ref); continue; }
    const done = String(await tools.optimizar(svg(ref)));
    assert.ok(done.length < 15_000, `${ref} pesa ${done.length}`);
    assert.doesNotMatch(done, /<text|NaN|undefined|>false</, ref);
  }
});

test('las preguntas de imagen llevan texto para quien no ve, y ninguna familia de dibujos sobra', { skip }, () => {
  assert.equal(images.length, 120);
  for (const q of images) if (q.img) assert.ok(q.alt, q.id);
  const used = new Set(pictures([...images, ...read('format-questions'), ...read('sound-questions')]).map((ref) => ref.split(':')[0]));
  assert.deepEqual(FAMILIES.filter((id) => !used.has(id)), []);
});

test('buscaminas: solo hay una manera de poner las minas, y es la que se pregunta', () => {
  for (const { q, parts: [board], right } of withBoard('minas')) {
    const rows = board.split('/').map((r) => [...r]), hidden = rows.flatMap((r, y) => r.flatMap((c, x) => (/[w-z]/.test(c) ? [[x, y]] : []))), good = [];
    for (let bits = 0; bits < 2 ** hidden.length; bits++) {
      const mines = hidden.filter((_, i) => bits & (1 << i));
      if (rows.every((r, y) => r.every((c, x) => !/\d/.test(c) || mines.filter(([mx, my]) => Math.abs(mx - x) < 2 && Math.abs(my - y) < 2).length === Number(c)))) good.push(mines.map(([x]) => 'ABCD'[x]).join(''));
    }
    assert.equal(good.length, 1, q.id);
    assert.equal(right === true ? q.q.match(/la (\w) y la (\w)/).slice(1).join('') : right.match(/\b[A-D]\b/g).join(''), good[0], q.id);
  }
});

test('burbujas: explotan las que se cuentan, y caen las que se quedan colgando', () => {
  assert.equal(byId('2-108').o[byId('2-108').a], '5'); assert.equal(byId('3-126').o[byId('3-126').a], '6');
  const count = (ref, ch) => ref.split(':')[1].split(ch).length - 1;
  assert.equal(count(byId('2-108').img, 'v') + 1, 5);       // todas las verdes se tocan, y la tuya
  const [, ...below] = byId('3-126').img.split(':')[1].split('/');
  assert.equal(count(byId('3-126').img, 'r') + 1 + below.join('').replace(/[0r]/g, '').length, 6);
});

test('luces, fichas, suelo pintado y corazones: la cuenta sale del tablero', () => {
  const press = (board, x, y) => board.map((r, j) => r.map((v, i) => (Math.abs(i - x) + Math.abs(j - y) < 2 ? !v : v)));
  for (const { q, parts: [board, letters], right } of withBoard('luces')) {
    const lit = board.split('/').map((r) => [...r].map((c) => c === '1')), spots = letters.replace('letras=', '').split(',').map((s) => [s[1] - 1, s[0] - 1]), on = (b) => b.flat().filter(Boolean).length;
    if (lit.flat().some(Boolean)) assert.deepEqual(spots.flatMap(([x, y], i) => (on(press(lit, x, y)) ? [] : [`La ${'ABCD'[i]}`])), [right], q.id);
    else assert.equal(on(press(lit, ...spots[0])), Number(right), q.id);
  }
  const over = byId('4-130').img.split(':')[1].split('/').map((r) => r.split(','));
  assert.ok(over.some((r, y) => r.some((v, x) => v === r[x + 1] || v === over[y + 1]?.[x])), 'quedan dos fichas iguales juntas');
  assert.equal(byId('4-130').a, false);
  assert.equal(byId('4-113').img.split(':')[1].split(',').reduce((sum, n) => sum + Number(n), 0), 256);
  const paint = byId('2-109').img; assert.equal(paint.slice(14).split('m').length, paint.slice(14).split('a').length);
  assert.equal(byId('2-104').img, 'corazones:13');           // seis llenos y medio, como dice su texto
});

test('tetris: filas llenas contadas en el tablero', () => {
  const full = (rows) => rows.filter((r) => !r.includes('0')).length, board = (n) => byId(n).img.split(':')[1].split('/');
  assert.equal(byId('1-103').o[byId('1-103').a], `${full(board('1-103'))} filas`);
  const col = Number(byId('3-124').img.match(/col=(\d)/)[1]);
  assert.equal(byId('3-124').o[byId('3-124').a], String(full(board('3-124').map((r) => r.slice(0, col) + 'x' + r.slice(col + 1)))));
});

test('un dibujo mal escrito dice qué falla', { skip }, () => {
  for (const ref of ['cacharro:nada', 'tetro:nada', 'pong:nada', 'vista:nada']) assert.throws(() => svg(ref), /nada/);
});
