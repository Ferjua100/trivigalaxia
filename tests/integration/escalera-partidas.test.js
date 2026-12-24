// Escalera estelar por la API REST (docs/ESCALERA.md §4.4-§4.9): la partida entera hasta la cima, caer antes y después de
// cada estación, plantarse en cada peldaño, salir, caducar, recargar, reiniciar el servidor y el tope diario de monedas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DIFFICULTIES, ECONOMY, LADDER, ladderCoins, ladderPoints, ladderSafeStep } from '../../shared/constants.js';
import { MISSIONS_BY_ID } from '../../server/data/missions.js';
import { correctAnswerFor, startTestServer } from '../helpers.js';
import { captureEvents, fails, ok, sendAnswer, startGame } from '../solo-kit.js';
import { CURRENT, LEAVE, assertLadderBody, climb, coinsLogged, confirm, ladderSetup, lifeline, nextQuestion, standing, startLadder } from '../escalera-kit.js';

const MINUTE = 60_000;
const count = (srv, table, where = '1 = 1') => srv.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;
const history = (srv, userId) => srv.db.prepare("SELECT * FROM game_history WHERE user_id = ? AND mode = 'ladder' ORDER BY id").all(userId);
const xpOf = (plan, steps) => plan.slice(0, steps).reduce((sum, d) => sum + Math.round(ECONOMY.xpPerCorrect * DIFFICULTIES[d].mult), 0);
const reasonOf = async (promise, status, code, reason) => {
  const error = await fails(promise, status, code);
  assert.equal(error.details?.reason, reason);
  return error;
};

test('la ruta de los comodines pide sesión, como las demás', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  await fails(srv.client().post('/api/games/current/lifeline', { lifeline: 'half', seq: 1 }), 401, 'unauthorized');
});

