// Los emotes en las mesas de Clásicos (docs/EMOTES.md §8): cuándo hay calma en las cartas y en el ajedrez, y quién va por delante al final de cada ronda y de la partida.
// Lo que es igual en todas las salas está en emotes-salas.test.js; las demás familias, en emotes-momentos.test.js.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { C2S, TABLE_TIMES } from '../../shared/clasicos/online.js';
import { cardsCalm, chessCalm } from '../../server/realtime/tables-lib/calm.js';
import { give } from '../emotes-kit.js';
import { EXTRA, familiesOf, heard, judge, say } from '../emotes-salas-kit.js';
import { SLOW, last, nextMove, ok, startTableServer, until } from '../mesas-kit.js';

const { mesas } = await familiesOf(), { can, cannot, free, calm, ahead, moment } = judge(mesas);
const CALM = Object.freeze({ calma: true }), AHEAD = Object.freeze({ delante: true }), CALM_MS = TABLE_TIMES.calmMs;

/** Mesa de cartas, empezada por Ana. set(asiento, cartas, más): le toca, con esas cartas y un 7 rojo en la mesa, y nada pendiente. */
async function table(srv, config = { calc: false }, n = 3) {
  const people = await srv.players(n), code = await srv.play(people[0], people.slice(1), { game: 'cards', config, starter: 0 }), room = srv.room(code);
  for (const who of people) give(srv, who, ...EXTRA);
  const see = () => Promise.all(people.map((who) => until(who, (msg) => msg.seq === room.seq)));
  const set = (seat, hand, { others = {}, ...more } = {}) => {
    const { r } = room.engine.t.state, hands = r.hands.map((own, i) => (i === seat ? hand : others[i] ?? own));
    Object.assign(r, { hands, pile: ['r7.1'], color: 'red', turn: seat, phase: 'play', dir: 1, late: [], drawn: null, debt: null, ...more });
    Object.assign(room.engine.t.clock, { seat, kind: 'play' });
    room.hurt = {};
  };
  const move = async (seat, what) => { const reply = await ok(people[seat], C2S.act, { turnSeq: room.turnSeq, move: what }); await see(); return reply; };
  return { people, code, room, set, move, see, hurt: () => Object.keys(room.hurt).map(Number) };
}
/** A Ana le queda una carta, y la echa: gana, y detrás van Leo, con dos, y Eva, con tres. */
const anaWins = async ({ set, move }) => { set(0, ['r2.1'], { others: { 1: ['y1.1', 'y2.1'], 2: ['b1.1', 'b2.1', 'b3.1'] } }); await move(0, { type: 'play', card: 'r2.1' }); };

