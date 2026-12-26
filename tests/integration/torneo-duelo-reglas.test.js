// Los duelos con las reglas de verdad (tournament-lib/duels.js, duel-view.js, questions.js) y un torneo de mentira que solo apunta lo que le dicen
// (docs/TORNEO.md §4.1, §4.6, §4.7, §5.5, §8.4 y §9.1): luces, desempates, «¡Listo!», a quién se espera, rondas sorpresa, la Gran Final y las vueltas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import { createDuels } from '../../server/realtime/tournament-lib/duels.js';
import { createExtras } from '../../server/realtime/tournament-lib/extras.js';
import { createQuestions } from '../../server/realtime/tournament-lib/questions.js';
import { isNewFormat } from '../../shared/formats.js';
import { restartable } from '../restart-kit.js';
import { assertNoTournamentLeaks, connOf, cut, mute, peopleOf, play, reply, sleep, startTournamentServer, unmute, waitDuel } from '../torneo-kit.js';

const until = async (what, ms = 4000) => { const end = Date.now() + ms; for (;;) { const found = what(); if (found) return found; if (Date.now() > end) throw new Error(`no ha pasado: ${what}`); await sleep(4); } };
const LONG = [{ id: 'alfa', unlock: { type: 'free' }, formatQuestions: true }, { id: 'beta', unlock: { type: 'free' }, formatQuestions: true }];
const DUEL = { countdownMs: 30, revealMinMs: 60, revealMs: { 1: 200, 2: 90, 3: 90, 4: 90 }, finalRevealMs: { 1: 60, 2: 60, 3: 60, 4: 60 }, lastRevealMs: 70, eclipseRevealMs: 130, scoreboardMs: 15, tiePosterMs: 45 };

/** Un hub de torneo con lo justo. @returns {{ hub, tour, log, round, final, room }} */
function pretend(srv, { kind = 'class', difficulty = 2, questions = 3, ownLevel = false, calm = false, nobodyScale = 0.03, duel = {}, seed = 7 } = {}) {
  const log = [], hub = {
    ctx: srv.services.online.hubCtx ?? srv.ctx, rooms: new Map(), rng: createRng(seed), scale: nobodyScale, timings: { duel: { ...DUEL, ...duel } },
    userOf: (person) => (person.userId === null ? null : srv.services.users.getById(person.userId)), later: (ms, fn) => setTimeout(fn, ms),
    onScored: (tour, id, more) => log.push(['scored', id, more]), onOver: (tour, id, result) => log.push(['over', id, result]), onTie: (tour, id, who) => log.push(['tie', id, who]), onWatch: (tour, view) => log.push(['watch', view]),
  };
  hub.questions = createQuestions(hub); hub.extras = createExtras(hub); hub.duels = createDuels(hub);
  const tour = { code: 'TORNE', kind, difficulty, ownLevel, config: { packIds: ['alfa', 'beta'], calm, crowd: true }, plan: { roundsLeague: 2, roundsCup: 2, cups: 1, questions }, capacity: { batches: 1 }, round: 0, step: null, phase: 'duels', used: new Set(), bank: null, extras: null, people: new Map() };
  hub.rooms.set(tour.code, tour);
  const game = {
    hub, tour, log, duels: hub.duels,
    seat(...people) { for (const who of people) { const id = `t${tour.people.size + 1}`; who.tid = id; tour.people.set(id, { id, key: who.key, userId: who.id, name: who.username, conn: connOf(srv, who), left: false, picked: null, grade: null, equipped: { avatar: 'zorro' } }); } return game; },
    person: (who) => tour.people.get(who.tid),
    round(list, { special = null, kind: step = 'league' } = {}) {
      tour.round += 1; tour.step = { kind: step, special };
      const duels = list.map(({ who, cup = null, passes = 1 }, i) => ({ id: `r${tour.round}d${i + 1}`, who: who.map((one) => one.tid), cup, passes }));
      game.questions = hub.questions.forRound({ tour, step: tour.step, duels, used: tour.used, offer: special === 'dos-rumbos' ? ['alfa', 'beta'] : null });
      hub.duels.openRound(tour, { duels, special, questions: game.questions });
      return duels.map(({ id }) => id);
    },
    final(finals, crowd = []) {
      tour.round += 1; tour.step = { kind: 'final', special: null };
      hub.duels.openFinal(tour, { finals: finals.map(({ cup, who }) => ({ cup, who: who.map((one) => one.tid) })), crowd: crowd.map((one) => one.tid), questions: hub.questions.forRound({ tour, step: tour.step, duels: [], used: tour.used }) });
    },
    room: (id) => [...srv.online.rooms.values()].find((room) => room.duel?.id === id && !room.closed) ?? null,
    over: (id) => until(() => log.find(([what, duel]) => what === 'over' && duel === id))?.then(([, , result]) => result),
    of: (what) => log.filter(([kindOf]) => kindOf === what).map(([, , more]) => more),
  };
  return game;
}
async function setup(t, count, options = {}, server = {}) {
  const srv = await startTournamentServer({ packs: LONG, timings: { disconnectHoldMs: 60 }, ...server });
  t.after(() => srv.close());
  const people = []; for (let i = 0; i < count; i++) people.push(i % 3 === 2 ? await srv.guest(`Vega${i}`) : await srv.person());
  const game = pretend(srv, options).seat(...people);
  return { srv, people, ...game, game };
}
const finish = (people) => people.forEach((who) => assertNoTournamentLeaks(who.ws.messages));
const closed = (who, code) => who.ws.waitFor('room_closed', { where: (msg) => !code || msg.code === code });
const roomWhere = (who, where = () => true) => who.ws.waitFor('room', { where });

