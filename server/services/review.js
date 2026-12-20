// Repaso: las preguntas que el jugador ha fallado (tabla wrong_answers, que mantiene
// activity.recordAnswer: una pregunta sale de la lista al acertarla 2 veces seguidas). Aquí se
// consulta cuántas hay pendientes y se eligen las de una partida de repaso.
import { SOLO_MODES } from '../../shared/constants.js';
import { createRng } from '../lib/rng.js';

/**
 * @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx
 */
export default function createReviewService(ctx) {
  const pendingRows = ctx.db.prepare(`SELECT question_id AS questionId, pack_id AS packId, difficulty, wrong_count AS wrongCount,
    correct_streak AS correctStreak, last_wrong_at AS lastWrongAt FROM wrong_answers WHERE user_id = ? ORDER BY last_wrong_at DESC, question_id`);

  /** Fallos pendientes cuya pregunta sigue existiendo (un planeta retirado no se puede repasar). */
  function pending(userId) {
    const { questions } = ctx.services;
    return pendingRows.all(userId).filter((row) => questions.getQuestion(row.questionId));
  }

  /**
   * Resumen para la pantalla de repaso: total de fallos pendientes y reparto por planeta.
   * @returns {{ pending: number, canPlay: boolean, questionsPerGame: number, clearStreak: number,
   *             byPack: Array<{ packId: string, name: string, emoji: string, count: number }> }}
   */
  function summary(userId) {
    const { packs, activity } = ctx.services;
    const rows = pending(userId);
    const counts = new Map();
    for (const row of rows) counts.set(row.packId, (counts.get(row.packId) ?? 0) + 1);
    const byPack = packs.list().filter((pack) => counts.has(pack.id))
      .map((pack) => ({ packId: pack.id, name: pack.name, emoji: pack.emoji, count: counts.get(pack.id) }));
    return {
      pending: rows.length,
      canPlay: rows.length > 0,
      questionsPerGame: Math.min(SOLO_MODES.review.questions, rows.length),
      clearStreak: activity.REVIEW_CLEAR_STREAK,
      byPack,
    };
  }

  /**
   * Elige preguntas falladas para una partida de repaso, al azar entre las pendientes.
   * @param {number} userId
   * @param {{ count?: number, packIds?: string[]|null, excludeIds?: string[] }} [opts]
   * @returns {object[]} preguntas internas (puede haber menos de `count`)
   */
  function pick(userId, { count = SOLO_MODES.review.questions, packIds = null, excludeIds = [] } = {}) {
    const { questions } = ctx.services;
    const excluded = new Set(excludeIds);
    const wanted = packIds?.length ? new Set(packIds) : null;
    const candidates = pending(userId).filter((row) => !excluded.has(row.questionId) && (!wanted || wanted.has(row.packId)));
    return createRng().sample(candidates, count).map((row) => questions.getQuestion(row.questionId));
  }

  return { pending, summary, pick };
}
