// Camino de niveles (docs/NIVELES.md §4.6): subir de nivel paga con la tabla de shared/levels.js. Un nivel, varios de
// golpe, las nueve clases de premio, las subidas de rango, llegar al 100, los logros de nivel y la tienda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHESTS, MAX_LEVEL, levelFromXp, xpToNext } from '../../shared/constants.js';
import { CATALOG, findItem } from '../../shared/catalog.js';
import { LEVEL_TRACK, RANKS, levelReward, rankFor, rankUpAt, trackEntry } from '../../shared/levels.js';
import { startTestServer } from '../helpers.js';
import { fails, ok } from '../solo-kit.js';
import { TRACK_PACKS, canon, gained, holdings, levelsPaid, sumBundles, xpForLevel } from '../niveles-kit.js';

const start = async (t, opts = {}) => {
  const srv = await startTestServer({ packs: TRACK_PACKS, ...opts });
  t.after(() => srv.close());
  return srv;
};
/** Lo que da la tabla del nivel `from` + 1 al `to`, con el planeta de nivel de los paquetes de prueba (en el 8). */
const tableFrom = (srv, from, to) => sumBundles(Array.from({ length: to - from }, (_, i) => levelReward(from + 1 + i, { packs: srv.services.control.activePacks() })));
const LEVEL_UP_KEYS = ['coins', 'gems', 'powerups', 'chests', 'items', 'packs'];

test('subir un nivel: el premio es el de la tabla y viaja entero en levelUps, con `powerups`', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  assert.equal(levelsPaid(srv, id), 1, 'una cuenta nueva nace con el Camino: nivel 1 pagado');
  const me = (await ok(client.get('/api/me'))).user;
  assert.deepEqual([me.level, me.xpInLevel, me.xpToNext], [1, 0, 60]);

  // Le falta 1 de experiencia: todavía nada.
  const almost = srv.services.rewards.grant(id, { xp: xpToNext(1) - 1 });
  assert.deepEqual([almost.levelUps, levelsPaid(srv, id)], [[], 1]);

  const before = holdings(srv, id);
  const up = srv.services.rewards.grant(id, { xp: 1 });
  assert.deepEqual(up.levelUps, [{ level: 2, rewards: { coins: 50, gems: 1, powerups: {}, chests: [], items: [{ kind: 'frame', id: 'fugaz' }], packs: [] } }]);
  assert.deepEqual(Object.keys(up.levelUps[0].rewards), LEVEL_UP_KEYS);
  assert.deepEqual([up.coins, up.gems, up.items, up.packs, up.chests, up.powerups], [0, 0, [], [], [], {}], 'el premio del nivel no sale además suelto');
  assert.deepEqual(gained(before, holdings(srv, id)), { coins: 50, gems: 1, powerups: {}, chests: [], items: ['frame/fugaz'], packs: [] });
  assert.equal(levelsPaid(srv, id), 2);

  const after = (await ok(client.get('/api/me')));
  assert.deepEqual([after.user.level, after.user.xpInLevel, after.user.xpToNext], [2, 0, 100]);
  assert.equal(after.notices.levelNews, null, 'subir jugando no es una novedad del Camino');
  // El marco recién ganado se puede poner.
  assert.equal((await ok(client.post('/api/inventory/equip', { kind: 'frame', id: 'fugaz' }))).equipped.frame, 'fugaz');
});

