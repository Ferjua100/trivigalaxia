// Todos los juegos con salas, a la vez y en el mismo servidor: el Trivial (sala y clase), los crucigramas en línea, El Gran Viaje, el torneo y las
// mesas de Clásicos, de cartas y de ajedrez. Cada uno tiene sus pruebas; aquí se mira lo que solo se ve con todos juntos: un solo sitio por persona, de cualquiera a
// cualquiera, códigos que no se repiten, unirse con código, permisos, interruptores, cuentas borradas y un reinicio con las siete cosas abiertas.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { GAMES, codeTaken } from '../../server/realtime/lib/shared-seats.js';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import { openWs, startTestServer } from '../helpers.js';
import { TEST_PACKS, configOf } from '../tablero-kit.js';

const NOW = { board: '1', mesas: String(TABLES_CLIENT), torneo: '1', formats: '3', sounds: '1' };      // lo que dice al conectarse una pestaña de ahora
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let srv, dir;
const start = async () => { srv = await startTestServer({ packs: TEST_PACKS, crosswords: true, rateLimits: false, config: { DATA_DIR: dir } }); assert.deepEqual(srv.ctx.loader.errors, []); };
before(async () => { dir = mkdtempSync(join(tmpdir(), 'tg-union-')); await start(); });
after(async () => { await srv.close(); rmSync(dir, { recursive: true, force: true }); });

async function connect(who, query = NOW) { who.ws = await openWs(srv.wsUrl, { client: who.client, query }); await who.ws.waitFor('hello'); return who; }
let people = 0;
async function person({ teacher = false, query, ...account } = {}) {
  const user = await srv.registerUser({ username: `Nave${++people}`, ...account });
  if (teacher) srv.services.users.setTeacher(user.id, true);
  return connect({ id: user.id, key: `u${user.id}`, client: user.client, name: user.username }, query);
}
const persons = async (n, more) => { const list = []; for (let i = 0; i < n; i++) list.push(await person(more)); return list; };
const until = async (what, why, ms = 6000) => { const end = Date.now() + ms; for (;;) { const got = what(); if (got) return got; if (Date.now() > end) assert.fail(`no ha pasado: ${why}`); await sleep(4); } };
/** Manda un mensaje y espera uno de tipo `reply` o el error, que lleva su `rid`. */
let rid = 0;
async function ask(who, t, data, reply) {
  const id = `tuniona-${++rid}`, from = who.ws.messages.length;
  who.ws.send({ t, rid: id, ...data });
  return until(() => who.ws.messages.slice(from).find((msg) => (msg.t === 'error' && msg.rid === id) || msg.t === reply), `respuesta a ${t}`);
}
async function good(who, t, data, reply) { const got = await ask(who, t, data, reply); assert.equal(got.t, reply, `${t}: ${JSON.stringify(got).slice(0, 300)}`); return got; }
/** Lo mismo, cuando tiene que decir que no: solo vale el error (puede venir de camino un aviso de lo de antes). */
const refused = (who, t, data) => ask(who, t, data, null);

