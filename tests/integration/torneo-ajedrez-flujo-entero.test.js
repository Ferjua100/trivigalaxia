// Torneo de ajedrez · CON LAS MESAS Y LOS PREMIOS DE VERDAD (docs/TORNEO-AJEDREZ.md §7.1, §10 y §12): lo mismo que las demás pruebas del torneo, sin dobles.
// Cada partida es una mesa de tableRooms abierta con startBatch; aquí las acaba el docente desde sus mandos (batchEnd), que es el camino que no pide jugar
// las partidas jugada a jugada (eso lo prueban tests/integration/torneo-ajedrez-mesas*.test.js). Tres días, una partida guardada, y un reinicio en medio.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { C2S, audit, ok, sleep, startTourServer, state, until, untilTour } from '../torneo-ajedrez-robot.js';

/** El docente pone el resultado de cada mesa en juego, hasta que la ronda acaba. */
async function decide(kit, profe, id, result = (x) => (x.n % 2 ? 'w' : 'b')) {
  for (let guard = 0; guard < 600; guard++) {
    const tour = kit.hubTour(id);
    if (!tour || !['round', 'semis', 'final', 'resume'].includes(tour.phase)) return;
    const x = tour.tables.find((t) => t.state === 'playing' && !t.pending);
    if (x && !tour.undo) await ok(profe, C2S.table, { n: x.n, do: 'result', result: result(x) }); else await sleep(4);
  }
  throw new Error('la ronda no acaba');
}
async function day(kit, profe, id, result) {
  for (let guard = 0; guard < 4000; guard++) {
    const tour = kit.hubTour(id);
    if (!tour) return 'dayend';
    if (tour.phase === 'ceremony') return 'ceremony';
    if (['round', 'semis', 'final', 'resume'].includes(tour.phase)) await decide(kit, profe, id, result); else await sleep(4);
  }
  throw new Error('el día no acaba');
}

