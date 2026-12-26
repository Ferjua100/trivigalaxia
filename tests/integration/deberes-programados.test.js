// Borradores, guardados y programados (docs/DEBERES.md §2.5, §12 y §21, 10). El reloj se llama a mano: en las pruebas no corre solo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { ASSIGNMENTS } from '../../shared/assignments.js';
import { example, newClass, putSubgroup, textOf } from '../deberes-kit.js';

const API = '/api/assignments';
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const fails = (res, status, reason) => { assert.equal(res.status, status, JSON.stringify(res.body)); if (reason) assert.ok([res.body.error.code, res.body.error.details?.reason].includes(reason), JSON.stringify(res.body)); return res.body.error; };
const stop = (more = {}) => ({ kind: 'questions', packIds: ['alfa'], count: 10, ...more });

/** Domingo 10 de enero de 2027 a las 18:00 de España, que es cuando se programan. */
async function setup(t, { people = 3, now = '2027-01-10T17:00:00Z' } = {}) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  srv.services.control.update(null, { plans: true, globe: true });      // los dos interruptores salen apagados
  srv.setNow(now);
  const klass = await newClass(srv, { people }), { client } = klass.teacher, { parts } = srv.services.assignments;
  const recipe = (tasks = [stop()], more = {}) => ({ groupIds: [klass.group.id], due: { weekday: 5 }, tasks, ...more });
  const program = async (more = {}, given = recipe()) => ok(await client.post(`${API}/plans`, { kind: 'schedule', repeat: 'week', days: [1], at: '14:00', recipe: given, ...more })).plan;
  const patch = async (id, changes) => ok(await client.patch(`${API}/plans/${id}`, changes)).plan;
  const at = (iso) => { srv.setNow(iso); parts.plans.tick(); };
  const sent = () => srv.db.prepare('SELECT id, title, due_day AS due, plan_id AS plan, plan_day AS day, visible_at AS visible, recipe FROM assignments ORDER BY id').all().map((row) => ({ ...row, packs: JSON.parse(row.recipe).tasks.flatMap((task) => task.packIds) }));
  const days = () => sent().map(({ day, due }) => [day, due]);
  const plans = async () => ok(await client.get(`${API}/plans?groupId=${klass.group.id}`)).plans;
  const idsOf = (id) => JSON.parse(srv.db.prepare('SELECT content FROM assignment_tasks WHERE assignment_id = ? AND pos = 0').pluck().get(id)).fixed.map((key) => textOf(srv, key).id);
  return { srv, klass, client, parts, recipe, program, patch, at, sent, days, plans, idsOf };
}

test('sale una vez a su hora, con lo que estaba a la vista, y deja preparada la siguiente con otras preguntas', async (t) => {
  const { srv, klass, client, program, at, sent, plans, idsOf, parts } = await setup(t), plan = await program(), told = [];
  srv.ctx.gateway.sendToUser = (userId, msg) => { told.push([userId, msg.t]); };
  assert.deepEqual(Object.keys(example().routes['GET /assignments/plans'].body.plans[0]).filter((key) => !(key in plan)), []);
  assert.deepEqual([plan.nextAt, plan.nextDue, plan.untilDay, plan.state, plan.groupNames, plan.prepared.people], ['2027-01-11 14:00', '2027-01-15', '2027-06-20', 'on', [klass.group.name], null]);
  at('2027-01-11T12:59:00Z');
  assert.equal(sent().length, 0);
  at('2027-01-11T13:00:20Z');
  parts.plans.tick();
  const [first, ...more] = sent();
  assert.deepEqual([more.length, first.day, first.due, first.plan], [0, '2027-01-11', '2027-01-15', plan.id]);
  assert.deepEqual(idsOf(first.id), plan.prepared.tasks[0].questions.map(({ id }) => id), 'lo que se veía es lo que ha salido');
  assert.deepEqual(told, klass.students.map(({ id }) => [id, 'assignment_new']), 'el aviso, una vez a cada persona');
  const [next] = await plans(), later = new Set(next.prepared.tasks[0].questions.map(({ id }) => id));
  assert.deepEqual([next.nextAt, next.problem], ['2027-01-18 14:00', null]);
  assert.ok(idsOf(first.id).every((id) => !later.has(id)));
  void client;
});