test('una ronda entera: un duelo de dos y uno de tres, con sus luces, quién pasa, y la sala se cierra', async (t) => {
  const { game, people } = await setup(t, 5, { questions: 5 }), [a, b, c, d, e] = people;
  const [one, three] = game.round([{ who: [a, b] }, { who: [c, d, e], passes: 2 }]), rooms = [game.room(one), game.room(three)];
  assert.deepEqual([rooms[0].config.seconds, rooms[0].config.emotes, rooms[0].match.difficulty], [20, false, 2]);
  const go = async (list, plan) => { for (let i = 0; i < 5; i++) await play(list, i, (n) => plan[n][i]); };
  await Promise.all([go([a, b], [[true, true, true, false, false], [true, false, false, false, true]]), go([c, d, e], [[true, true, true, true, true], [false, false, false, false, false], [true, false, false, false, false]])]);
  const first = await game.over(one), second = await game.over(three);
  assert.deepEqual(first.marks, { t1: [1, 1, 1, 0, 0], t2: [1, 0, 0, 0, 1] });
  assert.deepEqual([first.lights, first.tie, first.won.length], [{ t1: 3, t2: 3 }, true, 1], 'empate a tres luces: hay desempate');
  assert.deepEqual([second.won, second.passes, second.tie, second.comeback], [['t3', 't5'], 2, false, []]);
  assert.deepEqual(second.lines, { t3: { points: 2, hits: 5, lights: 6 }, t4: { points: 0, hits: 0, lights: 0 }, t5: { points: 2, hits: 1, lights: 1 } });
  assert.equal(second.answers.t3.length, 5);
  assert.deepEqual(second.answers.t3.map(({ long }) => long), [false, false, true, false, false]);
  assert.ok(second.answers.t3.every(({ correct, blank, pack, difficulty, ms }) => correct && !blank && ['alfa', 'beta'].includes(pack) && difficulty === 2 && ms >= 0));
  assert.deepEqual(game.log.filter(([what, id]) => what === 'scored' && id === three).map(([, , { n, lit }]) => [n, lit]), [[1, ['t3', 't5']], [2, ['t3']], [3, ['t3']], [4, ['t3']], [5, ['t3']]]);
  assert.equal(game.log.filter(([what, id]) => what === 'over' && id === three).length, 1);
  await closed(d, rooms[1].code);
  const last = d.ws.messages.filter(({ t: type }) => type === 'room').at(-1);
  assert.deepEqual([last.room.phase, last.room.duel.won, last.room.duel.lights], ['finished', ['p1', 'p3'], { p1: 6, p2: 0, p3: 1 }], 'antes de cerrarse, el resultado');
  assert.equal(game.tour.live[three], undefined);
  finish(people);
});

