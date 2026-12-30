// Las partidas de «El Gran Viaje» sobreviven a una actualización (docs/AULA.md §4 y docs/TABLERO-ONLINE.md §7): el mismo juego, apagado
// EN CADA FASE y vuelto a arrancar sobre su carpeta de datos, con los jugadores dentro y volviendo solos.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import Database from 'better-sqlite3';
import { GAME_PHASES, MINIS } from '../../shared/tablero/online.js';
import { correctAnswerFor } from '../helpers.js';
import { act, configOf, eventsOf, fails, fakeMinis, onTurn, phaseIs, rig, REAL_CONTENT, FAST, inspectAll, last, ok, openRoom, reach, robot, sleep, SLOW, startBoardServer, startMatch, until } from '../tablero-kit.js';

/** Un juego que se puede reiniciar. Los sockets no se cierran al apagarlo: los corta él, como en la realidad. */
async function restartable(t, first = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tg-tablero-')), servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const game = {
    root, srv: null,
    async boot(opts = {}) { game.srv = await startBoardServer({ minis: fakeMinis(), ...opts, config: { ...opts.config, DATA_DIR: join(root, 'data') } }); servers.push(game.srv); return game.srv; },
    async restart(opts) { await game.srv.stop(); return game.boot(opts); },
    rows: () => game.srv.db.prepare('SELECT id, version, saved_at, state FROM board_saved_rooms').all(),
    back: (people) => Promise.all(people.map((who) => game.srv.connect(who))),
  };
  await game.boot(first);
  return game;
}
const PHASES = Object.keys(GAME_PHASES).filter((phase) => phase !== 'fin');
const board = ({ game }) => ({ mapa: game.mapa, packs: game.packs, quick: game.quick, round: game.trip.round, players: game.players.map(({ id, cell, emblems, item, hits }) => ({ id, cell, emblems, item, hits })) });

describe('apagar y encender el servidor en cada fase', () => {
  for (const phase of PHASES) {
    it(`${phase}: vuelven todos y se sigue donde estaba hasta el final`, { timeout: 60_000 }, async (t) => {
      const game = await restartable(t), people = await game.srv.players(3), stage = await reach(game.srv, people, phase);
      await sleep(30);
      const before = people.map(last), closed = Promise.all(people.map((who) => who.ws.closed));
      await game.srv.stop();
      await closed;
      for (const who of people) {
        assert.ok(who.ws.messages.some((msg) => msg.t === 'server_restarting'));
        assert.ok(!who.ws.messages.some((msg) => msg.t === 'bd_room_left'), 'nadie sale de su sala');
      }
      await game.boot({ timings: { ...FAST, restartWaitMs: 5000, reconnectGraceMs: 5000 } });
      assert.equal(game.rows().length, 0, 'se borra al recuperarla');
      await game.srv.connect(people[0]);
      const alone = await until(people[0], (msg) => msg.room.phase === 'paused');
      assert.deepEqual([alone.room.code, alone.room.restart.back, alone.room.restart.expected, alone.game.endsAt], [stage.code, 1, 3, null]);
      assert.deepEqual(board(alone), board(before[0]), 'el tablero se ve mientras se espera');
      await fails(people[0], 'bd_roll', { seq: alone.game.seq }, 'wrong_phase');
      await game.back(people.slice(1));
      const now = await until(people[0], (msg) => msg.room.phase === 'playing');
      assert.deepEqual(board(now), board(before[0]), 'nadie pierde nada');
      assert.equal(now.room.restart, null);
      const first = people[0].ws.messages.find((msg) => msg.t === 'bd_room' && msg.room.phase === 'playing');
      if (!phase.startsWith('mini-')) {
        assert.equal(first.game.phase, phase);
        assert.deepEqual(first.game.events, [], 'lo que se movía se da por hecho');
        assert.deepEqual(first.game.now, before[0].game.now);
        assert.deepEqual(first.you.question?.q, before[0].you.question?.q, 'la misma pregunta');
        assert.ok(first.game.endsAt - first.now >= 100);
      } else if (['mini-explica', 'mini-juega'].includes(phase)) {
        assert.equal(first.game.phase, 'mini-explica', 'el minijuego a medias se cambia por otro');
        assert.notEqual(first.game.mini.id, before[0].game.mini.id);
      }
      for (const who of people) robot(game.srv, who, { right: 0.9 });
      const end = await until(people[0], (msg) => msg.room.phase === 'finished', { timeout: 30_000 });
      assert.equal(end.game.final.reason, 'estrella');
      inspectAll(people);
      assert.deepEqual(game.srv.warnings, []);
    });
  }
});

