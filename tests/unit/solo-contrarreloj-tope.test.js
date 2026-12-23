// Tope de Contrarreloj (docs/AULA.md §3): como mucho 3 minutos desde que arranca el reloj, comodines incluidos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SOLO_MODES } from '../../shared/constants.js';
import { SOLO_RULES } from '../../server/services/solo/rules.js';
import { createTestContext, correctAnswerFor, startTestServer, wrongAnswerFor } from '../helpers.js';
import { installFakeClock, startGame } from '../solo-kit.js';

const MAX_MS = SOLO_MODES.timeattack.maxSeconds * 1000;

async function setup(t) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const clock = installFakeClock(tc.ctx);
  const user = tc.createUser();
  const { games, inventory } = tc.services;
  const step = games.create(user, { mode: 'timeattack', packIds: ['alfa'], difficulty: 1 });
  const startedAt = clock.now();
  const reply = (question, right = true) => games.answer(user.id, { seq: question.seq, answer: right ? correctAnswerFor(question) : wrongAnswerFor(question) });
  const elapsed = () => clock.now() - startedAt;
  /** Acierta una pregunta cada segundo hasta que el reloj llega al tope. Devuelve la última respuesta. */
  function playToCap(from = step) {
    let last = from;
    while (last.game.clock.roomMs > 0) {
      clock.advance(1000);
      last = reply(last.question);
      assert.equal(last.finished, false);
      assert.ok(elapsed() + last.game.clock.remainingMs <= MAX_MS, 'el reloj nunca enseña más tiempo del que queda hasta el tope');
    }
    return last;
  }
  return { ...tc, clock, user, games, inventory, step, reply, elapsed, playToCap };
}

test('el tope es de 3 minutos y viaja en el reloj de la partida', async (t) => {
  const { step } = await setup(t);
  assert.equal(MAX_MS, 180_000);
  assert.deepEqual([step.game.clock.maxMs, step.game.clock.roomMs], [180_000, 120_000]);
});

test('los aciertos suman 2 s hasta el tope; el que ya no cabe entero suma lo que falta y los demás, nada', async (t) => {
  const { step, reply, clock, elapsed, playToCap } = await setup(t);
  clock.advance(500);
  let last = reply(step.question, false); // deja un hueco impar: 120 + 3 = 123 s
  assert.deepEqual([last.result.clockDeltaMs, last.game.clock.roomMs], [-3000, 123_000]);
  last = playToCap(last);
  assert.equal(last.result.clockDeltaMs, 1000, 'el último acierto solo suma lo que faltaba');
  assert.equal(elapsed() + last.game.clock.remainingMs, MAX_MS);

  clock.advance(1000);
  last = reply(last.question);
  assert.deepEqual([last.result.clockDeltaMs, last.game.clock.roomMs], [0, 0]);
  assert.equal(elapsed() + last.game.clock.remainingMs, MAX_MS);
  // Un fallo en el tope resta como siempre, y lo que resta se puede recuperar.
  last = reply(last.question, false);
  assert.equal(last.result.clockDeltaMs, -3000);
  assert.equal(reply(last.question).result.clockDeltaMs, 2000);
});

test('al llegar a los 3 minutos se acaba y se cobra, sin decir que las ha contestado todas', async (t) => {
  const { reply, clock, playToCap, games, user } = await setup(t);
  const last = playToCap();
  clock.advance(last.game.clock.remainingMs + SOLO_RULES.answerGraceMs - 1); // dentro de la tolerancia de red: cuenta, pero no alarga
  const end = reply(last.question);
  assert.equal(end.finished, true);
  assert.equal(end.result.clockDeltaMs, 0);
  assert.equal(end.summary.maxTime, true);
  assert.equal(end.summary.outOfQuestions, false);
  assert.equal(end.summary.abandoned, false);
  assert.ok(end.summary.earnings.answerCoins > 0);
  assert.equal(games.getCurrent(user.id), null);
});

test('una partida normal no dice que ha llegado al máximo', async (t) => {
  const { step, reply, clock, games, user } = await setup(t);
  reply(step.question);
  clock.advance(62_000);
  assert.equal(games.finish(user.id).summary.maxTime, false);
});

