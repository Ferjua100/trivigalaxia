// Dibuja y adivina: las reglas (shared/clasicos/dibuja/reglas.js), sin red, sin reloj y sin pantalla.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import { BEST, EVENTS, LIMITS, MODES, MOMENTS, POINTS, TYPE_IDS, defaultConfig, squareAt } from '../../shared/clasicos/dibuja/opciones.js';
import * as R from '../../shared/clasicos/dibuja/reglas.js';
import { bank } from '../fixtures/dibuja-juego.js';

const WORDS = bank();
const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
/** Una partida que se maneja a mano. Cada paso comprueba que no se ha tocado lo que había y que el estado cabe en un JSON. */
function partida(n, { config = {}, seats = [], seed = 'a', starter = 0, words = WORDS, at = null, seen = [] } = {}) {
  const rnd = createRng(seed), full = { ...defaultConfig(), ...config }, g = { events: [], notes: [], quiet: null };
  const take = (out) => {
    assert.equal(out.error, undefined, out.error);
    if (out.state) { assert.deepEqual(JSON.parse(JSON.stringify(out.state)), out.state); g.s = freeze(out.state); }
    g.events = out.events ?? []; g.quiet = out.quiet ?? null; g.notes = out.notes ?? [];
    for (const e of g.events) assert.ok(EVENTS.includes(e.t), e.t);
    return g;
  };
  take(R.newGame({ config: full, words, starter, seen, seats: Array.from({ length: n }, (_, i) => ({ base: 4, ...seats[i] })) }, rnd));
  if (at) g.s = freeze({ ...structuredClone(g.s), teams: g.s.teams.map((t, k) => ({ ...t, queue: [...t.queue], at: at[k] ?? 0 })) });
  Object.assign(g, {
    act: (seat, type, more = {}) => take(R.act(g.s, seat, { type, n: g.s.n, ...more }, rnd)), error: (seat, type, more = {}) => R.act(g.s, seat, { type, n: g.s.n, ...more }, rnd).error,
    time: () => take(R.timeout(g.s, { seat: null }, rnd)), window: (key) => take(R.timeout(g.s, { window: R.windows(g.s).find((w) => w.key.startsWith(key)).key }, rnd)),
    leave: (seat) => take(R.leave(g.s, seat, rnd)), rest: (seat) => take(R.rest(g.s, seat, rnd)), back: (seat) => take(R.unrest(g.s, seat)), halt: (n) => take(R.halt(g.s, rnd, n)), pencil: (seat, on) => take(R.takePencil(g.s, seat, on, rnd)), ring: () => take(R.ring(g.s)),
    view: (seat, more) => R.viewOf(g.s, seat, more), end: () => g.s.end, team: (k) => g.s.teams[k].queue, of: (seat) => R.teamOf(g.s, seat), t: (type) => g.events.filter((e) => e.t === type),
    /** Todo el mundo, listo. */
    go() { for (const d of [...g.s.drawers]) if (g.s.phase === 'look') g.act(d, 'ready'); assert.equal(g.s.phase, 'draw'); return g; },
    ink() { for (const d of g.s.drawers) g.act(d, 'ink'); return g; },
    /** Alguien del equipo `k` (el que juega, si no se dice) que no dibuja. */
    guesser: (k = g.s.turn) => g.s.teams[k].queue.find((i) => !g.s.drawers.includes(i) && !g.s.people[i].away),
    /** Acierta ese equipo, y se tira el dado. */
    win(k = g.s.turn) { if (g.s.phase === 'look') g.go(); g.act(g.guesser(k), 'guess', { verdict: 'right' }); if (g.s.phase === 'roll') g.time(); return g; },
    /** No acierta nadie. */
    fail() { if (g.s.phase === 'look') g.go(); g.time(); assert.equal(g.s.phase, 'show'); return g.time(); },
  });
  return g;
}
const wrong = (word = null, verdict = 'no') => ({ verdict, word });

describe('lo que se dice de la racha y de quién acertó', () => {
  it('tras «Este no vale» ya no se dice que «la han acertado»; y en «¡Todos a la vez!» el dibujo recuerda qué equipo lo sacó', () => {
    const g = partida(4); g.win(); assert.equal(g.view(0).run.team, g.s.turn, 'viene de acertar'); g.go(); g.halt(g.s.n); assert.equal(g.view(0).run, null); assert.equal(g.s.log[0].team, g.s.turn);
  });
});

describe('por equipos, como siempre', () => {
  it('empieza un «¡Todos a la vez!»: una persona de cada equipo, la misma palabra, y quien antes acierta se lleva el turno', () => {
    const g = partida(4), { s } = g;
    assert.equal(s.phase, 'look'); assert.equal(s.all, true); assert.deepEqual(s.drawers.map(g.of).sort(), [0, 1]); assert.equal(R.waiting(s).seat, null);
    const [a, b] = s.drawers; assert.equal(g.view(a).word.w, g.view(b).word.w);
    g.act(a, 'ready'); assert.equal(g.s.phase, 'look'); g.act(b, 'ready'); assert.equal(g.s.phase, 'draw');
    const other = 1 - s.turn, who = g.guesser(other); g.act(who, 'guess', { verdict: 'right' });
    assert.equal(g.s.turn, other); assert.equal(g.s.phase, 'roll'); assert.deepEqual(g.t('right').map(({ seat, team, word }) => [seat, team, word]), [[who, other, s.card.w]]);
    g.act(who, 'roll'); const [roll] = g.t('roll'); assert.ok(roll.n >= 1 && roll.n <= 6); assert.deepEqual([roll.from, roll.to, g.s.teams[other].at], [0, roll.n, roll.n]); assert.equal(g.s.turn, other); assert.equal(g.s.phase, 'look');
  });
  it('si acierta, avanza y sigue, con otra persona dibujando; si no, pasa al otro equipo sin moverse', () => {
    const g = partida(6, { at: [1, 1] }); g.win();
    for (let k = 0; k < 4 && !g.end(); k++) { const { turn, drawers, all, teams } = g.s, before = teams[turn].at; if (all) { g.win(turn); continue; } assert.equal(drawers.length, 1); assert.equal(R.waiting(g.s).seat, drawers[0]); g.win(); assert.equal(g.s.turn, turn); assert.ok(g.s.teams[turn].at > before); if (!g.s.all) assert.notEqual(g.s.drawers[0], drawers[0]); }
    const { turn, teams } = g.s; g.go().time(); assert.deepEqual(g.t('show').map((e) => e.ok), [false]); g.time(); assert.equal(g.s.turn, 1 - turn); assert.deepEqual(g.s.teams.map((t) => t.at), teams.map((t) => t.at));
  });
  it('el lápiz va por turnos: nadie repite hasta que ha dibujado todo su equipo', () => {
    const g = partida(8, { seed: 'turnos', config: { length: 'long' } }), last = [[], []];
    for (let k = 0; k < 40 && !g.end(); k++) {
      for (const d of g.s.drawers) { const mine = last[g.of(d)]; assert.ok(!mine.slice(-3).includes(d), 'repite antes de tiempo'); mine.push(d); }
      if (k % 3) g.fail(); else g.win();
    }
    assert.ok(last.every((x) => new Set(x).size === 4));
  });
  it('el tipo de palabra lo dice la casilla', () => {
    const g = partida(4, { config: { length: 'long' } }); let seen = 0;
    for (let k = 0; k < 40 && !g.end(); k++) { const { turn, teams, type, all, len, types } = g.s, square = squareAt(teams[turn].at, { len, types, together: 'some' }); assert.equal(all, square.all); if (square.type) { assert.equal(type, square.type); seen++; } assert.ok(TYPE_IDS.includes(type)); assert.ok(g.s.card.w.startsWith(type)); if (k % 2) g.fail(); else g.win(); }
    assert.ok(seen > 5);
  });
  it('en «¡Todos a la vez!» sin que acierte nadie, el turno pasa al de detrás', () => { const g = partida(6, { config: { teams: 3 } }), { turn } = g.s; g.fail(); assert.equal(g.s.turn, (turn + 1) % 3); assert.deepEqual(g.s.teams.map((t) => t.at), [0, 0, 0]); });
  it('en la revancha salen primero las que no han salido, y luego las más viejas', () => {
    const words = { lista: Array.from({ length: 12 }, (_, i) => ({ w: `palabra${i}` })) }, first = partida(4, { words }), out = [first.s.card.w];
    while (out.length < 5) { first.fail(); out.push(first.s.card.w); }
    assert.deepEqual(first.s.seen, out); assert.ok(!JSON.stringify(first.view(first.guesser())).includes(out.at(-1)), 'y no se le cuenta a nadie');
    const again = partida(4, { words, seen: first.s.seen, seed: 'b' }), later = [again.s.card.w]; while (later.length < 12) { again.fail(); later.push(again.s.card.w); }
    assert.deepEqual(later.slice(7), out); assert.equal(new Set(later).size, 12); assert.equal(new Set(again.s.seen).size, 12);
  });
  it('las palabras no se repiten hasta que se acaban', () => {
    const g = partida(4, { config: { length: 'long' } }), seen = [];
    for (let k = 0; k < 60 && !g.end(); k++) { seen.push(g.s.card.w); g.fail(); }
    assert.equal(new Set(seen).size, seen.length);
  });
});

