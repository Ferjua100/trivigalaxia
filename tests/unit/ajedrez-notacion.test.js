// Ajedrez · escribir y decir las jugadas (shared/clasicos/ajedrez/notacion.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { history, parseSan, san, say, toPgn, words } from '../../shared/clasicos/ajedrez/notacion.js';
import { newGame, play, resign, flag } from '../../shared/clasicos/ajedrez/partida.js';
import { findMove, legalMoves } from '../../shared/clasicos/ajedrez/reglas.js';
import { at, go, randomGame } from '../ajedrez-kit.js';

const one = (fen, text) => { const pos = at(fen); return [pos, findMove(pos, { from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null })]; };
const both = (fen, text) => { const [pos, move] = one(fen, text); return [san(pos, move), words(pos, move)]; };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** Una partida escrita con las letras de los libros en inglés. */
function read(text) {
  let game = newGame();
  for (const token of text.replace(/\d+\./g, ' ').split(/\s+/).filter(Boolean)) {
    const move = parseSan(game.pos, token, { lang: 'en' });
    assert.ok(move, token);
    game = play(game, move).game;
  }
  return game;
}

test('cada pieza con su letra, y dicho con palabras', () => {
  assert.deepEqual(both(START, 'g1f3'), ['Cf3', 'Caballo a f3']);
  assert.deepEqual(both(START, 'e2e4'), ['e4', 'Peón a e4']);
  assert.deepEqual(both('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1', 'f3e5'), ['Cxe5', 'Caballo a e5, come peón']);
  assert.deepEqual(both('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5'), ['exd5', 'Peón a d5, come peón']);
  assert.deepEqual(both('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6'), ['exd6', 'Peón a d6, come peón al paso']);
  assert.deepEqual(both('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1c1'), ['0-0-0', 'Enroque largo']);
  assert.deepEqual(both('5k2/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1g1'), ['0-0+', 'Enroque corto, jaque']);
  assert.deepEqual(both('3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7d8q'), ['exd8=D+', 'Peón a d8, come torre, se convierte en dama, jaque']);
  assert.deepEqual(both('8/P3k3/8/8/8/8/8/4K3 w - - 0 1', 'a7a8n'), ['a8=C', 'Peón a a8, se convierte en caballo']);
  assert.deepEqual(both('6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1', 'a1a8'), ['Ta8#', 'Torre a a8, jaque mate']);
  assert.deepEqual(both('4k3/8/8/8/8/8/3q4/4K3 w - - 0 1', 'e1d2'), ['Rxd2', 'Rey a d2, come dama']);
  const [pos, move] = one(START, 'g1f3');
  assert.equal(words(pos, move, { spell: true }), 'Caballo a efe tres');
  assert.equal(san(pos, move, { lang: 'en' }), 'Nf3');
  assert.equal(say('h8'), 'hache ocho');
});
test('cuando dos piezas iguales pueden ir, se dice cuál: columna, fila o las dos', () => {
  assert.deepEqual(both('4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1', 'b1d2'), ['Cbd2', 'Caballo de b1 a d2']);
  assert.deepEqual(both('4k3/8/8/R7/8/8/8/R3K3 w - - 0 1', 'a1a3'), ['T1a3', 'Torre de a1 a a3']);
  assert.equal(both('1k6/8/8/8/4Q2Q/8/8/K6Q w - - 0 1', 'h4e1')[0], 'Dh4e1', 'tres damas');
  assert.equal(both('4k3/8/8/8/1b6/2N5/8/4K1N1 w - - 0 1', 'g1e2')[0], 'Ce2', 'el otro está clavado: no hay duda');
  assert.equal(both('4k3/8/8/3p4/2P1P3/8/8/4K3 w - - 0 1', 'c4d5')[0], 'cxd5');
  assert.equal(both('4k3/8/8/3p4/2P1P3/8/8/4K3 w - - 0 1', 'c4d5')[1], 'Peón de c4 a d5, come peón');
});
test('leer lo escrito: cada jugada se escribe de una sola manera, y de ella se vuelve a la jugada', () => {
  let seen = 0;
  for (let n = 0; n < 25; n++) {
    randomGame(`escribir-${n}`, {
      max: 120,
      each({ pos }) {
        if (seen++ % 25) return;
        const moves = legalMoves(pos), texts = moves.map((move) => san(pos, move));
        assert.equal(new Set(texts).size, moves.length, texts.join(' '));
        moves.forEach((move, i) => assert.deepEqual(parseSan(pos, texts[i]), move));
        assert.equal(new Set(moves.map((move) => words(pos, move))).size, moves.length, 'dichas, tampoco se confunden');
      },
    });
  }
  const pos = at('r3k3/8/8/8/8/8/8/R3K2R w KQq - 0 1');
  for (const text of ['0-0', 'O-O', '0-0!']) assert.equal(parseSan(pos, text).castle, 'K');
  for (const bad of [null, undefined, 4, '', 'e5', 'Zz9', 'x'.repeat(500), '(((', '0-0-0-0']) assert.equal(parseSan(pos, bad), null);
});

test('una partida famosa, entera: Morphy en la ópera de París, 1858', () => {
  const game = read('1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8#');
  assert.deepEqual(game.end, { winner: 'w', reason: 'mate' });
  const list = history(game);
  assert.equal(list.length, 33);
  assert.deepEqual([list[21].n, list[21].color, list[21].san, list[21].words], [11, 'b', 'Cbd7', 'Caballo de b8 a d7']);
  assert.deepEqual([list[22].san, list[32].san, list[32].words], ['0-0-0', 'Td8#', 'Torre a d8, jaque mate']);
  assert.match(toPgn(game, { white: 'Paul Morphy', date: '1858.??.??' }), /\[White "Paul Morphy"\][\s\S]*\[Result "1-0"\][\s\S]*\n\n1\. e4 e5 2\. Nf3 d6 [\s\S]*12\. O-O-O Rd8[\s\S]*17\. Rd8# 1-0\n$/);
});
test('PGN: resultado, posición de partida, nombres raros y líneas cortas', () => {
  assert.match(toPgn(newGame()), /\[Result "\*"\]\n\[Termination "unterminated"\]\n\n\*\n$/);
  assert.match(toPgn(resign(go('e2e4'), 'w')), /1\. e4 0-1\n$/);
  assert.match(toPgn(flag(go('e2e4'), 'b')), /\[Termination "time forfeit"\]/);
  assert.match(toPgn(go('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')), /1\/2-1\/2\n$/);
  const fen = '4k3/8/8/8/8/8/p7/4K3 b - - 0 31', pgn = toPgn(go('a2a1q', fen));
  assert.ok(pgn.includes(`[SetUp "1"]\n[FEN "${fen}"]`));
  assert.match(pgn, /31\.\.\. a1=Q\+ \*\n$/);
  assert.ok(toPgn(newGame(), { white: 'Ana "la\\torre"\n[Black "x"]' }).includes('[White "Ana \\"la\\\\torre\\" [Black \\"x\\"]"]'), 'un apodo no puede colar otra línea');
  const long = toPgn(randomGame('larga', { max: 200 }));
  assert.ok(long.split('\n').every((line) => line.length < 80));
});
