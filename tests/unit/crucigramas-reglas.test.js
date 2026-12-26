// Reglas puras de los crucigramas (shared/crosswords.js) y tablero (server/lib/crosswordBoard.js). docs/CRUCIGRAMAS.md §6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CROSSWORDS, CROSSWORD_MAPS, CROSSWORD_PRIZES, HELPS, HELP_IDS, HELP_RULES, HELP_SOURCES, LETTERS, ROW_COINS, ROW_XP, boardLayout, boardText, checkWord, clueLevel, crosswordPrize,
  crosswordStars, barHelp, doneToOpenMap, mapOpen, mapPuzzleId, onlyLetters, parsePuzzleId, zoneOpen,
} from '../../shared/crosswords.js';
import { boardDone, boardFits, boardStars, boardView, helpBlocked, newBoard, ownRows, tryWord, trySecret, useHelp } from '../../server/lib/crosswordBoard.js';
import { createRng } from '../../server/lib/rng.js';

/** ALA / MAR / SOL… con la secreta AMO: cada fila lleva su letra en la columna. */
const PUZZLE = Object.freeze({
  id: 'pirata-01', kind: 'map', map: 'pirata', zone: 1, n: 1, tier: 0, rev: 'aaaa', col: 2, cols: 7, secret: { w: 'ÁMO', key: 'AMO', t: '¡Bien!' },
  rows: [
    { w: 'CAÑÓN', key: 'CAÑON', at: 1, start: 1, e: 'fácil 1', h: 'reto 1', x: 'dato', img: 'dibujo:canon' },
    { w: 'PLOMO', key: 'PLOMO', at: 3, start: -1, e: 'fácil 2', h: 'reto 2', x: null, img: null },
    { w: 'LORO', key: 'LORO', at: 1, start: 1, e: 'fácil 3', h: 'reto 3', x: null, img: null },
  ],
});
const rng = () => createRng('x');
const view = (board, clues = 'easy') => boardView(PUZZLE, board, { clues, image: () => ({ src: '/img/q/0123456789ab.svg' }) });

test('las letras del tablero: sin tildes ni diéresis, y la Ñ es letra propia', () => {
  assert.equal(boardText('brújula'), 'BRUJULA');
  assert.equal(boardText('PINGÜINO'), 'PINGUINO');
  assert.equal(boardText('nin\u0303o'), 'NIÑO', 'también si la eñe llega en dos piezas (teclados de algún móvil)');
  assert.equal(onlyLetters(' Ca-ña 2 '), 'CAÑA');
  assert.equal(LETTERS.length, 27);
  assert.equal(LETTERS[LETTERS.indexOf('N') + 1], 'Ñ');
});

test('comprobar una palabra: las buenas se quedan y las malas se borran', () => {
  assert.deepEqual(checkWord('CAÑÓN', 'cañon'), { ok: true, cells: [...'CAÑON'] });
  assert.deepEqual(checkWord('CAÑÓN', 'CANON'), { ok: false, cells: ['C', 'A', null, 'O', 'N'] }, 'una N no vale por una Ñ');
  assert.equal(checkWord('CAÑÓN', 'CAÑO'), null, 'a medias no cuenta como intento');
});

test('identificadores', () => {
  assert.equal(mapPuzzleId('pirata', 7), 'pirata-07');
  assert.deepEqual(parsePuzzleId('pirata-07'), { kind: 'map', map: 'pirata', n: 7, zone: 2 });
  assert.deepEqual(parsePuzzleId('d-2027-01-15'), { kind: 'daily', day: '2027-01-15' });
  for (const id of [1, 9, 10, 12, 99, 100, 123456]) assert.deepEqual(parsePuzzleId(`m-${id}`), { kind: 'message', id }, `m-${id}`);   // los de dos cifras no son un nivel de mapa
  for (const no of ['m-', 'm-0', 'm-01', 'm-1a']) assert.equal(parsePuzzleId(no), null, no);
  assert.deepEqual(parsePuzzleId('o-2-031'), { kind: 'online', level: 2, n: 31 });
  for (const bad of ['pirata-00', 'pirata-21', 'luna-01', 'd-2027-1-5', 'o-4-001', '', null, undefined, 7, '__proto__-01']) assert.equal(parsePuzzleId(bad), null, String(bad));
});

test('la colocación deja la columna secreta recta', () => {
  assert.deepEqual(boardLayout([{ at: 0, len: 4 }, { at: 5, len: 7 }, { at: 2, len: 8 }]), { col: 5, cols: 11, starts: [5, 0, 3] });
});

