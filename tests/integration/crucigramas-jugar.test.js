// Crucigramas en solitario por la API (docs/CRUCIGRAMAS.md §6.4): mapas, jugadas, continuar en otro ordenador, peticiones
// manipuladas, límites, interruptor del profe y lo que pasa si cambia el banco.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { makeCleanCopy } from '../../server/lib/dbCopy.js';
import { startTestServer } from '../helpers.js';
import { MONDAY, range, startSolo } from '../cruci-solo-kit.js';

const wrong = (word) => (word[0] === 'A' ? 'E' : 'A') + word.slice(1);

test('sin crucigramas en el servidor, todo responde 404 y /api/me no los anuncia', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  for (const path of ['', '/maps/barrio', '/daily', '/helps', '/plays/barrio-01']) assert.equal((await client.get(`/api/crosswords${path}`)).status, 404, path);
  assert.equal((await client.post('/api/crosswords/plays', { play: 'barrio-01' })).status, 404);
  assert.equal((await client.get('/api/me')).body.notices.crosswords, null);
  const { body } = await client.get('/api/stats');
  assert.equal(body.crosswords, null);
});

test('hace falta sesión', async (t) => {
  const solo = await startSolo(t);
  await solo.fails(solo.client().get('/api/crosswords'), 401, 'unauthorized');
  await solo.fails(solo.client().post('/api/crosswords/plays', { play: 'barrio-01' }), 401, 'unauthorized');
});

test('resumen y mapa de quien empieza: tres mapas abiertos, una zona, y sin secretos', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser({ grade: 2 });
  const home = await solo.ok(ana.client.get('/api/crosswords'));
  assert.deepEqual([home.clues, home.done, home.stars, home.resume, home.sends], ['easy', 0, 0, null, 0]);
  assert.deepEqual(home.maps.map((m) => m.open), [true, true, true, ...Array(9).fill(false)]);
  assert.deepEqual(home.maps.slice(2, 5).map((m) => m.missing), [0, 8, 16]);
  assert.deepEqual(home.maps[0].zones.map((z) => z.open), [true, false, false, false]);
  assert.deepEqual([home.daily.play, home.daily.status, home.daily.nextChestIn], ['d-2026-01-12', 'todo', 7]);
  assert.deepEqual(home.bag, { letter: 0, column: 0, sweep: 0, word: 0 }, 'las ayudas no se regalan');
  const { map, levels } = await solo.ok(ana.client.get('/api/crosswords/maps/barrio'));
  assert.equal(map.id, 'barrio');
  assert.deepEqual([levels.length, levels[0].open, levels[5].open], [20, true, false]);
  assert.deepEqual(Object.keys(levels[0]).sort(), ['expert', 'n', 'open', 'play', 'rows', 'stars', 'started', 'zone']);
  await solo.fails(ana.client.get('/api/crosswords/maps/pirata2'), 404, 'not_found');
});

test('zonas y mapas: cuatro de cinco abren la siguiente zona; ocho terminados, el cuarto mapa; lo cerrado no se abre a mano', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const zone = await solo.fails(ana.client.post('/api/crosswords/plays', { play: 'barrio-06' }), 403, 'locked');
  assert.deepEqual([zone.details.reason, zone.details.missing], ['zone', 4]);
  const map = await solo.fails(ana.client.post('/api/crosswords/plays', { play: 'pirata-01' }), 403, 'locked');
  assert.deepEqual([map.details.reason, map.details.missing], ['map', 8]);
  await solo.fails(ana.client.get(solo.url('barrio-06')), 404, 'not_found');
  await solo.fails(ana.client.post(solo.url('barrio-06', 'word'), { row: 0, word: 'A' }), 404, 'not_found');
  assert.equal(solo.row(ana, 'barrio-06'), undefined);

  solo.mark(ana, range('barrio', 1, 3));
  const fourth = await solo.finish(ana, 'barrio-04');
  assert.deepEqual([fourth.finished.openedZone, fourth.finished.openedMaps, fourth.finished.next], [2, [], 'barrio-05']);
  solo.mark(ana, range('campamento', 1, 3));
  const eighth = await solo.finish(ana, 'barrio-05');
  assert.deepEqual([eighth.finished.openedMaps, eighth.finished.zoneDone, eighth.finished.next], [['pirata'], true, 'barrio-06']);
  await solo.open(ana, 'pirata-01');
});

