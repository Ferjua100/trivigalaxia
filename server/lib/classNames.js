// La lista de nombres que pega el profe para crear las cuentas de su clase (docs/CONTROL.md §1.5 bis): leerla, ver si lleva
// apellidos y sacar de cada nombre un usuario fácil de escribir. Solo texto: ni base de datos ni azar.
import { normalizeUsername } from './profanity.js';

const HEADER = /^(nombres?|nombre (en clase|de pila)|nombre y apellidos|apellidos(,| y)? nombre|apellidos?|alumn[oa]s?|alumnado|alumn[oa]\/[oa]|apodos?|n\.?º?|num(ero)?)$/;
const NAME_COLUMN = /^(nombre|alumn|apodo|apellidos(,| y)? nombre)/;
/** Segundos nombres corrientes: «Ana María» no lleva apellido. Si falta alguno, solo sale un aviso de más. */
const SECOND_NAMES = new Set(['maria', 'jose', 'luis', 'luisa', 'carlos', 'antonio', 'jesus', 'angel', 'angeles', 'manuel', 'carmen', 'isabel', 'pablo', 'miguel', 'javier',
  'alberto', 'belen', 'pilar', 'mar', 'cruz', 'elena', 'teresa', 'rosa', 'rosario', 'lucia', 'sofia', 'paula', 'ana', 'juan', 'francisco', 'david', 'daniel', 'andres', 'ignacio',
  'enrique', 'fernando', 'ramon', 'rafael', 'pedro', 'alejandro', 'eduardo', 'victoria', 'eugenia', 'cristina', 'dolores', 'nieves', 'rocio', 'paz', 'sol', 'valentina', 'adrian', 'gabriel', 'emilio']);
const LINKS = new Set(['de', 'del', 'la', 'las', 'los', 'y']);

const tidy = (text) => text.replace(/^"(.*)"$/, '$1').replace(/\s+/g, ' ').trim();
const hasLetters = (text) => /\p{L}/u.test(text);
/** «3. Lucía», «3) Lucía», «3 Lucía» o «- Lucía» → «Lucía». */
const unnumbered = (text) => text.replace(/^(?:\d{1,3}\s*[.)º-]+\s*|\d{1,3}\s+|[-•*·]\s*)(?=\p{L})/u, '');

/** Un nombre por línea; también filas de una hoja de cálculo (con o sin cabecera) o todos seguidos con comas. @returns {string[]} */
export function readNames(text) {
  let rows = text.split(/\r\n|\r|\n/).map((line) => line.split(/[\t;]/).map(tidy)).filter((cells) => cells.some(Boolean));
  if (rows.length === 1 && rows[0].length === 1 && rows[0][0].split(',').length > 2) rows = rows[0][0].split(',').map((name) => [tidy(name)]).filter(([name]) => name);
  let column = -1;
  const head = rows[0]?.map(normalizeUsername) ?? [];
  if (head.some(Boolean) && head.every((cell) => !cell || HEADER.test(cell))) {
    column = head.findIndex((cell) => NAME_COLUMN.test(cell));
    rows.shift();
  }
  return rows.map((cells) => unnumbered(cells[column] || cells.find(hasLetters) || cells.find(Boolean) || '')).filter(Boolean);
}

/** Separa el nombre de lo que parece un apellido. `surname` es '' si no parece que lo haya. */
export function splitName(name) {
  const comma = name.indexOf(',');
  if (comma > 0 && name.slice(comma + 1).trim()) return { given: name.slice(comma + 1).trim(), surname: name.slice(0, comma).trim() };
  const words = name.split(' ');
  let n = 1;                                             // cuántas palabras son del nombre: «María del Mar», «Juan Carlos»
  for (let next = n; next < words.length; next++) {
    const word = normalizeUsername(words[next]);
    if (LINKS.has(word)) continue;
    if (SECOND_NAMES.has(word)) n = next + 1;
    break;
  }
  const rest = words.slice(n).join(' ');
  return words.slice(n).some((word) => word.replace(/[^\p{L}]/gu, '').length > 2) ? { given: words.slice(0, n).join(' '), surname: rest } : { given: name, surname: '' };
}

/** Los nombres sin apellidos, o null donde no parece haberlos. Si así quedan dos iguales, con la inicial: «Lucía G.». */
export function shortNames(names) {
  const parts = names.map(splitName);
  const count = Map.groupBy(parts, ({ given }) => normalizeUsername(given));
  return parts.map(({ given, surname }) => {
    if (!surname) return null;
    const initial = surname.split(' ').find((word) => !LINKS.has(normalizeUsername(word)))?.[0];
    return count.get(normalizeUsername(given)).length > 1 && initial ? `${given} ${initial.toUpperCase()}.` : given;
  });
}

/** De dónde sale el usuario: el nombre de pila en minúsculas y sin tildes («lucia»); con un número de lista, «alumno7». */
export function usernameBase(name) {
  let base = '';
  for (const word of normalizeUsername(splitName(name).given).split(' ')) if (base.length < 3) base += word.replace(/[^a-z0-9ñ]/g, '');
  if (/^\d+$/.test(base)) return `alumno${base.slice(0, 6)}`;
  return base.length < 2 ? 'alumno' : base.slice(0, 12);
}

/** lucia, lucia2, lucia3… Sin 0 ni 1, que se confunden con la O y la l. */
export function* usernameOptions(base) {
  if (base.length > 2) yield base;
  for (let n = 2; ; n++) if (!/[01]/.test(n)) yield `${base}${n}`;
}
