// Tocar el mapa en el juego online (docs/MAPAS.md §6 y §9): clase con pizarra, sala privada, batalla rápida, informe del profe, pestañas
// que aún no saben enseñarlo y clases que siguen al reiniciar el servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewFormat } from '../../shared/formats.js';
import { MAP_NAME, makeMapQuestions } from '../fixtures/maps.js';
import { makeFormatQuestion, makeQuestions } from '../fixtures/packs.js';
import { MAP_PACKS, assertNoNames, isTap } from '../mapas-kit.js';
import { essence, finishMatch, openRoom, quickBattle, restartable } from '../restart-kit.js';
import { answer, assertNoLeaks, playMatch, privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';

const TAPS = makeMapQuestions('alfa').map((q) => ({ ...q, packId: 'alfa' }));
const PINNED = TAPS[3], TWO = TAPS[4]; // lago con chincheta, y roca o duna
const CLASSIC = { ...makeQuestions('alfa').find((q) => q.t === 'multiple'), packId: 'alfa' };
const MATCH = { ...makeFormatQuestion('alfa', 1, 201, 'match'), packId: 'alfa' };

async function online(t, list, opts = {}) {
  const srv = await startOnlineServer({ packs: MAP_PACKS, ...opts });
  t.after(() => srv.close());
  if (list) {
    srv.services.questions.pickQuestions = ({ formats }) => list.filter((q) => !isNewFormat(q.t) || formats >= (isTap(q) ? 2 : 1));
    srv.online.rng.shuffle = (items) => [...items];
  }
  return srv;
}
async function classRoom(srv, config = {}, formats = 2) {
  const teacher = await srv.player({ teacher: true, formats });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10, ...config } });
  return { teacher, code: (await waitRoom(teacher.ws, (r) => r.phase === 'lobby')).room.code };
}
async function join(srv, code, name, formats = 2) {
  const guest = await srv.guest(true, { formats });
  guest.ws.send({ t: 'room_join', code, name });
  const joined = await waitRoom(guest.ws, (room) => room.code === code);
  return { ...guest, id: joined.you.id };
}
const at = (players, phase, index) => Promise.all(players.map((p) => waitPhase(p.ws, phase, index)));
const send = (player, snapshot, value) => player.ws.send({ t: 'answer', index: snapshot.room.round.index, answer: value });
/** Los mensajes de antes de corregir cada pregunta, sin nombres de personas. */
function assertSecret(messages) {
  for (const msg of messages) {
    if (msg.t === 'room' && ['reveal', 'scoreboard', 'finished'].includes(msg.room.phase)) continue;
    assertNoNames(msg, `${msg.t} ${msg.room?.phase ?? ''}`);
  }
}