describe('ganar', () => {
  const near = (more = {}) => partida(4, { at: [26, 5], ...more });
  it('no hay que llegar justo, y con llegar no basta: hay que acertar la última, que es de todos a la vez', () => {
    const g = near(); g.win(0); assert.equal(g.s.teams[0].at, 27); assert.equal(g.end(), null); assert.equal(g.s.all, true); assert.equal(g.s.turn, 0);
    g.go().act(g.guesser(0), 'guess', { verdict: 'right' }); assert.deepEqual(R.over(g.s), { winners: [...g.team(0)].sort(), reason: 'goal' }); assert.equal(g.s.phase, 'end'); assert.equal(g.t('right').length, 1); assert.equal(g.t('end').length, 1);
  });
  it('si la acierta el otro equipo, tira y sigue; y quien espera en la meta puede ganar en cualquier «¡Todos a la vez!»', () => {
    const g = near(); g.win(0); g.win(1); assert.equal(g.end(), null); assert.equal(g.s.turn, 1); assert.ok(g.s.teams[1].at > 5);
    for (let k = 0; k < 30 && !g.end(); k++) { if (g.s.all) { g.go().act(g.guesser(0), 'guess', { verdict: 'right' }); break; } g.win(1); }
    assert.equal(g.end().team, 0);
  });
  it('si no la acierta nadie, a la siguiente vuelta otra vez', () => { const g = near(); g.win(0); g.fail(); assert.equal(g.end(), null); assert.equal(g.s.turn, 1); assert.equal(g.s.teams[0].at, 27); });
  it('después de acabar ya no cambia nada', () => {
    const g = near(); g.win(0); g.go().act(g.guesser(0), 'guess', { verdict: 'right' }); const { s } = g, rnd = createRng('z');
    assert.equal(g.error(0, 'guess', wrong()), 'not_now'); for (const out of [R.leave(s, 0, rnd), R.rest(s, 0, rnd), R.unrest(s, 0), R.halt(s, rnd), R.ring(s), R.takePencil(s, 0, false, rnd), R.timeout(s, { seat: null }, rnd)]) assert.equal(out.state, s);
  });
});

