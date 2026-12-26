// Clásicos · AJEDREZ: lecciones y retos (docs/AJEDREZ.md §13). Qué vale en cada paso y, si no vale, por qué. Funciones PURAS: las usan las pantallas,
// para ir diciéndolo, y el servidor, para comprobar que de verdad se ha resuelto antes de dar el premio. Las posiciones y los textos están en content/ajedrez/.
//
//   openStep(step)                     → state      el tablero, como empieza (con la jugada del rival ya hecha, si la hay)
//   tryStep(step, state, answer)       → { status, state, why, end }     answer: { from, to, promo } o, en una pregunta, el número de la opción
//   solves(step, answers)              → ¿lo resuelve esa lista de respuestas, de principio a fin?
//   hintsOf(step, state)               → { from, to } | null      la pista: primero se señala la pieza y luego la casilla. Con estrellas, null si ya no
//                                                                    se llega en las jugadas que quedan: toca empezar el paso otra vez
//
//   status   'done' resuelto · 'go' va bien y sigue · 'no' eso no se puede jugar: la pieza vuelve · 'again' se puede, pero no es: se ve y se vuelve a empezar
//   why      { code, text, squares } en 'no' y 'again'; si no, null            end   en 'again' y 'done': la posición a la que se ha llegado, para verla
//   state    { pos, left: [casillas], used: jugadas }
//
// Un paso (step): { id, kind, fen, title, text, … }. En las lecciones pueden faltar los reyes. Un reto es un paso, y ya está.
//   kind 'stars'   left: { stars: [casillas], max }     cogerlas todas, en `max` jugadas como mucho. Solo se mueve un color; con only: 'R', solo esa pieza
//        'move'    valen: ['e1g1', 'a7a8q']             una de esas jugadas
//        'check'   dar jaque     'mate'   dar jaque mate: valen todas las que lo den     'take'   comer algo sin que te puedan comer ahí
//        'safe'    una jugada tras la que no te puedan comer nada
//        'quiz'    options: [textos], right: n          una pregunta, sin mover. marks: [casillas] que señalar en el tablero
//   before: 'd7d5'  lo que juega el rival antes, a la vista     oops: { 'g2g6': texto }  para una jugada en concreto     else: texto si se hace otra cosa que vale pero no es
import { applyMove, attackersOf, findMove, hasMoves, inCheck, legalFrom, legalMoves, other, parseFen, checkers, SQUARES } from './reglas.js';
import { THE } from './notacion.js';
import { whyNot } from './porque.js';

export const STEP_KINDS = Object.freeze(['stars', 'move', 'check', 'mate', 'take', 'safe', 'quiz']);
const nameOf = ({ from, to, promo }) => from + to + (promo ?? '');
const no = (code, text, squares = []) => ({ code, text, squares });

export function openStep(step) {
  const { pos, problem } = parseFen(step.fen, { kings: false });
  if (!pos) throw new TypeError(`${step.id}: ${problem}`);
  let at = pos;
  if (step.before) {
    const move = findMove(pos, { from: step.before.slice(0, 2), to: step.before.slice(2, 4) });
    if (!move) throw new TypeError(`${step.id}: «before» no es una jugada`);
    at = applyMove(pos, move);
  }
  return { pos: at, left: [...(step.stars ?? [])], used: 0 };
}

export const isMate = (pos) => inCheck(pos) && !hasMoves(pos);
export const isStalemate = (pos) => !inCheck(pos) && !hasMoves(pos);
/** Con qué jugadas se puede comer en esa casilla. */
const eaters = (pos, square) => legalMoves(pos).filter((move) => move.to === square && move.take);

