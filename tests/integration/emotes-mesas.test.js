// Los emotes en las mesas de Clásicos (docs/EMOTES.md §8): cuándo solo valen los ánimos, quién no puede reírse hasta que la otra persona vuelva a jugar, y el final de cada ronda y de la
// partida. Lo que es igual en todas las salas está en emotes-salas.test.js; las demás familias, en emotes-momentos.test.js.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { C2S, TABLE_TIMES } from '../../shared/clasicos/online.js';
import { cardsCalm, chessCalm, newCalm } from '../../server/realtime/tables-lib/calm.js';
import { give } from '../emotes-kit.js';
import { EXTRA, MINE, familiesOf, heard, judge, say } from '../emotes-salas-kit.js';
import { SLOW, last, nextMove, ok, startTableServer, until } from '../mesas-kit.js';

const { mesas } = await familiesOf(), { can, cannot, quiet, moment } = judge(mesas);
const ALL = [...EXTRA, 'jaque'], CALM_MS = TABLE_TIMES.calmMs;

/** Mesa de cartas, empezada por Ana. set(asiento, cartas, más): le toca, con esas cartas y un 7 rojo en la mesa, y nada pendiente. */
async function table(srv, config = { calc: false }, n = 3) {
  const people = await srv.players(n), code = await srv.play(people[0], people.slice(1), { game: 'cards', config, starter: 0 }), room = srv.room(code);
  for (const who of people) give(srv, who, ...ALL);
  const see = () => Promise.all(people.map((who) => until(who, (msg) => msg.seq === room.seq)));
  const set = (seat, hand, { others = {}, ...more } = {}) => {
    const { r } = room.engine.t.state, hands = r.hands.map((own, i) => (i === seat ? hand : others[i] ?? own));
    Object.assign(r, { hands, pile: ['r7.1'], color: 'red', turn: seat, phase: 'play', dir: 1, late: [], drawn: null, debt: null, ...more });
    Object.assign(room.engine.t.clock, { seat, kind: 'play' });
    room.calm = newCalm();
  };
  const move = async (seat, what) => { const reply = await ok(people[seat], C2S.act, { turnSeq: room.turnSeq, move: what }); await see(); return reply; };
  return { people, code, room, set, move, see };
}
/** Le toca, echa una cualquiera y listo: ya ha vuelto a jugar. */
const plays = async ({ room, move }, seat) => { Object.assign(room.engine.t.state.r, { hands: room.engine.t.state.r.hands.with(seat, ['r1.1', 'g1.1', 'g2.1']), pile: ['r7.1'], color: 'red', turn: seat, phase: 'play', late: [], drawn: null, debt: null }); Object.assign(room.engine.t.clock, { seat, kind: 'play' }); await move(seat, { type: 'play', card: 'r1.1' }); };

