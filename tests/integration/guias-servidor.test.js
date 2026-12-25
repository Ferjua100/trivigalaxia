// Guías en el servidor (docs/GUIAS.md §4 a §7): conseguirlos jugando y al entrar, celebrarlos una vez, elegir, comprar a Tuerca, el guía
// de los amigos, lo que apaga el profe, y los datos de la cuenta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { GUIDES } from '../../shared/guides.js';
import { RESTORE_FILENAME } from '../../server/db/index.js';
import { newTeacher } from '../clases-kit.js';
import { finishPlay } from '../cruci-kit.js';
import { MONDAY, range, startSolo } from '../cruci-solo-kit.js';
import { persistentServer, sameSession, xpForLevel } from '../niveles-kit.js';
import { fails, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const PRICE = 900;
const guidesOf = (who) => ok(who.client.get('/api/guides'));
const cardOf = async (who, id) => (await guidesOf(who)).guides.find((guide) => guide.id === id);
const notice = async (who) => (await ok(who.client.get('/api/me'))).notices.guides;
const rowsOf = (srv, who) => srv.db.prepare('SELECT guide_id AS id, source FROM owned_guides WHERE user_id = ? ORDER BY guide_id').all(who.id).map(({ id, source }) => `${id}/${source}`);
const boss = (srv, who, packs) => { for (const pack of packs) srv.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, updated_at) VALUES (?, ?, 10, 1, 1, 1, 1, 1)').run(who.id, pack); };
const daily = (srv, who, days, onTime = 1) => { for (const day of days) srv.db.prepare("INSERT INTO crossword_plays (user_id, play, puzzle, stars, on_time, times_done, created_at, updated_at) VALUES (?, ?, ?, 1, ?, 1, 1, 1)").run(who.id, `d-${day}`, `d-${day}`, onTime); };
const dates = (from, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
/** Una cuenta que ya había llegado a ese nivel, y cobrado sus premios, antes de que hubiera guías. */
const reached = (srv, who, level) => srv.db.prepare('UPDATE users SET xp = ?, levels_paid = ? WHERE id = ?').run(xpForLevel(level), level, who.id);
const setCoins = (srv, who, coins) => srv.db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(coins, who.id);
const coinsOf = (srv, who) => srv.services.users.getWallet(who.id).coins;
const buy = (who, id = 'tuerca', extra = {}) => who.client.post('/api/shop/buy', { kind: 'guide', id, ...extra });
/** Una partida corta del Trivial. Devuelve la última respuesta. */
const play = async (who) => (await playToEnd(who.client, (await startGame(who.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, questionCount: 5 })).question)).end;

test('al empezar: solo Lumi, con la pista y lo que falta para cada uno', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  const { chosen, pending, guides } = await guidesOf(ana);
  assert.deepEqual([chosen, pending, guides.map(({ id }) => id)], ['lumi', null, GUIDES.map(({ id }) => id)]);
  assert.deepEqual(guides.filter(({ owned }) => owned).map(({ id }) => id), ['lumi']);
  const by = Object.fromEntries(guides.map((guide) => [guide.id, guide]));
  assert.deepEqual(by.cometa.progress, { current: 1, target: 10, text: 'Nivel 1 de 10' });
  assert.deepEqual(by.olmo.progress, { current: 0, target: 40, text: '0 de 40 crucigramas' });
  assert.deepEqual(by.brasa.progress, { current: 0, target: 3, text: '0 de 3 jefes' });
  assert.deepEqual(by.tinta.progress, { current: 0, target: 7, text: '0 de 7 seguidos · 0 de 20 en total' });
  assert.deepEqual([by.tuerca.price, by.tuerca.canAfford, by.tuerca.progress.target], [{ currency: 'coins', amount: PRICE }, false, PRICE]);
  assert.deepEqual([by.suspiro.open, by.suspiro.hint, by.suspiro.progress], [false, 'Llega en Halloween', undefined]);
  assert.ok(guides.every((guide) => !guide.blocked));
  const me = await ok(ana.client.get('/api/me'));
  assert.deepEqual([me.user.equipped.guide, me.notices.guides], ['lumi', null]);
  assert.equal((await srv.client().get('/api/guides')).status, 401);
  assert.equal((await ok(srv.client().get('/api/me?optional=1'))).user, null);
});

