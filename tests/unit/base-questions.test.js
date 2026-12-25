import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestContext, createCoreTestContext, correctAnswerFor, wrongAnswerFor } from '../helpers.js';
import { createRng } from '../../server/lib/rng.js';

const ids = (questions) => questions.map((q) => q.id);

test('pickQuestions: cantidad, dificultad, planetas y sin repetidas', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions } = tc.services;
  const picked = questions.pickQuestions({ packIds: ['alfa', 'beta'], difficulty: 2, count: 10 });
  assert.equal(picked.length, 10);
  assert.equal(new Set(ids(picked)).size, 10);
  assert.ok(picked.every((q) => q.d === 2 && ['alfa', 'beta'].includes(q.packId)));
  assert.equal(questions.pickQuestions({ packIds: ['alfa'], difficulty: [1, 3], count: 60 }).length, 60);
  assert.ok(questions.pickQuestions({ packIds: ['alfa'], difficulty: [1, 3], count: 60 }).every((q) => q.d !== 2));
  assert.equal(questions.pickQuestions({ packIds: ['alfa'], difficulty: 'any', count: 1000 }).length, 400);
  assert.equal(questions.pickQuestions({ packIds: ['alfa', 'alfa'], count: 1000 }).length, 400, 'planetas repetidos no duplican preguntas');
  const expert = questions.pickQuestions({ packIds: ['alfa', 'beta'], difficulty: 4, count: 10 });
  assert.ok(expert.length === 10 && expert.every((q) => q.d === 4), 'la dificultad 4 (Experto) también se elige');
  assert.ok(questions.pickQuestions({ packIds: ['alfa'], difficulty: 1, count: 30, type: 'truefalse' }).every((q) => q.t === 'truefalse'));
  assert.deepEqual(questions.pickQuestions({ packIds: ['alfa'], difficulty: 1, count: 0 }), []);
});

test('pickQuestions: si no hay suficientes devuelve menos, o completa con otras dificultades si fill', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions } = tc.services;
  assert.equal(questions.pickQuestions({ packIds: ['alfa'], difficulty: 1, count: 110 }).length, 100);
  const filled = questions.pickQuestions({ packIds: ['alfa'], difficulty: 1, count: 110, fill: true });
  assert.equal(filled.length, 110);
  assert.ok(filled.slice(0, 100).every((q) => q.d === 1));
  assert.ok(filled.slice(100).every((q) => q.d === 2), 'primero la dificultad más cercana');
  const fromExpert = questions.pickQuestions({ packIds: ['alfa'], difficulty: 4, count: 110, fill: true });
  assert.ok(fromExpert.slice(0, 100).every((q) => q.d === 4) && fromExpert.slice(100).every((q) => q.d === 3), 'desde Experto, primero Difícil');
  const capped = questions.pickQuestions({ packIds: ['alfa'], difficulty: 3, count: 400, fill: true, fillMax: 3 });
  assert.ok(capped.length === 300 && capped.every((q) => q.d <= 3), 'con tope, al completar no se cuela Experto');
});

test('pickQuestions: errores de uso', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions } = tc.services;
  assert.throws(() => questions.pickQuestions({ packIds: [], difficulty: 1, count: 5 }), TypeError);
  assert.throws(() => questions.pickQuestions({ packIds: ['alfa'], difficulty: 5, count: 5 }), TypeError);
  assert.throws(() => questions.pickQuestions({ packIds: ['alfa'], difficulty: 0, count: 5 }), TypeError);
  assert.throws(() => questions.pickQuestions({ packIds: ['alfa'], difficulty: 1, count: -1 }), TypeError);
  assert.throws(() => questions.pickQuestions({ packIds: ['no-existe'], difficulty: 1, count: 5 }), (err) => err.code === 'not_found');
});

test('pickQuestions: con semilla es determinista; sin semilla varía', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions } = tc.services;
  const args = { packIds: ['alfa', 'beta'], difficulty: 1, count: 10 };
  const a = ids(questions.pickQuestions({ ...args, seed: 'daily-2026-12-20' }));
  assert.deepEqual(ids(questions.pickQuestions({ ...args, seed: 'daily-2026-12-20' })), a);
  assert.notDeepEqual(ids(questions.pickQuestions({ ...args, seed: 'daily-2026-12-21' })), a);
  const randoms = new Set(Array.from({ length: 5 }, () => ids(questions.pickQuestions(args)).join()));
  assert.ok(randoms.size > 1);
});

