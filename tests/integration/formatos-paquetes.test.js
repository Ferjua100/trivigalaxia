// Paquetes de profe con preguntas de unir, ordenar y escribir (docs/FORMATOS.md §5): editor, fotos, partidas en marcha,
// tienda, deberes, importar y exportar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { backupDatabase } from '../../tools/backup-db.mjs';
import { answerText, isNewFormat } from '../../shared/formats.js';
import { TEST_ADULT_PASSWORD } from '../helpers.js';
import { refOfSrc } from '../fixtures/packs.js';
import { JPEG, WEBP } from '../fixtures/photos.js';
import { dayIn, newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { assertNoRefs, startImageServer, uploadOk } from '../imagenes-kit.js';
import { buyPack, setStore, withCoins } from '../paquetes-kit.js';
import { formatsQuery, startOnlineServer, waitPhase, waitRoom } from '../rt-kit.js';
import { fails, ok, startGame } from '../solo-kit.js';

const NEW = { formats: 1 };
const match = (n = 1, change = {}) => ({ d: 1, t: 'match', q: `Une las parejas del número ${n}`, l: [`Izq a${n}`, `Izq b${n}`, `Izq c${n}`], r: [`Der a${n}`, `Der b${n}`, `Der c${n}`], x: '', ...change });
const order = (n = 1, change = {}) => ({ d: 1, t: 'order', q: `Ordena la lista número ${n}`, o: [`Uno ${n}`, `Dos ${n}`, `Tres ${n}`, `Cuatro ${n}`], x: '', ...change });
const write = (n = 1, change = {}) => ({ d: 1, t: 'write', q: `¿Cuánto es ${n} más ${n}?`, kind: 'number', a: String(2 * n), x: '', ...change });
/** `count` preguntas de los tres tipos, alternados. */
const mixture = (count) => Array.from({ length: count }, (_, i) => [match, order, write][i % 3](i + 1));

async function packOf(teacher, questions, name = 'Formatos') {
  const { pack } = await ok(teacher.client.post('/api/custom-packs', { name }));
  if (questions.length) await ok(teacher.client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: questions }));
  return pack;
}
const questionsOf = async (teacher, pack) => (await ok(teacher.client.get(`/api/custom-packs/${pack.id}`))).pack.questions;
const idOf = (question) => Number(question.id.split(':')[2]);
const later = (srv) => { srv.db.prepare('UPDATE custom_images SET created_at = 0').run(); return srv.services.images.cleanup(); };

/** La respuesta buena de una pregunta pública, sabiendo cómo la escribió el profe (las tarjetas se buscan por su texto). */
function rightFor(question, source) {
  if (question.t === 'match') return question.left.map((card) => question.right.findIndex((other) => other.text === source.r[source.l.indexOf(card.text)]));
  if (question.t === 'order') return source.o.map((text) => question.items.findIndex((card) => card.text === text));
  return source.a;
}
const send = (who, question, answer) => ok(who.client.post('/api/games/current/answer', { seq: question.seq, answer, advance: true }));

/** Juega hasta el final acertándolo todo con las preguntas tal como eran al empezar. */
async function winWith(who, body, sources) {
  const seen = [];
  while (body.question) {
    const { question } = body;
    assertNoRefs(question);
    const source = sources.find((q) => q.q === question.q);
    assert.ok(source, `«${question.q}» no estaba`);
    seen.push(question);
    body = await send(who, question, rightFor(question, source));
    assert.equal(body.result.correct, true, `${question.t}: ${JSON.stringify(body.result)}`);
  }
  return { end: body, seen };
}

