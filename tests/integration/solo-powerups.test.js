// Comodines en partidas individuales: efecto de cada uno, consumo del inventario y límites.
import test from 'node:test';
import assert from 'node:assert/strict';
import { POWERUP_LIMITS } from '../../shared/constants.js';
import { startTestServer, correctAnswerFor, wrongAnswerFor } from '../helpers.js';
import { assertNoLeak, fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

async function setup(t, powerups = {}) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const clock = installFakeClock(srv.ctx);
  const player = await srv.registerUser();
  for (const [id, qty] of Object.entries(powerups)) srv.services.inventory.addPowerup(player.id, id, qty);
  const inventory = () => srv.services.inventory.getPowerups(player.id);
  const use = (powerup, extra = {}) => client.post('/api/games/current/powerup', { powerup, ...extra });
  const { client } = player;
  return { srv, clock, inventory, use, ...player };
}

/** Avanza (acertando) hasta que la pregunta en curso sea del tipo pedido. */
async function seek(client, question, type) {
  let current = question;
  for (let i = 0; i < 40 && current.t !== type; i++) current = (await ok(sendAnswer(client, current, true, { advance: true }))).question;
  assert.equal(current.t, type);
  return current;
}

// Contrarreloj con dificultad fija: partida larga en la que seguro que salen preguntas de los dos tipos.
const longGame = (client) => startGame(client, { mode: 'timeattack', packIds: ['alfa'], difficulty: 1 });

test('50/50: tacha dos opciones incorrectas, se descuenta del inventario y no deja elegir las tachadas', async (t) => {
  const { client, inventory, use } = await setup(t);
  const question = await seek(client, (await longGame(client)).question, 'multiple');
  assert.equal(inventory().fifty, 2);

  const used = await ok(use('fifty', { seq: question.seq }));
  assertNoLeak(used);
  assert.equal(used.powerup, 'fifty');
  assert.equal(used.effect.eliminated.length, 2);
  assert.ok(!used.effect.eliminated.includes(correctAnswerFor(question)), 'nunca tacha la correcta');
  assert.deepEqual(used.question.eliminated, used.effect.eliminated);
  assert.equal(used.question.seq, question.seq);
  assert.equal(used.question.powerup, 'fifty');
  assert.deepEqual(used.game.powerups.used, ['fifty']);
  assert.equal(used.game.powerups.remainingInGame, 2);
  assert.equal(used.game.powerups.usedOnQuestion, true);
  assert.equal(used.game.powerups.inventory.fifty, 1);
  assert.equal(inventory().fifty, 1);

  assert.equal((await fails(use('freeze'), 409, 'conflict')).details.reason, 'question_limit');
  assert.equal(inventory().freeze, 2, 'un comodín rechazado no se gasta');
  assert.equal((await fails(sendAnswer(client, question, { answer: used.effect.eliminated[0] }), 400, 'validation')).details.field, 'answer');

  const answered = await ok(sendAnswer(client, question, true));
  assert.equal(answered.result.correct, true);
  assert.equal(answered.question.powerup, null, 'la pregunta siguiente empieza sin comodín');
  assert.equal(answered.game.powerups.usedOnQuestion, false);
  const end = await ok(client.post('/api/games/current/finish'));
  assert.equal(end.summary.answers.at(-1).powerup, 'fifty');
  assert.deepEqual(end.summary.powerupsUsed, ['fifty']);
});

test('50/50 no vale en verdadero o falso (y no se gasta)', async (t) => {
  const { client, inventory, use } = await setup(t);
  const question = await seek(client, (await longGame(client)).question, 'truefalse');
  assert.equal((await fails(use('fifty'), 400, 'validation')).details.field, 'powerup');
  assert.equal(inventory().fifty, 2);
  const current = await ok(client.get('/api/games/current'));
  assert.deepEqual(current.game.powerups.used, []);
  assert.equal(current.question.powerup, null);
  await ok(use('freeze')); // otro comodín sí se puede usar en esa pregunta
  assert.equal(question.options, null);
});