describe('una sala guardada a media pregunta por la versión de antes, en la que contestaban todos', () => {
  /** Como lo guardaba: una pregunta para cada uno, `closing` y los puntos de cada ficha. `first`: quién había contestado ya la suya. */
  async function saved(t, first) {
    const game = await restartable(t, { timings: SLOW }), people = await game.srv.players(3), code = await startMatch(people[0], people.slice(1));
    await rig(game.srv, code, (g) => { g.now = { ...g.now, retry: 'uno' }; });
    const who = onTurn(people), others = people.filter((one) => one !== who);
    await act(who, 'bd_retry');
    const room = game.srv.room(code), { question } = room.game, idOf = (one) => last(one).you.id;
    for (const [id, one] of game.srv.hub.questions.forWhale(room, others.map((other) => room.players.get(idOf(other))))) question.served[id] = { ...one, answer: null, taken: false, closed: false, correct: false, ms: null };
    const done = first === 'juega' ? who : others[0], theirs = question.served[idOf(done)];
    Object.assign(theirs, { answer: correctAnswerFor(theirs.question), taken: true, correct: true, ms: 900 });
    question.answered.push(idOf(done));
    question.closing = first === 'juega';
    for (const p of room.game.players) p.points = 40;
    await game.restart({ timings: { ...SLOW, restartWaitMs: 5000, reconnectGraceMs: 5000 } });
    await game.back(people);
    await until(who, (msg) => msg.room.phase === 'playing');
    return { srv: game.srv, people, who, others, done };
  }
  it('sigue con la de quien juega; a quien ya había contestado se le cuenta la suya', async (t) => {
    const { srv, people, who, others, done } = await saved(t, 'otra persona'), { game, you } = last(who);
    assert.deepEqual([game.phase, game.question.kind], ['pregunta', 'turn']);
    assert.equal((await until(others[1], phaseIs('pregunta'))).you.question.q.q, you.question.q.q, 'todos miran la misma');
    await fails(others[1], 'bd_answer', { seq: game.seq, answer: 0 }, 'not_your_turn');
    await act(who, 'bd_answer', { answer: correctAnswerFor(you.question.q) });
    await until(who, phaseIs('solucion'));
    for (const one of people) assert.equal(srv.services.activity.getCounter(one.id, 'correct') ?? 0, one === who || one === done ? 1 : 0);
    assert.deepEqual(srv.warnings, []);
    inspectAll(people);
  });
  it('si ya la había contestado quien juega, no se espera a nadie más', async (t) => {
    const { srv, people, who } = await saved(t, 'juega');
    assert.deepEqual([last(who).game.phase, last(who).game.question.right], ['solucion', true]);
    await act(who, 'bd_next');
    await until(who, (msg) => msg.game.phase === 'turno');
    assert.deepEqual(srv.warnings, []);
    inspectAll(people);
  });
});

