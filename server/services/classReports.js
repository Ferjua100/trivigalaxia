// Informes del modo clase: se guardan al terminar la partida y solo los puede ver su autor (el
// profesor), en JSON o en CSV. El informe lo construye el motor de tiempo real
// (server/realtime/lib/results.js); aquí se guarda, se lista y se exporta.
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { toIso } from '../lib/dates.js';

export const MAX_REPORTS_PER_HOST = 200; // al pasar de aquí se borran los más antiguos
const CSV_SEPARATOR = ';';               // el que abre Excel en español sin preguntar
const CSV_BOM = '\uFEFF';

/** Celda CSV: entre comillas si hace falta y sin fórmulas (un nombre que empiece por «=» no se ejecuta). */
function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
const csvRow = (cells) => cells.map(csvCell).join(CSV_SEPARATOR);
/** Varias tablas (listas de filas) en un solo CSV, separadas por una línea en blanco. También lo usa «Mis clases». */
export const tablesToCsv = (tables) => CSV_BOM + tables.map((table) => table.map(csvRow).join('\r\n')).join('\r\n\r\n') + '\r\n';
const pct = (value) => (Number.isFinite(value) ? String(Math.round(value)) : '');
const seconds = (ms) => (Number.isFinite(ms) ? (ms / 1000).toFixed(1).replace('.', ',') : '');

function studentsTable(report) {
  const withTeams = Array.isArray(report.teams);
  const header = ['Puesto', 'Alumno', 'Tipo', ...(withTeams ? ['Equipo'] : []), 'Aciertos', 'Respondidas', 'Preguntas', '% de acierto', 'Puntos', 'Tiempo medio (s)'];
  const teamName = (id) => report.teams?.find((team) => team.id === id)?.name ?? '';
  const rows = report.players.map((p) => [
    p.place, p.name, p.isGuest ? 'Invitado' : 'Cuenta', ...(withTeams ? [teamName(p.team)] : []),
    p.correct, p.answered, p.total, pct(p.correctPct), p.score, seconds(p.avgMs),
  ]);
  return [header, ...rows];
}

function optionLabel(question, position) {
  if (question.t === 'truefalse') return position ? 'Verdadero' : 'Falso';
  return question.options?.[position] ?? '';
}

function questionsTable(report) {
  const header = ['N.º', 'Pregunta', 'Respuesta correcta', '% de acierto', 'Aciertos', 'Respuestas', 'Sin responder', 'Tiempo medio (s)',
    'Opción A', 'Votos A', 'Opción B', 'Votos B', 'Opción C', 'Votos C', 'Opción D', 'Votos D'];
  const rows = report.questions.map((q) => {
    // En verdadero/falso las «opciones» son Verdadero (A) y Falso (B).
    const options = q.t === 'truefalse'
      ? [['Verdadero', q.distribution.true], ['Falso', q.distribution.false]]
      : q.options.map((text, i) => [text, q.distribution[i]]);
    return [q.index + 1, q.q, optionLabel(q, q.correctAnswer), q.skipped ? 'Saltada' : pct(q.correctPct), q.correct, q.answers, q.noAnswer, seconds(q.avgMs), ...options.flat()];
  });
  return [header, ...rows];
}

/**
 * Convierte un informe en CSV (separado por «;», con BOM para Excel).
 * @param {object} report
 * @param {'all'|'students'|'questions'} [section] 'all' = las dos tablas, separadas por una línea en blanco
 */
export function reportToCsv(report, section = 'all') {
  const blocks = [];
  if (section !== 'questions') blocks.push(studentsTable(report));
  if (section !== 'students') blocks.push(questionsTable(report));
  return tablesToCsv(blocks);
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number }} ctx
 */
export default function createClassReportsService(ctx) {
  const { db } = ctx;
  const sql = {
    insert: db.prepare(`INSERT INTO class_reports (host_user_id, room_code, title, pack_ids, player_count, question_count, report, created_at)
      VALUES (@hostUserId, @roomCode, @title, @packIds, @playerCount, @questionCount, @report, @createdAt)`),
    list: db.prepare(`SELECT id, room_code AS roomCode, title, pack_ids AS packIds, player_count AS playerCount, question_count AS questionCount,
      json_extract(report, '$.summary.avgCorrectPct') AS avgCorrectPct, created_at AS createdAt
      FROM class_reports WHERE host_user_id = @hostUserId AND id < @before ORDER BY id DESC LIMIT @limit`),
    get: db.prepare('SELECT id, room_code AS roomCode, title, report, created_at AS createdAt FROM class_reports WHERE id = ? AND host_user_id = ?'),
    remove: db.prepare('DELETE FROM class_reports WHERE id = ? AND host_user_id = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM class_reports WHERE host_user_id = ?'),
    prune: db.prepare(`DELETE FROM class_reports WHERE host_user_id = ? AND id NOT IN (
      SELECT id FROM class_reports WHERE host_user_id = ? ORDER BY id DESC LIMIT ?)`),
  };

  /**
   * Guarda el informe de una partida de clase y devuelve su id.
   * @param {{ hostUserId: number, roomCode: string, title?: string, packIds: string[], report: object }} data
   */
  function save({ hostUserId, roomCode, title = '', packIds, report }) {
    return ctx.tx(() => {
      const id = Number(sql.insert.run({
        hostUserId, roomCode, title, packIds: JSON.stringify(packIds),
        playerCount: report.players.length, questionCount: report.summary?.questions ?? report.questions.length,
        report: JSON.stringify(report), createdAt: ctx.now(),
      }).lastInsertRowid);
      sql.prune.run(hostUserId, hostUserId, MAX_REPORTS_PER_HOST);
      return id;
    });
  }

  /** Informes del profesor, del más reciente al más antiguo (sin el detalle). */
  function list(hostUserId, { limit = 20, before = Number.MAX_SAFE_INTEGER } = {}) {
    return sql.list.all({ hostUserId, before, limit }).map((row) => ({
      id: row.id, title: row.title, roomCode: row.roomCode, packIds: parseJson(row.packIds, []),
      playerCount: row.playerCount, questionCount: row.questionCount, avgCorrectPct: row.avgCorrectPct, createdAt: toIso(row.createdAt),
    }));
  }

  /** Informe completo. Lanza not_found si no existe o no es de ese profesor. */
  function get(hostUserId, id) {
    const row = sql.get.get(id, hostUserId);
    if (!row) throw errors.notFound('No encontramos ese informe.');
    const report = parseJson(row.report, {});
    return { id: row.id, title: row.title, roomCode: row.roomCode, createdAt: toIso(row.createdAt), ...report, questions: (report.questions ?? []).map(ctx.services.images.present) };
  }

  /** Borra un informe propio. */
  function remove(hostUserId, id) {
    if (!sql.remove.run(id, hostUserId).changes) throw errors.notFound('No encontramos ese informe.');
  }

  return { save, list, get, remove, count: (hostUserId) => sql.count.get(hostUserId).n, toCsv: reportToCsv, MAX_REPORTS_PER_HOST };
}
