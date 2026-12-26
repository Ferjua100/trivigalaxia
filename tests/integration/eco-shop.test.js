// Tienda por HTTP: catálogo, oferta del día, compras y los intentos de trampa habituales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POWERUPS } from '../../shared/constants.js';
import { CATALOG } from '../../shared/catalog.js';
import { startTestServer } from '../helpers.js';

const MY_MODULES = ['achievements.js', 'chests.js', 'daily.js', 'friends.js', 'leaderboards.js', 'missions.js', 'profile.js', 'shop.js', 'stats.js', 'inventory.js'];

async function start(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors.filter((e) => MY_MODULES.includes(e.file)).map((e) => `${e.file}: ${e.error.message}`), []);
  return srv;
}

const errorOf = (res) => [res.status, res.body?.error?.code];
const walletOf = async (client) => { const { user } = (await client.get('/api/me')).body; return { coins: user.coins, gems: user.gems }; };
const purchasesOf = (srv, userId) => srv.db.prepare('SELECT kind, item_id AS itemId, qty, currency, price, meta FROM purchases WHERE user_id = ? ORDER BY id').all(userId);

test('economía: todas las rutas exigen sesión', async (t) => {
  const srv = await start(t);
  const anon = srv.client();
  const routes = [
    ['get', '/api/shop'], ['post', '/api/shop/buy'],
    ['get', '/api/inventory'], ['post', '/api/inventory/equip'], ['post', '/api/inventory/chests/1/open'],
    ['get', '/api/daily'], ['post', '/api/daily/claim'], ['post', '/api/daily/wheel/spin'],
    ['get', '/api/missions'], ['post', '/api/missions/claim-all'], ['post', '/api/missions/d-aciertos-20/claim'],
    ['get', '/api/achievements'], ['post', '/api/achievements/seen'],
    ['get', '/api/leaderboards'], ['get', '/api/leaderboards/xp'],
    ['get', '/api/friends'], ['get', '/api/friends/search?q=ab'], ['post', '/api/friends/requests'],
    ['post', '/api/friends/requests/1/accept'], ['post', '/api/friends/requests/1/reject'], ['delete', '/api/friends/requests/1'], ['delete', '/api/friends/1'],
    ['get', '/api/profile/alguien'], ['get', '/api/stats'],
  ];
  for (const [method, path] of routes) {
    const res = await anon[method](path);
    assert.deepEqual(errorOf(res), [401, 'unauthorized'], `${method.toUpperCase()} ${path}`);
  }
});

