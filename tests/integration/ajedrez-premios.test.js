// Ajedrez · lo que se cobra (docs/AJEDREZ.md §9): las cuentas y los trucos de §9.2, uno por uno, con partidas inventadas; y al final, contra las mesas DE VERDAD.
import test from 'node:test';
import assert from 'node:assert/strict';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { createTestContext } from '../helpers.js';
import { act, ask, last, ok, startTableServer, until } from '../mesas-kit.js';
import { chessMatch, player } from '../ajedrez-datos-kit.js';

const MIN = 60_000;
async function start(t, n = 2) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { classics, activity } = tc.services, people = Array.from({ length: n }, () => tc.createUser());
  for (const { id } of people) { tc.db.prepare('UPDATE users SET xp = 90000000 WHERE id = ?').run(id); tc.services.rewards.grant(id, { xp: 1 }, { reason: 'prueba' }); }      // sin niveles que subir, que también dan monedas
  const paidRow = (user, id) => { const row = tc.db.prepare('SELECT coins, xp, paid_win AS win FROM classic_games WHERE user_id = ? AND game_id = ?').get(user.id, id); return row && [row.coins, row.xp, row.win]; };
  /** La juegan `a` (blancas, gana) y `b`. Devuelve { a, b }: lo pagado, por qué no, y lo que ha puesto en la cuenta la propia partida. */
  const play = (a, b, { acts = [10, 10], counts, as = {}, bs = {}, ...o } = {}) => {
    const game = chessMatch([player(a, 'w', { acts: acts[0], counts, ...as }), player(b, 'b', { acts: acts[1], ...bs })], { reason: 'mate', winners: [0], ...o, endedAt: tc.ctx.now() }), out = classics.settle(game);
    return { game, a: { ...out.get(a.id)?.paid, row: paidRow(a, game.gameId) }, b: { ...out.get(b.id)?.paid, row: paidRow(b, game.gameId) } };
  };
  return { ...tc, classics, people, play, mates: (user) => activity.getCounter(user.id, 'cl:chess:mates'), counter: (user, key) => activity.getCounter(user.id, key) };
}
const NO = { play: false, win: false }, ONLY = { play: true, win: false }, BOTH = { play: true, win: true };
const why = ({ play, win, why: reason }) => ({ play, win, why: reason });

test('las cuentas de §9.1: acabar, 1 más por jugada hasta 25, ganar, tablas y las cortitas', async (t) => {
  const { play, advanceDays, people: [ana, leo] } = await start(t);
  const rows = (o) => { advanceDays(1); const { a, b } = play(ana, leo, o); return [a.row, b.row]; };
  assert.deepEqual(rows({ acts: [40, 39] }), [[75, 45, 1], [35, 45, 0]], 'ganar una de 40 jugadas, 75; perderla, 35');
  assert.deepEqual(rows({ acts: [4, 4] }), [[54, 24, 1], [14, 24, 0]]);
  assert.deepEqual(rows({ acts: [25, 24] }), [[75, 45, 1], [34, 44, 0]]);
  assert.deepEqual(rows({ acts: [30, 30], reason: 'agreed', winners: [] }), [[35, 45, 0], [35, 45, 0]], 'tablas: lo de acabar');
  assert.deepEqual(rows({ acts: [30, 30], durationMs: 2 * MIN - 1 }), [[4, 8, 0], [4, 8, 0]], 'de 1 a 2 minutos, sin suma por jugada y sin premio de ganar');
  assert.deepEqual(rows({ acts: [30, 30], durationMs: 2 * MIN }), [[75, 45, 1], [35, 45, 0]]);
  assert.deepEqual(rows({ acts: [30, 3] }), [[35, 45, 0], [0, 0, 0]]);
  assert.deepEqual(rows({ acts: [12, 12], reason: 'adjourned', winners: [] }), [[22, 32, 0], [22, 32, 0]], 'guardarla para otro día también es haber jugado');
  for (const [reason, winners] of [['resign', [0]], ['time', [0]], ['gone', [0]]]) assert.deepEqual(rows({ reason, winners }), [[60, 30, 1], [20, 30, 0]], reason);
});

