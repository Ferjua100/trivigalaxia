// Zona de adultos por HTTP: puerta parental, PIN, bloqueo, sesión de adulto, ajustes sensibles,
// exportación de datos y borrado de la cuenta comprobado tabla por tabla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameDay, gameWeek } from '../../server/lib/dates.js';
import { startTestServer, TEST_ADULT_PIN, TEST_PASSWORD } from '../helpers.js';

const MINUTE = 60_000;
const PIN = TEST_ADULT_PIN;   // registerUser() crea las cuentas con este PIN de adultos

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  // Solo los módulos de esta área: otro equipo puede tener un archivo a medio escribir.
  assert.deepEqual(srv.ctx.loader.errors.filter((entry) => /^(customPacks|adults|admin|accountData)\.js$/.test(entry.file)), []);
  return srv;
}

const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.reason];
const adultHeaders = (adultToken) => ({ headers: { 'x-adult-token': adultToken } });

/** Pide un reto y lo resuelve. Devuelve el gateToken. */
async function passGate(client) {
  const challenge = (await client.post('/api/adults/gate')).body;
  const res = await client.post('/api/adults/gate/answer', { challengeId: challenge.challengeId, answer: challenge.a * challenge.b });
  assert.equal(res.status, 200, res.text);
  return res.body.gateToken;
}

/** Entra con el PIN (el elegido al registrarse) y devuelve las cabeceras con la sesión de adulto. */
async function unlock(client, pin = PIN) {
  const res = await client.post('/api/adults/unlock', { pin });
  assert.equal(res.status, 200, res.text);
  return adultHeaders(res.body.adultToken);
}

const SENSITIVE = [
  ['get', '/api/adults/overview'],
  ['patch', '/api/adults/settings', { breakMinutes: 30 }],
  ['post', '/api/adults/pin/change', { pin: '1111' }],
  ['post', '/api/adults/recovery-code', {}],
  ['post', '/api/adults/password', { newPassword: 'otraClave99' }],
  ['get', '/api/adults/learning'],
  ['get', '/api/adults/export'],
  ['post', '/api/adults/delete-account', { password: TEST_PASSWORD }],
];
const callSensitive = (client, [method, path, body], opts) => (method === 'get' ? client.get(path, opts) : client[method](path, body, opts));

// ───────────────────────── puerta parental ─────────────────────────

test('hace falta sesión de jugador para toda la zona', async (t) => {
  const srv = await start(t);
  const anon = srv.client();
  for (const res of [await anon.get('/api/adults/status'), await anon.post('/api/adults/gate'), await anon.post('/api/adults/unlock', { pin: PIN }), await anon.get('/api/adults/export')]) {
    assert.deepEqual(errorOf(res), [401, 'unauthorized', undefined]);
  }
});

test('puerta parental: multiplicación de tres cifras por dos, intentos limitados y caducidad', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();

  const challenge = (await client.post('/api/adults/gate')).body;
  assert.deepEqual(Object.keys(challenge).sort(), ['a', 'attempts', 'b', 'challengeId', 'expiresInSeconds', 'question']);
  // Revisión final VIS-2: «53 × 3» lo resuelve un niño de 3.º; ahora tres cifras por dos (ver final-adultos).
  assert.ok(challenge.a >= 122 && challenge.a <= 999, `tres cifras: ${challenge.a}`);
  assert.ok(challenge.b >= 23 && challenge.b <= 98, `dos cifras: ${challenge.b}`);
  assert.deepEqual([challenge.question, challenge.attempts, challenge.expiresInSeconds], [`${challenge.a} × ${challenge.b}`, 3, 120]);
  assert.equal('answer' in challenge, false);
  const right = challenge.a * challenge.b;
  const answer = (value, id = challenge.challengeId) => client.post('/api/adults/gate/answer', { challengeId: id, answer: value });

  // Datos mal formados.
  assert.deepEqual(errorOf(await client.post('/api/adults/gate/answer', {})), [400, 'validation', undefined]);
  assert.deepEqual(errorOf(await answer('muchos')), [400, 'validation', undefined]);
  assert.deepEqual(errorOf(await answer(right, 'otro-reto')), [409, 'conflict', 'gate_expired']);

  // Tres fallos queman el reto: ya no vale ni la respuesta buena.
  for (const left of [2, 1, 0]) {
    const wrong = await answer(right + 1);
    assert.deepEqual([...errorOf(wrong), wrong.body.error.details.attemptsLeft], [400, 'validation', 'wrong_answer', left]);
  }
  assert.deepEqual(errorOf(await answer(right)), [409, 'conflict', 'gate_expired']);

  // Un reto nuevo sustituye al anterior y caduca a los 2 minutos.
  const second = (await client.post('/api/adults/gate')).body;
  assert.notEqual(second.challengeId, challenge.challengeId);
  srv.advanceTime(2 * MINUTE + 1000);
  assert.deepEqual(errorOf(await answer(second.a * second.b, second.challengeId)), [409, 'conflict', 'gate_expired']);

  // Acertar (también como texto, tal como sale de un <input>) entrega el gateToken. hasPin: la cuenta
  // eligió su PIN al registrarse, así que aquí la puerta solo serviría para restablecerlo.
  const third = (await client.post('/api/adults/gate')).body;
  const ok = await answer(String(third.a * third.b), third.challengeId);
  assert.deepEqual([ok.status, ok.body.ok, ok.body.hasPin, ok.body.expiresInSeconds], [200, true, true, 300]);
  assert.match(ok.body.gateToken, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(errorOf(await answer(third.a * third.b, third.challengeId)), [409, 'conflict', 'gate_expired'], 'un reto resuelto no se reutiliza');
});

