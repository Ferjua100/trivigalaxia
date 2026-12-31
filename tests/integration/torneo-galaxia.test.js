// Modo torneo: la Copa Galaxia, de verdad (docs/TORNEO.md §24.13, «Servidor»): cuándo se juega, los equipos, los mandos, quién entra y quién se va, las
// luces, el desempate, lo que no viaja, el reinicio, los premios y las pantallas de antes. Las reglas, en unit/torneo-galaxia.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { join } from 'node:path';
import { DEFAULT_TEST_PACKS } from '../helpers.js';
import { restartable } from '../restart-kit.js';
import { ask, classroom, fails, last, sleep, until } from '../torneo-aula.js';
import { DUEL_TIMINGS, assertNoTournamentLeaks, cut, reply } from '../torneo-kit.js';
import { EXAMPLES } from '../../public/dev/torneo-ejemplos.js';
import { C2S, LIMITS, S2C, TIMINGS, TOURNAMENT_PRIZES as PRIZES, galaxyMinutes } from '../../shared/torneo/online.js';

const MIN = 60_000, NEW = ['teams', 'galaxy'];
/** Las preguntas y las fases de la Copa no acaban solas: las lleva la prueba. */
const SLOW = { timings: { ...DUEL_TIMINGS, secondMs: 900 } }, HOLD = { teamsMs: 60_000, teamsShortMs: 60_000 };
const cupsOf = (tour) => tour.galaxy.teams.map(({ cup }) => cup), teamOf = (tour, id) => tour.galaxy.teams.find(({ lead, crew }) => lead === id || crew.includes(id));
const roomIn = (room) => [...room.srv.services.online.rooms.values()].find(({ duel, closed }) => duel?.id === 'cg' && !closed), viewIn = (room) => roomIn(room)?.duel.view;
const lastRoom = (who) => who.ws.messages.filter(({ t }) => t === 'room').at(-1), pidOf = (room, id) => Object.entries(viewIn(room).seats).find(([, one]) => one === id)?.[0];

/** Una clase en los equipos por el camino corto: «Ir ya a la Gran Final», volver a poner la Copa y «Siguiente». Nadie contesta sola. */
async function atTeams(t, { people = 12, before = null, server = SLOW, scale = 0.02, hold = HOLD, ...more } = {}) {
  const room = await classroom(t, { people, play: null, scale, server, ...more, config: { galaxy: true, pace: 'normal', difficulty: 2, ...more.config } }), hub = room.srv.services.tournaments;
  hub.setTimings(hold);
  await room.host_('final');
  assert.equal(last(room.host).you.host.galaxy, 'skip', '«Ir ya» la quita');
  await room.host_('galaxy', { on: true });
  await room.phase('vs');
  await room.host_('next');
  await room.phase('final');
  await before?.(room, room.tour());
  await room.host_('next');
  return room;
}
const atQuestions = async (t, opts) => { const room = await atTeams(t, opts); assert.equal(room.tour().phase, 'teams'); await room.host_('next'); assert.equal(room.tour().phase, 'galaxy'); return room; };
const seated = (room) => room.kids.filter((kid) => kid.ws.isOpen !== false && !kid.away);
/** Espera la pregunta y contesta: `plan(kid)`, true acierta, false falla, null en blanco. */
async function questionAt(room, index) { await until(() => { const now = roomIn(room); return now?.phase === 'question' && now.match.round.index === index; }, `la pregunta ${index}`); }
async function answer(room, index, plan) {
  await questionAt(room, index);
  const sent = [];
  for (const kid of seated(room)) {
    const right = plan(kid);
    if (right === null || right === undefined) continue;
    reply(kid, await until(() => { const seen = lastRoom(kid); return seen?.room.phase === 'question' && seen.room.round.index === index && seen; }, `a ${kid.t} le llega la ${index}`), right);
    sent.push(kid.t);
  }
  await until(() => { const now = roomIn(room); return now?.phase !== 'question' || now.match.round.index !== index || sent.every((id) => now.players.get(pidOf(room, id))?.round?.answer !== undefined); }, `llegan las respuestas de la ${index}`);
}
/** Cierra la pregunta sin esperar a quien no contesta. */
const closeQuestion = (room, index) => { const now = roomIn(room); if (now.phase === 'question' && now.match.round.index === index) { now.match.round.endsAt = 0; for (const { round: mine } of now.players.values()) if (mine) mine.deadline = 0; const { engine } = room.srv.services.online; engine.pause(now, 'host'); engine.resume(now); } return until(() => { const view = viewIn(room); return view === undefined || (index < view.questions ? view.n > index : view.ties.length > index - view.questions); }, `se corrige la ${index}`); };
const round = async (room, index, plan) => { await answer(room, index, plan); await closeQuestion(room, index); };
const isLead = (room, kid) => room.tour().galaxy.teams.some(({ lead }) => lead === kid.t);
const leave = async (kid) => { kid.ws.send({ t: C2S.leave }); await kid.ws.waitFor(S2C.left); kid.away = true; };
const comeBack = async (room, kid) => { const got = await ask(kid, C2S.join, { code: room.code, name: kid.username }); assert.equal(got.t, S2C.state, JSON.stringify(got)); kid.away = false; return got; };
const marksOf = (room) => Object.fromEntries(viewIn(room).teams.map(({ cup, marks }) => [cup, [marks.lead.join(''), marks.crew.join('')]]));

// ───────── la forma de los mensajes ─────────

const BY_ID = new Set(['seats', 'marks', 'lights', 'texts', 'how']), ANY = new Set(['events', 'wallet', 'question', 'correctAnswer', 'answer', 'arg', 'moment']);      // `you.moment` solo lleva lo que pasa: se mira aparte
/** Los mismos campos que el ejemplo, ni uno más ni uno menos; de una lista, los de cada elemento. */
function sameShape(real, example, at) {
  if (Array.isArray(example)) { if (Array.isArray(real) && example.length) real.forEach((one, i) => sameShape(one, example[Math.min(i, example.length - 1)], `${at}[${i}]`)); return; }
  if (real === null || example === null || typeof real !== 'object' || typeof example !== 'object') return;
  const key = at.split('.').at(-1);
  if (ANY.has(key) || (BY_ID.has(key) && !at.includes('teams'))) return;
  assert.deepEqual(Object.keys(real).sort(), Object.keys(example).sort(), at);
  for (const one of Object.keys(real)) sameShape(real[one], example[one], `${at}.${one}`);
}
const bare = ({ rid, ...msg }) => msg;

// ───────── entera ─────────

