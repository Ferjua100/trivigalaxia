import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoreTestContext as createTestContext } from '../helpers.js';
import { ECONOMY, POWERUP_LIMITS } from '../../shared/constants.js';
import { AVATARS, CATALOG } from '../../shared/catalog.js';
import { checkUsername, defaultSettings } from '../../server/services/users.js';
import { gameDay } from '../../server/lib/dates.js';

const hasCode = (code) => (err) => err.code === code;

test('el alta entrega todo lo inicial de la SPEC §4', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { inventory, packs } = tc.services;
  const user = tc.createUser({ username: 'Lucía', avatar: 'michi', grade: 5 });
  assert.equal(user.username, 'Lucía');
  assert.equal(user.usernameNorm, 'lucia');
  assert.equal(user.grade, 5);
  assert.equal(user.coins, ECONOMY.startCoins);
  assert.equal(user.gems, ECONOMY.startGems);
  assert.equal(user.xp, 0);
  assert.deepEqual(user.equipped, { avatar: 'michi', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' });
  assert.deepEqual(user.settings, defaultSettings());
  assert.equal(user.onlinePermission, 'all');
  assert.equal(user.isTeacher, false);
  assert.equal('hasAdultPin' in user, false, 'ya no hay PIN de adultos por cuenta');
  assert.deepEqual(inventory.getPowerups(user.id), { fifty: 0, freeze: 0, double: 0, shield: 0, skip: 0, ...POWERUP_LIMITS.startInventory });
  assert.deepEqual(packs.ownedIds(user.id), ['alfa', 'beta']);
  const free = Object.entries(CATALOG).flatMap(([kind, list]) => list.filter((i) => i.obtain.type === 'free').map((i) => `${kind}/${i.id}`)).sort();
  assert.deepEqual(inventory.listItems(user.id).map((i) => `${i.kind}/${i.id}`).sort(), free);
  assert.ok(!('passwordHash' in user) && !JSON.stringify(user).includes('recovery'));
});

test('apodos: formato, palabras malsonantes y unicidad sin mayúsculas ni tildes', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { users } = tc.services;
  tc.createUser({ username: 'Lucía' });
  assert.throws(() => tc.createUser({ username: 'LUCIA' }), hasCode('conflict'));
  assert.throws(() => tc.createUser({ username: 'lucia' }), hasCode('conflict'));
  assert.throws(() => tc.createUser({ username: 'ab' }), hasCode('validation'));
  assert.throws(() => tc.createUser({ username: 'con espacio' }), hasCode('validation'));
  assert.throws(() => tc.createUser({ username: 'a'.repeat(17) }), hasCode('validation'));
  assert.throws(() => tc.createUser({ username: 'ElCulo' }), hasCode('validation'));
  assert.throws(() => tc.createUser({ grade: 7 }), hasCode('validation'));
  assert.throws(() => tc.createUser({ avatar: 'fenix' }), hasCode('validation'), 'solo avatares gratuitos');
  assert.throws(() => tc.createUser({ avatar: 'no-existe' }), hasCode('validation'));
  assert.equal(users.count(), 1);
  assert.deepEqual(users.usernameAvailability('Lucía'), { available: false, reason: 'taken', message: 'Ese apodo ya lo tiene otro jugador. ¡Prueba con otro!' });
  assert.equal(users.usernameAvailability('m1erda').reason, 'bad_word');
  assert.equal(users.usernameAvailability('x').reason, 'invalid');
  assert.deepEqual(users.usernameAvailability(' Ñandú_7 '), { available: true, username: 'Ñandú_7', norm: 'ñandu_7' });
  assert.equal(checkUsername(42).ok, false);
  assert.equal(users.getByUsername('LUCÍA').username, 'Lucía');
  assert.equal(users.getByUsername('nadie'), null);
  assert.equal(users.getById(999), null);
  assert.throws(() => users.requireById(999), hasCode('not_found'));
});

