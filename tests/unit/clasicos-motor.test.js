// Clásicos · el motor de una mesa (server/realtime/tables-lib/engine.js) con un reloj inventado: docs/CLASICOS.md §5.2 a §5.5 y §6.6.
// Con La Última Carta y con el juego de prueba (tests/fixtures/juego-raya.js), que tiene lo que pide el ajedrez.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as R from '../../shared/clasicos/cartas.js';
import { LIMITS, TABLE_TIMES } from '../../shared/clasicos/online.js';
import { BrokenTable } from '../../server/realtime/tables-lib/engine.js';
import { TABLE_TIMINGS, mergeTimings } from '../../server/realtime/tables-lib/timings.js';
import { broken } from '../fixtures/juego-raya.js';
import { cards, mesa, nextMove, raya } from '../mesas-kit.js';

const NORMAL = { calc: false, pace: 'normal' };
/** Una mesa con el asiento 0 a punto de quedarse con una carta y 20 s por delante. */
function nearly(n = 3, hands = {}) {
  const m = mesa(cards, n, { config: NORMAL });
  m.add(3500);
  Object.assign(m.state().r, { hands: [['r1.1', 'g5.1'], ['r3.1', 'b4.1', 'b6.1'], ['y3.1', 'y4.1', 'y6.1']].slice(0, n).map((hand, i) => hands[i] ?? hand), pile: ['r7.1'], color: 'red', dir: 1, turn: 0, phase: 'play', late: [], drawn: null, debt: null });
  Object.assign(m.e.t.clock, { seat: 0, kind: 'play', ms: 20_000, endsAt: m.now() + 20_000 });
  return m;
}
const play = (m, seat, card, color) => m.e.act(seat, { type: 'play', card, color }, m.count.turnSeq);
const late = (m, seat = 0) => m.e.view(null).windows.find((w) => w.key.startsWith('late:') && w.seat === seat)?.key;
const grab = (m, by, key = late(m)) => m.e.act(by, { type: 'catch', window: key });
const size = (m, seat) => m.state().r.hands[seat].length;
const put = (m, seat, at) => m.e.act(seat, { type: 'put', at }, m.count.turnSeq);

