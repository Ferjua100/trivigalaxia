// Sonidos en los paquetes de profe, deberes y seguimiento (docs/SONIDO.md §3 y §5): subir, servir, topes, editor, exportar e
// importar, cuándo se borra uno, copia de seguridad, y qué pasa al apagarlos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { backupDatabase } from '../../tools/backup-db.mjs';
import { LEAD_EXTRA_MS } from '../../shared/sounds.js';
import { TEST_SOUNDS } from '../fixtures/packs.js';
import { TEST_ADULT_PASSWORD, TEST_PASSWORD } from '../helpers.js';
import { startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';
import { abandon, dayIn, mine, newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { NOW, assertNoSound, assertSound, setSounds, startSoundServer, upload, uploadOk, wav } from '../sonidos-kit.js';
import { fails, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const MB = 1024 * 1024;
const heardQuestion = (snd, n = 1, say = 'Un gallo que canta') => ({ d: 1, t: 'multiple', q: `¿Qué se oye en el número ${n}?`, o: ['Correcta', 'Mal a', 'Mal b', 'Mal c'], a: 0, x: 'Es un gallo.', snd, say });
const plainQuestion = (n) => ({ d: 1, t: 'multiple', q: `¿Pregunta sin sonido número ${n}?`, o: ['Correcta', 'Mal a', 'Mal b', 'Mal c'], a: 0 });
async function packOf(teacher, questions, name = 'Con sonidos') {
  const { pack } = await ok(teacher.client.post('/api/custom-packs', { name }));
  for (const q of questions) await ok(teacher.client.post(`/api/custom-packs/${pack.id}/questions`, q));
  return { ...pack, packId: `custom:${pack.id}` };
}
const packOfSound = (teacher, ref, count = 5) => packOf(teacher, Array.from({ length: count }, (_, i) => heardQuestion(ref, i + 1)));
const current = (who) => who.client.get('/api/games/current?formats=1&sounds=1');
const stored = (srv) => srv.db.prepare('SELECT COUNT(*) AS n FROM custom_sounds').get().n;
/** Los sonidos llevan días subidos y se hace la limpieza. */
const later = (srv) => { srv.db.prepare('UPDATE custom_sounds SET created_at = 0').run(); return srv.services.sounds.cleanup(); };

function rawRequest(srv, who, headers, write = () => {}) {
  return new Promise((resolve) => {
    const socket = connect(srv.port, '127.0.0.1');
    let text = '';
    socket.on('data', (chunk) => { text += chunk; if (!/connection: close/i.test(text)) socket.end(); });
    socket.on('error', () => {});
    socket.on('close', () => resolve(text));
    socket.write([`POST /api/custom-sounds HTTP/1.1`, `Host: 127.0.0.1:${srv.port}`, `Cookie: ${who.client.cookieHeader()}`, 'Content-Type: audio/wav', ...headers, '', ''].join('\r\n'));
    write(socket);
  });
}

test('subir y servir: solo profes, limpio, por trozos y sin que se pueda ejecutar', async (t) => {
  const srv = await startSoundServer(t);
  const profe = await newTeacher(srv);
  const nina = await srv.registerUser();
  assert.equal((await upload({ client: srv.client() }, wav())).status, 401);
  await fails(upload(nina, wav()), 403, 'teacher_required');
  const clean = wav(1500);
  const extra = Buffer.from('LIST\x0a\0\0\0INFOSECRET', 'latin1');
  const dirty = Buffer.concat([clean, extra]);
  dirty.writeUInt32LE(dirty.length - 8, 4);
  for (const type of ['audio/wav', 'audio/x-wav', 'audio/wave']) {
    const sound = await uploadOk(profe, dirty, type);
    assert.deepEqual(Object.keys(sound), ['ref', 'src', 'ms']);
    assert.match(sound.ref, /^audio:[0-9a-f]{32}$/);
    assert.deepEqual([sound.src, sound.ms], [`/snd/audio/${sound.ref.slice(6)}`, 1500]);
  }
  const { src } = await uploadOk(profe, dirty);
  const get = async (headers = {}) => { const res = await fetch(srv.url + src, { headers }); return { status: res.status, header: (name) => res.headers.get(name), body: Buffer.from(await res.arrayBuffer()) }; };
  const full = await get(); // sin sesión, como un invitado
  assert.deepEqual([full.status, full.header('content-type'), full.header('x-content-type-options'), full.header('accept-ranges'), full.header('content-security-policy')], [200, 'audio/wav', 'nosniff', 'bytes', "default-src 'none'; sandbox"]);
  assert.match(full.header('cache-control'), /^private, max-age=\d{6,}/);
  assert.ok(full.body.equals(clean), 'sin lo que venía pegado');
  // Safari pide los sonidos por trozos.
  const cases = { 'bytes=0-1': [0, 2], 'bytes=100-': [100, clean.length], 'bytes=-10': [clean.length - 10, clean.length], [`bytes=0-${clean.length * 2}`]: [0, clean.length] };
  for (const [range, [from, to]] of Object.entries(cases)) {
    const part = await get({ range });
    assert.deepEqual([part.status, part.header('content-range'), part.body.equals(clean.subarray(from, to))], [206, `bytes ${from}-${to - 1}/${clean.length}`, true], range);
    assert.equal(part.header('etag'), full.header('etag'));
  }
  assert.deepEqual([(await get({ range: `bytes=${clean.length}-` })).status, (await get({ range: 'bytes=9-3' })).status !== 500, (await get({ range: 'nada' })).status], [416, true, 200]);
  for (const id of ['nada', 'a'.repeat(32), '%27%20OR%201=1', '..%2f..%2fpackage.json']) assert.equal((await srv.client().get(`/snd/audio/${id}`)).status, 404, id);

  const reason = async (body, type) => (await fails(upload(profe, body, type), 400, 'validation')).details.reason;
  assert.equal(await reason(clean, 'audio/mpeg'), 'sound_format');
  assert.equal(await reason(Buffer.from('ID3 un mp3'), 'audio/wav'), 'sound_format');
  assert.equal(await reason(clean.subarray(0, 300)), 'sound_broken');
  assert.equal(await reason(wav(12_100)), 'sound_length');
  assert.equal(await reason(wav(1000, 0)), 'sound_silent');
  assert.equal(stored(srv), 4);
});

test('cuerpos enormes, sin fin o cortados; topes por profe, en total y de frecuencia', async (t) => {
  const srv = await startSoundServer(t, { rateLimits: true });
  const profe = await newTeacher(srv);
  const other = await newTeacher(srv);
  assert.match((await fails(upload(profe, Buffer.concat([wav(12_000), Buffer.alloc(8000)])), 413, 'payload_too_large')).message, /12 segundos/);
  assert.match(await rawRequest(srv, profe, [`Content-Length: ${1024 * MB}`]), /^HTTP\/1\.1 413 [\s\S]*payload_too_large/);
  const endless = await rawRequest(srv, profe, ['Transfer-Encoding: chunked'], (socket) => {
    const chunk = Buffer.concat([Buffer.from('10000\r\n'), Buffer.alloc(0x10000), Buffer.from('\r\n')]);
    const timer = setInterval(() => (socket.writable ? socket.write(chunk) : clearInterval(timer)), 1);
    socket.on('close', () => clearInterval(timer));
  });
  assert.match(endless, /^HTTP\/1\.1 413 /);
  await rawRequest(srv, profe, ['Content-Length: 5000'], (socket) => { socket.write(wav().subarray(0, 900)); setTimeout(() => socket.destroy(), 30); });
  assert.equal(stored(srv), 0);

  const { ref } = await uploadOk(profe);
  await packOfSound(profe, ref);
  const setBytes = (bytes) => srv.db.prepare('UPDATE custom_sounds SET bytes = ?').run(bytes);
  setBytes(40 * MB);
  const full = await fails(upload(profe, wav()), 409, 'conflict');
  assert.equal(full.details.reason, 'sound_quota');
  assert.match(full.message, /40 MB/);
  setBytes(250 * MB);
  assert.equal((await fails(upload(other, wav()), 409, 'conflict')).details.reason, 'sound_quota_total');
  srv.db.prepare('DELETE FROM custom_packs').run();
  srv.advanceDays(2);
  await uploadOk(other); // el que ocupaba el sitio ya no se usa: se borra solo
  assert.equal(stored(srv), 1);
  let last;
  for (let i = 0; i < 130 && last?.status !== 429; i++) last = await upload(other, Buffer.from('nada'));
  assert.equal(last.status, 429);
});

test('biblioteca y editor: nombre propuesto, errores en su campo, y la misma pregunta con otro sonido vale', async (t) => {
  const srv = await startSoundServer(t);
  const [profe, other] = [await newTeacher(srv), await newTeacher(srv)];
  const nina = await srv.registerUser();
  const chosen = { ref: 'ruido:2', name: 'El claxon', tags: ['coche'], cat: 'Calle' };
  writeFileSync(join(srv.ctx.config.CONTENT_DIR, 'biblioteca-sonidos.json'), JSON.stringify([chosen, { ref: 'ruido:no-hecho', name: 'Aún no', cat: 'Calle' }]));
  await fails(nina.client.get('/api/custom-sounds/library'), 403, 'teacher_required');
  const { library } = await ok(profe.client.get('/api/custom-sounds/library'));
  assert.equal(library.length, 40);
  assert.deepEqual(library[0], { ...chosen, src: `/snd/q/${TEST_SOUNDS['ruido:2'].f}`, ms: library[0].ms }, 'los elegidos para los profes van primero, con sus palabras de búsqueda');
  const first = library.find((entry) => entry.ref === 'ruido:1');
  assert.deepEqual(first, { ref: 'ruido:1', src: `/snd/q/${TEST_SOUNDS['ruido:1'].f}`, ms: 1000, name: 'Suena el ruido 1', cat: 'Planeta alfa' });
  assert.deepEqual((await ok(profe.client.get('/api/custom-packs'))).options?.sounds?.maxMs ?? srv.services.customPacks.options().sounds.maxMs, 12_000);

  const own = await uploadOk(profe);
  const foreign = await uploadOk(other);
  const pack = await packOf(profe, []);
  const url = `/api/custom-packs/${pack.id}/questions`;
  const add = async (question) => (await ok(profe.client.post(url, question))).question;
  const named = await add(heardQuestion('ruido:1', 1, ''));
  assert.deepEqual([named.snd, named.say, named.sound], ['ruido:1', 'Suena el ruido 1', { src: first.src, ms: 1000 }]);
  const recorded = await add(heardQuestion(own.ref));
  assert.deepEqual([recorded.snd, recorded.say, recorded.sound], [own.ref, 'Un gallo que canta', { src: own.src, ms: 1000 }]);
  await fails(profe.client.post(url, heardQuestion(own.ref)), 409, 'conflict');
  const dictation = await add({ d: 1, t: 'write', q: 'Escribe la palabra que oyes', kind: 'text', a: 'casa', snd: own.ref, say: 'casa' });
  assert.deepEqual([dictation.snd, dictation.a], [own.ref, 'casa']);
  const none = await add({ ...plainQuestion(1), say: 'esto sobra' });
  assert.deepEqual([none.snd, none.say, none.sound], [null, '', null]);

  const problem = async (change) => { const { details } = await fails(profe.client.post(url, { ...heardQuestion(own.ref, 9), ...change }), 400, 'validation'); return details.field; };
  assert.equal(await problem({ snd: foreign.ref }), 'snd', 'el de otro profe no vale');
  assert.equal(await problem({ snd: 'ruido:99' }), 'snd');
  assert.equal(await problem({ snd: { toString: 1 } }), 'snd');
  assert.equal(await problem({ say: '' }), 'say');
  assert.equal(await problem({ say: 'x'.repeat(161) }), 'say');
  assert.equal(await problem({ say: 'Un gilipollas que canta' }), 'say');

  // Cambiar y quitar el sonido al editar; el recuento va con el paquete.
  const packView = async () => (await ok(profe.client.get(`/api/custom-packs/${pack.id}`))).pack;
  assert.equal((await packView()).soundCount, 3);
  const { question: without } = await ok(profe.client.put(`${url}/${recorded.id}`, { ...heardQuestion(null), say: '' }));
  assert.deepEqual([without.snd, without.say, without.sound], [null, '', null]);
  assert.equal((await packView()).soundCount, 2);
});

test('jugar un paquete de profe: sin tope, sin decir quién lo grabó ni qué suena, y «no puedo oír» sin otras preguntas', async (t) => {
  const srv = await startSoundServer(t);
  const profe = await newTeacher(srv);
  const { ref, src } = await uploadOk(profe, wav(3000));
  const pack = await packOfSound(profe, ref, 10);
  const start = () => startGame(profe.client, { mode: 'classic', packIds: [pack.packId], difficulty: 1, ...NOW });
  const { question } = await start();
  assert.deepEqual(question.sound, { src, ms: 3000 });
  assert.ok(question.leadMs > 3000 + LEAD_EXTRA_MS - 1000);
  assert.doesNotMatch(JSON.stringify(question), /"(snd|say)":|audio:|gallo que canta/);
  const first = await ok(sendAnswer(profe.client, question, true));
  assert.equal(first.result.say, 'Un gallo que canta');
  let next = await ok(profe.client.post('/api/games/current/next'));
  assert.ok(next.question.sound, 'en los paquetes de profe no hay tope');
  const ended = await ok(profe.client.post('/api/games/current/no-sound', { seq: next.question.seq }));
  assert.deepEqual([ended.finished, ended.soundSkipped, ended.summary.correct, ended.summary.answers.length], [true, true, 1, 1], 'sin otra que poner, se acaba con lo hecho');
  assert.equal((await ok(profe.client.get('/api/games/last'))).result.summary.answers[0].sound.src, src);
  // El sonido desaparece a medias (se ha borrado la cuenta de quien lo grabó): la partida no se rompe.
  next = await start();
  srv.db.prepare('DELETE FROM custom_sounds').run();
  const mute = await ok(profe.client.get('/api/games/current?formats=1&sounds=1'));
  assert.deepEqual([mute.question.sound, mute.question.canSkipSound], [{ src: null, ms: 0 }, true]);
});

test('apagar los sonidos: el paquete que se queda corto no se puede usar en ningún sitio y se dice por qué', async (t) => {
  const srv = await startSoundServer(t, { start: startOnlineServer });
  const profe = await srv.player({ teacher: true, formats: true, sounds: 1 });
  const boss = await newTeacher(srv);
  const { ref } = await uploadOk(profe);
  const short = await packOf(profe, [...Array.from({ length: 10 }, (_, i) => heardQuestion(ref, i + 1)), plainQuestion(1)], 'Se queda corto');
  const enough = await packOf(profe, [...Array.from({ length: 5 }, (_, i) => heardQuestion(ref, i + 1)), ...Array.from({ length: 6 }, (_, i) => plainQuestion(i + 1))], 'Le quedan');
  const listed = async () => Object.fromEntries(srv.services.customPacks.listPlayable(profe.id).map((p) => [p.name, p.playable]));
  assert.deepEqual(await listed(), { 'Se queda corto': true, 'Le quedan': true });

  // En la tienda: uno lo compra ahora; quien llegue con los sonidos apagados ni lo ve ni puede pagar por él.
  for (const pack of [short, enough]) await ok(profe.client.put(`/api/custom-packs/${pack.id}/store`, { on: true, price: 100 }));
  const [owner, late] = [await srv.registerUser(), await srv.registerUser()];
  for (const p of [owner, late]) srv.services.wallet.addCoins(p.id, 1000, 'test');
  const before = srv.services.users.getWallet(late.id).coins;
  const buy = (who, pack) => who.client.post('/api/shop/buy', { kind: 'pack', id: pack.packId });
  await ok(buy(owner, short));
  const shown = async (who) => Object.fromEntries((await ok(who.client.get('/api/packs'))).teacherPacks.map((p) => [p.name, [p.owned, p.off]]));

  // La clase que espera con ese paquete se adapta al momento, como con lo demás que se apaga.
  profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10, packIds: [short.packId, 'beta'] } });
  await waitRoom(profe.ws, (r) => r.phase === 'lobby');
  await setSounds(boss, false);
  assert.deepEqual((await waitRoom(profe.ws, (r) => !r.config.packIds.includes(short.packId))).room.config.packIds, ['beta']);

  assert.notEqual((await listed())['Se queda corto'], true);
  assert.deepEqual(await shown(owner), { 'Se queda corto': [true, true], 'Le quedan': [false, false] });
  assert.deepEqual(await shown(late), { 'Le quedan': [false, false] });
  const unpaid = await fails(buy(late, short), 403, 'locked');
  assert.deepEqual([unpaid.details.reason, /tu profe las ha apagado/.test(unpaid.message)], ['sounds_off', true]);
  assert.equal(srv.services.users.getWallet(late.id).coins, before);
  const mineNow = (await ok(profe.client.get(`/api/custom-packs/${short.id}`))).pack;
  assert.deepEqual([mineNow.playable, mineNow.questionCount, mineNow.soundCount], [false, 11, 10]);
  const start = (pack) => profe.client.post('/api/games', { mode: 'classic', packIds: [pack.packId], difficulty: 1, ...NOW });
  const refused = await fails(start(short), 403, 'locked');
  assert.equal(refused.details.reason, 'sounds_off');
  assert.equal(refused.message, 'Casi todas las preguntas de «Se queda corto» llevan sonido, y están apagadas. Enciéndelas en el Panel del profe.');
  const work = await fails(profe.client.post('/api/groups/homework/preview', { packIds: [short.packId], difficulty: 1, count: 5, withSounds: true, ...NOW }), 403, 'locked');
  assert.equal(work.details.reason, 'sounds_off');
  profe.ws.send({ t: 'room_config', config: { packIds: [short.packId] } });
  assert.match((await waitError(profe.ws, 'locked')).message, /están apagadas/);
  // Al que le quedan, se juega con las otras.
  const { question, notice } = await ok(start(enough));
  assert.deepEqual(notice, { code: 'sounds_left_out', message: 'Esta vez solo hay 6 preguntas. Las demás llevan sonido, y tu profe las ha apagado.' });
  const { questions } = await playToEnd(profe.client, question);
  assert.deepEqual([questions.length, questions.some((q) => q.sound)], [6, false]);
  await setSounds(boss, true);
  assert.deepEqual(await listed(), { 'Se queda corto': true, 'Le quedan': true });
  srv.services.users.updateSettings(profe.id, { questionSounds: false });
  assert.match((await ok(start(enough))).notice.message, /apagadas en Ajustes/);
  srv.services.users.updateSettings(profe.id, { questionSounds: true });
  await abandon(profe);
  const back = await ok(start(short));
  assert.deepEqual([back.question !== null, back.notice], [true, undefined]);
  assert.deepEqual((await shown(late))['Se queda corto'], [false, false]);
});

