// Clásicos · DIBUJA Y ADIVINA: qué tarjetas se preparan para una partida, según lo que se ha elegido y el curso de quien juega (docs/DIBUJA.md).
//
// Funciones PURAS, y NI UNA PALABRA aquí dentro: el banco (content/dibuja/) se lo da el servidor. El azar entra como parámetro: `rnd()` da un número de 0 a 1.
//
//   decksFor     las tarjetas de cada tipo de casilla, listas para newGame() (./reglas.js)
//   available    cuántas palabras hay de cada tipo, o de cada materia, en un curso: para no ofrecer lo que está vacío
//   MIX          cuántas fáciles, normales y difíciles, según el curso
import { TOPICS_MAX, TYPE_IDS } from './opciones.js';

/**
 * `cards`: las que se dan de cada tipo. Son más de las que hacen falta: newGame() se queda con las que no han salido en la mesa. Con un solo tipo (una materia), el triple ·
 * `least`: con menos no se juega, que se repetirían · `tiles`: letras que tiene, como mucho, una palabra que alguien va a poner con fichas: «lavarse los dientes» son 17
 */
export const DECK = Object.freeze({ cards: 40, least: 8, tiles: 12 });
/** De cada diez tarjetas, cuántas fáciles, normales y difíciles de dibujar. En 1.º y en 2.º, ninguna difícil. */
export const MIX = Object.freeze({ 1: [7, 3, 0], 2: [6, 4, 0], 3: [4, 5, 1], 4: [3, 5, 2], 5: [2, 5, 3], 6: [2, 5, 3] });
/** En la versión de clase salen sobre todo las de este curso y las del anterior; las de antes, de repaso. */
const THIS_YEAR = 3;

const lettersOf = (word) => (word.match(/\p{L}/gu) ?? []).length;
/** Las palabras de cada tipo o de cada materia que ya se conocen en ese curso. En inglés y en la versión normal, por tipos; en la de clase, por materias. */
function pools({ fun, school, english }, config, grade, tiles) {
  const type = new Map(fun.themes.map((t) => [t.id, t.type])), known = (e) => e.c <= grade && (!tiles || lettersOf(e.w) <= DECK.tiles), byType = (words) => TYPE_IDS.map((id) => [id, words.filter((e) => known(e) && (e.k ?? type.get(e.t)) === id)]);
  if (config.english !== 'off') return byType(english.words);
  if (config.words !== 'class') return byType(fun.words);
  const all = [...fun.words, ...school.words].filter(known), wanted = config.topics?.length ? config.topics : school.subjects.map((s) => s.id);
  return wanted.map((id) => [id, all.filter((e) => e.m?.includes(id))]);
}
/** @returns {Record<string, number>} cuántas palabras hay de cada uno, para no ofrecer los que no llegan a DECK.least */
export const available = (bank, config, grade, { tiles = false } = {}) => Object.fromEntries(pools(bank, config, grade, tiles).map(([id, words]) => [id, words.length]));

/**
 * `n` palabras a suertes, sin repetir, con la mezcla de dificultad de su curso. En la versión normal, un tema muy grande no tapa a los demás de su tipo: el cuerpo sale
 * aunque haya muchos más animales, y los cuentos, aunque haya más locuras.
 */
function pick(words, n, grade, config, rnd) {
  const lesson = config.words === 'class', themeOf = (e) => (lesson ? '' : e.t), themes = new Map();      // tema → [cuántas tiene, fáciles, normales, difíciles]
  for (const e of words) { const many = themes.get(themeOf(e)) ?? [0, 0, 0, 0]; many[0]++; many[e.d]++; themes.set(themeOf(e), many); }
  const share = [0, 1, 2, 3].map((d) => [...themes.values()].reduce((sum, many) => sum + (many[d] ? Math.sqrt(many[0]) : 0), 0));
  const weight = (e) => { const many = themes.get(themeOf(e)); return ((MIX[grade][e.d - 1] * Math.sqrt(many[0])) / (share[e.d] * many[e.d])) * (lesson && e.c >= grade - 1 ? THIS_YEAR : 1); };
  return words.map((e) => ({ e, by: weight(e) ? Math.log(1 - rnd()) / weight(e) : -Infinity })).sort((a, b) => b.by - a.by).slice(0, n).map((x) => x.e);
}
/**
 * @param {{ fun:object, school:object, english:object }} bank  los archivos de content/dibuja, tal cual
 * @param {{ words:'fun'|'class', topics:string[], english:'off'|'both'|'only' }} config  la de la partida (./opciones.js)
 * @param {number|null} grade  el curso que manda: el elegido o, si no, el más bajo de la mesa. null: como en 3.º
 * @param {() => number} rnd
 * @param {{ list?:string[]|null, tiles?:boolean }} [how]  list: las palabras del profe, ya leídas; entonces solo salen esas · tiles: alguien de la mesa responde con fichas
 * @returns {{ types:string[], words:Record<string, Array<{ w:string, es?:string }>> }}  `es`: en inglés, cómo se dice en español, por si quien dibuja no la conoce
 */
export function decksFor(bank, config, grade, rnd, { list = null, tiles = false } = {}) {
  if (list) {
    const short = list.filter((w) => lettersOf(w) <= DECK.tiles), use = tiles && short.length >= DECK.least ? short : list;      // con fichas, las cortas; si no llegan, todas
    return { types: ['lista'], words: { lista: use.map((w) => ({ w })) } };
  }
  const at = Math.min(6, Math.max(1, grade ?? 3)), used = new Set();
  let pool = pools(bank, config, at, tiles).filter(([, words]) => words.length >= DECK.least);
  // Han pedido solo cosas que en ese curso todavía no se dan: las del curso.
  if (!pool.length && config.topics?.length) return decksFor(bank, { ...config, topics: [] }, grade, rnd, { tiles });
  // Sin elegir materias: hasta seis de las que tienen palabras para su curso.
  if (pool.length > TOPICS_MAX) pool = pool.map((x) => ({ x, by: rnd() })).sort((a, b) => a.by - b.by).slice(0, TOPICS_MAX).map(({ x }) => x);
  const n = pool.length === 1 ? DECK.cards * 3 : DECK.cards, words = {};
  // Una palabra puede ser de dos materias: que no salga por las dos. Primero elige la que menos tiene.
  for (const [id, all] of [...pool].sort((a, b) => a[1].length - b[1].length)) {
    const mine = pick(all.filter((e) => !used.has(e)), n, at, config, rnd);
    for (const e of mine) used.add(e);
    words[id] = mine.map((e) => (e.es ? { w: e.w, es: e.es[0] } : { w: e.w }));
  }
  return { types: pool.map(([id]) => id), words };
}
