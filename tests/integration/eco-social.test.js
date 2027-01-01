// Amigos, clasificaciones, perfil público y estadísticas, por HTTP (y el aviso por WebSocket).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameDay, isoWeek } from '../../server/lib/dates.js';
import { startTestServer } from '../helpers.js';

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  return srv;
}

const errorOf = (res) => [res.status, res.body?.error?.code];
const noticesOf = async (client) => (await client.get('/api/me')).body.notices;
const PUBLIC_KEYS = ['equipped', 'id', 'league', 'level', 'trophies', 'username'];

async function makeFriends(a, b) {
  assert.equal((await a.client.post('/api/friends/requests', { username: b.username })).status, 200);
  assert.equal((await b.client.post(`/api/friends/requests/${a.id}/accept`)).status, 200);
}

function setDailyScore(srv, userId, day, score, { correct = 8, total = 10, durationMs = 60_000 } = {}) {
  srv.db.prepare('INSERT INTO daily_challenge_scores (day, user_id, score, correct, total, duration_ms, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(day, userId, score, correct, total, durationMs, srv.ctx.now());
}

// ───────────────────────── amigos ─────────────────────────

test('amigos: solicitar, ver la solicitud, aceptar y aparecer en las dos listas', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser({ username: 'AnaGalaxia' });
  const luis = await srv.registerUser({ username: 'LuisCometa' });

  const sent = await ana.client.post('/api/friends/requests', { username: 'luiscometa' }); // sin distinguir mayúsculas
  assert.equal(sent.status, 200);
  assert.equal(sent.body.status, 'pending');
  assert.deepEqual([sent.body.user.id, sent.body.user.username], [luis.id, 'LuisCometa']);
  assert.ok(sent.body.user.requestedAt);

  const anaList = (await ana.client.get('/api/friends')).body;
  assert.deepEqual(anaList.counts, { friends: 0, incoming: 0, outgoing: 1 });
  assert.equal(anaList.outgoing[0].username, 'LuisCometa');
  const luisList = (await luis.client.get('/api/friends')).body;
  assert.deepEqual(luisList.counts, { friends: 0, incoming: 1, outgoing: 0 });
  assert.deepEqual(Object.keys(luisList.incoming[0]).sort(), [...PUBLIC_KEYS, 'requestedAt'].sort());
  assert.equal(luisList.max, 100);
  assert.equal((await noticesOf(luis.client)).friendRequests, 1);
  assert.equal((await noticesOf(ana.client)).friendRequests, 0);

  const accepted = await luis.client.post(`/api/friends/requests/${ana.id}/accept`);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.status, 'accepted');
  assert.deepEqual([accepted.body.user.username, accepted.body.user.online], ['AnaGalaxia', false]);
  assert.deepEqual(accepted.body.rewards.achievements.map((a) => a.id), ['primer-amigo']);
  assert.equal(accepted.body.wallet.coins, 150 + accepted.body.rewards.coins);
  assert.equal((await noticesOf(luis.client)).friendRequests, 0);

  for (const [me, other] of [[ana, luis], [luis, ana]]) {
    const list = (await me.client.get('/api/friends')).body;
    assert.deepEqual(list.counts, { friends: 1, incoming: 0, outgoing: 0 });
    const friend = list.friends[0];
    assert.deepEqual(Object.keys(friend).sort(), [...PUBLIC_KEYS, 'online', 'since'].sort());
    assert.deepEqual([friend.id, friend.username, friend.level, friend.league, friend.online], [other.id, other.username, 1, 'bronce', false]);
    assert.deepEqual(friend.equipped, { avatar: 'lumi', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' });
  }
  // La otra parte también recibe su logro (lo verá como novedad).
  assert.equal(srv.services.progression.hasAchievement(ana.id, 'primer-amigo'), true);
  assert.equal((await noticesOf(ana.client)).achievements, 1);
  // Nada sensible en el perfil de un amigo.
  const raw = JSON.stringify((await ana.client.get('/api/friends')).body);
  for (const secret of ['password', 'recovery', 'coins', 'gems', 'session']) assert.equal(raw.toLowerCase().includes(secret), false, secret);
});

test('amigos: trampas y casos raros al solicitar', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const luis = await srv.registerUser();
  const post = (who, body) => who.client.post('/api/friends/requests', body);

  assert.deepEqual(errorOf(await post(ana, { username: ana.username })), [400, 'validation'], 'a uno mismo');
  assert.deepEqual(errorOf(await post(ana, { username: 'NoExisteNadie' })), [404, 'not_found']);
  for (const body of [{}, { username: '' }, { username: 123 }, { username: ['x'] }, { username: 'x'.repeat(60) }, { userId: luis.id }]) {
    assert.deepEqual(errorOf(await post(ana, body)), [400, 'validation'], JSON.stringify(body));
  }
  assert.equal((await post(ana, { username: luis.username })).status, 200);
  assert.deepEqual(errorOf(await post(ana, { username: luis.username })), [409, 'conflict'], 'solicitud repetida');
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM friends').get().n, 1);

  // Nadie puede aceptar su propia solicitud ni la de otros.
  assert.deepEqual(errorOf(await ana.client.post(`/api/friends/requests/${luis.id}/accept`)), [404, 'not_found']);
  const eve = await srv.registerUser();
  assert.deepEqual(errorOf(await eve.client.post(`/api/friends/requests/${ana.id}/accept`)), [404, 'not_found']);
  assert.deepEqual(errorOf(await eve.client.post(`/api/friends/requests/${luis.id}/accept`)), [404, 'not_found']);
  assert.deepEqual(errorOf(await eve.client.delete(`/api/friends/requests/${luis.id}`)), [404, 'not_found']);
  assert.deepEqual(errorOf(await eve.client.delete(`/api/friends/${ana.id}`)), [404, 'not_found']);
  assert.equal(srv.services.friends.relation(ana.id, luis.id), 'outgoing');
  for (const bad of ['abc', '0', '-3', '1.5', '99999999999999999999']) {
    assert.deepEqual(errorOf(await luis.client.post(`/api/friends/requests/${bad}/accept`)), [400, 'validation'], bad);
    assert.deepEqual(errorOf(await luis.client.delete(`/api/friends/${bad}`)), [400, 'validation'], bad);
  }
  assert.deepEqual(errorOf(await luis.client.post('/api/friends/requests/424242/accept')), [404, 'not_found']);

  // Aceptar dos veces (también en ráfaga): una sola amistad y un solo premio.
  const burst = await Promise.all(Array.from({ length: 4 }, () => luis.client.post(`/api/friends/requests/${ana.id}/accept`)));
  assert.equal(burst.filter((r) => r.status === 200).length, 1);
  assert.equal(burst.filter((r) => r.status === 404).length, 3);
  assert.deepEqual(errorOf(await post(ana, { username: luis.username })), [409, 'conflict'], 'ya sois amigos');
  assert.deepEqual(errorOf(await post(luis, { username: ana.username })), [409, 'conflict']);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM friends').get().n, 1);
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM wallet_log WHERE user_id = ? AND reason = 'achievement'").get(luis.id).n, 1);
});

