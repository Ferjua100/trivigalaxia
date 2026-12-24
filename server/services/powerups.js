// Comodines de las partidas individuales: cuándo se pueden usar y qué efecto tienen sobre el estado
// de la partida. Funciones sin base de datos; el cobro en el inventario lo hace services/games.js en
// la misma transacción. No es un servicio (no exporta fábrica por defecto).
import { POWERUPS, POWERUP_LIMITS } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { fiftyRefusal } from './questions.js';
import { MODE_RULES, PHASES, SOLO_RULES, clockRoomMs } from './solo/rules.js';

export const POWERUP_IDS = Object.freeze(Object.keys(POWERUPS));

/**
 * Comprueba que el comodín se puede usar ahora mismo en esta partida (sin mirar el inventario).
 * Lanza 'conflict' (no toca en este momento) o 'validation' (no vale para esta pregunta).
 * @param {import('./soloEngine.js').SoloState} state
 * @param {string} powerupId
 * @param {{ clockExpired: Function, questionExpired: Function }} engine
 */
export function assertPowerupUsable(state, powerupId, engine) {
  if (!MODE_RULES[state.mode].powerups) {
    if (state.mode === 'ladder') throw errors.conflict('En la Escalera estelar se juega con sus tres comodines.', { reason: 'not_allowed' });
    throw errors.conflict(`En ${state.mode === 'homework' ? 'los deberes' : 'el reto diario'} no se pueden usar comodines.`, { reason: 'not_allowed' });
  }
  if (state.phase !== PHASES.question) throw errors.conflict('Ahora no hay ninguna pregunta en la que usar el comodín.', { reason: 'no_question' });
  if (state.powerupsUsed.length >= POWERUP_LIMITS.perGame) {
    throw errors.conflict(`Ya has usado ${POWERUP_LIMITS.perGame} comodines en esta partida.`, { reason: 'game_limit' });
  }
  if (state.current.powerup) throw errors.conflict('Solo puedes usar un comodín en cada pregunta.', { reason: 'question_limit' });
  if (engine.clockExpired(state) || engine.questionExpired(state)) throw errors.conflict('¡Se acabó el tiempo! Ya no puedes usar el comodín.', { reason: 'time_over' });
  if (powerupId === 'freeze' && state.clock && clockRoomMs(state.clock) < SOLO_RULES.minFreezeMs) {
    throw errors.conflict(`Has llegado al tiempo máximo (${state.clock.maxMs / 60_000} minutos) y «Congelar» ya no puede darte más. Guárdalo para otra partida.`, { reason: 'max_time' });
  }
  const refusal = powerupId === 'fifty' ? fiftyRefusal(state.current.key.t) : null;
  if (refusal) throw errors.validation(refusal, { field: 'powerup' });
}

/**
 * Aplica el efecto del comodín a la pregunta en curso y lo apunta en la partida.
 * @param {import('./soloEngine.js').SoloState} state
 * @param {string} powerupId
 * @param {object} tools
 * @param {object} tools.questions     servicio de preguntas (50/50)
 * @param {object} tools.engine        motor (saltar, alargar el reloj)
 * @param {object|null} [tools.replacement] pregunta de recambio para «Saltar» en modos con plan
 * @returns {object} efecto para el cliente: { eliminated } | { addedMs } | { double } | { shield } | { skipped }
 */
export function applyPowerup(state, powerupId, { questions, engine, replacement = null }) {
  const cur = state.current;
  let effect;
  switch (powerupId) {
    case 'fifty': {
      cur.eliminated = questions.fiftyFifty(questions.getQuestion(cur.id), cur.key);
      effect = { eliminated: [...cur.eliminated] };
      break;
    }
    case 'freeze': {
      // Con reloj global (contrarreloj) se alarga la partida, sin pasar de su tope; si no, la pregunta.
      let addedMs = SOLO_RULES.freezeMs;
      if (state.clock) addedMs = engine.extendClock(state, addedMs);
      else cur.deadlineAt += addedMs;
      effect = { addedMs };
      break;
    }
    case 'double':
      cur.double = true;
      effect = { double: true };
      break;
    case 'shield':
      cur.shield = 'armed';
      effect = { shield: true };
      break;
    case 'skip': {
      const skippedId = cur.id;
      cur.powerup = powerupId; // la pregunta de recambio hereda la marca: sigue siendo el mismo turno
      if (!engine.replaceCurrent(state, replacement)) throw errors.conflict('No quedan más preguntas para cambiar esta.', { reason: 'no_replacement' });
      effect = { skipped: skippedId };
      break;
    }
    default:
      throw errors.notFound('Ese comodín no existe.');
  }
  state.current.powerup = powerupId;
  state.powerupsUsed.push(powerupId);
  return effect;
}
