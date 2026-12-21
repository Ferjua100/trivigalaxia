// Zona de adultos en MODO MAESTRO (decisión del dueño, SPEC §10): un único PIN de adultos para toda la
// instalación, sembrado desde ADULT_MASTER_PIN y cambiable desde la propia zona. Los valores de PIN de
// estos tests son de prueba: el de verdad lo pone el dueño en la configuración del servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, parseAdultMasterPin } from '../../server/config.js';
import { ADULT_RULES, MASTER_PIN_KEY } from '../../server/services/adults.js';
import { resetAdultPin } from '../../tools/reset-adult-pin.mjs';
import { startTestServer } from '../helpers.js';

const MASTER = '2468';
const NEW_MASTER = '1357';
const HOUR = 3_600_000;

const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.reason];
const adultHeaders = (adultToken) => ({ headers: { 'x-adult-token': adultToken } });
const fromIp = (ip) => ({ headers: { 'x-forwarded-for': ip } });

/** Carpeta de datos que sobrevive a los reinicios del servidor dentro de un test. */
function dataDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tg-maestro-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Registro que guarda los avisos (para comprobar el aviso del límite global). */
function captureLog() {
  const warnings = [];
  const infos = [];
  return { warnings, infos, log: { debug() {}, info: (...a) => infos.push(a.join(' ')), warn: (...a) => warnings.push(a.join(' ')), error() {} } };
}

async function start(t, config = {}) {
  const srv = await startTestServer({ config: { ADULT_MASTER_PIN: MASTER, ...config } });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors.filter((entry) => /^adults\.js$/.test(entry.file)), []);
  return srv;
}

const storedMaster = (srv) => JSON.parse(srv.db.prepare('SELECT value FROM app_kv WHERE key = ?').get(MASTER_PIN_KEY)?.value ?? 'null');

async function unlock(client, pin = MASTER, opts) {
  const res = await client.post('/api/adults/unlock', { pin }, opts);
  assert.equal(res.status, 200, res.text);
  return adultHeaders(res.body.adultToken);
}

/** Cuenta las comprobaciones de PIN (scrypt) que llegan a hacerse. */
function countVerifies(srv) {
  const passwords = srv.ctx.auth.passwords;
  const original = passwords.verify;
  const counter = { n: 0 };
  passwords.verify = (...args) => { counter.n++; return original(...args); };
  return counter;
}

// ───────────────────────── configuración ─────────────────────────

test('ADULT_MASTER_PIN: exactamente 4 cifras; con otro formato el servidor no arranca y no repite el valor', async () => {
  assert.equal(ADULT_RULES.pinLength, 4);
  assert.equal(loadConfig({ ADULT_MASTER_PIN: '' }, {}).ADULT_MASTER_PIN, '');
  assert.equal(loadConfig({}, {}).ADULT_MASTER_PIN, '', 'sin variable no hay PIN maestro');
  assert.equal(loadConfig({}, { ADULT_MASTER_PIN: '0042' }).ADULT_MASTER_PIN, '0042', 'del entorno, con ceros delante');
  assert.equal(parseAdultMasterPin(' 9081 \n'), '9081', 'espacios alrededor (copiar y pegar en un panel) no cuentan');
  for (const bad of ['123', '12345', '12a4', '12 34', '-123', '1.23', '٣٤٥٦', 'abcd', '０１２３']) {
    assert.throws(() => loadConfig({}, { ADULT_MASTER_PIN: bad }), (err) => {
      assert.match(err.message, /^ADULT_MASTER_PIN tiene que ser exactamente 4 cifras/);
      assert.equal(err.message.includes(bad.trim()), false, 'el mensaje no repite el valor (es un secreto)');
      return true;
    }, bad);
  }
  await assert.rejects(startTestServer({ config: { ADULT_MASTER_PIN: '12a4' } }), /ADULT_MASTER_PIN/);
});

// ───────────────────────── siembra y persistencia ─────────────────────────