test('amigos: si los dos se lo piden, la segunda solicitud acepta la primera', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const luis = await srv.registerUser();
  assert.equal((await ana.client.post('/api/friends/requests', { username: luis.username })).body.status, 'pending');
  const cross = await luis.client.post('/api/friends/requests', { username: ana.username });
  assert.equal(cross.status, 200);
  assert.equal(cross.body.status, 'accepted');
  assert.deepEqual(cross.body.rewards.achievements.map((a) => a.id), ['primer-amigo']);
  assert.equal(srv.services.friends.areFriends(ana.id, luis.id), true);
});

test('amigos: rechazar, cancelar y eliminar', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const luis = await srv.registerUser();

  await ana.client.post('/api/friends/requests', { username: luis.username });
  const rejected = await luis.client.post(`/api/friends/requests/${ana.id}/reject`);
  assert.deepEqual([rejected.status, rejected.body], [200, { status: 'rejected' }]);
  assert.deepEqual(errorOf(await luis.client.post(`/api/friends/requests/${ana.id}/reject`)), [404, 'not_found']);
  assert.deepEqual(errorOf(await luis.client.post(`/api/friends/requests/${ana.id}/accept`)), [404, 'not_found']);
  assert.deepEqual((await ana.client.get('/api/friends')).body.counts, { friends: 0, incoming: 0, outgoing: 0 });

  // Tras un rechazo se puede volver a pedir (la respuesta es la normal, aunque a Luis no le llegue durante
  // 30 días: ver audit-economia-amigos); y quien la envió puede cancelarla (el otro no).
  assert.equal((await ana.client.post('/api/friends/requests', { username: luis.username })).status, 200);
  assert.deepEqual(errorOf(await luis.client.delete(`/api/friends/requests/${ana.id}`)), [404, 'not_found']);
  assert.deepEqual(errorOf(await ana.client.post(`/api/friends/requests/${luis.id}/reject`)), [404, 'not_found']);
  const cancelled = await ana.client.delete(`/api/friends/requests/${luis.id}`);
  assert.deepEqual([cancelled.status, cancelled.body], [200, { status: 'cancelled' }]);
  assert.equal((await noticesOf(luis.client)).friendRequests, 0);
  assert.deepEqual(errorOf(await luis.client.post(`/api/friends/requests/${ana.id}/accept`)), [404, 'not_found']);

  // Eliminar un amigo: cualquiera de los dos, una sola vez; una solicitud pendiente no se «elimina».
  // (La pide Luis: él fue quien rechazó, así que una nueva de Ana le llegaría silenciada.)
  await luis.client.post('/api/friends/requests', { username: ana.username });
  assert.deepEqual(errorOf(await ana.client.delete(`/api/friends/${luis.id}`)), [404, 'not_found']);
  assert.equal((await ana.client.post(`/api/friends/requests/${luis.id}/accept`)).status, 200);
  const removed = await luis.client.delete(`/api/friends/${ana.id}`);
  assert.deepEqual([removed.status, removed.body], [200, { status: 'removed' }]);
  assert.deepEqual(errorOf(await ana.client.delete(`/api/friends/${luis.id}`)), [404, 'not_found']);
  assert.deepEqual((await ana.client.get('/api/friends')).body.friends, []);
  assert.deepEqual((await luis.client.get('/api/friends')).body.friends, []);
  assert.deepEqual(errorOf(await ana.client.delete(`/api/friends/${ana.id}`)), [404, 'not_found']);
});

