// Contraseña de adultos de la instalación (decisión del dueño, SPEC §4 y §10): una sola para todo el servidor,
// sembrada desde ADULT_PASSWORD, cambiable desde la propia zona y con límites de fallos por cuenta, IP y total.
// Sustituye al PIN (maestro o por cuenta), a la puerta aritmética y al restablecimiento con el código de
// recuperación. Todos los valores de contraseña de estos tests son inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../../server/config.js';
import { ADULT_PASSWORD_KEY, ADULT_PASSWORD_RULES, parseAdultPasswordSetting } from '../../server/auth/adultPassword.js';
import { ADULT_RULES } from '../../server/services/adults.js';
import { REMOVED_ROUTES } from '../../server/routes/adults.js';
import { resetAdultPassword } from '../../tools/reset-adult-password.mjs';
import { startTestServer } from '../helpers.js';

const ADULT = 'luna-cometa-adultos';
const NEW_ADULT = 'otra-clave-de-adultos-9';
const HOUR = 3_600_000;

const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.reason];
const adultHeaders = (adultToken) => ({ headers: { 'x-adult-token': adultToken } });
const fromIp = (ip) => ({ headers: { 'x-forwarded-for': ip } });
const wrongIn = (res) => res.body?.error?.details?.reason === 'wrong_adult_password';

/** Carpeta de datos que sobrevive a los reinicios del servidor dentro de un test. */
function dataDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tg-adultos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Registro que guarda los avisos (para comprobar lo que se escribe en el log). */
function captureLog() {
  const warnings = [];
  const infos = [];
  return { warnings, infos, log: { debug() {}, info: (...a) => infos.push(a.join(' ')), warn: (...a) => warnings.push(a.join(' ')), error() {} } };
}

async function start(t, config = {}) {
  const srv = await startTestServer({ config: { ADULT_PASSWORD: ADULT, ...config } });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors.filter((entry) => /^(adults|accountData)\.js$/.test(entry.file)), []);
  return srv;
}

const stored = (srv) => JSON.parse(srv.db.prepare('SELECT value FROM app_kv WHERE key = ?').get(ADULT_PASSWORD_KEY)?.value ?? 'null');

async function unlock(client, password = ADULT, opts) {
  const res = await client.post('/api/adults/unlock', { password }, opts);
  assert.equal(res.status, 200, res.text);
  return adultHeaders(res.body.adultToken);
}

/** Cuenta las comprobaciones con scrypt que llegan a hacerse. */
function countVerifies(srv) {
  const passwords = srv.ctx.auth.passwords;
  const original = passwords.verify;
  const counter = { n: 0 };
  passwords.verify = (...args) => { counter.n++; return original(...args); };
  return counter;
}

// ───────────────────────── configuración ─────────────────────────

test('ADULT_PASSWORD: de 8 a 64 caracteres; con otro formato el servidor no arranca y no repite el valor', async () => {
  assert.deepEqual([ADULT_PASSWORD_RULES.min, ADULT_PASSWORD_RULES.max], [8, 64]);
  assert.equal(loadConfig({ ADULT_PASSWORD: '' }, {}).ADULT_PASSWORD, '');
  assert.equal(loadConfig({}, {}).ADULT_PASSWORD, '', 'sin variable no hay contraseña');
  assert.equal(loadConfig({}, { ADULT_PASSWORD: 'ocho1234' }).ADULT_PASSWORD, 'ocho1234', 'del entorno, 8 justos');
  assert.equal(loadConfig({}, { ADULT_PASSWORD: 'x'.repeat(64) }).ADULT_PASSWORD.length, 64);
  assert.equal(parseAdultPasswordSetting('  con espacios dentro \n'), 'con espacios dentro', 'los espacios de los extremos (copiar y pegar en un panel) no cuentan');
  for (const bad of ['corta77', '   siete  ', 'y'.repeat(65), 'salto\nde-linea', 'tab\tulador-x']) {
    assert.throws(() => loadConfig({}, { ADULT_PASSWORD: bad }), (err) => {
      assert.match(err.message, /^ADULT_PASSWORD no vale: tiene que tener entre 8 y 64 caracteres/);
      assert.equal(err.message.includes(bad.trim()), false, 'el mensaje no repite el valor (es un secreto)');
      return true;
    }, JSON.stringify(bad));
  }
  await assert.rejects(startTestServer({ config: { ADULT_PASSWORD: 'corta' } }), /ADULT_PASSWORD no vale/);
});

test('ADULT_MASTER_PIN ya no se usa: el servidor arranca igual (aunque tenga cualquier valor) y avisa en el log', async (t) => {
  const { log, warnings } = captureLog();
  const srv = await start(t, { ADULT_MASTER_PIN: '12a4', log });
  assert.equal(srv.config.LEGACY_ADULT_MASTER_PIN, true);
  assert.equal('ADULT_MASTER_PIN' in srv.config, false, 'su valor no se guarda en la configuración');
  const warning = warnings.find((line) => line.includes('ADULT_MASTER_PIN'));
  assert.match(warning, /ya no se usa/);
  assert.match(warning, /ADULT_PASSWORD/);
  assert.equal(warning.includes('12a4'), false);
  const { client } = await srv.registerUser();
  await unlock(client);
  assert.equal(loadConfig({}, { ADULT_MASTER_PIN: '2468' }).LEGACY_ADULT_MASTER_PIN, true);
  assert.equal(loadConfig({}, {}).LEGACY_ADULT_MASTER_PIN, false);
});

