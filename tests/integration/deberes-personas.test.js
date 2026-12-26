// Lo que se hace con cada persona (docs/DEBERES.md §5, §13.4 y §21, 6 y 9): más días, otra vez, no hace falta, ¡bien hecho! y quién no los hace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayIn, personRow, workRows } from '../deberes-kit.js';
import { classroom, finishAll, putAssignment, putWork, setPerson, SUBS } from './deberes-resultados-kit.js';

const DAY = 86_400_000, tasks = [{ kind: 'questions', packIds: ['alfa'], count: 10 }, SUBS];
const path = (homework, student = null, rest = '') => `/api/assignments/${homework.id}${student ? `/people/${student.id}` : ''}${rest}`;
const ok = (res) => { assert.equal(res.status, 200, JSON.stringify(res.body)); return res.body; };
const listOf = async (client, homework) => new Map(ok(await client.get(path(homework, null, '/people'))).people.map((one) => [one.alias, one]));

test('la lista: a la primera, luego, arregló, muy deprisa y fuera de plazo', async (t) => {
  const { srv, klass, client, students: [ana, leo, nora, hugo] } = await classroom(t, { people: 4 }), homework = putAssignment(srv, klass, { tasks, tailored: true, levels: { } });
  finishAll(srv, homework, ana, { right: 7 });
  putWork(srv, homework, 'questions', ana, { right: 10, number: 2 });
  setPerson(srv, homework, ana, { fixes: JSON.stringify([{ task: 1, id: 'x', by: 'y', same: false, ok: true, at: 1 }, { task: 1, id: 'z', by: 'y', same: false, ok: false, at: 1 }]) });
  finishAll(srv, homework, leo, { right: 2, late: true });
  srv.db.prepare("UPDATE assignment_work SET answers = replace(answers, '6000', '400') WHERE task_id = ? AND user_id = ?").run(homework.tasks.questions.id, leo.id);
  putWork(srv, homework, 'questions', nora, { right: 2, answered: 4 });
  const people = await listOf(client, homework), stop = homework.tasks.questions.id;
  assert.deepEqual([people.get('Ana').status, people.get('Ana').first, people.get('Ana').best, people.get('Ana').fixed], ['done', { right: 14, total: 20 }, { right: 17, total: 20, times: 2 }, [1, 2]]);
  assert.deepEqual([people.get('Leo').late, people.get('Leo').fast, people.get('Leo').blind], [true, true, [8, 10]]);
  assert.deepEqual([people.get('Nora').status, people.get('Nora').first, people.get('Nora').stops[stop].status, people.get('Nora').stops[stop].right], ['half', null, 'half', 2]);
  assert.deepEqual([people.get('Hugo').status, people.get('Hugo').late, people.get('Hugo').excused], ['todo', false, false]);
  assert.equal(people.get('Ana').stops[stop].counts.reduce((a, b) => a + b, 0), 10, 'cuántas fáciles, medias… a medida');
  void hugo;
});

test('más días a una persona recalcula solo lo suyo (§21, 9)', async (t) => {
  const { srv, klass, client, students: [ana, leo, nora] } = await classroom(t), homework = putAssignment(srv, klass, { tasks, dueDay: dayIn(srv, -2) });
  for (const student of [ana, leo]) finishAll(srv, homework, student, { late: true });
  let { person } = ok(await client.patch(path(homework, ana), { dueDay: dayIn(srv, 1) }));
  assert.deepEqual([person.late, person.dueDay, person.extended], [false, dayIn(srv, 1), true]);
  assert.deepEqual([personRow(srv, homework, ana).late, personRow(srv, homework, leo).late, personRow(srv, homework, leo).due_day], [0, 1, null], 'a los demás, ni tocarlos');
  ({ person } = ok(await client.patch(path(homework, ana), { dueDay: null })));
  assert.deepEqual([person.late, person.dueDay, person.extended], [true, dayIn(srv, -2), false], 'al quitarlo vuelve a la de todos');
  assert.equal(ok(await client.patch(path(homework, nora), { dueDay: dayIn(srv, 3) })).person.late, false);
  for (const dueDay of [dayIn(srv, -3), 'mañana', dayIn(srv, 200), 5]) assert.equal((await client.patch(path(homework, ana), { dueDay })).status, 400, String(dueDay));
  assert.equal((await client.patch(path(homework, ana), {})).status, 400);
});