test('Cometa: al llegar al nivel 10, ni antes ni dos veces, y viaja con los premios de ese momento', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  const grant = (xp) => srv.services.rewards.grant(ana.id, { xp });
  assert.equal(grant(xpForLevel(10) - 1).guides, undefined);
  assert.deepEqual((await cardOf(ana, 'cometa')).progress, { current: 9, target: 10, text: 'Nivel 9 de 10' });
  assert.deepEqual(grant(1).guides, ['cometa']);
  assert.equal(grant(5000).guides, undefined);
  assert.deepEqual(rowsOf(srv, ana), ['cometa/level']);
  assert.equal((await cardOf(ana, 'cometa')).progress, undefined, 'lo que ya se tiene no enseña progreso');
});

test('Olmo: dos mapas enteros; la tarjeta cuenta crucigramas de los dos más adelantados', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  srv.mark(ana, [...range('barrio', 1, 20), ...range('pirata', 1, 3)]);
  srv.mark(ana, range('campamento', 1, 19));
  assert.deepEqual((await cardOf(ana, 'olmo')).progress, { current: 39, target: 40, text: '39 de 40 crucigramas' });
  const { finished } = await srv.finish(ana, 'campamento-20');
  assert.ok(finished.mapDone);
  assert.deepEqual(finished.rewards.guides, ['olmo']);
  assert.deepEqual(rowsOf(srv, ana), ['olmo/maps']);
});

test('Tinta: siete días seguidos, haciendo el del día en su día', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  const days = dates('2026-01-12', 7);
  for (const [i, day] of days.entries()) {
    srv.setNow(MONDAY + i * 86_400_000);
    if (i === 3) assert.deepEqual((await cardOf(ana, 'tinta')).progress, { current: 3, target: 7, text: '3 de 7 seguidos · 3 de 20 en total' });
    const { finished } = await srv.finish(ana, `d-${day}`);
    assert.deepEqual(finished.rewards.guides, i === 6 ? ['tinta'] : undefined, day);
  }
});

test('Tinta: o veinte en total aunque haya huecos; los atrasados no cuentan', async (t) => {
  const srv = await startSolo(t);
  const [ana, leo] = [await srv.registerUser(), await srv.registerUser()];
  const alternate = dates('2025-11-01', 60).filter((_, i) => i % 2 === 0);
  daily(srv, ana, alternate.slice(0, 19));
  daily(srv, leo, alternate.slice(0, 19));
  daily(srv, leo, dates('2025-09-01', 10), 0);                                    // atrasados
  assert.deepEqual((await cardOf(ana, 'tinta')).progress, { current: 19, target: 20, text: '0 de 7 seguidos · 19 de 20 en total' });
  const { finished } = await srv.finish(ana, 'd-2026-01-12');
  assert.deepEqual(finished.rewards.guides, ['tinta']);
  assert.equal((await srv.finish(leo, 'd-2026-01-10')).finished.rewards.guides, undefined, 'el de anteayer es atrasado');
  assert.equal(await notice(leo), null);
});

test('Brasa: tres jefes, y se consigue venciendo al tercero', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  boss(srv, ana, ['beta', 'gamma']);
  for (let level = 1; level < 10; level++) srv.db.prepare("INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, updated_at) VALUES (?, 'alfa', ?, 1, 1, 1, 1, 1)").run(ana.id, level);
  assert.equal((await cardOf(ana, 'brasa')).progress.text, '2 de 3 jefes');
  const first = await startGame(ana.client, { mode: 'adventure', packId: 'alfa', level: 10 });
  const { end } = await playToEnd(ana.client, first.question);
  assert.equal(end.summary.stars, 3);
  assert.deepEqual(end.rewards.guides, ['brasa']);
});

