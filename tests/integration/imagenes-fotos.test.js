// Fotos y dibujos en los paquetes de profe: subir, servir, topes, editor, exportar e importar, y cuándo se borra una foto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { backupDatabase } from '../../tools/backup-db.mjs';
import { cacheControlFor } from '../../server/index.js';
import { startOnlineServer, waitRoom } from '../rt-kit.js';
import { newGroup, newStudent, newTeacher, sendHomework } from '../clases-kit.js';
import { assertNoRefs, startImageServer, upload, uploadOk } from '../imagenes-kit.js';
import { JPEG, WEBP, WEBP_ALPHA, WEBP_LOSSLESS } from '../fixtures/photos.js';
import { TEST_ADULT_PASSWORD, TEST_PASSWORD } from '../helpers.js';
import { fails, ok, sendAnswer, startGame } from '../solo-kit.js';

const MB = 1024 * 1024;
const FIGURES = ['figura:1', 'figura:2', 'figura:3', 'figura:4'];
const withPhoto = (img, n = 1) => ({ d: 1, t: 'multiple', q: `¿Qué se ve en la foto número ${n}?`, o: ['Correcta', 'Mal a', 'Mal b', 'Mal c'], a: 0, img });
const withFigures = { d: 1, t: 'multiple', q: '¿Cuál es la figura?', a: 2, oi: FIGURES };
async function packOf(teacher, questions, name = 'Con fotos') {
  const { pack } = await ok(teacher.client.post('/api/custom-packs', { name }));
  for (const q of questions) await ok(teacher.client.post(`/api/custom-packs/${pack.id}/questions`, q));
  return pack;
}
const packOfPhoto = (teacher, ref) => packOf(teacher, Array.from({ length: 5 }, (_, i) => withPhoto(ref, i + 1)));
const photos = (srv) => srv.db.prepare('SELECT COUNT(*) AS n FROM custom_images').get().n;
/** Las fotos llevan días subidas y se hace la limpieza. */
const later = (srv) => { srv.db.prepare('UPDATE custom_images SET created_at = 0').run(); return srv.services.images.cleanup(); };

/** Petición a mano por el socket: para cuerpos que `fetch` no deja mandar. Devuelve lo que conteste hasta que cierre. */
function rawRequest(srv, who, headers, write = () => {}) {
  return new Promise((resolve) => {
    const socket = connect(srv.port, '127.0.0.1');
    let text = '';
    socket.on('data', (chunk) => { text += chunk; if (!/connection: close/i.test(text)) socket.end(); });
    socket.on('error', () => {});
    socket.on('close', () => resolve(text));
    socket.write([`POST /api/custom-images HTTP/1.1`, `Host: 127.0.0.1:${srv.port}`, `Cookie: ${who.client.cookieHeader()}`, 'Content-Type: image/jpeg', ...headers, '', ''].join('\r\n'));
    write(socket);
  });
}

test('subir y servir: solo profes, sin datos ocultos y sin que se pueda ejecutar', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const nina = await srv.registerUser();
  assert.equal((await upload({ client: srv.client() }, JPEG)).status, 401);
  await fails(upload(nina, JPEG), 403, 'teacher_required');

  const dirty = Buffer.concat([JPEG.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, 11]), Buffer.from('GPSSECRET'), JPEG.subarray(2), Buffer.from('<script>')]);
  for (const [body, declared, real] of [[dirty, 'image/jpeg', 'image/jpeg'], [WEBP, 'image/webp', 'image/webp'], [WEBP_ALPHA, 'image/webp', 'image/webp'], [WEBP_LOSSLESS, 'image/jpeg', 'image/webp']]) {
    const image = await uploadOk(profe, body, declared);
    assert.deepEqual(Object.keys(image), ['ref', 'src', 'w', 'h']);
    assert.match(image.ref, /^foto:[0-9a-f]{32}$/);
    assert.deepEqual([image.src, image.w, image.h], [`/img/foto/${image.ref.slice(5)}`, 48, 36]);
    const res = await fetch(srv.url + image.src); // sin sesión, como un invitado
    assert.equal(res.status, 200);
    const header = (name) => res.headers.get(name);
    assert.deepEqual([header('content-type'), header('x-content-type-options'), header('content-disposition'), header('content-security-policy')],
      [real, 'nosniff', 'inline', "default-src 'none'; sandbox"], 'el tipo es el de verdad');
    assert.match(header('cache-control'), /^private, max-age=\d{6,}/);
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.ok(!bytes.includes('GPSSECRET') && !bytes.includes('<script>'));
  }
  for (const id of ['nada', 'a'.repeat(32), '%27%20OR%201=1', '..%2f..%2fpackage.json']) assert.equal((await srv.client().get(`/img/foto/${id}`)).status, 404, id);

  const reason = async (body, type) => (await fails(upload(profe, body, type), 400, 'validation')).details.reason;
  assert.equal(await reason(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/jpeg'), 'image_format');
  assert.equal(await reason(JPEG, 'image/svg+xml'), 'image_format');
  assert.equal(await reason(JPEG.subarray(0, 300)), 'image_broken');
  assert.equal(await reason(Buffer.alloc(0)), 'image_format');
  assert.equal((await upload(profe, '{}', 'application/json')).status, 400);
  assert.equal(photos(srv), 4);
  assert.equal(cacheControlFor('/srv/public/img/q/0123456789ab.svg', true), 'public, max-age=31536000, immutable');
});

