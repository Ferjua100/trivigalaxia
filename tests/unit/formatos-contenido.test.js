// Contenido de los formatos nuevos (docs/FORMATOS.md §1): validador, carga junto a las demás y elección de preguntas (tope y reparto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isNewFormat } from '../../shared/formats.js';
import { loadPacks } from '../../server/services/packs.js';
import { formatCap, mixFormats, spreadFormats } from '../../server/services/questions.js';
import { topWrongAnswers } from '../../server/lib/answerStats.js';
import { kindOfPack, validateFormatPack } from '../../tools/validate-packs.mjs';
import { createTestContext, writeContentDir } from '../helpers.js';
import { TEST_IMAGES, makeFormatQuestions, makeImageQuestions, makeQuestions } from '../fixtures/packs.js';

const silent = { info() {}, warn() {}, error() {}, debug() {} };
const hasImage = (ref) => ref in TEST_IMAGES;
const isNew = (q) => isNewFormat(q.t);
/** Resultado del validador tras cambiar un paquete que estaba bien. Las primeras 20: 0-9 unir, 10-14 ordenar, 15-19 escribir. */
function check(change = () => {}, id = 'alfa') {
  const questions = structuredClone(makeFormatQuestions('alfa'));
  change(questions);
  return validateFormatPack({ id, questions }, id, hasImage);
}
const firstError = (change) => check(change).errors[0].replace(/^\[\d+\] \S+: /, '');

test('validador: un paquete correcto, y cada cosa que puede estar mal', () => {
  const fine = check();
  assert.deepEqual(fine.errors, []);
  assert.equal(fine.valid.length, 80);
  assert.match(firstError((all) => { all[0].li[0] = 'figura:999'; }), /"li" 0: no existe la imagen «figura:999»/);
  assert.match(firstError((all) => { all[0].id = 'alfa-1-199'; }), /empiezan en el 201/);
  assert.match(firstError((all) => { all[0].a = 1; }), /claves desconocidas a/);
  assert.match(firstError((all) => { all[0].t = 'multiple'; }), /"t" debe ser/);
  assert.match(firstError((all) => { all[0].img = 'figura:1'; }), /hace falta "alt"/);
  assert.match(firstError((all) => { delete all[0].x; }), /explicación/);
  assert.match(firstError((all) => { delete all[10].oi; all[10].o = ['3', '1', '2']; }), /no están ordenados/);
  assert.match(firstError((all) => { delete all[10].oi; all[10].o = ['1.000', '1000', '2000']; }), /no están ordenados/);
  assert.deepEqual(check((all) => { delete all[10].oi; all[10].o = ['1.000', '20,5', '3']; }).errors, [], 'de mayor a menor también vale');
  assert.match(firstError((all) => { all.find((q) => q.kind === 'text').a = 'autobuses'; }), /hasta 6 letras/);
  assert.match(firstError((all) => { all[1].q = all[0].q; all[1].l = all[0].l; all[1].r = all[0].r; all[1].li = all[0].li; }), /duplicada de alfa-1-201/);
  assert.deepEqual(check((all) => { all[1].q = all[0].q; }).errors, [], 'el mismo enunciado con otras tarjetas vale');
  assert.deepEqual(check((all) => { all[16].q = '¿Cuánto es 8 × 2?'; all[18].q = '¿Cuánto es 8 + 8?'; all[16].kind = all[18].kind = 'number'; all[16].a = all[18].a = '16'; delete all[16].ok; delete all[18].ok; }).errors, []);
  assert.match(firstError((all) => { all[0].li[0] = 'bandera:it'; }), /no existe la imagen/);
  // Nada raro lo tumba.
  for (const junk of [null, 5, 'x', [], {}, { t: 'match' }, { t: 'match', l: 5, r: {}, li: 7, ri: 'ab' }, { t: 'order', o: [1, null, {}], oi: 3 }, { t: 'write', kind: 'text', a: {}, ok: 5 }]) assert.ok(check((all) => { all.push(junk); }).errors.length > 0);
  for (const pack of [null, 5, {}, { id: 'alfa' }, { id: 'beta', questions: [] }]) assert.ok(validateFormatPack(pack, 'alfa', hasImage).errors.length > 0);
});

