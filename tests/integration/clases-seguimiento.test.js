// Seguimiento de «Mis clases» y datos de la cuenta (exportar y borrar) de profes y alumnos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS } from '../../shared/constants.js';
import { startTestServer, TEST_PASSWORD } from '../helpers.js';
import { answerSome, dayIn, doHomework, fails, mine, newGroup, newStudent, newTeacher, ok, sendHomework, startHomework } from '../clases-kit.js';

async function start(t, now) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  if (now) srv.setNow(now);
  const profe = await newTeacher(srv);
  return { srv, profe, group: await newGroup(profe) };
}

/** Respuestas sueltas de un alumno en un planeta (como si las hubiera jugado en cualquier modo). */
function play(srv, student, packId, { right = 0, wrong = 0, d = 1, from = 1 }) {
  for (let i = 0; i < right + wrong; i++) {
    srv.services.activity.recordAnswer({ userId: student.id, questionId: `${packId}-${d}-${String(from + i).padStart(3, '0')}`, packId, difficulty: d, correct: i < right, ms: 1000, streak: 0, mode: 'classic' });
  }
}

test('seguimiento: solo desde que entró cada alumno, por días, con los temas del peor al mejor', async (t) => {
  const { srv, profe, group } = await start(t);
  const ana = await srv.registerUser();
  play(srv, ana, 'alfa', { wrong: 10 }); // antes de entrar: no lo ve el profe
  srv.advanceDays(1);
  await ok(ana.client.post('/api/groups/join', { code: group.code }));
  play(srv, ana, 'alfa', { right: 8, wrong: 2, from: 50 });
  srv.advanceDays(10);
  const leo = await newStudent(srv, group);
  await newStudent(srv, group); // apuntado que no juega
  play(srv, ana, 'beta', { right: 3, wrong: 7, d: 2 });
  play(srv, leo, 'beta', { right: 1, wrong: 1, d: 3 });
  play(srv, leo, 'gamma', { wrong: GROUPS.minAnswersForTopic - 1 });
  play(srv, await srv.registerUser(), 'beta', { right: 50 }); // no es de la clase

  const get = (days) => ok(profe.client.get(`/api/groups/${group.id}/progress${days === undefined ? '' : `?days=${days}`}`));
  const month = await get();
  assert.deepEqual([month.days, month.from], [30, dayIn(srv, -29)]);
  assert.deepEqual(month.totals, { answers: 26, correct: 12, accuracy: 46, activeStudents: 2, memberCount: 3 });
  assert.deepEqual(month.topics.map((x) => [x.packId, x.answers, x.correct, x.accuracy, x.students, x.enough]), [['beta', 12, 4, 33, 2, true], ['alfa', 10, 8, 80, 1, true], ['gamma', 4, 0, 0, 1, false]]);
  assert.deepEqual([month.topics[0].name, month.topics[0].subject], ['Planeta beta', 'Asignatura beta']);
  const rowOf = (progress, who) => progress.students.find((s) => s.userId === who.id);
  assert.deepEqual(rowOf(month, ana).topics, { alfa: { answers: 10, correct: 8, accuracy: 80 }, beta: { answers: 10, correct: 3, accuracy: 30 } });
  assert.deepEqual(rowOf(month, leo).answers, 6);

  const week = await get(7);
  assert.deepEqual([week.days, week.topics.map((x) => x.packId)], [7, ['beta', 'gamma']]);
  const all = await get('all');
  assert.deepEqual([all.days, all.from, all.totals.answers], ['all', null, 26], 'ni con «todo» se ve lo de antes de entrar');
  await fails(profe.client.get(`/api/groups/${group.id}/progress?days=14`), 400, 'validation');

  // Lista de alumnos: la semana son los últimos 7 días.
  const { members } = await ok(profe.client.get(`/api/groups/${group.id}`));
  const member = members.find((m) => m.userId === ana.id);
  assert.deepEqual([member.week, member.lastPlayedDay], [{ answers: 10, correct: 3, accuracy: 30 }, dayIn(srv)]);

  // Salir y volver a entrar: cuenta desde la nueva entrada.
  srv.advanceDays(1);
  await ok(ana.client.delete(`/api/groups/mine/${group.id}`));
  await ok(ana.client.post('/api/groups/join', { code: group.code }));
  assert.equal(rowOf(await get('all'), ana).answers, 0);
});

