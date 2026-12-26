// La frase de los resultados (docs/DEBERES.md §13.1 y §13.2): una prueba por fila, sus bordes y la cuenta de cuántas veces diría algo falso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allSays, CONCEPT_MIN, saysOf, shownSays, strugglesWith, usable, whyOf } from '../../server/services/assignments/insight.js';

const CALC = { id: 'calc:resta-llevando', kind: 'calc', label: 'restar llevando', plural: false };
const FRACTIONS = { id: 'concept:mates:fracciones', kind: 'concept', label: 'las fracciones', plural: true };
const PACK = { id: 'pack:dinero', kind: 'pack', label: 'Dinero y compras', plural: false };
const entries = (key, right, total, more = {}) => Array.from({ length: total }, (_, i) => ({ correct: i < right, keys: [key], ...more }));
const person = (userId, list = [], score = { right: 9, total: 10 }) => ({ userId, entries: list, score });
/** Una clase de `n` donde a las `weak` primeras les cuesta. */
const klass = (key, { n = 24, weak = 0, bad = [1, 10], good = [9, 10], ...more } = {}) => ({ people: n, started: n, done: n, persons: Array.from({ length: n }, (_, i) => person(i + 1, entries(key, ...(i < weak ? bad : good)))), ...more });
const texts = (facts) => allSays(facts).map((one) => one.say.text);

test('aún es pronto: menos de 5 y menos de la mitad', () => {
  const at = (done, people, more = {}) => saysOf({ ...klass(CALC, { n: people, weak: people }), done, started: done, ...more }).says;
  assert.equal(at(3, 24).text, 'Aún es pronto: lo han acabado 3 de 24');
  assert.equal(at(1, 24).text, 'Aún es pronto: lo ha acabado 1 de 24');
  assert.deepEqual([at(3, 24).kind, at(3, 24).action], ['soon', null]);
  assert.notEqual(at(5, 24).kind, 'soon', 'con 5 ya se puede decir algo');
  assert.notEqual(at(3, 6).kind, 'soon', 'la mitad de una clase pequeña basta');
  assert.equal(at(0, 24).text, 'Todavía no los ha abierto nadie');
  assert.equal(at(0, 24, { started: 2 }).text, 'Aún es pronto: no los ha acabado nadie');
  assert.equal(at(3, 24, { past: true }).text, 'La fecha ya ha pasado y lo han acabado 3 de 24', 'pasada la fecha ya no es pronto');
  assert.deepEqual(saysOf({ ...klass(CALC, { weak: 9 }), done: 3 }).more, []);
});

test('cuentas: a 3 o más y al 20 % de quienes tienen datos', () => {
  const { says } = saysOf(klass(CALC, { weak: 9, notes: { [CALC.id]: { why: 'Casi siempre olvidan quitar la decena que abrieron.', sample: { text: '42 − 17', put: '35', is: '25' } } } }));
  assert.deepEqual(says, { id: 'calc:resta-llevando', kind: 'calc', text: 'A 9 les cuesta restar llevando', count: 9, action: 'reinforce', why: 'Casi siempre olvidan quitar la decena que abrieron.', sample: { text: '42 − 17', put: '35', is: '25' } });
  assert.equal(saysOf(klass(CALC, { weak: 3, n: 15 })).says.kind, 'calc');
  assert.equal(saysOf(klass(CALC, { weak: 3, n: 16 })).says.kind, 'few', '3 de 16 no llegan al 20 %');
  assert.equal(saysOf(klass({ ...CALC, id: 'calc:dobles', label: 'dobles y mitades', plural: true }, { weak: 9 })).says.text, 'A 9 les cuestan dobles y mitades');
  assert.equal(saysOf(klass(CALC, { weak: 9, about: ['calc:suma'] })).says.kind, 'fine', 'solo se habla de lo que llevan estos deberes');
});

test('a una persona: 5 cuentas y menos de una de cada tres; un planeta, 12 y el 40 %', () => {
  const ids = (list) => strugglesWith(list).map((line) => line.id);
  assert.deepEqual(ids(entries(CALC, 0, 4)), [], '4 respuestas no bastan');
  assert.deepEqual(ids(entries(CALC, 1, 5)), [CALC.id]);
  assert.deepEqual(ids(entries(CALC, 2, 5)), []);
  assert.deepEqual(ids(entries(CALC, 2, 6)), [], 'un tercio justo no es menos de un tercio');
  assert.deepEqual(ids(entries(CALC, 3, 10)), [CALC.id]);
  assert.deepEqual(ids(entries(PACK, 0, 11)), []);
  assert.deepEqual(ids(entries(PACK, 4, 12)), [PACK.id]);
  assert.deepEqual(ids(entries(PACK, 6, 15)), [PACK.id], 'el 40 % justo cuenta');
  assert.deepEqual(ids(entries(PACK, 5, 12)), []);
  assert.deepEqual(ids(entries(FRACTIONS, 0, CONCEPT_MIN - 1)), []);
  assert.deepEqual(ids(entries(FRACTIONS, 2, CONCEPT_MIN)), [FRACTIONS.id]);
});

