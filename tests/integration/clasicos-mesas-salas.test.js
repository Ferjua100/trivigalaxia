// Clásicos · salas: crear, entrar, mirar, mandar, códigos y asientos entre todos los juegos, permisos, interruptor, invitaciones, gestos y cola
// (docs/CLASICOS.md §5.2, §6.1, §7 y §15). Con el juego de prueba y con La Última Carta.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { ALREADY_ELSEWHERE, C2S, LEVEL_TOO_LOW, LIMITS, S2C } from '../../shared/clasicos/online.js';
import { codeTaken } from '../../server/realtime/lib/shared-seats.js';
import { roomProblems } from '../clasicos-forma.js';
import { TEST_PACKS } from '../tablero-kit.js';
import { FAST, SLOW, ask, fails, last, ok, sleep, startTableServer, trivia, until } from '../mesas-kit.js';

let srv;
before(async () => { srv = await startTableServer({ packs: TEST_PACKS, crosswords: true, timings: { ...SLOW, lobbySeatMs: 300, inviteMs: 300, againMs: 100, queueMs: 150 } }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
const permission = (who, value) => { srv.db.prepare('UPDATE users SET online_permission = ? WHERE id = ?').run(value, who.id); srv.services.online.permissionChanged(who.id); };
const others = { game: 'cards', config: { calc: false } };

describe('la sala', () => {
  it('se crea con las opciones de siempre o con las que se digan; se cambian y se validan', async () => {
    const [ana, leo] = await srv.players(2), room = await ok(ana, C2S.create, { game: 'cards' });
    assert.deepEqual([room.phase, room.you, room.host, room.people.length, room.quick, room.state, room.final], ['lobby', { id: 'p1', seat: 0, host: true, calcLevel: room.you.calcLevel, muted: [], moment: {} }, 'p1', 1, false, null, null]);
    assert.deepEqual(roomProblems(room), []);
    assert.equal((await ok(leo, C2S.join, { code: room.code.toLowerCase() })).people.length, 2);
    await fails(leo, C2S.config, { patch: { calc: false } }, 'not_host');
    await fails(ana, C2S.config, { patch: { hand: 3 } }, 'validation');
    await fails(ana, C2S.config, { patch: 'x' }, 'validation');
    const changed = await ok(ana, C2S.config, { patch: { calc: false, hand: 5 } });
    assert.deepEqual([changed.config.calc, changed.config.hand, changed.you.calcLevel], [false, 5, null]);
    assert.equal((await until(leo, (m) => m.config.hand === 5)).seq, changed.seq);
    await fails(ana, C2S.create, { game: 'nada' }, 'validation');
    await fails(ana, C2S.create, { game: 'cards', config: { kinds: 'x' } }, 'validation');
  });
  it('sin gente no se empieza; con cálculo caben seis y sin él, ocho', async () => {
    const people = await srv.players(9), [ana, ...rest] = people, code = await srv.open(ana, [], others);
    await fails(ana, C2S.start, {}, 'not_enough_players');
    for (const who of rest.slice(0, 7)) await ok(who, C2S.join, { code });
    await fails(rest[7], C2S.join, { code }, 'room_full');
    const reply = await fails(ana, C2S.config, { patch: { calc: true } }, 'validation');
    assert.match(reply.message, /hasta 6 personas/);
    assert.equal(reply.details.field, 'calc');
    const watcher = await ok(rest[7], C2S.watch, { code });
    assert.deepEqual([watcher.you.seat, watcher.watching.length], [null, 1]);
    assert.deepEqual(roomProblems(watcher), []);
  });
  it('si se quita «Que se pueda mirar», quien solo miraba sale, con el motivo; quien juega sigue', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.open(ana, [leo], others);
    await ok(eva, C2S.watch, { code });
    const room = await ok(ana, C2S.config, { patch: { watch: false } });
    assert.deepEqual([room.watching, room.people.length], [[], 2]);
    assert.equal((await until(eva, () => true, { t: S2C.left })).reason, 'no_watch');
    assert.equal(srv.hub.tableOf(eva.id), null);
  });
  it('sin sitio para otra mesa, quien estaba esperando en una no la pierde', async () => {
    const [ana, leo] = await srv.players(2), code = await srv.open(ana, [leo], others), fakes = Array.from({ length: LIMITS.tables - srv.hub.rooms.size }, (_, i) => `falsa-${i}`);
    for (const id of fakes) srv.hub.rooms.set(id, { code: id, phase: 'lobby', members: new Map() });
    try {
      await fails(leo, C2S.create, others, 'tables_full');
      assert.deepEqual([...srv.room(code).members.values()].map((m) => m.userId), [ana.id, leo.id]);
      assert.equal(last(ana).people.length, 2);
    } finally { for (const id of fakes) srv.hub.rooms.delete(id); }
    assert.equal((await ok(leo, C2S.create, others)).people.length, 1);
  });
  it('sacar a alguien: no vuelve a entrar, ni a mirar; y salir', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.open(ana, [leo, eva], others);
    await fails(leo, C2S.kick, { id: 'p1' }, 'not_host');
    await fails(ana, C2S.kick, { id: 'p1' }, 'validation');
    await fails(ana, C2S.kick, { id: 'p9' }, 'not_found');
    const room = await ok(ana, C2S.kick, { id: 'p2' });
    assert.deepEqual(room.people.map((p) => [p.id, p.seat]), [['p1', 0], ['p3', 1]]);
    assert.equal(last(leo, S2C.left).reason, 'kicked');
    await fails(leo, C2S.join, { code }, 'banned');
    await fails(leo, C2S.watch, { code }, 'banned');
    assert.equal((await ok(ana, C2S.leave)).reason, 'left');
    assert.deepEqual([(await until(eva, (m) => m.host === 'p3')).people.length, last(eva).you.host], [1, true]);
    await ok(eva, C2S.leave);
    assert.ok(!srv.room(code));
    await fails(eva, C2S.leave, {}, 'not_in_room');
  });
  it('si a quien manda se le cae internet, manda ya otra persona; se le guarda el sitio y vuelve', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.open(ana, [leo, eva], others);
    await srv.drop(ana);
    const room = await until(leo, (m) => m.host === 'p2');
    assert.deepEqual([room.people[0].connected, room.people.length], [false, 3]);
    await srv.connect(ana);
    const back = await until(ana, (m) => m.code === code);
    assert.deepEqual([back.host, back.you.seat], ['p2', 0]);
    assert.equal(last(ana, S2C.session).table.code, code);
    await srv.drop(ana);
    assert.equal((await until(leo, (m) => m.people.length === 2, { timeout: 2000 })).you.seat, 0, 'a los 45 s se queda libre, y los sitios se juntan');
  });
  it('mi nivel: desde un curso menos, y nadie más se entera', async () => {
    const ana = await srv.player({ grade: 4 }), leo = await srv.player({ grade: 2 });
    await srv.open(ana, [leo], { game: 'cards', config: { calc: true } });
    assert.equal(last(ana).you.calcLevel, 4);
    const seen = last(leo).seq;
    assert.equal((await ok(ana, C2S.level, { level: 3 })).you.calcLevel, 3);
    assert.equal((await fails(ana, C2S.level, { level: 2 }, 'validation')).message, LEVEL_TOO_LOW);
    await fails(ana, C2S.level, { level: '5' }, 'validation');
    assert.equal(last(leo).seq, seen);
    assert.ok(!JSON.stringify(last(leo).people).includes('evel":3') && last(leo).people.every((p) => !('calcLevel' in p) && !('grade' in p)));
    await ok(ana, C2S.config, { patch: { calc: false } });
    await fails(ana, C2S.level, { level: 4 }, 'not_now');
  });
  it('entrar desde otro sitio se lleva el asiento', async () => {
    const [ana, leo] = await srv.players(2), code = await srv.open(ana, [leo], others), before = ana.ws;
    await srv.connect(ana);
    assert.equal(last(ana), undefined, 'con la otra abierta no se la quita sola');
    assert.equal((await ok(ana, C2S.session)).table.mine, false, 'y se le dice que el sitio lo lleva otra');
    assert.equal((await ok(ana, C2S.resume, { code })).you.seat, 0);
    assert.equal((await ok(ana, C2S.session)).table.mine, true);
    assert.deepEqual([before.messages.at(-1).t, before.messages.at(-1).reason], [S2C.left, 'elsewhere']);
    await fails(before, C2S.config, { patch: {} }, 'not_in_room');
    await fails(ana, C2S.resume, { code: 'ZZZZZ' }, 'not_in_room');
    before.ws.terminate();
    await sleep(20);
    assert.equal(last(leo).people[0].connected, true);
  });
  it('mirar: hasta diez, y solo si se deja', async () => {
    const [ana, leo, ...many] = await srv.players(13), code = await srv.open(ana, [leo], { game: 'raya' });
    for (const who of many.slice(0, 10)) await ok(who, C2S.watch, { code });
    await fails(many[10], C2S.watch, { code }, 'room_full');
    await fails(many[10], C2S.join, { code }, 'room_full');
    await fails(many[0], C2S.emote, { kind: 'emote', id: '👍' }, 'not_now');
    await ok(many[0], C2S.leave);
    await ok(ana, C2S.config, { patch: { watch: false } });
    await fails(many[0], C2S.watch, { code }, 'game_in_progress');
  });
});

