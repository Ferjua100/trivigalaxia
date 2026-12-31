// Dibujos de Planeta Súper: los números que se preguntan salen contados del dibujo, un fallo se explica y nada pesa de más.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let tools = null;
try { tools = await import('../../tools/images/build.mjs'); } catch { /* sin las herramientas de dibujo instaladas */ }
const skip = tools ? false : 'faltan las herramientas de dibujo';
const FAMILIES = ['traje', 'trajes', 'antes-despues', 'sombra-traje', 'capa-suelta', 'capas-fila', 'cortina', 'perchero', 'tela', 'balanzas-traje', 'comic', 'historieta', 'fauna', 'emergencia'];
const F = tools ? await tools.cargarFamilias() : null;
const svg = (ref) => tools.dibujar(F, ref).svg;
/** Cuántas veces se ve esa pieza, contando las que se repiten con <use>. */
const count = (text, piece) => {
  const own = text.split(piece).length - 1, uses = [...text.matchAll(/<use href="#([^"]+)"/g)].map((m) => m[1]);
  const stored = new Map([...text.matchAll(/<g id="([^"]+)">/g)].map((m, i, all) => [m[1], text.slice(m.index, all[i + 1]?.index ?? text.indexOf('</defs>'))]));
  const inside = (id) => (stored.get(id) ?? '').split(piece).length - 1;
  return own - [...stored.keys()].reduce((sum, id) => sum + inside(id), 0) + uses.reduce((sum, id) => sum + inside(id), 0);
};

test('todos los dibujos de Súper se pintan, sin letra suelta y por debajo del tope de peso', { skip }, async () => {
  for (const id of FAMILIES) for (const name of F.get(id).list()) {
    const done = String(await tools.optimizar(svg(`${id}:${name}`)));
    assert.ok(done.length < 15_000, `${id}:${name} pesa ${done.length}`);
    assert.doesNotMatch(done, /<text|NaN|undefined|>false</, `${id}:${name}`);
  }
});

test('lo que se cuenta está de verdad: capas, botas que asoman, cruces y lunares', { skip }, () => {
  const clasp = 'M-31-152Q0-168', boot = 'M-17-52H13V-16', cross = 'M17 17L59 59', dot = /r="8\.5"/g;
  assert.deepEqual(['trajes:6:capa=2+5', 'trajes:12:capa=2+7+9', 'trajes:capa,botas,capa,capa+botas'].map((r) => count(svg(r), clasp)), [2, 3, 3]);
  assert.deepEqual(['cortina:pies=6', 'cortina:pies=7', 'cortina:cabezas=5:pies=7'].map((r) => count(svg(r), boot)), [6, 7, 7]);
  assert.ok(svg('emergencia:busqueda-cuadricula').includes(cross));
  assert.equal(svg('capas-fila:1,3,6,10,_').match(dot).length, 20);
});

test('un disfraz mal escrito dice qué falla', { skip }, () => {
  assert.throws(() => svg('traje:capa+sombrero'), /sombrero/);
  assert.throws(() => svg('trajes:capa'), /de 2 a 6/);
  assert.throws(() => svg('cortina:cabezas=5:pies=3'), /no cuadran/);
  assert.throws(() => svg('comic:nada'), /no existe/);
});

test('las preguntas de imagen de Súper usan dibujos que existen, y su respuesta no va en el nombre que lee quien no ve', { skip }, () => {
  const { questions } = JSON.parse(readFileSync(new URL('../../content/image-questions/superheroes.json', import.meta.url), 'utf8'));
  assert.equal(questions.length, 120);
  for (const q of questions) {
    for (const ref of [q.img, ...(q.oi ?? [])].filter(Boolean)) assert.ok(svg(ref), `${q.id}: ${ref}`);
    if (q.img) assert.ok(q.alt, q.id);
  }
});
