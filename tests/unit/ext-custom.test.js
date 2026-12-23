// Paquetes propios: validación de textos y preguntas, lectura/escritura de CSV y servicio (sin HTTP).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOM_LIMITS, PLANET_STYLES, cleanText, findBadWord, normalizeText, validateMeta, validateQuestion } from '../../server/services/custom/validate.js';
import { CSV_COLUMNS, CsvError, csvToQuestions, parseCsv, questionsToCsv } from '../../server/services/custom/csv.js';
import { LIMITS as OFFICIAL_LIMITS } from '../../tools/validate-packs.mjs';
import { createTestContext } from '../helpers.js';

const multiple = (overrides = {}) => ({ d: 1, t: 'multiple', q: '¿Cuál es la capital de Francia?', o: ['París', 'Roma', 'Berlín', 'Lisboa'], a: 0, x: 'París está a orillas del Sena.', ...overrides });
const trueFalse = (overrides = {}) => ({ d: 2, t: 'truefalse', q: 'El Ebro pasa por Zaragoza.', a: true, x: '', ...overrides });
const fieldsOf = (result) => result.errors.map((error) => error.field);
/** n preguntas válidas y distintas. */
const manyQuestions = (n, label = 'Pregunta') => Array.from({ length: n }, (_, i) => trueFalse({ d: (i % 3) + 1, q: `${label} número ${i + 1} es verdadera.` }));

async function context(t) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  return tc;
}

// ───────────────────────── validación ─────────────────────────

test('los límites de texto son los mismos que los de los planetas oficiales', () => {
  assert.equal(CUSTOM_LIMITS.questionMax, OFFICIAL_LIMITS.q);
  assert.equal(CUSTOM_LIMITS.optionMax, OFFICIAL_LIMITS.o);
  assert.equal(CUSTOM_LIMITS.explanationMax, OFFICIAL_LIMITS.x);
  assert.deepEqual([CUSTOM_LIMITS.maxPacks, CUSTOM_LIMITS.maxQuestions, CUSTOM_LIMITS.minQuestionsToPlay], [20, 200, 5]);
});

test('validateQuestion acepta preguntas correctas y limpia los textos', () => {
  const ok = validateQuestion(multiple({ q: '  ¿Cuál es   la capital\nde Francia?  ', id: 'se-ignora', position: 7 }));
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, { d: 1, t: 'multiple', q: '¿Cuál es la capital de Francia?', o: ['París', 'Roma', 'Berlín', 'Lisboa'], a: 0, x: 'París está a orillas del Sena.' });
  const tf = validateQuestion({ d: 3, t: 'truefalse', q: '2 + 2 = 4', a: false });
  assert.deepEqual(tf.value, { d: 3, t: 'truefalse', q: '2 + 2 = 4', o: null, a: false, x: '' }, 'la explicación es opcional');
});

test('validateQuestion señala cada dato incorrecto con su campo', () => {
  assert.deepEqual(fieldsOf(validateQuestion(null)), ['question']);
  assert.deepEqual(fieldsOf(validateQuestion([])), ['question']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ d: 4 }))), ['d']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ d: '1' }))), ['d']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ t: 'abierta' }))), ['t']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ q: 'ab' }))), ['q']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ q: 42 }))), ['q']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ q: 'x'.repeat(CUSTOM_LIMITS.questionMax + 1) }))), ['q']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ x: 'x'.repeat(CUSTOM_LIMITS.explanationMax + 1) }))), ['x']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ o: ['a', 'b', 'c'] }))), ['o']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ o: 'abcd' }))), ['o']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ o: ['a', 'b', 'c', ''] }))), ['o[3]']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ o: ['a', 'b', 'c', 'x'.repeat(CUSTOM_LIMITS.optionMax + 1)] }))), ['o[3]']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ o: ['Roma', 'roma ', 'c', 'd'] }))), ['o'], 'opciones repetidas');
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ o: ['a', 'b', 'c', 'Todas las anteriores'] }))), ['o']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ a: 4 }))), ['a']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ a: true }))), ['a']);
  assert.deepEqual(fieldsOf(validateQuestion(trueFalse({ a: 1 }))), ['a']);
  assert.deepEqual(fieldsOf(validateQuestion(trueFalse({ o: ['a', 'b', 'c', 'd'] }))), ['o']);
  assert.deepEqual(fieldsOf(validateQuestion({ d: 9, t: 'multiple', q: '', o: [], a: -1 })), ['d', 'q', 'o', 'a'], 'se informa de todo a la vez');
});

