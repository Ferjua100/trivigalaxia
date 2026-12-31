// Editar y apagar preguntas del juego (docs/AVISOS.md §3, §5 y §6): la huella, qué se admite en cada tipo, los mínimos por planeta y qué pasa cuando el juego trae otra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadPacks } from '../../server/services/packs.js';
import { checkChange, composeQuestions, hashOf, judgeFix, missingWithout } from '../../server/lib/questionFixes.js';
import { applyChanges, editableKeys } from '../../shared/question-reports.js';
import { findBadWord } from '../../server/lib/profanity.js';
import { FORMAT_KEYS } from '../../shared/formats.js';
import { createTestContext } from '../helpers.js';
import { ALL_TYPES, questionsIn } from '../avisos-kit.js';

const silent = { info() {}, warn() {}, error() {} };
const CONTENT = fileURLToPath(new URL('../../content/', import.meta.url));
const { packs, rules } = loadPacks(CONTENT, silent);
const real = packs.flatMap((pack) => pack.questions);
const find = (test) => real.find(test);
const good = (q, input, stored = null) => { const out = checkChange(q, stored, input, rules); assert.equal(out.errors, undefined, JSON.stringify(out.errors)); return out.changes; };
const bad = (q, input, field, index) => {
  const { errors } = checkChange(q, null, input, rules);
  assert.ok(errors?.length, `tenía que fallar: ${JSON.stringify(input)}`);
  const found = errors.find((one) => one.field === field && one.index === index);
  assert.ok(found, `${field}[${index}] en ${JSON.stringify(errors)}`);
  assert.doesNotMatch(found.message, /"|undefined|índice|caracteres|multiple|truefalse/, found.message);
  return found.message;
};
const rowOf = (q, changes, off = 0, updatedAt = 1) => ({ questionId: q.id, baseHash: hashOf(q), off, changes: changes && JSON.stringify(changes), updatedAt });

test('la huella: 32 cifras, no depende del orden de los campos ni del id, y cambia con cualquier dato', () => {
  const q = find((one) => one.t === 'multiple');
  assert.match(hashOf(q), /^[0-9a-f]{32}$/);
  assert.equal(hashOf(Object.fromEntries(Object.entries(q).reverse())), hashOf(q));
  assert.equal(hashOf({ ...q, id: 'otra', packId: 'otro' }), hashOf(q));
  assert.notEqual(hashOf({ ...q, a: (q.a + 1) % 4 }), hashOf(q));
});

test('todas las preguntas publicadas se pueden editar: guardar lo mismo no es un cambio, y cambiar solo la explicación vale', () => {
  let filtered = 0;
  for (const q of real) {
    const all = Object.fromEntries(editableKeys(q).map((key) => [key, structuredClone(q[key] ?? null)]));
    assert.deepEqual(checkChange(q, null, all, rules), { changes: null }, q.id);
    assert.deepEqual(checkChange(q, null, { x: 'Una explicación nueva.' }, rules), { changes: { x: 'Una explicación nueva.' } }, q.id);
    if (findBadWord(JSON.stringify(Object.values(all)))) filtered += 1;
  }
  assert.ok(filtered > 0, 'hay textos publicados que están bien y saltan en el filtro: también se pueden arreglar');
});

test('el filtro de palabras: solo en lo que se cambia', () => {
  const q = find((one) => one.t === 'multiple' && !one.oi);
  assert.match(bad(q, { q: '¿Quién es el más gilipollas de todos?' }, 'q'), /palabra que no vale/);
  bad(q, { o: [q.o[0], 'gilipollas', q.o[2], q.o[3]] }, 'o', 1);
  // Una publicada con esa palabra: se puede cambiar lo demás, también otra opción de la misma lista.
  const old = { ...q, o: ['gilipollas', 'Uno', 'Dos', 'Tres'], a: 1 };
  assert.deepEqual(good(old, { o: ['gilipollas', 'Uno', 'Dos', 'Cuatro'], x: 'Explicación más clara.' }), { o: ['gilipollas', 'Uno', 'Dos', 'Cuatro'], x: 'Explicación más clara.' });
});

test('elegir y verdadero o falso', () => {
  const q = find((one) => one.t === 'multiple' && !one.img && !one.oi), tf = find((one) => one.t === 'truefalse' && one.d === 4);
  assert.deepEqual(good(q, { q: '  ¿Cuál   es la buena?  ', a: (q.a + 1) % 4 }), { q: '¿Cuál es la buena?', a: (q.a + 1) % 4 });
  assert.equal(good(q, { q: ` ${q.q} ` }), null, 'solo espacios de más: no cambia nada');
  assert.deepEqual(good(tf, { a: !tf.a }), { a: !tf.a }, 'también las de Experto');
  assert.deepEqual(good(q, { t: 'write', d: 4, id: 'otra', img: 'foto:x', packId: 'z', x: 'Una explicación nueva.' }), { x: 'Una explicación nueva.' }, 'lo que no se puede cambiar se ignora');
  bad(q, { q: '' }, 'q'); bad(q, { q: '¿Qué?' }, 'q'); bad(q, { q: 'a'.repeat(151) }, 'q');
  bad(q, { x: '' }, 'x'); bad(q, { x: null }, 'x'); bad(q, { x: 'Corta' }, 'x');
  bad(q, { a: 4 }, 'a'); bad(q, { a: null }, 'a'); bad(q, { a: '1' }, 'a'); bad(tf, { a: 0 }, 'a');
  bad(q, { o: ['Uno', 'Dos', 'Tres'] }, 'o'); bad(q, { o: ['Uno', 'Dos', 'Tres', 'uno'] }, 'o'); bad(q, { o: ['Uno', 'Dos', 'Tres', ''] }, 'o', 3); bad(q, { o: 'Uno' }, 'o');
  bad(q, { o: ['Uno', 'Dos', 'Tres', 'Todas las anteriores'] }, 'o');
  bad(q, { o: ['a-b', 'a b', 'Tres', 'Cuatro'] }, 'o');
  const drawn = find((one) => one.t === 'multiple' && one.img);
  assert.deepEqual(good(drawn, { alt: 'Un dibujo de prueba' }), { alt: 'Un dibujo de prueba' });
  bad(drawn, { alt: null }, 'alt');
});

test('datos con mala forma: error en su campo, nunca una excepción', () => {
  const evil = [{ toString: 1 }, [{ toString: 1 }], [[1]], [null, null, null, null], 1e308, true, '', [], Array(500).fill('a'), { length: 4 }, 'a'.repeat(90_000)];
  for (const t of Object.keys(FORMAT_KEYS)) {
    const q = find((one) => one.t === t);
    for (const key of editableKeys(q)) for (const value of evil) {
      const out = checkChange(q, null, { [key]: value }, rules);
      assert.ok(out.errors ? out.errors.every((one) => typeof one.field === 'string' && one.message) : 'changes' in out, `${t}.${key}`);
    }
  }
  assert.deepEqual(checkChange(find((q) => q.t === 'multiple'), null, JSON.parse('{"__proto__":{"q":"Otra pregunta distinta"},"constructor":1}'), rules), { changes: null });
});

test('unir: textos y qué va con qué, con el mismo número de tarjetas y los mismos dibujos', () => {
  const q = find((one) => one.t === 'match' && one.li && !one.ri), last = q.l.length - 1, swap = (list) => [list[1], list[0], ...list.slice(2)];
  assert.deepEqual(good(q, { r: swap(q.r) }), { r: swap(q.r) });
  assert.deepEqual(good(q, { l: swap(q.l), li: swap(q.li) }), { l: swap(q.l), li: swap(q.li) });
  bad(q, { l: q.l.slice(0, last), r: q.r.slice(0, last), li: q.li.slice(0, last) }, 'l');
  bad(q, { li: [q.li[0], q.li[0], ...q.li.slice(2)] }, 'li'); bad(q, { li: null }, 'li'); bad(q, { li: q.li.map(() => 'bandera:it') }, 'li');
  bad(q, { r: q.r.map(() => 'Igual') }, 'r', 1);
  assert.equal(good(q, { ri: q.r }), null, 'dibujos donde no los había: no es algo que se pueda cambiar');
});

test('ordenar: textos, orden y rótulos', () => {
  const q = find((one) => one.t === 'order' && one.ends && !one.oi && !/^\d/.test(one.o[0]));
  assert.deepEqual(good(q, { o: [...q.o].reverse(), ends: ['Al principio', 'Al final'] }), { o: [...q.o].reverse(), ends: ['Al principio', 'Al final'] });
  assert.deepEqual(applyChanges(q, good(q, { ends: ['', ''] })).ends, undefined);
  bad(q, { ends: ['Uno', ''] }, 'ends'); bad(q, { o: [...q.o, 'Otra'] }, 'o');
  const numbers = find((one) => one.t === 'order' && one.o.every((text) => /^\d+$/.test(text)));
  assert.match(bad(numbers, { o: [numbers.o[1], numbers.o[0], ...numbers.o.slice(2)] }, 'o'), /no están en orden/);
});

test('escribir: la respuesta, las que también valen y la unidad', () => {
  const word = find((one) => one.t === 'write' && one.kind === 'text' && one.d > 1 && !one.ok), number = find((one) => one.t === 'write' && one.kind === 'number' && one.unit);
  assert.deepEqual(good(word, { ok: ['Otra', ' ', 'Más  cosas'] }), { ok: ['Otra', 'Más cosas'] });
  assert.equal(good(word, { ok: [] }), null);
  assert.deepEqual(good(number, { a: 1234, unit: '' }), { a: '1234', unit: null });
  assert.equal(applyChanges(number, { unit: null }).unit, undefined);
  bad(number, { a: 'doce' }, 'a'); bad(word, { a: '' }, 'a'); bad(word, { ok: Array(9).fill(0).map((_, i) => `Otra ${i}`) }, 'ok');
  const easy = find((one) => one.t === 'write' && one.kind === 'text' && one.d === 1);
  assert.match(bad(easy, { a: 'murciélago' }, 'a'), /En Fácil/);
});

test('tocar el mapa: qué zonas valen, de las de su mapa', () => {
  const q = find((one) => one.t === 'tap'), zones = Object.keys(rules.mapOf(q.map).zones), other = zones.find((key) => !q.a.includes(key));
  assert.deepEqual(good(q, { a: [other] }), { a: [other] });
  assert.deepEqual(good(q, { a: other }), { a: [other] });
  const two = { ...q, a: [q.a[0], other] };
  assert.equal(good(two, { a: [other, q.a[0]] }), null, 'las mismas en otro orden');
  bad(q, { a: [] }, 'a'); bad(q, { a: zones }, 'a'); bad(q, { a: ['la-luna'] }, 'a', 0);
  assert.equal(good(q, { map: 'otro', pin: 'x' }), null);
});

test('poner el reloj y pagar: la hora y la cantidad, si no salen de una cuenta', () => {
  const clock = find((one) => one.t === 'clock' && one.base === undefined && !one.img && !one.face && one.d === 1), pay = find((one) => one.t === 'pay' && one.cost === undefined && !one.fewest && !one.pieces && !one.same && one.a > 200);
  assert.deepEqual(good(clock, { a: '2:30' }), { a: ['2:30'] });
  assert.equal(good(clock, { a: clock.a[0] }), null, 'la misma hora escrita suelta');
  bad(clock, { a: '25:00' }, 'a'); bad(clock, { a: [] }, 'a');
  assert.match(bad({ ...clock, step: 30 }, { a: '2:10' }, 'a'), /no se llega/);
  assert.match(bad(pay, { a: 1 }, 'a'), /no se puede pagar eso/); bad(pay, { a: 'mucho' }, 'a');
  const counted = find((one) => one.t === 'clock' && one.base !== undefined), change = find((one) => one.t === 'pay' && one.cost !== undefined);
  assert.equal(good(counted, { a: ['3:00'] }), null); assert.equal(good(change, { a: 100 }), null);
  const drawn = find((one) => one.t === 'clock' && one.img?.startsWith('reloj:') && one.base === undefined && one.d === 1);
  if (drawn) assert.match(bad(drawn, { a: drawn.a[0] === '2:30' ? '3:30' : '2:30' }, 'a'), /reloj del dibujo/);
});

test('lo ya cambiado se queda si no se manda, y guardar lo publicado quita el cambio', () => {
  const q = find((one) => one.t === 'multiple' && !one.oi);
  assert.deepEqual(good(q, { x: 'Una explicación nueva.' }, { q: '¿Otra pregunta distinta?' }), { q: '¿Otra pregunta distinta?', x: 'Una explicación nueva.' });
  assert.equal(good(q, { q: q.q }, { q: '¿Otra pregunta distinta?' }), null);
});

test('al arrancar: misma huella, se aplica; otra huella o un cambio que ya no vale, manda la publicada', () => {
  const q = find((one) => one.t === 'multiple' && !one.oi), changes = { q: '¿Otra pregunta distinta?' };
  const fix = judgeFix(q, rowOf(q, changes), rules);
  assert.deepEqual([fix.stale, fix.off, fix.current.q, fix.current.a], [false, false, changes.q, q.a]);
  assert.ok(Object.isFrozen(fix.current));
  assert.equal(judgeFix(q, rowOf(q, changes, 1), rules).off, true);
  const other = judgeFix({ ...q, x: 'El juego trae otra explicación.' }, rowOf(q, changes, 1), rules);
  assert.deepEqual([other.stale, other.off, other.changes, other.current.q], [true, false, null, q.q]);
  for (const broken of [{ a: 9 }, { map: 'x' }, { o: { toString: 1 } }, { o: 7 }]) assert.equal(judgeFix(q, rowOf(q, broken), rules).stale, true, JSON.stringify(broken));
  assert.equal(judgeFix(q, { ...rowOf(q, null), changes: '{roto' }, rules).stale, true);
});

test('mínimos: hoy todos los planetas dejan apagar, y nunca se baja de ellos', () => {
  for (const pack of packs) for (const d of [1, 2, 3, 4]) for (const t of ['multiple', 'truefalse', 'match', 'tap', 'clock', 'pay']) {
    const q = pack.byDifficulty[d].find((one) => one.t === t);
    if (q) assert.equal(missingWithout(pack.questions, q, pack), null, `${pack.id} ${d} ${t}`);
  }
  // Se intenta apagar un planeta entero: las más antiguas se apagan y, al llegar al mínimo, las demás siguen.
  for (const id of ['mapas', 'relojes', 'dinero', 'mates']) {
    const pack = packs.find((one) => one.id === id);
    const { questions, refused } = composeQuestions(pack, pack.questions.map((q, i) => judgeFix(q, rowOf(q, null, 1, i), rules)));
    for (const d of [1, 2, 3, 4]) {
      const left = questions.filter((q) => q.d === d && !q.snd), count = (...types) => left.filter((q) => types.includes(q.t)).length;
      assert.ok(left.length >= 80 && count('multiple') >= 30, `${id} ${d}: ${left.length}`);
      if (pack.maps) assert.ok(count('tap') >= 25);
      if (pack.hands) assert.ok(count('clock', 'pay') >= 12);
    }
    assert.ok(refused.length && refused.every((fix) => fix.off === false));
  }
});

test('packs: lo cambiado y lo apagado llegan a list, get, cuentas y búsqueda por id; lo publicado no se toca', async (t) => {
  const { services, close } = await createTestContext({ packs: ALL_TYPES });
  t.after(close);
  const { packs: service, questions } = services, { one } = questionsIn({ services }), changed = one('multiple'), off = one('truefalse'), before = service.revision(), beta = service.get('beta');
  service.setFixes([rowOf(changed, { q: '¿Otra pregunta distinta?' }), rowOf(off, null, 1), { ...rowOf(off, null, 1), questionId: 'no-existe-1-001' }]);
  const pack = service.get('alfa');
  assert.ok(service.revision() > before && Object.isFrozen(pack) && Object.isFrozen(pack.questions));
  assert.equal(service.get('beta'), beta, 'los demás planetas no se rehacen');
  assert.equal(service.list().find(({ id }) => id === 'alfa'), pack);
  assert.equal(pack.questions.find(({ id }) => id === changed.id).q, '¿Otra pregunta distinta?');
  assert.ok(!pack.questions.some(({ id }) => id === off.id) && !pack.byDifficulty[1].some(({ id }) => id === off.id));
  assert.equal(pack.questionCounts[1], service.published()[0].questionCounts[1] - 1);
  assert.equal(service.toPublic(pack).questionCounts[1], pack.questionCounts[1]);
  assert.deepEqual([questions.getQuestion(off.id).q, questions.isOff(off.id), questions.isOff(changed.id), service.isQuestionOff('custom:1:1')], [off.q, true, false, false]);
  assert.deepEqual([questions.getQuestion(changed.id).q, service.original(changed.id).q], ['¿Otra pregunta distinta?', changed.q]);
  service.setFixes([]);
  assert.equal(service.get('alfa'), service.published()[0]);
});
