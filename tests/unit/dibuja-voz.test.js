// Dibuja y adivina «En voz alta» (docs/DIBUJA.md §3.3): su equipo lo dice y quien dibuja toca «¡La tienen!». Nadie escribe, el minuto sigue y se puede deshacer tres segundos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as R from '../../shared/clasicos/dibuja/reglas.js';
import { TIMES, defaultConfig, mergeConfig } from '../../shared/clasicos/dibuja/opciones.js';
import { bank, juego } from '../fixtures/dibuja-juego.js';
import { mesa } from '../mesas-kit.js';

const UNDO = TIMES.normal.undo;
const voz = (n, config = {}) => { const m = mesa(juego(), n, { config: { answer: 'voice', ...config } }); while (m.state().phase !== 'draw') m.add(500); return m; };
const R2 = (m, seat, type) => m.e.act(seat, { type, n: m.state().n });
/** Hace la primera raya de quien dibuja, como la hace el servidor al llegar tinta. */
const raya = (m) => { for (const seat of m.state().drawers) m.e.command((state, rnd) => { const out = R.act(state, seat, { type: 'ink', n: state.n }, rnd); return { state: out.state ?? state, events: [] }; }); return m; };
/** Hasta un turno normal, de un solo equipo. */
const normal = (m) => { while (m.state().all || m.state().phase !== 'draw') { if (m.state().phase === 'draw') { raya(m); R2(m, m.state().drawers[0], 'claim'); m.add(UNDO + 10); } else m.add(500); assert.equal(m.e.over(), null); } return raya(m); };

test('nadie escribe, no hay pistas, ni fichas ni secreto; todos contra todos es siempre escribiendo', () => {
  const m = voz(4, { help: 'on' }), { drawers, n } = m.state();
  for (const seat of [0, 1, 2, 3]) { const { you, clue } = m.e.view(seat).state; assert.deepEqual([you.can.guess, clue], [null, null]); assert.deepEqual(m.e.act(seat, { type: 'guess', n, text: 'x' }).ok, false); }
  assert.deepEqual(Object.keys(m.e.t.windows).filter((key) => /half|late/.test(key)), []);
  assert.ok(drawers.length === 2);
  const low = mesa(juego(), 4, { config: { answer: 'voice' } }); while (low.state().phase !== 'draw') low.add(500);
  for (const p of low.state().people) p.how = 'tiles';      // 1.º, o que se las ha puesto su profe
  for (const seat of [0, 1, 2, 3]) assert.equal(low.e.view(seat).state.clue, null, 'ni a quien tiene puestas las fichas');
  assert.equal(mergeConfig({ ...defaultConfig(), answer: 'voice' }, { mode: 'all' }).config.answer, 'write');
  assert.equal(mergeConfig(defaultConfig(), { answer: 'gritando' }).problem.field, 'answer');
});

test('«¡La tienen!» hace falta haber dibujado; el minuto sigue, y a los tres segundos avanza su equipo', () => {
  const m = normal(voz(4)), { drawers: [seat], n, turn } = m.state(), mate = m.state().teams[turn].queue.find((i) => i !== seat), rival = [0, 1, 2, 3].find((i) => i !== seat && i !== mate);
  assert.equal(R2(m, mate, 'claim').why, 'not_now');
  const { endsAt } = m.e.view(null).clock;
  assert.equal(m.e.view(seat).state.you.can.claim, true);
  assert.equal(R2(m, seat, 'claim').ok, true);
  assert.equal(m.e.view(null).clock.endsAt, endsAt, 'el minuto no se para');
  assert.deepEqual([m.e.view(seat).state.you.can.undo, m.e.view(rival).state.claims], [n, [seat]]);
  assert.equal(m.e.view(rival).state.word, null, 'la palabra todavía no la ve nadie');
  m.add(UNDO - 100); assert.equal(m.state().phase, 'draw');
  m.add(200); assert.equal(m.state().phase, 'roll');
  assert.ok(m.e.view(rival).state.word.w, 'los demás equipos la ven: se nota si alguien se equivoca');
  const { counts, acts } = R.summary(m.state(), mate);
  assert.deepEqual([counts.guessed, counts.understood, counts.types, counts.run, counts.together], [0, 0, [], 0, 0], 'lo dice una persona, no el juego: los aciertos no suman premios ni logros');
  assert.ok(acts >= 1, 'pero cuenta que ha jugado');
});

