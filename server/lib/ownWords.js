// El crucigrama con las palabras del docente (docs/DEBERES.md §4.4). Puro y determinista: las mismas palabras, la misma secreta y la misma semilla
// dan el mismo tablero. Cada palabra pone UNA letra en la columna: la secreta tiene tantas letras como palabras hay, y buscar qué palabra
// pone cada una es emparejar. Lo montado tiene el formato de los mensajes secretos y lo abre el mismo openMessage(); sin secreta, `s` va vacía.
import { OWN_WORDS, shownWord } from '../../shared/ownWords.js';
import { boardText, onlyLetters } from '../../shared/crosswords.js';
import { COMMON, MESSAGE, MESSAGE_VERSION, UNKIND, kin, messageSheets, messageWords, uglyColumn } from './messagePuzzle.js';
import { findBadWord } from './profanity.js';
import { createRng } from './rng.js';

const TRIES = 24;

/** Frases y palabras largas, para diez, once o doce palabras: las de los bancos llegan a nueve letras. */
export const LONG_SECRETS = Object.freeze(`
  VACACIONES CUMPLEAÑOS BIBLIOTECA TELESCOPIO DINOSAURIO CURIOSIDAD NATURALEZA GOLONDRINA CAMPAMENTO ASTRONAUTA LABERINTOS MARAVILLAS ESCONDITES HIPOPÓTAMO COCODRILOS TRIÁNGULOS
  PARACAÍDAS SALVAVIDAS SACAPUNTAS SUBMARINOS SUPERNOVAS CARNAVALES MANDARINAS BICICLETAS CHOCOLATES MONTAÑISMO CASTAÑUELA GRAN_EQUIPO MUCHO_ÁNIMO
  IMAGINACIÓN EXPERIMENTO HELICÓPTERO MICROSCOPIO SALTAMONTES ESPECTÁCULO SUPERHÉROES MALABARISTA RINOCERONTE MONTAÑA_RUSA BUEN_TRABAJO GRAN_TRABAJO VIVA_LA_CLASE BUENAS_IDEAS
  GRAN_MEMORIA TIEMPO_LIBRE FIN_DE_SEMANA CLASE_GENIAL VAMOS_GENIAL
  CONSTELACIÓN ENCICLOPEDIA ROMPECABEZAS TRABALENGUAS EQUILIBRISTA VIDEOCONSOLA RETO_SUPERADO SOIS_GENIALES EQUIPO_GENIAL BUENA_MEMORIA TODO_SALE_BIEN MENTES_ÁGILES LECTURA_FELIZ
`.trim().split(/\s+/).map((text) => text.replaceAll('_', ' ')));

/**
 * Qué palabra pone cada letra. @param {string[]} keys @param {string[]} letters @param {(key: string, letter: string) => boolean} can
 * @returns {{ by: number[], missing: number[] }} by[i] = la palabra que pone la letra i, o -1 · missing: las letras sin palabra
 */
function pair(keys, letters, can, order = keys.map((_, k) => k)) {
  const of = new Array(keys.length).fill(-1), by = new Array(letters.length).fill(-1);
  const seat = (i, seen) => {
    for (const k of order) {
      if (seen.has(k) || !can(keys[k], letters[i])) continue;
      seen.add(k);
      if (of[k] < 0 || seat(of[k], seen)) { of[k] = i; by[i] = k; return true; }
    }
    return false;
  };
  const missing = letters.flatMap((_, i) => (seat(i, new Set()) ? [] : [i]));
  return { by, missing };
}
const spotsIn = (key, letter, left, right) => [...key].flatMap((c, at) => (c === letter && at <= left && key.length - 1 - at <= right ? [at] : []));

/** ¿Sale esa secreta, y dónde va cada palabra? Prueba del tablero más estrecho al más ancho. @returns {null | Array<[number, number]>} por letra: [palabra, casilla] */
function place(keys, letters, rng, sizes) {
  if (keys.length !== letters.length || pair(keys, letters, (key, letter) => key.includes(letter)).missing.length) return null;
  let some = null, tries = 0;
  for (let cols = Math.max(...keys.map((key) => key.length)); cols <= OWN_WORDS.lettersMax; cols += 1) {
    const sides = rng.shuffle(Array.from({ length: cols }, (_, left) => left)).sort((a, b) => Math.abs(a - cols / 2) - Math.abs(b - cols / 2));      // la columna, mejor por el medio
    for (const left of sides) {
      for (let n = 0; n < 3; n += 1) {
        const { by, missing } = pair(keys, letters, (key, letter) => spotsIn(key, letter, left, cols - 1 - left).length > 0, rng.shuffle(keys.map((_, k) => k)));
        if (missing.length) break;
        const found = by.map((k, i) => [k, rng.pick(spotsIn(keys[k], letters[i], left, cols - 1 - left))]);
        if (!uglyColumn(found.map(([k, at]) => [keys[k], at]), sizes, OWN_WORDS.lettersMax)) return found;
        some ??= found;
        tries += 1;
        if (tries >= TRIES) return some;
      }
    }
  }
  return some;
}

