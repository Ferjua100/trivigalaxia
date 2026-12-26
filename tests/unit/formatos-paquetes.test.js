// Unir, ordenar y escribir en los paquetes de profe (docs/FORMATOS.md §5): validación y CSV, sin servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateQuestion } from '../../server/services/custom/validate.js';
import { CSV_COLUMNS, CSV_EXTRA_COLUMNS, csvToQuestions, questionsToCsv } from '../../server/services/custom/csv.js';

const match = (change = {}) => ({ d: 1, t: 'match', q: 'Une cada animal con lo que nos da', l: ['Gallina', 'Vaca', 'Abeja'], r: ['Huevos', 'Leche', 'Miel'], x: '', ...change });
const order = (change = {}) => ({ d: 2, t: 'order', q: 'Ordena de menor a mayor', o: ['12', '21', '35', '53', '60'], x: '', ...change });
const write = (change = {}) => ({ d: 3, t: 'write', q: '¿Cuánto es 7 × 8?', kind: 'number', a: '56', x: '', ...change });
const word = (change = {}) => write({ q: 'Escribe en inglés «perro»', kind: 'text', a: 'dog', ...change });
/** Biblioteca de mentira: dibujo:<nombre> se llama <nombre>; 'foto:mia' es una foto del profe. */
const checkImage = (ref) => (typeof ref === 'string' && ref.startsWith('dibujo:') ? { name: ref.slice(7) } : ref === 'foto:mia' || ref === 'foto:otra' ? { name: '' } : { error: 'Esa imagen no vale.' });
const check = (question) => validateQuestion(question, checkImage);
const fieldsOf = (question) => check(question).errors?.map((error) => error.field) ?? [];
const valueOf = (question) => { const result = check(question); assert.ok(result.ok, JSON.stringify(result.errors)); return result.value; };

test('preguntas correctas: se limpian los textos y solo se guardan las claves de su tipo', () => {
  assert.deepEqual(valueOf(match({ l: [' Gallina ', 'Vaca\n lechera', 'Abeja\u200B'], o: ['resto', 'de', 'otro', 'tipo'], a: 2, kind: 'text', oi: [1], li: [null, null, null], ri: null })),
    match({ l: ['Gallina', 'Vaca lechera', 'Abeja'] }));
  assert.deepEqual(valueOf(order({ ends: [' Menor', 'Mayor '] })), order({ ends: ['Menor', 'Mayor'] }));
  assert.deepEqual(valueOf(order({ ends: ['', ''], oi: null })), order());
  assert.deepEqual(valueOf(write({ unit: ' cm ', ok: ['56,0', '', null], x: ' Por  eso. ' })), write({ unit: 'cm', ok: ['56,0'], x: 'Por eso.' }));
  assert.deepEqual(valueOf(write({ a: 56, unit: '', ok: [] })), write(), 'un número de un JSON escrito a mano también vale');
  assert.deepEqual(valueOf(word({ ok: ['a dog'], img: 'dibujo:Perro', alt: 'Un animal' })), word({ ok: ['a dog'], img: 'dibujo:Perro', alt: 'Un animal' }));
});

test('dibujos y fotos por tarjeta: ponen el texto que falte, sin repetir y sin pasarse de largo', () => {
  const refs = ['dibujo:Gallina', 'foto:mia', 'foto:otra'];
  assert.deepEqual(valueOf(match({ l: undefined, li: refs })).l, ['Gallina', 'Foto 2', 'Foto 3']);
  assert.deepEqual(valueOf(match({ l: ['', 'Foto 3', null], li: refs })).l, ['Gallina', 'Foto 3', 'Foto 3 (2)']);
  const both = valueOf(match({ li: refs, ri: ['dibujo:Huevo', 'dibujo:Leche', 'dibujo:Miel'], r: ['', '', ''] }));
  assert.deepEqual([both.l, both.li, both.r, both.ri.length], [['Gallina', 'Vaca', 'Abeja'], refs, ['Huevo', 'Leche', 'Miel'], 3]);
  const long = `dibujo:${'Un nombre larguísimo '.repeat(3)}`;
  assert.ok(valueOf(match({ l: null, li: [long, 'foto:mia', 'foto:otra'] })).l[0].length <= 28);
  assert.deepEqual(valueOf(order({ o: null, oi: ['foto:mia', 'dibujo:Dos', 'dibujo:Tres'] })).o, ['Foto 1', 'Dos', 'Tres']);

  assert.deepEqual(fieldsOf(match({ li: ['dibujo:Gallina', null, 'foto:mia'] })), ['li[1]'], 'o todas o ninguna');
  assert.deepEqual(fieldsOf(match({ li: ['dibujo:Gallina', 'foto:ajena', 'foto:mia'] })), ['li[1]']);
  assert.deepEqual(fieldsOf(match({ ri: ['foto:mia', 'foto:mia', 'foto:otra'] })), ['ri[1]']);
  assert.deepEqual(fieldsOf(match({ li: ['foto:mia', 'foto:otra'] })), ['li']);
  assert.deepEqual(fieldsOf(order({ oi: 'foto:mia' })), ['oi']);
});

