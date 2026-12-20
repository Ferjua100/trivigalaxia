// Auditoría (economía, metajuego y social), hallazgo SOC-1: las solicitudes de amistad no se podían
// cortar. Tras un rechazo se podían reenviar al instante, sin fin, y cada una (y cada cancelación)
// le llegaba a la víctima por WebSocket con el apodo del que la enviaba: un mensaje dirigido y
// repetible. Tampoco había bloqueo ni lo frenaba el control parental «off».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';

async function start(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  return srv;
}

const errorOf = (res) => [res.status, res.body?.error?.code];
const ask = (from, to) => from.client.post('/api/friends/requests', { username: to.username });
const DAY_MS = 86_400_000;
/** Envejece los rechazos y bloqueos (adelantar el reloj 30 días caducaría también las sesiones). */
const ageMutes = (srv, days) => srv.db.prepare('UPDATE friend_blocks SET created_at = created_at - ?').run(days * DAY_MS);
const incomingOf = async (user) => (await user.client.get('/api/friends')).body.incoming.map((u) => u.id);

/** Avisos friends_update recibidos hasta ahora (espera a un pong para que no quede nada en camino). */
let pingCounter = 0;
async function updatesOf(ws) {
  const c = ++pingCounter;
  ws.send({ t: 'ping', c });
  await ws.waitFor('pong', { where: (msg) => msg.c === c, timeout: 10_000 });
  return ws.messages.filter((msg) => msg.t === 'friends_update').map((msg) => `${msg.reason}:${msg.user.id}`);
}

test('SOC-1: tras un rechazo, las nuevas solicitudes del mismo jugador no llegan durante 30 días (sin que él lo note)', async (t) => {
  const srv = await start(t);
  const victim = await srv.registerUser();
  const bully = await srv.registerUser();
  const ws = await srv.connectWs({ client: victim.client });

  assert.equal((await ask(bully, victim)).status, 200);
  assert.deepEqual(await incomingOf(victim), [bully.id]);
  assert.equal((await victim.client.post(`/api/friends/requests/${bully.id}/reject`)).status, 200);

  // Cinco reenvíos seguidos: respuesta normal para él, nada para la víctima.
  for (let i = 0; i < 5; i++) {
    const again = await ask(bully, victim);
    assert.equal(again.status, 200);
    assert.equal(again.body.status, 'pending');
    assert.equal(again.body.user.id, victim.id);
    assert.deepEqual((await bully.client.get('/api/friends')).body.outgoing.map((u) => u.id), [victim.id], 'él la ve como pendiente');
    assert.equal((await bully.client.delete(`/api/friends/requests/${victim.id}`)).status, 200, 'y puede cancelarla');
  }
  assert.equal((await ask(bully, victim)).status, 200);
  assert.deepEqual(await incomingOf(victim), []);
  assert.equal((await victim.client.get('/api/me')).body.notices.friendRequests, 0);
  assert.deepEqual(errorOf(await victim.client.post(`/api/friends/requests/${bully.id}/accept`)), [404, 'not_found']);
  assert.equal((await victim.client.get(`/api/friends/search?q=${bully.username}`)).body.results[0].relation, 'none');
  assert.deepEqual(await updatesOf(ws), [`request:${bully.id}`], 'solo el aviso de la primera solicitud');

  // Si la víctima cambia de idea y se la pide ella, se hacen amigos.
  const mutual = await ask(victim, bully);
  assert.equal(mutual.body.status, 'accepted');
  assert.equal(srv.services.friends.areFriends(victim.id, bully.id), true);
});

test('SOC-1: el silencio de un rechazo caduca a los 30 días', async (t) => {
  const srv = await start(t);
  const victim = await srv.registerUser();
  const other = await srv.registerUser();
  await ask(other, victim);
  await victim.client.post(`/api/friends/requests/${other.id}/reject`);
  ageMutes(srv, 29);
  await ask(other, victim);
  assert.deepEqual(await incomingOf(victim), [], 'a los 29 días sigue silenciado');
  await other.client.delete(`/api/friends/requests/${victim.id}`);
  ageMutes(srv, 2);
  assert.equal((await ask(other, victim)).status, 200);
  assert.deepEqual(await incomingOf(victim), [other.id]);
});