// ───────────────────────── siembra y persistencia ─────────────────────────

test('al arrancar con ADULT_PASSWORD se guarda cifrada en app_kv (nunca en claro ni en el log)', async (t) => {
  const { log, infos, warnings } = captureLog();
  const srv = await start(t, { log });
  const saved = stored(srv);
  assert.equal(saved.source, 'env');
  assert.match(saved.hash, /^scrypt\$/);
  assert.equal(JSON.stringify(saved).includes(ADULT), false, 'nunca en claro');
  assert.ok(infos.some((line) => /contraseña de adultos de la instalación guardada a partir de ADULT_PASSWORD/.test(line)));
  assert.equal([...infos, ...warnings].some((line) => line.includes(ADULT)), false, 'el log no lleva la contraseña');
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM app_kv WHERE value LIKE ?").get(`%${ADULT}%`).n, 0);
});

test('la misma contraseña abre la zona desde dos cuentas distintas, cada una con su propio token', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const leo = await srv.registerUser();
  const anaHeaders = await unlock(ana.client);
  const leoHeaders = await unlock(leo.client);
  assert.equal((await ana.client.get('/api/adults/overview', anaHeaders)).body.account.username, ana.username);
  assert.equal((await leo.client.get('/api/adults/overview', leoHeaders)).body.account.username, leo.username);
  assert.deepEqual(errorOf(await leo.client.get('/api/adults/overview', anaHeaders)), [403, 'adult_required', 'invalid'], 'el token de una cuenta no vale en otra');
  assert.deepEqual(errorOf(await ana.client.post('/api/adults/unlock', { password: 'luna-cometa-adulto' })), [400, 'validation', 'wrong_adult_password']);
  assert.deepEqual(errorOf(await ana.client.post('/api/adults/unlock', { password: ADULT.toUpperCase() })), [400, 'validation', 'wrong_adult_password'], 'distingue mayúsculas');
  assert.deepEqual(errorOf(await ana.client.post('/api/adults/unlock', { pin: '2468' })), [400, 'validation', undefined], 'el cuerpo antiguo { pin } no sirve');
});

test('ADULT_PASSWORD no pisa la guardada: el cambio hecho desde la zona sobrevive a los reinicios', async (t) => {
  const DATA_DIR = dataDir(t);
  let srv = await startTestServer({ config: { ADULT_PASSWORD: ADULT, DATA_DIR } });
  const { username } = await srv.registerUser();
  let client = await srv.login(username);
  const headers = await unlock(client);
  const changed = await client.post('/api/adults/adult-password', { currentPassword: ADULT, newPassword: NEW_ADULT }, headers);
  assert.deepEqual(changed.body, { ok: true, sessionsClosed: 0 });
  await srv.close();

  // Misma ADULT_PASSWORD de antes: sigue valiendo la nueva, y el log explica por qué.
  const { log, infos } = captureLog();
  srv = await startTestServer({ config: { ADULT_PASSWORD: ADULT, DATA_DIR, log } });
  t.after(() => srv.close());
  assert.equal(stored(srv).source, 'zone');
  assert.ok(infos.some((line) => /se cambió desde la propia zona y se mantiene esa/.test(line) && /reset-adult-password\.mjs/.test(line)));
  client = await srv.login(username);
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { password: ADULT })), [400, 'validation', 'wrong_adult_password']);
  await unlock(client, NEW_ADULT);
  await srv.close();

  // Sin la variable: sigue valiendo la guardada.
  srv = await startTestServer({ config: { ADULT_PASSWORD: '', DATA_DIR } });
  t.after(() => srv.close());
  client = await srv.login(username);
  assert.equal((await client.get('/api/adults/status')).body.configured, true);
  await unlock(client, NEW_ADULT);
});

test('si nadie la ha cambiado desde la zona, poner otra ADULT_PASSWORD en el panel la cambia al reiniciar', async (t) => {
  const DATA_DIR = dataDir(t);
  let srv = await startTestServer({ config: { ADULT_PASSWORD: ADULT, DATA_DIR } });
  const { username } = await srv.registerUser();
  assert.equal(stored(srv).source, 'env');
  await srv.close();

  const { log, infos } = captureLog();
  srv = await startTestServer({ config: { ADULT_PASSWORD: NEW_ADULT, DATA_DIR, log } });
  t.after(() => srv.close());
  assert.equal(stored(srv).source, 'env');
  assert.ok(infos.some((line) => /ADULT_PASSWORD ha cambiado/.test(line)));
  assert.equal(infos.some((line) => line.includes(NEW_ADULT) || line.includes(ADULT)), false, 'el log no lleva la contraseña');
  const client = await srv.login(username);
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { password: ADULT })), [400, 'validation', 'wrong_adult_password']);
  await unlock(client, NEW_ADULT);
});

