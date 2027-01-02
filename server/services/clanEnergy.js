// La energía del clan de la clase (docs/CLAN.md §5): cada partida terminada, del juego que sea, hace subir de nivel a los clanes de quien la juega.
// Qué es una partida terminada lo dice SOLO gameOf() (shared/clan.js); los números, CLAN.energy. Ninguna ruta suma energía: solo los avisos del juego.
//
// Nadie ve cuánto pone cada cual. `clan_step_share` solo sirve para el tope de medio paso, y se vacía en cada uno; `clan_days` se para en 5 al día y dura cinco semanas.
// Lo sumado (`clans.step` y `clans.energy`) es lo que leerá el planeta cuando llegue: un paso suyo es un nivel de aquí.
import { CLAN, GAME_ENDS, gameOf, levelOf } from '../../shared/clan.js';
import { addDays, gameDay, weekStart } from '../lib/dates.js';

const DAY_MS = 86_400_000;
const PURGE_EVERY_MS = 6 * 3_600_000;
const RULES = CLAN.energy, FULL_DAY = RULES.perWeek.length;

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, log: any, registry: any, services: any }} ctx */
export default function createClanEnergyService(ctx) {
  const { db } = ctx;
  const sql = {
    clan: db.prepare('SELECT step, energy, step_cost AS cost, step_at AS stepAt FROM clans WHERE group_id = ?'),
    save: db.prepare('UPDATE clans SET step = @step, energy = @energy, step_cost = @cost, step_at = @stepAt, updated_at = @now WHERE group_id = @groupId'),
    week: db.prepare('SELECT COALESCE(SUM(games), 0) FROM clan_days WHERE user_id = ? AND day >= ?').pluck(),
    addDay: db.prepare(`INSERT INTO clan_days (user_id, day, games) VALUES (?, ?, 1) ON CONFLICT (user_id, day) DO UPDATE SET games = MIN(games + 1, ${FULL_DAY})`),
    purgeDays: db.prepare('DELETE FROM clan_days WHERE day < ?'),
    share: db.prepare('SELECT energy FROM clan_step_share WHERE group_id = ? AND user_id = ?').pluck(),
    addShare: db.prepare('INSERT INTO clan_step_share (group_id, user_id, energy) VALUES (?, ?, ?) ON CONFLICT (group_id, user_id) DO UPDATE SET energy = energy + excluded.energy'),
    clearShares: db.prepare('DELETE FROM clan_step_share WHERE group_id = ?'),
  };
  const clans = () => ctx.services.clan;
  const gamesThisWeek = (userId) => sql.week.get(userId, weekStart(gameDay(ctx.now())));

  /** Guarda el paso. Si es otro, empieza de cero el tope de cada persona y se dice, una sola vez aunque hayan sido dos. */
  function save(groupId, before, next) {
    const grown = next.step > before.step, now = ctx.now();
    sql.save.run({ groupId, ...next, stepAt: grown ? now : before.stepAt, now });
    if (!grown) return;
    sql.clearShares.run(groupId);
    clans().tell(groupId, { id: 'level', level: levelOf(next.step) });
  }

  function add(groupId, userId, worth) {
    const clan = sql.clan.get(groupId);
    let { step, energy } = clan, cost = Math.min(clan.cost, clans().costOf(groupId, step));      // si ahora hay menos gente activa, baja; nunca sube
    const given = Math.min(worth, Math.max(0, cost * RULES.maxShare - (sql.share.get(groupId, userId) ?? 0)));
    energy += given;
    if (given) sql.addShare.run(groupId, userId, given);
    for (; energy >= cost; cost = clans().costOf(groupId, step)) { energy -= cost; step++; }
    save(groupId, clan, { step, energy, cost });
  }

  /** Ha terminado una partida de `game` (lo que dice gameOf). La primera de la semana da 5; la sexta, nada. En todos sus clanes. */
  function played(userId, game) {
    const groups = game ? clans().playing(userId) : [];
    if (!groups.length) return;
    ctx.tx(() => {
      const worth = RULES.perWeek[gamesThisWeek(userId)] ?? 0;
      sql.addDay.run(userId, gameDay(ctx.now()));
      if (worth) for (const groupId of groups) add(groupId, userId, worth);
    });
  }

  /** Ha entrado alguien de la clase: si hace 14 días o más que no sube, sube solo. Así al volver de vacaciones siempre hay algo. */
  function entered(userId) {
    for (const groupId of clans().playing(userId)) {
      ctx.tx(() => {
        const clan = sql.clan.get(groupId);
        if (ctx.now() - clan.stepAt < RULES.nudgeDays * DAY_MS) return;
        save(groupId, clan, { step: clan.step + 1, energy: 0, cost: clans().costOf(groupId, clan.step + 1) });
      });
    }
  }

  /** La barra del clan, de 5 en 5 y sin llegar nunca a 100: en una clase pequeña, verla moverse diría quién está jugando. */
  function percent(groupId) {
    const { energy, cost } = sql.clan.get(groupId);
    return Math.min(100 - RULES.showEvery, Math.floor((energy / cost) * (100 / RULES.showEvery)) * RULES.showEvery);
  }
  /** Lo del clan y, de lo suyo, los rayos de esta semana. */
  const view = (userId, groupId) => ({ percent: percent(groupId), rays: Math.min(gamesThisWeek(userId), FULL_DAY) });

  const purge = () => sql.purgeDays.run(addDays(gameDay(ctx.now()), 1 - RULES.keepDays)).changes;
  function init() {
    purge();
    const timer = setInterval(() => { try { purge(); } catch (err) { ctx.log.error('clan: no se han podido borrar los días antiguos:', err); } }, PURGE_EVERY_MS);
    timer.unref();
    ctx.registry.onClose(() => clearInterval(timer));
  }

  for (const type of GAME_ENDS) ctx.services.events.on(type, (userId, data) => { played(userId, gameOf(type, data)); }, { name: `clan-energia:${type}` });

  return { init, played, entered, percent, view, purge };
}
