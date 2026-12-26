// Modo torneo: torneos enteros, de la espera a la fiesta, con clases y amigos de todos los tamaños, y todo lo que manda quien enseña
// (docs/TORNEO.md §4, §5.5, §6 y §9). Las reglas están en torneo-reglas.test.js y los duelos, en torneo-duelo.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, autoplay, classroom, fails, last, sleep, until } from '../torneo-aula.js';
import { assertNoTournamentLeaks, cut } from '../torneo-kit.js';
import { C2S, CUPS, LIMITS, S2C } from '../../shared/torneo/online.js';

const FIELDS = ['answers', 'played', 'marks', 'ownerKey', 'bannedNames'];
const history = (srv) => srv.db.prepare("SELECT user_id AS id, COUNT(*) AS n FROM game_history WHERE mode = 'tournament' GROUP BY user_id").all();
/** Lo que tiene que cumplir un torneo acabado. */
async function checkFinished(room) {
  const tour = room.tour(), people = [...tour.people.values()];
  for (const kid of room.kids) await until(() => last(kid).you.prizes, `${kid.username} ve sus premios`);
  const { ending } = last(room.all.at(-1)).tour;
  assert.equal(ending.cups.length, tour.cups.length);
  for (const cup of ending.cups) assert.ok(tour.people.has(cup.who) && !cup.rivals.includes(cup.who), 'cada copa, con un nombre y solo uno');
  assert.equal(new Set(ending.cups.map(({ who }) => who)).size, ending.cups.length);
  assert.deepEqual([...new Set(ending.mentions.map(({ who }) => who))].sort(), people.filter(({ left, done }) => !left || done.length).map(({ id }) => id).sort(), 'una mención por persona');
  assert.equal(new Set(ending.stars.flat()).size, ending.stars.flat().length);
  for (const { n } of history(room.srv)) assert.equal(n, 1, 'cada persona cobra una vez');
  for (const person of people) assert.equal(new Set(person.done.map(({ id }) => id)).size, person.done.length);
  for (const who of room.all) { assertNoTournamentLeaks(who.ws.messages); for (const field of FIELDS) assert.ok(!JSON.stringify(who.ws.messages.filter((msg) => msg.t.startsWith('to_') && msg.t !== S2C.watch)).includes(`"${field}"`), `«${field}» no viaja`); }
}

for (const [people, guests, config = {}] of [[4, 1], [11, 2], [12, 0, { pace: 'corto' }], [25, 5]]) {
  test(`una clase de ${people}${guests ? `, ${guests} sin cuenta` : ''}${config.pace ? `, en ${config.pace}` : ''}: del primer duelo a la fiesta, y nadie se queda sin jugar`, async (t) => {
    const room = await classroom(t, { people, guests, config, scale: 0.01, play: { right: (bot) => (Number(bot.t.slice(1)) * 7 + bot.done.size) % 3 > 0 } });
    const seen = new Set();
    await until(() => { const tour = room.tour(); seen.add(tour.phase); return tour.phase === 'finished'; }, 'llega a la fiesta', 90_000);
    for (const phase of ['vs', 'duels', 'recap', 'cups', 'final', 'ceremony']) assert.ok(seen.has(phase), `pasa por «${phase}»`);
    await checkFinished(room);
    const { plan, people: all } = room.tour(), league = [...all.values()].map(({ done }) => done.filter(({ id }) => id.startsWith('r') && Number.parseInt(id.slice(1), 10) <= plan.roundsLeague).length);
    assert.ok(league.every((n) => n === league[0]), `en clasificación juegan todos lo mismo: ${league}`);
    assert.equal(league[0], plan.roundsLeague);
    assert.equal(history(room.srv).length, people - guests, 'quien no tiene cuenta no deja nada guardado');
  });
}

test('cinco amigos: sin quien enseñe, todo va solo hasta la fiesta, y se puede repetir', async (t) => {
  const room = await classroom(t, { people: 5, kind: 'friends', scale: 0.01 });
  await room.phase('finished', null, 60_000);
  await checkFinished(room);
  assert.equal(last(room.host).you.prizes !== null, true, 'quien lo creó también juega y cobra');
  await fails(room.kids[2], C2S.again, {}, 'not_host');
  assert.equal((await ask(room.host, C2S.again)).tour.phase, 'lobby');
  assert.deepEqual(last(room.kids[2]).tour.ending, null);
  await room.start();
  await room.phase('finished', null, 60_000);
  assert.deepEqual([...new Set(history(room.srv).map(({ n }) => n))], [2]);
});

