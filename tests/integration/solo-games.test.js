// Partidas individuales por la API REST: partida rápida de principio a fin, validación de la
// creación, reanudar, trampas, abandonar, prueba del día, tope de monedas y reinicio del servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ECONOMY } from '../../shared/constants.js';
import { startTestServer, correctAnswerFor, makeQuestions, writeContentDir } from '../helpers.js';
import { assertNoLeak, captureEvents, fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const DAY_MS = 86_400_000;

async function setup(t, options) {
  const srv = await startTestServer(options);
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  const clock = installFakeClock(srv.ctx);
  const player = await srv.registerUser();
  return { srv, clock, ...player };
}

const count = (srv, table, where = '1 = 1') => srv.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;

test('todas las rutas de partidas piden sesión', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const anonymous = srv.client();
  for (const path of ['/api/games/current', '/api/games/overview', '/api/games/records', '/api/games/last', '/api/adventure', '/api/adventure/alfa', '/api/review', '/api/daily-challenge']) {
    await fails(anonymous.get(path), 401, 'unauthorized');
  }
  for (const path of ['/api/games', '/api/games/current/answer', '/api/games/current/next', '/api/games/current/powerup', '/api/games/current/finish', '/api/games/current/abandon']) {
    await fails(anonymous.post(path, {}), 401, 'unauthorized');
  }
});

