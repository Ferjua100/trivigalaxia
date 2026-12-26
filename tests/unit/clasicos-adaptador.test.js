// La Última Carta en la base común de mesas: cada función del adaptador, con la mesa puesta a mano (server/realtime/tables-lib/games/cards.js,
// docs/CLASICOS.md §3, §4, §5.1 y §6). Las partidas enteras al azar están en clasicos-adaptador-partidas.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import cards from '../../server/realtime/tables-lib/games/cards.js';
import { createRng } from '../../server/lib/rng.js';
import * as R from '../../shared/clasicos/cartas.js';
import * as C from '../../shared/clasicos/calculo.js';

const rnd = createRng('adaptador');
const A = ['r1.1', 'g2.1', 'b3.1'], B = ['y4.1', 'g5.1', 'b6.1'], D = ['r8.1', 'y8.1', 'b9.1'];
const make = (n, config = {}, seats = {}) => {
  const { config: full, problem } = cards.config.merge(cards.config.defaults(), config);
  assert.equal(problem, null);
  return cards.create({ config: full, seats: Array.from({ length: n }, (_, i) => ({ base: 3, step: 2, ...seats[i] })), starter: 0 }, rnd).state;
};
/** Una mesa con esas manos y esa carta arriba. Le toca al asiento 0. `r`: lo que se cambie de la ronda; `deck`: el mazo entero, si importa. */
function table(hands, top, { config, seats, deck, ...r } = {}) {
  const s = make(hands.length, config, seats), used = [...hands.flat(), top];
  const round = { ...s.r, hands, pile: [top], deck: deck ?? R.deck().filter((id) => !used.includes(id)), color: R.card(top).color ?? 'red', turn: 0, dir: 1, dealer: hands.length - 1, phase: 'play', drawn: null, solving: null, doubt: null, debt: null, turns: 9, ...r };
  const ops = {};
  if (s.config.calc) hands.forEach((hand, i) => { for (const id of hand) if (R.card(id).number !== null) ops[id] = C.makeOp({ n: R.card(id).number, level: s.tracks[i].level, step: s.tracks[i].step }, rnd); });
  return { ...s, r: round, ops, sides: {} };
}
const calc = { calc: true };
const ok = (out) => { assert.ok(!out.error, out.error); return out; };
const act = (s, seat, type, more = {}) => cards.act(s, seat, { type, ...more }, rnd);
const play = (s, seat, card, more = {}) => ok(act(s, seat, 'play', { card, ...more })).state;
const answer = (s, right = true, more = {}) => { const { seat, card } = s.r.solving; return ok(act(s, seat, 'answer', { n: s.askN, value: right ? s.ops[card].result : s.ops[card].result + 1, ...more })); };
const types = (out) => out.events.map((e) => e.t);
const counts = (s) => s.r.hands.map((h) => h.length);
const lateOf = (s, seat) => cards.windows(s).find((w) => w.key.startsWith('late:') && w.seat === seat)?.key;

