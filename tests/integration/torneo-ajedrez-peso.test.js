// Torneo de ajedrez · PESOS Y TOPES (docs/TORNEO-AJEDREZ.md §8.6), con 40 personas y 20 mesas: lo que pesa cada mensaje, lo que recibe la pizarra en una
// ronda con jugadas en todas las mesas, y que los cambios se juntan. La memoria y el procesador del servidor entero se miden al cerrar, con las mesas de verdad.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIMITS } from '../../shared/clasicos/ajedrez/torneo-online.js';
import { C2S, GAMES, audit, createAndOpen, ok, playDay, playRound, sleep, startTourServer, until, untilTour } from '../torneo-ajedrez-robot.js';

const bytes = (value) => Buffer.byteLength(JSON.stringify(value));

test('40 personas y 20 mesas: cada mensaje cabe en su tope, y la pizarra recibe poco', { timeout: 115_000 }, async () => {
  const kit = await startTourServer({ timings: { boardsMs: 50, stateMs: 15, lobbyStateMs: 300 } });
  try {
    const profe = await kit.teacher(), gente = await kit.people(40), pizarra = await kit.boardOf(profe);
    const { id, code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true, title: 'Torneo de primavera 3.ºB' });
    await ok(pizarra, C2S.board, { code });
    for (const who of gente) await ok(who, C2S.join, { code });
    await until(profe, (m) => m.tour.here === 40);
    // al entrar 40 a la vez no van 40 listas a 40 personas: los cambios se juntan
    const lobby = gente[0].ws.messages.filter((m) => m.t === 'ct_state').length;
    assert.ok(lobby <= 15, `en la sala de espera, ${lobby} mensajes a quien entró primero`);
    assert.equal(gente[0].ws.messages.filter((m) => m.t === 'ct_state' && m.people).length <= lobby, true);
    await ok(profe, C2S.start);
    const tour = await untilTour(kit, id, (t) => t.phase === 'round');
    assert.equal(tour.tables.length, 20);
    // una ronda con jugadas en todas las mesas: 2,5 jugadas por segundo, como en la medida de §8.6
    const from = pizarra.ws.messages.length, t0 = Date.now(), moves = GAMES.w.match(/.{4}/g);
    for (let i = 0; i < 30; i++) { kit.fake.move(tour.tables[i % 20].code, moves[Math.floor(i / 20)]); await sleep(8); }
    await sleep(120);
    const got = pizarra.ws.messages.slice(from), seconds = (Date.now() - t0) / 1000, boards = got.filter((m) => m.t === 'ct_boards');
    assert.ok(boards.length >= 2 && boards.length <= Math.ceil(seconds / 0.05) + 1, 'los tableros, como mucho cada 500 ms (aquí, 50)');
    assert.ok(boards.every((m) => m.tables.length <= 20) && boards.some((m) => m.tables.length > 1), 'todas las mesas que hayan cambiado, juntas');
    assert.equal(got.filter((m) => m.t === 'ct_state').length <= 2, true, 'una jugada no manda un ct_state');
    // lo primero que llega al empezar a mirar: las 20, enteras
    const all = await ok(pizarra, C2S.look, { n: [] });
    assert.equal(all.tables.length, 20); assert.ok(bytes(all) <= LIMITS.bytes.boards, `ct_boards con 20 mesas: ${bytes(all)}`);
    const five = await ok(gente[0], C2S.look, { n: [1, 2, 3, 4, 5] });
    assert.equal(five.tables.length, 5);
    await playRound(kit, id, { result: (x) => ['w', 'b', 'draw'][x.n % 3] });
    let k = 0;
    assert.equal(await playDay(kit, id, { result: () => ['w', 'b', 'w', 'draw'][k++ % 4] }), 'ceremony');
    await until(pizarra, (m) => m.tour.phase === 'ceremony');
    audit(kit);      // sizeProblem, mensaje a mensaje
    const sizes = { people: 0, state: 0, host: 0, boards: 0 };
    for (const who of kit.everyone) for (const m of who.ws.messages) {
      if (m.t === 'ct_boards') sizes.boards = Math.max(sizes.boards, bytes(m));
      if (m.t !== 'ct_state') continue;
      const { host, ...rest } = m;
      if (rest.people) sizes.people = Math.max(sizes.people, bytes(rest)); else sizes.state = Math.max(sizes.state, bytes(rest));
      if (host) sizes.host = Math.max(sizes.host, bytes(host));
    }
    console.log('# pesos, en bytes (y su tope):', JSON.stringify(sizes), JSON.stringify(LIMITS.bytes));
    for (const key of Object.keys(sizes)) assert.ok(sizes[key] > 0 && sizes[key] <= LIMITS.bytes[key], `${key}: ${sizes[key]} de ${LIMITS.bytes[key]}`);
    // todo lo de la pizarra, de principio a fin
    const total = pizarra.ws.messages.reduce((sum, m) => sum + bytes(m), 0);
    console.log(`# la pizarra ha recibido ${Math.round(total / 1024)} KB en todo el torneo (${pizarra.ws.messages.length} mensajes)`);
    assert.equal(kit.tour.stats().timers <= 10, true, `temporizadores vivos al acabar: ${kit.tour.stats().timers}`);
    assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});
