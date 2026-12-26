// Clásicos · las mesas sobreviven a una actualización del servidor (docs/CLASICOS.md §15): se apaga de verdad y se vuelve a encender con la misma base.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import Database from 'better-sqlite3';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { createRng } from '../../server/lib/rng.js';
import { SAVE_VERSION } from '../../server/realtime/tables-lib/restart.js';
import { leakProblems, roomProblems } from '../clasicos-forma.js';
import { SLOW, act, ask, fails, last, nextMove, ok, sleep, startTableServer, trivia, until } from '../mesas-kit.js';

const TIMES = { ...SLOW, lobbySeatMs: 400, restartWaitMs: 300, awayShownMs: 40, emptyMs: 600 };
let dir, srv;
const servers = [];
const start = async () => { srv = await startTableServer({ timings: TIMES, config: { DATA_DIR: dir } }); servers.push(srv); };
before(async () => { dir = mkdtempSync(join(tmpdir(), 'tg-mesas-')); await start(); });
after(async () => { for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); });
/** Se apaga (los sockets los corta él, como en la realidad), se toca lo guardado si hace falta, y se enciende. Los de `back` vuelven. */
async function reboot(back = [], { meddle } = {}) {
  await srv.stop();
  assert.deepEqual(srv.warnings, []);
  if (meddle) { const db = new Database(join(dir, 'trivigalaxia.db')); meddle(db); db.close(); }
  await start();
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM classic_saved_tables').get().n, 0, 'lo guardado se borra al recuperarlo');
  for (const who of back) await srv.connect(who);
}
const people = (n, overrides) => srv.players(n, overrides);
/** Juega hasta que pase algo en la partida. */
async function playTo(code, all, where, seed) {
  const rnd = createRng(seed), room = srv.room(code);
  for (let i = 0; i < 600 && !where(room.engine.t.state, room); i++) {
    const { clock, state } = room.engine.t;
    assert.ok(clock && clock.seat !== null, 'ha acabado antes de que pasara');
    await ok(all[clock.seat], C2S.act, { turnSeq: room.turnSeq, move: nextMove(state, clock.seat, rnd) });
  }
  assert.ok(where(room.engine.t.state, room), 'no ha pasado');
  return room;
}

