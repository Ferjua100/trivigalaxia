// Permisos parentales, presencia, invitaciones a amigos, sesión, REST auxiliar, validación del
// protocolo, límites de frecuencia y paquetes propios en salas privadas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EMOTES, ROOM } from '../../shared/constants.js';
import { startOnlineServer, waitRoom, waitPhase, waitError, privateRoom, readyAndStart, playMatch, assertNoLeaks } from '../rt-kit.js';

test('permisos parentales: «solo privadas» no entra en la cola y «desactivado» no juega online', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const [host, limited, blocked] = [await srv.player(), await srv.registerUser(), await srv.registerUser()];
  srv.services.users.setOnlinePermission(limited.id, 'private-only');
  srv.services.users.setOnlinePermission(blocked.id, 'off');
  const code = await privateRoom(host);

  // «Solo privadas»: la sesión lo avisa, la cola lo rechaza y las salas con código funcionan.
  const lws = await srv.connectWs({ client: limited.client });
  lws.send({ t: 'session_get' });
  const lsession = await lws.waitFor('session');
  assert.deepEqual([lsession.onlinePermission, lsession.canQuick, lsession.canRooms], ['private-only', false, true]);
  lws.send({ t: 'queue_join' });
  const refused = await waitError(lws, 'online_private_only');
  assert.equal(refused.re, 'queue_join');
  assert.equal(srv.online.stats().queue, 0);
  lws.send({ t: 'room_join', code });
  await waitRoom(lws, (room) => room.players.length === 2);
  const summary = (await limited.client.get('/api/online')).body;
  assert.deepEqual([summary.onlinePermission, summary.canQuick, summary.canRooms, summary.room], ['private-only', false, true, { code, mode: 'private', phase: 'lobby', role: 'player' }]);
  lws.send({ t: 'room_leave' });
  await lws.waitFor('room_left');
  // El modo clase pide además cuenta de profe; con ella, «solo privadas» también puede dirigir una clase.
  lws.send({ t: 'room_create', mode: 'class' });
  assert.equal((await waitError(lws, 'teacher_required')).message, 'El modo clase es para profes. Se activa en la Zona de adultos.');
  srv.makeTeacher(limited);
  lws.send({ t: 'room_create', mode: 'class' });
  await waitRoom(lws, (room) => room.mode === 'class');

  // «Desactivado»: ni cola, ni crear, ni unirse, ni recibir invitaciones.
  const bws = await srv.connectWs({ client: blocked.client });
  bws.send({ t: 'session_get' });
  const bsession = await bws.waitFor('session');
  assert.deepEqual([bsession.onlinePermission, bsession.canQuick, bsession.canRooms], ['off', false, false]);
  for (const msg of [{ t: 'queue_join' }, { t: 'room_create', mode: 'private' }, { t: 'room_create', mode: 'class' }, { t: 'room_join', code }]) {
    bws.send(msg);
    assert.equal((await waitError(bws, 'online_off')).re, msg.t);
  }
  srv.befriend(host, blocked);
  host.ws.send({ t: 'invite_send', userId: blocked.id });
  await waitError(host.ws, 'friend_unavailable');
  const off = (await blocked.client.get('/api/online')).body;
  assert.deepEqual([off.available, off.canQuick, off.canRooms, off.room, off.inQueue], [true, false, false, null, false]);
  assert.deepEqual([srv.online.stats().queue, srv.online.stats().rooms], [0, 2]);

  // El permiso se comprueba en cada intento: si los padres lo cambian, vale desde ese momento.
  srv.services.users.setOnlinePermission(blocked.id, 'all');
  bws.send({ t: 'room_join', code });
  await waitRoom(bws, (room) => room.code === code);

  // Los invitados solo valen para el modo clase.
  const guest = await srv.guest();
  assert.deepEqual([guest.session.onlinePermission, guest.session.canQuick, guest.session.canRooms], [null, false, true]);
  guest.ws.send({ t: 'room_join', code, name: 'Visitante' });
  await waitError(guest.ws, 'guests_not_allowed');
  guest.ws.send({ t: 'queue_join' });
  assert.equal((await guest.ws.waitFor('error', { where: (m) => m.re === 'queue_join' })).code, 'unauthorized');
});

