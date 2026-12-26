// La baraja de 108 y sus reglas (shared/clasicos/cartas.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as K from '../../shared/clasicos/cartas.js';

const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = rng(1);
/** Una ronda puesta a mano: las manos, la de arriba y lo que se cambie. El resto de la baraja, en el mazo. */
function table(hands, top, patch = {}) {
  const used = [...hands.flat(), top], c = K.card(top);
  return { rules: { ...K.defaultRules(), ...patch.rules }, n: hands.length, hands, deck: patch.deck ?? K.deck().filter((id) => !used.includes(id)), pile: [top], color: c.color ?? 'red', dir: 1, turn: 0, dealer: hands.length - 1,
    phase: 'play', drawn: null, solving: null, doubt: null, debt: null, called: hands.map(() => false), late: [], gone: hands.map(() => false), away: hands.map(() => false), dry: 0, turns: 0, lap: null, winners: null, reason: null, ...patch.r };
}
const A = ['r1.1', 'g2.1', 'b3.1'], B = ['y4.1', 'g5.1', 'b6.1'], C = ['r8.1', 'y8.1', 'b9.1'];
const types = (events) => events.map((e) => e.t);

test('módulo puro', () => {
  const src = readFileSync(new URL('../../shared/clasicos/cartas.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(src, /^import|\b(document|window|process|Date|Math\.random)\b/m);
});
test('la baraja: 108 cartas distintas, las de siempre', () => {
  const all = K.deck(), count = (fn) => all.map(K.card).filter(fn).length;
  assert.equal(all.length, 108); assert.equal(new Set(all).size, 108);
  for (const color of K.COLORS) {
    assert.equal(count((c) => c.color === color), 25);
    assert.equal(count((c) => c.color === color && c.number === 0), 1);
    for (let n = 1; n <= 9; n++) assert.equal(count((c) => c.color === color && c.number === n), 2);
    for (const a of K.ACTIONS) assert.equal(count((c) => c.color === color && c.sign === a), 2);
  }
  assert.equal(count((c) => c.sign === 'wild'), 4); assert.equal(count((c) => c.sign === '+4'), 4);
  assert.equal(K.points('r7.1'), 7); assert.equal(K.points('r0.1'), 0); assert.equal(K.points('b+2.1'), 20); assert.equal(K.points('gskip.2'), 20); assert.equal(K.points('w+4.1'), 50); assert.equal(K.points('wwild.1'), 50);
});
test('qué se puede echar: color, número o símbolo; el +4 siempre, y acumulando solo sin ese color', () => {
  const r = table([['r1.1', 'g7.1', 'gskip.1', 'b3.1', 'wwild.1', 'w+4.1'], B], 'r7.1');
  assert.deepEqual(K.playable(r, 0), ['r1.1', 'g7.1', 'wwild.1', 'w+4.1']); assert.equal(K.bluffing(r, 0), true); assert.deepEqual(K.playable(r, 1), []);
  assert.match(K.whyNot(table([['r1.1', 'w+4.1'], B], 'g7.1', { rules: { stack: true }, r: { color: 'red' } }), 0, 'w+4.1'), /ninguna carta de color rojo/); assert.match(K.whyNot(r, 0, 'b3.1'), /color rojo o tener un 7/);
  assert.deepEqual(K.playable(table([['gskip.1', 'b3.1'], B], 'rskip.1'), 0), ['gskip.1']);
  assert.deepEqual(K.playable(table([['g7.1', 'w+4.1'], B], 'r7.1'), 0), ['g7.1', 'w+4.1']);          // mismo número, pero no el color: el +4 vale
  assert.ok(K.playable(table([['r1.1', 'w+4.1'], B], 'r7.1', { rules: { freeFour: true } }), 0).includes('w+4.1'));
});
test('un número pasa el turno; salta, +2 y +4 se lo quitan al siguiente; el cambio de sentido da la vuelta', () => {
  let o = K.play(table([A, B, C], 'r7.1'), 0, { card: 'r1.1' }, rnd); assert.equal(o.r.turn, 1); assert.equal(o.r.color, 'red'); assert.equal(o.r.hands[0].length, 2);
  o = K.play(table([['rskip.1', ...A], B, C], 'r7.1'), 0, { card: 'rskip.1' }, rnd); assert.equal(o.r.turn, 2);
  o = K.play(table([['r+2.1', ...A], B, C], 'r7.1'), 0, { card: 'r+2.1' }, rnd); assert.equal(o.r.turn, 2); assert.equal(o.r.hands[1].length, 5);
  o = K.play(table([['w+4.1', 'g1.1', 'g2.1'], B, C], 'r7.1', { rules: { freeFour: true } }), 0, { card: 'w+4.1', color: 'blue' }, rnd); assert.equal(o.r.turn, 2); assert.equal(o.r.hands[1].length, 7); assert.equal(o.r.color, 'blue');
  o = K.play(table([['rturn.1', ...A], B, C], 'r7.1'), 0, { card: 'rturn.1' }, rnd); assert.equal(o.r.turn, 2); assert.equal(o.r.dir, -1);
  assert.equal(K.play(table([['wwild.1', ...A], B], 'r7.1'), 0, { card: 'wwild.1' }, rnd).error, 'color');
  assert.equal(K.play(table([A, B], 'r7.1'), 1, { card: 'y4.1' }, rnd).error, 'not_your_turn'); assert.equal(K.play(table([A, B], 'r7.1'), 0, { card: 'g2.1' }, rnd).error, 'not_playable');
});
test('entre dos, el cambio de sentido y el salta dejan jugar otra vez', () => {
  for (const id of ['rturn.1', 'rskip.1', 'r+2.1']) assert.equal(K.play(table([[id, ...A], B], 'r7.1'), 0, { card: id }, rnd).r.turn, 0, id);
});
test('robar: una; si vale se puede echar o quedar; si no, pasa. Se puede robar aunque se tenga una buena', () => {
  let o = K.draw(table([A, B], 'r7.1', { deck: ['y1.1', 'y2.1'] }), 0, rnd); assert.equal(o.r.turn, 1); assert.equal(o.r.hands[0].length, 4);
  o = K.draw(table([A, B], 'r7.1', { deck: ['y1.1', 'r2.1'] }), 0, rnd); assert.equal(o.r.phase, 'drawn'); assert.deepEqual(K.playable(o.r, 0), ['r2.1']);
  assert.equal(K.play(o.r, 0, { card: 'r1.1' }, rnd).error, 'not_playable');
  assert.equal(K.keep(o.r, 0).r.turn, 1); assert.equal(K.play(o.r, 0, { card: 'r2.1' }, rnd).r.pile.at(-1), 'r2.1');
});
test('se acaba el mazo: se barajan las echadas menos la de arriba. Sin nada que robar, se pasa; si nadie puede, se acaba', () => {
  let r = table([A, B], 'r7.1', { deck: [], r: { pile: ['y1.1', 'y2.1', 'wwild.1', 'r7.1'] } });
  let o = K.draw(r, 0, rnd); assert.ok(types(o.events).includes('reshuffle')); assert.deepEqual(o.r.pile, ['r7.1']); assert.equal(o.r.deck.length + o.r.hands[0].length, 6);
  r = table([['y1.1', 'y2.1'], ['g9.1', 'g8.1']], 'r7.1', { deck: [] });
  o = K.draw(r, 0, rnd); assert.equal(o.r.turn, 1); o = K.draw(o.r, 1, rnd);
  assert.equal(o.r.phase, 'end'); assert.equal(o.r.reason, 'stuck'); assert.deepEqual(o.r.winners, [0]);           // mismas cartas: gana quien suma menos
});
test('avisar: antes o después de echar la penúltima; si te pillan, robas 2; pillar mal no cuesta', () => {
  const two = table([['r1.1', 'g2.1'], B, C], 'r7.1');
  let o = K.play(two, 0, { card: 'r1.1' }, rnd); assert.equal(o.r.late[0].seat, 0);
  assert.equal(K.catchLate(o.r, 0, 0, rnd).error, 'nobody_late');
  assert.equal(K.catchLate(o.r, 2, 0, rnd).r.hands[0].length, 3); assert.equal(K.call(o.r, 0).r.late.length, 0);
  const said = K.call(two, 0).r; o = K.play(said, 0, { card: 'r1.1' }, rnd); assert.equal(o.r.late.length, 0); assert.equal(o.r.called[0], true);
  assert.equal(K.catchLate(o.r, 1, 0, rnd).error, 'nobody_late');
  assert.equal(K.call(table([['y1.1', 'g2.1'], B], 'r7.1'), 0).error, 'nothing_to_call');                             // con dos y ninguna que valga
  o = K.draw({ ...said, deck: ['y9.1', 'y9.2'] }, 0, rnd); assert.equal(o.r.called[0], false);                          // avisó, pero ha robado: se borra
});
test('quien se libra: si vuelve a jugar sin que le pillen, ya no se puede. Que le toque no basta', () => {
  let r = K.play(table([['r1.1', 'g2.1'], B], 'r7.1', { deck: ['y1.1', 'y2.1', 'y3.1'] }), 0, { card: 'r1.1' }, rnd).r; assert.equal(r.late[0].seat, 0);
  r = K.draw(r, 1, rnd).r; assert.equal(r.turn, 0); assert.ok(K.isLate(r, 0), 'le vuelve a tocar, pero aún se le puede pillar'); assert.ok(K.canCall(r, 0));
  assert.equal(K.catchLate(r, 1, 0, rnd).r.hands[0].length, 3); r = K.draw(r, 0, rnd).r; assert.equal(r.late.length, 0, 'ya ha vuelto a jugar');
});
test('el +4 de la caja: se cree (4), se duda con razón (4 a quien lo echó) o sin ella (6)', () => {
  const honest = () => K.play(table([['w+4.1', 'g1.1', 'g2.1'], B, C], 'r7.1'), 0, { card: 'w+4.1', color: 'blue' }, rnd).r;
  const bluff = (hand = ['r1.1', 'g2.1'], extra = {}) => K.play(table([['w+4.1', ...hand], B, C], 'r7.1', extra), 0, { card: 'w+4.1', color: 'blue' }, rnd).r;
  for (const [r, guilty] of [[honest(), false], [bluff(), true]]) {
    assert.equal(r.phase, 'doubt'); assert.equal(r.turn, 1); assert.deepEqual(r.doubt, { by: 0, guilty, color: 'red' }); assert.deepEqual(K.playable(r, 1), []);
    assert.equal(K.draw(r, 1, rnd).error, 'not_your_turn'); assert.equal(K.accept(r, 0, rnd).error, 'not_your_turn'); assert.equal(K.doubt(r, 2, rnd).error, 'not_your_turn');
    for (const o of [K.accept(r, 1, rnd), K.timeout(r, rnd)]) { assert.equal(o.r.hands[1].length, 7); assert.equal(o.r.hands[0].length, 2); assert.equal(o.r.turn, 2); assert.equal(o.r.color, 'blue'); assert.equal(o.r.doubt, null); }
  }
  let o = K.doubt(bluff(), 1, rnd); assert.equal(o.r.hands[0].length, 6); assert.equal(o.r.hands[1].length, 3); assert.equal(o.r.turn, 1); assert.equal(o.r.phase, 'play'); assert.equal(o.r.color, 'blue'); assert.ok(K.playable(o.r, 1).includes('b6.1'));
  o = K.doubt(honest(), 1, rnd); assert.equal(o.r.hands[1].length, 9); assert.equal(o.r.hands[0].length, 2); assert.equal(o.r.turn, 2);
  // cuenta el color que había antes de elegir; con una sola carta más, pillarle también cierra el aviso
  const one = bluff(['r1.1']); assert.equal(one.late[0].seat, 0); o = K.doubt(one, 1, rnd); assert.equal(o.r.late.length, 0); assert.equal(o.r.hands[0].length, 5);
  // cuando quieras, acumulando o en el último turno de la última vuelta no se pregunta
  assert.equal(bluff(undefined, { rules: { freeFour: true } }).phase, 'play'); assert.equal(bluff(['g1.1', 'g2.1'], { rules: { stack: true } }).debt.n, 4); assert.equal(bluff(undefined, { r: { lap: [0] } }).phase, 'end');
  // se va quien lo echó: se perdona. Se va o descansa quien tenía que decidir
  o = K.leave(bluff(), 0, rnd); assert.equal(o.r.phase, 'play'); assert.equal(o.r.turn, 1); assert.equal(o.r.hands[1].length, 3);
  o = K.leave(bluff(), 1, rnd); assert.equal(o.r.phase, 'play'); assert.equal(o.r.turn, 2); assert.equal(o.r.doubt, null);
  o = K.rest(bluff(), 1, rnd); assert.equal(o.r.phase, 'play'); assert.equal(o.r.turn, 2); assert.equal(o.r.hands[1].length, 7);
  // entre dos, creérselo devuelve el turno a quien lo echó
  assert.equal(K.accept(K.play(table([['w+4.1', 'g1.1', 'g2.1'], B], 'r7.1'), 0, { card: 'w+4.1', color: 'blue' }, rnd).r, 1, rnd).r.turn, 0);
});
test('gana quien se queda sin cartas; con un +2 o un +4 de última, el siguiente roba y cuenta en los puntos', () => {
  let o = K.play(table([['r1.1'], B, C], 'r7.1'), 0, { card: 'r1.1' }, rnd); assert.deepEqual(o.r.winners, [0]); assert.equal(o.r.reason, 'empty'); assert.deepEqual(K.roundPoints(o.r), [15 + 25, 0, 0]);
  o = K.play(table([['r+2.1'], B, C], 'r7.1'), 0, { card: 'r+2.1' }, rnd); assert.equal(o.r.hands[1].length, 5); assert.deepEqual(o.r.winners, [0]);
  o = K.play(table([['w+4.1'], B, C], 'r7.1'), 0, { card: 'w+4.1' }, rnd); assert.equal(o.r.hands[1].length, 7); assert.equal(o.r.phase, 'end');
});
test('la primera carta: las especiales hacen lo suyo y un +4 vuelve al mazo', () => {
  const seen = {};
  for (let seed = 0; seed < 3000; seed++) {
    const { r } = K.newRound({ players: 4, dealer: 0 }, rng(seed)), c = K.card(r.pile[0]); seen[c.sign] = true;
    assert.notEqual(c.sign, '+4'); assert.equal(r.hands.flat().length + r.deck.length + 1, 108);
    if (c.sign === 'wild') { assert.equal(r.phase, 'color'); assert.equal(r.turn, 1); const p = K.pickColor(r, 1, 'green').r; assert.equal(p.color, 'green'); assert.equal(p.turn, 1); }
    else if (c.sign === 'skip') assert.equal(r.turn, 2);
    else if (c.sign === '+2') { assert.equal(r.turn, 2); assert.equal(r.hands[1].length, 9); }
    else if (c.sign === 'turn') { assert.equal(r.turn, 0); assert.equal(r.dir, -1); }
    else assert.equal(r.turn, 1);
  }
  assert.equal(Object.keys(seen).length, 14);
});
test('cálculo: la carta se queda; mal, roba 2; la última mal no gana; las especiales no preguntan', () => {
  const calc = { rules: { calc: true } };
  let r = K.play(table([['r1.1'], B], 'r7.1', calc), 0, { card: 'r1.1' }, rnd).r; assert.equal(r.phase, 'solve'); assert.equal(r.turn, 0); assert.equal(r.winners, null);
  assert.deepEqual(K.solve(r, 0, true, rnd).r.winners, [0]);
  let o = K.solve(r, 0, false, rnd); assert.equal(o.r.phase, 'play'); assert.equal(o.r.hands[0].length, 2); assert.equal(o.r.turn, 1); assert.equal(o.r.pile.at(-1), 'r1.1');
  assert.equal(K.timeout(r, rnd).r.hands[0].length, 2);
  assert.deepEqual(K.play(table([['rskip.1'], B], 'r7.1', calc), 0, { card: 'rskip.1' }, rnd).r.winners, [0]);
  r = K.play(table([['r1.1', 'g2.1'], B], 'r7.1', calc), 0, { card: 'r1.1' }, rnd).r; assert.ok(K.canCall(r, 0)); assert.equal(r.late.length, 0);
  assert.equal(K.solve(r, 0, true, rnd).r.late[0].seat, 0); assert.equal(K.solve(K.call(r, 0).r, 0, true, rnd).r.late.length, 0); assert.equal(K.solve(r, 0, false, rnd).r.late.length, 0);
});
test('de casa: acumular', () => {
  const stack = { rules: { stack: true } };
  let r = K.play(table([['r+2.1', ...A], ['g+2.1', 'r9.1', 'w+4.1'], C], 'r7.1', stack), 0, { card: 'r+2.1' }, rnd).r;
  assert.deepEqual(r.debt, { sign: '+2', n: 2 }); assert.equal(r.turn, 1); assert.deepEqual(K.playable(r, 1), ['g+2.1']); assert.match(K.whyNot(r, 1, 'r9.1'), /otro \+2/);
  r = K.play(r, 1, { card: 'g+2.1' }, rnd).r; assert.deepEqual(r.debt, { sign: '+2', n: 4 });
  r = K.draw(r, 2, rnd).r; assert.equal(r.hands[2].length, 7); assert.equal(r.debt, null); assert.equal(r.turn, 0);
});
test('de casa: robar hasta poder echar', () => {
  const until = { rules: { drawUntil: true }, deck: ['g1.1', 'r3.1', 'y1.1', 'y2.1', 'b1.1'] };
  let o = K.draw(table([['g2.1'], B], 'r7.1', until), 0, rnd); assert.equal(o.r.phase, 'drawn'); assert.equal(o.r.drawn, 'r3.1'); assert.equal(o.r.hands[0].length, 5);
  o = K.timeout(table([['g2.1'], B], 'r7.1', until), rnd); assert.equal(o.r.hands[0].length, 2); assert.equal(o.r.rules.drawUntil, true);      // si no está mirando, solo una
});
test('de casa: el 7 cambia manos y el 0 las gira; fallando la operación, no', () => {
  const rules = { sevenZero: true };
  let r = K.play(table([['r7.2', 'g1.1'], B, C], 'r7.1', { rules }), 0, { card: 'r7.2', swapWith: 2 }, rnd).r; assert.deepEqual(r.hands[0], C); assert.deepEqual(r.hands[2], ['g1.1']); assert.equal(r.late.length, 0);
  r = K.play(table([['r0.1', 'g1.1'], B, C], 'r7.1', { rules }), 0, { card: 'r0.1' }, rnd).r; assert.deepEqual(r.hands, [C, ['g1.1'], B]);
  r = K.play(table([['r7.2', 'g1.1'], B, C], 'r7.1', { rules: { ...rules, calc: true } }), 0, { card: 'r7.2', swapWith: 2 }, rnd).r; assert.equal(r.phase, 'solve');
  assert.deepEqual(K.solve(r, 0, false, rnd).r.hands[2], C); assert.deepEqual(K.solve(r, 0, true, rnd).r.hands[0], C);
});
test('«ve pensando la tuya»: lo que podrá echar el siguiente mientras se resuelve es lo mismo que podrá después', () => {
  const rules = { calc: true };
  let r = K.play(table([['r4.1', 'g1.1', 'g2.1'], ['y4.1', 'r9.1', 'b2.1', 'w+4.1'], C], 'r7.1', { rules }), 0, { card: 'r4.1' }, rnd).r;
  assert.deepEqual(K.preview(r), { seat: 1, cards: ['y4.1', 'r9.1', 'w+4.1'] });
  for (const ok of [true, false]) assert.deepEqual(K.playable(K.solve(r, 0, ok, rnd).r, 1), K.preview(r).cards);
  r = K.play(table([['r7.2', 'g1.1', 'g2.1'], B, C], 'r7.1', { rules: { calc: true, sevenZero: true } }), 0, { card: 'r7.2', swapWith: 1 }, rnd).r; assert.equal(K.preview(r), null);
});
test('las opciones: valen las que hay; con cálculo, ni hasta 500 ni más de seis', () => {
  const base = K.defaultRules(); assert.deepEqual(base, { calc: false, hand: 7, match: 'one', stack: false, drawUntil: false, sevenZero: false, freeFour: false });
  assert.equal(K.mergeRules(base, { hand: 6 }).problem.field, 'hand'); assert.equal(K.mergeRules(base, { stack: 1 }).problem.field, 'stack'); assert.equal(K.mergeRules(base, { match: 'toString' }).problem.field, 'match'); assert.equal(K.mergeRules(base, null).problem.field, 'rules');
  assert.equal(K.mergeRules({ ...base, match: 'long' }, { calc: true }).rules.match, 'three'); assert.equal(K.mergeRules({ ...base, calc: true }, { match: 'long' }).problem.field, 'match');
  assert.equal(K.maxSeats(base), 8); assert.equal(K.maxSeats({ ...base, calc: true }), 6); assert.throws(() => K.newRound({ players: 7, rules: { ...base, calc: true } }, rnd)); assert.throws(() => K.newRound({ players: 1 }, rnd));
  for (const calc of [false, true]) for (const hand of K.HANDS) for (const match of Object.keys(K.MATCHES)) for (const drawUntil of [false, true]) for (let n = 2; n <= 8; n++) if (!(calc && match === 'long')) assert.ok(K.minutesOf({ ...base, calc, hand, match, drawUntil }, n) >= 2);
  assert.equal(K.minutesOf(base, 4), 5); assert.equal(K.minutesOf({ ...base, calc: true }, 4), 15);
});
test('irse y descansar', () => {
  const r = table([A, B, C], 'r7.1');
  let o = K.leave(r, 0, rnd); assert.equal(o.r.turn, 1); assert.equal(o.r.hands[0].length, 0); assert.equal(o.r.deck.length + o.r.hands.flat().length + 1, 108);
  o = K.leave(o.r, 2, rnd); assert.equal(o.r.phase, 'end'); assert.equal(o.r.reason, 'alone'); assert.deepEqual(o.r.winners, []);
  o = K.rest(r, 1, rnd); assert.equal(K.play(o.r, 0, { card: 'r1.1' }, rnd).r.turn, 2); assert.equal(K.unrest(o.r, 1).r.away[1], false);
  o = K.rest(K.play(table([A, B, C], 'r7.1', { rules: { calc: true } }), 0, { card: 'r1.1' }, rnd).r, 0, rnd); assert.equal(o.r.turn, 1); assert.equal(o.r.hands[0].length, 4);      // en mitad de la operación
});
test('la última vuelta: todos juegan una vez más y gana quien tiene menos cartas', () => {
  let r = K.ringBell(table([A, ['y4.1'], C], 'r7.1', { deck: K.deck().filter((id) => id.startsWith('y')).slice(6) })).r; assert.deepEqual(r.lap, [0, 1, 2]); assert.equal(K.ringBell(r).r, r);
  for (let k = 0; k < 3; k++) { assert.equal(r.phase, 'play'); r = K.draw(r, r.turn, rnd).r; if (r.phase === 'drawn') r = K.keep(r, r.turn).r; }
  assert.equal(r.phase, 'end'); assert.equal(r.reason, 'clock'); assert.deepEqual(r.winners, [1]);
});
test('dos personas con una carta sin avisar: a cada una se la puede pillar y cada una puede avisar', () => {
  let r = K.play(table([['r1.1', 'g2.1'], ['r2.1', 'y4.1'], C], 'r7.1'), 0, { card: 'r1.1' }, rnd).r; r = K.play(r, 1, { card: 'r2.1' }, rnd).r;
  assert.deepEqual(r.late.map((x) => x.seat), [0, 1]); assert.notEqual(r.late[0].at, r.late[1].at);
  const said = K.call(r, 0).r; assert.deepEqual(said.late.map((x) => x.seat), [1]); assert.equal(K.catchLate(said, 2, 0, rnd).error, 'nobody_late');
  assert.equal(K.catchLate(r, 2, 1, rnd).r.hands[1].length, 3); assert.ok(K.isLate(K.catchLate(r, 2, 1, rnd).r, 0)); assert.equal(K.catchLate(r, 1, 0, rnd).r.hands[0].length, 3, 'quien también se ha olvidado puede pillar');
  assert.deepEqual(K.closeLate(r, 0).r.late.map((x) => x.seat), [1]);
});
test('entre dos, un salta que te deja con una carta no te libra de que te pillen', () => {
  const r = K.play(table([['rskip.1', 'g2.1'], B], 'r7.1'), 0, { card: 'rskip.1' }, rnd).r; assert.equal(r.turn, 0); assert.equal(K.catchLate(r, 1, 0, rnd).r.hands[0].length, 3);
});
test('con el 7 y el 0 de casa, cambiar de mano cierra el rato de pillar', () => {
  const rules = { sevenZero: true }, late = [{ seat: 1, at: 0 }];
  assert.equal(K.play(table([['r7.2', 'g1.1', 'g2.1'], ['y4.1'], C], 'r7.1', { rules, r: { late } }), 0, { card: 'r7.2', swapWith: 1 }, rnd).r.late.length, 0);
  assert.equal(K.play(table([['r0.1', 'g1.1', 'g2.1'], ['y4.1'], C], 'r7.1', { rules, r: { late } }), 0, { card: 'r0.1' }, rnd).r.late.length, 0);
});
test('la última vuelta: cambiando de sentido, saltando y con gente que se va, cada persona tiene un turno: ni ninguno ni dos', () => {
  for (let seed = 0; seed < 1500; seed++) {
    const go = rng(9000 + seed), players = 2 + (seed % 7); let r = K.newRound({ players, rules: { ...K.defaultRules(), stack: seed % 3 === 0 }, dealer: seed % players }, go).r, n = 0, had = null, out = new Set();
    while (r.phase !== 'end' && n++ < 4000) {
      if (n === 25 && r.phase === 'play') { r = K.ringBell(r).r; had = Array(players).fill(0); }
      const seat = r.turn, can = K.playable(r, seat); let o;
      if (had && go() < 0.03 && r.gone.filter((g) => !g).length > 2) { const who = Math.floor(go() * players); if (!r.gone[who]) out.add(who); o = K.leave(r, who, go); if (who === seat && had) had[seat]++; }
      else { if (had && r.phase === 'play') had[seat]++; o = r.phase === 'color' ? K.pickColor(r, seat, 'red') : r.phase === 'doubt' ? (go() < 0.5 ? K.accept(r, seat, go) : K.doubt(r, seat, go)) : can.length ? K.play(r, seat, { card: can[Math.floor(go() * can.length)], color: 'red' }, go) : r.phase === 'drawn' ? K.keep(r, seat) : K.draw(r, seat, go); }
      if (had) for (const e of o.events) if (e.t === 'skipped' && !(r.debt && e.seat === seat)) had[e.seat]++;     // quien roba lo acumulado ya ha gastado su turno
      r = o.r;
    }
    if (r.reason !== 'clock') continue;
    had.forEach((k, i) => { if (!out.has(i)) assert.equal(k, 1, `partida ${seed}: asiento ${i}, ${k} turnos`); });
  }
});
test('acumulando, la última vuelta no perdona la deuda: la roba el siguiente', () => {
  const o = K.play(table([['r+2.1', 'g1.1', 'g2.1'], B, C], 'r7.1', { rules: { stack: true }, r: { lap: [0], debt: null } }), 0, { card: 'r+2.1' }, rnd); assert.equal(o.r.phase, 'end'); assert.equal(o.r.hands[1].length, B.length + 2);
});
test('la partida: una ronda, tres sumando puntos y hasta 500; los empates', () => {
  const round = (w, pts) => ({ winners: [w], hands: [0, 1, 2].map((i) => (i === w ? [] : Array(pts / 40).fill('rskip.1'))) });
  let m = K.addRound(K.newMatch(3), round(1, 80)); assert.deepEqual(m.scores, [0, 80, 0]); assert.deepEqual(K.matchResult(m, 'one'), { winners: [1] }); assert.equal(K.matchResult(m, 'three'), null);
  m = K.addRound(K.addRound(m, round(0, 40)), round(0, 40)); assert.deepEqual(m.scores, [80, 80, 0]); assert.deepEqual(K.matchResult(m, 'three'), { winners: [0] });      // a puntos iguales, más rondas ganadas
  assert.equal(K.matchResult(m, 'long'), null); assert.deepEqual(K.matchResult({ round: 6, scores: [510, 480, 0], wins: [3, 3, 0] }, 'long'), { winners: [0] });
  assert.deepEqual(K.matchResult({ round: 3, scores: [100, 90, 0], wins: [2, 1, 0] }, 'three', [true, false, false]), { winners: [1] });
});
test('cambiar de mano con algo que no es un asiento no rompe la ronda: se cambia con el siguiente', () => {
  const r = table([['r7.2', 'g1.1'], B, C], 'r7.1', { rules: { sevenZero: true, calc: true } });
  for (const swapWith of [99, 3, -1, 1.5, '2', {}, 0, undefined]) { const o = K.solve(K.play(r, 0, { card: 'r7.2', swapWith }, rnd).r, 0, true, rnd); assert.deepEqual(o.r.hands, [B, ['g1.1'], C], String(swapWith)); assert.equal(o.events.find((e) => e.t === 'swap').with, 1); }
});
test('si no queda nadie jugando, quien vuelve empieza limpio: ni la carta que robó otra persona, ni su operación, ni un turno sin color', () => {
  const rest = (r, back = 1) => K.unrest(K.rest(r, 0, rnd).r, back).r, away = [false, true];
  let r = K.draw(table([['g1.1', 'g2.1'], B], 'r7.1', { deck: ['r5.1'], r: { away } }), 0, rnd).r; assert.equal(r.drawn, 'r5.1');
  assert.equal(K.rest(r, 0, rnd).r.drawn, null); r = rest(r); assert.deepEqual([r.phase, r.turn, r.drawn], ['play', 1, null]); assert.deepEqual(K.playable(r, 1), []);
  r = rest(table([A, B], 'wwild.1', { r: { away, phase: 'color', color: null } })); assert.deepEqual([r.phase, r.turn], ['color', 1]);
  r = K.leave(K.play(table([A, B, C], 'r7.1', { rules: { calc: true }, r: { away: [false, true, true] } }), 0, { card: 'r1.1' }, rnd).r, 0, rnd).r; assert.deepEqual([r.phase, r.solving], ['play', null]); r = K.unrest(r, 2).r; assert.deepEqual([r.phase, r.turn], ['play', 2]);
});
test('seiscientas partidas al azar con todas las opciones: nunca se pierde ni se repite una carta, y todas acaban', () => {
  for (let seed = 0; seed < 600; seed++) {
    const go = rng(seed), bit = () => go() < 0.5, players = 2 + (seed % 7);
    const rules = { ...K.defaultRules(), calc: players < 7 && bit(), hand: bit() ? 7 : 5, stack: bit(), drawUntil: bit(), sevenZero: bit(), freeFour: bit() };
    let r = K.newRound({ players, rules, dealer: seed % players }, go).r, steps = 0;
    while (r.phase !== 'end' && steps++ < 20_000) {
      if (steps === 600) r = K.ringBell(r).r;
      const before = JSON.stringify(r), seat = r.turn, can = K.playable(r, seat); let o;
      if (go() < 0.002 && r.gone.filter((g) => !g).length > 2) o = K.leave(r, Math.floor(go() * players), go);
      else if (go() < 0.01) o = K.rest(r, Math.floor(go() * players), go);
      else if (r.away.some(Boolean) && go() < 0.2) o = K.unrest(r, r.away.indexOf(true));
      else if (r.away[seat]) o = K.unrest(r, seat);
      else if (go() < 0.02) o = K.timeout(r, go);
      else if (r.late.length && go() < 0.3) { const { seat: who } = r.late[Math.floor(go() * r.late.length)]; o = go() < 0.2 ? K.closeLate(r, who) : go() < 0.3 ? K.call(r, who) : K.catchLate(r, (who + 1) % players, who, go); }
      else if (r.phase === 'color') o = K.pickColor(r, seat, 'blue');
      else if (r.phase === 'doubt') o = go() < 0.5 ? K.accept(r, seat, go) : K.doubt(r, seat, go);
      else if (r.phase === 'solve') o = K.solve(r, seat, go() < 0.8, go);
      else if (can.length && go() < 0.9) o = K.play(r, seat, { card: can[Math.floor(go() * can.length)], color: K.COLORS[Math.floor(go() * 4)], swapWith: Math.floor(go() * players) }, go);
      else o = r.phase === 'drawn' ? K.keep(r, seat) : K.draw(r, seat, go);
      assert.equal(JSON.stringify(r), before, 'no se toca lo que se recibe');
      if (o.error) { assert.equal(o.error, 'nobody_late'); continue; }
      r = o.r;
      const all = [...r.hands.flat(), ...r.deck, ...r.pile];
      assert.equal(all.length, 108, `partida ${seed}`); assert.equal(new Set(all).size, 108);
      for (const { seat: who } of r.late) assert.ok(r.hands[who].length === 1 && !r.called[who] && !r.gone[who] && !r.away[who], `partida ${seed}: se puede pillar a quien no debe`);
      assert.ok(r.phase === 'end' || !r.gone[r.turn], `partida ${seed}: le toca a quien se ha ido`);
      assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
    }
    assert.equal(r.phase, 'end', `partida ${seed} sin acabar: ${JSON.stringify({ ...r, deck: r.deck.length, pile: r.pile.length })}`);
  }
});
