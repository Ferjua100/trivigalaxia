// «El Gran Viaje» en línea: los fallos que encontraron las dos pruebas de antes de publicar, cada uno con el suyo (docs/TABLERO-ONLINE.md §13).
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { CROWD, UNPAID } from '../../shared/tablero/online.js';
import { correctAnswerFor } from '../helpers.js';
import { specFor } from '../../server/realtime/board-lib/round.js';
import { exits } from '../../shared/tablero/reglas.js';
import { act, configOf, eventsOf, fails, fakeMinis, FAST, inspectAll, last, ok, onTurn, openRoom, phaseIs, reach, rig, robot, sleep, startBoardServer, startMatch, until, SLOW } from '../tablero-kit.js';

const CALM = { timings: SLOW };
const pawnOf = (msg, id) => msg.game.players.find((p) => p.id === id);
async function setup(t, opts = CALM) { const srv = await startBoardServer(opts); t.after(() => srv.close()); return srv; }
const idOf = (who) => last(who).you.id;
/** Quien juega, a un paso de la Gran Estrella y con todos los emblemas, tira y se le pregunta la final. */
async function finalQuestion(srv, people, code, change = () => {}) {
  await rig(srv, code, (game, room) => {
    const spec = specFor(game), before = spec.cells.find((cell) => !cell.star && exits(spec.cells, cell.id).includes(spec.star));
    Object.assign(game.players[game.turn], { cell: before.id, emblems: [...game.packs] });
    change(game, room);
  });
  const who = onTurn(people);
  await act(who, 'bd_roll');
  const { game } = last(who);
  if (game.phase === 'destino') await act(who, 'bd_go', { to: specFor(srv.room(code).game).star });
  assert.deepEqual([last(who).game.phase, last(who).game.question?.why], ['pregunta', 'final']);
  return who;
}
const right = (who) => act(who, 'bd_answer', { answer: correctAnswerFor(last(who).you.question.q) });

describe('irse después de acertar la pregunta final', () => {
  it('mientras se ve la solución: ya no cuenta, y los demás siguen jugando', async (t) => {
    const srv = await setup(t, { timings: { ...SLOW, solucionMs: 800 } }), people = await srv.players(3), code = await startMatch(people[0], people.slice(1), { mapa: 'estelar' });
    const who = await finalQuestion(srv, people, code), rest = people.filter((other) => other !== who), me = idOf(who);
    for (const one of [who, ...rest]) await right(one);
    await until(rest[0], (msg) => msg.game.phase === 'solucion' && msg.game.question.right);
    await ok(who, 'bd_room_leave');
    await until(rest[0], (msg) => pawnOf(msg, me).gone);
    const next = await until(rest[0], (msg) => msg.game.phase === 'turno', { timeout: 15_000 });
    assert.equal(next.game.lastRound, false, 'no hay última ronda: quien había llegado ya no está');
    assert.deepEqual(srv.room(code).game.done, []);
    assert.ok(!eventsOf(rest[0]).some((event) => event.t === 'emblema'));
    inspectAll(people);
  });
});

describe('la victoria cuando se van los demás', () => {
  it('quien ya había llegado gana, aunque el otro se vaya antes de acabar la ronda', async (t) => {
    const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    await rig(srv, code, (game) => { game.done = [0]; game.lastRound = true; game.turn = 1; });
    const winner = people.find((who) => idOf(who) === last(people[0]).game.players[0].id), other = people.find((who) => who !== winner);
    await ok(other, 'bd_room_leave');
    const end = await until(winner, (msg) => msg.room.phase === 'finished');
    assert.deepEqual([end.game.final.reason, end.game.final.winners], ['estrella', [idOf(winner)]]);
  });
  for (const when of ['pregunta', 'solucion']) {
    it(`también si se va en «${when}», con la final ya acertada`, async (t) => {
      const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]], { mapa: 'estelar' });
      const who = await finalQuestion(srv, people, code), other = people.find((one) => one !== who);
      await right(who);
      if (when === 'solucion') { await right(other); await until(who, phaseIs('solucion')); }
      assert.equal(last(who).game.phase, when);
      await ok(other, 'bd_room_leave');
      const end = await until(who, (msg) => msg.room.phase === 'finished');
      assert.deepEqual([end.game.final.reason, end.game.final.winners], ['estrella', [idOf(who)]]);
      inspectAll(people);
    });
  }
  it('sin haberla contestado, o fallándola, no gana nadie', async (t) => {
    const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]], { mapa: 'estelar' });
    const who = await finalQuestion(srv, people, code), other = people.find((one) => one !== who);
    await ok(other, 'bd_room_leave');
    const end = await until(who, (msg) => msg.room.phase === 'finished');
    assert.deepEqual([end.game.final.reason, end.game.final.winners], ['solo', []]);
  });
  it('se cobra si quien se fue había jugado de verdad; si no, se dice por qué', { timeout: 40_000 }, async (t) => {
    const srv = await setup(t);
    for (const answered of [6, 1]) {
      const people = await srv.players(2), code = await startMatch(people[0], [people[1]], { mapa: 'estelar' });
      const who = await finalQuestion(srv, people, code, (game, room) => {
        game.trip.round = 5; game.runningSince -= 10 * 60_000;                      // diez minutos jugando sin parar
        for (const member of room.players.values()) Object.assign(member.stats, { asked: 8, answered: member.id === game.players[game.turn].id ? 6 : answered, right: 4 });
      });
      const other = people.find((one) => one !== who);
      await right(who);
      await ok(other, 'bd_room_leave');
      const { you, game } = await until(who, (msg) => msg.room.phase === 'finished');
      assert.deepEqual(game.final.winners, [you.id]);
      assert.deepEqual(you.paid, answered > 1 ? { game: true, win: true, why: null } : { game: true, win: false, why: 'rival' });
    }
  });
});