test('una jugada: bien, mal, letras de más, repetida; las letras buenas se quedan y la solución no viaja', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const { rows } = solo.solution('barrio-01');
  const view = await solo.open(ana, 'barrio-01');
  assert.deepEqual([view.kind, view.map, view.zone, view.n, view.day, view.renewed, view.last], ['map', 'barrio', 1, 1, null, false, null]);
  assert.ok(view.board.rows.every((r) => r.word === null && r.cells.every((c) => c === null)));

  const bad = await solo.word(ana, 'barrio-01', 0, wrong(rows[0]));
  assert.deepEqual(bad.outcome, { type: 'word', status: 'wrong', row: 0, cell: null });
  assert.deepEqual(bad.board.rows[0].cells, [null, ...rows[0].slice(1)]);
  assert.equal(bad.finished, null);
  assert.equal((await solo.word(ana, 'barrio-01', 0, `${rows[0]}A`)).outcome.status, 'length');
  assert.equal((await solo.word(ana, 'barrio-01', 0, rows[0].toLowerCase())).outcome.status, 'right');
  const again = await solo.word(ana, 'barrio-01', 0, 'ZZZ');
  assert.deepEqual([again.outcome.status, again.board.rows[0].by, again.board.rows[0].tries], ['done', 'me', 1]);
});

test('peticiones manipuladas: 400 con su campo, y el tablero no cambia', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  const before = solo.row(ana, 'barrio-01').state;
  const post = (action, body) => ana.client.post(solo.url('barrio-01', action), body);
  for (const body of [{ row: 99, word: 'A' }, { row: -1, word: 'A' }, { row: 1.5, word: 'A' }, { row: '0; DROP', word: 'A' }, { row: 0 }, { row: 0, word: '' }, { row: 0, word: 'A'.repeat(25) }, { row: 0, word: { a: 1 } }, { word: 'A' }]) {
    await solo.fails(post('word', body), 400, 'validation');
  }
  for (const body of [{ kind: 'todo', row: 0, seen: 0 }, { kind: 'letter', row: 99, seen: 0 }, { kind: 'letter', row: 0 }, { kind: 'letter', row: 0, seen: -1 }, { kind: 'letter', row: 0, seen: 0, cell: 99 }, { kind: '__proto__', row: 0, seen: 0 }]) {
    await solo.fails(post('help', body), 400, 'validation');
  }
  await solo.fails(post('secret', { word: '' }), 400, 'validation');
  for (const play of ['barrio-21', 'barrio-1', 'BARRIO-01', 'o-1-001', 'd-2025-12-31', 'd-2026-02-31', 's-1', 's-0', '../x', 'constructor']) {
    const res = await ana.client.post('/api/crosswords/plays', { play });
    assert.ok([403, 404].includes(res.status), `${play}: ${res.status}`);
    assert.equal(solo.row(ana, play), undefined);
  }
  await solo.fails(ana.client.post('/api/crosswords/plays', {}), 400, 'validation');
  await solo.fails(ana.client.post('/api/crosswords/plays', { play: 'barrio-01', again: 'si' }), 400, 'validation');
  assert.equal(solo.row(ana, 'barrio-01').state, before);
  // El de otra persona no se toca: cada uno tiene su jugada.
  const leo = await solo.registerUser();
  await solo.fails(leo.client.get(solo.url('barrio-01')), 404, 'not_found');
});

test('si se pierde la respuesta de la última palabra (o se terminó en otra pestaña), repetirla trae el final', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  const { finished, board } = await solo.finish(ana, 'barrio-01');
  const last = board.rows.length - 1, { coins } = await solo.see(ana, 'barrio-01');
  const seen = [await solo.word(ana, 'barrio-01', last), await solo.help(ana, 'barrio-01', { kind: 'letter', row: 0, seen: 0 }), await solo.secret(ana, 'barrio-01')];
  for (const again of seen) {
    assert.deepEqual([again.finished, again.board.done, again.coins], [null, true, coins], 'no se cobra dos veces');
    assert.deepEqual(again.last, finished, 'con todo lo que hace falta para enseñar el final');
  }
});

test('«a medias» es con algo hecho: abrir uno y salir no lo es', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser(), home = () => solo.ok(ana.client.get('/api/crosswords')), first = async () => (await solo.ok(ana.client.get('/api/crosswords/maps/barrio'))).levels[0].started;
  await solo.open(ana, 'barrio-01');
  assert.deepEqual([(await home()).resume, await first()], [null, false]);
  await solo.word(ana, 'barrio-01', 0, wrong(solo.solution('barrio-01').rows[0]));
  assert.deepEqual([(await home()).resume.play, await first()], ['barrio-01', true], 'un intento ya cuenta');
  await solo.finish(ana, 'barrio-01');
  await solo.open(ana, 'barrio-01', { again: true });
  assert.equal((await home()).resume, null, 'empezar otra vez uno ya hecho, sin escribir nada, tampoco');
});