test('puerta parental: demasiados fallos seguidos la bloquean 5 minutos', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const other = await srv.registerUser();
  for (let round = 0; round < 2; round++) {
    const challenge = (await client.post('/api/adults/gate')).body;
    for (let i = 0; i < 3; i++) await client.post('/api/adults/gate/answer', { challengeId: challenge.challengeId, answer: 1 });
  }
  const blocked = await client.post('/api/adults/gate');
  assert.deepEqual(errorOf(blocked), [429, 'rate_limited', 'gate_blocked']);
  assert.equal(blocked.body.error.details.retryAfterSeconds, 300);
  assert.equal(blocked.headers.get('retry-after'), '300');
  assert.equal((await other.client.post('/api/adults/gate')).status, 200, 'el bloqueo es por usuario');
  srv.advanceTime(5 * MINUTE + 1000);
  assert.equal(typeof (await passGate(client)), 'string');
});

// ───────────────────────── PIN ─────────────────────────

test('PIN en el registro: la cuenta nace con el PIN que elige la persona adulta y con él se entra', async (t) => {
  const srv = await start(t);
  const c = srv.client();
  const res = await c.post('/api/auth/register', { username: 'ConPin', password: TEST_PASSWORD, grade: 2, avatar: 'lumi', adultPin: '0042' });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.user.permissions.hasAdultPin, true);
  assert.deepEqual((await c.get('/api/adults/status')).body, { hasPin: true, pinLockedUntil: null, pinResetAt: null, unlocked: false, expiresAt: null, expiresInSeconds: 0 });

  // Mismo hash y columna que el PIN creado por la puerta: scrypt, nunca en claro.
  const stored = srv.db.prepare('SELECT adult_pin_hash AS hash FROM users WHERE id = ?').get(res.body.user.id).hash;
  assert.match(stored, /^scrypt\$/);
  assert.equal(stored.includes('0042'), false);

  const wrong = await c.post('/api/adults/unlock', { pin: '4200' });
  assert.deepEqual([...errorOf(wrong), wrong.body.error.details.attemptsLeft], [400, 'validation', 'wrong_pin', 4]);
  const adult = await unlock(c, '0042');
  assert.equal((await c.get('/api/adults/overview', adult)).status, 200);

  // Con PIN ya elegido, la puerta no deja crear otro (ni siquiera con un gateToken válido).
  assert.deepEqual(errorOf(await c.post('/api/adults/pin', { gateToken: await passGate(c), pin: '9999' })), [409, 'conflict', 'pin_exists']);
  assert.equal((await c.post('/api/adults/unlock', { pin: '9999' })).status, 400, 'el PIN sigue siendo el del registro');
  assert.equal((await c.post('/api/adults/unlock', { pin: '0042' })).status, 200);
});

test('PIN en el registro: es obligatorio y con formato de PIN (details.field = adultPin)', async (t) => {
  const srv = await start(t);
  const body = { username: 'SinPin', password: TEST_PASSWORD, grade: 3, avatar: 'lumi' };
  for (const adultPin of [undefined, null, '']) {
    const res = await srv.client().post('/api/auth/register', { ...body, adultPin });
    assert.deepEqual([res.status, res.body.error.code, res.body.error.details.field], [400, 'validation', 'adultPin'], `adultPin = ${JSON.stringify(adultPin)}`);
    assert.match(res.body.error.message, /PIN/);
  }
  for (const adultPin of ['123', '12345', 'abcd', '12 4', ' 1234', 1234, ['1234'], '١٢٣٤']) {
    const res = await srv.client().post('/api/auth/register', { ...body, adultPin });
    assert.deepEqual([res.status, res.body.error.code, res.body.error.details.field], [400, 'validation', 'adultPin'], `adultPin = ${JSON.stringify(adultPin)}`);
    assert.equal(res.body.error.message, 'El PIN debe tener 4 números.');
    assert.equal(res.headers.getSetCookie().some((line) => line.startsWith('tg_session=')), false, 'sin sesión si falla');
  }
  assert.equal(srv.services.users.count(), 0, 'no se ha creado ninguna cuenta');
  const ok = await srv.client().post('/api/auth/register', { ...body, adultPin: '0000' });
  assert.equal(ok.status, 200, 'los ceros de delante cuentan');
});