test('sin ADULT_PASSWORD ni contraseña guardada: la zona no se puede abrir y lo explica', async (t) => {
  const { log, warnings } = captureLog();
  const srv = await start(t, { ADULT_PASSWORD: '', log });
  assert.ok(warnings.some((line) => /falta ADULT_PASSWORD/.test(line)));
  assert.equal(stored(srv), null);
  const { client } = await srv.registerUser();
  assert.deepEqual((await client.get('/api/adults/status')).body, { configured: false, lockedUntil: null, lockScope: null, unlocked: false, expiresAt: null, expiresInSeconds: 0 });
  const denied = await client.post('/api/adults/unlock', { password: 'cualquier-cosa' });
  assert.deepEqual(errorOf(denied), [409, 'conflict', 'adult_password_missing']);
  assert.match(denied.body.error.message, /Falta configurar la contraseña de adultos en el servidor/);
  assert.deepEqual(errorOf(await client.get('/api/adults/overview')), [403, 'adult_required', 'missing']);
  assert.deepEqual((await srv.client().get('/api/auth/register-options')).body, { teacher: { available: false } });
});

// ───────────────────────── rutas retiradas ─────────────────────────

test('las rutas del PIN, la puerta y el restablecimiento con el código ya no existen (410)', async (t) => {
  const srv = await start(t);
  const { client, recoveryCode } = await srv.registerUser();
  assert.deepEqual(REMOVED_ROUTES, ['/gate', '/gate/answer', '/pin', '/pin/reset', '/pin/change']);
  const bodies = { '/gate/answer': { challengeId: 'x', answer: 1 }, '/pin': { gateToken: 'x'.repeat(43), pin: '5555' }, '/pin/reset': { gateToken: 'x'.repeat(43), recoveryCode, pin: '5555' }, '/pin/change': { currentPin: '2468', pin: '1357' } };
  for (const path of REMOVED_ROUTES) {
    for (const c of [client, srv.client()]) {
      const res = await c.post(`/api/adults${path}`, bodies[path] ?? {});
      assert.deepEqual(errorOf(res), [410, 'gone', 'adult_pin_removed'], `${path}: ${res.text}`);
      assert.match(res.body.error.message, /contraseña de adultos/);
    }
    assert.equal((await client.get(`/api/adults${path}`)).status, 410);
  }
  // Nada de eso ha dejado nada abierto.
  assert.deepEqual(errorOf(await client.get('/api/adults/overview')), [403, 'adult_required', 'missing']);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM users WHERE adult_pin_hash IS NOT NULL').get().n, 0);
  assert.equal(typeof srv.services.adults.createChallenge, 'undefined');
  assert.equal(typeof srv.ctx.auth.setAdultPin, 'undefined');
});

// ───────────────────────── cambiar la contraseña de adultos ─────────────────────────

test('cambiar la contraseña de adultos: sesión de adulto, la actual y la nueva; vale para todos y cierra las demás sesiones', async (t) => {
  const { log, infos } = captureLog();
  const srv = await start(t, { log });
  const ana = await srv.registerUser();
  const leo = await srv.registerUser();
  const anaTab2 = await srv.login(ana.username);
  const mine = await unlock(ana.client);
  const otherTab = await unlock(anaTab2);
  const leoHeaders = await unlock(leo.client);
  const change = (body, opts = mine) => ana.client.post('/api/adults/adult-password', body, opts);
  const fieldOf = (res) => [res.status, res.body?.error?.details?.field];

  assert.deepEqual(errorOf(await ana.client.post('/api/adults/adult-password', { currentPassword: ADULT, newPassword: NEW_ADULT })), [403, 'adult_required', 'missing']);
  assert.deepEqual(fieldOf(await change({ newPassword: NEW_ADULT })), [400, 'currentPassword']);
  assert.deepEqual(fieldOf(await change({ currentPassword: ADULT })), [400, 'newPassword']);
  for (const newPassword of ['corta77', 'z'.repeat(65), 12345678, '        ', 'linea\nnueva-x']) assert.deepEqual(fieldOf(await change({ currentPassword: ADULT, newPassword })), [400, 'newPassword'], JSON.stringify(newPassword));
  assert.deepEqual(fieldOf(await change({ currentPassword: ADULT, newPassword: ` ${ADULT} ` })), [400, 'newPassword'], 'igual que la actual');
  const wrong = await change({ currentPassword: 'no-es-la-actual', newPassword: NEW_ADULT });
  assert.deepEqual([...errorOf(wrong), wrong.body.error.details.field, wrong.body.error.message], [400, 'validation', 'wrong_adult_password', 'currentPassword', 'Esa no es la contraseña de adultos actual.']);
  assert.equal(wrong.body.error.details.attemptsLeft, ADULT_PASSWORD_RULES.accountMaxFails - 1);

  const ok = await change({ currentPassword: ADULT, newPassword: ` ${NEW_ADULT} ` });
  assert.deepEqual(ok.body, { ok: true, sessionsClosed: 2 });
  assert.equal(stored(srv).source, 'zone');
  assert.ok(infos.some((line) => /contraseña de adultos de la instalación cambiada desde la zona \(2 sesiones de adulto cerradas\)/.test(line)));
  assert.equal(infos.some((line) => line.includes(NEW_ADULT)), false);
  assert.equal((await ana.client.get('/api/adults/overview', mine)).status, 200, 'esta sesión sigue abierta');
  assert.deepEqual(errorOf(await anaTab2.get('/api/adults/overview', otherTab)), [403, 'adult_required', 'invalid']);
  assert.deepEqual(errorOf(await leo.client.get('/api/adults/overview', leoHeaders)), [403, 'adult_required', 'invalid']);

  assert.deepEqual(errorOf(await leo.client.post('/api/adults/unlock', { password: ADULT })), [400, 'validation', 'wrong_adult_password']);
  await unlock(leo.client, NEW_ADULT);
  await unlock(anaTab2, NEW_ADULT);
});

