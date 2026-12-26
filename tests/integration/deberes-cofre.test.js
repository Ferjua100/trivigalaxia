// Deberes nuevos: el cofre, el clic al azar y el globo (docs/DEBERES.md §9, §11 y §21, integración 5, 7 y 8).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { fails, ok } from '../solo-kit.js';
import { dayIn, finishAll, newClass, personRow, putAssignment, setPerson, workRows } from '../deberes-kit.js';
import { NEW, agenda, answerAll, atHour, chestsOf, path, play, rebootable, startReview, startTask } from '../deberes-jugar.js';

const QUESTIONS = { kind: 'questions', packIds: ['alfa'], count: 5 }, TEN = { ...QUESTIONS, count: 10 }, SUMS = { kind: 'calc', ops: ['resta'], tables: [], count: 5 };
const coins = (srv, who) => srv.services.users.getWallet(who.id).coins;

test('un cofre y solo uno: dos toques, dos pestañas y el servidor reiniciado a mitad', async (t) => {
  const game = await rebootable(t);
  let { srv } = game;
  const klass = await newClass(srv, { people: 1 }), homework = putAssignment(srv, klass, { tasks: [QUESTIONS, SUMS] });
  let [ana] = klass.students;
  await play(srv, ana, homework.tasks.questions);
  await answerAll(srv, ana, await startTask(ana, homework.tasks.calc), { count: 4 });
  [ana] = await game.reboot(ana);
  srv = game.srv;
  const tab = { ...ana, client: await srv.login(ana.username) };
  const { question } = await ok(ana.client.get('/api/games/current?formats=9&sounds=1&views=99'));
  srv.advanceTime(5000);
  const answer = { seq: question.seq, answer: '0', advance: true };
  const all = await Promise.all([ana, ana, tab, tab].map((who) => who.client.post('/api/games/current/answer', answer)));
  assert.ok(all.some(({ status, body }) => status === 200 && body.summary.assignment.chest === 'wood'));
  assert.deepEqual([chestsOf(srv, ana), personRow(srv, homework, ana).chest], [['wood'], 'wood']);
  assert.equal(workRows(srv, homework.tasks.calc, ana).length, 1);
  // Volver a mirar, repetir o repasar no da otro
  await path(ana, homework);
  await play(srv, ana, homework.tasks.calc);
  await answerAll(srv, ana, await startReview(ana, homework));
  assert.deepEqual(chestsOf(srv, ana), ['wood']);
});

test('uno de deberes al día: después, 30 monedas, y el cuarto nada; el tope es el mismo que el de los de antes', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.services.control.update(null, { plans: true, globe: true });      // los dos interruptores salen apagados
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, given = [];
  for (let i = 0; i < 4; i += 1) {
    const { summary } = await play(srv, ana, putAssignment(srv, klass, { tasks: [QUESTIONS] }).tasks.questions);
    given.push([summary.assignment.chest, summary.assignment.bonus]);
  }
  assert.deepEqual(given, [['wood', 0], ['coins', 30], ['coins', 30], ['none', 0]]);
  // Uno de los de antes gasta de la misma cuenta, pero no se lleva el cofre
  srv.advanceDays(1);
  const { createAttempts } = await import('../../server/services/groups/attempts.js');
  assert.ok(createAttempts(srv.ctx).takeBonus(ana.id));
  assert.equal((await play(srv, ana, putAssignment(srv, klass, { tasks: [QUESTIONS] }).tasks.questions)).summary.assignment.chest, 'wood');
  assert.equal((await play(srv, ana, putAssignment(srv, klass, { tasks: [QUESTIONS] }).tasks.questions)).summary.assignment.chest, 'coins');
  assert.equal((await play(srv, ana, putAssignment(srv, klass, { tasks: [QUESTIONS] }).tasks.questions)).summary.assignment.chest, 'none');
});