test('amigos: máximo de 100 amigos y de solicitudes sin contestar', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const luis = await srv.registerUser();
  const { users } = srv.services;
  const insert = srv.db.prepare('INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, ?, ?, ?)');
  const now = srv.ctx.now();
  const crowd = [];
  srv.ctx.tx(() => {
    for (let i = 0; i < 100; i++) {
      crowd.push(users.create({ username: `Relleno${i}`, passwordHash: 'x', recoveryHash: 'x', grade: 3, avatar: 'lumi' }).id);
    }
    for (const id of crowd) insert.run(Math.min(ana.id, id), Math.max(ana.id, id), id, 'accepted', now, now);
  });
  assert.equal(srv.services.friends.countFriends(ana.id), 100);
  assert.equal((await ana.client.get('/api/friends')).body.counts.friends, 100);

  // Con la lista llena ni se envía ni se acepta.
  const full = await ana.client.post('/api/friends/requests', { username: luis.username });
  assert.deepEqual(errorOf(full), [409, 'conflict']);
  assert.match(full.body.error.message, /100/);
  assert.equal((await luis.client.post('/api/friends/requests', { username: ana.username })).status, 200, 'pedírselo sí se puede');
  assert.deepEqual(errorOf(await ana.client.post(`/api/friends/requests/${luis.id}/accept`)), [409, 'conflict']);
  assert.equal(srv.services.friends.areFriends(ana.id, luis.id), false);
  // Al quitar a uno ya cabe.
  assert.equal((await ana.client.delete(`/api/friends/${crowd[0]}`)).status, 200);
  assert.equal((await ana.client.post(`/api/friends/requests/${luis.id}/accept`)).status, 200);
  assert.equal(srv.services.friends.countFriends(ana.id), 100);

  // Tope de solicitudes pendientes enviadas.
  const eve = await srv.registerUser();
  for (let i = 1; i <= 30; i++) assert.equal((await eve.client.post('/api/friends/requests', { username: `Relleno${i}` })).status, 200, `solicitud ${i}`);
  assert.deepEqual(errorOf(await eve.client.post('/api/friends/requests', { username: 'Relleno31' })), [409, 'conflict']);
  assert.ok(users.getByUsername('Relleno31'));
});

