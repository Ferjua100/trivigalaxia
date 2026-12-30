// «El Gran Viaje» en línea: que las constantes, los esqueletos y los mensajes de ejemplo cuadren entre sí (docs/TABLERO-ONLINE.md).
// Aquí no se prueba el juego: se vigila que servidor y pantallas hablen de lo mismo mientras los construyen personas distintas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as online from '../../shared/tablero/online.js';
import { CONTROL, MAX_DIFFICULTY } from '../../shared/constants.js';
import { boardLayout, boardSpec, reachable, MAPS } from '../../shared/tablero/mapas/datos.js';
import { ITEMS, leverSides, moveTrain, orbitCarry, specAt, whaleStops } from '../../shared/tablero/mecanicas.js';
import { landing, turnStart } from '../../shared/tablero/reglas.js';
import { GAMES, miniOrder } from '../../server/realtime/board-lib/minis/index.js';
import { BOARD_TIMINGS, mergeTimings } from '../../server/realtime/board-lib/timings.js';
import { ROUTES } from '../../public/js/core/routes.js';
import { roomTarget } from '../../public/js/online/room-path.js';
import { C2S_EXAMPLES, EXAMPLES } from '../../public/dev/viaje-ejemplos.js';

const { ANIM, BOARD_CLIENT, BOARD_CONFIG, BOARD_MODE, C2S, EVENT_TYPES, GAME_PHASES, MAP_STAGES, MENTIONS, MINIS, ROOM_PHASES, S2C, animMs, answerMs, defaultConfig, eventMs, extrasOf, mergeConfig, proposedEmblems } = online;
const rooms = Object.entries(EXAMPLES).filter(([, msg]) => msg.t === S2C.room);
const games = rooms.filter(([, msg]) => msg.game);
const specOf = (game) => { const base = boardSpec(boardLayout({ mapa: game.mapa, planets: game.packs.length }), game.packs.map((id) => ({ id, name: id, colors: ['#111111', '#222222', '#333333'], style: 'rings' }))); return { base, now: specAt(base, game.trip.orbit?.offset ?? 0) }; };

test('las constantes: el modo, su interruptor y sus rutas', () => {
  assert.equal(BOARD_MODE.id, 'board');
  assert.ok(CONTROL.switchableModes.includes(BOARD_MODE.id));
  assert.deepEqual(ROUTES.filter(([, file]) => file.startsWith('viaje')).map(([pattern]) => pattern), ['/online/viaje', '/online/viaje/:code']);
  assert.deepEqual(roomTarget({ code: 'KM7RT', game: 'board' }), ['/online/viaje/:code', { params: { code: 'KM7RT' } }]);
  assert.equal(roomTarget({ code: 'KM7RT' })[0], '/sala/:code');
  assert.ok(BOARD_CONFIG.difficulties.every((d) => d < MAX_DIFFICULTY), 'sin Experto');
  assert.ok(Object.isFrozen(GAME_PHASES.turno.does) && Object.isFrozen(MINIS.cielo));
  const types = [...Object.values(C2S)];
  assert.equal(new Set(types).size, types.length);
  for (const t of [...types, ...Object.values(S2C)]) assert.match(t, /^bd_[a-z_]+$/);
});

