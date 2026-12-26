// La ficha y el informe (docs/DEBERES.md §13.6): cuándo hay gráfica, cuándo se dice «Va mejor» o «Le cuesta más», y qué «le sale».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeOf, nowOf, trendOf } from '../../server/services/assignments/insight.js';
import { ALL_IDEAS, homeIdeas, ideaFor } from '../../shared/home-ideas.js';
import { readFileSync } from 'node:fs';

const day = (n) => new Date(Date.UTC(2026, 9, 1) + n * 86_400_000).toISOString().slice(0, 10);
const MATES = { id: 'pack:mates', kind: 'pack', label: 'Matemáticas', plural: false };
/** `total` respuestas del día `at`, con `right` bien. */
const rows = (at, right, total, { d = 2, level = 1, keys = [MATES] } = {}) => Array.from({ length: total }, (_, i) => ({ day: day(at), d, level, correct: i < right, keys }));

test('la gráfica: tramos de dos semanas con 20 respuestas o más, y tres como mínimo', () => {
  const list = [...rows(0, 11, 20), ...rows(14, 14, 20), ...rows(28, 16, 20)];
  assert.deepEqual(trendOf(list), { difficulty: 2, points: [{ day: day(0), pct: 55, answers: 20 }, { day: day(14), pct: 70, answers: 20 }, { day: day(28), pct: 80, answers: 20 }] });
  assert.equal(trendOf(list.slice(1)), null, 'con 59 respuestas aún no se ve');
  assert.equal(trendOf([...rows(0, 20, 40), ...rows(14, 20, 40)]), null, 'dos tramos no son una evolución');
  // Se juntan hasta llegar a 20, y lo que sobra al final va con el último
  const thin = [0, 14, 28, 42, 56, 70].flatMap((at) => rows(at, 8, 11));
  assert.deepEqual(trendOf(thin).points.map((point) => point.answers), [22, 22, 22]);
  assert.deepEqual(trendOf([...list, ...rows(42, 5, 5)]).points.map((point) => point.answers), [20, 20, 25]);
  assert.equal(trendOf([]), null);
});

test('la gráfica no mezcla dificultades: quien pasa de fáciles a medias no parece ir a peor', () => {
  const list = [0, 14, 28].flatMap((at) => [...rows(at, 14, 20), ...rows(at, 3, 15, { d: 3 })]);
  assert.deepEqual([trendOf(list).difficulty, trendOf(list).points.map((point) => point.pct)], [2, [70, 70, 70]]);
});

test('va mejor, igual o le cuesta más: 30 en cada mitad y 20 puntos', () => {
  const period = { from: day(0), to: day(60) }, change = (before, now) => changeOf([...rows(5, ...before), ...rows(50, ...now)], period);
  assert.deepEqual(change([14, 30], [20, 30]), { change: 'up', now: [20, 30], before: [14, 30] }, '20 puntos justos');
  assert.equal(change([14, 30], [19, 30]).change, 'same');
  assert.deepEqual(change([25, 30], [18, 30]), { change: 'down', now: [18, 30], before: [25, 30] });
  assert.equal(change([25, 30], [5, 29]).change, null);
  assert.equal(changeOf([...rows(5, 25, 30), ...rows(50, 10, 30, { d: 3 })], period).change, null, 'nunca con dificultades distintas');
  assert.deepEqual(changeOf([], period), { change: null, now: [0, 0], before: [0, 0] });
});

test('a quien no ha cambiado nada, «Le cuesta más» le sale menos del 8 % de las veces', () => {
  let s = 7;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }, period = { from: day(0), to: day(60) };
  for (const p of [0.5, 0.65, 0.8]) {
    for (const total of [30, 45]) {
      let down = 0;
      const half = (at) => Array.from({ length: total }, () => ({ day: day(at), d: 2, correct: rnd() < p, keys: [MATES] }));
      for (let i = 0; i < 4000; i += 1) if (changeOf([...half(5), ...half(50)], period).change === 'down') down += 1;
      assert.ok(down / 4000 < 0.08, `acierta ${p}, ${total} respuestas: ${(down / 40).toFixed(1)} %`);
    }
  }
});

test('«Le sale» solo con las de su curso; con más fáciles, «está aprendiendo»', () => {
  assert.deepEqual(nowOf(rows(1, 10, 12)).good.map((line) => [line.id, line.right, line.total]), [['pack:mates', 10, 12]]);
  assert.deepEqual(nowOf(rows(1, 11, 11)).good, [], '11 respuestas no bastan');
  const easy = nowOf(rows(1, 14, 15, { d: 1, level: 0 }));
  assert.deepEqual(easy.good, []);
  assert.equal(easy.learning[0].label, 'Matemáticas: le salen las primeras, vamos a por las de su curso');
  assert.deepEqual(easy.easyOnly.map((key) => key.label), ['Matemáticas'], 'y se avisa a su docente');
  assert.deepEqual(nowOf([...rows(1, 14, 15, { d: 1, level: 0 }), ...rows(1, 3, 5)]).easyOnly, [], '5 de 20 ya no es «casi todo fáciles»');
  const table = { id: 'calc:tabla-5', kind: 'calc', label: 'la tabla del 5', plural: false };
  assert.deepEqual(nowOf(rows(1, 4, 5, { keys: [table] })).good.map((line) => line.label), ['la tabla del 5'], 'en cálculo, 5 bastan');
  assert.deepEqual(nowOf(rows(1, 5, 5, { keys: [table], level: 0 })).good, []);
  assert.deepEqual(nowOf(rows(1, 1, 5, { keys: [table] })).hard.map((line) => [line.label, line.right, line.total]), [['la tabla del 5', 1, 5]]);
  assert.deepEqual(nowOf(rows(1, 8, 12)).learning.map((line) => line.label), ['Matemáticas'], 'ni le sale ni le cuesta: está en ello');
});

test('ideas para casa: siempre dos, para cada contenido, y sin palabras que la hoja no puede llevar', () => {
  const all = Object.values(ALL_IDEAS).flatMap((group) => Object.values(group));
  for (const idea of all) {
    assert.ok(idea.length <= 130, `cabe en dos líneas: ${idea}`);
    assert.doesNotMatch(idea, /dificultad|retraso|d[ée]ficit|necesidad|refuerzo|nivel|hij[oa]|\bniñ[oa]/i, idea);
  }
  for (const pack of ['mates', 'lengua']) {
    for (const { id } of JSON.parse(readFileSync(new URL(`../../content/conceptos/${pack}.json`, import.meta.url), 'utf8')).concepts) if (id !== 'otras') assert.ok(ideaFor(`concept:${pack}:${id}`), `falta la idea de ${pack} · ${id}`);
  }
  assert.match(ideaFor('calc:tabla-7'), /tabla del 7/);
  assert.match(ideaFor('calc:division-4'), /entre 4/);
  assert.deepEqual(homeIdeas({}), ALL_IDEAS.ALWAYS);
  assert.deepEqual(homeIdeas({ learning: [{ id: 'calc:resta-llevando' }], topics: [{ id: 'pack:custom:7' }] }), [ideaFor('calc:resta-llevando'), ALL_IDEAS.ALWAYS[0]]);
});
