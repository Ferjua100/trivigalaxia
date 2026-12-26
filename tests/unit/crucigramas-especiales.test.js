// Nivel experto y gigantes (docs/CRUCIGRAMAS.md §13): identificadores, reglas, comprobaciones del banco, montaje y carga.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CROSSWORD_MAP_IDS, EXPERT_PRIZES, GIANT, GIANT_PRIZES, allowsHelps, allowsSending, boardText, crosswordPrize, crosswordStars, expertPuzzleId, giantFrame, giantPuzzleId,
  missingForExtras, parsePuzzleId, secretPrize,
} from '../../shared/crosswords.js';
import { findItem } from '../../shared/catalog.js';
import { boardView, newBoard, tryWord } from '../../server/lib/crosswordBoard.js';
import { readBanks } from '../../tools/crosswords/bank.mjs';
import { mountedBanks } from '../../tools/crosswords/build.mjs';
import { buildGiant, buildGiants, checkExpert, checkGiant, likeness, sizeOf, stringifyGiants } from '../../tools/crosswords/especiales.mjs';
import { loadCrosswords, testPuzzles, writeCrosswords } from '../fixtures/crosswords.js';
import { SAMPLE_GIANT, withSpecials, writeSpecials } from '../fixtures/crosswordSpecials.js';

const root = join(import.meta.dirname, '../..');
const has = (list, re) => assert.ok(list.some((m) => re.test(m)), `ninguno dice ${re}: ${JSON.stringify(list)}`);

test('identificadores: el gigante y el experto no se confunden con nada de lo que ya hay', () => {
  assert.equal(giantPuzzleId('pirata'), 'g-pirata');
  assert.equal(expertPuzzleId('pirata', 7), 'x-pirata-07');
  assert.deepEqual(parsePuzzleId('g-pirata'), { kind: 'giant', map: 'pirata' });
  assert.deepEqual(parsePuzzleId('x-pirata-07'), { kind: 'expert', map: 'pirata', n: 7, zone: 2, base: 'pirata-07' });
  for (const id of ['g-', 'g-luna', 'g-pirata-01', 'G-pirata', 'x-', 'x-pirata', 'x-pirata-21', 'x-pirata-00', 'x-x-pirata-07', 'x-g-pirata', 'x-d-2027-01-15', 'x-o-2-031', 'x-m-10', 'pirata']) assert.equal(parsePuzzleId(id), null, id);
  // lo que busca los de los mapas en la base de datos (GLOB) no los ve: así la versión anterior tampoco
  const levels = /^[a-z][a-z].*-[0-9][0-9]$/;
  for (const map of CROSSWORD_MAP_IDS) { assert.ok(!levels.test(giantPuzzleId(map))); assert.ok(!levels.test(expertPuzzleId(map, 20))); }
});

test('reglas: estrellas del gigante, corona del experto, cuándo se abren y dónde no valen', () => {
  assert.deepEqual([[0, 0], [5, 0], [6, 0], [0, 1], [10, 2], [11, 0], [0, 3]].map(([helps, told]) => crosswordStars({ helps, told }, 'giant')), [3, 3, 2, 2, 2, 1, 1]);
  assert.deepEqual([[2, 0], [3, 0], [5, 1], [6, 0]].map(([helps, told]) => crosswordStars({ helps, told })), [3, 2, 2, 1], 'las de siempre no cambian');
  assert.equal(crosswordStars({}, 'expert'), 1);
  assert.deepEqual([0, 19, 20].map(missingForExtras), [20, 1, 0]);
  assert.deepEqual(['map', 'daily', 'giant', 'expert'].map(allowsHelps), [true, true, true, false]);
  assert.deepEqual(['map', 'daily', 'giant', 'expert', 'online'].map(allowsSending), [true, true, false, false, false]);
});