test('desempate: otra corta, solo cuenta para quienes empatan, pasa quien contesta antes y no da luces', async (t) => {
  const { game, people: [a, b] } = await setup(t, 2), [id] = game.round([{ who: [a, b] }]);
  await play([a, b], 0); await play([a, b], 1, () => false); await play([a, b], 2);
  const poster = await waitDuel(a, 'scoreboard', 2);
  assert.deepEqual(poster.room.duel.tie, { n: 1, who: ['p1', 'p2'] });
  assert.ok(poster.room.phaseDurationMs === DUEL.tiePosterMs);
  const [sa, sb] = [await waitDuel(a, 'question', 3), await waitDuel(b, 'question', 3)];
  assert.equal(sa.room.round.total, 4); assert.ok(!isNewFormat(sa.room.round.question.t));
  reply(b, sb); await sleep(25); reply(a, sa);
  const result = await game.over(id);
  assert.deepEqual([result.won, result.tie, result.tied.sort(), result.coin, result.lights], [['t2'], true, ['t1', 't2'], false, { t1: 3, t2: 3 }]);
  assert.deepEqual(result.marks, { t1: [1, 0, 1], t2: [1, 0, 1] });
  assert.equal(result.answers.t1.length, 3, 'la de desempate no se paga');
  assert.deepEqual([game.of('scored').length, game.of('tie')], [3, [['t1', 't2']]]);
  finish([a, b]);
});

test('dos desempates como mucho: después, más aciertos y menos tiempo', async (t) => {
  const { game, people: [a, b] } = await setup(t, 2), [id] = game.round([{ who: [a, b] }]);
  // a enciende la 1.ª y la 2.ª; b, la última, que vale dos
  await play([a, b], 0, (i) => i === 0); await play([a, b], 1, (i) => i === 0); await play([a, b], 2, (i) => i === 1);
  await play([a, b], 3, () => false); await play([a, b], 4, () => false);
  const result = await game.over(id);
  assert.deepEqual([result.won, result.tie, result.comeback], [['t1'], true, []]);
  assert.equal(game.of('tie').length, 2);
  finish([a, b]);
});

test('remontada, y el aviso de que va abierto antes de la última', async (t) => {
  const { game, people: [a, b] } = await setup(t, 2), [id] = game.round([{ who: [a, b] }]);
  await play([a, b], 0, (i) => i === 0); await play([a, b], 1, () => false); await play([a, b], 2, (i) => i === 1);
  const result = await game.over(id);
  assert.deepEqual([result.won, result.comeback, result.lights], [['t2'], ['t2'], { t1: 1, t2: 2 }]);
  assert.deepEqual(game.of('scored').map(({ open }) => open), [false, true, false]);
  assert.deepEqual(game.of('scored').map(({ lights }) => lights), [{ t1: 1 }, {}, { t2: 2 }]);
});

test('«¡Listo!»: con todos pasa, nunca antes del mínimo, y en la última no lo hay', async (t) => {
  const { game, people: [a, b] } = await setup(t, 2, { duel: { revealMs: { 2: 900 }, revealMinMs: 150, lastRevealMs: 200 } }), [id] = game.round([{ who: [a, b] }]), room = game.room(id);
  await play([a, b], 0);
  await waitDuel(a, 'reveal', 0);
  const from = room.phaseStartedAt;
  assert.equal(game.duels.readyIn(game.tour, game.person(a), 0), true);
  const seen = await roomWhere(b, (msg) => msg.room.phase === 'reveal' && msg.room.duel.ready.length === 1);
  assert.deepEqual([seen.room.duel.ready, seen.you.ready], [['p1'], false]);
  await sleep(180);
  assert.equal(room.phase, 'reveal', 'con una sola persona no pasa');
  assert.equal(game.duels.readyIn(game.tour, game.person(b), 1), false, 'otra pregunta no vale');
  game.duels.readyIn(game.tour, game.person(b), 0);
  await until(() => room.phase !== 'reveal', 100);
  await play([a, b], 1);
  await waitDuel(a, 'reveal', 1);
  const start = room.phaseStartedAt;
  for (const who of [a, b]) game.duels.readyIn(game.tour, game.person(who), 1);
  await sleep(60); assert.equal(room.phase, 'reveal', 'las dos enseguida: se espera al mínimo');
  await until(() => room.phase !== 'reveal'); assert.ok(Date.now() - start < 500 && from < start);
  await play([a, b], 2);
  await waitDuel(a, 'reveal', 2);
  assert.equal(game.duels.readyIn(game.tour, game.person(a), 2), false);
  finish([a, b]);
});

