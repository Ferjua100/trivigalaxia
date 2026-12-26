// Qué emote se puede mandar en cada momento (docs/EMOTES.md §8), en salas de verdad: la pregunta abierta, la calma de las mesas de Clásicos, el final según
// se gane o no, las clases con invitados y los duelos del torneo. Lo que es igual en todas está en emotes-salas.test.js.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { C2S, hurtSeat } from '../../shared/clasicos/online.js';
import { emoteMoment as crosswordMoment } from '../../server/realtime/crosswords-lib/views.js';
import { emoteMoment as triviaMoment } from '../../server/realtime/lib/views.js';
import { viewOf } from '../../server/realtime/tournament-lib/duel-view.js';
import { openRoom as crosswordRoom, solve, startGame, waitPhase as crosswordPhase } from '../cruci-kit.js';
import { give } from '../emotes-kit.js';
import { familiesOf, heard, say, you } from '../emotes-salas-kit.js';
import { SLOW, nextMove, ok, startTableServer, until } from '../mesas-kit.js';
import { answer, playMatch, privateRoom, readyAndStart, waitPhase, waitRoom } from '../rt-kit.js';
import { reach } from '../tablero-kit.js';
import { fakeTournament, startTournamentServer, waitDuel } from '../torneo-kit.js';

const { trivial, crucigramas, viaje, mesas } = await familiesOf();
/** can(quien, …): salen · cannot(quien, …): ahora no tocan. */
const judge = (family) => ({
  async can(who, ...list) { for (const em of list) { const reply = await say(family, who, typeof em === 'string' ? { em } : em); assert.notEqual(reply.t, 'error', `${JSON.stringify(em)}: ${JSON.stringify(reply)}`); } },
  async cannot(who, ...list) { for (const em of list) { const reply = await say(family, who, typeof em === 'string' ? { em } : em); assert.deepEqual([reply.t, reply.code], ['error', 'emote_wait'], `${JSON.stringify(em)}: ${JSON.stringify(reply)}`); } },
});
const MINE = ['risa', 'llanto', 'mascuatro'], ALL = [...MINE, 'fiesta', 'sueno', 'despegue'];

