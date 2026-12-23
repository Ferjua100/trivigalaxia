// Copia de seguridad que descarga un profe desde la Zona de adultos (docs/AULA.md §1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { restoreDatabase } from '../../tools/restore-db.mjs';
import { JPEG } from '../fixtures/photos.js';
import { TEST_ADULT_PASSWORD, startTestServer } from '../helpers.js';
import { uploadOk } from '../imagenes-kit.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(fn, label, ms = 15_000) {
  const limit = Date.now() + ms;
  // cada vez más despacio: si el ordenador va lento, preguntar sin parar agota el límite de peticiones
  for (let wait = 20; ; wait = Math.min(250, wait * 1.5)) {
    const value = await fn();
    if (value) return value;
    if (Date.now() > limit) throw new Error(`no ha pasado a tiempo: ${label}`);
    await sleep(wait);
  }
}

async function setup(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true });
  return { srv, ...teacher, headers: await srv.adultHeaders(teacher.client), tempDir: join(srv.config.DATA_DIR, 'copia-temporal') };
}
const start = (client, headers, password = TEST_ADULT_PASSWORD) => client.post('/api/adults/backup', { password }, headers);
const jobOf = async (client, id) => (await client.get(`/api/adults/backup/job/${id}`)).body.job;
const ready = (client, id) => until(async () => { const job = await jobOf(client, id); return job.state === 'preparing' ? null : job; }, 'copia preparada');
const fetchFile = (srv, client, path) => fetch(srv.url + path, { headers: { cookie: client.cookieHeader() } });
const tempFiles = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
/** El archivo se borra sin parar el juego, así que puede tardar un instante más que el cambio de estado. */
const noTempFiles = (dir) => until(() => tempFiles(dir).length === 0, 'temporal borrado', 3000);
/** Fila de relleno para que la copia no quepa entera en los búferes de la conexión. */
function fill(srv, megas) {
  const insert = srv.db.prepare("INSERT INTO app_kv (key, value, updated_at) VALUES ('relleno-' || ?, ?, 0)");
  srv.db.transaction(() => { for (let i = 0; i < megas; i++) insert.run(i, 'x'.repeat(1024 * 1024)); })();
}

test('un profe descarga la copia: entera, sana, sin sesiones ni restos de lo borrado, y el temporal desaparece', async (t) => {
  const { srv, client, user, headers, tempDir } = await setup(t);
  const other = await srv.registerUser();
  const gone = await srv.registerUser({ username: 'BorradaXyz' });
  srv.services.accountData.deleteUser(gone.id);
  srv.services.wallet.addCoins(other.id, 321, 'test');
  const coins = srv.services.users.getById(other.id).coins;
  const sessions = srv.db.prepare('SELECT token_hash FROM sessions').pluck().all();
  assert.ok(sessions.length >= 2);

  const before = await client.get('/api/adults/backup', headers);
  assert.deepEqual(before.body, { available: true, last: null, job: null });

  const res = await start(client, headers);
  assert.equal(res.status, 202);
  assert.match(res.body.job.name, /^trivigalaxia-\d{4}-\d{2}-\d{2}-\d{4}\.db$/);
  const job = await ready(client, res.body.job.id);
  assert.equal(job.state, 'ready');
  const file = await fetchFile(srv, client, job.downloadUrl);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-disposition'), `attachment; filename="${job.name}"`);
  assert.equal(Number(file.headers.get('content-length')), job.bytes);
  assert.equal(file.headers.get('content-encoding'), null);
  assert.match(file.headers.get('cache-control'), /no-store/);
  const bytes = Buffer.from(await file.arrayBuffer());
  assert.equal(bytes.length, job.bytes);

  const after = await until(async () => { const { body } = await client.get('/api/adults/backup', headers); return body.last ? body : null; }, 'fecha de la última copia');
  assert.equal(after.last.bytes, job.bytes);
  assert.equal(after.job, null);
  await noTempFiles(tempDir);
  assert.equal((await fetchFile(srv, client, job.downloadUrl)).status, 404, 'el enlace vale una sola vez');

  for (const hash of sessions) assert.equal(bytes.includes(hash), false, 'ningún identificador de sesión, ni en las páginas libres');
  assert.equal(bytes.includes('BorradaXyz'), false, 'una cuenta borrada no viaja en los huecos de la base');
  assert.equal(bytes.includes(readFileSync(join(srv.config.DATA_DIR, 'clave-contrasenas.key'), 'utf8').trim()), false);
  const saved = join(srv.root, 'bajada.db');
  writeFileSync(saved, bytes);
  const copy = new Database(saved, { readonly: true });
  t.after(() => copy.close());
  assert.equal(copy.pragma('integrity_check', { simple: true }), 'ok');
  assert.equal(copy.prepare('SELECT COUNT(*) FROM sessions').pluck().get(), 0);
  assert.equal(copy.prepare('SELECT coins FROM users WHERE id = ?').pluck().get(other.id), coins);
  assert.equal(copy.prepare('SELECT COUNT(*) FROM users').pluck().get(), 2);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM sessions WHERE user_id = ?').pluck().get(user.id), 1, 'las sesiones del juego siguen abiertas');
});

