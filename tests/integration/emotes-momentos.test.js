// Qué emote se puede mandar en cada momento (docs/EMOTES.md §8), en salas de verdad: los que pican no los manda otra persona cuando a alguien le acaba de ir mal, ni quien va por
// delante al acabar; los demás, siempre. Aquí, Trivial (con las clases y los duelos del torneo), crucigramas y El Gran Viaje; las mesas de Clásicos, en emotes-mesas.test.js.
// Lo que es igual en todas está en emotes-salas.test.js.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { EMOTE_TIMES } from '../../shared/emotes.js';
import { emoteMoment as triviaMoment } from '../../server/realtime/lib/views.js';
import { viewOf } from '../../server/realtime/tournament-lib/duel-view.js';
import { ask as cruciAsk, openRoom as crosswordRoom, solve, startGame, waitPhase as crosswordPhase } from '../cruci-kit.js';
import { give } from '../emotes-kit.js';
import { EXTRA, familiesOf, heard, judge, say, you } from '../emotes-salas-kit.js';
import { wrongAnswerFor } from '../helpers.js';
import { answer, playMatch, privateRoom, readyAndStart, waitPhase, waitRoom } from '../rt-kit.js';
import { FAST, ask, fakeMinis, last, ok, phaseIs, reach, rig, robot, startBoardServer, startMatch, until } from '../tablero-kit.js';
import { fakeTournament, play, startTournamentServer, waitDuel } from '../torneo-kit.js';

const { trivial, crucigramas, viaje } = await familiesOf(), CALM = Object.freeze({ calma: true }), AHEAD = Object.freeze({ delante: true });