test('partida completa hasta la cima: peldaños, premios de la tabla, puntos, récord, historial, evento y logros', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const events = captureEvents(srv, ['ladder_end', 'game_end', 'answer']);
  const table = 2;
  const started = await startLadder(client, { packIds: ['alfa', 'beta'], difficulty: table });
  assert.equal(started.game.phase, 'question');
  assert.deepEqual(started.game.ladder, {
    table, step: 0, question: 1, coins: 0, nextCoins: 3, safeStep: 0, safeCoins: 0, canWalk: false,
    lifelines: { half: true, crowd: true, lumi: true }, carried: [], plan: [2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4], outcome: null, coinsLeftToday: ECONOMY.dailyGameCoinCap,
  });

  let body = started;
  const seen = new Set();
  for (let step = 1; step <= LADDER.steps; step++) {
    const question = body.question;
    assert.ok(!seen.has(question.id), 'ninguna pregunta se repite en la partida');
    seen.add(question.id);
    assert.equal(question.number, step);
    const answered = await confirm(client, question, true);
    assert.equal(answered.result.correct, true);
    assert.equal(answered.result.correctAnswer, correctAnswerFor(question));
    assert.equal(answered.result.points, ladderPoints(table, step) - ladderPoints(table, step - 1), 'los puntos de la respuesta son lo que sube la puntuación');
    assert.equal(answered.game.score, ladderPoints(table, step));
    assert.equal(answered.game.ladder.step, step);
    assert.equal(answered.game.ladder.coins, LADDER.coins[table][step - 1]);
    assert.equal(answered.game.ladder.safeStep, ladderSafeStep(step));
    assert.equal(answered.question, null, 'tras acertar se elige: seguir o plantarse');
    if (step < LADDER.steps) {
      assert.equal(answered.finished, false);
      assert.equal(answered.game.phase, 'feedback');
      assert.equal(answered.game.ladder.question, step + 1);
      assert.equal(answered.game.ladder.canWalk, true);
      assert.equal(answered.summary, undefined);
      body = await nextQuestion(client);
    } else body = answered;
  }

  assert.equal(body.finished, true);
  assert.equal(body.game.phase, 'finished');
  assert.deepEqual([body.game.ladder.outcome, body.game.ladder.question, body.game.ladder.nextCoins, body.game.ladder.canWalk], ['top', null, null, false]);
  const { summary, rewards } = body;
  assert.deepEqual(summary.ladder, { table, step: 15, finalStep: 15, outcome: 'top', top: true, coins: 225, lifelinesUsed: [], expired: false });
  assert.deepEqual(summary.earnings, { answerCoins: 0, perfectCoins: 0, starCoins: 0, bossCoins: 0, bossGems: 0, dailyCoins: 0, answerXp: 300, completionXp: ECONOMY.xpGameCompleted, ladderCoins: 225 });
  assert.deepEqual([summary.mode, summary.total, summary.answered, summary.correct, summary.wrong, summary.score], ['ladder', 15, 15, 15, 0, 6000]);
  assert.deepEqual([summary.abandoned, summary.counted, summary.perfect, summary.outOfQuestions], [false, true, true, false]);
  assert.deepEqual(summary.records, { bestScore: 6000, bestCorrect: 15, newBestScore: true, newBestCorrect: true });
  assert.equal(summary.answers.length, 15);
  assert.equal(coinsLogged(srv, id), 225, 'se cobra el premio de la cima y nada más por la partida (ni monedas por acierto ni bonus)');
  assert.equal(rewards.coinsCapped, undefined);
  assert.deepEqual(rewards.achievements.filter((a) => a.id.startsWith('escalera-')).map((a) => `${a.id}:${a.tier}`), ['escalera-peldanos:1', 'escalera-peldanos:2', 'escalera-peldanos:3', 'escalera-sin-comodines:1']);
  assert.equal(body.wallet.coins, srv.services.users.getWallet(id).coins);

  // Lo que queda guardado.
  const [row] = history(srv, id);
  assert.deepEqual([row.correct, row.total, row.score, row.perfect, row.online], [15, 15, 6000, 1, 0]);
  assert.deepEqual(JSON.parse(row.meta).ladder, { table, step: 15, finalStep: 15, outcome: 'top', lifelines: [] });
  assert.equal(srv.db.prepare('SELECT points FROM leaderboard_weekly WHERE user_id = ?').get(id).points, 6000);
  const counters = srv.services.activity.getCounters(id);
  assert.deepEqual([counters['games:ladder'], counters['best_correct:ladder'], counters['best_score:ladder'], counters['ach:ladder_best'], counters['ach:ladder_tops'], counters['ach:ladder_clean']], [1, 15, 6000, 15, 1, 1]);
  assert.deepEqual((await ok(client.get('/api/games/records'))).records.modes.ladder, { games: 1, bestScore: 6000, bestCorrect: 15 });
  assert.equal(count(srv, 'seen_questions', `user_id = ${id}`), 15);
  assert.equal(count(srv, 'answer_stats', `user_id = ${id}`) > 0, true);

  const ended = events.filter((e) => e.type === 'ladder_end');
  assert.deepEqual(ended.map((e) => e.data), [{ step: 15, finalStep: 15, outcome: 'top', top: true, cleanStep: 15, lifelines: 0 }]);
  assert.equal(events.filter((e) => e.type === 'answer').length, 15);
  const [gameEnd] = events.filter((e) => e.type === 'game_end');
  assert.deepEqual([gameEnd.data.mode, gameEnd.data.correct, gameEnd.data.total, gameEnd.data.perfect, gameEnd.data.score], ['ladder', 15, 15, true, 6000]);

  // La partida ya no existe; el final se puede volver a pedir.
  assert.equal((await ok(client.get(CURRENT))).game, null);
  const { result: last } = await ok(client.get('/api/games/last'));
  assert.equal(last.summary.gameId, started.game.id);
  assert.deepEqual(last.summary.ladder, summary.ladder);
  await reasonOf(client.post('/api/games/current/finish'), 404, 'not_found', 'no_game');
  assert.equal((await ok(client.get('/api/games/overview'))).records.modes.ladder.bestCorrect, 15);
  const byMode = (await ok(client.get('/api/stats'))).byMode.find((mode) => mode.mode === 'ladder');
  assert.deepEqual([byMode.name, byMode.games, byMode.bestCorrect, byMode.bestScore], ['Escalera estelar', 1, 15, 6000], 'sale en las estadísticas por modo');
});

