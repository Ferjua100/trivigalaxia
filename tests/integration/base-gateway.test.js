import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, openWs } from '../helpers.js';
import { errors } from '../../server/lib/errors.js';

const rejects = (promise, status) => assert.rejects(promise, (err) => err.statusCode === status);

test('autenticación por cookie: hello con el perfil público', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client, id, username } = await srv.registerUser();
  const ws = await srv.connectWs({ client });
  const hello = await ws.waitFor('hello');
  assert.deepEqual(hello.user, { id, username, level: 1, equipped: { avatar: 'lumi', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' }, trophies: 0, league: 'bronce' });
  assert.equal(hello.guest, null);
  assert.equal(typeof hello.serverTime, 'number');
  assert.match(hello.connId, /^c\d+_[a-f0-9]{8}$/);
  const { gateway } = srv.ctx;
  assert.equal(gateway.isUserOnline(id), true);
  assert.deepEqual(gateway.onlineUserIds(), [id]);
  const conn = gateway.getConnection(hello.connId);
  assert.deepEqual([conn.userId, conn.isGuest, conn.key, conn.open], [id, false, `u${id}`, true]);
  assert.deepEqual(gateway.stats(), { connections: 1, identities: 1, users: 1 });
  await ws.close();
  await new Promise((r) => { setTimeout(r, 30); });
  assert.equal(gateway.isUserOnline(id), false);
  assert.equal(gateway.getConnection(hello.connId), null);
});

test('sin sesión ni ?guest se rechaza; ruta incorrecta y Origin ajeno también', async (t) => {
  const srv = await startTestServer({ config: { ALLOWED_ORIGINS: 'https://juego.example' } });
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  await rejects(openWs(srv.wsUrl), 401);
  await rejects(openWs(srv.wsUrl, { headers: { cookie: 'tg_session=falsa' } }), 401);
  await rejects(openWs(srv.wsUrl.replace('/ws', '/otra')), 404);
  await rejects(openWs(srv.wsUrl, { client, headers: { origin: 'https://malo.example' } }), 403);
  const same = await srv.connectWs({ client, headers: { origin: srv.url } });
  assert.ok((await same.waitFor('hello')).user);
  const allowed = await srv.connectWs({ client, headers: { origin: 'https://juego.example' } });
  assert.ok((await allowed.waitFor('hello')).user);
  // Una sesión cerrada ya no abre el WebSocket.
  await client.post('/api/auth/logout');
  await rejects(openWs(srv.wsUrl, { headers: { cookie: `tg_session=${'a'.repeat(43)}` } }), 401);
});

test('invitados (modo clase): identidad estable con token y sin acceso a manejadores de usuarios', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { gateway } = srv.ctx;
  gateway.on('solo_usuarios', (conn) => conn.send({ t: 'ok_usuario' }));
  gateway.on('para_todos', (conn) => conn.send({ t: 'ok_todos', key: conn.key, guest: conn.isGuest }), { guests: true });

  const guest = await srv.connectWs({ guest: true });
  const hello = await guest.waitFor('hello');
  assert.equal(hello.user, null);
  assert.match(hello.guest.id, /^g_[a-f0-9]{16}$/);
  assert.match(hello.guest.token, /^[a-f0-9]{32}$/);
  guest.send({ t: 'para_todos' });
  assert.deepEqual(await guest.waitFor('ok_todos'), { t: 'ok_todos', key: hello.guest.id, guest: true });
  guest.send({ t: 'solo_usuarios' });
  assert.equal((await guest.waitFor('error')).code, 'unauthorized');

  // Reconectar con el mismo token conserva la identidad; uno inventado recibe otra nueva.
  const again = await srv.connectWs({ guest: hello.guest.token });
  assert.deepEqual((await again.waitFor('hello')).guest, hello.guest);
  const forged = await srv.connectWs({ guest: 'no-es-un-token' });
  assert.notEqual((await forged.waitFor('hello')).guest.id, hello.guest.id);
  assert.equal(gateway.connectionsOfKey(hello.guest.id).length, 2);
  assert.deepEqual(gateway.onlineUserIds(), []);

  // Con sesión Y ?guest: manda el modo invitado (un alumno en el ordenador de otro).
  const { client } = await srv.registerUser();
  const mixed = await openWs(srv.wsUrl, { headers: { cookie: client.cookieHeader() }, query: { guest: '1' } });
  t.after(() => mixed.close());
  assert.equal((await mixed.waitFor('hello')).user, null);
});

