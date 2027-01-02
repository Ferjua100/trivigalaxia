// Los mensajes secretos que ve el profe (docs/CRUCIGRAMAS.md §12.4): «Mis clases» → la clase → «Mensajes». Escribirlos y enviarlos está en
// services/crosswordMessages.js.
//
// Permisos: que la cuenta sea de profe lo comprueba la ruta; que la clase sea suya, requireOwned() en cada función (si no, 404). De una
// clase se ven los mensajes que se escribieron cuando los dos estaban en ella (crossword_message_groups), mientras quede en ella alguno
// de los dos o esté sin ver: así nadie borra el rastro saliéndose. Lo de otras clases no existe para él: 404, nunca «no es tuyo».
// Una petición de ayuda escrita a alguien de fuera de la clase también le llega (both = 0), sin decirle a quién se la escribía.
//
// «Ya lo he visto» vale para todas las clases de ese profe, y no para las de otro: cada tutor tiene que haberlo visto.
import { toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { byName } from './groups/common.js';
import { MESSAGE_RULES } from './crosswordMessages.js';

const PAGE = 50;
/** Por qué lo paró el filtro, dicho para el profe. */
const LABELS = Object.freeze({
  help: 'Puede que pida ayuda', rude: 'Palabrota', hurtful: 'Puede hacer daño', comfort: 'Repite un insulto para consolar o pedir perdón', threat: 'Amenaza',
  unsafe: 'Cita, foto, secreto u otra cosa peligrosa', personal: 'Datos personales',
});

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, gateway: any, registry: any, services: any }} ctx */
export default function createMessageReviewsService(ctx) {
  const { db } = ctx;
  const PENDING = "(l.reviewed_at IS NULL AND (m.reported_at IS NOT NULL OR COALESCE(m.reason, '') = 'help'))";
  const VISIBLE = `crossword_message_groups l JOIN crossword_messages m ON m.id = l.message_id
    AND (${PENDING} OR EXISTS (SELECT 1 FROM class_group_members c WHERE c.group_id = l.group_id AND c.user_id IN (m.from_user, m.to_user)))`;
  // ¿Es un aviso que el profe de alguna otra clase aún no ha visto? Va con las clases de ese mensaje, no con las de quien mira.
  const OTHERS = `EXISTS (SELECT 1 FROM crossword_message_groups o JOIN class_groups og ON og.id = o.group_id JOIN users ot ON ot.id = og.teacher_id AND ot.is_teacher = 1
    WHERE o.message_id = m.id AND o.reviewed_at IS NULL AND (m.reported_at IS NOT NULL OR COALESCE(m.reason, '') = 'help')
      AND og.teacher_id <> (SELECT teacher_id FROM class_groups WHERE id = l.group_id))`;
  const COLUMNS = `m.id, m.from_user AS "from", CASE WHEN l.both THEN m.to_user END AS "to", m.status, m.own, m.text, m.reason, m.level, m.held, m.solved_at AS solvedAt, m.reported_at AS reportedAt,
    ${PENDING} AS pending, ${OTHERS} AS others, m.created_at AS createdAt`;
  const sql = {
    alerts: db.prepare(`SELECT ${COLUMNS} FROM ${VISIBLE} WHERE l.group_id = ? AND ${PENDING}
      ORDER BY CASE WHEN m.level = 'alta' THEN 0 WHEN m.reason = 'help' THEN 1 ELSE 2 END, m.id DESC`),
    pairs: db.prepare(`SELECT MIN(m.from_user, m.to_user) AS a, MAX(m.from_user, m.to_user) AS b, SUM(m.status = 'sent') AS sent, SUM(m.status = 'stopped') AS stopped,
        COUNT(m.reported_at) AS reports, SUM(${PENDING}) AS pending, MAX(m.created_at) AS lastAt
      FROM ${VISIBLE} WHERE l.group_id = ? AND l.both GROUP BY 1, 2 ORDER BY pending DESC, lastAt DESC`),
    talk: db.prepare(`SELECT ${COLUMNS} FROM ${VISIBLE} WHERE l.group_id = @groupId AND l.both AND m.from_user IN (@a, @b) AND m.to_user IN (@a, @b) AND m.id < @before
      ORDER BY m.id DESC LIMIT ${PAGE + 1}`),
    get: db.prepare(`SELECT ${COLUMNS} FROM ${VISIBLE} WHERE l.group_id = ? AND m.id = ?`),
    members: db.prepare('SELECT user_id AS userId, alias, joined_at AS joinedAt FROM class_group_members WHERE group_id = ?'),
    stops: db.prepare('SELECT user_id FROM crossword_message_stops WHERE group_id = ?').pluck(),
    wrote: db.prepare(`SELECT 1 FROM crossword_message_groups l JOIN crossword_messages m ON m.id = l.message_id
      WHERE l.group_id = @groupId AND (m.from_user = @userId OR (l.both AND m.to_user = @userId)) LIMIT 1`),
    review: db.prepare(`UPDATE crossword_message_groups SET reviewed_at = @now WHERE message_id = @id AND reviewed_at IS NULL
      AND group_id IN (SELECT id FROM class_groups WHERE teacher_id = @teacherId)`),
    allSeen: db.prepare(`UPDATE crossword_messages SET reviewed_at = @now WHERE id = @id
      AND NOT EXISTS (SELECT 1 FROM crossword_message_groups WHERE message_id = @id AND reviewed_at IS NULL)`),
    remove: db.prepare('DELETE FROM crossword_messages WHERE id = ? RETURNING from_user AS "from", to_user AS "to", reported_at AS reportedAt'),
    unlink: db.prepare('DELETE FROM crossword_message_groups WHERE message_id = ? AND group_id IN (SELECT id FROM class_groups WHERE teacher_id = ?)'),
    pairOf: db.prepare('SELECT from_user AS "from", to_user AS "to" FROM crossword_messages WHERE id = ?'),
    waiting: db.prepare(`SELECT g.id, COUNT(*) AS n FROM class_groups g JOIN class_group_members c ON c.group_id = g.id AND c.message_ok_at IS NULL WHERE g.teacher_id = ? GROUP BY g.id`),
    stop: db.prepare('INSERT OR IGNORE INTO crossword_message_stops (user_id, group_id, created_at) VALUES (?, ?, ?)'),
    resume: db.prepare('DELETE FROM crossword_message_stops WHERE user_id = ? AND group_id = ?'),
    alertsByGroup: db.prepare(`SELECT g.id, COUNT(*) AS n, SUM(COALESCE(m.reason, '') = 'help') AS help FROM class_groups g CROSS JOIN ${VISIBLE} WHERE l.group_id = g.id AND g.teacher_id = ? AND ${PENDING} GROUP BY g.id`),
    alertsOf: db.prepare(`SELECT COUNT(DISTINCT m.id) AS n, COUNT(DISTINCT CASE WHEN m.reason = 'help' THEN m.id END) AS help
      FROM class_groups g CROSS JOIN ${VISIBLE} WHERE l.group_id = g.id AND g.teacher_id = ? AND ${PENDING}`),
  };
  const users = () => ctx.services.users;

  /** La clase, si es suya. De paso se borra lo de hace más de 60 días: un profe no llega a ver nada que ya no debería estar. */
  function open(teacherId, groupId) {
    const group = ctx.services.groups.requireOwned(teacherId, groupId);
    ctx.services.crosswordMessages.purge();
    return group;
  }

  const toMessage = (row) => ({
    id: row.id, from: row.from, to: row.to, status: row.status, own: Boolean(row.own), text: row.text, kind: row.reason, label: row.reason && (LABELS[row.reason] ?? 'No se ha dejado enviar'),
    urgent: row.level === 'alta', reported: row.reportedAt !== null, pending: Boolean(row.pending), others: Boolean(row.others), solved: row.solvedAt !== null, held: row.held, createdAt: toIso(row.createdAt),
  });

  /** Los alumnos de la clase y, aunque ya no estén en ella, los que tienen los mensajes parados (para poder quitárselo) y los de `others`. */
  function people(groupId, others, only = null) {
    const members = new Map(sql.members.all(groupId).map((row) => [row.userId, row])), stops = new Set(sql.stops.all(groupId));
    const ids = only ?? new Set([...members.keys(), ...stops, ...others]);
    return [...ids].map((id) => {
      const user = users().getById(id), member = members.get(id);
      if (!user) return null;
      const { username, level, equipped } = users().toPublic(user);
      return { userId: id, username, alias: member?.alias ?? null, avatar: equipped.avatar, frame: equipped.frame, level, inClass: Boolean(member), joinedAt: toIso(member?.joinedAt ?? null), stopped: stops.has(id) };
    }).filter(Boolean).sort(byName);
  }

  /** GET /api/groups/:id/messages: lo que está sin ver, y las parejas que se han escrito. */
  function overview(teacherId, groupId) {
    open(teacherId, groupId);
    const alerts = sql.alerts.all(groupId), pairs = sql.pairs.all(groupId);
    return {
      on: ctx.services.control.isMessagesOn(), keepDays: MESSAGE_RULES.keepDays, pending: alerts.length, people: people(groupId, [...pairs.flatMap((pair) => [pair.a, pair.b]), ...alerts.flatMap((row) => [row.from, row.to ?? row.from])]),
      alerts: alerts.map(toMessage), pairs: pairs.map((pair) => ({ ...pair, lastAt: toIso(pair.lastAt) })),
    };
  }

  /** La conversación de dos alumnos, de lo más antiguo a lo más nuevo. `before`: solo lo anterior a ese mensaje. */
  function conversation(teacherId, groupId, a, b, before) {
    open(teacherId, groupId);
    const rows = a === b ? [] : sql.talk.all({ groupId, a, b, before: before ?? Number.MAX_SAFE_INTEGER });
    if (!rows.length && !before) throw errors.notFound('No hay mensajes entre esos dos alumnos.');
    return { people: people(groupId, [], new Set([a, b])), more: rows.length > PAGE, messages: rows.slice(0, PAGE).reverse().map(toMessage) };
  }

  function requireMessage(teacherId, groupId, messageId) {
    open(teacherId, groupId);
    const row = sql.get.get(groupId, messageId);
    if (!row) throw errors.notFound('Ese mensaje ya no está.');
    return row;
  }

  /** «Ya lo he visto». Si era una queja y ya la han visto todos los profes que la tenían, lo que le mande vuelve a llegarle a esa persona. */
  function review(teacherId, groupId, messageId) {
    return ctx.tx(() => {
      const row = requireMessage(teacherId, groupId, messageId), now = ctx.now();
      if (row.pending) {
        sql.review.run({ now, id: messageId, teacherId });
        const { from, to } = sql.pairOf.get(messageId);
        if (sql.allSeen.run({ now, id: messageId }).changes && row.reportedAt !== null) ctx.services.crosswordMessages.reportSeen(from, to);
      }
      return { message: toMessage({ ...row, pending: 0 }), pending: sql.alerts.all(groupId).length };
    });
  }

  /**
   * Lo borra del todo: con él se van su envío y la jugada (disparador de la migración 530). Si llevaba una queja, cuenta como vista.
   * Si es un aviso que otro profe todavía no ha visto (`others`), solo sale de las clases de quien lo borra: el otro lo sigue teniendo, la queja
   * sigue en pie y quien lo mandó no nota nada.
   */
  function remove(teacherId, groupId, messageId) {
    return ctx.tx(() => {
      const { others } = requireMessage(teacherId, groupId, messageId);
      if (others) sql.unlink.run(messageId, teacherId);
      else {
        const gone = sql.remove.get(messageId);
        if (gone.reportedAt !== null) ctx.services.crosswordMessages.reportSeen(gone.from, gone.to);
      }
      return { deleted: true, others: Boolean(others), pending: sql.alerts.all(groupId).length };
    });
  }

  /**
   * Para, o deja otra vez, todos los mensajes de un alumno de la clase, o de quien haya escrito en ella aunque se haya salido. Al
   * pararlos, los que nadie ha abierto todavía dejan de estar en las bandejas; dejarle otra vez no los devuelve.
   */
  function setStopped(teacherId, groupId, userId, stopped) {
    return ctx.tx(() => {
      open(teacherId, groupId);
      const known = sql.members.all(groupId).some((member) => member.userId === userId) || sql.stops.all(groupId).includes(userId) || sql.wrote.get({ groupId, userId });
      if (!known) throw errors.notFound('Ese alumno no está en la clase.');
      if (stopped) { sql.stop.run(userId, groupId, ctx.now()); ctx.services.crosswordMessages.withhold(userId, null, 'stop'); } else sql.resume.run(userId, groupId);
      return { userId, stopped };
    });
  }

  /** Alumnos sin el visto bueno, por clase: { id, n }. Solo donde sirve de algo: con los mensajes encendidos, o en las clases con clan (docs/CLAN.md §3.1). En las demás no hay prisa. */
  const waitingByGroup = (teacherId) => sql.waiting.all(teacherId).filter(({ id }) => ctx.services.control.isMessagesOn() || ctx.services.clanAccess?.isOn(id));
  /**
   * Avisos de cada clase del profe: { [groupId]: { n, help, waiting } }, solo las que tienen alguno. `n`: mensajes sin ver; `help`, cuántos son
   * peticiones de ayuda; `waiting`, alumnos que esperan su visto bueno; `clan`, solo si hay algo: lo que espera en el chat del clan.
   */
  function alertsByGroup(teacherId) {
    const out = Object.fromEntries(sql.alertsByGroup.all(teacherId).map(({ id, n, help }) => [id, { n, help, waiting: 0 }]));
    for (const { id, n } of waitingByGroup(teacherId)) out[id] = { n: 0, help: 0, ...out[id], waiting: n };
    for (const { groupId, n } of clanAlerts(teacherId)) out[groupId] = { n: 0, help: 0, waiting: 0, ...out[groupId], clan: n };
    return out;
  }

  const clanAlerts = (teacherId) => ctx.services.clanChat?.alertsFor(teacherId) ?? [];
  /** En Inicio, todo junto: `n` suma lo del chat del clan (docs/CLAN.md §14). `unseen`, solo si hay: clases cuyo chat lleva días sin mirar. */
  function notice(user) {
    if (!user.isTeacher) return { n: 0, help: 0, waiting: 0 };
    const own = sql.alertsOf.get(user.id), unseen = ctx.services.clanChat?.unseenFor(user.id) ?? [];
    return {
      ...own, n: own.n + clanAlerts(user.id).reduce((sum, { n }) => sum + n, 0), waiting: waitingByGroup(user.id).reduce((sum, { n }) => sum + n, 0), ...(unseen.length && { unseen }),
    };
  }
  ctx.registry.addMeNotice('messageAlerts', notice);

  return { overview, conversation, review, remove, setStopped, alertsByGroup };
}
