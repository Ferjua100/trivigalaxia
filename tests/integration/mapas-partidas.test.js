// Tocar el mapa jugando (docs/MAPAS.md §6, §7 y §9): partidas, Campaña, repaso, deberes, informes y lo que pasa con las pestañas que aún no saben enseñarlo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { answerText, isNewFormat } from '../../shared/formats.js';
import { verdictText } from '../../shared/maps.js';
import { abandon, dayIn, newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { MAP_NAME, makeMapQuestions, mapCatalog, writeMaps } from '../fixtures/maps.js';
import { writeContentDir } from '../fixtures/packs.js';
import { correctAnswerFor, startTestServer } from '../helpers.js';
import { BEFORE, MAP_PACKS, NOW, assertNoNames, isTap, nameOf, onlyFresh } from '../mapas-kit.js';
import { assertNoLeak, fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

async function start(t, opts = {}) {
  const srv = await startTestServer({ packs: MAP_PACKS, ...opts });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  return srv;
}

/** Empieza una partida rápida con una de tocar en juego. */
async function tapGame(srv, want = () => true, body = {}) {
  const player = await srv.registerUser();
  onlyFresh(srv, player.id, (q) => isTap(q) && want(q));
  const game = await startGame(player.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...NOW, ...body });
  assert.equal(game.question.t, 'tap');
  return { ...player, ...game };
}

test('una de tocar entera: tiempo ×1,5, nada de nombres hasta corregir, y la corrección con los justos; 50/50 no', async (t) => {
  const srv = await start(t);
  installFakeClock(srv.ctx);
  const { client, question } = await tapGame(srv, (q) => q.a.length === 2);
  assertNoNames(question);
  assertNoNames((await client.get('/api/games/current?formats=2')).text);
  const file = await client.get(question.map.src);
  assert.equal(file.status, 200);
  assertNoNames(file.text);
  assert.equal(file.body.zones.length, 11);
  for (const path of ['/maps.json', '/content/maps.json', '/maps/maps.json', '/maps/', '/content/map-questions/alfa.json']) assert.equal((await client.get(path)).status, 404, path);
  assert.equal(question.timeLimitMs, 37_500);
  assert.match((await fails(client.post('/api/games/current/powerup', { powerup: 'fifty' }), 400, 'validation')).message, /unir, ordenar, escribir o tocar/);

  const send = (answer) => client.post('/api/games/current/answer', { seq: question.seq, answer });
  for (const bad of [0, 12, 999, 1000, -1, 1.5, 1e30, true, '1', 'roca', '', [1], [1, 7], [], {}, { n: 1 }, '__proto__']) {
    const error = await fails(send(bad), 400, 'validation');
    assert.equal(error.details.field, 'answer', JSON.stringify(bad));
    assertNoNames(error);
  }
  const body = await ok(send(10));
  const { result } = body;
  assert.deepEqual([result.correct, result.share, result.near, result.points, result.answer, result.correctAnswer, result.texts], [false, 0, false, 0, 10, [1, 7], { 1: 'Roca', 7: 'Duna', 10: 'el Islote' }]);
  assert.equal(verdictText(result.texts, result.correctAnswer, result.answer), 'Has tocado el Islote. Valían: Roca, Duna.');
  const { lastQuestion, result: again } = await ok(client.get('/api/games/current?formats=2'));
  assert.deepEqual([lastQuestion.map, again.texts], [question.map, result.texts]);
});

test('escudo: segunda oportunidad sin decir qué ha tocado; la chincheta viaja con sitio y sentido, no con su nombre', async (t) => {
  const srv = await start(t);
  const { client, question } = await tapGame(srv, (q) => q.pin);
  assert.deepEqual(question.map.pin, { x: 100, y: 50, look: 'e' });
  await ok(client.post('/api/games/current/powerup', { powerup: 'shield' }));
  const missed = await ok(sendAnswer(client, question, false));
  assertNoLeak(missed);
  assertNoNames(missed);
  assert.deepEqual([missed.result.retry, missed.result.correctAnswer, missed.result.texts, missed.question.eliminated], [true, null, undefined, []]);
  const right = await ok(sendAnswer(client, missed.question, true));
  assert.equal(right.result.correct, true);
  assert.equal(Object.keys(right.result.texts).length, 1);
});

test('planeta de mapas: la mitad de tocar en partida, Campaña, jefe y supervivencia; ninguna en Contrarreloj ni en la Escalera', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const cards = (list) => list.filter((q) => isNewFormat(q.t) && !isTap(q)).length;
  const { questions, end } = await playToEnd(client, (await startGame(client, { mode: 'classic', packIds: ['rumbo'], difficulty: 1, ...NOW })).question);
  assert.deepEqual([questions.length, questions.filter(isTap).length, end.summary.correct], [10, 5, 10]);
  assert.ok(cards(questions) <= 3);
  for (let level = 1; level <= 10; level++) {
    const game = await playToEnd(client, (await startGame(client, { mode: 'adventure', packId: 'rumbo', level, ...NOW })).question);
    const taps = game.questions.filter(isTap).length;
    assert.ok(Math.abs(taps * 2 - game.questions.length) <= 1 && cards(game.questions) <= 5, `nivel ${level}: ${taps} de ${game.questions.length}`);
    assert.equal(game.end.summary.stars, 3);
  }
  for (const mode of ['timeattack', 'ladder']) {
    let { question } = await ok(client.post('/api/games', { mode, packIds: ['rumbo'], difficulty: 1, views: 99, ...NOW }));
    for (let i = 0; i < 6; i++) {
      assert.equal(question.t === 'multiple' || question.t === 'truefalse', true);
      ({ question } = await ok(sendAnswer(client, question, true, { advance: true })));
      if (!question) ({ question } = await ok(client.post('/api/games/current/next')));
    }
    await ok(client.post('/api/games/current/abandon', { views: 99 }));
  }
  let { question } = await startGame(client, { mode: 'survival', packIds: ['alfa'], difficulty: 1, ...NOW });
  const seen = [];
  while (seen.length < 60) { seen.push(question); ({ question } = await ok(sendAnswer(client, question, true, { advance: true }))); }
  assert.ok(seen.some(isTap));
  for (let i = 0; i < seen.length; i++) assert.ok(seen.slice(i, i + 10).filter((q) => isNewFormat(q.t)).length <= 3, 'en los demás planetas, tocar entra en el tope');
});

