// Modo torneo: actualizar el servidor a mitad (docs/TORNEO.md §9.1), en cada fase, con cuentas borradas o sin juego en línea mientras estaba parado,
// con duelos que no se recuperan y con lo guardado roto o viejo. Nadie cobra al apagar, ni dos veces, y las filas se borran: llevan nombres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { join } from 'node:path';
import { DEFAULT_TEST_PACKS } from '../helpers.js';
import { restartable } from '../restart-kit.js';
import { classroom, last, sleep, until } from '../torneo-aula.js';
import { DUEL_TIMINGS, assertNoTournamentLeaks } from '../torneo-kit.js';
import { S2C } from '../../shared/torneo/online.js';

const SCALE = 0.012;
const lastRoom = (who) => who.ws.messages.filter((msg) => msg.t === 'room').at(-1);
const gameFor = (t, scale = SCALE) => restartable(t, { packs: DEFAULT_TEST_PACKS, timings: DUEL_TIMINGS, beforeListen: (created) => created.services.tournaments.setTimings({ scale }) });
const paid = (srv) => srv.db.prepare("SELECT user_id AS id, COUNT(*) AS n FROM game_history WHERE mode = 'tournament' GROUP BY user_id").all();
/** Con el servidor parado, toca la base de datos. */
const offline = (game, fn) => () => { const db = new Database(join(game.dataDir, 'trivigalaxia.db')); try { return fn(db); } finally { db.close(); } };
async function finish(room) {
  await until(() => room.tour()?.phase === 'finished', `llega a la fiesta (está en «${room.tour()?.phase}»)`, 60_000);
  for (const { n } of paid(room.srv)) assert.equal(n, 1, 'cada cual cobra una vez');
  for (const who of room.all) assertNoTournamentLeaks(who.ws.messages);
}

for (const [phase, kind, n] of [['lobby'], ['intro'], ['vs', 'league', 1], ['duels', 'league', 1], ['recap', 'league', 2], ['cups', 'league', null], ['duels', 'cup', null], ['final', 'final', null], ['ceremony', 'final', null]]) {
  test(`en «${phase}»${kind ? ` (${kind})` : ''}: vuelve en pausa con todo lo suyo, sigue con el profe y acaba`, async (t) => {
    const game = await gameFor(t), room = await classroom(t, { game, people: 6, guests: 1, start: false, scale: SCALE });
    if (phase !== 'lobby') { await room.host_('lock', { on: true }); const got = room.host.ws; got.send({ t: 'to_start' }); await room.phase('intro'); if (phase !== 'intro') await room.host_('next'); }
    await until(() => { const tour = room.tour(); return tour.phase === phase && (!kind || tour.step?.kind === kind) && (!n || tour.round >= n); }, `fase «${phase}»`, 40_000);
    if (['duels', 'final'].includes(phase)) await until(() => room.tour().duels.some((duel) => duel.n > 0 && !duel.over), 'una pregunta corregida');
    const before = room.tour(), was = { phase: before.phase, lights: before.sky.lights, shape: before.sky.shape, round: before.round, duels: before.duels.map(({ id }) => id), people: [...before.people.keys()], locked: before.locked };
    const paidBefore = paid(room.srv);                                         // en la ceremonia ya se ha pagado
    await room.restart();
    assert.equal(game.rows().length, 0, 'no queda ninguna fila');
    assert.deepEqual([paidBefore.length, paid(room.srv)], [phase === 'ceremony' ? 5 : 0, paidBefore], 'apagar no paga');
    const tour = room.tour();
    assert.ok(tour, 'el torneo está');
    assert.deepEqual({ phase: tour.phase, shape: tour.sky.shape, round: tour.round, people: [...tour.people.keys()], locked: tour.locked }, { phase: was.phase, shape: was.shape, round: was.round, people: was.people, locked: was.locked });
    assert.deepEqual(tour.duels.map(({ id }) => id), was.duels);
    assert.ok(tour.sky.lights >= was.lights, 'ni una luz menos');
    for (const kid of room.kids) await room.back(kid);
    if (phase !== 'lobby') {
      await sleep(80);
      assert.equal(tour.paused?.by, 'restart', 'no sigue sin el profe');
      await room.back(room.host);
      const seen = await until(() => last(room.host), 'le llega el torneo');
      assert.deepEqual([seen.tour.restart.back, seen.tour.restart.expected, seen.tour.phaseEndsAt], [6, 6, null]);
      for (const kid of room.kids) assert.equal((await until(() => last(kid), 'le llega')).you.id, kid.t);
      await room.host_('resume');
      assert.equal(tour.paused, null);
      if (tour.phase === 'intro') await room.host_('next');
    } else {
      await room.back(room.host);
      await until(() => last(room.host), 'le llega');
      await room.start();
    }
    await finish(room);
  });
}

