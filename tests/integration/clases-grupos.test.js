// «Mis clases» (docs/CLASES.md): grupos, códigos, entrar y salir, permisos y límites por la API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, ROOM } from '../../shared/constants.js';
import { startTestServer } from '../helpers.js';
import { fails, mine, newGroup, newStudent, newTeacher, ok, sendHomework } from '../clases-kit.js';

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, [], 'todos los módulos cargan');
  return srv;
}

test('una cuenta de profe crea, cambia y borra sus clases; el código sirve para unirse', async (t) => {
  const srv = await start(t);
  const profe = await newTeacher(srv);
  const empty = await ok(profe.client.get('/api/groups'));
  assert.deepEqual(empty, { groups: [], limits: GROUPS, messageAlerts: {} });

  const group = await newGroup(profe, { name: '  3.º   B ', grade: 3 });
  assert.deepEqual(Object.keys(group).sort(), ['code', 'color', 'createdAt', 'grade', 'homeworkOpen', 'id', 'joinOpen', 'memberCount', 'name']);
  assert.deepEqual([group.name, group.grade, group.color, group.joinOpen, group.memberCount, group.homeworkOpen], ['3.º B', 3, GROUPS.colors[0], true, 0, 0]);
  assert.equal(group.code.length, GROUPS.codeLength);
  assert.ok([...group.code].every((char) => ROOM.codeAlphabet.includes(char)));

  const { group: changed } = await ok(profe.client.patch(`/api/groups/${group.id}`, { name: 'Los cometas', grade: null, color: GROUPS.colors[3], joinOpen: false }));
  assert.deepEqual([changed.name, changed.grade, changed.color, changed.joinOpen, changed.code], ['Los cometas', null, GROUPS.colors[3], false, group.code]);

  for (const [body, field] of [[{}, 'name'], [{ name: 'A' }, 'name'], [{ name: 'x'.repeat(31) }, 'name'], [{ name: 'Los gilipollas' }, 'name'], [{ name: 'Bien', grade: 7 }, 'grade'], [{ name: 'Bien', color: '#000000' }, 'color']]) {
    assert.equal((await fails(profe.client.post('/api/groups', body), 400, 'validation')).details.field, field, JSON.stringify(body));
  }
  await fails(profe.client.patch(`/api/groups/${group.id}`, {}), 400, 'validation');

  assert.deepEqual(await ok(profe.client.delete(`/api/groups/${group.id}`)), { ok: true });
  await fails(profe.client.get(`/api/groups/${group.id}`), 404, 'not_found');
});

test('rutas de profe: sin cuenta de profe 403, clase ajena 404, y se comprueba en cada petición', async (t) => {
  const srv = await start(t);
  const profe = await newTeacher(srv);
  const other = await newTeacher(srv);
  const group = await newGroup(profe);
  const student = await newStudent(srv, group);
  const homework = await sendHomework(srv, profe, group);
  const own = await newGroup(other);
  const g = `/api/groups/${group.id}`;
  const h = `/api/groups/homework/${homework.id}`;
  // [método, ruta, cuerpo, ¿es de una clase concreta?]
  const routes = [
    ['GET', '/api/groups'], ['POST', '/api/groups', { name: 'Nueva' }],
    ['GET', g, undefined, true], ['PATCH', g, { name: 'Robada' }, true], ['POST', `${g}/code`, {}, true], ['DELETE', g, undefined, true],
    ['PATCH', `${g}/members/${student.id}`, { alias: 'Ana' }, true], ['GET', `${g}/members/${student.id}`, undefined, true], ['DELETE', `${g}/members/${student.id}`, undefined, true],
    ['GET', `${g}/progress`, undefined, true], ['GET', `${g}/progress/csv`, undefined, true],
    ['POST', '/api/groups/homework/preview', { packIds: ['alfa'], difficulty: 1, count: 5 }],
    ['POST', '/api/groups/homework', { groupIds: [group.id], title: 'X1', packIds: ['alfa'], difficulty: 1, questionIds: ['alfa-1-001', 'alfa-1-002', 'alfa-1-003', 'alfa-1-004', 'alfa-1-005'], dueDay: homework.dueDay }, true],
    ['GET', h, undefined, true], ['GET', `${h}/csv`, undefined, true], ['PATCH', h, { closed: true }, true], ['DELETE', h, undefined, true],
  ];
  for (const [method, path, body, owned] of routes) {
    await fails(srv.client().request(method, path, body), 401, 'unauthorized');
    const err = await fails(student.client.request(method, path, body), 403, 'teacher_required');
    assert.ok(err.message);
    if (owned) await fails(other.client.request(method, path, body), 404, 'not_found');
  }
  // Mezclar una clase propia con una ajena no manda nada a ninguna.
  await fails(other.client.post('/api/groups/homework', { ...routes[12][2], groupIds: [own.id, group.id] }), 404, 'not_found');
  assert.equal((await ok(other.client.get(`/api/groups/${own.id}`))).homework.length, 0);

  // Al quitarle la cuenta de profe se queda sin acceso al momento, pero no pierde nada.
  srv.services.users.setTeacher(profe.id, false);
  await fails(profe.client.get(g), 403, 'teacher_required');
  assert.deepEqual(await mine(student), { groups: [], homework: [], pending: 0 });
  assert.equal((await ok(student.client.get('/api/me'))).notices.homeworkPending, 0);
  await fails(student.client.post('/api/games', { mode: 'homework', homeworkId: homework.id }), 404, 'not_found');
  await fails((await srv.registerUser()).client.get(`/api/groups/join/${group.code}`), 404, 'not_found');
  srv.services.users.setTeacher(profe.id, true);
  assert.equal((await ok(profe.client.get(g))).members.length, 1);
  assert.equal((await mine(student)).pending, 1);
});

