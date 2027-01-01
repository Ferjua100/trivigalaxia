// Dibujos de Planeta Golazo: se pintan todos, pesan poco, ninguno sobra y todas las preguntas piden dibujos que existen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let tools = null, F = null;
try { tools = await import('../../tools/images/build.mjs'); F = await tools.cargarFamilias(); } catch (e) { if (!/MODULE_NOT_FOUND/.test(e.code)) throw e; /* sin las herramientas de dibujo instaladas */ }
const skip = F ? false : 'faltan las herramientas de dibujo';
const FAMILIES = ['campo', 'gol', 'fuera-de-juego', 'tactica', 'cuadro', 'gesto', 'jugada', 'balon', 'camiseta', 'cosa-futbol'];
const svg = (ref) => tools.dibujar(F, ref).svg;
const read = (folder) => JSON.parse(readFileSync(new URL(`../../content/${folder}/futbol.json`, import.meta.url), 'utf8')).questions;
const pictures = (questions) => questions.flatMap((q) => [q.img, ...(q.oi ?? [])]).filter(Boolean);

test('todos los dibujos de Golazo se pintan, sin letra suelta y por debajo del tope de peso', { skip }, async () => {
  for (const id of FAMILIES) for (const name of F.get(id).list()) {
    const done = String(await tools.optimizar(svg(`${id}:${name}`)));
    assert.ok(done.length < 15_000, `${id}:${name} pesa ${done.length}`);
    assert.doesNotMatch(done, /<text|NaN|undefined|>false</, `${id}:${name}`);
  }
});

test('cada dibujo propio se usa en alguna pregunta, y todas las preguntas piden dibujos que existen', { skip }, () => {
  const images = read('image-questions');
  assert.equal(images.length, 120);
  const used = new Set(pictures([...images, ...read('sound-questions')]));
  for (const ref of used) assert.ok(svg(ref), ref);
  for (const q of images) if (q.img) assert.ok(q.alt, q.id);
  for (const id of FAMILIES) for (const name of F.get(id).list()) assert.ok(used.has(`${id}:${name}`), `${id}:${name} no lo usa nadie`);
});

test('un dibujo mal escrito dice qué falla', { skip }, () => {
  assert.throws(() => svg('balon:nada'), /nada/);
  assert.throws(() => svg('fuera-de-juego:nada'), /nada/);
});