test('ajustes: lista blanca validada y mezcla parcial', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { users } = tc.services;
  const user = tc.createUser();
  const settings = users.updateSettings(user.id, { music: false, sfxVolume: 30, difficulty: 2, lastPacks: ['alfa', 'beta'], lastMode: 'survival' });
  assert.deepEqual(settings, { ...defaultSettings(), music: false, sfxVolume: 30, difficulty: 2, lastPacks: ['alfa', 'beta'], lastMode: 'survival' });
  assert.equal(users.updateSettings(user.id, { voice: true }).music, false, 'lo anterior se conserva');
  assert.deepEqual(users.getById(user.id).settings, { ...settings, voice: true });
  for (const bad of [{ hack: true }, { sfxVolume: 101 }, { sfxVolume: '50' }, { music: 'sí' }, { difficulty: 5 }, { difficulty: 0 }, { difficulty: '4' }, { difficulty: '2' }, { lastMode: 'quick' }, { lastPacks: 'alfa' }, { lastPacks: ['a', 'a'] }, {}, null, [], 'x']) {
    assert.throws(() => users.updateSettings(user.id, bad), hasCode('validation'), JSON.stringify(bad));
  }
  assert.equal(users.updateSettings(user.id, { lastMode: null }).lastMode, null);
  assert.equal(users.updateSettings(user.id, { difficulty: 4 }).difficulty, 4, 'Experto se puede guardar como preferida');
  // Un valor guardado que ya no es válido se sustituye por el de por defecto al leer.
  tc.db.prepare('UPDATE users SET settings = ? WHERE id = ?').run(JSON.stringify({ sfxVolume: 900, music: false, viejo: 1 }), user.id);
  assert.deepEqual(users.getById(user.id).settings, { ...defaultSettings(), music: false });
});

test('curso, marcas, permisos y datos sueltos', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { users } = tc.services;
  const user = tc.createUser();
  assert.equal(users.setGrade(user.id, 6), 6);
  assert.throws(() => users.setGrade(user.id, 0), hasCode('validation'));
  assert.throws(() => users.setGrade(user.id, '3'), hasCode('validation'));
  assert.deepEqual(users.setFlag(user.id, 'tutorialDone', true), { tutorialDone: true });
  assert.deepEqual(users.setFlag(user.id, 'otra', 3), { tutorialDone: true, otra: 3 });
  assert.deepEqual(users.setFlag(user.id, 'otra', null), { tutorialDone: true });
  assert.throws(() => users.setFlag(user.id, 'clave con espacios', true), TypeError);
  assert.equal(users.setOnlinePermission(user.id, 'private-only'), 'private-only');
  assert.throws(() => users.setOnlinePermission(user.id, 'todo'), hasCode('validation'));
  assert.equal(users.setBreakMinutes(user.id, 0), 0);
  assert.throws(() => users.setBreakMinutes(user.id, 999), hasCode('validation'));
  const after = users.getById(user.id);
  assert.deepEqual([after.grade, after.onlinePermission, after.breakMinutes], [6, 'private-only', 0]);
  assert.equal(users.getData(user.id, 'clave', 'defecto'), 'defecto');
  users.setData(user.id, 'clave', { a: [1, 2] });
  users.setData(user.id, 'clave', { a: [1, 2, 3] });
  assert.deepEqual(users.getData(user.id, 'clave'), { a: [1, 2, 3] });
  assert.equal(users.deleteData(user.id, 'clave'), true);
  assert.equal(users.getData(user.id, 'clave'), null);
});

test('días que ha venido: cada día que entra suma uno, pasen los que pasen, y nunca baja', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { users, events } = tc.services;
  tc.setNow('2026-03-10T10:00:00Z');
  const user = tc.createUser();
  const emitted = [];
  events.on('login_day', (userId, data) => { emitted.push(data.days); });

  const first = users.registerLoginDay(user.id);
  assert.deepEqual(first, { changed: true, days: 1, rewards: tc.services.rewards.emptyRewards() });
  assert.deepEqual(users.registerLoginDay(user.id), { changed: false }, 'el mismo día no cambia nada');
  assert.equal(users.toNewDay(users.registerLoginDay(user.id)), null);
  for (const [gap, days] of [[1, 2], [2, 3], [7, 4], [45, 5]]) {
    tc.advanceDays(gap);
    const entered = users.registerLoginDay(user.id);
    assert.deepEqual([entered.changed, entered.days], [true, days], `${gap} días después`);
    // Lo que lee una pestaña de la versión 13: nunca se ha perdido nada ni se ha gastado ningún protector
    assert.deepEqual({ ...users.toNewDay(entered), rewards: null }, { streak: days, previousStreak: days - 1, shieldUsed: false, streakLost: false, rewards: null });
  }
  const today = gameDay(tc.ctx.now());
  const after = users.getById(user.id);
  assert.deepEqual([after.loginDays, after.lastLoginDay], [5, today]);
  assert.deepEqual(users.toMe(after).streak, { current: 5, best: 5, lastDay: today, shieldAvailable: true });
  tc.advanceDays(-3);
  assert.deepEqual(users.registerLoginDay(user.id), { changed: false }, 'un reloj hacia atrás no toca nada');
  assert.deepEqual([users.getById(user.id).loginDays, users.getById(user.id).lastLoginDay], [5, today]);
  assert.deepEqual(emitted, [1, 2, 3, 4, 5]);
  assert.deepEqual(users.registerLoginDay(999), { changed: false });
});

