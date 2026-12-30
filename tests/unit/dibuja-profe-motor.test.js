// La mesa parada por el profe y lo que él manda (docs/DIBUJA.md §2.1): stop(), go() y command(), del motor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as R from '../../shared/clasicos/dibuja/reglas.js';
import { TABLE_TIMES } from '../../shared/clasicos/online.js';
import { SERVER, juego } from '../fixtures/dibuja-juego.js';
import { mesa } from '../mesas-kit.js';

const drawing = (m) => { while (m.state().phase !== 'draw') m.add(1000); return m; };
const left = (m) => m.e.view(null).clock;

test('parada por el profe: el tiempo no corre, no sigue sola aunque entre o salga gente, y al soltarla queda lo que quedaba', () => {
  const m = drawing(mesa(juego(), 4)), before = left(m).endsAt - m.now(), n = m.state().n;
  m.e.stop();
  assert.equal(m.e.phase(), 'paused');
  assert.equal(m.e.view(0).alone, null, 'no es «no queda nadie»: no se ofrece «Terminar aquí»');
  m.add(60_000);
  m.e.drop(2); m.add(10_000); m.e.back(2); m.add(5000);
  assert.equal(m.e.phase(), 'paused', 'que vuelva alguien no la suelta');
  assert.deepEqual([m.state().phase, m.state().n], ['draw', n]);
  assert.deepEqual(m.e.act(0, { type: 'guess', n, text: 'x' }), { ok: false, why: 'not_now' });
  m.e.stop();                                                    // dos veces es lo mismo
  m.e.go();
  assert.equal(m.e.phase(), 'playing');
  assert.ok(Math.abs(left(m).endsAt - m.now() - before) < 1000, `quedaban ${before} y quedan ${left(m).endsAt - m.now()}`);
  m.e.go();
  assert.equal(m.e.phase(), 'playing');
});

test('lo que se escribe en el último momento cuenta aunque la red tarde: medio segundo de cortesía, también en «¡Todos a la vez!», donde no es el turno de nadie', () => {
  for (const all of [true, false]) {
    const m = mesa(juego(), 4), team = (i) => m.state().teams.findIndex((t) => t.queue.includes(i)), ink = () => m.state().drawers.filter((d) => !m.state().inked.includes(d)).forEach((d) => m.e.act(d, { type: 'ink', n: m.state().n, [SERVER]: true }));
    const guesser = () => [0, 1, 2, 3].find((i) => !m.state().drawers.includes(i) && (m.state().all || team(i) === m.state().turn)), right = () => m.e.act(guesser(), { type: 'guess', n: m.state().n, text: m.state().card.w });
    for (let i = 0; i < 600 && !(m.state().phase === 'draw' && m.state().all === all); i++) { if (m.state().phase === 'draw') { ink(); right(); } m.add(500); }      // la primera es de todos: se acierta hasta caer en una de un equipo
    const { n } = m.state(), clock = left(m);
    assert.deepEqual([m.state().phase, m.state().all, clock.seat === null], ['draw', all, all]);
    ink();
    m.add(clock.endsAt - m.now() + 400);
    assert.deepEqual([m.state().phase, m.state().n], ['draw', n], 'el reloj ya está a cero en las pantallas');
    assert.equal(right().ok, true);
    assert.deepEqual([m.state().phase, m.state().log.at(-1).ok], ['roll', true], all ? 'todos a la vez' : 'un equipo');
  }
});

