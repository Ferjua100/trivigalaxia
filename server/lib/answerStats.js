// Reparto de respuestas de una pregunta (deberes e informes de clase, docs/FORMATOS.md §4). Las preguntas son internas o su
// copia guardada, y las respuestas, en índices ORIGINALES (services/questions.js originalAnswer). Funciones puras.
import { isWrittenRight, normalizeWritten } from '../../shared/formats.js';
import { findAnswerProfanity } from './profanity.js';

const WRONG_SHOWN = 6;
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

/**
 * Reparto de las respuestas (las null no cuentan):
 *   multiple  → votos por opción              truefalse → { true, false }
 *   match     → aciertos por pareja           order     → aciertos por puesto
 *   write     → [{ text, count }] las equivocadas más repetidas
 */
export function distributionOf(q, answers) {
  const given = answers.filter((answer) => answer !== null && answer !== undefined);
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
  if (q.t === 'write') return distribution.map(({ text, count }) => [`Fallo: ${text}`, count]);
  return q.o.map((text, i) => [text, distribution[i]]);
}
