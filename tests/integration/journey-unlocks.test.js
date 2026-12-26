// «Un día muy completo»: lo que el viaje básico no llega a tocar, también jugando de verdad.
// Comprueba que los desbloqueos automáticos (nivel, estrellas, racha, liga), los premios que
// dependen de otra área (logros, misiones, trofeos) y el cofre de las tres misiones diarias llegan
// SIEMPRE dentro del objeto `rewards` de la respuesta que los provoca, y que /api/me los refleja.
// El planeta ligado a un logro («logro» ← aciertos-500) lo cubre eco-meta.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { correctAnswerFor } from '../helpers.js';
import { startOnlineServer } from '../rt-kit.js';
import { createJourney, expectOk, expectRewards, JOURNEY_TIMINGS } from '../journey-kit.js';

let srv;
let journey;
let dani;

const ids = (list) => list.map((entry) => entry.id);
const achievementsOf = async (player) => new Map(expectOk(await player.client.get('/api/achievements')).achievements.map((a) => [a.id, a]));

before(async () => {
  srv = await startOnlineServer({ timings: JOURNEY_TIMINGS }); // en la Batalla rápida juegan dos personas (sin bots)
  journey = createJourney({ newClient: () => srv.client(), openWs: (opts) => srv.connectWs(opts), oracle: correctAnswerFor });
  dani = await journey.register('Dani');
});

after(async () => { await srv?.close(); });

test('desbloqueos: al subir de nivel llega el planeta de nivel en las mismas recompensas', async () => {
  let unlocked = null;
  for (let i = 0; i < 5 && !unlocked; i++) {
    const end = await journey.playSolo(dani, { mode: 'classic', packIds: ['alfa', 'beta'], difficulty: 3 }, { name: 'classic-hard' });
    if (end.rewards.levelUps.length) unlocked = end;
  }
  assert.ok(unlocked, 'cinco partidas perfectas en difícil dan para subir de nivel');
  assert.equal(unlocked.rewards.levelUps[0].level, 2);
  assert.ok(unlocked.rewards.levelUps[0].rewards.packs.includes('nivel'), 'el planeta de nivel 2 viene dentro del premio de ese nivel');
  assert.ok(!unlocked.rewards.packs.includes('nivel'), 'y no se repite en los totales de arriba');
  const me = await journey.me(dani);
  assert.equal(me.user.level, unlocked.wallet.level);
  assert.ok(me.user.ownedPacks.includes('nivel'));
  assert.ok((await achievementsOf(dani)).get('dificiles-25').progress >= 10, 'las preguntas difíciles cuentan para su logro');
});

test('desbloqueos: un planeta entero de la Campaña con tres estrellas, jefe incluido', async () => {
  const first = await journey.playSolo(dani, { mode: 'adventure', packId: 'alfa', level: 1 });
  assert.ok(first.rewards.packs.includes('estrellas'), 'con 3 estrellas llega el planeta de estrellas');
  assert.ok(ids(first.rewards.achievements).includes('primer-nivel'));
  let last = first;
  for (let level = 2; level <= 9; level++) last = await journey.playSolo(dani, { mode: 'adventure', packId: 'alfa', level });
  assert.equal(last.summary.adventure.nextLevel, 10);
  const boss = await journey.playSolo(dani, { mode: 'adventure', packId: 'alfa', level: 10 });
  assert.deepEqual([boss.summary.adventure.boss, boss.summary.adventure.passed, boss.summary.stars], [true, true, 3]);
  assert.deepEqual([boss.summary.earnings.bossCoins, boss.summary.earnings.bossGems], [100, 3]);
  const earned = ids(boss.rewards.achievements);
  for (const id of ['primer-jefe', 'aventura-completa', 'estrellas-30']) assert.ok(earned.includes(id), `vencer al jefe con todo perfecto da ${id}`);
  // los cosméticos ligados a ese logro llegan en la misma respuesta
  for (const [kind, id] of [['avatar', 'campeon'], ['title', 'sabio']]) {
    assert.ok(boss.rewards.items.some((item) => item.kind === kind && item.id === id), `el logro «Planeta perfecto» trae ${kind} ${id}`);
  }
  const mine = await achievementsOf(dani);
  assert.ok(mine.get('niveles-perfectos-5').tier >= 1);
  assert.equal(mine.get('aventura-5-jefes').progress, 1);
  const me = await journey.me(dani);
  assert.equal(me.user.stars, 30);
  assert.ok(me.user.ownedPacks.includes('estrellas'));
  const map = expectOk(await dani.client.get('/api/adventure'));
  assert.deepEqual([map.totals.bossesBeaten, map.totals.planetsCompleted, map.totals.stars], [1, 1, 30]);
});