test('cuerpos grandes, enormes, sin fin o cortados', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const big = await fails(upload(profe, Buffer.concat([JPEG, Buffer.alloc(200 * 1024)])), 413, 'payload_too_large');
  assert.match(big.message, /150 KB/);
  // Dice que pesa 1 GB: se contesta sin esperar a que llegue.
  assert.match(await rawRequest(srv, profe, [`Content-Length: ${1024 * MB}`]), /^HTTP\/1\.1 413 [\s\S]*payload_too_large/);
  // No dice cuánto pesa y no para de mandar.
  const endless = await rawRequest(srv, profe, ['Transfer-Encoding: chunked'], (socket) => {
    const chunk = Buffer.concat([Buffer.from('10000\r\n'), Buffer.alloc(0x10000), Buffer.from('\r\n')]);
    const timer = setInterval(() => (socket.writable ? socket.write(chunk) : clearInterval(timer)), 1);
    socket.on('close', () => clearInterval(timer));
  });
  assert.match(endless, /^HTTP\/1\.1 413 /);
  // Se corta a medias: no pasa nada y el servidor sigue.
  await rawRequest(srv, profe, ['Content-Length: 5000'], (socket) => { socket.write(JPEG); setTimeout(() => socket.destroy(), 30); });
  assert.equal(photos(srv), 0);
  await uploadOk(profe, JPEG);
});

test('topes: por profe, en total y de frecuencia; antes de decir que no caben se quitan las que sobran', async (t) => {
  const srv = await startImageServer(t, { rateLimits: true });
  const profe = await newTeacher(srv);
  const other = await newTeacher(srv);
  const { ref } = await uploadOk(profe, JPEG);
  await packOfPhoto(profe, ref);
  const setBytes = (bytes) => srv.db.prepare('UPDATE custom_images SET bytes = ?').run(bytes);
  setBytes(40 * MB);
  const full = await fails(upload(profe, JPEG), 409, 'conflict');
  assert.equal(full.details.reason, 'image_quota');
  assert.match(full.message, /40 MB/);
  await uploadOk(other, JPEG);
  srv.db.prepare('DELETE FROM custom_images WHERE user_id = ?').run(other.id);
  setBytes(250 * MB);
  assert.equal((await fails(upload(other, JPEG), 409, 'conflict')).details.reason, 'image_quota_total');
  // Si la que ocupa el sitio ya no se usa, se borra sola y la nueva cabe.
  srv.db.prepare('DELETE FROM custom_packs').run();
  srv.advanceDays(2);
  await uploadOk(other, JPEG);
  assert.equal(photos(srv), 1);
  let last;
  for (let i = 0; i < 130 && last?.status !== 429; i++) last = await upload(other, Buffer.from('nada'));
  assert.equal(last.status, 429);
});