test('varios niveles de golpe: cada premio sale en SU nivel, una sola vez, aunque por medio salten logros y desbloqueos', async (t) => {
  const srv = await start(t);
  const { id } = await srv.registerUser();
  const levels = [];
  srv.services.events.on('level_up', (userId, data) => { if (userId === id) levels.push(data.level); });
  const before = holdings(srv, id);
  const out = srv.services.rewards.grant(id, { xp: xpForLevel(12) + 5 });

  assert.deepEqual(out.levelUps.map((up) => up.level), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(levels, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "un 'level_up' por nivel");
  const packs = srv.services.control.activePacks();
  for (const up of out.levelUps) assert.deepEqual(up.rewards, levelReward(up.level, { packs }), `nivel ${up.level}`);
  const byLevel = Object.fromEntries(out.levelUps.map((up) => [up.level, up.rewards]));
  assert.deepEqual(byLevel[4].powerups, { double: 1, skip: 1 });
  assert.deepEqual([byLevel[5].items, byLevel[5].chests], [[{ kind: 'avatar', id: 'dino' }], ['wood']]);
  assert.deepEqual([byLevel[8].packs, byLevel[8].coins], [['abisal'], 150], 'el planeta de nivel sale en el 8, con su bolsa de monedas');
  assert.deepEqual([byLevel[9].gems, byLevel[9].coins], [3, 50]);
  assert.deepEqual(byLevel[12].items, [{ kind: 'theme', id: 'selva' }, { kind: 'title', id: 'piloto' }]);
  // El logro del nivel 5 salta por el camino y llama a los desbloqueos: no se adelanta a los niveles siguientes.
  assert.deepEqual(out.achievements.filter((a) => a.id === 'nivel-5').map((a) => a.tier), [1]);
  assert.deepEqual([out.items, out.packs], [[], []], 'nada de nivel sale suelto, fuera de levelUps');
  // El planeta del nivel 8 es su primer planeta nuevo: ese logro y sus monedas van aparte, no dentro del premio del nivel.
  assert.ok(out.achievements.some((a) => a.id === 'primer-planeta'));
  const fromAchievements = out.achievements.reduce((sum, a) => sum + (a.reward.coins ?? 0), 0);
  assert.ok(fromAchievements >= 60 + 100, 'al menos, los logros del primer planeta y del nivel 5');
  assert.equal(out.coins, fromAchievements, 'en el total solo van las monedas de los logros');

  const got = gained(before, holdings(srv, id));
  const table = canon(tableFrom(srv, 1, 12));
  assert.deepEqual([got.powerups, got.chests, got.items, got.packs], [table.powerups, table.chests, table.items, table.packs]);
  const fromLevels = (currency) => srv.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND currency = ? AND reason LIKE 'level\\_%' ESCAPE '\\'").pluck().get(id, currency);
  assert.deepEqual([fromLevels('coins'), fromLevels('gems')], [table.coins, table.gems], 'monedas y gemas de los niveles, ni una más');
  assert.equal(levelsPaid(srv, id), 12);
});

test('subida de rango: los niveles 10, 20… 90 dan el avatar del rango, un cofre bueno y más monedas y gemas', async (t) => {
  const srv = await start(t, { config: { CORE_ONLY: true } });
  const { id } = await srv.registerUser();
  for (const rank of RANKS.slice(1)) {
    const level = rank.from;
    srv.services.rewards.grant(id, { xp: xpForLevel(level) - srv.services.users.getById(id).xp - 1 });
    assert.equal(levelFromXp(srv.services.users.getById(id).xp).level, level - 1);
    const before = holdings(srv, id);
    const { levelUps } = srv.services.rewards.grant(id, { xp: 1 });
    assert.deepEqual(levelUps.map((up) => up.level), [level]);
    const { rewards } = levelUps[0];
    assert.equal(rankUpAt(level).id, rank.id, `en el ${level} se estrena ${rank.name}`);
    assert.equal(rankFor(level - 1).index, rank.index - 1);
    assert.equal(rewards.items[0].kind, 'avatar', `nivel ${level}: avatar de rango`);
    assert.equal(findItem('avatar', rewards.items[0].id).obtain.value, level);
    assert.deepEqual(rewards.chests, [level >= 50 ? 'gold' : 'silver']);
    assert.ok(rewards.coins >= 100 && rewards.gems >= 2);
    assert.deepEqual(gained(before, holdings(srv, id)), canon(rewards), 'lo que dice levelUps es lo que ha recibido');
  }
  assert.equal(levelsPaid(srv, id), 90);
});

test('premios de cada clase: avatar, marco, tema, título, comodines, cofre, monedas, gemas y planeta llegan a la mochila', async (t) => {
  const srv = await start(t, { config: { CORE_ONLY: true } });
  const packs = srv.services.control.activePacks();
  const seen = new Set();
  // Un nivel de cada clase de premio principal, subido de uno en uno por un jugador que está justo en el anterior.
  for (const entry of LEVEL_TRACK) {
    if (seen.has(entry.main.type)) continue;
    seen.add(entry.main.type);
    const { id } = await srv.registerUser();
    srv.services.rewards.grant(id, { xp: xpForLevel(entry.level) - 1 });
    const before = holdings(srv, id);
    const { levelUps } = srv.services.rewards.grant(id, { xp: 1 });
    const { rewards } = levelUps[0];
    assert.deepEqual([levelUps.length, levelUps[0].level], [1, entry.level]);
    assert.deepEqual(rewards, levelReward(entry.level, { packs }), `nivel ${entry.level} (${entry.main.type})`);
    assert.deepEqual(gained(before, holdings(srv, id)), canon(rewards));
    const { main } = entry;
    if (main.type === 'coins') assert.equal(rewards.coins, main.amount);
    else if (main.type === 'gems') assert.equal(rewards.gems, main.amount);
    else if (main.type === 'powerups') assert.deepEqual(rewards.powerups, main.powerups);
    else if (main.type === 'chest') assert.ok(rewards.chests.includes(main.chest) && CHESTS[main.chest]);
    else if (main.type === 'planet') assert.deepEqual(rewards.packs, ['abisal']);
    else assert.ok(rewards.items.some((item) => item.kind === main.kind && item.id === main.id) && srv.services.inventory.ownsItem(id, main.kind, main.id));
  }
  assert.deepEqual([...seen].sort(), ['avatar', 'chest', 'coins', 'frame', 'gems', 'planet', 'powerups', 'theme', 'title']);
});

test('con el planeta de nivel apagado por el profe, el nivel 8 da su bolsa de monedas y el planeta llega al encenderlo', async (t) => {
  const srv = await start(t);
  const { id } = await srv.registerUser();
  const teacher = await srv.registerUser({ teacher: true });
  srv.services.control.update(teacher.id, { packs: { abisal: false } });
  const { levelUps } = srv.services.rewards.grant(id, { xp: xpForLevel(8) });
  assert.deepEqual(levelUps.at(-1), { level: 8, rewards: { coins: 150, gems: 1, powerups: {}, chests: [], items: [], packs: [] } });
  assert.equal(srv.services.packs.owns(id, 'abisal'), false);
  srv.services.control.update(teacher.id, { packs: { abisal: true } });
  assert.deepEqual(srv.services.progression.checkUnlocks(id).packs, ['abisal'], 'los desbloqueos automáticos lo dan al volver a encenderlo');
  assert.equal(levelsPaid(srv, id), 8);
});

test('llegar al 100: el Camino entero se cobra una vez, con sus 44 cosméticos nuevos, y luego ya no hay más niveles', async (t) => {
  const srv = await start(t, { config: { CORE_ONLY: true } });
  const { client, id } = await srv.registerUser();
  const before = holdings(srv, id);
  const out = srv.services.rewards.grant(id, { xp: xpForLevel(MAX_LEVEL) });
  assert.equal(xpForLevel(MAX_LEVEL), 121_860);
  assert.deepEqual(out.levelUps.map((up) => up.level), Array.from({ length: 99 }, (_, i) => i + 2));
  assert.deepEqual(out.levelUps.at(-1).rewards, { coins: 1000, gems: 10, powerups: {}, chests: ['gold'], items: [{ kind: 'avatar', id: 'superlumi' }], packs: [] });

  const got = gained(before, holdings(srv, id));
  assert.deepEqual(got, canon(tableFrom(srv, 1, MAX_LEVEL)));
  assert.deepEqual([got.coins, got.gems], [9875, 199], 'lo que reparte el Camino entero (docs/NIVELES.md §4.8)');
  assert.equal(Object.values(got.powerups).reduce((a, b) => a + b, 0), 78);
  assert.deepEqual(got.chests.reduce((count, type) => ({ ...count, [type]: (count[type] ?? 0) + 1 }), {}), { gold: 10, silver: 9, wood: 10 });
  const levelItems = Object.entries(CATALOG).flatMap(([kind, items]) => items.filter((item) => item.obtain.type === 'level').map((item) => `${kind}/${item.id}`)).sort();
  assert.deepEqual(got.items, levelItems, 'todos los cosméticos de nivel del catálogo, y solo esos');
  assert.equal(levelItems.length, 55, 'los 44 nuevos y los 11 que ya se daban por nivel');
  assert.equal(levelsPaid(srv, id), MAX_LEVEL);

  const me = (await ok(client.get('/api/me'))).user;
  assert.deepEqual([me.level, me.xpInLevel, me.xpToNext], [100, 0, 0]);
  // Más experiencia en el nivel máximo: se suma, pero no hay nivel 101 ni premio.
  const more = srv.services.rewards.grant(id, { xp: 50_000 });
  assert.deepEqual([more.levelUps, more.xp], [[], 50_000]);
  assert.deepEqual(gained(holdings(srv, id), holdings(srv, id)), { coins: 0, gems: 0, powerups: {}, chests: [], items: [], packs: [] });
  assert.equal(levelsPaid(srv, id), MAX_LEVEL);
  assert.equal(trackEntry(MAX_LEVEL + 1), null);
});

test('los logros de nivel (5, 15, 30 y 50) saltan en su nivel y una sola vez', async (t) => {
  const srv = await start(t);
  const { id } = await srv.registerUser();
  const reach = (level) => srv.services.rewards.grant(id, { xp: xpForLevel(level) - srv.services.users.getById(id).xp });
  const levelAchievements = (rewards) => rewards.achievements.filter((a) => a.id.startsWith('nivel-')).map((a) => `${a.id}:${a.tier}`);
  assert.deepEqual(levelAchievements(reach(4)), []);
  assert.deepEqual(levelAchievements(reach(5)), ['nivel-5:1']);
  assert.deepEqual(levelAchievements(reach(14)), []);
  assert.deepEqual(levelAchievements(reach(16)), ['nivel-5:2']);
  assert.deepEqual(levelAchievements(reach(29)), []);
  assert.deepEqual(levelAchievements(reach(51)), ['nivel-5:3', 'nivel-50:1'], 'del 29 al 51 de golpe: los dos, una vez cada uno');
  assert.deepEqual(levelAchievements(reach(60)), []);
  const tiers = Object.fromEntries(srv.db.prepare("SELECT achievement_id, tier FROM achievements_state WHERE user_id = ? AND achievement_id LIKE 'nivel-%'").raw().all(id));
  assert.deepEqual(tiers, { 'nivel-5': 3, 'nivel-50': 1 });
  assert.equal(srv.db.prepare("SELECT COUNT(*) FROM wallet_log WHERE user_id = ? AND reason = 'achievement' AND currency = 'gems' AND delta IN (1, 3, 6, 15)").pluck().get(id), 4);
});

test('tienda y colección: lo de nivel no se compra, dice en qué nivel se consigue y no sale en cofres ni en la oferta del día', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  srv.services.wallet.addCoins(id, 50_000, 'test');
  srv.services.wallet.addGems(id, 500, 'test');
  const level = Object.entries(CATALOG).flatMap(([kind, items]) => items.filter((item) => item.obtain.type === 'level').map((item) => ({ kind, ...item })));

  const shop = await ok(client.get('/api/shop'));
  const collection = await ok(client.get('/api/inventory'));
  for (const view of [shop.items, collection.items]) {
    for (const item of level) {
      const shown = view[item.kind].find((entry) => entry.id === item.id);
      assert.deepEqual([shown.state, shown.price, shown.canAfford, shown.owned], ['locked', null, false, false], `${item.kind}/${item.id}`);
      assert.equal(shown.howTo, `Se consigue al llegar al nivel ${item.obtain.value}.`);
      assert.deepEqual([shown.obtain, shown.progress], [{ type: 'level', value: item.obtain.value }, { current: 1, target: item.obtain.value }]);
    }
  }
  // Ni con dinero de sobra: no se venden, y el mensaje dice dónde se consiguen.
  for (const item of [{ kind: 'frame', id: 'fugaz', value: 2 }, { kind: 'avatar', id: 'toby', value: 15 }, { kind: 'theme', id: 'marte', value: 27 }, { kind: 'title', id: 'trotaplanetas', value: 14 }, { kind: 'avatar', id: 'superlumi', value: 100 }]) {
    const error = await fails(client.post('/api/shop/buy', { kind: item.kind, id: item.id }), 403, 'locked');
    assert.equal(error.message, `Eso no se vende. Se consigue al llegar al nivel ${item.value}.`);
    assert.equal(srv.services.inventory.ownsItem(id, item.kind, item.id), false);
    // Tampoco se puede poner lo que aún no se tiene.
    assert.notEqual((await client.post('/api/inventory/equip', { kind: item.kind, id: item.id })).status, 200);
  }
  assert.equal(srv.services.users.getById(id).coins, 50_150, 'no se ha cobrado nada');

  // Ni en cofres ni en la oferta del día (un año entero de ofertas).
  const { droppableItems } = await import('../../server/data/loot.js');
  const drops = droppableItems(['comun', 'raro', 'epico', 'legendario']);
  const levelIds = new Set(level.map((item) => `${item.kind}/${item.id}`));
  assert.ok(drops.length > 0 && drops.every((drop) => !levelIds.has(`${drop.kind}/${drop.id}`)));
  for (let day = 0; day < 365; day++) {
    const offer = srv.services.shop.dailyOffer(new Date(Date.UTC(2027, 0, 1 + day)).toISOString().slice(0, 10));
    assert.ok(!offer || !levelIds.has(`${offer.kind}/${offer.id}`));
  }

  // Al llegar al nivel 15, lo de los niveles 2 a 15 es suyo (y lo demás sigue cerrado, con el progreso al día).
  srv.services.rewards.grant(id, { xp: xpForLevel(15) });
  const mine = (await ok(client.get('/api/inventory'))).items;
  for (const item of level) {
    const shown = mine[item.kind].find((entry) => entry.id === item.id);
    assert.equal(shown.owned, item.obtain.value <= 15, `${item.kind}/${item.id}`);
    assert.equal(shown.state, item.obtain.value <= 15 ? 'owned' : 'locked');
    assert.deepEqual(shown.progress, { current: Math.min(15, item.obtain.value), target: item.obtain.value });
  }
  await fails(client.post('/api/shop/buy', { kind: 'avatar', id: 'toby' }), 409, 'already_owned');
  assert.equal((await ok(client.post('/api/inventory/equip', { kind: 'avatar', id: 'toby' }))).equipped.avatar, 'toby');
});
