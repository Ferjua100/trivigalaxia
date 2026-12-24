// Escalera estelar (docs/ESCALERA.md): las constantes compartidas cumplen lo que decidió el dueño. Si un número de la tabla cambia,
// estas cuentas dicen si sigue dentro de las reglas.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROL, DIFFICULTIES, DIFFICULTY_IDS, ECONOMY, GRADES, LADDER, LADDER_LIFELINES, MAX_DIFFICULTY, SOLO_MODES,
  autoMaxDifficulty, gradeToDifficulty, ladderCoins, ladderDifficulties, ladderPoints, ladderSafeStep, ladderTier,
} from '../../shared/constants.js';
import { SOLO_RULES } from '../../server/services/solo/rules.js';

const perCorrect = (d) => Math.round(ECONOMY.coinsPerCorrect * DIFFICULTIES[d].mult);
/** Monedas de una Partida rápida perfecta de dificultad fija: sus aciertos y el bonus. */
const perfectQuick = (d) => SOLO_MODES.classic.questions * perCorrect(d) + ECONOMY.coinsPerfectGame;
const steps = Array.from({ length: LADDER.steps }, (_, i) => i + 1);
const increments = (list) => list.map((value, i) => value - (list[i - 1] ?? 0));

test('escalera: el modo existe, tiene 15 peldaños, dos estaciones y el profe lo puede apagar', () => {
  assert.equal(SOLO_MODES.ladder.id, 'ladder');
  assert.equal(SOLO_MODES.ladder.name, 'Escalera estelar');
  assert.equal(SOLO_MODES.ladder.questions, LADDER.steps);
  assert.equal(LADDER.steps, 15);
  assert.deepEqual([...LADDER.safeSteps], [5, 10]);
  assert.equal(LADDER.tierSize * 3, LADDER.steps);
  assert.equal(LADDER.minQuestions, LADDER.steps, 'sin repetir, hacen falta tantas preguntas como peldaños');
  assert.ok(CONTROL.switchableModes.includes('ladder'));
  assert.deepEqual([...LADDER.lifelines], ['half', 'crowd', 'lumi']);
  assert.deepEqual(Object.keys(LADDER_LIFELINES), [...LADDER.lifelines]);
  for (const id of LADDER.lifelines) assert.equal(LADDER_LIFELINES[id].id, id);
  assert.equal(LADDER.suspenseMs.length, 3);
  assert.ok(LADDER.suspenseMs.every((ms, i) => ms >= 1000 && ms <= 4000 && ms >= (LADDER.suspenseMs[i - 1] ?? 0)), 'unos segundos, y más arriba, más suspense');
});

test('escalera: los premios crecen deprisa hacia arriba y la cima no pasa de tres Partidas rápidas perfectas', () => {
  assert.deepEqual(Object.keys(LADDER.coins).map(Number), DIFFICULTY_IDS);
  for (const d of DIFFICULTY_IDS) {
    const table = LADDER.coins[d];
    assert.equal(table.length, LADDER.steps);
    assert.ok(table.every((coins) => Number.isInteger(coins) && coins > 0));
    const ups = increments(table);
    assert.ok(ups.every((up) => up > 0), `tabla ${d}: cada peldaño vale más que el anterior`);
    assert.ok(ups.every((up, i) => up >= (ups[i - 1] ?? 0)), `tabla ${d}: cada subida es al menos como la anterior`);
    assert.ok(table.at(-1) <= 3 * perfectQuick(d), `tabla ${d}: la cima (${table.at(-1)}) no pasa de 3 × ${perfectQuick(d)}`);
    assert.equal(table[4], 5 * perCorrect(d), `tabla ${d}: la primera estación vale lo que 5 aciertos de una Partida rápida`);
    assert.equal(table[9], perfectQuick(d), `tabla ${d}: la segunda estación vale una Partida rápida perfecta`);
    assert.equal(table[14], 3 * perfectQuick(d), `tabla ${d}: la cima vale tres`);
    assert.ok(table[14] - table[9] > table[9], `tabla ${d}: el último tramo da más que los dos primeros juntos`);
    assert.ok(table.at(-1) <= ECONOMY.dailyGameCoinCap);
    if (d > 1) assert.ok(table.every((coins, i) => coins > LADDER.coins[d - 1][i]), `tabla ${d}: más difícil, más premio en todos los peldaños`);
  }
  assert.deepEqual(DIFFICULTY_IDS.map((d) => LADDER.coins[d].at(-1)), [165, 225, 255, 315]);
});

test('escalera: los puntos del peldaño caben en lo que una partida suma a la clasificación semanal', () => {
  assert.equal(LADDER.points.length, LADDER.steps);
  assert.ok(increments([...LADDER.points]).every((up, i, ups) => up > 0 && up >= (ups[i - 1] ?? 0)));
  for (const d of DIFFICULTY_IDS) {
    for (const step of steps) {
      assert.equal(ladderPoints(d, step), LADDER.points[step - 1] * DIFFICULTIES[d].mult, 'sin decimales que redondear');
      assert.ok(Number.isInteger(ladderPoints(d, step)));
    }
    assert.ok(ladderPoints(d, LADDER.steps) <= SOLO_RULES.maxWeeklyPointsPerGame);
  }
  assert.equal(ladderPoints(MAX_DIFFICULTY, LADDER.steps), SOLO_RULES.maxWeeklyPointsPerGame);
});

test('escalera: premio, puntos, estación y tramo de cada peldaño', () => {
  for (const d of DIFFICULTY_IDS) {
    assert.equal(ladderCoins(d, 0), 0);
    assert.equal(ladderPoints(d, 0), 0);
    for (const step of steps) assert.equal(ladderCoins(d, step), LADDER.coins[d][step - 1]);
  }
  assert.equal(ladderCoins(9, 5), 0, 'una tabla que no existe no da nada');
  assert.deepEqual([0, 1, 4, 5, 6, 9, 10, 11, 14, 15].map(ladderSafeStep), [0, 0, 0, 5, 5, 5, 10, 10, 10, 10]);
  assert.deepEqual(steps.map(ladderTier), [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2]);
});

test('escalera: la dificultad sube un nivel cada cinco preguntas; a mano hasta Experto y con la Automática hasta el tope del curso', () => {
  const plan = (difficulty, grade) => ladderDifficulties(difficulty, grade).join('');
  assert.equal(plan(1, 1), '111112222233333');
  assert.equal(plan(2, 1), '222223333344444', 'elegida a mano no depende del curso');
  assert.equal(plan(3, 6), '333334444444444');
  assert.equal(plan(4, 3), '444444444444444');
  assert.equal(plan('auto', 1), '111112222233333');
  assert.equal(plan('auto', 2), '111112222233333');
  assert.equal(plan('auto', 3), '222223333333333', '3.º y 4.º no llegan a Experto con la Automática');
  assert.equal(plan('auto', 4), '222223333333333');
  assert.equal(plan('auto', 5), '333334444444444');
  assert.equal(plan('auto', 6), '333334444444444');
  for (const grade of GRADES) {
    const auto = ladderDifficulties('auto', grade);
    assert.equal(auto.length, LADDER.steps);
    assert.equal(auto[0], gradeToDifficulty(grade));
    assert.ok(Math.max(...auto) <= autoMaxDifficulty(grade));
    for (const d of DIFFICULTY_IDS) {
      const chosen = ladderDifficulties(d, grade);
      assert.ok(chosen.every((q, i) => q >= d && q <= MAX_DIFFICULTY && q >= (chosen[i - 1] ?? 0)));
    }
  }
});