test('ficha de un alumno: temas, dificultad, semanas, deberes y preguntas que más falla', async (t) => {
  const { srv, profe, group } = await start(t, '2027-03-10T10:00:00Z'); // miércoles
  const ana = await srv.registerUser();
  play(srv, ana, 'alfa', { wrong: 1, from: 21 }); // fallo anterior a su entrada
  srv.advanceDays(1);
  await ok(ana.client.post('/api/groups/join', { code: group.code }));
  play(srv, ana, 'beta', { wrong: 2, from: 1 });  // verdadero/falso
  play(srv, ana, 'beta', { wrong: 1, from: 1 });
  srv.advanceDays(7);
  play(srv, ana, 'beta', { right: 5, wrong: 1, d: 2, from: 30 });
  const homework = await sendHomework(srv, profe, group);
  const pending = await sendHomework(srv, profe, group, { title: 'Otra' });
  await doHomework(ana, homework);

  const detail = await ok(profe.client.get(`/api/groups/${group.id}/members/${ana.id}?days=all`));
  assert.deepEqual(Object.keys(detail).sort(), ['byDifficulty', 'days', 'hardest', 'homework', 'member', 'topics', 'weeks']);
  assert.deepEqual([detail.member.userId, detail.member.homework], [ana.id, { done: 1, total: 2 }]);
  assert.deepEqual(detail.byDifficulty, [{ d: 1, answers: 8, correct: 5, accuracy: 63 }, { d: 2, answers: 6, correct: 5, accuracy: 83 }, { d: 3, answers: 0, correct: 0, accuracy: null }, { d: 4, answers: 0, correct: 0, accuracy: null }]);
  assert.equal(detail.weeks.length, 8);
  assert.deepEqual(detail.weeks.slice(-2), [
    { week: '2027-W10', from: '2027-03-08', answers: 3, correct: 0, accuracy: 0 },
    { week: '2027-W11', from: '2027-03-15', answers: 11, correct: 10, accuracy: 91 },
  ]);
  assert.deepEqual(detail.homework.map((h) => [h.id, h.status, h.bestPct, h.attempts]), [[pending.id, 'pending', null, 0], [homework.id, 'done', 100, 1]]);
  assert.deepEqual(detail.hardest.map((q) => [q.id, q.wrongCount, q.answer]), [['beta-1-001', 2, 'Verdadero'], ['beta-2-035', 1, 'Correcta 2.35'], ['beta-1-002', 1, 'Falso']]);
  assert.equal(detail.hardest[0].packName, 'Planeta beta');
  const recent = await ok(profe.client.get(`/api/groups/${group.id}/members/${ana.id}?days=7`));
  assert.deepEqual([recent.days, recent.topics.map((x) => [x.packId, x.answers])], [7, [['beta', 6], ['alfa', 5]]]);

  const csv = await profe.client.get(`/api/groups/${group.id}/progress/csv?days=all`);
  assert.match(csv.headers.get('content-disposition'), new RegExp(`filename="seguimiento-clase-${group.id}\\.csv"`));
  const lines = csv.text.replace(/^\uFEFF/, '').split('\r\n');
  assert.equal(lines[0], 'Alumno;Nombre en clase;Respuestas;Aciertos;% de acierto;Deberes hechos;Deberes mandados;Planeta beta (%);Planeta alfa (%)');
  assert.equal(lines[1], `${ana.username};;14;10;71;1;2;56;100`);
  assert.ok(lines.includes('Planeta beta;Asignatura beta;56;5;9;1'));
});