test('PIN de cuentas antiguas (sin PIN): se crea tras la puerta, abre la sesión de adulto y después se entra con él', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser({ legacy: true });
  assert.deepEqual((await client.get('/api/adults/status')).body, { hasPin: false, pinLockedUntil: null, pinResetAt: null, unlocked: false, expiresAt: null, expiresInSeconds: 0 });
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: PIN })), [409, 'conflict', 'no_pin']);

  // Sin pasar la puerta (o con un token inventado) no se puede crear.
  for (const gateToken of [undefined, 'x', 'A'.repeat(43), 12345]) {
    assert.deepEqual(errorOf(await client.post('/api/adults/pin', { gateToken, pin: PIN })), [403, 'forbidden', 'gate_required']);
  }
  const gateToken = await passGate(client);
  for (const pin of ['123', '12345', 'abcd', 1234, null, '12 4']) {
    const res = await client.post('/api/adults/pin', { gateToken, pin });
    assert.deepEqual([res.status, res.body.error.code, res.body.error.details.field], [400, 'validation', 'pin']);
  }
  const other = await srv.registerUser({ legacy: true });
  assert.deepEqual(errorOf(await other.client.post('/api/adults/pin', { gateToken, pin: PIN })), [403, 'forbidden', 'gate_required'], 'el gateToken es de quien resolvió la puerta');

  const created = await client.post('/api/adults/pin', { gateToken, pin: PIN });
  assert.equal(created.status, 200);
  assert.deepEqual(Object.keys(created.body).sort(), ['adultToken', 'expiresAt', 'expiresInSeconds']);
  assert.equal(created.body.expiresInSeconds, 600);
  assert.match(created.body.adultToken, /^[A-Za-z0-9_-]{43}$/);

  // El PIN se guarda con hash, nunca en claro.
  const stored = srv.db.prepare('SELECT adult_pin_hash AS hash FROM users WHERE id = ?').get(id).hash;
  assert.match(stored, /^scrypt\$/);
  assert.equal(stored.includes(PIN), false);
  assert.equal((await client.get('/api/me')).body.user.permissions.hasAdultPin, true);

  // El gateToken es de un solo uso y con PIN ya no se puede «crear» otro.
  assert.deepEqual(errorOf(await client.post('/api/adults/pin', { gateToken, pin: '9999' })), [403, 'forbidden', 'gate_required']);
  assert.deepEqual(errorOf(await client.post('/api/adults/pin', { gateToken: await passGate(client), pin: '9999' })), [409, 'conflict', 'pin_exists']);

  const status = (await client.get('/api/adults/status', adultHeaders(created.body.adultToken))).body;
  assert.deepEqual([status.hasPin, status.unlocked, status.expiresAt, status.expiresInSeconds], [true, true, created.body.expiresAt, 600]);

  const again = await unlock(client);
  assert.equal((await client.get('/api/adults/overview', again)).status, 200);
  assert.equal((await client.get('/api/adults/overview', adultHeaders(created.body.adultToken))).status, 200, 'la primera sesión sigue viva');
});

test('PIN: 5 fallos lo bloquean 15 minutos; el bloqueo se alarga si se repite', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  await unlock(client);
  const tryPin = (pin) => client.post('/api/adults/unlock', { pin });

  for (const left of [4, 3]) {
    const wrong = await tryPin('0000');
    assert.deepEqual([...errorOf(wrong), wrong.body.error.details.attemptsLeft, wrong.body.error.details.field], [400, 'validation', 'wrong_pin', left, 'pin']);
  }
  assert.equal((await tryPin(PIN)).status, 200, 'acertar pone el contador a cero');
  for (const left of [4, 3, 2, 1]) assert.equal((await tryPin('0000')).body.error.details.attemptsLeft, left);

  const fifth = await tryPin('0000');
  assert.deepEqual(errorOf(fifth), [429, 'rate_limited', 'pin_locked']);
  assert.equal(fifth.body.error.details.retryAfterSeconds, 900);
  assert.equal(fifth.headers.get('retry-after'), '900');
  assert.equal(Date.parse(fifth.body.error.details.lockedUntil) - srv.ctx.now() > 14 * MINUTE, true);

  // Bloqueado: ni el PIN correcto entra, y el estado lo cuenta.
  assert.deepEqual(errorOf(await tryPin(PIN)), [429, 'rate_limited', 'pin_locked']);
  assert.equal((await client.get('/api/adults/status')).body.pinLockedUntil, fifth.body.error.details.lockedUntil);
  srv.advanceTime(14 * MINUTE);
  assert.deepEqual(errorOf(await tryPin(PIN)), [429, 'rate_limited', 'pin_locked']);

  // Pasados los 15 minutos vuelve a haber 5 intentos; otro bloqueo seguido dura el doble.
  srv.advanceTime(MINUTE + 1000);
  assert.equal((await client.get('/api/adults/status')).body.pinLockedUntil, null);
  for (const left of [4, 3, 2, 1]) assert.equal((await tryPin('1111')).body.error.details.attemptsLeft, left);
  const second = await tryPin('1111');
  assert.deepEqual([...errorOf(second), second.body.error.details.retryAfterSeconds], [429, 'rate_limited', 'pin_locked', 1800]);
  srv.advanceTime(30 * MINUTE + 1000);
  assert.equal((await tryPin(PIN)).status, 200);
  // Tras entrar bien, el siguiente bloqueo vuelve a ser de 15 minutos.
  for (let i = 0; i < 4; i++) await tryPin('2222');
  assert.equal((await tryPin('2222')).body.error.details.retryAfterSeconds, 900);
});