describe('entre todos los juegos', () => {
  it('un código no se repite en ningún juego', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.open(ana, [], others);
    const quiz = await trivia(leo, 'room_create', { mode: 'private' }), board = await ask(eva, 'bd_room_create');
    for (const c of [code, quiz.room.code, board.room.code]) assert.equal(codeTaken(srv.ctx, c), true);
    assert.equal(codeTaken(srv.ctx, 'ZZZZZ'), false);
  });
  it('en espera en un sitio, sentarse en otro lo suelta: en los dos sentidos', async () => {
    const [ana] = await srv.players(1);
    const code = await srv.open(ana, [], others);
    const board = await ask(ana, 'bd_room_create');
    assert.ok(!srv.room(code));
    assert.equal(last(ana, S2C.left).reason, 'left');
    const again = await srv.open(ana, [], others);
    assert.equal(srv.services.boardRooms.rooms.has(board.room.code), false);
    const quiz = await trivia(ana, 'room_create', { mode: 'private' });
    assert.ok(!srv.room(again));
    await srv.open(ana, [], others);
    assert.equal(srv.services.online.rooms.has(quiz.room.code), false);
    const third = await srv.open(ana, [], others), cross = await ask(ana, 'cw_room_create', { mode: 'duo', level: 1 });
    assert.equal(cross.t === 'error' ? cross : undefined, undefined);
    assert.ok(!srv.room(third) && srv.services.crosswordRooms.seats.has(`u${ana.id}`));
    await srv.open(ana, [], others);
    assert.equal(srv.services.crosswordRooms.seats.has(`u${ana.id}`), false);
    await ok(ana, C2S.queue, { game: 'cards', variants: ['classic'] });
    await trivia(ana, 'room_create', { mode: 'private' });
    assert.equal(last(ana, S2C.queue).state, 'out');
  });
  it('jugando, no se entra en ningún otro juego; con una pestaña antigua no se dice dónde está', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.play(ana, [leo], others);
    const mine = await srv.open(eva, [], others);
    for (const [t, data] of [[C2S.create, { game: 'raya' }], [C2S.join, { code: mine }], [C2S.queue, { game: 'cards' }], ['bd_room_create', {}], ['cw_room_create', { mode: 'duo', level: 1 }], ['room_create', { mode: 'private' }], ['queue_join', {}]]) {
      const reply = await fails(ana, t, data, 'already_in_room');
      assert.deepEqual(reply.details, { code, game: 'classics' }, t);
    }
    const old = { id: ana.id, client: ana.client };
    await srv.connect(old, { mesas: '' });
    await fails(old, C2S.create, { game: 'raya' }, 'client_outdated');
    for (const who of [old, ana]) {
      const reply = await fails(who, 'bd_room_create', {}, 'already_in_room');
      assert.deepEqual([reply.details, reply.message], [undefined, ALREADY_ELSEWHERE]);
    }
    assert.equal(srv.hub.tableOf(ana.id).code, code);
    // y al revés: jugando a otra cosa, aquí tampoco se entra
    const [bea, gus] = await srv.players(2), { room } = await trivia(bea, 'room_create', { mode: 'private' });
    await trivia(gus, 'room_join', { code: room.code });
    const quiz = srv.services.online.rooms.get(room.code), { phase } = quiz;
    quiz.phase = 'question';
    await fails(bea, C2S.create, { game: 'raya' }, 'already_in_room');
    quiz.phase = phase;
  });
  it('mirar también es estar en un sitio, pero no impide irse a otro', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.play(ana, [leo], others);
    await ok(eva, C2S.watch, { code });
    assert.equal(last(ana).watching.length, 1);
    await ok(eva, C2S.create, { game: 'raya' });
    assert.equal((await until(ana, (m) => !m.watching.length)).phase, 'playing');
  });
  it('GET /api/online/rooms/:code dice que es una mesa; a una pestaña antigua, que recargue', async () => {
    const [ana] = await srv.players(1), code = await srv.open(ana, [], others), url = `/api/online/rooms/${code}?juegos=1&tablero=1`;
    const { status, body } = await ana.client.get(`${url}&mesas=1`);
    assert.equal(status, 200);
    assert.deepEqual(body.room, { code, game: 'cards', hub: 'tables', phase: 'lobby', seats: 1, max: 8, watch: true, name: ana.user.username });
    const old = await ana.client.get(url);
    assert.deepEqual([old.status, old.body.error.code], [409, 'client_outdated']);
    assert.equal((await ana.client.get('/api/online/rooms/ZZZZZ?juegos=1&tablero=1&mesas=1')).status, 404);
  });
  it('códigos equivocados: el mismo contador que en las otras salas', async () => {
    const other = await startTableServer({ rateLimits: true });
    try {
      const [a, b, c, d] = await other.players(4);
      for (const who of [a, b]) for (let i = 0; i < 20; i++) await fails(who, C2S.join, { code: 'ZZZZZ' }, 'room_not_found');
      await fails(a, C2S.join, { code: 'ZZZZZ' }, 'rate_limited');
      for (let i = 0; i < 10; i++) await fails(c, 'bd_room_join', { code: 'ZZZZZ' }, 'room_not_found');
      for (let i = 0; i < 10; i++) await fails(d, C2S.watch, { code: 'ZZZZZ' }, 'room_not_found');
      await fails(d, C2S.join, { code: 'ZZZZZ' }, 'rate_limited');
    } finally { await other.close(); }
  });
});

