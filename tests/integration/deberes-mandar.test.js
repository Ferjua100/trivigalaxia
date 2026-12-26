// Mandar, los 10 segundos, deshacer, cambiar, «Sus fallos» y quién llega a qué (docs/DEBERES.md §2, §3, §4.2, §5, §7.1 y §21: 4, 13 y 18).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { ASSIGNMENTS } from '../../shared/assignments.js';
import { dayIn, example, finishAll, newClass, personRow, putSubgroup, putWork, setPerson, textOf } from '../deberes-kit.js';

const API = '/api/assignments', DAY = 86_400_000;
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const fails = (res, status, reason) => { assert.equal(res.status, status, JSON.stringify(res.body)); if (reason) assert.ok([res.body.error.code, res.body.error.details?.reason].includes(reason), JSON.stringify(res.body)); return res.body.error; };
const questions = (more = {}) => ({ kind: 'questions', packIds: ['alfa'], count: 10, ...more }), mistakes = { kind: 'mistakes', packIds: [], count: 5 };

async function setup(t, { people = 4, grade = 3, ...options } = {}) {
  const srv = await startTestServer({ crosswords: true, ...options });
  t.after(() => srv.close());
  srv.setNow('2027-01-12T10:00:00Z');                             // un martes con clase
  const klass = await newClass(srv, { people, grade }), { client } = klass.teacher, { parts } = srv.services.assignments;
  let n = 0;
  const recipe = (tasks = [questions()], more = {}) => ({ groupIds: [klass.group.id], due: { day: dayIn(srv, 5) }, tasks, seed: 77, ...more });
  const post = (given, requestId = `envio-${String(n += 1).padStart(4, '0')}`, who = client) => who.post(API, { recipe: given, requestId });
  const send = async (...given) => ok(await post(recipe(...given)), 201).assignments[0];
  const count = (table, where = '1') => srv.db.prepare(`SELECT COUNT(*) FROM ${table} WHERE ${where}`).pluck().get();
  const picksOf = (id, student) => Object.values(JSON.parse(personRow(srv, { id }, student).picks ?? '{}'));
  const list = async () => ok(await client.get(`${API}?groupId=${klass.group.id}`));
  return { srv, klass, client, parts, recipe, post, send, count, picksOf, list, user: srv.services.users.getById(klass.teacher.id) };
}
/** `n` respuestas de una persona en un tema y dificultad, hoy. */
const answers = (srv, student, packId, d, total, correct, day = dayIn(srv)) => srv.db.prepare('INSERT INTO answer_stats (user_id, pack_id, difficulty, day, answers, correct, total_ms) VALUES (?, ?, ?, ?, ?, ?, 1)').run(student.id, packId, d, day, total, correct);
const wrong = (srv, student, questionId, packId, d = 2, at = srv.ctx.now()) => srv.db.prepare('INSERT INTO wrong_answers (user_id, question_id, pack_id, difficulty, wrong_count, correct_streak, last_wrong_at, updated_at) VALUES (?, ?, ?, ?, 1, 0, ?, ?)').run(student.id, questionId, packId, d, at, at);

test('tres toques: abrir, mandar y queda; dos toques en el botón no mandan dos', async (t) => {
  const { klass, client, post, count } = await setup(t), start = ok(await client.get(`${API}/start?groupId=${klass.group.id}`));
  assert.deepEqual(Object.keys(example().routes['GET /assignments/start'].body).filter((key) => !(key in start)), [], 'todo lo del ejemplo');
  const recipe = { ...start.recipe, tasks: [questions()] }, sent = ok(await post(recipe, 'mismo-toque'), 201), [item] = sent.assignments;
  assert.deepEqual(Object.keys(example().routes['GET /assignments'].body.now[0]).filter((key) => !(key in item)), []);
  assert.deepEqual([item.title, item.people, item.done, item.started, item.when, item.canWithdraw, item.dueDay, item.stops[0].total], ['Asignatura alfa', 4, 0, 0, 'now', true, start.usualDay, 10]);
  assert.equal(Date.parse(sent.undoUntil) - Date.parse(item.createdAt) >= ASSIGNMENTS.undoMs - 50, true);
  assert.equal(ok(await post(recipe, 'mismo-toque'), 201).assignments[0].id, item.id);
  assert.equal(count('assignments'), 1);
  assert.equal(ok(await client.get(`${API}/start?groupId=${klass.group.id}`)).again[0].id, item.id);
});

