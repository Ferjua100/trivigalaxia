// Camino de niveles (docs/NIVELES.md §2.4 y §4.6): las cuentas que ya jugaban reciben UNA vez lo que la tabla nueva da
// de más por los niveles que ya tienen. Se parte de una base con el esquema de antes de la migración 500.
import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFromXp } from '../../shared/constants.js';
import { CATALOG } from '../../shared/catalog.js';
import { legacyLevelFromXp, levelReward } from '../../shared/levels.js';
import { appliedMigrations } from '../../server/db/migrate.js';
import { closeContext, createContext } from '../../server/lib/context.js';
import { ok } from '../solo-kit.js';
import {
  asOldDatabase, canon, expectedCatchUp, forgetCamino, gained, holdings, legacyXpForLevel, levelsPaid, makeLegacyAccount, persistentServer, sameSession,
  storedNews, sumBundles, xpForLevel,
} from '../niveles-kit.js';

const NOTHING = { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] };
const levelItems = () => Object.entries(CATALOG).flatMap(([kind, items]) => items.filter((item) => item.obtain.type === 'level').map((item) => ({ kind, ...item })));
/** Monedas o gemas apuntadas como premio de nivel en el monedero (las del ajuste llevan «:camino»). */
const fromLevels = (srv, id, currency, like = 'level\\_%') => srv.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND currency = ? AND reason LIKE ? ESCAPE '\\'").pluck().get(id, currency, like);
const countChests = (chests) => chests.reduce((count, type) => ({ ...count, [type]: (count[type] ?? 0) + 1 }), {});