test('la cima de Experto suma 10 000 puntos a la semana y paga 315 monedas', async (t) => {
  const { srv, client, id } = await ladderSetup(t, { grade: 1 });
  const started = await startLadder(client, { difficulty: 4 });
  assert.deepEqual(started.game.ladder.plan, Array(15).fill(4), 'elegida a mano vale para cualquier curso');
  const end = await climb(client, started, 15);
  assert.deepEqual([end.summary.score, end.summary.ladder.coins, end.summary.earnings.answerXp], [10_000, 315, 15 * 25]);
  assert.equal(coinsLogged(srv, id), 315);
  assert.equal(srv.db.prepare('SELECT points FROM leaderboard_weekly WHERE user_id = ?').get(id).points, 10_000);
});

test('fallar antes y después de cada estación: se cae a la última pasada y se cobra su premio', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  // [peldaños superados al fallar, tabla]
  const cases = [[0, 1], [4, 2], [5, 2], [9, 3], [10, 3], [14, 4]];
  let paid = 0;
  for (const [step, table] of cases) {
    const started = await startLadder(client, { difficulty: table });
    const before = srv.services.users.getById(id).xp;
    const at = await climb(client, started, step, { ask: true });
    const question = at.question;
    assert.equal(at.game.ladder.safeCoins, ladderCoins(table, ladderSafeStep(step)), 'antes de contestar ya se sabe qué se lleva si falla');
    const fallen = await confirm(client, question, false);
    const safe = ladderSafeStep(step);
    assert.equal(fallen.result.correct, false);
    assert.equal(fallen.result.correctAnswer, correctAnswerFor(question), 'al corregir se ve cuál era');
    assert.equal(fallen.result.points, 0);
    assert.equal(fallen.finished, true);
    assert.equal(fallen.question, null);
    assert.deepEqual(fallen.summary.ladder, { table, step, finalStep: safe, outcome: 'fell', top: false, coins: ladderCoins(table, safe), lifelinesUsed: [], expired: false });
    assert.deepEqual([fallen.summary.correct, fallen.summary.wrong, fallen.summary.answered, fallen.summary.score], [step, 1, step + 1, ladderPoints(table, safe)]);
    assert.deepEqual([fallen.summary.counted, fallen.summary.abandoned, fallen.summary.perfect], [true, false, false], 'caer en la primera también cuenta como partida jugada');
    assert.equal(fallen.summary.earnings.ladderCoins, ladderCoins(table, safe));
    assert.equal(fallen.summary.earnings.answerXp, xpOf(at.game.ladder.plan, step));
    assert.equal(fallen.summary.earnings.completionXp, step + 1 >= 5 ? ECONOMY.xpGameCompleted : 0);
    assert.ok(srv.services.users.getById(id).xp - before >= fallen.summary.earnings.answerXp, 'la experiencia de los aciertos se cobra aunque se caiga');
    paid += ladderCoins(table, safe);
    assert.equal(coinsLogged(srv, id), paid);
    assert.equal(fallen.summary.records.bestCorrect >= step, true, 'el récord guarda hasta dónde se llegó');
    assert.equal(count(srv, 'wrong_answers', `user_id = ${id} AND question_id = '${question.id}'`), 1, 'la fallada entra en el Repaso');
    assert.equal(fallen.summary.answers.at(-1).correct, false);
    assert.equal((await ok(client.get(CURRENT))).game, null);
    await reasonOf(sendAnswer(client, question, true), 404, 'not_found', 'no_game');
  }
  assert.equal(paid, 0 + 0 + 25 + 30 + 85 + 105);
  assert.deepEqual(history(srv, id).map((row) => [row.correct, row.total, row.score, JSON.parse(row.meta).ladder.finalStep]),
    [[0, 1, 0, 0], [4, 5, 0, 0], [5, 6, 750, 5], [9, 10, 1000, 5], [10, 11, 3000, 10], [14, 15, 3750, 10]]);
  assert.equal(srv.services.activity.getCounter(id, 'best_correct:ladder'), 14);
  assert.equal(srv.services.activity.getCounter(id, 'best_score:ladder'), 3750);
});