test('editor: alta, cambio de tipo, repetidas, errores en su campo y copia', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const pack = await packOf(profe, []);
  const url = `/api/custom-packs/${pack.id}/questions`;
  const add = async (question) => (await ok(profe.client.post(url, question))).question;

  const pairs = await add(match(1, { li: ['figura:1', 'figura:2', 'figura:3'], l: undefined }));
  assert.deepEqual([pairs.l, pairs.r, pairs.li, pairs.o, pairs.a, pairs.optionImages], [['Figura 1', 'Figura 2', 'Figura 3'], match().r, ['figura:1', 'figura:2', 'figura:3'], null, null, null]);
  assert.ok(pairs.left.every(({ text, image }, i) => text === pairs.l[i] && /^\/img\/q\//.test(image.src)) && pairs.right.every((card) => card.image === null));
  const sorted = await add(order(1, { ends: ['Primero', 'Último'], img: 'figura:9', alt: 'Una lista' }));
  assert.deepEqual([sorted.o, sorted.ends, sorted.items.map((card) => card.text), sorted.image.alt], [order().o, ['Primero', 'Último'], order().o, 'Una lista']);
  const written = await add(write(4, { unit: 'cm', ok: ['8,0'] }));
  assert.deepEqual([written.a, written.kind, written.unit, written.ok, written.o], ['8', 'number', 'cm', ['8,0'], null]);

  // «Ordena de menor a mayor» vale con otras tarjetas; con las mismas (o las parejas en otro orden), no.
  await add(order(1, { o: ['3', '4', '5'] }));
  await fails(profe.client.post(url, order(1, { o: ['3', '4', '5'], ends: ['Menor', 'Mayor'] })), 409, 'conflict');
  await add(match(2));
  await fails(profe.client.post(url, match(2, { l: match(2).l.toReversed(), r: match(2).r.toReversed() })), 409, 'conflict');
  await add({ d: 1, t: 'multiple', q: write(4).q, o: ['8', '9', '7', '6'], a: 0 });

  const { details } = await fails(profe.client.post(url, match(3, { r: ['a', 'A', 'idiota'] })), 400, 'validation');
  assert.deepEqual([details.field, details.errors.map((e) => e.field)], ['r[1]', ['r[1]', 'r[2]']]);
  assert.equal((await fails(profe.client.post(url, match(3, { li: ['figura:1', 'figura:999', 'figura:3'] })), 400, 'validation')).details.field, 'li[1]');
  assert.equal((await fails(profe.client.post(url, match(3, { t: { toString: 1 } })), 400, 'validation')).details.field, 't');

  // Cambiar de tipo no deja restos del anterior.
  const { question: now } = await ok(profe.client.put(`${url}/${pairs.id}`, write(5)));
  assert.deepEqual([now.id, now.t, now.a, now.l, now.li, now.left, now.position], [pairs.id, 'write', '10', undefined, undefined, undefined, 1]);
  const { question: back } = await ok(profe.client.put(`${url}/${written.id}`, { d: 1, t: 'truefalse', q: 'Es verdad.', a: false }));
  assert.deepEqual([back.a, back.o, back.kind, back.unit, back.ok], [false, null, undefined, undefined, undefined]);
  assert.equal(srv.db.prepare('SELECT extra FROM custom_questions WHERE id = ?').pluck().get(written.id), null);

  const { pack: twin } = await ok(profe.client.post(`/api/custom-packs/${pack.id}/duplicate`));
  const content = (list) => list.map(({ id, ...question }) => question);
  assert.deepEqual(content(await questionsOf(profe, twin)), content(await questionsOf(profe, pack)));
});

test('se juegan enteras, y editar o borrar el paquete a mitad no cambia la partida en marcha', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const other = await newTeacher(srv);
  const sources = mixture(10);
  const pack = await packOf(profe, sources);
  await setStore(profe, pack, { on: true, price: 0 });
  const packIds = [`custom:${pack.id}`];
  await fails(other.client.post('/api/games', { mode: 'classic', packIds, difficulty: 1 }), 409, 'client_outdated');

  const first = await startGame(profe.client, { mode: 'classic', packIds, difficulty: 1, ...NEW });
  const second = await startGame(other.client, { mode: 'classic', packIds, difficulty: 1, ...NEW });
  for (const [i, question] of (await questionsOf(profe, pack)).entries()) {
    await ok(profe.client.put(`/api/custom-packs/${pack.id}/questions/${question.id}`, { d: 1, t: 'truefalse', q: `Cambiada ${i}.`, a: true }));
  }
  const { seen, end } = await winWith(profe, first, sources);
  assert.deepEqual([seen.length, new Set(seen.map((q) => q.t)).size, end.summary.correct], [10, 3, 10]);
  const summary = (await ok(profe.client.get('/api/games/last'))).result.summary;
  for (const [i, answer] of summary.answers.entries()) {
    const source = sources.find((q) => q.q === seen[i].q);
    const expected = { match: () => source.l.map((text, n) => `${text} → ${source.r[n]}`).sort(), order: () => [source.o.join(' → ')], write: () => [source.a] }[source.t]();
    assert.deepEqual(answerText(answer, answer.correctAnswer).split(' · ').sort(), expected);
  }
  assert.match((await startGame(profe.client, { mode: 'classic', packIds, difficulty: 1, ...NEW })).question.q, /^Cambiada/);

  await ok(profe.client.delete(`/api/custom-packs/${pack.id}`));
  assert.equal((await winWith(other, second, sources)).seen.length, 10);
});

