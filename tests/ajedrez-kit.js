// Utilidades de los tests del ajedrez (tests/unit/ajedrez-*.test.js).
//
//   at(fen)                  la posición, comprobando que vale          go(moves, fen?)   una partida desde «e2e4 e7e5 …»
//   deepFreeze(x)            para ver que nadie modifica lo que recibe   pick(rnd, list)
//   randomGame(seed, { max, start, each })     una partida al azar hasta el final (o `max` jugadas); each(antes, jugada, después) en cada una
import assert from 'node:assert/strict';
import { createRng } from '../server/lib/rng.js';
import { newGame, play } from '../shared/clasicos/ajedrez/partida.js';
import { legalMoves, parseFen } from '../shared/clasicos/ajedrez/reglas.js';

export const deepFreeze = (x) => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(deepFreeze); } return x; };
export const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
export function at(fen) {
  const { pos, problem } = parseFen(fen);
  assert.equal(problem, null, fen);
  return deepFreeze(pos);
}
export function go(moves, start = null) {
  let game = deepFreeze(newGame({ start }));
  for (const text of moves.split(' ').filter(Boolean)) {
    const { game: next, error } = play(game, { from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null });
    assert.equal(error, null, `${text} en ${moves}`);
    game = deepFreeze(next);
  }
  return game;
}
export function randomGame(seed, { max = Infinity, start = null, each = () => {} } = {}) {
  const rnd = createRng(seed);
  let game = newGame({ start });
  for (let n = 0; !game.end && n < max; n++) {
    const { game: next, move, error } = play(game, pick(rnd, legalMoves(game.pos)));
    assert.equal(error, null);
    each(game, move, next);
    game = next;
  }
  return game;
}