test('plantarse en cada peldaño: se cobra justo el premio de ese peldaño, con la pregunta a la vista o sin ella', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const events = captureEvents(srv, ['ladder_end']);
  let paid = 0;
  for (let step = 1; step < LADDER.steps; step++) {
    const table = (step % 4) + 1;
    const withQuestion = step % 2 === 1;   // unas veces con la pregunta siguiente ya a la vista, otras sin pedirla
    const at = await climb(client, await startLadder(client, { difficulty: table }), step, { ask: withQuestion });
    assert.equal(at.game.phase, withQuestion ? 'question' : 'feedback');
    assert.equal(at.game.ladder.canWalk, true);
    assert.equal(at.game.ladder.coins, ladderCoins(table, step), 'lo que se promete al plantarse');
    const end = await ok(client.post('/api/games/current/finish', { gameId: at.game.id }));
    assertLadderBody(end);
    assert.equal(end.finished, true);
    assert.equal(end.abandoned, undefined);
    assert.deepEqual(end.summary.ladder, { table, step, finalStep: step, outcome: 'walked', top: false, coins: ladderCoins(table, step), lifelinesUsed: [], expired: false });
    assert.deepEqual([end.summary.correct, end.summary.wrong, end.summary.answered, end.summary.score, end.summary.total], [step, 0, step, ladderPoints(table, step), 15]);
    assert.deepEqual([end.summary.counted, end.summary.abandoned, end.summary.perfect], [true, false, step >= 8], 'sin fallos y con 8 o más, partida sin ningún fallo');
    assert.equal(end.summary.earnings.perfectCoins, 0, 'sin bonus de partida perfecta');
    paid += ladderCoins(table, step);
    assert.equal(coinsLogged(srv, id), paid);
    assert.equal(end.summary.answers.length, step, 'la pregunta a la vista no cuenta como contestada');
    if (withQuestion) assert.equal(count(srv, 'seen_questions', `user_id = ${id} AND question_id = '${at.question.id}'`), 1, 'pero no vuelve en la partida siguiente');
    await reasonOf(client.post('/api/games/current/finish'), 404, 'not_found', 'no_game');
  }
  assert.equal(coinsLogged(srv, id), paid, 'plantarse dos veces no cobra dos veces');
  assert.deepEqual(events.map((e) => [e.data.step, e.data.outcome]), Array.from({ length: 14 }, (_, i) => [i + 1, 'walked']));
  assert.equal(history(srv, id).length, 14);
});

test('sin ningún peldaño no se puede plantar, ni antes de ver la primera pregunta ni con ella delante', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const held = await startGame(client, { mode: 'ladder', packIds: ['alfa'], hold: true });
  assertLadderBody(held);
  assert.deepEqual([held.game.phase, held.question, held.game.ladder.canWalk, held.game.canFinish], ['ready', null, false, false]);
  const error = await reasonOf(client.post('/api/games/current/finish'), 409, 'conflict', 'cannot_finish');
  assert.equal(error.message, 'Todavía no has subido ningún peldaño.');
  const first = await nextQuestion(client);
  assert.equal(first.game.ladder.canWalk, false);
  await reasonOf(client.post('/api/games/current/finish'), 409, 'conflict', 'cannot_finish');
  assert.equal((await ok(client.get(CURRENT))).question.id, first.question.id, 'la partida sigue igual');
  assert.equal(history(srv, id).length, 0);
});

