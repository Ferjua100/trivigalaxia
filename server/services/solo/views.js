// Vistas PÚBLICAS de una partida individual: lo único que puede ver el cliente. El estado interno
// lleva las claves de corrección; aquí se decide, campo a campo, qué sale (lista blanca).
// `questions` es siempre el servicio de preguntas: su face() da opciones, imágenes y tarjetas en el orden en que se sirvieron.
import { LADDER, POWERUP_LIMITS, ladderCoins, ladderSafeStep } from '../../../shared/constants.js';
import { isHands } from '../../../shared/hands.js';
import { toIso } from '../../lib/dates.js';
import { canWalk } from './ladder.js';
import { MODE_RULES, PHASES, SOLO_RULES, clockRoomMs } from './rules.js';

/** El id de verdad de una pregunta: en el repaso de los deberes lleva uno que solo vale allí. null: una cuenta o una palabra. */
export const realIdOf = ({ homework }, id) => (homework?.review ? homework.items[id]?.question ?? null : id);

/** null en el Repaso de siempre, si la pregunta es de unos deberes nuevos (assignments/play.js, hushed): ahí no se dice la dificultad. */
const shownD = (q) => (q.hushed ? null : q.d);

/**
 * Última pregunta ya corregida (fase 'feedback'), tal como se mostró: para repintar la corrección al
 * reanudar desde otro dispositivo. Sin tiempos ni comodines; la solución va en `result`. En la Escalera estelar lleva además
 * `eliminated` (posiciones tachadas por «Mitad» o por Lumi).
 * @returns {object|null}
 */
export function lastQuestionView(state, getQuestion, questions) {
  const entry = state.answers.at(-1);
  const q = entry ? getQuestion(entry.id) : null;
  if (!q || isReplaced(entry, q, questions)) return null;
  return {
    number: entry.index + 1, id: q.id, packId: q.packId, d: shownD(q), t: q.t, q: q.q, ...questions.face(q, entry.order, { solved: true }),
    // Escalera estelar: las respuestas que tacharon sus comodines, para repintarla igual en otro dispositivo
    ...(state.ladder && { eliminated: [...(entry.eliminated ?? [])] }),
  };
}

/**
 * «Ahora no puedo oír»: una vez por partida y sin haber gastado ya el escudo en ella (sería esquivar un fallo). En los deberes, solo
 * si el sonido ya no existe: nadie la puede contestar.
 */
export const canSkipSound = (state, sound) => (state.homework ? !sound.src : !state.cannotHear && state.current.shield !== 'used');

/**
 * Pregunta en curso SIN la respuesta: enunciado, opciones ya barajadas y tiempo que queda.
 * @param {import('../soloEngine.js').SoloState} state
 * @param {object} q    pregunta interna
 * @param {number} now
 * @param {object} questions
 */
export function questionView(state, q, now, questions) {
  const cur = state.current;
  const startsAt = cur.startsAt ?? cur.servedAt;
  const face = questions.face(q, cur.key.order);
  return {
    seq: cur.seq,                     // hay que devolverlo al contestar o usar un comodín
    number: state.index + 1,
    id: q.id,
    packId: q.packId,
    d: shownD(q),
    t: q.t,
    q: q.q,
    ...face,
    leadMs: Math.max(0, startsAt - now), // lo que falta para que corra el reloj: antes hay que oír el sonido (0 si no lleva)
    timeLimitMs: cur.limitMs,         // null en contrarreloj (manda el reloj de la partida)
    remainingMs: cur.deadlineAt === null ? null : Math.max(0, cur.deadlineAt - Math.max(now, startsAt)), // sin contar leadMs
    eliminated: [...cur.eliminated],  // posiciones tachadas (50/50, o el fallo perdonado por el escudo)
    powerup: cur.powerup,             // comodín ya usado en esta pregunta, o null
    double: cur.double,
    shield: cur.shield === 'armed',
    secondChance: cur.shield === 'used',
    canSkipSound: Boolean(face.sound) && canSkipSound(state, face.sound), // se ofrece «Ahora no puedo oír»
    // Escalera estelar: lo que han enseñado sus comodines en esta pregunta, en orden (se repinta igual al recargar). Nunca
    // lleva la solución, salvo cuando Lumi la dice ('sure'): eso es justo lo que regala el comodín.
    ...(state.ladder && { lifelines: structuredClone(cur.shown ?? []) }),
  };
}

/**
 * Escalera estelar (docs/ESCALERA.md §4.7): por dónde va y qué se juega. Lista blanca: del estado interno no salen ni
 * `used` ni `cleanStep` tal cual.
 * @param {import('../soloEngine.js').SoloState} state
 * @param {number|null} coinsLeftToday monedas que aún caben hoy en la hucha de las partidas
 */
