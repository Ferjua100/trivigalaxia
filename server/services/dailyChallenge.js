// Reto diario: las mismas preguntas para todos (elegidas con la fecha como semilla), una vez al día,
// con puntuación para la clasificación diaria (tabla daily_challenge_scores).
//
// «Día» del reto = día de juego del servidor (Europe/Madrid, lib/dates.js gameDay), el mismo que usan
// los días que ha venido, las misiones y daily_state: así el reto, su marca de «jugado» y su clasificación cambian
// todos a la vez, a medianoche de Madrid.
//
// Las preguntas de cada día se FIJAN la primera vez que alguien las pide y se guardan en app_kv: así son las mismas
// para todos aunque el profe apague o encienda planetas y dificultades (el cambio se nota al día siguiente) o se
// reinicie el servidor. Solo se cambia una pregunta fijada si el profe la apaga (docs/AVISOS.md §5): entra otra de su dificultad, también igual para todos.
import { ECONOMY, SOLO_MODES } from '../../shared/constants.js';
import { FORMATS_VERSION } from '../../shared/formats.js';
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { gameDay, msUntilNextGameDay, toIso } from '../lib/dates.js';
import { SOLO_RULES } from './solo/rules.js';

const QUESTIONS_KEY = 'daily:questions'; // app_kv: { day, ids } del reto en curso
const STARTED_KEY = 'solo:daily'; // user_kv: { day, gameId, startedAt } del último reto EMPEZADO

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createDailyChallengeService(ctx) {
  const { db } = ctx;
  const sql = {
    score: db.prepare('SELECT score, correct, total, duration_ms AS durationMs, finished_at AS finishedAt FROM daily_challenge_scores WHERE day = ? AND user_id = ?'),
    insertScore: db.prepare(`INSERT INTO daily_challenge_scores (day, user_id, score, correct, total, duration_ms, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (day, user_id) DO NOTHING`),
    // Mismo orden que el índice de la clasificación: más puntos, luego menos tiempo, luego quien acabó antes.
    better: db.prepare(`SELECT COUNT(*) AS n FROM daily_challenge_scores WHERE day = @day AND (score > @score
      OR (score = @score AND duration_ms < @durationMs) OR (score = @score AND duration_ms = @durationMs AND finished_at < @finishedAt))`),
    players: db.prepare('SELECT COUNT(*) AS n FROM daily_challenge_scores WHERE day = ?'),
    markDone: db.prepare(`INSERT INTO daily_state (user_id, day, daily_challenge_done) VALUES (?, ?, 1)
      ON CONFLICT (user_id, day) DO UPDATE SET daily_challenge_done = 1`),
    stored: db.prepare('SELECT value FROM app_kv WHERE key = ?'),
    store: db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'),
  };
  let cache = { day: null, ids: [] };

  /** Día del reto en curso ('YYYY-MM-DD'). */
  const today = () => gameDay(ctx.now());

  /** Elige las preguntas con lo que está encendido ahora: planetas gratuitos y dificultades. */
  function pickForDay(day) {
    const { control, questions } = ctx.services;
    const freeIds = control.activeFreeIds();
    if (!freeIds.length) return [];
    const wanted = SOLO_RULES.dailyDifficulties.slice(0, SOLO_MODES.daily.questions).map(control.effectiveDifficulty);
    const picked = [];
    for (const difficulty of [...new Set(wanted)]) {
      const count = wanted.filter((d) => d === difficulty).length;
      // Con semilla y sin usuario la elección es la misma para todos. Cada tramo lleva como mucho una de formato nuevo.
      const group = questions.pickQuestions({
        packIds: freeIds, difficulty, count, seed: `daily:${day}:${difficulty}`, excludeIds: picked.map((q) => q.id), fill: true, fillOnly: control.difficultyLimit(), formats: FORMATS_VERSION,
      });
      picked.push(...questions.mixOf(freeIds).spread(group, picked.at(-1)));
    }
    return picked.map((q) => q.id);
  }

  /** ids ya fijados para ese día, o null si no los hay o el contenido ha cambiado y falta alguna pregunta. */
  function storedIds(day) {
    const saved = parseJson(sql.stored.get(QUESTIONS_KEY)?.value, null);
    if (saved?.day !== day || !Array.isArray(saved.ids) || !saved.ids.length) return null;
    return saved.ids.every((id) => ctx.services.questions.getQuestion(id)) ? saved.ids : null;
  }

  /** Las apagadas, por otras de la misma dificultad en el mismo sitio. Con semilla: la misma para todos. Si no hay otra, el reto es más corto. */
  function withoutOff(day, ids) {
    const { control, questions } = ctx.services, out = [...ids];
    ids.forEach((id, i) => {
      if (!questions.isOff(id)) return;
      const [other] = questions.pickQuestions({ packIds: control.activeFreeIds(), difficulty: questions.getQuestion(id).d, count: 1, seed: `daily:${day}:${id}`, excludeIds: out.filter(Boolean), fill: true, fillOnly: control.difficultyLimit() });
      out[i] = other?.id ?? null;
    });
    return out.filter(Boolean);
  }

  const save = (day, ids) => sql.store.run(QUESTIONS_KEY, JSON.stringify({ day, ids }), ctx.now());

  /** Solo se guarda el día en curso: el de cualquier otro se calcula sin dejar rastro. */
  function idsFor(day) {
    if (day !== today()) return pickForDay(day);
    const stored = storedIds(day);
    const kept = stored?.some(ctx.services.questions.isOff) ? withoutOff(day, stored) : stored;
    if (kept?.length && kept === stored) return stored;
    const ids = kept?.length ? kept : pickForDay(day);
    if (ids.length) save(day, ids);
    return ids;
  }

  /** Preguntas internas del reto de un día, en orden (de fácil a difícil). Las mismas para todos. */
  function questionsFor(day = today()) {
    if (cache.day !== day || cache.ids.some(ctx.services.questions.isOff)) cache = { day, ids: idsFor(day) };
    return cache.ids.map((id) => ctx.services.questions.getQuestion(id)).filter(Boolean);
  }

  const startedToday = (userId, day) => ctx.services.users.getData(userId, STARTED_KEY)?.day === day;

  function rankOf(day, score) {
    return { rank: sql.better.get({ day, score: score.score, durationMs: score.durationMs, finishedAt: score.finishedAt }).n + 1, players: sql.players.get(day).n };
  }

  /** Lanza 'conflict' si el jugador ya ha empezado (o terminado) el reto de hoy, o si hoy no hay reto. */
  function assertCanPlay(userId) {
    const day = today();
    if (sql.score.get(day, userId) || startedToday(userId, day)) {
      throw errors.conflict('Ya has jugado el reto de hoy. ¡Mañana hay uno nuevo!', { reason: 'daily_played' });
    }
    if (!questionsFor(day).length) throw errors.conflict('Hoy no hay reto diario. ¡Vuelve mañana!', { reason: 'daily_unavailable' });
    return day;
  }

  /** Apunta que el jugador ha EMPEZADO el reto (ya no podrá empezarlo otra vez aunque lo abandone). */
  function markStarted(userId, day, gameId) {
    ctx.services.users.setData(userId, STARTED_KEY, { day, gameId, startedAt: ctx.now() });
  }

  /**
   * Guarda la puntuación del reto terminado y marca el día como hecho.
   * @param {{ userId: number, day: string, score: number, correct: number, total: number, durationMs: number }} result
   * @returns {{ rank: number, players: number }} puesto provisional en la clasificación de ese día
   */
  function recordScore({ userId, day, score, correct, total, durationMs }) {
    return ctx.tx(() => {
      const finishedAt = ctx.now();
      sql.insertScore.run(day, userId, score, correct, total, durationMs, finishedAt);
      sql.markDone.run(userId, day);
      return rankOf(day, sql.score.get(day, userId));
    });
  }

  /**
   * Estado del reto de hoy para un jugador.
   * status: 'available' (puede jugar) | 'playing' (lo tiene a medias) | 'done' (terminado) |
   *         'missed' (lo empezó y lo abandonó) | 'unavailable' (hoy no hay preguntas o el profe lo ha apagado)
   * off: el profe ha apagado el reto (lo ya jugado, o a medias, se sigue viendo).
   */
  function status(userId) {
    const now = ctx.now();
    const day = gameDay(now);
    const score = sql.score.get(day, userId) ?? null;
    const current = ctx.services.games?.peek(userId) ?? null;
    const playing = current?.mode === 'daily' && current.dailyDay === day;
    const questionCount = questionsFor(day).length;
    const off = !ctx.services.control.isModeOn('daily');
    let state = 'available';
    if (score) state = 'done';
    else if (playing) state = 'playing';
    else if (startedToday(userId, day)) state = 'missed';
    else if (off || !questionCount) state = 'unavailable';
    return {
      day,
      status: state,
      canPlay: state === 'available',
      off,
      questions: questionCount,
      reward: { coins: ECONOMY.dailyChallengeCoins },
      myScore: score && { score: score.score, correct: score.correct, total: score.total, durationMs: score.durationMs, finishedAt: toIso(score.finishedAt), ...rankOf(day, score) },
      players: sql.players.get(day).n,
      resetsInMs: msUntilNextGameDay(now),
      resetsAt: toIso(now + msUntilNextGameDay(now)),
    };
  }

  return { today, questionsFor, assertCanPlay, markStarted, recordScore, status };
}
