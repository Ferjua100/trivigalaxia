// Qué emote se puede mandar en cada momento (docs/EMOTES.md §8), en salas de verdad: la pregunta abierta, los ánimos cuando a alguien le acaba de ir mal, el final según cómo quede
// cada cual y la espera de después. Aquí, Trivial (con las clases y los duelos del torneo), crucigramas y El Gran Viaje; las mesas de Clásicos, en emotes-mesas.test.js.
// Lo que es igual en todas está en emotes-salas.test.js.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { EMOTE_TIMES } from '../../shared/emotes.js';
import { emoteMoment as triviaMoment } from '../../server/realtime/lib/views.js';
import { viewOf } from '../../server/realtime/tournament-lib/duel-view.js';
import { ask as cruciAsk, openRoom as crosswordRoom, solve, startGame, waitPhase as crosswordPhase } from '../cruci-kit.js';
import { give } from '../emotes-kit.js';
import { EXTRA, MINE, familiesOf, heard, judge, say, you } from '../emotes-salas-kit.js';
import { correctAnswerFor, wrongAnswerFor } from '../helpers.js';
import { answer, playMatch, privateRoom, readyAndStart, waitPhase, waitRoom } from '../rt-kit.js';
import { FAST, ask, fakeMinis, last, ok, phaseIs, reach, rig, robot, startBoardServer, startMatch, until } from '../tablero-kit.js';
import { fakeTournament, play, startTournamentServer, waitDuel } from '../torneo-kit.js';

const { trivial, crucigramas, viaje } = await familiesOf();
const ALL_DANCES = ['aplauso', 'despegue', 'baile', 'hula'];

