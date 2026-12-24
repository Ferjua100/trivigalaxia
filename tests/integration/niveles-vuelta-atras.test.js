// Camino de niveles (docs/NIVELES.md §4.6, regla 4): volver una temporada a la versión anterior del juego y regresar,
// y restaurar una copia de seguridad. `levels_paid` viaja con la base y manda: no se regala de más ni de menos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { levelFromXp } from '../../shared/constants.js';
import { legacyLevelFromXp, legacyReward, levelCatchUp, levelReward } from '../../shared/levels.js';
import { RESTORE_FILENAME } from '../../server/db/index.js';
import { ok } from '../solo-kit.js';
import {
  canon, forgetCamino, gained, gainedThings, holdings, legacyVersionPlays, legacyXpForLevel, levelMoney, levelsPaid, makeLegacyAccount, persistentServer, storedNews,
  sumBundles, things, xpForLevel,
} from '../niveles-kit.js';

const NOTHING = { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] };

test('vuelta a la versión anterior y regreso: lo que aquella pagó solo cobra la diferencia, y lo demás, entero', async (t) => {
  const server = persistentServer(t);
  const srv = await server.boot();
  const packs = srv.services.control.activePacks();
  const kid = await srv.registerUser();
  // Con esta versión ha llegado al nivel 6 (700 XP). Para la versión anterior, esa misma XP es el nivel 5.
  srv.services.rewards.grant(kid.id, { xp: xpForLevel(6) });
  assert.deepEqual([levelsPaid(srv, kid.id), legacyLevelFromXp(xpForLevel(6)).level], [6, 5]);
  await ok(kid.client.get('/api/me'));

  // Se vuelve a la versión anterior y allí gana 1100 XP: para ella sube del 5 al 8, y los paga a su manera.
  const beforeBack = holdings(srv, kid.id);
  assert.deepEqual(legacyVersionPlays(srv, kid.id, 1100), { from: 5, to: 8 });
  const paidThere = gained(beforeBack, holdings(srv, kid.id));
  assert.deepEqual([legacyReward(6).items, legacyReward(7).items], [[{ kind: 'title', id: 'cadete' }], [{ kind: 'frame', id: 'estrellas' }]]);
  // 50 monedas y 1 gema por cada uno, el marco del 7 y el planeta del 8 (el título del 6 ya lo tenía de aquí).
  assert.deepEqual(paidThere, { coins: 150, gems: 3, powerups: {}, chests: [], items: ['frame/estrellas'], packs: ['abisal'] });
  assert.equal(levelsPaid(srv, kid.id), 6, 'la versión anterior no sabe nada de levels_paid');

  // Regreso: con 1800 XP ahora es nivel 9. El 7 y el 8 ya los pagó aquella (solo la diferencia); el 9 es nuevo.
  const levels = [];
  srv.services.events.on('level_up', (userId, data) => { if (userId === kid.id) levels.push(data.level); });
  const before = holdings(srv, kid.id);
  const body = await ok(kid.client.get('/api/me'));
  assert.equal(body.user.level, 9);
  const expected = sumBundles([levelCatchUp(7), levelCatchUp(8), levelReward(9, { packs })]);
  assert.deepEqual([expected.coins, expected.gems, expected.items, expected.packs], [0 + 100 + 50, 0 + 0 + 3, [], []]);
  assert.deepEqual(gained(before, holdings(srv, kid.id)), canon(expected));
  assert.deepEqual(levels, [9]);
  assert.equal(levelsPaid(srv, kid.id), 9);
  // Se le cuenta lo que ha recibido al volver (del nivel hasta el que estaba pagada al de ahora).
  assert.deepEqual({ ...body.notices.levelNews, at: null }, { fromLevel: 6, toLevel: 9, rewards: { coins: 150, gems: 3, powerups: {}, chests: [], items: [], packs: [] }, at: null });

  // El caso conocido que no tiene arreglo desde aquí (docs/DEPLOY.md §9.2): el nivel 6, que esta versión ya había
  // pagado, lo volvió a pagar la anterior a su manera (50 monedas y 1 gema). Es exactamente eso lo que sobra.
  const fresh = await srv.registerUser();
  const start = holdings(srv, fresh.id);
  srv.services.rewards.grant(fresh.id, { xp: xpForLevel(9) });   // quien sube al 9 solo con esta versión
  const [mine, table] = [levelMoney(srv, kid.id), levelMoney(srv, fresh.id)];
  assert.deepEqual([mine.coins - table.coins, mine.gems - table.gems], [50, 1]);
  assert.deepEqual(gainedThings(start, holdings(srv, kid.id)), gainedThings(start, holdings(srv, fresh.id)), 'de lo demás, lo mismo');

  // Volver a entrar, o ir y venir otra vez sin jugar, no cambia nada.
  const after = holdings(srv, kid.id);
  assert.deepEqual(legacyVersionPlays(srv, kid.id, 0), { from: 8, to: 8 });
  for (let i = 0; i < 2; i++) await ok(kid.client.get('/api/me'));
  srv.services.rewards.grant(kid.id, { xp: 1 });
  assert.deepEqual(gained(after, holdings(srv, kid.id)), NOTHING);
  assert.equal(levelsPaid(srv, kid.id), 9);
});