describe('volver a la versión de antes y otra vez a esta', () => {
  it('quien mientras tanto ha empezado otra cosa sigue allí, y aquí deja su sitio', { timeout: 60_000 }, async (t) => {
    const game = await restartable(t), people = await game.srv.players(3), [ana, leo, mia] = people, code = await startMatch(ana, [leo, mia]);
    const file = join(game.root, 'data', 'trivigalaxia.db'), open = (fn) => { const db = new Database(file); try { return fn(db); } finally { db.close(); } };
    await game.srv.stop();
    const saved = open((db) => { const rows = db.prepare('SELECT version, saved_at, state FROM board_saved_rooms').all(); db.exec('DELETE FROM board_saved_rooms'); return rows; });
    assert.equal(saved.length, 1);
    await game.boot(); await game.back([leo]);
    const other = await ok(leo, 'cw_room_create', { mode: 'race', level: 2 });
    await game.srv.stop();
    open((db) => { for (const row of saved) db.prepare('INSERT INTO board_saved_rooms (version, saved_at, state) VALUES (?, ?, ?)').run(row.version, row.saved_at, row.state); });
    await game.boot({ timings: { ...FAST, restartWaitMs: 5000, reconnectGraceMs: 5000 } }); await game.back(people);
    const now = await until(ana, (msg) => msg.room.phase === 'playing');
    assert.equal(now.room.code, code);
    const { hub, services } = game.srv, key = [...hub.rooms.get(code).players.values()].find((p) => p.left)?.key;
    assert.ok(key, 'uno se ha ido'); assert.equal(hub.seats.has(key), false);
    assert.equal(services.crosswordRooms.seatOfKey(key)?.room.code, other.room.code);
    assert.equal(now.game.players.filter((p) => p.gone).length, 1);
  });
});

describe('los minijuegos de verdad, a medias', () => {
  it('cada uno de los seis se guarda, se cambia por otro al volver y la partida sigue', { timeout: 120_000 }, async (t) => {
    const config = { CONTENT_DIR: REAL_CONTENT }, game = await restartable(t, { minis: 'real', config }), people = await game.srv.players(3);
    const packs = game.srv.services.control.activeFreeIds().slice(0, 3);
    for (const id of Object.keys(MINIS)) {
      const { hub } = game.srv, miniOrder = hub.minis.miniOrder;
      hub.minis.miniOrder = (...args) => [id, ...miniOrder(...args)];
      const code = await openRoom(people[0], people.slice(1), { emblems: 3, packs, map: { modo: 'fijo', mapa: 'solar' } });
      await ok(people[0], 'bd_start');
      await until(people[0], (msg) => msg.room.phase === 'playing');
      hub.timings = { ...hub.timings, 'mini-explicaMs': 300, firstExplainMs: 300 };
      game.srv.room(code).game.trip.round = 3;                                    // al acabar esta ronda toca minijuego
      game.srv.room(code).game.agenda = 'mini';
      const bots = people.map((who) => robot(game.srv, who, { blind: true, on: (msg) => msg.game?.phase.startsWith('mini-') }));
      await until(people[0], phaseIs('mini-explica'), { timeout: 20_000 });
      hub.timings = { ...hub.timings, secondMs: 1000 };
      hub.minis.miniOrder = miniOrder;
      assert.equal(last(people[0]).game.mini.id, id);
      await until(people[0], phaseIs('mini-juega'));
      bots.forEach((bot) => { bot.stopped = true; });
      await game.srv.stop();
      await game.boot({ minis: 'real', config, timings: { ...FAST, 'mini-explicaMs': 60_000 } });
      await game.back(people);
      const back = await until(people[0], (msg) => msg.room.phase === 'playing');
      assert.deepEqual([back.game.phase, back.game.mini.first], ['mini-explica', true]);
      assert.notEqual(back.game.mini.id, id);
      inspectAll(people);
      for (const who of people) await ok(who, 'bd_room_leave');
    }
    assert.deepEqual(game.srv.warnings, []);
  });
});

