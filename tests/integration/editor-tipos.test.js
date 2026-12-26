// Tocar el mapa, poner el reloj y pagar en los paquetes de profe (docs/FORMATOS.md §5): lista de mapas, editor, partidas de una persona, deberes,
// tienda, copia y archivos. Lo de jugar juntos, en editor-tipos-online.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { backupDatabase } from '../../tools/backup-db.mjs';
import { startTestServer } from '../helpers.js';
import { dayIn, newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { MAKERS, MAP_PACKS, NOW, TYPES, assertClosed, clock, packOf, pay, playAll, questionsOf, rightFor, sources, tap, wrongFor } from '../editor-kit.js';
import { buyPack, setStore, withCoins } from '../paquetes-kit.js';
import { fails, ok, startGame } from '../solo-kit.js';

async function start(t, opts = {}) {
  const srv = await startTestServer({ packs: MAP_PACKS, ...opts });
  t.after(() => srv.close());
  return srv;
}
const idsOf = (pack) => [`custom:${pack.id}`];

test('la lista de mapas: con los nombres de todo, sin los dibujos, y solo para profes', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), nina = await srv.registerUser();
  await fails(srv.client().get('/api/custom-maps'), 401, 'unauthorized');
  const refused = await nina.client.get('/api/custom-maps');
  assert.equal(refused.status, 403);
  assert.doesNotMatch(refused.text, /cuadro|Roca/);
  const res = await profe.client.get('/api/custom-maps');
  assert.equal(res.headers.get('cache-control'), 'private, no-cache');
  const { families, maps } = res.body;
  assert.deepEqual(families, [{ id: 'otros', name: 'Otros' }]);
  const [map] = maps;
  assert.deepEqual({ ...map, zones: map.zones.length }, { id: 'cuadro', name: 'Cuadro de prueba', what: 'casilla', family: 'otros', src: '/maps/0123456789ab.json', w: 500, h: 450, compass: true, told: false, zones: 11, points: [{ key: 'esquina', name: 'esquina', x: 100, y: 50 }] });
  assert.deepEqual(map.zones[0], { key: 'roca', n: 1, name: 'Roca', x: 150, y: 100 });
  assert.ok(res.headers.get('etag'), 'el navegador puede preguntar si ha cambiado sin volver a bajarla');
});