test('unirse: vista previa, código con espacios y minúsculas, motivos de cada error y salirse', async (t) => {
  const srv = await start(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe, { grade: 4 });
  const student = await srv.registerUser();
  const typed = `${group.code.slice(0, 3)}-${group.code.slice(3)} `.toLowerCase();

  assert.deepEqual(await ok(student.client.get(`/api/groups/join/${encodeURIComponent(typed)}`)), {
    group: { name: group.name, color: group.color, teacher: profe.username, grade: 4 }, alreadyMember: false,
  });
  assert.equal((await mine(student)).groups.length, 0, 'mirar no es entrar');
  const joined = await ok(student.client.post('/api/groups/join', { code: typed }));
  assert.deepEqual([joined.group.id, joined.group.name, joined.group.teacher], [group.id, group.name, profe.username]);
  assert.equal((await ok(student.client.get(`/api/groups/join/${group.code}`))).alreadyMember, true);
  assert.equal((await fails(student.client.post('/api/groups/join', { code: group.code }), 409, 'conflict')).details.reason, 'already_member');

  const inGroup = await mine(student);
  assert.deepEqual(Object.keys(inGroup.groups[0]).sort(), ['color', 'id', 'joinedAt', 'name', 'teacher', 'waiting']);
  assert.equal(JSON.stringify(inGroup).includes(group.code), false, 'al alumno no se le enseña el código');

  assert.equal((await fails(student.client.get('/api/groups/join/ABCDE'), 400, 'validation')).details.field, 'code');
  await fails(student.client.post('/api/groups/join', {}), 400, 'validation');
  assert.equal((await fails(profe.client.get(`/api/groups/join/${group.code}`), 409, 'conflict')).details.reason, 'teacher_account');

  // Código nuevo: el de antes deja de valer. Entrada cerrada: nadie entra.
  const { group: renewed } = await ok(profe.client.post(`/api/groups/${group.id}/code`));
  assert.notEqual(renewed.code, group.code);
  const late = await srv.registerUser();
  await fails(late.client.get(`/api/groups/join/${group.code}`), 404, 'not_found');
  await ok(profe.client.patch(`/api/groups/${group.id}`, { joinOpen: false }));
  assert.equal((await fails(late.client.post('/api/groups/join', { code: renewed.code }), 403, 'locked')).details.reason, 'join_closed');

  assert.deepEqual(await ok(student.client.delete(`/api/groups/mine/${group.id}`)), { ok: true });
  await fails(student.client.delete(`/api/groups/mine/${group.id}`), 404, 'not_found');
  assert.equal((await ok(profe.client.get(`/api/groups/${group.id}`))).members.length, 0);
});