test('amigos: buscar por apodo', async (t) => {
  const srv = await start(t);
  const me = await srv.registerUser({ username: 'Buscadora' });
  const exact = await srv.registerUser({ username: 'Marta' });
  const longer = await srv.registerUser({ username: 'Martina22' });
  await srv.registerUser({ username: 'Mario' });
  await srv.registerUser({ username: 'Tamara' });

  const res = await me.client.get('/api/friends/search?q=mart');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.results.map((u) => u.username), ['Marta', 'Martina22'], 'por prefijo, el más corto primero');
  assert.deepEqual(Object.keys(res.body.results[0]).sort(), [...PUBLIC_KEYS, 'relation'].sort());
  assert.deepEqual(res.body.results.map((u) => u.relation), ['none', 'none']);
  assert.deepEqual((await me.client.get('/api/friends/search?q=MA')).body.results.map((u) => u.username).sort(), ['Mario', 'Marta', 'Martina22']);
  assert.deepEqual((await me.client.get('/api/friends/search?q=busca')).body.results, [], 'nunca salgo yo');
  assert.deepEqual((await me.client.get('/api/friends/search?q=zzzz')).body.results, []);

  await me.client.post('/api/friends/requests', { username: 'Marta' });
  await longer.client.post('/api/friends/requests', { username: 'Buscadora' });
  assert.deepEqual((await me.client.get('/api/friends/search?q=mart')).body.results.map((u) => u.relation), ['outgoing', 'incoming']);
  await exact.client.post(`/api/friends/requests/${me.id}/accept`);
  assert.equal((await me.client.get('/api/friends/search?q=marta')).body.results[0].relation, 'friend');

  // Con el online apagado por sus padres no sale en la búsqueda de desconocidos; sus amigos sí lo siguen viendo.
  srv.services.users.setOnlinePermission(exact.id, 'off');
  assert.equal((await me.client.get('/api/friends/search?q=marta')).body.results[0]?.username, 'Marta', 'su amiga la sigue encontrando');
  const stranger = await srv.registerUser({ username: 'Curiosa' });
  assert.deepEqual((await stranger.client.get('/api/friends/search?q=mart')).body.results.map((u) => u.username), ['Martina22']);

  // Entradas raras: demasiado corto, vacío, comodines de LIKE, repetido.
  assert.deepEqual(errorOf(await me.client.get('/api/friends/search?q=m')), [400, 'validation']);
  assert.deepEqual(errorOf(await me.client.get('/api/friends/search')), [400, 'validation']);
  assert.deepEqual(errorOf(await me.client.get('/api/friends/search?q=')), [400, 'validation']);
  assert.deepEqual(errorOf(await me.client.get(`/api/friends/search?q=${'a'.repeat(60)}`)), [400, 'validation']);
  assert.deepEqual(errorOf(await me.client.get('/api/friends/search?q=ma&q=ta')), [400, 'validation']);
  for (const q of ['%25%25', '__', "ma'--", 'ma%25']) {
    const odd = await me.client.get(`/api/friends/search?q=${q}`);
    assert.ok(odd.status === 200 ? odd.body.results.length === 0 : odd.status === 400, `${q} → ${odd.status}`);
  }
  // Como mucho 10 resultados.
  for (let i = 0; i < 12; i++) await srv.registerUser({ username: `Pepito${String.fromCharCode(97 + i)}` });
  assert.equal((await me.client.get('/api/friends/search?q=pepito')).body.results.length, 10);
});

test('amigos: la búsqueda y las solicitudes tienen límite de frecuencia', async (t) => {
  const srv = await start(t, { rateLimits: true });
  const me = await srv.registerUser();
  let limited = null;
  for (let i = 0; i < 45 && !limited; i++) {
    const res = await me.client.get('/api/friends/search?q=zz');
    if (res.status === 429) limited = res;
  }
  assert.ok(limited, 'tras 40 búsquedas en un minuto debe frenar');
  assert.equal(limited.body.error.code, 'rate_limited');
});

test('amigos: «conectado» sale del WebSocket y el otro recibe el aviso friends_update', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const luis = await srv.registerUser();
  const luisWs = await srv.connectWs({ client: luis.client });

  await ana.client.post('/api/friends/requests', { username: luis.username });
  const request = await luisWs.waitFor('friends_update');
  assert.deepEqual([request.reason, request.user.id, request.user.username], ['request', ana.id, ana.username]);

  // Antes de ser amigos no se enseña si está conectado.
  assert.equal((await ana.client.get(`/api/profile/${luis.username}`)).body.profile.online, null);
  const anaWs = await srv.connectWs({ client: ana.client });
  await luis.client.post(`/api/friends/requests/${ana.id}/accept`);
  const accepted = await anaWs.waitFor('friends_update');
  assert.deepEqual([accepted.reason, accepted.user.id], ['accepted', luis.id]);

  assert.equal((await ana.client.get('/api/friends')).body.friends[0].online, true);
  assert.equal((await ana.client.get(`/api/profile/${luis.username}`)).body.profile.online, true);
  await luisWs.close();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal((await ana.client.get('/api/friends')).body.friends[0].online, false);

  // El módulo de tiempo real puede registrar su propia fuente de presencia.
  srv.services.friends.setPresenceProvider((userId) => userId === luis.id);
  assert.equal((await ana.client.get('/api/friends')).body.friends[0].online, true);
  srv.services.friends.setPresenceProvider(() => { throw new Error('roto'); });
  assert.equal((await ana.client.get('/api/friends')).body.friends[0].online, false, 'un proveedor roto no rompe la lista');
  srv.services.friends.setPresenceProvider(null);

  const changes = [];
  const off = srv.services.friends.onChange((change) => changes.push(change));
  await ana.client.delete(`/api/friends/${luis.id}`);
  assert.deepEqual(changes, [{ type: 'removed', fromUserId: ana.id, toUserId: luis.id }]);
  off();
});