test('editor: se crean con lo justo, lo demás sale solo, y lo que devuelve se puede volver a guardar', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), pack = await packOf(profe, []);
  const url = `/api/custom-packs/${pack.id}/questions`, add = async (question) => (await ok(profe.client.post(url, question))).question;

  const place = await add(tap(1, { a: 'Roca', map: 'Cuadro de prueba', pin: 'esquina', look: 'e', img: 'figura:1', alt: 'x' }));
  assert.deepEqual([place.t, place.map, place.a, place.pin, place.look, place.img, place.image], ['tap', 'cuadro', ['roca'], 'esquina', 'e', null, null]);
  assert.deepEqual([place.correct, place.names, place.mapView], [[1], { 1: 'Roca' }, { src: '/maps/0123456789ab.json', w: 500, h: 450, pin: { x: 100, y: 50, look: 'e' } }]);
  const hour = await add(clock(4, { a: '16:35' }));
  assert.deepEqual([hour.t, hour.a, hour.face, hour.step, hour.from, hour.solution.right], ['clock', ['4:35'], undefined, undefined, undefined, [275]]);
  assert.deepEqual(hour.hands, { face: 'numeros', step: 5, from: 0, say: 'place' });
  const money = await add(pay(3));
  assert.deepEqual([money.t, money.a, typeof money.purse, money.solution.way.reduce((sum, piece) => sum + piece, 0)], ['pay', 340, 'string', 340]);
  assert.ok(money.hands.purse.length > 2);
  const change = await add(pay(9, { a: undefined, cost: '2,60', paid: '5' }));
  assert.deepEqual([change.a, change.cost, change.paid], [240, 260, 500]);
  const later = await add(clock(9, { a: undefined, base: '3:40', shift: 50, face: 'digital24' }));
  assert.deepEqual([later.a, later.base, later.shift, later.from], [['4:30'], '3:40', 50, '3:40']);

  // Guardar otra vez lo que da el editor no cambia nada.
  for (const question of [place, hour, money, change, later]) assert.deepEqual((await ok(profe.client.put(`${url}/${question.id}`, question))).question, question);

  // Repetidas: la misma pregunta con otro monedero, sí; en otro mapa o con otra hora, no.
  await fails(profe.client.post(url, pay(3, { purse: '3x1e+2x20c' })), 409, 'conflict');
  await fails(profe.client.post(url, clock(4)), 409, 'conflict');
  await add(clock(4, { a: '5:35' }));
  await fails(profe.client.post(url, tap(1, { pin: 'esquina', look: 'e', a: ['prado'] })), 409, 'conflict');
  await add(tap(1));

  // Cambiar de tipo no deja restos.
  const { question: now } = await ok(profe.client.put(`${url}/${place.id}`, clock(7)));
  assert.deepEqual([now.t, now.map, now.pin, now.correct, now.mapView, now.a], ['clock', null, undefined, undefined, undefined, ['7:35']]);
  const { question: plain } = await ok(profe.client.put(`${url}/${hour.id}`, { d: 1, t: 'truefalse', q: 'Es verdad.', a: false }));
  assert.deepEqual([plain.t, plain.a, plain.hands, plain.solution], ['truefalse', false, undefined, undefined]);
  assert.deepEqual(srv.db.prepare('SELECT t, extra FROM custom_questions WHERE id = ?').get(hour.id), { t: 'truefalse', extra: null });

  const { pack: twin } = await ok(profe.client.post(`/api/custom-packs/${pack.id}/duplicate`));
  const content = (list) => list.map(({ id, ...question }) => question);
  assert.deepEqual(content(await questionsOf(profe, twin)), content(await questionsOf(profe, pack)));
});

test('editor: los fallos, en su campo y dichos para quien la escribe', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), pack = await packOf(profe, []), url = `/api/custom-packs/${pack.id}/questions`;
  for (const [question, field, message] of [
    [tap(1, { map: '' }), 'map', /Falta el mapa/], [tap(1, { map: 'cuadra' }), 'map', /¿Será «cuadro» \(Cuadro de prueba\)\?/], [tap(1, { map: ['cuadro'] }), 'map', /No hay ningún mapa/], [tap(1, { map: '__proto__' }), 'map', /No hay ningún mapa/],
    [tap(1, { a: [] }), 'a', /Falta el sitio/], [tap(1, { a: ['roca', 'Pardo'] }), 'a[1]', /¿Será «Prado»\?/], [tap(1, { a: 'constructor' }), 'a', /ningún sitio/], [tap(1, { a: [{ toString: 1 }] }), 'a[0]', /ningún sitio/],
    [tap(1, { a: ['roca', 'prado', 'monte', 'lago', 'centro', 'bosque', 'duna', 'vega', 'picos', 'islote', 'rio'] }), 'a', /todos los sitios/], [tap(1, { pin: 'nada' }), 'pin', /chincheta/], [tap(1, { look: 'e' }), 'look', /hace falta la chincheta/], [tap(1, { pin: 'roca', look: 'arriba' }), 'look', /uno de estos lados/],
    [clock(1, { a: '' }), 'a', /Falta la hora/], [clock(1, { a: '25:00' }), 'a', /«25:00» no es una hora/], [clock(1, { face: 'cuco' }), 'face', /Ese reloj no lo tenemos/], [clock(1, { step: 15 }), 'step', /Pon saltos de 5/], [clock(1, { from: '1:35' }), 'from', /ya empezaría en la respuesta/],
    [clock(1, { base: '3:00' }), 'shift', /Faltan los minutos/], [clock(1, { base: '3:00', shift: 20 }), 'a', /Las cuentas no salen/], [clock(1, { a: { length: 1e9 } }), 'a', /no es una hora/],
    [pay(1, { a: '' }), 'a', /Falta la cantidad/], [pay(1, { a: 'mucho' }), 'a', /Escríbela así: 3,40/], [pay(1, { a: '900' }), 'a', /hasta|a 500 €/], [pay(1, { purse: '1e' }), 'purse', /no se puede pagar 1,40 €/], [pay(1, { purse: '7 patatas' }), 'purse', /No entendemos ese monedero/],
    [pay(1, { pieces: 99 }), 'pieces', /de 1 a 24/], [pay(1, { a: 3, pieces: 5 }), 'pieces', /No se puede pagar 3 céntimos con 5 piezas/], [pay(1, { fewest: true, same: true }), 'fewest', /no se junta/], [pay(1, { cost: '5', paid: '2', a: '' }), 'paid', /entregar más/],
    [{ ...tap(1), t: 'dibujar' }, 't', /tocar el mapa.*poner el reloj.*pagar/i],
  ]) {
    const { details, message: said } = await fails(profe.client.post(url, question), 400, 'validation');
    const error = details.errors.find((e) => e.field === field);
    assert.ok(error, `${question.t} ${field}: ${JSON.stringify(details.errors ?? said)}`);
    assert.match(error.message, message);
    assert.doesNotMatch(error.message, /"|undefined|null|\[object/, 'nada de nombres de dentro');
  }
  assert.deepEqual(await questionsOf(profe, pack), []);
});

