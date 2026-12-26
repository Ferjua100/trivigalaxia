// CSV de preguntas para paquetes propios. Cabecera:
//   dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion
// Admite «;», «,» o tabulador como separador (se detecta en la cabecera), comillas dobles con ""
// para escapar, saltos de línea dentro de comillas y la marca BOM de Excel. Funciones puras.
//
// Unir, ordenar y escribir usan las mismas columnas y, si les hace falta, alguna más (CSV_EXTRA_COLUMNS):
//   unir      cada opción es una pareja, «gallina=huevos» (un «=» que sea parte del texto se escribe «\=»)
//   ordenar   las opciones, ya en su orden (hasta opcion5); `principio` y `final` son los rótulos
//   escribir  `correcta` es la respuesta, `unidad` la de los números y las opciones, lo que también vale (hasta opcion8)
//   tocar el mapa      `mapa` y `zona` (si valen varias, «aragon | navarra»); si hace falta, `chincheta` y `mira`
//   poner el reloj     `hora` («16:35»; si valen varias, «3:00 | 9:00»); si hace falta, `reloj`, `salto`, `empieza` y `pasan` (los minutos que pasan
//                      desde `hora`: la respuesta se calcula)
//   pagar              `precio` («3,40»); si hace falta, `entrega` (hay que dar el cambio), `monedero` y `forma` («5 monedas», «iguales», «menos monedas»)
// En estos tres, quien no quiera añadir columnas lo escribe en las de las opciones con su nombre delante: «mapa: espana-comunidades», «zona: aragon»,
// «hora: 16:35», «precio: 3,40». Y lo que hay que contestar (la zona, la hora o el precio) vale también en `correcta`.
import { FORMAT_LIMITS, isNewFormat, normalizeWritten } from '../../../shared/formats.js';
import { moneyText } from '../../../shared/hands.js';

export const CSV_COLUMNS = Object.freeze(['dificultad', 'tipo', 'pregunta', 'opcion1', 'opcion2', 'opcion3', 'opcion4', 'correcta', 'explicacion']);
const REQUIRED_COLUMNS = CSV_COLUMNS.filter((column) => column !== 'explicacion');
/** Las que bastan si la hoja es de las que tienen columnas propias (mapa, hora o precio): ahí las opciones sobran. */
const TASK_REQUIRED = ['dificultad', 'pregunta'];
const BASE_OPTIONS = 4;
const OPTION_COLUMNS = Array.from({ length: FORMAT_LIMITS.alternatives }, (_, i) => `opcion${i + 1}`);
/** Las columnas de los tipos que no llevan opciones. La primera de `needs` es la que dice que es de ese tipo si no se pone; `answer` puede ir en `correcta`. */
const TASKS = Object.freeze({
  tap: { needs: 'mapa', answer: 'zona', columns: ['mapa', 'zona', 'chincheta', 'mira'], example: 'mapa: espana-comunidades' },
  clock: { needs: 'hora', answer: 'hora', columns: ['hora', 'reloj', 'salto', 'empieza', 'pasan'], example: 'hora: 16:35' },
  pay: { needs: 'precio', answer: 'precio', columns: ['precio', 'entrega', 'monedero', 'forma'], example: 'precio: 3,40' },
});
const TASK_COLUMNS = Object.values(TASKS).flatMap((task) => task.columns);
const ALL_COLUMNS = ['dificultad', 'tipo', 'pregunta', ...OPTION_COLUMNS, 'correcta', 'unidad', 'principio', 'final', ...TASK_COLUMNS, 'explicacion'];
/** Otras maneras de llamar a una columna (o a lo que va delante de los dos puntos). */
const COLUMN_WORDS = new Map(Object.entries({ zonas: 'zona', sitio: 'zona', sitios: 'zona', horas: 'hora', esfera: 'reloj', saltos: 'salto', cantidad: 'precio', cuesta: 'precio', paga: 'entrega' }));
const columnOf = (text) => { const key = keyOf(text); return COLUMN_WORDS.get(key) ?? key; };
/** Columnas que solo hacen falta en algunas preguntas de los formatos nuevos. Pueden faltar. */
export const CSV_EXTRA_COLUMNS = Object.freeze(ALL_COLUMNS.filter((column) => !CSV_COLUMNS.includes(column)));
const SEPARATORS = [';', ',', '\t'];
export const MAX_CSV_ROWS = 1000;