test('contestar sin leer: el cofre espera a mirar 3 con calma y se da, acierte o no', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.services.control.update(null, { plans: true, globe: true });      // los dos interruptores salen apagados
  const klass = await newClass(srv, { people: 2 }), [ana, leo] = klass.students, homework = putAssignment(srv, klass, { tasks: [TEN] }), task = homework.tasks.questions;
  const random = { ms: 300, right: (n) => n % 4 === 0 };
  const end = await play(srv, ana, task, random);
  assert.deepEqual([end.summary.assignment.done, end.summary.assignment.chest, end.summary.assignment.canFix], [true, 'look', 3]);
  assert.deepEqual([chestsOf(srv, ana), (await path(ana, homework)).chest], [[], 'look']);
  const days = srv.db.prepare('SELECT COUNT(*) FROM answer_stats WHERE user_id = ?').pluck();
  assert.equal(days.get(ana.id), 0, 'las rápidas no entran en las estadísticas');
  // A medias no basta; a la tercera, sí
  const first = await answerAll(srv, ana, await startReview(ana, homework), { count: 2, right: () => false });
  assert.deepEqual([first.body.game.assignment.review.index, chestsOf(srv, ana)], [3, []]);
  await ok(ana.client.post('/api/games/current/abandon', { views: '99' }));
  assert.equal((await path(ana, homework)).canFix, 1);
  const { body } = await answerAll(srv, ana, await startReview(ana, homework), { right: () => false });
  assert.deepEqual([body.summary.assignment.chest, body.rewards.chests, chestsOf(srv, ana)], ['wood', ['wood'], ['wood']]);
  assert.equal((await path(ana, homework)).stops[0].right, 2, 'la nota a la primera es la que era');

  // Quien va deprisa y acierta no espera nunca
  const fast = await play(srv, leo, task, { ms: 300 });
  assert.deepEqual([fast.summary.assignment.chest, fast.summary.assignment.right], ['wood', 10]);
});

test('en 1.º y 2.º no espera nunca, y desde 3.º nunca se queda cerrado', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.services.control.update(null, { plans: true, globe: true });      // los dos interruptores salen apagados
  const blind = { ms: 300, right: () => false };
  const small = await newClass(srv, { people: 1, grade: 2, name: '2.º A' });
  assert.equal((await play(srv, small.students[0], putAssignment(srv, small, { tasks: [TEN] }).tasks.questions, blind)).summary.assignment.chest, 'wood');

  const klass = await newClass(srv, { people: 5 }), [ana, leo, nora, hugo, aya] = klass.students;
  // Con el repaso quitado: mirar 3 sigue funcionando
  const noFixes = putAssignment(srv, klass, { tasks: [TEN], fixes: false });
  assert.equal((await play(srv, ana, noFixes.tasks.questions, blind)).summary.assignment.chest, 'look');
  assert.equal((await answerAll(srv, ana, await startReview(ana, noFixes))).body.summary.assignment.chest, 'wood');
  assert.equal((await path(ana, noFixes)).canFix, 0);
  // Al cerrarlos, los que estaban en espera se entregan
  await play(srv, leo, noFixes.tasks.questions, blind);
  await play(srv, nora, noFixes.tasks.questions, blind);
  srv.services.assignments.parts.finish.closeWaiting(noFixes.id);
  assert.deepEqual([chestsOf(srv, leo), (await path(leo, noFixes)).chest], [['wood'], 'given']);
  // Cerrados sin pasar por ahí (o con el repaso a medias): se puede mirar igual
  setPerson(srv, noFixes, nora, { chest: 'look' });
  srv.db.prepare('UPDATE assignments SET closed_at = ? WHERE id = ?').run(srv.ctx.now(), noFixes.id);
  srv.db.prepare('DELETE FROM chests WHERE user_id = ?').run(nora.id);
  srv.advanceDays(1);
  assert.equal((await answerAll(srv, nora, await startReview(nora, noFixes))).body.summary.assignment.chest, 'wood');
  // Sin nada que enseñar (sus preguntas ya no están): se da al mirar la agenda
  const empty = putAssignment(srv, klass, { tasks: [TEN] });
  await play(srv, hugo, empty.tasks.questions, blind);
  assert.deepEqual(chestsOf(srv, hugo), []);
  srv.db.prepare("UPDATE assignment_tasks SET content = '{\"fixed\":[],\"common\":[],\"bag\":{}}' WHERE id = ?").run(empty.tasks.questions.id);
  assert.deepEqual([(await agenda(hugo)).cards.find(({ id }) => id === empty.id).chest, chestsOf(srv, hugo)], ['given', ['wood']]);
  // Y al pedir el repaso en vez de la agenda
  const other = putAssignment(srv, klass, { tasks: [TEN] });
  await play(srv, aya, other.tasks.questions, blind);
  srv.db.prepare("UPDATE assignment_tasks SET content = '{\"fixed\":[],\"common\":[],\"bag\":{}}' WHERE id = ?").run(other.tasks.questions.id);
  await fails(aya.client.post('/api/games', { mode: 'assignment', review: true, assignmentId: other.id, ...NEW }), 409, 'nothing_to_review');
  assert.deepEqual(chestsOf(srv, aya), ['wood']);
});

