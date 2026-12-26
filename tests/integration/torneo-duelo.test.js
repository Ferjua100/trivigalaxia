// Los duelos del modo torneo en el motor del Trivial (docs/TORNEO.md §5.2 y §17, «Motor»): los siete ganchos, abrir y cerrar, la pregunta sin nadie a
// quien esperar, una pregunta por persona, caerse, callarse y volver, y todo lo que un duelo no deja hacer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer as answerRoom, privateRoom, readyAndStart, waitError, waitPhase, waitRoom } from '../rt-kit.js';
import { assertDuelMessage, assertNoTournamentLeaks, connOf, cut, fakeTournament, mute, play, reply, seatFor, sleep, startTournamentServer, unmute, waitDuel } from '../torneo-kit.js';
import { C2S } from '../../shared/torneo/online.js';

async function setup(t, opts) {
  const srv = await startTournamentServer(opts);
  t.after(() => srv.close());
  return srv;
}
const playerOf = (room, who) => [...room.players.values()].find((player) => player.key === who.key);
const until = async (what, ms = 3000) => { const end = Date.now() + ms; while (!what()) { if (Date.now() > end) throw new Error(`no ha pasado: ${what}`); await sleep(5); } };

test('un duelo entero: scored en cada pregunta, sent, finished una vez, y ni premios ni historial', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const list = tour.pick(3), before = srv.services.users.getById(ana.id);
  const room = tour.open([ana, leo], { questions: list });
  assert.equal(room.mode, 'duel');
  assert.notEqual(room.match.questions, list, 'cada sala, con su copia de la lista');
  for (let i = 0; i < 3; i++) await play([ana, leo], i, (who) => who === 0);
  await until(() => room.phase === 'finished');
  assert.deepEqual(tour.log.filter(([what]) => what === 'scored').map(([, , index]) => index), [0, 1, 2]);
  assert.deepEqual(tour.log.filter(([what]) => what === 'finished'), [['finished', 'r1d1', 'completed']]);
  assert.ok(tour.log.some(([what, , phase]) => what === 'sent' && phase === 'question'));
  assert.deepEqual(room.duel.view.marks, { p1: [1, 1, 1], p2: [0, 0, 0] });
  srv.online.closeRoom(room, 'duel_over');
  srv.online.closeRoom(room, 'duel_over');
  assert.equal(tour.log.filter(([what]) => what === 'finished').length, 1, 'finished, una sola vez');
  assert.equal((await ana.ws.waitFor('room_closed')).reason, 'duel_over');
  assert.equal(srv.online.seats.size, 0);
  const after = srv.services.users.getById(ana.id);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM online_matches').get().n, 0);
  assert.equal(after.trophies, before.trophies);
  assert.ok(srv.db.prepare('SELECT COUNT(*) AS n FROM answer_stats WHERE user_id = ?').get(ana.id).n > 0, 'las respuestas sí se apuntan');
  for (const who of [ana, leo]) assertNoTournamentLeaks(who.ws.messages);
});

test('extra: la última puede pedir otra pregunta, y la siguiente, y la lista de los demás duelos no crece', async (t) => {
  const srv = await setup(t), [ana, leo] = [await srv.person(), await srv.person()];
  const tour = fakeTournament(srv, { extra: (room) => (room.match.questions.length < 4 ? tour.pick(1, { packIds: ['beta'] })[0] : null) });
  const list = tour.pick(2), room = tour.open([ana, leo], { questions: list });
  for (let i = 0; i < 4; i++) await play([ana, leo], i);
  await until(() => room.phase === 'finished');
  assert.equal(room.match.total, 4);
  assert.equal(list.length, 2);
});

