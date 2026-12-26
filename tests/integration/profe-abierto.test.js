// La cuenta de profe lo tiene todo abierto para poder enseñarlo (docs/CONTROL.md §1.6): es un permiso que se calcula, no un regalo. Aquí, que abre
// lo que tiene que abrir, que no se guarda ni se cuenta nada como suyo, que se quita solo y que a un alumno no le cambia ni una coma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, DEFAULT_EQUIPPED } from '../../shared/catalog.js';
import { ADVENTURE } from '../../shared/constants.js';
import { CROSSWORD_MAPS, giantFrame } from '../../shared/crosswords.js';
import { GUIDES } from '../../shared/guides.js';
import { FIRST_MAPS } from '../../tools/crosswords/bank.mjs';
import { startSolo, range } from '../cruci-solo-kit.js';
import { newTeacher } from '../clases-kit.js';
import { LEAVE } from '../escalera-kit.js';
import { fails, ok, playToEnd, startGame } from '../solo-kit.js';
import { privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';
import { TEST_PACKS, configOf, ok as boardOk, fails as boardFails, startBoardServer } from '../tablero-kit.js';

const LAST = FIRST_MAPS.at(-1), FIRST = CROSSWORD_MAPS[0].id;
const PACK_IDS = ['alfa', 'beta', 'gamma', 'delta', 'nivel', 'estrellas', 'racha', 'logro'];
const PAID_FRAME = CATALOG.frame.find((item) => item.obtain.type === 'coins').id;
/** Uno de cada tipo por cada forma de conseguirlo: monedas, gemas, nivel, liga, logro, cofre, gigante. */
const ONE_OF_EACH = [...new Map(Object.entries(CATALOG).flatMap(([kind, items]) => items.map((item) => [`${kind}:${item.obtain.type}`, { kind, id: item.id }]))).values()];
const start = (t, opts) => startSolo(t, { specials: [FIRST, LAST], ...opts });
const get = (who, path) => ok(who.client.get(path));
const play = (who, id, extra) => who.client.post('/api/crosswords/plays', { play: id, ...extra });
const equip = (who, kind, id) => who.client.post('/api/inventory/equip', { kind, id });
const choose = (who, id) => who.client.post('/api/guides/choose', { id });
const flags = (value, found = []) => {      // rutas de cualquier `byTeacher` u `openPacks` que haya en una respuesta
  for (const [key, child] of Object.entries(value ?? {})) {
    if (key === 'byTeacher' || key === 'openPacks') found.push(key); else if (child && typeof child === 'object') flags(child, found);
  }
  return found;
};
/** Todo lo que la base guarda de una cuenta como suyo. */
const holdings = (srv, { id }) => {
  const rows = (sql) => srv.db.prepare(sql).all(id);
  return {
    packs: rows('SELECT pack_id FROM owned_packs WHERE user_id = ? ORDER BY 1'), items: rows('SELECT kind, item_id FROM owned_items WHERE user_id = ? ORDER BY 1, 2'),
    guides: rows('SELECT guide_id FROM owned_guides WHERE user_id = ? ORDER BY 1'), achievements: rows('SELECT achievement_id FROM achievements_state WHERE user_id = ? AND unlocked_at IS NOT NULL ORDER BY 1'),
    counters: rows('SELECT key, value FROM user_counters WHERE user_id = ? ORDER BY 1'), stars: rows('SELECT pack_id, level, stars FROM adventure_progress WHERE user_id = ?'),
    crosswords: rows('SELECT play, stars FROM crossword_plays WHERE user_id = ?'), purchases: rows('SELECT item_id FROM purchases WHERE user_id = ?'),
    wallet: rows('SELECT coins, gems, xp, trophies FROM users WHERE id = ?'),
  };
};

test('una cuenta de profe recién hecha lo ve todo abierto, y sigue contando solo lo suyo', async (t) => {
  const solo = await start(t);
  const who = await solo.registerUser();
  await get(who, '/api/me');
  const before = holdings(solo, who), plain = { me: (await get(who, '/api/me')).user, packs: await get(who, '/api/packs'), inventory: await get(who, '/api/inventory'), profile: (await get(who, `/api/profile/${who.username}`)), adventure: await get(who, '/api/adventure') };
  solo.services.users.setTeacher(who.id, true);      // al momento, con la misma sesión

  const packs = await get(who, '/api/packs');
  assert.deepEqual(packs.packs.map((p) => [p.id, p.owned, p.byTeacher ?? false]), PACK_IDS.map((id) => [id, true, !['alfa', 'beta'].includes(id)]));
  assert.equal(packs.packs.every((p) => p.unlockProgress.owned), true);
  assert.deepEqual(packs.totals, plain.packs.totals, 'los totales, los de antes');
  assert.equal((await get(who, '/api/packs/delta')).pack.byTeacher, true);

  const map = await get(who, '/api/adventure');
  assert.deepEqual(map.totals, plain.adventure.totals);
  for (const planet of map.planets) {
    assert.deepEqual([planet.owned, planet.nextLevel, planet.stars, planet.levelsCleared, planet.bossBeaten], [true, 1, 0, 0, false]);
    assert.deepEqual(planet.levels.map((l) => [l.unlocked, l.cleared]), planet.levels.map(() => [true, false]), 'abierto no es hecho');
  }
  const own = map.planets.find((p) => p.packId === 'alfa');
  assert.deepEqual([own.byTeacher, own.levels[0].byTeacher, own.levels[1].byTeacher], [undefined, undefined, true]);

  const inventory = await get(who, '/api/inventory');
  assert.deepEqual(inventory.counts, plain.inventory.counts);
  for (const [kind, items] of Object.entries(inventory.items)) {
    for (const item of items) assert.deepEqual([item.owned, item.state, item.canAfford, item.byTeacher ?? false], [true, 'owned', false, item.obtain.type !== 'free'], `${kind}:${item.id}`);
  }
  const { guides, pending } = await get(who, '/api/guides');
  assert.deepEqual(guides.map((g) => [g.id, g.owned, g.byTeacher ?? false]), GUIDES.map((g) => [g.id, true, g.id !== 'lumi']));
  assert.equal(pending, null, 'no hay nada que celebrar: no se le ha dado ninguno');

  const cross = await get(who, '/api/crosswords');
  for (const m of cross.maps) {
    assert.deepEqual([m.open, m.missing, m.done, m.stars, m.byTeacher ?? false], [true, 0, 0, 0, m.order > 3], m.id);
    assert.deepEqual(m.zones, [1, 2, 3, 4].map((zone) => ({ zone, open: true, ...((m.order > 3 || zone > 1) && { byTeacher: true }), done: 0 })));
  }
  const last = cross.maps.at(-1);
  assert.deepEqual(last.giant, { play: `g-${LAST}`, open: true, byTeacher: true, started: false, stars: 0, missing: 0 });
  assert.deepEqual(last.expert, { open: true, byTeacher: true, crowns: 0, missing: 0 });
  const levels = (await get(who, `/api/crosswords/maps/${LAST}`)).levels;
  assert.equal(levels.every((l) => l.open && l.expert && !l.expert.crown), true);

  // «me», perfil y estadísticas: lo suyo de verdad
  const { user } = await get(who, '/api/me');
  assert.deepEqual(user.openPacks, PACK_IDS);
  const { openPacks, ...rest } = user;
  assert.deepEqual(rest, { ...plain.me, isTeacher: true });
  assert.deepEqual(await get(who, `/api/profile/${who.username}`), plain.profile);
  assert.deepEqual(holdings(solo, who), before, 'no se ha guardado nada');
});

test('juega un planeta de pago, el último jefe, la zona 4 del último mapa, un gigante y un experto; solo cuenta lo que hace', async (t) => {
  const solo = await start(t);
  const who = await newTeacher(solo);
  await get(who, '/api/me');
  const before = holdings(solo, who);

  await startGame(who.client, { mode: 'classic', packIds: ['gamma', 'delta', 'nivel', 'estrellas', 'racha', 'logro'], difficulty: 1 });
  await ok(who.client.post('/api/games/current/abandon'));
  for (const mode of ['timeattack', 'survival', 'ladder']) {
    await startGame(who.client, { mode, packIds: ['delta'], difficulty: 1, formats: 2 });
    await ok(who.client.post('/api/games/current/abandon', LEAVE));
  }
  assert.equal((await fails(who.client.post('/api/games', { mode: 'classic', packIds: ['gamma'], trial: true }), 409, 'already_owned')).details.packId, 'gamma', 'la prueba del día no se gasta');

  assert.deepEqual(holdings(solo, who).packs, before.packs);
  assert.deepEqual(holdings(solo, who).achievements, before.achievements, 'jugar planetas que no son suyos no le da ningún logro');

  const boss = await startGame(who.client, { mode: 'adventure', packId: 'logro', level: ADVENTURE.levelsPerPlanet, difficulty: 1 });
  const { end } = await playToEnd(who.client, boss.question);
  assert.equal(end.summary.adventure.boss, true);
  assert.equal(end.summary.adventure.passed, true);
  const planet = (await get(who, '/api/adventure/logro')).planet;
  assert.deepEqual([planet.levelsCleared, planet.bossBeaten, planet.nextLevel, planet.byTeacher], [1, true, 1, true], 'el jefe, hecho; los de antes, abiertos y sin hacer');

  const zone4 = await solo.finish(who, `${LAST}-16`);
  assert.equal(zone4.finished.next, `${LAST}-17`, 'el siguiente, aunque no haya hecho las zonas de antes');
  const giant = await solo.finish(who, `g-${LAST}`);
  assert.equal(giant.finished.frame, giantFrame(LAST), 'el marco del gigante, ganado de verdad');
  assert.equal((await solo.finish(who, `x-${LAST}-20`)).finished.crown.count, 1);
  const opened = await solo.open(who, `${FIRST}-20`);
  await solo.word(who, `${FIRST}-20`, 0);
  assert.equal((await get(who, '/api/crosswords')).resume.play, opened.play);

  const now = holdings(solo, who);
  assert.deepEqual(now.packs.map((row) => row.pack_id), ['alfa', 'beta', 'estrellas', 'nivel'], 'suyos, los que se ha ganado con ese nivel y esas estrellas; los demás, ni jugándolos');
  assert.deepEqual(now.guides, before.guides);
  assert.deepEqual(now.purchases, []);
  const got = now.achievements.map((row) => row.achievement_id);
  assert.equal(got.includes('primer-planeta'), true, 'por esos dos que se ha ganado');
  for (const id of ['planetas-10', 'primera-compra']) assert.equal(got.includes(id), false, id);
  const earned = solo.db.prepare("SELECT source FROM owned_items WHERE user_id = ? AND source <> 'free'").pluck().all(who.id);
  assert.equal(earned.every((source) => /^(level_\d+|crossword_giant)$/.test(source)), true, `objetos, solo los de subir de nivel y el del gigante: ${earned}`);
  assert.equal(now.items.some((row) => row.item_id === giantFrame(LAST)), true);
});

test('un crucigrama terminado no le anuncia que se abre lo que ya tenía abierto', async (t) => {
  const solo = await start(t), who = await newTeacher(solo);
  solo.mark(who, [...range(FIRST, 1, 3), ...range(CROSSWORD_MAPS[1].id, 1, 4)]);
  const { finished } = await solo.finish(who, `${FIRST}-04`);
  assert.deepEqual([finished.openedZone, finished.openedMaps, finished.zoneDone, finished.next], [null, [], false, `${FIRST}-05`]);
  solo.mark(who, range(FIRST, 5, 19));
  const last = (await solo.finish(who, `${FIRST}-20`)).finished;
  assert.deepEqual([last.zoneDone, last.mapDone, last.openedGiant, last.openedExpert, last.rewards.gems > 0], [true, true, null, null, true], 'el mapa sí está completo, con su premio');
});

test('se pone lo que quiere sin que sea suyo, no gasta monedas en lo que ya tiene abierto, y lo que se gasta se sigue comprando', async (t) => {
  const solo = await start(t);
  const who = await newTeacher(solo);
  solo.services.wallet.addCoins(who.id, 50_000, 'test');
  solo.services.wallet.addGems(who.id, 5_000, 'test');
  await get(who, '/api/me');
  const before = holdings(solo, who);
  for (const { kind, id } of ONE_OF_EACH) assert.equal((await ok(equip(who, kind, id))).equipped[kind], id);
  for (const { id } of GUIDES) assert.equal((await ok(choose(who, id))).equipped.guide, id);
  await fails(equip(who, 'frame', 'no-existe'), 404, 'not_found');
  await fails(choose(who, 'no-existe'), 404, 'not_found');

  const shop = await get(who, '/api/shop');
  assert.deepEqual(shop.packs.map((p) => [p.owned, p.state, p.canAfford]), shop.packs.map(() => [true, 'owned', false]));
  assert.equal(shop.packs.find((p) => p.id === 'gamma').byTeacher, true);
  assert.deepEqual([shop.offer.owned, shop.offer.byTeacher, shop.offer.canAfford], [true, true, false]);
  assert.deepEqual(shop.guides.map((g) => [g.id, g.owned, g.byTeacher, g.canAfford]), [['tuerca', true, true, false]]);
  for (const order of [{ kind: 'pack', id: 'gamma' }, { kind: 'pack', id: 'delta' }, { kind: 'frame', id: PAID_FRAME }, { kind: 'guide', id: 'tuerca' }]) {
    assert.equal((await fails(who.client.post('/api/shop/buy', order), 409, 'already_owned')).details.reason, 'by_teacher');
  }
  await fails(who.client.post('/api/shop/buy', { kind: 'pack', id: 'no-existe' }), 404, 'not_found');
  assert.deepEqual(holdings(solo, who), before, 'ni un objeto, ni una moneda, ni un logro');

  await ok(who.client.post('/api/shop/buy', { kind: 'powerup', id: 'fifty', qty: 2 }));
  await ok(who.client.post('/api/shop/buy', { kind: 'chest', id: 'gold' }));
  assert.equal(solo.services.chests.lockedPaidPackIds(who.id).length, 2, 'en los cofres le siguen saliendo planetas que no son suyos');
  const [chest] = (await get(who, '/api/inventory')).chests;
  await ok(who.client.post(`/api/inventory/chests/${chest.id}/open`));
});

test('al dejar de ser profe vuelve a tener solo lo suyo, sin errores; y al volver a serlo se abre otra vez', async (t) => {
  const solo = await start(t);
  const who = await solo.registerUser({ avatar: 'lumi' });
  const mine = CATALOG.title.find((item) => item.obtain.type !== 'free').id;
  solo.services.inventory.grantItem(who.id, 'title', mine, 'test');
  solo.services.packs.addOwned(who.id, 'gamma', 'test');
  const headers = await solo.adultHeaders(who.client);
  const setTeacher = async (enabled) => assert.deepEqual(await ok(who.client.patch('/api/adults/teacher', { enabled }, headers)), { teacher: { enabled } });
  await setTeacher(true);
  await ok(equip(who, 'title', mine));
  await ok(equip(who, 'frame', PAID_FRAME));
  await ok(equip(who, 'theme', CATALOG.theme.find((item) => item.obtain.type !== 'free').id));
  await ok(choose(who, 'suspiro'));
  await solo.finish(who, `${LAST}-20`);
  await solo.open(who, `g-${FIRST}`);
  await solo.word(who, `g-${FIRST}`, 0);
  await playToEnd(who.client, (await startGame(who.client, { mode: 'adventure', packId: 'delta', level: 10, difficulty: 1 })).question);
  await startGame(who.client, { mode: 'classic', packIds: ['delta'], difficulty: 1 });
  const { coins } = (await get(who, '/api/me')).user;

  const MINE = ['alfa', 'beta', 'gamma', 'nivel', 'estrellas'];      // con ese jefe ha subido de nivel y ha reunido estrellas de verdad: esos dos, suyos

  await setTeacher(false);
  let { user } = await get(who, '/api/me');
  assert.deepEqual(user.equipped, { ...DEFAULT_EQUIPPED, title: mine, guide: 'lumi' }, 'lo suyo puesto se queda; lo demás, lo de siempre');
  assert.deepEqual([user.isTeacher, user.openPacks, user.ownedPacks, user.coins], [false, undefined, MINE, coins]);
  const view = await get(who, '/api/packs');
  assert.deepEqual(view.packs.filter((p) => p.owned).map((p) => p.id).sort(), [...MINE].sort());
  const cross = await get(who, '/api/crosswords');
  assert.deepEqual([cross.maps.map((m) => m.open).filter(Boolean).length, cross.maps.at(-1).done, cross.done, cross.resume], [3, 1, 1, null]);
  for (const path of ['/api/shop', '/api/inventory', '/api/guides', '/api/adventure', '/api/online', `/api/crosswords/maps/${LAST}`]) assert.deepEqual(flags(await get(who, path)), [], path);

  // la partida que tenía en marcha se termina; otra igual, no
  await playToEnd(who.client, (await get(who, '/api/games/current')).question);
  await fails(who.client.post('/api/games', { mode: 'classic', packIds: ['delta'] }), 403, 'locked');
  await fails(who.client.post('/api/games', { mode: 'adventure', packId: 'gamma', level: 2 }), 403, 'locked');
  for (const id of [`${LAST}-20`, `${LAST}-01`, `g-${FIRST}`, `x-${FIRST}-01`]) await fails(play(who, id), 403, 'locked');
  await fails(play(who, `${LAST}-20`, { again: true }), 403, 'locked');
  await fails(equip(who, 'frame', PAID_FRAME), 403, 'locked');
  await fails(choose(who, 'suspiro'), 403, 'locked');
  await ok(play(who, `${FIRST}-01`));
  assert.equal((await get(who, '/api/adventure/delta')).planet.stars > 0, true, 'lo que hizo sigue hecho');

  await setTeacher(true);
  ({ user } = await get(who, '/api/me'));
  assert.deepEqual([user.equipped.frame, user.equipped.guide], [DEFAULT_EQUIPPED.frame, 'lumi']);
  assert.equal((await solo.see(who, `g-${FIRST}`)).board.rows[0].done, true, 'su gigante a medias seguía ahí');
  await ok(play(who, `g-${FIRST}`));
});

test('un alumno sigue con todo cerrado, y ninguna respuesta suya lleva los campos nuevos', async (t) => {
  const solo = await start(t);
  const teacher = await newTeacher(solo), pupil = await solo.registerUser();
  await ok(teacher.client.get('/api/me'));
  for (const path of ['/api/me', '/api/packs', '/api/packs/gamma', '/api/shop', '/api/inventory', '/api/guides', '/api/adventure', '/api/adventure/gamma', '/api/online', '/api/crosswords', `/api/crosswords/maps/${LAST}`,
    '/api/games/overview', '/api/stats', `/api/profile/${teacher.username}`]) assert.deepEqual(flags(await get(pupil, path)), [], path);
  assert.deepEqual((await get(pupil, '/api/packs')).packs.filter((p) => p.owned).map((p) => p.id), ['alfa', 'beta']);

  await fails(pupil.client.post('/api/games', { mode: 'classic', packIds: ['gamma'] }), 403, 'locked');
  await fails(pupil.client.post('/api/games', { mode: 'adventure', packId: 'gamma', level: 1 }), 403, 'locked');
  await fails(pupil.client.post('/api/games', { mode: 'adventure', packId: 'alfa', level: 2 }), 403, 'locked');
  assert.deepEqual((await solo.fails(play(pupil, `${LAST}-01`), 403, 'locked')).details, { reason: 'map', missing: 72 });
  assert.deepEqual((await solo.fails(play(pupil, `${FIRST}-20`), 403, 'locked')).details, { reason: 'zone', missing: 12 });
  assert.deepEqual((await solo.fails(play(pupil, `g-${LAST}`), 403, 'locked')).details, { reason: 'giant', missing: 20 });
  assert.deepEqual((await solo.fails(play(pupil, `x-${FIRST}-01`), 403, 'locked')).details, { reason: 'expert', missing: 20 });
  await fails(equip(pupil, 'frame', PAID_FRAME), 403, 'locked');
  await fails(choose(pupil, 'suspiro'), 403, 'locked');
  await fails(pupil.client.post('/api/shop/buy', { kind: 'pack', id: 'nivel' }), 403, 'locked');
  solo.services.wallet.addCoins(pupil.id, 100, 'test');
  await ok(pupil.client.post('/api/shop/buy', { kind: 'pack', id: 'gamma' }));
  // con 20 hechos se le abre lo suyo, como siempre
  solo.mark(pupil, range(FIRST, 1, 20));
  await ok(play(pupil, `g-${FIRST}`));
});

test('lo que un profe ha apagado sigue apagado también para él', async (t) => {
  const solo = await start(t);
  const who = await newTeacher(solo);
  await ok(who.client.patch('/api/teacher/control', { packs: { gamma: false, delta: false }, modes: { adventure: false } }));
  for (const id of ['gamma', 'delta']) assert.equal((await fails(who.client.post('/api/games', { mode: 'classic', packIds: [id] }), 403, 'locked')).details.reason, 'pack_off');
  assert.equal((await fails(who.client.post('/api/games', { mode: 'adventure', packId: 'nivel', level: 10 }), 403, 'locked')).details.reason, 'mode_off');
  assert.equal((await get(who, '/api/packs')).packs.find((p) => p.id === 'gamma').off, true);
  assert.equal((await get(who, '/api/adventure')).planets.find((p) => p.packId === 'gamma').nextLevel, null);
  assert.equal((await get(who, '/api/shop')).packs.some((p) => p.id === 'gamma'), false, 'en la tienda no sale, como antes');
  assert.equal((await get(who, '/api/online')).packs.some((p) => p.id === 'gamma'), false);
  await ok(who.client.patch('/api/teacher/control', { modes: { crosswords: false } }));
  assert.equal((await solo.fails(play(who, `g-${LAST}`), 403, 'locked')).details.reason, 'mode_off');
});

test('salas privadas: el profe elige cualquier planeta y sus alumnos lo juegan sin quedárselo; un alumno no puede', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true }), pupil = await srv.player();
  assert.deepEqual((await get(teacher, '/api/online')).packs.map((p) => p.id), PACK_IDS);
  const code = await privateRoom(teacher, [pupil], { packIds: ['delta', 'logro'], questionCount: 5 });
  assert.ok(code);
  assert.deepEqual((await get(pupil, '/api/packs')).packs.filter((p) => p.owned).map((p) => p.id), ['alfa', 'beta']);
  teacher.ws.send({ t: 'room_leave' });
  await waitRoom(pupil.ws, (room, you) => you.isHost ?? room.players.length === 1);
  pupil.ws.send({ t: 'room_leave' });
  pupil.ws.drain();
  pupil.ws.send({ t: 'room_create', mode: 'private', config: { packIds: ['delta'] } });
  await waitError(pupil.ws, 'locked');
});

