// Dibuja y adivina · EL REST (docs/DIBUJA.md §9.3), con el servidor de verdad: quién puede pedir cada cosa y la forma exacta de lo que sale.
// Los avisos y el informe, por dentro, en dibuja-avisos y dibuja-informe.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { SLOW, act, fails, last, ok, startTableServer, until } from '../mesas-kit.js';

let srv, teacher, other, ana, leo, eva, group, list;
const text = 'volcán, río, lago, mar, isla, cabo, golfo, bahía, valle, cueva, montaña, puto';
/** La forma de un valor: los campos, en orden, y de qué son. */
const shape = (x) => (x === null ? null : Array.isArray(x) ? x.slice(0, 1).map(shape) : typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([key, value]) => [key, shape(value)])) : typeof x);

before(async () => {
  srv = await startTableServer({ timings: { ...SLOW, againMs: 50 } });
  [teacher, other] = [await srv.player({ teacher: true }), await srv.player({ teacher: true })]; [ana, leo, eva] = await srv.players(3);
  const now = Date.now();
  group = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, grade, created_at, updated_at) VALUES (?, '3.º A', 'azul', 'TERCER', 3, ?, ?)").run(teacher.id, now, now).lastInsertRowid);
  for (const { id } of [ana, leo]) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, '2026-12-26')").run(group, id, now);
  srv.db.prepare("UPDATE class_group_members SET alias = 'Ana P.' WHERE user_id = ?").run(ana.id);
});
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });

test('quién puede: sin sesión, 401; un alumno, solo la primera; otro profe, 404 en la clase que no es suya', async () => {
  const mine = [['get', `/groups/${group}`], ['patch', `/groups/${group}`, { play: 'never' }], ['patch', `/groups/${group}/members/${ana.id}`, { how: 'tiles' }], ['get', `/groups/${group}/notes`], ['delete', `/groups/${group}/notes/1`], ['get', `/groups/${group}/words`]];
  const lists = [['get', '/lists'], ['post', '/lists', { name: 'x', text }], ['put', '/lists/1', { name: 'x', text }], ['delete', '/lists/1']];
  const says = async (client, [method, path, body]) => { const { status, body: { error } } = await client[method](`/api/draw${path}`, body); return `${status} ${error?.code}`; };
  for (const one of [['get', ''], ...mine, ...lists]) assert.equal(await says(srv.client(), one), '401 unauthorized', one.join(' '));
  for (const one of [...mine, ...lists]) assert.equal(await says(ana.client, one), '403 teacher_required', one.join(' '));
  for (const one of mine) assert.equal(await says(other.client, one), '404 not_found', one.join(' '));
  assert.equal(srv.services.draw.playOf(group), 'always');
});

test('GET /draw: a cada cual lo suyo, sin decirle a un alumno quién está en su clase', async () => {
  srv.befriend(ana, leo); srv.befriend(ana, eva);
  const { code } = await ok(leo, C2S.create, { game: 'draw' });
  const { status, body } = await ana.client.get('/api/draw');
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body), ['groups', 'subjects', 'lists']);
  const [{ open, ...rest }] = body.groups;
  assert.deepEqual(rest, { id: group, name: '3.º A', color: 'azul', teacher: false, play: 'always', mine: null, friends: [leo.id] });
  assert.deepEqual(open.map(({ config, ...x }) => [Object.keys(config).includes('mode'), x]), [[true, { code, sign: srv.room(code).sign, people: 1, max: 12 }]]);
  assert.ok(!JSON.stringify(body).includes(leo.username));
  assert.ok(body.subjects.length > 3 && body.subjects.every((s) => typeof s.id === 'string' && typeof s.name === 'string' && s.words.length === 6 && s.words.every(Number.isInteger)));
  assert.deepEqual([body.lists, (await eva.client.get('/api/draw')).body.groups], [[], []]);
  // el profe la reparte: a cada cual, su mesa
  assert.equal((await teacher.client.get('/api/draw')).body.groups[0].teacher, true);
  await ok(leo, C2S.leave);
  srv.services.tableRooms.createTable({ game: 'draw', config: srv.services.tableRooms.games.draw.config.defaults(), byTeacher: true, reserved: [ana.id], group, sign: 'cohete' });
  const [placed] = (await ana.client.get('/api/draw')).body.groups;
  assert.deepEqual([placed.open, placed.mine], [[], { code: srv.services.tableRooms.placeOf(ana.id).code, sign: 'cohete' }]);
  assert.equal((await leo.client.get('/api/draw')).body.groups[0].mine, null);
});

