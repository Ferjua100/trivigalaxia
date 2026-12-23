// Contraseñas puestas por un adulto que se pueden volver a ver (docs/CONTROL.md §1.5): ver, crear en bloque, permisos, y que
// ninguna vía de cambio deje a la vista una contraseña que ya no abre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KEY_FILENAME } from '../../server/auth/visiblePasswords.js';
import { createServer } from '../../server/index.js';
import { ADULT_RULES } from '../../server/services/adults.js';
import { backupDatabase } from '../../tools/backup-db.mjs';
import { resetPassword as resetWithTool } from '../../tools/reset-password.mjs';
import { createClient, startTestServer, TEST_ADULT_PASSWORD, TEST_PASSWORD } from '../helpers.js';
import { fails, ok } from '../solo-kit.js';

const NEW_PASSWORD = 'cometa-azul-47';

async function setup(t, { pupils = 1, config = {}, ...opts } = {}) {
  const lines = [];
  const keep = (...args) => lines.push(args.map((arg) => arg?.stack ?? String(arg)).join(' '));
  const srv = await startTestServer({ ...opts, config: { log: { debug: keep, info: keep, warn: keep, error: keep }, ...config } });
  t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true });
  const kids = [];
  for (let i = 0; i < pupils; i++) kids.push(await srv.registerUser());
  const headers = await srv.adultHeaders(teacher.client);
  const post = (path, body, extra = headers) => teacher.client.post(`/api/adults/accounts${path}`, body, extra);
  return {
    srv, lines, teacher, kids, headers,
    set: (id, newPassword = NEW_PASSWORD) => ok(post(`/${id}/password`, { newPassword })),
    view: (userIds, extra) => post('/passwords/view', { userIds }, extra),
    create: (userIds, extra) => post('/passwords', { userIds }, extra),
    list: async (query = '') => (await ok(teacher.client.get(`/api/adults/accounts${query}`, headers))).accounts,
    login: (username, password) => srv.client().post('/api/auth/login', { username, password }),
  };
}

test('la que pone el adulto se vuelve a ver, de una en una y por POST; la que eligió el alumno, no', async (t) => {
  const { srv, lines, kids: [one, two], teacher, headers, set, view, list } = await setup(t, { pupils: 2 });
  assert.deepEqual((await list()).map((a) => a.password), ['own', 'own']);
  await set(one.id);
  const listed = await teacher.client.get('/api/adults/accounts', headers);
  assert.deepEqual(Object.fromEntries(listed.body.accounts.map((a) => [a.id, a.password])), { [one.id]: 'visible', [two.id]: 'own' });
  assert.equal(listed.text.includes(NEW_PASSWORD), false, 'la lista dice el estado, no la contraseña');

  const res = await view([one.id, two.id]);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(res.body, { accounts: [{ id: one.id, username: one.username, alias: null, password: NEW_PASSWORD }], unavailable: [{ id: two.id, reason: 'own' }] });
  assert.equal((await teacher.client.get(`/api/adults/accounts/passwords/view?userIds=${one.id}`, headers)).status, 404, 'nada por GET');

  assert.match(lines.join('\n'), /1 contraseña de alumno vista desde la pestaña Cuentas/, 'verlas deja rastro, sin decir de quién');
  assert.equal(lines.join('\n').includes(one.username), false);
  // Una copia estropeada no se anuncia como visible.
  const { sealed } = srv.db.prepare('SELECT sealed FROM adult_set_passwords WHERE user_id = ?').get(one.id);
  const put = srv.db.prepare('UPDATE adult_set_passwords SET sealed = ? WHERE user_id = ?');
  put.run(Buffer.alloc(1), one.id);
  assert.equal((await list()).find((a) => a.id === one.id).password, 'unreadable');
  put.run(sealed, one.id);

  // Ni en la base, ni en el registro, ni en la descarga de datos.
  for (const table of ['users', 'adult_set_passwords', 'user_kv', 'app_kv']) {
    for (const row of srv.db.prepare(`SELECT * FROM ${table}`).all()) for (const value of Object.values(row)) assert.equal(String(value).includes(NEW_PASSWORD), false, table);
  }
  assert.equal(lines.join('\n').includes(NEW_PASSWORD), false);
  const exported = srv.services.accountData.exportUser(one.id);
  assert.deepEqual(Object.keys(exported.tables.adult_set_passwords[0]), ['user_id', 'created_at']);
});