test('estrellas y precio de las ayudas', () => {
  assert.deepEqual([0, 2, 3, 5, 6].map((helps) => crosswordStars({ helps })), [3, 3, 2, 2, 1]);
  assert.deepEqual([1, 2].map((told) => crosswordStars({ told })), [2, 1]);
  assert.ok(Object.values(HELPS).every((h) => h.price > 0), 'ninguna ayuda es gratis');
  assert.deepEqual([0, 1, 2, 3, 6, 18, 21].map(barHelp), [null, null, null, 'letter', 'sweep', 'word', 'letter'], 'la barra da una cada 3, por turnos');
  assert.ok(HELP_SOURCES.bar.every <= 3, 'con más, jugando uno al día se pasarían tres días sin ganar ninguna (§6.12)');
  for (const { lot = {} } of Object.values(HELP_SOURCES)) assert.ok(Object.keys(lot).every((id) => HELP_IDS.includes(id)));
});

test('pista según el curso, y lo que se elija en Ajustes', () => {
  assert.deepEqual([1, 3, 4, 6].map((g) => clueLevel(g)), ['easy', 'easy', 'hard', 'hard']);
  assert.equal(clueLevel(6, 'easy'), 'easy');
  assert.equal(clueLevel(1, 'hard'), 'hard');
});

test('premios: una sola vez, y repetir solo paga las estrellas nuevas', () => {
  const base = { kind: 'map', tier: 1, rows: 6, own: 6 };
  const first = crosswordPrize({ ...base, stars: 2 });
  assert.deepEqual([first.coins, first.xp, first.paidStars], [6 * ROW_COINS[1] + 20, 6 * ROW_XP[1] + CROSSWORD_PRIZES.xpDone, 2]);
  assert.deepEqual(crosswordPrize({ ...base, stars: 2, paid: true, paidStars: 2 }).coins, 0);
  const better = crosswordPrize({ ...base, stars: 3, paid: true, paidStars: 2, secretHidden: 6 });
  assert.deepEqual([better.coins, better.xp, better.paidStars], [10, 0, 3], 'ni filas, ni secreta, ni experiencia otra vez');
  const told = crosswordPrize({ ...base, own: 2, stars: 1 });
  assert.deepEqual([told.coins, told.xp, told.paidStars], [0, 0, 0], 'si casi todo lo ha dicho Lumi, no paga… y se puede cobrar repitiéndolo');
  assert.equal(crosswordPrize({ ...base, stars: 3, secretHidden: 99 }).parts.secret, CROSSWORD_PRIZES.secretMax);
});

test('premios del diario y de lo que envía un amigo', () => {
  const daily = { kind: 'daily', tier: 1, rows: 6, own: 6, stars: 3 };
  const today = crosswordPrize({ ...daily, onTime: true });
  assert.deepEqual([today.bonusCoins, today.gameCoins], [CROSSWORD_PRIZES.dailyCoins, 0], 'paga fijo, como el Reto diario');
  assert.equal(crosswordPrize(daily).bonusCoins, 0, 'uno atrasado paga como los demás');
  assert.ok(crosswordPrize(daily).coins < today.coins);
  const sent = { kind: 'sent', tier: 0, rows: 5, own: 5, stars: 3 };
  assert.deepEqual([crosswordPrize({ ...sent, sentPaid: true }).coins, crosswordPrize({ ...sent, sentPaid: true }).xp], [10, 40]);
  assert.deepEqual([crosswordPrize(sent).coins, crosswordPrize(sent).xp], [0, 0], 'gastados los pagos del día');
  assert.equal(crosswordPrize({ ...sent, sentPaid: true, paid: true }).coins, 0);
});

test('se abre jugando: mapas por el total, zonas con 4 de 5', () => {
  assert.deepEqual([1, 3, 4, 12, 13, 20].map(doneToOpenMap), [0, 0, 8, 72, 80, 136]);
  assert.equal(mapOpen(4, 7), false);
  assert.equal(mapOpen(4, 8), true);
  assert.equal(zoneOpen(1, [0, 0, 0, 0]), true);
  assert.equal(zoneOpen(2, [3, 0, 0, 0]), false);
  assert.equal(zoneOpen(2, [4, 0, 0, 0]), true);
  assert.equal(zoneOpen(4, [5, 5, 3, 0]), false);
  for (const { order } of CROSSWORD_MAPS.slice(CROSSWORDS.mapsOpen)) assert.ok(doneToOpenMap(order) <= (order - 1) * CROSSWORDS.donePerZone * 3, `${order}: nadie necesita acabar todo lo anterior`);
  assert.deepEqual(CROSSWORD_MAPS.slice(0, 12).map((map) => map.id), ['barrio', 'campamento', 'atracciones', 'pirata', 'abuela', 'hotel', 'teatro', 'detectives', 'puerto', 'jardin', 'jugueteria', 'robots'], 'los de siempre no cambian de sitio: hay partidas a medias');
  assert.deepEqual([CROSSWORD_MAPS.length, new Set(CROSSWORD_MAPS.map((map) => map.id)).size], [20, 20]);
});