const PACKS = ['uno', 'dos', 'tres'];
/** Los siete sitios: cómo se abre, cómo se entra y cómo se empieza en cada uno. `hub`: el servicio. `game`: lo que dice `already_in_room`. */
const PLACES = {
  sala: { hub: 'online', open: ['room_create', { mode: 'private', config: { packIds: PACKS } }, 'room'], join: ['room_join', 'room'], async begin(host, [other]) {
    other.ws.send({ t: 'room_ready', ready: true });
    host.ws.send({ t: 'room_start' });
  }, code: (msg) => msg.room.code },
  clase: { hub: 'online', teacher: true, open: ['room_create', { mode: 'class', config: { packIds: PACKS } }, 'room'], join: ['room_join', 'room'], begin: (host) => host.ws.send({ t: 'room_start' }), code: (msg) => msg.room.code },
  crucigrama: { hub: 'crosswordRooms', game: 'crosswords', open: ['cw_room_create', { mode: 'race', level: 2 }, 'cw_room'], join: ['cw_room_join', 'cw_room'], async begin(host, [other]) {
    other.ws.send({ t: 'cw_ready', ready: true });
    await until(() => host.ws.messages.some((m) => m.t === 'cw_room' && m.room.players.some((p) => p.ready)), 'listo');
    host.ws.send({ t: 'cw_start' });
  }, code: (msg) => msg.room.code },
  viaje: { hub: 'boardRooms', game: 'board', open: ['bd_room_create', { config: configOf() }, 'bd_room'], join: ['bd_room_join', 'bd_room'], begin: (host) => host.ws.send({ t: 'bd_start' }), code: (msg) => msg.room.code },
  torneo: { hub: 'tournaments', game: 'tournament', people: 4, open: ['to_create', { kind: 'friends', config: { packIds: PACKS } }, 'to_state'], join: ['to_join', 'to_state'], begin: (host) => host.ws.send({ t: 'to_start' }), code: (msg) => msg.tour.code },
  mesa: { hub: 'tableRooms', game: 'classics', open: ['tb_create', { game: 'cards', config: { calc: false } }, 'tb_room'], join: ['tb_join', 'tb_room'], begin: (host) => host.ws.send({ t: 'tb_start' }), code: (msg) => msg.code },
  ajedrez: { hub: 'tableRooms', game: 'classics', open: ['tb_create', { game: 'chess', config: { time: '10+0' } }, 'tb_room'], join: ['tb_join', 'tb_room'], begin: (host) => host.ws.send({ t: 'tb_start' }), code: (msg) => msg.code },
};
const names = Object.keys(PLACES);
const openAt = async (place, who) => PLACES[place].code(await good(who, ...PLACES[place].open));
const joinAt = (place, who, code) => good(who, PLACES[place].join[0], { code, name: who.name }, PLACES[place].join[1]);
const roomAt = (place, code) => srv.services[PLACES[place].hub].rooms.get(code);
/** En qué hubs tiene sitio. */
const seatsOf = (who) => GAMES.filter((hub) => srv.services[hub].seats.has(who.key));
/** Abre ese sitio, sienta a los que hagan falta y empieza. */
async function playAt(place) {
  const { teacher = false, people = 2, begin } = PLACES[place], host = await person({ teacher }), others = await persons(people - 1), code = await openAt(place, host);
  for (const other of others) await joinAt(place, other, code);
  await begin(host, others);
  await until(() => roomAt(place, code)?.phase !== 'lobby', `empieza ${place}`);
  return { host, others, code };
}

test('los cinco hubs están en la lista, y cada código, en uno solo', async () => {
  // el sexto, el torneo de ajedrez, aún no abre salas: su sitio único con los demás juegos lo prueba tests/integration/torneo-ajedrez-sitios*.test.js (docs/TORNEO-AJEDREZ.md §7.2)
  assert.deepEqual([...GAMES].sort(), [...new Set(names.map((name) => PLACES[name].hub)), 'chessTournaments'].sort());
  const codes = [];
  for (const place of names) codes.push(await openAt(place, await person({ teacher: true })));
  assert.equal(new Set(codes).size, names.length);
  for (const code of codes) assert.equal(codeTaken(srv.ctx, code), true);
});

test('en espera en un sitio, abrir o entrar en cualquier otro suelta el primero', async () => {
  const who = await person({ teacher: true }), codes = {};
  for (const place of names) codes[place] = await openAt(place, await person({ teacher: true }));
  for (const from of names) for (const to of names) {
    if (from === to) continue;
    const old = await openAt(from, who);
    assert.deepEqual(seatsOf(who), [PLACES[from].hub], from);
    if (names.indexOf(from) % 2) await openAt(to, who); else await joinAt(to, who, codes[to]);
    assert.deepEqual(seatsOf(who), [PLACES[to].hub], `${from} → ${to}`);
    if (PLACES[from].hub !== PLACES[to].hub) await until(() => !roomAt(from, old), `se cierra ${from}, que se queda sin nadie`);
  }
});