test('endReveal acaba la corrección antes de tiempo, y solo la corrección', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { timings: { revealMs: 60_000 } }), { engine } = srv.online;
  assert.equal(engine.endReveal(room), false, 'en la cuenta atrás no hace nada');
  await play([ana, leo], 0);
  await waitDuel(ana, 'reveal', 0);
  engine.pause(room);
  assert.equal(engine.endReveal(room), false, 'en pausa, tampoco');
  engine.resume(room);
  assert.equal(engine.endReveal(room), true);
  await waitDuel(ana, 'question', 1);
  assert.equal(engine.endReveal(room), false);
});

test('waits: a quien no se espera no se la espera; si da señales, sí; y puede contestar siempre', async (t) => {
  let asleep = true;
  const srv = await setup(t), tour = fakeTournament(srv, { waits: (room, player) => player.id !== 'p2' || !asleep }), [ana, leo] = [await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { seconds: 200 });
  reply(ana, await waitDuel(ana, 'question', 0));
  await waitDuel(ana, 'reveal', 0, 1000);
  const second = await waitDuel(leo, 'question', 1);
  asleep = false;
  srv.online.engine.afterRosterChange(room);
  reply(ana, await waitDuel(ana, 'question', 1));
  await sleep(80);
  assert.equal(room.phase, 'question', 'ahora sí se la espera');
  reply(leo, second);
  await waitDuel(leo, 'reveal', 1, 1000);
});

test('sin nadie a quien esperar, la pregunta se cierra sola; y si alguien vuelve a contar, no', async (t) => {
  let asleep = true;
  const srv = await setup(t), tour = fakeTournament(srv, { waits: () => !asleep }), [ana, leo] = [await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { seconds: 200, timings: { nobodyMs: 100 } });
  await waitDuel(ana, 'question', 0);
  assert.ok(room.idleTimer && room.idleEndsAt > Date.now() - 50);
  await waitDuel(ana, 'question', 1, 1500);
  assert.deepEqual(room.duel.view.marks, { p1: [0], p2: [0] });
  asleep = false;
  srv.online.engine.afterRosterChange(room);
  assert.equal(room.idleTimer, null);
  assert.equal(room.idleEndsAt, null);
  await sleep(200);
  assert.equal(room.match.index, 1, 'la pregunta sigue abierta');
  // en pausa el reloj de los 8 s tampoco corre
  asleep = true;
  srv.online.engine.afterRosterChange(room);
  srv.online.engine.pause(room);
  await sleep(200);
  assert.deepEqual([room.match.index, room.phase], [1, 'question']);
  srv.online.engine.resume(room);
  await waitDuel(ana, 'reveal', 1, 1500);
});

test('las dos personas fuera: no se cierra ni echa a nadie, las preguntas pasan solas y se vuelve al mismo sitio', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { questions: tour.pick(4), seconds: 400, timings: { nobodyMs: 80 } });
  await waitDuel(ana, 'question', 0);
  await Promise.all([cut(ana), cut(leo)]);
  await until(() => room.match.index >= 1);
  const again = await srv.back(ana);
  assert.equal(srv.online.seatOfKey(ana.key).room, room);
  srv.online.bind(room, playerOf(room, ana), connOf(srv, again));
  srv.online.sendSnapshot(room, playerOf(room, ana));
  const snapshot = await waitDuel(again, 'question');
  assert.equal(room.idleTimer, null, 'vuelve a haber a quien esperar');
  reply(again, snapshot);
  await waitDuel(again, 'reveal', snapshot.room.round.index);
  assert.equal(srv.online.rooms.size, 1);
});

test('el rival se cae: se le guarda la pregunta un momento y se sigue sin él', async (t) => {
  const srv = await setup(t, { timings: { disconnectHoldMs: 150 } }), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { seconds: 400 });
  reply(ana, await waitDuel(ana, 'question', 0));
  await sleep(60);
  await cut(leo);
  await sleep(60);
  assert.equal(room.phase, 'question', 'aún se le espera');
  assert.equal((await waitDuel(ana, 'reveal', 0, 1500)).room.players[1].connected, false);
  await sleep(srv.online.timings.reconnectGraceMs + 100);
  assert.equal(playerOf(room, leo).left, false, 'su sitio no caduca');
});

