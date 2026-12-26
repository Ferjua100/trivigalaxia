// Crucigramas con tus palabras (docs/DEBERES.md §4.4): qué fila vale, cómo se lee lo pegado, cómo se monta la columna y qué se dice cuando no sale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGE } from '../../server/lib/messagePuzzle.js';
import { boardView, giftsAt, helpBlocked, newBoard, tryWord, trySecret, useHelp } from '../../server/lib/crosswordBoard.js';
import { openMessage } from '../../server/lib/messagePuzzle.js';
import { LONG_SECRETS, buildOwn, proposeSecret } from '../../server/lib/ownWords.js';
import { createRng } from '../../server/lib/rng.js';
import { boardText, onlyLetters } from '../../shared/crosswords.js';
import { OWN_WORDS, clueSays, readWords, rowProblems, wordsProblem, wordsText } from '../../shared/ownWords.js';
import { startTestServer } from '../helpers.js';
import { dayIn, newClass } from '../deberes-kit.js';

const RELIEF = [['meseta', 'llanura elevada'], ['valle', 'terreno bajo entre montañas'], ['afluente', 'río que desemboca en otro'], ['cabo', 'tierra que entra en el mar'], ['isla', 'tierra rodeada de agua'], ['cordillera', 'muchas montañas seguidas'], ['volcán', 'echa lava'], ['golfo', 'entrada grande del mar']].map(([word, clue]) => ({ word, clue }));
const row = (word, clue = 'una pista') => ({ word, clue }), codes = (rows) => rowProblems(rows).map((one) => one?.code ?? null);

test('cada fila dice lo que le pasa; las que están en blanco no cuentan', () => {
  assert.deepEqual(codes([row('Meseta'), row('ISLA'), row('pingüino'), row('año'), row(' '.repeat(2), '')]), [null, null, null, null, null]);
  assert.deepEqual(codes([row('sistema solar'), row('arco-iris'), row('mp3'), row('año😀'), row('мир'), row(''), row('y'), row('esternocleidomastoideo')]), ['letters', 'letters', 'letters', 'letters', 'letters', 'no_word', 'short', 'long']);
  assert.deepEqual(codes([row('río'), row('RIO'), row('mar', ''), row('lago', 'x'.repeat(OWN_WORDS.clueMax + 1))]), [null, 'repeated', 'no_clue', 'clue_long']);
  assert.equal(rowProblems([row('río'), row('RIO')])[1].text, 'Ya está en la fila 1.');
  assert.equal(rowProblems([row('esternocleidomastoideo')])[0].text, 'Tiene 22 letras y caben 14.');
  assert.ok(rowProblems([row('circunferencia'), row('multiplicación')]).every((one) => one === null), '14 letras caben');
  assert.equal(wordsProblem(RELIEF), null);
  assert.equal(wordsProblem(RELIEF.slice(0, 3)).text, 'Falta 1 palabra: van 4 como mínimo.');
  assert.equal(wordsProblem([]).text, 'Escribe de 4 a 12 palabras.');
  assert.equal(wordsProblem([...RELIEF, row('mar', '')]).text, 'Mira la fila 9: falta la pista.');
  assert.equal(wordsProblem(Array.from({ length: 13 }, (_, i) => row(`palabra${'abcdefghijklm'[i]}`))).code, 'many');
});

test('una pista no puede decir la palabra, tampoco en plural', () => {
  for (const [clue, word] of [['Un valle entre montañas', 'VALLE'], ['Hay dos valles', 'valle'], ['La luz', 'luces'], ['Las luces', 'luz'], ['El rio', 'río'], ['Un arbol', 'árboles']]) assert.equal(clueSays(clue, word), true, `${clue} · ${word}`);
  for (const [clue, word] of [['Sale de noche', 'luna'], ['Vallena', 'valle'], ['Es un ano', 'año'], ['Tienda de flores', 'floristería']]) assert.equal(clueSays(clue, word), false, `${clue} · ${word}`);
});

test('se pega una lista escrita de cualquier forma', () => {
  const read = (text) => readWords(text).rows.map(({ word, clue }) => `${word}|${clue}`);
  assert.deepEqual(read('meseta: llanura elevada\r\n\r\n1. Valle - terreno bajo\n• afluente = río que va a otro\n3) el cabo\tpunta de tierra\nisla (tierra rodeada de agua)\n«golfo» → entrada del mar.'),
    ['meseta|llanura elevada', 'Valle|terreno bajo', 'afluente|río que va a otro', 'cabo|punta de tierra', 'isla|tierra rodeada de agua', 'golfo|entrada del mar.']);
  assert.deepEqual(read('Conjunto de montañas: cordillera\nmeseta, llanura muy alta'), ['cordillera|Conjunto de montañas', 'meseta|llanura muy alta'], 'del revés y con coma');
  assert.deepEqual(read('meseta, valle, afluente'), ['meseta|', 'valle|', 'afluente|'], 'solo palabras');
  assert.deepEqual(read('meseta: alta; valle: bajo; cabo: punta'), ['meseta|alta', 'valle|bajo', 'cabo|punta'], 'todo seguido');
  assert.deepEqual(read('Palabra\tDefinición\nmeseta\tllanura: la elevada'), ['meseta|llanura: la elevada'], 'de una hoja de cálculo, con su cabecera');
  assert.deepEqual(read('meseta: 3 - 2 metros'), ['meseta|3 - 2 metros']);
  assert.deepEqual(read(' \n\n'), []);
  const many = readWords(Array.from({ length: 15 }, (_, i) => `p${i}: x`).join('\n'));
  assert.deepEqual([many.rows.length, many.left], [12, 3]);
  assert.ok(readWords('a'.repeat(200_000)).rows[0].word.length <= OWN_WORDS.paste);
  assert.equal(wordsText(RELIEF), 'MESETA, VALLE, AFLUENTE y 5 más');
  assert.equal(wordsText(RELIEF.slice(0, 2)), 'MESETA y VALLE');
});

