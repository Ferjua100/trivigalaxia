// «El Gran Viaje» en línea: lo que pasa con cada mensaje. Que las reglas las mande el servidor (REGLAS §2, §3 y §8), que lo repetido, lo
// que llega fuera de turno y lo que viene con mala idea no cambie nada, y que ninguna solución viaje antes de tiempo.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { C2S } from '../../shared/tablero/online.js';
import { specFor } from '../../server/realtime/board-lib/round.js';
import { act, ask, eventsOf, fails, FAST, inspectAll, last, ok, onTurn, PACKS, phaseIs, reach, rig, robot, sleep, SLOW, startBoardServer, startMatch, until } from '../tablero-kit.js';
import { correctAnswerFor, wrongAnswerFor } from '../helpers.js';

async function setup(t, opts = { timings: SLOW }) { const srv = await startBoardServer(opts); t.after(() => srv.close()); return srv; }
const reply = (who, right) => act(who, 'bd_answer', { answer: (right ? correctAnswerFor : wrongAnswerFor)(last(who).you.question.q) });
const pawn = (msg, id) => msg.game.players.find((p) => p.id === id);
const idOf = (who) => last(who).you.id;
/** Contestan todos: `plan(who)` dice si bien, mal o (null) nada. */
async function answerAll(people, plan) { for (const who of people) { const right = plan(who); if (right !== null) await reply(who, right); } }
/** Una cosa cualquiera, la que toque: si es una pregunta, la falla. Espera a que lo vean todos. */
async function stepOnce(people) {
  const msg = last(people[0]), who = onTurn(people, msg), { phase, now, seq } = msg.game;
  if (phase === 'pregunta') await reply(who, false);
  else {
    const [t, data] = { turno: ['bd_roll', {}], numero: ['bd_number', { n: now?.numbers?.[0] }], destino: ['bd_go', { to: now?.options?.[0].id }], palanca: ['bd_lever', { lever: 'derecha' }], planeta: ['bd_planet', { packId: now?.packs?.[0] }], solucion: ['bd_next', {}] }[phase];
    await act(who, t, data);
  }
  await settled(people, seq);
}
/** Se juega hasta la próxima pregunta. Devuelve a quien le toca. */
async function toQuestion(people) {
  for (let i = 0; i < 40; i++) { if (last(people[0]).game.phase === 'pregunta') return onTurn(people); await stepOnce(people); }
  throw new Error('no llega a la pregunta');
}
const settled = (people, seq) => Promise.all(people.map((p) => until(p, (m) => m.game.seq > seq)));

