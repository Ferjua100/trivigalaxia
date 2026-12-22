// Campaña (modo adventure): mapa, niveles abiertos, estrellas, mejor marca, premios por estrellas
// nuevas y jefe con vidas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVENTURE, ECONOMY } from '../../shared/constants.js';
import { startTestServer } from '../helpers.js';
import { captureEvents, fails, installFakeClock, ok, playToEnd, startGame } from '../solo-kit.js';

async function setup(t, { grade = 3 } = {}) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  installFakeClock(srv.ctx);
  const player = await srv.registerUser({ grade });
  const { client } = player;
  /** Juega un nivel acertando las `correct` primeras preguntas y fallando el resto. */
  const playLevel = async (level, correct, extra = {}) => {
    const created = await startGame(client, { mode: 'adventure', packId: 'alfa', level, ...extra });
    return { created, ...(await playToEnd(client, created.question, (number) => number <= correct)) };
  };
  /** Da por superados (con 1★) los niveles indicados, sin jugarlos. */
  const clearLevels = (levels, packId = 'alfa') => {
    const insert = srv.db.prepare(`INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, first_cleared_at, updated_at)
      VALUES (?, ?, ?, 1, 500, 5, 1, ?, ?)`);
    for (const level of levels) insert.run(player.id, packId, level, srv.ctx.now(), srv.ctx.now());
  };
  return { srv, playLevel, clearLevels, ...player };
}

const planetOf = async (client, packId = 'alfa') => (await ok(client.get(`/api/adventure/${packId}`))).planet;

test('mapa de campaña: planetas, niveles y qué está abierto al empezar', async (t) => {
  const { client } = await setup(t);
  const map = await ok(client.get('/api/adventure'));
  assert.deepEqual(map.planets.map((p) => p.packId), ['alfa', 'beta', 'gamma', 'delta', 'nivel', 'estrellas', 'racha', 'logro']);
  assert.deepEqual(map.totals, { planets: 8, ownedPlanets: 2, stars: 0, maxStars: 240, levelsCleared: 0, levelCount: 80, bossesBeaten: 0, planetsCompleted: 0 });

  const [alfa, , gamma] = map.planets;
  assert.deepEqual({ ...alfa, levels: null }, {
    packId: 'alfa', name: 'Planeta alfa', subject: 'Asignatura alfa', emoji: '🪐', colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings',
    owned: true, off: false, stars: 0, maxStars: 30, levelsCleared: 0, levelCount: 10, bossBeaten: false, completed: false, nextLevel: 1, levels: null,
  });
  assert.equal(alfa.levels.length, ADVENTURE.levelsPerPlanet);
  assert.deepEqual(alfa.levels[0], { level: 1, boss: false, questions: 8, lives: null, unlocked: true, stars: 0, cleared: false, bestScore: 0, bestCorrect: 0, attempts: 0, firstClearedAt: null });
  assert.deepEqual(alfa.levels[9], { level: 10, boss: true, questions: 12, lives: 3, unlocked: false, stars: 0, cleared: false, bestScore: 0, bestCorrect: 0, attempts: 0, firstClearedAt: null });
  assert.deepEqual(alfa.levels.map((l) => l.unlocked), [true, ...Array(9).fill(false)]);

  assert.equal(gamma.owned, false);
  assert.equal(gamma.nextLevel, null);
  assert.ok(gamma.levels.every((l) => !l.unlocked), 'en un planeta que no es tuyo todo está cerrado');
  assert.deepEqual(await planetOf(client, 'alfa'), alfa);
  await fails(client.get('/api/adventure/no-existe'), 404, 'not_found');
});