test('premios: se pagan una vez; el experto, con una sola corona', () => {
  const giant = { kind: 'giant', tier: 1, rows: 16, own: 16 };
  const first = crosswordPrize({ ...giant, stars: 2, secretHidden: 16 });
  assert.deepEqual(first.parts, { rows: 16 * GIANT_PRIZES.rowCoins, stars: 2 * GIANT_PRIZES.coinsPerStar, secret: GIANT_PRIZES.secretMax, daily: 0, sent: 0 });
  assert.deepEqual([first.xp, first.paidStars], [16 * GIANT_PRIZES.rowXp + GIANT_PRIZES.xpDone, 2]);
  const better = crosswordPrize({ ...giant, stars: 3, paid: true, paidStars: 2, secretHidden: 16 });
  assert.deepEqual([better.coins, better.xp, better.paidStars], [GIANT_PRIZES.coinsPerStar, 0, 3], 'repetirlo solo paga la estrella nueva');
  assert.equal(crosswordPrize({ ...giant, own: 7, stars: 3 }).coins, 0, 'con menos de la mitad de las filas propias no paga');
  const crown = crosswordPrize({ kind: 'expert', tier: 1, rows: 7, own: 7, stars: 1, secretHidden: 7 });
  assert.deepEqual([crown.coins, crown.xp, crown.paidStars, crown.parts.secret], [7 * EXPERT_PRIZES.rowCoins + EXPERT_PRIZES.crownCoins, 7 * EXPERT_PRIZES.rowXp + EXPERT_PRIZES.xpDone, 1, 0]);
  const again = crosswordPrize({ kind: 'expert', tier: 1, rows: 7, own: 7, stars: 1, paid: true, paidStars: 1 });
  assert.deepEqual([again.coins, again.xp], [0, 0]);
  assert.deepEqual([secretPrize(9), secretPrize(18, 'giant'), secretPrize(9, 'expert')], [12, 30, 0]);
});

test('marcos: uno por mapa, que solo se gana con su gigante', () => {
  for (const map of CROSSWORD_MAP_IDS) assert.deepEqual(findItem('frame', giantFrame(map))?.obtain, { type: 'giant', value: map }, map);
});

// Un mapa pequeño, para ver cada regla por separado.
const entry = (w, more = {}) => ({ w, z: 1, e: `La fácil de ${w.length}`, h: `La de reto de ${w.length}`, ...more });
const list = [{ m: 'pirata', s: 'PLAYA', r: [['BARCO', 0], ['LORO', 1]] }];
const expert = (n, more = {}) => checkExpert('pirata', { words: [entry('BARCO', { e: 'Tiene velas y timón y viaja por el mar', h: 'El de papel flota en la bañera', n, ...more }), entry('LORO', { n: 'Repite chismes sin entenderlos' }), entry('REMO')] }, list);

test('experto: lo que no puede decir una pista «n»', () => {
  const good = expert('Va de puerto en puerto cargado de mercancías');
  assert.deepEqual([good.errors, good.warnings, good.missing, good.needed, good.written], [[], [], [], 2, 2]);
  has(expert('Un barco muy grande').errors, /dice la palabra/);
  has(expert('Los barcos lo son').errors, /dice la palabra/);
  has(expert('Donde duerme el loro del capitán').errors, /«n» dice «LORO»/);
  has(expert('Se queda varado en la playa').errors, /dice la secreta/);
  has(expert('Con velas y timón, viaja lejos').errors, /repite «e»/);
  has(expert('Flota aunque pese mucho en la bañera').errors, /repite «h»/);
  has(expert('x'.repeat(91)).errors, /91 caracteres/);
  has(expert('Va de puerto en puerto.').warnings, /punto final/);
  has(expert('Un barquero lo lleva').warnings.concat(expert('El barcazo aquel').errors), /familia/);
  assert.ok(likeness('Saltan y corren en el patio', 'Salta la comba en el patio').ratio >= 0.6);
});

test('experto: falta donde se usa, sobra donde no', () => {
  const lacking = expert(undefined);
  assert.deepEqual([lacking.errors, lacking.missing], [[], [{ id: 'pirata-01', words: ['BARCO'] }]]);
  const extra = checkExpert('pirata', { words: [entry('BARCO'), entry('LORO'), entry('REMO', { n: 'Sobra aquí' })] }, list);
  has(extra.errors, /REMO: lleva «n» y no sale/);
});

const giantWith = (change) => { const giant = structuredClone(SAMPLE_GIANT); change(giant); return checkGiant('pirata', { words: [], giant }, []); };