test('socket mudo: se la da por ausente sin cerrarle, el duelo sigue, y al dar señales vuelve', async (t) => {
  const srv = await setup(t, { pulse: { pingMs: 30, muteMs: 120 } }), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { seconds: 1000 });
  const first = await waitDuel(ana, 'question', 0);
  await waitDuel(leo, 'question', 0);
  mute(leo);
  reply(ana, first);
  await waitDuel(ana, 'reveal', 0, 1500);
  assert.equal(playerOf(room, leo).connected, false);
  assert.equal(connOf(srv, leo).open, true, 'el socket sigue abierto');
  assert.equal(connOf(srv, ana).muted, false, 'a quien contesta no se le toca');
  unmute(leo);
  await until(() => playerOf(room, leo).connected);
  assert.equal(playerOf(room, leo).disconnectedAt, null);
  reply(leo, await waitDuel(leo, 'question', 1));
  await until(() => playerOf(room, leo).round?.ms !== undefined);
});

test('muda antes de abrir: la tableta que se apagó entre dos duelos no hace esperar a su rival, y al dar señales juega', async (t) => {
  const srv = await setup(t, { pulse: { pingMs: 30, muteMs: 120 } }), tour = fakeTournament(srv), [ana, leo, eva] = await Promise.all([1, 2, 3].map(() => srv.person()));
  for (const who of [leo, eva]) { mute(who); await until(() => connOf(srv, who).muted); }
  // sin límite que ayude: si se la esperase, la pregunta duraría 40 s
  const room = tour.open([ana, leo], { seconds: 1000 });
  assert.equal(playerOf(room, leo).connected, false);
  reply(ana, await waitDuel(ana, 'question', 0));
  await waitDuel(ana, 'reveal', 0, 1500);
  // entrar a mitad es lo mismo
  assert.equal(srv.online.joinDuel(room, seatFor(srv, eva)).connected, false);
  reply(ana, await waitDuel(ana, 'question', 1));
  await waitDuel(ana, 'reveal', 1, 1500);
  unmute(leo);
  await until(() => playerOf(room, leo).connected);
  const last = await waitDuel(leo, 'question', 2);
  reply(ana, await waitDuel(ana, 'question', 2));
  await sleep(80);
  assert.equal(room.phase, 'question', 'ahora sí se la espera');
  reply(leo, last);
  await waitDuel(leo, 'reveal', 2, 1500);
});

test('mudas las dos antes de abrir: la pregunta se cierra sola, sin agotar el reloj', async (t) => {
  const srv = await setup(t, { pulse: { pingMs: 30, muteMs: 120 } }), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  for (const who of [ana, leo]) mute(who);
  await until(() => connOf(srv, ana).muted && connOf(srv, leo).muted);
  const room = tour.open([ana, leo], { seconds: 1000, questions: tour.pick(1) });
  await until(() => room.phase === 'finished', 2000);
  assert.deepEqual(room.duel.view.marks, { p1: [0], p2: [0] });
});

test('mudo y nadie más: con el servidor parado un rato, no se da a nadie por ausente', async (t) => {
  const srv = await setup(t, { pulse: { pingMs: 40, muteMs: 120 } }), ana = await srv.person();
  const end = Date.now() + 300;
  while (Date.now() < end); // el servidor, ocupado
  await sleep(60);
  assert.equal(connOf(srv, ana).muted, false);
});