const DIFFICULTY_WORDS = new Map(Object.entries({ 1: 1, 2: 2, 3: 3, facil: 1, media: 2, medio: 2, dificil: 3 }));
const TYPE_WORDS = new Map(Object.entries({
  multiple: 'multiple', opciones: 'multiple', test: 'multiple', opcionmultiple: 'multiple',
  truefalse: 'truefalse', vf: 'truefalse', vof: 'truefalse', verdaderofalso: 'truefalse', verdaderoofalso: 'truefalse',
  unir: 'match', unirparejas: 'match', parejas: 'match', match: 'match',
  ordenar: 'order', orden: 'order', order: 'order',
  escribir: 'write', escribirnumero: 'write', escribirpalabra: 'write', write: 'write',
  tocar: 'tap', mapa: 'tap', tocarelmapa: 'tap', tocarmapa: 'tap', tap: 'tap',
  reloj: 'clock', relojes: 'clock', agujas: 'clock', moverlasagujas: 'clock', ponerreloj: 'clock', ponerelreloj: 'clock', clock: 'clock',
  pagar: 'pay', pagarconmonedas: 'pay', monedas: 'pay', dinero: 'pay', cambio: 'pay', darelcambio: 'pay', pay: 'pay',
}));
/** Con «escribir» a secas se deduce de la respuesta. */
const KIND_WORDS = new Map(Object.entries({ escribirnumero: 'number', escribirpalabra: 'text' }));
const TRUE_WORDS = new Set(['verdadero', 'verdadera', 'v', 'true', 'si', 'cierto']);
const FALSE_WORDS = new Set(['falso', 'falsa', 'f', 'false', 'no']);
// Una celda que empieza así se ejecutaría como fórmula al abrir el CSV en una hoja de cálculo.
const FORMULA_START = /^[=+\-@\t\r]/;

export class CsvError extends Error {}
/** Una fila que no se entiende: el mensaje sale en el informe y las demás siguen. */
class RowError extends Error {}

/** minúsculas, sin tildes y solo letras y dígitos: «Opción 1» → «opcion1». */
const keyOf = (text) => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/** El separador que más aparece en la cabecera, fuera de comillas. */
function detectSeparator(text) {
  const counts = new Map(SEPARATORS.map((separator) => [separator, 0]));
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === '\n' || char === '\r')) break;
    else if (!quoted && counts.has(char)) counts.set(char, counts.get(char) + 1);
  }
  return SEPARATORS.reduce((best, separator) => (counts.get(separator) > counts.get(best) ? separator : best), SEPARATORS[0]);
}

/**
 * Parte un texto CSV en filas de celdas. Las filas totalmente vacías se saltan.
 * @param {string} input
 * @returns {{ separator: string, rows: Array<{ row: number, cells: string[] }> }} `row` = nº de fila como en una hoja de cálculo (la cabecera es la 1)
 * @throws {CsvError} comillas sin cerrar o demasiadas filas
 */
export function parseCsv(input) {
  const text = String(input).replace(/^\uFEFF/, '');
  const separator = detectSeparator(text);
  const rows = [];
  let cells = [];
  let cell = '';
  let quoted = false;     // dentro de unas comillas abiertas
  let wasQuoted = false;  // la celda actual iba entre comillas (no se recorta y se ignoran los espacios de después)
  let rowNumber = 1;

  const endCell = () => { cells.push(wasQuoted ? cell : cell.trim()); cell = ''; wasQuoted = false; };
  const endRow = () => {
    endCell();
    if (cells.some((value) => value !== '')) rows.push({ row: rowNumber, cells });
    if (rows.length > MAX_CSV_ROWS + 1) throw new CsvError(`El archivo tiene demasiadas filas (máximo ${MAX_CSV_ROWS}).`);
    cells = [];
    rowNumber++;
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"' && !wasQuoted && cell.trim() === '') {
      quoted = true;
      wasQuoted = true;
      cell = '';
    } else if (char === separator) {
      endCell();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else if (!(wasQuoted && (char === ' ' || char === '\t'))) {
      cell += char;
    }
  }
  if (quoted) throw new CsvError(`Hay unas comillas sin cerrar en la fila ${rowNumber}.`);
  if (cell !== '' || cells.length) endRow();
  return { separator, rows };
}