test('partida rápida completa: fases, corrección, resumen, premios, historial y eventos', async (t) => {
  const { srv, client, id } = await setup(t);
  const events = captureEvents(srv, ['answer', 'game_end']);
  const before = srv.services.users.getWallet(id);

  const created = await startGame(client, { mode: 'classic', packIds: ['alfa', 'beta'], difficulty: 2 });
  assert.equal(created.game.mode, 'classic');
  assert.equal(created.game.phase, 'question');
  assert.equal(created.game.total, 10);
  assert.deepEqual(created.game.packIds, ['alfa', 'beta']);
  assert.equal(created.finished, false);
  assert.equal(created.question.number, 1);
  assert.equal(created.question.timeLimitMs, 20_000);

  // Primera pregunta con el flujo «con pausa»: responder → leer → pedir la siguiente.
  const first = await ok(sendAnswer(client, created.question, true));
  assert.equal(first.result.correct, true);
  assert.equal(first.result.correctAnswer, correctAnswerFor(created.question));
  assert.match(first.result.explanation, /^Explicación de la pregunta/);
  assert.equal(first.result.points, 225);
  assert.equal(first.game.phase, 'feedback');
  assert.equal(first.question, null);
  assert.equal(first.finished, false);
  const second = await ok(client.post('/api/games/current/next'));
  assertNoLeak(second);
  assert.equal(second.question.number, 2);
  assert.notEqual(second.question.id, created.question.id);

  // El resto: falla la 4.ª y deja pasar el tiempo en la 7.ª.
  const { end, questions } = await playToEnd(client, second.question, (number) => (number === 4 ? false : number === 7 ? null : true));
  assert.equal(new Set([created.question.id, ...questions.map((q) => q.id)]).size, 10, 'no se repiten preguntas');
  assert.ok(questions.every((q) => q.d === 2 && ['alfa', 'beta'].includes(q.packId)));

  assert.equal(end.finished, true);
  assert.equal(end.game.phase, 'finished');
  assert.equal(end.question, null);
  const { summary, rewards, wallet } = end;
  assert.equal(summary.mode, 'classic');
  assert.equal(summary.answered, 10);
  assert.equal(summary.correct, 8);
  assert.equal(summary.wrong, 2);
  assert.equal(summary.accuracy, 80);
  assert.equal(summary.maxStreak, 3);
  assert.equal(summary.perfect, false);
  assert.equal(summary.counted, true);
  assert.equal(summary.abandoned, false);
  assert.equal(summary.score, end.game.score);
  assert.equal(summary.avgMs, 0);
  assert.deepEqual(summary.earnings, { answerCoins: 8 * 5, perfectCoins: 0, starCoins: 0, bossCoins: 0, bossGems: 0, dailyCoins: 0, answerXp: 8 * 15, completionXp: 20 });
  assert.deepEqual(summary.records, { bestScore: summary.score, bestCorrect: 8, newBestScore: true, newBestCorrect: true });

  // Pantalla de repaso: cada pregunta con tu respuesta, la correcta y la explicación.
  assert.equal(summary.answers.length, 10);
  assert.deepEqual(summary.answers.map((a) => a.correct), [true, true, true, false, true, true, false, true, true, true]);
  const timedOut = summary.answers[6];
  assert.equal(timedOut.timedOut, true);
  assert.equal(timedOut.answer, null);
  for (const entry of summary.answers) {
    assert.deepEqual(Object.keys(entry), ['number', 'id', 'packId', 'd', 't', 'q', 'options', 'image', 'optionImages', 'map', 'sound', 'answer', 'correct', 'share', 'near', 'timedOut', 'correctAnswer', 'explanation', 'ms', 'points', 'powerup', 'secondChance']);
    assert.equal(entry.correctAnswer, correctAnswerFor(entry));
    assert.match(entry.explanation, /^Explicación/);
  }

  // Premios (otras áreas pueden añadir logros o misiones: aquí se comprueba el mínimo de la partida).
  assert.deepEqual(Object.keys(rewards).sort(), ['achievements', 'chests', 'coins', 'gems', 'items', 'levelUps', 'missions', 'packs', 'powerups', 'xp']);
  assert.ok(rewards.coins >= 40);
  assert.ok(rewards.xp >= 140);
  assert.ok(wallet.coins >= before.coins + 40);
  assert.ok(wallet.xp >= before.xp + 140);
  assert.deepEqual(wallet, srv.services.users.getWallet(id));

  // Actividad: historial, estadísticas, repaso y eventos.
  const history = srv.db.prepare('SELECT * FROM game_history WHERE user_id = ?').all(id);
  assert.equal(history.length, 1);
  assert.equal(history[0].mode, 'classic');
  assert.equal(history[0].correct, 8);
  assert.equal(history[0].total, 10);
  assert.equal(history[0].score, summary.score);
  assert.equal(history[0].difficulty, '2');
  assert.equal(JSON.parse(history[0].meta).gameId, summary.gameId);
  assert.equal(srv.db.prepare('SELECT SUM(answers) AS n FROM answer_stats WHERE user_id = ?').get(id).n, 10);
  assert.equal(count(srv, 'wrong_answers'), 2);
  assert.equal(count(srv, 'solo_games'), 0);

  const answers = events.filter((e) => e.type === 'answer');
  assert.equal(answers.length, 10);
  assert.ok(answers.every((e) => e.userId === id && e.data.mode === 'classic' && e.data.online === false && e.data.difficulty === 2));
  assert.deepEqual(answers.map((e) => e.data.streak), [1, 2, 3, 0, 1, 2, 0, 1, 2, 3]);
  const [gameEnd] = events.filter((e) => e.type === 'game_end');
  assert.deepEqual(gameEnd.data, { mode: 'classic', online: false, packIds: ['alfa', 'beta'], difficulty: 2, correct: 8, total: 10, perfect: false, score: summary.score, maxStreak: 3, place: null, players: null, won: false });

  // Ya no hay partida; el resultado se puede volver a pedir y los récords quedan apuntados.
  assert.deepEqual((await ok(client.get('/api/games/current'))).game, null);
  const last = await ok(client.get('/api/games/last'));
  assert.deepEqual(last.result.summary, summary);
  assert.deepEqual(last.result.rewards, rewards);
  const { records } = await ok(client.get('/api/games/records'));
  assert.deepEqual(records.modes.classic, { games: 1, bestScore: summary.score, bestCorrect: 8 });
  assert.deepEqual(records.modes.survival, { games: 0, bestScore: 0, bestCorrect: 0 });
  assert.equal(records.bestStreak, 3);
  assert.equal(records.games, 1);
});