test('con cuarenta: el tope, los tamaños de los mensajes y la Gran Final con la grada', async (t) => {
  const room = await classroom(t, { people: 40, scale: 0.006, config: { pace: 'corto' }, play: { right: (bot) => Number(bot.t.slice(1)) % 2 === 0 } }), extra = await room.hands.person();
  await fails(extra, C2S.join, { code: room.code }, 'room_full');
  await room.phase('final', null, 90_000);
  assert.equal(room.tour().crowd.length + room.tour().duels.flatMap(({ who }) => who).length, 40, 'en la Gran Final está todo el mundo');
  await room.phase('finished', null, 90_000);
  await checkFinished(room);
  const size = (msg) => Buffer.byteLength(JSON.stringify(msg));
  for (const who of room.all) for (const msg of who.ws.messages) {
    // lo que ha cobrado cada cual va aparte: sale una vez, al acabar
    if (msg.t === S2C.state) assert.ok(size({ ...msg, you: { ...msg.you, prizes: null } }) <= LIMITS.maxBytes[['ceremony', 'finished'].includes(msg.tour.phase) ? 'ceremony' : 'state'], `to_state en «${msg.tour.phase}» ocupa ${size(msg)}`);
    if (msg.t === S2C.people) assert.ok(size(msg) <= LIMITS.maxBytes.people, `to_people ocupa ${size(msg)}`);
    if (msg.t === S2C.pulse) assert.ok(size(msg) <= LIMITS.maxBytes.pulse, `to_pulse ocupa ${size(msg)}`);
  }
});

test('«Sesión»: dos torneos seguidos, el segundo desde cero, y cada uno se paga', async (t) => {
  const room = await classroom(t, { people: 6, scale: 0.008, config: { pace: 'sesion' } });
  assert.deepEqual(last(room.host).tour.leg, { n: 1, of: 2 });
  const first = await room.phase('finished', null, 60_000), duels = () => new Set([...first.people.values()].flatMap(({ done }) => done.map(({ id }) => id)));
  assert.equal(first.leg.n, 1);
  assert.ok(duels().size && first.used.size);
  await room.host_('leg');
  await room.host_('next');
  assert.deepEqual(last(room.host).tour.leg, { n: 2, of: 2 });
  assert.deepEqual([duels().size, first.sky.lights, first.ending], [0, 0, null], 'empieza de cero');
  await until(() => room.tour().phase === 'finished' && room.tour().leg.n === 2, 'acaba el segundo', 60_000);
  assert.deepEqual([...new Set(history(room.srv).map(({ n }) => n))], [2]);
  await fails(room.host, C2S.host, { do: 'leg' }, 'wrong_phase');
});

test('una sola pausa para todo: los relojes y todos los duelos se paran, y siguen donde estaban', async (t) => {
  const room = await classroom(t, { people: 6, play: null, scale: 0.05 }), { host, kids: [ana], srv } = room, tour = await room.phase('duels');
  await until(() => tour.duels.every(({ code }) => srv.online.rooms.get(code)?.phase === 'question'), 'todos con la pregunta delante');
  await room.host_('hush');
  assert.deepEqual([last(host).tour.paused.by, last(host).tour.phaseEndsAt], ['hush', null]);
  assert.ok(tour.duels.every(({ code }) => srv.online.rooms.get(code).paused));
  await until(() => ana.ws.messages.filter((msg) => msg.t === 'room').at(-1).room.paused, 'se ve en su duelo');
  const n = tour.duels.map((duel) => duel.n);
  await sleep(700);
  assert.deepEqual([tour.phase, tour.duels.map((duel) => duel.n)], ['duels', n], 'no se mueve nada');
  await room.host_('resume');
  assert.ok(tour.duels.every(({ code }) => !srv.online.rooms.get(code).paused));
  await room.host_('next');
  await room.phase('recap');
  await room.host_('pause');
  await sleep(600);
  assert.equal(tour.phase, 'recap');
  await room.host_('resume');
  await room.phase('duels', 2);
});

test('«Siguiente» corta lo que haya con las luces de ese momento; «Una ronda menos» quita la que aún no ha empezado', async (t) => {
  const room = await classroom(t, { people: 8, play: null, scale: 0.05 }), { host } = room, tour = await room.phase('duels'), { roundsLeague: rounds } = tour.plan;
  await room.host_('next');
  await room.phase('recap', 1);
  assert.ok(tour.duels.every(({ over, won }) => over && won.length === 1), 'cada duelo con alguien que gana');
  await room.host_('shorter');
  assert.equal(tour.plan.roundsLeague, rounds - 1);
  const next = await room.phase('duels', 2);
  assert.equal(next.step.of, rounds - 1);
  assert.equal(last(host).tour.plan.duels, rounds - 1, 'y «Cómo va» lo sabe');
  await room.host_('next');
  await room.phase('recap', 2);
  await room.host_('next');
  if (rounds - 1 === 2) await room.phase('cups');
  assert.ok(last(host).tour.step.n <= last(host).tour.step.of);
});