describe('permisos', () => {
  it('una pestaña antigua y un invitado no entran', async () => {
    const [ana] = await srv.players(1), code = await srv.open(ana, [], others), leo = await srv.registerUser();
    await srv.connect(leo, { mesas: '' });
    for (const [t, data] of [[C2S.join, { code }], [C2S.session, {}], [C2S.queue, { game: 'cards' }]]) assert.match((await fails(leo, t, data, 'client_outdated')).message, /Recarga/);
    const guest = { ws: await srv.connectWs({ guest: true, query: { mesas: '1' } }) };
    await guest.ws.waitFor('hello');
    assert.equal((await ask(guest, C2S.join, { code })).t, 'error');
    assert.equal(srv.hub.seats.size > 0 && srv.room(code).members.size, 1);
  });
  it('solo con código: sin cola. Sin permiso: nada, y si estaba jugando, sale en el acto', async () => {
    const [ana, leo] = await srv.players(2);
    permission(ana, 'private');
    await fails(ana, C2S.queue, { game: 'cards' }, 'online_private_only');
    await srv.play(ana, [leo], others);
    permission(ana, 'off');
    assert.equal(last(ana, S2C.left)?.reason ?? (await ana.ws.waitFor(S2C.left)).reason, 'not_allowed');
    assert.equal((await until(leo, (m) => m.phase === 'finished')).final.reason, 'alone');
    await fails(ana, C2S.create, { game: 'raya' }, 'online_off');
    assert.equal(srv.hub.tableOf(ana.id), null);
  });
  it('el profe lo apaga: fuera la cola y las salas en espera; lo que se está jugando, se acaba', async () => {
    const other = await startTableServer({ timings: SLOW });
    try {
      const [ana, leo, eva, gus] = await other.players(4);
      await other.play(ana, [leo], { game: 'raya', starter: 0 });
      await other.open(eva, [], others);
      await ok(gus, C2S.queue, { game: 'cards' });
      other.services.control.update(null, { modes: { classics: false } });
      assert.equal((await eva.ws.waitFor(S2C.left)).reason, 'mode_off');
      assert.deepEqual([(await until(gus, (m) => m.state === 'out', { t: S2C.queue })).reason, other.hub.rooms.size], ['mode_off', 1]);
      await fails(eva, C2S.create, { game: 'raya' }, 'locked');
      await ok(leo, C2S.act, { move: { type: 'resign' } });
      assert.equal((await until(ana, (m) => m.phase === 'finished')).final.winners[0], 0);
      await fails(ana, C2S.again, { yes: true }, 'locked');
    } finally { await other.close(); }
  });
});

