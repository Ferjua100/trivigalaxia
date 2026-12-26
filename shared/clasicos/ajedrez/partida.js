// Clásicos · AJEDREZ: la partida, de la primera jugada al final. El tablero y cómo se mueve cada pieza están en ./reglas.js.
//
// Funciones PURAS, como las de reglas.js: no modifican lo que reciben, y no saben de relojes ni de quién es cada cual, solo de blancas ('w') y negras ('b').
// Una partida sale entera de su lista de jugadas: replay(moves) da siempre lo mismo. Basta con guardar o mandar eso.
//
//   newGame({ start })                        la inicial, o la de un FEN
//   play(game, { from, to, promo })           → { game, move, error }. Lo que llega de fuera entra por aquí
//   resign · agree · flag · leave             rendirse, tablas de acuerdo, se acaba el tiempo e irse
//   replay(moves, { start, plies }) · undo    rehacerla entera o hasta una jugada, y volver atrás
//   movesOf · timesSeen · captured            las jugadas sueltas, cuántas veces ha salido esta posición y las piezas comidas
//
// La partida (`game`), que cabe en un JSON:
//   { start, pos, moves, keys, taken: { w, b }, end }
//   start   el FEN del que se partió, o null si es la inicial      pos     la posición de ahora
//   moves   todas seguidas: 'e2e4e7e5…', y si se corona, la pieza en mayúscula: 'a7a8Q'
//   keys    las posiciones que aún se pueden repetir: desde la última vez que se comió o se movió un peón, y la de ahora al final
//   taken   lo que ha comido cada color, en orden, con la letra del tablero: { w: 'pn', b: 'P' }
//   end     null | { winner: 'w'|'b'|null, reason }
//   reason  'mate' · 'resign' · 'time' · 'left'      y en tablas: 'stalemate' ahogado · 'repetition' tercera vez · 'fifty' 50 jugadas sin comer ni mover peón ·
//           'material' nadie puede dar mate · 'agreed' de acuerdo
//           'timeMaterial' · 'resignMaterial' · 'leftMaterial'      se acabó el tiempo, se rindió o se fue, pero el rival no podía dar mate de ninguna manera
import { PROMOTIONS, applyMove, canMate, findMove, hasMoves, inCheck, legalFrom, material, other, parseFen, repetitionKey, startPosition } from './reglas.js';

/** A la tercera, tablas; y a las 50 jugadas de cada lado sin comer ni mover peón. Las dos solas, sin pedirlas. */
export const REPEAT = 3, QUIET_MOVES = 50;

/** ¿Acaba aquí? El mate va antes que todo lo demás, también en la jugada 50. */
function endOf(pos, keys) {
  if (!hasMoves(pos)) return inCheck(pos) ? { winner: other(pos.turn), reason: 'mate' } : { winner: null, reason: 'stalemate' };
  if (!canMate(pos, 'w') && !canMate(pos, 'b')) return { winner: null, reason: 'material' };
  if (seen(keys) >= REPEAT) return { winner: null, reason: 'repetition' };
  return pos.half >= QUIET_MOVES * 2 ? { winner: null, reason: 'fifty' } : null;
}
const seen = (keys) => keys.reduce((n, key) => n + (key === keys.at(-1) ? 1 : 0), 0);
/** Cuántas veces ha salido la posición de ahora. Con dos, a la próxima son tablas. */
export const timesSeen = (game) => seen(game.keys);

/**
 * Una partida nueva.
 * @param {{ start?: string|null }} [how]  un FEN. Lanza si no vale: es para posiciones preparadas, no para lo que escribe cualquiera (eso, antes, por parseFen)
 */
export function newGame({ start = null } = {}) {
  const { pos, problem } = start === null ? { pos: startPosition() } : parseFen(start);
  if (!pos) throw new TypeError(`FEN: ${problem}`);
  const keys = [repetitionKey(pos)];
  return { start, pos, moves: '', keys, taken: { w: '', b: '' }, end: endOf(pos, keys) };
}
/**
 * Hace una jugada de quien tiene el turno. Si no vale, `game` es la misma y `error` dice por qué: 'over' ya ha acabado · 'promo' falta elegir en qué se
 * convierte el peón · 'illegal' todo lo demás. Para explicárselo a quien juega, whyNot() de ./porque.js.
 * @returns {{ game: object, move: object|null, error: string|null }}
 */
