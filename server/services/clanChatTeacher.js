// El chat del clan, lado del profe (docs/CLAN.md §12 a §14): leerlo todo, lo que necesita su atención, decidir, escribir, y quién puede escribir.
// Que la cuenta sea de profe y la clase suya lo comprueba la ruta (routes/clanTeacherChat.js).
//
// No hay cuentas por alumno: ni cuántos mensajes manda, ni cuándo entra. Y los avisos van sin nombres ni texto.
import { CLAN } from '../../shared/clan.js';
import { gameDay, msUntilNextGameDay } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { courseDays, spainMs } from './clanHours.js';
import { byName } from './groups/common.js';

const RULES = CLAN.chat, DAY_MS = 86_400_000, LOOK_SHOWN = 5;
/** Lo que espera al profe en un mensaje: pide ayuda, amenaza, o tiene una queja sin ver. */
const ATTENTION = `((m.status = 'stopped' AND m.reason IN ('help', 'threat') AND m.reviewed_at IS NULL) OR EXISTS (SELECT 1 FROM clan_reports r WHERE r.message_id = m.id AND r.reviewed_at IS NULL))`;

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx */
export default function createClanChatTeacherService(ctx) {
  const { db } = ctx;
  const REPORTS = '(SELECT COUNT(*) FROM clan_reports r WHERE r.message_id = m.id) AS reports';
  const sql = {
    page: db.prepare(`SELECT m.*, ${REPORTS} FROM clan_messages m WHERE m.group_id = ? AND m.id < ? AND m.created_at >= ? ORDER BY m.id DESC LIMIT ${RULES.page + 1}`),
    get: db.prepare(`SELECT m.*, ${REPORTS} FROM clan_messages m WHERE m.id = ? AND m.group_id = ?`),
    attention: db.prepare(`SELECT m.*, ${REPORTS} FROM clan_messages m WHERE m.group_id = ? AND ${ATTENTION} ORDER BY m.id DESC LIMIT 100`),
    count: db.prepare(`SELECT COUNT(*) FROM clan_messages m WHERE m.group_id = ? AND ${ATTENTION}`).pluck(),
    before: db.prepare(`SELECT m.*, ${REPORTS} FROM clan_messages m WHERE m.group_id = ? AND m.id < ? AND m.status <> 'stopped' ORDER BY m.id DESC LIMIT 1`),
    look: db.prepare(`SELECT m.*, ${REPORTS} FROM clan_messages m JOIN clan_chat k ON k.group_id = m.group_id WHERE m.group_id = ? AND m.look = 1 AND m.status = 'sent' AND m.reviewed_at IS NULL AND m.id > k.looked_id ORDER BY m.id DESC LIMIT ${LOOK_SHOWN}`),
    setLooked: db.prepare('UPDATE clan_chat SET looked_id = MAX(looked_id, ?) WHERE group_id = ?'),
    decide: db.prepare('UPDATE clan_messages SET status = @status, reviewed_at = @now, removed_at = @removedAt WHERE id = @id'),
    reporters: db.prepare('SELECT user_id FROM clan_reports WHERE message_id = ? AND reviewed_at IS NULL').pluck(),
    settle: db.prepare('UPDATE clan_reports SET reviewed_at = ? WHERE message_id = ? AND reviewed_at IS NULL'),
    erase: db.prepare('DELETE FROM clan_messages WHERE id = ?'),
    // quién de la clase ha quitado a quién de la clase
    quits: db.prepare(`SELECT q.other_id AS author, q.user_id AS by FROM crossword_message_quiet q JOIN class_group_members a ON a.group_id = @groupId AND a.user_id = q.other_id JOIN class_group_members b ON b.group_id = @groupId AND b.user_id = q.user_id
      UNION SELECT m.user_id, r.user_id FROM clan_reports r JOIN clan_messages m ON m.id = r.message_id AND m.group_id = @groupId WHERE r.reviewed_at IS NULL`),
    quitsSeen: db.prepare('SELECT quits_seen FROM clan_limits WHERE group_id = ? AND user_id = ?').pluck(),
    setQuits: db.prepare('INSERT INTO clan_limits (group_id, user_id, quits_seen) VALUES (?, ?, ?) ON CONFLICT (group_id, user_id) DO UPDATE SET quits_seen = excluded.quits_seen'),
    setLimits: db.prepare(`INSERT INTO clan_limits (group_id, user_id, own_off, muted, muted_until) VALUES (@groupId, @userId, @ownOff, @muted, @mutedUntil)
      ON CONFLICT (group_id, user_id) DO UPDATE SET own_off = excluded.own_off, muted = excluded.muted, muted_until = excluded.muted_until`),
    members: db.prepare(`SELECT m.user_id AS userId, u.username, m.alias, u.equipped_avatar AS avatar, m.message_ok_at AS okAt, u.online_permission AS online, p.welcomed_at AS welcomedAt
      FROM class_group_members m JOIN users u ON u.id = m.user_id LEFT JOIN clan_people p ON p.group_id = m.group_id AND p.user_id = m.user_id WHERE m.group_id = ?`),
    chats: db.prepare('SELECT k.* FROM clan_chat k JOIN class_groups g ON g.id = k.group_id WHERE g.teacher_id = ?'),
  };
  const chat = () => ctx.services.clanChat, live = () => ctx.services.clanLive, access = () => ctx.services.clanAccess;

  /** Leído: todo, también lo parado, lo quitado y lo que borró quien lo escribió. */
  function toRead(row, teacher) {
    const message = chat().toMessage(row, teacher.id, teacher.id);
    return {
      ...message, status: row.status, reason: row.reason, level: row.level, look: row.look === 1, reports: row.reports, reviewed: row.reviewed_at !== null,
      text: row.kind === 'phrase' ? chat().phraseText(message.body) : row.kind === 'own' || row.kind === 'teacher' ? row.body : '',
    };
  }

  /** Personas de la clase que han sido quitadas por 3 o más, si desde «Ya lo he hablado» hay alguna más: [{ userId, n }]. Sin decir quién se quejó. */
  function quitsOf(groupId) {
    const { crosswordMessages, complaints } = ctx.services, by = new Map();
    for (const { author, by: other } of sql.quits.all({ groupId })) {
      if (!complaints.pending(author, other) && !crosswordMessages?.isQuiet(author, other)) continue;
      by.set(author, (by.get(author) ?? new Set()).add(other));
    }
    return [...by].map(([userId, who]) => ({ userId, n: who.size })).filter(({ userId, n }) => n >= RULES.quits && n > (sql.quitsSeen.get(groupId, userId) ?? 0));
  }

  const ORDER = { help: 0, threat: 1, quits: 2, report: 3 };
  /** «Necesita tu atención»: ayuda → amenazas → varias personas la han quitado → quejas. Dentro, lo más nuevo primero. */
  function attentionOf(teacher, groupId) {
    const items = sql.attention.all(groupId).map((row) => {
      const kind = row.status === 'stopped' && ['help', 'threat'].includes(row.reason) ? row.reason : 'report', before = sql.before.get(groupId, row.id);
      return { kind, urgent: kind === 'threat' || row.level === 'alta', id: row.id, userId: row.user_id, at: row.created_at, message: toRead(row, teacher), before: before ? toRead(before, teacher) : null };
    });
    for (const { userId } of quitsOf(groupId)) items.push({ kind: 'quits', urgent: false, id: null, userId, at: ctx.now(), message: null, before: null });
    return items.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || Number(b.urgent) - Number(a.urgent) || b.at - a.at);
  }

  /** GET …/clan/messages. Abrirlo cuenta como mirar (§9.1). */
  function messages(teacher, groupId, { before = null } = {}) {
    const { chat: row } = access().stateOf(groupId);
    if (!row) throw errors.conflict('Primero hay que preparar el clan.', { reason: 'clan_not_ready' });
    chat().look(groupId);
    const rows = sql.page.all(groupId, before ?? Number.MAX_SAFE_INTEGER, ctx.now() - RULES.keepMarkedDays * DAY_MS);
    return {
      messages: rows.slice(0, RULES.page).reverse().map((one) => toRead(one, teacher)), more: rows.length > RULES.page, attention: attentionOf(teacher, groupId), look: sql.look.all(groupId).map((one) => toRead(one, teacher)),
      ...(before === null && { phrases: ctx.services.clanPhrases.forUser(teacher) }),
    };
  }

  function write(teacher, groupId, input) {
    const body = v.object(input), state = chat().requireChat(groupId);
    if (!state.chatOn) throw errors.conflict('El chat de esta clase está apagado. Ábrelo para escribir.', { reason: 'chat_off' });
    const sent = chat().sayAsTeacher(teacher, state, {
      text: body.text ?? null, phrase: v.string(body.phrase, 'frase', { field: 'phrase', max: 80, default: null }), v: body.v ?? null, pin: v.boolean(body.pin, 'Fijar', { field: 'pin', default: false }),
    });
    sent.deliver();
    return { message: toRead(sql.get.get(sent.id, groupId), teacher) };
  }

  /** Ya ha visto las quejas de ese mensaje: a quien se quejó le vuelve a llegar lo nuevo de esa persona, si no queda otra sin ver. */
  function settle(row) {
    const who = sql.reporters.all(row.id);
    sql.settle.run(ctx.now(), row.id);
    for (const other of who) ctx.services.complaints.seen(row.user_id, other);
  }
  function decide(groupId, id, action) {
    const row = sql.get.get(id, groupId);
    if (!row) throw errors.notFound('Ese mensaje ya no está.');
    settle(row);
    const wasShown = row.status === 'sent' || row.status === 'hidden';
    if (action === 'erase') sql.erase.run(id);
    else sql.decide.run({ id, now: ctx.now(), status: action === 'remove' && wasShown ? 'removed' : row.status === 'hidden' ? 'sent' : row.status, removedAt: action === 'remove' && wasShown ? ctx.now() : row.removed_at });
    if (action === 'keep' || !wasShown) return null;
    ctx.services.clanCards.forget(id);
    return row;
  }
  /** POST …/clan/review: «Quitar», «Dejarlo», «Borrar del todo», «Todo bien» o «Ya lo he hablado». */
  function review(teacher, groupId, input) {
    const body = v.object(input);
    let gone = null;
    ctx.tx(() => {
      if (body.upTo !== undefined) sql.setLooked.run(v.id(body.upTo, 'mensaje', { field: 'upTo' }), groupId);
      else if (body.quits !== undefined) {
        const userId = v.id(body.quits, 'alumno', { field: 'quits' }), one = quitsOf(groupId).find((q) => q.userId === userId);
        if (one) sql.setQuits.run(groupId, userId, one.n);
      } else gone = decide(groupId, v.id(body.id, 'mensaje', { field: 'id' }), v.oneOf(body.action, 'qué hacer', ['keep', 'remove', 'erase'], { field: 'action' }));
    });
    if (gone) {
      // quien lo escribió sabe que se lo ha quitado su profe; los demás solo dejan de verlo
      live()?.send(groupId, { t: 'clan_gone', ids: [gone.id] }, { except: [gone.user_id] });
      live()?.toUser(groupId, gone.user_id, { t: 'clan_gone', ids: [gone.id], by: 'teacher' });
    }
    return messages(teacher, groupId);
  }

  // ───────────────────────── quién puede escribir ─────────────────────────

  function permit(groupId, row) {
    const { ownOff, muted, mutedUntil } = chat().limitsOf(groupId, row.userId);
    return { userId: row.userId, username: row.username, name: row.alias, avatar: row.avatar, own: !ownOff, muted, mutedUntil, waiting: row.okAt === null, welcomed: row.welcomedAt !== null, online: row.online !== 'off' };
  }
  const students = (groupId) => ({ students: sql.members.all(groupId).sort(byName).map((row) => permit(groupId, row)) });
  /** Hasta cuándo: una hora, mañana a las 8:00, o hasta que lo cambie (null). */
  const untilOf = (mute) => ({ hour: () => ctx.now() + 3_600_000, tomorrow: () => spainMs(`${gameDay(ctx.now() + msUntilNextGameDay(ctx.now()) + 3_600_000)} 08:00`), always: () => null })[mute]();

  /** { own } deja o quita «su texto»; { mute } lo pone en pausa: lee y juega igual, pero no manda nada. */
  function setStudent(groupId, userId, input) {
    const body = v.object(input), row = sql.members.all(groupId).find((one) => one.userId === userId);
    if (!row) throw errors.notFound('Ese alumno no está en la clase.');
    chat().requireChat(groupId);
    const own = v.boolean(body.own, 'Su texto', { field: 'own', default: null }), mute = v.oneOf(body.mute, 'pausa', ['hour', 'tomorrow', 'always'], { field: 'mute', default: null });
    const was = chat().limitsOf(groupId, userId), next = body.mute === undefined ? { muted: was.muted, mutedUntil: was.mutedUntil } : mute ? { muted: true, mutedUntil: untilOf(mute) } : { muted: false, mutedUntil: null };
    sql.setLimits.run({ groupId, userId, ownOff: (own === null ? was.ownOff : !own) ? 1 : 0, muted: next.muted ? 1 : 0, mutedUntil: next.mutedUntil });
    live()?.state(groupId, userId);
    return { student: permit(groupId, row) };
  }

  // ───────────────────────── avisos en Inicio y en «Mis clases» ─────────────────────────

  /** Lo que espera al profe, por clase. También con el chat apagado: una petición de ayuda no se pierde por eso. */
  const alertsFor = (teacherId) => sql.chats.all(teacherId).map(({ group_id: groupId }) => ({ groupId, n: sql.count.get(groupId) + quitsOf(groupId).length })).filter(({ n }) => n > 0);
  /** Clases con mensajes sin mirar desde hace 5 días de curso o más. `own`: escriben con su texto, así que el octavo pasa a frases. */
  function unseenFor(teacherId) {
    const holidays = chat().holidaysOf(teacherId);
    return sql.chats.all(teacherId).filter((row) => row.unseen_at !== null && access().stateOf(row.group_id).chatOn)
      .map((row) => ({ groupId: row.group_id, days: courseDays(row.unseen_at, ctx.now(), holidays), own: RULES.ownReady && row.text_mode === 'own' && row.fallback === 1 })).filter(({ days }) => days >= RULES.remindDays);
  }

  return { messages, write, review, students, setStudent, alertsFor, unseenFor };
}
