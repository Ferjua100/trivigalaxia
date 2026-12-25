// Repaso: las preguntas que el jugador ha fallado (tabla wrong_answers, que mantiene
// activity.recordAnswer: una pregunta sale de la lista al acertarla 2 veces seguidas). Aquí se
// consulta cuántas hay pendientes y se eligen las de una partida de repaso. Las de planetas o dificultades que el
// profe ha apagado (services/control.js) siguen guardadas, pero no salen hasta que los vuelva a encender. Tampoco las de
// sonido si las ha apagado el profe o el propio jugador en Ajustes (docs/SONIDO.md §3).
import { SOLO_MODES } from '../../shared/constants.js';
import { knowsFormat } from '../../shared/formats.js';
import { tapShare } from '../../shared/maps.js';
import { soundCap } from '../../shared/sounds.js';
import { createRng } from '../lib/rng.js';
import { formatCap, isSpecial, isSpecialOnMaps, mixFormats, spreadFormats } from './questions.js';

/**
 * @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx
 */
export default function createReviewService(ctx) {
  const pendingRows = ctx.db.prepare(`SELECT question_id AS questionId, pack_id AS packId, difficulty, wrong_count AS wrongCount,
    correct_streak AS correctStreak, last_wrong_at AS lastWrongAt FROM wrong_answers WHERE user_id = ? ORDER BY last_wrong_at DESC, question_id`);

  const teacherRows = ctx.db.prepare("SELECT question_id AS questionId, pack_id AS packId FROM wrong_answers WHERE user_id = ? AND instr(pack_id, ':') > 0");

  /** ¿Está encendido lo que hace falta para repasar esa pregunta? En los paquetes de profe no se mira la dificultad. */
  function isOn({ packId, difficulty }) {
    const { control, questions, customPacks } = ctx.services;
    if (questions.isProviderPack(packId)) return Boolean(customPacks?.isReviewable(packId));
    return control.isPackOn(packId) && control.isDifficultyOn(difficulty);
  }

  /** Fallos pendientes que se pueden repasar: la pregunta sigue existiendo (un planeta retirado, no) y está encendida. */
  function pending(userId) {
    const heard = wantsSounds(userId);
    return pendingRows.all(userId).filter((row) => isOn(row) && isThere(row, heard));
  }

  /** ¿Pueden salirle a ese jugador preguntas con sonido? Las encienden el profe (para todos) y él mismo. */
  const wantsSounds = (userId) => ctx.services.control.isSoundsOn() && ctx.services.users.getById(userId)?.settings.questionSounds !== false;

  /** ¿La pregunta sigue existiendo (con su mapa, si es de tocar) y, si lleva sonido, se puede oír? */
  function isThere({ questionId }, heard) {
    const q = ctx.services.questions.getQuestion(questionId);
    return Boolean(q) && !ctx.services.maps.isGone(q) && (heard || !ctx.services.sounds.has(q));
  }

  /** Cuántas le quedan por repasar. Sin nada apagado es el recuento directo, leyendo solo las filas de paquetes de profe. */
  function count(userId) {
    const { control, activity } = ctx.services;
    if (control.anyOff() || !wantsSounds(userId)) return pending(userId).length;
    const hidden = teacherRows.all(userId).filter((row) => !isOn(row) || !isThere(row, true));
    return activity.wrongCount(userId) - hidden.length;
  }

  /**
   * Resumen para la pantalla de repaso: total de fallos pendientes y reparto por planeta.
   * `off`: el profe ha apagado el Repaso.
   * @returns {{ pending: number, canPlay: boolean, off: boolean, questionsPerGame: number, clearStreak: number,
   *             byPack: Array<{ packId: string, name: string, emoji: string, count: number, colors?: string[], style?: string, custom?: true }> }}
   *             (los paquetes de profe van detrás de los planetas, con su aspecto y `custom: true`)
   */
  function summary(userId) {
    const { packs, activity, control, customPacks } = ctx.services;
    const off = !control.isModeOn('review');
    const rows = pending(userId);
    const counts = new Map();
    for (const row of rows) counts.set(row.packId, (counts.get(row.packId) ?? 0) + 1);
    const byPack = packs.list().filter((pack) => counts.has(pack.id))
      .map((pack) => ({ packId: pack.id, name: pack.name, emoji: pack.emoji, count: counts.get(pack.id) }));
    for (const [packId, n] of counts) {
      const look = packs.get(packId) ? null : customPacks?.lookOf(packId);
      if (look) byPack.push({ packId, name: look.name, emoji: look.emoji, count: n, colors: look.colors, style: look.style, custom: true });
    }
    return {
      pending: rows.length,
      canPlay: !off && rows.length > 0,
      off,
      questionsPerGame: Math.min(SOLO_MODES.review.questions, rows.length),
      clearStreak: activity.REVIEW_CLEAR_STREAK,
      byPack,
    };
  }

  /**
   * Elige preguntas falladas para una partida de repaso, al azar entre las pendientes.
   * @param {number} userId
   * @param {{ count?: number, packIds?: string[]|null, excludeIds?: string[], formats?: number, sounds?: boolean }} [opts]
   *        formats: qué formatos nuevos pueden salir (formatsLevel), con el mismo tope que en las demás partidas; sounds: si
   *        pueden salir las de sonido (si están encendidas)
   * @returns {object[]} preguntas internas (puede haber menos de `count`)
   */
  function pick(userId, { count = SOLO_MODES.review.questions, packIds = null, excludeIds = [], formats = 0, sounds = false } = {}) {
    const { questions } = ctx.services;
    const excluded = new Set(excludeIds);
    const wanted = packIds?.length ? new Set(packIds) : null;
    const candidates = pending(userId).filter((row) => !excluded.has(row.questionId) && (!wanted || wanted.has(row.packId)));
    const shuffled = createRng().shuffle(candidates).map((row) => questions.getQuestion(row.questionId)).filter((q) => knowsFormat(formats, q.t) && (sounds || !q.snd));
    const onlyTeacherPacks = candidates.every((row) => questions.isProviderPack(row.packId));
    if (onlyTeacherPacks) return shuffled.slice(0, count);
    const onMaps = questions.isMapGame([...new Set(shuffled.map((q) => q.packId))]);
    return spreadFormats(mixFormats(shuffled, count, formatCap(count), soundCap(count), onMaps ? tapShare(count) : null), null, onMaps ? isSpecialOnMaps : isSpecial);
  }

  return { pending, count, summary, pick };
}
