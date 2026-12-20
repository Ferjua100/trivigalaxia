// Monedero: monedas y gemas. Todas las operaciones son atómicas (un UPDATE condicionado) y dejan
// rastro en wallet_log. Nunca dejan un saldo negativo.
import { ECONOMY } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { gameDay } from '../lib/dates.js';

const CURRENCIES = { coins: 'coins', gems: 'gems' };

function assertAmount(amount) {
  if (!Number.isInteger(amount) || amount < 0) throw new TypeError(`cantidad no válida: ${amount}`);
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number }} ctx
 */
export default function createWalletService(ctx) {
  const { db } = ctx;
  const statements = {};
  for (const column of Object.values(CURRENCIES)) {
    statements[column] = {
      add: db.prepare(`UPDATE users SET ${column} = ${column} + ?, updated_at = ? WHERE id = ? RETURNING ${column} AS balance`),
      spend: db.prepare(`UPDATE users SET ${column} = ${column} - ?, updated_at = ? WHERE id = ? AND ${column} >= ? RETURNING ${column} AS balance`),
    };
  }
  const log = db.prepare('INSERT INTO wallet_log (user_id, currency, delta, balance_after, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const balanceRow = db.prepare('SELECT coins, gems FROM users WHERE id = ?');
  const exists = db.prepare('SELECT 1 FROM users WHERE id = ?');
  const ensureDay = db.prepare('INSERT INTO daily_state (user_id, day) VALUES (?, ?) ON CONFLICT DO NOTHING');
  const gameCoinsToday = db.prepare('SELECT game_coins AS n FROM daily_state WHERE user_id = ? AND day = ?');
  const addGameCoinsToday = db.prepare('UPDATE daily_state SET game_coins = game_coins + ? WHERE user_id = ? AND day = ?');

  function add(currency, userId, amount, reason) {
    assertAmount(amount);
    return ctx.tx(() => {
      const row = statements[currency].add.get(amount, ctx.now(), userId);
      if (!row) throw errors.notFound('No encontramos a ese jugador.');
      if (amount > 0) log.run(userId, currency, amount, row.balance, String(reason), ctx.now());
      return row.balance;
    });
  }

  function spend(currency, userId, amount, reason) {
    assertAmount(amount);
    return ctx.tx(() => {
      const row = statements[currency].spend.get(amount, ctx.now(), userId, amount);
      if (!row) {
        if (!exists.get(userId)) throw errors.notFound('No encontramos a ese jugador.');
        throw currency === 'coins' ? errors.notEnoughCoins() : errors.notEnoughGems();
      }
      if (amount > 0) log.run(userId, currency, -amount, row.balance, String(reason), ctx.now());
      return row.balance;
    });
  }

  /** Monedas que aún se pueden ganar hoy jugando partidas (tope ECONOMY.dailyGameCoinCap). */
  function gameCoinsRemaining(userId) {
    const earned = gameCoinsToday.get(userId, gameDay(ctx.now()))?.n ?? 0;
    return Math.max(0, ECONOMY.dailyGameCoinCap - earned);
  }

  /**
   * Suma monedas ganadas EN PARTIDAS respetando el tope diario. Devuelve lo realmente otorgado.
   * @returns {{ granted: number, capped: boolean, balance: number }}
   */
  function addGameCoins(userId, amount, reason = 'game') {
    assertAmount(amount);
    return ctx.tx(() => {
      const day = gameDay(ctx.now());
      ensureDay.run(userId, day);
      const granted = Math.min(amount, gameCoinsRemaining(userId));
      if (granted > 0) addGameCoinsToday.run(granted, userId, day);
      return { granted, capped: granted < amount, balance: add('coins', userId, granted, reason) };
    });
  }

  return {
    /** Suma monedas. Devuelve el saldo nuevo. @param {number} userId @param {number} amount entero ≥ 0 @param {string} reason */
    addCoins: (userId, amount, reason = 'grant') => add('coins', userId, amount, reason),
    /** Gasta monedas; lanza AppError 'not_enough_coins' si no llega. Devuelve el saldo nuevo. */
    spendCoins: (userId, amount, reason = 'spend') => spend('coins', userId, amount, reason),
    /** Suma gemas. Devuelve el saldo nuevo. */
    addGems: (userId, amount, reason = 'grant') => add('gems', userId, amount, reason),
    /** Gasta gemas; lanza AppError 'not_enough_gems' si no llega. Devuelve el saldo nuevo. */
    spendGems: (userId, amount, reason = 'spend') => spend('gems', userId, amount, reason),
    /** Gasta en la moneda indicada ('coins' | 'gems'). */
    spend: (userId, currency, amount, reason = 'spend') => {
      if (!CURRENCIES[currency]) throw new TypeError(`moneda no válida: ${currency}`);
      return spend(currency, userId, amount, reason);
    },
    addGameCoins,
    gameCoinsRemaining,
    /** Saldos actuales { coins, gems } (null si el usuario no existe). */
    balance: (userId) => balanceRow.get(userId) ?? null,
  };
}
