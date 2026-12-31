// Monedas de premio (docs/CONTROL.md §1.4): el profe da monedas a alumnos de una clase SUYA, con un motivo de una lista
// cerrada. Van fuera del tope de monedas por jugar y no dan XP ni mueven misiones o logros (no emiten eventos).
// Que la cuenta sea de profe lo comprueba la ruta en cada petición (assertTeacher).
import { CONTROL, GROUPS } from '../../shared/constants.js';
import { gameDay, toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { byName } from './groups/common.js';

const GIFTS_SHOWN = 30;      // envíos que ve el profe en cada clase
const NOTICES_MAX = 50;      // avisos por ver que viajan en GET /api/me (los demás salen al ver esos)
const REQUEST_ID = /^[\w-]{8,64}$/;

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, gateway: any, registry: any, services: any }} ctx */
export default function createTeacherGiftsService(ctx) {
  const { db } = ctx;
  const sql = {
    insert: db.prepare(`INSERT INTO teacher_gifts (teacher_id, user_id, group_id, coins, reason, request_id, day, created_at)
      VALUES (@teacherId, @userId, @groupId, @coins, @reason, @requestId, @day, @now)`),
    ofRequest: db.prepare('SELECT coins FROM teacher_gifts WHERE teacher_id = ? AND request_id = ?'),
    todayOf: db.prepare('SELECT COALESCE(SUM(coins), 0) AS n FROM teacher_gifts WHERE user_id = ? AND day = ?'),
    ofGroup: db.prepare(`SELECT MIN(id) AS id, teacher_id AS teacherId, request_id AS requestId, coins, reason, day, MIN(created_at) AS createdAt, COUNT(*) AS count
      FROM teacher_gifts WHERE group_id = ? GROUP BY teacher_id, request_id ORDER BY id DESC LIMIT ${GIFTS_SHOWN}`),
    // Solo quienes siguen en la clase: al salir, el profe deja de ver sus datos.
    students: db.prepare(`SELECT u.id AS userId, u.username, m.alias FROM teacher_gifts g
      JOIN class_group_members m ON m.group_id = g.group_id AND m.user_id = g.user_id JOIN users u ON u.id = g.user_id
      WHERE g.group_id = @groupId AND g.teacher_id = @teacherId AND g.request_id = @requestId`),
    unseen: db.prepare(`SELECT id, coins, reason FROM teacher_gifts WHERE user_id = ? AND seen = 0 ORDER BY id LIMIT ${NOTICES_MAX}`),
    markSeen: db.prepare('UPDATE teacher_gifts SET seen = 1 WHERE id = ? AND user_id = ? AND seen = 0'),
  };

  /** Lo común a cualquier premio de clase (monedas o ayudas): para quién, por qué y el identificador del envío. */
  function parseCommon(input) {
    const body = v.object(input);
    const requestId = v.string(body.requestId, 'identificador del envío', { field: 'requestId', min: 1, max: 64 });
    if (!REQUEST_ID.test(requestId)) throw errors.validation('El identificador del envío no es válido.', { field: 'requestId' });
    return {
      groupId: v.id(body.groupId, 'clase', { field: 'groupId' }),
      userIds: body.userIds === 'all' ? 'all'
        : v.array(body.userIds, 'alumnos', { field: 'userIds', min: 1, max: GROUPS.maxMembers, unique: true, of: (id, name) => v.id(id, name, { field: 'userIds' }) }),
      reason: v.oneOf(body.reason, 'motivo', CONTROL.giftReasons.map((reason) => reason.id), { field: 'reason' }),
      requestId,
    };
  }
  const parseGift = (input) => ({ ...parseCommon(input), coins: v.int(input.coins, 'monedas', { field: 'coins', min: CONTROL.giftMin, max: CONTROL.giftMax }) });

  /** A quién va el premio: todos tienen que estar en la clase ahora mismo. */
  function receiversOf(groupId, userIds) {
    const members = ctx.services.groups.memberIds(groupId);
    if (userIds === 'all') {
      if (!members.length) throw errors.conflict('Todavía no hay ningún alumno en esta clase.', { reason: 'no_students' });
      return members;
    }
    const missing = userIds.filter((id) => !members.includes(id));
    if (missing.length) throw errors.validation('Alguno de los alumnos ya no está en esta clase. Vuelve a elegirlos.', { field: 'userIds', reason: 'not_in_group', userIds: missing });
    return userIds;
  }

  function assertDailyCap(userIds, coins, day) {
    const over = userIds.filter((id) => sql.todayOf.get(id, day).n + coins > CONTROL.giftPerStudentPerDay);
    if (!over.length) return;
    const who = over.length === 1 ? '1 alumno pasaría' : `${over.length} alumnos pasarían`;
    throw errors.conflict(`No se han dado monedas a nadie: ${who} de ${CONTROL.giftPerStudentPerDay} monedas de premio en un día.`,
      { reason: 'gift_limit', userIds: over, max: CONTROL.giftPerStudentPerDay });
  }

  /**
   * Da las monedas a todos los elegidos o a ninguno. Repetir un envío con el mismo `requestId` (doble clic, reintento) no
   * paga otra vez: devuelve lo que se dio la primera.
   * @param {number} teacherId
   * @param {{ groupId: number, userIds: number[]|'all', coins: number, reason: string, requestId: string }} input
   * @returns {{ given: number, coins: number, total: number }} alumnos, monedas a cada uno y suma
   */
  function send(teacherId, input) {
    const gift = parseGift(input);
    const sent = [];
    const result = ctx.tx(() => {
      const before = sql.ofRequest.all(teacherId, gift.requestId);
      if (before.length) return { given: before.length, coins: before[0].coins, total: before.length * before[0].coins };
      ctx.services.groups.requireOwned(teacherId, gift.groupId);
      const receivers = receiversOf(gift.groupId, gift.userIds);
      const now = ctx.now();
      const day = gameDay(now);
      assertDailyCap(receivers, gift.coins, day);
      for (const userId of receivers) {
        const { lastInsertRowid } = sql.insert.run({ teacherId, userId, groupId: gift.groupId, coins: gift.coins, reason: gift.reason, requestId: gift.requestId, day, now });
        ctx.services.wallet.addCoins(userId, gift.coins, `gift:${gift.reason}`);
        ctx.services.emotes?.earned(userId, 'ayudar');      // solo si el motivo es ese (docs/EMOTES.md §2)
        sent.push({ userId, id: Number(lastInsertRowid) });
      }
      return { given: receivers.length, coins: gift.coins, total: receivers.length * gift.coins };
    });
    // Fuera de la transacción: solo se avisa de lo que ya está guardado.
    for (const { userId, id } of sent) ctx.gateway.sendToUser(userId, { t: 'gift_new', id, coins: gift.coins, reason: gift.reason });
    return result;
  }

  /** Últimos envíos de una clase del profe, del más nuevo al más antiguo. `count` = a cuántos se dio; `students`, los que siguen en la clase. */
  function list(teacherId, groupId) {
    ctx.services.groups.requireOwned(teacherId, groupId);
    return sql.ofGroup.all(groupId).map((row) => ({
      id: row.id, coins: row.coins, reason: row.reason, day: row.day, createdAt: toIso(row.createdAt), count: row.count,
      students: sql.students.all({ groupId, teacherId: row.teacherId, requestId: row.requestId }).sort(byName),
    }));
  }

  /** El alumno ya ha visto esos avisos: no vuelven a salir en ningún dispositivo. Los que no sean suyos se ignoran. */
  function markSeen(userId, ids) {
    ctx.tx(() => { for (const id of ids) sql.markSeen.run(id, userId); });
    return { ok: true };
  }

  function init() {
    ctx.registry.addMeNotice('gifts', (user) => sql.unseen.all(user.id));
  }

  return { send, list, markSeen, init, parseCommon, receiversOf, NOTICES_MAX };
}
