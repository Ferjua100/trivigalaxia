// Paquetes de profe (SPEC §9 y docs/CONTROL.md §1.3): cada profe crea hasta 20 paquetes con hasta 200 preguntas y
// puede ponerlos en la tienda. Un alumno con paquetes de antes solo los puede ver, descargar y borrar.
// Quién puede JUGAR un paquete lo decide accessOf(): su autor siempre; los demás profes, si está encendido; un alumno,
// si lo tiene y está encendido. Solo el autor ve las respuestas en el editor.
// En partidas llevan ids 'custom:<id>': este servicio se registra como proveedor de preguntas en services/questions.
// Para otros módulos del servidor: listPlayable(userId), describe(packId, userId), requirePlayable(userId, packId),
// isTracked / isReviewable / lookOf (packId) y questions.pickQuestions({ userId, packIds: ['custom:7'] }).
import { CONTROL, GAME_NAME } from '../../shared/constants.js';
import { FORMAT_KEYS, isNewFormat } from '../../shared/formats.js';
import { HANDS_KEYS, isHands, solutionOf } from '../../shared/hands.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { parseJson } from '../db/index.js';
import { toIso } from '../lib/dates.js';
import { CUSTOM_LIMITS, DEFAULT_LOOK, PLANET_STYLES, normalizeText, validateMeta, validateQuestion } from './custom/validate.js';
import { CSV_COLUMNS, CSV_EXTRA_COLUMNS, CsvError, csvToQuestions, questionsToCsv } from './custom/csv.js';
import { assertTeacher, reasonError } from './groups/common.js';

export const CUSTOM_PREFIX = 'custom';
export const EXPORT_FORMAT = 'trivigalaxia-pack';
const IMPORT_FORMATS = ['json', 'csv'];
const IMPORT_MODES = ['append', 'replace'];
const COPY_PREFIX = 'Copia de ';
/** Los tipos que admite la columna `t` (migración 460). */
const COLUMN_TYPES = ['multiple', 'truefalse', 'match', 'order', 'write'];
/**
 * Tocar el mapa, poner el reloj y pagar llegaron después y no hizo falta rehacer la tabla: su fila lleva `write` en la columna `t` y el tipo de verdad
 * en `extra.t`. Hay que leer el tipo con contentOf(), nunca de la columna. Así también las entiende la versión de antes, si hay que volver a ella
 * (docs/FORMATOS.md §5): lee lo de `extra` por encima de lo demás.
 */
const STAND_IN = 'write';
/** Lo de los formatos nuevos que se guarda junto en la columna `extra`: lo que no tiene columna propia. */
const EXTRA_KEYS = [...new Set(Object.values(FORMAT_KEYS).flat())].filter((key) => !['o', 'a', 'oi'].includes(key));
/** Listas con una imagen por respuesta o por tarjeta. */
const CARD_PICTURES = ['oi', 'li', 'ri'];
const OWN_PACK_KEY = 'assignments:ownPack', OWN_PACK_NAME = 'Mis preguntas';   // docs/DEBERES.md §4.1
const pictureKeys = (question) => ['img', ...CARD_PICTURES].filter((key) => question[key]);
const TEACHER_ONLY = 'Crear y cambiar paquetes es cosa de profes. La cuenta de profe se activa en la Zona de adultos.';
const PACK_OFF = 'Tu profe ha apagado este paquete por ahora.';
const PACK_OFF_TEACHER = 'Ese paquete está apagado. Enciéndelo en el Panel del profe.';

