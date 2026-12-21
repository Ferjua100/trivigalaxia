import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, TEST_PASSWORD } from '../helpers.js';
import { ECONOMY } from '../../shared/constants.js';

const cookieLine = (res) => res.headers.getSetCookie().find((c) => c.startsWith('tg_session=')) ?? null;

test('registro: crea la cuenta, abre sesión y enseña el código de recuperación una vez', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const c = srv.client();
  const res = await c.post('/api/auth/register', { username: 'Lucía_9', password: 'secreto123', grade: 4, avatar: 'bolt', adultPin: '0042' });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['user', 'newDay', 'recoveryCode']);
  assert.match(res.body.recoveryCode, /^[A-Z]+-[A-Z]+-\d{4}$/);
  assert.deepEqual({ ...res.body.newDay, rewards: null }, { streak: 1, previousStreak: 0, shieldUsed: false, streakLost: false, rewards: null });
  const { user } = res.body;
  assert.equal(user.username, 'Lucía_9');
  assert.equal(user.grade, 4);
  assert.equal(user.coins, ECONOMY.startCoins);
  assert.equal(user.gems, ECONOMY.startGems);
  assert.equal(user.level, 1);
  assert.equal(user.equipped.avatar, 'bolt');
  assert.deepEqual(user.powerups, { fifty: 2, freeze: 2, double: 0, shield: 1, skip: 0 });
  assert.deepEqual(user.ownedPacks, ['alfa', 'beta']);
  assert.equal(user.streak.current, 1);
  assert.equal(user.permissions.hasAdultPin, true, 'el PIN de adultos se elige al registrarse');
  const cookie = cookieLine(res);
  assert.match(cookie, /^tg_session=[\w-]{43}; Max-Age=2592000; Path=\/; HttpOnly; SameSite=Lax$/);
  assert.doesNotMatch(res.text, /password|hash|secreto123/i);
  assert.equal(JSON.stringify({ ...res.body, recoveryCode: null }).includes('0042'), false, 'el PIN de adultos no vuelve en la respuesta');
  assert.equal((await c.get('/api/me')).body.user.id, user.id, 'la sesión queda abierta');
  // Nada sensible en claro en la BD.
  const row = srv.db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  assert.match(row.password_hash, /^scrypt\$/);
  assert.match(row.recovery_hash, /^scrypt\$/);
  assert.match(row.adult_pin_hash, /^scrypt\$/);
  assert.ok(!JSON.stringify(row).includes('secreto123') && !JSON.stringify(row).includes(res.body.recoveryCode) && !JSON.stringify(row).includes('0042'));
});

test('registro: validaciones y apodo repetido', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const c = srv.client();
  const ok = { username: 'Pablo', password: 'secreto123', grade: 3, avatar: 'lumi', adultPin: '1234' };
  assert.equal((await c.post('/api/auth/register', ok)).status, 200);
  const cases = [
    [{ ...ok, username: 'PABLO' }, 409, 'conflict'],
    [{ ...ok, username: 'pabló' }, 409, 'conflict'],
    [{ ...ok, username: 'ab' }, 400, 'validation'],
    [{ ...ok, username: 'con espacio' }, 400, 'validation'],
    [{ ...ok, username: 'x'.repeat(17) }, 400, 'validation'],
    [{ ...ok, username: 'ElCulo' }, 400, 'validation'],
    [{ ...ok, username: 'p_u_t_a' }, 400, 'validation'],
    [{ ...ok, username: undefined }, 400, 'validation'],
    [{ ...ok, username: 42 }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', password: '12345' }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', password: 'x'.repeat(65) }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', password: undefined }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', grade: 0 }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', grade: 7 }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', grade: '3' }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', grade: undefined }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', avatar: 'fenix' }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', avatar: 'no-existe' }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', adultPin: undefined }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', adultPin: '' }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', adultPin: '123' }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', adultPin: '12345' }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', adultPin: 1234 }, 400, 'validation'],
    [{ ...ok, username: 'Nuevo1', adultPin: '12a4' }, 400, 'validation'],
  ];
  for (const [body, status, code] of cases) {
    const res = await srv.client().post('/api/auth/register', body);
    assert.equal(res.status, status, JSON.stringify(body));
    assert.equal(res.body.error.code, code, JSON.stringify(body));
    assert.ok(res.body.error.message.length > 5);
    assert.equal(cookieLine(res), null, 'sin sesión si falla');
  }
  assert.equal(srv.services.users.count(), 1);
  const withDefaultAvatar = await srv.client().post('/api/auth/register', { username: 'SinAvatar', password: 'secreto123', grade: 1, adultPin: '1234' });
  assert.equal(withDefaultAvatar.body.user.equipped.avatar, 'lumi');
});