describe('Trivial', () => {
  const { can, free, calm, ahead, moment } = judge(trivial);
  let srv;
  before(async () => { srv = await trivial.start(); });
  after(() => srv?.close());

  it('con la pregunta abierta, todo; mientras se ve la solución, si alguien falla, nadie se ríe de él; y en la última, quien va por delante, tampoco', async () => {
    // Una clase con «Siguiente» a mano: cada fase dura lo que haga falta para mirarla.
    const profe = await srv.player({ teacher: true }), people = await trivial.people(srv, 3), [ana, leo, eva] = people;
    for (const who of people) give(srv, who, ...EXTRA);
    profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, pace: 'manual', emotes: true } });
    const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby');
    for (const who of people) { who.ws.send({ t: 'room_join', code }); await waitRoom(who.ws, (room) => room.code === code); }
    assert.deepEqual(moment(ana), {});
    await free(ana);
    const at = (phase, index = null) => Promise.all(people.map((who) => waitPhase(who.ws, phase, index))), next = () => profe.ws.send({ t: 'host_next' }), moments = (list) => list.map((snapshot) => snapshot.you.moment);
    /** Contestan los tres, y ya se ve la solución. @returns el momento de cada cual */
    const solution = async (index, ...right) => { const open = await at('question', index); people.forEach((who, i) => answer(who.ws, open[i], right[i])); return moments(await at('reveal', index)); };

    profe.ws.send({ t: 'room_start' });
    assert.deepEqual(moments(await at('question', 0)), [{}, {}, {}]);
    await free(ana);
    for (const who of people) who.ws.drain();
    profe.ws.send({ t: 'host_skip' });                                                       // sin contestar nadie: se quita, y no ha fallado nadie
    assert.deepEqual(await solution(1, true, false, true), [CALM, {}, CALM]);
    await calm(ana, eva); await free(leo);
    next(); await at('scoreboard', 1);
    await calm(ana); await free(leo);
    next();
    assert.deepEqual(await solution(2, true, true, true), [{}, {}, {}]);
    await free(ana);
    next(); await at('scoreboard', 2); next();
    assert.deepEqual(await solution(3, false, false, false), [{}, {}, {}]);
    await can(ana, 'risa');
    next(); await at('scoreboard', 3); next();
    assert.deepEqual(await solution(4, true, true, true), [AHEAD, {}, AHEAD]);               // Ana y Eva llevan una más que Leo, y ya no cambia
    await ahead(ana, eva); await free(leo);
    next();
    assert.deepEqual(moments(await at('finished')), [AHEAD, {}, AHEAD]);
    profe.ws.send({ t: 'room_leave' });
  });

  it('al terminar, quien tiene a alguien por debajo no se ríe, pero lo celebra lo que quiera; en la espera de «Otra partida», igual; la siguiente empieza de cero', async () => {
    const people = await trivial.people(srv, 2), [ana, leo] = people, all = (check) => Promise.all(people.map((who) => check(who.ws)));
    for (const who of people) give(srv, who, ...EXTRA);
    await privateRoom(ana, [leo], { questionCount: 5 });
    await readyAndStart(ana, [leo]);
    const [mine, his] = await playMatch(people, (index, i) => i === 0);
    assert.deepEqual([mine.room.results.podium, mine.you.moment, his.you.moment], [['p1', 'p2'], AHEAD, {}]);
    await ahead(ana); await free(leo);
    for (const who of people) who.ws.drain();
    ana.ws.send({ t: 'room_again' });
    assert.deepEqual((await all((ws) => waitRoom(ws, (room) => room.phase === 'lobby'))).map((snapshot) => snapshot.you.moment), [AHEAD, {}]);
    await ahead(ana); await free(leo);
    for (const who of people) who.ws.drain();
    await readyAndStart(ana, [leo]);
    assert.deepEqual((await all((ws) => waitPhase(ws, 'question'))).map((snapshot) => snapshot.you.moment), [{}, {}]);
    await free(ana);
  });

  it('quién va por delante: por equipos, el equipo entero; de quien ya no está no se presume, y de quien no ha contestado por estar sin conexión no se espera nada', () => {
    const { results } = srv.online, player = (number, score, more = {}) => ({ id: `p${number}`, key: `u${number}`, number, score, correctCount: score, totalMs: 0, joinedAt: 0, connected: true, ...more });
    const first = (list, config = {}) => { const room = { phase: 'finished', config, teamCount: 2, players: new Map(list.map((one) => [one.id, one])) }; results.placeAll(room); return list.filter((one) => triviaMoment(room, one).delante).map(({ id }) => id); };
    assert.deepEqual(first([player(1, 5), player(2, 9), player(3, 1)]), ['p1', 'p2']);
    assert.deepEqual(first([player(1, 5), player(2, 9), player(3, 1, { left: true, leftOrder: 1 })]), ['p2']);
    assert.deepEqual(first([player(1, 1, { team: 1 }), player(2, 5, { team: 2 }), player(3, 9, { team: 1 }), player(4, 4, { team: 2 })], { teams: true }), ['p1', 'p3']);
    assert.deepEqual(first([player(1, 5)]), []);
    const seen = (connected) => { const room = { phase: 'reveal', players: new Map(['p1', 'p2'].map((id) => [id, { id, key: id, connected: id === 'p1' || connected }])), match: { round: { reveal: { results: [{ playerId: 'p1', correct: true }, { playerId: 'p2', correct: false }] } } } }; return triviaMoment(room, room.players.get('p1')); };
    assert.deepEqual([seen(true), seen(false)], [CALM, {}]);
  });

  it('en clase: apagados de fábrica; encendidos, los invitados mandan los de entrada y pueden no ver los de alguien, aunque se les corte la conexión o esa persona salga y vuelva', async () => {
    const profe = await srv.player({ teacher: true }), nora = await srv.player();
    give(srv, nora, 'risa');
    profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5 } });
    const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby');
    const enter = async (who, name) => { who.ws.send({ t: 'room_join', code, name }); await waitRoom(who.ws, (room, me) => room.code === code && me.role === 'player'); return who; };
    const vega = await enter(await srv.guest(), 'Vega'), marcos = await enter(await srv.guest(), 'Marcos');
    nora.ws.send({ t: 'room_join', code });
    await waitRoom(nora.ws, (room) => room.players.length === 3);
    for (const msg of [{ em: 'hola' }, trivial.old('phrase', 0)]) assert.deepEqual((({ code: error, message }) => [error, message])(await say(trivial, vega, msg)), ['emotes_off', 'En esta sala no se pueden enviar emotes.']);
    profe.ws.send({ t: 'room_config', config: { emotes: true } });
    assert.equal((await waitRoom(profe.ws, (room) => room.config.emotes)).you.moment, undefined, 'el profe no manda: no tiene momento');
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
    // Marcos sale y vuelve a entrar con el mismo navegador: estrena sitio, y a Vega siguen sin llegarle.
    await say(trivial, marcos, { t: 'room_leave' });
    marcos.ws.drain();
    await enter(marcos, 'Marcos');
    assert.equal(you(trivial, marcos).id, 'p4');
    await can(marcos, 'hola'); await can(nora, 'hola');
    assert.deepEqual([(await heard(trivial, vega)).map((m) => m.playerId), you(trivial, vega).muted], [['p3'], ['p4']]);
    profe.ws.send({ t: 'room_leave' });
  });
});