test('tablero: acertar filas destapa la secreta, y nada de la solución sale antes', () => {
  const board = newBoard(PUZZLE);
  const before = JSON.stringify(view(board));
  for (const word of ['CAÑ', 'PLOMO', 'LORO', 'AMO', 'ÁMO', 'canon']) assert.ok(!before.includes(word), word);
  assert.equal(tryWord(PUZZLE, board, 0, 'CAÑO').status, 'length');
  assert.equal(tryWord(PUZZLE, board, 0, 'canon').status, 'wrong');
  assert.deepEqual(view(board).rows[0].cells, ['C', 'A', null, 'O', 'N']);
  assert.deepEqual([view(board).rows[0].word, view(board).rows[0].fact], [null, null]);
  assert.equal(tryWord(PUZZLE, board, 0, 'XXÑXX').status, 'right', 'lo ya destapado manda');
  assert.equal(tryWord(PUZZLE, board, 0, 'CAÑON').status, 'done');
  assert.deepEqual([view(board).rows[0].word, view(board).rows[0].fact], ['CAÑÓN', 'dato']);
  assert.deepEqual(view(board).secret.letters, ['A', null, null]);
  tryWord(PUZZLE, board, 1, 'plomo'); tryWord(PUZZLE, board, 2, 'loro');
  const end = view(board);
  assert.deepEqual([end.done, end.secret.known, end.secret.guessed, end.secret.word, end.stars], [true, true, false, 'ÁMO', 3]);
  assert.equal(ownRows(board), 3);
});

test('tablero: ayudas', () => {
  const board = newBoard(PUZZLE);
  assert.equal(useHelp(PUZZLE, board, 'column', 0, { rng: rng() }).cell, 1);
  assert.equal(helpBlocked(PUZZLE, board, 'column', 0), 'useless');
  useHelp(PUZZLE, board, 'sweep', 0, { rng: rng() });
  assert.equal(board.rows[0].removed.length, HELP_RULES.sweepLetters);
  assert.ok([...board.rows[0].removed].every((c) => !'CAÑON'.includes(c)));
  assert.equal(helpBlocked(PUZZLE, board, 'sweep', 0), 'useless');
  assert.equal(useHelp(PUZZLE, board, 'letter', 0, { cell: 3, rng: rng() }).cell, 3);
  assert.equal(useHelp(PUZZLE, board, 'letter', 0, { cell: 3, rng: rng() }).cell, 0, 'si esa ya está, la primera tapada');
  for (let i = 0; i < 2; i += 1) useHelp(PUZZLE, board, 'letter', 0, { rng: rng() });
  assert.equal(board.rows[0].by, 'help', 'completada a base de ayudas: no es una fila propia');
  assert.equal(helpBlocked(PUZZLE, board, 'letter', 0), 'done');
  assert.equal(board.helps, 6);
  useHelp(PUZZLE, board, 'word', 1, { rng: rng() });
  assert.deepEqual([board.rows[1].by, board.told, board.helps, boardStars(board)], ['lumi', 1, 6, 1]);
  assert.equal(ownRows(board), 0);
});

test('tablero: adivinar la secreta antes de tiempo', () => {
  const board = newBoard(PUZZLE);
  tryWord(PUZZLE, board, 0, 'cañon');
  assert.equal(trySecret(PUZZLE, board, 'AM').status, 'length');
  assert.equal(trySecret(PUZZLE, board, 'ALA').status, 'wrong');
  assert.deepEqual(view(board).secret.letters, ['A', null, null], 'fallar no enseña qué letras estaban bien');
  assert.deepEqual(trySecret(PUZZLE, board, 'ámo'), { status: 'right', hidden: 2 });
  assert.equal(trySecret(PUZZLE, board, 'AMO').status, 'known');
  assert.deepEqual(view(board).rows[1].cells, [null, null, null, 'M', null]);
  assert.equal(boardDone(board), false, 'quedan filas por acertar');
  const other = newBoard(PUZZLE);
  for (let i = 0; i < CROSSWORDS.secretTries; i += 1) trySecret(PUZZLE, other, 'ALA');
  assert.equal(trySecret(PUZZLE, other, 'AMO').status, 'spent');
});

test('tablero: se guarda como JSON y se sabe si aún encaja', () => {
  const board = newBoard(PUZZLE);
  tryWord(PUZZLE, board, 0, 'cañon');
  const back = JSON.parse(JSON.stringify(board));
  assert.deepEqual(back, board);
  assert.equal(boardFits(PUZZLE, back), true);
  assert.equal(boardFits({ ...PUZZLE, rev: 'bbbb' }, back), false);
  assert.equal(boardFits(PUZZLE, null), false);
  assert.ok(!JSON.stringify(newBoard(PUZZLE)).match(/PLOMO|LORO/), 'lo guardado no lleva la solución');
});