test('dos preguntas en blanco y sin tocar: no se la espera; tocando, siempre; y al volver a tocar se la espera en esa misma', async (t) => {
  const { game, people: [a, b] } = await setup(t, 2, { questions: 5, duel: { revealMs: { 2: 40 } } }), [id] = game.round([{ who: [a, b] }]), room = game.room(id);
  // b lee despacio y toca: se la espera siempre
  for (let i = 0; i < 2; i++) { await play([a], i); assert.equal(game.duels.touch(game.tour, game.person(b)), false); await until(() => room.match.index === i && room.phase === 'reveal'); assert.ok(room.match.history[i].votes.get('p1')); }
  assert.deepEqual(room.duel.view.idle, []);
  const slow = Date.now(); await play([a], 2); await until(() => room.phase === 'reveal' && room.match.index === 2); assert.ok(Date.now() - slow > 400, 'una en blanco: aún se la espera');
  await play([a], 3); await until(() => room.phase === 'reveal' && room.match.index === 3);
  const idle = await waitDuel(b, 'reveal', 3);
  assert.deepEqual([idle.room.duel.waiting, idle.room.duel.away], [['p2'], []]);
  const [sa, sb] = [await waitDuel(a, 'question', 4), await waitDuel(b, 'question', 4)];
  assert.equal(game.duels.touch(game.tour, game.person(b)), true);
  reply(a, sa); await sleep(80);
  assert.equal(room.phase, 'question', 'ha tocado: esa misma pregunta la espera');
  reply(b, sb);
  const result = await game.over(id);
  assert.deepEqual([result.answers.t2.map(({ blank }) => blank), result.silent], [[true, true, true, true, false], []]);
  finish([a, b]);
});

test('un duelo entero en blanco y sin tocar se dice; y si no contesta nadie, las preguntas se cierran solas', async (t) => {
  const { game, people: [a, b] } = await setup(t, 2, { questions: 3 }), [id] = game.round([{ who: [a, b] }]);
  for (let i = 0; i < 3; i++) await play([a], i);
  const result = await game.over(id);
  assert.deepEqual([result.won, result.silent], [['t1'], ['t2']]);
  const [other] = game.round([{ who: [a, b] }]), room = game.room(other);
  await until(() => room.match.index === 2 && room.phase === 'question', 4000);
  const start = Date.now(); await until(() => room.phase === 'reveal'); assert.ok(Date.now() - start < 500, 'a los 8 s, no a los 20');
  const blank = await game.over(other);
  assert.equal(blank.won.length, 1, 'alguien pasa'); assert.equal(blank.tie, false, 'sin desempate: no hay a quién preguntar');
});

test('Eclipse: de la otra persona no viaja nada hasta el final, y la última corrección dura más', async (t) => {
  const { game, people: [a, b] } = await setup(t, 2), [id] = game.round([{ who: [a, b] }], { special: 'eclipse' });
  for (let i = 0; i < 3; i++) await play([a, b], i);
  await play([a, b], 3, (i) => i === 0); // empate: se juega a la vista
  const rooms = a.ws.messages.filter((msg) => msg.t === 'room');
  for (const { room } of rooms) {
    const shut = room.phase === 'countdown' || (room.round && (room.round.index < 2 || (room.round.index === 2 && room.phase === 'question')));
    assert.deepEqual(Object.keys(room.duel.lights), shut ? ['p1'] : ['p1', 'p2']); assert.deepEqual(Object.keys(room.duel.marks), shut ? ['p1'] : ['p1', 'p2']);
  }
  assert.equal(rooms.find(({ room }) => room.phase === 'reveal' && room.round.index === 2).room.phaseDurationMs, DUEL.eclipseRevealMs);
  assert.deepEqual((await game.over(id)).won, ['t1']);
  finish([a, b]);
});

