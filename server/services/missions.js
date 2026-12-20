// Misiones diarias y semanales: reparto determinista (usuario + día/semana), progreso con los
// eventos del bus de juego, y recogida del premio. Definiciones en data/missions.js.
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { gameDay, isoWeek, msUntilNextGameDay, toIso, weekdayOf } from '../lib/dates.js';
import { DAILY_BONUS_CHEST, MISSIONS_BY_ID, MISSION_EVENTS, applyProgress, pickMissions } from '../data/missions.js';
import { mergeRewards } from './rewards.js';

const DAY_MS = 86_400_000;
const PERIODS = ['daily', 'weekly'];

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any, registry: any }} ctx
 */
export default function createMissionsService(ctx) {
  const { db } = ctx;
  const sql = {
    rows: db.prepare(`SELECT period, period_key AS periodKey, mission_id AS id, slot, progress, target, completed_at AS completedAt, claimed_at AS claimedAt, data
      FROM missions_state WHERE user_id = ? AND ((period = 'daily' AND period_key = ?) OR (period = 'weekly' AND period_key = ?)) ORDER BY period, slot`),
    insert: db.prepare(`INSERT INTO missions_state (user_id, period, period_key, mission_id, slot, progress, target) VALUES (?, ?, ?, ?, ?, 0, ?)
      ON CONFLICT DO NOTHING`),
    progress: db.prepare('UPDATE missions_state SET progress = ?, completed_at = ?, data = ? WHERE user_id = ? AND period = ? AND period_key = ? AND mission_id = ?'),
    claim: db.prepare(`UPDATE missions_state SET claimed_at = ? WHERE user_id = ? AND period = ? AND period_key = ? AND mission_id = ?
      AND completed_at IS NOT NULL AND claimed_at IS NULL`),
    countClaimable: db.prepare(`SELECT COUNT(*) AS n FROM missions_state WHERE user_id = ? AND completed_at IS NOT NULL AND claimed_at IS NULL
      AND ((period = 'daily' AND period_key = ?) OR (period = 'weekly' AND period_key = ?))`),
  };

  /** Claves del periodo actual: { day, daily: 'YYYY-MM-DD', weekly: 'YYYY-Www' }. */
  function currentKeys() {
    const day = gameDay(ctx.now());
    return { day, daily: day, weekly: isoWeek(day) };
  }

  /** Datos del jugador que deciden qué misiones le pueden tocar. */
  function profileOf(user) {
    const { packs, activity } = ctx.services;
    return { online: user.onlinePermission === 'all', packs: packs.ownedIds(user.id).length, wrong: activity.wrongCount(user.id) };
  }

  /**
   * Misiones activas (día y semana actuales). La primera vez de cada periodo las reparte y las
   * guarda: a partir de ahí no cambian aunque cambie el perfil del jugador.
   */
  function activeRows(userId, keys = currentKeys()) {
    let rows = sql.rows.all(userId, keys.daily, keys.weekly);
    const missing = PERIODS.filter((period) => !rows.some((row) => row.period === period));
    if (!missing.length) return rows;
    const user = ctx.services.users.getById(userId);
    if (!user) return rows;
    ctx.tx(() => {
      const profile = profileOf(user);
      for (const period of missing) {
        const picked = pickMissions(period, `missions:${period}:${userId}:${keys[period]}`, profile);
        picked.forEach((mission, slot) => sql.insert.run(userId, period, keys[period], mission.id, slot, mission.target));
      }
    });
    rows = sql.rows.all(userId, keys.daily, keys.weekly);
    return rows;
  }

  function view(row) {
    const def = MISSIONS_BY_ID.get(row.id);
    return {
      id: row.id,
      period: row.period,
      slot: row.slot,
      icon: def.icon,
      name: def.name,
      progress: Math.min(row.progress, row.target),
      target: row.target,
      completed: row.completedAt !== null,
      claimed: row.claimedAt !== null,
      claimable: row.completedAt !== null && row.claimedAt === null,
      reward: { coins: def.reward.coins ?? 0, xp: def.reward.xp ?? 0, gems: def.reward.gems ?? 0 },
      completedAt: toIso(row.completedAt),
    };
  }

  const known = (row) => MISSIONS_BY_ID.has(row.id);

  /** Oyente del bus: avanza las misiones activas a las que les afecta el evento. */
  function onEvent(userId, data, type) {
    const keys = currentKeys();
    const now = ctx.now();
    const completed = [];
    for (const row of activeRows(userId, keys)) {
      if (row.completedAt !== null) continue;
      const def = MISSIONS_BY_ID.get(row.id);
      const handler = def?.events[type];
      if (!handler) continue;
      const stored = parseJson(row.data, {});
      const state = { progress: row.progress, seen: Array.isArray(stored.seen) ? stored.seen : [] };
      const next = applyProgress(def, state, handler(data ?? {}, { day: keys.day }));
      if (!next) continue;
      const done = next.progress >= row.target;
      const progress = Math.min(next.progress, row.target);
      const json = def.kind === 'distinct' ? JSON.stringify({ seen: next.seen }) : row.data;
      sql.progress.run(progress, done ? now : null, json, userId, row.period, row.periodKey, row.id);
      if (done) completed.push(view({ ...row, progress, completedAt: now }));
    }
    return completed.length ? { missions: completed } : undefined;
  }

  for (const type of MISSION_EVENTS) ctx.services.events.on(type, onEvent, { name: `missions:${type}` });

  /** Ms que faltan para el lunes siguiente (cambio de semana), contando días de juego. */
  function msUntilNextWeek(day) {
    return msUntilNextGameDay(ctx.now()) + (7 - weekdayOf(day)) * DAY_MS;
  }

  function bonusView(dailyRows) {
    const total = dailyRows.length;
    const claimed = dailyRows.filter((row) => row.claimedAt !== null).length;
    return { chest: DAILY_BONUS_CHEST, claimed, total, granted: total > 0 && claimed === total };
  }

  /**
   * Estado de las misiones para la pantalla de misiones.
   * @returns {{ day: string, week: string, daily: object, weekly: object, claimable: number }}
   */
  function list(userId) {
    const keys = currentKeys();
    const rows = activeRows(userId, keys).filter(known);
    const daily = rows.filter((row) => row.period === 'daily');
    const weekly = rows.filter((row) => row.period === 'weekly');
    return {
      day: keys.daily,
      week: keys.weekly,
      daily: { missions: daily.map(view), bonus: bonusView(daily), resetsInMs: msUntilNextGameDay(ctx.now()) },
      weekly: { missions: weekly.map(view), resetsInMs: msUntilNextWeek(keys.day) },
      claimable: rows.filter((row) => row.completedAt !== null && row.claimedAt === null).length,
    };
  }

  /** Recoge el premio de una fila ya comprobada. Devuelve { mission, bonus, rewards }. */
  function claimRow(userId, row, keys) {
    const { rewards, achievements } = ctx.services;
    const def = MISSIONS_BY_ID.get(row.id);
    const now = ctx.now();
    if (!sql.claim.run(now, userId, row.period, row.periodKey, row.id).changes) throw errors.conflict('Ya has recogido ese premio.');
    let out = rewards.grant(userId, def.reward, { reason: `mission:${row.id}` });
    out = mergeRewards(out, achievements?.track(userId, 'missions'));
    let bonus = false;
    if (row.period === 'daily') {
      const daily = sql.rows.all(userId, keys.daily, keys.weekly).filter((r) => r.period === 'daily');
      if (daily.every((r) => r.claimedAt !== null)) {
        bonus = true;
        out = mergeRewards(out, rewards.grant(userId, { chests: [DAILY_BONUS_CHEST] }, { reason: 'missions_daily_bonus' }), achievements?.track(userId, 'mission_sets'));
      }
    }
    return { mission: view({ ...row, claimedAt: now }), bonus, rewards: out };
  }

  /**
   * Recoge el premio de una misión completada del día o de la semana actual. Al recoger la última
   * diaria se añade el cofre de madera (`bonus: true`).
   * Lanza 'not_found' (no es una misión activa) o 'conflict' (sin completar o ya recogida).
   */
  function claim(userId, missionId) {
    return ctx.tx(() => {
      const keys = currentKeys();
      const row = activeRows(userId, keys).filter(known).find((r) => r.id === missionId);
      if (!row) throw errors.notFound('Esa misión no está entre tus misiones de ahora.');
      if (row.completedAt === null) throw errors.conflict('Todavía no has completado esa misión. ¡Ya casi la tienes!');
      if (row.claimedAt !== null) throw errors.conflict('Ya has recogido ese premio.');
      const result = claimRow(userId, row, keys);
      return { ...result, wallet: ctx.services.users.getWallet(userId) };
    });
  }

  /** Recoge de una vez todas las misiones completadas. `claimed` puede venir vacío. */
  function claimAll(userId) {
    return ctx.tx(() => {
      const keys = currentKeys();
      const claimable = activeRows(userId, keys).filter(known).filter((row) => row.completedAt !== null && row.claimedAt === null);
      const claimed = [];
      let bonus = false;
      let rewards = mergeRewards();
      for (const row of claimable) {
        const result = claimRow(userId, row, keys);
        claimed.push(result.mission);
        bonus = bonus || result.bonus;
        rewards = mergeRewards(rewards, result.rewards);
      }
      return { claimed, bonus, rewards, wallet: ctx.services.users.getWallet(userId) };
    });
  }

  /** Nº de misiones completadas con el premio sin recoger (día y semana actuales). */
  function countClaimable(userId) {
    const keys = currentKeys();
    return sql.countClaimable.get(userId, keys.daily, keys.weekly).n;
  }

  ctx.registry.addMeNotice('missions', (user) => countClaimable(user.id));

  return { list, claim, claimAll, countClaimable };
}