test('sin reloj: se puede pensar lo que haga falta; sin respuesta no hay confirmación y `advance` no cuenta', async (t) => {
  const { clock, client } = await ladderSetup(t);
  const started = await startLadder(client);
  clock.advance(20 * MINUTE);
  const waiting = await ok(client.get(CURRENT));
  assertLadderBody(waiting);
  assert.deepEqual([waiting.question.id, waiting.question.seq, waiting.question.timeLimitMs, waiting.question.remainingMs], [started.question.id, started.question.seq, null, null]);

  const error = await fails(client.post('/api/games/current/answer', { seq: started.question.seq, answer: null }), 400, 'validation');
  assert.deepEqual([error.message, error.details.field], ['Elige una respuesta antes de confirmar.', 'answer']);
  await fails(client.post('/api/games/current/answer', { seq: started.question.seq }), 400, 'validation');
  await fails(client.post('/api/games/current/answer', { seq: started.question.seq, answer: true }), 400, 'validation');
  await fails(client.post('/api/games/current/answer', { seq: started.question.seq, answer: 4 }), 400, 'validation');
  assert.equal((await ok(client.get(CURRENT))).game.phase, 'question', 'nada de eso hace caer a nadie');

  const answered = await ok(sendAnswer(client, started.question, true, { advance: true }));
  assertLadderBody(answered);
  assert.deepEqual([answered.result.correct, answered.result.timedOut, answered.game.phase, answered.question], [true, false, 'feedback', null]);
});

test('una respuesta confirmada no se deshace: ni se repite, ni se cambia, ni admite comodines después', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const started = await startLadder(client);
  const question = started.question;
  await confirm(client, question, true);
  await reasonOf(sendAnswer(client, question, true), 409, 'conflict', 'already_answered');
  await reasonOf(sendAnswer(client, question, false), 409, 'conflict', 'already_answered');
  await reasonOf(client.post('/api/games/current/lifeline', { lifeline: 'half', seq: question.seq }), 409, 'conflict', 'no_question');
  const resumed = await ok(client.get(CURRENT));
  assertLadderBody(resumed);
  assert.deepEqual([resumed.game.phase, resumed.game.ladder.step, resumed.question], ['feedback', 1, null]);
  assert.equal(resumed.result.correct, true, 'al recargar tras confirmar se repinta el acierto, sin repetir nada');
  assert.equal(resumed.lastQuestion.id, question.id);
  assert.equal(srv.services.activity.getCounter(id, 'answers'), 1, 'contestada una sola vez');

  // Con la pregunta siguiente delante, la anterior ya no es la actual.
  const second = await nextQuestion(client);
  const stale = await reasonOf(sendAnswer(client, question, true), 409, 'conflict', 'not_current');
  assert.equal(stale.details.seq, second.question.seq);
  await reasonOf(client.post('/api/games/current/answer', { seq: second.question.seq, answer: correctAnswerFor(second.question), gameId: 'g_otra' }), 409, 'conflict', 'not_current');
  assert.equal((await nextQuestion(client)).question.id, second.question.id, 'pedir otra vez la siguiente no cambia la pregunta');

  // Fallar tampoco se puede arreglar después.
  const fallen = await confirm(client, second.question, false);
  assert.equal(fallen.finished, true);
  await reasonOf(sendAnswer(client, second.question, true), 404, 'not_found', 'no_game');
  await reasonOf(client.post('/api/games/current/next'), 404, 'not_found', 'no_game');
  assert.equal(history(srv, id).length, 1);
});

