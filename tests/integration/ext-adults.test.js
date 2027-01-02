// Zona de adultos por HTTP: entrada con la contraseña de adultos de la instalación, sesión de adulto, ajustes
// sensibles, exportación de datos y borrado de la cuenta comprobado tabla por tabla. La contraseña de adultos en
// detalle (siembra, límites, cambio, rescate) está en ext-adults-password.test.js; la pestaña Cuentas, en
// ext-adults-accounts.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameDay, gameWeek } from '../../server/lib/dates.js';
import { chessMatch, player } from '../ajedrez-datos-kit.js';
import { fill as fillClan } from '../clan-kit.js';
import { startTestServer, TEST_ADULT_PASSWORD, TEST_PASSWORD } from '../helpers.js';

const MINUTE = 60_000;

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  // Solo los módulos de esta área: otro equipo puede tener un archivo a medio escribir.
  assert.deepEqual(srv.ctx.loader.errors.filter((entry) => /^(customPacks|adults|admin|accountData)\.js$/.test(entry.file)), []);
  return srv;
}

const errorOf = (res) => [res.status, res.body?.error?.code, res.body?.error?.details?.reason];
const adultHeaders = (adultToken) => ({ headers: { 'x-adult-token': adultToken } });

/** Entra en la zona de adultos con la contraseña de adultos y devuelve las cabeceras con la sesión de adulto. */
async function enter(client, password = TEST_ADULT_PASSWORD) {
  const res = await client.post('/api/adults/unlock', { password });
  assert.equal(res.status, 200, res.text);
  return adultHeaders(res.body.adultToken);
}

const SENSITIVE = [
  ['get', '/api/adults/overview'],
  ['patch', '/api/adults/settings', { breakMinutes: 30 }],
  ['patch', '/api/adults/teacher', { enabled: true }],
  ['post', '/api/adults/adult-password', { currentPassword: TEST_ADULT_PASSWORD, newPassword: 'otra-clave-de-adultos' }],
  ['get', '/api/adults/accounts'],
  ['post', '/api/adults/accounts/delete', { userIds: [1], confirm: 'BORRAR' }],
  ['post', '/api/adults/accounts/1/password', { newPassword: 'otraClave99' }],
  ['post', '/api/adults/accounts/passwords/view', { userIds: [1] }],
  ['post', '/api/adults/accounts/passwords', { userIds: [1] }],
  ['post', '/api/adults/recovery-code', {}],
  ['post', '/api/adults/password', { newPassword: 'otraClave99' }],
  ['get', '/api/adults/learning'],
  ['get', '/api/adults/export'],
  ['post', '/api/adults/delete-account', { password: TEST_PASSWORD }],
];
const callSensitive = (client, [method, path, body], opts) => (method === 'get' ? client.get(path, opts) : client[method](path, body, opts));

// ───────────────────────── entrada ─────────────────────────

test('hace falta sesión de jugador para toda la zona', async (t) => {
  const srv = await start(t);
  const anon = srv.client();
  for (const res of [await anon.get('/api/adults/status'), await anon.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }), await anon.get('/api/adults/export'), await anon.get('/api/adults/accounts')]) {
    assert.deepEqual(errorOf(res), [401, 'unauthorized', undefined]);
  }
});

test('se entra con la contraseña de adultos: abre la sesión de adulto de 10 minutos', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  assert.deepEqual((await client.get('/api/adults/status')).body, { configured: true, lockedUntil: null, lockScope: null, unlocked: false, expiresAt: null, expiresInSeconds: 0 });
  assert.deepEqual(errorOf(await client.get('/api/adults/overview')), [403, 'adult_required', 'missing']);

  for (const password of [undefined, null, '', '   ']) {
    const res = await client.post('/api/adults/unlock', { password });
    assert.deepEqual([...errorOf(res), res.body.error.details.field, res.body.error.message], [400, 'validation', undefined, 'password', 'Escribe la contraseña de adultos.'], String(password));
  }
  for (const password of [12345678, ['x'], 'x'.repeat(201)]) assert.deepEqual(errorOf(await client.post('/api/adults/unlock', { password })), [400, 'validation', undefined]);
  const wrong = await client.post('/api/adults/unlock', { password: 'no-es-esta-clave' });
  assert.deepEqual([...errorOf(wrong), wrong.body.error.details.field, wrong.body.error.details.attemptsLeft], [400, 'validation', 'wrong_adult_password', 'password', 4]);

  // Los espacios de los extremos no cuentan (teclados del móvil que añaden uno al final).
  const res = await client.post('/api/adults/unlock', { password: ` ${TEST_ADULT_PASSWORD} ` });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(Object.keys(res.body).sort(), ['adultToken', 'expiresAt', 'expiresInSeconds']);
  assert.equal(res.body.expiresInSeconds, 600);
  assert.match(res.body.adultToken, /^[A-Za-z0-9_-]{43}$/);
  const status = (await client.get('/api/adults/status', adultHeaders(res.body.adultToken))).body;
  assert.deepEqual([status.configured, status.unlocked, status.expiresAt, status.expiresInSeconds], [true, true, res.body.expiresAt, 600]);
  assert.equal((await client.get('/api/adults/overview', adultHeaders(res.body.adultToken))).status, 200);
  const again = await enter(client);
  assert.equal((await client.get('/api/adults/overview', again)).status, 200);
  assert.equal((await client.get('/api/adults/overview', adultHeaders(res.body.adultToken))).status, 200, 'la primera sesión sigue viva');
  assert.equal('hasAdultPin' in (await client.get('/api/me')).body.user.permissions, false, 'ya no hay PIN por cuenta');
});

