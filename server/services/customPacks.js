// Paquetes propios (SPEC §9): cada cuenta crea hasta 20 paquetes con hasta 200 preguntas, privados.
// Solo su AUTOR puede verlos, editarlos y usarlos (salas privadas y modo clase) con ids
// 'custom:<id>'; este servicio se registra como proveedor de preguntas en services/questions.
// Para otros módulos del servidor: listPlayable(userId), describe(packId, userId),
// requirePlayable(userId, packId) y el propio questions.pickQuestions({ userId: <autor>, packIds: ['custom:7'] }).
import { errors } from '../lib/errors.js';
import { parseJson } from '../db/index.js';
import { toIso } from '../lib/dates.js';
import { CUSTOM_LIMITS, DEFAULT_LOOK, PLANET_STYLES, normalizeText, validateMeta, validateQuestion } from './custom/validate.js';
import { CSV_COLUMNS, CsvError, csvToQuestions, questionsToCsv } from './custom/csv.js';

export const CUSTOM_PREFIX = 'custom';
export const EXPORT_FORMAT = 'trivigalaxia-pack';
const IMPORT_FORMATS = ['json', 'csv'];
const IMPORT_MODES = ['append', 'replace'];
const COPY_PREFIX = 'Copia de ';

const publicId = (id) => `${CUSTOM_PREFIX}:${id}`;

/** 'custom:12' → 12; 'custom:12:345' → [12, 345]. null si no tiene esa forma. */
function parseIds(value, parts) {
  const pieces = typeof value === 'string' ? value.split(':') : [];
  if (pieces.length !== parts + 1 || pieces[0] !== CUSTOM_PREFIX) return null;
  const ids = pieces.slice(1).map((piece) => (/^[1-9]\d{0,14}$/.test(piece) ? Number(piece) : null));
  return ids.includes(null) ? null : ids;
}