// ───────────────────────── clasificaciones ─────────────────────────

test('clasificaciones: XP, trofeos, semana y reto diario con top y mi posición', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-07T10:00:00Z');
  const players = [];
  for (let i = 0; i < 4; i++) players.push(await srv.registerUser());
  const [a, b, c, d] = players;
  const { rewards, progression, activity } = srv.services;
  rewards.grant(a.id, { xp: 50 });
  rewards.grant(b.id, { xp: 400 });
  rewards.grant(c.id, { xp: 120 });
  progression.addTrophies(a.id, 30);
  progression.addTrophies(c.id, 250);
  const game = (userId, score) => activity.recordGame({ userId, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 5, total: 10, score });
  game(a.id, 700); game(a.id, 500); game(b.id, 900); game(d.id, 1200);
  const today = gameDay(srv.ctx.now());
  setDailyScore(srv, a.id, today, 800, { durationMs: 50_000 });
  setDailyScore(srv, b.id, today, 800, { durationMs: 40_000 }); // empate a puntos: gana el más rápido
  setDailyScore(srv, c.id, '2031-05-06', 999);

  const xp = (await a.client.get('/api/leaderboards/xp')).body;
  assert.deepEqual([xp.type, xp.scope, xp.period, xp.resetsInMs, xp.total, xp.unit], ['xp', 'global', null, null, 4, 'XP']);
  assert.deepEqual(xp.entries.map((e) => [e.rank, e.id, e.value, e.isMe]), [[1, b.id, 400, false], [2, c.id, 120, false], [3, a.id, 50, true], [4, d.id, 0, false]]);
  assert.deepEqual(Object.keys(xp.entries[0]).sort(), [...PUBLIC_KEYS, 'isMe', 'rank', 'value'].sort());
  assert.deepEqual(xp.entries[0].equipped, { avatar: 'lumi', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' });
  assert.ok(xp.entries[0].level >= 2, 'el nivel sale de la XP');
  assert.deepEqual([xp.me.rank, xp.me.id, xp.me.value, xp.me.isMe], [3, a.id, 50, true]);

  const trophies = (await d.client.get('/api/leaderboards/trophies')).body;
  assert.deepEqual(trophies.entries.map((e) => [e.id, e.value]), [[c.id, 250], [a.id, 30], [b.id, 0], [d.id, 0]]);
  assert.equal(trophies.entries[0].league, 'plata');
  assert.deepEqual([trophies.me.rank, trophies.me.value], [4, 0]);

  const weekly = (await a.client.get('/api/leaderboards/weekly')).body;
  assert.equal(weekly.period, isoWeek(today));
  assert.ok(weekly.resetsInMs > 0 && weekly.resetsInMs <= 7 * 86_400_000);
  assert.deepEqual(weekly.entries.map((e) => [e.rank, e.id, e.value]), [[1, a.id, 1200], [2, d.id, 1200], [3, b.id, 900]], 'a igualdad, quien llegó antes');
  assert.equal(weekly.total, 3);
  const cWeekly = (await c.client.get('/api/leaderboards/weekly')).body.me;
  assert.deepEqual([cWeekly.rank, cWeekly.value, cWeekly.id, cWeekly.isMe], [null, 0, c.id, true], 'sin puntos esta semana: sin puesto');

  const daily = (await a.client.get('/api/leaderboards/daily')).body;
  assert.equal(daily.period, today);
  assert.deepEqual(daily.entries.map((e) => [e.rank, e.id, e.value, e.correct, e.total, e.durationMs]), [[1, b.id, 800, 8, 10, 40_000], [2, a.id, 800, 8, 10, 50_000]]);
  assert.equal(daily.me.rank, 2);
  const yesterday = (await a.client.get('/api/leaderboards/daily?day=2031-05-06')).body;
  assert.deepEqual([yesterday.period, yesterday.resetsInMs, yesterday.entries.length, yesterday.entries[0].id, yesterday.me.rank], ['2031-05-06', 0, 1, c.id, null]);

  // La semana siguiente la clasificación semanal empieza de cero.
  srv.advanceDays(7);
  const nextWeek = (await a.client.get('/api/leaderboards/weekly')).body;
  assert.deepEqual([nextWeek.entries.length, nextWeek.me.rank, nextWeek.total], [0, null, 0]);
  assert.notEqual(nextWeek.period, weekly.period);

  const overview = (await a.client.get('/api/leaderboards')).body;
  assert.deepEqual(overview.boards.map((board) => [board.type, board.rank, board.value]), [['xp', 3, 50], ['weekly', null, 0], ['trophies', 2, 30], ['daily', null, 0]]);
});

test('clasificaciones: el ámbito «amigos» solo me incluye a mí y a mis amigos', async (t) => {
  const srv = await start(t);
  const me = await srv.registerUser();
  const friend = await srv.registerUser();
  const stranger = await srv.registerUser();
  const pending = await srv.registerUser();
  srv.services.rewards.grant(me.id, { xp: 10 });
  srv.services.rewards.grant(friend.id, { xp: 90 });
  srv.services.rewards.grant(stranger.id, { xp: 500 });
  srv.services.rewards.grant(pending.id, { xp: 300 });
  await makeFriends(me, friend);
  await pending.client.post('/api/friends/requests', { username: me.username });

  const global = (await me.client.get('/api/leaderboards/xp?scope=global')).body;
  assert.deepEqual([global.total, global.me.rank], [4, 4]);
  const friends = (await me.client.get('/api/leaderboards/xp?scope=friends')).body;
  assert.equal(friends.scope, 'friends');
  assert.equal(friends.total, 2);
  assert.deepEqual(friends.entries.map((e) => e.id), [friend.id, me.id], 'una solicitud pendiente no cuenta como amigo');
  assert.equal(friends.me.rank, 2);
  const alone = (await stranger.client.get('/api/leaderboards/xp?scope=friends')).body;
  assert.deepEqual([alone.entries.map((e) => e.id), alone.me.rank], [[stranger.id], 1]);
  const overview = (await me.client.get('/api/leaderboards?scope=friends')).body;
  assert.deepEqual([overview.scope, overview.boards[0].rank, overview.boards[0].total], ['friends', 2, 2]);
});

test('clasificaciones: top 50 y mi puesto real aunque quede fuera', async (t) => {
  const srv = await start(t);
  const me = await srv.registerUser();
  const setXp = srv.db.prepare('UPDATE users SET xp = ? WHERE id = ?');
  srv.ctx.tx(() => {
    for (let i = 0; i < 60; i++) setXp.run(1000 + i, srv.services.users.create({ username: `Rival${i}`, passwordHash: 'x', recoveryHash: 'x', grade: 3, avatar: 'lumi' }).id);
  });
  srv.services.rewards.grant(me.id, { xp: 20 });
  const board = (await me.client.get('/api/leaderboards/xp')).body;
  assert.equal(board.entries.length, 50);
  assert.equal(board.total, 61);
  assert.deepEqual(board.entries.map((e) => e.rank), Array.from({ length: 50 }, (_, i) => i + 1));
  assert.deepEqual([board.entries[0].username, board.entries[0].value], ['Rival59', 1059]);
  assert.equal(board.entries.some((e) => e.isMe), false);
  assert.deepEqual([board.me.rank, board.me.value, board.me.isMe], [61, 20, true]);
});

test('clasificaciones: parámetros no válidos', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const cases = ['/api/leaderboards/monedas', '/api/leaderboards/xp?scope=mundo', '/api/leaderboards?scope=todos', '/api/leaderboards/daily?day=ayer',
    '/api/leaderboards/daily?day=2031-13-45', '/api/leaderboards/xp?day=2031-05-05', '/api/leaderboards/daily?day=2031-05-05&day=2031-05-06',
    "/api/leaderboards/daily?day=2031-05-05'%20OR%201=1", '/api/leaderboards/xp?scope[]=friends'];
  for (const path of cases) assert.deepEqual(errorOf(await client.get(path)), [400, 'validation'], path);
});

