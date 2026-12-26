// Lo que ve quien los hace: la agenda, el camino, el globo rojo, la voz y el mensaje (docs/DEBERES.md §7.3, §15 y §16).
// Aquí se montan las tarjetas. Todo sale después por publicAssignment(), y ninguna lista lee `content`, `picks` ni las respuestas.
import { ASSIGNMENTS, minutesOf, shownMinutes, whenOf } from '../../../shared/assignments.js';
import { parseJson } from '../../db/index.js';
import { addDays, gameDay, toIso } from '../../lib/dates.js';
import { dateText } from './build.js';
import { NOT_FOUND_MESSAGE, REACHABLE_SQL } from './common.js';
import { errors } from '../../lib/errors.js';

const ALOUD_KEY = 'assignments:aloud';
const SAME_MS = 5000;        // el cofre se da en la misma jugada que termina los deberes
const LIMITS = { past: 40, done: 20 };           // los hechos, como en los de antes
const GIVEN = new Set(['wood', 'coins', 'none']);
const CLASSIC_STATUS = { pending: 'todo', started: 'half', done: 'done' };

/** Dos sin hacer con el mismo título: cada uno con su día, «Matemáticas (del 5 de febrero)». Solo se hace aquí. */
export function tellApart(cards) {
  const open = cards.filter((card) => card.status !== 'done'), times = new Map();
  for (const { title } of open) times.set(title, (times.get(title) ?? 0) + 1);
  for (const card of open) if (times.get(card.title) > 1) card.title = `${card.title} (del ${dateText(card.dueDay)})`;
  return cards;
}

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear: aún pueden faltar. */
export function createStudent(ctx, parts) {
  const { db } = ctx;
  const COLUMNS = `a.id, a.title, a.group_id AS groupId, g.name AS groupName, COALESCE(g.grade, (SELECT grade FROM users WHERE id = p.user_id)) AS grade, a.due_day AS commonDay, COALESCE(p.due_day, a.due_day) AS dueDay,
    a.minutes, a.note, a.repeatable, a.fixes AS fixable, a.closed_at AS closedAt, p.finished_at AS finishedAt, p.chest, p.fixes, p.feedback, p.feedback_at AS feedbackAt, p.seen_at AS seenAt`;
  const sql = {
    // Tres listas cortas en vez de una larga: lo que está por hacer, lo que se quedó atrás y lo último hecho
    ahead: db.prepare(`SELECT ${COLUMNS} ${REACHABLE_SQL} AND p.finished_at IS NULL AND COALESCE(p.due_day, a.due_day) >= @today ORDER BY dueDay, a.id`),
    past: db.prepare(`SELECT ${COLUMNS} ${REACHABLE_SQL} AND p.finished_at IS NULL AND COALESCE(p.due_day, a.due_day) < @today ORDER BY dueDay DESC, a.id DESC LIMIT ${LIMITS.past}`),
    done: db.prepare(`SELECT ${COLUMNS} ${REACHABLE_SQL} AND p.finished_at IS NOT NULL ORDER BY (p.feedback IS NOT NULL AND p.feedback_at <= @now AND p.seen_at IS NULL) DESC, p.finished_at DESC, a.id DESC LIMIT ${LIMITS.done}`),
    one: db.prepare(`SELECT ${COLUMNS} ${REACHABLE_SQL} AND a.id = @id`),
    pending: db.prepare(`SELECT COUNT(*) ${REACHABLE_SQL} AND p.finished_at IS NULL AND a.closed_at IS NULL AND COALESCE(p.due_day, a.due_day) >= @oldest`).pluck(),
    messages: db.prepare(`SELECT COUNT(*) ${REACHABLE_SQL} AND p.feedback IS NOT NULL AND p.feedback != '' AND p.feedback_at <= @now AND p.seen_at IS NULL`).pluck(),
    saved: db.prepare("SELECT 1 FROM chests WHERE user_id = @userId AND chest_type = @type AND source = 'game:homework' AND created_at BETWEEN @from AND @to LIMIT 1").pluck(),
    read: db.prepare('UPDATE assignment_people SET seen_at = @now WHERE assignment_id = @id AND user_id = @userId AND feedback IS NOT NULL AND feedback_at <= @now AND seen_at IS NULL'),
  };

  /** ¿Sigue en «Cofres», sin abrir, el que le dieron al terminar estos deberes? Así se le ofrece también en otra pantalla. */
  const chestSaved = (row, userId) => row.chest === 'wood' && row.finishedAt !== null && sql.saved.get({ userId, type: ASSIGNMENTS.chest, from: row.finishedAt, to: row.finishedAt + SAME_MS }) === 1;
  const hasMessage = (row) => Boolean(row.feedback) && row.feedbackAt <= ctx.now();
  /** La voz: la que haya elegido o, si no ha tocado nada, encendida en 1.º y 2.º. */
  const aloudFor = (chosen, grade) => chosen ?? (grade ?? 3) <= ASSIGNMENTS.aloudToGrade;

  function toCard(row, stops, { today, aloud }) {
    const { finish } = parts, done = row.finishedAt !== null, closed = row.closedAt !== null, next = done || closed ? null : finish.nextOf(stops);
    const lastAt = stops.reduce((last, stop) => Math.max(last, stop.lastAt ?? 0), 0);
    return {
      id: row.id, kind: 'path', title: row.title, groupName: row.groupName, aloud: aloudFor(aloud, row.grade), lastAt: toIso(lastAt || null),
      again: !done && stops.some((stop) => stop.voided), dueDay: row.dueDay, when: whenOf(row.dueDay, today), extended: row.dueDay > row.commonDay, minutes: shownMinutes(row.minutes),
      status: done ? 'done' : stops.some((stop) => stop.status !== 'todo') ? 'half' : 'todo', closed,
      stops: stops.map((stop) => ({
        id: stop.id, kind: stop.kind, label: stop.config.label, packs: stop.config.packs ?? [], map: stop.config.map ?? null, total: stop.total, answered: stop.answered, status: stop.status,
        ...(stop.status === 'done' && { right: stop.right }), ...(stop.gone && { gone: true }),
      })),
      next: next?.id ?? null, note: row.note !== '', message: hasMessage(row) ? { isNew: row.seenAt === null } : null, withSounds: stops.some((stop) => Boolean(stop.config.withSounds)),
      chest: GIVEN.has(row.chest) ? 'given' : row.chest === 'look' ? 'look' : 'locked', canFix: finish.canFix(row, stops),
      canRepeat: done && !closed && row.repeatable === 1 && row.chest !== 'look',
    };
  }

  /** Los de antes, con su tarjeta de siempre dentro (services/homework.js). */
  const classicCard = (homework, today, aloud, grade) => ({
    id: homework.id, kind: 'classic', title: homework.title, groupName: homework.groupName, aloud: aloudFor(aloud, grade), lastAt: null, again: false,
    dueDay: homework.dueDay, when: whenOf(homework.dueDay, today), extended: false, minutes: shownMinutes(minutesOf([{ kind: 'questions', total: homework.questionCount }], grade ?? 3)),
    status: CLASSIC_STATUS[homework.status], closed: homework.closed, stops: [], next: null, note: false, message: null, withSounds: homework.withSounds, chest: null, canFix: 0,
    canRepeat: homework.status === 'done' && homework.canPlay, homework,
  });

  /** Lo que se quedó colgado (lo que faltaba ya no existe, o el cofre espera y no hay nada que enseñar) se arregla al mirarlo. Casi nunca pasa. */
  function isStuck(row, stops) {
    if (row.finishedAt === null) return stops.some((stop) => stop.status === 'done') && !parts.finish.todoOf(stops).length;
    return row.chest === 'look';
  }
  function withStops(userId, rows, again) {
    const all = parts.finish.stopsOf(userId, rows.map((row) => row.id));
    const stuck = again ? rows.filter((row) => isStuck(row, all.get(row.id)) && parts.finish.settleStuck(userId, row.id)) : [];
    return stuck.length ? null : rows.map((row) => ({ row, stops: all.get(row.id) }));
  }

  /** forStudent(userId) → { today, cards, messages, globes, notice }: primero lo que viene, por fecha; después lo que se quedó atrás; al final, lo hecho */
  function forStudent(userId) {
    const now = ctx.now(), today = gameDay(now), aloud = ctx.services.users.getData(userId, ALOUD_KEY, null), at = { userId, now, today };
    const read = (again) => withStops(userId, [...sql.ahead.all(at), ...sql.past.all(at), ...sql.done.all({ userId, now })], again);
    const list = (read(true) ?? read(false))
      .filter(({ row, stops }) => row.finishedAt !== null || (stops.some((stop) => stop.status !== 'todo') || (row.closedAt === null && parts.finish.todoOf(stops).length)));
    const grade = ctx.services.users.getById(userId)?.grade ?? null;
    const cards = [
      ...list.map(({ row, stops }) => ({ at: row.finishedAt, card: toCard(row, stops, { today, aloud }) })),
      ...ctx.services.homework.forStudent(userId).homework.map((homework) => ({ at: null, card: classicCard(homework, today, aloud, grade) })),
    ];
    const place = ({ card }) => (card.status === 'done' ? 3 : card.closed ? 2 : card.when === 'past' ? 1 : 0);
    const by = (a, b) => place(a) - place(b) || (place(a) === 0 ? a.card.dueDay.localeCompare(b.card.dueDay) : place(a) === 3 ? (b.at ?? 0) - (a.at ?? 0) || b.card.dueDay.localeCompare(a.card.dueDay) : b.card.dueDay.localeCompare(a.card.dueDay));
    return { today, cards: tellApart(cards.sort(by).map(({ card }) => card)), messages: sql.messages.get({ userId, now }), globes: parts.goal.globesOf(userId), notice: parts.notices.next(userId) };
  }

  /** card(userId, id) → { today, card }: el camino, con la nota y el mensaje enteros */
  function card(userId, id) {
    const now = ctx.now(), today = gameDay(now);
    const read = (again) => { const row = sql.one.get({ userId, now, id }); if (!row) throw errors.notFound(NOT_FOUND_MESSAGE); return withStops(userId, [row], again); };
    const [{ row, stops }] = read(true) ?? read(false);
    return {
      today,
      card: {
        ...toCard(row, stops, { today, aloud: ctx.services.users.getData(userId, ALOUD_KEY, null) }),
        noteText: row.note || null, messageText: hasMessage(row) ? row.feedback : null, fixed: parseJson(row.fixes, []).filter((fix) => fix.ok).length,
        chestSaved: chestSaved(row, userId),
      },
    };
  }

  return {
    forStudent, card,
    /** pendingCount(userId) → number: los nuevos del globo rojo, sin los de más de 7 días tarde */
    pendingCount: (userId) => { const now = ctx.now(); return sql.pending.get({ userId, now, oldest: addDays(gameDay(now), -ASSIGNMENTS.badgeLateDays) }); },
    /** readMessage(userId, id) → void */
    readMessage: (userId, id) => { sql.read.run({ userId, id, now: ctx.now() }); },
    /** setVoice(userId, on) → void: solo dentro de los deberes */
    setVoice: (userId, on) => { ctx.services.users.setData(userId, ALOUD_KEY, on); },
  };
}
