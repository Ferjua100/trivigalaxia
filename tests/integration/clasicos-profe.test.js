// Clásicos · lo que ve el profe (docs/CLASICOS.md §13) y las rutas de /api/classics, por HTTP..
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayIn, fails, newGroup, newStudent, newTeacher, ok } from '../clases-kit.js';
import { createClient, startTestServer } from '../helpers.js';

const op = (a, b, o = {}) => ({ kind: 'tablas', skill: 'tablas', a, b, text: `${a} × ${b}`, result: a * b, key: `${a}x${b}`, fact: `${a}x${b}`, n: (a * b) % 10, level: 3, step: 2, ...o });
const note = (o, good, extra = {}) => ({ skill: o.skill, key: o.key, fact: o.fact ?? null, level: o.level, op: o, ok: good, late: false, ms: 2000, ...extra });

test('Seguimiento: el cálculo de la clase y el de cada cual, solo para su profe y solo desde que entró', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { classics, groups } = srv.services;
  const teacher = await newTeacher(srv), group = await newGroup(teacher), url = `/api/groups/${group.id}/calc`;
  const ana = await newStudent(srv, null), beto = await newStudent(srv, group), caro = await newStudent(srv, group);
  classics.noteCalc(ana.id, note(op(3, 4), false));                                 // antes de entrar
  classics.noteCalc(ana.id, note(op(5, 6), false));
  classics.saveTrack(ana.id, { base: 3, level: 2, step: 1, run: 0 });
  srv.advanceDays(1);
  await ok(ana.client.post('/api/groups/join', { code: group.code }));
  const empty = await ok(teacher.client.get(url));
  assert.deepEqual([empty.days, empty.from, empty.skills, empty.facts, empty.hard], [30, dayIn(srv, -29), [], {}, []]);

  for (let i = 0; i < 6; i++) classics.noteCalc(beto.id, note(op(7, 8), i > 1, i === 0 ? { late: true } : {}));
  classics.noteCalc(ana.id, note(op(7, 8), false));
  classics.noteCalc(ana.id, note(op(5, 6), true));
  classics.noteCalc(ana.id, note({ skill: 'suma', kind: 'suma', a: 8, b: 9, text: '8 + 9', result: 17, key: '8+9', level: 1, step: 1, n: 7 }, false, { late: true }));
  const data = await ok(teacher.client.get(`${url}?days=7`));
  assert.deepEqual(data.skills, [
    { id: 'suma', name: 'Sumas', answers: 1, correct: 0, timeouts: 1, levels: [{ level: 1, answers: 1, correct: 0, timeouts: 1 }] },
    { id: 'tablas', name: 'Tablas de multiplicar', answers: 8, correct: 5, timeouts: 1, levels: [{ level: 3, answers: 8, correct: 5, timeouts: 1 }] },
  ]);
  assert.deepEqual(data.facts, { '7x8': { answers: 7, correct: 4, recent: 7, recentRight: 4 }, '5x6': { answers: 2, correct: 1, recent: 2, recentRight: 1 } }, 'la 3 × 4 de antes de entrar no sale; la casilla que ha vuelto a hacer, con su total de siempre');
  // a Beto ya no se le resiste: la ha acertado dos veces seguidas
  assert.deepEqual(data.hard, [{ text: '7 × 8', result: 56, people: 1 }, { text: '8 + 9', result: 17, people: 1 }]);
  assert.deepEqual(data.members.map(({ id }) => id), groups.members(group.id).map((m) => m.userId), 'en el orden de la lista de la clase');
  const memberOf = (list, who) => list.find(({ id }) => id === who.id);
  assert.deepEqual(memberOf(data.members, ana), { id: ana.id, name: ana.username, answers: 3, correct: 1, grade: 3, base: 3, level: 2 });
  assert.deepEqual(memberOf(data.members, caro), { id: caro.id, name: caro.username, answers: 0, correct: 0, grade: 3, base: null, level: null });

  await ok(teacher.client.patch(`/api/groups/${group.id}/members/${ana.id}`, { alias: 'Ana Gil' }));
  const one = await ok(teacher.client.get(`${url}/${ana.id}?days=all`));
  assert.deepEqual([one.days, one.from, one.members], ['all', null, [{ id: ana.id, name: 'Ana Gil', answers: 3, correct: 1, grade: 3, base: 3, level: 2 }]]);
  assert.deepEqual(one.facts['7x8'], { answers: 1, correct: 0, recent: 1, recentRight: 0 });
  assert.deepEqual(one.resisted.map(({ text, result }) => `${text} = ${result}`).sort(), ['7 × 8 = 56', '8 + 9 = 17'], 'las de antes de entrar, no');
  assert.ok(one.resisted.every(({ trick }) => trick.length > 4));

  // repasar no le cuenta al profe
  await ok(ana.client.post('/api/classics/review', { key: '7x8', value: 56 }));
  assert.deepEqual((await ok(teacher.client.get(`${url}/${ana.id}?days=all`))).skills, one.skills);
  // con el tiempo, lo del periodo desaparece y la tabla se queda
  srv.advanceDays(8);
  const later = await ok(teacher.client.get(`${url}?days=7`));
  assert.deepEqual([later.skills, Object.keys(later.facts).length], [[], 2]);

  const other = await newTeacher(srv);
  await fails(other.client.get(url), 404, 'not_found');
  await fails(other.client.get(`${url}/${ana.id}`), 404, 'not_found');
  await fails(ana.client.get(url), 403, 'teacher_required');
  await fails(teacher.client.get(`${url}?days=8`), 400, 'validation');
  await fails(teacher.client.get(`${url}/${other.id}`), 404, 'not_found');
  groups.leave(ana.id, group.id);
  await fails(teacher.client.get(`${url}/${ana.id}`), 404, 'not_found');
  assert.equal(memberOf((await ok(teacher.client.get(`${url}?days=all`))).members, ana), undefined);
});

