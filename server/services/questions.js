// Preguntas: selección evitando repetidas, forma pública SIN la respuesta y corrección.
// Flujo típico de un motor de partida:
//   const picked = questions.pickQuestions({ userId, packIds, difficulty: 2, count: 10 });
//   const { question, key } = questions.toPublicQuestion(picked[0]);   // `question` → cliente; `key` → se guarda en el servidor
//   const result = questions.checkAnswer(picked[0], key, respuestaDelCliente); // { correct, correctAnswer, explanation }
import { errors } from '../lib/errors.js';
import { createRng } from '../lib/rng.js';
import { DIFFICULTY_IDS } from '../../shared/constants.js';

const SEEN_LIMIT = 600; // preguntas recordadas por usuario
const PROVIDER_SEPARATOR = ':';

/**
 * @typedef {object} PublicQuestion  lo ÚNICO de una pregunta que puede ver el cliente antes de contestar
 * @property {string} id
 * @property {string} packId
 * @property {1|2|3|4} d
 * @property {'multiple'|'truefalse'} t
 * @property {string} q
 * @property {string[]|null} options  4 opciones ya barajadas, o null en verdadero/falso
 * @property {{ src: string|null, alt: string, w: number|null, h: number|null }|null} image  imagen de la pregunta
 * @property {Array<{ src: string|null, w: number|null, h: number|null }>|null} optionImages  las de las opciones, barajadas igual que `options`
 */