test('partida perfecta: bonus de monedas y cuenta como perfecta', async (t) => {
  const { srv, client, id } = await setup(t);
  const { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 3 });
  const { end } = await playToEnd(client, question);
  assert.equal(end.summary.perfect, true);
  assert.equal(end.summary.correct, 10);
  assert.deepEqual(end.summary.earnings, { answerCoins: 60, perfectCoins: ECONOMY.coinsPerfectGame, starCoins: 0, bossCoins: 0, bossGems: 0, dailyCoins: 0, answerXp: 200, completionXp: 20 });
  assert.ok(end.rewards.coins >= 85);
  assert.equal(srv.services.activity.getCounter(id, 'perfect_games'), 1);
  assert.equal(srv.db.prepare('SELECT game_coins AS n FROM daily_state WHERE user_id = ?').get(id).n, 85);
});

test('crear partida: valida modo, planetas, dificultad y propiedad', async (t) => {
  const { client, id, srv } = await setup(t);
  const create = (body) => client.post('/api/games', body);
  assert.equal((await fails(create({}), 400, 'validation')).details.field, 'mode');
  assert.equal((await fails(create({ mode: 'quick', packIds: ['alfa'] }), 400, 'validation')).details.field, 'mode');
  assert.equal((await fails(create({ mode: 'classic' }), 400, 'validation')).details.field, 'packIds');
  assert.equal((await fails(create({ mode: 'classic', packIds: [] }), 400, 'validation')).details.field, 'packIds');
  assert.equal((await fails(create({ mode: 'classic', packIds: 'alfa' }), 400, 'validation')).details.field, 'packIds');
  assert.equal((await fails(create({ mode: 'classic', packIds: ['alfa', 'alfa'] }), 400, 'validation')).details.field, 'packIds');
  assert.equal((await fails(create({ mode: 'classic', packIds: [7] }), 400, 'validation')).details.field, 'packIds');
  assert.equal((await fails(create({ mode: 'classic', packIds: ['alfa'], difficulty: 5 }), 400, 'validation')).details.field, 'difficulty');
  assert.equal((await fails(create({ mode: 'classic', packIds: ['alfa'], difficulty: '2' }), 400, 'validation')).details.field, 'difficulty');
  assert.equal((await fails(create({ mode: 'classic', packIds: ['alfa'], hold: 'si' }), 400, 'validation')).details.field, 'hold');
  await fails(create({ mode: 'timeattack', packIds: ['no-existe'] }), 404, 'not_found');
  await fails(create({ mode: 'survival', packIds: ['custom:1'] }), 404, 'not_found');
  const locked = await fails(create({ mode: 'classic', packIds: ['alfa', 'gamma'] }), 403, 'locked');
  assert.equal(locked.details.packId, 'gamma');
  await fails(create({ mode: 'timeattack', packIds: ['gamma'], trial: true }), 400, 'validation');
  assert.equal(srv.services.games.peek(id), null, 'ningún intento fallido deja una partida creada');

  // Con el planeta ya comprado sí se puede.
  srv.services.rewards.grant(id, { packs: ['gamma'] });
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa', 'gamma'] });
  assert.equal(created.game.difficulty, 'auto', 'sin dificultad se usa la preferida del jugador');
});

test('recuerda el modo, la dificultad y los planetas elegidos', async (t) => {
  const { client } = await setup(t);
  await startGame(client, { mode: 'survival', packIds: ['beta'], difficulty: 3 });
  const { user } = await ok(client.get('/api/me'));
  assert.equal(user.settings.lastMode, 'survival');
  assert.equal(user.settings.difficulty, 3);
  assert.deepEqual(user.settings.lastPacks, ['beta']);
  await ok(client.post('/api/games/current/abandon'));
  const next = await startGame(client, { mode: 'classic', packIds: ['alfa'] });
  assert.equal(next.game.difficulty, 3, 'la dificultad recordada se aplica si no se indica otra');
});

