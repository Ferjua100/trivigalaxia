// El ajedrez sobre el motor de mesas (docs/AJEDREZ.md §3 a §6), con reloj inventado.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import chess from '../../server/realtime/tables-lib/games/chess.js';
import { TABLE_TIMINGS } from '../../server/realtime/tables-lib/timings.js';
import { ASKS, ENDS, EVENTS, LIMITS } from '../../shared/clasicos/ajedrez/opciones.js';
import { movesOf, newGame, play, replay } from '../../shared/clasicos/ajedrez/partida.js';
import { legalMoves } from '../../shared/clasicos/ajedrez/reglas.js';
import { mesa } from '../mesas-kit.js';

const MIN = 60_000, mv = (text) => ({ type: 'move', from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null });
const table = (config = {}, more = {}) => mesa(chess, 2, { config: { ...chess.config.defaults(), ...config }, times: { ...TABLE_TIMINGS, animScale: 0 }, starter: 0, ...more });
/** «e2e4 e7e5…»; `ms`: lo que piensa cada vez. */
const run = (m, text, ms = 1000) => { for (const one of text.split(' ')) { m.add(ms); m.e.act(m.e.t.clock.seat, mv(one), m.count.turnSeq); } };
const OPEN = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', state = (m, seat = 0) => m.e.view(seat).state, bank = (m) => m.e.view(0).clock.bank;