const exported = async (srv, who) => ok(who.client.get('/api/adults/export', await srv.adultHeaders(who.client)));
const remove = async (srv, who) => ok(who.client.post('/api/adults/delete-account', { password: TEST_PASSWORD }, await srv.adultHeaders(who.client)));

test('exportar los datos: el alumno solo recibe lo suyo; el profe, sus clases y deberes sin datos de alumnos', async (t) => {
  const { srv, profe, group } = await start(t);
  const ana = await newStudent(srv, group);
  const leo = await newStudent(srv, group);
  await ok(profe.client.patch(`/api/groups/${group.id}/members/${ana.id}`, { alias: 'Ana 1' }));
  await ok(profe.client.patch(`/api/groups/${group.id}/members/${leo.id}`, { alias: 'Leo 2' }));
  const homework = await sendHomework(srv, profe, group);
  await doHomework(ana, homework);
  await answerSome(leo, await startHomework(leo, homework), { count: 2 });

  const student = await exported(srv, ana);
  assert.deepEqual(student.tables.class_group_members.map((row) => [row.user_id, row.group_id, row.alias]), [[ana.id, group.id, 'Ana 1']]);
  assert.deepEqual(student.tables.homework_attempts.map((row) => [row.user_id, row.homework_id, row.answers.length]), [[ana.id, homework.id, 5]]);
  assert.equal(student.tables.class_groups, undefined, 'la clase es del profe');
  assert.equal(student.tables.homework, undefined, 'los deberes también, con sus soluciones');
  for (const other of [leo.username, 'Leo 2', profe.username, group.code]) assert.equal(JSON.stringify(student).includes(other), false, other);

  const teacher = await exported(srv, profe);
  assert.deepEqual([teacher.tables.class_groups.map((g) => g.id), teacher.tables.homework.map((h) => [h.id, h.questions.length])], [[group.id], [[homework.id, 5]]]);
  assert.equal(teacher.tables.homework_attempts, undefined);
  for (const other of [ana.username, leo.username, 'Ana 1', 'Leo 2']) assert.equal(JSON.stringify(teacher).includes(other), false, other);
});

test('borrar la cuenta: la del alumno se va con sus intentos; la del profe, con clases, deberes e intentos', async (t) => {
  const { srv, profe, group } = await start(t);
  const ana = await newStudent(srv, group);
  const leo = await newStudent(srv, group);
  const homework = await sendHomework(srv, profe, group);
  await doHomework(ana, homework);
  await answerSome(leo, await startHomework(leo, homework), { count: 2 });
  const count = (table) => srv.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

  await remove(srv, ana);
  assert.deepEqual([count('class_group_members'), count('homework_attempts'), count('homework')], [1, 1, 1]);
  assert.deepEqual(srv.services.accountData.remainingRows(ana.id), {});
  const report = await ok(profe.client.get(`/api/groups/homework/${homework.id}`));
  assert.deepEqual([report.results.map((r) => r.userId), report.homework.memberCount], [[leo.id], 1]);

  await remove(srv, profe);
  assert.deepEqual(['class_groups', 'class_group_members', 'homework', 'homework_attempts'].map(count), [0, 0, 0, 0]);
  assert.deepEqual(await mine(leo), { groups: [], homework: [], pending: 0 });
  // Leo estaba a mitad: acaba su partida con normalidad.
  const { body } = await answerSome(leo, await ok(leo.client.get('/api/games/current')));
  assert.deepEqual([body.finished, body.summary.homework.correct], [true, 5]);
  assert.deepEqual(srv.db.pragma('foreign_key_check'), []);
});

test('borrar la cuenta de un alumno con unos deberes en marcha', async (t) => {
  const { srv, profe, group } = await start(t);
  const ana = await newStudent(srv, group);
  await answerSome(ana, await startHomework(ana, await sendHomework(srv, profe, group)), { count: 1 });
  await remove(srv, ana);
  assert.equal(srv.services.games.activeCount(), 0);
  assert.deepEqual(srv.services.accountData.remainingRows(ana.id), {});
});