for (const type of TYPES) {
  test(`un paquete todo de «${type}» se juega: clásica, supervivencia, repaso, deberes, y en Contrarreloj lo dice claro`, async (t) => {
    const srv = await start(t), profe = await newTeacher(srv), group = await newGroup(profe), ana = await newStudent(srv, group);
    const list = Array.from({ length: 11 }, (_, i) => MAKERS[type](i + 1)), pack = await packOf(profe, list), saved = await questionsOf(profe, pack), packIds = idsOf(pack);
    await setStore(profe, pack, { on: true, price: 0 });
    await ok(buyPack(ana, pack));
    assert.equal((await fails(ana.client.post('/api/games', { mode: 'timeattack', packIds, difficulty: 1, ...NOW }), 409, 'conflict')).details.reason, 'no_questions');
    await fails(ana.client.post('/api/games', { mode: 'classic', packIds, difficulty: 1, formats: 1 }), 409, 'client_outdated');

    // Dos fallos, que van al Repaso.
    const { seen, results, end } = await playAll(ana, await startGame(ana.client, { mode: 'classic', packIds, difficulty: 1, ...NOW }), saved, (n) => n > 2);
    assert.deepEqual([seen.length, seen.every((q) => q.t === type), end.summary.correct], [10, true, 8]);
    assert.ok(results.every((result) => /Explicación/.test(result.explanation)) && end.summary.answers.length === 10);
    const review = await startGame(ana.client, { mode: 'review', ...NOW });
    assert.ok(seen.slice(0, 2).some((q) => q.id === review.question.id));
    await ok(ana.client.post('/api/games/current/abandon'));
    const survival = await playAll(ana, await startGame(ana.client, { mode: 'survival', packIds, difficulty: 1, ...NOW }), saved, () => false);
    assert.equal(survival.seen.length, 3);

    // Deberes: se borra el paquete y siguen iguales; el seguimiento los cuenta.
    const body = { packIds, difficulty: 1, ...NOW };
    const { questions } = await ok(profe.client.post('/api/groups/homework/preview', { ...body, count: 5 }));
    assert.ok(questions.length === 5 && questions.every((q) => q.t === type));
    const { homework: [homework] } = await ok(profe.client.post('/api/groups/homework', { ...body, groupIds: [group.id], title: 'Tarea', questionIds: questions.map((q) => q.id), dueDay: dayIn(srv, 3) }));
    await ok(profe.client.delete(`/api/custom-packs/${pack.id}`));
    const done = await playAll(ana, await startGame(ana.client, { mode: 'homework', homeworkId: homework.id, ...NOW }), saved, (n) => n !== 1);
    assert.deepEqual([done.seen.length, done.end.summary.correct], [5, 4]);
    assert.equal((await profe.client.get(`/api/groups/${group.id}`)).status, 200);
  });
}