test('«Ir ya a la Gran Final», desde la clasificación y en un duelo: hay copas, finalistas y grada', async (t) => {
  const room = await classroom(t, { people: 9, scale: 0.02 }), tour = await room.phase('duels', 2);
  await room.host_('final');
  await room.phase('final');
  assert.ok(tour.cups.length >= 1 && tour.duels.every(({ who, cup }) => cup && who.length >= 2 && who.length <= 3));
  assert.deepEqual([...tour.crowd, ...tour.duels.flatMap(({ who }) => who)].sort(), [...tour.people.keys()].sort());
  const watching = room.kid(tour.crowd[0]);
  await until(() => last(watching).you.duel?.id === 'gf', 'la grada contesta en la misma sala');
  await room.phase('finished', null, 60_000);
  await checkFinished(room);
});

test('«Acabar ya» en cualquier momento: se paga lo jugado y se enseña el dibujo; en la presentación, sin nada jugado, también', async (t) => {
  for (const [phase, n] of [['intro', null], ['duels', 1], ['recap', 2]]) {
    const room = await classroom(t, { people: 5, scale: 0.02, start: false });
    await ask(room.host, C2S.start);
    if (phase !== 'intro') { await room.host_('next'); await room.phase(phase, n); if (phase === 'duels') await until(() => room.tour().duels.some((duel) => duel.n > 0), 'una pregunta corregida'); }
    await room.host_('end');
    const tour = await room.phase('finished', null, 30_000);
    assert.ok(tour.ending.shape && last(room.kids[0]).tour.ending.shape, `desde «${phase}» hay dibujo`);
    assert.equal(tour.duels.every(({ over }) => over), true);
    assert.equal([...room.srv.online.rooms.values()].length, 0, 'no queda ningún duelo abierto');
    assert.ok(history(room.srv).every(({ n: times }) => times === 1));
    await room.srv.close();
  }
});

test('llegar tarde: en clasificación juega desde la siguiente; con las copas en marcha, duelos de luces; en la final, con la grada', async (t) => {
  const room = await classroom(t, { people: 8, scale: 0.05 }), { hands, code } = room, tour = await room.phase('duels', 1);
  const enter = async () => { const kid = await hands.person(), got = await ask(kid, C2S.join, { code }); kid.t = got.you.id; autoplay(kid); room.kids.push(kid); room.all.push(kid); return [kid, got]; };
  const [one, got] = await enter();
  assert.deepEqual([got.you.status, got.you.duel], ['late', null]);
  await until(() => last(one).you.extra || tour.phase !== 'duels', 'tiene Cazaluces mientras espera');
  await room.phase('duels', 2);
  assert.ok(tour.duels.some(({ who }) => who.includes(one.t)), 'juega la segunda');
  await until(() => tour.step.kind === 'cup' && tour.phase === 'duels', 'las copas', 30_000);
  const [two] = await enter();
  assert.equal(tour.cups.some(({ who }) => who.includes(two.t)), false, 'ya no opta a copa');
  await room.phase('final', null, 30_000);
  assert.ok(tour.crowd.includes(two.t));
  const [three] = await enter();
  await until(() => last(three).you.duel?.id === 'gf', 'contesta con la grada');
  await room.phase('finished', null, 60_000);
  await checkFinished(room);
  assert.equal(last(three).tour.phase, 'finished');
});

test('se va quien enseña: el torneo sigue solo, espera un rato en la ceremonia, y paga', async (t) => {
  const room = await classroom(t, { people: 6, scale: 0.02 });
  await room.phase('duels', 1);
  await cut(room.host);
  const gone = Date.now();
  const tour = await room.phase('ceremony', null, 60_000);
  assert.equal(tour.host.here, false);
  await room.phase('finished', null, 60_000);
  assert.ok(Date.now() - gone >= room.srv.tournaments.timings.hostGoneMs, 'le ha esperado');
  assert.ok(tour.reportId, 'y tiene su informe');
  room.all = room.kids;
  await checkFinished(room);
});