test('editor: dibujos y fotos, textos por defecto y errores en su campo', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const other = await newTeacher(srv);
  const { ref, src } = await uploadOk(profe, JPEG);
  const foreign = await uploadOk(other, WEBP, 'image/webp');
  const pack = await packOf(profe, []);
  const url = `/api/custom-packs/${pack.id}/questions`;
  const add = async (question) => (await ok(profe.client.post(url, question))).question;

  const photo = await add(withPhoto(ref));
  assert.deepEqual([photo.img, photo.alt, photo.oi, photo.optionImages], [ref, '', null, null]);
  assert.deepEqual(photo.image, { src, alt: 'Imagen de la pregunta', w: 48, h: 36 });
  const figures = await add(withFigures);
  assert.deepEqual([figures.o, figures.oi, figures.optionImages.length, figures.image], [['Figura 1', 'Figura 2', 'Figura 3', 'Figura 4'], FIGURES, 4, null]);
  const mixed = await add({ ...withFigures, q: '¿Y ahora?', o: ['Foto 2', '', 'La tercera', null], oi: ['figura:1', ref, 'figura:3', 'figura:4'] });
  assert.deepEqual(mixed.o, ['Foto 2', 'Foto 2 (2)', 'La tercera', 'Figura 4'], 'sin repetir textos');
  // El mismo enunciado con otra imagen es otra pregunta; con la misma, no.
  await add(withPhoto('figura:9'));
  await fails(profe.client.post(url, withPhoto(ref)), 409, 'conflict');

  const fieldOf = async (question) => (await fails(profe.client.post(url, question), 400, 'validation')).details.field;
  const fresh = (change) => ({ ...withFigures, q: '¿Otra más?', ...change });
  assert.equal(await fieldOf(fresh({ oi: undefined, o: ['a', 'b', 'c', 'd'], img: foreign.ref })), 'img', 'la foto de otro profe no vale');
  assert.equal(await fieldOf(fresh({ oi: undefined, o: ['a', 'b', 'c', 'd'], img: 'figura:999' })), 'img');
  assert.equal(await fieldOf(fresh({ oi: undefined, o: ['a', 'b', 'c', 'd'], img: { toString: 1 } })), 'img');
  assert.equal(await fieldOf(fresh({ img: ref, alt: 'x'.repeat(121) })), 'alt');
  assert.equal(await fieldOf(fresh({ img: ref, alt: 'El idiota del dibujo' })), 'alt');
  assert.equal(await fieldOf(fresh({ oi: FIGURES.slice(1) })), 'oi');
  assert.equal(await fieldOf(fresh({ oi: ['figura:1', null, 'figura:3', 'figura:4'] })), 'oi');
  assert.equal(await fieldOf(fresh({ oi: ['figura:1', 'figura:1', 'figura:3', 'figura:4'] })), 'oi');
  assert.equal(await fieldOf(fresh({ oi: ['figura:1', 'figura:2', foreign.ref, 'figura:4'] })), 'oi[2]');
  assert.equal(await fieldOf(fresh({ t: 'truefalse', a: true })), 'oi');

  // Quitar las imágenes al editar.
  const { question: plain } = await ok(profe.client.put(`${url}/${photo.id}`, { ...withPhoto(null), alt: 'da igual', oi: null }));
  assert.deepEqual([plain.img, plain.alt, plain.oi, plain.image, plain.optionImages], [null, '', null, null, null]);

  // Jugando no se ve ninguna referencia.
  await add({ ...withFigures, q: '¿Cuál es la quinta?' });
  const { question } = await startGame(profe.client, { mode: 'classic', packIds: [`custom:${pack.id}`], difficulty: 1 });
  assertNoRefs(question);
  const rows = (await ok(profe.client.get(`/api/custom-packs/${pack.id}`))).pack.questions;
  const mine = rows.find((q) => question.id.endsWith(`:${q.id}`));
  assert.equal(question.image?.src, mine.image?.src);
  // La foto sin texto («Foto 2 (2)» en el editor) se llama aquí por su sitio en la pantalla.
  const photo2 = mine.o.indexOf('Foto 2 (2)');
  if (mine.oi) question.options.forEach((text, i) => assert.deepEqual(question.optionImages[i], mine.optionImages[mine.o.includes(text) ? mine.o.indexOf(text) : photo2]));
  assertNoRefs(await ok(sendAnswer(profe.client, question, { answer: 0 })));
});

