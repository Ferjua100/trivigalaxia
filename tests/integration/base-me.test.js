import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startCoreTestServer as startTestServer } from '../helpers.js';
import { ECONOMY } from '../../shared/constants.js';
import { gameDay } from '../../server/lib/dates.js';

test('GET /api/me devuelve todo lo que necesita la pantalla principal', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow('2026-12-20T10:00:00Z');
  const { client, id, username } = await srv.registerUser({ grade: 5, avatar: 'zip' });
  const res = await client.get('/api/me');
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['user', 'notices', 'control', 'newDay', 'day', 'week', 'nextDayInMs', 'serverTime']);
  const { user } = res.body;
  assert.deepEqual(Object.keys(user), [
    'id', 'username', 'grade', 'coins', 'gems', 'xp', 'level', 'xpInLevel', 'xpToNext', 'trophies', 'bestTrophies', 'league', 'equipped',
    'streak', 'stars', 'ownedPacks', 'powerups', 'settings', 'flags', 'permissions', 'isAdmin', 'isTeacher', 'createdAt',
  ]);
  assert.deepEqual(
    { id: user.id, username: user.username, grade: user.grade, coins: user.coins, gems: user.gems, xp: user.xp, level: user.level, xpInLevel: user.xpInLevel, xpToNext: user.xpToNext, trophies: user.trophies, league: user.league },
    { id, username, grade: 5, coins: ECONOMY.startCoins, gems: ECONOMY.startGems, xp: 0, level: 1, xpInLevel: 0, xpToNext: 60, trophies: 0, league: 'bronce' },
  );
  assert.deepEqual(user.equipped, { avatar: 'zip', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' });
  assert.deepEqual(user.streak, { current: 1, best: 1, lastDay: '2026-12-20', shieldAvailable: true });
  assert.deepEqual(user.permissions, { online: 'all', breakMinutes: 45 });
  assert.equal(user.isTeacher, false, 'una cuenta nueva no es de profe');
  assert.equal(user.settings.difficulty, 'auto');
  assert.deepEqual(user.flags, {});
  assert.deepEqual(res.body.notices, { chests: 0, levelNews: null }, 'una cuenta nueva nace con el Camino: no hay novedad que contarle');
  assert.equal(res.body.newDay, null, 'el día ya se contó al registrarse');
  assert.equal(res.body.day, '2026-12-20');
  assert.equal(res.body.week, '2026-W51');
  assert.ok(res.body.nextDayInMs > 0 && res.body.nextDayInMs <= 86_400_000);
  assert.match(res.body.serverTime, /^2026-12-20T10:00:0\d\.\d{3}Z$/);
  assert.doesNotMatch(res.text, /hash|password|recovery|username_norm|usernameNorm/i);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal((await srv.client().get('/api/me')).status, 401);
});

test('GET /api/me refleja monedas, nivel, cofres y estrellas al momento', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client, id } = await srv.registerUser();
  srv.services.rewards.grant(id, { coins: 25, xp: 250, chests: ['wood', 'silver'], powerups: { skip: 1 } }, { reason: 'test' });
  srv.services.progression.addTrophies(id, 230);
  srv.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, ?, 1, 2, 0)').run(id, 'alfa');
  const { user, notices } = (await client.get('/api/me')).body;
  assert.equal(user.coins, ECONOMY.startCoins + 25 + 2 * ECONOMY.levelUpCoins);
  assert.equal(user.gems, ECONOMY.startGems + 2 * ECONOMY.levelUpGems);
  assert.deepEqual([user.level, user.xpInLevel, user.xpToNext], [3, 90, 140], '250 XP: 60 + 100 para el nivel 3 y sobran 90');
  assert.deepEqual([user.trophies, user.bestTrophies, user.league], [230, 230, 'plata']);
  assert.equal(user.stars, 2);
  assert.equal(user.powerups.skip, 1);
  assert.deepEqual(user.ownedPacks, ['alfa', 'beta', 'nivel']);
  assert.equal(notices.chests, 2);
});

test('avisos de /api/me: cada área aporta los suyos con ctx.registry.addMeNotice', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client, id } = await srv.registerUser();
  srv.ctx.registry.addMeNotice('dailyReward', (user) => user.id === id);
  srv.ctx.registry.addMeNotice('missions', () => 3);
  srv.ctx.registry.addMeNotice('roto', () => { throw new Error('fallo de otra área'); });
  srv.ctx.registry.addMeNotice('vacio', () => undefined);
  assert.throws(() => srv.ctx.registry.addMeNotice('missions', () => 1), /ya está registrado/);
  assert.throws(() => srv.ctx.registry.addMeNotice('', () => 1), TypeError);
  const res = await client.get('/api/me');
  assert.equal(res.status, 200, 'un aviso roto no tumba /api/me');
  assert.deepEqual(res.body.notices, { chests: 0, levelNews: null, dailyReward: true, missions: 3, roto: null, vacio: null });
});

