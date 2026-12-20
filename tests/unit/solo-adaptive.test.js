// Dificultad de las partidas individuales: adaptativa, curva de supervivencia y rampa del jefe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADAPTIVE } from '../../shared/constants.js';
import { adaptiveStep, bossDifficulties, createAdaptive, startingDifficulty, survivalDifficulty } from '../../server/services/adaptive.js';

/** Aplica una serie de respuestas (true = acierto) y devuelve el nivel final y los cambios. */
function run(level, answers) {
  let adaptive = createAdaptive();
  const changes = [];
  for (const correct of answers) {
    const step = adaptiveStep(level, adaptive, correct);
    ({ level, adaptive } = step);
    changes.push(step.change);
  }
  return { level, adaptive, changes };
}

test('la dificultad de partida es la elegida o, en automático, la del curso', () => {
  assert.equal(startingDifficulty(1, 6), 1);
  assert.equal(startingDifficulty(3, 1), 3);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((grade) => startingDifficulty('auto', grade)), [1, 1, 2, 2, 3, 3]);
});

test('la adaptativa sube tras 3 aciertos seguidos y baja tras 2 fallos seguidos', () => {
  assert.equal(ADAPTIVE.upAfterCorrect, 3);
  assert.equal(ADAPTIVE.downAfterWrong, 2);
  assert.deepEqual(run(1, [true, true]).level, 1);
  assert.deepEqual(run(1, [true, true, true]), { level: 2, adaptive: { correctRun: 0, wrongRun: 0 }, changes: [0, 0, 1] });
  assert.deepEqual(run(2, [false]).level, 2);
  assert.deepEqual(run(2, [false, false]), { level: 1, adaptive: { correctRun: 0, wrongRun: 0 }, changes: [0, -1] });
});

test('un fallo corta la racha de aciertos y un acierto la de fallos', () => {
  assert.equal(run(1, [true, true, false, true, true]).level, 1);
  assert.equal(run(2, [false, true, false]).level, 2);
  assert.equal(run(1, [true, true, false, true, true, true]).level, 2);
});

test('al cambiar de dificultad las rachas empiezan de cero y no se sale de 1-3', () => {
  assert.equal(run(1, [true, true, true, true, true]).level, 2);
  assert.equal(run(1, Array(6).fill(true)).level, 3);
  const top = run(3, [true, true, true]);
  assert.equal(top.level, 3);
  assert.deepEqual(top.changes, [0, 0, 0]);
  const bottom = run(1, [false, false]);
  assert.equal(bottom.level, 1);
  assert.deepEqual(bottom.changes, [0, 0]);
});

test('supervivencia: un escalón más cada 5 aciertos, con tope en 3', () => {
  assert.deepEqual([0, 4, 5, 9, 10, 50].map((correct) => survivalDifficulty(1, correct)), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 5, 10].map((correct) => survivalDifficulty(2, correct)), [2, 3, 3]);
  assert.equal(survivalDifficulty(3, 0), 3);
});

test('jefe: dificultad creciente en tres tramos alrededor de la base', () => {
  assert.deepEqual(bossDifficulties(2, 12), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
  assert.deepEqual(bossDifficulties(1, 12), [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
  assert.deepEqual(bossDifficulties(3, 12), [2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3]);
  const ramp = bossDifficulties(2, 12);
  assert.deepEqual([...ramp].sort((a, b) => a - b), ramp, 'nunca baja');
});