describe('la carrera de «¡Última!» y «¡Te pillé!»', () => {
  it('avisa dentro de la cortesía, aunque la pillada llegara antes', () => {
    const m = nearly();
    play(m, 0, 'r1.1');
    const key = late(m);
    assert.deepEqual(grab(m, 1), { ok: true, queued: true });
    m.add(300);
    assert.equal(m.e.act(0, { type: 'call' }).ok, true);
    m.add(3000);
    assert.equal(size(m, 0), 1);
    assert.deepEqual(grab(m, 2, key), { ok: false, why: 'late' });
  });
  it('la cortesía dura 1,2 s desde que la carta cae', () => {
    const m = nearly();
    play(m, 0, 'r1.1');
    const [w] = m.e.view(null).windows;
    assert.deepEqual([w.from - m.e.t.lockUntil, w.until - m.e.t.lockUntil], [1200, 6000]);
    m.add(w.from - m.now() - 1);
    grab(m, 1);
    assert.equal(size(m, 0), 1);
    m.add(1);
    assert.equal(size(m, 0), 3);
  });
  it('nadie avisa y pillan dos: cuenta la primera, y roba 2', () => {
    const m = nearly();
    play(m, 0, 'r1.1');
    m.e.takeNews();
    grab(m, 2); grab(m, 1);
    m.add(2000);
    assert.equal(size(m, 0), 3);
    assert.equal(m.e.takeNews().events.find((e) => e.t === 'caught').by, 2);
  });
  it('entre dos: pilla a los 500 ms, juega a los 900 y el turno vuelve: se cobra igual a su hora', () => {
    const m = nearly(2);
    play(m, 0, 'r1.1');
    m.add(500);
    assert.equal(grab(m, 1).queued, true);
    m.add(400);
    play(m, 1, 'r3.1');
    assert.equal(m.e.t.clock.seat, 0);
    m.add(1200);
    assert.equal(size(m, 0), 3);
  });
  it('entre dos: quien no avisó juega con una guardada: primero roba 2 y luego sale su carta', () => {
    const m = nearly(2, { 0: ['r1.1', 'r5.1'] });
    play(m, 0, 'r1.1');
    grab(m, 1);
    m.add(300); play(m, 1, 'r3.1');
    m.add(100); play(m, 0, 'r5.1');
    assert.equal(m.e.over(), null);
    assert.equal(size(m, 0), 2);
  });
  it('un aviso, una pillada, un cierre de ventana o alguien que se cae no tiran la jugada de quien tiene el turno', () => {
    const m = nearly();
    play(m, 0, 'r1.1');
    const seen = m.count.turnSeq, { seq } = m.count, { endsAt } = m.e.t.clock;
    m.e.act(0, { type: 'call' });
    m.e.drop(2); m.add(6000); m.e.back(2);
    assert.ok(m.count.seq > seq);
    assert.deepEqual([m.count.turnSeq, m.e.t.clock.endsAt], [seen, endsAt]);
    m.e.act(1, { type: 'play', card: 'r3.1' }, seen);
    assert.equal(size(m, 1), 2);
    assert.throws(() => m.e.act(1, { type: 'draw' }, seen), { code: 'stale' });
  });
  it('dos se quedan con una casi a la vez: a cada cual, su rato', () => {
    const m = nearly(3, { 1: ['r3.1', 'b4.1'] });
    play(m, 0, 'r1.1'); m.add(2000); play(m, 1, 'r3.1');
    assert.deepEqual(m.e.view(2).windows.map((w) => w.seat), [0, 1]);
    assert.equal(m.e.act(0, { type: 'call' }).ok, true);
    assert.deepEqual(m.e.view(2).windows.map((w) => w.seat), [1]);
    m.add(1800);
    assert.equal(grab(m, 2, late(m, 1)).ok, true);
    assert.equal(size(m, 1), 3);
  });
  it('la ventana se cierra sola a los 6 s y no pasa nada', () => {
    const m = nearly();
    play(m, 0, 'r1.1');
    m.add(6600);
    assert.equal(m.e.view(1).windows.length, 0);
    assert.equal(size(m, 0), 1);
  });
});