describe('la palabra no se escapa', () => {
  const knows = (g, seat, more) => JSON.stringify(g.view(seat, more)).includes(`"${g.s.card.w}"`);
  it('solo la ve quien dibuja, y el profe; al resto, y a quien mira, no les llega hasta que se enseña', () => {
    for (const config of [{}, { teams: 3 }, { mode: 'all' }]) {
      const g = partida(6, { config });
      for (const step of ['look', 'draw']) { assert.equal(g.s.phase, step); for (const seat of [null, 0, 1, 2, 3, 4, 5]) assert.equal(knows(g, seat), g.s.drawers.includes(seat)); assert.ok(knows(g, null, { teacher: true })); if (step === 'look') g.go(); }
      g.time(); for (const seat of [null, 0, 5]) assert.ok(knows(g, seat));
    }
  });
  it('lo que no es del banco no le llega a nadie: solo que lo está intentando, y una vez', () => {
    const g = partida(4, { at: [1, 1] }); g.win().go(); const who = g.guesser(); g.act(who, 'guess', wrong());
    assert.deepEqual(g.events, [{ t: 'try', seat: who, verdict: 'no' }]); assert.deepEqual(R.showEvent(g.events[0], g.s.drawers[0]), { t: 'try', seat: who }); assert.deepEqual(g.s.said, []);
    g.act(who, 'guess', wrong(null, 'near')); assert.deepEqual([g.quiet, g.events], [{ verdict: 'near' }, []]);
  });
  it('lo que sí es del banco lo ve la mesa, una vez, y «¡Casi!» solo quien lo ha escrito', () => {
    const g = partida(4, { at: [1, 1] }); g.win(); if (g.s.all) g.fail(); g.go(); const who = g.guesser(), other = g.guesser(1 - g.s.turn);
    g.act(who, 'guess', wrong('ricoaa', 'part')); assert.deepEqual(R.showEvent(g.events[0], who), { t: 'guess', seat: who, word: 'ricoaa', verdict: 'part' }); assert.deepEqual(R.showEvent(g.events[0], other), { t: 'guess', seat: who, word: 'ricoaa' });
    assert.deepEqual(g.view(null).said, [{ seat: who, w: 'ricoaa' }]); g.act(who, 'guess', wrong('ricoaa')); assert.deepEqual(g.quiet, { verdict: 'no' });
    for (let k = 0; k < 20; k++) g.act(who, 'guess', wrong(`rico${k}`)); assert.equal(g.s.said.length, LIMITS.saidEach);
  });
  it('el porqué de un «¡Casi!» es solo para quien lo escribe', () => {
    const g = partida(4, { at: [1, 1] }); g.win(); if (g.s.all) g.fail(); g.go(); const who = g.guesser(), mate = g.s.drawers[0];
    g.act(who, 'guess', { verdict: 'near', why: 'close', word: 'ricoaa' }); assert.deepEqual(R.showEvent(g.events[0], who), { t: 'guess', seat: who, word: 'ricoaa', verdict: 'near', why: 'close' }); assert.deepEqual(R.showEvent(g.events[0], mate), { t: 'guess', seat: who, word: 'ricoaa' });
    g.act(who, 'guess', { verdict: 'near', why: 'spelling' }); assert.deepEqual([g.quiet, g.events], [{ verdict: 'near', why: 'spelling' }, []]);
  });
  it('una que se acerca la ven los tuyos, que para eso son tu equipo; todos contra todos, nadie', () => {
    const near = { verdict: 'near', why: 'close', word: 'ricoaa' }, g = partida(4).go(), a = g.guesser(0); g.act(a, 'guess', near); assert.equal(g.view(g.team(0)[0]).said.length, 1); assert.equal(g.view(g.team(1)[0]).said.length, 0);
    const all = partida(4, { config: { mode: 'all' } }).go(), who = [0, 1, 2, 3].find((i) => !all.s.drawers.includes(i)); all.act(who, 'guess', near); assert.deepEqual([all.s.said, all.events], [[], [{ t: 'try', seat: who, verdict: 'near', why: 'close' }]]);
    all.act(who, 'guess', wrong('ricoab')); assert.equal(all.s.said.length, 1);
  });
  it('en «¡Todos a la vez!» lo que se dice solo lo ve su equipo; al enseñar la palabra, todo el mundo', () => {
    const g = partida(4).go(), a = g.guesser(0), b = g.guesser(1); g.act(a, 'guess', wrong('ricoaa'));
    assert.deepEqual(R.showEvent(g.events[0], g.team(0)[0]).word, 'ricoaa'); assert.deepEqual(R.showEvent(g.events[0], b), { t: 'try', seat: a }); assert.deepEqual(R.showEvent(g.events[0], null), { t: 'try', seat: a });
    assert.equal(g.view(g.team(0)[0]).said.length, 1); assert.equal(g.view(b).said.length, 0); assert.equal(g.view(null).said.length, 0); assert.equal(g.view(null, { teacher: true }).said.length, 1); g.time(); assert.equal(g.view(b).said.length, 1);
  });
  it('si la dice en el otro idioma, se le contesta solo a quien la ha dicho: enseñarla sería chivarla', () => {
    const g = partida(4).go(), who = g.guesser(0); g.act(who, 'guess', wrong('ricoaa', 'lang')); assert.deepEqual(g.events, [{ t: 'try', seat: who, verdict: 'lang' }]); g.act(who, 'guess', wrong(g.s.card.w, 'near')); assert.deepEqual([g.quiet, g.events, g.s.said], [{ verdict: 'near' }, [], []]);
  });
  it('quien dibuja no escribe, y un intento que llega tarde no contesta al dibujo siguiente', () => {
    const g = partida(4).go(); assert.equal(g.error(g.s.drawers[0], 'guess', { verdict: 'right' }), 'not_now'); const who = g.guesser(), { n } = g.s; g.fail(); g.go();
    assert.equal(R.act(g.s, who, { type: 'guess', n, verdict: 'right' }, createRng('x')).error, 'late');
  });
});

describe('mientras juegan los demás', () => {
  it('se puede adivinar en secreto: cuenta para ti, no mueve ninguna ficha y nadie lo sabe hasta que se enseña', () => {
    const g = partida(4, { at: [1, 1] }); g.win(); if (g.s.all) g.fail(); g.go(); const rival = g.guesser(1 - g.s.turn), mate = g.guesser(), at = g.s.teams.map((t) => t.at);
    assert.equal(g.view(rival).you.can.guess, 'secret'); assert.equal(g.view(mate).you.can.guess, 'play'); g.act(rival, 'guess', { verdict: 'right' });
    assert.deepEqual([g.quiet, g.notes, g.events], [{ verdict: 'right', secret: true }, [{ t: 'secret', seat: rival }], []]); assert.equal(g.s.phase, 'draw'); assert.equal(g.view(rival).you.secret, true);
    for (const seat of [mate, g.s.drawers[0], null]) assert.deepEqual([g.view(seat).also, JSON.stringify(g.view(seat)).includes('"secret":true')], [[], false]);
    assert.equal(g.error(rival, 'guess', wrong()), 'not_now'); g.time(); assert.deepEqual(g.t('show')[0].also, [rival]); assert.deepEqual(g.s.teams.map((t) => t.at), at); assert.equal(R.summary(g.s, rival).side, 1);
  });
  it('sus fallos no se enseñan a nadie', () => { const g = partida(4, { at: [1, 1] }); g.win(); if (g.s.all) g.fail(); g.go(); g.act(g.guesser(1 - g.s.turn), 'guess', wrong('ricoaa')); assert.deepEqual([g.quiet, g.events, g.s.said], [{ verdict: 'no' }, [], []]); });
});

describe('quien dibuja', () => {
  const alone = (n = 4, more = {}) => { const g = partida(n, { at: [1, 1], ...more }); g.win(); if (g.s.all) g.fail(); if (g.s.all) g.win(); assert.equal(g.s.all, false); return g; };
  it('puede cambiar de palabra una vez, antes de empezar, y el reloj vuelve a empezar', () => {
    const g = alone(), [d] = g.s.drawers, { card, type } = g.s; assert.equal(R.waiting(g.s).kind, 'look'); g.act(d, 'change'); assert.notEqual(g.s.card.w, card.w); assert.equal(g.s.type, type); assert.equal(R.waiting(g.s).kind, 'look2');
    assert.equal(g.error(d, 'change'), 'not_now'); assert.equal(g.view(d).you.can.change, false); g.go(); assert.equal(g.error(d, 'change'), 'late'); assert.equal(g.error(g.guesser(), 'ready'), 'late');
  });
  it('si no hace ni una raya, el lápiz pasa a otra persona de su equipo con otra palabra; si vuelve a pasar, pasa el turno', () => {
    const g = alone(6), { turn, drawers, card, log } = g.s; g.go().window('idle'); assert.equal(g.s.turn, turn); assert.notEqual(g.s.drawers[0], drawers[0]); assert.notEqual(g.s.card.w, card.w); assert.equal(g.s.phase, 'look'); assert.deepEqual(g.t('pencil'), [{ t: 'pencil', from: drawers[0], to: null }]);
    g.go().window('idle'); assert.equal(g.s.phase, 'show'); g.time(); assert.equal(g.s.turn, 1 - turn); assert.equal(g.s.idles, 0); assert.deepEqual(g.s.log, log, 'no cuentan como dibujos');
  });
  it('con una raya ya no se le quita', () => { const g = alone().go(); assert.ok(R.windows(g.s).some((w) => w.key.startsWith('idle'))); g.ink(); assert.ok(!R.windows(g.s).some((w) => w.key.startsWith('idle'))); assert.deepEqual(g.quiet, {}); });
  it('en «¡Todos a la vez!», sigue alguien de los suyos con la misma palabra, y quien la ha visto ya no la puede adivinar', () => {
    const g = partida(6).go(), { drawers, card } = g.s, [d] = drawers; g.act(drawers[1], 'ink'); g.window('idle'); const now = g.s.drawers.find((i) => !drawers.includes(i));
    assert.equal(g.of(now), g.of(d)); assert.equal(g.s.card.w, card.w); assert.equal(g.s.phase, 'draw'); assert.equal(g.error(d, 'guess', { verdict: 'right' }), 'not_now'); assert.equal(g.view(d).you.can.guess, null); assert.deepEqual(g.t('pencil'), [{ t: 'pencil', from: d, to: now }]);
  });
  it('en equipos de dos, no: hace falta alguien que adivine', () => { const g = partida(4).go(), { drawers } = g.s; g.window('idle'); assert.deepEqual(g.s.drawers, drawers); });
  it('si se le cae internet mirando su palabra, no se espera más de un rato', () => { const g = alone(6), { drawers, turn } = g.s; g.window('absent'); assert.equal(g.s.turn, turn); assert.notEqual(g.s.drawers[0], drawers[0]); });
  it('«Prefiero adivinar»: no le llega el lápiz, salvo que no haya nadie más', () => {
    const g = partida(4, { seats: [{ draws: false, team: 0 }, { team: 1 }, { team: 0 }, { team: 1 }] }); for (let k = 0; k < 12; k++) { assert.ok(!g.s.drawers.includes(0)); g.fail(); }
    g.act(2, 'draws', { on: false }); let seen = false; for (let k = 0; k < 8; k++) { seen ||= g.s.drawers.includes(0); g.fail(); } assert.ok(seen);
  });
});

