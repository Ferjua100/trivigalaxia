// Paquetes de profe por HTTP (la tienda, en control-paquetes): CRUD, preguntas, importar/exportar JSON y CSV, duplicar y aislamiento entre profes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  // Solo los módulos de esta área: otro equipo puede tener un archivo a medio escribir.
  assert.deepEqual(srv.ctx.loader.errors.filter((entry) => /^(customPacks|adults|admin|accountData)\.js$/.test(entry.file)), []);
  return srv;
}

const errorOf = (res) => [res.status, res.body?.error?.code];
const HEADER = 'dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion';
const capital = { d: 1, t: 'multiple', q: '¿Cuál es la capital de Francia?', o: ['París', 'Roma', 'Berlín', 'Lisboa'], a: 0, x: 'París está a orillas del Sena.' };
const ebro = { d: 2, t: 'truefalse', q: 'El Ebro pasa por Zaragoza.', a: true, x: '' };
const NO_IMAGES = { img: null, alt: '', oi: null, image: null, optionImages: null, map: null, snd: null, say: '', sound: null };
const statements = (n, label = 'Frase') => Array.from({ length: n }, (_, i) => ({ d: (i % 3) + 1, t: 'truefalse', q: `${label} número ${i + 1} es verdadera.`, a: true }));

async function createPack(client, body = { name: 'Ríos de España' }) {
  const res = await client.post('/api/custom-packs', body);
  assert.equal(res.status, 200, res.text);
  return res.body.pack;
}
const questionsOf = async (client, id) => (await client.get(`/api/custom-packs/${id}`)).body.pack.questions;
const portable = (questions) => questions.map(({ d, t, q, o, a, x }) => ({ d, t, q, o, a, x }));

test('hace falta sesión para todo', async (t) => {
  const srv = await start(t);
  const anon = srv.client();
  assert.deepEqual(errorOf(await anon.get('/api/custom-packs')), [401, 'unauthorized']);
  assert.deepEqual(errorOf(await anon.post('/api/custom-packs', { name: 'Hola' })), [401, 'unauthorized']);
  assert.deepEqual(errorOf(await anon.get('/api/custom-packs/1/export')), [401, 'unauthorized']);
  assert.deepEqual(errorOf(await anon.post('/api/custom-packs/1/import', { format: 'json', data: [] })), [401, 'unauthorized']);
});

