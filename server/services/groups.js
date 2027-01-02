// «Mis clases» (docs/CLASES.md): grupos permanentes del profe, su código para unirse y sus alumnos.
// Los deberes están en services/homework.js y el seguimiento en services/groupProgress.js.
//
// Permisos: las funciones que reciben `teacherId` solo ven grupos de ese profe (un grupo ajeno «no existe»: 404).
// Que la cuenta sea de profe lo comprueba la ruta en cada petición (assertTeacher). Para el alumno, los grupos de
// una cuenta que ha dejado de ser de profe tampoco existen (vuelven si se le devuelve).
import { randomInt } from 'node:crypto';
import { GROUPS, ROOM, levelFromXp } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { addDays, gameDay, toIso } from '../lib/dates.js';
import { lastPlayedSql } from '../lib/lastPlayed.js';
import { containsProfanity, nameHasProfanity } from '../lib/profanity.js';
import { v } from '../lib/validate.js';
import { cleanText } from './custom/validate.js';
import { ASSIGNED_SQL, byName, parseText, percent } from './groups/common.js';

const CODE_ATTEMPTS = 50;
// Solo cuentan los códigos que NO existen. El de la IP lleva margen: un colegio entero sale por la misma.
export const JOIN_LIMITS = Object.freeze({ user: { windowMs: 600_000, max: 10 }, ip: { windowMs: 600_000, max: 300 } });
const TOO_MANY_CODES = 'Has probado muchos códigos. Espera unos minutos y pídeselo otra vez a tu profe.';

const conflict = (reason, message, details = {}) => errors.conflict(message, { reason, ...details });

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, limiter: any, gateway: any, services: any }} ctx
 */
