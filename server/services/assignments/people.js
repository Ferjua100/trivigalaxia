// Quién los ha hecho y lo que se hace con cada persona: más días, otra vez, no hace falta y ¡bien hecho! (docs/DEBERES.md §13.4). Parte 3.
// Aquí SÍ hay nombres: se pide solo al tocar «Ver la lista» o «Ver quiénes». Nada de esto se le dice a nadie más que a su docente.
import { ASSIGNMENTS, publicAssignment } from '../../../shared/assignments.js';
import { addDays, gameDay, isDay, toIso } from '../../lib/dates.js';
import { errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { byName, parseText, reasonError } from '../groups/common.js';

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createPeople(ctx, parts) {
  const { db } = ctx, facts = () => parts.report.facts, today = () => gameDay(ctx.now());
  const sql = {
    due: db.prepare('SELECT due_day FROM assignments WHERE id = ?').pluck(),
    setDue: db.prepare('UPDATE assignment_people SET due_day = @dueDay WHERE assignment_id = @id AND user_id = @userId'),
    // Quien ya los había acabado: tarde o a tiempo, con la fecha que ahora vale para esa persona
    finishedAt: db.prepare('SELECT finished_at FROM assignment_people WHERE assignment_id = @id AND user_id = @userId').pluck(),
    setLate: db.prepare('UPDATE assignment_people SET late = @late WHERE assignment_id = @id AND user_id = @userId'),
    setExcused: db.prepare('UPDATE assignment_people SET excused_at = @at WHERE assignment_id = @id AND user_id = @userId'),
    // «Que los haga otra vez»: lo hecho se guarda anulado. `chest` NO se toca: lo que ganó es suyo y no hay un segundo cofre
    voidWork: db.prepare('UPDATE assignment_work SET void = 1, finished_at = COALESCE(finished_at, @at) WHERE user_id = @userId AND task_id IN (SELECT id FROM assignment_tasks WHERE assignment_id = @id)'),
    clean: db.prepare('UPDATE assignment_people SET finished_at = NULL, late = 0, fixes = NULL WHERE assignment_id = @id AND user_id = @userId'),
    dropPlays: db.prepare("DELETE FROM crossword_plays WHERE user_id = @userId AND play IN (SELECT 'h-' || id FROM assignment_tasks WHERE assignment_id = @id)"),
    // Los que tiene abiertos: ni cerrados, ni acabados, ni de los que no hace falta que haga
    open: db.prepare(`SELECT a.id, a.due_day AS dueDay, p.due_day AS ownDay FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id
      JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id
      WHERE a.group_id = @groupId AND p.user_id = @userId AND a.closed_at IS NULL AND p.finished_at IS NULL AND p.excused_at IS NULL`),
    // Los de fecha pasada de cada persona de la clase, del más nuevo al más viejo, y si llegó a abrirlos
    past: db.prepare(`SELECT p.user_id AS userId, m.alias, u.username, u.equipped_avatar AS avatar,
        p.finished_at IS NOT NULL OR EXISTS (SELECT 1 FROM assignment_tasks k JOIN assignment_work w ON w.task_id = k.id AND w.user_id = p.user_id WHERE k.assignment_id = a.id) AS begun
      FROM assignments a JOIN assignment_people p ON p.assignment_id = a.id JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id JOIN users u ON u.id = p.user_id
      WHERE a.group_id = @groupId AND a.visible_at <= @now AND p.excused_at IS NULL AND COALESCE(p.due_day, a.due_day) < @today ORDER BY COALESCE(p.due_day, a.due_day) DESC, a.id DESC`),
    message: db.prepare('SELECT feedback, feedback_at AS at, seen_at AS seenAt FROM assignment_people WHERE assignment_id = @id AND user_id = @userId'),
    setMessage: db.prepare('UPDATE assignment_people SET feedback = @text, feedback_at = @at, seen_at = @seenAt WHERE assignment_id = @id AND user_id = @userId'),
    sent: db.prepare('SELECT 1 FROM assignment_people WHERE assignment_id = @id AND user_id = @userId AND feedback IS NOT NULL AND feedback_at <= @now').pluck(),
  };

  const one = (id, userId) => { const loaded = facts().load(id, userId); return { person: facts().personOf(loaded, loaded.people[0]) }; };

  /** @returns {{ people: object[], who: Record<string, number[]> }} por orden alfabético; who: a quién se refiere cada frase */
  function list(user, id) {
    const loaded = facts().load(id);
    return { people: loaded.people.map((person) => facts().personOf(loaded, person)), who: parts.report.whoOf(user, loaded) };
  }

  // ───────── fechas ─────────

  /** Un día para dar más tiempo: igual o posterior al de todos y como mucho a 120 días. */
  function parseDay(value) {
    if (!isDay(value)) throw errors.validation('Elige un día.', { field: 'dueDay' });
    if (value > addDays(today(), ASSIGNMENTS.maxDays)) throw errors.validation('Ese día queda muy lejos.', { field: 'dueDay' });
    return value;
  }
  /** Cambia la fecha de UNA persona y recalcula solo lo suyo: si ya estaba «fuera de plazo», puede dejar de estarlo. */
  function setDay(id, userId, dueDay) {
    sql.setDue.run({ id, userId, dueDay });
    const finishedAt = sql.finishedAt.get({ id, userId });
    if (finishedAt) sql.setLate.run({ id, userId, late: Number(gameDay(finishedAt) > (dueDay ?? sql.due.get(id))) });
  }

  function update(user, id, userId, { dueDay, excused }) {
    if (dueDay === undefined && excused === undefined) throw errors.validation('No hay nada que cambiar.');
    const day = dueDay === undefined || dueDay === null ? dueDay : parseDay(dueDay), off = excused === undefined ? undefined : v.boolean(excused, 'si no hace falta que los haga', { field: 'excused' });
    if (day && day < sql.due.get(id)) throw errors.validation('Ese día es antes que el de los demás.', { field: 'dueDay', reason: 'before_class_day' });
    ctx.tx(() => {
      if (day !== undefined) setDay(id, userId, day === sql.due.get(id) ? null : day);
      if (off !== undefined) sql.setExcused.run({ id, userId, at: off ? ctx.now() : null });
    });
    return one(id, userId);
  }

  /** «Ha estado fuera»: el mismo día para todos los que tenga abiertos. Los que ya van más tarde se quedan como están. @returns {{ changed: number }} */
  function away(user, { groupId, userId, dueDay }) {
    ctx.services.groups.requireMember(groupId, userId);
    const day = parseDay(dueDay), open = sql.open.all({ groupId, userId }).filter((row) => day > (row.ownDay ?? row.dueDay));
    ctx.tx(() => { for (const { id } of open) setDay(id, userId, day); });
    return { changed: open.length };
  }

  // ───────── no hace falta · otra vez ─────────

  /** «No hace falta que los haga», en todos los que tenga abiertos. @returns {{ changed: number }} */
  function excuse(user, { groupId, userId }) {
    ctx.services.groups.requireMember(groupId, userId);
    const open = sql.open.all({ groupId, userId });
    ctx.tx(() => { for (const { id } of open) sql.setExcused.run({ id, userId, at: ctx.now() }); });
    return { changed: open.length };
  }

  function again(user, id, userId) {
    ctx.tx(() => {
      sql.voidWork.run({ id, userId, at: ctx.now() });
      sql.clean.run({ id, userId });
      sql.dropPlays.run({ id, userId });
    });
    return one(id, userId);
  }

  /** Quién lleva los tres últimos sin abrir. Por orden alfabético: nadie va primero. @returns {{ count: number, people: Array<{ userId, alias, avatar }> }} */
  function idle(user, groupId) {
    const byUser = new Map();
    for (const row of sql.past.all({ groupId, now: ctx.now(), today: today() })) byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row]);
    const people = [...byUser.values()].map((rows) => rows.slice(0, ASSIGNMENTS.idleRun)).filter((rows) => rows.length === ASSIGNMENTS.idleRun && rows.every((row) => !row.begun)).map(([row]) => row).sort(byName);
    return { count: people.length, people: people.map(({ userId, alias, username, avatar }) => ({ userId, alias: alias ?? username, avatar })) };
  }

  // ───────── ¡Bien hecho! ─────────

  const undos = new Map();                                  // deberes → { until, before: lo que tenía cada persona }. Si el servidor se reinicia, solo se pierde el «antes»
  /** A la persona, pasados los 10 segundos y si el mensaje sigue ahí. Solo dice que hay algo: el texto se lee al entrar. */
  function notifyLater(id, userIds) {
    setTimeout(() => {
      if (!db.open) return;
      for (const userId of userIds) if (sql.sent.get({ id, userId, now: ctx.now() })) ctx.gateway?.sendToUser?.(userId, publicAssignment({ t: 'assignment_feedback', assignmentId: id }));
    }, ASSIGNMENTS.undoMs + 50).unref();
  }

  /**
   * Un mensaje a unas personas, o a todas las que han acabado ('done'): a esas no les pisa el que ya tuvieran, ni va a quien los hizo sin leer.
   * @param {{ userIds: number[]|'done', text: string }} input '' lo quita @returns {{ sent: number, kept: number, undoUntil: string }}
   */
  function feedback(user, id, { userIds, text }) {
    const clean = text === '' ? '' : parseText(text, 'mensaje', { field: 'text', max: ASSIGNMENTS.feedbackMax }), loaded = facts().load(id), now = ctx.now();
    const active = new Map(loaded.active.map((person) => [person.userId, person]));
    let chosen, kept = 0;
    if (userIds === 'done') {
      const done = loaded.active.filter((person) => person.finishedAt !== null && !facts().personOf(loaded, person).fast);
      chosen = done.filter((person) => !person.feedback).map((person) => person.userId);
      kept = done.length - chosen.length;
    } else {
      chosen = [...new Set(v.array(userIds, 'lista de personas', { field: 'userIds', min: 1, max: 200 }).map((userId) => v.id(userId, 'alumno', { field: 'userIds' })))];
      if (chosen.some((userId) => !active.has(userId))) throw errors.validation('Alguna de esas personas no tiene estos deberes.', { field: 'userIds' });
    }
    // Dos toques seguidos se deshacen juntos: vale lo de antes del primero
    const last = undos.get(id), before = last && last.until > now ? last.before : new Map();
    ctx.tx(() => {
      for (const userId of chosen) {
        if (!before.has(userId)) before.set(userId, sql.message.get({ id, userId }));
        sql.setMessage.run({ id, userId, text: clean || null, at: clean ? now + ASSIGNMENTS.undoMs : null, seenAt: null });
      }
    });
    for (const [key, entry] of undos) if (entry.until <= now) undos.delete(key);
    undos.set(id, { until: now + ASSIGNMENTS.undoGraceMs, before });
    if (clean && chosen.length) notifyLater(id, chosen);
    return { sent: chosen.length, kept, undoUntil: toIso(now + ASSIGNMENTS.undoMs) };
  }
  /** Vuelve a dejar lo que había. Pasado el rato, 409: ya lo han podido leer. */
  function undoFeedback(user, id) {
    const last = undos.get(id);
    if (!last || last.until <= ctx.now()) throw reasonError('undo_expired', 'Ya no se puede deshacer. Puedes escribir otro mensaje.');
    ctx.tx(() => { for (const [userId, { feedback: text, at, seenAt }] of last.before) sql.setMessage.run({ id, userId, text, at, seenAt }); });
    undos.delete(id);
  }

  return { list, update, again, excuse, idle, away, feedback, undoFeedback };
}