test('cambiar la contraseña también cuenta los fallos de la actual (bloqueo de la cuenta)', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const headers = await unlock(client);
  for (let i = 1; i < ADULT_PASSWORD_RULES.accountMaxFails; i++) {
    assert.deepEqual(errorOf(await client.post('/api/adults/adult-password', { currentPassword: 'mala-clave-0', newPassword: NEW_ADULT }, headers)), [400, 'validation', 'wrong_adult_password']);
  }
  const locked = await client.post('/api/adults/adult-password', { currentPassword: 'mala-clave-0', newPassword: NEW_ADULT }, headers);
  assert.deepEqual([...errorOf(locked), locked.body.error.details.scope, locked.body.error.details.field], [429, 'rate_limited', 'adult_password_locked', 'account', 'currentPassword']);
  assert.deepEqual(errorOf(await client.post('/api/adults/adult-password', { currentPassword: ADULT, newPassword: NEW_ADULT }, headers)), [429, 'rate_limited', 'adult_password_locked']);
  assert.equal(stored(srv).source, 'env', 'no ha cambiado');
});

// ───────────────────────── fuerza bruta ─────────────────────────

test('bloqueo por cuenta: 5 fallos seguidos la bloquean 15 minutos (el doble si se repite); acertar pone el contador a cero', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const other = await srv.registerUser();
  const tryIt = (password) => client.post('/api/adults/unlock', { password });
  for (const left of [4, 3]) assert.equal((await tryIt('mala-clave-1')).body.error.details.attemptsLeft, left);
  await unlock(client);
  for (const left of [4, 3, 2, 1]) assert.equal((await tryIt('mala-clave-1')).body.error.details.attemptsLeft, left);
  const fifth = await tryIt('mala-clave-1');
  assert.deepEqual([...errorOf(fifth), fifth.body.error.details.scope, fifth.body.error.details.retryAfterSeconds], [429, 'rate_limited', 'adult_password_locked', 'account', 900]);
  assert.equal(fifth.headers.get('retry-after'), '900');
  assert.deepEqual(errorOf(await tryIt(ADULT)), [429, 'rate_limited', 'adult_password_locked'], 'mientras dura, ni la buena');
  const lockedStatus = (await client.get('/api/adults/status')).body;
  assert.deepEqual([lockedStatus.lockedUntil, lockedStatus.lockScope], [fifth.body.error.details.lockedUntil, 'account']);
  assert.equal((await other.client.get('/api/adults/status')).body.lockScope, null);
  await unlock(other.client);
  // Se guarda en la base: sobrevive a un reinicio (aquí, a releer el estado).
  assert.ok(srv.services.users.getData((await client.get('/api/me')).body.user.id, 'adults:password-fails', null).lockedUntil > srv.ctx.now());
  // Pasado el bloqueo vuelve a haber 5 intentos (una hora después, para que tampoco cuente el límite por IP).
  srv.advanceTime(HOUR);
  for (let i = 0; i < 4; i++) await tryIt('mala-clave-2');
  assert.equal((await tryIt('mala-clave-2')).body.error.details.retryAfterSeconds, 1800, 'el segundo bloqueo seguido dura el doble');
  srv.advanceTime(2 * ADULT_PASSWORD_RULES.accountLockMs + 1000);
  await unlock(client);
});

test('límite por IP: 10 contraseñas equivocadas por hora desde una IP, aunque sea en cuentas distintas', async (t) => {
  const srv = await start(t, { TRUST_PROXY: true });
  const players = await Promise.all([1, 2, 3].map(() => srv.registerUser()));
  const ip = fromIp('203.0.113.7');
  let n = 0;
  for (const { client } of players) {
    for (let i = 0; i < 4 && n < ADULT_PASSWORD_RULES.ipMaxFails - 1; i++, n++) {
      const res = await client.post('/api/adults/unlock', { password: 'mala-clave-ip' }, ip);
      assert.ok(wrongIn(res), res.text);
      assert.ok(res.body.error.details.attemptsLeft <= ADULT_PASSWORD_RULES.ipMaxFails - n - 1);
    }
  }
  await unlock(players[2].client, ADULT, ip);   // acertar no gasta intentos
  const tenth = await players[2].client.post('/api/adults/unlock', { password: 'mala-clave-ip' }, ip);
  assert.deepEqual([...errorOf(tenth), tenth.body.error.details.scope], [429, 'rate_limited', 'adult_password_locked', 'ip']);
  assert.ok(tenth.headers.get('retry-after'));
  const blocked = await players[2].client.post('/api/adults/unlock', { password: ADULT }, ip);
  assert.deepEqual([...errorOf(blocked), blocked.body.error.details.scope], [429, 'rate_limited', 'adult_password_locked', 'ip'], 'ni la buena desde esa IP');
  // Una cuenta que no ha fallado nada, detrás de esa IP: el estado dice que el bloqueo es de la conexión.
  const bystander = await srv.registerUser();
  assert.equal((await bystander.client.get('/api/adults/status', ip)).body.lockScope, 'ip');
  await unlock(players[2].client, ADULT, fromIp('198.51.100.4'));
  const elsewhere = (await players[2].client.get('/api/adults/status', fromIp('198.51.100.4'))).body;
  assert.deepEqual([elsewhere.lockedUntil, elsewhere.lockScope], [null, null]);
  srv.advanceTime(ADULT_PASSWORD_RULES.ipWindowMs + 1000);
  await unlock(players[1].client, ADULT, ip);
});