for (const [people, guests, config, sizes] of [[8, 1, {}, [4, 4]], [11, 2, { pace: 'corto' }, [5, 6]], [12, 1, {}, [4, 4, 4]], [19, 4, {}, [6, 6, 7]], [25, 5, { pace: 'corto' }, [8, 8, 9]], [40, 0, { pace: 'corto' }, [13, 13, 14]]]) {
  test(`${people} personas${config.pace ? `, en ${config.pace}` : ''}: equipos iguales, toda la clase juega, y nada viaja antes de tiempo`, async (t) => {
    const room = await classroom(t, { people, guests, config: { ...config, galaxy: true }, scale: 0.012, play: { right: (bot) => (Number(bot.t.slice(1)) * 7 + bot.done.size) % 5 > 1 } });
    const tour = await room.phase('teams', null, 90_000), teams = structuredClone(tour.galaxy.teams), sky = tour.sky.lights, everyone = teams.flatMap(({ lead, crew }) => [lead, ...crew]);
    assert.deepEqual(teams.map(({ crew }) => crew.length + 1).sort((a, b) => a - b), sizes);
    assert.deepEqual([new Set(everyone).size, everyone.length], [people, people], 'nadie en dos equipos, y nadie sin equipo');
    assert.deepEqual(cupsOf(tour), cupsOf(tour).toSorted());
    for (const { cup, lead, instead } of teams) assert.deepEqual([tour.finals.find((one) => one.cup === cup).won, instead], [[lead], null], 'lo lleva quien ha ganado la copa');
    await room.phase('finished', null, 90_000);
    await until(() => room.kids.every((kid) => last(kid).you.prizes), 'todos ven lo suyo');
    const { ending } = tour, { galaxy } = ending, seats = teams.map(({ lead }) => lead);
    for (const who of room.all) {
      const { messages } = who.ws, states = messages.filter((msg) => msg.t === S2C.state), first = messages.findIndex((msg) => msg.t === S2C.state && NEW.includes(msg.tour.phase));
      assertNoTournamentLeaks(messages);
      assert.ok(!/"rule":"galaxy"|"teams"|"cg"/.test(JSON.stringify(messages.slice(0, first))), 'nada de los equipos antes de `teams`');
      const phases = states.map(({ tour: one }) => one.phase).filter((phase, i, all) => phase !== all[i - 1]);
      assert.deepEqual(phases.slice(phases.lastIndexOf('final')), ['final', 'teams', 'galaxy', 'ceremony', 'finished']);
      const scenes = states.map(({ tour: one }) => one.scene).filter(Boolean).filter(({ i }, at, all) => i !== all[at - 1]?.i);
      assert.deepEqual(scenes.map(({ id }) => id).filter((id, i, all) => id !== all[i - 1]), ['telon', 'cielo', 'copa', 'galaxia', 'momentos', ...(config.pace ? [] : ['aplauso'])]);
      assert.deepEqual(scenes.filter(({ id }) => id === 'copa').map(({ page }) => page), teams.map((_, i) => i));
      for (const { tour: one, you } of states) {
        assert.equal(Boolean(one.galaxy), NEW.includes(one.phase));
        if (NEW.includes(one.phase)) { assert.deepEqual([one.duels, one.cups, one.sky.lights], [[], null, sky], 'el total del cielo no se mueve mientras se juega'); assert.notEqual(you.status, 'late'); }
        if (one.ending) assert.equal(Boolean(one.ending.galaxy), one.phase === 'finished' || ['galaxia', 'momentos', 'aplauso'].includes(one.scene.id), 'quién la gana, en su escena');
        assert.ok(!you.done.some(({ id }) => id === 'cg'), 'no es un duelo');
      }
      const from = messages.findIndex((msg) => msg.t === S2C.state && msg.tour.phase === 'galaxy'), to = messages.findIndex((msg) => msg.t === S2C.state && msg.tour.phase === 'ceremony'), during = messages.slice(from, to);
      assert.deepEqual(during.filter(({ t: type }) => [S2C.pulse, S2C.moment, S2C.cheers].includes(type)), []);
      const lead = new Set(during.filter(({ t: type }) => type === 'room').flatMap(({ room: one }) => one.duel.teams.map((team) => team.lead)));
      for (const { playerId } of during.filter(({ t: type }) => type === 'answered')) assert.ok(who === room.host || lead.has(playerId), 'quién ha contestado, solo de quien lleva un equipo');
      const size = (msg) => Buffer.byteLength(JSON.stringify(msg));
      assert.ok(Math.max(...states.filter(({ tour: one }) => NEW.includes(one.phase)).map(size)) <= LIMITS.maxBytes.state && Math.max(...states.filter(({ tour: one }) => ['ceremony', 'finished'].includes(one.phase)).map((msg) => size({ ...msg, you: { ...msg.you, prizes: null } }))) <= LIMITS.maxBytes.galaxy, 'los tamaños');
    }
    assert.ok(seats.includes(galaxy.lead));
    assert.deepEqual([galaxy.cup, galaxy.who], [teamOf(tour, galaxy.lead).cup, teamOf(tour, galaxy.lead).crew]);
    assert.equal(ending.cups.length, teams.length, 'las copas, como siempre');
    for (const kid of room.kids) {
      const { prizes } = last(kid).you, mine = [galaxy.lead, ...galaxy.who].includes(kid.t);
      if (mine) assert.deepEqual(prizes.galaxy, { lead: kid.t === galaxy.lead, coins: kid.guest ? 0 : PRIZES.galaxyCoins, reason: kid.guest ? 'guest' : null }); else assert.equal(prizes.galaxy, undefined);
    }
    assert.equal(last(room.host).you.host.galaxy, undefined);
    const rows = room.srv.db.prepare('SELECT galaxy, galaxy_paid AS paid FROM tournament_players').all();
    assert.deepEqual([rows.filter((row) => row.galaxy === 2).length, rows.filter((row) => row.galaxy === 1).length], [room.kid(galaxy.lead).guest ? 0 : 1, galaxy.who.filter((id) => !room.kid(id).guest).length]);
  });
}

test('cada mensaje de verdad tiene los mismos campos que su ejemplo', async (t) => {
  const room = await classroom(t, { people: 12, config: { galaxy: true }, scale: 0.02, play: { right: () => true } }), seen = new Set();
  await room.phase('finished', null, 90_000);
  await until(() => room.kids.every((kid) => last(kid).you.prizes), 'todos ven lo suyo');
  const { rooms, watch, bar, states } = EXAMPLES.galaxy, tour = room.tour();
  const check = (name, real, example) => { seen.add(name); sameShape(bare(real), bare(example), name); };
  for (const who of room.all) {
    const role = who === room.host ? 'host' : null;
    for (const msg of who.ws.messages) {
      if (msg.t === S2C.state && NEW.includes(msg.tour.phase)) check(`${role ?? 'player'} ${msg.tour.phase}`, msg, EXAMPLES[role ?? 'player'][msg.tour.phase]);
      if (msg.t === S2C.state && msg.tour.scene?.id === 'galaxia' && role) check('host galaxia', msg, { ...EXAMPLES.host.ceremony, tour: { ...EXAMPLES.host.ceremony.tour, config: { ...EXAMPLES.host.ceremony.tour.config, galaxy: true }, ending: { ...EXAMPLES.host.ceremony.tour.ending, galaxy: states.ceremony.tour.ending.galaxy } } });
      if (msg.t === S2C.state && role && ['lobby', 'recap'].includes(msg.tour.phase)) check(`barra ${msg.tour.phase}`, msg, msg.tour.phase === 'lobby' ? states.lobby : bar.on);
      if (msg.t === S2C.state && !role && msg.tour.phase === 'finished' && msg.you.prizes) check(msg.you.prizes.galaxy ? 'premios del equipo' : 'premios', msg, msg.you.prizes.galaxy ? (msg.you.prizes.galaxy.lead ? states.lead : states.crew) : { ...states.crew, you: { ...states.crew.you, prizes: (({ galaxy: _none, ...rest }) => rest)(states.crew.you.prizes) } });
      if (msg.t === S2C.watch && msg.room.duel.id === 'cg') check(`pizarra ${msg.room.phase}`, msg, msg.room.phase === 'reveal' ? watch : { ...watch, room: { ...watch.room, round: msg.room.round && rooms.crew.room.round } });
      if (msg.t === 'room' && msg.room.duel.id === 'cg') { const { phase, duel } = msg.room, lead = duel.teams.some((team) => team.lead === msg.you.id); assert.deepEqual(msg.you.moment, ['reveal', 'scoreboard'].includes(phase) ? { calma: true } : {}, `${phase}: aciertan todos, y su rueda dice lo mismo que si no`); check(`sala ${phase}`, msg, phase === 'countdown' ? rooms.countdown : phase === 'reveal' ? rooms.reveal : phase === 'finished' ? rooms.over : duel.tie ? (lead ? rooms.tie : rooms['tie-watch']) : lead ? rooms.lead : rooms.crew); }
    }
  }
  for (const name of ['player teams', 'player galaxy', 'host teams', 'host galaxy', 'host galaxia', 'barra lobby', 'barra recap', 'premios', 'premios del equipo', 'sala countdown', 'sala question', 'sala reveal', 'sala finished', 'pizarra question', 'pizarra reveal', 'pizarra finished']) assert.ok(seen.has(name), `se ha visto «${name}»: ${[...seen]}`);
  assert.ok(tour.galaxy.won);
});

