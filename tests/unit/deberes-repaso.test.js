// Repasar los fallos (docs/DEBERES.md §10): content/parecidas.json, qué fallos tocan y las parecidas de un paquete propio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { REJECTED, readQuestions, rightText } from '../../tools/similar-questions.mjs';
import { choose, likeness } from '../../server/services/assignments/review.js';

const file = new URL('../../content/parecidas.json', import.meta.url);

test('parecidas.json: existen, son otras, del mismo planeta, igual o más fáciles, y sin sonido', () => {
  const { v, similar } = JSON.parse(readFileSync(file, 'utf8')), byId = new Map(readQuestions().map((q) => [q.id, q]));
  assert.equal(v, 1);
  const ids = Object.keys(similar);
  assert.ok(ids.length > 3000, `${ids.length}`);
  for (const id of ids) {
    const q = byId.get(id), others = similar[id];
    assert.ok(q, id);
    assert.ok(others.length >= 1 && others.length <= 3 && new Set(others).size === others.length, id);
    for (const other of others) {
      const o = byId.get(other);
      assert.ok(o && other !== id, `${id} → ${other}`);
      assert.ok(o.d <= q.d, `${id} → ${other}: más difícil`);
      assert.equal(o.pack, q.pack, `${id} → ${other}`);
      assert.ok(o.q !== q.q || rightText(o) !== rightText(q), `${id} → ${other}: es la misma`);
      assert.ok(!o.snd, `${id} → ${other}: lleva sonido`);
    }
  }
});

test('las parejas malas que se quitaron a mano no han vuelto', () => {
  const { similar } = JSON.parse(readFileSync(file, 'utf8'));
  assert.ok(REJECTED.length >= 17);
  for (const [id, other] of REJECTED) assert.ok(!similar[id]?.includes(other), `${id} → ${other}`);
});

test('qué fallos tocan: repartidos entre paradas, primero los que tienen con qué practicar, y las mismas al final', () => {
  const at = (task, rank, n) => ({ task, rank, n, first: true }), of = (list) => list.map(({ task, rank, n }) => [task, rank, n]);
  // Tres de la parada 1 con parecida y una de la 2: entra también la 2
  assert.deepEqual(of(choose([at(1, 0, 'a'), at(1, 0, 'b'), at(1, 0, 'c'), at(2, 0, 'd')], 3)), [[1, 0, 'a'], [2, 0, 'd'], [1, 0, 'b']]);
  // Las que no tienen parecida solo entran si faltan, y se ponen al final
  assert.deepEqual(of(choose([at(1, 2, 'a'), at(2, 1, 'b'), at(1, 0, 'c')], 3)), [[1, 0, 'c'], [2, 1, 'b'], [1, 2, 'a']]);
  assert.deepEqual(of(choose([at(1, 2, 'a'), at(1, 0, 'c')], 1)), [[1, 0, 'c']]);
  // En «mirar 3 con calma», antes las de a ciegas aunque no tengan parecida
  assert.deepEqual(of(choose([{ ...at(1, 0, 'a'), first: false }, at(1, 2, 'b')], 1)), [[1, 2, 'b']]);
  assert.equal(choose([at(1, 0, 'a')], 5).length, 1);
  assert.deepEqual(choose([], 3), []);
});

test('en un paquete propio: el mismo enunciado con otros números, o la mitad de las palabras; lo demás, no', () => {
  const q = (text, o = ['uno', 'dos', 'tres', 'cuatro'], a = 0) => ({ t: 'multiple', q: text, o, a });
  assert.ok(likeness(q('¿Cuánto mide una cuerda de 12 metros más 5?'), q('¿Cuánto mide una cuerda de 30 metros más 8?')) > 0);
  assert.ok(likeness(q('¿Qué planta crece en el desierto caliente?', ['El cactus']), q('¿Qué animal vive en el desierto caliente y crece despacio?', ['El camello'])) > 0);
  assert.equal(likeness(q('¿Cuál es la capital de Francia?', ['París']), q('¿Cuántas patas tiene una araña?', ['Ocho'])), 0);
  assert.equal(likeness(q('¿12 + 5?'), q('¿30 − 8?')), 0, 'solo números y signos no dicen de qué va');
});

test('el archivo está donde lo busca el servidor', () => assert.ok(existsSync(file)));