describe('Trivial', () => {
  const { can, cannot, quiet, moment } = judge(trivial);
  let srv;
  before(async () => { srv = await trivial.start(); });
  after(() => srv?.close());

  it('con una pregunta abierta, nada de uno mismo; mientras se ve la solución, si alguien falla, quien no ha fallado solo anima; en la última ya se sabe quién gana', async () => {
    // Una clase con «Siguiente» a mano: cada fase dura lo que haga falta para mirarla.
    const profe = await srv.player({ teacher: true }), people = await trivial.people(srv, 3), [ana, leo, eva] = people;
    for (const who of people) give(srv, who, ...EXTRA);
    profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, pace: 'manual', emotes: true } });
    const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby');
    for (const who of people) { who.ws.send({ t: 'room_join', code }); await waitRoom(who.ws, (room) => room.code === code); }
    await can(ana, ...MINE, 'sueno', 'fiesta', 'fiesta');
    assert.deepEqual(moment(ana), { fase: 'espera' });
    const at = (phase, index = null) => Promise.all(people.map((who) => waitPhase(who.ws, phase, index))), next = () => profe.ws.send({ t: 'host_next' });
    /** Contestan los tres, y ya se ve la solución. @returns el momento de cada cual */
    const solution = async (index, ...right) => { const open = await at('question', index); people.forEach((who, i) => answer(who.ws, open[i], right[i])); return (await at('reveal', index)).map((snapshot) => snapshot.you.moment); };

    profe.ws.send({ t: 'room_start' });
    assert.deepEqual((await at('question', 0)).map((snapshot) => snapshot.you.moment), Array(3).fill({ fase: 'partida', pregunta: true }));
    await cannot(ana, ...MINE, 'uf', 'sueno');
    await can(ana, ...ALL_DANCES, 'hola', 'animo', 'fiesta', 'fiesta', trivial.old('emote', 1), trivial.old('phrase', 0));

    for (const who of people) who.ws.drain();
    profe.ws.send({ t: 'host_skip' });                                                       // sin contestar nadie: se quita, y no ha fallado nadie
    const calm = { fase: 'partida', calma: true }, free = { fase: 'partida' };
    assert.deepEqual(await solution(1, true, false, true), [calm, free, calm]);
    await quiet(ana, eva);
    await can(leo, ...MINE, 'uf', 'hola', 'fiesta', 'fiesta');
    await cannot(leo, 'sueno');
    next(); await at('scoreboard', 1);
    await quiet(ana); await can(leo, 'llanto');
    next();
    assert.deepEqual(await solution(2, true, true, true), [free, free, free]);
    await can(ana, 'risa', 'uf', 'aplauso', 'hola');
    next(); await at('scoreboard', 2); next();
    assert.deepEqual(await solution(3, false, false, false), [free, free, free]);
    await can(ana, 'risa', 'uf');
    next(); await at('scoreboard', 3); next();
    // La última: Ana y Eva llevan una más que Leo, y ya no cambia.
    const [mine, his, hers] = await solution(4, true, true, true), ahead = { fase: 'partida', delante: true, fiestas: 1 };
    assert.deepEqual([mine, his, hers], [ahead, free, ahead]);
    await cannot(ana, ...MINE, 'uf');
    await can(ana, 'hola', 'fiesta');
    await cannot(ana, 'fiesta', 'aplauso');
    await can(leo, ...MINE, 'fiesta', 'fiesta');
    next();
    assert.deepEqual((await at('finished')).map((snapshot) => snapshot.you.moment.fiestas), [0, 1, 1], 'lo que ya se ha celebrado no se devuelve');
    await cannot(ana, 'fiesta', 'baile');
    profe.ws.send({ t: 'room_leave' });
  });

  it('al terminar, quien tiene a alguien por debajo ni se ríe ni bosteza, y lo celebra una vez; en la espera de «Otra partida», igual; la siguiente empieza de cero', async () => {
    const people = await trivial.people(srv, 2), [ana, leo] = people;
    for (const who of people) give(srv, who, ...EXTRA);
    await privateRoom(ana, [leo], { questionCount: 5 });
    for (const celebrate of ['aplauso', 'fiesta']) {                                         // el aplauso de quien gana también es celebrarlo
      await readyAndStart(ana, [leo]);
      const [mine, his] = await playMatch(people, (index, i) => i === 0);
      assert.deepEqual([mine.room.results.podium, mine.you.moment, his.you.moment], [['p1', 'p2'], { fase: 'final', delante: true, fiestas: 1 }, { fase: 'final', fiestas: 1 }]);
      await cannot(ana, ...MINE, 'uf', 'sueno');
      await can(ana, 'animo', 'hola', 'encanta', celebrate);
      await cannot(ana, 'fiesta', ...ALL_DANCES);
      await can(leo, ...MINE, 'uf', 'sueno', ...ALL_DANCES, 'fiesta');
      await cannot(leo, 'fiesta');
      for (const who of people) who.ws.drain();
      ana.ws.send({ t: 'room_again' });
      const lobby = await Promise.all(people.map((who) => waitRoom(who.ws, (room) => room.phase === 'lobby')));
      assert.deepEqual(lobby.map((snapshot) => snapshot.you.moment), [{ fase: 'espera', delante: true, fiestas: 0 }, { fase: 'espera', fiestas: 0 }]);
      await cannot(ana, ...MINE, 'sueno', 'fiesta', 'baile');
      await can(ana, 'hola', 'animo'); await can(leo, 'risa', 'sueno', 'baile');
      for (const who of people) who.ws.drain();
    }
  });

  it('quién va por delante: por equipos, el equipo entero; de quien ya no está no se presume, y de quien no ha contestado por estar sin conexión no se espera nada', () => {
    const { results } = srv.online, player = (number, score, more = {}) => ({ id: `p${number}`, key: `u${number}`, number, score, correctCount: score, totalMs: 0, joinedAt: 0, connected: true, ...more });
    const ahead = (list, config = {}) => { const room = { phase: 'finished', config, teamCount: 2, players: new Map(list.map((one) => [one.id, one])) }; results.placeAll(room); return list.filter((one) => triviaMoment(room, one).delante).map(({ id }) => id); };
    assert.deepEqual(ahead([player(1, 5), player(2, 9), player(3, 1)]), ['p1', 'p2']);
    assert.deepEqual(ahead([player(1, 5), player(2, 9), player(3, 1, { left: true, leftOrder: 1 })]), ['p2']);
    assert.deepEqual(ahead([player(1, 1, { team: 1 }), player(2, 5, { team: 2 }), player(3, 9, { team: 1 }), player(4, 4, { team: 2 })], { teams: true }), ['p1', 'p3']);
    assert.deepEqual(ahead([player(1, 5)]), []);
    const seen = (connected) => { const room = { phase: 'reveal', players: new Map(['p1', 'p2'].map((id) => [id, { id, key: id, connected: id === 'p1' || connected }])), match: { round: { reveal: { results: [{ playerId: 'p1', correct: true }, { playerId: 'p2', correct: false }] } } } }; return triviaMoment(room, room.players.get('p1')); };
    assert.deepEqual([seen(true), seen(false)], [{ fase: 'partida', calma: true }, { fase: 'partida' }]);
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
    const { can, cannot } = judge(trivial), tour = fakeTournament(srv, { view: viewOf }), ana = await srv.person(), leo = await srv.person(), people = [ana, leo];
    const room = tour.open(people, { seconds: 2000, view: VIEW, config: { emotes: true } });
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
    srv.online.closeRoom(room, 'duel_over');
  });
  it('con la solución a la vista, quien no ha fallado anima si la otra persona falla; a oscuras, en la Gran Final y en la última, siempre: la calma no chiva quién falla', async () => {
    const tour = fakeTournament(srv, { view: viewOf, scored: (room, round) => { room.duel.view.n = round.index + 1; } }), people = [await srv.person(), await srv.person()], calm = { fase: 'partida', calma: true }, free = { fase: 'partida' };
    const moments = async (more, plan) => {
      const room = tour.open(people, { seconds: 100, view: { ...VIEW, ...more }, config: { emotes: true } }), seen = [];
      for (const [index, right] of plan.entries()) { await play(people, index, (i) => right[i]); seen.push((await Promise.all(people.map((who) => waitDuel(who, 'reveal', index)))).map((snapshot) => snapshot.you.moment)); }
      srv.online.closeRoom(room, 'duel_over');
      for (const who of people) { await who.ws.waitFor('room_closed'); who.ws.drain(); }
      return seen;
    };
    assert.deepEqual(await moments({}, [[true, true], [true, false], [true, true]]), [[free, free], [calm, free], [calm, calm]]);
    assert.deepEqual(await moments({ special: 'eclipse' }, [[true, true], [true, false]]), [[calm, calm], [calm, free]]);
    assert.deepEqual(await moments({ finals: [{ cup: 'oro', who: ['p1', 'p2'], passes: 1 }] }, [[true, true]]), [[calm, calm]]);
  });
});