test('en mates los signos cuentan: «+5» y «-5» no son opciones repetidas', () => {
  assert.equal(validateQuestion(multiple({ q: '¿Cuánto es 2 - 7?', o: ['-5', '+5', '5,0', '9'], a: 0 })).ok, true);
  assert.notEqual(normalizeText('¿Cuánto es 2+2?'), normalizeText('¿Cuánto es 2-2?'));
  assert.equal(normalizeText('  ÁRBOL   Niño '), 'arbol niño');
  assert.notEqual(normalizeText('año'), normalizeText('ano'));
});

test('el filtro de palabras malsonantes revisa pregunta, respuestas y explicación', () => {
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ q: '¿Quién es un gilipollas?' }))), ['q']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ o: ['París', 'Roma', 'Mierda', 'Lisboa'] }))), ['o[2]']);
  assert.deepEqual(fieldsOf(validateQuestion(multiple({ x: 'Porque eres tonto.' }))), ['x']);
  assert.deepEqual(fieldsOf(validateQuestion(trueFalse({ q: 'El profe es un c4br0n' }))), ['q']);
});

test('findBadWord: detecta trucos habituales y no inventa palabrotas entre palabras ni con números', () => {
  for (const bad of ['eres idiota', 'PUTA', 'p u t a', '¡¡mierda!!', 'put@', 'caca', 'Vaya   culo, ¿no?', 'tontoooo']) {
    assert.ok(findBadWord(bad), `debería rechazar «${bad}»`);
  }
  const clean = [
    '¿Qué es exótico?', 'La vaca garrapata', 'Busca gardenias en el jardín', '¿Cuánto es 53 x 0?', '53x0 = 0', '5 + 3 = 8',
    'El cómputo de la disputa', 'Calcula el perímetro', 'Penélope tiene 3 peras', '¿Cuál es tu pieza favorita?', 'a, b, c, d',
    'Si A = 5 y B = 3, ¿cuánto es A + B?', 'El oso se come la miel', '¡Hola! ¿Qué tal?',
  ];
  for (const text of clean) assert.equal(findBadWord(text), null, `no debería rechazar «${text}»`);
});

test('cleanText quita caracteres de control e invisibles', () => {
  assert.equal(cleanText('  Hola\u0000\tmundo\u200B \r\n fin '), 'Hola mundo fin');
});

test('validateMeta: valores por defecto, datos parciales y errores', () => {
  const created = validateMeta({ name: '  Mis   ríos ' });
  assert.equal(created.ok, true);
  assert.deepEqual(created.value, { name: 'Mis ríos', description: '', emoji: '⭐', colors: ['#6C4DF6', '#3A1C71', '#FFD166'], style: 'spots' });
  const full = validateMeta({ name: 'Ríos', description: 'Para 4.º', emoji: '🌊', colors: ['#00b4d8', '#03045e', '#90e0ef'], style: 'ice' });
  assert.deepEqual(full.value, { name: 'Ríos', description: 'Para 4.º', emoji: '🌊', colors: ['#00B4D8', '#03045E', '#90E0EF'], style: 'ice' });
  assert.deepEqual(validateMeta({ style: 'lava' }, { partial: true }).value, { style: 'lava' });
  assert.deepEqual(validateMeta({ emoji: '🇪🇸' }, { partial: true }).value, { emoji: '🇪🇸' }, 'una bandera es un solo emoji');
  assert.deepEqual(validateMeta({ emoji: '👨‍👩‍👧' }, { partial: true }).value, { emoji: '👨‍👩‍👧' });

  assert.deepEqual(fieldsOf(validateMeta({})), ['name']);
  assert.deepEqual(fieldsOf(validateMeta({ name: 'x' })), ['name']);
  assert.deepEqual(fieldsOf(validateMeta({ name: 'x'.repeat(CUSTOM_LIMITS.nameMax + 1) })), ['name']);
  assert.deepEqual(fieldsOf(validateMeta({ name: 'Paquete de mierda' })), ['name']);
  assert.deepEqual(fieldsOf(validateMeta({ name: 'Vale', description: 'x'.repeat(CUSTOM_LIMITS.descriptionMax + 1) })), ['description']);
  assert.deepEqual(fieldsOf(validateMeta({ name: 'Vale', description: 'Para tontos' })), ['description']);
  for (const emoji of ['', 'abc', '🌊🌊', 'a', 7]) assert.deepEqual(fieldsOf(validateMeta({ name: 'Vale', emoji })), ['emoji'], `emoji ${emoji}`);
  for (const colors of ['#fff', ['#fff', '#000', '#111'], ['#FFFFFF', '#000000'], ['#FFFFFF', '#000000', 'rojo'], ['#FFFFFF', '#000000', 5]]) {
    assert.deepEqual(fieldsOf(validateMeta({ name: 'Vale', colors })), ['colors']);
  }
  assert.deepEqual(fieldsOf(validateMeta({ name: 'Vale', style: 'cuadrado' })), ['style']);
  assert.deepEqual(fieldsOf(validateMeta('texto')), ['pack']);
  assert.ok(PLANET_STYLES.includes('spots'));
});

