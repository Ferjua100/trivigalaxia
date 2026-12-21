// Administración: solo ADMIN_USERS, y las cifras salen de lo que hay en la base de datos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameDay } from '../../server/lib/dates.js';
import { TEST_PASSWORD, startTestServer } from '../helpers.js';

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  // Solo los módulos de esta área: otro equipo puede tener un archivo a medio escribir.
  assert.deepEqual(srv.ctx.loader.errors.filter((entry) => /^(customPacks|adults|admin|accountData)\.js$/.test(entry.file)), []);
  return srv;
}

const errorOf = (res) => [res.status, res.body?.error?.code];

/**
 * Los apodos de ADMIN_USERS que aún no existen están reservados: nadie puede registrarlos desde la web
 * (auditoría CTA-6). La cuenta de administración se crea desde el servidor y después se entra con ella.
 */
async function createAdmin(srv, username) {
  const user = srv.services.users.create({ username, passwordHash: await srv.ctx.auth.passwords.hash(TEST_PASSWORD), recoveryHash: 'x', grade: 3, avatar: 'lumi' });
  return { client: await srv.login(username), id: user.id, username };
}

test('solo los apodos de ADMIN_USERS pueden ver las estadísticas', async (t) => {
  const srv = await start(t, { config: { ADMIN_USERS: 'ProfeMarta, otroAdmin' } });
  const player = await srv.registerUser();
  const admin = await createAdmin(srv, 'profemarta'); // sin distinguir mayúsculas
  assert.deepEqual(errorOf(await srv.client().get('/api/admin/stats')), [401, 'unauthorized']);
  assert.deepEqual(errorOf(await player.client.get('/api/admin/stats')), [403, 'forbidden']);
  assert.equal((await admin.client.get('/api/admin/stats')).status, 200);
  assert.equal((await admin.client.get('/api/me')).body.user.isAdmin, true);
  assert.deepEqual(errorOf(await admin.client.get('/api/admin/otra-cosa')), [404, 'not_found']);
});

test('sin ADMIN_USERS nadie es administrador', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser({ username: 'admin' });
  assert.deepEqual(errorOf(await client.get('/api/admin/stats')), [403, 'forbidden']);
});

test('estadísticas básicas: usuarios, actividad, partidas, conexiones, planetas y base de datos', async (t) => {
  const srv = await start(t, { config: { ADMIN_USERS: 'Jefa' }, packs: [{ id: 'alfa', unlock: { type: 'free' } }, { id: 'beta', unlock: { type: 'free' } }, { id: 'rota', unlock: { type: 'free' }, raw: '{no es json' }] });
  const admin = await createAdmin(srv, 'Jefa');
  const veteran = await srv.registerUser();
  const sleepy = await srv.registerUser();
  const { activity, customPacks } = srv.services;

  // Una partida de hace 10 días y un jugador que no entra desde entonces.
  activity.recordGame({ userId: sleepy.id, mode: 'survival', packIds: ['alfa'], difficulty: 1, correct: 3, total: 6, score: 300, maxStreak: 2 });
  srv.advanceDays(10);
  await admin.client.get('/api/me');
  await veteran.client.get('/api/me');
  const newcomer = await srv.registerUser();
  await srv.login(newcomer.username); // segunda sesión de la misma cuenta
  activity.recordGame({ userId: veteran.id, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: 8, total: 10, score: 900, maxStreak: 5 });
  activity.recordGame({ userId: veteran.id, mode: 'quick', online: true, packIds: ['alfa'], difficulty: 1, correct: 5, total: 7, score: 600, maxStreak: 3, place: 1, players: 2, won: true });
  activity.recordAnswer({ userId: veteran.id, questionId: 'alfa-1-001', packId: 'alfa', difficulty: 1, correct: true, ms: 1000, streak: 1, mode: 'classic', online: false });
  const pack = customPacks.create(veteran.id, { name: 'Mis preguntas' });
  customPacks.addQuestion(veteran.id, pack.id, { d: 1, t: 'truefalse', q: 'Una frase cualquiera.', a: true });
  const ws = await srv.connectWs({ client: veteran.client });
  await ws.waitFor('hello');

  const res = await admin.client.get('/api/admin/stats');
  assert.equal(res.status, 200);
  const stats = res.body;
  assert.deepEqual(Object.keys(stats).sort(), ['answers', 'customPacks', 'database', 'day', 'games', 'generatedAt', 'live', 'packs', 'server', 'users']);
  assert.equal(stats.day, gameDay(srv.ctx.now()));
  assert.deepEqual(stats.users, { total: 4, newToday: 1, newLast7Days: 1, activeToday: 3, activeLast7Days: 3, withAdultPin: 3, sessions: 5 }, 'las cuentas de la web nacen con PIN de adultos; la de administración (creada en el servidor) no');
  assert.deepEqual(stats.games, { total: 3, today: 2, last7Days: 2, online: 1, byModeLast7Days: { classic: 1, quick: 1 }, onlineMatches: { total: 0, last7Days: 0 } });
  assert.deepEqual(stats.answers, { total: 1, today: 1 });
  assert.deepEqual([stats.live.connections, stats.live.users], [1, 1]);
  assert.deepEqual([stats.packs.loaded, stats.packs.questions, stats.packs.skipped.map((p) => p.id)], [2, 180, ['rota']]);
  assert.deepEqual(stats.customPacks, { packs: 1, questions: 1 });
  assert.ok(stats.database.sizeBytes > 50_000, `tamaño de la BD: ${stats.database.sizeBytes}`);
  assert.equal(stats.database.inMemory, false);
  assert.ok(stats.database.fileBytes + stats.database.walBytes > 0);
  assert.deepEqual([stats.server.environment, stats.server.node], ['test', process.version]);
  assert.ok(Array.isArray(stats.server.moduleErrors));
  assert.ok(stats.server.uptimeSeconds >= 0 && stats.server.memoryMb > 0);
  assert.equal(JSON.stringify(stats).includes('scrypt'), false, 'ningún secreto en las estadísticas');
});
