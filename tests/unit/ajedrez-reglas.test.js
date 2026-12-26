// Ajedrez · las reglas del tablero (shared/clasicos/ajedrez/reglas.js): cuántas jugadas hay, contra las cifras publicadas, y las posiciones difíciles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { START_FEN, SQUARES, applyMove, attackersOf, canMate, castleProblem, checkers, findMove, hasMoves, inCheck, indexOf, legalFrom, legalMoves, material, parseFen, pieceAt, repetitionKey, startPosition, toFen } from '../../shared/clasicos/ajedrez/reglas.js';
import { at } from '../ajedrez-kit.js';

const list = (pos, from) => legalFrom(pos, from).map((m) => m.to + (m.promo ?? '')).sort().join(' ');
const after = (fen, from, to, promo) => { const pos = at(fen), move = findMove(pos, { from, to, promo }); assert.ok(move, `${from}${to} en ${fen}`); return applyMove(pos, move); };

// Las seis posiciones con las que se comprueba cualquier programa de ajedrez: a cuántas partidas distintas se llega en 1, 2, 3… jugadas (chessprogramming.org, «Perft Results»).
// Aquí, hasta donde tarda poco; más hondo se comprueba a mano.
const PERFT = [
  [START_FEN, [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];
const perft = (pos, depth) => { const moves = legalMoves(pos); return depth === 1 ? moves.length : moves.reduce((n, move) => n + perft(applyMove(pos, move), depth - 1), 0); };
/** La misma posición, con los colores cambiados: tiene que haber las mismas jugadas. */
function mirror({ board, turn, castle, ep, half, full }) {
  const swap = (text) => [...text].map((c) => (c < 'a' ? c.toLowerCase() : c.toUpperCase())).join('');
  const rights = swap(castle);
  return { board: board.match(/.{8}/g).reverse().map((row) => [...row].map((c) => (c === '.' ? c : swap(c))).join('')).join(''), turn: turn === 'w' ? 'b' : 'w', castle: [...'KQkq'].filter((c) => rights.includes(c)).join(''), ep: ep && ep[0] + (9 - ep[1]), half, full };
}
for (const [fen, counts] of PERFT) {
  test(`cuenta de jugadas: ${fen}`, () => {
    counts.forEach((n, i) => assert.equal(perft(at(fen), i + 1), n, `a ${i + 1}`));
    counts.slice(0, 3).forEach((n, i) => assert.equal(perft(mirror(at(fen)), i + 1), n, `con los colores cambiados, a ${i + 1}`));
  });
}

test('la posición: cabe en un JSON, y del FEN se vuelve a lo mismo', () => {
  assert.equal(toFen(startPosition()), START_FEN);
  for (const [fen] of PERFT) { assert.equal(toFen(at(fen)), fen); assert.deepEqual(JSON.parse(JSON.stringify(at(fen))), at(fen)); }
  assert.equal(SQUARES[0], 'a8');
  assert.equal(SQUARES[63], 'h1');
  assert.equal(pieceAt(startPosition(), 'e1'), 'K');
  assert.equal(pieceAt(startPosition(), 'e4'), '.');
  assert.equal(pieceAt(startPosition(), 'z9'), null);
  for (const bad of ['e9', 'i1', 'E4', '', 'e', 'e44', null, undefined, 3, {}, ['e4'], '__proto__', 'constructor']) assert.equal(indexOf(bad), -1);
});

test('comer al paso: solo en la jugada siguiente, y el peón comido desaparece', () => {
  const pos = after('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', 'd7', 'd5');
  assert.equal(pos.ep, 'd6');
  assert.equal(list(pos, 'e5'), 'd6 e6');
  const move = findMove(pos, { from: 'e5', to: 'd6' });
  assert.deepEqual([move.take, move.ep], ['p', true]);
  const next = applyMove(pos, move);
  assert.equal(pieceAt(next, 'd5'), '.');
  assert.equal(pieceAt(next, 'd6'), 'P');
  const late = applyMove(applyMove(pos, findMove(pos, { from: 'e1', to: 'e2' })), { from: 'e8', to: 'e7', piece: 'k', take: null, promo: null, castle: null, ep: false });
  assert.equal(list(late, 'e5'), 'e6', 'una jugada después ya no');
  assert.equal(after('4k3/8/3p4/4P3/8/8/8/4K3 b - - 0 1', 'd6', 'd5').ep, null, 'de una en una no se puede comer al paso');
  assert.equal(list(at('4k3/8/8/8/3Pp3/8/8/4K3 b - d3 0 1'), 'e4'), 'd3 e3', 'las negras, igual');
  assert.equal(list(at('4k3/8/8/2PpP3/8/8/8/4K3 w - d6 0 1'), 'c5'), 'c6 d6', 'por los dos lados');
});
test('comer al paso no vale si deja a tu rey en jaque', () => {
  assert.equal(list(at('4k3/8/8/K2pP2r/8/8/8/8 w - d6 0 1'), 'e5'), 'e6', 'al quitar los dos peones de la fila, la torre da jaque');
  assert.equal(list(at('4k3/8/8/K2pP2n/8/8/8/8 w - d6 0 1'), 'e5'), 'd6 e6', 'y con un caballo en vez de la torre, sí');
  assert.equal(list(at('4k2b/8/8/3pP3/8/2K5/8/8 w - d6 0 1'), 'e5'), '', 'clavado en diagonal');
  assert.equal(list(at('3k4/8/8/4Pp2/8/8/7B/2K3b1 w - f6 0 1'), 'e5'), 'e6 f6');
  assert.equal(list(at('4k3/8/8/2b5/3pP3/8/5K2/8 b - e3 0 1'), 'd4'), 'd3 e3');
});
test('en jaque, comer al paso vale si quita el peón que lo da o si lo tapa', () => {
  const byPawn = at('4k3/8/8/3pP3/4K3/8/8/8 w - d6 0 1');
  assert.deepEqual(checkers(byPawn), ['d5']);
  assert.equal(list(byPawn, 'e5'), 'd6');
  assert.equal(list(at('4k3/8/8/1b1pP3/8/3K4/8/8 w - d6 0 1'), 'e5'), '', 'el jaque lo da otra pieza: no lo arregla');
});

test('enroque: corto y largo, y la torre va a su sitio', () => {
  const both = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 3 10';
  assert.equal(list(at(both), 'e1'), 'c1 d1 d2 e2 f1 f2 g1');
  assert.equal(toFen(after(both, 'e1', 'g1')), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 4 10');
  assert.equal(toFen(after(both, 'e1', 'c1')), 'r3k2r/8/8/8/8/8/8/2KR3R b kq - 4 10');
  const black = both.replace(' w ', ' b ');
  assert.equal(toFen(after(black, 'e8', 'g8')), 'r4rk1/8/8/8/8/8/8/R3K2R w KQ - 4 11');
  assert.equal(toFen(after(black, 'e8', 'c8')), '2kr3r/8/8/8/8/8/8/R3K2R w KQ - 4 11');
});
test('enroque: cuándo no', () => {
  const castles = (fen) => legalMoves(at(fen)).filter((m) => m.castle).map((m) => m.castle).join('');
  assert.equal(castles('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'KQ');
  assert.equal(castles('4k3/8/8/8/8/8/8/R3K2R w - - 0 1'), '', 'ya se movieron');
  assert.equal(castles('4k3/8/8/8/8/8/8/R3K2R w Q - 0 1'), 'Q', 'solo se movió una torre');
  assert.equal(castles('4k3/8/8/8/8/8/8/RN2K1NR w KQ - 0 1'), '', 'hay piezas en medio');
  assert.equal(castles('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), '', 'en jaque');
  assert.equal(castles('5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'Q', 'pasaría por f1, atacada');
  assert.equal(castles('1k4r1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'Q', 'acabaría en jaque');
  assert.equal(castles('3r2k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'K', 'pasaría por d1');
  assert.equal(castles('1r4k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'KQ', 'que ataquen b1 no importa: el rey no pasa');
  assert.equal(castles('r5kr/8/8/8/8/8/8/R3K2R w KQ - 0 1'), 'KQ', 'ni que ataquen las torres');
  assert.equal(castles('4k3/8/8/8/8/8/6p1/R3K2R w KQ - 0 1'), 'Q', 'un peón en g2 ataca f1');
  assert.equal(castleProblem(at('4k3/8/8/8/8/8/8/RN2K2R w KQ - 0 1').board, 'w', 'Q'), 'between');
});
test('enroque: se pierde al mover el rey o la torre, y si te comen la torre', () => {
  const both = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  assert.equal(after(both, 'e1', 'e2').castle, 'kq');
  assert.equal(after(both, 'h1', 'g1').castle, 'Qkq');
  assert.equal(after(both, 'a1', 'a8').castle, 'Kk', 'pierde el suyo quien mueve y el de la torre comida');
  assert.equal(after('r3k2r/6P1/8/8/8/8/8/R3K2R w KQkq - 0 1', 'g7', 'h8', 'q').castle, 'KQq', 'también al coronar comiendo');
});

test('coronar: las cuatro piezas, también comiendo, y hay que elegir', () => {
  const pos = at('3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(list(pos, 'e7'), 'd8b d8n d8q d8r');
  assert.equal(findMove(pos, { from: 'e7', to: 'd8' }), null);
  for (const bad of ['k', 'p', 'Q', '', 'x', 1, {}, ['q']]) assert.equal(findMove(pos, { from: 'e7', to: 'd8', promo: bad }), null);
  assert.equal(findMove(at(START_FEN), { from: 'e2', to: 'e4', promo: 'q' }), null, 'sin llegar al final no se convierte en nada');
  assert.equal(pieceAt(applyMove(pos, findMove(pos, { from: 'e7', to: 'd8', promo: 'n' })), 'd8'), 'N');
  assert.equal(pieceAt(after('4k3/8/8/8/8/8/p7/4K3 b - - 0 1', 'a2', 'a1', 'r'), 'a1'), 'r');
});

test('jaques: hay que salir de él; con dos a la vez, solo mueve el rey; una pieza clavada no se aparta', () => {
  assert.equal(legalMoves(at('4k3/8/8/8/8/8/4r3/R3K3 w Q - 0 1')).map((m) => m.from + m.to).sort().join(' '), 'e1d1 e1e2 e1f1');
  const twice = at('4k3/8/8/8/1b6/5n2/3Q4/4K3 w - - 0 1');
  assert.deepEqual(checkers(twice), ['f3'], 'el alfil está tapado');
  const double = at('4r1k1/8/8/8/8/5n2/3P4/R3K2R w KQ - 0 1');
  assert.deepEqual(checkers(double).sort(), ['e8', 'f3']);
  assert.ok(legalMoves(double).length && legalMoves(double).every((m) => m.piece === 'K'));
  assert.equal(list(at('4r1k1/8/8/8/8/8/4B3/4K3 w - - 0 1'), 'e2'), '', 'clavado');
  assert.equal(list(at('4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1'), 'e2'), 'e3 e4 e5 e6 e7 e8', 'clavada, pero sin dejar la línea');
  assert.equal(list(at('4k3/8/8/8/8/8/r7/4K3 w - - 0 1'), 'e1'), 'd1 f1');
  assert.equal(list(at('4r1k1/8/8/8/4K3/8/8/8 w - - 0 1'), 'e4'), 'd3 d4 d5 f3 f4 f5', 'huir en la misma línea del jaque no vale');
  assert.deepEqual(attackersOf(at(START_FEN), 'f3', 'w').sort(), ['e2', 'g1', 'g2']);
});
test('mate y ahogado', () => {
  const state = (fen) => [inCheck(at(fen)), hasMoves(at(fen))];
  assert.deepEqual(state('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'), [true, false]);
  assert.deepEqual(state('6rk/5Npp/8/8/8/8/8/6K1 b - - 0 1'), [true, false], 'mate de caballo, ahogado por sus piezas');
  assert.deepEqual(state('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), [false, false]);
  assert.deepEqual(state('k7/P7/K7/8/8/8/8/8 b - - 0 1'), [false, false]);
  assert.deepEqual(state('7k/5Q2/6K1/8/8/8/7p/8 b - - 0 1'), [false, true], 'le queda un peón que mover');
});

test('quién puede dar mate, por sus piezas', () => {
  const can = (pieces) => { const pos = at(`${pieces} w - - 0 1`); return [canMate(pos, 'w'), canMate(pos, 'b')]; };
  assert.deepEqual(can('4k3/8/8/8/8/8/8/4K3'), [false, false]);
  assert.deepEqual(can('4k3/8/8/8/8/8/8/3BK3'), [false, false]);
  assert.deepEqual(can('4k3/8/8/8/8/8/8/3NK3'), [false, false]);
  assert.deepEqual(can('4k3/8/8/8/8/8/8/2NNK3'), [true, false], 'dos caballos pueden, si el rival ayuda');
  assert.deepEqual(can('4k3/8/8/8/8/8/4P3/4K3'), [true, false]);
  assert.deepEqual(can('2b1k3/8/8/8/8/8/8/3BK3'), [false, false], 'alfiles por el mismo color');
  assert.deepEqual(can('3bk3/8/8/8/8/8/8/3BK3'), [true, true], 'por distinto color');
  assert.deepEqual(can('4k3/8/8/8/8/8/8/2BBK3'), [true, false]);
  assert.deepEqual(can('3nk3/8/8/8/8/8/8/3NK3'), [true, true]);
  assert.deepEqual(can('3qk3/8/8/8/8/8/8/3NK3'), [false, true]);
  assert.deepEqual(can('3rk3/8/8/8/8/8/8/3NK3'), [true, true]);
  assert.deepEqual(can('3rk3/8/8/8/8/8/8/3BK3'), [false, true]);
  assert.deepEqual(can('4k3/4p3/8/8/8/8/8/3BK3'), [true, true]);
  assert.deepEqual(material(at('3qk3/4p3/8/8/8/8/8/RNB1K3 w Q - 0 1')), { w: 11, b: 10 });
});
test('la misma posición: turno, enroques y comer al paso de verdad', () => {
  const same = (a, b) => repetitionKey(at(a)) === repetitionKey(at(b));
  assert.ok(same('4k3/8/8/8/8/8/8/4K2R w K - 0 1', '4k3/8/8/8/8/8/8/4K2R w K - 30 44'), 'los contadores no cuentan');
  assert.ok(!same('4k3/8/8/8/8/8/8/4K2R w K - 0 1', '4k3/8/8/8/8/8/8/4K2R w - - 0 1'));
  assert.ok(!same('4k3/8/8/8/8/8/8/4K2R w K - 0 1', '4k3/8/8/8/8/8/8/4K2R b K - 0 1'));
  assert.ok(!same('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', '4k3/8/8/3pP3/8/8/8/4K3 w - - 0 1'));
  assert.ok(same('4k3/8/8/3p4/8/8/8/4K3 w - d6 0 1', '4k3/8/8/3p4/8/8/8/4K3 w - - 0 1'), 'no hay quien coma');
  assert.ok(same('4k3/8/8/K2pP2r/8/8/8/8 w - d6 0 1', '4k3/8/8/K2pP2r/8/8/8/8 w - - 0 1'), 'hay quien coma, pero dejaría a su rey en jaque');
});

test('un FEN que no vale se rechaza diciendo por qué, sin romperse', () => {
  const bad = [
    undefined, null, 3, {}, [], '', 'hola', ' '.repeat(5000), START_FEN + 'x'.repeat(200), START_FEN.replace(' 0 1', ''.concat(' 0')), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN w KQkq - 0 1', 'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'rnbqkbnr/pppppppp/44/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    START_FEN.replace(' w ', ' x '), START_FEN.replace('KQkq', 'QK'), START_FEN.replace('KQkq', 'KQkqK'), START_FEN.replace('0 1', '-1 1'), START_FEN.replace('0 1', '0 0'), START_FEN.replace('0 1', 'a b'),
    '8/8/8/8/8/8/8/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/3KK3 w - - 0 1', 'P3k3/8/8/8/8/8/8/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/p3K3 w - - 0 1', '4k3/8/8/8/8/8/8/4K3 w K - 0 1', '4k3/8/8/8/8/8/8/4K2R w Kq - 0 1',
    '4k3/8/8/8/8/8/8/4K3 w - e6 0 1', '4k3/8/8/4p3/8/8/8/4K3 b - e6 0 1', '4k3/4n3/8/4p3/8/8/8/4K3 w - e7 0 1', '4k3/8/8/8/8/8/8/4K3 w - z9 0 1', '4k3/4b3/8/4p3/8/8/8/4K3 w - e6 0 1',
    '4k3/8/8/8/8/8/8/4RK2 w - - 0 1', '4k3/4K3/8/8/8/8/8/8 w - - 0 1', '4k3/pppppppp/p7/8/8/8/8/4K3 w - - 0 1', '4k3/8/8/8/8/QQQQQQQQ/QQ6/4K3 w - - 0 1',
  ];
  for (const fen of bad) { const { pos, problem } = parseFen(fen); assert.equal(pos, null, String(fen)); assert.ok(problem.length > 5); }
  assert.equal(toFen(at('4k3/8/8/8/8/8/8/4K3 w - -')), '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'sin contadores, vale');
});
test('lo que llega de fuera no rompe nada', () => {
  const pos = at(START_FEN);
  for (const bad of [undefined, null, 3, 'e2e4', [], {}, { from: 'e2' }, { from: 'e2', to: 'e5' }, { from: 'e7', to: 'e5' }, { from: 'e4', to: 'e5' }, { from: ['e2'], to: 'e4' }, { from: 'e2', to: ['e4'] }, { from: 12, to: 28 }, { from: '__proto__', to: 'e4' }]) assert.equal(findMove(pos, bad), null);
  const extra = findMove(pos, { from: 'e2', to: 'e4', piece: 'Q', take: 'k', castle: 'K', ep: true });
  assert.deepEqual(extra, { from: 'e2', to: 'e4', piece: 'P', take: null, promo: null, castle: null, ep: false }, 'lo que diga de más no cuenta');
});
