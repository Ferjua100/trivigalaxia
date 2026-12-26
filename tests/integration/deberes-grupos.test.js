// Grupos pequeños, ajuste de cada persona y quien entra o sale de la clase (docs/DEBERES.md §2.2, §5 y §20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { ASSIGNMENTS } from '../../shared/assignments.js';
import { dayIn, newClass, personRow, putWork, textOf } from '../deberes-kit.js';

const API = '/api/assignments';
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const fails = (res, status, reason) => { assert.equal(res.status, status, JSON.stringify(res.body)); if (reason) assert.ok([res.body.error.code, res.body.error.details?.reason].includes(reason), JSON.stringify(res.body)); };
const stop = (more = {}) => ({ kind: 'questions', packIds: ['alfa'], count: 10, ...more });

async function setup(t, options = {}) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  srv.setNow('2027-01-12T10:00:00Z');
  const klass = await newClass(srv, { people: 4, ...options }), { client } = klass.teacher, g = klass.group.id;
  let n = 0;
  const send = async (tasks = [stop()], more = {}) => ok(await client.post(API, { requestId: `grupo-${n += 1}-xx`, recipe: { groupIds: [g], due: { day: dayIn(srv, 3) }, tasks, ...more } }), 201);
  const mine = (student) => srv.db.prepare('SELECT assignment_id FROM assignment_people WHERE user_id = ? ORDER BY assignment_id').pluck().all(student.id);
  const join = async () => { const student = await srv.registerUser({ grade: 3 }); srv.services.groups.join(srv.services.users.getById(student.id), klass.group.code, '1.1.1.1'); return student; };
  return { srv, klass, client, g, send, mine, join, parts: srv.services.assignments.parts };
}

test('hacer, cambiar y quitar un grupo; lo ya mandado no cambia, y «también los abiertos» se ponen a quien entra', async (t) => {
  const { srv, klass, client, g, send, mine } = await setup(t), [ana, leo, nora, hugo] = klass.students;
  const [cometa] = ok(await client.post(`${API}/subgroups`, { groupId: g, name: 'Cometa', icon: 'cometa', userIds: [ana.id, leo.id] })).subgroups;
  assert.deepEqual(cometa, { id: cometa.id, name: 'Cometa', icon: 'cometa', userIds: [ana.id, leo.id] });
  const audience = { kind: 'some', userIds: [], subgroupIds: [cometa.id] }, [one] = (await send([stop(), { kind: 'mistakes', packIds: [], count: 5 }], { audience, tailored: true })).assignments;
  await send([stop()], { audience: { kind: 'some', userIds: [ana.id], subgroupIds: [] } });
  ok(await client.patch(`${API}/subgroups/${cometa.id}`, { userIds: [ana.id, nora.id] }));
  assert.deepEqual([mine(leo), mine(nora)], [[one.id], []], 'la lista es la del momento');
  const { subgroups } = ok(await client.patch(`${API}/subgroups/${cometa.id}`, { name: 'Luna', userIds: [ana.id, nora.id, hugo.id], alsoOpen: true }));
  assert.deepEqual([subgroups[0].name, subgroups[0].userIds.length, mine(nora), mine(hugo)], ['Luna', 3, [], [one.id]], 'solo a quien entra ahora, y solo los de ese grupo');
  const [first, second] = Object.values(JSON.parse(personRow(srv, one, hugo).picks));
  assert.deepEqual([first.keys.length, new Set(first.keys).size, second.keys.length], [10, 10, 5]);
  assert.ok(first.keys.every((key) => textOf(srv, key).packId === 'alfa'));
  for (const body of [{ name: 'L' }, { name: 'x'.repeat(25) }, { userIds: [] }, { icon: '<b>' }]) fails(await client.patch(`${API}/subgroups/${cometa.id}`, body), 400);
  assert.deepEqual(ok(await client.delete(`${API}/subgroups/${cometa.id}`)).subgroups, []);
  assert.deepEqual(mine(hugo), [one.id]);
  for (let i = 0; i < ASSIGNMENTS.subgroups; i += 1) ok(await client.post(`${API}/subgroups`, { groupId: g, name: `Nave ${i}`, icon: 'cohete', userIds: [ana.id] }));
  fails(await client.post(`${API}/subgroups`, { groupId: g, name: 'Una más', icon: 'cohete', userIds: [ana.id] }), 409, 'max_subgroups');
});

