// Clásicos · DIBUJA Y ADIVINA, las palabras en el servidor (docs/DIBUJA.md §3.4). El banco (content/dibuja/) no sale de aquí: ni se sirve, ni va en ningún mensaje más que la tarjeta que toca.
//
//   deck(config, people, rnd, list)     las tarjetas de una partida, para newGame() · people: [{ grade, how, teacher }] · list: las palabras de la lista del profe, o null
//   judge(card, text, config)           { verdict, why, word } de un intento (shared/clasicos/dibuja/adivinar.js), con el filtro de palabrotas puesto
//   subjects()                          [{ id, name, words: [n en 1.º, … n en 6.º] }] las materias de la versión de clase, y cuántas palabras hay de cada una
//   warm()                              lee el banco. Medio segundo de procesador: en producción, al arrancar, nunca con partidas en marcha
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { judge as verdictOf, wordIndex } from '../../../shared/clasicos/dibuja/adivinar.js';
import { available, decksFor } from '../../../shared/clasicos/dibuja/mazos.js';
import { defaultConfig, howFor } from '../../../shared/clasicos/dibuja/opciones.js';
import { findProfanity } from '../../lib/profanity.js';

const HERE = fileURLToPath(new URL('../../../content', import.meta.url)), GRADES = [1, 2, 3, 4, 5, 6];
const rude = (text) => findProfanity(text) !== null;

export function createWords(ctx) {
  let bank = null;
  function warm() {
    if (bank) return bank;
    const from = [ctx.config.CONTENT_DIR, HERE].map((one) => join(one, 'dibuja')).find((one) => existsSync(one)), read = (file) => JSON.parse(readFileSync(join(from, `${file}.json`), 'utf8'));
    const fun = read('palabras'), school = read('clase'), english = read('ingles'), others = read('otras'), es = wordIndex({ words: [...fun.words, ...school.words], others: others.words });
    bank = { fun, school, english, es, en: wordIndex({ words: english.words, others: others.english, lang: 'en', spanish: es }) };
    return bank;
  }
  return {
    warm,
    /** El curso que manda: el elegido o, si no, el más bajo de la mesa, sin contar la cuenta de un profe. */
    deck(config, people, rnd, list = null) {
      const kids = people.filter((p) => !p.teacher), grade = config.grade ?? Math.min(...(kids.length ? kids : people).map((p) => p.grade)), tiles = people.some((p) => howFor(config, p.grade, p.how) === 'tiles');
      return decksFor(warm(), config, grade, rnd, { list, tiles });
    },
    judge(card, text, { english }) { const { es, en } = warm(); return verdictOf(card, text, english === 'off' ? es : en, { both: english === 'both', rude }); },
    subjects() {
      const all = GRADES.map((grade) => available(warm(), { ...defaultConfig(), words: 'class' }, grade));
      return warm().school.subjects.map(({ id, name }) => ({ id, name, words: all.map((n) => n[id]) }));
    },
  };
}