test('SOC-1: solicitar y cancelar en bucle no inunda a nadie de avisos', async (t) => {
  const srv = await start(t);
  const victim = await srv.registerUser();
  const bully = await srv.registerUser();
  const ws = await srv.connectWs({ client: victim.client });

  for (let i = 0; i < 6; i++) {
    assert.equal((await ask(bully, victim)).status, 200);
    assert.equal((await bully.client.delete(`/api/friends/requests/${victim.id}`)).status, 200);
  }
  assert.deepEqual(await updatesOf(ws), [`request:${bully.id}`, `cancelled:${bully.id}`], 'un aviso de solicitud (y su cancelación) al día');

  // La solicitud sigue llegando a la lista, aunque sin aviso.
  await ask(bully, victim);
  assert.deepEqual(await incomingOf(victim), [bully.id]);

  // Al día siguiente vuelve a avisar.
  await bully.client.delete(`/api/friends/requests/${victim.id}`);
  srv.advanceDays(1);
  await ask(bully, victim);
  assert.deepEqual((await updatesOf(ws)).slice(2), [`request:${bully.id}`]);
});

test('SOC-1: bloquear corta la amistad, silencia sus solicitudes y le oculta en la búsqueda', async (t) => {
  const srv = await start(t);
  const victim = await srv.registerUser({ username: 'LunaBloquea' });
  const bully = await srv.registerUser();
  const ws = await srv.connectWs({ client: victim.client });

  await ask(bully, victim);
  await victim.client.post(`/api/friends/requests/${bully.id}/accept`);
  assert.equal(srv.services.friends.areFriends(victim.id, bully.id), true);

  const blocked = await victim.client.post(`/api/friends/${bully.id}/block`);
  assert.deepEqual([blocked.status, blocked.body], [200, { status: 'blocked' }]);
  assert.equal((await victim.client.post(`/api/friends/${bully.id}/block`)).status, 200, 'repetir no falla');
  assert.equal(srv.services.friends.areFriends(victim.id, bully.id), false);
  assert.deepEqual((await bully.client.get('/api/friends')).body.friends, []);

  const list = (await victim.client.get('/api/friends/blocked')).body.blocked;
  assert.deepEqual(list.map((u) => [u.id, u.username]), [[bully.id, bully.username]]);
  assert.ok(list[0].blockedAt);

  // El bloqueado no la encuentra; sus solicitudes no llegan (y no lo nota), tampoco pasados 30 días.
  assert.deepEqual((await bully.client.get('/api/friends/search?q=lunablo')).body.results, []);
  const before = (await updatesOf(ws)).length;
  ageMutes(srv, 400);
  assert.equal((await ask(bully, victim)).body.status, 'pending');
  assert.deepEqual(await incomingOf(victim), []);
  assert.equal((await updatesOf(ws)).length, before);

  // Ella no puede pedírsela sin desbloquear antes.
  assert.deepEqual(errorOf(await ask(victim, bully)), [409, 'conflict']);
  assert.deepEqual(errorOf(await victim.client.post(`/api/friends/${victim.id}/block`)), [400, 'validation']);
  assert.deepEqual(errorOf(await victim.client.post('/api/friends/999999/block')), [404, 'not_found']);

  const unblocked = await victim.client.delete(`/api/friends/${bully.id}/block`);
  assert.deepEqual([unblocked.status, unblocked.body], [200, { status: 'unblocked' }]);
  assert.deepEqual(errorOf(await victim.client.delete(`/api/friends/${bully.id}/block`)), [404, 'not_found']);
  assert.deepEqual((await victim.client.get('/api/friends/blocked')).body.blocked, []);
  assert.equal((await bully.client.get('/api/friends/search?q=lunablo')).body.results.length, 1);
});

test('SOC-1: con el online desactivado por sus padres no se le pueden enviar solicitudes', async (t) => {
  const srv = await start(t);
  const child = await srv.registerUser();
  const stranger = await srv.registerUser();
  const ws = await srv.connectWs({ client: child.client });
  srv.services.users.setOnlinePermission(child.id, 'off');

  assert.deepEqual(errorOf(await ask(stranger, child)), [409, 'conflict']);
  assert.deepEqual(await incomingOf(child), []);
  assert.deepEqual(await updatesOf(ws), []);
  // Él sí puede pedirla (y aceptarla quien quiera).
  assert.equal((await ask(child, stranger)).body.status, 'pending');
});

test('SOC-1: la exportación de datos no revela quién te ha bloqueado', async (t) => {
  const srv = await start(t);
  const victim = await srv.registerUser();
  const bully = await srv.registerUser();
  await victim.client.post(`/api/friends/${bully.id}/block`);
  const own = srv.services.accountData.exportUser(victim.id).tables.friend_blocks;
  assert.deepEqual(own.map((row) => [row.user_id, row.other_id, row.kind]), [[victim.id, bully.id, 'blocked']]);
  assert.equal(srv.services.accountData.exportUser(bully.id).tables.friend_blocks, undefined);
});