describe('un duelo del torneo', () => {
  let srv;
  before(async () => { srv = await startTournamentServer(); });
  after(() => srv?.close());
  const VIEW = { rule: 'league', special: null, passes: 1, questions: 3, seats: { p1: 1, p2: 2 }, n: 0, ready: { index: -1, who: [] }, idle: [], tie: null, owners: null, bridge: null, finals: null, crowd: null, won: null, faces: {}, pictures: [] };

  it('con amigos se mandan, y también se puede no ver los de alguien', async () => {
    const { can } = judge(trivial), tour = fakeTournament(srv, { view: viewOf }), ana = await srv.person(), leo = await srv.person(), people = [ana, leo];
    const room = tour.open(people, { seconds: 2000, view: VIEW, config: { emotes: true } });
    await Promise.all(people.map((who) => waitDuel(who, 'question', 0)));
    await can(leo, 'hola', 'choca');
    const reply = await say(trivial, ana, trivial.mute('p2', true));
    assert.deepEqual([reply.room.mode, reply.you.muted], ['duel', ['p2']]);
    await heard(trivial, ana);
    await can(leo, 'animo'); await can(ana, 'animo');
    assert.deepEqual([(await heard(trivial, ana)).map((m) => m.playerId), you(trivial, leo).muted], [['p1'], undefined]);
    room.config.emotes = false;                                                              // en un torneo de clase
    assert.equal((await say(trivial, leo, { em: 'hola' })).code, 'emotes_off');
    srv.online.closeRoom(room, 'duel_over');
  });
  it('con la solución a la vista, hay calma para quien no ha fallado si la otra persona falla; a oscuras, en la Gran Final, en la Copa Galaxia y en la última, siempre: no chiva quién falla', async () => {
    const tour = fakeTournament(srv, { view: viewOf, scored: (room, round) => { room.duel.view.n = round.index + 1; } }), people = [await srv.person(), await srv.person()];
    const moments = async (more, plan) => {
      const room = tour.open(people, { seconds: 100, view: { ...VIEW, ...more }, config: { emotes: true } }), seen = [];
      for (const [index, right] of plan.entries()) { await play(people, index, (i) => right[i]); seen.push((await Promise.all(people.map((who) => waitDuel(who, 'reveal', index)))).map((snapshot) => snapshot.you.moment)); }
      srv.online.closeRoom(room, 'duel_over');
      for (const who of people) { await who.ws.waitFor('room_closed'); who.ws.drain(); }
      return seen;
    };
    assert.deepEqual(await moments({}, [[true, true], [true, false], [true, true]]), [[{}, {}], [CALM, {}], [CALM, CALM]]);
    assert.deepEqual(await moments({ special: 'eclipse' }, [[true, true], [true, false]]), [[CALM, CALM], [CALM, {}]]);
    assert.deepEqual(await moments({ finals: [{ cup: 'oro', who: ['p1', 'p2'], passes: 1 }] }, [[true, true]]), [[CALM, CALM]]);
    const teams = [{ cup: 'luna', lead: 'p1', crew: [], marks: { lead: [], crew: [] } }, { cup: 'sol', lead: 'p2', crew: [], marks: { lead: [], crew: [] } }];
    assert.deepEqual(await moments({ rule: 'galaxy', teams, absent: [] }, [[true, true], [false, true]]), [[CALM, CALM], [{}, CALM]]);
  });
});

