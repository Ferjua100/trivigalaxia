// Torneo de ajedrez · EL CUADRO (docs/TORNEO-AJEDREZ.md §4.7, §4.8 y §16): tablas y cortitas en las semifinales y en la final, y «Acabar por hoy» con una
// semifinal acabada y la otra a media cortita; seguir otro día. Con robots y mesas de mentira.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as R from '../../shared/clasicos/ajedrez/torneo.js';
import { C2S, audit, createAndOpen, fails, ok, playDay, playRound, sleep, startTourServer, state, until, untilTour } from '../torneo-ajedrez-robot.js';

const games = (kit, id) => kit.ctx.db.prepare('SELECT round, n, cup, white_id AS white, black_id AS black, state, result, reason, moves, bank_w AS bankW FROM chess_tournament_games WHERE tournament_id = ? ORDER BY round, n').all(id);

test('las dos semifinales en tablas a la vez: cortitas; si vuelven a empatar pasa quien llegó por delante. Y la final, igual', { timeout: 110_000 }, async () => {
  const kit = await startTourServer();
  try {
    const profe = await kit.teacher(), gente = await kit.people(9), pizarra = await kit.boardOf(profe);
    const { id, code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true });
    await ok(pizarra, C2S.board, { code });
    for (const who of gente) await ok(who, C2S.join, { code });
    await ok(profe, C2S.start);
    // las rondas
    await untilTour(kit, id, (t) => t.phase === 'round');
    while (kit.hubTour(id).stage === 'rounds' && kit.hubTour(id).phase !== 'semis') { if (kit.hubTour(id).phase === 'round') await playRound(kit, id, { result: (x) => (x.n % 2 ? 'w' : 'b') }); else await sleep(3); if (kit.hubTour(id).cup) break; }
    let tour = await untilTour(kit, id, (t) => t.phase === 'semis');
    const [s1, s2] = tour.cup.semis, firsts = [s1.first, s2.first];
    assert.equal(tour.tables.filter((x) => x.cup === 'semi').length, 2);
    // las dos, tablas a la vez
    for (const x of tour.tables.filter((t) => t.cup === 'semi')) kit.fake.finish(x.code, 'draw');
    const tie = await until(pizarra, (m) => m.tour.cup?.semis.every((g) => g.state === 'tie'));
    assert.deepEqual(tie.tour.cup.semis.map((g) => g.first), firsts, 'se dice ANTES quién pasa si vuelven a empatar');
    await fails(profe, C2S.do, { do: 'next', tables: 'save' }, 'wrong_phase');
    tour = await untilTour(kit, id, (t) => t.cup.semis.every((g) => g.leg === 2 && g.state === 'playing'));
    const shorts = tour.tables.filter((x) => x.short);
    assert.equal(shorts.length, 2);
    for (const x of shorts) { const g = tour.cup.semis.find((s) => s.n === x.n); assert.deepEqual([x.white, x.black], [g.black, g.white], 'la cortita, con los colores cambiados'); assert.equal(x.mins, R.SHORT); assert.equal(kit.fake.games.get(x.code).config.time, '3+0'); }
    const mine = gente.find((who) => who.id === shorts[0].white), playing = await until(mine, (m) => m.you.state === 'playing' && m.you.table?.code === shorts[0].code);
    assert.equal(playing.you.colour, 'w');
    await fails(profe, C2S.table, { n: shorts[0].n, do: 'result', result: 'draw' }, 'validation');      // en la cortita tiene que pasar alguien
    // una vuelve a empatar: pasa quien llegó por delante. La otra la ganan las negras de la cortita
    kit.fake.finish(shorts[0].code, 'draw'); kit.fake.finish(shorts[1].code, 'b');
    const g0 = tour.cup.semis.find((s) => s.n === shorts[0].n), g1 = tour.cup.semis.find((s) => s.n === shorts[1].n);
    await untilTour(kit, id, (t) => t.cup.semis.every((g) => g.state === 'done'));
    assert.equal(g0.won, g0.first, 'tablas dos veces: pasa quien llegó por delante'); assert.equal(g1.won, shorts[1].black);
    await playRound(kit, id, { result: () => 'w' });
    // la final: tablas, cortita, y la ganan las blancas de la cortita
    tour = await untilTour(kit, id, (t) => t.phase === 'final');
    const fx = tour.tables.find((x) => x.cup === 'final'), f = tour.cup.final;
    assert.deepEqual([f.first, f.second].sort(), [g0.won, g1.won].sort());
    kit.fake.finish(fx.code, 'draw');
    const anuncio = await until(pizarra, (m) => m.tour.cup.final.state === 'tie');
    assert.equal(anuncio.tour.cup.final.first, f.first); assert.equal(anuncio.tour.cup.final.won, null);
    tour = await untilTour(kit, id, (t) => t.cup.final.leg === 2 && t.cup.final.state === 'playing');
    kit.fake.finish(tour.tables.find((x) => x.short).code, 'w');
    await playRound(kit, id, { result: () => 'b' });
    const fin = await until(pizarra, (m) => m.tour.phase === 'ceremony');
    assert.equal(fin.tour.champion, f.black, 'en la cortita los colores van al revés: gana quien llevaba negras en la primera');
    assert.equal(fin.tour.medals.silver, f.white); assert.equal(fin.tour.medals.bronze.length, 2);
    // en la base: la cortita es 100 + su tablero, no da puntos, y la partida primera queda en tablas
    const rows = games(kit, id), short = rows.filter((g) => g.cup === 'short');
    assert.equal(short.length, 3); assert.ok(short.every((g) => g.n > 100 && rows.some((m) => m.round === g.round && m.n === g.n - 100 && m.result === 'draw' && m.cup !== 'short')));
    assert.ok(audit(kit) > 50); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('«Acabar por hoy» con una semifinal acabada y la otra a media cortita: se guarda con sus relojes; otro día, primero eso y después la Gran Final', { timeout: 110_000 }, async () => {
  const kit = await startTourServer();
  try {
    const profe = await kit.teacher(), gente = await kit.people(10), groupId = kit.group(profe, gente), marks = new Map();
    const { id } = await ok(profe, C2S.create, { kind: 'class', groupId, mode: 'days', days: [1, 3], perDay: 2, lesson: 50, minutes: 7, help: true, title: '4.º A' });
    const abrir = async (who = gente) => { await ok(profe, C2S.open, { id }); for (const one of who) await ok(one, C2S.join, { id }); await until(profe, (m) => m.tour.here === who.length); };
    await abrir(); await ok(profe, C2S.start);
    assert.equal(await playDay(kit, id, { result: (x) => (x.n % 2 ? 'w' : 'b') }), 'dayend');
    await abrir(); await ok(profe, C2S.start);
    let tour = await untilTour(kit, id, (t) => t.phase === 'round'); await playRound(kit, id, { result: (x) => (x.n % 2 ? 'b' : 'w') });
    tour = await untilTour(kit, id, (t) => t.phase === 'semis');
    const [a, b] = tour.tables.filter((x) => x.cup === 'semi'), otras = tour.tables.filter((x) => !x.cup);
    kit.fake.finish(a.code, 'w'); kit.fake.finish(b.code, 'draw');
    tour = await untilTour(kit, id, (t) => t.cup.semis.some((g) => g.leg === 2 && g.state === 'playing'));
    const short = tour.tables.find((x) => x.short); kit.fake.move(short.code, 'e2e4e7e5'); kit.fake.move(otras[0].code, 'd2d4d7d5');
    kit.fake.games.get(short.code).bank = [171_000, 164_000]; kit.fake.games.get(otras[0].code).bank = [400_000, 20_000];
    // en semifinales las dos opciones son «guardarlo todo» y «guardar solo las semifinales» (las demás, tablas)
    await ok(profe, C2S.do, { do: 'later', tables: 'draw' });
    const cerrado = await until(profe, (m) => m.tour.phase === 'dayend');
    assert.deepEqual(cerrado.tour.cup.semis.map((g) => g.state).sort(), ['done', 'saved']); assert.equal(cerrado.tour.cup.semis.find((g) => g.state === 'saved').leg, 2);
    const jugadora = gente.find((who) => who.id === short.white), suyo = await until(jugadora, (m) => m.tour.phase === 'dayend');
    assert.equal(suyo.you.cup, 'semis'); assert.equal(suyo.you.state, 'done');
    await untilTour(kit, id, (t) => !t);
    let rows = games(kit, id);
    const guardada = rows.find((g) => g.state === 'saved');
    assert.deepEqual([guardada.cup, guardada.n, guardada.moves, guardada.bankW], ['short', 100 + short.n, 'e2e4e7e5', 171_000], 'la cortita, con sus jugadas y sus relojes ENTEROS');
    assert.ok(rows.filter((g) => g.round === 4 && g.cup === '' && g.state === 'done').every((g) => g.result === 'draw' && g.reason === 'hostDraw'), 'las demás, tablas');
    assert.equal(rows.filter((g) => g.state === 'playing').length, 0);
    audit(kit, undefined, marks);
    // ── otro día
    await abrir();
    const espera = state(profe);
    assert.ok(espera.host.today.resume > 0, 'la sala de espera dice el total con lo que quedó a medias'); assert.equal(espera.tour.cup.semis.filter((g) => g.state === 'saved').length, 1);
    await ok(profe, C2S.start);
    tour = await untilTour(kit, id, (t) => t.phase === 'resume' && t.tables.some((x) => x.state === 'playing'));
    assert.equal(tour.tables.length, 1);
    const again = kit.fake.games.get(tour.tables[0].code);
    assert.deepEqual([again.moves, again.bank, again.config.time, again.users], ['e2e4e7e5', [171_000, 164_000], '3+0', [short.white, short.black]], 'sigue donde estaba');
    assert.deepEqual(again.acts, [0, 0], 'al seguir otro día, lo jugado hoy empieza de cero');
    const mira = await until(gente.find((who) => !tour.inRound.has(who.id)), (m) => m.tour.phase === 'resume');
    assert.equal(mira.you.state, 'waiting'); assert.equal(mira.you.table, null);
    await fails(profe, C2S.do, { do: 'next', tables: 'save' }, 'wrong_phase');
    kit.fake.finish(again.code, 'b');
    const seen = [];
    assert.equal(await playDay(kit, id, { result: () => 'w', onPhase: (t) => { seen.push(`${t.phase}/${t.stage}`); } }), 'ceremony');
    assert.deepEqual(seen.filter((p, i) => p !== seen[i - 1]).filter((p) => p !== 'resume/semis'), ['cup/final', 'pairs/final', 'final/final', 'ceremony/final']);
    const fin = await until(profe, (m) => m.tour.phase === 'ceremony');
    assert.ok(fin.tour.champion); assert.equal(fin.tour.medals.bronze.length, 2);
    rows = games(kit, id);
    assert.equal(rows.filter((g) => g.state !== 'done' && g.state !== 'rest').length, 0);
    assert.ok(audit(kit, undefined, marks) > 50); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});