test('manejadores por tipo, errores con código y sincronización de reloj', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { gateway } = srv.ctx;
  const { client, id } = await srv.registerUser();
  gateway.on('eco', (conn, msg) => conn.send({ t: 'eco', texto: msg.texto, de: conn.userId }));
  gateway.on('falla_app', () => { throw errors.conflict('La sala está llena.'); });
  gateway.on('falla_async', async () => { throw errors.notFound('Esa sala no existe.'); });
  gateway.on('falla_bug', () => { throw new Error('detalle interno'); });
  assert.throws(() => gateway.on('eco', () => {}), /ya tiene manejador/);
  assert.throws(() => gateway.on('', () => {}), TypeError);
  assert.equal(gateway.hasHandler('eco'), true);

  const ws = await srv.connectWs({ client });
  await ws.waitFor('hello');
  ws.send({ t: 'eco', texto: 'hola' });
  assert.deepEqual(await ws.waitFor('eco'), { t: 'eco', texto: 'hola', de: id });
  ws.send({ t: 'falla_app', rid: 7 });
  assert.deepEqual(await ws.waitFor('error'), { t: 'error', code: 'conflict', message: 'La sala está llena.', re: 'falla_app', rid: 7 });
  ws.send({ t: 'falla_async' });
  assert.deepEqual(await ws.waitFor('error'), { t: 'error', code: 'not_found', message: 'Esa sala no existe.', re: 'falla_async' });
  ws.send({ t: 'falla_bug' });
  const bug = await ws.waitFor('error');
  assert.equal(bug.code, 'internal');
  assert.doesNotMatch(JSON.stringify(bug), /detalle interno/);
  ws.send({ t: 'no_existe' });
  assert.equal((await ws.waitFor('error')).code, 'unknown_type');
  for (const raw of ['esto no es json', '[1,2]', '"x"', '{"sin":"tipo"}', '{"t":5}', `{"t":"${'x'.repeat(50)}"}`]) {
    ws.send(raw);
    const err = await ws.waitFor('error');
    assert.equal(err.code, 'validation', raw);
  }
  const before = Date.now();
  ws.send({ t: 'ping', c: 12345 });
  const pong = await ws.waitFor('pong');
  assert.equal(pong.c, 12345);
  assert.ok(Math.abs(pong.now - before) < 2000);
  assert.equal(ws.ws.readyState, ws.ws.OPEN, 'la conexión sigue viva tras los errores');
});

test('envío a usuario, difusión y hooks de conexión', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { gateway } = srv.ctx;
  const events = [];
  gateway.onConnect((conn) => { events.push(`+${conn.key}`); conn.data.room = 'sala'; });
  gateway.onDisconnect((conn, info) => { events.push(`-${conn.key}:${info.code}:${conn.data.room}`); });
  gateway.onConnect(() => { throw new Error('un hook roto no rompe nada'); });
  const a = await srv.registerUser();
  const b = await srv.registerUser();
  const a1 = await srv.connectWs({ client: a.client });
  const a2 = await srv.connectWs({ client: a.client });
  const b1 = await srv.connectWs({ client: b.client });
  await Promise.all([a1.waitFor('hello'), a2.waitFor('hello'), b1.waitFor('hello')]);

  assert.equal(gateway.sendToUser(a.id, { t: 'aviso', n: 1 }), 2, 'llega a todas sus pestañas');
  assert.deepEqual(await a1.waitFor('aviso'), { t: 'aviso', n: 1 });
  assert.deepEqual(await a2.waitFor('aviso'), { t: 'aviso', n: 1 });
  assert.equal(gateway.sendToUser(9999, { t: 'aviso' }), 0, 'usuario no conectado');
  assert.equal(gateway.broadcast(gateway.connections(), { t: 'todos' }), 3);
  await Promise.all([a1.waitFor('todos'), a2.waitFor('todos'), b1.waitFor('todos')]);
  assert.equal(b1.messages.filter((m) => m.t === 'aviso').length, 0);
  assert.equal(gateway.connectionsOfUser(a.id).length, 2);
  assert.deepEqual(gateway.onlineUserIds().sort(), [a.id, b.id].sort());

  const conn = gateway.connectionsOfUser(b.id)[0];
  conn.close(gateway.CLOSE_CODES.KICKED, 'kicked');
  assert.deepEqual(await b1.closed, { code: 4002, reason: 'kicked' });
  await new Promise((r) => { setTimeout(r, 30); });
  assert.equal(conn.send({ t: 'tarde' }), false, 'enviar a una conexión cerrada devuelve false');
  assert.deepEqual(events, [`+u${a.id}`, `+u${a.id}`, `+u${b.id}`, `-u${b.id}:4002:sala`]);
});