test('fotos sin texto: «Foto 1»… sigue el orden en que se ven, no el que puso el profe', async (t) => {
  const srv = await startImageServer(t, { start: startOnlineServer });
  const profe = await srv.player({ teacher: true });
  const refs = [];
  for (const body of [JPEG, WEBP, WEBP_ALPHA, WEBP_LOSSLESS]) refs.push((await uploadOk(profe, body, body === JPEG ? 'image/jpeg' : 'image/webp')).ref);
  const photoSrc = (ref) => `/img/foto/${ref.slice(5)}`;
  const NAMES = ['Foto 1', 'Foto 2', 'Foto 3', 'Foto 4'];
  const pack = await packOf(profe, Array.from({ length: 12 }, (_, n) => ({ d: 1, t: 'multiple', q: `¿Cuál es la buena número ${n + 1}?`, a: 0, oi: refs })));
  const packIds = [`custom:${pack.id}`];
  assert.deepEqual((await ok(profe.client.get(`/api/custom-packs/${pack.id}`))).pack.questions[0].o, NAMES, 'el editor las enseña en su orden');

  let { question } = await startGame(profe.client, { mode: 'classic', packIds, difficulty: 1 });
  const places = new Set();
  while (question) {
    assert.deepEqual(question.options, NAMES);
    const right = question.optionImages.findIndex((p) => p.src === photoSrc(refs[0]));
    places.add(right);
    assert.deepEqual((await ok(profe.client.get('/api/games/current'))).question.options, NAMES);
    const body = await ok(sendAnswer(profe.client, question, { answer: right }));
    assert.equal(body.result.correct, true);
    if (body.finished) break;
    ({ question } = await ok(profe.client.post('/api/games/current/next')));
  }
  assert.ok(places.size > 1, 'la buena cambia de sitio');
  const { answers } = (await ok(profe.client.get('/api/games/last'))).result.summary;
  for (const a of answers) assert.deepEqual([a.options, a.correctAnswer], [NAMES, a.optionImages.findIndex((p) => p.src === photoSrc(refs[0]))]);

  // En clase y en su informe, igual.
  profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 20, packIds } });
  const { room } = await waitRoom(profe.ws, (r) => r.phase === 'lobby');
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code: room.code, name: 'Leo' });
  await waitRoom(profe.ws, (r) => r.players.length === 1);
  profe.ws.send({ t: 'room_start' });
  const live = await waitRoom(guest.ws, (r) => r.phase === 'question');
  assert.deepEqual(live.room.round.question.options, NAMES);

  // Con un texto escrito que se llama igual que una de las otras, no se repiten; y lo escrito no se toca.
  const { images } = srv.services;
  const q = { o: ['Foto 1', 'Foto 2', 'Foto 3', 'Mi perro'], oi: [refs[0], refs[1], 'figura:3', refs[3]] };
  assert.deepEqual(images.optionTexts(q, [1, 0, 2, 3]), ['Foto 1', 'Foto 2', 'Foto 3', 'Mi perro']);
  assert.deepEqual(images.optionTexts(q, [2, 3, 1, 0]), ['Foto 3', 'Mi perro', 'Foto 3 (2)', 'Foto 4']);
  assert.deepEqual(images.optionTexts({ o: ['Foto 4', 'a', 'b', 'c'] }, [3, 0, 1, 2]), ['c', 'Foto 4', 'a', 'b'], 'sin fotos, tal cual');
});

