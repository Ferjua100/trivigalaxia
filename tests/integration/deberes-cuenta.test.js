// La descarga y el borrado de una cuenta con deberes nuevos (docs/DEBERES.md §5 y §17).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, TEST_PASSWORD } from '../helpers.js';
import { dayIn, finishAll, newClass, putAssignment, putSubgroup, putText } from '../deberes-kit.js';

const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const exported = async (srv, who) => ok(await who.client.get('/api/adults/export', await srv.adultHeaders(who.client)));
const remove = async (srv, who) => ok(await who.client.post('/api/adults/delete-account', { password: TEST_PASSWORD }, await srv.adultHeaders(who.client)));
const TABLES = ['class_subgroups', 'class_subgroup_members', 'class_member_prefs', 'assignment_plans', 'assignment_batches', 'assignments', 'assignment_tasks', 'assignment_people', 'assignment_answered', 'assignment_work', 'assignment_levels'];

/** Una clase con de todo: grupo, ajuste, unos mandados a medida y hechos, un programado, un borrador y una pregunta propia mandada. */
async function setup(t) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  srv.services.control.update(null, { plans: true, globe: true });      // los dos interruptores salen apagados
  srv.setNow('2027-01-12T10:00:00Z');
  const klass = await newClass(srv), { teacher, group, students } = klass, [ana, leo] = students, { client } = teacher, API = '/api/assignments';
  const own = ok(await client.post(`${API}/own-question`, { question: { d: 2, t: 'multiple', q: '¿Cómo se llama nuestra mascota?', o: ['Trufa', 'Luna', 'Sol', 'Mar'], a: 0, x: '' } })).question;
  const base = { groupIds: [group.id], tasks: [{ kind: 'questions', packIds: ['alfa'], count: 10 }] }, sub = putSubgroup(srv, klass, [ana, leo], { name: 'Nebulosa' });
  ok(await client.put(`${API}/prefs`, { groupId: group.id, userId: ana.id, shift: -1 }));
  const send = async (requestId, more) => ok(await client.post(API, { requestId, recipe: { ...base, due: { day: dayIn(srv, 3) }, ...more } }), 201).assignments[0];
  const one = await send('cuenta-0001', { tailored: true }), mine = await send('cuenta-0002', { tasks: [{ kind: 'questions', count: 1, fixed: [own.id] }], audience: { kind: 'some', userIds: [], subgroupIds: [sub] } });
  ok(await client.post(`${API}/plans`, { kind: 'schedule', repeat: 'week', days: [1], at: '14:00', recipe: { ...base, due: { weekday: 5 } } }));
  ok(await client.post(`${API}/plans`, { kind: 'draft', recipe: base }));
  ok(await client.put(`${API}/holidays`, { days: [{ from: '2027-02-12', to: '2027-02-12', name: 'Carnaval' }], off: [] }));
  finishAll(srv, putAssignment(srv, klass), ana);
  srv.db.prepare('UPDATE assignment_people SET excused_at = 1 WHERE user_id = ? AND assignment_id = ?').run(ana.id, one.id);
  srv.db.prepare('INSERT INTO assignment_levels (user_id, difficulty, answers, correct) VALUES (?, 1, 10, 7)').run(ana.id);
  const count = (table, where = '1') => srv.db.prepare(`SELECT COUNT(*) FROM ${table} WHERE ${where}`).pluck().get();
  return { srv, klass, teacher, ana, leo, one, mine, count };
}

test('la descarga del alumno: lo suyo, sin a medida, grupos, ajuste ni «No hace falta»', async (t) => {
  const { srv, teacher, ana, leo } = await setup(t), { tables } = await exported(srv, ana), text = JSON.stringify(tables);
  for (const name of ['class_subgroup_members', 'class_member_prefs', 'assignment_levels', 'class_subgroups', 'assignments', 'assignment_tasks', 'assignment_texts', 'assignment_plans', 'assignment_batches']) assert.equal(tables[name], undefined, name);
  assert.ok(tables.assignment_people.length === 3 && tables.assignment_people.every((row) => row.user_id === ana.id && !('picks' in row) && !('excused_at' in row)));
  assert.ok(tables.assignment_work.length > 0 && tables.assignment_work.every((row) => !('void' in row)));
  for (const word of ['Nebulosa', 'Trufa', leo.username, teacher.username, '"shift"', '"bag"', 'tailored']) assert.equal(text.includes(word), false, word);
  const mine = (await exported(srv, teacher)).tables;
  assert.deepEqual([mine.class_subgroups[0].name, mine.assignments.length, mine.assignment_plans.length, mine.assignment_people, mine.assignment_work], ['Nebulosa', 3, 2, undefined, undefined], 'su docente sí tiene sus grupos, planes y deberes');
});

