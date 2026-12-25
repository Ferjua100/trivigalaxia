// Contestar haciendo, jugando sin nadie más (docs/HACER.md): partidas, Campaña y jefe, reto diario, repaso, deberes, Seguimiento, informes, última partida,
// pestañas que aún no saben enseñarlo, el contenido que cambia a media pregunta y el juego que se reinicia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { answerText, isNewFormat } from '../../shared/formats.js';
import { handsVerdict } from '../../shared/hands.js';
import { abandon, dayIn, newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { writeContentDir } from '../fixtures/packs.js';
import { correctAnswerFor, startTestServer } from '../helpers.js';
import { BEFORE, HANDS_PACKS, HAND_MADE, NOW, ODD, assertSealed, isHands, onlyFresh } from '../hacer-kit.js';
import { assertNoLeak, fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

async function start(t, opts = {}) {
  const srv = await startTestServer({ packs: HANDS_PACKS, ...opts });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  return srv;
}
const BY_HAND = [{ id: 'alfa', handsQuestions: HAND_MADE }, { id: 'beta' }];
const byHand = (t, opts) => start(t, { packs: BY_HAND, ...opts });
const id = (n) => `alfa-1-${500 + n}`;
/** Las respuestas buenas de las hechas a mano (de `pay`, una cualquiera de las que valen, distinta de la del ejemplo cuando se puede). */
const GOOD = { [id(1)]: 320, [id(2)]: [200, 100, 20, 10, 10], [id(3)]: 1055, [id(4)]: [100, 100, 20, 10, 10], [id(5)]: [200, 50, 20, 10], [id(6)]: 270 };
const goodFor = (q) => GOOD[q.id] ?? correctAnswerFor(q);

/** Una partida con la pregunta `n` de las hechas a mano en juego. */
async function gameWith(srv, n, body = {}) {
  const player = await srv.registerUser();
  onlyFresh(srv, player.id, (q) => q.id === id(n));
  const game = await startGame(player.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...NOW, ...body });
  assert.equal(game.question.id, id(n));
  return { ...player, ...game, send: (answer, more) => player.client.post('/api/games/current/answer', { seq: game.question.seq, answer, ...more }) };
}

test('el reloj entero: tiempo ×2,5, ninguna respuesta rara gasta el intento, 50/50 no, y la corrección con su porqué', async (t) => {
  const srv = await byHand(t);
  installFakeClock(srv.ctx);
  const { client, id: userId, question, send } = await gameWith(srv, 1);
  assertSealed(question);
  assert.deepEqual([question.hands, question.timeLimitMs, question.options], [{ face: 'numeros', step: 5, from: 0, say: 'place' }, 62_500, null]);
  srv.services.inventory.addPowerup(userId, 'fifty', 2);
  const stock = srv.services.inventory.getPowerups(userId).fifty;
  assert.match((await fails(client.post('/api/games/current/powerup', { powerup: 'fifty' }), 400, 'validation')).message, /poner el reloj/);
  assert.equal(srv.services.inventory.getPowerups(userId).fifty, stock);
  for (const odd of [...ODD, 321, 720, [], [100]]) {
    const error = await fails(send(odd), 400, 'validation');
    assert.equal(error.details.field, 'answer', JSON.stringify(odd)?.slice(0, 80));
    assertSealed(error);
  }
  assertSealed((await ok(client.get('/api/games/current?formats=3'))).question);
  const { result } = await ok(send(265));
  assert.deepEqual([result.correct, result.share, result.near, result.points, result.answer, result.correctAnswer, result.texts], [false, 0, false, 0, 265, [320], { t: 'clock', face: 'numeros', right: [320] }]);
  assert.match(handsVerdict(result.texts, result.answer).hint, /cambiado las agujas/);
  const again = await ok(client.get('/api/games/current?formats=3'));
  assert.deepEqual([again.lastQuestion.hands, again.result.texts], [question.hands, result.texts]);
});

test('pagar: tiempo ×3, vale otra combinación, da puntos como las demás; la bandeja vacía es no contestar', async (t) => {
  const srv = await byHand(t);
  const clock = installFakeClock(srv.ctx);
  const pay = await gameWith(srv, 2);
  assert.equal(pay.question.timeLimitMs, 75_000);
  for (const odd of [...ODD, 340, [500], [50, 50], [200, 200, 200]]) await fails(pay.send(odd), 400, 'validation');
  clock.advance(1000);
  const { result } = await ok(pay.send([10, 200, 20, 100, 10]));
  assert.deepEqual([result.correct, result.answer, result.correctAnswer], [true, [200, 100, 20, 10, 10], [200, 100, 20, 20]]);
  assert.ok(result.points >= 100, String(result.points));

  const few = await gameWith(srv, 5), missed = await ok(few.send([200, 20, 20, 20, 10, 10]));
  assert.deepEqual([missed.result.correct, missed.result.texts.fewest], [false, 4]);
  const empty = await gameWith(srv, 4), none = await ok(empty.send([]));
  assert.deepEqual([none.result.correct, none.result.answer, none.result.texts], [false, null, { t: 'pay', amount: 240, way: [200, 20, 20], cost: 260, paid: 500 }]);
  // Se acaba el tiempo: cuenta como no contestada, no como un error.
  const late = await gameWith(srv, 2);
  clock.advance(90_000);
  assert.equal((await ok(late.send([200, 100, 20, 20]))).result.timedOut, true);
});

test('escudo: otra oportunidad sin decir la buena ni cómo se explica', async (t) => {
  const srv = await byHand(t), { client, send } = await gameWith(srv, 2);
  await ok(client.post('/api/games/current/powerup', { powerup: 'shield' }));
  const missed = await ok(send([200, 100, 20, 10]));
  assertNoLeak(missed);
  assert.deepEqual([missed.result.retry, missed.result.correctAnswer, missed.result.texts, missed.result.explanation ?? null], [true, null, undefined, null]);
  assertSealed(missed.question);
  const right = await ok(client.post('/api/games/current/answer', { seq: missed.question.seq, answer: [200, 100, 20, 20] }));
  assert.deepEqual([right.result.correct, right.result.texts.t], [true, 'pay']);
});

test('dónde salen: partida, supervivencia, Campaña y jefe, reto diario; nunca en Contrarreloj ni en la Escalera', async (t) => {
  const srv = await start(t), { client, id: userId } = await srv.registerUser();
  let seen = [];
  const look = ({ questions, end }) => { seen.push(...questions.filter(isHands)); return { questions, end }; };
  for (let i = 0; i < 12 || seen.length < 3; i++) {
    assert.ok(i < 40, 'no salen');
    const { questions, end } = look(await playToEnd(client, (await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 + (i % 3), ...NOW })).question));
    assert.ok(questions.filter((q) => isNewFormat(q.t)).length <= 3);
    assert.equal(end.summary.correct, 10);
  }
  seen = [];
  for (let level = 1; level <= 10; level++) look(await playToEnd(client, (await startGame(client, { mode: 'adventure', packId: 'alfa', level, ...NOW })).question));
  for (let i = 0; i < 30 && !seen.length; i++) look(await playToEnd(client, (await startGame(client, { mode: 'adventure', packId: 'alfa', level: 10, ...NOW })).question));
  assert.ok(seen.length, 'en la Campaña también');
  for (const mode of ['timeattack', 'ladder']) {
    onlyFresh(srv, userId, isHands);
    let { question } = await ok(client.post('/api/games', { mode, packIds: ['alfa'], difficulty: 1, views: 99, ...NOW }));
    for (let i = 0; i < 6; i++) {
      assert.ok(['multiple', 'truefalse'].includes(question.t), `${mode}: ${question.t}`);
      ({ question } = await ok(sendAnswer(client, question, true, { advance: true })));
      if (!question) ({ question } = await ok(client.post('/api/games/current/next')));
    }
    await ok(client.post('/api/games/current/abandon', { views: 99 }));
  }
  const { dailyChallenge } = srv.services;
  let day = 0;
  while (day < 400 && !dailyChallenge.questionsFor(dayIn(srv, day)).some(isHands)) day += 1;
  assert.ok(day < 400);
  installFakeClock(srv.ctx, Date.now() + day * 86_400_000);
  await fails((await srv.login((await srv.registerUser()).username)).post('/api/games', { mode: 'daily', ...BEFORE }), 409, 'client_outdated');
  const ana = await srv.registerUser();
  const { questions, end } = await playToEnd(ana.client, (await startGame(ana.client, { mode: 'daily', ...NOW })).question);
  assert.ok(questions.some(isHands));
  assert.equal(end.summary.correct, questions.length);
});