describe('una mesa vuelve', () => {
  it('en espera: con su código, sus opciones, sus expulsados y cada cual en su sitio; quien no vuelve lo pierde', async () => {
    const [ana, leo, eva] = await people(3), code = await srv.open(ana, [leo, eva], { game: 'cards', config: { calc: false, hand: 5 } });
    await ok(ana, C2S.kick, { id: 'p3' });
    await reboot([ana, eva]);
    const room = await until(ana, (m) => m.code === code);
    assert.deepEqual([room.phase, room.config.hand, room.you.host, room.people.map((p) => p.connected)], ['lobby', 5, true, [true, false]]);
    await fails(eva, C2S.join, { code }, 'banned');
    assert.equal((await until(ana, (m) => m.people.length === 1, { timeout: 2000 })).people[0].id, 'p1');
    await ok(ana, C2S.leave);
  });
  it('jugando: parada hasta que vuelven, con la misma mano y nada ajeno a la vista; y el mismo rid no se repite', async () => {
    const all = await people(3), [ana] = all, code = await srv.play(ana, all.slice(1), { game: 'cards', config: { calc: false }, starter: 0 });
    // de quien sea el turno: la primera carta puede saltarse a alguien
    const { seat } = srv.room(code).engine.t.clock, mover = all[seat], move = { rid: 'tantesx-3', turnSeq: last(mover).turnSeq, move: nextMove(srv.room(code).engine.t.state, seat, createRng('x')) };
    await ok(mover, C2S.act, move);
    const { seq } = srv.room(code), before = await until(ana, (m) => m.seq === seq), { gameId } = srv.room(code);
    await reboot(all.slice(0, 2));
    const waiting = await until(ana, (m) => m.phase === 'paused');
    assert.deepEqual([waiting.alone, waiting.clock.endsAt, waiting.state.you.hand, waiting.seq > before.seq], [null, null, before.state.you.hand, true]);
    assert.deepEqual([roomProblems(waiting), leakProblems(waiting, srv.room(code).engine.t.state, 0)], [[], []]);
    assert.equal(srv.hub.tableOf(ana.id).code, code);
    await srv.connect(all[2]);
    const going = await until(ana, (m) => m.phase === 'playing');
    assert.ok(going.clock.endsAt - going.now >= 10_000 && going.people.every((p) => p.connected));
    const again = await ask(mover, C2S.act, move);
    assert.deepEqual([again.t, again.state?.counts], [S2C.room, going.state.counts], 'la petición de antes del reinicio no se juega otra vez');
    assert.equal(srv.room(code).gameId, gameId);
    for (const who of all) await ok(who, C2S.leave);
  });
  it('a los 30 s sigue con dos; con una sola, se queda a solas', async () => {
    const all = await people(3), code = await srv.play(all[0], all.slice(1), { game: 'cards', config: { calc: false } });
    await reboot(all.slice(0, 2));
    const going = await until(all[0], (m) => m.phase === 'playing', { timeout: 2000 });
    assert.deepEqual([going.people.map((p) => p.connected), going.code], [[true, true, false], code]);
    await reboot(all.slice(0, 1));
    const alone = await until(all[0], (m) => m.alone !== null, { timeout: 2000 });
    assert.equal(alone.phase, 'paused');
    await reboot(all.slice(0, 2));                         // otra vez, estando a solas
    assert.equal((await until(all[0], (m) => m.phase === 'playing', { timeout: 2000 })).alone, null);
    for (const who of all.slice(0, 2)) await ok(who, C2S.leave);
  });
  it('con alguien calculando y un «¿Y tú?» abierto: la misma operación, sin enseñarla', async () => {
    const all = await people(3, { grade: 4 }), code = await srv.play(all[0], all.slice(1), { game: 'cards', config: { calc: true } });
    await playTo(code, all, (s) => s.r.phase === 'solve', 'calc');
    const { seat } = srv.room(code).engine.t.clock, solver = all[seat], other = all[(seat + 1) % 3], { ask: before } = (await until(solver, (m) => m.state.phase === 'solve')).state;
    await reboot(all);
    const now = await until(solver, (m) => m.phase === 'playing');
    assert.deepEqual(now.state.ask, before);
    const theirs = await until(other, (m) => m.phase === 'playing');
    assert.deepEqual([theirs.state.ask.text, leakProblems(theirs, srv.room(code).engine.t.state, (seat + 1) % 3)], [undefined, []]);
    assert.equal((await act(solver, nextMove(srv.room(code).engine.t.state, seat, () => 0), now.turnSeq)).t, S2C.room);
    assert.equal(srv.classics.calls.calc.at(-1).ok, true);
    for (const who of all) await ok(who, C2S.leave);
  });
  it('dudando de un +4, con una ventana abierta y entre rondas', async () => {
    const all = await people(2), code = await srv.play(all[0], [all[1]], { game: 'cards', config: { calc: false, match: 'three' }, starter: 0 });
    let room = srv.room(code);
    const set = (seat, hand) => { const { r } = room.engine.t.state; Object.assign(r, { hands: r.hands.with(seat, hand), pile: ['r7.1'], color: 'red', turn: seat, phase: 'play', dir: 1, late: [], drawn: null, debt: null }); room.engine.t.clock.seat = seat; room.engine.t.clock.kind = 'play'; };
    set(0, ['w+4.1', 'g5.1', 'g6.1']);
    await ok(all[0], C2S.act, { turnSeq: room.turnSeq, move: { type: 'play', card: 'w+4.1', color: 'blue' } });
    assert.equal(room.engine.t.clock.kind, 'doubt');
    await reboot(all);
    room = srv.room(code);
    const asked = await until(all[1], (m) => m.phase === 'playing');
    assert.deepEqual([asked.clock.kind, asked.state.doubt], ['doubt', { by: 0, color: 'red' }]);
    await ok(all[1], C2S.act, { turnSeq: asked.turnSeq, move: { type: 'accept' } });
    set(1, ['r1.1', 'y5.1']);
    await ok(all[1], C2S.act, { turnSeq: room.turnSeq, move: { type: 'play', card: 'r1.1' } });
    const [w] = (await until(all[0], (m) => m.windows.length > 0)).windows, before = srv.room(code).engine.t.windows[w.key].endsAt - srv.ctx.now();
    await reboot(all);
    room = srv.room(code);
    const open = await until(all[0], (m) => m.phase === 'playing');
    assert.equal(open.windows[0].key, w.key);
    assert.ok(Math.abs(open.windows[0].until - open.now - before) < 1500, 'le queda lo mismo');
    assert.equal((await ok(all[0], C2S.act, { move: { type: 'catch', window: w.key } })).ok, true);
    set(0, ['r2.1']);
    await ok(all[0], C2S.act, { turnSeq: room.turnSeq, move: { type: 'play', card: 'r2.1' } });
    assert.equal((await until(all[1], (m) => m.clock?.kind === 'between')).state.round.winners[0], 0);
    await reboot(all);
    const pause = await until(all[1], (m) => m.phase === 'playing');
    assert.deepEqual([pause.clock.kind, pause.clock.seat, roomProblems(pause)], ['between', null, []]);
    for (const who of all) await ok(who, C2S.leave);
  });
  it('acabada: el final y los premios siguen ahí, y se puede jugar otra', async () => {
    const all = await people(2), code = await srv.play(all[0], [all[1]], { game: 'raya', starter: 0 });
    await ok(all[0], C2S.act, { move: { type: 'resign' } });
    const end = await until(all[1], (m) => m.phase === 'finished');
    await reboot(all);
    const now = await until(all[1], (m) => m.code === code);
    assert.deepEqual([now.phase, now.final, now.people.map((p) => p.wins)], ['finished', end.final, [0, 1]]);
    assert.equal(srv.classics.calls.settle.length, 0, 'no se paga otra vez');
    srv.hub.setTimings({ againMs: 30 });
    for (const who of all) await ok(who, C2S.again, { yes: true });
    assert.equal((await until(all[0], (m) => m.phase === 'playing')).state.x, 1);
    for (const who of all) await ok(who, C2S.leave);
  });
  it('la cola se rehace al volver', async () => {
    const [ana, leo] = await people(2), { since } = await ok(ana, C2S.queue, { game: 'cards', variants: ['calc'] });
    await reboot([ana, leo]);
    assert.deepEqual((({ state, variants, since: at }) => [state, variants, at])(await until(ana, () => true, { t: S2C.queue })), ['searching', ['calc'], since]);
    assert.equal(last(leo, S2C.queue), undefined);
    await ok(ana, C2S.queueLeave);
  });
});