test('jugando en un sitio, no se abre ni se entra en ninguno de los otros, y se dice dónde está', async () => {
  const codes = {};
  for (const place of names) codes[place] = await openAt(place, await person({ teacher: true }));
  for (const from of names) {
    const { others: [who], code } = await playAt(from);
    srv.services.users.setTeacher(who.id, true);
    for (const to of names) {
      for (const [t, data] of [PLACES[to].open, [PLACES[to].join[0], { code: codes[to], name: who.name }]]) {
        const got = await refused(who, t, data);
        assert.equal(got.code, 'already_in_room', `${from} → ${to} (${t}): ${JSON.stringify(got).slice(0, 200)}`);
        assert.equal(got.details?.code, code, `${from} → ${to}`);
        assert.equal(got.details.game, PLACES[from].game ?? got.details.game, `${from} → ${to}`);
      }
    }
    const queue = await refused(who, 'queue_join', {});
    assert.equal(queue.code, 'already_in_room', `${from} → Batalla rápida`);
    assert.deepEqual(seatsOf(who), [PLACES[from].hub]);
  }
});

test('con una pestaña de la versión anterior abierta, no se la manda a una sala que no conoce', async () => {
  for (const place of ['torneo', 'mesa', 'ajedrez']) {
    const { others: [who] } = await playAt(place), old = await connect({ ...who }, { board: '1', formats: '3', sounds: '1' });
    for (const one of [old, who]) {
      const got = await refused(one, 'room_create', { mode: 'private' });
      assert.deepEqual([got.code, got.details], ['already_in_room', undefined], place);
    }
  }
});

test('la cola de Batalla rápida se deja al sentarse en cualquier sitio', async () => {
  const who = await person({ teacher: true });
  for (const place of names) {
    await good(who, 'queue_join', {}, 'queue');
    await openAt(place, who);
    await until(() => who.ws.messages.findLast((msg) => msg.t === 'queue').status === 'left', `deja la cola por ${place}`);
  }
});

test('unirse con código encuentra los siete; a una pestaña que no conoce uno, le pide recargar solo para ese', async () => {
  const needs = { crucigrama: 'juegos', viaje: 'tablero', torneo: 'torneo', mesa: 'mesas', ajedrez: 'mesas' }, all = ['juegos', 'tablero', 'torneo', 'mesas'], client = srv.client();
  for (const place of names) {
    const code = await openAt(place, await person({ teacher: true })), get = (keys) => client.get(`/api/online/rooms/${code}?${keys.map((key) => `${key}=1`).join('&')}`);
    const full = await get(all);
    assert.equal(full.status, 200, `${place}: ${JSON.stringify(full.body)}`);
    assert.equal(full.body.room.code, code);
    if (!needs[place]) assert.equal((await get([])).status, 200, place);
    else for (const key of all) {
      const got = await get(all.filter((one) => one !== key));
      if (key === needs[place]) assert.notEqual(got.status, 200, `${place} sin ${key}`); else assert.equal(got.status, 200, `${place} sin ${key}`);
    }
  }
});

test('sin permiso para jugar en línea, o con la cuenta borrada, no queda sitio en ninguno', async () => {
  for (const place of names.filter((name) => name !== 'clase')) {      // a una clase se entra con el código del profe, sin mirar ese permiso
    const { others: [who], code } = await playAt(place);
    srv.db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(who.id);
    srv.services.online.permissionChanged(who.id);
    await until(() => !seatsOf(who).length, `${place}: sin permiso, sale`);
    assert.equal(codeTaken(srv.ctx, code), Boolean(roomAt(place, code)));
  }
  for (const place of names) {
    const { others: [who] } = await playAt(place);
    assert.equal(srv.services.accountData.deleteUser(who.id).deleted, true);
    assert.deepEqual(seatsOf(who), [], `${place}: con la cuenta borrada, tampoco`);
    assert.equal(srv.services.accountData.remainingRows(who.id) ? JSON.stringify(srv.services.accountData.remainingRows(who.id)).match(/[1-9]/) : null, null, place);
  }
});