describe('turnos', () => {
  it('jugada vieja, fuera de turno, con carta ajena o repetida: error y la mesa no cambia', () => {
    const m = nearly(), before = JSON.stringify([m.e.t, m.count]), now = m.count.turnSeq;
    for (const [seat, move, turnSeq, code] of [[0, { type: 'play', card: 'r1.1' }, now - 1, 'stale'], [0, { type: 'draw' }, undefined, 'stale'], [1, { type: 'draw' }, now, 'not_your_turn'], [0, { type: 'play', card: 'r3.1' }, now, 'not_playable'], [0, { type: 'answer', value: 3 }, now, 'not_now'], [0, { type: 'nada' }, now, 'not_now']]) {
      assert.throws(() => m.e.act(seat, move, turnSeq), { code });
    }
    assert.equal(JSON.stringify([m.e.t, m.count]), before);
    play(m, 0, 'r1.1');
    assert.throws(() => m.e.act(0, { type: 'play', card: 'g5.1' }, now), { code: 'stale' }, 'doble toque');
  });
  it('el turno empieza a contar tras las animaciones, y sin tocar nada pasa solo', () => {
    const m = mesa(cards, 3, { config: NORMAL }), { clock, lockUntil } = m.e.t;
    assert.equal(clock.endsAt - lockUntil, clock.ms);
    assert.ok(lockUntil > m.now());
    const seen = m.count.turnSeq, { seat } = clock;
    m.add(clock.endsAt - m.now() + TABLE_TIMES.bankLagMs - 1);
    assert.equal(m.count.turnSeq, seen);
    m.add(1);
    assert.equal(m.count.turnSeq, seen + 1);
    assert.notEqual(m.e.t.clock.seat, seat);
  });
  it('dos turnos seguidos sin tocar nada: descansa; con tb_here vuelve, y tocar la pantalla cuenta', () => {
    const m = nearly(3);
    const run = () => { while (m.e.t.clock.seat !== 0) m.add(1000); const seen = m.count.turnSeq; while (m.count.turnSeq === seen) m.add(1000); };
    run(); m.e.here(1); m.e.here(2); m.e.t.idle = [1, 0, 0];
    run();
    assert.equal(m.e.isResting(0), true);
    m.e.here(0);
    assert.equal(m.e.isResting(0), false);
    m.e.t.idle = [1, 0, 0];
    while (m.e.t.clock.seat !== 0) { m.e.t.idle[1] = m.e.t.idle[2] = 0; m.add(1000); }
    m.e.here(0);                                  // está pensando, pero está
    const seen = m.count.turnSeq;
    while (m.count.turnSeq === seen) m.add(1000);
    assert.equal(m.e.isResting(0), false);
  });
  it('se va quien echó un +4 mientras se duda: cambia lo que se espera, reloj nuevo y turnSeq nuevo', () => {
    const m = nearly(3, { 0: ['w+4.1', 'g5.1', 'g6.1'] });
    play(m, 0, 'w+4.1', 'blue');
    assert.equal(m.e.t.clock.kind, 'doubt');
    const seen = m.count.turnSeq;
    m.add(9000);
    m.e.leave(0);
    assert.equal(m.e.t.clock.kind, 'play');
    assert.equal(m.count.turnSeq, seen + 1);
    assert.ok(m.e.t.clock.endsAt >= m.now() + 20_000);
  });
  it('«¿Y tú?»: sigue abierta aunque ya hayan contestado, no cambia seq y llegar tarde no es un error', () => {
    const m = mesa(cards, 3, { config: { calc: true } }), { rnd } = m;
    let guard = 0;
    while (m.state().r.phase !== 'solve' && guard++ < 200) { m.add(4000); const { seat } = m.e.t.clock; m.e.act(seat, nextMove(m.state(), seat, rnd), m.count.turnSeq); }
    const solver = m.e.t.clock.seat, [other, third] = [0, 1, 2].filter((i) => i !== solver).sort((a) => (a === R.nextSeat(m.state().r, solver) ? 1 : -1));
    assert.ok(m.e.view(other).state.side.text);
    assert.equal(m.e.view(other).windows.filter((w) => w.key.startsWith('side:')).length, 1, 'cada cual, solo la suya');
    assert.equal(m.e.view(null).windows.some((w) => w.key.startsWith('side:')), false);
    m.e.act(solver, nextMove(m.state(), solver, () => 0), m.count.turnSeq);
    const { side } = m.e.view(other).state, { seq } = m.count;
    if (side) {
      const out = m.e.act(other, { type: 'side', n: side.n, value: 99_998 });
      assert.deepEqual([out.ok, out.right, m.count.seq], [true, false, seq]);
      assert.equal(m.e.act(other, { type: 'side', n: side.n, value: 1 }).ok, false);
    }
    assert.equal(m.e.act(third, { type: 'side', n: 9999, value: 1 }).why, 'late');
  });
  it('lo que dura una operación solo lo ve quien la hace: los segundos dicen de qué curso es', () => {
    const m = mesa(cards, 3, { config: { calc: true } });
    let guard = 0;
    while (m.state().r.phase !== 'solve' && guard++ < 200) { m.add(4000); const { seat } = m.e.t.clock; m.e.act(seat, nextMove(m.state(), seat, m.rnd), m.count.turnSeq); }
    const { seat } = m.e.t.clock, mine = m.e.view(seat).clock;
    assert.ok(mine.endsAt > m.now() && mine.ms > 0);
    for (const who of [(seat + 1) % 3, (seat + 2) % 3, null]) assert.deepEqual(m.e.view(who).clock, { seat, kind: 'solve', endsAt: null, ms: 0, bank: null });
  });
  it('la última vuelta suena a los 15 min de empezar la ronda, sin tocar el turno; una pausa la retrasa', () => {
    const m = mesa(cards, 3, { config: NORMAL }), { alarmAt } = m.e.view(0);
    assert.equal(alarmAt - m.e.t.lockUntil, 15 * 60_000);
    Object.assign(m.e.t.clock, { endsAt: alarmAt + 60_000 });
    m.e.rest(1); m.e.rest(2); m.add(60_000); m.e.here(1); m.e.here(2);
    assert.equal(m.e.view(0).alarmAt, alarmAt + 60_000);
    Object.assign(m.e.t.clock, { endsAt: alarmAt + 120_000 });
    const seen = m.count.turnSeq;
    m.add(alarmAt + 60_000 - m.now());
    assert.ok(m.e.view(0).state.lap.length);
    assert.deepEqual([m.count.turnSeq, m.e.view(0).alarmAt], [seen, null]);
  });
  it('guarda los 30 últimos cambios, sin cartas ni nombres', () => {
    const m = nearly();
    for (let i = 0; i < 40; i++) { m.e.drop(2); m.e.back(2); }
    assert.equal(m.e.t.trace.length, LIMITS.trace);
    assert.deepEqual(Object.keys(m.e.t.trace[0]), ['type', 'seat', 'at']);
  });
});