test('batalla rápida entre un profe y un alumno: los planetas del alumno, sin añadirle ninguno', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true }), pupil = await srv.player();
  srv.services.packs.addOwned(pupil.id, 'gamma', 'test');
  for (const who of [teacher, pupil]) who.ws.send({ t: 'queue_join' });
  const { room } = await waitRoom(pupil.ws);
  assert.deepEqual(room.config.packIds, ['alfa', 'beta', 'gamma']);
});

test('El Gran Viaje: el profe crea la sala con un planeta de pago; un alumno no', async (t) => {
  const srv = await startBoardServer({ packs: TEST_PACKS });
  t.after(() => srv.close());
  const teacher = await srv.player(), pupil = await srv.player();
  srv.services.users.setTeacher(teacher.id, true);
  const config = { ...configOf(3), packs: ['caro', 'uno', 'dos'] };
  await boardFails(pupil, 'bd_room_create', { config }, 'locked');
  await boardOk(teacher, 'bd_room_create', { config });
});

test('exportar los datos y los informes de adultos no apuntan como suyo lo que solo está abierto', async (t) => {
  const solo = await start(t);
  const who = await newTeacher(solo);
  const headers = await solo.adultHeaders(who.client);
  const data = await ok(who.client.get('/api/adults/export', headers));
  assert.deepEqual(data.tables.owned_packs.map((row) => row.pack_id).sort(), ['alfa', 'beta']);
  assert.equal(data.tables.owned_items.every((row) => row.source === 'free'), true);
  assert.equal(data.tables.owned_guides, undefined);
});

