// Unir, ordenar y escribir jugando (docs/FORMATOS.md): partidas individuales, reto diario, repaso, Campaña, deberes y seguimiento,
// y lo que pasa con las pestañas de la versión anterior (las que no mandan `formats: 1`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DIFFICULTIES, partialPoints } from '../../shared/constants.js';
import { answerText, isNewFormat } from '../../shared/formats.js';
import { correctAnswerFor, startTestServer, wrongAnswerFor } from '../helpers.js';
import { TEST_IMAGES, makeFormatQuestion } from '../fixtures/packs.js';
import { assertNoRefs } from '../imagenes-kit.js';
import { abandon, answerSome, dayIn, newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { assertNoLeak, fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const PACKS = [{ id: 'alfa', formatQuestions: true }, { id: 'beta', formatQuestions: true }, { id: 'gamma', unlock: { type: 'coins', price: 100 } }];
const isNew = (q) => isNewFormat(q.t);
const NEW = { formats: 1 };

async function start(t, opts = {}) {
  const srv = await startTestServer({ packs: PACKS, ...opts });
  t.after(() => srv.close());
  return srv;
}

/** Hace que a ese jugador le toque primero una pregunta que cumpla `want`: las demás de la dificultad, ya vistas. */
function onlyFresh(srv, userId, want, packId = 'alfa') {
  srv.services.questions.markSeen(userId, srv.services.packs.get(packId).questions.filter((q) => !want(q)).map((q) => q.id));
}

/** Empieza una partida rápida con una pregunta de ese tipo en juego. */
async function gameWith(srv, want, { difficulty = 1, ...body } = {}) {
  const player = await srv.registerUser();
  onlyFresh(srv, player.id, want);
  const game = await startGame(player.client, { mode: 'classic', packIds: ['alfa'], difficulty, ...NEW, ...body });
  assert.ok(want(srv.services.questions.getQuestion(game.question.id)), `ha tocado ${game.question.id}`);
  return { ...player, ...game };
}

test('partida rápida: como mucho 3 de 10, ni dos seguidas, y se ven igual al reanudar, al corregir y en el resumen', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  onlyFresh(srv, id, isNew); // aunque sean las únicas sin ver, hay tope
  let { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 2, ...NEW });
  const shown = [];
  let end;
  for (let n = 1; question; n++) {
    assertNoRefs(question);
    shown.push(question);
    const resumed = await ok(client.get('/api/games/current?formats=1'));
    const face = ({ options, left, right, items, ends, kind, unit, image }) => ({ options, left, right, items, ends, kind, unit, image });
    assert.deepEqual(face(resumed.question), face(question), 'al reanudar no se baraja otra vez');
    const body = await ok(sendAnswer(client, question, n % 2 === 0));
    assertNoRefs(body);
    assert.equal(body.result.correct, n % 2 === 0);
    assert.equal(body.result.share, n % 2 === 0 ? 1 : 0);
    assert.deepEqual(body.result.correctAnswer, correctAnswerFor(question));
    if (body.finished) { end = body; break; }
    assert.deepEqual(face((await ok(client.get('/api/games/current?formats=1'))).lastQuestion), face(question));
    ({ question } = await ok(client.post('/api/games/current/next')));
  }
  assert.equal(shown.filter(isNew).length, 3);
  assert.ok(shown.every((q, i) => !i || !isNew(q) || !isNew(shown[i - 1])));
  const last = (await ok(client.get('/api/games/last'))).result.summary;
  assert.deepEqual(last.answers, end.summary.answers, 'lo guardado sale igual que al terminar');
  for (const [i, answer] of last.answers.entries()) {
    assert.deepEqual([answer.left, answer.right, answer.items, answer.kind], [shown[i].left, shown[i].right, shown[i].items, shown[i].kind]);
    assert.equal(answerText(answer, answer.correctAnswer).length > 0, true);
  }
  assert.doesNotMatch(srv.db.prepare("SELECT value FROM user_kv WHERE user_id = ? AND key = 'solo:last'").get(id).value, /\/img\/q\//, 'se guarda la referencia, no la dirección');
});

test('unir: dos veces y media de tiempo, puntos por parejas, sin racha, y respuestas que no valen', async (t) => {
  const srv = await start(t);
  const clock = installFakeClock(srv.ctx);
  const { client, question } = await gameWith(srv, (q) => q.t === 'match' && q.l.length === 4 && q.li);
  assert.equal(question.timeLimitMs, DIFFICULTIES[1].seconds * 2500);
  assert.deepEqual([question.options, question.optionImages, question.left.length, question.right.length], [null, null, 4, 4]);
  assert.ok(question.left.every((card) => /^\/img\/q\//.test(card.image.src)) && question.right.every((card) => card.image === null));

  const send = (answer) => client.post('/api/games/current/answer', { seq: question.seq, answer });
  for (const bad of [true, 0, 'hola', '', {}, [], [0, 1, 2], [0, 0, 1, 2], [0, 1, 2, 4], [0, 1, 2, '3'], [[0], 1, 2, 3], Array(5000).fill(0), Array(5).fill(null), 1e30]) {
    assert.equal((await fails(send(bad), 400, 'validation')).details.field, 'answer');
  }
  assert.equal((await client.post('/api/games/current/answer', `{"seq":${question.seq},"answer":[1e999,0,1,2]}`)).status, 400);
  assert.equal((await fails(client.post('/api/games/current/powerup', { powerup: 'fifty' }), 400, 'validation')).message, 'El 50/50 no se puede usar en preguntas de unir, ordenar, escribir o tocar.');

  // Se acaba el tiempo con dos parejas hechas: el cliente manda lo que haya, dentro de la tolerancia.
  clock.advance(question.timeLimitMs + 500);
  const right = correctAnswerFor(question);
  const { result, game } = await ok(send([right[0], right[1], null, null]));
  assert.deepEqual([result.correct, result.share, result.points, result.streak, result.timedOut], [false, 0.5, 50, 0, false]);
  assert.deepEqual([game.score, game.wrong], [50, 1]);
  assert.deepEqual(result.correctAnswer, right);
});

test('todo a null es no haber contestado, y acertar da los puntos de siempre', async (t) => {
  const srv = await start(t);
  installFakeClock(srv.ctx);
  const first = await gameWith(srv, (q) => q.t === 'match');
  const { result } = await ok(sendAnswer(first.client, first.question, { answer: first.question.left.map(() => null) }));
  assert.deepEqual([result.answer, result.timedOut, result.share, result.points], [null, true, 0, 0]);
  const second = await gameWith(srv, (q) => q.t === 'order' && q.o.length === 5);
  assert.deepEqual((await ok(sendAnswer(second.client, second.question, true))).result.points, 150);
});

test('ordenar con «Doble»; escribir con escudo, «¡Casi!» y tiempo ×1,5', async (t) => {
  const srv = await start(t);
  const order = await gameWith(srv, (q) => q.t === 'order' && q.o.length === 4);
  srv.services.inventory.addPowerup(order.id, 'double', 1);
  await ok(order.client.post('/api/games/current/powerup', { powerup: 'double' }));
  const right = correctAnswerFor(order.question);
  const { result } = await ok(sendAnswer(order.client, order.question, { answer: [right[0], null, null, null] }));
  assert.equal(result.points, partialPoints({ difficulty: 1, share: 0.25, doublePoints: true }));

  const word = await gameWith(srv, (q) => q.kind === 'text');
  assert.deepEqual([word.question.timeLimitMs, word.question.maxLength, word.question.unit], [37_500, 30, null]);
  await ok(word.client.post('/api/games/current/powerup', { powerup: 'shield' }));
  const missed = await ok(sendAnswer(word.client, word.question, { answer: 'camon' }));
  assertNoLeak(missed);
  assert.deepEqual([missed.result.retry, missed.result.share, missed.result.near, missed.result.correctAnswer], [true, null, false, null], 'no se dice nada');
  const second = await ok(sendAnswer(word.client, missed.question, { answer: ' Camon. ' }));
  assert.deepEqual([second.result.correct, second.result.near, second.result.points, second.result.answer, second.result.correctAnswer], [false, true, 0, 'Camon.', 'camión']);
  const number = await gameWith(srv, (q) => q.kind === 'number');
  assert.deepEqual([number.question.maxLength, number.question.unit], [12, 'cm']);
  assert.equal((await ok(sendAnswer(number.client, number.question, { answer: `${correctAnswerFor(number.question)},0 cm` }))).result.correct, true);
});

test('pestaña de la versión anterior: solo preguntas de las de siempre, y un aviso claro donde ya las hay', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  onlyFresh(srv, id, isNew);
  const { questions } = await playToEnd(client, (await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 })).question);
  assert.ok(!questions.some(isNew));

  // Una partida empezada en otra pestaña que sí los admite.
  await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...NEW });
  const outdated = await fails(client.get('/api/games/current'), 409, 'client_outdated');
  assert.match(outdated.message, /Recarga/);
  await ok(client.get('/api/games/current?formats=1'));
  await ok(client.post('/api/games/current/abandon'));

  // Una pregunta de las de siempre fallada antes: el repaso sin `formats` solo trae esas.
  const wrong = (questionId) => srv.services.activity.recordAnswer({ userId: id, questionId, packId: 'alfa', difficulty: 1, correct: false, ms: 10, mode: 'classic' });
  wrong('alfa-1-201');
  await fails(client.post('/api/games', { mode: 'review' }), 409, 'client_outdated');
  wrong('alfa-1-001');
  const review = await startGame(client, { mode: 'review' });
  assert.deepEqual([review.game.total, review.question.id], [1, 'alfa-1-001']);
  await ok(client.post('/api/games/current/abandon'));
  const both = await playToEnd(client, (await startGame(client, { mode: 'review', ...NEW })).question);
  assert.deepEqual(both.questions.map((q) => q.id).sort(), ['alfa-1-001', 'alfa-1-201']);
});

