// Motor de partidas individuales a nivel de servicio (sin HTTP) y con un reloj falso: tiempos,
// puntos, tolerancia de red, adaptativa, supervivencia, contrarreloj y caducidad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTIES, ECONOMY, pointsForAnswer } from '../../shared/constants.js';
import { SOLO_RULES } from '../../server/services/solo/rules.js';
import { createTestContext, correctAnswerFor, wrongAnswerFor } from '../helpers.js';
import { assertNoLeak, installFakeClock } from '../solo-kit.js';

async function setup(t, { grade = 3 } = {}) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  assert.deepEqual(tc.ctx.loader.errors, []);
  const clock = installFakeClock(tc.ctx);
  const user = tc.createUser({ grade });
  const { games } = tc.services;
  /** Contesta la pregunta en curso: true acierta, false falla, null deja pasar el tiempo. */
  const reply = (question, how = true, extra = {}) => games.answer(user.id, {
    seq: question.seq, answer: how === null ? null : how ? correctAnswerFor(question) : wrongAnswerFor(question), ...extra,
  });
  const create = (input) => games.create(user, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...input });
  return { ...tc, clock, user, games, reply, create };
}

const isAppError = (code, reason) => (err) => {
  assert.equal(err.code, code, `esperaba ${code} y llegó ${err.code}: ${err.message}`);
  if (reason) assert.equal(err.details?.reason, reason);
  return true;
};

test('el tiempo por pregunta depende de la dificultad de la pregunta', async (t) => {
  const { create, games, user } = await setup(t);
  for (const difficulty of [1, 2, 3]) {
    const { question, game } = create({ difficulty });
    assert.equal(question.d, difficulty);
    assert.equal(question.timeLimitMs, DIFFICULTIES[difficulty].seconds * 1000);
    assert.equal(question.remainingMs, question.timeLimitMs);
    assert.equal(game.phase, 'question');
    games.abandon(user.id);
  }
});

test('los puntos se calculan en el servidor: velocidad según el reloj del servidor y combo', async (t) => {
  const { create, reply, clock } = await setup(t);
  let { question } = create();
  const limit = question.timeLimitMs;

  let step = reply(question, true, { advance: true }); // al instante: +50 %
  assert.equal(step.result.points, 150);
  assert.equal(step.result.ms, 0);

  clock.advance(limit / 2); // a mitad de tiempo: +25 %
  step = reply(step.question, true, { advance: true });
  assert.equal(step.result.points, 125);
  assert.equal(step.result.ms, limit / 2);

  step = reply(step.question, true, { advance: true }); // tercer acierto seguido: empieza el combo
  assert.equal(step.result.streak, 3);
  assert.equal(step.result.points, pointsForAnswer({ difficulty: 1, remainingRatio: 1, streak: 3 }));
  assert.equal(step.result.points, 165);

  clock.advance(limit); // justo en el límite: sin bonus de velocidad, con combo de 4
  step = reply(step.question, true, { advance: true });
  assert.equal(step.result.points, 120);
  assert.equal(step.game.score, 150 + 125 + 165 + 120);

  step = reply(step.question, false, { advance: true }); // un fallo corta la racha
  assert.equal(step.result.points, 0);
  assert.equal(step.game.streak, 0);
  assert.equal(step.game.maxStreak, 4);
  step = reply(step.question, true);
  assert.equal(step.result.points, 150);
});

test('tolerancia de red: hasta 1,5 s tarde vale (sin bonus); más tarde es tiempo agotado aunque sea la correcta', async (t) => {
  const { create, reply, clock } = await setup(t);
  let { question } = create();
  clock.advance(question.timeLimitMs + SOLO_RULES.answerGraceMs);
  let step = reply(question, true, { advance: true });
  assert.equal(step.result.correct, true);
  assert.equal(step.result.timedOut, false);
  assert.equal(step.result.points, 100);

  question = step.question;
  clock.advance(question.timeLimitMs + SOLO_RULES.answerGraceMs + 1);
  step = reply(question, true);
  assert.equal(step.result.correct, false);
  assert.equal(step.result.timedOut, true);
  assert.equal(step.result.answer, null, 'la respuesta tardía no se tiene en cuenta');
  assert.equal(step.result.points, 0);
  assert.equal(step.result.correctAnswer, correctAnswerFor(question));
});