test('nadie cobra dos veces, tampoco si se corta entre medias', async (t) => {
  const { classics, services, db, play, people: [ana, leo] } = await start(t), { grant } = services.rewards, coins = () => [ana, leo].map((who) => services.users.getById(who.id).coins);
  const at = coins();
  services.rewards.grant = (userId, ...rest) => { if (userId === leo.id) throw new Error('se ha cortado'); return grant(userId, ...rest); };
  const { game, a, b } = play(ana, leo);
  services.rewards.grant = grant;
  assert.deepEqual([a.row, b.row, coins()[1]], [[60, 30, 1], undefined, at[1]]);
  assert.deepEqual([...classics.settle(game).keys()], [leo.id]);
  const after = coins();
  for (let i = 0; i < 3; i++) assert.equal(classics.settle(game).size, 0);
  assert.deepEqual(coins(), after);
  assert.deepEqual(['classic_games', 'chess_games'].map((table) => db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get()), [2, 2]);
});

test('truco 1 · un mate pactado en 2, 3 o 4 jugadas no paga la victoria', async (t) => {
  const { play, mates, advanceDays, people: [ana, leo] } = await start(t), counts = { mate: 1 };
  for (const [acts, durationMs, a, b] of [
    [[2, 2], 5 * MIN, { ...NO, why: 'few' }, { ...NO, why: 'few' }],                // con toda la calma del mundo
    [[3, 2], 5 * MIN, { ...NO, why: 'few' }, { ...NO, why: 'few' }],
    [[4, 3], 5 * MIN, { ...ONLY, why: 'rival' }, { ...NO, why: 'few' }],            // el del pastor: quien pierde ha hecho tres
    [[4, 3], MIN - 1, { ...NO, why: 'tiny' }, { ...NO, why: 'tiny' }],
    [[5, 4], MIN - 1, { ...NO, why: 'tiny' }, { ...NO, why: 'tiny' }],
    [[5, 4], 2 * MIN - 1, { ...ONLY, why: 'short' }, { ...ONLY, why: 'short' }],
  ]) {
    advanceDays(1);
    const did = play(ana, leo, { acts, durationMs, counts });
    assert.deepEqual([why(did.a), why(did.b), did.a.row[2]], [a, b, 0], `${acts} en ${durationMs / MIN} min`);
  }
  assert.equal(mates(ana), 0);
});

test('truco 2 · repetirlo todo el día: 5 finales y 3 victorias con la misma persona, 5 victorias con todo el mundo', async (t) => {
  const { play, advanceDays, people: [ana, leo, eva, nil] } = await start(t, 4);
  const day = Array.from({ length: 7 }, () => play(ana, leo));
  assert.deepEqual(day.map(({ a }) => why(a)), [...Array(3).fill({ ...BOTH, why: null }), ...Array(2).fill({ ...ONLY, why: 'pair' }), ...Array(2).fill({ ...NO, why: 'pair' })]);
  assert.deepEqual(day.map(({ b }) => b.play), [true, true, true, true, true, false, false]);
  assert.deepEqual(day.at(-1).a.row, [0, 0, 0], 'ni la suma por jugada');
  assert.deepEqual([eva, eva, nil].map((rival) => why(play(ana, rival).a)), [{ ...BOTH, why: null }, { ...BOTH, why: null }, { ...ONLY, why: 'wins' }]);
  advanceDays(1);
  assert.deepEqual(why(play(ana, leo).a), { ...BOTH, why: null }, 'mañana, otra vez');
  // aunque la otra persona casi no juegue, o se vaya, sigue siendo la misma pareja
  advanceDays(1);
  const lazy = Array.from({ length: 6 }, (_, i) => play(ana, leo, { acts: [30, 2], bs: { left: i % 2 === 1 } }).a);
  assert.deepEqual(lazy.map((a) => a.play), [true, true, true, true, true, false]);
  assert.equal(lazy.at(-1).why, 'pair');
});

test('truco 3 · alargarla moviendo por mover: la suma se para en 25', async (t) => {
  const { play, people: [ana, leo] } = await start(t);
  const all = Array.from({ length: 6 }, () => play(ana, leo, { acts: [300, 300], reason: 'long', winners: [], durationMs: 90 * MIN }).a.row);
  assert.deepEqual(all, [...Array(5).fill([35, 45, 0]), [0, 0, 0]], 'y cuenta en esos cinco finales');
});

test('truco 4 · seguir una guardada a un paso del mate: cuentan solo las jugadas de hoy, 4 de cada lado', async (t) => {
  const { play, mates, people: [ana, leo] } = await start(t), long = { moves: 'e2e4e7e5'.repeat(20), plies: 40 };
  const did = [[1, 0], [3, 3], [4, 3], [4, 4]].map((acts) => play(ana, leo, { acts, counts: { mate: 1 }, as: long, bs: long }));
  assert.deepEqual(did.map(({ a }) => [why(a), a.row[0]]), [[{ ...NO, why: 'few' }, 0], [{ ...NO, why: 'few' }, 0], [{ ...ONLY, why: 'rival' }, 14], [{ ...BOTH, why: null }, 54]]);
  assert.equal(mates(ana), 1);
});

