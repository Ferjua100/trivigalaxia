// Torneo de ajedrez · LAS MESAS POR LOTES (docs/TORNEO-AJEDREZ.md §7.1, §7.2 en el lado de las mesas, y §4.8). Un lote de mentira hace de torneo: abre
// las mesas con tableRooms.startBatch y apunta los avisos. Las personas juegan por WebSocket con los `tb_…` de siempre.
// Que sin `batch` no cambia nada lo dicen las pruebas de cartas y de ajedrez, que pasan sin tocarlas.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { C2S, LIMITS, S2C } from '../../shared/clasicos/online.js';
import { replay } from '../../shared/clasicos/ajedrez/partida.js';
import { legalMoves } from '../../shared/clasicos/ajedrez/reglas.js';
import { S2C as CT } from '../../shared/clasicos/ajedrez/torneo-online.js';
import { createRng } from '../../server/lib/rng.js';
import { releaseElsewhere } from '../../server/realtime/lib/shared-seats.js';
import { BrokenTable } from '../../server/realtime/tables-lib/engine.js';
import { tableError } from '../../server/realtime/tables-lib/errors.js';
import { SLOW, act, ask, fails, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';
import { give } from '../emotes-kit.js';
import { boardsProblems } from '../torneo-ajedrez-forma.js';

const mv = (text) => ({ type: 'move', from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4]?.toLowerCase() ?? null });
const TIMINGS = { ...SLOW, awayShownMs: 40, batchFinishedMs: 500, bankLagMs: 20, resumeTurnMs: 200 };
/** Una partida al azar de `n` medias jugadas que no ha acabado. */
function randomGame(n, seed = 'lote') {
  for (let k = 0; k < 50; k++) {
    const rnd = createRng(`${seed}${k}`);
    let moves = '', game = replay('');
    while (!game.end && moves.length < n * 6) {
      const list = legalMoves(game.pos), one = list[Math.floor(rnd() * list.length)], next = moves + one.from + one.to + (one.promo ? one.promo.toUpperCase() : '');
      game = replay(next); moves = next;
      if (game.moves.match(/[a-h][1-8][a-h][1-8][QRBN]?/g).length === n) break;
    }
    if (!game.end) return game.moves;
  }
  throw new Error('no sale una partida tan larga');
}
const pliesOf = (moves) => (moves.match(/[a-h][1-8][a-h][1-8][QRBN]?/g) ?? []).length;

