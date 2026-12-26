// Modo torneo: crear, entrar, quién manda, la espera, las invitaciones, los interruptores y los límites (docs/TORNEO.md §5.3, §8.1, §8.5 y §8.6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, classroom, fails, last, sleep, until } from '../torneo-aula.js';
import { peopleOf, startTournamentServer } from '../torneo-kit.js';
import { C2S, HOST_DOES, LIMITS, S2C } from '../../shared/torneo/online.js';

const CONFIG = { packIds: ['alfa', 'beta'] };

test('crear: en clase, solo cuentas de profe, que son la pizarra; con amigos, cualquier cuenta, que juega', async (t) => {
  const { srv, host, tour } = await classroom(t, { people: 0, start: false, config: { title: ' 4.º  B ' } }), { person, guest } = peopleOf(srv);
  const mine = last(host);
  assert.deepEqual([mine.tour.title, mine.tour.phase, mine.you.role, mine.you.id, mine.tour.hostId, mine.you.host.batches], ['4.º B', 'lobby', 'host', null, null, tour().capacity.batches]);
  assert.equal(last(host, S2C.people).people.length, 0, 'quien enseña no está en la lista');
  const kid = await person(), vega = await guest();
  await fails(kid, C2S.create, { kind: 'class', config: CONFIG }, 'teacher_required');
  await fails(vega, C2S.create, { kind: 'friends', config: CONFIG }, 'unauthorized');
  await fails(kid, C2S.create, { kind: 'friends', config: { ...CONFIG, pace: 'sesion' } }, 'validation');
  await fails(kid, C2S.create, { kind: 'friends', config: { packIds: ['no-existe'] } }, 'validation');
  const pals = await ask(kid, C2S.create, { kind: 'friends', config: CONFIG });
  assert.deepEqual([pals.you.role, pals.you.id, pals.tour.hostId, pals.tour.host, pals.you.host], ['player', 't1', 't1', null, null]);
  assert.equal(last(kid, S2C.people).people[0].userId, kid.id, 'con amigos viaja la cuenta');
  await fails(vega, C2S.join, { code: pals.tour.code, name: 'Vega' }, 'guests_not_allowed');
});

test('entrar: por su código, con nombre sin repetir y sin palabrotas; llena, cerrada, y lo que dice «unirse» de cada una', async (t) => {
  const { srv, host, code, kids } = await classroom(t, { people: 2, guests: 1, start: false }), { guest, person } = peopleOf(srv);
  const info = async (query = 'juegos=1&tablero=1&torneo=1') => (await srv.client().get(`/api/online/rooms/${code}?${query}`)).body;
  assert.deepEqual((await info()).room, { game: 'tournament', code, mode: 'tournament', kind: 'class', phase: 'lobby', title: 'En clase', hostName: host.username, players: 2, maxPlayers: 40, guestsAllowed: true, joinable: true, reason: null });
  assert.equal((await srv.client().get(`/api/online/rooms/${code}?juegos=1&tablero=1`)).body.error?.code, 'client_outdated');
  const one = await guest('Otro');
  await fails(one, C2S.join, { code: 'ZZZZZ', name: 'Otro' }, 'room_not_found');
  await fails(one, C2S.join, { code, name: 'INVI0' }, 'name_taken');
  await fails(one, C2S.join, { code, name: kids[1].username }, 'name_taken');
  await fails(one, C2S.join, { code, name: 'puta' }, 'bad_name');
  await fails(one, C2S.join, { code }, 'validation');
  await ask(host, C2S.host, { do: 'lock', on: true });
  await fails(one, C2S.join, { code, name: 'Otro' }, 'room_locked');
  assert.equal((await info()).room.reason, 'locked');
  await ask(host, C2S.host, { do: 'lock', on: false });
  assert.equal((await ask(one, C2S.join, { code, name: 'Otro' })).you.id, 't3');
  // una cuenta que se llama como un invitado: el invitado pasa a ser «(2)»
  const twin = await person({ username: 'OtroMas' });
  await ask(one, C2S.leave);
  await ask(one, C2S.join, { code, name: 'otromas' });
  await ask(twin, C2S.join, { code });
  await until(() => last(host, S2C.people).people.map(({ name }) => name).join().endsWith('otromas (2),OtroMas'), 'cambia el nombre del invitado');
});

