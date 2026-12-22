// Monedas de premio (docs/CONTROL.md §1.4): quién las da, a quién, topes, doble envío, avisos y lista del profe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { captureEvents, fails, ok } from '../solo-kit.js';
import { GAME_EVENTS } from '../../server/services/events.js';
import { CONTROL } from '../../shared/constants.js';

async function setup(t, pupils = 3) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow('2031-03-10T11:00:00Z');
  const teacher = await newTeacher(srv);
  const group = await newGroup(teacher);
  const students = [];
  for (let i = 0; i < pupils; i++) students.push(await newStudent(srv, group));
  let n = 0;
  /** Envío con un identificador nuevo cada vez, salvo que se diga otro. */
  const give = (body = {}, who = teacher) => who.client.post('/api/teacher/gifts', { groupId: group.id, userIds: 'all', coins: 50, reason: 'trabajo', requestId: `envio-${++n}-prueba`, ...body });
  const wallet = (who) => srv.services.users.getWallet(who.id);
  const list = async (who = teacher, id = group.id) => (await ok(who.client.get(`/api/teacher/gifts?groupId=${id}`))).gifts;
  const notices = async (who) => (await ok(who.client.get('/api/me'))).notices.gifts;
  return { srv, teacher, group, students, give, wallet, list, notices };
}

test('dar monedas a toda la clase o a algunos: llegan enteras, sin XP, sin tope de juego y sin mover misiones ni logros', async (t) => {
  const { srv, students, give, wallet, notices } = await setup(t);
  const events = captureEvents(srv, GAME_EVENTS);
  const before = students.map(wallet);
  const missions = await ok(students[0].client.get('/api/missions'));
  const achievements = (await ok(students[0].client.get('/api/achievements'))).achievements;
  assert.deepEqual(await ok(give()), { given: 3, coins: 50, total: 150 });
  assert.deepEqual(await ok(give({ userIds: [students[1].id], coins: 500, reason: 'ayuda' })), { given: 1, coins: 500, total: 500 });
  assert.deepEqual(students.map(wallet), before.map((w, i) => ({ ...w, coins: w.coins + 50 + (i === 1 ? 500 : 0) })));
  assert.equal(srv.services.users.getById(students[0].id).xp, 0);
  assert.deepEqual(events, []);
  assert.deepEqual((await ok(students[0].client.get('/api/missions'))).daily.missions, missions.daily.missions);
  assert.deepEqual((await ok(students[0].client.get('/api/achievements'))).achievements, achievements);
  assert.deepEqual((await notices(students[1])).map(({ coins, reason }) => [coins, reason]), [[50, 'trabajo'], [500, 'ayuda']]);
});

test('datos incorrectos, clases ajenas y alumnos de fuera: no se da nada a nadie', async (t) => {
  const { srv, teacher, group, students, give, wallet } = await setup(t);
  const other = await newTeacher(srv);
  const outsider = await srv.registerUser();
  const before = students.map((s) => wallet(s).coins);
  for (const body of [
    { coins: CONTROL.giftMin - 1 }, { coins: CONTROL.giftMax + 1 }, { coins: 10.5 }, { coins: '50' }, { coins: undefined }, { reason: 'porque me cae bien' }, { reason: undefined },
    { userIds: [] }, { userIds: 'todos' }, { userIds: [students[0].id, students[0].id] }, { userIds: ['x'] }, { userIds: undefined },
    { requestId: undefined }, { requestId: 'corto' }, { requestId: 'con espacios y cosas' }, { requestId: 'x'.repeat(65) }, { groupId: 'abc' },
  ]) await fails(give(body), 400, 'validation');
  const stranger = await fails(give({ userIds: [students[0].id, outsider.id] }), 400, 'validation');
  assert.deepEqual([stranger.details.reason, stranger.details.userIds], ['not_in_group', [outsider.id]]);
  await fails(give({}, other), 404, 'not_found');
  await fails(give({ groupId: 9999 }), 404, 'not_found');
  await fails(give({}, students[0]), 403, 'teacher_required');
  await fails(students[0].client.get(`/api/teacher/gifts?groupId=${group.id}`), 403, 'teacher_required');
  await fails(other.client.get(`/api/teacher/gifts?groupId=${group.id}`), 404, 'not_found');
  assert.equal((await srv.client().post('/api/teacher/gifts', {})).status, 401);
  assert.equal((await fails(give({ groupId: (await newGroup(teacher, { name: 'Vacía' })).id }), 409, 'conflict')).details.reason, 'no_students');
  assert.deepEqual(students.map((s) => wallet(s).coins), before);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM teacher_gifts').get().n, 0);
});