test('deberes: la casilla está apagada de entrada; con ella salen con tope; mandados, se terminan aunque se apaguen', async (t) => {
  const srv = await startSoundServer(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const nina = await newStudent(srv, group);
  const preview = (body) => profe.client.post('/api/groups/homework/preview', { packIds: ['alfa'], difficulty: 1, count: 10, formats: 1, ...body });
  assert.equal((await ok(preview({}))).questions.filter((q) => q.sound).length, 0);
  await fails(preview({ withSounds: 'si' }), 400, 'validation');
  const { questions } = await ok(preview({ withSounds: true }));
  const heard = questions.filter((q) => q.sound);
  assert.equal(heard.length, 2, 'las que caben: 2 de cada 10');
  assert.match(heard[0].say, /^Suena el ruido \d+$/);
  assert.doesNotMatch(JSON.stringify(questions), /ruido:/);
  // Cambiar una con sonido por otra: las demás se quedan.
  const at = questions.indexOf(heard[0]);
  const keepIds = questions.map((q, i) => (i === at ? null : q.id));
  const changed = (await ok(preview({ withSounds: true, keepIds, excludeIds: [heard[0].id] }))).questions;
  assert.deepEqual(changed.map((q) => q.id).filter((_, i) => i !== at), keepIds.filter(Boolean));
  assert.ok(changed.filter((q) => q.sound).length <= 2);
  // Sin la casilla, las de sonido que había se cambian.
  assert.equal((await ok(preview({ keepIds: questions.map((q) => q.id) }))).questions.filter((q) => q.sound).length, 0);

  const send = (list) => profe.client.post('/api/groups/homework', { groupIds: [group.id], title: 'Con oído', packIds: ['alfa'], difficulty: 1, questionIds: list.map((q) => q.id), dueDay: dayIn(srv, 3) });
  const homework = (await ok(send(questions))).homework[0];
  assert.equal(homework.withSounds, true);
  const plain = (await ok(send((await ok(preview({}))).questions))).homework[0];
  assert.equal(plain.withSounds, false);
  assert.deepEqual((await mine(nina)).homework.map((h) => [h.id, h.withSounds]).sort((a, b) => a[0] - b[0]), [[homework.id, true], [plain.id, false]]);

  await setSounds(profe, false);
  const stale = await fails(send(questions), 400, 'validation');
  assert.deepEqual([stale.details.reason, stale.details.ids.length], ['stale_questions', 2]);
  assert.match(stale.message, /se han apagado en el Panel del profe/);
  assert.equal((await ok(preview({ withSounds: true }))).questions.filter((q) => q.sound).length, 0);

  // Los mandados se hacen igual: también quien las tiene apagadas, si su pestaña sabe.
  srv.services.users.updateSettings(nina.id, { questionSounds: false });
  const body = { mode: 'homework', homeworkId: homework.id };
  await fails(nina.client.post('/api/games', { ...body, formats: 1 }), 409, 'client_outdated');
  let game = await startGame(nina.client, { ...body, formats: 1, sounds: 0 });
  let asked = 0;
  while (game.question) {
    assertSound(srv, game.question);
    assertNoSound(game.question);
    if (game.question.sound) {
      asked += 1;
      assert.equal(game.question.canSkipSound, false);
      assert.equal((await fails(nina.client.post('/api/games/current/no-sound', { seq: game.question.seq }), 409, 'conflict')).details.reason, 'not_allowed');
    }
    game = await ok(sendAnswer(nina.client, game.question, !game.question.sound, { advance: true }));
  }
  assert.equal(asked, 2);
  const detail = await ok(profe.client.get(`/api/groups/homework/${homework.id}`));
  assert.doesNotMatch(JSON.stringify(detail), /ruido:/);
  assert.deepEqual(detail.questions.filter((q) => q.sound).map((q) => q.say).sort(), heard.map((q) => q.say).sort());
  const csv = (await profe.client.get(`/api/groups/homework/${homework.id}/csv?section=questions`)).text;
  assert.ok(csv.includes(`(se oye: «${heard[0].say}»)`), csv.slice(0, 500));
  // En la ficha del alumno, las que falló, con lo que se oía.
  const sheet = await ok(profe.client.get(`/api/groups/${group.id}/members/${nina.id}`));
  assert.ok(JSON.stringify(sheet).includes(heard[0].say) && !JSON.stringify(sheet).includes('ruido:'));

  // Dificultad con pocas: se dice que hay más con sonido.
  const pack = await packOfSound(profe, 'ruido:1', 5);
  await setSounds(profe, true);
  const few = await fails(profe.client.post('/api/groups/homework/preview', { packIds: [pack.packId], difficulty: 1, count: 5, formats: 1 }), 409, 'not_enough_questions');
  assert.deepEqual([few.details.reason, few.details.soundQuestions], ['not_enough_questions', 5]);
  assert.match(few.message, /marca «Con preguntas de sonido»/);
});

test('exportar e importar: los sonidos del juego viajan, los grabados no, y se avisa', async (t) => {
  const srv = await startSoundServer(t);
  const [profe, other] = [await newTeacher(srv), await newTeacher(srv)];
  const { ref } = await uploadOk(profe);
  const pack = await packOf(profe, [heardQuestion(ref), heardQuestion('ruido:3', 2, 'Un ruido raro'), plainQuestion(1)]);
  const file = await profe.client.get(`/api/custom-packs/${pack.id}/export`);
  assert.deepEqual([file.headers.get('x-sounds-lost'), file.headers.get('x-images-lost')], ['1', '0']);
  assert.deepEqual(file.body.questions.map((q) => [q.snd ?? null, q.say ?? null]), [[null, null], ['ruido:3', 'Un ruido raro'], [null, null]]);
  const csv = await profe.client.get(`/api/custom-packs/${pack.id}/export?format=csv`);
  assert.equal(csv.headers.get('x-sounds-lost'), '2');
  assert.doesNotMatch(csv.text, /ruido:|audio:/);

  const { pack: copy } = await ok(other.client.post('/api/custom-packs/import', { format: 'json', data: file.body }));
  const again = (await ok(other.client.get(`/api/custom-packs/${copy.id}`))).pack.questions;
  assert.deepEqual([again[1].snd, again[1].say], ['ruido:3', 'Un ruido raro']);
  const rejected = await fails(other.client.post(`/api/custom-packs/${copy.id}/import`, { format: 'json', data: [heardQuestion(ref, 9)] }), 400, 'validation');
  assert.deepEqual([rejected.details.errors[0].field, /no está entre los tuyos/.test(rejected.details.errors[0].message)], ['snd', true]);
  const { pack: twin } = await ok(profe.client.post(`/api/custom-packs/${pack.id}/duplicate`));
  assert.equal((await ok(profe.client.get(`/api/custom-packs/${twin.id}`))).pack.questions[0].snd, ref);
});

test('importar lo exportado: las que perdieron su grabación no se toman por repetidas, y se dice cuáles son', async (t) => {
  const srv = await startSoundServer(t);
  const profe = await newTeacher(srv);
  const refs = [(await uploadOk(profe)).ref, (await uploadOk(profe, wav(700))).ref];
  const dictation = (snd, a) => ({ d: 1, t: 'write', q: 'Escribe la palabra que oyes', kind: 'text', a, snd, say: a });
  const pack = await packOf(profe, [dictation(refs[0], 'casa'), dictation(refs[1], 'mesa'), dictation('ruido:1', 'silla'), plainQuestion(1)]);
  const { body: file } = await profe.client.get(`/api/custom-packs/${pack.id}/export`);
  const load = (data, extra = {}) => profe.client.post('/api/custom-packs/import', { format: 'json', data, name: 'Otra vez', ...extra });
  const report = await ok(load(file));
  assert.deepEqual([report.imported, report.invalid, report.soundsLost], [4, 0, [1, 2]]);
  // Dos veces la misma, sí es repetida; y una sin marca, como siempre.
  const twice = await fails(load({ ...file, questions: [...file.questions, file.questions[0]] }), 400, 'validation');
  assert.deepEqual([twice.details.errors.map((e) => e.row), twice.details.soundsLost], [[5], [1, 2]]);
  const append = await fails(profe.client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: file.questions }), 400, 'validation');
  assert.deepEqual(append.details.errors.map((e) => e.row), [1, 2, 3, 4], 'ya están en el paquete');
});

