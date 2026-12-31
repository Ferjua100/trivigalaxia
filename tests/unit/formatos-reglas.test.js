// Reglas de los formatos nuevos (shared/formats.js, docs/FORMATOS.md §2): normalizar, corregir lo escrito, respuesta en palabras y validar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partialPoints } from '../../shared/constants.js';
import { answerText, formatErrors, isWrittenNear, isWrittenRight, normalizeWritten, redundantAlternatives, rightAnswer, supportsFormats, timeFactor } from '../../shared/formats.js';
import { makeFormatQuestions } from '../fixtures/packs.js';

const number = (text, unit) => normalizeWritten('number', text, unit);
const text = (value) => normalizeWritten('text', value);

test('números: millares, decimales, signos, espacios y unidad, a la española', () => {
  const cases = {
    56: '56', ' 56 ': '56', '056': '56', '+56': '56', '1.000': '1000', '1 000': '1000', '1\u00a0000': '1000', '12.345.678': '12345678', '1.5': '1.5', '1,5': '1.5', '1,50': '1.5',
    '0.125': '0.125', '0,0': '0', '1,000': '1', '1.234,5': '1234.5', '1234.567': '1234.567', ',5': '0.5', '5,': '5', '35.000.': '35000', '2,25.': '2.25', '56.': '56', '-3': '-3', '−3': '-3', '– 3': '-3', '-0': '0', '１２': '12',
  };
  for (const [given, expected] of Object.entries(cases)) assert.equal(number(given), expected, given);
  for (const given of ['', ' ', '.', ',', '-', 'abc', '5a', '1,234.5', '1.23.4', '1,2,3', '1.2.3.', '1/2', '1e3', '0x10', '٥', 'NaN', 'Infinity', '--3']) assert.equal(number(given), '', `«${given}» no es un número`);
  assert.equal(number('56 cm', 'cm'), '56');
  assert.equal(number('56CM.', 'cm'), '56');
  assert.equal(number('9 cm2', 'cm²'), '9');
  for (const text of ['55º', '55 º', '55°', '55']) assert.equal(number(text, '°'), '55', text); // «º» es la del teclado español
  assert.deepEqual([number('2⁵'), number('25²'), number('9 cm²', 'cm²')], ['', '', '9'], 'un exponente no es una cifra más');
  assert.equal(number('56 m', 'cm'), '', 'otra unidad no vale');
  assert.equal(number('cm', 'cm'), '');
  assert.equal(normalizeWritten('number', 56), '', 'solo se leen textos');
  const long = `${'9'.repeat(30)},1`;
  assert.equal(number(long), `${'9'.repeat(30)}.1`, 'sin errores de coma flotante');
});

test('palabras: mayúsculas, tildes, signos, espacios y artículo; la ñ se conserva', () => {
  const cases = {
    'El  Perro': 'perro', '¡Camión!': 'camion', 'una casa.': 'casa', 'LAS FLORES': 'flores', 'the dog': 'dog', 'An apple': 'apple', 'la': 'la', ' a ': 'a', 'lana': 'lana',
    'pingüino': 'pinguino', 'Ñu': 'ñu', 'N\u0303u': 'ñu', 'it’s': "it's", 'pe\u200bz': 'pez', '\ud800x': 'x', '«Goya»': 'goya', '<': '<', '%': '%', 'el un perro': 'un perro',
  };
  for (const [given, expected] of Object.entries(cases)) assert.equal(text(given), expected, given);
  assert.notEqual(text('caña'), text('cana'));
  assert.equal(text('   '), '');
});