test('validador: mínimos por dificultad y avisos', () => {
  assert.deepEqual(check((all) => { all.splice(0, 2); }).errors, [], 'faltan 2 de unir: solo aviso');
  assert.match(check((all) => { all.splice(0, 2); }).warnings.join(), /dificultad 1: hay 8 de unir, se buscan 10/);
  assert.match(check((all) => { all.splice(0, 3); }).errors.join(), /dificultad 1: hay 7 de unir, el mínimo es 8/);
  assert.match(check((all) => { all.splice(12, 3); }).errors.join(), /dificultad 1: hay 7 de ordenar o escribir/);
  assert.match(check((all) => { for (const q of all.slice(0, 3)) delete q.li; }).warnings.join(), /llevan dibujos 5 de las 10 de unir/);
  const repeated = check((all) => { for (const q of all.slice(0, 3)) q.li[0] = 'figura:59'; });
  assert.deepEqual(repeated.errors, [], 'la imagen repetida solo avisa');
  assert.match(repeated.warnings.join(), /más de 2 veces/);
  assert.match(check((all) => { all[0].l[0] = 'La derecha 1'; }).warnings.join(), /dice cuál es su pareja/);
  assert.match(check((all) => { all.find((q) => q.kind === 'text').ok = ['un camion']; }).warnings.join(), /«un camion» sobra/);
});

test('tipo de un borrador por su contenido', () => {
  assert.equal(kindOfPack({ questions: makeQuestions('alfa') }), 'text');
  assert.equal(kindOfPack({ questions: makeImageQuestions('alfa') }), 'pictures');
  assert.equal(kindOfPack({ questions: makeFormatQuestions('alfa') }), 'formats');
  assert.equal(kindOfPack({ questions: [null, { id: 'alfa-1-201' }] }), 'formats');
  for (const junk of [null, {}, { questions: 5 }]) assert.equal(kindOfPack(junk), 'text');
});

test('planetas: se juntan con las de texto y las de imagen; que falte el fichero o esté mal no rompe el arranque', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-formatos-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const questions = makeFormatQuestions('alfa');
  questions[0].li[0] = 'figura:perdida';
  const dir = writeContentDir(root, [{ id: 'alfa', imageQuestions: makeImageQuestions('alfa'), formatQuestions: questions }, { id: 'beta' }, { id: 'dibujos', imageOnly: true, formatQuestions: true }]);
  const load = () => Object.fromEntries(loadPacks(dir, silent).packs.map((p) => [p.id, p.questionCounts]));
  assert.deepEqual(load(), { alfa: { 1: 149, 2: 140, 3: 135, 4: 128 }, beta: { 1: 100, 2: 100, 3: 100, 4: 100 }, dibujos: { 1: 120, 2: 120, 3: 120, 4: 120 } }, 'solo se cae la que no tiene dibujo');
  for (const text of ['{roto', '[]', 'null', '{"id":"alfa","questions":[null,5]}']) {
    writeFileSync(join(dir, 'format-questions', 'alfa.json'), text);
    assert.deepEqual(load().alfa, { 1: 130, 2: 120, 3: 115, 4: 108 }, text);
  }
});

test('elegir preguntas: solo si se piden, con tope, repartidas y siempre las mismas con la misma semilla', async (t) => {
  const tc = await createTestContext({ packs: [{ id: 'alfa', formatQuestions: true }] });
  t.after(() => tc.close());
  const { questions } = tc.services;
  const args = { packIds: ['alfa'], difficulty: 1 };
  assert.ok(!questions.pickQuestions({ ...args, count: 500 }).some(isNew), 'sin pedirlos no salen');
  assert.equal(questions.pickQuestions({ ...args, count: 500, formats: true }).length, 120);
  let most = 0;
  for (let seed = 0; seed < 200; seed++) {
    const picked = questions.pickQuestions({ ...args, count: 10, formats: true, seed });
    most = Math.max(most, picked.filter(isNew).length);
    assert.equal(picked.length, 10);
    assert.ok(picked.every((q, i) => !i || !isNew(q) || !isNew(picked[i - 1])), 'ni dos seguidas');
  }
  assert.equal(most, 3);
  const ids = (seed) => questions.pickQuestions({ ...args, count: 10, formats: true, seed }).map((q) => q.id);
  assert.deepEqual(ids('x'), ids('x'));
});