test('Suspiro: solo al terminar una partida, del 24 de octubre al 8 de noviembre, por el reloj de Madrid', async (t) => {
  const srv = await startSolo(t);
  // [hora, abierto]: en 2027 el cambio de hora es el 31 de octubre
  for (const [at, open] of [['2027-10-23T21:59:00Z', false], ['2027-10-23T22:01:00Z', true], ['2027-11-08T22:50:00Z', true], ['2027-11-08T23:01:00Z', false]]) {
    srv.setNow(at);
    const kid = await srv.registerUser();
    const card = await cardOf(kid, 'suspiro');
    assert.deepEqual([card.open, card.hint], [open, open ? '¡Ya está aquí! Termina una partida y se viene contigo' : 'Llega en Halloween'], at);
    assert.equal(await notice(kid), null, 'entrar no basta');
    assert.deepEqual((await play(kid)).rewards.guides, open ? ['suspiro'] : undefined, at);
  }
  srv.setNow('2027-10-31T12:00:00Z');
  const [cruci, quits] = [await srv.registerUser(), await srv.registerUser()];
  assert.deepEqual((await srv.finish(cruci, 'barrio-01')).finished.rewards.guides, ['suspiro'], 'un crucigrama también vale');
  await startGame(quits.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, questionCount: 5 });
  assert.equal((await ok(quits.client.post('/api/games/current/abandon'))).rewards?.guides, undefined);
  assert.equal(await notice(quits), null, 'dejarla a medias no');
  // Una Escalera a medias de antes, que cierra el servidor en temporada: esos días no ha jugado nadie.
  srv.setNow('2027-10-20T10:00:00Z');
  const climber = await srv.registerUser();
  await sendAnswer(climber.client, (await startGame(climber.client, { mode: 'ladder', packIds: ['alfa', 'beta'] })).question);
  srv.setNow('2027-10-25T10:00:00Z');
  await ok(climber.client.get('/api/games/current'));
  assert.equal(srv.db.prepare("SELECT COUNT(*) FROM game_history WHERE user_id = ? AND mode = 'ladder'").pluck().get(climber.id), 1, 'la Escalera se ha cobrado');
  assert.deepEqual(rowsOf(srv, climber), []);
  // Para siempre: en Navidad sigue siendo suyo y se puede elegir.
  srv.setNow('2027-12-25T12:00:00Z');
  cruci.client = await srv.login(cruci.username);
  assert.equal((await ok(cruci.client.post('/api/guides/choose', { id: 'suspiro' }))).equipped.guide, 'suspiro');
  assert.equal((await cardOf(cruci, 'suspiro')).owned, true);
});

test('lo ya hecho cuenta: al entrar los recibe todos juntos y se celebran una sola vez', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  reached(srv, ana, 12);
  srv.mark(ana, [...range('barrio', 1, 20), ...range('pirata', 1, 20)]);
  srv.services.activity.maxCounter(ana.id, 'cw:daily_best', 9);              // la mejor racha, aunque ahora esté rota
  boss(srv, ana, ['alfa', 'beta', 'gamma']);
  const wallet = async () => { const { coins, gems } = srv.services.users.getWallet(ana.id); return [coins, gems]; };
  const got = await notice(ana);
  const money = await wallet();
  assert.deepEqual([got.ids.toSorted(), got.before], [['brasa', 'cometa', 'olmo', 'tinta'], true]);
  assert.deepEqual(await notice(ana), got, 'sigue pendiente hasta que se enseña');
  assert.deepEqual((await guidesOf(ana)).pending, got);
  assert.ok(rowsOf(srv, ana).every((row) => row.endsWith(':antes')));
  // Dos pestañas la enseñan a la vez: las dos lo dicen y no pasa nada.
  const [one, two] = await Promise.all([1, 2].map(() => ok(ana.client.post('/api/guides/seen', { ids: got.ids }))));
  assert.deepEqual([one, two], [{ pending: null }, { pending: null }]);
  assert.equal(await notice(ana), null);
  assert.deepEqual(await wallet(), money, 'ningún guía da monedas ni gemas');
  assert.equal((await ok(ana.client.get('/api/me'))).user.equipped.guide, 'lumi', 'no se cambia solo');
  // Se marca solo lo que se dice; lo que no tiene, o no existe, no hace nada.
  srv.services.guides.grant(ana.id, 'suspiro', 'season');
  assert.deepEqual((await ok(ana.client.post('/api/guides/seen', { ids: ['tuerca', 'nadie'] }))).pending, { ids: ['suspiro'], before: false });
  for (const bad of [{}, { ids: 'olmo' }, { ids: [3] }, { ids: ['olmo', 'olmo'] }]) assert.equal((await ana.client.post('/api/guides/seen', bad)).status, 400);
});