describe('Crucigramas', () => {
  const { can, cannot, quiet, moment } = judge(crucigramas);
  let srv;
  before(async () => { srv = await crucigramas.start({ timings: { lastCallMs: 3000 } }); });
  after(() => srv?.close());

  it('en la carrera, quien ya ha acabado va por delante de quien sigue; al final y en la espera de después, quien queda primero, aunque la otra persona no haya hecho nada', async () => {
    const [ana, leo] = await crucigramas.people(srv, 2);
    for (const who of [ana, leo]) give(srv, who, ...EXTRA);
    const code = await crosswordRoom(ana, [leo]);
    await can(ana, 'sueno');
    await startGame(ana, [leo]);
    await can(ana, ...MINE, 'fiesta', 'fiesta');
    await cannot(ana, 'sueno');
    assert.deepEqual((await solve(ana, srv.solution(code))).moment, { fase: 'partida', delante: true, fiestas: 1 });
    await cannot(ana, ...MINE, 'uf');
    await can(ana, 'hola', 'baile');
    await cannot(ana, 'aplauso', 'fiesta');
    await can(leo, ...MINE, 'fiesta', 'fiesta');
    const { room } = await crosswordPhase(ana.ws, 'finished');
    assert.deepEqual(room.result.ranking.map(({ playerId, place, rows, won }) => [playerId, place, rows > 0, won]), [['p1', 1, true, false], ['p2', 2, false, false]]);      // gana, pero sin rival: no se paga
    await cannot(ana, ...MINE, 'sueno', 'fiesta');
    await can(ana, 'hola'); await can(leo, ...MINE, 'sueno', 'fiesta');
    await cannot(leo, 'fiesta');
    leo.ws.drain();
    await cruciAsk(ana.ws, 'cw_again');
    assert.deepEqual([moment(ana), (await crosswordPhase(leo.ws, 'lobby')).you.moment], [{ fase: 'espera', delante: true, fiestas: 0 }, { fase: 'espera', fiestas: 0 }]);
    await cannot(ana, ...MINE, 'fiesta', 'sueno'); await can(leo, 'risa');
    for (const who of [ana, leo]) who.ws.drain();
    assert.deepEqual((await startGame(ana, [leo])).map((snapshot) => snapshot.you.moment), [{ fase: 'partida' }, { fase: 'partida' }]);
    await can(ana, 'risa', 'fiesta', 'fiesta');
  });
  it('a dúo, cuando alguien falla una palabra, a la otra persona le quedan 4 segundos de ánimos, aunque ella acabe de fallar; y no se pierde contra nadie', async () => {
    const people = await crucigramas.people(srv, 2), [ana, leo] = people, code = await crosswordRoom(ana, [leo], { mode: 'duo' });
    for (const who of people) give(srv, who, ...EXTRA);
    await startGame(ana, [leo]);
    const solution = srv.solution(code), wrong = async (who) => assert.equal((await cruciAsk(who.ws, 'cw_word', { row: 0, word: 'z'.repeat(solution.rows[0].length) })).outcome.status, 'wrong');
    await wrong(ana);
    const { moment: his } = await leo.ws.waitFor('cw_board');
    assert.deepEqual([his.calma, his.hasta > srv.ctx.now(), his.hasta <= srv.ctx.now() + EMOTE_TIMES.calmMs, moment(ana)], [true, true, true, { fase: 'partida' }]);
    await quiet(leo);
    await can(ana, 'llanto', 'hola');
    try {
      srv.advanceTime(EMOTE_TIMES.calmMs);
      await can(leo, 'risa', 'hola');
      await wrong(leo); await wrong(ana);                                                    // fallan los dos, uno detrás de otro: manda lo último
      await leo.ws.waitFor('cw_board', (board) => board.moment.calma);
      await quiet(leo); await can(ana, 'llanto');
    } finally { srv.resetClock(); }
    await solve(ana, solution);
    await crosswordPhase(leo.ws, 'finished');
    for (const who of people) { await can(who, ...MINE, 'sueno', 'aplauso', 'fiesta'); await cannot(who, 'fiesta'); }     // completado justo después de un fallo: ya no hay calma
  });
});

