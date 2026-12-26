// Estadísticas personales (SPEC §6): % de acierto por planeta y por dificultad, tiempo medio,
// mejores rachas y evolución de los últimos 14 días. Solo lee lo que registra services/activity.js.
import { DIFFICULTIES, ONLINE_MODES, SOLO_MODES } from '../../shared/constants.js';
import { BOARD_MODE } from '../../shared/tablero/online.js';
import { TOURNAMENT_MODE } from '../../shared/torneo/online.js';
import { addDays, gameDay } from '../lib/dates.js';
import { CHOSEN_MODE_IDS } from './solo/rules.js';

export const HISTORY_DAYS = 14;
const MODES = [...CHOSEN_MODE_IDS.map((id) => SOLO_MODES[id]), ...Object.values(ONLINE_MODES), BOARD_MODE, TOURNAMENT_MODE];

const percent = (correct, answers) => (answers > 0 ? Math.round((correct / answers) * 100) : 0);
const average = (totalMs, answers) => (answers > 0 ? Math.round(totalMs / answers) : 0);
const answerSummary = (row) => ({ answers: row.answers, correct: row.correct, accuracy: percent(row.correct, row.answers), avgMs: average(row.totalMs, row.answers) });

/**
 * @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx
 */
export default function createStatsService(ctx) {
  const { db } = ctx;
  const SUMS = 'COALESCE(SUM(answers), 0) AS answers, COALESCE(SUM(correct), 0) AS correct, COALESCE(SUM(total_ms), 0) AS totalMs';
  const sql = {
    totals: db.prepare(`SELECT ${SUMS}, COUNT(DISTINCT day) AS days FROM answer_stats WHERE user_id = ?`),
    byPack: db.prepare(`SELECT pack_id AS packId, ${SUMS} FROM answer_stats WHERE user_id = ? GROUP BY pack_id`),
    // Sin lo contestado en los deberes nuevos: diría si a alguien le van más fáciles o más difíciles (docs/DEBERES.md §3.3).
    byDifficulty: db.prepare(`SELECT s.difficulty, MAX(0, s.answers - COALESCE(l.answers, 0)) AS answers, MAX(0, s.correct - COALESCE(l.correct, 0)) AS correct, MAX(0, s.totalMs - COALESCE(l.total_ms, 0)) AS totalMs
      FROM (SELECT user_id, difficulty, ${SUMS} FROM answer_stats WHERE user_id = ? GROUP BY difficulty) s LEFT JOIN assignment_levels l ON l.user_id = s.user_id AND l.difficulty = s.difficulty`),
    byDay: db.prepare(`SELECT day, ${SUMS} FROM answer_stats WHERE user_id = ? AND day >= ? GROUP BY day`),
    gamesByDay: db.prepare('SELECT day, COUNT(*) AS games, COALESCE(SUM(score), 0) AS score FROM game_history WHERE user_id = ? AND day >= ? GROUP BY day'),
    gamesByMode: db.prepare(`SELECT mode, COUNT(*) AS games, COALESCE(MAX(score), 0) AS bestScore, COALESCE(MAX(correct), 0) AS bestCorrect,
      COALESCE(SUM(won), 0) AS wins FROM game_history WHERE user_id = ? GROUP BY mode`),
  };

  /** Resumen corto (también para el perfil público): partidas, respuestas, % de acierto y mejores marcas. */
  function summary(userId) {
    const counters = ctx.services.activity.getCounters(userId);
    const answers = counters.answers ?? 0;
    const correct = counters.correct ?? 0;
    return {
      games: counters.games ?? 0,
      answers,
      correct,
      accuracy: percent(correct, answers),
      bestStreak: counters.best_streak ?? 0,
      perfectGames: counters.perfect_games ?? 0,
      onlineGames: counters.online_games ?? 0,
      onlineWins: counters.online_wins ?? 0,
    };
  }

  function packStats(userId) {
    const { packs } = ctx.services;
    const rows = new Map(sql.byPack.all(userId).map((row) => [row.packId, row]));
    // Solo planetas oficiales cargados, en el orden del manifiesto y solo los que ha jugado.
    return packs.list().filter((pack) => rows.has(pack.id)).map((pack) => ({ packId: pack.id, name: pack.name, emoji: pack.emoji, ...answerSummary(rows.get(pack.id)) }));
  }

  function difficultyStats(userId) {
    const rows = new Map(sql.byDifficulty.all(userId).map((row) => [row.difficulty, row]));
    return Object.values(DIFFICULTIES).map((d) => ({ difficulty: d.id, name: d.name, icon: d.icon, ...answerSummary(rows.get(d.id) ?? { answers: 0, correct: 0, totalMs: 0 }) }));
  }

  /** Últimos HISTORY_DAYS días (incluido hoy), del más antiguo al más reciente, con los días sin jugar a cero. */
  function recentDays(userId) {
    const today = gameDay(ctx.now());
    const from = addDays(today, -(HISTORY_DAYS - 1));
    const answers = new Map(sql.byDay.all(userId, from).map((row) => [row.day, row]));
    const games = new Map(sql.gamesByDay.all(userId, from).map((row) => [row.day, row]));
    return Array.from({ length: HISTORY_DAYS }, (_, i) => {
      const day = addDays(from, i);
      const game = games.get(day);
      return { day, ...answerSummary(answers.get(day) ?? { answers: 0, correct: 0, totalMs: 0 }), games: game?.games ?? 0, score: game?.score ?? 0 };
    });
  }

  function modeStats(userId) {
    const rows = new Map(sql.gamesByMode.all(userId).map((row) => [row.mode, row]));
    return MODES.map((mode) => {
      const row = rows.get(mode.id);
      return { mode: mode.id, name: mode.name, icon: mode.icon, games: row?.games ?? 0, bestScore: row?.bestScore ?? 0, bestCorrect: row?.bestCorrect ?? 0, wins: row?.wins ?? 0 };
    });
  }

  /**
   * Estadísticas completas del propio jugador (GET /api/stats).
   * @param {object} user User interno
   */
  function forUser(user) {
    const totals = sql.totals.get(user.id);
    const byPack = packStats(user.id);
    const rated = byPack.filter((p) => p.answers >= 10);
    const pickBy = (compare) => (rated.length ? [...rated].sort(compare)[0] : null);
    return {
      totals: { ...summary(user.id), avgMs: average(totals.totalMs, totals.answers), daysPlayed: totals.days },
      records: {
        bestStreak: ctx.services.activity.getCounter(user.id, 'best_streak'),
        loginStreak: user.loginDays,           // los días que ha venido
        bestLoginStreak: user.loginDays,       // para las pestañas de la versión 13
        bestTrophies: user.bestTrophies,
        stars: ctx.services.progression.totalStars(user.id),
      },
      byPack,
      // Planeta que mejor y peor se le da (con al menos 10 respuestas), para animar y para sugerir repaso.
      bestPack: pickBy((a, b) => b.accuracy - a.accuracy || b.answers - a.answers)?.packId ?? null,
      weakestPack: rated.length > 1 ? pickBy((a, b) => a.accuracy - b.accuracy || b.answers - a.answers).packId : null,
      byDifficulty: difficultyStats(user.id),
      byMode: modeStats(user.id),
      days: recentDays(user.id),
      crosswords: ctx.services.crosswords?.records(user.id) ?? null, // null si este servidor no tiene crucigramas
      classics: ctx.services.classics?.records(user.id) ?? null,
    };
  }

  return { forUser, summary, HISTORY_DAYS };
}
