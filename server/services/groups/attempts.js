// Intentos de deberes (docs/CLASES.md §1): lo que enlaza unos deberes con las partidas individuales.
//
// Una partida de deberes es un TRAMO de un intento: juega las preguntas que faltan. Cada respuesta se guarda en el
// intento dentro de la transacción de la jugada, así que salir, caducar o reiniciar el servidor lo deja abierto y la
// siguiente partida sigue donde iba. La partida lleva su propia copia de las preguntas y de lo que necesita para
// terminar (`state.homework`, `state.frozen`): si el profe borra o cierra los deberes, o el alumno sale de la
// clase, el tramo en curso acaba con normalidad. No es un servicio (no exporta fábrica por defecto).
import { GROUPS } from '../../../shared/constants.js';
import { parseJson } from '../../db/index.js';
import { errors } from '../../lib/errors.js';
import { gameDay } from '../../lib/dates.js';
import { createRng } from '../../lib/rng.js';
import { isSpecial, isSpecialOnMaps, spreadFormats } from '../questions.js';
import { percent, reasonError } from './common.js';

const BONUS_KEY = 'homework:bonus'; // user_kv: { day, count } bonificaciones cobradas ese día

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx */
export function createAttempts(ctx) {
  const { db } = ctx;
  const sql = {
    // Solo si el alumno está en el grupo y la cuenta del profe sigue siendo de profe.
    playable: db.prepare(`SELECT h.id, h.title, h.pack_ids AS packIds, h.packs, h.difficulty, h.question_ids AS questionIds, h.questions, h.question_count AS questionCount,
        h.due_day AS dueDay, h.repeatable, h.closed_at AS closedAt, g.name AS groupName
      FROM homework h JOIN class_groups g ON g.id = h.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
      JOIN class_group_members m ON m.group_id = g.id AND m.user_id = @userId WHERE h.id = @id`),
    dueDay: db.prepare('SELECT due_day AS dueDay FROM homework WHERE id = ?'),
    last: db.prepare(`SELECT id, number, score, question_order AS questionOrder, answers, finished_at AS finishedAt
      FROM homework_attempts WHERE homework_id = ? AND user_id = ? ORDER BY number DESC LIMIT 1`),
    insert: db.prepare(`INSERT INTO homework_attempts (homework_id, user_id, number, total, started_at, updated_at, question_order)
      VALUES (@homeworkId, @userId, @number, @total, @now, @now, @order)`),
    get: db.prepare('SELECT answers, correct, score FROM homework_attempts WHERE id = ? AND finished_at IS NULL'),
    save: db.prepare('UPDATE homework_attempts SET answers = @answers, correct = @correct, score = @score, updated_at = @now WHERE id = @id'),
    finish: db.prepare('UPDATE homework_attempts SET finished_at = @now, updated_at = @now, late = @late, total = @total WHERE id = @id AND finished_at IS NULL'),
    bestCorrect: db.prepare('SELECT MAX(correct) AS n FROM homework_attempts WHERE homework_id = ? AND user_id = ? AND finished_at IS NOT NULL'),
  };

  /** Preguntas de unos deberes nuevos en un orden al azar, distinto para cada alumno y sin dos de formato nuevo o con sonido seguidas si se puede. */
  function shuffledIds(homework) {
    const types = new Map(parseJson(homework.questions, []).map((q) => [q.id, { t: q.t, snd: q.snd }]));
    const onMaps = ctx.services.questions.isMapGame(parseJson(homework.packIds, []));
    return spreadFormats(createRng().shuffle(parseJson(homework.questionIds, [])).map((id) => ({ id, ...types.get(id) })), null, onMaps ? isSpecialOnMaps : isSpecial).map(({ id }) => id);
  }

  /**
   * Prepara la partida del modo 'homework' (la usa services/games.js): sigue el intento abierto o empieza otro.
   * @returns {{ state: object, onCreate: (state: object) => void }} lo que espera games.create()
   */
  function gameSetup(userId, homeworkId) {
    const homework = sql.playable.get({ id: homeworkId, userId });
    if (!homework) throw errors.notFound('No encontramos esos deberes.');
    if (homework.closedAt !== null) throw reasonError('homework_closed', 'Tu profe ya ha cerrado estos deberes.');
    const last = sql.last.get(homework.id, userId);
    const open = last && last.finishedAt === null ? last : null;
    if (last && !open && !homework.repeatable) throw reasonError('homework_done', '¡Estos deberes ya están hechos! Solo se pueden hacer una vez.');

    const order = open ? parseJson(open.questionOrder, []) : shuffledIds(homework);
    const answered = open ? parseJson(open.answers, []) : [];
    const done = new Set(answered.map((a) => a.id));
    const pending = parseJson(homework.questions, []).filter((q) => !done.has(q.id));
    // Las que llevan un sonido o un mapa que ya no existe no se pueden contestar: ni salen ni cuentan.
    const { sounds, maps } = ctx.services;
    const playable = pending.filter((q) => !sounds.isGone(q) && !maps.isGone(q));
    if (pending.length && !playable.length) throw reasonError('homework_gone', `${pending.some(sounds.isGone) ? 'El sonido' : 'El mapa'} de estos deberes ya no está y no se pueden hacer. Díselo a tu profe.`);
    const wanted = new Set(playable.map((q) => q.id));
    const plan = order.filter((id) => wanted.has(id));
    const number = open ? open.number : (last?.number ?? 0) + 1;
    return {
      state: {
        packIds: parseJson(homework.packIds, []),
        difficulty: homework.difficulty,
        plan,
        frozen: Object.fromEntries(playable.map((q) => [q.id, q])),
        homework: {
          id: homework.id,
          title: homework.title,
          groupName: homework.groupName,
          packs: parseJson(homework.packs, []),
          dueDay: homework.dueDay,
          attemptId: open?.id ?? null,
          attempt: number,
          rewarded: number === 1, // repetir no da premios: las preguntas ya se conocen
          totalQuestions: answered.length + plan.length,
          answeredBefore: answered.length,
          correctBefore: answered.filter((a) => a.correct).length,
          scoreBefore: open?.score ?? 0,
        },
      },
      onCreate(state) {
        if (open) return;
        state.homework.attemptId = Number(sql.insert.run({
          homeworkId: homework.id, userId, number, total: state.homework.totalQuestions, order: JSON.stringify(order), now: ctx.now(),
        }).lastInsertRowid);
      },
    };
  }

  /**
   * Guarda una respuesta en el intento. Llamar DENTRO de la transacción de la jugada. Si el intento ya no existe
   * (deberes o grupo borrados) no hace nada: la partida sigue.
   * @param {object} state estado de la partida  @param {object} entry respuesta corregida (soloEngine.answer)
   */
  function saveAnswer(state, entry) {
    const row = sql.get.get(state.homework.attemptId);
    if (!row) return;
    const answers = parseJson(row.answers, []);
    if (answers.some((a) => a.id === entry.id)) return;
    // Las opciones y las tarjetas salen barajadas: se guardan los índices ORIGINALES para poder contar las respuestas de toda la clase. Del mapa, la
    // clave de la zona tocada.
    const answer = ctx.services.questions.originalAnswer(entry.order, entry.answer, state.frozen?.[entry.id] ?? ctx.services.questions.getQuestion(entry.id));
    answers.push({ id: entry.id, answer, correct: entry.correct, ms: entry.ms });
    sql.save.run({
      id: state.homework.attemptId, answers: JSON.stringify(answers), correct: row.correct + (entry.correct ? 1 : 0), score: row.score + entry.points, now: ctx.now(),
    });
  }

  /** ¿Se cobra hoy la bonificación por terminar? Como mucho en GROUPS.homeworkBonusPerDay deberes al día. */
  function takeBonus(userId) {
    const { users } = ctx.services;
    const day = gameDay(ctx.now());
    const saved = users.getData(userId, BONUS_KEY, null);
    const count = saved?.day === day ? saved.count : 0;
    if (count >= GROUPS.homeworkBonusPerDay) return false;
    users.setData(userId, BONUS_KEY, { day, count: count + 1 });
    return true;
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