test('pickQuestions: evita las vistas recientemente y excludeIds', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions } = tc.services;
  const user = tc.createUser();
  const args = { userId: user.id, packIds: ['alfa'], difficulty: 1 };
  // 100 preguntas de dificultad 1: se ven 45 + 45 y quedan 10 sin ver.
  const first = questions.pickQuestions({ ...args, count: 45 });
  questions.markSeen(user.id, ids(first));
  const second = questions.pickQuestions({ ...args, count: 45 });
  assert.equal(second.filter((q) => ids(first).includes(q.id)).length, 0, 'ninguna repetida mientras queden sin ver');
  tc.advanceTime(1000);
  questions.markSeen(user.id, ids(second));
  const third = questions.pickQuestions({ ...args, count: 15 });
  const fresh = third.slice(0, 10);
  assert.ok(fresh.every((q) => !ids(first).includes(q.id) && !ids(second).includes(q.id)), 'primero las 10 que quedaban sin ver');
  assert.ok(third.slice(10).every((q) => ids(first).includes(q.id)), 'después las vistas hace más tiempo');
  // Otro usuario no hereda el historial; avoidSeen: false lo ignora.
  const other = tc.createUser();
  assert.equal(questions.pickQuestions({ ...args, userId: other.id, count: 30 }).length, 30);
  assert.equal(questions.pickQuestions({ ...args, avoidSeen: false, count: 30 }).length, 30);
  const excluded = questions.pickQuestions({ ...args, count: 100, excludeIds: ids(first) });
  assert.equal(excluded.length, 55);
  assert.ok(excluded.every((q) => !ids(first).includes(q.id)));
});

test('markSeen recorta el historial al límite', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions } = tc.services;
  const user = tc.createUser();
  for (let batch = 0; batch < 8; batch++) {
    tc.advanceTime(1000);
    questions.markSeen(user.id, Array.from({ length: 100 }, (_, i) => `falsa-${batch}-${i}`));
  }
  const count = tc.db.prepare('SELECT COUNT(*) AS n FROM seen_questions WHERE user_id = ?').get(user.id).n;
  assert.ok(count <= questions.SEEN_LIMIT + 100, `historial acotado (${count})`);
  assert.ok(tc.db.prepare("SELECT 1 FROM seen_questions WHERE question_id = 'falsa-7-99'").get(), 'las más recientes se conservan');
  assert.equal(tc.db.prepare("SELECT 1 FROM seen_questions WHERE question_id = 'falsa-0-0'").get(), undefined, 'las más antiguas se van');
  questions.markSeen(null, ['x']);
  questions.markSeen(user.id, []);
});

test('toPublicQuestion NUNCA incluye la respuesta ni la explicación', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions, packs } = tc.services;
  for (const q of packs.get('alfa').questions) {
    const { question, key } = questions.toPublicQuestion(q);
    assert.deepEqual(Object.keys(question), ['id', 'packId', 'd', 't', 'q', 'options', 'image', 'optionImages', 'map', 'sound']);
    assert.ok(!('a' in question) && !('x' in question) && !('o' in question) && !('correct' in question) && !('order' in question));
    const serialized = JSON.stringify(question);
    assert.ok(!serialized.includes(q.x), 'sin explicación');
    if (q.t === 'truefalse') {
      assert.equal(question.options, null);
      assert.deepEqual(key, { id: q.id, t: 'truefalse', order: null, correct: q.a });
    } else {
      assert.equal(question.options.length, 4);
      assert.deepEqual([...question.options].sort(), [...q.o].sort());
      assert.equal(question.options[key.correct], q.o[q.a], 'la clave apunta a la opción correcta ya barajada');
      assert.deepEqual(key.order.map((i) => q.o[i]), question.options);
    }
    assert.deepEqual(JSON.parse(JSON.stringify(key)), key, 'la clave es serializable');
  }
});

test('toPublicQuestion baraja las opciones (determinista con rng)', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions, packs } = tc.services;
  const q = packs.get('alfa').questions.find((x) => x.t === 'multiple');
  const a = questions.toPublicQuestion(q, createRng('s1'));
  assert.deepEqual(questions.toPublicQuestion(q, createRng('s1')), a);
  const positions = new Set(Array.from({ length: 40 }, () => questions.toPublicQuestion(q).key.correct));
  assert.ok(positions.size >= 3, 'la correcta cambia de sitio');
  assert.ok(Object.isFrozen(q) && q.o.length === 4, 'la pregunta original no se toca');
});

