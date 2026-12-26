// Resultados, refuerzo, ficha e informe (docs/DEBERES.md §13): la pantalla que puede estar en el proyector no lleva ni un nombre, y las cuentas cuadran.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayIn } from '../deberes-kit.js';
import { addDays } from '../../server/lib/dates.js';
import { answerCalc, classroom, finishAll, forgetsTen, putAssignment, putWork, setPerson, SUBS } from './deberes-resultados-kit.js';

const path = (homework, rest = '') => `/api/assignments/${homework.id}${rest}`;
const ok = (res) => { assert.equal(res.status, 200, JSON.stringify(res.body)); return res.body; };
/** Acaba la parada de cálculo (y los deberes) contestando a mano. */
const doCalc = (srv, homework, student, reply, more) => { answerCalc(srv, homework, homework.tasks.calc, student, reply, more); setPerson(srv, homework, student, { finished_at: more?.at ?? srv.ctx.now(), chest: 'wood' }); };
const right = (op) => op.result;

test('la primera pintura no lleva ni un alias, ni una cara, ni un userId (§21, 15)', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 6, options: { crosswords: true } });
  const homework = putAssignment(srv, klass);
  for (const [i, student] of students.entries()) finishAll(srv, homework, student, { right: i });
  const res = await client.get(path(homework)), body = ok(res);
  assert.deepEqual(Object.keys(body).sort(), ['assignment', 'group', 'more', 'says', 'stops']);
  for (const student of students) for (const name of [student.alias, student.username]) assert.ok(!res.text.includes(`"${name}"`) && !res.text.includes(` ${name} `), `se ha escapado ${name}`);
  const keys = JSON.stringify(body).match(/"([a-zA-Z]+)":/g);
  for (const key of ['userId', 'userIds', 'who', 'alias', 'avatar', 'username']) assert.ok(!keys.includes(`"${key}":`), `lleva «${key}»`);
  // …y al tocar «Ver la lista», sí
  const { people, who } = ok(await client.get(path(homework, '/people')));
  assert.deepEqual(people.map((one) => one.alias), ['Ana', 'Aya', 'Hugo', 'Leo', 'Marcos', 'Nora'], 'por orden alfabético, no por aciertos');
  for (const ids of Object.values(who)) for (const id of ids) assert.ok(students.some((student) => student.id === id));
  for (const id of [body.says, ...body.more].filter((one) => !['fine', 'soon'].includes(one.kind)).map((one) => one.id)) assert.ok(who[id]?.length, `de «${id}» se puede ver a quién`);
});

test('las paradas: preguntas y cuentas de más a menos falladas, y el crucigrama con sus palabras', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 5, options: { crosswords: true } });
  const homework = putAssignment(srv, klass);
  for (const [i, student] of students.entries()) { finishAll(srv, homework, student, { right: 3 + i }); }
  srv.db.prepare('DELETE FROM assignment_work WHERE task_id = ?').run(homework.tasks.crossword.id);
  for (const [i, student] of students.entries()) putWork(srv, homework, 'crossword', student, { stars: i % 4, told: i < 3 ? [2] : [] });
  const { stops } = ok(await client.get(path(homework))), [asked, , calc, crossword] = stops;
  assert.deepEqual(stops.map((stop) => [stop.kind, stop.finished]), [['questions', 5], ['mistakes', 5], ['calc', 5], ['crossword', 5]]);
  const wrong = asked.questions.map((q) => q.answers - q.correct);
  assert.deepEqual(wrong, [...wrong].sort((a, b) => b - a));
  assert.ok(asked.questions[0].q && asked.questions[0].distribution && 'a' in asked.questions[0], 'con su solución: es para su docente');
  assert.equal(calc.questions[0].id.split(':')[0], 'calc');
  assert.ok(calc.questions.every((q) => q.answers === 5 && Number.isInteger(q.result) && q.wrong.reduce((n, one) => n + one.n, 0) <= q.answers - q.correct));
  assert.deepEqual([crossword.words[0].resisted, crossword.words[0].people, crossword.stars], [3, 5, [2, 1, 1, 1]]);
  assert.ok(crossword.words[0].clue, 'con su pista');
  assert.equal(crossword.helps.mean, 0.6);
});

