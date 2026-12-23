// Preguntas con sonido y actualizaciones del juego (docs/SONIDO.md §3 y AULA.md §4): la clase, la sala o la batalla que se paró
// mientras sonaba vuelve a oírlo entero al seguir, y los sonidos que ha grabado un profe siguen ahí.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { join } from 'node:path';
import { DB_FILENAME } from '../../server/db/index.js';
import { makeQuestions, makeSoundQuestions } from '../fixtures/packs.js';
import { answer, waitPhase, waitRoom } from '../rt-kit.js';
import { openRoom, restartable, sleep } from '../restart-kit.js';
import { SOUND_PACKS, assertNoSound, assertSound, wav } from '../sonidos-kit.js';

const [LOUD, LOUD2] = makeSoundQuestions('alfa', { 1: 2 }).map((q) => ({ ...q, packId: 'alfa' }));
const [PLAIN] = makeQuestions('alfa').filter((q) => q.t === 'multiple').map((q) => ({ ...q, packId: 'alfa' }));

async function playing(t, mode, list, timings = { secondMs: 300 }) {
  const game = await restartable(t, { packs: SOUND_PACKS, timings });
  game.srv.services.questions.pickQuestions = () => list;
  game.srv.online.rng.shuffle = (items) => [...items]; // en este orden
  const leader = await game.player({ teacher: mode === 'class', sounds: 1 });
  const others = mode === 'class' ? [] : [await game.player({ sounds: 1 })];
  const code = await openRoom(game, mode, leader, others, { packIds: ['alfa'] });
  if (mode === 'class') others.push(await game.guest(code, 'Lucía', { sounds: 1 }), await game.guest(code, 'Marcos', { sounds: 1 }));
  else for (const who of others) who.ws.send({ t: 'room_ready', ready: true });
  leader.ws.send({ t: 'room_start', force: true });
  return { game, leader, others, code };
}

for (const mode of ['class', 'private']) {
  test(`${mode}: parada mientras suena, al seguir se oye entero y el tiempo de contestar está completo`, async (t) => {
    const { game, leader, others, code } = await playing(t, mode, [LOUD, LOUD2]);
    const { room: before } = await waitPhase(others[0].ws, 'question', 0);
    const { leadMs } = before.round;
    assert.ok(leadMs > 0);
    await sleep(Math.max(0, before.round.startedAt - Date.now() - 150)); // casi acabado
    await game.restart();
    const everyone = [leader, ...others];
    for (const who of everyone) {
      const { room } = await game.rejoin(who);
      assert.deepEqual([room.code, room.round.leadMs, room.round.question.sound], [code, leadMs, before.round.question.sound]);
      assertSound(game.srv, room.round.question, LOUD);
      assertNoSound(room);
    }
    const { match, players } = game.srv.online.rooms.get(code);
    assert.ok([...players.values()].every((player) => player.sounds && player.knowsSounds), 'cada uno vuelve diciendo que sabe ponerlos');
    if (mode === 'class') leader.ws.send({ t: 'host_resume' });
    const live = others[0].seen.room.paused ? await waitRoom(others[0].ws, (room) => !room.paused) : others[0].seen; // la privada sigue sola con el último
    const { round } = live.room;
    assert.ok(Math.abs(round.startedAt - live.now - leadMs) < 250, `quedan ${round.startedAt - live.now} de ${leadMs}`);
    assert.equal(round.endsAt - round.startedAt, before.round.durationMs);
    assert.equal(live.you.deadline, round.endsAt);
    assert.equal(match.questions.length, 2);
    // Contestar mientras suena es lo más rápido posible, y la siguiente sale con su sonido.
    for (const who of mode === 'class' ? others : everyone) answer(who.ws, live, true);
    const next = await waitPhase(others[0].ws, 'question', 1);
    assertSound(game.srv, next.room.round.question, LOUD2);
  });
}

test('parada cuando ya había sonado: no se regala tiempo de escucha', async (t) => {
  const { game, leader, others } = await playing(t, 'class', [LOUD], { secondMs: 300 });
  const { room: before } = await waitPhase(others[0].ws, 'question', 0);
  await sleep(Math.max(0, before.round.startedAt - Date.now()) + 100);
  await game.restart();
  for (const who of [leader, ...others]) await game.rejoin(who);
  leader.ws.send({ t: 'host_resume' });
  const { room, now } = await waitRoom(others[0].ws, (r) => !r.paused);
  assert.ok(room.round.startedAt <= now, 'el reloj ya corría');
});

test('entre pregunta y pregunta: el sonido de la siguiente se sigue descargando por adelantado', async (t) => {
  const { game, leader, others } = await playing(t, 'class', [PLAIN, LOUD], { secondMs: 300, revealMs: 5000 });
  for (const who of others) answer(who.ws, await waitPhase(who.ws, 'question', 0), true);
  const { room } = await waitPhase(leader.ws, 'reveal', 0);
  assert.equal(room.preloadSounds.length, 1);
  await game.restart();
  assert.deepEqual((await game.rejoin(leader)).room.preloadSounds, room.preloadSounds);
});

test('el sonido de un profe que está en una clase guardada no se borra en la limpieza del arranque', async (t) => {
  const { game, leader, code } = await playing(t, 'class', [PLAIN, LOUD]);
  await waitPhase(leader.ws, 'question', 0);
  const [used, unused] = ['a'.repeat(32), 'b'.repeat(32)];
  for (const id of [used, unused]) game.srv.db.prepare('INSERT INTO custom_sounds (id, user_id, ms, bytes, created_at, data) VALUES (?, ?, 1000, 4, 0, ?)').run(id, leader.id, wav());
  // La pregunta que viene lleva su grabación, y mientras tanto la ha quitado del paquete.
  const { questions } = game.srv.online.rooms.get(code).match;
  questions[1] = { ...questions[1], snd: `audio:${used}`, say: 'Mi voz' };
  await game.restart();
  assert.deepEqual(game.srv.db.prepare('SELECT id FROM custom_sounds').pluck().all(), [used]);
  await game.rejoin(leader);
  leader.ws.send({ t: 'host_resume' });
  assert.deepEqual((await waitPhase(leader.ws, 'question', 1)).room.round.question.sound, { src: `/snd/audio/${used}`, ms: 1000 });
});

test('una sala guardada por la versión anterior a los sonidos sigue donde estaba', async (t) => {
  const { game, leader, others, code } = await playing(t, 'class', [PLAIN, PLAIN]);
  await waitPhase(leader.ws, 'question', 0);
  await game.stop();
  const strip = (key, value) => (['leadMs', 'sounds', 'knowsSounds', 'preloadSounds'].includes(key) ? undefined : value);
  // Se le quita lo que aquella versión no guardaba.
  const db = new Database(join(game.dataDir, DB_FILENAME));
  const row = db.prepare("SELECT id, state FROM saved_rooms WHERE kind = 'room'").get();
  db.prepare('UPDATE saved_rooms SET state = ? WHERE id = ?').run(JSON.stringify(JSON.parse(row.state), strip), row.id);
  db.close();
  await game.boot();
  for (const who of [leader, ...others]) {
    const { room } = await game.rejoin(who);
    assert.deepEqual([room.code, room.round.leadMs, room.round.question.sound], [code, 0, null]);
  }
  leader.ws.send({ t: 'host_resume' });
  const { room } = await waitRoom(others[0].ws, (r) => !r.paused);
  assert.ok(Number.isFinite(room.round.endsAt) && Number.isFinite(room.phaseEndsAt));
});