test('PIN: varios intentos a la vez no se saltan el límite', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  await unlock(client);
  const guesses = Array.from({ length: 20 }, (_, i) => String(1000 + i));
  const results = await Promise.all(guesses.map((pin) => client.post('/api/adults/unlock', { pin })));
  assert.equal(results.filter((res) => res.body.error?.details?.reason === 'wrong_pin').length, 4);
  assert.equal(results.filter((res) => res.status === 429).length, 16);
});

test('PIN olvidado: se restablece con la puerta y el código de recuperación', async (t) => {
  const srv = await start(t);
  const { client, recoveryCode } = await srv.registerUser();
  const first = await unlock(client);
  const reset = async (body) => client.post('/api/adults/pin/reset', { gateToken: await passGate(client), ...body });

  assert.deepEqual(errorOf(await client.post('/api/adults/pin/reset', { gateToken: 'nada', recoveryCode, pin: '7777' })), [403, 'forbidden', 'gate_required']);
  assert.deepEqual(errorOf(await reset({ recoveryCode, pin: '77' })), [400, 'validation', undefined]);
  const wrong = await reset({ recoveryCode: 'LUNA-LUNA-0000', pin: '7777' });
  assert.deepEqual([...errorOf(wrong), wrong.body.error.details.attemptsLeft], [400, 'validation', 'wrong_code', 4]);

  const ok = await reset({ recoveryCode: recoveryCode.toLowerCase().replaceAll('-', ' '), pin: '7777' });
  assert.equal(ok.status, 200);
  assert.equal((await client.get('/api/adults/overview', adultHeaders(ok.body.adultToken))).status, 200);
  assert.deepEqual(errorOf(await client.get('/api/adults/overview', first)), [403, 'adult_required', 'invalid'], 'las sesiones de adulto anteriores se cierran');
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: PIN })).slice(0, 2), [400, 'validation'], 'el PIN antiguo ya no vale');
  assert.equal((await client.post('/api/adults/unlock', { pin: '7777' })).status, 200);

  // Los fallos con el código tienen su propio bloqueo (5 por hora), distinto del del PIN
  // (auditoría CTA-8: si fuera el mismo, fallar el PIN a propósito dejaría fuera al adulto que tiene el código).
  for (let i = 0; i < 4; i++) await reset({ recoveryCode: 'LUNA-LUNA-0000', pin: '7777' });
  assert.deepEqual(errorOf(await reset({ recoveryCode: 'LUNA-LUNA-0000', pin: '7777' })), [429, 'rate_limited', 'reset_locked']);
  assert.deepEqual(errorOf(await reset({ recoveryCode, pin: '7777' })), [429, 'rate_limited', 'reset_locked']);
  assert.equal((await client.post('/api/adults/unlock', { pin: '7777' })).status, 200, 'el PIN sigue funcionando');
});

// ───────────────────────── sesión de adulto ─────────────────────────

test('los endpoints sensibles exigen el token de adulto: ausente, inventado, de otro, de otra sesión o caducado', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const luis = await srv.registerUser({ adultPin: '5555' });
  const anaAdult = await unlock(ana.client);
  const luisAdult = await unlock(luis.client, '5555');
  const anaOtherDevice = await srv.login(ana.username);

  for (const endpoint of SENSITIVE) {
    const label = endpoint.slice(0, 2).join(' ');
    assert.deepEqual(errorOf(await callSensitive(ana.client, endpoint)), [403, 'adult_required', 'missing'], label);
    assert.deepEqual(errorOf(await callSensitive(ana.client, endpoint, adultHeaders('token-inventado'))), [403, 'adult_required', 'invalid'], label);
    assert.deepEqual(errorOf(await callSensitive(ana.client, endpoint, adultHeaders('A'.repeat(43)))), [403, 'adult_required', 'invalid'], label);
    assert.deepEqual(errorOf(await callSensitive(ana.client, endpoint, luisAdult)), [403, 'adult_required', 'invalid'], `${label} con el token de otro usuario`);
    assert.deepEqual(errorOf(await callSensitive(anaOtherDevice, endpoint, anaAdult)), [403, 'adult_required', 'invalid'], `${label} desde otra sesión`);
    assert.deepEqual(errorOf(await callSensitive(srv.client(), endpoint, anaAdult)), [401, 'unauthorized', undefined], `${label} sin sesión`);
  }
  // Nada de lo anterior ha tenido efecto.
  assert.equal((await srv.login(ana.username)).cookies.size, 1, 'la contraseña sigue siendo la misma');
  assert.equal(srv.services.users.getById(ana.id).breakMinutes, 45);

  // 10 minutos justos de vida.
  srv.advanceTime(10 * MINUTE - 5000);
  assert.equal((await ana.client.get('/api/adults/overview', anaAdult)).status, 200);
  srv.advanceTime(6000);
  assert.deepEqual(errorOf(await ana.client.get('/api/adults/overview', anaAdult)), [403, 'adult_required', 'expired']);
  // Tras el primer rechazo el token caducado se olvida: a partir de ahí es simplemente inválido.
  for (const endpoint of SENSITIVE) {
    assert.deepEqual(errorOf(await callSensitive(ana.client, endpoint, anaAdult)), [403, 'adult_required', 'invalid'], endpoint[1]);
  }
  assert.equal((await ana.client.get('/api/adults/status', anaAdult)).body.unlocked, false);
  assert.ok(srv.services.users.getById(ana.id), 'la cuenta sigue existiendo');

  // «Salir» cierra la sesión de adulto al momento.
  const fresh = await unlock(ana.client);
  assert.deepEqual((await ana.client.post('/api/adults/lock', {}, fresh)).body, { ok: true });
  assert.deepEqual(errorOf(await ana.client.get('/api/adults/overview', fresh)), [403, 'adult_required', 'invalid']);
});