/**
 * @typedef {object} AnswerKey  mapa interno para corregir (JSON serializable; NUNCA se envía al cliente)
 * @property {string} id         id de la pregunta
 * @property {'multiple'|'truefalse'} t
 * @property {number[]|null} order   order[i] = índice original de la opción servida en la posición i
 * @property {number|boolean} correct  posición correcta en las opciones servidas, o booleano
 */

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createQuestionsService(ctx) {
  const { db } = ctx;
  /** @type {Map<string, { getQuestions: Function, getQuestion?: Function }>} */
  const providers = new Map();
  const sql = {
    seen: db.prepare('SELECT question_id AS id, seen_at AS seenAt FROM seen_questions WHERE user_id = ?'),
    markSeen: db.prepare('INSERT INTO seen_questions (user_id, question_id, seen_at) VALUES (?, ?, ?) ON CONFLICT (user_id, question_id) DO UPDATE SET seen_at = excluded.seen_at'),
    countSeen: db.prepare('SELECT COUNT(*) AS n FROM seen_questions WHERE user_id = ?'),
    trimSeen: db.prepare(`DELETE FROM seen_questions WHERE user_id = ? AND question_id IN (
      SELECT question_id FROM seen_questions WHERE user_id = ? ORDER BY seen_at DESC, question_id LIMIT -1 OFFSET ?)`),
  };

  let staticIndex = null;
  /** Índice id → pregunta de los planetas oficiales (se construye la primera vez). */
  function index() {
    if (!staticIndex) {
      staticIndex = new Map();
      for (const pack of ctx.services.packs.list()) for (const q of pack.questions) staticIndex.set(q.id, q);
    }
    return staticIndex;
  }

  const providerOf = (id) => {
    const cut = typeof id === 'string' ? id.indexOf(PROVIDER_SEPARATOR) : -1;
    return cut > 0 ? providers.get(id.slice(0, cut)) ?? null : null;
  };

  /**
   * Registra un proveedor de preguntas para paquetes que no son planetas oficiales (paquetes propios).
   * Todo packId con la forma '<prefix>:<algo>' (p. ej. 'custom:12') se le pide a él.
   * @param {string} prefix  p. ej. 'custom'
   * @param {{ getQuestions: (packId: string, opts: { userId: number|null, running?: boolean }) => (object[]|null),
   *           getQuestion?: (questionId: string) => (object|null) }} provider
   *        getQuestions devuelve preguntas internas { id, packId, d, t, q, o?, a, x, img?, alt?, oi? } (ids con el mismo prefijo,
   *        p. ej. 'custom:12:345') o null si el paquete no existe / no es accesible para ese usuario. Con `running`
   *        (una partida que ya había empezado) el permiso no se vuelve a mirar.
   */
  function registerProvider(prefix, provider) {
    if (typeof prefix !== 'string' || !/^[a-z]+$/.test(prefix) || typeof provider?.getQuestions !== 'function') throw new TypeError('registerProvider(prefix, { getQuestions })');
    if (providers.has(prefix)) throw new Error(`El proveedor de preguntas «${prefix}» ya está registrado`);
    providers.set(prefix, provider);
  }

  /** Preguntas internas de un paquete (oficial o de proveedor). Lanza 'not_found' si no existe. */
  function questionsOfPack(packId, userId, running) {
    const provider = providerOf(packId);
    const questions = provider ? provider.getQuestions(packId, running ? { userId, running } : { userId }) : ctx.services.packs.get(packId)?.questions;
    if (!questions) throw errors.notFound('Ese planeta no existe.');
    return questions;
  }

  /** Pregunta interna por id (oficial o de proveedor) o null. */
  function getQuestion(questionId) {
    const found = index().get(questionId);
    if (found) return found;
    return providerOf(questionId)?.getQuestion?.(questionId) ?? null;
  }

  function normalizeDifficulties(difficulty) {
    if (difficulty === undefined || difficulty === null || difficulty === 'any') return DIFFICULTY_IDS;
    const wanted = Array.isArray(difficulty) ? difficulty : [difficulty];
    if (!wanted.length || wanted.some((d) => !DIFFICULTY_IDS.includes(d))) throw new TypeError(`dificultad no válida: ${difficulty}`);
    return wanted;
  }

  /**
   * Elige preguntas de los paquetes indicados.
   * Orden de preferencia: (1) no vistas recientemente por el usuario, al azar; (2) vistas, de la más
   * antigua a la más reciente; (3) solo si `fill` es true, preguntas de otras dificultades (primero las
   * más cercanas). Si aun así no hay suficientes devuelve MENOS de `count` (el motor decide qué hacer).
   * No marca las preguntas como vistas: eso lo hace activity.recordAnswer (o markSeen).
   *
   * @param {object} opts
   * @param {number|null} [opts.userId]     jugador (para evitar las vistas); null/omitido = sin historial
   * @param {string[]} opts.packIds         planetas oficiales y/o paquetes de proveedor ('custom:12')
   * @param {1|2|3|4|Array<1|2|3|4>|'any'} [opts.difficulty]  una dificultad, varias o cualquiera
   * @param {number} opts.count
   * @param {string|number} [opts.seed]     con semilla el resultado es determinista para los mismos datos
   *                                        (para el reto diario: semilla + sin userId = iguales para todos)
   * @param {string[]} [opts.excludeIds]    ids que no deben salir (las ya usadas en esta partida)
   * @param {boolean} [opts.avoidSeen=true] false para ignorar el historial de vistas
   * @param {boolean} [opts.fill=false]     completar con otras dificultades si faltan
   * @param {number} [opts.fillMax]         tope de dificultad al completar (p. ej. 3 para no colar Experto)
   * @param {number[]|null} [opts.fillOnly] dificultades encendidas (services/control.js): al completar no se usan otras.
   *                                        Si los paquetes elegidos son propios y no tienen ninguna pregunta de esas
   *                                        dificultades, no se aplica (mejor eso que una partida vacía)
   * @param {'multiple'|'truefalse'} [opts.type] solo preguntas de ese tipo
   * @param {boolean} [opts.running=false]  es para una partida que ya había empezado: vale aunque el profe haya apagado el paquete
   * @param {Record<string, object[]>|null} [opts.pools]  copia propia de las preguntas de algún paquete ({ packId: preguntas })
   * @returns {import('./packs.js').Question[]} preguntas internas (¡con respuesta!)
   */
  function pickQuestions({ userId = null, packIds, difficulty, count, seed, excludeIds = [], avoidSeen = true, fill = false, fillMax = Infinity, fillOnly = null, type, running = false, pools = null }) {
    if (!Array.isArray(packIds) || !packIds.length) throw new TypeError('pickQuestions: packIds vacío');
    if (!Number.isInteger(count) || count < 0) throw new TypeError(`pickQuestions: count no válido (${count})`);
    const wanted = normalizeDifficulties(difficulty);
    const excluded = new Set(excludeIds);
    const rng = createRng(seed);
    const pool = [...new Set(packIds)].flatMap((packId) => pools?.[packId] ?? questionsOfPack(packId, userId, running));
    const all = pool.filter((q) => !excluded.has(q.id) && (!type || q.t === type));
    const seenAt = userId !== null && avoidSeen ? new Map(sql.seen.all(userId).map((r) => [r.id, r.seenAt])) : new Map();

    // Baraja y ordena de forma estable: primero las no vistas, luego las vistas hace más tiempo.
    const ranked = (questions) => rng.shuffle(questions).sort((a, b) => (seenAt.get(a.id) ?? 0) - (seenAt.get(b.id) ?? 0));
    const picked = ranked(all.filter((q) => wanted.includes(q.d))).slice(0, count);
    if (fill && picked.length < count) {
      const distance = (q) => Math.min(...wanted.map((d) => Math.abs(d - q.d)));
      const limit = fillOnly && packIds.every((id) => providerOf(id)) && !pool.some((q) => fillOnly.includes(q.d)) ? null : fillOnly;
      const others = ranked(all.filter((q) => !wanted.includes(q.d) && q.d <= fillMax && (!limit || limit.includes(q.d)))).sort((a, b) => distance(a) - distance(b));
      picked.push(...others.slice(0, count - picked.length));
    }
    return picked;
  }

  /**
   * Convierte una pregunta interna en su forma pública (sin respuesta ni explicación) barajando las
   * opciones, y devuelve aparte la clave para corregir.
   * @param {import('./packs.js').Question} q
   * @param {ReturnType<typeof createRng>} [rng] RNG para el barajado (por defecto aleatorio)
   * @returns {{ question: PublicQuestion, key: AnswerKey }}
   */
  function toPublicQuestion(q, rng = createRng()) {
    const { images } = ctx.services;
    const base = { id: q.id, packId: q.packId, d: q.d, t: q.t, q: q.q };
    if (q.t === 'truefalse') {
      return { question: { ...base, options: null, ...images.fields(q) }, key: { id: q.id, t: q.t, order: null, correct: q.a === true } };
    }
    const order = rng.shuffle(q.o.map((_, i) => i));
    return {
      question: { ...base, options: images.optionTexts(q, order), ...images.fields(q, order) },
      key: { id: q.id, t: q.t, order, correct: order.indexOf(q.a) },
    };
  }

  /** ¿La respuesta tiene el tipo correcto para esta pregunta? (índice 0-3 o booleano) */
  function isValidAnswer(key, answer) {
    if (key.t === 'truefalse') return typeof answer === 'boolean';
    return Number.isInteger(answer) && answer >= 0 && answer < key.order.length;
  }

  /**
   * Corrige una respuesta. `answer`: posición (0-3) en las opciones SERVIDAS, booleano en verdadero/falso,
   * o null/undefined si se acabó el tiempo (cuenta como fallo). Lanza 'validation' si el tipo no cuadra.
   * @param {import('./packs.js').Question} q
   * @param {AnswerKey} key
   * @param {number|boolean|null|undefined} answer
   * @returns {{ correct: boolean, correctAnswer: number|boolean, explanation: string, answered: boolean }}
   */
  function checkAnswer(q, key, answer) {
    if (!q || !key || q.id !== key.id) throw new TypeError('checkAnswer: la clave no corresponde a la pregunta');
    const answered = answer !== null && answer !== undefined;
    if (answered && !isValidAnswer(key, answer)) throw errors.validation('Esa respuesta no es válida.', { field: 'answer' });
    return { correct: answered && answer === key.correct, correctAnswer: key.correct, explanation: q.x ?? '', answered };
  }

  /** Solución de una pregunta para la fase de revelación: { correctAnswer, explanation }. */
  function reveal(q, key) {
    return { correctAnswer: key.correct, explanation: q.x ?? '' };
  }

  /**
   * Comodín 50/50: elige dos opciones INCORRECTAS para eliminar.
   * Lanza 'validation' en verdadero/falso (ahí no existe el 50/50).
   * @returns {number[]} dos posiciones (en las opciones servidas), ordenadas
   */
  function fiftyFifty(q, key, rng = createRng()) {
    if (key.t !== 'multiple') throw errors.validation('El 50/50 no se puede usar en preguntas de verdadero o falso.');
    const wrong = key.order.map((_, position) => position).filter((position) => position !== key.correct);
    return rng.sample(wrong, 2).sort((a, b) => a - b);
  }

  /**
   * Marca preguntas como vistas por el usuario y recorta el historial a las SEEN_LIMIT más recientes.
   * @param {number} userId @param {string[]} questionIds
   */
  function markSeen(userId, questionIds) {
    if (userId === null || userId === undefined || !questionIds?.length) return;
    ctx.tx(() => {
      const t = ctx.now();
      for (const id of questionIds) sql.markSeen.run(userId, id, t);
      if (sql.countSeen.get(userId).n > SEEN_LIMIT + 50) sql.trimSeen.run(userId, userId, SEEN_LIMIT);
    });
  }

  return {
    pickQuestions, toPublicQuestion, checkAnswer, isValidAnswer, reveal, fiftyFifty, getQuestion, markSeen, registerProvider,
    /** ¿El id es de un paquete de proveedor (p. ej. 'custom:12')? */
    isProviderPack: (packId) => providerOf(packId) !== null,
    SEEN_LIMIT,
  };
}