test('borrar la cuenta del alumno quita lo suyo y nada más', async (t) => {
  const { srv, ana, leo, count } = await setup(t), before = count('assignments');
  await remove(srv, ana);
  assert.deepEqual(srv.services.accountData.remainingRows(ana.id), {});
  assert.deepEqual([count('assignments'), count('assignment_people', `user_id = ${leo.id}`), count('class_subgroup_members')], [before, 3, 1]);
  assert.deepEqual(srv.db.pragma('foreign_key_check'), []);
  srv.services.assignments.parts.plans.tick();
});

test('borrar la cuenta docente se lleva clases, deberes, planes y textos propios, sin claves rotas; lo ganado se queda', async (t) => {
  const { srv, teacher, ana, count } = await setup(t), xp = srv.services.users.getById(ana.id).xp;
  assert.ok(count('assignment_texts', `owner_id = ${teacher.id}`) === 1);
  await remove(srv, teacher);
  assert.deepEqual(TABLES.filter((table) => !['assignment_levels', 'assignment_answered'].includes(table) && count(table)), []);
  assert.equal(count('assignment_texts', 'owner_id IS NOT NULL'), 0);
  assert.deepEqual(srv.services.accountData.remainingRows(teacher.id), {});
  assert.deepEqual([srv.db.pragma('foreign_key_check'), srv.db.pragma('integrity_check', { simple: true })], [[], 'ok']);
  assert.equal(srv.services.users.getById(ana.id).xp, xp);
  srv.services.assignments.parts.plans.tick();
  assert.equal(count('assignments'), 0);
});

test('los textos que ya no usa nadie se quitan; los que siguen en unos deberes o en lo que le tocó a alguien, no', async (t) => {
  const { srv, teacher, mine, count } = await setup(t), { texts, plans } = srv.services.assignments.parts, own = () => count('assignment_texts', `owner_id = ${teacher.id}`);
  putText(srv, { id: 'custom:9:9', packId: 'custom:9', d: 1, t: 'truefalse', q: '¿Suelta?', a: true, x: '' }, teacher.id);
  assert.equal(own(), 2);
  assert.equal(texts.sweep(), 1);
  assert.equal(own(), 1);
  srv.services.assignments.parts.manage.remove(teacher, mine.id);
  plans.tick();
  assert.equal(own(), 0);
  assert.ok(count('assignment_texts') > 0, 'las del juego no se barren');
});

test('la foto y el audio que solo siguen en unos deberes mandados no se borran con la limpieza de cada día; sin ellos, sí', async (t) => {
  const { srv, teacher } = await setup(t), { images, sounds } = srv.services, id = 'ab'.repeat(16), data = Buffer.from('x');
  // Son de otra persona: su docente mandó un paquete de la biblioteca. El disparador de la base solo guarda las propias.
  const author = (await srv.registerUser({ teacher: true })).id, count = () => ['custom_images', 'custom_sounds'].map((table) => srv.db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get());
  const put = () => { srv.db.prepare("INSERT INTO custom_images (id, user_id, type, w, h, bytes, created_at, data) VALUES (?, ?, 'image/webp', 1, 1, 1, 0, ?)").run(id, author, data); srv.db.prepare('INSERT INTO custom_sounds (id, user_id, ms, bytes, created_at, data) VALUES (?, ?, 1000, 1, 0, ?)').run(id, author, data); };
  put();
  const key = putText(srv, { id: 'custom:9:8', packId: 'custom:9', d: 1, t: 'truefalse', q: '¿Con foto?', a: true, x: '', img: `foto:${id}`, snd: `audio:${id}` }, teacher.id);
  images.cleanup(); sounds.cleanup();
  assert.deepEqual(count(), [1, 1]);
  srv.db.prepare('DELETE FROM assignment_texts WHERE key = ?').run(key);
  images.cleanup(); sounds.cleanup();
  assert.deepEqual(count(), [0, 0]);
});
