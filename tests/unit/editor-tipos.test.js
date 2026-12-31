// Tocar el mapa, poner el reloj y pagar escritos por un profe (docs/FORMATOS.md §5): lo que se entiende, lo que sale solo, los fallos y la lista de mapas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatErrors } from '../../shared/formats.js';
import { CLOCK_FACES, HANDS_KEYS, countPayments, goodPayment, handsErrors, handsQuestionErrors, parsePurse } from '../../shared/hands.js';
import { autoPurse, handsAdvice, purseText, readHour, readMoney, readPurse, tidyHands } from '../../shared/teacher-formats.js';
import { validateQuestion } from '../../server/services/custom/validate.js';
import { checkTap, mapList } from '../../server/services/custom/maps.js';
import { csvToQuestions, questionsToCsv } from '../../server/services/custom/csv.js';
import { loadMapCatalog } from '../../server/services/maps.js';
import { REAL_CONTENT } from '../tablero-kit.js';

const catalog = loadMapCatalog(REAL_CONTENT, fileURLToPath(new URL('../../public', import.meta.url)));
const official = (name) => JSON.parse(readFileSync(new URL(`../../content/${name}.json`, import.meta.url))).questions;
const check = (question) => validateQuestion(question, undefined, undefined, (raw, errors) => checkTap(raw, catalog, errors));
const valueOf = (question) => { const result = check(question); assert.ok(result.ok, JSON.stringify(result.errors)); return result.value; };
const tidy = (t, own) => { const { value, errors } = tidyHands({ t, ...own }); assert.deepEqual(errors, [], JSON.stringify(own)); return value; };
const fails = (t, own) => { const { value, errors } = tidyHands({ t, ...own }); assert.equal(value, null, JSON.stringify(own)); return errors.map((error) => error.field); };

test('se leen las horas, el dinero y los monederos como los escribe una persona', () => {
  for (const text of ['16:35', '16.35', '16,35', '16h35', ' 16:35 h ', '16:35:00']) assert.equal(readHour(text), 995, text);
  assert.deepEqual(['5', '05:09', '0:00', '24:00', '5:60', '5:7', 'cinco', '', null, 5].map(readHour), [300, 309, 0, null, null, null, null, null, null, null]);
  for (const text of ['3,40', '3.4', '3,40 €', '€3,40', '3,40 euros', 340]) assert.equal(readMoney(text), 340, String(text));
  assert.deepEqual(['50 céntimos', '50 c', '0,05', '5', '3,405', '-3', '0', 3.4, 0, 'e'].map(readMoney), [50, 50, 5, 500, null, null, null, null, null, null]);
  const three = [[200, 2], [100, 1], [20, 3]];
  for (const text of ['2x2e+1e+3x20c', '2 de 2 €, 1 de 1 €, 3 de 20 c', '3 monedas de 20 céntimos y 1 € y 2x2€', [[20, 3], [200, 2], [100, 1], [50, 0]]]) assert.deepEqual(readPurse(text), three, String(text));
  assert.deepEqual(['3 de 20', '2x3e', 'nada', [[3, 1]], [[200, 1.5]], [], {}].map(readPurse), Array(7).fill(null));
  assert.equal(purseText(three), '2x2e+1e+3x20c');
});