// ───────────────────────── CSV ─────────────────────────

const HEADER = CSV_COLUMNS.join(';');

test('parseCsv: separadores, comillas, saltos de línea dentro de comillas y BOM', () => {
  const semicolon = parseCsv('\uFEFFa;b;c\r\n1;"dos; con punto y coma";3\r\n\r\n4;"con ""comillas""";"varias\nlíneas"\r\n');
  assert.equal(semicolon.separator, ';');
  assert.deepEqual(semicolon.rows, [
    { row: 1, cells: ['a', 'b', 'c'] },
    { row: 2, cells: ['1', 'dos; con punto y coma', '3'] },
    { row: 4, cells: ['4', 'con "comillas"', 'varias\nlíneas'] },
  ]);
  const comma = parseCsv('a,b,c\n 1 , "dos, con coma" ,3');
  assert.equal(comma.separator, ',');
  assert.deepEqual(comma.rows[1].cells, ['1', 'dos, con coma', '3']);
  assert.equal(parseCsv('a\tb\n1\t2').separator, '\t');
  assert.deepEqual(parseCsv('').rows, []);
  assert.throws(() => parseCsv('a;b\n1;"sin cerrar\n2;3'), CsvError);
  assert.throws(() => parseCsv(`a;b\n${'1;2\n'.repeat(1002)}`), /demasiadas filas/);
});

test('csvToQuestions: lee preguntas con ; o , y entiende varias formas de escribir los valores', () => {
  const csv = [
    HEADER,
    '1;multiple;¿Capital de Italia?;Roma;París;Berlín;Lisboa;1;Roma es la capital.',
    'media;opciones;¿Cuánto es 3 x 3?;6;9;12;3;B;',
    'Difícil;;¿Río más largo de la península?;Tajo;Ebro;Duero;Miño;tajo;',
    '2;vf;El Sol es una estrella.;;;;;Verdadero;Es la estrella más cercana.',
    '3;;La Luna es un planeta.;;;;;F;',
  ].join('\n');
  const questions = csvToQuestions(csv).map((entry) => entry.question);
  assert.deepEqual(questions[0], { d: 1, t: 'multiple', q: '¿Capital de Italia?', a: 0, x: 'Roma es la capital.', o: ['Roma', 'París', 'Berlín', 'Lisboa'] });
  assert.deepEqual([questions[1].d, questions[1].t, questions[1].a], [2, 'multiple', 1]);
  assert.deepEqual([questions[2].d, questions[2].t, questions[2].a], [3, 'multiple', 0], 'la correcta puede ser el texto; sin tipo se deduce');
  assert.deepEqual(questions[3], { d: 2, t: 'truefalse', q: 'El Sol es una estrella.', a: true, x: 'Es la estrella más cercana.' });
  assert.deepEqual([questions[4].t, questions[4].a], ['truefalse', false]);
  for (const question of questions) assert.equal(validateQuestion(question).ok, true);

  const withCommas = csvToQuestions('Dificultad,Tipo,Pregunta,Opción 1,Opción 2,Opción 3,Opción 4,Correcta\n1,multiple,"Elige: a, b o c",a,b,c,d,4');
  assert.deepEqual(withCommas, [{ row: 2, question: { d: 1, t: 'multiple', q: 'Elige: a, b o c', a: 3, x: '', o: ['a', 'b', 'c', 'd'] } }]);
});