test('al arrancar con ADULT_MASTER_PIN se guarda cifrado en app_kv y la zona pasa a modo maestro', async (t) => {
  const { log, infos } = captureLog();
  const srv = await start(t, { log });
  const stored = storedMaster(srv);
  assert.equal(stored.source, 'env');
  assert.match(stored.hash, /^scrypt\$/);
  assert.equal(JSON.stringify(stored).includes(MASTER), false, 'nunca en claro');
  assert.ok(infos.some((line) => /PIN de adultos de la instalación guardado a partir de ADULT_MASTER_PIN/.test(line)));
  assert.equal(infos.some((line) => line.includes(MASTER)), false, 'el log no lleva el PIN');

  const { client } = await srv.registerUser();
  assert.deepEqual((await client.get('/api/adults/status')).body,
    { pinMode: 'master', hasPin: true, pinLockedUntil: null, pinLockScope: null, pinResetAt: null, unlocked: false, expiresAt: null, expiresInSeconds: 0 });
  const headers = await unlock(client);
  const status = (await client.get('/api/adults/status', headers)).body;
  assert.deepEqual([status.pinMode, status.unlocked, status.expiresInSeconds], ['master', true, ADULT_RULES.sessionMs / 1000]);
  assert.equal((await client.get('/api/adults/overview', headers)).body.session.pinMode, 'master');
});

test('el PIN maestro abre la zona de dos cuentas distintas, cada una con su propio token', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const leo = await srv.registerUser();
  const anaHeaders = await unlock(ana.client);
  const leoHeaders = await unlock(leo.client);
  assert.equal((await ana.client.get('/api/adults/overview', anaHeaders)).body.account.username, ana.username);
  assert.equal((await leo.client.get('/api/adults/overview', leoHeaders)).body.account.username, leo.username);
  assert.deepEqual(errorOf(await leo.client.get('/api/adults/overview', anaHeaders)), [403, 'adult_required', 'invalid'], 'el token de una cuenta no vale en otra');
  assert.deepEqual(errorOf(await ana.client.post('/api/adults/unlock', { pin: '9999' })), [400, 'validation', 'wrong_pin']);
  assert.deepEqual(errorOf(await ana.client.post('/api/adults/unlock', { pin: '24680' })), [400, 'validation', undefined]);
});

test('ADULT_MASTER_PIN no pisa el PIN guardado: el cambio hecho desde la zona sobrevive a los reinicios', async (t) => {
  const DATA_DIR = dataDir(t);
  let srv = await startTestServer({ config: { ADULT_MASTER_PIN: MASTER, DATA_DIR } });
  const { username } = await srv.registerUser();
  let client = await srv.login(username);
  const headers = await unlock(client);
  const changed = await client.post('/api/adults/pin/change', { currentPin: MASTER, pin: NEW_MASTER }, headers);
  assert.deepEqual(changed.body, { ok: true, pinMode: 'master', sessionsClosed: 0 });
  await srv.close();

  // Mismo ADULT_MASTER_PIN de antes: sigue valiendo el nuevo, y el log explica por qué.
  const { log, infos } = captureLog();
  srv = await startTestServer({ config: { ADULT_MASTER_PIN: MASTER, DATA_DIR, log } });
  t.after(() => srv.close());
  assert.equal(storedMaster(srv).source, 'zone');
  assert.ok(infos.some((line) => /se cambió desde la propia zona y se mantiene/.test(line)));
  client = await srv.login(username);
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: MASTER })), [400, 'validation', 'wrong_pin']);
  await unlock(client, NEW_MASTER);
  await srv.close();

  // Sin la variable: sigue en modo maestro con el PIN guardado.
  srv = await startTestServer({ config: { DATA_DIR } });
  t.after(() => srv.close());
  client = await srv.login(username);
  assert.equal((await client.get('/api/adults/status')).body.pinMode, 'master');
  await unlock(client, NEW_MASTER);
});

test('en modo maestro el PIN propio de una cuenta se ignora', async (t) => {
  const DATA_DIR = dataDir(t);
  let srv = await startTestServer({ config: { DATA_DIR } });
  const { username } = await srv.registerUser();
  let client = await srv.login(username);
  const challenge = (await client.post('/api/adults/gate')).body;
  const gate = await client.post('/api/adults/gate/answer', { challengeId: challenge.challengeId, answer: challenge.a * challenge.b });
  assert.equal((await client.post('/api/adults/pin', { gateToken: gate.body.gateToken, pin: '4821' })).status, 200);
  await srv.close();

  srv = await startTestServer({ config: { DATA_DIR, ADULT_MASTER_PIN: MASTER } });
  t.after(() => srv.close());
  client = await srv.login(username);
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: '4821' })), [400, 'validation', 'wrong_pin']);
  await unlock(client, MASTER);
});

