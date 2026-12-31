// Clásicos · DIBUJA Y ADIVINA: la lista de palabras del profe (docs/DIBUJA.md §10). Puro: lo usan la pantalla, mientras escribe, y el servidor, al guardarla. Las palabrotas las mira el servidor.
//
//   LIST        las medidas
//   readList    lo que sale de un texto escrito o pegado: { words, dropped: [{ word, why }] }
//   WHY         por qué no vale una, dicho en pantalla
import { WORD_LIMITS, plain, wordProblem } from './adivinar.js';

/** De `min` a `max` palabras; con `advice` o más no se repiten en una partida normal. `kept`: listas que guarda cada profe. `paste`: letras que se leen de lo pegado. */
export const LIST = Object.freeze({ min: 10, max: 60, advice: 20, kept: 30, name: 40, paste: 8000 });
export const WHY = Object.freeze({
  empty: 'No es una palabra.', long: `Tiene más de ${WORD_LIMITS.letters} letras.`, words: `Son más de ${WORD_LIMITS.words} palabras.`, signs: 'Solo letras: sin números ni signos.',
  twice: 'Está dos veces.', many: `Caben ${LIST.max}.`, rude: 'Esa no vale.',
});

const ARTICLE = /^(?:el|la|los|las|un|una|unos|unas)\s+(?=\S+$)/i, HEAD = /^(?:palabras?|vocabulario|t[ée]rminos?|conceptos?)$/i;
/** Sin viñeta ni número delante, sin comillas y sin punto final; y sin artículo, si va con una sola palabra: «el volcán». Si está toda en mayúsculas, en minúsculas. */
function tidy(raw) {
  const text = raw.replace(/^[\s•·▪◦*>–—-]+/, '').replace(/^\(?\d{1,3}\s*[.)ºª:-]+\s*/, '').replace(/^[\s"'«“”»*_]+|[\s"'«“”»*_.:]+$/g, '').replace(/\s+/g, ' ').replace(ARTICLE, '');
  return text === text.toLocaleUpperCase('es') ? text.toLocaleLowerCase('es') : text;
}
/**
 * Una palabra por línea, o separadas por comas, punto y coma o tabuladores. De «meseta: llanura elevada» se queda con «meseta».
 * @returns {{ words: string[], dropped: Array<{ word: string, why: keyof WHY }> }} en su orden
 */
export function readList(text) {
  const words = [], dropped = [], seen = new Set();
  for (const line of String(text ?? '').normalize('NFC').slice(0, LIST.paste).split(/[\r\n]+/)) {
    const [head, ...rest] = line.split(/[:=→]/), said = rest.length && !HEAD.test(tidy(head)) ? head : rest.join(' ') || head;
    for (const raw of said.split(/[,;\t]+/)) {
      const word = tidy(raw), key = plain(word);
      if (!word || (!rest.length && HEAD.test(word))) continue;
      const why = wordProblem(word) ?? (seen.has(key) ? 'twice' : words.length >= LIST.max ? 'many' : null);
      if (why) dropped.push({ word, why }); else { seen.add(key); words.push(word); }
    }
  }
  return { words, dropped };
}