test('deberes cuyo sonido ha desaparecido (se borró la cuenta de quien lo grabó): esas preguntas se quitan y no cuentan', async (t) => {
  const srv = await startSoundServer(t);
  const [author, profe] = [await newTeacher(srv), await newTeacher(srv)];
  const group = await newGroup(profe);
  const [nina, leo] = [await newStudent(srv, group), await newStudent(srv, group)];
  const { ref } = await uploadOk(author);
  const pack = await packOf(author, [...Array.from({ length: 5 }, (_, i) => heardQuestion(ref, i + 1)), ...Array.from({ length: 5 }, (_, i) => plainQuestion(i + 1))]);
  await ok(author.client.put(`/api/custom-packs/${pack.id}/store`, { on: true, price: 100 }));
  const { questions } = await ok(profe.client.post('/api/groups/homework/preview', { packIds: [pack.packId], difficulty: 1, count: 10, withSounds: true, formats: 1 }));
  const send = async (list, title) => (await ok(profe.client.post('/api/groups/homework', { groupIds: [group.id], title, packIds: [pack.packId], difficulty: 1, questionIds: list.map((q) => q.id), dueDay: dayIn(srv, 3) }))).homework[0];
  const heard = questions.filter((q) => q.sound), plain = questions.filter((q) => !q.sound);
  const mixed = await send([heard[0], ...plain, ...heard.slice(1)], 'Mezcla');
  const only = await send(heard, 'Solo de oír');
  const begin = (who, homework) => startGame(who.client, { mode: 'homework', homeworkId: homework.id, ...NOW });
  let { question } = await begin(nina, mixed), before = 0;       // cada alumno las hace en su orden: hasta la primera con sonido
  for (; !question.sound; before++) ({ question } = await ok(sendAnswer(nina.client, question, true, { advance: true })));
  assert.deepEqual([question.sound.ms, question.canSkipSound], [1000, false]);
  srv.db.prepare('DELETE FROM custom_sounds').run();

  // Quien estaba en una de ellas la quita y sigue; las que quedaban por salir ya no salen.
  const { question: mute } = await ok(current(nina));
  assert.deepEqual([mute.sound, mute.canSkipSound], [{ src: null, ms: 0 }, true]);
  const next = await ok(nina.client.post('/api/games/current/no-sound', { seq: mute.seq }));
  const { end = next, questions: played = [] } = next.finished ? {} : await playToEnd(nina.client, next.question, () => true);
  assert.deepEqual([before + played.length, played.some((q) => q.sound)], [5, false]);
  assert.deepEqual([end.summary.correct, end.summary.total], [5, 5]);
  const done = (await mine(nina)).homework.find((h) => h.id === mixed.id);
  assert.equal(done.status, 'done');
  // Quien empieza después, igual; y si no queda ninguna, se dice.
  const later5 = await begin(leo, mixed);
  assert.equal((await playToEnd(leo.client, later5.question, () => true)).questions.length, 5);
  const gone = await fails(leo.client.post('/api/games', { mode: 'homework', homeworkId: only.id, ...NOW }), 409, 'homework_gone');
  assert.match(gone.message, /Díselo a tu profe/);
});