test('venir dos días abre el planeta de los días, aunque pasen semanas entre uno y otro (oyente de login_day)', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { users, packs } = tc.services;
  const user = tc.createUser();
  assert.deepEqual(users.registerLoginDay(user.id).rewards.packs, []);
  tc.advanceDays(21);
  const second = users.registerLoginDay(user.id);
  assert.equal(second.days, 2);
  assert.deepEqual(second.rewards.packs, ['racha']);
  assert.ok(packs.owns(user.id, 'racha'));
});

test('vistas: toMe, toPublic, getWallet e isAdmin', async (t) => {
  const tc = await createTestContext({ config: { ADMIN_USERS: 'Profe, otra' } });
  t.after(() => tc.close());
  const { users, rewards } = tc.services;
  const admin = tc.createUser({ username: 'PROFE' });
  const user = tc.createUser({ username: 'Alumno' });
  rewards.grant(user.id, { xp: 120, coins: 10 });
  const fresh = users.getById(user.id);
  const me = users.toMe(fresh);
  assert.deepEqual([me.level, me.xpInLevel, me.xpToNext, me.xp], [2, 60, 100, 120]);
  assert.equal(me.league, 'bronce');
  assert.deepEqual(me.ownedPacks, ['alfa', 'beta', 'nivel']);
  assert.deepEqual(me.permissions, { online: 'all', breakMinutes: 45 });
  assert.equal(me.isAdmin, false);
  assert.match(me.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(!('usernameNorm' in me));
  assert.deepEqual(users.toPublic(fresh), { id: user.id, username: 'Alumno', level: 2, equipped: fresh.equipped, trophies: 0, league: 'bronce' });
  assert.deepEqual(users.getWallet(user.id), { coins: ECONOMY.startCoins + 10 + ECONOMY.levelUpCoins, gems: ECONOMY.startGems + ECONOMY.levelUpGems, xp: 120, level: 2, xpInLevel: 60, xpToNext: 100, trophies: 0 });
  assert.equal(users.isAdmin(admin), true);
  assert.equal(users.isAdmin(fresh), false);
  assert.equal(users.isAdmin(null), false);
  assert.ok(AVATARS.some((a) => a.id === me.equipped.avatar));
});

test('credenciales auxiliares: contraseña y código de recuperación (sin PIN de adultos por cuenta)', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { auth } = tc.ctx;
  const user = tc.createUser();
  await auth.setPassword(user.id, 'nueva-clave');
  assert.equal(await auth.verifyPassword(user.id, 'nueva-clave'), true);
  assert.equal(await auth.verifyPassword(user.id, 'otra'), false);
  assert.equal(await auth.verifyPassword(999, 'nueva-clave'), false);
  const code = await auth.newRecoveryCode(user.id);
  assert.match(code, /^[A-Z]+-[A-Z]+-\d{4}$/);
  assert.equal(await auth.verifyRecoveryCode(user.id, code.toLowerCase().replaceAll('-', ' ')), true);
  assert.equal(await auth.verifyRecoveryCode(user.id, 'LUNA-LUNA-0000'), false);
  const second = await auth.newRecoveryCode(user.id);
  assert.equal(await auth.verifyRecoveryCode(user.id, code), second === code, 'el código anterior deja de valer');
  assert.equal('setAdultPin' in auth || 'verifyAdultPin' in auth, false, 'el PIN de adultos por cuenta ya no existe (contraseña de adultos: auth/adultPassword.js)');
  assert.throws(() => auth.parsePassword('corta'), hasCode('validation'));
  assert.throws(() => auth.parsePassword('x'.repeat(65)), hasCode('validation'));
  assert.equal(auth.parsePassword('  con espacios  '), '  con espacios  ');
});