test('Congelar: da lo que quepa y, si ya no cabe nada, ni se gasta', async (t) => {
  const { step, reply, clock, games, inventory, user, elapsed, playToCap } = await setup(t);
  inventory.addPowerup(user.id, 'freeze', 5);
  inventory.addPowerup(user.id, 'shield', 1);
  const left = () => inventory.getPowerups(user.id).freeze;
  let last = step;
  while (last.game.clock.roomMs > 4000) { clock.advance(1000); last = reply(last.question); }
  const before = left();
  const used = games.usePowerup(user.id, { powerup: 'freeze' });
  assert.deepEqual([used.effect, used.game.clock.roomMs, left()], [{ addedMs: 4000 }, 0, before - 1]);
  assert.equal(elapsed() + used.game.clock.remainingMs, MAX_MS);

  playToCap(reply(used.question));
  assert.throws(() => games.usePowerup(user.id, { powerup: 'freeze' }), (err) => {
    assert.deepEqual([err.code, err.details.reason], ['conflict', 'max_time']);
    assert.match(err.message, /tiempo máximo \(3 minutos\)/);
    return true;
  });
  assert.equal(left(), before - 1);
  assert.deepEqual(games.getCurrent(user.id).game.powerups.used, ['freeze']);
  assert.deepEqual(games.usePowerup(user.id, { powerup: 'shield' }).effect, { shield: true }, 'los demás siguen valiendo');
});

test('partida a medias al actualizar: se le pone el tope sin cortarla de golpe', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-tope-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await startTestServer({ config: { DATA_DIR: dataDir } });
  // Partidas guardadas por la versión anterior: segundos jugados, lo que marcaba el reloj y lo que tiene que quedar [reloj, hueco].
  const cases = [
    { played: 20, clock: 50, left: [50, 110] },     // va por el principio: su tope son los 3 minutos de siempre
    { played: 150, clock: 100, left: [60, 0] },     // le quedarían 30 s de tope: se queda con 60
    { played: 400, clock: 40, left: [40, 0] },      // ya se había pasado: lo que marcaba su reloj
    { played: 400, clock: 300, left: [60, 0] },     // …hasta 60 s
    { played: 90, clock: 90, left: [90, 0] },       // justo en el tope
    { hold: true, left: [60, 120] },                // creada pero sin empezar
  ];
  for (const c of cases) {
    c.player = await first.registerUser();
    await startGame(c.player.client, { mode: 'timeattack', packIds: ['alfa'], difficulty: 1, hold: Boolean(c.hold) });
    const state = JSON.parse(first.db.prepare('SELECT state FROM solo_games WHERE user_id = ?').get(c.player.id).state);
    state.clock = { totalMs: 60_000, endsAt: null };
    if (!c.hold) {
      state.clock.endsAt = Date.now() + c.clock * 1000;
      // played + clock = 60 + 2·aciertos − 3·fallos + 10·congelar
      const gained = c.played + c.clock - 60 - 10;
      state.powerupsUsed = ['freeze', 'double'];
      state.wrong = Math.abs(gained) % 2 === 0 ? 2 : 1;
      state.correct = (gained + 3 * state.wrong) / 2;
    }
    first.db.prepare('UPDATE solo_games SET state = ? WHERE user_id = ?').run(JSON.stringify(state), c.player.id);
  }
  await first.close();

  const check = async (srv, label) => {
    for (const c of cases) {
      const res = await srv.client({ headers: { cookie: c.player.client.cookieHeader() } }).get('/api/games/current');
      assert.equal(res.status, 200);
      const { clock } = res.body.game;
      for (const [i, ms] of [clock.remainingMs, clock.roomMs].entries()) {
        assert.ok(Math.abs(ms - c.left[i] * 1000) < 8000, `${label}, ${JSON.stringify({ played: c.played, clock: c.clock })}: ${ms} y se esperaba ${c.left[i]} s`);
      }
    }
  };
  const second = await startTestServer({ config: { DATA_DIR: dataDir } });
  await check(second, 'primer arranque');
  const saved = (srv) => srv.db.prepare('SELECT state FROM solo_games ORDER BY user_id').all().map((row) => JSON.parse(row.state).clock);
  const before = saved(second);
  await second.close();
  const third = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => third.close());
  assert.deepEqual(saved(third), before, 'reiniciar otra vez no da más tiempo');
});
