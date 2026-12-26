// Deberes nuevos: constantes y funciones puras de shared/assignments.js (docs/DEBERES.md §21, unitarias 2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOLO_MODES } from '../../shared/constants.js';
import { KIND_IDS } from '../../shared/clasicos/calculo.js';
import {
  ASSIGNMENTS, CALC_OPS, CONCEPTS, PUBLIC_FIELDS, STOP_KINDS, charsOf, conceptCounts, goalOf, isBlind, isBlindStop, isFast, isLoadedName, isPlural, minutesOf, publicAssignment, questionSeconds, shownMinutes,
  stageOf, stopBlind, stopLabel, titleOf, whenOf,
} from '../../shared/assignments.js';

const NAMES = { mates: 'Matemáticas', lengua: 'Lengua', ingles: 'Inglés', naturaleza: 'Ciencias Naturales', largo: 'Cuerpo humano, salud y alimentación' };
const ask = (...packIds) => ({ kind: 'questions', packIds, count: 10, fixed: [] });
const calc = (ops, tables = []) => ({ kind: 'calc', ops, tables, count: 10 });
const CROSSWORD = { kind: 'crossword', secret: 'INVIERNO', count: 1 }, MISTAKES = { kind: 'mistakes', packIds: ['mates'], count: 5 };

test('el modo se llama «Deberes», como los de antes, y las operaciones son las de Cálculo', () => {
  assert.deepEqual([SOLO_MODES.assignment.id, SOLO_MODES.assignment.name], ['assignment', SOLO_MODES.homework.name]);
  assert.deepEqual([...CALC_OPS].sort(), [...KIND_IDS].sort());
  assert.deepEqual(STOP_KINDS, ['questions', 'mistakes', 'calc', 'crossword']);
  assert.ok(Object.isFrozen(ASSIGNMENTS));
  assert.deepEqual([ASSIGNMENTS.stops, ASSIGNMENTS.items, ASSIGNMENTS.goalShare, ASSIGNMENTS.goalCoins, ASSIGNMENTS.undoMs], [5, 40, 0.75, 40, 10_000]);
});

test('whenOf: hoy, mañana, esta semana, más adelante y pasado', () => {
  const cases = [                                                // el 2027-01-11 es lunes
    ['2027-01-10', '2027-01-11', 'past'], ['2027-01-11', '2027-01-11', 'today'], ['2027-01-12', '2027-01-11', 'tomorrow'], ['2027-01-13', '2027-01-11', 'soon'], ['2027-01-17', '2027-01-11', 'soon'], ['2027-01-18', '2027-01-11', 'later'],
    ['2027-01-17', '2027-01-14', 'soon'], ['2027-01-18', '2027-01-14', 'later'],                 // jueves: aún es «Esta semana»
    ['2027-01-18', '2027-01-15', 'soon'], ['2027-01-22', '2027-01-15', 'soon'], ['2027-01-23', '2027-01-15', 'later'],     // viernes: «Los próximos días»
    ['2027-01-15', '2027-01-10', 'soon'], ['2027-01-17', '2027-01-10', 'soon'], ['2027-01-18', '2027-01-10', 'later'],     // domingo
    ['2027-03-28', '2027-03-27', 'tomorrow'], ['2027-01-01', '2026-12-31', 'tomorrow'],         // cambio de hora y de año
  ];
  for (const [due, today, want] of cases) assert.equal(whenOf(due, today), want, `${due} visto el ${today}`);
});

test('titleOf: los temas, sin repetir y como mucho 3; nunca la palabra secreta ni una palabra que señale', () => {
  const cases = [
    [[ask('mates')], 'Matemáticas'], [[ask('mates'), CROSSWORD], 'Mates y crucigrama'], [[ask('mates'), ask('mates')], 'Matemáticas'], [[ask('lengua', 'ingles', 'mates')], 'Lengua, Inglés y Mates'], [[ask('lengua', 'ingles')], 'Lengua e Inglés'],
    [[ask('lengua', 'ingles'), calc(['resta']), CROSSWORD], 'Lengua, Inglés y 2 más'], [[MISTAKES], 'Repaso'], [[calc(['tablas'], [7])], 'Tabla del 7'], [[calc(['resta'])], 'Restas'], [[calc([])], 'Cálculo'],
    [[calc(['resta']), ask('mates')], 'Matemáticas'], [[calc(['resta']), CROSSWORD], 'Restas y crucigrama'], [[CROSSWORD, ask('ingles')], 'Crucigrama e Inglés'], [[ask()], 'Deberes'], [[], 'Deberes'],
  ];
  for (const [tasks, want] of cases) assert.equal(titleOf(tasks, NAMES), want);
  assert.equal(titleOf([ask('mates')], new Map(Object.entries(NAMES))), 'Matemáticas', 'vale un Map o un objeto');
  for (const tasks of [[ask('largo', 'naturaleza')], [ask('largo', 'naturaleza', 'mates')], [ask('largo'), CROSSWORD, calc(['suma', 'resta'])]]) {
    const title = titleOf(tasks, NAMES);
    assert.ok(title.length <= ASSIGNMENTS.titleMax, title);
    assert.doesNotMatch(title, /refuerzo|medida|grupo|invierno|[,y] *$/i);
  }
  assert.ok(titleOf([ask('x')], { x: 'A'.repeat(80) }).length === ASSIGNMENTS.titleMax);
});

