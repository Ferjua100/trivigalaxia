// Cuántas preguntas de hacer salen (docs/HACER.md §6): en una partida solo de Tictac y Hucha, 4 de cada 10, repartidas y con al menos 3 de cada 10 de elegir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewFormat } from '../../shared/formats.js';
import { handsCardCap, handsShare, wantsHands } from '../../shared/hands.js';
import { createRng } from '../../server/lib/rng.js';
import { loadPacks } from '../../server/services/packs.js';
import { formatCap, spreadHands } from '../../server/services/questions.js';
import { createTestContext } from '../helpers.js';
import { DOING_PACKS, isHands, longestRun } from '../hacer-kit.js';

const isCard = (q) => isNewFormat(q.t) && !isHands(q);
const count = (list, want) => list.filter(want).length;
const list = (text) => [...text].map((c, id) => ({ id, t: { h: id % 2 ? 'clock' : 'pay', c: 'match', '-': 'multiple' }[c] }));
const shape = (items) => items.map((q) => (isHands(q) ? 'h' : isCard(q) ? 'c' : '-')).join('');

async function questionsOf(t) {
  const tc = await createTestContext({ packs: DOING_PACKS });
  t.after(() => tc.close());
  return tc.services;
}

test('la parte de cada una: 4 de cada 10 de hacer, 2 de los otros formatos y, sea cual sea el número, 3 de cada 10 de elegir', () => {
  assert.deepEqual([1, 5, 8, 10, 15, 20].map(handsShare), [0, 2, 3, 4, 6, 8]);
  assert.deepEqual([1, 5, 8, 10, 15, 20].map(handsCardCap), [1, 1, 1, 2, 3, 4]);
  for (let n = 5; n <= 60; n++) {
    assert.ok(n - handsShare(n) - handsCardCap(n) >= Math.round(n * 0.3), String(n));
    assert.ok(handsCardCap(n) <= formatCap(n), String(n));
  }
});

test('de una en una: su parte justa en cada tramo de 10, en sitios distintos y nunca dos seguidas', () => {
  const rng = createRng('sitios'), starts = new Set();
  for (const total of [5, 8, 10, 15, 20, 24, null]) for (let game = 0; game < 200; game++) {
    const types = [];
    while (types.length < (total ?? 40)) types.push(wantsHands(types, total, rng()) ? 'clock' : 'multiple');
    const own = (from) => types.slice(from, from + 10).filter((t) => t === 'clock').length;
    for (let from = 0; from < types.length; from += 10) assert.equal(own(from), handsShare(Math.min(10, types.length - from)), `${total}: ${types}`);
    assert.equal(longestRun(types, (t) => t === 'clock'), 1);
    starts.add(types.slice(0, 10).join());
  }
  assert.ok(starts.size > 20, 'no va siempre igual');
  // si se han juntado porque no quedaban de las otras, nunca pide la tercera
  assert.equal(wantsHands(['multiple', 'multiple', 'multiple', 'multiple', 'multiple', 'multiple', 'clock', 'pay'], 10, 0), false);
  // si faltan y no caben sueltas, sí la segunda
  assert.equal(wantsHands([...Array(7).fill('multiple'), 'clock'], 10, 0.99), true);
});

test('de golpe: sueltas mientras quepan; dos seguidas solo si son más de la mitad, y tres solo sin remedio', () => {
  const rng = createRng('golpe');
  for (let i = 0; i < 500; i++) {
    const own = rng.int(0, 12), cards = rng.int(0, 3), rest = rng.int(1, 12);
    const items = rng.shuffle(list('h'.repeat(own) + 'c'.repeat(cards) + '-'.repeat(rest))), previous = rng.pick([null, { t: 'multiple' }, { t: 'pay' }]);
    const out = spreadHands(items, previous), text = shape(out), others = cards + rest;
    assert.deepEqual(out.map((q) => q.id).sort((a, b) => a - b), items.map((q) => q.id).sort((a, b) => a - b), 'las mismas');
    const longest = longestRun([previous, ...out].filter(Boolean), isHands);
    if (own + (isHands(previous) ? 1 : 0) <= others + 1) assert.ok(longest <= 1, text);
    else if (own + (isHands(previous) ? 1 : 0) <= 2 * (others + 1)) assert.ok(longest <= 2, text);
    if (cards <= rest) assert.ok(!text.replaceAll('h', '').includes('cc'), text);
  }
  assert.equal(shape(spreadHands(list('hhhh'))), 'hhhh');
  assert.equal(shape(spreadHands(list('-h--h-h-'))), '-h--h-h-', 'lo que ya está bien no se toca');
});

