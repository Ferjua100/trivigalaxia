// Servicios de economía y metajuego sin HTTP: cofres, ruleta, recompensa diaria, misiones y logros.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADVENTURE, DAILY_LOGIN_REWARDS, ECONOMY } from '../../shared/constants.js';
import { HELPS } from '../../shared/crosswords.js';
import { createTestContext } from '../helpers.js';
import { createRng } from '../../server/lib/rng.js';
import { gameDay, isoWeek, weekStart } from '../../server/lib/dates.js';
import { DUPLICATE_COINS, droppableItems, rollChest, spinWheel, wheelSectors } from '../../server/data/loot.js';
import { MISSIONS, MISSIONS_BY_ID, missionsOf } from '../../server/data/missions.js';
import { ACHIEVEMENTS, ACHIEVEMENTS_BY_ID } from '../../server/data/achievements.js';

const MY_MODULES = ['achievements.js', 'chests.js', 'daily.js', 'friends.js', 'leaderboards.js', 'missions.js', 'profile.js', 'shop.js', 'stats.js'];
const MONDAY = `${weekStart('2031-03-05')}T10:00:00Z`;

async function setup(t, opts) {
  const env = await createTestContext(opts);
  t.after(() => env.close());
  assert.deepEqual(env.ctx.loader.errors.filter((e) => MY_MODULES.includes(e.file)).map((e) => `${e.file}: ${e.error.message}`), []);
  return env;
}

const appError = (code) => (err) => err.name === 'AppError' && err.code === code;
const findSeed = (predicate, prefix = 's') => {
  for (let i = 0; i < 100000; i++) if (predicate(`${prefix}${i}`)) return `${prefix}${i}`;
  throw new Error('no hay semilla que cumpla la condición');
};
const wallet = (env, userId) => env.services.users.getWallet(userId);
const achieved = (env, userId) => env.services.progression.achievementIds(userId);
const tierOf = (env, userId, id) => env.db.prepare('SELECT tier FROM achievements_state WHERE user_id = ? AND achievement_id = ?').get(userId, id)?.tier ?? 0;

/** Registra `n` respuestas como lo haría un motor de partida. */
function answer(env, userId, n = 1, over = {}) {
  let rewards = env.services.rewards.emptyRewards();
  for (let i = 0; i < n; i++) {
    const result = env.services.activity.recordAnswer({
      userId, questionId: `alfa-1-${String((i % 30) + 1).padStart(3, '0')}`, packId: 'alfa', difficulty: 1, correct: true, ms: 9000, streak: 0, mode: 'classic', ...over,
    });
    rewards = env.services.rewards.mergeRewards(rewards, result.rewards);
  }
  return rewards;
}

const EVENT_PAYLOADS = {
  answer: (i) => ({ packId: ['alfa', 'beta', 'gamma', 'delta', 'nivel'][i % 5], difficulty: 1, correct: true, ms: 1500, streak: i + 1, mode: 'classic', online: false }),
  game_end: () => ({ mode: 'quick', online: true, packIds: ['alfa'], difficulty: 1, correct: 10, total: 10, perfect: true, score: 1500, maxStreak: 10, place: 1, players: 2, won: true }),
  adventure_level: () => ({ packId: 'alfa', level: 1, stars: 3, newStars: 0, boss: false, passed: true, firstClear: false }),
  daily_done: () => ({ correct: 8, total: 10, score: 1500 }),
  survival_end: () => ({ correct: 40 }),
  timeattack_end: () => ({ correct: 40 }),
  ladder_end: () => ({ step: 15, finalStep: 15, outcome: 'top', top: true, cleanStep: 15, lifelines: 0 }),
  review_done: () => ({ correct: 10, cleared: 5 }),
  crossword_done: () => ({ kind: 'daily', map: 'pirata', zone: null, n: null, stars: 3, newStars: 3, helps: 0, told: 0, guessed: true, rows: 6, own: 6, first: true, onTime: true, streak: 1, zoneDone: false, mapDone: false }),
  birds_run: (i) => ({ tipo: 'nivel', id: '1-1', mundo: 1, gana: true, estrellas: 3, nuevo: true, algoNuevo: true, perfecto: true, bien: 5, mal: 0, racha: 5, tablas: Object.fromEntries(Array.from({ length: 11 }, (_, n) => [n + 2, 5])), jefe: true, enemigos: 4, pajaros: [['red', 'blue', 'yellow', 'black'][i % 4]], objetos: 1 }),
  calc_answer: () => ({ ok: true, skill: 'tablas', level: 1 }),
};

/** Emite los eventos que hacen avanzar una misión hasta completarla. Devuelve las misiones completadas que vieron los emisores. */
function completeMission(env, userId, missionId) {
  const def = MISSIONS_BY_ID.get(missionId);
  const completed = [];
  const list = env.services.missions.list(userId);
  // Puede haberse completado ya de rebote, con los eventos de otra misión.
  if ([...list.daily.missions, ...list.weekly.missions].some((m) => m.id === missionId && m.completed)) return completed;
  for (let i = 0; i < 300; i++) {
    for (const type of Object.keys(def.events)) completed.push(...env.services.events.emit(type, userId, EVENT_PAYLOADS[type](i)).missions);
    if (completed.some((m) => m.id === missionId)) return completed;
    if (['w-dias-4', 'w-cruci-diario-4'].includes(missionId)) env.advanceDays(1);
  }
  throw new Error(`la misión ${missionId} no se completa`);
}

// ───────────────────────── cofres ─────────────────────────

test('cofres: abrir entrega el botín una sola vez y emite chest_opened', async (t) => {
  const env = await setup(t);
  const user = env.createUser();
  const chestId = env.services.inventory.addChest(user.id, 'silver', 'test');
  const before = wallet(env, user.id);
  const powerupsBefore = env.services.inventory.getPowerups(user.id);
  const result = env.services.chests.open(user.id, chestId, { rng: createRng('plata') });

  assert.deepEqual(result.chest, { id: chestId, type: 'silver', name: 'Cofre de plata', icon: '🎁' });
  assert.equal(result.contents[0].type, 'coins');
  assert.ok(result.contents[0].amount >= 120 && result.contents[0].amount <= 300);
  assert.ok(result.rewards.achievements.some((a) => a.id === 'cofres-1'), 'el evento chest_opened llega a los logros');
  assert.equal(result.wallet.coins, before.coins + result.rewards.coins);
  assert.equal(result.wallet.gems, before.gems + result.rewards.gems);
  const powerupsAfter = env.services.inventory.getPowerups(user.id);
  for (const drop of result.contents.filter((c) => c.type === 'powerup')) assert.equal(powerupsAfter[drop.id], powerupsBefore[drop.id] + drop.qty);
  assert.ok(result.contents.some((c) => c.type === 'powerup'), 'el de plata siempre trae comodín');
  assert.equal(env.services.inventory.countChests(user.id), 0);
  assert.equal(env.services.activity.getCounter(user.id, 'ach:chests'), 1);

  assert.throws(() => env.services.chests.open(user.id, chestId), appError('not_found'));
  assert.deepEqual(wallet(env, user.id), result.wallet, 'abrirlo otra vez no da nada');
});

