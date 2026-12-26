// Un duelo del torneo a través de una actualización del servidor (docs/TORNEO.md §9.1): se guarda con las demás salas, vuelve en pausa con todo lo
// suyo y solo lo reanuda el torneo. Las filas de los torneos se apartan, y un duelo que se ha quedado sin torneo se cierra sin pagar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitRoom } from '../rt-kit.js';
import { openRoom, restartable } from '../restart-kit.js';
import { assertNoTournamentLeaks, connOf, fakeTournament, peopleOf, play, reply, sleep, tourQuery, waitDuel } from '../torneo-kit.js';

/** Arranca con un torneo de mentira que no cierra los duelos: apunta lo que le dan y vuelve a poner sus ganchos antes de escuchar. */
const keeping = (seen, hooks) => ({ beforeListen(created) { seen.tour = fakeTournament({ services: created.services }, hooks); created.services.tournaments.recover = (rows) => { seen.rows = rows; }; } });
const seatBack = (srv, room, who) => { const { member } = srv.online.seatOfKey(who.key); srv.online.bind(room, member, connOf(srv, who)); srv.online.sendSnapshot(room, member); };
const until = async (what, ms = 3000) => { const end = Date.now() + ms; while (!what()) { if (Date.now() > end) throw new Error(`no ha pasado: ${what}`); await sleep(5); } };

test('a mitad de pregunta, con una pregunta por persona: vuelve en pausa, con la misma pregunta y lo ya contestado, y sigue hasta el final', async (t) => {
  const game = await restartable(t), people = peopleOf(game.srv), tour = fakeTournament(game.srv);
  const ana = await people.person(), sol = await people.guest('Sol'), easy = tour.pick(3), hard = tour.pick(3, { difficulty: 3 });
  const { code } = tour.open([ana, sol], { questions: easy.map((q, i) => ({ by: { p1: q, p2: hard[i] } })), seconds: 60, timings: { nobodyMs: 5000 } });
  await play([ana, sol], 0, (i) => i === 0);
  const [a, b] = await Promise.all([waitDuel(ana, 'question', 1), waitDuel(sol, 'question', 1)]);
  reply(ana, a);
  await until(() => [...game.srv.online.rooms.get(code).players.values()][0].round?.ms !== undefined);
  const seen = {};
  await game.restart(keeping(seen));
  assert.deepEqual(seen.rows, []);
  assert.equal(game.rows().length, 0, 'la fila se borra: lleva nombres');
  const srv = game.srv, room = srv.online.rooms.get(code), back = peopleOf(srv);
  assert.deepEqual([room.phase, room.paused.reason, room.duel.view.marks], ['question', 'server_restarted', { p1: [1], p2: [0] }]);
  assert.equal(srv.services.presence.playingCount(), 0, 'la presencia no la toca');
  const [ana2, sol2] = [await back.back(ana), await back.back({ ...sol })];
  assert.equal(ana2.session.room.mode, 'duel');
  assert.equal(sol2.key, sol.key);
  await sleep(srv.online.timings.restartWaitMs + 150);
  assert.ok(room.paused, 'aunque hayan vuelto y pase el rato, solo sigue cuando lo dice el torneo');
  for (const who of [ana2, sol2]) seatBack(srv, room, who);
  const [a2, b2] = [await waitDuel(ana2, 'question', 1), await waitDuel(sol2, 'question', 1)];
  assert.ok(a2.room.paused && b2.room.paused);
  assert.deepEqual([a2.room.round.question, b2.room.round.question], [a.room.round.question, b.room.round.question], 'la misma, con las respuestas en el mismo orden');
  assert.deepEqual([a2.you.answered, b2.you.answered], [true, false]);
  srv.online.engine.resume(room);
  srv.online.broadcastRoom(room);
  reply(sol2, await waitRoom(sol2.ws, (r) => r.phase === 'question' && !r.paused));
  await play([ana2, sol2], 2);
  await until(() => room.phase === 'finished');
  assert.deepEqual(room.duel.view.marks, { p1: [1, 1, 1], p2: [0, 1, 1] });
  assert.deepEqual(seen.tour.log.filter(([what]) => what === 'finished'), [['finished', room.duel.id, 'completed']]);
  for (const who of [ana2, sol2]) assertNoTournamentLeaks(who.ws.messages);
});