test('si se le olvida, sigue sola a los diez minutos; y con todo el mundo desconectado, parada, no se cierra', () => {
  const m = drawing(mesa(juego(), 4));
  m.e.stop();
  for (const i of [0, 1, 2, 3]) m.e.drop(i);
  assert.equal(m.add(TABLE_TIMES.emptyMs * 2), null, 'parada no cuenta que no hay nadie: han cerrado la tapa para mirar al profe');
  for (const i of [0, 1, 2, 3]) m.e.back(i);
  assert.equal(m.e.phase(), 'paused');
  m.add(TABLE_TIMES.stopMaxMs);
  assert.equal(m.e.phase(), 'playing');
  // y si nadie vuelve, se suelta y se cierra a los tres minutos de siempre
  const other = drawing(mesa(juego(), 4));
  other.e.stop();
  for (const i of [0, 1, 2, 3]) other.e.drop(i);
  assert.equal(other.add(TABLE_TIMES.stopMaxMs + TABLE_TIMES.emptyMs + 1000), 'empty');
});

test('parada, y se reinicia el servidor: vuelve parada, y al soltarla sigue donde estaba', () => {
  const m = drawing(mesa(juego(), 4)), before = left(m).endsAt - m.now(), n = m.state().n;
  m.e.stop();
  m.restart();
  for (const i of [0, 1, 2, 3]) m.e.back(i);
  m.add(TABLE_TIMES.restartWaitMs + 1000);
  assert.equal(m.e.phase(), 'paused');
  assert.equal(m.e.t.paused.why, 'teacher');
  m.e.go();
  assert.equal(m.e.phase(), 'playing');
  assert.equal(m.state().n, n);
  assert.ok(left(m).endsAt - m.now() >= before - 1000);
});

test('sin parar, el reinicio y quedarse a solas siguen como estaban', () => {
  const m = drawing(mesa(juego(), 4));
  m.restart();
  for (const i of [0, 1, 2, 3]) m.e.back(i);
  assert.equal(m.e.phase(), 'playing');
  const two = drawing(mesa(juego(), 2, { config: { mode: 'duo' } }));
  two.e.drop(1); two.add(10_000);
  assert.deepEqual([two.e.phase(), two.e.t.paused.why], ['paused', 'alone']);
  two.e.stop();
  assert.equal(two.e.t.paused.why, 'teacher', 'mientras la para el profe no cuenta que no hay nadie más');
  two.add(TABLE_TIMES.aloneMaxMs + 1000);
  assert.equal(two.e.over(), null);
  two.e.go();
  assert.equal(two.e.t.paused.why, 'alone');
  two.e.back(1);
  assert.equal(two.e.phase(), 'playing');
});

test('lo que manda el profe vale sin turno, jugando y con la mesa parada', () => {
  const m = drawing(mesa(juego(), 4)), { n, card, drawers } = m.state();
  m.e.command((state, rnd) => R.halt(state, rnd));
  assert.deepEqual([m.state().phase, m.state().n > n, m.state().card.w === card.w], ['look', true, false]);
  assert.notEqual(m.state().drawers[0], drawers[0], 'sigue otra persona');
  drawing(m);
  m.e.stop();
  const who = m.state().drawers[0];
  m.e.command((state, rnd) => R.takePencil(state, who, false, rnd));
  assert.ok(!m.state().drawers.includes(who), 'en «¡Todos a la vez!» los demás equipos siguen; en un turno normal, dibuja otra persona');
  assert.equal(m.e.phase(), 'paused');
  m.e.command((state) => R.ring(state));
  assert.equal(m.state().ringing, true);
  m.e.go();
  const { clock } = m.e.view(null);
  assert.ok(clock.endsAt - m.now() > 9000, `mirar la palabra, entero: ${clock.endsAt - m.now()}`);
  assert.throws(() => m.e.command(() => ({ error: 'not_now' })), { code: 'not_now' });
});

test('si con la mesa parada se van hasta quedar una persona, se acaba y no se queda parada para siempre', () => {
  const m = drawing(mesa(juego(), 4));
  m.e.stop();
  m.e.leave(1); m.e.leave(2); m.e.leave(3);
  assert.ok(m.e.over());
  assert.equal(m.e.phase(), 'finished');
  m.e.stop(); m.e.go();
  assert.equal(m.e.phase(), 'finished');
});