test('ráfaga en paralelo desde una IP: solo se llegan a comprobar 10 contraseñas', async (t) => {
  const srv = await start(t, { TRUST_PROXY: true });
  const players = await Promise.all([1, 2, 3].map(() => srv.registerUser()));
  const verifies = countVerifies(srv);
  const ip = fromIp('203.0.113.9');
  const burst = await Promise.all(players.flatMap(({ client }) => Array.from({ length: 8 }, () => client.post('/api/adults/unlock', { password: 'mala-clave-rafaga' }, ip))));
  assert.equal(verifies.n, ADULT_PASSWORD_RULES.ipMaxFails);
  assert.equal(burst.every((res) => res.status === 400 || res.status === 429), true);
  assert.ok(burst.filter((res) => res.status === 400).length < ADULT_PASSWORD_RULES.ipMaxFails);
  const after = await players[0].client.post('/api/adults/unlock', { password: ADULT }, ip);
  assert.deepEqual([...errorOf(after), after.body.error.details.scope], [429, 'rate_limited', 'adult_password_locked', 'ip']);
});

test('ráfaga en paralelo desde una cuenta: solo 5 comprobaciones antes del bloqueo', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const verifies = countVerifies(srv);
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) => client.post('/api/adults/unlock', { password: `mala-clave-${i}` })));
  assert.equal(verifies.n, ADULT_PASSWORD_RULES.accountMaxFails);
  assert.equal(results.filter(wrongIn).length, ADULT_PASSWORD_RULES.accountMaxFails - 1);
  assert.equal(results.filter((res) => res.status === 429).length, 20 - ADULT_PASSWORD_RULES.accountMaxFails + 1);
});

test('límite global: 30 fallos en una hora ponen en pausa la entrada para todos, con aviso en el log (también en ráfaga)', async (t) => {
  const { log, warnings } = captureLog();
  const srv = await start(t, { TRUST_PROXY: true, log });
  const players = await Promise.all(Array.from({ length: 8 }, () => srv.registerUser()));
  const verifies = countVerifies(srv);
  // 8 cuentas × 5 IP: ningún límite por cuenta (4) ni por IP (7) se alcanza antes que el global.
  const burst = await Promise.all(players.flatMap(({ client }, p) => Array.from({ length: 4 }, (_, i) =>
    client.post('/api/adults/unlock', { password: 'mala-clave-global' }, fromIp(`192.0.2.${(p * 4 + i) % 5 + 1}`)))));
  assert.equal(verifies.n, ADULT_PASSWORD_RULES.globalMaxFails, 'la ráfaga no se salta el tope');
  assert.equal(burst.every((res) => res.status === 400 || res.status === 429), true);
  assert.ok(burst.filter((res) => res.body?.error?.details?.scope === 'global').length >= burst.length - ADULT_PASSWORD_RULES.globalMaxFails + 1);
  assert.equal(warnings.filter((line) => /contraseñas de adultos equivocadas/.test(line) && /en pausa para todos menos las cuentas de profe/.test(line)).length, 1);
  assert.equal(warnings.some((line) => line.includes('mala-clave') || line.includes(ADULT)), false, 'el aviso no lleva contraseñas');

  // Desde una IP nueva y con la buena, tampoco: está en pausa para todos (y no se puede crear una cuenta de profe).
  const fresh = await srv.registerUser();
  const paused = await fresh.client.post('/api/adults/unlock', { password: ADULT }, fromIp('198.51.100.200'));
  assert.deepEqual([...errorOf(paused), paused.body.error.details.scope], [429, 'rate_limited', 'adult_password_locked', 'global']);
  assert.ok(paused.body.error.details.retryAfterSeconds <= ADULT_PASSWORD_RULES.globalBlockMs / 1000);
  const teacher = await srv.client(fromIp('198.51.100.201')).post('/api/auth/register', { username: 'ProfePausa', password: 'secreto123', grade: 3, teacher: true, adultPassword: ADULT });
  assert.deepEqual([...errorOf(teacher), teacher.body.error.details.field], [429, 'rate_limited', 'adult_password_locked', 'adultPassword']);
  const pausedStatus = (await fresh.client.get('/api/adults/status', fromIp('198.51.100.200'))).body;
  assert.deepEqual([Boolean(pausedStatus.lockedUntil), pausedStatus.lockScope], [true, 'global']);
  srv.advanceTime(ADULT_PASSWORD_RULES.globalBlockMs + 1000);
  await unlock(fresh.client, ADULT, fromIp('198.51.100.200'));
});

// ───────────────────────── las cuentas de profe solo tienen su propio límite (docs/AULA.md §2) ─────────────────────────

const scopeOf = (res) => res.body?.error?.details?.scope;
const lockOf = async (client, opts) => { const { lockedUntil, lockScope } = (await client.get('/api/adults/status', opts)).body; return [Boolean(lockedUntil), lockScope]; };
const tryUnlock = (client, password, ip) => client.post('/api/adults/unlock', { password }, ip);

async function teacherOf(srv) {
  const player = await srv.registerUser();
  srv.services.users.setTeacher(player.id, true);
  return player;
}