test('pestaña con formats: 2: nunca salen; con una ya puesta, un error claro; y una partida guardada con nivel 2 sigue sin ellas', async (t) => {
  const srv = await start(t), { client, id: userId } = await srv.registerUser();
  onlyFresh(srv, userId, isHands);
  for (let i = 0; i < 3; i++) assert.ok(!(await playToEnd(client, (await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...BEFORE })).question)).questions.some(isHands));
  srv.db.prepare('DELETE FROM seen_questions WHERE user_id = ?').run(userId);
  onlyFresh(srv, userId, isHands);
  const { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...NOW });
  assert.ok(isHands(question));
  for (const query of ['', '?formats=1', '?formats=2', '?formats=x']) await fails(client.get(`/api/games/current${query}`), 409, 'client_outdated');
  await ok(client.get('/api/games/current?formats=3'));
  await ok(client.get('/api/games/current?formats=99'));
  await ok(client.post('/api/games/current/abandon'));

  let old = (await startGame(client, { mode: 'survival', packIds: ['alfa'], difficulty: 1, ...BEFORE })).question;
  for (let i = 0; i < 25; i++) { assert.ok(!isHands(old)); ({ question: old } = await ok(sendAnswer(client, old, true, { advance: true }))); }
  await ok(client.post('/api/games/current/abandon'));

  srv.db.prepare('DELETE FROM wrong_answers WHERE user_id = ?').run(userId);
  const wrong = (questionId) => srv.services.activity.recordAnswer({ userId, questionId, packId: 'alfa', difficulty: 1, correct: false, ms: 10, mode: 'classic' });
  wrong('alfa-1-501'); wrong('alfa-1-502');
  await fails(client.post('/api/games', { mode: 'review', ...BEFORE }), 409, 'client_outdated');
  await playToEnd(client, (await startGame(client, { mode: 'review', ...NOW })).question);
  const { end } = await playToEnd(client, (await startGame(client, { mode: 'review', ...NOW })).question);
  assert.deepEqual([end.summary.correct, srv.db.prepare('SELECT COUNT(*) AS n FROM wrong_answers WHERE user_id = ?').get(userId).n], [2, 0], 'acertadas dos veces, salen del repaso');
});

