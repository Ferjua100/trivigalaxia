// Auditoría «Partidas individuales y trampas»: regresiones contra el servidor de verdad.
//   SOLO-1 partidas «vacías» (5 fallos + Terminar) que regalaban XP sin límite
//   SOLO-2 contrarreloj y supervivencia sin tope de respuestas ni de puntos semanales
//   SOLO-3 una respuesta rezagada de una partida anterior se aplicaba a la nueva
import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY } from '../../shared/constants.js';
import { SOLO_RULES } from '../../server/services/solo/rules.js';
import { startTestServer } from '../helpers.js';
import { fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const DAY_MS = 86_400_000;

async function setup(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const clock = installFakeClock(srv.ctx, Date.parse('2031-03-10T10:00:00Z'));
  const player = await srv.registerUser();
  return { srv, clock, ...player };
}

/** Contrarreloj «vacía»: 5 respuestas de tiempo agotado y Terminar. Devuelve el fin de partida. */
async function emptyTimeattack(client) {
  let body = await startGame(client, { mode: 'timeattack', packIds: ['alfa'], difficulty: 1 });
  for (let i = 0; i < SOLO_RULES.minAnswersForCompletionXp; i++) body = await ok(sendAnswer(client, body.question, null));
  return ok(client.post('/api/games/current/finish'));
}

test('SOLO-1: la XP de «partida terminada» solo se paga en las primeras partidas del día', async (t) => {
  const { srv, clock, client, id } = await setup(t);
  const limit = SOLO_RULES.completionXpGamesPerDay;
  assert.ok(limit >= 10 && limit <= 50, 'un tope que no moleste a quien juega de verdad');

  for (let i = 1; i <= limit; i++) {
    const end = await emptyTimeattack(client);
    assert.equal(end.summary.counted, true, 'sigue contando como partida jugada (no se castiga fallar)');
    assert.equal(end.summary.correct, 0);
    assert.equal(end.summary.earnings.completionXp, ECONOMY.xpGameCompleted, `partida ${i}`);
  }
  const xpBefore = srv.services.users.getWallet(id).xp;
  const capped = await emptyTimeattack(client);
  assert.equal(capped.summary.counted, true);
  assert.equal(capped.summary.earnings.completionXp, 0, 'pasado el tope, terminar no da XP');
  assert.equal(capped.rewards.xp, 0);
  assert.equal(srv.services.users.getWallet(id).xp, xpBefore);

  // La XP por acierto no tiene este tope.
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const { end } = await playToEnd(client, created.question);
  assert.equal(end.summary.earnings.completionXp, 0);
  assert.equal(end.summary.earnings.answerXp, 10 * ECONOMY.xpPerCorrect);

  // Al día siguiente vuelve a pagarse.
  clock.advance(DAY_MS);
  const tomorrow = await emptyTimeattack(client);
  assert.equal(tomorrow.summary.earnings.completionXp, ECONOMY.xpGameCompleted);
});

test('SOLO-2: supervivencia y contrarreloj terminan solas tras el tope de respuestas, cobrando', async (t) => {
  const { srv, client, id } = await setup(t);
  const max = SOLO_RULES.maxEndlessAnswers;
  assert.ok(max >= 100 && max <= 500);

  for (const mode of ['survival', 'timeattack']) {
    const created = await startGame(client, { mode, packIds: ['alfa'], difficulty: 1 });
    const { end, questions } = await playToEnd(client, created.question, () => true, { max: max + 5 });
    assert.equal(questions.length, max, `${mode}: termina justo en la respuesta ${max}`);
    assert.equal(end.finished, true);
    assert.equal(end.game.phase, 'finished');
    assert.equal(end.summary.abandoned, false);
    assert.equal(end.summary.counted, true);
    assert.equal(end.summary.answered, max);
    assert.equal(end.summary.answers.length, max);
    assert.ok(end.summary.score > SOLO_RULES.maxWeeklyPointsPerGame, 'la puntuación que se enseña no se recorta');
    assert.ok(end.rewards.xp > 0);
    const current = await ok(client.get('/api/games/current'));
    assert.equal(current.game, null);
  }

  // Cada partida suma como mucho maxWeeklyPointsPerGame a la clasificación semanal.
  const { points } = srv.db.prepare('SELECT points FROM leaderboard_weekly WHERE user_id = ?').get(id);
  assert.equal(points, 2 * SOLO_RULES.maxWeeklyPointsPerGame);
});

test('SOLO-3: una respuesta, comodín o abandono de otra partida no se aplica a la actual', async (t) => {
  const { client } = await setup(t);
  const a = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  await ok(client.post('/api/games/current/abandon', { gameId: a.game.id }));
  const b = await startGame(client, { mode: 'survival', packIds: ['beta'], difficulty: 1 });
  assert.equal(b.question.seq, a.question.seq, 'el seq vuelve a empezar en cada partida');

  // La respuesta rezagada de A (mismo seq) llega cuando ya se juega B.
  const error = await fails(sendAnswer(client, b.question, false, { gameId: a.game.id }), 409, 'conflict');
  assert.equal(error.details.reason, 'not_current');
  assert.equal(error.details.gameId, b.game.id);
  await fails(client.post('/api/games/current/powerup', { powerup: 'freeze', seq: b.question.seq, gameId: a.game.id }), 409, 'conflict');
  await fails(client.post('/api/games/current/next', { gameId: a.game.id }), 409, 'conflict');
  await fails(client.post('/api/games/current/finish', { gameId: a.game.id }), 409, 'conflict');
  await fails(client.post('/api/games/current/abandon', { gameId: a.game.id }), 409, 'conflict');
  await fails(client.post('/api/games/current/answer', { seq: 1, answer: 0, gameId: 7 }), 400, 'validation');

  const current = await ok(client.get('/api/games/current'));
  assert.equal(current.game.id, b.game.id);
  assert.equal(current.game.answered, 0);
  assert.equal(current.game.lives, 3, 'no ha perdido ninguna vida');
  assert.equal(current.game.phase, 'question');

  // Con el gameId bueno (o sin él, como hasta ahora) todo sigue igual.
  const answered = await ok(sendAnswer(client, b.question, true, { gameId: b.game.id, advance: true }));
  assert.equal(answered.result.correct, true);
  const again = await ok(sendAnswer(client, answered.question, true));
  assert.equal(again.game.answered, 2);
});
