// Actividad: registra respuestas y partidas terminadas. Alimenta answer_stats, seen_questions,
// wrong_answers, game_history, leaderboard_weekly y user_counters, y emite 'answer' / 'game_end'.
// Los motores de partida (individual y online) deben pasar TODAS las respuestas y partidas por aquí.
import { errors } from '../lib/errors.js';
import { gameDay, isoWeek } from '../lib/dates.js';
import { emptyRewards } from './rewards.js';
import { DIFFICULTY_IDS } from '../../shared/constants.js';

const REVIEW_CLEAR_STREAK = 2; // aciertos seguidos para que una pregunta salga del repaso (SPEC §5)

/**
 * Contadores que mantiene este servicio en user_counters (otros servicios pueden añadir los suyos
 * con incrCounter/maxCounter usando un prefijo propio, p. ej. 'ach:fast_answers').
 */
export const COUNTERS = Object.freeze({
  answers: 'answers',             // respuestas totales
  correct: 'correct',             // aciertos totales
  bestStreak: 'best_streak',      // mejor racha de aciertos seguidos
  games: 'games',                 // partidas terminadas (todas)
  perfectGames: 'perfect_games',  // partidas sin fallos
  onlineGames: 'online_games',
  onlineWins: 'online_wins',
  // además, por modo: `games:<mode>`, `best_score:<mode>` y `best_correct:<mode>`
});

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createActivityService(ctx) {
  const { db } = ctx;
  const sql = {
    answerStat: db.prepare(`INSERT INTO answer_stats (user_id, pack_id, difficulty, day, answers, correct, total_ms) VALUES (?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT (user_id, pack_id, difficulty, day) DO UPDATE SET answers = answers + 1, correct = correct + excluded.correct, total_ms = total_ms + excluded.total_ms`),
    // Lo mismo, solo de los deberes nuevos y con la dificultad de verdad: stats.js y adults.js lo restan de «por dificultad» (docs/DEBERES.md §3.3).
    assignmentLevel: db.prepare(`INSERT INTO assignment_levels (user_id, difficulty, answers, correct, total_ms) VALUES (?, ?, 1, ?, ?)
      ON CONFLICT (user_id, difficulty) DO UPDATE SET answers = answers + 1, correct = correct + excluded.correct, total_ms = total_ms + excluded.total_ms`),
    wrongUpsert: db.prepare(`INSERT INTO wrong_answers (user_id, question_id, pack_id, difficulty, wrong_count, correct_streak, last_wrong_at, updated_at)
      VALUES (@userId, @questionId, @packId, @difficulty, 1, 0, @now, @now)
      ON CONFLICT (user_id, question_id) DO UPDATE SET wrong_count = wrong_count + 1, correct_streak = 0, last_wrong_at = @now, updated_at = @now`),
    wrongGet: db.prepare('SELECT correct_streak AS streak FROM wrong_answers WHERE user_id = ? AND question_id = ?'),
    wrongCorrect: db.prepare('UPDATE wrong_answers SET correct_streak = correct_streak + 1, updated_at = ? WHERE user_id = ? AND question_id = ?'),
    wrongDelete: db.prepare('DELETE FROM wrong_answers WHERE user_id = ? AND question_id = ?'),
    wrongCount: db.prepare('SELECT COUNT(*) AS n FROM wrong_answers WHERE user_id = ?'),
    wrongList: db.prepare('SELECT question_id AS questionId, pack_id AS packId, difficulty, wrong_count AS wrongCount, correct_streak AS correctStreak FROM wrong_answers WHERE user_id = ? ORDER BY last_wrong_at DESC LIMIT ?'),
    insertGame: db.prepare(`INSERT INTO game_history (user_id, mode, online, pack_ids, difficulty, correct, total, score, max_streak, perfect, place, players, won, coins, xp, duration_ms, meta, day, finished_at)
      VALUES (@userId, @mode, @online, @packIds, @difficulty, @correct, @total, @score, @maxStreak, @perfect, @place, @players, @won, @coins, @xp, @durationMs, @meta, @day, @finishedAt)`),
    weekly: db.prepare(`INSERT INTO leaderboard_weekly (week, user_id, points, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (week, user_id) DO UPDATE SET points = points + excluded.points, updated_at = excluded.updated_at RETURNING points`),
    incr: db.prepare('INSERT INTO user_counters (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = value + excluded.value RETURNING value'),
    max: db.prepare('INSERT INTO user_counters (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = MAX(value, excluded.value) RETURNING value'),
    counter: db.prepare('SELECT value FROM user_counters WHERE user_id = ? AND key = ?'),
    counters: db.prepare('SELECT key, value FROM user_counters WHERE user_id = ?'),
  };

  /** Suma `by` a un contador del usuario y devuelve el valor nuevo. */
  const incrCounter = (userId, key, by = 1) => sql.incr.get(userId, key, by).value;
  /** Guarda el máximo entre el valor actual y `value`; devuelve el valor resultante. */
  const maxCounter = (userId, key, value) => sql.max.get(userId, key, value).value;
  /** Valor de un contador (0 si no existe). */
  const getCounter = (userId, key) => sql.counter.get(userId, key)?.value ?? 0;
  /** Todos los contadores del usuario como objeto { clave: valor }. */
  const getCounters = (userId) => Object.fromEntries(sql.counters.all(userId).map((r) => [r.key, r.value]));

  /** Suma puntos a la clasificación semanal de la semana actual. Devuelve el total de la semana. */
  function addWeeklyPoints(userId, points) {
    if (!Number.isInteger(points) || points <= 0) return 0;
    const t = ctx.now();
    return sql.weekly.get(isoWeek(gameDay(t)), userId, points, t).points;
  }

  function trackWrongAnswer({ userId, questionId, packId, difficulty, correct }) {
    if (!correct) {
      sql.wrongUpsert.run({ userId, questionId, packId, difficulty, now: ctx.now() });
      return false;
    }
    const pending = sql.wrongGet.get(userId, questionId);
    if (!pending) return false;
    if (pending.streak + 1 >= REVIEW_CLEAR_STREAK) {
      sql.wrongDelete.run(userId, questionId);
      return true;
    }
    sql.wrongCorrect.run(ctx.now(), userId, questionId);
    return false;
  }

  /**
   * Registra UNA respuesta de un jugador con cuenta (los invitados no se registran: userId null → no hace nada).
   * Actualiza estadísticas del día, historial de vistas, lista de repaso y contadores, y emite 'answer'.
   * Las de paquetes de profe ('custom:…') cuentan igual mientras el paquete exista; si se ha borrado con la partida en
   * marcha solo emiten el evento y suman en los contadores (no pueden dejar restos de un paquete que ya no está).
   *
   * @param {object} a
   * @param {number|null} a.userId
   * @param {string} a.questionId
   * @param {string} a.packId
   * @param {1|2|3|4} a.difficulty    dificultad de la pregunta (q.d)
   * @param {boolean} a.correct
   * @param {number} a.ms             tiempo que tardó en responder
   * @param {number} [a.streak=0]     aciertos seguidos INCLUYENDO esta respuesta (0 si falló)
   * @param {string} a.mode           classic|timeattack|survival|ladder|adventure|daily|review|homework|quick|private|class
   * @param {boolean} [a.online=false]
   * @param {boolean} [a.practice=false] práctica sin premio (repetir unos deberes): entra en las estadísticas y en el
   *                                  repaso, pero no en los contadores ni en 'answer' (ni misiones ni logros)
   * @param {1|2|3|4} [a.shownDifficulty] deberes nuevos: la que se paga, igual para toda la clase. Es la que va en 'answer' (misiones, logros,
   *                                  temporada); `difficulty`, la de verdad, se queda en las estadísticas y no se le enseña a quien juega
   * @param {boolean} [a.stats=true]  false: solo contadores y evento (una cuenta de los deberes: lo suyo lo guarda Clásicos)
   * @returns {{ cleared: boolean, rewards: import('./rewards.js').Rewards }}
   *          cleared = la pregunta ha salido de la lista de repaso con este acierto
   */
  function recordAnswer({ userId, questionId, packId, difficulty, correct, ms, streak = 0, mode, online = false, practice = false, shownDifficulty, stats = true }) {
    if (userId === null || userId === undefined) return { cleared: false, rewards: emptyRewards() };
    if (typeof questionId !== 'string' || typeof packId !== 'string' || !DIFFICULTY_IDS.includes(difficulty)) throw new TypeError('recordAnswer: pregunta no válida');
    const isCorrect = Boolean(correct);
    const elapsed = Math.max(0, Math.min(Math.round(Number(ms) || 0), 600_000));
    return ctx.tx(() => {
      let cleared = false;
      const { questions, customPacks } = ctx.services;
      const official = !questions.isProviderPack(packId);
      if (stats && (official || customPacks?.isTracked(packId))) {
        sql.answerStat.run(userId, packId, difficulty, gameDay(ctx.now()), isCorrect ? 1 : 0, elapsed);
        if (shownDifficulty) sql.assignmentLevel.run(userId, difficulty, isCorrect ? 1 : 0, elapsed);
        // Una pregunta que el profe ya ha quitado del paquete (deberes, partida en marcha) no se puede volver a ver ni repasar.
        if (official || questions.getQuestion(questionId)) {
          questions.markSeen(userId, [questionId]);
          cleared = trackWrongAnswer({ userId, questionId, packId, difficulty, correct: isCorrect });
        }
      }
      if (practice) return { cleared, rewards: emptyRewards() };
      incrCounter(userId, COUNTERS.answers);
      if (isCorrect) incrCounter(userId, COUNTERS.correct);
      if (streak > 0) maxCounter(userId, COUNTERS.bestStreak, streak);
      const rewards = ctx.services.events.emit('answer', userId, { packId, difficulty: shownDifficulty ?? difficulty, correct: isCorrect, ms: elapsed, streak, mode, online: Boolean(online) });
      return { cleared, rewards };
    });
  }

  /**
   * Registra una partida TERMINADA de un jugador con cuenta: historial, clasificación semanal,
   * contadores y evento 'game_end'. No otorga monedas ni XP: eso se hace antes con rewards.grant
   * y aquí se pasan las cantidades solo para el historial.
   *
   * @param {object} g
   * @param {number|null} g.userId
   * @param {string} g.mode
   * @param {boolean} [g.online=false]
   * @param {string[]} g.packIds
   * @param {1|2|3|4|'auto'} g.difficulty
   * @param {number} g.correct
   * @param {number} g.total            preguntas respondidas
   * @param {number} [g.score=0]
   * @param {number} [g.maxStreak=0]
   * @param {boolean} [g.perfect]       por defecto: total > 0 y correct === total
   * @param {number|null} [g.place]     puesto final (online)
   * @param {number|null} [g.players]   nº de jugadores (online)
   * @param {boolean} [g.won=false]
   * @param {number} [g.coins=0]        monedas otorgadas (informativo)
   * @param {number} [g.xp=0]           XP otorgada (informativo)
   * @param {number} [g.durationMs=0]
   * @param {object|null} [g.meta]      JSON libre (nivel de aventura, código de sala...)
   * @param {boolean} [g.expired=false] la ha cerrado el servidor por caducada: va en el evento, no se guarda
   * @param {number} [g.weeklyPoints]   puntos para la clasificación semanal (por defecto = score)
   * @returns {{ gameId: number|null, weeklyPoints: number, rewards: import('./rewards.js').Rewards }}
   */
  function recordGame(g) {
    if (g.userId === null || g.userId === undefined) return { gameId: null, weeklyPoints: 0, rewards: emptyRewards() };
    if (typeof g.mode !== 'string' || !Array.isArray(g.packIds)) throw new TypeError('recordGame: faltan mode o packIds');
    const int = (value) => Math.max(0, Math.round(Number(value) || 0));
    const correct = int(g.correct);
    const total = int(g.total);
    const score = int(g.score);
    const maxStreak = int(g.maxStreak);
    const perfect = g.perfect ?? (total > 0 && correct === total);
    const online = Boolean(g.online);
    const won = Boolean(g.won);
    const place = Number.isInteger(g.place) ? g.place : null;
    const players = Number.isInteger(g.players) ? g.players : null;
    return ctx.tx(() => {
      const finishedAt = ctx.now();
      const gameId = Number(sql.insertGame.run({
        userId: g.userId, mode: g.mode, online: online ? 1 : 0, packIds: JSON.stringify(g.packIds), difficulty: String(g.difficulty),
        correct, total, score, maxStreak, perfect: perfect ? 1 : 0, place, players, won: won ? 1 : 0,
        coins: int(g.coins), xp: int(g.xp), durationMs: int(g.durationMs), meta: g.meta ? JSON.stringify(g.meta) : null,
        day: gameDay(finishedAt), finishedAt,
      }).lastInsertRowid);
      const weeklyPoints = addWeeklyPoints(g.userId, int(g.weeklyPoints ?? score));
      incrCounter(g.userId, COUNTERS.games);
      incrCounter(g.userId, `games:${g.mode}`);
      if (perfect) incrCounter(g.userId, COUNTERS.perfectGames);
      if (online) incrCounter(g.userId, COUNTERS.onlineGames);
      if (online && won) incrCounter(g.userId, COUNTERS.onlineWins);
      maxCounter(g.userId, `best_score:${g.mode}`, score);
      maxCounter(g.userId, `best_correct:${g.mode}`, correct);
      const rewards = ctx.services.events.emit('game_end', g.userId, {
        mode: g.mode, online, packIds: g.packIds, difficulty: g.difficulty, correct, total, perfect, score, maxStreak, place, players, won, ...(g.expired && { expired: true }),
      });
      return { gameId, weeklyPoints, rewards };
    });
  }

  /** Nº de preguntas pendientes de repaso. */
  const wrongCount = (userId) => sql.wrongCount.get(userId).n;

  /** Preguntas pendientes de repaso (las falladas más recientemente primero). */
  function listWrong(userId, limit = 50) {
    if (!Number.isInteger(limit) || limit < 1) throw errors.validation('Límite no válido.');
    return sql.wrongList.all(userId, limit);
  }

  return { recordAnswer, recordGame, addWeeklyPoints, incrCounter, maxCounter, getCounter, getCounters, wrongCount, listWrong, COUNTERS, REVIEW_CLEAR_STREAK };
}
