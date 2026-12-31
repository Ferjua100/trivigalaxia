// Torneo de ajedrez · CAÍDAS Y REINICIOS (docs/TORNEO-AJEDREZ.md §10 y §16): al apagar se escribe todo; al volver, cada mesa se rehace con sus jugadas, sus
// relojes y lo jugado hoy, en pausa hasta que vuelve la gente. En cada momento de §6, con una semifinal acabada y la otra en la cortita, sin avisar, y
// tras más de 15 minutos parado. El mismo juego, apagado y vuelto a arrancar sobre su carpeta de datos. Con robots y mesas de mentira.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { C2S, audit, createAndOpen, ok, playDay, playRound, sleep, startTourServer, state, until, untilTour } from '../torneo-ajedrez-robot.js';

/** Un juego que se puede apagar y encender. `crash`: sin avisar al torneo (no llega a escribir al apagar). */
function restartable(t, opts = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tg-ct-reinicio-')), game = { kit: null, all: [] };
  t.after(async () => { for (const kit of game.all) await kit.close().catch(() => {}); rmSync(root, { recursive: true, force: true }); });
  /** `game.found`: las partidas tal como estaban en la base al arrancar, antes de rehacer nada. */
  game.boot = async (more = {}) => {
    game.kit = await startTourServer({ ...opts, ...more, timings: { ...opts.timings, ...more.timings }, config: { DATA_DIR: join(root, 'data') }, beforeListen(created) { game.found = created.ctx.db.prepare('SELECT round, n, cup, state, result, moves, extra FROM chess_tournament_games ORDER BY round, n').all(); } });
    game.all.push(game.kit);
    return game.kit;
  };
  game.stop = async ({ crash = false } = {}) => { if (crash) game.kit.tour.close = () => {}; await game.kit.close(); };
  /** Todo el mundo vuelve: entra con su cuenta, abre su conexión y pide su sitio. */
  game.back = async (people) => { for (const who of people) { who.client = await game.kit.login(who.username); await game.kit.connect(who); await ok(who, C2S.resume, {}); } };
  return game;
}
async function torneo(kit, n = 8) {
  const profe = await kit.teacher(), gente = await kit.people(n), { id, code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true, title: 'Reinicio' });
  for (const who of gente) await ok(who, C2S.join, { code });
  await until(profe, (m) => m.tour.here === n);
  await ok(profe, C2S.start);
  return { profe, gente, id, code };
}
const rows = (kit, id) => kit.ctx.db.prepare('SELECT round, n, cup, state, result, moves, bank_w AS bankW, bank_b AS bankB, extra, game_id AS gameId FROM chess_tournament_games WHERE tournament_id = ? ORDER BY round, n').all(id);