test('desbloqueos: reto diario perfecto, supervivencia y contrarreloj largos, y la cima de la Escalera estelar', async () => {
  const daily = await journey.playSolo(dani, { mode: 'daily' });
  assert.equal(daily.summary.correct, 10);
  const earned = ids(daily.rewards.achievements);
  assert.ok(earned.includes('reto-diario-1') && earned.includes('reto-perfecto'));
  const survival = await journey.playSolo(dani, { mode: 'survival', packIds: ['alfa', 'beta', 'nivel'], difficulty: 1 }, { plan: (i) => i < 10 });
  assert.equal(survival.summary.correct, 10);
  assert.ok(ids(survival.rewards.achievements).includes('supervivencia-10'));
  const timeattack = await journey.playSolo(dani, { mode: 'timeattack', packIds: ['alfa', 'beta', 'nivel'], difficulty: 1 }, { stopAfter: 10 });
  assert.equal(timeattack.summary.correct, 10);
  assert.ok(ids(timeattack.rewards.achievements).includes('contrarreloj-10'));
  const ladder = await journey.ladderGame(dani, ['alfa', 'beta', 'nivel']);
  assert.deepEqual(ladder.rewards.achievements.filter((a) => a.id.startsWith('escalera-')).map((a) => `${a.id}:${a.tier}`), ['escalera-peldanos:1', 'escalera-peldanos:2', 'escalera-peldanos:3', 'escalera-sin-comodines:1']);
});

test('desbloqueos: subir de liga en Batalla rápida da el logro y el marco de esa liga', async () => {
  // Único atajo del archivo: dejar al jugador a un trofeo de la liga Oro para no jugar 20 batallas.
  srv.db.prepare('UPDATE users SET trophies = 499, best_trophies = 499 WHERE id = ?').run(dani.id);
  // Solo hay batallas entre personas: un rival de verdad que lo falla todo.
  const rival = await journey.register('Rival');
  await journey.connect(dani);
  await journey.connect(rival);
  let promoted = null;
  for (let i = 0; i < 8 && !promoted; i++) {
    const final = await journey.quickBattle(dani, rival);
    if (final.you.outcome.trophies.total >= 500) promoted = final.you.outcome;
  }
  assert.ok(promoted, 'acertándolo todo, en pocas batallas se suman trofeos');
  assert.deepEqual([promoted.trophies.league.id, promoted.trophies.leagueChanged], ['oro', true]);
  expectRewards(promoted.rewards);
  assert.ok(ids(promoted.rewards.achievements).includes('liga-oro'), 'el logro de liga viaja en las recompensas de la partida');
  assert.ok(promoted.rewards.items.some((item) => item.kind === 'frame' && item.id === 'oro'), 'y el marco de la liga también');
  const inventory = expectOk(await dani.client.get('/api/inventory'));
  assert.equal(inventory.items.frame.find((item) => item.id === 'oro').owned, true);
  assert.equal((await journey.me(dani)).user.league, 'oro');
});

test('desbloqueos: las tres misiones del día se completan jugando y dan el cofre de madera', async () => {
  const missions = expectOk(await dani.client.get('/api/missions'));
  const pending = missions.daily.missions.filter((mission) => !mission.claimable && !mission.claimed);
  assert.deepEqual(pending.map((mission) => `${mission.id} ${mission.progress}/${mission.target}`), [], 'un día tan completo cumple cualquier reparto de misiones diarias');
  const chestsBefore = (await journey.me(dani)).notices.chests;
  const claimed = expectOk(await dani.client.post('/api/missions/claim-all'));
  assert.equal(claimed.bonus, true);
  assert.ok(claimed.rewards.chests.includes('wood'));
  assert.ok(ids(claimed.rewards.achievements).includes('dia-completo-1'));
  const me = await journey.me(dani);
  const fromLevels = claimed.rewards.levelUps.reduce((sum, up) => sum + up.rewards.chests.length, 0);
  assert.equal(me.notices.chests, chestsBefore + claimed.rewards.chests.length + fromLevels);
  assert.equal(me.notices.missions, 0);
});

test('desbloqueos: al volver otro día suma uno a los que ha venido, llega su planeta y se renueva lo diario', async () => {
  await dani.ws.close();
  srv.advanceDays(1);
  const me = await journey.me(dani);
  assert.equal(me.newDay.streak, 2);
  expectRewards(me.newDay.rewards);
  assert.ok(me.newDay.rewards.packs.includes('racha'), 'el planeta de los días viene en newDay.rewards');
  assert.ok(me.user.ownedPacks.includes('racha'));
  assert.deepEqual([me.notices.dailyReward, me.notices.wheel, me.notices.dailyChallenge], [true, true, true]);
  const again = await journey.me(dani);
  assert.equal(again.newDay, null, 'el día nuevo solo se anuncia una vez');
  const missions = expectOk(await dani.client.get('/api/missions'));
  assert.ok(missions.daily.missions.every((mission) => mission.progress === 0 && !mission.claimed), 'misiones diarias nuevas');
  assert.equal((await achievementsOf(dani)).get('racha-3-dias').progress, 2);
});