test('a una pestaña sin ?torneo=1 no se le pregunta cada poco ni se la da por ausente, y no recibe ni el duelo ni su sala', async (t) => {
  const srv = await setup(t, { pulse: { pingMs: 20, muteMs: 60 } }), tour = fakeTournament(srv), old = await srv.person({ query: { torneo: '' } }), leo = await srv.person();
  assert.equal(connOf(srv, old).tournament, 0);
  mute(old); await sleep(150);
  assert.equal(connOf(srv, old).muted, false);
  unmute(old);
  const room = tour.open([old, leo]);
  await waitDuel(leo, 'question', 0);
  old.ws.send({ t: 'session_get' });
  assert.equal((await old.ws.waitFor('session')).room, null);
  leo.ws.send({ t: 'session_get' });
  assert.deepEqual((await leo.ws.waitFor('session')).room, { code: room.code, mode: 'duel', phase: room.phase, tournament: 'TORNE', role: 'player', here: true });
  assert.ok(!old.ws.messages.some((msg) => msg.t === 'room'));
});

test('una pregunta por persona: cada cual ve, contesta y repasa la suya', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const easy = tour.pick(2), hard = tour.pick(2, { difficulty: 3 });
  const room = tour.open([ana, leo], { questions: easy.map((q, i) => ({ by: { p1: q, p2: hard[i] } })) });
  for (let i = 0; i < 2; i++) {
    const [a, b] = await play([ana, leo], i, (who) => who === 0);
    assert.equal(a.room.round.question.id, easy[i].id);
    assert.equal(b.room.round.question.id, hard[i].id);
    const [ra, rb] = [await waitDuel(ana, 'reveal', i), await waitDuel(leo, 'reveal', i)];
    assert.ok(ra.room.round.explanation !== rb.room.round.explanation || easy[i].x === hard[i].x);
    assert.deepEqual([ra.room.results[0].correct, rb.room.results[0].correct], [true, false]);
  }
  await until(() => room.phase === 'finished');
  assert.deepEqual(room.duel.view.marks, { p1: [1, 1], p2: [0, 0] });
  assert.deepEqual(room.match.history.map(({ q, who }) => [q.id, who]), [[easy[0].id, 'p1'], [hard[0].id, 'p2'], [easy[1].id, 'p1'], [hard[1].id, 'p2']]);
  assert.ok(srv.online.questionsInPlay().every((q) => q.id), 'las fotos de todas se protegen');
  const levels = srv.db.prepare('SELECT DISTINCT difficulty FROM answer_stats WHERE user_id = ?').pluck();
  assert.deepEqual([levels.all(ana.id), levels.all(leo.id)], [[1], [3]]);
});

test('ningún mensaje de sala toca un duelo: uno a uno, wrong_phase', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { seconds: 2000 });
  await waitDuel(ana, 'question', 0);
  const table = [
    ['room_leave', {}], ['room_join', { code: room.code }], ['room_resume', {}], ['room_ready', { ready: true }], ['room_config', { config: { seconds: 10 } }], ['room_start', {}],
    ['room_kick', { playerId: 'p2' }], ['room_host', { playerId: 'p2' }], ['room_again', {}], ['host_next', {}], ['host_pause', {}], ['host_resume', {}], ['host_skip', {}], ['host_end', {}],
    ['host_lock', { locked: true }], ['powerup', { index: 0, id: 'fifty' }],
  ];
  const photo = () => JSON.stringify([...room.players.values()].map(({ conn, ...player }) => player)) + room.phase + room.phaseEndsAt + JSON.stringify(room.config) + room.paused;
  const before = photo();
  for (const [type, data] of table) {
    ana.ws.send({ t: type, rid: type, ...data });
    const reply = await ana.ws.waitFor('error');
    assert.deepEqual([reply.code, reply.rid, reply.details], ['wrong_phase', type, { code: 'TORNE', game: 'tournament' }], `${type}: ${JSON.stringify(reply)}`);
  }
  assert.equal(photo(), before, 'no ha cambiado nada');
  assert.equal(srv.online.seatOfKey(ana.key).room, room);
  // los de abrir sala o buscar rival, tampoco: pero la culpa es de estar en un torneo
  for (const [type, data] of [['room_create', { mode: 'private' }], ['queue_join', {}]]) {
    ana.ws.send({ t: type, ...data });
    const { details } = await waitError(ana.ws, 'already_in_room');
    assert.deepEqual(details, { code: 'TORNE', game: 'tournament' });
  }
  // los emojis, solo si la sala los tiene
  ana.ws.send({ t: 'emote', kind: 'emote', i: 0 });
  assert.equal((await ana.ws.waitFor('error')).t, 'error');
  assert.equal(photo(), before);
});