// ───────────────────────── ajustes sensibles ─────────────────────────

test('permiso de juego online y aviso de descanso', async (t) => {
  const srv = await start(t);
  const { client, id, username } = await srv.registerUser();
  const adult = await unlock(client);

  const overview = (await client.get('/api/adults/overview', adult)).body;
  assert.deepEqual(overview.account.username, username);
  assert.deepEqual(overview.settings, { onlinePermission: 'all', breakMinutes: 45 });
  assert.deepEqual(overview.options.onlinePermissions.map((o) => o.id), ['all', 'private-only', 'off']);
  assert.deepEqual(overview.options.breakMinutes, { off: 0, min: 15, max: 120 });
  assert.equal(overview.session.unlocked, true);

  const patch = (body) => client.patch('/api/adults/settings', body, adult);
  assert.deepEqual((await patch({ onlinePermission: 'private-only' })).body, { settings: { onlinePermission: 'private-only', breakMinutes: 45 } });
  assert.deepEqual((await patch({ breakMinutes: 0 })).body, { settings: { onlinePermission: 'private-only', breakMinutes: 0 } });
  assert.deepEqual((await patch({ onlinePermission: 'off', breakMinutes: 120 })).body, { settings: { onlinePermission: 'off', breakMinutes: 120 } });
  assert.equal((await patch({ breakMinutes: 15 })).body.settings.breakMinutes, 15);
  assert.deepEqual((await client.get('/api/me')).body.user.permissions, { online: 'off', hasAdultPin: true, breakMinutes: 15 });

  for (const body of [{}, { onlinePermission: 'todo' }, { onlinePermission: 1 }, { breakMinutes: 14 }, { breakMinutes: 1 }, { breakMinutes: 121 }, { breakMinutes: -5 }, { breakMinutes: 30.5 }, { breakMinutes: '30' }, { onlinePermission: 'all', breakMinutes: 500 }]) {
    assert.deepEqual(errorOf(await patch(body)).slice(0, 2), [400, 'validation'], JSON.stringify(body));
  }
  const user = srv.services.users.getById(id);
  assert.deepEqual([user.onlinePermission, user.breakMinutes], ['off', 15], 'un cambio a medias no deja nada escrito');
});

test('cambiar el PIN desde dentro', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const adult = await unlock(client);
  assert.deepEqual(errorOf(await client.post('/api/adults/pin/change', { pin: 'abcd' }, adult)).slice(0, 2), [400, 'validation']);
  assert.deepEqual((await client.post('/api/adults/pin/change', { pin: '2468' }, adult)).body, { ok: true });
  assert.equal((await client.post('/api/adults/unlock', { pin: PIN })).status, 400);
  assert.equal((await client.post('/api/adults/unlock', { pin: '2468' })).status, 200);
});

test('nuevo código de recuperación: se enseña una vez y el anterior deja de valer', async (t) => {
  const srv = await start(t);
  const { client, username, recoveryCode } = await srv.registerUser();
  const adult = await unlock(client);
  const res = await client.post('/api/adults/recovery-code', {}, adult);
  assert.equal(res.status, 200);
  assert.match(res.body.recoveryCode, /^[A-Z]+-[A-Z]+-\d{4}$/);
  assert.notEqual(res.body.recoveryCode, recoveryCode);
  assert.equal(srv.db.prepare('SELECT recovery_hash AS hash FROM users WHERE username = ?').get(username).hash.includes(res.body.recoveryCode), false);

  const recover = (code) => srv.client().post('/api/auth/recover', { username, recoveryCode: code, newPassword: 'recuperada1' });
  assert.equal((await recover(recoveryCode)).status, 401, 'el código antiguo ya no sirve');
  assert.equal((await recover(res.body.recoveryCode)).status, 200);
});

test('cambiar la contraseña sin saber la anterior; las demás sesiones se cierran', async (t) => {
  const srv = await start(t);
  const { client, username } = await srv.registerUser();
  const otherDevice = await srv.login(username);
  const adult = await unlock(client);

  for (const newPassword of ['corta', undefined, 12345678, 'x'.repeat(65)]) {
    const res = await client.post('/api/adults/password', { newPassword }, adult);
    assert.deepEqual([res.status, res.body.error.code, res.body.error.details.field], [400, 'validation', 'newPassword']);
  }
  assert.deepEqual((await client.post('/api/adults/password', { newPassword: 'claveNueva77' }, adult)).body, { ok: true });
  assert.equal((await client.get('/api/me')).status, 200, 'este dispositivo sigue dentro');
  assert.equal((await client.get('/api/adults/overview', adult)).status, 200);
  assert.equal((await otherDevice.get('/api/me')).status, 401);
  assert.equal((await srv.client().post('/api/auth/login', { username, password: TEST_PASSWORD })).status, 401);
  assert.equal((await srv.client().post('/api/auth/login', { username, password: 'claveNueva77' })).status, 200);
});

