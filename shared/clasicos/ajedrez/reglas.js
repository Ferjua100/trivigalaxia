// Clásicos · AJEDREZ: el tablero y cómo se mueve cada pieza. Una posición suelta; la partida entera (repetición, 50 jugadas, reloj…) está en ./partida.js.
//
// Funciones PURAS: ni DOM, ni reloj, ni azar, ni un solo import. Nada de lo que reciben se modifica. Lo usan el servidor, que manda, y las pantallas.
//
//   startPosition · parseFen · toFen                 posiciones
//   legalMoves · legalFrom · findMove · hasMoves     lo que se puede jugar
//   applyMove                                        la posición de después. Solo con una jugada de las de arriba: comprobar lo que llega de fuera es de findMove
//   inCheck · checkers · attackersOf                 jaques, y quién ataca una casilla
//   canMate · repetitionKey · material               para las tablas y para contar piezas
//   pieceAt · colorOf · indexOf · other · SQUARES    casillas y piezas
//
// La posición (`pos`), que cabe en un JSON:
//   { board, turn, castle, ep, half, full }
//   board    64 letras, de a8 a h1 por filas, como se ve con las blancas abajo: 'P N B R Q K' blancas, en minúscula las negras, '.' vacía
//   turn     'w' | 'b'          castle   lo que aún se conserva, 'KQkq' como en FEN; '' nada
//   ep       la casilla por la que ha pasado un peón que acaba de avanzar dos, o null      half   jugadas de cada lado, sumadas, sin comer ni mover peón      full   número de jugada
// Una jugada:
//   { from, to, piece, take, promo, castle, ep }     from y to: 'e2' · piece y take (lo comido, o null): la letra del tablero · promo: 'q'|'r'|'b'|'n'|null
//                                                    castle: 'K' corto | 'Q' largo | null · ep: true si come al paso (lo comido no está en `to`)

export const FILES = 'abcdefgh';
/** Las 64 casillas, en el orden de `board`. */
export const SQUARES = Object.freeze(Array.from({ length: 64 }, (_, i) => FILES[i % 8] + (8 - (i >> 3))));
export const PROMOTIONS = Object.freeze(['q', 'r', 'b', 'n']);
/** Lo que vale cada pieza al contar. El rey no se cuenta. */
export const VALUES = Object.freeze({ q: 9, r: 5, b: 3, n: 3, p: 1 });
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const INDEX = new Map(SQUARES.map((name, i) => [name, i]));
/** Su sitio en `board`, o -1 si eso no es una casilla. */
export const indexOf = (square) => INDEX.get(square) ?? -1;
export const other = (color) => (color === 'w' ? 'b' : 'w');
/** De quién es: 'w', 'b' o null si no hay nada. */
export const colorOf = (piece) => (piece === '.' || !piece ? null : piece < 'a' ? 'w' : 'b');
/** Lo que hay en una casilla ('.' si nada), o null si la casilla no existe. */
export const pieceAt = (pos, square) => pos.board[indexOf(square)] ?? null;

// ═════════════════════════ Hacia dónde va cada pieza ═════════════════════════
const STRAIGHT = [[0, -1], [0, 1], [-1, 0], [1, 0]], DIAGONAL = [[-1, -1], [1, -1], [-1, 1], [1, 1]], ALL = [...STRAIGHT, ...DIAGONAL];
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const step = (i, [dx, dy]) => { const x = (i % 8) + dx, y = (i >> 3) + dy; return x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1; };
const each = (fn) => SQUARES.map((_, i) => fn(i));
const ray = (i, dir) => { const list = []; for (let to = step(i, dir); to >= 0; to = step(to, dir)) list.push(to); return list; };
const KNIGHT = each((i) => JUMPS.map((d) => step(i, d)).filter((to) => to >= 0)), KING = each((i) => ALL.map((d) => step(i, d)).filter((to) => to >= 0));
const ROOK = each((i) => STRAIGHT.map((d) => ray(i, d))), BISHOP = each((i) => DIAGONAL.map((d) => ray(i, d))), QUEEN = each((i) => [...ROOK[i], ...BISHOP[i]]);
/** Las casillas vecinas en diagonal hacia arriba (hacia la 8.ª) y hacia abajo: por donde comen los peones. */
const UP = each((i) => [[-1, -1], [1, -1]].map((d) => step(i, d)).filter((to) => to >= 0)), DOWN = each((i) => [[-1, 1], [1, 1]].map((d) => step(i, d)).filter((to) => to >= 0));
const SLIDES = { r: ROOK, b: BISHOP, q: QUEEN };

