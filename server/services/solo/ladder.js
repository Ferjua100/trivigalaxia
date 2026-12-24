// Escalera estelar (docs/ESCALERA.md): reglas puras del modo. Aquí se deciden la subida y la caída por la escalera, el plan de
// dificultades y los tres comodines (Mitad, El público y Llamada a Lumi). Sin base de datos: el motor (soloEngine.js) y
// services/games.js llaman a estas funciones sobre la copia del estado de la jugada. No es un servicio.
//
// Las respuestas se nombran siempre por su POSICIÓN (0-3) en las opciones servidas, nunca por su texto ni con letras.
// Una respuesta «en pie» es la que no está en `current.eliminated`.
import { DIFFICULTY_AUTO, LADDER, MAX_DIFFICULTY, autoMaxDifficulty, ladderDifficulties, ladderPoints, ladderSafeStep } from '../../../shared/constants.js';
import { errors } from '../../lib/errors.js';
import { createRng } from '../../lib/rng.js';
import { highestAllowed } from '../adaptive.js';
import { LADDER_RULES } from './rules.js';

const POSITIONS = Object.freeze([0, 1, 2, 3]);
const sorted = (list) => [...list].sort((a, b) => a - b);

export const LIFELINE_IDS = LADDER.lifelines;

// ───────────────────────── la escalera ─────────────────────────

/** Lo propio del modo en el estado de una partida recién creada. `table` = tabla de premios (1-4). */
export const newLadder = (table) => ({ table, step: 0, used: [], cleanStep: 0, outcome: null, finalStep: null });

/**
 * Las 15 dificultades de la partida: las de ladderDifficulties (salida, +1, +2), cada una pasada por las que el profe tiene
 * encendidas. Con `table` (la tabla ha bajado: solo paquetes de profe) el plan sale de ahí, sin pasar del tope de la Automática.
 * @param {{ difficulty: 1|2|3|4|'auto', grade: number, allowed?: number[]|null, table?: number|null }} o
 * @returns {number[]}
 */
export function ladderPlan({ difficulty, grade, allowed = null, table = null }) {
  const top = difficulty === DIFFICULTY_AUTO ? autoMaxDifficulty(grade) : MAX_DIFFICULTY;
  const plan = table === null ? ladderDifficulties(difficulty, grade) : ladderDifficulties(table, grade).map((d) => Math.min(d, top));
  return plan.map((d) => highestAllowed(d, allowed));
}

/**
 * La tabla más alta, sin pasar de `table`, que esas preguntas pueden sostener: la mayor dificultad `d` con al menos
 * LADDER.minQuestions preguntas de dificultad ≥ d. Nadie cobra la tabla de Experto con un paquete de preguntas fáciles.
 * @param {number} table  @param {Array<{ d: number }>} servable preguntas que la partida puede servir
 */
export function sustainedTable(table, servable) {
  for (let d = table; d > 1; d--) if (servable.filter((q) => q.d >= d).length >= LADDER.minQuestions) return d;
  return 1;
}

/** Cierra la escalera: cómo termina y con qué peldaño cobra (monedas y puntos son los de ese peldaño). */
export function settleLadder(state, outcome, finalStep = state.ladder.step) {
  state.ladder.outcome = outcome;
  state.ladder.finalStep = finalStep;
  state.score = ladderPoints(state.ladder.table, finalStep);
}

/**
 * Aplica una respuesta confirmada: un acierto sube un peldaño (el 15 es la cima y termina la partida); un fallo la termina y
 * deja el premio de la última estación pasada.
 * @returns {number} lo que ha subido la puntuación (0 al caer)
 */
export function ladderAnswer(state, correct) {
  const { ladder } = state;
  const before = state.score;
  if (!correct) {
    settleLadder(state, 'fell', ladderSafeStep(ladder.step));
    return 0;
  }
  ladder.step += 1;
  if (!ladder.used.length) ladder.cleanStep = ladder.step;
  if (ladder.step >= LADDER.steps) settleLadder(state, 'top');
  else state.score = ladderPoints(ladder.table, ladder.step);
  return Math.max(0, state.score - before);
}

/** ¿Se puede plantar ahora? Con algún peldaño superado. */
export const canWalk = (state) => state.ladder.step >= 1 && !state.ladder.outcome;

// ───────────────────────── los comodines ─────────────────────────
// Cada función recibe lo que hace falta de la pregunta en curso:
//   { d: dificultad de la pregunta, correct: posición buena, eliminated: posiciones ya tachadas, shown: lo ya enseñado en ella }

const rulesOf = (table, d) => table[Math.max(1, Math.min(MAX_DIFFICULTY, d))];
const standingWrong = ({ correct, eliminated }) => POSITIONS.filter((at) => at !== correct && !eliminated.includes(at));

/**
 * La incorrecta en pie a la que más ha votado el público, si ya ha votado en esta pregunta. Ni «Mitad» ni Lumi la quitan
 * después: como la correcta está siempre entre las dos más votadas, tachar a la otra sería decir la respuesta.
 */