test('stopLabel: lo que lee el alumno. No dice el contenido elegido ni que alguien los ha escogido por algo', () => {
  assert.equal(stopLabel(ask('mates'), NAMES), 'Matemáticas');
  assert.equal(stopLabel({ ...ask('mates'), concept: 'fracciones' }, NAMES), 'Matemáticas');
  assert.equal(stopLabel(ask('mates', 'lengua'), NAMES), 'Mates y Lengua');
  assert.equal(stopLabel(ask('mates', 'lengua', 'ingles', 'naturaleza'), NAMES), 'Mates, Lengua y 2 más');
  assert.equal(stopLabel({ ...ask('mates'), count: 2, fixed: ['mates-1-001', 'mates-1-002'] }, NAMES), 'De tu profe');
  assert.equal(stopLabel({ ...ask('mates'), count: 10, fixed: ['mates-1-001'] }, NAMES), 'Matemáticas', 'con una elegida y nueve no, el tema');
  assert.equal(stopLabel(MISTAKES, NAMES), 'Repaso');
  assert.equal(stopLabel(CROSSWORD, NAMES), 'Crucigrama');
  assert.deepEqual([calc(['suma', 'resta']), calc(['tablas'], [2, 5]), calc(['tablas'], [2, 5, 7]), calc(['division']), calc(['retos']), calc(['suma', 'tablas'])].map((task) => stopLabel(task)),
    ['Sumas y restas', 'Tablas del 2 y del 5', 'Tablas', 'Divisiones', 'Cálculo', 'Cálculo']);
});

test('minutesOf: con el curso de la clase; de 5 en 5 pasados los 10, solo para el alumno', () => {
  assert.equal(minutesOf([]), 0);
  assert.equal(minutesOf([{ kind: 'questions', total: 10, seconds: 36 }], 3), 6);
  assert.equal(minutesOf([{ kind: 'calc', total: 20 }], 1), 5);
  assert.equal(minutesOf([{ kind: 'calc', total: 20 }], 3), 4);
  assert.equal(minutesOf([{ kind: 'crossword', total: 6 }], 1), 4);
  assert.equal(minutesOf([{ kind: 'questions', total: 10, seconds: 36 }, { kind: 'calc', total: 10 }, { kind: 'crossword', total: 6 }], 3), 11);
  assert.deepEqual([1, 6, 10, 11, 13, 22, 24].map(shownMinutes), [1, 6, 10, 10, 15, 20, 25]);
  // leer con 45 palabras por minuto o con 135 no cuesta lo mismo, y la explicación nunca suma más de 12 s
  const q = { t: 'multiple', d: 2, q: 'uno dos tres cuatro cinco seis', o: ['a', 'b', 'c'], x: 'palabra '.repeat(200) };
  assert.equal(questionSeconds(q, 1), 12 + 5 + 4 + 12 + 2);
  assert.equal(questionSeconds(q, 6), 4 + 5 + 4 + 12 + 2);
  assert.ok(questionSeconds({ t: 'match', real: 4, q: 'Une', l: ['a'], r: ['b'], x: '' }, 3) > 20);
});

test('isFast, isBlind y stopBlind: sin tiempo de leer, y solo cuentan las falladas', () => {
  const hit = { id: 'mates-1-001', correct: true }, miss = { ...hit, correct: false };
  assert.deepEqual([1499, 1500].map((ms) => isFast({ ...miss, ms }, 20)), [true, false]);
  assert.deepEqual([2399, 2400].map((ms) => isFast({ ...miss, ms }, 200)), [true, false], '12 ms por letra');
  assert.deepEqual([999, 1000].map((ms) => isFast({ id: 'calc:71:3', ms }, 5000)), [true, false], 'en una cuenta, un segundo');
  assert.equal(isFast({ ...miss }, 200), false, 'sin tiempo apuntado no se supone nada');
  assert.deepEqual([isBlind({ ...miss, ms: 500 }, 50), isBlind({ ...hit, ms: 500 }, 50), isBlind({ ...miss, ms: 9000 }, 50)], [true, false, false]);
  const run = (blind, rest) => [...Array(blind).fill({ ...miss, ms: 400, chars: 60 }), ...Array(rest).fill({ ...hit, ms: 400, chars: 60 })];
  assert.deepEqual([run(4, 4), run(4, 5), run(3, 0), run(5, 5), run(0, 10), []].map(stopBlind), [true, false, false, true, false, false]);
  assert.deepEqual([[4, 8], [4, 9], [3, 3]].map(([blind, answered]) => isBlindStop(blind, answered)), [true, false, false]);
  assert.equal(charsOf({ q: '1234', o: ['12', '3'] }), 7);
  assert.equal(charsOf({ q: '1234', l: ['12'], r: ['3'] }), 7);
});

