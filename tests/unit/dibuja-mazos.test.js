// «Dibuja y adivina»: qué tarjetas se preparan (shared/clasicos/dibuja/mazos.js), con las palabras de verdad (content/dibuja). docs/DIBUJA.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOPICS_MAX, TYPE_IDS, defaultConfig } from '../../shared/clasicos/dibuja/opciones.js';
import { newGame } from '../../shared/clasicos/dibuja/reglas.js';
import { DECK, MIX, available, decksFor } from '../../shared/clasicos/dibuja/mazos.js';
import { createRng } from '../../server/lib/rng.js';
import { ofSubject, readBank, typeOf } from '../../tools/validar-dibuja.mjs';

const bank = readBank(), entries = new Map([...bank.english.words, ...bank.school.words, ...bank.fun.words].map((e) => [e.w, e])), GRADES = [1, 2, 3, 4, 5, 6];
const config = (more = {}) => ({ ...defaultConfig(), ...more }), all = ({ words }) => Object.values(words).flat().map((card) => card.w);

test('versión normal: los seis tipos, cuarenta de cada uno, sin repetir y ninguna de un curso de más arriba', () => {
  for (const grade of GRADES) {
    const deck = decksFor(bank, config(), grade, createRng(grade)); assert.deepEqual(deck.types, TYPE_IDS); assert.equal(new Set(all(deck)).size, all(deck).length);
    for (const type of TYPE_IDS) { assert.equal(deck.words[type].length, DECK.cards, type); for (const { w } of deck.words[type]) { const e = entries.get(w); assert.ok(e.c <= grade, `${w}, ${grade}.º`); assert.equal(typeOf(e, bank.fun.themes), type, w); } }
  }
  assert.deepEqual(decksFor(bank, config(), 4, createRng('a')), decksFor(bank, config(), 4, createRng('a')), 'con el mismo azar, las mismas'); assert.notDeepEqual(all(decksFor(bank, config(), 4, createRng('a'))), all(decksFor(bank, config(), 4, createRng('b'))));
  assert.deepEqual(decksFor(bank, config(), null, createRng(1)), decksFor(bank, config(), 3, createRng(1)), 'sin saber el curso, como en 3.º');
});

test('la dificultad va con el curso: en 1.º casi todo es fácil, y en 6.º lo fácil es lo de menos', () => {
  const part = (grade) => { const n = [0, 0, 0]; for (let i = 0; i < 12; i++) for (const w of all(decksFor(bank, config(), grade, createRng(`${grade}-${i}`)))) n[entries.get(w).d - 1]++; const sum = n[0] + n[1] + n[2]; return n.map((x) => (10 * x) / sum); };
  const seen = GRADES.map(part); for (const grade of GRADES) { assert.equal(MIX[grade].reduce((a, b) => a + b), 10); for (const d of [0, 1, 2]) assert.ok(Math.abs(seen[grade - 1][d] - MIX[grade][d]) < 1.3, `${grade}.º: ${seen[grade - 1].map((x) => x.toFixed(1))}`); }
  assert.equal(seen[0][2], 0); assert.ok(seen[0][0] > 2 * seen[5][0]);
});

test('ningún tema tapa a los demás de su tipo', () => {
  const n = {}; for (let i = 0; i < 20; i++) for (const { w } of decksFor(bank, config(), 4, createRng(i)).words.cuento) { const { t } = entries.get(w); n[t] = (n[t] ?? 0) + 1; }
  assert.ok(n.cuentos > 0.35 * 20 * DECK.cards, JSON.stringify(n)); assert.ok(n.divertidas > 0.35 * 20 * DECK.cards, JSON.stringify(n));
});