describe('Crucigramas', () => {
  const { can, cannot, free, calm, ahead, moment } = judge(crucigramas);
  let srv;
  before(async () => { srv = await crucigramas.start({ timings: { lastCallMs: 3000 } }); });
  after(() => srv?.close());

  it('en la carrera, quien ya ha acabado va por delante de quien sigue; al final y en la espera de después, quien queda primero, aunque la otra persona no haya hecho nada', async () => {
    const [ana, leo] = await crucigramas.people(srv, 2);
    for (const who of [ana, leo]) give(srv, who, ...EXTRA);
    const code = await crosswordRoom(ana, [leo]);
    await startGame(ana, [leo]);
    await free(ana);
    assert.deepEqual((await solve(ana, srv.solution(code))).moment, AHEAD);
    await ahead(ana); await free(leo);
    const { room } = await crosswordPhase(ana.ws, 'finished');
    assert.deepEqual(room.result.ranking.map(({ playerId, place, rows, won }) => [playerId, place, rows > 0, won]), [['p1', 1, true, false], ['p2', 2, false, false]]);      // gana, pero sin rival: no se paga
    await ahead(ana); await free(leo);
    leo.ws.drain();
    await cruciAsk(ana.ws, 'cw_again');
    assert.deepEqual([moment(ana), (await crosswordPhase(leo.ws, 'lobby')).you.moment], [AHEAD, {}]);
    await cannot(ana, 'risa'); await can(leo, 'risa');
    for (const who of [ana, leo]) who.ws.drain();
    assert.deepEqual((await startGame(ana, [leo])).map((snapshot) => snapshot.you.moment), [{}, {}]);
    await can(ana, 'risa');
  });
  it('a dúo, cuando alguien falla una palabra, 4 segundos de calma para la otra persona, aunque ella acabe de fallar; y no se pierde contra nadie', async () => {
    const people = await crucigramas.people(srv, 2), [ana, leo] = people, code = await crosswordRoom(ana, [leo], { mode: 'duo' });
    for (const who of people) give(srv, who, ...EXTRA);
    await startGame(ana, [leo]);
    const solution = srv.solution(code), wrong = async (who) => assert.equal((await cruciAsk(who.ws, 'cw_word', { row: 0, word: 'z'.repeat(solution.rows[0].length) })).outcome.status, 'wrong');
    await wrong(ana);
    const { moment: his } = await leo.ws.waitFor('cw_board');
    assert.deepEqual([his.calma, his.hasta > srv.ctx.now(), his.hasta <= srv.ctx.now() + EMOTE_TIMES.calmMs, moment(ana)], [true, true, true, {}]);
    await calm(leo); await free(ana);
    try {
      srv.advanceTime(EMOTE_TIMES.calmMs);
      await free(leo);
      await wrong(leo); await wrong(ana);                                                    // fallan los dos, uno detrás de otro: manda lo último
      await leo.ws.waitFor('cw_board', (board) => board.moment.calma);
      await calm(leo); await can(ana, 'llanto');
    } finally { srv.resetClock(); }
    await solve(ana, solution);
    await crosswordPhase(leo.ws, 'finished');
    await free(...people);                                                                   // completado justo después de un fallo: ya no hay calma
  });
});