test('truco 5 · dos cuentas propias: los mismos topes, y ninguno mira la conexión', async (t) => {
  const { play, db, people: [ana, mia, leo] } = await start(t, 3);
  // la segunda cuenta pierde siempre: ni una ni otra pasan de 5 finales
  const both = Array.from({ length: 8 }, () => play(ana, mia));
  assert.deepEqual([both.filter(({ a }) => a.play).length, both.filter(({ a }) => a.win).length, both.filter(({ b }) => b.play).length], [5, 3, 5]);
  assert.deepEqual(why(play(ana, leo).a), { ...BOTH, why: null }, 'y no estorba para jugar con otra persona');
  for (const table of ['chess_games', 'classic_games', 'classic_pairs']) assert.ok(!db.pragma(`table_info(${table})`).some(({ name }) => /ip|agent|device/.test(name.split('_').join(' ').replace(/ship|tip/g, '')) && /^(ip|agent|device)/.test(name)), table);
});

test('truco 6 · logros con mates pactados: el mate cuenta solo si la victoria se paga, o si ya es la sexta del día', async (t) => {
  const { play, mates, advanceDays, people: [ana, leo, eva, nil] } = await start(t, 4), mate = { counts: { mate: 1, castle: 1 } };
  play(ana, leo, { ...mate, acts: [4, 3] }); play(ana, leo, { ...mate, durationMs: 90_000 });
  assert.equal(mates(ana), 0);
  advanceDays(1);
  for (let i = 0; i < 5; i++) play(ana, leo, mate);
  assert.equal(mates(ana), 3, 'con la misma persona, los tres que se pagan');
  play(ana, eva, mate); play(ana, eva, mate);
  assert.equal(mates(ana), 5);
  const sixth = play(ana, nil, mate);
  assert.deepEqual([why(sixth.a), mates(ana)], [{ ...ONLY, why: 'wins' }, 6], 'la sexta no se paga, pero el mate es de verdad');
});

test('truco 7 · logros con rendiciones pactadas: la victoria cuenta igual que el mate; la partida, siempre', async (t) => {
  const { play, counter, people: [ana, leo, eva, nil] } = await start(t, 4), o = { reason: 'resign', acts: [4, 4] }, wins = () => ['cl:wins', 'cl:chess:wins'].map((key) => counter(ana, key));
  for (let i = 0; i < 8; i++) play(ana, leo, o);
  assert.deepEqual([wins(), counter(ana, 'cl:chess:games')], [[3, 3], 8], 'con la misma persona, las tres que se pagan');
  play(ana, eva, o); play(ana, eva, o); assert.deepEqual(why(play(ana, nil, o).a), { ...ONLY, why: 'wins' });
  assert.deepEqual(wins(), [6, 6], 'la sexta del día no se paga, pero es de verdad');
});

// ───────── con las mesas de verdad ─────────

const mv = (text) => ({ type: 'move', from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null });
/** El tiempo de las mesas va mucho más deprisa: al servicio se le dice que la partida ha durado más. */
async function serve(t) {
  const srv = await startTableServer({ classics: 'real' }), { settle } = srv.services.classics;
  t.after(() => srv.close());
  srv.services.classics.settle = (game) => settle({ ...game, durationMs: 10 * MIN });
  const run = async (players, text) => {
    for (const one of text.split(' ')) {
      const who = players.find((p) => last(p).you.seat === last(p).clock.seat), other = players.find((p) => p !== who), reply = await act(who, mv(one));
      assert.equal(reply.t, S2C.room, JSON.stringify(reply));
      if (reply.phase === 'playing') await until(other, (m) => m.seq >= reply.seq);
    }
  };
  const rows = (who) => srv.db.prepare('SELECT c.result, c.reason, c.color, c.plies, c.rival_id AS rival, g.coins, g.won, g.reason AS why FROM classic_games g LEFT JOIN chess_games c ON c.user_id = g.user_id AND c.game_id = g.game_id WHERE g.user_id = ? ORDER BY g.id').all(who.id);
  return { srv, run, rows, finals: (players) => Promise.all(players.map((p) => until(p, (m) => m.phase === 'finished' && m.final?.you?.rewards))) };
}

