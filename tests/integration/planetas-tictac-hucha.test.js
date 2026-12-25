// Planetas Tictac (relojes) y Hucha (dinero): añadir los planetas 25 y 26 a un juego en marcha. Quien ya jugaba conserva nivel, estrellas, logros,
// planetas y partida a medias; se compran y se juegan como los demás; y sus preguntas con sonido se sirven y se corrigen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startTestServer } from '../helpers.js';
import { fails, ok, sendAnswer } from '../solo-kit.js';

const CONTENT = fileURLToPath(new URL('../../content/', import.meta.url));
const read = (...path) => JSON.parse(readFileSync(join(CONTENT, ...path), 'utf8'));
const NEW = ['relojes', 'dinero'];
const NOW = { formats: 2, sounds: 1 };

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'tg-tictac-')), before = join(root, 'antes'), servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  cpSync(CONTENT, before, { recursive: true });
  const manifest = read('packs.manifest.json');
  writeFileSync(join(before, 'packs.manifest.json'), JSON.stringify({ ...manifest, packs: manifest.packs.filter((p) => p.order < 25) }));
  return async (which) => {
    const srv = await startTestServer({ config: { DATA_DIR: join(root, 'data'), CONTENT_DIR: which === 'antes' ? before : CONTENT } });
    servers.push(srv);
    assert.deepEqual([srv.ctx.loader.errors, srv.services.packs.skipped()], [[], []]);
    return srv;
  };
}
/** La respuesta buena, en las posiciones servidas. */
const rightAnswer = (srv, question) => {
  const q = srv.services.questions.getQuestion(question.id);
  if (q.t === 'multiple') return question.options.indexOf(q.o[q.a]);
  if (q.t === 'match') return question.left.map((card) => question.right.findIndex((other) => other.text === q.r[q.l.indexOf(card.text)]));
  if (q.t === 'order') return q.o.map((text) => question.items.findIndex((item) => item.text === text));
  return q.a;
};

test('añadir Tictac y Hucha a un juego en marcha: nada cambia, se compran a 500 y se juegan hasta el jefe', async (t) => {
  const boot = setup(t);
  let srv = await boot('antes');
  const old = srv.services.packs.list().map((p) => p.id);
  assert.equal(old.length, 24);
  const ana = await srv.registerUser();
  for (const id of old) srv.services.packs.addOwned(ana.id, id, 'test');
  const insert = srv.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, first_cleared_at, updated_at) VALUES (?, ?, ?, 3, 900, 8, 1, ?, ?)');
  for (const pack of old) for (let level = 1; level <= 10; level++) insert.run(ana.id, pack, level, srv.ctx.now(), srv.ctx.now());
  srv.services.achievements.evaluateAll(ana.id);
  const started = await ok(ana.client.post('/api/games', { mode: 'adventure', packId: 'mates', level: 3, ...NOW }));
  const everything = async (client) => ({
    achievements: (await ok(client.get('/api/achievements'))).achievements.map((a) => a.tiers.map((x) => x.achieved)),
    planets: (await ok(client.get('/api/adventure'))).planets.filter((p) => !NEW.includes(p.packId)),
    wallet: srv.services.users.getWallet(ana.id),
  });
  const was = await everything(ana.client);
  await srv.stop();

  srv = await boot('despues');
  const client = await srv.login(ana.username);
  assert.equal((await ok(client.get('/api/games/current?formats=2&sounds=1'))).question.id, started.question.id);
  await ok(client.post('/api/games/current/abandon'));
  srv.services.achievements.evaluateAll(ana.id);
  const is = await everything(client);
  assert.deepEqual([is.achievements, is.planets, is.wallet.level, is.wallet.coins], [was.achievements, was.planets, was.wallet.level, was.wallet.coins]);
  const { totals } = await ok(client.get('/api/adventure'));
  assert.deepEqual([totals.planets, totals.ownedPlanets, totals.levelCount, totals.stars, totals.maxStars, totals.planetsCompleted], [26, 24, 260, 720, 780, 24]);

  const { packs } = await ok(client.get('/api/packs'));
  assert.deepEqual(packs.slice(-2).map((p) => [p.id, p.order, p.name, p.unlock, p.owned]), [['relojes', 25, 'Planeta Tictac', { type: 'coins', price: 500 }, false], ['dinero', 26, 'Planeta Hucha', { type: 'coins', price: 500 }, false]]);
  for (const id of NEW) {
    srv.db.prepare('UPDATE users SET coins = 499 WHERE id = ?').run(ana.id);
    await fails(client.post('/api/shop/buy', { kind: 'pack', id }), 400, 'not_enough_coins');
    srv.db.prepare('UPDATE users SET coins = 500 WHERE id = ?').run(ana.id);
    await ok(client.post('/api/shop/buy', { kind: 'pack', id }));
    for (let level = 1; level <= 10; level++) {
      let { question } = await ok(client.post('/api/games', { mode: 'adventure', packId: id, level, ...NOW }));
      while (question) {
        assert.equal(question.packId, id);
        const result = await ok(sendAnswer(client, question, { answer: rightAnswer(srv, question) }, { advance: true }));
        assert.equal(result.result.correct, true, question.id);
        ({ question } = result);
      }
    }
    const planet = (await ok(client.get('/api/adventure'))).planets.find((p) => p.packId === id);
    assert.deepEqual([planet.bossBeaten, planet.completed], [true, true], id);
  }
});

test('las 48 con sonido: 6 por dificultad en cada planeta, y salen al jugar', async (t) => {
  for (const id of NEW) for (const d of [1, 2, 3, 4]) assert.equal(read('sound-questions', `${id}.json`).questions.filter((q) => q.d === d).length, 6, `${id} ${d}`);
  const srv = await setup(t)('despues');
  for (const id of NEW) for (const d of [1, 2, 3, 4]) {
    const picked = srv.services.questions.pickQuestions({ packIds: [id], difficulty: d, count: 30, seed: 5, formats: 2, sounds: true });
    assert.ok(picked.length === 30 && picked.every((q) => q.packId === id), `${id} ${d}`);
  }
});
