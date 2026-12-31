// Torneo de ajedrez · DE CREAR A LA COPA (docs/TORNEO-AJEDREZ.md §4, §6 y §16), con robots y mesas de mentira (tests/torneo-ajedrez-robot.js).
// Todo lo que recibe cada cual (quien juega, el docente y la pizarra) pasa por la forma exacta, por lo que no debe llevar y por su tope de peso.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as R from '../../shared/clasicos/ajedrez/torneo.js';
import { C2S, audit, createAndOpen, fails, got, ok, playDay, sleep, startTourServer, state, until } from '../torneo-ajedrez-robot.js';

const CLASS = { kind: 'class', mode: 'days', days: [2, 4], perDay: 2, lesson: 45, minutes: 7, help: true, title: '3.º B' };

test('una clase de 19, por jornadas: tres días, de crear a la Copa, con un solo campeón', { timeout: 110_000 }, async () => {
  const kit = await startTourServer();
  try {
    const profe = await kit.teacher(), gente = await kit.people(19), groupId = kit.group(profe, gente);
    const pizarra = await kit.boardOf(profe), marks = new Map();
    const { id } = await ok(profe, C2S.create, { ...CLASS, groupId });
    // ── día 1: rondas 1 y 2
    const abrir = async () => { const opened = await ok(profe, C2S.open, { id }); await ok(pizarra, C2S.board, { code: opened.tour.code }); for (const who of gente) await ok(who, C2S.join, { id }); return opened.tour.code; };
    // a la clase conectada, al abrir el día: «¡Empieza la ronda 1!», con «Entrar». Y a nadie más
    const ajena = await kit.person(), { tour: abierto } = await ok(profe, C2S.open, { id });
    assert.deepEqual(gente[3].ws.messages.find((m) => m.t === 'ct_opened'), { t: 'ct_opened', id, code: abierto.code, kind: 'class', title: '3.º B', round: 1, stage: 'rounds' });
    assert.equal(ajena.ws.messages.some((m) => m.t === 'ct_opened'), false); await fails(ajena, C2S.join, { code: abierto.code }, 'ct_class_only'); kit.everyone.splice(kit.everyone.indexOf(ajena), 1);
    const code1 = await abrir();
    assert.equal(code1, abierto.code, 'abrirlo otra vez el mismo día es volver a él');
    // lo que cambie quien lo creó por REST, el torneo abierto lo relee
    kit.ctx.db.prepare("UPDATE chess_tournaments SET title = '3.º B, los jueves' WHERE id = ?").run(id); kit.tour.refresh(id);
    assert.equal((await until(profe, (m) => m.tour.title !== '3.º B')).tour.title, '3.º B, los jueves'); assert.equal(kit.tour.isOpen(id), true);
    kit.ctx.db.prepare("UPDATE chess_tournaments SET title = '3.º B' WHERE id = ?").run(id); kit.tour.refresh(id);
    assert.equal(state(profe).tour.phase, 'lobby'); assert.equal(state(profe).host.today.minutes, R.todayMinutes(2, 7)); assert.equal(state(profe).tour.days.length, 3);
    await until(profe, (m) => m.tour.here === 19);
    await ok(profe, C2S.start);
    assert.equal(await playDay(kit, id, { result: (x) => ['w', 'b', 'w', 'draw'][(x.n + x.round) % 4] }), 'dayend');
    assert.equal(kit.tour.rooms.size, 0, 'el día se cierra solo y no ocupa nada');
    for (const who of [profe, pizarra, ...gente]) await got(who, (m) => m.t === 'ct_left' && m.reason === 'dayend');      // se avisa a todo el mundo
    assert.equal(kit.ctx.db.prepare('SELECT round, rounds, live FROM chess_tournaments WHERE id = ?').get(id).round, 2);
    await fails(gente[0], C2S.join, { id }, 'ct_closed');
    audit(kit, undefined, marks);
    // ── día 2: ronda 3 y semifinales
    const code2 = await abrir();
    assert.notEqual(code2, code1, 'cada día, un código nuevo');
    await until(profe, (m) => m.tour.here === 19);
    await ok(profe, C2S.start);
    const seen = [];
    assert.equal(await playDay(kit, id, { result: (x) => ['w', 'b'][(x.n + x.round) % 2], onPhase: (tour) => { seen.push(`${tour.phase}/${tour.stage}`); } }), 'dayend');
    assert.deepEqual(seen.filter((p, i) => p !== seen[i - 1]), ['pairs/rounds', 'round/rounds', 'between/rounds', 'cup/semis', 'pairs/semis', 'semis/semis', 'between/semis', 'cup/final', 'dayend/final']);
    const row = kit.ctx.db.prepare('SELECT round, rounds, cup, live, state FROM chess_tournaments WHERE id = ?').get(id), cup = JSON.parse(row.cup);
    assert.deepEqual([row.round, row.rounds, row.live, row.state], [4, 3, null, 'playing']); assert.equal(cup.semis.length, 2); assert.equal(cup.final.length, 2); assert.equal(cup.minutes, 10);
    audit(kit, undefined, marks);
    // la sorpresa es de toda la clase a la vez: mientras vuelan las caras, a los portátiles no va el cuadro
    const reveal = gente[0].ws.messages.filter((m) => m.t === 'ct_state' && m.tour.reveal);
    assert.ok(reveal.length >= 1 && reveal.every((m) => m.tour.cup === null && m.you.cup === undefined));
    assert.ok(pizarra.ws.messages.some((m) => m.t === 'ct_state' && m.tour.phase === 'cup' && m.tour.cup && !m.tour.reveal), 'la pizarra sí lo ve');
    // ── día 3: la Gran Final
    await abrir();
    await until(profe, (m) => m.tour.here === 19);
    assert.equal(state(profe).host.today.minutes, R.finalDay({ lesson: 45 }).total);
    await ok(profe, C2S.start);
    assert.equal(await playDay(kit, id, { result: () => 'w' }), 'ceremony');
    const fin = await until(pizarra, (m) => m.tour.phase === 'ceremony');
    assert.ok(fin.tour.champion && fin.tour.medals.silver && fin.tour.medals.bronze.length === 2, 'Copa, plata y dos bronces');
    assert.equal(fin.tour.cup.final.won, fin.tour.champion); assert.equal(fin.tour.finale.moves.length, 20, 'las cinco últimas jugadas de la final');
    const campeona = gente.find((who) => who.id === fin.tour.champion), suyo = await until(campeona, (m) => m.tour.phase === 'ceremony' && !m.tour.reveal);
    // la Copa es de toda la clase a la vez: mientras la pizarra repite la final, a los portátiles no va quién ha ganado
    const antesDeLaCopa = gente[0].ws.messages.filter((m) => m.t === 'ct_state' && m.tour.phase === 'ceremony' && m.tour.reveal);
    assert.ok(antesDeLaCopa.length >= 1 && antesDeLaCopa.every((m) => m.tour.champion === null && m.tour.medals === null && m.tour.cup === null && m.you.prize === null && m.you.cup === undefined));
    assert.deepEqual([suyo.you.cup, suyo.you.prize.place, suyo.you.prize.cup], ['final', 1, true]);
    assert.deepEqual(kit.prizes.calls, [id], 'se paga una vez, al entrar en la ceremonia');
    const places = kit.ctx.db.prepare('SELECT place, COUNT(*) AS n FROM chess_tournament_players WHERE tournament_id = ? AND place IS NOT NULL GROUP BY place ORDER BY place').all(id);
    assert.deepEqual(places, [{ place: 1, n: 1 }, { place: 2, n: 1 }, { place: 3, n: 2 }]);
    // pasada la ceremonia, quien juega queda libre; la pizarra se queda con la Copa
    await got(campeona, (m) => m.t === 'ct_left' && m.reason === 'finished');
    assert.equal(kit.tour.seats.has(`u${campeona.id}`), false);
    assert.equal(kit.ctx.db.prepare('SELECT state, live FROM chess_tournaments WHERE id = ?').get(id).state, 'done');
    // cinco partidas para cada persona, llegue o no al cuadro; con 19, alguna descansa una
    const games = kit.ctx.db.prepare("SELECT round, n, cup, white_id, black_id, state, result FROM chess_tournament_games WHERE tournament_id = ? AND cup != 'short'").all(id);
    for (const who of gente) { const mine = games.filter((g) => g.white_id === who.id || g.black_id === who.id); assert.ok(mine.length === 5 || (mine.length === 4 && mine.some((g) => g.state === 'rest')) || mine.filter((g) => g.state !== 'rest').length === 4, `${who.username}: ${mine.length}`); }
    assert.ok(games.every((g) => g.state === 'rest' || (g.state === 'done' && ['w', 'b', 'draw'].includes(g.result))));
    assert.ok(audit(kit, undefined, marks) > 100);
    assert.deepEqual(kit.warnings, []);
    await sleep(10);
  } finally { await kit.close(); }
});

