// El clan de la clase (docs/CLAN.md): prepararlo, encenderlo y apagarlo, la bienvenida, lo que ve cada alumno y el aviso del escudo. La energía, en
// clanEnergy.js; las misiones, en clanMissions.js; la votación, en clanVotes.js; el chat, en clanChat.js. Quién puede qué, SOLO en clanAccess.js.
// No confundir con los clanes de Operation Royale, que son equipos dentro de una clase (server/realtime/royale-lib/piezas/clanes.js).
//
// Nace apagado en cada clase: sin la fila de `clans`, que hace prepare(), no hay clan, ni chat, ni energía, ni se le dice nada a nadie.
import { CLAN, DEFAULT_SHIELD, borderOf, clanName, levelOf, shieldOf } from '../../shared/clan.js';
import { gameDay } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { lastPlayedSql } from '../lib/lastPlayed.js';
import { v } from '../lib/validate.js';

const DAY_MS = 86_400_000;

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, registry: any, services: any }} ctx */
export default function createClanService(ctx) {
  const { db } = ctx;
  const sql = {
    create: db.prepare('INSERT INTO clans (group_id, step_cost, step_at, created_at, updated_at) VALUES (@groupId, @cost, @now, @now, @now)'),
    exists: db.prepare('SELECT 1 FROM clans WHERE group_id = ?'),
    enable: db.prepare('UPDATE clans SET enabled = ?, updated_at = ? WHERE group_id = ?'),
    welcome: db.prepare(`INSERT INTO clan_people (group_id, user_id, welcomed_at, step_seen) VALUES (@groupId, @userId, @now, (SELECT step FROM clans WHERE group_id = @groupId))
      ON CONFLICT (group_id, user_id) DO UPDATE SET welcomed_at = COALESCE(welcomed_at, excluded.welcomed_at)`),
    active: db.prepare(`SELECT COUNT(*) FROM class_group_members m JOIN users u ON u.id = m.user_id AND u.is_teacher = 0 WHERE m.group_id = @groupId AND u.last_seen_at >= @from
      AND (m.message_ok_at IS NOT NULL OR m.joined_day = @today OR ${lastPlayedSql('m.user_id')} IS NOT NULL)`).pluck(),
    cost: db.prepare('UPDATE clans SET step_cost = ? WHERE group_id = ?'),
    seen: db.prepare('SELECT step_seen FROM clan_people WHERE group_id = ? AND user_id = ?').pluck(),
    see: db.prepare('UPDATE clan_people SET step_seen = MAX(step_seen, MIN(@step, (SELECT step FROM clans WHERE group_id = @groupId))) WHERE group_id = @groupId AND user_id = @userId'),
    isTeacher: db.prepare('SELECT is_teacher FROM users WHERE id = ?').pluck(),
    person: db.prepare('SELECT u.username, u.equipped_avatar AS avatar, u.equipped_frame AS frame FROM users u WHERE u.id = ?'),
  };
  const access = () => ctx.services.clanAccess, chat = () => ctx.services.clanChat, energy = () => ctx.services.clanEnergy, missions = () => ctx.services.clanMissions, votes = () => ctx.services.clanVotes;

  /** Personas activas (§5.2): con las que se calcula lo que cuesta un paso y las metas de las misiones. Nunca menos de 4. */
  const activePeople = (groupId) => Math.max(CLAN.energy.minPeople, sql.active.get({ groupId, from: ctx.now() - CLAN.energy.activeDays * DAY_MS, today: gameDay(ctx.now()) }));
  const costOf = (groupId, step) => (CLAN.energy.perStep[step] ?? CLAN.energy.after) * activePeople(groupId);

  /** Los clanes a los que ayuda jugando. Una cuenta de profe, a ninguno. */
  const playing = (userId) => (sql.isTeacher.get(userId) ? [] : access().groupsOf(userId));
  /** Algo del clan que se cuenta a la clase: una línea en el chat y el punto. Si el chat fallara, lo ganado no se pierde. */
  function tell(groupId, what) {
    try { chat().system?.(groupId, what); } catch (err) { ctx.log.error(`clan: no se ha podido poner en el chat «${what.id}»:`, err); }
    ctx.services.clanLive?.dot(groupId, 'clan');
  }

  /** Lo que sale del clan en cualquier sitio: escudo, nombre y nivel. Nada de nadie en particular. */
  function card({ group, clan }) {
    const level = levelOf(clan.step), shield = shieldOf(clan.shield ?? DEFAULT_SHIELD).id;
    return { groupId: group.id, className: group.name, teacher: group.teacher, name: clanName(clan.name_id, group.name), named: clan.name_id !== null, shield, border: borderOf(level), level };
  }

  // ───────── el alumno ─────────

  /** Mis clanes. `gate`: lo que le falta para estar del todo (null, 'waiting' o 'welcome'). Un profe ve los de sus clases. */
  function list(user) {
    const { groupsOf, taughtBy, stateOf, whyNot } = access();
    return (user.isTeacher ? taughtBy(user.id) : groupsOf(user.id)).map((groupId) => ({ ...card(stateOf(groupId)), gate: whyNot(user, groupId, 'people') }));
  }

  /** Lo que ha subido el clan desde la última vez que se le enseñó: una sola pantalla, aunque hayan sido varios. */
  function levelUp(userId, { group, clan }) {
    const seen = sql.seen.get(group.id, userId);
    return seen !== undefined && seen < clan.step ? { from: levelOf(seen), to: levelOf(clan.step) } : null;
  }
  function see(user, groupId, input) {
    access().check(user, groupId, 'clan');
    const level = v.int(v.object(input).level, 'nivel', { field: 'level', min: 1 });
    sql.see.run({ groupId, userId: user.id, step: level - 1 });
    return { ok: true };
  }

  /** La portada. De lo de los demás, solo la barra del clan. */
  function front(user, groupId) {
    energy().entered(user.id);
    const state = access().check(user, groupId, 'clan'), vote = votes().stateOf(state.clan);
    return {
      clan: { ...card(state), teaches: state.teacher, gate: access().whyNot(user, groupId, 'people'), chat: access().whyNot(user, groupId, 'chat') },
      energy: energy().view(user.id, groupId), mission: missions().first(user.id, groupId), vote: vote.state, voteUntil: vote.until, rewards: missions().waiting(user.id), levelUp: levelUp(user.id, state),
    };
  }

  /** «Entendido»: desde aquí la ven los demás y puede entrar en el chat. Repetirlo no hace nada. */
  function welcome(user, groupId) {
    const no = access().whyNot(user, groupId, 'people');
    if (no && no !== 'welcome') access().check(user, groupId, 'people');
    if (no) sql.welcome.run({ groupId, userId: user.id, now: ctx.now() });
    return front(user, groupId);
  }

  /** La gente del clan: apodo y avatar, por orden alfabético. Sin nivel, sin conexión y sin lo que aporta cada cual. */
  function people(user, groupId) {
    access().check(user, groupId, 'people');
    const list = access().people(groupId).map((id) => ({ id, ...sql.person.get(id) }));
    return { people: list.sort((a, b) => a.username.localeCompare(b.username, 'es', { sensitivity: 'base', numeric: true })) };
  }

  /** ¿Hay algo que mirar que no sea del chat? La bienvenida, un premio, que ha subido de nivel o una votación. */
  const hasNews = (user, groupId) => access().whyNot(user, groupId, 'people') === 'welcome' || missions().waiting(user.id) > 0 || levelUp(user.id, access().stateOf(groupId)) !== null
    || (access().whyNot(user, groupId, 'vote') === null && votes().waitsFor(user.id, groupId));

  // ───────── el profe ───────── (que la cuenta sea de profe lo mira la ruta; que la clase sea suya, requireOwned)

  function teacherView(teacherId, groupId) {
    ctx.services.groups.requireOwned(teacherId, groupId);
    const state = access().stateOf(groupId);
    const base = { allOn: ctx.services.control.isClansOn(), ready: state.clan !== null, on: state.on, clan: state.clan && card(state), chat: state.chat && chat().settingsOf(state.chat) };
    if (!state.clan) return base;
    const vote = votes().stateOf(state.clan), here = (list) => list?.find((one) => one.groupId === groupId);
    return {
      ...base, energy: { percent: energy().percent(groupId) }, vote: vote.state, voteUntil: vote.until,
      attention: here(chat().alertsFor?.(teacherId))?.n ?? 0, unseenDays: here(chat().unseenFor?.(teacherId))?.days ?? 0,
    };
  }

  /** «Crear el clan»: las dos filas a la vez, el visto bueno de quien el profe haya marcado, y el escudo y el nombre, puestos o a votar. Si ya estaba, 409. */
  function prepare(teacherId, groupId, input) {
    const body = v.object(input), vote = votes().parseTime(body.vote, 'vote'), look = votes().parseLook(body);
    ctx.services.groups.requireOwned(teacherId, groupId);
    if (!ctx.services.control.isClansOn()) throw errors.locked('Los clanes de clase están apagados en el Panel del profe.', { reason: 'clans_off' });
    ctx.tx(() => {
      if (sql.exists.get(groupId)) throw errors.conflict('Esta clase ya tiene su clan.', { reason: 'clan_ready' });
      sql.create.run({ groupId, cost: costOf(groupId, 0), now: ctx.now() });
      chat().create(groupId, body);
      // después de las filas: así el visto bueno ya sirve de algo, y a cada uno se le dice (services/groups.js)
      if (body.approve !== undefined && !(Array.isArray(body.approve) && !body.approve.length)) ctx.services.groups.approve(teacherId, groupId, body.approve);
      sql.cost.run(costOf(groupId, 0), groupId);      // ahora que se sabe quién es de la clase
      votes().name(groupId, look);
      if (vote) votes().open(groupId, vote);
    });
    ctx.services.clanLive?.dot(groupId, 'clan');
    return teacherView(teacherId, groupId);
  }

  function update(teacherId, groupId, input) {
    const body = v.object(input), enabled = v.boolean(body.enabled, 'El clan de la clase', { field: 'enabled', default: null }), look = votes().parseLook(body);
    ctx.services.groups.requireOwned(teacherId, groupId);
    ctx.tx(() => {
      if (!sql.exists.get(groupId)) throw errors.conflict('Primero hay que preparar el clan.', { reason: 'clan_not_ready' });
      if (enabled !== null) sql.enable.run(enabled ? 1 : 0, ctx.now(), groupId);
      chat().update(groupId, body);
      votes().name(groupId, look);
    });
    if (enabled === false || body.chat === false) access().gone(groupId);      // la pantalla de cada cual se cierra
    if (enabled) ctx.services.clanLive?.dot(groupId, 'clan');
    return teacherView(teacherId, groupId);
  }

  /** GET /api/me → notices.clans: con esto se pinta el escudo en la barra. Vacía, no sale. */
  function notice(user) {
    if (user.isTeacher) return [];
    energy().entered(user.id);
    return access().groupsOf(user.id).map((groupId) => {
      const { name, className, shield, border, level } = card(access().stateOf(groupId));
      return { groupId, name, className, shield, border, level, dot: hasNews(user, groupId) || chat().hasNew(user.id, groupId) };
    });
  }

  // ───────── borrar una cuenta ─────────

  const sqlGone = {
    wrote: db.prepare('SELECT group_id AS groupId, id FROM clan_messages WHERE user_id = ? ORDER BY id'),
    taught: db.prepare('SELECT id FROM class_groups WHERE teacher_id = ?').pluck(),
  };
  /** Antes de borrarla, que es cuando se sabe: los mensajes suyos de cada clase y, si es de un profe, quién hay en sus clanes. */
  function beforeDelete(userId) {
    return {
      wrote: Map.groupBy(sqlGone.wrote.all(userId), ({ groupId }) => groupId),
      classes: sqlGone.taught.all(userId).filter(access().isOn).map((groupId) => ({ groupId, ids: ctx.services.groups.memberIds(groupId) })),
    };
  }
  /** Ya no está: lo suyo se ha ido con ella (en cascada). A los demás se les quita de la pantalla. */
  function afterDelete({ wrote, classes }) {
    for (const { groupId, ids } of classes) access().gone(groupId, ids);
    for (const [groupId, rows] of wrote) ctx.services.clanLive?.send(groupId, { t: 'clan_gone', ids: rows.map(({ id }) => id) });
  }

  ctx.registry.addMeNotice('clans', notice);

  return { list, front, see, welcome, people, playing, tell, teacherView, prepare, update, beforeDelete, afterDelete, activePeople, costOf, card };
}