test('reto diario: las mismas para todos, con su tope; la pestaña antigua no lo gasta', async (t) => {
  const srv = await start(t);
  const { dailyChallenge } = srv.services;
  // Un día con alguna de formato nuevo (casi todos).
  let day = 0;
  while (!dailyChallenge.questionsFor(dayIn(srv, day)).some(isNew)) day += 1;
  srv.advanceDays(day);
  const [ana, beto] = [await srv.registerUser(), await srv.registerUser()];
  const planned = dailyChallenge.questionsFor();
  assert.ok(planned.filter(isNew).length <= 3 && planned.every((q, i) => !i || !isNew(q) || !isNew(planned[i - 1])));
  assert.deepEqual(planned.map((q) => q.d), [1, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
  await fails(ana.client.post('/api/games', { mode: 'daily' }), 409, 'client_outdated');
  const seen = [];
  for (const { client } of [ana, beto]) seen.push((await playToEnd(client, (await startGame(client, { mode: 'daily', ...NEW })).question)).questions);
  const board = (qs) => qs.map(({ id, options, left, right, items }) => ({ id, options, left, right, items }));
  assert.deepEqual(board(seen[0]), board(seen[1]), 'y barajadas igual');
});

test('Contrarreloj sin formatos nuevos; Supervivencia y Campaña con ellos y con su tope', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  onlyFresh(srv, id, isNew);
  const play = async (body, max) => {
    let { question } = await startGame(client, { packIds: ['alfa'], packId: 'alfa', difficulty: 1, ...NEW, ...body });
    const seen = [];
    while (question && seen.length < max) { seen.push(question); ({ question } = await ok(sendAnswer(client, question, true, { advance: true }))); }
    if (question) await ok(client.post('/api/games/current/abandon'));
    return seen;
  };
  assert.ok(!(await play({ mode: 'timeattack' }, 15)).some(isNew));
  for (const [body, max] of [[{ mode: 'survival' }, 40], [{ mode: 'adventure', level: 1 }, 20]]) {
    const seen = await play(body, max);
    assert.ok(seen.some(isNew), body.mode);
    for (let i = 0; i < seen.length; i++) assert.ok(seen.slice(i, i + 10).filter(isNew).length <= 3 && !(isNew(seen[i]) && seen[i + 1] && isNew(seen[i + 1])), body.mode);
  }
});

test('paquete de profe solo con formatos nuevos: sin tope, sin Contrarreloj y con aviso en la pestaña antigua', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const types = ['match', 'order', 'write', 'match', 'order', 'write'];
  const bank = types.map((type, i) => ({ ...makeFormatQuestion('taller', 1, i + 1, type), id: `taller:1:${i + 1}`, packId: 'taller:1' }));
  srv.services.questions.registerProvider('taller', { getQuestions: (packId) => (packId === 'taller:1' ? bank : null), getQuestion: (id) => bank.find((q) => q.id === id) ?? null });
  const { customPacks } = srv.services;
  const { requirePlayable, lookOf } = customPacks;
  Object.assign(customPacks, { requirePlayable: (user, packId) => (packId === 'taller:1' ? { id: packId } : requirePlayable(user, packId)), lookOf: (packId) => (packId === 'taller:1' ? { id: packId, name: 'Taller' } : lookOf(packId)) });
  const body = { mode: 'classic', packIds: ['taller:1'], difficulty: 1 };
  await fails(client.post('/api/games', body), 409, 'client_outdated');
  await fails(client.post('/api/games', { ...body, hold: true }), 409, 'client_outdated');
  for (const hold of [false, true]) {
    const refused = await fails(client.post('/api/games', { ...body, ...NEW, mode: 'timeattack', hold }), 409, 'conflict');
    assert.equal(refused.details.reason, 'no_questions');
    assert.match(refused.message, /Contrarreloj/);
  }
  const created = await ok(client.post('/api/games', { ...body, ...NEW }));
  assert.equal(created.game.total, 6);
  let { question } = created;
  const seen = new Set();
  while (question) { seen.add(question.id); ({ question } = await ok(client.post('/api/games/current/answer', { seq: question.seq, answer: wrongAnswerFor(question), advance: true }))); }
  assert.equal(seen.size, 6);
});