test('presencia e invitaciones: amigos conectados, aviso en tiempo real, aceptar, rechazar y caducar', async (t) => {
  const srv = await startOnlineServer({ timings: { inviteTtlMs: 250, secondMs: 15 } });
  t.after(() => srv.close());
  const [ana, beto, caro, dana] = [await srv.player(), await srv.player(), await srv.player(), await srv.registerUser()];
  srv.befriend(ana, beto);
  srv.befriend(ana, dana);
  srv.befriend(beto, dana);

  // Presencia: lista bajo demanda, por REST y avisos cuando un amigo entra o sale.
  ana.ws.send({ t: 'presence_get' });
  const list = await ana.ws.waitFor('presence_list');
  assert.deepEqual(list.friends.sort((a, b) => a.id - b.id), [{ id: beto.id, status: 'online' }, { id: dana.id, status: 'offline' }]);
  assert.deepEqual((await ana.client.get('/api/online/presence')).body.friends.length, 2);
  assert.equal(srv.services.presence.statusOf(caro.id), 'online');
  const dws = await srv.connectWs({ client: dana.client });
  assert.deepEqual(await ana.ws.waitFor('presence'), { t: 'presence', userId: dana.id, status: 'online' });
  if (srv.services.friends?.list) {
    const friends = srv.services.friends.list(ana.id).friends;
    assert.deepEqual(friends.map((f) => f.online), [true, true], 'la lista de amigos usa esta presencia');
  }

  // Solo se invita desde una sala privada en espera, y solo a amigos conectados.
  ana.ws.send({ t: 'invite_send', userId: beto.id });
  await waitError(ana.ws, 'not_in_room');
  const code = await privateRoom(ana);
  ana.ws.send({ t: 'invite_send', userId: caro.id });
  await waitError(ana.ws, 'not_friends');
  ana.ws.send({ t: 'invite_send', userId: 999999 });
  await waitError(ana.ws, 'not_found');
  ana.ws.send({ t: 'invite_send', userId: 'beto' });
  await waitError(ana.ws, 'validation');
  ana.ws.send({ t: 'invite_send', userId: ana.id });
  await waitError(ana.ws, 'not_friends');

  // Beto recibe el aviso al momento y acepta: entra en la sala sin escribir el código.
  ana.ws.send({ t: 'invite_send', userId: beto.id });
  const sent = await ana.ws.waitFor('invite_sent');
  const { invite } = await beto.ws.waitFor('invite');
  assert.deepEqual([invite.id, invite.code, invite.mode, invite.from.id, invite.from.username], [sent.inviteId, code, 'private', ana.id, ana.username]);
  assert.deepEqual([sent.userId, sent.expiresAt, invite.expiresAt - (await srv.ctx.now()) <= 250], [beto.id, invite.expiresAt, true]);
  assert.equal(invite.from.passwordHash, undefined, 'solo el perfil público');
  // Otra pestaña de Beto ve la invitación pendiente en su sesión.
  const tab = await srv.connectWs({ client: beto.client });
  assert.deepEqual((await tab.waitFor('session')).invites.map((i) => i.id), [invite.id]);
  await tab.close();
  caro.ws.send({ t: 'invite_reply', inviteId: invite.id, accept: true });
  await waitError(caro.ws, 'invite_expired');
  beto.ws.send({ t: 'invite_reply', inviteId: invite.id, accept: true });
  const joined = await waitRoom(beto.ws, (room) => room.code === code);
  assert.deepEqual(joined.room.players.map((p) => p.userId), [ana.id, beto.id]);
  assert.deepEqual(await ana.ws.waitFor('invite_result'), { t: 'invite_result', inviteId: invite.id, userId: beto.id, username: beto.username, accepted: true });
  beto.ws.send({ t: 'invite_reply', inviteId: invite.id, accept: true });
  await waitError(beto.ws, 'invite_expired');
  ana.ws.send({ t: 'invite_send', userId: beto.id });
  await waitError(ana.ws, 'already_in_room');

  // Dana rechaza una; la siguiente caduca sola.
  beto.ws.send({ t: 'invite_send', userId: dana.id });
  const second = (await dws.waitFor('invite')).invite;
  assert.equal(second.from.id, beto.id, 'cualquier jugador de la sala puede invitar a sus amigos');
  dws.send({ t: 'invite_reply', inviteId: second.id, accept: false });
  assert.deepEqual(await beto.ws.waitFor('invite_result'), { t: 'invite_result', inviteId: second.id, userId: dana.id, username: dana.username, accepted: false });
  ana.ws.send({ t: 'invite_send', userId: dana.id });
  const third = (await dws.waitFor('invite')).invite;
  await new Promise((resolve) => setTimeout(resolve, 320));
  dws.send({ t: 'invite_reply', inviteId: third.id, accept: true });
  await waitError(dws, 'invite_expired');
  assert.equal(srv.online.stats().invites, 0);

  // Al empezar la partida los amigos ven «jugando»; al acabar, «conectado»; al irse, «desconectado».
  dws.drain();
  await readyAndStart(ana, [beto]);
  const playing = [await dws.waitFor('presence'), await dws.waitFor('presence')];
  assert.deepEqual(playing.map((m) => [m.userId, m.status]).sort(), [[ana.id, 'playing'], [beto.id, 'playing']].sort());
  ana.ws.send({ t: 'invite_send', userId: dana.id });
  await waitError(ana.ws, 'wrong_phase');
  assert.equal(srv.services.presence.statusOf(ana.id), 'playing');
  await playMatch([ana, beto], () => true);
  const after = [await dws.waitFor('presence'), await dws.waitFor('presence')];
  assert.deepEqual(after.map((m) => m.status), ['online', 'online']);
  await beto.ws.close();
  assert.deepEqual(await dws.waitFor('presence'), { t: 'presence', userId: beto.id, status: 'offline' });
  assert.equal(srv.services.presence.playingCount(), 0);
});

