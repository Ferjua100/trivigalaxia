// Panel del profe (docs/CONTROL.md §1.2) en el juego online: cola, salas privadas, modo clase y GET /api/online.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fails, ok } from '../solo-kit.js';
import { playMatch, privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';

async function setup(t, opts) {
  const srv = await startOnlineServer(opts);
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const set = (patch) => ok(teacher.client.patch('/api/teacher/control', patch));
  return { srv, online: srv.online, player: srv.player, teacher, set };
}
const left = (who) => who.ws.waitFor('queue', { where: (msg) => msg.status === 'left' });
const lockedWs = async (who, reason) => {
  const error = await waitError(who.ws, 'locked');
  assert.equal(error.details?.reason, reason);
  return error;
};

test('GET /api/online: solo lo usable, y cada modo dice si está encendido', async (t) => {
  const { player, teacher, set } = await setup(t);
  const pupil = await player();
  const info = (who) => ok(who.client.get('/api/online'));
  const before = await info(pupil);
  assert.deepEqual(Object.values(before.options.modes).map((mode) => [mode.id, mode.on]), [['quick', true], ['private', true], ['class', true]]);
  assert.deepEqual(before.packs.map((p) => p.id), ['alfa', 'beta']);
  await set({ packs: { beta: false, gamma: false }, modes: { quick: false } });
  const after = await info(pupil);
  assert.deepEqual(after.packs.map((p) => p.id), ['alfa']);
  assert.deepEqual([after.options.modes.quick.on, after.options.modes.private.on, after.options.modes.class.on], [false, true, true]);
  assert.equal(after.canQuick, true, 'canQuick sigue siendo el permiso de la cuenta');
  const { classPacks } = await info(teacher);
  assert.equal(classPacks.length, 6);
  assert.ok(!classPacks.some((p) => ['beta', 'gamma'].includes(p.id)));
});

test('batalla rápida apagada: quien esperaba sale con aviso y no se puede volver a entrar', async (t) => {
  const { online, player, set } = await setup(t);
  const pupil = await player();
  pupil.ws.send({ t: 'queue_join' });
  await pupil.ws.waitFor('queue', { where: (msg) => msg.status === 'waiting' });
  await set({ packs: { gamma: false } });
  assert.equal(online.stats().queue, 1, 'otro cambio no le afecta');
  await set({ modes: { quick: false } });
  assert.equal((await left(pupil)).reason, 'mode_off');
  assert.equal((await pupil.ws.waitFor('control_changed', { where: (msg) => msg.control.modesOff.length === 1 })).control.modesOff[0], 'quick');
  assert.equal(online.stats().queue, 0);
  pupil.ws.send({ t: 'queue_join' });
  assert.equal((await lockedWs(pupil, 'mode_off')).message, 'Tu profe ha apagado este modo por ahora.');
  assert.equal(online.stats().queue, 0);
  await set({ modes: { quick: true } });
  pupil.ws.send({ t: 'queue_join' });
  await pupil.ws.waitFor('queue', { where: (msg) => msg.status === 'waiting' });
});

test('batalla rápida: solo planetas y dificultades encendidos; la que ya se juega termina', async (t) => {
  const { player, set } = await setup(t);
  await set({ packs: { beta: false }, difficulties: { 2: false } });
  const players = [await player({ grade: 3 }), await player({ grade: 4 })]; // les tocaría Media
  for (const p of players) p.ws.send({ t: 'queue_join' });
  const { room } = await waitPhase(players[0].ws, 'countdown');
  assert.deepEqual(room.config.packIds, ['alfa']);
  assert.equal(room.config.difficulty, 1);
  await set({ modes: { quick: false }, packs: { beta: true, alfa: false } });
  const [final] = await playMatch(players);
  assert.equal(final.room.phase, 'finished');
  assert.equal(final.room.results?.ended ?? 'completed', 'completed');
});

test('salas privadas apagadas: la que espera se cierra con aviso, la que juega termina sin revancha y no se crean más', async (t) => {
  const { online, player, set } = await setup(t);
  const [ana, leo, eva, luz] = [await player(), await player(), await player(), await player()];
  await privateRoom(ana, [leo], { questionCount: 5, seconds: 10 });
  const waiting = await privateRoom(eva, [luz]);
  await readyAndStart(ana, [leo]);
  await waitPhase(ana.ws, 'countdown');
  await set({ modes: { private: false } });
  for (const who of [eva, luz]) assert.deepEqual([(await who.ws.waitFor('room_closed')).reason], ['mode_off']);
  assert.equal(online.rooms.has(waiting), false);
  eva.ws.send({ t: 'room_create', mode: 'private' });
  await lockedWs(eva, 'mode_off');
  const [final] = await playMatch([ana, leo]);
  assert.equal(final.room.phase, 'finished');
  ana.ws.send({ t: 'room_again' });
  await lockedWs(ana, 'mode_off');
  await set({ modes: { private: true } });
  ana.ws.send({ t: 'room_again' });
  await waitPhase(ana.ws, 'lobby');
});

test('sala en espera: se le quitan los planetas y la dificultad que se apagan; si se queda sin ninguno, los gratuitos', async (t) => {
  const { srv, player, set } = await setup(t);
  const [ana, leo] = [await player(), await player()];
  srv.services.packs.addOwned(ana.id, 'gamma', 'test');
  await privateRoom(ana, [leo], { packIds: ['beta', 'gamma'], difficulty: 3, questionCount: 5, seconds: 10 });
  await set({ packs: { gamma: false }, difficulties: { 3: false } });
  const changed = await waitRoom(leo.ws, (room) => room.config.packIds.length === 1);
  assert.deepEqual([changed.room.config.packIds, changed.room.config.difficulty, changed.room.config.packs.map((p) => p.id)], [['beta'], 2, ['beta']]);
  await set({ packs: { beta: false } });
  assert.deepEqual((await waitRoom(leo.ws, (room) => room.config.packIds[0] === 'alfa')).room.config.packIds, ['alfa']);

  ana.ws.send({ t: 'room_config', config: { packIds: ['alfa', 'gamma'] } });
  await lockedWs(ana, 'pack_off');
  ana.ws.send({ t: 'room_config', config: { difficulty: 3 } });
  assert.equal((await lockedWs(ana, 'difficulty_off')).message, 'Tu profe ha apagado esta dificultad por ahora.');

  // Lo que se apaga mientras juegan se nota en la revancha.
  await set({ packs: { beta: true } });
  ana.ws.send({ t: 'room_config', config: { packIds: ['alfa', 'beta'], difficulty: 2 } });
  await readyAndStart(ana, [leo]);
  await waitPhase(ana.ws, 'countdown');
  await set({ packs: { alfa: false }, difficulties: { 2: false } });
  const [final] = await playMatch([ana, leo]);
  assert.deepEqual(final.room.config.packIds, ['alfa', 'beta'], 'la que se jugaba no cambia');
  leo.ws.drain();
  ana.ws.send({ t: 'room_again' });
  const again = await waitRoom(leo.ws, (room) => room.phase === 'lobby' && room.config.packIds.length === 1 && room.config.packIds[0] === 'beta');
  assert.equal(again.room.config.difficulty, 1);
});

test('modo clase: no se apaga nunca, pero sin planetas ni dificultades apagados', async (t) => {
  const { srv, player, teacher, set } = await setup(t);
  await set({ packs: { alfa: false, gamma: false }, difficulties: { 2: false }, modes: { quick: false, private: false } });
  await fails(teacher.client.patch('/api/teacher/control', { modes: { class: false } }), 400, 'validation');
  teacher.ws.send({ t: 'room_create', mode: 'class' });
  const { room } = await waitRoom(teacher.ws, (r) => r.phase === 'lobby');
  assert.deepEqual([room.mode, room.config.packIds, room.config.difficulty], ['class', ['beta'], 1]);
  teacher.ws.send({ t: 'room_config', config: { packIds: ['gamma'] } });
  assert.equal((await lockedWs(teacher, 'pack_off')).message, 'Ese planeta está apagado. Enciéndelo en el Panel del profe.');
  teacher.ws.send({ t: 'room_config', config: { difficulty: 2 } });
  await lockedWs(teacher, 'difficulty_off');
  teacher.ws.send({ t: 'room_config', config: { difficulty: 'auto', questionCount: 5, seconds: 10 } });
  const pupil = await player({ grade: 4 }); // en Automática le tocaría Media
  pupil.ws.send({ t: 'room_join', code: room.code });
  await waitRoom(pupil.ws, (r) => r.code === room.code);
  teacher.ws.send({ t: 'room_start' });
  await waitPhase(pupil.ws, 'countdown');
  const { match } = srv.services.online.rooms.get(room.code);
  assert.equal(match.difficulty, 1);
  assert.ok(match.questions.every((q) => q.packId === 'beta' && q.d === 1));
  const [final] = await playMatch([pupil]);
  assert.equal(final.room.phase, 'finished');
});