describe('la pregunta', () => {
  it('solo la contesta quien juega; los demás miran la misma y no saben nada hasta que se cierra, que es enseguida', async (t) => {
    const srv = await setup(t), people = [await srv.player({ grade: 1 }), await srv.player({ grade: 4 }), await srv.player({ grade: 6 })], code = await startMatch(people[0], people.slice(1));
    const who = await toQuestion(people), others = people.filter((p) => p !== who), { game, you } = last(who), { q } = you.question, state = () => JSON.stringify(srv.room(code).game);
    assert.deepEqual([q.d, q.packId], [srv.hub.questions.levelOf([...srv.room(code).players.values()].find((p) => p.userId === who.id)), game.question.packId], 'de su nivel y del planeta que toca');
    assert.equal(Object.keys(srv.room(code).game.question.served).length, 1);
    for (const p of others) assert.deepEqual({ ...last(p).you.question, q: { ...last(p).you.question.q, id: q.id, d: q.d } }, you.question, 'la misma, y aún sin nada');
    // Una pestaña de antes de la actualización puede intentarlo: se le dice de quién es el turno y no cambia nada.
    const before = state();
    for (const p of others) for (const answer of [correctAnswerFor(q), null, undefined]) await fails(p, 'bd_answer', { seq: game.seq, answer }, 'not_your_turn');
    assert.equal(state(), before);
    inspectAll(people);
    const taken = await reply(who, true);
    assert.deepEqual(Object.keys(taken).sort(), ['answer', 'rid', 'seq', 't']);
    await settled(people, game.seq);
    for (const p of people) {
      const { game: { phase, question }, you: { question: seen } } = last(p);
      assert.deepEqual([phase, question.answered, question.right, seen.taken, seen.correct, seen.answer], ['solucion', [you.id], true, true, true, taken.answer]);
      assert.match(JSON.stringify(seen.solution), /Explicación/);
      assert.ok(!p.ws.messages.some((m) => m.t === 'bd_answered'), 'no hay a quién esperar');
      assert.equal(srv.services.activity.getCounter(p.id, 'answers') ?? 0, p === who ? 1 : 0, 'solo se le apunta a quien contesta');
    }
    const me = last(who);
    await fails(others[0], 'bd_next', { seq: me.game.seq }, 'not_your_turn');
    await act(who, 'bd_next');
    inspectAll(people);
  });

  it('en una estación, dos preguntas: falla y acierta, emblema; falla las dos y se queda, y en su turno lo reintenta', { timeout: 30_000 }, async (t) => {
    const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]], { surprise: false, minis: false });
    const first = onTurn(people), second = people.find((p) => p !== first), spec = specFor(srv.room(code).game), station = spec.cells.find((c) => c.kind === 'station').id;
    await rig(srv, code, (game) => { game.players[1].cell = station; });
    while (onTurn(people) !== second || last(second).game.phase !== 'turno') await stepOnce(people);
    let { seq } = last(second).game;
    // El segundo está en una estación que le falta: puede reintentar sin tirar.
    const station0 = spec.cells[station].pack.id;
    assert.deepEqual(last(second).game.now, { retry: station0, brought: false, final: false });
    await act(second, 'bd_retry');
    await until(first, phaseIs('pregunta'));
    assert.deepEqual([last(second).game.question.why, last(second).game.question.packId, last(second).game.question.try, last(second).game.question.tries], ['emblema', station0, 1, 2]);
    const q1 = last(second).you.question.q.id;
    ({ seq } = last(second).game);
    await reply(second, false);
    await settled(people, seq);
    assert.equal(last(second).game.question.next, 'segunda');
    await act(second, 'bd_next');
    await until(second, (m) => m.game.phase === 'pregunta' && m.game.question.try === 2);
    assert.notEqual(last(second).you.question.q.id, q1, 'otra pregunta');
    ({ seq } = last(second).game);
    await until(first, (m) => m.game.seq === seq);
    await reply(second, true);
    await settled(people, seq);
    assert.equal(last(second).game.question.right, true);
    await act(second, 'bd_next');
    const won = await until(second, (m) => pawn(m, idOf(second)).emblems.length === 1);
    assert.deepEqual([pawn(won, idOf(second)).emblems, pawn(won, idOf(second)).cell, won.game.trip.round], [[station0], station, 2]);
    inspectAll(people);
  });

  it('si quien juega no contesta, no hay segunda pregunta ni se apunta como fallo', { timeout: 20_000 }, async (t) => {
    const srv = await setup(t, { timings: { ...SLOW, secondMs: 25, solucionMs: 100, turnoMs: 100, destinoMs: 100, planetaMs: 100 } }), people = await srv.players(2), code = await startMatch(people[0], [people[1]], { surprise: false, minis: false });
    await rig(srv, code, (game) => { for (const p of game.players) p.cell = specFor(game).cells.find((c) => c.kind === 'station').id; });
    await until(people[0], (m) => m.game.phase === 'solucion');
    assert.equal(last(people[0]).game.question.next, null);
    for (const who of people) assert.equal(srv.services.activity.getCounter(who.id, 'answers') ?? 0, 0);
    inspectAll(people);
  });
});