test('una persona, un sitio: entrar en un torneo suelta lo que esperaba en otro juego, y al revés; empezado, no se puede', async (t) => {
  const { srv, kids: [ana], code, tour, start } = await classroom(t, { people: 5, start: false }), { person } = peopleOf(srv), bea = await person();
  bea.ws.send({ t: 'room_create', mode: 'private', config: { packIds: ['alfa'] } });
  const old = (await bea.ws.waitFor('room')).room.code;
  await ask(bea, C2S.join, { code });
  assert.equal(srv.online.rooms.has(old), false, 'la sala privada que esperaba se queda sin nadie');
  ana.ws.send({ t: 'room_create', mode: 'private', config: { packIds: ['alfa'] } });
  await ana.ws.waitFor('room');
  assert.equal(srv.tournaments.seats.has(ana.key), false);
  assert.equal(last(ana, S2C.left).reason, 'left');
  assert.equal(tour().people.has('t1'), false, 'en la espera se borra la ficha');
  await start();
  bea.ws.send({ t: 'room_create', rid: 'x', mode: 'private', config: { packIds: ['alfa'] } });
  const no = await until(() => bea.ws.messages.find((msg) => msg.rid === 'x'));
  assert.deepEqual([no.code, no.details], ['already_in_room', { code, game: 'tournament' }]);
  const mine = (await bea.client.get('/api/online?torneo=1')).body;
  assert.equal((await bea.client.get('/api/online')).body.room, null, 'una pestaña de antes no sabe ir a un torneo');
  assert.equal(mine.room?.code ?? mine.current?.code, code, JSON.stringify(mine).slice(0, 400));
});

test('la espera: quien manda configura, saludos por su número, y nada de eso con el torneo empezado', async (t) => {
  const { host, kids: [ana], tour, start } = await classroom(t, { people: 4, start: false });
  await fails(ana, C2S.config, { config: { pace: 'corto' } }, 'not_host');
  await fails(ana, C2S.start, {}, 'not_host');
  await fails(ana, C2S.host, { do: 'pause' }, 'not_host');
  await fails(host, C2S.config, { config: { raro: 1 } }, 'validation');
  await fails(host, C2S.config, { config: { title: 'puta' } }, 'validation');
  const got = await ask(host, C2S.config, { config: { pace: 'corto', title: '4.º A' } });
  assert.deepEqual([got.tour.config.pace, got.tour.config.questions, got.tour.title], ['corto', 3, '4.º A']);
  assert.ok(got.tour.minutes < 10);
  assert.equal((await ask(ana, C2S.hello, { i: 2 })).t, S2C.ok);
  await until(() => last(host, S2C.people).people[0].hello === 2, 'llega el saludo');
  await fails(ana, C2S.hello, { i: 6 }, 'validation');
  await fails(host, C2S.hello, { i: 1 }, 'wrong_phase');
  await start();
  for (const [type, data] of [[C2S.config, { config: {} }], [C2S.start, {}], [C2S.private, {}], [C2S.again, {}]]) await fails(host, type, data, 'wrong_phase');
  await fails(ana, C2S.hello, { i: 1 }, 'wrong_phase');
  assert.equal(tour().phase !== 'lobby', true);
});