test('deberes: vista previa, copia, intento a medias, informe, CSV, ficha y lo que ve cada uno', async (t) => {
  const srv = await byHand(t), profe = await newTeacher(srv), group = await newGroup(profe);
  const [ana, leo, eva] = [await newStudent(srv, group), await newStudent(srv, group), await newStudent(srv, group)];
  const base = { packIds: ['alfa'], difficulty: 1 }, chosen = [id(1), id(2), id(5), id(6), 'alfa-1-001'];
  const preview = (extra) => ok(profe.client.post('/api/groups/homework/preview', { ...base, count: 10, ...extra }));
  // Sin sorteo: se descartan todas menos 7 de las de siempre, así que para llegar a 10 tienen que salir 3 de hacer, y con la pestaña de antes no se llega.
  const usual = srv.services.packs.get('alfa').questions.filter((q) => q.d === 1 && !isHands(q)).map((q) => q.id);
  assert.equal((await preview({ ...NOW, excludeIds: usual.slice(7) })).questions.filter(isHands).length, 3);
  assert.equal((await fails(profe.client.post('/api/groups/homework/preview', { ...base, count: 10, excludeIds: usual.slice(7), ...BEFORE }), 409, 'not_enough_questions')).details.available, 7);
  assert.ok(!(await preview({ ...BEFORE, excludeIds: usual.slice(10) })).questions.some(isHands));
  const { questions } = await preview({ ...NOW, count: 5, keepIds: chosen });
  const [clock, pay] = questions;
  assert.deepEqual([clock.t, clock.a, clock.o, clock.hands.face, clock.solution], ['clock', [320], null, 'numeros', { t: 'clock', face: 'numeros', right: [320] }]);
  assert.deepEqual([pay.t, pay.a, pay.hands.purse[0], pay.solution.amount], ['pay', [200, 100, 20, 20], [200, 2], 340]);

  const { homework: [homework] } = await ok(profe.client.post('/api/groups/homework', { groupIds: [group.id], title: 'Reloj y monedas', ...base, questionIds: questions.map((q) => q.id), dueDay: dayIn(srv, 2) }));
  const copies = JSON.parse(srv.db.prepare('SELECT questions FROM homework').get().questions);
  assert.deepEqual([copies[0].a, copies[1].purse, copies[2].fewest, copies[3].base, copies[3].shift], [['5:20'], '2x2e+2x1e+50c+3x20c+2x10c', true, '3:40', 50]);

  const open = (who, extra = NOW) => who.client.post('/api/games', { mode: 'homework', homeworkId: homework.id, ...extra });
  await fails(open(ana, BEFORE), 409, 'client_outdated');
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM homework_attempts').get().n, 0, 'no se gasta el intento');
  const play = async (who, hour, coins, stopAt = Infinity) => {
    let body = await ok(open(who));
    for (let n = 0; body.question && n < stopAt; n++) {
      assertNoLeak(body);
      const { question } = body;
      const answer = question.id === id(1) ? hour : question.id === id(2) ? coins : goodFor(question);
      body = await ok(sendAnswer(who.client, question, { answer }, { advance: true }));
    }
    return body;
  };
  await play(ana, 265, [200, 100, 20], 2);
  await abandon(ana);
  const end = await play(ana, 265, [200, 100, 20]);
  assert.deepEqual([end.summary.homework.finished, end.summary.homework.correct], [true, 3]);
  assert.equal((await play(leo, 320, [100, 200, 20, 10, 10])).summary.homework.correct, 5);
  await play(eva, null, []);

  const detail = await ok(profe.client.get(`/api/groups/homework/${homework.id}`));
  const of = (n) => detail.questions.find((q) => q.id === id(n));
  assert.deepEqual([of(1).answers, of(1).correct, of(1).a], [3, 1, [320]]);
  assert.deepEqual([of(1).distribution.none, of(1).distribution.hands.map((h) => [h.text, h.count, h.right])], [1, [['Las cinco y veinte', 1, true], ['Las cuatro y veinticinco', 1, false]]]);
  assert.deepEqual(of(2).distribution.hands.map((h) => [h.value, h.count, h.right]), [[340, 1, true], [320, 1, false]]);
  const csv = (await profe.client.get(`/api/groups/homework/${homework.id}/csv`)).text;
  assert.match(csv, /;Las cinco y veinte;33;1;3;Bien: Las cinco y veinte;1;Fallo: Las cuatro y veinticinco;1/);
  assert.match(csv, /3,40 € \(2 € \+ 1 € \+ 2 × 20 cént\.\)/);
  assert.doesNotMatch(csv, /undefined|\[object|NaN/);

  // Seguimiento: las que más falla, con la solución y sin decir de más al alumno.
  const { hardest } = await ok(profe.client.get(`/api/groups/${group.id}/members/${ana.id}?days=all`));
  const hard = Object.fromEntries(hardest.map((q) => [q.id, q]));
  assert.deepEqual([hard[id(1)].answer, hard[id(1)].a, hard[id(1)].solution.right, hard[id(1)].hands.step], ['Las cinco y veinte', [320], [320], 5]);
  assert.match(hard[id(2)].answer, /^3,40 € \(/);
  await ok(profe.client.get(`/api/groups/${group.id}/progress?days=all`));
  assert.equal((await profe.client.get(`/api/groups/${group.id}/progress/csv?days=all`)).status, 200);

  // Manda la copia de los deberes, no el planeta: aunque allí la pregunta cambie después.
  srv.db.prepare('UPDATE homework SET questions = ?').run(JSON.stringify(copies.map((q) => (q.id === id(1) ? { ...q, a: ['4:25'] } : q))));
  const later = (await ok(profe.client.get(`/api/groups/homework/${homework.id}`))).questions.find((q) => q.id === id(1));
  assert.deepEqual([later.a, later.solution.right], [[265], [265]]);
});

test('la última partida se guarda y se vuelve a ver igual, con lo puesto y la buena en palabras', async (t) => {
  const srv = await byHand(t), { client, question } = await gameWith(srv, 1);
  let body = { question };
  while (body.question) {
    const answer = body.question.number === 1 ? 265 : goodFor(body.question);
    body = await ok(sendAnswer(client, body.question, { answer }, { advance: true }));
    assertNoLeak(body);
  }
  const last = (await ok(client.get('/api/games/last'))).result.summary;
  assert.deepEqual(last.answers, body.summary.answers);
  const [first] = last.answers;
  assert.deepEqual([first.t, first.answer, first.correctAnswer, first.hands.face, first.texts.right], ['clock', 265, [320], 'numeros', [320]]);
  assert.deepEqual([answerText(first, first.answer), answerText(first, first.correctAnswer)], ['Las cuatro y veinticinco', 'Las cinco y veinte']);
});

test('el juego se reinicia, o cambia el contenido, con la pregunta puesta: sigue, se corrige con la de ahora, y si ya no está se deja pasar', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-hacer-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const content = writeContentDir(join(dir, 'content'), BY_HAND), config = { DATA_DIR: join(dir, 'data'), CONTENT_DIR: content, PUBLIC_DIR: join(dir, 'public') };
  const write = (questions) => writeFileSync(join(content, 'hands-questions', 'alfa.json'), JSON.stringify({ id: 'alfa', questions }));
  const boot = () => startTestServer({ packs: BY_HAND, config });
  let srv = await boot();
  const [ana, leo, eva] = [await gameWith(srv, 1), await gameWith(srv, 2), await gameWith(srv, 2)];
  await srv.close();

  // Ana: la misma, tal cual. A la de Leo le cambian el monedero.
  write(HAND_MADE.map((q) => (q.id === id(2) ? { ...q, a: 350, purse: '2e+2x1e+50c+20c' } : q)));
  srv = await boot();
  let client = await srv.login(ana.username);
  const { question } = await ok(client.get('/api/games/current?formats=3'));
  assert.deepEqual([question.id, question.hands], [ana.question.id, ana.question.hands]);
  assert.equal((await ok(client.post('/api/games/current/answer', { seq: question.seq, answer: 320 }))).result.correct, true);
  client = await srv.login(leo.username);
  const changed = (await ok(client.get('/api/games/current?formats=3'))).question;
  assert.deepEqual(changed.hands.purse, [[200, 1], [100, 2], [50, 1], [20, 1]]);
  await fails(client.post('/api/games/current/answer', { seq: changed.seq, answer: [200, 200] }), 400, 'validation');
  const { result } = await ok(client.post('/api/games/current/answer', { seq: changed.seq, answer: [200, 100, 50] }));
  assert.deepEqual([result.correct, result.correctAnswer, result.texts.amount], [true, [200, 100, 50], 350]);
  await srv.close();

  // La de Eva desaparece: ni un error del servidor, y se puede seguir.
  rmSync(join(content, 'hands-questions'), { recursive: true });
  srv = await boot();
  t.after(() => srv.close());
  client = await srv.login(eva.username);
  const now = await client.get('/api/games/current?formats=3');
  assert.ok(now.status < 500, now.text);
  const next = await client.post('/api/games/current/next');
  assert.ok(next.status < 500, next.text);
  await ok(client.post('/api/games/current/abandon'));
});

test('paquete de profe: ni la API ni el importador dejan crear una, y lo dicen claro', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv);
  const { pack } = await ok(profe.client.post('/api/custom-packs', { name: 'Horas' }));
  const NOT_YET = 'Las preguntas de poner el reloj y de pagar todavía no se pueden poner en un paquete propio.';
  const own = [{ d: 1, t: 'clock', q: 'Pon las cinco.', a: ['5:00'], x: '' }, { d: 1, t: 'pay', q: 'Paga 1 €.', a: 100, purse: '2x1e', x: '' }];
  for (const q of own) {
    const refused = await profe.client.post(`/api/custom-packs/${pack.id}/questions`, q);
    assert.deepEqual([refused.status, refused.text.includes(NOT_YET)], [400, true], refused.text);
  }
  const url = `/api/custom-packs/${pack.id}/import`, fine = { d: 1, t: 'truefalse', q: 'Un minuto tiene 60 segundos.', a: true, x: '' };
  const csv = 'dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion\n1;vf;Una hora tiene 60 minutos.;;;;;verdadero;\n1;Poner el reloj;Pon las cinco.;;;;;5:00;\n';
  for (const [body, row] of [[{ format: 'csv', data: csv }, 3], [{ format: 'json', data: [fine, own[1]] }, 2]]) {
    const { details } = await fails(profe.client.post(url, body), 400, 'validation');
    assert.deepEqual([details.valid, details.invalid, details.errors.map((e) => [e.row, e.message])], [1, 1, [[row, NOT_YET]]], body.format);
    assert.equal((await ok(profe.client.post(url, { ...body, onlyValid: true }))).imported, 1);
  }
});