test('ciclo completo: crear, listar, editar, preguntas y borrar', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser({ teacher: true });

  const empty = await client.get('/api/custom-packs');
  assert.equal(empty.status, 200);
  assert.deepEqual([empty.body.packs, empty.body.canEdit], [[], true]);
  assert.deepEqual([empty.body.limits.maxPacks, empty.body.limits.maxQuestions, empty.body.limits.minQuestionsToPlay], [20, 200, 5]);
  assert.ok(empty.body.styles.includes('rings'));
  assert.equal(empty.body.csvColumns.join(';'), HEADER);

  const pack = await createPack(client, { name: '  Ríos de España ', description: 'Para repasar', emoji: '🌊', colors: ['#00b4d8', '#03045e', '#90e0ef'], style: 'ice' });
  assert.deepEqual(
    { ...pack, createdAt: null, updatedAt: null },
    { id: pack.id, packId: `custom:${pack.id}`, name: 'Ríos de España', description: 'Para repasar', emoji: '🌊', colors: ['#00B4D8', '#03045E', '#90E0EF'], style: 'ice',
      questionCount: 0, questionCounts: { 1: 0, 2: 0, 3: 0 }, soundCount: 0, playable: false, createdAt: null, updatedAt: null,
      store: { on: false, price: 500, owners: 0, since: null, canPublish: false, missing: 10 } },
  );
  assert.ok(!Number.isNaN(Date.parse(pack.createdAt)));

  // Datos incorrectos al crear o editar.
  assert.deepEqual(errorOf(await client.post('/api/custom-packs', {})), [400, 'validation']);
  assert.deepEqual(errorOf(await client.post('/api/custom-packs', [])), [400, 'validation']);
  const rude = await client.post('/api/custom-packs', { name: 'Los gilipollas' });
  assert.deepEqual([...errorOf(rude), rude.body.error.details.field], [400, 'validation', 'name']);
  assert.deepEqual(errorOf(await client.patch(`/api/custom-packs/${pack.id}`, { style: 'cubo' })), [400, 'validation']);
  assert.deepEqual(errorOf(await client.patch(`/api/custom-packs/${pack.id}`, {})), [400, 'validation']);
  assert.deepEqual(errorOf(await client.get('/api/custom-packs/abc')), [400, 'validation']);
  assert.deepEqual(errorOf(await client.get('/api/custom-packs/999')), [404, 'not_found']);

  const renamed = await client.patch(`/api/custom-packs/${pack.id}`, { name: 'Ríos y lagos', emoji: '🏞️' });
  assert.deepEqual([renamed.status, renamed.body.pack.name, renamed.body.pack.emoji, renamed.body.pack.style], [200, 'Ríos y lagos', '🏞️', 'ice']);

  // Preguntas.
  const added = await client.post(`/api/custom-packs/${pack.id}/questions`, capital);
  assert.equal(added.status, 200);
  assert.deepEqual(added.body.question, { id: added.body.question.id, position: 1, ...capital, ...NO_IMAGES });
  assert.deepEqual([added.body.pack.questionCount, added.body.pack.questionCounts], [1, { 1: 1, 2: 0, 3: 0 }]);
  const second = await client.post(`/api/custom-packs/${pack.id}/questions`, ebro);
  assert.deepEqual(second.body.question, { id: second.body.question.id, position: 2, ...ebro, o: null, ...NO_IMAGES });

  const bad = await client.post(`/api/custom-packs/${pack.id}/questions`, { ...capital, q: 'Otra pregunta distinta', o: ['a', 'b', 'c'] });
  assert.deepEqual([...errorOf(bad), bad.body.error.details.field], [400, 'validation', 'o']);
  const swear = await client.post(`/api/custom-packs/${pack.id}/questions`, { ...ebro, q: 'El que lo lea es idiota.' });
  assert.deepEqual([...errorOf(swear), swear.body.error.details.field], [400, 'validation', 'q']);
  const repeated = await client.post(`/api/custom-packs/${pack.id}/questions`, { ...capital, q: '¿cuál es la capital de francia?' });
  assert.deepEqual([...errorOf(repeated), repeated.body.error.details.reason], [409, 'conflict', 'duplicate_question']);

  const edited = await client.put(`/api/custom-packs/${pack.id}/questions/${second.body.question.id}`, { d: 3, t: 'multiple', q: '¿Qué río pasa por Zaragoza?', o: ['Ebro', 'Tajo', 'Duero', 'Miño'], a: 0 });
  assert.deepEqual(edited.body.question, { id: second.body.question.id, position: 2, d: 3, t: 'multiple', q: '¿Qué río pasa por Zaragoza?', o: ['Ebro', 'Tajo', 'Duero', 'Miño'], a: 0, x: '', ...NO_IMAGES });
  assert.deepEqual(edited.body.pack.questionCounts, { 1: 1, 2: 0, 3: 1 });
  assert.deepEqual(errorOf(await client.put(`/api/custom-packs/${pack.id}/questions/999`, capital)), [404, 'not_found']);
  assert.deepEqual(errorOf(await client.put(`/api/custom-packs/${pack.id}/questions/${second.body.question.id}`, capital)), [409, 'conflict'], 'no puede quedar igual que otra');

  const order = [second.body.question.id, added.body.question.id];
  const reordered = await client.post(`/api/custom-packs/${pack.id}/questions/reorder`, { order });
  assert.deepEqual(reordered.body.pack.questions.map((q) => q.id), order);
  assert.deepEqual(errorOf(await client.post(`/api/custom-packs/${pack.id}/questions/reorder`, { order: [order[0]] })), [400, 'validation']);
  assert.deepEqual(errorOf(await client.post(`/api/custom-packs/${pack.id}/questions/reorder`, { order: 'mal' })), [400, 'validation']);

  const removed = await client.delete(`/api/custom-packs/${pack.id}/questions/${added.body.question.id}`);
  assert.deepEqual([removed.status, removed.body.ok, removed.body.pack.questionCount], [200, true, 1]);
  assert.deepEqual(errorOf(await client.delete(`/api/custom-packs/${pack.id}/questions/${added.body.question.id}`)), [404, 'not_found']);

  const listed = await client.get('/api/custom-packs');
  assert.deepEqual(listed.body.packs.map((p) => [p.id, p.name, p.questionCount]), [[pack.id, 'Ríos y lagos', 1]]);

  assert.deepEqual((await client.delete(`/api/custom-packs/${pack.id}`)).body, { ok: true, refunded: 0 });
  assert.deepEqual(errorOf(await client.get(`/api/custom-packs/${pack.id}`)), [404, 'not_found']);
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM custom_questions').get().n, 0);
});

