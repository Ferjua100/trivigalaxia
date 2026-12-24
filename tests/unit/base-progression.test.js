import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoreTestContext as createTestContext } from '../helpers.js';
import { ECONOMY, LEAGUES, levelFromXp, xpToNext } from '../../shared/constants.js';
import { levelReward } from '../../shared/levels.js';

/** XP total necesaria para estar justo en `level`. */
const xpForLevel = (level) => Array.from({ length: level - 1 }, (_, i) => xpToNext(i + 1)).reduce((a, b) => a + b, 0);

test('addXp sin subir de nivel', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const user = tc.createUser();
  const out = tc.services.progression.addXp(user.id, xpToNext(1) - 1);
  assert.equal(out.xp, 59);
  assert.deepEqual(out.levelUps, []);
  const after = tc.services.users.getById(user.id);
  assert.equal(after.xp, 59);
  assert.equal(after.coins, ECONOMY.startCoins);
});

test('subir un nivel da el premio de la tabla del Camino (marco, monedas y gema) y desbloquea el planeta de nivel 2', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const user = tc.createUser();
  const out = tc.services.progression.addXp(user.id, xpToNext(1));
  assert.deepEqual(out.levelUps, [{ level: 2, rewards: { coins: ECONOMY.levelUpCoins, gems: ECONOMY.levelUpGems, powerups: {}, chests: [], items: [{ kind: 'frame', id: 'fugaz' }], packs: ['nivel'] } }]);
  assert.equal(out.coins, 0, 'el premio de nivel va dentro de levelUps, no en el total');
  assert.deepEqual([out.items, out.packs, out.powerups], [[], [], {}], 'ni el marco ni el planeta salen sueltos');
  const after = tc.services.users.getById(user.id);
  assert.equal(after.coins, ECONOMY.startCoins + ECONOMY.levelUpCoins);
  assert.equal(after.gems, ECONOMY.startGems + ECONOMY.levelUpGems);
  assert.ok(tc.services.packs.owns(user.id, 'nivel'));
  assert.ok(tc.services.inventory.ownsItem(user.id, 'frame', 'fugaz'));
  assert.deepEqual(tc.services.progression.levelBundle(2), levelReward(2, { packs: tc.services.control.activePacks() }), 'no hay otra lista de premios: es la de shared/levels.js');
});

test('varios niveles de golpe: cada uno con lo suyo (comodines en el 4, cofre y avatar en el 5)', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { progression, inventory, users } = tc.services;
  const user = tc.createUser();
  const startStock = inventory.getPowerups(user.id);
  const out = progression.addXp(user.id, xpForLevel(7) + 10);
  assert.deepEqual(out.levelUps.map((l) => l.level), [2, 3, 4, 5, 6, 7]);
  const byLevel = Object.fromEntries(out.levelUps.map((l) => [l.level, l.rewards]));
  assert.deepEqual(byLevel[3].items, [{ kind: 'title', id: 'curioso' }]);
  assert.deepEqual(byLevel[5].chests, ['wood']);
  assert.deepEqual(byLevel[5].items, [{ kind: 'avatar', id: 'dino' }]);
  assert.deepEqual(byLevel[6].items, [{ kind: 'title', id: 'cadete' }]);
  assert.deepEqual(byLevel[7].items, [{ kind: 'frame', id: 'estrellas' }]);
  assert.deepEqual(byLevel[4], { coins: ECONOMY.levelUpCoins, gems: ECONOMY.levelUpGems, powerups: { double: 1, skip: 1 }, chests: [], items: [], packs: [] });
  const after = users.getById(user.id);
  assert.equal(levelFromXp(after.xp).level, 7);
  assert.equal(after.coins, ECONOMY.startCoins + 6 * ECONOMY.levelUpCoins);
  assert.equal(after.gems, ECONOMY.startGems + 6 * ECONOMY.levelUpGems);
  assert.equal(inventory.countChests(user.id), 1);
  assert.ok(inventory.ownsItem(user.id, 'avatar', 'dino'));
  assert.ok(inventory.ownsItem(user.id, 'frame', 'estrellas'));
  const stock = inventory.getPowerups(user.id);
  assert.deepEqual([stock.double, stock.skip], [startStock.double + 1, startStock.skip + 1], 'los comodines del nivel 4 están en la mochila');
});

test('emite level_up por cada nivel y recoge lo que devuelven los oyentes', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const levels = [];
  tc.services.events.on('level_up', (userId, data) => {
    levels.push(data.level);
    return { achievements: [{ id: `nivel-${data.level}`, name: 'Test', icon: '⭐', tier: 1 }] };
  });
  const out = tc.services.progression.addXp(tc.createUser().id, xpForLevel(4));
  assert.deepEqual(levels, [2, 3, 4]);
  assert.deepEqual(out.achievements.map((a) => a.id), ['nivel-2', 'nivel-3', 'nivel-4']);
});