describe('«¡Sin letras!»', () => {
  it('lo dice quien no dibuja; solo lo ve quien dibuja (y el profe), una vez por dibujo, sin decir quién ha sido y sin quitar nada', () => {
    const g = partida(4, { config: { mode: 'all' } }).go(), [d] = g.s.drawers, [a, b] = [0, 1, 2, 3].filter((i) => i !== d); assert.equal(g.error(d, 'letters'), 'late'); g.act(a, 'letters'); assert.deepEqual(R.showEvent(g.events[0], d), { t: 'letters', to: d });
    for (const seat of [a, b, null]) assert.deepEqual([R.showEvent(g.events[0], seat), g.view(seat).letters], [null, null]); assert.deepEqual(g.view(null, { teacher: true }).letters, [d]); g.act(b, 'letters'); assert.deepEqual([g.quiet, g.events], [{}, []]); assert.equal(g.s.phase, 'draw'); g.time().time(); assert.deepEqual(g.s.letters, []);
  });
  it('en «¡Todos a la vez!» es para quien dibuja en tu equipo, que es a quien ves', () => { const g = partida(6, { config: { teams: 3 } }).go(), who = g.guesser(1); g.act(who, 'letters'); assert.deepEqual(g.s.letters, [g.s.drawers.find((i) => g.of(i) === 1)]); });
});

describe('irse, no contestar y volver', () => {
  const four = (...teams) => teams.map((team) => ({ team }));
  it('se va quien dibuja: sigue el mismo equipo, con otra persona y otra palabra', () => {
    const g = partida(6, { at: [1, 1] }); g.win(); if (g.s.all) g.fail(); if (g.s.all) g.win(); const { turn, drawers, card } = g.s; g.go().leave(drawers[0]);
    assert.equal(g.s.turn, turn); assert.ok(!g.s.drawers.includes(drawers[0])); assert.notEqual(g.s.card.w, card.w); assert.equal(g.s.phase, 'look'); assert.equal(g.s.people[drawers[0]].gone, true);
  });
  it('uno contra tres: se pasa quien acaba de dibujar, y vuelven a ser dos y dos', () => {
    const g = partida(5, { seats: four(0, 0, 0, 1, 1) }); g.leave(3); let moved = null; for (let k = 0; k < 6 && !moved; k++) { g.fail(); [moved] = g.t('move'); }
    assert.equal(moved.team, 1); assert.deepEqual(g.s.teams.map((t) => t.queue.length), [2, 2]); assert.equal(g.end(), null);
  });
  it('uno contra dos: siguen los tres juntos hasta el marco, desde la casilla más adelantada, y nadie pierde', () => {
    const g = partida(4, { seats: four(0, 0, 1, 1), at: [4, 13] }); g.leave(2); for (let k = 0; k < 6 && !g.s.solo; k++) g.fail(); assert.ok(g.s.solo); assert.equal(g.s.teams.filter((t) => !t.out).length, 1); assert.equal(g.s.teams.find((t) => !t.out).at, 13); assert.equal(g.s.all, false);
    for (let k = 0; k < 60 && !g.end(); k++) g.win(); assert.deepEqual(R.over(g.s), { winners: [], reason: 'together' });
  });
  it('con tres equipos, quien se queda a solas entra en el que va último', () => {
    const g = partida(6, { config: { teams: 3 }, seats: four(0, 0, 1, 1, 2, 2), at: [9, 3, 6] }); g.leave(4); let join = null; for (let k = 0; k < 9 && !join; k++) { g.fail(); [join] = g.t('join'); }
    assert.deepEqual(join, { t: 'join', team: 2, to: 1 }); assert.equal(g.of(5), 1); assert.equal(g.s.teams[2].out, true); assert.equal(g.end(), null);
  });
  it('se va un equipo entero: se la queda el otro; y si solo queda una persona, se acaba', () => {
    const g = partida(4, { seats: four(0, 0, 1, 1) }); g.leave(2).leave(3); assert.deepEqual(R.over(g.s), { winners: [0, 1], reason: 'gone' });
    const h = partida(3, { config: { mode: 'all' } }); h.leave(0).leave(1); assert.deepEqual(R.over(h.s), { winners: [2], reason: 'alone' });
  });
  it('a quien no contesta se le espera dos turnos de su equipo; si vuelve, todo sigue igual', () => {
    const g = partida(4, { seats: four(0, 0, 1, 1), config: { length: 'long' } }); g.rest(2); let waits = 0; for (let k = 0; k < 4 && waits < 2; k++) { g.fail(); waits += g.t('wait').length; assert.equal(g.s.solo, false); if (waits) assert.equal(g.s.turn, 0); }
    assert.equal(waits, 2); g.back(2); assert.equal(g.s.teams[1].waits, 0); g.fail(); assert.equal(g.s.turn, 1); assert.equal(g.s.solo, false);
    const h = partida(4, { seats: four(0, 0, 1, 1) }); h.rest(2); for (let k = 0; k < 8 && !h.s.solo; k++) h.fail(); assert.ok(h.s.solo); h.back(2); assert.equal(h.of(2), h.of(0), 'al volver, está con los demás');
  });
  it('se van las dos personas que dibujan a la vez: quienes quedan siguen juntas, y nadie sale en dos equipos', () => { const g = partida(4, { seats: four(0, 0, 1, 1) }).go(), [a, b] = g.s.drawers, stay = [0, 1, 2, 3].filter((i) => i !== a && i !== b); g.leave(a); assert.deepEqual(g.s.drawers, [b]); g.leave(b); assert.ok(g.s.solo); assert.deepEqual(g.s.teams.flatMap((t) => t.queue).sort(), stay); assert.ok(stay.includes(g.s.drawers[0])); assert.equal(g.s.phase, 'look'); });
  it('se va entero el equipo que cayó en un «¡Todos a la vez!»: los demás lo terminan, y luego le toca al de detrás', () => { const g = partida(6, { config: { teams: 3 } }).go(), { turn } = g.s; for (const i of [...g.team(turn)]) g.leave(i); assert.equal(g.s.phase, 'draw'); assert.equal(g.view(null).turn, null); g.time().time(); assert.equal(g.s.turn, (turn + 1) % 3); });
  it('en «¡Todos a la vez!» se va quien dibuja en un equipo de dos: los demás equipos siguen con el suyo', () => { const g = partida(6, { config: { teams: 3 } }).go(), [d] = g.s.drawers, { card } = g.s; g.leave(d); assert.equal(g.s.phase, 'draw'); assert.equal(g.s.drawers.length, 2); assert.equal(g.s.card.w, card.w); g.act(g.guesser(g.of(g.s.drawers[0])), 'guess', { verdict: 'right' }); assert.equal(g.s.phase, 'roll'); });
});