describe('torneo de ajedrez: las mesas por lotes', () => {
  let srv, dir, hub, n = 0;
  const start = async () => { srv = await startTableServer({ timings: TIMINGS, config: { DATA_DIR: dir } }); hub = srv.hub; { const connect = srv.connect; srv.connect = (who, query = {}) => connect(who, { ajedrez: '1', ...query }); } };
  before(async () => { dir = mkdtempSync(join(tmpdir(), 'lote-')); await start(); });
  after(async () => { await srv.close(); rmSync(dir, { recursive: true, force: true }); });

  /** Un lote de mentira: apunta los avisos. */
  function lot(extra = {}) {
    const id = `lote-${++n}`, seen = { id, ended: [], moved: [], broken: [] };
    hub.batches.set(id, { ended: (room, data) => seen.ended.push({ code: room.code, ...data }), moved: (room) => seen.moved.push(room.code), broken: (room) => seen.broken.push(room.code), ...extra });
    return seen;
  }
  /** Abre una mesa y sienta a las dos personas, que entran con `tb_resume`. */
  async function table(batch, [white, black], { time = '7+0', resume = null, paused = false, enter = true } = {}) {
    const { code } = hub.startBatch({ batch: batch.id, game: 'chess', config: { time, help: true }, users: [white.id, black.id], resume, paused });
    if (enter) for (const who of [white, black]) await ok(who, C2S.resume, { code });
    return code;
  }
  const play = async (players, text) => { for (const one of text.split(' ')) { const w = players.find((who) => last(who).you.seat === last(who).clock.seat), other = players.find((who) => who !== w), reply = await act(w, mv(one)); assert.equal(reply.t, S2C.room, JSON.stringify(reply).slice(0, 300)); if (reply.phase === 'playing') await until(other, (m) => m.seq >= reply.seq); } };
  const ended = (batch, code) => batch.ended.find((x) => x.code === code);
  const waitEnd = async (batch, code) => { for (let t = 0; t < 5000 && !ended(batch, code); t += 5) await sleep(5); assert.ok(ended(batch, code), 'tenía que haber avisado de que ha acabado'); return ended(batch, code); };
  const settled = (code) => srv.classics.calls.settle.filter((x) => x.gameId === code);

  it('los emotes, como en cualquier partida de ajedrez: calma al comer una pieza y para quien gana, también en una partida que sigue de otro día', async () => {
    const batch = lot(), players = await srv.players(2), [ana, leo] = players, saved = { moves: 'e2e4d7d5', bank: [170_000, 180_000], acts: [0, 0], playedMs: 0, gameId: 'cd'.repeat(12), asked: { draw: [0, 0], last: [null, null] } };
    give(srv, ana, 'risa', 'baile'); give(srv, leo, 'jaque');
    const code = await table(batch, players, { resume: saved }), room = hub.rooms.get(code), see = () => Promise.all(players.map((who) => until(who, (m) => m.seq === room.seq)));
    assert.deepEqual(players.map((who) => last(who).you.moment), [{}, {}]);
    await play(players, 'e4d5'); await see();
    assert.deepEqual([last(ana).you.moment.calma, last(ana).you.moment.hasta > srv.ctx.now(), last(leo).you.moment], [true, true, {}]);
    await fails(ana, C2S.emote, { kind: 'emote', em: 'risa' }, 'emote_wait');
    await ok(ana, C2S.emote, { kind: 'emote', em: 'baile' }); await ok(leo, C2S.emote, { kind: 'emote', em: 'jaque' });
    await ask(leo, C2S.act, { move: { type: 'resign' } });
    await waitEnd(batch, code); await see();
    assert.deepEqual(players.map((who) => Boolean(last(who).you.moment.delante)), [true, false]);
  });
  it('rendirse con 0 jugadas, irse con 0 jugadas y rendirse nada más seguir una guardada: gana siempre la otra persona', async () => {
    const batch = lot(), [ana, leo, eva, nil] = await srv.players(4);
    // rendirse sin haber movido nadie
    let code = await table(batch, [ana, leo]);
    assert.deepEqual((await ask(ana, C2S.act, { move: { type: 'resign' } })).ok, true);
    assert.deepEqual([(await waitEnd(batch, code)).won, ended(batch, code).reason, ended(batch, code).moves], ['b', 'resign', '']);
    const end = await until(leo, (m) => m.phase === 'finished' && m.code === code); assert.deepEqual([end.final.reason, end.final.winners], ['resign', [1]]);
    // irse a propósito, las negras y con una sola jugada hecha
    code = await table(batch, [eva, nil]); await play([eva, nil], 'e2e4'); await ok(nil, C2S.leave);
    assert.deepEqual([(await waitEnd(batch, code)).won, ended(batch, code).reason], ['w', 'gone']);
    // seguir una guardada de otro día (hoy, 0 jugadas) y rendirse: cuenta
    const [ivo, luz] = await srv.players(2), saved = { moves: 'e2e4e7e5g1f3', bank: [170_000, 180_000], acts: [0, 0], playedMs: 0, gameId: 'ab'.repeat(12), asked: { draw: [0, 0], last: [null, null] } };
    code = await table(batch, [ivo, luz], { resume: saved }); assert.equal(last(luz).state.moves, 'e2e4e7e5g1f3');
    await ask(luz, C2S.act, { move: { type: 'resign' } });
    assert.deepEqual([(await waitEnd(batch, code)).won, ended(batch, code).reason, ended(batch, code).gameId], ['w', 'resign', saved.gameId]);
    for (const reason of batch.ended.map((x) => x.reason)) assert.ok(!['nostart', 'adjourned', 'alone'].includes(reason), reason);
    assert.deepEqual(batch.broken, []); assert.deepEqual(srv.warnings, []);
  });

  it('close() no la paga, no la guarda y no la apunta como `alone`; al volver no queda nada suyo', async () => {
    const batch = lot(), [ana, leo] = await srv.players(2), code = await table(batch, [ana, leo]); await play([ana, leo], 'e2e4 e7e5 g1f3 b8c6');
    const { gameId } = srv.room(code), paid = srv.classics.calls.settle.length, kept = hub.batchPeek(code);
    assert.deepEqual([kept.moves, kept.acts, kept.gameId], ['e2e4e7e5g1f3b8c6', [2, 2], gameId]);
    const classics = srv.classics; await srv.stop();
    assert.equal(classics.calls.settle.length, paid, 'al apagar no se paga una mesa de torneo'); assert.ok(!classics.calls.settle.some((x) => x.gameId === gameId || x.reason === 'alone'));
    await start(); assert.equal(srv.db.prepare('SELECT COUNT(*) FROM classic_saved_tables').pluck().get(), 0); assert.equal(hub.rooms.size, 0); assert.equal(hub.seats.size, 0);
    assert.deepEqual(batch.ended, []);
  });

  it('rehacer con 0, 1 y 300 jugadas: mismas jugadas, mismos relojes, mismo identificador, y se sigue jugando', async () => {
    const batch = lot(), [ana, leo] = await srv.players(2);
    for (const moves of ['', 'e2e4', randomGame(300)]) {
      const first = moves === '' ? await table(batch, [ana, leo]) : await table(batch, [ana, leo], { resume: { moves, bank: [200_000, 190_000], acts: [0, 0], playedMs: 0, gameId: null, asked: null } });
      await sleep(30);
      const taken = hub.batchTake(first); assert.equal(srv.room(first), undefined); assert.equal(hub.batchTake(first), null);
      assert.deepEqual([taken.moves, pliesOf(taken.moves)], [moves, moves === '' ? 0 : moves === 'e2e4' ? 1 : 300]);
      for (const who of [ana, leo]) assert.equal((await until(who, (m) => m.code === first, { t: S2C.left })).reason, 'left');
      const code = await table(batch, [ana, leo], { resume: taken }), room = srv.room(code), again = hub.batchPeek(code);
      assert.equal(room.gameId, taken.gameId); assert.equal(again.moves, moves); assert.deepEqual(again.acts, taken.acts);
      for (const i of [0, 1]) assert.ok(Math.abs(again.bank[i] - taken.bank[i]) <= 1500, `reloj ${i}: ${again.bank[i]} y ${taken.bank[i]}`);
      const msg = last(ana); assert.deepEqual([msg.batch, msg.state.moves, msg.state.white, msg.clock.kind], [true, moves, 0, 'move'], 'al rehacerla no hay otra jugada gratis');
      const mover = [ana, leo][pliesOf(moves) % 2], { from, to, promo } = legalMoves(replay(moves).pos)[0]; assert.equal((await act(mover, { type: 'move', from, to, promo: promo ?? null })).t, S2C.room);
      assert.equal(pliesOf(hub.batchTake(code).moves), pliesOf(moves) + 1);
    }
    assert.deepEqual(batch.ended, []); assert.equal(srv.classics.calls.settle.filter((x) => x.reason === 'alone').length, 0); assert.deepEqual(srv.warnings, []);
  });

  it('rehecha a un paso del mate, paga como si no hubiera pasado nada: lo jugado hoy, el tiempo y el mismo identificador', async () => {
    const batch = lot(), [ana, leo] = await srv.players(2), gameId = 'c0ffee'.repeat(4);
    const code = await table(batch, [ana, leo], { resume: { moves: 'e2e4e7e5f1c4b8c6d1h5g8f6', bank: [300_000, 280_000], acts: [3, 3], playedMs: 150_000, gameId, asked: { draw: [1, 0], last: [3, null] } } });
    assert.deepEqual(hub.batchPeek(code).asked, { draw: [1, 0], last: [3, null] });
    await play([ana, leo], 'h5f7');
    const end = await waitEnd(batch, code); assert.deepEqual([end.won, end.reason, end.moves, end.gameId], ['w', 'mate', 'e2e4e7e5f1c4b8c6d1h5g8f6h5f7', gameId]);
    const paid = srv.classics.calls.settle.at(-1); assert.equal(paid.gameId, gameId); assert.ok(paid.durationMs >= 150_000 && paid.durationMs < 160_000, String(paid.durationMs));
    assert.deepEqual([paid.reason, paid.winners, paid.people.map((p) => [p.acts, p.record.plies, p.counts.mate, p.record.time, p.record.from])], ['mate', [0], [[4, 7, 1, '7+0', null], [3, 7, 0, '7+0', null]]]);
    assert.equal((await until(ana, (m) => m.phase === 'finished')).final.you.paid.win, true);
  });

  it('no se encuentra por su código, nadie manda, sin «otro día», sin «¡Otra!», y se cierra sola al poco de acabar', async () => {
    const batch = lot(), [ana, leo, eva] = await srv.players(3), code = await table(batch, [ana, leo]), msg = last(ana);
    assert.deepEqual([msg.batch, msg.host, msg.you.host, msg.pausedBy, msg.config.time, msg.config.watch, msg.state.can.later, msg.state.left.later, msg.clock.kind], [true, null, false, null, '7+0', false, false, 0, 'first']);
    for (const t of [C2S.join, C2S.watch]) await fails(eva, t, { code }, 'room_not_found');
    assert.equal(hub.roomInfo(code), null); assert.equal(hub.tableOf(ana.id), null);
    assert.equal((await srv.registerUser()).client && (await ana.client.get(`/api/online/rooms/${code}`)).status, 404);
    const session = await ok(ana, C2S.session); assert.deepEqual([session.table.code, session.table.batch], [code, true]);
    await ok(ana, C2S.join, { code }); assert.equal(hub.seats.get(`u${ana.id}`).room.code, code);            // quien juega sí vuelve con su código
    await play([ana, leo], 'e2e4 e7e5');
    assert.deepEqual((await ask(ana, C2S.act, { move: { type: 'ask', kind: 'later' } })).why, 'not_now');
    for (const [t, data, why] of [[C2S.config, { patch: { time: '5+0' } }, 'not_host'], [C2S.start, {}, 'not_host'], [C2S.kick, { id: 'p2' }, 'not_host'], [C2S.finish, {}, 'not_now'], [C2S.again, { yes: true }, 'wrong_phase']]) await fails(ana, t, data, why);
    await play([ana, leo], 'g1f3 b8c6 f1c4 f8c5 d2d3 d7d6 b1c3 g8f6');            // tablas sí se pueden proponer, como siempre: desde la quinta jugada suya
    assert.deepEqual([last(ana).state.can.draw, last(ana).state.can.later], [true, false]); await ask(ana, C2S.act, { move: { type: 'ask', kind: 'draw' } });
    const open = (await until(leo, (m) => m.state.ask)).state.ask; assert.equal(open.kind, 'draw'); await ask(leo, C2S.act, { move: { type: 'yes', n: open.n } });
    assert.deepEqual([(await waitEnd(batch, code)).won, ended(batch, code).reason], ['draw', 'agreed']);
    await until(ana, (m) => m.phase === 'finished'); await fails(ana, C2S.again, { yes: true }, 'not_now'); assert.equal(last(ana).clock, null);
    assert.equal((await until(ana, (m) => m.code === code, { t: S2C.left, timeout: 3000 })).reason, 'left'); assert.equal(srv.room(code), undefined); assert.equal(hub.seats.has(`u${ana.id}`), false);
    assert.deepEqual(srv.warnings, []);
  });

  it('la pausa de quien lleva el torneo no se quita porque salga y vuelva la gente; 2 minutos más; poner el resultado, también en pausa', async () => {
    const batch = lot(), [ana, leo, eva, nil] = await srv.players(4), code = await table(batch, [ana, leo]); await play([ana, leo], 'e2e4 e7e5');
    const before = hub.batchPeek(code).bank; assert.equal(hub.batchPause(code), true); assert.equal(hub.batchPause(code), false);
    const stopped = await until(leo, (m) => m.phase === 'paused'); assert.deepEqual([stopped.pausedBy, stopped.alone], ['host', null]);
    assert.equal((await act(ana, mv('g1f3'))).code, 'not_now');
    await srv.drop(ana); await sleep(120); await srv.connect(ana); assert.equal((await until(ana, (m) => m.code === code)).phase, 'paused');       // vuelve sola a su sitio, y sigue parada
    await srv.drop(leo); await srv.drop(ana); await sleep(150); for (const who of [ana, leo]) await srv.connect(who);
    assert.equal((await until(leo, (m) => m.code === code)).pausedBy, 'host'); const still = hub.batchPeek(code).bank; assert.ok(still.every((ms, i) => Math.abs(ms - before[i]) <= 3), `parada, los relojes no corren: ${still} y eran ${before}`);      // 3 ms de margen: al volver a parar tras el corte se redondea
    assert.equal(hub.batchTime(code, 120_000), true); assert.deepEqual(hub.batchPeek(code).bank, still.map((ms) => ms + 120_000));
    assert.equal(hub.batchResume(code), true); assert.equal(hub.batchResume(code), false); const going = await until(ana, (m) => m.phase === 'playing'); assert.equal(going.pausedBy, null);
    assert.ok(going.clock.bank[0] > before[0] + 110_000); await play([ana, leo], 'g1f3');
    // el resultado lo pone quien lleva el torneo: con la mesa parada (los 8 s de «Deshacer» son suyos) y sin que la partida de ajedrez haya acabado
    hub.batchPause(code); assert.equal(hub.batchEnd(code, 'nada'), false); assert.equal(hub.batchEnd(code, 'b'), true); assert.equal(hub.batchEnd(code, 'w'), false);
    assert.deepEqual([(await waitEnd(batch, code)).won, ended(batch, code).reason, ended(batch, code).moves], ['b', 'host', 'e2e4e7e5g1f3']);
    const end = await until(ana, (m) => m.phase === 'finished'); assert.deepEqual([end.final.reason, end.final.winners, end.pausedBy], ['host', [1], null]);
    assert.deepEqual(srv.classics.calls.settle.at(-1).winners, [1]);
    const other = await table(batch, [eva, nil]); hub.batchEnd(other, 'draw'); assert.deepEqual([(await waitEnd(batch, other)).won, ended(batch, other).reason], ['draw', 'hostDraw']);
    assert.deepEqual((await until(eva, (m) => m.phase === 'finished')).final.winners, []);
    for (const fn of ['batchPause', 'batchResume', 'batchPeek', 'batchTake']) assert.ok(!hub[fn](other), `${fn}: ya ha acabado`); assert.equal(hub.batchTime(other, 1000), false);
    assert.deepEqual(srv.warnings, []);
  });

  it('empieza ya parada si se pide (tras un reinicio), y al seguir le quedan unos segundos a quien le toca', async () => {
    const batch = lot(), [ana, leo] = await srv.players(2), code = await table(batch, [ana, leo], { paused: true, resume: { moves: 'e2e4', bank: [5000, 50], acts: [1, 0], playedMs: 9000, gameId: null, asked: null } });
    assert.deepEqual([last(leo).phase, last(leo).pausedBy], ['paused', 'host']); await sleep(120); hub.batchResume(code);
    const going = await until(leo, (m) => m.phase === 'playing'); assert.ok(going.clock.bank[1] >= 150, `le tocaba y tenía 50 ms: ahora ${going.clock.bank[1]}`); await play([ana, leo], 'e7e5'); hub.batchTake(code);
  });

  it('la primera jugada de la partida tiene un minuto aparte y luego corre su reloj; el reloj decide, y con las dos personas fuera no se cierra sola', async () => {
    const batch = lot(), [ana, leo, eva, nil] = await srv.players(4);
    hub.setTimings({ gameScale: 0.005, emptyMs: 150, aloneFinishMs: 50, aloneMaxMs: 150 });           // un minuto: 300 ms · 3+0: 900 ms
    try {
      const code = await table(batch, [ana, leo], { time: '3+0' }), first = last(leo); assert.deepEqual([first.clock.kind, first.clock.seat, first.clock.bank], ['first', 0, [900, 900]]);
      const running = await until(leo, (m) => m.clock?.kind === 'move', { timeout: 2000 }); assert.deepEqual([running.phase, running.clock.seat], ['playing', 0], 'pasado el minuto no se cierra: corre el reloj de las blancas');
      const end = await waitEnd(batch, code); assert.deepEqual([end.won, end.reason, end.bank[0]], ['b', 'time', 0]);
      assert.equal((await until(ana, (m) => m.phase === 'finished')).final.reason, 'time');
      // las negras no tienen jugada gratis, y a solas no hay «Terminar aquí» ni se da la mesa por vacía
      const other = await table(batch, [eva, nil], { time: '10+0' }); await play([eva, nil], 'e2e4'); assert.equal(last(nil).clock.kind, 'move');
      await srv.drop(eva); const alone = await until(nil, (m) => m.people[0].connected === false); assert.equal(alone.alone, null); await sleep(120); await fails(nil, C2S.finish, {}, 'not_now');
      await srv.drop(nil); await sleep(400); assert.ok(srv.room(other), 'sin nadie no se cierra: lo decide el torneo'); assert.equal(srv.room(other).phase, 'playing'); assert.equal(ended(batch, other), undefined);
      assert.ok(!srv.classics.calls.settle.some((x) => x.reason === 'alone')); hub.batchTake(other); for (const who of [eva, nil]) await srv.connect(who);
    } finally { hub.setTimings({ gameScale: 1, emptyMs: 180_000, aloneFinishMs: 45_000, aloneMaxMs: 180_000 }); }
    assert.deepEqual(srv.warnings, []);
  });

  it('avisa de cada jugada, y el tablero en pequeño cumple la forma de `ct_boards`', async () => {
    const batch = lot(), [ana, leo] = await srv.players(2), code = await table(batch, [ana, leo]);
    const boards = () => ({ t: CT.boards, serverTime: Date.now(), tables: [{ n: 1, ...hub.glance(code) }] });
    assert.deepEqual(boardsProblems(boards()), []); assert.deepEqual([hub.glance(code).p, hub.glance(code).l, hub.glance(code).t], [0, null, 'w']); assert.deepEqual(batch.moved, []);
    await play([ana, leo], 'e2e4 e7e5 d1h5 e8e7');
    assert.deepEqual(batch.moved, [code, code, code, code]); const seen = hub.glance(code); assert.deepEqual(boardsProblems(boards()), []);
    assert.deepEqual([seen.p, seen.l, seen.t, seen.k, seen.b.length, seen.b.slice(0, 16)], [4, 'e8e7', 'w', false, 64, 'rnbq.bnr' + 'ppppkppp']); assert.ok(seen.c[0] > 400_000 && seen.c[0] <= 420_000 && seen.c[1] <= 420_000);
    await play([ana, leo], 'h5e5'); assert.deepEqual([(await waitEnd(batch, code)).won, ended(batch, code).reason], ['w', 'mate']);
    assert.equal(batch.moved.length, 5); assert.deepEqual([hub.glance(code).k, hub.glance(code).p, hub.glance(code).l], [true, 5, 'h5e5'], 'acabada sigue un rato: la pizarra enseña el mate');
    assert.equal(hub.glance('ZZZZZ'), null);
  });

  it('una mesa que se estropea avisa con `broken`; un lote que falla al recibir un aviso no estropea la mesa', async () => {
    const batch = lot({ moved: () => { throw new Error('el torneo ha fallado'); } }), [ana, leo] = await srv.players(2), code = await table(batch, [ana, leo]);
    await play([ana, leo], 'e2e4 e7e5'); assert.equal(srv.warnings.length, 2); assert.match(srv.warnings[0], /fallo al avisar al lote/); srv.warnings.length = 0;
    hub.run(srv.room(code), () => { throw new BrokenTable(new Error('a propósito'), []); });
    assert.deepEqual([batch.broken, batch.ended, srv.room(code)], [[code], [], undefined]); assert.equal((await until(ana, (m) => m.code === code, { t: S2C.left })).reason, 'broken'); srv.warnings.length = 0;
  });

  it('lo que no vale no deja nada a medias: lote, tiempo, personas y partidas que no se pueden seguir', async () => {
    const batch = lot(), [ana, leo, eva] = await srv.players(3), rooms = hub.rooms.size, base = { batch: batch.id, game: 'chess', config: { time: '7+0' }, users: [ana.id, leo.id] };
    const good = { moves: 'e2e4', bank: [1000, 1000], acts: [1, 0], playedMs: 0, gameId: null, asked: null };
    for (const patch of [{ batch: 'no-existe' }, { game: 'cards' }, { config: { time: 'none' } }, { config: { time: '99+0' } }, { config: {} }, { users: [ana.id] }, { users: [ana.id, ana.id] }, { users: [ana.id, 987_654] },
      ...[{ moves: 'e2e5' }, { moves: 'f2f3e7e5g2g4d8h4' }, { bank: [1000] }, { bank: [1000, -1] }, { acts: [2, 0] }, { playedMs: -1 }, { gameId: 'no es hex' }, { asked: { draw: [0] } }].map((bad) => ({ resume: { ...good, ...bad } }))]) {
      assert.throws(() => hub.startBatch({ ...base, ...patch }), (err) => err.code === 'validation', JSON.stringify(patch));
    }
    assert.equal(hub.rooms.size, rooms); assert.equal(hub.seats.has(`u${ana.id}`), false);
    for (const time of ['3+0', '5+0', '7+0', '10+0']) { const { code } = hub.startBatch({ ...base, config: { time } }); assert.equal(srv.room(code).config.time, time); hub.batchTake(code); }
    // quien está jugando otra mesa de verdad no se le quita; de una acabada o en espera, sale
    const code = await srv.play(ana, [eva], { game: 'chess', config: {} }); assert.throws(() => hub.startBatch(base), (err) => err.code === 'already_in_room'); assert.equal(hub.seats.get(`u${ana.id}`).room.code, code);
    await ok(ana, C2S.leave); await ok(eva, C2S.leave); const wait = await ok(ana, C2S.create, { game: 'chess', config: {} }), mine = hub.startBatch(base).code;
    assert.equal(srv.room(wait.code), undefined); assert.equal(hub.seats.get(`u${ana.id}`).room.code, mine); hub.batchTake(mine); assert.deepEqual(srv.warnings, []);
  });

  it('dos sitios a la vez: startBatch no suelta el torneo, las mesas callan ante los otros cuatro juegos y contesta el torneo', async () => {
    const batch = lot(), [ana, leo] = await srv.players(2), key = `u${ana.id}`, tour = srv.services.chessTournaments, was = { seats: tour.seats, releaseOwn: tour.releaseOwn };
    const asked = [], place = { code: 'TRNEO', game: 'chessTournament' };
    // un torneo de mentira que tiene a las dos personas: mientras esté abierto dice siempre «estás en un torneo»
    tour.seats = new Map([ana, leo].map((who) => [`u${who.id}`, { room: { code: place.code }, member: {} }]));
    tour.releaseOwn = (who, how) => { asked.push([who, how?.by]); if (tour.seats.has(who)) throw tableError('already_in_room', { details: place }); };
    try {
      const code = await table(batch, [ana, leo]); assert.deepEqual(asked, [], 'startBatch no pregunta al torneo: él ya tiene a esa gente'); await play([ana, leo], 'e2e4');
      for (const game of ['online', 'crosswordRooms', 'boardRooms', 'tournaments']) {
        assert.throws(() => releaseElsewhere(srv.ctx, key, game), (err) => err.code === 'already_in_room' && err.details === place, game);
        assert.equal(hub.seats.get(key).room.code, code, `${game}: sigue en su mesa`);
      }
      assert.doesNotThrow(() => hub.releaseOwn(key, { by: 'chessTournaments' })); assert.doesNotThrow(() => releaseElsewhere(srv.ctx, key, 'chessTournaments'));
      assert.deepEqual([hub.seats.get(key).room.code, srv.room(code).phase, last(ana).phase], [code, 'playing', 'playing']);
      // abrir o buscar otra mesa de cartas o de ajedrez: contesta el torneo, y la partida sigue
      for (const [t, data] of [[C2S.create, { game: 'cards', config: {} }], [C2S.create, { game: 'chess', config: {} }], [C2S.queue, { game: 'chess', variants: ['classic'] }]]) {
        const reply = await ask(ana, t, data); assert.deepEqual([reply.t, reply.code, reply.details], ['error', 'already_in_room', place], t);
      }
      assert.equal(hub.seats.get(key).room.code, code); await play([ana, leo], 'e7e5');
      // con la mesa acabada (sigue 15 s) tampoco se suelta nada ni se abre otra
      hub.batchEnd(code, 'draw'); await until(ana, (m) => m.phase === 'finished'); assert.doesNotThrow(() => hub.releaseOwn(key));
      assert.equal((await ask(ana, C2S.create, { game: 'cards', config: {} })).code, 'already_in_room'); assert.equal(hub.seats.get(key).room.code, code);
      // la siguiente mesa del torneo sí: deja la acabada sin que nadie tenga que salir
      const next = await table(batch, [leo, ana]); assert.deepEqual([hub.seats.get(key).room.code, last(ana).state.white, last(ana).you.seat], [next, 0, 1]); hub.batchTake(next);
    } finally { Object.assign(tour, was); }
    assert.deepEqual(srv.warnings, []);
  });

  it('lo reservado por un lote cuenta como ocupado, y dentro de lo reservado cabe siempre', async () => {
    const [ana, leo, eva] = await srv.players(3), free = LIMITS.tables - hub.rooms.size;
    assert.equal(hub.batchFits(free), true); assert.equal(hub.batchFits(free + 1), false);
    const batch = lot({ tables: free }); assert.equal(hub.batchFits(0), true); assert.equal(hub.batchFits(1), false);
    await fails(eva, C2S.create, { game: 'cards', config: {} }, 'tables_full');
    const code = await table(batch, [ana, leo]); assert.ok(srv.room(code)); assert.equal(hub.batchFits(1), false); hub.batchTake(code);
    hub.batches.delete(batch.id); await ok(eva, C2S.create, { game: 'cards', config: {} }); await ok(eva, C2S.leave);
  });
});