test('exportar e importar: los dibujos viajan, las fotos no, y se avisa', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const other = await newTeacher(srv);
  const { ref } = await uploadOk(profe, JPEG);
  const drawn = { ...withPhoto('figura:8', 2), alt: 'Una figura azul' };
  const pack = await packOf(profe, [withPhoto(ref), drawn, withFigures, { ...withFigures, q: '¿Cuál es la foto?', oi: [ref, 'figura:6', 'figura:7', 'figura:8'] }]);
  const file = await profe.client.get(`/api/custom-packs/${pack.id}/export`);
  assert.equal(file.headers.get('x-images-lost'), '2');
  assert.deepEqual(file.body.questions.map((q) => [q.img ?? null, q.alt ?? null, q.oi ?? null]), [[null, null, null], ['figura:8', 'Una figura azul', null], [null, null, FIGURES], [null, null, null]]);
  assert.deepEqual(file.body.questions[3].o, ['Foto 1', 'Figura 6', 'Figura 7', 'Figura 8'], 'se queda con los textos');
  const csv = await profe.client.get(`/api/custom-packs/${pack.id}/export?format=csv`);
  assert.equal(csv.headers.get('x-images-lost'), '4');
  assert.doesNotMatch(csv.text, /figura:|foto:/);

  // El archivo entra tal cual en la cuenta de otro profe.
  const { pack: copy } = await ok(other.client.post('/api/custom-packs/import', { format: 'json', data: file.body }));
  const again = (await ok(other.client.get(`/api/custom-packs/${copy.id}`))).pack.questions;
  assert.deepEqual([again[1].img, again[1].alt, again[2].oi], ['figura:8', 'Una figura azul', FIGURES]);
  // Una foto que no es suya, no; la propia, sí.
  const data = [{ ...withPhoto(ref, 9) }];
  const rejected = await fails(other.client.post(`/api/custom-packs/${copy.id}/import`, { format: 'json', data }), 400, 'validation');
  assert.deepEqual([rejected.details.errors[0].field, /no está entre las tuyas/.test(rejected.details.errors[0].message)], ['img', true]);
  await ok(profe.client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data }));
  // Duplicar un paquete propio conserva las fotos.
  const { pack: twin } = await ok(profe.client.post(`/api/custom-packs/${pack.id}/duplicate`));
  assert.equal((await ok(profe.client.get(`/api/custom-packs/${twin.id}`))).pack.questions[0].img, ref);
});

test('una foto no se borra mientras la use una pregunta, unos deberes, un informe o una partida', async (t) => {
  const srv = await startImageServer(t, { start: startOnlineServer, timings: { secondMs: 1000 } });
  const profe = await srv.player({ teacher: true });
  const group = await newGroup(profe);
  await newStudent(srv, group);
  const { ref, src } = await uploadOk(profe, JPEG);
  await uploadOk(profe, WEBP, 'image/webp'); // esta no la usa nadie
  assert.equal(srv.services.images.cleanup(), 0, 'lo recién subido tiene un día de gracia');
  const pack = await packOfPhoto(profe, ref);
  const homework = await sendHomework(srv, profe, group, { packIds: [`custom:${pack.id}`], count: 5 });
  assert.equal(later(srv), 1, 'solo la suelta');

  // Partida individual a medias.
  const { question } = await startGame(profe.client, { mode: 'classic', packIds: [`custom:${pack.id}`], difficulty: 1 });
  // Sala en marcha.
  profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 30, packIds: [`custom:${pack.id}`] } });
  const { room } = await waitRoom(profe.ws, (r) => r.phase === 'lobby');
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code: room.code, name: 'Leo' });
  await waitRoom(profe.ws, (r) => r.players.length === 1);
  profe.ws.send({ t: 'room_start' });
  const live = await waitRoom(guest.ws, (r) => r.phase === 'question');
  assert.equal(live.room.round.question.image.src, src);

  await ok(profe.client.delete(`/api/custom-packs/${pack.id}`));
  assert.equal(later(srv), 0, 'la usan los deberes, la partida y la sala');
  srv.db.prepare('DELETE FROM homework WHERE id = ?').run(homework.id);
  assert.equal(later(srv), 0, 'la usan la partida y la sala');
  assert.equal((await ok(profe.client.get('/api/games/current'))).question.id, question.id);
  await ok(profe.client.post('/api/games/current/abandon'));
  assert.equal(later(srv), 0, 'la usa la sala');
  profe.ws.send({ t: 'host_end' });
  const { you } = await waitRoom(profe.ws, (r) => r.phase === 'finished');
  guest.ws.send({ t: 'room_leave' });
  profe.ws.send({ t: 'room_leave' });
  for (let n = 0; srv.online.rooms.size && n < 100; n++) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(srv.online.rooms.size, 0);
  assert.equal(later(srv), 0, 'la usa el informe');
  assert.equal((await ok(profe.client.get(`/api/class-reports/${you.reportId}`))).report.questions[0].image.src, src);
  await ok(profe.client.delete(`/api/class-reports/${you.reportId}`));
  assert.equal(later(srv), 1, 'ya no la usa nadie');
  assert.equal((await fetch(srv.url + src)).status, 404);
});