/** El cuadro, vuelto a calcular desde la base como lo haría cualquiera: sin línea de falta, con las cortitas dentro, y SOLO con las rondas de antes. */
function cupFromBase(kit, id) {
  const { db } = kit.ctx, row = db.prepare('SELECT rounds, cup FROM chess_tournaments WHERE id = ?').get(id), players = db.prepare('SELECT user_id AS id, luck FROM chess_tournament_players WHERE tournament_id = ?').all(id);
  const rows = db.prepare('SELECT * FROM chess_tournament_games WHERE tournament_id = ?').all(id).reverse().map((g) => (g.state === 'rest' ? { round: g.round, rest: g.white_id } : { round: g.round, white: g.white_id, black: g.black_id, won: g.result, cup: g.cup }));
  const ids = players.map((p) => p.id).reverse(), last = Math.max(...rows.map((l) => l.round)), old = R.before(R.fromBase(ids, rows, last), row.rounds), table = R.standing(ids, old, row.rounds);
  const cup = JSON.parse(row.cup), count = cup.semis ? 4 : 2;
  return { cup, pick: R.seeds(ids, table, old, new Map(players.map((p) => [p.id, p.luck])), row.rounds, count), rows, rounds: row.rounds, table };
}

for (const n of [4, 6, 7, 8, 33, 40]) {
  test(`un torneo entero de ${n}, en clase, con código y todo seguido`, { timeout: 110_000 }, async () => {
    const kit = await startTourServer();
    try {
      const profe = await kit.teacher(), gente = await kit.people(n), pizarra = await kit.boardOf(profe);
      const { id, code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true, title: 'Los martes' });
      await ok(pizarra, C2S.board, { code });
      await fails(gente[0], C2S.join, { id }, 'room_not_found');      // sin clase, solo con el código
      for (const who of gente) await ok(who, C2S.join, { code });
      await until(profe, (m) => m.tour.here === n);
      await ok(profe, C2S.start);
      let k = 0;
      assert.equal(await playDay(kit, id, { result: () => ['w', 'b', 'w', 'b', 'draw'][k++ % 5] }), 'ceremony');
      const fin = await until(pizarra, (m) => m.tour.phase === 'ceremony'), { cup, pick, rows, rounds } = cupFromBase(kit, id);
      assert.equal(rounds, R.roundsFor(n)); assert.equal(fin.tour.semis, n >= 8); assert.equal(Boolean(cup.semis), n >= 8);
      // quienes entran son quienes dicen las reglas, leyendo la base
      assert.deepEqual([...(cup.semis ? cup.semis.flat() : cup.final)].sort(), [...pick.seeds].sort(), 'el cuadro sale de las rondas de antes');
      assert.ok(fin.tour.champion && fin.tour.medals.silver !== fin.tour.champion);
      assert.equal(fin.tour.medals.bronze.length, n >= 8 ? 2 : 1);
      // nadie en dos mesas ni dos veces con la misma persona en las rondas (con más de 6); y todos contra todos con 6 o menos
      const byRound = new Map(); for (const l of rows.filter((x) => x.cup !== 'short')) byRound.set(l.round, [...(byRound.get(l.round) ?? []), ...[l.white, l.black, l.rest].filter((x) => x !== undefined && x !== null)]);
      for (const [round, ids] of byRound) { assert.equal(new Set(ids).size, ids.length, `ronda ${round}: alguien dos veces`); assert.equal(ids.length, n, `ronda ${round}: juegan o descansan las ${n} personas`); }
      const met = rows.filter((l) => l.round <= rounds && l.white !== undefined).map((l) => [l.white, l.black].sort().join('-'));
      assert.equal(new Set(met).size, met.length, 'sin repetir rival en las rondas');
      if (n <= 6) assert.equal(met.length, n % 2 ? ((n - 1) / 2) * n : (n / 2) * (n - 1), 'todos contra todos');
      assert.equal(byRound.size, rounds + (n >= 8 ? 2 : 1));
      assert.ok(audit(kit) > 50);
      assert.deepEqual(kit.warnings, []);
    } finally { await kit.close(); }
  });
}