describe('la Gran Estrella', () => {
  it('se completa la ronda y ganan juntos los que llegan', { timeout: 30_000 }, async (t) => {
    const srv = await setup(t), people = await srv.players(3), code = await startMatch(people[0], people.slice(1), { mapa: 'solar' });
    const star = specFor(srv.room(code).game).star;
    await rig(srv, code, (game) => { for (const i of [1, 2]) Object.assign(game.players[i], { cell: star, emblems: [...game.packs] }); });
    const step = async (right) => { const { seq } = last(people[0]).game; await reply(onTurn(people), right); await settled(people, seq); };
    await toQuestion(people);
    if (last(people[0]).game.question.why !== 'final') await step(false);      // si cae en un remolino, la primera pregunta ya es la final
    while (last(people[0]).game.question?.why !== 'final') {
      await stepOnce(people);
    }
    const winner = onTurn(people);
    assert.deepEqual([last(winner).game.turn, last(winner).game.lastRound], [1, false]);
    await step(true);
    let { seq } = last(winner).game;
    await act(winner, 'bd_next');
    await settled(people, seq);
    const next = onTurn(people);
    assert.deepEqual([last(next).game.turn, last(next).game.lastRound, last(next).game.question.why, last(next).room.phase], [2, true, 'final', 'playing'], 'no se acaba hasta que acabe la ronda');
    await step(false);                                                            // falla la primera…
    ({ seq } = last(next).game);
    await act(next, 'bd_next');
    await settled(people, seq);
    assert.equal(last(next).game.question.try, 2);
    await step(true);                                                             // …y acierta la segunda
    await act(next, 'bd_next');
    const end = await until(people[0], (m) => m.room.phase === 'finished');
    assert.deepEqual([end.game.final.reason, end.game.final.winners], ['estrella', [idOf(winner), idOf(next)]]);
    assert.ok(!end.game.events.some((e) => e.t === 'giro'), 'en la última ronda la órbita no gira');
    inspectAll(people);
  });

  it('el reloj: suena, se acaba la ronda y ganan quienes más emblemas llevan', { timeout: 60_000 }, async (t) => {
    const srv = await setup(t, { timings: { ...FAST, secondMs: 2, graceMs: 150 } }), people = await srv.players(3);
    await startMatch(people[0], people.slice(1), { emblems: 6, mapa: 'estelar', clock: 20 });
    for (const who of people) robot(srv, who, { right: 0.3, wait: 15 });
    const end = await until(people[0], (m) => m.room.phase === 'finished', { timeout: 50_000 });
    assert.equal(end.game.final.reason, 'reloj');
    const most = Math.max(...end.game.players.filter((p) => !p.away).map((p) => p.emblems.length));
    assert.deepEqual(end.game.final.winners, end.game.players.filter((p) => !p.away && p.emblems.length === most).map((p) => p.id));
    inspectAll(people);
  });
});

describe('los objetos', () => {
  const start = async (t, item) => {
    const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    await rig(srv, code, (game) => { for (const p of game.players) p.item = item; });
    const who = onTurn(people);
    await until(who, (m) => m.game.players[0].item === item);
    return { srv, people, code, who };
  };
  it('Dado a la carta: el número que diga, una vez, y solo del 1 al 6', async (t) => {
    const { people, who } = await start(t, 'carta');
    for (const n of [0, 7, 2.5, '3', null]) await fails(who, 'bd_item', { seq: last(who).game.seq, id: 'carta', n }, 'validation');
    await fails(who, 'bd_item', { seq: last(who).game.seq, id: 'dados' }, 'wrong_phase');
    const { game } = await act(who, 'bd_item', { id: 'carta', n: 4 });
    assert.deepEqual(game.events.slice(0, 2), [{ t: 'objeto', player: 0, item: 'carta' }, { t: 'dado', player: 0, n: 4 }]);
    assert.equal(game.players[0].item, null);
    inspectAll(people);
  });
  it('Dos dados: elige uno de los que han salido, y ninguno más', async (t) => {
    const { srv, people, who } = await start(t, 'dados');
    const seqs = [0.1, 0.9];
    srv.hub.rng = () => seqs.shift() ?? 0.5;
    const { game } = await act(who, 'bd_item', { id: 'dados' });
    assert.deepEqual([game.phase, game.now], ['numero', { numbers: [1, 6], item: 'dados' }]);
    await fails(who, 'bd_number', { seq: game.seq, n: 3 }, 'wrong_phase');
    await fails(who, 'bd_roll', { seq: game.seq }, 'wrong_phase');
    const after = (await act(who, 'bd_number', { n: 6 })).game;
    if (after.phase === 'destino') assert.equal(after.now.n, 6);
    inspectAll(people);
  });
  it('Empujón: solo después de tirar, uno arriba o abajo, y ni 0 ni 7', async (t) => {
    const { srv, people, who } = await start(t, 'empujon');
    await fails(who, 'bd_item', { seq: last(who).game.seq, id: 'empujon', n: 3 }, 'wrong_phase');
    srv.hub.rng = () => 0.99;
    const { game } = await act(who, 'bd_roll');
    assert.deepEqual([game.phase, game.now.roll], ['destino', 6], 'aunque solo haya un sitio, se puede usar el Empujón');
    await fails(who, 'bd_item', { seq: game.seq, id: 'empujon', n: 7 }, 'validation');
    await fails(who, 'bd_item', { seq: game.seq, id: 'empujon', n: 4 }, 'wrong_phase');
    const pushed = (await act(who, 'bd_item', { id: 'empujon', n: 5 })).game;
    assert.equal(pushed.players[0].item, null);
    assert.equal(pushed.events[0].item, 'empujon');
    if (pushed.phase === 'destino') { assert.deepEqual([pushed.now.roll, pushed.now.n], [6, 5]); await fails(who, 'bd_item', { seq: pushed.seq, id: 'empujon', n: 5 }, 'wrong_phase'); }
    inspectAll(people);
  });
});