test('el profe apaga el planeta, o borra los deberes, con una de estas puesta: se termina y se corrige igual', async (t) => {
  const srv = await byHand(t), profe = await newTeacher(srv), group = await newGroup(profe), ana = await newStudent(srv, group);
  const off = (patch) => ok(profe.client.patch('/api/teacher/control', patch));
  for (const [n, given, good] of [[1, 265, false], [2, [200, 100, 20, 10, 10], true], [6, 270, true]]) {
    const game = await gameWith(srv, n);
    await off({ packs: { alfa: false } });
    assert.equal((await ok(game.client.get('/api/games/current?formats=3'))).question.id, id(n));
    const { result } = await ok(game.send(given)); assert.deepEqual([result.correct, !!result.texts], [good, true]);
    await ok(game.client.post('/api/games/current/abandon'));
    await off({ packs: { alfa: true } });
  }
  const { homework: [homework] } = await ok(profe.client.post('/api/groups/homework', { groupIds: [group.id], title: 'Reloj', packIds: ['alfa'], difficulty: 1, questionIds: [id(1), id(2), id(5), 'alfa-1-001', 'alfa-1-002'], dueDay: dayIn(srv, 2) }));
  let body = await ok(ana.client.post('/api/games', { mode: 'homework', homeworkId: homework.id, ...NOW }));
  await off({ packs: { alfa: false } }); await ok(profe.client.delete(`/api/groups/homework/${homework.id}`));
  while (body.question) { const { question } = body; body = await ok(sendAnswer(ana.client, question, { answer: goodFor(question) }, { advance: true })); }
  assert.deepEqual([body.finished, body.summary.correct], [true, 5]);
});