test('pestaña con formats: 1: unir, ordenar y escribir sí, tocar nunca; donde ya hay una, un error claro; y sigue la partida guardada con formats: true', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  onlyFresh(srv, id, isTap);
  let cards = 0;
  // salen al azar: las dos partidas siempre y, si no ha salido ninguna, alguna más
  for (let n = 0; n < 2 || (!cards && n < 20); n++) {
    const packIds = n % 2 ? ['rumbo'] : ['alfa'];
    const { questions } = await playToEnd(client, (await startGame(client, { mode: 'classic', packIds, difficulty: 1, ...BEFORE })).question);
    assert.ok(questions.length === 10 && !questions.some(isTap));
    cards += questions.filter((q) => isNewFormat(q.t)).length;
  }
  assert.ok(cards > 0);

  await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...NOW });
  for (const query of ['', '?formats=1', '?formats=true', '?formats=x']) await fails(client.get(`/api/games/current${query}`), 409, 'client_outdated');
  await ok(client.get('/api/games/current?formats=2'));
  await ok(client.get('/api/games/current?formats=99'));
  await ok(client.post('/api/games/current/abandon'));

  // Una partida guardada por la versión anterior: `formats: true`. Sigue, y no saca ninguna de tocar.
  const old = await startGame(client, { mode: 'survival', packIds: ['rumbo'], difficulty: 1, ...BEFORE });
  assert.equal(JSON.parse(srv.db.prepare('SELECT state FROM solo_games WHERE user_id = ?').get(id).state).formats, 1);
  srv.db.prepare("UPDATE solo_games SET state = json_set(state, '$.formats', json('true')) WHERE user_id = ?").run(id);
  const { state } = srv.db.prepare('SELECT state FROM solo_games WHERE user_id = ?').get(id);
  assert.equal(JSON.parse(state).formats, true);
  srv.services.games.reload?.();
  await ok(client.get('/api/games/current?formats=1'));
  let { question } = old;
  for (let i = 0; i < 30; i++) { assert.ok(!isTap(question)); ({ question } = await ok(sendAnswer(client, question, true, { advance: true }))); }
  await ok(client.post('/api/games/current/abandon'));

  // Repaso: con formats: 1 sale solo la que sabe enseñar.
  const wrong = (questionId) => srv.services.activity.recordAnswer({ userId: id, questionId, packId: 'alfa', difficulty: 1, correct: false, ms: 10, mode: 'classic' });
  srv.db.prepare('DELETE FROM wrong_answers WHERE user_id = ?').run(id);
  wrong('alfa-1-401');
  await fails(client.post('/api/games', { mode: 'review', ...BEFORE }), 409, 'client_outdated');
  wrong('alfa-1-201');
  const review = await startGame(client, { mode: 'review', ...BEFORE });
  assert.deepEqual([review.game.total, review.question.id], [1, 'alfa-1-201']);
  await ok(client.post('/api/games/current/abandon'));
  assert.equal((await startGame(client, { mode: 'review', ...NOW })).game.total, 2);
});