test('con la opción apagada no hay nada de ella en ningún mensaje, ni preguntas de más', async (t) => {
  const room = await classroom(t, { people: 12, scale: 0.012 });
  await fails(room.host, C2S.host, { do: 'galaxy', on: true }, 'wrong_phase');
  const tour = await room.phase('finished', null, 90_000);
  for (const who of room.all) assert.ok(!/galax|"teams"|"cg"/.test(JSON.stringify(who.ws.messages.filter(({ t: type }) => type.startsWith('to_') || type === 'room')).replaceAll('"galaxia"', '')), 'ni una clave nueva');
  assert.deepEqual([tour.galaxy, tour.finals, tour.noGalaxy, tour.config.galaxy], [null, null, null, undefined]);
});

// ───────── cuándo se juega (§24.2) ─────────

const barOf = (room) => last(room.host).you.host.galaxy;
/** No se ha jugado: a la ceremonia de siempre, y la razón, solo al profe. */
function assertNotPlayed(room, why, cups) {
  const tour = room.tour();
  assert.equal(tour.phase, 'ceremony');
  assert.deepEqual([barOf(room), tour.scenes.list.includes('galaxia'), tour.ending.cups.length], [why, false, cups]);
  for (const kid of room.kids) assert.ok(!/"galaxy"|"teams"/.test(JSON.stringify(kid.ws.messages.filter(({ t: type }) => type === S2C.state).map(({ tour: one, you }) => [{ ...one, config: null }, you]))), 'a la clase no se le dice nada');
}
test('con tres copas, once personas no llegan y doce sí', async (t) => {
  const room = await atTeams(t, { people: 12, hold: { ...HOLD, ceremony: { short: { telon: 60_000 } } }, before: async (one, tour) => { await leave(one.kids.find(({ t: id }) => !tour.duels.some(({ who }) => who.includes(id)))); await until(() => barOf(one) === 'people' || (one.host.ws.send({ t: C2S.session }), false) || (last(one.host), one.srv.services.tournaments.flow.galaxyNow(tour) === 'people'), 'la barra'); } });
  assertNotPlayed(room, 'people', 3);
  assert.equal((await atTeams(t, { people: 12 })).tour().phase, 'teams');
});
test('menos de ocho, dos copas con una sola a la que llevar, y la que quita el profe', async (t) => {
  const few = await classroom(t, { people: 7, play: null, start: false, config: { galaxy: true } });
  await until(() => barOf(few) === 'people', 'la barra de la espera');
  const hold = { ...HOLD, ceremony: { short: { telon: 60_000 } } };
  const lost = await atTeams(t, { people: 10, hold, before: async (one, tour) => { for (const id of tour.duels[1].who) await leave(one.kid(id)); } });
  assertNotPlayed(lost, 'cups', 2);
  const off = await atTeams(t, { people: 8, hold, before: async (one) => { await one.host_('galaxy', { on: false }); assert.equal(barOf(one), 'skip'); await one.host_('galaxy', { on: true }); assert.equal(barOf(one), 'on'); await one.host_('galaxy', { on: false }); } });
  assertNotPlayed(off, 'skip', 2);
  await fails(off.host, C2S.host, { do: 'galaxy', on: true }, 'wrong_phase');
});
test('con hora de acabar: cuenta la Copa y la ceremonia entera, por sus relojes', async (t) => {
  const { short } = TIMINGS.ceremony, scale = 0.02, need = galaxyMinutes({ questions: 5, difficulty: 2, short: true }) * MIN + short.telon + short.cielo + 3 * short.copa + 2 * short.seis;
  for (const [spare, phase] of [[4_000, 'teams'], [-4_000, 'ceremony']]) {
    const room = await atTeams(t, { people: 12, scale, hold: { teamsShortMs: 60_000 }, before: (one, tour) => { tour.config.until = Date.now() + (need + spare) * scale; } });
    assert.equal(room.tour().phase, phase, `${spare / 1000} s`);
    if (phase === 'ceremony') assert.equal(barOf(room), 'time');
  }
});
test('por la Copa no se pierde ninguna ronda ni se propone quitarla: es lo primero que se cae', async (t) => {
  const plans = [];
  for (const galaxy of [true, false]) {
    const room = await classroom(t, { people: 12, play: null, start: false, scale: 1, config: { until: Date.now() + 18 * MIN, ...(galaxy && { galaxy }) } });
    await ask(room.host, C2S.config, { config: { surprises: true } });                                  // sin la Copa, la espera solo se vuelve a contar al cambiar algo
    plans.push([room.tour().forecast.plan, room.tour().minutes]);
    if (!galaxy) continue;
    await until(() => barOf(room) === 'time', 'la barra de la espera');
    await ask(room.host, C2S.config, { config: { until: null } });
    assert.deepEqual([barOf(room), last(room.host).tour.minutes - plans[0][1]], ['on', 3], 'los minutos la cuentan solo si se va a jugar');
  }
  assert.deepEqual(plans[0], plans[1]);
  const room = await classroom(t, { people: 12, play: null, scale: 0.05, server: SLOW, config: { galaxy: true } }), { flow } = room.srv.services.tournaments, tour = await room.phase('duels');
  await room.host_('next');
  await room.phase('recap');
  const now = flow.budget(tour, false).endsAt;
  assert.ok(flow.budget(tour).endsAt - now > 2 * MIN * 0.05, 'la hora de acabar la cuenta');
  tour.config.until = now + MIN * 0.05;
  assert.deepEqual([flow.galaxyNow(tour), flow.budget(tour).endsAt - now < 50], ['time', true]);
  tour.suggest = null;
  assert.equal((await room.host_('hush')).you.host.suggest, null);
});
test('«Sesión»: al acabar la segunda parte', async (t) => {
  const room = await classroom(t, { people: 8, config: { pace: 'sesion', galaxy: true }, scale: 0.008, start: false, play: {} });
  assert.equal(barOf(room), 'part');
  await room.start();
  await fails(room.host, C2S.host, { do: 'galaxy', on: false }, 'wrong_phase');
  await until(() => room.tour().phase === 'ceremony' && barOf(room) === 'part', 'la ceremonia de la primera, con la razón', 60_000);
  await room.phase('finished', null, 60_000);
  assert.equal(room.tour().galaxy, null);
  await room.host_('leg');
  await room.phase('teams', null, 60_000);
  await room.phase('finished', null, 60_000);
  assert.ok(room.tour().ending.galaxy);
});

// ───────── los mandos ─────────