test('tienda: el catálogo trae planetas, cosméticos, comodines y cofres con su estado', async (t) => {
  const srv = await start(t);
  const { client } = await srv.registerUser();
  const res = await client.get('/api/shop');
  assert.equal(res.status, 200);
  const shop = res.body;
  assert.deepEqual(Object.keys(shop).sort(), ['chests', 'day', 'emotes', 'guides', 'items', 'offer', 'packs', 'powerups', 'teacherPacks', 'wallet']);
  assert.deepEqual(shop.wallet, { coins: 150, gems: 5, xp: 0, level: 1, xpInLevel: 0, xpToNext: 60, trophies: 0 });

  const pack = (id) => shop.packs.find((p) => p.id === id);
  assert.deepEqual(shop.packs.map((p) => p.id), ['alfa', 'beta', 'gamma', 'delta', 'nivel', 'estrellas', 'racha', 'logro']);
  assert.deepEqual([pack('alfa').state, pack('alfa').owned, pack('alfa').price], ['owned', true, null]);
  assert.equal(pack('gamma').state, 'buyable');
  assert.equal(pack('gamma').price.currency, 'coins');
  assert.equal(pack('gamma').price.base, 100);
  assert.equal(pack('gamma').canAfford, true);
  assert.deepEqual(pack('delta').price, { currency: 'gems', amount: 5, base: 5, onOffer: false });
  assert.deepEqual([pack('nivel').state, pack('nivel').price, pack('nivel').canAfford], ['locked', null, false]);
  assert.equal(pack('nivel').howTo, 'Se consigue al llegar al nivel 2.');
  assert.equal(pack('estrellas').howTo, 'Se consigue al reunir 3 estrellas en la Campaña.');
  assert.equal(pack('racha').howTo, 'Se consigue al entrar 2 días seguidos.');
  assert.equal(pack('logro').howTo, 'Se consigue con el logro «Cerebrito».');
  assert.equal(pack('gamma').questions, undefined, 'la tienda nunca sirve preguntas');

  assert.deepEqual(Object.keys(shop.items), ['avatar', 'frame', 'theme', 'title']);
  // en este servidor no hay gigantes escritos: sus marcos no se pueden ganar y no se enseñan (docs/CRUCIGRAMAS.md §13)
  for (const kind of Object.keys(CATALOG)) assert.deepEqual(shop.items[kind].map((i) => i.id), CATALOG[kind].filter((i) => i.obtain.type !== 'giant').map((i) => i.id));
  const item = (kind, id) => shop.items[kind].find((i) => i.id === id);
  assert.deepEqual([item('avatar', 'lumi').state, item('avatar', 'lumi').equipped], ['owned', true]);
  assert.deepEqual([item('avatar', 'bolt').state, item('avatar', 'bolt').equipped], ['owned', false]);
  const rayo = item('avatar', 'rayo');
  assert.equal(rayo.state, 'buyable');
  assert.equal(rayo.price.base, 200);
  assert.equal(rayo.canAfford, rayo.price.amount <= 150);
  assert.deepEqual([item('avatar', 'unicornio').price.currency, item('avatar', 'unicornio').canAfford], ['gems', false]);
  const dino = item('avatar', 'dino');
  assert.deepEqual([dino.state, dino.price, dino.howTo], ['locked', null, 'Se consigue al llegar al nivel 5.']);
  assert.deepEqual(dino.progress, { current: 1, target: 5 });
  assert.equal(item('avatar', 'leon').howTo, 'Solo sale en los cofres. ¡Suerte!');
  assert.equal(item('avatar', 'rey').howTo, 'Se consigue al llegar a la liga Leyenda.');
  assert.equal(item('title', 'cazajefes').howTo, 'Se consigue con el logro «Cazajefes».');
  for (const kind of Object.keys(CATALOG)) for (const entry of shop.items[kind]) assert.ok(['owned', 'buyable', 'locked'].includes(entry.state) && entry.howTo && entry.name && entry.rarity);

  assert.deepEqual(shop.powerups.map((p) => p.id), Object.keys(POWERUPS));
  const fifty = shop.powerups.find((p) => p.id === 'fifty');
  assert.deepEqual([fifty.price, fifty.owned, fifty.maxQty, fifty.canAfford], [{ currency: 'coins', amount: 60 }, 2, 10, true]);

  const chest = (id) => shop.chests.find((c) => c.id === id);
  assert.deepEqual(shop.chests.map((c) => c.id), ['wood', 'silver', 'gold']);
  assert.deepEqual([chest('wood').state, chest('wood').price, chest('wood').maxQty], ['locked', null, 0]);
  assert.deepEqual([chest('silver').state, chest('silver').price, chest('silver').canAfford], ['buyable', { currency: 'coins', amount: 300 }, false]);
  assert.deepEqual(chest('gold').price, { currency: 'gems', amount: 15 });
  assert.ok(chest('gold').loot.length >= 4 && chest('gold').loot.every((line) => typeof line === 'string'));
});