test('Puente: juegan juntas; si cruzan ganan las dos, y si no, ni se gana ni se pierde. Sin desempate', async (t) => {
  const { game, people: [a, b, c, d] } = await setup(t, 4), [yes, no] = game.round([{ who: [a, b] }, { who: [c, d] }], { special: 'puente' });
  await Promise.all([[a, b, [[1, 1, 0], [1, 1, 0]]], [c, d, [[1, 1, 0], [1, 0, 0]]]].map(async ([x, y, plan]) => { for (let i = 0; i < 3; i++) await play([x, y], i, (n) => Boolean(plan[n][i])); }));
  const [crossed, short] = [await game.over(yes), await game.over(no)];
  assert.deepEqual([crossed.bridge, crossed.won.sort(), crossed.tie, crossed.comeback], [{ planks: 4, goal: 4 }, ['t1', 't2'], false, []]);
  assert.deepEqual([short.bridge, short.won, short.lines.t3.points], [{ planks: 3, goal: 4 }, [], 1]);
  const seen = a.ws.messages.filter((msg) => msg.t === 'room' && msg.room.phase === 'reveal').map(({ room }) => room.duel.bridge.planks);
  assert.deepEqual([...new Set(seen)], [2, 4]);
  finish([a, b, c, d]);
});

test('Dos rumbos: cada pregunta dice de quién es, y es del planeta que eligió', async (t) => {
  const { game, people: [a, b, c] } = await setup(t, 3, { questions: 5 });
  game.person(a).picked = 'alfa'; game.person(b).picked = 'beta'; game.person(c).picked = 'beta';
  const [id] = game.round([{ who: [a, b] }], { special: 'dos-rumbos' }), packs = [];
  for (let i = 0; i < 5; i++) { const [seen] = await play([a, b], i, (n) => n === 0); packs.push(seen.room.round.question.packId); assert.deepEqual(seen.room.duel.owners, ['p1', 'p2', 'p1', 'p2', null]); }
  assert.deepEqual(packs.slice(0, 4), ['alfa', 'beta', 'alfa', 'beta']);
  assert.equal((await game.over(id)).special, 'dos-rumbos');
});