test('clase con pizarra: nada antes de corregir; al corregir, cuántos en cada zona y nunca quién; informe, CSV y ficha', async (t) => {
  const srv = await online(t, [TWO, CLASSIC, PINNED], { timings: { secondMs: 60, revealMs: 200 } });
  const { teacher, code } = await classRoom(srv);
  const people = [];
  for (const name of ['Lucía', 'Marcos', 'Nora', 'Pau']) people.push(await join(srv, code, name));
  const [lucia, marcos, nora] = people;
  const everyone = [teacher, ...people];
  teacher.ws.send({ t: 'room_start' });

  const [board, l, m, n] = await at(everyone, 'question', 0);
  const { round } = board.room;
  assert.equal(round.durationMs, 900, 'tiempo ×1,5');
  assert.deepEqual(round.question.map, { src: `/maps/${MAP_NAME}`, w: 500, h: 450, pin: null });
  for (const bad of ['roca', 0, 12, 1.5, [1], { n: 1 }, true]) { send(lucia, l, bad); await waitError(lucia.ws, 'validation'); }
  send(lucia, l, 7);
  assert.equal((await lucia.ws.waitFor('answer_ack')).answer, 7);
  send(marcos, m, 10);
  send(nora, n, 10); // Pau no contesta
  const [seen, , mine, , pau] = await at(everyone, 'reveal', 0);
  const { reveal } = seen.room.round;
  assert.deepEqual([reveal.correctAnswer, reveal.texts, reveal.distribution], [[1, 7], { 1: 'Roca', 7: 'Duna', 10: 'el Islote' }, { zones: { 7: 1, 10: 2 }, none: 1 }]);
  assert.deepEqual(reveal.results.map((r) => [r.answer, r.answered, r.correct, r.share]), [[null, true, true, 1], [null, true, false, 0], [null, true, false, 0], [null, false, false, 0]]);
  assert.deepEqual([mine.you.answer, mine.you.near, pau.you.answer], [10, false, null]);

  const second = await at(everyone, 'question', 1);
  assert.deepEqual(second[0].room.round.question.map, null);
  people.forEach((who, i) => answer(who.ws, second[i + 1], true));
  const third = await at(everyone, 'question', 2);
  assert.deepEqual(third[0].room.round.question.map.pin, { x: 100, y: 50, look: 'e' });
  people.forEach((who, i) => answer(who.ws, third[i + 1], true));
  const [final] = await at(everyone, 'finished', null);
  for (const who of everyone) { assertNoLeaks(who.ws.messages, who.id ?? null); assertSecret(who.ws.messages); }

  const path = `/api/class-reports/${final.you.reportId}`;
  const { questions } = (await teacher.client.get(path)).body.report;
  const [first] = questions;
  assert.deepEqual([first.t, first.map.src, first.correctAnswer, first.names, first.answers, first.correct, first.noAnswer, first.correctPct], ['tap', `/maps/${MAP_NAME}`, [1, 7], { 1: 'Roca', 7: 'Duna', 10: 'el Islote' }, 3, 1, 1, 25]);
  assert.deepEqual(first.distribution, { kind: 'zones', zones: [{ n: 10, name: 'el Islote', count: 2, right: false }, { n: 7, name: 'Duna', count: 1, right: true }], none: 1 });
  assert.deepEqual(questions[2].map.pin, { x: 100, y: 50, look: 'e' });
  assert.equal(questions[1].distribution.reduce((sum, votes) => sum + votes, 0), 4);
  const raw = srv.db.prepare('SELECT report FROM class_reports').get().report;
  assert.match(raw, /"map":"cuadro"/);
  assert.doesNotMatch(raw, /\/maps\//);
  const csv = (await teacher.client.get(`${path}/csv?section=questions`)).text;
  assert.match(csv, /;Roca o Duna;25;1;3;1;[^;]*;Fallo: el Islote;2;Bien: Duna;1/);
  assert.doesNotMatch(csv, /undefined|\[object|cuadro/);
});

test('sala privada: 50/50 no se gasta, reconexión con su respuesta y sin la solución; batalla rápida con pestañas de ahora y de antes', async (t) => {
  const srv = await online(t, [TWO, PINNED], { timings: { secondMs: 150, revealMs: 400, reconnectGraceMs: 3000 } });
  const [ana, beto] = [await srv.player({ formats: 2 }), await srv.player({ formats: 2 })];
  srv.services.inventory.addPowerup(ana.id, 'fifty', 2);
  const stock = () => srv.services.inventory.getPowerups(ana.id).fifty;
  await privateRoom(ana, [beto], { questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [beto]);
  const [a, b] = await at([ana, beto], 'question', 0);
  const before = stock();
  ana.ws.send({ t: 'powerup', index: 0, id: 'fifty' });
  assert.match((await waitError(ana.ws, 'validation')).message, /o tocar/);
  assert.equal(stock(), before);
  send(ana, a, 10);
  await ana.ws.waitFor('answer_ack');
  await ana.ws.close();
  ana.ws = await srv.connectWs({ client: ana.client, query: { formats: '2' } });
  const again = await waitRoom(ana.ws);
  assert.deepEqual([again.you.answer, again.room.round.question], [10, a.room.round.question]);
  assertNoNames(again);
  // Con una pestaña de antes no se puede volver a una partida con preguntas de tocar por delante.
  const old = await srv.connectWs({ client: ana.client, query: { formats: '1' } });
  old.send({ t: 'room_resume' });
  await waitError(old, 'client_outdated');
  await old.close();
  answer(beto.ws, b, true);
  await waitPhase(beto.ws, 'reveal', 0);

  const quick = await online(t, null), asked = [], { questions } = quick.services, pick = questions.pickQuestions;
  questions.pickQuestions = (options) => { asked.push(options.formats); return pick(options); };
  for (const [levels, expected] of [[[2, 2], true], [[2, 1], false]]) {
    let taps = 0;
    asked.length = 0;
    // En una batalla rápida se mezclan los planetas del sorteo y puede no salir ninguna de tocar (algo más de la mitad de las veces con estos
    // tres): se juegan las que haga falta hasta ver una. Lo que no depende del sorteo es el nivel que se pide.
    for (let i = 0; expected ? !taps && i < 60 : i < 3; i++) {
      const pair = [];
      for (const formats of levels) pair.push(await quick.player({ formats }));
      pair.forEach((p) => p.ws.send({ t: 'queue_join' }));
      await playMatch(pair);
      for (const p of pair) {
        assertSecret(p.ws.messages);
        taps += p.ws.messages.filter((msg) => msg.t === 'room' && msg.room.phase === 'question' && isTap(msg.room.round.question)).length;
      }
    }
    assert.deepEqual([...new Set(asked)], [Math.min(...levels)], `manda la más antigua: pestañas ${levels}`);
    assert.equal(taps > 0, expected, `pestañas ${levels}`);
  }
});

test('manda la pestaña más antigua: sin tocar si alguien no sabe, aviso a quien manda y error claro si no queda ninguna', async (t) => {
  const srv = await online(t, [TWO, MATCH, CLASSIC]);
  const typesWith = async (teacherLevel, guestLevel) => {
    const { teacher, code } = await classRoom(srv, { questionCount: 5 }, teacherLevel);
    const guest = await join(srv, code, 'Lucía', guestLevel);
    teacher.ws.send({ t: 'room_start' });
    const warning = await waitError(teacher.ws, 'players_outdated').catch(() => null);
    const first = await waitPhase(guest.ws, 'question', 0);
    const total = first.room.round.total;
    teacher.ws.send({ t: 'room_leave' });
    return [total, warning && { ...warning.details, players: [...warning.details.players].sort() }];
  };
  assert.deepEqual(await typesWith(2, 1), [2, { players: ['p1'], total: 2 }]);
  assert.deepEqual(await typesWith(1, 2), [2, { players: ['host'], total: 2 }]);
  assert.deepEqual(await typesWith(1, 0), [1, { players: ['host', 'p1'], total: 1 }]);

  const only = await online(t, [TWO, PINNED]);
  const { teacher, code } = await classRoom(only);
  await join(only, code, 'Marcos', 1);
  teacher.ws.send({ t: 'room_start' });
  const error = await waitError(teacher.ws, 'players_outdated');
  assert.match(error.message, /recargar la página: Marcos/);
  const other = await classRoom(only, {}, 1);
  await join(only, other.code, 'Eva', 2);
  other.teacher.ws.send({ t: 'room_start' });
  await waitError(other.teacher.ws, 'client_outdated');
});

test('reinicio con preguntas de tocar en juego: la clase, la sala y la batalla siguen con su mapa; si el mapa ya no está, el servidor arranca igual', async (t) => {
  const game = await restartable(t, { packs: MAP_PACKS, timings: { secondMs: 200, restartWaitMs: 3000 } });
  const fix = (srv, list) => {
    srv.services.questions.pickQuestions = () => list;
    srv.online.rng.shuffle = (items) => [...items];
  };
  fix(game.srv, [TWO, CLASSIC, PINNED]);
  const teacher = await game.player({ teacher: true, formats: 2 });
  const code = await openRoom(game, 'class', teacher);
  const [lucia, marcos] = [await game.guest(code, 'Lucía', { formats: 2 }), await game.guest(code, 'Marcos', { formats: 2 })];
  const [ana, beto] = [await game.player({ formats: 2 }), await game.player({ formats: 2 })];
  teacher.ws.send({ t: 'room_start' });
  const before = await waitPhase(lucia.ws, 'question', 0);
  await waitPhase(marcos.ws, 'question', 0);
  send(lucia, before, 10);
  await lucia.ws.waitFor('answer_ack');
  await quickBattle([ana, beto]);
  await game.restart();
  for (const who of [teacher, lucia, marcos, ana, beto]) await game.rejoin(who);
  assert.deepEqual(essence(lucia.seen).round.question, before.room.round.question);
  assert.equal(lucia.seen.you.answer, 10);
  for (const who of [teacher, lucia, marcos]) assertNoNames(who.seen);
  teacher.ws.send({ t: 'host_resume' }); // la clase espera, en pausa, a que el profe la reanude
  const [final] = await finishMatch([lucia, marcos]);
  assert.equal(final.room.phase, 'finished');
  const report = (await game.get(teacher, `/api/class-reports/${(await waitRoom(teacher.ws, (r) => r.phase === 'finished')).you.reportId}`)).body.report;
  assert.equal(report.questions[0].distribution.zones.reduce((sum, zone) => sum + zone.count, 0), 2);
  await finishMatch([ana, beto]);

  fix(game.srv, [TWO, CLASSIC, PINNED]);
  const again = await openRoom(game, 'class', teacher);
  const eva = await game.guest(again, 'Eva', { formats: 2 });
  teacher.ws.send({ t: 'room_start' });
  await waitPhase(eva.ws, 'question', 0);
  await game.stop();
  const srv = await game.boot({ packs: MAP_PACKS.map(({ mapQuestions, ...def }) => def) });
  assert.deepEqual(srv.ctx.loader.errors, []);
  await game.back(eva);
  eva.ws.send({ t: 'session_get' });
  assert.equal((await eva.ws.waitFor('session')).t, 'session');
});