test('checkAnswer: aciertos, fallos, tiempo agotado y respuestas inválidas', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions, packs } = tc.services;
  const all = packs.get('beta').questions;
  const multiple = all.find((q) => q.t === 'multiple');
  const truefalse = all.find((q) => q.t === 'truefalse');
  for (const q of [multiple, truefalse]) {
    const { question, key } = questions.toPublicQuestion(q);
    const right = questions.checkAnswer(q, key, correctAnswerFor(question));
    assert.deepEqual(right, { correct: true, correctAnswer: key.correct, explanation: q.x, answered: true, answer: key.correct, share: 1, near: false });
    assert.equal(questions.checkAnswer(q, key, wrongAnswerFor(question)).correct, false);
    assert.deepEqual(questions.checkAnswer(q, key, null), { correct: false, correctAnswer: key.correct, explanation: q.x, answered: false, answer: null, share: 0, near: false });
    assert.equal(questions.checkAnswer(q, key, undefined).correct, false);
    assert.deepEqual(questions.reveal(q, key), { correctAnswer: key.correct, explanation: q.x });
  }
  const m = questions.toPublicQuestion(multiple);
  for (const bad of [4, -1, 1.5, '1', true, {}, [0]]) assert.throws(() => questions.checkAnswer(multiple, m.key, bad), (err) => err.code === 'validation', String(bad));
  const tf = questions.toPublicQuestion(truefalse);
  for (const bad of [0, 1, 'true', {}]) assert.throws(() => questions.checkAnswer(truefalse, tf.key, bad), (err) => err.code === 'validation', String(bad));
  assert.throws(() => questions.checkAnswer(multiple, tf.key, 0), TypeError, 'clave de otra pregunta');
  assert.equal(questions.isValidAnswer(m.key, 3), true);
  assert.equal(questions.isValidAnswer(tf.key, false), true);
});

test('fiftyFifty elimina dos opciones incorrectas; no existe en verdadero/falso', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { questions, packs } = tc.services;
  const all = packs.get('alfa').questions;
  for (const q of all.filter((x) => x.t === 'multiple').slice(0, 20)) {
    const { question, key } = questions.toPublicQuestion(q);
    const removed = questions.fiftyFifty(q, key);
    assert.equal(removed.length, 2);
    assert.equal(new Set(removed).size, 2);
    assert.ok(!removed.includes(key.correct));
    assert.ok(removed.every((i) => i >= 0 && i < 4 && !question.options[i].startsWith('Correcta')));
    assert.deepEqual(removed, [...removed].sort());
  }
  const tfq = all.find((x) => x.t === 'truefalse');
  assert.throws(() => questions.fiftyFifty(tfq, questions.toPublicQuestion(tfq).key), (err) => err.code === 'validation');
});

test('getQuestion y proveedores de paquetes propios', async (t) => {
  // Solo la base: el prefijo 'custom' ya lo registra services/customPacks.js cuando están todas las áreas.
  const tc = await createCoreTestContext();
  t.after(() => tc.close());
  const { questions } = tc.services;
  assert.equal(questions.getQuestion('alfa-1-001').packId, 'alfa');
  assert.equal(questions.getQuestion('nope-1-001'), null);
  const custom = [
    { id: 'custom:7:1', packId: 'custom:7', d: 1, t: 'multiple', q: '¿Capital de Francia?', o: ['París', 'Roma', 'Lima', 'Oslo'], a: 0, x: 'París es la capital.' },
    { id: 'custom:7:2', packId: 'custom:7', d: 2, t: 'truefalse', q: 'El Sol es una estrella.', a: true, x: 'Sí, lo es.' },
  ];
  const asked = [];
  questions.registerProvider('custom', {
    getQuestions: (packId, { userId }) => { asked.push([packId, userId]); return packId === 'custom:7' ? custom : null; },
    getQuestion: (id) => custom.find((q) => q.id === id) ?? null,
  });
  assert.throws(() => questions.registerProvider('custom', { getQuestions() {} }), /ya está registrado/);
  assert.throws(() => questions.registerProvider('Mal Prefijo', { getQuestions() {} }), TypeError);
  assert.equal(questions.isProviderPack('custom:7'), true);
  assert.equal(questions.isProviderPack('alfa'), false);
  const picked = questions.pickQuestions({ userId: 5, packIds: ['custom:7', 'alfa'], difficulty: 'any', count: 1000 });
  assert.equal(picked.length, 402);
  assert.deepEqual(asked, [['custom:7', 5]]);
  assert.deepEqual(ids(questions.pickQuestions({ packIds: ['custom:7'], difficulty: 3, count: 5, fill: true })).sort(), ['custom:7:1', 'custom:7:2']);
  assert.throws(() => questions.pickQuestions({ packIds: ['custom:8'], count: 5 }), (err) => err.code === 'not_found');
  assert.equal(questions.getQuestion('custom:7:2').t, 'truefalse');
  assert.equal(questions.getQuestion('custom:7:99'), null);
  const { question, key } = questions.toPublicQuestion(custom[0]);
  assert.equal(question.options[key.correct], 'París');
});