/** Agota el límite de una IP con cuentas de alumno. */
async function exhaustIp(srv, ip) {
  const kids = await Promise.all([1, 2, 3].map(() => srv.registerUser()));
  for (let i = 0; i < ADULT_PASSWORD_RULES.ipMaxFails; i++) await tryUnlock(kids[i % 3].client, 'mala-clave-nino', ip);
  assert.deepEqual(await lockOf(kids[0].client, ip), [true, 'ip']);
  return kids;
}

/** Empieza la pausa global con cuentas de alumno repartidas en varias IP. */
async function pauseAll(srv) {
  const kids = await Promise.all(Array.from({ length: 8 }, () => srv.registerUser()));
  await Promise.all(kids.flatMap(({ client }, k) => Array.from({ length: 4 }, (_, i) => tryUnlock(client, 'mala-clave-nino', fromIp(`192.0.2.${(k * 4 + i) % 5 + 1}`)))));
  assert.deepEqual(await lockOf(kids[0].client, fromIp('198.51.100.9')), [true, 'global']);
  return kids;
}

test('cuenta de profe: ni el límite de la conexión ni una pausa ya empezada la dejan fuera, y a los demás se les dice', async (t) => {
  const srv = await start(t, { TRUST_PROXY: true });
  const school = fromIp('203.0.113.50');
  const teacher = await teacherOf(srv);
  const [kid] = await exhaustIp(srv, school);
  const blocked = await tryUnlock(kid.client, ADULT, school);
  assert.deepEqual([...errorOf(blocked), scopeOf(blocked)], [429, 'rate_limited', 'adult_password_locked', 'ip']);
  assert.match(blocked.body.error.message, /Con una cuenta de profe se puede entrar sin esperar\.$/);
  assert.deepEqual(await lockOf(teacher.client, school), [false, null], 'la pantalla no le enseña una espera que no es suya');
  const headers = await unlock(teacher.client, ADULT, school);
  assert.equal((await teacher.client.get('/api/adults/overview', { headers: { ...headers.headers, ...school.headers } })).body.session.lockedUntil, null);

  await pauseAll(srv);
  const paused = await tryUnlock(kid.client, ADULT, fromIp('198.51.100.8'));
  assert.equal(scopeOf(paused), 'global');
  assert.match(paused.body.error.message, /Con una cuenta de profe se puede entrar sin esperar\.$/);
  assert.deepEqual(await lockOf(teacher.client, school), [false, null]);
  const again = await unlock(teacher.client, ADULT, school);
  // Cambiar la contraseña pasa por la misma comprobación. Y que un profe acierte no les quita la espera a los demás.
  const changed = await teacher.client.post('/api/adults/adult-password', { currentPassword: ADULT, newPassword: NEW_ADULT }, { headers: { ...again.headers, ...school.headers } });
  assert.equal(changed.status, 200, changed.text);
  assert.equal(scopeOf(await tryUnlock(kid.client, NEW_ADULT, fromIp('198.51.100.8'))), 'global');
});

test('cuenta de profe: sus fallos no suman a los demás, y sus aciertos tampoco les restan', async (t) => {
  const { log, warnings } = captureLog();
  const srv = await start(t, { TRUST_PROXY: true, log });
  const ip = fromIp('203.0.113.51');
  const kid = await srv.registerUser();
  const teachers = await Promise.all(Array.from({ length: 8 }, () => teacherOf(srv)));
  for (const { client } of teachers) {
    for (const left of [4, 3, 2, 1]) assert.equal((await tryUnlock(client, 'mala-clave-profe', ip)).body.error.details.attemptsLeft, left, 'solo cuenta lo que queda en su cuenta');
  }
  // 32 fallos de profes: más que el tope de la conexión y que el total. El alumno no ha gastado nada.
  assert.deepEqual(await lockOf(kid.client, ip), [false, null]);
  assert.equal((await tryUnlock(kid.client, 'mala-clave-nino', ip)).body.error.details.attemptsLeft, 4);
  assert.deepEqual(warnings.filter((line) => /equivocadas/.test(line)), []);
  // Un profe que acierta no devuelve intentos a la conexión.
  const others = await Promise.all([1, 2].map(() => srv.registerUser()));
  for (let i = 0; i < ADULT_PASSWORD_RULES.ipMaxFails - 2; i++) await tryUnlock(others[i % 2].client, 'mala-clave-nino', ip);
  for (let i = 0; i < 4; i++) await unlock(teachers[0].client, ADULT, ip);
  assert.equal(scopeOf(await tryUnlock(kid.client, 'mala-clave-nino', ip)), 'ip', 'es el fallo número 10 de esa conexión');
  assert.equal(warnings.filter((line) => /desde una misma conexión/.test(line)).length, 1);
});