test('respuesta nula = tiempo agotado; una respuesta de tipo equivocado no gasta la pregunta', async (t) => {
  const { create, reply, games, user } = await setup(t);
  const { question } = create();
  const invalid = question.t === 'truefalse' ? 2 : true;
  assert.throws(() => games.answer(user.id, { seq: question.seq, answer: invalid }), isAppError('validation'));
  assert.equal(games.getCurrent(user.id).question.seq, question.seq, 'la pregunta sigue en juego');
  const step = reply(question, null);
  assert.equal(step.result.timedOut, true);
  assert.equal(step.result.correct, false);
  assert.equal(step.game.wrong, 1);
});

test('el reloj de la pregunta corre en el servidor y la pausa de lectura no gasta tiempo de la siguiente', async (t) => {
  const { create, reply, games, user, clock } = await setup(t);
  const { question } = create();
  clock.advance(7000);
  const resumed = games.getCurrent(user.id);
  assertNoLeak(resumed);
  assert.equal(resumed.question.seq, question.seq);
  assert.equal(resumed.question.remainingMs, question.timeLimitMs - 7000);
  assert.equal(games.next(user.id).question.remainingMs, question.timeLimitMs - 7000, 'pedir «siguiente» con una pregunta en juego no reinicia su reloj');

  const answered = reply(question, true);
  assert.equal(answered.game.phase, 'feedback');
  assert.equal(answered.question, null, 'sin advance la siguiente pregunta no viaja todavía');
  clock.advance(60_000); // el niño lee la explicación con calma
  assert.deepEqual(games.getCurrent(user.id).result, answered.result, 'al reanudar en la pausa se recupera el último resultado');
  const following = games.next(user.id);
  assert.equal(following.game.phase, 'question');
  assert.equal(following.question.number, 2);
  assert.equal(following.question.remainingMs, following.question.timeLimitMs);
});

test('no se puede contestar dos veces ni a una pregunta que no es la actual', async (t) => {
  const { create, reply, games, user } = await setup(t);
  const { question } = create();
  assert.throws(() => games.answer(user.id, { seq: question.seq + 1, answer: null }), isAppError('conflict', 'not_current'));
  reply(question, true);
  assert.throws(() => reply(question, true), isAppError('conflict', 'already_answered'));
  const following = games.next(user.id).question;
  assert.throws(() => reply(question, true), isAppError('conflict', 'not_current'));
  assert.equal(games.getCurrent(user.id).game.answered, 1);
  assert.equal(reply(following, true).game.answered, 2);
});

test('solo una partida a la vez por usuario', async (t) => {
  const { create, games, user } = await setup(t);
  const first = create();
  assert.throws(() => create(), (err) => {
    assert.equal(err.code, 'game_in_progress');
    assert.equal(err.status, 409);
    assert.deepEqual(err.details, { gameId: first.game.id, mode: 'classic' });
    return true;
  });
  games.abandon(user.id);
  assert.notEqual(create().game.id, first.game.id);
});

test('automática: empieza en la dificultad del curso, sube tras 3 aciertos y baja tras 2 fallos', async (t) => {
  const { create, reply } = await setup(t, { grade: 3 });
  let step = create({ difficulty: 'auto', mode: 'survival' }); // en supervivencia no hay adaptativa
  assert.equal(step.game.currentDifficulty, 2);
  step = reply(step.question, false, { advance: true });
  step = reply(step.question, false, { advance: true });
  assert.equal(step.game.currentDifficulty, 2, 'supervivencia no baja de dificultad');
  reply(step.question, false);

  step = create({ difficulty: 'auto' });
  assert.equal(step.game.difficulty, 'auto');
  assert.equal(step.game.currentDifficulty, 2);
  assert.equal(step.question.d, 2);
  for (let i = 0; i < 3; i++) step = reply(step.question, true, { advance: true });
  assert.equal(step.result.difficultyChange, 1);
  assert.equal(step.game.currentDifficulty, 3);
  assert.equal(step.question.d, 3);
  assert.equal(step.question.timeLimitMs, 15_000);
  step = reply(step.question, false, { advance: true });
  assert.equal(step.game.currentDifficulty, 3);
  step = reply(step.question, false, { advance: true });
  assert.equal(step.result.difficultyChange, -1);
  assert.equal(step.question.d, 2);
});