/** Quién de `color` ataca la casilla `i`. Con `first`, basta con el primero. `b`: una lista de letras o el propio `board`. */
function attackers(b, i, color, first = false) {
  const white = color === 'w', list = [], [P, N, B, R, Q, K] = white ? 'PNBRQK' : 'pnbrqk';
  for (const from of white ? DOWN[i] : UP[i]) if (b[from] === P) { list.push(from); if (first) return list; }
  for (const from of KNIGHT[i]) if (b[from] === N) { list.push(from); if (first) return list; }
  for (const from of KING[i]) if (b[from] === K) { list.push(from); if (first) return list; }
  for (const [lines, one] of [[ROOK[i], R], [BISHOP[i], B]]) {
    for (const line of lines) {
      for (const from of line) {
        const c = b[from];
        if (c === '.') continue;
        if (c === one || c === Q) { list.push(from); if (first) return list; }
        break;
      }
    }
  }
  return list;
}
const attacked = (b, i, color) => attackers(b, i, color, true).length > 0;
const kingOf = (b, color) => b.indexOf(color === 'w' ? 'K' : 'k');

/** Las casillas desde las que `color` ataca esa. Cuenta también las piezas clavadas, como al mirar si un rey puede ir ahí. */
export const attackersOf = (pos, square, color) => attackers(pos.board, indexOf(square), color).map((i) => SQUARES[i]);
/** Las piezas que están dando jaque a quien le toca. */
export const checkers = (pos) => { const king = kingOf(pos.board, pos.turn); return king < 0 ? [] : attackers(pos.board, king, other(pos.turn)).map((i) => SQUARES[i]); };
export const inCheck = (pos) => { const king = kingOf(pos.board, pos.turn); return king >= 0 && attacked(pos.board, king, other(pos.turn)); };

// ═════════════════════════ Jugadas legales ═════════════════════════
const E1 = indexOf('e1'), E8 = indexOf('e8');
/** El único sitio donde se dice qué es legal. `only`: solo las de esa casilla · `one`: con la primera basta. */
function scan({ board, turn, castle, ep }, only = -1, one = false) {
  const b = [...board], white = turn === 'w', rival = other(turn), list = [], king = kingOf(b, turn), epAt = ep === null ? -1 : indexOf(ep);
  /** La apunta si, hecha, el rey no queda en jaque. `eaten`: dónde está lo que come, que al paso no es `to`. */
  const add = (from, to, { promotes = false, side = null, eaten = to } = {}) => {
    const piece = b[from], take = b[eaten];
    b[eaten] = '.'; b[from] = '.'; b[to] = piece;
    const safe = king < 0 || !attacked(b, from === king ? to : king, rival);
    b[to] = '.'; b[eaten] = take; b[from] = piece;
    if (safe) for (const promo of promotes ? PROMOTIONS : [null]) list.push({ from: SQUARES[from], to: SQUARES[to], piece, take: take === '.' ? null : take, promo, castle: side, ep: eaten !== to });
  };
  const mine = (c) => c !== '.' && (c < 'a') === white;
  for (let from = only < 0 ? 0 : only; from < (only < 0 ? 64 : only + 1); from++) {
    if (!mine(b[from])) continue;
    const kind = b[from].toLowerCase();
    if (kind === 'p') {
      const ahead = from + (white ? -8 : 8), row = from >> 3, promotes = row === (white ? 1 : 6);
      if (b[ahead] === '.') {
        add(from, ahead, { promotes });
        const two = ahead + (white ? -8 : 8);
        if (row === (white ? 6 : 1) && b[two] === '.') add(from, two);
      }
      for (const to of white ? UP[from] : DOWN[from]) {
        if (b[to] !== '.') { if (!mine(b[to])) add(from, to, { promotes }); } else if (to === epAt) add(from, to, { eaten: to + (white ? 8 : -8) });
      }
    } else if (SLIDES[kind]) {
      for (const line of SLIDES[kind][from]) for (const to of line) { if (!mine(b[to])) add(from, to); if (b[to] !== '.') break; }
    } else {
      for (const to of (kind === 'n' ? KNIGHT : KING)[from]) if (!mine(b[to])) add(from, to);
      if (kind === 'k') for (const side of 'KQ') if (castle.includes(white ? side : side.toLowerCase()) && !castleProblem(b, turn, side)) add(from, from + (side === 'K' ? 2 : -2), { side });
    }
    if (one && list.length) break;
  }
  return list;
}
/**
 * Con el rey y la torre sin haberse movido, ¿qué impide enrocar? null: nada (falta mirar que el rey no llegue a un jaque, que es de todas las jugadas).
 * @returns {null|'between'|'check'|'through'}  hay piezas en medio · está en jaque · pasaría por un jaque
 */