describe('Trivial', () => {
  const { can, cannot } = judge(trivial);
  let srv;
  before(async () => { srv = await trivial.start(); });
  after(() => srv?.close());

  it('con una pregunta abierta, los que hablan de uno mismo no; al corregir, sí. Al final, quien gana no presume y cada cual manda una fiesta', async () => {
    const people = await trivial.people(srv, 2), [ana, leo] = people;
    for (const who of people) give(srv, who, ...ALL);
    await privateRoom(ana, [leo], { questionCount: 5 });
    await can(ana, ...MINE, 'sueno', 'fiesta', 'fiesta');                                    // en la espera
    for (const round of [1, 2]) {                                                            // la segunda, que la fiesta de la primera no cuente
      await readyAndStart(ana, [leo]);
      const open = await Promise.all(people.map((who) => waitPhase(who.ws, 'question', 0)));
      await cannot(ana, ...MINE, 'uf', 'sueno');
      await can(ana, 'despegue', 'hola', 'animo', 'fiesta', 'fiesta', trivial.old('emote', 1), trivial.old('phrase', 0));
      srv.online.setTimings({ revealMs: 1500 });                                             // con calma para mirar esta
      answer(ana.ws, open[0], true); answer(leo.ws, open[1], false);
      await Promise.all(people.map((who) => waitPhase(who.ws, 'reveal', 0)));
      await can(leo, 'llanto', 'uf');
      await cannot(leo, 'sueno');
      srv.online.setTimings({ revealMs: 60 });
      const [mine, his] = await playMatch(people, (index, i) => i === 0, 1);
      assert.deepEqual([mine.room.phase, mine.room.results.podium], ['finished', ['p1', 'p2']]);
      await cannot(ana, ...MINE, 'uf');
      await can(ana, 'animo', 'hola', 'despegue', 'sueno', 'fiesta');
      await cannot(ana, 'fiesta');
      await can(leo, ...MINE, 'uf', 'sueno', 'fiesta');
      await cannot(leo, 'fiesta');
      assert.equal(his.you.id, 'p2');
      if (round === 1) { for (const who of people) who.ws.drain(); ana.ws.send({ t: 'room_again' }); await Promise.all(people.map((who) => waitRoom(who.ws, (room) => room.phase === 'lobby'))); }
    }
  });
  it('quién ha ganado: por equipos, todo el equipo; solo, o si gana todo el mundo, nadie se calla; en un duelo, lo que diga el torneo', () => {
    const players = (list) => new Map(Object.entries(list).map(([id, more]) => [id, { id, ...more }])), wins = (room) => [...room.players.keys()].filter((id) => triviaMoment(room, { id }).gana);
    const teams = players({ p1: { team: 1 }, p2: { team: 2 }, p3: { team: 1, left: true } }), duo = players({ p1: {}, p2: {} });
    assert.deepEqual(wins({ phase: 'finished', players: teams, results: { podium: ['p1', 'p2'], winnerTeam: 1 } }), ['p1', 'p3']);
    assert.deepEqual(wins({ phase: 'finished', players: duo, results: { podium: ['p2', 'p1'], winnerTeam: null } }), ['p2']);
    assert.deepEqual(wins({ phase: 'finished', players: players({ p1: {} }), results: { podium: ['p1'], winnerTeam: null } }), []);
    assert.deepEqual([['p1'], ['p1', 'p2'], [], null].map((won) => wins({ phase: 'finished', players: duo, duel: { view: { won } } })), [['p1'], [], [], []]);
    assert.deepEqual(['lobby', 'countdown', 'question', 'reveal', 'scoreboard', 'finished'].map((phase) => { const { fase, pregunta } = triviaMoment({ phase, players: duo }, { id: 'p1' }); return `${fase}${pregunta ? '?' : ''}`; }),
      ['espera', 'partida', 'partida?', 'partida', 'partida', 'final']);
  });

  it('en clase: apagados de fábrica; encendidos, los invitados mandan los de entrada y pueden no ver los de alguien, aunque se les corte la conexión', async () => {
    const profe = await srv.player({ teacher: true }), nora = await srv.player();
    give(srv, nora, 'risa');
    profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5 } });
    const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby');
    const guest = async (name) => { const who = await srv.guest(); who.ws.send({ t: 'room_join', code, name }); await waitRoom(who.ws, (room) => room.code === code); return who; };
    const vega = await guest('Vega'), marcos = await guest('Marcos');
    nora.ws.send({ t: 'room_join', code });
    await waitRoom(nora.ws, (room) => room.players.length === 3);
    for (const msg of [{ em: 'hola' }, trivial.old('phrase', 0)]) assert.deepEqual((({ code: error, message }) => [error, message])(await say(trivial, vega, msg)), ['emotes_off', 'En esta sala no se pueden enviar emotes.']);
    profe.ws.send({ t: 'room_config', config: { emotes: true } });
    await waitRoom(vega.ws, (room) => room.config.emotes);

    await can(vega, 'hola', 'choca', 'calma', 'encanta');
    for (const em of ['risa', 'sueno', 'globo']) assert.equal((await say(trivial, vega, { em })).code, 'emote_locked');
    await can(nora, 'risa', { em: 'choca', to: 'p1' });
    profe.ws.send({ t: 'emote', em: 'hola' });
    assert.equal((await profe.ws.waitFor('error')).code, 'not_player');

    assert.deepEqual((await say(trivial, vega, trivial.mute('p2', true))).you.muted, ['p2']);
    assert.deepEqual((await say(trivial, vega, trivial.mute('p3', true))).you.muted, ['p2', 'p3']);
    await say(trivial, vega, trivial.mute('p3', false));
    // A los dos se les corta y vuelven: su asiento sigue siendo el suyo.
    for (const who of [vega, marcos]) { const { token } = who, gone = who.ws.closed; who.ws.ws.terminate(); await gone; Object.assign(who, await srv.guest(token)); await waitRoom(who.ws, (room, me) => room.code === code && me.role === 'player'); }
    assert.deepEqual([you(trivial, vega).muted, you(trivial, marcos).muted], [['p2'], undefined]);
    for (const who of [vega, nora]) await heard(trivial, who);
    await can(marcos, 'hola', trivial.old('phrase', 1)); await can(nora, 'hola');
    assert.deepEqual([(await heard(trivial, vega)).map((m) => m.playerId), (await heard(trivial, nora)).map((m) => m.playerId)], [['p3'], ['p2', 'p2', 'p3']]);
    profe.ws.send({ t: 'room_leave' });
  });
});

