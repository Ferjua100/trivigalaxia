// Recompensa diaria (siete premios, uno por día que se recoge) y ruleta diaria.
// El calendario no mira qué días se ha entrado: avanza una casilla cada vez que se recoge, así que a quien viene un día por
// semana, o se le olvida recogerlo, le espera el que le tocaba.
import { DAILY_LOGIN_REWARDS } from '../../shared/constants.js';
import { HELPS } from '../../shared/crosswords.js';
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { gameDay, msUntilNextGameDay } from '../lib/dates.js';
import { createRng } from '../lib/rng.js';
import { WHEEL, publicSector, spinWheel, wheelSectors } from '../data/loot.js';
import { mergeRewards } from './rewards.js';

const CYCLE = DAILY_LOGIN_REWARDS.length;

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
    lastReward: db.prepare('SELECT login_reward_day FROM daily_state WHERE user_id = ? AND login_reward_day > 0 ORDER BY day DESC LIMIT 1').pluck(),
    claim: db.prepare('UPDATE daily_state SET login_reward_day = ? WHERE user_id = ? AND day = ? AND login_reward_day = 0'),
    spin: db.prepare('UPDATE daily_state SET wheel_spins = wheel_spins + 1, wheel_result = ? WHERE user_id = ? AND day = ? AND wheel_spins < ?'),
  };

  const today = () => gameDay(ctx.now());
  const todayRow = (userId, day = today()) => sql.get.get(userId, day) ?? { rewardDay: 0, spins: 0, wheelResult: null };

  /** La casilla (1-7) que le espera: la siguiente a la última que recogió, y después de la 7, otra vez la 1. */
  const nextReward = (userId) => ((sql.lastReward.get(userId) ?? 0) % CYCLE) + 1;

  function loginRewardState(user, row) {
    const cycleDay = row.rewardDay || nextReward(user.id);
    const claimed = row.rewardDay > 0;
    return {
      available: !claimed,
      claimedToday: claimed,
      cycleDay,
      streak: user.loginDays,                                   // los días que ha venido
      bestStreak: user.loginDays, shieldAvailable: true,        // para las pestañas de la versión 13
      calendar: DAILY_LOGIN_REWARDS.map((def) => ({
        ...rewardView(def),
        state: def.day < cycleDay ? 'past' : def.day > cycleDay ? 'upcoming' : claimed ? 'claimed' : 'available',
      })),
    };
  }

  /** Los premios de la ruleta de un día. Con los crucigramas apagados no salen sus ayudas. */
  const sectorsOf = (day) => wheelSectors(day, { helps: ctx.services.control.isModeOn('crosswords') });

  /** Con el premio que ya ha tocado en su sitio, aunque desde entonces hayan cambiado los de ese día (el profe apaga los crucigramas). */
  function shownSectors(day, last) {
    const sectors = sectorsOf(day).map(publicSector);
    if (last && sectors[last.index]?.label !== last.label) sectors[last.index] = { amount: Number(/\d+/.exec(last.label)?.[0] ?? 1), icon: '🎁', ...last };
    return sectors;
  }

  function wheelState(row, day) {
    const lastResult = parseJson(row.wheelResult, null);
    const spinsLeft = Math.max(0, WHEEL.freeSpinsPerDay - row.spins);
    const off = !ctx.services.control.isModeOn('wheel');
    return {
      available: !off && spinsLeft > 0,
      off,
      spinsLeft,
      spinsPerDay: WHEEL.freeSpinsPerDay,
      sectors: shownSectors(day, lastResult),
      lastResult,
    };
  }

  /**
   * Estado de la recompensa diaria y de la ruleta para hoy. `wheel.off`: el profe ha apagado la ruleta.
   * @param {object} user User interno
   */
  function state(user) {
    const day = today();
    const row = todayRow(user.id, day);
    return { day, nextDayInMs: msUntilNextGameDay(ctx.now()), loginReward: loginRewardState(user, row), wheel: wheelState(row, day) };
  }

  /**
   * Recoge la recompensa de hoy (una por día de juego, como mucho): la casilla siguiente a la última que recogió.
   * Lanza 'conflict' si ya se recogió hoy.
   */
  function claim(userId) {
    const { users, rewards, achievements, emotes } = ctx.services;
    return ctx.tx(() => {
      const user = users.requireById(userId);
      const day = today();
      const cycleDay = nextReward(userId);
      sql.ensure.run(userId, day);
      if (!sql.claim.run(cycleDay, userId, day).changes) throw errors.conflict('Ya has recogido la recompensa de hoy. ¡El próximo día que entres te espera otra!');
      const def = DAILY_LOGIN_REWARDS[cycleDay - 1];
      const granted = rewards.grant(userId, loginRewardBundle(def), { reason: 'daily_reward' });
      return {
        day,
        cycleDay,
        streak: user.loginDays,
        reward: rewardView(def),
        rewards: mergeRewards(granted, achievements?.track(userId, 'daily_rewards'), emotes?.earned(userId, 'daily_rewards')),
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
    const { users, rewards, achievements, control, crosswordHelps } = ctx.services;
    control.assertMode('wheel');
    return ctx.tx(() => {
      users.requireById(userId);
      const day = today();
      const sector = spinWheel(rng, sectorsOf(day));
      const result = publicSector(sector);
      sql.ensure.run(userId, day);
      if (!sql.spin.run(JSON.stringify(result), userId, day, WHEEL.freeSpinsPerDay).changes) throw errors.conflict('Hoy ya has girado la ruleta. ¡Mañana tienes otra tirada!');
      const helps = sector.help ? crosswordHelps.grant(userId, 'wheel', day, { [sector.help]: sector.amount }) : null;
      // Si ya no le cabe ninguna más de esa clase, lo que vale en la tienda: una tirada nunca se queda en nada.
      const bundle = sector.help && !helps ? { coins: HELPS[sector.help].price } : sector.bundle;
      const granted = mergeRewards(rewards.grant(userId, bundle, { reason: 'wheel' }), helps && { helps });
      return {
        day,
        index: sector.index,
        sector: publicSector(sector),
        rewards: mergeRewards(granted, achievements?.track(userId, 'wheel')),
        wallet: users.getWallet(userId),
      };
    });
  }

  /** Para «Cómo conseguir más ayudas» de los crucigramas: las que pueden tocar hoy, y si ya se ha girado. null con la ruleta apagada. */
  function wheelHelps(userId) {
    if (!ctx.services.control.isModeOn('wheel')) return null;
    const helps = sectorsOf(today()).filter((sector) => sector.help);
    return { lot: Object.fromEntries(helps.map((sector) => [sector.help, sector.amount])), done: todayRow(userId).spins >= WHEEL.freeSpinsPerDay };
  }

  ctx.registry.addMeNotice('dailyReward', (user) => todayRow(user.id).rewardDay === 0);
  ctx.registry.addMeNotice('wheel', (user) => ctx.services.control.isModeOn('wheel') && todayRow(user.id).spins < WHEEL.freeSpinsPerDay);

  return { state, claim, spin, wheelHelps };
}
