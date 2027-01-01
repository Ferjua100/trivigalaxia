// «Crear cuentas»: las de toda una clase de una vez (docs/CONTROL.md §1.5 bis, docs/API.md §17.2). Nombres inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resultado } from '../birds-kit.js';
import { solutionOf } from '../fixtures/crosswords.js';
import { startTestServer } from '../helpers.js';
import { fails, ok, playToEnd, startGame } from '../solo-kit.js';

const LIST = 'Lucía\nHugo\nÍñigo\nLucía Pérez\nNora';

async function setup(t, { grade = 3, ...opts } = {}) {
  const lines = [], keep = (...args) => lines.push(args.map((arg) => arg?.stack ?? String(arg)).join(' '));
  const srv = await startTestServer({ ...opts, config: { log: { debug: keep, info: keep, warn: keep, error: keep } } });
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true });
  const { group } = await ok(teacher.client.post('/api/groups', { name: 'Los Cometas', grade }));
  const headers = await srv.adultHeaders(teacher.client);
  const post = (path, body, extra = headers) => teacher.client.post(`/api/adults/accounts${path}`, body, extra);
  return {
    srv, lines, teacher, group, headers, post,
    check: (input) => post('/new/check', { groupId: group.id, ...input }),
    create: (accounts, extra = {}) => post('/new', { groupId: group.id, accounts, ...extra }),
    students: () => srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_teacher = 0').get().n,
    members: async () => (await ok(teacher.client.get(`/api/groups/${group.id}`))).members,
  };
}
const plain = (accounts) => accounts.map(({ alias, username, password }) => ({ alias, username, password }));
const reasons = (row) => row.issues.map((i) => `${i.field}:${i.level}:${i.reason}`);

test('de la lista pegada a la clase: entran directos, con su nombre, su curso y la contraseña a la vista', async (t) => {
  const { srv, lines, check, create, post, students, members } = await setup(t);
  await srv.registerUser({ username: 'Hugo' });
  const res = await check({ text: LIST });
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const { accounts, skipped } = await ok(res);
  assert.deepEqual(accounts.map((a) => a.username), ['lucia', 'hugo2', 'iñigo', 'lucia2', 'nora'], 'únicos en la lista y en todo el juego');
  assert.equal(new Set(accounts.map((a) => a.password)).size, 5);
  assert.ok(accounts.every((a) => a.password.length <= 15));
  assert.deepEqual(accounts.map(reasons), [[], [], [], ['alias:warn:surname'], []]);
  assert.equal(accounts[3].short, 'Lucía P.');
  assert.deepEqual(skipped, []);
  assert.equal(students(), 1, 'repasar no crea nada');

  const { userIds } = await ok(create(plain(accounts)));
  assert.equal(userIds.length, 5);
  const inClass = await members();
  assert.deepEqual(inClass.map((m) => [m.alias, m.username, m.grade]).sort(), accounts.map((a) => [a.alias, a.username, 3]).sort());
  assert.ok(inClass.every((m) => !m.approved), 'el visto bueno para escribir mensajes lo sigue dando el profe');
  const seen = await ok(post('/passwords/view', { userIds }));
  assert.deepEqual(seen.accounts.map((a) => [a.username, a.alias, a.password]), accounts.map((a) => [a.username, a.alias, a.password]));
  for (const { username, password } of accounts) {
    const { user } = await ok(srv.client().post('/api/auth/login', { username, password }));
    assert.equal(user.grade, 3);
  }
  await ok(srv.client().post('/api/auth/login', { username: 'IÑIGO', password: accounts[2].password }));
  // Ni nombres ni contraseñas en el registro
  const log = lines.join('\n');
  assert.match(log, /5 cuentas de alumno creadas desde la pestaña Cuentas/);
  for (const a of accounts) assert.ok(!log.includes(a.password) && !log.includes(a.username), 'nada de nadie en el registro');

  // La lista entera otra vez, con alguien nuevo: los que ya están no se repiten
  const again = await ok(check({ text: `${LIST}\nVega` }));
  assert.deepEqual([again.skipped, again.accounts.map((a) => a.alias)], [['Lucía', 'Hugo', 'Íñigo', 'Lucía Pérez', 'Nora'], ['Vega']]);
  assert.deepEqual(reasons((await ok(check({ text: 'Nora Sanz' }))).accounts[0]), ['alias:warn:in_class', 'alias:warn:surname']);
  await fails(check({ text: LIST }), 400, 'validation');
});