test('crear nivel: planeta propio, nivel válido y abierto', async (t) => {
  const { client } = await setup(t);
  const create = (body) => client.post('/api/games', { mode: 'adventure', ...body });
  assert.equal((await fails(create({ level: 1 }), 400, 'validation')).details.field, 'packId');
  assert.equal((await fails(create({ packId: 'alfa' }), 400, 'validation')).details.field, 'level');
  for (const level of [0, 11, 1.5, '1']) assert.equal((await fails(create({ packId: 'alfa', level }), 400, 'validation')).details.field, 'level');
  await fails(create({ packId: 'no-existe', level: 1 }), 404, 'not_found');
  assert.deepEqual((await fails(create({ packId: 'gamma', level: 1 }), 403, 'locked')).details, { packId: 'gamma' });
  assert.deepEqual((await fails(create({ packId: 'alfa', level: 2 }), 403, 'locked')).details, { packId: 'alfa', level: 2 });
  await fails(create({ packId: 'alfa', level: 10 }), 403, 'locked');

  const created = await startGame(client, { mode: 'adventure', packId: 'alfa', level: 1, difficulty: 1 });
  assert.equal(created.game.total, ADVENTURE.questionsPerLevel);
  assert.equal(created.game.lives, null);
  assert.deepEqual(created.game.adventure, { packId: 'alfa', level: 1, boss: false });
  assert.deepEqual(created.game.packIds, ['alfa']);
  assert.equal(created.question.packId, 'alfa');
});

test('nivel perfecto: 3 estrellas, monedas por estrella, se abre el siguiente y avisa a los oyentes', async (t) => {
  const { srv, client, id, playLevel } = await setup(t);
  const events = captureEvents(srv, ['adventure_level', 'game_end']);
  const { end, questions } = await playLevel(1, 8, { difficulty: 1 });
  assert.equal(questions.length, 8);
  assert.ok(questions.every((q) => q.packId === 'alfa' && q.d === 1));

  const { summary, rewards } = end;
  assert.equal(summary.stars, 3);
  assert.deepEqual(summary.adventure, {
    packId: 'alfa', level: 1, boss: false, stars: 3, previousStars: 0, bestStars: 3, newStars: 3, passed: true, firstClear: true,
    bestScore: summary.score, newBestScore: true, attempts: 1, nextLevel: 2, nextLevelUnlocked: true,
  });
  assert.deepEqual(summary.earnings, { answerCoins: 24, perfectCoins: ECONOMY.coinsPerfectGame, starCoins: 3 * ECONOMY.coinsPerStar, bossCoins: 0, bossGems: 0, dailyCoins: 0, answerXp: 80, completionXp: 20 });
  assert.ok(rewards.coins >= 24 + 25 + 30);
  assert.ok(rewards.packs.includes('estrellas'), 'con 3 estrellas se desbloquea el planeta de estrellas (oyente de la base)');
  assert.equal(srv.db.prepare('SELECT game_coins AS n FROM daily_state WHERE user_id = ?').get(id).n, 49, 'las monedas de las estrellas no gastan el tope diario');

  const [level] = events.filter((e) => e.type === 'adventure_level');
  assert.equal(level.userId, id);
  assert.deepEqual(level.data, { packId: 'alfa', level: 1, stars: 3, newStars: 3, boss: false, passed: true, firstClear: true });
  assert.equal(events.filter((e) => e.type === 'game_end')[0].data.mode, 'adventure');

  const planet = await planetOf(client);
  assert.equal(planet.stars, 3);
  assert.equal(planet.levelsCleared, 1);
  assert.equal(planet.nextLevel, 2);
  assert.deepEqual(planet.levels.map((l) => l.unlocked), [true, true, ...Array(8).fill(false)]);
  assert.deepEqual({ ...planet.levels[0], firstClearedAt: null }, { level: 1, boss: false, questions: 8, lives: null, unlocked: true, stars: 3, cleared: true, bestScore: summary.score, bestCorrect: 8, attempts: 1, firstClearedAt: null });
  assert.match(planet.levels[0].firstClearedAt, /^\d{4}-\d{2}-\d{2}T/);
  const map = await ok(client.get('/api/adventure'));
  assert.equal(map.totals.stars, 3);
  assert.equal(map.totals.levelsCleared, 1);
  assert.equal(map.planets.find((p) => p.packId === 'estrellas').owned, true);
  assert.equal((await ok(client.get('/api/packs'))).packs[0].adventure.stars, 3);
});