it('por qué no se ha cobrado: cada motivo es el suyo y tiene su frase', { timeout: 60_000 }, async (t) => {
  const srv = await setup(t), whys = new Set();
  const cases = { corta: () => {}, pocas: ({ stats }, game) => { game.playedMs += 600_000; stats.answered = 1; }, tope: (member, game) => { game.playedMs += 600_000; } };
  for (const [why, change] of Object.entries(cases)) {
    const people = await srv.players(2), code = await startMatch(people[0], [people[1]]), [ana] = people;
    if (why === 'tope') for (let i = 0; i < 3; i++) srv.services.activity.recordGame({ userId: ana.id, mode: 'board', online: true, packIds: ['uno'], difficulty: 1, correct: 1, total: 2, maxStreak: 1, score: 1, weeklyPoints: 0, perfect: false, place: null, players: 2, won: true, coins: 0, xp: 0, durationMs: 1000, meta: {} });
    await rig(srv, code, (game, room) => {
      game.trip.round = 5; game.done = [game.players.findIndex((p) => p.id === idOf(ana))];
      for (const member of room.players.values()) Object.assign(member.stats, { asked: 8, answered: 6, right: 4 });
      change(room.players.get(idOf(ana)), game);
    });
    srv.hub.game.finish(srv.room(code), []);
    const { you } = await until(ana, (msg) => msg.room.phase === 'finished');
    assert.deepEqual([you.paid.win, you.paid.why, you.paid.game], [false, why, why === 'tope']);
    assert.ok(UNPAID[why]);
    whys.add(why);
    for (const who of people) await ok(who, 'bd_room_leave');
  }
  assert.deepEqual([...whys, 'rival'].sort(), Object.keys(UNPAID).sort());
});

it('descansar y volver con la ballena delante: puede viajar, y no se le dice que ya tiene todos los emblemas', { timeout: 40_000 }, async (t) => {
  const srv = await setup(t, { timings: FAST }), people = await srv.players(3), stage = await reach(srv, people, 'ballena-pregunta'), [, leo] = people;
  stage.mute = true;
  srv.hub.setTimings({ ...SLOW, reconnectGraceMs: 5000 });
  await rig(srv, stage.code, (game) => {                                         // como si la ballena hubiera llegado mientras descansaba
    Object.assign(game.players.find((p) => p.id === idOf(leo)), { away: true, emblems: [] });
    game.whale.can = game.whale.can.filter((id) => id !== idOf(leo));
  });
  assert.equal(last(leo).you.whale.step, 'pregunta', 'ni un «¡Ya tienes todos los emblemas!»');
  await ok(leo, 'bd_here');
  await until(leo, (msg) => msg.game.whale.can.includes(idOf(leo)));
  for (const who of people) if (!last(who).you.question.taken) await right(who);
  const choose = await until(leo, (msg) => msg.you.whale?.step === 'elige');
  assert.ok(choose.you.whale.stops.length);
  const to = choose.you.whale.stops[0];
  for (const who of people) if (last(who).you.whale?.step === 'elige') await act(who, 'bd_station', { cell: last(who).you.whale.stops[0] });
  await until(leo, (msg) => msg.game.events.some((event) => event.t === 'ballena'));
  const ride = eventsOf(leo).findLast((event) => event.t === 'ballena').moves.find((move) => last(leo).game.players[move.player].id === idOf(leo));
  assert.equal(ride.to, to);
  inspectAll(people);
});