test('«Que los haga otra vez»: se anula todo, vale la nueva y el cofre no se vuelve a dar', async (t) => {
  const { srv, klass, client, students: [ana, leo] } = await classroom(t, { options: { crosswords: true } }), homework = putAssignment(srv, klass);
  finishAll(srv, homework, ana, { right: 3, late: true });
  setPerson(srv, homework, ana, { fixes: '[{"task":1,"id":"x","by":"y","same":false,"ok":true,"at":1}]' });
  putWork(srv, homework, 'questions', ana, { answered: 2, number: 2 });
  finishAll(srv, homework, leo);
  srv.db.prepare("INSERT INTO crossword_plays (user_id, play, puzzle, created_at, updated_at) VALUES (?, ?, 'barrio-01', 1, 1), (?, ?, 'barrio-01', 1, 1)").run(ana.id, `h-${homework.tasks.crossword.id}`, leo.id, `h-${homework.tasks.crossword.id}`);
  const { person } = ok(await client.post(path(homework, ana, '/again')));
  assert.deepEqual([person.status, person.first, person.late, person.fixed], ['todo', null, false, null]);
  const row = personRow(srv, homework, ana), works = workRows(srv, homework.tasks.questions, ana);
  assert.deepEqual([row.finished_at, row.late, row.fixes, row.chest], [null, 0, null, 'wood']);
  assert.ok(works.every((work) => work.void === 1 && work.finished_at !== null), 'también el que estaba abierto: solo puede haber uno');
  assert.deepEqual(srv.db.prepare("SELECT user_id FROM crossword_plays WHERE play LIKE 'h-%'").pluck().all(), [leo.id]);
  assert.equal((await listOf(client, homework)).get('Leo').status, 'done');
  for (const task of homework.list) putWork(srv, homework, task, ana, { right: 8, number: 3 });
  setPerson(srv, homework, ana, { finished_at: srv.ctx.now() });
  assert.equal((await listOf(client, homework)).get('Ana').stops[homework.tasks.questions.id].right, 8, 'lo nuevo es «a la primera»');
});

test('«No hace falta que los haga»: fuera de las cuentas, y vuelve entero al quitarlo', async (t) => {
  const { srv, klass, client, students: [ana, leo] } = await classroom(t, { people: 3 }), homework = putAssignment(srv, klass, { tasks }), other = putAssignment(srv, klass, { tasks }), closed = putAssignment(srv, klass, { tasks, closed: true });
  finishAll(srv, homework, ana, { right: 6 });
  const counts = () => srv.services.assignments.parts.report.countsOf(klass.group.id).get(ana.id);
  assert.deepEqual(counts(), { done: 1, total: 3 });
  assert.equal(ok(await client.patch(path(homework, ana), { excused: true })).person.excused, true);
  assert.deepEqual(counts(), { done: 0, total: 2 });
  const { assignment } = ok(await client.get(path(homework)));
  assert.deepEqual([assignment.people, assignment.done], [2, 0]);
  const { person } = ok(await client.patch(path(homework, ana), { excused: false }));
  assert.deepEqual([person.excused, person.first, counts()], [false, { right: 12, total: 20 }, { done: 1, total: 3 }]);
  // Para todos los que tenga abiertos: ni el acabado ni el cerrado
  assert.deepEqual(ok(await client.post('/api/assignments/excuse', { groupId: klass.group.id, userId: ana.id })), { changed: 1 });
  assert.deepEqual([homework, other, closed].map((one) => personRow(srv, one, ana).excused_at !== null), [false, true, false]);
  assert.equal(personRow(srv, other, leo).excused_at, null);
});

test('«Ha estado fuera»: el mismo día para todos los abiertos, sin adelantar ninguno', async (t) => {
  const { srv, klass, client, students: [ana, leo] } = await classroom(t);
  const [late, soon, far, done] = [-2, 1, 9, 1].map((days) => putAssignment(srv, klass, { tasks, dueDay: dayIn(srv, days) }));
  finishAll(srv, done, ana);
  assert.deepEqual(ok(await client.post('/api/assignments/away', { groupId: klass.group.id, userId: ana.id, dueDay: dayIn(srv, 5) })), { changed: 2 });
  assert.deepEqual([late, soon, far, done].map((one) => personRow(srv, one, ana).due_day), [dayIn(srv, 5), dayIn(srv, 5), null, null]);
  assert.equal(personRow(srv, soon, leo).due_day, null);
  assert.equal((await client.post('/api/assignments/away', { groupId: klass.group.id, userId: ana.id })).status, 400);
});

test('quién lleva tres seguidos sin abrir, por orden alfabético', async (t) => {
  const { srv, klass, client, students: [ana, leo, nora, hugo, aya] } = await classroom(t, { people: 5 }), idle = async () => ok(await client.get(`/api/assignments/idle?groupId=${klass.group.id}`));
  const list = [-9, -6, -3].map((days) => putAssignment(srv, klass, { tasks, dueDay: dayIn(srv, days) }));
  putAssignment(srv, klass, { tasks });                                              // este aún está en plazo: no cuenta
  finishAll(srv, list[0], ana);                                                       // hizo uno
  putWork(srv, list[2], 'questions', leo, { answered: 1 });                           // abrió el último
  setPerson(srv, list[1], nora, { excused_at: srv.ctx.now() });                       // solo le quedan dos
  const { count, people } = await idle();
  assert.deepEqual([count, people.map((one) => one.alias)], [2, ['Aya', 'Hugo']]);
  assert.deepEqual(Object.keys(people[0]).sort(), ['alias', 'avatar', 'userId']);
  putAssignment(srv, klass, { tasks, dueDay: dayIn(srv, -12) });
  assert.deepEqual((await idle()).people.map((one) => one.alias), ['Aya', 'Hugo', 'Nora'], 'el excusado no cuenta: se mira el de antes');
  setPerson(srv, list[2], aya, { due_day: dayIn(srv, 1) });
  assert.deepEqual((await idle()).people.map((one) => one.alias), ['Aya', 'Hugo', 'Nora']);
  void hugo;
});