test('los mandos en los equipos y en las preguntas; «Siguiente» sin ninguna pregunta cerrada no se la da a nadie', async (t) => {
  const room = await atTeams(t, { people: 12, hold: { ...HOLD, ceremony: { short: { telon: 60_000 } } } }), { host } = room, message = async (data) => (await fails(host, C2S.host, data, 'wrong_phase')).message;
  for (const phase of NEW) {
    assert.equal(room.tour().phase, phase);
    assert.equal(barOf(room), undefined);
    assert.equal(await message({ do: 'galaxy', on: false }), 'Eso ya no se puede cambiar.');
    for (const what of ['shorter', 'final', 'resume']) await message({ do: what });
    await room.host_('hush');
    assert.equal(last(host).tour.paused.by, 'hush');
    await room.host_('resume');
    await room.host_('next');
  }
  assertCupsOnly(room);
});
/** Ceremonia sin Copa Galaxia, con las copas ya ganadas en su sitio. */
function assertCupsOnly(room) {
  const tour = room.tour();
  assert.equal(tour.phase, 'ceremony');
  assert.deepEqual([barOf(room), tour.ending.galaxy, tour.scenes.list], ['skip', undefined, ['telon', 'cielo', 'copa', 'copa', 'copa']]);
  assert.deepEqual(tour.ending.cups.map(({ who }) => who).sort(), tour.finals.map(({ won }) => won[0]).sort());
}
test('«Siguiente» con una pregunta cerrada: gana quien lleve más luces; «Acabar ya», nadie, y lo contestado cuenta', async (t) => {
  const hold = { ...HOLD, ceremony: { short: { telon: 60_000 } } }, one = await atQuestions(t, { people: 12, hold }), [first] = one.tour().galaxy.teams;
  await round(one, 0, (kid) => !isLead(one, kid) || kid.t === first.lead);
  assert.deepEqual(marksOf(one)[first.cup], ['1', '1']);
  await one.host_('next');
  assert.deepEqual([one.tour().phase, one.tour().ending.galaxy.lead, one.tour().scenes.list.at(-1)], ['ceremony', first.lead, 'galaxia']);
  assert.equal(barOf(one), undefined);
  for (const wait of [0, 1]) {
    const end = wait ? await atQuestions(t, { people: 12, hold }) : await atTeams(t, { people: 12, hold });
    if (wait) await round(end, 0, () => true);
    await end.host_('end');
    assertCupsOnly(end);
    if (wait) { const prizes = [...end.tour().prizes.values()]; assert.ok(prizes.every(({ coins, galaxy }) => coins === 1 && galaxy === undefined), JSON.stringify(prizes.map(({ coins }) => coins))); }
  }
});
test('las cuatro respuestas de «Quitar o poner»', async (t) => {
  const room = await classroom(t, { people: 8, play: null, start: false, config: { galaxy: true } });
  assert.match((await fails(room.host, C2S.host, { do: 'galaxy', on: false }, 'wrong_phase')).message, /Cambiar el torneo/);
  await fails(room.host, C2S.host, { do: 'galaxy' }, 'validation');
  await ask(room.host, C2S.config, { config: { galaxy: false } });
  assert.match((await fails(room.host, C2S.host, { do: 'galaxy', on: false }, 'wrong_phase')).message, /no lleva Copa Galaxia/);
  await room.start();
  assert.match((await fails(room.host, C2S.host, { do: 'galaxy', on: true }, 'wrong_phase')).message, /no lleva Copa Galaxia/);
});

// ───────── quién lleva, quién entra y quién se va (§24.9) ─────────

