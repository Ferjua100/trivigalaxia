// Torneo de ajedrez · CORTES, SALIDAS Y APAGONES DE INTERRUPTOR (docs/TORNEO-AJEDREZ.md §4.8, §5, §6, §9.2 y §10): se cae media clase y nadie pierde nada;
// no queda nadie y se guarda; se van las dos personas de una mesa; alguien sale a propósito; el permiso en línea, los interruptores y borrar cuentas.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C2S, audit, createAndOpen, got, ok, playDay, playRound, sleep, startTourServer, state, until, untilTour } from '../torneo-ajedrez-robot.js';

async function clase(kit, n, data = {}) {
  const profe = await kit.teacher(), gente = await kit.people(n), groupId = kit.group(profe, gente);
  const { id } = await ok(profe, C2S.create, { kind: 'class', groupId, mode: 'days', days: [2, 4], perDay: 2, lesson: 45, minutes: 7, help: true, ...data });
  const abrir = async (who = gente) => { await ok(profe, C2S.open, { id }); for (const one of who) await ok(one, C2S.join, { id }); await until(profe, (m) => m.tour.here === who.length); };
  return { profe, gente, id, abrir };
}
const rows = (kit, id) => kit.ctx.db.prepare('SELECT round, n, cup, white_id AS white, black_id AS black, state, result, reason, moves, bank_w AS bankW, bank_b AS bankB FROM chess_tournament_games WHERE tournament_id = ? ORDER BY round, n').all(id);

