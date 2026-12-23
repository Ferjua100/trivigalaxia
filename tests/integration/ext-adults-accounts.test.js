// Zona de adultos › pestaña «Cuentas» (decisión del dueño, SPEC §10): lista de todas las cuentas de alumno de la
// instalación (no las de profe) con búsqueda, orden y páginas, y borrado de varias a la vez con el MISMO borrado
// completo que «Borrar la cuenta» (todas las tablas, sesiones y WebSockets). Nunca cuentas de profe ni la propia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADULT_RULES, DELETE_CONFIRM_WORD } from '../../server/services/adults.js';
import { startTestServer, TEST_ADULT_PASSWORD } from '../helpers.js';

const DAY = 86_400_000;
const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.reason];

function captureLog() {
  const infos = [];
  return { infos, log: { debug() {}, info: (...a) => infos.push(a.join(' ')), warn() {}, error() {} } };
}

async function start(t, config = {}) {
  const srv = await startTestServer({ config });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors.filter((entry) => /^(adults|accountData)\.js$/.test(entry.file)), []);
  return srv;
}

/** Una profe (la que abre la zona), seis alumnos con datos distintos y otra cuenta de profe. */
async function classroom(srv) {
  const profe = await srv.registerUser({ username: 'ProfeMarta', grade: 4 });
  srv.services.users.setTeacher(profe.id, true);
  const otherTeacher = await srv.registerUser({ username: 'ProfeJuan', grade: 2 });
  srv.services.users.setTeacher(otherTeacher.id, true);
  const kids = {};
  const specs = [['Luna_7', 3, 900], ['LúnaRoja', 3, 50], ['Cometa', 5, 3000], ['Astro_Max', 1, 0], ['Pulpo', 6, 400], ['Zorro', 2, 1200]];
  for (const [username, grade, xp] of specs) {
    srv.advanceTime(DAY);   // fechas de alta distintas, en ese orden
    kids[username] = await srv.registerUser({ username, grade });
    srv.db.prepare('UPDATE users SET xp = ? WHERE id = ?').run(xp, kids[username].id);
  }
  // Partidas: Cometa jugó hace poco, Luna_7 hace más; los demás, nunca.
  srv.services.activity.recordGame({ userId: kids.Luna_7.id, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 7, total: 10, score: 800, maxStreak: 4 });
  srv.advanceTime(DAY);
  srv.services.activity.recordGame({ userId: kids.Cometa.id, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 5, total: 10, score: 500, maxStreak: 2 });
  const headers = await srv.adultHeaders(profe.client);
  return { profe, otherTeacher, kids, headers };
}

const names = (body) => body.accounts.map((account) => account.username);