test('disponibilidad de apodo', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  await srv.registerUser({ username: 'Marta' });
  const check = async (name) => (await srv.client().get(`/api/auth/available?username=${encodeURIComponent(name)}`)).body;
  assert.deepEqual(await check('Libre_1'), { available: true });
  assert.deepEqual(await check('MARTA'), { available: false, reason: 'taken', message: 'Ese apodo ya lo tiene otro jugador. ¡Prueba con otro!' });
  assert.equal((await check('m1erda')).reason, 'bad_word');
  assert.equal((await check('a')).reason, 'invalid');
  assert.equal((await srv.client().get('/api/auth/available')).status, 400);
});

test('login, sesión y logout', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { username, id } = await srv.registerUser({ username: 'Íñigo' });
  const c = srv.client();
  assert.equal((await c.get('/api/me')).status, 401);
  const res = await c.post('/api/auth/login', { username: 'iñigo', password: TEST_PASSWORD });
  assert.equal(res.status, 200, 'el apodo no distingue mayúsculas ni tildes');
  assert.deepEqual(Object.keys(res.body), ['user', 'newDay']);
  assert.equal(res.body.newDay, null, 'hoy ya había entrado (al registrarse)');
  assert.equal(res.body.user.id, id);
  assert.equal(res.body.user.username, username);
  assert.equal((await c.get('/api/me')).status, 200);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(id).n, 2);

  const out = await c.post('/api/auth/logout');
  assert.deepEqual(out.body, { ok: true });
  assert.match(cookieLine(out), /^tg_session=; Max-Age=0/);
  assert.equal(c.cookies.size, 0);
  assert.equal((await c.get('/api/me')).status, 401);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(id).n, 1, 'solo se cierra esa sesión');
  assert.equal((await srv.client().post('/api/auth/logout')).status, 200, 'logout sin sesión no falla');
});

test('login: credenciales incorrectas sin revelar si el apodo existe', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  await srv.registerUser({ username: 'Existe' });
  const wrongPassword = await srv.client().post('/api/auth/login', { username: 'Existe', password: 'incorrecta' });
  const noUser = await srv.client().post('/api/auth/login', { username: 'NoExiste', password: 'incorrecta' });
  assert.equal(wrongPassword.status, 401);
  assert.deepEqual(wrongPassword.body, { error: { code: 'invalid_credentials', message: 'El apodo o la contraseña no son correctos.' } });
  assert.deepEqual(noUser.body, wrongPassword.body);
  for (const body of [{}, { username: 'Existe' }, { password: 'x' }, { username: 5, password: 'x' }, { username: 'Existe', password: 123456 }]) {
    assert.equal((await srv.client().post('/api/auth/login', body)).status, 400, JSON.stringify(body));
  }
  const sqli = await srv.client().post('/api/auth/login', { username: "' OR 1=1 --", password: "' OR '1'='1" });
  assert.equal(sqli.status, 401);
});

