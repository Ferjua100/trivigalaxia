// Costuras entre áreas: casos en los que lo que hace un módulo tiene que notarse en otro.
//   - cerrar una sesión (salir, cambiar la contraseña) corta sus WebSockets
//   - el control parental se aplica también a la cola y a la sala que ya estaban abiertas
//   - borrar una cuenta en mitad de una partida online no deja colgados a los demás
//   - borrar una cuenta limpia amigos, clasificaciones, perfil y partida individual en curso
//   - los fallos con un paquete de profe se pueden repasar, pero el paquete no cuenta como planeta
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctAnswerFor, TEST_ADULT_PASSWORD } from '../helpers.js';
import { startOnlineServer, waitRoom } from '../rt-kit.js';
import { createJourney, expectError, expectOk, JOURNEY_TIMINGS } from '../journey-kit.js';

async function setup(t) {
  const srv = await startOnlineServer({ timings: JOURNEY_TIMINGS });
  t.after(() => srv.close());
  const journey = createJourney({
    newClient: () => srv.client(),
    openWs: (opts) => srv.connectWs(opts),
    oracle: (question) => (question.packId?.startsWith('custom:') ? journey.customOracle(question) : correctAnswerFor(question)),
  });
  return { srv, journey };
}

/** Abre la zona de adultos de un jugador (con la contraseña de adultos) y devuelve las cabeceras con su token. */
async function adultHeaders(player) {
  const opened = expectOk(await player.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }));
  return { 'x-adult-token': opened.adultToken };
}

/** Sala privada en espera con el anfitrión y los invitados dentro y listos. */
async function openPrivateRoom(host, guests, config = { questionCount: 5, seconds: 10, difficulty: 1 }) {
  host.ws.send({ t: 'room_create', mode: 'private', config });
  const lobby = await waitRoom(host.ws, (room) => room.phase === 'lobby');
  const { code } = lobby.room;
  for (const guest of guests) {
    guest.ws.send({ t: 'room_join', code });
    await waitRoom(guest.ws, (room) => room.code === code);
    guest.ws.send({ t: 'room_ready', ready: true });
  }
  await waitRoom(host.ws, (room) => room.players.filter((player) => player.ready).length === guests.length);
  return code;
}

test('costuras: salir o cambiar la contraseña corta los WebSockets de las sesiones cerradas', async (t) => {
  const { srv, journey } = await setup(t);
  const ana = await journey.register('Ana');
  const tablet = srv.client();
  expectOk(await tablet.post('/api/auth/login', { username: ana.username, password: ana.password }));
  const laptop = srv.client();
  expectOk(await laptop.post('/api/auth/login', { username: ana.username, password: ana.password }));
  const [wsMain, wsTablet, wsLaptop] = await Promise.all([ana.client, tablet, laptop].map((client) => srv.connectWs({ client })));
  for (const ws of [wsMain, wsTablet, wsLaptop]) await ws.waitFor('hello');

  // salir en la tableta: solo se corta lo de la tableta
  expectOk(await tablet.post('/api/auth/logout'));
  assert.deepEqual(await wsTablet.closed, { code: 4002, reason: 'session_closed' });
  wsMain.send({ t: 'ping', c: 1 });
  wsLaptop.send({ t: 'ping', c: 2 });
  assert.equal((await wsMain.waitFor('pong')).c, 1);
  assert.equal((await wsLaptop.waitFor('pong')).c, 2);
  await assert.rejects(srv.connectWs({ client: tablet }), /401/, 'con la sesión cerrada ya no se puede abrir otro WebSocket');

  // cambiar la contraseña desde el principal: se corta el portátil, el principal sigue
  expectOk(await ana.client.post('/api/me/password', { currentPassword: ana.password, newPassword: 'otra-clave-456' }));
  assert.deepEqual(await wsLaptop.closed, { code: 4002, reason: 'session_closed' });
  expectError(await laptop.get('/api/me'), 401, 'unauthorized');
  wsMain.send({ t: 'ping', c: 3 });
  assert.equal((await wsMain.waitFor('pong')).c, 3);
  // un invitado del modo clase no depende de ninguna sesión
  const guest = await srv.connectWs({ guest: true });
  await guest.waitFor('hello');
  expectOk(await ana.client.post('/api/auth/logout'));
  assert.deepEqual(await wsMain.closed, { code: 4002, reason: 'session_closed' });
  guest.send({ t: 'ping', c: 4 });
  assert.equal((await guest.waitFor('pong')).c, 4);
});

