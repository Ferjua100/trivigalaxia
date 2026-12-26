// El ajedrez por la red: salas, cola, mirar, reinicio, revancha e interruptores (docs/AJEDREZ.md §4 a §7 y §10).
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { C2S, LIMITS, S2C } from '../../shared/clasicos/online.js';
import { createRng } from '../../server/lib/rng.js';
import { legalMoves } from '../../shared/clasicos/ajedrez/reglas.js';
import { SLOW, act, ask, fails, last, ok, startTableServer, until } from '../mesas-kit.js';

const mv = (text) => ({ type: 'move', from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null });
describe('ajedrez por la red', () => {
  let srv, dir;
  const start = async () => { srv = await startTableServer({ timings: { ...SLOW, againMs: 4000, againAllMs: 1000, awayShownMs: 40, queueMs: 30_000, restartWaitMs: 300, lobbySeatMs: 400 }, config: { DATA_DIR: dir } }); };
  before(async () => { dir = mkdtempSync(join(tmpdir(), 'ajedrez-')); await start(); });
  after(async () => { await srv.close(); rmSync(dir, { recursive: true, force: true }); });
  const play = async (players, text) => { for (const one of text.split(' ')) { const w = players.find((who) => last(who).you.seat === last(who).clock.seat), other = players.find((who) => who !== w), reply = await act(w, mv(one)); assert.equal(reply.t, S2C.room, JSON.stringify(reply)); if (reply.phase === 'playing') await until(other, (m) => m.seq >= reply.seq); } };
  const begin = (players, config) => srv.play(players[0], [players[1]], { game: 'chess', config });

  it('con código: color elegido, alguien mirando, jugadas falsas, mismo rid, mate, lo que se apunta y revancha en cuanto dicen que sí con los colores cambiados', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await begin([ana, leo], { time: '10+0', white: 1 });
    const seen = await ok(eva, C2S.watch, { code }); assert.deepEqual([seen.you.seat, seen.state.white, seen.state.moves, seen.state.can], [null, 1, '', null]);
    for (const move of [mv('e2e4'), { type: 'resign' }, { type: 'ask', kind: 'draw' }]) await fails(eva, C2S.act, { turnSeq: seen.turnSeq, move }, 'not_now');
    assert.equal((await act(ana, mv('e7e5'))).code, 'not_your_turn'); assert.equal((await act(leo, mv('e2e5'))).code, 'illegal');
    for (const move of [{ type: 'move' }, { type: 'move', from: {}, to: [] }, { type: 'move', from: '__proto__', to: 'e4' }, { type: 'nada' }]) assert.equal((await act(leo, move)).t, 'error');
    await play([ana, leo], 'e2e4 e7e5 f1c4 b8c6');
    const { turnSeq } = last(leo), rid = 'tdoblex-1'; for (let i = 0; i < 2; i++) await ok(leo, C2S.act, { rid, turnSeq, move: mv('d1h5') });
    assert.equal(last(leo).state.moves.length, 20); await until(ana, (m) => m.seq === last(leo).seq); await play([ana, leo], 'g8f6 h5f7');
    const end = await until(ana, (m) => m.phase === 'finished'); assert.deepEqual([end.final.reason, end.final.winners, end.final.bank.length], ['mate', [1], 2]);
    const paid = srv.services.classics.calls.settle.at(-1); assert.equal(paid.game, 'chess'); assert.deepEqual(paid.people.map((p) => [p.record.color, p.record.plies, p.counts.mate, p.acts]), [['b', 7, 0, 3], ['w', 7, 1, 4]]);
    const t = Date.now(); await ok(ana, C2S.again, { yes: true }); await ok(leo, C2S.again, { yes: true }); assert.equal((await until(leo, (m) => m.people.every((p) => p.again))).clock.ms, 1000);
    const again = await until(ana, (m) => m.phase === 'playing'); assert.ok(Date.now() - t < 3500); assert.deepEqual([again.state.white, again.state.moves], [0, '']); assert.equal((await until(eva, (m) => m.phase === 'playing')).you.seat, null);
    for (const who of [ana, leo, eva]) await ask(who, C2S.leave); assert.deepEqual(srv.warnings, []);
  });
  it('proponer, y salir a propósito es rendirse antes de irse', async () => {
    const all = await srv.players(2); await begin(all, { time: 'none' }); await play(all, 'e2e4 e7e5');
    const [ana, leo] = all, did = await ask(ana, C2S.act, { move: { type: 'ask', kind: 'later' } }); assert.deepEqual([did.t, did.ok], [S2C.did, true]);
    const { ask: open } = (await until(leo, (m) => m.state.ask)).state; await ask(leo, C2S.act, { move: { type: 'no', n: open.n } }); await until(ana, (m) => !m.state.ask);
    await ask(ana, C2S.act, { move: { type: 'resign' } }); await ok(ana, C2S.leave);
    const end = await until(leo, (m) => m.phase === 'finished'); assert.deepEqual([end.final.reason, end.final.winners], ['resign', [last(leo).you.seat]]); await ok(leo, C2S.leave); assert.deepEqual(srv.warnings, []);
  });
  it('buscar rival: con dos, ya; cuatro son dos mesas; y nadie puede mirar', async () => {
    const all = await srv.players(4), t = Date.now(); for (const who of all) await ask(who, C2S.queue, { game: 'chess', variants: ['classic'] });
    for (const who of all) await until(who, (m) => m.phase === 'playing'); assert.ok(Date.now() - t < 5000); assert.equal(new Set(all.map((who) => last(who).code)).size, 2);
    for (const who of all) { const { people, config, quick } = last(who); assert.deepEqual([people.length, config.time, config.watch, quick], [2, '10+0', false, true]); await ask(who, C2S.leave); } assert.deepEqual(srv.warnings, []);
  });
  it('se apaga a mitad y se enciende: misma partida, misma propuesta', async () => {
    const all = await srv.players(2), code = await begin(all, { time: '15+10' }); await play(all, 'e2e4 c7c5 g1f3'); await ask(all[0], C2S.act, { move: { type: 'ask', kind: 'later' } });
    await srv.stop(); await start(); for (const who of all) await srv.connect(who);
    for (const who of all) { const m = await until(who, (x) => x.phase === 'playing' && x.code === code); assert.deepEqual([m.state.moves, m.state.ask.kind], ['e2e4c7c5g1f3', 'later']); }
    await play(all, 'd7d6'); for (const who of all) await ask(who, C2S.leave); assert.deepEqual(srv.warnings, []);
  });
  it('su interruptor apaga solo lo suyo: fuera la cola y las salas en espera de ajedrez; lo empezado termina', async () => {
    const [ana, leo, eva, nil, zoe] = await srv.players(5), { control } = srv.services;
    await begin([ana, leo], {}); await play([ana, leo], 'e2e4'); const wait = await ok(eva, C2S.create, { game: 'chess', config: {} }), cards = await ok(nil, C2S.create, { game: 'cards', config: {} }); await ask(zoe, C2S.queue, { game: 'chess', variants: ['classic'] });
    const real = control.isModeOn, off = (mode) => mode !== 'chess' && real(mode); srv.ctx.services.control = { ...control, isModeOn: off, assertMode: (mode) => { if (!off(mode)) throw Object.assign(new Error('mode_off'), { code: 'mode_off' }); } }; srv.hub.controlChanged();
    assert.equal(srv.room(wait.code), undefined); assert.ok(srv.room(cards.code)); assert.equal((await until(zoe, (m) => m.state === 'out', { t: S2C.queue })).reason, 'mode_off'); await play([ana, leo], 'e7e5');
    srv.ctx.services.control = control; for (const who of [ana, leo, nil]) await ask(who, C2S.leave);
  });
  it('lo que ocupa: hasta 380 medias jugadas, menos del tope', async () => {
    const all = await srv.players(2), code = await begin(all, { time: 'none' }), room = srv.room(code), rnd = createRng('red'), { engine } = room, sizes = {};
    for (let n = 1; !engine.over(); n++) { const list = legalMoves(engine.t.state.game.pos), one = list[Math.floor(rnd() * list.length)]; srv.hub.run(room, () => engine.act(engine.t.clock.seat, { type: 'move', ...one }, room.turnSeq)); if (n % 100 === 0 || n === 380) sizes[n] = JSON.stringify(srv.hub.views.roomFor(room, [...room.members.values()][0])).length; }
    if (process.env.AJEDREZ_PARTIDAS) console.log('# bytes de tb_room:', JSON.stringify(sizes)); for (const [n, size] of Object.entries(sizes)) if (n <= 380) assert.ok(size < LIMITS.roomBytes, `${n}: ${size}`); for (const who of all) await ask(who, C2S.leave);
  });
});