describe('la última vuelta', () => {
  const four = [{ team: 0 }, { team: 0 }, { team: 1 }, { team: 1 }];
  it('se acaba el dibujo que hay y cada equipo juega una vez más, sin seguir al acertar; gana quien va más lejos', () => {
    const g = partida(4, { seats: four, at: [7, 1] }); g.ring(); assert.deepEqual(g.events, [{ t: 'bell' }]); assert.equal(g.s.phase, 'look'); assert.equal(g.view(0).bell, true); const first = g.s.turn;
    g.win(first); assert.equal(g.s.turn, 1 - first); g.fail(); assert.equal(g.s.turn, first); g.fail(); assert.equal(g.end().reason, 'lap'); assert.equal(g.end().team, 0);
  });
  it('si empatan, uno más entre los que empatan; y si ahí no acierta nadie, ganan los dos', () => {
    const start = () => { const g = partida(6, { config: { teams: 3 }, seats: [0, 0, 1, 1, 2, 2].map((team) => ({ team })), at: [9, 9, 4] }); g.ring(); for (let k = 0; k < 4; k++) g.fail(); return g; };
    const g = start(); assert.deepEqual(g.s.tie, [0, 1]); assert.equal(g.s.all, true); assert.deepEqual(g.s.drawers.map(g.of), [0, 1]); g.go(); assert.equal(g.view(4).you.can.guess, 'secret'); g.act(g.guesser(1), 'guess', { verdict: 'right' }); assert.deepEqual(R.over(g.s), { winners: [2, 3], reason: 'lap' });
    const h = start(); h.fail(); assert.deepEqual(R.over(h.s), { winners: [0, 1, 2, 3], reason: 'tie' });
  });
  it('quien llega y acierta en la última vuelta gana como siempre', () => { const g = partida(4, { seats: four, at: [27, 27] }); g.ring(); g.win(); assert.equal(g.end().reason, 'goal'); });
});

describe('lo que puede hacer el profe', () => {
  it('parar un dibujo: no cuenta, no se guarda, y sigue el mismo equipo con otra persona', () => {
    const g = partida(6, { at: [1, 1] }); g.win(); if (g.s.all) g.fail(); if (g.s.all) g.win(); const { turn, drawers, card, log } = g.s; g.go().ink().halt(); assert.equal(g.s.turn, turn); assert.notEqual(g.s.drawers[0], drawers[0]); assert.notEqual(g.s.card.w, card.w); assert.deepEqual(g.s.log, log); assert.deepEqual(g.t('halt').map((e) => Object.keys(e)), [['t', 'n']]);
  });
  it('anular uno que ya han acertado: la ficha vuelve, no sale en la galería, y sigue el mismo equipo con otra persona', () => {
    const acertado = () => { const g = partida(6, { at: [1, 1], seed: 'letras' }); g.win(); while (g.s.all) g.fail(); g.go().ink(); return g; };
    const g = acertado(), { n, turn, drawers, card, run, points, stats } = g.s, at = g.s.teams.map((t) => t.at), who = g.guesser(); g.act(who, 'guess', { verdict: 'right' }); assert.equal(g.s.phase, 'roll'); assert.equal(g.view(null, { teacher: true }).halt, n); assert.equal(g.view(0).halt, null);
    const again = (h) => { assert.deepEqual(h.t('halt').map((e) => e.n), [n]); assert.deepEqual([h.s.phase, h.s.turn, h.s.teams.map((t) => t.at)], ['look', turn, at]); assert.ok(!h.s.log.some((x) => x.n === n)); assert.notEqual(h.s.drawers[0], drawers[0]); assert.notEqual(h.s.card.w, card.w); assert.deepEqual([h.s.run, h.s.points], [run, points]); assert.deepEqual(h.s.stats.map((x) => ({ ...x, acts: 0 })), stats.map((x) => ({ ...x, acts: 0 }))); assert.ok(h.s.stats[who].acts > stats[who].acts, 'haber jugado sí cuenta'); assert.deepEqual(h.view(null, { teacher: true }).aside, [{ n, seat: drawers[0], w: card.w }]); assert.equal(h.view(0).aside, null); };
    const h = acertado(); h.act(h.guesser(), 'guess', { verdict: 'right' }); h.halt(n); again(h);
    g.time(); assert.equal(g.s.phase, 'look'); assert.equal(g.s.n, n + 1); assert.notDeepEqual(g.s.teams.map((t) => t.at), at); const next = [...g.s.drawers]; g.halt(n); again(g); assert.ok(g.s.all || g.s.drawers[0] === next.find((i) => g.of(i) === turn), 'quien miraba ya la siguiente no pierde su vez');
    const late = acertado(); late.act(late.guesser(), 'guess', { verdict: 'right' }); late.time(); late.go(); const before = late.s; late.halt(n); assert.equal(late.s, before, 'tarde: no lo paga el siguiente');
    const miss = acertado(); miss.time(); assert.equal(miss.s.phase, 'show'); assert.equal(miss.view(null, { teacher: true }).halt, null, 'si no lo han acertado no hay nada que deshacer');
  });
  it('anular, en todos contra todos: los puntos de ese dibujo se van', () => {
    const g = partida(4, { config: { mode: 'all' } }), rest = () => [0, 1, 2, 3].filter((i) => !g.s.drawers.includes(i)); g.go().ink(); for (const i of rest()) g.act(i, 'guess', { verdict: 'right' }); assert.equal(g.s.phase, 'show'); assert.ok(g.s.points.some(Boolean)); g.halt(); assert.deepEqual([g.s.points, g.s.phase, g.s.log], [[0, 0, 0, 0], 'look', []]);
    const d = g.s.drawers[0]; g.go().ink(); g.act(rest()[0], 'guess', { verdict: 'right' }); g.halt(); assert.deepEqual(g.s.points, [0, 0, 0, 0], 'y si lo para a mitad, también'); assert.ok(!g.s.drawers.includes(d));
  });
  it('lo que queda a medias se guarda aparte para el profe, y solo si había algo dibujado', () => {
    const g = partida(6, { at: [1, 1] }); g.win(); while (g.s.all) g.fail(); const { n, drawers: [d], card } = g.s; g.go().ink(); g.pencil(d, false); assert.deepEqual(g.s.aside, [{ n, seat: d, w: card.w }]); g.go(); g.halt(); assert.equal(g.s.aside.length, 1);
    const all = partida(6), [one] = all.s.drawers, { n: first } = all.s; all.go().ink(); all.pencil(one, false); assert.deepEqual(all.s.aside, [{ n: first, seat: one, w: all.s.card.w }], 'también si otra persona sigue el mismo');
  });
  it('quitar el lápiz: sigue adivinando, no vuelve a dibujar y a los demás no se les dice', () => {
    const g = partida(6), [d] = g.s.drawers; g.pencil(d, false); assert.ok(!g.s.drawers.includes(d)); for (let k = 0; k < 14; k++) { assert.ok(!g.s.drawers.includes(d)); g.fail(); }
    assert.equal(g.view(d).you.pencil, false); for (const seat of [null, ...[0, 1, 2, 3, 4, 5].filter((i) => i !== d)]) assert.ok(!JSON.stringify(g.view(seat)).includes('"pencil":false'));
    g.pencil(d, true); let seen = false; for (let k = 0; k < 14; k++) { seen ||= g.s.drawers.includes(d); g.fail(); } assert.ok(seen);
  });
});