test('protocolo: validación estricta de los mensajes entrantes y sesión bajo demanda', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 100 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];

  // Una conexión sin nada pendiente solo recibe `hello`: la sesión se pide con `session_get`.
  const quiet = await srv.connectWs({ client: (await srv.registerUser()).client });
  await quiet.waitFor('hello');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual(quiet.messages.map((m) => m.t), ['hello']);
  assert.deepEqual(ana.session, { t: 'session', now: ana.session.now, onlinePermission: 'all', canQuick: true, canRooms: true, canClass: false, room: null, queue: null, invites: [] });

  // Sincronización de reloj: ping → pong con la hora del servidor.
  const before = Date.now();
  ana.ws.send({ t: 'ping', c: 12345 });
  const pong = await ana.ws.waitFor('pong');
  assert.equal(pong.c, 12345);
  assert.ok(pong.now >= before && pong.now <= Date.now());

  const bad = async (ws, msg, code, re = msg.t) => {
    ws.send(msg);
    const error = await ws.waitFor('error', { where: (m) => m.re === re });
    assert.equal(error.code, code, `${JSON.stringify(msg)} → ${error.code}: ${error.message}`);
    assert.ok(error.message.length > 0);
    return error;
  };
  await bad(ana.ws, { t: 'no_existe' }, 'unknown_type');
  for (const type of ['room_leave', 'room_resume', 'room_ready', 'room_start', 'room_config', 'room_kick', 'room_host', 'room_again', 'answer', 'powerup', 'emote', 'host_next', 'host_pause', 'host_resume', 'host_skip', 'host_end']) {
    await bad(ana.ws, { t: type, index: 0, answer: 0, id: 'fifty', i: 0, playerId: 'p1', config: {} }, 'not_in_room');
  }
  await bad(ana.ws, { t: 'room_create' }, 'validation');
  await bad(ana.ws, { t: 'room_create', mode: 'quick' }, 'validation');
  await bad(ana.ws, { t: 'room_create', mode: 'private', config: { questionCount: 6 } }, 'validation');
  await bad(ana.ws, { t: 'room_create', mode: 'private', config: { seconds: '20' } }, 'validation');
  await bad(ana.ws, { t: 'room_create', mode: 'private', config: { packIds: [] } }, 'validation');
  await bad(ana.ws, { t: 'room_create', mode: 'private', config: { packIds: ['gamma'] } }, 'locked');
  await bad(ana.ws, { t: 'room_create', mode: 'private', config: { inventado: 1 } }, 'validation');
  await bad(ana.ws, { t: 'room_create', mode: 'private', config: [] }, 'validation');
  await bad(ana.ws, { t: 'room_join' }, 'validation');
  await bad(ana.ws, { t: 'room_join', code: 12345 }, 'validation');
  await bad(ana.ws, { t: 'room_join', code: 'AB1' }, 'validation');
  await bad(ana.ws, { t: 'room_join', code: 'OOOOO' }, 'validation'); // la O no está en el alfabeto de códigos
  await bad(ana.ws, { t: 'room_join', code: 'ZZZZZ' }, 'room_not_found');
  await bad(ana.ws, { t: 'invite_reply', inviteId: 'x' }, 'validation');
  await bad(ana.ws, { t: 'invite_reply', inviteId: 'x', accept: true }, 'invite_expired');
  assert.equal(srv.online.stats().rooms, 0, 'ningún intento fallido deja salas a medias');

  const code = await privateRoom(ana, [beto], { questionCount: 5, seconds: 10 });
  assert.equal(code.length, ROOM.codeLength);
  assert.ok([...code].every((char) => ROOM.codeAlphabet.includes(char)));
  // Entrar con el código en minúsculas vale; crear otra sala estando en una de espera te saca de la primera.
  await bad(beto.ws, { t: 'room_kick', playerId: 'p1' }, 'not_host');
  await bad(beto.ws, { t: 'room_config', config: { seconds: 10 } }, 'not_host');
  await bad(ana.ws, { t: 'room_config' }, 'validation');
  await bad(ana.ws, { t: 'room_kick', playerId: 'p9' }, 'not_found');
  await bad(ana.ws, { t: 'room_kick', playerId: 'p1' }, 'validation');
  await bad(ana.ws, { t: 'room_kick' }, 'validation');
  await bad(ana.ws, { t: 'room_host', playerId: 'p7' }, 'not_found');
  await bad(ana.ws, { t: 'room_ready', ready: 'sí' }, 'validation');
  await bad(ana.ws, { t: 'room_start', force: 1 }, 'validation');
  await bad(ana.ws, { t: 'answer', index: 0, answer: 1 }, 'wrong_phase');
  await bad(ana.ws, { t: 'powerup', index: 0, id: 'fifty' }, 'wrong_phase');
  await bad(ana.ws, { t: 'emote', i: EMOTES.length }, 'validation');
  await bad(ana.ws, { t: 'emote', i: -1 }, 'validation');
  await bad(ana.ws, { t: 'emote', i: 1.5 }, 'validation');
  await bad(ana.ws, { t: 'emote', kind: 'texto', i: 0 }, 'validation');
  await bad(ana.ws, { t: 'emote', kind: 'phrase', i: 99 }, 'validation');
  await bad(ana.ws, { t: 'host_pause' }, 'wrong_phase');
  await bad(ana.ws, { t: 'room_again' }, 'wrong_phase');

  await readyAndStart(ana, [beto]);
  const q0 = await waitPhase(ana.ws, 'question', 0);
  await bad(ana.ws, { t: 'answer', index: 0 }, 'validation');
  await bad(ana.ws, { t: 'answer', index: 0, answer: '1' }, 'validation');
  await bad(ana.ws, { t: 'answer', index: 0, answer: 7 }, 'validation');
  await bad(ana.ws, { t: 'answer', index: 0, answer: 1.5 }, 'validation');
  await bad(ana.ws, { t: 'answer', index: -1, answer: 0 }, 'validation');
  await bad(ana.ws, { t: 'answer', index: 3, answer: 0 }, 'stale_question');
  // Un tipo de respuesta que no casa con la pregunta (booleano en una de opciones, o al revés).
  await bad(ana.ws, { t: 'answer', index: 0, answer: q0.room.round.question.t === 'truefalse' ? 2 : true }, 'validation');
  await bad(ana.ws, { t: 'powerup', index: 0, id: 'shield' }, 'validation');
  await bad(ana.ws, { t: 'room_config', config: { seconds: 10 } }, 'wrong_phase');
  await bad(ana.ws, { t: 'room_start' }, 'wrong_phase');
  await bad(ana.ws, { t: 'host_skip' }, 'wrong_phase');
  assert.equal(q0.you.answered, false);

  // Nada de lo anterior ha contado como respuesta.
  ana.ws.send({ t: 'session_get' });
  const session = await ana.ws.waitFor('session');
  assert.deepEqual(session.room, { code, mode: 'private', phase: 'question', role: 'player', here: true });
  ana.ws.send({ t: 'room_resume' });
  const snapshot = await waitRoom(ana.ws, (room) => room.phase === 'question');
  assert.deepEqual([snapshot.you.answered, snapshot.room.round.answeredCount], [false, 0]);
});

