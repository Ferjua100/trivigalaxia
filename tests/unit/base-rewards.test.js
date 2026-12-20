import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoreTestContext as createTestContext } from '../helpers.js';
import { ECONOMY } from '../../shared/constants.js';
import { emptyRewards, isEmptyRewards, mergeRewards } from '../../server/services/rewards.js';
import { GAME_EVENTS } from '../../server/services/events.js';

const REWARD_KEYS = ['coins', 'gems', 'xp', 'levelUps', 'powerups', 'chests', 'items', 'packs', 'achievements', 'missions'];

test('emptyRewards tiene siempre todas las claves de la SPEC', () => {
  assert.deepEqual(Object.keys(emptyRewards()), REWARD_KEYS);
  assert.ok(isEmptyRewards(emptyRewards()));
  assert.ok(isEmptyRewards(null));
  assert.ok(!isEmptyRewards({ ...emptyRewards(), coins: 1 }));
  assert.ok(!isEmptyRewards({ ...emptyRewards(), powerups: { fifty: 1 } }));
});

test('mergeRewards suma, concatena y no repite', () => {
  const a = { coins: 10, xp: 5, powerups: { fifty: 1 }, chests: ['wood'], items: [{ kind: 'avatar', id: 'dino' }], packs: ['gamma'], achievements: [{ id: 'a', tier: 1 }], levelUps: [{ level: 3, rewards: {} }] };
  const b = { coins: 5, gems: 2, powerups: { fifty: 2, skip: 1 }, chests: ['wood', 'gold'], items: [{ kind: 'avatar', id: 'dino' }, { kind: 'title', id: 'curioso' }], packs: ['gamma', 'delta'], achievements: [{ id: 'a', tier: 1 }, { id: 'a', tier: 2 }], missions: [{ id: 'm1' }], levelUps: [{ level: 2, rewards: {} }], coinsCapped: true };
  const merged = mergeRewards(a, null, undefined, b, {});
  assert.deepEqual(merged, {
    coins: 15, gems: 2, xp: 5,
    levelUps: [{ level: 2, rewards: {} }, { level: 3, rewards: {} }],
    powerups: { fifty: 3, skip: 1 },
    chests: ['wood', 'wood', 'gold'],
    items: [{ kind: 'avatar', id: 'dino' }, { kind: 'title', id: 'curioso' }],
    packs: ['gamma', 'delta'],
    achievements: [{ id: 'a', tier: 1 }, { id: 'a', tier: 2 }],
    missions: [{ id: 'm1' }],
    coinsCapped: true,
  });
  assert.equal(a.coins, 10, 'no modifica los originales');
  assert.deepEqual(mergeRewards(), emptyRewards());
});

test('grant aplica el lote completo y devuelve el objeto uniforme', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { rewards, users, inventory, packs } = tc.services;
  const user = tc.createUser();
  const out = rewards.grant(user.id, {
    coins: 40, gems: 2, xp: 30, powerups: { skip: 2, fifty: 1 }, chests: ['wood', 'gold'],
    items: [{ kind: 'avatar', id: 'rayo' }], packs: ['gamma'],
  }, { reason: 'test' });
  assert.deepEqual(Object.keys(out), REWARD_KEYS);
  assert.deepEqual(out, { ...emptyRewards(), coins: 40, gems: 2, xp: 30, powerups: { skip: 2, fifty: 1 }, chests: ['wood', 'gold'], items: [{ kind: 'avatar', id: 'rayo' }], packs: ['gamma'] });
  const after = users.getById(user.id);
  assert.equal(after.coins, ECONOMY.startCoins + 40);
  assert.equal(after.gems, ECONOMY.startGems + 2);
  assert.equal(after.xp, 30);
  assert.deepEqual(inventory.getPowerups(user.id), { fifty: 3, freeze: 2, double: 0, shield: 1, skip: 2 });
  assert.deepEqual(inventory.listChests(user.id).map((c) => [c.type, c.source]), [['wood', 'test'], ['gold', 'test']]);
  assert.ok(inventory.ownsItem(user.id, 'avatar', 'rayo'));
  assert.ok(packs.owns(user.id, 'gamma'));
  assert.deepEqual(rewards.grant(user.id, {}), emptyRewards());
});

test('grant omite lo que ya se tenía (cosméticos y planetas)', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { rewards } = tc.services;
  const user = tc.createUser();
  rewards.grant(user.id, { items: [{ kind: 'avatar', id: 'rayo' }], packs: ['gamma'] });
  const again = rewards.grant(user.id, { items: [{ kind: 'avatar', id: 'rayo' }, { kind: 'avatar', id: 'lumi' }], packs: ['gamma', 'alfa'] });
  assert.deepEqual(again.items, [], 'rayo ya lo tenía y lumi es gratuito');
  assert.deepEqual(again.packs, [], 'gamma ya lo tenía y alfa es gratuito');
});

test('grant con XP incluye las subidas de nivel', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const user = tc.createUser();
  const out = tc.services.rewards.grant(user.id, { coins: 10, xp: 260 });
  assert.equal(out.coins, 10);
  assert.equal(out.xp, 260);
  assert.deepEqual(out.levelUps.map((l) => l.level), [2, 3]);
  assert.deepEqual(out.levelUps[0].rewards.packs, ['nivel']);
  assert.equal(tc.services.users.getById(user.id).coins, ECONOMY.startCoins + 10 + 2 * ECONOMY.levelUpCoins);
});

