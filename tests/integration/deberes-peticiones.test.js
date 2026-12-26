// Lo que se pidieron unas partes a otras al juntar los deberes (docs/DEBERES.md §22.6): el «Repaso» de siempre no dice la dificultad de lo que se
// falló en ellos, las cuentas no suben nada de Clásicos, se borran los de una clase de una vez y la estrella se quita por su número.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctAnswerFor, startTestServer } from '../helpers.js';
import { dayIn, newClass, putAssignment, workRows } from '../deberes-kit.js';
import { NEW, play } from '../deberes-jugar.js';

const ok = async (call) => { const res = await call; assert.ok(res.status === 200 || res.status === 201, `${res.status}: ${res.text}`); return res.body; };
const open = async (t, options = {}) => { const srv = await startTestServer(options); t.after(() => srv.close()); return srv; };

test('el «Repaso» de siempre: lo fallado en unos deberes sale sin su dificultad y paga lo de su curso; por dentro se apunta la de verdad', async (t) => {
  const srv = await open(t), klass = await newClass(srv, { people: 2 }), [ana, hugo] = klass.students;
  const homework = putAssignment(srv, klass, { tailored: true, levels: { [ana.id]: 0, [hugo.id]: 6 }, tasks: [{ kind: 'questions', packIds: ['alfa'], count: 10 }] });
  for (const who of [ana, hugo]) await play(srv, who, homework.tasks.questions, { right: () => false });
  const real = (who) => srv.db.prepare('SELECT question_id, difficulty FROM wrong_answers WHERE user_id = ? ORDER BY question_id').all(who.id);
  assert.notDeepEqual(real(ana).map((row) => row.difficulty).sort(), real(hugo).map((row) => row.difficulty).sort(), 'si no, esto no prueba nada');
  const seen = async (who) => {
    let body = await ok(who.client.post('/api/games', { mode: 'review', ...NEW })), log = [];
    assert.ok(body.question, 'hay algo que repasar');
    const before = srv.db.prepare('SELECT difficulty, SUM(answers) AS n FROM answer_stats WHERE user_id = ? GROUP BY difficulty').all(who.id);
    while (body.question) {
      const { question } = body;
      assert.equal(question.d ?? null, null, 'la etiqueta de dificultad');
      srv.advanceTime(6000);
      body = await ok(who.client.post('/api/games/current/answer', { seq: question.seq, answer: correctAnswerFor(question), advance: true }));
      const { points, coins, xp, isCorrect } = body.result;
      log.push({ points, coins, xp, isCorrect });
    }
    assert.ok(!/"(d|difficulty)":[1-4]/.test(JSON.stringify(body.summary?.answers ?? body.answers ?? [])), 'ni en el resumen del final');
    const after = srv.db.prepare('SELECT difficulty, SUM(answers) AS n FROM answer_stats WHERE user_id = ? GROUP BY difficulty').all(who.id);
    return { log, coins: body.rewards?.coins, grew: after.filter((row) => row.n > (before.find((old) => old.difficulty === row.difficulty)?.n ?? 0)).map((row) => row.difficulty) };
  };
  const [a, h] = [await seen(ana), await seen(hugo)];
  assert.deepEqual([a.log, a.coins], [h.log, h.coins], 'mismos puntos y monedas');
  assert.notDeepEqual(a.grew, h.grew, 'por dentro, cada una con la suya');
});

test('en el «Repaso», lo fallado jugando sigue diciendo su dificultad, como siempre', async (t) => {
  const srv = await open(t), { students: [ana] } = await newClass(srv, { people: 1 }), now = srv.ctx.now();
  for (let i = 1; i <= 6; i += 1) srv.db.prepare('INSERT INTO wrong_answers (user_id, question_id, pack_id, difficulty, wrong_count, correct_streak, last_wrong_at, updated_at) VALUES (?, ?, ?, 3, 1, 0, ?, ?)').run(ana.id, `alfa-3-00${i}`, 'alfa', now, now);
  assert.equal((await ok(ana.client.post('/api/games', { mode: 'review', ...NEW }))).question.d, 3);
});