test('versión de clase: las materias que se piden, o hasta seis con palabras para ese curso; y sobre todo, las de ese curso', () => {
  const two = decksFor(bank, config({ words: 'class', topics: ['geografia', 'cuerpo'] }), 4, createRng(2)); assert.deepEqual(two.types, ['geografia', 'cuerpo']);
  for (const id of two.types) for (const { w } of two.words[id]) assert.ok(ofSubject(bank, id).some((e) => e.w === w && e.c <= 4), `${w}: ${id}`);
  for (const grade of GRADES) {
    const deck = decksFor(bank, config({ words: 'class' }), grade, createRng(grade)); assert.ok(deck.types.length >= 5 && deck.types.length <= TOPICS_MAX, `${grade}.º: ${deck.types}`); assert.equal(new Set(all(deck)).size, all(deck).length, 'una palabra de dos materias sale por una sola');
    for (const id of deck.types) assert.ok(deck.words[id].length >= DECK.least, id);
  }
  assert.deepEqual(decksFor(bank, config({ words: 'class', topics: ['frases', 'musica'] }), 1, createRng(1)).types, ['musica'], 'en 1.º no hay frases hechas');
  assert.ok(decksFor(bank, config({ words: 'class', topics: ['frases'] }), 1, createRng(1)).types.length > 4, 'si solo se piden frases, las del curso'); assert.ok(decksFor(bank, config({ words: 'class', topics: ['nada-de-esto'] }), 3, createRng(1)).types.length > 4);
  assert.equal(all(decksFor(bank, config({ words: 'class', topics: ['naturales'] }), 5, createRng(3))).length, 3 * DECK.cards, 'con una sola materia, el triple');
  const own = (list) => list.filter((e) => e.c >= 4).length / list.length, natural = own(ofSubject(bank, 'naturales').filter((e) => e.c <= 5)), later = Array.from({ length: 10 }, (_, i) => decksFor(bank, config({ words: 'class', topics: ['naturales', 'frases'] }), 5, createRng(i)).words.naturales.map(({ w }) => entries.get(w))).flat();
  assert.ok(own(later) > 1.5 * natural, `de 4.º y 5.º: ${own(later).toFixed(2)}, y en el banco son ${natural.toFixed(2)}`);
});

test('en inglés: la palabra y cómo se dice en español; en 1.º, los tipos que tienen palabras', () => {
  const first = decksFor(bank, config({ english: 'both' }), 1, createRng(1)); assert.deepEqual(first.types, ['vivos', 'rico', 'trastos', 'fuera', 'hacer']);
  assert.deepEqual(decksFor(bank, config({ english: 'only' }), 6, createRng(1)).types, TYPE_IDS);
  for (const { w, es } of Object.values(first.words).flat()) { const e = bank.english.words.find((x) => x.w === w); assert.equal(e.es[0], es); assert.equal(e.c, 1); }
});

test('si alguien responde con fichas de letras, solo palabras cortas, y hay de sobra', () => {
  for (const grade of [1, 2]) for (const more of [{}, { words: 'class' }, { english: 'both' }]) {
    const deck = decksFor(bank, config(more), grade, createRng(grade), { tiles: true }); assert.ok(deck.types.length >= 5, `${grade}.º: ${deck.types}`);
    for (const w of all(deck)) assert.ok((w.match(/\p{L}/gu) ?? []).length <= DECK.tiles, w);
    if (!more.words && !more.english) for (const type of TYPE_IDS) assert.equal(deck.words[type].length, DECK.cards, type);
  }
  assert.ok(all(decksFor(bank, config(), 1, createRng(1))).some((w) => w.length > 20), 'sin fichas, salen también las largas');
});

test('la lista del profe: solo sus palabras', () => {
  assert.deepEqual(decksFor(bank, config({ words: 'class' }), 2, createRng(1), { list: ['río Guadalquivir', 'sol'] }), { types: ['lista'], words: { lista: [{ w: 'río Guadalquivir' }, { w: 'sol' }] } });
  // con fichas de letras, solo las cortas; si no quedan bastantes, todas
  const short = ['sol', 'luna', 'mar', 'río', 'nube', 'lluvia', 'viento', 'nieve'], cards = (list) => decksFor(bank, config({ words: 'class' }), 2, createRng(1), { list, tiles: true }).words.lista.map((card) => card.w);
  assert.deepEqual(cards(['río Guadalquivir', ...short]), short); assert.deepEqual(cards(['río Guadalquivir', ...short.slice(1)]), ['río Guadalquivir', ...short.slice(1)]);
});

test('cuántas hay de cada cosa, para no ofrecer lo que está vacío', () => {
  const first = available(bank, config({ words: 'class' }), 1), last = available(bank, config({ words: 'class' }), 6); assert.equal(first.frases, 0); assert.ok(first.naturales > 50);
  for (const { id } of bank.school.subjects) assert.equal(last[id], ofSubject(bank, id).length, id); assert.equal(Object.values(available(bank, config(), 6)).reduce((a, b) => a + b), bank.fun.words.length);
});

test('y con ellas se empieza una partida de verdad', () => {
  for (const more of [{}, { words: 'class' }, { words: 'class', topics: ['geometria'] }, { english: 'only' }]) for (const grade of [1, 6]) {
    const cfg = config(more), { state } = newGame({ config: cfg, seats: [{ base: 1 }, { base: 2 }, { base: 3 }, { base: 4 }], ...decksFor(bank, cfg, grade, createRng(5)) }, createRng(6));
    assert.ok(entries.has(state.card.w), state.card.w); const bytes = Buffer.byteLength(JSON.stringify(state)); assert.ok(bytes < 16_384, `${bytes} de los 65.536 que caben`);
  }
});