test('csvToQuestions: archivos que no se pueden leer y filas mal formadas', () => {
  assert.throws(() => csvToQuestions(''), /vacío/);
  assert.throws(() => csvToQuestions('1;multiple;¿Sin cabecera?;a;b;c;d;1;'), /cabecera/);
  assert.throws(() => csvToQuestions('dificultad;tipo;pregunta;opcion1;opcion2;correcta\n1;multiple;x;a;b;1'), /opcion3, opcion4/);
  assert.throws(() => csvToQuestions(`${HEADER}\n1;multiple;"comillas sin cerrar;a;b;c;d;1;`), CsvError);

  const rows = csvToQuestions([
    HEADER,
    '1;multiple;Sobra una columna; porque hay un punto y coma;a;b;c;d;1;',
    'siete;multiple;Dificultad rara;a;b;c;d;1;',
    '1;redaccion;Tipo raro;a;b;c;d;1;',
    '1;multiple;Correcta fuera de rango;a;b;c;d;5;',
    '1;vf;Correcta que no es verdadero ni falso;;;;;quizás;',
    '2;multiple;Faltan columnas;a;b',
    'constructor;constructor;Nombres con trampa;a;b;c;d;1;',
  ].join('\n'));
  assert.match(rows[0].error, /más columnas/);
  assert.equal(rows[0].row, 2);
  assert.deepEqual(fieldsOf(validateQuestion(rows[1].question)), ['d']);
  assert.deepEqual(fieldsOf(validateQuestion(rows[2].question)), ['t']);
  assert.deepEqual(fieldsOf(validateQuestion(rows[3].question)), ['a']);
  assert.deepEqual(fieldsOf(validateQuestion(rows[4].question)), ['a']);
  assert.deepEqual(fieldsOf(validateQuestion(rows[5].question)), ['o[2]', 'o[3]', 'a']);
  assert.deepEqual(fieldsOf(validateQuestion(rows[6].question)), ['d', 't']);
  assert.equal(rows[6].row, 8);
});

test('questionsToCsv ↔ csvToQuestions: ida y vuelta sin perder nada (incluidos textos delicados)', () => {
  const questions = [
    multiple({ q: 'Con "comillas"; punto y coma, coma y más', o: ['-5', '+5', '=5', '@5'], a: 2, x: '' }),
    trueFalse({ q: '-3 es menor que 0', a: true, x: 'Los negativos son menores.' }),
    trueFalse({ q: 'Otra frase', a: false }),
  ];
  const csv = questionsToCsv(questions);
  assert.ok(csv.startsWith('\uFEFF'), 'BOM para Excel');
  assert.ok(csv.includes("'-5;'+5;'=5;'@5"), 'las celdas que parecen fórmulas se protegen con un apóstrofo');
  const back = csvToQuestions(csv).map((entry) => validateQuestion(entry.question).value);
  assert.deepEqual(back, questions.map((q) => ({ o: null, ...q })).map(({ d, t, q, o, a, x }) => ({ d, t, q, o, a, x })));
});

// ───────────────────────── servicio ─────────────────────────