describe('fuera de la partida', () => {
  it('en espera: el código, la configuración y los nombres siguen', async (t) => {
    const game = await restartable(t), people = await game.srv.players(2), code = await openRoom(people[0], [people[1]], configOf(4, { clock: 20 }));
    const { room } = last(people[0]);
    await game.restart();
    await game.back(people);
    const back = await until(people[0], (msg) => msg.room.players.every((p) => p.connected));
    assert.deepEqual([back.room.code, back.room.phase, back.room.config, back.room.players], [code, 'lobby', room.config, last(people[0]).room.players]);
    await ok(people[0], 'bd_start');
  });
  it('votando el mapa: los votos siguen y la votación acaba', async (t) => {
    const game = await restartable(t, { timings: SLOW }), people = await game.srv.players(2);
    await openRoom(people[0], [people[1]], configOf(3, { map: { modo: 'voto', mapa: null } }));
    await ok(people[0], 'bd_start');
    await ok(people[0], 'bd_vote', { mapa: 'solar' });
    await game.restart();
    await game.back(people);
    const back = await until(people[1], (msg) => msg.room.phase === 'map');
    assert.deepEqual(back.room.map.votes, { p1: 'solar' });
    await ok(people[1], 'bd_vote', { mapa: 'solar' });
    assert.equal((await until(people[1], (msg) => msg.room.phase === 'playing')).game.mapa, 'solar');
  });
  it('terminada: se ve el final con su premio, y se puede jugar otra', { timeout: 60_000 }, async (t) => {
    const game = await restartable(t), people = await game.srv.players(2);
    await startMatch(people[0], [people[1]]);
    for (const who of people) robot(game.srv, who, { right: 1 });
    const end = await until(people[0], (msg) => msg.room.phase === 'finished', { timeout: 30_000 });
    const coins = people.map((who) => game.srv.services.users.getWallet(who.id).coins);
    await game.restart();
    await game.back(people);
    const back = await until(people[0], (msg) => msg.room.phase === 'finished');
    assert.deepEqual([back.game.final, back.you.rewards, back.you.paid], [end.game.final, end.you.rewards, end.you.paid]);
    assert.deepEqual(people.map((who) => game.srv.services.users.getWallet(who.id).coins), coins, 'no se paga dos veces');
    await ok(people[0], 'bd_again');
    assert.equal(last(people[0]).room.phase, 'lobby');
  });
  it('el reloj de la partida no cuenta mientras está apagado', async (t) => {
    const game = await restartable(t, { timings: SLOW }), people = await game.srv.players(2);
    await startMatch(people[0], [people[1]], { clock: 20 });
    const left = last(people[0]).game.clockEndsAt - Date.now();
    await game.srv.stop();
    await sleep(400);
    await game.boot({ timings: SLOW });
    await game.back(people);
    const back = await until(people[0], (msg) => msg.room.phase === 'playing');
    assert.ok(Math.abs(back.game.clockEndsAt - Date.now() - left) < 350, `${back.game.clockEndsAt - Date.now() - left}`);
  });
});

