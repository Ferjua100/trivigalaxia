// Dibujos de Planeta Compás: se pintan todos, ninguno sobra, pesan poco y lo que se cuenta o se compara está de verdad en el dibujo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let tools = null, F = null;
try { tools = await import('../../tools/images/build.mjs'); F = await tools.cargarFamilias(); } catch (e) { if (!/MODULE_NOT_FOUND/.test(e.code)) throw e; /* sin las herramientas de dibujo instaladas */ }
const skip = F ? false : 'faltan las herramientas de dibujo';
const FAMILIES = ['parte-musica', 'cosa-musica', 'aparato-musica', 'lupa-musica', 'partitura', 'danza', 'camino', 'compas'];
const svg = (ref) => tools.dibujar(F, ref).svg;
const read = (folder) => JSON.parse(readFileSync(new URL(`../../content/${folder}/musica.json`, import.meta.url), 'utf8')).questions;
const pictures = (questions) => questions.flatMap((q) => [q.img, ...(q.oi ?? [])]).filter(Boolean);

test('todos los dibujos de Compás se pintan, sin letra suelta y por debajo del tope de peso', { skip }, async () => {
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
  assert.throws(() => svg('camino:nada'), /nada/);
  assert.throws(() => svg('compas:negra+nada'), /nada/);
});

test('los ritmos dicen lo que dice la pregunta: cuántos pulsos tiene cada uno', () => {
  const PULSES = { negra: 1, blanca: 2, redonda: 4, corcheas: 1, corchea: 0.5, 'negra-puntillo': 1.5, silencio: 1 };
  const sum = (ref) => ref.slice('compas:'.length).split('+').reduce((n, k) => n + PULSES[k], 0);
  const images = read('image-questions'), wrong = images.find((q) => q.q.includes('cuatro pulsos justos')), gap = images.find((q) => q.img === 'compas:negra+corcheas+hueco+negra'), dot = images.find((q) => q.img === 'partitura:puntillo-hueco');
  assert.deepEqual(wrong.oi.map(sum).map((n) => n !== 4), [0, 1, 2, 3].map((i) => i === wrong.a));
  assert.equal(sum('compas:negra+corcheas+negra') + 1, 4); assert.equal(gap.o[gap.a], 'Una negra');
  assert.equal(sum('compas:negra-puntillo') + PULSES.corchea, 2); assert.equal(dot.o[dot.a], 'Una corchea');
  const beats = images.find((q) => q.q.includes('cuatro palmadas iguales'));
  assert.equal(beats.oi[beats.a], 'compas:negra+negra+negra+negra');
});