test('cada fase dice qué mensajes valen, y los que no llevan reloj lo calculan', () => {
  for (const [id, phase] of Object.entries(GAME_PHASES)) {
    for (const action of phase.does) assert.ok(C2S[action], `${id}: ${action}`);
    assert.equal(phase.who === null, phase.does.length === 0, id);
    if (phase.ms) assert.equal(BOARD_TIMINGS[`${id}Ms`], phase.ms, id);
  }
  assert.equal(answerMs(1, 'multiple'), 25_000);
  // Para decidir, un minuto; con «Decidir deprisa», los tiempos cortos, que caben enteros en el rato en que se ve el reloj.
  assert.deepEqual(Object.keys(GAME_PHASES).filter((id) => GAME_PHASES[id].decide), ['turno', 'numero', 'destino', 'palanca', 'planeta', 'ballena-elige', 'mini-objeto']);
  assert.deepEqual([BOARD_TIMINGS.decideMs, online.BOARD_TIMES.lastMs, BOARD_TIMINGS.readMs], [60_000, 15_000, 4_000]);
  for (const phase of Object.values(GAME_PHASES)) if (phase.decide) assert.ok(phase.ms <= online.BOARD_TIMES.lastMs);
  assert.equal(mergeTimings(BOARD_TIMINGS, { scale: 0.01 }).turnoMs, 150);
  assert.throws(() => mergeTimings(BOARD_TIMINGS, { inventada: 1 }), TypeError);
});

test('la configuración: se propone, se cambia por trozos y se dice qué falla', () => {
  assert.deepEqual([proposedEmblems(), defaultConfig().emblems], [3, 3], 'tres, para todos: con cuatro se hace largo');
  const base = defaultConfig(1);
  assert.equal(mergeConfig(base).problem.message, 'Elige 3 planetas.');
  const full = mergeConfig(base, { packs: ['a', 'b', 'c'] });
  assert.equal(full.problem, null);
  assert.equal(extrasOf(full.config), 'todo');
  assert.equal(extrasOf(mergeConfig(full.config, { surprise: false, minis: false }).config), 'tablero');
  assert.equal(extrasOf(mergeConfig(full.config, { minis: false }).config), null);
  assert.equal(mergeConfig(full.config, { emblems: 4 }).problem.field, 'packs', 'al cambiar los emblemas hay que cambiar los planetas');
  assert.deepEqual(mergeConfig(full.config, { map: { modo: 'voto', mapa: 'solar' } }).config.map, { modo: 'voto', mapa: null });
  for (const [field, patch] of [['map', { map: { modo: 'fijo', mapa: 'luna' } }], ['map', { map: null }], ['emblems', { emblems: 5 }], ['clock', { clock: 7 }], ['minis', { minis: 'no' }], ['packs', { packs: ['a', 'a', 'b'] }], ['config', 7], ['config', null]]) {
    const { config, problem } = mergeConfig(full.config, patch);
    assert.equal(problem.field, field); assert.equal(config, full.config, 'si falla, se queda la de antes');
  }
});

test('lo que se dice que dura: cambia con los emblemas, con lo que hay en la partida y con la partida rápida', () => {
  const base = online.defaultConfig(2);
  assert.equal(base.quick, false, 'apagada de serie');
  const min = (patch) => online.BOARD_CONFIG.emblems.map((n) => online.minutesOf({ ...base, ...patch }, n));
  assert.deepEqual(min({}), [45, 55, 75]);
  assert.deepEqual(min({ quick: true }), [35, 40, 55]);
  assert.deepEqual(min({ surprise: false, minis: false }), [65, 80, 100]);
  assert.deepEqual(min({ clock: 30 }), [30, 30, 30], 'con reloj, lo que diga el reloj');
  assert.deepEqual([2, 3, 4, 5, 6].map((people) => online.minutesOf(base, 3, people)), [30, 35, 45, 55, 60]);
  assert.deepEqual([online.minutesOf(base, 3, 1), online.minutesOf({ ...base, clock: online.CROWD.clock }, 3, 6)], [30, online.CROWD.clock], 'con una sola persona en la sala, como si fueran dos');
  for (const surprise of [true, false]) for (const minis of [true, false]) for (const [i, n] of min({ surprise, minis, quick: true }).entries()) assert.ok(n <= min({ surprise, minis })[i]);
  assert.equal(online.mergeConfig(base, { quick: true }).config.quick, true);
  assert.ok(online.mergeConfig(base, { quick: 'sí' }).problem);
  assert.equal(base.hurry, false, 'sin prisa de serie');
  assert.equal(online.mergeConfig(base, { hurry: true }).config.hurry, true);
  assert.ok(online.mergeConfig(base, { hurry: 1 }).problem);
});

