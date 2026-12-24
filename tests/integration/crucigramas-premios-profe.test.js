// Ayudas de crucigramas que da el profe (docs/CONTROL.md §1.4 bis): quién, a quién, tope propio, doble envío, avisos y lista. Y las
// marcas de los crucigramas en las estadísticas y el perfil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { fails, ok } from '../solo-kit.js';
import { CONTROL } from '../../shared/constants.js';
import { HELP_RULES } from '../../shared/crosswords.js';

async function setup(t, { pupils = 3, crosswords = true } = {}) {
  const srv = await startTestServer(crosswords ? { crosswords: true } : {});
  t.after(() => srv.close());
  srv.setNow('2031-03-10T11:00:00Z');
  const teacher = await newTeacher(srv);
  const group = await newGroup(teacher);
  const students = [];
  for (let i = 0; i < pupils; i++) students.push(await newStudent(srv, group));
  let n = 0;
  const give = (body = {}, who = teacher) => who.client.post('/api/teacher/gifts', { groupId: group.id, userIds: 'all', help: 'letter', amount: 2, reason: 'trabajo', requestId: `ayuda-${++n}-prueba`, ...body });
  const bag = (who) => srv.services.crosswordHelps.bag(who.id);
  const lists = () => ok(teacher.client.get(`/api/teacher/gifts?groupId=${group.id}`));
  const notices = async (who) => (await ok(who.client.get('/api/me'))).notices;
  return { srv, teacher, group, students, give, bag, lists, notices };
}

test('dar ayudas a la clase o a uno: se guardan en su bolsa, no tocan las monedas y salen en su aviso', async (t) => {
  const { srv, students, give, bag, lists, notices } = await setup(t);
  const coins = students.map((s) => srv.services.users.getWallet(s.id).coins);
  const before = students.map(bag);
  assert.deepEqual(await ok(give()), { given: 3, help: 'letter', amount: 2, total: 6 });
  assert.deepEqual(await ok(give({ userIds: [students[1].id], help: 'word', amount: 1, reason: 'ayuda' })), { given: 1, help: 'word', amount: 1, total: 1 });
  assert.deepEqual(students.map(bag), before.map((b, i) => ({ ...b, letter: b.letter + 2, word: b.word + (i === 1 ? 1 : 0) })));
  assert.deepEqual(students.map((s) => srv.services.users.getWallet(s.id).coins), coins);
  const seen = await notices(students[1]);
  assert.deepEqual(seen.helpGifts.map(({ help, amount, reason }) => [help, amount, reason]), [['letter', 2, 'trabajo'], ['word', 1, 'ayuda']]);
  assert.deepEqual(seen.gifts, [], 'las ayudas no se cuelan entre las monedas: una pestaña anterior no sabría pintarlas');
  // visto: solo lo suyo
  const ids = seen.helpGifts.map((g) => g.id);
  await ok(students[0].client.post('/api/me/gifts/seen', { helpIds: ids }));
  assert.equal((await notices(students[1])).helpGifts.length, 2);
  await ok(students[1].client.post('/api/me/gifts/seen', { ids: [], helpIds: ids }));
  assert.deepEqual((await notices(students[1])).helpGifts, []);
  // la lista del profe, aparte de las monedas y con el nombre de cada alumno
  const { gifts, helps } = await lists();
  assert.deepEqual(gifts, []);
  assert.deepEqual(helps.map(({ help, amount, count, students: who }) => [help, amount, count, who.length]), [['word', 1, 1, 1], ['letter', 2, 3, 3]]);
});