// ───────────────────────── sesión de adulto ─────────────────────────

test('los endpoints sensibles exigen el token de adulto: ausente, inventado, de otro, de otra sesión o caducado', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser();
  const luis = await srv.registerUser();
  const anaAdult = await enter(ana.client);
  const luisAdult = await enter(luis.client);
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
  assert.equal(srv.services.users.getById(ana.id).isTeacher, false, 'sin sesión de adulto no se hace cuenta de profe');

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
  const fresh = await enter(ana.client);
  assert.deepEqual((await ana.client.post('/api/adults/lock', {}, fresh)).body, { ok: true });
  assert.deepEqual(errorOf(await ana.client.get('/api/adults/overview', fresh)), [403, 'adult_required', 'invalid']);
});

// ───────────────────────── ajustes sensibles ─────────────────────────

test('permiso de juego online y aviso de descanso', async (t) => {
  const srv = await start(t);
  const { client, id, username } = await srv.registerUser();
  const adult = await enter(client);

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
  assert.deepEqual((await client.get('/api/me')).body.user.permissions, { online: 'off', breakMinutes: 15 });

  for (const body of [{}, { onlinePermission: 'todo' }, { onlinePermission: 1 }, { breakMinutes: 14 }, { breakMinutes: 1 }, { breakMinutes: 121 }, { breakMinutes: -5 }, { breakMinutes: 30.5 }, { breakMinutes: '30' }, { onlinePermission: 'all', breakMinutes: 500 }]) {
    assert.deepEqual(errorOf(await patch(body)).slice(0, 2), [400, 'validation'], JSON.stringify(body));
  }
  const user = srv.services.users.getById(id);
  assert.deepEqual([user.onlinePermission, user.breakMinutes], ['off', 15], 'un cambio a medias no deja nada escrito');
});