test('no cuentan las rápidas, las paradas a ciegas ni lo que no se ha dado', () => {
  for (const mark of ['fast', 'blind', 'skip']) {
    assert.equal(usable(entries(CALC, 0, 10, { [mark]: true })).length, 0);
    assert.deepEqual(strugglesWith([...entries(CALC, 0, 10, { [mark]: true }), ...entries(CALC, 0, 4)]), []);
  }
});

test('una pregunta que falla la mitad, con 5 respuestas o más, y lo que han puesto', () => {
  const ask = (wrong, answers, put = null) => ({ ...klass(PACK), questions: [{ id: 'mates-2-001', text: '¿Cuánto es 7 × 8?', answers, wrong, who: [4, 5], put }] });
  assert.deepEqual(saysOf(ask(14, 22, { text: '54', n: 9 })).says, { id: 'question:mates-2-001', kind: 'question', text: '14 de 22 han fallado «¿Cuánto es 7 × 8?»', count: 14, action: 'board', why: '9 han puesto 54.', sample: null });
  assert.equal(saysOf(ask(14, 22, { text: '54', n: 7 })).says.why, null, 'hace falta un tercio');
  assert.equal(saysOf(ask(4, 6, { text: '54', n: 3 })).says.why, null, 'y 4 personas');
  assert.equal(saysOf(ask(10, 22)).says.kind, 'fine');
  assert.equal(saysOf(ask(4, 4)).says.kind, 'fine', '4 respuestas no bastan');
});

test('un planeta entero, una palabra y una o dos personas', () => {
  const pack = saysOf(klass(PACK, { weak: 6, bad: [4, 12], good: [10, 12] })).says;
  assert.deepEqual([pack.kind, pack.text, pack.action], ['pack', 'A 6 les está costando Dinero y compras', 'reinforce']);
  const word = { ...klass(PACK), words: [{ word: 'BRÚJULA', people: 20, who: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }, { word: 'CANOA', people: 20, who: [1] }] };
  assert.deepEqual([saysOf(word).says.text, saysOf(word).says.action], ['Brújula es la palabra que más se ha resistido', 'board']);
  assert.equal(saysOf({ ...word, words: [{ word: 'CANOA', people: 20, who: [1, 2] }] }).says.kind, 'fine');
  assert.deepEqual(shownSays(klass(CALC, { weak: 2 })).map((one) => [one.say.kind, one.say.text, one.userIds]), [['few', 'A 2 les cuesta restar llevando', [1, 2]]]);
  assert.equal(saysOf(klass(CALC, { weak: 1 })).says.text, 'A 1 le cuesta restar llevando');
});

test('contenidos de Mates y Lengua: en singular y en plural', () => {
  assert.equal(saysOf(klass(FRACTIONS, { weak: 9 })).says.text, 'A 9 les cuestan las fracciones');
  assert.equal(saysOf(klass({ ...FRACTIONS, id: 'concept:lengua:ortografia', label: 'la ortografía', plural: false }, { weak: 9 })).says.text, 'A 9 les cuesta la ortografía');
});

test('nada que señalar: «Va bien» solo si es verdad', () => {
  const scores = (list, more = {}) => saysOf({ ...klass(PACK, { n: list.length }), persons: list.map((right, i) => person(i + 1, [], { right, total: 10 })), ...more }).says;
  assert.deepEqual([scores([...Array(19).fill(8), 5, 5, 5]).text, scores([...Array(19).fill(8), 5, 5, 5]).action], ['Va bien: 19 de 22 han acertado 8 de cada 10 o más', null]);
  assert.equal(scores([9, 9, 9, 8, 8, 5]).action, 'challenge', '3 o más aciertan 9 de 10');
  assert.equal(scores([9, 5, 5, 5, 5, 5]).text, 'De momento: 1 de 6 ha acertado 8 de cada 10 o más');
  assert.equal(scores(Array(10).fill(7), { tailored: true }).text, 'Va bien: casi todos han hecho lo que se esperaba');
  assert.equal(scores(Array(10).fill(4), { tailored: true }).text, 'Los han acabado 10 de 10', 'a medida no se dice cuántas aciertan');
});

