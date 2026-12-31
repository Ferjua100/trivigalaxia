// Dibuja y adivina sobre el motor de verdad de las mesas (server/realtime/tables-lib/engine.js), con un reloj inventado: relojes, caídas, descansos y reinicios.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TIMES } from '../../shared/clasicos/dibuja/opciones.js';
import { SERVER, juego } from '../fixtures/dibuja-juego.js';
import { mesa } from '../mesas-kit.js';

const GAME = juego(), T = TIMES.normal, SEC = 1000;
/** `teams`: el equipo de cada asiento. */
function sala(n, { config = {}, seed = 'a' } = {}) {
  const m = mesa(GAME, n, { config, seed }), s = () => m.state();
  return Object.assign(m, {
    s, now0: m.now(), phase: () => (m.e.over() ? 'end' : s().phase), clock: (seat = null) => m.e.view(seat).clock, left: () => m.e.t.clock.endsAt - m.now(),
    say: (seat, text, n2 = s().n) => m.e.act(seat, { type: 'guess', n: n2, text }), right: (seat) => m.say(seat, s().card.w), ready() { for (const d of [...s().drawers]) if (s().phase === 'look') m.e.act(d, { type: 'ready', n: s().n }); return m; },
    ink(seat = s().drawers[0]) { m.e.act(seat, { type: 'ink', n: s().n, [SERVER]: true }); m.e.here(seat); return m; }, guesser: (k = s().turn) => s().teams[k].queue.find((i) => !s().drawers.includes(i)),
    /** Hasta un dibujo de una sola persona, con la ficha ya parada en su casilla. */
    alone() { for (let k = 0; k < 60; k++) { if (s().phase === 'look' && !s().all) return m.add(Math.max(0, m.left() - T.look)), m; if (s().phase === 'look') m.ready(); else if (s().phase === 'draw') m.right(m.guesser()); else m.add(m.left() + 1); } throw new Error('no llega'); },
  });
}

describe('el reloj', () => {
  it('diez segundos para mirar la palabra, o menos si está lista; un minuto para dibujar; y sigue el turno', () => {
    const m = sala(4).alone(), [d] = m.s().drawers; assert.deepEqual([m.clock().seat, m.clock().kind, m.left()], [d, 'look', T.look]); m.add(3 * SEC); m.ready(); assert.deepEqual([m.phase(), m.left()], ['draw', T.draw]);
    m.ink(); m.add(T.draw + 499); assert.equal(m.phase(), 'draw'); m.add(2); assert.equal(m.phase(), 'show'); assert.equal(m.clock().seat, null); const { turn } = m.s(); m.add(T.show + 1); assert.equal(m.phase(), 'look'); assert.equal(m.s().turn, 1 - turn);
    const k = sala(4).alone(); k.add(T.look + 501); assert.equal(k.phase(), 'draw', 'si no dice nada, empieza solo');
  });
  it('cambiar de palabra estrena los diez segundos; adivinar no toca el reloj de nadie', () => {
    const m = sala(4).alone(), [d] = m.s().drawers; m.add(8 * SEC); m.e.act(d, { type: 'change', n: m.s().n }); assert.equal(m.left(), T.look); m.ready().ink(); m.add(20 * SEC); const { endsAt } = m.clock(); m.say(m.guesser(), 'ricoaa'); m.say(m.guesser(), 'zzz'); assert.equal(m.clock().endsAt, endsAt);
  });
  it('el dado se tira solo, y el reloj siguiente espera a que la ficha llegue', () => {
    const m = sala(4).ready(); m.right(m.guesser()); assert.equal(m.phase(), 'roll'); m.add(T.roll + 1); assert.equal(m.phase(), 'look'); assert.ok(m.left() > T.look, 'la ficha aún está andando');
    const k = sala(4).ready(), who = k.guesser(); k.right(who); const n = k.s().n; assert.deepEqual(k.e.act(who, { type: 'roll', n }), { ok: true }); assert.deepEqual(k.e.act(who, { type: 'roll', n }), { ok: false, why: 'late' });
  });
  it('a dúo los dos minutos no paran al acertar', () => { const m = sala(2, { config: { mode: 'duo' } }).ready(); m.add(30 * SEC); const { endsAt } = m.clock(); m.right(1); m.right(1); assert.equal(m.clock().endsAt, endsAt); m.add(90 * SEC + 501); assert.equal(m.phase(), 'show'); assert.deepEqual(m.s().hits, [2, 0]); });
  it('las pistas salen a mitad y a los tres cuartos; todos contra todos, a mitad cambian los puntos', () => {
    const m = sala(4, { config: { help: 'on' } }).ready(); m.s().drawers.forEach((d) => m.ink(d)); m.add(T.half - 1); assert.equal(m.s().hint, 0); m.add(1); assert.equal(m.s().hint, 1); m.add(T.late - T.half); assert.equal(m.s().hint, 2); assert.equal(m.phase(), 'draw');
    const k = sala(4, { config: { mode: 'all', help: 'off' } }).ready().ink(); k.add(T.half); assert.equal(k.s().hint, 1);
  });
});