// ───────────────────────── lo que queda desactivado ─────────────────────────

test('en modo maestro no hay puerta, ni creación de PIN, ni restablecimiento con el código de recuperación', async (t) => {
  const srv = await start(t);
  const { client, recoveryCode } = await srv.registerUser();
  const denied = [
    await client.post('/api/adults/gate'),
    await client.post('/api/adults/gate/answer', { challengeId: 'x', answer: 1 }),
    await client.post('/api/adults/gate/answer', {}),
    await client.post('/api/adults/pin', { gateToken: 'x'.repeat(43), pin: '5555' }),
    await client.post('/api/adults/pin/reset', { gateToken: 'x'.repeat(43), recoveryCode, pin: '5555' }),
    await client.post('/api/adults/pin/reset', {}),
  ];
  for (const res of denied) {
    assert.deepEqual(errorOf(res), [403, 'forbidden', 'master_pin_mode'], res.text);
    assert.match(res.body.error.message, /PIN de adultos de la instalación/);
  }
  assert.throws(() => srv.services.adults.createChallenge(1), (err) => err.details.reason === 'master_pin_mode');
  assert.equal((await client.get('/api/adults/status')).body.pinResetAt, null);
  await unlock(client, MASTER);
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: '5555' })), [400, 'validation', 'wrong_pin'], 'el código del niño no ha servido para poner otro PIN');
});

// ───────────────────────── cambiar el PIN maestro ─────────────────────────

test('cambiar el PIN maestro: hace falta sesión de adulto y el PIN actual; vale para todos y cierra las demás sesiones de adulto', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const leo = await srv.registerUser();
  const anaTab2 = await srv.login(ana.username);
  const mine = await unlock(ana.client);
  const otherTab = await unlock(anaTab2);
  const leoHeaders = await unlock(leo.client);
  const change = (body, opts = mine) => ana.client.post('/api/adults/pin/change', body, opts);

  assert.deepEqual(errorOf(await ana.client.post('/api/adults/pin/change', { currentPin: MASTER, pin: NEW_MASTER })), [403, 'adult_required', 'missing']);
  const noCurrent = await change({ pin: NEW_MASTER });
  assert.deepEqual([...errorOf(noCurrent), noCurrent.body.error.details.field], [400, 'validation', undefined, 'currentPin']);
  const badFormat = await change({ currentPin: '12', pin: NEW_MASTER });
  assert.equal(badFormat.body.error.details.field, 'currentPin');
  const badNew = await change({ currentPin: MASTER, pin: '13a7' });
  assert.deepEqual([badNew.status, badNew.body.error.details.field], [400, 'pin']);
  const wrong = await change({ currentPin: '9999', pin: NEW_MASTER });
  assert.deepEqual([...errorOf(wrong), wrong.body.error.details.field, wrong.body.error.message], [400, 'validation', 'wrong_pin', 'currentPin', 'Ese no es el PIN de adultos actual.']);
  assert.equal(wrong.body.error.details.attemptsLeft, ADULT_RULES.pinMaxFails - 1);

  const ok = await change({ currentPin: MASTER, pin: NEW_MASTER });
  assert.deepEqual(ok.body, { ok: true, pinMode: 'master', sessionsClosed: 2 });
  assert.equal(storedMaster(srv).source, 'zone');
  assert.equal((await ana.client.get('/api/adults/overview', mine)).status, 200, 'esta sesión sigue abierta');
  assert.deepEqual(errorOf(await anaTab2.get('/api/adults/overview', otherTab)), [403, 'adult_required', 'invalid']);
  assert.deepEqual(errorOf(await leo.client.get('/api/adults/overview', leoHeaders)), [403, 'adult_required', 'invalid']);

  assert.deepEqual(errorOf(await leo.client.post('/api/adults/unlock', { pin: MASTER })), [400, 'validation', 'wrong_pin']);
  await unlock(leo.client, NEW_MASTER);
  await unlock(anaTab2, NEW_MASTER);
  assert.equal((await ana.client.get('/api/adults/status', mine)).body.hasPin, true);
});

