// Contraseña nueva para un alumno desde Cuentas (docs/CONTROL.md §1.5): quién puede, a quién no, sesiones, límite y registro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, TEST_ADULT_PASSWORD, TEST_PASSWORD } from '../helpers.js';
import { fails, ok } from '../solo-kit.js';

const NEW_PASSWORD = 'cometa-luna-47';

async function setup(t, { config = {}, ...opts } = {}) {
  const lines = [];
  const keep = (...args) => lines.push(args.map(String).join(' '));
  const srv = await startTestServer({ ...opts, config: { log: { debug: keep, info: keep, warn: keep, error: keep }, ...config } });
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true });
  const pupil = await srv.registerUser({ username: 'Olvidadizo' });
  const { adultToken } = await ok(teacher.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }));
  const headers = { headers: { 'x-adult-token': adultToken } };
  const reset = (id, newPassword = NEW_PASSWORD, extra = headers) => teacher.client.post(`/api/adults/accounts/${id}/password`, { newPassword }, extra);
  const login = (username, password) => srv.client().post('/api/auth/login', { username, password });
  return { srv, lines, teacher, pupil, headers, reset, login };
}

test('contraseña nueva: entra con ella y no con la de antes, se cierran sus sesiones y sockets y su código de recuperación sigue valiendo', async (t) => {
  const { srv, lines, teacher, pupil, reset, login } = await setup(t);
  const other = await srv.login(pupil.username);
  const ws = await srv.connectWs({ client: pupil.client });
  await ws.waitFor('hello');
  const res = await reset(pupil.id);
  assert.deepEqual([res.status, res.body], [200, { ok: true, username: 'Olvidadizo', visible: true }], 'la contraseña no vuelve en la respuesta');
  assert.equal((await ws.closed).code, 4002);
  for (const client of [pupil.client, other]) assert.equal((await client.get('/api/me')).status, 401);
  assert.equal((await teacher.client.get('/api/me')).status, 200, 'la del profe sigue abierta');
  await fails(login(pupil.username, TEST_PASSWORD), 401, 'invalid_credentials');
  await ok(login(pupil.username, NEW_PASSWORD));
  await ok(srv.client().post('/api/auth/recover', { username: pupil.username, recoveryCode: pupil.recoveryCode, newPassword: 'otra-distinta-9' }));
  await ok(login(pupil.username, 'otra-distinta-9'));

  const log = lines.join('\n');
  assert.match(log, /contraseña nueva/i);
  for (const secret of [NEW_PASSWORD, pupil.username]) assert.equal(log.includes(secret), false, 'ni la contraseña ni de quién es van al registro');
  const accounts = await teacher.client.get('/api/adults/accounts', { headers: { 'x-adult-token': (await ok(teacher.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }))).adultToken } });
  assert.equal(accounts.text.includes(NEW_PASSWORD), false);
});

test('hace falta la zona de adultos abierta y las mismas reglas que al registrarse', async (t) => {
  const { srv, teacher, pupil, reset, login } = await setup(t);
  await fails(reset(pupil.id, NEW_PASSWORD, {}), 403, 'adult_required');
  await fails(reset(pupil.id, NEW_PASSWORD, { headers: { 'x-adult-token': 'inventado' } }), 403, 'adult_required');
  assert.equal((await srv.client().post(`/api/adults/accounts/${pupil.id}/password`, { newPassword: NEW_PASSWORD })).status, 401);
  for (const bad of [null, '', '12345', 12345678, 'x'.repeat(500)]) assert.equal((await fails(reset(pupil.id, bad), 400, 'validation')).details.field, 'newPassword');
  await fails(reset(99999), 404, 'not_found');
  await fails(reset('abc'), 400, 'validation');
  await ok(login(pupil.username, TEST_PASSWORD));
  assert.equal((await teacher.client.get('/api/me')).status, 200);
});

test('nunca para la propia cuenta, las de profe ni las de administración; y Cuentas las marca', async (t) => {
  const { srv, teacher, pupil, headers, reset, login } = await setup(t, { config: { ADMIN_USERS: 'LaJefa' } });
  const colleague = await srv.registerUser({ teacher: true });
  const hash = await srv.ctx.auth.passwords.hash(TEST_PASSWORD);
  const admin = srv.services.users.create({ username: 'LaJefa', passwordHash: hash, recoveryHash: 'x', grade: 3, avatar: 'lumi' });
  for (const id of [teacher.id, colleague.id, admin.id]) assert.equal((await fails(reset(id), 403, 'locked')).details.reason, 'protected_account');
  await ok(login(colleague.username, TEST_PASSWORD));
  await ok(login('LaJefa', TEST_PASSWORD));
  const { accounts } = await ok(teacher.client.get('/api/adults/accounts', headers));
  assert.deepEqual(accounts.map((a) => [a.username, a.protected]).sort(), [['LaJefa', true], [pupil.username, false]].sort());

  // Se hace profe o se borra mientras se calcula la contraseña: no se cambia.
  const pending = reset(pupil.id);
  srv.services.users.setTeacher(pupil.id, true);
  assert.equal((await fails(pending, 403, 'locked')).details.reason, 'protected_account');
  await ok(login(pupil.username, TEST_PASSWORD));
});

test('dos cambios a la vez, y la cuenta borrada a la vez: siempre acaba en un estado claro', async (t) => {
  const { srv, pupil, reset, login } = await setup(t);
  const results = await Promise.all([reset(pupil.id, 'primera-opcion-1'), reset(pupil.id, 'segunda-opcion-2')]);
  assert.deepEqual(results.map((r) => r.status), [200, 200]);
  const works = await Promise.all(['primera-opcion-1', 'segunda-opcion-2'].map(async (password) => (await login(pupil.username, password)).status === 200));
  assert.equal(works.filter(Boolean).length, 1);
  const gone = await srv.registerUser();
  const pending = reset(gone.id);
  srv.services.accountData.deleteUser(gone.id);
  await fails(pending, 404, 'not_found');
});

test('entrar con la contraseña de antes justo mientras se cambia no deja una sesión abierta', async (t) => {
  const { srv, pupil, reset, login } = await setup(t);
  const { passwords } = srv.ctx.auth;
  const { verify } = passwords;
  // El cambio termina cuando la comprobación de la contraseña de antes ya había empezado (y sale bien).
  passwords.verify = async (...args) => {
    const right = await verify(...args);
    passwords.verify = verify;
    await ok(reset(pupil.id));
    return right;
  };
  await fails(login(pupil.username, TEST_PASSWORD), 401, 'invalid_credentials');
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(pupil.id).n, 0);
  await ok(login(pupil.username, NEW_PASSWORD));
});

test('límite propio, y los intentos fallidos con la contraseña olvidada dejan de contar', async (t) => {
  const { pupil, reset, login } = await setup(t, { rateLimits: true });
  let status = 401;
  for (let i = 0; i < 60 && status === 401; i++) ({ status } = await login(pupil.username, 'no-me-acuerdo'));
  assert.equal(status, 429, 'el alumno se ha quedado fuera por probar');
  await ok(reset(pupil.id));
  await ok(login(pupil.username, NEW_PASSWORD));
  let done = 1;
  for (let res; done < 200; done++) { res = await reset(99999); if (res.status === 429) break; }
  assert.equal(done, 60);
  assert.equal((await reset(pupil.id)).status, 429);
});
