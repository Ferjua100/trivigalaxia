// Añadir planetas a un juego en marcha, de dos en dos como llegaron: Tictac y Hucha (25 y 26), Probeta y Maravilla (27 y 28), Súper y Hechizo (29 y 30),
// Palomitas y Píxel (31 y 32), y los cuatro últimos: Compás (33), con más sonidos que nadie, y Personajes Célebres, Golazo y Libros (34 a 36).
// Quien ya jugaba conserva nivel, estrellas, logros, planetas y partida a medias; los nuevos se compran y se juegan como los demás; y sus preguntas con sonido se sirven y se corrigen.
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
const NOW = { formats: 2, sounds: 1 };
/** `sounds`: cuántas con sonido tiene cada planeta por dificultad. */
const PAIRS = [
  { sounds: 6, planets: [['relojes', 25, 'Planeta Tictac', 500], ['dinero', 26, 'Planeta Hucha', 500]] },
  { sounds: 4, planets: [['laboratorio', 27, 'Planeta Probeta', 500], ['monumentos', 28, 'Planeta Maravilla', 600]] },
  { sounds: 4, planets: [['superheroes', 29, 'Planeta Súper', 600], ['magia', 30, 'Planeta Hechizo', 600]] },
  { sounds: 4, planets: [['cine', 31, 'Planeta Palomitas', 600], ['videojuegos', 32, 'Planeta Píxel', 600]] },
  { sounds: 15, planets: [['musica', 33, 'Planeta Compás', 600]] },
  { sounds: 4, planets: [['personajes', 34, 'Planeta Personajes Célebres', 600], ['futbol', 35, 'Planeta Golazo', 600], ['libros', 36, 'Planeta Libros', 600]] },
];

/** El juego «antes» y «después» de cada tanda: los planetas que vinieron más tarde no cuentan en ninguno de los dos. */
function setup(t, planets) {
  const root = mkdtempSync(join(tmpdir(), 'tg-nuevos-')), servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const manifest = read('packs.manifest.json'), last = { antes: planets[0][1] - 1, despues: planets.at(-1)[1] };
  return async (which) => {
    const dir = join(root, which);
    cpSync(CONTENT, dir, { recursive: true });
    writeFileSync(join(dir, 'packs.manifest.json'), JSON.stringify({ ...manifest, packs: manifest.packs.filter((p) => p.order <= last[which]) }));
    const srv = await startTestServer({ config: { DATA_DIR: join(root, 'data'), CONTENT_DIR: dir } });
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

for (const { sounds, planets } of PAIRS) {
  const names = planets.map(([, , name]) => name.replace('Planeta ', '')).join(' y '), NEW = planets.map(([id]) => id);

  test(`añadir ${names} a un juego en marcha: nada cambia, se compran y se juegan hasta el jefe`, async (t) => {
    const boot = setup(t, planets), before = planets[0][1] - 1, now = before + planets.length;
    let srv = await boot('antes');
    const old = srv.services.packs.list().map((p) => p.id);
    assert.equal(old.length, before);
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
    assert.deepEqual([totals.planets, totals.ownedPlanets, totals.levelCount, totals.stars, totals.maxStars, totals.planetsCompleted], [now, before, now * 10, before * 30, now * 30, before]);

    const { packs } = await ok(client.get('/api/packs'));
    assert.deepEqual(packs.slice(-planets.length).map((p) => [p.id, p.order, p.name, p.unlock, p.owned]), planets.map(([id, order, name, price]) => [id, order, name, { type: 'coins', price }, false]));
    for (const [id, , , price] of planets) {
      while (srv.services.shop.dailyOffer()?.id === id) srv.advanceTime(24 * 3600e3);       // el día que está de oferta cuesta menos
      srv.db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(price - 1, ana.id);
      await fails(client.post('/api/shop/buy', { kind: 'pack', id }), 400, 'not_enough_coins');
      srv.db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(price, ana.id);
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

  test(`${names}, con sonido: ${sounds} por dificultad en cada planeta, y salen al jugar`, async (t) => {
    for (const id of NEW) for (const d of [1, 2, 3, 4]) assert.equal(read('sound-questions', `${id}.json`).questions.filter((q) => q.d === d).length, sounds, `${id} ${d}`);
    const srv = await setup(t, planets)('despues'), heard = new Set();
    for (const id of NEW) for (const d of [1, 2, 3, 4]) for (let seed = 1; seed <= 12; seed++) {
      const picked = srv.services.questions.pickQuestions({ packIds: [id], difficulty: d, count: 30, seed, formats: 2, sounds: true });
      assert.ok(picked.length === 30 && picked.every((q) => q.packId === id), `${id} ${d}`);
      if (picked.some((q) => q.snd)) heard.add(`${id} ${d}`);
    }
    assert.equal(heard.size, NEW.length * 4, `con sonido: ${[...heard].join(', ')}`);
  });
}
