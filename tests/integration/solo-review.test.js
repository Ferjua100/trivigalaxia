// Repaso: partidas con las preguntas falladas; al acertarlas 2 veces seguidas salen de la lista.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { captureEvents, fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

async function setup(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  installFakeClock(srv.ctx);
  const player = await srv.registerUser();
  /** Apunta fallos directamente (como si se hubieran fallado jugando). */
  const fail = (...questionIds) => {
    for (const questionId of questionIds) {
      const [packId, d] = questionId.split('-');
      srv.services.activity.recordAnswer({ userId: player.id, questionId, packId, difficulty: Number(d), correct: false, ms: 1000, mode: 'classic' });
    }
  };
  const review = () => ok(player.client.get('/api/review'));
  return { srv, fail, review, ...player };
}

test('sin fallos no hay nada que repasar', async (t) => {
  const { client, review } = await setup(t);
  assert.deepEqual(await review(), { pending: 0, canPlay: false, off: false, questionsPerGame: 0, clearStreak: 2, byPack: [] });
  assert.equal((await fails(client.post('/api/games', { mode: 'review' }), 409, 'conflict')).details.reason, 'nothing_to_review');
  assert.equal((await ok(client.get('/api/me'))).notices.review, 0);
});

test('los fallos de una partida aparecen en el repaso, por planeta', async (t) => {
  const { client, review } = await setup(t);
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa', 'beta'], difficulty: 1 });
  const { end } = await playToEnd(client, created.question, (number) => number > 4);
  const failed = end.summary.answers.filter((a) => !a.correct);
  assert.equal(failed.length, 4);
  const state = await review();
  assert.equal(state.pending, 4);
  assert.equal(state.canPlay, true);
  assert.equal(state.questionsPerGame, 4);
  assert.deepEqual(state.byPack.map((p) => p.packId), ['alfa', 'beta'].filter((id) => failed.some((a) => a.packId === id)));
  for (const entry of state.byPack) {
    assert.deepEqual(entry, { packId: entry.packId, name: `Planeta ${entry.packId}`, emoji: '🪐', count: failed.filter((a) => a.packId === entry.packId).length });
  }
  assert.equal((await ok(client.get('/api/me'))).notices.review, 4);
  assert.equal((await ok(client.get('/api/games/overview'))).review.pending, 4);
});

test('partida de repaso: solo preguntas falladas; salen de la lista al acertarlas dos veces', async (t) => {
  const { srv, client, id, fail, review } = await setup(t);
  const events = captureEvents(srv, ['review_done', 'answer']);
  const failed = ['alfa-1-010', 'alfa-2-003', 'beta-3-020'];
  fail(...failed);

  const first = await startGame(client, { mode: 'review', difficulty: 3, packIds: undefined });
  assert.equal(first.game.mode, 'review');
  assert.equal(first.game.total, 3, 'si hay menos de 10 fallos, la partida es más corta');
  assert.equal(first.game.powerups.allowed, true);
  const one = await playToEnd(client, first.question);
  assert.deepEqual(one.questions.map((q) => q.id).sort(), failed);
  assert.ok(one.questions.every((q) => q.timeLimitMs === [25_000, 20_000, 15_000][q.d - 1]));
  assert.deepEqual(one.end.summary.review, { cleared: 0, remaining: 3 });
  assert.deepEqual(one.end.summary.earnings, { answerCoins: 3, perfectCoins: 0, starCoins: 0, bossCoins: 0, bossGems: 0, dailyCoins: 0, answerXp: 10 + 15 + 20, completionXp: 0 });
  assert.equal((await review()).pending, 3);

  const second = await startGame(client, { mode: 'review' });
  const answered = await ok(sendAnswer(client, second.question, true, { advance: true }));
  assert.equal(answered.result.clearedFromReview, true);
  const two = await playToEnd(client, answered.question);
  assert.deepEqual(two.end.summary.review, { cleared: 3, remaining: 0 });
  assert.equal((await review()).pending, 0);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM wrong_answers WHERE user_id = ?').get(id).n, 0);

  assert.deepEqual(events.filter((e) => e.type === 'review_done').map((e) => e.data), [{ correct: 3, cleared: 0 }, { correct: 3, cleared: 3 }]);
  assert.ok(events.filter((e) => e.type === 'answer').slice(3).every((e) => e.data.mode === 'review'));
  assert.equal((await ok(client.get('/api/games/records'))).records.modes.review.games, 2);
  await fails(client.post('/api/games', { mode: 'review' }), 409, 'conflict');
});

