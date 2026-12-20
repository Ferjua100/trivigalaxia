// Cerebro de los bots de la Batalla rápida: funciones puras (con RNG inyectable) que deciden
// cuántos bots entran, quiénes son y qué contestan. Los datos están en server/data/bots.js.
import { BOT_AVATARS, BOT_BADGE, BOT_NAMES, BOT_PROFILES, BOT_TUNING } from '../../data/bots.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Nombre visible de un bot: siempre con la marca 🤖. */
export const botDisplayName = (name) => `${name} ${BOT_BADGE}`;

/** Cuántos bots se añaden a una sala con `humans` jugadores reales (sin pasar de 4 en total). */
export function pickBotCount(humans, rng) {
  const weights = BOT_TUNING.botCountWeights[humans] ?? [100];
  const options = weights.map((weight, count) => ({ count, weight }));
  return rng.weighted(options)?.count ?? 0;
}

/**
 * Crea `count` bots con nombre, avatar, perfil y «día» (mood) distintos.
 * @returns {Array<{ name: string, avatar: string, profile: object, mood: number }>}
 */
export function createBots(count, rng) {
  const names = rng.sample(BOT_NAMES, count);
  return names.map((name) => ({
    name: botDisplayName(name),
    avatar: rng.pick(BOT_AVATARS),
    profile: rng.weighted(BOT_PROFILES),
    mood: (rng() * 2 - 1) * BOT_TUNING.matchJitter,
  }));
}

/** Probabilidad de que este bot acierte una pregunta de dificultad `d` habiendo `botCount` bots en la sala. */
export function botAccuracy(bot, { d, t }, botCount = 1) {
  const base = bot.profile.accuracy[d] ?? bot.profile.accuracy[2];
  const crowd = BOT_TUNING.crowdPenalty[botCount] ?? BOT_TUNING.crowdPenalty[3];
  const bonus = t === 'truefalse' ? BOT_TUNING.trueFalseBonus : 0;
  return clamp(base + bot.mood + bonus - crowd, BOT_TUNING.minAccuracy, BOT_TUNING.maxAccuracy);
}

/**
 * Decide la respuesta de un bot a una pregunta: si acierta, qué marca y cuánto tarda.
 * @param {object} bot
 * @param {{ question: { d: number, t: string }, key: { t: string, order: number[]|null, correct: number|boolean },
 *           durationMs: number, minMs: number, botCount: number, rng: Function }} round
 * @returns {{ answer: number|boolean, correct: boolean, delayMs: number }}
 */
export function planBotAnswer(bot, { question, key, durationMs, minMs, botCount, rng }) {
  const correct = rng.chance(botAccuracy(bot, question, botCount));
  let answer = key.correct;
  if (!correct) {
    answer = key.t === 'truefalse' ? !key.correct : rng.pick(key.order.map((_, i) => i).filter((i) => i !== key.correct));
  }
  const [fastest, slowest] = bot.profile.speed;
  // Las preguntas difíciles (y las que falla) se las piensa un poco más.
  const thinking = fastest + (slowest - fastest) * rng() + (question.d - 1) * 0.04 + (correct ? 0 : 0.06);
  const latest = Math.max(minMs, durationMs * 0.95);
  return { answer, correct, delayMs: Math.round(clamp(durationMs * thinking, minMs, latest)) };
}