test('las cuentas de los deberes guardan los fallos, pero ni contadores ni logros de Clásicos', async (t) => {
  const srv = await open(t), klass = await newClass(srv, { people: 1 }), [ana] = klass.students;
  const homework = putAssignment(srv, klass, { tasks: [{ kind: 'calc', ops: ['resta'], tables: [], count: 10 }] });
  await play(srv, ana, homework.tasks.calc, { right: (n) => n > 2 });
  assert.equal(workRows(srv, homework.tasks.calc, ana)[0].correct, homework.tasks.calc.total - 2);
  assert.equal(srv.db.prepare('SELECT SUM(answers) FROM calc_stats WHERE user_id = ?').pluck().get(ana.id), homework.tasks.calc.total);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM calc_resisted WHERE user_id = ?').pluck().get(ana.id), 2);
  assert.deepEqual(srv.db.prepare("SELECT key FROM user_kv WHERE user_id = ? AND key LIKE 'cl:calc:%'").all(ana.id), []);
});

test('un refuerzo de cuentas a medida dice de verdad quién va por debajo de su curso', async (t) => {
  const srv = await open(t), klass = await newClass(srv, { people: 3 }), [ana, leo] = klass.students, { client } = klass.teacher;
  await ok(client.put('/api/assignments/prefs', { groupId: klass.group.id, userId: ana.id, shift: -1 }));
  await ok(client.put('/api/assignments/prefs', { groupId: klass.group.id, userId: leo.id, shift: 1 }));
  const { people } = await ok(client.post('/api/assignments/preview', { recipe: { groupIds: [klass.group.id], due: { day: dayIn(srv, 3) }, tailored: true, tasks: [{ kind: 'calc', ops: ['resta'], tables: [], count: 10 }] } }));
  assert.deepEqual(Object.fromEntries(people.map(({ userId, side }) => [userId, side])), { [klass.students[0].id]: 'easier', [klass.students[1].id]: 'harder', [klass.students[2].id]: 'same' });
});

test('borrar los del curso: los nuevos y los de antes de esa clase, de una vez; otra clase, los guardados y lo ganado, igual', async (t) => {
  const srv = await open(t), klass = await newClass(srv, { people: 1 }), other = await newClass(srv, { people: 1, teacher: klass.teacher }), [ana] = klass.students, { client } = klass.teacher, user = srv.services.users.getById(klass.teacher.id);
  const one = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['alfa'], count: 5 }] }), kept = putAssignment(srv, other);
  putAssignment(srv, klass);
  srv.services.homework.create(user.id, { groupIds: [klass.group.id], title: 'De antes', packIds: ['alfa'], difficulty: 2, questionIds: Array.from({ length: 5 }, (_, i) => `alfa-2-00${i + 1}`), dueDay: dayIn(srv, 2) });
  await play(srv, ana, one.tasks.questions);
  const coins = srv.services.users.getById(ana.id).coins;
  assert.ok(coins > 0);
  assert.deepEqual(await ok(client.delete(`/api/assignments?groupId=${klass.group.id}`)), { removed: 3 });
  const left = (table) => srv.db.prepare(`SELECT COUNT(*) FROM ${table} WHERE group_id = ?`).pluck().get(klass.group.id);
  assert.deepEqual([left('assignments'), left('assignment_batches'), left('homework')], [0, 0, 0]);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM assignments WHERE id = ?').pluck().get(kept.id), 1);
  assert.equal(srv.services.users.getById(ana.id).coins, coins);
  assert.deepEqual(srv.db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('la estrella lleva el número de lo guardado, y «Lo que no habéis dado» se puede leer', async (t) => {
  const srv = await open(t), klass = await newClass(srv, { people: 1 }), { client } = klass.teacher, { id } = klass.group;
  const recipe = { groupIds: [id], due: { day: dayIn(srv, 3) }, tasks: [{ kind: 'questions', packIds: ['alfa'], count: 10 }] };
  const sent = (await ok(client.post('/api/assignments', { recipe, requestId: 'estrella-1' }), { status: 201 })).assignments[0];
  assert.deepEqual([sent.kept, sent.keptId], [false, null]);
  const { plan } = await ok(client.post('/api/assignments/plans', { kind: 'kept', title: sent.title, recipe: (await ok(client.get(`/api/assignments/${sent.id}/recipe`))).recipe }));
  const [listed] = (await ok(client.get(`/api/assignments?groupId=${id}`))).now;
  assert.deepEqual([listed.kept, listed.keptId], [true, plan.id]);
  await ok(client.put('/api/assignments/not-yet', { groupId: id, ids: ['alfa-2-001', 'alfa-2-002'], on: true }));
  const seen = await ok(client.get(`/api/assignments/not-yet?groupId=${id}`));
  assert.deepEqual([seen.total, seen.ids, seen.questions.map((q) => q.id)], [2, ['alfa-2-001', 'alfa-2-002'], ['alfa-2-001', 'alfa-2-002']]);
  assert.ok(seen.questions.every((q) => q.q && q.packName), 'con su texto y su planeta');
});