/** Posición de cada columna conocida en la cabecera, o lanza CsvError si faltan columnas. */
function mapHeader(cells) {
  const positions = {};
  cells.forEach((cell, index) => {
    const key = columnOf(cell);
    if (ALL_COLUMNS.includes(key) && !(key in positions)) positions[key] = index;
  });
  const missingColumns = (Object.values(TASKS).some(({ needs }) => needs in positions) ? TASK_REQUIRED : REQUIRED_COLUMNS).filter((column) => !(column in positions));
  if (missingColumns.length) {
    throw new CsvError(`La primera fila debe ser la cabecera «${CSV_COLUMNS.join(';')}». Faltan: ${missingColumns.join(', ')}.`);
  }
  return positions;
}

function parseCorrect(type, value, options) {
  const key = keyOf(value);
  if (type === 'truefalse') {
    if (TRUE_WORDS.has(key)) return true;
    if (FALSE_WORDS.has(key)) return false;
    return undefined;
  }
  if (/^[1-4]$/.test(key)) return Number(key) - 1;
  if (/^[a-d]$/.test(key)) return key.charCodeAt(0) - 97;
  // También vale escribir el texto de la respuesta correcta.
  const matches = options.map((option, index) => (keyOf(option) === key && key !== '' ? index : -1)).filter((index) => index >= 0);
  return matches.length === 1 ? matches[0] : undefined;
}

/** Quita el apóstrofo que toCsv antepone a las celdas que parecen fórmulas. */
const unguard = (value) => (value.startsWith("'") && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value);

// ───────────── unir: «izquierda=derecha» ─────────────

const escapePair = (text) => text.replace(/[\\=]/g, '\\$&');
const unescapePair = (text) => text.replace(/\\([\\=])/g, '$1').trim();
/** Parte la celda por el primer «=» que no lleve una barra delante. Sin él, null. */
function splitPair(cell) {
  const [, left, right] = /^((?:\\[^]|[^\\=])*)=([^]*)$/.exec(cell) ?? [];
  return left === undefined ? null : [unescapePair(left), unescapePair(right)];
}

/** ¿Número o palabra? Es un número si lo son la respuesta y todo lo que también vale, o si lleva unidad. */
const guessKind = ({ a, ok = [], unit }) => (unit || [a, ...ok].every((text) => normalizeWritten('number', text) !== '') ? 'number' : 'text');

/** Lo propio de una fila de unir, ordenar o escribir. `options` = las celdas de opciones, sin las vacías del final. */
function formatContent(type, typeKey, options, read) {
  if (type === 'match') {
    const pairs = options.map(splitPair);
    const bad = options.find((_, i) => pairs[i] === null);
    if (bad !== undefined) throw new RowError(`Cada pareja va en su celda así: gallina=huevos.${bad ? ` En «${bad.slice(0, 60)}» falta el «=».` : ' Hay una celda vacía en medio.'}`);
    return { l: pairs.map(([left]) => left), r: pairs.map(([, right]) => right) };
  }
  if (type === 'order') return { o: options, ends: [read('principio'), read('final')] };
  const written = { a: read('correcta'), ok: options.filter((option) => option !== ''), unit: read('unidad') };
  return { ...written, kind: KIND_WORDS.get(typeKey) ?? guessKind(written) };
}

// ───────────── tocar, poner el reloj y pagar ─────────────