test('cada vía de cambio borra la copia: nunca se enseña una contraseña que ya no abre', async (t) => {
  const { srv, kids: [kid], set, view, list, login } = await setup(t);
  const other = 'elegida-por-mi-9';
  const enter = async (password) => { const c = srv.client(); await ok(c.post('/api/auth/login', { username: kid.username, password })); return c; };
  const ways = {
    'el alumno, en Ajustes': async (c) => { await ok(c.post('/api/me/password', { currentPassword: NEW_PASSWORD, newPassword: other })); },
    'con el código de recuperación': async () => { ({ recoveryCode: kid.recoveryCode } = await ok(srv.client().post('/api/auth/recover', { username: kid.username, recoveryCode: kid.recoveryCode, newPassword: other }))); },
    'Zona de adultos › Cuenta': async (c) => { await ok(c.post('/api/adults/password', { newPassword: other }, await srv.adultHeaders(c))); },
    'la herramienta del servidor': async () => { await resetWithTool({ dataDir: srv.config.DATA_DIR, username: kid.username, password: other, scryptCost: 1024 }); },
  };
  for (const [name, change] of Object.entries(ways)) {
    await set(kid.id);
    assert.equal((await ok(view([kid.id]))).accounts[0].password, NEW_PASSWORD, name);
    const client = await enter(NEW_PASSWORD);
    await change(client);
    assert.deepEqual(await ok(view([kid.id])), { accounts: [], unavailable: [{ id: kid.id, reason: 'own' }] }, name);
    assert.equal((await list())[0].password, 'own', name);
    await ok(login(kid.username, other));
  }

  // Otra puesta por el adulto sustituye a la anterior; ponerse la misma en Ajustes también cuenta como elegida.
  await set(kid.id, 'primera-verde-22');
  await set(kid.id, 'segunda-verde-33');
  assert.equal((await ok(view([kid.id]))).accounts[0].password, 'segunda-verde-33');
  const client = await enter('segunda-verde-33');
  await ok(client.post('/api/me/password', { currentPassword: 'segunda-verde-33', newPassword: 'segunda-verde-33' }));
  assert.equal((await list())[0].password, 'own');

  // Un código de recuperación nuevo no cambia la contraseña: la copia sigue.
  await set(kid.id);
  await srv.ctx.auth.newRecoveryCode(kid.id);
  assert.equal((await list())[0].password, 'visible');

  // Si pasa a ser de profe se olvida para siempre, y al borrar la cuenta no queda nada.
  srv.services.users.setTeacher(kid.id, true);
  srv.services.users.setTeacher(kid.id, false);
  assert.equal((await list())[0].password, 'own');
  await set(kid.id);
  srv.services.accountData.deleteUser(kid.id);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM adult_set_passwords').get().n, 0);
  assert.deepEqual((await ok(view([kid.id]))).unavailable, [{ id: kid.id, reason: 'not_found' }]);
});

/** Hace `action` justo mientras el servidor calcula el hash que cumple `match`, dentro de la petición que lanza `start`. */
async function meanwhile(srv, match, start, action) {
  const { passwords } = srv.ctx.auth;
  const { hash } = passwords;
  let reached, resume;
  const paused = new Promise((resolve) => { reached = resolve; });
  const gate = new Promise((resolve) => { resume = resolve; });
  passwords.hash = async (text) => { if (match(text)) { reached(); await gate; } return hash(text); };
  try {
    const request = start();
    await paused;
    await action();
    resume();
    return await request;
  } finally { resume(); passwords.hash = hash; }
}

