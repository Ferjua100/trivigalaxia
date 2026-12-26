// Los avisos de dentro del juego (docs/DEBERES.md §16): uno por visita, dos al día, de 8:00 a 21:00. Los decide el servidor; la pantalla los enseña
// cuando puede y dice cuál ha enseñado. Pasada la fecha no hay ninguno, y el mensaje del docente no salta: espera en el recuadro.
import { ASSIGNMENTS, shownMinutes } from '../../../shared/assignments.js';
import { addDays, gameDay } from '../../lib/dates.js';
import { errors } from '../../lib/errors.js';
import { REACHABLE_SQL } from './common.js';

const KEY = 'assignments:notices';
const AFTERNOON = 15;                 // «mañana es el día» sale la tarde anterior, a partir de esta hora
const VISIT_MS = 30 * 60_000;         // una visita: el siguiente aviso no sale antes, aunque se vuelva a pedir la agenda
const GLOBE_DAYS = 7;                 // un globo que voló hace más ya no es noticia
const NEW_DAYS = 14;                  // ni unos deberes de hace más
const KEEP = 20;
const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' });
const ID = /^(new|tomorrow|globe):(\d{1,12})$/;

export function createNotices(ctx) {
  const { db } = ctx, users = () => ctx.services.users;
  const sql = {
    globe: db.prepare(`SELECT b.id, g.name AS title, p.goal_at AS paidAt FROM assignment_people p JOIN assignments a ON a.id = p.assignment_id JOIN assignment_batches b ON b.id = a.batch_id
      JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id JOIN class_groups g ON g.id = a.group_id
      WHERE p.user_id = @userId AND p.goal_at IS NOT NULL AND b.goal_at >= @since ORDER BY b.goal_at, b.id`),
    // Sin empezar: ni una parada abierta. `p.due_day` es la fecha suya, si le han dado más días.
    fresh: db.prepare(`SELECT a.id, a.title, a.minutes, COALESCE(p.due_day, a.due_day) AS dueDay ${REACHABLE_SQL} AND p.finished_at IS NULL AND a.closed_at IS NULL
      AND COALESCE(p.due_day, a.due_day) >= @today AND NOT EXISTS (SELECT 1 FROM assignment_tasks k JOIN assignment_work w ON w.task_id = k.id AND w.user_id = p.user_id AND w.void = 0 WHERE k.assignment_id = a.id)
      AND a.id > @after AND a.visible_at >= @since ORDER BY COALESCE(p.due_day, a.due_day), a.id`),
  };
  const stateOf = (userId) => ({ day: '', n: 0, at: 0, newUpTo: 0, seen: [], ...users().getData(userId, KEY, {}) });
  const notice = (id, kind, more) => ({ id, kind, title: null, count: null, dueDay: null, minutes: null, assignmentId: null, coins: null, ...more });
  const about = (row) => ({ title: row.title, dueDay: row.dueDay, minutes: shownMinutes(row.minutes), assignmentId: row.id });

  /** next(userId) → Notice | null */
  function next(userId) {
    const now = ctx.now(), today = gameDay(now), hour = Number(hourFormat.format(new Date(now))), state = stateOf(userId), [from, to] = ASSIGNMENTS.noticeHours;
    if (hour < from || hour >= to || (state.day === today && state.n >= ASSIGNMENTS.noticesPerDay) || (now >= state.at && now - state.at < VISIT_MS)) return null;
    const isNew = (id) => !state.seen.includes(id);
    const flown = ctx.services.control.isGlobeOn() && sql.globe.all({ userId, since: now - GLOBE_DAYS * 86_400_000 }).find((row) => isNew(`globe:${row.id}`));
    if (flown) return notice(`globe:${flown.id}`, 'globe', { title: flown.title, coins: flown.paidAt > 0 ? ASSIGNMENTS.goalCoins : 0 });
    const fresh = sql.fresh.all({ userId, now, today, after: state.newUpTo, since: now - NEW_DAYS * 86_400_000 });
    if (fresh.length) return notice(`new:${Math.max(...fresh.map((row) => row.id))}`, 'new', { count: fresh.length, ...(fresh.length === 1 && about(fresh[0])) });
    if (hour < AFTERNOON) return null;
    const tomorrow = sql.fresh.all({ userId, now, today, after: 0, since: 0 }).find((row) => row.dueDay === addDays(today, 1) && isNew(`tomorrow:${row.id}`));
    return tomorrow ? notice(`tomorrow:${tomorrow.id}`, 'tomorrow', { count: 1, ...about(tomorrow) }) : null;
  }

  /** seen(userId, id) → void: ya lo ha visto. Repetirlo no gasta otro del día. */
  function seen(userId, id) {
    const [, kind, number] = ID.exec(id) ?? [];
    if (!kind) throw errors.validation('Ese aviso no es válido.', { field: 'id' });
    const state = stateOf(userId), today = gameDay(ctx.now());
    if (state.seen.includes(id) || (kind === 'new' && Number(number) <= state.newUpTo)) return;
    users().setData(userId, KEY, {
      day: today, n: (state.day === today ? state.n : 0) + 1, at: ctx.now(),
      newUpTo: kind === 'new' ? Number(number) : state.newUpTo, seen: kind === 'new' ? state.seen : [...state.seen, id].slice(-KEEP),
    });
  }
  return { next, seen };
}
