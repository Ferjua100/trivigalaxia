// La lista de nombres que pega el profe para crear las cuentas de su clase (docs/CONTROL.md §1.5 bis): leerla, ver si lleva
// apellidos y sacar de cada nombre un usuario fácil de escribir. Solo texto: ni base de datos ni azar.
import { cleanText } from '../services/custom/text.js';
import { normalizeUsername } from './profanity.js';

const HEADER = /^(nombres?( (completo|en clase|de pila|y apellidos|(del? )?alumn.*))?|(1\.?er |2\.?º |primer |segundo )?apellidos?( ?[12]| y nombre)?|alumn[oa]s?|alumnado|alumn[oa]\/[oa]|apodos?|n\.?º?|num(ero)?)$/;
const NAME_COLUMN = /^(nombre|alumn|apodo|apellidos y nombre)/;
/** Apellidos corrientes (y los acabados en -ez): en una hoja sin cabecera, la columna que más tenga no es la de los nombres. */
const SURNAME = /^(\p{L}{2,}ez|garcia|martin|ruiz|diaz|moreno|muñoz|romero|navarro|torres|ramos|gil|serrano|molina|ortega|delgado|castro|ortiz|rubio|sanz|iglesias|medina|garrido|castillo|cortes|santos|guerrero|cano|prieto|calvo|vidal|cruz|herrera|peña|flores|cabrera|campos|vega|fuentes|caballero|nieto|aguilar|santana|herrero|lorenzo|hidalgo|ferrer|arias|blanco|marin|soto|vargas|reyes|duran|leon|parra|bravo|gallego|rojas|mora)( |$)/u;
/** Segundos nombres corrientes: «Ana María» no lleva apellido. Si falta alguno, solo sale un aviso de más. */
const SECOND_NAMES = new Set(['maria', 'jose', 'luis', 'luisa', 'carlos', 'antonio', 'jesus', 'angel', 'angeles', 'manuel', 'carmen', 'isabel', 'pablo', 'miguel', 'javier',
  'alberto', 'belen', 'pilar', 'mar', 'cruz', 'elena', 'teresa', 'rosa', 'rosario', 'lucia', 'sofia', 'paula', 'ana', 'juan', 'francisco', 'david', 'daniel', 'andres', 'ignacio',
  'enrique', 'fernando', 'ramon', 'rafael', 'pedro', 'alejandro', 'eduardo', 'victoria', 'eugenia', 'cristina', 'dolores', 'nieves', 'rocio', 'paz', 'sol', 'valentina', 'adrian', 'gabriel', 'emilio']);
const LINKS = new Set(['de', 'del', 'la', 'las', 'los', 'y']);

const tidy = (text) => cleanText(cleanText(text).replace(/^"(.*)"$/, '$1'));
const hasLetters = (text) => /\p{L}/u.test(text);
/** «3. Lucía», «3) Lucía», «3 Lucía» o «- Lucía» → «Lucía». */
const unnumbered = (text) => text.replace(/^(?:\d{1,3}\s*[.)º-]+\s*|\d{1,3}\s+|[^\p{L}\p{N}]+)(?=\p{L})/u, '');

/** La columna de los nombres en una hoja pegada sin cabecera, o -1: la primera con palabras (ni «3.º A» ni lo mismo en todas las filas) y con menos apellidos. */
function nameColumn(rows) {
  let best = -1, fewest = Infinity;
  for (let c = 0; c < Math.max(0, ...rows.map((cells) => cells.length)); c++) {
    const cells = rows.map((row) => normalizeUsername(row[c] ?? '')).filter((cell) => /\p{L}{2}/u.test(cell));
    if (cells.length * 2 <= rows.length || (cells.length > 2 && new Set(cells).size === 1)) continue;
    const surnames = cells.filter((cell) => SURNAME.test(cell)).length;
    if (surnames < fewest) { best = c; fewest = surnames; }
  }
  return best;
}

/** Un nombre por línea; también filas de una hoja de cálculo (con o sin cabecera) o todos seguidos con comas. @returns {string[]} */
export function readNames(text) {
  const split = (separator) => text.split(/\r\n|\r|\n/).map((line) => line.split(separator).map(tidy)).filter((cells) => cells.some(Boolean));
  const isHeader = (cells) => cells.some((cell) => NAME_COLUMN.test(normalizeUsername(cell)) && HEADER.test(normalizeUsername(cell))) || cells.every((cell) => !cell || HEADER.test(normalizeUsername(cell)));
  let rows = split(/[\t;]/);
  if (rows[0]?.length === 1 && rows[0][0].includes(',')) {
    const byComma = split(',');
    if (isHeader(byComma[0])) rows = byComma;                                                        // «Nombre,Apellidos»
    else if (rows.length === 1 && byComma[0].length > 2) rows = byComma[0].filter(Boolean).map((name) => [name]);
  }
  // Por encima de la cabecera puede venir el título de la hoja: «3.º A», «Curso 26/27».
  const head = rows.slice(0, 5).findIndex((cells, i) => (i === 0 || cells.length > 1) && isHeader(cells));
  let column = -1;
  if (head >= 0) {
    column = rows[head].findIndex((cell) => NAME_COLUMN.test(normalizeUsername(cell)));
    rows = rows.slice(head + 1);
  }
  if (column < 0) column = nameColumn(rows);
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
