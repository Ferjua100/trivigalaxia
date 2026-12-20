import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestContext } from '../helpers.js';
import { ECONOMY } from '../../shared/constants.js';
import { AppError } from '../../server/lib/errors.js';

const hasCode = (code) => (err) => err instanceof AppError && err.code === code;

test('sumar y gastar monedas y gemas; devuelve el saldo nuevo', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { wallet } = tc.services;
  const user = tc.createUser();
  assert.deepEqual(wallet.balance(user.id), { coins: ECONOMY.startCoins, gems: ECONOMY.startGems });
  assert.equal(wallet.addCoins(user.id, 50, 'test'), ECONOMY.startCoins + 50);
  assert.equal(wallet.spendCoins(user.id, 120, 'test'), ECONOMY.startCoins - 70);
  assert.equal(wallet.addGems(user.id, 3, 'test'), ECONOMY.startGems + 3);
  assert.equal(wallet.spendGems(user.id, 8, 'test'), ECONOMY.startGems - 5);
  assert.equal(wallet.spend(user.id, 'coins', 10, 'test'), ECONOMY.startCoins - 80);
  assert.equal(wallet.balance(999), null);
});

test('nunca deja saldos negativos: not_enough_coins / not_enough_gems', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { wallet } = tc.services;
  const user = tc.createUser();
  assert.throws(() => wallet.spendCoins(user.id, ECONOMY.startCoins + 1), hasCode('not_enough_coins'));
  assert.throws(() => wallet.spendGems(user.id, ECONOMY.startGems + 1), hasCode('not_enough_gems'));
  assert.deepEqual(wallet.balance(user.id), { coins: ECONOMY.startCoins, gems: ECONOMY.startGems }, 'un gasto fallido no toca nada');
  assert.equal(wallet.spendCoins(user.id, ECONOMY.startCoins), 0, 'gastar justo todo sí se puede');
  assert.throws(() => wallet.spendCoins(user.id, 1), hasCode('not_enough_coins'));
});

test('cantidades inválidas y usuarios inexistentes', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { wallet } = tc.services;
  const user = tc.createUser();
  for (const bad of [-1, 1.5, NaN, '10', null, undefined, Infinity]) {
    assert.throws(() => wallet.addCoins(user.id, bad), TypeError, `addCoins(${bad})`);
    assert.throws(() => wallet.spendCoins(user.id, bad), TypeError, `spendCoins(${bad})`);
  }
  assert.throws(() => wallet.spend(user.id, 'euros', 1), TypeError);
  assert.throws(() => wallet.addCoins(999, 5), hasCode('not_found'));
  assert.throws(() => wallet.spendCoins(999, 5), hasCode('not_found'));
  assert.equal(wallet.balance(user.id).coins, ECONOMY.startCoins);
});

test('concurrencia lógica: muchos gastos seguidos no pueden gastar más de lo que hay', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { wallet } = tc.services;
  const user = tc.createUser();
  let ok = 0;
  let rejected = 0;
  // 10 «compras» de 40 con 150 monedas: solo caben 3.
  for (let i = 0; i < 10; i++) {
    try { wallet.spendCoins(user.id, 40, 'buy'); ok++; } catch (err) { assert.equal(err.code, 'not_enough_coins'); rejected++; }
  }
  assert.equal(ok, 3);
  assert.equal(rejected, 7);
  assert.equal(wallet.balance(user.id).coins, ECONOMY.startCoins - 120);
});

test('un gasto dentro de una transacción que falla se deshace', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { wallet, inventory } = tc.services;
  const user = tc.createUser();
  assert.throws(() => tc.ctx.tx(() => {
    wallet.spendCoins(user.id, 100, 'buy');
    inventory.grantItem(user.id, 'avatar', 'no-existe');
  }), hasCode('not_found'));
  assert.equal(wallet.balance(user.id).coins, ECONOMY.startCoins, 'se devuelve el dinero');
  assert.equal(tc.db.prepare("SELECT COUNT(*) AS n FROM wallet_log WHERE reason = 'buy'").get().n, 0);
});

test('wallet_log registra cada movimiento con el saldo resultante', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { wallet } = tc.services;
  const user = tc.createUser();
  wallet.addCoins(user.id, 25, 'premio');
  wallet.spendCoins(user.id, 5, 'compra');
  wallet.addCoins(user.id, 0, 'nada');
  const log = tc.db.prepare('SELECT currency, delta, balance_after AS balance, reason FROM wallet_log WHERE user_id = ? ORDER BY id').all(user.id);
  assert.deepEqual(log, [
    { currency: 'coins', delta: ECONOMY.startCoins, balance: ECONOMY.startCoins, reason: 'welcome' },
    { currency: 'gems', delta: ECONOMY.startGems, balance: ECONOMY.startGems, reason: 'welcome' },
    { currency: 'coins', delta: 25, balance: ECONOMY.startCoins + 25, reason: 'premio' },
    { currency: 'coins', delta: -5, balance: ECONOMY.startCoins + 20, reason: 'compra' },
  ]);
});

test('tope diario de monedas por partidas', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { wallet } = tc.services;
  const user = tc.createUser();
  const cap = ECONOMY.dailyGameCoinCap;
  assert.equal(wallet.gameCoinsRemaining(user.id), cap);
  assert.deepEqual(wallet.addGameCoins(user.id, 100), { granted: 100, capped: false, balance: ECONOMY.startCoins + 100 });
  assert.deepEqual(wallet.addGameCoins(user.id, cap), { granted: cap - 100, capped: true, balance: ECONOMY.startCoins + cap });
  assert.deepEqual(wallet.addGameCoins(user.id, 50), { granted: 0, capped: true, balance: ECONOMY.startCoins + cap });
  assert.equal(wallet.gameCoinsRemaining(user.id), 0);
  // Las monedas que no vienen de partidas no cuentan para el tope.
  assert.equal(wallet.addCoins(user.id, 500, 'daily_reward'), ECONOMY.startCoins + cap + 500);
  // Al día siguiente el tope vuelve a empezar.
  tc.advanceDays(1);
  assert.equal(wallet.gameCoinsRemaining(user.id), cap);
  assert.equal(wallet.addGameCoins(user.id, 30).granted, 30);
});