test('tienda: la oferta del día es un artículo de monedas al −30 %, igual para todos y distinta cada día', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T09:00:00Z');
  const a = await srv.registerUser();
  const b = await srv.registerUser();
  const offerA = (await a.client.get('/api/shop')).body.offer;
  const offerB = (await b.client.get('/api/shop')).body.offer;
  assert.ok(offerA);
  assert.deepEqual({ ...offerA, endsInMs: 0 }, { ...offerB, endsInMs: 0 });
  assert.equal(offerA.currency, 'coins');
  assert.equal(offerA.discountPercent, 30);
  assert.equal(offerA.price, Math.round(offerA.basePrice * 0.7));
  assert.ok(offerA.endsInMs > 0 && offerA.endsInMs <= 86_400_000);
  assert.equal(offerA.owned, false);
  assert.deepEqual((await a.client.get('/api/shop')).body.offer.id, offerA.id, 'no cambia durante el día');

  // El artículo en oferta sale con el precio rebajado en su sitio del catálogo.
  const shop = (await a.client.get('/api/shop')).body;
  const listed = offerA.kind === 'pack' ? shop.packs.find((p) => p.id === offerA.id) : shop.items[offerA.kind].find((i) => i.id === offerA.id);
  assert.deepEqual(listed.price, { currency: 'coins', amount: offerA.price, base: offerA.basePrice, onOffer: true });
  const others = [...shop.packs, ...Object.values(shop.items).flat()].filter((x) => x.price && !(x.id === offerA.id && (x.kind ?? 'pack') === offerA.kind));
  assert.ok(others.every((x) => x.price.onOffer === false && x.price.amount === x.price.base));

  const seen = new Set([`${offerA.kind}/${offerA.id}`]);
  for (let i = 0; i < 12; i++) {
    srv.advanceDays(1);
    const offer = srv.services.shop.dailyOffer();
    assert.equal(offer.price, Math.round(offer.basePrice * 0.7));
    seen.add(`${offer.kind}/${offer.id}`);
  }
  assert.ok(seen.size >= 6, `solo ${seen.size} ofertas distintas en 13 días`);
});

test('tienda: comprar un planeta con monedas cobra, entrega, audita y avisa a logros', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T09:00:00Z');
  const { client, id } = await srv.registerUser();
  const offer = srv.services.shop.dailyOffer();
  const price = offer.kind === 'pack' && offer.id === 'gamma' ? offer.price : 100;
  const res = await client.post('/api/shop/buy', { kind: 'pack', id: 'gamma' });
  assert.equal(res.status, 200);
  assert.deepEqual({ ...res.body.purchase, id: 0, offer: false, basePrice: 100 }, { id: 0, kind: 'pack', itemId: 'gamma', qty: 1, currency: 'coins', price, basePrice: 100, offer: false });
  assert.deepEqual(res.body.rewards.packs, ['gamma']);
  assert.deepEqual(res.body.rewards.achievements.map((a) => a.id).sort(), ['primer-planeta', 'primera-compra']);
  assert.equal(res.body.rewards.coins, 90, 'monedas de los dos logros');
  assert.equal(res.body.wallet.coins, 150 - price + 90);

  const me = (await client.get('/api/me')).body.user;
  assert.ok(me.ownedPacks.includes('gamma'));
  assert.equal(me.coins, 150 - price + 90);
  assert.deepEqual(purchasesOf(srv, id).map((p) => [p.kind, p.itemId, p.qty, p.currency, p.price]), [['pack', 'gamma', 1, 'coins', price]]);
  const spent = srv.db.prepare("SELECT delta, reason FROM wallet_log WHERE user_id = ? AND delta < 0").all(id);
  assert.deepEqual(spent, [{ delta: -price, reason: 'shop:pack:gamma' }]);
  assert.equal(srv.db.prepare('SELECT source FROM owned_packs WHERE user_id = ? AND pack_id = ?').get(id, 'gamma').source, 'purchase');
  assert.equal((await client.get('/api/shop')).body.packs.find((p) => p.id === 'gamma').state, 'owned');

  // Comprarlo dos veces: no cobra otra vez.
  const again = await client.post('/api/shop/buy', { kind: 'pack', id: 'gamma' });
  assert.deepEqual(errorOf(again), [409, 'already_owned']);
  assert.equal((await walletOf(client)).coins, me.coins);
  assert.equal(purchasesOf(srv, id).length, 1);
});

test('tienda: dos compras a la vez del mismo planeta solo cobran una', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  srv.services.wallet.addCoins(id, 1000, 'test');
  const results = await Promise.all(Array.from({ length: 6 }, () => client.post('/api/shop/buy', { kind: 'pack', id: 'gamma' })));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.body?.error?.code === 'already_owned').length, 5);
  assert.equal(purchasesOf(srv, id).length, 1);
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM wallet_log WHERE user_id = ? AND reason = 'shop:pack:gamma'").get(id).n, 1);
});