test('goalOf y stageOf: 3 de cada 4, nunca con menos de 8, y cinco aspectos', () => {
  assert.deepEqual([7, 8, 12, 24, 25].map((n) => goalOf(n)), [null, 6, 9, 18, 19]);
  assert.equal(goalOf(20, [0.5, 0.5, 0.5]), 12, 'media + 10 puntos');
  assert.equal(goalOf(20, [0.1, 0.1, 0.1]), 10, 'nunca menos de la mitad');
  assert.equal(goalOf(20, [1, 1, 1]), 15, 'ni más de 3 de cada 4');
  assert.equal(goalOf(20, [0.1, 0.1]), 15, 'con menos de 3 tandas aún no se sabe');
  assert.deepEqual([0, 1, 4, 5, 9, 10, 14, 15, 17, 18, 24].map((done) => stageOf(done, 18)), [0, 0, 0, 1, 2, 2, 3, 3, 3, 4, 4]);
  assert.equal(stageOf(1, 4), 0, 'el primer aspecto necesita dos personas');
  assert.deepEqual([stageOf(5, null), stageOf(5, 0)], [0, 0]);
});

test('nombres de grupo que señalan: avisa con la palabra entera, no con un trozo', () => {
  for (const name of ['Refuerzo', 'los lentos', 'APOYO 2', 'Adaptación', 'Grupo NEE', 'acneae', 'AL', 'PT', 'TDAH']) assert.equal(isLoadedName(name), name !== 'acneae', name);
  for (const name of ['Cometa', 'Al ataque', 'Los listones', 'Neptuno', '', null]) assert.equal(isLoadedName(name), false, String(name));
});

test('contenidos: cuántas se ofrecen y «les cuesta» o «les cuestan», para todos los que hay', () => {
  assert.deepEqual([0, 4, 5, 9, 10, 60].map(conceptCounts), [[], [], [5], [5], [5, 10], [5, 10]]);
  const SINGULAR = new Set(['numeracion', 'comparar', 'ortografia', 'oracion', 'formacion-palabras', 'comprension']);
  for (const pack of CONCEPTS.packs) {
    const { concepts } = JSON.parse(readFileSync(new URL(`../../content/conceptos/${pack}.json`, import.meta.url), 'utf8'));
    assert.ok(concepts.some((concept) => concept.id === CONCEPTS.never));
    for (const { id, short } of concepts) assert.equal(isPlural(short), !SINGULAR.has(id), `A 9 les ${isPlural(short) ? 'cuestan' : 'cuesta'} ${short}`);
  }
});

test('publicAssignment: lista cerrada, sin tocar lo que recibe', () => {
  const body = {
    today: '2027-01-10', secreto: 1,
    question: { id: 'mates-3-001', d: 3, difficulty: 3, q: '¿?', options: ['a', 'b'], a: 1, image: { src: '/x.png', alt: 'x', who: 9 }, hands: { purse: [[200, 1]], cost: 5 } },
    game: { id: 'g', score: 40, difficulty: 3, currentDifficulty: 3, assignment: { id: 31, pos: 1, tailored: true } }, result: { correct: true, points: 100, texts: { 12: 'España', t: 'clock', plan: 1 } },
    cards: [{ id: 31, title: 'Mates', stops: [{ id: 71, pay: 2, packs: [{ id: 'mates', price: 3 }] }], message: null }],
  };
  const copy = structuredClone(body);
  assert.deepEqual(publicAssignment(body), {
    today: '2027-01-10', question: { id: 'mates-3-001', q: '¿?', options: ['a', 'b'], image: { src: '/x.png', alt: 'x' }, hands: { purse: [[200, 1]] } },
    game: { id: 'g', assignment: { id: 31, pos: 1 } }, result: { correct: true, texts: { 12: 'España', t: 'clock' } }, cards: [{ id: 31, title: 'Mates', stops: [{ id: 71, packs: [{ id: 'mates' }] }], message: null }],
  });
  assert.deepEqual(body, copy);
  assert.deepEqual(publicAssignment({ game: { mode: { d: 3 } }, today: { x: 1 } }), { game: {} }, 'un objeto donde se esperaba un valor no sale');
  assert.deepEqual(publicAssignment({ finished: true }), { finished: true });
  assert.deepEqual(publicAssignment({ finished: { rows: 5, stars: 3 } }), { finished: { rows: 5 } });
  assert.deepEqual(publicAssignment({ constructor: 1, __proto__: { q: 1 }, toString: 2 }), {}, 'los nombres de Object no cuentan como apuntados');
  // ni un nombre prohibido en toda la lista (aparte, la tarjeta de los de antes, que hoy ya enseña su dificultad, y los minutos de un reloj)
  const walk = (shape, path) => (shape === true ? [] : Object.entries(shape).flatMap(([key, child]) => (key === 'homework' ? [] : [[key, `${path}.${key}`], ...walk(child, `${path}.${key}`)])));
  for (const [key, path] of walk(PUBLIC_FIELDS, '')) if (!path.endsWith('.texts.shift')) assert.doesNotMatch(key, /^(d|real|difficulty|currentDifficulty|finalDifficulty|score|points|pay|stars|bag|secretPrize|tailored|audience|recipe|concept|need|picks|shift|username|userId)$/, path);
});