test('corte de internet de toda la clase: el torneo se para solo, ninguna mesa se cierra, y al volver nadie ha perdido nada', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { bothGoneMs: 60, emptyMs: 60_000 } });
  try {
    const { profe, gente, id, abrir } = await clase(kit, 10);
    await abrir(); await ok(profe, C2S.start);
    const tour = await untilTour(kit, id, (t) => t.phase === 'round');
    for (const x of tour.tables) kit.fake.move(x.code, 'e2e4e7e5');
    for (const who of gente) who.ws.ws.terminate();
    const parado = await until(profe, (m) => m.tour.paused !== null);
    assert.deepEqual(parado.tour.paused, { by: 'net' });
    await sleep(300);      // «cinco minutos»: más que lo que tardan en darse por idas las dos personas de una mesa
    assert.ok(tour.tables.every((x) => x.state === 'playing' && kit.fake.games.get(x.code).paused && kit.fake.games.get(x.code).over === null), 'relojes parados y ninguna mesa cerrada');
    assert.equal(rows(kit, id).filter((g) => g.state !== 'playing').length, 0);
    // vuelven: sigue cuando hay más de la mitad
    for (const who of gente.slice(0, 5)) { await kit.connect(who); await ok(who, C2S.resume, {}); }
    assert.deepEqual(state(profe).tour.paused, { by: 'net' }, 'con la mitad justa, aún no');
    await kit.connect(gente[5]); const vuelta = await ok(gente[5], C2S.resume, {});
    assert.equal(vuelta.tour.paused, null); assert.equal(vuelta.you.state, 'playing'); assert.ok(vuelta.you.table.code);
    assert.ok(tour.tables.every((x) => !kit.fake.games.get(x.code).paused));
    for (const who of gente.slice(6)) { await kit.connect(who); await ok(who, C2S.resume, {}); }
    assert.equal(await playDay(kit, id, { result: () => 'w' }), 'dayend');
    assert.ok(rows(kit, id).filter((g) => g.round === 1).every((g) => g.state === 'done' && g.result === 'w' && g.reason === 'mate'));
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('no queda nadie: a los 10 minutos se guarda todo y se cierra; otro día sigue. Se van las dos de una mesa: se guarda sola', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { bothGoneMs: 80, emptyMs: 500, netWindowMs: 1 } });
  try {
    const { profe, gente, id, abrir } = await clase(kit, 8);
    await abrir(); await ok(profe, C2S.start);
    let tour = await untilTour(kit, id, (t) => t.phase === 'round');
    const [a, b] = tour.tables, de = (x) => gente.filter((who) => who.id === x.white || who.id === x.black);
    kit.fake.move(a.code, 'd2d4d7d5'); kit.fake.games.get(a.code).bank = [400_000, 100_000];
    // se van las dos personas de una mesa, con el torneo en marcha y casi toda la clase conectada: por jornadas se guarda sola
    for (const who of de(a)) { await kit.drop(who); await sleep(30); }
    await untilTour(kit, id, (t) => t.tables.find((x) => x.n === a.n).state === 'saved', { timeout: 6000 });
    assert.deepEqual(rows(kit, id).find((g) => g.n === a.n), { round: 1, n: a.n, cup: '', white: a.white, black: a.black, state: 'saved', result: null, reason: null, moves: 'd2d4d7d5', bankW: 180_000, bankB: 100_000 }, 'con 3 minutos como mucho en cada reloj');
    // alguien sale a propósito: gana la otra persona, también sin haber movido
    const [sale, queda] = de(b);
    await ok(sale, C2S.leave, { forGood: true });
    const ganada = await until(queda, (m) => m.you.state === 'done');
    assert.equal(ganada.you.half, 2); assert.equal(kit.tour.seats.has(`u${sale.id}`), false);
    assert.equal(rows(kit, id).find((g) => g.n === b.n).result, queda.id === b.white ? 'w' : 'b');
    // y ahora se van todos, también el docente
    for (const who of [...gente, profe]) who.ws.ws.terminate();
    await untilTour(kit, id, (t) => !t, { timeout: 8000 });
    const guardadas = rows(kit, id);
    assert.equal(guardadas.filter((g) => g.state === 'playing').length, 0); assert.equal(guardadas.filter((g) => g.state === 'saved').length, 3);
    assert.deepEqual(kit.ctx.db.prepare('SELECT live, state, round FROM chess_tournaments WHERE id = ?').get(id), { live: null, state: 'playing', round: 1 });
    // otro día: se abre y sigue con un botón. Quien se fue para siempre ya no cuenta; puede volver
    for (const who of [...gente, profe]) await kit.connect(who);
    await abrir(gente.filter((who) => who !== sale));
    assert.equal(state(profe).tour.total, 7);
    await ok(profe, C2S.start);
    tour = await untilTour(kit, id, (t) => t.phase === 'resume');
    assert.equal(tour.tables.length, 3);
    assert.equal(await playDay(kit, id, { result: () => 'b' }), 'dayend');
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('el permiso en línea, los interruptores del profe y borrar cuentas', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ classics: 'real' });
  try {
    const { profe, gente, id, abrir } = await clase(kit, 8), [ana] = gente;
    await abrir();
    // permiso en línea «nada»: sale, como de las demás salas
    kit.ctx.db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(ana.id);
    kit.services.online.permissionChanged(ana.id);
    await got(ana, (m) => m.t === 'ct_left' && m.reason === 'not_allowed');
    assert.equal(kit.tour.seats.has(`u${ana.id}`), false);
    assert.equal((await until(profe, (m) => m.tour.here === 7)).tour.here, 7);
    await ok(profe, C2S.start);
    let tour = await untilTour(kit, id, (t) => t.phase === 'round');
    // borrar la cuenta de quien juega: sale de su mesa y del torneo; el punto del rival se conserva
    const x = tour.tables[0], borrada = gente.find((who) => who.id === x.white), rival = gente.find((who) => who.id === x.black);
    kit.tour.forgetUser(borrada.id);
    assert.equal((await until(rival, (m) => m.you.state === 'done')).you.half, 2);
    assert.equal(kit.tour.seats.has(`u${borrada.id}`), false);
    await got(profe, (m) => m.t === 'ct_state' && m.people?.some((p) => p.id === borrada.id && p.username === 'Jugador eliminado'));
    // se apaga el ajedrez a mitad de ronda: la ronda empezada termina y el torneo se guarda
    { const real = kit.services.control.isModeOn; kit.services.control.isModeOn = (mode) => (mode === 'chess' ? false : real(mode)); kit.tour.controlChanged(); }
    assert.equal(kit.hubTour(id).phase, 'round', 'la ronda empezada termina');
    await playRound(kit, id, { result: () => 'w' });
    await untilTour(kit, id, (t) => !t);
    await got(profe, (m) => m.t === 'ct_left' && m.reason === 'mode_off');
    assert.equal((await ok(profe, C2S.open, { id }).catch((err) => err)) instanceof Error, true, 'apagado, no se abre');
    assert.equal(kit.ctx.db.prepare('SELECT round, live FROM chess_tournaments WHERE id = ?').get(id).round, 1);
    audit(kit);
  } finally { await kit.close(); }
});

test('borrar la cuenta de quien lo lleva, con el torneo abierto: se cierra y paga', { timeout: 60_000 }, async () => {
  const kit = await startTourServer();
  try {
    const profe = await kit.teacher(), gente = await kit.people(4), { id, code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true, title: 'Mi torneo' });
    for (const who of gente) await ok(who, C2S.join, { code });
    await ok(profe, C2S.start); await untilTour(kit, id, (t) => t.phase === 'round');
    kit.tour.forgetUser(profe.id);
    assert.equal(kit.tour.rooms.size, 0); assert.deepEqual(kit.prizes.calls, [id]);
    assert.deepEqual(kit.ctx.db.prepare('SELECT title, state, live FROM chess_tournaments WHERE id = ?').get(id), { title: '', state: 'stopped', live: null });
    await got(gente[0], (m) => m.t === 'ct_left' && m.reason === 'deleted');
    assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});