describe('quien no está', () => {
  it('a los 6 s se ve; antes, no se dice nada', () => {
    const m = nearly();
    m.e.drop(2);
    m.add(5999); assert.equal(m.e.isAway(2), false);
    m.add(1); assert.equal(m.e.isAway(2), true);
    m.e.back(2); assert.equal(m.e.isAway(2), false);
  });
  it('en su turno se le espera 45 s, y una sola vez por partida', () => {
    const m = nearly(), seen = m.count.turnSeq;
    m.add(5000);
    m.e.drop(0);
    m.add(20_000);
    m.e.back(0);
    assert.ok(m.e.t.clock.endsAt - m.now() >= 14_000, 'recupera lo que le quedaba');
    m.e.drop(0);
    m.add(24_999);
    assert.equal(m.count.turnSeq, seen);
    m.add(16_000);
    assert.equal(m.count.turnSeq, seen + 1, 'solo quedaban 25 de los 45');
    assert.equal(m.e.t.budget[0], 0);
  });
  it('una respuesta sin conexión roba, pero no apunta nada', () => {
    const m = mesa(cards, 3, { config: { calc: true } });
    let guard = 0;
    while (m.state().r.phase !== 'solve' && guard++ < 200) { m.add(4000); const { seat } = m.e.t.clock; m.e.act(seat, nextMove(m.state(), seat, m.rnd), m.count.turnSeq); }
    const { seat } = m.e.t.clock, before = m.notes.length, seen = m.count.turnSeq;
    m.e.drop(seat);
    while (m.count.turnSeq === seen) m.add(1000);
    assert.equal(m.notes.length, before);
  });
  it('entre dos y una descansa: mesa y reloj parados; a los 45 s se puede terminar; si vuelve, sigue', () => {
    const m = nearly(2);
    m.e.rest(1);
    m.add(20_000);
    assert.equal(m.e.phase(), 'paused');
    assert.deepEqual([m.e.view(0).clock.endsAt, m.e.view(0).alarmAt], [null, null]);
    assert.throws(() => m.e.act(0, { type: 'draw' }, m.count.turnSeq), { code: 'not_now' });
    assert.throws(() => m.e.finish(0), { code: 'not_now' });
    m.e.here(1);
    assert.equal(m.e.view(0).alone, null);
    assert.ok(m.e.t.clock.endsAt >= m.now() + 10_000);
    m.e.rest(1);
    const { canFinishAt } = m.e.view(0).alone;
    m.add(46_000);
    assert.ok(canFinishAt <= m.now());
    m.e.finish(0);
    assert.equal(m.e.over().reason, 'alone');
  });
  it('a solas tres minutos: se termina sola. Entre tres, que descanse una no para la mesa', () => {
    const m = nearly(2);
    m.e.rest(1);
    m.add(179_999); assert.equal(m.e.over(), null);
    m.add(1); assert.equal(m.e.over().reason, 'alone');
    const three = nearly(3);
    three.e.rest(2);
    assert.equal(three.e.phase(), 'playing');
  });
  it('nadie conectado tres minutos: avisa para cerrar', () => {
    const m = nearly(3);
    for (const i of [0, 1, 2]) m.e.drop(i);
    assert.equal(m.add(179_000), null);
    assert.equal(m.add(1000), 'empty');
  });
  it('irse entre dos acaba en el acto; entre tres, se sigue', () => {
    const m = nearly(2);
    m.e.leave(1);
    assert.deepEqual(m.e.over(), { winners: [], reason: 'alone' });
    const three = nearly(3);
    three.e.leave(0);
    assert.equal(three.e.over(), null);
    assert.notEqual(three.e.t.clock.seat, 0);
  });
  it('en pausa, las ventanas también esperan', () => {
    const m = nearly(2);
    play(m, 0, 'r1.1');
    const [w] = m.e.view(0).windows, left = w.until - m.now();
    m.e.rest(1); m.add(30_000); m.e.here(1);
    assert.equal(m.e.view(0).windows[0].until - m.now(), left);
  });
});