test('módulo puro: ni reloj, ni azar propio, ni base de datos, ni sala', () => {
  const src = readFileSync(new URL('../../server/realtime/tables-lib/games/cards.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(src, /\b(Date|Math\.random|process|setTimeout|crypto|node:)\b/);
  assert.deepEqual([...src.matchAll(/from '([^']+)'/g)].map((m) => m[1].split('/').at(-1)), ['cartas.js', 'calculo.js', 'online.js', 'opciones.js']);
});

test('empezar: empieza quien se dice; el nivel, el peldaño y lo que se resiste, de cada cual', () => {
  const s = make(3, calc, [{ base: 6, track: { base: 6, level: 5, step: 3, run: 2 } }, { base: 2, track: { base: 4, level: 4, step: 3 }, step: 1 }, { base: 1, step: 1, again: ['7+2'] }]);
  assert.deepEqual(s.tracks, [{ base: 6, level: 5, step: 3, run: 0 }, { base: 2, level: 2, step: 1, run: 0 }, { base: 1, level: 1, step: 1, run: 0 }], 'por dónde iba, si es de ese mismo nivel; si no, de nuevo');
  assert.deepEqual(s.again, [[], [], ['7+2']]);
  const first = new Set();
  for (let i = 0; i < 60; i++) { const { r } = cards.create({ config: cards.config.defaults(), seats: [{}, {}, {}], starter: null }, rnd).state; first.add((r.dealer + 1) % 3); }
  assert.equal(first.size, 3, 'sin decir nada, al azar');
  assert.equal(make(8).r.n, 8); assert.throws(() => make(7, calc)); assert.throws(() => make(1));
});

test('a quién se espera, para qué y cuánto; «Con calma», el doble, menos entre rondas y al pillar', () => {
  for (const [pace, k] of [['normal', 1], ['calm', 2]]) {
    const config = { pace };
    assert.deepEqual(cards.waiting(table([A, B], 'r7.1', { config })), { seat: 0, kind: 'play', ms: 20_000 * k });
    assert.deepEqual(cards.waiting(table([A, B], 'r7.1', { config, phase: 'drawn', drawn: 'r1.1' })), { seat: 0, kind: 'drawn', ms: 8000 * k });
    assert.deepEqual(cards.waiting(table([A, B], 'wwild.1', { config, phase: 'color' })), { seat: 0, kind: 'color', ms: 10_000 * k });
    assert.deepEqual(cards.waiting(table([A, B], 'w+4.1', { config, phase: 'doubt', turn: 1, doubt: { by: 0, guilty: true, color: 'red' } })), { seat: 1, kind: 'doubt', ms: 20_000 * k });
    const s = play(table([['r1.1', 'g2.1'], B], 'r7.1', { config: { pace, calc: true } }), 0, 'r1.1'), w = cards.waiting(s);
    assert.deepEqual(w, { seat: 0, kind: 'solve', ms: s.ops['r1.1'].seconds * 1000 * k, own: true });
    assert.deepEqual(cards.windows(answer(s).state).filter((x) => !x.quiet), [{ key: 'late:0:9', seat: 0, delayMs: 1300, graceMs: 1200, ms: 6000, hold: ['catch'], quiet: false }]);
    assert.equal(cards.alarmAt(s), 20 * 60_000); assert.equal(cards.alarmAt(make(2, config)), 15 * 60_000);
    const end = play(table([['r1.1'], B], 'r7.1', { config: { pace, match: 'three' } }), 0, 'r1.1');
    assert.deepEqual(cards.waiting(end), { seat: null, kind: 'between', ms: 12_000 });
  }
  assert.deepEqual(cards.windows(play(table([['rskip.1', 'g2.1'], B, D], 'r7.1', { config: calc }), 0, 'rskip.1')).map((w) => w.delayMs), [0], 'una especial no lleva operación: no hay «¡Bien!» que esperar');
});

test('jugadas que no valen: su error, y nada cambia', () => {
  const s = table([['r1.1', 'g2.1', 'wwild.1'], B], 'r7.1'), c = play(table([A, B], 'r7.1', { config: calc }), 0, 'r1.1');
  for (const [state, seat, type, more, error] of [
    [s, 1, 'draw', {}, 'not_your_turn'], [s, 1, 'play', { card: 'y4.1' }, 'not_your_turn'], [s, 0, 'play', { card: 'g2.1' }, 'not_playable'], [s, 0, 'play', { card: 'y4.1' }, 'not_playable'], [s, 0, 'play', { card: { id: 'r1.1' } }, 'not_playable'], [s, 0, 'play', {}, 'not_playable'],
    [s, 0, 'play', { card: 'wwild.1' }, 'color'], [s, 0, 'play', { card: 'wwild.1', color: 'pink' }, 'color'], [s, 0, 'keep', {}, 'not_now'], [s, 0, 'color', { color: 'red' }, 'not_now'], [s, 0, 'answer', { n: 0, value: 1 }, 'not_now'], [s, 0, 'accept', {}, 'not_now'], [s, 0, 'doubt', {}, 'not_now'],
    [s, 0, 'call', {}, 'not_now'], [s, 1, 'call', { window: 'late:1:3' }, 'late'], [s, 1, 'catch', { window: 'late:0:9' }, 'late'], [s, 1, 'catch', {}, 'late'], [s, 1, 'side', { n: 1, value: 2 }, 'late'], [s, 0, 'constructor', {}, 'not_now'], [s, 0, undefined, {}, 'not_now'],
    [c, 0, 'play', { card: 'g2.1' }, 'not_now'], [c, 0, 'draw', {}, 'not_now'], [c, 1, 'answer', { n: 1, value: 3 }, 'not_your_turn'], [c, 0, 'answer', { n: 2, value: 3 }, 'not_now'], [c, 0, 'answer', { value: 3 }, 'not_now'],
  ]) assert.deepEqual(act(state, seat, type, more), { error }, `${type} ${JSON.stringify(more)}`);
  for (const value of [undefined, null, '', '7', 1.5, -1, 100_000, NaN, [7], true]) assert.deepEqual(act(c, 0, 'answer', { n: 1, value }), { error: 'validation' }, `${JSON.stringify(value)} no gasta el intento`);
});

test('calcular bien: la carta hace lo suyo, y se apunta solo lo de la operación', () => {
  const s = play(table([A, B, D], 'r7.1', { config: calc }), 0, 'r1.1'), op = s.ops['r1.1'], view = cards.view(s, 0);
  assert.deepEqual([view.topOp, view.ask], [op.text, { n: 1, seat: 0, card: 'r1.1', text: op.text, mark: op.mark }]);
  assert.deepEqual([cards.view(s, 1).topOp, cards.view(s, 1).ask, cards.view(s, null).ask], [null, { n: 1, seat: 0, card: 'r1.1' }, { n: 1, seat: 0, card: 'r1.1' }]);
  const out = answer(s, true, { ms: 4321 });
  assert.deepEqual(out.notes, [{ t: 'calc', seat: 0, skill: op.skill, key: op.key, fact: op.fact ?? null, level: 3, op, ok: true, late: false, ms: 4321 }, { t: 'track', seat: 0, track: { base: 3, level: 3, step: 2, run: 1 } }]);
  assert.deepEqual([out.state.r.turn, counts(out.state), types(out)], [1, [2, 3, 3], ['solved', 'turn']]);
  assert.deepEqual(cards.showEvent(out.events[0], 0), { t: 'solved', seat: 0, ok: true, text: op.text, result: op.result, value: op.result });
  assert.equal(out.state.ops['r1.1'], undefined, 'ya no es de nadie');
  // lo que se ha tardado lo pone el servidor; un número raro no ensucia la media
  for (const [ms, want] of [[undefined, 0], [-5, 0], [1e12, op.seconds * 1000], ['9', 0]]) assert.equal(answer(s, true, { ms }).notes[0].ms, want);
});

test('fallar: roba 2, más fáciles; a los demás, solo que ha robado. Con la última, no se gana todavía', () => {
  const s = play(table([A, B, D], 'r7.1', { config: calc, deck: ['y1.1', 'y2.1', 'y3.1', 'g6.1', 'g7.1'] }), 0, 'r1.1'), op = s.ops['r1.1'], out = answer(s, false), solved = out.events[0];
  assert.deepEqual([out.state.r.turn, counts(out.state), types(out)], [1, [4, 3, 3], ['solved', 'draw', 'turn']]);
  assert.deepEqual(cards.showEvent(solved, 0), { t: 'solved', seat: 0, ok: false, text: op.text, result: op.result, value: op.result + 1, trick: C.trick(op) });
  for (const seat of [1, 2, null]) assert.deepEqual(cards.showEvent(solved, seat), { t: 'solved', seat: 0, ok: false });
  assert.deepEqual(out.state.tracks[0], { base: 3, level: 3, step: 1, run: 0 });
  for (const id of ['g6.1', 'g7.1']) { assert.ok(out.state.r.hands[0].includes(id)); assert.equal(out.state.ops[id].step, 1); }
  assert.deepEqual([out.state.ops['g2.1'], out.state.ops['b3.1']], [s.ops['g2.1'], s.ops['b3.1']], 'las que ya tenía no cambian');
  const last = play(table([['r1.1'], B], 'r7.1', { config: calc }), 0, 'r1.1');
  const bad = answer(last, false).state; assert.deepEqual([cards.over(bad), counts(bad), bad.r.turn], [null, [2, 3], 1]);
  const good = answer(last, true).state; assert.deepEqual(cards.over(good), { winners: [0], reason: 'empty' });
  assert.deepEqual(cards.over(play(table([['rskip.1'], B], 'r7.1', { config: calc }), 0, 'rskip.1')), { winners: [0], reason: 'empty' }, 'con una especial de última se gana sin calcular');
});

test('sin tiempo cuenta como fallo; sin conexión o descansando roba 2, pero no se apunta nada ni baja el peldaño', () => {
  const s = play(table([A, B, D], 'r7.1', { config: calc }), 0, 'r1.1'), op = s.ops['r1.1'];
  const late = cards.timeout(s, { seat: 0, absent: false }, rnd);
  assert.deepEqual([late.notes[0].ok, late.notes[0].late, late.notes[0].ms, late.notes[1].track.step], [false, true, op.seconds * 1000, 1]);
  assert.equal(cards.showEvent(late.events[0], 0).value, null);
  const summary = cards.summary(late.state, 0); assert.deepEqual([summary.calc.right, summary.calc.total, summary.calc.resisted.map((x) => x.key)], [0, 1, [op.key]]);
  for (const out of [cards.timeout(s, { seat: 0, absent: true }, rnd), cards.rest(s, 0, rnd)]) {
    assert.deepEqual([out.notes, counts(out.state), out.state.tracks[0], out.state.r.turn], [[], [4, 3, 3], s.tracks[0], 1]);
    assert.deepEqual(cards.summary(out.state, 0).calc, { right: 0, total: 0, list: [], resisted: [] });
    assert.deepEqual([out.events[0].t, out.events[0].ok, out.events[0].value], ['solved', false, null]);
  }
  assert.deepEqual(types(cards.rest(s, 0, rnd)), ['solved', 'draw', 'turn', 'rest']);
  assert.equal(cards.rest(s, 0, rnd).state.r.away[0], true);
});

test('el peldaño: tres seguidas suben, un fallo baja, y las cartas nuevas salen de donde va', () => {
  let s = table([['r1.1', 'r2.1', 'r3.1', 'r4.1', 'g1.1'], [...B, 'y9.1']], 'r7.1', { config: calc });
  for (const id of ['r1.1', 'r2.1', 'r3.1']) { s = answer(play(s, 0, id)).state; s = { ...s, r: { ...s.r, turn: 0 }, sides: {} }; }
  assert.deepEqual(s.tracks[0], { base: 3, level: 3, step: 3, run: 0 });
  const drawn = ok(act({ ...s, r: { ...s.r, deck: ['y1.1', 'y2.1', 'y5.1'] } }, 0, 'draw')).state; assert.equal(drawn.ops['y5.1'].step, 3);
  assert.equal(s.stats[0].best, 3); assert.deepEqual(cards.summary(s, 0).calcBy, [0, 0, 3, 0, 0, 0]);
  assert.deepEqual(cards.summary(s, 0).moments[0], { id: 'streak', n: 3, seat: 0 });
});

test('las que se le resisten vuelven a salir, y con dos veces bien quedan domadas', () => {
  // la del 7 con la tabla del 8: 7 × 8 y 8 × 7, que son la misma
  const config = { calc: true, kinds: ['tablas'] }, mine = () => { const s = table([['r7.2', 'r1.1', 'g1.1', 'g3.1'], [...B, 'y9.1']], 'r9.1', { config }); return { ...s, ops: { ...s.ops, 'r7.2': C.bank({ n: 7, level: 3, kind: 'tablas' })[1].find((o) => o.text === '7 × 8') } }; };
  const missed = answer(play(mine(), 0, 'r7.2'), false).state;
  assert.deepEqual([missed.again[0], missed.stats[0].hard], [['7x8'], { '7x8': 0 }]);
  let back = 0;
  for (let i = 0; i < 300; i++) { const s = ok(act({ ...missed, recent: [[], []], r: { ...missed.r, turn: 0, deck: ['g7.1'] } }, 0, 'draw')).state; if (s.ops['g7.1'].key === '7x8') back += 1; }
  assert.ok(back > 90, `ha vuelto ${back} de 300`);
  const again = (s) => answer(play({ ...s, sides: {}, r: { ...s.r, turn: 0, color: 'red', hands: s.r.hands.with(0, ['r7.2', ...s.r.hands[0]]) , pile: s.r.pile.filter((id) => id !== 'r7.2').concat('r9.2') }, ops: { ...s.ops, 'r7.2': mine().ops['r7.2'] } }, 0, 'r7.2')).state;
  const once = again(missed); assert.deepEqual([once.again[0], cards.summary(once, 0).calc.resisted.length], [['7x8'], 1]);
  const twice = again(once), end = cards.summary(twice, 0);
  assert.deepEqual([twice.again[0], end.calc.resisted, end.calc.right, end.calc.total], [[], [], 2, 3]);
  assert.deepEqual(end.moments.find((m) => m.id === 'tamed'), { id: 'tamed', n: 1, seat: 0, text: '7 × 8' });
  assert.deepEqual(cards.summary(twice, 1).moments.filter((m) => m.seat === 0), [], 'lo de cada cual, solo a cada cual');
});

test('«¿Y tú?»: una suya con el mismo número, una cada vez, y sigue abierta aunque la otra persona ya haya contestado', () => {
  const start = table([['r4.1', 'r5.1', 'g1.1'], [...B, 'y9.1'], D], 'r7.1', { config: calc, seats: [{ base: 6 }, { base: 2 }, { base: 4 }] });
  let s = play(start, 0, 'r4.1');
  assert.deepEqual(Object.keys(s.sides), ['1', '2']);
  for (const [seat, level] of [[1, 2], [2, 4]]) { const { n, op } = s.sides[seat]; assert.deepEqual([n, op.n, op.level], [1, 4, level]); assert.notEqual(op.key, s.ops['r4.1'].key); assert.deepEqual(cards.view(s, seat).side, { n: 1, text: op.text, mark: op.mark }); }
  assert.deepEqual([cards.view(s, 0).side, cards.view(s, null).side], [null, null]);
  assert.deepEqual(cards.windows(s).map((w) => [w.key, w.seat, w.quiet, w.ms, w.hold]), [1, 2].map((i) => [`side:${i}:1`, i, true, s.sides[i].op.seconds * 1000, []]));
  s = answer(s).state; assert.deepEqual(Object.keys(s.sides), ['2'], 'a quien le toca se le cierra; a quien no, no');
  const mine = s.sides[2].op, good = act(s, 2, 'side', { n: 1, value: mine.result }), bad = act(s, 2, 'side', { n: 1, value: mine.result + 1 });
  assert.deepEqual([good.quiet, good.notes, good.events, good.state.sides, cards.summary(good.state, 2).side], [{ right: true, result: mine.result }, [{ t: 'side', seat: 2, ok: true }], undefined, {}, 1]);
  assert.deepEqual([bad.quiet, bad.state.stats[2], bad.state.tracks[2], bad.state.again[2]], [{ right: false, result: mine.result }, s.stats[2], s.tracks[2], []], 'fallarla no se apunta en ningún sitio');
  assert.deepEqual([act(good.state, 2, 'side', { n: 1, value: 1 }), act(s, 2, 'side', { n: 2, value: 1 }), act(s, 2, 'side', { n: 1, value: 'x' })], [{ error: 'late' }, { error: 'late' }, { error: 'validation' }]);
  assert.deepEqual(cards.timeout(s, { window: 'side:2:1' }, rnd), { state: { ...s, sides: {} }, events: [] });
  // la siguiente pregunta no pisa la que tiene abierta
  s = play({ ...s, r: { ...s.r, color: 'yellow' } }, 1, 'y9.1'); assert.deepEqual(Object.entries(s.sides).map(([seat, x]) => [seat, x.n]), [['0', 2], ['2', 1]]);
  // se cierran al descansar, al irse y al acabar
  assert.deepEqual(Object.keys(cards.rest(s, 2, rnd).state.sides), ['0']); assert.deepEqual(Object.keys(cards.leave(s, 2, rnd).state.sides), ['0']);
  assert.deepEqual(answer(play(table([['r1.1'], B, D], 'r7.1', { config: calc }), 0, 'r1.1')).state.sides, {});
  assert.deepEqual(Object.keys(play(table([A, B, D], 'r7.1', { config: calc, away: [false, true, false] }), 0, 'r1.1').sides), ['2'], 'a quien descansa no se le pregunta');
  assert.deepEqual(play(table([['rskip.1', 'r1.1', 'g1.1'], B, D], 'r7.1', { config: calc }), 0, 'rskip.1').sides, {}, 'una especial no pregunta nada');
});

test('el 7 y el 0 de casa: tras cambiar de mano, operaciones nuevas del nivel de quien la recibe; si se falla, no hay cambio', () => {
  const o = { config: { calc: true, sevenZero: true }, seats: [{ base: 6 }, { base: 1 }, { base: 3 }] };
  const seven = play(table([['r7.2', 'g1.1', 'g2.1'], B, D], 'r7.1', o), 0, 'r7.2', { swapWith: 2 }), done = answer(seven).state;
  assert.deepEqual(done.r.hands, [D, B, ['g1.1', 'g2.1']]);
  assert.ok(D.every((id) => done.ops[id].level === 6) && ['g1.1', 'g2.1'].every((id) => done.ops[id].level === 3)); assert.deepEqual(B.map((id) => done.ops[id]), B.map((id) => seven.ops[id]), 'a quien no cambia, las suyas');
  const failed = answer(seven, false).state; assert.deepEqual([failed.r.hands[1], failed.r.hands[2]], [B, D]); assert.deepEqual(D.map((id) => failed.ops[id]), D.map((id) => seven.ops[id]));
  const zero = answer(play(table([['r0.1', 'g1.1', 'g2.1'], B, D], 'r7.1', o), 0, 'r0.1')).state;
  assert.deepEqual(zero.r.hands, [D, ['g1.1', 'g2.1'], B]); for (const [seat, level] of [[0, 6], [1, 1], [2, 3]]) for (const id of zero.r.hands[seat]) assert.equal(zero.ops[id].level, level);
  for (const swapWith of [99, -1, '1', null, { a: 1 }, 1.5, 0]) assert.deepEqual(answer(play(table([['r7.2', 'g1.1', 'g2.1'], B, D], 'r7.1', o), 0, 'r7.2', { swapWith })).state.r.hands[1], ['g1.1', 'g2.1'], 'lo que no es un asiento no rompe la mesa: con el siguiente');
  assert.equal(cards.view(seven, 1).next, null, 'con el 7 no se puede ir eligiendo');
});

test('el +4: quién miente no se sabe hasta que se duda, y los dos casos se ven iguales', () => {
  const lie = play(table([['w+4.1', 'r1.1', 'g2.1'], B, D], 'r7.1'), 0, 'w+4.1', { color: 'blue' }), truth = { ...lie, r: { ...lie.r, doubt: { ...lie.r.doubt, guilty: false } } };
  assert.deepEqual([lie.r.doubt.guilty, cards.waiting(lie)], [true, { seat: 1, kind: 'doubt', ms: 20_000 }]);
  for (const seat of [0, 1, 2, null]) { assert.equal(JSON.stringify(cards.view(lie, seat)), JSON.stringify(cards.view(truth, seat))); assert.deepEqual(cards.view(lie, seat).doubt, { by: 0, color: 'red' }); }
  for (const s of [lie, truth]) for (const out of [act(s, 1, 'accept'), cards.timeout(s, { seat: 1 }, rnd)]) { assert.deepEqual([types(out), counts(out.state), out.state.r.turn], [['draw', 'skipped', 'turn'], [2, 7, 3], 2]); }
  const hunted = act(lie, 1, 'doubt'), wrong = act(truth, 1, 'doubt');
  assert.deepEqual([hunted.events.map((e) => cards.showEvent(e, 2)), counts(hunted.state), hunted.state.r.turn, cards.summary(hunted.state, 1).counts.doubts], [[{ t: 'doubted', seat: 1, by: 0, ok: true }, { t: 'draw', seat: 0, n: 4, why: 'bluff' }], [6, 3, 3], 1, 1]);
  assert.deepEqual([types(wrong), counts(wrong.state), wrong.state.r.turn, cards.summary(wrong.state, 1).counts.doubts], [['doubted', 'draw', 'skipped', 'turn'], [2, 9, 3], 2, 0]);
  // se va quien lo echó, quien decide, o descansa
  assert.deepEqual([cards.waiting(cards.leave(lie, 0, rnd).state), counts(cards.leave(lie, 0, rnd).state)], [{ seat: 1, kind: 'play', ms: 20_000 }, [0, 3, 3]]);
  assert.deepEqual([cards.waiting(cards.leave(lie, 1, rnd).state).seat, cards.leave(lie, 1, rnd).state.r.doubt], [2, null]); assert.deepEqual(counts(cards.rest(lie, 1, rnd).state), [2, 7, 3]);
  // de última carta, sin turno en la última vuelta, acumulando y cuando quieras: no se pregunta
  assert.deepEqual([cards.over(play(table([['w+4.1'], B, D], 'r7.1'), 0, 'w+4.1'))], [{ winners: [0], reason: 'empty' }]);
  const lap = play(table([['w+4.1', 'r1.1', 'g2.1'], B, D], 'r7.1', { lap: [0, 2] }), 0, 'w+4.1', { color: 'blue' }); assert.equal(lap.r.phase, 'doubt', 'a quien le queda turno, sí');
  const done = play(table([['w+4.1', 'r1.1', 'g2.1'], B, D], 'r7.1', { lap: [0] }), 0, 'w+4.1', { color: 'blue' }); assert.deepEqual([cards.over(done).reason, counts(done)], ['clock', [2, 7, 3]]);
  assert.equal(play(table([['w+4.1', 'g1.1', 'g2.1'], B], 'r7.1', { config: { stack: true } }), 0, 'w+4.1', { color: 'blue' }).r.debt.n, 4);
  assert.equal(play(table([['w+4.1', 'r1.1', 'g2.1'], B, D], 'r7.1', { config: { freeFour: true } }), 0, 'w+4.1', { color: 'blue' }).r.phase, 'play');
});

test('el aviso de farol sale solo cuando de verdad se le puede cazar', () => {
  const hand = ['w+4.1', 'r1.1', 'g2.1'], bluff = (o, h = hand) => cards.view(table([h, B, D], 'r7.1', o), 0).you.bluff;
  assert.equal(bluff(), true); assert.equal(bluff({}, ['w+4.1', 'g7.1']), false, 'mismo número no es mismo color'); assert.equal(bluff({}, A), false);
  assert.equal(bluff({ config: { freeFour: true } }), false); assert.equal(bluff({ config: { stack: true } }), false); assert.equal(bluff({ lap: [0] }), false); assert.equal(bluff({ lap: [0, 1] }), true); assert.equal(bluff({ turn: 1 }), false);
});

test('avisar y pillar: cada olvido, su ventana; llegar tarde no es un error; el aviso cuenta si se queda con una', () => {
  let s = play(table([['r1.1', 'g2.1'], ['r3.1', 'y4.1'], D], 'r7.1'), 0, 'r1.1'); const first = lateOf(s, 0);
  assert.equal(first, 'late:0:9'); s = play(s, 1, 'r3.1'); assert.deepEqual([lateOf(s, 0), lateOf(s, 1)], ['late:0:9', 'late:1:10']);
  const caught = ok(act(s, 2, 'catch', { window: first })); assert.deepEqual([caught.events.map((e) => [e.t, e.seat, e.by ?? e.why]), counts(caught.state)], [[['caught', 0, 2], ['draw', 0, 'late']], [3, 1, 3]]);
  assert.equal(cards.summary(caught.state, 2).counts.caught, 1); assert.deepEqual(act(caught.state, 1, 'catch', { window: first }), { error: 'late' }); assert.deepEqual(act(s, 2, 'catch', { window: 'late:0:4' }), { error: 'late' }, 'un olvido de antes no vale para este');
  assert.deepEqual(act(s, 0, 'catch', { window: first }), { error: 'not_now' }, 'no puede pillarse a sí misma');
  const said = ok(act(s, 0, 'call', { window: first })); assert.deepEqual([types(said), said.state.r.called, lateOf(said.state, 0), lateOf(said.state, 1), cards.summary(said.state, 0).counts.calls], [['call'], [true, false, false], undefined, 'late:1:10', 1]);
  assert.deepEqual([lateOf(cards.timeout(s, { window: first }, rnd).state, 0), cards.timeout(s, { window: 'late:0:1' }, rnd)], [undefined, { state: s, events: [] }]);
  // avisar antes: cuenta al quedarse con una; si acaba robando, no
  const two = ok(act(table([['r1.1', 'g2.1'], B], 'r7.1', { deck: ['y1.1', 'y2.1'] }), 0, 'call')).state; assert.equal(cards.summary(two, 0).counts.calls, 0);
  const played = play(two, 0, 'r1.1'); assert.deepEqual([cards.summary(played, 0).counts.calls, lateOf(played, 0)], [1, undefined]); assert.equal(cards.summary(ok(act(two, 0, 'draw')).state, 0).counts.calls, 0);
  // calculando: con una en la mano se avisa desde el panel, y cuenta si se acierta
  const solving = ok(act(play(table([['r1.1', 'g2.1'], B], 'r7.1', { config: calc }), 0, 'r1.1'), 0, 'call')).state; assert.equal(cards.summary(solving, 0).counts.calls, 0);
  assert.equal(cards.summary(answer(solving).state, 0).counts.calls, 1); assert.equal(cards.summary(answer(solving, false).state, 0).counts.calls, 0);
});

test('jugadas propias: una por turno, y las del reloj no cuentan', () => {
  const acts = (s, seat = 0) => cards.summary(s, seat).acts, start = () => table([A, B, D], 'r7.1', { deck: ['y1.1', 'r2.1'] });
  const drawn = ok(act(start(), 0, 'draw')).state; assert.equal(acts(drawn), 1); assert.equal(acts(ok(act(drawn, 0, 'keep')).state), 1); assert.equal(acts(play(drawn, 0, 'r2.1')), 1);
  assert.equal(acts(cards.timeout(start(), { seat: 0 }, rnd).state), 0);
  const calcDone = answer(play(table([A, B], 'r7.1', { config: calc }), 0, 'r1.1')).state; assert.equal(acts(calcDone), 1);
  let s = play(table([['rskip.1', 'r1.1', 'g1.1'], B], 'r7.1'), 0, 'rskip.1'); s = play(s, 0, 'r1.1'); assert.equal(acts(s), 2, 'entre dos, el salta da otro turno');
});

test('entre rondas: se reparte otra; reparte quien va detrás; descansar, volver e irse cuentan para la siguiente', () => {
  const config = { match: 'three' }, end = play(table([['r1.1'], B, D, A.map((id) => id.replace('.1', '.2'))], 'r7.1', { config, dealer: 0 }), 0, 'r1.1');
  assert.deepEqual([cards.over(end), cards.view(end, 1).round, cards.roundKey(end)], [null, { n: 1, of: 3, scores: end.match.scores, winners: [0] }, 1]);
  const next = cards.timeout(end, { seat: null }, rnd); assert.deepEqual([next.state.roundN, next.state.r.dealer, counts(next.state).every((n) => n >= 7), types(next)[0], next.state.match.scores], [2, 1, true, 'deal', end.match.scores]);
  const resting = cards.rest(end, 1, rnd); assert.deepEqual([resting.events, resting.state.r.away], [[{ t: 'rest', seat: 1 }], [false, true, false, false]]);
  assert.equal(cards.timeout(resting.state, { seat: null }, rnd).state.r.away[1], true); assert.equal(cards.timeout(resting.state, { seat: null }, rnd).state.r.dealer, 2, 'quien descansa no reparte: si no, empezaría dos veces la misma persona');
  const back = cards.unrest(resting.state, 1); assert.deepEqual([back.events, back.state], [[{ t: 'back', seat: 1 }], end]);
  let s = cards.leave(end, 1, rnd).state; assert.equal(cards.over(s), null); assert.deepEqual([cards.timeout(s, { seat: null }, rnd).state.r.gone[1], counts(cards.timeout(s, { seat: null }, rnd).state)[1]], [true, 0]);
  s = cards.leave(s, 2, rnd).state; const alone = cards.leave(s, 3, rnd); assert.deepEqual([cards.over(alone.state), alone.events.at(-1)], [{ winners: [], reason: 'alone' }, { t: 'end', winners: [], reason: 'alone' }]);
  assert.deepEqual(act(end, 1, 'draw'), { error: 'not_now' }); assert.deepEqual(cards.alarm(end, rnd), { state: end, events: [] });
});

test('acabar: ganar, quedarse a solas, nadie puede, última vuelta; y lo que se cuenta', () => {
  const won = play(table([['wwild.1'], B, D], 'r7.1', { config: { match: 'one' } }), 0, 'wwild.1'), mine = cards.summary(won, 0);
  assert.deepEqual([cards.over(won), mine.counts, mine.leftCards, mine.table.counts, mine.calc, mine.table.rounds], [{ winners: [0], reason: 'empty' }, { calls: 0, caught: 0, doubts: 0, wildwins: 1 }, 0, [0, 3, 3], null, [{ winners: [0], points: [40, 0, 0] }]]);
  assert.equal(cards.summary(won, 1).counts.wildwins, 0); assert.deepEqual(cards.summary(won, null), { acts: 0, table: mine.table, moments: [{ id: 'wilds', n: 1 }] });
  const alone = cards.leave(cards.leave(table([A, B, D], 'r7.1'), 1, rnd).state, 2, rnd).state; assert.deepEqual([cards.over(alone), cards.summary(alone, 0).table.rounds, cards.summary(alone, 1).leftCards, cards.summary(alone, 0).leftCards], [{ winners: [], reason: 'alone' }, [], null, 3]);
  let s = table([['y1.1', 'y2.1'], ['g9.1', 'g8.1']], 'r7.1', { deck: [] }); s = ok(act(s, 0, 'draw')).state; s = ok(act(s, 1, 'draw')).state; assert.deepEqual(cards.over(s), { winners: [0], reason: 'stuck' });
  s = cards.alarm(table([A, ['y4.1'], D], 'r7.1', { deck: ['y1.1', 'y2.1', 'y3.1'] }), rnd); assert.deepEqual(s.events, [{ t: 'bell', turns: 3 }]); s = s.state; assert.deepEqual(cards.alarm(s, rnd), { state: s, events: [] });
  for (let k = 0; k < 3; k++) s = cards.timeout(s, { seat: k }, rnd).state; assert.deepEqual(cards.over(s), { winners: [1], reason: 'clock' });
  // tres rondas: gana la partida quien suma más, aunque la última sea de otra persona, y el comodín cuenta si se gana la partida
  const three = { ...play(table([['wwild.1'], B, D], 'r7.1', { config: { match: 'three' } }), 0, 'wwild.1') }; assert.equal(cards.summary(three, 0).counts.wildwins, 0, 'todavía no ha ganado');
  const last = play({ ...table([D, ['r1.1'], B], 'r7.1', { config: { match: 'three' }, turn: 1 }), match: { round: 2, scores: [300, 0, 0], wins: [2, 0, 0] }, stats: three.stats }, 1, 'r1.1');
  assert.deepEqual([cards.over(last), cards.summary(last, 0).counts.wildwins, cards.summary(last, 1).counts.wildwins], [{ winners: [0], reason: 'empty' }, 1, 0]);
});

test('la revancha la empieza la persona siguiente a la que empezó', () => {
  for (const n of [2, 3, 4]) for (let first = 0; first < n; first++) { const { state } = cards.create({ config: cards.config.defaults(), seats: Array(n).fill({}), starter: first }, rnd); assert.equal(cards.nextStarter(state), (first + 1) % n); }
  const s = cards.create({ config: cards.config.defaults(), seats: Array(4).fill({}), starter: 0 }, rnd).state; assert.equal(cards.nextStarter(cards.leave(s, 1, rnd).state), 2, 'sin contar a quien se ha ido');
});

test('mi mano, lo que puedo echar y lo que podrá el siguiente: solo a cada cual', () => {
  const s = play(table([['r4.1', 'g1.1', 'g2.1'], ['y4.1', 'r9.1', 'b2.1', 'w+4.1'], D], 'r7.1', { config: calc }), 0, 'r4.1');
  assert.deepEqual([0, 1, 2, null].map((seat) => cards.view(s, seat).next), [null, { cards: ['y4.1', 'r9.1', 'w+4.1'] }, null, null]);
  assert.deepEqual(cards.view(s, 1).you.hand.map((c) => [c.id, Object.keys(c.op ?? {})]), [['y4.1', ['text', 'mark', 'short', 'shortMark']], ['r9.1', ['text', 'mark', 'short', 'shortMark']], ['b2.1', ['text', 'mark', 'short', 'shortMark']], ['w+4.1', []]]);
  const drawn = ok(act(table([['g2.1', 'g3.1'], B], 'r7.1', { deck: ['r2.1'] }), 0, 'draw')); assert.deepEqual([cards.view(drawn.state, 0).you.drawn, cards.view(drawn.state, 1).you.drawn, cards.view(drawn.state, 1).phase], ['r2.1', null, 'drawn']);
  assert.deepEqual(cards.showEvent(drawn.events[0], 0), { t: 'draw', seat: 0, n: 1, why: 'turn' }, 'ni a quien roba: la ve en su mano'); assert.equal(cards.showEvent({ t: 'raro', r: s.r }, 0), null);
  // si descansan todos, quien vuelve no hereda la carta que robó otra persona
  const asleep = cards.rest(cards.rest(drawn.state, 1, rnd).state, 0, rnd).state; assert.deepEqual([cards.view(cards.unrest(asleep, 1).state, 1).you.drawn, cards.waiting(cards.unrest(asleep, 1).state)], [null, { seat: 1, kind: 'play', ms: 20_000 }]);
});