test('servicio: crear, listar, editar y borrar; cada paquete es solo de su autor', async (t) => {
  const { services, createUser } = await context(t);
  const { customPacks } = services;
  const ana = createUser({ teacher: true });
  const luis = createUser({ teacher: true });

  const pack = customPacks.create(ana.id, { name: 'Ríos de España', emoji: '🌊' });
  assert.deepEqual([pack.packId, pack.questionCount, pack.playable], [`custom:${pack.id}`, 0, false]);
  assert.deepEqual(customPacks.list(ana.id).map((p) => p.id), [pack.id]);
  assert.deepEqual(customPacks.list(luis.id), []);

  for (const call of [
    () => customPacks.get(luis.id, pack.id),
    () => customPacks.update(luis.id, pack.id, { name: 'Robado' }),
    () => customPacks.remove(luis.id, pack.id),
    () => customPacks.duplicate(luis.id, pack.id),
    () => customPacks.addQuestion(luis.id, pack.id, multiple()),
    () => customPacks.exportPack(luis.id, pack.id, 'json'),
    () => customPacks.importQuestions(luis.id, pack.id, { format: 'json', data: [multiple()] }),
    () => customPacks.get(ana.id, 9999),
    () => customPacks.get(ana.id, 'custom:1'),
  ]) assert.throws(call, { code: 'not_found' });

  const updated = customPacks.update(ana.id, pack.id, { description: 'Para 4.º', style: 'ice' });
  assert.deepEqual([updated.name, updated.description, updated.style, updated.emoji], ['Ríos de España', 'Para 4.º', 'ice', '🌊']);
  assert.throws(() => customPacks.update(ana.id, pack.id, {}), { code: 'validation' });
  assert.throws(() => customPacks.update(ana.id, pack.id, { name: 'Caca' }), { code: 'validation' });

  const { question } = customPacks.addQuestion(ana.id, pack.id, multiple());
  assert.throws(() => customPacks.updateQuestion(luis.id, pack.id, question.id, trueFalse()), { code: 'not_found' });
  assert.throws(() => customPacks.removeQuestion(luis.id, pack.id, question.id), { code: 'not_found' });
  assert.throws(() => customPacks.addQuestion(ana.id, pack.id, multiple({ q: '¿CUÁL ES LA CAPITAL DE FRANCIA?' })), { code: 'conflict' }, 'pregunta repetida');

  assert.deepEqual(customPacks.remove(ana.id, pack.id), { ok: true, refunded: 0 });
  assert.deepEqual(customPacks.list(ana.id), []);
  assert.equal(services.questions.getQuestion(`custom:${pack.id}:${question.id}`), null, 'las preguntas se borran con el paquete');
});

test('servicio: máximo de 20 paquetes por usuario (también al duplicar e importar)', async (t) => {
  const { services, createUser } = await context(t);
  const { customPacks } = services;
  const user = createUser({ teacher: true });
  const other = createUser({ teacher: true });
  for (let i = 0; i < CUSTOM_LIMITS.maxPacks; i++) customPacks.create(user.id, { name: `Paquete ${i + 1}` });
  const full = { code: 'conflict', details: { reason: 'max_packs', max: 20 } };
  assert.throws(() => customPacks.create(user.id, { name: 'Uno más' }), full);
  assert.throws(() => customPacks.duplicate(user.id, customPacks.list(user.id)[0].id), full);
  assert.throws(() => customPacks.createFromExport(user.id, { name: 'Importado', questions: [] }), full);
  assert.equal(customPacks.list(user.id).length, 20);
  assert.equal(customPacks.create(other.id, { name: 'El de otro' }).name, 'El de otro', 'el límite es por usuario');
});