test('límites: tamaño de mensaje, frecuencia y nº de conexiones por jugador', async (t) => {
  const srv = await startTestServer({ rateLimits: true, config: { WS_MAX_PAYLOAD: 1024 } });
  t.after(() => srv.close());
  const { gateway } = srv.ctx;
  let received = 0;
  gateway.on('tic', () => { received++; });
  const { client, id } = await srv.registerUser();

  const big = await srv.connectWs({ client });
  await big.waitFor('hello');
  big.send({ t: 'tic', relleno: 'x'.repeat(5000) });
  assert.equal((await big.closed).code, 1009, 'mensaje demasiado grande → cierre');
  assert.equal(received, 0);

  const flood = await srv.connectWs({ client });
  await flood.waitFor('hello');
  for (let i = 0; i < 80; i++) flood.send({ t: 'tic' });
  assert.equal((await flood.waitFor('error')).code, 'rate_limited');
  await new Promise((r) => { setTimeout(r, 50); });
  assert.equal(received, 60, 'solo pasan los permitidos en la ventana');
  for (let i = 0; i < 100; i++) flood.send({ t: 'tic' });
  assert.equal((await flood.closed).code, 1008, 'insistir muy por encima del límite desconecta');

  const sockets = [];
  for (let i = 0; i < 7; i++) sockets.push(await srv.connectWs({ client }));
  assert.equal((await sockets[0].closed).code, 4001, 'la séptima conexión cierra la más antigua');
  await new Promise((r) => { setTimeout(r, 50); });
  assert.equal(gateway.connectionsOfUser(id).length, 6);
});

test('latido: las conexiones que no responden se cortan; las vivas siguen', async (t) => {
  const srv = await startTestServer({ config: { WS_HEARTBEAT_MS: 60 } });
  t.after(() => srv.close());
  const { client, id } = await srv.registerUser();
  const alive = await srv.connectWs({ client });
  const dead = await srv.connectWs({ guest: true });
  await Promise.all([alive.waitFor('hello'), dead.waitFor('hello')]);
  // Simula un cliente colgado: deja de contestar a los ping.
  dead.ws.pong = () => {};
  dead.ws._receiver.removeAllListeners('ping');
  const closed = await Promise.race([dead.closed, new Promise((r) => { setTimeout(() => r(null), 1500); })]);
  assert.ok(closed, 'la conexión muerta se cierra');
  assert.equal(srv.ctx.gateway.isUserOnline(id), true);
  assert.equal(alive.ws.readyState, alive.ws.OPEN);
});

test('al cerrar el servidor se cierran los WebSockets con 1001', async () => {
  const srv = await startTestServer();
  const { client } = await srv.registerUser();
  const ws = await openWs(srv.wsUrl, { client });
  await ws.waitFor('hello');
  await srv.close();
  assert.deepEqual(await ws.closed, { code: 1001, reason: 'server_closing' });
});

test('helper de WebSocket: waitFor con filtro, orden y tiempo agotado', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  srv.ctx.gateway.on('rafaga', (conn) => { for (let n = 1; n <= 3; n++) conn.send({ t: 'num', n }); });
  const ws = await srv.connectWs({ client });
  ws.send({ t: 'rafaga' });
  assert.equal((await ws.waitFor('num', { where: (m) => m.n === 2 })).n, 2);
  assert.equal((await ws.waitFor('num')).n, 1, 'los anteriores no se pierden');
  assert.equal((await ws.next()).t, 'hello');
  assert.equal((await ws.next()).n, 3);
  await assert.rejects(ws.waitFor('nunca', { timeout: 50 }), /Tiempo agotado.*Recibidos: hello, num, num, num/);
  assert.equal(ws.messages.length, 4);
});
