// La Última Carta en la base común de mesas: PARTIDAS ENTERAS al azar con el adaptador (server/realtime/tables-lib/games/cards.js), en las 32
// combinaciones de versión y reglas de casa (docs/CLASICOS.md §17.1). En cada paso se comprueba todo a la vez: que no toca lo que recibe, que sigue
// igual tras JSON, que están las 108 cartas, que cada número tiene su operación y que a nadie le llega nada que no sea suyo.
//
//   CLASICOS_PARTIDAS=2000 CLASICOS_DESDE=0 CLASICOS_HASTA=8 node --test tests/unit/clasicos-adaptador-partidas.test.js
//     2000 por combinación, solo las ocho primeras. Sin nada, unas pocas de cada una
import test from 'node:test';
import assert from 'node:assert/strict';
import cards from '../../server/realtime/tables-lib/games/cards.js';
import { createRng } from '../../server/lib/rng.js';
import * as R from '../../shared/clasicos/cartas.js';
import * as C from '../../shared/clasicos/calculo.js';
import { EVENTS, LIMITS } from '../../shared/clasicos/online.js';

const EACH = Number(process.env.CLASICOS_PARTIDAS ?? 0), FROM = Number(process.env.CLASICOS_DESDE ?? 0), TO = Number(process.env.CLASICOS_HASTA ?? 32);
const ALL = R.deck(), LEAST = { suma: 1, resta: 1, tablas: 2, division: 3, dobles: 1, retos: 5 };
/** Lo congela entero: si alguien toca lo que ha recibido, lanza. De paso mira que JSON no pierda nada por el camino (ni undefined, ni NaN, ni -0, ni un Set). */
const freeze = (o) => {
  if (o && typeof o === 'object') {
    if (Object.isFrozen(o)) return o;
    const proto = Object.getPrototypeOf(o); if (proto !== Object.prototype && proto !== Array.prototype) assert.fail(`un ${proto?.constructor?.name} no cabe en un JSON`);
    Object.freeze(o); for (const key of Object.keys(o)) freeze(o[key]);
  } else if (o === undefined || (typeof o === 'number' && (!Number.isFinite(o) || Object.is(o, -0))) || typeof o === 'function') assert.fail(`${String(o)} no cabe en un JSON`);
  return o;
};
const isNumber = (id) => R.card(id).number !== null;