test('se puede deshacer; y si acaba el minuto con una dicha, vale', () => {
  const m = normal(voz(4)), { drawers: [seat], n } = m.state();
  R2(m, seat, 'claim'); m.add(1000);
  assert.equal(R2(m, seat, 'undo').ok, true);
  m.add(UNDO * 2);
  assert.deepEqual([m.state().phase, m.state().claims], ['draw', []]);
  assert.equal(R2(m, seat, 'undo').why, 'late');
  m.add(m.e.view(null).clock.endsAt - m.now() - 500);
  R2(m, seat, 'claim');
  m.add(1100);
  assert.deepEqual([m.state().phase, m.state().n, m.state().log.at(-1).ok], ['roll', n, true]);
});

test('en «¡Todos a la vez!» gana quien antes toca; si deshace, le vale a la segunda', () => {
  const m = raya(voz(6, { teams: 3 })), [a, b, c] = m.state().drawers;
  R2(m, b, 'claim'); m.add(1000); R2(m, c, 'claim'); m.add(1000);
  assert.deepEqual(m.state().claims.map((x) => x.seat), [b, c]);
  R2(m, b, 'undo'); m.add(500); assert.equal(m.state().phase, 'draw');
  R2(m, a, 'claim'); m.add(1600);
  assert.equal(m.state().phase, 'roll');
  assert.equal(R.teamOf(m.state(), c), m.state().turn);
});

test('a dúo, sale otra al momento con el mismo reloj, y deshacer la quita de la cuenta', () => {
  const m = raya(voz(2, { mode: 'duo' })), [seat] = m.state().drawers, { endsAt } = m.e.view(null).clock, first = m.state().n;
  R2(m, seat, 'claim');
  assert.deepEqual([m.state().phase, m.state().n, m.state().hits[0], m.e.view(null).clock.endsAt], ['draw', first + 1, 1, endsAt]);
  assert.equal(m.e.view(seat).state.you.can.undo, first);
  assert.equal(m.e.act(seat, { type: 'undo', n: first }).ok, true);
  assert.deepEqual([m.state().hits[0], m.state().log[0].ok], [0, false]);
  raya(m); R2(m, seat, 'claim'); m.add(UNDO + 10);
  assert.equal(m.e.act(seat, { type: 'undo', n: first + 1 }).why, 'late');
  assert.equal(m.state().hits[0], 1);
  assert.equal(R.summary(m.state(), 0).counts.duo, 0);
});

test('partidas enteras en voz alta, con gente que se va, vuelve y deshace: todas acaban, y el estado cabe en un JSON', () => {
  for (let k = 0; k < 40; k++) {
    const n = 2 + (k % 7), m = mesa(juego({ words: bank(20) }), n, { config: { answer: 'voice', mode: n < 4 ? 'duo' : 'teams', length: 'short' }, seed: `v${k}`, ...(n === 3 && { config: { answer: 'voice', mode: 'all', length: 'short' } }) });
    for (let i = 0; i < 3000 && !m.e.over(); i++) {
      const s = m.state(), seat = Math.floor(m.rnd() * n), r = m.rnd();
      if (s.phase === 'draw' && s.config.answer === 'voice') { raya(m); if (r < 0.3) R2(m, s.drawers[0], 'claim'); else if (r < 0.4) R2(m, s.drawers[0], 'undo'); }
      if (r > 0.995) m.e.leave(seat); else if (r > 0.98) m.e.drop(seat); else if (r > 0.95) m.e.back(seat);
      if (!m.e.over()) { assert.deepEqual(JSON.parse(JSON.stringify(m.state())), m.state()); m.add(1500); }
    }
    assert.ok(m.e.over(), `la partida ${k} no acaba`);
  }
});

test('eran cuatro en voz alta y para «¡Otra!» quedan tres: todos contra todos es escribiendo', async () => {
  const { default: draw } = await import('../../server/realtime/tables-lib/games/draw.js'), config = { ...defaultConfig(), answer: 'voice', teams: 2 };
  assert.deepEqual([draw.rematch(config, 3), draw.rematch(config, 4)].map((c) => [c.mode, c.answer]), [['all', 'write'], ['teams', 'voice']]);
  assert.deepEqual(['mode', 'answer', 'teams'].map((k) => draw.rematch(config, 2)[k]), ['duo', 'voice', 'auto']);
});