describe('la ballena, la órbita y el tren', () => {
  it('ballena: quien acierta elige una que le falta o se queda; quien falla las dos no se mueve', { timeout: 60_000 }, async (t) => {
    const srv = await setup(t, { timings: FAST }), people = await srv.players(3), stage = await reach(srv, people, 'ballena-pregunta', { right: 0 });
    stage.mute = true;
    const [ana, leo, mia] = people, cells = Object.fromEntries(last(ana).game.players.map((p) => [p.id, p.cell]));
    srv.hub.timings = { ...srv.hub.timings, ...Object.fromEntries(['ballena-eligeMs', 'whaleChooseMs'].map((key) => [key, 60_000])) };
    assert.equal(new Set(people.map((p) => last(p).you.question.q.id)).size, 3, 'a cada uno, una distinta');
    await fails(ana, 'bd_station', { seq: last(ana).game.seq, cell: 4 }, 'wrong_phase');
    await answerAll(people, (p) => p === ana);
    await Promise.all(people.map((p) => until(p, phaseIs('ballena-segunda'))));
    assert.equal(last(ana).you.whale.step, 'elige');
    assert.equal(last(leo).you.whale.step, 'pregunta');
    await fails(ana, 'bd_station', { seq: last(ana).game.seq, cell: 24 }, 'validation');
    await fails(leo, 'bd_station', { seq: last(leo).game.seq, cell: last(ana).you.whale.stops[0] }, 'wrong_phase');
    const goal = last(ana).you.whale.stops.findLast((cell) => cell !== cells[idOf(ana)]);
    await act(ana, 'bd_station', { cell: goal });
    await fails(ana, 'bd_station', { seq: last(ana).game.seq, cell: null }, 'wrong_phase');
    await answerAll([leo, mia], (p) => p === mia);
    await until(mia, (m) => m.you.whale?.step === 'elige');
    await act(mia, 'bd_station', { cell: null });
    const after = await until(ana, (m) => m.game.trip.round === 3), ride = eventsOf(ana).find((e) => e.t === 'ballena');
    assert.deepEqual(ride.moves.filter((m) => m.moved).map((m) => m.player), [after.game.players.findIndex((p) => p.id === idOf(ana))]);
    assert.deepEqual([pawn(after, idOf(ana)).cell, pawn(after, idOf(ana)).brought], [goal, true]);
    for (const who of [leo, mia]) assert.equal(pawn(after, idOf(who)).cell, cells[idOf(who)]);
    inspectAll(people);
  });

  /** Se acaba la ronda y viene la ballena. `change`: cómo está cada ficha cuando llega. */
  async function toWhale(t, change) {
    const srv = await setup(t), people = await srv.players(3), code = await startMatch(people[0], people.slice(1), { mapa: 'estelar' });
    await rig(srv, code, (game) => { game.agenda = 'ballena'; change(game); });
    for (let i = 0; i < 40 && last(people[0]).game.trip.round === 1 && !last(people[0]).game.phase.startsWith('ballena-'); i++) await stepOnce(people);
    return { srv, people, byPawn: (i) => people.find((p) => idOf(p) === last(p).game.players[i].id) };
  }
  it('ballena: quien ya tiene todos los emblemas mira, y quien vuelve de descansar contesta la suya', { timeout: 30_000 }, async (t) => {
    const { srv, people, byPawn } = await toWhale(t, (game) => { game.players[0].emblems = [...game.packs]; game.players[2].away = true; });
    const [full, one, back] = [0, 1, 2].map(byPawn), { game, you } = last(full);
    assert.deepEqual([game.phase, game.whale.can, you.whale, you.question], ['ballena-pregunta', [idOf(one)], { step: 'mira', stops: null, choice: null }, null]);
    await fails(full, 'bd_answer', { seq: game.seq, answer: 0 }, 'wrong_phase');
    await fails(full, 'bd_station', { seq: game.seq, cell: 4 }, 'wrong_phase');
    await ok(back, 'bd_here');
    await until(back, (m) => m.game.whale.can.length === 2 && m.you.whale.step === 'pregunta');
    await reply(back, true);
    assert.deepEqual((await full.ws.waitFor('bd_answered')).answered, [idOf(back)]);
    await reply(one, false);
    await until(full, phaseIs('ballena-segunda'));
    assert.deepEqual([last(full).you.whale.step, last(one).you.whale.step, last(back).you.whale.step], ['mira', 'pregunta', 'elige']);
    await reply(one, false);
    await act(back, 'bd_station', { cell: null });
    await until(full, (m) => m.game.trip.round === 2);
    assert.deepEqual(srv.warnings, []);
    inspectAll(people);
  });
  it('ballena: si no puede viajar nadie, pasa sin preguntar', { timeout: 30_000 }, async (t) => {
    const { srv, people } = await toWhale(t, (game) => { for (const p of game.players) p.emblems = [...game.packs]; });
    const { game } = await until(people[0], (m) => m.game.trip.round === 2);
    assert.deepEqual([game.phase, game.events.filter((e) => ['anuncio', 'ballena', 'ronda'].includes(e.t)).map((e) => e.t)], ['turno', ['anuncio', 'ballena', 'ronda']]);
    assert.ok(!eventsOf(people[0]).find((e) => e.t === 'ballena').moves.some((m) => m.moved));
    assert.deepEqual(srv.warnings, []);
    inspectAll(people);
  });
});