test('fallar una de ordenar: al Repaso, y si se cambia, sale la de ahora', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const pack = await packOf(profe, mixture(6).map((_, i) => order(i + 1)));
  const { question } = await startGame(profe.client, { mode: 'classic', packIds: [`custom:${pack.id}`], difficulty: 1, ...NEW });
  await send(profe, question, null);
  await ok(profe.client.post('/api/games/current/abandon'));
  await ok(profe.client.put(`/api/custom-packs/${pack.id}/questions/${idOf(question)}`, write(50)));
  const review = await startGame(profe.client, { mode: 'review', ...NEW });
  assert.deepEqual([review.question.id, review.question.t], [question.id, 'write']);
  assert.equal((await send(profe, review.question, ' 100 ')).result.correct, true);
});

test('fotos en las tarjetas: no se borran mientras se usen, y sin ellas se juega con el texto', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const [a, b] = [(await uploadOk(profe, JPEG)).ref, (await uploadOk(profe, WEBP, 'image/webp')).ref];
  const [c, loose] = [(await uploadOk(profe, JPEG)).ref, (await uploadOk(profe, WEBP, 'image/webp')).ref];
  const pack = await packOf(profe, [
    match(1, { li: [a, 'figura:1', 'figura:2'] }), match(2, { ri: ['figura:1', b, 'figura:2'] }), order(3, { oi: [c, 'figura:4', 'figura:5', 'figura:6'] }), write(4), write(5),
  ]);
  const count = () => srv.db.prepare('SELECT COUNT(*) FROM custom_images').pluck().get();
  assert.deepEqual([later(srv), count()], [1, 3], 'solo la suelta');
  assert.equal((await fetch(`${srv.url}/img/foto/${loose.slice(5)}`)).status, 404);

  // Copia de seguridad y datos del profe.
  const { file } = await backupDatabase({ dataDir: srv.config.DATA_DIR, outDir: join(srv.root, 'copias'), keep: 0 });
  const copy = new Database(file, { readonly: true });
  const all = 'SELECT * FROM custom_questions ORDER BY id';
  assert.deepEqual(copy.prepare(all).all(), srv.db.prepare(all).all());
  copy.close();
  const { adultToken } = await ok(profe.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }));
  const { tables } = (await profe.client.get('/api/adults/export', { headers: { 'x-adult-token': adultToken } })).body;
  assert.deepEqual([tables.custom_questions[0].extra.li, tables.custom_questions[3].a], [[a, 'figura:1', 'figura:2'], '"8"']);

  // La partida en marcha guarda las suyas aunque se borre el paquete.
  await startGame(profe.client, { mode: 'classic', packIds: [`custom:${pack.id}`], difficulty: 1, ...NEW });
  await ok(profe.client.delete(`/api/custom-packs/${pack.id}`));
  assert.equal(later(srv), 0);
  // Y si la foto ya no está, queda el texto.
  srv.db.prepare('DELETE FROM custom_images').run();
  let body = await ok(profe.client.get('/api/games/current?formats=1')); // la servida antes de borrarlas aún las llevaba
  while (body.question && !(body.question.t === 'match' && body.question.q.endsWith('1'))) body = await send(profe, body.question, null);
  const { left } = body.question;
  assert.deepEqual(left.find((card) => card.text === 'Izq a1').image, { src: null, w: null, h: null });
  assert.equal((await send(profe, body.question, rightFor(body.question, match(1)))).result.correct, true);
});

