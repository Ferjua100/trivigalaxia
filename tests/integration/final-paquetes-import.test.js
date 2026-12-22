// Revisión final, FAM-7 y FAM-9: POST /api/custom-packs/import (paquete NUEVO) ignoraba `dryRun` (creaba
// el paquete igualmente) y no admitía CSV; y el mensaje de un solo error decía «Corrígelos».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';

const HEADER = 'dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion';
const CSV = `${HEADER}\n1;multiple;¿Capital de Portugal?;Lisboa;Oporto;Faro;Braga;1;\n2;vf;El Sol es una estrella.;;;;;verdadero;\n`;
const capital = { d: 1, t: 'multiple', q: '¿Cuál es la capital de Francia?', o: ['París', 'Roma', 'Berlín', 'Lisboa'], a: 0, x: '' };
const dirty = { d: 1, t: 'truefalse', q: 'Esta frase es una caca.', a: true };
const errorOf = (res) => [res.status, res.body?.error?.code];

async function start(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client } = await srv.registerUser({ teacher: true });
  const count = async () => (await client.get('/api/custom-packs')).body.packs.length;
  return { srv, client, count };
}

test('FAM-9: dryRun en la importación de un paquete nuevo solo comprueba y no crea nada', async (t) => {
  const { client, count } = await start(t);
  const file = { format: 'trivigalaxia-pack', version: 1, name: 'Prueba', questions: [capital, dirty] };

  const dry = await client.post('/api/custom-packs/import', { data: file, dryRun: true });
  assert.equal(dry.status, 200, dry.text);
  assert.deepEqual([dry.body.dryRun, dry.body.imported, dry.body.total, dry.body.valid, dry.body.invalid, dry.body.pack], [true, 0, 2, 1, 1, null]);
  assert.deepEqual(dry.body.errors.map((e) => [e.row, e.field]), [[2, 'q']]);
  assert.equal(await count(), 0, 'el simulacro no crea el paquete');

  // También enviando el archivo tal cual, con las opciones en la URL.
  const rawDry = await client.request('POST', '/api/custom-packs/import?dryRun=1', JSON.stringify(file), { headers: { 'content-type': 'text/plain' } });
  assert.deepEqual([rawDry.status, rawDry.body.dryRun, rawDry.body.valid], [200, true, 1]);
  assert.equal(await count(), 0);

  // Un nombre malsonante se avisa también en el simulacro.
  assert.deepEqual(errorOf(await client.post('/api/custom-packs/import', { data: { ...file, name: 'Idiotas' }, dryRun: true })), [400, 'validation']);
  // Sin dryRun, el mismo archivo con errores no crea nada; con onlyValid crea el paquete con la válida.
  assert.deepEqual(errorOf(await client.post('/api/custom-packs/import', { data: file })), [400, 'validation']);
  const real = await client.post('/api/custom-packs/import', { data: file, onlyValid: true });
  assert.deepEqual([real.status, real.body.dryRun, real.body.imported, real.body.pack.questionCount], [200, false, 1, 1]);
  assert.equal(await count(), 1);
});

test('FAM-9: un paquete nuevo se puede crear desde un CSV con nombre (cuerpo JSON o archivo tal cual)', async (t) => {
  const { client, count } = await start(t);

  const missingName = await client.post('/api/custom-packs/import', { format: 'csv', data: CSV });
  assert.deepEqual([...errorOf(missingName), missingName.body.error.details.field], [400, 'validation', 'name']);
  assert.equal(await count(), 0);

  const dry = await client.post('/api/custom-packs/import', { format: 'csv', data: CSV, name: 'Desde CSV', dryRun: true });
  assert.deepEqual([dry.status, dry.body.dryRun, dry.body.valid, dry.body.pack], [200, true, 2, null]);
  assert.equal(await count(), 0);

  const created = await client.post('/api/custom-packs/import', { format: 'csv', data: CSV, name: 'Desde CSV', emoji: '🌍' });
  assert.equal(created.status, 200, created.text);
  assert.deepEqual([created.body.imported, created.body.pack.name, created.body.pack.emoji, created.body.pack.questionCount], [2, 'Desde CSV', '🌍', 2]);

  // Archivo tal cual: text/csv con el nombre en la URL (el formato se deduce del tipo).
  const raw = await client.request('POST', `/api/custom-packs/import?name=${encodeURIComponent('Ríos en CSV')}`, CSV, { headers: { 'content-type': 'text/csv; charset=utf-8' } });
  assert.deepEqual([raw.status, raw.body.imported, raw.body.pack.name], [200, 2, 'Ríos en CSV']);
  assert.equal(await count(), 2);

  // Un CSV vacío o ilegible no crea nada.
  assert.deepEqual(errorOf(await client.post('/api/custom-packs/import', { format: 'csv', data: HEADER, name: 'Vacío' })), [400, 'validation']);
  assert.deepEqual(errorOf(await client.post('/api/custom-packs/import', { format: 'csv', data: HEADER, name: 'Vacío', dryRun: true })), [400, 'validation']);
  assert.equal(await count(), 2);

  // En un JSON exportado, el nombre enviado aparte pisa al del archivo.
  const renamed = await client.post('/api/custom-packs/import', { data: { name: 'Original', questions: [capital] }, name: 'Copia de la profe' });
  assert.deepEqual([renamed.status, renamed.body.pack.name], [200, 'Copia de la profe']);
});

test('FAM-7: el mensaje concuerda con el número de errores («Corrígelo» / «Corrígelos»)', async (t) => {
  const { client } = await start(t);
  const one = await client.post('/api/custom-packs/import', { data: { name: 'Uno', questions: [capital, dirty] } });
  assert.equal(one.body.error.message, 'Hay un error en el archivo y no se ha importado nada. Corrígelo o importa solo las preguntas válidas.');
  const two = await client.post('/api/custom-packs/import', { data: { name: 'Dos', questions: [capital, dirty, { ...dirty, q: 'Otra caca más.' }] } });
  assert.equal(two.body.error.message, 'Hay 2 errores en el archivo y no se ha importado nada. Corrígelos o importa solo las preguntas válidas.');
});
