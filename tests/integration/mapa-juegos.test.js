// El mapa de juegos por la API (docs/MAPA-JUEGOS.md): favoritos, último, «Nuevo», el crucigrama a medias y «Hoy jugamos a esto», con quien intenta
// colarse, la caducidad y la vuelta a la versión publicada (TG_PUBLICADA=/su/carpeta).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fails, newGroup, newStudent, newTeacher, ok } from '../clases-kit.js';
import { startSolo } from '../cruci-solo-kit.js';
import { startTestServer } from '../helpers.js';

const NONE = { favorites: [], last: null, inside: null, fresh: ['torres', 'birds'], crossword: null, featured: [] };
const menuOf = async (who) => (await ok(who.client.get('/api/me'))).notices.gamesMenu;
const fav = (who, gameId, on) => who.client.put('/api/games-menu/favorites', { gameId, on });
const visit = (who, gameId) => who.client.post('/api/games-menu/visit', { gameId });
const put = (who, group, body) => who.client.put(`/api/games-menu/featured/${group.id}`, body);

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  return srv;
}

test('favoritos y último juego: en la cuenta, iguales en otro ordenador, y repetir no cambia nada', async (t) => {
  const srv = await start(t), ana = await srv.registerUser(), leo = await srv.registerUser();
  assert.deepEqual(await menuOf(ana), NONE);
  for (let i = 0; i < 2; i++) assert.deepEqual((await ok(fav(ana, 'classics', true))).gamesMenu.favorites, ['classics']);
  await ok(fav(ana, 'trivia', true));
  await ok(visit(ana, 'classics'));
  assert.deepEqual((await ok(visit(ana, 'crosswords'))).gamesMenu, { ...NONE, favorites: ['classics', 'trivia'], last: 'crosswords' });
  assert.deepEqual(await menuOf({ client: await srv.login(ana.username) }), { ...NONE, favorites: ['classics', 'trivia'], last: 'crosswords' });
  for (let i = 0; i < 2; i++) assert.deepEqual((await ok(fav(ana, 'classics', false))).gamesMenu.favorites, ['trivia']);
  assert.deepEqual(await menuOf(leo), NONE, 'lo de cada uno es suyo');
  // apagado por el profe se conserva: lo esconde la pantalla, y vuelve al encenderlo
  srv.services.control.update(ana.id, { modes: { crosswords: false } });
  assert.equal((await menuOf(ana)).last, 'crosswords');
  const { tables } = srv.services.accountData.exportUser(ana.id);
  assert.ok(tables.user_kv.some(({ key }) => key === 'games:menu'), 'sale en la descarga de sus datos');
  srv.services.accountData.deleteUser(ana.id);
  assert.deepEqual(srv.services.accountData.remainingRows(ana.id), {});
});

test('en Clásicos se recuerda también cuál: una pestaña anterior no lo dice y no lo borra, y otro juego lo quita', async (t) => {
  const srv = await start(t), ana = await srv.registerUser(), seen = async (body) => { const { last, inside } = (await ok(ana.client.post('/api/games-menu/visit', body))).gamesMenu; return [last, inside]; };
  assert.deepEqual(await seen({ gameId: 'classics' }), ['classics', null]);
  assert.deepEqual(await seen({ gameId: 'classics', inside: 'chess' }), ['classics', 'chess']);
  assert.deepEqual(await seen({ gameId: 'classics' }), ['classics', 'chess']);
  for (const inside of ['fantasma', '__proto__', 7, {}, null]) assert.deepEqual(await seen({ gameId: 'classics', inside }), ['classics', 'chess']);
  assert.deepEqual(await seen({ gameId: 'classics', inside: 'draw' }), ['classics', 'draw']);
  assert.deepEqual(await seen({ gameId: 'trivia', inside: 'chess' }), ['trivia', null]);
  assert.deepEqual(await seen({ gameId: 'classics' }), ['classics', null]);
  srv.services.users.setData(ana.id, 'games:menu', { favs: [], seen: [], last: 'classics' });       // guardado por la versión anterior
  assert.deepEqual([(await menuOf(ana)).last, (await menuOf(ana)).inside], ['classics', null]);
});

