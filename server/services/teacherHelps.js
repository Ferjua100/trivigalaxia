// Ayudas de crucigramas de premio (docs/CONTROL.md §1.4 bis): el profe da de 1 a 5 de una clase de ayuda (Linterna, Llave, Escoba o
// Susurro) a alumnos de una clase SUYA. Las mismas reglas que las monedas (services/teacherGifts.js): motivo de una lista cerrada,
// todos o ninguno, y repetir un envío no da dos veces. El tope del día es propio y las ayudas las guarda services/crosswordHelps.js.
import { CONTROL } from '../../shared/constants.js';
import { HELP_IDS } from '../../shared/crosswords.js';
import { gameDay, toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { byName } from './groups/common.js';

const GIFTS_SHOWN = 30;      // envíos que ve el profe en cada clase
const NOTICES_MAX = 50;      // avisos por ver que viajan en GET /api/me

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, gateway: any, registry: any, services: any }} ctx */
export default function createTeacherHelpsService(ctx) {
  const { db } = ctx;
  const sql = {
    insert: db.prepare(`INSERT INTO teacher_help_gifts (teacher_id, user_id, group_id, help, amount, reason, request_id, day, created_at)
      VALUES (@teacherId, @userId, @groupId, @help, @amount, @reason, @requestId, @day, @now)`),
    ofRequest: db.prepare('SELECT help, amount FROM teacher_help_gifts WHERE teacher_id = ? AND request_id = ?'),
    todayOf: db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM teacher_help_gifts WHERE user_id = ? AND day = ?'),
    ofGroup: db.prepare(`SELECT MIN(id) AS id, teacher_id AS teacherId, request_id AS requestId, help, amount, reason, day, MIN(created_at) AS createdAt, COUNT(*) AS count
      FROM teacher_help_gifts WHERE group_id = ? GROUP BY teacher_id, request_id ORDER BY id DESC LIMIT ${GIFTS_SHOWN}`),
    // Solo quienes siguen en la clase: al salir, el profe deja de ver sus datos.
    students: db.prepare(`SELECT u.id AS userId, u.username, m.alias FROM teacher_help_gifts g
      JOIN class_group_members m ON m.group_id = g.group_id AND m.user_id = g.user_id JOIN users u ON u.id = g.user_id
      WHERE g.group_id = @groupId AND g.teacher_id = @teacherId AND g.request_id = @requestId`),
    unseen: db.prepare(`SELECT id, help, amount, reason FROM teacher_help_gifts WHERE user_id = ? AND seen = 0 ORDER BY id LIMIT ${NOTICES_MAX}`),
    markSeen: db.prepare('UPDATE teacher_help_gifts SET seen = 1 WHERE id = ? AND user_id = ? AND seen = 0'),
  };

  function assertDailyCap(userIds, amount, day) {
    const max = CONTROL.helpPerStudentPerDay;
    const over = userIds.filter((id) => sql.todayOf.get(id, day).n + amount > max);
    if (!over.length) return;
    const who = over.length === 1 ? '1 alumno pasaría' : `${over.length} alumnos pasarían`;
    throw errors.conflict(`No se han dado ayudas a nadie: ${who} de ${max} ayudas de premio en un día.`, { reason: 'gift_limit', userIds: over, max });
  }

  /**
   * @param {number} teacherId
   * @param {{ groupId: number, userIds: number[]|'all', help: string, amount: number, reason: string, requestId: string }} input
   * @returns {{ given: number, help: string, amount: number, total: number }} alumnos, ayudas a cada uno y suma
   */
  function send(teacherId, input) {
    const { crosswords, crosswordHelps, groups, teacherGifts } = ctx.services;
    const gift = {
      ...teacherGifts.parseCommon(input),
      help: v.oneOf(input.help, 'ayuda', HELP_IDS, { field: 'help' }),
      amount: v.int(input.amount, 'cuántas', { field: 'amount', min: CONTROL.helpMin, max: CONTROL.helpMax }),
    };
    const sent = [];
    const result = ctx.tx(() => {
      const before = sql.ofRequest.all(teacherId, gift.requestId);
      if (before.length) return { given: before.length, help: before[0].help, amount: before[0].amount, total: before.length * before[0].amount };
      groups.requireOwned(teacherId, gift.groupId);
      crosswords.assertOn();                       // apagados o sin contenido, nadie podría usarlas
      const receivers = teacherGifts.receiversOf(gift.groupId, gift.userIds);
      const now = ctx.now(), day = gameDay(now);
      assertDailyCap(receivers, gift.amount, day);
      for (const userId of receivers) {
        const id = Number(sql.insert.run({ teacherId, userId, groupId: gift.groupId, help: gift.help, amount: gift.amount, reason: gift.reason, requestId: gift.requestId, day, now }).lastInsertRowid);
        crosswordHelps.grant(userId, 'teacher', id, { [gift.help]: gift.amount });
        ctx.services.emotes?.earned(userId, 'ayudar');
        sent.push({ userId, id });
      }
      return { given: receivers.length, help: gift.help, amount: gift.amount, total: receivers.length * gift.amount };
    });
    // Fuera de la transacción: solo se avisa de lo que ya está guardado. Con su propio nombre: una pestaña anterior no lo entiende y lo deja pasar.
    for (const { userId, id } of sent) ctx.gateway.sendToUser(userId, { t: 'help_gift_new', id, help: gift.help, amount: gift.amount, reason: gift.reason });
    return result;
  }

  /** Últimos envíos de ayudas a una clase del profe, como los de monedas. */
  function list(teacherId, groupId) {
    ctx.services.groups.requireOwned(teacherId, groupId);
    return sql.ofGroup.all(groupId).map((row) => ({
      id: row.id, help: row.help, amount: row.amount, reason: row.reason, day: row.day, createdAt: toIso(row.createdAt), count: row.count,
      students: sql.students.all({ groupId, teacherId: row.teacherId, requestId: row.requestId }).sort(byName),
    }));
  }

  /** El alumno ya ha visto esos avisos. Los que no sean suyos se ignoran. */
  function markSeen(userId, ids) {
    ctx.tx(() => { for (const id of ids) sql.markSeen.run(id, userId); });
  }

  function init() {
    ctx.registry.addMeNotice('helpGifts', (user) => sql.unseen.all(user.id));
  }

  return { send, list, markSeen, init };
}
