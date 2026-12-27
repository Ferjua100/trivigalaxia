// «El Gran Viaje» en línea: se cae la conexión, se descansa o se va alguien EN CADA FASE (REGLAS §3 «Casos raros» y docs/TABLERO-ONLINE.md §6).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GAME_PHASES } from '../../shared/tablero/online.js';
import { correctAnswerFor } from '../helpers.js';
import { act, ask, eventsOf, fails, inspectAll, last, ok, onTurn, phaseIs, reach, rig, robot, sleep, startBoardServer, startMatch, until, SLOW } from '../tablero-kit.js';

const PHASES = Object.keys(GAME_PHASES).filter((phase) => phase !== 'fin');
const CHOICES = ['turno', 'numero', 'destino', 'palanca', 'planeta'];
const pawnOf = (msg, id) => msg.game.players.find((p) => p.id === id);
async function setup(t, opts) { const srv = await startBoardServer(opts); t.after(() => srv.close()); return srv; }

describe('se cae la conexión en cada fase', () => {
  it('están todas', () => assert.ok(PHASES.length >= 14, PHASES.join()));
  for (const phase of PHASES) {
    it(`${phase}: vuelve a tiempo y sigue donde estaba; si tarda, se le salta y al volver juega`, { timeout: 60_000 }, async (t) => {
      const srv = await setup(t), people = await srv.players(3), stage = await reach(srv, people, phase);
      const before = last(people[0]), who = onTurn(people, before) ?? people[0], rest = people.filter((other) => other !== who), me = last(who).you.id;
      // 1. Se cae un momento y vuelve sola: misma fase, lo suyo igual y nadie se entera de más.
      const mine = last(who).you;
      await who.ws.close();
      const dropped = await until(rest[0], (msg) => !msg.room.players.find((p) => p.id === me).connected);
      assert.equal(pawnOf(dropped, me).away, false, 'todavía se le espera');
      if (CHOICES.includes(phase)) assert.deepEqual([dropped.game.phase, dropped.game.endsAt], [phase, null], 'a quien elige se le para el reloj');
      await srv.connect(who);
      const back = await until(who, (msg) => msg.room.players.every((p) => p.connected));
      if (back.game.seq === before.game.seq) {
        assert.equal(back.game.phase, phase);
        assert.notEqual(back.game.endsAt, null);
        assert.deepEqual(back.game.now, last(rest[0]).game.now);
        assert.deepEqual(back.you.question?.q, mine.question?.q, 'la misma pregunta');
        assert.deepEqual(back.you.mini?.own, mine.mini?.own);
      } else assert.ok(!CHOICES.includes(phase), 'solo se sigue sin quien falta donde contestan todos');
      // 2. Se cae y no vuelve a tiempo.
      await who.ws.close();
      stage.go(rest);
      const away = await until(rest[0], (msg) => msg.game && (msg.room.phase === 'finished' || pawnOf(msg, me).away), { timeout: 15_000, label: 'que descanse' });
      if (away.room.phase !== 'finished') {
        await until(rest[0], (msg) => msg.room.phase === 'finished' || eventsOf(rest[0]).some((event) => event.t === 'salta' && msg.game.players[event.player].id === me), { timeout: 15_000, label: 'que se le salte' });
        // 3. Vuelve y juega hasta el final.
        await srv.connect(who);
        await until(who, (msg) => msg.room.phase === 'finished' || !pawnOf(msg, me).away);
        robot(srv, who, { right: 0.9 });
      }
      const end = await until(rest[0], (msg) => msg.room.phase === 'finished', { timeout: 40_000 });
      assert.equal(end.game.final.reason, 'estrella');
      inspectAll(people);
      assert.deepEqual(srv.warnings, []);
    });
  }
});