test('copia de seguridad con fotos, exportar los datos y borrar la cuenta', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const { ref, src } = await uploadOk(profe, JPEG);
  const pack = await packOfPhoto(profe, ref);
  await sendHomework(srv, profe, group, { packIds: [`custom:${pack.id}`], count: 5 });

  const { file } = await backupDatabase({ dataDir: srv.config.DATA_DIR, outDir: join(srv.root, 'copias'), keep: 0 });
  const copy = new Database(file, { readonly: true });
  const stored = 'SELECT data FROM custom_images';
  assert.ok(copy.prepare(stored).get().data.equals(srv.db.prepare(stored).get().data));
  copy.close();

  const { adultToken } = await ok(profe.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }));
  const adult = { headers: { 'x-adult-token': adultToken } };
  const { tables } = (await profe.client.get('/api/adults/export', adult)).body;
  assert.deepEqual(tables.custom_images.map((row) => [row.url, row.type, row.w, 'data' in row]), [[src, 'image/jpeg', 48, false]]);
  await ok(profe.client.post('/api/adults/delete-account', { password: TEST_PASSWORD }, adult));
  assert.equal(photos(srv), 0);
  assert.equal((await fetch(srv.url + src)).status, 404);
});

test('el profe borra su cuenta con todo en marcha: la partida y la clase de otros siguen, sin sus fotos', async (t) => {
  const srv = await startImageServer(t, { start: startOnlineServer, timings: { secondMs: 1000 } });
  const [author, host] = [await srv.player({ teacher: true }), await srv.player({ teacher: true })];
  const { ref, src } = await uploadOk(author, JPEG);
  const pack = await packOfPhoto(author, ref);
  // En la tienda la puede usar cualquier profe (aquí, sin las preguntas de más que pide encenderla).
  srv.db.prepare('UPDATE custom_packs SET store_on = 1, store_since = 1 WHERE id = ?').run(pack.id);
  const packIds = [`custom:${pack.id}`];
  const { question } = await startGame(host.client, { mode: 'classic', packIds, difficulty: 1 });
  assert.equal(question.image.src, src);
  host.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 30, packIds, pace: 'manual' } });
  const { room } = await waitRoom(host.ws, (r) => r.phase === 'lobby');
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code: room.code, name: 'Leo' });
  await waitRoom(host.ws, (r) => r.players.length === 1);
  host.ws.send({ t: 'room_start' });
  await waitRoom(guest.ws, (r) => r.phase === 'question');

  // Una foto que estaba subiendo cuando se borra la cuenta no se guarda.
  const late = rawRequest(srv, author, [`Content-Length: ${JPEG.length}`, 'Connection: close'], (socket) => {
    socket.write(JPEG.subarray(0, 100));
    setTimeout(() => { srv.services.accountData.deleteUser(author.id); socket.write(JPEG.subarray(100)); }, 60);
  });
  assert.match(await late, /^HTTP\/1\.1 403 /);
  assert.equal(photos(srv), 0);

  const gone = { src: null, alt: 'Imagen de la pregunta', w: null, h: null };
  let body = await ok(host.client.get('/api/games/current'));
  assert.deepEqual([body.question.id, body.question.image], [question.id, gone]);
  while (body.question) body = await ok(sendAnswer(host.client, body.question, true, { advance: true }));
  assert.equal(body.summary.answers.length, 5);
  guest.ws.send({ t: 'answer', index: 0, answer: 0 });
  await waitRoom(guest.ws, (r) => r.phase === 'reveal');
  host.ws.send({ t: 'host_next' });
  host.ws.send({ t: 'host_next' });
  const next = await waitRoom(guest.ws, (r) => r.phase === 'question' && r.round.index === 1);
  assert.deepEqual(next.room.round.question.image, gone);
  host.ws.send({ t: 'host_end' });
  const { you } = await waitRoom(host.ws, (r) => r.phase === 'finished');
  assert.deepEqual((await ok(host.client.get(`/api/class-reports/${you.reportId}`))).report.questions[0].image, gone);
});