test('gigante: el de muestra está bien y cada regla salta', () => {
  assert.deepEqual(checkGiant('pirata', { words: [], giant: SAMPLE_GIANT }), { errors: [], warnings: [] });
  assert.equal(checkGiant('pirata', { words: [] }), null, 'sin escribir no es un error');
  has(giantWith((g) => { g.s = 'LA PLAZA'; }).errors, /tiene 7 letras/);
  has(giantWith((g) => { g.s = 'La plaza del barrio'; }).errors, /mayúsculas/);
  has(giantWith((g) => { g.s = 'EL SUPERMERCADO'; }).errors, /no se puede partir/);
  has(giantWith((g) => { g.t = ''; }).errors, /falta «t»/);
  has(giantWith((g) => { g.words.pop(); }).errors, /hay 15 palabras/);
  has(giantWith((g) => { [g.words[0], g.words[1]] = [g.words[1], g.words[0]]; }).errors, /fila 1 \(L\) SEMÁFORO: no lleva la «L»/);
  has(giantWith((g) => { g.words[0].w = 'LAVANDERÍA'; }).errors, /queda muy a un lado/);
  has(giantWith((g) => { g.words[1].w = 'SOPA'; }).errors, /tiene 4 letras/);
  has(giantWith((g) => { g.words[4] = { ...g.words[1], e: 'Otra', h: 'Otra más' }; }).errors, /repetida/);
  has(giantWith((g) => { g.words[1].e = 'Está al lado del tobogán'; }).errors, /TOBOGÁN: la dicen las pistas .* de «SEMÁFORO»/);
  has(giantWith((g) => { g.words[10].e = 'Está al lado del semáforo'; }).errors, /TOBOGÁN: sus pistas o su curiosidad dicen «SEMÁFORO»/);
  has(giantWith((g) => { g.words[1].x = 'En cada barrio hay varios.'; }).errors, /dicen «BARRIO», de la frase/);
  has(giantWith((g) => { g.words[1].h = 'Un semáforo de verdad'; }).errors, /dice la palabra/);
  has(giantWith((g) => { g.words[1].img = 'dibujo:x'; }).errors, /claves desconocidas img/);
  has(checkGiant('pirata', { words: [], giant: SAMPLE_GIANT }, [{ s: 'MOCHILA', r: [['COLUMPIOS', 0]] }]).errors, /COLUMPIO: ya sale en pirata-01/);
  has(checkGiant('pirata', { words: [], giant: SAMPLE_GIANT }, [{ s: 'MOCHILA', r: [] }]).errors, /es su secreta/);
});

test('gigante: el montaje es siempre el mismo, cabe, está centrado y se parte entre dos palabras', () => {
  const p = buildGiant('pirata', SAMPLE_GIANT);
  assert.deepEqual(buildGiant('pirata', structuredClone(SAMPLE_GIANT)), p);
  assert.deepEqual(p.h.map((sheet) => sheet.g), [[2, 5], [3, 6]]);
  const size = sizeOf(p), rows = p.h.flatMap((sheet) => sheet.r);
  assert.ok(size.columnas <= GIANT.maxCols && size.izquierda <= GIANT.maxSide && size.derecha <= GIANT.maxSide && size.hojas.every((n) => n <= GIANT.sheetRows), JSON.stringify(size));
  assert.equal(rows.map(([w, at]) => boardText(w)[at]).join(''), 'LAPLAZADELBARRIO');
  assert.deepEqual(rows[12], ['CARRETERA', 3], 'de sus tres erres, la que queda más en el centro');
});