test('ida y vuelta: la copia, restaurada en otro servidor, tiene las fotos y la gente entra con su contraseña', async (t) => {
  const { srv, client, username, headers } = await setup(t);
  await uploadOk({ client }, JPEG);
  const student = await srv.registerUser();
  const file = join(srv.root, 'bajada.db');
  const job = await ready(client, (await start(client, headers)).body.job.id);
  writeFileSync(file, Buffer.from(await (await fetchFile(srv, client, job.downloadUrl)).arrayBuffer()));

  const dataDir = mkdtempSync(join(tmpdir(), 'tg-aula-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  assert.deepEqual(await restoreDatabase({ dataDir, file }), { users: 2, aside: null, pending: false });
  const other = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => other.close());
  assert.equal((await fetch(`${other.url}/api/me`, { headers: { cookie: student.client.cookieHeader() } })).status, 401, 'las sesiones de antes no valen');
  await other.login(student.username);
  const teacher = await other.login(username);
  await other.adultToken(teacher);
  const stored = 'SELECT data FROM custom_images';
  assert.ok(other.db.prepare(stored).get().data.equals(srv.db.prepare(stored).get().data));
});

test('si la copia no sale bien, se explica sin tecnicismos y no queda nada', async (t) => {
  const { srv, client, headers, tempDir } = await setup(t);
  srv.db.pragma('ignore_check_constraints = ON');
  srv.db.prepare('UPDATE users SET grade = 9').run();         // SQLite lo encuentra al comprobar la copia
  srv.db.pragma('ignore_check_constraints = OFF');
  const job = await ready(client, (await start(client, headers)).body.job.id);
  assert.equal(job.state, 'failed');
  assert.equal(job.error.reason, 'damaged');
  assert.doesNotMatch(job.error.message, /users|grade|CHECK|integr/);
  assert.equal(job.downloadUrl, null);
  await noTempFiles(tempDir);
});

test('solo cuentas de profe, con sesión de adulto y con la contraseña de adultos', async (t) => {
  const { srv, client, headers, tempDir } = await setup(t);
  const student = await srv.registerUser();
  const studentHeaders = await srv.adultHeaders(student.client);
  for (const res of [await student.client.get('/api/adults/backup', studentHeaders), await start(student.client, studentHeaders)]) {
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'teacher_required');
  }
  for (const res of [await client.get('/api/adults/backup'), await start(client, undefined)]) {
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'adult_required');
  }
  assert.equal((await srv.client().get('/api/adults/backup')).status, 401);
  assert.equal((await client.post('/api/adults/backup', {}, headers)).status, 400);
  const wrong = await start(client, headers, 'no-es-esta-clave');
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.error.details.reason, 'wrong_adult_password');
  assert.equal(wrong.body.error.details.attemptsLeft, 4, 'cuenta en los mismos límites que al entrar');
  await noTempFiles(tempDir);
});

