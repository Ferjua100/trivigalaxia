// TriviGalaxia — mensajes secretos: contar palabras y letras mientras se escribe, sin nada de página (lo prueba
// tests/unit/crucigramas-pantallas.test.js). Solo cuenta y avisa: no corta nunca lo escrito, y lo que se puede enviar lo decide el servidor.

import { onlyLetters } from '/shared/crosswords.js';

const cuantas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;

/**
 * @param {string} text  @param {{ letters: number, words: number, wordLetters: number, minLetters: number }} limits
 * @returns {{ words: string[], letters: number, ok: boolean, sends: boolean, over: boolean, says: string }}
 *   words: lo que irá en la columna, palabra a palabra · ok: cabe · over: se pasa de algo · says: lo que se dice debajo
 *   sends: se le pregunta al servidor. También con lo que no cabe: puede ser alguien pidiendo ayuda, que no cuenta las letras. Contesta él
 */
export function contar(text, limits) {
  const words = String(text ?? '').split(/\s+/).map(onlyLetters).filter(Boolean), letters = words.reduce((n, w) => n + w.length, 0);
  const masLetras = letters - limits.letters, masPalabras = words.length - limits.words, larga = words.some((w) => w.length > limits.wordLetters);
  const sobran = [masPalabras > 0 ? cuantas(masPalabras, 'palabra', 'palabras') : null, masLetras > 0 ? cuantas(masLetras, 'letra', 'letras') : null].filter(Boolean);
  const over = sobran.length > 0 || larga;
  let says;
  if (sobran.length) says = `Te ${(masPalabras > 0 ? masPalabras : masLetras) === 1 ? 'sobra' : 'sobran'} ${sobran.join(' y ')}`;
  else if (larga) says = `Hay una palabra muy larga: como mucho, ${limits.wordLetters} letras`;
  else {
    const p = limits.words - words.length, l = limits.letters - letters;
    says = `Te ${p === 1 || (!p && l === 1) ? 'queda' : 'quedan'} ${[p ? cuantas(p, 'palabra', 'palabras') : null, cuantas(l, 'letra', 'letras')].filter(Boolean).join(' y ')}`;
  }
  return { words, letters, ok: !over && letters >= limits.minLetters, sends: letters >= limits.minLetters, over, says };
}

/** «dentro de 12 minutos», para la pausa. */
export function dentroDe(until, now = Date.now()) {
  const min = Math.max(1, Math.ceil((Date.parse(until) - now) / 60_000));
  return `dentro de ${cuantas(min, 'minuto', 'minutos')}`;
}
