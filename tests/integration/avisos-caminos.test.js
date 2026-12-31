// Una pregunta apagada y otra cambiada por cada camino por el que pasan las preguntas (docs/AVISOS.md §2), y lo que ya estaba en marcha (§5).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_TYPES, fails, ok, questionsIn, report, setup, teacherApi } from '../avisos-kit.js';
import { newClass, putAssignment } from '../deberes-kit.js';
import { NEW, answerAll, startReview, startTask } from '../deberes-jugar.js';
import { sendHomework, startHomework } from '../clases-kit.js';
import { sendAnswer, startGame } from '../solo-kit.js';
import { answer, startOnlineServer, waitPhase } from '../rt-kit.js';
import { TOURNAMENT_CLIENT } from '../../shared/torneo/online.js';

const NEW_TEXT = '¿Cuál es la buena de verdad?';
const current = (who) => ok(who.client.get('/api/games/current?formats=9&sounds=1&views=99'));
const wrong = (srv, who, { id, packId, d }) => srv.db.prepare('INSERT INTO wrong_answers (user_id, question_id, pack_id, difficulty, wrong_count, correct_streak, last_wrong_at, updated_at) VALUES (?, ?, ?, ?, 1, 0, ?, ?)').run(who.id, id, packId, d, srv.ctx.now(), srv.ctx.now());

test('elegir al azar: nunca sale la apagada y la cambiada sale con lo nuevo, en cualquier modo que use pickQuestions', async (t) => {
  const { srv, panel, one, served } = await setup(t), off = one('multiple', 1, 0), changed = one('multiple', 1, 1);
  await ok(panel.off(off.id)); await ok(panel.edit(changed.id, { q: NEW_TEXT }));
  assert.deepEqual([served().has(off.id), served().has(changed.id)], [false, true]);
  const all = srv.services.questions.pickQuestions({ packIds: ['alfa'], difficulty: 1, count: 1000, type: 'multiple' });
  assert.equal(all.find(({ id }) => id === changed.id).q, NEW_TEXT);
  await ok(panel.off(off.id, false));
  assert.ok(served().has(off.id));
});

test('partida empezada: lo que ya ha salido y lo decidido se quedan como estaban, y lo demás es ya lo nuevo', async (t) => {
  const { srv, panel, pupil } = await setup(t), begun = await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const { question } = begun, old = srv.services.packs.original(question.id);
  await ok(panel.edit(question.id, old.t === 'truefalse' ? { q: NEW_TEXT, a: !old.a } : { q: NEW_TEXT, a: (old.a + 1) % 4 }));
  assert.equal((await current(pupil)).question.q, question.q);
  await ok(panel.edit(question.id, { x: 'Una explicación nueva.' }));
  await ok(panel.off(question.id));
  const { result } = await ok(sendAnswer(pupil.client, question, true));
  assert.deepEqual([result.correct, result.explanation], [true, old.x], 'se corrige con la de entonces');
  assert.equal((await current(pupil)).lastQuestion.q, question.q);
  const next = await ok(pupil.client.post('/api/games/current/next'));
  const other = srv.services.packs.published()[0].questions.find(({ id, t: type, d }) => type === 'multiple' && d === 1 && id !== question.id && id !== next.question.id);
  await ok(panel.edit(other.id, { q: NEW_TEXT }));
  assert.equal(srv.db.prepare('SELECT state FROM solo_games').pluck().get().includes(NEW_TEXT), false, 'solo se guarda copia de lo que ya había salido');
});

test('una partida larga que vuelve a sacar una cambiada la enseña y la corrige con la misma', async (t) => {
  const { srv, panel, pupil } = await setup(t), { question } = await startGame(pupil.client, { mode: 'survival', packIds: ['beta'], difficulty: 1 }), old = srv.services.packs.original(question.id);
  await ok(sendAnswer(pupil.client, question, true));
  await ok(panel.edit(question.id, old.t === 'truefalse' ? { a: !old.a } : { q: NEW_TEXT, a: (old.a + 1) % 4 }));
  // Se dan por usadas todas menos esa: la siguiente tiene que ser ella.
  const pick = srv.services.questions.pickQuestions;
  srv.services.questions.pickQuestions = () => [srv.services.questions.getQuestion(question.id)];
  t.after(() => { srv.services.questions.pickQuestions = pick; });
  const next = await ok(pupil.client.post('/api/games/current/next'));
  assert.deepEqual([next.question.id, next.question.q], [question.id, question.q]);
  assert.equal((await ok(sendAnswer(pupil.client, next.question, true))).result.correct, true);
});