test('una sola partida: crear otra da game_in_progress y GET current permite reanudar', async (t) => {
  const { client, clock } = await setup(t);
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const error = await fails(client.post('/api/games', { mode: 'timeattack', packIds: ['alfa'] }), 409, 'game_in_progress');
  assert.deepEqual(error.details, { gameId: created.game.id, mode: 'classic' });

  clock.advance(4000);
  const resumed = await ok(client.get('/api/games/current'));
  assertNoLeak(resumed);
  assert.equal(resumed.game.id, created.game.id);
  assert.deepEqual({ ...resumed.question, remainingMs: null }, { ...created.question, remainingMs: null });
  assert.equal(resumed.question.remainingMs, 21_000);
  assert.equal(resumed.result, null);
  assert.deepEqual((await ok(client.get('/api/me'))).notices.soloGame, { id: created.game.id, mode: 'classic' });

  const overview = await ok(client.get('/api/games/overview'));
  assert.deepEqual(overview.current, { id: created.game.id, mode: 'classic', phase: 'question' });
  assert.equal(overview.daily.status, 'available');
  assert.deepEqual(overview.trial, { available: true, usedPackId: null });
  assert.deepEqual(overview.powerups, { fifty: 2, freeze: 2, double: 0, shield: 1, skip: 0 });
  assert.equal(overview.coinsLeftToday, ECONOMY.dailyGameCoinCap);
  assert.equal(resumed.lastQuestion, null, 'fuera de la fase feedback no hay «última pregunta»');

  // En la fase feedback (contestada, sin pedir la siguiente) se reanuda con la corrección completa:
  // result + la pregunta tal como se mostró (mismas opciones y en el mismo orden), sin tiempos.
  const answered = await ok(sendAnswer(client, created.question, false));
  assert.equal(answered.game.phase, 'feedback');
  const inFeedback = await ok(client.get('/api/games/current'));
  assertNoLeak(inFeedback);
  assert.equal(inFeedback.question, null);
  assert.deepEqual(inFeedback.result, answered.result);
  const { number, id, packId, d, t: type, q, options } = created.question;
  assert.deepEqual(inFeedback.lastQuestion, { number, id, packId, d, t: type, q, options, image: null, optionImages: null, map: null, sound: null });
  assert.equal(inFeedback.lastQuestion.id, inFeedback.result.questionId);

  await ok(client.post('/api/games/current/abandon'));
  assert.equal((await ok(client.get('/api/me'))).notices.soloGame, null);
});

