// Planeta Brújula: añadir el planeta 24 a un juego en marcha. Quien ya jugaba conserva nivel, estrellas, logros, planetas y partida a medias.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contentWithBrujula } from '../fixtures/brujula.js';
import { startTestServer } from '../helpers.js';
import { NOW, isTap } from '../mapas-kit.js';
import { fails, ok, sendAnswer } from '../solo-kit.js';

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'tg-brujula-'));
  const servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const contents = contentWithBrujula(root);
  return async (which) => {
    const srv = await startTestServer({ config: { DATA_DIR: join(root, 'data'), ...contents[which] } });
    servers.push(srv);
    assert.deepEqual([srv.ctx.loader.errors, srv.services.packs.skipped()], [[], []]);
    return srv;
  };
}
const answerRight = (srv, question) => {
  const q = srv.services.questions.getQuestion(question.id);
  if (isTap(q)) return srv.services.maps.numberOf(q.map, q.a[0]);
  if (q.t === 'truefalse') return q.a;
  if (q.t === 'write') return q.a;
  if (q.t === 'multiple') return question.options.indexOf(q.o[q.a]);
  return null;
};

test('añadir el planeta 24: nada de lo que ya se tenía cambia, y la partida a medias sigue', async (t) => {
  const boot = setup(t);
  let srv = await boot('before');
  const old = srv.services.packs.list().map((p) => p.id);
  assert.equal(old.length, 23);
  const ana = await srv.registerUser();
  for (const id of old) srv.services.packs.addOwned(ana.id, id, 'test');
  const insert = srv.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, first_cleared_at, updated_at) VALUES (?, ?, ?, 3, 900, 8, 1, ?, ?)');
  for (const pack of old) for (let level = 1; level <= 10; level++) insert.run(ana.id, pack, level, srv.ctx.now(), srv.ctx.now());
  srv.db.prepare('UPDATE users SET xp = 54321 WHERE id = ?').run(ana.id);
  srv.services.achievements.evaluateAll(ana.id);
  const started = await ok(ana.client.post('/api/games', { mode: 'adventure', packId: 'mates', level: 3, ...NOW }));
  const daily = await ok(ana.client.get('/api/daily/challenge')).catch(() => null);
  const everything = async (client) => ({
    achievements: (await ok(client.get('/api/achievements'))).achievements.map((a) => a.tiers.map((x) => x.achieved)),
    planets: (await ok(client.get('/api/adventure'))).planets.filter((p) => p.packId !== 'mapas'),
    totals: (await ok(client.get('/api/adventure'))).totals,
    wallet: srv.services.users.getWallet(ana.id),
    owned: srv.services.packs.ownedIds?.(ana.id),
  });
  const before = await everything(ana.client);
  assert.deepEqual([before.totals.planets, before.totals.stars, before.totals.maxStars], [23, 690, 690]);
  await srv.stop();

  srv = await boot('after');
  const client = await srv.login(ana.username);
  assert.deepEqual((await ok(client.get('/api/games/current?formats=2'))).question.id, started.question.id);
  await ok(sendAnswer(client, started.question, { answer: null }));
  await ok(client.post('/api/games/current/abandon'));
  srv.services.achievements.evaluateAll(ana.id);
  const after = await everything(client);
  assert.deepEqual(after.achievements, before.achievements);
  assert.deepEqual(after.planets, before.planets);
  assert.deepEqual([after.wallet.level, after.wallet.coins, after.owned], [before.wallet.level, before.wallet.coins, before.owned]);
  assert.deepEqual([after.totals.planets, after.totals.ownedPlanets, after.totals.levelCount, after.totals.stars, after.totals.maxStars, after.totals.planetsCompleted], [24, 23, 240, 690, 720, 23]);
  if (daily) assert.deepEqual((await ok(client.get('/api/daily/challenge'))).packId, daily.packId);

  // Cuesta 600 monedas, como Banderas, y se compra y se juega como los demás.
  const { packs, totals } = await ok(client.get('/api/packs'));
  const pack = packs.at(-1);
  assert.deepEqual([pack.id, pack.order, pack.unlock, pack.owned], ['mapas', 24, { type: 'coins', price: 600 }, false]);
  assert.ok(Object.values(pack.questionCounts).every((count) => count >= 100));
  assert.ok(!('maps' in pack) && !('imageOnly' in pack));
  assert.deepEqual([totals.total, totals.maxStars], [24, 720]);
  const buy = () => client.post('/api/shop/buy', { kind: 'pack', id: 'mapas' });
  const setCoins = (coins) => srv.db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(coins, ana.id);
  while (srv.services.shop.dailyOffer()?.id === 'mapas') srv.advanceTime(24 * 3600e3);       // el día que está de oferta cuesta menos
  setCoins(599);
  await fails(buy(), 400, 'not_enough_coins');
  setCoins(600);
  await ok(buy());
  const seen = [];
  let { question } = await ok(client.post('/api/games', { mode: 'adventure', packId: 'mapas', level: 1, ...NOW }));
  while (question) { seen.push(question); ({ question } = await ok(sendAnswer(client, question, { answer: answerRight(srv, question) }, { advance: true }))); }
  assert.ok(seen.every((q) => q.packId === 'mapas') && Math.abs(seen.filter(isTap).length * 2 - seen.length) <= 1);

  // Una pestaña de antes también lo puede jugar: con las de elegir y las tarjetas.
  ({ question } = await ok(client.post('/api/games', { mode: 'classic', packIds: ['mapas'], difficulty: 1, formats: 1 })));
  assert.ok(question && !isTap(question));
});

test('volver a la versión sin el planeta: el juego arranca y se sigue jugando; al ponerlo otra vez, sigue comprado', async (t) => {
  const boot = setup(t);
  let srv = await boot('after');
  const ana = await srv.registerUser();
  srv.services.packs.addOwned(ana.id, 'mapas', 'test');
  await ok(ana.client.post('/api/games', { mode: 'classic', packIds: ['mapas'], difficulty: 1, ...NOW }));
  await srv.stop();
  srv = await boot('before');
  let client = await srv.login(ana.username);
  assert.ok((await client.get('/api/games/current?formats=2')).status < 500);
  assert.equal((await ok(client.get('/api/packs'))).packs.length, 23);
  await ok(client.post('/api/games/current/abandon'));
  await ok(client.post('/api/games', { mode: 'classic', packIds: ['mates'], difficulty: 1, ...NOW }));
  await srv.stop();
  srv = await boot('after');
  client = await srv.login(ana.username);
  assert.equal((await ok(client.get('/api/packs'))).packs.at(-1).owned, true);
});
