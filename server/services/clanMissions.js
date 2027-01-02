// Las misiones de toda la clase (docs/CLAN.md §6): dos a la vez, una larga y una corta. Qué piden, en data/clanMissions.js; aquí, cuándo entran, cómo se suman, se rebajan y se pagan.
//
// - Solo suman los avisos del juego. Mirarlas no escribe nada: la que toca se guarda cuando alguien juega algo.
// - El premio es el mismo para toda la clase, juegue mucho o poco. Se reparte al completarla (una fila por persona); recogerlo solo lo entrega.
// - Lo de cada cual se apunta para que nadie la haga en solitario, se borra al completarla y no sale por ninguna ruta.
import { CLAN, GAME_ENDS, gameOf } from '../../shared/clan.js';
import { CLAN_MISSIONS, MISSION_EVENTS, MISSION_SLOTS, partInfo } from '../data/clanMissions.js';
import { addDays, dayDiff, gameDay, weekStart } from '../lib/dates.js';
import { emptyRewards, mergeRewards } from './rewards.js';

const RULES = CLAN.missions;
const BY_ID = new Map(CLAN_MISSIONS.map((mission) => [mission.id, mission]));
const DONE_SHOWN = 12;

/** La rebaja de los lunes: a partir de dos semanas baja lo que falta, una cuarta parte; desde la sexta, la mitad. Siempre a favor de la clase. */
export function ease(goal, progress, { startedDay, easedDay, today }) {
  const monday = weekStart(today), out = { ...goal };
  let day = easedDay ? addDays(easedDay, 7) : weekStart(addDays(startedDay, RULES.easeAfterDays + 6));      // el primer lunes con dos semanas cumplidas
  let last = easedDay;
  for (; day <= monday; day = addDays(day, 7)) {
    const part = dayDiff(startedDay, day) >= RULES.easeHalfAfterDays ? RULES.easeHalf : RULES.ease;
    for (const id of Object.keys(out)) out[id] -= Math.ceil(Math.max(0, out[id] - progress[id]) * part);
    last = day;
  }
  return { goal: out, easedDay: last };
}

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx */
export default function createClanMissionsService(ctx) {
  const { db } = ctx;
  const sql = {
    open: db.prepare('SELECT id, slot, mission, goal, progress, share, started_day AS startedDay, eased_day AS easedDay FROM clan_missions WHERE group_id = ? AND done_at IS NULL'),
    last: db.prepare('SELECT mission, done_at AS doneAt FROM clan_missions WHERE group_id = ? AND slot = ? AND done_at IS NOT NULL ORDER BY id DESC LIMIT 1'),
    start: db.prepare('INSERT INTO clan_missions (group_id, slot, mission, goal, progress, share, started_day) VALUES (@groupId, @slot, @mission, @goal, @progress, @share, @startedDay)'),
    save: db.prepare('UPDATE clan_missions SET goal = @goal, progress = @progress, eased_day = @easedDay WHERE id = @id'),
    drop: db.prepare('DELETE FROM clan_missions WHERE id = ?'),
    finish: db.prepare('UPDATE clan_missions SET done_at = ? WHERE id = ?'),
    mine: db.prepare('SELECT part, amount FROM clan_mission_share WHERE mission_id = ? AND user_id = ?'),
    addMine: db.prepare('INSERT INTO clan_mission_share (mission_id, user_id, part, amount) VALUES (?, ?, ?, ?) ON CONFLICT (mission_id, user_id, part) DO UPDATE SET amount = amount + excluded.amount'),
    clearShares: db.prepare('DELETE FROM clan_mission_share WHERE mission_id = ?'),
    // a cada persona de la clase, 40; 0 si esta semana ya lleva dos, de este clan o de otro
    reward: db.prepare(`INSERT INTO clan_rewards (mission_id, user_id, week, coins)
      SELECT @id, m.user_id, @week, CASE WHEN (SELECT COUNT(*) FROM clan_rewards r WHERE r.user_id = m.user_id AND r.week = @week AND r.coins > 0) >= ${RULES.paidPerWeek} THEN 0 ELSE ${RULES.coins} END
      FROM class_group_members m JOIN users u ON u.id = m.user_id AND u.is_teacher = 0 WHERE m.group_id = @groupId`),
    waiting: db.prepare('SELECT COUNT(*) FROM clan_rewards WHERE user_id = ? AND claimed_at IS NULL').pluck(),
    toClaim: db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(coins), 0) AS coins FROM clan_rewards WHERE user_id = ? AND claimed_at IS NULL'),
    claim: db.prepare('UPDATE clan_rewards SET claimed_at = ? WHERE user_id = ? AND claimed_at IS NULL'),
    done: db.prepare(`SELECT m.mission, m.done_at AS doneAt, r.coins, r.claimed_at AS claimedAt, r.user_id AS mine FROM clan_missions m LEFT JOIN clan_rewards r ON r.mission_id = m.id AND r.user_id = ?
      WHERE m.group_id = ? AND m.done_at IS NOT NULL ORDER BY m.id DESC LIMIT ${DONE_SHOWN}`),
  };
  const today = () => gameDay(ctx.now());
  const isOn = (part) => partInfo(ctx.services, part).href !== null;
  const read = (row) => ({ ...row, goal: JSON.parse(row.goal), progress: JSON.parse(row.progress), share: JSON.parse(row.share) });
  /** ¿Está hecha esa parte? La de algo que el profe ha apagado se da por hecha. */
  const partDone = (mission, id) => mission.progress[id] >= mission.goal[id] || !isOn(id);

  /** La que entra en ese hueco: no la última, si hay otra que se pueda hacer. null: hoy se ha completado una (mañana, otra) o no se puede ninguna. */
  function next(groupId, slot) {
    const last = sql.last.get(groupId, slot);
    if (last && gameDay(last.doneAt) >= today()) return null;
    const possible = CLAN_MISSIONS.filter((one) => one.slot === slot).map((one) => ({ one, parts: one.parts(ctx, groupId).filter(isOn) })).filter(({ parts }) => parts.length);
    const { one, parts } = possible.find((option) => option.one.id !== last?.mission) ?? possible[0] ?? {};
    if (!one) return null;
    const all = (value) => Object.fromEntries(parts.map((id) => [id, value]));
    return { slot, mission: one.id, goal: all(Math.ceil(one.per * ctx.services.clan.activePeople(groupId))), progress: all(0), share: all(Math.ceil(one.per * RULES.shareTimes)), startedDay: today(), easedDay: null };
  }
  /** Las dos de ahora. La que aún no ha empezado no lleva `id`. Si el profe ha apagado TODO lo que pedía una, se cambia por otra: no se regala. */
  function current(groupId) {
    const open = sql.open.all(groupId).map(read);
    return MISSION_SLOTS.map((slot) => {
      const mission = open.find((one) => one.slot === slot);
      if (mission && BY_ID.has(mission.mission) && Object.keys(mission.goal).some(isOn)) return mission;
      const other = next(groupId, slot);
      return other && { ...other, ...(mission && { instead: mission.id }) };
    }).filter(Boolean);
  }

  function finish(groupId, mission) {
    sql.finish.run(ctx.now(), mission.id);
    sql.clearShares.run(mission.id);
    sql.reward.run({ id: mission.id, groupId, week: weekStart(today()) });
    ctx.services.clan.tell(groupId, { id: 'mission', mission: mission.mission, coins: RULES.coins });
  }

  function advance(groupId, userId, mission, type, data) {
    const ended = gameOf(type, data) !== null, gives = BY_ID.get(mission.mission).gives(type, data);
    if (!ended && !gives) return;
    if (mission.id === undefined) {      // empieza con la primera partida o respuesta de alguien
      if (mission.instead !== undefined) sql.drop.run(mission.instead);
      mission.id = Number(sql.start.run({ groupId, slot: mission.slot, mission: mission.mission, goal: JSON.stringify(mission.goal), progress: JSON.stringify(mission.progress), share: JSON.stringify(mission.share), startedDay: mission.startedDay }).lastInsertRowid);
    }
    const eased = ease(mission.goal, mission.progress, { ...mission, today: today() });
    let changed = eased.easedDay !== mission.easedDay;
    Object.assign(mission, eased);
    const mine = gives && new Map(sql.mine.all(mission.id, userId).map(({ part, amount }) => [part, amount]));
    for (const [part, amount] of Object.entries(gives ?? {})) {
      if (!Object.hasOwn(mission.goal, part)) continue;
      const given = Math.min(amount, mission.goal[part] - mission.progress[part], mission.share[part] - (mine.get(part) ?? 0));
      if (given <= 0) continue;
      mission.progress[part] += given; changed = true;
      sql.addMine.run(mission.id, userId, part, given);
    }
    if (changed) sql.save.run({ id: mission.id, goal: JSON.stringify(mission.goal), progress: JSON.stringify(mission.progress), easedDay: mission.easedDay });
    if (Object.keys(mission.goal).every((id) => partDone(mission, id))) finish(groupId, mission);
  }

  /** Algo ha pasado en un juego: que sume donde toque, en todos sus clanes. */
  function happened(userId, type, data) {
    const groups = ctx.services.clan.playing(userId);
    if (groups.length) ctx.tx(() => { for (const groupId of groups) for (const mission of current(groupId)) advance(groupId, userId, mission, type, data); });
  }

  // ───────── lo que se ve ─────────

  function show(userId, mission) {
    const mine = new Map(mission.id === undefined ? [] : sql.mine.all(mission.id, userId).map(({ part, amount }) => [part, amount]));
    const parts = Object.keys(mission.goal).map((id) => {
      const { label, href } = partInfo(ctx.services, id), done = partDone(mission, id);
      return { id, label, percent: done ? 100 : Math.floor((mission.progress[id] / mission.goal[id]) * 20) * 5, done, href: done ? null : href };
    });
    return { id: mission.mission, slot: mission.slot, name: BY_ID.get(mission.mission).name, parts, coins: RULES.coins, mineFull: parts.some(({ id }) => (mine.get(id) ?? 0) >= mission.share[id]) };
  }
  const now = (userId, groupId) => current(groupId).map((mission) => show(userId, mission));
  /** Las de ahora y las conseguidas, la última primero. A quien llegó después, o al profe, le sale sin nada que recoger. */
  const view = (userId, groupId) => ({
    now: now(userId, groupId),
    done: sql.done.all(userId, groupId).map(({ mission, doneAt, coins, claimedAt, mine }) => ({ id: mission, name: BY_ID.get(mission)?.name ?? 'Misión', day: gameDay(doneAt), coins: coins ?? 0, claimed: mine === null || claimedAt !== null })),
  });
  /** La de la portada: una en la que esa persona aún pueda ayudar, si la hay. */
  const first = (userId, groupId) => { const all = now(userId, groupId); return all.find(({ mineFull }) => !mineFull) ?? all[0] ?? null; };

  /** Recoge todo lo que le espera, de este clan y de los demás: irse de una clase no quita lo ganado. Repetirlo no da nada. */
  function claim(userId) {
    return ctx.tx(() => {
      const { n, coins } = sql.toClaim.get(userId);
      if (!n || ctx.services.users.requireById(userId).isTeacher) return { rewards: emptyRewards(), claimed: 0 };
      sql.claim.run(ctx.now(), userId);
      return { rewards: mergeRewards(coins ? ctx.services.rewards.grant(userId, { coins }, { reason: 'clan' }) : null, ctx.services.emotes?.earned(userId, 'clan')), claimed: n };
    });
  }

  for (const type of [...GAME_ENDS, ...MISSION_EVENTS]) ctx.services.events.on(type, (userId, data) => { happened(userId, type, data); }, { name: `clan-misiones:${type}` });

  return { view, first, claim, waiting: (userId) => sql.waiting.get(userId) };
}