test('la que pone el adulto no la pisa un cambio que ya estaba en marcha con la contraseña de antes', async (t) => {
  const { srv, kids: [kid], set, view, list, login } = await setup(t);
  const other = 'elegida-por-mi-9';
  const isOther = (text) => text === other;
  const adultWins = async (name) => {
    assert.equal((await ok(view([kid.id]))).accounts[0]?.password, NEW_PASSWORD, name);
    await ok(login(kid.username, NEW_PASSWORD));
    await fails(login(kid.username, other), 401, 'invalid_credentials');
  };
  const settings = await meanwhile(srv, isOther, () => kid.client.post('/api/me/password', { currentPassword: TEST_PASSWORD, newPassword: other }), () => set(kid.id));
  assert.equal(settings.status, 400);
  assert.equal(settings.body.error.details.field, 'currentPassword');
  await adultWins('Ajustes');

  const client = await srv.login(kid.username, NEW_PASSWORD);
  const headers = await srv.adultHeaders(client);
  assert.equal((await meanwhile(srv, isOther, () => client.post('/api/adults/password', { newPassword: other }, headers), () => set(kid.id))).status, 409);
  await adultWins('Zona de adultos › Cuenta');

  // El código de recuperación sigue valiendo, así que manda quien llega el último; pero todo de una vez: si queda abierta la
  // sesión de la recuperación, la contraseña es la suya. Y el mismo código, a la vez, solo vale una vez.
  const recovering = srv.client(), again = srv.client();
  const recover = (c) => c.post('/api/auth/recover', { username: kid.username, recoveryCode: kid.recoveryCode, newPassword: other });
  const [first, second] = await meanwhile(srv, (text) => !isOther(text) && text !== NEW_PASSWORD, () => Promise.all([recover(recovering), recover(again)]), () => set(kid.id));
  assert.deepEqual([first.status, second.status].sort(), [200, 401]);
  assert.equal((await (first.status === 200 ? recovering : again).get('/api/me')).status, 200);
  assert.equal((await list())[0].password, 'own');
  await ok(login(kid.username, other));
});

test('un espacio en la punta no se ve en la tarjeta: no se admite en las que pone el adulto', async (t) => {
  const { srv, teacher, headers, kids: [kid], set } = await setup(t);
  for (const newPassword of [' hola-22', 'hola-22 ', '      ', 'hola-22\u00a0']) {
    const error = await fails(teacher.client.post(`/api/adults/accounts/${kid.id}/password`, { newPassword }, headers), 400, 'validation');
    assert.equal(error.details.field, 'newPassword');
  }
  assert.equal((await srv.login(kid.username)) !== null, true, 'sigue con la suya');
  await set(kid.id, 'dos palabras 22');
});

test('hash y copia van juntos: si la copia falla, la contraseña de antes sigue valiendo', async (t) => {
  const { srv, kids: [kid], set, view, login } = await setup(t);
  await set(kid.id);
  const { visiblePasswords } = srv.ctx.auth;
  const { save } = visiblePasswords;
  visiblePasswords.save = () => { throw new Error('disco lleno'); };
  await assert.rejects(srv.services.adults.resetPassword({ id: 0 }, kid.id, 'otra-distinta-9'), /disco lleno/);
  visiblePasswords.save = save;
  assert.equal((await ok(view([kid.id]))).accounts[0].password, NEW_PASSWORD);
  await ok(login(kid.username, NEW_PASSWORD));
});