export function ladderView(state, coinsLeftToday = null) {
  const { table, step, used, outcome, carried } = state.ladder;
  const over = Boolean(outcome) || state.phase === PHASES.finished;
  const question = over || step >= LADDER.steps ? null : step + 1;
  const safeStep = ladderSafeStep(step);
  return {
    table,
    step,
    question,
    coins: ladderCoins(table, step),
    nextCoins: question === null ? null : ladderCoins(table, question),
    safeStep,
    safeCoins: ladderCoins(table, safeStep),
    canWalk: canWalk(state) && (state.phase === PHASES.question || state.phase === PHASES.feedback),
    lifelines: Object.fromEntries(LADDER.lifelines.map((id) => [id, !used.includes(id)])),
    // los que ya venían gastados de una Escalera dejada hoy sin subir ningún peldaño (§4.9): la pantalla lo explica al empezar
    carried: [...(carried ?? [])],
    plan: [...(state.difficultyPlan ?? [])],
    outcome,
    coinsLeftToday,
  };
}

/** Datos públicos del intento de deberes (lista blanca), o null en los demás modos. */
function homeworkView({ homework }) {
  if (!homework || homework.kind === 'assignment') return null; // los nuevos van en `assignment` (services/assignments/play.js, positionOf)
  const { id, title, groupName, attempt, answeredBefore, totalQuestions, rewarded, packs } = homework;
  return { id, title, groupName, attempt, answeredBefore, totalQuestions, rewarded, packs };
}

/**
 * Estado de la partida para el marcador.
 * @param {import('../soloEngine.js').SoloState} state
 * @param {number} now
 * @param {Record<string, number>} inventory comodines que le quedan al jugador
 * @param {{ coinsLeftToday?: number|null }} [extra] lo que no está en el estado (Escalera estelar)
 */
export function gameView(state, now, inventory, extra = {}) {
  const ladder = state.ladder ? ladderView(state, extra.coinsLeftToday ?? null) : null;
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
    canFinish: ladder ? ladder.canWalk : rules.earlyFinish,
    ...(ladder && { ladder }),
    startedAt: toIso(state.createdAt),
    expiresInMs: Math.max(0, state.expiresAt - now),
  };
}

/** Tipo de una pregunta contestada, aunque ya no exista. Las respuestas guardadas antes de los formatos nuevos no lo llevan. */
const typeOf = (entry, q) => q?.t ?? entry.t ?? (entry.order ? 'multiple' : 'truefalse');
export const shareOf = (entry) => entry.share ?? (entry.correct ? 1 : 0);
/** Una actualización ha puesto otra pregunta en ese id: con la de ahora, lo que se contestó no se entendería. */
const isReplaced = (entry, q, questions) => Boolean(q) && !questions.fitsKey(q, { t: typeOf(entry), order: entry.order, correct: entry.correctAnswer });

/**
 * Lista de preguntas ya contestadas para la pantalla de repaso del final (aquí SÍ va la respuesta
 * correcta: todas están ya respondidas). Las que una actualización ha cambiado por otras a media partida no salen.
 * @param {import('../soloEngine.js').SoloState} state
 * @param {(id: string) => object|null} getQuestion
 * @param {object} questions
 */
export function answersView(state, getQuestion, questions) {
  return state.answers.flatMap((entry) => {
    const q = getQuestion(entry.id);
    if (isReplaced(entry, q, questions)) return [];
    return [{
      number: entry.index + 1,
      id: entry.id,
      packId: entry.packId,
      d: q?.hushed ? null : entry.d,
      t: typeOf(entry, q),
      q: q?.q ?? '',
      ...questions.face(q ?? { t: typeOf(entry, q) }, q ? entry.order : null, { solved: true }),
      answer: entry.answer,
      correct: entry.correct,
      share: shareOf(entry),
      near: entry.near ?? false,
      timedOut: entry.timedOut,
      correctAnswer: entry.correctAnswer,
      explanation: q?.x ?? '',
      ...(q && questions.reportFields(q, realIdOf(state, q.id))),
      ms: entry.ms,
      points: entry.points,
      // cómo se llaman los sitios del mapa (la que valía y la tocada), o con qué se explica el fallo al poner el reloj y al pagar
      ...((q?.t === 'tap' || isHands(q)) && { texts: questions.solvedTexts(q, entry.order, [entry.answer]) }),
      powerup: entry.powerup,
      secondChance: entry.secondChance,
    }];
  });
}