export default function createGroupsService(ctx) {
  const { db } = ctx;
  const GROUP_VIEW = `SELECT g.id, g.name, g.grade, g.color, g.code, g.join_open AS joinOpen, g.created_at AS createdAt,
    (SELECT COUNT(*) FROM class_group_members m WHERE m.group_id = g.id) AS memberCount,
    (SELECT COUNT(*) FROM homework h WHERE h.group_id = g.id AND h.closed_at IS NULL AND h.due_day >= @today) AS homeworkOpen,
    (SELECT COUNT(*) FROM assignments a WHERE a.group_id = g.id AND a.closed_at IS NULL AND a.due_day >= @today) AS assignmentsOpen
    FROM class_groups g`;
  const sql = {
    list: db.prepare(`${GROUP_VIEW} WHERE g.teacher_id = @teacherId ORDER BY g.id`),
    get: db.prepare(`${GROUP_VIEW} WHERE g.id = @id AND g.teacher_id = @teacherId`),
    count: db.prepare('SELECT COUNT(*) AS n FROM class_groups WHERE teacher_id = ?'),
    insert: db.prepare(`INSERT INTO class_groups (teacher_id, name, grade, color, code, created_at, updated_at)
      VALUES (@teacherId, @name, @grade, @color, @code, @now, @now)`),
    update: db.prepare('UPDATE class_groups SET name = @name, grade = @grade, color = @color, join_open = @joinOpen, updated_at = @now WHERE id = @id'),
    setCode: db.prepare('UPDATE class_groups SET code = ?, updated_at = ? WHERE id = ?'),
    codeTaken: db.prepare('SELECT 1 FROM class_groups WHERE code = ?'),
    remove: db.prepare('DELETE FROM class_groups WHERE id = ? AND teacher_id = ?'),

    // La semana sale del índice (user_id, day): barata aunque haya años de respuestas guardadas.
    members: db.prepare(`SELECT m.user_id AS userId, m.alias, m.joined_at AS joinedAt, m.joined_day AS joinedDay, m.message_ok_at AS messageOkAt,
        u.username, u.equipped_avatar AS avatar, u.equipped_frame AS frame, u.grade, u.xp,
        ${lastPlayedSql('m.user_id')} AS lastPlayedAt,
        COALESCE(w.answers, 0) AS answers, COALESCE(w.correct, 0) AS correct
      FROM class_group_members m JOIN users u ON u.id = m.user_id
      LEFT JOIN (SELECT s.user_id, SUM(s.answers) AS answers, SUM(s.correct) AS correct
        FROM class_group_members mm JOIN answer_stats s ON s.user_id = mm.user_id AND s.day >= MAX(mm.joined_day, @weekFrom)
        WHERE mm.group_id = @groupId GROUP BY s.user_id) w ON w.user_id = m.user_id
      WHERE m.group_id = @groupId`),
    homeworkByMember: db.prepare(`SELECT userId, COUNT(*) AS total, SUM(done) AS done FROM (${ASSIGNED_SQL}) GROUP BY userId`),
    memberIds: db.prepare('SELECT user_id AS id FROM class_group_members WHERE group_id = ?'),
    setAlias: db.prepare('UPDATE class_group_members SET alias = ? WHERE group_id = ? AND user_id = ?'),
    approve: db.prepare('UPDATE class_group_members SET message_ok_at = ? WHERE group_id = ? AND user_id = ? AND message_ok_at IS NULL'),
    waiting: db.prepare(`SELECT g.id AS groupId, m.user_id AS userId, m.alias, m.joined_at AS joinedAt FROM class_groups g
      JOIN class_group_members m ON m.group_id = g.id AND m.message_ok_at IS NULL WHERE g.teacher_id = ?`),
    removeMember: db.prepare('DELETE FROM class_group_members WHERE group_id = ? AND user_id = ?'),
    addMember: db.prepare('INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, ?)'),

    byCode: db.prepare(`SELECT g.id, g.teacher_id AS teacherId, g.name, g.color, g.grade, g.join_open AS joinOpen, t.username AS teacher,
        (SELECT COUNT(*) FROM class_group_members m WHERE m.group_id = g.id) AS memberCount,
        EXISTS (SELECT 1 FROM class_group_members m WHERE m.group_id = g.id AND m.user_id = @userId) AS isMember
      FROM class_groups g JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 WHERE g.code = @code`),
    ofStudent: db.prepare(`SELECT g.id, g.name, g.color, t.username AS teacher, m.joined_at AS joinedAt, m.message_ok_at AS messageOkAt
      FROM class_group_members m JOIN class_groups g ON g.id = m.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
      WHERE m.user_id = ? ORDER BY m.joined_at, g.id`),
  };

  const today = () => gameDay(ctx.now());
  const clanOn = (groupId) => ctx.services.clanAccess?.isOn(groupId) === true;
  /** A quien ya no está (`ids`), o a quien la ha perdido de vista, se le cierra el clan de esa clase. Después de guardar. */
  const clanGone = (groupId, ids) => ctx.services.clanAccess?.gone(groupId, ids);
  /** El premio de una misión que tuviera sin recoger se le da al irse: sin clan no hay pantalla donde recogerlo, y lo ganado es suyo. */
  const keepPrizes = (ids) => { for (const id of ids) ctx.services.clanMissions?.claim(id); };

  // ───────────────────────── grupos (profe) ─────────────────────────

  /** `clan: true`, solo si su clan está encendido (docs/CLAN.md §2): sin él, la clase de siempre. */
  const toGroup = (row) => ({ ...row, joinOpen: Boolean(row.joinOpen), createdAt: toIso(row.createdAt), ...(clanOn(row.id) && { clan: true }) });

  /** Grupo del profe, o 404 (también si es de otro). */
  function requireOwned(teacherId, groupId) {
    const row = sql.get.get({ id: groupId, teacherId, today: today() });
    if (!row) throw errors.notFound('No encontramos esa clase.');
    return toGroup(row);
  }

  const list = (teacherId) => sql.list.all({ teacherId, today: today() }).map(toGroup);

  function newCode() {
    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
      let code = '';
      for (let i = 0; i < GROUPS.codeLength; i++) code += ROOM.codeAlphabet[randomInt(ROOM.codeAlphabet.length)];
      if (!sql.codeTaken.get(code) && !containsProfanity(code)) return code;
    }
    throw errors.internal('Ahora mismo no podemos crear un código. Inténtalo dentro de un momento.');
  }

  /** Valida los datos de un grupo; solo devuelve las claves enviadas. */
  function parseGroup(input) {
    const out = {};
    if (input.name !== undefined) out.name = parseText(input.name, 'nombre', { field: 'name', min: GROUPS.nameMin, max: GROUPS.nameMax });
    if (input.grade !== undefined) out.grade = v.int(input.grade, 'curso', { field: 'grade', min: 1, max: 6, default: null });
    if (input.color !== undefined) out.color = v.oneOf(input.color, 'color', GROUPS.colors, { field: 'color' });
    if (input.joinOpen !== undefined) out.joinOpen = v.boolean(input.joinOpen, 'entrada abierta', { field: 'joinOpen' });
    return out;
  }

  /** @param {number} teacherId @param {{ name: string, grade?: number|null, color?: string }} input */
  function create(teacherId, input) {
    const data = parseGroup({ ...input, name: input.name ?? '', joinOpen: undefined });
    return ctx.tx(() => {
      const { n } = sql.count.get(teacherId);
      if (n >= GROUPS.maxPerTeacher) throw conflict('max_groups', `Ya tienes ${GROUPS.maxPerTeacher} clases, que es el máximo. Borra alguna para crear otra.`, { max: GROUPS.maxPerTeacher });
      const color = data.color ?? GROUPS.colors[n % GROUPS.colors.length];
      const id = Number(sql.insert.run({ teacherId, name: data.name, grade: data.grade ?? null, color, code: newCode(), now: ctx.now() }).lastInsertRowid);
      const { assignmentsOpen, ...group } = requireOwned(teacherId, id);      // recién creada no tiene deberes: contesta con los campos de siempre
      void assignmentsOpen;
      return group;
    });
  }

  function update(teacherId, groupId, input) {
    const patch = parseGroup(input);
    if (!Object.keys(patch).length) throw errors.validation('No has cambiado nada.');
    return ctx.tx(() => {
      const next = { ...requireOwned(teacherId, groupId), ...patch };
      sql.update.run({ id: groupId, name: next.name, grade: next.grade, color: next.color, joinOpen: next.joinOpen ? 1 : 0, now: ctx.now() });
      return requireOwned(teacherId, groupId);
    });
  }

  /** Cambia el código: el anterior deja de valer al momento. */
  function renewCode(teacherId, groupId) {
    return ctx.tx(() => {
      requireOwned(teacherId, groupId);
      sql.setCode.run(newCode(), ctx.now(), groupId);
      return requireOwned(teacherId, groupId);
    });
  }

  const memberIds = (groupId) => sql.memberIds.all(groupId).map((row) => row.id);

  /** Borra el grupo con sus deberes e intentos (en cascada). Lo ganado por los alumnos se conserva. */
  function remove(teacherId, groupId) {
    requireOwned(teacherId, groupId);
    ctx.services.chessTournamentRecords?.groupRemoved?.(groupId);      // sus torneos de ajedrez sin acabar se terminan: sin clase, cualquiera con el código podría entrar
    const ids = memberIds(groupId), hadClan = clanOn(groupId);
    keepPrizes(ids);
    if (!sql.remove.run(groupId, teacherId).changes) throw errors.notFound('No encontramos esa clase.');
    classmatesGone(groupId);
    if (hadClan) clanGone(groupId, [...ids, teacherId]);
    ctx.services.royaleLinea?.classRemoved(groupId);
    ctx.services.gamesMenu?.classesChanged(ids);
  }

  // ───────────────────────── alumnos (profe) ─────────────────────────

  /** El día en que jugó por última vez, a lo que sea; null si fue antes de entrar en la clase. */
  const playedSince = (at, joinedDay) => { const day = at === null ? null : gameDay(at); return day !== null && day >= joinedDay ? day : null; };

  /** Alumnos del grupo en orden de lista. Dos consultas, sea cual sea el número de alumnos y de deberes. */
  function members(groupId) {
    const homework = new Map(sql.homeworkByMember.all({ groupId }).map((row) => [row.userId, row]));
    return sql.members.all({ groupId, weekFrom: addDays(today(), -6) }).map((row) => ({
      userId: row.userId,
      username: row.username,
      alias: row.alias,
      avatar: row.avatar,
      frame: row.frame,
      grade: row.grade,
      level: levelFromXp(row.xp).level,
      joinedAt: toIso(row.joinedAt),
      approved: row.messageOkAt !== null,
      lastPlayedDay: playedSince(row.lastPlayedAt, row.joinedDay),
      week: { answers: row.answers, correct: row.correct, accuracy: percent(row.correct, row.answers) },
      homework: { done: homework.get(row.userId)?.done ?? 0, total: homework.get(row.userId)?.total ?? 0 },
    })).sort(byName);
  }

  /** Un alumno del grupo, o 404 (del profe se ha comprobado ya que el grupo es suyo). */
  function requireMember(groupId, userId) {
    const member = members(groupId).find((m) => m.userId === userId);
    if (!member) throw errors.notFound('Ese alumno no está en esta clase.');
    return member;
  }

  function parseAlias(value) {
    if (value === null || value === undefined) return null;
    const alias = v.string(cleanText(v.string(value, 'nombre en clase', { field: 'alias' })), 'nombre en clase', { field: 'alias', max: GROUPS.aliasMax });
    if (nameHasProfanity(alias)) throw errors.validation('Ese nombre no vale. Prueba con otro.', { field: 'alias' });
    return alias || null;
  }

  /** «Nombre en clase» (null o vacío lo quita). Solo lo ve el profe. */
  function setAlias(teacherId, groupId, userId, value) {
    const alias = parseAlias(value);
    requireOwned(teacherId, groupId);
    if (!sql.setAlias.run(alias, groupId, userId).changes) throw errors.notFound('Ese alumno no está en esta clase.');
    return requireMember(groupId, userId);
  }

  function removeMember(teacherId, groupId, userId) {
    requireOwned(teacherId, groupId);
    ctx.tx(() => {
      if (!sql.removeMember.run(groupId, userId).changes) throw errors.notFound('Ese alumno no está en esta clase.');
      ctx.services.assignments?.leave(groupId, userId);
    });
    classmatesGone(groupId);
    keepPrizes([userId]);
    if (clanOn(groupId)) clanGone(groupId, [userId]);
    ctx.services.royaleLinea?.leftClass(groupId, userId);
    ctx.services.gamesMenu?.classesChanged([userId]);
  }

  // ───────────────────────── visto bueno (docs/CRUCIGRAMAS.md §12.1) ─────────────────────────
  // Quien entra con el código está en la clase para todo, menos para escribir y recibir mensajes con sus palabras: eso, cuando el profe lo
  // reconoce. Va en su fila de la clase, así que salir y volver a entrar lo pierde.

  /** Alguien ha dejado de compartir clase: los mensajes sin abrir que solo valen entre compañeros se retiran. */
  const classmatesGone = (groupId) => { ctx.services.crosswordMessages?.takeBackApart(); ctx.services.tableRooms?.groupChanged(groupId); };
  const messagesOn = () => ctx.services.control.isMessagesOn();
  /** ¿Sirve de algo el visto bueno en esa clase? Para los mensajes secretos, para el chat del clan, o para los dos. */
  const okNeeded = (groupId) => messagesOn() || clanOn(groupId);

  /**
   * Da el visto bueno a esos alumnos. Se mandan los que el profe ha visto en su lista, nunca «todos»: si alguien entra mientras lo piensa, no se
   * cuela. A quien ya no esté se le pasa por alto. @returns {{ approved: number[], waiting: number }} los nuevos, y cuántos quedan sin él
   */
  function approve(teacherId, groupId, input) {
    const ids = [...new Set(v.array(input, 'alumnos', { field: 'userIds', min: 1, max: GROUPS.maxMembers, of: (id) => v.id(id, 'alumno', { field: 'userIds' }) }))];
    const { name } = requireOwned(teacherId, groupId);
    const approved = ctx.tx(() => ids.filter((id) => sql.approve.run(ctx.now(), groupId, id).changes));
    if (okNeeded(groupId)) for (const id of approved) ctx.gateway.sendToUser(id, { t: 'class_approved', groupId, groupName: name, ...(clanOn(groupId) && { clan: true }), ...(!messagesOn() && { messages: false }) });
    if (messagesOn() && approved.length) {
      // Sus amigos de la clase pueden tener abierta la pantalla de escribirles: que se ponga al día, sin ningún aviso.
      const friends = new Set(approved.flatMap((id) => ctx.services.presence.friendIds(id)));
      for (const { id } of sql.memberIds.all(groupId)) if (friends.has(id) && !approved.includes(id)) ctx.gateway.sendToUser(id, { t: 'class_friend_approved', groupId });
    }
    return { approved, waiting: sql.waiting.all(teacherId).filter((row) => row.groupId === groupId).length };
  }

  /** Quién espera el visto bueno en cada clase de ese profe, solo las que tienen a alguien: para verlo al encender los mensajes. */
  function waiting(teacherId) {
    const rows = Map.groupBy(sql.waiting.all(teacherId), (row) => row.groupId);
    return list(teacherId).filter(({ id }) => rows.has(id)).map(({ id, name, color, grade, joinOpen }) => ({
      id, name, color, grade, joinOpen, students: rows.get(id).map(({ userId, alias, joinedAt }) => {
        const { username, level, equipped } = ctx.services.users.toPublic(ctx.services.users.getById(userId));
        return { userId, username, alias, avatar: equipped.avatar, level, joinedAt: toIso(joinedAt) };
      }).sort(byName),
    }));
  }

  // ───────────────────────── entrar y salir (alumno) ─────────────────────────

  const visibleOf = (row) => ({ name: row.name, color: row.color, teacher: row.teacher, grade: row.grade });

  /**
   * Busca una clase por su código y comprueba que este jugador puede entrar (todo menos si ya está dentro).
   * Los códigos que no existen gastan el cupo de fallos de la cuenta y de la IP.
   */
  function findByCode(user, rawCode, ip) {
    const code = v.string(rawCode, 'código', { field: 'code', max: 40 }).toUpperCase().replace(/[\s-]+/g, '');
    if (code.length !== GROUPS.codeLength) throw errors.validation(`El código de clase tiene ${GROUPS.codeLength} letras o números.`, { field: 'code' });
    const keys = [['group-code-user', user.id, JOIN_LIMITS.user], ['group-code-ip', ip, JOIN_LIMITS.ip]];
    for (const [bucket, key, rule] of keys) {
      const { allowed, retryAfterMs } = ctx.limiter.peek(bucket, key, rule);
      if (!allowed) throw errors.rateLimited(TOO_MANY_CODES, { retryAfterSeconds: Math.ceil(retryAfterMs / 1000) });
    }
    const row = sql.byCode.get({ code, userId: user.id });
    if (!row) {
      for (const [bucket, key, rule] of keys) ctx.limiter.hit(bucket, key, rule);
      throw errors.notFound('Ese código no es de ninguna clase. Míralo bien y prueba otra vez.');
    }
    if (row.isMember) return row;
    if (user.isTeacher) throw conflict('teacher_account', 'Las cuentas de profe no se unen a clases.');
    if (!row.joinOpen) throw errors.locked('Tu profe ha cerrado la entrada a esta clase. Pídele que la abra.', { reason: 'join_closed' });
    if (row.memberCount >= GROUPS.maxMembers) throw conflict('group_full', 'Esta clase está completa. Díselo a tu profe.', { max: GROUPS.maxMembers });
    if (sql.ofStudent.all(user.id).length >= GROUPS.maxPerStudent) {
      throw conflict('too_many_groups', `Ya estás en ${GROUPS.maxPerStudent} clases, que es el máximo. Sal de alguna para entrar en esta.`, { max: GROUPS.maxPerStudent });
    }
    return row;
  }

  /** Lo que ve el alumno ANTES de confirmar. */
  function previewJoin(user, code, ip) {
    const row = findByCode(user, code, ip);
    return { group: visibleOf(row), alreadyMember: Boolean(row.isMember) };
  }

  function enter(groupId, userId, now) {
    sql.addMember.run(groupId, userId, now, gameDay(now));
    ctx.services.assignments?.enroll(groupId, userId);      // los deberes nuevos que sigan en plazo (docs/DEBERES.md §5)
  }

  /** Mete en la clase las cuentas que el profe acaba de crear (adults/newAccounts.js), con su «nombre en clase». Dentro de una transacción. */
  function addNew(teacherId, groupId, students) {
    requireOwned(teacherId, groupId);
    const now = ctx.now();
    for (const { userId, alias } of students) {
      enter(groupId, userId, now);
      sql.setAlias.run(parseAlias(alias), groupId, userId);
    }
  }

  function join(user, code, ip) {
    const { teacherId, ...group } = ctx.tx(() => {
      const row = findByCode(user, code, ip);
      if (row.isMember) throw conflict('already_member', '¡Ya estás en esta clase!');
      const now = ctx.now();
      enter(row.id, user.id, now);
      return { teacherId: row.teacherId, id: row.id, ...visibleOf(row), joinedAt: toIso(now), waiting: okNeeded(row.id) };
    });
    if (group.waiting) ctx.gateway.sendToUser(teacherId, { t: 'class_waiting', groupId: group.id });
    ctx.services.gamesMenu?.classesChanged([user.id]);
    return group;
  }

  /** Salirse. Sus intentos de deberes se conservan por si vuelve, pero el profe deja de verlos. */
  function leave(userId, groupId) {
    ctx.tx(() => {
      if (!sql.removeMember.run(groupId, userId).changes) throw errors.notFound('No estás en esa clase.');
      ctx.services.assignments?.leave(groupId, userId);
    });
    classmatesGone(groupId);
    keepPrizes([userId]);
    if (clanOn(groupId)) clanGone(groupId, [userId]);
    ctx.services.royaleLinea?.leftClass(groupId, userId);
    ctx.services.gamesMenu?.classesChanged([userId]);
  }

  /** `waiting`: aún no tiene el visto bueno para escribir con sus palabras. Con los mensajes y el clan apagados no se le dice nada: no hay qué esperar. */
  const ofStudent = (userId) => sql.ofStudent.all(userId).map(({ messageOkAt, ...row }) => ({ ...row, joinedAt: toIso(row.joinedAt), waiting: messageOkAt === null && okNeeded(row.id), ...(clanOn(row.id) && { clan: true }) }));

  return {
    list, create, update, renewCode, remove, requireOwned,
    members, requireMember, parseAlias, setAlias, addNew, removeMember, approve, waiting,
    memberIds,
    previewJoin, join, leave, ofStudent,
  };
}