test('con dificultad fija no hay adaptación', async (t) => {
  const { create, reply } = await setup(t);
  let step = create({ difficulty: 1 });
  for (let i = 0; i < 6; i++) {
    step = reply(step.question, true, { advance: true });
    assert.equal(step.game.currentDifficulty, 1);
    assert.equal(step.question.d, 1);
  }
});

test('supervivencia: 3 vidas, sube la dificultad cada 5 aciertos, termina sin vidas y guarda el récord', async (t) => {
  const { create, reply, games, user, services } = await setup(t);
  const events = [];
  services.events.on('survival_end', (userId, data) => { events.push(data); });
  let step = create({ mode: 'survival', difficulty: 1 });
  assert.equal(step.game.lives, 3);
  assert.equal(step.game.total, null);
  assert.equal(step.game.canFinish, true);
  for (let i = 1; i <= 10; i++) {
    step = reply(step.question, true, { advance: true });
    assert.equal(step.game.currentDifficulty, 1 + Math.floor(i / 5), `tras ${i} aciertos`);
    assert.equal(step.question.d, step.game.currentDifficulty);
  }
  step = reply(step.question, false, { advance: true });
  assert.equal(step.result.lifeLost, true);
  assert.equal(step.game.lives, 2);
  step = reply(step.question, null, { advance: true });
  assert.equal(step.game.lives, 1);
  assert.equal(step.finished, false);
  step = reply(step.question, false, { advance: true });
  assert.equal(step.finished, true);
  assert.equal(step.game.lives, 0);
  assert.equal(step.question, null);
  assert.equal(step.summary.correct, 10);
  assert.equal(step.summary.wrong, 3);
  assert.equal(step.summary.perfect, false);
  assert.deepEqual(step.summary.records, { bestScore: step.summary.score, bestCorrect: 10, newBestScore: true, newBestCorrect: true });
  assert.deepEqual(events, [{ correct: 10 }]);
  assert.equal(games.getCurrent(user.id), null);
  assert.equal(games.records(user.id).modes.survival.bestCorrect, 10);

  // Una segunda partida peor no es récord.
  step = create({ mode: 'survival', difficulty: 1 });
  step = reply(step.question, true, { advance: true });
  for (let i = 0; i < 3; i++) step = reply(step.question, false, { advance: true });
  assert.equal(step.finished, true);
  assert.equal(step.summary.records.newBestCorrect, false);
  assert.equal(step.summary.records.bestCorrect, 10);
});