test('apagar a mitad de ronda: ni una jugada perdida; al volver, cada mesa con sus jugadas, sus relojes y lo jugado hoy, y en pausa hasta que vuelve la gente', { timeout: 100_000 }, async (t) => {
  const game = restartable(t);
  let kit = await game.boot();
  const { profe, gente, id, code } = await torneo(kit);
  let tour = await untilTour(kit, id, (x) => x.phase === 'round');
  const [a, b, c, d] = tour.tables, old = new Map(tour.tables.map((x) => [x.n, { ...kit.fake.games.get(x.code) }]));
  kit.fake.move(a.code, 'e2e4e7e5g1f3'); kit.fake.games.get(a.code).bank = [250_000, 2_000]; kit.fake.move(b.code, 'd2d4'); kit.fake.finish(c.code, 'b');
  await until(profe, (m) => m.host.results.length === 1);
  const before = { a: { ...kit.fake.games.get(a.code) }, b: { ...kit.fake.games.get(b.code) } };
  await game.stop();
  // ── vuelve
  kit = await game.boot();
  const saved = game.found;
  assert.deepEqual(saved.map((g) => [g.n, g.state, g.moves]), [[a.n, 'playing', 'e2e4e7e5g1f3'], [b.n, 'playing', 'd2d4'], [c.n, 'done', 'f2f3e7e5g2g4d8h4'], [d.n, 'playing', '']].sort((x, y) => x[0] - y[0]), 'al apagar se escribe todo');
  assert.deepEqual(JSON.parse(saved.find((g) => g.n === a.n).extra), { acts: [1, 1], playedMs: 130_000, asked: null });
  assert.deepEqual(rows(kit, id).map((g) => [g.n, g.moves]), saved.map((g) => [g.n, g.moves]), 'y al rehacer las mesas no se borra nada');
  tour = kit.hubTour(id);
  assert.ok(tour, 'el torneo vuelve solo'); assert.equal(tour.code, code, 'con su código'); assert.deepEqual([tour.phase, tour.paused.by, tour.round], ['round', 'restart', 1]);
  const now = (x) => kit.fake.games.get(tour.tables.find((y) => y.n === x.n).code);
  assert.deepEqual([now(a).moves, now(a).acts, now(a).playedMs, now(a).gameId], [before.a.moves, [1, 1], 130_000, before.a.gameId], 'con lo jugado hoy: cobra como si no hubiera pasado nada');
  assert.deepEqual(now(a).bank, [250_000, 10_000], 'a quien le tocaba, 10 s al menos'); assert.equal(now(b).moves, 'd2d4'); assert.equal(now(d).moves, '');
  assert.ok([a, b, d].every((x) => now(x).paused), 'en pausa'); assert.equal(tour.tables.find((x) => x.n === c.n).state, 'done');
  assert.notEqual(tour.tables.find((x) => x.n === a.n).code, a.code, 'la mesa es otra: se rehace'); assert.equal(old.size, 4);
  assert.equal(kit.tour.seats.size, 9, 'cada cual conserva su sitio');
  // vuelven: «Han vuelto 5 de 8»; con 8 de cada 10, sigue
  await game.back([profe, ...gente.slice(0, 5)]);
  assert.deepEqual((await until(profe, (m) => m.tour.here === 5)).tour.paused, { by: 'restart' });
  { const tables = kit.hubTour(id).tables, who = gente.slice(0, 5).find((one) => tables.some((x) => x.state === 'playing' && (x.white === one.id || x.black === one.id))); assert.equal(state(who).you.state, 'playing', 'su partida está igual'); assert.ok(state(who).you.table.code); }
  await game.back(gente.slice(5, 7));
  await until(profe, (m) => m.tour.paused === null);
  assert.ok([a, b, d].every((x) => !now(x).paused));
  await game.back(gente.slice(7));
  assert.equal(await playDay(kit, id, { result: () => 'w' }), 'ceremony');
  assert.equal(rows(kit, id).filter((g) => g.state !== 'done' && g.state !== 'rest').length, 0);
  assert.equal(rows(kit, id).find((g) => g.round === 1 && g.n === c.n).result, 'b', 'lo acabado antes de apagar, como estaba');
  audit(kit); assert.deepEqual(kit.warnings, []);
});

for (const [phase, stage] of [['pairs', 'rounds'], ['between', 'rounds'], ['cup', 'semis'], ['pairs', 'semis'], ['between', 'semis'], ['cup', 'final'], ['pairs', 'final'], ['final', 'final'], ['ceremony', 'final']]) {
  test(`reinicio en «${phase}» (${stage}): el torneo sigue donde estaba y llega a la Copa`, { timeout: 100_000 }, async (t) => {
    const game = restartable(t, { timings: { pairsMs: { class: 250, friends: 250 }, betweenMs: 250, betweenCupMs: 250, cupMs: 250, revealMs: 20, ceremonyMs: 400 } });
    let kit = await game.boot();
    const { profe, gente, id } = await torneo(kit);
    for (;;) { const tour = kit.hubTour(id); if (tour.phase === phase && tour.stage === stage) break; if (['round', 'semis', 'final'].includes(tour.phase)) await playRound(kit, id, { result: (x) => (x.n % 2 ? 'w' : 'b') }); else await sleep(3); }
    const was = { round: kit.hubTour(id).round, cup: JSON.stringify(kit.tour.cuadro.toJson(kit.hubTour(id).cup)?.semis ?? null), champion: kit.hubTour(id).champion };
    await game.stop();
    kit = await game.boot();
    const tour = kit.hubTour(id);
    assert.deepEqual([tour.phase, tour.stage, tour.round], [phase, stage, was.round]); assert.equal(JSON.stringify(kit.tour.cuadro.toJson(tour.cup)?.semis ?? null), was.cup, 'el cuadro no cambia'); assert.equal(tour.champion, was.champion);
    await game.back([profe, ...gente]);
    assert.equal(await playDay(kit, id, { result: (x) => (x.n % 2 ? 'b' : 'w') }), 'ceremony');
    const fin = await until(profe, (m) => m.tour.phase === 'ceremony');
    assert.ok(fin.tour.champion && fin.tour.medals.bronze.length === 2);
    const all = rows(kit, id);
    assert.equal(all.filter((g) => g.state !== 'done' && g.state !== 'rest').length, 0); assert.equal(new Set(all.map((g) => g.round)).size, 5, 'ni una ronda de más ni de menos');
    audit(kit); assert.deepEqual(kit.warnings, []);
  });
}