describe('el modo se apaga con una sala eligiendo mapa', () => {
  it('si se queda una sola persona, la sala se cierra', async (t) => {
    const srv = await setup(t), [ana, leo] = await srv.players(2), code = await openRoom(ana, [leo], configOf(3, { map: { modo: 'voto', mapa: null } }));
    await ok(ana, 'bd_start');
    srv.services.control.update(null, { modes: { board: false } });
    assert.ok(srv.room(code), 'a quien ya jugaba se le deja seguir');
    await ok(leo, 'bd_room_leave');
    assert.equal((await ana.ws.waitFor('bd_room_left')).reason, 'mode_off');
    assert.equal(srv.room(code), undefined);
    assert.equal(srv.hub.stats().seats, 0);
  });
  it('irse de una sala recuperada que aún elegía mapa no falla', { timeout: 40_000 }, async (t) => {
    const DATA_DIR = mkdtempSync(path.join(tmpdir(), 'tablero-mapa-'));
    t.after(() => rmSync(DATA_DIR, { recursive: true, force: true }));
    const wait = { timings: { ...SLOW, restartWaitMs: 60_000, reconnectGraceMs: 60_000 }, config: { DATA_DIR } };
    let srv = await startBoardServer(wait);
    const people = await srv.players(2), code = await openRoom(people[0], [people[1]], configOf(3, { map: { modo: 'voto', mapa: null } }));
    await ok(people[0], 'bd_start');
    await (srv.stop ?? srv.close)();
    srv = await startBoardServer(wait);
    t.after(() => srv.close());
    const room = srv.room(code);
    assert.deepEqual([room.phase, room.pausedFrom], ['paused', 'map']);
    const member = [...room.players.values()][1];
    srv.hub.leave(room, member, 'left');
    assert.deepEqual([room.phase, room.players.size, srv.warnings], ['lobby', 1, []]);
  });
});

it('a quien juega se le espera un rato por turno, no por caída', { timeout: 20_000 }, async (t) => {
  const srv = await setup(t, { timings: { ...SLOW, reconnectGraceMs: 600 } }), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
  const who = onTurn(people), other = people.find((one) => one !== who);
  for (let i = 0; i < 2; i++) {
    await who.ws.close();
    await until(other, (msg) => msg.game.endsAt === null);
    await sleep(350);
    await srv.connect(who);
    await until(other, (msg) => msg.game.endsAt !== null);
  }
  await who.ws.close();
  await until(other, (msg) => msg.room.players.some((p) => !p.connected));
  assert.notEqual(last(other).game.endsAt, null, 'ya se le ha esperado bastante: el reloj sigue');
  assert.ok(srv.room(code).waitedMs >= 600);
});

describe('un reloj cuando son muchos', () => {
  it('se pone solo al llegar el quinto, se ve, y se quita si se va', async (t) => {
    const srv = await setup(t), people = await srv.players(6), [ana] = people, code = await openRoom(ana, people.slice(1, 4));
    assert.deepEqual([last(ana).room.config.clock, last(ana).room.clockAuto], [0, false]);
    await ok(people[4], 'bd_room_join', { code });
    await until(ana, (msg) => msg.room.clockAuto && msg.room.config.clock === CROWD.clock);
    await ok(people[4], 'bd_room_leave');
    await until(ana, (msg) => !msg.room.clockAuto && msg.room.config.clock === 0);
    await ok(people[4], 'bd_room_join', { code });
    await ok(ana, 'bd_room_config', { config: { clock: 0 } });
    assert.deepEqual([last(ana).room.config.clock, last(ana).room.clockAuto], [0, false], 'manda quien crea la sala');
    await ok(people[5], 'bd_room_join', { code });
    assert.equal((await until(ana, (msg) => msg.room.players.length === 6)).room.config.clock, 0);
    inspectAll(people);
  });
  it('con la partida rápida no hace falta: se quita, y vuelve si se apaga', async (t) => {
    const srv = await setup(t), people = await srv.players(5), [ana] = people, clock = () => [last(ana).room.config.quick, last(ana).room.config.clock, last(ana).room.clockAuto];
    await openRoom(ana, people.slice(1));
    assert.deepEqual(clock(), [false, CROWD.clock, true]);
    await ok(ana, 'bd_room_config', { config: { quick: true } });
    assert.deepEqual(clock(), [true, 0, false], 'nadie se queda con un reloj que no ha elegido');
    await ok(ana, 'bd_room_config', { config: { quick: false } });
    assert.deepEqual(clock(), [false, CROWD.clock, true]);
    await ok(ana, 'bd_room_config', { config: { clock: 40 } });
    await ok(ana, 'bd_room_config', { config: { quick: true } });
    assert.deepEqual(clock(), [true, 40, false], 'el elegido se respeta');
    inspectAll(people);
  });
  it('si ya se había elegido uno, no se toca', async (t) => {
    const srv = await setup(t), people = await srv.players(5), [ana] = people;
    await openRoom(ana, people.slice(1), configOf(3, { clock: 20 }));
    assert.deepEqual([last(ana).room.config.clock, last(ana).room.clockAuto], [20, false]);
  });
});