test('primer /api/me de un día nuevo: newDay con la racha y lo desbloqueado', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow('2026-05-04T08:00:00Z');
  const { client } = await srv.registerUser();
  srv.advanceDays(1);
  const res = await client.get('/api/me');
  assert.equal(res.body.newDay.streak, 2);
  assert.equal(res.body.newDay.previousStreak, 1);
  assert.equal(res.body.newDay.shieldUsed, false);
  assert.equal(res.body.newDay.streakLost, false);
  assert.deepEqual(res.body.newDay.rewards.packs, ['racha'], 'la racha de 2 días desbloquea su planeta');
  assert.deepEqual(res.body.user.streak, { current: 2, best: 2, lastDay: '2026-05-05', shieldAvailable: true });
  assert.ok(res.body.user.ownedPacks.includes('racha'));
  assert.equal((await client.get('/api/me')).body.newDay, null, 'solo la primera vez del día');
  srv.advanceDays(2);
  const shielded = (await client.get('/api/me')).body;
  assert.deepEqual([shielded.newDay.streak, shielded.newDay.shieldUsed], [3, true]);
  assert.equal(shielded.user.streak.shieldAvailable, false);
  srv.advanceDays(5);
  const lost = (await client.get('/api/me')).body;
  assert.deepEqual([lost.newDay.streak, lost.newDay.streakLost, lost.user.streak.best], [1, true, 3]);
  assert.equal(lost.day, gameDay(srv.ctx.now()));
});

test('PATCH /api/me/settings: mezcla parcial con lista blanca', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  const res = await client.patch('/api/me/settings', { music: false, musicVolume: 0, dyslexiaFont: true, difficulty: 3, lastPacks: ['alfa'] });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { settings: { sound: true, music: false, sfxVolume: 80, musicVolume: 0, voice: false, reduceMotion: false, dyslexiaFont: true, highContrast: false, largeText: false, difficulty: 3, lastMode: null, lastPacks: ['alfa'], questionSounds: true, crosswordClues: 'auto', classicsBack: 'galaxia', emotes: 'move', emoteSounds: true } });
  assert.deepEqual((await client.get('/api/me')).body.user.settings, res.body.settings);
  for (const bad of [{ admin: true }, { sfxVolume: -1 }, { difficulty: 'imposible' }, { reduceMotion: 1 }, {}, { lastPacks: new Array(31).fill(0).map((_, i) => `p${i}`) }]) {
    const err = await client.patch('/api/me/settings', bad);
    assert.equal(err.status, 400, JSON.stringify(bad));
    assert.equal(err.body.error.code, 'validation');
  }
  assert.equal((await client.patch('/api/me/settings', '[1]')).status, 400);
  assert.equal((await srv.client().patch('/api/me/settings', { music: false })).status, 401);
  assert.deepEqual((await client.get('/api/me')).body.user.settings, res.body.settings, 'los intentos inválidos no cambian nada');
});

test('PATCH /api/me/grade y POST /api/me/flags', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client } = await srv.registerUser({ grade: 2 });
  assert.deepEqual((await client.patch('/api/me/grade', { grade: 6 })).body, { grade: 6 });
  for (const bad of [{ grade: 0 }, { grade: 7 }, { grade: '4' }, { grade: 2.5 }, {}]) assert.equal((await client.patch('/api/me/grade', bad)).status, 400, JSON.stringify(bad));
  assert.deepEqual((await client.post('/api/me/flags', { key: 'tutorialDone', value: true })).body, { flags: { tutorialDone: true } });
  assert.deepEqual((await client.post('/api/me/flags', { key: 'shopIntroSeen', value: false })).body, { flags: { tutorialDone: true, shopIntroSeen: false } });
  for (const bad of [{ key: 'isAdmin', value: true }, { key: 'tutorialDone', value: 'sí' }, { key: 'tutorialDone' }, { value: true }]) {
    assert.equal((await client.post('/api/me/flags', bad)).status, 400, JSON.stringify(bad));
  }
  const { user } = (await client.get('/api/me')).body;
  assert.equal(user.grade, 6);
  assert.deepEqual(user.flags, { tutorialDone: true, shopIntroSeen: false });
});

test('GET /api/me?optional=1: con sesión, el jugador completo; sin sesión, 200 con user null', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow('2026-12-20T10:00:00Z');
  const { client, id } = await srv.registerUser();
  // con sesión válida: lo mismo que sin el parámetro
  const withSession = await client.get('/api/me?optional=1');
  assert.equal(withSession.status, 200);
  assert.equal(withSession.body.user.id, id);
  assert.deepEqual(Object.keys(withSession.body), ['user', 'notices', 'control', 'newDay', 'day', 'week', 'nextDayInMs', 'serverTime']);
  const plain = (await client.get('/api/me')).body;
  assert.deepEqual(withSession.body.user, plain.user);
  assert.deepEqual(withSession.body.notices, plain.notices);

  // sin sesión (y con una cookie caducada o inventada): 200 { user: null }
  for (const headers of [{}, { cookie: 'tg_session=inventada' }]) {
    const guest = await srv.client().get('/api/me?optional=1', { headers });
    assert.equal(guest.status, 200);
    assert.deepEqual(Object.keys(guest.body), ['user', 'notices', 'control', 'newDay', 'day', 'week', 'nextDayInMs', 'serverTime']);
    assert.equal(guest.body.user, null);
    assert.deepEqual(guest.body.notices, {});
    assert.equal(guest.body.newDay, null);
    assert.equal(guest.body.day, '2026-12-20');
    assert.match(guest.body.serverTime, /^2026-12-20T10:00:0\d\.\d{3}Z$/);
    assert.equal(guest.headers.get('cache-control'), 'no-store');
  }
  // sin el parámetro (o con otro valor) sigue siendo 401, y el resto de /api/me no se abre
  assert.equal((await srv.client().get('/api/me')).status, 401);
  assert.equal((await srv.client().get('/api/me?optional=0')).status, 401);
  assert.equal((await srv.client().patch('/api/me/settings?optional=1', { sound: false })).status, 401);
  assert.equal((await srv.client().post('/api/me/flags?optional=1', { key: 'x', value: true })).status, 401);
});
