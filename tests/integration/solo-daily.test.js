// Reto diario: mismas preguntas para todos, una vez al día, puntuación para la clasificación.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY } from '../../shared/constants.js';
import { startTestServer } from '../helpers.js';
import { captureEvents, fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const DAY_MS = 86_400_000;
const NOON = '2031-03-10T11:00:00Z'; // mediodía en Madrid: lejos del cambio de día

async function setup(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const clock = installFakeClock(srv.ctx, new Date(NOON).getTime());
  const player = await srv.registerUser();
  const status = (client = player.client) => ok(client.get('/api/daily-challenge'));
  return { srv, clock, status, ...player };
}

test('estado del reto: disponible, con cuenta atrás hasta la medianoche de Madrid', async (t) => {
  const { status, client } = await setup(t);
  assert.deepEqual(await status(), {
    day: '2031-03-10', status: 'available', canPlay: true, off: false, questions: 10, reward: { coins: ECONOMY.dailyChallengeCoins },
    myScore: null, players: 0, resetsInMs: 12 * 3_600_000, resetsAt: '2031-03-10T23:00:00.000Z',
  });
  assert.equal((await ok(client.get('/api/me'))).notices.dailyChallenge, true);
});

test('las 10 preguntas (y el orden de sus opciones) son las mismas para todos, de planetas gratuitos y de fácil a difícil', async (t) => {
  const { srv, client } = await setup(t);
  const other = await srv.registerUser({ grade: 6 });
  // Los planetas y la dificultad que se pidan dan igual: el reto es el que es.
  const mine = await startGame(client, { mode: 'daily', packIds: ['gamma'], difficulty: 3 });
  const theirs = await startGame(other.client, { mode: 'daily' });
  assert.equal(mine.game.total, 10);
  assert.equal(mine.game.dailyDay, '2031-03-10');
  assert.equal(mine.game.powerups.allowed, false);
  assert.equal(mine.game.canFinish, false);

  const a = await playToEnd(client, mine.question, (number) => number % 2 === 0);
  const b = await playToEnd(other.client, theirs.question);
  const shape = (questions) => questions.map((q) => ({ id: q.id, options: q.options }));
  assert.deepEqual(shape(a.questions), shape(b.questions));
  assert.deepEqual(a.questions.map((q) => q.d), [1, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
  assert.ok(a.questions.every((q) => ['alfa', 'beta'].includes(q.packId)));
  assert.equal(new Set(a.questions.map((q) => q.id)).size, 10);
  assert.equal((await ok(client.get('/api/me'))).user.settings.difficulty, 'auto', 'la dificultad pedida no se recuerda: en el reto no se elige');
});

test('otro servidor elige el mismo reto para el mismo día', async (t) => {
  const first = await setup(t);
  const second = await setup(t);
  const a = await startGame(first.client, { mode: 'daily' });
  const b = await startGame(second.client, { mode: 'daily' });
  assert.equal(a.question.id, b.question.id);
  assert.deepEqual(a.question.options, b.question.options);
  assert.deepEqual(first.srv.services.dailyChallenge.questionsFor().map((q) => q.id), second.srv.services.dailyChallenge.questionsFor().map((q) => q.id));
});

test('terminar el reto: 60 monedas, puntuación guardada, evento y ya no se puede repetir hoy', async (t) => {
  const { srv, client, id, status, clock } = await setup(t);
  const events = captureEvents(srv, ['daily_done', 'game_end']);
  const created = await startGame(client, { mode: 'daily' });
  assert.equal((await status()).status, 'playing');
  assert.equal((await status()).canPlay, false);
  clock.advance(2000);
  const { end } = await playToEnd(client, created.question, (number) => number !== 10);

  const { summary } = end;
  assert.equal(summary.mode, 'daily');
  assert.equal(summary.correct, 9);
  assert.deepEqual(summary.daily, { day: '2031-03-10', rank: 1, players: 1 });
  assert.deepEqual(summary.earnings, { answerCoins: 0, perfectCoins: 0, starCoins: 0, bossCoins: 0, bossGems: 0, dailyCoins: 60, answerXp: 4 * 10 + 3 * 15 + 2 * 20, completionXp: 20 });
  assert.ok(end.rewards.coins >= 60);
  assert.deepEqual(events.find((e) => e.type === 'daily_done'), { type: 'daily_done', userId: id, data: { correct: 9, total: 10, score: summary.score } });
  assert.equal(events.find((e) => e.type === 'game_end').data.mode, 'daily');

  assert.deepEqual(srv.db.prepare('SELECT day, score, correct, total, duration_ms AS durationMs FROM daily_challenge_scores WHERE user_id = ?').get(id),
    { day: '2031-03-10', score: summary.score, correct: 9, total: 10, durationMs: 2000 });
  assert.equal(srv.db.prepare('SELECT daily_challenge_done AS done FROM daily_state WHERE user_id = ? AND day = ?').get(id, '2031-03-10').done, 1);

  const after = await status();
  assert.equal(after.status, 'done');
  assert.equal(after.canPlay, false);
  assert.equal(after.players, 1);
  assert.deepEqual({ ...after.myScore, finishedAt: null }, { score: summary.score, correct: 9, total: 10, durationMs: 2000, finishedAt: null, rank: 1, players: 1 });
  assert.match(after.myScore.finishedAt, /^2031-03-10T/);
  assert.equal((await ok(client.get('/api/me'))).notices.dailyChallenge, false);
  assert.equal((await fails(client.post('/api/games', { mode: 'daily' }), 409, 'conflict')).details.reason, 'daily_played');
  assert.equal((await ok(client.get('/api/games/overview'))).daily.status, 'done');
  assert.equal((await ok(client.get('/api/games/records'))).records.modes.daily.bestCorrect, 9);
});

test('puesto en la clasificación del día: más puntos primero; a igualdad, quien tardó menos', async (t) => {
  const { srv, client, status, clock } = await setup(t);
  const second = await srv.registerUser();
  const third = await srv.registerUser();
  const play = async (who, decide, thinkMs = 0) => {
    const created = await startGame(who, { mode: 'daily' });
    clock.advance(thinkMs);
    const { end } = await playToEnd(who, created.question, decide);
    return end.summary;
  };
  // El reloj falso no corre solo: tres partidas perfectas empatan a puntos salvo por el tiempo pensado en la 1.ª pregunta...
  const slow = await play(client, () => true, 3000);
  assert.deepEqual(slow.daily, { day: '2031-03-10', rank: 1, players: 1 });
  const worse = await play(second.client, (number) => number > 2);
  assert.deepEqual(worse.daily, { day: '2031-03-10', rank: 2, players: 2 });
  const fast = await play(third.client, () => true);
  assert.ok(fast.score > slow.score, 'responder antes da más puntos');
  assert.deepEqual(fast.daily, { day: '2031-03-10', rank: 1, players: 3 });
  assert.equal((await status()).myScore.rank, 2);
  assert.equal((await status(second.client)).myScore.rank, 3);
  assert.equal((await status(third.client)).players, 3);

  // Empate a puntos (fallar no puntúa, se tarde lo que se tarde): gana quien menos tiempo ha usado.
  const fourth = await srv.registerUser();
  const fifth = await srv.registerUser();
  const pondered = await play(fourth.client, (number) => number > 1, 9000);
  const quick = await play(fifth.client, (number) => number > 1);
  assert.equal(pondered.score, quick.score);
  assert.equal((await status(fourth.client)).myScore.rank, 4);
  assert.equal((await status(fifth.client)).myScore.rank, 3);
  assert.equal((await status(second.client)).myScore.rank, 5);
});

test('abandonar el reto lo da por jugado: no se pueden ver las preguntas y volver a empezar', async (t) => {
  const { srv, client, id, status } = await setup(t);
  const created = await startGame(client, { mode: 'daily' });
  await ok(sendAnswer(client, created.question, true));
  const left = await ok(client.post('/api/games/current/abandon'));
  assert.equal(left.summary.earnings.dailyCoins, 0);
  assert.equal((await status()).status, 'missed');
  assert.equal((await status()).myScore, null);
  assert.equal((await fails(client.post('/api/games', { mode: 'daily' }), 409, 'conflict')).details.reason, 'daily_played');
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM daily_challenge_scores WHERE user_id = ?').get(id).n, 0);
  assert.equal((await ok(client.get('/api/me'))).notices.dailyChallenge, false);
});

test('al día siguiente hay un reto nuevo', async (t) => {
  const { client, status, clock, srv } = await setup(t);
  const today = await startGame(client, { mode: 'daily' });
  const first = await playToEnd(client, today.question);
  assert.equal(first.end.summary.perfect, true);
  assert.equal(first.end.summary.earnings.perfectCoins, ECONOMY.coinsPerfectGame);

  // A las 23:30 de Madrid sigue siendo el mismo reto; pasada la medianoche, otro.
  clock.set('2031-03-10T22:30:00Z');
  assert.equal((await status()).status, 'done');
  assert.equal((await status()).resetsInMs, 30 * 60_000);
  clock.set('2031-03-10T23:00:01Z');
  const next = await status();
  assert.deepEqual({ day: next.day, status: next.status, canPlay: next.canPlay, myScore: next.myScore, players: next.players }, { day: '2031-03-11', status: 'available', canPlay: true, myScore: null, players: 0 });

  const tomorrow = await startGame(client, { mode: 'daily' });
  assert.equal(tomorrow.game.dailyDay, '2031-03-11');
  const second = await playToEnd(client, tomorrow.question);
  assert.notDeepEqual(second.questions.map((q) => q.id), first.questions.map((q) => q.id));
  assert.equal(second.end.summary.daily.day, '2031-03-11');
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM daily_challenge_scores').get().n, 2);
  clock.advance(DAY_MS);
  assert.equal((await status()).day, '2031-03-12');
});

test('un reto empezado antes de medianoche y terminado después puntúa en su día', async (t) => {
  const { client, status, clock } = await setup(t);
  clock.set('2031-03-10T22:59:00Z');
  const created = await startGame(client, { mode: 'daily' });
  clock.set('2031-03-10T23:02:00Z');
  const resumed = await ok(client.get('/api/games/current'));
  const { end } = await playToEnd(client, resumed.question, () => null);
  assert.equal(end.summary.daily.day, '2031-03-10');
  assert.equal(created.game.dailyDay, '2031-03-10');
  assert.equal((await status()).status, 'available', 'el reto del día nuevo sigue libre');
});

test('sin planetas gratuitos no hay reto diario', async (t) => {
  const srv = await startTestServer({ packs: [{ id: 'gamma', unlock: { type: 'coins', price: 100 } }] });
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  const state = await ok(client.get('/api/daily-challenge'));
  assert.equal(state.status, 'unavailable');
  assert.equal(state.canPlay, false);
  assert.equal(state.questions, 0);
  assert.equal((await fails(client.post('/api/games', { mode: 'daily' }), 409, 'conflict')).details.reason, 'daily_unavailable');
});