test('solo con la zona de adultos abierta, y nunca de profes, administración ni la propia', async (t) => {
  const { srv, teacher, kids: [kid], set, view, create, headers } = await setup(t, { config: { ADMIN_USERS: 'LaJefa' } });
  await set(kid.id);
  for (const call of [view, create]) {
    for (const extra of [{}, { headers: { 'x-adult-token': 'inventado' } }]) await fails(call([kid.id], extra), 403, 'adult_required');
    await fails(call([]), 400, 'validation');
    await fails(call([kid.id, kid.id]), 400, 'validation');
    await fails(call([String(kid.id)]), 400, 'validation');
    await fails(call(Array.from({ length: ADULT_RULES.passwordsMax + 1 }, (_, i) => i + 1)), 400, 'validation');
  }
  for (const path of ['', '/view']) {
    assert.equal((await srv.client().post(`/api/adults/accounts/passwords${path}`, { userIds: [kid.id] }, headers)).status, 401);
    await fails(kid.client.post(`/api/adults/accounts/passwords${path}`, { userIds: [kid.id] }, headers), 401, 'unauthorized'); // su sesión se cerró
  }

  const colleague = await srv.registerUser({ teacher: true });
  const hash = await srv.ctx.auth.passwords.hash(TEST_PASSWORD);
  const admin = srv.services.users.create({ username: 'LaJefa', passwordHash: hash, recoveryHash: 'x', grade: 3, avatar: 'lumi' });
  // Aunque hubiera una copia guardada de esas cuentas.
  for (const id of [teacher.id, colleague.id, admin.id]) srv.ctx.auth.visiblePasswords.save(id, 'no-se-puede-ver');
  const ids = [teacher.id, colleague.id, admin.id];
  const blocked = ids.map((id) => ({ id, reason: 'protected_account' }));
  assert.deepEqual(await ok(view(ids)), { accounts: [], unavailable: blocked });
  assert.deepEqual(await ok(create(ids)), { created: [], kept: [], failed: blocked });
  assert.equal((await srv.login(colleague.username)) !== null, true, 'su contraseña no ha cambiado');
  const accounts = (await ok(teacher.client.get('/api/adults/accounts', headers))).accounts;
  assert.equal(accounts.find((a) => a.username === 'LaJefa').password, null);
  srv.services.adults.init();
  assert.equal(srv.ctx.auth.visiblePasswords.read(admin.id), null, 'al arrancar se olvida la de quien ahora es de administración');
});

test('en bloque: nuevas y distintas para quien no tiene una visible, sin tocar las demás, con informe y sin bloquear el servidor', async (t) => {
  const { srv, lines, teacher, kids, set, view, create, login } = await setup(t, { pupils: 6 });
  const [known, ...rest] = kids;
  await set(known.id);
  const known2 = await srv.login(known.username, NEW_PASSWORD);
  const ws = await srv.connectWs({ client: rest[0].client });
  await ws.waitFor('hello');
  const convert = rest.at(-1);   // se hace profe mientras se calculan los hashes
  let running = 0, most = 0;
  const { passwords } = srv.ctx.auth;
  const { hash } = passwords;
  passwords.hash = async (text) => {
    running++;
    most = Math.max(most, running);
    if (srv.ctx.auth.visiblePasswords.all().size === rest.length) srv.services.users.setTeacher(convert.id, true);
    try { return await hash(text); } finally { running--; }
  };
  const ids = [...kids.map((kid) => kid.id), 99999];
  const [first, second] = await Promise.all([create(ids), create(ids)]);   // doble clic
  passwords.hash = hash;
  assert.equal(most, 1, 'los hashes, de uno en uno');
  assert.equal(first.headers.get('cache-control'), 'no-store');
  const failed = [{ id: convert.id, reason: 'protected_account' }, { id: 99999, reason: 'not_found' }];
  assert.deepEqual(first.body, { created: rest.slice(0, -1).map((kid) => kid.id), kept: [known.id], failed });
  assert.deepEqual(second.body, { created: [], kept: kids.slice(0, -1).map((kid) => kid.id), failed }, 'repetirlo no cambia nada');

  const { accounts } = await ok(view(ids));
  assert.equal(new Set(accounts.map((a) => a.password)).size, 5, 'ninguna repetida');
  for (const { username, password } of accounts) {
    if (username !== known.username) assert.match(password, /^[a-z]+-[a-z]+-[2-9]{2}$/);
    await ok(login(username, password));
  }
  assert.equal((await known2.get('/api/me')).status, 200, 'a quien ya tenía una visible no se le cierra la sesión');
  assert.equal((await rest[0].client.get('/api/me')).status, 401);
  assert.equal((await ws.closed).code, 4002);
  await ok(login(convert.username, TEST_PASSWORD));
  assert.equal((await teacher.client.get('/api/me')).status, 200);
  const log = lines.join('\n');
  assert.match(log, /4 contraseñas nuevas en bloque/);
  for (const { username, password } of accounts) for (const secret of [username, password]) assert.equal(log.includes(secret), false);
});