test('o todas o ninguna, y pulsar dos veces no las duplica', async (t) => {
  const { srv, check, create, students } = await setup(t);
  const accounts = plain((await ok(check({ text: LIST }))).accounts);
  // dos a la vez, y otra después
  const [one, two] = await Promise.all([ok(create(accounts)), ok(create(accounts))]);
  assert.deepEqual(one.userIds, two.userIds);
  assert.deepEqual((await ok(create(accounts))).userIds, one.userIds);
  assert.equal(students(), 5);
  // se cortó la conexión al crearlas y la pantalla vuelve a repasarlas: nada que corregir, salvo que se haya cambiado algo
  assert.deepEqual((await ok(check({ accounts }))).accounts.flatMap(reasons), []);
  assert.ok((await ok(check({ accounts: [{ ...accounts[0], password: 'otra-cosa-22' }] }))).accounts.flatMap(reasons).includes('username:error:taken'));

  // alguien coge un usuario mientras se calculan: no queda ninguna a medias
  const more = plain((await ok(check({ text: 'Vega\nLeo\nGael' }))).accounts);
  const { passwords } = srv.ctx.auth, { hash } = passwords;
  let taken = false;
  passwords.hash = async (text) => { if (!taken && text === more[1].password) { taken = true; passwords.hash = hash; await srv.registerUser({ username: more[2].username }); } return hash(text); };
  const res = await create(more);
  passwords.hash = hash;
  assert.ok(taken);
  assert.deepEqual([res.status, res.body.error.details.reason], [400, 'accounts']);
  assert.equal(students(), 6, 'solo la que se ha registrado aparte');

  // y si falla al guardar la última, tampoco
  const { create: make } = srv.services.users;
  let n = 0;
  const fresh = plain((await ok(check({ text: 'Vega\nLeo\nGael' }))).accounts);
  srv.services.users.create = (input) => { if (++n === 3) throw new Error('disco lleno'); return make(input); };
  assert.equal((await create(fresh)).status, 500);
  srv.services.users.create = make;
  assert.equal(students(), 6);
});

test('avisa de lo que hay que corregir y no crea nada mientras tanto', async (t) => {
  const { srv, check, create, students } = await setup(t);
  await srv.registerUser({ username: 'Cometa' });
  const row = (alias, username = '', password = '') => ({ alias, username, password });
  const { accounts } = await ok(check({ accounts: [
    row('Lucía'), row('lucia'), row('Un nombre larguísimo de verdad'), row('Puta'), row('', 'vacio'),
    row('Leo', 'cometa'), row('Gael', 'mismo'), row('Vega', 'MISMO'), row('Nora', 'a b'), row('Noa', '', '123'), row('Iker', '', 'igual-igual-22'), row('Alma', '', 'igual-igual-22'),
  ] }));
  assert.deepEqual(accounts.map((a) => reasons(a).join()), [
    'alias:warn:repeated', 'alias:warn:repeated', 'alias:error:invalid,alias:warn:surname', 'alias:error:invalid', 'alias:error:invalid',
    'username:error:taken', 'username:error:repeated', 'username:error:repeated', 'username:error:invalid', 'password:error:invalid', 'password:error:repeated', 'password:error:repeated',
  ]);
  assert.equal(accounts[3].username, 'alumno', 'de un nombre que no vale no sale el usuario');
  const before = students();
  const res = await create(plain(accounts));
  assert.deepEqual([res.status, res.body.error.details.reason], [400, 'accounts']);
  assert.equal(students(), before);

  await fails(check({ text: Array.from({ length: 61 }, (_, i) => `Nombre ${i}`).join('\n') }), 409, 'conflict');
  await fails(check({ text: '  \n ' }), 400, 'validation');
});