test('el ajuste de una persona cuenta en los próximos, y el de esta vez solo en estos', async (t) => {
  const { srv, klass, client, g, send } = await setup(t), [ana, leo] = klass.students, recipeOf = (one, who) => Object.values(JSON.parse(personRow(srv, one, who).picks))[0];
  ok(await client.put(`${API}/prefs`, { groupId: g, userId: ana.id, shift: 1 }));
  const [one] = (await send([stop()], { tailored: true, people: { [leo.id]: { shift: -1 } } })).assignments, [two] = (await send([stop()], { tailored: true })).assignments;
  assert.deepEqual([one, two].map((sent) => [ana, leo].map((who) => recipeOf(sent, who).r)), [[3, 1], [3, 2]]);
  assert.deepEqual([recipeOf(one, leo).s, recipeOf(one, ana).s], [-1, 0], 'se guarda el ajuste de esta vez, para que el informe no lo confunda con una mejora');
  ok(await client.put(`${API}/prefs`, { groupId: g, userId: ana.id, shift: 0 }));
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM class_member_prefs').pluck().get(), 0);
  fails(await client.put(`${API}/prefs`, { groupId: g, userId: ana.id, shift: 2 }), 400);
});

test('quien entra en la clase recibe los que siguen en plazo, una versión de cada tanda; los de un grupo, los vencidos y los cerrados, no', async (t) => {
  const { srv, klass, client, send, mine, join } = await setup(t), [ana] = klass.students;
  const past = (await send()).assignments[0], closed = (await send()).assignments[0];
  srv.db.prepare('UPDATE assignments SET due_day = ? WHERE id = ?').run(dayIn(srv, -1), past.id);
  ok(await client.patch(`${API}/${closed.id}`, { closed: true }));
  const all = (await send([stop(), { kind: 'calc', ops: ['resta'], count: 5 }], { tailored: true })).assignments[0];
  const some = await send([stop()], { audience: { kind: 'some', userIds: [ana.id], subgroupIds: [] } }), rest = (await send([stop({ packIds: ['beta'] })], { audience: { kind: 'rest', batchId: some.batchId } })).assignments[0];
  const nuevo = await join();
  assert.deepEqual(mine(nuevo), [all.id, rest.id]);
  const picks = JSON.parse(personRow(srv, all, nuevo).picks);
  assert.equal(picks[all.stops[0].id].keys.length, 10);
  assert.equal(personRow(srv, rest, nuevo).picks, null, 'sin medida hace lo de todos');
  assert.equal(ok(await client.get(`${API}?groupId=${klass.group.id}`)).now.find(({ id }) => id === all.id).people, 5);
});

test('quien sale deja sus grupos y su ajuste; si vuelve, recupera lo que tenía y lo nuevo', async (t) => {
  const { srv, klass, client, g, send, mine } = await setup(t), [ana, leo] = klass.students, one = (await send()).assignments[0];
  ok(await client.post(`${API}/subgroups`, { groupId: g, name: 'Cometa', icon: 'cometa', userIds: [ana.id, leo.id] }));
  ok(await client.put(`${API}/prefs`, { groupId: g, userId: ana.id, shift: -1 }));
  srv.advanceTime(20_000);
  putWork(srv, { ...one, tasks: { questions: { id: one.stops[0].id, kind: 'questions', total: 10, content: { fixed: JSON.parse(srv.db.prepare('SELECT content FROM assignment_tasks').pluck().get()).fixed } } }, people: {} }, 'questions', ana, { right: 7 });
  ok(await client.delete(`/api/groups/${g}/members/${ana.id}`));
  assert.deepEqual([srv.db.prepare('SELECT user_id FROM class_subgroup_members').pluck().all(), srv.db.prepare('SELECT COUNT(*) FROM class_member_prefs').pluck().get()], [[leo.id], 0]);
  assert.equal(ok(await client.get(`${API}?groupId=${g}`)).now[0].people, 3);
  const two = (await send()).assignments[0];
  srv.services.groups.join(srv.services.users.getById(ana.id), klass.group.code, '1.1.1.1');
  assert.deepEqual([mine(ana), srv.db.prepare('SELECT correct FROM assignment_work WHERE user_id = ?').pluck().get(ana.id)], [[one.id, two.id], 7]);
});

test('si algo falla al entrar, entra igual y se le ponen al arrancar', async (t) => {
  const { srv, send, mine, join, parts } = await setup(t), one = (await send([stop()], { tailored: true })).assignments[0], { build } = parts, real = build.picksFor;
  srv.ctx.log.error = () => {};
  build.picksFor = () => { throw new Error('roto'); };
  const nuevo = await join();
  build.picksFor = real;
  assert.deepEqual(mine(nuevo), []);
  parts.plans.tick();
  assert.deepEqual(mine(nuevo), [one.id]);
});