test('en bloque: si uno falla por un error, los demás siguen y el suyo no cambia', async (t) => {
  const { srv, kids, view, create, login } = await setup(t, { pupils: 3 });
  const { visiblePasswords } = srv.ctx.auth;
  const { save } = visiblePasswords;
  visiblePasswords.save = (id, text) => { if (id === kids[1].id) throw new Error('disco lleno'); return save(id, text); };
  const report = await ok(create(kids.map((kid) => kid.id)));
  visiblePasswords.save = save;
  assert.deepEqual(report, { created: [kids[0].id, kids[2].id], kept: [], failed: [{ id: kids[1].id, reason: 'error' }] });
  await ok(login(kids[1].username, TEST_PASSWORD));
  assert.equal((await kids[1].client.get('/api/me')).status, 200);
  assert.deepEqual((await ok(view([kids[1].id]))).unavailable, [{ id: kids[1].id, reason: 'own' }]);
});

test('en bloque: si a quien lo pidió se le retira el permiso, se para ahí; que se le acabe el tiempo no lo corta', async (t) => {
  const { srv, lines, teacher, kids, create } = await setup(t, { pupils: 4 });
  const ids = kids.map((kid) => kid.id);
  const saved = () => srv.ctx.auth.visiblePasswords.all().size;
  /** Lanza el bloque y hace `action` mientras se calcula el hash del segundo alumno. */
  const during = (action) => { let n = 0; return meanwhile(srv, () => ++n === 2, () => create(ids), action); };
  const reset = () => srv.db.prepare('DELETE FROM adult_set_passwords').run();

  const { adults } = srv.services;
  const token = (await srv.adultHeaders(teacher.client)).headers['x-adult-token'];   // la que se queda cuando cambia la de adultos
  const cut = await during(() => adults.changePassword({ id: teacher.id }, token, { currentPassword: TEST_ADULT_PASSWORD, newPassword: 'otra-de-adultos-1' }));
  assert.equal(cut.status, 403);
  assert.equal(cut.body.error.code, 'adult_required');
  assert.equal(saved(), 1, 'solo la que ya estaba puesta');
  assert.match(lines.join('\n'), /1 contraseña nueva en bloque/);

  const mine = { headers: { 'x-adult-token': token } };
  const again = (action) => { let n = 0; return meanwhile(srv, () => ++n === 2, () => create(ids, mine), action); };
  const { now } = srv.ctx;
  try {
    const late = await again(() => { srv.ctx.now = () => now() + ADULT_RULES.sessionMs + 1000; });
    assert.equal(late.status, 200);
    assert.equal(late.body.created.length, 3);
  } finally { srv.ctx.now = now; }
  reset();
  assert.equal((await again(() => srv.services.accountData.deleteUser(teacher.id))).status, 403);
  assert.equal(saved(), 1, 'sin cuenta no sigue');
});

test('en bloque: varios profes a la vez se alternan; quien pide una no espera a que acabe una clase entera', async (t) => {
  const { srv, kids, create } = await setup(t, { pupils: 9 });
  const colleague = await srv.registerUser({ teacher: true });
  const headers = await srv.adultHeaders(colleague.client);
  const all = [];
  const first = meanwhile(srv, () => all.push(1) === 1, () => create(kids.slice(0, 8).map((kid) => kid.id)), async () => {
    all.other = colleague.client.post('/api/adults/accounts/passwords', { userIds: [kids[8].id] }, headers).then((res) => { all.done = srv.ctx.auth.visiblePasswords.all().size; return res; });
    await new Promise((resolve) => { setTimeout(resolve, 60); });   // que llegue la segunda petición
  });
  assert.deepEqual((await ok(first)).created.length, 8);
  assert.deepEqual((await ok(all.other)).created, [kids[8].id]);
  assert.ok(all.done < 8, `acabó cuando iban ${all.done} de 9`);
});

