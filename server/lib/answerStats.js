// Reparto de respuestas de una pregunta (deberes e informes de clase, docs/FORMATOS.md §4 y docs/HACER.md §10). Las preguntas son internas o su
// copia guardada, y las respuestas, en índices ORIGINALES (services/questions.js originalAnswer). Funciones puras.
import { isWrittenRight, normalizeWritten } from '../../shared/formats.js';
import { handsTally, isHands } from '../../shared/hands.js';
import { findAnswerProfanity } from './profanity.js';

const WRONG_SHOWN = 6;
const ZONES_SHOWN = 6; // zonas del mapa, horas o cantidades en un renglón del CSV
export const HIDDEN_TEXT = '(texto oculto)';

/**
 * Lo escrito mal que más se repite, para enseñárselo al profe: junta lo que solo cambia en mayúsculas o tildes y tapa
 * las palabrotas.
 * @param {object} q pregunta de escribir  @param {string[]} texts lo que han escrito
 * @returns {Array<{ text: string, count: number }>}
 */
export function topWrongAnswers(q, texts, max = WRONG_SHOWN) {
  const byKey = new Map();
  for (const text of texts) {
    if (typeof text !== 'string' || isWrittenRight(q, text)) continue;
    const shown = findAnswerProfanity(text) ? HIDDEN_TEXT : text;
    const key = shown === HIDDEN_TEXT ? HIDDEN_TEXT : normalizeWritten(q.kind, text, q.unit) || text.toLowerCase();
    const entry = byKey.get(key) ?? { text: shown, count: 0 };
    entry.count += 1;
    byKey.set(key, entry);
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, 'es')).slice(0, max);
}

/** Cuántos han tocado cada zona, de la más tocada a la que menos. @param {Array<string|number>} zones @returns {Array<[string|number, number]>} */
export function countZones(zones) {
  const counts = new Map();
  for (const zone of zones) counts.set(zone, (counts.get(zone) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/**
 * Reparto de las respuestas (las null no cuentan):
 *   multiple  → votos por opción              truefalse → { true, false }
 *   match     → aciertos por pareja           order     → aciertos por puesto
 *   write     → [{ text, count }] las equivocadas más repetidas
 *   tap       → { zones: [[zona, votos], …], none } con las claves de las zonas, de la más tocada a la que menos; con `maps`, listo para
 *               el profe (services/maps.js distribution)
 *   clock y pay → { kind: 'hands', hands: [{ value, text, right, count }, …], none }: las horas puestas o las cantidades pagadas (handsTally)
 * @param {{ distribution: Function }} [maps]
 */
export function distributionOf(q, answers, maps = null) {
  const given = answers.filter((answer) => answer !== null && answer !== undefined);
  if (q.t === 'tap') {
    const zones = countZones(given), none = answers.length - given.length;
    return maps ? maps.distribution(q, zones, none) : { zones, none };
  }
  if (isHands(q)) return handsTally(q, answers);
  if (q.t === 'write') return topWrongAnswers(q, given);
  if (q.t === 'truefalse') return { true: given.filter((a) => a === true).length, false: given.filter((a) => a === false).length };
  if (q.t === 'match' || q.t === 'order') return (q.t === 'match' ? q.l : q.o).map((_, i) => given.filter((answer) => answer[i] === i).length);
  return q.o.map((_, i) => given.filter((answer) => answer === i).length);
}

/** El reparto en palabras, para el CSV: [[texto, número], …]. */
export function distributionCells(q, distribution) {
  if (q.t === 'truefalse') return [['Verdadero', distribution.true], ['Falso', distribution.false]];
  if (q.t === 'match') return q.l.map((text, i) => [`${text} → ${q.r[i]}`, distribution[i]]);
  if (q.t === 'order') return q.o.map((text, i) => [`${i + 1}.º ${text}`, distribution[i]]);
  if (q.t === 'tap') return distribution.zones.slice(0, ZONES_SHOWN).map(({ name, count, right }) => [`${right ? 'Bien' : 'Fallo'}: ${name}`, count]);
  if (isHands(q)) return distribution.hands.slice(0, ZONES_SHOWN).map(({ text, count, right }) => [`${right ? 'Bien' : 'Fallo'}: ${text}`, count]);
  if (q.t === 'write') return distribution.map(({ text, count }) => [`Fallo: ${text}`, count]);
  return q.o.map((text, i) => [text, distribution[i]]);
}