describe('Clásicos, las cartas: que nadie se burle', () => {
  let srv;
  before(async () => { srv = await startTableServer({ timings: SLOW }); });
  after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
  const later = async (ms, fn) => { try { srv.advanceTime(ms); await fn(); } finally { srv.resetClock(); } };

  it('le echan un +4: mientras decide si se lo cree y 4 segundos después, los demás solo animan; quien se lo ha echado no se ríe hasta que vuelva a jugar', async () => {
    const mesa = await table(srv), { people: [ana, leo, eva], set, move } = mesa;
    set(0, ['w+4.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    assert.deepEqual([moment(ana), moment(leo), moment(eva)], [{ fase: 'partida', calma: true, culpa: true }, { fase: 'partida' }, { fase: 'partida', calma: true }]);
    await later(15_000, () => quiet(ana, eva));                                              // tarde lo que tarde en decidirse
    await can(leo, ...MINE, 'hola');

    await move(1, { type: 'accept' });
    assert.ok(moment(ana).hasta - last(ana).now <= CALM_MS && moment(eva).hasta === moment(ana).hasta);
    assert.deepEqual([moment(ana).culpa, moment(eva).culpa, moment(leo)], [true, undefined, { fase: 'partida' }]);
    await quiet(ana, eva);
    await can(leo, 'mascuatro', 'choca', 'fiesta', mesas.old('phrase', 0));
    await cannot(ana, { em: 'choca', to: 'p2' });                                            // la mano levantada de Leo también espera, y luego sigue ahí
    await cannot(leo, 'sueno');
    await later(CALM_MS, async () => {
      await can(ana, { em: 'choca', to: 'p2' }, 'hola', 'encanta', mesas.old('phrase', 0));
      await cannot(ana, ...MINE, 'uf', 'fiesta', 'aplauso', 'baile');
      await can(eva, 'risa', 'fiesta', 'aplauso', 'hola');
      await plays(mesa, 2);                                                                  // juega Eva: Leo sigue sin poder
      await cannot(ana, 'risa');
      await plays(mesa, 1);
      assert.deepEqual(moment(ana), { fase: 'partida' });
      await can(ana, 'risa', 'fiesta');
    });
  });
  it('y puede quejarse mientras decide, aunque acabe de saltarle el turno a quien se lo echa', async () => {
    const { people: [ana, leo], set, move } = await table(srv, { calc: false }, 2);
    set(1, ['rskip.1', 'r1.1', 'g1.1', 'g2.1'], { others: { 0: ['w+4.1', 'g5.1', 'g6.1'] } });
    await move(1, { type: 'play', card: 'rskip.1' });                                        // entre dos, vuelve a jugar Leo
    await quiet(leo); await can(ana, 'llanto');
    await move(1, { type: 'play', card: 'r1.1' });
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    await can(leo, ...MINE, 'hola'); await quiet(ana);
  });

  it('si duda y falla, la calma empieza a contar cuando se acaba de ver', async () => {
    srv.hub.setTimings({ animScale: 1 });
    try {
      const { people: [ana, leo], set, move } = await table(srv);
      set(0, ['w+4.1', 'g5.1', 'g6.1']);                                                     // sin rojas: se podía echar, y dudar cuesta 6
      await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
      await move(1, { type: 'doubt' });
      const { now, animMs, you: { moment: at } } = last(ana);
      assert.ok(animMs > 3000 && at.hasta >= now + animMs + CALM_MS - 100, JSON.stringify({ now, animMs, at }));
      await later(animMs, () => quiet(ana));
      await can(leo, 'llanto');
    } finally { srv.hub.setTimings(SLOW); }
  });

  it('un +2, un «salta», quien se olvida de avisar y un +4 que no cuela: en cada uno, menos quien lo sufre', async () => {
    const { people, set, move, room } = await table(srv);
    const hurt = async (seat, by) => {
      assert.deepEqual([Object.keys(room.calm.hurt), room.calm.blame], [[String(seat)], { [seat]: [by] }]);
      for (const [i, who] of people.entries()) await (i === seat ? can(who, 'llanto') : cannot(who, 'llanto', 'hola'));
    };
    set(0, ['r+2.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'r+2.1' });
    await hurt(1, 0);
    set(0, ['rskip.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'rskip.1' });
    await hurt(1, 0);
    set(0, ['rskip.1', 'g5.1', 'g6.1'], { others: { 2: ['r+2.1', 'b1.1', 'b2.1'] } });         // dos seguidas: salta a Leo y a Ana le cae un +2. Manda lo último, y Leo no se ríe de ella
    await move(0, { type: 'play', card: 'rskip.1' });
    await move(2, { type: 'play', card: 'r+2.1' });
    assert.deepEqual([Object.keys(room.calm.hurt), room.calm.blame], [['0'], { 1: [0], 0: [2] }]);
    await quiet(people[1], people[2]);
    await can(people[0], 'hola', 'encanta');                                                 // y sin reírse, que le acaba de saltar el turno a Leo
    set(1, ['r1.1', 'y5.1']);                                                                // se queda con una y no avisa
    await move(1, { type: 'play', card: 'r1.1' });
    const [{ key }] = (await until(people[2], (msg) => msg.windows.length > 0)).windows;
    await later(1300, async () => {                                                          // lo primero es solo para quien se ha olvidado
      assert.equal((await ok(people[2], C2S.act, { move: { type: 'catch', window: key } })).ok, true);
      await hurt(1, 2);
    });
    set(0, ['w+4.1', 'r5.1', 'g6.1']);                                                       // un farol: tenía una roja
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    await move(1, { type: 'doubt' });
    await hurt(0, 1);
  });

  it('con los +2 que se acumulan: mientras le toca pagarlos, los demás solo animan; la culpa es de quien ha echado el último', async () => {
    const { people: [ana, leo, eva], room, set, move } = await table(srv, { calc: false, stack: true });
    set(0, ['r+2.1', 'g5.1', 'g6.1'], { others: { 1: ['g+2.1', 'g1.1', 'g2.1'], 2: ['b1.1', 'b2.1', 'b3.1'] } });
    await move(0, { type: 'play', card: 'r+2.1' });
    assert.equal(room.engine.t.state.r.debt.n, 2);
    await later(CALM_MS * 2, () => quiet(ana, eva));
    await can(leo, 'risa', 'hola');
    await move(1, { type: 'play', card: 'g+2.1' });
    await quiet(ana, leo);
    await can(eva, 'llanto');
    await move(2, { type: 'draw' });                                                         // los cuatro, para Eva
    assert.deepEqual([room.engine.t.state.r.hands[2].length, room.calm.blame], [7, { 2: [1] }]);
    await quiet(ana, leo);
    await later(CALM_MS, async () => { await can(ana, 'risa'); await can(leo, 'hola'); await cannot(leo, 'risa'); });
  });

  it('con el 7 y el 0 que cambian manos: da rabia acabar con más cartas de las que se tenían', async () => {
    const { people, room, set, move } = await table(srv, { calc: false, sevenZero: true }), [ana, leo, eva] = people, SIX = ['g1.1', 'g2.1', 'g3.1', 'g4.1', 'g5.1', 'g6.1'];
    set(0, ['r7.2', ...SIX], { others: { 1: ['y1.1'], 2: ['b1.1', 'b2.1'] }, pile: ['r3.1'] });
    await move(0, { type: 'play', card: 'r7.2', swapWith: 1 });
    assert.deepEqual([room.engine.t.state.r.hands.map((hand) => hand.length), room.calm.blame], [[1, 6, 2], { 1: [0] }]);
    await quiet(ana, eva);
    await can(leo, ...MINE);
    set(0, ['r0.1', ...SIX], { others: { 1: ['y1.1'], 2: ['b1.1', 'b2.1'] }, pile: ['r3.1'] });
    await move(0, { type: 'play', card: 'r0.1' });                                           // giran todas: 6, 1 y 2 pasan a ser 2, 6 y 1
    assert.deepEqual([room.engine.t.state.r.hands.map((hand) => hand.length), room.calm.blame], [[2, 6, 1], { 1: [0] }]);
    await quiet(ana, eva);
    set(0, ['r7.2', 'g1.1'], { others: { 1: SIX }, pile: ['r3.1'] });                        // y a quien sale ganando con el cambio, no
    await move(0, { type: 'play', card: 'r7.2', swapWith: 1 });
    assert.deepEqual([Object.keys(room.calm.hurt), room.calm.blame], [['0'], {}]);
    await can(ana, 'uf');
  });

  it('robar en su turno, echar una carta cualquiera o cambiar el sentido no dan calma', async () => {
    const { people: [ana, leo, eva], set, move } = await table(srv);
    set(0, ['g5.1', 'g6.1', 'g8.1']);
    await move(0, { type: 'draw' });
    await can(eva, 'risa', 'hola');
    set(0, ['r5.1', 'g6.1', 'g8.1']);
    await move(0, { type: 'play', card: 'r5.1' });
    set(1, ['rturn.1', 'g1.1', 'g2.1']);
    await move(1, { type: 'play', card: 'rturn.1' });
    await can(ana, 'risa'); await can(leo, 'risa', 'hola');
  });

  it('con cálculo: mientras alguien calcula, nadie, tampoco quien calcula; si falla, todos menos quien ha fallado; si acierta, ya no hay', async () => {
    const { people, room, move } = await table(srv, { calc: true });
    /** Juegan hasta que a alguien le toca una operación, y la contesta. */
    async function operation(right) {
      for (let i = 0; i < 120 && room.engine.t.clock.kind !== 'solve'; i += 1) { const { seat } = room.engine.t.clock; await move(seat, nextMove(room.engine.t.state, seat, Math.random, { right: 1 })); }
      const { r: { solving }, ops, askN } = room.engine.t.state;
      room.calm = newCalm();
      await quiet(...people);
      await move(solving.seat, { type: 'answer', n: askN, value: right ? ops[solving.card].result : 99_999 });
      return { solver: people[solving.seat], others: people.filter((_, i) => i !== solving.seat) };
    }
    const { solver, others } = await operation(false);
    await can(solver, 'uf', 'hola');
    await quiet(...others);
    await operation(true);
    for (const who of people) await can(who, 'uf', 'aplauso');
  });

  it('entre ronda y ronda es como al terminar, con quien ha ganado esa; en la siguiente ya no cuenta', async () => {
    const { people: [ana, leo, eva], room, set, move, see } = await table(srv, { calc: false, match: 'three' });
    set(0, ['r2.1'], { others: { 1: ['y1.1', 'y2.1'], 2: ['b1.1', 'b2.1', 'b3.1'] } });
    await move(0, { type: 'play', card: 'r2.1' });
    assert.deepEqual([room.engine.t.clock.kind, moment(ana), moment(leo), moment(eva)], ['between', ...[true, true, false].map((delante) => ({ fase: 'final', ...(delante && { delante }), fiestas: 1 }))]);
    await cannot(ana, ...MINE, 'sueno');
    await can(ana, 'hola', 'fiesta');
    await cannot(ana, 'fiesta', 'aplauso', 'baile');
    await can(eva, ...MINE, 'sueno', 'fiesta');
    await later(60_000, async () => {
      srv.hub.run(room, () => room.engine.tick());
      await see();
      const { calma, hasta, ...rest } = moment(eva);                                         // la primera carta puede saltarse a alguien, y entonces hay calma
      assert.deepEqual([room.engine.t.state.r.phase === 'end', rest], [false, { fase: 'partida' }]);
      room.calm = newCalm();
      await can(ana, 'risa', 'fiesta', 'fiesta');
    });
  });

  it('al terminar: quien tenga a alguien por debajo no presume, y quien va detrás de todos, lo que quiera; una fiesta cada cual, y en la revancha otra', async () => {
    const { people: [ana, leo, eva], set, move, room } = await table(srv);
    const finish = async () => { set(0, ['r2.1'], { others: { 1: ['y1.1', 'y2.1'], 2: ['b1.1', 'b2.1', 'b3.1'] } }); await move(0, { type: 'play', card: 'r2.1' }); assert.deepEqual([room.phase, room.engine.over().winners], ['finished', [0]]); };
    await finish();
    await cannot(ana, ...MINE, 'sueno'); await cannot(leo, ...MINE, 'sueno');
    await can(ana, 'hola', 'animo', 'aplauso');
    await cannot(ana, 'fiesta', 'hula');
    await can(eva, ...MINE, 'fiesta', 'sueno', 'aplauso');
    await can(leo, 'fiesta');
    const { gameId } = room;
    srv.hub.startWith(room, [...room.members.values()], 0);
    assert.notEqual(room.gameId, gameId);
    await finish();
    await can(ana, 'fiesta');
    await cannot(ana, 'fiesta');
  });

  it('las reglas de cada juego: puestos y sucesos', () => {
    const end = ({ r = {}, scores = [30, 10, 90], match = 'one', result = null } = {}) => cardsCalm.places({ r: { phase: 'end', winners: [0], hands: [[], [1, 2], [1, 2, 3]], ...r }, match: { scores }, config: { match }, result });
    assert.deepEqual([end(), end({ match: 'three' }), end({ match: 'three', result: { winners: [2] } }), end({ r: { winners: [] } }), end({ r: { phase: 'play' } })], [[-10_000, 2, 3], [-10_000, 2, 3], [-30, -10, -10_000], [], null]);
    // Quién echó la última carta se recuerda de una vez para otra; la primera, la que se destapa, no es de nadie.
    const state = { r: { hands: [[], [], []] } }, hurt = (events, was = null) => cardsCalm.hurt(events.map(([t, more]) => ({ t, ...more })), state, state, was);
    assert.deepEqual(hurt([['deal', {}], ['draw', { seat: 0, why: '+2' }], ['skipped', { seat: 0 }]], 2), { found: [[0, null], [0, null]], last: null });
    assert.deepEqual(hurt([['draw', { seat: 1, why: '+4' }], ['skipped', { seat: 1 }]], 0), { found: [[1, 0], [1, 0]], last: 0 });
    assert.deepEqual(hurt([['play', { seat: 0 }], ['doubt', { seat: 1, by: 0 }]]), { found: [[1, 0]], last: 0 });
    const debt = (turn, n) => ({ r: { hands: [[], [], []], turn, debt: { sign: '+2', n } } }), owed = (was, now) => cardsCalm.hurt([], was, now, 0).found;
    assert.deepEqual([owed(state, debt(1, 2)), owed(debt(1, 2), debt(2, 4)), owed(debt(1, 2), debt(2, 2)), owed(debt(1, 2), debt(1, 2)), owed(debt(1, 2), state)], [[[1, 0]], [[2, 0]], [[2, 0]], [], []]);
    assert.deepEqual(hurt([['play', { seat: 2 }], ['draw', { seat: 0, why: 'turn' }], ['turn', { seat: 1 }], ['solved', { seat: 1, ok: true }]], 0), { found: [], last: 2 });
    assert.deepEqual([chessCalm.hurt([{ t: 'move', seat: 0, take: 'p' }]).found, chessCalm.hurt([{ t: 'move', seat: 1, check: true }]).found, chessCalm.hurt([{ t: 'move', seat: 1 }]).found], [[[1, 0]], [[0, 1]], []]);
  });
});

describe('Clásicos, el ajedrez', () => {
  let srv;
  before(async () => { srv = await startTableServer({ timings: SLOW }); });
  after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
  async function board() {
    const people = await srv.players(2), code = await srv.play(people[0], [people[1]], { game: 'chess', starter: 0 }), room = srv.room(code);
    for (const who of people) give(srv, who, ...ALL);
    const go = async (...moves) => { for (const [from, to] of moves) { await ok(people[room.engine.t.clock.seat], C2S.act, { turnSeq: room.turnSeq, move: { type: 'move', from, to } }); for (const who of people) await until(who, (msg) => msg.seq === room.seq); } };
    return { people, code, room, go };
  }

  it('que te coman una pieza o te den jaque también da rabia; quien mira no manda, pero lo ve', async () => {
    const { people: [ana, leo], code, go } = await board(), [eva] = await srv.players(1);
    await ok(eva, C2S.watch, { code });
    assert.equal((await say(mesas, eva, { em: 'hola' })).code, 'not_now');
    assert.equal(last(eva).you.moment, undefined);
    await go(['e2', 'e4'], ['d7', 'd5']);
    await can(leo, ...MINE, 'jaque', 'hola', 'fiesta');
    assert.equal((await heard(mesas, eva)).length, 6);
    await go(['e4', 'd5']);                                                                  // Ana le come un peón
    await quiet(ana);
    await can(leo, 'llanto', 'jaque');
    try {
      srv.advanceTime(CALM_MS);
      await can(ana, 'hola'); await cannot(ana, 'risa', 'jaque', 'fiesta', 'aplauso');       // hasta que Leo vuelva a mover
      await go(['a7', 'a6']);
      await can(ana, 'risa', 'aplauso');
      await go(['f1', 'b5']);                                                                // jaque
      await quiet(ana);
      await can(leo, 'jaque');
    } finally { srv.resetClock(); }
  });
  it('mate: quien gana no presume, y quien pierde dice lo que quiera', async () => {
    const { people: [ana, leo], room, go } = await board();
    await go(['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']);
    assert.deepEqual([room.phase, room.engine.over().winners], ['finished', [1]]);
    try {
      srv.advanceTime(CALM_MS);
      assert.deepEqual([moment(ana), moment(leo).delante], [{ fase: 'final', fiestas: 1 }, true]);
      await cannot(leo, ...MINE, 'jaque', 'sueno'); await can(leo, 'hola', 'fiesta'); await cannot(leo, 'baile');
      await can(ana, ...MINE, 'jaque', 'sueno');
    } finally { srv.resetClock(); }
  });
});

describe('Clásicos, si el juego se actualiza', () => {
  it('quien le ha echado un +4 a alguien sigue sin poder reírse, y lo del final sigue apuntado', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'tg-emotes-')), servers = [], start = async () => { const srv = await startTableServer({ timings: SLOW, config: { DATA_DIR: dir } }); servers.push(srv); return srv; };
    t.after(async () => { for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); });
    let srv = await start();
    const mesa = await table(srv), { people, code, set, move } = mesa;
    const reboot = async () => { await srv.stop(); srv = await start(); for (const who of people) await srv.connect(who); for (const who of people) await until(who, (msg) => msg.code === code && msg.phase !== 'paused'); };
    set(0, ['w+4.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    await move(1, { type: 'accept' });
    await reboot();
    assert.deepEqual([srv.room(code).calm.blame, moment(people[0]).culpa, moment(people[1])], [{ 1: [0] }, true, { fase: 'partida' }]);
    srv.advanceTime(CALM_MS);
    await cannot(people[0], 'risa');
    srv.resetClock();
    srv.room(code).calm = newCalm();
    const { r } = srv.room(code).engine.t.state;
    Object.assign(r, { hands: [['r2.1'], ['y1.1'], ['b1.1', 'b2.1']], pile: ['r7.1'], color: 'red', turn: 0, phase: 'play', late: [], drawn: null, debt: null });
    Object.assign(srv.room(code).engine.t.clock, { seat: 0, kind: 'play' });
    await ok(people[0], C2S.act, { turnSeq: srv.room(code).turnSeq, move: { type: 'play', card: 'r2.1' } });
    await can(people[0], 'fiesta');
    await reboot();
    assert.deepEqual(people.map(moment), [{ fase: 'final', delante: true, fiestas: 0 }, { fase: 'final', delante: true, fiestas: 1 }, { fase: 'final', fiestas: 1 }]);
    assert.deepEqual(srv.warnings, []);
  });
});
