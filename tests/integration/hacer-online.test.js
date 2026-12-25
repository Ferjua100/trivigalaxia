// Contestar haciendo en el juego online (docs/HACER.md §10 y §11): clase con pizarra e informe, sala privada, batalla rápida, pestañas que aún no saben
// enseñarlo y salas que siguen al reiniciar el servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewFormat } from '../../shared/formats.js';
import { handsVerdict } from '../../shared/hands.js';
import { makeMapQuestions } from '../fixtures/maps.js';
import { makeQuestions } from '../fixtures/packs.js';
import { HANDS_PACKS, HAND_MADE, ODD, assertSealed, isHands } from '../hacer-kit.js';
import { essence, openRoom, quickBattle, restartable } from '../restart-kit.js';
import { assertNoLeaks, answer, playMatch, privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';

const PACKS = [{ id: 'alfa', formatQuestions: true, mapQuestions: true, handsQuestions: HAND_MADE }, { id: 'beta' }];
const [CLOCK, PAY, , CHANGE, FEW] = HAND_MADE.map((q) => ({ ...q, packId: 'alfa' }));
const CLASSIC = { ...makeQuestions('alfa').find((q) => q.t === 'multiple'), packId: 'alfa' };
const TAP = { ...makeMapQuestions('alfa')[0], packId: 'alfa' };
const levelOf = (q) => (isHands(q) ? 3 : q.t === 'tap' ? 2 : isNewFormat(q.t) ? 1 : 0);

const fix = (srv, list) => {
  srv.services.questions.pickQuestions = ({ formats }) => list.filter((q) => formats >= levelOf(q));
  srv.online.rng.shuffle = (items) => [...items];
};
async function online(t, list, opts = {}) {
  const srv = await startOnlineServer({ packs: PACKS, ...opts });
  t.after(() => srv.close());
  if (list) fix(srv, list);
  return srv;
}
async function classRoom(srv, config = {}, formats = 3) {
  const teacher = await srv.player({ teacher: true, formats });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10, ...config } });
  return { teacher, code: (await waitRoom(teacher.ws, (r) => r.phase === 'lobby')).room.code };
}
async function join(srv, code, name, formats = 3) {
  const guest = await srv.guest(true, { formats });
  guest.ws.send({ t: 'room_join', code, name });
  const joined = await waitRoom(guest.ws, (room) => room.code === code);
  return { ...guest, id: joined.you.id };
}
const at = (players, phase, index) => Promise.all(players.map((p) => waitPhase(p.ws, phase, index)));
const send = (player, snapshot, value) => player.ws.send({ t: 'answer', index: snapshot.room.round.index, answer: value });
/** Con la pregunta abierta, nada de lo que recibe nadie dice cómo se contesta. */
function assertSecret(messages) {
  for (const msg of messages) if (msg.t === 'room' && msg.room.phase === 'question' && isHands(msg.room.round.question)) assertSealed(msg.room, 'pregunta abierta');
}

