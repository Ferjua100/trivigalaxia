// Auditoría «Cuentas, sesiones y HTTP»: regresiones contra el servidor de verdad.
//   CTA-1 invitados del modo clase con letras disfrazadas · CTA-2 ráfagas de logins/recuperaciones en paralelo
//   CTA-3 bloquear a otro con 8 contraseñas malas · CTA-4 IP del WebSocket detrás de un proxy
//   CTA-6 apodos de ADMIN_USERS que aún no existen · CTA-7 errores 4xx que salían como 500
//   CTA-8 PIN de adultos bloqueado y código de recuperación
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { TEST_PASSWORD, startTestServer } from '../helpers.js';
import { startOnlineServer, waitError, waitRoom } from '../rt-kit.js';

const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.reason];
const tally = (responses) => responses.reduce((acc, res) => ({ ...acc, [res.status]: (acc[res.status] ?? 0) + 1 }), {});

/** Petición HTTP «en crudo»: la ruta va tal cual (fetch normalizaría «%2e%2e» y compañía). */
function rawRequest(port, { method = 'GET', path, headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => {
        let parsed = text;
        try { parsed = JSON.parse(text); } catch { /* no era JSON */ }
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

/** Registro que guarda lo que se escribe con nivel error. */
function captureLog() {
  const errors = [];
  const noop = () => {};
  return { errors, log: { level: 'debug', debug: noop, info: noop, warn: noop, error: (...args) => errors.push(args.map(String).join(' ')) } };
}

test('CTA-1: un invitado no entra en una sala de clase con un nombre de letras cirílicas o de ancho completo', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ username: 'ProfeAuditoria' });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: {} });
  const { code } = (await waitRoom(teacher.ws, (room) => room.phase === 'lobby')).room;
  const intruder = await srv.guest();
  for (const name of ['рuta', 'ｐｕｔａ', 'mіerda', '𝐩𝐮𝐭𝐚', 'ρυτα', 'chupapollas', 'caraculo']) {
    intruder.ws.send({ t: 'room_join', code, name });
    const error = await waitError(intruder.ws, 'bad_name');
    assert.equal(error.details.field, 'name', name);
  }
  intruder.ws.send({ t: 'room_join', code, name: 'Àlex Núñez' });
  const joined = await waitRoom(intruder.ws, (room) => room.code === code);
  assert.deepEqual(joined.room.players.map((p) => p.name), ['Àlex Núñez']);
});

test('CTA-2: una ráfaga de logins o de recuperaciones a la vez no se salta el límite por apodo', async (t) => {
  const srv = await startTestServer({ rateLimits: true, config: { RATE_LIMIT_RULES: { loginUser: { windowMs: 600_000, max: 3 }, recoverUser: { windowMs: 3_600_000, max: 2 } } } });
  t.after(() => srv.close());
  const victim = await srv.registerUser({ username: 'VictimaPar' });

  const passwords = [...Array.from({ length: 19 }, (_, i) => `mala-${i}`), victim.password];
  const logins = await Promise.all(passwords.map((password) => srv.client().post('/api/auth/login', { username: 'VictimaPar', password })));
  const counts = tally(logins);
  assert.ok((counts[401] ?? 0) + (counts[200] ?? 0) <= 3, `solo se comprueban 3 contraseñas: ${JSON.stringify(counts)}`);
  assert.equal(counts[429], 20 - (counts[401] ?? 0) - (counts[200] ?? 0));

  const codes = [...Array.from({ length: 9 }, (_, i) => `LUNA-SOL-000${i}`), victim.recoveryCode];
  const recovers = await Promise.all(codes.map((recoveryCode) => srv.client().post('/api/auth/recover', { username: 'VictimaPar', recoveryCode, newPassword: 'nueva-clave-1' })));
  const recoverCounts = tally(recovers);
  assert.ok((recoverCounts[401] ?? 0) + (recoverCounts[200] ?? 0) <= 2, `solo se comprueban 2 códigos: ${JSON.stringify(recoverCounts)}`);
});