test('continuar en otro ordenador: lo escrito en uno sale en el otro, y el resumen lo ofrece', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  await solo.word(ana, 'barrio-01', 0);
  const other = solo.client();
  await solo.ok(other.post('/api/auth/login', { username: ana.username, password: ana.password }));
  const home = await solo.ok(other.get('/api/crosswords'));
  assert.deepEqual([home.resume.play, home.resume.kind, home.resume.map, home.resume.n, home.resume.rowsDone, home.resume.rows], ['barrio-01', 'map', 'barrio', 1, 1, 4]);
  const there = await solo.open({ client: other }, 'barrio-01');
  assert.equal(there.board.rows[0].done, true);
  assert.equal(there.renewed, false);
  // Dos pestañas a la vez en la misma fila: una acierta y la otra se entera de que ya estaba.
  const both = await Promise.all([solo.word(ana, 'barrio-01', 1), solo.word({ client: other }, 'barrio-01', 1)]);
  assert.deepEqual(both.map((v) => v.outcome.status).sort(), ['done', 'right']);
  await solo.finish(ana, 'barrio-01');
  assert.equal((await solo.ok(other.get('/api/crosswords'))).resume, null);
});

test('«otra vez» solo vale con uno terminado; a medias se sigue donde estaba', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  await solo.word(ana, 'barrio-01', 0);
  assert.equal((await solo.open(ana, 'barrio-01', { again: true })).board.rows[0].done, true);
  await solo.finish(ana, 'barrio-01');
  const seen = await solo.open(ana, 'barrio-01');
  assert.deepEqual([seen.board.done, seen.last.stars, seen.last.first], [true, 3, true], 'sin «otra vez», enseña el final');
  const fresh = await solo.open(ana, 'barrio-01', { again: true });
  assert.deepEqual([fresh.board.done, fresh.board.rows.some((r) => r.done), fresh.best, fresh.last, fresh.secretPrize], [false, false, { stars: 3, timesDone: 1 }, null, 0]);
  const map = await solo.ok(ana.client.get('/api/crosswords/maps/barrio'));
  assert.deepEqual([map.levels[0].stars, map.levels[0].started, map.map.done], [3, true, 1], 'mientras se repite, sigue contando como hecho');
});

test('pistas: según el curso, según Ajustes, o la otra solo en esa respuesta', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser({ grade: 5 });
  const view = await solo.open(ana, 'barrio-01');
  assert.equal(view.clues, 'hard');
  assert.match(view.board.rows[0].clue, /de reto/);
  const other = await solo.ok(ana.client.get(`${solo.url('barrio-01')}?pistas=easy`));
  assert.deepEqual([other.clues, /fácil/.test(other.board.rows[0].clue)], ['easy', true]);
  assert.equal((await solo.ok(ana.client.get(`${solo.url('barrio-01')}?pistas=todas`))).clues, 'hard');
  await solo.ok(ana.client.patch('/api/me/settings', { crosswordClues: 'easy' }));
  assert.equal((await solo.see(ana, 'barrio-01')).clues, 'easy');
  assert.equal((await ana.client.patch('/api/me/settings', { crosswordClues: 'otra' })).status, 400);
});

test('si el banco cambia, el que estaba a medias empieza de nuevo y el terminado se sigue viendo', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.finish(ana, 'barrio-01');
  await solo.open(ana, 'barrio-02');
  await solo.word(ana, 'barrio-02', 0);
  solo.db.prepare("UPDATE crossword_plays SET state = json_set(state, '$.rev', 'vieja') WHERE state IS NOT NULL").run();
  solo.db.prepare("UPDATE crossword_plays SET result = json_set(result, '$.board.rev', 'vieja') WHERE result IS NOT NULL").run();
  assert.equal((await solo.ok(ana.client.get('/api/crosswords'))).resume, null);
  const old = await solo.word(ana, 'barrio-02', 1);
  assert.deepEqual([old.outcome.status, old.renewed, old.board.rows.some((r) => r.done)], ['length', true, false], 'lo escrito para el otro tablero no se aplica');
  assert.equal((await solo.open(ana, 'barrio-02')).renewed, false, 'ya es el nuevo');
  const done = await solo.open(ana, 'barrio-01');
  assert.deepEqual([done.board.done, done.last.stars], [true, 3]);
});

test('límites por minuto: abrir 60, palabra 90, ayuda 40, secreta 10; luego, 429', async (t) => {
  const solo = await startSolo(t, { rateLimits: true });
  const ana = await solo.registerUser(), leo = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  await solo.open(leo, 'barrio-01');
  const burst = async (action, body, max) => {
    for (let i = 0; i < max; i += 1) assert.equal((await ana.client.post(solo.url('barrio-01', action), body)).status, 200, `${action} ${i}`);
    await solo.fails(ana.client.post(solo.url('barrio-01', action), body), 429, 'rate_limited');
  };
  await burst('secret', { word: 'A' }, 10);
  await burst('help', { kind: 'letter', row: 0, seen: 5 }, 40);
  await burst('word', { row: 0, word: 'A' }, 90);
  for (let i = 1; i < 60; i += 1) await solo.open(ana, 'barrio-01');
  await solo.fails(ana.client.post('/api/crosswords/plays', { play: 'barrio-01' }), 429, 'rate_limited');
  assert.equal((await solo.word(leo, 'barrio-01', 0)).outcome.status, 'right', 'el límite es de cada uno');
});