test('estrellas según aciertos: menos de 5 no supera el nivel; 5 → 1★, 7 → 2★, 8 → 3★', async (t) => {
  const { client, playLevel } = await setup(t);
  let { end } = await playLevel(1, 4);
  assert.equal(end.summary.stars, 0);
  assert.equal(end.summary.adventure.passed, false);
  assert.equal(end.summary.adventure.firstClear, false);
  assert.equal(end.summary.adventure.nextLevel, null);
  assert.equal(end.summary.earnings.starCoins, 0);
  let planet = await planetOf(client);
  assert.equal(planet.levels[0].attempts, 1);
  assert.equal(planet.levels[0].cleared, false);
  assert.equal(planet.levels[1].unlocked, false, 'sin estrellas no se abre el siguiente');
  await fails(client.post('/api/games', { mode: 'adventure', packId: 'alfa', level: 2 }), 403, 'locked');

  ({ end } = await playLevel(1, 5));
  assert.equal(end.summary.stars, 1);
  assert.equal(end.summary.adventure.firstClear, true);
  assert.equal(end.summary.adventure.nextLevelUnlocked, true);
  assert.equal(end.summary.earnings.starCoins, 10);

  ({ end } = await playLevel(1, 6));
  assert.equal(end.summary.stars, 1);
  assert.equal(end.summary.adventure.newStars, 0);
  assert.equal(end.summary.adventure.firstClear, false);
  assert.equal(end.summary.adventure.nextLevelUnlocked, false, 'ya estaba abierto');
  assert.equal(end.summary.earnings.starCoins, 0);

  ({ end } = await playLevel(1, 7));
  assert.equal(end.summary.stars, 2);
  assert.equal(end.summary.adventure.newStars, 1);
  assert.equal(end.summary.earnings.starCoins, 10, 'solo se pagan las estrellas nuevas');
  planet = await planetOf(client);
  assert.equal(planet.levels[0].attempts, 4);
  assert.equal(planet.levels[0].stars, 2);
});

test('se guarda la mejor marca: repetir peor no quita estrellas ni puntos', async (t) => {
  const { client, playLevel } = await setup(t);
  const best = (await playLevel(1, 8)).end.summary;
  const worse = (await playLevel(1, 5)).end.summary;
  assert.equal(worse.stars, 1);
  assert.deepEqual(
    { previousStars: worse.adventure.previousStars, bestStars: worse.adventure.bestStars, newStars: worse.adventure.newStars, bestScore: worse.adventure.bestScore, newBestScore: worse.adventure.newBestScore },
    { previousStars: 3, bestStars: 3, newStars: 0, bestScore: best.score, newBestScore: false },
  );
  const level = (await planetOf(client)).levels[0];
  assert.deepEqual({ stars: level.stars, bestScore: level.bestScore, bestCorrect: level.bestCorrect, attempts: level.attempts }, { stars: 3, bestScore: best.score, bestCorrect: 8, attempts: 2 });
  await playLevel(2, 8); // el nivel 2 sigue abierto
});

test('en automático el nivel se adapta; abandonar un nivel no deja rastro', async (t) => {
  const { srv, client } = await setup(t, { grade: 1 });
  const created = await startGame(client, { mode: 'adventure', packId: 'alfa', level: 1, difficulty: 'auto' });
  assert.equal(created.question.d, 1, 'un niño de 1.º empieza en fácil');
  const { questions, end } = await playToEnd(client, created.question);
  assert.deepEqual(questions.map((q) => q.d), [1, 1, 1, 2, 2, 2, 3, 3]);
  assert.equal(end.summary.finalDifficulty, 3);
  assert.equal(end.summary.earnings.answerCoins, 3 * 3 + 3 * 5 + 2 * 6);

  await startGame(client, { mode: 'adventure', packId: 'alfa', level: 2 });
  await ok(client.post('/api/games/current/abandon'));
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM adventure_progress WHERE level = 2').get().n, 0);
});