test('en la vuelta atrás, la versión anterior paga niveles que esta aún no había pagado: al regresar no se queda corto', async (t) => {
  const server = persistentServer(t);
  const srv = await server.boot();
  const packs = srv.services.control.activePacks();
  const kid = await srv.registerUser();
  srv.services.rewards.grant(kid.id, { xp: xpForLevel(3) });          // nivel 3 aquí (160 XP), nivel 2 para la anterior
  const start = holdings(srv, kid.id);
  const moneyStart = levelMoney(srv, kid.id);
  // Allí juega mucho: llega a su nivel 21 (11 500 XP), que aquí es el 24.
  assert.deepEqual(legacyVersionPlays(srv, kid.id, legacyXpForLevel(21) - xpForLevel(3)), { from: 2, to: 21 });
  const xp = srv.services.users.getById(kid.id).xp;
  const level = levelFromXp(xp).level;
  assert.equal(level, 24);
  const before = holdings(srv, kid.id);
  const moneyBefore = levelMoney(srv, kid.id);
  const news = (await ok(kid.client.get('/api/me'))).notices.levelNews;
  // Del 4 al 21, la diferencia; el 22, el 23 y el 24, enteros.
  const expected = sumBundles([...Array.from({ length: 18 }, (_, i) => levelCatchUp(i + 4)), ...[22, 23, 24].map((n) => levelReward(n, { packs }))]);
  assert.deepEqual(gainedThings(before, holdings(srv, kid.id)), things(expected));
  const money = levelMoney(srv, kid.id);
  assert.deepEqual([money.coins - moneyBefore.coins, money.gems - moneyBefore.gems], [expected.coins, expected.gems]);
  assert.deepEqual([news.fromLevel, news.toLevel, canon(news.rewards)], [3, 24, canon(expected)]);
  // Entre las dos versiones ha cobrado por los niveles 4 a 24 lo que da la tabla, más el nivel 3 repetido por la anterior.
  const total = gained(start, holdings(srv, kid.id));
  const table = sumBundles(Array.from({ length: 21 }, (_, i) => levelReward(i + 4, { packs })));
  assert.deepEqual([money.coins - moneyStart.coins - table.coins, money.gems - moneyStart.gems - table.gems], [50, 1]);
  assert.deepEqual([total.powerups, total.items, total.packs], [canon(table).powerups, canon(table).items, canon(table).packs]);
  // De cofres, los de la tabla y además los de madera que la anterior dio en el 10 y el 20 (allí no eran de plata).
  const extraChests = [...total.chests];
  for (const type of table.chests) extraChests.splice(extraChests.indexOf(type), 1);
  assert.deepEqual(extraChests, ['wood', 'wood']);
  assert.equal(levelsPaid(srv, kid.id), 24);
});

test('una cuenta creada por la versión anterior durante la vuelta atrás se ajusta al regresar como cualquier cuenta de antes', async (t) => {
  const server = persistentServer(t);
  const srv = await server.boot();
  const kid = await srv.registerUser();
  forgetCamino(srv, kid.id);                      // aquella no pone levels_paid: se queda el 0 por defecto de la columna
  assert.deepEqual(legacyVersionPlays(srv, kid.id, 260), { from: 1, to: 3 });   // 260 XP: nivel 3 allí y aquí
  const before = holdings(srv, kid.id);
  const body = await ok((await srv.login(kid.username)).get('/api/me'));
  assert.deepEqual({ ...body.notices.levelNews, at: null }, { fromLevel: 3, toLevel: 3, rewards: { ...NOTHING, items: [{ kind: 'frame', id: 'fugaz' }] }, at: null });
  assert.deepEqual(gained(before, holdings(srv, kid.id)), { ...NOTHING, items: ['frame/fugaz'] });
  assert.equal(levelsPaid(srv, kid.id), 3);
});

test('copia de seguridad restaurada: de antes del ajuste, se paga otra vez sobre lo restaurado; de después, no se repite', async (t) => {
  const server = persistentServer(t);
  let srv = await server.boot();
  const kid = await srv.registerUser();
  makeLegacyAccount(srv, kid.id, legacyXpForLevel(20));
  forgetCamino(srv, kid.id);
  const beforeCopy = join(server.dataDir, 'copia-antes.db');
  const afterCopy = join(server.dataDir, 'copia-despues.db');
  srv.db.exec(`VACUUM INTO '${beforeCopy}'`);
  const start = holdings(srv, kid.id);

  const first = (await ok((await srv.login(kid.username)).get('/api/me'))).notices.levelNews;
  assert.deepEqual([first.fromLevel, first.toLevel], [20, 22]);
  const paid = holdings(srv, kid.id);
  assert.notDeepEqual(paid, start);
  srv.db.exec(`VACUUM INTO '${afterCopy}'`);
  srv.services.rewards.grant(kid.id, { xp: 3000 });          // sigue jugando: esto se pierde al restaurar

  // Se restaura la copia de ANTES del ajuste: el monedero vuelve atrás con ella, y `levels_paid` también.
  copyFileSync(beforeCopy, join(server.dataDir, RESTORE_FILENAME));
  srv = await server.boot();
  assert.deepEqual([holdings(srv, kid.id), levelsPaid(srv, kid.id), storedNews(srv, kid.id)], [start, 0, null]);
  const again = (await ok((await srv.login(kid.username)).get('/api/me'))).notices.levelNews;
  assert.deepEqual({ ...again, at: null }, { ...first, at: null });
  assert.deepEqual(holdings(srv, kid.id), paid, 'queda como la primera vez: pagado una vez');

  // Se restaura la copia de DESPUÉS del ajuste: ya viene pagada y con la novedad pendiente; no se paga otra vez.
  copyFileSync(afterCopy, join(server.dataDir, RESTORE_FILENAME));
  srv = await server.boot();
  assert.equal(levelsPaid(srv, kid.id), 22);
  const client = await srv.login(kid.username);
  const body = await ok(client.get('/api/me'));
  assert.deepEqual(body.notices.levelNews, first, 'la novedad que no había visto viaja en la copia');
  assert.deepEqual(holdings(srv, kid.id), paid);
  await ok(client.post('/api/me/level-news/seen'));
  assert.equal((await ok(client.get('/api/me'))).notices.levelNews, null);
});