test('deberes: vista previa con nombres para el profe, intento con claves, reparto por zona, CSV y ficha; lo que ve el alumno, sin nombres', async (t) => {
  const srv = await start(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const [ana, leo, eva] = [await newStudent(srv, group), await newStudent(srv, group), await newStudent(srv, group)];
  const base = { packIds: ['rumbo'], difficulty: 1, count: 10 };
  const preview = (extra) => ok(profe.client.post('/api/groups/homework/preview', { ...base, ...extra }));
  for (let i = 0; i < 8; i++) {
    assert.equal((await preview(NOW)).questions.filter(isTap).length, 5);
    assert.ok(!(await preview(BEFORE)).questions.some(isTap));
  }
  const { questions } = await preview({ ...NOW, keepIds: ['rumbo-1-405', 'rumbo-1-404'] });
  const [two, pinned] = questions;
  assert.deepEqual([two.t, two.a, two.correct, two.names, two.o], ['tap', [1, 7], [1, 7], { 1: 'Roca', 7: 'Duna' }, null]);
  assert.deepEqual([pinned.map, pinned.correct], [{ src: `/maps/${MAP_NAME}`, w: 500, h: 450, pin: { x: 100, y: 50, look: 'e' } }, [4]]);

  const { homework: [homework] } = await ok(profe.client.post('/api/groups/homework', { groupIds: [group.id], title: 'Rumbos', ...base, count: undefined, questionIds: questions.map((q) => q.id), dueDay: dayIn(srv, 2) }));
  const copy = JSON.parse(srv.db.prepare('SELECT questions FROM homework').get().questions).find((q) => q.id === pinned.id);
  assert.deepEqual([copy.map, copy.a, copy.pin, copy.look], ['cuadro', ['lago'], 'esquina', 'e']);

  const open = (who, extra = NOW) => who.client.post('/api/games', { mode: 'homework', homeworkId: homework.id, ...extra });
  await fails(open(ana, BEFORE), 409, 'client_outdated');
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM homework_attempts').get().n, 0);
  const play = async (who, touch, stopAt = Infinity) => {
    let body = await ok(open(who));
    for (let n = 0; body.question && n < stopAt; n++) {
      assertNoLeak(body);
      assertNoNames(body.question);
      const { question } = body;
      body = await ok(sendAnswer(who.client, question, { answer: question.id === two.id ? touch : correctAnswerFor(question) }, { advance: true }));
    }
    return body;
  };
  await play(ana, 2, 4);
  await abandon(ana);
  const end = await play(ana, 2);
  assert.deepEqual([end.summary.homework.finished, end.summary.homework.correct], [true, 9]);
  await play(leo, 7);
  await play(eva, null);
  const saved = JSON.parse(srv.db.prepare('SELECT answers FROM homework_attempts WHERE user_id = ?').get(ana.id).answers);
  assert.deepEqual([saved.find((a) => a.id === two.id).answer, saved.find((a) => a.id === pinned.id).answer], ['prado', 'lago']);

  const detail = await ok(profe.client.get(`/api/groups/homework/${homework.id}`));
  const line = detail.questions.find((q) => q.id === two.id);
  assert.deepEqual([line.answers, line.correct, line.names], [3, 1, { 1: 'Roca', 7: 'Duna' }]);
  assert.deepEqual(line.distribution, { kind: 'zones', zones: [{ n: 7, name: 'Duna', count: 1, right: true }, { n: 2, name: 'Prado', count: 1, right: false }], none: 1 });
  const csv = (await profe.client.get(`/api/groups/homework/${homework.id}/csv`)).text;
  assert.match(csv, /;Roca o Duna;33;1;3;Bien: Duna;1;Fallo: Prado;1/);
  assert.doesNotMatch(csv, /undefined|\[object/);
  const { hardest } = await ok(profe.client.get(`/api/groups/${group.id}/members/${ana.id}?days=all`));
  assert.deepEqual(hardest.map((q) => [q.id, q.answer, q.a, q.map.src]), [[two.id, 'Roca o Duna', [1, 7], `/maps/${MAP_NAME}`]]);

  // Un mapa que se quita del juego: esas ni salen ni cuentan.
  srv.services.maps.isGone = (q) => isTap(q);
  assert.equal((await ok(open(ana))).game.total, 5);
});

test('la última partida se guarda con la clave del mapa y se vuelve a ver igual, con los nombres de los sitios', async (t) => {
  const srv = await start(t);
  const { client, id, question } = await tapGame(srv);
  const { end } = await playToEnd(client, question, (n) => n !== 1);
  const last = (await ok(client.get('/api/games/last'))).result.summary;
  assert.deepEqual(last.answers, end.summary.answers);
  const [first] = last.answers;
  assert.deepEqual([first.t, first.answer, first.map], ['tap', 10, question.map]);
  assert.equal(answerText({ ...first, names: first.texts }, first.answer), 'El Islote');
  assert.equal(answerText({ ...first, names: first.texts }, first.correctAnswer).toLowerCase(), first.correctAnswer.map(nameOf).join(' o ').toLowerCase());
  const { value } = srv.db.prepare("SELECT value FROM user_kv WHERE user_id = ? AND key = 'solo:last'").get(id);
  assert.doesNotMatch(value, /\/maps\//);
  assert.match(value, /"map":"cuadro"/);
});

test('un mapa que se vuelve a dibujar con la partida a medias: otro archivo, los mismos números', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-mapas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [content, pub] = [writeContentDir(join(dir, 'content'), MAP_PACKS), join(dir, 'public')];
  const config = { DATA_DIR: join(dir, 'data'), CONTENT_DIR: content, PUBLIC_DIR: pub };
  let srv = await startTestServer({ packs: MAP_PACKS, config });
  const ana = await tapGame(srv, (q) => q.a.length === 2);
  await srv.close();

  const { zones } = mapCatalog.cuadro, NEW_NAME = 'fedcba987654.json';
  writeFileSync(join(content, 'maps.json'), JSON.stringify({ cuadro: { ...mapCatalog.cuadro, f: NEW_NAME, zones: { nueva: { n: 12, name: 'Nueva', x: 1, y: 1 }, ...Object.fromEntries(Object.entries(zones).reverse()) } } }));
  writeFileSync(join(pub, 'maps', NEW_NAME), readFileSync(join(pub, 'maps', MAP_NAME)));
  rmSync(join(pub, 'maps', MAP_NAME));
  srv = await startTestServer({ packs: MAP_PACKS, config });
  t.after(() => srv.close());
  const client = await srv.login(ana.username);
  const { question } = await ok(client.get('/api/games/current?formats=2'));
  assert.deepEqual([question.id, question.map.src], [ana.question.id, `/maps/${NEW_NAME}`]);
  const { result } = await ok(sendAnswer(client, question, true));
  assert.deepEqual([result.correct, result.correctAnswer, result.texts], [true, [1, 7], { 1: 'Roca', 7: 'Duna' }]);
  await ok(client.post('/api/games/current/next'));
  await srv.close();

  // Y si el mapa desaparece con la pregunta puesta, se puede dejar pasar.
  srv = await startTestServer({ packs: MAP_PACKS, config });
  const eva = await tapGame(srv);
  await srv.close();
  rmSync(join(content, 'maps.json'));
  writeFileSync(join(content, 'map-questions', 'alfa.json'), JSON.stringify({ id: 'alfa', questions: makeMapQuestions('alfa') }));
  srv = await startTestServer({ packs: MAP_PACKS.map(({ mapQuestions, ...def }) => def), config });
  t.after(() => srv.close());
  const back = await srv.login(eva.username);
  const now = await back.get('/api/games/current?formats=2');
  assert.equal(now.status, 200);
  const next = await back.post('/api/games/current/next');
  assert.ok(next.status < 500, next.text);
  assert.ok(readdirSync(dir).length > 0);
});

test('paquete de profe: ni la API ni el importador dejan crear una de tocar, y lo dicen claro', async (t) => {
  const srv = await start(t);
  const profe = await newTeacher(srv);
  const { pack } = await ok(profe.client.post('/api/custom-packs', { name: 'Ríos' }));
  const tap = { d: 1, t: 'tap', q: 'Toca Aragón.', map: 'cuadro', a: ['roca'], x: '' };
  const refused = await profe.client.post(`/api/custom-packs/${pack.id}/questions`, tap);
  assert.equal(refused.status, 400);
  assert.match(refused.text, /tocar el mapa todavía no se pueden poner en un paquete propio/);

  // Al importar, el mismo mensaje en la fila que toca; las demás se leen.
  const NOT_YET = 'Las preguntas de tocar el mapa todavía no se pueden poner en un paquete propio.';
  const url = `/api/custom-packs/${pack.id}/import`;
  const csv = 'dificultad;tipo;pregunta;opcion1;opcion2;opcion3;opcion4;correcta;explicacion\n1;vf;El Ebro es un río.;;;;;verdadero;\n1;Tocar el mapa;Toca Aragón.;;;;;aragon;\n';
  const json = [{ d: 1, t: 'truefalse', q: 'El Tajo es un río.', a: true, x: '' }, tap];
  for (const [body, row] of [[{ format: 'csv', data: csv }, 3], [{ format: 'json', data: json }, 2]]) {
    const { details } = await fails(profe.client.post(url, body), 400, 'validation');
    assert.deepEqual([details.valid, details.invalid, details.errors.map((e) => [e.row, e.message])], [1, 1, [[row, NOT_YET]]], body.format);
    assert.equal((await ok(profe.client.post(url, { ...body, onlyValid: true }))).imported, 1);
  }
});