/** El mensaje y el campo son los del primer fallo; details.errors los trae todos (para marcar el formulario entero). */
const validationError = (failure) => errors.validation(failure.errors[0].message, { field: failure.errors[0].field, errors: failure.errors });

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createCustomPacksService(ctx) {
  const { db } = ctx;
  const QUESTION_COLUMNS = 'id, pack_id AS packId, position, d, t, q, o, a, x';
  const sql = {
    listPacks: db.prepare('SELECT * FROM custom_packs WHERE user_id = ? ORDER BY id'),
    getPack: db.prepare('SELECT * FROM custom_packs WHERE id = ?'),
    countPacks: db.prepare('SELECT COUNT(*) AS n FROM custom_packs WHERE user_id = ?'),
    insertPack: db.prepare(`INSERT INTO custom_packs (user_id, name, description, emoji, color, colors, style, created_at, updated_at)
      VALUES (@userId, @name, @description, @emoji, @color, @colors, @style, @now, @now)`),
    updatePack: db.prepare(`UPDATE custom_packs SET name = @name, description = @description, emoji = @emoji, color = @color,
      colors = @colors, style = @style, updated_at = @now WHERE id = @id`),
    touchPack: db.prepare('UPDATE custom_packs SET updated_at = ? WHERE id = ?'),
    deletePack: db.prepare('DELETE FROM custom_packs WHERE id = ?'),
    countsByPack: db.prepare(`SELECT q.pack_id AS packId, q.d, COUNT(*) AS n FROM custom_questions q
      JOIN custom_packs p ON p.id = q.pack_id WHERE p.user_id = ? GROUP BY q.pack_id, q.d`),
    countsOfPack: db.prepare('SELECT d, COUNT(*) AS n FROM custom_questions WHERE pack_id = ? GROUP BY d'),
    listQuestions: db.prepare(`SELECT ${QUESTION_COLUMNS} FROM custom_questions WHERE pack_id = ? ORDER BY position, id`),
    getQuestion: db.prepare(`SELECT ${QUESTION_COLUMNS} FROM custom_questions WHERE id = ? AND pack_id = ?`),
    countQuestions: db.prepare('SELECT COUNT(*) AS n FROM custom_questions WHERE pack_id = ?'),
    lastPosition: db.prepare('SELECT COALESCE(MAX(position), 0) AS n FROM custom_questions WHERE pack_id = ?'),
    insertQuestion: db.prepare(`INSERT INTO custom_questions (pack_id, position, d, t, q, o, a, x, created_at, updated_at)
      VALUES (@packId, @position, @d, @t, @q, @o, @a, @x, @now, @now)`),
    updateQuestion: db.prepare('UPDATE custom_questions SET d = @d, t = @t, q = @q, o = @o, a = @a, x = @x, updated_at = @now WHERE id = @id'),
    setPosition: db.prepare('UPDATE custom_questions SET position = ? WHERE id = ?'),
    deleteQuestion: db.prepare('DELETE FROM custom_questions WHERE id = ?'),
    deleteQuestions: db.prepare('DELETE FROM custom_questions WHERE pack_id = ?'),
    totals: db.prepare('SELECT (SELECT COUNT(*) FROM custom_packs) AS packs, (SELECT COUNT(*) FROM custom_questions) AS questions'),
  };

  // ───────────────────────── vistas ─────────────────────────

  const emptyCounts = () => ({ 1: 0, 2: 0, 3: 0 });

  function countsOf(packId) {
    const counts = emptyCounts();
    for (const row of sql.countsOfPack.all(packId)) counts[row.d] = row.n;
    return counts;
  }

  /** Resumen de un paquete (sin preguntas) para su autor. */
  function toSummary(row, counts = countsOf(row.id)) {
    const questionCount = counts[1] + counts[2] + counts[3];
    return {
      id: row.id,
      packId: publicId(row.id),
      name: row.name,
      description: row.description,
      emoji: row.emoji,
      colors: parseJson(row.colors, null) ?? [row.color, ...DEFAULT_LOOK.colors.slice(1)],
      style: row.style,
      questionCount,
      questionCounts: counts,
      playable: questionCount >= CUSTOM_LIMITS.minQuestionsToPlay,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
  }

  /** Pregunta tal como la ve su autor en el editor (con la respuesta). */
  const toEditorQuestion = (row) => ({ id: row.id, position: row.position, d: row.d, t: row.t, q: row.q, o: parseJson(row.o, null), a: parseJson(row.a), x: row.x });

  /** Pregunta interna para los motores de partida (misma forma que las de los planetas oficiales). */
  function toGameQuestion(row) {
    const question = { id: `${publicId(row.packId)}:${row.id}`, packId: publicId(row.packId), d: row.d, t: row.t, q: row.q, a: parseJson(row.a), x: row.x };
    if (row.t === 'multiple') question.o = parseJson(row.o, []);
    return question;
  }

  /** Pregunta en el formato de los archivos (el mismo de content/packs, sin id). */
  const toPortable = (row) => ({ d: row.d, t: row.t, q: row.q, ...(row.t === 'multiple' ? { o: parseJson(row.o, []) } : {}), a: parseJson(row.a), x: row.x });

  // ───────────────────────── acceso ─────────────────────────

  /** Fila del paquete si es de ese usuario. Un paquete ajeno «no existe» (no se delata que lo hay). */
  function ownedRow(userId, packId) {
    const row = Number.isInteger(packId) ? sql.getPack.get(packId) : null;
    if (!row || row.user_id !== userId) throw errors.notFound('No encontramos ese paquete.');
    return row;
  }

  function ownedQuestion(userId, packId, questionId) {
    ownedRow(userId, packId);
    const row = Number.isInteger(questionId) ? sql.getQuestion.get(questionId, packId) : null;
    if (!row) throw errors.notFound('No encontramos esa pregunta.');
    return row;
  }

  function assertRoomForPack(userId) {
    if (sql.countPacks.get(userId).n >= CUSTOM_LIMITS.maxPacks) {
      throw errors.conflict(`Ya tienes ${CUSTOM_LIMITS.maxPacks} paquetes, que es el máximo. Borra alguno para crear otro.`, { reason: 'max_packs', max: CUSTOM_LIMITS.maxPacks });
    }
  }

  // ───────────────────────── paquetes ─────────────────────────

  /** Paquetes del usuario, del más antiguo al más nuevo. */
  function list(userId) {
    const counts = new Map();
    for (const row of sql.countsByPack.all(userId)) {
      if (!counts.has(row.packId)) counts.set(row.packId, emptyCounts());
      counts.get(row.packId)[row.d] = row.n;
    }
    return sql.listPacks.all(userId).map((row) => toSummary(row, counts.get(row.id) ?? emptyCounts()));
  }

  /** Paquete completo con sus preguntas (solo su autor). */
  function get(userId, packId) {
    const row = ownedRow(userId, packId);
    return { ...toSummary(row), questions: sql.listQuestions.all(packId).map(toEditorQuestion) };
  }

  const packParams = (meta) => ({ name: meta.name, description: meta.description, emoji: meta.emoji, color: meta.colors[0], colors: JSON.stringify(meta.colors), style: meta.style });

  function insertPack(userId, meta) {
    assertRoomForPack(userId);
    return Number(sql.insertPack.run({ userId, ...packParams(meta), now: ctx.now() }).lastInsertRowid);
  }

  /** Crea un paquete vacío. @param {object} input { name, description?, emoji?, colors?, style? } */
  function create(userId, input) {
    const meta = validateMeta(input);
    if (!meta.ok) throw validationError(meta);
    return ctx.tx(() => toSummary(sql.getPack.get(insertPack(userId, meta.value))));
  }

  /** Cambia nombre, descripción, emoji, colores o estilo (solo las claves enviadas). */
  function update(userId, packId, input) {
    const patch = validateMeta(input, { partial: true });
    if (!patch.ok) throw validationError(patch);
    if (!Object.keys(patch.value).length) throw errors.validation('No has cambiado nada.');
    return ctx.tx(() => {
      const current = toSummary(ownedRow(userId, packId));
      sql.updatePack.run({ id: packId, ...packParams({ ...current, ...patch.value }), now: ctx.now() });
      return toSummary(sql.getPack.get(packId));
    });
  }

  function remove(userId, packId) {
    return ctx.tx(() => {
      ownedRow(userId, packId);
      sql.deletePack.run(packId); // las preguntas caen por ON DELETE CASCADE
      return { ok: true };
    });
  }

  /** Nombre para una copia, sin pasarse del máximo: «Copia de Mis ríos». */
  const copyName = (name) => `${COPY_PREFIX}${name}`.slice(0, CUSTOM_LIMITS.nameMax).trim();

  /** Duplica un paquete con todas sus preguntas. */
  function duplicate(userId, packId) {
    return ctx.tx(() => {
      const source = toSummary(ownedRow(userId, packId));
      const copyId = insertPack(userId, { ...source, name: copyName(source.name) });
      sql.listQuestions.all(packId).forEach((row, index) => insertQuestion(copyId, toPortable(row), index + 1));
      return toSummary(sql.getPack.get(copyId));
    });
  }

  // ───────────────────────── preguntas ─────────────────────────

  function insertQuestion(packId, question, position) {
    const info = sql.insertQuestion.run({
      packId, position, d: question.d, t: question.t, q: question.q,
      o: question.t === 'multiple' ? JSON.stringify(question.o) : null, a: JSON.stringify(question.a), x: question.x, now: ctx.now(),
    });
    return Number(info.lastInsertRowid);
  }

  /** Textos (normalizados) de las preguntas que ya tiene el paquete, para no repetir. */
  const existingTexts = (packId, exceptId = null) => new Set(sql.listQuestions.all(packId).filter((row) => row.id !== exceptId).map((row) => normalizeText(row.q)));

  function parseQuestion(input) {
    const result = validateQuestion(input);
    if (!result.ok) throw validationError(result);
    return result.value;
  }

  const duplicateError = () => errors.conflict('Esa pregunta ya está en el paquete.', { field: 'q', reason: 'duplicate_question' });
  const fullError = () => errors.conflict(`Un paquete puede tener como mucho ${CUSTOM_LIMITS.maxQuestions} preguntas.`, { reason: 'max_questions', max: CUSTOM_LIMITS.maxQuestions });

  /** Añade una pregunta al final. Devuelve { question, pack }. */
  function addQuestion(userId, packId, input) {
    const question = parseQuestion(input);
    return ctx.tx(() => {
      ownedRow(userId, packId);
      if (sql.countQuestions.get(packId).n >= CUSTOM_LIMITS.maxQuestions) throw fullError();
      if (existingTexts(packId).has(normalizeText(question.q))) throw duplicateError();
      const id = insertQuestion(packId, question, sql.lastPosition.get(packId).n + 1);
      sql.touchPack.run(ctx.now(), packId);
      return { question: toEditorQuestion(sql.getQuestion.get(id, packId)), pack: toSummary(sql.getPack.get(packId)) };
    });
  }

  /** Sustituye una pregunta entera. Devuelve { question, pack }. */
  function updateQuestion(userId, packId, questionId, input) {
    const question = parseQuestion(input);
    return ctx.tx(() => {
      ownedQuestion(userId, packId, questionId);
      if (existingTexts(packId, questionId).has(normalizeText(question.q))) throw duplicateError();
      sql.updateQuestion.run({ id: questionId, d: question.d, t: question.t, q: question.q, o: question.t === 'multiple' ? JSON.stringify(question.o) : null, a: JSON.stringify(question.a), x: question.x, now: ctx.now() });
      sql.touchPack.run(ctx.now(), packId);
      return { question: toEditorQuestion(sql.getQuestion.get(questionId, packId)), pack: toSummary(sql.getPack.get(packId)) };
    });
  }

  function removeQuestion(userId, packId, questionId) {
    return ctx.tx(() => {
      ownedQuestion(userId, packId, questionId);
      sql.deleteQuestion.run(questionId);
      // Sin huecos: las posiciones son siempre 1..n.
      sql.listQuestions.all(packId).forEach((row, index) => { if (row.position !== index + 1) sql.setPosition.run(index + 1, row.id); });
      sql.touchPack.run(ctx.now(), packId);
      return { ok: true, pack: toSummary(sql.getPack.get(packId)) };
    });
  }

  /** Reordena las preguntas: `order` debe traer TODOS los ids del paquete, una vez cada uno. */
  function reorder(userId, packId, order) {
    return ctx.tx(() => {
      ownedRow(userId, packId);
      const ids = sql.listQuestions.all(packId).map((row) => row.id);
      const wanted = new Set(order);
      if (order.length !== ids.length || wanted.size !== ids.length || ids.some((id) => !wanted.has(id))) {
        throw errors.validation('El orden debe incluir todas las preguntas del paquete, una vez cada una.', { field: 'order' });
      }
      order.forEach((id, index) => sql.setPosition.run(index + 1, id));
      sql.touchPack.run(ctx.now(), packId);
      return get(userId, packId);
    });
  }

  // ───────────────────────── importar / exportar ─────────────────────────

  /** Lee el texto o el objeto recibido y devuelve [{ row, question?, error? }]. Lanza 'validation' si el archivo no se entiende. */
  function readEntries(format, data) {
    if (format === 'csv') {
      if (typeof data !== 'string') throw errors.validation('El CSV debe enviarse como texto.', { field: 'data' });
      try {
        return csvToQuestions(data);
      } catch (err) {
        if (err instanceof CsvError) throw errors.validation(err.message, { field: 'data', reason: 'unreadable_file' });
        throw err;
      }
    }
    return jsonQuestions(parseJsonFile(data)).map((question, index) => ({ row: index + 1, question }));
  }

  function parseJsonFile(data) {
    if (typeof data !== 'string') return data;
    try {
      return JSON.parse(data);
    } catch {
      throw errors.validation('El archivo no es un JSON válido.', { field: 'data', reason: 'unreadable_file' });
    }
  }

  /** Admite un array de preguntas o un objeto con `questions` (un paquete exportado o uno oficial). */
  function jsonQuestions(file) {
    const questions = Array.isArray(file) ? file : file?.questions;
    if (!Array.isArray(questions)) throw errors.validation('El JSON debe ser una lista de preguntas o un paquete con «questions».', { field: 'data', reason: 'unreadable_file' });
    if (questions.length > 1000) throw errors.validation('El archivo tiene demasiadas preguntas.', { field: 'data', reason: 'unreadable_file' });
    return questions;
  }

  /**
   * Valida las entradas una a una contra las reglas, las repetidas y el hueco libre.
   * @returns {{ valid: object[], rowErrors: Array<{ row: number, field?: string, message: string }> }}
   */
  function checkEntries(entries, texts, room) {
    const valid = [];
    const rowErrors = [];
    for (const entry of entries) {
      const result = entry.error ? { ok: false, errors: [{ message: entry.error }] } : validateQuestion(entry.question);
      if (!result.ok) {
        rowErrors.push(...result.errors.map((error) => ({ row: entry.row, ...error })));
      } else if (texts.has(normalizeText(result.value.q))) {
        rowErrors.push({ row: entry.row, field: 'q', message: 'Esta pregunta está repetida.' });
      } else if (valid.length >= room) {
        rowErrors.push({ row: entry.row, message: `No cabe: un paquete puede tener como mucho ${CUSTOM_LIMITS.maxQuestions} preguntas.` });
      } else {
        texts.add(normalizeText(result.value.q));
        valid.push(result.value);
      }
    }
    return { valid, rowErrors };
  }

  const importFailed = (report) => errors.validation(
    report.errors.length === 1
      ? 'Hay un error en el archivo y no se ha importado nada. Corrígelo o importa solo las preguntas válidas.'
      : `Hay ${report.errors.length} errores en el archivo y no se ha importado nada. Corrígelos o importa solo las preguntas válidas.`,
    { reason: 'import_errors', ...report },
  );

  /**
   * Importa preguntas a un paquete desde JSON o CSV.
   * Si alguna fila falla NO se importa nada (error 'validation' con details.errors, fila a fila),
   * salvo con `onlyValid`, que importa las correctas y devuelve el informe de las demás.
   * @param {number} userId @param {number} packId
   * @param {{ format: 'json'|'csv', data: string|object, mode?: 'append'|'replace', onlyValid?: boolean, dryRun?: boolean, allowEmpty?: boolean }} options
   *        mode 'replace' borra antes las preguntas que hubiera; dryRun solo comprueba (no escribe nada);
   *        allowEmpty admite un archivo sin preguntas (al crear un paquete desde un JSON exportado)
   * @returns {{ imported: number, total: number, valid: number, invalid: number, errors: object[], dryRun: boolean, pack: object }}
   */
  function importQuestions(userId, packId, { format, data, mode = 'append', onlyValid = false, dryRun = false, allowEmpty = false }) {
    if (!IMPORT_FORMATS.includes(format)) throw errors.validation('El formato debe ser «json» o «csv».', { field: 'format' });
    if (!IMPORT_MODES.includes(mode)) throw errors.validation('El modo debe ser «append» o «replace».', { field: 'mode' });
    ownedRow(userId, packId);
    const entries = readEntries(format, data);
    if (!entries.length && !allowEmpty) throw errors.validation('El archivo no tiene ninguna pregunta.', { field: 'data', reason: 'unreadable_file' });
    return ctx.tx(() => {
      ownedRow(userId, packId);
      const kept = mode === 'replace' ? 0 : sql.countQuestions.get(packId).n;
      const texts = mode === 'replace' ? new Set() : existingTexts(packId);
      const { valid, rowErrors } = checkEntries(entries, texts, CUSTOM_LIMITS.maxQuestions - kept);
      const invalid = new Set(rowErrors.map((error) => error.row)).size;
      const report = { total: entries.length, valid: valid.length, invalid, errors: rowErrors };
      if (rowErrors.length && !onlyValid && !dryRun) throw importFailed(report);
      const write = !dryRun && valid.length > 0;
      if (write) {
        if (mode === 'replace') sql.deleteQuestions.run(packId);
        const start = sql.lastPosition.get(packId).n;
        valid.forEach((question, index) => insertQuestion(packId, question, start + index + 1));
        sql.touchPack.run(ctx.now(), packId);
      }
      return { imported: write ? valid.length : 0, ...report, dryRun, pack: toSummary(sql.getPack.get(packId)) };
    });
  }

  /**
   * Crea un paquete NUEVO a partir de un archivo: un JSON exportado (datos del paquete + preguntas) o un
   * CSV de preguntas (el CSV no lleva nombre ni aspecto: van en `meta`, con `name` obligatorio).
   * En un JSON, lo que venga en `meta` pisa a lo del archivo (p. ej. para importarlo con otro nombre).
   * Mismas reglas que importQuestions (todo o nada salvo `onlyValid`). Con `dryRun` solo comprueba: no
   * crea nada y devuelve el informe con `pack: null`.
   * @param {number} userId @param {string|object} data
   * @param {{ format?: 'json'|'csv', onlyValid?: boolean, dryRun?: boolean, meta?: object }} [options]
   */
  function createFromExport(userId, data, { format = 'json', onlyValid = false, dryRun = false, meta: extra = {} } = {}) {
    if (!IMPORT_FORMATS.includes(format)) throw errors.validation('El formato debe ser «json» o «csv».', { field: 'format' });
    const given = Object.fromEntries(Object.entries(extra ?? {}).filter(([, value]) => value !== undefined && value !== null && value !== ''));
    let file = data;
    let metaInput = given;
    if (format === 'json') {
      file = parseJsonFile(data);
      if (!file || typeof file !== 'object' || Array.isArray(file)) throw errors.validation('El archivo no es un paquete de TriviGalaxia.', { field: 'data', reason: 'unreadable_file' });
      metaInput = { ...file, ...given };
    }
    const meta = validateMeta(metaInput);
    if (!meta.ok) throw validationError(meta);
    if (dryRun) {
      assertRoomForPack(userId);
      const entries = readEntries(format, file);
      if (!entries.length && format === 'csv') throw errors.validation('El archivo no tiene ninguna pregunta.', { field: 'data', reason: 'unreadable_file' });
      const { valid, rowErrors } = checkEntries(entries, new Set(), CUSTOM_LIMITS.maxQuestions);
      const invalid = new Set(rowErrors.map((error) => error.row)).size;
      return { imported: 0, total: entries.length, valid: valid.length, invalid, errors: rowErrors, dryRun: true, pack: null };
    }
    return ctx.tx(() => {
      const packId = insertPack(userId, meta.value);
      const report = importQuestions(userId, packId, { format, data: file, onlyValid, allowEmpty: format === 'json' });
      return { ...report, pack: toSummary(sql.getPack.get(packId)) };
    });
  }

  /** Nombre de archivo seguro (solo ASCII) a partir del nombre del paquete. */
  function fileName(name, extension) {
    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return `${slug || 'paquete'}.${extension}`;
  }

  /**
   * Exporta un paquete. @param {'json'|'csv'} format
   * @returns {{ filename: string, contentType: string, body: string }}
   */
  function exportPack(userId, packId, format) {
    const pack = toSummary(ownedRow(userId, packId));
    const questions = sql.listQuestions.all(packId).map(toPortable);
    if (format === 'csv') return { filename: fileName(pack.name, 'csv'), contentType: 'text/csv; charset=utf-8', body: questionsToCsv(questions) };
    const file = { format: EXPORT_FORMAT, version: 1, name: pack.name, description: pack.description, emoji: pack.emoji, colors: pack.colors, style: pack.style, questions };
    return { filename: fileName(pack.name, 'json'), contentType: 'application/json; charset=utf-8', body: JSON.stringify(file, null, 2) };
  }

  // ───────────────────────── uso en partidas (otros módulos) ─────────────────────────

  /**
   * Datos de un paquete para enseñarlo en una sala (sin preguntas), o null si no existe o no es de ese usuario.
   * @param {string} publicPackId p. ej. 'custom:12'  @param {number} userId autor (anfitrión de la sala)
   * @returns {{ id: string, name: string, description: string, emoji: string, colors: string[], style: string,
   *            custom: true, questionCount: number, questionCounts: object, playable: boolean }|null}
   */
  function describe(publicPackId, userId) {
    const ids = parseIds(publicPackId, 1);
    const row = ids ? sql.getPack.get(ids[0]) : null;
    if (!row || row.user_id !== userId) return null;
    const summary = toSummary(row);
    return {
      id: summary.packId, name: summary.name, description: summary.description, emoji: summary.emoji, colors: summary.colors, style: summary.style,
      custom: true, questionCount: summary.questionCount, questionCounts: summary.questionCounts, playable: summary.playable,
    };
  }

  /** Paquetes del usuario que ya se pueden jugar (≥ minQuestionsToPlay), con la forma de describe(). */
  const listPlayable = (userId) => list(userId).filter((pack) => pack.playable).map((pack) => describe(pack.packId, userId));

  /** Lanza un error claro si ese usuario no puede jugar ese paquete; si puede, devuelve describe(). */
  function requirePlayable(userId, publicPackId) {
    const pack = describe(publicPackId, userId);
    if (!pack) throw errors.notFound('No encontramos ese paquete.');
    if (!pack.playable) {
      throw errors.validation(`«${pack.name}» necesita al menos ${CUSTOM_LIMITS.minQuestionsToPlay} preguntas para poder jugarlo.`, { reason: 'not_playable', packId: pack.id, min: CUSTOM_LIMITS.minQuestionsToPlay });
    }
    return pack;
  }

  // Proveedor de preguntas: solo el autor recibe las preguntas, y solo si el paquete es jugable.
  ctx.services.questions.registerProvider(CUSTOM_PREFIX, {
    getQuestions(publicPackId, { userId }) {
      if (!describe(publicPackId, userId)?.playable) return null;
      return sql.listQuestions.all(parseIds(publicPackId, 1)[0]).map(toGameQuestion);
    },
    // Uso interno de los motores (corregir una pregunta que el propio servidor eligió antes).
    getQuestion(questionId) {
      const ids = parseIds(questionId, 2);
      const row = ids ? sql.getQuestion.get(ids[1], ids[0]) : null;
      return row ? toGameQuestion(row) : null;
    },
  });

  return {
    list, get, create, update, remove, duplicate,
    addQuestion, updateQuestion, removeQuestion, reorder,
    importQuestions, createFromExport, exportPack,
    describe, listPlayable, requirePlayable,
    /** Límites y opciones para el editor del cliente. */
    options: () => ({ limits: CUSTOM_LIMITS, styles: PLANET_STYLES, defaults: DEFAULT_LOOK, csvColumns: CSV_COLUMNS }),
    /** Totales del servidor (para administración): { packs, questions }. */
    totals: () => sql.totals.get(),
    LIMITS: CUSTOM_LIMITS,
  };
}