test('cuenta de profe: su propio límite no cambia, ni en ráfaga (5 fallos, 15 minutos, el doble si se repite) y avisa en el log', async (t) => {
  const { log, warnings } = captureLog();
  const srv = await start(t, { log });
  const { client, user } = await teacherOf(srv);
  const verifies = countVerifies(srv);
  const burst = await Promise.all(Array.from({ length: 25 }, (_, i) => tryUnlock(client, `mala-clave-${i}`)));
  assert.equal(verifies.n, ADULT_PASSWORD_RULES.accountMaxFails, 'la ráfaga no se salta el límite');
  assert.ok(burst.filter((res) => res.status === 429).every((res) => scopeOf(res) === 'account'));
  assert.deepEqual(await lockOf(client), [true, 'account']);
  assert.equal(scopeOf(await tryUnlock(client, ADULT)), 'account', 'mientras dura, ni la buena');
  const lines = warnings.filter((line) => /desde una cuenta de profe/.test(line));
  assert.equal(lines.length, 1, 'un aviso por bloqueo');
  assert.equal([user.username, 'mala-clave', ADULT].some((text) => lines[0].includes(text)), false, 'ni de quién es ni qué ha escrito');
  srv.advanceTime(ADULT_PASSWORD_RULES.accountLockMs + 1000);
  for (let i = 0; i < 4; i++) await tryUnlock(client, 'mala-clave-2');
  assert.equal((await tryUnlock(client, 'mala-clave-2')).body.error.details.retryAfterSeconds, 1800);
  assert.equal(warnings.filter((line) => /desde una cuenta de profe/.test(line)).length, 2);
});

test('una cuenta que deja de ser de profe pierde la ventaja al momento y conserva sus fallos', async (t) => {
  const srv = await start(t, { TRUST_PROXY: true });
  const school = fromIp('203.0.113.52');
  await exhaustIp(srv, school);
  const former = await teacherOf(srv);
  const headers = await unlock(former.client, ADULT, school);
  for (let i = 0; i < 3; i++) assert.ok(wrongIn(await tryUnlock(former.client, 'mala-clave-ex', school)));
  assert.equal((await former.client.patch('/api/adults/teacher', { enabled: false }, headers)).body.teacher.enabled, false);
  // Con la misma sesión abierta: ya es una cuenta más, en la pantalla y al probar.
  assert.deepEqual(await lockOf(former.client, school), [true, 'ip']);
  const verifies = countVerifies(srv);
  assert.equal(scopeOf(await tryUnlock(former.client, 'mala-clave-ex', school)), 'ip');
  const change = await former.client.post('/api/adults/adult-password', { currentPassword: 'mala-clave-ex', newPassword: NEW_ADULT }, { headers: { ...headers.headers, ...school.headers } });
  assert.equal(scopeOf(change), 'ip', 'tampoco sirve probar desde «Cambiar la contraseña de adultos»');
  assert.equal(verifies.n, 0);
  // Desde otra conexión le quedan los 2 intentos que tenía, y vuelven a sumar en la conexión.
  const home = fromIp('198.51.100.52');
  assert.equal((await tryUnlock(former.client, 'mala-clave-ex', home)).body.error.details.attemptsLeft, 1);
  assert.equal(scopeOf(await tryUnlock(former.client, 'mala-clave-ex', home)), 'account');
  // Apagar y encender «cuenta de profe» no borra el bloqueo.
  srv.services.users.setTeacher(former.id, true);
  assert.deepEqual(await lockOf(former.client, home), [true, 'account']);
  assert.equal(scopeOf(await tryUnlock(former.client, ADULT, home)), 'account');
});

test('un niño no tiene más intentos que antes: ni registrándose como profe con una sesión de profe abierta, ni con datos inventados', async (t) => {
  const srv = await start(t, { TRUST_PROXY: true });
  const school = fromIp('203.0.113.53');
  const teacher = await teacherOf(srv);
  const verifies = countVerifies(srv);
  const register = (client, i) => client.post('/api/auth/register', { username: `ProfeFalso${'abcdefghijklmno'[i]}`, password: 'secreto123', grade: 3, teacher: true, isTeacher: true, userId: teacher.id, adultPassword: 'mala-clave-reg' }, school);
  // El registro no mira de quién es la sesión: siempre cuenta en la conexión y en el total.
  await Promise.all(Array.from({ length: 15 }, (_, i) => register(teacher.client, i)));
  assert.equal(verifies.n, ADULT_PASSWORD_RULES.ipMaxFails);
  const kid = await srv.registerUser();
  for (const extra of [{ isTeacher: true }, { teacher: true }, { userId: teacher.id }]) {
    assert.equal(scopeOf(await kid.client.post('/api/adults/unlock', { password: 'mala-clave-nino', ...extra }, school)), 'ip');
  }
  assert.equal(verifies.n, ADULT_PASSWORD_RULES.ipMaxFails);
  const blocked = await register(srv.client(), 14);
  assert.match(blocked.body.error.message, /Con una cuenta de profe se puede entrar sin esperar\.$/);
  await unlock(teacher.client, ADULT, school);
});

// ───────────────────────── rescate ─────────────────────────