test('tope y reparto: con pocas de las de siempre se completa con las nuevas', () => {
  const list = (types) => [...types].map((c, i) => ({ id: i, t: c === 'n' ? 'match' : 'multiple' }));
  const shape = (items) => items.map((q) => (isNew(q) ? 'n' : '-')).join('');
  assert.deepEqual([1, 5, 7, 8, 10, 12, 20].map(formatCap), [1, 1, 2, 2, 3, 3, 6]);
  assert.equal(shape(mixFormats(list('nnnn------'), 6, 2)), 'nn----');
  assert.equal(shape(mixFormats(list('nnnn-'), 4, 1)), 'n-nn');
  assert.equal(shape(spreadFormats(list('nn---'))), 'n-n--');
  assert.equal(shape(spreadFormats(list('---nn'))), '--n-n');
  assert.equal(shape(spreadFormats(list('-nn'))), 'n-n');
  assert.equal(shape(spreadFormats(list('nnn-'))), 'n-nn');
  assert.equal(shape(spreadFormats(list('n--'), { t: 'write' })), '-n-');
  assert.equal(shape(spreadFormats(list('nnnn'))), 'nnnn');
  for (let mask = 0; mask < 256; mask++) {
    const items = list(mask.toString(2).padStart(8, '0').replaceAll('1', 'n').replaceAll('0', '-'));
    const out = spreadFormats(items);
    assert.deepEqual(out.map((q) => q.id).sort(), items.map((q) => q.id), 'no se pierde ninguna');
    if (items.filter(isNew).length <= 4) assert.ok(!shape(out).includes('nn'), `${shape(items)} → ${shape(out)}`);
  }
});

test('preguntas públicas: sin la respuesta, nunca servidas en orden, y la clave corrige', async (t) => {
  const tc = await createTestContext({ packs: [{ id: 'alfa', formatQuestions: true }] });
  t.after(() => tc.close());
  const { questions, packs } = tc.services;
  for (const q of packs.get('alfa').questions.filter(isNew)) for (let i = 0; i < 20; i++) {
    const { question, key } = questions.toPublicQuestion(q);
    assert.equal(question.options, null);
    assert.equal(question.optionImages, null);
    assert.doesNotMatch(JSON.stringify(question), /"(a|x|o|l|r|li|ri|oi|ok|correct|order)":(?!"match|"write)|figura:/);
    if (q.t === 'order') assert.notDeepEqual(question.items.map((c) => c.text), q.o);
    if (q.li) question.left.forEach((card) => assert.equal(card.image.src, `/img/q/${TEST_IMAGES[q.li[q.l.indexOf(card.text)]].f}`));
    if (q.oi) question.items.forEach((card) => assert.equal(card.image.src, `/img/q/${TEST_IMAGES[q.oi[q.o.indexOf(card.text)]].f}`));
    const right = questions.checkAnswer(q, JSON.parse(JSON.stringify(key)), key.correct);
    assert.deepEqual([right.correct, right.share, right.answered], [true, 1, true]);
    if (q.t !== 'write') assert.deepEqual(questions.originalAnswer(key.order, key.correct), (q.l ?? q.o).map((_, n) => n));
  }
});