describe('lo que llega por la red', () => {
  it('tarde, no contesta al dibujo siguiente; y la primera raya no la puede mandar la pantalla', () => {
    const m = sala(4).alone().ready(), who = m.guesser(), n = m.s().n, { w } = m.s().card; m.add(T.idle - 1); assert.throws(() => m.e.act(m.s().drawers[0], { type: 'ink', n }), { code: 'validation' }); assert.deepEqual(m.s().inked, []);
    m.ink(); m.add(T.draw); m.add(T.show + 1); assert.deepEqual(m.say(who, w, n), { ok: false, why: 'late' });
  });
  it('lo que diga el cliente de si acierta no cuenta', () => { const m = sala(4).alone().ready(), out = m.e.act(m.guesser(), { type: 'guess', n: m.s().n, text: 'nada', verdict: 'right', word: 'una grosería' }); assert.deepEqual(out, { ok: true }); assert.equal(m.phase(), 'draw'); assert.ok(!JSON.stringify(m.e.takeNews()).includes('grosería')); });
  it('un intento de más no se le reparte a la mesa: solo contesta a quien lo escribe', () => { const m = sala(4).alone().ready(), who = m.guesser(); m.say(who, 'zzz'); const { seq } = m.count; assert.deepEqual(m.say(who, 'zzy'), { ok: true, verdict: 'no' }); assert.equal(m.count.seq, seq); });
  it('lo que ve cada cual cabe de sobra: con doce personas y con ocho palabras dichas, menos de 2,5 KB', () => {
    const m = sala(12, { config: { help: 'on' } }).alone().ready(); for (let k = 0; k < 9; k++) m.say(m.guesser(), `ricoa${'abcdefghi'[k]}`); for (const seat of [null, ...Array(12).keys()]) assert.ok(JSON.stringify(m.e.view(seat).state).length < 2500);
  });
});

describe('caídas y descansos', () => {
  it('se le cae internet mirando su palabra: a los quince segundos dibuja otra persona de su equipo', () => { const m = sala(6).alone(), [d] = m.s().drawers, { turn } = m.s(); m.e.drop(d); m.add(T.look + T.show - 1); assert.equal(m.s().drawers[0], d); m.add(1); assert.notEqual(m.s().drawers[0], d); assert.equal(m.s().turn, turn); });
  it('con el dibujo empezado, se le espera y su equipo puede seguir adivinando', () => { const m = sala(4).alone().ready().ink(), [d] = m.s().drawers; m.add(10 * SEC); m.e.drop(d); m.add(20 * SEC); assert.equal(m.phase(), 'draw'); m.e.back(d); assert.ok(m.left() >= T.draw - 10 * SEC, 'no ha perdido tiempo'); m.right(m.guesser()); assert.equal(m.phase(), 'roll'); });
  it('quien no toca nada pierde el lápiz a los veinte segundos y, a la segunda, descansa; al tocar, vuelve', () => {
    const m = sala(6, { seed: 'b' }).alone(), [d] = m.s().drawers; m.add(T.look + 501); m.add(T.idle + 1); assert.notEqual(m.s().drawers[0], d);
    for (let k = 0; k < 400 && !m.e.isResting(d) && !m.e.over(); k++) { const s = m.s(); if (s.phase === 'look' && !s.drawers.includes(d)) m.ready(); else if (s.phase === 'draw' && !s.drawers.includes(d)) { s.drawers.forEach((i) => m.ink(i)); m.add(m.left() + 501); } else m.add(SEC); }
    assert.ok(m.e.isResting(d)); assert.equal(m.s().people[d].away, true); m.e.here(d); assert.equal(m.s().people[d].away, false);
  });
  it('quien dibuja sin tocar «¡Lista!» no descansa, aunque no le acierten y no escriba nunca: cada raya dice que está', () => {
    const m = sala(3, { config: { mode: 'all', length: 'long' } }), drawn = [0, 0, 0]; for (let k = 0; k < 99 && !m.e.over(); k++) { const { phase, drawers: [d] } = m.s(); if (phase === 'draw') { drawn[d] += 1; m.ink(d); } m.add(m.left() + 501); }
    assert.deepEqual(drawn, [4, 4, 4]); assert.deepEqual([0, 1, 2].map((i) => m.e.isResting(i)), [false, false, false]);
  });
  it('si solo queda una persona, la mesa se para; al volver otra, sigue', () => { const m = sala(4).alone().ready().ink(); for (const i of [0, 1, 2]) m.e.drop(i); m.add(15 * SEC); assert.equal(m.e.phase(), 'paused'); m.e.back(1); assert.equal(m.e.phase(), 'playing'); });
});

describe('se reinicia el servidor', () => {
  it('a mitad de un dibujo: misma palabra, mismos equipos y el tiempo que quedaba', () => {
    const m = sala(4).alone().ready().ink(); m.add(25 * SEC); const before = JSON.stringify(m.s()), left = m.left(); m.restart(); for (let i = 0; i < 4; i++) m.e.back(i); assert.equal(m.e.phase(), 'playing'); assert.equal(JSON.stringify(m.s()), before); assert.equal(m.left(), left); m.right(m.guesser()); assert.equal(m.phase(), 'roll');
  });
});

describe('la última vuelta', () => {
  // aquí no se espera a nadie entre dibujo y dibujo: sin `alarm: true` en waiting(), el motor se olvidaría de la hora
  it('suena a los quince minutos', () => {
    const m = sala(4); for (let k = 0; k < 400 && !m.e.over() && m.now() - m.now0 < T.end.normal + 5000; k++) { m.ready(); m.add(5 * SEC); } assert.equal(m.s().ringing, true);
  });
});