describe('todos contra todos', () => {
  const all = (n, more = {}) => partida(n, { ...more, config: { mode: 'all', ...more.config } }), others = (g) => g.s.people.map((_, i) => i).filter((i) => !g.s.drawers.includes(i));
  it('cada cual dibuja las mismas veces, por turnos, y gana quien más suma', () => {
    const g = all(4), seen = [0, 0, 0, 0]; for (let k = 0; !g.end(); k++) { const [d] = g.s.drawers; seen[d] += 1; g.go(); g.act(others(g)[0], 'guess', { verdict: 'right' }); g.time().time(); } assert.deepEqual(seen, [2, 2, 2, 2]);
    const top = Math.max(...g.s.points); assert.deepEqual(R.over(g.s), { winners: [0, 1, 2, 3].filter((i) => g.s.points[i] === top), reason: 'points' });
  });
  it('correr da un punto más y ya está; a quien dibuja, la última persona que lo pilla es la que más le da', () => {
    const g = all(5).go(), [d] = g.s.drawers, [a, b, c, e] = others(g); g.act(a, 'guess', { verdict: 'right' }); assert.deepEqual(R.showEvent(g.events[0], a), { t: 'got', seat: a, points: POINTS.guess.early }); assert.deepEqual(R.showEvent(g.events[0], b), { t: 'got', seat: a });
    g.window('half'); g.act(b, 'guess', { verdict: 'right' }); g.act(c, 'guess', { verdict: 'right' }); assert.equal(g.s.phase, 'draw'); assert.deepEqual([a, b, c, e].map((i) => g.s.points[i]), [3, 2, 2, 0]);
    const h = structuredClone(g.s); g.act(e, 'guess', { verdict: 'right' }); assert.equal(g.s.phase, 'show', 'lo tiene todo el mundo: no se espera'); assert.equal(g.s.points[d], POINTS.draw.every); assert.equal(R.timeout(h, { seat: d }, createRng('q')).state.points[d], POINTS.draw.half);
  });
  it('cada cual ve sus puntos y no los de los demás, tampoco al final', () => { const g = all(3).go(); g.act(others(g)[0], 'guess', { verdict: 'right' }); const v = g.view(others(g)[1]); assert.equal(v.you.points, 0); assert.ok(!JSON.stringify(v).includes('"points":3')); assert.equal(g.view(null).you, null); });
  it('quien ya la tiene no puede escribir más', () => { const g = all(4).go(), [a] = others(g); g.act(a, 'guess', { verdict: 'right' }); assert.equal(g.error(a, 'guess', wrong('ricoaa')), 'not_now'); assert.equal(g.view(a).you.can.guess, null); });
  it('quien prefiere no dibujar no sale perdiendo', () => {
    const g = all(4, { seats: [{}, { draws: false }] }); for (; !g.end();) { assert.notEqual(g.s.drawers[0], 1); g.go(); for (const i of others(g)) if (g.s.phase === 'draw') g.act(i, 'guess', { verdict: 'right' }); g.time(); } assert.deepEqual(g.s.points, [20, 18, 20, 20]);      // si todo el mundo acierta siempre, dos puntos de diferencia
  });
  it('a quien no contesta se le deja para el final; si se va quien faltaba por acertar, no se espera', () => {
    const g = all(4), [d] = g.s.drawers; g.window('absent'); assert.notEqual(g.s.drawers[0], d); assert.equal(g.s.todo.at(-1), d); g.go(); const [a, b, c] = others(g); g.act(a, 'guess', { verdict: 'right' }); g.act(b, 'guess', { verdict: 'right' }); g.leave(c); assert.equal(g.s.phase, 'show');
  });
  it('si suena la última vuelta, uno más; y si acaban de empezar, hasta tres: que nadie se quede sin su partida', () => {
    const g = all(8); g.ring(); assert.equal(g.view(0).left, 2); g.fail(); g.fail(); assert.equal(g.end(), null); g.fail(); assert.deepEqual([g.end().reason, g.s.log.length], ['points', 3]);
    const later = all(8); for (let k = 0; k < 4; k++) later.fail(); later.ring(); later.fail(); assert.equal(later.end(), null); later.fail(); assert.deepEqual([later.end().reason, later.s.log.length], ['points', 6]);
  });
  it('«Este no vale» mientras alguien mira su palabra: otra, y no pierde la vez', () => {
    const g = all(3), planned = g.s.todo.length, [d] = g.s.drawers, { w } = g.s.card; g.halt(g.s.n); assert.deepEqual([g.s.phase, g.s.drawers, g.s.todo.length], ['look', [d], planned]); assert.notEqual(g.s.card.w, w); assert.equal(g.t('halt').length, 1);
  });
  it('si nadie quiere dibujar, les toca igual: la partida no se acaba sin un solo dibujo', () => {
    const g = partida(3, { config: { mode: 'all' }, seats: [{ draws: false }, { draws: false }, { draws: false }] }); assert.deepEqual([g.end(), g.s.n, g.s.drawers.length], [null, 1, 1]);
    const seen = [0, 0, 0]; while (!g.end()) { seen[g.s.drawers[0]] += 1; g.fail(); } assert.equal(new Set(seen).size, 1); assert.ok(seen[0] > 0);
    const one = partida(3, { config: { mode: 'all' }, seats: [{ draws: false }, {}, { draws: false }] }); assert.deepEqual(one.s.drawers, [1]); one.leave(1); assert.equal(one.end(), null); assert.notEqual(one.s.drawers[0], 1);
  });
});