test('peticiones que no valen: sin sesión, juegos que no existen y datos raros', async (t) => {
  const srv = await start(t), ana = await srv.registerUser(), nobody = { client: srv.client() };
  await fails(fav(nobody, 'trivia', true), 401, 'unauthorized');
  await fails(visit(nobody, 'trivia'), 401, 'unauthorized');
  for (const id of ['torres-falsas', '__proto__', 'constructor']) { await fails(fav(ana, id, true), 404, 'not_found'); await fails(visit(ana, id), 404, 'not_found'); }
  for (const id of [undefined, null, 7, [], {}, '', 'x'.repeat(50)]) await fails(visit(ana, id), 400, 'validation');
  for (const on of [undefined, 'si', 1]) await fails(fav(ana, 'trivia', on), 400, 'validation');
  // lo guardado a mano o por otra versión no rompe la pantalla de entrar
  for (const odd of [7, 'hola', { favs: 'x', seen: 3, last: {} }, { favs: [1, 'fantasma', 'trivia'], last: 'fantasma' }]) {
    srv.services.users.setData(ana.id, 'games:menu', odd);
    assert.deepEqual(await menuOf(ana), { ...NONE, favorites: odd.favs?.includes?.('trivia') ? ['trivia'] : [] });
  }
  await ok(fav(ana, 'classics', true));
  assert.deepEqual(srv.services.users.getData(ana.id, 'games:menu').favs, ['fantasma', 'trivia', 'classics'], 'un juego que este servidor no conoce se guarda por si vuelve');
});

test('el crucigrama a medias: al escribir algo, no al abrirlo; se va al terminarlo', async (t) => {
  const solo = await startSolo(t), ana = await solo.registerUser();
  await solo.open(ana, 'barrio-01');
  assert.equal((await menuOf(ana)).crossword, null);
  await solo.word(ana, 'barrio-01', 0);
  const { crossword } = await menuOf(ana);
  assert.deepEqual([crossword.play, crossword.kind, crossword.rowsDone], ['barrio-01', 'map', 1]);
  assert.deepEqual(crossword, (await ok(ana.client.get('/api/crosswords'))).resume, 'lo mismo que dice su inicio');
  await solo.finish(ana, 'barrio-01');
  assert.equal((await menuOf(ana)).crossword, null);
});

test('«Hoy jugamos a esto»: lo pone y lo quita el profe de esa clase, y les llega al momento solo a los suyos', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), group = await newGroup(profe), other = await newGroup(profe, { name: '4.º A' });
  const ana = await newStudent(srv, group), leo = await newStudent(srv, other), ws = await srv.connectWs({ client: ana.client }), wsLeo = await srv.connectWs({ client: leo.client });
  const today = (await ok(ana.client.get('/api/me'))).day, featured = [{ groupId: group.id, groupName: '3.º B', gameId: 'classics', lastDay: today }];
  const { classes } = await ok(put(profe, group, { gameId: 'classics' }));
  assert.deepEqual(classes.map((c) => [c.groupId, c.memberCount, c.featured]), [[group.id, 1, { gameId: 'classics', lastDay: today }], [other.id, 1, null]]);
  assert.deepEqual((await ws.waitFor('games_featured')).featured, featured);
  assert.deepEqual((await menuOf(ana)).featured, featured);
  assert.deepEqual((await menuOf(leo)).featured, []);
  assert.deepEqual((await menuOf(profe)).featured, featured, 'el profe ve lo que tiene puesto');
  await ok(put(profe, group, { gameId: 'trivia' }));
  assert.deepEqual((await menuOf(ana)).featured.map(({ gameId }) => gameId), ['trivia'], 'uno por clase: el nuevo sustituye al de antes');
  for (let i = 0; i < 2; i++) assert.equal((await ok(profe.client.delete(`/api/games-menu/featured/${group.id}`))).classes[0].featured, null);
  await ws.waitFor('games_featured', { where: (msg) => !msg.featured.length });
  assert.deepEqual((await menuOf(ana)).featured, []);
  assert.equal(wsLeo.messages.some(({ t: type }) => type === 'games_featured'), false);
});

test('quién puede y qué se puede destacar', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), otro = await newTeacher(srv), group = await newGroup(profe), ana = await newStudent(srv, group);
  await fails(put(ana, group, { gameId: 'trivia' }), 403, 'teacher_required');
  await fails(ana.client.get('/api/games-menu/featured'), 403, 'teacher_required');
  await fails(ana.client.delete(`/api/games-menu/featured/${group.id}`), 403, 'teacher_required');
  await fails(put({ client: srv.client() }, group, { gameId: 'trivia' }), 401, 'unauthorized');
  await fails(put(otro, group, { gameId: 'trivia' }), 404, 'not_found');
  await fails(otro.client.delete(`/api/games-menu/featured/${group.id}`), 404, 'not_found');
  for (const days of [0, 3, 30, '1', 'siempre']) await fails(put(profe, group, { gameId: 'trivia', days }), 400, 'validation');
  await fails(put(profe, group, { gameId: 'fantasma' }), 404, 'not_found');
  await fails(put(profe, group, { gameId: 'crosswords' }), 404, 'not_found');      // este servidor no tiene crucigramas
  srv.services.control.update(profe.id, { modes: { classics: false } });
  assert.equal((await fails(put(profe, group, { gameId: 'classics' }), 403, 'locked')).details.reason, 'mode_off');
  assert.deepEqual((await menuOf(ana)).featured, []);
  // el profe deja de serlo: lo suyo ya no sale; al salir de la clase, tampoco
  await ok(put(profe, group, { gameId: 'trivia', days: 7 }));
  srv.services.users.setTeacher(profe.id, false);
  assert.deepEqual((await menuOf(ana)).featured, []);
  srv.services.users.setTeacher(profe.id, true);
  assert.equal((await menuOf(ana)).featured.length, 1);
  await ok(ana.client.delete(`/api/groups/mine/${group.id}`));
  assert.deepEqual((await menuOf(ana)).featured, []);
});