test('grant emite pack_owned con el total y recoge lo que devuelven los oyentes', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { rewards, events } = tc.services;
  const user = tc.createUser();
  const seen = [];
  events.on('pack_owned', (userId, data) => {
    seen.push({ userId, ...data });
    return { achievements: [{ id: 'planetas-3', name: 'Explorador', icon: '🪐', tier: 1 }], coins: 20 };
  });
  const out = rewards.grant(user.id, { packs: ['gamma', 'delta'] });
  assert.deepEqual(seen, [{ userId: user.id, packId: 'gamma', totalOwned: 3 }, { userId: user.id, packId: 'delta', totalOwned: 4 }]);
  assert.deepEqual(out.achievements, [{ id: 'planetas-3', name: 'Explorador', icon: '🪐', tier: 1 }]);
  assert.equal(out.coins, 40);
});

test('grant es atómico: si algo falla no se aplica nada', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { rewards, users, inventory } = tc.services;
  const user = tc.createUser();
  assert.throws(() => rewards.grant(user.id, { coins: 100, chests: ['wood'], packs: ['no-existe'] }), (err) => err.code === 'not_found');
  assert.equal(users.getById(user.id).coins, ECONOMY.startCoins);
  assert.equal(inventory.countChests(user.id), 0);
});

test('grant rechaza lotes mal formados antes de tocar nada', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { rewards, users } = tc.services;
  const user = tc.createUser();
  for (const bad of [{ coins: -5 }, { coins: 1.5 }, { gems: '3' }, { xp: -1 }, { powerups: { laser: 1 } }, { powerups: { fifty: -1 } }, { chests: ['diamond'] }, { items: [{ kind: 'avatar', id: 'nope' }] }, { items: [{ kind: 'hat', id: 'lumi' }] }, { packs: [7] }]) {
    assert.throws(() => rewards.grant(user.id, { coins: 10, ...bad }), TypeError, JSON.stringify(bad));
  }
  assert.equal(users.getById(user.id).coins, ECONOMY.startCoins);
});

test('grant con gameCoins respeta el tope diario', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { rewards } = tc.services;
  const user = tc.createUser();
  const first = rewards.grant(user.id, { coins: ECONOMY.dailyGameCoinCap - 10 }, { reason: 'game', gameCoins: true });
  assert.equal(first.coins, ECONOMY.dailyGameCoinCap - 10);
  assert.equal(first.coinsCapped, undefined);
  const second = rewards.grant(user.id, { coins: 50 }, { reason: 'game', gameCoins: true });
  assert.equal(second.coins, 10);
  assert.equal(second.coinsCapped, true);
  assert.equal(rewards.grant(user.id, { coins: 50 }, { reason: 'daily_reward' }).coins, 50, 'sin gameCoins no hay tope');
});

test('eventos: los oyentes devuelven recompensas acumuladas; un oyente roto no rompe el juego', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { events, wallet } = tc.services;
  const user = tc.createUser();
  events.on('answer', () => ({ missions: [{ id: 'm1', name: 'Acierta 1' }] }));
  events.on('answer', (userId) => { wallet.addCoins(userId, 999, 'roto'); throw new Error('oyente roto'); });
  events.on('answer', (userId, data, type) => ({ coins: data.correct ? 7 : 0, achievements: [{ id: type, tier: 1 }] }));
  const off = events.on('answer', () => ({ gems: 100 }));
  off();
  const out = events.emit('answer', user.id, { correct: true });
  assert.deepEqual(out, { ...emptyRewards(), coins: 7, missions: [{ id: 'm1', name: 'Acierta 1' }], achievements: [{ id: 'answer', tier: 1 }] });
  assert.equal(wallet.balance(user.id).coins, ECONOMY.startCoins, 'lo que escribió el oyente roto se deshace');
  assert.deepEqual(events.emit('game_end', user.id, {}), emptyRewards(), 'sin oyentes → rewards vacío');
  assert.deepEqual(events.emit('answer', null, { correct: true }), emptyRewards(), 'los invitados no generan eventos');
  assert.equal(events.listenerCount('answer'), 3);
  assert.throws(() => events.on('', () => {}), TypeError);
  assert.throws(() => events.on('answer', 'no-fn'), TypeError);
  assert.equal(GAME_EVENTS.length, 14);
});

test('eventos: los oyentes corren en la transacción de quien emite', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { events, wallet } = tc.services;
  const user = tc.createUser();
  events.on('purchase', (userId) => { wallet.addCoins(userId, 5, 'cashback'); });
  assert.throws(() => tc.ctx.tx(() => {
    events.emit('purchase', user.id, { kind: 'pack', id: 'gamma', currency: 'coins', price: 100 });
    throw new Error('la compra falla después');
  }), /falla después/);
  assert.equal(wallet.balance(user.id).coins, ECONOMY.startCoins);
  events.emit('purchase', user.id, {});
  assert.equal(wallet.balance(user.id).coins, ECONOMY.startCoins + 5);
});