/** «aragon | navarra» → ['aragon', 'navarra']. También con «/» o con «o» entre medias. */
const severalOf = (text) => text.split(/\s*[|/]\s*|\s+o\s+/).filter((part) => part !== '');
/** `forma` del CSV: «5 monedas», «iguales», «5 monedas iguales», «menos monedas» o «justo». */
function readForm(text) {
  const key = keyOf(text), [, pieces] = /^(\d{1,2})(?!\d)/.exec(key) ?? [];
  if (key === '' || key === 'justo') return {};
  const form = { ...(pieces && { pieces: Number(pieces) }), ...(/iguales$/.test(key) && { same: true }), ...(/^(?:conlas)?menos/.test(key) && { fewest: true }) };
  if (!Object.keys(form).length) throw new RowError(`No entendemos la forma de pagar «${text.slice(0, 40)}». Puede ser: 5 monedas, iguales, 5 monedas iguales o menos monedas.`);
  return form;
}

const LABELLED = /^([\p{L} ]{1,20}):\s*([^]*)$/u;
/** ¿Lo que hay en las columnas de las opciones es todo de ese tipo («mapa: …», «zona: …»), cada cosa una vez? */
function looksLike(type, options) {
  const labels = options.filter((cell) => cell !== '').map((cell) => columnOf(LABELLED.exec(cell)?.[1] ?? ''));
  return labels.includes(TASKS[type].needs) && labels.every((label) => TASKS[type].columns.includes(label)) && new Set(labels).size === labels.length;
}

/** Lo propio de una fila de tocar, poner el reloj o pagar. `options` = las celdas de opciones; `read` = lo que hay en una columna. */
function taskContent(type, options, read) {
  const { answer, columns, example } = TASKS[type], own = Object.fromEntries(columns.map((column) => [column, read(column)]));
  for (const cell of options) {
    if (cell === '') continue;
    const [, label, value = ''] = LABELLED.exec(cell) ?? [];
    const column = label === undefined ? null : columnOf(label);
    if (!columns.includes(column)) throw new RowError(`No entendemos «${cell.slice(0, 60)}» en este tipo de pregunta. Pon delante qué es: ${example}. Puede ser: ${columns.join(', ')}.`);
    if (own[column] !== '' && own[column] !== value) throw new RowError(`«${column}» está puesto dos veces. Deja solo uno.`);
    own[column] = value;
  }
  own[answer] ||= read('correcta');
  if (type === 'tap') return { map: own.mapa, a: severalOf(own.zona), pin: own.chincheta, look: own.mira };
  if (type === 'pay') return { ...(own.entrega ? { cost: own.precio, paid: own.entrega } : { a: own.precio }), purse: own.monedero, ...readForm(own.forma) };
  return { ...(own.pasan ? { base: own.hora, shift: own.pasan } : { a: severalOf(own.hora) }), face: own.reloj, step: own.salto, from: own.empieza };
}

/**
 * Convierte una fila en una pregunta «en bruto» { d, t, q, o?, a, x } (o la de su formato) lista para validateQuestion.
 * Los valores que no se entienden quedan como undefined para que la validación los señale.
 */
function rowToQuestion(cells, positions) {
  const read = (column) => unguard(cells[positions[column]] ?? '');
  const written = OPTION_COLUMNS.map(read);
  const used = written.findLastIndex((option) => option !== '') + 1;
  const options = written.slice(0, Math.max(BASE_OPTIONS, used));
  const typeKey = keyOf(read('tipo'));
  // Sin tipo se deduce: por lo que solo lleva uno (mapa, hora, precio) y, si no hay ninguna opción escrita, es de verdadero o falso.
  const guessed = Object.keys(TASKS).find((t) => read(TASKS[t].needs) !== '' || looksLike(t, written)) ?? (options.every((option) => option === '') ? 'truefalse' : 'multiple');
  const type = typeKey === '' ? guessed : TYPE_WORDS.get(typeKey);
  if (Object.hasOwn(TASKS, type ?? '')) return { d: DIFFICULTY_WORDS.get(keyOf(read('dificultad'))), t: type, q: read('pregunta'), ...taskContent(type, written, read), x: read('explicacion') };
  if (isNewFormat(type)) {
    return { d: DIFFICULTY_WORDS.get(keyOf(read('dificultad'))), t: type, q: read('pregunta'), ...formatContent(type, typeKey, written.slice(0, used), read), x: read('explicacion') };
  }
  const question = { d: DIFFICULTY_WORDS.get(keyOf(read('dificultad'))), t: type, q: read('pregunta'), a: parseCorrect(type, read('correcta'), options), x: read('explicacion') };
  if (type !== 'truefalse') question.o = options;
  else if (options.some((option) => option !== '')) question.o = options; // la validación avisará de que sobran
  return question;
}