describe('un duelo del torneo', () => {
  it('con amigos se mandan, y también se puede no ver los de alguien', async (t) => {
    const srv = await startTournamentServer(), { can, cannot } = judge(trivial);
    t.after(() => srv.close());
    const view = { rule: 'league', special: null, passes: 1, questions: 3, seats: { p1: 1, p2: 2 }, n: 0, ready: { index: -1, who: [] }, idle: [], tie: null, owners: null, bridge: null, finals: null, crowd: null, won: null, faces: {}, pictures: [] };
    const tour = fakeTournament(srv, { view: viewOf }), ana = await srv.person(), leo = await srv.person(), people = [ana, leo];
    const room = tour.open(people, { seconds: 2000, view, config: { emotes: true } });
    await Promise.all(people.map((who) => waitDuel(who, 'question', 0)));
    await can(leo, 'hola', 'choca');
    await cannot(leo, 'uf');
    const reply = await say(trivial, ana, trivial.mute('p2', true));
    assert.deepEqual([reply.room.mode, reply.you.muted], ['duel', ['p2']]);
    await heard(trivial, ana);
    await can(leo, 'animo'); await can(ana, 'animo');
    assert.deepEqual([(await heard(trivial, ana)).map((m) => m.playerId), you(trivial, leo).muted], [['p1'], undefined]);
    room.config.emotes = false;                                                              // en un torneo de clase
    assert.equal((await say(trivial, leo, { em: 'hola' })).code, 'emotes_off');
  });
});

describe('Crucigramas', () => {
  const { can, cannot } = judge(crucigramas);
  let srv;
  before(async () => { srv = await crucigramas.start(); });
  after(() => srv?.close());

  it('en la carrera se puede hablar de uno mismo; al final, quien gana no', async () => {
    const [ana, leo] = await crucigramas.people(srv, 2);
    for (const who of [ana, leo]) give(srv, who, ...ALL);
    const code = await crosswordRoom(ana, [leo]);
    await can(ana, 'sueno');
    await startGame(ana, [leo]);
    await can(ana, ...MINE, 'fiesta', 'fiesta');
    await cannot(ana, 'sueno');
    const solution = srv.solution(code);
    await solve(leo, solution, [0]);
    await solve(ana, solution);
    await solve(leo, solution, solution.rows.map((_, i) => i).slice(1));
    const { room } = await crosswordPhase(ana.ws, 'finished');
    assert.deepEqual(room.result.ranking.map(({ playerId, won }) => [playerId, won]), [['p1', true], ['p2', false]]);
    await cannot(ana, ...MINE);
    await can(ana, 'fiesta', 'sueno', 'hola');
    await cannot(ana, 'fiesta');
    await can(leo, ...MINE, 'fiesta');
  });
  it('a dúo no se pierde contra nadie: los dos pueden, haya puesto quien haya puesto las palabras', async () => {
    const people = await crucigramas.people(srv, 2), [ana, leo] = people, code = await crosswordRoom(ana, [leo], { mode: 'duo' });
    for (const who of people) give(srv, who, ...ALL);
    await startGame(ana, [leo]);
    await solve(ana, srv.solution(code));
    assert.deepEqual((await crosswordPhase(leo.ws, 'finished')).room.result.ranking.map(({ won }) => won), [true, false]);
    for (const who of people) await can(who, ...MINE, 'fiesta');
  });
  it('sin partida, o antes de acabarla, no ha ganado nadie', () => {
    const lines = [{ playerId: 'p1', won: true }, { playerId: 'p2', won: false }], moment = (phase, match) => { const { fase, gana, pregunta } = crosswordMoment({ phase, match }, { id: 'p1' }); return [fase, gana, pregunta]; };
    assert.deepEqual([moment('lobby', null), moment('playing', { result: null }), moment('paused', { result: null }), moment('finished', { result: { ranking: lines } }), moment('lobby', { result: { ranking: lines } })],
      [['espera', false, false], ['partida', false, false], ['partida', false, false], ['final', true, false], ['espera', false, false]]);
  });
});

