// El ajedrez cuando el servidor se apaga y se enciende (docs/AJEDREZ.md §6.2 y §16): relojes, propuestas y cuentas del freno; y la vuelta a una versión que no lo conoce.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { ASKS } from '../../shared/clasicos/ajedrez/opciones.js';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { roomProblems } from '../clasicos-forma.js';
import { SLOW, act, ask, last, ok, rid, startTableServer, until } from '../mesas-kit.js';

const mv = (text) => ({ type: 'move', from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null });
const TIMES = { ...SLOW, restartWaitMs: 400, awayShownMs: 40, aloneFinishMs: 100, emptyMs: 700, lobbySeatMs: 5000 };
let dir, srv, servers;
const start = async (opts = {}) => { srv = await startTableServer({ timings: TIMES, config: { DATA_DIR: dir }, ...opts }); servers.push(srv); };
beforeEach(async () => { servers = []; dir = mkdtempSync(join(tmpdir(), 'ajedrez-')); await start(); });
afterEach(async () => { for (const one of servers) { await one.close(); assert.deepEqual(one.warnings, []); } rmSync(dir, { recursive: true, force: true }); });
async function reboot(back, opts) { await srv.stop(); await start(opts); for (const who of back) await srv.connect(who); }
const pair = async (config = {}) => { const all = await srv.players(2), code = await srv.play(all[0], [all[1]], { game: 'chess', config: { white: 0, ...config } }); return [all, code]; };
const play = async (all, text) => { for (const one of text.split(' ')) { const who = all.find((x) => last(x).you.seat === last(x).clock.seat), { seq } = await ok(who, C2S.act, { turnSeq: last(who).turnSeq, move: mv(one) }); for (const x of all) await until(x, (m) => m.seq >= seq); } };
const say = async (who, move) => (await ask(who, C2S.act, { move })).ok;