test('reto de hoy: la apagada se cambia por otra de su dificultad, la misma para todos; quien ya lo empezó sigue con la suya', async (t) => {
  const { srv, panel, pupil } = await setup(t), { dailyChallenge } = srv.services, before = dailyChallenge.questionsFor(), late = await srv.registerUser();
  const begun = await startGame(pupil.client, { mode: 'daily', formats: 9 }), [first, second] = before;
  await ok(panel.off(first.id)); await ok(panel.edit(second.id, { q: 'Una pregunta cambiada del reto.' }));
  const after = dailyChallenge.questionsFor();
  assert.deepEqual([after.length, after[0].d], [before.length, first.d]);
  assert.ok(!before.some(({ id }) => id === after[0].id));
  assert.deepEqual(after.slice(1).map(({ id }) => id), before.slice(1).map(({ id }) => id));
  assert.deepEqual(JSON.parse(srv.db.prepare("SELECT value FROM app_kv WHERE key = 'daily:questions'").pluck().get()).ids, after.map(({ id }) => id));
  assert.equal((await current(pupil)).question.id, begun.question.id);
  await ok(sendAnswer(pupil.client, begun.question, true));
  assert.equal((await ok(pupil.client.post('/api/games/current/next'))).question.q, second.q);
  assert.equal((await startGame(late.client, { mode: 'daily', formats: 9 })).question.id, after[0].id);
  await ok(panel.off(first.id, false));
  assert.equal(dailyChallenge.questionsFor()[0].id, after[0].id, 'no vuelve al encenderla');
});

test('Repaso: el fallo de una apagada se esconde y vuelve, y el de una cambiada sale con lo nuevo', async (t) => {
  const { srv, panel, pupil, one } = await setup(t), [off, changed] = [one('multiple', 1, 0), one('multiple', 1, 1)], pending = async () => (await ok(pupil.client.get('/api/review'))).pending;
  wrong(srv, pupil, off); wrong(srv, pupil, changed);
  await ok(panel.off(off.id)); await ok(panel.edit(changed.id, { q: NEW_TEXT }));
  assert.deepEqual([await pending(), srv.services.review.count(pupil.id), (await ok(pupil.client.get('/api/me'))).notices.review], [1, 1, 1]);
  assert.deepEqual(srv.services.review.pick(pupil.id).map(({ q }) => q), [NEW_TEXT]);
  await ok(panel.off(off.id, false));
  assert.deepEqual([await pending(), srv.services.review.count(pupil.id)], [2, 2]);
  await ok(panel.off(changed.id)); await ok(panel.off(off.id));
  await fails(pupil.client.post('/api/games', { mode: 'review' }), 409, 'conflict');
});

