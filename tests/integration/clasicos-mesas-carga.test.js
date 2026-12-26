// Clásicos · muchas mesas a la vez (docs/CLASICOS.md §5.6): 120 como tope, y que crear, jugar y cerrar mil no deje nada detrás.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import v8 from 'node:v8';
import vm from 'node:vm';
import { C2S, LIMITS } from '../../shared/clasicos/online.js';
import { createRng } from '../../server/lib/rng.js';
import { SLOW, fails, nextMove, ok, startTableServer } from '../mesas-kit.js';

let srv;
before(async () => { srv = await startTableServer({ timings: SLOW }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
v8.setFlagsFromString('--expose_gc');
const gc = vm.runInNewContext('gc');
const heapMb = () => { gc(); gc(); return process.memoryUsage().heapUsed / 1e6; };
const blank = () => srv.hub.createTable({ game: 'raya', config: srv.hub.games.raya.config.defaults() });

describe('muchas mesas', () => {
  it('caben 120; la 121 espera su turno, y una acabada y sin nadie deja sitio', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.play(ana, [leo], { game: 'raya' });
    for (let i = 1; i < LIMITS.tables; i++) blank();
    assert.equal(new Set(srv.hub.rooms.keys()).size, LIMITS.tables);
    await fails(eva, C2S.create, { game: 'cards' }, 'tables_full');
    await ok(ana, C2S.act, { move: { type: 'resign' } });
    await fails(eva, C2S.create, { game: 'cards' }, 'tables_full');
    await srv.drop(ana); await srv.drop(leo);
    assert.equal((await ok(eva, C2S.create, { game: 'cards' })).phase, 'lobby');
    assert.ok(!srv.room(code));
    for (const room of [...srv.hub.rooms.values()]) srv.hub.closeRoom(room, 'closed');
    assert.deepEqual([srv.hub.rooms.size, srv.hub.seats.size, srv.hub.timers.size], [0, 0, 0]);
  });
  it('mil mesas creadas, jugadas y cerradas: la memoria se queda igual', async () => {
    const people = [];
    for (let i = 0; i < 4; i++) people.push(await srv.registerUser());
    const { hub } = srv, rnd = createRng('mil');
    /** Una conexión de mentira: lo que mira el hub, y nada más. */
    const conns = people.map(({ id }) => ({ key: `u${id}`, userId: id, ip: '1', tables: 1, open: true, send(msg) { JSON.stringify(msg); }, close() {} }));
    const round = () => {
      const room = hub.createRoom(conns[0], 'cards', { calc: true });
      for (const conn of conns.slice(1)) hub.joinRoom(conn, room.code);
      hub.start(room);
      for (let k = 0; k < 12 && room.phase === 'playing'; k++) { const { clock, state } = room.engine.t; hub.play(room, () => room.engine.act(clock.seat, nextMove(state, clock.seat, rnd), room.turnSeq)); }
      for (const conn of conns) { const seat = hub.seatOfKey(conn.key); if (seat) hub.leave(seat.room, seat.member); }
      srv.classics.calls.settle.length = srv.classics.calls.calc.length = srv.classics.calls.track.length = 0;
    };
    for (let i = 0; i < 100; i++) round();
    const before = heapMb();
    for (let i = 0; i < 1000; i++) round();
    const grown = heapMb() - before;
    assert.deepEqual([hub.rooms.size, hub.seats.size, hub.timers.size], [0, 0, 0]);
    assert.ok(grown < 3, `ha crecido ${grown.toFixed(1)} MB`);
    console.log(`medida: tras 1000 mesas, ${grown.toFixed(2)} MB más`);
  });
});