describe('invitar', () => {
  it('a un amigo conectado y con la pestaña nueva; entra, o dice que no, o caduca', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.open(ana, [], others);
    await fails(ana, C2S.invite, { userId: leo.id }, 'not_friends');
    srv.befriend(ana, leo); srv.befriend(ana, eva);
    const sent = await ok(ana, C2S.invite, { userId: leo.id }), { invite } = await leo.ws.waitFor(S2C.invite);
    assert.deepEqual([invite.id, invite.code, invite.game, invite.from.id], [sent.id, code, 'cards', ana.id]);
    assert.equal((await ok(leo, C2S.session)).invites.length, 1);
    assert.equal((await ok(leo, C2S.inviteReply, { id: invite.id, accept: true })).you.seat, 1);
    assert.equal((await ana.ws.waitFor(S2C.inviteResult)).accepted, true);
    await fails(ana, C2S.invite, { userId: leo.id }, 'already_in_room');
    await ok(ana, C2S.kick, { id: 'p2' });
    assert.match((await fails(ana, C2S.invite, { userId: leo.id }, 'banned')).message, new RegExp(`${leo.username} no puede volver a entrar`), 'a quien se ha sacado no se le avisa: luego no podría pasar');
    await srv.drop(eva);
    await fails(ana, C2S.invite, { userId: eva.id }, 'friend_offline');
    await srv.connect(eva, { mesas: '' });
    assert.match((await fails(ana, C2S.invite, { userId: eva.id }, 'friend_unavailable')).message, /recargue/);
    await srv.drop(eva); await srv.connect(eva);
    const late = await ok(ana, C2S.invite, { userId: eva.id });
    await sleep(350);
    await fails(eva, C2S.inviteReply, { id: late.id, accept: true }, 'invite_expired');
    const no = await ok(ana, C2S.invite, { userId: eva.id });
    eva.ws.send({ t: C2S.inviteReply, id: no.id, accept: false });
    assert.equal((await ana.ws.waitFor(S2C.inviteResult)).accepted, false);
    assert.equal(srv.hub.invites.size(), 0);
  });
});