test('CTA-3: fallar contraseñas desde otra red no bloquea al dueño; hay un tope por apodo para ataques repartidos', async (t) => {
  const srv = await startTestServer({
    rateLimits: true,
    config: { TRUST_PROXY: 1, RATE_LIMIT_RULES: { loginUserAll: { windowMs: 600_000, max: 20 }, recoverUserAll: { windowMs: 3_600_000, max: 12 } } },
  });
  t.after(() => srv.close());
  const owner = await srv.registerUser({ username: 'Bloqueada' });
  const from = (ip) => srv.client({ headers: { 'x-forwarded-for': ip } });
  const login = (ip, password) => from(ip).post('/api/auth/login', { username: 'BLOQUEADA', password });
  const recover = (ip, recoveryCode) => from(ip).post('/api/auth/recover', { username: 'bloqueada', recoveryCode, newPassword: 'nueva-clave-1' });

  for (let i = 0; i < 8; i++) assert.equal((await login('198.51.100.41', `mala${i}`)).status, 401);
  assert.equal((await login('198.51.100.41', owner.password)).status, 429, 'desde la red del que falla, bloqueado');
  assert.equal((await login('198.51.100.42', owner.password)).status, 200, 'el dueño, desde su red, entra');

  for (let i = 0; i < 5; i++) assert.equal((await recover('198.51.100.41', `LUNA-SOL-000${i}`)).status, 401);
  const ok = await recover('198.51.100.42', owner.recoveryCode);
  assert.equal(ok.status, 200, 'el dueño recupera su cuenta desde otra red');

  // Ataque repartido entre muchas IP: el tope por apodo (aquí 20 en 10 minutos) acaba saltando.
  const statuses = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) statuses.push((await login(`203.0.113.${i}`, `otra${j}`)).status);
  assert.ok(statuses.includes(429), `el tope global por apodo tiene que saltar: ${statuses.join(',')}`);
  const blocked = await login('203.0.113.99', 'otra');
  assert.deepEqual(errorOf(blocked), [429, 'rate_limited', undefined]);
  assert.ok(blocked.body.error.details.retryAfterSeconds > 0);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});

test('CTA-4: con TRUST_PROXY=1 el WebSocket toma la IP que añade el proxy, no la que escribe el cliente', async (t) => {
  const srv = await startTestServer({ config: { TRUST_PROXY: 1 } });
  t.after(() => srv.close());
  const ipOf = async (forwardedFor) => {
    const ws = await srv.connectWs({ guest: true, headers: { 'x-forwarded-for': forwardedFor } });
    const hello = await ws.waitFor('hello');
    const ip = srv.ctx.gateway.getConnection(hello.connId).ip;
    await ws.close();
    return ip;
  };
  // El cliente escribe «203.0.113.7» (la IP de un colegio); el proxy añade la de verdad al final.
  assert.equal(await ipOf('203.0.113.7, 198.51.100.99'), '198.51.100.99');
  assert.equal(await ipOf('10.9.9.9, 198.51.100.99'), '198.51.100.99');
  assert.equal(await ipOf('198.51.100.5'), '198.51.100.5');
  // Sin confiar en el proxy, la cabecera se ignora.
  const plain = await startTestServer();
  t.after(() => plain.close());
  const ws = await plain.connectWs({ guest: true, headers: { 'x-forwarded-for': '203.0.113.7' } });
  const hello = await ws.waitFor('hello');
  assert.match(plain.ctx.gateway.getConnection(hello.connId).ip, /127\.0\.0\.1/);
});