describe('quien no vuelve y lo que no se recupera', () => {
  it('vuelven dos de tres: se sigue pasado el rato, y al tercero se le espera como siempre', async (t) => {
    const game = await restartable(t, { timings: SLOW }), people = await game.srv.players(3);
    await startMatch(people[0], people.slice(1), { mapa: 'solar' });
    await game.restart({ timings: { ...SLOW, restartWaitMs: 300, reconnectGraceMs: 900 } });
    await game.back(people.slice(0, 2));
    await until(people[0], (msg) => msg.room.phase === 'playing');
    const id = last(people[2]).you.id;
    await until(people[0], (msg) => msg.game.players.find((p) => p.id === id).away);
    await game.srv.connect(people[2]);
    await until(people[2], (msg) => msg.room.phase === 'playing' && !msg.game.players.find((p) => p.id === id).away);
  });
  it('vuelve uno solo: espera al otro y, si no viene, sigue él con la ficha del otro descansando', async (t) => {
    const game = await restartable(t, { timings: SLOW }), people = await game.srv.players(2);
    await startMatch(people[0], [people[1]]);
    await game.restart({ timings: { ...SLOW, restartWaitMs: 200, reconnectGraceMs: 600 } });
    await game.srv.connect(people[0]);
    await sleep(350);
    assert.equal(last(people[0]).room.phase, 'paused');
    const on = await until(people[0], (msg) => msg.room.phase === 'playing');
    assert.equal(on.game.players.filter((p) => p.away).length, 1);
  });
  it('no vuelve nadie: se cierra sin dejar nada, y lo contestado se cobra', async (t) => {
    const game = await restartable(t), people = await game.srv.players(2);
    const stage = await reach(game.srv, people, 'mini-explica', { right: 1 });
    const before = people.map((who) => game.srv.services.users.getWallet(who.id).coins);
    await game.restart({ timings: { ...FAST, reconnectGraceMs: 200 } });
    await sleep(600);
    assert.equal(game.srv.room(stage.code), undefined);
    const { timers, ...stats } = game.srv.hub.stats();
    assert.deepEqual(stats, { rooms: 0, seats: 0, invites: 0 });
    people.forEach((who, i) => assert.ok(game.srv.services.users.getWallet(who.id).coins > before[i]));
  });
  it('dos apagones seguidos sin que vuelva nadie: sigue ahí, con su hora de la primera vez', async (t) => {
    const game = await restartable(t, { timings: SLOW }), people = await game.srv.players(2), code = await startMatch(people[0], [people[1]]);
    await game.restart({ timings: { ...SLOW, reconnectGraceMs: 60_000 } });
    const { savedAt } = game.srv.room(code);
    await game.restart({ timings: { ...SLOW, reconnectGraceMs: 60_000 } });
    assert.equal(game.srv.room(code).savedAt, savedAt);
    await game.back(people);
    assert.equal((await until(people[0], (msg) => msg.room.phase === 'playing')).room.code, code);
  });
  for (const [name, spoil] of [
    ['de otra versión', (db) => db.prepare('UPDATE board_saved_rooms SET version = 99').run()],
    ['de hace una hora', (db) => db.prepare('UPDATE board_saved_rooms SET saved_at = saved_at - 3600000').run()],
    ['sin partida dentro', (db) => db.prepare("UPDATE board_saved_rooms SET state = json_remove(state, '$.game')").run()],
  ]) {
    it(`${name}: se tira y a quien vuelve se le dice`, async (t) => {
      const game = await restartable(t, { timings: SLOW }), people = await game.srv.players(2), code = await startMatch(people[0], [people[1]]);
      await game.srv.stop();
      await game.boot({ timings: SLOW });
      if (game.srv.room(code)) {                                                  // se estropea lo guardado entre un arranque y otro
        await game.srv.stop();
        const { default: Database } = await import('better-sqlite3');
        const file = join(game.root, 'data', readdirSync(join(game.root, 'data')).find((x) => /\.(db|sqlite3?)$/.test(x)));
        const db = new Database(file);
        assert.ok(spoil(db).changes > 0);
        db.close();
        await game.boot({ timings: SLOW });
      }
      assert.equal(game.srv.room(code), undefined);
      await game.back(people);
      for (const who of people) assert.deepEqual(await who.ws.waitFor('bd_room_left'), { t: 'bd_room_left', code, reason: 'restart_lost' });
      assert.equal(game.rows().length, 0);
      await openRoom(people[0], [people[1]]);
    });
  }
  it('cuenta borrada mientras estaba apagado, y modo apagado por el profe: no se rompe nada', async (t) => {
    const game = await restartable(t, { timings: SLOW }), people = await game.srv.players(3);
    await startMatch(people[0], people.slice(1));
    const spare = await game.srv.players(2), waiting = await openRoom(spare[0], [spare[1]]);
    await game.srv.stop();
    const { default: Database } = await import('better-sqlite3');
    const db = new Database(join(game.root, 'data', readdirSync(join(game.root, 'data')).find((x) => /\.(db|sqlite3?)$/.test(x))));
    db.pragma('foreign_keys = ON');
    db.prepare('DELETE FROM users WHERE id = ?').run(people[2].id);
    db.close();
    await game.boot({ timings: SLOW });
    await game.back(people.slice(0, 2));
    const on = await until(people[0], (msg) => msg.room.phase === 'playing');
    const gone = on.room.players.find((p) => p.id === last(people[2]).you.id);
    assert.equal(on.game.players.find((p) => p.id === gone.id).gone, true);
    assert.ok(!JSON.stringify(on).includes(people[2].username));
    assert.ok(game.srv.room(waiting), 'la otra sala también está');
  });
  it('lo guardado no se queda escrito en el disco con los nombres', async (t) => {
    const game = await restartable(t, { timings: SLOW }), people = [await game.srv.player({ username: 'Zanahoriola' }), await game.srv.player()];
    await startMatch(people[0], [people[1]]);
    await game.restart({ timings: SLOW });
    const dir = join(game.root, 'data');
    const saved = readdirSync(dir).filter((x) => /\.(db|sqlite)/.test(x)).map((x) => readFileSync(join(dir, x)).toString('latin1')).join('');
    assert.ok(!saved.includes('"pausedFrom"'), 'la sala se borra de verdad');
    assert.ok(eventsOf(people[0]).length > 0);
  });
});