test('con menos de cuatro no empieza; con amigos, dos o tres pueden pasar a una sala privada', async (t) => {
  const { srv, host, kids, code } = await classroom(t, { people: 3, kind: 'friends', start: false });
  await fails(host, C2S.start, {}, 'not_enough_players');
  await fails(kids[1], C2S.private, {}, 'not_host');
  host.ws.send({ t: C2S.private });
  const seen = await Promise.all(kids.map((kid) => kid.ws.waitFor(S2C.closed)));
  const { next } = seen[0];
  assert.deepEqual(seen.map((msg) => [msg.reason, msg.next.code]), seen.map(() => ['private', next.code]));
  assert.equal(srv.tournaments.rooms.has(code), false);
  const room = srv.online.rooms.get(next.code);
  assert.deepEqual([room.mode, room.config.packIds], ['private', ['alfa', 'beta']]);
  assert.equal(srv.online.seatOfKey(host.key).room, room);
});

test('con amigos, quien manda solo cierra la puerta, saca y acaba; si se va, manda quien más tiempo lleva', async (t) => {
  const { srv, host, kids: [, bea, cai, dan], tour, start } = await classroom(t, { people: 5, kind: 'friends', start: false });
  for (const what of HOST_DOES.class.filter((id) => !HOST_DOES.friends.includes(id))) await fails(host, C2S.host, { do: what, on: true, at: null }, 'not_host');
  await fails(host, C2S.host, { do: 'kick', who: 't1' }, 'validation');
  await fails(host, C2S.host, { do: 'kick', who: 't99' }, 'not_found');
  await ask(host, C2S.host, { do: 'kick', who: dan.t });
  assert.equal((await dan.ws.waitFor(S2C.kicked)).code, tour().code);
  await fails(dan, C2S.join, { code: tour().code }, 'banned');
  await ask(host, C2S.leave);
  assert.equal(tour().hostId, bea.t);
  await until(() => last(cai).tour.hostId === bea.t, 'lo ven los demás');
  await start().catch(() => {});                                       // `host` ya no está
  await fails(bea, C2S.start, {}, 'not_enough_players');
  assert.equal(srv.tournaments.stats().rooms, 1);
});

test('en clase, si se va quien enseña en la espera, se cierra; si la saca, no vuelve ni con ese nombre', async (t) => {
  const { srv, host, kids: [vega, ana], code } = await classroom(t, { people: 2, guests: 1, start: false }), { guest } = peopleOf(srv);
  await ask(host, C2S.host, { do: 'kick', who: vega.t });
  await vega.ws.waitFor(S2C.kicked);
  await fails(vega, C2S.join, { code, name: 'Otra' }, 'banned');
  await fails(await guest('Invi0'), C2S.join, { code, name: 'invi0' }, 'banned');
  await ask(host, C2S.leave);
  assert.equal((await ana.ws.waitFor(S2C.closed)).reason, 'host_left');
  assert.deepEqual([srv.tournaments.rooms.size, srv.tournaments.seats.size], [0, 0]);
});

test('invitar: solo a amigos conectados con el juego al día; aceptar sienta, y al empezar se retiran', async (t) => {
  const { srv, host, code, start, tour } = await classroom(t, { people: 4, kind: 'friends', start: false }), { person } = peopleOf(srv);
  const pal = await person(), stranger = await person(), old = await person({ query: { torneo: undefined } }), { friends } = srv.services;
  for (const other of [pal, old]) { friends.request(host.id, other.username); friends.accept(other.id, host.id); }
  await fails(host, C2S.invite, { userId: stranger.id }, 'not_friends');
  await fails(host, C2S.invite, { userId: old.id }, 'friend_unavailable');
  const sent = await ask(host, C2S.invite, { userId: pal.id });
  assert.equal(sent.t, S2C.inviteSent);
  const { invite } = await pal.ws.waitFor(S2C.invite);
  assert.deepEqual([invite.code, invite.game, invite.from.username, Object.keys(invite.from).sort()], [code, 'tournament', host.username, ['avatar', 'id', 'username']]);
  assert.deepEqual((await ask(pal, C2S.session)).invites.map(({ id }) => id), [invite.id]);
  await fails(stranger, C2S.inviteReply, { inviteId: invite.id, accept: true }, 'invite_expired');
  assert.equal((await ask(pal, C2S.inviteReply, { inviteId: invite.id, accept: true })).tour.code, code);
  assert.equal((await host.ws.waitFor(S2C.inviteResult)).accepted, true);
  await ask(pal, C2S.leave);
  await ask(host, C2S.invite, { userId: pal.id });
  await start();
  assert.equal((await pal.ws.waitFor(S2C.inviteClosed)).reason, 'gone');
  assert.equal(tour().people.size, 4);
});