test('los 10 segundos: hasta entonces no existen para nadie; después, un aviso solo a quien los tiene', async (t) => {
  const { srv, klass, client, send, count, parts } = await setup(t), [ana, leo] = klass.students, told = [];
  srv.ctx.gateway.sendToUser = (userId, msg) => { told.push([userId, msg]); };
  const mine = async (who) => JSON.stringify(ok(await who.client.get(`${API}/mine`)));
  const empty = await mine(ana);
  const pending = async (who) => { const me = ok(await who.client.get('/api/me')); return me.notices?.homeworkPending ?? me.user?.notices?.homeworkPending ?? me.homeworkPending ?? 0; };
  const one = await send([questions()], { audience: { kind: 'some', userIds: [ana.id], subgroupIds: [] } });
  assert.throws(() => parts.access.mine(ana.id, one.id), { status: 404 });
  parts.plans.tick();
  assert.equal(told.length, 0);
  assert.deepEqual([await pending(ana), await mine(ana)], [0, empty]);
  ok(await client.post(`${API}/withdraw`, { ids: [one.id] }));                                    // Deshacer
  assert.deepEqual(['assignments', 'assignment_batches', 'assignment_people', 'assignment_tasks'].map((table) => count(table)), [0, 0, 0, 0]);
  srv.advanceTime(11_000);
  parts.plans.tick();
  assert.equal(told.length, 0, 'lo deshecho no avisa');
  const two = await send([questions()], { audience: { kind: 'some', userIds: [ana.id], subgroupIds: [] } });
  srv.advanceTime(ASSIGNMENTS.undoMs + 100);
  parts.plans.tick();
  parts.plans.tick();
  assert.deepEqual(told, [[ana.id, { t: 'assignment_new', assignmentId: two.id, title: two.title, groupName: klass.group.name }]]);
  assert.equal(parts.access.mine(ana.id, two.id).id, two.id);
  assert.deepEqual([await pending(ana), await pending(leo)], [1, 0]);
  assert.notEqual(await mine(ana), empty);
  assert.throws(() => parts.access.mine(leo.id, two.id), { status: 404 });
});

test('lo que se ve es lo que se manda, también a medida; con la misma receta sale lo mismo', async (t) => {
  const { srv, klass, client, recipe, post, picksOf } = await setup(t), [ana, leo] = klass.students;
  answers(srv, ana, 'alfa', 2, 60, 58); answers(srv, ana, 'alfa', 3, 40, 37);
  answers(srv, leo, 'alfa', 2, 60, 15);
  for (const tailored of [false, true]) {
    const given = recipe([questions(), mistakes, { kind: 'calc', ops: ['resta'], count: 10 }, { kind: 'crossword', secret: 'volcán' }], { tailored }), seen = ok(await client.post(`${API}/preview`, { recipe: given }));
    const again = ok(await client.post(`${API}/preview`, { recipe: seen.recipe }));
    assert.deepEqual([again.tasks, again.people], [seen.tasks, seen.people]);
    const [{ id }] = ok(await post(seen.recipe), 201).assignments, tasks = srv.db.prepare('SELECT kind, content FROM assignment_tasks WHERE assignment_id = ? ORDER BY pos').all(id).map((task) => ({ ...task, content: JSON.parse(task.content) })), idOf = (key) => textOf(srv, key).id;
    const [first, , calc, cross] = tasks.map((task) => task.content);
    assert.deepEqual(tailored ? first.common.map(idOf) : first.fixed.map(idOf), seen.tasks[0].questions.map((q) => q.id));
    assert.deepEqual(Object.values(first.bag).flat().map(idOf), seen.tasks[0].bag.map((q) => q.id));
    assert.deepEqual(calc.ops.map(({ key }) => key), seen.tasks[2].ops.map(({ key }) => key));
    assert.equal(seen.tasks[3].rows.length, cross.boards.easy.r?.length ?? seen.tasks[3].rows.length);
    if (!tailored) { assert.equal(seen.people, null); continue; }
    assert.deepEqual(seen.people.map(({ alias }) => alias), ['Ana', 'Hugo', 'Leo', 'Nora'], 'por orden alfabético, nunca por nivel');
    const by = new Map(seen.people.map((one) => [one.userId, one]));
    assert.deepEqual([by.get(ana.id).side, by.get(leo.id).side, by.get(ana.id).right, by.get(ana.id).total], ['harder', 'easier', 95, 100]);
    for (const student of klass.students) {
      const [mine, own, ops] = picksOf(id, student), keys = mine.keys.map(idOf);
      assert.deepEqual([keys.length, new Set(keys).size, own.keys.length], [10, 10, 5]);
      assert.deepEqual([...keys, ...own.keys.map(idOf)], by.get(student.id).questionIds);
      assert.ok(first.common.every((key) => mine.keys.includes(key)), 'las comunes, para todos');
      assert.ok(ops.ops === null || ops.ops.length === 10);
    }
  }
});