// ───────────────────────── fuerza bruta ─────────────────────────

test('bloqueo por cuenta: sigue existiendo en modo maestro', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const other = await srv.registerUser();
  for (let i = 1; i < ADULT_RULES.pinMaxFails; i++) assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: '0000' })), [400, 'validation', 'wrong_pin']);
  const fifth = await client.post('/api/adults/unlock', { pin: '0000' });
  assert.deepEqual(errorOf(fifth), [429, 'rate_limited', 'pin_locked']);
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: MASTER })), [429, 'rate_limited', 'pin_locked'], 'mientras dura, ni el bueno');
  const lockedStatus = (await client.get('/api/adults/status')).body;
  assert.ok(lockedStatus.pinLockedUntil);
  assert.equal(lockedStatus.pinLockScope, 'account');
  assert.equal((await other.client.get('/api/adults/status')).body.pinLockScope, null);
  await unlock(other.client, MASTER);
  srv.advanceTime(ADULT_RULES.pinLockMs + 1000);
  await unlock(client, MASTER);
});

test('límite por IP: 10 PIN maestros equivocados por hora desde una IP, aunque sea en cuentas distintas', async (t) => {
  const srv = await start(t, { TRUST_PROXY: true });
  const players = await Promise.all([1, 2, 3].map(() => srv.registerUser()));
  const ip = fromIp('203.0.113.7');
  let n = 0;
  for (const { client } of players) {
    for (let i = 0; i < 4 && n < ADULT_RULES.masterIpMaxFails - 1; i++, n++) {
      const res = await client.post('/api/adults/unlock', { pin: '0000' }, ip);
      assert.deepEqual(errorOf(res), [400, 'validation', 'wrong_pin']);
      assert.ok(res.body.error.details.attemptsLeft <= ADULT_RULES.masterIpMaxFails - n - 1);
    }
  }
  // Acertar no gasta intentos.
  await unlock(players[2].client, MASTER, ip);
  const tenth = await players[2].client.post('/api/adults/unlock', { pin: '0000' }, ip);
  assert.deepEqual([...errorOf(tenth), tenth.body.error.details.scope], [429, 'rate_limited', 'pin_locked', 'ip']);
  assert.ok(tenth.headers.get('retry-after'));
  const blocked = await players[2].client.post('/api/adults/unlock', { pin: MASTER }, ip);
  assert.deepEqual([...errorOf(blocked), blocked.body.error.details.scope], [429, 'rate_limited', 'pin_locked', 'ip'], 'ni el bueno desde esa IP');
  assert.ok((await players[2].client.get('/api/adults/status', ip)).body.pinLockedUntil);
  // Una cuenta que no ha fallado nada, detrás de esa IP: el estado dice que el bloqueo es de la conexión.
  const bystander = await srv.registerUser();
  const bystanderStatus = (await bystander.client.get('/api/adults/status', ip)).body;
  assert.ok(bystanderStatus.pinLockedUntil);
  assert.equal(bystanderStatus.pinLockScope, 'ip');
  // Desde otra IP, sí.
  await unlock(players[2].client, MASTER, fromIp('198.51.100.4'));
  const elsewhere = (await players[2].client.get('/api/adults/status', fromIp('198.51.100.4'))).body;
  assert.deepEqual([elsewhere.pinLockedUntil, elsewhere.pinLockScope], [null, null]);
  srv.advanceTime(ADULT_RULES.masterIpWindowMs + 1000);
  await unlock(players[1].client, MASTER, ip);
});

test('límite por IP con una ráfaga en paralelo: solo se llegan a comprobar 10 PIN', async (t) => {
  const srv = await start(t, { TRUST_PROXY: true });
  const players = await Promise.all([1, 2, 3].map(() => srv.registerUser()));
  const verifies = countVerifies(srv);
  const ip = fromIp('203.0.113.9');
  const burst = await Promise.all(players.flatMap(({ client }) => Array.from({ length: 8 }, () => client.post('/api/adults/unlock', { pin: '0000' }, ip))));
  assert.equal(verifies.n, ADULT_RULES.masterIpMaxFails);
  assert.equal(burst.every((res) => res.status === 400 || res.status === 429), true);
  assert.ok(burst.filter((res) => res.status === 400).length < ADULT_RULES.masterIpMaxFails);
  assert.ok(burst.filter((res) => res.status === 429).length > burst.length - ADULT_RULES.masterIpMaxFails);
  const after = await players[0].client.post('/api/adults/unlock', { pin: MASTER }, ip);
  assert.deepEqual([...errorOf(after), after.body.error.details.scope], [429, 'rate_limited', 'pin_locked', 'ip']);
});