test('respuestas: formas que valen, parte acertada y todo lo que no vale', async (t) => {
  const tc = await createTestContext({ packs: [{ id: 'alfa', formatQuestions: true }] });
  t.after(() => tc.close());
  const { questions, packs } = tc.services;
  const pick = (test) => { const q = packs.get('alfa').questions.find(test); return { q, key: questions.toPublicQuestion(q).key }; };
  const match = pick((q) => q.t === 'match' && q.l.length === 4), order = pick((q) => q.t === 'order' && q.o.length === 4), word = pick((q) => q.kind === 'text');
  const grade = ({ q, key }, answer) => { const { correct, share, near, answered } = questions.checkAnswer(q, key, answer); return { correct, share, near, answered }; };
  const [a, b, c, d] = match.key.correct;
  assert.deepEqual(grade(match, [a, b, d, c]), { correct: false, share: 0.5, near: false, answered: true });
  assert.deepEqual(grade(match, [a, null, c, null]), { correct: false, share: 0.5, near: false, answered: true });
  assert.deepEqual(grade(match, [null, null, null, null]), { correct: false, share: 0, near: false, answered: false }, 'todo a null = sin contestar');
  const [o1, o2, o3] = order.key.correct;
  assert.deepEqual(grade(order, [o1, o2, null, null]).share, 0.5);
  assert.deepEqual(grade(order, [o1, o2, o3, null]).share, 0.75);
  assert.deepEqual(grade(word, 'camon'), { correct: false, share: 0, near: true, answered: true });
  assert.deepEqual(grade(word, '  '), { correct: false, share: 0, near: false, answered: false });
  assert.equal(questions.checkAnswer(word.q, word.key, ' un\u0000 CAMION ').answer, 'un CAMION');
  const bad = [undefined, true, 0, 1.5, NaN, Infinity, {}, { length: 4 }, [], [0], [0, 1, 2, 3, 4], [0, 0, 1, 2], [0, 1, 2, 9], [0, 1, 2, -1], [0, 1, 2, 1.5], [0, 1, 2, '3'], [[0], 1, 2, 3], Array(100_000).fill(0)];
  for (const answer of bad) assert.ok(!questions.isValidAnswer(match.key, answer), JSON.stringify(answer)?.slice(0, 40));
  assert.ok(!questions.isValidAnswer(order.key, [null, 0, 1, 2]) && !questions.isValidAnswer(order.key, [0, null, 1, null]), 'ordenar: los huecos, al final');
  for (const answer of ['', 'x'.repeat(41), 5, null, ['a'], {}]) assert.ok(!questions.isValidAnswer(word.key, answer));
  for (const answer of [[0, 1, 2, 3], '1', {}]) assert.ok(!questions.isValidAnswer({ t: 'multiple', order: [0, 1, 2, 3], correct: 0 }, answer));
  assert.throws(() => questions.checkAnswer(match.q, match.key, 'hola'), (err) => err.code === 'validation');
  assert.throws(() => questions.fiftyFifty(match.q, match.key), /unir, ordenar, escribir o tocar/);
});

test('equivocadas más repetidas: juntas si solo cambian tildes o mayúsculas, y sin palabrotas', () => {
  const q = { t: 'write', kind: 'text', a: 'dog' };
  assert.deepEqual(topWrongAnswers(q, ['dgo', 'Dgo', 'DGO.', 'cat', 'dog', 'the dog', 'puta', 'mierda', null, '=1+1']), [
    { text: 'dgo', count: 3 }, { text: '(texto oculto)', count: 2 }, { text: '=1+1', count: 1 }, { text: 'cat', count: 1 },
  ]);
  assert.equal(topWrongAnswers(q, [...'abcefghi']).length, 6);
});

test('equivocadas: lo inocente se ve aunque parezca una palabrota al leerlo como un apodo', () => {
  const shown = (q, list) => topWrongAnswers(q, list).map(({ text }) => text);
  const innocent = ['455', '-455', '2455', '7374'];
  assert.deepEqual(shown({ t: 'write', kind: 'number', a: '16' }, innocent).sort(), [...innocent].sort());
  const words = ['cono', 'cerdo', 'mariquita', 'gordo'];
  assert.deepEqual(shown({ t: 'write', kind: 'text', a: 'cilindro' }, words).sort(), [...words].sort());
  assert.deepEqual(shown({ t: 'write', kind: 'text', a: 'cilindro' }, ['mierda', 'm1erda', 'p u t a', 'eres una puta']), ['(texto oculto)']);
});