test('servicio: máximo de 200 preguntas por paquete', async (t) => {
  const { services, createUser } = await context(t);
  const { customPacks } = services;
  const user = createUser({ teacher: true });
  const pack = customPacks.create(user.id, { name: 'Lleno' });
  const first = customPacks.importQuestions(user.id, pack.id, { format: 'json', data: manyQuestions(199) });
  assert.equal(first.imported, 199);
  customPacks.addQuestion(user.id, pack.id, multiple());
  assert.throws(() => customPacks.addQuestion(user.id, pack.id, trueFalse()), { code: 'conflict', details: { reason: 'max_questions', max: 200 } });

  // Importar más de lo que cabe: todo o nada...
  assert.throws(() => customPacks.importQuestions(user.id, pack.id, { format: 'json', data: manyQuestions(2, 'Extra') }), (err) => {
    assert.equal(err.details.reason, 'import_errors');
    assert.equal(err.details.errors.length, 2);
    assert.match(err.details.errors[0].message, /No cabe/);
    return true;
  });
  // ...y en un paquete con hueco para 3, «solo las válidas» mete 3 y avisa de las demás.
  const roomy = customPacks.create(user.id, { name: 'Casi lleno' });
  customPacks.importQuestions(user.id, roomy.id, { format: 'json', data: manyQuestions(197) });
  const partial = customPacks.importQuestions(user.id, roomy.id, { format: 'json', data: manyQuestions(5, 'Extra'), onlyValid: true });
  assert.deepEqual([partial.imported, partial.valid, partial.invalid, partial.pack.questionCount], [3, 3, 2, 200]);
  // «replace» cuenta desde cero.
  const replaced = customPacks.importQuestions(user.id, roomy.id, { format: 'json', data: manyQuestions(200, 'Nueva'), mode: 'replace' });
  assert.deepEqual([replaced.imported, replaced.pack.questionCount], [200, 200]);
});

test('proveedor de preguntas: solo el autor puede jugar su paquete, y solo con 5 preguntas o más', async (t) => {
  const { services, createUser } = await context(t);
  const { customPacks, questions } = services;
  const ana = createUser({ teacher: true });
  const luis = createUser({ teacher: true });
  const pack = customPacks.create(ana.id, { name: 'Sistema solar', emoji: '🪐', style: 'rings' });
  const pick = (userId, packIds = [pack.packId]) => questions.pickQuestions({ userId, packIds, difficulty: 'any', count: 50 });

  customPacks.importQuestions(ana.id, pack.id, { format: 'json', data: manyQuestions(4) });
  assert.equal(questions.isProviderPack(pack.packId), true);
  assert.throws(() => pick(ana.id), { code: 'not_found' }, 'con 4 preguntas todavía no se puede jugar');
  assert.throws(() => customPacks.requirePlayable(ana.id, pack.packId), { code: 'validation', details: { reason: 'not_playable', packId: pack.packId, min: 5 } });
  assert.deepEqual(customPacks.listPlayable(ana.id), []);

  const { question } = customPacks.addQuestion(ana.id, pack.id, multiple({ d: 2 }));
  const picked = pick(ana.id);
  assert.equal(picked.length, 5);
  const internal = picked.find((q) => q.t === 'multiple');
  assert.deepEqual(internal, { id: `custom:${pack.id}:${question.id}`, packId: pack.packId, d: 2, t: 'multiple', q: multiple().q, a: 0, x: multiple().x, o: multiple().o });
  assert.equal(pick(ana.id, ['alfa', pack.packId]).length, 50, 'se puede mezclar con planetas oficiales');

  // El motor de partidas las trata como cualquier otra pregunta.
  const { question: shown, key } = questions.toPublicQuestion(internal);
  assert.equal('a' in shown, false);
  assert.equal(questions.checkAnswer(internal, key, key.correct).correct, true);
  assert.deepEqual(questions.getQuestion(internal.id), internal);

  // Nadie más: ni otro jugador, ni un invitado, ni ids inventados.
  for (const userId of [luis.id, null]) assert.throws(() => pick(userId), { code: 'not_found' });
  for (const id of ['custom:9999', 'custom:abc', 'custom:', `custom:${pack.id}:1`, 'custom:-1', 'custom:1e3']) {
    assert.throws(() => pick(ana.id, [id]), { code: 'not_found' }, id);
  }
  assert.equal(customPacks.describe(pack.packId, luis.id), null);
  assert.throws(() => customPacks.requirePlayable(luis.id, pack.packId), { code: 'not_found' });
  assert.equal(questions.getQuestion('custom:9999:1'), null);
  assert.equal(questions.getQuestion(`custom:${pack.id + 1}:${question.id}`), null, 'la pregunta debe ser de ese paquete');

  const described = customPacks.requirePlayable(ana.id, pack.packId);
  assert.deepEqual(described, { id: pack.packId, name: 'Sistema solar', description: '', emoji: '🪐', colors: ['#6C4DF6', '#3A1C71', '#FFD166'], style: 'rings', custom: true, mine: true, questionCount: 5, questionCounts: { 1: 2, 2: 2, 3: 1 }, soundCount: 0, playable: true });
  assert.deepEqual(customPacks.listPlayable(ana.id), [described]);
});