describe('«¿Qué número saldrá?»', () => {
  it('se pone en cualquier momento, se mira en la tirada siguiente de otra persona y solo se dice quién acierta', async (t) => {
    const srv = await setup(t), people = await srv.players(3), code = await startMatch(people[0], people.slice(1)), who = onTurn(people), [leo, mia] = people.filter((one) => one !== who);
    for (const n of [0, 7, 'x', 2.5]) await fails(leo, 'bd_guess', { n }, 'validation');
    const before = last(who).game.seq;
    assert.deepEqual([(await ok(leo, 'bd_guess', { n: 1 })).t, (await ok(leo, 'bd_guess', { n: 3 })).n], ['bd_guess', 3]);
    await ok(mia, 'bd_guess', { n: 5 });
    await ok(who, 'bd_guess', { n: 3 });
    assert.equal(last(who).game.seq, before, 'no mueve la partida ni se cuenta a nadie');
    srv.hub.rng = () => 0.4;                                                        // un 3
    await act(who, 'bd_roll');
    const { game } = await until(leo, (msg) => msg.game.events.some((event) => event.t === 'dado')), rolled = game.events.find((event) => event.t === 'dado');
    if (rolled.n === 3) assert.deepEqual(rolled.guessed, [game.players.findIndex((p) => p.id === idOf(leo))]); else assert.equal(rolled.guessed, undefined);
    await until(mia, (msg) => msg.you.guess === null);
    assert.equal(last(leo).you.guess, null);
    assert.equal((await until(who, (msg) => msg.game.events.some((event) => event.t === 'dado'))).you.guess, 3, 'la suya vale para la tirada de otra persona');
    assert.equal(srv.room(code).players.get(idOf(leo)).stats.guesses, rolled.n === 3 ? 1 : 0);
    inspectAll(people);
  });
  it('despierta a quien descansaba', async (t) => {
    const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]]), other = people.find((one) => one !== onTurn(people));
    await rig(srv, code, (game) => { game.players.find((p) => p.id === idOf(other)).away = true; });
    await ok(other, 'bd_guess', { n: 2 });
    await until(other, (msg) => !pawnOf(msg, idOf(other)).away);
    assert.equal(last(other).you.guess, 2);
  });
});

it('al ver las soluciones del minijuego, «Seguir» de todos las acaba', { timeout: 40_000 }, async (t) => {
  const srv = await setup(t, { timings: FAST }), people = await srv.players(3);
  const stage = await reach(srv, people, 'mini-solucion');
  stage.mute = true;
  const { seq } = last(people[0]).game;
  await ok(people[0], 'bd_next', { seq }); await ok(people[1], 'bd_next', { seq });
  assert.deepEqual([last(people[2]).game.phase, last(people[2]).game.mini.done.length], ['mini-solucion', 2]);
  const from = Date.now();
  await ok(people[2], 'bd_next', { seq });
  await until(people[2], (msg) => msg.game.seq > seq);
  assert.ok(Date.now() - from < 1000);
  inspectAll(people);
});

it('la primera vez que sale cada sorpresa se avisa, y solo la primera', { timeout: 60_000 }, async (t) => {
  const srv = await setup(t, { timings: FAST, minis: fakeMinis() }), people = await srv.players(3);
  await startMatch(people[0], people.slice(1), { mapa: 'juguete' });
  for (const who of people) robot(srv, who, { right: 0.6 });
  await until(people[0], (msg) => msg.room.phase === 'finished', { timeout: 50_000 });
  const trains = eventsOf(people[0]).filter((event) => event.t === 'tren');
  assert.ok(trains.length > 2);
  assert.deepEqual(trains.map((event) => Boolean(event.first)), trains.map((_, i) => i === 0));
  inspectAll(people);
});