describe('se va del todo en cada fase', () => {
  for (const phase of PHASES) {
    it(`${phase}: su ficha se quita y los demás siguen; si queda uno, acaba sin ganadores`, { timeout: 60_000 }, async (t) => {
      const srv = await setup(t), people = await srv.players(3), stage = await reach(srv, people, phase);
      const who = onTurn(people) ?? people[0], rest = people.filter((other) => other !== who), me = last(who).you.id;
      const left = await ask(who, 'bd_room_leave');
      assert.deepEqual([left.t, left.reason, left.code], ['bd_room_left', 'left', stage.code]);
      const after = await until(rest[0], (msg) => pawnOf(msg, me).gone);
      assert.deepEqual(after.room.players.filter((p) => p.id === me).map((p) => p.connected), [false], 'su nombre se guarda para poder contarlo, pero ya no está');
      if (CHOICES.includes(phase)) assert.notEqual(after.game.turn, before(after, me), 'el turno pasa');
      await fails(who, 'bd_room_join', { code: stage.code }, 'game_in_progress');
      // El segundo que se va deja a uno solo: se acaba, sin ganadores.
      await ok(rest[1], 'bd_room_leave');
      const end = await until(rest[0], (msg) => msg.room.phase === 'finished');
      assert.deepEqual([end.game.final.reason, end.game.final.winners, end.you.paid], ['solo', [], { game: false, win: false, why: 'corta' }]);
      assert.equal(eventsOf(rest[0]).filter((event) => event.t === 'baja').length, 2);
      inspectAll(people);
      assert.deepEqual(srv.warnings, []);
    });
  }
  const before = (msg, id) => msg.game.players.findIndex((p) => p.id === id);
});

describe('a media pregunta de su turno', () => {
  /** Hasta la primera pregunta, con el reloj bien largo. */
  async function asked(t, timings = {}) {
    const srv = await setup(t, { timings: { ...SLOW, ...timings } }), people = await srv.players(3), code = await startMatch(people[0], people.slice(1));
    await rig(srv, code, (game) => { game.now = { ...game.now, retry: 'uno' }; });
    const who = onTurn(people);
    await act(who, 'bd_retry');
    await Promise.all(people.map((one) => until(one, phaseIs('pregunta'))));
    return { srv, who, other: people.find((one) => one !== who), people, seq: last(who).game.seq };
  }
  it('se le cae la conexión: el reloj sigue, y si vuelve a tiempo la contesta', async (t) => {
    const { srv, who, other, people, seq } = await asked(t), { endsAt } = last(other).game;
    await who.ws.close();
    await sleep(400);                                                             // más de lo que se tarda en dejar de esperarle (disconnectHoldMs)
    assert.deepEqual([last(other).game.seq, last(other).game.endsAt], [seq, endsAt]);
    await srv.connect(who);
    const { you } = await until(who, phaseIs('pregunta'));
    await act(who, 'bd_answer', { answer: correctAnswerFor(you.question.q) });
    assert.equal((await until(other, phaseIs('solucion'))).game.question.right, true);
    inspectAll(people);
  });
  it('no vuelve: al pasar a descansar se ve la solución y se sigue', async (t) => {
    const { who, other, people } = await asked(t, { solucionMs: 300 });
    await who.ws.close();
    const { game, you } = await until(other, phaseIs('solucion'));
    assert.deepEqual([game.question.right, game.question.next, you.question.taken, Boolean(you.question.solution)], [false, null, false, true]);
    await until(other, (msg) => msg.game.phase === 'turno' && msg.game.players[msg.game.turn].id === last(other).you.id || msg.game.turn !== game.turn);
    inspectAll(people);
  });
  it('se va: nadie se queda esperando al reloj', async (t) => {
    const { who, other, people } = await asked(t, { solucionMs: 300 }), { turn } = last(other).game;
    await ok(who, 'bd_room_leave');
    assert.equal((await until(other, phaseIs('solucion'))).game.question.right, false);
    await until(other, (msg) => msg.game.phase === 'turno' && msg.game.turn !== turn);
    inspectAll(people);
  });
});