test('tienda: sin saldo no se compra nada (monedas y gemas)', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  const before = await walletOf(client);
  const chest = await client.post('/api/shop/buy', { kind: 'chest', id: 'silver' });
  assert.deepEqual(errorOf(chest), [400, 'not_enough_coins']);
  assert.match(chest.body.error.message, /monedas/);
  const avatar = await client.post('/api/shop/buy', { kind: 'avatar', id: 'unicornio' });
  assert.deepEqual(errorOf(avatar), [400, 'not_enough_gems']);
  const gold = await client.post('/api/shop/buy', { kind: 'chest', id: 'gold' });
  assert.deepEqual(errorOf(gold), [400, 'not_enough_gems']);
  const many = await client.post('/api/shop/buy', { kind: 'powerup', id: 'shield', qty: 2 });
  assert.deepEqual(errorOf(many), [400, 'not_enough_coins'], '2 escudos = 180 monedas');

  assert.deepEqual(await walletOf(client), before);
  assert.equal(purchasesOf(srv, id).length, 0);
  assert.equal(srv.services.inventory.countChests(id), 0);
  assert.equal(srv.services.inventory.ownsItem(id, 'avatar', 'unicornio'), false);
  assert.equal(srv.services.inventory.getPowerups(id).shield, 1);
  // Justo con el saldo exacto sí se puede.
  srv.services.wallet.addCoins(id, 30, 'test');
  const exact = await client.post('/api/shop/buy', { kind: 'powerup', id: 'shield', qty: 2 });
  assert.equal(exact.status, 200);
  assert.deepEqual(exact.body.rewards.achievements.map((a) => a.id), ['primera-compra']);
  assert.equal((await walletOf(client)).coins, exact.body.rewards.coins, 'se queda a cero y solo suma el premio del logro');
});

test('tienda: lo que no se vende no se puede comprar', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  srv.services.rewards.grant(id, { coins: 5000, gems: 500 });
  const before = await walletOf(client);
  const cases = [
    [{ kind: 'pack', id: 'nivel' }, [403, 'locked']],
    [{ kind: 'pack', id: 'estrellas' }, [403, 'locked']],
    [{ kind: 'pack', id: 'logro' }, [403, 'locked']],
    [{ kind: 'pack', id: 'alfa' }, [409, 'already_owned']],
    [{ kind: 'pack', id: 'no-existe' }, [404, 'not_found']],
    [{ kind: 'avatar', id: 'dino' }, [403, 'locked']],      // por nivel
    [{ kind: 'avatar', id: 'leon' }, [403, 'locked']],      // solo en cofres
    [{ kind: 'avatar', id: 'rey' }, [403, 'locked']],       // por liga
    [{ kind: 'title', id: 'cerebrito' }, [403, 'locked']],  // por logro
    [{ kind: 'avatar', id: 'lumi' }, [409, 'already_owned']],
    [{ kind: 'frame', id: 'rayo' }, [404, 'not_found']],    // «rayo» es un avatar, no un marco
    [{ kind: 'theme', id: 'nada' }, [404, 'not_found']],
    [{ kind: 'powerup', id: 'turbo' }, [404, 'not_found']],
    [{ kind: 'chest', id: 'wood' }, [403, 'locked']],
    [{ kind: 'chest', id: 'diamante' }, [404, 'not_found']],
    [{ kind: 'powerup', id: '__proto__' }, [404, 'not_found']],
    [{ kind: 'chest', id: 'constructor' }, [404, 'not_found']],
  ];
  for (const [body, expected] of cases) {
    const res = await client.post('/api/shop/buy', body);
    assert.deepEqual(errorOf(res), expected, JSON.stringify(body));
    assert.ok(res.body.error.message.length > 5);
  }
  assert.deepEqual(await walletOf(client), before);
  assert.equal(purchasesOf(srv, id).length, 0);
});