test('con amigos sigue solo al volver todos, y con quien haya si alguien tarda', async (t) => {
  const game = await gameFor(t, 0.03), room = await classroom(t, { game, people: 5, kind: 'friends', scale: 0.03 });
  await room.phase('duels', 1);
  await room.restart();
  for (const kid of room.kids) { assert.equal(room.tour().paused?.by, 'restart'); await room.back(kid); }
  await until(() => !room.tour().paused, 'sigue al estar todos', 1000);
  await room.phase('duels', 2, 30_000);
  await room.restart();
  for (const kid of room.kids.slice(0, 3)) await room.back(kid);
  assert.ok(room.tour().paused);
  await until(() => !room.tour().paused, 'sigue con quien hay', 6000);
  room.all = room.kids = room.kids.slice(0, 3);
  await finish(room);
});

test('dos reinicios seguidos en la misma ronda, y el profe que no vuelve: sigue sin él', async (t) => {
  const game = await gameFor(t), room = await classroom(t, { game, people: 5, scale: SCALE });
  await room.phase('duels', 1);
  await room.restart();
  await room.restart();
  for (const kid of room.kids) await room.back(kid);
  await until(() => !room.tour().paused, 'pasado el rato, sigue sola', 15_000);
  room.all = room.kids;
  await finish(room);
});

test('mientras estaba parado, se borra una cuenta y a otra le quitan el juego en línea: el torneo sigue sin ellas', async (t) => {
  const game = await gameFor(t), room = await classroom(t, { game, people: 6, scale: SCALE }), [ana, bea, ...rest] = room.kids;
  await room.phase('duels', 1);
  await until(() => room.tour().duels.some((duel) => duel.n > 0 && !duel.over), 'una pregunta corregida');
  const name = ana.username;
  await room.restart({ between: offline(game, (db) => { db.pragma('foreign_keys = ON'); db.prepare('DELETE FROM users WHERE id = ?').run(ana.id); db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(bea.id); }) });
  const tour = room.tour();
  assert.ok(tour);
  assert.deepEqual([tour.people.get(ana.t).left, tour.people.get(bea.t).left], [true, true]);
  assert.notEqual(tour.people.get(ana.t).name, name, 'de la cuenta borrada no queda el nombre');
  room.kids = rest; room.all = [room.host, ...rest];
  for (const who of room.all) await room.back(who);
  await room.host_('resume');
  await finish(room);
  assert.equal(JSON.stringify(rest.flatMap((kid) => kid.ws.messages)).includes(name), false);
  assert.equal(paid(room.srv).some(({ id }) => id === ana.id), false);
});

test('a los dos de un duelo se les quita el juego en línea: su duelo vuelve acabado, y no se queda nada parado', async (t) => {
  const game = await gameFor(t), room = await classroom(t, { game, people: 6, play: null, scale: 0.05 }), tour = await room.phase('duels', 1), [first] = tour.duels, gone = first.who.map(room.kid);
  await until(() => lastRoom(gone[0])?.room.phase === 'question', 'la pregunta');
  await room.restart({ between: offline(game, (db) => { for (const { id } of gone) db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(id); }) });
  assert.equal(room.tour().duels[0].over, true);
  assert.equal([...room.srv.online.rooms.values()].length, 2, 'los otros dos duelos siguen');
  room.kids = room.kids.filter((kid) => !gone.includes(kid)); room.all = [room.host, ...room.kids];
  for (const who of room.all) await room.back(who);
  await room.host_('resume');
  await room.phase('recap', 1, 30_000);
  await room.host_('end');
  await finish(room);
});