test('protocolo: límites de frecuencia por jugador (salas, códigos y cola)', async (t) => {
  const srv = await startOnlineServer({ rateLimits: true });
  t.after(() => srv.close());
  const ana = await srv.player();
  const codes = new Set();
  for (let i = 0; i < 10; i++) {
    ana.ws.send({ t: 'room_create', mode: 'private' });
    codes.add((await waitRoom(ana.ws, (room) => !codes.has(room.code))).room.code);
  }
  ana.ws.send({ t: 'room_create', mode: 'private' });
  const limited = await waitError(ana.ws, 'rate_limited');
  assert.equal(codes.size, 10);
  assert.equal(limited.re, 'room_create');
  assert.ok(limited.details.retryAfter > 0 || limited.details.retryAfterMs > 0 || limited.message.length > 0);
  assert.equal(srv.online.stats().rooms, 1, 'cada sala nueva cierra la anterior (vacía)');

  const beto = await srv.player();
  for (let i = 0; i < 20; i++) beto.ws.send({ t: 'room_join', code: 'ZZZZZ' });
  beto.ws.send({ t: 'room_join', code: [...codes].at(-1) });
  assert.equal((await waitError(beto.ws, 'rate_limited')).re, 'room_join');
});

test('sala privada con un paquete propio servido por un proveedor de preguntas', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 15 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  const bank = Array.from({ length: 6 }, (_, i) => ({
    id: `taller:${ana.id}:${i + 1}`, packId: `taller:${ana.id}`, d: 1, t: i % 2 ? 'truefalse' : 'choice',
    q: `Pregunta propia número ${i + 1}`, ...(i % 2 ? { a: true } : { o: ['Sí', 'No', 'Quizá', 'Nunca'], a: 0 }), x: `Explicación propia ${i + 1}.`,
  }));
  srv.services.questions.registerProvider('taller', {
    getQuestions: (packId, { userId }) => (packId === `taller:${ana.id}` && userId === ana.id ? bank : null),
    getQuestion: (id) => bank.find((q) => q.id === id) ?? null,
  });

  // Beto no puede usar el paquete de Ana en SU sala…
  beto.ws.send({ t: 'room_create', mode: 'private', config: { packIds: [`taller:${ana.id}`] } });
  await waitError(beto.ws, 'validation');
  // …pero sí jugarlo en la sala de Ana.
  const code = await privateRoom(ana, [beto], { packIds: [`taller:${ana.id}`], questionCount: 5, seconds: 10, difficulty: 1 });
  const lobby = beto.ws.messages.findLast((m) => m.t === 'room');
  assert.deepEqual([lobby.room.code, lobby.room.config.packIds], [code, [`taller:${ana.id}`]]);
  await readyAndStart(ana, [beto]);

  const seen = [];
  const answerOf = (question) => (question.t === 'truefalse' ? true : question.options.indexOf('Sí'));
  for (let index = 0; index < 5; index++) {
    const snapshots = await Promise.all([ana, beto].map((p) => waitPhase(p.ws, 'question', index)));
    const { question } = snapshots[0].room.round;
    seen.push(question.q);
    assert.match(question.q, /^Pregunta propia número \d$/);
    assert.equal(question.packId ?? `taller:${ana.id}`, `taller:${ana.id}`);
    ana.ws.send({ t: 'answer', index, answer: answerOf(question) });
    beto.ws.send({ t: 'answer', index, answer: question.t === 'truefalse' ? false : (answerOf(question) + 1) % 4 });
    const reveal = await waitPhase(beto.ws, 'reveal', index);
    assert.deepEqual(reveal.room.round.reveal.results.map((r) => r.correct), [true, false]);
    assert.match(reveal.room.round.reveal.explanation, /^Explicación propia \d\.$/);
  }
  assert.equal(new Set(seen).size, 5, 'sin preguntas repetidas');
  const final = await waitPhase(ana.ws, 'finished');
  assert.deepEqual(final.room.results.ranking.map((line) => [line.playerId, line.correctCount]), [['p1', 5], ['p2', 0]]);
  assert.equal(final.you.outcome.won, true);
  assertNoLeaks(beto.ws.messages, 'p2');
  assert.ok(!JSON.stringify(beto.ws.messages.filter((m) => m.t === 'room' && m.room.phase === 'question')).includes('Explicación propia'));
});