test('el profe apaga cada juego con su interruptor: se cierra lo que esperaba en ese, y solo en ese', async () => {
  const teacher = await person({ teacher: true }), codes = {};
  const MODES = [['sala', 'private'], ['crucigrama', 'crosswords-online'], ['viaje', 'board'], ['torneo', 'tournament'], ['ajedrez', 'chess'], ['mesa', 'cards']];
  for (const place of names) codes[place] = await openAt(place, await person({ teacher: true }));
  const open = new Set(names), modes = {};
  for (const [place, mode] of MODES) {
    modes[mode] = false;
    srv.services.control.update(teacher.id, { modes });
    open.delete(place);
    await until(() => !roomAt(place, codes[place]), `${mode} apagado: se cierra`);
    assert.deepEqual(names.filter((name) => roomAt(name, codes[name])), [...open], `${mode} apagado: lo demás sigue`);
  }
  srv.services.control.update(teacher.id, { modes: Object.fromEntries(MODES.map(([, mode]) => [mode, true])) });
  // el de Clásicos apaga los dos juegos de mesa, y nada más
  for (const place of names) codes[place] = await openAt(place, await person({ teacher: true }));
  srv.services.control.update(teacher.id, { modes: { classics: false } });
  await until(() => !roomAt('mesa', codes.mesa) && !roomAt('ajedrez', codes.ajedrez), 'se cierran las dos mesas');
  assert.deepEqual(names.filter((name) => roomAt(name, codes[name])), names.filter((name) => !['mesa', 'ajedrez'].includes(name)));
  srv.services.control.update(teacher.id, { modes: { classics: true } });
});

test('una sala vieja que se cierra no quita el «jugando» a quien ya juega a otra cosa', async () => {
  const status = (who) => srv.services.presence.statusOf(who.id);
  for (const from of names.filter((name) => name !== 'clase')) for (const to of ['mesa', 'ajedrez', 'crucigrama', 'viaje', 'sala']) {
    if (from === to) continue;
    const { others: [who], code } = await playAt(from);
    const host = await person(), next = await openAt(to, host), hub = srv.services[PLACES[from].hub], old = roomAt(from, code), seat = hub.seats.get(who.key);
    hub.leave(old, seat.member, 'left');
    await joinAt(to, who, next);
    await PLACES[to].begin(host, [who]);
    await until(() => roomAt(to, next)?.phase !== 'lobby' && status(who) === 'playing', `${from} → ${to}: jugando`);
    if (!old.closed) (hub.closeRoom ?? hub.closeTour)(old, 'idle');
    assert.equal(status(who), 'playing', `${from} → ${to}`);
    const now = srv.services[PLACES[to].hub];
    now.leave(roomAt(to, next), now.seats.get(who.key).member, 'left');
    assert.equal(status(who), 'online', `${to}, al salir`);
  }
});

test('un mensaje mal hecho se rechaza y no se apunta como un error del servidor', async () => {
  const who = await person(), odd = { toString: 1 };
  for (const data of [{ t: 'tb_kick', rid: odd, playerId: 'x' }, { t: 'tb_kick', rid: 7, id: odd }, { t: 'tb_queue', game: odd }, { t: 'tb_create', game: odd }, { t: 'tb_queue', game: 'cards', variants: odd }, { t: 'tb_join', code: odd }]) {
    const from = who.ws.messages.length;
    who.ws.send(data);
    const error = await until(() => who.ws.messages.slice(from).find((msg) => msg.t === 'error'), JSON.stringify(data));
    assert.notEqual(error.code, 'internal', JSON.stringify(data));
  }
});

test('se apaga y se vuelve a encender con los siete a la vez: todos siguen, cada uno en su sitio y con su código', async () => {
  const games = {};
  for (const place of names) games[place] = await playAt(place);
  await srv.stop();
  await start();
  for (const place of names) {
    const { host, others, code } = games[place];
    assert.ok(roomAt(place, code), `${place} vuelve`);
    assert.equal(GAMES.filter((hub) => srv.services[hub].rooms.has(code)).length, 1, place);
    for (const who of [host, ...others]) assert.deepEqual(seatsOf(who), [PLACES[place].hub], `${place}: cada cual en su sitio`);
    await connect(others[0]);
    const [t, data] = PLACES[place === 'viaje' ? 'mesa' : 'viaje'].open, got = await refused(others[0], t, data);
    assert.equal(got.code, 'already_in_room', `${place}: después de volver sigue contando`);
  }
});