test('el orden, y «También:» sin repetir', () => {
  const both = entries(CALC, 1, 10), mixed = { ...klass(CALC, { weak: 9 }), persons: Array.from({ length: 24 }, (_, i) => person(i + 1, i < 9 ? [...both, ...entries(PACK, 2, 12)] : entries(CALC, 9, 10))) };
  const facts = { ...mixed, questions: [1, 2, 3].map((n) => ({ id: `q${n}`, text: `¿${n}?`, answers: 20, wrong: 10 + n, who: [n], put: null })), words: [{ word: 'CANOA', people: 20, who: Array.from({ length: 12 }, (_, i) => i) }] };
  assert.deepEqual(allSays(facts).map((one) => one.say.kind), ['calc', 'question', 'question', 'question', 'pack', 'word']);
  const { says, more } = saysOf(facts);
  assert.equal(says.kind, 'calc');
  assert.deepEqual(more.map((one) => one.id), ['question:q3', 'pack:dinero', 'word:CANOA'], 'una sola pregunta, y tres frases como mucho');
  assert.ok(!JSON.stringify(saysOf(facts)).includes('userIds'), 'lo que se pinta al entrar no lleva a quién');
  assert.equal(texts(facts).filter((text) => text.startsWith('Va bien')).length, 0);
});

test('el porqué: 3 fallos o más y al menos la mitad', () => {
  const a = { id: 'a', text: 'A.' }, b = { id: 'b', text: 'B.' };
  assert.deepEqual(whyOf([a, a, a, null, b, null]), a);
  assert.equal(whyOf([a, a, a, null, b, null, null]), null);
  assert.equal(whyOf([a, a]), null);
  assert.equal(whyOf([]), null);
});

// ═════════════════════════ ¿cuántas veces diría algo falso? ═════════════════════════
const lcg = (seed) => { let s = seed; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
/** Parte de las veces que sale una frase de «la clase» con alumnos IGUALES, que no la merecen. */
function falseRate({ n = 24, p = 0.65, runs = 3000, make }) {
  const rnd = lcg(20270110);
  let said = 0, persons = 0, flagged = 0;
  for (let r = 0; r < runs; r += 1) {
    const plan = make(rnd), list = Array.from({ length: n }, (_, i) => person(i + 1, plan.map((keys) => ({ correct: rnd() < p, keys }))));
    for (const one of list) { persons += 1; if (strugglesWith(one.entries).length) flagged += 1; }
    if (allSays({ people: n, started: n, done: n, persons: list }).some((one) => ['calc', 'concept', 'pack'].includes(one.say.kind))) said += 1;
  }
  return { said: said / runs, person: flagged / persons };
}
const same = (key, count) => () => Array(count).fill([key]);

test('con 24 alumnos iguales que aciertan 65 de cada 100, la frase sale por azar menos del 5 % de las veces', () => {
  for (const count of [5, 6, 7, 8, 10, 20]) {
    const { said, person: one } = falseRate({ make: same(CALC, count) });
    assert.ok(said < 0.05, `${count} cuentas: la frase sale el ${(100 * said).toFixed(1)} %`);
    assert.ok(one < 0.065, `${count} cuentas: se señala a una persona el ${(100 * one).toFixed(1)} %`);
  }
  for (const count of [12, 15, 20]) assert.ok(falseRate({ make: same(PACK, count) }).said < 0.05, `planeta entero con ${count}`);
});

test('y en clases de cualquier tamaño, también', () => {
  for (const n of [12, 15, 16, 18, 20, 25, 26, 30]) for (const count of [5, 7, 10]) {
    const { said } = falseRate({ n, runs: 4000, make: same(CALC, count) });
    assert.ok(said < 0.055, `${n} personas y ${count} cuentas: ${(100 * said).toFixed(1)} %`);      // 4,7 % de verdad, y el margen de contar 4000 veces
  }
});

test('contenidos de Mates y Lengua: con 8 respuestas de cada persona, menos del 5 % aunque salgan diez paradas en el mes', () => {
  // En un mes salen muchos contenidos a la vez y cada uno es otra ocasión de decir algo falso: por eso 8 y no las 5 de las cuentas.
  // De diez contenidos, al azar; con cuatro respuestas para elegir se acierta una de cada cuatro sin saberla, y ya va dentro del 65 %.
  const concepts = Array.from({ length: 10 }, (_, i) => ({ ...FRACTIONS, id: `concept:mates:${i}` })), month = (stops) => (rnd) => Array.from({ length: stops * 10 }, () => [concepts[Math.floor(rnd() * 10)]]);
  for (const n of [24, 20, 12]) {
    for (const stops of [3, 6, 10]) {
      const { said } = falseRate({ n, runs: 400, make: month(stops) });
      assert.ok(said < 0.05, `${n} personas y ${stops} paradas: ${(100 * said).toFixed(1)} %`);
    }
    assert.ok(falseRate({ n, make: same(FRACTIONS, 10) }).said < 0.05, `${n} personas y una parada de ese contenido`);
  }
});