test('quien ganó una copa se va antes: lo lleva otra persona de su final; si vuelve en los equipos, lo vuelve a llevar', async (t) => {
  let gone;
  const room = await atTeams(t, { people: 13, hold: { ...HOLD, afterDuelsMs: 60_000 }, before: async (one, tour) => {
    one.srv.services.tournaments.duels.closeAll(tour);                    // la final ya ha acabado y aún no se ha pasado a los equipos
    const [mine] = tour.duels, [won] = mine.won;
    gone = { kid: one.kid(won), cup: mine.cup, rival: mine.who.find((id) => id !== won) };
    await leave(gone.kid);
  } });
  const tour = room.tour(), team = tour.galaxy.teams.find(({ cup }) => cup === gone.cup);
  assert.deepEqual([team.lead, team.instead, tour.phase], [gone.rival, gone.kid.t, 'teams']);
  await comeBack(room, gone.kid);
  assert.deepEqual([team.lead, team.instead, team.crew.includes(gone.rival)], [gone.kid.t, null, true]);
  await until(() => last(room.kids[5]).tour.galaxy.teams.find(({ cup }) => cup === gone.cup).lead === gone.kid.t, 'se dice a todo el mundo');
});
test('en los equipos: entra gente en el que tenga menos, quien se va sale de la lista y al volver sigue en el suyo', async (t) => {
  const room = await atTeams(t, { people: 13 }), tour = room.tour(), late = await room.hands.guest('Nebulosa'), least = Math.min(...tour.galaxy.teams.map(({ crew }) => crew.length));
  const got = await ask(late, C2S.join, { code: room.code, name: 'Nebulosa' }); late.t = got.you.id;
  assert.deepEqual([got.you.status, got.you.duel], ['ready', null]);
  assert.equal(teamOf(tour, late.t).crew.length, least + 1);
  await until(() => last(room.kids[0]).tour.galaxy.teams.some(({ who }) => who.includes(late.t)), 'se dice');
  const kid = room.kid(tour.galaxy.teams[0].crew[0]), { cup } = teamOf(tour, kid.t);
  await leave(kid);
  await until(() => !last(room.host).tour.galaxy.teams.some(({ who }) => who.includes(kid.t)), 'sale de la lista');
  await comeBack(room, kid);
  assert.equal(teamOf(tour, kid.t).cup, cup);
  await until(() => last(room.host).tour.galaxy.teams.some(({ who }) => who.includes(kid.t)), 'y vuelve');
  // quien lo lleva se va: el equipo sigue con su nombre
  const lead = room.kid(tour.galaxy.teams[1].lead);
  await leave(lead);
  await sleep(60);
  assert.equal(last(room.host).tour.galaxy.teams[1].lead, lead.t);
  room.kids.push(late);
  await room.host_('next');
  await round(room, 0, () => true);
  const view = viewIn(room), pid = view.teams[1].lead, seen = lastRoom(room.kids.find((one) => !one.away)).room;
  assert.deepEqual([view.seats[pid], seen.duel.away, seen.duel.waiting], [lead.t, [pid], [pid]], 'tiene su sitio, sin nadie, y su luz va con la del equipo');
  assert.equal(seen.players.find(({ id }) => id === pid).name, lead.username);
  assert.deepEqual(marksOf(room)[view.teams[1].cup], ['1', '1']);
  assert.equal(tour.duels[0].who.includes(lead.t), false);
  // vuelve a mitad: con otro sitio, sus luces y su equipo
  await questionAt(room, 1);
  await comeBack(room, lead);
  const now = pidOf(room, lead.t);
  assert.ok(now !== pid && viewIn(room).teams[1].lead === now);
  assert.deepEqual(Object.values(viewIn(room).seats).filter((id) => id === lead.t).length, 1);
  await until(() => last(room.host).tour.galaxy && Object.keys(last(room.kids.find((one) => !one.away && one !== lead)).you.duel.seats).includes(now), 'a todos les llega su sitio nuevo');
  assert.equal(lastRoom(lead).room.duel.team, tour.galaxy.teams[1].cup);
  await round(room, 1, (one) => (one === lead ? null : true));
  assert.deepEqual(marksOf(room)[view.teams[1].cup], ['11', '11'], 'esa no era suya');
  await round(room, 2, (one) => one !== lead);
  assert.deepEqual(marksOf(room)[view.teams[1].cup], ['110', '111'], 'y esta sí');
  for (const who of [...room.all, late]) assertNoTournamentLeaks(who.ws.messages);
});
test('quien llega a mitad contesta desde la siguiente; en la última y en el desempate, mira', async (t) => {
  const room = await atQuestions(t, { people: 12 }), tour = room.tour();
  const enter = async (name) => { const kid = await room.hands.guest(name), got = await ask(kid, C2S.join, { code: room.code, name }); kid.t = got.you.id; room.kids.push(kid); return [kid, last(kid)]; };
  await questionAt(room, 0);
  const [one, seen] = await enter('Pulsar');
  assert.deepEqual([seen.you.status, seen.you.duel.id, seen.you.duel.met], ['duel', 'cg', false]);
  assert.deepEqual(new Set(Object.values(seen.you.duel.seats)), new Set([...tour.galaxy.teams.map(({ lead }) => lead), one.t]), 'los sitios de quienes llevan equipo y el suyo');
  assert.equal(lastRoom(one).you.deadline, null);
  await round(room, 0, (kid) => (kid === one ? null : true));
  assert.ok(Object.values(marksOf(room)).every(([lead, crew]) => lead === '1' && crew === '1'));
  for (const i of [1, 2, 3]) await round(room, i, () => true);
  assert.equal(viewIn(room).marks[pidOf(room, one.t)].join(''), '0111');
  await questionAt(room, 4);
  const [two, after] = await enter('Quark');
  assert.deepEqual([after.you.status, after.you.duel, two.ws.messages.some(({ t: type }) => type === S2C.watch)], ['crowd', null, true]);
  assert.ok(teamOf(tour, two.t), 'con su equipo');
  two.away = true;
  await round(room, 4, () => true);
  await questionAt(room, 5);
  const [three, tie] = await enter('Meteoro');
  three.away = true;
  assert.deepEqual([tie.you.status, tie.you.duel, last(three, S2C.watch).room.duel.tie.n], ['crowd', null, 1]);
  for (const who of room.all) assertNoTournamentLeaks(who.ws.messages);
});
test('el profe saca a gente: en los equipos, en las preguntas y en el desempate, y su nombre no sigue en la pizarra', async (t) => {
  const room = await atTeams(t, { people: 19 }), tour = room.tour(), kick = async (id) => { const kid = room.kid(id); await room.host_('kick', { who: id }); kid.away = true; await sleep(80); return kid; };
  const nowhere = (kid) => { assert.ok(!JSON.stringify(last(room.host).tour.galaxy).includes(`"${kid.t}"`), 'ni en los equipos'); const seen = last(room.host, S2C.watch)?.room; assert.ok(seen?.duel.id !== 'cg' || !JSON.stringify(seen.players).includes(kid.username), 'ni en la pizarra'); for (const one of room.kids) if (!one.away && last(one).you.duel) assert.ok(!Object.values(last(one).you.duel.seats).includes(kid.t)); };
  const [first, second, third] = tour.galaxy.teams;
  let old = first.lead, crew = [...first.crew], kid = await kick(old);
  assert.ok(crew.includes(first.lead) && !first.crew.includes(first.lead) && !first.crew.includes(old));
  assert.equal(first.instead, null);
  nowhere(kid);
  await room.host_('next');
  await round(room, 0, () => true);
  await questionAt(room, 1);
  old = second.lead; crew = [...second.crew];
  const marks = marksOf(room), ms = viewIn(room).ms[pidOf(room, old)];
  kid = await kick(old);
  assert.ok(crew.includes(second.lead));
  assert.deepEqual([marksOf(room), viewIn(room).ms[pidOf(room, second.lead)], viewIn(room).teams[1].crew.length], [marks, ms, crew.length - 1], 'las luces y el tiempo se quedan');
  nowhere(kid);
  // y a alguien del resto, que ya no cuenta ni en esta
  const other = third.crew[0];
  await kick(other);
  assert.ok(!third.crew.includes(other) && !viewIn(room).teams[2].crew.includes(pidOf(room, other)));
  for (const i of [1, 2, 3, 4]) await round(room, i, () => true);
  await questionAt(room, 5);
  old = third.lead;
  assert.equal(viewIn(room).tie.who.length, 3);
  kid = await kick(old);
  const pid = pidOf(room, third.lead);
  assert.ok(viewIn(room).tie.who.includes(pid) && third.lead !== old);
  nowhere(kid);
  room.kid(third.lead).ws.send({ t: 'answer', index: 5, answer: 0 });
  assert.equal((await room.kid(third.lead).ws.waitFor('error')).code, 'wrong_phase', 'esa ya no la contesta nadie de su equipo');
  reply(room.kid(first.lead), lastRoom(room.kid(first.lead)), true); reply(room.kid(second.lead), lastRoom(room.kid(second.lead)), false);
  await until(() => tour.galaxy.won, 'se decide');
  assert.equal(tour.galaxy.won, first.lead);
  await room.phase('finished', null, 20_000);
  assert.ok(![...tour.ending.galaxy.who, tour.ending.galaxy.lead].some((id) => tour.people.get(id).kicked));
  for (const who of room.all) assertNoTournamentLeaks(who.ws.messages);
});
test('sin nadie a quien pasárselo, el equipo sigue con quien lo llevaba', async (t) => {
  const room = await atTeams(t, { people: 12 }), team = room.tour().galaxy.teams[0], { lead } = team;
  for (const id of team.crew) await leave(room.kid(id));
  await room.host_('kick', { who: lead });
  room.kid(lead).away = true;
  assert.equal(team.lead, lead);
  await room.host_('next');
  await round(room, 0, () => true);
  assert.equal(viewIn(room).seats[viewIn(room).teams[0].lead], lead);
});

// ───────── quién cuenta (§24.4) ─────────

test('quien se cae sin contestar tiene esa en blanco y después no cuenta hasta que vuelve; si vuelve a tiempo, le vale; «Salir» no lo esquiva', async (t) => {
  const room = await atQuestions(t, { people: 19 }), tour = room.tour(), [a, b, c] = tour.galaxy.teams, lead = room.kid(a.lead);
  await questionAt(room, 0);
  await cut(lead); lead.away = true;
  await until(() => roomIn(room).players.get('p1').connected === false, 'se ha caído');
  await until(() => lastRoom(room.kid(b.lead)).room.duel.away.length, 'se dice');
  assert.deepEqual([lastRoom(room.kid(b.lead)).room.duel.away, lastRoom(room.kid(b.lead)).room.duel.waiting], [['p1'], []], 'esa aún le cuenta');
  await round(room, 0, () => true);
  assert.deepEqual(marksOf(room)[a.cup], ['0', '1']);
  assert.deepEqual([lastRoom(room.kid(b.lead)).room.duel.away, lastRoom(room.kid(b.lead)).room.duel.waiting], [['p1'], ['p1']]);
  await round(room, 1, () => true);
  assert.deepEqual(marksOf(room)[a.cup], ['01', '11'], 'su luz va con la del equipo');
  await questionAt(room, 2);
  await room.back(lead); lead.away = false;
  await round(room, 2, (kid) => (kid === lead ? false : true));
  assert.deepEqual(marksOf(room)[a.cup], ['010', '111'], 'ha vuelto a tiempo: contesta esa misma');
  assert.deepEqual(lastRoom(room.kid(b.lead)).room.duel.waiting, []);
  // «Salir» y volver a entrar en la misma pregunta: en blanco
  const mate = room.kid(b.lead);
  await questionAt(room, 3);
  await leave(mate); await comeBack(room, mate);
  await round(room, 3, (kid) => (kid === mate ? null : true));
  assert.deepEqual(marksOf(room)[b.cup], ['1110', '1111']);
  // tres del mismo equipo en blanco y tres que aciertan: la mitad, y se enciende; con cuatro en blanco, no
  const half = new Set(c.crew.slice(0, Math.floor(c.crew.length / 2) + 1));
  await round(room, 4, (kid) => (half.has(kid.t) ? null : true));
  assert.equal(marksOf(room)[c.cup][1], '11110');
  for (const who of room.all) assertNoTournamentLeaks(who.ws.messages);
});

