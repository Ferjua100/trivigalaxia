// Progresión: XP → niveles con sus premios, trofeos → ligas, y desbloqueos automáticos de
// cosméticos (por nivel, liga o logro) y planetas (delegado en services/packs.js).
import { ECONOMY, LEAGUES, MAX_LEVEL, leagueFor, levelFromXp } from '../../shared/constants.js';
import { CATALOG } from '../../shared/catalog.js';
import { errors } from '../lib/errors.js';
import { emptyRewards, mergeRewards } from './rewards.js';

const LEVEL_CHEST = 'wood';
const leagueIndex = (leagueId) => LEAGUES.findIndex((l) => l.id === leagueId);

/** Cosméticos del catálogo que se consiguen exactamente al llegar a `level`. */
export function itemsForLevel(level) {
  const items = [];
  for (const [kind, entries] of Object.entries(CATALOG)) {
    for (const item of entries) if (item.obtain.type === 'level' && item.obtain.value === level) items.push({ kind, id: item.id });
  }
  return items;
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createProgressionService(ctx) {
  const { db } = ctx;
  const sql = {
    getXp: db.prepare('SELECT xp FROM users WHERE id = ?'),
    addXp: db.prepare('UPDATE users SET xp = xp + ?, updated_at = ? WHERE id = ?'),
    getTrophies: db.prepare('SELECT trophies, best_trophies AS best FROM users WHERE id = ?'),
    setTrophies: db.prepare('UPDATE users SET trophies = ?, best_trophies = MAX(best_trophies, ?), updated_at = ? WHERE id = ?'),
    totalStars: db.prepare('SELECT COALESCE(SUM(stars), 0) AS n FROM adventure_progress WHERE user_id = ?'),
    achievements: db.prepare('SELECT achievement_id AS id FROM achievements_state WHERE user_id = ? AND unlocked_at IS NOT NULL'),
    hasAchievement: db.prepare('SELECT 1 FROM achievements_state WHERE user_id = ? AND achievement_id = ? AND unlocked_at IS NOT NULL'),
  };

  /** Premio de un nivel concreto como lote (sin aplicar). */
  function levelBundle(level) {
    const { control } = ctx.services;
    return {
      coins: ECONOMY.levelUpCoins,
      gems: ECONOMY.levelUpGems,
      chests: level % ECONOMY.chestEveryLevels === 0 ? [LEVEL_CHEST] : [],
      items: itemsForLevel(level),
      packs: control.activePacks().filter((p) => p.unlock.type === 'level' && p.unlock.value === level).map((p) => p.id),
    };
  }

  /**
   * Suma XP y aplica las subidas de nivel que toquen (monedas y gema por nivel, cofre cada
   * ECONOMY.chestEveryLevels, cosméticos y planetas de ese nivel). Emite 'level_up' por cada nivel.
   * Normalmente no se llama directamente: usa rewards.grant(userId, { xp }).
   * @param {number} userId
   * @param {number} amount entero ≥ 0
   * @returns {import('./rewards.js').Rewards} rewards con xp, levelUps y lo que devuelvan los oyentes
   */
  function addXp(userId, amount) {
    if (!Number.isInteger(amount) || amount < 0) throw new TypeError(`XP no válida: ${amount}`);
    const { rewards, events } = ctx.services;
    return ctx.tx(() => {
      const row = sql.getXp.get(userId);
      if (!row) throw errors.notFound('No encontramos a ese jugador.');
      let out = { ...emptyRewards(), xp: amount };
      if (amount === 0) return out;
      const before = levelFromXp(row.xp).level;
      sql.addXp.run(amount, ctx.now(), userId);
      const after = levelFromXp(row.xp + amount).level;
      for (let level = before + 1; level <= after; level++) {
        const granted = rewards.grant(userId, levelBundle(level), { reason: `level_${level}` });
        const { coins, gems, chests, items, packs } = granted;
        out.levelUps.push({ level, rewards: { coins, gems, chests, items, packs } });
        // Lo demás que traiga `granted` (logros por conseguir un planeta...) sube al primer nivel.
        out = mergeRewards(out, { achievements: granted.achievements, missions: granted.missions }, events.emit('level_up', userId, { level }));
      }
      return out;
    });
  }

  /** Estrellas de Aventura totales del usuario. */
  const totalStars = (userId) => sql.totalStars.get(userId).n;

  /** ids de logros conseguidos (achievements_state.unlocked_at no nulo). @returns {Set<string>} */
  const achievementIds = (userId) => new Set(sql.achievements.all(userId).map((r) => r.id));

  /** ¿Ha conseguido el logro? */
  const hasAchievement = (userId, achievementId) => Boolean(sql.hasAchievement.get(userId, achievementId));

  /** Cosméticos con desbloqueo automático (nivel, liga, logro) que el usuario merece y aún no tiene. */
  function pendingItemUnlocks(user) {
    const { inventory } = ctx.services;
    const level = levelFromXp(user.xp).level;
    const bestLeague = leagueIndex(leagueFor(user.bestTrophies).id);
    const achieved = achievementIds(user.id);
    const earned = (obtain) =>
      (obtain.type === 'level' && level >= obtain.value)
      || (obtain.type === 'league' && leagueIndex(obtain.value) >= 0 && bestLeague >= leagueIndex(obtain.value))
      || (obtain.type === 'achievement' && achieved.has(obtain.value));
    const pending = [];
    for (const [kind, entries] of Object.entries(CATALOG)) {
      for (const item of entries) {
        if (earned(item.obtain) && !inventory.ownsItem(user.id, kind, item.id)) pending.push({ kind, id: item.id });
      }
    }
    return pending;
  }

  /**
   * Revisa TODOS los desbloqueos automáticos y concede lo que falte: cosméticos por nivel/liga/logro
   * y planetas por nivel/estrellas/racha/logro. Es idempotente y barata.
   * Llamadla tras conseguir un logro; el resto de casos (nivel, estrellas, racha, trofeos) ya se
   * cubren solos mediante oyentes de eventos.
   * @returns {import('./rewards.js').Rewards} lo recién concedido (items, packs y recompensas de oyentes)
   */
  function checkUnlocks(userId) {
    const { users, rewards, packs } = ctx.services;
    return ctx.tx(() => {
      const user = users.getById(userId);
      if (!user) return emptyRewards();
      const items = pendingItemUnlocks(user);
      const fromItems = items.length ? rewards.grant(userId, { items }, { reason: 'unlock' }) : emptyRewards();
      return mergeRewards(fromItems, packs.checkAutoUnlocks(userId));
    });
  }

  /**
   * Suma (o resta) trofeos sin bajar de 0, actualiza el máximo histórico y emite 'trophies'.
   * @param {number} userId
   * @param {number} delta entero (puede ser negativo)
   * @returns {{ trophies: number, delta: number, league: object, leagueChanged: boolean, rewards: import('./rewards.js').Rewards }}
   *          delta = cambio realmente aplicado
   */
  function addTrophies(userId, delta) {
    if (!Number.isInteger(delta)) throw new TypeError(`trofeos no válidos: ${delta}`);
    return ctx.tx(() => {
      const row = sql.getTrophies.get(userId);
      if (!row) throw errors.notFound('No encontramos a ese jugador.');
      const trophies = Math.max(0, row.trophies + delta);
      sql.setTrophies.run(trophies, trophies, ctx.now(), userId);
      const league = leagueFor(trophies);
      const rewards = ctx.services.events.emit('trophies', userId, { trophies, leagueId: league.id });
      return { trophies, delta: trophies - row.trophies, league, leagueChanged: league.id !== leagueFor(row.trophies).id, rewards };
    });
  }

  // Desbloqueos automáticos que dependen de eventos de otras áreas.
  const { events } = ctx.services;
  events.on('adventure_level', (userId, data) => (data.newStars > 0 || data.firstClear ? checkUnlocks(userId) : undefined), { name: 'base:unlocks-stars' });
  events.on('login_day', (userId) => checkUnlocks(userId), { name: 'base:unlocks-streak' });
  events.on('trophies', (userId) => checkUnlocks(userId), { name: 'base:unlocks-league' });
  // El profe ha vuelto a encender hoy un planeta que se consigue jugando: quien ya cumplía lo recibe al acabar una partida.
  events.on('game_end', (userId) => (ctx.services.control.unlocksPending() ? checkUnlocks(userId) : undefined), { name: 'base:unlocks-control' });

  return {
    addXp,
    checkUnlocks,
    addTrophies,
    totalStars,
    achievementIds,
    hasAchievement,
    /** { level, xpInLevel, xpToNext } a partir de la XP total (shared/constants levelFromXp). */
    levelInfo: (xp) => levelFromXp(xp),
    levelBundle,
    MAX_LEVEL,
  };
}