test('tope del día propio, todos o ninguno, y un reintento no da dos veces', async (t) => {
  const { srv, students, give, bag } = await setup(t);
  await ok(give({ userIds: [students[0].id], amount: CONTROL.helpPerStudentPerDay }));
  const full = await fails(give({ amount: 1 }), 409, 'conflict');
  assert.deepEqual([full.details.reason, full.details.userIds, full.details.max], ['gift_limit', [students[0].id], CONTROL.helpPerStudentPerDay]);
  assert.equal(bag(students[1]).letter, 0, 'si uno se pasa, no se da a nadie');
  // las monedas llevan su propio tope: no se estorban
  await ok(give({ help: undefined, amount: undefined, coins: 50 }));
  const again = { userIds: [students[1].id], amount: 1, requestId: 'el-mismo-envio' };
  const first = await ok(give(again));
  assert.deepEqual(await ok(give(again)), first);
  assert.equal(bag(students[1]).letter, 1);
  srv.setNow('2031-03-11T11:00:00Z');
  await ok(give({ userIds: [students[0].id], amount: 1 }));
  assert.equal(bag(students[0]).letter, CONTROL.helpPerStudentPerDay + 1);
});

test('con la bolsa llena no pasa de su límite', async (t) => {
  const { srv, students, give, bag } = await setup(t, { pupils: 1 });
  srv.services.crosswordHelps.grant(students[0].id, 'teacher', 'llena', { letter: HELP_RULES.max - 1 });
  await ok(give({ amount: 5 }));
  assert.equal(bag(students[0]).letter, HELP_RULES.max);
});

test('datos incorrectos, clases ajenas y juego apagado: no se da nada', async (t) => {
  const { srv, teacher, students, give, bag } = await setup(t);
  for (const body of [{ help: 'x2' }, { help: null }, { amount: 0 }, { amount: CONTROL.helpMax + 1 }, { amount: '2' }, { amount: undefined }, { reason: 'porque sí' }, { requestId: 'corto' }, { coins: 50 }]) await fails(give(body), 400, 'validation');
  await fails(give({}, await newTeacher(srv)), 404, 'not_found');
  await fails(give({}, students[0]), 403, 'teacher_required');
  await ok(teacher.client.patch('/api/teacher/control', { modes: { crosswords: false } }));
  assert.equal((await give()).status >= 400, true);
  assert.deepEqual(students.map((s) => bag(s).letter), [0, 0, 0]);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM teacher_help_gifts').get().n, 0);
});

test('en un servidor sin crucigramas: ni ayudas, ni marcas, ni aviso', async (t) => {
  const { students, give, notices } = await setup(t, { crosswords: false, pupils: 1 });
  assert.equal((await give()).status >= 400, true);
  assert.equal((await notices(students[0])).crosswords, null);
  assert.equal((await ok(students[0].client.get('/api/stats'))).crosswords, null);
});

test('las marcas de los crucigramas: en las estadísticas propias y en el perfil, solo para uno mismo y sus amigos', async (t) => {
  const { srv, students: [a, b, c] } = await setup(t);
  assert.equal((await ok(a.client.get('/api/stats'))).crosswords.done, 0);
  srv.services.activity.incrCounter(a.id, 'cw:secrets', 4);
  await ok(a.client.post('/api/friends/requests', { username: b.username }));
  await ok(b.client.post(`/api/friends/requests/${a.id}/accept`));
  const seen = async (who) => (await ok(who.client.get(`/api/profile/${encodeURIComponent(a.username)}`))).profile.crosswords;
  assert.equal((await seen(a)).secrets, 4);
  assert.equal((await seen(b)).secrets, 4);
  assert.equal(await seen(c), null);
});

test('apagar los crucigramas avisa al momento a quien está conectado, y encenderlos también', async (t) => {
  const { srv, teacher, students: [a] } = await setup(t, { pupils: 1 });
  const ws = await srv.connectWs({ client: a.client });
  t.after(() => ws.close());
  await ok(teacher.client.patch('/api/teacher/control', { modes: { crosswords: false } }));
  assert.deepEqual((await ws.waitFor('control_changed')).control.modesOff, ['crosswords']);
  await ok(teacher.client.patch('/api/teacher/control', { modes: { crosswords: true } }));
  assert.deepEqual((await ws.waitFor('control_changed')).control.modesOff, []);
});