describe('El Gran Viaje', () => {
  const { can, cannot } = judge(viaje);
  let srv;
  before(async () => { srv = await viaje.start(); });
  after(() => srv?.close());

  it('en el turno de cada cual se puede; con una pregunta abierta, no hasta que se corrige', async () => {
    const people = await viaje.people(srv, 2), [ana, leo] = people;
    for (const who of people) give(srv, who, ...ALL);
    await viaje.play(srv, people);
    await can(ana, ...MINE);
    await cannot(leo, 'sueno');
    for (const who of people) await say(viaje, who, { t: viaje.leave });
    const stage = await reach(srv, people, 'pregunta');
    await cannot(ana, ...MINE);
    await can(leo, 'hola', 'animo', 'fiesta', viaje.old('emote', 3));
    stage.mute = true;
  });
  it('cada fase: preguntas, ballena y minijuego en marcha; al final, quien gana', () => {
    const moment = (id, phase, game) => { const { fase, pregunta, gana } = srv.hub.views.emoteMoment({ phase, game }, { id }); return `${fase}${pregunta ? '?' : ''}${gana ? '!' : ''}`; }, at = (phase) => ({ phase, final: null, players: [{ id: 'p1' }, { id: 'p2' }] });
    assert.deepEqual(['turno', 'destino', 'pregunta', 'solucion', 'ballena-pregunta', 'ballena-segunda', 'ballena-elige', 'mini-explica', 'mini-juega', 'mini-solucion'].filter((phase) => moment('p1', 'playing', at(phase)) === 'partida?'),
      ['pregunta', 'ballena-pregunta', 'ballena-segunda', 'mini-juega']);
    assert.deepEqual([moment('p1', 'lobby', null), moment('p1', 'map', at('turno')), moment('p1', 'paused', at('pregunta'))], ['espera', 'partida', 'partida']);
    const end = (winners) => ['p1', 'p2'].map((id) => moment(id, 'finished', { ...at('fin'), final: { winners } }));
    assert.deepEqual([end(['p2']), end(['p1', 'p2']), end([])], [['final', 'final!'], ['final', 'final'], ['final', 'final']]);
  });
});

