// Deberes nuevos: hacerlos (docs/DEBERES.md §8 y §21, integración 2, 3, 6 y 16).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { fails, ok } from '../solo-kit.js';
import { addStudent, dayIn, finishAll, itemsOf, newClass, personRow, putAssignment, putWork, setPerson, workRows } from '../deberes-kit.js';
import { NEW, agenda, answerAll, atHour, check, leave, path, play, rebootable, startReview, startTask } from '../deberes-jugar.js';

const QUESTIONS = { kind: 'questions', packIds: ['alfa'], count: 5 }, SUMS = { kind: 'calc', ops: ['resta'], tables: [], count: 5 };
const LOST = 'Estos deberes ya no están. Lo que has ganado es tuyo.';
const one = (srv, sql, ...args) => srv.db.prepare(sql).pluck().get(...args);

test('una parada entera: se paga por acertar y por terminar, la agenda avanza y el final dice cuál toca', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, homework = putAssignment(srv, klass, { tasks: [QUESTIONS, SUMS], title: 'Alfa y restas', note: 'Sin prisa.' });

  const start = await startTask(ana, homework.tasks.questions);
  assert.deepEqual([start.game.mode, start.game.total, start.question.timeLimitMs ?? null], ['assignment', 5, null]);
  assert.deepEqual(start.game.assignment, { id: homework.id, taskId: homework.tasks.questions.id, title: 'Alfa y restas', label: homework.tasks.questions.config.label, kind: 'questions', pos: 1, stops: 2, answered: 0, total: 5, review: null });
  const { body } = await answerAll(srv, ana, start, { right: (n) => n <= 4 });
  // 4 aciertos con la dificultad que se paga en 3.º (la 2): 5 monedas y 15 XP cada uno, y 20 XP por la parada
  const calc = homework.tasks.calc;
  assert.deepEqual(body.summary.assignment, { id: homework.id, right: 4, total: 5, xp: 80, coins: 20, left: 1, next: { taskId: calc.id, kind: 'calc', label: 'Restas' }, done: false, chest: null, bonus: 0, canFix: 0 });
  assert.deepEqual([body.summary.earnings.answerCoins, body.summary.earnings.answerXp, body.summary.earnings.completionXp], [20, 60, 20]);

  let card = await path(ana, homework);
  assert.deepEqual([card.status, card.next, card.stops.map(({ status, right }) => [status, right]), card.noteText], ['half', calc.id, [['done', 4], ['todo', undefined]], 'Sin prisa.']);
  const { body: end, results } = await answerAll(srv, ana, await startTask(ana, calc), { right: (n) => n > 2 });
  // 3 cuentas: 1,5 y 6 XP cada una, redondeando el total (4,5 → 5)
  assert.deepEqual([end.summary.assignment.coins, end.summary.assignment.xp, end.summary.assignment.done, end.summary.assignment.chest], [5, 38, true, 'wood']);
  assert.ok(results[0].steps.lines.length && results[0].steps.kind === 'resta', 'tras fallar una cuenta, su truco');
  assert.equal(results[2].steps, undefined);
  assert.deepEqual(end.rewards.chests, ['wood']);
  card = await path(ana, homework);
  assert.deepEqual([card.status, card.chest, card.next, card.canFix, card.canRepeat], ['done', 'given', null, 3, true]);
  assert.equal((await ok(ana.client.get('/api/me'))).homeworkPending ?? 0, 0);

  // Fuera se cuenta como deberes, y las cuentas no son un planeta
  assert.deepEqual(srv.db.prepare('SELECT mode, difficulty, correct, total FROM game_history WHERE user_id = ? ORDER BY id').all(ana.id), [{ mode: 'homework', difficulty: '2', correct: 4, total: 5 }, { mode: 'homework', difficulty: '2', correct: 3, total: 5 }]);
  assert.deepEqual(srv.db.prepare('SELECT DISTINCT pack_id FROM answer_stats WHERE user_id = ?').pluck().all(ana.id), ['alfa']);
  assert.deepEqual(check(await ok(ana.client.get('/api/games/last')).then(({ result }) => result)).summary.assignment.chest, 'wood', 'el último resultado se guarda ya filtrado');
});