test('aislamiento: nadie ve, cambia, exporta ni usa los paquetes de otro', async (t) => {
  const srv = await start(t);
  const ana = await srv.registerUser({ teacher: true });
  const luis = await srv.registerUser({ teacher: true });
  const pack = await createPack(ana.client, { name: 'Secretos de Ana' });
  const imported = await ana.client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: statements(6) });
  assert.equal(imported.body.imported, 6);
  const [question] = await questionsOf(ana.client, pack.id);
  const base = `/api/custom-packs/${pack.id}`;

  assert.deepEqual((await luis.client.get('/api/custom-packs')).body.packs, []);
  const attempts = [
    luis.client.get(base),
    luis.client.patch(base, { name: 'Ahora es mío' }),
    luis.client.delete(base),
    luis.client.post(`${base}/duplicate`),
    luis.client.post(`${base}/questions`, capital),
    luis.client.put(`${base}/questions/${question.id}`, capital),
    luis.client.delete(`${base}/questions/${question.id}`),
    luis.client.post(`${base}/questions/reorder`, { order: [question.id] }),
    luis.client.post(`${base}/import`, { format: 'json', data: [capital] }),
    luis.client.post(`${base}/import`, { format: 'json', data: [capital], mode: 'replace' }),
    luis.client.get(`${base}/export`),
    luis.client.get(`${base}/export?format=csv`),
  ];
  for (const res of await Promise.all(attempts)) assert.deepEqual(errorOf(res), [404, 'not_found']);

  // Un paquete propio de Luis no deja tocar una pregunta de Ana a través de su id.
  const own = await createPack(luis.client, { name: 'El de Luis' });
  assert.deepEqual(errorOf(await luis.client.put(`/api/custom-packs/${own.id}/questions/${question.id}`, capital)), [404, 'not_found']);
  assert.deepEqual(errorOf(await luis.client.delete(`/api/custom-packs/${own.id}/questions/${question.id}`)), [404, 'not_found']);

  // Nada ha cambiado para Ana.
  const mine = (await ana.client.get(base)).body.pack;
  assert.deepEqual([mine.name, mine.questions.length, mine.questions[0].q], ['Secretos de Ana', 6, question.q]);

  // Tampoco se puede jugar: ni como proveedor de preguntas ni en una partida individual.
  const { questions } = srv.services;
  assert.equal(questions.pickQuestions({ userId: ana.id, packIds: [pack.packId], count: 3 }).length, 3);
  assert.throws(() => questions.pickQuestions({ userId: luis.id, packIds: [pack.packId], count: 3 }), { code: 'not_found' });
  const solo = await luis.client.post('/api/games', { mode: 'classic', packIds: [pack.packId], difficulty: 1 });
  assert.ok(solo.status >= 400 && solo.status < 500, `partida individual con paquete ajeno: ${solo.status}`);
});

