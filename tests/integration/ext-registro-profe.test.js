// Cuenta de profe al registrarse (decisión del dueño, SPEC §4 y §10): POST /api/auth/register con
// `teacher: true` y la contraseña de adultos de la instalación crea la cuenta ya como de profe. Sin ella (o con una
// equivocada) no se crea nada; los fallos cuentan en los mismos límites que la entrada a la zona de adultos.
// Y un alumno no puede hacerse profe por ninguna otra vía. Contraseñas de prueba inventadas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADULT_PASSWORD_RULES } from '../../server/auth/adultPassword.js';
import { startTestServer, TEST_ADULT_PASSWORD, TEST_PASSWORD } from '../helpers.js';

const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.reason, res.body?.error?.details?.field];
const fromIp = (ip) => ({ headers: { 'x-forwarded-for': ip } });
const signup = (overrides = {}) => ({ username: 'ProfeLuna', password: TEST_PASSWORD, grade: 3, avatar: 'michi', ...overrides });

async function start(t, config = {}) {
  const srv = await startTestServer({ config });
  t.after(() => srv.close());
  return srv;
}

const accounts = (srv) => srv.db.prepare('SELECT COUNT(*) AS n FROM users').get().n;

test('registro de profe con la contraseña de adultos correcta: la cuenta nace como de profe', async (t) => {
  const srv = await start(t);
  const client = srv.client();
  assert.deepEqual((await client.get('/api/auth/register-options')).body, { teacher: { available: true } });
  const res = await client.post('/api/auth/register', signup({ teacher: true, adultPassword: ` ${TEST_ADULT_PASSWORD} ` }));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.user.isTeacher, true);
  assert.match(res.body.recoveryCode, /^[A-Z]+-[A-Z]+-\d{4}$/);
  assert.equal(srv.db.prepare('SELECT is_teacher FROM users WHERE id = ?').get(res.body.user.id).is_teacher, 1);
  assert.equal((await client.get('/api/me')).body.user.isTeacher, true, 'ya ha entrado con su sesión');
  const online = (await client.get('/api/online')).body;
  assert.deepEqual([online.isTeacher, online.canClass], [true, true]);
  // La contraseña de adultos no queda en ningún sitio de su cuenta.
  assert.equal(JSON.stringify(srv.db.prepare('SELECT * FROM users WHERE id = ?').get(res.body.user.id)).includes(TEST_ADULT_PASSWORD), false);
  // Sin la casilla, registro normal de alumno (y la contraseña de adultos, si llega, se ignora).
  const kid = await srv.client().post('/api/auth/register', signup({ username: 'AlumnoLuis', adultPassword: TEST_ADULT_PASSWORD }));
  assert.equal(kid.body.user.isTeacher, false);
  const kid2 = await srv.client().post('/api/auth/register', signup({ username: 'AlumnaEva', teacher: false }));
  assert.equal(kid2.body.user.isTeacher, false);
});

test('registro de profe con la contraseña de adultos mala o sin ella: no se crea nada', async (t) => {
  const srv = await start(t);
  const client = srv.client();
  const before = accounts(srv);
  for (const adultPassword of [undefined, null, '', '   ']) {
    const res = await client.post('/api/auth/register', signup({ teacher: true, adultPassword }));
    assert.deepEqual(errorOf(res), [400, 'validation', undefined, 'adultPassword'], String(adultPassword));
    assert.equal(res.body.error.message, 'Escribe la contraseña de adultos.');
  }
  const wrong = await client.post('/api/auth/register', signup({ teacher: true, adultPassword: 'no-es-la-buena' }));
  assert.deepEqual(errorOf(wrong), [400, 'validation', 'wrong_adult_password', 'adultPassword']);
  assert.equal(wrong.body.error.message, 'Esa no es la contraseña de adultos.');
  assert.equal(typeof wrong.body.error.details.attemptsLeft, 'number');
  assert.equal(accounts(srv), before, 'ninguna cuenta creada');
  assert.equal((await client.get('/api/me')).status, 401, 'ni sesión');
  assert.equal((await client.get('/api/auth/available?username=ProfeLuna')).body.available, true, 'el apodo sigue libre');
  // Un apodo ocupado o un dato mal se explica antes, sin gastar un intento.
  await srv.registerUser({ username: 'Ocupado' });
  const verify = srv.ctx.auth.passwords.verify;
  let checks = 0;
  srv.ctx.auth.passwords.verify = (...args) => { checks++; return verify(...args); };
  assert.deepEqual(errorOf(await client.post('/api/auth/register', signup({ username: 'Ocupado', teacher: true, adultPassword: 'no-es-la-buena' }))), [409, 'conflict', undefined, 'username']);
  assert.deepEqual(errorOf(await client.post('/api/auth/register', signup({ grade: 9, teacher: true, adultPassword: 'no-es-la-buena' }))), [400, 'validation', undefined, 'grade']);
  assert.equal(checks, 0);
});

test('registro de profe sin contraseña de adultos configurada en el servidor: se explica y el de alumno sigue funcionando', async (t) => {
  const srv = await start(t, { ADULT_PASSWORD: '' });
  assert.deepEqual((await srv.client().get('/api/auth/register-options')).body, { teacher: { available: false } });
  const res = await srv.client().post('/api/auth/register', signup({ teacher: true, adultPassword: TEST_ADULT_PASSWORD }));
  assert.deepEqual(errorOf(res), [409, 'conflict', 'adult_password_missing', 'teacher']);
  assert.match(res.body.error.message, /Falta configurar la contraseña de adultos en el servidor/);
  assert.equal(accounts(srv), 0);
  const kid = await srv.client().post('/api/auth/register', signup({ username: 'AlumnoSolo' }));
  assert.deepEqual([kid.status, kid.body.user.isTeacher], [200, false]);
});