// ═════════════════════════ Lo que sale hacia una persona ═════════════════════════
/** Todo lo que el adaptador da para ese asiento (null: quien mira), tal como iría por el cable. */
function wire(game, state, events, seat) {
  const windows = game.windows(state).filter((w) => !w.quiet || w.seat === seat).map(({ key, seat: of }) => ({ key, seat: of }));
  const end = game.over(state), { table, moments, calc = null } = end ? game.summary(state, seat) : {};
  return JSON.stringify({ state: game.view(state, seat), events: events.map((e) => game.showEvent(e, seat)).filter(Boolean), windows, final: end && { ...end, ...table, moments, calc } });
}
const SECRET = /"(guilty|solving|swapWith|skill|fact|level|step|base|run|track|tracks|recent|again|sides|ops|hands|pile|late|dealer|dry|stats|seconds|kind|absent|said|hard|missed)":/;
/** Lo que ese asiento no debería ver y está en el TEXTO. */
function leaks(game, state, events, seat) {
  const { r, ops, sides } = state, text = wire(game, state, events, seat), out = [], words = new Set(text.match(/"[^"]*"/g)), says = (x) => words.has(`"${x}"`);
  const open = new Set([r.pile.at(-1), ...(seat === null ? [] : r.hands[seat]), ...events.flatMap((e) => (e.card ? [e.card] : []))]);
  for (const id of ALL) if (!open.has(id) && says(id)) out.push(`la carta ${id}`);
  // operaciones: con quien va cada una; las de quien mira el mensaje, también las que ya ha hecho
  const own = new Set(), others = [];
  const sort = (who, op) => { if (who === seat && seat !== null) { own.add(op.text); own.add(op.short); } else others.push(op); };
  for (const [id, op] of Object.entries(ops)) sort(r.solving?.card === id ? r.solving.seat : r.hands.findIndex((hand) => hand.includes(id)), op);
  for (const [who, { op }] of Object.entries(sides)) sort(Number(who), op);
  if (seat !== null) { for (const o of [...state.stats[seat].list, ...state.stats[seat].missed]) own.add(o.text); own.add(state.stats[seat].tamed[1]); }
  for (const e of events) if (e.t === 'solved') sort(e.seat, { text: e.text, short: e.text });
  for (const op of others) for (const t of new Set([op.text, op.short])) if (!own.has(t) && says(t)) out.push(`la operación ajena «${t}»`);
  const secret = SECRET.exec(text);
  if (secret) out.push(`la palabra ${secret[1]}`);
  const now = JSON.parse(text), mine = now.events.find((e) => e.t === 'solved' && e.seat === seat && seat !== null);
  for (const e of now.events) if (e.t === 'solved' && e !== mine && Object.keys(e).join() !== 't,seat,ok') out.push('cómo le ha ido a otra persona con su operación');
  for (const e of now.events) if (e.t === 'draw' && Object.keys(e).join() !== 't,seat,n,why') out.push('lo que roba alguien');
  if (/"(result|trick|value)":/.test(JSON.stringify({ ...now, final: null, events: now.events.filter((e) => e !== mine) }))) out.push('un resultado sin contestar');
  if (seat === null && (now.state.you || now.state.side || now.state.next || now.final?.calc || /"(text|short|mark)":/.test(text))) out.push('algo que quien mira no tiene');
  return out;
}
/** El mismo estado con TODO lo que ese asiento no sabe cambiado: si su mensaje cambia en algo, es que dice algo de más. */
function scramble(state, seat, rnd) {
  const { r } = state, hidden = R.shuffle([...r.deck, ...r.hands.flatMap((hand, i) => (i === seat ? [] : hand))], rnd), other = (i) => i !== seat;
  const hands = r.hands.map((hand, i) => (other(i) ? hand.map(() => hidden.pop()) : hand)), fake = (op) => ({ ...op, text: '9 × 9', short: '9 × 9', mark: 4, shortMark: 4, result: 81, key: '9x9', level: 6, step: 3, skill: 'tablas', seconds: 35 });
  const some = Object.values(state.ops)[0], ops = {};
  hands.forEach((hand, i) => { for (const id of hand) if (some && isNumber(id)) ops[id] = other(i) ? fake(some) : state.ops[id]; });
  if (r.solving) ops[r.solving.card] = other(r.solving.seat) ? fake(some) : state.ops[r.solving.card];
  return {
    ...state, ops, r: { ...r, hands, deck: hidden, pile: [...R.shuffle(r.pile.slice(0, -1), rnd), r.pile.at(-1)], doubt: r.doubt && { ...r.doubt, guilty: !r.doubt.guilty }, solving: r.solving && { ...r.solving, swapWith: 0 } },
    sides: Object.fromEntries(Object.entries(state.sides).map(([i, x]) => [i, other(Number(i)) ? { ...x, op: fake(x.op) } : x])),
    tracks: state.tracks.map((t, i) => (other(i) ? { base: 6, level: 6, step: 3, run: 2 } : t)), recent: state.recent.map((l, i) => (other(i) ? ['9x9'] : l)), again: state.again.map((l, i) => (other(i) ? ['9x9'] : l)),
    stats: state.stats.map((x, i) => (other(i) ? { ...x, right: 99, total: 99, run: 9, best: 9, list: [], missed: [], acts: 77 } : x)),
  };
}

// ═════════════════════════ Una partida ═════════════════════════
const COMBOS = Array.from({ length: 32 }, (_, i) => ({ calc: Boolean(i & 16), stack: Boolean(i & 8), drawUntil: Boolean(i & 4), sevenZero: Boolean(i & 2), freeFour: Boolean(i & 1) }));
const KINDS = [[], [], ['tablas'], ['suma', 'resta'], ['division', 'retos'], ['dobles']];
/** Juega hasta el final mezclando lo legal con lo que puede llegar en cualquier momento. `see(state, events, k)`: tras cada cambio. */
function playOut(rnd, config, n, see) {
  const int = (k) => Math.floor(rnd() * k), bases = Array.from({ length: n }, (_, i) => 1 + ((i * 2 + int(2)) % 6)), first = int(n + 1);
  const seen = { events: new Set(), notes: 0, errors: 0, biggest: 0 };
  let state = null, k = 0;
  const step = (call, seat = null) => {
    const before = state, out = call(freeze(before));
    if (out.error) { seen.errors += 1; assert.equal(out.state, undefined); return out; }
    freeze(out.state); freeze(out.notes ?? []); if (!out.quiet) freeze(out.events);
    const text = JSON.stringify(cards.save(out.state)), json = cards.load(JSON.parse(text));
    seen.biggest = Math.max(seen.biggest, Buffer.byteLength(text)); assert.doesNotMatch(text, /\d{9}/, 'ninguna hora dentro');
    assert.ok(JSON.stringify(json) === JSON.stringify(out.state), 'igual tras JSON');           // con lo que mira freeze(), es lo mismo que comparar valor a valor, y mucho más rápido
    if (out.quiet) { assert.deepEqual(Object.keys(out.quiet), ['right', 'result']); assert.deepEqual(out.notes, [{ t: 'side', seat, ok: out.quiet.right }]); } else check(before, json, out);
    state = json; k += 1;
    see(state, out.events ?? [], k);
    return out;
  };
  function check(before, now, { events, notes = [] }) {
    const { r, ops } = now, all = [...r.hands.flat(), ...r.deck, ...r.pile];
    assert.ok(all.length === 108 && new Set(all).size === 108, '108 cartas');
    for (const e of events) seen.events.add(e.t);
    // una operación por número en la mano, y la que se está haciendo; del nivel de quien la tiene; ninguna especial
    const want = config.calc ? [...r.hands.flat().filter(isNumber), ...(r.solving ? [r.solving.card] : [])] : [];
    assert.deepEqual(Object.keys(ops).sort(), want.sort());
    r.hands.forEach((hand, seat) => {
      const texts = [];
      for (const id of hand) if (ops[id]) {
        const op = ops[id], stays = before?.r?.hands[seat]?.includes(id) && before.roundN === now.roundN;
        assert.ok(op.n === R.card(id).number && op.level <= bases[seat] && op.level >= Math.max(1, bases[seat] - 2), `${id} ${op.text}: ni su número ni su nivel`);
        if (stays) assert.deepEqual(op, before.ops[id], 'la que ya se tenía no cambia'); else { assert.equal(op.level, now.tracks[seat].level); texts.push(op.text); }
        if (config.kinds.length) assert.ok(op.level < Math.max(...config.kinds.map((x) => LEAST[x])) || config.kinds.includes(op.kind), `${op.text}: no es de las elegidas`);
      }
      for (const text of new Set(texts.filter((x, i) => texts.indexOf(x) !== i))) {          // las que entran a la vez no se repiten, si queda alguna otra de ese número
        const { n: number, level } = Object.values(ops).find((op) => op.text === text && op.level === now.tracks[seat].level), kinds = config.kinds.length ? config.kinds.map((x) => C.kindFor(x, level)) : Object.keys(C.MIX[level]);
        const left = new Set(kinds.flatMap((kind) => C.bank({ n: number, level, kind, tables: config.tables.length ? config.tables : null }).flat().map((op) => op.key)));
        assert.ok(left.size <= hand.length + 6, `se repite ${text}, y había ${left.size}: ${texts}`);
      }
    });
    for (const [seat, side] of Object.entries(now.sides)) { const i = Number(seat); assert.ok(r.phase !== 'end' && i !== r.turn && !r.gone[i] && !r.away[i], '«¿Y tú?» de quien no toca'); assert.ok(side.n <= now.askN && side.op.level <= bases[i]); }
    assert.ok(now.recent.every((list) => list.length <= 6) && now.again.every((list) => list.length <= 12));
    for (const note of notes) assert.ok(['calc', 'track'].includes(note.t)); seen.notes += notes.length;
    const end = cards.over(now), w = end ? null : cards.waiting(now);
    if (end) { assert.equal(r.phase, 'end'); assert.ok(end.winners.every((i) => !r.gone[i])); } else {
      assert.ok(w.ms >= 8000 && w.ms <= 80_000 && (w.seat === null) === (w.kind === 'between'), JSON.stringify(w));
      assert.ok(w.seat === null || (!r.gone[w.seat] && !r.away[w.seat]) || !r.hands.some((_, i) => !r.gone[i] && !r.away[i]), 'se espera a quien no está');
    }
  }
  step(() => cards.create({ config, seats: bases.map((base, i) => ({ base, step: 1 + (i % 3), again: i % 2 ? ['7x8', '6x7', '8+7', '15-7'] : [] })), starter: first < n ? first : null }, rnd));
  if (first < n && !['skip', 'turn', '+2'].includes(R.card(state.r.pile[0]).sign)) assert.equal(state.r.turn, first, 'empieza quien se ha dicho');
  const bell = 60 + int(300);
  while (!cards.over(state)) {
    assert.ok(k < 6000, `no acaba: ${JSON.stringify(config)}`);
    const { r, ops, sides, askN } = state, there = r.hands.map((_, i) => i).filter((i) => !r.gone[i]), awake = there.filter((i) => !r.away[i]), dice = rnd();
    const windows = cards.windows(state);
    assert.equal(new Set(windows.map((w) => w.key)).size, windows.length);
    if (k === bell) { step((s) => cards.alarm(s, rnd)); continue; }
    if (awake.length < 2 && rnd() < 0.8) { const asleep = there.find((i) => r.away[i]); step((s) => cards.unrest(s, asleep)); continue; }
    if (dice < 0.004 && there.length > 1) { step((s) => cards.leave(s, there[int(there.length)], rnd)); continue; }
    if (dice < 0.014) { step((s) => cards.rest(s, int(n), rnd)); continue; }
    if (dice < 0.05) { step((s) => cards.unrest(s, int(n))); continue; }
    if (windows.length && dice < 0.35) {
      const w = windows[int(windows.length)];
      if (w.quiet) { const mine = sides[w.seat]; if (rnd() < 0.7) step((s) => cards.act(s, w.seat, { type: 'side', n: mine.n, value: rnd() < 0.7 ? mine.op.result : 5 }, rnd), w.seat); else step((s) => cards.timeout(s, { window: w.key }, rnd)); }
      else if (rnd() < 0.3) step((s) => cards.timeout(s, { window: w.key }, rnd));
      else if (rnd() < 0.4) step((s) => cards.act(s, w.seat, { type: 'call', window: w.key }, rnd));
      else step((s) => cards.act(s, int(n), { type: 'catch', window: w.key }, rnd));
      continue;
    }
    if (dice < 0.37) { const stale = [{ type: 'side', n: askN + 1, value: 1 }, { type: 'catch', window: 'late:0:99999' }, { type: 'answer', n: askN - 1, value: 1 }, { type: 'nada' }, { type: 'toString' }][int(5)]; assert.ok(step((s) => cards.act(s, int(n), stale, rnd)).error, JSON.stringify(stale)); continue; }
    const { seat, kind } = cards.waiting(state);
    if (seat === null || dice < 0.4) { step((s) => cards.timeout(s, { seat, absent: rnd() < 0.5 }, rnd)); continue; }
    const act = (move) => step((s) => cards.act(s, seat, move, rnd)), can = R.playable(r, seat);
    if (dice < 0.42) { assert.equal(cards.act(state, (seat + 1) % n, { type: 'draw' }, rnd).error, 'not_your_turn'); }
    if (R.canCall(r, seat) && rnd() < 0.6) act({ type: 'call' });
    let out;
    if (kind === 'solve') out = act({ type: 'answer', n: askN, value: rnd() < 0.75 ? ops[r.solving.card].result : 0, ms: int(30_000) });
    else if (kind === 'color') out = act({ type: 'color', color: R.COLORS[int(4)] });
    else if (kind === 'doubt') out = act({ type: rnd() < 0.5 ? 'doubt' : 'accept' });
    else if (can.length && rnd() < 0.93) out = act({ type: 'play', card: can[int(can.length)], color: R.COLORS[int(4)], swapWith: int(n + 1) });
    else out = act({ type: kind === 'drawn' ? 'keep' : 'draw' });
    assert.ok(!out.error, `una jugada legal da ${out.error}`);
  }
  return { state, seen, steps: k };
}

const events = new Set(), reasons = new Set();
for (const [i, combo] of COMBOS.entries()) if (i >= FROM && i < TO) test(`partidas enteras: ${Object.keys(combo).filter((key) => combo[key]).join(' + ') || 'la de siempre'}`, (t) => {
  const games = EACH || (combo.calc ? 5 : 16);
  let looked = 0, biggest = 0, steps = 0;
  for (let g = 0; g < games; g++) {
    const rnd = createRng(`adaptador-${i}-${g}`), look = createRng(`mirar-${i}-${g}`), n = 2 + g % (combo.calc ? 5 : 7);
    const { config, problem } = cards.config.merge(cards.config.defaults(), { ...combo, hand: g % 3 ? 7 : 5, match: g % 5 === 4 ? 'three' : !combo.calc && g % 40 === 7 ? 'long' : 'one', pace: g % 4 ? 'normal' : 'calm', ...(combo.calc && { kinds: KINDS[g % 6], tables: g % 12 === 2 ? [7, 8] : [] }) });
    assert.equal(problem, null);
    const where = () => `combinación ${i}, partida ${g}`;
    const { state, seen } = playOut(rnd, config, n, (s, list, k) => {
      steps += 1;
      const told = list.some((e) => e.t === 'solved' || e.t === 'doubt');                        // en las pasadas largas se miran menos mensajes por partida: hay muchas más
      if (!cards.over(s) && (EACH > 100 ? k % 25 !== g % 25 && !(told && k % 6 === 0) : k % 5 !== g % 5 && !told)) return;
      for (const seat of [null, ...s.r.hands.keys()]) {
        assert.deepEqual(leaks(cards, s, list, seat), [], `${where()}, asiento ${seat}`);
        if (k % 25 === g % 25) assert.equal(wire(cards, scramble(s, seat, look), [], seat), wire(cards, s, [], seat), `${where()}, asiento ${seat}: su mensaje depende de algo que no debe saber`);
        looked += 1;
      }
    });
    biggest = Math.max(biggest, seen.biggest); for (const e of seen.events) events.add(e);
    const end = cards.over(state); reasons.add(end.reason);
    assert.ok(end.winners.length > 0 || end.reason === 'alone' || state.r.gone.some(Boolean));
    // el final
    const { counts, scores, rounds } = cards.summary(state, null).table;
    assert.deepEqual(counts, state.r.hands.map((hand) => hand.length)); assert.deepEqual(scores, rounds.reduce((sum, x) => sum.map((v, j) => v + x.points[j]), Array(n).fill(0)));
    for (let seat = 0; seat < n; seat++) {
      const s = cards.summary(state, seat);
      assert.ok(s.moments.length <= LIMITS.moments && (s.calc === null) === !combo.calc);
      if (s.calc) { assert.ok(s.calc.list.length <= LIMITS.calcList && s.calc.resisted.length <= LIMITS.resisted && s.calc.right <= s.calc.total); assert.equal(s.calcBy.reduce((a, b) => a + b), s.calc.right); }
    }
    for (const call of [() => cards.leave(state, 0, rnd), () => cards.rest(state, 0, rnd), () => cards.unrest(state, 0), () => cards.timeout(state, { seat: null }, rnd), () => cards.alarm(state, rnd)]) assert.deepEqual(call(), { state, events: [] }, 'acabada, nada la cambia');
  }
  assert.ok(biggest <= LIMITS.stateBytes);
  t.diagnostic(`${games} partidas, ${steps} pasos, ${looked} mensajes mirados; el estado mayor, ${Math.round(biggest / 1024)} KB`);
});

test('entre todas han salido todos los sucesos y todas las maneras de acabar', { skip: TO - FROM < 32 }, () => {
  assert.deepEqual(EVENTS.filter((e) => !events.has(e)), []);
  assert.deepEqual(['alone', 'clock', 'empty'].filter((x) => !reasons.has(x)), []);          // 'stuck' casi no sale jugando: está en clasicos-adaptador.test.js
});

test('si se escapa algo, se nota: once fugas a propósito', () => {
  const view = (more) => ({ ...cards, view: (s, seat) => ({ ...cards.view(s, seat), ...more(s, seat) }) }), event = (fn) => ({ ...cards, showEvent: fn });
  const FUGAS = {
    'el mazo': view((s) => ({ deck: s.r.deck })), 'la mano de quien va delante': view((s) => ({ peek: s.r.hands[s.r.turn] })), 'debajo del montón': view((s) => ({ pile2: s.r.pile.slice(0, 2) })),
    'si era un farol': view((s) => ({ doubt: s.r.doubt })), 'la operación de quien calcula': view((s) => ({ topOp: s.r.solving && s.ops[s.r.solving.card].text })), 'el «¿Y tú?» ajeno': view((s) => ({ side: Object.values(s.sides)[0]?.op.text ?? null })),
    'el resultado de la mía': view((s, seat) => ({ ask: s.r.solving?.seat === seat ? { result: s.ops[s.r.solving.card].result } : null })), 'el nivel': view((s) => ({ levels: s.tracks.map(({ level }) => ({ level })) })),
    'lo que ha puesto quien falla': event((e) => e), 'la carta robada': event((e, seat) => (e.t === 'draw' ? { ...e, got: 1 } : cards.showEvent(e, seat))), 'la mano, solo a quien mira': view((s, seat) => (seat === null ? { you: { hand: s.r.hands[0] } } : {})),
  };
  const found = new Set();
  for (let g = 0; g < 12 && found.size < Object.keys(FUGAS).length; g++) {
    const { config } = cards.config.merge(cards.config.defaults(), { calc: true });
    playOut(createRng(`fuga-${g}`), config, 4, (s, list, k) => { if (k % 3) return; for (const [name, game] of Object.entries(FUGAS)) if (!found.has(name) && [null, 0, 1, 2, 3].some((seat) => leaks(game, s, list, seat).length)) found.add(name); });
  }
  assert.deepEqual(Object.keys(FUGAS).filter((name) => !found.has(name)), []);
  // y lo que no se nota buscando palabras, se nota cambiando lo que no debe saber
  const { config } = cards.config.merge(cards.config.defaults(), { calc: true }), subtle = view((s) => ({ hint: s.r.hands[1].some((id) => R.card(id).wild) })), rnd = createRng('sutil');
  let told = 0;
  playOut(createRng('sutil'), config, 3, (s) => { if (wire(subtle, scramble(s, 0, rnd), [], 0) !== wire(subtle, s, [], 0)) told += 1; });
  assert.ok(told > 0);
});