describe('Clásicos, las cartas', () => {
  let srv;
  before(async () => { srv = await startTableServer({ timings: SLOW }); });
  after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
  const later = async (ms, fn) => { try { srv.advanceTime(ms); await fn(); } finally { srv.resetClock(); } };

  it('le echan un +4: mientras decide si se lo cree y 4 segundos después, nadie se ríe de él; él, lo que quiera', async () => {
    const { people: [ana, leo, eva], set, move } = await table(srv);
    set(0, ['w+4.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    assert.deepEqual([ana, leo, eva].map(moment), [CALM, {}, CALM]);
    await later(15_000, () => calm(ana, eva));                                               // tarde lo que tarde en decidirse
    await free(leo);

    await move(1, { type: 'accept' });
    assert.ok(moment(ana).hasta - last(ana).now <= CALM_MS && moment(eva).hasta === moment(ana).hasta);
    assert.deepEqual(moment(leo), {});
    await calm(ana, eva); await free(leo);
    await can(leo, 'choca'); await can(ana, { em: 'choca', to: 'p2' });                      // y chocan
    await later(CALM_MS, () => free(ana, eva));
  });
  it('y puede quejarse mientras decide, aunque acabe de saltarle el turno a quien se lo echa', async () => {
    const { people: [ana, leo], set, move } = await table(srv, { calc: false }, 2);
    set(1, ['rskip.1', 'r1.1', 'g1.1', 'g2.1'], { others: { 0: ['w+4.1', 'g5.1', 'g6.1'] } });
    await move(1, { type: 'play', card: 'rskip.1' });                                        // entre dos, vuelve a jugar Leo
    await calm(leo); await can(ana, 'llanto');
    await move(1, { type: 'play', card: 'r1.1' });
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    await free(leo); await calm(ana);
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
      await later(animMs, () => calm(ana));
      await can(leo, 'llanto');
    } finally { srv.hub.setTimings(SLOW); }
  });

  it('un +2, un «salta», quien se olvida de avisar y un +4 que no cuela: en cada uno, menos quien lo sufre', async () => {
    const mesa = await table(srv), { people, set, move } = mesa;
    const hurt = async (seat) => {
      assert.deepEqual(mesa.hurt(), [seat]);
      for (const [i, who] of people.entries()) await (i === seat ? can(who, 'llanto') : cannot(who, 'llanto'));
    };
    set(0, ['r+2.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'r+2.1' });
    await hurt(1);
    set(0, ['rskip.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'rskip.1' });
    await hurt(1);
    set(0, ['rskip.1', 'g5.1', 'g6.1'], { others: { 2: ['r+2.1', 'b1.1', 'b2.1'] } });         // dos seguidas: salta a Leo y a Ana le cae un +2. Manda lo último
    await move(0, { type: 'play', card: 'rskip.1' });
    await move(2, { type: 'play', card: 'r+2.1' });
    await hurt(0);
    set(1, ['r1.1', 'y5.1']);                                                                // se queda con una y no avisa
    await move(1, { type: 'play', card: 'r1.1' });
    const [{ key }] = (await until(people[2], (msg) => msg.windows.length > 0)).windows;
    await later(1300, async () => {                                                          // lo primero es solo para quien se ha olvidado
      assert.equal((await ok(people[2], C2S.act, { move: { type: 'catch', window: key } })).ok, true);
      await hurt(1);
    });
    set(0, ['w+4.1', 'r5.1', 'g6.1']);                                                       // un farol: tenía una roja
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    await move(1, { type: 'doubt' });
    await hurt(0);
  });

  it('con los +2 que se acumulan: mientras le toca pagarlos, y 4 segundos después', async () => {
    const mesa = await table(srv, { calc: false, stack: true }), { people: [ana, leo, eva], room, set, move } = mesa;
    set(0, ['r+2.1', 'g5.1', 'g6.1'], { others: { 1: ['g+2.1', 'g1.1', 'g2.1'], 2: ['b1.1', 'b2.1', 'b3.1'] } });
    await move(0, { type: 'play', card: 'r+2.1' });
    assert.equal(room.engine.t.state.r.debt.n, 2);
    await later(CALM_MS * 2, () => calm(ana, eva));
    await free(leo);
    await move(1, { type: 'play', card: 'g+2.1' });
    await calm(ana, leo); await free(eva);
    await move(2, { type: 'draw' });                                                         // los cuatro, para Eva
    assert.deepEqual([room.engine.t.state.r.hands[2].length, mesa.hurt()], [7, [2]]);
    await calm(ana, leo);
    await later(CALM_MS, () => free(ana, leo));
  });

  it('con el 7 y el 0 que cambian manos: da rabia acabar con más cartas de las que se tenían', async () => {
    const mesa = await table(srv, { calc: false, sevenZero: true }), { people: [ana, leo, eva], room, set, move } = mesa, SIX = ['g1.1', 'g2.1', 'g3.1', 'g4.1', 'g5.1', 'g6.1'];
    const result = () => [room.engine.t.state.r.hands.map((hand) => hand.length), mesa.hurt()];
    set(0, ['r7.2', ...SIX], { others: { 1: ['y1.1'], 2: ['b1.1', 'b2.1'] }, pile: ['r3.1'] });
    await move(0, { type: 'play', card: 'r7.2', swapWith: 1 });
    assert.deepEqual(result(), [[1, 6, 2], [1]]);
    await calm(ana, eva); await free(leo);
    set(0, ['r0.1', ...SIX], { others: { 1: ['y1.1'], 2: ['b1.1', 'b2.1'] }, pile: ['r3.1'] });
    await move(0, { type: 'play', card: 'r0.1' });                                           // giran todas: 6, 1 y 2 pasan a ser 2, 6 y 1
    assert.deepEqual(result(), [[2, 6, 1], [1]]);
    set(0, ['r7.2', 'g1.1'], { others: { 1: SIX }, pile: ['r3.1'] });                        // y quien cambia, si sale perdiendo
    await move(0, { type: 'play', card: 'r7.2', swapWith: 1 });
    assert.deepEqual(result(), [[6, 1, 1], [0]]);
  });

  it('robar en su turno, echar una carta cualquiera o cambiar el sentido no dan calma', async () => {
    const { people: [ana, leo, eva], set, move } = await table(srv);
    set(0, ['g5.1', 'g6.1', 'g8.1']);
    await move(0, { type: 'draw' });
    await free(eva);
    set(0, ['r5.1', 'g6.1', 'g8.1']);
    await move(0, { type: 'play', card: 'r5.1' });
    set(1, ['rturn.1', 'g1.1', 'g2.1']);
    await move(1, { type: 'play', card: 'rturn.1' });
    await free(ana, leo);
  });

  it('con cálculo: mientras alguien calcula y, si falla, 4 segundos después, los demás no se ríen; si acierta, ya no hay calma', async () => {
    const { people, room, move } = await table(srv, { calc: true });
    /** Juegan hasta que a alguien le toca una operación, y la contesta. */
    async function operation(right) {
      for (let i = 0; i < 120 && room.engine.t.clock.kind !== 'solve'; i += 1) { const { seat } = room.engine.t.clock; await move(seat, nextMove(room.engine.t.state, seat, Math.random, { right: 1 })); }
      const { r: { solving }, ops, askN } = room.engine.t.state, solver = people[solving.seat], others = people.filter((who) => who !== solver);
      room.hurt = {};
      await calm(...others); await free(solver);
      await move(solving.seat, { type: 'answer', n: askN, value: right ? ops[solving.card].result : 99_999 });
      return { solver, others };
    }
    const { solver, others } = await operation(false);
    await calm(...others); await free(solver);
    await operation(true);
    await free(...people);
  });

  it('entre ronda y ronda es como al terminar, con quien ha ganado esa; en la siguiente ya no cuenta', async () => {
    const mesa = await table(srv, { calc: false, match: 'three' }), { people: [ana, leo, eva], room, see } = mesa;
    await anaWins(mesa);
    assert.deepEqual([room.engine.t.clock.kind, ...[ana, leo, eva].map(moment)], ['between', AHEAD, AHEAD, {}]);
    await ahead(ana, leo); await free(eva);
    await later(60_000, async () => {
      srv.hub.run(room, () => room.engine.tick());
      await see();
      assert.deepEqual([room.engine.t.state.r.phase === 'end', moment(ana).delante], [false, undefined]);
      room.hurt = {};                                                                        // la primera carta puede saltarse a alguien, y entonces hay calma
      await free(ana);
    });
  });

  it('al terminar: quien tenga a alguien por debajo no se ríe, pero lo celebra lo que quiera; quien va detrás de todos, todo. En la revancha ya no cuenta', async () => {
    const mesa = await table(srv), { people: [ana, leo, eva], room } = mesa;
    await anaWins(mesa);
    assert.deepEqual([room.phase, room.engine.over().winners, ...[ana, leo, eva].map(moment)], ['finished', [0], AHEAD, AHEAD, {}]);
    await ahead(ana, leo); await free(eva);
    srv.hub.startWith(room, [...room.members.values()], 0);
    await can(ana, 'risa');
  });

  it('las reglas de cada juego: los puestos, y a quién le da rabia', () => {
    const end = ({ r = {}, scores = [30, 10, 90], match = 'one', result = null } = {}) => cardsCalm.places({ r: { phase: 'end', winners: [0], hands: [[], [1, 2], [1, 2, 3]], ...r }, match: { scores }, config: { match }, result });
    assert.deepEqual([end(), end({ match: 'three' }), end({ match: 'three', result: { winners: [2] } }), end({ r: { winners: [] } }), end({ r: { phase: 'play' } })], [[-10_000, 2, 3], [-10_000, 2, 3], [-30, -10, -10_000], [], null]);
    const state = { r: { hands: [[], [], []] } }, hurt = (...events) => cardsCalm.hurt(events.map(([t, more]) => ({ t, ...more })), state, state);
    assert.deepEqual(hurt(['deal', {}], ['draw', { seat: 0, why: '+2' }], ['skipped', { seat: 0 }]), [0, 0]);
    assert.deepEqual(hurt(['play', { seat: 0 }], ['doubt', { seat: 1, by: 0 }]), [1]);
    assert.deepEqual(hurt(['play', { seat: 2 }], ['draw', { seat: 0, why: 'turn' }], ['turn', { seat: 1 }], ['solved', { seat: 1, ok: true }]), []);
    const debt = (turn, n) => ({ r: { hands: [[], [], []], turn, debt: { sign: '+2', n } } }), owed = (was, now) => cardsCalm.hurt([], was, now);
    assert.deepEqual([owed(state, debt(1, 2)), owed(debt(1, 2), debt(2, 4)), owed(debt(1, 2), debt(2, 2)), owed(debt(1, 2), debt(1, 2)), owed(debt(1, 2), state)], [[1], [2], [2], [], []]);
    assert.deepEqual([{ seat: 0, take: 'p' }, { seat: 1, check: true }, { seat: 1 }].map((move) => chessCalm.hurt([{ t: 'move', ...move }])), [[1], [0], []]);
  });
});

describe('Clásicos, el ajedrez', () => {
  let srv;
  before(async () => { srv = await startTableServer({ timings: SLOW }); });
  after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });
  async function board() {
    const people = await srv.players(2), code = await srv.play(people[0], [people[1]], { game: 'chess', starter: 0 }), room = srv.room(code);
    for (const who of people) give(srv, who, ...EXTRA);
    const go = async (...moves) => { for (const [from, to] of moves) { await ok(people[room.engine.t.clock.seat], C2S.act, { turnSeq: room.turnSeq, move: { type: 'move', from, to } }); for (const who of people) await until(who, (msg) => msg.seq === room.seq); } };
    return { people, code, room, go };
  }

  it('que te coman una pieza o te den jaque también da rabia; quien mira no manda, pero lo ve', async () => {
    const { people: [ana, leo], code, go } = await board(), [eva] = await srv.players(1);
    await ok(eva, C2S.watch, { code });
    assert.equal((await say(mesas, eva, { em: 'hola' })).code, 'not_now');
    assert.equal(last(eva).you.moment, undefined);
    await go(['e2', 'e4'], ['d7', 'd5']);
    await can(leo, 'jaque', 'hola');
    assert.equal((await heard(mesas, eva)).length, 2);
    await go(['e4', 'd5']);                                                                  // Ana le come un peón
    await calm(ana); await free(leo);
    try {
      srv.advanceTime(CALM_MS);
      await free(ana);
      await go(['a7', 'a6'], ['f1', 'b5']);                                                  // jaque
      await calm(ana); await can(leo, 'jaque');
    } finally { srv.resetClock(); }
  });
  it('mate: quien gana no se ríe, pero lo celebra lo que quiera; quien pierde, todo', async () => {
    const { people: [ana, leo], room, go } = await board();
    await go(['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']);
    assert.deepEqual([room.phase, room.engine.over().winners], ['finished', [1]]);
    try {
      srv.advanceTime(CALM_MS);
      assert.deepEqual([moment(ana), moment(leo).delante], [{}, true]);
      await ahead(leo); await free(ana);
    } finally { srv.resetClock(); }
  });
});

describe('Clásicos, si el juego se actualiza', () => {
  it('la calma y cómo ha quedado cada cual siguen apuntados', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'tg-emotes-')), servers = [], start = async () => { const srv = await startTableServer({ timings: SLOW, config: { DATA_DIR: dir } }); servers.push(srv); return srv; };
    t.after(async () => { for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); });
    let srv = await start();
    const { people, code, room, set, move } = await table(srv);
    const reboot = async () => { await srv.stop(); srv = await start(); for (const who of people) await srv.connect(who); for (const who of people) await until(who, (msg) => msg.code === code && msg.phase !== 'paused'); };
    set(0, ['w+4.1', 'g5.1', 'g6.1']);
    await move(0, { type: 'play', card: 'w+4.1', color: 'blue' });
    await move(1, { type: 'accept' });
    await reboot();
    const again = srv.room(code), { r } = again.engine.t.state;
    assert.deepEqual([Object.keys(again.hurt), again.hurt], [['1'], room.hurt]);
    again.hurt = {};
    Object.assign(r, { hands: [['r2.1'], ['y1.1'], ['b1.1', 'b2.1']], pile: ['r7.1'], color: 'red', turn: 0, phase: 'play', late: [], drawn: null, debt: null });
    Object.assign(again.engine.t.clock, { seat: 0, kind: 'play' });
    await ok(people[0], C2S.act, { turnSeq: again.turnSeq, move: { type: 'play', card: 'r2.1' } });
    await reboot();
    assert.deepEqual(people.map(moment), [AHEAD, AHEAD, {}]);
    assert.deepEqual(srv.warnings, []);
  });
});
