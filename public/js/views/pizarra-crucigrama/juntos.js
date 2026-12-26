// TriviGalaxia — UN CRUCIGRAMA PARA TODA LA CLASE · lo que se piensa sin pantalla (docs/DEBERES.md §13.7).
//
// El servidor manda el tablero CON sus soluciones, porque solo lo pide su docente. Aquí se dice si una palabra está bien, se enseña una letra o la
// palabra, y se arma el `board` que entiende el tablero de siempre (ui/cruci-board.js). NO GUARDA NADA: al salir, se olvida.
//
//   solvedBoard(tablero)      ya hecho, para «Así queda»
//   together(tablero)         → { view(), word(fila, letras), letter(fila), show(fila), other(fila), hasOther(fila), left, done }

const row = (r, i, cells, more) => ({ i, start: r.start, len: r.key.length, clue: r.clue, image: r.image ?? null, cells, done: false, by: null, tries: 0, removed: [], ...more });
const shape = ({ cols, col, sheets }) => ({ cols, col: col ?? null, ...(sheets && { sheets }) });

export const solvedBoard = (board) => ({ ...shape(board), rows: board.rows.map((r, i) => row(r, i, [...r.key], { word: r.word, done: true, by: 'me' })), secret: null, done: true });

export function together(board) {
  const state = board.rows.map((r) => ({ cells: Array(r.key.length).fill(null), by: null, other: false }));
  const done = () => state.every((one) => one.by);
  const view = () => {
    const rows = board.rows.map((r, i) => { const { cells, by, other } = state[i]; return row({ ...r, clue: other ? r.other : r.clue, image: other ? null : r.image }, i, [...cells], by ? { done: true, by, word: r.word, fact: r.fact ?? null } : {}); });
    const letters = board.secret ? board.rows.map((r, i) => state[i].cells[r.at] ?? null) : null;
    return { ...shape(board), rows, done: done(), secret: letters && { len: rows.length, letters, known: done(), guessed: false, by: null, triesLeft: 0, hidden: letters.filter((l) => !l).length, word: done() ? board.secret : null, phrase: null } };
  };
  const solve = (i, by) => { state[i] = { ...state[i], cells: [...board.rows[i].key], by }; };
  const tell = (outcome) => ({ board: view(), outcome });
  return {
    view,
    get left() { return state.filter((one) => !one.by).length; },
    get done() { return done(); },
    /** Lo que se ha escrito en una fila. Si no es, las letras que están en su sitio se quedan puestas. */
    word(i, letters) {
      const { key } = board.rows[i];
      if (state[i].by) return tell({ type: 'word', row: i, status: 'right' });
      if (letters === key) { solve(i, 'me'); return tell({ type: 'word', row: i, status: 'right' }); }
      state[i].cells = state[i].cells.map((had, c) => had ?? (letters[c] === key[c] ? key[c] : null));
      return tell({ type: 'word', row: i, status: 'wrong' });
    },
    /** Una letra más de esa fila, de izquierda a derecha. Con la última, la palabra queda hecha. */
    letter(i) {
      const { key } = board.rows[i], cell = state[i].cells.indexOf(null);
      if (state[i].by || cell < 0) return tell(null);
      state[i].cells[cell] = key[cell];
      if (!state[i].cells.includes(null)) solve(i, 'lumi');
      return tell({ type: 'letter', row: i });
    },
    show(i) { if (!state[i].by) solve(i, 'lumi'); return tell({ type: 'shown', row: i }); },
    hasOther: (i) => Boolean(board.rows[i].other),
    /** Cambia la pista por la otra que tiene esa palabra, y al revés. */
    other(i) { if (board.rows[i].other) state[i].other = !state[i].other; return tell(null); },
  };
}