test('una fiesta mueve la salida, no el día que tocaba; dos seguidas no salen el mismo día', async (t) => {
  const { client, program, at, days, plans } = await setup(t);
  await program({ days: [1, 2] });
  const { days: list } = ok(await client.put(`${API}/holidays`, { days: [{ from: '2027-01-11', to: '2027-01-11', name: 'Fiesta del cole' }, { from: '2027-01-22', to: '2027-01-22', name: 'Patrón' }], off: [] }));
  assert.ok(list.some(({ name, own }) => name === 'Fiesta del cole' && own) && list.some(({ name, own }) => name === 'Navidad' && !own));
  assert.equal((await plans())[0].nextAt, '2027-01-12 14:00', 'la del lunes se salta: el martes ya hay otra');
  for (const day of ['11', '12', '13', '18', '19']) at(`2027-01-${day}T13:01:00Z`);
  assert.deepEqual(days(), [['2027-01-12', '2027-01-15'], ['2027-01-18', '2027-01-21'], ['2027-01-19', '2027-01-21']], 'la entrega del viernes de fiesta pasa al jueves');
  fails(await client.put(`${API}/holidays`, { days: [{ from: '2027-02-10', to: '2027-02-01', name: 'Al revés' }] }), 400);
  assert.deepEqual(ok(await client.put(`${API}/holidays`, { days: [], off: ['Navidad'] })).off, ['Navidad']);
});

test('pausar y reanudar un miércoles: el lunes pasado no sale; saltar una y cambiar solo la próxima', async (t) => {
  const { program, patch, at, days, sent, recipe, idsOf } = await setup(t), plan = await program();
  assert.equal((await patch(plan.id, { paused: true })).nextAt, null);
  at('2027-01-11T13:01:00Z');
  at('2027-01-13T08:00:00Z');
  assert.equal(sent().length, 0);
  assert.equal((await patch(plan.id, { paused: false })).nextAt, '2027-01-18 14:00');
  assert.equal((await patch(plan.id, { skipNext: true })).nextAt, '2027-01-25 14:00');
  const chosen = ['beta-2-001', 'beta-2-002', 'beta-2-003', 'beta-2-004', 'beta-2-005'], changed = await patch(plan.id, { prepared: { ...recipe([stop({ packIds: ['beta'], count: 5, pool: chosen })]), due: { day: '2027-01-29' } } });
  assert.deepEqual([changed.nextAt, changed.recipe.tasks[0].packIds, changed.prepared.recipe.tasks[0].packIds], ['2027-01-25 14:00', ['alfa'], ['beta']]);
  at('2027-01-25T13:01:00Z');
  at('2027-02-01T13:01:00Z');
  assert.deepEqual([days(), sent().map(({ packs }) => packs[0])], [[['2027-01-25', '2027-01-29'], ['2027-02-01', '2027-02-05']], ['beta', 'alfa']]);
  assert.deepEqual(idsOf(sent()[0].id), chosen);
  assert.equal((await patch(plan.id, { days: [3], at: '08:30' })).nextAt, '2027-02-03 08:30');
});