test('dos seguidas en blanco y sin tocar nada: su luz va con la del equipo hasta que contesta una', async (t) => {
  const room = await atQuestions(t, { people: 12 }), [a, b] = room.tour().galaxy.teams, seen = () => lastRoom(room.kid(b.lead)).room.duel;
  for (const [i, waiting, lead] of [[0, [], '0'], [1, ['p1'], '00'], [2, ['p1'], '001']]) {
    await round(room, i, (kid) => (kid.t === a.lead ? null : true));
    await until(() => seen().teams[0].marks.lead.length === i + 1, 'se corrige');
    assert.deepEqual([seen().waiting, seen().away, marksOf(room)[a.cup][0]], [waiting, [], lead], `la ${i + 1}`);
  }
  // A quien no se espera se le puede cerrar la pregunta si contesta después que el resto: aquí contesta en primer lugar
  await answer(room, 3, (kid) => (kid.t === a.lead ? false : null));
  await round(room, 3, (kid) => (kid.t === a.lead ? null : true));
  await until(() => seen().teams[0].marks.lead.length === 4, 'se corrige');
  assert.deepEqual([seen().waiting, marksOf(room)[a.cup][0]], [[], '0010']);
});

// ───────── el desempate (§24.5) ─────────

test('en el desempate se va quien lleva un equipo: no la acierta; y con todos fuera no se pregunta otra', async (t) => {
  for (const all of [false, true]) {
    const room = await atQuestions(t, { people: 12 }), tour = room.tour(), [a, b, c] = tour.galaxy.teams;
    for (let i = 0; i < 5; i++) await round(room, i, () => true);
    await questionAt(room, 5);
    for (const { lead } of all ? [a, b, c] : [a]) await leave(room.kid(lead));
    if (!all) for (const [{ lead }, right] of [[b, false], [c, true]]) reply(room.kid(lead), lastRoom(room.kid(lead)), right);
    await until(() => tour.galaxy.won, 'se decide');
    if (!all) assert.equal(tour.galaxy.won, c.lead);
    await room.phase('finished', null, 20_000);
    assert.equal(tour.ending.galaxy.lead, tour.galaxy.won);
    assert.equal(tour.ending.cups.length, 3, 'las copas, en su sitio');
    assert.equal(tour.results.find(({ id }) => id === 'cg').ties?.length ?? 1, 1, 'una sola');
  }
});

test('en el desempate solo contestan quienes llevan esos equipos; a los demás no se les apunta nada', async (t) => {
  const room = await atQuestions(t, { people: 12 }), tour = room.tour(), { activity } = room.srv.services, noted = [], record = activity.recordAnswer.bind(activity), [a, b, c] = tour.galaxy.teams;
  activity.recordAnswer = (line) => { noted.push(line); return record(line); };
  for (let i = 0; i < 5; i++) await round(room, i, (kid) => (kid.t === c.lead ? false : true));
  await questionAt(room, 5);
  const q = roomIn(room).match.round.q.id, mate = room.kid(a.crew[0]), seen = await until(() => lastRoom(mate).room.round?.index === 5 && lastRoom(mate), 'la ve');
  assert.deepEqual([seen.you.deadline, seen.you.answered, seen.room.duel.tie], [null, false, { n: 1, who: ['p1', 'p2'] }]);
  mate.ws.send({ t: 'answer', index: 5, answer: 0 });
  assert.equal((await mate.ws.waitFor('error')).code, 'wrong_phase');
  assert.equal(lastRoom(room.kid(c.lead)).you.deadline, null, 'ni quien lleva otro equipo');
  await cut(room.kid(a.crew[1])); room.kid(a.crew[1]).away = true;                  // caerse y volver no se la da
  await room.back(room.kid(a.crew[1]));
  assert.equal((await until(() => lastRoom(room.kid(a.crew[1])), 'vuelve')).you.deadline, null);
  const at = Date.now();
  reply(room.kid(a.lead), lastRoom(room.kid(a.lead)), false); reply(room.kid(b.lead), lastRoom(room.kid(b.lead)), true);
  await until(() => tour.galaxy.won, 'se decide');
  assert.ok(Date.now() - at < 3000, 'se cierra al contestar las dos');
  assert.equal(tour.galaxy.won, b.lead);
  assert.deepEqual(noted.filter(({ questionId }) => questionId === q).map(({ userId }) => userId).sort(), [room.kid(a.lead).id, room.kid(b.lead).id].sort());
  const entry = tour.entries.get(q);
  assert.deepEqual([entry.given.length, entry.blank, entry.correct], [2, 0, 1], 'en el informe, igual');
  await until(() => lastRoom(mate).room.phase === 'finished', 'acaba');
  assert.deepEqual(lastRoom(mate).room.duel.won, ['p2']);
  await room.phase('finished', null, 20_000);
  assert.equal(tour.ending.galaxy.lead, b.lead);
  for (const who of room.all) assertNoTournamentLeaks(who.ws.messages);
});

// ───────── el reinicio (§24.9) ─────────

const saveable = (t, scale = 0.02) => restartable(t, { packs: DEFAULT_TEST_PACKS, timings: { ...DUEL_TIMINGS, secondMs: 300 }, beforeListen: (created) => created.services.tournaments.setTimings({ scale, ...HOLD }) });
async function resumeAll(room) {
  for (const who of room.all) { await room.back(who); who.away = false; }
  await until(() => last(room.host)?.tour.restart?.back === room.kids.length, 'han vuelto');
  await room.host_('resume');
}
for (const where of ['teams', 'countdown', 'question', 'reveal', 'tie']) {
  test(`actualizar el servidor en «${where}»: sigue donde estaba, con sus equipos, y acaba`, async (t) => {
    const game = await saveable(t), room = await atTeams(t, { game, people: 12 }), before = structuredClone(room.tour().galaxy.teams);
    let index = 0;
    if (where !== 'teams') await room.host_('next');
    if (['reveal', 'question'].includes(where)) { await round(room, 0, (kid) => kid.t !== before[0].lead); index = 1; }
    if (where === 'question') { await questionAt(room, 1); reply(room.kid(before[1].lead), await until(() => lastRoom(room.kid(before[1].lead)).room.round?.index === 1 && lastRoom(room.kid(before[1].lead)), 'le llega'), true); await until(() => roomIn(room).players.get('p2').round.answer !== undefined, 'contestada'); }
    if (where === 'tie') { for (let i = 0; i < 5; i++) await round(room, i, () => true); await questionAt(room, 5); index = 5; }
    const view = where === 'teams' ? null : structuredClone(viewIn(room));
    await room.restart();
    room.srv.services.tournaments.setTimings(HOLD);
    const tour = room.tour();
    assert.deepEqual([tour.phase, tour.galaxy.teams, tour.step.kind], [where === 'teams' ? 'teams' : 'galaxy', before, 'final']);
    await resumeAll(room);
    if (where === 'teams') { assert.ok(tour.dueAt > Date.now() + 30_000, 'el reloj, donde estaba'); await room.host_('next'); }
    else assert.deepEqual([viewIn(room).teams, viewIn(room).tie, viewIn(room).seats], [view.teams, view.tie, view.seats]);
    if (where === 'question') assert.equal(lastRoom(room.kid(before[1].lead)).you.answered, true);
    if (where === 'tie') assert.deepEqual([lastRoom(room.kid(before[0].crew[0])).you.deadline, lastRoom(room.kid(before[0].lead)).you.deadline > 0], [null, true]);
    if (where !== 'tie') for (let i = index; i < 5; i++) await round(room, i, (kid) => kid.t !== before[0].lead && kid.t !== before[2].lead ? (where === 'question' && i === 1 && kid.t === before[1].lead ? null : true) : false);
    else { await answer(room, 5, (kid) => (isLead(room, kid) ? kid.t === before[1].lead : null)); }
    await room.phase('finished', null, 30_000);
    assert.equal(tour.ending.galaxy.lead, before[1].lead);
    assert.equal(tour.ending.cups.length, 3);
    assert.ok(room.srv.db.prepare("SELECT COUNT(*) AS n FROM game_history WHERE mode = 'tournament' GROUP BY user_id").all().every(({ n }) => n === 1));
    for (const who of room.all) assertNoTournamentLeaks(who.ws.messages);
  });
}
test('si la sala no se puede recuperar, gana quien llevara más luces; sin ninguna corregida, nadie; y las copas, intactas', async (t) => {
  for (const played of [true, false]) {
    const game = await saveable(t), room = await atQuestions(t, { game, people: 12 }), [first] = room.tour().galaxy.teams;
    if (played) await round(room, 0, (kid) => !isLead(room, kid) || kid.t === first.lead); else await questionAt(room, 0);
    await room.restart({ between: () => { const db = new Database(join(game.dataDir, 'trivigalaxia.db')); try { assert.equal(db.prepare("UPDATE saved_rooms SET state = '{}' WHERE json_extract(state, '$.duel.id') = 'cg'").run().changes, 1); } finally { db.close(); } } });
    await resumeAll(room);
    const tour = await room.phase('finished', null, 30_000);
    assert.deepEqual([tour.ending.galaxy?.lead, tour.ending.cups.length, tour.noGalaxy], played ? [first.lead, 3, null] : [undefined, 3, 'skip']);
  }
});