const listed = (parts) => parts.join(', ').replace(/, ([^,]+)$/, ' y $1');
/** «una con N y otra con Ñ» · «2 con A» */
function withLetters(letters) {
  const times = new Map();
  for (const letter of letters) times.set(letter, (times.get(letter) ?? 0) + 1);
  return listed([...times].map(([letter, n], i) => `${n > 1 ? n : i ? 'otra' : 'una'} con ${letter}`));
}
/** Por qué no sale la palabra secreta que ha escrito, dicho de forma que se pueda arreglar. @returns {{ text: string, letter: string|null, letters: string[], missing: number }} */
export function secretProblem(keys, shown, secret) {
  const letters = [...onlyLetters(secret)], name = `«${String(secret).trim().toLocaleUpperCase('es')}»`, n = letters.length, gap = n - keys.length;
  if (n < OWN_WORDS.secretMin || n > OWN_WORDS.secretMax) return { text: `La palabra secreta lleva de ${OWN_WORDS.secretMin} a ${OWN_WORDS.secretMax} letras.`, letter: null, letters: [], missing: 0 };
  const { by, missing } = pair(keys, letters, (key, letter) => key.includes(letter)), left = missing.map((i) => letters[i]), out = { letter: left[0] ?? null, letters: left, missing: left.length };
  const each = `${name} tiene ${n} letras y hay ${keys.length} palabras`, few = left.length <= 3;       // una lista de más de tres letras no ayuda: solo cuántas
  if (gap > 0) return { ...out, text: `${each}. ${gap === 1 ? 'Falta 1' : `Faltan ${gap}`}${left.length === gap && few ? `: ${withLetters(left)}` : ''}.` };
  if (gap < 0) return { ...out, text: `${each}. ${gap === -1 ? 'Sobra 1' : `Sobran ${-gap}`}${left.length && few ? `, y falta ${withLetters(left)}` : ''}.` };
  const spare = keys.flatMap((_, k) => (by.includes(k) ? [] : [shown[k]]));
  if (left.length === 1) return { ...out, text: `Falta la ${left[0]}. Cambia ${spare[0]} por una palabra que la lleve.` };
  if (left.length) return { ...out, text: few ? `Para que salga ${name} falta ${withLetters(left)}. Puedes cambiar ${listed(spare)}.` : `Con esas palabras no sale ${name}. Prueba con otra.` };
  return { ...out, text: `${name} no cabe con palabras tan largas. Prueba con otra.` };
}

/** ¿La nombra el crucigrama? Entonces no sirve de sorpresa. */
const told = (secret, said) => messageWords(secret).some((one) => (one.length < 4 ? one.length > 2 && !COMMON.has(one) && said.has(one) : [...said].some((word) => word.length > 3 && kin(one, word))));

/**
 * Una palabra secreta que salga con esas palabras, o null. @param {Array<{ word: string, clue: string }>} words
 * @param {{ pool: string[], seed: number, avoid?: string[] }} o pool: de dónde se eligen · avoid: textos que no la pueden descubrir (título y nota)
 */
export function proposeSecret(words, { pool, seed, avoid = [] }) {
  const keys = words.map(({ word }) => boardText(word)), rng = createRng(`propuesta:${seed}:${keys.join(' ')}`);
  const said = new Set([...keys, ...[...words.map(({ clue }) => clue), ...avoid].flatMap((text) => messageWords(text))]);
  const fits = pool.filter((one) => { const key = onlyLetters(one); return key.length === keys.length && !messageWords(one).some((word) => UNKIND.has(word)); });
  for (const one of rng.shuffle(fits)) if (!told(one, said) && place(keys, [...onlyLetters(one)], createRng('x'), sizesOf(one, keys.length))) return one;
  return null;
}
/** Filas de cada hoja: caben diez. Con palabra secreta se parte como los mensajes; sin ella, por la mitad. */
const sheetsOf = (secret, n) => (secret ? messageSheets(secret).map((sheet) => ({ g: sheet.words.map((word) => word.length), cut: sheet.cut }))
  : n <= MESSAGE.sheetRows ? [{ g: [n], cut: false }] : [{ g: [Math.ceil(n / 2)], cut: false }, { g: [Math.floor(n / 2)], cut: true }]);
const sizesOf = (secret, n) => sheetsOf(secret, n).map(({ g }) => g.reduce((a, b) => a + b, 0));

/**
 * Monta el tablero. @param {{ words: Array<{ word: string, clue: string }>, secret: string, map: string, seed: number }} o ya comprobadas · secret '' = sin palabra secreta
 * @returns {{ ok: true, board: object } | { ok: false, text: string, letter: string|null, letters: string[], missing: number }}
 */
export function buildOwn({ words, secret, map, seed }) {
  const shown = words.map(({ word }) => shownWord(word)), keys = shown.map(boardText), sizes = sizesOf(secret, words.length), rng = createRng(`propias:${seed}:${keys.join(' ')}:${secret}`);
  let rows;
  if (secret) {
    rows = place(keys, [...onlyLetters(secret)], rng, sizes);
    if (!rows) return { ok: false, ...secretProblem(keys, shown, secret) };
  } else {                                                       // en el orden en que las ha escrito, salvo que las iniciales digan algo feo de arriba abajo
    let order = keys.map((_, k) => k);
    for (let n = 0; n < TRIES && uglyColumn(order.map((k) => [keys[k], -1]), sizes, OWN_WORDS.lettersMax); n += 1) order = rng.shuffle(order);
    rows = order.map((k) => [k, 0]);
  }
  let from = 0;
  const h = sheetsOf(secret, words.length).map(({ g, cut }, i) => ({ g, ...(cut ? { cut } : {}), r: rows.slice(from, from += sizes[i]).map(([k, at]) => [shown[k], at]) }));
  const texts = rows.map(([k]) => { const clue = String(words[k].clue).trim(); return { e: clue, h: clue }; });
  return { ok: true, board: { v: MESSAGE_VERSION, m: map, s: secret, h, q: texts } };
}
/** Las que pueden sonar mal: solo se avisa a quien las manda. @returns {string[]} */
export const badOnes = ({ words, secret }) => [...words.flatMap(({ word, clue }) => [word, clue]), secret].filter((text) => text && findBadWord(text) !== null);