test('con el servidor parado 16 días sale una, no tres; si su fecha ya pasó, ninguna', async (t) => {
  const { program, at, days, plans } = await setup(t);
  await program();
  await program({ repeat: 'once', days: [2] });
  at('2027-01-27T09:00:00Z');
  assert.deepEqual(days(), [['2027-01-25', '2027-01-29']]);
  const all = await plans(), once = all.find(({ repeat }) => repeat === 'once');
  assert.deepEqual([once.state, once.problem.code, once.nextAt], ['stuck', 'missed', null]);
  assert.match(once.problem.text, /^Los deberes programados están parados: /);
  at('2027-02-06T09:00:00Z');
  assert.equal(days().length, 1, 'la del lunes 1 era para el viernes 5');
  assert.equal((await plans()).find(({ repeat }) => repeat === 'week').nextAt, '2027-02-08 14:00');
});

test('uno que no puede salir se para y lo dice; los demás salen', async (t) => {
  const { srv, klass, client, program, patch, at, sent, plans, recipe } = await setup(t), make = async (body) => ok(await client.post('/api/custom-packs', body)).pack;
  const pack = await make({ name: 'La Sierra' });
  for (let i = 0; i < 12; i += 1) ok(await client.post(`/api/custom-packs/${pack.id}/questions`, { d: 2, t: 'multiple', q: `¿Cuánto es ${i} más 1?`, o: [`${i + 1}`, '90', '91', '92'], a: 0, x: '' }));
  const bad = await program({ days: [1, 3] }, recipe([stop({ packIds: [pack.packId] })])), odd = await program(), good = await program({}, recipe([stop({ packIds: ['beta'] })]));
  srv.services.customPacks.remove(klass.teacher.id, pack.id);
  const { build } = srv.services.assignments.parts, real = build.build;
  build.build = (user, given, how) => { if (given.tasks[0].packIds[0] === 'alfa') throw new Error('se ha roto'); return real(user, given, how); };
  srv.ctx.log.error = () => {};
  at('2027-01-11T13:01:00Z');
  build.build = real;
  assert.deepEqual(sent().map(({ plan }) => plan), [good.id]);
  const by = new Map((await plans()).map((plan) => [plan.id, plan]));
  assert.deepEqual([by.get(bad.id).state, by.get(bad.id).problem], ['stuck', { code: 'pack_gone', text: 'Los deberes de los lunes y los miércoles están parados: el paquete «La Sierra» ya no está.' }]);
  assert.equal(by.get(odd.id).problem.code, 'error');
  // Arreglado: vuelve a salir desde el siguiente hueco
  const fixed = await patch(bad.id, { recipe: recipe([stop({ packIds: ['gamma'] })]) });
  assert.deepEqual([fixed.state, fixed.problem, fixed.nextAt], ['on', null, '2027-01-13 14:00']);
  assert.equal((await patch(odd.id, { paused: false })).nextAt, '2027-01-18 14:00');
});

test('planeta apagado en el Panel: parado y dicho; quien ya no está en la clase, se quita sin decir nada', async (t) => {
  const { srv, klass, program, at, sent, plans, recipe } = await setup(t), [ana, leo] = klass.students, sub = putSubgroup(srv, klass, [ana]);
  const off = await program({}, recipe([stop({ packIds: ['beta'] })])), some = await program({}, recipe([stop()], { audience: { kind: 'some', userIds: [leo.id], subgroupIds: [sub] } })), solo = await program({}, recipe([stop()], { audience: { kind: 'some', userIds: [leo.id], subgroupIds: [] } }));
  srv.db.prepare('INSERT INTO class_subgroup_members (subgroup_id, user_id) VALUES (?, ?)').run(sub, klass.students[2].id);
  srv.services.groups.leave(leo.id, klass.group.id);
  srv.services.control.update(null, { packs: { beta: false } });
  at('2027-01-11T13:01:00Z');
  const by = new Map((await plans()).map((plan) => [plan.id, plan]));
  assert.deepEqual([by.get(off.id).problem.code, by.get(some.id).state, by.get(solo.id).problem.code], ['pack_off', 'on', 'nobody']);
  assert.deepEqual([sent().length, srv.db.prepare('SELECT user_id FROM assignment_people ORDER BY user_id').pluck().all()], [1, [ana.id, klass.students[2].id]], 'el grupo, como esté ese día');
});