// ───────────────────────── perfil público ─────────────────────────

test('perfil público: datos visibles, relación conmigo y nada sensible', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-07T10:00:00Z');
  const ana = await srv.registerUser({ username: 'AnaGalaxia' });
  const luis = await srv.registerUser({ username: 'LuisCometa' });
  srv.services.progression.addTrophies(luis.id, 260);
  srv.services.progression.addTrophies(luis.id, -100);
  for (let i = 0; i < 10; i++) srv.services.activity.recordAnswer({ userId: luis.id, questionId: `alfa-${i}`, packId: 'alfa', difficulty: 1, correct: i < 8, ms: 4000, streak: i < 8 ? i + 1 : 0, mode: 'classic' });
  srv.services.activity.recordGame({ userId: luis.id, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 8, total: 10, score: 900, maxStreak: 8 });

  const res = await ana.client.get('/api/profile/luiscometa');
  assert.equal(res.status, 200);
  const { profile } = res.body;
  assert.deepEqual(Object.keys(profile).sort(), ['achievements', 'bestLeague', 'bestTrophies', 'birds', 'classics', 'crosswords', 'equipped', 'friends', 'id', 'league', 'level', 'memberSince', 'online',
    'packsOwned', 'packsTotal', 'relation', 'stars', 'stats', 'streak', 'tournamentCups', 'trophies', 'username']);
  assert.deepEqual([profile.id, profile.username, profile.relation, profile.online, profile.friends], [luis.id, 'LuisCometa', 'none', null, null]);
  assert.deepEqual([profile.trophies, profile.league, profile.bestTrophies, profile.bestLeague], [160, 'bronce', 260, 'plata']);
  assert.deepEqual([profile.stars, profile.packsOwned, profile.packsTotal], [0, 2, 8]);
  // Quien no es amigo no ve lo más personal: racha, estadísticas, número de amigos ni mes de alta.
  assert.deepEqual([profile.memberSince, profile.streak, profile.stats, profile.crosswords, profile.birds], [null, null, null, null, null]);
  assert.ok(profile.achievements.unlocked >= 1 && profile.achievements.total >= 45);
  assert.ok(profile.achievements.featured.length >= 1 && profile.achievements.featured.length <= 6);
  assert.deepEqual(Object.keys(profile.achievements.featured[0]).sort(), ['icon', 'id', 'maxTier', 'name', 'tier', 'tierName']);
  const raw = JSON.stringify(res.body).toLowerCase();
  for (const secret of ['password', 'recovery', 'coins', 'gems', 'grade', 'settings', 'session', 'powerups']) assert.equal(raw.includes(secret), false, secret);

  // La relación cambia según el punto de vista.
  await ana.client.post('/api/friends/requests', { username: 'LuisCometa' });
  const pending = (await ana.client.get('/api/profile/LuisCometa')).body.profile;
  assert.deepEqual([pending.relation, pending.stats, pending.streak, pending.friends], ['outgoing', null, null, null], 'una solicitud pendiente todavía no es amistad');
  assert.equal((await luis.client.get('/api/profile/AnaGalaxia')).body.profile.relation, 'incoming');
  await luis.client.post(`/api/friends/requests/${ana.id}/accept`);
  const asFriend = (await ana.client.get('/api/profile/LuisCometa')).body.profile;
  assert.deepEqual([asFriend.relation, asFriend.online, asFriend.friends], ['friend', false, 1]);
  assert.deepEqual([asFriend.memberSince, asFriend.streak], ['2031-05', { current: 1, best: 1 }]);
  assert.deepEqual(asFriend.stats, { games: 1, answers: 10, correct: 8, accuracy: 80, bestStreak: 8, perfectGames: 0, onlineGames: 0, onlineWins: 0 });
  const mine = (await luis.client.get('/api/profile/LuisCometa')).body.profile;
  assert.deepEqual([mine.relation, mine.online, mine.friends, mine.memberSince], ['self', false, 1, '2031-05']);
  assert.equal(mine.stats.games, 1);

  assert.deepEqual(errorOf(await ana.client.get('/api/profile/NadieAsi')), [404, 'not_found']);
  assert.deepEqual(errorOf(await ana.client.get(`/api/profile/${'x'.repeat(60)}`)), [400, 'validation']);
  assert.deepEqual(errorOf(await ana.client.get('/api/profile/%25')), [404, 'not_found']);
  assert.deepEqual(errorOf(await ana.client.get(`/api/profile/${luis.id}`)), [404, 'not_found'], 'por apodo, no por id');
});