test('importar JSON: todo o nada, solo las válidas, simulacro y sustituir', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser({ teacher: true });
  const pack = await createPack(client);
  const url = `/api/custom-packs/${pack.id}/import`;
  const mixed = [capital, { ...ebro, q: 'Qué mierda de pregunta.' }, { d: 5, t: 'multiple', q: 'Dificultad imposible', o: ['a', 'b', 'c', 'd'], a: 0 }, ebro, capital];

  const failed = await client.post(url, { format: 'json', data: mixed });
  assert.deepEqual(errorOf(failed), [400, 'validation']);
  assert.deepEqual(failed.body.error.details, {
    reason: 'import_errors', total: 5, valid: 2, invalid: 3,
    errors: [
      { row: 2, field: 'q', message: '«pregunta» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!' },
      { row: 3, field: 'd', message: 'La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil).' },
      { row: 5, field: 'q', message: 'Esta pregunta está repetida.' },
    ],
    soundsLost: [],
  });
  assert.deepEqual(await questionsOf(client, pack.id), [], 'no se importa nada a medias');

  const dry = await client.post(url, { format: 'json', data: mixed, dryRun: true });
  assert.deepEqual([dry.status, dry.body.imported, dry.body.valid, dry.body.invalid, dry.body.dryRun, dry.body.errors.length], [200, 0, 2, 3, true, 3]);
  assert.deepEqual(await questionsOf(client, pack.id), []);

  const partial = await client.post(url, { format: 'json', data: JSON.stringify({ questions: mixed }), onlyValid: true });
  assert.deepEqual([partial.status, partial.body.imported, partial.body.total, partial.body.invalid, partial.body.pack.questionCount], [200, 2, 5, 3, 2]);
  assert.deepEqual(portable(await questionsOf(client, pack.id)), [capital, { ...ebro, o: null }]);

  // Añadir (por defecto) detecta las que ya están; sustituir empieza de cero.
  assert.deepEqual(errorOf(await client.post(url, { format: 'json', data: [capital] })), [400, 'validation']);
  const replaced = await client.post(url, { format: 'json', data: statements(7), mode: 'replace' });
  assert.deepEqual([replaced.body.imported, replaced.body.pack.questionCount, replaced.body.pack.playable], [7, 7, true]);
  assert.equal((await questionsOf(client, pack.id)).every((q) => q.q.startsWith('Frase número')), true);

  // Archivos que no se entienden y opciones incorrectas.
  for (const body of [
    { format: 'json', data: '{esto no es json' },
    { format: 'json', data: { sin: 'preguntas' } },
    { format: 'json', data: [] },
    { format: 'json', data: 'null' },
    { format: 'xml', data: '<x/>' },
    { format: 'json', data: [capital], mode: 'mezclar' },
    { format: 'json', data: [capital], onlyValid: 'sí' },
    { format: 'csv', data: [capital] },
    { data: [capital] },
  ]) assert.deepEqual(errorOf(await client.post(url, body)), [400, 'validation'], JSON.stringify(body));
  assert.equal((await questionsOf(client, pack.id)).length, 7);
});