test('fotos sin texto al unir y al ordenar: el nombre no dice el orden en que las puso el profe', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const refs = [(await uploadOk(profe, JPEG)).ref, (await uploadOk(profe, WEBP, 'image/webp')).ref, (await uploadOk(profe, JPEG)).ref];
  const pack = await packOf(profe, [...Array(3).keys()].map((n) => match(n, { l: null, li: refs })).concat([...Array(3).keys()].map((n) => order(n, { o: ['', '', ''], oi: refs }))));
  let body = await startGame(profe.client, { mode: 'classic', packIds: [`custom:${pack.id}`], difficulty: 1, ...NEW });
  while (body.question) {
    const cards = body.question.left ?? body.question.items;
    assert.deepEqual(cards.map((card) => card.text), ['Foto 1', 'Foto 2', 'Foto 3']);
    const places = cards.map((card) => refs.indexOf(`foto:${card.image.src.split('/').pop()}`));
    const answer = body.question.t === 'order' ? [0, 1, 2].map((i) => places.indexOf(i)) : places.map((i) => body.question.right.findIndex((card) => card.text.startsWith(`Der ${'abc'[i]}`)));
    body = await send(profe, body.question, answer);
    assert.equal(body.result.correct, true);
  }
});

/** Tres de unir y tres de ordenar con dibujos del juego sin texto, donde el nombre del dibujo («Figura 7») da la respuesta. */
const TELLING = [7, 8, 9].map((n) => match(n, { l: null, li: ['figura:1', 'figura:2', 'figura:3'], r: ['El 1', 'El 2', 'El 3'] }))
  .concat([7, 8, 9].map((n) => order(n, { q: `Ordena del 4 al 6, vuelta ${n}`, o: ['', '', ''], oi: ['figura:4', 'figura:5', 'figura:6'] })));

test('dibujos sin texto cuyo nombre da la respuesta: no se dice hasta corregir', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const pack = await packOf(profe, [...TELLING, match(1, { l: null, li: ['figura:1', 'figura:2', 'figura:3'] })]);
  let body = await startGame(profe.client, { mode: 'classic', packIds: [`custom:${pack.id}`], difficulty: 1, ...NEW });
  while (body.question) {
    const { question } = body, cards = question.left ?? question.items;
    const real = cards.map((card) => `Figura ${Number(refOfSrc(card.image.src).split(':')[1])}`);
    const given = cards.map((card) => card.text);
    if (question.q === match(1).q) assert.deepEqual(given, real, 'si el nombre no dice nada, se queda');
    else assert.deepEqual(given, cards.map((_, i) => `Dibujo ${i + 1}`));
    const answer = question.t === 'order' ? real.map((_, i) => real.indexOf(`Figura ${i + 4}`)) : real.map((name) => question.right.findIndex((card) => card.text === `El ${name.at(-1)}` || card.text === `Der ${' abc'[name.at(-1)]}1`));
    const { result, ...next } = await ok(profe.client.post('/api/games/current/answer', { seq: question.seq, answer, advance: true }));
    assert.equal(result.correct, true);
    if (question.q === match(1).q) assert.equal(result.texts, undefined);
    else if (question.t === 'match') assert.deepEqual(result.texts, { left: real, right: question.right.map((card) => card.text) });
    else assert.deepEqual(result.texts, real);
    body = next;
  }
  const stored = body.summary.answers.flatMap((a) => a.left ?? a.items).map((card) => card.text);
  assert.ok(stored.length === 21 && stored.every((name) => name.startsWith('Figura ')), 'en el resumen, los de verdad');
  const telling = { t: 'order', q: 'Empieza por la figura 4', o: ['Figura 4', 'Figura 5', 'Figura 6'], oi: ['figura:4', 'figura:5', 'figura:6'] };
  assert.deepEqual(['custom:1:1', 'alfa-1-211'].map((id) => srv.services.images.tellsAnswer({ ...telling, id })), [true, false], 'en las del juego manda quien las escribió');
});

test('lo mismo en modo clase: los nombres llegan con la corrección', async (t) => {
  const srv = await startImageServer(t, { start: startOnlineServer });
  const profe = await newTeacher(srv);
  const pack = await packOf(profe, TELLING);
  profe.ws = await srv.connectWs({ client: profe.client, query: formatsQuery(true) });
  profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 30, packIds: [`custom:${pack.id}`] } });
  const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby');
  const { ws: pupil } = await srv.guest(true, { formats: true });
  pupil.send({ t: 'room_join', code, name: 'Lucía' });
  await waitRoom(pupil, (room) => room.code === code);
  profe.ws.send({ t: 'room_start' });
  for (let index = 0; index < 5; index++) {
    const { room } = await waitPhase(pupil, 'question', index);
    assert.doesNotMatch(JSON.stringify(room), /Figura/);
    pupil.send({ t: 'answer', index, answer: null });
    profe.ws.send({ t: 'host_next' });
    const { room: { round } } = await waitPhase(pupil, 'reveal', index);
    const texts = round.reveal.texts.left ?? round.reveal.texts;
    assert.deepEqual(texts, (round.question.left ?? round.question.items).map((card) => `Figura ${Number(refOfSrc(card.image.src).split(':')[1])}`));
    profe.ws.send({ t: 'host_next' });
  }
  const final = await waitPhase(profe.ws, 'finished');
  const { report } = await ok(profe.client.get(`/api/class-reports/${final.you.reportId}`));
  assert.match(JSON.stringify(report.questions), /Figura 1|Figura 4/);
});