test('trampas: ni dos respuestas, ni preguntas viejas, ni respuestas con formato raro', async (t) => {
  const { client, srv, id } = await setup(t);
  const { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const post = (body) => client.post('/api/games/current/answer', body);

  assert.equal((await fails(post({ seq: question.seq }), 400, 'validation')).details.field, 'answer');
  assert.equal((await fails(post({ answer: 0 }), 400, 'validation')).details.field, 'seq');
  for (const answer of [4, -1, 1.5, '0', [0], { value: 0 }]) {
    assert.equal((await fails(post({ seq: question.seq, answer }), 400, 'validation')).details.field, 'answer');
  }
  const wrongType = question.t === 'truefalse' ? 1 : false;
  await fails(post({ seq: question.seq, answer: wrongType }), 400, 'validation');
  assert.equal((await fails(post({ seq: question.seq + 5, answer: null }), 409, 'conflict')).details.reason, 'not_current');
  assert.equal((await ok(client.get('/api/games/current'))).game.answered, 0, 'nada de lo anterior ha gastado la pregunta');

  // Dos respuestas a la vez a la misma pregunta: solo cuenta una.
  const [a, b] = await Promise.all([sendAnswer(client, question, true), sendAnswer(client, question, true)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal((a.status === 409 ? a : b).body.error.details.reason, 'already_answered');
  assert.equal(srv.services.activity.getCounter(id, 'answers'), 1);

  const next = await ok(client.post('/api/games/current/next'));
  assert.equal((await fails(sendAnswer(client, question, true), 409, 'conflict')).details.reason, 'not_current');
  await ok(sendAnswer(client, next.question, true));
  assert.equal((await fails(sendAnswer(client, next.question, true), 409, 'conflict')).details.reason, 'already_answered');

  // Sin partida no hay nada que contestar.
  await ok(client.post('/api/games/current/abandon'));
  for (const path of ['answer', 'next', 'powerup', 'finish', 'abandon']) {
    const body = path === 'answer' ? { seq: 1, answer: null } : path === 'powerup' ? { powerup: 'fifty' } : {};
    assert.equal((await fails(client.post(`/api/games/current/${path}`, body), 404, 'not_found')).details.reason, 'no_game');
  }
});

test('abandonar: sin premios ni historial, pero los fallos quedan guardados para el repaso', async (t) => {
  const { client, srv, id } = await setup(t);
  const before = srv.services.users.getWallet(id);
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  let step = await ok(sendAnswer(client, created.question, true, { advance: true }));
  step = await ok(sendAnswer(client, step.question, false, { advance: true }));
  const pending = step.question;

  const left = await ok(client.post('/api/games/current/abandon'));
  assert.equal(left.abandoned, true);
  assert.equal(left.finished, true);
  assert.equal(left.game.phase, 'finished');
  assert.equal(left.summary.abandoned, true);
  assert.equal(left.summary.counted, false);
  assert.equal(left.summary.answered, 2);
  assert.equal(left.summary.records, null);
  assert.deepEqual(left.summary.earnings, { answerCoins: 0, perfectCoins: 0, starCoins: 0, bossCoins: 0, bossGems: 0, dailyCoins: 0, answerXp: 0, completionXp: 0 });
  assert.deepEqual(left.summary.answers.map((a) => a.id), [created.question.id, left.summary.answers[1].id]);
  assert.ok(!JSON.stringify(left).includes(`"id":"${pending.id}"`), 'la pregunta que quedó sin contestar no se revela');

  const after = srv.services.users.getWallet(id);
  assert.equal(after.coins, before.coins + left.rewards.coins, 'solo lo que ya hubieran dado logros o misiones');
  assert.equal(count(srv, 'game_history'), 0);
  assert.equal(count(srv, 'wrong_answers'), 1);
  assert.equal((await ok(client.get('/api/review'))).pending, 1);
  assert.equal((await ok(client.get('/api/games/last'))).result, null);
  assert.equal((await ok(client.get('/api/games/records'))).records.modes.classic.games, 0);
});

test('prueba del día: una partida rápida al día con un planeta que no se tiene', async (t) => {
  const { client, clock, srv, id } = await setup(t);
  await fails(client.post('/api/games', { mode: 'classic', packIds: ['gamma'] }), 403, 'locked');
  await fails(client.post('/api/games', { mode: 'classic', packIds: ['alfa'], trial: true }), 409, 'already_owned');
  await fails(client.post('/api/games', { mode: 'classic', packIds: ['gamma', 'delta'], trial: true }), 400, 'validation');
  await fails(client.post('/api/games', { mode: 'classic', packIds: ['nada'], trial: true }), 404, 'not_found');
  assert.equal((await ok(client.get('/api/packs'))).trial.available, true, 'los intentos fallidos no gastan la prueba');

  const created = await startGame(client, { mode: 'classic', packIds: ['gamma'], trial: true, difficulty: 1 });
  assert.equal(created.game.trial, true);
  assert.equal(created.question.packId, 'gamma');
  assert.deepEqual((await ok(client.get('/api/packs'))).trial, { available: false, usedPackId: 'gamma' });
  const { end } = await playToEnd(client, created.question);
  assert.equal(end.summary.trial, true);
  assert.equal(end.summary.earnings.answerCoins, 30);
  assert.equal(srv.services.packs.owns(id, 'gamma'), false, 'probar un planeta no lo regala');
  assert.deepEqual((await ok(client.get('/api/me'))).user.settings.lastPacks, [], 'el planeta de prueba no se recuerda como elegido');

  // Ni otra vez el mismo ni otro distinto hasta mañana.
  assert.equal((await fails(client.post('/api/games', { mode: 'classic', packIds: ['gamma'], trial: true }), 409, 'conflict')).details.reason, 'trial_used');
  assert.equal((await fails(client.post('/api/games', { mode: 'classic', packIds: ['delta'], trial: true }), 409, 'conflict')).details.reason, 'trial_used');
  assert.deepEqual((await ok(client.get('/api/games/overview'))).trial, { available: false, usedPackId: 'gamma' });

  clock.advance(DAY_MS);
  const tomorrow = await startGame(client, { mode: 'classic', packIds: ['delta'], trial: true });
  assert.equal(tomorrow.question.packId, 'delta');
  // Abandonar no devuelve la prueba.
  await ok(client.post('/api/games/current/abandon'));
  await fails(client.post('/api/games', { mode: 'classic', packIds: ['delta'], trial: true }), 409, 'conflict');
});

test('tope diario de monedas por partidas', async (t) => {
  const { client, srv, id } = await setup(t);
  const day = (await ok(client.get('/api/me'))).day;
  srv.db.prepare('INSERT INTO daily_state (user_id, day, game_coins) VALUES (?, ?, ?) ON CONFLICT (user_id, day) DO UPDATE SET game_coins = excluded.game_coins')
    .run(id, day, ECONOMY.dailyGameCoinCap - 10);
  const { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const { end } = await playToEnd(client, question);
  assert.equal(end.summary.earnings.answerCoins + end.summary.earnings.perfectCoins, 55, 'el resumen dice lo que valía la partida');
  assert.equal(end.rewards.coinsCapped, true);
  assert.equal(srv.db.prepare('SELECT game_coins AS n FROM daily_state WHERE user_id = ? AND day = ?').get(id, day).n, ECONOMY.dailyGameCoinCap);
  assert.equal((await ok(client.get('/api/games/overview'))).coinsLeftToday, 0);
});

test('cada usuario tiene su propia partida', async (t) => {
  const { srv, client } = await setup(t);
  const other = await srv.registerUser();
  const mine = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  assert.equal((await ok(other.client.get('/api/games/current'))).game, null);
  await fails(sendAnswer(other.client, mine.question, true), 404, 'not_found');
  const theirs = await startGame(other.client, { mode: 'survival', packIds: ['beta'], difficulty: 1 });
  assert.notEqual(theirs.game.id, mine.game.id);
  await ok(sendAnswer(other.client, theirs.question, true));
  assert.equal((await ok(client.get('/api/games/current'))).game.answered, 0);
});

test('una partida a medias sobrevive a un reinicio del servidor', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-solo-restart-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await startTestServer({ config: { DATA_DIR: dataDir } });
  const { client } = await first.registerUser();
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const answered = await ok(sendAnswer(client, created.question, true, { advance: true }));
  await first.close();

  const second = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => second.close());
  const again = second.client({ headers: { cookie: client.cookieHeader() } });
  const resumed = await ok(again.get('/api/games/current'));
  assertNoLeak(resumed);
  assert.equal(resumed.game.id, created.game.id);
  assert.equal(resumed.game.answered, 1);
  assert.equal(resumed.game.score, answered.game.score);
  assert.equal(resumed.question.id, answered.question.id);
  assert.deepEqual(resumed.question.options, answered.question.options);
  const { end } = await playToEnd(again, resumed.question);
  assert.equal(end.summary.correct, 10);
});

test('una actualización pone otra pregunta en el id de la que estaba en juego: se sirve entera otra vez y quien acierta, acierta', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-solo-otra-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const content = writeContentDir(join(dir, 'content'), [{ id: 'alfa', unlock: { type: 'free' } }]), config = { DATA_DIR: join(dir, 'data'), CONTENT_DIR: content };
  const first = await startTestServer({ config });
  const start = async (body) => { const user = await first.registerUser(); return { ...user, body: await startGame(user.client, { packIds: ['alfa'], difficulty: 1, ...body }) }; };
  const plain = await start({ mode: 'classic' }), ladder = await start({ mode: 'ladder' }), half = await start({ mode: 'classic' }), done = await start({ mode: 'classic' });
  plain.body = await ok(sendAnswer(plain.client, plain.body.question, true, { advance: true }));
  ladder.body = await ok(ladder.client.post('/api/games/current/lifeline', { lifeline: 'half', seq: ladder.body.question.seq }));
  while (half.body.question.t !== 'multiple') half.body = await ok(sendAnswer(half.client, half.body.question, true, { advance: true }));
  first.services.inventory.addPowerup(half.id, 'fifty', 1);
  half.body = await ok(half.client.post('/api/games/current/powerup', { powerup: 'fifty', seq: half.body.question.seq }));
  await ok(sendAnswer(done.client, done.body.question));
  await first.close();

  // Otra pregunta en cada id: la buena cambia de sitio y lo verdadero pasa a ser falso.
  const swap = (q) => ({ ...q, q: `[otra] ${q.t === 'multiple' ? q.q : q.q.replace(/verdadera|falsa/, (word) => (word === 'falsa' ? 'verdadera' : 'falsa'))}`, ...(q.t === 'multiple' ? { o: [...q.o.slice(1), q.o[0]], a: (q.a + 3) % 4 } : { a: !q.a }) });
  writeFileSync(join(content, 'packs', 'alfa.json'), JSON.stringify({ id: 'alfa', questions: makeQuestions('alfa').map(swap) }));
  const second = await startTestServer({ config });
  t.after(() => second.close());
  const back = ({ client }) => second.client({ headers: { cookie: client.cookieHeader() } });
  const resume = async (one) => {
    const client = back(one), old = one.body.question;
    assert.equal((await fails(sendAnswer(client, old), 409, 'conflict')).details.reason, 'not_current', 'lo que se conteste a la de antes no cuenta');
    const { question } = await ok(client.get('/api/games/current?views=99'));
    assert.deepEqual([question.id, question.number, question.q.startsWith('[otra]')], [old.id, old.number, true]);
    assert.deepEqual((await ok(client.get('/api/games/current?views=99'))).question.seq, question.seq, 'solo se sirve otra vez una');
    return { client, question };
  };

  let { client, question } = await resume(plain);
  const { end } = await playToEnd(client, question);
  assert.deepEqual([end.summary.correct, end.summary.answers.length], [10, 9], 'la contestada antes cuenta, pero no se enseña con el texto de la otra');
  assert.deepEqual((await ok(client.get('/api/games/last'))).result.summary.answers.map((answer) => answer.options), end.summary.answers.map((answer) => answer.options));

  ({ client, question } = await resume(ladder));
  assert.deepEqual([question.eliminated, question.lifelines], [[], []]);
  await ok(client.post('/api/games/current/lifeline', { lifeline: 'half', seq: question.seq }));
  assert.equal((await ok(sendAnswer(client, question))).result.correct, true);

  ({ client, question } = await resume(half));
  assert.deepEqual([question.powerup, question.eliminated.length, question.eliminated.includes(correctAnswerFor(question))], ['fifty', 2, false]);
  assert.equal((await ok(sendAnswer(client, question))).result.correct, true);

  // Ya corregida, esperando «Siguiente»: se ve lo que salió, sin la pregunta que hay ahora en su sitio, y se sigue.
  client = back(done);
  const waiting = await ok(client.get('/api/games/current?views=99'));
  assert.deepEqual([waiting.game.phase, waiting.result.correct, waiting.lastQuestion], ['feedback', true, null]);
  await playToEnd(client, (await ok(client.post('/api/games/current/next'))).question);
});