test('tienda: datos mal formados y cantidades tramposas', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  srv.services.rewards.grant(id, { coins: 5000, gems: 500 });
  const before = await walletOf(client);
  const cases = [
    [{}, 'kind'],
    [{ kind: 'gema', id: 'x' }, 'kind'],
    [{ kind: ['pack'], id: 'gamma' }, 'kind'],
    [{ kind: 'pack' }, 'id'],
    [{ kind: 'pack', id: 7 }, 'id'],
    [{ kind: 'pack', id: '' }, 'id'],
    [{ kind: 'pack', id: 'x'.repeat(41) }, 'id'],
    [{ kind: 'powerup', id: 'fifty', qty: 0 }, 'qty'],
    [{ kind: 'powerup', id: 'fifty', qty: -5 }, 'qty'],
    [{ kind: 'powerup', id: 'fifty', qty: 1.5 }, 'qty'],
    [{ kind: 'powerup', id: 'fifty', qty: '3' }, 'qty'],
    [{ kind: 'powerup', id: 'fifty', qty: 11 }, 'qty'],
    [{ kind: 'powerup', id: 'fifty', qty: 1e9 }, 'qty'],
    [{ kind: 'chest', id: 'silver', qty: 6 }, 'qty'],
    [{ kind: 'pack', id: 'gamma', qty: 2 }, 'qty'],
    [{ kind: 'avatar', id: 'rayo', qty: 3 }, 'qty'],
  ];
  for (const [body, field] of cases) {
    const res = await client.post('/api/shop/buy', body);
    assert.deepEqual(errorOf(res), [400, 'validation'], JSON.stringify(body));
    assert.equal(res.body.error.details?.field, field, JSON.stringify(body));
  }
  assert.deepEqual(errorOf(await client.post('/api/shop/buy', '[1,2]')), [400, 'validation']);
  assert.deepEqual(errorOf(await client.post('/api/shop/buy', 'no es json')), [400, 'validation']);
  assert.deepEqual(await walletOf(client), before, 'ningún intento ha movido el saldo (ni lo ha aumentado)');
  assert.equal(purchasesOf(srv, id).length, 0);
});

test('tienda: comodines de 1 a 10 por compra y con tope en el inventario', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  srv.services.wallet.addCoins(id, 20000, 'test');
  const before = await walletOf(client);
  const res = await client.post('/api/shop/buy', { kind: 'powerup', id: 'double', qty: 10 });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.rewards.powerups, { double: 10 });
  assert.equal(res.body.purchase.price, 800);
  assert.equal(res.body.wallet.coins, before.coins - 800 + res.body.rewards.coins);
  assert.equal((await client.get('/api/me')).body.user.powerups.double, 10);
  const one = await client.post('/api/shop/buy', { kind: 'powerup', id: 'skip' });
  assert.equal(one.body.purchase.qty, 1, 'sin qty se compra uno');
  assert.equal(one.body.purchase.price, 40);

  // Tope de 99 por tipo: con 95 ya no caben 5 más... ni cobra.
  srv.services.inventory.addPowerup(id, 'double', 85);
  const coins = (await walletOf(client)).coins;
  assert.deepEqual(errorOf(await client.post('/api/shop/buy', { kind: 'powerup', id: 'double', qty: 5 })), [409, 'conflict']);
  assert.equal((await walletOf(client)).coins, coins);
  assert.equal((await client.get('/api/shop')).body.powerups.find((p) => p.id === 'double').maxQty, 4);
  assert.equal((await client.post('/api/shop/buy', { kind: 'powerup', id: 'double', qty: 4 })).status, 200);
  assert.equal(srv.services.inventory.getPowerups(id).double, 99);
  assert.equal((await client.get('/api/shop')).body.powerups.find((p) => p.id === 'double').maxQty, 0);
});

test('tienda: cofres de plata con monedas y de oro con gemas', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  srv.services.rewards.grant(id, { coins: 1000, gems: 20 });
  const silver = await client.post('/api/shop/buy', { kind: 'chest', id: 'silver', qty: 2 });
  assert.equal(silver.status, 200);
  assert.deepEqual(silver.body.rewards.chests, ['silver', 'silver']);
  assert.deepEqual([silver.body.purchase.currency, silver.body.purchase.price], ['coins', 600]);
  const gold = await client.post('/api/shop/buy', { kind: 'chest', id: 'gold' });
  assert.deepEqual([gold.body.purchase.currency, gold.body.purchase.price], ['gems', 15]);
  assert.equal(gold.body.wallet.gems, 25 - 15);
  assert.deepEqual(srv.services.inventory.listChests(id).map((c) => [c.type, c.source]), [['silver', 'purchase'], ['silver', 'purchase'], ['gold', 'purchase']]);
  assert.equal((await client.get('/api/me')).body.notices.chests, 3);
  assert.deepEqual(errorOf(await client.post('/api/shop/buy', { kind: 'chest', id: 'gold' })), [400, 'not_enough_gems']);
});