describe('un reinicio', () => {
  it('vuelve parada; sigue al estar todos, y quien tenía el turno recupera al menos 10 s', () => {
    const m = nearly(3);
    m.add(18_000);
    m.restart(60_000);
    assert.equal(m.e.phase(), 'paused');
    assert.equal(m.e.view(0).alone, null);
    m.e.back(1); m.e.back(2);
    assert.equal(m.e.phase(), 'paused');
    m.e.back(0);
    assert.equal(m.e.phase(), 'playing');
    assert.deepEqual([m.e.t.clock.seat, m.e.t.clock.endsAt], [0, m.now() + 10_000]);
  });
  it('a los 30 s sigue con dos; con una sola, la espera de estar a solas', () => {
    const m = nearly(3).restart();
    m.e.back(1); m.e.back(2);
    m.add(29_999); assert.equal(m.e.phase(), 'paused');
    m.add(1); assert.equal(m.e.phase(), 'playing');
    const one = nearly(3).restart();
    one.e.back(1);
    one.add(30_000);
    assert.ok(one.e.view(1).alone);
    one.add(180_000);
    assert.equal(one.e.over().reason, 'alone');
  });
  it('no se espera a quien ya no estaba; si no vuelve nadie, se cierra a los 3 min', () => {
    const m = nearly(3);
    m.e.drop(2); m.add(7000);
    m.restart();
    m.e.back(0); m.e.back(1);
    assert.equal(m.e.phase(), 'playing');
    const none = nearly(3).restart();
    assert.equal(none.add(179_999), null);
    assert.equal(none.add(1), 'empty');
  });
  it('con una ventana abierta y algo guardado, a solas, y dos reinicios seguidos', () => {
    const m = nearly(2);
    play(m, 0, 'r1.1');
    grab(m, 1);
    const left = m.e.view(0).windows[0].from - m.now();
    m.restart(120_000);
    m.e.back(0); m.e.back(1);
    assert.equal(m.e.view(0).windows[0].from - m.now(), left);
    m.add(left);
    assert.equal(size(m, 0), 3, 'se cobra al volver');
    m.e.rest(1);
    m.add(10_000);
    m.restart().restart();
    m.e.back(0); m.e.back(1);
    assert.equal(m.e.phase(), 'playing', 'volver es dejar de descansar');
  });
});