describe('Clásicos: la calma', () => {
  const { can, cannot } = judge(mesas);
  let srv;
  before(async () => { srv = await startTableServer({ timings: SLOW }); });
  after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
  /** Mesa de tres, empezada por Ana, sin nada pendiente. set(asiento, cartas): le toca, con esas cartas y un 7 rojo en la mesa. */
  async function table(config = { calc: false }) {
    const people = await srv.players(3), code = await srv.play(people[0], people.slice(1), { game: 'cards', config, starter: 0 }), room = srv.room(code);
    for (const who of people) give(srv, who, ...ALL);
    const set = (seat, hand) => {
      const { r } = room.engine.t.state;
      Object.assign(r, { hands: r.hands.with(seat, hand), pile: ['r7.1'], color: 'red', turn: seat, phase: 'play', dir: 1, late: [], drawn: null, debt: null });
      Object.assign(room.engine.t.clock, { seat, kind: 'play' });
      room.hurt = {};
    };
    const move = async (seat, what) => { const reply = await ok(people[seat], C2S.act, { turnSeq: room.turnSeq, move: what }); for (const who of people) await until(who, (m) => m.seq === room.seq); return reply; };
    return { people, room, set, move };
  }
  const BANNED = ['hola', 'choca', 'aplauso', ...MINE, 'fiesta', 'sueno', mesas.old('emote', 1), mesas.old('phrase', 0)], CALM = ['animo', 'encanta', 'calma', mesas.old('emote', 0), mesas.old('emote', 6), mesas.old('emote', 7)];

  it('le cae un +4: los demás, 4 segundos de solo ánimos; quien lo sufre sí puede mandar «¡Me cayó el +4!»', async () => {
    const { people: [ana, leo, eva], set, move } = await table();
    set(0, ['w+4.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    await can(ana, 'risa');                                                                  // Leo aún está decidiendo si se lo cree: no le ha pasado nada
    await move(1, { type: 'accept' });
    for (const who of [ana, eva]) { await cannot(who, ...BANNED); await can(who, ...CALM); }
    await can(leo, 'mascuatro', 'choca', 'fiesta', mesas.old('phrase', 0));
    await cannot(ana, { em: 'choca', to: 'p2' });                                            // la mano levantada de Leo también espera, y luego sigue ahí
    await cannot(leo, 'sueno');
    try {
      srv.advanceTime(4000);
      await can(ana, { em: 'choca', to: 'p2' }, 'risa');
      await can(eva, 'hola', mesas.old('phrase', 0));
    } finally { srv.resetClock(); }
  });
  it('un +2, un «salta», quien se olvida de avisar y un +4 que no cuela: en cada uno, menos quien lo sufre', async () => {
    const { people, set, move, room } = await table(), hurt = async (seat) => { for (const [i, who] of people.entries()) await (i === seat ? can(who, 'llanto') : cannot(who, 'llanto', 'hola')); };
    set(0, ['r+2.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'r+2.1' });
    await hurt(1);
    set(0, ['rskip.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'rskip.1' });
    await hurt(1);
    set(1, ['r1.1', 'y5.1']);                                                                // se queda con una y no avisa
    await move(1, { type: 'play', card: 'r1.1' });
    const [{ key }] = (await until(people[2], (m) => m.windows.length > 0)).windows;
    srv.advanceTime(1300);                                                                   // lo primero es solo para quien se ha olvidado
    assert.equal((await ok(people[2], C2S.act, { move: { type: 'catch', window: key } })).ok, true);
    await hurt(1);
    srv.resetClock();
    set(0, ['w+4.1', 'r5.1', 'g6.1']);                                                       // un farol: tenía una roja
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    await move(1, { type: 'doubt' });
    assert.deepEqual(Object.keys(room.hurt), ['0']);
    await hurt(0);
  });
  it('robar en su turno, echar una carta cualquiera o cambiar el sentido no dan calma', async () => {
    const { people: [ana, leo, eva], set, move } = await table();
    set(0, ['g5.1', 'g6.1', 'g8.1']);
    await move(0, { type: 'draw' });
    await can(eva, 'risa', 'hola');
    set(0, ['r5.1', 'g6.1', 'g8.1']);
    await move(0, { type: 'play', card: 'r5.1' });
    set(1, ['rturn.1', 'g1.1', 'g2.1']);
    await move(1, { type: 'play', card: 'rturn.1' });
    await can(ana, 'risa'); await can(leo, 'risa', 'hola');
  });
  it('con cálculo: mientras alguien calcula, nadie, tampoco quien calcula; si falla, todos menos quien ha fallado; si acierta, ya no hay', async () => {
    const { people, room, move } = await table({ calc: true });
    /** Juegan hasta que a alguien le toca una operación, y la contesta. */
    async function operation(right) {
      for (let i = 0; i < 120 && room.engine.t.clock.kind !== 'solve'; i += 1) { const { seat } = room.engine.t.clock; await move(seat, nextMove(room.engine.t.state, seat, Math.random, { right: 1 })); }
      const { r: { solving }, ops, askN } = room.engine.t.state;
      room.hurt = {};
      for (const who of people) { await cannot(who, 'hola', 'uf', mesas.old('phrase', 0)); await can(who, 'animo', 'calma', mesas.old('emote', 6)); }
      await move(solving.seat, { type: 'answer', n: askN, value: right ? ops[solving.card].result : 99_999 });
      return { solver: people[solving.seat], others: people.filter((_, i) => i !== solving.seat) };
    }
    const { solver, others } = await operation(false);
    await can(solver, 'uf', 'hola');
    for (const who of others) { await cannot(who, 'uf', 'aplauso'); await can(who, 'animo'); }
    await operation(true);
    for (const who of people) await can(who, 'uf', 'aplauso');
  });
  it('al acabar: quien gana no presume, los demás sí; una fiesta cada cual, y en la revancha otra', async () => {
    const { people: [ana, leo, eva], set, move, room } = await table();
    const finish = async () => { set(0, ['r2.1']); await move(0, { type: 'play', card: 'r2.1' }); assert.deepEqual([room.phase, room.engine.over().winners], ['finished', [0]]); };
    await finish();
    await cannot(ana, ...MINE);
    await can(ana, 'hola', 'animo', 'sueno', 'fiesta');
    await cannot(ana, 'fiesta');
    for (const who of [leo, eva]) await can(who, ...MINE, 'fiesta', 'sueno');
    const { gameId } = room;
    srv.hub.startWith(room, [...room.members.values()], 0);
    assert.notEqual(room.gameId, gameId);
    await finish();
    await can(ana, 'fiesta');
    await cannot(ana, 'fiesta');
  });
  it('en el ajedrez no hay calma, y quien mira no manda', async () => {
    const [ana, leo, eva] = await srv.players(3), code = await srv.play(ana, [leo], { game: 'chess', starter: 0 });
    give(srv, leo, ...ALL);
    await ok(eva, C2S.watch, { code });
    await can(leo, ...MINE, 'hola', 'fiesta');
    assert.equal((await say(mesas, eva, { em: 'hola' })).code, 'not_now');
    assert.equal((await heard(mesas, eva)).length, 5, 'pero los ve');
  });
  it('hurtSeat: a quién acaba de pasarle algo que da rabia', () => {
    const seats = [{ t: 'solved', ok: false }, { t: 'solved', ok: true }, { t: 'skipped', why: 'skip' }, { t: 'caught', by: 1 }, { t: 'play' }, { t: 'turn' }, { t: 'end' }, ...['turn', '+2', '+4', 'late', 'wrong', 'bluff', 'doubt'].map((why) => ({ t: 'draw', why }))].map((event) => hurtSeat({ ...event, seat: 2 }));
    assert.deepEqual(seats, [2, null, 2, null, null, null, null, null, 2, 2, 2, 2, 2, 2]);
  });
});
