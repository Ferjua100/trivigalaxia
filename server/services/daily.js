// Recompensa diaria (ciclo de 7 días ligado a la racha de entradas) y ruleta diaria.
// La racha y el protector mensual los calcula la base al contar el día (users.registerLoginDay,
// que emite 'login_day'); aquí solo se decide qué premio toca hoy y se entrega una vez.
import { DAILY_LOGIN_REWARDS } from '../../shared/constants.js';
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { gameDay, msUntilNextGameDay, shieldAvailable } from '../lib/dates.js';
import { createRng } from '../lib/rng.js';
import { WHEEL, WHEEL_SECTORS, publicSector, spinWheel } from '../data/loot.js';
import { mergeRewards } from './rewards.js';

const CYCLE = DAILY_LOGIN_REWARDS.length;

/** Día del ciclo (1-7) que corresponde a una racha de `streak` días seguidos. */
export const cycleDayFor = (streak) => ((Math.max(1, streak) - 1) % CYCLE) + 1;

/** Lote de rewards.grant para una entrada de DAILY_LOGIN_REWARDS. */
export function loginRewardBundle(def) {
  return {
    coins: def.coins ?? 0,
    gems: def.gems ?? 0,
    powerups: def.powerup ? { [def.powerup]: 1 } : {},
    chests: def.chest ? [def.chest] : [],
  };
}

const rewardView = (def) => ({ day: def.day, coins: def.coins ?? 0, gems: def.gems ?? 0, powerup: def.powerup ?? null, chest: def.chest ?? null });

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any, registry: any }} ctx
 */
export default function createDailyService(ctx) {
  const { db } = ctx;
  const sql = {
    ensure: db.prepare('INSERT INTO daily_state (user_id, day) VALUES (?, ?) ON CONFLICT DO NOTHING'),
    get: db.prepare('SELECT login_reward_day AS rewardDay, wheel_spins AS spins, wheel_result AS wheelResult FROM daily_state WHERE user_id = ? AND day = ?'),
    claim: db.prepare('UPDATE daily_state SET login_reward_day = ? WHERE user_id = ? AND day = ? AND login_reward_day = 0'),
    spin: db.prepare('UPDATE daily_state SET wheel_spins = wheel_spins + 1, wheel_result = ? WHERE user_id = ? AND day = ? AND wheel_spins < ?'),
  };

  const today = () => gameDay(ctx.now());
  const todayRow = (userId, day = today()) => sql.get.get(userId, day) ?? { rewardDay: 0, spins: 0, wheelResult: null };

  function loginRewardState(user, row, day) {
    const cycleDay = row.rewardDay || cycleDayFor(user.loginStreak);
    const claimed = row.rewardDay > 0;
    return {
      available: !claimed,
      claimedToday: claimed,
      cycleDay,
      streak: user.loginStreak,
      bestStreak: user.bestLoginStreak,
      shieldAvailable: shieldAvailable(user.streakShieldMonth, day),
      calendar: DAILY_LOGIN_REWARDS.map((def) => ({
        ...rewardView(def),
        state: def.day < cycleDay ? 'past' : def.day > cycleDay ? 'upcoming' : claimed ? 'claimed' : 'available',
      })),
    };
  }

  function wheelState(row) {
    const spinsLeft = Math.max(0, WHEEL.freeSpinsPerDay - row.spins);
    const off = !ctx.services.control.isModeOn('wheel');
    return {
      available: !off && spinsLeft > 0,
      off,
      spinsLeft,
      spinsPerDay: WHEEL.freeSpinsPerDay,
      sectors: WHEEL_SECTORS.map(publicSector),
      lastResult: parseJson(row.wheelResult, null),
    };
  }

  /**
   * Estado de la recompensa diaria y de la ruleta para hoy. `wheel.off`: el profe ha apagado la ruleta.
   * @param {object} user User interno
   */
  function state(user) {
    const day = today();
    const row = todayRow(user.id, day);
    return { day, nextDayInMs: msUntilNextGameDay(ctx.now()), loginReward: loginRewardState(user, row, day), wheel: wheelState(row) };
  }

  /**
   * Recoge la recompensa de hoy (una vez por día de juego). El premio es el del día del ciclo que
   * marca la racha actual; si la racha se rompió, vuelve a ser el del día 1.
   * Lanza 'conflict' si ya se recogió hoy.
   */
  function claim(userId) {
    const { users, rewards, achievements } = ctx.services;
    return ctx.tx(() => {
      const user = users.requireById(userId);
      const day = today();
      const cycleDay = cycleDayFor(user.loginStreak);
      sql.ensure.run(userId, day);
      if (!sql.claim.run(cycleDay, userId, day).changes) throw errors.conflict('Ya has recogido la recompensa de hoy. ¡Vuelve mañana a por la siguiente!');
      const def = DAILY_LOGIN_REWARDS[cycleDay - 1];
      const granted = rewards.grant(userId, loginRewardBundle(def), { reason: 'daily_reward' });
      return {
        day,
        cycleDay,
        streak: user.loginStreak,
        reward: rewardView(def),
        rewards: mergeRewards(granted, achievements?.track(userId, 'daily_rewards')),
        wallet: users.getWallet(userId),
      };
    });
  }

  /**
   * Gira la ruleta (una tirada gratis al día). El sector lo decide el servidor.
   * @param {number} userId
   * @param {{ rng?: Function }} [opts] rng con semilla solo para tests
   * @returns {{ day: string, index: number, sector: object, rewards: object, wallet: object }}
   *          Lanza 'conflict' si hoy ya no quedan tiradas y 'locked' si el profe ha apagado la ruleta.
   */
  function spin(userId, { rng = createRng() } = {}) {
    const { users, rewards, achievements, control } = ctx.services;
    control.assertMode('wheel');
    return ctx.tx(() => {
      users.requireById(userId);
      const day = today();
      const sector = spinWheel(rng);
      const result = { index: sector.index, kind: sector.kind, label: sector.label };
      sql.ensure.run(userId, day);
      if (!sql.spin.run(JSON.stringify(result), userId, day, WHEEL.freeSpinsPerDay).changes) throw errors.conflict('Hoy ya has girado la ruleta. ¡Mañana tienes otra tirada!');
      const granted = rewards.grant(userId, sector.bundle, { reason: 'wheel' });
      return {
        day,
        index: sector.index,
        sector: publicSector(sector),
        rewards: mergeRewards(granted, achievements?.track(userId, 'wheel')),
        wallet: users.getWallet(userId),
      };
    });
  }

  ctx.registry.addMeNotice('dailyReward', (user) => todayRow(user.id).rewardDay === 0);
  ctx.registry.addMeNotice('wheel', (user) => ctx.services.control.isModeOn('wheel') && todayRow(user.id).spins < WHEEL.freeSpinsPerDay);

  return { state, claim, spin };
}