test('los fallos del registro de profe cuentan en los mismos límites que la zona de adultos (por IP y en ráfaga)', async (t) => {
  const srv = await start(t, { TRUST_PROXY: true });
  const ip = fromIp('203.0.113.20');
  const verify = srv.ctx.auth.passwords.verify;
  let checks = 0;
  srv.ctx.auth.passwords.verify = (...args) => { checks++; return verify(...args); };
  const burst = await Promise.all(Array.from({ length: 16 }, (_, i) => srv.client(ip).post('/api/auth/register', signup({ username: `ProfeFalsa${'abcdefghijklmnop'[i]}`, teacher: true, adultPassword: 'adivinando-claves' }))));
  assert.equal(checks, ADULT_PASSWORD_RULES.ipMaxFails, 'la ráfaga no se salta el límite por IP');
  assert.equal(burst.every((res) => res.status === 400 || res.status === 429), true);
  assert.ok(burst.filter((res) => res.status === 429).length >= 16 - ADULT_PASSWORD_RULES.ipMaxFails + 1);
  // Desde esa IP ya no vale ni la buena, ni para registrarse ni para entrar en la zona.
  const good = await srv.client(ip).post('/api/auth/register', signup({ teacher: true, adultPassword: TEST_ADULT_PASSWORD }));
  assert.deepEqual([...errorOf(good).slice(0, 4), good.body.error.details.scope], [429, 'rate_limited', 'adult_password_locked', 'adultPassword', 'ip']);
  const kid = await srv.registerUser();
  const unlock = await kid.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }, ip);
  assert.deepEqual(errorOf(unlock).slice(0, 3), [429, 'rate_limited', 'adult_password_locked']);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_teacher = 1').get().n, 0);
  // Desde otra conexión, sí.
  const ok = await srv.client(fromIp('198.51.100.30')).post('/api/auth/register', signup({ teacher: true, adultPassword: TEST_ADULT_PASSWORD }));
  assert.equal(ok.body.user.isTeacher, true);
});

test('un alumno no puede hacerse profe por ninguna vía', async (t) => {
  const srv = await start(t);
  // Al registrarse: sin el booleano exacto y la contraseña, nada.
  for (const extra of [{ teacher: 'true' }, { teacher: 1 }, { teacher: [true] }, { isTeacher: true }, { is_teacher: 1 }, { teacher: true, adultPassword: 12345678 }]) {
    const res = await srv.client().post('/api/auth/register', signup({ username: 'NinoListo', ...extra }));
    if (res.status === 200) assert.equal(res.body.user.isTeacher, false, JSON.stringify(extra));
    else assert.deepEqual(errorOf(res).slice(0, 2), [400, 'validation'], JSON.stringify(extra));
    if (res.status === 200) await srv.services.accountData.deleteUser(res.body.user.id);
  }
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_teacher = 1').get().n, 0);

  // Ya con cuenta: ni ajustes, ni marcas, ni la zona de adultos sin contraseña o con un token falso.
  const kid = await srv.registerUser({ username: 'NinaLista' });
  for (const body of [{ isTeacher: true }, { teacher: true }, { is_teacher: 1 }]) {
    assert.deepEqual(errorOf(await kid.client.patch('/api/me/settings', body)).slice(0, 2), [400, 'validation'], JSON.stringify(body));
  }
  assert.deepEqual(errorOf(await kid.client.post('/api/me/flags', { key: 'isTeacher', value: true })).slice(0, 2), [400, 'validation']);
  assert.deepEqual(errorOf(await kid.client.patch('/api/adults/teacher', { enabled: true })).slice(0, 3), [403, 'adult_required', 'missing']);
  assert.deepEqual(errorOf(await kid.client.patch('/api/adults/teacher', { enabled: true }, { headers: { 'x-adult-token': 'A'.repeat(43) } })).slice(0, 3), [403, 'adult_required', 'invalid']);
  for (const path of ['/api/adults/pin', '/api/adults/gate', '/api/adults/pin/reset']) assert.equal((await kid.client.post(path, { pin: '0000', recoveryCode: kid.recoveryCode })).status, 410);
  assert.deepEqual(errorOf(await kid.client.post('/api/adults/unlock', { password: kid.recoveryCode })).slice(0, 3), [400, 'validation', 'wrong_adult_password'], 'su código de recuperación no abre la zona');
  assert.deepEqual(errorOf(await kid.client.post('/api/adults/unlock', { password: kid.password })).slice(0, 3), [400, 'validation', 'wrong_adult_password'], 'su contraseña tampoco');
  // Por WebSocket, tampoco (room_create de clase).
  const ws = await srv.connectWs({ client: kid.client });
  await ws.waitFor('hello');
  ws.send({ t: 'room_create', mode: 'class', teacher: true, isTeacher: true, config: { packIds: ['alfa'] } });
  const error = await ws.waitFor('error');
  assert.equal(error.code, 'teacher_required');
  assert.equal(srv.services.users.getById(kid.id).isTeacher, false);
  // Solo con la contraseña de adultos (zona de adultos) se puede convertir.
  const headers = await srv.adultHeaders(kid.client);
  assert.deepEqual((await kid.client.patch('/api/adults/teacher', { enabled: true }, headers)).body, { teacher: { enabled: true } });
});