describe('El Gran Viaje', () => {
  const { can, cannot, quiet, moment } = judge(viaje);

  it('con una pregunta abierta, nada de uno mismo; con la solución, quien acierta solo anima, haya fallado alguien o no: quién falla no se dice', async (t) => {
    const srv = await viaje.start(), people = await viaje.people(srv, 2), [ana, leo] = people;
    t.after(() => srv.close());
    for (const who of people) give(srv, who, ...EXTRA);
    await viaje.play(srv, people);
    await can(ana, ...MINE);
    await cannot(leo, 'sueno');
    for (const who of people) await say(viaje, who, { t: viaje.leave });
    const stage = await reach(srv, people, 'pregunta');
    stage.mute = true;
    await cannot(ana, ...MINE);
    await can(leo, 'hola', 'animo', 'fiesta', viaje.old('emote', 3));
    srv.hub.timings = { ...srv.hub.timings, solucionMs: 60_000, 'solucion-otraMs': 60_000 };
    const { seq } = last(ana).game;
    for (const who of people) { const { you: { question: { q } } } = await until(who, (msg) => Boolean(msg.you.question)); await ask(who, 'bd_answer', { seq, answer: (who === ana ? correctAnswerFor : wrongAnswerFor)(q) }); }
    for (const who of people) await until(who, phaseIs('solucion'));
    assert.deepEqual(people.map(moment), [{ fase: 'partida', calma: true }, { fase: 'partida' }]);
    await quiet(ana);
    await can(leo, ...MINE, 'hola');
    await rig(srv, stage.code, ({ question }) => { for (const one of Object.values(question.served)) one.correct = true; });
    await quiet(leo, ana);

    // Todas las fases. `?`: una pregunta abierta · `~`: solo ánimos. Ana acierta, Leo falla y a Eva no le han preguntado.
    const members = new Map(['p1', 'p2', 'p3'].map((id) => [id, { id, key: id }])), round = { question: { served: { p1: { correct: true }, p2: { correct: false } } }, whale: { right: ['p1'] }, mini: { well: { p1: true, p2: false } } };
    const at = (phase, room = 'playing') => [...members.values()].map((one) => { const { fase, pregunta, calma } = srv.hub.views.emoteMoment({ phase: room, players: members, game: { phase, ...round } }, one); return `${fase}${pregunta ? '?' : ''}${calma ? '~' : ''}`; });
    const EXPECTED = { turno: ['', '', ''], destino: ['', '', ''], pregunta: ['?', '?', '?'], solucion: ['~', '', '~'], 'ballena-pregunta': ['?', '?', '?'], 'ballena-segunda': ['?~', '?', '?'], 'ballena-elige': ['~', '', ''], 'mini-explica': ['', '', ''], 'mini-juega': ['?', '?', '?'], 'mini-solucion': ['~', '', '~'], 'mini-objeto': ['', '', ''] };
    for (const [phase, marks] of Object.entries(EXPECTED)) assert.deepEqual(at(phase), marks.map((mark) => `partida${mark}`), phase);
    assert.deepEqual([at('solucion', 'paused')[0], srv.hub.views.emoteMoment({ phase: 'lobby', players: members, game: null }, members.get('p1'))], ['partida', { fase: 'espera' }]);
  });

  it('al terminar y en la espera de después, quien gana y quien queda por delante de alguien no presumen', async (t) => {
    const srv = await startBoardServer({ timings: FAST, minis: fakeMinis() }), people = await viaje.people(srv, 2);
    t.after(() => srv.close());
    for (const who of people) give(srv, who, ...EXTRA);
    await startMatch(people[0], [people[1]], { clock: 0 });
    people.forEach((who, i) => robot(srv, who, { right: i ? 0.05 : 1, wait: 1 }));
    const { game } = await until(people[0], (msg) => msg.room.phase === 'finished', { timeout: 60_000 }), { winners } = game.final;
    assert.equal(winners.length, 1);
    const wins = people.find((who) => winners.includes(last(who).you.id)), other = people.find((who) => who !== wins);
    await until(other, (msg) => msg.room.phase === 'finished');
    assert.deepEqual([moment(wins), moment(other)], [{ fase: 'final', delante: true, fiestas: 1 }, { fase: 'final', fiestas: 1 }]);
    await cannot(wins, ...MINE, 'sueno'); await can(wins, 'hola', 'fiesta'); await cannot(wins, 'fiesta', 'baile');
    await can(other, ...MINE, 'sueno', 'fiesta');
    await ok(people[0], 'bd_again');
    await until(wins, (msg) => msg.room.phase === 'lobby');
    await cannot(wins, ...MINE, 'sueno', 'fiesta'); await can(wins, 'hola'); await can(other, 'risa');
    // Sin nadie que gane, nadie va por delante. Con tres: quien gana; después, por emblemas.
    const ahead = (ended) => ['a', 'b', 'c'].filter((key) => srv.hub.views.emoteMoment({ phase: 'finished', game, ended, players: new Map(['a', 'b', 'c'].map((one) => [one, { id: one, key: one }])) }, { id: key, key }).delante);
    assert.deepEqual([ahead({ places: {}, partied: [] }), ahead({ places: { a: 0, b: 98, c: 99 }, partied: [] }), ahead({ places: { a: 98, b: 0, c: 98 }, partied: [] })], [[], ['a', 'b'], ['b']]);
  });
});