test('el planeta lo dice el manifiesto: Tictac y Hucha, y ninguno más; con 25 de hacer o más en cada dificultad', () => {
  const { packs } = loadPacks(new URL('../../content/', import.meta.url).pathname, { info() {}, warn() {}, error() {} });
  assert.deepEqual(packs.filter((p) => p.hands).map((p) => p.id), ['relojes', 'dinero']);
  for (const pack of packs.filter((p) => p.hands)) for (const d of [1, 2, 3, 4]) assert.ok(count(pack.byDifficulty[d], isHands) >= 25, `${pack.id} ${d}`);
});

test('elegir: en cada dificultad y con cualquiera, 4 de 10; mezclado con otro planeta, el tope de siempre; y según el nivel de la pestaña', async (t) => {
  const { questions } = await questionsOf(t);
  const pick = (extra) => questions.pickQuestions({ packIds: ['tic', 'hucha'], difficulty: 1, count: 10, formats: 3, sounds: true, ...extra });
  let mixedHands = 0, mixedMost = 0;
  for (let i = 0; i < 40; i++) {
    for (const packIds of [['tic'], ['hucha'], ['tic', 'hucha']]) for (const difficulty of [1, 2, 3, 4, 'any']) {
      const own = pick({ packIds, difficulty });
      assert.deepEqual([own.length, count(own, isHands)], [10, 4]);
      assert.ok(count(own, isCard) <= 2 && count(own, (q) => !isNewFormat(q.t)) >= 4 && longestRun(own, isHands) === 1);
      assert.ok(own.every((q, n) => !n || !(isCard(q) || q.snd) || !(isCard(own[n - 1]) || own[n - 1].snd)), 'ni dos tarjetas ni dos sonidos seguidos');
    }
    assert.deepEqual([5, 15, 20].map((n) => count(pick({ count: n, fill: true }), isHands)), [2, 6, 8]);
    const mixed = pick({ packIds: ['tic', 'hucha', 'beta'] });
    assert.ok(count(mixed, (q) => isNewFormat(q.t)) <= 3 && longestRun(mixed, (q) => isNewFormat(q.t)) <= 1);
    mixedHands += count(mixed, isHands); mixedMost = Math.max(mixedMost, count(mixed, isHands));
    for (const formats of [2, 1, true, 0]) {
      const old = pick({ formats });
      assert.ok(old.length === 10 && !old.some(isHands) && count(old, isCard) <= 3, String(formats));
    }
    assert.ok(count(pick({ own: null }), (q) => isNewFormat(q.t)) <= 3, 'sin la regla, como en una mezcla');
    assert.deepEqual([1, 0].map((own) => isHands(pick({ count: 1, own })[0])), [true, false]);
    assert.ok(!pick({ count: 1, own: 0, cards: false, sounds: false }).some((q) => isNewFormat(q.t)));
    assert.ok(isHands(pick({ count: 1, own: 1, cards: false })[0]), 'que no toquen tarjetas no quita las de hacer');
  }
  assert.ok(mixedHands > 0 && mixedMost <= 3);
  assert.deepEqual(pick({ seed: 'x' }), pick({ seed: 'x' }));
  const every = pick({ count: 1000 });
  assert.deepEqual([new Set(every.map((q) => q.id)).size, count(every, isHands)], [every.length, 20], 'si faltan de un tipo se completa con lo que haya');
});

test('primero las que no se han visto; cuando se acaban, la que se vio hace más tiempo', async (t) => {
  const { questions, users } = await questionsOf(t);
  const user = users.create({ username: 'Reloj1', passwordHash: 'x', recoveryHash: 'x', grade: 3, avatar: 'lumi' }), games = [];
  for (let i = 0; i < 6; i++) {
    const own = questions.pickQuestions({ userId: user.id, packIds: ['tic', 'hucha'], difficulty: 1, count: 10, formats: 3 }).filter(isHands).map((q) => q.id);
    questions.markSeen(user.id, own);
    games.push(own);
    await new Promise((resolve) => setTimeout(resolve, 3)); // que cada partida tenga su hora
  }
  assert.equal(new Set(games.slice(0, 5).flat()).size, 20, 'hay 20: en cinco partidas no se repite ninguna');
  // Tictac y Hucha se reparten la partida, 2 y 2 o 3 y 1: en la sexta, de cada planeta vuelven las que se vieron hace más tiempo
  const planet = (id) => id.split('-')[0], seenIn = (id) => games.findIndex((own) => own.includes(id)), oldest = (ids) => ids.map(seenIn).sort((a, b) => a - b);
  for (const one of ['tic', 'hucha']) {
    const back = games[5].filter((id) => planet(id) === one);
    assert.deepEqual(oldest(back), oldest(games.slice(0, 5).flat().filter((id) => planet(id) === one)).slice(0, back.length), `${one}: ${JSON.stringify(games)}`);
  }
});