test('entra y sale de ser profe tres veces con cosas puestas y partidas a medias: ni se queda nada, ni pierde nada, ni gana nada por el camino', async (t) => {
  const solo = await start(t);
  const who = await solo.registerUser();
  await get(who, '/api/me');
  const before = holdings(solo, who), headers = await solo.adultHeaders(who.client);
  const setTeacher = (enabled) => ok(who.client.patch('/api/adults/teacher', { enabled }, headers));
  const half = [`${LAST}-20`, `${FIRST}-20`, `g-${LAST}`, `x-${LAST}-07`];
  const wearing = { avatar: 'superlumi', frame: PAID_FRAME, theme: CATALOG.theme.at(-1).id, title: CATALOG.title.at(-1).id };
  const { equipped: plain } = (await get(who, '/api/me')).user;

  for (const turn of [0, 1, 2]) {
    await setTeacher(true);
    await setTeacher(true);      // el interruptor dos veces seguidas: igual
    for (const [kind, id] of Object.entries(wearing)) await ok(equip(who, kind, id));
    await ok(choose(who, GUIDES.at(-1 - turn).id));
    for (const id of half) {
      const view = await solo.open(who, id);
      assert.equal(view.board.rows.filter((row) => row.done).length, turn, `${id}: sigue por donde iba`);
      await solo.word(who, id, turn);
    }
    const { game } = await startGame(who.client, { mode: 'adventure', packId: 'delta', level: 10 - turn, difficulty: 1 });

    await setTeacher(false);
    await setTeacher(false);
    assert.deepEqual((await get(who, '/api/me')).user.equipped, plain);
    assert.equal((await get(who, '/api/crosswords')).resume, null);
    for (const id of half) await fails(play(who, id), 403, 'locked');
    const now = await get(who, '/api/games/current');
    assert.deepEqual([now.game.id, now.question.number], [game.id, 1], 'la partida en marcha no se le corta');
    await ok(who.client.post('/api/games/current/abandon'));
    await fails(who.client.post('/api/games', { mode: 'adventure', packId: 'delta', level: 10 - turn }), 403, 'locked');
    for (const path of ['/api/packs', '/api/shop', '/api/inventory', '/api/guides', '/api/adventure', '/api/crosswords']) assert.deepEqual(flags(await get(who, path)), [], path);
  }

  const now = holdings(solo, who);
  for (const key of ['packs', 'items', 'guides', 'achievements', 'purchases', 'wallet']) assert.deepEqual(now[key], before[key], key);
  assert.deepEqual(now.stars.filter((row) => row.stars > 0), []);
  assert.deepEqual(now.crosswords.map((row) => [row.play, row.stars]).sort(), half.map((id) => [id, 0]).sort(), 'lo empezado sigue guardado, sin estrellas');
});