test('costuras: el control parental saca al jugador de la cola y de la sala en el momento', async (t) => {
  const { srv, journey } = await setup(t);
  srv.online.setTimings({ matchmakingWaitMs: 60_000 }); // la cola no empareja a nadie mientras tanto
  const ana = await journey.register('Ana');
  const beto = await journey.register('Beto');
  await journey.connect(ana);
  await journey.connect(beto);
  const headers = await adultHeaders(beto);

  // en la cola de Batalla rápida → «solo salas privadas»
  beto.ws.send({ t: 'queue_join' });
  await beto.ws.waitFor('queue', { where: (msg) => msg.status === 'waiting' });
  expectOk(await beto.client.patch('/api/adults/settings', { onlinePermission: 'private-only' }, { headers }));
  const out = await beto.ws.waitFor('queue', { where: (msg) => msg.status === 'left' });
  assert.equal(out.reason, 'not_allowed');
  const session = await beto.ws.waitFor('session');
  assert.deepEqual([session.onlinePermission, session.canQuick, session.canRooms, session.queue], ['private-only', false, true, null]);
  assert.equal(srv.online.stats().queue, 0);

  // en una sala privada jugando → «online apagado»
  const code = await openPrivateRoom(ana, [beto]);
  ana.ws.send({ t: 'room_start' });
  await waitRoom(beto.ws, (room) => room.phase === 'question');
  expectOk(await beto.client.patch('/api/adults/settings', { onlinePermission: 'off' }, { headers }));
  const left = await beto.ws.waitFor('room_left');
  assert.deepEqual([left.code, left.reason], [code, 'not_allowed']);
  const off = await beto.ws.waitFor('session', { where: (msg) => msg.onlinePermission === 'off' });
  assert.deepEqual([off.canQuick, off.canRooms, off.room], [false, false, null]);
  // la rival se queda sin contrincantes: la partida termina para ella con sus premios
  const final = await waitRoom(ana.ws, (room) => room.phase === 'finished');
  assert.equal(final.room.results.ended, 'opponents_left');
  assert.equal(final.room.results.ranking.find((line) => line.userId === beto.id).left, true);
  assert.equal(expectOk(await beto.client.get('/api/online')).room, null);
  beto.ws.send({ t: 'room_join', code });
  await beto.ws.waitFor('error', { where: (msg) => msg.code === 'online_off' });
});

test('costuras: borrar la cuenta en plena partida online no deja la sala colgada', async (t) => {
  const { srv, journey } = await setup(t);
  const ana = await journey.register('Ana');
  const beto = await journey.register('Beto');
  const caro = await journey.register('Caro');
  for (const player of [ana, beto, caro]) await journey.connect(player);
  const headers = await adultHeaders(caro);
  const code = await openPrivateRoom(ana, [beto, caro]);
  ana.ws.send({ t: 'room_start' });

  let deleted = false;
  const finals = await journey.playOnline(code, [{ ws: ana.ws, plan: () => true }, { ws: beto.ws, plan: (i) => i < 2 }], {
    async onQuestion(index, snapshots) {
      // Caro también contesta la primera (para no esperar a que se agote el tiempo) y luego borra su cuenta.
      if (index === 0) caro.ws.send({ t: 'answer', index, answer: correctAnswerFor(snapshots[0].room.round.question) });
      if (index !== 1 || deleted) return;
      deleted = true;
      expectOk(await caro.client.post('/api/adults/delete-account', { password: caro.password }, { headers }));
      assert.equal((await caro.ws.closed).code, 4002);
    },
  });
  const [forAna, forBeto] = finals;
  const { results } = forAna.room;
  assert.deepEqual([results.ended, results.questionsPlayed], ['completed', 5]);
  assert.deepEqual(results.ranking.map((line) => [line.name, line.userId, line.left]), [[ana.username, ana.id, false], [beto.username, beto.id, false], ['Jugador eliminado', null, true]]);
  assert.ok(forAna.you.outcome.rewards.coins > 0 && forBeto.you.outcome.rewards.xp > 0, 'los que siguen cobran su partida');
  const history = expectOk(await ana.client.get('/api/online/history'));
  assert.deepEqual([history.matches[0].roomCode, history.matches[0].playerCount, history.matches[0].won], [code, 3, true]);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE id = ?').get(caro.id).n, 0);
});

