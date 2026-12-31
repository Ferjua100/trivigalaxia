// «El Gran Viaje» en línea: un minuto para cada decisión, «Decidir deprisa», y lo que dura la solución cuando alguien mira (docs/TABLERO-ONLINE.md §3.2).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LEVERS, RULES, leverSides } from '../../shared/tablero/mecanicas.js';
import { GAME_PHASES } from '../../shared/tablero/online.js';
import { specFor } from '../../server/realtime/board-lib/round.js';
import { correctAnswerFor, wrongAnswerFor } from '../helpers.js';
import { act, inspectAll, last, ok, onTurn, phaseIs, reach, rig, sleep, startBoardServer, startMatch, until, FAST, SLOW } from '../tablero-kit.js';

async function setup(t, opts) { const srv = await startBoardServer(opts); t.after(() => srv.close()); return srv; }

describe('el minuto para decidir', () => {
  it('sin prisa, cada decisión tiene su minuto; «Decidir deprisa», el tiempo corto de su fase, y quien entra lo sabe', { timeout: 40_000 }, async (t) => {
    for (const hurry of [false, true]) {
      const srv = await setup(t, { timings: SLOW }), people = await srv.players(2), code = await startMatch(people[0], [people[1]], { hurry });
      assert.equal(last(people[1]).room.config.hurry, hurry);
      assert.equal(last(people[1]).game.ms, hurry ? GAME_PHASES.turno.ms : 60_000);
      await rig(srv, code, (game) => { game.players[game.turn].item = 'empujon'; });         // con Empujón, siempre hay que elegir
      const from = Date.now();
      await act(onTurn(people), 'bd_roll');
      const next = await until(people[1], (msg) => msg.game.phase !== 'turno');
      assert.ok(Date.now() - from < 1500, 'en cuanto se decide, se sigue');
      assert.equal(next.game.phase, 'destino'); assert.equal(next.game.ms, hurry ? GAME_PHASES.destino.ms : 60_000);
      inspectAll(people);
    }
  });
  it('una sala guardada antes, sin ese ajuste, tiene su minuto', async (t) => {
    const srv = await setup(t, { timings: SLOW }), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    await rig(srv, code, (_, room) => { room.config = { ...room.config }; delete room.config.hurry; });
    await act(onTurn(people), 'bd_roll');
    await until(people[0], (msg) => msg.game.phase !== 'turno');
    if (GAME_PHASES[last(people[0]).game.phase].decide) assert.equal(last(people[0]).game.ms, 60_000);
    else assert.equal(last(people[0]).game.phase, 'pregunta');
  });
  it('a quien se le corta la conexión una y otra vez no se le espera un minuto entero', async (t) => {
    const srv = await setup(t, { timings: { ...SLOW, reconnectGraceMs: 20_000, turnoMs: 500 } }), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    const who = onTurn(people), other = people.find((one) => one !== who), { seq, endsAt } = last(other).game;
    srv.room(code).waitedMs = 20_000;                                              // ya se le ha esperado todo lo que toca
    await who.ws.close();
    const cut = await until(other, (msg) => msg.room.players.some((p) => !p.connected));
    assert.ok(cut.game.endsAt < endsAt - 50_000, 'sigue el reloj, con el tiempo corto');
    await until(other, (msg) => msg.game.seq > seq, { timeout: 4000 });
  });
  it('la ballena: si a quien le falta elegir estación se le ha caído la conexión, tampoco', { timeout: 40_000 }, async (t) => {
    const srv = await setup(t, { timings: { ...FAST, reconnectGraceMs: 20_000 } }), people = await srv.players(3), stage = await reach(srv, people, 'ballena-pregunta'); stage.mute = true;
    const [chooser, ...rest] = people, short = 700;
    srv.hub.timings = { ...srv.hub.timings, 'ballena-eligeMs': short, whaleChooseMs: 5000, decideMs: 60_000 };
    const reply = (who, how) => act(who, 'bd_answer', { answer: how(last(who).you.question.q) });
    await reply(chooser, correctAnswerFor); for (const who of rest) await reply(who, wrongAnswerFor);
    await Promise.all(rest.map((who) => until(who, phaseIs('ballena-segunda'))));
    await chooser.ws.close(); await sleep(200);
    for (const who of rest) await reply(who, wrongAnswerFor);
    assert.equal((await until(rest[0], phaseIs('ballena-elige'))).game.ms, short);
    await until(rest[0], (msg) => msg.game.phase !== 'ballena-elige', { timeout: 5000 });
  });
});

