// Intentos de deberes (docs/CLASES.md §1): lo que enlaza unos deberes con las partidas individuales.
//
// Una partida de deberes es un TRAMO de un intento: juega las preguntas que faltan. Cada respuesta se guarda en el
// intento dentro de la transacción de la jugada, así que salir, caducar o reiniciar el servidor lo deja abierto y la
// siguiente partida sigue donde iba. La partida lleva su propia copia de las preguntas y de lo que necesita para
// terminar (`state.homework`, `state.frozen`): si el profe borra o cierra los deberes, o el alumno sale de la
// clase, el tramo en curso acaba con normalidad. No es un servicio (no exporta fábrica por defecto).
//
// Lo de empezar, seguir y guardar respuesta a respuesta vale igual para los deberes nuevos (docs/DEBERES.md §8.1), con otra tabla: ver
// services/assignments/play.js. Lo demás de este archivo (plazo, mejor nota, 30 monedas) es solo de los de antes.
import { GROUPS } from '../../../shared/constants.js';
import { parseJson } from '../../db/index.js';
import { errors } from '../../lib/errors.js';
import { addDays, gameDay } from '../../lib/dates.js';
import { createRng } from '../../lib/rng.js';
import { percent, reasonError } from './common.js';

const BONUS_KEY = 'homework:bonus'; // user_kv: { day, count, chest? } bonificaciones cobradas ese día, entre los de antes y los nuevos; chest: ya se ha dado el cofre de hoy

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 * @param {object} [source] de dónde salen y dónde se guardan. Por defecto, los deberes de antes
 * @param {string} [source.table]  tabla de los intentos  @param {string} [source.key] columna que dice de qué son
 * @param {string} [source.ref]    con qué nombre viaja el número del intento en `state.homework`
 * @param {string} [source.valid]  condición de los intentos que cuentan
 * @param {(userId: number, id: number) => object} [source.load] lo que se va a hacer: { id, packIds, difficulty, questions, order(repeating), closed, repeatable, info,
 *   refusals: { closed(), done(), gone(pending, open) } }. Lanza si esa persona no puede llegar
 * @param {(entry: object, question: object) => boolean} [source.isBlind] ¿fallada sin tiempo de leerla? Con ella, se cuentan en la columna `blind`
 */