test('a trozos: se deja, se sigue en la misma pregunta y no se paga dos veces', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, homework = putAssignment(srv, klass, { tasks: [QUESTIONS, SUMS] }), { questions, calc } = homework.tasks;
  const { body } = await answerAll(srv, ana, await startTask(ana, questions), { count: 2 });
  const busy = await fails(ana.client.post('/api/games', { mode: 'assignment', taskId: calc.id, ...NEW }), 409, 'game_in_progress');
  assert.deepEqual(busy.details, { gameId: body.game.id, mode: 'assignment', assignmentId: homework.id, taskId: questions.id });
  const left = check(await leave(ana));
  assert.deepEqual([left.summary.assignment.right, left.summary.assignment.done, left.summary.assignment.xp], [2, false, 30]);
  assert.equal((await agenda(ana)).cards[0].stops[0].answered, 2);

  const again = await startTask(ana, questions);                                          // con otra a medias también se puede empezar la de cuentas, y volver
  assert.deepEqual([again.question.id, again.game.assignment.answered, again.game.assignment.total], [body.question.id, 2, 5]);
  const { body: end } = await answerAll(srv, ana, again);
  assert.deepEqual([end.summary.assignment.right, end.summary.assignment.total, end.summary.assignment.xp], [5, 5, 3 * 15 + 20]);
  await fails(ana.client.post('/api/games', { mode: 'assignment', taskId: 999_999, ...NEW }), 404, 'not_found');

  // Repetir no paga nada ni cambia lo primero
  const wallet = srv.services.users.getWallet(ana.id), repeat = await play(srv, ana, questions, { right: () => false });
  assert.deepEqual([repeat.summary.assignment.xp, repeat.summary.assignment.coins, repeat.summary.assignment.right], [0, 0, 0]);
  assert.deepEqual(srv.services.users.getWallet(ana.id), wallet);
  assert.deepEqual(workRows(srv, questions, ana).map(({ number, correct }) => [number, correct]), [[1, 5], [2, 0]]);
  assert.equal((await path(ana, homework)).stops[0].right, 5);
});

test('una cuenta tras otra: la tabla del 7 con 20, dejada a la mitad y con el servidor reiniciado, guarda las 20', async (t) => {
  const game = await rebootable(t), klass = await newClass(game.srv, { people: 1 });
  const homework = putAssignment(game.srv, klass, { tasks: [{ kind: 'calc', ops: ['tablas'], tables: [7], count: 20 }] }), task = homework.tasks.calc, total = task.total;
  let [ana] = klass.students;
  assert.ok(total >= 10, `la bolsa de prueba tiene ${total}`);
  // En la tabla del 7 no hay 20 distintas: se repiten, y cada una lleva su posición
  const ops = Array.from({ length: 20 }, (_, i) => task.content.ops[i % total]);
  game.srv.db.prepare('UPDATE assignment_tasks SET total = 20, content = ? WHERE id = ?').run(JSON.stringify({ ...task.content, ops }), task.id);
  await answerAll(game.srv, ana, await startTask(ana, task), { count: 10, right: (n) => n % 5 !== 0 });
  [ana] = await game.reboot(ana);
  const { srv } = game, resumed = check(await ok(ana.client.get('/api/games/current?formats=9&sounds=1&views=99')));
  assert.equal(resumed.game.assignment.taskId, task.id);
  await answerAll(srv, ana, resumed, { count: 4 });
  await leave(ana);
  const { body } = await answerAll(srv, ana, await startTask(ana, task));
  assert.deepEqual([body.summary.assignment.right, body.summary.assignment.total, body.summary.assignment.chest], [18, 20, 'wood']);
  const [row] = workRows(srv, task, ana), answers = JSON.parse(row.answers);
  assert.deepEqual([answers.length, new Set(answers.map(({ id }) => id)).size, row.correct, row.total], [20, 20, 18, 20]);
  // Las monedas de las cuentas se redondean una sola vez, aunque la parada se haga a trozos: 18 × 1,5 = 27
  assert.equal(one(srv, "SELECT SUM(coins) FROM (SELECT coins FROM game_history WHERE user_id = ? AND mode = 'homework')", ana.id) <= 27, true);
});

