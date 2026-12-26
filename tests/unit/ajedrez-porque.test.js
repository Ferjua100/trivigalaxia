// Ajedrez · por qué no se puede (shared/clasicos/ajedrez/porque.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { whyNot, whyStuck } from '../../shared/clasicos/ajedrez/porque.js';
import { SQUARES, START_FEN, findMove, legalFrom, colorOf } from '../../shared/clasicos/ajedrez/reglas.js';
import { at, deepFreeze, randomGame } from '../ajedrez-kit.js';

const why = (fen, text, color) => { const found = whyNot(at(fen), { from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null }, color); return found && [found.code, found.text, found.squares.join(' ')]; };
const FREE = '4k3/8/8/8/3X4/8/8/4K3 w - - 0 1', only = (piece) => FREE.replace('X', piece);

test('de quién es y si toca', () => {
  assert.equal(why(START_FEN, 'e2e4'), null);
  assert.deepEqual(why(START_FEN, 'e4e5'), ['empty', 'Ahí no hay ninguna pieza.', '']);
  assert.deepEqual(why(START_FEN, 'e7e5'), ['rival', 'Esa pieza no es tuya.', '']);
  assert.deepEqual(why(START_FEN, 'e7e5', 'b'), ['turn', 'Todavía no te toca.', '']);
  assert.deepEqual(why(START_FEN, 'e2e2'), ['same', 'Elige adónde la quieres llevar.', '']);
  assert.deepEqual(why(START_FEN, 'a1b1'), ['own', 'Ahí ya está tu caballo.', 'b1']);
  assert.deepEqual(why(START_FEN, 'd1d2'), ['own', 'Ahí ya está tu peón.', 'd2']);
  assert.deepEqual(why('4k3/8/8/8/8/8/8/R3K2R w - - 0 1', 'a1e1'), ['own', 'Ahí ya está tu rey.', 'e1']);
  assert.deepEqual(why('4k3/8/8/8/8/8/8/R2RK3 w - - 0 1', 'a1d1'), ['own', 'Ahí ya está tu otra torre.', 'd1']);
  for (const bad of [{}, { from: 'z9', to: 'e4' }, { from: null, to: null }, undefined]) assert.equal(whyNot(at(START_FEN), bad).code, 'empty');
});
test('cómo se mueve cada pieza', () => {
  assert.deepEqual(why(only('B'), 'd4d6'), ['shape', 'El alfil solo va en diagonal.', '']);
  assert.deepEqual(why(only('R'), 'd4e5'), ['shape', 'La torre solo va en línea recta: adelante, atrás o a los lados.', '']);
  assert.deepEqual(why(only('Q'), 'd4e6'), ['shape', 'La dama va en línea recta o en diagonal.', '']);
  assert.deepEqual(why(only('N'), 'd4d5'), ['shape', 'El caballo salta en forma de L: dos casillas rectas y una hacia un lado.', '']);
  assert.deepEqual(why(only('N'), 'e1e3'), ['shape', 'El rey se mueve de una en una casilla.', '']);
  assert.deepEqual(why(START_FEN, 'a1a4'), ['blocked', 'Hay una pieza en medio: la torre no puede saltar.', 'a2']);
  assert.deepEqual(why(START_FEN, 'f1c4'), ['blocked', 'Hay una pieza en medio: el alfil no puede saltar.', 'e2']);
});
test('el peón', () => {
  const pawn = (from, to) => why('4k3/8/8/2p1p3/3P1p2/6p1/P6P/4K3 w - - 0 1', from + to), block = '4k3/8/8/8/p7/8/P6P/4K3 w - - 0 1';
  assert.deepEqual(pawn('d4', 'd3'), ['back', 'El peón nunca va hacia atrás.', '']);
  assert.deepEqual(pawn('d4', 'c3'), ['back', 'El peón nunca va hacia atrás.', '']);
  assert.deepEqual(pawn('d4', 'e4'), ['side', 'El peón no va hacia los lados.', '']);
  assert.deepEqual(pawn('d4', 'd6'), ['double', 'El peón solo puede avanzar dos casillas la primera vez que se mueve.', '']);
  assert.deepEqual(pawn('d4', 'd7'), ['far', 'El peón avanza de una en una casilla.', '']);
  assert.deepEqual(pawn('a2', 'a5'), ['far', 'El peón avanza de una en una casilla, o dos la primera vez.', '']);
  assert.deepEqual(pawn('a2', 'b3'), ['diagonal', 'El peón solo va en diagonal para comer.', '']);
  assert.deepEqual(pawn('a2', 'c3'), ['shape', 'El peón avanza recto y come en diagonal.', '']);
  assert.equal(pawn('d4', 'c5'), null);
  assert.deepEqual(why(block, 'a2a4'), ['front', 'El peón no come de frente: solo en diagonal.', 'a4']);
  assert.deepEqual(why(block.replace('/p7/8/', '/8/p7/'), 'a2a4'), ['blocked', 'Hay una pieza en medio: el peón no puede saltar.', 'a3']);
  assert.deepEqual(why('4k3/8/8/3pP3/8/8/8/4K3 w - - 0 1', 'e5d6'), ['passed', 'Comer al paso solo vale justo después de que ese peón avance dos casillas.', 'd5']);
  assert.equal(why('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6'), null);
  assert.deepEqual(why('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7a8'), ['promo', 'Elige en qué pieza se convierte tu peón.', 'a8']);
  assert.equal(why('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7a8q'), null);
  assert.deepEqual(why('4k3/8/8/8/8/8/p7/4K3 b - - 0 1', 'a2a3'), ['back', 'El peón nunca va hacia atrás.', ''], 'las negras avanzan hacia el otro lado');
});
test('el rey en jaque', () => {
  assert.deepEqual(why('4r1k1/8/8/8/8/8/4B3/4K3 w - - 0 1', 'e2d3'), ['pinned', 'No puedes mover esa pieza: tu rey se quedaría en jaque.', 'e8']);
  assert.deepEqual(why('4k3/8/8/K2pP2r/8/8/8/8 w - d6 0 1', 'e5d6'), ['pinned', 'No puedes mover esa pieza: tu rey se quedaría en jaque.', 'h5'], 'comer al paso y destapar la fila');
  assert.deepEqual(why('3r2k1/8/8/8/8/8/8/4K3 w - - 0 1', 'e1d1'), ['danger', 'Ahí tu rey estaría en jaque.', 'd8']);
  assert.deepEqual(why('8/8/8/8/8/4k3/8/4K3 w - - 0 1', 'e1e2'), ['kings', 'Los dos reyes no pueden estar juntos.', 'e3']);
  assert.deepEqual(why('4r1k1/8/8/8/8/8/P7/4K3 w - - 0 1', 'a2a3'), ['check', 'Estás en jaque: mueve el rey, tapa el jaque o come la pieza que lo da.', 'e8']);
  assert.deepEqual(why('4r1k1/8/8/8/8/5n2/P7/4K3 w - - 0 1', 'a2a3')?.slice(0, 2), ['check', 'Te dan jaque dos piezas a la vez: tienes que mover el rey.']);
  assert.deepEqual(why('4r1k1/8/8/8/4K3/8/8/8 w - - 0 1', 'e4e3'), ['danger', 'Ahí tu rey estaría en jaque.', 'e8'], 'huir en la misma línea');
});
test('el enroque', () => {
  const castle = (fen, text) => why(`${fen} 0 1`, text);
  assert.equal(castle('4k3/8/8/8/8/8/8/R3K2R w KQ -', 'e1g1'), null);
  assert.deepEqual(castle('4k3/8/8/8/8/8/8/R3K2R w Q -', 'e1g1'), ['moved', 'Para enrocar, ni el rey ni esa torre se pueden haber movido antes.', 'h1']);
  assert.deepEqual(castle('4k3/8/8/8/8/8/8/RN2K2R w KQ -', 'e1c1'), ['between', 'Para enrocar no puede haber piezas entre el rey y la torre.', 'b1']);
  assert.deepEqual(castle('4r1k1/8/8/8/8/8/8/R3K2R w KQ -', 'e1c1'), ['castleCheck', 'Estando en jaque no se puede enrocar.', 'e8']);
  assert.deepEqual(castle('5rk1/8/8/8/8/8/8/R3K2R w KQ -', 'e1g1'), ['through', 'Al enrocar, el rey no puede pasar por una casilla atacada.', 'f8']);
  assert.deepEqual(castle('1k4r1/8/8/8/8/8/8/R3K2R w KQ -', 'e1g1'), ['danger', 'Ahí tu rey estaría en jaque.', 'g8']);
  assert.deepEqual(castle('4k3/8/8/8/8/8/8/R3K2R w KQ -', 'e1h1'), ['rook', 'Para enrocar, lleva el rey dos casillas hacia la torre.', 'h1']);
  assert.deepEqual(castle('r3k2r/8/8/8/8/8/8/3RK3 b kq -', 'e8c8'), ['through', 'Al enrocar, el rey no puede pasar por una casilla atacada.', 'd1']);
});
test('una pieza que no puede ir a ningún sitio', () => {
  assert.equal(whyStuck(at(START_FEN), 'g1'), null);
  assert.deepEqual(whyStuck(at(START_FEN), 'a1'), { code: 'stuck', text: 'La torre ahora no tiene ninguna casilla adonde ir.', squares: [] });
  assert.equal(whyStuck(at(START_FEN), 'e7').code, 'rival');
  assert.equal(whyStuck(at(START_FEN), 'e5').code, 'empty');
  assert.equal(whyStuck(at(START_FEN), 'z9').code, 'empty');
  assert.equal(whyStuck(at('4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1'), 'e2').code, 'pinned');
  assert.equal(whyStuck(at('4r1k1/8/8/8/8/8/P7/4K3 w - - 0 1'), 'a2').code, 'check');
  const king = whyStuck(at('7k/5Q2/6K1/8/8/8/7p/8 b - - 0 1'), 'h8');
  assert.deepEqual([king.code, king.squares.sort()], ['danger', ['f7', 'g6']]);
});

test('siempre se sabe decir por qué, y solo calla cuando la jugada vale', () => {
  const codes = {};
  for (let n = 0; n < 30; n++) {
    const { pos, end } = deepFreeze(randomGame(`porque-${n}`, { max: 10 + n * 6 }));
    if (end) continue;
    for (const from of SQUARES) {
      for (const to of SQUARES) {
        const found = whyNot(pos, { from, to }), legal = findMove(pos, { from, to }) !== null;
        assert.equal(found === null, legal, `${from}${to}`);
        if (!found) continue;
        codes[found.code] = (codes[found.code] ?? 0) + 1;
        assert.match(found.text, /^\p{Lu}.{8,90}\.$/u);
        assert.ok(found.squares.every((square) => SQUARES.includes(square)));
        if (['danger', 'kings', 'check', 'pinned'].includes(found.code)) assert.ok(found.squares.length > 0, `${found.code}: quién da el jaque`);
      }
      if (colorOf(pos.board[SQUARES.indexOf(from)]) === pos.turn) assert.equal(whyStuck(pos, from) === null, legalFrom(pos, from).length > 0);
    }
  }
  assert.ok(Object.keys(codes).length >= 13, Object.keys(codes).join(' '));
});