describe('otro juego con la misma base', () => {
  it('reloj por persona con suma: jugar suma, ofrecer tablas no, y a quien se le acaba pierde', () => {
    const m = mesa(raya, 2, { config: { baseMs: 10_000, incMs: 500 } });
    m.add(4000); put(m, 0, 0);
    assert.equal(m.e.t.bank[0], 6500);
    m.add(1200); put(m, 1, 4);                     // 200 ms de la animación no cuentan
    assert.equal(m.e.t.bank[1], 9500);
    m.e.act(1, { type: 'offer' });
    assert.deepEqual([m.e.t.clock.seat, m.e.t.bank[0]], [0, 6500]);
    m.e.drop(1); m.add(5000);
    assert.equal(m.e.phase(), 'playing', 'el tiempo corre');
    assert.deepEqual(m.e.view(null).clock.bank.map((ms) => ms < 10_000), [true, true]);
    m.add(2200);
    assert.deepEqual(m.e.over(), { winners: [1], reason: 'flag' });
  });
  it('500 ms de cortesía por la red', () => {
    const m = mesa(raya, 2, { config: { baseMs: 5000, incMs: 0 } });
    m.add(5400); put(m, 0, 0);
    assert.equal(m.e.t.bank[0], 0);
    m.add(200 + 5500);
    assert.equal(m.e.over().reason, 'flag');
  });
  it('rendirse, tablas, y la oferta que caduca', () => {
    const a = mesa(raya, 2); a.e.act(1, { type: 'resign' }); assert.deepEqual(a.e.over(), { winners: [0], reason: 'resign' });
    const b = mesa(raya, 2); b.e.act(0, { type: 'offer' });
    assert.equal(b.e.act(0, { type: 'accept' }).ok, false);
    assert.equal(b.e.view(1).windows.length, 1);
    b.e.act(1, { type: 'accept' }); assert.equal(b.e.over().reason, 'agreed');
    const c = mesa(raya, 2); c.e.act(0, { type: 'offer' }); c.add(15_000);
    assert.deepEqual(c.e.act(1, { type: 'accept' }), { ok: false, why: 'late' });
  });
  it('sin reloj: a los 5 min pregunta, a los 6 pasa el turno; si toca, vuelve a empezar', () => {
    const m = mesa(raya, 2, { config: { clock: 'none' } }), seen = m.count.turnSeq;
    assert.equal(m.e.view(0).clock.endsAt, null);
    m.add(300_000);
    assert.equal(m.e.view(0).clock.endsAt - m.now(), 60_000);
    m.e.here(0);
    assert.equal(m.e.view(0).clock.endsAt, null);
    m.add(359_999); assert.equal(m.count.turnSeq, seen);
    m.add(1); assert.equal(m.e.t.clock.seat, 1);
  });
  it('un reinicio con reloj por persona: a cada cual, lo que le quedaba', () => {
    const m = mesa(raya, 2, { config: { baseMs: 60_000, incMs: 0 } });
    m.add(20_000);
    m.restart(300_000);
    m.e.back(0); m.e.back(1);
    assert.deepEqual([m.e.phase(), m.e.view(0).clock.bank], ['playing', [40_000, 60_000]]);
  });
});

describe('un adaptador que falla', () => {
  it('en una jugada, la mesa se queda como estaba y se puede seguir', () => {
    const m = mesa(raya, 2), { act } = raya;
    let bad = true;
    const flaky = mesa({ ...raya, act: (...args) => { if (bad) throw new Error('ay'); return act(...args); } }, 2);
    const before = JSON.stringify([flaky.e.t, flaky.count]);
    assert.throws(() => put(flaky, 0, 0), /ay/);
    assert.equal(JSON.stringify([flaky.e.t, flaky.count]), before);
    bad = false;
    put(flaky, 0, 0); put(m, 0, 0);
    assert.deepEqual(flaky.state(), m.state());
  });
  it('en un tiempo agotado se intenta dos veces; si no hay manera, mesa rota', () => {
    let calls = 0;
    const once = mesa({ ...raya, timeout: (...args) => { if (calls++ === 0) throw new Error('ay'); return raya.timeout(...args); } }, 2, { config: { clock: 'turn' } });
    once.add(31_000);
    assert.deepEqual([calls, once.e.t.clock.seat], [2, 1]);
    const never = mesa(broken('timeout'), 2, { config: { clock: 'turn' } });
    assert.throws(() => never.add(31_000), BrokenTable);
    for (const name of ['over', 'waiting', 'view']) assert.throws(() => mesa(broken(name), 2).e.view(0));
    const gone = mesa(broken('leave'), 2);
    assert.throws(() => gone.e.leave(0), BrokenTable);
    assert.equal(gone.e.isGone(0), false);
  });
});

describe('los tiempos', () => {
  it('salen de TABLE_TIMES, se aceleran y no admiten cualquier cosa', () => {
    for (const [key, ms] of Object.entries(TABLE_TIMES)) if (key.endsWith('Ms')) assert.equal(TABLE_TIMINGS[key], ms, key);
    const fast = mergeTimings(TABLE_TIMINGS, { scale: 0.01, inviteMs: 7 });
    assert.deepEqual([fast.awayShownMs, fast.gameScale, fast.inviteMs], [60, 0.01, 7]);
    for (const patch of [{ nada: 1 }, { inviteMs: -1 }, { inviteMs: '3' }]) assert.throws(() => mergeTimings(TABLE_TIMINGS, patch), TypeError);
  });
});