test('carga: solo se ofrecen los mapas acabados, y nada roto impide arrancar', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-especiales-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const warns = [], log = { warn: (m) => warns.push(m) };
  writeCrosswords(dir);
  const before = loadCrosswords(dir, log);
  assert.deepEqual([[...before.giants], [...before.experts], before.get('g-barrio'), before.get('x-barrio-01'), warns], [[], [], null, null, []]);

  assert.deepEqual(writeSpecials(dir, ['barrio', 'pirata']), []);
  const all = loadCrosswords(dir, log), base = all.get('barrio-01'), hard = all.get('x-barrio-01'), giant = all.get('g-barrio');
  assert.deepEqual([[...all.giants], [...all.experts], warns], [['barrio', 'pirata'], ['barrio', 'pirata'], []]);
  assert.equal(all.get('barrio-01').rev, before.get('barrio-01').rev, 'escribir «n» no cambia la huella de los publicados');
  assert.deepEqual([hard.id, hard.kind, hard.base, hard.rev, hard.zone, hard.n], ['x-barrio-01', 'expert', 'barrio-01', base.rev, 1, 1]);
  assert.deepEqual([giant.id, giant.kind, giant.map, giant.rows.length, giant.sheets.length, giant.secret.t], ['g-barrio', 'giant', 'barrio', 16, 2, SAMPLE_GIANT.t]);
  assert.equal(all.get('x-hotel-01'), null);

  // lo que sale al navegador: ni la frase, ni las palabras, ni en experto las otras dos pistas
  for (const clues of ['easy', 'hard']) {
    const text = JSON.stringify(boardView(hard, newBoard(hard), { clues, image: () => 'dibujo' }));
    for (const row of base.rows) for (const said of [row.w, row.key, row.e, row.h]) assert.ok(!text.includes(`"${said}"`), said);
    assert.ok(text.includes('pista difícil') && !text.includes('"dibujo"'));
  }
  const board = newBoard(giant), text = JSON.stringify(boardView(giant, board, { clues: 'easy', image: () => null }));
  assert.ok(!/PLAZA|BARRIO|TOBOG|merendar/.test(text));
  giant.rows.forEach((row, i) => tryWord(giant, board, i, row.key));
  assert.deepEqual([boardView(giant, board, { clues: 'easy', image: () => null }).secret.word, boardView(giant, { ...board, helps: 5 }, { clues: 'easy', image: () => null }).stars], ['LA PLAZA DEL BARRIO', 3]);

  // un mapa a medio escribir, un gigante que ya no casa con su banco y un archivo ilegible
  const file = join(dir, 'crosswords/pirata.json'), bank = JSON.parse(readFileSync(file, 'utf8'));
  delete bank.words.find((q) => q.n).n; bank.giant.words.pop(); writeFileSync(file, JSON.stringify(bank));
  const some = loadCrosswords(dir, log);
  assert.deepEqual([[...some.giants], [...some.experts], some.maps.length], [['barrio'], ['barrio'], 12]);
  has(warns, /gigante de pirata/);
  writeFileSync(join(dir, 'crosswords.giants.json'), '{');
  assert.equal(loadCrosswords(dir, log).giants.size, 0);
});

test('montaje de todos: un gigante con errores no se monta ni estropea a los demás', () => {
  const { maps } = testPuzzles(), bank = (id, giant) => withSpecials({ id, words: [], secrets: [] }, maps[id], giant);
  const out = buildGiants({ barrio: bank('barrio'), pirata: bank('pirata', { ...SAMPLE_GIANT, t: '' }), hotel: bank('hotel', null) }, { maps });
  assert.deepEqual(Object.keys(out.giants.maps), ['barrio']);
  assert.ok(out.errors.length === 1 && out.errors[0].startsWith('pirata: gigante: falta «t»') && out.missing.includes('hotel'));
  assert.deepEqual(JSON.parse(stringifyGiants(out.giants)), out.giants);
  assert.deepEqual(JSON.parse(stringifyGiants({ version: 1, maps: {} })), { version: 1, maps: {} });
});

// ── lo escrito de verdad: vale a medias, pero lo que haya tiene que estar bien ──
const { banks } = readBanks(join(root, 'content/crosswords')), puzzles = JSON.parse(readFileSync(join(root, 'content/crosswords.puzzles.json'), 'utf8'));
for (const id of Object.keys(puzzles.maps)) {
  test(`contenido: experto y gigante de ${id}, sin errores en lo que haya`, () => {
    assert.deepEqual([...checkExpert(id, banks[id], puzzles.maps[id]).errors, ...(checkGiant(id, banks[id], puzzles.maps[id])?.errors ?? [])], []);
  });
}
test('contenido: los gigantes montados son los que salen de los bancos', () => {
  const file = join(root, 'content/crosswords.giants.json'), { giants } = buildGiants(mountedBanks(banks, puzzles), puzzles);
  assert.equal(existsSync(file) ? readFileSync(file, 'utf8') : stringifyGiants({ version: 1, maps: {} }), stringifyGiants(giants), 'móntalos con node tools/crosswords/build.mjs');
});