test('reloj: con la hora basta, lo demás sale solo, y nunca empieza en la respuesta', () => {
  assert.deepEqual(tidy('clock', { a: '16:35' }), { a: ['4:35'] });
  assert.deepEqual(tidy('clock', { a: '16:37', face: 'digital de 24 horas' }), { a: ['16:37'], face: 'digital24', step: 1 });
  assert.deepEqual(tidy('clock', { a: ['3:00', '15:00', ''] }), { a: ['3:00'] });
  assert.deepEqual(tidy('clock', { base: '3:40', shift: 50 }), { a: ['4:30'], from: '3:40', base: '3:40', shift: 50 });
  for (const face of Object.keys(CLOCK_FACES)) {
    for (let n = 0; n < 1440; n += 7) {
      const a = `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, value = tidy('clock', { a, face });
      assert.deepEqual([handsErrors({ t: 'clock', ...value }), tidy('clock', value)], [[], value], `${face} ${a}`);
    }
  }
  assert.deepEqual([fails('clock', {}), fails('clock', { a: '5:00', from: '17:00' }), fails('clock', { a: '5:05', step: 15 }), fails('clock', { a: ['5:00', '99'] }), fails('clock', { shift: 20 })], [['a'], ['from'], ['step'], ['a[1]'], ['base']]);
});

test('pagar: el monedero sale solo, siempre se puede pagar con él y casi nunca con una pieza', () => {
  for (let a = 1; a <= 50_000; a += a < 1200 ? 1 : 311) {
    const value = tidy('pay', { a }), q = { t: 'pay', d: 2, q: '', ...value };
    assert.deepEqual(handsErrors(q), [], a);
    assert.ok(a <= 2 || a > 10_000 || (goodPayment(q).length > 1 && countPayments(a, parsePurse(q.purse)) > 1), `${a}: ${q.purse}`);
    if (a % 10 === 0 && a <= 1000) assert.deepEqual(handsQuestionErrors(q).errors, [], `${a}: cumple también las reglas de las del juego`);
    if (a % 50 === 0) assert.deepEqual(handsErrors({ t: 'pay', ...tidy('pay', { a, fewest: true }) }), []);
  }
  for (const [a, pieces, same] of [[100, 6], [340, 5], [50_000, 24], [38_888, 24], [500, 1], [100, 5, true], [60, 3, true]]) {
    const value = tidy('pay', { a, pieces, same });
    assert.equal(goodPayment(value).length, pieces);
    assert.deepEqual(tidy('pay', value), value);
  }
  assert.deepEqual(tidy('pay', { cost: '2,60', paid: '5 €', purse: '1e+2x50c+2x20c' }), { a: 240, purse: '1e+2x50c+2x20c', cost: 260, paid: 500 });
  assert.equal(autoPurse({ a: 3, pieces: 5 }), null);
  assert.deepEqual([fails('pay', {}), fails('pay', { a: 340, purse: '1e' }), fails('pay', { a: 3, pieces: 5 }), fails('pay', { a: 1, same: true }), fails('pay', { a: 501, cost: 2 }), fails('pay', { a: 5, same: 'sí' })], [['a'], ['purse'], ['pieces'], ['same'], ['paid'], ['same']]);
});

test('las del juego se guardan tal cual (el monedero, de mayor a menor), y las de tocar también', () => {
  for (const q of [...official('hands-questions/relojes'), ...official('hands-questions/dinero')]) {
    const own = Object.fromEntries(HANDS_KEYS[q.t].filter((key) => q[key] !== undefined).map((key) => [key, key === 'purse' ? purseText(parsePurse(q.purse)) : q[key]]));
    assert.deepEqual(tidy(q.t, q), own, q.id);
    assert.ok(Array.isArray(handsAdvice({ ...q, ...own })));
  }
  let seen = 0;
  for (const q of official('map-questions/mapas')) {
    const errors = [], out = checkTap(q, catalog, errors);
    assert.deepEqual([errors, out], [[], { map: q.map, a: q.a, ...(q.pin && { pin: q.pin }), ...(q.look && { look: q.look }) }], q.id);
    seen += 1;
  }
  assert.ok(seen > 0);
});

test('los consejos no impiden guardar', () => {
  const advice = (q) => handsAdvice({ d: 1, q: 'Paga.', ...q, ...tidy(q.t, q) });
  assert.deepEqual(advice({ t: 'pay', a: 340 }), []);
  assert.match(advice({ t: 'pay', a: 100, purse: '1e+2x50c' }).join(), /una sola|Se contesta con/);
  assert.match(advice({ t: 'pay', a: 100, purse: '2x50c' }).join(), /vaciando el monedero/);
  assert.match(advice({ t: 'pay', a: 340, fewest: true }).join(), /menos monedas/);
  assert.match(advice({ t: 'clock', a: '5:07' }).join(), /de uno en uno/);
});

test('todos los mapas del juego tienen su familia, sus sitios y nombres para personas', () => {
  const { families, maps } = mapList(catalog);
  assert.equal(maps.length, catalog.size);
  assert.ok(!families.some(({ id }) => id === 'otros'), 'un mapa nuevo va en una familia (custom/maps.js)');
  assert.deepEqual([...new Set(maps.map((map) => map.family))], families.map(({ id }) => id));
  for (const map of maps) {
    assert.ok(map.name && map.what && /^\/maps\/[0-9a-f]{12}\.json$/.test(map.src) && map.zones.length > 1, map.id);
    for (const { key, name } of map.points) assert.ok(name && !/-|\d/.test(name) && name !== key, `${map.id}: el punto «${key}» necesita un nombre`);
    for (const { key, name } of map.zones) {
      const errors = [];
      assert.deepEqual(checkTap({ map: map.name, a: name }, catalog, errors), { map: map.id, a: [key] }, `${map.id} ${key}`);
      assert.deepEqual(errors, []);
    }
    for (const { key, name } of map.points) assert.equal(checkTap({ map: map.id, a: map.zones[0].key, pin: name }, catalog, []).pin, key);
  }
  assert.ok(JSON.stringify({ families, maps }).length < 130_000);   // 111 KB con 81 mapas (27 comprimidos), y solo la pide el editor del profe
});

test('tocar: por clave o por nombre, con pistas si no se encuentra', () => {
  const spain = (own) => { const errors = []; return [checkTap({ map: 'espana-comunidades', ...own }, catalog, errors), errors.map((error) => `${error.field}: ${error.message}`).join()]; };
  for (const a of ['aragon', 'Aragón', ' ARAGON ', ['aragon']]) assert.deepEqual(spain({ a }), [{ map: 'espana-comunidades', a: ['aragon'] }, '']);
  assert.match(spain({ a: 'Aragin' })[1], /^a: .*¿Será «Aragón»\?/);
  assert.match(spain({ a: 'Marte' })[1], /lista de mapas/);
  assert.match(spain({ a: 'aragon', map: 'comunidades' })[1], /¿Será «espana-comunidades»/);
});

test('husos: el más y el menos no se confunden, se escriban como se escriban', () => {
  const zone = (a) => { const errors = []; return checkTap({ map: 'mundo-husos', a }, catalog, errors).a?.[0] ?? errors[0].field; };
  for (const a of ['mas-1', 'más 1', '+1', ' +1 ', 'huso +1', 'El huso + 1']) assert.equal(zone(a), 'mas-1', a);
  for (const a of ['menos-1', 'Menos 1', '-1', '−1', '–1', 'huso -1', 'el huso −1']) assert.equal(zone(a), 'menos-1', a);
  for (const a of ['cero', 'huso 0', 'el huso 0']) assert.equal(zone(a), 'cero', a);
  assert.deepEqual([zone('+12'), zone('-11'), zone('-12'), zone('huso 5')], ['mas-12', 'menos-11', 'a', 'a'], 'sin signo no se adivina');
});

test('cosas raras en cualquier campo: error, nunca una excepción', () => {
  const junk = [undefined, null, '', 0, -1, NaN, 1e999, 3.5, true, 'x', {}, { toString: 1 }, [], [null], [[]], [{}], [{ toString: 1 }], Array(5000).fill('5:00'), ['a', 'b', { length: 3 }], '\uD800', 'constructor', '__proto__', '9'.repeat(5000), [[200, 1e9]]];
  const bases = [{ t: 'tap', map: 'cole', a: ['patio'], pin: 'entrada', look: 'n' }, { t: 'clock', a: '5:00', face: 'romanos', step: 5, from: '3:00' }, { t: 'clock', base: '5:00', shift: 20 }, { t: 'pay', a: 340, purse: '4x1e', pieces: 2, same: true }, { t: 'pay', cost: 260, paid: 500, fewest: true }];
  for (const base of bases) for (const key of ['q', 'img', 'alt', ...HANDS_KEYS.clock, ...HANDS_KEYS.pay, 'map', 'pin', 'look']) for (const value of junk) {
    const question = { d: 1, q: 'Hazlo.', x: '', ...base, [key]: value }, result = check(question);
    if (result.ok) assert.deepEqual(formatErrors({ ...result.value, id: 'x' }).filter((error) => !/^(img|alt)/.test(error.field)), [], JSON.stringify(question).slice(0, 200));
    else assert.ok(result.errors.length > 0 && result.errors.every((error) => error.field && typeof error.message === 'string'), `${key} = ${JSON.stringify(value)?.slice(0, 50)}`);
  }
});

test('un salto de minutos que no vale se dice una vez, sin otro error que venga de él', () => {
  for (const shift of [999, -999, 100_000]) assert.deepEqual(check({ d: 1, t: 'clock', q: 'Pon la hora.', x: '', base: '3:30', shift }).errors.map((error) => error.field), ['shift'], String(shift));
});

test('CSV: columnas propias o «hora: …» en las de siempre; sin tipo se deduce; ida y vuelta sin perder nada', () => {
  const read = (...lines) => csvToQuestions(lines.join('\n'));
  const own = read('dificultad;pregunta;mapa;zona;chincheta;mira;hora;reloj;salto;empieza;pasan;precio;entrega;monedero;forma',
    '1;Toca;espana-comunidades;aragon | navarra;;;;;;;;;;;', '1;Pon;;;;;3:00 o 9:00;romanos;15;6:30;;;;;', '1;Luego;;;;;3:40;;;;-20;;;;', '1;Paga;;;;;;;;;;3,40;;;menos monedas', '1;Cambio;;;;;;;;;;2,60;5;;', '1;Iguales;;;;;;;;;;1;;;5 monedas iguales', '1;Rara;;;;;;;;;;1;;;a ojo');
  assert.deepEqual(own.map(({ question }) => question?.t), ['tap', 'clock', 'clock', 'pay', 'pay', 'pay', undefined]);
  assert.match(own[6].error, /«a ojo».*5 monedas/);
  const values = own.slice(0, 6).map(({ question }) => valueOf(question));
  assert.deepEqual(values.map((value) => value.a), [['aragon', 'navarra'], ['3:00', '9:00'], ['3:20'], 340, 240, 100]);
  assert.deepEqual([values[5].pieces, values[5].same, values[3].fewest, values[1].from], [5, true, true, '6:30']);
  const back = csvToQuestions(questionsToCsv(values)).map(({ question }) => valueOf(question));
  assert.deepEqual(back, values);
  assert.doesNotMatch(questionsToCsv([{ d: 1, t: 'truefalse', q: 'Sí.', a: true, x: '' }]), /mapa|hora|precio/, 'solo las columnas que se usan');

  const cells = read('dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion', '1;reloj;Pon;hora: 16:35;reloj: sin números;;;;', '1;pagar;Paga;precio: 3,40;hora: 3:00;;;;', '1;mapa;Toca;mapa: cole;mapa: zoo;;;;', '1;mapa;Toca;Zona: patio;;;;;', '1;;Toca;mapa: cole;zona: patio;;;;', '1;;¿Cuál?;hora: tres;hora: dos;c;d;1;');
  assert.deepEqual(cells.slice(4).map(({ question }) => question.t), ['tap', 'multiple']);
  assert.deepEqual([valueOf(cells[0].question).a, valueOf(cells[0].question).face], [['4:35'], 'rayas']);
  assert.match(cells[1].error, /«hora: 3:00»/);
  assert.match(cells[2].error, /dos veces/);
  assert.deepEqual(check(cells[3].question).errors.map((error) => error.field), ['map']);
});
