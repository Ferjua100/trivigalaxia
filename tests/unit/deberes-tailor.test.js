// «A medida» (docs/DEBERES.md §3.2 y §21, 1): qué receta y qué preguntas le tocan a cada persona. Funciones puras.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSIGNMENTS } from '../../shared/assignments.js';
import { createRng } from '../../server/lib/rng.js';
import { BASE, counts, deal, estimate, fold, recipeFor, recipeP, RECIPES, topOf } from '../../server/services/assignments/tailor.js';

const D = [1, 2, 3, 4], total = (list) => list.reduce((a, b) => a + b, 0);
const bagOf = (sizes) => Object.fromEntries(sizes.map((n, i) => [i + 1, Array.from({ length: n }, (_, k) => `b${i + 1}-${k}`)]));
const levelOf = (key) => Number(key[1]);
const rows = (answers, share, d = 2, ageDays = 3) => [{ d, answers, correct: Math.round(answers * share), ageDays }];

test('las recetas suman 10 y counts() reparte 5, 10, 15 y 20', () => {
  for (let r = 0; r < RECIPES.length; r += 1) for (const n of ASSIGNMENTS.counts) assert.equal(total(counts(r, n)), n, `receta ${r}, ${n}`);
  assert.deepEqual([counts(1, 10), counts(1, 5), counts(4, 5)], [[7, 3, 0, 0], [4, 1, 0, 0], [1, 2, 2, 0]], 'con empate, la más fácil');
});

test('con menos de 8 respuestas, la receta de su curso; el ajuste no la saca de sus topes', () => {
  for (let grade = 1; grade <= 6; grade += 1) {
    assert.equal(recipeFor({ grade }).r, BASE[grade]);
    assert.equal(recipeFor({ grade, own: rows(4, 0), others: rows(3, 0) }).r, BASE[grade], '7 respuestas, todas mal');
    assert.equal(recipeFor({ grade, shift: -9 }).r, 0);
    assert.equal(recipeFor({ grade, shift: 9 }).r, topOf(grade));
  }
});

test('quien acierta casi todo sube y quien falla mucho baja; lo viejo pesa menos', () => {
  const hard = recipeFor({ grade: 4, own: rows(60, 0.98) }).r, easy = recipeFor({ grade: 4, own: rows(60, 0.35) }).r;
  assert.ok(hard > BASE[4] && easy < BASE[4], `${easy} < ${BASE[4]} < ${hard}`);
  assert.ok(estimate(rows(40, 0.3, 2, 300), 1.9, 0.9) > estimate(rows(40, 0.3, 2, 3), 1.9, 0.9), 'un fallo de hace meses se acerca al punto de partida');
  assert.ok(recipeFor({ grade: 4, own: rows(10, 0.9), others: rows(200, 0.95) }).r >= recipeFor({ grade: 4, own: rows(10, 0.9) }).r, 'lo de otros temas ayuda a situarse');
  for (let r = 1; r < RECIPES.length; r += 1) assert.ok(recipeP(2, r) < recipeP(2, r - 1), 'cada receta cuesta un poco más que la anterior');
});

test('una dificultad apagada pasa a la encendida más cercana, primero hacia abajo', () => {
  assert.deepEqual(fold([0, 4, 6, 0], [1, 3]), [4, 0, 6, 0]);
  assert.deepEqual(fold([0, 0, 4, 6], [1, 2, 3]), [0, 0, 10, 0]);
  assert.deepEqual(fold([10, 0, 0, 0], [3]), [0, 0, 10, 0]);
});

test('siempre N distintas, con sus comunes, sus fallos dentro del tope y ninguna apagada', () => {
  const rng = createRng(7);
  for (const count of ASSIGNMENTS.counts) for (let grade = 1; grade <= 6; grade += 1) for (const allowed of [D, [1, 2, 3], [2, 3], [1, 3]]) {
    const usual = fold([Number(grade < 3), Number(grade === 3 || grade === 4), Number(grade > 4), 0], allowed).indexOf(1) + 1;
    const common = Array.from({ length: ASSIGNMENTS.common[count] }, (_, i) => ({ key: `c${usual}-${i}`, d: usual }));
    const people = Array.from({ length: 12 }, (_, i) => ({
      userId: i + 1, r: rng.int(0, topOf(grade)), s: i % 3, seen: new Set([`b${allowed[0]}-1`, `b${allowed[0]}-2`]),
      own: Array.from({ length: 9 }, (__, k) => ({ key: `m${allowed[k % allowed.length]}-${i}-${k}`, d: allowed[k % allowed.length] })),
    }));
    const need = [0, 0, 0, 0];
    for (const { r } of people) fold(counts(r, count), allowed).forEach((n, i) => { need[i] = Math.max(need[i], n); });
    // Bolsa justa: lo que pide la receta más cargada, ni una más
    const input = { people, bag: bagOf(need), common, count, seed: `x${grade}`, ownMax: ASSIGNMENTS.own[count], allowed }, dealt = deal(input);
    assert.deepEqual([...deal(input)], [...dealt], 'misma semilla, mismo reparto');
    for (const [userId, { keys, own, s, r }] of dealt) {
      const mine = keys.filter((key) => key[0] === 'm').length;
      assert.deepEqual([keys.length, new Set(keys).size], [count, count], `${count} · ${grade}.º · ${allowed}`);
      assert.ok(common.every(({ key }) => keys.includes(key)) && keys.filter((key) => key[0] === 'c').length === common.length);
      assert.ok(mine === own && own <= ASSIGNMENTS.own[count]);
      assert.ok(keys.every((key) => allowed.includes(levelOf(key))));
      assert.deepEqual([r, s], [people[userId - 1].r, people[userId - 1].s]);
      const sorted = keys.map(levelOf).sort((a, b) => a - b);
      assert.deepEqual([levelOf(keys[0]), levelOf(keys.at(-1))], sorted.slice(0, 2), 'empieza por la más fácil y acaba por la segunda más fácil');
    }
  }
});

test('reparte sin repetir a quien ya la ha visto mientras haya otras', () => {
  const seen = new Set(['b1-0', 'b1-1', 'b1-2', 'b1-3', 'b1-4']);
  const { keys } = deal({ people: [{ userId: 1, r: 0, seen }], bag: bagOf([10, 0, 0, 0]), count: 5, seed: 1 }).get(1);
  assert.ok(keys.every((key) => !seen.has(key)));
  const other = deal({ people: [{ userId: 1, r: 0 }], bag: bagOf([10, 0, 0, 0]), count: 5, seed: 2 }).get(1);
  assert.notDeepEqual(other.keys, deal({ people: [{ userId: 1, r: 0 }], bag: bagOf([10, 0, 0, 0]), count: 5, seed: 1 }).get(1).keys, 'otra semilla, otro reparto');
});