test('resumen de aprendizaje con lo que ha jugado', async (t) => {
  const srv = await start(t);
  const { client, id, username } = await srv.registerUser({ grade: 5 });
  const adult = await unlock(client);
  const { activity } = srv.services;
  const answer = (questionId, packId, difficulty, correct, ms) => activity.recordAnswer({ userId: id, questionId, packId, difficulty, correct, ms, streak: 0, mode: 'classic', online: false });
  for (let n = 1; n <= 12; n++) answer(`alfa-1-0${String(n).padStart(2, '0')}`, 'alfa', 1, n <= 9, 2000);
  for (let n = 1; n <= 10; n++) answer(`beta-2-0${String(n).padStart(2, '0')}`, 'beta', 2, n <= 3, 4000);

  const res = await client.get('/api/adults/learning', adult);
  assert.equal(res.status, 200);
  const { body } = res;
  assert.deepEqual([body.source, body.username, body.grade, body.reviewPending], ['stats', username, 5, 10]);
  assert.deepEqual([body.totals.answers, body.totals.correct, body.totals.accuracy, body.totals.daysPlayed], [22, 12, 55, 1]);
  assert.deepEqual(body.byPack.map((p) => [p.packId, p.answers, p.correct, p.accuracy, p.avgMs]), [['alfa', 12, 9, 75, 2000], ['beta', 10, 3, 30, 4000]]);
  assert.deepEqual([body.bestPack, body.weakestPack], ['alfa', 'beta']);
  assert.deepEqual(body.byDifficulty.map((d) => [d.difficulty, d.answers]), [[1, 12], [2, 10], [3, 0]]);
  assert.equal(body.days.length, 14);
  assert.deepEqual([body.days.at(-1).day, body.days.at(-1).answers], [gameDay(srv.ctx.now()), 22]);
});

// ───────────────────────── exportar y borrar ─────────────────────────

/** Deja al usuario con al menos una fila en TODAS las tablas de la base de datos que guardan cosas suyas. */
function fillEveryTable(srv, user, friend) {
  const { db, services } = srv;
  const now = srv.ctx.now();
  const day = gameDay(now);
  const run = (query, ...params) => db.prepare(query).run(...params);
  services.users.setData(user.id, 'test:nota', { hola: 'mundo' });
  services.activity.incrCounter(user.id, 'test:contador', 3);
  services.rewards.grant(user.id, { coins: 50, packs: ['gamma'], items: [{ kind: 'avatar', id: 'rayo' }], powerups: { skip: 1 } }, { reason: 'test' });
  services.inventory.addChest(user.id, 'wood', 'test');
  services.activity.recordAnswer({ userId: user.id, questionId: 'alfa-1-001', packId: 'alfa', difficulty: 1, correct: false, ms: 900, streak: 0, mode: 'classic', online: false });
  services.activity.recordGame({ userId: user.id, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 7, total: 10, score: 800, maxStreak: 4 });
  run('INSERT INTO purchases (user_id, kind, item_id, qty, currency, price, created_at) VALUES (?, ?, ?, 1, ?, 100, ?)', user.id, 'pack', 'gamma', 'coins', now);
  run('INSERT OR REPLACE INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, ?, 1, 3, ?)', user.id, 'alfa', now);
  run('INSERT OR REPLACE INTO solo_games (user_id, game_id, mode, state, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)', user.id, 'g-test', 'classic', '{"clave":"secreta"}', now, now, now + 60_000);
  run('INSERT OR IGNORE INTO missions_state (user_id, period, period_key, mission_id) VALUES (?, ?, ?, ?)', user.id, 'daily', day, 'mision-de-prueba');
  run('INSERT OR IGNORE INTO achievements_state (user_id, achievement_id, updated_at) VALUES (?, ?, ?)', user.id, 'logro-de-prueba', now);
  run('INSERT OR IGNORE INTO daily_state (user_id, day) VALUES (?, ?)', user.id, day);
  run('INSERT OR IGNORE INTO leaderboard_weekly (week, user_id, points, updated_at) VALUES (?, ?, 5, ?)', gameWeek(now), user.id, now);
  run('INSERT INTO daily_challenge_scores (day, user_id, score, correct, total, finished_at) VALUES (?, ?, 900, 9, 10, ?)', day, user.id, now);
  run('INSERT INTO friends (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, ?, ?)', Math.min(user.id, friend.id), Math.max(user.id, friend.id), friend.id, 'accepted', now);
  // Alguien a quien ha bloqueado (friend_blocks, migración 100); un tercero para no tocar las filas del amigo.
  const blocked = services.users.create({ username: `Silenciado${user.id}x`, passwordHash: 'x', recoveryHash: 'x', grade: 3, avatar: 'lumi' });
  run('INSERT INTO friend_blocks (user_id, other_id, kind, created_at) VALUES (?, ?, ?, ?)', user.id, blocked.id, 'blocked', now);
  const pack = services.customPacks.create(user.id, { name: 'Paquete que se borrará' });
  services.customPacks.addQuestion(user.id, pack.id, { d: 1, t: 'truefalse', q: 'Esta pregunta desaparecerá.', a: true });

  // Partidas online: una contra el amigo (debe sobrevivir, anonimizada) y otra solo contra bots (debe desaparecer).
  const summary = (players) => JSON.stringify({ ranking: players });
  const match = (hostId, players) => Number(run('INSERT INTO online_matches (mode, host_user_id, difficulty, question_count, player_count, summary, started_at, finished_at) VALUES (?, ?, ?, 7, ?, ?, ?, ?)',
    'private', hostId, '1', players.length, summary(players), now, now).lastInsertRowid);
  const shared = match(user.id, [{ userId: user.id, username: user.username, score: 900 }, { userId: friend.id, username: friend.username, score: 700 }]);
  const alone = match(user.id, [{ userId: user.id, username: user.username, score: 500 }, { userId: null, username: 'Bot 🤖', score: 300 }]);
  const addPlayer = (matchId, userId, place) => run('INSERT INTO online_match_players (match_id, user_id, place) VALUES (?, ?, ?)', matchId, userId, place);
  addPlayer(shared, user.id, 1);
  addPlayer(shared, friend.id, 2);
  addPlayer(alone, user.id, 1);
  // Informes de clase: uno suyo (profe) y otro del amigo en el que aparece como alumno.
  const report = (hostId, players) => Number(run('INSERT INTO class_reports (host_user_id, room_code, report, created_at) VALUES (?, ?, ?, ?)', hostId, 'ABCDE', JSON.stringify({ players, questions: [] }), now).lastInsertRowid);
  const ownReport = report(user.id, [{ userId: null, name: 'Invitado' }]);
  const friendReport = report(friend.id, [{ userId: user.id, name: user.username, correct: 5 }, { userId: null, name: 'Invitada' }]);
  return { pack, shared, alone, ownReport, friendReport };
}