describe('lo que no debe cambiar nada', () => {
  it('lo repetido, a la vez o tarde: se aplica una vez', async (t) => {
    const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]]), who = onTurn(people);
    const { seq } = last(who).game;
    for (const r of ['a', 'b', 'c']) who.ws.send({ t: 'bd_roll', rid: r, seq });
    await until(who, (m) => m.game.seq > seq);
    await sleep(50);
    assert.deepEqual(who.ws.messages.filter((m) => m.t === 'error').map((m) => m.code).filter((c) => !['stale', 'wrong_phase'].includes(c)), []);
    assert.equal(srv.room(code).game.seq, seq + 1, 'un solo movimiento');
    await toQuestion(people);
    const { game, you: { question: { q } } } = last(who);
    who.ws.send({ t: 'bd_answer', rid: 'uno', seq: game.seq, answer: correctAnswerFor(q) });
    await fails(who, 'bd_answer', { seq: game.seq, answer: wrongAnswerFor(q) }, 'stale');
    assert.deepEqual([last(who).game.question.right, srv.room(code).players.get(idOf(who)).stats.answered], [true, 1], 'vale la primera');
    inspectAll(people);
  });

  it('fuera de turno y fuera de fase: ni una sola pasa', async (t) => {
    const srv = await setup(t), people = await srv.players(3), code = await startMatch(people[0], people.slice(1)), who = onTurn(people), other = people.find((p) => p !== who);
    const { seq } = last(who).game, state = () => JSON.stringify(srv.room(code).game), before = state();
    for (const t2 of ['bd_roll', 'bd_retry']) await fails(other, t2, { seq }, 'not_your_turn');
    await fails(other, 'bd_item', { seq, id: 'dados' }, 'not_your_turn');
    for (const [t2, data] of [['bd_number', { n: 2 }], ['bd_go', { to: 3 }], ['bd_lever', { lever: 'derecha' }], ['bd_planet', { packId: 'uno' }], ['bd_answer', { answer: 0 }], ['bd_next', {}], ['bd_station', { cell: 4 }], ['bd_play', { n: 1, play: { good: true } }], ['bd_card', { id: 'dados' }], ['bd_retry', {}]]) await fails(who, t2, { seq, ...data }, 'wrong_phase');
    for (const t2 of ['bd_room_config', 'bd_start', 'bd_vote', 'bd_skip', 'bd_again']) assert.equal((await ask(people[0], t2, { config: {}, mapa: 'solar' })).code, 'wrong_phase', t2);
    await fails(who, 'bd_roll', { seq: seq - 1 }, 'stale');
    await fails(who, 'bd_roll', { seq: seq + 1 }, 'stale');
    assert.equal(state(), before);
    const { game } = await act(who, 'bd_roll');
    if (game.phase === 'destino') {
      const cells = specFor(srv.room(code).game).cells, reachableIds = game.now.options.map((o) => o.id);
      for (const cell of cells.filter((c) => !reachableIds.includes(c.id)).slice(0, 12)) await fails(who, 'bd_go', { seq: game.seq, to: cell.id }, 'wrong_phase');
      await fails(other, 'bd_go', { seq: game.seq, to: reachableIds[0] }, 'not_your_turn');
    }
  });

  it('basura y mala idea: errores claros, la partida igual y el servidor sin un solo fallo', { timeout: 60_000 }, async (t) => {
    const srv = await setup(t), people = await srv.players(2), code = await startMatch(people[0], [people[1]]);
    const junk = [undefined, null, true, -1, 0, 1.5, 1e308, 99_999_999, '', 'x', '1', 'á'.repeat(300), [], [1, 2], [[]], {}, { a: 1 }, { __proto__: null, constructor: 1 }, { toString: 1, valueOf: 1 }];
    const fields = ['seq', 'to', 'n', 'id', 'lever', 'packId', 'answer', 'cell', 'play', 'mapa', 'config', 'difficulty', 'code', 'userId', 'inviteId', 'accept', 'playerId', 'kind', 'i'];
    let n = 0;
    async function storm(who, types) {
      for (const type of types) for (const value of junk) {
        const good = { seq: last(who).game?.seq ?? 0 };
        const reply2 = await ask(who, type, { ...good, ...Object.fromEntries(fields.filter((f) => f !== 'seq').map((f) => [f, value])) });
        if (reply2.t === 'error') assert.notEqual(reply2.code, 'internal', `${type} ${JSON.stringify(value)}`);
        const odd = await ask(who, type, { seq: value, to: 1, n: 1, answer: value });
        if (odd.t === 'error') assert.notEqual(odd.code, 'internal', `${type} seq ${JSON.stringify(value)}`);
        n += 2;
      }
    }
    // Nada de lo que sale, se va o entra en otra parte: el resto de mensajes, todos.
    const types = Object.values(C2S).filter((type) => !['bd_room_leave', 'bd_here', 'bd_next', 'bd_roll', 'bd_retry'].includes(type));
    await storm(onTurn(people), types);
    await toQuestion(people);
    await storm(people.find((p) => p !== onTurn(people)), ['bd_answer', 'bd_play', 'bd_go']);
    await storm(onTurn(people), ['bd_answer']);
    assert.ok(n > 500);
    assert.equal(srv.room(code).phase, 'playing');
    assert.deepEqual(srv.warnings, [], 'ni un fallo en el registro');
    assert.equal(last(people[0]).game.players.length, 2);
    assert.equal({}.a, undefined);
    for (const text of ['no es json', '[]', '{"t":5}', '{"t":"bd_nada"}', '{"t":"__proto__"}']) people[0].ws.send(text);
    await ok(people[0], 'bd_session_get');
    inspectAll(people);
  });

  it('otra persona, con el código y el seq de una partida que no es la suya: no puede hacer nada', async (t) => {
    const srv = await setup(t), people = await srv.players(2), spy = await srv.player(), code = await startMatch(people[0], [people[1]]), { seq } = last(people[0]).game;
    for (const type of ['bd_roll', 'bd_answer', 'bd_here', 'bd_vote', 'bd_emote', 'bd_room_config', 'bd_kick', 'bd_start']) await fails(spy, type, { seq, code, mapa: 'solar', playerId: 'p1', config: {} }, 'not_in_room');
    await fails(spy, 'bd_room_join', { code }, 'game_in_progress');
    assert.ok(!spy.ws.messages.some((m) => m.t === 'bd_room'));
    assert.ok(PACKS.length >= 6);
  });

  it('muchos mensajes seguidos: freno, y la partida sigue', async (t) => {
    const srv = await setup(t, { timings: SLOW, rateLimits: true }), people = await srv.players(2);
    await startMatch(people[0], [people[1]]);
    const codes = new Set();
    for (let i = 0; i < 40; i++) codes.add((await ask(people[0], 'bd_here')).code);
    assert.ok(codes.has('rate_limited'), [...codes].join());
    for (let i = 0; i < 8; i++) codes.add((await ask(people[1], 'bd_emote', { kind: 'emote', i: 0 })).code);
    assert.equal(last(people[1]).room.phase, 'playing');
  });
});