describe('una mesa no vuelve', () => {
  const lost = async (who, code) => { assert.deepEqual((({ reason, code: c }) => [reason, c])(await until(who, () => true, { t: S2C.left })), ['lost', code]); assert.ok(!srv.room(code)); assert.equal((await ok(who, C2S.create, { game: 'raya' })).phase, 'lobby'); await ok(who, C2S.leave); };
  const playing = async () => { const all = await people(2); return [all, await srv.play(all[0], [all[1]], { game: 'raya' })]; };
  it('de hace más de 15 min, de otra versión o estropeada: se dice con cariño y el servidor arranca', async () => {
    for (const sql of [`UPDATE classic_saved_tables SET saved_at = ${Date.now() - 16 * 60_000}`, `UPDATE classic_saved_tables SET version = ${SAVE_VERSION + 1}`, "UPDATE classic_saved_tables SET state = json_remove(state, '$.room.engine')", "UPDATE classic_saved_tables SET state = json_set(state, '$.room.game', 'nada')"]) {
      const [all, code] = await playing();
      await reboot(all, { meddle: (db) => db.exec(sql) });
      for (const who of all) await lost(who, code);
    }
  });
  it('si otro juego tiene ya ese código, o esa persona está en otro sitio', async () => {
    const [ana, leo] = await people(2), { room: { code } } = await trivia(ana, 'room_create', { mode: 'private' }), mine = await srv.open(leo, [], { game: 'raya' });
    await reboot([leo], { meddle: (db) => db.prepare("UPDATE classic_saved_tables SET state = json_set(state, '$.room.code', ?)").run(code) });
    assert.ok(srv.services.online.rooms.has(code) && !srv.room(code) && !srv.room(mine));
    await lost(leo, code);
  });
  it('no vuelve nadie: se cierra, se paga lo hecho y no queda nada', async () => {
    await playing();
    await reboot();
    assert.equal(srv.hub.rooms.size, 1);
    for (let i = 0; i < 300 && srv.hub.rooms.size; i++) await sleep(5);
    assert.deepEqual([srv.hub.rooms.size, srv.hub.seats.size, srv.classics.calls.settle.length], [0, 0, 1]);
  });
  it('mientras tanto se ha borrado una cuenta, o se le ha quitado el permiso', async () => {
    const all = await people(4), code = await srv.play(all[0], all.slice(1), { game: 'cards', config: { calc: false } });
    await reboot([all[0], all[3]], { meddle: (db) => { db.pragma('foreign_keys = OFF'); db.prepare('DELETE FROM users WHERE id = ?').run(all[1].id); db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(all[2].id); } });
    const now = await until(all[0], (m) => m.phase === 'playing');
    assert.deepEqual([now.code, now.state.gone, now.people[1].name], [code, [false, true, true, false], 'Jugador eliminado']);
    for (const who of [all[0], all[3]]) await ok(who, C2S.leave);
  });
  it('el profe lo ha apagado: lo que se jugaba, sigue; lo que esperaba, no', async () => {
    const [all, code] = await playing(), [eva] = await people(1), waiting = await srv.open(eva, [], { game: 'raya' });
    srv.services.control.update(null, { modes: { classics: false } });
    assert.ok(!srv.room(waiting));
    await reboot(all);
    assert.equal((await until(all[0], (m) => m.phase === 'playing')).code, code);
    srv.services.control.update(null, { modes: { classics: true } });
  });
});