test('editar o borrar el paquete a mitad no cambia la partida en marcha, y se retoma tras reiniciar la página', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), pack = await packOf(profe, sources(9)), saved = await questionsOf(profe, pack);
  const body = await startGame(profe.client, { mode: 'classic', packIds: idsOf(pack), difficulty: 1, ...NOW });
  for (const [i, question] of saved.entries()) await ok(profe.client.put(`/api/custom-packs/${pack.id}/questions/${question.id}`, { d: 1, t: 'truefalse', q: `Cambiada ${i}.`, a: true }));
  const again = await ok(profe.client.get('/api/games/current?formats=3'));
  assert.deepEqual(again.question, { ...body.question, remainingMs: again.question.remainingMs });
  assertClosed(again.question);
  const { seen, end } = await playAll(profe, again, saved);
  assert.deepEqual([seen.length, new Set(seen.map((q) => q.t)).size, end.summary.correct], [9, 3, 9]);
});

test('mezclado con un planeta del juego: respeta el tope de formatos nuevos, y en la tienda se compra y se juega', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), pack = await packOf(profe, sources(30)), nina = withCoins(srv, await srv.registerUser());
  await setStore(profe, pack, { on: true, price: 50 });
  await ok(buyPack(nina, pack));
  const picked = srv.services.questions.pickQuestions({ userId: nina.id, packIds: ['alfa', ...idsOf(pack)], difficulty: 1, count: 10, formats: 3 });
  assert.ok(picked.length === 10 && picked.filter((q) => ['match', 'order', 'write', 'tap', 'clock', 'pay'].includes(q.t)).length <= 3);
  const saved = await questionsOf(profe, pack);
  const { question } = await startGame(nina.client, { mode: 'classic', packIds: idsOf(pack), difficulty: 1, ...NOW });
  assert.equal((await ok(nina.client.post('/api/games/current/answer', { seq: question.seq, answer: wrongFor(question, saved) }))).result.correct, false);
  assert.ok(rightFor(question, saved) !== undefined);
});

