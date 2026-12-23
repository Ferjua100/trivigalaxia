// Reglas de las partidas individuales que NO están en shared/constants.js (son decisiones del
// motor, no del contrato con el cliente; lo que el cliente necesita saber viaja en cada respuesta).
import { ADVENTURE, SOLO_MODES } from '../../../shared/constants.js';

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

/**
 * Qué cambia de un modo a otro. `total` = nº de preguntas (null = sin fin), `timer` = hay tiempo
 * por pregunta, `clockMs` = reloj global (`clockMaxMs` = lo más que puede durar la partida), `lives` = vidas, `choosePacks` = el jugador elige planetas,
 * `adaptive` = la dificultad 'auto' se adapta durante la partida, `earlyFinish` = se puede terminar
 * cuando se quiera cobrando lo ganado.
 */
export const MODE_RULES = Object.freeze({
  classic: { total: SOLO_MODES.classic.questions, timer: true, clockMs: null, lives: null, choosePacks: true, adaptive: true, powerups: true, earlyFinish: false, perfectBonus: true },
  timeattack: { total: null, timer: false, clockMs: SOLO_MODES.timeattack.seconds * 1000, clockMaxMs: SOLO_MODES.timeattack.maxSeconds * 1000, lives: null, choosePacks: true, adaptive: true, powerups: true, earlyFinish: true, perfectBonus: true },
  survival: { total: null, timer: true, clockMs: null, lives: SOLO_MODES.survival.lives, choosePacks: true, adaptive: false, powerups: true, earlyFinish: true, perfectBonus: true },
  adventure: { total: ADVENTURE.questionsPerLevel, timer: true, clockMs: null, lives: null, choosePacks: false, adaptive: true, powerups: true, earlyFinish: false, perfectBonus: true },
  daily: { total: SOLO_MODES.daily.questions, timer: true, clockMs: null, lives: null, choosePacks: false, adaptive: false, powerups: false, earlyFinish: false, perfectBonus: true },
  review: { total: SOLO_MODES.review.questions, timer: true, clockMs: null, lives: null, choosePacks: false, adaptive: false, powerups: true, earlyFinish: false, perfectBonus: false },
  // Deberes (docs/CLASES.md): sin prisas ni comodines. El número de preguntas es el de las que faltan en el intento.
  homework: { total: null, timer: false, clockMs: null, lives: null, choosePacks: false, adaptive: false, powerups: false, earlyFinish: false, perfectBonus: false },
});

export const SOLO_MODE_IDS = Object.freeze(Object.keys(MODE_RULES));
/** Los modos que elige el jugador: los deberes los manda el profe y no salen en récords ni en estadísticas por modo. */
export const CHOSEN_MODE_IDS = Object.freeze(SOLO_MODE_IDS.filter((mode) => mode !== 'homework'));

/** Lo que aún se puede alargar el reloj global (contrarreloj) sin pasar del tope de la partida. */
export const clockRoomMs = (clock) => (clock.endsAt === null ? clock.maxMs - clock.totalMs : Math.max(0, clock.maxAt - clock.endsAt));

/** Fases de una partida: 'ready' (creada en espera) → 'question' ⇄ 'feedback' → 'finished'. */
export const PHASES = Object.freeze({ ready: 'ready', question: 'question', feedback: 'feedback', finished: 'finished' });