test('CTA-6: un apodo de ADMIN_USERS que aún no existe no se puede registrar desde la web', async (t) => {
  const srv = await startTestServer({ config: { ADMIN_USERS: 'Directora, Jefe' } });
  t.after(() => srv.close());
  for (const username of ['Directora', 'dírectorá', 'JEFE']) {
    const available = await srv.client().get(`/api/auth/available?username=${encodeURIComponent(username)}`);
    assert.deepEqual([available.body.available, available.body.reason], [false, 'taken'], username);
    const res = await srv.client().post('/api/auth/register', { username, password: TEST_PASSWORD, grade: 3, adultPin: '1234' });
    assert.deepEqual(errorOf(res), [409, 'conflict', undefined], username);
  }
  const player = await srv.registerUser({ username: 'Directoras' });
  assert.equal(player.user.isAdmin, false, 'los demás apodos siguen libres');

  // La cuenta de administración se crea desde el servidor y entonces sí es administradora.
  srv.services.users.create({ username: 'Directora', passwordHash: await srv.ctx.auth.passwords.hash(TEST_PASSWORD), recoveryHash: 'x', grade: 3, avatar: 'lumi' });
  const admin = await srv.login('directora');
  assert.equal((await admin.get('/api/me')).body.user.isAdmin, true);
  assert.equal((await admin.get('/api/admin/stats')).status, 200);
  assert.deepEqual([(await srv.client().get('/api/auth/available?username=Directora')).body.reason], ['taken']);
});

test('CTA-7: rutas mal codificadas, recorridos de carpetas y cuerpos gzip rotos son 4xx, no 500', async (t) => {
  const { errors, log } = captureLog();
  const srv = await startTestServer({ config: { log } });
  t.after(() => srv.close());
  const cases = [
    ['/shared/..%2f..%2fserver/config.js', 404, 'not_found'],
    ['/shared/%2e%2e/server/config.js', 404, 'not_found'],
    ['/shared/%00', 400, 'validation'],
    ['/%E0%A4%A', 400, 'validation'],
    ['/shared/%E0%A4%A', 400, 'validation'],
  ];
  for (const [path, status, code] of cases) {
    const res = await rawRequest(srv.port, { path });
    assert.deepEqual([res.status, res.body?.error?.code], [status, code], path);
  }
  const gzip = { 'content-type': 'application/json', 'content-encoding': 'gzip' };
  const broken = await rawRequest(srv.port, { method: 'POST', path: '/api/auth/login', headers: gzip, body: 'abcde' });
  assert.deepEqual([broken.status, broken.body?.error?.code], [400, 'validation']);
  // Un gzip bueno sigue funcionando (aquí, credenciales malas → 401).
  const good = await rawRequest(srv.port, { method: 'POST', path: '/api/auth/login', headers: gzip, body: gzipSync(JSON.stringify({ username: 'Nadie', password: 'nada-de-nada' })) });
  assert.equal(good.status, 401);
  assert.deepEqual(errors, [], 'nada de esto se registra como error');
});

test('CTA-8: con el PIN bloqueado, el código de recuperación correcto sí pone un PIN nuevo', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client, recoveryCode } = await srv.registerUser({ adultPin: '4821' });
  const passGate = async () => {
    const challenge = (await client.post('/api/adults/gate')).body;
    return (await client.post('/api/adults/gate/answer', { challengeId: challenge.challengeId, answer: challenge.a * challenge.b })).body.gateToken;
  };
  assert.equal((await client.post('/api/adults/unlock', { pin: '4821' })).status, 200, 'el PIN se eligió al registrarse');
  for (let i = 0; i < 4; i++) assert.equal((await client.post('/api/adults/unlock', { pin: '0000' })).status, 400);
  assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { pin: '0000' })), [429, 'rate_limited', 'pin_locked']);

  const wrong = await client.post('/api/adults/pin/reset', { gateToken: await passGate(), recoveryCode: 'LUNA-LUNA-0000', pin: '7777' });
  assert.deepEqual([...errorOf(wrong), wrong.body.error.details.attemptsLeft], [400, 'validation', 'wrong_code', 4]);
  const reset = await client.post('/api/adults/pin/reset', { gateToken: await passGate(), recoveryCode, pin: '7777' });
  assert.equal(reset.status, 200, reset.text);
  assert.ok(reset.body.adultToken);
  assert.equal((await client.get('/api/adults/status')).body.pinLockedUntil ?? null, null, 'el bloqueo del PIN se borra');
  assert.equal((await client.post('/api/adults/unlock', { pin: '7777' })).status, 200);
});