test('nada se repite en la clase mientras queden, «No lo hemos dado» no sale nunca y cuentan los de antes', async (t) => {
  const { srv, klass, client, send, user } = await setup(t), used = new Set();
  const idsOf = (id) => JSON.parse(srv.db.prepare('SELECT content FROM assignment_tasks WHERE assignment_id = ?').pluck().get(id)).fixed.map((key) => textOf(srv, key).id);
  srv.services.homework.create(user.id, { groupIds: [klass.group.id], title: 'De antes', packIds: ['alfa'], difficulty: 2, questionIds: Array.from({ length: 10 }, (_, i) => `alfa-2-${String(i + 1).padStart(3, '0')}`), dueDay: dayIn(srv, 2) });
  for (let i = 1; i <= 10; i += 1) used.add(`alfa-2-${String(i).padStart(3, '0')}`);
  const banned = Array.from({ length: 40 }, (_, i) => `alfa-2-0${String(i + 20)}`), put = ok(await client.put(`${API}/not-yet`, { groupId: klass.group.id, ids: banned, on: true }));
  assert.deepEqual([put.total, ok(await client.get(`${API}/not-yet?groupId=${klass.group.id}`)).total], [40, 40]);
  for (let i = 0; i < 5; i += 1) {
    const ids = idsOf((await send([questions()], { seed: i })).id);
    assert.ok(ids.every((id) => !used.has(id) && !banned.includes(id)), 'nuevas');
    ids.forEach((id) => used.add(id));
  }
  // Ya no quedan nuevas (100 − 40 − 60): vuelven las más antiguas, y se dice. Las marcadas, nunca
  const seen = ok(await client.post(`${API}/preview`, { recipe: { groupIds: [klass.group.id], due: { day: dayIn(srv, 3) }, tasks: [questions()] } }));
  assert.ok(seen.tasks[0].questions.every(({ id }) => used.has(id) && !banned.includes(id)));
  assert.deepEqual(seen.warnings.map(({ code }) => code), ['sent_before', 'repeated']);
  const bag = ok(await client.post(`${API}/preview`, { recipe: { groupIds: [klass.group.id], due: { day: dayIn(srv, 5) }, tailored: true, tasks: [questions(), mistakes] } }));
  assert.ok(bag.tasks.flatMap((task) => [...task.questions, ...task.bag]).every(({ id }) => !banned.includes(id)));
  assert.equal(ok(await client.put(`${API}/not-yet`, { groupId: klass.group.id, ids: banned.slice(0, 5), on: false })).total, 35);
});

