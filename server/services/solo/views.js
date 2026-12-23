// Vistas PÚBLICAS de una partida individual: lo único que puede ver el cliente. El estado interno
// lleva las claves de corrección; aquí se decide, campo a campo, qué sale (lista blanca).
// `images` es siempre el servicio de imágenes (services/images.js): añade `image` y `optionImages`, barajadas como las opciones.
import { POWERUP_LIMITS } from '../../../shared/constants.js';
import { toIso } from '../../lib/dates.js';
import { MODE_RULES, PHASES, SOLO_RULES, clockRoomMs } from './rules.js';

const servedOptions = (q, order, images) => (order ? images.optionTexts(q, order) : null);

/**
 * Última pregunta ya corregida (fase 'feedback'), tal como se mostró: para repintar la corrección al
 * reanudar desde otro dispositivo. Sin tiempos ni comodines; la solución va en `result`.
 * @returns {object|null}
 */
export function lastQuestionView(state, getQuestion, images) {
  const entry = state.answers.at(-1);
  const q = entry ? getQuestion(entry.id) : null;
  if (!q) return null;
  return { number: entry.index + 1, id: q.id, packId: q.packId, d: q.d, t: q.t, q: q.q, options: servedOptions(q, entry.order, images), ...images.fields(q, entry.order) };
}

/**
 * Pregunta en curso SIN la respuesta: enunciado, opciones ya barajadas y tiempo que queda.
 * @param {import('../soloEngine.js').SoloState} state
 * @param {object} q    pregunta interna
 * @param {number} now
 * @param {object} images
 */
export function questionView(state, q, now, images) {
  const cur = state.current;
  return {
    seq: cur.seq,                     // hay que devolverlo al contestar o usar un comodín
    number: state.index + 1,
    id: q.id,
    packId: q.packId,
    d: q.d,
    t: q.t,
    q: q.q,
    options: servedOptions(q, cur.key.order, images),
    ...images.fields(q, cur.key.order),
    timeLimitMs: cur.limitMs,         // null en contrarreloj (manda el reloj de la partida)
    remainingMs: cur.deadlineAt === null ? null : Math.max(0, cur.deadlineAt - now),
    eliminated: [...cur.eliminated],  // posiciones tachadas (50/50, o el fallo perdonado por el escudo)
    powerup: cur.powerup,             // comodín ya usado en esta pregunta, o null
    double: cur.double,
    shield: cur.shield === 'armed',
    secondChance: cur.shield === 'used',
  };
}

/** Datos públicos del intento de deberes (lista blanca), o null en los demás modos. */
function homeworkView({ homework }) {
  if (!homework) return null;
  const { id, title, groupName, attempt, answeredBefore, totalQuestions, rewarded, packs } = homework;
  return { id, title, groupName, attempt, answeredBefore, totalQuestions, rewarded, packs };
}

/**
 * Estado de la partida para el marcador.
 * @param {import('../soloEngine.js').SoloState} state
 * @param {number} now
 * @param {Record<string, number>} inventory comodines que le quedan al jugador
 */
export function gameView(state, now, inventory) {
  const rules = MODE_RULES[state.mode];
  const clock = state.clock && {
    totalMs: state.clock.totalMs,
    remainingMs: state.clock.endsAt === null ? state.clock.totalMs : Math.max(0, state.clock.endsAt - now),
    running: state.clock.endsAt !== null && state.phase !== PHASES.finished,
    bonusMs: SOLO_RULES.timeattackBonusMs,
    penaltyMs: SOLO_RULES.timeattackPenaltyMs,
    maxMs: state.clock.maxMs,         // lo más que puede durar la partida
    roomMs: clockRoomMs(state.clock), // lo que aún se puede alargar (0 = ya no se suman segundos)
  };
  return {
    id: state.id,
    mode: state.mode,
    phase: state.phase,
    packIds: state.packIds,
    difficulty: state.difficulty,
    currentDifficulty: state.level,
    answered: state.index,
    total: state.total,
    correct: state.correct,
    wrong: state.wrong,
    score: state.score,
    streak: state.streak,
    maxStreak: state.maxStreak,
    lives: state.lives,
    maxLives: state.maxLives,
    clock: clock || null,
    powerups: {
      allowed: rules.powerups,
      used: [...state.powerupsUsed],
      remainingInGame: rules.powerups ? Math.max(0, POWERUP_LIMITS.perGame - state.powerupsUsed.length) : 0,
      usedOnQuestion: Boolean(state.current?.powerup),
      inventory,
    },
    adventure: state.adventure,
    trial: state.trial,
    dailyDay: state.dailyDay,
    homework: homeworkView(state),
    // Nombre y aspecto de los paquetes de profe de `packIds` (el alumno puede no tenerlos: deberes, clase, repaso).
    teacherPacks: state.teacherPacks ?? [],
    canFinish: rules.earlyFinish,
    startedAt: toIso(state.createdAt),
    expiresInMs: Math.max(0, state.expiresAt - now),
  };
}

/**
 * Lista de preguntas ya contestadas para la pantalla de repaso del final (aquí SÍ va la respuesta
 * correcta: todas están ya respondidas).
 * @param {import('../soloEngine.js').SoloState} state
 * @param {(id: string) => object|null} getQuestion
 * @param {object} images
 */
export function answersView(state, getQuestion, images) {
  return state.answers.map((entry) => {
    const q = getQuestion(entry.id);
    return {
      number: entry.index + 1,
      id: entry.id,
      packId: entry.packId,
      d: entry.d,
      t: q?.t ?? (entry.order ? 'multiple' : 'truefalse'),
      q: q?.q ?? '',
      options: q ? servedOptions(q, entry.order, images) : null,
      ...images.fields(q, entry.order),
      answer: entry.answer,
      correct: entry.correct,
      timedOut: entry.timedOut,
      correctAnswer: entry.correctAnswer,
      explanation: q?.x ?? '',
      ms: entry.ms,
      points: entry.points,
      powerup: entry.powerup,
      secondChance: entry.secondChance,
    };
  });
}