test('elegir: solo los suyos, y lo ven los demás', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  const choose = (id) => ana.client.post('/api/guides/choose', { id });
  const error = await fails(choose('olmo'), 403, 'locked');
  assert.match(error.message, /Olmo todavía no está contigo\. Completa 2 mapas/);
  await fails(choose('marciano'), 404, 'not_found');
  await fails(choose(''), 400, 'validation');
  await fails(ana.client.post('/api/inventory/equip', { kind: 'guide', id: 'olmo' }), 400, 'validation');
  srv.services.guides.grant(ana.id, 'olmo', 'maps');
  const { equipped } = await ok(choose('olmo'));
  assert.deepEqual([equipped.guide, equipped.avatar], ['olmo', ana.user.equipped.avatar]);
  assert.equal(await notice(ana), null, 'si lo ha elegido, ya lo ha visto');
  assert.equal((await guidesOf(ana)).chosen, 'olmo');
  assert.equal((await ok(choose('lumi'))).equipped.guide, 'lumi');
});

test('Tuerca: se compra una vez, con el saldo justo, y dos pestañas a la vez no pagan dos veces', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  setCoins(srv, ana, PRICE - 1);
  await fails(buy(ana), 400, 'not_enough_coins');
  assert.deepEqual([coinsOf(srv, ana), rowsOf(srv, ana)], [PRICE - 1, []]);
  setCoins(srv, ana, 2 * PRICE);
  await fails(buy(ana, 'tuerca', { qty: 2 }), 400, 'validation');
  const results = await Promise.all([buy(ana), buy(ana), buy(ana)]);
  assert.deepEqual(results.map((res) => res.status).toSorted(), [200, 409, 409]);
  assert.ok(results.filter((res) => res.status === 409).every((res) => res.body.error.code === 'already_owned'));
  const { body } = results.find((res) => res.status === 200);
  assert.deepEqual([body.purchase.kind, body.purchase.itemId, body.purchase.price, body.purchase.offer, body.rewards.guides], ['guide', 'tuerca', PRICE, false, ['tuerca']]);
  assert.equal(srv.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND reason = 'shop:guide:tuerca'").pluck().get(ana.id), -PRICE);
  assert.equal(srv.db.prepare("SELECT COUNT(*) FROM purchases WHERE user_id = ? AND kind = 'guide'").pluck().get(ana.id), 1);
  assert.deepEqual([rowsOf(srv, ana), await notice(ana)], [['tuerca/shop'], { ids: ['tuerca'], before: false }]);

  const leo = await srv.registerUser();
  setCoins(srv, leo, PRICE);
  await ok(buy(leo));
  assert.equal(coinsOf(srv, leo), 30, 'con lo justo basta; lo que queda es el logro de la primera compra');

  setCoins(srv, ana, 5000);
  for (const id of ['olmo', 'suspiro']) await fails(buy(ana, id), 403, 'locked');
  await fails(buy(ana, 'lumi'), 409, 'already_owned');
  await fails(buy(ana, 'nadie'), 404, 'not_found');
  assert.equal(coinsOf(srv, ana), 5000);
});