test('se quita solo: hoy, hasta mañana o una semana, y nunca más', async (t) => {
  const srv = await start(t);
  srv.setNow('2027-01-11T10:00:00Z');
  const profe = await newTeacher(srv), groups = [];
  for (const days of [1, 2, 7]) { const group = await newGroup(profe); groups.push([days, group, await newStudent(srv, group)]); await ok(put(profe, group, { gameId: 'trivia', days })); }
  const seen = async () => { const out = []; for (const [days, , who] of groups) if ((await menuOf(who)).featured.length) out.push(days); return out; };
  for (const [at, left] of [['2027-01-11T22:59:00Z', [1, 2, 7]], ['2027-01-11T23:01:00Z', [2, 7]], ['2027-01-12T23:01:00Z', [7]], ['2027-01-17T22:59:00Z', [7]], ['2027-01-17T23:01:00Z', []]]) {
    srv.setNow(at);
    assert.deepEqual(await seen(), left, at);
  }
  assert.deepEqual((await ok(profe.client.get('/api/games-menu/featured'))).classes.map(({ featured }) => featured), [null, null, null]);
  await ok(put(profe, groups[0][1], { gameId: 'trivia' }));
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM class_featured_games').pluck().get(), 1, 'al poner otro se limpian los caducados');
});

test('entrar en una clase, salir, que le echen o que la borren: lo destacado se pone y se quita al momento', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), group = await newGroup(profe), other = await newGroup(profe, { name: '4.º A' }), ana = await newStudent(srv, group);
  await ok(put(profe, group, { gameId: 'classics' })); await ok(put(profe, other, { gameId: 'trivia' }));
  const ws = await srv.connectWs({ client: ana.client }), told = async (ids) => { await ws.waitFor('games_featured', { where: (msg) => msg.featured.map(({ groupId }) => groupId).sort().join() === ids.sort().join() }); ws.messages.length = 0; };
  assert.equal((await ana.client.post('/api/groups/join', { code: other.code })).status, 200); await told([group.id, other.id]);
  await ok(profe.client.delete(`/api/groups/${other.id}/members/${ana.id}`)); await told([group.id]);
  assert.equal((await ana.client.post('/api/groups/join', { code: other.code })).status, 200); await told([group.id, other.id]);
  assert.ok((await profe.client.delete(`/api/groups/${group.id}`)).status < 300); await told([other.id]);
  assert.ok((await ana.client.delete(`/api/groups/mine/${other.id}`)).status < 300); await told([]);
});

const { TG_PUBLICADA } = process.env;
test('nueva → publicada → nueva con los mismos datos: la publicada funciona y al volver sigue todo', { skip: !TG_PUBLICADA && 'sin TG_PUBLICADA' }, async (t) => {
  const older = await import(new URL('tests/helpers.js', `file://${TG_PUBLICADA}/`)), dir = mkdtempSync(join(tmpdir(), 'tg-mapa-')), config = { DATA_DIR: dir };
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let srv = await startTestServer({ config });
  const profe = await newTeacher(srv), group = await newGroup(profe), ana = await newStudent(srv, group);
  await ok(fav(ana, 'classics', true)); await ok(visit(ana, 'classics')); await ok(put(profe, group, { gameId: 'classics', days: 7 }));
  const before = await menuOf(ana);
  await srv.close();
  srv = await older.startTestServer({ config });
  try {
    assert.deepEqual(srv.ctx.loader.errors, []);
    const client = await srv.login(ana.username), me = await ok(client.get('/api/me'));
    if (!('gamesMenu' in me.notices)) assert.equal((await client.post('/api/games-menu/visit', { gameId: 'trivia' })).status, 404);
    assert.equal((await ok((await srv.login(profe.username)).get('/api/groups'))).groups[0].id, group.id);
  } finally { await srv.close(); }
  srv = await startTestServer({ config });
  try { assert.deepEqual(await menuOf({ client: await srv.login(ana.username) }), before); } finally { await srv.close(); }
});