test('congelar: 10 segundos más en la pregunta (o en el reloj de la contrarreloj)', async (t) => {
  const { client, clock, inventory, use } = await setup(t);
  const { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  clock.advance(20_000);
  const frozen = await ok(use('freeze'));
  assertNoLeak(frozen);
  assert.deepEqual(frozen.effect, { addedMs: 10_000 });
  assert.equal(frozen.question.remainingMs, 15_000);
  assert.equal(inventory().freeze, 1);
  clock.advance(12_000); // sin congelar ya se habría acabado el tiempo
  const answered = await ok(sendAnswer(client, question, true));
  assert.equal(answered.result.correct, true);
  assert.equal(answered.result.timedOut, false);
  await ok(client.post('/api/games/current/abandon'));

  const timeattack = await longGame(client);
  clock.advance(15_000);
  const extended = await ok(use('freeze'));
  assert.equal(extended.game.clock.remainingMs, 55_000);
  assert.equal(timeattack.game.clock.remainingMs, 60_000);
});

test('doble: la pregunta vale el doble de puntos', async (t) => {
  const { client, use } = await setup(t, { double: 1 });
  const { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const doubled = await ok(use('double'));
  assert.deepEqual(doubled.effect, { double: true });
  assert.equal(doubled.question.double, true);
  const answered = await ok(sendAnswer(client, question, true, { advance: true }));
  assert.equal(answered.result.points, 300);
  assert.equal(answered.question.double, false);
  assert.equal((await ok(sendAnswer(client, answered.question, true))).result.points, 150);
});

test('escudo: al fallar hay segunda oportunidad sin revelar la respuesta ni perder la racha', async (t) => {
  const { client, clock, use, srv, id } = await setup(t);
  const created = await startGame(client, { mode: 'survival', packIds: ['alfa'], difficulty: 1 });
  const question = await seek(client, created.question, 'multiple');
  const streakBefore = (await ok(client.get('/api/games/current'))).game.streak;

  const armed = await ok(use('shield'));
  assert.deepEqual(armed.effect, { shield: true });
  assert.equal(armed.question.shield, true);
  clock.advance(10_000);

  const wrong = wrongAnswerFor(question);
  const missed = await ok(sendAnswer(client, question, false));
  assertNoLeak(missed);
  assert.equal(missed.result.retry, true);
  assert.equal(missed.result.correct, false);
  assert.equal(missed.result.correctAnswer, null, 'la respuesta correcta aún no se enseña');
  assert.equal(missed.result.explanation, null);
  assert.equal(missed.result.lifeLost, false);
  assert.equal(missed.game.phase, 'question');
  assert.equal(missed.game.lives, 3);
  assert.equal(missed.game.wrong, 0);
  assert.equal(missed.game.streak, streakBefore);
  assert.equal(missed.question.id, question.id);
  assert.equal(missed.question.seq, question.seq + 1);
  assert.deepEqual(missed.question.eliminated, [wrong]);
  assert.equal(missed.question.secondChance, true);
  assert.equal(missed.question.shield, false);
  assert.equal(missed.question.remainingMs, missed.question.timeLimitMs, 'el tiempo vuelve a empezar');
  assert.equal(srv.services.activity.getCounter(id, 'answers'), streakBefore, 'el intento perdonado no cuenta como respuesta');

  // La petición repetida (mismo seq) no gasta la segunda oportunidad, ni se puede repetir la opción tachada.
  assert.equal((await fails(sendAnswer(client, question, false), 409, 'conflict')).details.reason, 'not_current');
  await fails(sendAnswer(client, missed.question, { answer: wrong }), 400, 'validation');

  const saved = await ok(sendAnswer(client, missed.question, true));
  assert.equal(saved.result.correct, true);
  assert.equal(saved.result.retry, false);
  assert.equal(saved.result.secondChance, true);
  assert.equal(saved.result.streak, streakBefore + 1);
  assert.equal(saved.result.ms, 10_000, 'el tiempo de respuesta cuenta desde que se sirvió la pregunta');
  assert.equal(saved.game.lives, 3);
});

test('escudo: el segundo fallo sí cuenta, y también protege de quedarse sin tiempo', async (t) => {
  const { client, clock, use } = await setup(t, { shield: 1 });
  const created = await startGame(client, { mode: 'survival', packIds: ['alfa'], difficulty: 1 });
  await ok(use('shield'));
  const first = await ok(sendAnswer(client, created.question, false));
  assert.equal(first.result.retry, true);
  const second = await ok(sendAnswer(client, first.question, created.question.t === 'truefalse' ? false : { answer: wrongSecond(first.question) }, { advance: true }));
  assert.equal(second.result.retry, false);
  assert.equal(second.result.correct, false);
  assert.equal(second.result.correctAnswer, correctAnswerFor(created.question));
  assert.equal(second.game.lives, 2);
  assert.equal(second.game.wrong, 1);

  await ok(use('shield'));
  clock.advance(second.question.timeLimitMs + 5000);
  const late = await ok(sendAnswer(client, second.question, null));
  assert.equal(late.result.retry, true);
  assert.equal(late.result.timedOut, true);
  assert.equal(late.game.lives, 2);
  assert.deepEqual(late.question.eliminated, []);
  assert.equal((await ok(sendAnswer(client, late.question, true))).result.correct, true);
});

/** Una opción incorrecta que no esté tachada. */
function wrongSecond(question) {
  return question.options.findIndex((option, i) => !option.startsWith('Correcta') && !question.eliminated.includes(i));
}

test('saltar: cambia la pregunta por otra y la saltada no cuenta', async (t) => {
  const { client, clock, inventory, use, srv, id } = await setup(t, { skip: 2 });
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 2 });
  clock.advance(15_000);
  const skipped = await ok(use('skip'));
  assertNoLeak(skipped);
  assert.deepEqual(skipped.effect, { skipped: created.question.id });
  assert.notEqual(skipped.question.id, created.question.id);
  assert.equal(skipped.question.d, 2);
  assert.equal(skipped.question.number, 1);
  assert.equal(skipped.question.seq, created.question.seq + 1);
  assert.equal(skipped.question.remainingMs, 20_000, 'la pregunta nueva estrena reloj');
  assert.equal(skipped.question.powerup, 'skip');
  assert.equal(skipped.game.answered, 0);
  assert.equal(inventory().skip, 1);
  assert.equal((await fails(sendAnswer(client, created.question, true), 409, 'conflict')).details.reason, 'not_current');
  assert.equal((await fails(use('skip'), 409, 'conflict')).details.reason, 'question_limit');

  const { end, questions } = await playToEnd(client, skipped.question);
  assert.equal(end.summary.answered, 10);
  assert.ok(!end.summary.answers.some((a) => a.id === created.question.id));
  assert.ok(!questions.some((q) => q.id === created.question.id), 'la pregunta saltada no vuelve a salir');
  assert.equal(srv.services.activity.getCounter(id, 'answers'), 10);
});

