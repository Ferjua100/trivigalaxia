// Piezas compartidas de los deberes nuevos (docs/DEBERES.md §7): el hueco de lo que falta por hacer y quién puede llegar a qué.
// Sin estado propio. Todas las consultas del alumno pasan por `mine` o `task`: es lo que hace que lo ajeno, lo que aún no ha salido
// y un número inventado contesten lo mismo.
import { trick } from '../../../shared/clasicos/calculo.js';
import { AppError, errors } from '../../lib/errors.js';
import { assertTeacher } from '../groups/common.js';

export const NOT_FOUND_MESSAGE = 'Estos deberes ya no están. Lo que has ganado es tuyo.';

/** El truco de una cuenta, con espacios que no se parten: «3 × 4 = 12» nunca queda entre dos líneas (en Clásicos lo hace `whole`, de su voz.js). */
export const calcTrick = (op) => trick(op).replace(/ ([+−×:=]) /g, '\u00a0$1\u00a0');

/** Una función con su firma y sin hacer. `missing` dice cuál es a quien construye; no viaja en la respuesta. */
export const pending = (missing) => () => { throw Object.assign(new AppError('not_implemented', 'Esto todavía no está hecho.', 501), { missing }); };

/** Error 409 con su motivo también en `details.reason`, como en «Mis clases». */
export { reasonError } from '../groups/common.js';

/**
 * Quién llega a unos deberes. Una fila de `assignment_people` solo vale con todo esto: sigue en la clase, su docente lo sigue siendo,
 * ya han pasado los 10 segundos y no está en «No hace falta que los haga».
 */
export const REACHABLE_SQL = `FROM assignment_people p
  JOIN assignments a ON a.id = p.assignment_id AND a.visible_at <= @now
  JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id
  JOIN class_groups g ON g.id = a.group_id
  JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
  WHERE p.user_id = @userId AND p.excused_at IS NULL`;

/**
 * Cuántas ha sacado a la primera en un trabajo. En las preguntas y las cuentas es `correct`. En un crucigrama, `correct` son las palabras que
 * ha puesto (las que pagan), y a la primera solo las que ni ha fallado ni se las ha enseñado Lumi. @param {string} w el alias de assignment_work
 */
export const firstTrySql = (w) => `CASE WHEN json_type(${w}.result, '$.rows') = 'array'
  THEN (SELECT COUNT(*) FROM json_each(${w}.result, '$.rows') AS line WHERE NOT json_extract(line.value, '$.told') AND json_extract(line.value, '$.tries') = 0) ELSE ${w}.correct END`;

export function createAccess(ctx) {
  const sql = {
    owned: ctx.db.prepare('SELECT a.id, a.group_id AS groupId, a.batch_id AS batchId FROM assignments a JOIN class_groups g ON g.id = a.group_id WHERE a.id = ? AND g.teacher_id = ?'),
    ownClassic: ctx.db.prepare('SELECT h.id FROM homework h JOIN class_groups g ON g.id = h.group_id WHERE h.id = ? AND g.teacher_id = ?'),
    ownPlan: ctx.db.prepare('SELECT id, kind FROM assignment_plans WHERE id = ? AND teacher_id = ?'),
    ownSubgroup: ctx.db.prepare('SELECT s.id, s.group_id AS groupId FROM class_subgroups s JOIN class_groups g ON g.id = s.group_id WHERE s.id = ? AND g.teacher_id = ?'),
    person: ctx.db.prepare('SELECT 1 FROM assignment_people p JOIN assignments a ON a.id = p.assignment_id JOIN class_group_members m ON m.group_id = a.group_id AND m.user_id = p.user_id WHERE p.assignment_id = ? AND p.user_id = ?'),
    mine: ctx.db.prepare(`SELECT a.id, a.group_id AS groupId ${REACHABLE_SQL} AND a.id = @id`),
    task: ctx.db.prepare(`SELECT k.id, k.kind, a.id AS assignmentId, a.group_id AS groupId ${REACHABLE_SQL.replace('WHERE', 'JOIN assignment_tasks k ON k.assignment_id = a.id WHERE')} AND k.id = @id`),
    inClass: ctx.db.prepare('SELECT 1 FROM class_group_members WHERE user_id = ? LIMIT 1'),
  };
  const need = (row, message) => { if (!row) throw errors.notFound(message); return row; };
  return {
    /** Unos deberes de ese docente, o 404 (también si son de otro). */
    owned: (teacherId, id) => need(sql.owned.get(id, teacherId), 'No encontramos esos deberes.'),
    /** Unos de los de antes (tabla homework). */
    ownClassic: (teacherId, id) => need(sql.ownClassic.get(id, teacherId), 'No encontramos esos deberes.'),
    ownPlan: (teacherId, id) => need(sql.ownPlan.get(id, teacherId), 'No lo encontramos. Puede que ya no esté.'),
    ownSubgroup: (teacherId, id) => need(sql.ownSubgroup.get(id, teacherId), 'No encontramos ese grupo.'),
    /** Una persona de unos deberes que YA se sabe que son suyos. */
    person: (id, userId) => need(sql.person.get(id, userId), 'Esa persona no tiene estos deberes.'),
    /** Los deberes de un alumno, o el mismo 404 que un número inventado. */
    mine: (userId, id) => need(sql.mine.get({ userId, id, now: ctx.now() }), NOT_FOUND_MESSAGE),
    task: (userId, id) => need(sql.task.get({ userId, id, now: ctx.now() }), NOT_FOUND_MESSAGE),
    /** ¿Está en alguna clase como alumno? Una cuenta que fue de alumno y ahora es de docente puede seguir en una. */
    isStudent: (user) => !user.isTeacher || Boolean(sql.inClass.get(user.id)),
  };
}

const WRITE_LIMIT = { windowMs: 60_000, max: 120 };   // el de «Mis clases»: la misma cuenta para todo lo que cambia algo en una clase
const SEARCH_LIMIT = { windowMs: 60_000, max: 60 };
/**
 * Lo que se comprueba en CADA ruta, ruta a ruta. Hay tres archivos montados en /assignments: con router.use cada petición pasaría
 * por los tres, contaría el triple y los permisos de docente cortarían /mine a los alumnos.
 * @returns {{ read: Function[], write: Function[], search: Function[], studentRead: Function[], studentWrite: Function[] }} para poner delante de cada ruta
 */
export function createGuards(ctx) {
  const limit = (bucket, rule) => (req, res, next) => { ctx.limiter.consume(bucket, req.user.id, rule); next(); };
  const write = limit('groups-write', WRITE_LIMIT);
  const teacher = (req, res, next) => { assertTeacher(req.user); next(); };
  const student = (req, res, next) => {
    if (!ctx.services.assignments.parts.access.isStudent(req.user)) throw new AppError('student_required', 'Estos deberes son para quien está en una clase como alumno.', 403);
    next();
  };
  const { requireAuth } = ctx.auth;
  return {
    read: [requireAuth, teacher], write: [requireAuth, write, teacher], search: [requireAuth, limit('assignments-search', SEARCH_LIMIT), teacher],
    studentRead: [requireAuth, student], studentWrite: [requireAuth, write, student],
  };
}