test('un duelo no se encuentra por su código, no lo barre nadie, no sale en las cifras y no cambia la presencia', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo, eva] = [await srv.person(), await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { seconds: 2000 });
  await waitDuel(ana, 'question', 0);
  eva.ws.send({ t: 'room_join', code: room.code });
  await waitError(eva.ws, 'room_not_found');
  assert.equal(srv.online.roomInfo(room.code), null);
  assert.equal((await eva.client.get(`/api/online/rooms/${room.code}?juegos=1&tablero=1&torneo=1`)).status, 404);
  assert.equal((await ana.client.get('/api/online')).body.room, null, 'no es «Tu partida sigue en marcha»');
  room.activityAt = 0;
  srv.online.sweep();
  assert.ok(srv.online.rooms.has(room.code));
  const { rooms, players, byMode, duels } = srv.online.stats();
  assert.deepEqual([rooms, players, duels, Object.values(byMode).every((n) => n === 0)], [0, 0, 1, true]);
  assert.equal(srv.services.presence.statusOf(ana.id), 'online');
  assert.equal(Object.keys((await ana.client.get('/api/online')).body.options.modes).includes('duel'), false);
});

test('la Gran Final: 40 en una sala, solo se dice de los finalistas, se entra a mitad y la pizarra la recibe', async (t) => {
  const srv = await setup(t), sent = [], tour = fakeTournament(srv, { sent: (room, view) => sent.push(view) });
  const people = await Promise.all(Array.from({ length: 39 }, (_, i) => srv.guest(`Grada ${i + 1}`)));
  const late = await srv.person();
  const room = tour.open(people, { id: 'gf', seconds: 60, questions: tour.pick(3), view: { finals: [{ cup: 'luna', who: ['p1', 'p2'] }] } });
  const seen = await Promise.all(people.map((who) => waitDuel(who, 'question', 0)));
  assert.ok(seen.every(({ room: { players } }) => players.length <= 3), 'solo los finalistas y quien mira');
  // la grada contesta: nadie se entera; contesta un finalista: sí
  reply(people[5], seen[5]);
  await people[5].ws.waitFor('answer_ack');
  reply(people[0], seen[0]);
  assert.deepEqual(await people[9].ws.waitFor('answered'), { t: 'answered', index: 0, playerId: 'p1' });
  // llega alguien a mitad
  const member = srv.online.joinDuel(room, seatFor(srv, late));
  assert.equal(member.id, 'p40');
  const now = await waitDuel(late, 'question', 0);
  assert.deepEqual([now.you.answered, now.you.deadline], [false, null]);
  reply(late, now);
  assert.equal((await late.ws.waitFor('error')).t, 'error', 'juega desde la siguiente');
  people.forEach((who, i) => { if (i !== 0 && i !== 5) reply(who, seen[i], false); });
  await waitDuel(people[3], 'reveal', 0); // sin esperar a quien acaba de llegar
  reply(late, await waitDuel(late, 'question', 1));
  await late.ws.waitFor('answer_ack');
  assert.equal(srv.online.joinDuel(room, seatFor(srv, late)), member, 'dos veces, el mismo sitio');
  assert.ok(sent.length && sent.every((view) => view.you === undefined && view.room.results.length === 0));
  for (const who of [...people.slice(0, 8), late]) assertNoTournamentLeaks(who.ws.messages);
  for (const view of sent) assertDuelMessage(view);
});