test('quien no los tiene: lo mismo que un número inventado, sin aviso ni globo rojo', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  atHour(srv, 17);
  const klass = await newClass(srv, { people: 3 }), [ana, leo, nora] = klass.students;
  const homework = putAssignment(srv, klass, { audience: 'some', to: [ana, leo] }), { questions, crossword } = homework.tasks;
  const hidden = putAssignment(srv, klass, { hidden: true });
  setPerson(srv, homework, leo, { excused_at: srv.ctx.now() });
  const asks = (id, task, cross) => [
    ['get', `/api/assignments/mine/${id}`], ['post', `/api/assignments/mine/${id}/message`, {}], ['post', '/api/games', { mode: 'assignment', taskId: task, ...NEW }],
    ['post', '/api/games', { mode: 'assignment', review: true, assignmentId: id, ...NEW }], ['post', '/api/crosswords/plays', { play: `h-${cross}` }], ['get', `/api/crosswords/plays/h-${cross}`],
    ['post', `/api/crosswords/plays/h-${cross}/word`, { row: 0, word: 'PERRO' }], ['post', `/api/crosswords/plays/h-${cross}/help`, { kind: 'clue', row: 0, seen: 0 }],
  ];
  const invented = asks(999_999, 999_999, 999_999);
  for (const [who, id, task, cross] of [[nora, homework.id, questions.id, crossword.id], [leo, homework.id, questions.id, crossword.id], [ana, hidden.id, hidden.tasks.questions.id, hidden.tasks.crossword.id]]) {
    for (const [i, [method, url, body]] of asks(id, task, cross).entries()) {
      const [mine, other] = [await who.client[method](url, body), await who.client[invented[i][0]](invented[i][1], invented[i][2])];
      assert.deepEqual([mine.status, mine.body], [404, { error: { ...mine.body.error, message: LOST } }], url);
      assert.deepEqual(mine.body, other.body, url);
    }
    const { cards, notice } = await agenda(who);
    assert.deepEqual([cards.map(({ id: seen }) => seen), notice?.assignmentId ?? null], who === ana ? [[homework.id], homework.id] : [[], null]);
    assert.equal(srv.services.assignments.pendingCount(who.id), who === ana ? 1 : 0);
  }
  // Al quitarlo, vuelve entera
  setPerson(srv, homework, leo, { excused_at: null });
  assert.equal((await agenda(leo)).cards.length, 1);
});

test('la nota a la primera no cambia al repasar ni al repetir; «Que los haga otra vez» empieza de nuevo y sin segundo cofre', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, homework = putAssignment(srv, klass, { tasks: [QUESTIONS, SUMS] }), { questions, calc } = homework.tasks;
  await play(srv, ana, questions, { right: (n) => n > 2 });
  await play(srv, ana, calc, { right: (n) => n > 1 });
  const firsts = () => [questions, calc].map((task) => workRows(srv, task, ana).find((row) => row.void === 0).correct);
  assert.deepEqual(firsts(), [3, 4]);

  // El repaso: primero la cuenta (mirando la suya y con otra), y al final las que no tienen parecida, la misma y sin enseñarla
  const review = await startReview(ana, homework), { review: at } = review.game.assignment;
  assert.deepEqual([at.index, at.total, at.same, review.game.assignment.kind], [1, 3, false, 'calc']);
  assert.deepEqual([at.about.q, at.about.steps.kind], [itemsOf(srv, homework, calc, ana)[0].op.text, 'resta']);
  assert.notEqual(review.question.q, at.about.q);
  const wrong = one(srv, 'SELECT COUNT(*) FROM wrong_answers WHERE user_id = ?', ana.id);
  const { body } = await answerAll(srv, ana, review, { right: (n) => n < 3 });
  assert.deepEqual([body.summary.assignment.right, body.summary.assignment.total, body.summary.assignment.xp, body.summary.assignment.coins, body.summary.assignment.canFix], [2, 3, 10, 0, 0]);
  assert.equal(one(srv, 'SELECT COUNT(*) FROM wrong_answers WHERE user_id = ?', ana.id), wrong - 1, 'la arreglada sale del Repaso de siempre');
  assert.deepEqual(JSON.parse(personRow(srv, homework, ana).fixes).map(({ task, same, ok: right }) => [task, same, right]), [[calc.id, false, true], [questions.id, true, true], [questions.id, true, false]]);
  assert.equal((await path(ana, homework)).fixed, 2);
  await fails(ana.client.post('/api/games', { mode: 'assignment', review: true, assignmentId: homework.id, ...NEW }), 409, 'nothing_to_review');
  await play(srv, ana, questions);
  assert.deepEqual(firsts(), [3, 4]);

  // Otra vez: con una parada abierta, esa partida se cierra sin contar
  const open = await answerAll(srv, ana, await startTask(ana, questions), { count: 1 });
  srv.db.prepare('UPDATE assignment_work SET void = 1, finished_at = COALESCE(finished_at, ?) WHERE user_id = ?').run(srv.ctx.now(), ana.id);
  setPerson(srv, homework, ana, { finished_at: null });
  const stale = await ana.client.post('/api/games/current/answer', { seq: open.body.question.seq, answer: 0 });
  assert.notEqual(stale.status, 200);
  let card = await path(ana, homework);
  assert.deepEqual([card.status, card.again, card.next, card.chest], ['todo', true, questions.id, 'given']);
  await play(srv, ana, questions);
  const end = await play(srv, ana, calc);
  assert.deepEqual([end.summary.assignment.done, end.summary.assignment.chest, end.rewards.chests], [true, 'none', []]);
  assert.deepEqual(firsts(), [5, 5]);
  card = await path(ana, homework);
  assert.deepEqual([card.again, card.status], [false, 'done']);
});