test('las listas del profe', async () => {
  const made = await teacher.client.post('/api/draw/lists', { name: ' El  relieve ', text });
  assert.equal(made.status, 200); list = made.body.list;
  assert.deepEqual(shape(made.body), { list: { id: 'number', name: 'string', words: ['string'], at: 'number' }, dropped: [{ word: 'string', why: 'string' }] });
  assert.deepEqual([list.name, list.words.length, made.body.dropped], ['El relieve', 11, [{ word: 'puto', why: 'rude' }]]);
  assert.deepEqual((await teacher.client.get('/api/draw/lists')).body, { lists: [list] });
  assert.deepEqual((await teacher.client.get('/api/draw')).body.lists, [{ id: list.id, name: 'El relieve', count: 11 }]);
  const few = await teacher.client.put(`/api/draw/lists/${list.id}`, { name: 'Pocas', text: 'río, mar' });
  assert.deepEqual([few.status, few.body.error.code, few.body.error.details.field], [400, 'validation', 'text']);
  assert.equal((await teacher.client.put(`/api/draw/lists/${list.id}`, { name: 'Otra', text })).body.list.name, 'Otra');
  assert.equal((await other.client.put(`/api/draw/lists/${list.id}`, { name: 'Otra', text })).status, 404);
  assert.deepEqual((await teacher.client.delete(`/api/draw/lists/${list.id}`)).body, { ok: true });
  assert.deepEqual((await teacher.client.get('/api/draw/lists')).body, { lists: [] });
});

test('la clase: su gente, cuándo se juega y cómo contesta cada cual', async () => {
  const at = `/api/draw/groups/${group}`, { body } = await teacher.client.get(at), face = { avatar: 'string', frame: 'string' };
  assert.deepEqual([body.group, body.play, body.last, body.notes], [{ id: group, name: '3.º A', color: 'azul', grade: 3 }, 'always', null, 0]);
  assert.deepEqual(body.members.map(({ id, name, how, allowed }) => ({ id, name, how, allowed })).sort((a, b) => a.id - b.id), [{ id: ana.id, name: 'Ana P.', how: null, allowed: true }, { id: leo.id, name: leo.username, how: null, allowed: true }].sort((a, b) => a.id - b.id));
  assert.deepEqual(shape(body.members[0]), { id: 'number', name: 'string', ...face, how: null, allowed: 'boolean' });
  assert.equal((await teacher.client.patch(at, { play: 'martes' })).status, 400);
  assert.deepEqual((await teacher.client.patch(`${at}/members/${ana.id}`, { how: 'tiles' })).body, { id: ana.id, how: 'tiles' });
  assert.deepEqual((await teacher.client.get(at)).body.members.map(({ name, how }) => [name, how]).sort(), [['Ana P.', 'tiles'], [leo.username, null]].sort(), 'y se queda');
  assert.deepEqual((await teacher.client.patch(`${at}/members/${ana.id}`, { how: null })).body, { id: ana.id, how: null });
  assert.equal((await teacher.client.get(at)).body.members.find((m) => m.id === ana.id).how, null);
  assert.equal((await teacher.client.patch(`${at}/members/${ana.id}`, { how: 'voz' })).status, 400);
  assert.equal((await teacher.client.patch(`${at}/members/${ana.id}`, {})).status, 400);
  assert.equal((await teacher.client.patch(`${at}/members/${eva.id}`, { how: 'tiles' })).status, 404);
});


test('cómo contesta alguien se nota en la mesa, si no ha elegido otra cosa', async () => {
  const at = `/api/draw/groups/${group}/members`;
  await teacher.client.patch(`${at}/${ana.id}`, { how: 'tiles' }); await teacher.client.patch(`${at}/${leo.id}`, { how: 'tiles' });
  const { code } = await ok(ana, C2S.create, { game: 'draw', config: { mode: 'duo' } }); await ok(leo, C2S.join, { code }); await ok(leo, C2S.me, { how: 'write' });
  await ok(ana, C2S.start);
  const { people } = srv.room(code).engine.t.state, how = (who) => people[last(who).you.seat].how;
  assert.deepEqual([how(ana), how(leo)], ['tiles', 'write']);
  await ok(ana, C2S.leave); await ok(leo, C2S.leave);
  for (const { id } of [ana, leo]) await teacher.client.patch(`${at}/${id}`, { how: null });
});