test('corregir lo escrito y «¡Casi!»', () => {
  const camion = { t: 'write', kind: 'text', a: 'camión', ok: ['autobús'] };
  for (const given of ['camion', 'CAMIÓN', 'un camión', 'el autobus']) assert.ok(isWrittenRight(camion, given), given);
  for (const given of ['', ' ', '¡!', 'coche', 'camiones']) assert.ok(!isWrittenRight(camion, given), given);
  for (const given of ['camon', 'camjon', 'camionn', 'xcamion', 'autovus']) assert.ok(isWrittenNear(camion, given), given);
  for (const given of ['camion', 'caimon', 'cami', 'coche', '', 'cmaion']) assert.ok(!isWrittenNear(camion, given), given);
  assert.ok(!isWrittenNear({ kind: 'text', a: 'gato' }, 'pato'), 'con menos de 5 letras no hay casi');
  const metres = { t: 'write', kind: 'number', a: '1.000', unit: 'm' };
  for (const given of ['1000', '1.000', '1000 m', '1000,0']) assert.ok(isWrittenRight(metres, given), given);
  assert.ok(!isWrittenRight(metres, '1,000') && !isWrittenNear(metres, '1001'));
  assert.deepEqual(redundantAlternatives({ kind: 'text', a: 'perro', ok: ['un perro', 'can', 'Can'] }), [0, 2]);
});

test('la preposición de la propia pregunta no estropea una respuesta buena', () => {
  const where = { t: 'write', kind: 'text', q: '¿En qué ciudad está la torre Eiffel?', a: 'París' };
  for (const given of ['París', 'en París', 'En  paris.']) assert.ok(isWrittenRight(where, given), given);
  for (const given of ['en', 'de París', 'en Roma', 'París en']) assert.ok(!isWrittenRight(where, given), given);
  assert.ok(isWrittenNear(where, 'en Pariz'));
  assert.ok(isWrittenRight({ kind: 'text', q: 'Mira la foto. ¿De qué sale la harina?', a: 'el trigo' }, 'del trigo'), 'contraída');
  assert.ok(!isWrittenRight({ kind: 'text', q: '¿Qué ciudad es?', a: 'París' }, 'en París'), 'solo si la pregunta la lleva');
  assert.ok(!isWrittenRight({ kind: 'number', q: '¿En qué año fue?', a: '1492' }, 'en 1492'), 'los números, solo cifras');
  assert.deepEqual(redundantAlternatives({ ...where, ok: ['en París', 'Paris de Francia'] }), [0]);
});

test('la respuesta en palabras, con la pregunta interna y con la pública', () => {
  const match = { t: 'match', l: ['Gallina', 'Vaca', 'Abeja'], r: ['Huevos', 'Leche', 'Miel'] };
  assert.equal(answerText(match, rightAnswer(match)), 'Gallina → Huevos · Vaca → Leche · Abeja → Miel');
  assert.equal(answerText(match, [1, null, 2]), 'Gallina → Leche · Abeja → Miel');
  assert.equal(answerText({ t: 'match', left: [{ text: 'Vaca' }, { text: 'Abeja' }], right: [{ text: 'Miel' }, { text: 'Leche' }] }, [1, 0]), 'Vaca → Leche · Abeja → Miel');
  const order = { t: 'order', o: ['12', '21', '35'] };
  assert.equal(answerText(order, rightAnswer(order)), '12 → 21 → 35');
  assert.equal(answerText(order, [2, 0, null]), '35 → 12');
  assert.equal(answerText({ t: 'write', kind: 'number', a: '56' }, '56'), '56');
  assert.equal(answerText({ t: 'write', kind: 'number', unit: 'cm' }, '56'), '56 cm');
  assert.equal(answerText({ t: 'write', kind: 'number', unit: 'cm' }, '56 cm'), '56 cm');
  assert.equal(answerText({ t: 'write', kind: 'number', unit: '°' }, '90'), '90°');
  assert.equal(answerText({ t: 'multiple', o: ['a', 'b', 'c', 'd'] }, 2), 'c');
  assert.equal(answerText({ t: 'truefalse' }, false), 'Falso');
  for (const t of ['multiple', 'truefalse', 'match', 'order', 'write']) assert.equal(answerText({ t }, null), '', `${t} sin contestar`);
});