test('supervivencia se puede terminar antes de tiempo cobrando lo ganado; sin respuestas no cuenta', async (t) => {
  const { create, reply, games, user, db } = await setup(t);
  create({ mode: 'survival' });
  let end = games.finish(user.id);
  assert.equal(end.finished, true);
  assert.equal(end.summary.counted, false);
  assert.equal(end.rewards.coins, 0);
  assert.equal(end.rewards.xp, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM game_history').get().n, 0);

  let step = create({ mode: 'survival' });
  for (let i = 0; i < 4; i++) step = reply(step.question, true, { advance: true });
  end = games.finish(user.id);
  assert.equal(end.summary.counted, true);
  assert.equal(end.summary.correct, 4);
  assert.deepEqual(end.summary.earnings, { answerCoins: 12, perfectCoins: 0, starCoins: 0, bossCoins: 0, bossGems: 0, dailyCoins: 0, answerXp: 40, completionXp: 0 });
  assert.equal(end.summary.answers.length, 4, 'la pregunta que quedaba sin contestar no aparece');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM game_history').get().n, 1);

  // Una partida clásica hay que jugarla entera.
  create({ mode: 'classic' });
  assert.throws(() => games.finish(user.id), isAppError('conflict', 'cannot_finish'));
});

test('XP por completar solo con 5 respuestas o más; partida perfecta solo con 8 o más', async (t) => {
  const { create, reply, games, user } = await setup(t);
  let step = create({ mode: 'survival' });
  for (let i = 0; i < 5; i++) step = reply(step.question, true, { advance: true });
  let end = games.finish(user.id);
  assert.equal(end.summary.earnings.completionXp, ECONOMY.xpGameCompleted);
  assert.equal(end.summary.perfect, false);

  step = create({ mode: 'survival' });
  for (let i = 0; i < 8; i++) step = reply(step.question, true, { advance: true });
  end = games.finish(user.id);
  assert.equal(end.summary.perfect, true);
  assert.equal(end.summary.earnings.perfectCoins, ECONOMY.coinsPerfectGame);
});

test('contrarreloj: 60 s globales, +2 s por acierto, −3 s por fallo y la siguiente pregunta llega sola', async (t) => {
  const { create, reply, clock, services } = await setup(t);
  const events = [];
  services.events.on('timeattack_end', (userId, data) => { events.push(data); });
  let step = create({ mode: 'timeattack' });
  assert.deepEqual(step.game.clock, { totalMs: 60_000, remainingMs: 60_000, running: true, bonusMs: 2000, penaltyMs: 3000, maxMs: 180_000, roomMs: 120_000 });
  assert.equal(step.question.timeLimitMs, null);
  assert.equal(step.question.remainingMs, null);
  assert.equal(step.game.total, null);

  clock.advance(5000);
  step = reply(step.question, true); // sin advance: en contrarreloj la siguiente sale igualmente
  assert.equal(step.result.clockDeltaMs, 2000);
  assert.equal(step.game.clock.remainingMs, 57_000);
  assert.equal(step.game.phase, 'question');
  assert.equal(step.question.number, 2);
  assertNoLeak(step);

  step = reply(step.question, false);
  assert.equal(step.result.clockDeltaMs, -3000);
  assert.equal(step.game.clock.remainingMs, 54_000);

  // Una respuesta lenta puntúa sin bonus de velocidad.
  clock.advance(30_000);
  step = reply(step.question, true);
  assert.equal(step.result.points, 100);
  assert.equal(step.game.clock.remainingMs, 26_000);

  // Agota el reloj: una respuesta dentro de la tolerancia aún cuenta y, al fallar, se acaba.
  clock.advance(26_000 + 1000);
  step = reply(step.question, false);
  assert.equal(step.finished, true);
  assert.equal(step.result.correct, false);
  assert.equal(step.summary.answered, 4);
  assert.equal(step.summary.correct, 2);
  assert.equal(step.summary.counted, true);
  assert.deepEqual(events, [{ correct: 2 }]);
});

test('contrarreloj: una respuesta con el reloj agotado no cuenta y cierra la partida', async (t) => {
  const { create, reply, clock, games, user } = await setup(t);
  let step = create({ mode: 'timeattack' });
  step = reply(step.question, true);
  clock.advance(62_000 + SOLO_RULES.answerGraceMs + 1);
  assert.equal(games.getCurrent(user.id).game.clock.remainingMs, 0);
  step = reply(step.question, true);
  assert.equal(step.finished, true);
  assert.equal(step.result, null, 'la respuesta tardía no se corrige');
  assert.equal(step.summary.answered, 1);
  assert.equal(step.summary.correct, 1);
  assert.equal(games.getCurrent(user.id), null);
});

test('contrarreloj: un acierto dentro de la tolerancia puede dar tiempo extra; terminar con el botón también vale', async (t) => {
  const { create, reply, clock, games, user } = await setup(t);
  let step = create({ mode: 'timeattack' });
  clock.advance(60_000 + 500);
  step = reply(step.question, true); // llega medio segundo tarde: cuenta y suma 2 s
  assert.equal(step.finished, false);
  assert.equal(step.game.clock.remainingMs, 1500);
  clock.advance(5000);
  const end = games.finish(user.id);
  assert.equal(end.finished, true);
  assert.equal(end.summary.correct, 1);
  assert.equal(end.question, null);
});

test('hold: la partida se crea en espera y el reloj empieza al pedir la primera pregunta', async (t) => {
  const { create, clock, games, user } = await setup(t);
  const held = create({ mode: 'timeattack', hold: true });
  assert.equal(held.game.phase, 'ready');
  assert.equal(held.question, null);
  assert.equal(held.game.clock.running, false);
  clock.advance(20_000);
  assert.throws(() => games.answer(user.id, { seq: 1, answer: null }), isAppError('conflict', 'no_question'));
  const started = games.next(user.id);
  assert.equal(started.game.clock.remainingMs, 60_000);
  assert.equal(started.question.seq, 1);
});

test('una partida sin actividad caduca (15 min) y se da por abandonada', async (t) => {
  const { create, reply, clock, games, user, db } = await setup(t);
  const { question, game } = create();
  assert.equal(game.expiresInMs, SOLO_RULES.inactivityMs);
  reply(question, false);
  clock.advance(SOLO_RULES.inactivityMs - 1);
  assert.equal(games.getCurrent(user.id).game.id, game.id);
  clock.advance(1);
  assert.equal(games.getCurrent(user.id), null);
  assert.equal(games.activeCount(), 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM solo_games').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM game_history').get().n, 0, 'no cuenta como partida jugada');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wrong_answers').get().n, 1, 'el fallo sí quedó guardado');
  assert.throws(() => games.answer(user.id, { seq: 2, answer: null }), isAppError('not_found', 'no_game'));
  create(); // ya puede empezar otra
});