test('importar CSV: con ; o , y comillas; informe de errores por fila', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser({ teacher: true });
  const pack = await createPack(client);
  const url = `/api/custom-packs/${pack.id}/import`;

  const good = [
    HEADER,
    '1;multiple;"¿Capital; de Italia?";Roma;París;Berlín;Lisboa;1;Roma es la capital.',
    '2;vf;El Sol es una estrella.;;;;;verdadero;',
    'difícil;multiple;¿Cuánto es 7 x 8?;54;56;58;64;B;"Siete por ocho, ""cincuenta y seis""."',
  ].join('\r\n');
  const ok = await client.post(url, { format: 'csv', data: good });
  assert.deepEqual([ok.status, ok.body.imported, ok.body.errors], [200, 3, []]);
  assert.deepEqual(portable(await questionsOf(client, pack.id)), [
    { d: 1, t: 'multiple', q: '¿Capital; de Italia?', o: ['Roma', 'París', 'Berlín', 'Lisboa'], a: 0, x: 'Roma es la capital.' },
    { d: 2, t: 'truefalse', q: 'El Sol es una estrella.', o: null, a: true, x: '' },
    { d: 3, t: 'multiple', q: '¿Cuánto es 7 x 8?', o: ['54', '56', '58', '64'], a: 1, x: 'Siete por ocho, "cincuenta y seis".' },
  ]);

  const commas = 'dificultad,tipo,pregunta,opcion1,opcion2,opcion3,opcion4,correcta,explicacion\n1,multiple,"Rojo, verde o azul: ¿cuál es el color del cielo?",Rojo,Verde,Azul,Gris,3,\n';
  assert.equal((await client.post(url, { format: 'csv', data: commas })).body.imported, 1);

  // Malformado: filas buenas y malas mezcladas → no entra ninguna y se explica cada fila.
  const broken = [
    HEADER,
    '1;multiple;¿Capital de Portugal?;Lisboa;Oporto;Faro;Braga;1;',          // fila 2: bien
    '9;multiple;Dificultad que no existe;a;b;c;d;1;',                        // fila 3
    '1;multiple;Le sobra; una columna;a;b;c;d;1;',                           // fila 4
    '1;multiple;Faltan respuestas;a;b;;;1;',                                 // fila 5
    '1;multiple;Correcta imposible;a;b;c;d;7;',                              // fila 6
    '2;vf;Ni verdadero ni falso.;;;;;a veces;',                              // fila 7
    '2;vf;Eres un imbécil.;;;;;falso;',                                      // fila 8: malsonante
    '2;vf;El Sol es una estrella.;;;;;falso;',                               // fila 9: ya está en el paquete
    '',
    '3;multiple;¿Capital de Grecia?;Atenas;Esparta;Creta;Rodas;Atenas;',     // fila 11: bien
  ].join('\n');
  const failed = await client.post(url, { format: 'csv', data: broken });
  assert.deepEqual(errorOf(failed), [400, 'validation']);
  const { details } = failed.body.error;
  assert.deepEqual([details.reason, details.total, details.valid, details.invalid], ['import_errors', 9, 2, 7]);
  assert.deepEqual(details.errors.map((e) => [e.row, e.field ?? null]), [[3, 'd'], [4, null], [5, 'o[2]'], [5, 'o[3]'], [6, 'a'], [7, 'a'], [8, 'q'], [9, 'q']]);
  assert.match(details.errors[1].message, /más columnas/);
  assert.equal((await questionsOf(client, pack.id)).length, 4, 'no se ha importado nada');

  const partial = await client.post(url, { format: 'csv', data: broken, onlyValid: true });
  assert.deepEqual([partial.status, partial.body.imported, partial.body.invalid, partial.body.errors.length], [200, 2, 7, 8]);
  assert.deepEqual((await questionsOf(client, pack.id)).slice(-2).map((q) => [q.q, q.a]), [['¿Capital de Portugal?', 0], ['¿Capital de Grecia?', 0]]);

  // Archivos ilegibles: un solo error general.
  for (const data of ['', 'una;dos;tres\n1;2;3', `${HEADER}\n1;multiple;"comillas sin cerrar;a;b;c;d;1;`, HEADER]) {
    const res = await client.post(url, { format: 'csv', data });
    assert.deepEqual([...errorOf(res), res.body.error.details.reason], [400, 'validation', 'unreadable_file'], JSON.stringify(data));
  }
  assert.equal((await questionsOf(client, pack.id)).length, 6);
});

test('importar enviando el archivo tal cual (text/csv o text/plain) con las opciones en la URL', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser({ teacher: true });
  const pack = await createPack(client);
  const url = `/api/custom-packs/${pack.id}/import`;
  const csv = `${HEADER}\n1;vf;La Tierra es redonda.;;;;;verdadero;\n1;vf;Esta fila es una caca.;;;;;verdadero;\n`;

  const failed = await client.request('POST', `${url}?format=csv`, csv, { headers: { 'content-type': 'text/csv' } });
  assert.deepEqual([...errorOf(failed), failed.body.error.details.errors[0].row], [400, 'validation', 3]);
  const ok = await client.request('POST', `${url}?format=csv&onlyValid=true`, csv, { headers: { 'content-type': 'text/csv; charset=utf-8' } });
  assert.deepEqual([ok.status, ok.body.imported, ok.body.invalid], [200, 1, 1]);

  // Un JSON grande (más de los 100 kB del cuerpo JSON normal) entra como texto.
  const big = statements(200, 'x'.repeat(100)).map((q) => ({ ...q, x: 'e'.repeat(180), t: 'multiple', o: ['a'.repeat(42), 'b'.repeat(42), 'c'.repeat(42), 'd'.repeat(42)], a: 0 }));
  const text = JSON.stringify({ questions: big });
  assert.ok(text.length > 100_000);
  assert.equal((await client.post(url, { format: 'json', data: big, mode: 'replace' })).status, 413, 'como JSON normal no cabe');
  const raw = await client.request('POST', `${url}?format=json&mode=replace`, text, { headers: { 'content-type': 'text/plain' } });
  assert.deepEqual([raw.status, raw.body.imported, raw.body.pack.questionCount], [200, 200, 200]);
  assert.deepEqual(errorOf(await client.request('POST', `${url}?format=json`, 'x'.repeat(600_000), { headers: { 'content-type': 'text/plain' } })), [413, 'payload_too_large']);
  assert.deepEqual(errorOf(await client.request('POST', url, csv, { headers: { 'content-type': 'text/csv' } })), [400, 'validation'], 'falta format');
});