test('clase con pizarra: nada antes de corregir; al corregir, cuántos han puesto cada cosa y nunca quién; informe y CSV', async (t) => {
  const srv = await online(t, [CLOCK, CLASSIC, FEW], { timings: { secondMs: 60, revealMs: 250 } });
  const { teacher, code } = await classRoom(srv), people = [];
  for (const name of ['Lucía', 'Marcos', 'Nora', 'Pau']) people.push(await join(srv, code, name));
  const [lucia, marcos, nora] = people, everyone = [teacher, ...people];
  teacher.ws.send({ t: 'room_start' });

  const [board, l, m, n] = await at(everyone, 'question', 0);
  assert.equal(board.room.round.durationMs, 1500, 'tiempo ×2,5');
  assert.deepEqual(board.room.round.question.hands, { face: 'numeros', step: 5, from: 0, say: 'place' });
  for (const odd of ODD.slice(0, 12)) { send(lucia, l, odd); await waitError(lucia.ws, 'validation'); }
  send(lucia, l, 320);
  assert.equal((await lucia.ws.waitFor('answer_ack')).answer, 320);
  send(marcos, m, 265);
  send(nora, n, 265); // Pau no contesta
  const [seen, , mine, , pau] = await at(everyone, 'reveal', 0), { reveal } = seen.room.round;
  assert.deepEqual([reveal.correctAnswer, reveal.texts], [[320], { t: 'clock', face: 'numeros', right: [320] }]);
  assert.deepEqual(reveal.distribution, { kind: 'hands', hands: [{ value: 265, text: 'Las cuatro y veinticinco', right: false, count: 2 }, { value: 320, text: 'Las cinco y veinte', right: true, count: 1 }], none: 1 });
  assert.deepEqual(reveal.results.map((r) => [r.answer, r.answered, r.correct, r.share]), [[null, true, true, 1], [null, true, false, 0], [null, true, false, 0], [null, false, false, 0]]);
  assert.deepEqual([mine.you.answer, pau.you.answer], [265, null]);
  assert.match(handsVerdict(mine.room.round.reveal.texts, mine.you.answer).hint, /cambiado las agujas/);

  const second = await at(everyone, 'question', 1);
  assert.ok(!('hands' in second[0].room.round.question));
  people.forEach((who, i) => answer(who.ws, second[i + 1], true));
  const third = await at(everyone, 'question', 2);
  assert.equal(third[0].room.round.durationMs, 1800, 'tiempo ×3');
  [[200, 50, 20, 10], [200, 20, 20, 20, 10, 10], [100, 100, 50, 20, 10], [200]].forEach((coins, i) => send(people[i], third[i + 1], coins));
  const [paid] = await at(everyone, 'reveal', 2);
  assert.deepEqual(paid.room.round.reveal.distribution.hands.map((h) => [h.value, h.right, h.count]), [[280, false, 2], [280, true, 1], [200, false, 1]]);
  const [final] = await at(everyone, 'finished', null);
  for (const who of everyone) { assertNoLeaks(who.ws.messages, who.id ?? null); assertSecret(who.ws.messages); }

  const path = `/api/class-reports/${final.you.reportId}`, { questions: [first, last, coins] } = (await teacher.client.get(path)).body.report;
  assert.deepEqual([first.t, first.hands.face, first.correctAnswer, first.solution.right, first.answers, first.correct, first.noAnswer, first.correctPct], ['clock', 'numeros', [320], [320], 3, 1, 1, 25]);
  assert.deepEqual(first.distribution, reveal.distribution);
  assert.deepEqual([coins.hands.purse[0], coins.solution.fewest, coins.correct], [[200, 1], 4, 1]);
  assert.equal(last.distribution.reduce((sum, votes) => sum + votes, 0), 4);
  for (const section of ['questions', 'students', '']) {
    const csv = (await teacher.client.get(`${path}/csv${section && `?section=${section}`}`)).text;
    assert.doesNotMatch(csv, /undefined|\[object|NaN/);
    if (section === 'questions') assert.match(csv, /;Las cinco y veinte;25;1;3;1;[^;]*;Fallo: Las cuatro y veinticinco;2;Bien: Las cinco y veinte;1/);
  }
});

test('sala privada: el compañero no recibe lo que he puesto, 50/50 no se gasta, y al reconectar sigue mi respuesta sin la solución', async (t) => {
  const srv = await online(t, [CHANGE, PAY], { timings: { secondMs: 100, revealMs: 400, reconnectGraceMs: 3000 } });
  const [ana, beto] = [await srv.player({ formats: 3 }), await srv.player({ formats: 3 })];
  srv.services.inventory.addPowerup(ana.id, 'fifty', 2);
  const stock = () => srv.services.inventory.getPowerups(ana.id).fifty;
  await privateRoom(ana, [beto], { questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [beto]);
  const [a, b] = await at([ana, beto], 'question', 0), before = stock();
  ana.ws.send({ t: 'powerup', index: 0, id: 'fifty' });
  assert.match((await waitError(ana.ws, 'validation')).message, /pagar con monedas/);
  assert.equal(stock(), before);
  for (const odd of ODD.slice(12)) { send(ana, a, odd); await waitError(ana.ws, 'validation'); }
  send(ana, a, [10, 100, 100, 10, 20]); // vale, y no es la del ejemplo
  assert.deepEqual((await ana.ws.waitFor('answer_ack')).answer, [100, 100, 20, 10, 10]);
  await ana.ws.close();
  ana.ws = await srv.connectWs({ client: ana.client, query: { formats: '3' } });
  const again = await waitRoom(ana.ws);
  assert.deepEqual([again.you.answer, again.room.round.question], [[100, 100, 20, 10, 10], a.room.round.question]);
  assertSealed(again.room);
  const old = await srv.connectWs({ client: ana.client, query: { formats: '2' } });
  old.send({ t: 'room_resume' });
  await waitError(old, 'client_outdated');
  await old.close();
  send(beto, b, [200]);
  const seen = await waitPhase(beto.ws, 'reveal', 0);
  assert.deepEqual(seen.room.round.reveal.results.map((r) => [r.answer, r.correct]), [[null, true], [null, false]]);
  assert.deepEqual([seen.room.round.reveal.texts.cost, seen.room.round.reveal.texts.paid], [260, 500]);
  assertSecret(beto.ws.messages);
});

test('batalla rápida y salas mixtas: manda la pestaña que menos sabe', async (t) => {
  const quick = await online(t, null, { packs: HANDS_PACKS }), asked = [], { questions } = quick.services, pick = questions.pickQuestions;
  questions.pickQuestions = (options) => { asked.push(options.formats); return pick(options); };
  for (const [levels, expected] of [[[3, 3], true], [[3, 2], false]]) {
    let found = 0;
    asked.length = 0;
    for (let i = 0; expected ? !found && i < 60 : i < 3; i++) {   // qué sale es un sorteo: hasta ver una
      const pair = [];
      for (const formats of levels) pair.push(await quick.player({ formats }));
      pair.forEach((p) => p.ws.send({ t: 'queue_join' }));
      await playMatch(pair);
      for (const p of pair) {
        assertNoLeaks(p.ws.messages);
        assertSecret(p.ws.messages);
        found += p.ws.messages.filter((msg) => msg.t === 'room' && msg.room.phase === 'question' && isHands(msg.room.round.question)).length;
      }
    }
    assert.deepEqual([...new Set(asked)], [Math.min(...levels)]);
    assert.equal(found > 0, expected, `pestañas ${levels}`);
  }

  const srv = await online(t, [CLOCK, TAP, CLASSIC]);
  const totals = async (teacherLevel, guestLevel) => {
    const { teacher, code } = await classRoom(srv, {}, teacherLevel), guest = await join(srv, code, 'Lucía', guestLevel);
    teacher.ws.send({ t: 'room_start' });
    const warning = guestLevel === 3 && teacherLevel === 3 ? null : await waitError(teacher.ws, 'players_outdated');
    const { total } = (await waitPhase(guest.ws, 'question', 0)).room.round;
    teacher.ws.send({ t: 'room_leave' });
    return [total, warning?.details.players ?? null];
  };
  assert.deepEqual(await totals(3, 3), [3, null]);
  assert.deepEqual(await totals(3, 2), [2, ['p1']]);
  assert.deepEqual(await totals(2, 3), [2, ['host']]);

  const only = await online(t, [CLOCK, PAY]), { teacher, code } = await classRoom(only);
  await join(only, code, 'Marcos', 2);
  teacher.ws.send({ t: 'room_start' });
  assert.match((await waitError(teacher.ws, 'players_outdated')).message, /recargar la página: Marcos/);
  const other = await classRoom(only, {}, 2);
  await join(only, other.code, 'Eva', 3);
  other.teacher.ws.send({ t: 'room_start' });
  await waitError(other.teacher.ws, 'client_outdated');
});

test('reinicio a media pregunta: clase, sala y batalla siguen con lo que cada cual había puesto; sin esas preguntas, el servidor arranca igual', async (t) => {
  const game = await restartable(t, { packs: PACKS, timings: { secondMs: 300, restartWaitMs: 3000 } });
  fix(game.srv, [CLOCK, PAY, CLASSIC]);
  const teacher = await game.player({ teacher: true, formats: 3 }), code = await openRoom(game, 'class', teacher);
  const [lucia, marcos] = [await game.guest(code, 'Lucía', { formats: 3 }), await game.guest(code, 'Marcos', { formats: 3 })];
  const [ana, beto, carla, dario] = [await game.player({ formats: 3 }), await game.player({ formats: 3 }), await game.player({ formats: 3 }), await game.player({ formats: 3 })];
  teacher.ws.send({ t: 'room_start' });
  const before = await waitPhase(lucia.ws, 'question', 0);
  await waitPhase(marcos.ws, 'question', 0);
  send(lucia, before, 265);
  await lucia.ws.waitFor('answer_ack');
  await openRoom(game, 'private', carla, [dario]);
  await readyAndStart(carla, [dario]);
  const mid = await waitPhase(carla.ws, 'question', 0);
  send(carla, mid, 320);
  await carla.ws.waitFor('answer_ack');
  await quickBattle([ana, beto]);
  await game.restart();
  const everyone = [teacher, lucia, marcos, ana, beto, carla, dario];
  for (const who of everyone) await game.rejoin(who);
  assert.deepEqual(essence(lucia.seen).round.question, before.room.round.question);
  assert.deepEqual([lucia.seen.you.answer, carla.seen.you.answer], [265, 320]);
  for (const who of everyone) if (who.seen.room.phase === 'question') assertSealed(who.seen.room);
  teacher.ws.send({ t: 'host_resume' }); // la clase espera, en pausa, a que el profe la reanude
  const GOOD = { [CLOCK.id]: 320, [PAY.id]: [200, 100, 20, 10, 10] };
  const finish = async (who) => {
    for (const done = new Set(); ;) {
      const now = await waitRoom(who.ws, (room, you) => room.phase === 'finished' || (room.phase === 'question' && !room.paused && !you.answered && !done.has(room.round.index)), 15_000);
      if (now.room.phase === 'finished') return now;
      done.add(now.room.round.index);
      const { question } = now.room.round;
      if (question.id in GOOD) send(who, now, GOOD[question.id]); else answer(who.ws, now, true);
    }
  };
  for (const who of everyone) who.ws.send({ t: 'room_resume' });
  await Promise.all([lucia, marcos, ana, beto, carla, dario].map(finish));
  const { reportId } = (await waitRoom(teacher.ws, (r) => r.phase === 'finished')).you;
  const { report } = (await game.get(teacher, `/api/class-reports/${reportId}`)).body;
  assert.deepEqual(report.questions[0].distribution.hands.map((h) => [h.value, h.count]).sort(), [[265, 1], [320, 1]]);
  assert.equal(report.questions[1].correct, 2);

  fix(game.srv, [CLOCK, CLASSIC]);
  const again = await openRoom(game, 'class', teacher), eva = await game.guest(again, 'Eva', { formats: 3 });
  teacher.ws.send({ t: 'room_start' });
  await waitPhase(eva.ws, 'question', 0);
  await game.stop();
  const srv = await game.boot({ packs: PACKS.map(({ handsQuestions, ...def }) => def) });
  assert.deepEqual(srv.ctx.loader.errors, []);
  await game.back(eva);
  eva.ws.send({ t: 'session_get' });
  assert.equal((await eva.ws.waitFor('session')).t, 'session');
});

test('25 alumnos a la vez: todos contestan en el mismo instante, con basura de por medio, y las cuentas salen', { timeout: 60_000 }, async (t) => {
  const srv = await online(t, [CLOCK, PAY], { timings: { secondMs: 100, revealMs: 400 } });
  const { teacher, code } = await classRoom(srv, { questionCount: 5 }), kids = [];
  for (let i = 0; i < 25; i++) kids.push(await join(srv, code, `Alumna ${i + 1}`));
  teacher.ws.send({ t: 'room_start' });
  // los mismos cinco horarios y las mismas cinco formas de pagar, cinco veces cada una; el resto de mensajes no valen
  const hours = [320, 265, 325, 0, null], trays = [[200, 100, 20, 20], [20, 20, 100, 200], [200, 100, 20, 10, 10], [200, 100], []];
  const junk = [719.5, 720, 1440, '320', [320], { n: 320 }, [500], Array(25).fill(1), [200, 200, 200], [[200]], 'toda', -5, 321];
  for (const [index, options] of [[0, hours], [1, trays]]) {
    const open = await at(kids, 'question', index);
    kids.forEach((kid, i) => { send(kid, open[i], junk[i % junk.length]); send(kid, open[i], options[i % 5]); if (i % 5 < 4) send(kid, open[i], options[(i + 1) % 5]); });      // basura, la suya y otra que ya no cuenta; a los últimos se les acaba el tiempo
    const [seen] = await at([teacher], 'reveal', index), { reveal } = seen.room.round, said = Object.fromEntries(reveal.distribution.hands.map((one) => [one.value, [one.count, one.right]]));
    assert.deepEqual([said, reveal.distribution.none], index === 0 ? [{ 320: [5, true], 265: [5, false], 325: [5, false], 0: [5, false] }, 5] : [{ 340: [15, true], 300: [5, false] }, 5]);
    assert.ok(reveal.results.every((one) => one.answer === null), 'ni al corregir se dice qué ha puesto cada cual');
  }
  assert.equal((await waitRoom(teacher.ws, (room) => room.phase === 'finished', 10_000)).room.phase, 'finished');
  for (const kid of kids) assertSecret(kid.ws.messages);
  const answers = kids[0].ws.messages.filter((m) => m.t === 'error').map((m) => m.code);
  assert.ok(answers.length && answers.every((one) => ['validation', 'already_answered', 'wrong_phase'].includes(one)), JSON.stringify(answers));
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM class_reports').get().n, 1);
});

test('el profe, a media pregunta: pausa, apaga el planeta y los modos, y se la salta; lo puesto antes se queda y todo acaba bien', async (t) => {
  const srv = await online(t, [CLOCK, PAY, FEW], { timings: { secondMs: 300, revealMs: 300 } });
  const { teacher, code } = await classRoom(srv), lucia = await join(srv, code, 'Lucía'), marcos = await join(srv, code, 'Marcos'), everyone = [teacher, lucia, marcos];
  const [ana, leo] = [await srv.player({ formats: 3 }), await srv.player({ formats: 3 })];      // y a la vez, una sala privada
  await privateRoom(ana, [leo], { questionCount: 5, seconds: 10 }); await readyAndStart(ana, [leo]);
  teacher.ws.send({ t: 'room_start' });
  const first = await at(everyone, 'question', 0), duel = await at([ana, leo], 'question', 0);
  send(lucia, first[1], 320); await lucia.ws.waitFor('answer_ack');
  teacher.ws.send({ t: 'host_pause' });
  const paused = await waitRoom(marcos.ws, (room) => room.paused); assertSealed(paused.room, 'en pausa');
  send(marcos, paused, 265); await waitError(marcos.ws, 'paused');
  const off = await teacher.client.patch('/api/teacher/control', { packs: { alfa: false }, modes: { private: false, quick: false }, difficulties: { 2: false, 3: false, 4: false } }); assert.equal(off.status, 200, off.text);
  send(ana, duel[0], 320); send(leo, duel[1], 265);
  assert.deepEqual((await at([ana, leo], 'reveal', 0)).map((m) => [m.you.answer, m.room.round.reveal.results.find((one) => one.playerId === m.you.id).correct]), [[320, true], [265, false]], 'la que ya se juega sigue con lo suyo');
  marcos.ws.drain(); teacher.ws.send({ t: 'host_resume' });
  const again = await waitRoom(marcos.ws, (room) => !room.paused); assert.equal(again.room.phase, 'question'); send(marcos, again, 265);
  const seen = await at(everyone, 'reveal', 0); assert.deepEqual([seen[1].you.answer, seen[2].you.answer], [320, 265]);
  const second = await at(everyone, 'question', 1); send(lucia, second[1], [200, 100, 20, 20]); await lucia.ws.waitFor('answer_ack', { where: (m) => m.index === 1 });
  teacher.ws.send({ t: 'host_skip' });      // Marcos estaba contando monedas
  const third = await at(everyone, 'question', 2); assert.deepEqual([third[1].you.answer, third[1].room.round.question.t], [null, 'pay'], 'y se pasa a la siguiente, sin contar esa');
  teacher.ws.send({ t: 'host_end' });
  const { you, room } = await waitRoom(teacher.ws, (one) => one.phase === 'finished'); assert.deepEqual([!!you.reportId, room.results.questionsPlayed], [true, 1]);
  ana.ws.send({ t: 'room_leave' });
  for (const who of [lucia, marcos, ana, leo]) assertSecret(who.ws.messages);
});