test('cada fallo sale en su campo, y todos a la vez', () => {
  assert.deepEqual(fieldsOf(match({ l: ['Gallina', 'Vaca'] })), ['l']);
  assert.deepEqual(fieldsOf(match({ r: ['Huevos', 'huevos', ''] })), ['r[1]', 'r[2]']);
  assert.deepEqual(fieldsOf(match({ l: ['x'.repeat(29), 'b', 'c'] })), ['l[0]']);
  assert.deepEqual(fieldsOf(match({ q: 'x'.repeat(111) })), ['q']);
  assert.equal(check(write({ q: 'x'.repeat(150) })).ok, true);
  assert.deepEqual(fieldsOf(order({ o: ['1', '2'], ends: ['Menor', ''] })), ['o', 'ends']);
  assert.deepEqual(fieldsOf(order({ ends: ['Lo más pequeño de todo', 'Mayor'] })), ['ends[0]']);
  assert.deepEqual(fieldsOf(write({ a: 'siete' })), ['a']);
  assert.deepEqual(fieldsOf(write({ kind: undefined })), ['kind']);
  assert.deepEqual(fieldsOf(word({ unit: 'cm', ok: ['x'.repeat(25)] })), ['unit', 'ok[0]']);
  assert.deepEqual(fieldsOf(word({ ok: Array(9).fill('a').map((s, i) => s + i) })), ['ok']);
  assert.deepEqual(fieldsOf({ d: 9, t: 'match', q: '' }), ['d', 'q', 'l', 'r']);
});

test('el filtro de palabras mira tarjetas, rótulos, unidad, respuesta y alternativas', () => {
  for (const [question, field] of [
    [match({ l: ['Gallina', 'Idiota', 'Abeja'] }), 'l[1]'], [match({ r: ['Huevos', 'Leche', 'p u t a'] }), 'r[2]'], [order({ o: ['caca', 'dos', 'tres'] }), 'o[0]'],
    [order({ ends: ['Tonto', 'Listo'] }), 'ends[0]'], [write({ unit: 'culos' }), 'unit'], [word({ a: 'mierda' }), 'a'], [word({ ok: ['a dog', 'gilipollas'] }), 'ok[1]'], [match({ x: 'Porque eres tonto.' }), 'x'],
  ]) assert.deepEqual(fieldsOf(question), [field], JSON.stringify(question));
  assert.equal(check(match({ l: null, li: ['dibujo:Culo', 'dibujo:b', 'dibujo:c'] })).ok, true, 'los nombres de los dibujos los pone el juego');
});

test('cosas raras en cualquier campo: error, nunca una excepción', () => {
  const junk = [undefined, null, '', 0, -1, NaN, 1e999, true, 'x', {}, { toString: 1 }, [], [null], [[]], [{}], [{ toString: 1 }], Array(5000).fill('a'), Array(3).fill({}), ['a', 'b', { length: 3 }], '\uD800', 'constructor', '__proto__'];
  for (const base of [match({ li: ['dibujo:a', 'dibujo:b', 'dibujo:c'] }), order({ ends: ['a', 'b'] }), write({ unit: 'cm', ok: ['7'] }), word()]) {
    for (const key of [...Object.keys(base), 'ri', 'oi', 'img', 'alt']) {
      for (const value of junk) {
        const result = check({ ...base, [key]: value });
        assert.equal(typeof result.ok, 'boolean');
        if (!result.ok) assert.ok(result.errors.length > 0 && result.errors.every((error) => error.field && error.message), `${key} = ${JSON.stringify(value)}`);
      }
    }
  }
});

// ───────────────────────── CSV ─────────────────────────

const HEADER = CSV_COLUMNS.join(';');
const read = (...lines) => csvToQuestions(lines.join('\n'));