test('Tuerca en la tienda: sale aparte, nunca de oferta, ni en un cofre; y no cuenta para «Con mucho estilo»', async (t) => {
  const srv = await startSolo(t);
  const ana = await srv.registerUser();
  setCoins(srv, ana, PRICE);
  const { guides, items } = await ok(ana.client.get('/api/shop'));
  assert.deepEqual(guides.map(({ id, owned, canAfford, price }) => [id, owned, canAfford, price.amount]), [['tuerca', false, true, PRICE]]);
  assert.equal(items.guide, undefined);
  for (const day of dates('2026-01-01', 400)) assert.notEqual(srv.services.shop.dailyOffer(day).kind, 'guide');
  const collector = () => srv.services.achievements.list(ana.id).achievements.find((a) => a.id === 'coleccion-15').progress;
  const before = collector();
  for (const { id } of GUIDES.slice(1)) srv.services.guides.grant(ana.id, id, 'shop');
  assert.equal(collector(), before);
  assert.equal((await ok(ana.client.get('/api/shop'))).guides[0].owned, true);
});

test('lo que apaga el profe: se explica en la tarjeta, y lo ya ganado se recibe y se queda', async (t) => {
  const srv = await startSolo(t);
  const teacher = await newTeacher(srv);
  const [ana, leo] = [await srv.registerUser(), await srv.registerUser()];
  const set = (patch) => ok(teacher.client.patch('/api/teacher/control', patch));
  const blocked = async (who) => Object.fromEntries((await guidesOf(who)).guides.filter((g) => g.blocked).map((g) => [g.id, g.blocked.reason]));
  assert.deepEqual(await blocked(leo), {});
  srv.mark(ana, [...range('barrio', 1, 20), ...range('pirata', 1, 20)]);
  await set({ modes: { crosswords: false, adventure: false } });
  assert.deepEqual(await blocked(leo), { tinta: 'crosswords_off', olmo: 'crosswords_off', brasa: 'adventure_off' });
  assert.equal((await cardOf(leo, 'olmo')).blocked.message, 'Ahora no se puede: tu profe ha apagado los crucigramas.');
  // Ana ya tenía sus dos mapas: Olmo es suyo aunque los crucigramas estén apagados, y puede llevarlo.
  assert.deepEqual((await notice(ana)).ids, ['olmo']);
  assert.equal((await ok(ana.client.post('/api/guides/choose', { id: 'olmo' }))).equipped.guide, 'olmo');
  assert.deepEqual(await blocked(ana), { tinta: 'crosswords_off', brasa: 'adventure_off' });
  // La Campaña encendida, pero con tantos planetas apagados que no salen tres jefes.
  const packs = srv.services.packs.list().map(({ id }) => id);
  await set({ modes: { crosswords: true, adventure: true }, packs: Object.fromEntries(packs.map((id) => [id, ['alfa', 'beta'].includes(id)])) });
  assert.deepEqual(await blocked(leo), { brasa: 'packs_off' });
  boss(srv, leo, ['gamma']);                                                 // ya venció a uno de los apagados
  assert.deepEqual(await blocked(leo), {});
  // Con todo lo que se puede apagar, apagado, Tuerca se sigue vendiendo: la tienda no se apaga.
  await set({ modes: Object.fromEntries((await ok(teacher.client.get('/api/teacher/control'))).modes.map(({ id }) => [id, false])) });
  setCoins(srv, leo, PRICE);
  await ok(buy(leo));
});

test('un fallo al darlos no estropea ni la partida ni la entrada, y se dan la próxima vez', async (t) => {
  const srv = await startSolo(t);
  srv.setNow('2027-10-31T12:00:00Z');
  const ana = await srv.registerUser();
  srv.db.exec("CREATE TRIGGER roto BEFORE INSERT ON owned_guides BEGIN SELECT RAISE(ABORT, 'roto'); END");
  boss(srv, ana, ['alfa', 'beta', 'gamma']);
  const { rewards } = await play(ana);
  assert.ok(rewards.coins > 0);
  assert.equal(rewards.guides, undefined);
  assert.equal(await notice(ana), null);
  srv.db.exec('DROP TRIGGER roto');
  assert.deepEqual((await notice(ana)).ids, ['brasa']);
});