describe('la palanca, con un minuto por delante', () => {
  it('a quién llevaría cada vía se cuenta en cada mensaje: si alguien se va mientras se elige, ya no sale; y si el tren no sale en esta ronda o es la última, a nadie', async (t) => {
    const srv = await setup(t, { timings: SLOW }), people = await srv.players(3), code = await startMatch(people[0], people.slice(1));
    const lever = (round) => rig(srv, code, (game) => { for (const p of game.players) p.cell = 0; game.trip.round = round; game.turn = 1; game.phase = 'palanca'; });
    await lever(RULES.train.every);
    const { game } = srv.room(code), who = onTurn(people), first = people.find((one) => last(one).you.index === 0), sides = () => last(who).game.now.sides, riders = () => sides().derecha.map((m) => m.player);
    assert.deepEqual(sides(), leverSides(specFor(game), game.players, 1)); assert.deepEqual(riders(), [0, 1]);
    await ok(first, 'bd_room_leave'); await until(who, (msg) => msg.game.players[0].gone);
    assert.deepEqual(riders(), [1]);
    const none = Object.fromEntries(LEVERS.map((side) => [side, []]));
    await rig(srv, code, (now) => { now.lastRound = true; }); assert.deepEqual(sides(), none, 'en la última ronda ya no sale');
    if (RULES.train.every > 1) { game.lastRound = false; await lever(RULES.train.every + 1); assert.deepEqual(sides(), none); }
    inspectAll([who]);
  });
});

describe('la solución y «Seguir»', () => {
  /** Hasta la solución del primer turno. */
  async function solved(t, more = {}) {
    const srv = await setup(t, { timings: { ...SLOW, readMs: 700 } }), people = await srv.players(2), code = await startMatch(people[0], [people[1]], more);
    await rig(srv, code, (game) => { game.now = { ...game.now, retry: 'uno' }; });
    const who = onTurn(people), other = people.find((one) => one !== who);
    await act(who, 'bd_retry'); await until(who, phaseIs('pregunta'));
    await act(who, 'bd_answer', { answer: correctAnswerFor(last(who).you.question.q) });
    await until(who, phaseIs('solucion'));
    return { srv, who, other, from: Date.now(), seq: last(who).game.seq };
  }
  it('con alguien mirando dura lo justo para leerla, aunque se pulse antes; el toque no se pierde y repetirlo no la alarga', async (t) => {
    for (const hurry of [false, true]) {
      const { who, other, from, seq } = await solved(t, { hurry });
      await act(who, 'bd_next');
      assert.equal(last(who).game.phase, 'solucion', 'aún se ve');
      await sleep(250); await act(who, 'bd_next');
      const next = await until(other, (msg) => msg.game.seq > seq), took = Date.now() - from;
      assert.notEqual(next.game.phase, 'solucion');
      assert.ok(took > 500 && took < 2500, `${took} ms`);
    }
  });
  it('sin nadie más delante, se sigue al momento', async (t) => {
    const { srv, who, other, seq } = await solved(t);
    await other.ws.close(); await until(who, (msg) => msg.room.players.some((p) => !p.connected));
    srv.hub.timings = { ...srv.hub.timings, readMs: 5500 };
    const from = Date.now();
    await act(who, 'bd_next'); await until(who, (msg) => msg.game.seq > seq);
    assert.ok(Date.now() - from < 2000);
  });
});