test('CSV: unir, ordenar y escribir con la cabecera de siempre', () => {
  const rows = read(HEADER,
    '1;unir;Une cada animal con lo que nos da;Gallina=Huevos;Vaca = Leche;Abeja=Miel;;;Cada uno da lo suyo.',
    'media;Ordenar;Ordena de menor a mayor;12;21;35;;;',
    '3;escribir;¿Cuánto es 7 × 8?;;;;;56;',
    '3;escribir;Escribe en inglés «perro»;a dog;;;;dog;',
    '1;escribir palabra;Escribe el número de la casa;;;;;7;');
  const values = rows.map(({ question }) => valueOf(question));
  assert.deepEqual(values[0], match({ x: 'Cada uno da lo suyo.' }));
  assert.deepEqual(values[1], order({ o: ['12', '21', '35'] }));
  assert.deepEqual(values[2], write());
  assert.deepEqual(values[3], word({ ok: ['a dog'] }));
  assert.equal(values[4].kind, 'text');
});

test('CSV: columnas de más, mezcla de número y palabra, y filas que no se entienden', () => {
  assert.deepEqual(CSV_EXTRA_COLUMNS, ['opcion5', 'opcion6', 'opcion7', 'opcion8', 'unidad', 'principio', 'final', 'mapa', 'zona', 'chincheta', 'mira', 'hora', 'reloj', 'salto', 'empieza', 'pasan', 'precio', 'entrega', 'monedero', 'forma']);
  const rows = read('Dificultad,Tipo,Pregunta,Opción 1,Opción 2,Opción 3,Opción 4,Opción 5,Correcta,Unidad,Principio,Final',
    '1,ordenar,De menor a mayor,1,2,3,4,5,,,Menor,Mayor',
    '1,escribir,¿Cuánto mide?,,,,,,56,cm,,',
    '1,escribir,¿Cuántos son?,siete,,,,,7,,,',
    '1,unir,Sin el signo,a=b,c,d=e,,,,,,',
    '1,unir,Con un hueco,a=b,,d=e,g=h,,,,,',
    '1,unir,Media pareja,a=b,c=,d=e,,,,,,',
    '1,multiple,Sobra una,a,b,c,d,e,1,,,',
    '1,ordenar,Con un hueco,1,,3,4,,,,,');
  assert.deepEqual([valueOf(rows[0].question).o.length, rows[0].question.ends], [5, ['Menor', 'Mayor']]);
  assert.deepEqual([rows[1].question.kind, rows[1].question.unit], ['number', 'cm']);
  assert.deepEqual([valueOf(rows[2].question).kind, rows[2].question.ok], ['text', ['siete']]);
  assert.match(rows[3].error, /gallina=huevos.*«c»/);
  assert.match(rows[4].error, /celda vacía/);
  assert.deepEqual(fieldsOf(rows[5].question), ['r[1]']);
  assert.deepEqual(fieldsOf(rows[6].question), ['o']);
  assert.deepEqual(fieldsOf(rows[7].question), ['o[1]']);
  // Una celda enorme no se atraganta.
  assert.equal(read(HEADER, `1;unir;Enorme;${'a\\='.repeat(150_000)};b=c;d=e;;;`)[0].error !== undefined, true);
});

test('CSV: ida y vuelta sin perder nada, sin fórmulas, y con las columnas justas', () => {
  const questions = [
    match({ q: 'Une cada cuenta', l: ['2 + 2 = 4', '=1+1', '-5', 'a\\'], r: ['bien = sí', '@dos', 'menos; cinco', '\\='], x: 'Con "comillas".' }),
    order({ o: ['-3', '+2', '=4'], ends: ['Menor', 'Mayor'] }), order(),
    write({ a: '-5', unit: '°', ok: ['-5,0'] }), word({ ok: ['a dog', '@dog', 'c', 'd', 'e', 'f', 'g', 'h'] }), word({ q: 'Escribe la clave', a: '1.000' }), write({ ok: ['56,0'] }),
    { d: 1, t: 'multiple', q: '¿Cuál es?', o: ['a', 'b', 'c', 'd'], a: 3, x: '' }, { d: 1, t: 'truefalse', q: 'Es verdad.', o: null, a: false, x: '' },
  ];
  const csv = questionsToCsv(questions.map((q) => valueOf(q)));
  assert.equal(csv.split('\r\n')[0], '\uFEFFdificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;opcion5;opcion6;opcion7;opcion8;correcta;unidad;principio;final;explicacion');
  assert.doesNotMatch(csv, /(?:^|;)"?[=+\-@]/m, 'ninguna celda empieza como una fórmula');
  assert.deepEqual(csvToQuestions(csv).map(({ question }) => valueOf(question)), questions);
  // Un paquete de los de siempre da la cabecera de siempre; uno de unir, también.
  assert.equal(questionsToCsv([questions.at(-1), match()]).split('\r\n')[0], `\uFEFF${HEADER}`);
  assert.match(questionsToCsv([match()]), /1;unir;Une cada animal con lo que nos da;Gallina=Huevos;Vaca=Leche;Abeja=Miel;;;\r\n/);
});