/** La posición de después no es mate: qué le falta, de lo más claro a lo menos. */
function notMate(next) {
  if (!inCheck(next)) return isStalemate(next) ? no('stalemate', 'No está en jaque y no puede mover: eso es ahogado, y son tablas.') : no('quiet', 'El rey no está en jaque.');
  const king = SQUARES[next.board.indexOf(next.turn === 'w' ? 'K' : 'k')], ways = legalFrom(next, king), by = checkers(next);
  if (ways.length) { const eats = ways.find((move) => by.includes(move.to)); return eats ? no('kingEats', 'El rey se la puede comer: nadie la protege.', [eats.to]) : no('runs', 'Es jaque, pero el rey se escapa por aquí.', ways.map((move) => move.to)); }
  const eaten = by.flatMap((square) => eaters(next, square));
  return eaten.length ? no('eaten', 'Es jaque, pero se la pueden comer.', [...new Set(eaten.map((move) => move.from))]) : no('covers', 'Es jaque, pero lo pueden tapar.', [...new Set(legalMoves(next).map((move) => move.to))]);
}
/** ¿Cumple el paso esta jugada legal? null si sí; si no, por qué. */
function wrong(step, pos, move, next) {
  switch (step.kind) {
    case 'mate': return isMate(next) ? null : notMate(next);
    case 'check': return inCheck(next) ? null : no('quiet', step.else ?? 'El rey no está en jaque.');
    case 'move': return step.valen.includes(nameOf(move)) ? null : no('other', step.else ?? 'Se puede, pero no es la que buscamos.');
    case 'take': {
      if (!move.take) return no('noTake', 'Esa jugada no come nada.');
      const eat = eaters(next, move.to);
      return eat.length ? no('guarded', 'Ahí te la comen: esa pieza está protegida.', [...new Set(eat.map((one) => one.from))]) : null;
    }
    case 'safe': {
      const eat = legalMoves(next).filter((one) => one.take);
      return eat.length ? no('hangs', 'Ahí te la pueden comer.', [...new Set(eat.map((one) => one.from))]) : null;
    }
    default: throw new TypeError(`${step.id}: ¿${step.kind}?`);
  }
}

export function tryStep(step, state, answer) {
  if (step.kind === 'quiz') return answer === step.right ? { status: 'done', state, why: null, end: state.pos } : { status: 'again', state, why: no('quiz', step.else ?? 'Míralo otra vez.', []), end: state.pos };
  const { pos } = state, move = findMove(pos, answer);
  if (!move) return { status: 'no', state, why: whyNot(pos, answer ?? {}) ?? no('empty', 'Elige una pieza y una casilla.'), end: null };
  if (step.only && move.piece !== step.only) return { status: 'no', state, why: no('only', `Aquí mueve solo ${THE[step.only.toLowerCase()]}.`, []), end: null };
  const next = applyMove(pos, move);
  if (step.kind !== 'stars') {
    const why = wrong(step, pos, move, next), oops = step.oops?.[nameOf(move)];
    return why ? { status: 'again', state, why: oops ? { ...why, text: oops } : why, end: next } : { status: 'done', state, why: null, end: next };
  }
  const left = state.left.filter((square) => square !== move.to), used = state.used + 1;
  if (!left.length) return { status: 'done', state: { pos: next, left, used }, why: null, end: next };
  if (step.max && used >= step.max) return { status: 'again', state, why: no('long', `Se puede en ${step.max === 1 ? 'una jugada' : `${step.max} jugadas`}. ¡Otra vez!`, left), end: next };
  return { status: 'go', state: { pos: { ...next, turn: pos.turn, ep: null }, left, used }, why: null, end: null };      // sigue moviendo el mismo color
}

/** Para el servidor: `answers`, las que llevan al final. Lo que llegue de fuera no puede romperlo. */
export function solves(step, answers) {
  if (!Array.isArray(answers) || !answers.length || answers.length > (step.kind === 'stars' ? step.max : 1)) return false;
  let state = openStep(step), status = 'go';
  for (const answer of answers) {
    if (status !== 'go') return false;
    ({ status, state } = tryStep(step, state, answer));
  }
  return status === 'done';
}

/** Una jugada que lleva al final por el camino más corto, desde donde se esté y con las jugadas que queden. En una pregunta, null. */
export function hintsOf(step, state) {
  if (step.kind === 'quiz') return null;
  if (step.kind !== 'stars') { const move = legalMoves(state.pos).find((one) => tryStep(step, state, one).status === 'done'); return move ? { from: move.from, to: move.to } : null; }
  const seen = new Set(), key = (s) => `${s.pos.board}${s.left}`;
  let edge = [{ s: state, first: null }];
  while (edge.length) {
    const next = [];
    for (const { s, first } of edge) {
      for (const move of legalMoves(s.pos)) {
        const out = tryStep(step, s, move), one = first ?? { from: move.from, to: move.to };
        if (out.status === 'done') return one;
        if (out.status === 'again') continue;      // por ahí se acaban las jugadas
        if (!seen.has(key(out.state))) { seen.add(key(out.state)); next.push({ s: out.state, first: one }); }
      }
    }
    edge = next;
  }
  return null;
}
/** Quién protege una casilla: para enseñar «está protegida» cuando se pide una pista en «Cómetela». */
export const guardsOf = (pos, square) => attackersOf(pos, square, other(pos.turn));