test('lo que se anima: cada suceso tiene su tiempo, y hay un tope', () => {
  const sample = { mueve: { path: [1, 2] }, tren: { path: [1, 2, 3], moves: [] }, giro: { moves: [] }, ballena: { moves: [] } };
  for (const t of EVENT_TYPES) assert.ok(eventMs({ t, ...sample[t] }) > 0, t);
  // la primera vez de cada sorpresa da tiempo a ver qué es, aunque no viaje nadie
  for (const t of Object.keys(ANIM.first)) assert.equal(eventMs({ t, ...sample[t], first: true }), eventMs({ t, ...sample[t] }) + ANIM.first[t], t);
  for (const t of ['tren', 'giro']) assert.ok(eventMs({ t, ...sample[t], first: true }) >= 3000, t);
  assert.throws(() => eventMs({ t: 'max' }), TypeError);
  assert.throws(() => eventMs({ t: 'nada' }), TypeError);
  assert.equal(animMs([]), 0);
  assert.equal(animMs(Array(40).fill({ t: 'emblema' })), ANIM.max);
});

test('los minijuegos: los seis están en el servidor y en las pantallas, y salen alternados sin repetir', () => {
  assert.deepEqual(Object.keys(GAMES), Object.keys(MINIS));
  for (const [id, mini] of Object.entries(MINIS)) {
    assert.equal(mini.id, id); assert.equal(GAMES[id].id, id); assert.ok(mini.since <= BOARD_CLIENT);
    for (const key of ['create', 'enterPart', 'view', 'play', 'finished', 'judge', 'solution']) assert.equal(typeof GAMES[id][key], 'function', `${id}.${key}`);
    assert.ok(existsSync(new URL(`../../public/js/views/viaje-minis/${id}.js`, import.meta.url)), id);
  }
  for (let game = 0; game < 200; game++) {
    const played = [];
    for (let i = 0; i < 6; i++) played.push(miniOrder(played, Math.random)[0]);
    assert.equal(new Set(played).size, 6, played.join(' '));
    for (let i = 1; i < 6; i++) assert.notEqual(MINIS[played[i]].together, MINIS[played[i - 1]].together, played.join(' '));
    assert.notEqual(miniOrder(played, Math.random)[0], played[5]);
    assert.equal(miniOrder(played, Math.random).length, 6);
  }
});

test('los mensajes de ejemplo usan solo lo que existe', () => {
  for (const [name, msg] of Object.entries(EXAMPLES)) assert.ok(msg.t === 'error' || Object.values(S2C).includes(msg.t), name);
  assert.deepEqual(C2S_EXAMPLES.map((m) => m.t).sort(), Object.values(C2S).sort(), 'uno de cada mensaje del cliente');
  const acts = new Set(Object.values(GAME_PHASES).flatMap((phase) => phase.does).map((key) => C2S[key]).concat(C2S.here));
  for (const m of C2S_EXAMPLES) { assert.ok(m.rid, m.t); assert.equal('seq' in m, acts.has(m.t), `${m.t}: los de partida, y solo ellos, llevan seq`); }
  for (const [name, { room }] of rooms) {
    assert.ok(ROOM_PHASES.includes(room.phase), name);
    assert.equal(Boolean(room.map), room.phase === 'map', name);
    if (room.map) assert.ok(MAP_STAGES[room.map.stage] && room.map.among.every((id) => MAPS.some((m) => m.id === id)), name);
    assert.equal(mergeConfig(room.config).problem, null, name);
  }
  const shape = (o) => Object.keys(o).sort().join();
  for (const [name, { room, game, you }] of games) {
    assert.ok(GAME_PHASES[game.phase], name);
    assert.equal(shape(game), shape(games[0][1].game), `${name}: la partida tiene siempre los mismos campos`);
    assert.equal(shape(room), shape(rooms[0][1].room), name);
    if (game.phase !== 'fin') assert.equal(shape(you), shape(games[0][1].you), name);
    for (const event of game.events) { assert.ok(EVENT_TYPES.includes(event.t), name); assert.ok(eventMs(event) > 0); }
    for (const p of game.players) assert.ok(p.item === null || ITEMS[p.item], name);
    if (game.mini) assert.ok(MINIS[game.mini.id], name);
    if (game.final) for (const id of Object.values(game.final.mentions)) assert.ok(MENTIONS.some((m) => m.id === id), id);
  }
  for (const id of Object.keys(MINIS)) assert.ok(EXAMPLES[`mini-${id}`].you.mini.own, id);
});