/** Filas de un usuario en cada tabla, leyendo el esquema de forma independiente al código del servidor. */
function rowsPerTable(db, userId, extra = {}) {
  const counts = {};
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((row) => row.name);
  for (const table of tables) {
    const columns = db.pragma(`foreign_key_list("${table}")`).filter((fk) => fk.table === 'users').map((fk) => fk.from);
    if (table === 'users') columns.push('id');
    if (!columns.length) continue;
    counts[table] = db.prepare(`SELECT COUNT(*) AS n FROM "${table}" WHERE ${columns.map((c) => `"${c}" = @id`).join(' OR ')}`).get({ id: userId }).n;
  }
  for (const [table, query] of Object.entries(extra)) counts[table] = db.prepare(query).get().n;
  return counts;
}

test('exportar: todos los datos del usuario en JSON, sin secretos', async (t) => {
  const srv = await start(t);
  const user = await srv.registerUser();
  const friend = await srv.registerUser();
  const adult = await unlock(user.client);
  const { pack } = fillEveryTable(srv, user, friend);

  const res = await user.client.get('/api/adults/export', adult);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /^attachment; filename="trivigalaxia-datos-\d{4}-\d{2}-\d{2}\.json"$/);
  const { body } = res;
  assert.deepEqual([body.format, body.version], ['trivigalaxia-export', 1]);
  assert.deepEqual([body.user.id, body.user.username], [user.id, user.username]);

  // Todas las tablas con datos suyos están en el archivo...
  const expected = Object.entries(rowsPerTable(srv.db, user.id)).filter(([table, n]) => n > 0 && table !== 'users').map(([table]) => table);
  assert.deepEqual(Object.keys(body.tables).sort(), [...expected, 'custom_questions'].sort());
  assert.ok(expected.length >= 22, `tablas con datos: ${expected.length}`);
  assert.deepEqual(body.tables.custom_packs.map((p) => p.id), [pack.id]);
  assert.equal(body.tables.custom_questions[0].q, 'Esta pregunta desaparecerá.');
  assert.deepEqual(body.tables.user_kv.find((row) => row.key === 'test:nota').value, { hola: 'mundo' });
  assert.match(body.tables.game_history[0].finished_at, /^\d{4}-\d{2}-\d{2}T/);
  // ...y solo filas suyas.
  assert.deepEqual(body.tables.online_match_players.map((row) => row.user_id), [user.id, user.id]);
  assert.equal(body.tables.class_reports.every((row) => row.host_user_id === user.id), true);

  // Ningún secreto: ni hashes, ni tokens de sesión, ni las soluciones de la partida en curso.
  const text = res.text;
  for (const secret of ['password_hash', 'recovery_hash', 'adult_pin_hash', 'token_hash', 'scrypt$', 'secreta']) {
    assert.equal(text.includes(secret), false, `la exportación no debe contener «${secret}»`);
  }
  assert.deepEqual(Object.keys(body.tables.solo_games[0]).includes('state'), false);
  assert.equal(text.includes(friend.username), true, 'el amigo solo aparece dentro del resumen de la partida compartida');
  assert.equal(body.tables.friends.length, 1);
});