// ───────── los premios (§24.8). Los topes y las razones, en unit/torneo-premios.test.js ─────────

test('quien llega para la Copa y contesta las cinco cobra lo del equipo; quien no contesta la mitad, no; y la vitrina la guarda quien lo llevaba', async (t) => {
  const room = await atTeams(t, { people: 12 }), tour = room.tour(), late = await room.hands.person(), got = await ask(late, C2S.join, { code: room.code, name: late.username });
  late.t = got.you.id; room.kids.push(late);
  const team = teamOf(tour, late.t), lead = room.kid(team.lead), lazy = room.kid(team.crew.find((id) => id !== late.t)), out = room.kid(team.crew.find((id) => ![late.t, lazy.t].includes(id)));
  await room.host_('next');
  for (let i = 0; i < 5; i++) {
    if (i === 3) { await questionAt(room, 3); await leave(out); }                     // se va a mitad: cobra igual, que ha contestado tres
    await round(room, i, (kid) => (kid === lazy && i > 1 ? null : isLead(room, kid) ? kid === lead : true));
  }
  await room.phase('finished', null, 20_000);
  await until(() => last(late).you.prizes && last(lazy).you.prizes, 'lo suyo');
  assert.equal(tour.ending.galaxy.lead, lead.t);
  assert.deepEqual([last(late).you.prizes.galaxy, last(late).you.prizes.coins, last(late).you.prizes.finish], [{ lead: false, coins: 20, reason: null }, 25, false]);
  assert.deepEqual(last(lazy).you.prizes.galaxy, { lead: false, coins: 0, reason: 'few-answers' });
  assert.deepEqual(tour.prizes.get(out.t).galaxy, { lead: false, coins: 20, reason: null });
  const { tournamentRecords: records } = room.srv.services, shown = records.showcase(lead.id).cups, cup = tour.ending.cups.find(({ who }) => who === lead.t)?.cup;
  assert.deepEqual(shown.map((one) => one.cup), ['galaxia', ...(cup && records.get(1, lead.id).cup ? [cup] : [])]);
  assert.deepEqual(records.showcase(late.id).cups, []);
});
test('se va todo el mundo: se cierra y se paga con las luces que haya; «Otro torneo» la conserva', async (t) => {
  const room = await atQuestions(t, { people: 12, hold: { ...HOLD, emptyMs: 200 } }), tour = room.tour(), [first] = tour.galaxy.teams, lead = room.kid(first.lead), { prizes } = room.srv.services.tournaments, paid = [], settle = prizes.settle.bind(prizes);
  prizes.settle = (result) => { paid.push(result); return settle(result); };
  await round(room, 0, (kid) => !isLead(room, kid) || kid === lead);
  for (const who of room.all) await cut(who);
  await until(() => tour.closed, 'se cierra');
  assert.deepEqual([paid.length, tour.ending.galaxy.lead, tour.ending.cups.length], [1, first.lead, 3]);
  assert.deepEqual(paid[0].people.filter(({ galaxy }) => galaxy).map(({ id }) => id).sort(), [first.lead, ...first.crew].sort());
  const again = await classroom(t, { people: 8, config: { galaxy: true, pace: 'corto' }, scale: 0.008 });
  await again.phase('finished', null, 60_000);
  await ask(again.host, C2S.again);
  assert.deepEqual([again.tour().config.galaxy, again.tour().galaxy, again.tour().noGalaxy, barOf(again)], [true, null, null, 'on']);
});

// ───────── las pantallas de antes (§24.9) ─────────

test('una pestaña de la versión anterior: ni crearlo, ni entrar, ni volver, ni sentarse sola; y en la espera no deja ponerla', async (t) => {
  const old = { query: { torneo: '1' } }, room = await classroom(t, { people: 8, play: null, start: false, config: { galaxy: true } }), { hands, code, kids: [kid] } = room;
  const teacher = await hands.person({ teacher: true, ...old });
  await fails(teacher, C2S.create, { kind: 'class', config: { packIds: ['alfa', 'beta'], galaxy: true } }, 'client_outdated');
  assert.equal((await ask(teacher, C2S.create, { kind: 'class', config: { packIds: ['alfa', 'beta'] } })).t, S2C.state, 'sin la Copa, como siempre');
  await fails(teacher, C2S.join, { code, name: 'x' }, 'client_outdated');
  assert.ok(room.srv.services.tournaments.seats.get(teacher.key), 'y no pierde el sitio que tenía');
  await cut(kid);
  const back = await hands.back(kid, old);
  assert.deepEqual([last(back), last(back, S2C.session)?.room?.code], [undefined, code], 'no se sienta sola: se le dice dónde está');
  await fails(back, C2S.resume, {}, 'client_outdated');
  await cut(back);
  Object.assign(kid, await hands.back(kid));
  assert.ok(await until(() => last(kid), 'recargada, vuelve sola'));
  // ponerla con una pestaña así dentro
  await ask(room.host, C2S.config, { config: { galaxy: false } });
  const guest = await hands.guest('Antares', old);
  assert.equal((await ask(guest, C2S.join, { code, name: 'Antares' })).t, S2C.state);
  const no = await fails(room.host, C2S.config, { config: { galaxy: true } }, 'validation');
  assert.match(no.message, /recarguen la página/);
  assert.deepEqual([no.field ?? no.details?.field, room.tour().config.galaxy], ['galaxy', undefined]);
  await cut(guest);
  await until(() => !room.tour().people.get('t9').conn, 'se ha ido');
  assert.equal((await ask(room.host, C2S.config, { config: { galaxy: true } })).tour.config.galaxy, true);
});

// ───────── lo que salió al probarla a fondo ─────────

const finalOf = (room) => [...room.srv.services.online.rooms.values()].find(({ duel, closed }) => duel?.id === 'gf' && !closed);
/** Cierra ya la pregunta de la Gran Final, como si se acabara el tiempo. */
async function closeFinal(room, index) {
  const now = finalOf(room), { engine } = room.srv.services.online;
  await sleep(50); now.match.round.endsAt = 0;
  for (const { round: mine } of now.players.values()) if (mine) mine.deadline = 0;
  engine.pause(now, 'host'); engine.resume(now);
  await until(() => now.duel.view.n === index + 1, 'la final, corregida');
}
const asked = async (kid) => until(() => { const seen = lastRoom(kid); return seen?.room.phase === 'question' && seen; }, `a ${kid.t} le llega la de la final`);