test('«A 4 les cuesta restar llevando»: con su porqué y su ejemplo, y sin rápidas, a ciegas, anuladas ni excusadas', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 8 });
  const homework = putAssignment(srv, klass, { tasks: [SUBS] });
  for (const [i, student] of students.entries()) doCalc(srv, homework, student, i < 4 ? forgetsTen : right);
  const get = async () => ok(await client.get(path(homework)));
  let { says } = await get();
  assert.deepEqual([says.id, says.text, says.why, says.action], ['calc:resta-llevando', 'A 4 les cuesta restar llevando', 'Casi siempre olvidan quitar la decena que abrieron.', 'reinforce']);
  const { text, put, is } = says.sample, [a, b] = text.split(' − ').map(Number);
  assert.deepEqual([Number(is), Number(put)], [a - b, forgetsTen({ a, b })], 'el ejemplo es uno de los suyos, con ese mismo error');
  assert.deepEqual(ok(await client.get(path(homework, '/people'))).who['calc:resta-llevando'].sort((x, y) => x - y), students.slice(0, 4).map((student) => student.id));

  setPerson(srv, homework, students[0], { excused_at: srv.ctx.now() });
  assert.equal((await get()).says.text, 'A 3 les cuesta restar llevando');
  assert.deepEqual([(await get()).assignment.people, (await get()).assignment.done], [7, 7]);
  ok(await client.post(path(homework, `/people/${students[1].id}/again`)));
  ({ says } = await get());
  assert.deepEqual([says.kind, says.text], ['few', 'A 2 les cuesta restar llevando'], 'lo anulado no cuenta, y 2 no son «la clase»');
  srv.db.prepare('UPDATE assignment_work SET answers = replace(answers, \'"ms":6000\', \'"ms":300\') WHERE user_id IN (?, ?)').run(students[2].id, students[3].id);
  assert.equal((await get()).says.kind, 'fine', 'contestado sin mirar, no dice nada de nadie');
});

test('«No lo hemos dado» no se tiene en cuenta', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 6 });
  const homework = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['alfa'], count: 10 }] });
  for (const student of students) finishAll(srv, homework, student, { right: 9 });
  const { says } = ok(await client.get(path(homework)));
  assert.deepEqual([says.kind, says.count], ['question', 6]);
  const id = says.id.slice('question:'.length);
  ok(await client.put('/api/assignments/not-yet', { groupId: klass.group.id, ids: [id], on: true }));
  assert.equal(ok(await client.get(path(homework))).says.kind, 'fine');
});

test('el refuerzo: a toda la clase, a medida, o solo a esas personas. No manda nada', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 8 });
  const homework = putAssignment(srv, klass, { tasks: [SUBS] }), weak = students.slice(0, 4).map((student) => student.id);
  for (const [i, student] of students.entries()) doCalc(srv, homework, student, i < 4 ? forgetsTen : right);
  const count = () => srv.db.prepare('SELECT COUNT(*) FROM assignments').pluck().get();
  const { recipe, people, already } = ok(await client.get(path(homework, '/next?say=calc:resta-llevando')));
  assert.equal(people, 4);
  assert.deepEqual([recipe.audience, recipe.tailored, recipe.groupIds, recipe.note], [{ kind: 'class' }, true, [klass.group.id], '']);
  assert.deepEqual(recipe.tasks, [{ kind: 'calc', ops: ['resta'], tables: [], carry: true, count: 10, shift: 0, pool: null }]);
  assert.deepEqual(recipe.people, Object.fromEntries(weak.map((id) => [id, { shift: -1 }])));
  assert.match(recipe.due.day, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual([recipe.title, already], ['Más restas', true], 'ya hubo unos «Restas», y siguen abiertos');
  assert.doesNotMatch(JSON.stringify(recipe), /refuerzo/i);
  const those = ok(await client.get(path(homework, '/next?say=calc:resta-llevando&to=those'))).recipe;
  assert.deepEqual([those.audience.userIds.sort((a, b) => a - b), those.tasks[0].shift, those.people], [weak, -1, {}]);
  const challenge = ok(await client.get(path(homework, '/next?kind=challenge&to=those')));
  assert.deepEqual([challenge.people, challenge.recipe.tasks[0].shift], [4, 2]);
  assert.equal(count(), 1, 'nada se manda hasta tocar «Mandar»');
  assert.equal((await client.get(path(homework, '/next?say=calc:suma'))).status, 404);
  const whole = ok(await client.get(path(homework, '/next?kind=challenge&to=class'))).recipe;
  assert.deepEqual([whole.audience.kind, Object.values(whole.people).map((one) => one.shift)], ['class', [2, 2, 2, 2]], 'el reto, también a medida');
  // «Mandarle un repaso», desde la ficha: solo a esa persona. A quien no le cuesta nada no se le ofrece
  const ficha = async (student) => ok(await client.get(`/api/assignments/people/${klass.group.id}/${student.id}`)).repair, repair = await ficha(students[0]);
  assert.deepEqual([repair.audience.userIds, repair.tailored, repair.tasks[0].kind, repair.tasks[0].shift], [[weak[0]], true, 'calc', -1]);
  assert.equal(await ficha(students[7]), null);
  assert.equal((await client.post('/api/assignments/preview', { recipe: repair })).status, 200);
  // La receta que sale vale tal cual para mandar
  const sent = await client.post('/api/assignments', { recipe, requestId: 'refuerzo-prueba-0001' });
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
});