test('una clase de 9, tres días, con mesas y premios de verdad: una partida guardada, un reinicio a mitad de ronda y la Copa', { timeout: 115_000 }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-ct-entero-')), config = { DATA_DIR: join(root, 'data') }, opts = { fake: false, prizes: 'real', classics: 'real', config, timings: { undoMs: 30 } };
  let kit = await startTourServer(opts);
  t.after(async () => { await kit.close().catch(() => {}); rmSync(root, { recursive: true, force: true }); });
  const profe = await kit.teacher(), gente = await kit.people(9), groupId = kit.group(profe, gente), tables = () => kit.services.tableRooms;
  const { id } = await ok(profe, C2S.create, { kind: 'class', groupId, mode: 'days', days: [2, 4], perDay: 2, lesson: 45, minutes: 7, help: true, title: '3.º B' });
  const abrir = async () => { await ok(profe, C2S.open, { id }); for (const who of gente) await ok(who, C2S.join, { id }); await until(profe, (m) => m.tour.here === 9); };
  // ── día 1
  await abrir(); await ok(profe, C2S.start);
  let tour = await untilTour(kit, id, (x) => x.phase === 'round');
  assert.equal(tour.tables.length, 4);
  for (const x of tour.tables) {
    const room = tables().rooms.get(x.code);
    assert.ok(room && room.batch === `ct${id}` && room.phase === 'playing', 'cada partida es una mesa de verdad, de su lote');
    assert.equal(room.config.time, '7+0'); assert.equal(kit.services.tableRooms.seats.get(`u${x.white}`).room, room, 'quien juega tiene sitio en el torneo Y en su mesa');
    assert.equal(kit.tour.seats.get(`u${x.white}`).room, tour);
  }
  const mio = gente.find((who) => who.id === tour.tables[0].white);
  assert.equal((await until(mio, (m) => m.you.state === 'playing')).you.table.code, tour.tables[0].code);
  // los tableros en pequeño salen de la mesa de verdad
  const boards = await ok(profe, C2S.look, { n: [] });
  assert.equal(boards.tables.length, 4); assert.ok(boards.tables.every((b) => b.p === 0 && b.l === null && b.t === 'w' && b.c[0] > 0));
  await decide(kit, profe, id);
  const hechas = kit.ctx.db.prepare('SELECT result, reason, game_id AS gameId FROM chess_tournament_games WHERE tournament_id = ? AND round = 1 AND n > 0').all(id);
  assert.ok(hechas.every((g) => ['w', 'b'].includes(g.result) && g.reason === 'host' && g.gameId), JSON.stringify(hechas));
  // ronda 2: acabar por hoy guardando
  tour = await untilTour(kit, id, (x) => x.phase === 'round' && x.round === 2);
  const [a] = tour.tables;
  await ok(profe, C2S.table, { n: a.n, do: 'result', result: 'w' }); await until(profe, (m) => m.host.results.length === 1);
  await ok(profe, C2S.do, { do: 'later', tables: 'save' });
  await untilTour(kit, id, (x) => !x, { timeout: 10_000 });
  assert.equal(kit.ctx.db.prepare("SELECT COUNT(*) AS n FROM chess_tournament_games WHERE tournament_id = ? AND state = 'saved'").get(id).n, 3);
  assert.equal([...tables().rooms.values()].filter((room) => room.batch && room.phase === 'playing').length, 0, 'las guardadas ya no están abiertas');
  // ── día 2: primero lo que quedó; luego la ronda 3, con un reinicio en medio, y las semifinales
  await abrir(); await ok(profe, C2S.start);
  tour = await untilTour(kit, id, (x) => x.phase === 'resume');
  assert.equal(tour.tables.length, 3); assert.ok(tour.tables.every((x) => tables().rooms.get(x.code)?.phase === 'playing'));
  await decide(kit, profe, id);
  tour = await untilTour(kit, id, (x) => x.phase === 'round' && x.round === 3);
  await ok(profe, C2S.table, { n: tour.tables[0].n, do: 'result', result: 'b' }); await until(profe, (m) => m.host.results.length === 1);
  const code = tour.code;
  await kit.close();
  kit = await startTourServer(opts);
  tour = kit.hubTour(id);
  assert.ok(tour && tour.code === code && tour.paused.by === 'restart' && tour.round === 3, 'vuelve solo');
  assert.equal(tour.tables.filter((x) => x.state === 'playing').length, 3); assert.ok(tour.tables.filter((x) => x.state === 'playing').every((x) => kit.services.tableRooms.rooms.get(x.code)?.phase === 'playing'), 'cada mesa, rehecha');
  assert.equal(kit.ctx.db.prepare("SELECT COUNT(*) AS n FROM classic_saved_tables").get().n, 0, 'las mesas del torneo no las guarda el reinicio de las mesas: las rehace el torneo');
  for (const who of [profe, ...gente]) { who.client = await kit.login(who.username); await kit.connect(who); await ok(who, C2S.resume, {}); }
  await until(profe, (m) => m.tour.paused === null);
  assert.equal(await day(kit, profe, id), 'dayend');
  const cup = JSON.parse(kit.ctx.db.prepare('SELECT cup FROM chess_tournaments WHERE id = ?').get(id).cup);
  assert.equal(cup.semis.length, 2); assert.equal(cup.final.length, 2);
  // ── día 3: la Gran Final
  await abrir(); await ok(profe, C2S.start);
  assert.equal(await day(kit, profe, id, () => 'w'), 'ceremony');
  const fin = await until(profe, (m) => m.tour.phase === 'ceremony');
  assert.ok(fin.tour.champion && fin.tour.medals.bronze.length === 2);
  // los premios de verdad: la forma de `you.prize`, el puesto en la base, y una sola vez
  const campeona = gente.find((who) => who.id === fin.tour.champion), suyo = await until(campeona, (m) => m.tour.phase === 'ceremony' && m.you.prize !== null);
  assert.deepEqual(Object.keys(suyo.you.prize).sort(), ['coins', 'cup', 'finish', 'place', 'why', 'xp']); assert.equal(suyo.you.prize.place, 1);
  const players = kit.ctx.db.prepare('SELECT user_id AS id, place, paid, finished_at AS at FROM chess_tournament_players WHERE tournament_id = ?').all(id);
  assert.deepEqual(players.filter((p) => p.place !== null).map((p) => p.place).sort(), [1, 2, 3, 3]); assert.ok(players.every((p) => p.at !== null));
  assert.equal(kit.ctx.db.prepare('SELECT state FROM chess_tournaments WHERE id = ?').get(id).state, 'done');
  assert.ok(audit(kit) > 50);
  assert.deepEqual(kit.warnings, []);
  assert.equal(state(profe).tour.cup.final.won, fin.tour.champion);
});