test('una a la vez: dos pulsaciones no hacen dos, otro profe espera y nadie más puede usar el enlace', async (t) => {
  const { srv, client, username, headers, tempDir } = await setup(t);
  const [a, b] = await Promise.all([start(client, headers), start(client, headers)]);
  assert.equal(a.status, 202);
  assert.equal(b.status, 202);
  assert.equal(a.body.job.id, b.body.job.id);
  const second = await srv.registerUser({ teacher: true });
  const secondHeaders = await srv.adultHeaders(second.client);
  const busy = await start(second.client, secondHeaders);
  assert.equal(busy.status, 409);
  assert.equal(busy.body.error.details.reason, 'backup_busy');

  const job = await ready(client, a.body.job.id);
  const sameUser = await srv.login(username);
  for (const intruder of [second.client, sameUser]) {
    assert.equal((await intruder.get(`/api/adults/backup/job/${job.id}`)).status, 404);
    assert.equal((await fetchFile(srv, intruder, job.downloadUrl)).status, 404);
  }
  assert.equal((await fetch(srv.url + job.downloadUrl)).status, 401);
  assert.equal((await fetch(srv.url + job.downloadUrl, { method: 'HEAD', headers: { cookie: client.cookieHeader() } })).status, 405);
  assert.equal((await jobOf(client, job.id)).state, 'ready', 'nada de eso gasta el enlace');
  assert.equal(tempFiles(tempDir).length, 1);

  // Quien la pidió sale de la zona sin recogerla: ya no estorba.
  await client.post('/api/adults/lock', {}, headers);
  assert.equal((await start(second.client, secondHeaders)).status, 202);
  assert.equal((await fetchFile(srv, client, job.downloadUrl)).status, 404);
  await until(() => tempFiles(tempDir).length === 1, 'solo queda la segunda');
});

test('si deja de ser profe antes de descargar, no se la lleva', async (t) => {
  const { srv, client, user, headers, tempDir } = await setup(t);
  const job = await ready(client, (await start(client, headers)).body.job.id);
  srv.services.users.setTeacher(user.id, false);
  assert.equal((await fetchFile(srv, client, job.downloadUrl)).status, 403);
  await noTempFiles(tempDir);
});

test('salir de la zona y volver a entrar: la copia se anula y se dice por qué, no que haya tardado demasiado', async (t) => {
  const { srv, client, headers, tempDir } = await setup(t);
  fill(srv, 40);
  // Se sale mientras se prepara y se vuelve a entrar enseguida.
  const first = (await start(client, headers)).body.job;
  await client.post('/api/adults/lock', {}, headers);
  let again = await srv.adultHeaders(client);
  await client.get('/api/adults/backup', again);
  const cancelled = await ready(client, first.id);
  assert.equal(cancelled.state, 'expired');
  assert.equal(cancelled.error.reason, 'closed');
  await noTempFiles(tempDir);

  // Se sale con la copia ya lista.
  const second = await ready(client, (await start(client, again)).body.job.id);
  await client.post('/api/adults/lock', {}, again);
  again = await srv.adultHeaders(client);
  const { job } = (await client.get('/api/adults/backup', again)).body;
  assert.deepEqual([job.id, job.state, job.error.reason, job.downloadUrl], [second.id, 'expired', 'closed', null]);
  assert.equal((await client.get('/api/adults/backup', again)).body.job, null);
  assert.equal((await ready(client, (await start(client, again)).body.job.id)).state, 'ready', 'se puede pedir otra');
});

test('que se acaben los 10 minutos de la zona mientras se prepara no la estropea', async (t) => {
  const { srv, client, headers } = await setup(t);
  const { job: started } = (await start(client, headers)).body;
  srv.advanceTime(11 * 60_000);
  const job = await ready(client, started.id);
  assert.equal(job.state, 'ready');
  const file = await fetchFile(srv, client, job.downloadUrl);
  assert.equal((await file.arrayBuffer()).byteLength, job.bytes);
});