const puzzleOf = (o) => { const got = buildOwn({ map: 'pirata', seed: 1, secret: '', ...o }); assert.ok(got.ok, got.text); return openMessage(null, got.board, { id: 'h-1' }); };

test('la columna dice la palabra secreta, cada palabra va una vez con su pista y siempre sale igual', () => {
  for (const [secret, words] of [['MONTAÑAS', [...RELIEF.filter((one) => one.word !== 'cordillera'), row('ñandú', 'ave que corre')]], ['LIBÉLULA', RELIEF], ['GRAN MEMORIA', [...'angulo resta fraccion cociente mitad circunferencia suma divisor resto multiplicacion triangulo'.split(' ')].map((one) => row(one))]]) {
    const o = { words, secret }, puzzle = puzzleOf(o);
    assert.equal(puzzle.rows.map(({ key, at }) => key[at]).join(''), onlyLetters(secret));
    assert.deepEqual(puzzle.rows.map(({ key }) => key).sort(), words.map(({ word }) => boardText(word)).sort());
    for (const { key, e, h, start, at } of puzzle.rows) { assert.equal(e, words.find((one) => boardText(one.word) === key).clue); assert.equal(e, h); assert.equal(start + at, puzzle.col); }
    assert.ok(puzzle.cols <= OWN_WORDS.lettersMax);
    assert.ok(puzzle.sheets.every(({ from, to }) => to - from <= MESSAGE.sheetRows));
    assert.deepEqual(puzzleOf(o), puzzle);
  }
});

test('si no sale, se dice qué falta de forma que se pueda arreglar', () => {
  const why = (words, secret) => { const got = buildOwn({ words, secret, map: 'pirata', seed: 1 }); assert.equal(got.ok, false, secret); return got; };
  const noN = why(RELIEF, 'MONTAÑAS');
  assert.equal(noN.letter, 'Ñ');
  assert.match(noN.text, /^Falta la Ñ\. Cambia [A-ZÁÉÍÓÚ]+ por una palabra que la lleve\.$/);
  assert.match(why(RELIEF.slice(0, 5), 'VOLCÁN').text, /^«VOLCÁN» tiene 6 letras y hay 5 palabras\. Falta 1: una con [VOC]\.$/);
  assert.equal(why(RELIEF, 'ISLA').text, '«ISLA» tiene 4 letras y hay 8 palabras. Sobran 4.');
  assert.equal(why(RELIEF, 'SOL').text, 'La palabra secreta lleva de 4 a 12 letras.');
  assert.match(why(RELIEF, 'KIWIKIWI').text, /^Con esas palabras no sale «KIWIKIWI»\. Prueba con otra\.$/);
  assert.equal(why([row('wwwwwwwwwwwwwa'), row('bwwwwwwwwwwwww'), row('cw'), row('dw')], 'ABCD').text, '«ABCD» no cabe con palabras tan largas. Prueba con otra.');
});

test('el juego propone una que sale y que las pistas no dicen; si no hay, va sin ella', () => {
  const pool = ['SECRETOS', 'LIBÉLULA', 'MONTAÑAS', 'CABALLOS'];
  const got = new Set(Array.from({ length: 12 }, (_, seed) => proposeSecret(RELIEF, { pool, seed })));
  assert.deepEqual([...got].sort(), ['CABALLOS', 'LIBÉLULA'], 'las que salen, y con otra semilla, otra');
  assert.equal(proposeSecret(RELIEF, { pool, seed: 1, avoid: ['La libélula y los caballos'] }), null, 'ni la del título');
  assert.equal(proposeSecret([...RELIEF.slice(1), row('ala', 'la tiene la libélula')], { pool: ['LIBÉLULA'], seed: 1 }), null);
  assert.ok(LONG_SECRETS.every((one) => { const n = onlyLetters(one).length; return n >= 10 && n <= 12; }));
  assert.equal(new Set(LONG_SECRETS).size, LONG_SECRETS.length);
});