test('costuras: borrar una cuenta limpia amigos, clasificaciones, perfil, cola y partida en curso', async (t) => {
  const { srv, journey } = await setup(t);
  srv.online.setTimings({ matchmakingWaitMs: 60_000 });
  const ana = await journey.register('Ana');
  const beto = await journey.register('Beto');
  await journey.connect(ana);
  await journey.connect(beto);
  await journey.friends(ana, beto);
  await journey.playSolo(beto, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  expectOk(await beto.client.post('/api/games', { mode: 'survival', packIds: ['alfa'], difficulty: 1 })); // partida a medias
  beto.ws.send({ t: 'queue_join' });
  await beto.ws.waitFor('queue', { where: (msg) => msg.status === 'waiting' });
  const headers = await adultHeaders(beto);
  await journey.deleteAccount(beto, headers['x-adult-token']);

  assert.deepEqual(srv.online.stats().queue, 0, 'ya no espera en la cola');
  assert.equal(srv.services.games.sweep(), 0, 'no queda ninguna partida individual suya por cerrar');
  const friends = expectOk(await ana.client.get('/api/friends'));
  assert.deepEqual([friends.friends, friends.counts.friends], [[], 0]);
  expectError(await ana.client.get(`/api/profile/${beto.username}`), 404, 'not_found');
  for (const type of ['xp', 'weekly', 'trophies', 'daily']) {
    const board = expectOk(await ana.client.get(`/api/leaderboards/${type}`));
    assert.ok(board.entries.every((entry) => entry.id !== beto.id), `ya no sale en la clasificación ${type}`);
  }
  ana.ws.send({ t: 'presence_get' });
  assert.deepEqual((await ana.ws.waitFor('presence_list')).friends, []);
  // el apodo queda libre y la cuenta nueva empieza de cero
  const again = srv.client();
  const fresh = expectOk(await again.post('/api/auth/register', { username: beto.username, password: 'secreto-123', grade: 3, avatar: 'michi' }));
  assert.notEqual(fresh.user.id, beto.id);
  assert.deepEqual([fresh.user.coins, fresh.user.xp], [150, 0]);
});

test('costuras: los paquetes de profe cuentan en el repaso de quien los juega, pero no son planetas, y al borrarlos no queda rastro', async (t) => {
  const { srv, journey } = await setup(t);
  const ana = await journey.register('Ana');
  const beto = await journey.register('Beto');
  await journey.connect(ana);
  await journey.connect(beto);
  await journey.friends(ana, beto);
  srv.services.users.setTeacher(ana.id, true); // los paquetes son cosa de profes
  const custom = await journey.customPack(ana);
  await journey.privateRoom(ana, beto, null, { packIds: [custom.packId], name: 'custom' }); // Beto falla cuatro de cinco

  const review = expectOk(await beto.client.get('/api/review'));
  assert.deepEqual([review.pending, review.canPlay], [4, true], 'los fallos con el paquete de su profe se pueden repasar');
  assert.equal((await journey.me(beto)).notices.review, 4);
  const stats = expectOk(await beto.client.get('/api/stats'));
  assert.deepEqual(stats.byPack, [], 'no salen como planeta en las estadísticas');
  assert.deepEqual([stats.totals.games, stats.totals.onlineGames, stats.totals.answers], [1, 1, 5], 'la partida y las respuestas sí cuentan');
  // un paquete ajeno no se puede usar ni ver
  expectError(await beto.client.get(`/api/custom-packs/${custom.id}`), 404, 'not_found');
  beto.ws.drain();
  beto.ws.send({ t: 'room_create', mode: 'private', config: { packIds: [custom.packId] } });
  const refused = await beto.ws.waitFor('error');
  assert.equal(refused.re, 'room_create');

  // borrar el paquete no rompe el historial de las partidas que lo usaron, y sus fallos dejan de estar por repasar
  expectOk(await ana.client.delete(`/api/custom-packs/${custom.id}`));
  assert.equal(expectOk(await beto.client.get('/api/review')).pending, 0);
  const history = expectOk(await beto.client.get('/api/online/history'));
  assert.deepEqual(history.matches[0].packIds, [custom.packId]);
  assert.equal(expectOk(await ana.client.get('/api/online')).customPacks.length, 0);
  assert.equal(expectOk(await ana.client.get('/api/stats')).totals.onlineGames, 1);
  assert.deepEqual(srv.ctx.loader.errors, []);
});