describe('vuelve', () => {
  it('a mitad: cada reloj, la propuesta y las cuentas del freno; a quien le tocaba, 10 s; y el mismo rid no juega dos veces', async () => {
    const [all, code] = await pair({ time: '5+0' }), [ana, leo] = all, id = rid(); await play(all, 'e2e4 e7e5 g1f3 b8c6 f1c4');
    assert.equal(await say(ana, { type: 'ask', kind: 'later' }), true); await until(leo, (m) => m.state.ask); assert.equal(await say(leo, { type: 'no', n: 1 }), true); assert.equal(await say(leo, { type: 'ask', kind: 'later' }), true);
    const { turnSeq } = last(leo), move = { rid: id, turnSeq, move: mv('g8f6') }; await ok(leo, C2S.act, move); await until(ana, (m) => m.state.moves.length === 24 && m.state.ask?.seat === 1);
    const { t } = srv.room(code).engine; t.bank[1] = 123_456; t.clock.endsAt = Date.now() + 3000; t.bank[0] = t.clock.ms = 3000;          // a ana, que es a quien le toca, le quedan 3 s
    await reboot([ana]); const wait = await until(ana, (m) => m.phase === 'paused'); assert.deepEqual(roomProblems(wait), []); assert.deepEqual([wait.clock.endsAt, wait.alone, wait.clock.bank[1]], [null, null, 123_456]);
    assert.equal((await act(ana, mv('d2d3'))).code, 'not_now'); assert.equal(await say(ana, { type: 'yes', n: 2 }), false, 'en la pausa, nada');
    await srv.connect(leo); const going = await until(ana, (m) => m.phase === 'playing'); assert.deepEqual(roomProblems(going), []); assert.ok(going.clock.endsAt - going.now >= 9900 && going.clock.bank[0] <= 10_000);
    assert.deepEqual([going.state.moves, going.state.ask, going.state.left.later, last(leo).state.left.later, last(leo).state.can.later], ['e2e4e7e5g1f3b8c6f1c4g8f6', { n: 2, kind: 'later', seat: 1 }, ASKS.later.max - 1, ASKS.later.max - 1, false]);
    assert.deepEqual(await ask(leo, C2S.act, move).then((m) => [m.t, m.state.moves.length]), [S2C.room, 24]); assert.equal(await say(ana, { type: 'yes', n: 1 }), false, 'la de antes, no');
    await play(all, 'd2d3 d7d6'); assert.equal(last(leo).state.ask, null); await reboot(all); assert.equal((await until(leo, (m) => m.phase === 'playing')).state.left.later, 1, 'y otra vez');
  });
  it('una jugada que llega en la pausa se puede repetir igual al seguir; y rendirse, en la pausa, cuenta y se cobra', async () => {
    const [all, code] = await pair({ time: '5+0' }), [ana, leo] = all, id = rid(); await play(all, 'e2e4 e7e5 g1f3 b8c6'); const { turnSeq } = last(ana), move = { rid: id, turnSeq, move: mv('f1c4') };
    await reboot([ana]); await until(ana, (m) => m.phase === 'paused'); assert.equal((await ask(ana, C2S.act, move)).code, 'not_now');
    await srv.connect(leo); await until(ana, (m) => m.phase === 'playing'); assert.equal((await ask(ana, C2S.act, move)).t, S2C.room); assert.ok((await until(leo, (m) => m.state.moves.length === 20)).state.moves.endsWith('f1c4'));
    await ask(ana, C2S.act, move); assert.equal(srv.room(code).engine.t.state.game.moves.length, 20, 'y una sola vez');
    await reboot([leo]); await until(leo, (m) => m.phase === 'paused'); assert.equal(await say(leo, { type: 'resign' }), true); const { final } = await until(leo, (m) => m.phase === 'finished'); assert.deepEqual([final.reason, final.winners], ['resign', [0]]);
    assert.deepEqual(srv.classics.calls.settle.at(-1).people.map((p) => [p.left, p.acts]), [[false, 3], [false, 2]]);
  });
  it('en la primera jugada, sin reloj y con «no contesta», y ya acabada', async () => {
    const [one, codeOne] = await pair({ time: '10+0' }), [two, codeTwo] = await pair({ time: 'none' }), [three] = await pair({}); await play(two, 'e2e4'); srv.hub.run(srv.room(codeTwo), () => { const { clock } = srv.room(codeTwo).engine.t; clock.askAt = null; clock.endsAt = clock.loseAt = Date.now() - 1; srv.room(codeTwo).engine.tick(); }); assert.equal((await until(two[0], (m) => m.state.late !== null)).state.late, 1);
    await play(three, 'f2f3 e7e5 g2g4 d8h4'); assert.equal(last(three[0]).final.reason, 'mate'); await reboot([...one, ...two, ...three]);
    const first = await until(one[0], (m) => m.phase === 'playing'); assert.deepEqual([first.code, first.clock.kind, first.clock.bank], [codeOne, 'first', [600_000, 600_000]]); assert.ok(first.clock.endsAt - first.now > 100_000);
    const slow = await until(two[1], (m) => m.phase === 'playing'); assert.deepEqual([slow.state.late, slow.clock.bank, slow.clock.endsAt], [1, null, null]); assert.equal(await say(two[1], { type: 'still' }), true); await play(two, 'e7e5');
    const over = await until(three[1], (m) => m.phase === 'finished'); assert.deepEqual([over.final.reason, over.final.winners, over.state.moves], ['mate', [1], 'f2f3e7e5g2g4d8h4']); for (const who of three) await ok(who, C2S.again, { yes: true });
  });
  it('si solo vuelve una, sigue a los 30 s y 45 después puede terminar; si no vuelve nadie, se guarda sin que gane nadie', async () => {
    const [all] = await pair({ time: '10+0' }), [gone, codeGone] = await pair({ time: '10+0' }), [ana] = all; for (const people of [all, gone]) await play(people, 'e2e4 e7e5 g1f3'); await reboot([ana]);
    const alone = await until(ana, (m) => m.phase === 'playing' && m.alone); assert.equal(alone.alone.canFinishAt - alone.alone.since, TIMES.aloneFinishMs); await until(ana, () => Date.now() > alone.alone.canFinishAt + 5); await ok(ana, C2S.finish);
    assert.deepEqual((({ reason, winners }) => [reason, winners])(last(ana).final), ['gone', [0]]); for (let i = 0; i < 300 && srv.room(codeGone); i++) await new Promise((resolve) => setTimeout(resolve, 10));
    const paid = srv.classics.calls.settle.find((x) => x.reason === 'alone'); assert.deepEqual([paid.winners, paid.people.map((p) => p.record.moves)], [[], ['e2e4e7e5g1f3', 'e2e4e7e5g1f3']]);
  });
});

it('la versión anterior, sin ajedrez, arranca con una mesa de ajedrez guardada: esa se pierde y se dice; las cartas siguen', async () => {
  const [all, code] = await pair({}), eva = await srv.player(), nil = await srv.player(); await play(all, 'e2e4 e7e5'); const cards = await srv.open(eva, [], { game: 'cards' }); await ask(nil, C2S.queue, { game: 'chess' });
  await reboot([], { beforeListen(created) { const { tableRooms: hub } = created.services; delete hub.games.chess; delete hub.extras.chess; } });
  for (const who of [...all, eva, nil]) await srv.connect(who, { mesas: '1' });
  for (const who of all) assert.deepEqual((({ code: which, reason }) => [which, reason])(await until(who, () => true, { t: S2C.left })), [code, 'lost']);
  assert.equal((await until(eva, (m) => m.code === cards)).phase, 'lobby'); assert.equal(last(nil), undefined); assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM classic_saved_tables').get().n, 0);
  assert.equal((await ok(all[0], C2S.create, { game: 'cards' })).phase, 'lobby', 'y pueden jugar a otra cosa'); await reboot([]); assert.equal(srv.hub.rooms.size, 2, 'de vuelta a la nueva, todo sigue');
});