test('solo un profe, con la contraseña de adultos y en su clase', async (t) => {
  const { srv, teacher, group, headers, check, create, post, students } = await setup(t, { grade: null });
  const accounts = plain((await ok(check({ text: 'Vega' }))).accounts);
  for (const path of ['/new/check', '/new']) {
    await fails(post(path, { groupId: group.id, accounts }, {}), 403, 'adult_required');
    const other = await srv.registerUser({ teacher: true }), family = await srv.registerUser();
    await fails(other.client.post(`/api/adults/accounts${path}`, { groupId: group.id, accounts }, await srv.adultHeaders(other.client)), 404, 'not_found');
    await fails(family.client.post(`/api/adults/accounts${path}`, { groupId: group.id, accounts }, await srv.adultHeaders(family.client)), 403, 'teacher_required');
  }
  const before = students();
  assert.equal((await create(accounts)).body.error.details.field, 'grade', 'la clase no tiene curso: hay que decirlo');
  // si se cierra la zona a medias, no se crea ninguna
  const { passwords } = srv.ctx.auth, { hash } = passwords;
  passwords.hash = async (text) => { await teacher.client.post('/api/adults/lock', {}, headers); return hash(text); };
  await fails(create(accounts, { grade: 5 }), 403, 'adult_required');
  passwords.hash = hash;
  assert.equal(students(), before);
  const { userIds } = await ok(post('/new', { groupId: group.id, accounts, grade: 5 }, await srv.adultHeaders(teacher.client)));
  assert.equal(srv.services.users.getById(userIds[0]).grade, 5);
});

test('19 alumnos entran a la vez desde la misma wifi con su tarjeta, y juegan', async (t) => {
  const { srv, teacher, headers, group, check, create, post } = await setup(t, { rateLimits: true, crosswords: true });
  const names = Array.from({ length: 19 }, (_, i) => `${i + 1}\tGarcía Pérez\t${['Lucía', 'Íñigo', 'Begoña', 'Ana María', 'Hugo'][i % 5]}`);
  const accounts = plain((await ok(check({ text: names.join('\n') }))).accounts);
  assert.equal(accounts[3].alias, 'Ana María', 'de la hoja de cálculo, la columna de los nombres');
  const { userIds } = await ok(create(accounts));
  const clients = accounts.map(() => srv.client());
  const login = (i, password = accounts[i].password) => clients[i].post('/api/auth/login', { username: accounts[i].username, password });
  await Promise.all(clients.flatMap((_, i) => [login(i, 'no-es-22'), login(i, 'tampoco-33')]));      // cada uno se equivoca dos veces
  for (const res of await Promise.all(clients.map((_, i) => login(i)))) assert.equal(res.status, 200, res.text);

  const { question } = await startGame(clients[0], { mode: 'classic', packIds: ['alfa'], difficulty: 1, questionCount: 5 });
  await playToEnd(clients[0], question);
  const { run } = await ok(clients[1].post('/api/birds/partidas', { tipo: 'nivel', nivel: '1-1' }));
  srv.advanceTime(60_000);
  await ok(clients[1].post(`/api/birds/partidas/${run}`, resultado('1-1')));
  await ok(clients[2].post('/api/crosswords/plays', { play: 'barrio-01' }));
  srv.advanceTime(1000);
  await ok(clients[2].post('/api/crosswords/plays/barrio-01/word', { row: 0, word: solutionOf(srv.services.crosswordContent.get('barrio-01')).rows[0] }));
  const { accounts: list } = await ok(teacher.client.get(`/api/adults/accounts?groupId=${group.id}&pageSize=60&sort=lastPlayedAt&dir=desc`, headers));
  assert.deepEqual(list.filter((a) => a.lastPlayedAt).map((a) => a.id).sort((a, b) => a - b), userIds.slice(0, 3));

  // Y después, lo de siempre: poner otra contraseña y borrar
  await ok(post(`/${userIds[0]}/password`, { newPassword: 'nube-azul-22' }));
  assert.equal((await login(0)).status, 401);
  assert.equal((await login(0, 'nube-azul-22')).status, 200);
  await ok(post('/delete', { userIds: userIds.slice(4), confirm: 'BORRAR' }));
  assert.equal((await login(5)).status, 401);
  assert.equal((await ok(check({ text: 'Hugo' }))).accounts[0].username, 'hugo', 'el usuario queda libre');
});