describe('descansar, quedarse solo y no estar nadie', () => {
  it('dos turnos seguidos sin tocar nada y descansa; con «Aquí estoy» vuelve; si descansan todos, la partida se para', { timeout: 40_000 }, async (t) => {
    const srv = await setup(t), people = await srv.players(2);
    await startMatch(people[0], [people[1]]);
    robot(srv, people[1]);                                                       // solo juega el segundo
    const me = last(people[0]).you.id;
    const away = await until(people[1], (msg) => msg.room.phase === 'finished' || pawnOf(msg, me).away, { timeout: 20_000 });
    assert.equal(away.room.phase, 'playing');
    assert.ok(away.room.players.find((p) => p.id === me).connected, 'sigue conectada: solo descansa');
    await ok(people[0], 'bd_here');
    assert.equal(pawnOf(await until(people[1], (msg) => !pawnOf(msg, me).away), me).away, false);
    inspectAll(people);
  });
  it('sin que nadie toque nada, se para y no gasta; un toque y sigue', { timeout: 40_000 }, async (t) => {
    const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    const halted = await until(people[0], (msg) => msg.game.players.every((p) => p.away), { timeout: 20_000 });
    assert.equal(halted.game.endsAt, null);
    const { seq } = halted.game;
    await sleep(300);
    assert.equal(srv.room(code).game.seq, seq, 'quieta');
    await ok(people[1], 'bd_here');
    const on = await until(people[1], (msg) => msg.game.endsAt !== null);
    assert.equal(on.game.players[on.game.turn].id, last(people[1]).you.id, 'le toca a quien ha vuelto');
    for (const who of people) robot(srv, who);
    await until(people[0], (msg) => msg.room.phase === 'finished', { timeout: 30_000 });
    inspectAll(people);
    assert.deepEqual(srv.warnings, []);
  });
  it('se caen todos: la partida espera parada; si vuelve alguien, sigue; si no, se cierra', { timeout: 40_000 }, async (t) => {
    const srv = await setup(t, { timings: SLOW }), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    await Promise.all(people.map((who) => who.ws.close()));
    await sleep(150);
    assert.ok(srv.room(code).halted, 'sin nadie, parada');
    await srv.connect(people[1]);
    const back = await until(people[1], (msg) => msg.room.phase === 'playing');
    assert.equal(back.room.hostId, back.you.id, 'el mando pasa a quien está');
    await people[1].ws.close();
    await sleep(900);
    assert.equal(srv.room(code), undefined);
    assert.equal(srv.hub.stats().seats, 0);
    await srv.connect(people[0]);
    await fails(people[0], 'bd_room_resume', {}, 'not_in_room');
  });
  it('en una segunda pestaña: la primera deja de jugar y la nueva tiene el sitio', async (t) => {
    const srv = await setup(t, { timings: SLOW }), people = await srv.players(2);
    await startMatch(people[0], [people[1]]);
    const old = people[0].ws;
    await srv.connect(people[0]);
    const session = await ok(people[0], 'bd_session_get');
    assert.equal(session.room.here, false);
    await ok(people[0], 'bd_room_resume');
    assert.equal((await old.waitFor('bd_room_left')).reason, 'replaced');
    await fails({ ws: old }, 'bd_roll', { seq: 1 }, 'not_in_room');
    assert.equal((await ok(people[0], 'bd_session_get')).room.here, true);
  });
  it('se saca de una partida a quien no está, y no a quien juega', { timeout: 20_000 }, async (t) => {
    const srv = await setup(t, { timings: SLOW }), [host, leo, mia] = await srv.players(3), code = await startMatch(host, [leo, mia]);
    const id = last(leo).you.id;
    await fails(host, 'bd_kick', { playerId: id }, 'wrong_phase');
    await leo.ws.close();
    await until(host, (msg) => !msg.room.players.find((p) => p.id === id).connected);
    await ok(host, 'bd_kick', { playerId: id });
    await until(mia, (msg) => pawnOf(msg, id).gone);
    await srv.connect(leo);
    await fails(leo, 'bd_room_join', { code }, 'banned');
  });
  it('si algo falla por dentro, se pasa al turno siguiente: nunca se queda colgada', async (t) => {
    const srv = await setup(t, { timings: { ...SLOW, destinoMs: 60 } }), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    await rig(srv, code, (game) => { game.players[0].item = 'empujon'; });         // con Empujón, siempre hay que elegir
    srv.room(code).game.players[0].cell = 3;
    await act(onTurn(people), 'bd_roll');
    const { game } = srv.room(code);
    if (game.phase === 'destino') { game.players[0].cell = 9999; await until(people[0], (msg) => msg.game.turn === 1); assert.equal(srv.warnings.length, 1); }
  });
  it('quien había acertado la pregunta final se va: la última ronda deja de serlo', async (t) => {
    const srv = await setup(t, { timings: SLOW }), people = await srv.players(3), code = await startMatch(people[0], people.slice(1));
    await rig(srv, code, (game) => { game.done = [2]; game.lastRound = true; });
    const id = last(people[0]).game.players[2].id, winner = people.find((who) => last(who).you.id === id);
    await until(people[0], (msg) => msg.game.lastRound);
    await ok(winner, 'bd_room_leave');
    const other = people.find((who) => who !== winner);
    assert.equal((await until(other, (msg) => pawnOf(msg, id).gone)).game.lastRound, false);
    await act(other, 'bd_here');
    assert.ok(phaseIs('turno')(last(other)));
  });
});