test('exportar e importar: JSON y CSV con todo, las fotos no viajan y se avisa', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const other = await newTeacher(srv);
  const { ref } = await uploadOk(profe, JPEG);
  const pack = await packOf(profe, [
    match(1, { li: ['figura:1', 'figura:2', 'figura:3'], ri: [ref, 'figura:5', 'figura:6'] }), match(2), order(3, { ends: ['Antes', 'Después'] }), order(4, { oi: ['figura:1', 'figura:2', 'figura:3', 'figura:4'] }),
    write(5, { unit: 'cm' }), write(6, { kind: 'text', q: 'Escribe «casa» en inglés', a: 'house', ok: ['a home', 'home'] }), { d: 2, t: 'truefalse', q: 'Es verdad.', a: true, x: '' },
  ]);
  const file = await profe.client.get(`/api/custom-packs/${pack.id}/export`);
  assert.equal(file.headers.get('x-images-lost'), '1');
  assert.deepEqual(file.body.questions[0], match(1, { li: ['figura:1', 'figura:2', 'figura:3'] }));
  assert.deepEqual(file.body.questions[5], { d: 1, t: 'write', q: 'Escribe «casa» en inglés', kind: 'text', a: 'house', ok: ['a home', 'home'], x: '' });
  const { pack: copy, imported } = await ok(other.client.post('/api/custom-packs/import', { format: 'json', data: file.body }));
  assert.equal(imported, 7);
  assert.deepEqual((await other.client.get(`/api/custom-packs/${copy.id}/export`)).body.questions, file.body.questions);

  const csv = await profe.client.get(`/api/custom-packs/${pack.id}/export?format=csv`);
  assert.equal(csv.headers.get('x-images-lost'), '2');
  assert.doesNotMatch(csv.text, /figura:|foto:/);
  const { pack: fromCsv } = await ok(other.client.post('/api/custom-packs/import', { format: 'csv', data: csv.text, name: 'Del CSV' }));
  const noPictures = (await profe.client.get(`/api/custom-packs/${pack.id}/export`)).body.questions.map(({ li, ri, oi, ...question }) => question);
  assert.deepEqual((await other.client.get(`/api/custom-packs/${fromCsv.id}/export`)).body.questions, noPictures);

  // El archivo tal cual, con una fila mal: se dice cuál y se importan las demás si se pide.
  const text = 'dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion\n1;unir;Une bien;a=b;c=d;e=f;;;\n1;unir;Une mal;a=b;c;e=f;;;\n1;escribir;Escribe idiota;;;;;idiota;';
  const raw = (query) => other.client.post(`/api/custom-packs/${fromCsv.id}/import?format=csv&${query}`, text, { headers: { 'content-type': 'text/csv' } });
  const { details } = await fails(raw(''), 400, 'validation');
  assert.deepEqual([details.valid, details.errors.map((e) => [e.row, e.field])], [1, [[3, undefined], [4, 'q'], [4, 'a']]]);
  assert.deepEqual((await ok(raw('onlyValid=1'))).imported, 1);
  assert.deepEqual((await ok(profe.client.get('/api/custom-packs'))).csvExtraColumns, ['opcion5', 'opcion6', 'opcion7', 'opcion8', 'unidad', 'principio', 'final', 'mapa', 'zona', 'chincheta', 'mira', 'hora', 'reloj', 'salto', 'empieza', 'pasan', 'precio', 'entrega', 'monedero', 'forma']);
});