test('una base de antes del Camino: las cuentas de nivel 1, 8, 37 y 100 cobran la diferencia una sola vez y se les cuenta al entrar', async (t) => {
  const server = persistentServer(t);
  const first = await server.boot();
  // Cuentas tal como las dejó la versión anterior: con su XP y lo que aquella les pagó por cada nivel.
  const accounts = {};
  for (const [name, xp] of Object.entries({ uno: 0, ocho: legacyXpForLevel(8), treintaysiete: legacyXpForLevel(37), cien: legacyXpForLevel(100), ejemplo: 4000 })) {
    accounts[name] = { ...(await first.registerUser()), xp };
    makeLegacyAccount(first, accounts[name].id, xp);
  }
  assert.deepEqual(Object.values(accounts).map((a) => legacyLevelFromXp(a.xp).level), [1, 8, 37, 100, 12]);
  assert.ok(first.services.packs.owns(accounts.ocho.id, 'abisal'), 'el planeta del nivel 8 ya lo tenía');
  asOldDatabase(first.db);
  assert.ok(!first.db.pragma('table_info(users)').some((column) => ['levels_paid', 'level_news'].includes(column.name)));

  // Llega la versión nueva: la migración añade las columnas y no paga nada todavía.
  const srv = await server.boot();
  assert.ok(appliedMigrations(srv.db).includes('500_level_track'));
  assert.deepEqual(srv.db.prepare('SELECT DISTINCT levels_paid, level_news FROM users').all(), [{ levels_paid: 0, level_news: null }]);
  const packs = srv.services.control.activePacks();

  const enter = async (account) => {
    const before = holdings(srv, account.id);
    const logged = { coins: fromLevels(srv, account.id, 'coins'), gems: fromLevels(srv, account.id, 'gems') };
    const client = sameSession(srv, account.client);   // la pestaña que ya tenía abierta: su primera petición
    const body = await ok(client.get('/api/me'));
    const got = gained(before, holdings(srv, account.id));
    return { client, body, news: body.notices.levelNews, got, levelCoins: fromLevels(srv, account.id, 'coins') - logged.coins, levelGems: fromLevels(srv, account.id, 'gems') - logged.gems };
  };

  // Nivel 1 (sin experiencia): no hay nada que pagar, pero se le cuenta la novedad igual.
  const uno = await enter(accounts.uno);
  assert.deepEqual({ ...uno.news, at: null }, { fromLevel: 1, toLevel: 1, rewards: NOTHING, at: null });
  assert.match(uno.news.at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.deepEqual(uno.got, NOTHING);
  assert.equal(levelsPaid(srv, accounts.uno.id), 1);

  // Nivel 8 de antes (1750 XP): con la curva nueva es el 9. Cobra la diferencia del 2 al 8 y el 9 entero.
  const ocho = await enter(accounts.ocho);
  assert.deepEqual({ ...ocho.news, at: null }, {
    fromLevel: 8, toLevel: 9, at: null,
    rewards: { coins: 100 + 50, gems: 3, powerups: { double: 1, skip: 1 }, chests: [], items: [{ kind: 'frame', id: 'fugaz' }], packs: [] },
  });
  assert.deepEqual([ocho.body.user.level, ocho.body.user.xp], [9, 1750]);
  assert.deepEqual([ocho.got.powerups, ocho.got.chests, ocho.got.items, ocho.got.packs], [{ double: 1, skip: 1 }, [], ['frame/fugaz'], []]);
  assert.deepEqual([ocho.levelCoins, ocho.levelGems], [150, 3]);
  assert.equal(levelsPaid(srv, accounts.ocho.id), 9);

  // El ejemplo del contrato (4000 XP: del 12 al 14).
  const ejemplo = await enter(accounts.ejemplo);
  assert.deepEqual({ ...ejemplo.news, at: null }, {
    fromLevel: 12, toLevel: 14, at: null,
    rewards: { coins: 350, gems: 5, powerups: { double: 1, skip: 1, fifty: 2 }, chests: ['silver'], items: [{ kind: 'frame', id: 'fugaz' }, { kind: 'title', id: 'trotaplanetas' }], packs: [] },
  });

  // Nivel 37 de antes (35 100 XP): ahora es el 42.
  const t37 = await enter(accounts.treintaysiete);
  const expected37 = expectedCatchUp(accounts.treintaysiete.xp, packs);
  assert.deepEqual([t37.news.fromLevel, t37.news.toLevel], [37, 42]);
  assert.deepEqual(canon(t37.news.rewards), canon(expected37.rewards));
  // Del 38 al 42, enteros: cofre de plata, lote de comodines, Capitana Vega con su cofre, bolsa de 300 y marco Píxel.
  const gifted = sumBundles([38, 39, 40, 41, 42].map((n) => levelReward(n, { packs })));
  assert.deepEqual([gifted.coins, gifted.gems], [50 + 50 + 150 + 300 + 50, 1 + 1 + 3 + 1 + 1]);
  for (const item of [...gifted.items, { kind: 'frame', id: 'esmeralda' }, { kind: 'avatar', id: 'lolo' }, { kind: 'avatar', id: 'toby' }]) {
    assert.ok(t37.news.rewards.items.some((other) => other.kind === item.kind && other.id === item.id), `${item.kind}/${item.id}`);
  }
  for (const old of ['avatar/dino', 'avatar/astro', 'avatar/mago', 'title/comandante']) assert.ok(!t37.got.items.includes(old), `${old} ya lo tenía: no se repite`);
  assert.deepEqual([t37.got.powerups, t37.got.chests, t37.got.items, t37.got.packs], [canon(t37.news.rewards).powerups, canon(t37.news.rewards).chests, canon(t37.news.rewards).items, []]);
  assert.deepEqual([t37.levelCoins, t37.levelGems], [t37.news.rewards.coins, t37.news.rewards.gems]);
  assert.equal(levelsPaid(srv, accounts.treintaysiete.id), 42);

  // Nivel 100 de antes: sigue en el 100 y cobra todo lo que el Camino da de más (docs/NIVELES.md §4.8).
  const cien = await enter(accounts.cien);
  assert.deepEqual([cien.news.fromLevel, cien.news.toLevel, cien.body.user.level], [100, 100, 100]);
  assert.deepEqual([cien.news.rewards.coins, cien.news.rewards.gems], [9875 - 4950, 199 - 99]);
  assert.equal(Object.values(cien.news.rewards.powerups).reduce((a, b) => a + b, 0), 78);
  assert.deepEqual(countChests(cien.news.rewards.chests), { silver: 9, gold: 10 }, 'los cofres de madera ya se dieron; llegan los de plata y oro');
  assert.equal(cien.news.rewards.items.length, 44, 'los 44 cosméticos nuevos');
  assert.deepEqual(cien.news.rewards.packs, []);
  assert.deepEqual([cien.levelCoins, cien.levelGems], [4925, 100]);
  assert.deepEqual([cien.got.powerups, cien.got.chests, cien.got.items], [canon(cien.news.rewards).powerups, canon(cien.news.rewards).chests, canon(cien.news.rewards).items]);
  for (const item of levelItems()) assert.ok(srv.services.inventory.ownsItem(accounts.cien.id, item.kind, item.id), `${item.kind}/${item.id}`);
  // Con lo de antes más la diferencia, tiene por sus niveles justo lo que reparte la tabla nueva.
  assert.deepEqual([fromLevels(srv, accounts.cien.id, 'coins'), fromLevels(srv, accounts.cien.id, 'gems')], [9875, 199]);
  assert.equal(levelsPaid(srv, accounts.cien.id), 100);

  // Repetir no paga otra vez: ni en la misma pestaña, ni en otra, ni entrando de nuevo, ni desde otras pantallas.
  for (const account of Object.values(accounts)) {
    const before = holdings(srv, account.id);
    const { news } = storedNews(srv, account.id) ? { news: storedNews(srv, account.id) } : {};
    const again = sameSession(srv, account.client);
    for (const path of ['/api/me', '/api/shop', '/api/inventory', '/api/me']) await ok(again.get(path));
    const other = await srv.login(account.username);
    assert.deepEqual((await ok(other.get('/api/me'))).notices.levelNews, news, 'la novedad sigue ahí, la misma, hasta que la vea');
    assert.deepEqual(holdings(srv, account.id), before);
  }

  // Vista la novedad, se borra. Repetirlo no falla.
  for (const account of [accounts.ocho, accounts.uno]) {
    const client = sameSession(srv, account.client);
    assert.deepEqual(await ok(client.post('/api/me/level-news/seen')), { ok: true });
    assert.deepEqual(await ok(client.post('/api/me/level-news/seen')), { ok: true });
    assert.equal((await ok(client.get('/api/me'))).notices.levelNews, null);
    assert.equal(storedNews(srv, account.id), null);
  }
  assert.equal((await srv.client().post('/api/me/level-news/seen')).status, 401);

  // Y después de reiniciar el servidor, nada cambia: ni se paga ni vuelve la novedad ya vista.
  const snapshot = Object.fromEntries(Object.entries(accounts).map(([name, account]) => [name, holdings(srv, account.id)]));
  const later = await server.boot();
  for (const [name, account] of Object.entries(accounts)) {
    const body = await ok(sameSession(later, account.client).get('/api/me'));
    assert.deepEqual(holdings(later, account.id), snapshot[name], name);
    assert.equal(body.notices.levelNews === null, ['uno', 'ocho'].includes(name), name);
  }
});

test('los niveles que regala la curva nueva hacen saltar su logro (el del nivel 15), una sola vez', async (t) => {
  const server = persistentServer(t);
  const first = await server.boot();
  const kid = await first.registerUser();
  const xp = legacyXpForLevel(14);              // 5200 XP: nivel 14 de antes, 16 con la curva nueva
  makeLegacyAccount(first, kid.id, xp);
  asOldDatabase(first.db);
  const srv = await server.boot();
  const tier = () => srv.db.prepare("SELECT tier FROM achievements_state WHERE user_id = ? AND achievement_id = 'nivel-5'").pluck().get(kid.id);
  const levels = [];
  srv.services.events.on('level_up', (userId, data) => { if (userId === kid.id) levels.push(data.level); });
  assert.equal(tier(), 1, 'tenía el del nivel 5');
  const client = sameSession(srv, kid.client);
  const body = await ok(client.get('/api/me'));
  assert.deepEqual([body.notices.levelNews.fromLevel, body.notices.levelNews.toLevel], [14, 16]);
  assert.deepEqual(levels, [15, 16], "'level_up' solo por los niveles nuevos: los que ya tenía no vuelven a sonar");
  assert.equal(tier(), 2, 'el del nivel 15 ha saltado');
  assert.ok(body.notices.achievements >= 1, 'y sale como logro nuevo');
  const achievementRows = () => srv.db.prepare("SELECT COUNT(*) FROM wallet_log WHERE user_id = ? AND reason = 'achievement'").pluck().get(kid.id);
  const paidOnce = achievementRows();
  assert.ok(paidOnce >= 1, 'con su premio');
  const after = holdings(srv, kid.id);
  for (let i = 0; i < 3; i++) await ok(client.get('/api/me'));
  srv.services.progression.checkUnlocks(kid.id);
  assert.deepEqual([holdings(srv, kid.id), levels, tier(), achievementRows()], [after, [15, 16], 2, paidOnce]);
});

test('dos pestañas a la vez y muchas peticiones juntas: se paga una vez', async (t) => {
  const server = persistentServer(t);
  const srv = await server.boot();
  const kid = await srv.registerUser();
  const tabs = [kid.client, await srv.login(kid.username), await srv.login(kid.username)];
  const xp = legacyXpForLevel(23) + 40;
  makeLegacyAccount(srv, kid.id, xp);
  forgetCamino(srv, kid.id);
  const before = holdings(srv, kid.id);
  const logged = { coins: fromLevels(srv, kid.id, 'coins'), gems: fromLevels(srv, kid.id, 'gems') };
  const expected = expectedCatchUp(xp, srv.services.control.activePacks());
  assert.deepEqual([expected.fromLevel, expected.toLevel], [23, levelFromXp(xp).level]);
  assert.ok(expected.toLevel > 23);

  const paths = ['/api/me', '/api/shop', '/api/inventory', '/api/packs', '/api/me', '/api/missions', '/api/achievements', '/api/me'];
  const answers = await Promise.all(tabs.flatMap((tab) => paths.map((path) => tab.get(path))));
  assert.ok(answers.every((res) => res.status === 200), answers.map((res) => res.status).join(' '));
  const news = answers.filter((res) => res.body.notices).map((res) => res.body.notices.levelNews);
  assert.equal(news.length, 9);
  for (const one of news) assert.deepEqual(one, news[0], 'todas las pestañas ven la misma novedad');
  assert.deepEqual(canon(news[0].rewards), canon(expected.rewards));

  const got = gained(before, holdings(srv, kid.id));
  assert.deepEqual([got.powerups, got.chests, got.items, got.packs], [canon(expected.rewards).powerups, canon(expected.rewards).chests, canon(expected.rewards).items, []]);
  assert.deepEqual([fromLevels(srv, kid.id, 'coins') - logged.coins, fromLevels(srv, kid.id, 'gems') - logged.gems], [expected.rewards.coins, expected.rewards.gems], 'monedas y gemas de nivel: las del ajuste, una vez');
  assert.equal(levelsPaid(srv, kid.id), expected.toLevel);
  // Una fila de monedero por nivel y moneda, como mucho: nada se ha apuntado dos veces.
  const repeated = srv.db.prepare("SELECT reason, currency, COUNT(*) AS n FROM wallet_log WHERE user_id = ? AND reason LIKE 'level\\_%:camino' ESCAPE '\\' GROUP BY reason, currency HAVING n > 1").all(kid.id);
  assert.deepEqual(repeated, []);

  // Las dos pestañas dicen «ya la he visto» a la vez.
  assert.deepEqual((await Promise.all(tabs.map((tab) => tab.post('/api/me/level-news/seen')))).map((res) => res.body), [{ ok: true }, { ok: true }, { ok: true }]);
  assert.equal((await ok(tabs[1].get('/api/me'))).notices.levelNews, null);
});

test('si el pago se corta a medias no queda nada a medio pagar, y al volver a entrar se paga entero', async (t) => {
  const server = persistentServer(t);
  const srv = await server.boot();
  const kid = await srv.registerUser();
  const xp = legacyXpForLevel(30);
  makeLegacyAccount(srv, kid.id, xp);
  forgetCamino(srv, kid.id);
  const before = holdings(srv, kid.id);
  const rows = () => srv.db.prepare('SELECT (SELECT COUNT(*) FROM wallet_log WHERE user_id = @id) AS wallet, (SELECT COUNT(*) FROM owned_items WHERE user_id = @id) AS items, (SELECT COUNT(*) FROM chests WHERE user_id = @id) AS chests').get({ id: kid.id });
  const rowsBefore = rows();

  // El pago falla cuando ya lleva varios niveles dados (como un apagón en mitad de la transacción).
  const { rewards } = srv.services;
  const grant = rewards.grant;
  let calls = 0;
  rewards.grant = (...args) => { if (++calls === 12) throw new Error('corte de prueba'); return grant(...args); };
  t.after(() => { rewards.grant = grant; });
  const cut = await kid.client.get('/api/me');
  assert.equal(cut.status, 200, 'un fallo al pagar no impide entrar');
  assert.equal(calls, 12);
  assert.equal(cut.body.notices.levelNews, null);
  assert.deepEqual([holdings(srv, kid.id), rows(), levelsPaid(srv, kid.id), storedNews(srv, kid.id)], [before, rowsBefore, 0, null], 'no ha cambiado nada');

  // También si el corte llega al terminar una partida: ni la experiencia de la partida se queda a medias.
  calls = 5;
  assert.throws(() => srv.services.progression.addXp(kid.id, 500), /corte de prueba/);
  assert.deepEqual([holdings(srv, kid.id), rows(), levelsPaid(srv, kid.id)], [before, rowsBefore, 0]);

  rewards.grant = grant;
  const body = await ok(kid.client.get('/api/me'));
  const expected = expectedCatchUp(xp, srv.services.control.activePacks());
  assert.deepEqual([body.notices.levelNews.fromLevel, body.notices.levelNews.toLevel], [30, expected.toLevel]);
  assert.deepEqual(canon(body.notices.levelNews.rewards), canon(expected.rewards));
  const got = gained(before, holdings(srv, kid.id));
  assert.deepEqual([got.powerups, got.chests, got.items], [canon(expected.rewards).powerups, canon(expected.rewards).chests, canon(expected.rewards).items]);
  assert.equal(levelsPaid(srv, kid.id), expected.toLevel);
});

test('una cuenta de antes que termina una partida sin haber pasado por /api/me: primero la diferencia y luego los niveles de la partida', async (t) => {
  const server = persistentServer(t);
  const srv = await server.boot();
  const kid = await srv.registerUser();
  const xp = legacyXpForLevel(8);               // nivel 8 de antes, 9 de ahora
  makeLegacyAccount(srv, kid.id, xp);
  forgetCamino(srv, kid.id);
  const levels = [];
  srv.services.events.on('level_up', (userId, data) => { if (userId === kid.id) levels.push(data.level); });
  const before = holdings(srv, kid.id);
  const packs = srv.services.control.activePacks();
  // Como al acabar una batalla que seguía abierta al actualizar el juego: llega XP sin que haya entrado todavía.
  const out = srv.services.rewards.grant(kid.id, { xp: xpForLevel(11) - xp, coins: 7 }, { reason: 'online_private' });
  assert.deepEqual(out.levelUps.map((up) => up.level), [10, 11], 'en la partida solo salen los niveles que ha subido con ella');
  assert.deepEqual(out.levelUps.map((up) => up.rewards), [levelReward(10, { packs }), levelReward(11, { packs })]);
  assert.deepEqual(levels, [9, 10, 11]);
  const news = storedNews(srv, kid.id);
  assert.deepEqual([news.fromLevel, news.toLevel, news.rewards.coins, news.rewards.gems], [8, 9, 150, 3], 'la novedad cuenta solo el ajuste');
  const got = gained(before, holdings(srv, kid.id));
  const all = canon(sumBundles([expectedCatchUp(xp, packs).rewards, levelReward(10, { packs }), levelReward(11, { packs })]));
  assert.deepEqual([got.powerups, got.chests, got.items, got.packs], [all.powerups, all.chests, all.items, all.packs]);
  assert.equal(fromLevels(srv, kid.id, 'coins') - 7 * 50, all.coins, 'lo de antes (7 niveles a 50) más lo de ahora');
  assert.equal(levelsPaid(srv, kid.id), 11);
  // Al entrar después, la novedad está esperando y no se paga nada más.
  const after = holdings(srv, kid.id);
  const body = await ok(kid.client.get('/api/me'));
  assert.deepEqual(body.notices.levelNews, news);
  assert.deepEqual(holdings(srv, kid.id), after);
});

test('las cuentas de profe tienen nivel y cobran como las demás', async (t) => {
  const server = persistentServer(t);
  const srv = await server.boot();
  const teacher = await srv.registerUser({ teacher: true });
  makeLegacyAccount(srv, teacher.id, legacyXpForLevel(8));
  forgetCamino(srv, teacher.id);
  const body = await ok(teacher.client.get('/api/me'));
  assert.deepEqual([body.user.isTeacher, body.user.level, body.notices.levelNews.fromLevel, body.notices.levelNews.toLevel, body.notices.levelNews.rewards.coins], [true, 9, 8, 9, 150]);
});

test('dos servidores sobre la misma base (una actualización que se solapa): mientras uno paga, el otro no puede, y después ya no hace falta', async (t) => {
  const server = persistentServer(t);
  const srv = await server.boot();
  const kid = await srv.registerUser();
  const xp = legacyXpForLevel(14);              // 14 de antes, 16 de ahora: hay niveles nuevos y suena 'level_up' a mitad del pago
  makeLegacyAccount(srv, kid.id, xp);
  forgetCamino(srv, kid.id);
  const before = holdings(srv, kid.id);
  // El segundo servidor: otro proceso con su propia conexión a la misma base (aquí, otro contexto en este proceso).
  const other = await createContext({ ...srv.config, PORT: 0 });
  t.after(() => closeContext(other));
  other.db.pragma('busy_timeout = 20');
  let blocked = null;
  let tries = 0;
  srv.services.events.on('level_up', (userId) => {
    if (userId !== kid.id) return;
    tries++;
    // A mitad del pago del primero, el segundo ve la cuenta todavía sin pagar e intenta pagarla también.
    try { other.services.progression.settleLevels(kid.id); } catch (err) { blocked = err.code; }
  });
  const news = (await ok(kid.client.get('/api/me'))).notices.levelNews;
  assert.deepEqual([news.fromLevel, news.toLevel], [14, 16]);
  assert.deepEqual([tries, blocked], [2, 'SQLITE_BUSY'], 'la base no deja escribir a dos a la vez: el segundo se queda fuera y no paga nada');
  const paid = holdings(srv, kid.id);
  // Cuando el primero termina, el segundo ya ve la cuenta al día.
  assert.equal(other.services.progression.settleLevels(kid.id), null);
  assert.deepEqual(other.services.progression.addXp(kid.id, 1).levelUps, []);
  assert.deepEqual(holdings(srv, kid.id), { ...paid, xp: paid.xp + 1 });
  const expected = expectedCatchUp(xp, srv.services.control.activePacks());
  const got = gained(before, paid);
  assert.deepEqual([got.powerups, got.chests, got.items], [canon(expected.rewards).powerups, canon(expected.rewards).chests, canon(expected.rewards).items]);
  assert.deepEqual(other.services.progression.levelNews(kid.id), news);
});