test('tiempo, puntos por la parte acertada y capacidad del cliente', () => {
  assert.deepEqual(['multiple', 'truefalse', 'match', 'order', 'write'].map(timeFactor), [1, 1, 2.5, 2, 1.5]);
  assert.equal(partialPoints({ difficulty: 1, share: 0.5 }), 50);
  assert.equal(partialPoints({ difficulty: 2, share: 1 / 3 }), 50);
  assert.equal(partialPoints({ difficulty: 4, share: 0.75, doublePoints: true }), 376);
  assert.equal(partialPoints({ difficulty: 1, share: 0 }), 0);
  assert.ok(supportsFormats(1) && supportsFormats('1') && supportsFormats(2));
  for (const value of [undefined, null, 0, '', 'x', true, [1], {}]) assert.ok(!supportsFormats(value), String(value));
});

test('validar: las de prueba valen, y cada cosa que puede estar mal dice en qué campo', () => {
  const all = makeFormatQuestions('alfa');
  for (const q of all) assert.deepEqual(formatErrors(q), [], q.id);
  const sample = (t, kind) => all.find((q) => q.t === t && (!kind || q.kind === kind) && (t === 'write' || q.li || q.oi));
  const fields = (q, change) => formatErrors({ ...structuredClone(q), ...change }).map((e) => (e.index === undefined ? e.field : `${e.field}.${e.index}`));
  const match = sample('match'), order = sample('order'), word = sample('write', 'text'), amount = sample('write', 'number');
  assert.deepEqual(fields(match, { l: ['a', 'b'] }), ['l']);
  assert.deepEqual(fields(match, { l: undefined, r: null }), ['l', 'r']);
  assert.deepEqual(fields(match, { l: match.l.map(() => 'Igual') }), match.l.slice(1).map((_, i) => `l.${i + 1}`));
  assert.deepEqual(fields(match, { r: ['x'.repeat(29), ' b', '', 'd'].slice(0, match.r.length) }), ['r.0', 'r.1', 'r.2']);
  assert.deepEqual(fields({ ...match, li: undefined }, { l: ['a', 'b', 'c'], r: ['a', 'b', 'c', 'd'] }), ['r']);
  assert.deepEqual(fields(match, { li: match.li.slice(1) }), ['li']);
  assert.deepEqual(fields(match, { li: match.li.map(() => 'figura:1') }), match.li.slice(1).map((_, i) => `li.${i + 1}`));
  assert.deepEqual(fields(match, { q: 'x'.repeat(111) }), ['q']);
  assert.deepEqual(fields({ ...match, li: undefined }, { l: ['papa', 'papá', '<', '>'], r: ['1', '2', '3', '4'] }), [], 'las tildes y los signos distinguen');
  assert.deepEqual(fields(order, { o: ['a', 'b', 'c', 'd', 'e', 'f'] }), ['o']);
  assert.deepEqual(fields({ ...order, oi: undefined }, { o: ['a', 'b', 'A'] }), ['o.2']);
  assert.deepEqual(fields(order, { ends: ['Uno'] }), ['ends']);
  assert.deepEqual(fields(order, { ends: ['Uno', 'x'.repeat(15)] }), ['ends.1']);
  assert.deepEqual(fields(word, { kind: 'otro' }), ['kind']);
  assert.deepEqual(fields(word, { unit: 'cm' }), ['unit']);
  assert.deepEqual(fields(word, { a: '' }), ['a']);
  assert.deepEqual(fields(word, { ok: ['x'.repeat(25)] }), ['ok.0']);
  assert.deepEqual(fields(word, { ok: Array(9).fill('a') }), ['ok']);
  assert.deepEqual(fields(amount, { a: 'siete' }), ['a']);
  assert.deepEqual(fields(amount, { a: 7 }), ['a']);
  assert.deepEqual(fields(amount, { ok: ['siete'] }), ['ok.0']);
  assert.deepEqual(fields(amount, { unit: 'x'.repeat(11) }), ['unit']);
  assert.deepEqual(formatErrors({ t: 'multiple' }).map((e) => e.field), ['t']);
  assert.deepEqual(formatErrors(null).map((e) => e.field), ['t']);
});
