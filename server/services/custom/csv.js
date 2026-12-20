// CSV de preguntas para paquetes propios. Cabecera:
//   dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion
// Admite «;», «,» o tabulador como separador (se detecta en la cabecera), comillas dobles con ""
// para escapar, saltos de línea dentro de comillas y la marca BOM de Excel. Funciones puras.

export const CSV_COLUMNS = Object.freeze(['dificultad', 'tipo', 'pregunta', 'opcion1', 'opcion2', 'opcion3', 'opcion4', 'correcta', 'explicacion']);
const REQUIRED_COLUMNS = CSV_COLUMNS.filter((column) => column !== 'explicacion');
const OPTION_COLUMNS = ['opcion1', 'opcion2', 'opcion3', 'opcion4'];
const SEPARATORS = [';', ',', '\t'];
export const MAX_CSV_ROWS = 1000;

const DIFFICULTY_WORDS = new Map(Object.entries({ 1: 1, 2: 2, 3: 3, facil: 1, media: 2, medio: 2, dificil: 3 }));
const TYPE_WORDS = new Map(Object.entries({
  multiple: 'multiple', opciones: 'multiple', test: 'multiple', opcionmultiple: 'multiple',
  truefalse: 'truefalse', vf: 'truefalse', vof: 'truefalse', verdaderofalso: 'truefalse', verdaderoofalso: 'truefalse',
}));
const TRUE_WORDS = new Set(['verdadero', 'verdadera', 'v', 'true', 'si', 'cierto']);
const FALSE_WORDS = new Set(['falso', 'falsa', 'f', 'false', 'no']);
// Una celda que empieza así se ejecutaría como fórmula al abrir el CSV en una hoja de cálculo.
const FORMULA_START = /^[=+\-@\t\r]/;

export class CsvError extends Error {}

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
    const key = keyOf(cell);
    if (CSV_COLUMNS.includes(key) && !(key in positions)) positions[key] = index;
  });
  const missingColumns = REQUIRED_COLUMNS.filter((column) => !(column in positions));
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

/**
 * Convierte una fila en una pregunta «en bruto» { d, t, q, o?, a, x } lista para validateQuestion.
 * Los valores que no se entienden quedan como undefined para que la validación los señale.
 */
function rowToQuestion(cells, positions) {
  const read = (column) => unguard(cells[positions[column]] ?? '');
  const options = OPTION_COLUMNS.map(read);
  const typeKey = keyOf(read('tipo'));
  // Sin tipo se deduce: si no hay ninguna opción escrita, es de verdadero o falso.
  const guessed = options.every((option) => option === '') ? 'truefalse' : 'multiple';
  const type = typeKey === '' ? guessed : TYPE_WORDS.get(typeKey);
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
    return { row, question: rowToQuestion(cells, positions) };
  });
}

function csvCell(value) {
  let text = String(value ?? '');
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[";,\t\r\n]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Genera el CSV (separador «;», saltos CRLF y BOM para que Excel lo abra bien con tildes).
 * `correcta` es 1-4 en opción múltiple y verdadero/falso en las demás.
 * @param {Array<{ d: number, t: string, q: string, o: string[]|null, a: number|boolean, x: string }>} questions
 * @returns {string}
 */
export function questionsToCsv(questions) {
  const lines = [CSV_COLUMNS.join(';')];
  for (const q of questions) {
    const options = q.t === 'multiple' ? q.o : ['', '', '', ''];
    const correct = q.t === 'multiple' ? q.a + 1 : q.a ? 'verdadero' : 'falso';
    lines.push([q.d, q.t, q.q, ...options, correct, q.x].map(csvCell).join(';'));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