test('lista todas las cuentas de alumno (no las de profe) con avatar, apodo, curso, nivel, alta y última partida', async (t) => {
  const srv = await start(t);
  const { profe, kids, headers } = await classroom(srv);
  const res = await profe.client.get('/api/adults/accounts', headers);
  assert.equal(res.status, 200, res.text);
  const { body } = res;
  assert.deepEqual(names(body), ['Astro_Max', 'Cometa', 'Luna_7', 'LúnaRoja', 'Pulpo', 'Zorro'], 'por apodo, sin profes');
  assert.deepEqual([body.total, body.totalStudents, body.page, body.pages, body.pageSize, body.q, body.grade, body.sort, body.dir],
    [6, 6, 1, 1, ADULT_RULES.accountsPageDefault, '', null, 'name', 'asc']);
  const cometa = body.accounts.find((account) => account.username === 'Cometa');
  assert.deepEqual(Object.keys(cometa).sort(), ['alias', 'avatar', 'createdAt', 'frame', 'grade', 'id', 'lastPlayedAt', 'lastSeenAt', 'level', 'password', 'protected', 'self', 'username']);
  assert.deepEqual([cometa.id, cometa.avatar, cometa.frame, cometa.grade, cometa.self], [kids.Cometa.id, 'lumi', 'basico', 5, false]);
  assert.ok(cometa.level > 1, 'el nivel sale de la experiencia');
  assert.match(cometa.lastPlayedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(body.accounts.find((account) => account.username === 'Pulpo').lastPlayedAt, null, 'nunca ha jugado');
  assert.equal(JSON.stringify(body).includes('hash'), false, 'ningún secreto');
});

test('buscar (sin distinguir mayúsculas ni tildes), filtrar por curso, ordenar y pasar páginas', async (t) => {
  const srv = await start(t);
  const { profe, headers } = await classroom(srv);
  const list = async (query) => {
    const res = await profe.client.get(`/api/adults/accounts?${new URLSearchParams(query)}`, headers);
    assert.equal(res.status, 200, res.text);
    return res.body;
  };
  assert.deepEqual(names(await list({ q: 'LUNA' })), ['Luna_7', 'LúnaRoja']);
  assert.deepEqual(names(await list({ q: 'lúna_' })), ['Luna_7'], 'el guion bajo se busca tal cual (no es comodín)');
  assert.deepEqual(names(await list({ q: '%' })), [], 'el % tampoco es comodín');
  assert.deepEqual(names(await list({ q: 'profe' })), [], 'las cuentas de profe no salen ni buscándolas');
  assert.deepEqual(names(await list({ grade: '3' })), ['Luna_7', 'LúnaRoja']);
  assert.deepEqual(names(await list({ sort: 'createdAt', dir: 'desc' })), ['Zorro', 'Pulpo', 'Astro_Max', 'Cometa', 'LúnaRoja', 'Luna_7']);
  assert.deepEqual(names(await list({ sort: 'level', dir: 'desc' })).slice(0, 3), ['Cometa', 'Zorro', 'Luna_7']);
  assert.deepEqual(names(await list({ sort: 'grade' })).slice(0, 2), ['Astro_Max', 'Zorro']);
  assert.deepEqual(names(await list({ sort: 'lastPlayedAt', dir: 'desc' })).slice(0, 2), ['Cometa', 'Luna_7'], 'los que nunca han jugado, al final');
  assert.deepEqual(names(await list({ sort: 'lastPlayedAt', dir: 'asc' })).slice(0, 2), ['Luna_7', 'Cometa']);

  const page1 = await list({ pageSize: '4' });
  const page2 = await list({ pageSize: '4', page: '2' });
  assert.deepEqual([page1.pages, page1.total, names(page1).length, names(page2).length], [2, 6, 4, 2]);
  assert.deepEqual([...names(page1), ...names(page2)], names(await list({})));
  assert.equal((await list({ pageSize: '4', page: '9' })).page, 2, 'una página que no existe da la última');

  for (const query of [{ sort: 'password' }, { dir: 'arriba' }, { pageSize: '0' }, { pageSize: String(ADULT_RULES.accountsPageMax + 1) }, { page: '0' }, { grade: '7' }, { q: 'x'.repeat(41) }]) {
    const res = await profe.client.get(`/api/adults/accounts?${new URLSearchParams(query)}`, headers);
    assert.deepEqual(errorOf(res).slice(0, 2), [400, 'validation'], JSON.stringify(query));
  }
});

test('la propia cuenta sale marcada (self) y nunca se puede borrar desde aquí', async (t) => {
  const srv = await start(t);
  const kid = await srv.registerUser({ username: 'NinoEnCasa' });
  const sister = await srv.registerUser({ username: 'Hermana' });
  const headers = await srv.adultHeaders(kid.client);
  const { body } = await kid.client.get('/api/adults/accounts', headers);
  assert.deepEqual(body.accounts.map((account) => [account.username, account.self]), [['Hermana', false], ['NinoEnCasa', true]]);
  const self = await kid.client.post('/api/adults/accounts/delete', { userIds: [sister.id, kid.id], confirm: DELETE_CONFIRM_WORD }, headers);
  assert.deepEqual([...errorOf(self), self.body.error.details.field], [400, 'validation', 'self', 'userIds']);
  assert.ok(srv.services.users.getById(kid.id) && srv.services.users.getById(sister.id), 'no se ha borrado ninguna');
});

test('sin sesión de adulto (o con la de otra cuenta), 403; sin sesión de jugador, 401', async (t) => {
  const srv = await start(t);
  const { profe, kids, headers } = await classroom(srv);
  const body = { userIds: [kids.Pulpo.id], confirm: DELETE_CONFIRM_WORD };
  assert.deepEqual(errorOf(await profe.client.get('/api/adults/accounts')), [403, 'adult_required', 'missing']);
  assert.deepEqual(errorOf(await profe.client.post('/api/adults/accounts/delete', body)), [403, 'adult_required', 'missing']);
  assert.deepEqual(errorOf(await profe.client.post('/api/adults/accounts/delete', body, { headers: { 'x-adult-token': 'A'.repeat(43) } })), [403, 'adult_required', 'invalid']);
  assert.deepEqual(errorOf(await kids.Zorro.client.post('/api/adults/accounts/delete', body, headers)), [403, 'adult_required', 'invalid'], 'el token de otra cuenta no vale');
  assert.deepEqual(errorOf(await kids.Zorro.client.get('/api/adults/accounts', headers)), [403, 'adult_required', 'invalid']);
  assert.deepEqual(errorOf(await srv.client().post('/api/adults/accounts/delete', body, headers)), [401, 'unauthorized', undefined]);
  // Con una sesión de adulto caducada, tampoco.
  srv.advanceTime(ADULT_RULES.sessionMs + 1000);
  assert.deepEqual(errorOf(await profe.client.post('/api/adults/accounts/delete', body, headers)), [403, 'adult_required', 'expired']);
  assert.ok(srv.services.users.getById(kids.Pulpo.id), 'sigue existiendo');
});

test('validación del borrado: confirmación, lista de 1 a 50 ids enteros sin repetir; profes nunca (todo o nada)', async (t) => {
  const srv = await start(t);
  const { profe, otherTeacher, kids, headers } = await classroom(srv);
  const del = (body) => profe.client.post('/api/adults/accounts/delete', body, headers);
  const fieldOf = (res) => [res.status, res.body?.error?.details?.field];
  assert.deepEqual(fieldOf(await del({ userIds: [kids.Pulpo.id] })), [400, 'confirm']);
  assert.deepEqual(fieldOf(await del({ userIds: [kids.Pulpo.id], confirm: 'borrar' })), [400, 'confirm']);
  for (const userIds of [undefined, [], 'todos', [String(kids.Pulpo.id)], [1.5], [0], [kids.Pulpo.id, kids.Pulpo.id], Array.from({ length: ADULT_RULES.accountsDeleteMax + 1 }, (_, i) => i + 1000)]) {
    assert.deepEqual(fieldOf(await del({ userIds, confirm: DELETE_CONFIRM_WORD })), [400, 'userIds'], JSON.stringify(userIds));
  }
  const teacher = await del({ userIds: [kids.Pulpo.id, otherTeacher.id], confirm: DELETE_CONFIRM_WORD });
  assert.deepEqual([...errorOf(teacher), teacher.body.error.details.userIds], [400, 'validation', 'teacher', [otherTeacher.id]]);
  assert.ok(srv.services.users.getById(kids.Pulpo.id), 'todo o nada: el alumno de la misma petición sigue ahí');
  assert.ok(srv.services.users.getById(otherTeacher.id));
  assert.deepEqual(errorOf(await del({ userIds: [profe.id], confirm: DELETE_CONFIRM_WORD })), [400, 'validation', 'self']);
  // Una cuenta que ya no existe (doble clic, otra pestaña) no es un error.
  const gone = await del({ userIds: [999_999], confirm: DELETE_CONFIRM_WORD });
  assert.deepEqual(gone.body, { ok: true, deleted: 0, deletedIds: [], notFound: [999_999] });
});

test('borrar varias: el mismo borrado completo de cuenta (todas las tablas, sesiones y WebSockets), y al log solo cuántas', async (t) => {
  const { log, infos } = captureLog();
  const srv = await start(t, { log });
  const { profe, kids, headers } = await classroom(srv);
  const victims = [kids.Luna_7, kids.Astro_Max];
  const keep = kids.Cometa;
  // Datos repartidos: amistad con quien se queda, partida, dato suelto y un paquete propio.
  const now = srv.ctx.now();
  srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, 'accepted', ?)")
    .run(Math.min(victims[0].id, keep.id), Math.max(victims[0].id, keep.id), keep.id, now);
  srv.services.users.setData(victims[1].id, 'test:nota', { hola: 'mundo' });
  srv.services.users.setTeacher(victims[1].id, true);
  srv.services.customPacks.create(victims[1].id, { name: 'Paquete que se irá' });
  srv.services.users.setTeacher(victims[1].id, false); // un paquete de antes, de cuando los hacía cualquiera
  const before = victims.map((victim) => srv.services.accountData.remainingRows(victim.id));
  for (const left of before) assert.ok(Object.keys(left).length >= 5, `tiene datos en varias tablas: ${Object.keys(left)}`);
  const sockets = await Promise.all(victims.map((victim) => srv.connectWs({ client: victim.client })));
  const otherDevice = await srv.login(victims[0].username);

  const res = await profe.client.post('/api/adults/accounts/delete', { userIds: victims.map((v) => v.id), confirm: DELETE_CONFIRM_WORD }, headers);
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.body, { ok: true, deleted: 2, deletedIds: victims.map((v) => v.id), notFound: [] });

  for (const victim of victims) {
    assert.deepEqual(srv.services.accountData.remainingRows(victim.id), {}, `${victim.username}: no queda ni una fila`);
    assert.equal(srv.services.users.getById(victim.id), null);
    assert.equal((await victim.client.get('/api/me')).status, 401, 'su sesión ya no vale');
  }
  assert.equal((await otherDevice.get('/api/me')).status, 401, 'tampoco en otros dispositivos');
  for (const socket of sockets) assert.deepEqual(await socket.closed, { code: 4002, reason: 'account_deleted' });
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM friends WHERE user_a = ? OR user_b = ?').get(keep.id, keep.id).n, 0, 'la amistad se va con la cuenta');
  assert.ok(srv.services.users.getById(keep.id), 'los demás siguen');
  // Los apodos quedan libres.
  assert.equal((await srv.client().get('/api/auth/available?username=Luna_7')).body.available, true);

  // El log dice cuántas, sin apodos.
  const line = infos.find((entry) => /cuentas de alumno borradas desde la pestaña Cuentas/.test(entry));
  assert.match(line, /: 2 cuentas de alumno borradas/);
  for (const victim of victims) assert.equal(infos.some((entry) => entry.includes(victim.username)), false);

  // La lista ya no las tiene, y la profe sigue dentro.
  const after = (await profe.client.get('/api/adults/accounts', headers)).body;
  assert.deepEqual([after.total, names(after).includes('Luna_7'), names(after).includes('Astro_Max')], [4, false, false]);
});

test('el borrado en lote tiene un límite de peticiones por adulto', async (t) => {
  const srv = await startTestServer({ rateLimits: true, config: { ADULT_PASSWORD: TEST_ADULT_PASSWORD } });
  t.after(() => srv.close());
  const profe = await srv.registerUser();
  const headers = await srv.adultHeaders(profe.client);
  const results = [];
  for (let i = 0; i < 21; i++) results.push(await profe.client.post('/api/adults/accounts/delete', { userIds: [900_000 + i], confirm: DELETE_CONFIRM_WORD }, headers));
  assert.equal(results.slice(0, 20).every((res) => res.status === 200), true);
  assert.deepEqual(errorOf(results[20]).slice(0, 2), [429, 'rate_limited']);
});