test('el profe los apaga: no se empieza nada, lo abierto se termina, y al encenderlos sigue todo', async (t) => {
  const solo = await startSolo(t);
  const teacher = await solo.registerUser({ teacher: true });
  const ana = await solo.registerUser();
  solo.setBag(ana, { letter: 1 });
  await solo.open(ana, 'barrio-01');
  await solo.ok(teacher.client.patch('/api/teacher/control', { modes: { crosswords: false } }));
  for (const request of [ana.client.get('/api/crosswords'), ana.client.get('/api/crosswords/maps/barrio'), ana.client.get('/api/crosswords/daily'), ana.client.post('/api/crosswords/plays', { play: 'barrio-01' }),
    ana.client.post('/api/crosswords/helps/buy', { kind: 'sweep', requestId: 'compra-0001' })]) {
    const error = await solo.fails(request, 403, 'locked');
    assert.deepEqual([error.details.reason, error.details.mode], ['mode_off', 'crosswords']);
  }
  await solo.see(ana, 'barrio-01');
  await solo.help(ana, 'barrio-01', { kind: 'letter', row: 0, seen: 0 });
  let last;
  for (let row = 0; row < 4; row += 1) last = await solo.word(ana, 'barrio-01', row);
  assert.equal(last.finished.stars, 3);
  await solo.ok(teacher.client.patch('/api/teacher/control', { modes: { crosswords: true } }));
  assert.equal((await solo.ok(ana.client.get('/api/crosswords'))).done, 1);
});

test('exportar trae sus crucigramas sin soluciones; borrar la cuenta no deja nada', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.finish(ana, 'barrio-01');
  await solo.open(ana, 'barrio-02');
  const headers = await solo.adultHeaders(ana.client);
  const { text, body } = await ana.client.get('/api/adults/export', headers);
  assert.equal(body.tables.crossword_plays.length, 2);
  assert.ok(body.tables.crossword_help_log.length >= 1);
  for (const word of solo.solution('barrio-02').rows) assert.equal(text.includes(word), false);
  await solo.ok(ana.client.post('/api/adults/delete-account', { password: ana.password }, headers));
  for (const table of ['crossword_plays', 'crossword_helps', 'crossword_help_log']) assert.equal(solo.db.prepare(`SELECT COUNT(*) FROM ${table} WHERE user_id = ?`).pluck().get(ana.id), 0, table);
});

test('copia de seguridad: restaurada en otro servidor, sigue por donde iba, con sus ayudas y sus estrellas', async (t) => {
  const solo = await startSolo(t);
  const ana = await solo.registerUser();
  await solo.finish(ana, 'barrio-01');
  await solo.open(ana, 'barrio-02');
  await solo.word(ana, 'barrio-02', 0);
  const bag = solo.bag(ana), dir = join(solo.root, 'restaurada'), target = join(dir, basename(solo.db.name));
  mkdirSync(dir);
  makeCleanCopy({ source: solo.db.name, target, dir });
  const other = await startSolo(t, { config: { DATA_DIR: dir } });
  const client = other.client();
  await other.ok(client.post('/api/auth/login', { username: ana.username, password: ana.password }));
  const home = await other.ok(client.get('/api/crosswords'));
  assert.deepEqual([home.done, home.stars, home.resume.play, home.resume.rowsDone, home.bag], [1, 3, 'barrio-02', 1, bag]);
  assert.equal((await other.finish({ client, id: ana.id }, 'barrio-02')).finished.first, true);
});

test('perfil y estadísticas: sus marcas, y en un perfil ajeno solo si son amigos', async (t) => {
  const solo = await startSolo(t, { now: MONDAY });
  const ana = await solo.registerUser(), leo = await solo.registerUser();
  await solo.finish(ana, 'barrio-01');
  await solo.finish(ana, 'd-2026-01-12');
  const { crosswords } = await solo.ok(ana.client.get('/api/stats'));
  assert.deepEqual(crosswords, { done: 1, stars: 3, maps: 0, secrets: 0, clean: 2, dailyTotal: 1, dailyStreak: 1, bestDailyStreak: 1, online: 0, wins: 0, giants: 0, crowns: 0 });
  assert.equal(solo.services.profile.get(leo, ana.username).crosswords, null);
  assert.equal(solo.services.profile.get(ana, ana.username).crosswords.done, 1);
});