test('la grada que mira la pizarra en la Gran Final sin contestar cuenta para la Copa', async (t) => {
  const room = await atTeams(t, { people: 19, before: async (one, tour) => {
    await until(() => finalOf(one)?.phase === 'question', 'la final');
    for (const id of tour.duels.flatMap(({ who }) => who)) reply(one.kid(id), await asked(one.kid(id)), true);
    await closeFinal(one, 0);
  } });
  assert.equal(room.tour().phase, 'teams');
  assert.equal([...room.tour().people.values()].filter(({ idle }) => idle).length, 0);
  assert.equal(room.tour().galaxy.teams.flatMap(({ lead, crew }) => [lead, ...crew]).length, 19);
});

test('dos «Siguiente» seguidos de la misma pantalla valen por uno', async (t) => {
  const room = await atTeams(t, { people: 12 });
  for (let i = 0; i < 2; i++) room.host.ws.send({ t: C2S.host, do: 'next', phase: 'teams' });
  await room.phase('galaxy'); await sleep(150);
  assert.equal(room.tour().phase, 'galaxy'); assert.equal(room.tour().noGalaxy ?? null, null);
  await fails(room.host, C2S.host, { do: 'next', phase: 'luna' }, 'validation');
});

test('el profe saca a quien lleva el equipo con su gente sin conexión: al volver alguien, lo lleva; y si no vuelve nadie, no gana quien sacó', async (t) => {
  for (const back of [true, false]) {
    const room = await atQuestions(t, { people: 12 }), tour = room.tour(), [team] = tour.galaxy.teams, out = room.kid(team.lead), crew = team.crew.map((id) => room.kid(id));
    await round(room, 0, (kid) => !isLead(room, kid) || kid === out);
    await questionAt(room, 1);
    for (const kid of crew) { await cut(kid); kid.away = true; }
    await until(() => crew.every((kid) => !tour.people.get(kid.t).here), 'sin conexión');
    await room.host_('kick', { who: out.t }); out.away = true;
    if (back) {
      for (const kid of crew) { await room.back(kid); kid.away = false; }
      await until(() => team.lead !== out.t, 'lo lleva otra persona');
      assert.ok(crew.some((kid) => kid.t === team.lead));
      assert.ok(!last(room.host, S2C.watch).room.players.some(({ name }) => name === out.username), 'su nombre ya no está en la pizarra');
    }
    await round(room, 1, () => false);
    await room.host_('next');
    await room.phase('finished', null, 20_000);
    assert.notEqual(tour.ending.galaxy?.lead, out.t); assert.equal(tour.prizes.get(out.t)?.galaxy ?? null, null);
    assert.ok(!room.srv.services.tournamentRecords.showcase(out.id).cups.some(({ cup }) => cup === 'galaxia'));
  }
});

test('a quien ganó su copa, salió y sacó después el profe no se la nombra en los equipos', async (t) => {
  let gone;
  const room = await atTeams(t, { people: 15, before: async (one, tour) => {
    await until(() => finalOf(one)?.phase === 'question', 'la final');
    gone = one.kid(tour.duels[0].who[0]);
    for (const kid of one.kids) reply(kid, await asked(kid), kid === gone);
    await closeFinal(one, 0); await leave(gone); await one.host_('kick', { who: gone.t });
  } });
  assert.ok(room.tour().galaxy.teams.every(({ lead, instead, crew }) => instead !== gone.t && lead !== gone.t && !crew.includes(gone.t)));
});

/** Los equipos, con quien ganó la primera copa fuera desde la final. */
async function withoutWinner(t) {
  let gone;
  const room = await atTeams(t, { people: 13, hold: { ...HOLD, afterDuelsMs: 60_000 }, before: async (one, tour) => { one.srv.services.tournaments.duels.closeAll(tour); const [mine] = tour.duels; gone = one.kid(mine.won[0]); gone.cup = mine.cup; await leave(gone); } });
  return { room, gone, team: room.tour().galaxy.teams.find(({ cup }) => cup === gone.cup) };
}
test('quien ganó la copa vuelve a llevar su equipo aunque el profe haya sacado a quien le sustituía', async (t) => {
  const { room, gone, team } = await withoutWinner(t);
  await room.host_('kick', { who: team.lead }); room.kid(team.lead).away = true;
  await comeBack(room, gone);
  assert.deepEqual([team.lead, team.instead], [gone.t, null]);
});
test('quien ganó la copa y vuelve con las preguntas empezadas ya no sale como «en lugar de»', async (t) => {
  const { room, gone, team } = await withoutWinner(t);
  assert.equal(team.instead, gone.t);
  await room.host_('next'); await questionAt(room, 0);
  for (const id of team.crew.slice(0, 2)) await leave(room.kid(id));
  await comeBack(room, gone);
  assert.ok(team.crew.includes(gone.t)); assert.equal(team.instead, null); assert.notEqual(team.lead, gone.t);
});

test('salir y volver no borra los premios de las preguntas ya contestadas', async (t) => {
  const room = await atQuestions(t, { people: 12 }), tour = room.tour(), [a, b] = tour.galaxy.teams[0].crew.map((id) => room.kid(id));
  await round(room, 0, () => true); await round(room, 1, () => true);
  await leave(a); await comeBack(room, a);
  await round(room, 2, () => true); await room.host_('next');
  await until(() => tour.phase !== 'galaxy', 'acaba');
  const won = (kid) => tour.people.get(kid.t).eventRewards.flatMap(({ achievements }) => achievements).map(({ id }) => id).sort();
  assert.ok(won(b).length); assert.deepEqual(won(a), won(b));
});

test('en la Gran Final, la barra dice lo mismo que pasa después, con la hora justa', async (t) => {
  const seen = [];
  for (const minutes of [2.8, 4, 6]) {
    let said;
    const room = await atTeams(t, { people: 12, before: async (one, tour) => {
      await until(() => finalOf(one)?.phase === 'question', 'la final');
      await one.host_('until', { at: null }); tour.config.until = Date.now() + minutes * MIN * 0.02;       // el reloj de la prueba va a 0,02
      await one.host_('hush'); said = last(one.host).you.host.galaxy; await one.host_('resume');
    } });
    assert.equal(said === 'on', room.tour().phase === 'teams', `a ${minutes} minutos: ${said}, ${room.tour().phase}`);
    seen.push(said);
  }
  assert.deepEqual(seen, ['time', 'on', 'on']);
});

test('a quien llega con la última ya puesta no se le dice que ha contestado poco', async (t) => {
  const room = await atQuestions(t, { people: 12 }), tour = room.tour();
  for (let i = 0; i < 4; i++) await round(room, i, () => true);
  await questionAt(room, 4);
  const kid = await room.hands.person(), got = await ask(kid, C2S.join, { code: room.code, name: kid.username }); Object.assign(kid, { t: got.you.id, away: true }); room.kids.push(kid);
  const team = teamOf(tour, kid.t);
  await round(room, 4, (one) => !isLead(room, one) || one.t === team.lead);
  await room.phase('finished', null, 20_000); await until(() => last(kid).you.prizes, 'premios');
  assert.equal(tour.ending.galaxy.lead, team.lead);
  assert.deepEqual(last(kid).you.prizes.galaxy, { lead: false, coins: 0, reason: null });
  assert.deepEqual([tour.ending.galaxy.tie, tour.ending.galaxy.lights > 0], [false, true], 'con cuántas luces y si hubo desempate');
});
