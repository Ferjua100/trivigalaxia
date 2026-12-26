// Crucigramas con tus palabras (docs/DEBERES.md §4.4): el docente escribe «palabra · pista» y el juego monta el tablero. Aquí, lo que comparten la
// pantalla y el servidor: qué fila vale y por qué no, y cómo se lee una lista pegada de un texto. Todo puro. El tablero lo monta server/lib/ownWords.js.
import { boardText, isLetter, onlyLetters } from './crosswords.js';

/** Medidas. 14 letras: «circunferencia» y «multiplicación» son palabras de clase; con más, las casillas no se leen en un móvil pequeño. */
export const OWN_WORDS = Object.freeze({ min: 4, max: 12, lettersMin: 2, lettersMax: 14, clueMax: 110, secretMin: 4, secretMax: 12, kept: 30, paste: 8000 });

export const isBlank = (row) => !String(row?.word ?? '').trim() && !String(row?.clue ?? '').trim();
/** La palabra como se enseña: mayúsculas, con sus tildes y sin espacios alrededor. */
export const shownWord = (word) => String(word ?? '').normalize('NFC').trim().toLocaleUpperCase('es');

/** ¿La pista dice la palabra? Entera y sin tildes, también en singular o en plural («luz», «luces»). */
export function clueSays(clue, word) {
  const key = boardText(word), said = new Set(boardText(clue).split(/[^A-ZÑ]+/).filter(Boolean)), one = [key];
  if (key.length > 2) one.push(`${key}S`, `${key}ES`, key.replace(/Z$/, 'CES'), key.replace(/S$/, ''), key.replace(/ES$/, ''), key.replace(/CES$/, 'Z'));
  return one.some((form) => form.length > 1 && said.has(form));
}

function wordProblem(raw) {
  const text = String(raw ?? '').normalize('NFC').trim();
  if (!text) return ['no_word', 'Falta la palabra.'];
  if (/\s/.test(text)) return ['letters', 'Una sola palabra, sin espacios.'];
  if (/\d/.test(text)) return ['letters', 'Sin números: solo letras.'];
  if (![...boardText(text)].every(isLetter)) return ['letters', 'Solo letras: sin guiones ni signos.'];
  const n = onlyLetters(text).length;
  if (n < OWN_WORDS.lettersMin) return ['short', `Con ${OWN_WORDS.lettersMin} letras o más.`];
  return n > OWN_WORDS.lettersMax ? ['long', `Tiene ${n} letras y caben ${OWN_WORDS.lettersMax}.`] : null;
}
/**
 * Lo que le pasa a cada fila, en su orden. Las que están en blanco no cuentan.
 * @param {Array<{ word: string, clue: string }>} rows
 * @returns {Array<null | { code: string, text: string, part: 'word'|'clue' }>} null = vale (o está en blanco)
 */
export function rowProblems(rows) {
  const first = new Map();
  return rows.map((row, i) => {
    if (isBlank(row)) return null;
    const wrong = wordProblem(row.word);
    if (wrong) return { code: wrong[0], text: wrong[1], part: 'word' };
    const key = boardText(row.word.trim());
    if (first.has(key)) return { code: 'repeated', text: `Ya está en la fila ${first.get(key) + 1}.`, part: 'word' };
    first.set(key, i);
    const clue = String(row.clue ?? '').trim();
    if (!clue) return { code: 'no_clue', text: 'Falta la pista.', part: 'clue' };
    if ([...clue].length > OWN_WORDS.clueMax) return { code: 'clue_long', text: `La pista es muy larga: tiene ${[...clue].length} letras y caben ${OWN_WORDS.clueMax}.`, part: 'clue' };
    return clueSays(clue, key) ? { code: 'says', text: 'La pista dice la palabra.', part: 'clue' } : null;
  });
}
/**
 * ¿Se puede montar ya? @returns {null | { code: 'row'|'few'|'many', text: string, row?: number }}
 */
