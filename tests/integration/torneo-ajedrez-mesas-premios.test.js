// Torneo de ajedrez · LAS MESAS POR LOTES, con los premios y las Partidas de verdad (services/classics.js y services/chess.js; docs/TORNEO-AJEDREZ.md §7.1 y §12):
// una mesa rehecha cobra una vez y como si no hubiera pasado nada; un resultado puesto por quien lleva el torneo se guarda como ganada y perdida; y una mesa
// que se lleva el torneo (para otro día o para un reinicio) no deja nada apuntado: ni cobrada, ni `alone`, ni con «Seguir» en Partidas.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { SLOW, act, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';

const mv = (text) => ({ type: 'move', from: text.slice(0, 2), to: text.slice(2, 4), promo: null });
describe('torneo de ajedrez: las mesas por lotes, con premios de verdad', () => {
  let srv, hub;
  const seen = { ended: [] };
  before(async () => { srv = await startTableServer({ timings: { ...SLOW, batchFinishedMs: 300 }, classics: 'real' }); hub = srv.hub; { const connect = srv.connect; srv.connect = (who, query = {}) => connect(who, { ajedrez: '1', ...query }); } hub.batches.set('lote', { ended: (room, data) => seen.ended.push({ code: room.code, ...data }) }); });
  after(async () => { await srv.close(); });
  const open = async ([white, black], resume = null) => { const { code } = hub.startBatch({ batch: 'lote', game: 'chess', config: { time: '7+0' }, users: [white.id, black.id], resume }); for (const who of [white, black]) await ok(who, C2S.resume, { code }); return code; };
  const play = async (players, text) => { for (const one of text.split(' ')) { const w = players.find((who) => last(who).you.seat === last(who).clock.seat), other = players.find((who) => who !== w), reply = await act(w, mv(one)); assert.equal(reply.t, S2C.room, JSON.stringify(reply).slice(0, 300)); if (reply.phase === 'playing') await until(other, (m) => m.seq >= reply.seq); } };
  const ended = async (code) => { for (let t = 0; t < 4000 && !seen.ended.some((x) => x.code === code); t += 5) await sleep(5); return seen.ended.find((x) => x.code === code); };
  const coins = (who) => srv.db.prepare('SELECT coins FROM users WHERE id = ?').pluck().get(who.id);
  const games = (who) => srv.db.prepare('SELECT game_id AS id, result, reason, time, plies, moves FROM chess_games WHERE user_id = ? ORDER BY ended_at, game_id').all(who.id);
  const rows = (id) => srv.db.prepare('SELECT user_id AS userId, won, reason FROM classic_games WHERE game_id = ? ORDER BY user_id').all(id);

  it('rehecha a un paso del mate: cobra como una partida entera, una sola vez, y se guarda con el tiempo de torneo', async () => {
    const [ana, leo] = await srv.players(2), gameId = 'ab12'.repeat(6), resume = { moves: 'a2a3a7a6e2e4e7e5f1c4b8c6d1h5g8f6', bank: [300_000, 280_000], acts: [4, 4], playedMs: 150_000, gameId, asked: null };
    const had = [coins(ana), coins(leo)], code = await open([ana, leo], resume); await play([ana, leo], 'h5f7');
    assert.deepEqual([(await ended(code)).won, seen.ended.at(-1).reason], ['w', 'mate']);
    const end = await until(ana, (m) => m.phase === 'finished'); assert.deepEqual([end.final.you.paid.play, end.final.you.paid.win], [true, true], JSON.stringify(end.final.you.paid));
    const got = [coins(ana) - had[0], coins(leo) - had[1]]; assert.ok(got[0] > got[1] && got[1] > 0, `quien gana, más; quien pierde, lo de jugar: ${got}`);
    assert.deepEqual(rows(gameId).map((r) => [r.won, r.reason]).sort(), [[0, 'mate'], [1, 'mate']]);
    assert.deepEqual(games(ana).map((g) => [g.id, g.result, g.reason, g.time, g.plies]), [[gameId, 'won', 'mate', '7+0', 9]]); assert.deepEqual(games(leo).map((g) => [g.result, g.reason]), [['lost', 'mate']]);
    // la misma partida, rehecha otra vez (un reinicio a destiempo): no se cobra ni se apunta dos veces
    await until(ana, (m) => m.code === code, { t: S2C.left }); const again = await open([ana, leo], resume); await play([ana, leo], 'h5f7'); await ended(again);
    assert.deepEqual([coins(ana) - had[0], coins(leo) - had[1]], got); assert.equal(rows(gameId).length, 2); assert.equal(games(ana).length, 1);
    assert.deepEqual(srv.warnings, []);
  });

  it('el resultado lo pone quien lleva el torneo: ganada y perdida con el motivo `host`; y la que se lleva el torneo no deja nada', async () => {
    const [ana, leo, eva, nil] = await srv.players(4), code = await open([ana, leo]); await play([ana, leo], 'e2e4 e7e5 g1f3'); const { gameId } = srv.room(code);
    hub.batchPause(code); hub.batchEnd(code, 'b'); assert.deepEqual([(await ended(code)).won, seen.ended.at(-1).reason], ['b', 'host']);
    assert.deepEqual([games(ana).map((g) => [g.id, g.result, g.reason, g.moves]), games(leo).map((g) => [g.result, g.reason])], [[[gameId, 'lost', 'host', 'e2e4e7e5g1f3']], [['won', 'host']]]);
    const taken = await open([eva, nil]); await play([eva, nil], 'd2d4 d7d5 c2c4 e7e6'); const id = srv.room(taken).gameId, had = [coins(eva), coins(nil)];
    assert.equal(hub.batchTake(taken).moves, 'd2d4d7d5c2c4e7e6'); assert.deepEqual([rows(id), games(eva), games(nil), [coins(eva), coins(nil)]], [[], [], [], had]);
    assert.equal(srv.db.prepare("SELECT COUNT(*) FROM classic_games WHERE reason IN ('alone', 'adjourned', 'nostart')").pluck().get(), 0);
    assert.equal(srv.db.prepare("SELECT COUNT(*) FROM chess_games WHERE result = 'open'").pluck().get(), 0, 'ninguna sale con «Seguir» en Partidas');
    assert.deepEqual(srv.warnings, []);
  });
});
