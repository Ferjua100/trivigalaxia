// Paquetes de los profes (docs/CONTROL.md §1.3) en salas privadas y modo clase: quién los puede poner, apagarlos o borrarlos
// en la sala de espera o a mitad de la partida, y lo que cuentan las respuestas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ok } from '../solo-kit.js';
import { assertNoLeaks, playMatch, privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';
import { buyPack, customQuestions, newPack, packOnSale, setStore, withCoins } from '../paquetes-kit.js';

async function setup(t) {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const [ana, leo] = [withCoins(srv, await srv.player()), await srv.player()];
  const rows = (table, who, pack) => srv.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ? AND pack_id = ?`).get(who.id, pack.packId).n;
  return { srv, teacher, ana, leo, rows };
}
const FAST = { questionCount: 5, seconds: 10 };

test('sala privada con un paquete comprado: la dirige quien lo tiene, los demás lo juegan, y sus respuestas cuentan', async (t) => {
  const { teacher, ana, leo, rows } = await setup(t);
  const pack = await packOnSale(teacher);
  await ok(buyPack(ana, pack));
  leo.ws.send({ t: 'room_create', mode: 'private', config: { packIds: [pack.packId] } });
  assert.match((await waitError(leo.ws, 'locked')).message, /todavía no es tuyo/);
  assert.deepEqual((await ok(ana.client.get('/api/online'))).customPacks.map((p) => [p.id, p.mine]), [[pack.packId, false]]);

  await privateRoom(ana, [leo], { packIds: [pack.packId], ...FAST });
  const lobby = leo.ws.messages.findLast((m) => m.t === 'room');
  assert.deepEqual(lobby.room.config.packs.map((p) => [p.name, p.custom]), [['Nuestro pueblo', true]]);
  await readyAndStart(ana, [leo]);
  const [final] = await playMatch([ana, leo], (index, player) => player === 0);
  assert.equal(final.room.results.questionsPlayed, 5);
  assertNoLeaks(leo.ws.messages);
  assert.deepEqual([rows('answer_stats', ana, pack), rows('answer_stats', leo, pack), rows('wrong_answers', leo, pack)], [1, 1, 5]);
  assert.equal((await ok(leo.client.get('/api/review'))).pending, 5, 'puede repasarlo aunque no lo haya comprado');
});

test('sala en espera: al apagarlo o borrarlo se quita; si quien la dirige se va, un paquete encendido se queda', async (t) => {
  const { srv, teacher, ana, leo } = await setup(t);
  const [first, second] = [await packOnSale(teacher), await packOnSale(teacher, { name: 'El castillo', questions: customQuestions(10, { label: 'castillo' }) })];
  await ok(buyPack(ana, first));
  await ok(buyPack(ana, second));
  await privateRoom(ana, [leo], { packIds: ['beta', first.packId, second.packId], ...FAST });
  await setStore(teacher, first, { on: false });
  await waitRoom(leo.ws, (room) => room.config.packIds.length === 2);
  ana.ws.send({ t: 'room_config', config: { packIds: [first.packId] } });
  assert.equal((await waitError(ana.ws, 'locked')).details.reason, 'pack_off');
  // Leo no lo ha comprado, pero hereda la sala como está.
  ana.ws.send({ t: 'room_leave' });
  const mine = await waitRoom(leo.ws, (room, you) => you.isHost);
  assert.deepEqual(mine.room.config.packIds, ['beta', second.packId]);
  await ok(teacher.client.delete(`/api/custom-packs/${second.id}`));
  await waitRoom(leo.ws, (room) => room.config.packIds.length === 1 && room.config.packIds[0] === 'beta');
  assert.equal(srv.services.users.getWallet(ana.id).coins >= 1000, true);
});

test('sala de clase en espera: al borrar un paquete que nunca se ha publicado también se quita, sin avisar a todo el mundo', async (t) => {
  const { teacher, ana } = await setup(t);
  const draft = await newPack(teacher, { name: 'Borrador' });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { packIds: [draft.packId], ...FAST } });
  await waitRoom(teacher.ws, (room) => room.config.packIds[0] === draft.packId);
  await ok(teacher.client.delete(`/api/custom-packs/${draft.id}`));
  const { room } = await waitRoom(teacher.ws);
  assert.deepEqual(room.config.packIds, ['alfa', 'beta']);
  assert.equal(ana.ws.messages.some((m) => m.t === 'control_changed'), false);
});

test('borrarlo a mitad de la partida: termina con sus preguntas y no deja restos; la revancha sale con planetas', async (t) => {
  const { teacher, ana, leo, rows } = await setup(t);
  const pack = await packOnSale(teacher);
  await ok(buyPack(ana, pack));
  await privateRoom(ana, [leo], { packIds: [pack.packId], ...FAST });
  await readyAndStart(ana, [leo]);
  await waitPhase(ana.ws, 'countdown');
  await ok(teacher.client.delete(`/api/custom-packs/${pack.id}`));
  const [final] = await playMatch([ana, leo], () => false);
  assert.deepEqual([final.room.phase, final.room.results.questionsPlayed], ['finished', 5]);
  for (const who of [ana, leo]) assert.deepEqual([rows('answer_stats', who, pack), rows('wrong_answers', who, pack)], [0, 0]);
  leo.ws.drain();
  ana.ws.send({ t: 'room_again' });
  const again = await waitRoom(leo.ws, (room) => room.phase === 'lobby');
  assert.deepEqual(again.room.config.packIds, ['alfa', 'beta']);
});

test('modo clase: el autor usa los suyos aunque estén apagados; otro profe, solo los encendidos; nunca salen en batalla rápida', async (t) => {
  const { srv, teacher, ana, leo, rows } = await setup(t);
  const other = await srv.player({ teacher: true });
  const draft = await newPack(teacher, { name: 'Borrador' });
  const sold = await packOnSale(teacher, { name: 'El castillo', questions: customQuestions(10, { label: 'castillo' }) });
  assert.deepEqual((await ok(other.client.get('/api/online'))).customPacks.map((p) => p.name), ['El castillo']);
  assert.deepEqual((await ok(teacher.client.get('/api/online'))).customPacks.map((p) => p.name), ['Borrador', 'El castillo']);
  other.ws.send({ t: 'room_create', mode: 'class', config: { packIds: [draft.packId] } });
  await waitError(other.ws, 'validation'); // para él, uno sin publicar no existe

  teacher.ws.send({ t: 'room_create', mode: 'class', config: { packIds: [draft.packId], ...FAST } });
  const { room } = await waitRoom(teacher.ws, (r) => r.phase === 'lobby');
  ana.ws.send({ t: 'room_join', code: room.code });
  await waitRoom(ana.ws, (r) => r.code === room.code);
  teacher.ws.send({ t: 'room_start' });
  const [final] = await playMatch([ana], () => false);
  assert.equal(final.room.phase, 'finished');
  assertNoLeaks(ana.ws.messages);
  assert.deepEqual([rows('answer_stats', ana, draft), rows('wrong_answers', ana, draft)], [1, 5]);

  ana.ws.send({ t: 'room_leave' });
  await ok(buyPack(ana, sold));
  const quick = [ana, leo];
  for (const who of quick) who.ws.send({ t: 'queue_join', packIds: [sold.packId], config: { packIds: [sold.packId] } });
  const [battle] = await Promise.all(quick.map((who) => waitRoom(who.ws, (r) => r.mode === 'quick')));
  assert.ok(battle.room.config.packIds.every((id) => !id.startsWith('custom:')));
});
