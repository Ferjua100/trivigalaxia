// Clásicos · AJEDREZ: por qué NO se puede hacer una jugada, dicho para quien está aprendiendo. Funciones puras; solo para las pantallas.
//
//   whyNot(pos, { from, to, promo }, color)   null si vale, o { code, text, squares }. `color`: el de quien pregunta, por si no le toca
//   whyStuck(pos, square)                     null si esa pieza puede moverse; si no, por qué (al tocar una pieza sin salida)
// Por qué ha acabado la partida lo dice ENDS, en ./opciones.js.
// `squares`: las casillas que lo explican, para señalarlas: quién da el jaque, qué pieza estorba… [] si no hay nada que señalar.
//
//   code   legales, pero…  'promo' falta elegir pieza         de quién   'empty' 'rival' 'turn' 'same' 'own'        cómo se mueve   'shape' 'blocked'
//          peón   'back' 'side' 'front' 'double' 'far' 'diagonal' 'passed'         enroque   'moved' 'between' 'castleCheck' 'through' 'rook'
//          el rey   'check' ya estaba en jaque · 'pinned' esa pieza lo tapa · 'danger' va a un jaque · 'kings' junto al otro rey
import { applyMove, attackersOf, castleProblem, checkers, colorOf, indexOf, legalFrom, other, pieceAt, SQUARES } from './reglas.js';
import { NAMES, THE, upper } from './notacion.js';

const SHAPE = {
  r: 'La torre solo va en línea recta: adelante, atrás o a los lados.', b: 'El alfil solo va en diagonal.', q: 'La dama va en línea recta o en diagonal.',
  n: 'El caballo salta en forma de L: dos casillas rectas y una hacia un lado.', k: 'El rey se mueve de una en una casilla.', p: 'El peón avanza recto y come en diagonal.',
};
const CASTLE = {
  moved: 'Para enrocar, ni el rey ni esa torre se pueden haber movido antes.', between: 'Para enrocar no puede haber piezas entre el rey y la torre.',
  castleCheck: 'Estando en jaque no se puede enrocar.', through: 'Al enrocar, el rey no puede pasar por una casilla atacada.',
};
const no = (code, text, squares = []) => ({ code, text, squares });
const at = (x, y) => SQUARES[y * 8 + x];

/** Lo que hay entre dos casillas en línea (sin contarlas): la primera que estorba, o null. */
function blocker(pos, [x, y], [dx, dy]) {
  const far = Math.max(Math.abs(dx), Math.abs(dy)), sx = Math.sign(dx), sy = Math.sign(dy);
  for (let k = 1; k < far; k++) if (pieceAt(pos, at(x + sx * k, y + sy * k)) !== '.') return at(x + sx * k, y + sy * k);
  return null;
}
/** El peón, sin mirar al rey. `up`: casillas hacia delante. */
function pawn(pos, from, to, [x, y], dx, up) {
  const target = pieceAt(pos, to), start = y === (pos.turn === 'w' ? 6 : 1);
  if (up < 0) return no('back', 'El peón nunca va hacia atrás.');
  if (up === 0) return no('side', 'El peón no va hacia los lados.');
  if (dx === 0) {
    if (up > 2) return no('far', `El peón avanza de una en una casilla${start ? ', o dos la primera vez' : ''}.`);
    if (up === 2 && !start) return no('double', 'El peón solo puede avanzar dos casillas la primera vez que se mueve.');
    const inTheWay = up === 2 ? blocker(pos, [x, y], [0, pos.turn === 'w' ? -2 : 2]) : null;
    if (inTheWay) return no('blocked', 'Hay una pieza en medio: el peón no puede saltar.', [inTheWay]);
    return target === '.' ? null : no('front', 'El peón no come de frente: solo en diagonal.', [to]);
  }
  if (Math.abs(dx) !== 1 || up !== 1) return no('shape', SHAPE.p);
  if (target !== '.' || pos.ep === to) return null;
  const beside = to[0] + from[1], passing = from[1] === (pos.turn === 'w' ? '5' : '4') && pieceAt(pos, beside) === (pos.turn === 'w' ? 'p' : 'P');
  return passing ? no('passed', 'Comer al paso solo vale justo después de que ese peón avance dos casillas.', [beside]) : no('diagonal', 'El peón solo va en diagonal para comer.');
}
/** El rey, si hace el gesto de enrocar. undefined: no lo hace. */
function castling(pos, from, dx, dy) {
  const home = pos.turn === 'w' ? 'e1' : 'e8', row = home[1];
  if (from !== home || dy !== 0 || Math.abs(dx) < 2) return undefined;
  const side = dx > 0 ? 'K' : 'Q', corner = (side === 'K' ? 'h' : 'a') + row;
  if (Math.abs(dx) > 2) return no('shape', SHAPE.k);
  if (!pos.castle.includes(pos.turn === 'w' ? side : side.toLowerCase())) return no('moved', CASTLE.moved, [corner]);
  const problem = castleProblem(pos.board, pos.turn, side);
  if (!problem) return null;
  const middle = (side === 'K' ? 'fg' : 'dcb').split('').map((x) => x + row);
  if (problem === 'between') return no('between', CASTLE.between, middle.filter((square) => pieceAt(pos, square) !== '.'));
  return problem === 'check' ? no('castleCheck', CASTLE.castleCheck, checkers(pos)) : no('through', CASTLE.through, attackersOf(pos, middle[0], other(pos.turn)));
}
/** La pieza puede ir, pero el rey se queda en jaque. */
function kingInDanger(pos, move) {
  const next = applyMove(pos, move), king = move.piece.toLowerCase() === 'k', where = SQUARES[next.board.indexOf(pos.turn === 'w' ? 'K' : 'k')];
  const by = attackersOf(next, where, next.turn), before = checkers(pos), names = by.map((square) => pieceAt(next, square).toLowerCase());
  if (king) return names.includes('k') ? no('kings', 'Los dos reyes no pueden estar juntos.', by) : no('danger', 'Ahí tu rey estaría en jaque.', by);
  if (before.length > 1) return no('check', 'Te dan jaque dos piezas a la vez: tienes que mover el rey.', before);
  if (before.length) return no('check', 'Estás en jaque: mueve el rey, tapa el jaque o come la pieza que lo da.', before);
  return no('pinned', 'No puedes mover esa pieza: tu rey se quedaría en jaque.', by);
}