test('por turnos, uno cada semana; «No lo hemos dado» y las 8 semanas también valen aquí', async (t) => {
  const { srv, klass, client, program, at, sent, idsOf, recipe } = await setup(t);
  await program({}, recipe([stop({ packIds: ['alfa', 'beta'], count: 5 }), { kind: 'calc', ops: ['resta'], count: 5 }], { turns: true }));
  const banned = Array.from({ length: 70 }, (_, i) => `alfa-2-${String(i + 1).padStart(3, '0')}`);
  ok(await client.put(`${API}/not-yet`, { groupId: klass.group.id, ids: banned, on: true }));
  for (const day of ['01-11', '01-18', '01-25', '02-01']) at(`2027-${day}T13:01:00Z`);
  assert.deepEqual(sent().map(({ title }) => title), ['Asignatura alfa', 'Asignatura beta', 'Restas', 'Asignatura alfa']);
  assert.ok([...idsOf(sent()[0].id), ...idsOf(sent()[3].id)].every((id) => !banned.includes(id)));
  assert.equal(new Set([...idsOf(sent()[0].id), ...idsOf(sent()[3].id)]).size, 10);
});

test('si ya han salido todas hace menos de 8 semanas, se para en vez de repetir', async (t) => {
  const { srv, klass, client, program, at, plans, recipe, sent } = await setup(t), banned = Array.from({ length: 85 }, (_, i) => `alfa-2-${String(i + 1).padStart(3, '0')}`);
  ok(await client.put(`${API}/not-yet`, { groupId: klass.group.id, ids: banned, on: true }));
  await program({}, recipe([stop({ count: 10 })]));
  at('2027-01-11T13:01:00Z');
  assert.equal((await plans())[0].prepared, null);
  at('2027-01-18T13:01:00Z');
  assert.deepEqual([sent().length, (await plans())[0].problem.code], [1, 'not_enough']);
  void srv;
});

test('a medida se reparte al salir y «Una vez» acaba; quien deja de ser docente no manda nada', async (t) => {
  const { srv, klass, client, program, at, sent, plans, recipe } = await setup(t), once = await program({ repeat: 'once' }, recipe([stop(), { kind: 'mistakes', packIds: [], count: 5 }], { tailored: true, goal: true }));
  const late = await srv.registerUser({ grade: 3 });
  srv.services.groups.join(srv.services.users.getById(late.id), klass.group.code, '1.1.1.1');
  at('2027-01-11T13:01:00Z');
  const picks = srv.db.prepare('SELECT user_id AS id, picks FROM assignment_people').all();
  assert.ok(picks.length === 4 && picks.some(({ id }) => id === late.id) && picks.every((one) => Object.values(JSON.parse(one.picks))[0].keys.length === 10));
  assert.equal((await plans()).find(({ id }) => id === once.id).state, 'done');
  await program();
  srv.db.prepare('UPDATE users SET is_teacher = 0 WHERE id = ?').run(klass.teacher.id);
  at('2027-01-18T13:01:00Z');
  assert.deepEqual([sent().length, srv.db.prepare('SELECT state FROM assignment_plans ORDER BY id DESC LIMIT 1').pluck().get()], [1, 'paused']);
  void client;
});

