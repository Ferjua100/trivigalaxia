// Dificultad de las partidas individuales: adaptativa ('auto'), curva de supervivencia y rampa del
// jefe. Funciones puras (sin estado ni base de datos); las usa el motor (soloEngine.js).
// No es un servicio: no exporta fábrica por defecto.
import { ADAPTIVE, DIFFICULTY_AUTO, MAX_DIFFICULTY, MAX_GRADE_DIFFICULTY, autoMaxDifficulty, gradeToDifficulty } from '../../shared/constants.js';
import { SOLO_RULES } from './solo/rules.js';

const MIN = 1;
const MAX = MAX_DIFFICULTY; // 4 = Experto
const clamp = (d, max = MAX) => Math.max(MIN, Math.min(max, d));

/**
 * La dificultad encendida más alta que no supera `d` (interruptores del profe, services/control.js).
 * @param {number} d  @param {number[]|null} allowed  encendidas (Fácil siempre lo está); null = todas
 */
export const highestAllowed = (d, allowed) => (allowed ? Math.max(MIN, ...allowed.filter((id) => id <= d)) : d);

/** Dificultad numérica con la que empieza una partida: la elegida, o la del curso si es 'auto' (nunca Experto). */
export function startingDifficulty(difficulty, grade) {
  return difficulty === DIFFICULTY_AUTO ? gradeToDifficulty(grade) : difficulty;
}

/**
 * Tope al que puede subir sola la dificultad de una partida (Automática y Supervivencia): Experto solo en
 * 5.º-6.º; en cursos menores, Difícil. Quien elige Experto a mano se queda en Experto, sea cual sea su curso.
 */
export function maxDifficulty(difficulty, grade) {
  return Math.max(startingDifficulty(difficulty, grade), autoMaxDifficulty(grade));
}

/** Estado inicial de la adaptativa: aciertos y fallos seguidos desde el último cambio. */
export const createAdaptive = () => ({ correctRun: 0, wrongRun: 0 });

/**
 * Aplica una respuesta a la adaptativa (ADAPTIVE): sube tras N aciertos seguidos y baja tras M
 * fallos seguidos. Al cambiar de dificultad las rachas vuelven a cero.
 *
 * Con dificultades apagadas (`allowed`) el nivel que se juega es el encendido más alto que no supera al que tocaría.
 * El que tocaría se guarda en `adaptive.nominal`: con Difícil apagada y Experto encendida, de Media se sube a Experto
 * con seis aciertos seguidos (dos escalones), no con tres.
 * @param {number} level  dificultad actual (1-4)
 * @param {{ correctRun: number, wrongRun: number }} adaptive
 * @param {boolean} correct
 * @param {number} [max]  tope de la partida (maxDifficulty)
 * @param {number[]|null} [allowed]  dificultades encendidas al empezar la partida (null = todas)
 * @returns {{ level: number, adaptive: { correctRun: number, wrongRun: number, nominal?: number }, change: -1|0|1 }}
 */
export function adaptiveStep(level, adaptive, correct, max = MAX, allowed = null) {
  if (allowed) return limitedStep(level, adaptive, correct, max, allowed);
  const correctRun = correct ? adaptive.correctRun + 1 : 0;
  const wrongRun = correct ? 0 : adaptive.wrongRun + 1;
  if (correctRun >= ADAPTIVE.upAfterCorrect) {
    const next = clamp(level + 1, max);
    return { level: next, adaptive: createAdaptive(), change: next > level ? 1 : 0 };
  }
  if (wrongRun >= ADAPTIVE.downAfterWrong) {
    const next = clamp(level - 1);
    return { level: next, adaptive: createAdaptive(), change: next < level ? -1 : 0 };
  }
  return { level, adaptive: { correctRun, wrongRun }, change: 0 };
}

/** adaptiveStep con dificultades apagadas: al subir cuenta el nivel que tocaría; al bajar, el que se está jugando. */
function limitedStep(level, adaptive, correct, max, allowed) {
  const nominal = adaptive.nominal ?? level;
  const step = adaptiveStep(correct ? nominal : level, adaptive, correct, max);
  if (step.change === 0) return { level, adaptive: { ...step.adaptive, nominal: !correct && step.adaptive.wrongRun === 0 ? level : nominal }, change: 0 };
  const next = highestAllowed(step.level, allowed);
  return { level: next, adaptive: { ...step.adaptive, nominal: step.level }, change: Math.sign(next - level) };
}

/** Supervivencia: la dificultad sube un escalón cada `survivalStepEvery` aciertos, hasta el tope de la partida (maxDifficulty). */
export function survivalDifficulty(base, correct, max = MAX) {
  return clamp(base + Math.floor(correct / SOLO_RULES.survivalStepEvery), max);
}

/**
 * Jefe de Campaña: dificultad creciente en tres tramos alrededor de la base (más fácil → base →
 * más difícil), para que un niño de 1.º no se encuentre un jefe hecho solo de preguntas de 6.º.
 * El último tramo no entra en Experto si no se eligió Experto: con base Difícil el jefe es 2 → 3 → 3
 * (como antes de existir Experto); con base Experto, 3 → 4 → 4.
 * @returns {number[]} dificultad de cada pregunta, en orden
 */
export function bossDifficulties(base, total) {
  const top = Math.max(base, MAX_GRADE_DIFFICULTY);
  const ramp = [clamp(base - 1), clamp(base), Math.min(top, clamp(base + 1))];
  return Array.from({ length: total }, (_, i) => ramp[Math.min(ramp.length - 1, Math.floor((i * ramp.length) / total))]);
}