describe('el reloj', () => {
  it('la primera jugada de cada persona no gasta; luego corre solo el de quien juega', () => {
    const m = table({ time: '5+0' });
    assert.equal(m.e.view(0).clock.kind, 'first'); assert.equal(m.e.view(0).clock.ms, LIMITS.firstMs);
    m.add(40_000); assert.deepEqual(bank(m), [5 * MIN, 5 * MIN]); m.e.act(0, mv('e2e4'), m.count.turnSeq);
    m.add(50_000); m.e.act(1, mv('e7e5'), m.count.turnSeq); assert.deepEqual(bank(m), [5 * MIN, 5 * MIN]);
    m.add(10_000); assert.deepEqual(bank(m), [5 * MIN - 10_000, 5 * MIN]); assert.equal(m.e.view(0).clock.kind, 'move');
    m.e.act(0, { type: 'ask', kind: 'later' }); assert.deepEqual(bank(m), [5 * MIN - 10_000, 5 * MIN], 'proponer no lo para ni lo cambia');
  });
  it('15+10: suma al mover, también con la jugada que llega en la cortesía', () => {
    const m = table({ time: '15+10' }); run(m, 'e2e4 e7e5');
    m.add(15 * MIN + 300); m.e.act(0, mv('g1f3'), m.count.turnSeq); assert.deepEqual(bank(m), [10_000, 15 * MIN]);
  });
  it('sin primera jugada en dos minutos: no ha empezado, y nadie gana', () => {
    for (const text of ['', 'e2e4']) { const m = table(); if (text) run(m, text); m.add(LIMITS.firstMs + 501); assert.deepEqual(m.e.over(), { winners: [], reason: 'nostart' }); }
  });
  it('se acaba: pierde; si no se le podía dar mate, tablas; y rendirse también para el reloj', () => {
    const m = table({ time: '5+0' }); run(m, 'e2e4 e7e5'); m.add(5 * MIN + 499); assert.equal(m.e.over(), null); m.add(2); assert.deepEqual(m.e.over(), { winners: [1], reason: 'time' });
    assert.deepEqual(m.e.t.bank, [0, 5 * MIN]);
    const k = table({ time: '5+0' }); run(k, 'e2e4 e7e5'); k.e.t.state = { ...k.e.t.state, game: newGame({ start: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1' }) }; k.add(6 * MIN); assert.deepEqual(k.e.over(), { winners: [], reason: 'timeMaterial' });
    const r = table({ time: '5+0' }); run(r, 'e2e4 e7e5'); r.add(9000); r.e.act(1, { type: 'resign' }); assert.deepEqual(r.e.over(), { winners: [0], reason: 'resign' }); assert.deepEqual(r.e.t.bank, [5 * MIN - 9000, 5 * MIN]);
  });
  it('sin reloj: a los 5 min se pregunta; a los 6 la otra persona puede terminar; quien vuelve, sigue; a los 12 se guarda', () => {
    const start = () => { const m = table({ time: 'none' }); run(m, 'e2e4 e7e5'); return m; };
    const m = start(); assert.equal(m.e.view(0).clock.endsAt, null); m.add(5 * MIN + 1); assert.notEqual(m.e.view(0).clock.endsAt, null);
    assert.deepEqual(m.e.act(1, { type: 'close' }), { ok: false, why: 'late' });
    m.e.here(0); m.add(5 * MIN - 1); assert.equal(state(m).late, null);
    m.add(MIN + 1); assert.equal(state(m).late, 0); assert.equal(m.e.over(), null);
    assert.deepEqual(m.e.act(0, { type: 'close' }), { ok: false, why: 'late' }); m.e.act(0, { type: 'still' }); assert.equal(state(m).late, null);
    m.add(6 * MIN + 1); m.e.act(1, { type: 'close' }); assert.deepEqual(m.e.over(), { winners: [1], reason: 'gone' });
    const w = start(); w.add(6 * MIN + 1); assert.equal(state(w).late, 0); w.e.act(0, mv('g1f3'), w.count.turnSeq); assert.equal(state(w).late, null);
    const z = start(); z.add(12 * MIN + 2); assert.deepEqual(z.e.over(), { winners: [], reason: 'adjourned' });
  });
});

describe('el reloj no se deja engañar', () => {
  it('jugar al instante no suma tiempo, aunque la jugada tarde en verse', () => {
    const m = table({ time: '5+0' }, { times: TABLE_TIMINGS }); run(m, 'e2e4 e7e5'); run(m, 'g1f3 g8f6 f3g1 f6g8', 0);
    assert.deepEqual(bank(m), [5 * MIN, 5 * MIN]); m.add(1000); assert.ok(bank(m)[0] <= 5 * MIN); run(m, 'g1f3', 60_000); assert.ok(m.e.t.bank[0] < 5 * MIN - 55_000);
  });
  it('se van las dos: nadie pierde por tiempo, y a los 3 minutos se cierra; si vuelve alguien, cuenta lo que ha corrido', () => {
    const start = () => { const m = table({ time: '5+0' }); run(m, 'e2e4 e7e5'); m.add(4 * MIN + 30_000); m.e.drop(0); m.e.drop(1); return m; };
    const m = start(); assert.equal(m.add(3 * MIN - 1), null); assert.equal(m.e.over(), null); assert.equal(m.add(1), 'empty'); assert.equal(m.e.over(), null);
    const k = start(); k.add(2 * MIN); k.e.back(1); assert.equal(bank(k)[0], 0); k.add(0); assert.deepEqual(k.e.over(), { winners: [1], reason: 'time' });
    const r = start(); r.add(20_000); r.e.back(0); assert.equal(bank(r)[0], 10_000); r.e.act(0, mv('g1f3'), r.count.turnSeq); assert.equal(r.e.t.bank[0], 10_000);
  });
  it('se van las dos y una vuelve: los 45 s para terminar se cuentan desde entonces', () => {
    for (const time of ['none', '10+0']) {
      const m = table({ time }); run(m, 'e2e4 e7e5'); m.e.drop(0); m.e.drop(1); m.add(MIN); m.e.back(1);
      assert.throws(() => m.e.finish(1), { code: 'not_now' }); assert.equal(m.e.view(1).alone.canFinishAt - m.now(), 45_000);
      m.add(45_000); m.e.finish(1); assert.deepEqual(m.e.over(), { winners: [1], reason: 'gone' });
    }
  });
  it('irse durante la pausa del reinicio también deja bien el reloj del final', () => {
    const m = table({ time: '5+0' }); run(m, 'e2e4 e7e5'); m.add(2 * MIN); m.restart(); m.e.back(0); assert.equal(m.e.phase(), 'paused'); assert.deepEqual(bank(m), [3 * MIN, 5 * MIN]);
    m.e.leave(1); assert.deepEqual([m.e.over().reason, m.e.t.bank], ['gone', [3 * MIN, 5 * MIN]]);
  });
  it('la cortesía por la red es una bolsa: con el reloj a cero no se puede seguir jugando deprisa', () => {
    const m = table({ time: '5+0' }); run(m, 'e2e4 e7e5'); m.add(5 * MIN); let n = 0;
    for (const back of ['g1f3', 'f3g1', 'g1f3', 'f3g1', 'g1f3', 'f3g1']) { m.add(400); if (m.e.over()) break; m.e.act(0, mv(back), m.count.turnSeq); n += 1; m.e.act(1, mv(['g8f6', 'f6g8'][(n + 1) % 2]), m.count.turnSeq); }
    assert.equal(n, 3, '400 + 400 + 400, y de la cuarta solo quedan 300'); assert.deepEqual(m.e.over(), { winners: [1], reason: 'time' });
    // la que llega tarde una vez, por la red, sigue entrando; y quien va bien de tiempo no gasta nada
    const k = table({ time: '5+0' }); run(k, 'e2e4 e7e5 g1f3 b8c6'); assert.deepEqual(k.e.t.lag, [1500, 1500]); k.add(5 * MIN - 1000 + 499); assert.equal(k.e.over(), null); k.e.act(0, mv('f1c4'), k.count.turnSeq); assert.deepEqual(k.e.t.lag, [1001, 1500]);
    const r = table({ time: '5+0' }); run(r, 'e2e4 e7e5'); r.add(5 * MIN + 300); r.e.act(0, mv('g1f3'), r.count.turnSeq); r.restart(); assert.equal(r.e.t.lag[0], 1200, 'reiniciar no la rellena');
  });
  it('en la pausa del reinicio se puede rendir, y cuenta como siempre; mover o proponer, no', () => {
    const m = table({ time: '5+0' }); run(m, 'e2e4 e7e5'); m.add(2 * MIN); m.restart(); m.e.back(0); assert.equal(m.e.phase(), 'paused');
    for (const move of [{ type: 'ask', kind: 'later' }, { type: 'still' }]) assert.deepEqual(m.e.act(0, move), { ok: false, why: 'not_now' }); assert.throws(() => m.e.act(0, mv('g1f3'), m.count.turnSeq), { code: 'not_now' });
    m.e.act(0, { type: 'resign' }); assert.deepEqual([m.e.over(), m.e.t.bank], [{ winners: [1], reason: 'resign' }, [3 * MIN, 5 * MIN]]);
  });
  it('al reiniciar: mismas jugadas, propuesta y cuentas; y a quien le tocaba, 10 s como poco', () => {
    for (const [spent, left] of [[MIN, 4 * MIN - 1000], [5 * MIN - 2000, 10_000], [5 * MIN - 600, 10_000]]) {      // la tercera, ya en la cortesía
      const m = table({ time: '5+0' }); run(m, 'e2e4 e7e5 g1f3 b8c6'); m.e.act(1, { type: 'ask', kind: 'later' }); m.add(spent); const was = m.e.t.state, turn = m.count.turnSeq;
      m.restart(10 * MIN); assert.deepEqual(m.e.t.state, was); m.e.back(1); m.add(29_999); assert.equal(m.e.phase(), 'paused'); m.e.back(0); assert.equal(m.e.phase(), 'playing');
      assert.deepEqual(bank(m), [left, 5 * MIN - 1000]); assert.equal(m.count.turnSeq, turn);
      assert.deepEqual([state(m).ask, state(m, 1).left.later, state(m, 1).can.later], [{ n: 1, kind: 'later', seat: 1 }, 1, false]); m.e.act(0, { type: 'yes', n: 1 }); assert.equal(m.e.over().reason, 'adjourned');
    }
    const f = table({ time: '5+0' }); f.add(115_000); f.restart(); f.e.back(0); f.e.back(1); assert.deepEqual([f.e.view(0).clock.kind, f.e.view(0).clock.endsAt - f.now(), bank(f)], ['first', 10_000, [5 * MIN, 5 * MIN]]);
  });
});

describe('sin reloj, «no contesta»', () => {
  const start = () => { const m = table({ time: 'none' }); run(m, 'e2e4 e7e5'); m.seen = m.count.turnSeq; m.add(6 * MIN + 1); assert.equal(state(m).late, 0); return m; };
  it('«sigo aquí», tocar una pieza o proponer algo es dar señales: se quita, y se vuelve a contar desde ahí', () => {
    for (const sign of [(m) => m.e.act(0, { type: 'still' }), (m) => m.e.here(0), (m) => m.e.act(0, { type: 'ask', kind: 'later' })]) {
      const m = start(); m.add(5 * MIN + 30_000); assert.notEqual(m.e.view(0).clock.endsAt, null); const { seq } = m.count; sign(m);
      assert.ok(m.count.seq > seq); assert.equal(state(m).late, null); assert.equal(m.e.view(0).clock.endsAt, null, 'ya no se pregunta');
      m.add(6 * MIN - 2); assert.equal(state(m).late, null); m.add(2); assert.equal(state(m).late, 0); assert.equal(m.e.over(), null);
    }
  });
  it('lo que haga la otra persona no son señales de quien no contesta', () => {
    const m = start(); m.e.here(1); m.e.act(1, { type: 'ask', kind: 'later' }); assert.equal(state(m).late, 0); assert.deepEqual(m.e.act(1, { type: 'still' }), { ok: false, why: 'late' });
    m.add(6 * MIN); assert.deepEqual(m.e.over(), { winners: [], reason: 'adjourned' });
  });
  it('un cuarto de hora con la misma jugada, aunque dé señales: quien espera la guarda sin que le digan que sí, y no gana nadie', () => {
    const slow = (minutes) => { const m = table({ time: 'none' }); run(m, 'e2e4 e7e5'); for (let i = 0; i < minutes; i += 1) { m.add(MIN - (i ? 0 : 1)); m.e.here(0); } return m; };
    const before = slow(15); assert.equal(state(before, 1).left.later, ASKS.later.max); before.e.act(1, { type: 'ask', kind: 'later' }); assert.equal(before.e.over(), null, 'todavía hay que pedirlo');
    const m = slow(16); assert.equal(state(m).late, null, 'no es «no contesta»: está ahí'); assert.equal(m.e.over(), null, 'ni se acaba sola');
    assert.deepEqual([state(m, 1).can, state(m, 1).left.later, state(m, 0).can.later, state(m, 0).left.later], [{ draw: false, later: true }, 0, true, ASKS.later.max]);
    m.e.act(1, { type: 'ask', kind: 'later' }); assert.deepEqual(m.e.over(), { winners: [], reason: 'adjourned' });
    // si por fin mueve, se acabó: vuelve a hacer falta pedirlo, y a contar desde cero
    const back = slow(16); back.e.act(0, mv('g1f3'), back.count.turnSeq); assert.equal(state(back, 1).left.later, ASKS.later.max); back.add(MIN); back.e.here(1); run(back, 'b8c6'); assert.equal(back.e.t.state.slow, false);
    // con una propuesta sin contestar; y las dos cosas a la vez
    const asked = table({ time: 'none' }); run(asked, 'e2e4 e7e5'); asked.e.act(1, { type: 'ask', kind: 'later' }); for (let i = 0; i < 16; i += 1) { asked.add(MIN); asked.e.here(0); } assert.equal(state(asked).ask, null, 'la suya ya no hace falta'); asked.e.act(1, { type: 'ask', kind: 'later' }); assert.equal(asked.e.over().reason, 'adjourned');
    // el servidor se reinicia: lo que llevaba sigue contando; con reloj, nada de esto
    const re = slow(10); re.restart(MIN); re.e.back(0); re.e.back(1); for (let i = 0; i < 6; i += 1) { re.add(MIN); re.e.here(0); } assert.equal(state(re, 1).left.later, 0);
    const clocked = table({ time: '15+10' }); run(clocked, 'e2e4 e7e5'); clocked.add(15 * MIN - 5000); assert.equal(clocked.e.t.state.slow, false); assert.equal(state(clocked, 1).left.later, ASKS.later.max);
  });
  it('una jugada que se cruza con el aviso vale', () => { const m = start(); m.e.act(0, mv('g1f3'), m.seen); assert.deepEqual([state(m).late, state(m).moves], [null, 'e2e4e7e5g1f3']); });
});

describe('proponer, rendirse e irse', () => {
  it('tablas: desde la quinta suya, una a la vez, 10 jugadas entre medias y tres como mucho; mover es decir que no', () => {
    const m = table({ time: 'none' }); for (const kind of ['draw', 'later']) assert.deepEqual(m.e.act(0, { type: 'ask', kind }), { ok: false, why: 'not_now' }, 'nada más empezar');
    run(m, 'e2e4 e7e5 d2d3 d7d6 a2a3 a7a6 h2h3 h7h6 b2b3 b7b6');
    assert.deepEqual(state(m).can, { draw: true, later: true }); m.e.act(0, { type: 'ask', kind: 'draw' });
    assert.deepEqual(m.e.act(0, { type: 'ask', kind: 'draw' }), { ok: false, why: 'not_now' }); assert.equal(state(m).ask.kind, 'draw');
    run(m, 'g1f3'); assert.equal(state(m).ask.kind, 'draw', 'quien ofrece puede seguir jugando'); run(m, 'g8f6'); assert.equal(state(m).ask, null); assert.equal(state(m).left.draw, 2); assert.equal(state(m).can.draw, false);
    let asked = 1, since = 1, k = 0; const dance = ['h1g1', 'h8g8', 'g1h1', 'g8h8'];
    while (asked < ASKS.draw.max && k < 60) { m.e.t.state = { ...m.e.t.state, game: { ...m.e.t.state.game, keys: [] } }; run(m, `${dance[(2 * k) % 4]} ${dance[(2 * k + 1) % 4]}`); k += 1; since += 1; if (state(m).can.draw) { assert.equal(since, ASKS.draw.gap); m.e.act(0, { type: 'ask', kind: 'draw' }); m.e.act(1, { type: 'no', n: state(m).ask.n }); asked += 1; since = 0; } }
    assert.equal(state(m).left.draw, 0); run(m, `${dance[(2 * k) % 4]} ${dance[(2 * k + 1) % 4]}`); assert.equal(state(m).can.draw, false); assert.equal(state(m, 1).left.draw, 3, 'la cuenta es de cada persona');
  });
  it('un «sí» viejo no acepta la siguiente; las dos a la vez, de acuerdo', () => {
    const m = table({ time: 'none' }); run(m, 'e2e4 e7e5'); m.e.act(0, { type: 'ask', kind: 'later' }); const { n } = state(m).ask; m.e.act(0, mv('g1f3'), m.count.turnSeq); run(m, 'b8c6 f1c4 f8c5 d2d3 d7d6 h2h3 h7h6 a2a3 a7a6');
    assert.equal(state(m).ask, null); m.e.act(0, { type: 'ask', kind: 'draw' });
    assert.deepEqual(m.e.act(1, { type: 'yes', n }), { ok: false, why: 'late' }); assert.throws(() => m.e.act(1, { type: 'yes' }), { code: 'validation' }); assert.deepEqual(m.e.act(0, { type: 'yes', n: state(m).ask.n }), { ok: false, why: 'late' }, 'la suya no');
    m.e.act(1, { type: 'ask', kind: 'draw' }); assert.deepEqual(m.e.over(), { winners: [], reason: 'agreed' });
  });
  it('dejarla para otro día la guarda sin que gane nadie, y se sigue desde ahí con los mismos colores', () => {
    const m = table({ time: 'none' }); run(m, OPEN); assert.equal(chess.summary(m.e.t.state, 0).record.from, null); m.e.act(1, { type: 'ask', kind: 'later' }); m.e.act(0, { type: 'yes', n: state(m).ask.n });
    assert.deepEqual(m.e.over(), { winners: [], reason: 'adjourned' }); const { record } = chess.summary(m.e.t.state, 1); assert.equal(record.color, 'b'); assert.equal(record.plies, 6);
    const { config, problem } = chess.config.merge(chess.config.defaults(), { from: record.moves, white: 1, time: 'none' }); assert.equal(problem, null);
    const s = table(config, { starter: null }); assert.equal(state(s).moves, record.moves); assert.equal(s.e.t.clock.seat, 1); run(s, 'e1g1 g8f6');
    assert.equal(chess.summary(s.e.t.state, 1).record.from, record.moves, 'dice de qué guardada viene'); assert.deepEqual([chess.rematch(config).from, chess.rematch(chess.config.defaults())], [null, chess.config.defaults()], 'y su revancha, de ninguna');
    assert.deepEqual([chess.summary(s.e.t.state, 1).acts, chess.summary(s.e.t.state, 1).counts.castle, chess.summary(s.e.t.state, 0).counts.castle], [1, 1, 0]);
    const again = table({ ...config, time: '10+0' }, { starter: 0 }); assert.equal(state(again).moves, '', 'la revancha empieza de cero'); again.add(3 * MIN); assert.equal(again.e.over().reason, 'nostart', 'y si no empieza, no hay nada que guardar');
    const back = table({ ...config, time: '10+0' }, { starter: null }); back.add(3 * MIN); assert.equal(back.e.over().reason, 'adjourned', 'la guardada sigue guardada');
  });
  it('propuestas que se cruzan: dos distintas, vale la primera; y mover a la vez que proponen es decir que no', () => {
    const m = table({ time: 'none' }); run(m, 'e2e4 e7e5 d2d3 d7d6 a2a3 a7a6 h2h3 h7h6 b2b3 b7b6'); const { turnSeq } = m.count;
    m.e.act(1, { type: 'ask', kind: 'draw' }); assert.deepEqual(m.e.act(0, { type: 'ask', kind: 'later' }), { ok: false, why: 'not_now' }); assert.equal(m.count.turnSeq, turnSeq);
    const { n } = state(m).ask; m.e.act(0, mv('g1f3'), turnSeq); assert.equal(state(m).ask, null); assert.deepEqual(m.e.act(0, { type: 'yes', n }), { ok: false, why: 'late' }, 'ya ha dicho que no, moviendo'); assert.equal(m.e.over(), null);
    m.e.act(0, { type: 'ask', kind: 'later' }); assert.deepEqual(m.e.act(0, { type: 'no', n: state(m).ask.n }), { ok: false, why: 'late' }, 'la suya no se retira'); m.e.act(1, { type: 'no', n: state(m).ask.n }); assert.deepEqual(m.e.act(1, { type: 'yes', n: n + 1 }), { ok: false, why: 'late' });
  });
  it('irse: gana quien se queda; antes de empezar, nadie', () => {
    const m = table(); run(m, 'e2e4 e7e5'); m.e.leave(0); assert.deepEqual(m.e.over(), { winners: [1], reason: 'gone' });
    const k = table(); run(k, 'e2e4'); k.e.leave(0); assert.deepEqual(k.e.over(), { winners: [], reason: 'nostart' });
    const r = table(); r.e.act(1, { type: 'resign' }); assert.deepEqual(r.e.over(), { winners: [], reason: 'nostart' });
  });
  it('rendirse o irse cuando el rival no puede dar mate de ninguna manera: tablas, y nadie gana', () => {
    const lone = () => { const m = table(); run(m, 'e2e4 e7e5'); m.e.t.state = { ...m.e.t.state, game: newGame({ start: '4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1' }) }; return m; };
    const r = lone(); r.e.act(0, { type: 'resign' }); assert.deepEqual(r.e.over(), { winners: [], reason: 'resignMaterial' });
    const l = lone(); l.e.leave(0); assert.deepEqual(l.e.over(), { winners: [], reason: 'leftMaterial' });
    for (const { reason } of [r.e.over(), l.e.over()]) assert.ok(ENDS[reason].counts && !ENDS[reason].won);
  });
  it('se le va internet: a los 45 s de verse, quien se queda puede terminar o esperar; si vuelve, todo igual', () => {
    for (const time of ['none', '15+10']) {
      const m = table({ time }); run(m, 'e2e4 e7e5 g1f3'); m.e.drop(1); m.add(7000); assert.ok(m.e.view(0).alone); assert.throws(() => m.e.finish(0), { code: 'not_now' });
      m.e.back(1); assert.equal(m.e.view(0).alone, null); m.e.drop(1); m.add(6001); m.add(m.e.view(0).alone.canFinishAt - m.now()); m.e.finish(0); assert.deepEqual(m.e.over(), { winners: [0], reason: 'gone' });
    }
    const m = table({ time: '15+10' }); run(m, 'e2e4 e7e5 g1f3'); m.e.drop(1); m.add(4 * MIN); assert.equal(m.e.over(), null, 'no se acaba sola: su reloj corre'); assert.ok(bank(m)[1] < 12 * MIN);
  });
});

describe('lo que llega de fuera', () => {
  const junk = [undefined, null, '', 'e2', 'E2', 'z9', 'e22', {}, [], ['e2'], 5, NaN, true, 'e2e4', '__proto__', '\u0000'];
  it('jugadas falsas: error y ni un cambio', () => {
    const m = table();
    const snap = () => JSON.stringify([m.e.t.state, m.count]);
    const was = snap();
    for (const from of junk) for (const to of junk) assert.throws(() => m.e.act(0, { type: 'move', from, to, promo: from }, m.count.turnSeq), { code: 'illegal' });
    for (const kind of junk) assert.throws(() => m.e.act(1, { type: 'ask', kind }), { code: 'validation' });
    for (const n of junk) for (const type of ['yes', 'no']) { try { assert.equal(m.e.act(1, { type, n }).ok, false); } catch (err) { assert.equal(err.code, 'validation'); } }
    assert.throws(() => m.e.act(1, mv('e7e5'), m.count.turnSeq), { code: 'not_your_turn' }); assert.throws(() => m.e.act(0, mv('e2e4'), m.count.turnSeq - 1), { code: 'stale' });
    assert.equal(snap(), was);
  });
  it('coronar sin decir en qué', () => {
    const m = table({ time: 'none' }); run(m, 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6');
    assert.throws(() => m.e.act(0, mv('b7a8'), m.count.turnSeq), { code: 'promo' }); m.e.act(0, mv('b7a8n'), m.count.turnSeq);
    assert.deepEqual(chess.summary(m.e.t.state, 0).counts, { castle: 0, promos: 1, minor: 1, ep: 0, mate: 0 });
  });
  it('opciones: solo las que hay, y seguir solo desde una partida de verdad sin acabar', () => {
    const base = chess.config.defaults(), bad = (patch) => assert.ok(chess.config.merge(base, patch).problem, JSON.stringify(patch));
    for (const patch of [{ time: '3+0' }, { time: 'toString' }, { time: 5 }, { help: 1 }, { watch: 'no' }, { white: 2 }, { white: '0' }, null, [], 'x', { from: '' }, { from: 'e2e4' }, { from: 'e2e5e7e5' }, { from: 'f2f3e7e5g2g4d8h4' }, { from: 'x'.repeat(5000) }, { from: 'g1f3g8f6f3g1f6g8'.repeat(60) }, { from: 7 }]) bad(patch);
    assert.deepEqual(chess.config.merge(base, { nada: 1, white: 1 }), { config: { ...base, white: 1 }, problem: null });
  });
});

it('mate, y los sucesos, los finales y las frases casan', () => {
  const m = table(); run(m, 'f2f3 e7e5 g2g4 d8h4'); assert.deepEqual(m.e.over(), { winners: [1], reason: 'mate' });
  const { events } = m.e.takeNews(); assert.deepEqual([events.at(-1).t, events.at(-2).check], ['end', true]); assert.equal(chess.summary(m.e.t.state, 1).counts.mate, 1); assert.equal(chess.summary(m.e.t.state, 0).counts.mate, 0);
  assert.deepEqual(state(m).can, null); assert.deepEqual(m.e.view(null).state.can, null);
});

/**
 * Una mesa a lo loco contra un modelo aparte, que solo sabe reglas: lo que el motor acepta es lo que el modelo daría por bueno, y al revés. Se cuelan
 * jugadas falsas, repetidas y de otro, propuestas viejas, caídas de una o de las dos, reinicios en cualquier momento y esperas largas.
 */
function crazy(n, count) {
  const time = ['none', '5+0', '10+0', '15+10'][n % 4], inc = time === '15+10' ? 10_000 : 0, calm = n % 5 < 3, white = n % 2, rnd = createRng(`loca${n}`);
  const m = table({ time }, { seed: `l${n}`, starter: white, times: n % 3 ? { ...TABLE_TIMINGS, animScale: 0 } : TABLE_TIMINGS });
  const off = [false, false], any = (list) => list[Math.floor(rnd() * list.length)], ms = (max) => Math.round(rnd() * max), did = (what) => { count[what] = (count[what] ?? 0) + 1; };
  let model = newGame(), old = null, gone = null;
  const seatNow = () => (model.pos.turn === 'w' ? white : 1 - white), can = ({ from, to, promo }) => ({ type: 'move', from, to, promo });
  const attempt = (fn, codes) => { try { return fn(); } catch (err) { assert.ok(codes.includes(err.code), `${err.code ?? err.stack}, y se esperaba ${codes}`); did(err.code); return null; } };
  /** [cuántas de cada mil, qué]. Lo que devuelve `true` puede sumar tiempo a un reloj. */
  const things = [
    [800, ({ seat, paused, turn }) => {
      const one = any(legalMoves(model.pos)), move = can(one);
      m.add(rnd() < 0.97 ? ms(4000) : ms(90_000));
      if (m.e.over() || !attempt(() => m.e.act(seat, move, m.count.turnSeq), paused ? ['not_now'] : [])) return false;
      old = { seat, move, turnSeq: turn }; model = play(model, one).game; did('move');
      return true;
    }],
    [40, ({ seat }) => {
      const from = any(['a1', 'e2', 'e7', 'h8', 'd4']), to = any(['a1', 'e4', 'e5', 'h8', 'd5']), kept = JSON.stringify(m.e.t.state);
      if (legalMoves(model.pos).some((one) => one.from === from && one.to === to)) return;
      assert.throws(() => m.e.act(seat, { type: 'move', from, to, promo: null }, m.count.turnSeq)); assert.equal(JSON.stringify(m.e.t.state), kept); did('ilegal');
    }],
    [20, () => { if (old) assert.equal(attempt(() => m.e.act(old.seat, old.move, old.turnSeq), ['stale', 'not_now']), null, 'repetida'); }],
    [10, ({ seat }) => assert.equal(attempt(() => m.e.act(1 - seat, can(any(legalMoves(model.pos))), m.count.turnSeq), ['not_your_turn', 'not_now']), null, 'de otro')],
    [30, ({ who, turn }) => {
      const had = m.e.t.state.ask, { ok } = m.e.act(who, { type: 'ask', kind: any(['draw', 'later']) });
      if (ok) did(had ? 'a la vez' : 'propone');
      if (!m.e.over()) assert.equal(m.count.turnSeq, turn, 'proponer no mueve turnSeq');
    }],
    [20, ({ who, paused }) => {
      const { ask, asks } = m.e.t.state, k = rnd() < 0.6 ? asks : asks - 1, { ok } = m.e.act(who, { type: rnd() < (calm ? 0.03 : 0.2) ? 'yes' : 'no', n: k });
      assert.equal(ok, Boolean(!paused && ask && ask.n === k && ask.seat !== who)); if (!ok) did('contesta tarde');
    }],
    [25, ({ who }) => { if (off[who]) m.e.back(who); else { m.e.drop(who); did('caída'); } off[who] = !off[who]; }],
    [20, () => {
      const kept = m.e.t.state; m.restart(ms(600_000)); did('reinicio'); assert.deepEqual(m.e.t.state, kept);
      for (const i of [0, 1]) { off[i] = rnd() < 0.2; if (!off[i]) m.e.back(i); }
      return true;
    }],
    [10, ({ who }) => m.e.here(who)], [5, ({ who }) => m.e.act(who, { type: 'still' })], [5, ({ who }) => attempt(() => m.e.finish(who), ['not_now'])],
    [5, ({ who, paused }) => { const { late } = m.e.t.state; assert.equal(m.e.act(who, { type: 'close' }).ok, !paused && late === 1 - who); }],
    [6, () => { if (m.add(ms(calm ? 60_000 : 420_000)) === 'empty') gone = 'alone'; }], [0.5, ({ who }) => m.e.act(who, { type: 'resign' })], [calm ? 0 : 1, ({ who }) => m.e.leave(who)],
  ], all = things.reduce((sum, [k]) => sum + k, 0);

  while (!m.e.over() && gone === null) {
    const before = bank(m), paused = m.e.phase() === 'paused', seat = seatNow(), what = { who: rnd() < 0.5 ? 0 : 1, turn: m.count.turnSeq, paused, seat };
    let x = rnd() * all;
    const fresh = things.find(([k]) => (x -= k) < 0)[1](what) === true;
    for (const { t } of m.e.takeNews().events) assert.ok(EVENTS.includes(t), t);
    for (const i of [0, 1]) if (off[i] && rnd() < 0.3 && !m.e.over()) { m.e.back(i); off[i] = false; }
    assert.equal(m.e.t.state.game.moves, model.moves); if (!m.e.over()) assert.equal(m.e.t.clock.seat, seatNow());
    // el reloj no crece nunca, salvo la suma al mover y los 10 s de quien vuelve de un reinicio
    const now = m.e.over() ? m.e.t.bank : bank(m);
    if (now) for (const i of [0, 1]) assert.ok(now[i] <= Math.max(before[i], fresh || paused ? 10_000 : 0) + (fresh && i === seat ? inc : 0), `reloj ${before} → ${now}`);
  }
  return { m, model, reason: gone ?? m.e.over().reason, white };
}
it('a lo loco: la mesa y el tablero nunca discrepan, ni el reloj se deja engañar', () => {
  const ends = {}, count = {}, games = Number(process.env.AJEDREZ_PARTIDAS ?? 60);
  for (let n = 0; n < games; n++) {
    let out; try { out = crazy(n, count); } catch (err) { err.message = `partida ${n}: ${err.message}`; throw err; }
    const { m, model, reason, white } = out; ends[reason] = (ends[reason] ?? 0) + 1; if (reason === 'alone') continue;
    const { winners } = m.e.over(); assert.ok(ENDS[reason], reason); assert.equal(winners.length, ENDS[reason].won ? 1 : 0, reason);
    if (model.end) assert.deepEqual([reason, winners], [model.end.reason, model.end.winner ? [model.end.winner === 'w' ? white : 1 - white] : []]);
    else assert.ok(!['mate', 'stalemate', 'repetition', 'fifty', 'material'].includes(reason), reason);
    assert.equal(chess.summary(m.e.t.state, white).acts + chess.summary(m.e.t.state, 1 - white).acts, movesOf(model.moves).length);
  }
  if (process.env.AJEDREZ_PARTIDAS) console.log('#', games, 'partidas a lo loco', JSON.stringify(ends), JSON.stringify(count));
});
it('partidas al azar con caídas, propuestas y reinicios: el resultado siempre sale de la lista, y cabe', () => {
  const ends = {}; let biggest = 0;
  for (let n = 0; n < Number(process.env.AJEDREZ_PARTIDAS ?? 40); n++) {
    const m = table({ time: ['none', '5+0', '15+10'][n % 3], help: n % 2 === 0 }, { seed: `m${n}`, starter: n % 2 }), rnd = createRng(`g${n}`);
    while (!m.e.over()) {
      const r = rnd(), who = Math.floor(rnd() * 2);
      if (r < 0.01) { m.restart(1000); m.e.back(0); m.e.back(1); }
      else if (r < 0.02) { m.e.drop(1); m.add(8000); m.e.back(1); }
      else if (r < 0.04) m.e.act(who, { type: 'ask', kind: rnd() < 0.7 ? 'draw' : 'later' });
      else if (r < 0.06) { const { ask } = m.e.t.state; if (ask) m.e.act(who, { type: rnd() < 0.1 ? 'yes' : 'no', n: ask.n }); }
      else if (r < 0.061) m.add(7 * MIN);
      else if (m.e.phase() === 'playing') { const list = legalMoves(m.e.t.state.game.pos), one = list[Math.floor(rnd() * list.length)]; m.add(rnd() * 3000); if (m.e.over()) break; m.e.act(m.e.t.clock.seat, { type: 'move', from: one.from, to: one.to, promo: one.promo }, m.count.turnSeq); }
      for (const { t } of m.e.takeNews().events) assert.ok(EVENTS.includes(t), t);
      biggest = Math.max(biggest, JSON.stringify(m.e.view(0)).length);
    }
    const { game } = m.e.t.state, { reason, winners } = m.e.over(); ends[reason] = (ends[reason] ?? 0) + 1;
    assert.ok(ENDS[reason], reason); assert.equal(winners.length, ENDS[reason].won ? 1 : 0, reason);
    assert.deepEqual({ ...replay(game.moves), end: game.end }, game); assert.ok(movesOf(game.moves).length <= LIMITS.plies);
    assert.deepEqual(chess.load(JSON.parse(JSON.stringify(chess.save(m.e.t.state)))), m.e.t.state);
  }
  if (process.env.AJEDREZ_PARTIDAS) console.log('#', ends, 'vista mayor', biggest);
});

it('el tope: una partida larguísima se para en tablas, y el mensaje no se pasa', () => {
  const m = table({ time: 'none' }), rnd = createRng('larga'); let n = 0;
  while (!m.e.over()) {
    const { pos } = m.e.t.state.game, all = legalMoves(pos), calm = all.filter((x) => !x.take && x.piece.toLowerCase() !== 'p'), pawns = all.filter((x) => !x.take && x.piece.toLowerCase() === 'p'), pool = pos.half > 40 && pawns.length ? pawns : calm.length ? calm : all;
    let one; for (let i = 0; i < 40; i++) { one = pool[Math.floor(rnd() * pool.length)]; const { state: after } = chess.act(m.e.t.state, m.e.t.clock.seat, one.promo ? { ...one, type: 'move', promo: 'q' } : { ...one, type: 'move' }); if (!chess.over(after) || after.closed) break; }
    m.e.act(m.e.t.clock.seat, { type: 'move', from: one.from, to: one.to, promo: one.promo && 'q' }, m.count.turnSeq); n++;
  }
  assert.deepEqual([m.e.over(), n, LIMITS.plies], [{ winners: [], reason: 'long' }, 600, 600]);
  assert.ok(JSON.stringify(m.e.view(0)).length < 3000, 'solo lo del juego y el reloj');
});