export function createAttempts(ctx, { table = 'homework_attempts', key = 'homework_id', ref = 'attemptId', valid = '1', load = null, isBlind = null } = {}) {
  const { db } = ctx, find = load ?? loadHomework;
  const sql = {
    // Solo si el alumno está en el grupo y la cuenta del profe sigue siendo de profe.
    playable: db.prepare(`SELECT h.id, h.title, h.pack_ids AS packIds, h.packs, h.difficulty, h.question_ids AS questionIds, h.questions, h.question_count AS questionCount,
        h.due_day AS dueDay, h.repeatable, h.closed_at AS closedAt, g.name AS groupName
      FROM homework h JOIN class_groups g ON g.id = h.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
      JOIN class_group_members m ON m.group_id = g.id AND m.user_id = @userId WHERE h.id = @id`),
    dueDay: db.prepare('SELECT due_day AS dueDay FROM homework WHERE id = ?'),
    last: db.prepare(`SELECT id, number, score, question_order AS questionOrder, answers, finished_at AS finishedAt
      FROM ${table} WHERE ${key} = ? AND user_id = ? AND ${valid} ORDER BY number DESC LIMIT 1`),
    numbers: db.prepare(`SELECT MAX(number) AS top, MIN(CASE WHEN ${valid} THEN number END) AS first FROM ${table} WHERE ${key} = ? AND user_id = ?`),
    insert: db.prepare(`INSERT INTO ${table} (${key}, user_id, number, total, started_at, updated_at, question_order)
      VALUES (@id, @userId, @number, @total, @now, @now, @order)`),
    get: db.prepare(`SELECT answers, correct, score FROM ${table} WHERE id = ? AND finished_at IS NULL`),
    save: db.prepare(`UPDATE ${table} SET answers = @answers, correct = @correct, score = @score, updated_at = @now WHERE id = @id`),
    ...(isBlind && { addBlind: db.prepare(`UPDATE ${table} SET blind = blind + 1 WHERE id = ?`) }),
    finish: db.prepare('UPDATE homework_attempts SET finished_at = @now, updated_at = @now, late = @late, total = @total WHERE id = @id AND finished_at IS NULL'),
    bestCorrect: db.prepare('SELECT MAX(correct) AS n FROM homework_attempts WHERE homework_id = ? AND user_id = ? AND finished_at IS NOT NULL'),
  };

  /** Preguntas de unos deberes nuevos en un orden al azar, distinto para cada alumno y sin dos de formato nuevo o con sonido seguidas si se puede (en Tictac y Hucha, sin tres de hacer). */
  function shuffledIds(homework) {
    const types = new Map(parseJson(homework.questions, []).map((q) => [q.id, { t: q.t, snd: q.snd }]));
    const rule = ctx.services.questions.mixOf(parseJson(homework.packIds, []));
    return rule.spread(createRng().shuffle(parseJson(homework.questionIds, [])).map((id) => ({ id, ...types.get(id) }))).map(({ id }) => id);
  }

  /** Unos deberes de los de antes, para gameSetup(). */
  function loadHomework(userId, homeworkId) {
    const homework = sql.playable.get({ id: homeworkId, userId });
    if (!homework) throw errors.notFound('No encontramos esos deberes.');
    return {
      id: homework.id, packIds: parseJson(homework.packIds, []), difficulty: homework.difficulty, questions: parseJson(homework.questions, []),
      order: () => shuffledIds(homework), closed: homework.closedAt !== null, repeatable: Boolean(homework.repeatable),
      info: { id: homework.id, title: homework.title, groupName: homework.groupName, packs: parseJson(homework.packs, []), dueDay: homework.dueDay },
      refusals: {
        closed: () => reasonError('homework_closed', 'Tu profe ya ha cerrado estos deberes.'),
        done: () => reasonError('homework_done', '¡Estos deberes ya están hechos! Solo se pueden hacer una vez.'),
        gone: (pending) => reasonError('homework_gone', `${pending.some(ctx.services.sounds.isGone) ? 'El sonido' : 'El mapa'} de estos deberes ya no está y no se pueden hacer. Díselo a tu profe.`),
      },
    };
  }

  /**
   * Prepara una partida de deberes (la usa services/games.js): sigue el intento abierto o empieza otro.
   * @returns {{ state: object, onCreate: (state: object) => void }} lo que espera games.create()
   */
  function gameSetup(userId, id) {
    const work = find(userId, id), { refusals } = work;
    if (work.closed) throw refusals.closed();
    const last = sql.last.get(work.id, userId);
    const open = last && last.finishedAt === null ? last : null;
    if (last && !open && !work.repeatable) throw refusals.done();

    const order = open ? parseJson(open.questionOrder, []) : work.order(Boolean(last));
    const answered = open ? parseJson(open.answers, []) : [];
    const done = new Set(answered.map((a) => a.id));
    const pending = work.questions.filter((q) => !done.has(q.id));
    // Las que llevan un sonido o un mapa que ya no existe no se pueden contestar: ni salen ni cuentan.
    const { sounds, maps } = ctx.services;
    const playable = pending.filter((q) => !sounds.isGone(q) && !maps.isGone(q));
    if (pending.length && !playable.length) throw refusals.gone(pending, open);
    const wanted = new Set(playable.map((q) => q.id));
    const plan = order.filter((questionId) => wanted.has(questionId));
    const { top, first } = sql.numbers.get(work.id, userId);
    const number = open ? open.number : (top ?? 0) + 1;
    return {
      state: {
        packIds: work.packIds,
        difficulty: work.difficulty,
        plan,
        frozen: Object.fromEntries(playable.map((q) => [q.id, q])),
        homework: {
          ...work.info,
          [ref]: open?.id ?? null,
          attempt: number,
          rewarded: number === (first ?? number), // repetir no da premios: las preguntas ya se conocen
          totalQuestions: answered.length + plan.length,
          answeredBefore: answered.length,
          correctBefore: answered.filter((a) => a.correct).length,
          scoreBefore: open?.score ?? 0,
        },
      },
      onCreate(state) {
        if (open) return;
        state.homework[ref] = Number(sql.insert.run({ id: work.id, userId, number, total: state.homework.totalQuestions, order: JSON.stringify(order), now: ctx.now() }).lastInsertRowid);
      },
    };
  }

  /**
   * Guarda una respuesta en el intento. Llamar DENTRO de la transacción de la jugada. Si el intento ya no existe
   * (deberes o grupo borrados) no hace nada: la partida sigue.
   * @param {object} state estado de la partida  @param {object} entry respuesta corregida (soloEngine.answer)
   */
  function saveAnswer(state, entry) {
    const id = state.homework[ref], row = sql.get.get(id);
    if (!row) return;
    const answers = parseJson(row.answers, []);
    if (answers.some((a) => a.id === entry.id)) return;
    // Las opciones y las tarjetas salen barajadas: se guardan los índices ORIGINALES para poder contar las respuestas de toda la clase. Del mapa, la
    // clave de la zona tocada.
    const question = state.frozen?.[entry.id] ?? ctx.services.questions.getQuestion(entry.id), answer = ctx.services.questions.originalAnswer(entry.order, entry.answer, question);
    answers.push({ id: entry.id, answer, correct: entry.correct, ms: entry.ms });
    sql.save.run({ id, answers: JSON.stringify(answers), correct: row.correct + (entry.correct ? 1 : 0), score: row.score + entry.points, now: ctx.now() });
    if (isBlind?.(entry, question)) sql.addBlind.run(id);
  }

  /**
   * ¿Se cobra hoy la bonificación por terminar? Como mucho en GROUPS.homeworkBonusPerDay deberes al día, de los de antes y de los nuevos.
   * @param {{ chest?: boolean }} [o] chest: los nuevos dan un cofre si hoy no se ha dado ninguno
   * @returns {false|'coins'|'chest'}
   */
  function takeBonus(userId, { chest = false } = {}) {
    const { users } = ctx.services;
    const day = gameDay(ctx.now());
    const saved = users.getData(userId, BONUS_KEY, null);
    // Si el reloj del servidor retrocede un día, sigue valiendo lo ya cobrado: un día no se cobra dos veces
    const today = saved && saved.day >= day && saved.day <= addDays(day, 2) ? saved : { day, count: 0 };
    if (today.count >= GROUPS.homeworkBonusPerDay) return false;
    const first = chest && !today.chest;
    users.setData(userId, BONUS_KEY, { day: today.day, count: today.count + 1, ...((first || today.chest) && { chest: true }) });
    return first ? 'chest' : 'coins';
  }

  /** ¿Puede volver a hacerlos ahora mismo? (siguen ahí, abiertos y repetibles, y él en la clase) */
  function canRepeat(userId, homeworkId) {
    const homework = sql.playable.get({ id: homeworkId, userId });
    return Boolean(homework?.repeatable) && homework.closedAt === null;
  }

  /**
   * Cierra un tramo: si era el último da el intento por terminado. Llamar DENTRO de la transacción de la jugada.
   * Los números salen de la partida (lo que llevaba el intento + este tramo), así valen aunque ya no exista en la base.
   * @param {object} state  @param {{ answered: number, correct: number, score: number, completed: boolean }} stats
   */
  function closeSegment(state, stats) {
    const { userId, homework } = state;
    const answered = homework.answeredBefore + stats.answered;
    const correct = homework.correctBefore + stats.correct;
    const total = homework.totalQuestions;
    const finished = stats.completed && answered > 0 && answered >= total;
    const dueDay = sql.dueDay.get(homework.id)?.dueDay ?? homework.dueDay;
    const late = gameDay(ctx.now()) > dueDay;
    if (finished) sql.finish.run({ id: homework.attemptId, late: late ? 1 : 0, total, now: ctx.now() });
    const best = Math.max(sql.bestCorrect.get(homework.id, userId).n ?? -1, finished ? correct : -1);
    return {
      id: homework.id,
      title: homework.title,
      attempt: homework.attempt,
      finished,
      rewarded: homework.rewarded,
      answered,
      correct,
      total,
      pct: finished ? percent(correct, total) : null,
      bestPct: best >= 0 ? percent(best, total) : null,
      late,
      bonusCoins: 0,
      repeatable: canRepeat(userId, homework.id),
    };
  }

  return { gameSetup, saveAnswer, closeSegment, takeBonus };
}