test('tienda: 10 preguntas del tipo que sean, no baja de ahí, y el alumno lo compra y lo juega', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const pack = await packOf(profe, mixture(9));
  assert.equal((await fails(profe.client.put(`/api/custom-packs/${pack.id}/store`, { on: true }), 409, 'not_enough_questions')).details.missing, 1);
  await ok(profe.client.post(`/api/custom-packs/${pack.id}/questions`, write(99)));
  await setStore(profe, pack, { on: true, price: 50 });
  const [question] = await questionsOf(profe, pack);
  await fails(profe.client.delete(`/api/custom-packs/${pack.id}/questions/${question.id}`), 409, 'conflict');
  const nina = withCoins(srv, await srv.registerUser());
  await ok(buyPack(nina, pack));
  assert.equal((await winWith(nina, await startGame(nina.client, { mode: 'classic', packIds: [`custom:${pack.id}`], difficulty: 1, ...NEW }), [...mixture(9), write(99)])).seen.length, 10);
  assert.equal((await fails(nina.client.post('/api/games', { mode: 'timeattack', packIds: [`custom:${pack.id}`], difficulty: 1, ...NEW }), 409, 'conflict')).details.reason, 'no_questions');
});

test('deberes con un paquete propio: se mandan con dibujos y siguen iguales al cambiar o borrar el paquete', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const ana = await newStudent(srv, group);
  const { ref, src } = await uploadOk(profe, JPEG);
  const sources = [match(1, { li: [ref, 'figura:1', 'figura:2'] }), order(2), write(3), match(4), order(5)];
  const pack = await packOf(profe, sources);
  const body = { packIds: [`custom:${pack.id}`], difficulty: 1, ...NEW };
  const { questions } = await ok(profe.client.post('/api/groups/homework/preview', { ...body, count: 5 }));
  assert.ok(questions.length === 5 && questions.every((q) => isNewFormat(q.t)));
  assert.equal(questions.find((q) => q.q === sources[0].q).left[0].image.src, src);
  const { homework: [homework] } = await ok(profe.client.post('/api/groups/homework', {
    ...body, groupIds: [group.id], title: 'Tarea', questionIds: questions.map((q) => q.id), dueDay: dayIn(srv, 3),
  }));
  await ok(profe.client.delete(`/api/custom-packs/${pack.id}`));
  assert.equal(later(srv), 0, 'los deberes usan la foto');
  const { seen } = await winWith(ana, await ok(ana.client.post('/api/games', { mode: 'homework', homeworkId: homework.id, ...NEW })), sources);
  assert.equal(seen.length, 5);
});

test('modo clase con un paquete de profe: los tres formatos con sus fotos, y salen en el informe', async (t) => {
  const srv = await startImageServer(t, { start: startOnlineServer });
  const profe = await newTeacher(srv);
  const photo = (await uploadOk(profe, JPEG)).ref;
  const sources = [match(1, { li: [photo, 'figura:1', 'figura:2'] }), order(2, { ends: ['Primero', 'Último'] }), write(3, { unit: 'cm' }), write(4, { kind: 'text', a: 'ocho', ok: ['un ocho'] }), match(5)];
  const pack = await packOf(profe, sources);
  profe.ws = await srv.connectWs({ client: profe.client, query: formatsQuery(true) });
  profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 30, packIds: [`custom:${pack.id}`] } });
  const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby');
  const { ws: pupil } = await srv.guest(true, { formats: true });
  pupil.send({ t: 'room_join', code, name: 'Lucía' });
  await waitRoom(pupil, (room) => room.code === code);
  profe.ws.send({ t: 'room_start' });
  const types = [];
  for (let index = 0; index < 5; index++) {
    const { room: { round: { question } } } = await waitPhase(pupil, 'question', index);
    assertNoRefs(question);
    types.push(question.t);
    const source = sources.find((q) => q.q === question.q);
    if (source === sources[0]) assert.match(question.left.find((card) => card.text === 'Izq a1').image.src, /^\/img\/foto\//);
    if (source === sources[2]) assert.equal(question.unit, 'cm');
    pupil.send({ t: 'answer', index, answer: rightFor(question, source) });
    const { room } = await waitPhase(pupil, 'reveal', index);
    assert.deepEqual([room.round.reveal.results[0].correct, room.round.reveal.results[0].share], [true, 1], source.q);
    profe.ws.send({ t: 'host_next' });
  }
  assert.deepEqual(types.sort(), ['match', 'match', 'order', 'write', 'write']);
  const final = await waitPhase(profe.ws, 'finished');
  const { report } = await ok(profe.client.get(`/api/class-reports/${final.you.reportId}`));
  assert.equal(report.questions.length, 5);
  assert.ok(report.questions.every((q) => q.packId === `custom:${pack.id}`));
});