test('cuándo se juega: «solo cuando yo abra mesas» y «nunca» cierran lo que espera, y lo empezado termina', async () => {
  const at = `/api/draw/groups/${group}`, set = async (play) => { assert.deepEqual((await teacher.client.patch(at, { play })).body, { play }); assert.equal((await teacher.client.get(at)).body.play, play); assert.equal((await ana.client.get('/api/draw')).body.groups[0].play, play); };
  const { code } = await ok(ana, C2S.create, { game: 'draw', config: { mode: 'duo' } });
  await set('tables');
  assert.equal((await until(ana, (m) => m.code === code, { t: S2C.left })).reason, 'mode_off');
  assert.equal(srv.room(code), undefined);
  await fails(ana, C2S.create, { game: 'draw' }, 'class_wait');
  const mine = await ok(teacher, C2S.create, { game: 'draw', config: { mode: 'duo' }, group });      // el profe abre la suya, y con él sí
  await ok(leo, C2S.join, { code: mine.code }); assert.equal((await ok(teacher, C2S.start)).phase, 'playing');
  await ok(teacher, C2S.leave); await ok(leo, C2S.leave);
  await set('always');
  const two = await ok(ana, C2S.create, { game: 'draw', config: { mode: 'duo' } }); await ok(leo, C2S.join, { code: two.code }); await ok(ana, C2S.start);
  await set('never');
  await fails(teacher, C2S.classDo, { group, do: 'open', config: {}, tables: [[ana.id, leo.id]] }, 'class_off');
  const { state } = last(ana), hand = [ana, leo].find((p) => state.drawers.includes(last(p).you.seat));
  assert.notEqual((await act(hand, { type: 'ready', n: state.n })).t, 'error', 'lo empezado sigue');
  await ok(ana, C2S.leave); await until(leo, (m) => m.phase === 'finished');
  await fails(leo, C2S.again, { yes: true }, 'class_off');
  await ok(leo, C2S.leave); await fails(leo, C2S.create, { game: 'draw' }, 'class_off');
  await set('always');
  assert.deepEqual((await teacher.client.get(at)).body.last, null, 'y no se confunde con lo que repartió');
});

test('las listas, en sus límites: 9, 10, 60 y 61; palabrotas; la de otro profe; y borrada con la mesa esperando', async () => {
  const letters = 'abcdefghijklmnopqrstuvwxyz', word = (i) => `pal${letters[Math.floor(i / 26)]}${letters[i % 26]}o`, many = (n) => Array.from({ length: n }, (_, i) => word(i)).join('\n'), save = (who, name, words) => who.client.post('/api/draw/lists', { name, text: words });
  const nine = await save(teacher, 'Nueve', many(9)); assert.deepEqual([nine.status, nine.body.error.details.field], [400, 'text']); assert.match(nine.body.error.message, /10 palabras/);
  const ten = (await save(teacher, 'Diez', many(10))).body, sixty = (await save(teacher, 'Sesenta', many(60))).body, more = (await save(teacher, 'Sesenta y una', many(61))).body;
  assert.deepEqual([ten.list.words.length, sixty.list.words.length, sixty.dropped, more.list.words.length, more.dropped], [10, 60, [], 60, [{ word: word(60), why: 'many' }]]);
  const rude = (await save(teacher, 'Diez y dos feas', `${many(10)}\nputa\nmierda`)).body; assert.deepEqual([rude.list.words.length, rude.dropped.map((x) => x.why)], [10, ['rude', 'rude']]);
  assert.equal((await save(teacher, 'Nueve y una fea', `${many(9)}\nputa`)).status, 400, 'la fea no cuenta para llegar a diez');
  assert.equal((await save(teacher, 'puta', many(10))).body.error.details.field, 'name');
  for (const bad of [{}, { name: 'x' }, { name: 5, text: 7 }, { name: 'x', text: { a: 1 } }]) assert.equal((await teacher.client.post('/api/draw/lists', bad)).status, 400, JSON.stringify(bad));
  assert.deepEqual((await other.client.get('/api/draw/lists')).body, { lists: [] });
  assert.deepEqual((await other.client.delete(`/api/draw/lists/${ten.list.id}`)).body, { ok: true }); assert.equal((await teacher.client.get('/api/draw/lists')).body.lists.length, 4, 'borrar la de otra persona no borra nada');
  // en una mesa: la pone el profe; una alumna no; y si la borra mientras esperan, se juega con las palabras de clase
  await fails(ana, C2S.create, { game: 'draw', config: { mode: 'duo', words: 'class', list: ten.list.id } }, 'validation');
  const { codes: [code] } = await ok(teacher, C2S.classDo, { group, do: 'open', config: { mode: 'duo', words: 'class', list: ten.list.id }, tables: [[ana.id, leo.id]] });
  await ok(ana, C2S.join, { code }); await ok(leo, C2S.join, { code });
  await teacher.client.delete(`/api/draw/lists/${ten.list.id}`);
  assert.equal((await ok(teacher, C2S.classDo, { group, code, do: 'start' })).ok, true);
  const { state } = srv.room(code).engine.t;
  assert.ok(state.card.w && !many(60).includes(state.card.w) && !state.types.includes('lista'), 'palabras de clase');
  await ok(teacher, C2S.classDo, { group, code, do: 'close' });
});