test('cookie manipulada, caducada o de sesión cerrada → 401', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  const token = client.cookies.get('tg_session');
  const get = (cookie) => srv.client().get('/api/me', { headers: { cookie } });
  assert.equal((await get(`tg_session=${token}`)).status, 200);
  assert.equal((await get(`tg_session=${token.slice(0, -2)}xx`)).status, 401);
  assert.equal((await get('tg_session=')).status, 401);
  assert.equal((await get('tg_session=%00%00')).status, 401);
  assert.equal((await get('otra=1')).status, 401);
  const unauthorized = await get('tg_session=abc');
  assert.deepEqual(unauthorized.body, { error: { code: 'unauthorized', message: 'Tienes que entrar con tu cuenta.' } });
  srv.advanceDays(31);
  assert.equal((await get(`tg_session=${token}`)).status, 401, 'caducada tras 30 días sin uso');
});

test('la sesión se alarga con el uso y reenvía la cookie', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  assert.equal(cookieLine(await client.get('/api/me')), null, 'recién creada: no hace falta renovar');
  srv.advanceDays(20);
  assert.match(cookieLine(await client.get('/api/me')), /Max-Age=2592000/);
  srv.advanceDays(20);
  assert.equal((await client.get('/api/me')).status, 200, 'día 40: sigue viva gracias a la renovación');
});

test('recuperar con código: contraseña nueva, código NUEVO y se cierran las demás sesiones', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client: oldClient, username, recoveryCode, id } = await srv.registerUser({ username: 'Olvido' });
  const c = srv.client();
  const messy = ` ${recoveryCode.toLowerCase().replaceAll('-', ' ')} `;
  const res = await c.post('/api/auth/recover', { username: 'olvido', recoveryCode: messy, newPassword: 'nueva-clave-1' });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['user', 'newDay', 'recoveryCode']);
  assert.equal(res.body.user.id, id);
  assert.match(res.body.recoveryCode, /^[A-Z]+-[A-Z]+-\d{4}$/);
  assert.notEqual(res.body.recoveryCode, recoveryCode);
  assert.equal((await c.get('/api/me')).status, 200, 'queda con sesión abierta');
  assert.equal((await oldClient.get('/api/me')).status, 401, 'la sesión antigua se cierra');
  assert.equal((await srv.client().post('/api/auth/login', { username, password: TEST_PASSWORD })).status, 401, 'la contraseña antigua ya no vale');
  assert.equal((await srv.client().post('/api/auth/login', { username, password: 'nueva-clave-1' })).status, 200);
  const reuse = await srv.client().post('/api/auth/recover', { username, recoveryCode, newPassword: 'otra-clave-2' });
  assert.equal(reuse.status, 401, 'el código usado deja de valer');
  assert.deepEqual(reuse.body, { error: { code: 'invalid_recovery', message: 'El apodo o el código de recuperación no son correctos.' } });
  assert.equal((await srv.client().post('/api/auth/recover', { username, recoveryCode: res.body.recoveryCode, newPassword: 'otra-clave-2' })).status, 200, 'el nuevo sí');
});

test('recuperar: errores', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { username, recoveryCode } = await srv.registerUser();
  const post = (body) => srv.client().post('/api/auth/recover', body);
  assert.equal((await post({ username: 'NoExiste', recoveryCode, newPassword: 'nueva-clave-1' })).body.error.code, 'invalid_recovery');
  assert.equal((await post({ username, recoveryCode: 'LUNA-LUNA-0000', newPassword: 'nueva-clave-1' })).status, 401);
  assert.equal((await post({ username, recoveryCode, newPassword: '123' })).status, 400);
  assert.equal((await post({ username, recoveryCode })).status, 400);
  assert.equal((await post({ username, newPassword: 'nueva-clave-1' })).status, 400);
  assert.equal((await srv.client().post('/api/auth/login', { username, password: TEST_PASSWORD })).status, 200, 'nada ha cambiado');
});