test('descarga cortada a medias: no cuenta como hecha, se borra el archivo y se puede repetir', async (t) => {
  const { srv, client, headers, tempDir } = await setup(t);
  fill(srv, 40);
  const job = await ready(client, (await start(client, headers)).body.job.id);
  assert.ok(job.bytes > 40e6);
  await new Promise((resolve, reject) => {
    const req = http.get(srv.url + job.downloadUrl, { headers: { cookie: client.cookieHeader() } }, (res) => {
      res.once('data', () => { req.destroy(); resolve(); });
      res.on('error', () => {});
    });
    req.on('error', (err) => { if (err.code !== 'ECONNRESET') reject(err); });
  });
  await until(async () => (await jobOf(client, job.id)).state === 'cut', 'cortada');
  await noTempFiles(tempDir);
  assert.equal((await client.get('/api/adults/backup', headers)).body.last, null);
  assert.equal((await start(client, headers)).status, 202);
});

test('una descarga parada se corta sola y una copia que nadie recoge se borra', async (t) => {
  const { srv, client, headers, tempDir } = await setup(t);
  srv.services.backup.rules.idleMs = 150;
  fill(srv, 40);
  const stuck = await ready(client, (await start(client, headers)).body.job.id);
  const req = http.get(srv.url + stuck.downloadUrl, { headers: { cookie: client.cookieHeader() } }, (res) => { res.pause(); res.on('error', () => {}); });
  req.on('error', () => {});
  t.after(() => req.destroy());
  await until(async () => (await jobOf(client, stuck.id)).state === 'cut', 'cortada por parada');

  srv.services.backup.rules.readyMs = 50;
  const lost = await start(client, headers);
  await until(async () => (await jobOf(client, lost.body.job.id)).state === 'expired', 'caducada');
  await noTempFiles(tempDir);
});

test('6 copias por hora en todo el juego; una contraseña equivocada no gasta', async (t) => {
  const { srv, client, headers } = await setup(t, { rateLimits: true });
  await start(client, headers, 'no-es-esta-clave');
  for (let i = 0; i < 6; i++) {
    const job = await ready(client, (await start(client, headers)).body.job.id);
    await (await fetchFile(srv, client, job.downloadUrl)).arrayBuffer();
    await until(async () => (await jobOf(client, job.id)).state === 'done', 'descargada');
  }
  const res = await start(client, headers);
  assert.equal(res.status, 429);
  assert.ok(res.body.error.details.retryAfterSeconds > 3000);
});

test('al cerrar el servidor a mitad de la copia no queda nada, y al arrancar se borra lo que dejase un corte de luz', async (t) => {
  const { srv, client, headers, tempDir } = await setup(t);
  fill(srv, 40);
  assert.equal((await start(client, headers)).status, 202);
  const t0 = Date.now();
  await srv.ctx.registry.runClosers();
  assert.ok(Date.now() - t0 < 3000, 'el cierre no espera a que termine la copia');
  assert.deepEqual(tempFiles(tempDir), [], 'el cierre sí espera a que se borre');

  const dataDir = mkdtempSync(join(tmpdir(), 'tg-aula-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  mkdirSync(join(dataDir, 'copia-temporal'));
  mkdirSync(join(dataDir, 'backups'));
  writeFileSync(join(dataDir, 'copia-temporal', 'resto.db'), 'x');
  writeFileSync(join(dataDir, 'backups', 'trivigalaxia-20261218-030000.db'), 'x');
  const again = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => again.close());
  assert.deepEqual(tempFiles(join(dataDir, 'copia-temporal')), []);
  assert.deepEqual(readdirSync(join(dataDir, 'backups')), ['trivigalaxia-20261218-030000.db'], 'las copias de siempre no se tocan');
});

test('el juego sigue contestando mientras se copia una base grande', async (t) => {
  const { srv, client, headers } = await setup(t);
  fill(srv, 150);
  const id = (await start(client, headers)).body.job.id;
  let worst = 0, asked = 0;
  for (;;) {
    const t0 = performance.now();
    const res = await client.get(`/api/adults/backup/job/${id}`);
    worst = Math.max(worst, performance.now() - t0);
    asked++;
    if (res.body.job.state !== 'preparing') { assert.equal(res.body.job.state, 'ready'); break; }
  }
  assert.ok(asked > 5, `se ha podido preguntar ${asked} veces mientras tanto`);
  assert.ok(worst < 500, `la respuesta más lenta ha tardado ${Math.round(worst)} ms`);
});
