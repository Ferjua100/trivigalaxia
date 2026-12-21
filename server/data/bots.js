// Bots de la Batalla rápida: rellenan la sala cuando no hay suficientes jugadores (SPEC §5).
// Un bot NUNCA se hace pasar por una persona: su nombre termina en 🤖 y lleva isBot: true.
// Aquí solo hay datos; las decisiones (acertar o no, cuánto tarda) están en server/realtime/lib/bots.js.

/** Nombres simpáticos (sin el 🤖, que se añade siempre al mostrarlo). */
export const BOT_NAMES = Object.freeze([
  'Chispas', 'Tuerquita', 'Bip', 'Robi', 'Latita', 'Píxel', 'Voltio', 'Cometín', 'Zum', 'Tornillo',
  'Neutrón', 'Chip', 'Bolita', 'Rayito', 'Tictac', 'Antenas', 'Botón', 'Clic', 'Turbo', 'Muelle',
  'Bombilla', 'Satélite', 'Engranaje', 'Pilas', 'Circuito', 'Lunita', 'Orbi', 'Trasto', 'Cacharro', 'Dínamo',
]);

/** Marca que acompaña SIEMPRE al nombre de un bot. */
export const BOT_BADGE = '🤖';

/** Avatares que usan los bots: solo los de especie «robot» del catálogo, para que se les reconozca. */
export const BOT_AVATARS = Object.freeze(['bolt', 'tuerca', 'cristal']);

/**
 * Perfiles de habilidad. `accuracy[d]` = probabilidad de acertar una pregunta de dificultad d;
 * `speed` = [mínimo, máximo] de la fracción del tiempo que tarda en contestar (con 20 s: de 3 a 12 s,
 * para que el niño que contesta pronto no se aburra esperando al bot).
 * Están calibrados por simulación para que un niño de nivel medio (70 % de aciertos) gane entre el
 * 55 % y el 60 % de las batallas en las tres dificultades.
 */
export const BOT_PROFILES = Object.freeze([
  { id: 'despistado', weight: 3, accuracy: { 1: 0.58, 2: 0.57, 3: 0.56 }, speed: [0.25, 0.60] },
  { id: 'aplicado', weight: 4, accuracy: { 1: 0.65, 2: 0.64, 3: 0.63 }, speed: [0.20, 0.50] },
  { id: 'listillo', weight: 2, accuracy: { 1: 0.72, 2: 0.71, 3: 0.70 }, speed: [0.15, 0.42] },
]);

/**
 * Ajustes globales de los bots.
 * - `crowdPenalty[n]`: con n bots en la sala cada uno acierta un poco menos, para que la
 *   probabilidad de que gane el humano no se hunda al haber más rivales.
 * - `matchJitter`: cada bot tiene un «día» mejor o peor (± sobre su probabilidad de acierto).
 * - `trueFalseBonus`: en verdadero/falso acertar al azar ya es un 50 %.
 * - `botCountWeights[h]`: con h humanos en la cola, pesos de cuántos bots se añaden (índice = nº de bots).
 */
export const BOT_TUNING = Object.freeze({
  crowdPenalty: Object.freeze({ 1: 0, 2: 0.10, 3: 0.15 }),
  matchJitter: 0.07,
  trueFalseBonus: 0.08,
  minAccuracy: 0.2,
  maxAccuracy: 0.9,
  emoteChance: 0.12,
  botCountWeights: Object.freeze({ 1: [0, 45, 35, 20], 2: [50, 30, 20], 3: [70, 30], 4: [100] }),
});
