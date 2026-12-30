// «El Gran Viaje» en línea: salas, códigos y asientos entre los tres juegos, permisos, interruptor del profe, invitaciones, elección de
// mapa, premios con sus topes e historial (docs/TABLERO-ONLINE.md §4, §6 y §9).
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { ECONOMY } from '../../shared/constants.js';
import { BOARD_PRIZES } from '../../shared/tablero/online.js';
import { specFor } from '../../server/realtime/board-lib/round.js';
import { act, ask, configOf, fails, FAST, inspectAll, last, ok, onTurn, openRoom, PACKS, rig, robot, sleep, SLOW, startBoardServer, startMatch, TEST_PACKS, until } from '../tablero-kit.js';
import { correctAnswerFor, startTestServer } from '../helpers.js';

let srv;
before(async () => { srv = await startBoardServer({ timings: SLOW }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
const control = (patch) => srv.services.control.update(null, patch);
const permission = (who, value) => { srv.db.prepare('UPDATE users SET online_permission = ? WHERE id = ?').run(value, who.id); srv.services.online.permissionChanged(who.id); };
const coinsOf = (who) => srv.services.users.getWallet(who.id).coins;

describe('la sala', () => {
  it('sin decir nada, sale una propuesta lista para empezar; se configura y se valida', async () => {
    const [ana, leo] = await srv.players(2);
    const { room, you } = await ok(ana, 'bd_room_create');
    assert.equal(room.config.packs.length, room.config.emblems);
    assert.equal(new Set(room.config.packs).size, room.config.emblems);
    assert.deepEqual([room.phase, you.isHost, room.maxPlayers], ['lobby', true, 6]);
    assert.equal(room.packs.length, room.config.emblems);
    await ok(leo, 'bd_room_join', { code: room.code.toLowerCase() });
    await fails(leo, 'bd_room_config', { config: { clock: 20 } }, 'not_host');
    assert.equal((await ok(ana, 'bd_room_config', { config: { ...configOf(4), clock: 20, minis: false } })).room.config.minis, false);
    for (const config of [{ emblems: 5 }, { packs: ['uno', 'uno', 'dos', 'tres'] }, { packs: ['uno'] }, { clock: 7 }, { map: { modo: 'fijo' } }, { surprise: 'sí' }, { packs: ['uno', 'dos', 'tres', 'noexiste'] }]) await fails(ana, 'bd_room_config', { config }, 'validation');
    await fails(ana, 'bd_room_config', { config: { packs: ['uno', 'dos', 'tres', 'caro'] } }, 'locked');
    await fails(leo, 'bd_room_create', { config: { emblems: 3, packs: ['uno', 'dos', 'caro'] } }, 'locked');
    assert.equal(last(ana).room.config.clock, 20, 'lo que no vale no cambia nada');
  });
  it('cada uno cambia su dificultad y nadie más se entera; hasta Difícil', async () => {
    const [ana, leo] = await srv.players(2, { grade: 6 });
    await openRoom(ana, [leo]);
    assert.deepEqual([last(leo).you.difficulty, last(leo).you.difficulties], [3, [1, 2, 3]]);
    assert.equal((await ok(leo, 'bd_difficulty', { difficulty: 1 })).you.difficulty, 1);
    await fails(leo, 'bd_difficulty', { difficulty: 4 }, 'validation');
    assert.equal(last(ana).you.difficulty, 3);
    assert.ok(!JSON.stringify(last(ana).room.players).includes('difficulty'));
  });
  it('códigos que no son, sala llena, sacar a alguien, y el mando pasa a otro', async () => {
    const people = await srv.players(7), [host, ...others] = people, code = await openRoom(host, others.slice(0, 5));
    await fails(others[5], 'bd_room_join', { code }, 'room_full');
    await fails(others[5], 'bd_room_join', { code: 'ZZZZZ' }, 'room_not_found');
    await fails(host, 'bd_kick', { playerId: last(host).you.id }, 'validation');
    await fails(others[1], 'bd_kick', { playerId: 'p1' }, 'not_host');
    await ok(host, 'bd_kick', { playerId: last(others[0]).you.id });
    assert.equal((await others[0].ws.waitFor('bd_room_left')).reason, 'kicked');
    await fails(others[0], 'bd_room_join', { code }, 'banned');
    await ok(others[5], 'bd_room_join', { code });
    await ok(host, 'bd_room_leave');
    assert.equal((await until(others[1], (m) => m.you.isHost)).room.players.length, 5);
    for (const who of others.slice(1)) await ok(who, 'bd_room_leave');
    assert.equal(srv.room(code), undefined);
  });
  it('una pestaña sin actualizar y un invitado no entran', async () => {
    const [ana, leo] = await srv.players(2), code = await openRoom(ana);
    const old = { ws: await srv.connectWs({ client: leo.client }) };
    await old.ws.waitFor('hello');
    await fails(old, 'bd_room_join', { code }, 'client_outdated');
    const guest = { ws: await srv.connectWs({ guest: true, query: { board: '1' } }) };
    await guest.ws.waitFor('hello');
    assert.equal((await ask(guest, 'bd_room_join', { code })).t, 'error');
  });
  it('hacen falta dos para despegar', async () => {
    const [ana] = await srv.players(1);
    await openRoom(ana);
    await fails(ana, 'bd_start', {}, 'not_enough_players');
  });
  it('GET /api/board/options: solo planetas suyos y con preguntas; sin cuenta, no', async () => {
    const [ana] = await srv.players(1, { grade: 1 }), { status, body } = await ana.client.get('/api/board/options');
    assert.equal(status, 200);
    assert.deepEqual(body.packs.map((pack) => pack.id).filter((id) => PACKS.includes(id)).sort(), [...PACKS].sort());
    assert.ok(!body.packs.some((pack) => pack.id === 'caro'));
    assert.deepEqual([body.difficulty, body.difficulties, body.emblems], [1, [1, 2, 3], 3]);
    assert.equal((await srv.client().get('/api/board/options')).status, 401);
  });
});

describe('elegir el mapa', () => {
  it('por votación: en secreto no, pero con todos los votos se adelanta; gana el más votado y se presenta', async () => {
    const people = await srv.players(3);
    await openRoom(people[0], people.slice(1), configOf(3, { map: { modo: 'voto', mapa: null } }));
    await ok(people[0], 'bd_start');
    await fails(people[0], 'bd_skip', {}, 'wrong_phase');
    await fails(people[1], 'bd_vote', { mapa: 'marte' }, 'validation');
    await ok(people[0], 'bd_vote', { mapa: 'solar' });
    await ok(people[1], 'bd_vote', { mapa: 'estelar' });
    await ok(people[1], 'bd_vote', { mapa: 'solar' });
    const { room: { map }, now } = await ok(people[2], 'bd_vote', { mapa: 'juguete' });
    assert.ok(map.endsAt - now <= 3000, 'han votado todos: se adelanta');
    const shown = await until(people[2], (m) => m.room.map?.stage === 'show', { timeout: 6000 });
    assert.deepEqual([shown.room.map.winner, shown.room.map.how, shown.room.map.among], ['solar', 'voto', ['solar']]);
    await fails(people[1], 'bd_skip', {}, 'not_host');
    await ok(people[0], 'bd_skip');
    assert.equal((await until(people[1], (m) => m.room.phase === 'playing')).game.mapa, 'solar');
    inspectAll(people);
  });
  it('si se van mientras se elige y queda uno, vuelve a la espera', async () => {
    const [ana, leo] = await srv.players(2), code = await openRoom(ana, [leo]);
    await ok(ana, 'bd_start');
    await ok(leo, 'bd_room_leave');
    await until(ana, (m) => m.room.phase === 'lobby');
    assert.equal(srv.room(code).timer?.pending ?? false, false);
    await fails(ana, 'bd_vote', { mapa: 'solar' }, 'wrong_phase');
  });
  it('en qué estación cae cada planeta y quién empieza se barajan en cada partida', async () => {
    const [ana, leo] = await srv.players(2), orders = new Set(), firsts = new Set();
    await openRoom(ana, [leo], configOf(6, { map: { modo: 'fijo', mapa: 'solar' } }));
    for (let i = 0; i < 12; i++) {
      await ok(ana, 'bd_start'); await ok(ana, 'bd_skip');
      const { game } = await until(ana, (m) => m.room.phase === 'playing');
      assert.deepEqual([...game.packs].sort(), [...PACKS].sort());
      orders.add(game.packs.join()); firsts.add(game.players[0].id);
      const room = srv.room(last(ana).room.code);
      srv.hub.game.finish(room, []);
      await until(ana, (m) => m.room.phase === 'finished');
      await ok(ana, 'bd_again');
    }
    assert.ok(orders.size > 6, `${orders.size}`);
    assert.equal(firsts.size, 2);
  });
});

describe('códigos y asientos entre los tres juegos', () => {
  it('jugando en uno no se entra en otro; esperando, se suelta solo', async () => {
    const [ana, leo] = await srv.players(2);
    ana.ws.send({ t: 'room_create', mode: 'private', config: {} });
    const { room: trivia } = await ana.ws.waitFor('room');
    const code = await openRoom(ana, [leo]);
    assert.equal((await ana.ws.waitFor('room_left')).code, trivia.code, 'deja la del Trivial');
    leo.ws.send({ t: 'cw_room_create', mode: 'duo', level: 1 });
    assert.equal((await leo.ws.waitFor('bd_room_left')).code, code, 'y al revés, con Crucigramas');
    await ok(leo, 'bd_room_join', { code });
    await ok(ana, 'bd_start');
    for (const [t, data] of [['room_create', { mode: 'private', config: {} }], ['queue_join', {}], ['cw_room_create', { mode: 'duo', level: 1 }], ['cw_queue_join', {}], ['bd_room_create', {}]]) {
      ana.ws.drain();
      ana.ws.send({ t, ...data });
      const error = await ana.ws.waitFor('error');
      assert.deepEqual([error.code, error.details], ['already_in_room', { code, game: 'board' }], t);
    }
  });
  it('los códigos no se repiten entre los tres, y GET /online/rooms/:code dice de qué juego es', async () => {
    const [ana, leo] = await srv.players(2), code = await openRoom(ana);
    const info = await leo.client.get(`/api/online/rooms/${code}?juegos=1&tablero=1`);
    assert.deepEqual(info.body.room, { code, game: 'board', mode: 'board', phase: 'lobby', title: null, hostName: ana.username, players: 1, maxPlayers: 6, guestsAllowed: false, joinable: true, reason: null });
    const old = await leo.client.get(`/api/online/rooms/${code}?juegos=1`);
    assert.deepEqual([old.status, old.body.error.code], [409, 'client_outdated']);
    leo.ws.send({ t: 'room_join', code });
    assert.equal((await leo.ws.waitFor('error')).code, 'room_not_found');
  });
});

describe('permisos e interruptor', () => {
  it('«solo privadas» deja; «apagado» no, y saca también jugando', async () => {
    const [ana, leo, mia] = await srv.players(3);
    permission(ana, 'private-only');
    const code = await startMatch(ana, [leo, mia]);
    permission(leo, 'off');
    assert.equal((await leo.ws.waitFor('bd_room_left')).reason, 'not_allowed');
    assert.equal((await leo.ws.waitFor('bd_session', { where: (m) => !m.canRooms })).room, null);
    await until(ana, (m) => m.game.players.some((p) => p.gone));
    for (const [t, data] of [['bd_room_create', {}], ['bd_room_join', { code }]]) await fails(leo, t, data, 'online_off');
    assert.equal((await leo.client.get('/api/board/options')).status, 403);
  });
  it('el profe lo apaga: fuera las salas en espera; la empezada termina, sin «Otra»; y cambia la dificultad', async () => {
    const [ana, leo, mia] = await srv.players(3), code = await startMatch(ana, [leo]);
    await openRoom(mia);
    try {
      control({ modes: { board: false } });
      assert.equal((await mia.ws.waitFor('bd_room_left')).reason, 'mode_off');
      const refused = await ask(mia, 'bd_room_create');
      assert.deepEqual([refused.code, refused.details.reason, refused.details.mode], ['locked', 'mode_off', 'board']);
      assert.equal((await ok(mia, 'bd_session_get')).on, false);
      assert.equal((await mia.client.get('/api/board/options')).body.error.code, 'locked');
      await act(onTurn([ana, leo]), 'bd_roll');
      srv.hub.game.finish(srv.room(code), []);
      await until(ana, (m) => m.room.phase === 'finished');
      await fails(ana, 'bd_again', {}, 'locked');
    } finally { control({ modes: { board: true } }); }
  });
  it('un planeta que el profe apaga: no se ofrece ni se empieza con él', async () => {
    const [ana, leo] = await srv.players(2);
    await openRoom(ana, [leo]);
    try {
      control({ packs: { dos: false } });
      const { body } = await ana.client.get('/api/board/options');
      assert.ok(!body.packs.some((pack) => pack.id === 'dos'));
      const refused = await fails(ana, 'bd_start', {}, 'packs_short');
      assert.deepEqual(refused.details, { packIds: ['dos'] });
      assert.equal(refused.message, `«${srv.services.packs.get('dos').name}» no se puede usar ahora. Elige otro.`);
    } finally { control({ packs: { dos: true } }); }
  });
  it('borrar la cuenta en plena partida: los demás siguen, sin su nombre', async () => {
    const [ana, leo, mia] = await srv.players(3);
    await startMatch(ana, [leo, mia]);
    const id = last(leo).you.id;
    srv.services.accountData.deleteUser(leo.id);
    const now = await until(ana, (m) => m.room.players.find((p) => p.id === id).userId === null);
    assert.equal(now.room.players.find((p) => p.id === id).name, 'Jugador eliminado');
    assert.ok(now.game.players.find((p) => p.id === id).gone);
  });
});

describe('invitaciones y gestos', () => {
  it('a amigos conectados y con la pestaña al día; se acepta, se dice que no o caduca', async () => {
    const [ana, leo, mia, eva] = await srv.players(4), code = await openRoom(ana);
    await fails(ana, 'bd_invite', { userId: leo.id }, 'not_friends');
    srv.befriend(ana, leo); srv.befriend(ana, mia); srv.befriend(ana, eva);
    const sent = await ok(ana, 'bd_invite', { userId: leo.id });
    assert.deepEqual([sent.t, sent.userId], ['bd_invite_sent', leo.id]);
    await until(ana, (m) => m.you.invited.includes(leo.id));
    const { invite } = await leo.ws.waitFor('bd_invite');
    assert.deepEqual([invite.code, invite.game, invite.from.username], [code, 'board', ana.username]);
    await fails(mia, 'bd_invite_reply', { inviteId: invite.id, accept: true }, 'invite_expired');
    assert.equal((await ok(leo, 'bd_invite_reply', { inviteId: invite.id, accept: true })).room.code, code);
    assert.equal((await ana.ws.waitFor('bd_invite_result')).accepted, true);
    await until(ana, (m) => !m.you.invited.length);
    await ok(ana, 'bd_invite', { userId: mia.id });
    mia.ws.send({ t: 'bd_invite_reply', inviteId: (await mia.ws.waitFor('bd_invite')).invite.id, accept: false });
    assert.equal((await ana.ws.waitFor('bd_invite_result')).accepted, false);
    await ok(ana, 'bd_invite', { userId: mia.id });
    const late = (await mia.ws.waitFor('bd_invite')).invite.id;
    await sleep(SLOW.inviteTtlMs + 60);
    await fails(mia, 'bd_invite_reply', { inviteId: late, accept: true }, 'invite_expired');
    await eva.ws.close();
    await sleep(30);
    await fails(ana, 'bd_invite', { userId: eva.id }, 'friend_offline');
    eva.ws = await srv.connectWs({ client: eva.client });
    await eva.ws.waitFor('hello');
    await fails(ana, 'bd_invite', { userId: eva.id }, 'friend_unavailable');
  });
  it('gestos y frases: a todos, solo los de la lista', async () => {
    const [ana, leo] = await srv.players(2);
    await openRoom(ana, [leo]);
    const { t, playerId, kind, i } = await ok(ana, 'bd_emote', { kind: 'phrase', i: 1 });
    assert.deepEqual([t, playerId, kind, i], ['bd_emote', 'p1', 'phrase', 1]);
    assert.equal((await leo.ws.waitFor('bd_emote')).i, 1);
    for (const data of [{ kind: 'texto', i: 0 }, { kind: 'emote', i: 999 }, { kind: 'emote', i: 'hola' }, { kind: 'phrase', text: 'hola' }]) await fails(ana, 'bd_emote', data, 'validation');
  });
});

describe('premios', () => {
  /** Deja la partida a punto: el primero en la estrella con todos, y como si se hubiera jugado de verdad (o no). */
  async function nearEnd(people, code, { played = true, answered = 6 } = {}) {
    await rig(srv, code, (game, room) => {
      const star = specFor(game).star;
      game.trip.round = 5;
      if (played) game.playedMs += 10 * 60_000;
      if (game.players[0].id === last(people[0]).you.id) game.players.reverse();      // la primera, la segunda: su turno empieza ya en la estrella
      for (const p of game.players.slice(1)) Object.assign(p, { cell: star, emblems: [...game.packs] });
      for (const member of room.players.values()) Object.assign(member.stats, { asked: 8, answered, right: 4 });
    });
  }
  /** El primero tira y lo que caiga; gana quien diga `winner` contestando bien la final. */
  async function finishMatch(people, winner) {
    const bots = people.map((who) => robot(srv, who, { right: 0, on: (m, me) => m.game?.phase === 'pregunta' && me === winner && (me.ws.send({ t: 'bd_answer', rid: 'w', seq: m.game.seq, answer: correctAnswerFor(m.you.question.q) }), true) }));
    const end = await until(winner, (m) => m.room.phase === 'finished', { timeout: 20_000 });
    for (const bot of bots) bot.stopped = true;      // que no jueguen la siguiente: tirarían antes de que nearEnd() ponga las fichas en su sitio
    return end;
  }
  it('terminar y ganar pagan; la cuarta victoria del día, no; y todo queda en el historial', { timeout: 60_000 }, async () => {
    const own = srv; srv = await startBoardServer({ timings: { ...FAST, secondMs: 20, decideMs: 3000 } });
    try {
      const people = await srv.players(2), [ana, leo] = people;
      const code = await openRoom(ana, [leo], configOf(3, { map: { modo: 'fijo', mapa: 'estelar' }, surprise: false, minis: false }));
      const paid = [];
      for (let i = 0; i < BOARD_PRIZES.paidWinsPerDay + 1; i++) {
        await ok(ana, 'bd_start');
        await until(leo, (m) => m.room.phase === 'playing');
        await nearEnd(people, code);
        const end = await finishMatch(people, ana);
        assert.ok(end.game.final.winners.includes(last(ana).you.id));
        await until(leo, (m) => m.room.phase === 'finished');
        paid.push(last(ana).you.paid);
        assert.equal(last(leo).you.paid.win, false);
        assert.ok(last(ana).you.wallet && last(ana).you.rewards.coins >= ECONOMY.coinsOnlinePlay);
        await ok(ana, 'bd_again');
      }
      assert.deepEqual(paid.map((p) => p.game), [true, true, true, true]);
      assert.deepEqual(paid.map((p) => p.win), [true, true, true, false]);
      const rows = srv.db.prepare("SELECT won FROM game_history WHERE user_id = ? AND mode = 'board' ORDER BY id").all(ana.id);
      assert.deepEqual(rows.map((r) => r.won), [1, 1, 1, 0]);
      const counter = (key) => srv.services.activity.getCounter(ana.id, key);
      assert.deepEqual([counter('games:board'), counter('board:maps'), counter('board:map:estelar'), counter('online_wins')], [4, 1, 4, 3]);
      assert.ok(counter('board:emblems') >= 12);
      const stats = await ana.client.get('/api/stats'), achievements = await ana.client.get('/api/achievements');
      assert.deepEqual([stats.status, achievements.status], [200, 200]);
      assert.match(JSON.stringify(stats.body), /El Gran Viaje/);
      assert.match(JSON.stringify(achievements.body), /Los tres mapas/);
      assert.deepEqual(srv.warnings, []);
    } finally { await srv.close(); srv = own; }
  });
  it('partida relámpago, o sin contestar la mitad: solo se cobran las respuestas, y no suma', { timeout: 60_000 }, async () => {
    const own = srv; srv = await startBoardServer({ timings: { ...FAST, secondMs: 20, decideMs: 3000 } });
    try {
      for (const how of [{ played: false }, { answered: 1 }]) {
        const people = await srv.players(2), [ana, leo] = people, code = await startMatch(ana, [leo], { surprise: false, minis: false, mapa: 'estelar' });
        await nearEnd(people, code, how);
        if (how.answered) await rig(srv, code, (game, room) => { for (const member of room.players.values()) member.stats.asked = 40; });
        await finishMatch(people, ana);
        assert.deepEqual(last(ana).you.paid, { game: false, win: false, why: how.answered ? 'pocas' : 'corta' }, JSON.stringify(how));
        assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM game_history WHERE user_id = ? AND mode = 'board'").get(ana.id).n, 0);
      }
    } finally { await srv.close(); srv = own; }
  });
  it('quien se va cobra una sola vez lo de sus respuestas', async () => {
    const people = await srv.players(3), [ana] = people, code = await startMatch(ana, people.slice(1));
    srv.room(code).players.get(last(ana).you.id).earned = { coins: 5, xp: 10, rewards: null };
    const before = coinsOf(ana);
    await ok(ana, 'bd_room_leave');
    const got = coinsOf(ana);
    assert.equal(got, before + 5);
    await fails(ana, 'bd_room_leave', {}, 'not_in_room');
    srv.hub.game.finish(srv.room(code), []);
    assert.equal(coinsOf(ana), got);
  });
});

describe('los relojes de prueba', () => {
  it('ONLINE_TIME_SCALE acelera un servidor de pruebas, y con NODE_ENV=production no se mira', async (t) => {
    const before = process.env.ONLINE_TIME_SCALE;
    process.env.ONLINE_TIME_SCALE = '0.01';
    t.after(() => { if (before === undefined) delete process.env.ONLINE_TIME_SCALE; else process.env.ONLINE_TIME_SCALE = before; });
    const turno = async (config) => {
      let ms;
      const srv = await startTestServer({ packs: TEST_PACKS, crosswords: true, config, beforeListen: ({ services }) => { ms = services.boardRooms.timings.turnoMs; } });
      await srv.close();
      return ms;
    };
    assert.ok(await turno({ NODE_ENV: 'test' }) < 1000);
    assert.equal(await turno({ NODE_ENV: 'production', STRICT_LOAD: false }), 15_000);
  });
});