test('límites: clases por profe, alumnos por clase y clases por alumno', async (t) => {
  const srv = await start(t);
  const profe = await newTeacher(srv);
  const groups = [];
  for (let i = 0; i < GROUPS.maxPerTeacher; i++) groups.push(await newGroup(profe, { name: `Clase ${i + 1}` }));
  assert.equal(new Set(groups.map((g) => g.code)).size, groups.length);
  assert.equal((await fails(profe.client.post('/api/groups', { name: 'Otra' }), 409, 'conflict')).details.reason, 'max_groups');

  const student = await srv.registerUser();
  for (const group of groups.slice(0, GROUPS.maxPerStudent)) await ok(student.client.post('/api/groups/join', { code: group.code }));
  assert.equal((await fails(student.client.post('/api/groups/join', { code: groups.at(-1).code }), 409, 'conflict')).details.reason, 'too_many_groups');

  const { users } = srv.services;
  const add = srv.db.prepare('INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, ?)');
  for (let i = 0; i < GROUPS.maxMembers; i++) {
    const user = users.create({ username: `Relleno${'bcdfghjklm'[i % 10]}${'npqrtvwz'[Math.floor(i / 10)]}`, passwordHash: 'x', recoveryHash: 'x', grade: 3, avatar: 'lumi' });
    add.run(groups.at(-1).id, user.id, 0, '2020-01-01');
  }
  const late = await srv.registerUser();
  assert.equal((await fails(late.client.post('/api/groups/join', { code: groups.at(-1).code }), 409, 'conflict')).details.reason, 'group_full');

  // Tope de deberes por clase.
  const homework = await sendHomework(srv, profe, groups[0]);
  srv.db.prepare(`WITH RECURSIVE n(i) AS (SELECT 2 UNION ALL SELECT i + 1 FROM n WHERE i < ${GROUPS.maxHomeworkPerGroup})
    INSERT INTO homework (group_id, title, difficulty, question_count, due_day, created_at, pack_ids, packs, question_ids, questions)
    SELECT group_id, title, difficulty, question_count, due_day, created_at, pack_ids, packs, question_ids, questions FROM homework, n WHERE id = ?`).run(homework.id);
  const res = await profe.client.post('/api/groups/homework', { groupIds: [groups[1].id, groups[0].id], title: 'Uno más', packIds: ['alfa'], difficulty: 1, questionIds: [1, 2, 3, 4, 5].map((n) => `alfa-1-00${n}`), dueDay: homework.dueDay });
  assert.deepEqual([res.status, res.body.error.details.reason, res.body.error.details.groupId], [409, 'max_homework', groups[0].id]);
  assert.equal((await ok(profe.client.get(`/api/groups/${groups[1].id}`))).homework.length, 0, 'o todas o ninguna');
});

test('probar códigos: solo los que no existen gastan intentos, y bloquean la cuenta pero no a la clase entera', async (t) => {
  const srv = await start(t, { rateLimits: true });
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const guesser = await srv.registerUser();
  for (let i = 0; i < 12; i++) await ok(guesser.client.get(`/api/groups/join/${group.code}`));
  for (let i = 0; i < 10; i++) await fails(guesser.client.get('/api/groups/join/ZZZZZZ'), 404, 'not_found');
  const err = await fails(guesser.client.get(`/api/groups/join/${group.code}`), 429, 'rate_limited');
  assert.ok(err.details.retryAfterSeconds > 0);
  // Un compañero con la misma conexión entra sin problema, y a los diez minutos el primero también.
  await newStudent(srv, group);
  srv.advanceTime(11 * 60_000);
  await ok(guesser.client.post('/api/groups/join', { code: group.code }));
});

test('alumnos: «nombre en clase» solo para el profe, orden de lista y quitar a un alumno', async (t) => {
  const srv = await start(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const ana = await newStudent(srv, group);
  const leo = await newStudent(srv, group);
  const { member } = await ok(profe.client.patch(`/api/groups/${group.id}/members/${leo.id}`, { alias: ' Ándres  4 ' }));
  assert.equal(member.alias, 'Ándres 4');
  assert.deepEqual(Object.keys(member).sort(), ['alias', 'approved', 'avatar', 'frame', 'grade', 'homework', 'joinedAt', 'lastPlayedDay', 'level', 'userId', 'username', 'week']);
  await ok(profe.client.patch(`/api/groups/${group.id}/members/${ana.id}`, { alias: 'Zoe' }));
  const { members } = await ok(profe.client.get(`/api/groups/${group.id}`));
  assert.deepEqual(members.map((m) => m.alias), ['Ándres 4', 'Zoe']);
  assert.deepEqual([members[0].lastPlayedDay, members[0].week], [null, { answers: 0, correct: 0, accuracy: null }]);
  for (const alias of ['x'.repeat(25), 'gilipollas', 7]) {
    assert.equal((await fails(profe.client.patch(`/api/groups/${group.id}/members/${ana.id}`, { alias }), 400, 'validation')).details.field, 'alias');
  }
  // El alumno no lo ve en ninguna de sus pantallas, ni ve a sus compañeros.
  const seen = JSON.stringify([await mine(leo), (await leo.client.get('/api/me')).body]);
  assert.equal(seen.includes('Ándres'), false);
  assert.equal(seen.includes(ana.username), false);
  assert.equal((await ok(profe.client.patch(`/api/groups/${group.id}/members/${ana.id}`, { alias: '' }))).member.alias, null);

  await ok(profe.client.delete(`/api/groups/${group.id}/members/${ana.id}`));
  await fails(profe.client.delete(`/api/groups/${group.id}/members/${ana.id}`), 404, 'not_found');
  await fails(profe.client.get(`/api/groups/${group.id}/members/${ana.id}`), 404, 'not_found');
  assert.equal((await mine(ana)).groups.length, 0);
});