test('doble envío: el mismo identificador paga una vez, a la vez o más tarde', async (t) => {
  const { srv, students, give, wallet, list } = await setup(t);
  const before = wallet(students[0]).coins;
  const requestId = 'doble-clic-1';
  const results = await Promise.all([give({ requestId }), give({ requestId }), give({ requestId })]);
  for (const res of results) assert.deepEqual([res.status, res.body], [200, { given: 3, coins: 50, total: 150 }]);
  // Un reintento, incluso cambiado, cuenta lo que se dio de verdad.
  assert.deepEqual(await ok(give({ requestId, coins: 500, userIds: [students[0].id] })), { given: 3, coins: 50, total: 150 });
  assert.equal(wallet(students[0]).coins, before + 50);
  assert.equal((await list()).length, 1);
  // El mismo identificador de otro profe es otro envío.
  const other = await newTeacher(srv);
  const second = await newGroup(other);
  await ok(students[0].client.post('/api/groups/join', { code: second.code }));
  await ok(give({ requestId, groupId: second.id }, other));
  assert.equal(wallet(students[0]).coins, before + 100);
});

test('tope por alumno y día sumando todos los profes: si uno se pasa no se da a nadie; mañana vuelve a empezar', async (t) => {
  const { srv, students, give, wallet } = await setup(t);
  const other = await newTeacher(srv);
  const second = await newGroup(other);
  const [lucky] = students;
  await ok(lucky.client.post('/api/groups/join', { code: second.code }));
  await ok(give({ userIds: [lucky.id], coins: 500 }));
  await ok(give({ userIds: [lucky.id], coins: 480, groupId: second.id }, other));
  const before = students.map((s) => wallet(s).coins);
  const error = await fails(give({ coins: 21 }), 409, 'conflict');
  assert.deepEqual(error.details, { reason: 'gift_limit', userIds: [lucky.id], max: CONTROL.giftPerStudentPerDay });
  assert.match(error.message, /1 alumno/);
  assert.deepEqual(students.map((s) => wallet(s).coins), before);
  await ok(give({ coins: 20 }));
  // Dos envíos a la vez que juntos se pasan: entra uno.
  const race = await Promise.all([give({ userIds: [students[1].id], coins: 490 }), give({ userIds: [students[1].id], coins: 490 }), give({ userIds: [students[1].id], coins: 490 })]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 200, 409]);
  srv.advanceDays(1);
  await ok(give({ coins: 500 }));
});

test('avisos: al momento si está conectado, en notices si no, y se ven una sola vez en cualquier dispositivo', async (t) => {
  const { srv, students, give, notices } = await setup(t);
  const [here, away] = students;
  const ws = await srv.connectWs({ client: here.client });
  await ws.waitFor('hello');
  await ok(give());
  const live = await ws.waitFor('gift_new');
  assert.deepEqual([live.coins, live.reason, Object.keys(live).sort()], [50, 'trabajo', ['coins', 'id', 'reason', 't']]);
  const [pending] = await notices(here);
  assert.deepEqual(pending, { id: live.id, coins: 50, reason: 'trabajo' });
  const [others] = await notices(away);
  assert.notEqual(others.id, live.id);
  assert.deepEqual(await ok(here.client.post('/api/me/gifts/seen', { ids: [live.id, others.id] })), { ok: true });
  const elsewhere = await srv.login(here.username);
  assert.deepEqual((await ok(elsewhere.get('/api/me'))).notices.gifts, []);
  assert.deepEqual(await notices(away), [others], 'nadie puede dar por visto el de otro');
  await ok(here.client.post('/api/me/gifts/seen', { ids: [live.id] }));
  for (const ids of [undefined, 'todos', ['x'], [1, 1]]) await fails(here.client.post('/api/me/gifts/seen', { ids }), 400, 'validation');
  assert.equal((await srv.client().post('/api/me/gifts/seen', { ids: [1] })).status, 401);
  assert.deepEqual((await srv.client().get('/api/me?optional=1')).body.notices, {});
});

test('lista del profe: los últimos 30 envíos agrupados, y solo con quienes siguen en la clase', async (t) => {
  const { srv, teacher, group, students, give, list } = await setup(t);
  await ok(give({ coins: 25, reason: 'fiesta' }));
  const [gift] = await list();
  assert.deepEqual([gift.coins, gift.reason, gift.day, gift.count, gift.createdAt.slice(0, 10)], [25, 'fiesta', '2031-03-10', 3, '2031-03-10']);
  assert.deepEqual(gift.students.map((s) => s.username).sort(), students.map((s) => s.username).sort());
  assert.deepEqual(Object.keys(gift.students[0]).sort(), ['alias', 'userId', 'username']);
  await ok(teacher.client.delete(`/api/groups/${group.id}/members/${students[0].id}`));
  assert.deepEqual([(await list())[0].count, (await list())[0].students.length], [3, 2]);
  for (let i = 0; i < 31; i++) await ok(give({ userIds: [students[1].id], coins: 5 }));
  const all = await list();
  assert.equal(all.length, 30);
  assert.ok(all[0].id > all[29].id && all.every((g) => g.coins === 5));
  // El premio que ya se dio es del alumno, aunque el profe borre su cuenta o la clase.
  const kept = srv.services.users.getWallet(students[1].id).coins;
  srv.services.accountData.deleteUser(teacher.id);
  assert.equal(srv.services.users.getWallet(students[1].id).coins, kept);
  assert.equal((await ok(students[1].client.get('/api/me'))).notices.gifts.length, 32);
});