test('límite global: 30 fallos en una hora ponen en pausa la entrada para todos, con aviso en el log (también en ráfaga)', async (t) => {
  const { log, warnings } = captureLog();
  const srv = await start(t, { TRUST_PROXY: true, log });
  const players = await Promise.all(Array.from({ length: 8 }, () => srv.registerUser()));
  const verifies = countVerifies(srv);
  // 8 cuentas × 5 IP: ningún límite por cuenta (4) ni por IP (8) se alcanza antes que el global.
  const burst = await Promise.all(players.flatMap(({ client }, p) => Array.from({ length: 4 }, (_, i) =>
    client.post('/api/adults/unlock', { pin: '0000' }, fromIp(`192.0.2.${(p * 4 + i) % 5 + 1}`)))));
  assert.equal(verifies.n, ADULT_RULES.masterGlobalMaxFails, 'la ráfaga no se salta el tope');
  assert.equal(burst.every((res) => res.status === 400 || res.status === 429), true);
  assert.ok(burst.filter((res) => res.body?.error?.details?.scope === 'global').length >= burst.length - ADULT_RULES.masterGlobalMaxFails + 1);
  assert.equal(warnings.filter((line) => /PIN de adultos equivocados/.test(line) && /en pausa para todos/.test(line)).length, 1);
  assert.equal(warnings.some((line) => /\d{4}/.test(line.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, ''))), false, 'el aviso no lleva PIN');

  // Desde una IP nueva y con el PIN bueno, tampoco: está en pausa para todos.
  const fresh = await srv.registerUser();
  const paused = await fresh.client.post('/api/adults/unlock', { pin: MASTER }, fromIp('198.51.100.200'));
  assert.deepEqual([...errorOf(paused), paused.body.error.details.scope], [429, 'rate_limited', 'pin_locked', 'global']);
  assert.ok(paused.body.error.details.retryAfterSeconds <= ADULT_RULES.masterGlobalBlockMs / 1000);
  const pausedStatus = (await fresh.client.get('/api/adults/status', fromIp('198.51.100.200'))).body;
  assert.ok(pausedStatus.pinLockedUntil);
  assert.equal(pausedStatus.pinLockScope, 'global');
  srv.advanceTime(ADULT_RULES.masterGlobalBlockMs + 1000);
  await unlock(fresh.client, MASTER, fromIp('198.51.100.200'));
});

test('cambiar el PIN maestro también cuenta los fallos del PIN actual', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const headers = await unlock(client);
  for (let i = 1; i < ADULT_RULES.pinMaxFails; i++) {
    assert.deepEqual(errorOf(await client.post('/api/adults/pin/change', { currentPin: '0000', pin: NEW_MASTER }, headers)), [400, 'validation', 'wrong_pin']);
  }
  assert.deepEqual(errorOf(await client.post('/api/adults/pin/change', { currentPin: '0000', pin: NEW_MASTER }, headers)), [429, 'rate_limited', 'pin_locked']);
  assert.deepEqual(errorOf(await client.post('/api/adults/pin/change', { currentPin: MASTER, pin: NEW_MASTER }, headers)), [429, 'rate_limited', 'pin_locked']);
  assert.equal(storedMaster(srv).source, 'env', 'no ha cambiado');
});

// ───────────────────────── rescate ─────────────────────────