test('si un oyente da más XP a mitad del pago, los niveles de esa XP también se pagan, una vez y en orden', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { progression, events, users } = tc.services;
  const user = tc.createUser();
  let bonus = xpForLevel(6) - xpForLevel(3);
  events.on('level_up', (userId, data) => {
    if (data.level !== 2 || !bonus) return undefined;
    const extra = bonus;
    bonus = 0;
    return progression.addXp(userId, extra);      // como una misión que diera experiencia al subir de nivel
  });
  const out = progression.addXp(user.id, xpForLevel(3));
  assert.deepEqual(out.levelUps.map((l) => l.level), [2, 3, 4, 5, 6]);
  assert.equal(out.xp, xpForLevel(6));
  const after = users.getById(user.id);
  assert.deepEqual([after.xp, levelFromXp(after.xp).level], [xpForLevel(6), 6]);
  assert.equal(after.coins, ECONOMY.startCoins + 5 * ECONOMY.levelUpCoins);
  assert.equal(tc.db.prepare('SELECT levels_paid FROM users WHERE id = ?').pluck().get(user.id), 6);
  assert.deepEqual(progression.addXp(user.id, 1).levelUps, []);
});

test('addXp valida la cantidad y el usuario', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { progression } = tc.services;
  const user = tc.createUser();
  for (const bad of [-5, 1.5, '10', NaN]) assert.throws(() => progression.addXp(user.id, bad), TypeError);
  assert.throws(() => progression.addXp(999, 10), (err) => err.code === 'not_found');
  assert.deepEqual(progression.addXp(user.id, 0).levelUps, []);
});

test('trofeos: no bajan de 0, guardan el máximo y avisan del cambio de liga', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { progression, users, inventory } = tc.services;
  const user = tc.createUser();
  const events = [];
  tc.services.events.on('trophies', (userId, data) => { events.push(data); });
  assert.deepEqual(progression.addTrophies(user.id, -12).delta, 0);
  const up = progression.addTrophies(user.id, 520);
  assert.equal(up.trophies, 520);
  assert.equal(up.league.id, 'oro');
  assert.equal(up.leagueChanged, true);
  assert.deepEqual(up.rewards.items, [{ kind: 'frame', id: 'oro' }], 'el marco de la liga Oro se concede solo');
  assert.ok(inventory.ownsItem(user.id, 'frame', 'oro'));
  const down = progression.addTrophies(user.id, -400);
  assert.equal(down.trophies, 120);
  assert.equal(down.league.id, 'bronce');
  assert.equal(users.getById(user.id).bestTrophies, 520);
  assert.deepEqual(events.at(-1), { trophies: 120, leagueId: 'bronce' });
  assert.throws(() => progression.addTrophies(user.id, 1.5), TypeError);
  assert.equal(LEAGUES[0].id, 'bronce');
});

test('checkUnlocks: cosméticos y planetas por logro; idempotente', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { progression, packs, inventory } = tc.services;
  const user = tc.createUser();
  assert.deepEqual(progression.checkUnlocks(user.id).items, []);
  assert.equal(progression.hasAchievement(user.id, 'aciertos-500'), false);
  // Así marca un logro como conseguido el servicio de logros.
  tc.db.prepare('INSERT INTO achievements_state (user_id, achievement_id, progress, tier, unlocked_at, updated_at) VALUES (?, ?, 500, 1, ?, ?)').run(user.id, 'aciertos-500', Date.now(), Date.now());
  tc.db.prepare('INSERT INTO achievements_state (user_id, achievement_id, progress, tier, updated_at) VALUES (?, ?, 3, 0, ?)').run(user.id, 'combo-15', Date.now());
  assert.equal(progression.hasAchievement(user.id, 'aciertos-500'), true);
  assert.equal(progression.hasAchievement(user.id, 'combo-15'), false, 'con progreso pero sin conseguir');
  const out = progression.checkUnlocks(user.id);
  assert.deepEqual(out.items, [{ kind: 'title', id: 'cerebrito' }]);
  assert.deepEqual(out.packs, ['logro']);
  assert.ok(packs.owns(user.id, 'logro'));
  assert.ok(inventory.ownsItem(user.id, 'title', 'cerebrito'));
  const again = progression.checkUnlocks(user.id);
  assert.deepEqual([again.items, again.packs], [[], []]);
});

test('estrellas de aventura: el evento adventure_level desbloquea el planeta de estrellas', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { progression, events, packs } = tc.services;
  const user = tc.createUser();
  const addLevel = (level, stars) => tc.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, ?, ?, ?, 0)').run(user.id, 'alfa', level, stars);
  addLevel(1, 2);
  assert.equal(progression.totalStars(user.id), 2);
  assert.deepEqual(events.emit('adventure_level', user.id, { packId: 'alfa', level: 1, stars: 2, newStars: 2, boss: false, passed: true, firstClear: true }).packs, []);
  addLevel(2, 1);
  const out = events.emit('adventure_level', user.id, { packId: 'alfa', level: 2, stars: 1, newStars: 1, boss: false, passed: true, firstClear: true });
  assert.deepEqual(out.packs, ['estrellas']);
  assert.ok(packs.owns(user.id, 'estrellas'));
});