test('caída sin avisar con una semifinal acabada y la otra en la cortita: se pierden como mucho las últimas jugadas, y la cortita sigue', { timeout: 100_000 }, async (t) => {
  const game = restartable(t, { timings: { writeMs: 40, tickMs: 20 } });
  let kit = await game.boot();
  const { profe, gente, id } = await torneo(kit);
  for (;;) { const tour = kit.hubTour(id); if (tour.phase === 'semis') break; if (tour.phase === 'round') await playRound(kit, id, { result: (x) => (x.n % 2 ? 'w' : 'b') }); else await sleep(3); }
  let tour = kit.hubTour(id);
  const [s1, s2] = tour.tables.filter((x) => x.cup === 'semi'), otra = tour.tables.find((x) => !x.cup);
  kit.fake.finish(s1.code, 'w'); kit.fake.finish(s2.code, 'draw');
  tour = await untilTour(kit, id, (x) => x.cup.semis.some((g) => g.leg === 2 && g.state === 'playing'));
  const short = tour.tables.find((x) => x.short), ganadora = tour.cup.semis.find((g) => g.state === 'done').won;
  kit.fake.move(short.code, 'e2e4e7e5'); kit.fake.move(otra.code, 'g1f3');
  await sleep(150);      // pasan los 10 s en los que se escriben las jugadas de las mesas en juego
  kit.fake.move(otra.code, 'g8f6');      // esta ya no llega a escribirse
  await game.stop({ crash: true });
  kit = await game.boot();
  assert.equal(game.found.find((g) => g.cup === 'short').moves, 'e2e4e7e5');
  tour = kit.hubTour(id);
  assert.deepEqual([tour.phase, tour.stage, tour.paused.by], ['semis', 'semis', 'restart']);
  assert.deepEqual(tour.cup.semis.map((g) => [g.state, g.leg, g.won]).sort(), [['done', 1, ganadora], ['playing', 2, null]].sort());
  const again = kit.fake.games.get(tour.tables.find((x) => x.short).code);
  assert.deepEqual([again.moves, again.config.time, again.users], ['e2e4e7e5', '3+0', [short.white, short.black]]);
  assert.match(kit.fake.games.get(tour.tables.find((x) => x.n === otra.n).code).moves, /^g1f3(g8f6)?$/, 'se pierden como mucho las jugadas de los últimos 10 s');
  await game.back([profe, ...gente]);
  assert.equal(await playDay(kit, id, { result: () => 'w' }), 'ceremony');
  const fin = await until(profe, (m) => m.tour.phase === 'ceremony');
  assert.ok(fin.tour.medals.bronze.length === 2 && [fin.tour.champion, fin.tour.medals.silver].includes(ganadora));
  audit(kit); assert.deepEqual(kit.warnings, []);
});

test('más de 15 minutos parado: no se pierde nada; queda guardado y se abre cuando se quiera', { timeout: 100_000 }, async (t) => {
  const game = restartable(t);
  let kit = await game.boot();
  const { profe, gente, id } = await torneo(kit);
  const tour = await untilTour(kit, id, (x) => x.phase === 'round'), [a, b] = tour.tables;
  kit.fake.move(a.code, 'e2e4e7e5'); kit.fake.finish(b.code, 'w');
  await game.stop();
  kit = await game.boot({ timings: { staleMs: 0 } });
  assert.equal(kit.tour.rooms.size, 0);
  assert.deepEqual(rows(kit, id).map((g) => g.state).sort(), ['done', 'saved', 'saved', 'saved']);
  assert.deepEqual(kit.ctx.db.prepare('SELECT live, round, state FROM chess_tournaments WHERE id = ?').get(id), { live: null, round: 1, state: 'playing' });
  // se abre cuando se quiera: primero, lo que quedó a medias
  for (const who of [profe, ...gente]) { who.client = await kit.login(who.username); await kit.connect(who); }
  const { tour: opened } = await ok(profe, C2S.open, { id });
  for (const who of gente) await ok(who, C2S.join, { code: opened.code });
  await ok(profe, C2S.start);
  const resume = await untilTour(kit, id, (x) => x.phase === 'resume');
  assert.equal(resume.tables.length, 3); assert.equal(kit.fake.games.get(resume.tables.find((x) => x.white === a.white).code).moves, 'e2e4e7e5');
  assert.equal(await playDay(kit, id, { result: () => 'w' }), 'ceremony');
  audit(kit); assert.deepEqual(kit.warnings, []);
});