test('salir con algún peldaño es plantarse; salir sin ninguno cierra la partida sin premio y sin contar', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const events = captureEvents(srv, ['ladder_end', 'game_end']);

  // Sin peldaños: abandono de siempre.
  const empty = await startLadder(client);
  const left = await ok(client.post('/api/games/current/abandon', LEAVE));
  assert.deepEqual([left.abandoned, left.finished, left.summary.abandoned, left.summary.counted], [true, true, true, false]);
  assert.deepEqual(left.summary.ladder, { table: 2, step: 0, finalStep: 0, outcome: null, top: false, coins: 0, lifelinesUsed: [], expired: false });
  assert.equal(coinsLogged(srv, id), 0);
  assert.equal(history(srv, id).length, 0);
  assert.equal(events.length, 0);
  assert.equal((await ok(client.get('/api/games/last'))).result, null);
  assert.equal(count(srv, 'seen_questions', `user_id = ${id} AND question_id = '${empty.question.id}'`), 1);

  // Con peldaños: lo mismo que «Me planto», ni mejor ni peor.
  const at = await climb(client, await startLadder(client, { difficulty: 3 }), 6, { ask: true });
  const inProgress = await fails(client.post('/api/games', { mode: 'ladder', packIds: ['alfa'] }), 409, 'game_in_progress');
  assert.deepEqual([inProgress.details.gameId, inProgress.details.mode], [at.game.id, 'ladder']);
  const out = await ok(client.post('/api/games/current/abandon', LEAVE));
  assertLadderBody(out);
  assert.deepEqual([out.abandoned, out.finished, out.summary.abandoned, out.summary.counted], [false, true, false, true]);
  assert.deepEqual(out.summary.ladder, { table: 3, step: 6, finalStep: 6, outcome: 'left', top: false, coins: 38, lifelinesUsed: [], expired: false });
  assert.equal(out.summary.score, ladderPoints(3, 6));
  assert.equal(coinsLogged(srv, id), 38);
  assert.deepEqual(events.filter((e) => e.type === 'ladder_end').map((e) => e.data), [{ step: 6, finalStep: 6, outcome: 'left', top: false, cleanStep: 6, lifelines: 0 }]);
  assert.equal((await ok(client.get('/api/games/last'))).result.summary.ladder.outcome, 'left');
  await reasonOf(client.post('/api/games/current/abandon', LEAVE), 404, 'not_found', 'no_game');
  assert.equal(coinsLogged(srv, id), 38);
  await startLadder(client); // y ya se puede empezar otra
});

test('partida parada: media hora sin tocar nada la cierra como plantada en el último peldaño superado', async (t) => {
  const { srv, clock, client, id } = await ladderSetup(t);
  const at = await climb(client, await startLadder(client, { difficulty: 1 }), 7, { ask: true });
  assert.equal(at.game.expiresInMs, 30 * MINUTE);
  clock.advance(29 * MINUTE);
  assert.equal(srv.services.games.sweep(), 0, 'a los 29 minutos sigue viva (los demás modos caducan a los 15)');
  const still = await ok(client.get(CURRENT));
  assert.equal(still.question.id, at.question.id);
  assert.equal(still.game.expiresInMs, MINUTE, 'mirar no renueva la espera');
  clock.advance(MINUTE + 1);
  assert.equal(srv.services.games.sweep(), 1);
  assert.equal(coinsLogged(srv, id), ladderCoins(1, 7), 'el premio se cobra al cerrarla');
  assert.equal((await ok(client.get(CURRENT))).game, null);
  const { result } = await ok(client.get('/api/games/last'));
  assert.deepEqual(result.summary.ladder, { table: 1, step: 7, finalStep: 7, outcome: 'left', top: false, coins: 26, lifelinesUsed: [], expired: true });
  assert.deepEqual([result.summary.abandoned, result.summary.counted, result.summary.score], [false, true, ladderPoints(1, 7)]);
  assert.ok(result.summary.durationMs < 5 * MINUTE, 'la media hora parada no cuenta como tiempo jugado');
  await reasonOf(sendAnswer(client, at.question, true), 404, 'not_found', 'no_game');
  assert.equal(count(srv, 'seen_questions', `user_id = ${id} AND question_id = '${at.question.id}'`), 1);

  // Cada jugada renueva la espera; y sin ningún peldaño no hay nada que cobrar.
  const again = await startLadder(client);
  clock.advance(20 * MINUTE);
  await lifeline(client, again.question, 'crowd');
  clock.advance(20 * MINUTE);
  assert.equal(srv.services.games.sweep(), 0);
  clock.advance(11 * MINUTE);
  assert.equal((await ok(client.get(CURRENT))).game, null, 'también se cierra al volver, sin esperar al barrido');
  assert.equal(history(srv, id).length, 1);
  assert.equal(coinsLogged(srv, id), ladderCoins(1, 7));
});