test('«Sus fallos»: del juego o de quien los manda, y solo los de desde que entró en la clase', async (t) => {
  const { srv, klass, send, picksOf, client } = await setup(t), [ana, leo] = klass.students, other = await newClass(srv, { people: 0 });
  const make = async (who) => {
    const { pack } = ok(await who.client.post('/api/custom-packs', { name: 'Cosas mías' })), ids = [];
    for (let i = 0; i < 6; i += 1) ids.push(`${pack.packId}:${ok(await who.client.post(`/api/custom-packs/${pack.id}/questions`, { d: 2, t: 'multiple', q: `¿Cuánto es ${i} más 1?`, o: [`${i + 1}`, '90', '91', '92'], a: 0, x: '' })).question.id}`);
    return ids;
  };
  const mine = await make(klass.teacher), foreign = await make(other.teacher), pack = (id) => id.slice(0, id.lastIndexOf(':'));
  srv.advanceTime(1000);
  for (const id of foreign) wrong(srv, ana, id, pack(id));
  wrong(srv, ana, mine[0], pack(mine[0])); wrong(srv, ana, 'beta-2-001', 'beta'); wrong(srv, ana, 'beta-2-002', 'beta', 2, srv.ctx.now() - 5 * DAY);
  const a = await send([mistakes, questions()], { tailored: true }), [first, second] = picksOf(a.id, ana), ids = first.keys.map((key) => textOf(srv, key).id);
  assert.deepEqual([first.keys.length, first.own], [5, 2]);
  assert.ok(ids.includes(mine[0]) && ids.includes('beta-2-001') && !ids.includes('beta-2-002'), 'lo de antes de entrar no lo sabe esta clase');
  assert.ok([...ids, ...second.keys.map((key) => textOf(srv, key).id)].every((id) => !foreign.includes(id)));
  assert.equal(srv.db.prepare("SELECT COUNT(*) FROM assignment_texts WHERE body LIKE '%' || ? || '%'").pluck().get(pack(foreign[0])), 0, 'ni se copia');
  assert.deepEqual([picksOf(a.id, leo)[0].keys.length, picksOf(a.id, leo)[0].own], [5, 0], 'a quien no tiene, se le completa');
  // Elegir a mano o buscar en un paquete de otro docente tampoco se puede
  fails(await client.post(`${API}/preview`, { recipe: { groupIds: [klass.group.id], tasks: [questions({ packIds: [pack(foreign[0])] })] } }), 404);
  fails(await client.post(API, { requestId: 'ajena-0001', recipe: { groupIds: [klass.group.id], due: { day: dayIn(srv, 2) }, tasks: [questions({ count: 1, fixed: [foreign[0]] })] } }), 400, 'stale_question');
  fails(await client.get(`${API}/questions?groupId=${klass.group.id}&packIds=${pack(foreign[0])}`), 404);
  assert.ok(ok(await client.get(`${API}/questions?groupId=${klass.group.id}&q=cuanto+es`)).questions.every(({ id }) => !foreign.includes(id)));
});

test('dos versiones de una tanda: «Los demás» lleva el mismo título y la misma fecha, y a nadie le tocan dos', async (t) => {
  const { srv, klass, recipe, post, send, count } = await setup(t, { people: 9 }), [ana, leo] = klass.students, sub = putSubgroup(srv, klass, [ana, leo]);
  srv.services.control.update(null, { globe: true });
  srv.db.prepare('UPDATE users SET last_seen_at = ?').run(srv.ctx.now());
  const first = ok(await post(recipe([questions()], { title: 'Para el viernes', audience: { kind: 'some', userIds: [], subgroupIds: [sub] } })), 201), batchId = first.batchId;
  assert.deepEqual([first.assignments[0].people, first.assignments[0].subgroupIds], [2, [sub]]);
  assert.deepEqual(srv.db.prepare('SELECT goal, goal_need FROM assignment_batches').all(), [{ goal: 1, goal_need: null }]);
  const rest = await send([questions({ packIds: ['beta'] })], { title: 'Otro', due: { day: dayIn(srv, 9) }, audience: { kind: 'rest', batchId } });
  assert.deepEqual([rest.title, rest.dueDay, rest.people, rest.audience], ['Para el viernes', first.assignments[0].dueDay, 7, 'rest']);
  assert.deepEqual(srv.db.prepare('SELECT goal, goal_need FROM assignment_batches').all(), [{ goal: 1, goal_need: 7 }], '3 de cada 4 de 9 personas');
  assert.equal(count('assignment_people'), 9);
  fails(await post(recipe([questions()], { audience: { kind: 'rest', batchId } })), 409, 'nobody');
  await send([questions()], { goal: false });
  assert.equal(srv.db.prepare('SELECT goal FROM assignment_batches ORDER BY id DESC LIMIT 1').pluck().get(), 0, 'sin globo si lo quita');
});

