// Reglas de las partidas individuales que NO están en shared/constants.js (son decisiones del
// motor, no del contrato con el cliente; lo que el cliente necesita saber viaja en cada respuesta).
import { ADVENTURE, LADDER, SOLO_MODES } from '../../../shared/constants.js';

export const SOLO_RULES = Object.freeze({
  inactivityMs: 15 * 60_000,     // una partida sin actividad durante este tiempo se da por abandonada
  cleanupEveryMs: 60_000,        // cada cuánto se barren las partidas caducadas
  answerGraceMs: 1500,           // tolerancia de red: una respuesta que llega hasta 1,5 s tarde aún vale
  freezeMs: 10_000,              // comodín «Congelar»
  minFreezeMs: 1000,             // contrarreloj: si al tope le falta menos que esto, «Congelar» no se gasta
  timeattackBonusMs: 2000,       // contrarreloj: +2 s por acierto
  timeattackPenaltyMs: 3000,     // contrarreloj: −3 s por fallo
  survivalStepEvery: 5,          // supervivencia: la dificultad sube cada 5 aciertos
  reviewCoinsPerCorrect: 1,      // repaso: «da XP pero pocas monedas»
  minAnswersForCompletionXp: 5,  // sin esto, crear y terminar partidas vacías regalaría XP
  // Solo las N primeras partidas individuales que cuentan cada día dan la XP de «partida terminada»:
  // 5 respuestas falladas a propósito + «Terminar» no pueden convertirse en XP (y niveles, monedas,
  // gemas, cofres) sin límite. La XP por acierto no tiene este tope.
  completionXpGamesPerDay: 20,
  // Contrarreloj y supervivencia no tienen nº de preguntas: tras estas respuestas la partida se da
  // por TERMINADA (no abandonada). Acota el estado que se copia y guarda en cada jugada, y el resumen.
  maxEndlessAnswers: 200,
  // Lo que una sola partida individual puede sumar a la clasificación semanal (la puntuación que se
  // enseña no cambia). Una partida de 10-12 preguntas perfecta y rapidísima ronda los 5000 puntos.
  maxWeeklyPointsPerGame: 10_000,
  perfectMinAnswers: 8,         // partida perfecta = sin fallos con al menos 8 preguntas (ECONOMY.coinsPerfectGame)
  dailyDifficulties: Object.freeze([1, 1, 1, 1, 2, 2, 2, 3, 3, 3]), // reto diario: de fácil a difícil
  maxPacksPerGame: 60,
});

// Deberes: ver `homework` y `assignment`, al final.
const HOMEWORK_RULES = { total: null, timer: false, clockMs: null, lives: null, choosePacks: false, adaptive: false, powerups: false, earlyFinish: false, perfectBonus: false };
/**
 * Qué cambia de un modo a otro. `total` = nº de preguntas (null = sin fin), `timer` = hay tiempo
 * por pregunta, `clockMs` = reloj global (`clockMaxMs` = lo más que puede durar la partida), `lives` = vidas, `choosePacks` = el jugador elige planetas,
 * `adaptive` = la dificultad 'auto' se adapta durante la partida, `earlyFinish` = se puede terminar
 * cuando se quiera cobrando lo ganado. `only` = único tipo de pregunta que sale (sin formatos nuevos ni sonido),
 * `inactivityMs` = cuánto aguanta sin actividad (si falta, SOLO_RULES.inactivityMs).
 */
export const MODE_RULES = Object.freeze({
  classic: { total: SOLO_MODES.classic.questions, timer: true, clockMs: null, lives: null, choosePacks: true, adaptive: true, powerups: true, earlyFinish: false, perfectBonus: true },
  timeattack: { total: null, timer: false, clockMs: SOLO_MODES.timeattack.seconds * 1000, clockMaxMs: SOLO_MODES.timeattack.maxSeconds * 1000, lives: null, choosePacks: true, adaptive: true, powerups: true, earlyFinish: true, perfectBonus: true },
  survival: { total: null, timer: true, clockMs: null, lives: SOLO_MODES.survival.lives, choosePacks: true, adaptive: false, powerups: true, earlyFinish: true, perfectBonus: true },
  // Escalera estelar (docs/ESCALERA.md): sin reloj ni comodines de inventario; «terminar» es plantarse. Solo preguntas de cuatro opciones.
  // `views`: versión de las pantallas (shared/version.js) desde la que el cliente sabe jugarlo. Una pestaña anterior que ya tenía
  // en memoria la pantalla de partida la pintaría como una partida con reloj: al pedir la partida recibe 'client_outdated'.
  ladder: { total: LADDER.steps, timer: false, clockMs: null, lives: null, choosePacks: true, adaptive: false, powerups: false, earlyFinish: true, perfectBonus: false, only: 'multiple', inactivityMs: 30 * 60_000, views: 4 },
  adventure: { total: ADVENTURE.questionsPerLevel, timer: true, clockMs: null, lives: null, choosePacks: false, adaptive: true, powerups: true, earlyFinish: false, perfectBonus: true },
  daily: { total: SOLO_MODES.daily.questions, timer: true, clockMs: null, lives: null, choosePacks: false, adaptive: false, powerups: false, earlyFinish: false, perfectBonus: true },
  review: { total: SOLO_MODES.review.questions, timer: true, clockMs: null, lives: null, choosePacks: false, adaptive: false, powerups: true, earlyFinish: false, perfectBonus: false },
  // Deberes (docs/CLASES.md): sin prisas ni comodines. El número de preguntas es el de las que faltan en el intento.
  homework: HOMEWORK_RULES,
  // Los deberes nuevos (docs/DEBERES.md §8.1): lo mismo. Una pestaña anterior no los conoce.
  assignment: { ...HOMEWORK_RULES, views: 14 },
});