test('cofres: no se puede abrir el cofre de otro jugador', async (t) => {
  const env = await setup(t);
  const owner = env.createUser();
  const thief = env.createUser();
  const chestId = env.services.inventory.addChest(owner.id, 'gold', 'test');
  const before = wallet(env, thief.id);
  assert.throws(() => env.services.chests.open(thief.id, chestId), appError('not_found'));
  assert.throws(() => env.services.chests.open(thief.id, 999999), appError('not_found'));
  assert.deepEqual(wallet(env, thief.id), before);
  assert.equal(env.services.inventory.countChests(owner.id), 1, 'el cofre sigue siendo de su dueño');
});

test('cofres: un cosmético nuevo se añade a la colección; repetido, se cambia por monedas', async (t) => {
  const env = await setup(t);
  const locked = ['gamma', 'delta'];
  const seed = findSeed((s) => rollChest('gold', createRng(s), { lockedPackIds: locked }).bundle.items.length === 1);
  const expected = rollChest('gold', createRng(seed), { lockedPackIds: locked });
  const drop = expected.contents.find((c) => c.type === 'item');

  const lucky = env.createUser();
  const first = env.services.chests.open(lucky.id, env.services.inventory.addChest(lucky.id, 'gold', 'test'), { rng: createRng(seed) });
  assert.deepEqual(first.rewards.items, [{ kind: drop.kind, id: drop.id }]);
  assert.equal(first.contents.find((c) => c.type === 'item').duplicate, false);
  assert.ok(env.services.inventory.ownsItem(lucky.id, drop.kind, drop.id));

  // El mismo cofre (misma semilla) para alguien que ya lo tiene todo.
  const collector = env.createUser();
  for (const item of droppableItems(['comun', 'raro', 'epico', 'legendario'])) env.services.inventory.grantItem(collector.id, item.kind, item.id, 'test');
  const before = wallet(env, collector.id);
  const second = env.services.chests.open(collector.id, env.services.inventory.addChest(collector.id, 'gold', 'test'), { rng: createRng(seed) });
  const duplicate = second.contents.find((c) => c.type === 'item');
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.coins, DUPLICATE_COINS[duplicate.rarity]);
  assert.deepEqual(second.rewards.items, []);
  const achievementCoins = second.rewards.achievements.reduce((sum, a) => sum + a.reward.coins, 0);
  assert.equal(second.rewards.coins, second.contents[0].amount + duplicate.coins + achievementCoins);
  assert.equal(second.wallet.coins, before.coins + second.rewards.coins);
});

test('cofres: el de oro puede traer un planeta de pago que no tengas (y solo de esos)', async (t) => {
  const env = await setup(t);
  const locked = ['gamma', 'delta'];
  const seed = findSeed((s) => rollChest('gold', createRng(s), { lockedPackIds: locked }).bundle.packs.length === 1);
  const user = env.createUser();
  assert.deepEqual(env.services.chests.lockedPaidPackIds(user.id), locked);
  const result = env.services.chests.open(user.id, env.services.inventory.addChest(user.id, 'gold', 'test'), { rng: createRng(seed) });
  const pack = result.contents.find((c) => c.type === 'pack');
  assert.ok(locked.includes(pack.id));
  assert.deepEqual([pack.name, pack.emoji], [env.services.packs.get(pack.id).name, env.services.packs.get(pack.id).emoji], 'con nombre y emoji para animarlo');
  assert.deepEqual(result.rewards.packs, [pack.id]);
  assert.ok(env.services.packs.owns(user.id, pack.id));
  assert.ok(result.rewards.achievements.some((a) => a.id === 'primer-planeta'), 'pack_owned llega a los logros');

  // Con todos los planetas de pago ya en propiedad, la misma tirada no da planeta.
  const owner = env.createUser();
  env.services.rewards.grant(owner.id, { packs: locked });
  assert.deepEqual(env.services.chests.lockedPaidPackIds(owner.id), []);
  const none = env.services.chests.open(owner.id, env.services.inventory.addChest(owner.id, 'gold', 'test'), { rng: createRng(seed) });
  assert.equal(none.contents.some((c) => c.type === 'pack'), false);
  assert.deepEqual(none.rewards.packs, []);
});

// ───────────────────────── ruleta ─────────────────────────

test('ruleta: cada sector entrega exactamente su premio, el día que toque', async (t) => {
  const env = await setup(t);
  for (let d = 0; d < 6; d++, env.advanceDays(1)) {       // seis días: los seis premios estrella
    const sectors = wheelSectors(gameDay(env.ctx.now()));
    for (const sector of sectors) {
      const seed = findSeed((s) => spinWheel(createRng(s), sectors).index === sector.index);
      const user = env.createUser();
      const state = () => ({ wallet: wallet(env, user.id), powerups: env.services.inventory.getPowerups(user.id), chests: env.services.inventory.countChests(user.id), bag: env.services.crosswordHelps.bag(user.id) });
      const before = state();
      const result = env.services.daily.spin(user.id, { rng: createRng(seed) });
      const after = state();
      assert.equal(result.index, sector.index);
      assert.equal(result.sector.label, sector.label);
      assert.equal(result.sector.weight, undefined, 'el peso no se enseña');
      const achievementCoins = result.rewards.achievements.reduce((sum, a) => sum + a.reward.coins, 0);
      assert.equal(result.rewards.coins, (sector.bundle.coins ?? 0) + achievementCoins, `sector ${sector.label}`);
      assert.equal(result.rewards.gems, sector.bundle.gems ?? 0);
      assert.equal(result.wallet.coins, before.wallet.coins + result.rewards.coins);
      assert.equal(result.wallet.gems, before.wallet.gems + result.rewards.gems);
      if (sector.kind === 'powerup') assert.equal(after.powerups[sector.powerup], (before.powerups[sector.powerup] ?? 0) + sector.amount);
      if (sector.kind === 'chest') assert.deepEqual([after.chests, result.rewards.chests], [before.chests + 1, [sector.chest]]);
      assert.deepEqual(result.rewards.helps, sector.help ? { [sector.help]: 1 } : undefined);
      assert.deepEqual(after.bag, { ...before.bag, ...(sector.help && { [sector.help]: before.bag[sector.help] + 1 }) });
      const shown = env.services.daily.state(user).wheel;
      assert.deepEqual([shown.lastResult, shown.sectors[sector.index]], [result.sector, result.sector]);
    }
  }
});