test('se van yendo hasta quedar tres: siguen jugando y hay copa; con todos fuera, se cierra y se paga lo jugado', async (t) => {
  const room = await classroom(t, { people: 7, scale: 0.02 }), { kids, srv } = room;
  await room.phase('recap', 2);
  for (const kid of kids.slice(3)) await ask(kid, C2S.leave);
  const tour = await room.phase('duels', 3);
  assert.deepEqual(tour.duels.map(({ who }) => who.length), [3]);
  await room.phase('finished', null, 60_000);
  assert.equal(tour.ending.cups.length, 1);
  assert.equal(history(srv).length, 7, 'quien se fue cobra lo que jugó');

  const other = await classroom(t, { people: 5, scale: 0.02, srv });
  await other.phase('recap', 2);
  await Promise.all(other.all.map(cut));
  await until(() => !srv.tournaments.rooms.has(other.code), 'se cierra', 20_000);
  const ids = other.kids.map(({ id }) => id);
  assert.equal(history(srv).filter(({ id }) => ids.includes(id)).length, 5);
  assert.equal([...srv.tournaments.seats].length, tour.closed ? 0 : 4, 'nadie se queda con el sitio cogido');
});

test('a mitad de copa se van finalistas: cada copa que queda tiene un nombre', async (t) => {
  const room = await classroom(t, { people: 12, scale: 0.02 }), tour = await room.phase('cups', null, 60_000);
  const cup = tour.cups[0], gone = cup.who.slice(0, cup.who.length - 1).map(room.kid);
  for (const kid of gone) await ask(kid, C2S.leave);
  await room.phase('finished', null, 60_000);
  assert.ok(tour.ending.cups.length >= 1);
  assert.equal(new Set(tour.ending.cups.map(({ who }) => who)).size, tour.ending.cups.length);
  for (const { who, cup: id } of tour.ending.cups) assert.ok(!gone.some((kid) => kid.t === who) && CUPS.ids.includes(id));
});

test('«Tenemos hasta las…»: dice a qué hora acabaría, propone una ronda menos y, con el tiempo justo, la Gran Final; nunca lo hace sola', async (t) => {
  const room = await classroom(t, { people: 8, play: null, scale: 0.05 }), { host, kids } = room, tour = await room.phase('duels', 1), bar = () => last(host).you.host;
  assert.ok(bar().endsAt > Date.now() && bar().shorterEndsAt < bar().endsAt, 'con una ronda menos se acaba antes');
  assert.equal(bar().suggest, null);
  await fails(host, C2S.host, { do: 'until', at: Date.now() - 1000 }, 'validation');
  await room.host_('until', { at: bar().endsAt - 300 });
  assert.equal(bar().suggest, null, 'a mitad de ronda no se molesta');
  await room.host_('next');
  await room.phase('recap', 1);
  await room.host_('until', { at: bar().endsAt - 50 });
  assert.equal(bar().suggest, 'shorter', 'al acabar la ronda, sí');
  assert.equal(tour.plan.roundsLeague, 3, 'solo se propone');
  await room.host_('until', { at: Date.now() + 500 });
  await until(() => bar().suggest === 'final', 'ya no da tiempo a más');
  assert.ok(kids.every((kid) => last(kid).you.host === null), 'solo lo ve quien enseña');
  await room.host_('until', { at: null });
  assert.equal(bar().suggest, null);
});

test('si falla una pieza (los premios, las preguntas de los ratos), se anota y el torneo acaba igual', async (t) => {
  const room = await classroom(t, { people: 4, scale: 0.01, start: false }), { tournaments } = room.srv, broken = () => { throw new Error('a propósito'); };
  room.srv.ctx.log.error = () => {};
  Object.assign(tournaments.extras, { nextExtra: broken });
  tournaments.prizes.settle = broken;
  await room.start();
  const tour = await room.phase('finished', null, 60_000);
  assert.ok(tour.ending.shape);
  assert.equal(last(room.kids[0]).you.id, 't1');
});

test('sin grada en la final: quien no juega la mira, sin contestar', async (t) => {
  const room = await classroom(t, { people: 8, scale: 0.02, config: { crowd: false, surprises: false, cheers: false, fans: false } }), tour = await room.phase('final', null, 60_000), playing = tour.duels.flatMap(({ who }) => who);
  assert.deepEqual(tour.crowd, []);
  const watcher = room.kids.find(({ t: id }) => !playing.includes(id));
  assert.equal(last(watcher).you.duel, null);
  assert.ok(await until(() => last(watcher, S2C.watch), 'la ve'));
  assert.ok(await until(() => last(room.host, S2C.watch), 'y la pizarra también'));
  assert.ok(tour.results.every(({ special }) => !special), 'sin rondas sorpresa');
  await room.phase('finished', null, 60_000);
  await checkFinished(room);
});