test('la ficha: 18 de 20, lo que le sale y lo que le cuesta, y lo que solo ve su docente', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 3 }), [ana, leo] = students, today = dayIn(srv);
  srv.db.prepare('UPDATE class_group_members SET joined_day = ?').run(addDays(today, -80));
  const ago = (days) => srv.ctx.now() - days * 86_400_000, ask = (d) => [{ kind: 'questions', packIds: ['alfa'], count: 15, difficulty: [d] }];
  const one = putAssignment(srv, klass, { tasks: ask(1), dueDay: addDays(today, -20) }), two = putAssignment(srv, klass, { tasks: [SUBS], dueDay: addDays(today, -10) }), open = putAssignment(srv, klass, { tasks: ask(2) }), skipped = putAssignment(srv, klass, { tasks: ask(2), dueDay: addDays(today, -5) });
  finishAll(srv, one, ana, { right: 14, at: ago(20) });
  doCalc(srv, two, ana, forgetsTen, { at: ago(10) });
  const url = `/api/assignments/people/${klass.group.id}/${ana.id}`, report = ok(await client.get(url));
  assert.deepEqual([report.person.alias, report.group.id, report.since], ['Ana', klass.group.id, addDays(today, -80)]);
  assert.deepEqual(report.done, [2, 3], 'el que aún está en plazo no va en contra');
  assert.equal(report.trend, null);
  assert.deepEqual(report.good, [], '14 de 15, pero de las fáciles');
  assert.deepEqual(report.learning.map((line) => line.label), ['restar llevando', 'Asignatura alfa: le salen las primeras, vamos a por las de su curso'].map((text) => text.replace('Asignatura alfa', report.packs[0].name)));
  assert.equal(report.learning[0].hard, true);
  assert.deepEqual(report.tell, [`En ${report.packs[0].name} casi todo han sido preguntas fáciles. La hoja no lo dice: cuéntalo tú si hace falta.`]);
  assert.equal(report.home.length, 2);
  assert.equal(report.assignments.length, 4);
  assert.equal(report.assignments.find((item) => item.id === open.id).status, 'todo');
  // «No hace falta» sale de la cuenta, pero la fila sigue ahí para poder quitarlo
  setPerson(srv, skipped, ana, { excused_at: srv.ctx.now() });
  const after = ok(await client.get(url));
  assert.deepEqual([after.done, after.assignments.find((item) => item.id === skipped.id).excused], [[2, 2], true]);
  assert.deepEqual(ok(await client.get(`/api/assignments/people/${klass.group.id}/${leo.id}`)).done, [0, 3]);
  assert.equal((await client.get(`${url}?from=ayer`)).status, 400);
  assert.deepEqual(ok(await client.get(`${url}?from=${addDays(today, -15)}`)).done, [1, 1], 'el periodo se elige');
  const outsider = await srv.registerUser();
  assert.equal((await client.get(`/api/assignments/people/${klass.group.id}/${outsider.id}`)).status, 404);
});

