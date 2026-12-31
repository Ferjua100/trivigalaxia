// Torneo de ajedrez · LOS MANDOS DEL DOCENTE (docs/TORNEO-AJEDREZ.md §6.4 y §15): pausar, una partida (parar su reloj, 2 minutos más, poner el resultado y
// deshacerlo, cambiarlo, dejarla para otro día), «que sean tablas y seguimos», «semifinales ahora», «una ronda más» y «terminar sin final».
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C2S, audit, createAndOpen, fails, got, ok, playRound, sleep, startTourServer, state, until, untilTour } from '../torneo-ajedrez-robot.js';

async function hoy(kit, n, more = {}) {
  const profe = await kit.teacher(), gente = await kit.people(n);
  const { id, code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true, ...more });
  for (const who of gente) await ok(who, C2S.join, { code });
  await until(profe, (m) => m.tour.here === n);
  return { profe, gente, id, code };
}
const rows = (kit, id) => kit.ctx.db.prepare('SELECT round, n, cup, state, result, reason, moves FROM chess_tournament_games WHERE tournament_id = ? ORDER BY round, n').all(id);

test('pausar, parar un reloj, dar tiempo, poner un resultado, deshacerlo y cambiarlo', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { undoMs: 250, tablePauseMs: 300, betweenMs: 400 } });
  try {
    const { profe, gente, id } = await hoy(kit, 8), otro = await kit.teacher();
    await ok(profe, C2S.start);
    let tour = await untilTour(kit, id, (t) => t.phase === 'round');
    const [a, b, c, d] = tour.tables, game = (x) => kit.fake.games.get(x.code);
    await fails(gente[0], C2S.table, { n: 1, do: 'pause' }, 'not_host'); await fails(otro, C2S.do, { do: 'pause' }, 'not_in_room'); await fails(gente[0], C2S.do, { do: 'later' }, 'not_host');
    // pausa de todo
    await ok(profe, C2S.do, { do: 'pause' });
    assert.ok(tour.tables.every((x) => game(x).paused)); assert.deepEqual(state(profe).tour.paused, { by: 'host' });
    assert.ok((await until(gente[0], (m) => m.tour.paused)).tour.tables.every((x) => x.state === 'paused'));
    assert.equal(state(gente[0]).you.state, 'playing', 'su mesa sigue siendo suya');
    await ok(profe, C2S.do, { do: 'resume' });
    assert.ok(tour.tables.every((x) => !game(x).paused));
    // una partida: su reloj se para y vuelve solo
    await ok(profe, C2S.table, { n: a.n, do: 'pause' });
    assert.equal(game(a).paused, true); assert.equal(state(profe).tour.tables.find((x) => x.n === a.n).state, 'paused');
    await sleep(380);
    assert.equal(game(a).paused, false, 'vuelve solo');
    await ok(profe, C2S.table, { n: a.n, do: 'time' });
    assert.deepEqual(game(a).bank, [300_000 + kit.tour.timings.moreMs, 300_000 + kit.tour.timings.moreMs]);
    // poner un resultado: 8 segundos para deshacer; la mesa está solo en pausa
    const puesto = await ok(profe, C2S.table, { n: a.n, do: 'result', result: 'b' });
    assert.equal(puesto.host.undo.n, a.n); assert.equal(game(a).paused, true); assert.equal(game(a).over, null); assert.deepEqual(puesto.host.results, []);
    await ok(profe, C2S.table, { n: a.n, do: 'undo' });
    assert.equal(game(a).paused, false); assert.equal(state(profe).host.undo, null);
    await fails(profe, C2S.table, { n: a.n, do: 'undo' }, 'wrong_phase');
    await ok(profe, C2S.table, { n: a.n, do: 'result', result: 'b' });
    const hecho = await until(profe, (m) => m.host.results.length === 1);
    assert.deepEqual(hecho.host.results, [{ n: a.n, won: 'b', reason: 'host' }]); assert.equal(hecho.host.undo, null);
    const gana = gente.find((who) => who.id === a.black);
    assert.equal((await until(gana, (m) => m.you.state === 'done')).you.half, 2);
    // cambiarlo, hasta que empieza la ronda siguiente: los puntos se rehacen solos
    await ok(profe, C2S.table, { n: a.n, do: 'result', result: 'w' });
    assert.equal((await until(gana, (m) => m.you.half === 0)).you.log.at(-1).got, 0);
    assert.deepEqual(rows(kit, id).find((g) => g.n === a.n).result, 'w');
    // dejar una para otro día; y «que sean tablas y seguimos»
    kit.fake.move(b.code, 'e2e4e7e5');
    await ok(profe, C2S.table, { n: b.n, do: 'save' });
    assert.equal(state(profe).tour.tables.find((x) => x.n === b.n).state, 'saved');
    kit.fake.finish(c.code, 'w');
    await fails(profe, C2S.do, { do: 'next' }, 'wrong_phase');
    await ok(profe, C2S.do, { do: 'next', tables: 'draw' });
    tour = await untilTour(kit, id, (t) => t.phase === 'between');
    assert.deepEqual(rows(kit, id).map((g) => [g.n, g.state, g.result, g.reason]), [[a.n, 'done', 'w', 'host'], [b.n, 'saved', null, null], [c.n, 'done', 'w', 'mate'], [d.n, 'done', 'draw', 'hostDraw']].sort((x, y) => x[0] - y[0]));
    // y entre rondas aún se puede cambiar el de la ronda recién cerrada
    await ok(profe, C2S.table, { n: d.n, do: 'result', result: 'b' });
    assert.equal(rows(kit, id).find((g) => g.n === d.n).result, 'b');
    // con una partida a medias no se sigue: el día se cierra, y sigue otro día
    await until(profe, (m) => m.tour.phase === 'dayend');
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('«Semifinales ahora», «una ronda más», pausar entre rondas, pasar sin esperar y «terminar sin final»', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { betweenMs: 600, dayendMs: 800 } });
  try {
    const { profe, gente, id } = await hoy(kit, 8);
    await ok(profe, C2S.start);
    await untilTour(kit, id, (t) => t.phase === 'round'); await playRound(kit, id, { result: () => 'w' });
    await until(profe, (m) => m.tour.phase === 'between');
    assert.equal((await fails(profe, C2S.do, { do: 'cup' }, 'validation')).message, 'Falta una ronda.');
    // entre rondas: pausa (el tiempo del momento se para) y pasar sin esperar
    const pausa = await ok(profe, C2S.do, { do: 'pause' });
    assert.deepEqual([pausa.tour.paused, pausa.tour.phaseEndsAt], [{ by: 'host' }, null]);
    await sleep(700); assert.equal(kit.hubTour(id).phase, 'between', 'parado, no avanza');
    await ok(profe, C2S.do, { do: 'next' });
    await untilTour(kit, id, (t) => t.phase === 'round' && t.round === 2); await playRound(kit, id, { result: () => 'w' });
    await until(profe, (m) => m.tour.phase === 'between' && m.tour.round === 2);
    // con dos rondas y dos personas que lo han ganado todo, caben: semifinales ahora
    await ok(profe, C2S.do, { do: 'cup' });
    const cuadro = await until(profe, (m) => m.tour.cup !== null);
    assert.equal(cuadro.tour.rounds, 2); assert.equal(cuadro.tour.cup.semis.length, 2);
    await fails(profe, C2S.do, { do: 'cup' }, 'wrong_phase');
    await untilTour(kit, id, (t) => t.phase === 'semis');
    // acabar por hoy en plena ronda, con amistad: las del cuadro se guardan; y «una ronda más» la vuelve a abrir el mismo día
    await ok(profe, C2S.do, { do: 'later', tables: 'draw' });
    await until(profe, (m) => m.tour.phase === 'dayend');
    assert.equal(kit.ctx.db.prepare("SELECT COUNT(*) AS n FROM chess_tournament_games WHERE tournament_id = ? AND state = 'saved' AND cup = 'semi'").get(id).n, 2);
    // terminar sin final: sin Copa; quien jugó cobra lo suyo
    assert.deepEqual((({ t, reason }) => [t, reason])(await ok(profe, C2S.do, { do: 'stop' })), ['ct_left', 'stopped'], 'lo que pidió le deja fuera: su respuesta es ese aviso');
    await untilTour(kit, id, (t) => !t);
    const row = kit.ctx.db.prepare('SELECT state, live, finished_at AS at FROM chess_tournaments WHERE id = ?').get(id);
    assert.deepEqual([row.state, row.live, row.at > 0], ['stopped', null, true]); assert.deepEqual(kit.prizes.calls, [id]);
    await got(gente[0], (m) => m.t === 'ct_left' && m.reason === 'stopped');
    assert.equal(kit.ctx.db.prepare("SELECT COUNT(*) AS n FROM chess_tournament_games WHERE tournament_id = ? AND state NOT IN ('done', 'rest')").get(id).n, 0);
    await fails(profe, C2S.open, { id }, 'wrong_phase');
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('por jornadas, al cerrar el día: «una ronda más»; y los topes de crear y abrir', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { dayendMs: 900 } });
  try {
    const profe = await kit.teacher(), gente = await kit.people(8), groupId = kit.group(profe, gente);
    const DATA = { kind: 'class', groupId, mode: 'days', days: [1], perDay: 1, lesson: 45, minutes: 7, help: true };
    await fails(gente[0], C2S.create, DATA, 'forbidden').catch(async () => fails(gente[0], C2S.create, DATA, 'teacher_required'));
    await fails(profe, C2S.create, { ...DATA, groupId: 999_999 }, 'not_found');
    await fails(profe, C2S.create, { ...DATA, minutes: 6 }, 'validation');
    await fails(profe, C2S.create, { ...DATA, perDay: 2, lesson: 30, minutes: 10 }, 'validation');      // «Con encender, 52 min: no cabe»
    await fails(profe, C2S.create, { ...DATA, title: 'mierda' }, 'validation');
    const { id } = await ok(profe, C2S.create, DATA), otro = await ok(profe, C2S.create, { ...DATA, mode: 'today', days: undefined, perDay: undefined, lesson: undefined, minutes: 5 });
    await fails(profe, C2S.create, DATA, 'ct_two');
    await ok(profe, C2S.open, { id });
    await fails(profe, C2S.open, { id: otro.id }, 'ct_has_open');
    for (const who of gente) await ok(who, C2S.join, { id });
    await ok(profe, C2S.start);
    await untilTour(kit, id, (t) => t.phase === 'round'); await playRound(kit, id, { result: () => 'w' });
    const cierre = await until(profe, (m) => m.tour.phase === 'dayend');
    assert.equal(cierre.tour.round, 1); assert.equal(cierre.tour.days.length, 5, 'una ronda al día: tres de rondas, las semifinales y la final');
    await ok(profe, C2S.do, { do: 'next' });      // «Una ronda más»
    await untilTour(kit, id, (t) => t.phase === 'round' && t.round === 2); await playRound(kit, id, { result: () => 'b' });
    assert.equal((await until(profe, (m) => m.tour.phase === 'dayend' && m.tour.round === 2)).tour.days.length, 4, 'el calendario se corre solo');
    await untilTour(kit, id, (t) => !t);
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});