test('12 duelos a la vez con 25 personas: cada cual en el suyo y todos acaban', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), people = await Promise.all(Array.from({ length: 25 }, (_, i) => srv.guest(`Persona ${i + 1}`)));
  const list = tour.pick(3), groups = Array.from({ length: 12 }, (_, i) => people.slice(i * 2, i * 2 + 2));
  groups[11].push(people[24]);
  const rooms = groups.map((who) => tour.open(who, { questions: list, seconds: 60 }));
  await Promise.all(groups.map(async (who) => { for (let i = 0; i < 3; i++) await play(who, i, (n) => n !== 1); }));
  await until(() => rooms.every((room) => room.phase === 'finished'));
  assert.equal(tour.log.filter(([what]) => what === 'finished').length, 12);
  assert.equal(srv.online.rooms.size, 12, 'los cierra el torneo');
});

test('la cola de la Batalla rápida: quien está buscando rival y pasa a un duelo sale de ella, y no pierde el duelo', async (t) => {
  const srv = await setup(t, { timings: { matchmakingWaitMs: 200 } }), tour = fakeTournament(srv), [ana, leo, eva, ivo] = await Promise.all([1, 2, 3, 4].map(() => srv.person()));
  ana.ws.send({ t: 'queue_join' });
  await ana.ws.waitFor('queue');
  const room = tour.open([ana, leo], { seconds: 2000 });
  assert.equal(srv.online.matchmaking.statusOf(ana.key), null);
  for (const who of [eva, ivo]) who.ws.send({ t: 'queue_join' });
  await waitRoom(eva.ws, (r) => r.mode === 'quick');
  assert.equal(srv.online.seatOfKey(ana.key).room, room);
});

test('justo antes de sentar en una batalla se vuelve a mirar: quien ya tiene sitio se queda donde está', async (t) => {
  const srv = await setup(t, { timings: { matchmakingWaitMs: 150 } }), [ana, leo, eva] = await Promise.all([1, 2, 3].map(() => srv.person()));
  for (const who of [ana, leo, eva]) { who.ws.send({ t: 'queue_join' }); await who.ws.waitFor('queue'); }
  srv.services.tournaments.seats.set(ana.key, { room: { code: 'TORNE' }, member: {} }); // la han sentado en un torneo mientras buscaba
  const { room } = await waitRoom(leo.ws, (r) => r.mode === 'quick');
  assert.deepEqual(room.players.map((player) => player.userId).sort(), [leo.id, eva.id].sort());
  assert.equal((await ana.ws.waitFor('queue', { where: (msg) => msg.status === 'left' })).status, 'left');
  assert.equal(srv.online.seatOfKey(ana.key), null);
  srv.services.tournaments.seats.clear();
});

test('quien está en un torneo no puede sentarse en otro juego, y al revés se suelta la sala en espera', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const code = await privateRoom(ana);
  const room = tour.open([ana, leo], { seconds: 2000 });
  assert.equal(srv.online.rooms.has(code), false, 'la sala vacía se cierra');
  assert.equal(srv.online.seatOfKey(ana.key).room, room);
  for (const game of ['crosswordRooms', 'boardRooms', 'tableRooms']) {
    assert.throws(() => srv.services[game].releaseSeat(leo.key), (err) => err.code === 'already_in_room' && err.details.game === 'tournament' && err.details.code === 'TORNE', game);
  }
});

