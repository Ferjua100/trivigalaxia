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
  assert.deepEqual(user.equipped, { avatar: 'michi', frame: 'basico', theme: 'galaxia', title: 'novato' });
  assert.deepEqual(user.settings, defaultSettings());
  assert.equal(user.onlinePermission, 'all');
  assert.equal(user.hasAdultPin, false);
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
  for (const bad of [{ hack: true }, { sfxVolume: 101 }, { sfxVolume: '50' }, { music: 'sí' }, { difficulty: 4 }, { difficulty: '2' }, { lastMode: 'quick' }, { lastPacks: 'alfa' }, { lastPacks: ['a', 'a'] }, {}, null, [], 'x']) {
    assert.throws(() => users.updateSettings(user.id, bad), hasCode('validation'), JSON.stringify(bad));
  }
  assert.equal(users.updateSettings(user.id, { lastMode: null }).lastMode, null);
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

test('racha de días: primer día, días seguidos, protector y vuelta a empezar', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { users, events } = tc.services;
  tc.setNow('2026-03-10T10:00:00Z');
  const user = tc.createUser();
  const emitted = [];
  events.on('login_day', (userId, data) => { emitted.push(data.streak); });

  assert.deepEqual(users.registerLoginDay(user.id), { changed: true, streak: 1, previousStreak: 0, shieldUsed: false, reset: false, rewards: tc.services.rewards.emptyRewards() });
  assert.deepEqual(users.registerLoginDay(user.id), { changed: false, streak: 1 }, 'el mismo día no cambia nada');
  tc.advanceDays(1);
  assert.equal(users.registerLoginDay(user.id).streak, 2);
  tc.advanceDays(2); // se salta un día: el protector mensual lo salva
  const shielded = users.registerLoginDay(user.id);
  assert.deepEqual([shielded.streak, shielded.shieldUsed], [3, true]);
  assert.equal(users.toMe(users.getById(user.id)).streak.shieldAvailable, false);
  tc.advanceDays(2); // otro salto en el mismo mes: ya no hay protector
  const lost = users.registerLoginDay(user.id);
  assert.deepEqual([lost.streak, lost.reset, lost.shieldUsed], [1, true, false]);
  const after = users.getById(user.id);
  assert.deepEqual([after.loginStreak, after.bestLoginStreak, after.lastLoginDay], [1, 3, gameDay(tc.ctx.now())]);
  assert.deepEqual(emitted, [1, 2, 3, 1]);
  assert.deepEqual(users.registerLoginDay(999), { changed: false, streak: 0 });
});

test('la racha desbloquea el planeta de racha (oyente de login_day)', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { users, packs } = tc.services;
  const user = tc.createUser();
  assert.deepEqual(users.registerLoginDay(user.id).rewards.packs, []);
  tc.advanceDays(1);
  const second = users.registerLoginDay(user.id);
  assert.equal(second.streak, 2);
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
  assert.deepEqual([me.level, me.xpInLevel, me.xpToNext, me.xp], [2, 20, 150, 120]);
  assert.equal(me.league, 'bronce');
  assert.deepEqual(me.ownedPacks, ['alfa', 'beta', 'nivel']);
  assert.deepEqual(me.permissions, { online: 'all', hasAdultPin: false, breakMinutes: 45 });
  assert.equal(me.isAdmin, false);
  assert.match(me.createdAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(!('usernameNorm' in me));
  assert.deepEqual(users.toPublic(fresh), { id: user.id, username: 'Alumno', level: 2, equipped: fresh.equipped, trophies: 0, league: 'bronce' });
  assert.deepEqual(users.getWallet(user.id), { coins: ECONOMY.startCoins + 10 + ECONOMY.levelUpCoins, gems: ECONOMY.startGems + ECONOMY.levelUpGems, xp: 120, level: 2, xpInLevel: 20, xpToNext: 150, trophies: 0 });
  assert.equal(users.isAdmin(admin), true);
  assert.equal(users.isAdmin(fresh), false);
  assert.equal(users.isAdmin(null), false);
  assert.ok(AVATARS.some((a) => a.id === me.equipped.avatar));
});

test('credenciales auxiliares: contraseña, código de recuperación y PIN de adultos', async (t) => {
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
  assert.equal(await auth.verifyAdultPin(user.id, '1234'), false, 'sin PIN configurado');
  await auth.setAdultPin(user.id, '1234');
  assert.equal(tc.services.users.getById(user.id).hasAdultPin, true);
  assert.equal(await auth.verifyAdultPin(user.id, '1234'), true);
  assert.equal(await auth.verifyAdultPin(user.id, '4321'), false);
  await assert.rejects(auth.setAdultPin(user.id, '12a4'), hasCode('validation'));
  await auth.setAdultPin(user.id, null);
  assert.equal(tc.services.users.getById(user.id).hasAdultPin, false);
  assert.throws(() => auth.parsePassword('corta'), hasCode('validation'));
  assert.throws(() => auth.parsePassword('x'.repeat(65)), hasCode('validation'));
  assert.equal(auth.parsePassword('  con espacios  '), '  con espacios  ');
});