test('los ejemplos cumplen las reglas: destinos, tren, giro y ballena salen de las funciones de verdad', () => {
  const { destino, turno, pregunta } = EXAMPLES, tren = EXAMPLES['tren-y-turno'], giro = EXAMPLES['giro-y-turno'], whale = EXAMPLES['ballena-segunda'];
  const me = destino.game.players[0], toy = specOf(destino.game);
  assert.deepEqual(reachable(toy.now, me.cell, destino.game.now.n, { emblems: me.emblems }).map(({ id, path }) => ({ id, path })), destino.game.now.options);
  assert.equal(turnStart(toy.now, turno.game.players[0].cell, turno.game.players[0]).retry.id, turno.game.now.retry);
  assert.equal(landing(toy.now, pregunta.game.players[0].cell, pregunta.game.players[0]).emblem, pregunta.game.question.packId);
  const ride = tren.game.events.find((e) => e.t === 'tren');
  const moved = moveTrain(toy.now, tren.game.trip.train, tren.game.players.map((p, i) => ({ ...p, cell: ride.moves.find((m) => m.player === i)?.from ?? p.cell })));
  assert.deepEqual({ t: 'tren', ...moved }, ride);
  const { palanca } = EXAMPLES;
  assert.deepEqual(leverSides(toy.now, palanca.game.players, palanca.game.turn), palanca.game.now.sides);
  const spin = giro.game.events[0], sun = specOf(giro.game);
  spin.moves.forEach(({ player, ...move }) => {
    assert.deepEqual(orbitCarry(sun.base, giro.game.players[player], spin.spin, move.from), move);
    assert.equal(giro.game.players[player].cell, move.to);
  });
  assert.deepEqual(whaleStops(specOf(whale.game).now, whale.game.players[0]), whale.you.whale.stops);
});

test('ninguna solución viaja antes de tiempo en los ejemplos', () => {
  for (const [name, msg] of [...games, ['mini-vista', EXAMPLES['mini-vista']]]) {
    const { you } = msg;
    if (you.question && msg.game.phase === 'pregunta') assert.equal(you.question.solution, null, name);
    if (you.question?.solution) assert.ok(you.question.taken, name);
    if (msg.game?.question?.kind === 'turn' && msg.game.turn !== you.index) assert.deepEqual([you.question.q.d, msg.game.phase === 'pregunta' && you.question.taken], [null, false], `${name}: quien mira no sabe con qué dificultad juega, ni si ha contestado`);
    const own = you.mini?.own ?? you.own;
    if (own) assert.ok(!/explanation|"key"|"solution":\{/.test(JSON.stringify(own)), name);
  }
  const doc = readFileSync(new URL('../../docs/TABLERO-ONLINE.md', import.meta.url), 'utf8');
  for (const t of [...Object.values(C2S), ...Object.values(S2C)]) assert.ok(doc.includes(`\`${t}\``) || doc.includes(t), `${t} sin explicar en el contrato`);
  for (const id of Object.keys(GAME_PHASES)) assert.ok(doc.includes(`\`${id}\``), `la fase ${id}, sin explicar en el contrato`);
});