test('un crucigrama con palabra secreta: las palabras llevan su pista, y la secreta no sale', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 5, options: { crosswords: true } }), puzzle = srv.services.crosswordContent.get('barrio-02');
  const board = { v: 1, m: 'barrio', s: puzzle.secret.w, h: [{ r: puzzle.rows.map(({ w, at }) => [w, at]), g: [puzzle.rows.length] }], q: puzzle.rows.map(({ e, h }) => ({ e, h })) };
  const homework = putAssignment(srv, klass, { tasks: [{ kind: 'crossword', puzzle: null, map: 'barrio', words: puzzle.rows.length, boards: { easy: board, hard: board } }] }), task = homework.tasks.crossword;
  const [first] = puzzle.rows, result = JSON.stringify({ stars: 2, rows: puzzle.rows.map((row, i) => ({ row: i, word: row.w, tries: i ? 0 : 4, letters: 0, told: !i, other: false })) });
  for (const student of students) {
    srv.db.prepare('INSERT INTO assignment_work (task_id, user_id, number, correct, total, score, blind, late, void, started_at, updated_at, finished_at, question_order, answers, result) VALUES (?, ?, 1, ?, ?, 0, 0, 0, 0, 1, 1, ?, \'[]\', \'[]\', ?)')
      .run(task.id, student.id, puzzle.rows.length - 1, puzzle.rows.length, srv.ctx.now(), result);
    setPerson(srv, homework, student, { finished_at: srv.ctx.now(), chest: 'wood' });
  }
  const { stops: [stop], says } = ok(await client.get(path(homework)));
  assert.deepEqual([stop.words[0].word, stop.words[0].resisted, [first.e, first.h].includes(stop.words[0].clue)], [first.w, 5, true]);
  assert.equal(says.kind, 'word');
  assert.ok(!JSON.stringify(stop).includes(`"${puzzle.secret.w}"`));
  const { items } = ok(await client.get(path(homework, '/board')));
  assert.deepEqual([items[0].type, items[0].word.answer], ['word', first.w]);
});

test('los contadores de cada persona cuadran con las tablas, en el seguimiento, la ficha y el CSV (§21, 18)', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 4 }), tasks = [SUBS], base = `/api/groups/${klass.group.id}`;
  const list = [putAssignment(srv, klass, { tasks }), putAssignment(srv, klass, { tasks }), putAssignment(srv, klass, { tasks, to: students.slice(0, 2), audience: 'some' })];
  putAssignment(srv, klass, { tasks, hidden: true });
  finishAll(srv, list[0], students[0]); finishAll(srv, list[1], students[0]); finishAll(srv, list[0], students[1]);
  setPerson(srv, list[2], students[1], { excused_at: srv.ctx.now() });
  const expected = [{ done: 2, total: 3 }, { done: 1, total: 2 }, { done: 0, total: 2 }, { done: 0, total: 2 }];
  const progress = ok(await client.get(`${base}/progress?days=30`));
  for (const [i, student] of students.entries()) {
    assert.deepEqual(progress.students.find((one) => one.userId === student.id).assignments, expected[i], student.alias);
    assert.deepEqual(srv.services.groupProgress.student(klass.teacher.id, klass.group.id, student.id, 30).member.assignments, expected[i]);
  }
  const csv = srv.services.groupProgress.progressCsv(klass.teacher.id, klass.group.id, 30).body.split('\r\n');
  assert.equal(csv.find((line) => line.includes(';Ana;')).split(';').slice(5, 7).join(' de '), '2 de 3');
});

test('la hoja de cálculo: con nombres, sin fórmulas y con lo de cada parada', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 3, options: { crosswords: true } });
  const homework = putAssignment(srv, klass, { tailored: true, levels: { [students[0].id]: 0 } });
  srv.db.prepare("UPDATE class_group_members SET alias = '=2+2' WHERE user_id = ?").run(students[1].id);
  for (const student of students.slice(0, 2)) finishAll(srv, homework, student, { right: 7 });
  const res = await client.get(path(homework, '/csv'));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /deberes-\d+\.csv/);
  const lines = res.text.split('\r\n');
  assert.ok(lines[0].includes('A la primera'));
  assert.ok(res.text.includes("'=2+2"), 'un nombre que empieza por = no se ejecuta');
  assert.ok(lines.some((line) => line.startsWith('Crucigrama;Pista')) && lines.some((line) => /Resultado;Aciertos/.test(line)));
  assert.ok(lines.find((line) => line.includes(';Nora;')).includes('Sin empezar'));
});