test('ruleta: ayudas de crucigramas con la bolsa llena, con los crucigramas apagados y con una tirada de la ruleta anterior', async (t) => {
  const env = await setup(t);
  const sectors = wheelSectors(gameDay(env.ctx.now())), help = sectors.find((s) => s.help && !s.star);
  const seed = findSeed((s) => spinWheel(createRng(s), sectors).index === help.index);

  // No le cabe ninguna más: recibe lo que vale en la tienda.
  const full = env.createUser();
  env.db.prepare('INSERT INTO crossword_helps (user_id, kind, qty) VALUES (?, ?, 99)').run(full.id, help.help);
  const paid = env.services.daily.spin(full.id, { rng: createRng(seed) });
  assert.equal(paid.rewards.helps, undefined);
  assert.equal(paid.rewards.coins - paid.rewards.achievements.reduce((sum, a) => sum + a.reward.coins, 0), HELPS[help.help].price);

  // Le toca una ayuda y el profe apaga después los crucigramas: se sigue viendo lo que le tocó, y a los demás ya no les sale ninguna.
  const lucky = env.createUser(), other = env.createUser();
  const won = env.services.daily.spin(lucky.id, { rng: createRng(seed) });
  assert.deepEqual(won.rewards.helps, { [help.help]: 1 });
  const { control } = env.services, isModeOn = control.isModeOn;
  t.mock.method(control, 'isModeOn', (mode) => mode !== 'crosswords' && isModeOn(mode));
  assert.deepEqual(env.services.daily.state(lucky).wheel.sectors[help.index], won.sector);
  assert.ok(env.services.daily.state(other).wheel.sectors.every((s) => s.kind !== 'help'));

  // Giró por la mañana con la versión anterior (que solo guardaba sector, clase y nombre) y entra después de actualizar.
  env.db.prepare("UPDATE daily_state SET wheel_result = ? WHERE user_id = ?").run(JSON.stringify({ index: 4, kind: 'coins', label: '151 monedas' }), lucky.id);
  assert.deepEqual(env.services.daily.state(lucky).wheel.sectors[4], { amount: 151, icon: '🎁', index: 4, kind: 'coins', label: '151 monedas' });
});

test('ruleta: una tirada al día', async (t) => {
  const env = await setup(t);
  const user = env.createUser();
  assert.equal(env.services.daily.state(user).wheel.available, true);
  const first = env.services.daily.spin(user.id);
  assert.ok(first.rewards.achievements.some((a) => a.id === 'ruleta-1'));
  const state = env.services.daily.state(user);
  assert.equal(state.wheel.available, false);
  assert.equal(state.wheel.spinsLeft, 0);
  assert.equal(state.wheel.lastResult.index, first.index);
  assert.equal(state.wheel.sectors.length, 8);
  const after = wallet(env, user.id);
  assert.throws(() => env.services.daily.spin(user.id), appError('conflict'));
  assert.deepEqual(wallet(env, user.id), after);

  env.advanceDays(1);
  assert.equal(env.services.daily.state(user).wheel.available, true);
  assert.equal(env.services.daily.state(user).wheel.lastResult, null);
  env.services.daily.spin(user.id);
  assert.throws(() => env.services.daily.spin(user.id), appError('conflict'));
  assert.equal(env.services.activity.getCounter(user.id, 'ach:wheel'), 2);
});

// ───────────────────────── recompensa diaria ─────────────────────────

/** Cuenta el día de entrada (lo que hace el middleware en la primera petición del día) y devuelve el usuario fresco. */
function enter(env, userId) {
  env.services.users.registerLoginDay(userId);
  return env.services.users.getById(userId);
}

test('recompensa diaria: ciclo completo de 7 días y vuelta a empezar', async (t) => {
  const env = await setup(t);
  env.setNow('2031-03-03T10:00:00Z');
  let user = enter(env, env.createUser().id);
  for (let day = 1; day <= 8; day++) {
    if (day > 1) { env.advanceDays(1); user = enter(env, user.id); }
    const expected = DAILY_LOGIN_REWARDS[(day - 1) % 7];
    const state = env.services.daily.state(user).loginReward;
    assert.equal(state.available, true);
    assert.equal(state.cycleDay, expected.day);
    assert.equal(state.streak, day);
    assert.equal(state.calendar.find((c) => c.state === 'available').day, expected.day);

    const before = { wallet: wallet(env, user.id), powerups: env.services.inventory.getPowerups(user.id), chests: env.services.inventory.listChests(user.id).length };
    const result = env.services.daily.claim(user.id);
    assert.equal(result.cycleDay, expected.day);
    assert.equal(result.reward.coins, expected.coins);
    const achievementCoins = result.rewards.achievements.reduce((sum, a) => sum + a.reward.coins, 0);
    assert.equal(result.rewards.coins, expected.coins + achievementCoins, `día ${day}`);
    assert.equal(result.wallet.coins, before.wallet.coins + result.rewards.coins);
    assert.equal(result.wallet.gems, before.wallet.gems + result.rewards.gems);
    assert.ok(result.rewards.gems >= (expected.gems ?? 0));
    if (expected.powerup) assert.equal(env.services.inventory.getPowerups(user.id)[expected.powerup], before.powerups[expected.powerup] + 1);
    if (expected.chest) {
      assert.deepEqual(result.rewards.chests, [expected.chest]);
      assert.equal(env.services.inventory.listChests(user.id).at(-1).type, expected.chest);
    } else {
      assert.equal(env.services.inventory.listChests(user.id).length, before.chests);
    }

    const after = env.services.daily.state(user).loginReward;
    assert.equal(after.available, false);
    assert.equal(after.claimedToday, true);
    assert.equal(after.calendar.find((c) => c.day === expected.day).state, 'claimed');
  }
  assert.equal(env.services.activity.getCounter(user.id, 'ach:daily_rewards'), 8);
  assert.ok(achieved(env, user.id).has('recompensas-7'));
});

test('recompensa diaria: no se puede recoger dos veces el mismo día', async (t) => {
  const env = await setup(t);
  const user = enter(env, env.createUser().id);
  env.services.daily.claim(user.id);
  const after = wallet(env, user.id);
  for (let i = 0; i < 3; i++) assert.throws(() => env.services.daily.claim(user.id), appError('conflict'));
  assert.deepEqual(wallet(env, user.id), after);
  assert.equal(env.db.prepare("SELECT COUNT(*) AS n FROM wallet_log WHERE user_id = ? AND reason = 'daily_reward'").get(user.id).n, 1);
  assert.throws(() => env.services.daily.claim(999999), appError('not_found'));
});

test('recompensa diaria: avanza una casilla cada vez que se recoge, pasen los días que pasen', async (t) => {
  const env = await setup(t);
  env.setNow('2031-03-06T10:00:00Z'); // jueves
  let user = enter(env, env.createUser().id);
  const got = [env.services.daily.claim(user.id).cycleDay];
  for (const gap of [7, 7, 1, 45, 2, 7, 7, 7]) {
    env.advanceDays(gap);
    user = enter(env, user.id);
    const state = env.services.daily.state(user).loginReward;
    const result = env.services.daily.claim(user.id);
    assert.deepEqual([state.available, state.cycleDay], [true, result.cycleDay]);
    assert.deepEqual(result.reward, { powerup: null, chest: null, gems: 0, ...DAILY_LOGIN_REWARDS[result.cycleDay - 1] });
    got.push(result.cycleDay);
  }
  assert.deepEqual(got, [1, 2, 3, 4, 5, 6, 7, 1, 2]);
  assert.equal(env.services.daily.state(user).loginReward.streak, 9, 'los días que ha venido');
});