export function play(game, wanted) {
  const no = (error) => ({ game, move: null, error });
  if (game.end) return no('over');
  const move = findMove(game.pos, wanted);
  if (!move) return no((wanted?.promo ?? null) === null && legalFrom(game.pos, wanted?.from).some((one) => one.to === wanted.to) ? 'promo' : 'illegal');
  const pos = applyMove(game.pos, move), { turn } = game.pos, keys = [...(pos.half ? game.keys : []), repetitionKey(pos)];
  return {
    game: {
      start: game.start, pos, moves: game.moves + move.from + move.to + (move.promo?.toUpperCase() ?? ''), keys,
      taken: move.take ? { ...game.taken, [turn]: game.taken[turn] + move.take } : game.taken, end: endOf(pos, keys),
    },
    move, error: null,
  };
}
const finish = (game, winner, reason) => (game.end ? game : { ...game, end: { winner, reason } });
/** `color` deja de jugar: gana el rival, salvo que con las piezas que le quedan no se pueda dar mate de ninguna manera. Entonces, tablas. */
const lose = (game, color, reason) => (canMate(game.pos, other(color)) ? finish(game, other(color), reason) : finish(game, null, `${reason}Material`));
/** `color` se rinde (Leyes de la FIDE de 2023, 5.1.2: con la misma salvedad que al acabarse el tiempo). */
export const resign = (game, color) => lose(game, color, 'resign');
/** `color` se va a mitad. */
export const leave = (game, color) => lose(game, color, 'left');
/** Tablas de acuerdo. Que las dos partes han dicho que sí lo mira quien llama. */
export const agree = (game) => finish(game, null, 'agreed');
/** A `color` se le acaba el tiempo. */
export const flag = (game, color) => lose(game, color, 'time');

const ONE = /[a-h][1-8][a-h][1-8][QRBN]?/g;
/** La lista de jugadas, una a una: [{ from, to, promo }]. */
export const movesOf = (moves) => (moves.match(ONE) ?? []).map((m) => ({ from: m.slice(0, 2), to: m.slice(2, 4), promo: m[4]?.toLowerCase() ?? null }));
/**
 * Rehace una partida. Las que no acaban en el tablero (rendirse, el tiempo…) salen sin acabar: eso no está en la lista.
 * @param {string} moves  como en `game.moves`
 * @param {{ start?: string|null, plies?: number }} [how]  plies: solo las primeras
 * @returns {object} la partida. Lanza si hay algo que no es una jugada legal
 */
export function replay(moves, { start = null, plies = Infinity } = {}) {
  const list = movesOf(moves);
  if (list.reduce((n, { promo }) => n + (promo ? 5 : 4), 0) !== moves.length) throw new TypeError('la lista de jugadas no está bien escrita');
  let game = newGame({ start });
  for (const wanted of list.slice(0, plies)) {
    const { game: next, error } = play(game, wanted);
    if (error) throw new TypeError(`${wanted.from}${wanted.to} no vale aquí (${error})`);
    game = next;
  }
  return game;
}
/** La partida sin las últimas `plies` jugadas (de una en una, no por parejas). */
export const undo = (game, plies = 1) => replay(game.moves, { start: game.start, plies: Math.max(0, movesOf(game.moves).length - plies) });

const ORDER = [...PROMOTIONS, 'p'], bySize = (a, b) => ORDER.indexOf(a.toLowerCase()) - ORDER.indexOf(b.toLowerCase());
/**
 * Lo que ha comido cada color, de más a menos, y quién va por delante contando los puntos del tablero.
 * @returns {{ w: string[], b: string[], lead: number }}  lead: puntos de más de las blancas; negativo, de las negras. Una coronación también cuenta
 */
export function captured({ pos, taken }) {
  const { w, b } = material(pos);
  return { w: [...taken.w].sort(bySize), b: [...taken.b].sort(bySize), lead: w - b };
}