/** Qué cartas ajenas se ven en esa vista: ninguna. */
function peeks(m, seat) {
  const { r } = m.state(), text = JSON.stringify(m.e.view(seat));
  return r.hands.flatMap((hand, i) => (i === seat ? [] : hand.filter((id) => text.includes(`"${id}"`))));
}
describe('carreras', () => {
  it('1000 partidas mezclando jugadas, avisos, pilladas, descansos, caídas, idas y reinicios', () => {
    let legal = 0, moved = 0, grabs = 0, calls = 0, ended = 0;
    for (let i = 0; i < 1000; i++) {
      const calc = i % 2 === 0, n = 2 + i % (calc ? 5 : 7);
      const m = mesa(cards, n, { seed: `c${i}`, config: { calc, hand: n > 6 ? 5 : 7, stack: i % 5 === 0, sevenZero: i % 7 === 0, drawUntil: i % 11 === 0, match: i % 9 === 0 ? 'three' : 'one' } }), { rnd } = m;
      for (let k = 0; !m.e.over() && k < 1500; k++) {
        const { r } = m.state();
        assert.equal(new Set([...r.deck, ...r.pile, ...r.hands.flat()]).size, 108);
        if (k % 6 === 0) for (let s = -1; s < n; s++) assert.deepEqual(peeks(m, s < 0 ? null : s), []);
        const seen = m.count.turnSeq, { seat, kind } = m.e.t.clock;
        for (const w of m.e.view(null).windows) {
          const by = Math.floor(rnd() * n);
          if (rnd() < 0.25 && by !== w.seat && !r.gone[by] && !r.away[by]) { m.e.act(by, { type: 'catch', window: w.key }); grabs += 1; } else if (rnd() < 0.3 && m.e.act(w.seat, { type: 'call' }).ok) calls += 1;
        }
        if (seat !== null && !m.e.t.paused) assert.deepEqual([m.count.turnSeq, m.e.t.clock?.seat], [seen, seat], 'lo suelto no puede tirar la jugada de nadie');
        const other = Math.floor(rnd() * n), { gone, off, resting } = m.e.t;
        if (rnd() < 0.03 && !gone[other]) { if (off[other] === null) m.e.drop(other); else m.e.back(other); }
        if (rnd() < 0.02 && !gone[other]) { if (resting[other]) m.e.here(other); else m.e.rest(other); }
        if (rnd() < 0.002) m.e.leave(other);
        if (m.e.over()) break;
        if (k % 40 === 39) { const on = off.map((at, s) => at === null && !gone[s]); m.restart(Math.floor(rnd() * 100_000)); on.forEach((was, s) => { if (was) m.e.back(s); }); }
        if (m.e.t.paused) for (let s = 0; s < n; s++) if (!gone[s]) { m.e.back(s); m.e.here(s); }
        if (m.e.over() || m.e.t.paused) break;
        if (m.count.turnSeq === seen && m.e.t.clock.seat === seat && m.e.t.clock.kind === kind) { if (seat !== null) { m.e.act(seat, nextMove(m.state(), seat, rnd), seen); legal += 1; } } else moved += 1;
        if (m.add([100, 600, 1500, 7000][Math.floor(rnd() * 4)]) === 'empty') break;
        m.e.takeNews();
      }
      if (m.e.over()) { ended += 1; assert.deepEqual(m.e.view(null).windows, [], 'ninguna ventana abierta al acabar'); }
    }
    assert.ok(ended > 950, `acaban ${ended}`);
    assert.ok(legal > 20_000 && grabs > 300 && calls > 100, `${legal} jugadas, ${moved} cambiadas, ${grabs} pilladas, ${calls} avisos`);
    console.log(`carreras: ${ended} acabadas, ${legal} jugadas, ${moved} movidas por otra cosa, ${grabs} pilladas intentadas, ${calls} avisos`);
  });
});