test('filtro por clase: solo las del profe que mira, con el «nombre en clase» que puso él', async (t) => {
  const { srv, teacher, kids: [one, two, three], headers, set, view, list } = await setup(t, { pupils: 3 });
  const other = await srv.registerUser({ teacher: true });
  const mine = srv.services.groups.create(teacher.id, { name: 'Quinto A' });
  const theirs = srv.services.groups.create(other.id, { name: 'Sexto B' });
  for (const [kid, group] of [[one, mine], [two, mine], [two, theirs], [three, theirs]]) srv.services.groups.join(srv.services.users.getById(kid.id), group.code, 'ip');
  srv.services.groups.setAlias(teacher.id, mine.id, one.id, 'Marta');
  srv.services.groups.setAlias(other.id, theirs.id, two.id, 'Secreto');
  const accounts = await list(`?groupId=${mine.id}`);
  assert.deepEqual(accounts.map((a) => [a.id, a.alias]).sort(), [[one.id, 'Marta'], [two.id, null]].sort());
  await set(one.id);
  assert.equal((await ok(view([one.id]))).accounts[0].alias, 'Marta');
  // El buscador también mira el nombre en clase: el suyo, no el de otro profe.
  for (const [q, found] of [['mártA', [one.id]], ['secreto', []], [two.username, [two.id]], ['%', []]]) assert.deepEqual((await list(`?q=${encodeURIComponent(q)}`)).map((a) => a.id), found, q);
  assert.deepEqual(await list(`?q=marta&groupId=${mine.id}&grade=6`), []);
  await fails(teacher.client.get(`/api/adults/accounts?groupId=${theirs.id}`, headers), 404, 'not_found');
  await fails(teacher.client.get('/api/adults/accounts?groupId=x', headers), 400, 'validation');
  const parent = await srv.login(three.username);
  const asParent = await srv.adultHeaders(parent);
  await fails(parent.get(`/api/adults/accounts?groupId=${mine.id}`, asParent), 403, 'teacher_required');
  assert.deepEqual((await ok(parent.get('/api/adults/accounts?q=marta', asParent))).accounts, []);
  assert.ok((await ok(parent.get('/api/adults/accounts', asParent))).accounts.every((a) => a.alias === null), 'el nombre en clase solo lo ve quien lo puso');
});

test('límites de frecuencia propios al ver y al crear en bloque', async (t) => {
  const { view, create } = await setup(t, { rateLimits: true });
  for (const [call, max] of [[view, 120], [create, 20]]) {
    let done = 0;
    while (done < 300 && (await call([99999])).status === 200) done++;
    assert.equal(done, max);
    await fails(call([99999]), 429, 'rate_limited');
  }
});