test('las respuestas de paquetes de profe cuentan en estadísticas, vistas y repaso, y se van al borrarlo', async (t) => {
  const { services, createUser, db } = await context(t);
  const user = createUser({ teacher: true });
  const pack = services.customPacks.create(user.id, { name: 'Mis preguntas' });
  services.customPacks.importQuestions(user.id, pack.id, { format: 'json', data: manyQuestions(5) });
  const [question] = services.questions.pickQuestions({ userId: user.id, packIds: [pack.packId], count: 1 });
  services.activity.recordAnswer({ userId: user.id, questionId: question.id, packId: pack.packId, difficulty: question.d, correct: false, ms: 1500, streak: 0, mode: 'private', online: true });
  assert.equal(services.activity.getCounter(user.id, 'answers'), 1);
  const rows = () => ['answer_stats', 'wrong_answers', 'seen_questions'].map((table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(user.id).n);
  assert.deepEqual([rows(), services.review.count(user.id)], [[1, 1, 1], 1]);
  services.customPacks.remove(user.id, pack.id);
  assert.deepEqual([rows(), services.review.count(user.id)], [[0, 0, 0], 0]);
  // Una respuesta que llega tarde a un paquete ya borrado no deja restos.
  services.activity.recordAnswer({ userId: user.id, questionId: question.id, packId: pack.packId, difficulty: question.d, correct: false, ms: 1500, streak: 0, mode: 'private', online: true });
  assert.deepEqual(rows(), [0, 0, 0]);
});

test('duplicar copia datos y preguntas en un paquete nuevo e independiente', async (t) => {
  const { services, createUser } = await context(t);
  const { customPacks } = services;
  const user = createUser({ teacher: true });
  const pack = customPacks.create(user.id, { name: 'Un nombre bastante largo para el paquete', description: 'Original', emoji: '🦖', colors: ['#111111', '#222222', '#333333'], style: 'lava' });
  customPacks.importQuestions(user.id, pack.id, { format: 'json', data: [multiple(), trueFalse()] });
  const copy = customPacks.duplicate(user.id, pack.id);
  assert.notEqual(copy.id, pack.id);
  assert.equal(copy.name, 'Copia de Un nombre bastante largo para e');
  assert.equal(copy.name.length <= CUSTOM_LIMITS.nameMax, true);
  assert.deepEqual([copy.description, copy.emoji, copy.colors, copy.style, copy.questionCount], ['Original', '🦖', ['#111111', '#222222', '#333333'], 'lava', 2]);
  const strip = (p) => p.questions.map(({ d, t, q, o, a, x }) => ({ d, t, q, o, a, x }));
  assert.deepEqual(strip(customPacks.get(user.id, copy.id)), strip(customPacks.get(user.id, pack.id)));
  customPacks.remove(user.id, pack.id);
  assert.equal(customPacks.get(user.id, copy.id).questions.length, 2, 'la copia sobrevive al original');
});

test('reordenar exige todas las preguntas del paquete, una vez cada una', async (t) => {
  const { services, createUser } = await context(t);
  const { customPacks } = services;
  const user = createUser({ teacher: true });
  const pack = customPacks.create(user.id, { name: 'Orden' });
  customPacks.importQuestions(user.id, pack.id, { format: 'json', data: manyQuestions(3) });
  const ids = customPacks.get(user.id, pack.id).questions.map((q) => q.id);
  const reordered = customPacks.reorder(user.id, pack.id, [ids[2], ids[0], ids[1]]);
  assert.deepEqual(reordered.questions.map((q) => [q.id, q.position]), [[ids[2], 1], [ids[0], 2], [ids[1], 3]]);
  for (const order of [[ids[0]], [ids[0], ids[0], ids[1]], [...ids, 9999], [ids[0], ids[1], 9999]]) {
    assert.throws(() => customPacks.reorder(user.id, pack.id, order), { code: 'validation' });
  }
});