/** Lo que una partida de ese modo aguanta sin actividad antes de cerrarse sola. */
export const inactivityMsOf = (mode) => MODE_RULES[mode]?.inactivityMs ?? SOLO_RULES.inactivityMs;

/**
 * Comodines de la Escalera estelar (docs/ESCALERA.md §4.5). No viajan al cliente. Todo va por la dificultad de la PREGUNTA (q.d).
 *   crowd: `right` = probabilidad de que la más votada sea la correcta; `lead` = puntos que le saca la primera a la segunda
 *          cuando acierta con holgura; `close` = probabilidad de que, acertando, gane solo por poco; `tail` = votos de cada
 *          una de las demás. `crowdCloseLead`: la ventaja «por poco», la MISMA cuando acierta por poco y cuando se equivoca.
 *          Así una votación igualada no delata nada: `close` está puesto para que, con el público igualado, la más votada
 *          siga siendo la buena unas 6 de cada 10 veces (right × close > 1 − right). Seguir a la más votada acierta `right`,
 *          y no hay regla que acierte más.
 *   lumiKnows / lumiKnowsOfTwo: probabilidad de que Lumi sepa la respuesta (con tres o cuatro en pie / con dos).
 *   lumiLines: variantes de frase entre las que elige el servidor (la pantalla dice la misma al recargar).
 */
export const LADDER_RULES = Object.freeze({
  crowd: Object.freeze({
    1: Object.freeze({ right: 0.95, close: 0.08, lead: Object.freeze([40, 60]), tail: Object.freeze([2, 6]) }),
    2: Object.freeze({ right: 0.88, close: 0.2, lead: Object.freeze([26, 44]), tail: Object.freeze([3, 9]) }),
    3: Object.freeze({ right: 0.78, close: 0.4, lead: Object.freeze([12, 28]), tail: Object.freeze([4, 12]) }),
    4: Object.freeze({ right: 0.68, close: 0.7, lead: Object.freeze([10, 16]), tail: Object.freeze([5, 15]) }),
  }),
  crowdCloseLead: Object.freeze([2, 8]),
  lumiKnows: Object.freeze({ 1: 0.9, 2: 0.75, 3: 0.6, 4: 0.45 }),
  lumiKnowsOfTwo: Object.freeze({ 1: 0.95, 2: 0.85, 3: 0.75, 4: 0.65 }),
  lumiLines: 4,
});

export const SOLO_MODE_IDS = Object.freeze(Object.keys(MODE_RULES).filter((mode) => mode !== 'assignment'));
/** Todos los que se pueden crear: los de arriba y los deberes nuevos. */
export const GAME_MODE_IDS = Object.freeze(Object.keys(MODE_RULES));
/** Los modos que elige el jugador: los deberes los manda el profe y no salen en récords ni en estadísticas por modo. */
export const CHOSEN_MODE_IDS = Object.freeze(SOLO_MODE_IDS.filter((mode) => mode !== 'homework'));

/** Lo que aún se puede alargar el reloj global (contrarreloj) sin pasar del tope de la partida. */
export const clockRoomMs = (clock) => (clock.endsAt === null ? clock.maxMs - clock.totalMs : Math.max(0, clock.maxAt - clock.endsAt));

/** Fases de una partida: 'ready' (creada en espera) → 'question' ⇄ 'feedback' → 'finished'. */
export const PHASES = Object.freeze({ ready: 'ready', question: 'question', feedback: 'feedback', finished: 'finished' });