test('archivos: JSON y CSV van y vuelven enteros, y una hoja escrita a mano se entiende', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), other = await newTeacher(srv);
  const pack = await packOf(profe, [
    tap(1), tap(2, { a: ['roca', 'duna'], pin: 'esquina', look: 'e' }), clock(3), clock(4, { a: ['3:00', '9:00'], face: 'romanos', step: 30, from: '6:30' }), clock(5, { a: '17:36', face: 'digital24' }), clock(6, { a: undefined, base: '3:40', shift: -20, from: '12:00' }),
    pay(1), pay(2, { purse: '2x2e+2x1e+3x20c', fewest: true }), pay(3, { a: 100, pieces: 5, same: true }), pay(4, { a: undefined, cost: 260, paid: 500 }), { d: 2, t: 'multiple', q: '¿Cuál?', o: ['a', 'b', 'c', 'd'], a: 2, x: '' },
  ]);
  const { questions } = (await profe.client.get(`/api/custom-packs/${pack.id}/export`)).body;
  assert.deepEqual([questions.length, questions[0]], [11, { ...tap(1) }]);
  const csv = (await profe.client.get(`/api/custom-packs/${pack.id}/export?format=csv`)).text;
  assert.match(csv, /;mapa;zona;/);
  for (const body of [{ data: { questions }, format: 'json' }, { data: csv, format: 'csv' }]) {
    const { pack: copy } = await ok(other.client.post('/api/custom-packs/import', { ...body, name: `Desde ${body.format}` }));
    assert.deepEqual((await other.client.get(`/api/custom-packs/${copy.id}/export`)).body.questions, questions, body.format);
  }

  const hand = [
    'dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion',
    '1;Tocar el mapa;¿Dónde está la roca?;mapa: cuadro;zona: Roca;;;;',          // 2
    '1;mapa;¿Y el prado?;mapa: Cuadro de prueba;;;;prado;',                       // 3
    '1;reloj;Pon las cinco menos veinticinco;hora: 16:35;;;;;Pasa del 6.',        // 4
    '1;pagar;Paga el pan;precio: 3,40;monedero: 3 de 1 €, 2 de 20 c;;;;',         // 5
    '2;pagar;¿Cuánto te devuelven?;precio: 2,60;paga: 5;;;;',                     // 6
    '1;reloj;Pon las nueve;reloj: romanos;salto: 15;;;9:00;',                     // 7
    '1;reloj;Mal;hora: 27:00;;;;;', '1;mapa;Mal;mapa: cuadro;zona: rocca;;;;', '1;mapa;Mal;cuadro;;;;;', '1;pagar;Mal;precio: 3,40;forma: raro;;;;', // 8-11
  ].join('\n');
  const mine = await packOf(profe, []), url = `/api/custom-packs/${mine.id}/import`;
  const { details } = await fails(profe.client.post(url, { format: 'csv', data: hand }), 400, 'validation');
  assert.deepEqual(details.errors.map((e) => e.row), [8, 9, 10, 11]);
  for (const [i, text] of [/16:35/, /¿Será «Roca»\?/, /Pon delante qué es: mapa: espana-comunidades/, /5 monedas/].entries()) assert.match(details.errors[i].message, text);
  assert.equal((await ok(profe.client.post(url, { format: 'csv', data: hand, onlyValid: true }))).imported, 6);
  const read = await questionsOf(profe, mine);
  assert.deepEqual(read.map((q) => q.a), [['roca'], ['prado'], ['4:35'], 340, 240, ['9:00']]);
  assert.deepEqual([read[3].purse, read[4].cost, read[4].paid, read[5].face, read[5].step], ['3x1e+2x20c', 260, 500, 'romanos', 15]);
});

test('copia de seguridad: estas preguntas van dentro, enteras', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv);
  await packOf(profe, sources(6));
  const { file } = await backupDatabase({ dataDir: srv.config.DATA_DIR, outDir: join(srv.root, 'copias'), keep: 0 });
  const db = new Database(file, { readonly: true });
  t.after(() => db.close());
  assert.deepEqual(db.prepare("SELECT t, json_extract(extra, '$.t') AS real FROM custom_questions ORDER BY id").all().map((row) => [row.t, row.real]), [...TYPES, ...TYPES].map((type) => ['write', type]));
});

test('si un mapa deja de estar en el juego: el paquete se abre, se descarga y se juega con las demás', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), pack = await packOf(profe, [...sources(6, ['clock']), tap(1), tap(2)]), saved = await questionsOf(profe, pack);
  srv.db.prepare("UPDATE custom_questions SET extra = replace(extra, 'cuadro', 'atlantida')").run();
  const lost = (await questionsOf(profe, pack)).at(-1);
  assert.deepEqual([lost.t, lost.map, lost.correct], ['tap', 'atlantida', []]);
  assert.equal((await profe.client.get(`/api/custom-packs/${pack.id}/export?format=csv`)).status, 200);
  assert.match((await fails(profe.client.put(`/api/custom-packs/${pack.id}/questions/${lost.id}`, lost), 400, 'validation')).message ?? 'No hay ningún mapa', /mapa/);
  const { seen } = await playAll(profe, await startGame(profe.client, { mode: 'classic', packIds: idsOf(pack), difficulty: 1, ...NOW }), saved);
  assert.deepEqual([seen.length, seen.every((q) => q.t === 'clock')], [6, true]);
});