test('un sonido no se borra mientras lo use una pregunta, unos deberes, un informe o una partida', async (t) => {
  const srv = await startSoundServer(t, { start: startOnlineServer, timings: { secondMs: 1000 } });
  const profe = await srv.player({ teacher: true, formats: true, sounds: 1 });
  const group = await newGroup(profe);
  await newStudent(srv, group);
  const { ref, src } = await uploadOk(profe);
  await uploadOk(profe, wav(700)); // este no lo usa nadie
  assert.equal(srv.services.sounds.cleanup(), 0, 'lo recién subido tiene un día de gracia');
  const pack = await packOfSound(profe, ref);
  const { questions } = await ok(profe.client.post('/api/groups/homework/preview', { packIds: [pack.packId], difficulty: 1, count: 5, withSounds: true, formats: 1 }));
  assert.equal(questions.filter((q) => q.sound).length, 5, 'en paquetes de profe no hay tope');
  const homework = (await ok(profe.client.post('/api/groups/homework', { groupIds: [group.id], title: 'Tarea', packIds: [pack.packId], difficulty: 1, questionIds: questions.map((q) => q.id), dueDay: dayIn(srv, 3) }))).homework[0];
  assert.equal(later(srv), 1, 'solo el suelto');
  await startGame(profe.client, { mode: 'classic', packIds: [pack.packId], difficulty: 1, ...NOW });
  profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 30, packIds: [pack.packId] } });
  const { room } = await waitPhase(profe.ws, 'lobby');
  const guest = await srv.guest(true, { formats: true, sounds: 0 });
  guest.ws.send({ t: 'room_join', code: room.code, name: 'Leo' });
  await waitRoom(profe.ws, (r) => r.players.length === 1);
  profe.ws.send({ t: 'room_start' });
  assert.equal((await waitPhase(guest.ws, 'question')).room.round.question.sound.src, src);

  await ok(profe.client.delete(`/api/custom-packs/${pack.id}`));
  assert.equal(later(srv), 0, 'lo usan los deberes, la partida y la sala');
  srv.db.prepare('DELETE FROM homework WHERE id = ?').run(homework.id);
  assert.equal(later(srv), 0, 'lo usan la partida y la sala');
  await abandon(profe);
  assert.equal(later(srv), 0, 'lo usa la sala');
  profe.ws.send({ t: 'host_end' });
  const { you } = await waitPhase(profe.ws, 'finished');
  guest.ws.send({ t: 'room_leave' });
  profe.ws.send({ t: 'room_leave' });
  for (let n = 0; srv.online.rooms.size && n < 100; n++) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(later(srv), 0, 'lo usa el informe');
  assert.equal((await ok(profe.client.get(`/api/class-reports/${you.reportId}`))).report.questions[0].sound.src, src);
  await ok(profe.client.delete(`/api/class-reports/${you.reportId}`));
  assert.equal(later(srv), 1, 'ya no lo usa nadie');
  assert.equal((await fetch(srv.url + src)).status, 404);
});

test('copia de seguridad con sonidos, exportar los datos y borrar la cuenta', async (t) => {
  const srv = await startSoundServer(t);
  const profe = await newTeacher(srv);
  const { ref, src } = await uploadOk(profe);
  await packOfSound(profe, ref);
  const { file } = await backupDatabase({ dataDir: srv.config.DATA_DIR, outDir: join(srv.root, 'copias'), keep: 0 });
  const copy = new Database(file, { readonly: true });
  const query = 'SELECT data FROM custom_sounds';
  assert.ok(copy.prepare(query).get().data.equals(srv.db.prepare(query).get().data));
  assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM custom_questions WHERE snd = ?').get(ref).n, 5);
  copy.close();
  const { adultToken } = await ok(profe.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }));
  const adult = { headers: { 'x-adult-token': adultToken } };
  const { tables } = (await profe.client.get('/api/adults/export', adult)).body;
  assert.deepEqual(tables.custom_sounds.map((row) => [row.url, row.ms, 'data' in row]), [[src, 1000, false]]);
  await ok(profe.client.post('/api/adults/delete-account', { password: TEST_PASSWORD }, adult));
  assert.equal(stored(srv), 0);
  assert.equal((await fetch(srv.url + src)).status, 404);
});