test('una pregunta con parecida: se mira la suya y sale otra, que no está en ninguna de sus paradas', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, homework = putAssignment(srv, klass, { tasks: [QUESTIONS] }), task = homework.tasks.questions;
  const ids = itemsOf(srv, homework, task, ana).map(({ id }) => id), free = 'alfa-2-050';
  // La primera candidata está en la parada: no vale
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${srv.config.CONTENT_DIR}/parecidas.json`, JSON.stringify({ v: 1, similar: Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % ids.length], free]])) }));
  await play(srv, ana, task, { right: () => false });
  assert.equal(srv.services.assignments.similar(ids[0], { exclude: ids }), free);
  assert.equal(srv.services.assignments.similar(ids[0], { exclude: [...ids, free] }), null);
  const { question, game } = await startReview(ana, homework);
  assert.match(question.q, /2-50/);
  assert.match(question.id, new RegExp(`^fix:${task.id}:1$`));
  const { about, same } = game.assignment.review;
  assert.deepEqual([same, Object.keys(about).sort()], [false, ['q', 'right', 'steps', 'x', 'yours']]);
  assert.ok(about.yours !== about.right && about.x.startsWith('Explicación'));
});

test('en un paquete propio la parecida sale del mismo paquete, y solo si es de quien los mandó', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const pack = async ({ client }, name) => {
    const { id, packId } = (await ok(client.post('/api/custom-packs', { name, emoji: '🌊' }))).pack;
    for (const [d, a, b] of [[2, 12, 5], [1, 30, 8], [3, 21, 9]]) await ok(client.post(`/api/custom-packs/${id}/questions`, { d, t: 'write', kind: 'number', q: `${name}: una cuerda mide ${a} metros y otra ${b}. ¿Cuánto miden juntas?`, a: a + b }));
    return [packId, srv.db.prepare('SELECT id FROM custom_questions WHERE pack_id = ? ORDER BY id').pluck().all(id).map((n) => srv.services.questions.pickQuestions({ userId: null, packIds: [packId], difficulty: [1, 2, 3], count: 9, formats: 9, running: true }).find((q) => q.id.endsWith(`:${n}`)))];
  };
  const mine = await srv.registerUser({ teacher: true }), other = await srv.registerUser({ teacher: true }), { similar } = srv.services.assignments;
  const [packId, [middle, easy]] = await pack(mine, 'Cuerdas largas'), [otherId] = await pack(other, 'Cuerdas largas');
  assert.notEqual(packId, otherId);
  assert.equal(similar(middle.id, { teacherId: mine.id }), easy.id, 'del mismo paquete, y no la más difícil');
  assert.equal(similar(middle.id, { teacherId: mine.id, exclude: [easy.id] }), null, 'antes la misma que una de otro paquete');
  assert.equal(similar(middle.id, { teacherId: other.id }), null, 'el paquete de otra persona no se mira');
});

test('casos raros: cierran a mitad, sale de la clase y vuelve, se borran', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 2 }), [ana, leo] = klass.students, homework = putAssignment(srv, klass, { tasks: [QUESTIONS, SUMS] }), { questions, calc } = homework.tasks;
  // Cierran: la que tiene en marcha se acaba y se guarda; no se empieza otra y no hay cofre
  const { body } = await answerAll(srv, ana, await startTask(ana, questions), { count: 2 });
  srv.db.prepare('UPDATE assignments SET closed_at = ? WHERE id = ?').run(srv.ctx.now(), homework.id);
  const { body: end } = await answerAll(srv, ana, body);
  assert.deepEqual([end.summary.assignment.right, end.summary.assignment.done, end.summary.assignment.chest, end.summary.assignment.next], [5, false, null, null]);
  const closed = await fails(ana.client.post('/api/games', { mode: 'assignment', taskId: calc.id, ...NEW }), 409, 'assignment_closed');
  assert.equal(closed.message, 'Tu profe ya ha cerrado estos deberes. Lo que hiciste está guardado.');
  assert.equal(srv.services.assignments.pendingCount(ana.id), 0);
  assert.deepEqual([(await agenda(ana)).cards.length, (await agenda(leo)).cards.length], [1, 0], 'cerrados: quien no había empezado ya no los ve');
  srv.db.prepare('UPDATE assignments SET closed_at = NULL WHERE id = ?').run(homework.id);

  // Sale de la clase con una abierta: la acaba; al volver, está todo
  const half = await answerAll(srv, leo, await startTask(leo, questions), { count: 1 });
  srv.db.prepare('DELETE FROM class_group_members WHERE user_id = ?').run(leo.id);
  const out = await answerAll(srv, leo, half.body);
  assert.equal(out.body.summary.assignment.right, 5);
  await fails(leo.client.get(`/api/assignments/mine/${homework.id}`), 404, 'not_found');
  await addStudent(srv, klass, 'Leo', leo);
  assert.equal((await path(leo, homework)).stops[0].right, 5);

  // Los borran con la partida en marcha: se termina, y lo ganado es suyo
  const last = await answerAll(srv, leo, await startTask(leo, calc), { count: 1 });
  srv.db.prepare('DELETE FROM assignments WHERE id = ?').run(homework.id);
  const gone = await answerAll(srv, leo, last.body);
  assert.deepEqual([gone.body.summary.assignment.chest, gone.body.summary.assignment.left, gone.body.summary.assignment.coins > 0], [null, 0, true]);
});

test('la agenda: por fecha, lo pasado detrás, lo hecho al final, y los que se llaman igual llevan su día', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, put = (dueIn, title, extra) => putAssignment(srv, klass, { tasks: [QUESTIONS], dueDay: dayIn(srv, dueIn), title, ...extra });
  const past = put(-2, 'Pasados'), old = put(-9, 'Más pasados'), soon = put(1, 'Mates'), later = put(5, 'Mates'), done = put(3, 'Hechos');
  putWork(srv, later, 'questions', ana, { answered: 2 });
  finishAll(srv, done, ana);
  setPerson(srv, past, ana, { due_day: dayIn(srv, 2) });                          // le han dado más días
  setPerson(srv, done, ana, { feedback: '¡Bien!', feedback_at: srv.ctx.now() + 10_000 });
  let body = await agenda(ana);
  assert.deepEqual(body.cards.map(({ id }) => id), [soon.id, past.id, later.id, old.id, done.id]);
  assert.deepEqual(body.cards.map(({ when }) => when)[0], 'tomorrow');
  assert.match(body.cards[0].title, /^Mates \(del (\S+ )?\d+( de \S+)?\)$/);
  assert.notEqual(body.cards[0].title, body.cards[2].title);
  assert.deepEqual([body.cards[1].extended, body.cards[1].dueDay, body.cards[3].when, body.cards[2].status], [true, dayIn(srv, 2), 'past', 'half']);
  assert.equal(srv.services.assignments.pendingCount(ana.id), 3, 'los de más de 7 días tarde no están en el globo rojo');
  assert.deepEqual([body.messages, body.cards[4].message], [0, null], 'el mensaje se puede deshacer 10 segundos: hasta entonces no sale');
  srv.advanceTime(11_000);
  body = await agenda(ana);
  assert.deepEqual([body.messages, body.cards[4].message], [1, { isNew: true }]);
  assert.equal((await path(ana, done)).messageText, '¡Bien!');
  assert.deepEqual(await ok(ana.client.post(`/api/assignments/mine/${done.id}/message`, {})), { ok: true });
  assert.equal((await agenda(ana)).messages, 0);
  assert.equal(body.cards[0].aloud, false);
  await ok(ana.client.post('/api/assignments/mine/voice', { on: true }));
  assert.equal((await agenda(ana)).cards[0].aloud, true);
});
