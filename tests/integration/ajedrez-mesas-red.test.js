// El ajedrez con mala red (docs/AJEDREZ.md §5 y §18): mensajes que tardan 300 y 1500 ms con el reloj al límite, los que se pierden, los que se cruzan y quien
// no contesta. La red lenta es de verdad: un cable entre medias que retrasa cada trozo y que se puede cortar.
import assert from 'node:assert/strict';
import { createServer, connect } from 'node:net';
import { once } from 'node:events';
import { after, before, describe, it } from 'node:test';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { SLOW, act, ask, last, ok, rid, sleep, startTableServer, until } from '../mesas-kit.js';

const mv = (text) => ({ type: 'move', from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null });
/** 5 minutos son 6 s, y los dos de la primera jugada, 2,4. La cortesía es la de verdad: 500 ms. */
const QUICKER = { ...SLOW, gameScale: 0.02, awayShownMs: 100, aloneFinishMs: 200 };
let srv;
before(async () => { srv = await startTableServer({ timings: QUICKER }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });

/** Un cable que tarda `line.ms` en cada sentido. `lose`: 'up' o 'down', lo que desde ahora no llega. */
async function wire() {
  const open = new Set(), line = { ms: 0, lose: null, cut() { for (const socket of open) socket.destroy(); }, async close() { line.cut(); server.close(); await once(server, 'close'); } };
  const server = createServer((from) => {
    const to = connect(srv.port, '127.0.0.1');
    for (const [a, b, way] of [[from, to, 'up'], [to, from, 'down']]) {
      open.add(a);
      a.on('data', (chunk) => { if (line.lose !== way) setTimeout(() => { if (!b.destroyed) b.write(chunk); }, line.ms); });
      a.on('error', () => {}); a.on('close', () => { open.delete(a); setTimeout(() => b.destroy(), line.ms); });
    }
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  line.url = `ws://127.0.0.1:${server.address().port}/ws`;
  return line;
}
/** Dos personas con la partida empezada; ana, con blancas y por ese cable. */
async function pair(t, ms, config = {}) {
  const [ana, leo] = await srv.players(2), line = await wire(), direct = srv.wsUrl;
  t.after(async () => { for (const who of [ana, leo]) { const seat = srv.hub.seatOfKey(`u${who.id}`); if (seat) srv.hub.leave(seat.room, seat.member); } await line.close(); });
  await ana.ws.close(); srv.wsUrl = line.url; await srv.connect(ana).finally(() => { srv.wsUrl = direct; });
  const code = await srv.open(ana, [leo], { game: 'chess', config: { time: '5+0', white: 0, ...config } });
  line.ms = ms; ana.ws.send({ t: C2S.start, rid: rid() }); await until(leo, (m) => m.phase === 'playing');
  return { ana, leo, line, code, room: srv.room(code) };
}
const mine = (who) => until(who, (m) => m.phase === 'playing' && m.clock.seat === m.you.seat);
const send = (who, move, turnSeq = last(who).turnSeq, id = rid()) => who.ws.send({ t: C2S.act, rid: id, turnSeq, move });
const opening = async ({ ana, leo }) => { await mine(ana); await ok(ana, C2S.act, { turnSeq: last(ana).turnSeq, move: mv('e2e4') }); await mine(leo); await act(leo, mv('e7e5')); await until(ana, (m) => m.state.moves.length === 8); };

describe('el reloj al límite', () => {
  it('con 300 ms de retraso: mandada antes de llegar a cero, vale; pero el tiempo no vuelve', async (t) => {
    const game = await pair(t, 300), { ana, leo } = game; await opening(game);
    const { endsAt } = last(ana).clock; await sleep(endsAt - Date.now() - 200); send(ana, mv('g1f3'));
    const seen = await until(leo, (m) => m.state.moves.endsWith('g1f3')); assert.deepEqual([seen.phase, seen.clock.bank[0]], ['playing', 0]); assert.ok(seen.now > endsAt, 'ha llegado dentro de la cortesía');
    await act(leo, mv('b8c6')); const end = await until(leo, (m) => m.phase === 'finished', { timeout: 2000 });
    assert.deepEqual([end.final.reason, end.final.winners, end.final.bank[0]], ['time', [1], 0], 'cada vez, 500 ms y nada más');
  });
  it('con 1500 ms: la que llega tarde no entra, y quien la manda ve el final, sin ningún fallo raro', async (t) => {
    const game = await pair(t, 5), { ana, leo, line } = game; await opening(game); const { endsAt } = last(ana).clock, id = rid(); line.ms = 1500;
    await sleep(endsAt - Date.now() - 700); send(ana, mv('g1f3'), undefined, id);
    const end = await until(ana, (m) => m.phase === 'finished', { timeout: 6000 }); assert.deepEqual([end.final.reason, end.final.winners, end.state.moves], ['time', [1], 'e2e4e7e5']); assert.ok(end.now - endsAt >= 500 && end.now - endsAt < 1500, `cortesía: ${end.now - endsAt} ms`);
    await until(ana, () => ana.ws.messages.some((m) => m.rid === id)); assert.equal(ana.ws.messages.find((m) => m.rid === id).code, 'not_now'); assert.equal(last(leo).phase, 'finished');
  });
  it('la primera jugada llega tarde: la partida no ha empezado, y nadie gana', async (t) => {
    const { ana, leo } = await pair(t, 1500); await mine(ana); send(ana, mv('e2e4'));
    const end = await until(leo, (m) => m.phase === 'finished', { timeout: 6000 }); assert.deepEqual([end.final.reason, end.final.winners, end.final.bank, end.state.moves], ['nostart', [], [6000, 6000], '']);
  });
  it('dos toques seguidos por la red lenta: entra una', async (t) => {
    const game = await pair(t, 300), { ana, leo } = game; await opening(game); const { turnSeq } = last(ana), [one, two] = [rid(), rid()];
    send(ana, mv('g1f3'), turnSeq, one); send(ana, mv('f1c4'), turnSeq, two); const reply = await (async () => { for (;;) { const m = ana.ws.messages.find((x) => x.rid === two); if (m) return m; await sleep(5); } })();
    assert.equal(reply.code, 'stale'); assert.equal(last(leo).state.moves, 'e2e4e7e5g1f3');
  });
});

describe('lo que se pierde', () => {
  it('la primera jugada no llega: al volver se manda la misma, entra una vez y no ha gastado reloj', async (t) => {
    const { ana, leo, line, room } = await pair(t, 5); srv.hub.setTimings({ gameScale: 1 }); room.engine.t.clock.endsAt += 60_000; t.after(() => srv.hub.setTimings(QUICKER));
    const { turnSeq } = await mine(ana), id = rid(); line.lose = 'up'; send(ana, mv('e2e4'), turnSeq, id); await sleep(150); line.cut(); await sleep(150);
    assert.equal(last(leo).state.moves, ''); assert.equal(last(leo).people[0].connected, false); await srv.connect(ana);
    for (let i = 0; i < 3; i++) assert.equal((await ask(ana, C2S.act, { rid: id, turnSeq, move: mv('e2e4') })).t, S2C.room);
    const seen = await until(leo, (m) => m.state.moves === 'e2e4'); assert.deepEqual(seen.clock.bank, [6000, 6000]); assert.equal(seen.alone, null);
  });
  it('llega la jugada y se pierde la respuesta: repetida no juega dos veces, ni aunque ya haya contestado el rival', async (t) => {
    const game = await pair(t, 5), { ana, leo, line } = game; await opening(game); const { turnSeq } = last(ana), id = rid();
    line.lose = 'down'; send(ana, mv('g1f3'), turnSeq, id); await until(leo, (m) => m.state.moves.endsWith('g1f3')); await act(leo, mv('b8c6')); line.cut(); await sleep(20); await srv.connect(ana);
    const reply = await ask(ana, C2S.act, { rid: id, turnSeq, move: mv('g1f3') }); assert.deepEqual([reply.t, reply.state.moves, reply.clock.seat], [S2C.room, 'e2e4e7e5g1f3b8c6', 0]);
    const lost = rid(); line.lose = null; for (let i = 0; i < 2; i++) { const did = await ask(ana, C2S.act, { rid: lost, move: { type: 'ask', kind: 'later' } }); assert.deepEqual([did.t, did.ok], [S2C.did, true], 'una propuesta repetida tampoco cuenta dos veces'); }
    assert.equal(last(ana).state.left.later, 1);
  });
});

describe('lo que se cruza', () => {
  it('propone mientras el otro mueve: la jugada entra igual, y es un no; el «sí» que llega tarde no acepta la siguiente', async (t) => {
    const game = await pair(t, 5, { time: 'none' }), { ana, leo } = game; await opening(game); await act(ana, mv('g1f3')); const { turnSeq } = await until(leo, (m) => m.state.moves.endsWith('g1f3'));
    await ask(ana, C2S.act, { move: { type: 'ask', kind: 'later' } }); const { n } = last(ana).state.ask;
    const reply = await ask(leo, C2S.act, { turnSeq, move: mv('b8c6') }); assert.equal(reply.t, S2C.room, 'con el turnSeq de antes de la propuesta'); assert.equal(reply.state.ask, null);
    assert.deepEqual(await ask(leo, C2S.act, { move: { type: 'yes', n } }).then(({ ok: yes, why }) => [yes, why]), [false, 'late']);
    await ask(leo, C2S.act, { move: { type: 'ask', kind: 'later' } }); assert.deepEqual(await ask(ana, C2S.act, { move: { type: 'yes', n } }).then((m) => m.ok), false); assert.equal(last(leo).phase, 'playing');
    await ask(ana, C2S.act, { move: { type: 'yes', n: last(leo).state.ask.n } }); assert.equal((await until(leo, (m) => m.phase === 'finished')).final.reason, 'adjourned');
  });
  it('las dos proponen lo mismo a la vez: hecho', async (t) => {
    const game = await pair(t, 60, { time: 'none' }), { ana, leo } = game; await opening(game);
    send(ana, { type: 'ask', kind: 'later' }); send(leo, { type: 'ask', kind: 'later' }); for (const who of [ana, leo]) assert.equal((await until(who, (m) => m.phase === 'finished')).final.reason, 'adjourned');
  });
});

describe('sin reloj y no contesta', () => {
  before(() => srv.hub.setTimings({ askHereMs: 250, giveUpMs: 400 })); after(() => srv.hub.setTimings({ askHereMs: 300_000, giveUpMs: 360_000 }));
  /** Hasta «Ana no contesta», pasando por «¿Sigues ahí?». */
  const silent = async (t) => { const game = await pair(t, 5, { time: 'none' }); await opening(game); await until(game.ana, (m) => m.clock?.endsAt && m.state.late === null); assert.equal((await until(game.leo, (m) => m.state.late !== null)).state.late, 0); return game; };
  it('«Terminar aquí»: gana quien espera; antes de tiempo, no', async (t) => {
    const game = await silent(t), { ana, leo } = game; assert.equal((await ask(ana, C2S.act, { move: { type: 'close' } })).ok, false); assert.equal((await ask(leo, C2S.act, { move: { type: 'close' } })).ok, true);
    assert.deepEqual((({ reason, winners }) => [reason, winners])((await until(ana, (m) => m.phase === 'finished')).final), ['gone', [1]]);
  });
  it('mover, «Sigo aquí» o tocar una pieza: se quita, y ya no se puede terminar', async (t) => {
    for (const sign of [(who) => act(who, mv('g1f3')), (who) => ask(who, C2S.act, { move: { type: 'still' } }), (who) => ok(who, C2S.here)]) {
      const { ana, leo } = await silent(t); assert.notEqual((await sign(ana)).t, 'error'); await until(leo, (m) => m.state.late === null); assert.deepEqual(await ask(leo, C2S.act, { move: { type: 'close' } }).then((m) => [m.ok, m.why]), [false, 'late']);
      for (const who of [ana, leo]) await ok(who, C2S.leave);
    }
  });
  it('esperar, y que nadie diga nada: se guarda sin que gane nadie', async (t) => { const { leo } = await silent(t); assert.deepEqual((({ reason, winners }) => [reason, winners])((await until(leo, (m) => m.phase === 'finished')).final), ['adjourned', []]); });
});