export function whyNot(pos, { from, to, promo = null } = {}, color = pos.turn) {
  const a = indexOf(from), z = indexOf(to);
  if (a < 0 || z < 0) return no('empty', 'Elige una casilla del tablero.');
  const piece = pos.board[a], target = pos.board[z], kind = piece.toLowerCase();
  if (piece === '.') return no('empty', 'Ahí no hay ninguna pieza.');
  if (colorOf(piece) !== color) return no('rival', 'Esa pieza no es tuya.');
  if (pos.turn !== color) return no('turn', 'Todavía no te toca.');
  if (a === z) return no('same', 'Elige adónde la quieres llevar.');
  const moves = legalFrom(pos, from).filter((move) => move.to === to);
  if (moves.length) return moves.some((move) => move.promo === promo) ? null : no('promo', 'Elige en qué pieza se convierte tu peón.', [to]);
  if (colorOf(target) === color) {
    if (kind === 'k' && target.toLowerCase() === 'r' && 'ah'.includes(to[0]) && from === (color === 'w' ? 'e1' : 'e8') && to[1] === from[1]) return no('rook', 'Para enrocar, lleva el rey dos casillas hacia la torre.', [to]);
    const name = NAMES[target.toLowerCase()], again = target.toLowerCase() !== kind ? '' : kind === 'q' || kind === 'r' ? 'otra ' : 'otro ';
    return no('own', `Ahí ya está tu ${again}${name}.`, [to]);
  }
  const [x, y] = [a % 8, a >> 3], dx = (z % 8) - x, dy = (z >> 3) - y, straight = !dx || !dy, diagonal = Math.abs(dx) === Math.abs(dy), up = color === 'w' ? -dy : dy;
  if (kind === 'p') { const problem = pawn(pos, from, to, [x, y], dx, up); if (problem) return problem; }
  if (kind === 'n' && Math.abs(dx * dy) !== 2) return no('shape', SHAPE.n);
  let side = null;
  if (kind === 'k' && Math.max(Math.abs(dx), Math.abs(dy)) > 1) {
    const problem = castling(pos, from, dx, dy);
    if (problem !== null) return problem ?? no('shape', SHAPE.k);
    side = dx > 0 ? 'K' : 'Q';
  }
  if ('rbq'.includes(kind)) {
    if (!((straight && kind !== 'b') || (diagonal && kind !== 'r'))) return no('shape', SHAPE[kind]);
    const inTheWay = blocker(pos, [x, y], [dx, dy]);
    if (inTheWay) return no('blocked', `Hay una pieza en medio: ${THE[kind]} no puede saltar.`, [inTheWay]);
  }
  const ep = kind === 'p' && dx !== 0 && target === '.';
  return kingInDanger(pos, { from, to, piece, take: ep ? 'p' : target === '.' ? null : target, promo: null, castle: side, ep });
}

const AT_KING = ['check', 'pinned', 'danger', 'kings'];
/** Una pieza de quien tiene el turno que no puede ir a ningún sitio. Si es por el rey, se dice eso; si no, es que está encerrada. */
export function whyStuck(pos, square) {
  const piece = pieceAt(pos, square);
  if (piece === null || colorOf(piece) !== pos.turn) return whyNot(pos, { from: square, to: square });
  if (legalFrom(pos, square).length) return null;
  const reasons = SQUARES.map((to) => whyNot(pos, { from: square, to })).filter((why) => AT_KING.includes(why.code)), [first] = reasons;
  if (!first) return no('stuck', `${upper(THE[piece.toLowerCase()])} ahora no tiene ninguna casilla adonde ir.`);
  return piece.toLowerCase() === 'k' ? no('danger', 'Todas las casillas junto a tu rey están ocupadas o atacadas.', [...new Set(reasons.flatMap((why) => why.squares))]) : first;
}
