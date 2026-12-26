// Clásicos · premios y datos contra las mesas DE VERDAD (docs/CLASICOS.md §17.3): partidas enteras por WebSocket con services/classics.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../server/lib/rng.js';
import { C2S } from '../../shared/clasicos/online.js';
import { act, last, nextMove, ok, onTurn, sleep, startTableServer, until } from '../mesas-kit.js';

/** El tiempo de las mesas va cien veces más deprisa: para que la partida dure «de verdad» se le dice al servicio que ha durado más. */
function stretch(srv, times = 1000) {
  const { settle } = srv.services.classics, calls = [];
  srv.services.classics.settle = (game) => { calls.push(game); return settle({ ...game, durationMs: Math.max(130_000, game.durationMs * times) }); };
  return calls;
}
/** Juega sola la mesa hasta que acaba (o hasta que `stop` diga). */
async function playOut(srv, code, people, { right = 0.8, seed = 'p', stop = () => false } = {}) {
  const rnd = createRng(seed), room = srv.room(code);
  for (let i = 0; i < 4000 && room.phase === 'playing'; i++) {
    if (stop(room, i)) return;
    const { state } = room.engine.t, who = onTurn(people.filter((p) => last(p)?.clock));
    if (!who || !state) { await sleep(3); continue; }
    await act(who, nextMove(state, last(who).you.seat, rnd, { right }));
  }
}
const rows = (srv, table, who) => srv.db.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(who.id);

test('una partida con cálculo, entera: cobra cada cual una vez, y lo que se guarda es lo que se ha jugado', async (t) => {
  const srv = await startTableServer({ classics: 'real' });
  t.after(() => srv.close());
  const calls = stretch(srv), people = await srv.players(3), noted = new Map(people.map((p) => [p.id, []]));
  const { noteCalc } = srv.services.classics;
  srv.services.classics.noteCalc = (userId, data) => { noted.get(userId).push(data); return noteCalc(userId, data); };
  const code = await srv.play(people[0], people.slice(1), { game: 'cards', config: { calc: true } });
  await playOut(srv, code, people);
  const finals = await Promise.all(people.map((p) => until(p, (m) => m.phase === 'finished' && m.final?.you?.rewards)));
  assert.equal(calls.length, 1);
  for (const [i, who] of people.entries()) {
    const { you } = finals[i].final, [game, ...more] = rows(srv, 'classic_games', who), mine = noted.get(who.id), good = mine.filter((n) => n.ok).length;
    assert.equal(more.length, 0);
    assert.deepEqual([you.paid.play, game.variant, game.players, game.calc_total, game.calc_right], [true, 'calc', 3, mine.length, good]);
    assert.ok(you.rewards.coins >= 10 && you.rewards.xp >= 20);
    const stats = rows(srv, 'calc_stats', who);
    assert.deepEqual([stats.reduce((n, r) => n + r.answers, 0), stats.reduce((n, r) => n + r.correct, 0)], [mine.length, good], 'lo que ve el profe es lo contestado');
    assert.equal(rows(srv, 'calc_facts', who).reduce((n, r) => n + r.answers, 0), mine.filter((n) => n.fact).length);
    assert.ok(rows(srv, 'calc_resisted', who).length <= mine.length - good);
    assert.equal(rows(srv, 'calc_track', who).length, 1);
  }
  assert.equal(people.reduce((n, who) => n + rows(srv, 'classic_games', who)[0].paid_win, 0), 1);
  // otra vez la misma, como tras un corte
  const coins = people.map((who) => srv.services.users.getById(who.id).coins);
  assert.equal(srv.services.classics.settle(calls[0]).size, 0);
  assert.deepEqual(people.map((who) => srv.services.users.getById(who.id).coins), coins);
  assert.deepEqual(srv.warnings, []);
});

test('una partida cortita también cuenta en «Mis partidas»: jugada y, para quien gana, ganada', async (t) => {
  const srv = await startTableServer({ classics: 'real' });
  t.after(() => srv.close());
  const people = await srv.players(2), code = await srv.play(people[0], [people[1]], { game: 'cards', config: { calc: false } });      // sin estirar el reloj: no llega a los dos minutos
  await playOut(srv, code, people);
  await Promise.all(people.map((p) => until(p, (m) => m.phase === 'finished')));
  const seen = people.map((who) => srv.services.classics.mine(srv.services.users.getById(who.id)));
  for (const { games, last } of seen) assert.deepEqual([games.cards.played, games.cards.won], [last.length, last.filter((g) => g.won).length]);
  assert.deepEqual(seen.map(({ games }) => games.cards.played), [1, 1]);
  assert.equal(seen[0].games.cards.won + seen[1].games.cards.won, 1);
});

test('irse a mitad, y borrar la cuenta a mitad: cobra lo suyo, los demás siguen y nada se rompe', async (t) => {
  const srv = await startTableServer({ classics: 'real' });
  t.after(() => srv.close());
  stretch(srv);
  const people = await srv.players(4), [ana, beto, caro, dani] = people;
  const code = await srv.play(ana, [beto, caro, dani], { game: 'cards', config: { calc: true } });
  await playOut(srv, code, people, { right: 1, stop: (room) => srv.db.prepare('SELECT COUNT(DISTINCT user_id) FROM calc_stats WHERE correct > 0').pluck().get() === 4 });
  await ok(beto, C2S.leave, {});
  const [left] = rows(srv, 'classic_games', beto);
  assert.deepEqual([left.reason, left.won, left.paid_win, left.players], ['left', 0, 0, 4]);
  assert.ok(left.coins >= 3, 'sus operaciones');
  srv.services.accountData.deleteUser(caro.id);
  assert.deepEqual(srv.services.accountData.remainingRows(caro.id), {});
  const rest = [ana, dani];
  await playOut(srv, code, rest, { right: 1 });
  await Promise.all(rest.map((p) => until(p, (m) => m.phase === 'finished' && m.final?.you?.rewards)));
  for (const who of rest) assert.equal(rows(srv, 'classic_games', who).length, 1);
  assert.equal(rows(srv, 'classic_games', beto).length, 1, 'al acabar no se le paga otra vez');
  assert.ok(!JSON.stringify(last(ana)).includes(caro.username), 'su nombre ya no sale');
  assert.deepEqual(srv.warnings, []);
});