test('deberes: propuesta, intento en índices originales, informe por parejas, puestos y equivocadas, CSV y ficha', async (t) => {
  const srv = await start(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const [ana, leo] = [await newStudent(srv, group), await newStudent(srv, group)];
  const preview = (body) => ok(profe.client.post('/api/groups/homework/preview', { packIds: ['alfa'], difficulty: 1, count: 10, ...body }));
  for (let i = 0; i < 15; i++) {
    assert.ok(!(await preview()).questions.some(isNew), 'un profe con la pestaña antigua');
    const { questions, available } = await preview(NEW);
    assert.equal(available, 120);
    assert.ok(questions.filter(isNew).length <= 3);
  }
  // Se queda con tres nuevas y cambia una: la que entra ya no puede ser nueva.
  const chosen = ['alfa-1-202', 'alfa-1-211', 'alfa-1-216'];
  const { questions } = await preview({ ...NEW, keepIds: chosen });
  assert.deepEqual(questions.slice(0, 3).map((q) => q.id), chosen);
  assert.equal(questions.filter(isNew).length, 3);
  assertNoRefs(questions);
  const [match, order, write] = questions;
  assert.deepEqual([match.a, match.o, match.left.map((c) => c.text)], [[0, 1, 2], null, ['Izquierda 1', 'Izquierda 2', 'Izquierda 3']]);
  assert.equal(match.left[0].image.src, `/img/q/${TEST_IMAGES[srv.services.questions.getQuestion(match.id).li[0]].f}`);
  assert.deepEqual([order.a, order.items.map((c) => c.text), order.ends], [[0, 1, 2, 3], ['Paso 1', 'Paso 2', 'Paso 3', 'Paso 4'], ['Primero', 'Último']]);
  assert.deepEqual([write.a, write.kind, write.ok], ['camión', 'text', ['autobús']]);

  const { homework: [homework] } = await ok(profe.client.post('/api/groups/homework', {
    groupIds: [group.id], title: 'Formatos', packIds: ['alfa'], difficulty: 1, questionIds: questions.map((q) => q.id), dueDay: dayIn(srv, 2),
  }));
  const open = (who, extra = NEW) => who.client.post('/api/games', { mode: 'homework', homeworkId: homework.id, ...extra });
  await fails(open(ana, {}), 409, 'client_outdated');
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM homework_attempts').get().n, 0, 'no se empieza ningún intento');

  // Ana: una pareja bien, los dos primeros puestos bien y una palabra casi bien. Lo deja a medias y sigue.
  const answers = {
    [match.id]: (q) => { const right = correctAnswerFor(q); const at = q.left.findIndex((c) => c.text === 'Izquierda 2'); return right.map((to, i) => (i === at ? to : null)); },
    [order.id]: (q) => correctAnswerFor(q).map((to, i) => (i < 2 ? to : null)),
    [write.id]: () => 'camon',
  };
  const answerAll = async (who, decide, count = Infinity) => {
    let body = await ok(open(who));
    let previous = null;
    for (let n = 0; body.question && n < count; n++) {
      assertNoLeak(body);
      const { question } = body;
      assert.equal(question.timeLimitMs, null);
      assert.ok(!(previous && isNew(previous) && isNew(question)), 'ni dos seguidas');
      previous = question;
      body = await ok(sendAnswer(who.client, question, { answer: decide(question) }, { advance: true }));
    }
    return body;
  };
  const anaAnswers = (q) => (answers[q.id] ?? correctAnswerFor)(q);
  await answerAll(ana, anaAnswers, 6);
  await abandon(ana);
  const end = await answerAll(ana, anaAnswers);
  assert.deepEqual([end.summary.homework.finished, end.summary.homework.correct], [true, 7]);
  await answerAll(leo, (q) => (q.id === write.id ? '=puta' : q.id === match.id ? null : correctAnswerFor(q)));
  const saved = JSON.parse(srv.db.prepare('SELECT answers FROM homework_attempts WHERE user_id = ?').get(ana.id).answers);
  const savedOf = (q) => saved.find((a) => a.id === q.id).answer;
  assert.deepEqual([savedOf(match), savedOf(order), savedOf(write)], [[null, 1, null], [0, 1, null, null], 'camon']);

  const detail = await ok(profe.client.get(`/api/groups/homework/${homework.id}`));
  assertNoRefs(detail);
  const line = (q) => { const { answers: n, correct, distribution } = detail.questions.find((x) => x.id === q.id); return { n, correct, distribution }; };
  assert.deepEqual(line(match), { n: 2, correct: 0, distribution: [0, 1, 0] });
  assert.deepEqual(line(order), { n: 2, correct: 1, distribution: [2, 2, 1, 1] });
  assert.deepEqual(line(write), { n: 2, correct: 0, distribution: [{ text: '(texto oculto)', count: 1 }, { text: 'camon', count: 1 }] });

  const csv = (await profe.client.get(`/api/groups/homework/${homework.id}/csv`)).text;
  assert.match(csv, /Izquierda 1 → Derecha 1 · Izquierda 2 → Derecha 2/);
  assert.match(csv, /Paso 1 → Paso 2 → Paso 3 → Paso 4/);
  assert.match(csv, /Fallo: camon;1/);
  assert.doesNotMatch(csv, /puta|undefined|\[object/);

  const { hardest } = await ok(profe.client.get(`/api/groups/${group.id}/members/${ana.id}?days=all`));
  assertNoRefs(hardest);
  assert.deepEqual(hardest.map((q) => [q.id, q.answer]).sort(), [[match.id, answerText({ t: 'match', left: match.left, right: match.right }, match.a)], [order.id, 'Paso 1 → Paso 2 → Paso 3 → Paso 4'], [write.id, 'camión']]);
});

test('un reinicio con una de formato nuevo en juego, y una partida guardada con la versión anterior', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-formatos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const config = { DATA_DIR: dir };
  let srv = await startTestServer({ packs: PACKS, config });
  const ana = await gameWith(srv, (q) => q.t === 'match');
  const leo = await srv.registerUser();
  const old = await startGame(leo.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  onlyFresh(srv, leo.id, isNew);
  // Lo que guardaba la versión anterior: sin `formats` en la partida, ni `t`, `share` y `near` en las respuestas.
  await ok(sendAnswer(leo.client, old.question, true));
  const row = JSON.parse(srv.db.prepare('SELECT state FROM solo_games WHERE user_id = ?').get(leo.id).state);
  delete row.formats;
  for (const entry of row.answers) { delete entry.t; delete entry.share; delete entry.near; }
  await srv.close();
  const { default: Database } = await import('better-sqlite3');
  const { readdirSync } = await import('node:fs');
  const db = new Database(join(dir, readdirSync(dir).find((f) => /\.(db|sqlite)$/.test(f))));
  db.prepare('UPDATE solo_games SET state = ? WHERE user_id = ?').run(JSON.stringify(row), leo.id);
  db.close();

  srv = await startTestServer({ packs: PACKS, config });
  t.after(() => srv.close());
  const back = await srv.login(ana.username);
  const { question } = await ok(back.get('/api/games/current?formats=1'));
  assert.deepEqual([question.id, question.left, question.right], [ana.question.id, ana.question.left, ana.question.right]);
  assert.equal((await ok(sendAnswer(back, question, true))).result.correct, true);
  const leoBack = await srv.login(leo.username);
  await ok(leoBack.get('/api/games/current'));
  const { question: next } = await ok(leoBack.post('/api/games/current/next'));
  const { end, questions } = await playToEnd(leoBack, next);
  assert.ok(!questions.some(isNew));
  assert.deepEqual([end.summary.answers[0].share, end.summary.answers[0].near, end.summary.correct], [1, false, 10]);
});