describe('a dúo', () => {
  it('«Este no vale» mientras se mira la tarjeta: otra palabra, y no se pierden los dos minutos', () => {
    const g = partida(2, { config: { mode: 'duo' } }), [d] = g.s.drawers; g.halt(g.s.n); g.halt(g.s.n); assert.deepEqual([g.end(), g.s.phase, g.s.drawers, g.s.todo], [null, 'look', [d], [1 - d]]);
    g.go().time().time(); assert.deepEqual(g.s.drawers, [1 - d]); g.halt(g.s.n); assert.equal(g.end(), null, 'tampoco a la segunda persona');
  });
  it('lo que se pasa no cuenta en el informe, y no echa de la galería a los acertados', () => {
    const g = partida(2, { config: { mode: 'duo' } }); g.go().ink(); const good = g.s.card.w; g.act(1, 'guess', { verdict: 'right' });
    for (let k = 0; k < 30; k++) g.act(0, 'pass'); assert.deepEqual(g.s.log.map((x) => x.w), [good], 'sin una raya, ni se apunta');
    for (let k = 0; k < 60; k++) { g.ink(); g.act(0, 'pass'); } assert.equal(g.s.log.length, LIMITS.log); assert.ok(g.s.log.some((x) => x.w === good && x.ok)); assert.deepEqual(R.report(g.s).words.map((x) => [x.w, x.ok]), [[good, true]]);
  });
  it('a quien su profe le ha quitado el lápiz no le toca dibujar, tampoco a dúo; si se lo devuelve a tiempo, sí', () => {
    const config = { config: { mode: 'duo' } }, one = partida(2, config), [d] = one.s.drawers; one.go().ink(); one.pencil(1 - d, false); one.time().time(); assert.equal(one.s.end?.reason, 'duo'); assert.ok(one.s.log.every((x) => x.drawers[0] === d));
    const two = partida(2, config), [e] = two.s.drawers; two.pencil(1 - e, false); two.pencil(1 - e, true); two.go().ink(); two.time().time(); assert.deepEqual([two.s.end, two.s.drawers], [null, [1 - e]]);
  });
  it('dos minutos cada persona: al acertar o al pasar sale otra sin parar el reloj; se cuentan entre las dos', () => {
    const g = partida(2, { config: { mode: 'duo' } }); assert.deepEqual(g.s.drawers, [0]); g.go(); const clock = R.waiting(g.s); assert.equal(clock.ms, 120_000);
    for (let k = 0; k < 3; k++) { const { card, n } = g.s; g.act(1, 'guess', { verdict: 'right' }); assert.notEqual(g.s.card.w, card.w); assert.equal(g.s.n, n + 1); assert.deepEqual(R.waiting(g.s), clock); }
    g.act(1, 'pass'); assert.equal(g.t('skip').length, 1); g.time(); assert.equal(g.s.phase, 'show'); g.time(); assert.deepEqual(g.s.drawers, [1]); g.go(); g.act(0, 'guess', { verdict: 'right' }); g.time().time();
    assert.deepEqual(g.s.hits, [3, 1]); assert.deepEqual(R.over(g.s), { winners: [], reason: 'duo' }); assert.equal(R.summary(g.s, 0).counts.duo, 4);
  });
  it('si una se va, se acaba; si no contesta, no se pierde nada', () => { const g = partida(2, { config: { mode: 'duo' } }).go(), { s } = g; g.rest(1); assert.equal(g.s.phase, 'draw'); assert.equal(g.s.card.w, s.card.w); g.back(1); g.leave(1); assert.equal(g.end().reason, 'alone'); });
});

describe('las ayudas', () => {
  const words = { rico: [{ w: 'Pingüino' }, { w: 'niño pequeño' }, { w: 'sol' }] };
  it('fichas: las letras justas, sin tildes y con su ñ, y dos o tres de más; nunca ya puestas en orden', () => {
    const rnd = createRng('fichas'); assert.deepEqual(R.boxesOf('niño pequeño'), [4, 7]); assert.deepEqual(R.boxesOf('coche-cama'), [5, 4]);
    for (const [word, letters] of [['Pingüino', 'PINGUINO'], ['sol', 'SOL'], ['cañón', 'CAÑON'], ['niño pequeño', 'NIÑOPEQUEÑO']]) for (let k = 0; k < 60; k++) {
      const tray = R.trayOf(word, rnd), left = [...tray]; for (const c of letters) { const at = left.indexOf(c); assert.ok(at >= 0, `${word}: falta ${c}`); left.splice(at, 1); } assert.equal(left.length, letters.length <= 5 ? 2 : 3); assert.ok(left.every((c) => !letters.includes(c))); assert.ok(!tray.join('').startsWith(letters));
    }
  });
  it('en 1.º y 2.º salen solas: huecos y fichas desde el principio y la primera letra a los tres cuartos; a los demás, nada', () => {
    const g = partida(4, { words, seats: [{ base: 1, how: 'tiles', team: 0 }, { base: 1, how: 'tiles', team: 0 }, { base: 5, team: 1 }, { base: 5, team: 1 }] }).go(), small = g.guesser(0), big = g.guesser(1), { w } = g.s.card;
    assert.deepEqual(g.view(small).clue.boxes, R.boxesOf(w)); assert.equal(g.view(small).clue.first, null); assert.ok(g.view(small).clue.tray.length > 3); assert.equal(g.view(big).clue, null); assert.equal(g.view(g.s.drawers[0]).clue, null); assert.equal(g.view(null).clue, null);
    g.window('half').window('late'); assert.equal(g.view(small).clue.first, w[0].toUpperCase()); assert.equal(g.view(big).clue, null); assert.equal(R.windows(g.s).filter((x) => /half|late/.test(x.key)).length, 0);
  });
  it('si las elige quien crea la partida, a los mayores les salen los huecos a mitad; apagadas, ni eso', () => {
    const g = partida(4, { words, config: { help: 'on' } }).go(), who = g.guesser(); assert.equal(g.view(who).clue, null); g.window('half'); assert.deepEqual(g.view(who).clue, { boxes: R.boxesOf(g.s.card.w), tray: null, first: null }); g.window('late'); assert.ok(g.view(who).clue.first);
    assert.equal(R.windows(partida(4, { words, config: { help: 'off' }, seats: [{ base: 1 }] }).go().s).filter((x) => /half|late/.test(x.key)).length, 0);
  });
  it('dejar las fichas se puede siempre; pedirlas, solo con ayudas', () => { const g = partida(4, { seats: [{ base: 2, how: 'tiles' }, {}, {}, {}] }); g.act(0, 'how', { how: 'write' }); assert.equal(g.view(0).you.how, 'write'); g.act(0, 'how', { how: 'tiles' }); assert.equal(g.error(1, 'how', { how: 'tiles' }), 'not_now'); assert.equal(g.error(1, 'how', { how: 'x' }), 'validation'); });
});

