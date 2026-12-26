// El tablero de un crucigrama en juego (docs/CRUCIGRAMAS.md §6.4): lo usan el servicio en solitario y las salas en línea.
// El estado es JSON puro y guarda solo lo ya destapado; las soluciones están en el Puzzle (crosswordContent.js) y nunca en el
// estado. Aquí no hay base de datos, monedas ni permisos: quien llama decide si se puede y cobra.
import { CROSSWORDS, HELP_RULES, LETTERS, TASK_HELPS, checkWord, crosswordStars, onlyLetters } from '../../shared/crosswords.js';

export const BOARD_VERSION = 1;
const HIDDEN = '.';

/**
 * @typedef {object} Board
 * @property {number} v @property {string} rev
 * @property {Array<{ cells: string, by: string|number|null, tries: number, removed: string|null }>} rows
 *   cells: una letra por casilla, '.' si está tapada · by: quién acertó la fila ('me', o el id del jugador en línea), 'lumi' si la
 *   dijo Lumi, 'help' si se completó destapando letras; null = sin terminar · removed: letras apagadas en el teclado
 * @property {number} helps ayudas usadas (sin contar «Que la diga Lumi») @property {number} told filas que ha dicho Lumi
 * @property {{ known: boolean, by: string|number|null, hidden: number, tries: number }} secret
 *   by: quién la adivinó antes de tiempo; null si salió sola · hidden: letras que faltaban al adivinarla · tries: intentos fallados
 */

/** @returns {Board} */
export const newBoard = (puzzle) => ({
  v: BOARD_VERSION, rev: puzzle.rev,
  rows: puzzle.rows.map((row) => ({ cells: HIDDEN.repeat(row.key.length), by: null, tries: 0, removed: null })),
  helps: 0, told: 0, secret: { known: false, by: null, hidden: 0, tries: 0 },
});
/** ¿Sirve lo guardado para este crucigrama? Si no (cambió el banco o el formato), se empieza de nuevo. */
export const boardFits = (puzzle, board) => board?.v === BOARD_VERSION && board.rev === puzzle.rev && board.rows?.length === puzzle.rows.length;
export const boardDone = (board) => board.rows.every((row) => row.by !== null);
/** Filas acertadas por uno mismo (o por ese jugador, en línea). */
export const ownRows = (board, who = 'me') => board.rows.filter((row) => row.by === who).length;
/** `kind`: el del crucigrama. El gigante admite más ayudas; en experto siempre es 1, su corona. */
export const boardStars = (board, kind) => crosswordStars(board, kind);

const open = (cells, i, letter) => cells.slice(0, i) + letter + cells.slice(i + 1);

/** Pone una letra. Si con ella la fila queda completa, la da por hecha a nombre de `by`. */
function reveal(puzzle, board, r, i, by) {
  const row = board.rows[r], { key } = puzzle.rows[r];
  row.cells = open(row.cells, i, key[i]);
  if (row.by === null && row.cells === key) row.by = by;
}
/** Con todas las letras de la columna a la vista, la secreta ya se sabe. Y al saberse, sus letras se ven en todas las filas. */
function syncSecret(puzzle, board) {
  if (puzzle.secret && !board.secret.known && puzzle.rows.every((row, r) => board.rows[r].cells[row.at] !== HIDDEN)) board.secret.known = true;
}
const hiddenSecret = (puzzle, board) => (puzzle.secret ? puzzle.rows.filter((row, r) => board.rows[r].cells[row.at] === HIDDEN).length : 0);

/**
 * Una palabra escrita entera. Las letras buenas se quedan; las malas, no. Cambia `board`.
 * @returns {{ status: 'right'|'wrong'|'done'|'length' }} done = esa fila ya estaba · length = le faltan o le sobran letras (no cuenta)
 */
export function tryWord(puzzle, board, r, given, who = 'me') {
  const row = board.rows[r], answer = puzzle.rows[r];
  if (row.by !== null) return { status: 'done' };
  const typed = onlyLetters(given);
  if (typed.length !== answer.key.length) return { status: 'length' };
  // lo ya destapado manda sobre lo que se mande para esa casilla
  const check = checkWord(answer.key, [...typed].map((c, i) => (row.cells[i] === HIDDEN ? c : row.cells[i])).join(''));
  if (check.ok) { row.cells = answer.key; row.by = who; syncSecret(puzzle, board); return { status: 'right' }; }
  row.tries += 1;
  row.cells = check.cells.map((c) => c ?? HIDDEN).join('');     // siempre queda alguna tapada: si no, estaría bien
  syncSecret(puzzle, board);
  return { status: 'wrong' };
}

/**
 * ¿Se puede usar esa ayuda? @returns {null | 'done' | 'useless'} null = sí · done = la fila ya está · useless = no destaparía nada nuevo
 */
export function helpBlocked(puzzle, board, kind, r) {
  const row = board.rows[r];
  if (row.by !== null) return 'done';
  if (kind === 'column' && !puzzle.secret) return 'useless';
  if (kind === 'column' && row.cells[puzzle.rows[r].at] !== HIDDEN) return 'useless';
  if (kind === 'sweep' && row.removed) return 'useless';
  return null;
}
/**
 * Usa una ayuda (quien llama ya ha mirado helpBlocked y ha cobrado). Cambia `board`.
 * @param {'letter'|'column'|'sweep'|'word'} kind @param {{ cell?: number, rng: { shuffle: Function } }} opts cell: casilla elegida, para 'letter'
 * @returns {{ cell: number|null }} la casilla destapada
 */