export function wordsProblem(rows) {
  const problems = rowProblems(rows), at = problems.findIndex((one, i) => one && !isBlank(rows[i])), n = rows.filter((row) => !isBlank(row)).length;
  if (at >= 0) return { code: 'row', row: at, text: `Mira la fila ${at + 1}: ${problems[at].text.replace(/^./, (c) => c.toLowerCase())}` };
  if (n < OWN_WORDS.min) return { code: 'few', text: n ? `${OWN_WORDS.min - n === 1 ? 'Falta 1 palabra' : `Faltan ${OWN_WORDS.min - n} palabras`}: van ${OWN_WORDS.min} como mínimo.` : `Escribe de ${OWN_WORDS.min} a ${OWN_WORDS.max} palabras.` };
  return n > OWN_WORDS.max ? { code: 'many', text: `Caben ${OWN_WORDS.max} palabras.` } : null;
}

/* ───────── pegar una lista ───────── */

const SEPARATORS = [/\t+/, /\s*(?:→|=>|->)\s*/, /\s*[:=|]\s*/, /\s+[·•–—-]\s+/, /\s*;\s*/, /\s*\((?=[^)]+\)\.?$)/];
const ARTICLE = /^(?:el|la|los|las|un|una|unos|unas)\s+(?=\S+$)/i, HEAD = /^(?:palabras?|t[ée]rminos?|conceptos?|vocabulario)$/i;
const tidy = (text) => text.replace(/^[\s"'«“”»*_]+|[\s"'«“”»*_]+$/g, '').replace(/\s+/g, ' ');
const tidyWord = (text) => tidy(tidy(text).replace(/[.,;:]+$/, '')).replace(ARTICLE, '');
const isOne = (text) => !/\s/.test(tidyWord(text));

function readLine(raw) {
  const line = raw.replace(/^[\s•·▪◦*>–—-]+/, '').replace(/^\(?\d{1,2}\s*(?:[.)ºª]|[-–:](?=\s))\s*/, '').trim();
  if (!line) return [];
  for (const mark of SEPARATORS) {
    const found = mark.exec(line);
    if (!found || !found.index) continue;
    let [word, clue] = [line.slice(0, found.index), line.slice(found.index + found[0].length)];
    if (found[0].includes('(')) clue = clue.replace(/\)\.?$/, '');
    if (!isOne(word) && clue && isOne(clue)) [word, clue] = [clue, word];                      // «llanura elevada: meseta»
    return [{ word: tidyWord(word), clue: tidy(clue) }];
  }
  const parts = line.split(/\s*,\s*/).filter(Boolean);
  if (parts.length > 1 && parts.every(isOne)) return parts.map((word) => ({ word: tidyWord(word), clue: '' }));      // «meseta, valle y afluente»
  if (parts.length > 1 && isOne(parts[0])) return [{ word: tidyWord(parts[0]), clue: tidy(line.slice(line.indexOf(',') + 1)) }];
  return [{ word: tidyWord(line), clue: '' }];
}
/**
 * Filas de un texto pegado: una por línea («meseta: llanura elevada»), con dos puntos, guion, tabulador (de una hoja de cálculo), igual o coma. Quita
 * números, viñetas, comillas y el artículo, y da la vuelta a las que vienen al revés. Solo palabras, sin pistas, también vale.
 * @returns {{ rows: Array<{ word: string, clue: string }>, left: number }} left: las que no caben
 */
export function readWords(text) {
  const all = String(text ?? '').normalize('NFC').slice(0, OWN_WORDS.paste).split(/\r?\n|\r/).filter((line) => line.trim());
  const lines = all.length === 1 && all[0].split(';').filter((one) => /[:=]/.test(one)).length > 1 ? all[0].split(';') : all;      // «meseta: …; valle: …», de corrido
  const rows = lines.flatMap(readLine).filter((row, i) => !isBlank(row) && !(i === 0 && HEAD.test(row.word)));
  return { rows: rows.slice(0, OWN_WORDS.max), left: Math.max(0, rows.length - OWN_WORDS.max) };
}
/** «MESETA, VALLE, AFLUENTE y 5 más» */
export function wordsText(rows, shown = 3) {
  const words = rows.filter((row) => String(row.word ?? '').trim()).map((row) => shownWord(row.word)), more = words.length - shown;
  return more > 0 ? `${words.slice(0, shown).join(', ')} y ${more} más` : words.join(', ').replace(/, ([^,]+)$/, ' y $1');
}
