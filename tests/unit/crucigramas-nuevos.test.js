// Los mapas nuevos (docs/CRUCIGRAMAS.md §14): no mueven nada de lo publicado, no repiten palabras, se montan de uno en uno y no salen hasta estar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CROSSWORDS, CROSSWORD_MAP_IDS, boardText } from '../../shared/crosswords.js';
import { dayDiff } from '../../server/lib/dates.js';
import { loadCrosswords } from '../../server/lib/crosswordContent.js';
import { buildMessage, messageShelf } from '../../server/lib/messagePuzzle.js';
import { FIRST_MAPS, NEW_MAPS, readBanks } from '../../tools/crosswords/bank.mjs';
import { BUILD, buildNewMap, buildPuzzles, checkPuzzles, mountedBanks, stringify } from '../../tools/crosswords/build.mjs';
import { Taken, checkRepeats, publishedWords, readExceptions, relation } from '../../tools/crosswords/repetidas.mjs';
import { openReservations } from '../../tools/crosswords/reservas.mjs';
import { makeBanks, writeCrosswords } from '../fixtures/crosswords.js';

const root = join(import.meta.dirname, '../..'), content = join(root, 'content');
const read = (file) => JSON.parse(readFileSync(join(content, file), 'utf8'));
const puzzles = read('crosswords.puzzles.json'), giants = read('crosswords.giants.json');
const real = readBanks(join(content, 'crosswords')).banks, first = Object.fromEntries(FIRST_MAPS.map((id) => [id, real[id]]));
const CUT = dayDiff(BUILD.dailyStart, BUILD.dailyAgain);
const hash = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);
const temp = (t) => { const dir = mkdtempSync(join(tmpdir(), 'tg-nuevos-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };

test('lo publicado no cambia nunca: hay partidas a medias, también de un gigante', () => {
  // Las huellas del 25-dic-2026. Si esta prueba falla, no la «arregles»: lo que se ha montado borraría tableros a medias.
  assert.deepEqual({
    mapas: hash(FIRST_MAPS.map((id) => puzzles.maps[id])), gigantes: hash(FIRST_MAPS.map((id) => giants.maps[id])), diario: hash([puzzles.daily.start, puzzles.daily.list.slice(0, CUT)]), enLinea: hash(puzzles.online),
  }, { mapas: 'bf164e37f6a6f4b4', gigantes: '3989148e36d16c4d', diario: 'e712e5a1c9a63a43', enLinea: '6599347e5e494dc8' });
  assert.deepEqual([BUILD.dailyAgain, CUT], ['2027-02-01', 62]);
});

test('los mapas nuevos montados no repiten ninguna palabra, ni entre ellos ni con lo de antes, ni una variante', () => {
  assert.deepEqual(checkRepeats(mountedBanks(real, puzzles), { puzzles, giants }).errors, []);
});

test('con los ocho nuevos: los doce de siempre, el diario hasta el 31 de enero y lo de en línea salen igual, y el diario de después tarda más en repetir', () => {
  const all = { ...first, ...makeBanks(NEW_MAPS) }, before = buildPuzzles(first), after = buildPuzzles(all);
  assert.deepEqual(Object.keys(after.maps), [...CROSSWORD_MAP_IDS], 'los nuevos, detrás');
  for (const id of FIRST_MAPS) assert.deepEqual(after.maps[id], before.maps[id], id);
  assert.deepEqual(after.online, before.online);
  assert.deepEqual(after.daily.list.slice(0, CUT), before.daily.list.slice(0, CUT));
  assert.notDeepEqual(after.daily.list.slice(CUT), before.daily.list.slice(CUT));
  assert.equal(after.daily.list.length, BUILD.dailyDays);
  assert.deepEqual(checkPuzzles(all, after).errors, []);
  assert.deepEqual(JSON.parse(stringify(after)), after);
  // días que tarda en volver una palabra, contando solo las vueltas de después del 1 de febrero: con los de prueba y con los de verdad
  const back = ({ daily }) => { const last = new Map(), out = []; daily.list.forEach((p, i) => { for (const key of [p.s, ...p.r.map(([w]) => w)].map(boardText)) { if (i >= CUT && last.has(key)) out.push(i - last.get(key)); last.set(key, i); } }); return out.sort((a, b) => a - b); };
  const [was, now, live] = [before, after, puzzles].map(back), median = (list) => list[Math.floor(list.length / 2)];
  for (const list of [now, live]) assert.ok(list[0] > 120 && median(list) > median(was) * 1.9 && list.length < was.length * 0.8, `antes ${was.length} vueltas (desde ${was[0]}, mediana ${median(was)}); ahora ${list.length} (desde ${list[0]}, mediana ${median(list)})`);
  // los veinte mundos salen parecido, y nunca el mismo dos días seguidos
  const worlds = puzzles.daily.list.slice(CUT).map((p) => p.m), times = CROSSWORD_MAP_IDS.map((id) => worlds.filter((m) => m === id).length);
  assert.ok(Math.min(...times) >= 13 && Math.max(...times) <= 20 && worlds.every((m, i) => m !== (worlds[i - 1] ?? puzzles.daily.list[CUT - 1].m)), times.join(' '));
  // solo con algunos nuevos, el diario no se toca: si no, cambiaría cada vez que se acabara un mapa
  const some = buildPuzzles({ ...first, castillo: all.castillo });
  assert.deepEqual([some.daily, some.maps.castillo], [before.daily, after.maps.castillo]);
  assert.deepEqual(buildNewMap('castillo', all.castillo), after.maps.castillo, 'montado suelto, lo mismo');
});

test('un mapa nuevo sin montar no sale ni estorba, aunque su banco esté a medio escribir; montado, aparece', (t) => {
  const dir = temp(t), warns = [], log = { warn: (m) => warns.push(m) }, file = join(dir, 'crosswords/castillo.json');
  writeCrosswords(dir);
  writeFileSync(file, '{ "id": "castillo", "words": [ { "w": "TRO');
  const without = loadCrosswords(dir, log);
  assert.deepEqual([without.maps, without.get('castillo-01'), without.get('g-castillo'), warns], [[...FIRST_MAPS], null, null, []]);
  const { banks, missing, pending } = readBanks(join(dir, 'crosswords'));
  assert.deepEqual([Object.keys(banks), missing, pending], [[...FIRST_MAPS], [], [...NEW_MAPS]]);
  const { castillo } = makeBanks(['castillo']), built = JSON.parse(readFileSync(join(dir, 'crosswords.puzzles.json'), 'utf8'));
  writeFileSync(file, JSON.stringify(castillo));
  assert.equal(loadCrosswords(dir, log).maps.length, 12, 'con banco y sin montar, tampoco');
  built.maps.castillo = buildNewMap('castillo', castillo);
  writeFileSync(join(dir, 'crosswords.puzzles.json'), JSON.stringify(built));
  const withIt = loadCrosswords(dir, log);
  assert.deepEqual([withIt.maps, withIt.get('castillo-20').n, withIt.experts.has('castillo'), warns], [[...FIRST_MAPS, 'castillo'], 20, false, []]);
  assert.equal(withIt.get('pirata-07').rev, without.get('pirata-07').rev);
});

test('mensajes: los de los doce fondos de siempre salen igual con mapas nuevos; con un fondo nuevo, llevan palabras suyas', () => {
  const extra = read('crosswords/extra.json'), old = messageShelf({ ...first, extra }), now = messageShelf({ ...first, extra, castillo: makeBanks(['castillo']).castillo });
  for (const [i, map] of FIRST_MAPS.entries()) { const p = { message: 'Feliz cumpleaños', clues: i % 2 ? 'easy' : 'hard', map, seed: i }; assert.deepEqual(buildMessage(now(map), p), buildMessage(old(map), p), map); }
  const { ok, board } = buildMessage(now('castillo'), { message: 'Nos vemos', clues: 'easy', map: 'castillo', seed: 1 });
  assert.ok(ok && board.h.flatMap((sheet) => sheet.r).some((row) => row.length === 2));
});

test('variantes: plural, femenino, diminutivo y derivadas; las que solo empiezan igual, no', () => {
  for (const [a, b] of [['GATO', 'GATA'], ['AVIÓN', 'AVIONES'], ['LUZ', 'LUCES'], ['CASA', 'CASITA'], ['PINTOR', 'PINTURA'], ['PINTAR', 'PINTURA'], ['BRUJA', 'BRUJAS'], ['CABALLERO', 'CABALLO'], ['GALLINERO', 'GALLINA'], ['PANADERO', 'PANADERÍA'], ['LEÑADOR', 'LEÑA'], ['COCINA', 'COCINERA'], ['COPILOTO', 'PILOTO'], ['EMBARQUE', 'EMBARCADERO'], ['VELOZ', 'VELOCIDAD'], ['LEAL', 'LEALTAD'], ['ESPEJO', 'ESPEJISMO']]) assert.equal(relation(a, b), 'variante', `${a} ${b}`);
  for (const [a, b] of [['CAMPANA', 'CAMPAMENTO'], ['TRONO', 'TRONCO']]) assert.equal(relation(a, b), 'parecida', `${a} ${b}`);
  for (const [a, b] of [['CARTA', 'CARPA'], ['TREN', 'TRENZA'], ['LUZ', 'LUNA'], ['CAÑA', 'CANA']]) assert.notEqual(relation(a, b), 'variante', `${a} ${b}`);
  assert.equal(relation('JAMÓN', 'jamon'), 'igual');
  const taken = new Taken();
  publishedWords(puzzles, giants).forEach((entry) => taken.add(entry));
  assert.ok(taken.clashes('TESOROS').some((c) => c.kind === 'variante' && c.key === 'TESORO'));
});

test('la comprobación de repetidas ve las de fila, secreta y gigante, y admite tres con su motivo', () => {
  const bank = (id, words, more = {}) => ({ id, words: words.map((w, i) => ({ w, z: 1, e: `${id} ${i} uno`, h: `${id} ${i} dos` })), secrets: [], ...more });
  const errors = (banks, exceptions = {}) => checkRepeats({ ...first, ...banks }, { puzzles, giants, exceptions }).errors;
  assert.deepEqual(errors({ castillo: bank('castillo', ['TRACTOR']) }), []);
  assert.match(errors({ castillo: bank('castillo', ['TESORO']) }).join(), /«TESORO» ya sale en/);
  assert.match(errors({ castillo: bank('castillo', ['TRACTOR'], { secrets: [{ w: 'REYES', z: 1, t: 'x' }] }) }).join(), /«REYES»/);
  assert.match(errors({ castillo: bank('castillo', ['TRACTOR']), granja: bank('granja', ['TRACTORES']) }).join(), /granja: «TRACTORES» es una variante de «TRACTOR», que ya sale en banco de castillo/);
  assert.match(errors({ granja: bank('granja', ['CERDO'], { giant: { words: [{ w: 'CERDITO', e: 'a', h: 'b' }] } }) }).join(), /CERDITO/, 'también dentro del mismo');
  const copied = bank('castillo', ['TRACTOR']); copied.words[0].e = first.pirata.words[0].e;
  assert.match(errors({ castillo: copied }).join(), /la pista «e» de TRACTOR es la de/);
  const con = [...new Set(errors({ castillo: bank('castillo', ['REY']) }).flatMap((e) => [/^castillo: «REY» ya sale/.test(e) ? 'REY' : /variante de «(\w+)»/.exec(e)[1]]))];
  const one = { con, tipo: 'repetida', motivo: 'sin él no hay castillo' };
  assert.deepEqual(errors({ castillo: bank('castillo', ['REY']) }, { castillo: { REY: one } }), []);
  assert.match(errors({}, { castillo: { A: one, B: one, C: one, D: one } }).join(), /4 repetidas/);
  assert.match(errors({}, { castillo: { A: { ...one, motivo: ' ' } } }).join(), /falta el motivo/);
  assert.ok(Object.values(readExceptions()).every((list) => Object.values(list).every((e) => Array.isArray(e.con) && ['parecida', 'repetida'].includes(e.tipo))));
});

test('reservas: rechaza lo cogido diciendo con qué choca, apunta los falsos parecidos y no deja más de tres repetidas', (t) => {
  const dir = temp(t), exceptionsFile = join(dir, 'excepciones.json'), book = openReservations({ file: join(dir, 'reservas.json'), exceptionsFile });
  writeFileSync(exceptionsFile, '{}');
  const [yes, no] = book.reserve('magia', ['CONJURO', 'TESORO']);
  assert.deepEqual([yes.ok, no.ok, no.bad[0].kind, no.bad[0].key], [true, false, 'igual', 'TESORO']);
  assert.equal(book.reserve('magia', ['conjuro'])[0].already, true, 'repetirla no pasa nada');
  const [other] = book.reserve('castillo', ['CONJUROS']);
  assert.deepEqual([other.ok, other.bad[0].where], [false, 'reservada para magia']);
  assert.equal(book.reserve('castillo', ['DRAGONES'], { similar: 'no vale: es el plural' })[0].ok, true, 'el motivo lo juzga quien revisa');
  assert.equal(book.reserve('castillo', ['TESORO'], { similar: 'es la misma' })[0].ok, false, 'la misma palabra no es un falso parecido');
  assert.deepEqual(book.reserve('castillo', ['REY', 'REINA', 'CORONA', 'ESPADA'], { repeat: 'imprescindible' }).map((one) => one.ok), [true, true, true, false]);
  const saved = readExceptions(exceptionsFile);
  assert.deepEqual([saved.castillo.REY.tipo, saved.castillo.DRAGONES.tipo, saved.castillo.ESPADA], ['repetida', 'parecida', undefined]);
  // de secreta, además, nada que ya salga en línea o en un diario de ahora
  const seen = boardText(puzzles.online[1].flatMap((p) => p.r).map(([w]) => w).find((w) => book.free([w])[0].bad.length === 0));
  assert.match(book.reserve('nieve', [seen], { kind: 'secreta' })[0].bad[0].where, /en línea/);
  assert.equal(book.reserve('nieve', [seen])[0].ok, true);
  assert.deepEqual(book.release('castillo', ['REY', 'NADA']), ['REY']);
  assert.equal(readExceptions(exceptionsFile).castillo.REY, undefined);
});

test('reservas: seis a la vez no pierden ni duplican ninguna', async (t) => {
  const dir = temp(t), file = join(dir, 'plan', 'reservas.json'), tool = join(root, 'tools/crosswords/reservas.mjs');
  mkdirSync(join(dir, 'plan'));
  // sílabas sin sentido: aquí no choca ninguna con nada, menos la que piden todos
  const word = (i, k) => ['ZUFJ', 'ZOWK', 'WUXG', 'KEZF', 'XIJD', 'GUWZ'][i] + ['BU', 'FI', 'GO', 'JU', 'KI', 'PO', 'VU', 'XO'][k];
  const run = (map, words) => new Promise((done) => spawn(process.execPath, [tool, 'reservar', map, ...words], { env: { ...process.env, CRUCI_RESERVAS: file }, stdio: 'ignore' }).on('exit', done));
  const codes = await Promise.all(NEW_MAPS.slice(0, 6).flatMap((map, i) => [run(map, [0, 1, 2, 3].map((k) => word(i, k))), run(map, ['ZUXAWI', ...[4, 5, 6, 7].map((k) => word(i, k))])]));
  const { mapas } = JSON.parse(readFileSync(file, 'utf8')), all = Object.values(mapas).flatMap((list) => Object.keys(list));
  assert.deepEqual([all.length, new Set(all).size, all.filter((w) => w === 'ZUXAWI').length], [6 * 8 + 1, 6 * 8 + 1, 1]);
  assert.equal(codes.filter((code) => code === 1).length, 5, 'los cinco que llegaron tarde a ZUXAWI lo saben');
});

test('veinte por mapa y ocho nuevos', () => { assert.deepEqual([FIRST_MAPS.length, NEW_MAPS.length, CROSSWORDS.perMap], [12, 8, 20]); });