test('vuelve desde otro ordenador: el sitio del duelo cambia de identidad, y la conexión anterior se entera con duel_over', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [sol, leo] = [await srv.guest('Sol'), await srv.person()];
  const room = tour.open([sol, leo], { seconds: 2000 });
  reply(sol, await waitDuel(sol, 'question', 0));
  await sol.ws.waitFor('answer_ack');
  await cut(sol);
  const other = await srv.guest('Sol');
  assert.notEqual(other.key, sol.key);
  assert.equal(srv.online.rekeyDuel(sol.key, other.key), true);
  const { member } = srv.online.seatOfKey(other.key);
  srv.online.bind(room, member, connOf(srv, other));
  srv.online.sendSnapshot(room, member);
  assert.equal((await waitDuel(other, 'question', 0)).you.answered, true);
  assert.equal(srv.online.seatOfKey(sol.key), null);
  // con la conexión nueva, en un solo paso; y sin ella, la anterior se suelta: nadie se queda conectado para siempre
  const again = await srv.guest('Sol'), other2 = await srv.guest('Sol');
  assert.equal(srv.online.rekeyDuel(other.key, again.key, connOf(srv, again)), true);
  assert.deepEqual([member.conn, member.connected], [connOf(srv, again), true]);
  assert.equal((await other.ws.waitFor('room_closed')).reason, 'duel_over');
  await cut(other);
  assert.equal(member.connected, true, 'la que se ha cerrado ya no era la suya');
  assert.equal(srv.online.rekeyDuel(again.key, other2.key), true);
  assert.deepEqual([member.conn, member.connected], [null, false]);
  assert.equal((await again.ws.waitFor('room_closed')).reason, 'duel_over');
  // «Seguir aquí» en otra pestaña de la misma persona
  const third = await srv.back(leo);
  srv.online.bind(room, playerOf(room, leo), connOf(srv, third));
  assert.equal((await leo.ws.waitFor('room_closed')).reason, 'duel_over');
  assert.ok(!leo.ws.messages.some((msg) => msg.t === 'room_left'));
});

test('se va todo el mundo: el duelo acaba con opponents_left; se va uno: sigue', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo] = [await srv.person(), await srv.person()];
  const room = tour.open([ana, leo], { seconds: 2000 });
  await waitDuel(ana, 'question', 0);
  srv.online.leave(room, playerOf(room, leo), 'left');
  await sleep(50);
  assert.deepEqual([room.phase, tour.log.some(([what]) => what === 'finished')], ['question', false]);
  assert.equal((await leo.ws.waitFor('room_closed')).reason, 'duel_over');
  srv.online.forgetUser(ana.id);
  await until(() => tour.log.some(([what]) => what === 'finished'));
  assert.deepEqual(tour.log.filter(([what]) => what === 'finished'), [['finished', 'r1d1', 'opponents_left']]);
});

test('un gancho que falla no para el duelo', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv, { scored() { throw new Error('de prueba'); }, extra() { throw new Error('de prueba'); }, waits() { throw new Error('de prueba'); } });
  const [ana, leo] = [await srv.person(), await srv.person()], room = tour.open([ana, leo], { questions: tour.pick(1) });
  await play([ana, leo], 0);
  await until(() => room.phase === 'finished');
});

test('los mensajes to_ que aún no atiende nadie no rompen la conexión', async (t) => {
  const srv = await setup(t), ana = await srv.person();
  ana.ws.send({ t: C2S.session, rid: 'a' });
  const back = await ana.ws.waitFor(srv.ctx.gateway.hasHandler(C2S.session) ? 'to_session' : 'error');
  assert.equal(back.rid, 'a');
});

test('una sala privada, al lado de un duelo, sigue como siempre', async (t) => {
  const srv = await setup(t), tour = fakeTournament(srv), [ana, leo, eva, ivo] = await Promise.all([1, 2, 3, 4].map(() => srv.person()));
  tour.open([ana, leo], { seconds: 2000 });
  await privateRoom(eva, [ivo], { questionCount: 5, seconds: 10 });
  await readyAndStart(eva, [ivo]);
  const snapshot = await waitPhase(eva.ws, 'question', 0);
  answerRoom(eva.ws, snapshot);
  const { answeredCount, playerCount } = await ivo.ws.waitFor('answered');
  assert.deepEqual([answeredCount, playerCount], [1, 2]);
  assert.ok((await waitPhase(eva.ws, 'reveal', 0)).room.round.reveal, 'su corrección, la de siempre');
});