export function castleProblem(b, color, side) {
  const king = color === 'w' ? E1 : E8, rival = other(color);
  if ((side === 'K' ? [1, 2] : [-1, -2, -3]).some((d) => b[king + d] !== '.')) return 'between';
  if (attacked(b, king, rival)) return 'check';
  return attacked(b, king + (side === 'K' ? 1 : -1), rival) ? 'through' : null;
}

/** Todas las jugadas legales de quien tiene el turno. */
export const legalMoves = (pos) => scan(pos);
/** Las de una casilla: [] si está vacía, es del rival o no existe. */
export const legalFrom = (pos, square) => { const i = indexOf(square); return i < 0 ? [] : scan(pos, i); };
/** ¿Puede mover algo? Si no, es mate o ahogado. */
export const hasMoves = (pos) => scan(pos, -1, true).length > 0;
/**
 * La jugada legal que coincide, o null. Vale cualquier cosa que llegue de fuera. Una coronación sin `promo` no coincide: hay que elegir pieza.
 * @param {{ from: string, to: string, promo?: string|null }} wanted
 */
export function findMove(pos, wanted) {
  const { from, to, promo = null } = wanted ?? {};
  return legalFrom(pos, from).find((move) => move.to === to && move.promo === promo) ?? null;
}

/** Al mover desde estas casillas, o comer en ellas, se pierde ese enroque. */
const RIGHTS = { e1: 'KQ', h1: 'K', a1: 'Q', e8: 'kq', h8: 'k', a8: 'q' };
/** La posición de después de una jugada LEGAL (de legalMoves, legalFrom o findMove). */
export function applyMove(pos, { from, to, piece, take, promo, castle: side, ep }) {
  const b = [...pos.board], white = pos.turn === 'w', a = indexOf(from), z = indexOf(to), pawn = piece === 'P' || piece === 'p';
  b[a] = '.';
  b[z] = promo ? (white ? promo.toUpperCase() : promo) : piece;
  if (ep) b[z + (white ? 8 : -8)] = '.';
  if (side) { const [corner, next] = side === 'K' ? [z + 1, z - 1] : [z - 2, z + 1]; b[next] = b[corner]; b[corner] = '.'; }
  const lost = (RIGHTS[from] ?? '') + (RIGHTS[to] ?? '');
  return {
    board: b.join(''), turn: other(pos.turn), castle: lost && pos.castle ? [...pos.castle].filter((c) => !lost.includes(c)).join('') : pos.castle,
    ep: pawn && Math.abs(a - z) === 16 ? SQUARES[(a + z) / 2] : null, half: pawn || take ? 0 : pos.half + 1, full: pos.full + (white ? 0 : 1),
  };
}

// ═════════════════════════ Para las tablas ═════════════════════════
/**
 * ¿Podría `color` llegar a dar mate, con la ayuda que haga falta del rival? Se mira por las piezas que quedan, no por si es fácil. Sirve para dos cosas:
 * si ninguno puede, son tablas; y si a alguien se le acaba el tiempo y el otro no puede, también.
 * Lo que no ve: una posición cerrada con peones en la que nadie puede pasar. Ahí acaban la repetición o las 50 jugadas.
 */
export function canMate({ board }, color) {
  const mine = [], theirs = [], shades = new Set();
  for (let i = 0; i < 64; i++) {
    const c = board[i], kind = c.toLowerCase();
    if (c === '.' || kind === 'k') continue;
    (colorOf(c) === color ? mine : theirs).push(kind);
    if (kind === 'b') shades.add((i + (i >> 3)) % 2);
  }
  if (!mine.length) return false;
  if (mine.some((kind) => 'pqr'.includes(kind))) return true;
  if (mine.includes('n')) return mine.length > 1 || theirs.some((kind) => kind !== 'q');            // un caballo solo necesita que una pieza del rival le tape la salida a su rey; la dama, en vez de tapar, lo salva
  return shades.size > 1 || theirs.some((kind) => kind === 'p' || kind === 'n');                      // solo alfiles, todos por el mismo color
}
/** Dos posiciones son la misma si coinciden las piezas, el turno, los enroques que quedan y si de verdad se puede comer al paso. */
export function repetitionKey(pos) {
  const { ep, turn, castle } = pos, near = ep === null ? [] : (turn === 'w' ? DOWN : UP)[indexOf(ep)];
  const real = near.some((from) => pos.board[from] === (turn === 'w' ? 'P' : 'p') && scan(pos, from).some((move) => move.ep));
  return `${rows(pos.board)} ${turn} ${castle || '-'} ${real ? ep : '-'}`;
}
/** Los puntos que hay en el tablero: { w, b }. */
export function material({ board }) {
  const sum = { w: 0, b: 0 };
  for (const c of board) if (c !== '.') sum[colorOf(c)] += VALUES[c.toLowerCase()] ?? 0;
  return sum;
}