test('cada jugada renueva la caducidad y el barrido periódico cierra las caducadas', async (t) => {
  const { create, reply, clock, games, user, createUser } = await setup(t);
  const other = createUser();
  games.create(other, { mode: 'classic', packIds: ['beta'], difficulty: 1 });
  const { question } = create();
  clock.advance(10 * 60_000);
  reply(question, null); // el primer jugador sigue jugando (aunque tarde)
  clock.advance(6 * 60_000);
  assert.equal(games.activeCount(), 2);
  assert.equal(games.sweep(), 1);
  assert.equal(games.activeCount(), 1);
  assert.equal(games.peek(other.id), null);
  assert.equal(games.peek(user.id).mode, 'classic');
});

test('una contrarreloj jugada hasta agotar el reloj se cobra aunque el cliente no llegue a cerrarla', async (t) => {
  const { create, reply, clock, games, user, db } = await setup(t);
  let step = create({ mode: 'timeattack' });
  for (let i = 0; i < 6; i++) step = reply(step.question, true);
  clock.advance(SOLO_RULES.inactivityMs + 1);
  assert.equal(games.sweep(), 1);
  const last = games.lastResult(user.id);
  assert.equal(last.summary.mode, 'timeattack');
  assert.equal(last.summary.correct, 6);
  assert.equal(last.summary.abandoned, false);
  assert.equal(last.summary.earnings.answerCoins, 18);
  assert.ok(last.rewards.coins >= 18);
  assert.ok(last.summary.durationMs < 1000, 'el rato de inactividad no cuenta como tiempo jugado');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM game_history WHERE mode = 'timeattack'").get().n, 1);
});

test('el estado guardado en la base de datos lleva las claves, pero ninguna vista las enseña', async (t) => {
  const { create, db, games, user } = await setup(t);
  const created = create();
  const stored = JSON.parse(db.prepare('SELECT state FROM solo_games WHERE user_id = ?').get(user.id).state);
  assert.equal(stored.current.key.correct, correctAnswerFor(created.question), 'la clave vive solo en el servidor');
  assertNoLeak(created);
  assertNoLeak(games.getCurrent(user.id));
  assert.equal(JSON.stringify(games.peek(user.id)).includes('key'), false);
});