test('un duelo que no se puede recuperar se cierra con las luces que tenía; los demás siguen', async (t) => {
  const game = await gameFor(t), room = await classroom(t, { game, people: 6, scale: 0.05, play: { right: (bot) => bot.t !== 't1' } }), tour = await room.phase('duels', 1);
  const mine = tour.duels.find(({ who }) => who.includes('t1'));
  await until(() => mine.n >= 1 && !mine.over, 'una pregunta corregida');
  await room.restart({ between: offline(game, (db) => {
    const row = db.prepare("SELECT id, state FROM saved_rooms WHERE json_extract(state, '$.duel.id') = ?").get(mine.id);
    assert.ok(row, 'el duelo está guardado');
    db.prepare("UPDATE saved_rooms SET state = '{}' WHERE id = ?").run(row.id);
  }) });
  const again = room.tour(), duel = again.duels.find(({ id }) => id === mine.id);
  assert.equal(duel.over, true);
  assert.deepEqual(duel.won, duel.who.filter((id) => id !== 't1'), 'gana quien llevaba más luces');
  assert.equal(again.duels.filter(({ over }) => !over).length, 2);
  for (const who of room.all) await room.back(who);
  await room.host_('resume');
  await finish(room);
});

test('lo guardado de otra versión, roto o con el torneo perdido: arranca, no paga y cierra sus duelos', async (t) => {
  for (const break_ of ["UPDATE saved_rooms SET version = 99 WHERE json_extract(state, '$.mode') = 'tournament'", "UPDATE saved_rooms SET state = json_set(state, '$.people', 7) WHERE json_extract(state, '$.mode') = 'tournament'", "DELETE FROM saved_rooms WHERE json_extract(state, '$.mode') = 'tournament'"]) {
    const game = await gameFor(t), room = await classroom(t, { game, people: 4, scale: 0.05 });
    await room.phase('duels', 1);
    await room.restart({ between: offline(game, (db) => assert.equal(db.prepare(break_).run().changes, 1)) });
    assert.equal(room.tour(), undefined, break_);
    assert.deepEqual([room.srv.online.rooms.size, room.srv.services.tournaments.seats.size, game.rows().length], [0, 0, 0]);
    assert.deepEqual(paid(room.srv), []);
    const kid = await room.back(room.kids[0]);
    assert.equal(last(kid), undefined, 'y puede entrar en otro sitio');
  }
});

test('más de quince minutos apagado: termina, paga lo jugado y guarda el informe', async (t) => {
  const game = await gameFor(t), room = await classroom(t, { game, people: 5, scale: SCALE });
  await room.phase('recap', 2);
  await room.restart({ between: offline(game, (db) => db.prepare('UPDATE saved_rooms SET saved_at = saved_at - ?').run(16 * 60_000)) });
  assert.equal(room.tour(), undefined);
  assert.equal(paid(room.srv).length, 5);
  assert.equal(room.srv.db.prepare("SELECT COUNT(*) AS n FROM class_reports WHERE json_extract(report, '$.kind') = 'tournament'").get().n, 1);
  assert.equal(room.srv.online.rooms.size, 0);
});

test('acabado, también se guarda: los premios se siguen viendo y no se pagan otra vez', async (t) => {
  const game = await gameFor(t), room = await classroom(t, { game, people: 4, scale: 0.01 });
  await room.phase('finished', null, 40_000);
  const { you } = await until(() => last(room.kids[0])?.you.prizes && last(room.kids[0]), 'sus premios');
  await room.restart();
  await room.back(room.kids[0]);
  const again = await until(() => last(room.kids[0]), 'le llega');
  assert.deepEqual([again.tour.phase, again.you.prizes.coins, again.you.prizes.cup], ['finished', you.prizes.coins, you.prizes.cup]);
  assert.ok(paid(room.srv).every(({ n }) => n === 1));
  assert.equal(last(room.kids[0], S2C.closed), undefined);
});