test('retirar vuelve a borrador mientras nadie haya empezado; luego, cerrar o borrar', async (t) => {
  const { srv, klass, client, send, count } = await setup(t), [ana] = klass.students, one = await send([questions(), mistakes], { note: 'Con calma', tailored: true }), row = { id: one.id, tasks: Object.fromEntries(one.stops.map((stop) => [stop.kind, { ...stop, content: {} }])) };
  srv.db.prepare('INSERT INTO assignment_work (task_id, user_id, number, total, started_at, updated_at) VALUES (?, ?, 1, 10, 1, 1)').run(one.stops[0].id, ana.id);
  assert.match(fails(await client.post(`${API}/withdraw`, { ids: [one.id] }), 409, 'started').message, /Puedes cerrarlos/);
  fails(await client.put(`${API}/${one.id}/tasks`, { recipe: { groupIds: [klass.group.id], tasks: [questions()] } }), 409, 'started');
  const closed = ok(await client.patch(`${API}/${one.id}`, { closed: true })).assignment;
  assert.deepEqual([closed.closed, closed.when, closed.started, closed.canWithdraw], [true, 'past', 1, false]);
  assert.equal(ok(await client.patch(`${API}/${one.id}`, { closed: false })).assignment.closed, false);
  ok(await client.delete(`${API}/${one.id}`));
  assert.deepEqual(['assignments', 'assignment_batches', 'assignment_work', 'assignment_people'].map((table) => count(table)), [0, 0, 0, 0]);
  const two = await send([questions()], { note: 'Con calma' }), { plan } = ok(await client.post(`${API}/withdraw`, { ids: [two.id] }));
  assert.deepEqual([plan.kind, plan.recipe.note, plan.recipe.due.day, plan.recipe.tasks[0].packIds, plan.auto], ['draft', 'Con calma', two.dueDay, ['alfa'], false]);
  assert.equal(count('assignments'), 0);
});

test('cambiar lo mandado: la fecha recalcula quién llegó tarde y no toca las personales; las paradas, si no ha empezado nadie', async (t) => {
  const { srv, klass, client, send, count } = await setup(t), [ana, leo, nora] = klass.students, one = await send([questions()]), kit = { id: one.id, list: [], tasks: {} };
  const task = { ...srv.db.prepare('SELECT * FROM assignment_tasks WHERE assignment_id = ?').get(one.id) };
  Object.assign(kit, { tasks: { questions: { ...task, content: JSON.parse(task.content) } } });
  const changed = ok(await client.put(`${API}/${one.id}/tasks`, { recipe: { groupIds: [klass.group.id], tasks: [questions({ packIds: ['beta'], count: 5 }), mistakes] } })).assignment;
  assert.deepEqual([changed.stops.map(({ kind, total }) => [kind, total]), changed.title, changed.people, count('assignment_tasks')], [[['questions', 5], ['mistakes', 5]], 'Asignatura beta y repaso', 4, 2]);
  srv.advanceDays(3);
  const now = srv.ctx.now(), finish = srv.db.prepare('UPDATE assignment_people SET finished_at = ? WHERE assignment_id = ? AND user_id = ?');
  for (const who of [ana, leo]) finish.run(now, one.id, who.id);
  setPerson(srv, one, leo, { due_day: dayIn(srv, 20) });
  setPerson(srv, one, nora, { due_day: dayIn(srv, 9) });
  srv.db.prepare('INSERT INTO assignment_work (task_id, user_id, number, total, started_at, updated_at, finished_at) VALUES (?, ?, 1, 5, 1, 1, ?)').run(changed.stops[0].id, ana.id, now - DAY);
  srv.advanceDays(-3);
  ok(await client.patch(`${API}/${one.id}`, { dueDay: dayIn(srv, 1), title: 'Con otro título' }));
  const late = () => [ana, leo].map((who) => personRow(srv, one, who).late);
  assert.deepEqual([late(), srv.db.prepare('SELECT late FROM assignment_work').pluck().all()], [[1, 0], [1]]);
  srv.advanceDays(1);
  const after = ok(await client.patch(`${API}/${one.id}`, { dueDay: dayIn(srv, 11) })).assignment;
  assert.deepEqual([after.title, late(), personRow(srv, one, leo).due_day, personRow(srv, one, nora).due_day], ['Con otro título', [0, 0], dayIn(srv, 22), null], 'una personal que ya no da más días, se quita');
  fails(await client.patch(`${API}/${one.id}`, {}), 400);
  fails(await client.patch(`${API}/${one.id}`, { dueDay: dayIn(srv, -1) }), 400);
  const secret = await send([{ kind: 'crossword', secret: 'volcán' }]);
  fails(await client.patch(`${API}/${secret.id}`, { note: 'Pista: volcan' }), 400, 'secret_in_text');
  void [kit, finishAll, putWork];
});