test('exportar JSON y CSV, y volver a importar lo exportado', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser({ teacher: true });
  const pack = await createPack(client, { name: 'Ñandúes y pingüinos', description: 'Aves', emoji: '🐧', style: 'ice' });
  const tricky = { d: 3, t: 'multiple', q: 'Con "comillas"; y punto y coma', o: ['-5', '+5', '=5', '@5'], a: 3, x: 'Texto, con comas.' };
  await client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: [capital, ebro, tricky] });
  const original = portable(await questionsOf(client, pack.id));

  const json = await client.get(`/api/custom-packs/${pack.id}/export`);
  assert.equal(json.status, 200);
  assert.match(json.headers.get('content-type'), /^application\/json/);
  assert.equal(json.headers.get('content-disposition'), 'attachment; filename="nandues-y-pinguinos.json"');
  assert.deepEqual(json.body, {
    format: 'trivigalaxia-pack', version: 1, name: 'Ñandúes y pingüinos', description: 'Aves', emoji: '🐧', colors: ['#6C4DF6', '#3A1C71', '#FFD166'], style: 'ice',
    questions: [capital, ebro, tricky],
  });

  const csv = await client.get(`/api/custom-packs/${pack.id}/export?format=csv`);
  assert.match(csv.headers.get('content-type'), /^text\/csv/);
  assert.equal(csv.headers.get('content-disposition'), 'attachment; filename="nandues-y-pinguinos.csv"');
  const lines = csv.text.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
  assert.equal(lines[0], HEADER);
  assert.equal(lines[1], '1;multiple;¿Cuál es la capital de Francia?;París;Roma;Berlín;Lisboa;1;París está a orillas del Sena.');
  assert.equal(lines[2], '2;truefalse;El Ebro pasa por Zaragoza.;;;;;verdadero;');
  assert.equal(lines[3], `3;multiple;"Con ""comillas""; y punto y coma";'-5;'+5;'=5;'@5;4;"Texto, con comas."`);
  assert.deepEqual(errorOf(await client.get(`/api/custom-packs/${pack.id}/export?format=pdf`)), [400, 'validation']);

  // CSV exportado → paquete nuevo: mismas preguntas.
  const fromCsv = await createPack(client, { name: 'Desde CSV' });
  const csvImport = await client.post(`/api/custom-packs/${fromCsv.id}/import`, { format: 'csv', data: csv.text });
  assert.equal(csvImport.body.imported, 3);
  assert.deepEqual(portable(await questionsOf(client, fromCsv.id)), original);

  // JSON exportado → POST /import crea un paquete nuevo con sus datos y preguntas.
  const created = await client.post('/api/custom-packs/import', { data: json.body });
  assert.deepEqual([created.status, created.body.imported, created.body.pack.name, created.body.pack.emoji, created.body.pack.style], [200, 3, 'Ñandúes y pingüinos', '🐧', 'ice']);
  assert.notEqual(created.body.pack.id, pack.id);
  assert.deepEqual(portable(await questionsOf(client, created.body.pack.id)), original);
  const asText = await client.request('POST', '/api/custom-packs/import', json.text, { headers: { 'content-type': 'text/plain' } });
  assert.equal(asText.body.imported, 3);

  // Si el archivo trae algo incorrecto no se crea ningún paquete (salvo que se pidan solo las válidas).
  const before = (await client.get('/api/custom-packs')).body.packs.length;
  const dirty = { ...json.body, name: 'Con un error', questions: [capital, { ...ebro, a: 'quizás' }] };
  assert.deepEqual(errorOf(await client.post('/api/custom-packs/import', { data: dirty })), [400, 'validation']);
  assert.deepEqual(errorOf(await client.post('/api/custom-packs/import', { data: { ...json.body, name: 'Idiotas' } })), [400, 'validation']);
  assert.deepEqual(errorOf(await client.post('/api/custom-packs/import', { data: [capital] })), [400, 'validation']);
  assert.deepEqual(errorOf(await client.post('/api/custom-packs/import', {})), [400, 'validation']);
  assert.equal((await client.get('/api/custom-packs')).body.packs.length, before);
  const cleaned = await client.post('/api/custom-packs/import', { data: dirty, onlyValid: true });
  assert.deepEqual([cleaned.status, cleaned.body.imported, cleaned.body.invalid, cleaned.body.pack.name], [200, 1, 1, 'Con un error']);
});