test('recargar no cambia nada: la misma pregunta, en el mismo orden, con los mismos comodines y lo que enseñaron', async (t) => {
  const { client } = await ladderSetup(t);
  const at = await climb(client, await startLadder(client), 3, { ask: true });
  await lifeline(client, at.question, 'half');
  const shown = await lifeline(client, at.question, 'crowd');
  for (let i = 0; i < 3; i++) {
    const again = await ok(client.get(CURRENT));
    assertLadderBody(again);
    assert.deepEqual(again.question, shown.question);
    assert.deepEqual(again.game.ladder, shown.game.ladder);
    assert.deepEqual([again.result, again.lastQuestion], [null, null]);
  }
  assert.deepEqual(shown.game.ladder.lifelines, { half: false, crowd: false, lumi: true });
  assert.equal(shown.question.lifelines.length, 2);
  // En la pregunta siguiente lo enseñado ya no está, pero los comodines siguen gastados.
  const next = await climb(client, shown, 4, { ask: true });
  assert.deepEqual([next.question.eliminated, next.question.lifelines], [[], []]);
  assert.deepEqual(next.game.ladder.lifelines, { half: false, crowd: false, lumi: true });
});

test('una Escalera a medias sobrevive a un reinicio del servidor con sus comodines gastados y lo que enseñaron', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-escalera-restart-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await startTestServer({ config: { DATA_DIR: dataDir } });
  const { client, id } = await first.registerUser();
  const at = await climb(client, await startLadder(client, { difficulty: 3 }), 6, { ask: true });
  const before = await lifeline(client, at.question, 'lumi');
  await first.close();

  const second = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => second.close());
  const again = second.client({ headers: { cookie: client.cookieHeader() } });
  const resumed = await ok(again.get(CURRENT));
  assertLadderBody(resumed);
  assert.deepEqual(resumed.question, before.question);
  assert.deepEqual({ ...resumed.game.ladder }, { ...before.game.ladder });
  await reasonOf(again.post('/api/games/current/lifeline', { lifeline: 'lumi', seq: resumed.question.seq }), 409, 'conflict', 'lifeline_used');
  const end = await ok(again.post('/api/games/current/finish'));
  assert.deepEqual(end.summary.ladder, { table: 3, step: 6, finalStep: 6, outcome: 'walked', top: false, coins: 38, lifelinesUsed: ['lumi'], expired: false });
  assert.equal(coinsLogged(second, id), 38);
});

test('tope diario: el premio de la escalera cabe solo hasta donde llega la hucha de hoy, y la partida lo avisa', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  srv.services.wallet.addGameCoins(id, ECONOMY.dailyGameCoinCap - 10, 'test');
  const started = await startLadder(client, { difficulty: 2 });
  assert.equal(started.game.ladder.coinsLeftToday, 10);
  const at = await climb(client, started, 5);
  assert.deepEqual([at.game.ladder.coins, at.game.ladder.coinsLeftToday], [25, 10], 'la pantalla puede decir que hoy no caben más');
  const end = await ok(client.post('/api/games/current/finish'));
  assert.equal(end.summary.ladder.coins, 25, 'el premio de la tabla');
  assert.equal(end.summary.earnings.ladderCoins, 25);
  assert.equal(end.rewards.coinsCapped, true);
  assert.equal(coinsLogged(srv, id), 10, 'lo cobrado de verdad');
  assert.equal(end.game.ladder.coinsLeftToday, 0);
  assert.equal(srv.services.wallet.gameCoinsRemaining(id), 0);

  // Con la hucha llena se puede jugar, pero la escalera ya no da monedas (sí experiencia, puntos y récord).
  const full = await climb(client, await startLadder(client, { difficulty: 2 }), 5);
  assert.equal(full.game.ladder.coinsLeftToday, 0);
  const again = await ok(client.post('/api/games/current/finish'));
  assert.equal(coinsLogged(srv, id), 10);
  assert.deepEqual([again.rewards.coinsCapped, again.summary.earnings.answerXp, again.summary.score], [true, 75, 750]);

  // Al día siguiente vuelve a caber.
  srv.ctx.setClock(() => Date.now() + 86_400_000 * 2);
  const tomorrow = await startLadder(client, { difficulty: 2 });
  assert.equal(tomorrow.game.ladder.coinsLeftToday, ECONOMY.dailyGameCoinCap);
});