test('/api/classics: cada cual lo suyo, con sus límites', async (t) => {
  const srv = await startTestServer({ rateLimits: true });
  t.after(() => srv.close());
  const ana = await srv.registerUser(), beto = await srv.registerUser(), anon = createClient(srv.url);
  for (const res of [anon.get('/api/classics/me'), anon.post('/api/classics/review', { key: 'a', value: 1 }), anon.post('/api/classics/back', { id: 'rayas' })]) await fails(res, 401, 'unauthorized');
  srv.services.classics.noteCalc(ana.id, note(op(7, 8), false));
  const me = await ok(ana.client.get('/api/classics/me'));
  assert.deepEqual(Object.keys(me), ['games', 'last', 'calc', 'backs', 'back']);
  assert.deepEqual([me.last, me.back, me.calc.total, me.calc.resisted[0].key], [[], 'galaxia', 1, '7x8']);
  assert.deepEqual((await ok(beto.client.get('/api/classics/me'))).calc, { right: 0, total: 0, resisted: [] });
  await fails(beto.client.post('/api/classics/review', { key: '7x8', value: 56 }), 404, 'not_found');
  for (const value of ['56', -1, 1.5, 100_000, null]) await fails(ana.client.post('/api/classics/review', { key: '7x8', value }), 400, 'validation');
  assert.deepEqual(Object.keys(await ok(ana.client.post('/api/classics/review', { key: '7x8', value: 55 }))), ['right', 'result', 'trick', 'gone']);
  await fails(ana.client.post('/api/classics/back', { id: 'dorado' }), 409, 'not_owned');
  await fails(ana.client.post('/api/classics/back', { id: 'invento' }), 404, 'not_found');
  await fails(ana.client.post('/api/classics/back', {}), 400, 'validation');
  assert.deepEqual(await ok(ana.client.post('/api/classics/back', { id: 'galaxia' })), { back: 'galaxia' });
  let status = 200;
  for (let i = 0; i < 70 && status !== 429; i++) ({ status } = await ana.client.post('/api/classics/review', { key: '7x8', value: 1 }));
  assert.equal(status, 429);

  // perfil y estadísticas: los números, solo para uno mismo y sus amistades
  const mine = await ok(ana.client.get(`/api/profile/${ana.username}`)), seen = await ok(beto.client.get(`/api/profile/${ana.username}`));
  assert.deepEqual((mine.profile ?? mine).classics, { played: 0, won: 0, calcRight: 0, bestCalcStreak: 0 });
  assert.equal((seen.profile ?? seen).classics, null);
  assert.deepEqual((await ok(ana.client.get('/api/me'))).notices.classics, { games: ['cards', 'chess', 'draw'], table: null }, 'se ve en el portal');
});