test('cambio de contraseña: exige la actual y cierra las otras sesiones', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client, username } = await srv.registerUser();
  const other = await srv.login(username);
  const wrong = await client.post('/api/me/password', { currentPassword: 'no-es', newPassword: 'nueva-clave-1' });
  assert.equal(wrong.status, 400);
  assert.deepEqual(wrong.body.error, { code: 'validation', message: 'La contraseña actual no es correcta.', details: { field: 'currentPassword' } });
  assert.equal((await client.post('/api/me/password', { currentPassword: TEST_PASSWORD, newPassword: 'corta' })).status, 400);
  assert.equal((await client.post('/api/me/password', { newPassword: 'nueva-clave-1' })).status, 400);
  assert.equal((await srv.client().post('/api/me/password', { currentPassword: TEST_PASSWORD, newPassword: 'nueva-clave-1' })).status, 401);
  const ok = await client.post('/api/me/password', { currentPassword: TEST_PASSWORD, newPassword: 'nueva-clave-1' });
  assert.deepEqual(ok.body, { ok: true });
  assert.equal((await client.get('/api/me')).status, 200, 'esta sesión sigue');
  assert.equal((await other.get('/api/me')).status, 401, 'la otra se cierra');
  assert.equal((await srv.client().post('/api/auth/login', { username, password: TEST_PASSWORD })).status, 401);
  assert.equal((await srv.client().post('/api/auth/login', { username, password: 'nueva-clave-1' })).status, 200);
});

test('rate limit: fallos de login por apodo, sin bloquear a los demás', async (t) => {
  const srv = await startTestServer({ rateLimits: true, config: { RATE_LIMIT_RULES: { loginUser: { windowMs: 600_000, max: 3 } } } });
  t.after(() => srv.close());
  const a = await srv.registerUser({ username: 'Atacado' });
  const b = await srv.registerUser({ username: 'Tranquilo' });
  const login = (username, password) => srv.client().post('/api/auth/login', { username, password });
  for (let i = 0; i < 3; i++) assert.equal((await login('Atacado', 'mala')).status, 401);
  const locked = await login('ATACADO', a.password);
  assert.equal(locked.status, 429, 'ni con la contraseña buena mientras dure el bloqueo');
  assert.equal(locked.body.error.code, 'rate_limited');
  assert.ok(locked.body.error.details.retryAfterSeconds > 0);
  assert.equal((await login('Tranquilo', b.password)).status, 200, 'otro apodo desde la misma IP entra sin problema');
  srv.advanceTime(600_001);
  assert.equal((await login('Atacado', a.password)).status, 200, 'pasada la ventana vuelve a poder entrar');
  // Entrar bien borra los fallos acumulados.
  for (let i = 0; i < 2; i++) await login('Tranquilo', 'mala');
  assert.equal((await login('Tranquilo', b.password)).status, 200);
  for (let i = 0; i < 2; i++) assert.equal((await login('Tranquilo', 'mala')).status, 401);
  assert.equal((await login('Tranquilo', b.password)).status, 200);
});

test('rate limit: por IP en registro y recuperación, y global por usuario', async (t) => {
  const srv = await startTestServer({
    rateLimits: true,
    config: { RATE_LIMIT_RULES: { registerIp: { windowMs: 3_600_000, max: 2 }, recoverUser: { windowMs: 3_600_000, max: 2 }, apiUser: { windowMs: 60_000, max: 5 } } },
  });
  t.after(() => srv.close());
  const first = await srv.registerUser();
  await srv.registerUser();
  const third = await srv.client().post('/api/auth/register', { username: 'Tercero', password: 'secreto123', grade: 2, adultPin: '1234' });
  assert.equal(third.status, 429);
  assert.equal(third.body.error.code, 'rate_limited');
  assert.ok(Number(third.headers.get('retry-after')) > 0);
  assert.match(third.body.error.message, /Espera/);

  const recover = (code) => srv.client().post('/api/auth/recover', { username: first.username, recoveryCode: code, newPassword: 'nueva-clave-1' });
  assert.equal((await recover('LUNA-SOL-0001')).status, 401);
  assert.equal((await recover('LUNA-SOL-0002')).status, 401);
  const blocked = await recover(first.recoveryCode);
  assert.equal(blocked.status, 429, 'bloqueado aunque el código sea bueno');
  assert.ok(Number(blocked.headers.get('retry-after')) > 0, 'Retry-After también en los límites por apodo');
  assert.ok(blocked.body.error.details.retryAfterSeconds > 0);

  const statuses = [];
  for (let i = 0; i < 7; i++) statuses.push((await first.client.get('/api/me')).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429], 'límite global por usuario');
});