export function useHelp(puzzle, board, kind, r, { cell, rng }) {
  const row = board.rows[r], answer = puzzle.rows[r];
  let shown = null;
  if (kind === 'word') { row.cells = answer.key; row.by = 'lumi'; board.told += 1; } else {
    board.helps += 1;
    if (kind === 'sweep') row.removed = rng.shuffle(LETTERS.filter((c) => !answer.key.includes(c))).slice(0, HELP_RULES.sweepLetters).sort().join('');
    else {
      shown = kind === 'column' ? answer.at : row.cells[cell] === HIDDEN ? cell : row.cells.indexOf(HIDDEN);
      reveal(puzzle, board, r, shown, 'help');
    }
  }
  syncSecret(puzzle, board);
  return { cell: shown };
}

/**
 * Lo que Lumi puede regalar ahora en una fila de unos deberes (docs/DEBERES.md §4.4). La otra pista se puede siempre.
 * @returns {{ letter: boolean, word: boolean }}
 */
export function giftsOf({ by, tries, other = false, letters = 0 }) {
  if (by !== null) return { letter: false, word: false };
  return { letter: letters < TASK_HELPS.letters && (tries >= TASK_HELPS.letterTries || other), word: tries >= TASK_HELPS.wordTries || letters >= TASK_HELPS.letters };
}

/** ¿Hay otra pista? En las que escribe el docente, una por palabra: no la hay. */
export const hasOther = (row) => row.e !== row.h;
/** Lo mismo, mirando la fila de verdad: sin otra pista que pedir (`clue: false`), la primera letra se puede pedir desde el principio. @returns {{ clue?: false, letter: boolean, word: boolean }} */
export const giftsAt = (puzzle, board, r) => (hasOther(puzzle.rows[r]) ? giftsOf(board.rows[r]) : { clue: false, ...giftsOf({ ...board.rows[r], other: true }) });

/**
 * Adivinar la palabra secreta. Fallar no enseña qué letras estaban bien. Cambia `board`.
 * @returns {{ status: 'right'|'wrong'|'known'|'spent'|'length', hidden?: number }} hidden = letras que faltaban (para el premio)
 */
export function trySecret(puzzle, board, given, who = 'me') {
  const { secret } = board;
  if (secret.known || !puzzle.secret) return { status: 'known' };
  if (secret.tries >= CROSSWORDS.secretTries) return { status: 'spent' };
  const word = onlyLetters(given);
  if (word.length !== puzzle.secret.key.length) return { status: 'length' };
  if (word !== puzzle.secret.key) { secret.tries += 1; return { status: 'wrong' }; }
  Object.assign(secret, { known: true, by: who, hidden: hiddenSecret(puzzle, board) });
  puzzle.rows.forEach((row, r) => { if (board.rows[r].by === null) reveal(puzzle, board, r, row.at, who); });
  return { status: 'right', hidden: secret.hidden };
}

/**
 * Lo que puede ver el jugador. La palabra (con sus tildes) y la curiosidad salen solo en las filas hechas; la secreta y su frase,
 * cuando se sabe (`secret: null` si no lleva); con todo hecho, sale entero. NUNCA pongas aquí `key`, `w` ni la referencia del dibujo de una fila sin hacer.
 * @param {{ clues: 'easy'|'hard', image: (ref: string) => object|null, task?: boolean }} opts image: images.fields({ img }).image ·
 *   task: el de unos deberes: con lo que puede regalar Lumi (`gift`), la otra pista donde la haya pedido y sin estrellas
 */
export function boardView(puzzle, board, { clues, image, task = false }) {
  return {
    cols: puzzle.cols, col: puzzle.col,
    rows: puzzle.rows.map((row, r) => {
      const state = board.rows[r], done = state.by !== null, other = Boolean(state.other), easy = (clues === 'easy') !== other;
      return {
        i: r, start: row.start, len: row.key.length, clue: easy ? row.e : row.h, image: row.img && (easy || other) ? image(row.img) : null,
        cells: [...state.cells].map((c) => (c === HIDDEN ? null : c)), done, by: state.by, tries: state.tries, removed: state.removed ? [...state.removed] : [],
        word: done ? row.w : null, fact: done ? row.x : null, ...(task && { gift: giftsAt(puzzle, board, r) }),
      };
    }),
    secret: puzzle.secret && {
      len: puzzle.rows.length, letters: puzzle.rows.map((row, r) => { const c = board.rows[r].cells[row.at]; return c === HIDDEN ? null : c; }),
      known: board.secret.known, guessed: board.secret.by !== null, by: board.secret.by, triesLeft: CROSSWORDS.secretTries - board.secret.tries,
      hidden: board.secret.known ? 0 : hiddenSecret(puzzle, board), word: board.secret.known ? puzzle.secret.w : null, phrase: board.secret.known ? puzzle.secret.t : null,
    },
    helps: board.helps, told: board.told, ...(!task && { stars: boardStars(board, puzzle.kind) }), done: boardDone(board),
    ...(puzzle.sheets ? { sheets: puzzle.sheets } : {}),      // mensajes secretos (§12.3): qué filas se enseñan a la vez
  };
}