describe('al final', () => {
  it('los dibujos no dicen de quién son (solo el tuyo) y llevan lo que se dijo por el camino', () => {
    const g = partida(4, { at: [27, 27] }).go(), who = g.guesser(0); for (const w of ['ricoaa', 'ricoab', 'ricoac']) g.act(who, 'guess', wrong(w)); const { drawers } = g.s; assert.equal(g.view(0).log, null); g.act(who, 'guess', { verdict: 'right' });
    const [one] = g.view(drawers[0]).log; assert.deepEqual([one.said, one.mine, one.ok], [['ricoaa', 'ricoab', 'ricoac'], true, true]); assert.deepEqual([one.drawers, one.tries], [drawers, 4]); assert.equal(g.view(who).log[0].mine, false);
    const x = R.summary(g.s, who); assert.deepEqual(x.moments.map((m) => m.id), ['last', 'together', 'guessed', 'mix']); assert.equal(x.moments.at(-1).seat, undefined); for (const m of x.moments) assert.ok(MOMENTS[m.id]);
  });
  it('«Lo mejor de la partida» es igual para toda la mesa: cuatro como mucho, de personas distintas, y siempre algo bueno', () => {
    const g = partida(6, { config: { teams: 3, length: 'short' }, seed: 'mejor' });
    for (let i = 0; !g.end() && i < 400; i++) {
      if (g.s.phase === 'look') { g.go(); continue; }
      if (g.s.phase !== 'draw') { g.time(); continue; }
      const seat = g.guesser(g.s.all ? i % 3 : g.s.turn); g.act(seat, 'guess', i % 4 ? wrong(`ricoa${i % 9}`) : { verdict: 'right', spent: 4000 + i });
    }
    const { best } = R.summary(g.s, 0).table; assert.deepEqual(R.summary(g.s, 3).table.best, best); assert.ok(best.length >= 2 && best.length <= 4, JSON.stringify(best));
    for (const one of best) { assert.ok(BEST[one.id], one.id); assert.ok(one.id === 'mix' ? one.seat === null && one.said.length >= 2 : one.n >= 1); }
    const who = best.map((x) => x.seat).filter((x) => x !== null); assert.equal(new Set(who).size, who.length); assert.equal(best[0].id, 'fast'); assert.ok(best[0].n <= LIMITS.quick);
  });
  it('al profe, qué palabras se han entendido y cuánto ha jugado cada cual: nunca de quién era un dibujo ni quién falla', () => {
    const g = partida(4, { at: [27, 5] }); g.fail(); g.win(1); while (!g.end()) { if (g.s.all) g.win(0); else g.fail(); } const x = R.report(g.s); assert.deepEqual(Object.keys(x), ['words', 'acts']); for (const w of x.words) assert.deepEqual(Object.keys(w), ['w', 'type', 'ok']); assert.equal(x.words[0].ok, false); assert.equal(x.words.at(-1).ok, true); assert.equal(x.acts.length, 4);
  });
  it('con cuarenta dibujos cabe de sobra en lo que puede llevar un final', () => { const g = partida(12, { config: { length: 'long' } }); for (let k = 0; k < 45; k++) { g.go(); const who = g.guesser(); for (let j = 0; j < 7; j++) g.act(who, 'guess', wrong(`hacera${'abcdefg'[j]}`)); g.time().time(); } g.leave(0); while (!g.end()) g.win(); assert.equal(g.s.log.length, LIMITS.log); assert.ok(JSON.stringify(g.view(1)).length < 9000, `${JSON.stringify(g.view(1)).length}`); });
  it('intentarlo muchas veces en el mismo dibujo cuenta una', () => { const g = partida(4).go(), who = g.guesser(0); for (let k = 0; k < 10; k++) g.act(who, 'guess', wrong()); assert.equal(R.summary(g.s, who).acts, 1); });
  it('la remontada: ganar habiendo ido a seis o más de la cabeza', () => { const g = partida(4, { at: [26, 20] }); g.win(0); g.win(1); g.s = freeze({ ...structuredClone(g.s), teams: structuredClone(g.s.teams).map((t, k) => (k === 1 ? { ...t, at: 27 } : t)) }); while (!g.end()) g.win(1); assert.equal(R.summary(g.s, g.team(1)[0]).counts.comeback, 1); assert.equal(R.summary(g.s, g.team(0)[0]).counts.comeback, 0); });
  it('para los logros se cuentan aparte las palabras de clase y las de inglés', () => { const of = (config) => { const g = partida(4, { config, at: [27, 27] }); g.go().act(g.guesser(0), 'guess', { verdict: 'right' }); const { class: lesson, english } = R.summary(g.s, g.team(0)[0]).counts; return [lesson, english]; }; assert.deepEqual([of({}), of({ words: 'class' }), of({ words: 'class', english: 'both' })], [[0, 0], [1, 0], [1, 1]]); });
  it('la revancha la empieza otro equipo, o la persona siguiente', () => { const g = partida(4); assert.notEqual(g.of(R.nextStarter(g.s)), g.of(0)); assert.equal(R.nextStarter(partida(3, { config: { mode: 'all' }, starter: 2 }).s), 0); });
});

describe('a lo loco', () => {
  it('acertar, fallar, irse, volver, parar y quitar lápices en cualquier orden: siempre acaba, y nunca en un estado imposible', () => {
    for (let k = 0; k < 40; k++) {
      const rnd = createRng(`loco-${k}`), mode = ['teams', 'teams', 'all', 'duo'][k % 4], { min, max } = MODES[mode], n = min + Math.floor(rnd() * (max - min + 1)), pick = (list) => list[Math.floor(rnd() * list.length)];
      const g = partida(n, { seed: `loco-${k}`, config: { mode, length: 'short', help: pick(['auto', 'on', 'off']) }, seats: Array.from({ length: n }, () => ({ base: 1 + Math.floor(rnd() * 6), draws: rnd() > 0.1 })) }); let steps = 0;
      for (; !g.end() && steps < 3000; steps++) {
        const seat = Math.floor(rnd() * n), r = rnd();
        if (r < 0.01) g.leave(seat); else if (r < 0.03) g.rest(seat); else if (r < 0.06) g.back(seat); else if (r < 0.065) g.halt(); else if (r < 0.075) g.pencil(seat, rnd() < 0.5); else if (r < 0.25) g.time();
        else { const out = R.act(g.s, seat, { type: pick(['ready', 'change', 'guess', 'guess', 'guess', 'roll', 'pass', 'ink', 'letters']), n: g.s.n, verdict: rnd() < 0.15 ? 'right' : 'no', word: null }, rnd); if (out.error) assert.ok(['late', 'not_now'].includes(out.error)); else if (out.state) g.s = freeze(out.state); }
        if (mode === 'teams') assert.deepEqual(g.s.teams.flatMap((t) => t.queue).sort((a, b) => a - b), g.s.people.map((p, i) => (p.gone ? -1 : i)).filter((i) => i >= 0));
        if (!g.end()) assert.ok(R.waiting(g.s).ms > 0);
        if (['look', 'draw'].includes(g.s.phase)) assert.ok(g.s.drawers.length && g.s.drawers.every((i) => !g.s.people[i].gone));
      }
      assert.ok(g.end(), `${mode} ${n}`); assert.ok(g.end().winners.every((i) => !g.s.people[i].gone)); assert.ok(JSON.stringify(g.s).length < 64 * 1024);
    }
  });
});