test('el globo: cambia de un día para otro, vuela con 3 de cada 4 y se paga una vez a toda la clase', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.services.control.update(null, { plans: true, globe: true });      // los dos interruptores salen apagados
  atHour(srv, 17);
  const { goal } = srv.services.assignments, seen = [];
  const klass = await newClass(srv, { people: 12 }), { students } = klass, night = () => { srv.advanceDays(1); goal.tick(dayIn(srv)); };
  const globe = async (who = students[0]) => (await agenda(who)).globes[0] ?? null;
  assert.equal(await globe(), null, 'sin tanda con globo, no hay');

  // Con 9, 10, 11 y 12 terminados se ve lo mismo
  for (const done of [9, 10, 11, 12]) {
    const homework = putAssignment(srv, klass, { tasks: [QUESTIONS], goal: true, goalNeed: 9 });
    const before = await globe();
    for (const who of students.slice(0, done)) finishAll(srv, homework, who);
    goal.tick(dayIn(srv));
    assert.deepEqual(await globe(), before, 'no cambia hasta el día siguiente');
    night();
    seen.push({ ...(await globe()), flown: 0 });
  }
  assert.ok(seen.every((one) => one.stage === 4));
  assert.equal(new Set(seen.map((one) => JSON.stringify(one))).size, 1);
  assert.equal((await globe()).flown, 4);

  // Cobran todos, también quien no terminó y quien «no le hace falta»; dos por semana como mucho, y una sola vez aunque el reloj insista
  srv.advanceDays(7);
  const more = putAssignment(srv, klass, { tasks: [QUESTIONS], goal: true, goalNeed: 9, dueDay: dayIn(srv, 3) });
  for (const who of students.slice(0, 9)) finishAll(srv, more, who);
  setPerson(srv, more, students[11], { excused_at: srv.ctx.now() });
  const wallets = students.map((who) => coins(srv, who));
  night(); goal.tick(dayIn(srv)); night(); goal.tick(dayIn(srv));
  assert.deepEqual(students.map((who, i) => coins(srv, who) - wallets[i]), students.map(() => 40));
  assert.deepEqual([(await globe()).stage, (await globe()).flown], [0, 5], 'al día siguiente espera uno nuevo');
  assert.equal(srv.db.prepare("SELECT COUNT(*) FROM assignment_people WHERE assignment_id = ? AND goal_at > 0").pluck().get(more.id), 12);
});