// ═════════════════════════ FEN ═════════════════════════
const rows = (board) => board.match(/.{8}/g).join('/').replace(/\.+/g, (gap) => gap.length);
export const toFen = ({ board, turn, castle, ep, half, full }) => `${rows(board)} ${turn} ${castle || '-'} ${ep ?? '-'} ${half} ${full}`;

const HOME = { K: ['e1', 'K', 'h1', 'R'], Q: ['e1', 'K', 'a1', 'R'], k: ['e8', 'k', 'h8', 'r'], q: ['e8', 'k', 'a8', 'r'] };
/**
 * Lee una posición y comprueba que se puede jugar desde ella. Los contadores del final pueden faltar.
 * @param {{ kings?: boolean }} [how]  kings: false, para las lecciones: puede faltar un rey, o los dos. En una partida, nunca
 * @returns {{ pos: object|null, problem: string|null }}  `problem`, para quien prepara posiciones, no para quien juega
 */
export function parseFen(text, { kings = true } = {}) {
  const bad = (problem) => ({ pos: null, problem });
  if (typeof text !== 'string' || text.length > 100) return bad('No es un FEN.');
  const parts = text.trim().split(/ +/);
  if (parts.length !== 4 && parts.length !== 6) return bad('Un FEN tiene seis partes.');
  const [placed, turn, rights, ep, half = '0', full = '1'] = parts;
  if (!/^([1-8PNBRQKpnbrqk]{1,8}\/){7}[1-8PNBRQKpnbrqk]{1,8}$/.test(placed) || /\d\d/.test(placed)) return bad('El tablero no está bien escrito.');
  const lines = placed.split('/').map((line) => line.replace(/\d/g, (n) => '.'.repeat(n)));
  if (lines.some((line) => line.length !== 8)) return bad('Hay una fila que no tiene ocho casillas.');
  if (turn !== 'w' && turn !== 'b') return bad('El turno es w o b.');
  if (!/^(-|K?Q?k?q?)$/.test(rights) || !rights) return bad('Los enroques no están bien escritos.');
  if (!/^\d{1,3}$/.test(half) || !/^\d{1,4}$/.test(full) || full < 1) return bad('Los contadores no valen.');
  const pos = { board: lines.join(''), turn, castle: rights === '-' ? '' : rights, ep: ep === '-' ? null : ep, half: Number(half), full: Number(full) };
  const count = (c) => pos.board.split(c).length - 1;
  if (count('K') > 1 || count('k') > 1 || (kings && !(count('K') && count('k')))) return bad('Tiene que haber un rey de cada color.');
  if (/[Pp]/.test(lines[0] + lines[7])) return bad('No puede haber peones en la primera fila ni en la última.');
  for (const side of ['PNBRQK', 'pnbrqk']) {
    const [p, n, b, r, q] = [...side].map(count);
    if (p + Math.max(0, n - 2) + Math.max(0, b - 2) + Math.max(0, r - 2) + Math.max(0, q - 1) > 8) return bad('Hay más piezas de las que puede haber.');
  }
  if ([...pos.castle].some((c) => { const [k, king, r, rook] = HOME[c]; return pieceAt(pos, k) !== king || pieceAt(pos, r) !== rook; })) return bad('Para poder enrocar, el rey y la torre tienen que estar en su sitio.');
  if (pos.ep !== null) {
    const i = indexOf(pos.ep), white = turn === 'w', pawn = i + (white ? 8 : -8);
    if (i < 0 || i >> 3 !== (white ? 2 : 5) || pos.board[i] !== '.' || pos.board[i + (white ? -8 : 8)] !== '.' || pos.board[pawn] !== (white ? 'p' : 'P')) return bad('La casilla de comer al paso no vale.');
  }
  if (inCheck({ ...pos, turn: other(turn) })) return bad('Quien acaba de mover no puede tener el rey en jaque.');
  return { pos, problem: null };
}
export const startPosition = () => parseFen(START_FEN).pos;
