// Dificultad de las partidas individuales: adaptativa ('auto'), curva de supervivencia y rampa del
// jefe. Funciones puras (sin estado ni base de datos); las usa el motor (soloEngine.js).
// No es un servicio: no exporta fábrica por defecto.
import { ADAPTIVE, DIFFICULTIES, DIFFICULTY_AUTO, gradeToDifficulty } from '../../shared/constants.js';
import { SOLO_RULES } from './solo/rules.js';

const MIN = 1;
const MAX = Object.keys(DIFFICULTIES).length;
const clamp = (d) => Math.max(MIN, Math.min(MAX, d));

/** Dificultad numérica con la que empieza una partida: la elegida, o la del curso si es 'auto'. */
export function startingDifficulty(difficulty, grade) {
  return difficulty === DIFFICULTY_AUTO ? gradeToDifficulty(grade) : difficulty;
}

/** Estado inicial de la adaptativa: aciertos y fallos seguidos desde el último cambio. */
export const createAdaptive = () => ({ correctRun: 0, wrongRun: 0 });

/**
 * Aplica una respuesta a la adaptativa (ADAPTIVE): sube tras N aciertos seguidos y baja tras M
 * fallos seguidos. Al cambiar de dificultad las rachas vuelven a cero.
 * @param {number} level  dificultad actual (1-3)
 * @param {{ correctRun: number, wrongRun: number }} adaptive
 * @param {boolean} correct
 * @returns {{ level: number, adaptive: { correctRun: number, wrongRun: number }, change: -1|0|1 }}
 */
export function adaptiveStep(level, adaptive, correct) {
  const correctRun = correct ? adaptive.correctRun + 1 : 0;
  const wrongRun = correct ? 0 : adaptive.wrongRun + 1;
  if (correctRun >= ADAPTIVE.upAfterCorrect) {
    const next = clamp(level + 1);
    return { level: next, adaptive: createAdaptive(), change: next > level ? 1 : 0 };
  }
  if (wrongRun >= ADAPTIVE.downAfterWrong) {
    const next = clamp(level - 1);
    return { level: next, adaptive: createAdaptive(), change: next < level ? -1 : 0 };
  }
  return { level, adaptive: { correctRun, wrongRun }, change: 0 };
}

/** Supervivencia: la dificultad sube un escalón cada `survivalStepEvery` aciertos. */
export function survivalDifficulty(base, correct) {
  return clamp(base + Math.floor(correct / SOLO_RULES.survivalStepEvery));
}

/**
 * Jefe de Campaña: dificultad creciente en tres tramos alrededor de la base (más fácil → base →
 * más difícil), para que un niño de 1.º no se encuentre un jefe hecho solo de preguntas de 6.º.
 * @returns {number[]} dificultad de cada pregunta, en orden
 */
export function bossDifficulties(base, total) {
  const ramp = [clamp(base - 1), clamp(base), clamp(base + 1)];
  return Array.from({ length: total }, (_, i) => ramp[Math.min(ramp.length - 1, Math.floor((i * ramp.length) / total))]);
}