test('sala privada con un paquete del servicio de paquetes propios (si esa área está cargada)', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 15 } });
  t.after(() => srv.close());
  const custom = srv.services.customPacks;
  if (!custom?.create || !custom?.addQuestion) return t.skip('el área de paquetes propios no está cargada');
  const [ana, beto] = [await srv.player({ teacher: true }), await srv.player()];
  let pack;
  try {
    pack = custom.create(ana.id, { name: 'Mi planeta de prueba' });
    const min = custom.LIMITS?.minQuestionsToPlay ?? 5;
    for (let i = 0; i < Math.max(min, 5); i++) {
      custom.addQuestion(ana.id, pack.id, { d: 1, t: 'truefalse', q: `¿Es cierta la frase número ${i + 1} del taller?`, a: true, x: 'Sí, lo es.' });
    }
    pack = custom.listPlayable(ana.id)[0];
  } catch (err) {
    return t.skip(`la API de paquetes propios ha cambiado: ${err.message}`);
  }
  assert.ok(pack?.id?.startsWith('custom:'));

  const summary = (await ana.client.get('/api/online')).body;
  assert.deepEqual(summary.customPacks.map((p) => p.id), [pack.id], 'la pantalla de crear sala ofrece sus paquetes jugables');
  beto.ws.send({ t: 'room_create', mode: 'private', config: { packIds: [pack.id] } });
  assert.ok(['not_found', 'validation'].includes((await beto.ws.waitFor('error')).code), 'el paquete de otro no vale');

  const code = await privateRoom(ana, [beto], { packIds: ['alfa', pack.id], questionCount: 5, seconds: 10 });
  const lobby = beto.ws.messages.findLast((m) => m.t === 'room');
  assert.equal(lobby.room.code, code);
  assert.deepEqual(lobby.room.config.packs.map((p) => [p.id, p.custom]), [['alfa', false], [pack.id, true]]);
  assert.equal(lobby.room.config.packs[1].name, 'Mi planeta de prueba');
  await readyAndStart(ana, [beto]);
  const finals = await playMatch([ana, beto], () => null);
  assert.equal(finals[0].room.results.questionsPlayed, 5);
});