test('límites: tres comodines por partida y solo los que se tienen', async (t) => {
  const { client, inventory, use } = await setup(t, { freeze: 5 });
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  assert.equal(POWERUP_LIMITS.perGame, 3);

  assert.equal((await fails(use('double'), 409, 'conflict')).message, 'No te quedan comodines de ese tipo.');
  assert.equal((await fails(use('teleport'), 400, 'validation')).details.field, 'powerup');
  assert.equal((await fails(use('freeze', { seq: 99 }), 409, 'conflict')).details.reason, 'not_current');
  assert.deepEqual((await ok(client.get('/api/games/current'))).game.powerups.used, []);

  let question = created.question;
  for (let i = 0; i < 3; i++) {
    await ok(use('freeze'));
    question = (await ok(sendAnswer(client, question, true, { advance: true }))).question;
  }
  assert.equal(inventory().freeze, 4);
  const error = await fails(use('freeze'), 409, 'conflict');
  assert.equal(error.details.reason, 'game_limit');
  assert.equal(inventory().freeze, 4);
  assert.equal((await ok(client.get('/api/games/current'))).game.powerups.remainingInGame, 0);
});

test('los comodines solo se usan con una pregunta en juego y con tiempo', async (t) => {
  const { client, clock, inventory, use } = await setup(t);
  const held = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, hold: true });
  assert.equal(held.game.phase, 'ready');
  assert.equal((await fails(use('freeze'), 409, 'conflict')).details.reason, 'no_question');
  const { question } = await ok(client.post('/api/games/current/next'));
  await ok(sendAnswer(client, question, true));
  assert.equal((await fails(use('freeze'), 409, 'conflict')).details.reason, 'no_question'); // fase de lectura
  const next = await ok(client.post('/api/games/current/next'));
  clock.advance(next.question.timeLimitMs + 1);
  assert.equal((await fails(use('freeze'), 409, 'conflict')).details.reason, 'time_over');
  assert.equal(inventory().freeze, 2);
});

test('en el reto diario no hay comodines', async (t) => {
  const { client, inventory, use } = await setup(t);
  const daily = await startGame(client, { mode: 'daily' });
  assert.equal(daily.game.powerups.allowed, false);
  assert.equal(daily.game.powerups.remainingInGame, 0);
  for (const powerup of ['fifty', 'freeze', 'shield']) assert.equal((await fails(use(powerup), 409, 'conflict')).details.reason, 'not_allowed');
  assert.deepEqual(inventory(), { fifty: 2, freeze: 2, double: 0, shield: 1, skip: 0 });
});
