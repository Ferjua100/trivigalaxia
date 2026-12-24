// TriviGalaxia · Arte — CRUCIGRAMAS: cómo se reparte un mensaje secreto. Un mensaje largo no cabe en un tablero: va en hojas de pocas filas, y
// al descubrirlo se escribe en los renglones que hagan falta. Aquí solo hay cuentas; el dibujo está en tablero.js.

/** Las hojas de un tablero. Un crucigrama normal es una hoja con una sola palabra. */
export const sheetsOf = (board) => (board.sheets?.length ? board.sheets : [{ from: 0, to: board.rows.length, cut: false, words: [{ from: 0, len: board.rows.length }] }]);

/** Cuántas palabras tiene el mensaje: la que sigue en la hoja de después cuenta una vez. */
export const wordCount = (board) => sheetsOf(board).reduce((n, s) => n + s.words.length - (s.cut ? 1 : 0), 0);

const HUECO = 0.6;      // lo que ocupa el espacio entre dos palabras, en letras
const ancho = (ws) => ws.reduce((n, w) => n + [...w].length, 0) + (ws.length - 1) * HUECO;

/** El mejor reparto en `k` renglones: el que deja más corto el más largo. */
function repartir(words, k) {
  if (k === 1) return { lines: [words.length], letters: ancho(words) };
  let mejor = null;
  for (let n = 1; n <= words.length - k + 1; n++) {
    const resto = repartir(words.slice(n), k - 1), letters = Math.max(ancho(words.slice(0, n)), resto.letters);
    if (!mejor || letters < mejor.letters) mejor = { lines: [n, ...resto.lines], letters };
  }
  return mejor;
}

/**
 * En cuántos renglones se ve más grande un mensaje. Nunca parte una palabra.
 * @param {string[]} words  @param {{ width: number, height: number }} hueco sitio que hay, en píxeles
 * @returns {{ lines: number[], letters: number }} palabras de cada renglón y letras del más largo (con sus espacios)
 */
export function messageLines(words, { width, height }) {
  let mejor = null;
  for (let k = 1; k <= words.length; k++) {
    const r = repartir(words, k), lado = Math.min(width / r.letters, height / k, 96);
    if (!mejor || lado > mejor.lado * 1.04) mejor = { ...r, lado };
  }
  return { lines: mejor.lines, letters: mejor.letters };
}