test('nuevo código de recuperación: se enseña una vez y el anterior deja de valer', async (t) => {
  const srv = await start(t);
  const { client, username, recoveryCode } = await srv.registerUser();
  const adult = await enter(client);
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
  const adult = await enter(client);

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
  const adult = await enter(client);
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
  assert.deepEqual(body.byDifficulty.map((d) => [d.difficulty, d.answers]), [[1, 12], [2, 10], [3, 0], [4, 0]]);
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
  services.guides.grant(user.id, 'olmo', 'maps');
  srv.services.emotes.grant(user.id, 'risa', 'logro');
  // los clásicos, con una operación fallada y una partida de dos (docs/CLASICOS.md §8)
  services.classics.noteCalc(user.id, { skill: 'tablas', key: '7x8', fact: '7x8', level: 3, op: { kind: 'tablas', skill: 'tablas', a: 7, b: 8, text: '7 × 8', result: 56, key: '7x8', n: 6 }, ok: false, late: false, ms: 900 });
  services.classics.saveTrack(user.id, { base: 3, level: 3, step: 2 });
  services.classics.settle({ gameId: `partida-${user.id}`, game: 'cards', variant: 'calc', durationMs: 300_000, reason: 'empty', winners: [], people: [{ userId: user.id, seat: 0, acts: 8 }, { userId: friend.id, seat: 1, acts: 8 }] });
  // el ajedrez, con una partida entre los dos y una lección (docs/AJEDREZ.md §8)
  services.classics.settle(chessMatch([player(user, 'w'), player(friend, 'b')]));
  run('INSERT INTO chess_learned (user_id, item, at) VALUES (?, ?, ?)', user.id, 'peon', now);
  services.activity.recordAnswer({ userId: user.id, questionId: 'alfa-1-001', packId: 'alfa', difficulty: 1, correct: false, ms: 900, streak: 0, mode: 'classic', online: false });
  services.activity.recordGame({ userId: user.id, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 7, total: 10, score: 800, maxStreak: 4 });
  run("INSERT INTO custom_images (id, user_id, type, w, h, bytes, created_at, data) VALUES (?, ?, 'image/jpeg', 40, 40, 4, ?, x'ffd8ffd9')", user.id.toString(16).padStart(32, '0'), user.id, now);
  run("INSERT INTO custom_sounds (id, user_id, ms, bytes, created_at, data) VALUES (?, ?, 500, 4, ?, x'00000000')", user.id.toString(16).padStart(32, '0'), user.id, now);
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
  services.users.setTeacher(user.id, true); // los paquetes son cosa de profes
  srv.ctx.auth.visiblePasswords.save(user.id, 'puesta-por-un-adulto-22'); // después: al hacerse profe se borra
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
  // «Mis clases»: una clase suya con deberes y otra del amigo en la que está como alumno, con unos deberes hechos.
  const group = (teacherId) => Number(run('INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', teacherId, 'Clase', '#4F8CFF', `T${teacherId}x${user.id}`, now, now).lastInsertRowid);
  const homework = (groupId) => Number(run(`INSERT INTO homework (group_id, title, difficulty, question_count, due_day, created_at, pack_ids, packs, question_ids, questions)
    VALUES (?, 'Deberes', 1, 5, ?, ?, '["alfa"]', '[]', '["alfa-1-001"]', '[]')`, groupId, day, now).lastInsertRowid);
  const ownGroup = group(user.id);
  homework(ownGroup);
  run("INSERT INTO class_featured_games (group_id, game_id, last_day, set_at) VALUES (?, 'classics', ?, ?)", ownGroup, day, now);      // «Hoy jugamos a esto» (docs/MAPA-JUEGOS.md)
  const friendGroup = group(friend.id);
  run('INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, ?)', friendGroup, user.id, now, day);
  // un dibujo suyo del que han avisado (docs/DIBUJA.md §9.4)
  run("INSERT INTO draw_reports (group_id, user_id, by_id, game_id, sheet, word, log, created_at) VALUES (?, ?, NULL, ?, '1.0', 'sol', '~', ?)", friendGroup, user.id, `partida-${user.id}`, now);
  run("INSERT INTO homework_attempts (homework_id, user_id, number, total, started_at, updated_at, question_order) VALUES (?, ?, 1, 5, ?, ?, '[]')", homework(friendGroup), user.id, now, now);
  // Los deberes nuevos (migración 580)
  const sub = Number(run("INSERT INTO class_subgroups (group_id, name, created_at) VALUES (?, 'Cometa', ?)", friendGroup, now).lastInsertRowid);
  run('INSERT INTO class_subgroup_members (subgroup_id, user_id) VALUES (?, ?)', sub, user.id);
  run('INSERT INTO class_member_prefs (group_id, user_id, shift) VALUES (?, ?, 1)', friendGroup, user.id);
  run("INSERT INTO assignment_plans (teacher_id, kind, recipe, created_at, updated_at) VALUES (?, 'draft', '{}', ?, ?)", user.id, now, now);
  run("INSERT INTO assignment_texts (key, owner_id, body) VALUES (?, ?, '{}')", `texto-${user.id}`, user.id);
  const batch = Number(run('INSERT INTO assignment_batches (group_id, created_at) VALUES (?, ?)', friendGroup, now).lastInsertRowid);
  const sent = Number(run("INSERT INTO assignments (batch_id, group_id, title, audience, due_day, visible_at, created_at, recipe) VALUES (?, ?, 'Deberes', 'class', ?, ?, ?, '{}')", batch, friendGroup, day, now, now).lastInsertRowid);
  const stop = Number(run("INSERT INTO assignment_tasks (assignment_id, pos, kind, total, config, content) VALUES (?, 0, 'questions', 5, '{}', '{}')", sent).lastInsertRowid);
  run('INSERT INTO assignment_people (assignment_id, user_id) VALUES (?, ?)', sent, user.id);
  run('INSERT INTO assignment_work (task_id, user_id, number, total, started_at, updated_at) VALUES (?, ?, 1, 5, ?, ?)', stop, user.id, now, now);
  run('INSERT INTO assignment_answered (user_id, question_id) VALUES (?, ?)', user.id, 'mates-1-001');
  run("INSERT INTO question_reports (user_id, question_id, pack_id, reason, content_hash, day, created_at) VALUES (?, 'mates-1-001', 'mates', 'otra', 'x', ?, ?)", user.id, day, now);
  run("INSERT INTO question_fixes (question_id, pack_id, base_hash, off, updated_by, created_at, updated_at) VALUES (?, 'mates', 'x', 1, ?, ?, ?)", `mates-1-${user.id}`, user.id, now, now);
  run('INSERT INTO assignment_levels (user_id, difficulty, answers, correct) VALUES (?, 1, 5, 4)', user.id);
  // El clan de la clase: una fila en cada tabla.
  run('INSERT INTO clan_people (group_id, user_id) VALUES (?, ?)', friendGroup, user.id);
  fillClan(db, friendGroup, user.id, user.id);
  // Panel del profe: un paquete comprado y unas monedas de premio.
  run('INSERT INTO owned_custom_packs (user_id, pack_id, price_paid, acquired_at) VALUES (?, ?, 100, ?)', user.id, pack.id, now);
  run("INSERT INTO teacher_gifts (user_id, coins, reason, request_id, day, created_at) VALUES (?, 50, 'trabajo', 'r1', ?, ?)", user.id, day, now);
  // Crucigramas: uno a medias y otro enviado (a un tercero, para no tocar las filas del amigo).
  run("INSERT INTO crossword_plays (user_id, play, puzzle, state, created_at, updated_at) VALUES (?, 'pirata-01', 'pirata-01', '{}', ?, ?)", user.id, now, now);
  run("INSERT INTO crossword_sends (from_user, to_user, puzzle, day, from_result, created_at, expires_at) VALUES (?, ?, 'pirata-01', ?, '{}', ?, ?)", user.id, blocked.id, day, now, now + 1);
  // Mensajes secretos: uno enviado, con las clases que compartían, y los mensajes parados por un profe. Borrar la cuenta de cualquiera de los dos lo borra.
  const message = Number(run("INSERT INTO crossword_messages (from_user, to_user, status, own, text, created_at) VALUES (?, ?, 'sent', 1, 'HOLA', ?)", user.id, blocked.id, now).lastInsertRowid);
  run('INSERT INTO crossword_message_groups (group_id, message_id) VALUES (?, ?)', friendGroup, message);
  run('INSERT INTO crossword_message_stops (user_id, group_id, created_at) VALUES (?, ?, ?)', user.id, friendGroup, now);
  run('INSERT INTO crossword_message_quiet (user_id, other_id, created_at) VALUES (?, ?, ?)', user.id, blocked.id, now);
  // Ayudas guardadas, y de dónde han salido.
  run("INSERT INTO crossword_helps (user_id, kind, qty) VALUES (?, 'letter', 2)", user.id);
  run("INSERT INTO crossword_help_log (user_id, source, ref, day, lot, created_at) VALUES (?, 'daily', 'd-1', ?, '{\"letter\":1}', ?)", user.id, day, now);
  run("INSERT INTO teacher_help_gifts (user_id, help, amount, reason, request_id, day, created_at) VALUES (?, 'letter', 1, 'trabajo', 'r1', ?, ?)", user.id, day, now);
  // Torneos: uno que creó él, con su apodo en el título, y en el que también jugó el amigo (que no pierde su sitio en la vitrina).
  const tournament = Number(run(`INSERT INTO tournaments (kind, host_user_id, title, pack_ids, difficulty, pace, players, lights, shape, colors, started_at, finished_at)
    VALUES ('friends', ?, ?, '["alfa"]', '1', 'corto', 4, 30, 'gato', '[]', ?, ?)`, user.id, `Torneo de ${user.username}`, now, now).lastInsertRowid);
  for (const id of [user.id, friend.id]) run("INSERT INTO tournament_players (tournament_id, user_id, cup, mention, duels, lights, finished_at) VALUES (?, ?, 'luna', 'racha', 4, 9, ?)", tournament, id, now);
  // Torneo de ajedrez (docs/TORNEO-AJEDREZ.md §9.2): uno que creó él, en el que jugó con el amigo, que conserva su medalla.
  const chess = Number(run("INSERT INTO chess_tournaments (kind, host_user_id, title, mode, minutes, state, round, created_at, updated_at) VALUES ('friends', ?, '', 'today', 5, 'done', 1, ?, ?)", user.id, now, now).lastInsertRowid);
  for (const [id, place] of [[user.id, 1], [friend.id, 2]]) run('INSERT INTO chess_tournament_players (tournament_id, user_id, luck, place, paid, finished_at) VALUES (?, ?, ?, ?, 1, ?)', chess, id, id, place, now);
  run("INSERT INTO chess_tournament_games (tournament_id, round, n, cup, white_id, black_id, state, result, reason, moves) VALUES (?, 1, 1, 'final', ?, ?, 'done', 'w', 'mate', 'e2e4e7e5')", chess, user.id, friend.id);
  // Operation Royale
  run("INSERT INTO royale_saves (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, 1, 'w', 1, 19, '{}', ?)", user.id, now);
  run("INSERT INTO royale_clases (user_id, ajustes, updated_at) VALUES (?, '{}', ?)", user.id, now);
  run("INSERT INTO royale_cuentas (user_id, semilla, nace, estado, updated_at) VALUES (?, 'a', ?, '{}', ?)", user.id, now, now);
  run("INSERT INTO royale_encargos (user_id, clave, que, t) VALUES (?, 'rooms/KIT/a', '{}', ?)", user.id, now);
  // Multiplica Birds
  run("INSERT INTO birds_saves (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, 1, 'w', 1, 4, '{}', ?)", user.id, now);
  run('INSERT INTO birds_players (user_id) VALUES (?)', user.id);
  run("INSERT INTO birds_levels (user_id, id, superado, estrellas) VALUES (?, '1-1', 1, 3)", user.id);
  run("INSERT INTO birds_runs (user_id, run, started_at) VALUES (?, '0000000000000001', ?)", user.id, now);
  run("INSERT INTO birds_items (user_id, adorno, de, got_at) VALUES (?, 'hat_party', 'cofre', ?)", user.id, now);
  run("INSERT INTO birds_chests (user_id, motivo, clase, earned_at) VALUES (?, 'bienvenida', 'gran', ?)", user.id, now);
  run("INSERT INTO birds_uses (user_id, clave, que, at) VALUES (?, '0000000000000001', 'compra:pista', ?)", user.id, now);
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
  const adult = await enter(user.client);
  const { pack } = fillEveryTable(srv, user, friend);

  const res = await user.client.get('/api/adults/export', adult);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /^attachment; filename="multigalaxia-datos-\d{4}-\d{2}-\d{2}\.json"$/);
  const { body } = res;
  assert.deepEqual([body.format, body.version], ['trivigalaxia-export', 1]);
  assert.deepEqual([body.user.id, body.user.username], [user.id, user.username]);

  // Todas las tablas con datos suyos están en el archivo...
  // (salvo las que dirían si va a medida o en qué grupo está, docs/DEBERES.md §17, y que alguien ha avisado de un dibujo suyo, docs/DIBUJA.md §9.4)
  const HIDDEN = ['users', 'class_subgroup_members', 'class_member_prefs', 'assignment_levels', 'assignment_answered', 'draw_reports', 'clan_step_share', 'clan_mission_share'];
  const expected = Object.entries(rowsPerTable(srv.db, user.id)).filter(([table, n]) => n > 0 && !HIDDEN.includes(table)).map(([table]) => table);
  assert.deepEqual(Object.keys(body.tables).sort(), [...expected, 'class_featured_games', 'crossword_message_groups', 'custom_questions', 'homework'].sort());
  assert.ok(expected.length >= 22, `tablas con datos: ${expected.length}`);
  assert.deepEqual(body.tables.custom_packs.map((p) => p.id), [pack.id]);
  assert.equal(body.tables.custom_questions[0].q, 'Esta pregunta desaparecerá.');
  assert.deepEqual(body.tables.user_kv.find((row) => row.key === 'test:nota').value, { hola: 'mundo' });
  assert.match(body.tables.game_history[0].finished_at, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(body.tables.custom_images[0].url, `/img/foto/${user.id.toString(16).padStart(32, '0')}`, 'las fotos van con su dirección, no con sus bytes');
  assert.ok(!('data' in body.tables.custom_images[0]));
  assert.equal(body.tables.custom_sounds[0].url, `/snd/audio/${user.id.toString(16).padStart(32, '0')}`);
  assert.ok(!('data' in body.tables.custom_sounds[0]));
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
  const adult = await enter(user.client);
  const friendAdult = await enter(friend.client);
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

  // Al amigo no le falta nada (salvo la amistad con la cuenta borrada, y cuántas partidas de dos han hecho hoy a los clásicos: una fila de cada lado). Su partida de ajedrez sigue, sin el nombre: la que se va es la de la otra persona.
  const friendAfter = rowsPerTable(srv.db, friend.id, extra(friendIds.pack.id));
  assert.deepEqual(friendAfter, { ...friendBefore, friends: friendBefore.friends - 1, classic_pairs: friendBefore.classic_pairs - 2, chess_games: friendBefore.chess_games - 1 });
  assert.equal((await friend.client.get('/api/adults/overview', friendAdult)).status, 200);
});
