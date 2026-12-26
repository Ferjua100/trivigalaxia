// Un crucigrama para toda la clase (docs/DEBERES.md §13.7): lo que decide la pizarra sin preguntar al servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { solvedBoard, together } from '../../public/js/views/pizarra-crucigrama/juntos.js';

const row = (key, start, at, more) => ({ key, word: key, start, at, clue: `pista de ${key.length}`, other: null, image: null, fact: null, ...more });
const BOARD = { map: 'barrio', cols: 8, col: 2, secret: 'SOL', rows: [row('ISLA', 1, 1), row('CABO', -1 + 0, 3, { other: 'otra', fact: 'Un dato' }), row('LAGO', 2, 0, { word: 'LAGO' })] };

test('se escribe, se guardan las letras que valen y al final sale la palabra secreta', () => {
  const play = together(BOARD);
  assert.deepEqual([play.left, play.view().secret.letters, play.view().secret.word], [3, [null, null, null], null]);
  assert.ok(!/ISLA|CABO|LAGO|SOL/.test(JSON.stringify(play.view())), 'lo que falta no está en lo que se pinta');
  const wrong = play.word(0, 'IDEA');
  assert.deepEqual([wrong.outcome.status, wrong.board.rows[0].cells], ['wrong', ['I', null, null, 'A']]);
  const right = play.word(0, 'ISLA');
  assert.deepEqual([right.outcome.status, right.board.rows[0].done, right.board.rows[0].by, right.board.secret.letters], ['right', true, 'me', ['S', null, null]]);
  play.word(1, 'CABO');
  const end = play.show(2).board;
  assert.deepEqual([end.done, end.rows[2].by, end.rows[1].fact, end.secret.known, end.secret.word], [true, 'lumi', 'Un dato', true, 'SOL']);
});

test('se descubre letra a letra sin límite, y se cambia de pista si hay otra', () => {
  const play = together(BOARD);
  for (const cells of [['C', null, null, null], ['C', 'A', null, null], ['C', 'A', 'B', null]]) assert.deepEqual(play.letter(1).board.rows[1].cells, cells);
  assert.deepEqual([play.hasOther(0), play.hasOther(1)], [false, true]);
  assert.deepEqual([play.other(1).board.rows[1].clue, play.other(1).board.rows[1].clue], ['otra', 'pista de 4']);
  assert.equal(play.letter(1).board.rows[1].by, 'lumi', 'con la última, hecha');
  assert.equal(play.letter(1).outcome, null);
});

test('sin palabra secreta no hay columna ni nada que adivinar', () => {
  const plain = { map: 'barrio', cols: 4, col: null, secret: '', rows: BOARD.rows.map((one) => ({ ...one, start: 0, at: null })) }, view = together(plain).view();
  assert.deepEqual([view.secret, view.col], [null, null]);
  const solved = solvedBoard(BOARD);
  assert.deepEqual([solved.secret, solved.rows.every((one) => one.done), solved.rows[0].cells], [null, true, ['I', 'S', 'L', 'A']]);
});