test('el globo: las etapas no bajan, una cuenta borrada no lo rompe, y con 7 personas o solo para algunos no hay', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.services.control.update(null, { plans: true, globe: true });      // los dos interruptores salen apagados
  atHour(srv, 17);
  const { goal } = srv.services.assignments, night = () => { srv.advanceDays(1); goal.tick(dayIn(srv)); };
  const klass = await newClass(srv, { people: 12 }), { students } = klass, homework = putAssignment(srv, klass, { tasks: [QUESTIONS], goal: true, goalNeed: 9, dueDay: dayIn(srv, 10) });
  const stage = async () => (await agenda(students[5])).globes[0].stage;
  finishAll(srv, homework, students[0]);
  night();
  assert.equal(await stage(), 0, 'con una persona sola no se mueve: se sabría quién ha sido');
  for (const who of students.slice(1, 5)) finishAll(srv, homework, who);
  night();
  assert.equal(await stage(), 2);
  srv.db.prepare('DELETE FROM users WHERE id = ?').run(students[0].id);
  srv.db.prepare('UPDATE assignment_people SET finished_at = NULL WHERE user_id = ?').run(students[1].id);
  night();
  assert.equal(await stage(), 2, 'nunca baja');
  for (const who of students.slice(1, 9)) finishAllOnce(srv, homework, who);
  night();
  assert.equal(await stage(), 3);
  finishAllOnce(srv, homework, students[9]);
  night();
  assert.equal(await stage(), 4);

  const few = await newClass(srv, { people: 7, name: '4.º C' });
  putAssignment(srv, few, { tasks: [QUESTIONS], goal: true, goalNeed: 6 });
  const partial = await newClass(srv, { people: 9, name: '5.º A' }), some = putAssignment(srv, partial, { tasks: [QUESTIONS], audience: 'some', to: partial.students.slice(0, 8), goal: true, goalNeed: 6 });
  assert.deepEqual([(await agenda(few.students[0])).globes, (await agenda(partial.students[0])).globes], [[], []]);
  // Al mandar a los demás, la tanda es de toda la clase: lo ven también quienes no tenían los primeros
  putAssignment(srv, partial, { tasks: [QUESTIONS], audience: 'rest', to: partial.students.slice(8), batchId: some.batchId });
  assert.deepEqual((await agenda(partial.students[8])).globes.map((one) => one.stage), [0]);
  // Ni en la tarjeta, ni en el camino: solo en la agenda
  assert.ok(!JSON.stringify((await path(partial.students[0], some))).includes('globe'));
});
function finishAllOnce(srv, homework, who) {
  srv.db.prepare('DELETE FROM assignment_work WHERE user_id = ? AND task_id = ?').run(who.id, homework.tasks.questions.id);
  finishAll(srv, homework, who);
}

test('los avisos: uno por visita, dos al día, de 8 a 21, y ninguno pasada la fecha', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.services.control.update(null, { plans: true, globe: true });      // los dos interruptores salen apagados
  atHour(srv, 17);
  const klass = await newClass(srv, { people: 2 }), [ana, leo] = klass.students, put = (dueIn, title) => putAssignment(srv, klass, { tasks: [QUESTIONS], dueDay: dayIn(srv, dueIn), title });
  const next = async (who = ana) => (await agenda(who)).notice, seen = (id, who = ana) => ok(who.client.post('/api/assignments/mine/notice', { id }));
  put(-1, 'Pasados');
  assert.equal(await next(), null);
  const first = put(1, 'Restas'), second = put(4, 'Mates');
  assert.deepEqual(await next(), { id: `new:${second.id}`, kind: 'new', title: null, count: 2, dueDay: null, minutes: null, assignmentId: null, coins: null });
  await seen(`new:${second.id}`);
  assert.equal(await next(), null, 'uno por visita');
  srv.advanceTime(31 * 60_000);
  assert.deepEqual(await next(), { id: `tomorrow:${first.id}`, kind: 'tomorrow', title: 'Restas', count: 1, dueDay: first.dueDay, minutes: 10, assignmentId: first.id, coins: null });
  await seen(`tomorrow:${first.id}`);
  put(5, 'Otros');
  srv.advanceTime(31 * 60_000);
  assert.equal(await next(), null, 'dos al día');
  // Quien ya ha empezado no recibe el de «mañana»
  await seen(`new:${second.id + 1}`, leo);
  await answerAll(srv, leo, await startTask(leo, first.tasks.questions), { count: 1 });
  srv.advanceTime(31 * 60_000);
  assert.equal(await next(leo), null);
  atHour(srv, 22, 0);
  assert.equal(await next(), null, 'de noche no');
  atHour(srv, 9);
  assert.equal((await next()).title, 'Otros');
  await fails(ana.client.post('/api/assignments/mine/notice', { id: 'lo que sea' }), 400, 'validation');
  // El del globo va el primero, y dice si esta vez trae monedas
  setPerson(srv, first, ana, { goal_at: 0 });
  srv.db.prepare('UPDATE assignment_batches SET goal_at = ? WHERE id = ?').run(srv.ctx.now(), first.batchId);
  assert.deepEqual([(await next()).id, (await next()).coins, (await next()).title], [`globe:${first.batchId}`, 0, '3.º B']);
});