describe('gestos', () => {
  it('llegan a la mesa, menos a quien ha silenciado a esa persona', async () => {
    const [ana, leo, eva] = await srv.players(3);
    await srv.open(ana, [leo, eva], others);
    assert.deepEqual((({ from, kind, id }) => ({ from, kind, id }))(await ok(ana, C2S.emote, { kind: 'emote', id: '🎉' })), { from: 'p1', kind: 'emote', id: '🎉' });
    assert.equal((await leo.ws.waitFor(S2C.emote)).id, '🎉');
    assert.equal((await ok(leo, C2S.mute, { id: 'p1', on: true })).ok, true);
    await eva.ws.waitFor(S2C.emote);
    await ok(ana, C2S.emote, { kind: 'phrase', id: '¡Suerte!' });
    assert.equal((await eva.ws.waitFor(S2C.emote)).id, '¡Suerte!');
    assert.equal(last(leo, S2C.emote).id, '🎉');
    await fails(ana, C2S.emote, { kind: 'phrase', id: '¡Eh, tú!' }, 'validation');
    await fails(leo, C2S.mute, { id: 'p2', on: true }, 'validation');
  });
  it('salir y volver a entrar no quita el silencio; y la pantalla sabe a quién tiene en silencio', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.open(ana, [leo, eva], others);
    await ok(ana, C2S.mute, { id: 'p2', on: true });
    await ok(leo, C2S.leave); await ok(leo, C2S.join, { code });
    const id = last(leo).you.id, seen = await until(ana, (m) => m.people.some((p) => p.id === id));
    assert.notEqual(id, 'p2'); assert.deepEqual([seen.you.muted, last(eva).you.muted, last(leo).you.muted], [[id], [], []]);
    await ok(leo, C2S.emote, { kind: 'emote', id: '🎉' }); await eva.ws.waitFor(S2C.emote);
    assert.equal(last(ana, S2C.emote), undefined);
    await ok(ana, C2S.mute, { id, on: false }); await ok(leo, C2S.emote, { kind: 'phrase', id: '¡Suerte!' });
    assert.equal((await until(ana, () => true, { t: S2C.emote })).id, '¡Suerte!');
  });
});