function crowdRival(view) {
  const votes = view.shown.find((entry) => entry.id === 'crowd')?.votes;
  const wrong = standingWrong(view);
  return votes && wrong.length ? wrong.reduce((best, at) => (votes[at] > votes[best] ? at : best)) : null;
}

/** «Mitad»: las incorrectas que quita para dejar dos en pie (la correcta y una incorrecta). */
export function halfRemoves(view, rng = createRng()) {
  const wrong = standingWrong(view);
  if (wrong.length <= 1) return [];
  const keep = crowdRival(view) ?? rng.pick(wrong);
  return sorted(wrong.filter((at) => at !== keep));
}

/**
 * «El público»: cuatro enteros que suman 100, con 0 en las tachadas. La correcta está siempre entre las dos más votadas, no
 * hay empates arriba y las demás quedan por debajo de la segunda. Si Lumi ya ha dicho cuál es, no la contradice.
 * Cuando se equivoca gana por poco, y cuando acierta también puede ganar por poco (con la misma ventaja, LADDER_RULES): una
 * votación igualada no dice cuál de las dos es.
 */
export function crowdVotes(view, rng = createRng()) {
  const rules = rulesOf(LADDER_RULES.crowd, view.d);
  const [rival, ...rest] = rng.shuffle(standingWrong(view));
  const votes = [0, 0, 0, 0];
  for (const at of rest) votes[at] = rng.int(...rules.tail);
  const left = 100 - rest.reduce((sum, at) => sum + votes[at], 0);
  if (rival === undefined) {   // no puede pasar: «Mitad» siempre deja una incorrecta en pie
    votes[view.correct] = left;
    return votes;
  }
  const lumiSure = view.shown.some((entry) => entry.id === 'lumi' && entry.kind === 'sure');
  const right = lumiSure || rng.chance(rules.right);
  const [low, high] = right && !rng.chance(rules.close) ? rules.lead : LADDER_RULES.crowdCloseLead;
  // la ventaja tiene que ser de la misma paridad que lo que se reparten las dos: así sale exacta, sin redondeos
  let lead = rng.int(low, high);
  if ((left - lead) % 2) lead += lead < high ? 1 : -1;
  const first = (left + lead) / 2;
  votes[right ? view.correct : rival] = first;
  votes[right ? rival : view.correct] = left - first;
  return votes;
}

/**
 * «Llamada a Lumi»: nunca dice nada falso. O sabe la respuesta y la dice ('sure'), o descarta una incorrecta ('discard'), o,
 * con solo dos en pie, reconoce que duda ('unsure': descartar la otra sería decir la respuesta).
 * @returns {{ kind: 'sure'|'discard'|'unsure', option: number|null, line: number }}
 */
export function lumiSays(view, rng = createRng()) {
  const wrong = standingWrong(view);
  const knows = rng.chance(rulesOf(wrong.length <= 1 ? LADDER_RULES.lumiKnowsOfTwo : LADDER_RULES.lumiKnows, view.d));
  const line = rng.int(0, LADDER_RULES.lumiLines - 1);
  if (knows) return { kind: 'sure', option: view.correct, line };
  if (wrong.length <= 1) return { kind: 'unsure', option: null, line };
  const rival = crowdRival(view);
  return { kind: 'discard', option: rng.pick(wrong.filter((at) => at !== rival)), line };
}

/**
 * Gasta un comodín en la pregunta en curso: lo apunta en la partida, tacha lo que quite y guarda lo que enseña (para
 * repintarlo igual al recargar). Quien llama ya ha comprobado la fase, el `seq` y que no estaba gastado.
 * @param {import('../soloEngine.js').SoloState} state  @param {string} id 'half' | 'crowd' | 'lumi'
 * @param {{ d: number }} q pregunta interna en curso
 * @returns {object} la entrada añadida a `current.shown` (es lo que viaja al cliente)
 */
export function applyLifeline(state, id, q, rng = createRng()) {
  const cur = state.current;
  const view = { d: q.d, correct: cur.key.correct, eliminated: cur.eliminated, shown: cur.shown ?? [] };
  let effect;
  switch (id) {
    case 'half': {
      const removed = halfRemoves(view, rng);
      cur.eliminated = sorted([...cur.eliminated, ...removed]);
      effect = { id, removed };
      break;
    }
    case 'crowd':
      effect = { id, votes: crowdVotes(view, rng) };
      break;
    case 'lumi': {
      const said = lumiSays(view, rng);
      if (said.kind === 'discard') cur.eliminated = sorted([...cur.eliminated, said.option]);
      effect = { id, ...said };
      break;
    }
    default:
      throw errors.validation('Ese comodín no existe.', { field: 'lifeline' });
  }
  cur.shown = [...view.shown, effect];
  state.ladder.used.push(id);
  return effect;
}