test('amigos y envíos: cada cual ve el guía del otro, sin nada que delate cómo lo consiguió', async (t) => {
  const srv = await startSolo(t);
  const [ana, leo] = [await srv.registerUser(), await srv.registerUser()];
  const [low, high] = [ana.id, leo.id].toSorted((a, b) => a - b);
  srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', 1, 1)").run(low, high, ana.id);
  srv.services.guides.grant(ana.id, 'tinta', 'dailyStreak');
  await ok(ana.client.post('/api/guides/choose', { id: 'tinta' }));
  const friends = await ok(leo.client.get('/api/friends'));
  assert.equal(friends.friends[0].equipped.guide, 'tinta');
  await finishPlay(srv, ana, 'barrio-01');
  await ok(ana.client.post('/api/crosswords/sends', { play: 'barrio-01', to: leo.id }));
  const { received: [got] } = await ok(leo.client.get('/api/crosswords/sends'));
  assert.equal(got.friend.equipped.guide, 'tinta');
  const { sent: [mine] } = await ok(ana.client.get('/api/crosswords/sends'));
  assert.equal(mine.friend.equipped.guide, 'lumi');
  // La cuenta de Leo no se entera de más: ni la lista de guías de Ana ni su fecha.
  assert.ok(!JSON.stringify([friends, got]).includes('dailyStreak'));
  assert.ok(JSON.stringify(await ok(leo.client.get(`/api/profile/${ana.username}`))).includes('"guide":"tinta"'));
});

test('exportar y borrar la cuenta: los guías van en la descarga y se van con ella', async (t) => {
  const srv = await startSolo(t);
  const [ana, leo] = [await srv.registerUser(), await srv.registerUser()];
  for (const who of [ana, leo]) srv.services.guides.grant(who.id, 'olmo', 'maps');
  await ok(ana.client.post('/api/guides/choose', { id: 'olmo' }));
  const { user, tables } = srv.services.accountData.exportUser(ana.id);
  assert.equal(user.equipped_guide, 'olmo');
  assert.deepEqual(tables.owned_guides.map(({ guide_id, source, acquired_at, seen_at }) => [guide_id, source, typeof acquired_at, typeof seen_at]), [['olmo', 'maps', 'string', 'string']]);
  assert.ok(srv.services.accountData.deleteUser(ana.id).deleted);
  assert.deepEqual(srv.services.accountData.remainingRows(ana.id), {});
  assert.deepEqual(srv.db.prepare('SELECT user_id FROM owned_guides').pluck().all(), [leo.id]);
  assert.deepEqual(srv.services.guides.settle(ana.id, { finished: true }), [], 'una partida que acaba después no la resucita');
});

test('copia de seguridad: lo restaurado manda, también si es de antes de los guías', async (t) => {
  const server = persistentServer(t);
  let srv = await server.boot();
  const ana = await srv.registerUser();
  reached(srv, ana, 10);
  await srv.db.backup(join(server.dataDir, 'antes.sqlite'));
  await notice(ana);
  await ok(ana.client.post('/api/guides/choose', { id: 'cometa' }));
  await srv.db.backup(join(server.dataDir, 'despues.sqlite'));
  // como la guardaría la versión de antes de los guías
  const old = new Database(join(server.dataDir, 'antes.sqlite'));
  old.exec("DROP TABLE owned_guides; ALTER TABLE users DROP COLUMN equipped_guide; DELETE FROM schema_migrations WHERE name = '550_guides'");
  old.close();
  const restore = async (file) => {
    copyFileSync(join(server.dataDir, file), join(server.dataDir, RESTORE_FILENAME));
    srv = await server.boot();
    return ok(sameSession(srv, ana.client).get('/api/me'));
  };
  const after = await restore('despues.sqlite');
  assert.deepEqual([after.user.equipped.guide, after.notices.guides], ['cometa', null], 'ya celebrado');
  const before = await restore('antes.sqlite');
  assert.deepEqual([before.user.equipped.guide, before.notices.guides], ['lumi', { ids: ['cometa'], before: true }]);
});