test('cuando no se puede, se dice por qué', async (t) => {
  const { srv, klass, client, recipe, post, send, count } = await setup(t), group = klass.group.id;
  const few = fails(await post(recipe([questions({ packIds: ['nivel'], count: 20, difficulty: [1], fixed: ['alfa-9-999'] })])), 400, 'stale_question');
  assert.deepEqual(few.details.ids, ['alfa-9-999']);
  ok(await client.put(`${API}/not-yet`, { groupId: group, ids: Array.from({ length: 93 }, (_, i) => `beta-1-${String(i + 1).padStart(3, '0')}`), on: true }));
  const none = fails(await post(recipe([questions({ packIds: ['beta'], difficulty: [1] })])), 409, 'not_enough_questions');
  assert.deepEqual([none.details.available, none.message], [7, 'Solo quedan 7 preguntas así. Elige menos o cambia el tema.']);
  assert.equal(fails(await post(recipe([{ kind: 'crossword', secret: 'kkkkkkkkkkkk' }])), 409, 'secret_not_possible').details.letter, 'K');
  fails(await post(recipe([questions()], { audience: { kind: 'some', userIds: [klass.teacher.id], subgroupIds: [] } })), 400, 'not_member');
  const empty = await newClass(srv, { teacher: klass.teacher, people: 0 });
  assert.match(fails(await post({ ...recipe(), groupIds: [empty.group.id] }), 409, 'nobody').message, /aún no hay nadie/);
  fails(await post({ ...recipe(), groupIds: [group, empty.group.id] }), 409, 'nobody');
  assert.equal(count('assignments'), 0, 'o a todas, o a ninguna');
  const [id] = [(await send()).id], fill = srv.db.prepare("INSERT INTO assignments (batch_id, group_id, title, audience, due_day, visible_at, created_at, recipe) SELECT batch_id, group_id, 'x', 'class', due_day, 1, 1, recipe FROM assignments WHERE id = ?");
  while (count('assignments') < ASSIGNMENTS.perGroup) fill.run(id);
  fails(await post(recipe()), 409, 'max_assignments');
});

test('la clase de otro docente: 404 en todo; gente de otra clase: 400 sin decir quién (§21, 13)', async (t) => {
  const { srv, klass, send, client } = await setup(t), one = await send(), other = await newClass(srv, { people: 2 }), sub = putSubgroup(srv, klass, klass.students), stranger = other.teacher.client, plan = ok(await client.post(`${API}/plans`, { kind: 'draft', recipe: { groupIds: [klass.group.id], tasks: [questions()] } })).plan;
  const recipe = { groupIds: [klass.group.id], due: { day: dayIn(srv, 2) }, tasks: [questions()] }, g = klass.group.id;
  for (const [method, path, body] of [
    ['get', `/start?groupId=${g}`], ['post', '/preview', { recipe }], ['get', `/questions?groupId=${g}`], ['post', '', { recipe, requestId: 'ajeno-0001' }], ['post', '/withdraw', { ids: [one.id] }], ['get', `?groupId=${g}`], ['get', `/not-yet?groupId=${g}`], ['put', '/not-yet', { groupId: g, ids: ['x'], on: true }],
    ['get', `/plans?groupId=${g}`], ['post', '/plans', { kind: 'draft', recipe }], ['patch', `/plans/${plan.id}`, { title: 'x' }], ['delete', `/plans/${plan.id}`], ['post', '/subgroups', { groupId: g, name: 'Luna', userIds: [klass.students[0].id] }], ['patch', `/subgroups/${sub}`, { name: 'Luna' }], ['delete', `/subgroups/${sub}`],
    ['put', '/prefs', { groupId: g, userId: klass.students[0].id, shift: 1 }], ['patch', `/${one.id}`, { closed: true }], ['put', `/${one.id}/tasks`, { recipe }], ['delete', `/${one.id}`], ['get', `/${one.id}/recipe`],
  ]) assert.equal((await stranger[method](`${API}${path}`, body)).status, 404, `${method} ${path}`);
  const outside = other.students[0].id;
  assert.ok(!JSON.stringify(fails(await client.post(API, { requestId: 'fuera-0001', recipe: { ...recipe, audience: { kind: 'some', userIds: [klass.students[0].id, outside], subgroupIds: [] } } }), 400, 'not_member')).includes(String(outside)));
  fails(await client.post(`${API}/subgroups`, { groupId: g, name: 'Luna', userIds: [outside] }), 400, 'not_member');
  assert.equal((await client.put(`${API}/prefs`, { groupId: g, userId: outside, shift: 1 })).status, 404);
});