test('sin palabra secreta: en su orden, sin columna, y con más de diez, en dos hojas', () => {
  const puzzle = puzzleOf({ words: RELIEF }), view = (board) => boardView(puzzle, board, { clues: 'easy', image: () => null, task: true });
  assert.deepEqual([puzzle.secret, puzzle.col, puzzle.rows.map(({ key }) => key)], [null, null, RELIEF.map(({ word }) => boardText(word))]);
  const board = newBoard(puzzle);
  assert.equal(view(board).secret, null);
  assert.deepEqual(trySecret(puzzle, board, 'algo'), { status: 'known' });
  assert.equal(helpBlocked(puzzle, board, 'column', 0), 'useless');
  for (let i = 0; i < 8; i += 1) assert.equal(tryWord(puzzle, board, i, RELIEF[i].word).status, 'right');
  assert.equal(view(board).done, true);
  const long = puzzleOf({ words: [...RELIEF, row('lago'), row('mar'), row('delta')] });
  assert.deepEqual(long.sheets.map(({ from, to }) => [from, to]), [[0, 6], [6, 11]]);
});

test('con una sola pista, la primera letra se puede pedir desde el principio, y la palabra tras dos', () => {
  const puzzle = puzzleOf({ words: RELIEF }), board = newBoard(puzzle), rng = createRng('x');
  assert.deepEqual(giftsAt(puzzle, board, 0), { clue: false, letter: true, word: false });
  for (let i = 0; i < 2; i += 1) { board.rows[0].letters = i + 1; useHelp(puzzle, board, 'letter', 0, { rng }); }
  assert.deepEqual(giftsAt(puzzle, board, 0), { clue: false, letter: false, word: true });
  const two = { rows: [{ e: 'a', h: 'b' }] };
  assert.deepEqual(giftsAt(two, { rows: [{ by: null, tries: 0 }] }, 0), { letter: false, word: false }, 'los de siempre, igual');
});

test('la receta: se limpia, la propuesta queda escrita y el título no la descubre', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const klass = await newClass(srv), user = srv.services.users.getById(klass.teacher.id), { recipe, build } = srv.services.assignments.parts;
  const check = (task, more = {}, how) => recipe.check(user, { groupIds: [klass.group.id], due: { day: dayIn(srv, 5) }, tasks: [{ kind: 'crossword', words: RELIEF, ...task }], ...more }, how), one = (...args) => check(...args).tasks[0];
  const auto = one({ auto: true, seed: 4 });
  assert.equal(onlyLetters(auto.secret).length, 8);
  assert.deepEqual([auto.words[6], auto.clues, auto.auto], [{ word: 'VOLCÁN', clue: 'echa lava' }, 'auto', true]);
  assert.equal(one({ ...auto }).secret, auto.secret, 'la que se ha visto se queda');
  assert.notEqual(one({ ...auto }, { title: `Hoy, ${auto.secret}` }).secret, auto.secret, 'y si el título la dice, sale otra');
  assert.throws(() => check({ secret: 'LIBÉLULA' }, { title: 'La libélula' }), (e) => e.details.reason === 'secret_in_text');
  assert.equal(one({ words: [...RELIEF, { word: '', clue: ' ' }] }).words.length, 8);
  assert.throws(() => check({ words: [...RELIEF.slice(0, 5), { word: 'mal puesta', clue: 'x' }] }), (e) => e.status === 400 && e.details.reason === 'words' && e.details.row === 5);
  // un borrador puede estar a medias
  assert.deepEqual(one({ words: [{ word: 'meseta' }, { clue: 'algo' }], auto: true }, {}, { draft: true }).words, [{ word: 'MESETA', clue: '' }, { word: '', clue: 'algo' }]);
  assert.throws(() => check({ words: [] }, {}, { kept: true }), (e) => e.status === 400);
  assert.throws(() => check({ words: Array(40).fill(row('a')) }, {}, { draft: true }), (e) => e.status === 400);
  // ver antes: lo mismo que se manda
  const clean = check({ secret: 'LIBÉLULA' }), made = build.build(user, clean), seen = build.preview(user, clean);
  assert.deepEqual([made.tasks[0].total, made.tasks[0].config.secret, made.tasks[0].config.words, Object.keys(made.tasks[0].content.boards)], [8, true, 8, ['easy']]);
  assert.deepEqual([seen.tasks[0].letters, seen.tasks[0].rows.map(({ word }) => word)], [8, made.tasks[0].content.boards.easy.h[0].r.map(([w]) => w)]);
  assert.throws(() => build.build(user, check({ secret: 'MONTAÑAS' })), (e) => e.status === 409 && e.details.reason === 'secret_not_possible' && e.details.letter === 'Ñ');
  assert.equal(build.preview(user, check({ words: [...RELIEF.slice(1), { word: 'culo', clue: 'parte del cuerpo' }], auto: true })).warnings.some(({ code }) => code === 'secret'), true, 'solo se avisa');
  assert.notEqual(recipe.signatureOf(clean), recipe.signatureOf(check({ secret: 'LIBÉLULA', words: [...RELIEF.slice(0, 7), row('gola')] })));
});