test('duplicar y límites por HTTP (20 paquetes, 200 preguntas)', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser({ teacher: true });
  const pack = await createPack(client, { name: 'Original', emoji: '🦖' });
  await client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: statements(200) });
  const overflow = await client.post(`/api/custom-packs/${pack.id}/questions`, capital);
  assert.deepEqual([...errorOf(overflow), overflow.body.error.details.reason], [409, 'conflict', 'max_questions']);

  const copy = await client.post(`/api/custom-packs/${pack.id}/duplicate`);
  assert.deepEqual([copy.status, copy.body.pack.name, copy.body.pack.emoji, copy.body.pack.questionCount], [200, 'Copia de Original', '🦖', 200]);
  assert.notEqual(copy.body.pack.id, pack.id);

  for (let i = 2; i < 20; i++) await createPack(client, { name: `Paquete ${i + 1}` });
  for (const res of [await client.post('/api/custom-packs', { name: 'El 21' }), await client.post(`/api/custom-packs/${pack.id}/duplicate`), await client.post('/api/custom-packs/import', { data: { name: 'Importado', questions: [] } })]) {
    assert.deepEqual([...errorOf(res), res.body.error.details.reason], [409, 'conflict', 'max_packs']);
  }
  assert.equal((await client.get('/api/custom-packs')).body.packs.length, 20);
});

test('una pregunta con varios fallos los devuelve todos, y al borrar no quedan huecos en las posiciones', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser({ teacher: true });
  const pack = await createPack(client);

  const bad = await client.post(`/api/custom-packs/${pack.id}/questions`, { d: 7, t: 'multiple', q: 'a', o: ['uno', 'uno', 'tres', 'cuatro'], a: 9 });
  assert.deepEqual(errorOf(bad), [400, 'validation']);
  const { field, errors } = bad.body.error.details;
  assert.equal(field, errors[0].field);
  assert.equal(bad.body.error.message, errors[0].message);
  assert.ok(errors.length >= 3, JSON.stringify(errors));
  for (const wanted of ['d', 'q', 'a']) assert.ok(errors.some((error) => error.field === wanted), `falta el error de ${wanted}`);

  for (const question of statements(4)) assert.equal((await client.post(`/api/custom-packs/${pack.id}/questions`, question)).status, 200);
  const before = await questionsOf(client, pack.id);
  assert.deepEqual(before.map((question) => question.position), [1, 2, 3, 4]);
  assert.equal((await client.delete(`/api/custom-packs/${pack.id}/questions/${before[1].id}`)).status, 200);
  const after = await questionsOf(client, pack.id);
  assert.deepEqual(after.map((question) => [question.id, question.position]), [[before[0].id, 1], [before[2].id, 2], [before[3].id, 3]]);
  const added = await client.post(`/api/custom-packs/${pack.id}/questions`, capital);
  assert.equal(added.body.question.position, 4);
});