test('fallar otra vez en el repaso vuelve a poner la cuenta a cero', async (t) => {
  const { client, fail, review, srv, id } = await setup(t);
  fail('alfa-1-010');
  const streak = () => srv.db.prepare('SELECT correct_streak AS n FROM wrong_answers WHERE user_id = ? AND question_id = ?').get(id, 'alfa-1-010')?.n;
  const play = async (how) => {
    const created = await startGame(client, { mode: 'review' });
    assert.equal(created.question.id, 'alfa-1-010');
    return (await ok(sendAnswer(client, created.question, how))).summary;
  };
  assert.deepEqual((await play(true)).review, { cleared: 0, remaining: 1 });
  assert.equal(streak(), 1);
  assert.deepEqual((await play(false)).review, { cleared: 0, remaining: 1 });
  assert.equal(streak(), 0);
  await play(true);
  assert.deepEqual((await play(true)).review, { cleared: 1, remaining: 0 });
  assert.equal((await review()).pending, 0);
});

test('como mucho 10 preguntas por partida, y se puede repasar un solo planeta', async (t) => {
  const { client, fail } = await setup(t);
  const alfa = Array.from({ length: 12 }, (_, i) => `alfa-1-0${10 + i}`);
  const beta = ['beta-2-010', 'beta-2-011'];
  fail(...alfa, ...beta);

  const all = await startGame(client, { mode: 'review' });
  assert.equal(all.game.total, 10);
  const played = await playToEnd(client, all.question);
  assert.equal(new Set(played.questions.map((q) => q.id)).size, 10);
  assert.ok(played.questions.every((q) => [...alfa, ...beta].includes(q.id)));

  const onlyBeta = await startGame(client, { mode: 'review', packIds: ['beta'] });
  assert.equal(onlyBeta.game.total, 2);
  assert.deepEqual(onlyBeta.game.packIds, ['beta']);
  const two = await playToEnd(client, onlyBeta.question);
  assert.deepEqual(two.questions.map((q) => q.id).sort(), beta);
  assert.equal((await fails(client.post('/api/games', { mode: 'review', packIds: ['gamma'] }), 409, 'conflict')).details.reason, 'nothing_to_review');
});

test('saltar en el repaso: cambia por otro fallo pendiente; si no queda ninguno, no se gasta', async (t) => {
  const { srv, client, id, fail } = await setup(t);
  srv.services.inventory.addPowerup(id, 'skip', 2);
  fail('alfa-1-010');
  const lonely = await startGame(client, { mode: 'review' });
  const error = await fails(client.post('/api/games/current/powerup', { powerup: 'skip' }), 409, 'conflict');
  assert.equal(error.details.reason, 'no_replacement');
  assert.equal(srv.services.inventory.getPowerups(id).skip, 2);
  assert.equal((await ok(client.get('/api/games/current'))).question.powerup, null);
  await ok(sendAnswer(client, lonely.question, true));

  fail(...Array.from({ length: 11 }, (_, i) => `beta-1-0${10 + i}`));
  const created = await startGame(client, { mode: 'review' });
  const skipped = await ok(client.post('/api/games/current/powerup', { powerup: 'skip' }));
  assert.notEqual(skipped.question.id, created.question.id);
  assert.equal(srv.services.inventory.getPowerups(id).skip, 1);
  const { questions } = await playToEnd(client, skipped.question);
  assert.equal(questions.length, 10);
  assert.equal(new Set(questions.map((q) => q.id)).size, 10);
  assert.ok(!questions.some((q) => q.id === created.question.id));
});

test('un fallo de un planeta que ya no existe no cuenta para el repaso', async (t) => {
  const { srv, id, review, client } = await setup(t);
  srv.db.prepare('INSERT INTO wrong_answers (user_id, question_id, pack_id, difficulty, last_wrong_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)')
    .run(id, 'retirado-1-001', 'retirado', srv.ctx.now(), srv.ctx.now());
  assert.equal((await review()).pending, 0);
  await fails(client.post('/api/games', { mode: 'review' }), 409, 'conflict');
});
