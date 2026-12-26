// Contestar haciendo en el servidor (docs/HACER.md): cargar las preguntas, lo que viaja, qué respuestas se admiten, corregir, repartos y paquetes de profe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { answerText, isNewFormat, rightAnswer, timeFactor } from '../../shared/formats.js';
import { handsVerdict, looksLikeHands } from '../../shared/hands.js';
import { distributionCells, distributionOf } from '../../server/lib/answerStats.js';
import { fiftyRefusal } from '../../server/services/questions.js';
import { csvToQuestions } from '../../server/services/custom/csv.js';
import { loadPacks } from '../../server/services/packs.js';
import { makeHandsQuestions } from '../fixtures/hands.js';
import { writeContentDir } from '../fixtures/packs.js';
import { createTestContext } from '../helpers.js';
import { HANDS_PACKS, HAND_MADE, ODD, assertSealed, isHands } from '../hacer-kit.js';

async function context(t, packs = HANDS_PACKS) {
  const tc = await createTestContext({ packs });
  t.after(() => tc.close());
  return tc;
}
const byHand = (t) => context(t, [{ id: 'alfa', handsQuestions: HAND_MADE }]);
const id = (n) => `alfa-1-${500 + n}`;

test('se cargan detrás de las demás; la que está mal se salta con aviso; un archivo roto o de un planeta sin dar de alta no molesta', async (t) => {
  const { services } = await context(t);
  const list = services.packs.get('alfa').questions;
  assert.equal(list.filter(isHands).length, 40);
  assert.ok(list.slice(-40).every(isHands));
  assert.equal(services.packs.get('beta').questions.filter(isHands).length, 0);
  assert.ok(services.packs.get('alfa').byDifficulty[4].some(isHands));

  const root = mkdtempSync(join(tmpdir(), 'tg-hacer-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [good, pay] = makeHandsQuestions('alfa'), warnings = [], log = { warn: (m) => warnings.push(m), info() {}, error() {} };
  const dir = writeContentDir(join(root, 'content'), [{ id: 'alfa', handsQuestions: [good, { ...good, id: 'alfa-1-550', q: 'Otra.', a: ['25:99'] }, { ...pay, id: 'alfa-1-551', q: 'Sin dinero.', purse: '1c' }] }]);
  writeFileSync(join(dir, 'hands-questions', 'marte.json'), JSON.stringify({ id: 'marte', questions: [good] }));
  const { packs } = loadPacks(dir, log, join(root, 'public'));
  assert.deepEqual([packs.length, packs[0].questions.filter(isHands).map((q) => q.id)], [1, [good.id]]);
  assert.match(warnings.join('\n'), /1 de 3 preguntas de contestar haciendo valen/);
  assert.doesNotMatch(warnings.join('\n'), /marte/);
  for (const text of ['{roto', '[]', 'null', '{"id":"otro","questions":[]}', '{"id":"alfa","questions":[null,3,"x"]}']) {
    mkdirSync(join(dir, 'hands-questions'), { recursive: true });
    writeFileSync(join(dir, 'hands-questions', 'alfa.json'), text);
    assert.equal(loadPacks(dir, log, join(root, 'public')).packs[0].questions.length, 400, text);
  }
});

test('lo que viaja: ni la respuesta ni con qué se calcula; al corregir, todo lo que hace falta para explicarlo', async (t) => {
  const { services: { questions } } = await byHand(t);
  for (const { id: qid } of HAND_MADE) {
    const q = questions.getQuestion(qid), { question, key } = questions.toPublicQuestion(q);
    assertSealed(question, qid);
    assert.deepEqual([question.options, question.optionImages, question.map, question.image], [null, null, null, null]);
    assert.equal(key.order, null);
    const { correctAnswer, texts, explanation } = questions.reveal(q, key, { answers: [] });
    assert.deepEqual([correctAnswer, explanation], [rightAnswer(q), q.x]);
    assert.equal(texts.t, q.t);
    assert.ok(questions.checkAnswer(q, key, q.t === 'clock' ? correctAnswer[0] : correctAnswer).correct);
  }
  const face = (n) => questions.toPublicQuestion(questions.getQuestion(id(n))).question.hands;
  assert.deepEqual(face(1), { face: 'numeros', step: 5, from: 0, say: 'place' });
  assert.deepEqual(face(6).say, 'time');
  assert.deepEqual(face(2), { purse: [[200, 2], [100, 2], [50, 1], [20, 3], [10, 2]], total: true });
  // En las difíciles no se ve la suma.
  const all = await context(t);
  const totals = all.services.packs.get('alfa').questions.filter((q) => q.t === 'pay').map((q) => [q.d, all.services.questions.toPublicQuestion(q).question.hands.total]);
  assert.ok(totals.every(([d, total]) => total === (d <= 2)));
});

test('corregir: vale cualquier combinación que cumpla; nada raro se admite, ni pasa por la puerta algo que tumbe el servidor', async (t) => {
  const { services: { questions } } = await byHand(t);
  const check = (n, answer) => { const q = questions.getQuestion(id(n)); return questions.checkAnswer(q, questions.toPublicQuestion(q).key, answer); };
  const right = (n, answer) => { const { correct, share, near } = check(n, answer); assert.equal(near, false); assert.equal(share, correct ? 1 : 0); return correct; };
  assert.deepEqual([right(1, 320), right(1, 265), right(1, 0), right(3, 1055), right(3, 335), right(6, 270)], [true, false, false, true, false, true]);
  // 3,40 €: con las piezas del ejemplo, con otras y en otro orden, y dos que no llegan
  for (const [answer, good] of [[[200, 100, 20, 20], true], [[200, 100, 20, 10, 10], true], [[20, 100, 20, 200], true], [[100, 100, 50, 20, 20, 20, 10, 10], false], [[200, 100, 20], false]]) assert.equal(right(2, answer), good, answer.join('+'));
  assert.deepEqual([right(4, [200, 20, 20]), right(4, [100, 100, 20, 10, 10]), right(4, [200, 50, 10])], [true, true, false]);
  assert.deepEqual([right(5, [200, 50, 20, 10]), right(5, [200, 20, 20, 20, 10, 10])], [true, false], 'las menos posibles');
  assert.deepEqual(check(2, [20, 200, 20, 100]).answer, [200, 100, 20, 20], 'se guarda ordenada');
  for (const [n, empty] of [[1, null], [1, undefined], [2, null], [2, []]]) assert.deepEqual([check(n, empty).answer, check(n, empty).correct], [null, false]);
  for (let n = 1; n <= HAND_MADE.length; n++) for (const odd of ODD) assert.throws(() => check(n, odd), { code: 'validation' }, `${id(n)} ${JSON.stringify(odd)?.slice(0, 60)}`);
  assert.throws(() => check(1, 321), { code: 'validation' }, 'entre dos marcas');
  assert.throws(() => check(1, 720), { code: 'validation' });
  assert.throws(() => check(1, []), { code: 'validation' });
  assert.throws(() => check(2, [50, 50]), { code: 'validation' }, 'solo hay una de 50');
  assert.throws(() => check(2, [500]), { code: 'validation' }, 'no está en el monedero');
  assert.throws(() => check(2, 340), { code: 'validation' });
  assert.deepEqual([looksLikeHands(1439), looksLikeHands(1440), looksLikeHands(Array(24).fill(1)), looksLikeHands(Array(25).fill(1))], [true, false, true, false]);
});

test('si la pregunta cambia con la partida a medias, se corrige y se enseña con la de ahora', async (t) => {
  const { services: { questions } } = await byHand(t);
  const q = questions.getQuestion(id(1)), { key } = questions.toPublicQuestion(q), now = { ...q, a: ['6:20'] };
  const { correct, correctAnswer } = questions.checkAnswer(now, JSON.parse(JSON.stringify(key)), 380);
  assert.deepEqual([correct, correctAnswer, questions.reveal(now, key).correctAnswer], [true, [380], [380]]);
});

test('elegir: solo con formats 3, nunca dos nuevas seguidas ni más de 3 de cada 10; ni en los minijuegos del tablero, que piden sin nivel, ni en modos sin tarjetas', async (t) => {
  const { services: { questions } } = await context(t);
  const pick = (extra) => questions.pickQuestions({ packIds: ['alfa'], difficulty: 1, count: 10, ...extra });
  let seen = 0;
  for (let i = 0; i < 40; i++) {
    const list = pick({ formats: 3 });
    assert.ok(list.filter((q) => isNewFormat(q.t)).length <= 3);
    assert.ok(!list.some((q, n) => n && isNewFormat(q.t) && isNewFormat(list[n - 1].t)));
    seen += list.filter(isHands).length;
    for (const other of [{ formats: 2 }, { formats: 1 }, { formats: true }, {}, { formats: 3, cards: false }]) assert.ok(!pick(other).some(isHands), JSON.stringify(other));
  }
  assert.ok(seen > 0);
  assert.match(fiftyRefusal('clock'), /poner el reloj/);
  assert.match(fiftyRefusal('pay'), /pagar con monedas/);
  assert.deepEqual([timeFactor('clock'), timeFactor('pay')], [2.5, 3]);
});

test('reparto y CSV: las horas puestas y las cantidades pagadas, da igual con qué piezas; nunca quién', async (t) => {
  const { services: { questions } } = await byHand(t);
  const clock = questions.getQuestion(id(1)), few = questions.getQuestion(id(5));
  const hours = distributionOf(clock, [320, 265, 265, null, undefined, 320, 320]);
  assert.deepEqual(hours, { kind: 'hands', hands: [{ value: 320, text: 'Las cinco y veinte', right: true, count: 3 }, { value: 265, text: 'Las cuatro y veinticinco', right: false, count: 2 }], none: 2 });
  assert.deepEqual(distributionCells(clock, hours), [['Bien: Las cinco y veinte', 3], ['Fallo: Las cuatro y veinticinco', 2]]);
  const paid = distributionOf(few, [[200, 50, 20, 10], [200, 20, 20, 20, 10, 10], [100, 100, 50, 20, 10], [200], null]);
  assert.equal(paid.none, 1);
  assert.deepEqual(paid.hands.map(({ value, right, count }) => [value, right, count]), [[280, false, 2], [280, true, 1], [200, false, 1]]);
  assert.notEqual(paid.hands[0].text, paid.hands[1].text, 'la que suma bien pero no cumple va aparte');
  const many = distributionOf(clock, Array.from({ length: 12 }, (_, i) => i * 60));
  assert.equal(distributionCells(clock, many).length, 6);
  assert.deepEqual(distributionOf(clock, []), { kind: 'hands', hands: [], none: 0 });
  assert.equal(answerText(few, [200, 50, 20, 10]), '2,80 € (2 € + 50 cént. + 20 cént. + 10 cént.)');
  assert.match(handsVerdict(questions.reveal(clock, questions.toPublicQuestion(clock).key).texts, 265).hint, /cambiado las agujas/);
});

test('hoja de cálculo de un paquete de profe: el tipo se reconoce por cualquiera de sus nombres', () => {
  for (const [type, t] of [['reloj', 'clock'], ['Poner el reloj', 'clock'], ['agujas', 'clock'], ['clock', 'clock'], ['pagar', 'pay'], ['Monedas', 'pay'], ['dinero', 'pay'], ['cambio', 'pay'], ['pay', 'pay']]) {
    const [row] = csvToQuestions(`dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion\n1;${type};Hazlo.;;;;;5:00;\n`);
    assert.deepEqual([row.error, row.question.t, [row.question.a].flat()], [undefined, t, ['5:00']], type);
  }
});