test('tools/reset-adult-pin.mjs vuelve a poner el PIN de ADULT_MASTER_PIN con el servidor encendido', async (t) => {
  const DATA_DIR = dataDir(t);
  const srv = await startTestServer({ config: { ADULT_MASTER_PIN: MASTER, DATA_DIR } });
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  const other = await srv.registerUser();
  const headers = await unlock(client);
  assert.equal((await client.post('/api/adults/pin/change', { currentPin: MASTER, pin: NEW_MASTER }, headers)).status, 200);
  for (let i = 0; i < ADULT_RULES.pinMaxFails; i++) await other.client.post('/api/adults/unlock', { pin: '0000' });
  assert.deepEqual(errorOf(await other.client.post('/api/adults/unlock', { pin: NEW_MASTER })), [429, 'rate_limited', 'pin_locked']);

  await assert.rejects(resetAdultPin({ dataDir: DATA_DIR, pin: '', scryptCost: 1024 }), /falta la variable ADULT_MASTER_PIN/);
  await assert.rejects(resetAdultPin({ dataDir: DATA_DIR, pin: '12', scryptCost: 1024 }), /exactamente 4 cifras/);
  await assert.rejects(resetAdultPin({ dataDir: join(DATA_DIR, 'no-existe'), pin: MASTER, scryptCost: 1024 }), /no existe la base de datos/);
  const result = await resetAdultPin({ dataDir: DATA_DIR, pin: MASTER, scryptCost: 1024 });
  assert.deepEqual(result, { replaced: true, accountLocksCleared: 1 });
  assert.equal(storedMaster(srv).source, 'tool');

  // Sin reiniciar: vale el de la variable y deja de valer el olvidado; el bloqueo de la cuenta se ha quitado.
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: NEW_MASTER })), [400, 'validation', 'wrong_pin']);
  await unlock(client, MASTER);
  await unlock(other.client, MASTER);
});

// ───────────────────────── sin modo maestro ─────────────────────────

test('sin ADULT_MASTER_PIN ni PIN guardado, todo sigue como antes (puerta + PIN por cuenta)', async (t) => {
  const srv = await startTestServer({ config: { TRUST_PROXY: true } });
  t.after(() => srv.close());
  assert.equal(srv.services.adults.masterMode(), false);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM app_kv WHERE key = ?').get(MASTER_PIN_KEY).n, 0);
  const { client } = await srv.registerUser();
  assert.deepEqual((await client.get('/api/adults/status')).body.pinMode, 'account');
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: MASTER })), [409, 'conflict', 'no_pin']);
  const challenge = (await client.post('/api/adults/gate')).body;
  const gate = await client.post('/api/adults/gate/answer', { challengeId: challenge.challengeId, answer: challenge.a * challenge.b });
  const created = await client.post('/api/adults/pin', { gateToken: gate.body.gateToken, pin: '4821' });
  assert.equal(created.status, 200);
  const headers = adultHeaders(created.body.adultToken);
  // Cambiar el PIN de la cuenta no pide el actual y responde como siempre.
  assert.deepEqual((await client.post('/api/adults/pin/change', { pin: '6420' }, headers)).body, { ok: true });
  // Sin límites por IP del modo maestro: solo cuenta el bloqueo de la cuenta.
  const other = await srv.registerUser();
  const otherGate = (await other.client.post('/api/adults/gate')).body;
  const otherToken = (await other.client.post('/api/adults/gate/answer', { challengeId: otherGate.challengeId, answer: otherGate.a * otherGate.b })).body.gateToken;
  assert.equal((await other.client.post('/api/adults/pin', { gateToken: otherToken, pin: '1111' })).status, 200);
  for (let i = 0; i < 4; i++) {
    for (const c of [client, other.client]) assert.deepEqual(errorOf(await c.post('/api/adults/unlock', { pin: '0000' }, fromIp('203.0.113.50'))), [400, 'validation', 'wrong_pin']);
    await unlock(client, '6420', fromIp('203.0.113.50'));
    await unlock(other.client, '1111', fromIp('203.0.113.50'));
  }
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM app_kv WHERE key = ?').get(MASTER_PIN_KEY).n, 0, 'nada guardado');
});

test('la cuenta atrás de la sesión y los tokens funcionan igual en modo maestro', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const headers = await unlock(client);
  srv.advanceTime(ADULT_RULES.sessionMs + 1000);
  assert.deepEqual(errorOf(await client.get('/api/adults/overview', headers)), [403, 'adult_required', 'expired']);
  srv.advanceTime(HOUR);
  await unlock(client);
});