test('¡Bien hecho! a todos no pisa lo escrito a mano ni va a quien no los ha leído, y tiene 10 segundos', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 5 }), [ana, leo, nora, hugo] = students, homework = putAssignment(srv, klass, { tasks });
  for (const student of [ana, leo, nora]) finishAll(srv, homework, student);
  finishAll(srv, homework, hugo, { right: 1 });
  srv.db.prepare("UPDATE assignment_work SET answers = replace(answers, '6000', '300') WHERE user_id = ?").run(hugo.id);
  const say = (body) => client.post(path(homework, null, '/feedback'), body), message = (student) => personRow(srv, homework, student).feedback;
  const first = ok(await say({ userIds: [ana.id], text: 'Ven a verme y lo miramos' }));
  assert.deepEqual([first.sent, first.kept], [1, 0]);
  srv.advanceTime(60_000);
  const all = ok(await say({ userIds: 'done', text: '¡Bien hecho!' }));
  assert.deepEqual([all.sent, all.kept], [2, 1]);
  assert.deepEqual(students.map(message), ['Ven a verme y lo miramos', '¡Bien hecho!', '¡Bien hecho!', null, null]);
  assert.ok(personRow(srv, homework, leo).feedback_at > srv.ctx.now() + 8000, 'hasta entonces nadie lo ve');
  assert.ok(personRow(srv, homework, ana).feedback_at < srv.ctx.now());
  assert.deepEqual(ok(await client.post(path(homework, null, '/feedback/undo'))), { ok: true });
  assert.deepEqual(students.map(message), ['Ven a verme y lo miramos', null, null, null, null]);
  assert.equal((await client.post(path(homework, null, '/feedback/undo'))).status, 409);
  // A mano sí se cambia, y deshacer devuelve lo de antes
  ok(await say({ userIds: [ana.id], text: '¡Has mejorado mucho!' }));
  ok(await say({ userIds: [ana.id], text: '¡Bien hecho!' }));
  ok(await client.post(path(homework, null, '/feedback/undo')));
  assert.equal(message(ana), 'Ven a verme y lo miramos', 'dos toques seguidos se deshacen juntos');
  assert.equal(ok(await say({ userIds: [ana.id], text: '' })).sent, 1);
  assert.equal(message(ana), null);
  for (const body of [{ userIds: [], text: 'Hola' }, { userIds: [ana.id], text: 'x'.repeat(141) }, { userIds: [ana.id], text: 'eres un gilipollas' }, { userIds: [ana.id, 999_999], text: 'Hola' }, { text: 'Hola' }]) assert.equal((await say(body)).status, 400, JSON.stringify(body).slice(0, 60));
});

test('lo de otra clase y lo de otro docente no se toca', async (t) => {
  const { srv, klass, client, students: [ana] } = await classroom(t), homework = putAssignment(srv, klass, { tasks });
  const other = await srv.registerUser({ teacher: true }), outsider = await srv.registerUser();
  for (const [method, url, body] of [['get', path(homework)], ['get', path(homework, null, '/people')], ['patch', path(homework, ana), { excused: true }], ['post', path(homework, ana, '/again')], ['post', path(homework, null, '/feedback'), { userIds: [ana.id], text: 'Hola' }], ['post', path(homework, null, '/feedback/undo')], ['get', path(homework, null, '/board')], ['get', path(homework, null, '/csv')], ['get', `/api/assignments/people/${klass.group.id}/${ana.id}`], ['get', `/api/assignments/idle?groupId=${klass.group.id}`]]) {
    assert.equal((await other.client[method](url, body)).status, 404, `${method} ${url}`);
    assert.equal((await ana.client[method](url, body)).status, 403, `${method} ${url}`);
  }
  assert.equal((await client.patch(path(homework, outsider), { excused: true })).status, 404);
  // Quien sale de la clase deja de contar, y si vuelve lo recupera todo
  finishAll(srv, homework, ana);
  srv.db.prepare('DELETE FROM class_group_members WHERE user_id = ?').run(ana.id);
  assert.equal((await listOf(client, homework)).has('Ana'), false);
  assert.equal(srv.services.assignments.parts.report.countsOf(klass.group.id).has(ana.id), false);
});