test('misión del día y logros: subir 5 peldaños, 10 sin comodines y la segunda cima', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  const { day } = srv.services.missions.list(id);
  srv.db.prepare("DELETE FROM missions_state WHERE user_id = ? AND period = 'daily'").run(id);
  srv.db.prepare('INSERT INTO missions_state (user_id, period, period_key, mission_id, slot, target) VALUES (?, ?, ?, ?, ?, ?)').run(id, 'daily', day, 'd-escalera-5', 0, MISSIONS_BY_ID.get('d-escalera-5').target);
  const mission = async () => (await ok(client.get('/api/missions'))).daily.missions.find((m) => m.id === 'd-escalera-5');
  const unlocked = (rewards) => rewards.achievements.filter((a) => a.id.startsWith('escalera-')).map((a) => `${a.id}:${a.tier}`);

  // 3 peldaños y caer: la misión guarda el mejor intento (los peldaños subidos, no el premio).
  let at = await climb(client, await startLadder(client, { difficulty: 1 }), 3, { ask: true });
  let end = await confirm(client, at.question, false);
  assert.deepEqual(unlocked(end.rewards), []);
  assert.deepEqual([(await mission()).progress, (await mission()).completed], [3, false]);

  // 6 peldaños gastando un comodín en la tercera pregunta y cayendo en la séptima: misión hecha y primer nivel del logro.
  at = await climb(client, await startLadder(client, { difficulty: 1 }), 2, { ask: true });
  await lifeline(client, at.question, 'half');
  at = await climb(client, at, 6, { ask: true });
  end = await confirm(client, at.question, false);
  assert.deepEqual(unlocked(end.rewards), ['escalera-peldanos:1']);
  assert.deepEqual([(await mission()).progress, (await mission()).completed], [5, true]);
  assert.equal(end.summary.ladder.finalStep, 5);

  // 10 peldaños con un comodín gastado en la quinta pregunta: no vale para «sin comodines».
  at = await climb(client, await startLadder(client, { difficulty: 1 }), 4, { ask: true });
  await lifeline(client, at.question, 'lumi');
  await climb(client, at, 10);
  end = await ok(client.post('/api/games/current/finish'));
  assert.deepEqual(unlocked(end.rewards), ['escalera-peldanos:2']);
  assert.equal(srv.services.activity.getCounter(id, 'ach:ladder_clean'), 0);

  // 10 peldaños limpios; el comodín, ya en la undécima. Y hasta la cima.
  at = await climb(client, await startLadder(client, { difficulty: 1 }), 10, { ask: true });
  await lifeline(client, at.question, 'crowd');
  end = await climb(client, at, 15);
  assert.deepEqual(unlocked(end.rewards), ['escalera-peldanos:3', 'escalera-sin-comodines:1']);
  assert.deepEqual(end.summary.ladder.lifelinesUsed, ['crowd']);

  // La segunda cima.
  end = await climb(client, await startLadder(client, { difficulty: 1 }), 15);
  assert.deepEqual(unlocked(end.rewards), ['escalera-cimas:1']);
  const counters = srv.services.activity.getCounters(id);
  assert.deepEqual([counters['ach:ladder_best'], counters['ach:ladder_tops'], counters['ach:ladder_clean'], counters['games:ladder']], [15, 2, 1, 5]);
  const { achievements } = await ok(client.get('/api/achievements'));
  const mine = Object.fromEntries(achievements.filter((a) => a.id.startsWith('escalera-')).map((a) => [a.id, [a.tier, a.progress, a.target]]));
  assert.deepEqual(mine, { 'escalera-peldanos': [3, 15, 15], 'escalera-sin-comodines': [1, 1, 1], 'escalera-cimas': [1, 2, 5] });
});