test('en cada fase del duelo: se guarda, vuelve igual y sigue', async (t) => {
  for (const phase of ['countdown', 'reveal', 'scoreboard']) {
    await t.test(phase, async (t2) => {
      const game = await restartable(t2), people = peopleOf(game.srv), tour = fakeTournament(game.srv), [ana, leo] = [await people.person(), await people.person()];
      const { code } = tour.open([ana, leo], { seconds: 60, timings: { countdownMs: phase === 'countdown' ? 800 : 30, revealMs: phase === 'reveal' ? 800 : 30, scoreboardMs: phase === 'scoreboard' ? 800 : 20 } });
      if (phase !== 'countdown') await play([ana, leo], 0);
      await waitDuel(ana, phase);
      await game.restart(keeping({}));
      const srv = game.srv, room = srv.online.rooms.get(code), back = peopleOf(srv);
      assert.deepEqual([room.phase, Boolean(room.paused)], [phase, true]);
      const again = [await back.back(ana), await back.back(leo)];
      again.forEach((who) => seatBack(srv, room, who));
      srv.online.engine.resume(room);
      srv.online.broadcastRoom(room);
      for (let i = phase === 'countdown' ? 0 : 1; i < 3; i++) await play(again, i);
      await until(() => room.phase === 'finished');
    });
  }
});

test('la pregunta que se cerraba sola a los 8 s: el reloj también se guarda', async (t) => {
  const game = await restartable(t), people = peopleOf(game.srv), tour = fakeTournament(game.srv, { waits: () => false }), ana = await people.person(), leo = await people.person();
  const { code } = tour.open([ana, leo], { seconds: 2000, timings: { nobodyMs: 60_000 } });
  await waitDuel(ana, 'question', 0);
  const idle = game.srv.online.rooms.get(code).idleEndsAt;
  await game.restart(keeping({}, { waits: () => false }));
  const { online } = game.srv, room = online.rooms.get(code);
  assert.ok(room.idleEndsAt >= idle);
  assert.equal(room.idleTimer, null);
  online.engine.resume(room);
  await until(() => room.idleTimer);
});

test('un duelo sin su torneo se cierra sin pagar, y no estorba a las demás salas ni a quien estaba en él', async (t) => {
  const game = await restartable(t), people = peopleOf(game.srv), tour = fakeTournament(game.srv), [ana, leo, eva] = [await people.person(), await people.person(), await people.person()];
  tour.open([ana, leo], { seconds: 2000 });
  await waitDuel(ana, 'question', 0);
  const code = await openRoom(game, 'private', eva);
  await game.restart();
  const { online } = game.srv;
  assert.deepEqual([...online.rooms.keys()], [code]);
  assert.equal(online.seatOfKey(ana.key), null);
  assert.equal(game.rows().length, 0);
  assert.equal(game.srv.services.users.getById(ana.id).coins, ana.coins ?? game.srv.services.users.getById(leo.id).coins);
});

test('las filas de los torneos se apartan sin tocarlas y se entregan después, con los duelos ya en memoria', async (t) => {
  const game = await restartable(t), people = peopleOf(game.srv), tour = fakeTournament(game.srv), [ana, leo] = [await people.person(), await people.person()];
  const { code } = tour.open([ana, leo], { seconds: 2000 }), state = JSON.stringify({ mode: 'tournament', code: 'TORNE', people: [{ name: 'Nombre De Prueba' }] });
  game.srv.db.prepare("INSERT INTO saved_rooms (version, kind, saved_at, state) VALUES (1, 'room', ?, ?)").run(Date.now(), state);
  const seen = {};
  await game.restart({ beforeListen(created) {
    const real = created.services.tournaments.recover;
    created.services.tournaments.recover = (rows) => { seen.rows = rows; seen.duels = [...created.services.online.rooms.keys()]; seen.left = created.db.prepare('SELECT COUNT(*) AS n FROM saved_rooms').get().n; return real(rows); };
  } });
  assert.equal(seen.rows.length, 1);
  assert.equal(seen.rows[0].state, state);
  assert.deepEqual([seen.duels, seen.left], [[code], 1]);
  assert.equal(game.rows().length, 0, 'las borra el torneo');
});

test('otra pestaña, sin ?torneo=1, vuelve tras el reinicio y no recibe nada del duelo', async (t) => {
  const game = await restartable(t), people = peopleOf(game.srv), tour = fakeTournament(game.srv), [ana, leo] = [await people.person(), await people.person()];
  tour.open([ana, leo], { seconds: 2000 });
  await waitDuel(ana, 'question', 0);
  await game.restart(keeping({}));
  const old = await peopleOf(game.srv).back(ana, { query: { ...tourQuery(), torneo: '' } });
  assert.equal(old.session.room, null);
  await sleep(50);
  assert.ok(!old.ws.messages.some((msg) => msg.t === 'room'));
});