test('una sala en espera de quien deja de ser profe se juega con lo que ya estaba puesto, pero no admite otro planeta que no sea suyo', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const host = await srv.player({ teacher: true }), pupil = await srv.player();
  await privateRoom(host, [pupil], { packIds: ['delta'], questionCount: 5 });
  srv.services.adults.setTeacher(host.id, false);
  host.ws.send({ t: 'room_config', config: { packIds: ['delta', 'gamma'] } });
  await waitError(host.ws, 'locked');
  await readyAndStart(host, [pupil]);
  await waitPhase(pupil.ws, 'question');
  assert.deepEqual((await get(host, '/api/online')).packs.map((p) => p.id), ['alfa', 'beta']);
  for (const who of [host, pupil]) assert.deepEqual(srv.services.packs.ownedIds(who.id), ['alfa', 'beta']);
});

test('si el profe se va de su sala, el alumno que queda al mando no puede elegir los planetas del profe', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true }), pupil = await srv.player();
  await privateRoom(teacher, [pupil], { packIds: ['alfa'], questionCount: 5 });
  teacher.ws.send({ t: 'room_leave' });
  await waitRoom(pupil.ws, (room) => room.players.length === 1);
  for (const packIds of [['delta'], ['alfa', 'logro']]) {
    pupil.ws.send({ t: 'room_config', config: { packIds } });
    await waitError(pupil.ws, 'locked');
  }
  assert.deepEqual((await get(pupil, '/api/online')).packs.map((p) => p.id), ['alfa', 'beta']);
});