/**
 * Lee un CSV de preguntas.
 * @param {string} input
 * @returns {Array<{ row: number, question?: object, error?: string }>} una entrada por fila de datos
 * @throws {CsvError} si el archivo no se puede leer (sin cabecera, comillas sin cerrar, vacío...)
 */
export function csvToQuestions(input) {
  const { rows } = parseCsv(input);
  if (!rows.length) throw new CsvError('El archivo está vacío.');
  const [header, ...data] = rows;
  const positions = mapHeader(header.cells);
  return data.map(({ row, cells }) => {
    if (cells.length > header.cells.length) {
      return { row, error: 'Esta fila tiene más columnas que la cabecera. Si un texto lleva el separador dentro, ponlo entre comillas.' };
    }
    try {
      return { row, question: rowToQuestion(cells, positions) };
    } catch (err) {
      if (err instanceof RowError) return { row, error: err.message };
      throw err;
    }
  });
}

function csvCell(value) {
  let text = String(value ?? '');
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[";,\t\r\n]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}

const FACE_CELLS = { romanos: 'romanos', rayas: 'sin números', digital: 'digital', digital24: 'digital de 24 horas' };
/** Lo propio de cada tipo, en sus columnas: { tipo, options, correcta?, unidad?, principio?, final?, mapa?, hora?, precio?… }. */
function typeCells(q) {
  switch (q.t) {
    case 'multiple': return { tipo: q.t, options: q.o, correcta: q.a + 1 };
    case 'match': return { tipo: 'unir', options: q.l.map((text, i) => `${escapePair(text)}=${escapePair(q.r[i])}`) };
    case 'order': return { tipo: 'ordenar', options: q.o, principio: q.ends?.[0], final: q.ends?.[1] };
    case 'write': {
      const tipo = guessKind(q) === q.kind ? 'escribir' : q.kind === 'number' ? 'escribir número' : 'escribir palabra';
      return { tipo, options: q.ok ?? [], correcta: q.a, unidad: q.unit };
    }
    case 'tap': return { tipo: 'tocar el mapa', options: [], mapa: q.map, zona: q.a.join(' | '), chincheta: q.pin, mira: q.look };
    case 'clock': return { tipo: 'poner el reloj', options: [], hora: q.base ?? q.a.join(' | '), reloj: FACE_CELLS[q.face], salto: q.step, empieza: q.from, pasan: q.shift };
    case 'pay': {
      const forma = q.fewest ? 'menos monedas' : [q.pieces && `${q.pieces} ${q.pieces === 1 ? 'moneda' : 'monedas'}`, q.same && 'iguales'].filter(Boolean).join(' ');
      return { tipo: 'pagar', options: [], precio: moneyText(q.cost ?? q.a), entrega: q.paid && moneyText(q.paid), monedero: q.purse, forma: forma || undefined };
    }
    default: return { tipo: q.t, options: [], correcta: q.a ? 'verdadero' : 'falso' };
  }
}

/**
 * Genera el CSV (separador «;», saltos CRLF y BOM para que Excel lo abra bien con tildes).
 * `correcta` es 1-4 en opción múltiple, verdadero/falso, o lo que hay que escribir. Las columnas de los formatos nuevos solo
 * salen si alguna pregunta las usa: un paquete de los de siempre da el mismo archivo de siempre.
 * @param {Array<object>} questions preguntas internas
 * @returns {string}
 */
export function questionsToCsv(questions) {
  const rows = questions.map((q) => {
    const { options, ...cells } = typeCells(q);
    return { dificultad: q.d, pregunta: q.q, explicacion: q.x, ...cells, ...Object.fromEntries(options.map((option, i) => [OPTION_COLUMNS[i], option])) };
  });
  const columns = ALL_COLUMNS.filter((column) => CSV_COLUMNS.includes(column) || rows.some((row) => row[column] !== undefined));
  const lines = [columns.join(';'), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(';'))];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
