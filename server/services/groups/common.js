// Piezas compartidas de «Mis clases» (docs/CLASES.md): textos con filtro, porcentajes, orden de los alumnos y
// la consulta base «a quién le tocan qué deberes». Sin estado: no es un servicio (no exporta fábrica por defecto).
import { AppError, errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { cleanText, findBadWord } from '../custom/validate.js';

export const TEACHER_REQUIRED_MESSAGE = '«Mis clases» es para profes. La cuenta de profe se activa en la Zona de adultos.';

/** Lanza 403 `teacher_required` si la cuenta no es de profe. Se comprueba en CADA petición de profe. */
export function assertTeacher(user, message = TEACHER_REQUIRED_MESSAGE) {
  if (!user?.isTeacher) throw new AppError('teacher_required', message, 403);
}

/** Error 409 cuyo motivo va también como `code` (homework_closed, homework_done, not_enough_questions). */
export const reasonError = (reason, message, details = {}) => new AppError(reason, message, 409, { reason, ...details });

/** Porcentaje entero 0-100, o null si no hay datos. Se multiplica antes de dividir: (23 / 40) * 100 da 57,4999… y saldría 57 en vez de 58. */
export const percent = (part, whole) => (whole > 0 ? Math.round((part * 100) / whole) : null);

/** Texto corto escrito por el profe (nombre de la clase, título): limpio, con su largo y sin palabrotas. */
export function parseText(value, name, { field, min = 1, max }) {
  const text = v.string(cleanText(v.string(value, name, { field })), name, { field, min, max });
  if (findBadWord(text)) throw errors.validation(`Ese ${name} no vale. Prueba con otro.`, { field });
  return text;
}

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
/** Orden de lista de clase: por el «nombre en clase» si lo tiene y, si no, por el apodo. */
export const byName = (a, b) => collator.compare(a.alias ?? a.username, b.alias ?? b.username);

/**
 * Una fila por deber y alumno AL QUE LE TOCA del grupo @groupId: { homeworkId, userId, attempts, done, bestPct }.
 * Le tocan los que estaban en plazo cuando entró en la clase y los que ya hubiera empezado. Solo alumnos que
 * siguen en el grupo. Se apoya en el índice idx_homework_attempts_summary (no lee las columnas JSON).
 */
export const ASSIGNED_SQL = `SELECT h.id AS homeworkId, m.user_id AS userId, COUNT(a.id) AS attempts,
    MAX(a.finished_at IS NOT NULL) AS done, MAX(CASE WHEN a.finished_at IS NOT NULL THEN ROUND(a.correct * 100.0 / a.total) END) AS bestPct
  FROM class_group_members m CROSS JOIN homework h ON h.group_id = m.group_id
  LEFT JOIN homework_attempts a ON a.homework_id = h.id AND a.user_id = m.user_id
  WHERE m.group_id = @groupId
  GROUP BY h.id, m.user_id
  HAVING COUNT(a.id) > 0 OR m.joined_day <= h.due_day`;

/**
 * Resume los intentos de UN alumno en unos deberes (ordenados por número).
 * El mejor es el de más aciertos y, si empatan, el primero. La entrega (día y plazo) es la del primero
 * terminado: practicar después de la fecha no convierte en tarde lo que se entregó a tiempo.
 * @param {Array<{ number: number, correct: number, total: number, late: number, finishedAt: number|null }>} attempts
 */
export function summarizeAttempts(attempts) {
  const finished = attempts.filter((a) => a.finishedAt !== null);
  const open = attempts.find((a) => a.finishedAt === null) ?? null;
  const best = finished.reduce((top, a) => (top && top.correct >= a.correct ? top : a), null);
  const first = finished.find((a) => a.number === 1);
  return {
    status: best ? 'done' : open ? 'started' : 'pending',
    best,
    delivered: finished[0] ?? null,
    open,
    attempts: attempts.length,
    firstPct: first ? percent(first.correct, first.total) : null,
    bestPct: best ? percent(best.correct, best.total) : null,
  };
}
