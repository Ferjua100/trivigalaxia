// Auditoría «Despliegue, datos y rendimiento»: regresiones contra el servidor de verdad.
//   DEP-3 un colegio detrás de una sola IP (NAT) se quedaba sin API a mitad de partida, y el alumno 101
//         que entraba desde el aula se quedaba fuera · DEP-5 tools/reset-password.mjs no cortaba los
//         WebSockets abiertos con las sesiones que borra
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { resetPassword } from '../../tools/reset-password.mjs';

const statuses = (responses) => responses.map((res) => res.status);

test('DEP-3: con sesión cuenta el límite por usuario, no el de la IP; un alumno con un bucle solo se frena a sí mismo', async (t) => {
  // Todo llega desde 127.0.0.1, como un colegio entero detrás de su router.
  const srv = await startTestServer({
    rateLimits: true,
    config: { RATE_LIMIT_RULES: { apiIp: { windowMs: 60_000, max: 6 }, apiUser: { windowMs: 60_000, max: 10 } } },
  });
  t.after(() => srv.close());
  const ana = await srv.registerUser(); // 1 petición sin sesión
  const luis = await srv.registerUser(); // 2

  // 10 peticiones de cada uno (20 desde la misma IP): antes, a partir de la 7.ª, 429 para todo el colegio.
  for (let i = 0; i < 10; i++) {
    assert.equal((await ana.client.get('/api/me')).status, 200, `Ana, petición ${i + 1}`);
    assert.equal((await luis.client.get('/api/packs')).status, 200, `Luis, petición ${i + 1}`);
  }
  // Ana sigue en bucle: se frena ella (límite por usuario)...
  const looped = await ana.client.get('/api/me');
  assert.equal(looped.status, 429);
  assert.equal(looped.body.error.code, 'rate_limited');
  assert.ok(Number(looped.headers.get('retry-after')) > 0);
  // ...pero un compañero nuevo de la misma IP todavía puede registrarse y jugar.
  const marta = await srv.registerUser(); // 3
  assert.equal((await marta.client.get('/api/me')).status, 200);

  // Sin sesión se sigue aplicando el límite por IP (lo que queda hasta 6), cookie inventada incluida.
  const anon = srv.client({ headers: { cookie: 'tg_session=' + 'a'.repeat(43) } });
  assert.deepEqual(statuses(await Promise.all([1, 2, 3, 4].map(() => anon.get('/api/packs')))), [200, 200, 200, 429]);
});

test('DEP-3: en el login, el límite por IP solo cuenta los fallos (un aula entera puede entrar desde la misma IP)', async (t) => {
  const srv = await startTestServer({ rateLimits: true, config: { RATE_LIMIT_RULES: { loginIp: { windowMs: 300_000, max: 3 } } } });
  t.after(() => srv.close());
  const alumnos = [];
  for (let i = 0; i < 2; i++) alumnos.push(await srv.registerUser());
  // 6 entradas buenas desde la misma IP con un tope de 3: antes, la 4.ª ya daba 429.
  for (let i = 0; i < 6; i++) {
    const { username, password } = alumnos[i % alumnos.length];
    assert.equal((await srv.client().post('/api/auth/login', { username, password })).status, 200, `entrada ${i + 1}`);
  }
  // Los fallos sí cuentan: quien prueba contraseñas desde esa IP se frena.
  const fail = (n) => srv.client().post('/api/auth/login', { username: `Nadie${'x'.repeat(n)}`, password: 'mala-clave' });
  assert.deepEqual(statuses([await fail(1), await fail(2), await fail(3)]), [401, 401, 401]);
  const blocked = await fail(4);
  assert.equal(blocked.status, 429);
  assert.ok(blocked.body.error.details.retryAfterSeconds > 0);
});

test('DEP-5: restablecer la contraseña con la herramienta del servidor corta el WebSocket abierto con la sesión antigua', async (t) => {
  const srv = await startTestServer({ config: { WS_HEARTBEAT_MS: 100 } });
  t.after(() => srv.close());
  const victim = await srv.registerUser();
  const other = await srv.registerUser();
  const ws = await srv.connectWs({ client: victim.client });
  await ws.waitFor('hello');
  const otherWs = await srv.connectWs({ client: other.client });
  await otherWs.waitFor('hello');

  // La herramienta borra las sesiones desde OTRO proceso (aquí, otra conexión a la misma base).
  const result = await resetPassword({ dataDir: srv.config.DATA_DIR, username: victim.username, password: 'nuevaClave99', scryptCost: 1024 });
  assert.equal(result.sessionsClosed, 1);
  assert.equal((await victim.client.get('/api/me')).status, 401);

  let timer;
  const closed = await Promise.race([ws.closed, new Promise((resolve) => { timer = setTimeout(() => resolve(null), 3000); })]);
  clearTimeout(timer);
  assert.deepEqual(closed, { code: 4002, reason: 'session_closed' }, 'el WebSocket de la sesión borrada se cierra');

  // Los demás jugadores siguen conectados.
  otherWs.send({ t: 'ping', c: 7 });
  assert.equal((await otherWs.waitFor('pong')).c, 7);
  assert.equal(otherWs.ws.readyState, otherWs.ws.OPEN);
});