test('el interruptor cierra los que esperan con amigos y no toca los de clase ni los empezados; quitar el permiso saca', async (t) => {
  const pals = await classroom(t, { people: 4, kind: 'friends', start: false }), { srv } = pals;
  const lesson = await classroom(t, { people: 4, start: false, srv }), going = await classroom(t, { people: 4, kind: 'friends', srv });
  srv.services.control.update(null, { modes: { tournament: false } });
  assert.equal((await pals.host.ws.waitFor(S2C.closed)).reason, 'mode_off');
  assert.ok(lesson.tour() && going.tour());
  const { person } = peopleOf(srv), kid = await person();
  assert.deepEqual([kid.ws.messages.some((msg) => msg.t === S2C.session), (await ask(kid, C2S.session)).on], [false, false]);
  await fails(kid, C2S.create, { kind: 'friends', config: CONFIG }, 'locked');
  const out = lesson.kids[0];
  srv.services.users.setOnlinePermission?.(out.id, 'off') ?? srv.services.users.update?.(out.id, { onlinePermission: 'off' });
  srv.services.online.permissionChanged(out.id);
  assert.equal((await out.ws.waitFor(S2C.left)).reason, 'not_allowed');
  assert.equal(lesson.tour().people.has('t1'), false);
});

test('una pestaña de antes no juega: client_outdated a todo, y no se entera de nada', async (t) => {
  const { srv, code } = await classroom(t, { people: 0, start: false }), old = await peopleOf(srv).person({ query: { torneo: undefined } });
  for (const [type, data] of [[C2S.session, {}], [C2S.join, { code }], [C2S.create, { kind: 'friends', config: CONFIG }], [C2S.resume, {}]]) await fails(old, type, data, 'client_outdated');
});

test('límites: torneos a la vez, creaciones y códigos seguidos', async (t) => {
  const srv = await startTournamentServer({ rateLimits: true });
  t.after(() => srv.close());
  const { tournaments: hub } = srv, kid = await srv.person();
  for (let i = 0; i < LIMITS.tournaments; i++) hub.rooms.set(`X${i}`, { phase: 'lobby', kind: 'class', people: new Map(), timers: new Set(), closed: true });
  await fails(kid, C2S.create, { kind: 'friends', config: CONFIG }, 'tournaments_busy');
  hub.rooms.clear();
  for (let i = 1; i < LIMITS.createPerMin; i++) await ask(kid, C2S.create, { kind: 'friends', config: CONFIG });
  await fails(kid, C2S.create, { kind: 'friends', config: CONFIG }, 'rate_limited');
  assert.equal(hub.rooms.size, 1, 'crear otro suelta el anterior');
  for (let i = 0; i < LIMITS.joinPerMin; i++) await fails(kid, C2S.join, { code: 'ZZZZZ' }, 'room_not_found');
  await fails(kid, C2S.join, { code: 'ZZZZZ' }, 'rate_limited');
});

test('la espera se cierra sola: sin nadie conectado a los 3 min, y parada a los 30', async (t) => {
  const { srv, host, kids: [ana], code } = await classroom(t, { people: 1, start: false });
  const at = srv.tournaments.rooms.get(code);
  at.activityAt -= srv.tournaments.timings.lobbyIdleMs + 1000;
  assert.equal((await ana.ws.waitFor(S2C.closed, 9000)).reason, 'idle');
  const other = await ask(host, C2S.create, { kind: 'class', config: CONFIG });
  host.ws.ws.terminate();
  await until(() => !srv.tournaments.rooms.has(other.tour.code), 'se cierra', 9000);
  await sleep(1);
});