test('requireAdmin solo deja pasar a los apodos de ADMIN_USERS', async (t) => {
  const srv = await startTestServer({ config: { ADMIN_USERS: 'Jefa' } });
  t.after(() => srv.close());
  const { requireAdmin } = srv.ctx.auth;
  const run = (client) => new Promise((resolve) => {
    const req = { headers: { cookie: client.cookieHeader() }, method: 'GET' };
    requireAdmin(req, { append() {} }, (err) => resolve(err?.code ?? 'ok'));
  });
  // El apodo de ADMIN_USERS está reservado para la web (auditoría CTA-6): la cuenta se crea desde el servidor.
  assert.equal((await srv.client().post('/api/auth/register', { username: 'JEFA', password: TEST_PASSWORD, grade: 3, adultPin: '1234' })).status, 409);
  srv.services.users.create({ username: 'JEFA', passwordHash: await srv.ctx.auth.passwords.hash(TEST_PASSWORD), recoveryHash: 'x', grade: 3, avatar: 'lumi' });
  const admin = { client: await srv.login('jefa') };
  const normal = await srv.registerUser();
  assert.equal(await run(admin.client), 'ok');
  assert.equal(await run(normal.client), 'forbidden');
  assert.equal(await run(srv.client()), 'unauthorized');
  assert.equal((await admin.client.get('/api/me')).body.user.isAdmin, true);
});

test('login en un día nuevo: newDay con la racha y lo desbloqueado', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { username } = await srv.registerUser();
  srv.advanceDays(1);
  const res = await srv.client().post('/api/auth/login', { username, password: TEST_PASSWORD });
  assert.equal(res.body.newDay.streak, 2);
  assert.deepEqual(res.body.newDay.rewards.packs, ['racha']);
  assert.equal(res.body.user.streak.current, 2);
  assert.ok(res.body.user.ownedPacks.includes('racha'));
});

test('los errores de validación indican el campo de la API en details.field', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const register = (body) => srv.client().post('/api/auth/register', { username: 'Campos', password: 'secreto123', grade: 3, adultPin: '1234', ...body });
  const fieldOf = async (promise) => (await promise).body.error.details?.field;
  assert.equal(await fieldOf(register({ grade: 9 })), 'grade');
  assert.equal(await fieldOf(register({ password: 'abc' })), 'password');
  assert.equal(await fieldOf(register({ username: 'a' })), 'username');
  assert.equal(await fieldOf(register({ avatar: 'no-existe' })), 'avatar');
  assert.equal(await fieldOf(register({ adultPin: undefined })), 'adultPin');
  assert.equal(await fieldOf(register({ adultPin: '12' })), 'adultPin');
  const { client } = await srv.registerUser();
  assert.equal(await fieldOf(client.patch('/api/me/grade', { grade: 0 })), 'grade');
  assert.equal(await fieldOf(client.post('/api/me/flags', { key: 'otra', value: true })), 'key');
  assert.equal(await fieldOf(client.post('/api/me/password', { currentPassword: 'secreto123', newPassword: 'x' })), 'newPassword');
  assert.equal(await fieldOf(client.post('/api/auth/recover', { username: 'Campos', newPassword: 'nueva-clave-1' })), 'recoveryCode');
});