test('de verdad · mate: cobra cada cual lo suyo, y queda en Partidas con las jugadas', async (t) => {
  const { srv, run, rows, finals } = await serve(t), [ana, leo] = await srv.players(2);
  await srv.play(ana, [leo], { game: 'chess', config: { time: '10+0', white: 0 } });
  await run([ana, leo], 'e2e4 e7e5 f1c4 b8c6 d1h5 a7a6 a2a3 b7b6 h5f7');
  const [a, b] = await finals([ana, leo]);
  assert.deepEqual([a.final.reason, a.final.you.paid, b.final.you.paid], ['mate', { play: true, win: true, why: null }, { play: true, win: false, why: null }]);
  assert.deepEqual([rows(ana), rows(leo)], [
    [{ result: 'won', reason: 'mate', color: 'w', plies: 9, rival: leo.id, coins: 55, won: 1, why: 'mate' }], [{ result: 'lost', reason: 'mate', color: 'b', plies: 9, rival: ana.id, coins: 14, won: 0, why: 'mate' }]]);
  assert.ok(a.final.you.rewards.achievements.some(({ id }) => id === 'ajedrez-mate'));
  const id = rows(ana) && srv.services.chess.mine(srv.services.users.getById(ana.id)).games[0].id;
  assert.equal(srv.services.chess.game(ana.id, id).moves, 'e2e4e7e5f1c4b8c6d1h5a7a6a2a3b7b6h5f7');
  assert.deepEqual(srv.warnings, []);
});

test('de verdad · dejarla para otro día, seguirla y que alguien se vaya: la guardada desaparece y cada cual queda como toca', async (t) => {
  const { srv, run, rows, finals } = await serve(t), players = await srv.players(2), [ana, leo] = players;
  await srv.play(ana, [leo], { game: 'chess', config: { time: 'none', white: 0 } });
  await run(players, 'e2e4 e7e5 g1f3 b8c6');
  await ask(ana, C2S.act, { move: { type: 'ask', kind: 'later' } });
  const { ask: open } = (await until(leo, (m) => m.state.ask)).state;
  await ask(leo, C2S.act, { move: { type: 'yes', n: open.n } });
  await finals(players);
  assert.deepEqual(players.map((who) => rows(who).map(({ result, reason, coins }) => [result, reason, coins])), [[['open', 'adjourned', 0]], [['open', 'adjourned', 0]]]);
  const { chess, users } = srv.services, [saved] = chess.mine(users.getById(ana.id)).games, { moves } = chess.game(ana.id, saved.id);
  for (const who of players) await ok(who, C2S.leave);

  await srv.play(ana, [leo], { game: 'chess', config: { time: 'none', white: 0, from: moves } });
  await run(players, 'f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8');
  await ok(leo, C2S.leave);                    // a secas: una pantalla vieja
  const [end] = await finals([ana]);
  assert.deepEqual([end.final.reason, end.final.you.paid.play], ['gone', true]);
  const now = (who) => rows(who).map(({ result, reason, plies, why }) => [result, reason, plies, why]);
  assert.deepEqual([now(ana), now(leo)], [[[null, null, null, 'adjourned'], ['won', 'gone', 12, 'gone']], [[null, null, null, 'adjourned'], ['lost', 'gone', 12, 'left']]]);
  assert.deepEqual([rows(leo)[1].coins, chess.mine(users.getById(leo.id)).open], [0, 0]);
  if (process.env.AJEDREZ_PREMIOS) console.log('# quien se queda:', JSON.stringify(end.final.you.paid));
  assert.deepEqual(srv.warnings, []);
});

test('de verdad · rendirse al salir, y borrar la cuenta a mitad: la otra persona cobra y guarda su partida', async (t) => {
  const { srv, run, rows, finals } = await serve(t), players = await srv.players(2), [ana, leo] = players;
  await srv.play(ana, [leo], { game: 'chess', config: { time: '15+10', white: 1 } });
  await run(players, 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7');
  await ask(ana, C2S.act, { move: { type: 'resign' } });
  await finals(players); await ok(ana, C2S.leave); await ok(leo, C2S.leave);
  assert.deepEqual(players.map((who) => rows(who).map(({ result, reason, coins }) => [result, reason, coins])), [[['lost', 'resign', 14]], [['won', 'resign', 54]]]);
  await srv.play(ana, [leo], { game: 'chess', config: { time: 'none', white: 0 } });
  await run(players, 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6');
  srv.services.accountData.deleteUser(leo.id);
  assert.deepEqual(srv.services.accountData.remainingRows(leo.id), {});
  await finals([ana]);
  assert.deepEqual(rows(ana).map(({ result, reason, rival }) => [result, reason, rival]), [['lost', 'resign', null], ['won', 'gone', null]]);
  assert.ok(!JSON.stringify(srv.services.chess.mine(srv.services.users.getById(ana.id))).includes(leo.username));
  assert.deepEqual(srv.warnings, []);
});