test('jefe: 12 preguntas, 3 vidas y dificultad creciente alrededor de la del curso', async (t) => {
  const { client, clearLevels, playLevel, srv } = await setup(t, { grade: 3 });
  await fails(client.post('/api/games', { mode: 'adventure', packId: 'alfa', level: 10 }), 403, 'locked');
  clearLevels([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const events = captureEvents(srv, ['adventure_level']);

  const created = await startGame(client, { mode: 'adventure', packId: 'alfa', level: 10, difficulty: 'auto' });
  assert.equal(created.game.total, ADVENTURE.bossQuestions);
  assert.equal(created.game.lives, ADVENTURE.bossLives);
  assert.equal(created.game.maxLives, 3);
  assert.deepEqual(created.game.adventure, { packId: 'alfa', level: 10, boss: true });
  await ok(client.post('/api/games/current/abandon'));

  const won = await playLevel(10, 12, { difficulty: 'auto' });
  assert.deepEqual(won.questions.map((q) => q.d), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3], 'curso 3.º: fácil → media → difícil, sin adaptarse');
  assert.equal(won.end.summary.stars, 3);
  assert.equal(won.end.game.lives, 3);
  assert.deepEqual(events.at(-1).data, { packId: 'alfa', level: 10, stars: 3, newStars: 3, boss: true, passed: true, firstClear: true });
});

test('jefe: derrota sin premio de jefe; primera victoria 100 monedas y 3 gemas; estrellas por fallos', async (t) => {
  const { client, clearLevels, srv, id } = await setup(t);
  clearLevels([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const boss = async (failAt) => {
    const created = await startGame(client, { mode: 'adventure', packId: 'alfa', level: 10, difficulty: 2 });
    return playToEnd(client, created.question, (number) => !failAt.includes(number));
  };

  // Tres fallos: se queda sin vidas en la 5.ª pregunta y la partida termina ahí.
  const lost = await boss([2, 4, 5]);
  assert.equal(lost.questions.length, 5);
  assert.equal(lost.end.game.lives, 0);
  assert.equal(lost.end.summary.answered, 5);
  assert.equal(lost.end.summary.total, 12);
  assert.equal(lost.end.summary.stars, 0);
  assert.deepEqual(
    { passed: lost.end.summary.adventure.passed, firstClear: lost.end.summary.adventure.firstClear, attempts: lost.end.summary.adventure.attempts },
    { passed: false, firstClear: false, attempts: 1 },
  );
  assert.equal(lost.end.summary.earnings.bossCoins, 0);
  assert.equal(lost.end.summary.earnings.bossGems, 0);
  assert.equal((await planetOf(client)).bossBeaten, false);

  // Sobrevive con dos fallos: 1★ y premio de primera victoria.
  const gemsBefore = srv.services.users.getWallet(id).gems;
  const won = await boss([1, 12]);
  assert.equal(won.questions.length, 12);
  assert.deepEqual(won.questions.map((q) => q.d), [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
  assert.equal(won.end.game.lives, 1);
  assert.equal(won.end.summary.stars, 1);
  assert.equal(won.end.summary.adventure.firstClear, true);
  assert.equal(won.end.summary.adventure.nextLevel, null, 'después del jefe no hay más niveles');
  assert.deepEqual(
    { starCoins: won.end.summary.earnings.starCoins, bossCoins: won.end.summary.earnings.bossCoins, bossGems: won.end.summary.earnings.bossGems },
    { starCoins: 10, bossCoins: ECONOMY.coinsBossFirstWin, bossGems: ECONOMY.gemsBossFirstWin },
  );
  assert.ok(won.end.rewards.gems >= 3);
  assert.ok(won.end.wallet.gems >= gemsBefore + 3);

  // Un fallo: 2★ (una estrella nueva), ya sin premio de jefe. Sin fallos: 3★.
  const better = await boss([6]);
  assert.equal(better.end.summary.stars, 2);
  assert.deepEqual(
    { newStars: better.end.summary.adventure.newStars, starCoins: better.end.summary.earnings.starCoins, bossCoins: better.end.summary.earnings.bossCoins, bossGems: better.end.summary.earnings.bossGems },
    { newStars: 1, starCoins: 10, bossCoins: 0, bossGems: 0 },
  );
  const perfect = await boss([]);
  assert.equal(perfect.end.summary.stars, 3);
  assert.equal(perfect.end.summary.perfect, true);

  const planet = await planetOf(client);
  assert.equal(planet.bossBeaten, true);
  assert.equal(planet.completed, true);
  assert.equal(planet.nextLevel, null);
  assert.equal(planet.levels[9].attempts, 4);
  assert.equal((await ok(client.get('/api/adventure'))).totals.bossesBeaten, 1);
  assert.equal((await ok(client.get('/api/packs'))).packs[0].adventure.bossBeaten, true);
});

test('el progreso de campaña es de cada jugador', async (t) => {
  const { srv, playLevel } = await setup(t);
  await playLevel(1, 8);
  const other = await srv.registerUser();
  assert.equal((await planetOf(other.client)).stars, 0);
  await fails(other.client.post('/api/games', { mode: 'adventure', packId: 'alfa', level: 2 }), 403, 'locked');
});
