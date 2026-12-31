// Dibuja y adivina · una partida por el cable, con el servidor y la base de mesas de verdad (docs/CLASICOS.md §5) y el montaje de tests/fixtures/dibuja-juego.js: palabras
// inventadas y sin tinta. Comprueba que las reglas encajan en la base sin tocarla: turnos, sueltas, lo que ve cada cual, irse, la revancha y el final.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import { C2S, LIMITS, S2C } from '../../shared/clasicos/online.js';
import { bank, juego } from '../fixtures/dibuja-juego.js';
import { FAST, act, ask, fails, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';

let srv;
const WORDS = bank(20), draw = { ...juego({ words: WORDS }), client: 1 };      // `client`: hoy ninguna pestaña es de la 3
const QUICK = { ...FAST, scale: 0.02, againMs: 60 };
before(async () => { srv = await startTableServer({ timings: QUICK, games: { draw }, extras: { draw: {} } }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });

const state = (code) => srv.room(code).engine.t.state;
const teamOf = (s, seat) => s.teams.findIndex((t) => t.queue.includes(seat));
/** Juegan hasta el final, o hasta que `stop` diga. `hit`: cuántas aciertan, de 0 a 1. Apunta qué palabra era cada dibujo. */
async function jugar(code, people, { hit = 0.8, rnd = createRng('red'), stop = () => false, words = new Map() } = {}) {
  const at = (seat) => people.find((who) => last(who).you.seat === seat);
  for (let k = 0; k < 50_000 && srv.room(code).phase === 'playing' && !stop(state(code)); k++) {
    const s = state(code), { n, phase } = s;
    words.set(n, s.card.w);
    if (phase === 'look') for (const seat of s.drawers) await act(at(seat), { type: 'ready', n });
    else if (phase === 'draw') {
      const teams = s.config.mode === 'teams' ? s.drawers.map((seat) => teamOf(s, seat)) : null, who = s.people.map((_, i) => i).filter((i) => !s.people[i].gone && !s.drawers.includes(i) && !s.got.some((x) => x.seat === i) && (!teams || teams.includes(teamOf(s, i))));
      const seat = who[Math.floor(rnd() * who.length)];
      if (rnd() < 0.5) await act(at(seat), { type: 'guess', n, text: rnd() < 0.5 ? WORDS.rico[Math.floor(rnd() * 20)].w : 'una groseria' });
      if (rnd() < hit) await act(at(seat), { type: 'guess', n, text: s.card.w }); else await until(at(seat), (m) => m.phase === 'finished' || m.state.n !== n || m.state.phase !== 'draw', { timeout: 9000 });
    } else if (phase === 'roll') await act(at(s.teams[s.turn].queue[0]), { type: 'roll', n });
    else { await sleep(3); await until(people[0], (m) => m.phase === 'finished' || m.state.n !== n || m.state.phase !== 'show', { timeout: 5000 }); }      // sin ceder el paso, el mensaje no llegaría nunca
  }
  return words;
}
/** Todo lo que le ha llegado a cada cual: ni la palabra antes de tiempo, ni lo que ha tecleado otra persona, ni un mensaje que no quepa. @returns {number} el más grande, jugando */
function revisar(people, words, max = LIMITS.roomBytes) {
  let big = 0;
  for (const who of people) for (const msg of who.ws.messages) {
    const text = JSON.stringify(msg);
    if (msg.t !== S2C.room || msg.game !== 'draw') continue;
    if (msg.phase !== 'finished') big = Math.max(big, Buffer.byteLength(text));
    assert.ok(Buffer.byteLength(text) <= (msg.phase === 'finished' ? LIMITS.finalBytes : max), `${text.length} letras`);
    assert.ok(!text.includes('groseria'));
    const s = msg.state;
    if (!s || msg.phase === 'finished' || s.drawers.includes(msg.you.seat) || s.you?.got || s.you?.secret || s.you?.knows || !['look', 'draw'].includes(s.phase)) continue;      // quien dibuja, quien ya la ha acertado, y quien la vio y ha soltado el lápiz
    assert.equal(s.word, null); assert.ok(!text.includes(`"${words.get(s.n)}"`), `${s.n}: ${words.get(s.n)}`);
  }
  return big;
}

describe('una partida por la red', () => {
  it('por equipos, entera: se gana en el marco, nadie recibe la palabra antes de tiempo, y todo cabe', async () => {
    const people = await srv.players(4), code = await srv.play(people[0], people.slice(1), { game: 'draw', config: { length: 'short', minutes: 25 } }), words = await jugar(code, people), end = await until(people[0], (m) => m.phase === 'finished');
    assert.equal(end.final.reason, 'goal'); assert.equal(end.final.winners.length, 2); assert.equal(end.state.end.reason, 'goal'); assert.ok(end.state.log.length >= 3); assert.equal(end.state.teams[end.state.end.team].at, end.final.len);
    const [paid] = srv.classics.calls.settle.slice(-1); assert.equal(paid.people.length, 4); assert.deepEqual(paid.winners, end.final.winners); assert.ok(paid.people.some((p) => p.acts > 0 && p.counts.guessed > 0));
    revisar(people, words);
  });
  it('con doce y siempre a la vez: la gente ya pesa 2 KB, así que el tope es el del ajedrez, 6 KB', async () => {
    const people = await srv.players(12), code = await srv.play(people[0], people.slice(1), { game: 'draw', config: { length: 'short', together: 'always', teams: 4 } }), words = await jugar(code, people);
    await until(people[0], (m) => m.phase === 'finished'); assert.ok(revisar(people, words, 6144) > 1000);
  });
  it('todos contra todos y a dúo acaban, cada cual con lo suyo', async () => {
    const three = await srv.players(3), a = await srv.play(three[0], three.slice(1), { game: 'draw', config: { mode: 'all', length: 'short' } }); revisar(three, await jugar(a, three)); assert.equal((await until(three[0], (m) => m.phase === 'finished')).final.reason, 'points');
    const two = await srv.players(2), b = await srv.play(two[0], two.slice(1), { game: 'draw', config: { mode: 'duo' } }); revisar(two, await jugar(b, two, { hit: 1 })); const end = await until(two[0], (m) => m.phase === 'finished'); assert.deepEqual([end.final.reason, end.final.winners], ['duo', []]); assert.ok(end.state.hits[0] + end.state.hits[1] > 0);
  });
  it('tarde, sin el lápiz o haciéndose pasar por el servidor: no vale', async () => {
    srv.hub.setTimings({ scale: 1 });
    const people = await srv.players(4), code = await srv.play(people[0], people.slice(1), { game: 'draw' }), s = state(code), at = (seat) => people.find((who) => last(who).you.seat === seat), [d] = s.drawers, other = [0, 1, 2, 3].find((i) => !s.drawers.includes(i));
    for (const [seat, move] of [[other, { type: 'ready', n: s.n }], [d, { type: 'ink', n: s.n }], [other, { type: 'guess', n: s.n, text: s.card.w }], [d, { type: 'guess', n: s.n + 1, text: s.card.w }], [d, { type: 'letters', n: s.n }]]) await ask(at(seat), C2S.act, { turnSeq: last(at(seat)).turnSeq, move });
    assert.deepEqual([state(code).phase, state(code).inked, state(code).got, state(code).ready], ['look', [], [], []]);
    srv.hub.setTimings(QUICK);
  });
  it('se va una persona a mitad: su mesa sigue, y quien se queda a solas cambia de equipo', async () => {
    const people = await srv.players(5), code = await srv.play(people[0], people.slice(1), { game: 'draw' }), s = state(code), alone = s.teams.find((t) => t.queue.length === 2).queue, gone = people.find((who) => last(who).you.seat === alone[0]);
    await ok(gone, C2S.leave); const rest = people.filter((who) => who !== gone), two = (now) => now.teams.every((t) => t.queue.length === 2), words = await jugar(code, rest, { hit: 0, stop: two }); assert.ok(two(state(code)));
    await jugar(code, rest, { hit: 0.9, words }); const end = await until(rest[0], (m) => m.phase === 'finished'); assert.ok(['goal', 'lap', 'tie'].includes(end.final.reason), end.final.reason); revisar(rest, words);
  });
  it('la revancha: equipos a suertes otra vez, y los mismos cuatro', async () => {
    const people = await srv.players(4), code = await srv.play(people[0], people.slice(1), { game: 'draw', config: { length: 'short' } }); await jugar(code, people, { hit: 1 }); await until(people[0], (m) => m.phase === 'finished');
    for (const who of people) await ok(who, C2S.again, { yes: true }); const next = await until(people[0], (m) => m.phase === 'playing' && m.state.n === 1); assert.deepEqual(next.state.teams.map((t) => t.seats.length), [2, 2]); assert.deepEqual(next.state.teams.map((t) => t.at), [0, 0]);
    await fails(people[0], C2S.again, { yes: true }, 'wrong_phase');
  });
});