test('borrar la cuenta: pide la contraseña y lo borra todo, tabla por tabla', async (t) => {
  const srv = await start(t);
  const user = await srv.registerUser();
  const friend = await srv.registerUser();
  const adult = await unlock(user.client);
  const friendAdult = await unlock(friend.client);
  const ids = fillEveryTable(srv, user, friend);
  const friendIds = fillEveryTable(srv, friend, await srv.registerUser());
  const ws = await srv.connectWs({ client: user.client });
  const extra = (packId) => ({ custom_questions: `SELECT COUNT(*) AS n FROM custom_questions WHERE pack_id = ${Number(packId)}` });

  // Antes: el usuario tiene filas en todas las tablas que cuelgan de users.
  const before = rowsPerTable(srv.db, user.id, extra(ids.pack.id));
  const emptyBefore = Object.entries(before).filter(([, n]) => n === 0).map(([table]) => table);
  assert.deepEqual(emptyBefore, [], 'el test debe rellenar todas las tablas con datos de usuario');
  assert.ok(Object.keys(before).length >= 26, `tablas comprobadas: ${Object.keys(before).length}`);
  const friendBefore = rowsPerTable(srv.db, friend.id, extra(friendIds.pack.id));

  // Sin contraseña correcta no se borra nada.
  for (const password of [undefined, '', 'no-es-esta', 12345678]) {
    const res = await user.client.post('/api/adults/delete-account', { password }, adult);
    assert.deepEqual([res.status, res.body.error.code, res.body.error.details.field], [400, 'validation', 'password']);
  }
  assert.deepEqual(errorOf(await user.client.post('/api/adults/delete-account', { password: TEST_PASSWORD }, friendAdult)), [403, 'adult_required', 'invalid']);
  assert.deepEqual(rowsPerTable(srv.db, user.id, extra(ids.pack.id)), before);

  const res = await user.client.post('/api/adults/delete-account', { password: TEST_PASSWORD }, adult);
  assert.deepEqual([res.status, res.body], [200, { ok: true, deleted: true }]);
  assert.equal(user.client.cookies.size, 0, 'la cookie de sesión se borra');

  // Después: cero filas suyas en TODAS las tablas.
  const after = rowsPerTable(srv.db, user.id, extra(ids.pack.id));
  for (const [table, n] of Object.entries(after)) assert.equal(n, 0, `quedan ${n} filas en ${table}`);
  assert.deepEqual(Object.keys(after), Object.keys(before));
  assert.deepEqual(srv.services.accountData.remainingRows(user.id), {});

  // Lo compartido con otras personas se conserva sin su apodo; lo que era solo suyo desaparece.
  const matchIds = srv.db.prepare('SELECT id FROM online_matches ORDER BY id').all().map((row) => row.id);
  assert.equal(matchIds.includes(ids.alone), false, 'la partida solo contra bots se borra');
  assert.equal(matchIds.includes(ids.shared), true, 'la partida con el amigo se conserva para él');
  const shared = srv.db.prepare('SELECT host_user_id AS host, summary FROM online_matches WHERE id = ?').get(ids.shared);
  assert.equal(shared.host, null);
  assert.deepEqual(JSON.parse(shared.summary).ranking, [{ userId: null, username: 'Jugador eliminado', score: 900 }, { userId: friend.id, username: friend.username, score: 700 }]);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM class_reports WHERE id = ?').get(ids.ownReport).n, 0);
  const report = JSON.parse(srv.db.prepare('SELECT report FROM class_reports WHERE id = ?').get(ids.friendReport).report);
  assert.deepEqual(report.players, [{ userId: null, name: 'Jugador eliminado', correct: 5 }, { userId: null, name: 'Invitada' }]);
  const everything = JSON.stringify(srv.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => srv.db.prepare(`SELECT * FROM "${row.name}"`).all()));
  assert.equal(everything.includes(user.username), false, 'su apodo no queda en ninguna parte de la base de datos');

  // La cuenta ya no existe: ni sesión, ni login, ni sesión de adulto, ni WebSocket; el apodo queda libre.
  assert.equal((await user.client.get('/api/me')).status, 401);
  assert.equal((await srv.client().post('/api/auth/login', { username: user.username, password: TEST_PASSWORD })).status, 401);
  assert.deepEqual(await ws.closed, { code: 4002, reason: 'account_deleted' });
  assert.equal((await srv.client().get(`/api/auth/available?username=${user.username}`)).body.available, true);
  assert.throws(() => srv.services.questions.pickQuestions({ userId: user.id, packIds: [ids.pack.packId], count: 1 }), { code: 'not_found' });

  // Al amigo no le falta nada (salvo la amistad con la cuenta borrada).
  const friendAfter = rowsPerTable(srv.db, friend.id, extra(friendIds.pack.id));
  assert.deepEqual(friendAfter, { ...friendBefore, friends: friendBefore.friends - 1 });
  assert.equal((await friend.client.get('/api/adults/overview', friendAdult)).status, 200);
});