const publicId = (id) => `${CUSTOM_PREFIX}:${id}`;
/** Entre qué textos caen los ids de las preguntas de un paquete ('custom:12:…'): «;» es la letra que va detrás de «:». */
const questionRange = (packId) => ({ from: `${packId}:`, to: `${packId};` });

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
  const QUESTION_COLUMNS = 'id, pack_id AS packId, position, d, t, q, o, a, x, img, alt, oi, extra, snd, say';
  // Cada paquete, con su autor: si deja de ser profe, sus paquetes se comportan como apagados.
  const PACKS = 'SELECT p.*, u.username AS author, u.is_teacher AS author_teacher FROM custom_packs p JOIN users u ON u.id = p.user_id';
  const sql = {
    listPacks: db.prepare(`${PACKS} WHERE p.user_id = ? ORDER BY p.id`),
    getPack: db.prepare(`${PACKS} WHERE p.id = ?`),
    published: db.prepare(`${PACKS} WHERE p.store_since IS NOT NULL AND u.is_teacher = 1 ORDER BY p.store_since, p.id`),
    bought: db.prepare(`${PACKS} JOIN owned_custom_packs o ON o.pack_id = p.id WHERE o.user_id = ? ORDER BY o.acquired_at, p.id`),
    owns: db.prepare('SELECT 1 FROM owned_custom_packs WHERE user_id = ? AND pack_id = ?'),
    countOwners: db.prepare('SELECT COUNT(*) AS n FROM owned_custom_packs WHERE pack_id = ?'),
    payments: db.prepare('SELECT user_id AS userId, price_paid AS paid FROM owned_custom_packs WHERE pack_id = ? ORDER BY user_id'),
    addOwner: db.prepare('INSERT INTO owned_custom_packs (user_id, pack_id, price_paid, acquired_at) VALUES (?, ?, ?, ?)'),
    setStore: db.prepare('UPDATE custom_packs SET store_on = @on, store_price = @price, store_since = @since WHERE id = @id'),
    // Restos de un paquete (o de una de sus preguntas) en lo que se guarda de cada alumno. Las tres tablas son grandes y su
    // clave empieza por el jugador: se busca jugador a jugador en vez de recorrerlas enteras (borrar bloquea el servidor).
    clearStats: db.prepare('DELETE FROM answer_stats WHERE user_id IN (SELECT id FROM users) AND pack_id = ?'),
    clearWrong: db.prepare('DELETE FROM wrong_answers WHERE user_id IN (SELECT id FROM users) AND question_id > @from AND question_id < @to'),
    clearSeen: db.prepare('DELETE FROM seen_questions WHERE user_id IN (SELECT id FROM users) AND question_id > @from AND question_id < @to'),
    clearReports: db.prepare('DELETE FROM question_reports WHERE question_id > @from AND question_id < @to'),
    clearReportsQuestion: db.prepare('DELETE FROM question_reports WHERE question_id = ?'),
    closeReportsQuestion: db.prepare('UPDATE question_reports SET closed_at = ? WHERE question_id = ? AND closed_at IS NULL'),
    clearWrongQuestion: db.prepare('DELETE FROM wrong_answers WHERE user_id IN (SELECT id FROM users) AND question_id = ?'),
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
    countSounds: db.prepare('SELECT COUNT(*) AS n FROM custom_questions WHERE pack_id = ? AND snd IS NOT NULL'),
    // Las que valen para la Escalera estelar (docs/ESCALERA.md §4.3): de cuatro opciones y sin sonido.
    countLadder: db.prepare("SELECT d, COUNT(*) AS n FROM custom_questions WHERE pack_id = ? AND t = 'multiple' AND snd IS NULL GROUP BY d"),
    levelsOf: db.prepare('SELECT DISTINCT d FROM custom_questions WHERE pack_id = ?'),
    lastPosition: db.prepare('SELECT COALESCE(MAX(position), 0) AS n FROM custom_questions WHERE pack_id = ?'),
    insertQuestion: db.prepare(`INSERT INTO custom_questions (pack_id, position, d, t, q, o, a, x, img, alt, oi, extra, snd, say, created_at, updated_at)
      VALUES (@packId, @position, @d, @t, @q, @o, @a, @x, @img, @alt, @oi, @extra, @snd, @say, @now, @now)`),
    updateQuestion: db.prepare('UPDATE custom_questions SET d = @d, t = @t, q = @q, o = @o, a = @a, x = @x, img = @img, alt = @alt, oi = @oi, extra = @extra, snd = @snd, say = @say, updated_at = @now WHERE id = @id'),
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

  /** Nombre, aspecto y número de preguntas: lo que puede ver cualquiera que vea el paquete. */
  function baseView(row, counts = countsOf(row.id)) {
    return {
      id: row.id,
      packId: publicId(row.id),
      name: row.name,
      description: row.description,
      emoji: row.emoji,
      colors: parseJson(row.colors, null) ?? [row.color, ...DEFAULT_LOOK.colors.slice(1)],
      style: row.style,
      questionCount: counts[1] + counts[2] + counts[3],
      questionCounts: counts,
      soundCount: sql.countSounds.get(row.id).n, // de esas, las que llevan sonido
    };
  }

  /** ¿Le quedan preguntas para jugar? Con los sonidos apagados en el Panel del profe, las que los llevan no cuentan. */
  const usableCount = (pack) => pack.questionCount - (ctx.services.control.isSoundsOn() ? 0 : pack.soundCount);
  const hasEnough = (pack) => usableCount(pack) >= CUSTOM_LIMITS.minQuestionsToPlay;
  /** ¿No se puede jugar solo porque las de sonido están apagadas? */
  const isMuted = (pack) => !hasEnough(pack) && pack.questionCount >= CUSTOM_LIMITS.minQuestionsToPlay;
  const mutedError = (pack, isTeacher) => errors.locked(isTeacher
    ? `Casi todas las preguntas de «${pack.name}» llevan sonido, y están apagadas. Enciéndelas en el Panel del profe.`
    : `Casi todas las preguntas de «${pack.name}» llevan sonido, y tu profe las ha apagado por ahora.`, { reason: 'sounds_off', packId: publicId(pack.id) });

  const priceOf = (row) => row.store_price ?? CONTROL.packPriceDefault;
  const ownersOf = (packId) => sql.countOwners.get(packId).n;

  /** ¿Está encendido para los demás? Hace falta que su autor siga siendo profe. */
  const isOn = (row) => row.store_on === 1 && row.author_teacher === 1;

  /** Resumen de un paquete (sin preguntas) para su autor, con su estado en la tienda. */
  function toSummary(row, counts) {
    const base = baseView(row, counts);
    const missing = Math.max(0, CONTROL.storeMinQuestions - base.questionCount);
    return {
      ...base,
      playable: row.author_teacher === 1 && hasEnough(base),
      store: { on: isOn(row), price: priceOf(row), owners: ownersOf(row.id), since: toIso(row.store_since), canPublish: row.author_teacher === 1 && missing === 0, missing },
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
  }

  /** Paquete de la tienda como lo ven los profes en su panel (StorePack de docs/CONTROL.md §4). */
  const toStorePack = (row, viewerId) => ({
    ...baseView(row), price: priceOf(row), on: isOn(row), owners: ownersOf(row.id), author: row.author, mine: row.user_id === viewerId,
  });

  /** El tipo y lo suyo (opciones, respuesta, tarjetas, mapa…), las imágenes y el sonido, con la forma de las preguntas internas: solo las claves que tenga. */
  function contentOf(row) {
    const answer = parseJson(row.a);
    return {
      t: row.t, // el de `extra`, si lo hay, va por encima (STAND_IN)
      ...(row.o && { o: parseJson(row.o, []) }), ...(answer !== null && { a: answer }), ...parseJson(row.extra, {}),
      ...ctx.services.images.copyOf({ img: row.img, alt: row.alt, oi: parseJson(row.oi, null) }), ...ctx.services.sounds.copyOf(row),
    };
  }

  /**
   * Pregunta tal como la ve su autor en el editor: con la respuesta y con las referencias de sus imágenes y de su sonido. Las tarjetas van,
   * además, listas para enseñarlas (left, right, items), en el orden en que las escribió. Al tocar, `map` es la clave del mapa, y para enseñarlo van
   * `mapView`, `correct` y `names`; al poner el reloj y al pagar, `hands` y `solution`.
   */
  const toEditorQuestion = (row) => editorView({ ...contentOf(row), d: row.d, q: row.q, x: row.x }, { id: row.id, position: row.position });

  /** Lo mismo con cualquier pregunta interna, también las del juego (docs/AVISOS.md §4.2). @param {object} q @param {{ id: number|string, position: number|null }} place */
  function editorView({ id: _, packId, ...question }, { id, position }) {
    const { images, sounds } = ctx.services;
    return {
      id, position, d: question.d, t: question.t, q: question.q, o: null, a: null, x: question.x,
      img: null, alt: '', oi: null, snd: null, say: '', ...images.cards(question), ...question, ...images.fields(question), ...sounds.fields(question), ...taskOf(question),
    };
  }

  /** Lo que hace falta para enseñar una de tocar o de hacer con su respuesta, solo a su autor. */
  function taskOf(question) {
    const { maps } = ctx.services;
    if (question.t === 'tap') return { map: question.map, mapView: maps.fields(question).map, correct: maps.correct(question), names: maps.texts(question) };
    return isHands(question) ? { solution: solutionOf(question) } : {};
  }

  /** Pregunta interna para los motores de partida (misma forma que las de los planetas oficiales). */
  function toGameQuestion(row) {
    return { id: `${publicId(row.packId)}:${row.id}`, packId: publicId(row.packId), d: row.d, q: row.q, x: row.x, ...contentOf(row) };
  }

  /** Pregunta en el formato de los archivos (el mismo de content/packs, sin id). */
  const toPortable = (row) => { const { t, ...content } = contentOf(row); return { d: row.d, t, q: row.q, ...content, x: row.x }; };

  // ───────────────────────── acceso ─────────────────────────

  /** Crear, editar, importar, duplicar y vender: solo cuentas de profe, comprobado en cada operación. */
  const assertAuthor = (userId) => assertTeacher(ctx.services.users.getById(userId), TEACHER_ONLY);

  /**
   * Qué puede hacer un jugador con un paquete a la hora de JUGAR:
   *   'ok'       puede usarlo: es suyo (y sigue siendo profe), está encendido y es profe, o lo tiene y está encendido
   *   'off'      lo tiene (o es profe y lo ve en su panel), pero está apagado
   *   'buy'      está en la tienda y todavía no lo tiene
   *   'old'      es un paquete que hizo un alumno antes de que fueran cosa de profes: ya no se juega
   *   null       para él no existe
   */
  function accessOf(row, userId) {
    if (!row || userId === null || userId === undefined) return null;
    if (row.user_id === userId) return row.author_teacher ? 'ok' : 'old';
    if (ctx.services.access.opensAll(userId)) {
      if (isOn(row)) return 'ok';
      return row.store_since !== null && row.author_teacher ? 'off' : null;
    }
    if (sql.owns.get(userId, row.id)) return isOn(row) ? 'ok' : 'off';
    return isOn(row) ? 'buy' : null;
  }

  /** Fila de un paquete por su id de partida ('custom:12'), o null. */
  function rowOf(publicPackId) {
    const ids = parseIds(publicPackId, 1);
    return ids ? sql.getPack.get(ids[0]) ?? null : null;
  }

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
    assertAuthor(userId);
    const meta = validateMeta(input);
    if (!meta.ok) throw validationError(meta);
    return ctx.tx(() => toSummary(sql.getPack.get(insertPack(userId, meta.value))));
  }

  /** Cambia nombre, descripción, emoji, colores o estilo (solo las claves enviadas). */
  function update(userId, packId, input) {
    assertAuthor(userId);
    const patch = validateMeta(input, { partial: true });
    if (!patch.ok) throw validationError(patch);
    if (!Object.keys(patch.value).length) throw errors.validation('No has cambiado nada.');
    const pack = ctx.tx(() => {
      const current = baseView(ownedRow(userId, packId));
      sql.updatePack.run({ id: packId, ...packParams({ ...current, ...patch.value }), now: ctx.now() });
      return toSummary(sql.getPack.get(packId));
    });
    if (pack.store.on) ctx.services.control.announce(); // los alumnos lo están viendo en la tienda
    return pack;
  }

  /**
   * Borra un paquete devolviendo a cada alumno las monedas que pagó y limpiando sus restos (repaso, vistas y
   * estadísticas). Las partidas en marcha se quedan antes con su copia de las preguntas. Llamar DENTRO de una transacción.
   * @returns {number} a cuántos alumnos se les han devuelto monedas
   */
  function removeRow(row) {
    const id = publicId(row.id);
    keepForRunningGames(row.id);
    const paid = sql.payments.all(row.id).filter((payment) => payment.paid > 0);
    for (const { userId, paid: coins } of paid) ctx.services.wallet.addCoins(userId, coins, `pack_refund:${id}`);
    sql.clearStats.run(id);
    sql.clearWrong.run(questionRange(id));
    sql.clearSeen.run(questionRange(id));
    sql.clearReports.run(questionRange(id));
    sql.deletePack.run(row.id); // las preguntas y las compras caen por ON DELETE CASCADE
    return paid.length;
  }

  /** @returns {{ ok: true, refunded: number }} refunded = alumnos que han recuperado sus monedas */
  function remove(userId, packId) {
    const { visible, refunded } = ctx.tx(() => {
      const row = ownedRow(userId, packId);
      return { visible: isOn(row) || ownersOf(row.id) > 0, refunded: removeRow(row) };
    });
    if (visible) ctx.services.control.announce();
    else ctx.services.control.applyChange(); // su autor puede tenerlo puesto en una sala en espera
    return { ok: true, refunded };
  }

  /**
   * Se borra la cuenta del autor: sus paquetes se van con ella, pero antes se devuelven las monedas.
   * Llamar DENTRO de la transacción que borra la cuenta y ANTES de borrar la fila de users.
   * @returns {boolean} si algún alumno los tenía o los estaba viendo (hay que avisar después con control.announce)
   */
  function removeAllOf(userId) {
    const rows = sql.listPacks.all(userId);
    const visible = rows.some((row) => isOn(row) || ownersOf(row.id) > 0);
    for (const row of rows) removeRow(row);
    return visible;
  }

  // ───────────────────────── tienda ─────────────────────────

  /** Lo que hace falta para encenderlo: preguntas suficientes y un nombre y una descripción que pasen el filtro de hoy. */
  function assertPublishable(row) {
    const pack = baseView(row);
    const missing = CONTROL.storeMinQuestions - pack.questionCount;
    if (missing > 0) {
      throw reasonError('not_enough_questions', `Para ponerlo en la tienda ${missing === 1 ? 'falta 1 pregunta' : `faltan ${missing} preguntas`}: hacen falta al menos ${CONTROL.storeMinQuestions}.`,
        { min: CONTROL.storeMinQuestions, count: pack.questionCount, missing });
    }
    const meta = validateMeta({ name: pack.name, description: pack.description }, { partial: true });
    if (!meta.ok) throw validationError(meta);
  }

  /** Guarda el estado de la tienda y avisa a todos si los alumnos van a notar algo. */
  function saveStore(row, { on, price }) {
    if (on && !row.store_on) assertPublishable(row);
    const changed = on !== Boolean(row.store_on) || price !== row.store_price;
    if (changed) sql.setStore.run({ id: row.id, on: on ? 1 : 0, price, since: row.store_since ?? (on ? ctx.now() : null) });
    return changed && (on || row.store_on === 1);
  }

  /**
   * Pone precio al paquete y lo enciende o lo apaga en la tienda (solo su autor). Cambiar el precio solo afecta a las
   * compras nuevas. Lo que no venga en `input` se queda como estaba.
   * @param {{ on?: boolean, price?: number }} input
   */
  function setStore(userId, packId, input) {
    assertAuthor(userId);
    const body = v.object(input);
    const visible = ctx.tx(() => {
      const row = ownedRow(userId, packId);
      return saveStore(row, {
        on: v.boolean(body.on, 'en la tienda', { field: 'on', default: Boolean(row.store_on) }),
        price: v.int(body.price, 'precio', { field: 'price', min: 0, max: CONTROL.packPriceMax, default: priceOf(row) }),
      });
    });
    if (visible) ctx.services.control.announce();
    return toSummary(sql.getPack.get(packId));
  }

  /**
   * Cualquier profe enciende o apaga desde su panel un paquete que ya ha estado en la tienda (ponerlo la primera vez y
   * con qué precio lo decide su autor).
   */
  function switchStore(teacherId, packId, on) {
    const visible = ctx.tx(() => {
      const row = Number.isInteger(packId) ? sql.getPack.get(packId) : null;
      if (!row || row.store_since === null || !row.author_teacher) throw errors.notFound('No encontramos ese paquete.');
      return saveStore(row, { on, price: row.store_price });
    });
    if (visible) ctx.services.control.announce();
    return toStorePack(sql.getPack.get(packId), teacherId);
  }

  /** Paquetes de todos los profes que están o han estado en la tienda (Panel del profe). */
  const storePacks = (viewerId) => sql.published.all().map((row) => toStorePack(row, viewerId));

  /**
   * Paquetes de profe que ve un jugador junto a los planetas. Alumno: los encendidos y los que ya tiene (`off` si están
   * apagados, o si con los sonidos apagados se quedan sin preguntas: esos tampoco se venden). Profe: los suyos que ya se pueden jugar y los que están o han estado en la tienda; no le hace falta comprarlos.
   * `ladderCount`: cuántas de sus preguntas valen para la Escalera estelar (hacen falta 15 entre todo lo elegido): las de cuatro
   * opciones, sin sonido y de una dificultad que el profe tenga encendida, que son las que el motor puede servir. Si el paquete
   * no tiene NINGUNA pregunta de una dificultad encendida, cuentan todas: es la excepción de questions.pickQuestions para los
   * paquetes de profe (mejor lo que haya que una partida vacía), y sin ella «preparar» decía «no hay ninguna» y la partida empezaba.
   */
  function teacherPacks(user) {
    const levels = ctx.services.control.difficultyLimit();
    const ladderCount = (packId) => {
      const on = levels && sql.levelsOf.all(packId).some((row) => levels.includes(row.d)) ? levels : null;
      return sql.countLadder.all(packId).reduce((sum, row) => sum + (!on || on.includes(row.d) ? row.n : 0), 0);
    };
    const rows = new Map(sql.published.all().map((row) => [row.id, row]));
    for (const row of user.isTeacher ? sql.listPacks.all(user.id) : sql.bought.all(user.id)) rows.set(row.id, row);
    const list = [];
    for (const row of rows.values()) {
      const access = accessOf(row, user.id);
      if (access === null || access === 'old') continue;
      const { owners, ...pack } = toStorePack(row, user.id);
      if (pack.questionCount < CUSTOM_LIMITS.minQuestionsToPlay && access !== 'off') continue;
      const muted = !user.isTeacher && isMuted(pack);
      if (muted && access === 'buy') continue;
      list.push({ ...pack, ladderCount: ladderCount(row.id), owned: access !== 'buy', off: access === 'off' || muted });
    }
    return list.sort((a, b) => a.id - b.id);
  }

  /** Precio en monedas para comprarlo, o el error que toque: no existe, ya es suyo, no le hace falta o está apagado. */
  function requireBuyable(userId, publicPackId) {
    const row = rowOf(publicPackId);
    if (!row || (row.store_since === null && row.user_id !== userId)) throw errors.notFound('Ese paquete no está en la tienda.');
    if (row.user_id === userId) throw errors.alreadyOwned('¡Ese paquete lo has hecho tú!');
    if (ctx.services.access.opensAll(userId)) throw errors.alreadyOwned('A los profes no les hace falta comprar paquetes.');
    if (sql.owns.get(userId, row.id)) throw errors.alreadyOwned('¡Ese paquete ya es tuyo!');
    if (!isOn(row)) throw errors.locked(PACK_OFF, { reason: 'pack_off', packId: publicPackId });
    const pack = baseView(row);
    if (isMuted(pack)) throw mutedError(pack, false);
    return { price: priceOf(row) };
  }

  /** Apunta la compra con lo que ha pagado (es lo que se devuelve si se borra). Llamar DENTRO de la transacción de la compra. */
  function addOwner(userId, publicPackId, pricePaid) {
    sql.addOwner.run(userId, rowOf(publicPackId).id, pricePaid, ctx.now());
  }

  /** Nombre para una copia, sin pasarse del máximo: «Copia de Mis ríos». */
  const copyName = (name) => `${COPY_PREFIX}${name}`.slice(0, CUSTOM_LIMITS.nameMax).trim();

  /** Duplica un paquete con todas sus preguntas. */
  function duplicate(userId, packId) {
    assertAuthor(userId);
    return ctx.tx(() => {
      const source = baseView(ownedRow(userId, packId));
      const copyId = insertPack(userId, { ...source, name: copyName(source.name) });
      sql.listQuestions.all(packId).forEach((row, index) => insertQuestion(copyId, toPortable(row), index + 1));
      return toSummary(sql.getPack.get(copyId));
    });
  }

  // ───────────────────────── preguntas ─────────────────────────

  /** Pregunta validada → columnas. Lo de los formatos nuevos que no tiene columna propia va junto en `extra`, y también el tipo si la columna no lo admite. */
  function questionParams(question) {
    const extra = Object.fromEntries(EXTRA_KEYS.filter((key) => question[key] !== undefined).map((key) => [key, question[key]]));
    const known = COLUMN_TYPES.includes(question.t);
    if (!known) extra.t = question.t;
    return {
      d: question.d, t: known ? question.t : STAND_IN, q: question.q, o: question.o ? JSON.stringify(question.o) : null, a: JSON.stringify(question.a ?? null), x: question.x,
      img: question.img ?? null, alt: question.alt || null, oi: question.oi ? JSON.stringify(question.oi) : null,
      extra: Object.keys(extra).length ? JSON.stringify(extra) : null, snd: question.snd ?? null, say: question.snd ? question.say : null, now: ctx.now(),
    };
  }

  const insertQuestion = (packId, question, position) => Number(sql.insertQuestion.run({ packId, position, ...questionParams(question) }).lastInsertRowid);

  /**
   * Para no repetir: el enunciado normalizado, sus imágenes y su sonido («¿Qué animal es?» vale varias veces, con otro dibujo o
   * sonido cada una). En los formatos nuevos, también el tipo y las tarjetas («Ordena de menor a mayor» vale con otros números), el mapa y desde dónde
   * se mira, o lo que hay que poner o pagar (con otro monedero, u otro salto del reloj, es la misma).
   */
  function questionKey(question) {
    const { t, q, img, oi, l, r, li, ri, o, snd } = question;
    const pictures = [img ?? '', ...(oi ?? []), ...(snd ? [snd] : [])];
    if (!isNewFormat(t)) return [normalizeText(q), ...pictures].join('\n');
    if (t === 'tap') return [normalizeText(q), ...pictures, t, question.map, question.pin ?? '', question.look ?? ''].join('\n');
    if (isHands(question)) return [normalizeText(q), ...pictures, t, JSON.stringify(HANDS_KEYS[t].filter((key) => !['purse', 'step', 'from'].includes(key)).map((key) => question[key] ?? null))].join('\n');
    const pairs = l?.map((text, i) => [text, r[i], li?.[i], ri?.[i]].map((part) => normalizeText(part ?? '')).join('=')).sort();
    return [normalizeText(q), ...pictures, t, ...(pairs ?? o?.map(normalizeText) ?? [])].join('\n');
  }
  /** La de una pregunta que llega de un archivo sin su grabación: solo es la misma si también lo son las respuestas. */
  const lostKey = (question) => `${questionKey({ ...question, snd: null })}\n${JSON.stringify([question.o ?? null, question.a ?? null])}`;
  const keysOf = (question) => [questionKey(question), lostKey(question)];
  const existingKeys = (packId, exceptId = null) => new Set(sql.listQuestions.all(packId).filter((row) => row.id !== exceptId).flatMap((row) => keysOf(toPortable(row))));

  /** Las reglas de una pregunta y, además, que las imágenes y el sonido los pueda usar ese profe. */
  const checkQuestion = (userId, input) => validateQuestion(input, (ref) => ctx.services.images.check(userId, ref), (ref) => ctx.services.sounds.check(userId, ref), ctx.services.maps.check);

  function parseQuestion(userId, input) {
    const result = checkQuestion(userId, input);
    if (!result.ok) throw validationError(result);
    return result.value;
  }

  const duplicateError = () => errors.conflict('Esa pregunta ya está en el paquete.', { field: 'q', reason: 'duplicate_question' });
  const fullError = () => errors.conflict(`Un paquete puede tener como mucho ${CUSTOM_LIMITS.maxQuestions} preguntas.`, { reason: 'max_questions', max: CUSTOM_LIMITS.maxQuestions });

  /**
   * Las partidas en marcha terminan con las preguntas que tenían: antes de cambiar o borrar alguna, services/games.js
   * guarda una copia dentro de las partidas que usan este paquete.
   */
  const keepForRunningGames = (packId) => ctx.services.games?.keepPackQuestions(publicId(packId), () => sql.listQuestions.all(packId).map(toGameQuestion));

  /** Encendido en la tienda no puede bajar del mínimo de preguntas. Se comprueba después del cambio: si falla, se deshace todo. */
  function assertStoreMinimum(packId) {
    if (!sql.getPack.get(packId).store_on || sql.countQuestions.get(packId).n >= CONTROL.storeMinQuestions) return;
    throw errors.conflict(`Mientras está en la tienda, el paquete necesita al menos ${CONTROL.storeMinQuestions} preguntas. Apágalo antes en la tienda o añade otras.`,
      { reason: 'store_min_questions', min: CONTROL.storeMinQuestions });
  }

  /** Añade una pregunta al final. Devuelve { question, pack }. */
  function addQuestion(userId, packId, input) {
    assertAuthor(userId);
    const question = parseQuestion(userId, input);
    return ctx.tx(() => {
      ownedRow(userId, packId);
      if (sql.countQuestions.get(packId).n >= CUSTOM_LIMITS.maxQuestions) throw fullError();
      if (existingKeys(packId).has(questionKey(question))) throw duplicateError();
      const id = insertQuestion(packId, question, sql.lastPosition.get(packId).n + 1);
      sql.touchPack.run(ctx.now(), packId);
      return { question: toEditorQuestion(sql.getQuestion.get(id, packId)), pack: toSummary(sql.getPack.get(packId)) };
    });
  }

  /**
   * Guarda una pregunta escrita al mandar deberes en «Mis preguntas», un paquete normal que se crea la primera vez (docs/DEBERES.md §4.1). Lleno, sigue en
   * «Mis preguntas 2». Si lo borra, se hace otro. @returns {{ question: object, pack: object }} como addQuestion
   */
  function addOwnQuestion(userId, input) {
    const { users } = ctx.services;
    return ctx.tx(() => {
      assertAuthor(userId);
      let row = sql.getPack.get(users.getData(userId, OWN_PACK_KEY, 0));
      if (row?.user_id !== userId || sql.countQuestions.get(row.id).n >= CUSTOM_LIMITS.maxQuestions) {
        const taken = new Set(list(userId).map(({ name }) => name));
        let name = OWN_PACK_NAME;
        for (let n = 2; taken.has(name); n += 1) name = `${OWN_PACK_NAME} ${n}`;
        const { id } = create(userId, { name });
        users.setData(userId, OWN_PACK_KEY, id);
        row = { id };
      }
      return addQuestion(userId, row.id, input);
    });
  }

  /** Sustituye una pregunta entera. Devuelve { question, pack }. */
  function updateQuestion(userId, packId, questionId, input) {
    assertAuthor(userId);
    const question = parseQuestion(userId, input);
    return ctx.tx(() => {
      ownedQuestion(userId, packId, questionId);
      if (existingKeys(packId, questionId).has(questionKey(question))) throw duplicateError();
      keepForRunningGames(packId);
      sql.updateQuestion.run({ id: questionId, ...questionParams(question) });
      sql.closeReportsQuestion.run(ctx.now(), `${publicId(packId)}:${questionId}`); // ya la ha mirado (docs/AVISOS.md)
      sql.touchPack.run(ctx.now(), packId);
      return { question: toEditorQuestion(sql.getQuestion.get(questionId, packId)), pack: toSummary(sql.getPack.get(packId)) };
    });
  }

  function removeQuestion(userId, packId, questionId) {
    assertAuthor(userId);
    return ctx.tx(() => {
      ownedQuestion(userId, packId, questionId);
      keepForRunningGames(packId);
      sql.deleteQuestion.run(questionId);
      assertStoreMinimum(packId);
      sql.clearWrongQuestion.run(`${publicId(packId)}:${questionId}`); // ya no se puede repasar
      sql.clearReportsQuestion.run(`${publicId(packId)}:${questionId}`);
      // Sin huecos: las posiciones son siempre 1..n.
      sql.listQuestions.all(packId).forEach((row, index) => { if (row.position !== index + 1) sql.setPosition.run(index + 1, row.id); });
      sql.touchPack.run(ctx.now(), packId);
      return { ok: true, pack: toSummary(sql.getPack.get(packId)) };
    });
  }

  /** Reordena las preguntas: `order` debe traer TODOS los ids del paquete, una vez cada uno. */
  function reorder(userId, packId, order) {
    assertAuthor(userId);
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
   * @returns {{ valid: object[], rowErrors: Array<{ row: number, field?: string, message: string }>, soundsLost: number[] }}
   *          soundsLost = filas buenas que llevaban una grabación, que no viaja en el archivo
   */
  function checkEntries(userId, entries, keys, room) {
    const valid = [];
    const rowErrors = [];
    const soundsLost = [];
    for (const entry of entries) {
      const result = entry.error ? { ok: false, errors: [{ message: entry.error }] } : checkQuestion(userId, entry.question);
      const lost = Boolean(entry.question?.soundLost) && !entry.question.snd;
      if (!result.ok) {
        rowErrors.push(...result.errors.map((error) => ({ row: entry.row, ...error })));
      } else if (keys.has(lost ? lostKey(result.value) : questionKey(result.value))) {
        rowErrors.push({ row: entry.row, field: 'q', message: 'Esta pregunta está repetida.' });
      } else if (valid.length >= room) {
        rowErrors.push({ row: entry.row, message: `No cabe: un paquete puede tener como mucho ${CUSTOM_LIMITS.maxQuestions} preguntas.` });
      } else {
        for (const key of keysOf(result.value)) keys.add(key);
        valid.push(result.value);
        if (lost) soundsLost.push(entry.row);
      }
    }
    return { valid, rowErrors, soundsLost };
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
   * @returns {{ imported: number, total: number, valid: number, invalid: number, errors: object[], soundsLost: number[], dryRun: boolean, pack: object }}
   */
  function importQuestions(userId, packId, { format, data, mode = 'append', onlyValid = false, dryRun = false, allowEmpty = false }) {
    if (!IMPORT_FORMATS.includes(format)) throw errors.validation('El formato debe ser «json» o «csv».', { field: 'format' });
    if (!IMPORT_MODES.includes(mode)) throw errors.validation('El modo debe ser «append» o «replace».', { field: 'mode' });
    assertAuthor(userId);
    ownedRow(userId, packId);
    const entries = readEntries(format, data);
    if (!entries.length && !allowEmpty) throw errors.validation('El archivo no tiene ninguna pregunta.', { field: 'data', reason: 'unreadable_file' });
    return ctx.tx(() => {
      ownedRow(userId, packId);
      const kept = mode === 'replace' ? 0 : sql.countQuestions.get(packId).n;
      const keys = mode === 'replace' ? new Set() : existingKeys(packId);
      const { valid, rowErrors, soundsLost } = checkEntries(userId, entries, keys, CUSTOM_LIMITS.maxQuestions - kept);
      const invalid = new Set(rowErrors.map((error) => error.row)).size;
      const report = { total: entries.length, valid: valid.length, invalid, errors: rowErrors, soundsLost };
      if (rowErrors.length && !onlyValid && !dryRun) throw importFailed(report);
      const write = !dryRun && valid.length > 0;
      if (write) {
        if (mode === 'replace') {
          keepForRunningGames(packId);
          sql.deleteQuestions.run(packId);
          sql.clearWrong.run(questionRange(publicId(packId))); // las preguntas de antes ya no se pueden repasar
          sql.clearReports.run(questionRange(publicId(packId)));
        }
        const start = sql.lastPosition.get(packId).n;
        valid.forEach((question, index) => insertQuestion(packId, question, start + index + 1));
        assertStoreMinimum(packId);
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
    assertAuthor(userId);
    if (!IMPORT_FORMATS.includes(format)) throw errors.validation('El formato debe ser «json» o «csv».', { field: 'format' });
    const given = Object.fromEntries(Object.entries(extra ?? {}).filter(([, value]) => value !== undefined && value !== null && value !== ''));
    let file = data;
    let metaInput = given;
    if (format === 'json') {
      file = parseJsonFile(data);
      if (!file || typeof file !== 'object' || Array.isArray(file)) throw errors.validation(`El archivo no es un paquete de ${GAME_NAME}.`, { field: 'data', reason: 'unreadable_file' });
      metaInput = { ...file, ...given };
    }
    const meta = validateMeta(metaInput);
    if (!meta.ok) throw validationError(meta);
    if (dryRun) {
      assertRoomForPack(userId);
      const entries = readEntries(format, file);
      if (!entries.length && format === 'csv') throw errors.validation('El archivo no tiene ninguna pregunta.', { field: 'data', reason: 'unreadable_file' });
      const { valid, rowErrors, soundsLost } = checkEntries(userId, entries, new Set(), CUSTOM_LIMITS.maxQuestions);
      const invalid = new Set(rowErrors.map((error) => error.row)).size;
      return { imported: 0, total: entries.length, valid: valid.length, invalid, errors: rowErrors, soundsLost, dryRun: true, pack: null };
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

  /** Las fotos no viajan en los archivos: la pregunta se queda sin esa imagen (si alguna respuesta o tarjeta lleva foto, sin las de todas). */
  function withoutPhotos({ img, alt, ...question }) {
    const { isPhoto } = ctx.services.images;
    const kept = Object.entries(question).filter(([key, refs]) => !CARD_PICTURES.includes(key) || !refs.some(isPhoto));
    return { ...Object.fromEntries(kept), ...(img && !isPhoto(img) && { img, alt }) };
  }

  /** Los sonidos de los profes tampoco viajan, solo los de la biblioteca: `soundLost` lo dice al volver a importar. */
  const withoutAudio = ({ snd, say, ...question }) => ({ ...question, ...(snd && (ctx.services.sounds.isAudio(snd) ? { soundLost: true } : { snd, say })) });

  /**
   * Exporta un paquete. El CSV lleva solo texto; el JSON, además, los dibujos y los sonidos del juego, pero no lo que ha subido el profe.
   * @param {'json'|'csv'} format
   * @returns {{ filename: string, contentType: string, body: string, imagesLost: number, soundsLost: number }} preguntas que han
   *          perdido alguna imagen o el sonido en el archivo
   */
  function exportPack(userId, packId, format) {
    const pack = baseView(ownedRow(userId, packId));
    const questions = sql.listQuestions.all(packId).map(toPortable);
    const withSound = (list) => list.filter((q) => q.snd).length;
    if (format === 'csv') return { filename: fileName(pack.name, 'csv'), contentType: 'text/csv; charset=utf-8', body: questionsToCsv(questions), imagesLost: questions.filter((q) => pictureKeys(q).length).length, soundsLost: withSound(questions) };
    const portable = questions.map((q) => withoutAudio(withoutPhotos(q)));
    const imagesLost = portable.filter((q, i) => pictureKeys(q).length < pictureKeys(questions[i]).length).length;
    const file = { format: EXPORT_FORMAT, version: 1, name: pack.name, description: pack.description, emoji: pack.emoji, colors: pack.colors, style: pack.style, questions: portable };
    return { filename: fileName(pack.name, 'json'), contentType: 'application/json; charset=utf-8', body: JSON.stringify(file, null, 2), imagesLost, soundsLost: withSound(questions) - withSound(portable) };
  }

  // ───────────────────────── uso en partidas (otros módulos) ─────────────────────────

  /** Forma común para salas, deberes y listas (sin preguntas). */
  function toPlayPack(row, userId) {
    const pack = baseView(row);
    return {
      id: pack.packId, name: pack.name, description: pack.description, emoji: pack.emoji, colors: pack.colors, style: pack.style,
      custom: true, mine: row.user_id === userId, questionCount: pack.questionCount, questionCounts: pack.questionCounts, soundCount: pack.soundCount,
      playable: hasEnough(pack),
    };
  }

  /**
   * Datos de un paquete para enseñarlo en una sala (sin preguntas), o null si no existe o ese usuario no lo puede usar.
   * @param {string} publicPackId p. ej. 'custom:12'  @param {number} userId quien lo usa (anfitrión de la sala, profe)
   * @returns {{ id: string, name: string, description: string, emoji: string, colors: string[], style: string, custom: true,
   *            mine: boolean, questionCount: number, questionCounts: object, playable: boolean }|null}
   */
  function describe(publicPackId, userId) {
    const row = rowOf(publicPackId);
    return accessOf(row, userId) === 'ok' ? toPlayPack(row, userId) : null;
  }

  /**
   * Paquetes que ese usuario puede usar ya, con la forma de describe(): los suyos si es profe y los encendidos que tenga
   * (o todos los encendidos, si es profe).
   */
  function listPlayable(userId) {
    const user = ctx.services.users.getById(userId);
    return user ? teacherPacks(user).filter((pack) => !pack.off && pack.owned).map((pack) => describe(pack.packId, userId)) : [];
  }

  /** Lanza un error claro si ese usuario no puede jugar ese paquete; si puede, devuelve describe(). */
  function requirePlayable(userId, publicPackId) {
    const row = rowOf(publicPackId);
    const details = { packId: publicPackId };
    switch (accessOf(row, userId)) {
      case 'ok': break;
      case 'off': throw errors.locked(ctx.services.users.getById(userId).isTeacher ? PACK_OFF_TEACHER : PACK_OFF, { reason: 'pack_off', ...details });
      case 'buy': throw errors.locked('Ese paquete todavía no es tuyo. ¡Está en la tienda!', details);
      case 'old': throw errors.locked('Ese paquete es de antes y ya no se puede jugar. Puedes verlo, descargarlo o borrarlo.', { reason: 'teacher_only', ...details });
      default: throw errors.notFound('No encontramos ese paquete.');
    }
    const pack = toPlayPack(row, userId);
    if (isMuted(pack)) throw mutedError(baseView(row), ctx.services.users.getById(userId).isTeacher);
    if (!pack.playable) {
      throw errors.validation(`«${pack.name}» necesita al menos ${CUSTOM_LIMITS.minQuestionsToPlay} preguntas para poder jugarlo.`, { reason: 'not_playable', packId: pack.id, min: CUSTOM_LIMITS.minQuestionsToPlay });
    }
    return pack;
  }

  /**
   * ¿Puede seguir en una sala que todavía no ha empezado? Encendido vale aunque quien dirige ahora la sala no lo tenga
   * (se lo dejó puesto quien la dirigía antes, como pasa con los planetas); apagado, solo si lo dirige su autor. Y sin los sonidos
   * le tienen que quedar preguntas.
   */
  function isRoomPack(publicPackId, hostUserId) {
    const row = rowOf(publicPackId);
    return Boolean(row) && (isOn(row) || accessOf(row, hostUserId) === 'ok') && (ctx.services.control.isSoundsOn() || hasEnough(baseView(row)));
  }

  /** ¿Se guardan estadísticas de ese paquete? Los de profe que siguen existiendo. */
  const isTracked = (publicPackId) => rowOf(publicPackId)?.author_teacher === 1;

  /** ¿Salen en Repaso sus fallos? No si está apagado (uno que nunca ha estado en la tienda se ha usado en clase o en deberes: sí). */
  function isReviewable(publicPackId) {
    const row = rowOf(publicPackId);
    return row?.author_teacher === 1 && (row.store_since === null || row.store_on === 1);
  }

  /** Nombre y aspecto de un paquete, para quien ya ha contestado preguntas suyas. null si se borró. */
  function lookOf(publicPackId) {
    const row = rowOf(publicPackId);
    if (!row) return null;
    const { packId, name, emoji, colors, style } = baseView(row);
    return { id: packId, name, emoji, colors, style, authorId: row.user_id };
  }

  // Proveedor de preguntas: solo las recibe quien puede jugar el paquete ahora mismo, o una partida individual que ya
  // había empezado (`running`: el permiso se miró al empezarla y lo que está en marcha se termina).
  ctx.services.questions.registerProvider(CUSTOM_PREFIX, {
    getQuestions(publicPackId, { userId, running = false }) {
      if (!running && !describe(publicPackId, userId)?.playable) return null;
      const row = rowOf(publicPackId);
      return row ? sql.listQuestions.all(row.id).map(toGameQuestion).filter((q) => !ctx.services.maps.isGone(q)) : null; // si un mapa se quita del juego, sus preguntas no salen
    },
    // Uso interno de los motores (corregir una pregunta que el propio servidor eligió antes).
    getQuestion(questionId) {
      const ids = parseIds(questionId, 2);
      const row = ids ? sql.getQuestion.get(ids[1], ids[0]) : null;
      return row ? toGameQuestion(row) : null;
    },
  });

  return {
    list, get, create, update, remove, duplicate, editorView,
    addQuestion, addOwnQuestion, updateQuestion, removeQuestion, reorder,
    importQuestions, createFromExport, exportPack,
    describe, listPlayable, requirePlayable, isRoomPack, isTracked, isReviewable, lookOf,
    setStore, switchStore, storePacks, teacherPacks, requireBuyable, addOwner, removeAllOf,
    /** ¿Tiene paquetes? (al dejar de ser profe, o volver a serlo, se apagan o se encienden) */
    hasPacks: (userId) => sql.countPacks.get(userId).n > 0,
    /** Límites y opciones para el editor del cliente. */
    options: () => ({ limits: CUSTOM_LIMITS, styles: PLANET_STYLES, defaults: DEFAULT_LOOK, csvColumns: CSV_COLUMNS, csvExtraColumns: CSV_EXTRA_COLUMNS, photos: ctx.services.images.PHOTO_LIMITS, sounds: ctx.services.sounds.AUDIO_LIMITS }),
    /** Totales del servidor (para administración): { packs, questions }. */
    totals: () => sql.totals.get(),
    LIMITS: CUSTOM_LIMITS,
  };
}