test('las cuentas de la clase cuadran con las tablas y la lista mezcla lo de antes (§21, 18)', async (t) => {
  const { srv, klass, client, send, user, list } = await setup(t), open = async () => ok(await client.get('/api/groups')).groups[0], g = klass.group.id;
  const table = () => srv.db.prepare('SELECT COUNT(*) FROM assignments WHERE group_id = ? AND closed_at IS NULL AND due_day >= ?').pluck().get(g, dayIn(srv));
  srv.services.homework.create(user.id, { groupIds: [g], title: 'De antes', packIds: ['alfa'], difficulty: 2, questionIds: ['alfa-2-001', 'alfa-2-002', 'alfa-2-003', 'alfa-2-004', 'alfa-2-005'], dueDay: dayIn(srv, 2) });
  const [a, b] = [await send([questions()], { due: { day: dayIn(srv, 1) } }), await send()];
  assert.deepEqual([(await open()).assignmentsOpen, table(), (await open()).homeworkOpen], [2, 2, 1]);
  assert.equal(ok(await client.get(`/api/groups/${g}`)).group.assignmentsOpen, 2);
  assert.deepEqual((await list()).now.map(({ kind, id }) => [kind, id]), [['path', a.id], ['classic', 1], ['path', b.id]]);
  ok(await client.patch(`${API}/${b.id}`, { closed: true }));
  assert.deepEqual([(await open()).assignmentsOpen, table()], [1, 1]);
  srv.advanceDays(2);
  const later = await list();
  assert.deepEqual([(await open()).assignmentsOpen, table(), later.now.map(({ kind }) => kind), later.past.map(({ id, when }) => [id, when])], [0, 0, ['classic'], [[b.id, 'past'], [a.id, 'late']]]);
  const fill = srv.db.prepare("INSERT INTO assignments (batch_id, group_id, title, audience, due_day, visible_at, created_at, recipe) SELECT batch_id, group_id, 'x', 'class', '2020-01-01', 1, ?, recipe FROM assignments WHERE id = ?");
  for (let i = 1; i <= 45; i += 1) fill.run(i, a.id);
  const first = await list(), second = ok(await client.get(`${API}?groupId=${g}&before=${first.past.at(-1).id}`));
  assert.deepEqual([first.past.length, first.more, second.past.length, second.more, second.now.length], [40, true, 7, false, 0]);
  assert.equal(new Set([...first.past, ...second.past].map(({ id }) => id)).size, 47);
});

