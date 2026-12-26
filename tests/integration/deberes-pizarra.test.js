// «Repasamos juntos» (docs/DEBERES.md §13.5): se ve en el proyector, así que no puede llevar ni quién ni cuántos. Y no guarda nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerCalc, classroom, finishAll, forgetsTen, putAssignment, putWork, setPerson, SUBS } from './deberes-resultados-kit.js';

const ok = (res) => { assert.equal(res.status, 200, JSON.stringify(res.body)); return res.body; };
const board = async (client, homework, rest = '') => ok(await client.get(`/api/assignments/${homework.id}/board${rest}`)).items;

test('hasta 8, con 5 respuestas y 3 fallos o más, de más a menos falladas', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 6 }), homework = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['alfa'], count: 15 }] });
  assert.deepEqual(await board(client, homework), [], 'sin nada hecho, vacía');
  for (const [i, student] of students.entries()) finishAll(srv, homework, student, { right: [1, 2, 3, 4, 5, 15][i] });
  const items = await board(client, homework);
  assert.equal(items.length, 8);
  // Falla más quien menos acierta: de la 6.ª a la 15.ª las han fallado 5 de 6; la 3.ª, dos: no sale
  assert.ok(items.every((item) => item.type === 'question' && item.question.q && 'a' in item.question && item.op === null && item.word === null));
  const left = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['alfa'], count: 10 }] });
  for (const student of students.slice(0, 4)) finishAll(srv, left, student, { right: 0 });
  assert.deepEqual(await board(client, left), [], 'con 4 respuestas aún no');
});

test('no dice quién ni cuántos, ni el título de los deberes', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 6, options: { crosswords: true } }), homework = putAssignment(srv, klass, { title: 'Repaso de la semana', tasks: [{ kind: 'questions', packIds: ['alfa'], count: 5 }, { ...SUBS, count: 5 }, { kind: 'crossword', puzzle: 'barrio-01', clues: 'auto' }] });
  for (const student of students) finishAll(srv, homework, student, { right: 3 });
  srv.db.prepare('DELETE FROM assignment_work WHERE task_id = ?').run(homework.tasks.crossword.id);
  for (const student of students) putWork(srv, homework, 'crossword', student, { told: [1] });
  const items = await board(client, homework), text = JSON.stringify(items);
  assert.deepEqual([...new Set(items.map((item) => item.type))].sort(), ['calc', 'question', 'word']);
  for (const key of ['answers', 'correct"', 'wrong', 'distribution', 'userId', 'alias', 'count', 'pct', 'title', 'people']) assert.ok(!text.includes(`"${key}`), `lleva «${key}»`);
  assert.ok(!text.includes('Repaso de la semana'));
  const word = items.find((item) => item.type === 'word').word;
  assert.ok(word.clue && word.answer, 'la palabra, con su pista');
});

test('si se llega desde una frase, las suyas primero; las cuentas llevan sus pasos', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 6 }), homework = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['alfa'], count: 10 }, SUBS] });
  for (const [i, student] of students.entries()) {
    putWork(srv, homework, 'questions', student, { right: 0 });
    answerCalc(srv, homework, homework.tasks.calc, student, i < 4 ? forgetsTen : (op) => op.result);
    setPerson(srv, homework, student, { finished_at: srv.ctx.now() });
  }
  assert.equal((await board(client, homework))[0].type, 'question', 'las más falladas');
  const items = await board(client, homework, '?say=calc:resta-llevando');
  assert.equal(items[0].type, 'calc');
  assert.deepEqual([items[0].steps.kind, items[0].steps.lines.length, items[0].hasSimilar], ['resta', 3, true]);
  assert.ok(items[0].trick);
  assert.equal((await board(client, homework, '?say=calc:inventado'))[0].type, 'question', 'una frase que ya no está no estorba');
});

test('otra parecida: en cuentas siempre hay; nada se guarda', async (t) => {
  const { srv, klass, client, students } = await classroom(t, { people: 5 }), homework = putAssignment(srv, klass, { tasks: [SUBS] }), groupId = klass.group.id;
  for (const student of students) { answerCalc(srv, homework, homework.tasks.calc, student, forgetsTen); setPerson(srv, homework, student, { finished_at: srv.ctx.now() }); }
  const tables = ['assignments', 'assignment_work', 'assignment_people', 'assignment_texts', 'user_kv', 'calc_stats'], state = () => tables.map((table) => srv.db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get()), before = state();
  let [{ op }] = await board(client, homework);
  const seen = new Set([op.text]);
  for (let i = 0; i < 3; i += 1) {
    const { item } = ok(await client.post('/api/assignments/board/similar', { groupId, op }));
    assert.equal(item.type, 'calc');
    const [a, b] = item.op.text.split(' − ').map(Number);
    assert.equal(item.op.result, a - b);
    assert.ok(a % 10 < b % 10 || Math.floor(a / 10) % 10 < Math.floor(b / 10) % 10, 'también llevando');
    assert.notEqual(item.op.text, op.text);
    seen.add(item.op.text);
    ({ op } = item);
  }
  assert.ok(seen.size >= 2);
  assert.deepEqual(state(), before);
  for (const bad of [{ text: '1 − 1', kind: 'resta', level: 3, step: 2 }, { text: 'x', kind: 'nada' }, 7, {}]) assert.equal((await client.post('/api/assignments/board/similar', { groupId, op: bad })).status, 400, JSON.stringify(bad));
  assert.equal(ok(await client.post('/api/assignments/board/similar', { groupId, id: 'no-existe-1' })).item, null);
  assert.equal((await client.post('/api/assignments/board/similar', { groupId: 9999, op })).status, 404);
});