test('recompensa diaria: el día que no se recoge no se pierde: la próxima vez espera el mismo premio', async (t) => {
  const env = await setup(t);
  env.setNow('2031-03-03T10:00:00Z');
  let user = enter(env, env.createUser().id);
  assert.equal(env.services.daily.claim(user.id).cycleDay, 1);
  for (const gap of [1, 1, 7]) { // entra tres días y no recoge ninguno
    env.advanceDays(gap);
    user = enter(env, user.id);
    const { cycleDay, available, calendar } = env.services.daily.state(user).loginReward;
    assert.deepEqual([cycleDay, available], [2, true]);
    assert.deepEqual(calendar.map((c) => c.state), ['past', 'available', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
  }
  assert.equal(env.services.daily.claim(user.id).cycleDay, 2);
  assert.deepEqual([env.services.daily.state(user).loginReward.cycleDay, env.services.daily.state(user).loginReward.claimedToday], [2, true]);
});

// ───────────────────────── misiones ─────────────────────────

test('misiones: 3 diarias y 3 semanales, fijas durante su periodo', async (t) => {
  const env = await setup(t);
  env.setNow(MONDAY);
  const user = env.createUser();
  const first = env.services.missions.list(user.id);
  assert.equal(first.daily.missions.length, 3);
  assert.equal(first.weekly.missions.length, 3);
  assert.equal(first.day, gameDay(env.ctx.now()));
  assert.equal(first.week, isoWeek(first.day));
  assert.deepEqual(first.daily.bonus, { chest: 'wood', claimed: 0, total: 3, granted: false });
  assert.ok(first.daily.resetsInMs > 0 && first.daily.resetsInMs <= 86_400_000);
  assert.ok(first.weekly.resetsInMs > 6 * 86_400_000 && first.weekly.resetsInMs <= 7 * 86_400_000);
  for (const mission of [...first.daily.missions, ...first.weekly.missions]) {
    const def = MISSIONS_BY_ID.get(mission.id);
    assert.equal(mission.name, def.name);
    assert.equal(mission.target, def.target);
    assert.deepEqual([mission.progress, mission.completed, mission.claimed, mission.claimable], [0, false, false, false]);
    assert.equal(mission.reward.coins, def.reward.coins);
  }
  // resetsInMs baja con el reloj real: se compara todo lo demás.
  const stable = (list) => ({ ...list, daily: { ...list.daily, resetsInMs: 0 }, weekly: { ...list.weekly, resetsInMs: 0 } });
  assert.deepEqual(stable(env.services.missions.list(user.id)), stable(first));
  assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM missions_state WHERE user_id = ?').get(user.id).n, 6);

  // Los planetas de prueba gratuitos son 2: no pueden tocar misiones que piden 3 o 4 planetas ni repaso.
  const ids = [...first.daily.missions, ...first.weekly.missions].map((m) => m.id);
  for (const id of ['d-planetas-3', 'w-planetas-4', 'd-repaso-1']) assert.ok(!ids.includes(id));

  // Otro día de la misma semana: diarias nuevas y a cero, semanales iguales.
  env.advanceDays(1);
  const second = env.services.missions.list(user.id);
  assert.notEqual(second.day, first.day);
  assert.equal(second.week, first.week);
  assert.deepEqual(second.weekly.missions.map((m) => m.id), first.weekly.missions.map((m) => m.id));
  assert.equal(second.daily.missions.length, 3);
  // Semana siguiente: semanales nuevas (fila nueva).
  env.advanceDays(7);
  const third = env.services.missions.list(user.id);
  assert.notEqual(third.week, first.week);
  assert.equal(third.weekly.missions.length, 3);
  assert.equal(env.db.prepare("SELECT COUNT(*) AS n FROM missions_state WHERE user_id = ? AND period = 'weekly'").get(user.id).n, 6);
});

test('misiones: el control parental sin online nunca recibe misiones de batalla', async (t) => {
  const env = await setup(t);
  env.setNow(MONDAY);
  const user = env.createUser();
  env.services.users.setOnlinePermission(user.id, 'off');
  for (let i = 0; i < 40; i++) {
    const list = env.services.missions.list(user.id);
    for (const mission of [...list.daily.missions, ...list.weekly.missions]) assert.ok(!MISSIONS_BY_ID.get(mission.id).requires?.online, mission.id);
    env.advanceDays(1);
  }
});

test('misiones: TODAS las definiciones se pueden completar con los eventos del bus y dan su premio', async (t) => {
  const env = await setup(t);
  const insert = env.db.prepare('INSERT INTO missions_state (user_id, period, period_key, mission_id, slot, progress, target) VALUES (?, ?, ?, ?, ?, 0, ?)');
  for (const def of MISSIONS) {
    env.setNow(MONDAY);
    const user = env.createUser();
    const day = gameDay(env.ctx.now());
    const key = def.period === 'daily' ? day : isoWeek(day);
    // Se fuerza el reparto: la misión a probar y dos compañeras para que no salte el cofre de las diarias.
    const others = missionsOf(def.period).filter((m) => m.id !== def.id && m.group !== def.group).slice(0, 2);
    [def, ...others].forEach((mission, slot) => insert.run(user.id, def.period, key, mission.id, slot, mission.target));

    // Las de Multiplica Birds, a quien ha jugado hace poco.
    if (def.requires?.birds) env.db.prepare("INSERT INTO birds_runs (user_id, run, tipo, nivel, started_at) VALUES (?, '0000000000000001', 'nivel', '1-1', ?)").run(user.id, env.ctx.now());
    const seen = completeMission(env, user.id, def.id);
    const completed = seen.find((m) => m.id === def.id);
    assert.deepEqual([completed.completed, completed.claimable, completed.progress], [true, true, def.target], def.id);
    const listed = env.services.missions.list(user.id);
    const mission = listed[def.period].missions.find((m) => m.id === def.id);
    assert.equal(mission.claimable, true, def.id);
    assert.equal(mission.progress, def.target, `${def.id}: el progreso no pasa del objetivo`);
    assert.ok(listed.claimable >= 1);

    const before = wallet(env, user.id);
    const result = env.services.missions.claim(user.id, def.id);
    assert.equal(result.mission.claimed, true);
    assert.equal(result.bonus, false);
    // Si la XP de la misión le sube de nivel y con el nivel llega un planeta, el logro «Nuevo mundo» suma sus monedas
    // al total (el premio del nivel va aparte, en levelUps, y es justo el de la tabla del Camino).
    const fromAchievements = result.rewards.achievements.reduce((sum, a) => sum + (a.reward.coins ?? 0), 0);
    assert.equal(result.rewards.coins, def.reward.coins + fromAchievements, def.id);
    assert.equal(result.rewards.xp, def.reward.xp, def.id);
    assert.equal(result.rewards.gems, def.reward.gems ?? 0, def.id);
    const levelCoins = result.rewards.levelUps.reduce((sum, l) => sum + l.rewards.coins, 0);
    assert.equal(result.wallet.coins, before.coins + def.reward.coins + fromAchievements + levelCoins, def.id);
    assert.equal(result.wallet.xp, before.xp + def.reward.xp, def.id);
    assert.throws(() => env.services.missions.claim(user.id, def.id), appError('conflict'), def.id);
  }
});

test('misiones: recoger las 3 diarias da el cofre de madera, una sola vez', async (t) => {
  const env = await setup(t);
  env.setNow(MONDAY);
  const user = env.createUser();
  const { daily } = env.services.missions.list(user.id);
  const ids = daily.missions.map((m) => m.id);

  // Sin completar no se puede recoger.
  const start = wallet(env, user.id);
  assert.throws(() => env.services.missions.claim(user.id, ids[0]), appError('conflict'));
  assert.throws(() => env.services.missions.claim(user.id, 'd-no-existe'), appError('not_found'));
  const notMine = missionsOf('daily').find((m) => !ids.includes(m.id)).id;
  assert.throws(() => env.services.missions.claim(user.id, notMine), appError('not_found'));
  assert.deepEqual(wallet(env, user.id), start);

  for (const id of ids) completeMission(env, user.id, id);
  assert.ok(env.services.missions.countClaimable(user.id) >= 3);
  const chestsBefore = env.services.inventory.countChests(user.id);
  const first = env.services.missions.claim(user.id, ids[0]);
  const second = env.services.missions.claim(user.id, ids[1]);
  assert.deepEqual([first.bonus, second.bonus], [false, false]);
  assert.deepEqual(first.rewards.chests, []);
  assert.equal(env.services.missions.list(user.id).daily.bonus.claimed, 2);
  const third = env.services.missions.claim(user.id, ids[2]);
  assert.equal(third.bonus, true);
  assert.deepEqual(third.rewards.chests, ['wood']);
  assert.ok(third.rewards.achievements.some((a) => a.id === 'dia-completo-1'));
  assert.equal(env.services.inventory.countChests(user.id), chestsBefore + 1);
  assert.deepEqual(env.services.missions.list(user.id).daily.bonus, { chest: 'wood', claimed: 3, total: 3, granted: true });

  const after = wallet(env, user.id);
  for (const id of ids) assert.throws(() => env.services.missions.claim(user.id, id), appError('conflict'));
  assert.deepEqual(wallet(env, user.id), after);
  assert.equal(env.services.inventory.countChests(user.id), chestsBefore + 1);
  assert.equal(env.services.activity.getCounter(user.id, 'ach:missions'), 3);
  assert.equal(env.services.activity.getCounter(user.id, 'ach:mission_sets'), 1);
});

test('misiones: claimAll recoge todo lo pendiente y las de ayer ya no valen', async (t) => {
  const env = await setup(t);
  env.setNow(MONDAY);
  const user = env.createUser();
  const list = env.services.missions.list(user.id);
  assert.deepEqual(env.services.missions.claimAll(user.id).claimed, [], 'sin nada completado no recoge nada');
  const dailyIds = list.daily.missions.map((m) => m.id);
  completeMission(env, user.id, dailyIds[0]);
  completeMission(env, user.id, dailyIds[1]);

  const pending = env.services.missions.list(user.id);
  const claimable = [...pending.daily.missions, ...pending.weekly.missions].filter((m) => m.claimable);
  assert.equal(pending.claimable, claimable.length);
  const before = wallet(env, user.id);
  const result = env.services.missions.claimAll(user.id);
  assert.deepEqual(result.claimed.map((m) => m.id).sort(), claimable.map((m) => m.id).sort());
  assert.ok(result.rewards.coins >= claimable.reduce((sum, m) => sum + m.reward.coins, 0));
  assert.equal(result.rewards.xp, claimable.reduce((sum, m) => sum + m.reward.xp, 0));
  const levelCoins = result.rewards.levelUps.reduce((sum, l) => sum + l.rewards.coins, 0);
  assert.equal(result.wallet.coins, before.coins + result.rewards.coins + levelCoins);
  assert.equal(env.services.missions.countClaimable(user.id), 0);
  assert.deepEqual(env.services.missions.claimAll(user.id).claimed, []);

  // Una diaria completada y sin recoger caduca al cambiar el día.
  const last = dailyIds[2];
  const lastDone = env.services.missions.list(user.id).daily.missions.find((m) => m.id === last);
  if (!lastDone.completed) completeMission(env, user.id, last);
  if (env.services.missions.list(user.id).daily.missions.find((m) => m.id === last).claimable) {
    env.advanceDays(1);
    const today = env.services.missions.list(user.id).daily.missions;
    const same = today.find((m) => m.id === last);
    if (same) assert.equal(same.claimable, false, 'si vuelve a tocar, empieza de cero');
    else assert.throws(() => env.services.missions.claim(user.id, last), appError('not_found'));
  }
});

test('misiones: el progreso solo cuenta lo que pide la misión', async (t) => {
  const env = await setup(t);
  env.setNow(MONDAY);
  const user = env.createUser();
  const day = gameDay(env.ctx.now());
  const insert = env.db.prepare('INSERT INTO missions_state (user_id, period, period_key, mission_id, slot, progress, target) VALUES (?, ?, ?, ?, ?, 0, ?)');
  ['d-aciertos-20', 'd-rapidas-10', 'd-combo-5'].forEach((id, slot) => insert.run(user.id, 'daily', day, id, slot, MISSIONS_BY_ID.get(id).target));
  const progress = () => Object.fromEntries(env.services.missions.list(user.id).daily.missions.map((m) => [m.id, m.progress]));

  answer(env, user.id, 3, { correct: false, ms: 1000 });           // fallos: nada
  assert.deepEqual(progress(), { 'd-aciertos-20': 0, 'd-rapidas-10': 0, 'd-combo-5': 0 });
  answer(env, user.id, 2, { correct: true, ms: 9000, streak: 2 }); // aciertos lentos
  assert.deepEqual(progress(), { 'd-aciertos-20': 2, 'd-rapidas-10': 0, 'd-combo-5': 2 });
  answer(env, user.id, 1, { correct: true, ms: 2000, streak: 4 }); // acierto rápido con combo de 4
  assert.deepEqual(progress(), { 'd-aciertos-20': 3, 'd-rapidas-10': 1, 'd-combo-5': 4 });
  answer(env, user.id, 1, { correct: true, ms: 2000, streak: 1 }); // el combo guarda el máximo, no baja
  assert.deepEqual(progress(), { 'd-aciertos-20': 4, 'd-rapidas-10': 2, 'd-combo-5': 4 });
  const rewards = answer(env, user.id, 1, { correct: true, ms: 9000, streak: 9 }); // combo de sobra: se queda en el objetivo
  assert.deepEqual(rewards.missions.map((m) => m.id), ['d-combo-5']);
  assert.deepEqual(progress(), { 'd-aciertos-20': 5, 'd-rapidas-10': 2, 'd-combo-5': 5 });
  // Una misión completada ya no se mueve ni vuelve a avisar.
  assert.deepEqual(answer(env, user.id, 1, { correct: true, streak: 12 }).missions, []);

  // Los invitados (userId null) no generan nada.
  assert.deepEqual(env.services.events.emit('answer', null, EVENT_PAYLOADS.answer(0)).missions, []);
});

// ───────────────────────── logros ─────────────────────────

test('logros: el primer acierto da su logro y su premio, una sola vez', async (t) => {
  const env = await setup(t);
  const user = env.createUser();
  const before = wallet(env, user.id);
  assert.deepEqual(answer(env, user.id, 1, { correct: false }).achievements, []);
  const rewards = answer(env, user.id, 1);
  assert.deepEqual(rewards.achievements, [{ id: 'primer-acierto', name: 'Primer acierto', icon: '🌱', tier: 1, tierName: 'unico', description: 'Acierta tu primera pregunta.', reward: { coins: 20, gems: 0 } }]);
  assert.equal(rewards.coins, 20);
  assert.equal(wallet(env, user.id).coins, before.coins + 20);
  assert.ok(env.services.progression.hasAchievement(user.id, 'primer-acierto'));
  assert.deepEqual(answer(env, user.id, 5).achievements, []);
  assert.equal(wallet(env, user.id).coins, before.coins + 20);
  assert.equal(env.services.achievements.countNew(user.id), 1);
});

test('logros: aciertos-500 da el título, el planeta que depende de él y sube de nivel hasta oro', async (t) => {
  const env = await setup(t);
  const user = env.createUser();
  const rewards = env.ctx.tx(() => answer(env, user.id, 499));
  assert.ok(rewards.achievements.some((a) => a.id === 'aciertos-100'));
  assert.ok(!achieved(env, user.id).has('aciertos-500'));
  assert.ok(!env.services.packs.owns(user.id, 'logro'));

  const last = answer(env, user.id, 1);
  const unlocked = last.achievements.find((a) => a.id === 'aciertos-500');
  assert.deepEqual([unlocked.tier, unlocked.tierName, unlocked.reward.coins, unlocked.reward.gems], [1, 'bronce', 200, 2]);
  assert.deepEqual(last.items, [{ kind: 'title', id: 'cerebrito' }]);
  assert.deepEqual(last.packs, ['logro'], 'el planeta con unlock achievement se concede solo');
  assert.ok(env.services.inventory.ownsItem(user.id, 'title', 'cerebrito'));
  assert.ok(env.services.packs.owns(user.id, 'logro'));
  assert.equal(tierOf(env, user.id, 'aciertos-500'), 1);

  env.services.activity.incrCounter(user.id, 'correct', 3499);
  const gold = answer(env, user.id, 1);
  assert.deepEqual(gold.achievements.filter((a) => a.id === 'aciertos-500').map((a) => a.tierName), ['plata', 'oro'], 'salta dos niveles de golpe');
  assert.equal(gold.coins, 400 + 800);
  assert.equal(gold.gems, 4 + 8);
  assert.equal(tierOf(env, user.id, 'aciertos-500'), 3);
  assert.deepEqual(answer(env, user.id, 3).achievements.filter((a) => a.id === 'aciertos-500'), []);
});

test('logros: respuestas rápidas, combos y preguntas difíciles', async (t) => {
  const env = await setup(t);
  const user = env.createUser();
  env.ctx.tx(() => answer(env, user.id, 49, { ms: 5000 }));
  assert.ok(achieved(env, user.id).has('rapido-10'));
  assert.ok(!achieved(env, user.id).has('rapido-50'));
  answer(env, user.id, 5, { ms: 5001 }); // por encima del límite no cuenta
  answer(env, user.id, 5, { ms: 1000, correct: false });
  assert.ok(!achieved(env, user.id).has('rapido-50'));
  const fast = answer(env, user.id, 1, { ms: 800 });
  assert.ok(fast.achievements.some((a) => a.id === 'rapido-50'));
  assert.deepEqual(fast.items, [{ kind: 'title', id: 'rayo' }]);

  const combo = answer(env, user.id, 1, { streak: 15 });
  assert.deepEqual(combo.achievements.map((a) => a.id).sort(), ['combo-10', 'combo-15', 'combo-5']);
  assert.deepEqual(combo.items, [{ kind: 'title', id: 'imparable' }]);
  assert.equal(combo.coins, 40 + 100 + 200);
  assert.equal(combo.gems, 1 + 2);

  env.ctx.tx(() => answer(env, user.id, 24, { difficulty: 3, questionId: 'alfa-3-001' }));
  assert.ok(!achieved(env, user.id).has('dificiles-25'));
  assert.ok(answer(env, user.id, 1, { difficulty: 3, questionId: 'alfa-3-002' }).achievements.some((a) => a.id === 'dificiles-25'));
});

test('logros de Campaña: niveles, estrellas, jefes y planeta perfecto', async (t) => {
  const packs = Array.from({ length: 6 }, (_, i) => ({ id: `p${i + 1}`, unlock: { type: 'free' } }));
  const env = await setup(t, { packs });
  const user = env.createUser();
  const save = env.db.prepare(`INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, ?, ?, ?, 0)
    ON CONFLICT (user_id, pack_id, level) DO UPDATE SET stars = excluded.stars`);
  const clear = (packId, level, stars) => {
    save.run(user.id, packId, level, stars);
    return env.services.events.emit('adventure_level', user.id, { packId, level, stars, newStars: stars, boss: level === ADVENTURE.levelsPerPlanet, passed: stars > 0, firstClear: true });
  };

  const first = clear('p1', 1, 3);
  assert.deepEqual(first.achievements.map((a) => a.id), ['primer-nivel']);
  for (let level = 2; level <= 9; level++) clear('p1', level, 3);
  assert.ok(achieved(env, user.id).has('niveles-perfectos-5'));
  const boss = clear('p1', 10, 2);
  assert.ok(boss.achievements.some((a) => a.id === 'primer-jefe'));
  assert.ok(!achieved(env, user.id).has('aventura-completa'), '29 estrellas no bastan');
  assert.ok(!achieved(env, user.id).has('estrellas-30'));

  const perfect = clear('p1', 10, 3);
  assert.deepEqual(perfect.achievements.map((a) => a.id).sort(), ['aventura-completa', 'estrellas-30']);
  assert.deepEqual(perfect.items.map((i) => `${i.kind}/${i.id}`).sort(), ['avatar/campeon', 'title/sabio']);

  // Jefes de otros cuatro planetas (basta con una fila del nivel 10 superado).
  for (const packId of ['p2', 'p3', 'p4']) clear(packId, 10, 1);
  assert.ok(!achieved(env, user.id).has('aventura-5-jefes'));
  const fifth = clear('p5', 10, 1);
  assert.ok(fifth.achievements.some((a) => a.id === 'aventura-5-jefes' && a.tierName === 'bronce'));
  assert.deepEqual(fifth.items.map((i) => `${i.kind}/${i.id}`).sort(), ['avatar/pirata', 'title/cazajefes']);
  // Un nivel no superado (0 estrellas) no cuenta como jefe vencido.
  save.run(user.id, 'p6', 10, 0);
  env.services.events.emit('adventure_level', user.id, { packId: 'p6', level: 10, stars: 0, newStars: 0, boss: true, passed: false, firstClear: false });
  const bosses = env.services.achievements.list(user.id).achievements.find((a) => a.id === 'aventura-5-jefes');
  assert.deepEqual([bosses.tier, bosses.progress, bosses.target], [1, 5, 10]);
});

test('logros: planetas-10 al reunir diez planetas', async (t) => {
  const packs = [
    { id: 'libre1', unlock: { type: 'free' } }, { id: 'libre2', unlock: { type: 'free' } },
    ...Array.from({ length: 10 }, (_, i) => ({ id: `pago${i + 1}`, unlock: { type: 'coins', price: 100 } })),
  ];
  const env = await setup(t, { packs });
  const user = env.createUser();
  const first = env.services.rewards.grant(user.id, { packs: ['pago1'] });
  assert.deepEqual(first.achievements.map((a) => a.id), ['primer-planeta']);
  const more = env.services.rewards.grant(user.id, { packs: ['pago2', 'pago3', 'pago4', 'pago5', 'pago6', 'pago7'] });
  assert.deepEqual(more.achievements, []);
  const tenth = env.services.rewards.grant(user.id, { packs: ['pago8'] });
  assert.deepEqual(tenth.achievements.map((a) => `${a.id}:${a.tierName}`), ['planetas-10:bronce']);
  assert.deepEqual(tenth.items, [{ kind: 'title', id: 'coleccionista' }]);
  assert.equal(tenth.coins, 300);
  assert.equal(tenth.gems, 3);
});

test('logros de constancia: haber venido 3, 7 y 30 días, sean o no seguidos', async (t) => {
  const env = await setup(t);
  env.setNow('2031-03-01T10:00:00Z');
  const user = env.createUser();
  const unlockedOn = {};
  for (let day = 1; day <= 30; day++) {
    if (day > 1) env.advanceDays(day % 2 ? 7 : 1); // dos días por semana, más o menos
    const result = env.services.users.registerLoginDay(user.id);
    assert.equal(result.days, day);
    // (El planeta de prueba «racha» se desbloquea el día 2 y trae su propio logro: aquí solo miramos los de los días.)
    for (const a of result.rewards.achievements.filter((x) => x.id.startsWith('racha-'))) unlockedOn[a.id] = day;
    if (day === 30) assert.deepEqual(result.rewards.items.map((i) => `${i.kind}/${i.id}`).sort(), ['frame/racha', 'title/constante']);
  }
  assert.deepEqual(unlockedOn, { 'racha-3-dias': 3, 'racha-7-dias': 7, 'racha-30-dias': 30 });
  assert.ok(env.services.inventory.ownsItem(user.id, 'frame', 'racha'));
});

test('logros: nivel, liga, partidas, modos y avisos internos', async (t) => {
  const env = await setup(t);
  const user = env.createUser();
  const { rewards, progression, activity, events, achievements } = env.services;

  // Nivel 5: 60 + 100 + 140 + 180 XP.
  const levels = rewards.grant(user.id, { xp: 480 });
  assert.deepEqual(levels.levelUps.map((l) => l.level), [2, 3, 4, 5]);
  // Al llegar al nivel 2 se desbloquea el planeta de prueba «nivel», que trae su propio logro.
  assert.deepEqual(levels.achievements.map((a) => `${a.id}:${a.tierName}`).sort(), ['nivel-5:bronce', 'primer-planeta:unico']);
  assert.equal(levels.coins, 100 + 60, 'los premios de los dos logros van en el total, no dentro de levelUps');
  assert.deepEqual(levels.levelUps[0], { level: 2, rewards: { coins: 50, gems: 1, powerups: {}, chests: [], items: [{ kind: 'frame', id: 'fugaz' }], packs: ['nivel'] } }, 'el premio del nivel es justo el de la tabla');

  // Liga Plata con 200 trofeos (y no se pierde al bajar).
  assert.deepEqual(progression.addTrophies(user.id, 199).rewards.achievements, []);
  assert.deepEqual(progression.addTrophies(user.id, 1).rewards.achievements.map((a) => a.id), ['liga-plata']);
  progression.addTrophies(user.id, -150);
  assert.ok(achieved(env, user.id).has('liga-plata'));
  const jump = progression.addTrophies(user.id, 2000);
  assert.deepEqual(jump.rewards.achievements.map((a) => a.id).sort(), ['liga-diamante', 'liga-leyenda', 'liga-oro', 'liga-platino']);
  assert.ok(env.services.inventory.ownsItem(user.id, 'avatar', 'rey'), 'los cosméticos de liga los concede la base');

  // Partidas: perfecta, online y victoria.
  const game = activity.recordGame({ userId: user.id, mode: 'quick', online: true, packIds: ['alfa'], difficulty: 1, correct: 7, total: 7, score: 900, maxStreak: 7, place: 1, players: 2, won: true });
  assert.deepEqual(game.rewards.achievements.map((a) => a.id).sort(), ['perfecta-1', 'primera-batalla', 'victorias-online-1']);

  // Supervivencia y contrarreloj valen tanto por su evento propio como por game_end.
  assert.deepEqual(events.emit('survival_end', user.id, { correct: 9 }).achievements, []);
  assert.deepEqual(events.emit('survival_end', user.id, { correct: 26 }).achievements.map((a) => `${a.id}:${a.tierName}`), ['supervivencia-10:bronce', 'supervivencia-10:plata']);
  const timeattack = activity.recordGame({ userId: user.id, mode: 'timeattack', packIds: ['alfa'], difficulty: 1, correct: 12, total: 14, score: 800 });
  assert.ok(timeattack.rewards.achievements.some((a) => a.id === 'contrarreloj-10'));

  // Reto diario y repaso.
  assert.deepEqual(events.emit('daily_done', user.id, { correct: 7, total: 10, score: 700 }).achievements.map((a) => a.id), ['reto-diario-1']);
  assert.deepEqual(events.emit('daily_done', user.id, { correct: 10, total: 10, score: 1500 }).achievements.map((a) => a.id), ['reto-perfecto']);
  assert.deepEqual(events.emit('review_done', user.id, { correct: 8, cleared: 4 }).achievements.map((a) => a.id), ['repaso-1']);
  assert.deepEqual(events.emit('review_done', user.id, { correct: 8, cleared: 6 }).achievements.map((a) => a.id), ['repaso-limpio-10']);

  // Avisos internos (lo que no pasa por el bus).
  assert.deepEqual(achievements.track(user.id, 'wheel').achievements.map((a) => a.id), ['ruleta-1']);
  assert.deepEqual(achievements.track(user.id, 'missions', 5).achievements.map((a) => a.id), ['misiones-5']);
  assert.deepEqual(achievements.track(user.id, 'desconocido').achievements, []);
});

test('logros: la lista trae todos con su progreso, reconoce lo ya hecho y marca los nuevos', async (t) => {
  const env = await setup(t);
  const user = env.createUser();
  const empty = env.services.achievements.list(user.id);
  const shown = ACHIEVEMENTS.filter((a) => !a.secret);      // «Las ocho alas» espera a ENDGAME (birds-logros.test.js)
  assert.equal(empty.achievements.length, shown.length);
  assert.deepEqual(empty.summary, { total: shown.length, unlocked: 0, completed: 0, tiersTotal: shown.reduce((s, a) => s + a.tiers.length, 0), tiersUnlocked: 0, new: 0 });
  assert.equal(empty.categories.length, 14);
  for (const a of empty.achievements) {
    const def = ACHIEVEMENTS_BY_ID.get(a.id);
    assert.deepEqual([a.tier, a.completed, a.isNew, a.unlockedAt, a.tierName], [0, false, false, null, null], a.id);
    assert.equal(a.target, def.tiers[0].target);
    assert.ok(a.progress >= 0 && a.progress <= a.target, a.id);
    assert.equal(a.tiers.length, def.tiers.length);
    assert.equal(a.description, def.desc(def.tiers[0].target));
  }
  const byId = (list, id) => list.achievements.find((a) => a.id === id);
  assert.deepEqual(byId(empty, 'aciertos-500').unlocks, [{ kind: 'title', id: 'cerebrito', name: 'Cerebrito' }, { kind: 'pack', id: 'logro', name: 'Planeta logro' }]);
  assert.deepEqual(byId(empty, 'racha-30-dias').unlocks.map((u) => `${u.kind}/${u.id}`), ['frame/racha', 'title/constante']);
  assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM achievements_state WHERE user_id = ?').get(user.id).n, 0, 'listar no inventa logros');

  // Progreso hecho «por detrás» (sin evento): la lista lo reconoce y lo entrega.
  env.services.activity.incrCounter(user.id, 'correct', 120);
  env.services.activity.incrCounter(user.id, 'answers', 150);
  const before = wallet(env, user.id);
  const list = env.services.achievements.list(user.id);
  assert.deepEqual([byId(list, 'aciertos-100').tier, byId(list, 'aciertos-100').completed, byId(list, 'aciertos-100').isNew], [1, true, true]);
  assert.deepEqual([byId(list, 'aciertos-500').tier, byId(list, 'aciertos-500').progress, byId(list, 'aciertos-500').target], [0, 120, 500]);
  assert.deepEqual([byId(list, 'respuestas-250').progress, byId(list, 'respuestas-250').target], [150, 250]);
  assert.equal(list.summary.unlocked, 2);
  assert.equal(list.summary.new, 2);
  assert.equal(wallet(env, user.id).coins, before.coins + 20 + 100);
  assert.ok(byId(list, 'aciertos-100').unlockedAt);
  assert.equal(env.services.achievements.countNew(user.id), 2);

  // Volver a listar no vuelve a pagar.
  env.services.achievements.list(user.id);
  assert.equal(wallet(env, user.id).coins, before.coins + 120);

  assert.equal(env.services.achievements.markSeen(user.id), 2);
  assert.equal(env.services.achievements.markSeen(user.id), 0);
  assert.equal(env.services.achievements.countNew(user.id), 0);
  assert.equal(byId(env.services.achievements.list(user.id), 'aciertos-100').isNew, false);
  assert.deepEqual(env.services.achievements.summary(user.id), { unlocked: 2, total: ACHIEVEMENTS.filter((a) => !a.secret).length });

  // Un logro por niveles enseña el siguiente objetivo y vuelve a ser «nuevo» al subir.
  env.services.activity.incrCounter(user.id, 'correct', 400);
  const next = byId(env.services.achievements.list(user.id), 'aciertos-500');
  assert.deepEqual([next.tier, next.tierName, next.target, next.isNew, next.completed], [1, 'bronce', 1500, true, false]);
  assert.deepEqual(next.tiers.map((x) => x.achieved), [true, false, false]);
  assert.equal(next.description, 'Acierta 1500 preguntas.');
});

test('logros: los destacados son los de nivel más alto y más recientes', async (t) => {
  const env = await setup(t);
  env.setNow('2031-03-03T10:00:00Z');
  const user = env.createUser();
  assert.deepEqual(env.services.achievements.featured(user.id), []);
  answer(env, user.id, 1);                               // primer-acierto (único)
  env.advanceTime(1000);
  env.services.achievements.track(user.id, 'wheel', 7);  // ruleta-1 hasta plata
  env.advanceTime(1000);
  env.services.achievements.track(user.id, 'missions', 5); // misiones-5 bronce
  const featured = env.services.achievements.featured(user.id, 2);
  assert.deepEqual(featured, [
    { id: 'ruleta-1', name: 'Girando, girando', icon: '🎡', tier: 2, tierName: 'plata', maxTier: 3 },
    { id: 'misiones-5', name: 'Misión cumplida', icon: '✅', tier: 1, tierName: 'bronce', maxTier: 3 },
  ]);
  assert.equal(env.services.achievements.featured(user.id).length, 3);
});

test('economía: lo que da el metajuego en un día normal permite un planeta barato cada 1-2 días', () => {
  // Sin contar partidas: recompensa diaria media + ruleta media + 3 misiones diarias + cofre de madera.
  const login = DAILY_LOGIN_REWARDS.reduce((sum, r) => sum + r.coins, 0) / DAILY_LOGIN_REWARDS.length;
  const days = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));
  const wheel = days.flatMap((day) => wheelSectors(day)).reduce((sum, s) => sum + (s.bundle.coins ?? 0) * s.weight, 0) / 100 / days.length;
  const dailies = missionsOf('daily');
  const missions = 3 * dailies.reduce((sum, m) => sum + m.reward.coins, 0) / dailies.length;
  const woodChest = 80;
  const meta = login + wheel + missions + woodChest;
  // Jugando ~20 min: unas 7 partidas de 10 preguntas con 7 aciertos en dificultad media.
  const games = 7 * 7 * Math.round(ECONOMY.coinsPerCorrect * 1.5);
  const perDay = meta + games;
  assert.ok(meta >= 350 && meta <= 550, `el metajuego da ${meta} monedas al día`);
  assert.ok(perDay >= 500 && perDay <= 1000, `un día normal da ${perDay} monedas`);
  assert.ok(perDay < ECONOMY.dailyGameCoinCap);
});