test('«Otra vez»: a la misma clase, nuevas; a otra, las mismas; también uno de antes', async (t) => {
  const { srv, klass, client, send, user } = await setup(t), other = await newClass(srv, { teacher: klass.teacher, people: 1 }), one = await send([questions(), mistakes], { title: 'Repaso', note: 'Hola' });
  const get = async (id, query = '') => ok(await client.get(`${API}/${id}/recipe${query}`)), mine = await get(one.id), theirs = await get(one.id, `?groupId=${other.group.id}`);
  assert.deepEqual([mine.sentTo, mine.recipe.due, mine.recipe.tasks[0].pool, mine.recipe.title, mine.recipe.people], [{ groupId: klass.group.id, day: one.dueDay }, null, null, 'Repaso', {}]);
  const sent = JSON.parse(srv.db.prepare('SELECT content FROM assignment_tasks WHERE assignment_id = ? AND pos = 0').pluck().get(one.id)).fixed.map((key) => textOf(srv, key).id);
  assert.deepEqual([theirs.recipe.tasks[0].pool, theirs.recipe.tasks[1].pool, (await get(one.id, '?same=1')).recipe.tasks[0].pool], [sent, null, sent]);
  const ids = ['alfa-2-001', 'alfa-2-002', 'alfa-2-003', 'alfa-2-004', 'alfa-2-005'], [old] = srv.services.homework.create(user.id, { groupIds: [klass.group.id], title: 'De antes', packIds: ['alfa'], difficulty: 2, questionIds: ids, dueDay: dayIn(srv, 2) });
  const classic = await get(old.id, `?classic=1&groupId=${other.group.id}`);
  assert.deepEqual([classic.recipe.tasks[0].pool, classic.recipe.tasks[0].count, classic.recipe.title], [ids, 5, 'De antes']);
});

test('escribir una propia: va a «Mis preguntas», se encuentra y se manda aunque solo haya una', async (t) => {
  const { srv, klass, client, post, recipe } = await setup(t), question = { d: 1, t: 'multiple', q: '¿Cuánto es 7 × 8?', o: ['56', '54', '48', '63'], a: 0, x: '' };
  const made = ok(await client.post(`${API}/own-question`, { question })).question;
  assert.deepEqual([made.packName, made.q, made.a], ['Mis preguntas', question.q, 0]);
  assert.deepEqual(ok(await client.get(`${API}/questions?groupId=${klass.group.id}&fresh=1&q=7x8`)).questions.map(({ id }) => id), [made.id]);
  const [item] = ok(await post(recipe([questions({ count: 1, fixed: [made.id] })])), 201).assignments, [text] = srv.db.prepare('SELECT owner_id AS owner, body FROM assignment_texts WHERE owner_id IS NOT NULL').all();
  assert.deepEqual([item.title, item.stops[0].total, text.owner, JSON.parse(text.body).real, JSON.parse(text.body).d], ['Mis preguntas', 1, klass.teacher.id, 1, undefined]);
  ok(await client.post(`${API}/own-question`, { question: { ...question, q: '¿Cuánto es 7 × 9?', o: ['63', '54', '48', '56'] } }));
  assert.equal(srv.services.customPacks.list(klass.teacher.id).length, 1);
  // Borrar el paquete no toca lo mandado, y el siguiente se hace de nuevo
  srv.services.customPacks.remove(klass.teacher.id, srv.services.customPacks.list(klass.teacher.id)[0].id);
  assert.equal(ok(await client.get(`${API}?groupId=${klass.group.id}`)).now[0].stops[0].gone, true);
  assert.equal(ok(await client.post(`${API}/own-question`, { question })).question.packName, 'Mis preguntas');
});

test('el buscador: palabras, temas, dificultad, tipo y de 30 en 30', async (t) => {
  const { klass, client } = await setup(t), get = async (query) => ok(await client.get(`${API}/questions?groupId=${klass.group.id}&${query}`)), all = await get('packIds=alfa&difficulty=1,2');
  assert.deepEqual([all.total, all.questions.length, all.next], [200, 30, 30]);
  const next = await get('packIds=alfa&difficulty=1,2&after=30'), last = await get('packIds=alfa&difficulty=1,2&after=180');
  assert.ok(next.questions.every(({ id }) => !all.questions.some((one) => one.id === id)) && last.next === null && last.questions.length === 20);
  assert.deepEqual((await get('packIds=alfa&q=PREGUNTA+2-84')).questions[0].id, 'alfa-2-084');
  assert.equal((await get('packIds=alfa&types=write')).total, 0);
  fails(await client.get(`${API}/questions?groupId=${klass.group.id}&types=nada`), 400);
});