test('con amigos: quien lo crea juega, lleva el torneo y no puede tocar resultados', { timeout: 60_000 }, async () => {
  const kit = await startTourServer();
  try {
    const gente = await kit.people(5), [ana, leo] = gente;
    const { id, code } = await createAndOpen(ana, { kind: 'friends', mode: 'today', minutes: 5, help: true, rounds: 3 });
    assert.equal(state(ana).you.id, ana.id); assert.ok(state(ana).host, 'quien lo lleva recibe `you` y `host`');
    await fails(ana, C2S.start, {}, 'ct_few');
    kit.befriend(ana, leo);
    const sent = await ok(ana, C2S.invite, { userId: leo.id });
    assert.equal(sent.t, 'ct_invite_sent');
    const invite = leo.ws.messages.find((m) => m.t === 'ct_invite');
    assert.deepEqual([invite.id, invite.code, invite.from.id], [id, code, ana.id]);
    for (const who of gente.slice(1)) await ok(who, C2S.join, { code });
    assert.equal(state(leo).host, undefined);
    await fails(leo, C2S.start, {}, 'not_host');
    await ok(ana, C2S.start);
    await until(ana, (m) => m.tour.phase === 'round');
    await fails(ana, C2S.table, { n: 1, do: 'result', result: 'w' }, 'not_host');
    await fails(ana, C2S.do, { do: 'pause' }, 'wrong_phase');      // solo entre rondas
    await fails(ana, C2S.do, { do: 'cup' }, 'not_host');
    await fails(ana, C2S.missing, { do: 'next' }, 'not_host');
    assert.equal(await playDay(kit, id, { result: (x) => (x.n % 2 ? 'w' : 'b') }), 'ceremony');
    const fin = await until(leo, (m) => m.tour.phase === 'ceremony');
    assert.equal(fin.tour.rounds, 3, '5 personas con prisa: «3 rondas», no todos contra todos'); assert.equal(fin.tour.semis, false); assert.equal(fin.tour.days, null);
    assert.ok(fin.you.prize);
    audit(kit);
    assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});