test('tools/reset-adult-password.mjs vuelve a poner la de ADULT_PASSWORD con el servidor encendido', async (t) => {
  const DATA_DIR = dataDir(t);
  const srv = await startTestServer({ config: { ADULT_PASSWORD: ADULT, DATA_DIR } });
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  const other = await srv.registerUser();
  const headers = await unlock(client);
  assert.equal((await client.post('/api/adults/adult-password', { currentPassword: ADULT, newPassword: NEW_ADULT }, headers)).status, 200);
  for (let i = 0; i < ADULT_PASSWORD_RULES.accountMaxFails; i++) await other.client.post('/api/adults/unlock', { password: 'mala-clave-3' });
  assert.deepEqual(errorOf(await other.client.post('/api/adults/unlock', { password: NEW_ADULT })), [429, 'rate_limited', 'adult_password_locked']);

  await assert.rejects(resetAdultPassword({ dataDir: DATA_DIR, password: '', scryptCost: 1024 }), /falta la variable ADULT_PASSWORD/);
  await assert.rejects(resetAdultPassword({ dataDir: DATA_DIR, password: 'corta', scryptCost: 1024 }), (err) => /entre 8 y 64/.test(err.message) && !err.message.includes('corta'));
  await assert.rejects(resetAdultPassword({ dataDir: join(DATA_DIR, 'no-existe'), password: ADULT, scryptCost: 1024 }), /no existe la base de datos/);
  const result = await resetAdultPassword({ dataDir: DATA_DIR, password: ADULT, scryptCost: 1024 });
  assert.deepEqual(result, { replaced: true, accountLocksCleared: 1 });
  assert.equal(stored(srv).source, 'tool');

  // Sin reiniciar: vale la de la variable, deja de valer la olvidada y el bloqueo de la cuenta se ha quitado.
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { password: NEW_ADULT })), [400, 'validation', 'wrong_adult_password']);
  await unlock(client, ADULT);
  await unlock(other.client, ADULT);
});

test('la herramienta de rescate toma la contraseña de la variable, nunca de los argumentos', async () => {
  const { spawnSync } = await import('node:child_process');
  const script = new URL('../../tools/reset-adult-password.mjs', import.meta.url).pathname;
  const run = spawnSync(process.execPath, [script, 'una-contraseña-en-el-comando'], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /no se escribe en el comando/);
  assert.equal(`${run.stdout}${run.stderr}`.includes('una-contraseña-en-el-comando'), false);
});

// ───────────────────────── sesión ─────────────────────────

test('la sesión de adulto caduca a los 10 minutos y se vuelve a abrir con la contraseña', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const headers = await unlock(client);
  srv.advanceTime(ADULT_RULES.sessionMs + 1000);
  assert.deepEqual(errorOf(await client.get('/api/adults/overview', headers)), [403, 'adult_required', 'expired']);
  srv.advanceTime(HOUR);
  await unlock(client);
});

// ───────────────────────── despliegue (repositorio público) ─────────────────────────

test('los archivos de despliegue piden ADULT_PASSWORD como secreto, sin valor, y ya no ADULT_MASTER_PIN', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  const render = read('render.yaml');
  assert.match(render, /- key: ADULT_PASSWORD\n\s+sync: false/);
  assert.doesNotMatch(render, /key: ADULT_MASTER_PIN/);
  assert.match(read('.env.example'), /^ADULT_PASSWORD=$/m);
  assert.doesNotMatch(read('.env.example'), /^ADULT_MASTER_PIN=/m);
  assert.match(read('docker-compose.yml'), /ADULT_PASSWORD: "\$\{ADULT_PASSWORD:-\}"/);
  assert.doesNotMatch(read('docker-compose.yml'), /ADULT_MASTER_PIN:/);
  assert.doesNotMatch(read('fly.toml'), /^\s*ADULT_(PASSWORD|MASTER_PIN)\s*=/m, 'fly.toml no lleva el valor');
  const deploy = read('docs/DEPLOY.md');
  assert.match(deploy, /Environment.{0,10}Add Environment Variable/);
  assert.match(deploy, /borrar `ADULT_MASTER_PIN`/);
});

test('actualizar un servidor con datos del sistema del PIN: la migración lo limpia y se entra con ADULT_PASSWORD', async (t) => {
  const DATA_DIR = dataDir(t);
  let srv = await startTestServer({ config: { DATA_DIR, ADULT_PASSWORD: '' } });
  const kid = await srv.registerUser({ username: 'NinaAntigua' });
  // Estado «de antes»: PIN maestro guardado, un PIN por cuenta con su contador y la migración 420 sin aplicar.
  srv.db.prepare("INSERT INTO app_kv (key, value, updated_at) VALUES ('adults:master-pin', '{\"hash\":\"scrypt$x\",\"source\":\"env\",\"updatedAt\":1}', 1)").run();
  srv.db.prepare("UPDATE users SET adult_pin_hash = 'scrypt$pin' WHERE id = ?").run(kid.id);
  srv.db.prepare("INSERT INTO user_kv (user_id, key, value, updated_at) VALUES (?, 'adults:pin', '{\"fails\":2}', 1)").run(kid.id);
  srv.db.prepare("DELETE FROM schema_migrations WHERE name = '420_adult_password'").run();
  await srv.close();

  const { log, warnings } = captureLog();
  srv = await startTestServer({ config: { DATA_DIR, ADULT_PASSWORD: ADULT, ADULT_MASTER_PIN: '2468', log } });
  t.after(() => srv.close());
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM app_kv WHERE key = 'adults:master-pin'").get().n, 0);
  assert.equal(srv.db.prepare('SELECT adult_pin_hash FROM users WHERE id = ?').get(kid.id).adult_pin_hash, null);
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM user_kv WHERE key = 'adults:pin'").get().n, 0);
  assert.ok(warnings.some((line) => /ADULT_MASTER_PIN ya no se usa/.test(line)));
  const client = await srv.login('NinaAntigua');
  assert.equal((await client.get('/api/me')).body.user.username, 'NinaAntigua', 'la cuenta y su progreso siguen ahí');
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { password: '2468' })), [400, 'validation', 'wrong_adult_password'], 'el PIN antiguo no abre nada');
  await unlock(client);
});