test('quien se queda al mando puede poner y quitar planetas suyos sin perder los que ya estaban; uno apagado no sigue', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true }), pupil = await srv.player();
  const code = await privateRoom(teacher, [pupil], { packIds: ['gamma', 'delta'], questionCount: 5 }), now = () => srv.online.rooms.get(code).config.packIds;
  const seated = await waitRoom(teacher.ws, (room) => room.players.length === 2);
  teacher.ws.send({ t: 'room_host', playerId: seated.room.players.find((p) => p.name === pupil.username).id });
  await waitRoom(pupil.ws, (room) => room.players.find((p) => p.isHost)?.name === pupil.username);
  const set = async (packIds) => { pupil.ws.send({ t: 'room_config', config: { packIds } }); await waitRoom(pupil.ws, (room) => room.config.packIds.join() === packIds.join()); };
  await set(['alfa', 'gamma', 'delta']);
  await set(['alfa', 'gamma']);
  pupil.ws.send({ t: 'room_config', config: { packIds: ['alfa', 'gamma', 'delta'] } });
  await waitError(pupil.ws, 'locked');
  assert.deepEqual(now(), ['alfa', 'gamma'], 'el que se quita ya no vuelve');
  srv.services.control.update(null, { packs: { gamma: false } });
  assert.deepEqual(now(), ['alfa']);
  pupil.ws.send({ t: 'room_config', config: { packIds: ['alfa', 'gamma'] } });
  await waitError(pupil.ws, 'locked');
  assert.deepEqual(srv.services.packs.ownedIds(pupil.id), ['alfa', 'beta']);
});