// ───────────────────────── estadísticas ─────────────────────────

test('estadísticas: totales, por planeta, por dificultad, por modo y por día; solo las mías', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-07T10:00:00Z');
  const { client, id } = await srv.registerUser();
  const other = await srv.registerUser();
  const { activity } = srv.services;
  const answer = (userId, packId, difficulty, correct, ms, n) => {
    for (let i = 0; i < n; i++) activity.recordAnswer({ userId, questionId: `${packId}-${difficulty}-${correct}-${i}`, packId, difficulty, correct, ms, streak: correct ? i + 1 : 0, mode: 'classic' });
  };
  const empty = (await client.get('/api/stats')).body;
  assert.deepEqual(empty.totals, { games: 0, answers: 0, correct: 0, accuracy: 0, bestStreak: 0, perfectGames: 0, onlineGames: 0, onlineWins: 0, avgMs: 0, daysPlayed: 0 });
  assert.deepEqual([empty.byPack, empty.bestPack, empty.weakestPack], [[], null, null]);
  assert.equal(empty.days.length, 14);

  answer(id, 'alfa', 1, true, 2000, 9);
  answer(id, 'alfa', 1, false, 4000, 1);
  answer(id, 'beta', 2, true, 6000, 4);
  answer(id, 'beta', 2, false, 6000, 6);
  answer(other.id, 'alfa', 3, true, 1000, 50);
  activity.recordGame({ userId: id, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 9, total: 10, score: 1500, maxStreak: 9 });
  activity.recordGame({ userId: id, mode: 'survival', packIds: ['beta'], difficulty: 2, correct: 4, total: 10, score: 400, maxStreak: 3 });
  srv.advanceDays(1);
  answer(id, 'alfa', 3, true, 3000, 5);
  activity.recordGame({ userId: id, mode: 'quick', online: true, packIds: ['alfa'], difficulty: 3, correct: 5, total: 5, score: 800, maxStreak: 5, place: 1, players: 3, won: true });

  const stats = (await client.get('/api/stats')).body;
  assert.deepEqual(Object.keys(stats).sort(), ['bestPack', 'byDifficulty', 'byMode', 'byPack', 'classics', 'crosswords', 'days', 'records', 'totals', 'weakestPack']);
  assert.deepEqual(stats.totals, { games: 3, answers: 25, correct: 18, accuracy: 72, bestStreak: 9, perfectGames: 1, onlineGames: 1, onlineWins: 1, avgMs: 3880, daysPlayed: 2 });
  assert.deepEqual([stats.records.bestStreak, stats.records.loginStreak, stats.records.stars], [9, 2, 0]);

  assert.deepEqual(stats.byPack.map((p) => [p.packId, p.answers, p.correct, p.accuracy]), [['alfa', 15, 14, 93], ['beta', 10, 4, 40]]);
  assert.ok(stats.byPack.every((p) => p.name && p.emoji));
  assert.deepEqual([stats.bestPack, stats.weakestPack], ['alfa', 'beta']);
  assert.deepEqual(stats.byDifficulty.map((d) => [d.difficulty, d.answers, d.correct, d.accuracy, d.avgMs]), [[1, 10, 9, 90, 2200], [2, 10, 4, 40, 6000], [3, 5, 5, 100, 3000], [4, 0, 0, 0, 0]]);
  const mode = (name) => stats.byMode.find((m) => m.mode === name);
  assert.deepEqual([mode('classic').games, mode('classic').bestScore, mode('classic').bestCorrect], [1, 1500, 9]);
  assert.deepEqual([mode('survival').games, mode('survival').bestCorrect], [1, 4]);
  assert.deepEqual([mode('quick').games, mode('quick').wins], [1, 1]);
  assert.equal(mode('timeattack').games, 0);

  assert.equal(stats.days.length, 14);
  assert.deepEqual(stats.days.slice(-2).map((d) => [d.day, d.answers, d.correct, d.accuracy, d.games, d.score]), [['2031-05-07', 20, 13, 65, 2, 1900], ['2031-05-08', 5, 5, 100, 1, 800]]);
  assert.ok(stats.days.slice(0, 12).every((d) => d.answers === 0 && d.games === 0));

  // No hay forma de pedir las estadísticas privadas de otro.
  const mine = (await other.client.get(`/api/stats?userId=${id}&username=x`)).body;
  assert.equal(mine.totals.answers, 50);
  assert.deepEqual(errorOf(await client.get(`/api/stats/${other.id}`)), [404, 'not_found']);
});