test('tienda: cosméticos con monedas y con gemas; la oferta del día cobra el precio rebajado', async (t) => {
  const srv = await start(t);
  srv.setNow('2031-05-05T09:00:00Z');
  const { client, id } = await srv.registerUser();
  srv.services.rewards.grant(id, { coins: 5000, gems: 100 });
  const offer = (await client.get('/api/shop')).body.offer;

  const start0 = await walletOf(client);
  const bought = await client.post('/api/shop/buy', { kind: offer.kind, id: offer.id });
  assert.equal(bought.status, 200);
  assert.deepEqual([bought.body.purchase.price, bought.body.purchase.basePrice, bought.body.purchase.offer], [offer.price, offer.basePrice, true]);
  assert.equal(bought.body.wallet.coins, start0.coins - offer.price + bought.body.rewards.coins);
  assert.deepEqual(JSON.parse(purchasesOf(srv, id)[0].meta), { offer: true, basePrice: offer.basePrice, discountPercent: 30 });
  const after = (await client.get('/api/shop')).body.offer;
  assert.deepEqual([after.id, after.owned, after.canAfford], [offer.id, true, false], 'la oferta no salta a otro artículo al comprarla');

  // Un cosmético de gemas (precio normal).
  const gems = (await walletOf(client)).gems;
  const neon = await client.post('/api/shop/buy', { kind: 'frame', id: 'neon' });
  assert.deepEqual(neon.body.rewards.items, [{ kind: 'frame', id: 'neon' }]);
  assert.deepEqual([neon.body.purchase.currency, neon.body.purchase.price, neon.body.purchase.offer], ['gems', 25, false]);
  assert.equal(neon.body.wallet.gems, gems - 25);
  assert.equal(srv.db.prepare("SELECT source FROM owned_items WHERE user_id = ? AND kind = 'frame' AND item_id = 'neon'").get(id).source, 'purchase');
  assert.deepEqual(errorOf(await client.post('/api/shop/buy', { kind: 'frame', id: 'neon' })), [409, 'already_owned']);

  // Otro jugador, otro día: el mismo artículo vuelve a su precio normal (si ya no es la oferta).
  srv.advanceDays(1);
  const next = srv.services.shop.dailyOffer();
  if (next.id !== offer.id || next.kind !== offer.kind) {
    const other = await srv.registerUser();
    srv.services.rewards.grant(other.id, { coins: 5000 });
    const full = await other.client.post('/api/shop/buy', { kind: offer.kind, id: offer.id });
    assert.deepEqual([full.body.purchase.price, full.body.purchase.offer], [offer.basePrice, false]);
  }
  assert.equal(srv.services.shop.history(id).length, 2);
});

test('tienda: un evento purchase llega a quien escuche, con tipo, id, moneda y precio', async (t) => {
  const srv = await start(t);
  const { client, id } = await srv.registerUser();
  const heard = [];
  srv.services.events.on('purchase', (userId, data) => { heard.push({ userId, ...data }); }, { name: 'test' });
  srv.services.events.on('pack_owned', (userId, data) => { heard.push({ userId, type: 'pack_owned', ...data }); }, { name: 'test' });
  await client.post('/api/shop/buy', { kind: 'powerup', id: 'freeze', qty: 2 });
  await client.post('/api/shop/buy', { kind: 'pack', id: 'delta' });
  await client.post('/api/shop/buy', { kind: 'pack', id: 'nivel' }); // falla: no hay evento
  assert.deepEqual(heard, [
    { userId: id, kind: 'powerup', id: 'freeze', currency: 'coins', price: 100, qty: 2 },
    { userId: id, type: 'pack_owned', packId: 'delta', totalOwned: 3 },
    { userId: id, kind: 'pack', id: 'delta', currency: 'gems', price: 5, qty: 1 },
  ]);
});