test('deberes: al azar, buscar, elegidas a mano, «Sus fallos», otra parecida y cuánto se tarda', async (t) => {
  const { srv, teacher, panel, one } = await setup(t), klass = await newClass(srv, { people: 1, teacher }), [ana] = klass.students, { parts } = srv.services.assignments;
  const user = srv.services.users.getById(teacher.id), [off, changed] = [one('multiple', 1, 0), one('multiple', 1, 1)], has = (list, { id }) => list.some((q) => q.id === id);
  const seconds = parts.build.secondsOf(user, 'alfa', 3);
  assert.equal(parts.build.secondsOf(user, 'alfa', 3), seconds, 'se calculan una vez');
  wrong(srv, ana, off); wrong(srv, ana, changed);
  await ok(panel.off(off.id)); await ok(panel.edit(changed.id, { q: NEW_TEXT }));
  assert.notEqual(parts.build.secondsOf(user, 'alfa', 3), seconds);
  assert.deepEqual([has(parts.build.questionsOf(user, 'alfa'), off), parts.build.mayUse(user, off), parts.build.mayUse(user, changed)], [false, false, true]);
  const found = parts.search.questions(user, { q: 'buena de verdad', packIds: ['alfa'] });
  assert.deepEqual(found.questions.map(({ id }) => id), [changed.id]);
  assert.equal(parts.search.questions(user, { q: off.q, packIds: ['alfa'] }).questions.some(({ id }) => id === off.id), false);

  const recipe = (task) => ({ groupIds: [klass.group.id], due: { day: '2031-03-14' }, seed: 7, tasks: [task] }), send = (task, requestId) => teacher.client.post('/api/assignments', { recipe: recipe(task), requestId });
  const byHand = await send({ kind: 'questions', packIds: ['alfa'], count: 5, difficulty: [1], fixed: [off.id] }, 'a-mano-0001');
  assert.deepEqual([byHand.status, byHand.body.error.details], [400, { reason: 'stale_question', ids: [off.id] }]);
  const mistakes = await send({ kind: 'mistakes', packIds: ['alfa'], count: 5 }, 'fallos-0001');
  assert.equal(mistakes.status, 201, mistakes.text);
  const bodies = srv.db.prepare('SELECT body FROM assignment_texts').pluck().all().map((text) => JSON.parse(text));
  assert.ok(has(bodies, changed) && !has(bodies, off));
  assert.equal(bodies.find(({ id }) => id === changed.id).q, NEW_TEXT);

  // «Otra parecida»: con una tabla de mentira, se salta la apagada.
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${srv.config.CONTENT_DIR}/parecidas.json`, JSON.stringify({ similar: { [one('multiple', 1, 5).id]: [off.id, changed.id] } }));
  assert.equal(parts.review.similar(one('multiple', 1, 5).id), changed.id);
});

test('deberes ya mandados, de los nuevos y de los de antes: siguen con la pregunta como estaba', async (t) => {
  const { srv, teacher, panel } = await setup(t), klass = await newClass(srv, { people: 1, teacher }), [ana] = klass.students;
  const recipe = { groupIds: [klass.group.id], due: { day: '2031-03-14' }, seed: 7, tasks: [{ kind: 'questions', packIds: ['alfa'], count: 5, difficulty: [1] }] };
  const sent = await teacher.client.post('/api/assignments', { recipe, requestId: 'mandados-01' });
  assert.equal(sent.status, 201, sent.text);
  srv.advanceTime(20_000);
  const taskId = srv.db.prepare('SELECT id FROM assignment_tasks').pluck().get(), ids = srv.db.prepare('SELECT body FROM assignment_texts').pluck().all().map((text) => JSON.parse(text));
  for (const q of ids) { await ok(panel.edit(q.id, { x: 'Otra explicación distinta.', q: `Pregunta cambiada de ${q.id}.` })); await ok(panel.off(q.id)); }
  const { question } = await startTask(ana, { id: taskId });
  assert.equal(question.q, ids.find(({ id }) => id === question.id).q);
  await ok(ana.client.post('/api/games/current/abandon', { views: NEW.views }));

  const homework = await sendHomework(srv, teacher, klass.group), old = JSON.parse(srv.db.prepare('SELECT questions FROM homework').pluck().get());
  for (const q of old) await ok(panel.off(q.id));
  const begun = await startHomework(ana, homework);
  assert.equal(begun.question.q, old.find(({ id }) => id === begun.question.id).q);
  assert.equal(begun.game.total, 5);
});

test('el repaso de los deberes: con la solución llega el número de verdad de la pregunta, y se puede avisar de ella', async (t) => {
  const { srv, teacher, panel } = await setup(t), klass = await newClass(srv, { people: 1, teacher }), [ana] = klass.students;
  const homework = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['alfa'], count: 5 }] }), task = srv.db.prepare('SELECT id FROM assignment_tasks').get();
  await answerAll(srv, ana, await startTask(ana, task), { right: () => false });
  const begun = await startReview(ana, homework);
  assert.match(begun.question.id, /^fix:/);
  assert.ok(!JSON.stringify(begun.question).includes('report'));
  const { body, results } = await answerAll(srv, ana, begun);
  for (const [i, { reportId }] of results.entries()) {
    assert.ok(srv.services.packs.original(reportId), reportId);
    assert.equal(body.summary.answers[i].reportId, reportId);
  }
  await ok(report(ana, results[0].reportId));
  assert.equal((await panel.list()).items[0].id, results[0].reportId);
});

test('Torneo: la cuenta de preguntas de cada planeta se rehace al apagar y al encender', async (t) => {
  const { teacher, panel, one } = await setup(t), { id } = one('multiple', 1, 0, 'beta');
  const shorts = async () => (await ok(teacher.client.get(`/api/tournaments/options?kind=class&torneo=${TOURNAMENT_CLIENT}`))).packs.find((pack) => pack.id === 'beta').shorts[1];
  const before = await shorts();
  await ok(panel.off(id));
  assert.equal(await shorts(), before - 1);
  await ok(panel.off(id, false));
  assert.equal(await shorts(), before);
});

test('Modo clase: la partida empezada sigue con la suya aunque se cambie o se apague a mitad', async (t) => {
  const srv = await startOnlineServer({ packs: ALL_TYPES });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true }), kid = await srv.player(), panel = teacherApi(teacher), { served } = questionsIn(srv);
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { packIds: ['beta'], difficulty: 1, questionCount: 10 } });
  const { room } = await teacher.ws.waitFor('room');
  kid.ws.send({ t: 'room_join', code: room.code });
  await kid.ws.waitFor('room', { where: (msg) => msg.room.code === room.code });
  teacher.ws.send({ t: 'room_start' });
  const first = await waitPhase(kid.ws, 'question', 0), { question } = first.room.round, old = srv.services.packs.original(question.id);
  await ok(panel.edit(question.id, old.t === 'truefalse' ? { a: !old.a } : { q: NEW_TEXT, a: (old.a + 1) % 4 }));
  await ok(panel.off(question.id));
  assert.equal(served('beta').has(question.id), false);
  answer(kid.ws, first, true);
  const shown = await waitPhase(kid.ws, 'reveal', 0);
  assert.equal(shown.room.round.question.q, question.q);
  assert.ok(shown.room.players.some(({ correctCount, correct, score }) => (correctCount ?? correct ?? score) > 0), JSON.stringify(shown.room.players));
});