test('la clave: archivo aparte con permisos 600, fuera de la copia de seguridad; perdida, cambiada o rota = «no se puede ver»', async (t) => {
  const { srv, lines: srvLines, teacher, kids: [kid, second], set, view } = await setup(t, { pupils: 2 });
  await set(kid.id);
  const dataDir = srv.config.DATA_DIR;
  const file = join(dataDir, KEY_FILENAME);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const key = readFileSync(file, 'utf8');
  assert.match(key, /^[0-9a-f]{64}\n$/);
  assert.equal((await ok(view([kid.id]))).accounts.length, 1);
  const backup = await backupDatabase({ dataDir });
  assert.deepEqual(readdirSync(join(dataDir, 'backups')), [backup.file.split('/').at(-1)]);
  assert.equal(readFileSync(backup.file).includes(key.trim()), false, 'la clave no está en la copia');

  // Borrada con el juego en marcha: al poner la siguiente se vuelve a escribir la misma.
  rmSync(file);
  await set(kid.id);
  assert.equal(readFileSync(file, 'utf8'), key);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.match(srvLines.join('\n'), /se ha vuelto a crear con la misma clave/);

  // El mismo DATA_DIR con otra clave: otro servidor encima de los mismos datos.
  await srv.server.close();
  const lines = [];
  const log = { debug() {}, info() {}, warn: (...a) => lines.push(a.join(' ')), error: (...a) => lines.push(a.join(' ')) };
  const restart = async (run) => {
    const again = await createServer({ PORT: 0, HOST: '127.0.0.1', NODE_ENV: 'test', DATA_DIR: dataDir, CONTENT_DIR: srv.config.CONTENT_DIR, SCRYPT_COST: 1024, RATE_LIMITS: false, ADULT_PASSWORD: TEST_ADULT_PASSWORD, log });
    try {
      const { url } = await again.listen();
      const client = createClient(url);
      await ok(client.post('/api/auth/login', { username: teacher.username, password: TEST_PASSWORD }));
      const { adultToken } = await ok(client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }));
      const extra = { headers: { 'x-adult-token': adultToken } };
      const stateOf = async (id) => (await ok(client.get('/api/adults/accounts', extra))).accounts.find((a) => a.id === id).password;
      await run({ again, url, stateOf, post: (path, body) => client.post(`/api/adults/accounts${path}`, body, extra) });
    } finally { await again.close(); }
  };

  rmSync(file);
  await restart(async ({ url, stateOf, post }) => {
    assert.notEqual(readFileSync(file, 'utf8'), key, 'se crea otra');
    assert.match(lines.join('\n'), /Hay 1 contraseña de alumno guardada con otra clave/);
    assert.equal(await stateOf(kid.id), 'unreadable');
    assert.deepEqual(await ok(post('/passwords/view', { userIds: [kid.id] })), { accounts: [], unavailable: [{ id: kid.id, reason: 'unreadable' }] });
    await ok(createClient(url).post('/api/auth/login', { username: kid.username, password: NEW_PASSWORD }));
    // En las tarjetas cuenta como «no se puede ver»: recibe una nueva.
    assert.deepEqual((await ok(post('/passwords', { userIds: [second.id] }))).created, [second.id]);
  });

  writeFileSync(file, key);   // vuelve la clave de siempre: se ven las suyas, y no las de la otra
  await restart(async ({ stateOf }) => assert.deepEqual([await stateOf(kid.id), await stateOf(second.id)], ['visible', 'unreadable']));

  writeFileSync(file, 'esto no es una clave');
  await restart(async ({ stateOf }) => {
    assert.equal(await stateOf(kid.id), 'unreadable');
    assert.ok(readdirSync(dataDir).includes(`${KEY_FILENAME}.no-valida`));
    assert.match(lines.join('\n'), /no es una clave válida/);
  });

  // Sin poder leerla ni crearla (aquí, una carpeta en su sitio): poner contraseñas funciona; las tarjetas no cambian nada.
  rmSync(file);
  renameSync(join(dataDir, 'backups'), file);
  await restart(async ({ url, stateOf, post }) => {
    assert.equal(await stateOf(kid.id), 'unreadable');
    assert.equal((await fails(post('/passwords', { userIds: [kid.id] }), 409, 'conflict')).details.reason, 'no_password_key');
    await ok(createClient(url).post('/api/auth/login', { username: kid.username, password: NEW_PASSWORD }));
    assert.deepEqual(await ok(post(`/${kid.id}/password`, { newPassword: 'otra-distinta-9' })), { ok: true, username: kid.username, visible: false });
    assert.equal(await stateOf(kid.id), 'own', 'no queda ninguna copia de la anterior');
    await ok(createClient(url).post('/api/auth/login', { username: kid.username, password: 'otra-distinta-9' }));
  });
});