describe('El Gran Viaje', () => {
  const { can, cannot, free, calm, ahead, moment } = judge(viaje);

  it('con la pregunta abierta, todo; con la solución, hay calma para los demás si falla quien juega; en la ballena y los minijuegos, para quien acierta, haya fallado alguien o no: allí quién falla no se dice', async (t) => {
    const srv = await viaje.start(), people = await viaje.people(srv, 2), [ana, leo] = people;
    t.after(() => srv.close());
    for (const who of people) give(srv, who, ...EXTRA);
    const stage = await reach(srv, people, 'pregunta');
    stage.mute = true;
    await free(ana);
    srv.hub.timings = { ...srv.hub.timings, solucionMs: 60_000, 'solucion-otraMs': 60_000 };
    const { seq, turn } = last(ana).game, plays = people.find((who) => last(who).you.index === turn), looks = people.find((who) => who !== plays);
    await ask(plays, 'bd_answer', { seq, answer: wrongAnswerFor(last(plays).you.question.q) });
    for (const who of people) await until(who, phaseIs('solucion'));
    assert.deepEqual([moment(looks), moment(plays)], [CALM, {}]);
    await calm(looks); await free(plays);
    await rig(srv, stage.code, ({ question }) => { question.right = true; });                 // si acierta, nadie se ríe de nadie
    await free(looks, plays);

    // Para quién hay calma en cada fase. Es el turno de p2, que falla; en lo demás, p1 acierta, p2 falla y a p3 no le han preguntado.
    const members = new Map(['p1', 'p2', 'p3'].map((id) => [id, { id, key: id }])), round = { question: { right: false }, players: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }], turn: 1, whale: { right: ['p1'] }, mini: { well: { p1: true, p2: false } } };
    const at = (phase, room = 'playing') => [...members.values()].filter((one) => srv.hub.views.emoteMoment({ phase: room, players: members, game: { phase, ...round } }, one).calma).map(({ id }) => id).join(' ');
    const PHASES = ['turno', 'destino', 'pregunta', 'solucion', 'ballena-pregunta', 'ballena-segunda', 'ballena-elige', 'mini-explica', 'mini-juega', 'mini-solucion', 'mini-objeto'];
    assert.deepEqual(Object.fromEntries(PHASES.map((phase) => [phase, at(phase)]).filter(([, who]) => who)), { solucion: 'p1 p3', 'ballena-segunda': 'p1', 'ballena-elige': 'p1', 'mini-solucion': 'p1 p3' });
    assert.equal(at('solucion', 'paused'), '');
    round.question.right = true;
    assert.equal(at('solucion'), '');
  });

  it('al terminar y en la espera de después, quien gana y quien queda por delante de alguien no se ríen', async (t) => {
    const srv = await startBoardServer({ timings: FAST, minis: fakeMinis() }), people = await viaje.people(srv, 2);
    t.after(() => srv.close());
    for (const who of people) give(srv, who, ...EXTRA);
    await startMatch(people[0], [people[1]], { clock: 0 });
    people.forEach((who, i) => robot(srv, who, { right: i ? 0.05 : 1, wait: 1 }));
    const { game } = await until(people[0], (msg) => msg.room.phase === 'finished', { timeout: 60_000 }), { winners } = game.final;
    assert.equal(winners.length, 1);
    const wins = people.find((who) => winners.includes(last(who).you.id)), other = people.find((who) => who !== wins);
    await until(other, (msg) => msg.room.phase === 'finished');
    assert.deepEqual([moment(wins), moment(other)], [AHEAD, {}]);
    await ahead(wins); await free(other);
    await ok(people[0], 'bd_again');
    await until(wins, (msg) => msg.room.phase === 'lobby');
    await cannot(wins, 'risa'); await can(other, 'risa');
    // Sin nadie que gane, nadie va por delante. Con tres: quien gana; después, por emblemas.
    const first = (ended) => ['a', 'b', 'c'].filter((key) => srv.hub.views.emoteMoment({ phase: 'finished', game, ended, players: new Map(['a', 'b', 'c'].map((one) => [one, { id: one, key: one }])) }, { id: key, key }).delante);
    assert.deepEqual([first({}), first({ a: 0, b: 98, c: 99 }), first({ a: 98, b: 0, c: 98 })], [[], ['a', 'b'], ['b']]);
  });
});