test('lo que no se puede programar se dice al guardar', async (t) => {
  const { srv, client, program, recipe, klass } = await setup(t), post = (body) => client.post(`${API}/plans`, { kind: 'schedule', repeat: 'week', days: [1], at: '14:00', recipe: recipe(), ...body });
  for (const body of [{ days: [] }, { days: [6] }, { at: '22:00' }, { at: '14:10' }, { repeat: 'once', days: [1, 2] }, { untilDay: '2027-01-01' }, { recipe: recipe([stop()], { due: { day: '2027-01-15' } }) }, { recipe: recipe([]) }]) fails(await post(body), 400);
  fails(await post({ recipe: recipe([stop()], { audience: { kind: 'rest', batchId: 1 } }) }), 400, 'rest_not_reusable');
  for (let i = 0; i < ASSIGNMENTS.schedules; i += 1) await program({ days: [1 + (i % 5)] });
  fails(await post({}), 409, 'max_plans');
  const empty = await newClass(srv, { teacher: klass.teacher, people: 0 });
  srv.db.prepare("DELETE FROM assignment_plans WHERE id = 1").run();
  fails(await post({ recipe: { ...recipe(), groupIds: [empty.group.id] } }), 409, 'nobody');
});

test('borradores: uno automático por clase, se pisa y caduca a los 14 días; retirar cabe siempre', async (t) => {
  const { srv, klass, client, plans, parts, recipe } = await setup(t), draft = async (more = {}) => ok(await client.post(`${API}/plans`, { kind: 'draft', recipe: { groupIds: [klass.group.id], tasks: [stop(more)] } })).plan;
  const first = await draft(), second = await draft({ packIds: ['beta'] });
  assert.deepEqual([second.id, second.title, (await plans()).length], [first.id, 'Asignatura beta', 1]);
  assert.equal(ok(await client.get(`${API}/start?groupId=${klass.group.id}`)).draft.id, first.id);
  ok(await client.patch(`${API}/plans/${first.id}`, { recipe: { groupIds: [klass.group.id], tasks: [stop({ packIds: ['gamma'] })] } }));
  assert.equal((await plans())[0].title, 'Asignatura gamma');
  const user = srv.services.users.getById(klass.teacher.id), save = () => parts.plans.saveDraft(user, recipe());
  while (srv.db.prepare("SELECT COUNT(*) FROM assignment_plans WHERE kind = 'draft'").pluck().get() < ASSIGNMENTS.drafts) save();
  save();
  assert.equal((await plans()).some(({ id }) => id === first.id), false, 'se va el automático más antiguo');
  save();
  assert.equal((await plans()).length, ASSIGNMENTS.drafts + 1, 'retirar funciona siempre');
  srv.db.prepare('DELETE FROM assignment_plans').run();
  const old = await draft();
  parts.plans.tick();
  srv.advanceDays(13); parts.plans.tick();
  assert.equal((await plans()).length, 1);
  srv.advanceDays(2); parts.plans.tick();
  assert.equal((await plans()).length, 0);
  // Mandar gasta el borrador
  const again = await draft();
  ok(await client.post(API, { requestId: 'con-borrador', planId: again.id, recipe: { groupIds: [klass.group.id], due: { day: '2027-01-29' }, tasks: [stop()] } }), 201);
  assert.equal((await plans()).length, 0);
  void old;
});

test('la estrella guarda una copia sin fecha ni preguntas, y se ve en la lista', async (t) => {
  const { klass, client, plans } = await setup(t), [item] = ok(await client.post(API, { requestId: 'estrella-1', recipe: { groupIds: [klass.group.id], due: { day: '2027-01-15' }, title: 'Mis tablas', tasks: [stop()] } }), 201).assignments;
  const { recipe } = ok(await client.get(`${API}/${item.id}/recipe`)), kept = ok(await client.post(`${API}/plans`, { kind: 'kept', title: item.title, recipe })).plan, now = async () => ok(await client.get(`${API}?groupId=${klass.group.id}`)).now[0].kept;
  assert.deepEqual([kept.kind, kept.title, kept.recipe.due, kept.recipe.tasks[0].pool, await now()], ['kept', 'Mis tablas', null, null, true]);
  ok(await client.delete(`${API}/plans/${kept.id}`));
  assert.deepEqual([await now(), (await plans()).length], [false, 0]);
  fails(await client.patch(`${API}/plans/${kept.id}`, { title: 'x' }), 404);
});