describe('la partida rápida', () => {
  const search = (who, variants) => ok(who, C2S.queue, { game: 'cards', variants });
  const started = (who) => until(who, (m) => m.quick && m.phase === 'playing', { timeout: 2000 });
  it('con cuatro, al momento; la quinta se queda esperando y ve cuánta gente hay', async () => {
    const people = await srv.players(5), [ana, leo, eva, gus, bea] = people;
    assert.deepEqual((await search(ana, ['classic', 'calc'])).waiting, { classic: 0, calc: 0 });
    assert.deepEqual((await search(leo, ['classic'])).waiting, { classic: 1, calc: 1 });
    assert.equal((await until(ana, (m) => m.waiting?.classic === 1, { t: S2C.queue })).state, 'searching');
    await search(eva, ['calc', 'classic']);
    const before = Date.now();
    await search(gus, undefined);
    const room = await started(gus);
    assert.ok(Date.now() - before < 140);
    assert.deepEqual([room.people.length, room.config.calc, room.config.watch, room.phase], [4, false, false, 'playing']);
    assert.deepEqual(roomProblems(room), []);
    await search(bea);
    await sleep(200);
    assert.equal(last(bea), undefined);
    await fails(bea, C2S.join, { code: room.code }, 'room_not_found');
    assert.equal((await bea.client.get(`/api/online/rooms/${room.code}?juegos=1&mesas=1`)).status, 404);
    assert.equal((await ok(bea, C2S.queueLeave)).state, 'out');
    for (const who of people.slice(0, 4)) await ok(who, C2S.leave);
  });
  it('con dos o tres, a los pocos segundos; si alguien lo deja, vuelve a esperar', async () => {
    const [ana, leo, eva] = await srv.players(3);
    await search(ana, ['calc']); await search(leo, ['calc']);
    await ok(leo, C2S.queueLeave);
    await sleep(200);
    assert.equal(last(ana), undefined);
    await search(leo, ['calc']); await search(eva);
    const room = await started(eva);
    assert.deepEqual([room.people.length, room.config.calc], [3, true]);
    for (const who of [ana, leo, eva]) await ok(who, C2S.leave);
  });
  it('gustos distintos no se juntan, y se puede cambiar de idea sin perder el puesto', async () => {
    const [ana, leo] = await srv.players(2), first = await search(ana, ['classic']);
    await search(leo, ['calc']);
    await sleep(200);
    assert.equal(last(leo), undefined);
    assert.deepEqual(last(leo, S2C.queue).waiting, { classic: 1, calc: 0 });
    const changed = await search(ana, ['classic', 'calc']);
    assert.equal(changed.since, first.since);
    assert.equal((await started(ana)).config.calc, true);
    for (const who of [ana, leo]) await ok(who, C2S.leave);
  });
  it('quien cierra la pestaña o se sienta en otro sitio no cuenta; dos colas a la vez, tampoco', async () => {
    const [ana, leo, eva] = await srv.players(3);
    await search(ana); await srv.drop(ana);
    await search(leo); await srv.open(leo, [], others);
    await search(eva);
    await sleep(200);
    assert.equal(last(eva), undefined);
    await trivia(eva, 'queue_join', {}, 'queue');
    assert.equal(last(eva, S2C.queue).state, 'out');
    await search(eva);
    assert.equal(srv.services.online.matchmaking.statusOf?.(`u${eva.id}`) ?? null, null);
    await fails(eva, C2S.queue, { game: 'cards', variants: ['nada'] }, 'validation');
    await fails(eva, C2S.queue, { game: 'cards', variants: [] }, 'validation');
    await ok(eva, C2S.queueLeave);
    assert.equal(srv.hub.queue.size(), 0);
  });
});

describe('se recogen solas', () => {
  it('30 min en espera sin tocar nada, y 10 después de acabar', async () => {
    const other = await startTableServer({ timings: { ...FAST, finishedMs: 150 } });
    try {
      const [ana, leo, eva] = await other.players(3), idle = await other.open(eva, [], others), code = await other.play(ana, [leo], { game: 'raya' });
      other.hub.setTimings({ lobbyIdleMs: 20 });
      await sleep(30); other.hub.sweep();
      assert.equal((await eva.ws.waitFor(S2C.left)).reason, 'idle');
      assert.deepEqual([other.room(idle), Boolean(other.room(code))], [undefined, true]);
      await ok(ana, C2S.act, { move: { type: 'resign' } });
      await until(ana, (m) => m.phase === 'finished');
      assert.equal((await ana.ws.waitFor(S2C.left)).reason, 'idle');
      assert.deepEqual(other.hub.stats().rooms, 0);
    } finally { await other.close(); }
  });
});