test('la Gran Final: tres copas y la grada; solo se ven finalistas, la meta de la grada, un desempate de una copa y entrar a mitad', async (t) => {
  const { srv, game, people } = await setup(t, 14), [a, b, c, d, e, f, ...crowd] = people, late = crowd.pop();
  game.final([{ cup: 'cometa', who: [a, b] }, { cup: 'estrella', who: [c, d] }, { cup: 'luna', who: [e, f] }], crowd);
  const room = game.room('gf'), seated = [a, b, c, d, e, f, ...crowd], winners = [true, false, true, true, true, false];
  assert.equal(room.players.size, 13);
  await play(seated, 0, (i) => (i < 6 ? winners[i] : i !== 6));
  const seen = await waitDuel(crowd[0], 'reveal', 0), mine = seen.you.id;
  assert.equal(mine, 'p7');
  assert.deepEqual(seen.room.duel.finals, [{ cup: 'cometa', who: ['p1', 'p2'] }, { cup: 'estrella', who: ['p3', 'p4'] }, { cup: 'luna', who: ['p5', 'p6'] }]);
  for (const list of [seen.room.players.map(({ id }) => id), Object.keys(seen.room.duel.lights), Object.keys(seen.room.duel.marks), seen.room.round.answeredIds]) assert.deepEqual(list, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
  assert.deepEqual([seen.room.duel.crowd, seen.room.duel.ready], [{ lights: 12, bar: 1 }, []]);
  assert.equal(game.duels.readyIn(game.tour, game.person(a), 0), false, 'en la final no hay «¡Listo!»');
  assert.equal(game.duels.joinFinal(game.tour, game.person(late)), true);
  const entering = await roomWhere(late);
  assert.equal(entering.you.id, 'p14');
  seated.push(late);
  await play(seated, 1, (i) => (i < 6 ? winners[i] : i % 2 === 1)); await play(seated, 2, (i) => (i < 6 ? winners[i] : i % 2 === 1));
  await play(seated, 3, (i) => i !== 3); // desempatan c y d
  const result = await game.over('gf');
  assert.deepEqual(result.finals.map(({ cup, won, tie }) => [cup, won, tie]), [['cometa', ['t1'], false], ['estrella', ['t3'], true], ['luna', ['t5'], false]]);
  assert.deepEqual(result.won, ['t1', 't3', 't5']); assert.equal(result.who.length, 14);
  assert.deepEqual([result.answers.t14.length, result.marks.t14], [2, [0, 1, 1]], 'la que no se le preguntó no cuenta');
  const watched = game.log.filter(([what]) => what === 'watch').map(([, view]) => view);
  assert.ok(watched.length > 5);
  for (const view of watched) { assertNoTournamentLeaks([{ t: 'to_watch', room: view }]); assert.equal(view.players.length, 6); assert.equal(view.round?.question.optionImages ?? null, null); }
  const tie = watched.find(({ duel }) => duel.tie); assert.deepEqual(tie.duel.tie, { n: 1, who: ['p3', 'p4'] });
  const right = Object.entries(result.answers).filter(([id]) => Number(id.slice(1)) > 6).flatMap(([, lines]) => lines).filter(({ blank }) => !blank);
  assert.equal(result.crowdGoal, right.filter(({ correct }) => correct).length / right.length >= 0.6);
  assert.equal(srv.online.seatOfKey(a.key), null, 'al cerrarse suelta los sitios');
  assert.equal(game.duels.joinFinal(game.tour, game.person(late)), false);
  finish(people);
});

test('cuarenta en la Gran Final: a cada cual solo le llegan los seis finalistas y su propia fila', async (t) => {
  const { srv, game, people } = await setup(t, 40, { questions: 3 }), crowd = people.slice(6);
  game.final([{ cup: 'cometa', who: people.slice(0, 2) }, { cup: 'estrella', who: people.slice(2, 4) }, { cup: 'luna', who: people.slice(4, 6) }], crowd);
  assert.equal(game.room('gf').players.size, 40);
  for (let i = 0; i < 3; i++) await play(people, i, (n) => (n < 6 ? n % 2 === 0 : n % 3 > 0));
  const result = await game.over('gf');
  assert.deepEqual([result.won, result.who.length], [['t1', 't3', 't5'], 40]);
  for (const [i, who] of people.entries()) {
    const own = `p${i + 1}`, rooms = who.ws.messages.filter((msg) => msg.t === 'room');
    assert.ok(rooms.length > 5);
    for (const { room, you } of rooms) { assert.equal(you.id, own); assert.ok(room.players.every(({ id }) => Number(id.slice(1)) <= 6 || id === own)); }
  }
  assert.ok(people.every(({ key }) => srv.online.seatOfKey(key) === null));
  finish(people);
});

test('con menos de seis en la grada no se dice cuántas luces, solo la barra', async (t) => {
  const { game, people: [a, b, c] } = await setup(t, 3);
  game.final([{ cup: 'luna', who: [a, b] }], [c]);
  await play([a, b, c], 0);
  assert.deepEqual((await waitDuel(c, 'reveal', 0)).room.duel.crowd, { lights: null, bar: 1 });
});

test('cada cual a su nivel, con el reloj del más bajo; «Con calma» alarga las preguntas', async (t) => {
  const { game, people: [a, b] } = await setup(t, 2, { kind: 'friends', ownLevel: true, calm: true });
  game.person(a).grade = 1; game.person(b).grade = 6;
  const [id] = game.round([{ who: [a, b] }]), room = game.room(id);
  assert.deepEqual([room.config.seconds, room.config.emotes], [38, true]);
  const [sa, sb] = await play([a, b], 0);
  assert.deepEqual([sa.room.round.question.d, sb.room.round.question.d], [1, 3]);
  assert.deepEqual([sa.room.round.question.packId, sa.room.round.question.t], [sb.room.round.question.packId, sb.room.round.question.t]);
  await play([a, b], 1); await play([a, b], 2);
  await play([a, b], 3, (i) => i === 1); // también el desempate
  const result = await game.over(id);
  assert.deepEqual([result.won, result.answers.t1.map(({ difficulty }) => difficulty), result.answers.t2.map(({ difficulty }) => difficulty)], [['t2'], [1, 1, 1], [3, 3, 3]]);
  finish([a, b]);
});

test('caídas: se vuelve al mismo duelo desde otra conexión, también si la anterior se quedó muda; quien se cae puede ganar con lo que tenía', async (t) => {
  const { srv, game, people: [a, b] } = await setup(t, 2, { questions: 5 }, { pulse: { pingMs: 40, muteMs: 100 } }), [id] = game.round([{ who: [a, b] }]), room = game.room(id);
  await play([a, b], 0, (i) => i === 0);
  mute(a); await until(() => !room.players.get('p1').connected);
  assert.deepEqual((await roomWhere(b, (msg) => msg.room.duel.away.length === 1)).room.duel.away, ['p1']);
  const again = await srv.back(a); again.tid = a.tid; game.person(a).conn = connOf(srv, again);
  assert.equal(game.duels.rebind(game.tour, game.person(a), connOf(srv, again)), true);
  const seen = await roomWhere(again);
  assert.deepEqual([seen.you.id, seen.room.duel.marks.p1[0], room.players.get('p1').connected], ['p1', 1, true]);
  unmute(a);
  await until(() => room.match.index >= 1 && room.phase === 'question');
  assert.equal(game.duels.rebind(game.tour, game.person(a), game.person(a).conn), true, 'con la misma conexión, solo se le vuelve a mandar');
  await play([again, b], room.match.index, (i) => i === 0);
  await cut(again); // y ahora de verdad
  for (let i = room.match.index + 1; i < 5; i++) await play([b], i, () => false);
  const result = await game.over(id);
  assert.deepEqual([result.won, result.tie], [['t1'], false]);
  finish([again, b]);
});

test('vuelve desde otro ordenador, con otra identidad: rekey la enlaza en el mismo paso', async (t) => {
  const { srv, game, people } = await setup(t, 3), [a, , guest] = people, [id] = game.round([{ who: [a, guest] }]), other = await srv.guest('Otra');
  await play([a, guest], 0);
  const person = game.person(guest);
  Object.assign(person, { key: other.key, conn: connOf(srv, other) });
  assert.equal(game.duels.rekey(game.tour, person, other.key, person.conn), true);
  game.duels.rebind(game.tour, person, person.conn);
  assert.equal((await roomWhere(other)).you.id, 'p2');
  await closed(guest);
  for (const i of [1, 2]) await play([a, other], i, (n) => n === 1);
  assert.deepEqual((await game.over(id)).won, ['t3']);
});

test('pausa y seguir, cerrar ya con lo que haya, e irse', async (t) => {
  const { game, people: [a, b, c, d] } = await setup(t, 4, { questions: 5 }), [one, two] = game.round([{ who: [a, b] }, { who: [c, d] }]);
  await Promise.all([play([a, b], 0, (i) => i === 1), play([c, d], 0)]);
  await until(() => [one, two].every((id) => game.room(id).match.index === 1 && game.room(id).phase === 'question'));
  game.duels.pauseAll(game.tour, 'hush');
  const paused = await roomWhere(a, (msg) => msg.room.paused);
  assert.equal(paused.room.pausedReason, 'hush');
  const at = game.room(one).match.index; await sleep(150); assert.equal(game.room(one).match.index, at);
  game.duels.resumeAll(game.tour);
  assert.ok([one, two].every((id) => !game.room(id).paused));
  assert.equal(game.duels.leave(game.tour, game.person(c)), true);
  await closed(c);
  game.duels.closeDuel(game.tour, one);
  const result = await game.over(one);
  assert.deepEqual([result.won, result.marks.t2[0], result.tie], [['t2'], 1, false]);
  assert.equal(game.room(one), null);
  for (let i = game.room(two).match.index; i < 5; i++) await play([d], i);
  const alone = await game.over(two);
  assert.deepEqual([alone.won, alone.lights.t3], [['t4'], 1]);
  game.duels.closeAll(game.tour);
  assert.equal(game.log.filter(([what]) => what === 'over').length, 2, 'una vez por duelo');
});

test('si un duelo no se puede abrir, los demás se juegan y ese se cierra', async (t) => {
  const { game, people: [a, b, c, d] } = await setup(t, 4);
  const errors = []; const { error } = game.hub.ctx.log; game.hub.ctx.log.error = (...args) => errors.push(args); t.after(() => { game.hub.ctx.log.error = error; });
  game.person(b).key = game.person(a).key; // dos con el mismo sitio: la sala no vale
  const forDuel = game.hub.questions.forDuel; let first = true;
  game.hub.questions.forDuel = (...args) => { if (first) { first = false; throw new Error('a propósito'); } return forDuel(...args); };
  const [bad, good] = game.round([{ who: [a, b] }, { who: [c, d] }]);
  assert.equal((await game.over(bad)).won.length, 1); assert.equal(errors.length, 1);
  for (let i = 0; i < 3; i++) await play([c, d], i, (n) => n === 0);
  assert.deepEqual((await game.over(good)).won, ['t3']);
});

test('una actualización a mitad: el duelo sigue con sus luces y su desempate; el que falta se cierra con lo guardado', async (t) => {
  const box = await restartable(t, { packs: LONG }), kit = peopleOf(box.srv), people = [await kit.person(), await kit.person(), await kit.person(), await kit.person()], [a, b, c, d] = people, before = pretend(box.srv).seat(...people);
  const [one, two] = before.round([{ who: [a, b] }, { who: [c, d] }]);
  await Promise.all([play([a, b], 0), play([c, d], 0, (i) => i === 1)]);
  await until(() => [one, two].every((id) => before.room(id).match.index === 1 && before.room(id).phase === 'question'));
  const code = before.room(two).code, state = { ...JSON.parse(JSON.stringify(before.tour)), used: before.tour.used, people: before.tour.people };
  assert.ok(!JSON.stringify(before.tour).includes('"conn":{"'), 'se guarda sin conexiones');
  let after = null;
  await box.stop();
  await box.boot({ beforeListen(created) {
    // el torneo de mentira, en su sitio antes de escuchar; y la segunda sala se ha perdido
    created.services.tournaments.recover = () => {
      const srv = { services: created.services, ctx: created.ctx, online: created.services.online };
      after = pretend(srv); after.hub.rooms.set('TORNE', Object.assign(after.tour, state)); srv.online.rooms.get(code).duel.t = 'OTRO1';
      after.duels.recover(after.tour);
    };
  } });
  const srv = box.srv, back = peopleOf(srv);
  const lost = after.log.find(([what, id]) => what === 'over' && id === two)?.[2];
  assert.deepEqual([lost.won, lost.marks, lost.answers.t4.length], [['t4'], { t3: [0], t4: [1] }, 1]);
  const [a2, b2] = [await back.back(a), await back.back(b)];
  for (const [who, again] of [[a, a2], [b, b2]]) { const person = after.tour.people.get(who.tid); person.conn = connOf(srv, again); assert.equal(after.duels.rebind(after.tour, person, person.conn), true); }
  const room = [...srv.online.rooms.values()].find((other) => other.duel?.id === one);
  assert.ok(room.paused, 'vuelve en pausa');
  after.duels.resumeAll(after.tour);
  await play([a2, b2], 1, () => false); await play([a2, b2], 2);
  await play([a2, b2], 3, (i) => i === 1); // el desempate sale de lo guardado
  const result = await until(() => after.log.find(([what, id]) => what === 'over' && id === one)?.[2]);
  assert.deepEqual([result.won, result.marks, result.answers.t1.length], [['t2'], { t1: [1, 0, 1], t2: [1, 0, 1] }, 3]);
  finish([a2, b2]);
});
