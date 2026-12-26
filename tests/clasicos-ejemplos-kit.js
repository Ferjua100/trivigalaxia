// Clásicos · DE DÓNDE SALEN LOS MENSAJES DE EJEMPLO (public/dev/clasicos-ejemplos.js; contrato: docs/CLASICOS.md §16.1).
//
//   node tests/clasicos-ejemplos-kit.js --escribir     rehace public/dev/clasicos-ejemplos.js
//
// Nada está escrito a mano: se juegan partidas de verdad con las reglas de shared/clasicos/ y, cuando aparece la situación que se busca, se
// guarda el `tb_room` que mandaría el servidor, pasado por view() y showEvent() del adaptador de verdad (server/realtime/tables-lib/games/cards.js).
// Se rehace si cambia un campo; entre construcción y cierre, NO: es el acuerdo entre las cinco partes.
//
//   boceto          un adaptador entero de La Última Carta (§5.1), sencillo, con la view() y el showEvent() de verdad
//   mesaDeMentira   una mesa con reloj inventado: lo justo para poner la raíz del mensaje. No es el motor: ni conexiones, ni rid, ni cortesías guardadas
//   jugar           un paso de un jugador de mentira
//   SCENES · makeExamples()
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as R from '../shared/clasicos/cartas.js';
import * as C from '../shared/clasicos/calculo.js';
import { LIMITS, MOMENTS, S2C, TABLE_TIMES, eventMs } from '../shared/clasicos/online.js';
import { defaultConfig, mergeConfig, rulesOf, variantOf } from '../shared/clasicos/opciones.js';
import { PRIZES, calcPrize } from '../shared/clasicos/premios.js';
import { cardsCalm, newCalm, noteCalm, tableMoment } from '../server/realtime/tables-lib/calm.js';
import cards from '../server/realtime/tables-lib/games/cards.js';
import { createRng } from '../server/lib/rng.js';
import { emptyRewards } from '../server/services/rewards.js';
import { leakProblems, roomProblems, sizeProblem } from './clasicos-forma.js';

// ═════════════════════════ El adaptador de mentira ═════════════════════════
const kindsOf = ({ kinds, tables }) => ({ kinds: kinds.length ? kinds : null, tables: tables.length ? tables : null });
const pace = (config) => (config.pace === 'calm' ? R.TIMES.calm : 1);
const emptyStats = () => ({ acts: 0, played: 0, calls: 0, caught: 0, doubts: 0, right: 0, total: 0, run: 0, best: 0, side: 0, list: [], missed: [] });
const own = (state, seat, patch) => ({ ...state, stats: state.stats.map((x, i) => (i === seat ? { ...x, ...patch(x) } : x)) });

/** Lo de las cartas, ya con sus operaciones: cada número que entra en una mano estrena una del nivel de quien la tiene, y al salir la pierde. */
function wrap(state, out, rnd, notes = []) {
  if (out.error) return out;
  const { r, events } = out, before = state.r;
  let { ops, recent, askN, sides, match, rounds } = state;
  if (state.config.calc) {
    const next = {};
    if (r.solving) next[r.solving.card] = ops[r.solving.card];
    r.hands.forEach((hand, seat) => {
      const numbers = hand.filter((id) => R.card(id).number !== null), kept = numbers.filter((id) => before?.hands[seat]?.includes(id) && ops[id]);
      for (const id of kept) next[id] = ops[id];
      for (const id of numbers) if (!next[id]) next[id] = C.makeOp({ n: R.card(id).number, level: state.tracks[seat].level, step: state.tracks[seat].step, ...kindsOf(state.config), avoid: [...numbers.filter((x) => next[x]).map((x) => next[x].key), ...recent[seat]], again: state.again[seat] }, rnd);
    });
    ops = next;
    if (r.solving && before?.phase !== 'solve') {
      askN += 1; sides = { ...sides };
      r.hands.forEach((_, seat) => {
        if (seat === r.solving.seat || r.gone[seat] || r.away[seat] || sides[seat]) return;
        sides[seat] = { n: askN, op: C.sideOp(R.card(r.solving.card).number, { ...state.tracks[seat], ...kindsOf(state.config), avoid: Object.values(ops).map((op) => op.key) }, rnd) };
      });
    }
    if (r.phase === 'end') sides = {}; else if (sides[r.turn]) { const { [r.turn]: _, ...rest } = sides; sides = rest; }
  }
  if (r.phase === 'end' && before?.phase !== 'end') { match = R.addRound(match, r); rounds = [...rounds, { winners: r.winners, points: R.roundPoints(r) }]; }
  const table = { directions: state.table.directions + events.filter((e) => e.t === 'direction').length, wilds: state.table.wilds + events.filter((e) => e.t === 'play' && e.card[0] === 'w').length };
  return { state: { ...state, r, ops, recent, askN, sides, match, rounds, table }, events, notes };
}
const deal = (state, dealer, rnd, { gone = [], away = [] } = {}) => wrap({ ...state, r: null, ops: {}, sides: {}, roundN: state.roundN + 1 }, R.newRound({ players: state.stats.length, rules: rulesOf(state.config), dealer, gone, away }, rnd), rnd);

/** Se resuelve la operación: lo que se apunta, el peldaño y el efecto de la carta. `value` null: se ha acabado el tiempo. */
function resolve(state, seat, value, rnd, { absent = false, ms = 0 } = {}) {
  const op = state.ops[state.r.solving.card], ok = value !== null && C.check(op, value), out = R.solve(state.r, seat, ok, rnd);
  out.events[0] = { ...out.events[0], text: op.text, result: op.result, value, ...(!ok && { trick: C.trick(op) }) };
  const track = absent ? state.tracks[seat] : C.nextStep(state.tracks[seat], ok, kindsOf(state.config));
  const next = own({ ...state, tracks: state.tracks.with(seat, track), recent: state.recent.with(seat, [...state.recent[seat], op.key].slice(-6)) }, seat, (x) => ({
    right: x.right + ok, total: x.total + 1, run: ok ? x.run + 1 : 0, best: Math.max(x.best, ok ? x.run + 1 : 0), list: [...x.list, { text: op.text, result: op.result, ok, value }], missed: ok ? x.missed : [...x.missed, op],
  }));
  return wrap(next, out, rnd, absent ? [] : [{ t: 'calc', seat, skill: op.skill, key: op.key, fact: op.fact ?? null, level: op.level, op, ok, late: value === null, ms }, { t: 'track', seat, track }]);
}

const sketch = {
  id: 'cards', slug: 'cartas', client: 1, seats: { min: 2, usual: 4, max: (config) => R.maxSeats(config) },
  config: { defaults: defaultConfig, merge: mergeConfig }, variantOf, clock: () => ({ kind: 'turn' }), loose: ['call', 'catch', 'side'], animMs: eventMs,
  create({ config, seats, starter }, rnd) {
    const first = starter ?? Math.floor(rnd() * seats.length), n = seats.length;
    return deal({ config, match: R.newMatch(n), rounds: [], table: { directions: 0, wilds: 0 }, tracks: seats.map((s) => s.track ?? C.startTrack(s.base ?? 1, s.step)), recent: seats.map(() => []), again: seats.map((s) => s.again ?? []), askN: 0, stats: seats.map(emptyStats), roundN: 0 }, (first + n - 1) % n, rnd);
  },
  waiting({ config, r, ops }) {
    if (r.phase === 'end') return { seat: null, kind: 'between', ms: R.TIMES.betweenRounds };
    if (r.phase === 'solve') return { seat: r.turn, kind: 'solve', ms: C.secondsOf(ops[r.solving.card], config.pace === 'calm') * 1000 };
    return { seat: r.turn, kind: r.phase, ms: { play: R.TIMES.turn, drawn: R.TIMES.drawn, color: R.TIMES.color, doubt: R.TIMES.doubt }[r.phase] * pace(config) };
  },
  windows: ({ config, r, sides }) => [
    ...r.late.map(({ seat, at }) => ({ key: `late:${seat}:${at}`, seat, delayMs: config.calc && R.card(r.pile.at(-1)).number !== null ? R.TIMES.right : 0, graceMs: R.TIMES.lateGrace, ms: R.TIMES.late, hold: ['catch'], quiet: false })),
    ...Object.entries(sides).map(([seat, { n, op }]) => ({ key: `side:${seat}:${n}`, seat: Number(seat), delayMs: 0, graceMs: 0, ms: C.secondsOf(op, config.pace === 'calm') * 1000, hold: [], quiet: true })),
  ],
  roundKey: (state) => state.roundN,
  alarmAt: ({ config }) => R.TIMES.round[config.calc ? 'calc' : 'normal'],
  alarm: (state, rnd) => wrap(state, R.ringBell(state.r), rnd),
  act(state, seat, move, rnd) {
    const { r } = state, turn = (out, patch = () => ({})) => (out.error ? out : wrap(own(state, seat, (x) => ({ acts: x.acts + 1, ...patch(x) })), out, rnd));
    switch (move.type) {
      case 'play': return turn(R.play(r, seat, move, rnd), (x) => ({ played: x.played + 1 }));
      case 'draw': return turn(R.draw(r, seat, rnd));
      case 'keep': return turn(R.keep(r, seat));
      case 'color': return turn(R.pickColor(r, seat, move.color));
      case 'accept': return turn(R.accept(r, seat, rnd));
      case 'doubt': return turn(R.doubt(r, seat, rnd), (x) => ({ doubts: x.doubts + Boolean(r.doubt?.guilty) }));
      case 'answer': return r.phase !== 'solve' || r.solving.seat !== seat || move.n !== state.askN ? { error: 'not_now' } : resolve(state, seat, move.value, rnd, { ms: move.ms });
      case 'call': return wrap(own(state, seat, (x) => ({ calls: x.calls + 1 })), R.call(r, seat), rnd);
      case 'catch': return wrap(own(state, seat, (x) => ({ caught: x.caught + 1 })), R.catchLate(r, seat, Number(move.window.split(':')[1]), rnd), rnd);
      case 'side': {
        const mine = state.sides[seat];
        if (!mine || mine.n !== move.n) return { error: 'late' };
        const { [seat]: _, ...sides } = state.sides, right = C.check(mine.op, move.value);
        return { quiet: { right, result: mine.op.result }, state: own({ ...state, sides }, seat, (x) => ({ side: x.side + right })), notes: [{ t: 'side', seat, ok: right }] };
      }
      default: return { error: 'not_now' };
    }
  },
  timeout(state, what, rnd) {
    if (what.window) {
      const [kind, seat] = what.window.split(':');
      if (kind === 'late') return wrap(state, R.closeLate(state.r, Number(seat)), rnd);
      const { [seat]: _, ...sides } = state.sides;
      return { state: { ...state, sides }, events: [] };
    }
    if (state.r.phase === 'end') return deal(state, (state.r.dealer + 1) % state.r.n, rnd, state.r);
    return state.r.phase === 'solve' ? resolve(state, what.seat, null, rnd, what) : wrap(state, R.timeout(state.r, rnd), rnd);
  },
  leave: (state, seat, rnd) => wrap(state, R.leave(state.r, seat, rnd), rnd),
  rest(state, seat, rnd) {
    if (state.r.phase !== 'solve' || state.r.turn !== seat) return wrap(state, R.rest(state.r, seat, rnd), rnd);
    const late = resolve(state, seat, null, rnd, { absent: true }), out = wrap(late.state, R.rest(late.state.r, seat, rnd), rnd);      // calculaba: cuenta como sin tiempo, con su operación
    return { ...out, events: [...late.events, ...out.events] };
  },
  unrest: (state, seat) => wrap(state, R.unrest(state.r, seat), null),
  over({ config, r, match }) {
    if (r.phase !== 'end') return null;
    if (r.reason === 'alone') return { winners: [], reason: 'alone' };
    const result = R.matchResult(match, config.match, r.gone);
    return result && { winners: result.winners, reason: r.reason };
  },
  /**
   * Para el final y los premios. `table` va tal cual en la raíz de `final` y es igual para todos; `moments` y `calc`, de cada cual (de la mesa, si
   * `seat` es null); `leftCards`, `calcBy` (operaciones bien por curso) y `counts` (lo que suma en los contadores `cl:cards:*`), para settle().
   */
  summary({ config, r, match, rounds, stats, table }, seat) {
    const x = seat === null ? null : stats[seat], n = { streak: x?.best >= 3 ? x.best : 0, doubts: x?.doubts, caught: x?.caught, calls: x?.calls, played: x?.played, ...table };
    return {
      acts: x?.acts ?? 0, table: { counts: r.hands.map((hand) => hand.length), scores: [...match.scores], rounds },
      moments: Object.keys(MOMENTS).filter((id) => n[id] > 0).slice(0, LIMITS.moments).map((id) => ({ id, n: n[id], ...(MOMENTS[id].own && { seat }) })),
      ...(x && { leftCards: r.hands[seat].length, counts: { calls: x.calls, caught: x.caught, doubts: x.doubts }, side: x.side, calc: config.calc ? { right: x.right, total: x.total, list: x.list.slice(-LIMITS.calcList), resisted: C.resisted(x.missed, LIMITS.resisted) } : null }),
    };
  },
  nextStarter: ({ r }) => (r.dealer + 2) % r.n,
  save: (state) => state, load: (json) => json,
};
/** Con el adaptador de verdad acabado, se juega con él entero; mientras tanto, con el de mentira y sus `view` y `showEvent`. */
export const boceto = { ...sketch, ...cards };
export const juego = typeof cards.create === 'function' && typeof cards.act === 'function' ? cards : boceto;

// ═════════════════════════ La mesa de mentira ═════════════════════════
const NOW = 1_800_000_000_000;
const PEOPLE = [
  ['Nora', 'michi', 'estrellas', 'lumi', 'galaxia', 12, 3], ['Leo', 'rayo', 'basico', 'olmo', 'rayas', 7, 4], ['Vega', 'unicornio', 'arcoiris', 'tinta', 'cometa', 15, 2], ['Hugo', 'dino', 'basico', 'tuerca', 'confeti', 9, 5],
  ['Sara', 'panda', 'basico', 'brasa', 'pizarra', 11, 3], ['Iker', 'astro', 'fuego', 'cometa', 'galaxia', 4, 6], ['Lola', 'buho', 'basico', 'suspiro', 'lince', 18, 1], ['Omar', 'leon', 'cielo', 'lumi', 'mascaras', 6, 4],
].map(([name, avatar, frame, guide, back, level, grade], i) => ({ id: `p${i + 1}`, seat: i, name, avatar, frame, guide, back, level, grade }));

/** Como el motor: si cuánto tiempo hay dice algo que solo sabe esa persona (`own`), a los demás les llega sin hora ni segundos. */
const clockFor = ({ own = false, ...clock }, seat) => (own && clock.seat !== seat ? { ...clock, endsAt: null, ms: 0 } : clock);

/** Una mesa con `n` personas. `onChange(mesa)`: tras cada cambio, cuando saldrían los mensajes. */
export function mesaDeMentira({ seed, n = 4, config = {}, host = 'p1', watching = [], wins = [], quick = false, month = 5, onChange = () => {} }) {
  const rnd = createRng(seed), merged = mergeConfig(defaultConfig(), config);
  if (merged.problem) throw new Error(merged.problem.message);
  const people = PEOPLE.slice(0, n), t = {
    rnd, config: merged.config, people, host, watching, wins: people.map((_, i) => wins[i] ?? 0), quick, phase: 'lobby', now: NOW, startedAt: NOW, seq: 3 + n, turnSeq: 0, state: null, clock: null, windows: new Map(), events: [], animMs: 0,
    lock: 0, alarmAt: null, roundKey: null, resting: people.map(() => false), away: people.map(() => false), alone: null, left: 0, again: [],
  };
  const over = () => juego.over(t.state), sitting = people.map(({ id, seat }) => ({ key: id, seat })), gone = (seat) => Boolean(t.state?.r.gone[seat]);
  /** Lo que mira la calma de los emotes (tables-lib/calm.js), con los nombres de una mesa de verdad. */
  const calmRoom = {
    calm: newCalm(), ended: null, get phase() { return t.phase; }, get turnSeq() { return t.turnSeq; },
    engine: { t: { n, get state() { return t.state; } }, over, isGone: gone, isResting: (seat) => t.resting[seat] },
  };
  /** El único sitio donde cambia: como en §5.5, `seq` sube siempre y `turnSeq`, con las jugadas de turno o si cambia a quién se espera. */
  function settle(out, turn) { change(out, turn); onChange(table); }
  function change({ state, events }, turn) {
    const before = t.clock, was = { state: t.state, seat: before?.seat ?? null, turnSeq: t.turnSeq }, end = juego.over(state), w = end ? null : juego.waiting(state);
    if (before && w && (w.seat !== before.seat || w.kind !== before.kind)) turn = true;
    Object.assign(t, { state, events, seq: t.seq + 1, turnSeq: t.turnSeq + (turn ? 1 : 0), animMs: events.reduce((ms, e) => ms + juego.animMs(e), 0) });
    t.lock = Math.max(t.lock, t.now) + t.animMs;
    noteCalm(calmRoom, cardsCalm, sitting, events, was, t.lock + TABLE_TIMES.calmMs);
    if (end) return void Object.assign(t, { phase: 'finished', clock: null, alarmAt: null, alone: null }, t.windows.clear());
    const key = juego.roundKey(state);
    if (key !== t.roundKey) { t.roundKey = key; const ms = juego.alarmAt(state, { calm: t.config.pace === 'calm' }); t.alarmAt = ms === null ? null : t.lock + ms; }
    if (w.seat === null) t.alarmAt = null;
    if (turn || !before) t.clock = { seat: w.seat, kind: w.kind, endsAt: t.lock + w.ms, ms: w.ms, bank: null, own: w.own ?? false };
    const open = juego.windows(state);
    for (const k of t.windows.keys()) if (!open.some((o) => o.key === k)) t.windows.delete(k);
    for (const o of open) if (!t.windows.has(o.key)) { const from = t.lock + o.delayMs + o.graceMs; t.windows.set(o.key, { seat: o.seat, quiet: o.quiet, from, until: t.lock + o.delayMs + o.ms }); }
    if (t.resting.filter((x) => !x).length < 2) pause({ alone: true });
  }
  function pause({ alone }) {
    t.left = Math.max(TABLE_TIMES.resumeTurnMs, (t.clock.endsAt ?? 0) - t.now);
    Object.assign(t, { phase: 'paused', clock: { ...t.clock, endsAt: null, ms: t.left }, alone: alone ? { since: t.now, canFinishAt: t.now + TABLE_TIMES.aloneFinishMs } : null });
  }
  const check = (out) => { if (out.error) throw new Error(`jugada de mentira que no vale: ${out.error}`); return out; };
  const table = {
    t, over,
    start(starter = null) { t.phase = 'playing'; settle(juego.create({ config: t.config, seats: people.map((p) => ({ base: p.grade, step: C.firstStep(month) })), starter }, rnd), true); return table; },
    act(seat, move) {
      const out = check(juego.act(t.state, seat, move, rnd));
      if (out.quiet) { t.state = out.state ?? t.state; for (const k of t.windows.keys()) if (!juego.windows(t.state).some((o) => o.key === k)) t.windows.delete(k); return out.quiet; }
      settle(out, !juego.loose.includes(move.type));
      return null;
    },
    /** Pasa el tiempo: se cierran las ventanas, suena la última vuelta y se acaba el turno. */
    wait(ms) {
      const until = t.now + ms;
      while (t.phase === 'playing') {
        const [key, w] = [...t.windows].sort((a, b) => a[1].until - b[1].until)[0] ?? [null, { until: Infinity }], at = Math.min(w.until, t.alarmAt ?? Infinity, t.clock.endsAt);
        if (at > until) break;
        t.now = Math.max(t.now, at);
        if (at === w.until) { const out = check(juego.timeout(t.state, { window: key }, rnd)); if (w.quiet) { t.state = out.state; t.windows.delete(key); } else settle(out, false); }
        else if (at === t.alarmAt) { t.alarmAt = null; settle(juego.alarm(t.state, rnd), false); }
        else settle(check(juego.timeout(t.state, { seat: t.clock.seat, absent: false }, rnd)), true);
      }
      t.now = Math.max(t.now, until);
    },
    rest(seat) { t.resting[seat] = true; settle(juego.rest(t.state, seat, rnd), t.clock.seat === seat); },
    unrest(seat) {
      t.resting[seat] = false;
      if (t.phase === 'paused') Object.assign(t, { phase: 'playing', clock: { ...t.clock, endsAt: t.now + t.left }, alone: null });
      settle(juego.unrest(t.state, seat), false);
    },
    leave(seat) { t.away[seat] = true; settle(juego.leave(t.state, seat, rnd), true); },
    /** El servidor se ha apagado y acaba de volver: la mesa espera a su gente. */
    restart(offline = []) { for (const seat of offline) t.away[seat] = true; pause({ alone: false }); Object.assign(t, { seq: t.seq + 1, events: [], animMs: 0 }); },
    /** Al acabar: quién quiere otra. Con dos, corren los segundos. */
    again(list) { t.again = list; t.seq += 1; t.events = []; t.animMs = 0; t.now += 4000; if (list.filter(Boolean).length >= 2) t.clock = { seat: null, kind: 'again', endsAt: t.now + TABLE_TIMES.againMs, ms: TABLE_TIMES.againMs, bank: null }; },
    /** El `tb_room` de esa persona, sentada o mirando. */
    room(id = 'p1', rid = null) {
      const me = people.find((p) => p.id === id), seat = me?.seat ?? null, end = t.phase === 'finished' ? over() : null;
      return {
        t: S2C.room, ...(rid && { rid }), now: t.now, code: 'KM7RT', game: juego.id, phase: t.phase, seq: t.seq, turnSeq: t.turnSeq, quick: t.quick, config: { ...t.config }, host: t.host,
        people: people.map(({ grade: _, ...p }, i) => ({ ...p, connected: !t.away[i], resting: t.resting[i], again: t.again[i] ?? null, wins: t.wins[i] + (end?.winners.includes(i) ? 1 : 0) })), watching: t.watching.map((p) => ({ ...p, again: false })),
        clock: t.clock && clockFor(t.clock, seat), windows: [...t.windows].filter(([, w]) => !w.quiet || w.seat === seat).map(([key, w]) => ({ key, seat: w.seat, from: w.from, until: w.until })), alarmAt: t.phase === 'paused' ? null : t.alarmAt, alone: t.alone,
        events: t.events.map((e) => juego.showEvent(e, seat)).filter(Boolean), animMs: t.animMs, you: { id, seat, host: id === t.host, calcLevel: t.config.calc && me ? me.grade : null, muted: [], ...(me && { moment: tableMoment(calmRoom, cardsCalm, sitting.filter((p) => !gone(p.seat)), sitting[seat], t.now) }) },
        state: t.state && juego.view(t.state, seat), final: end && final(end, seat),
      };
    },
  };
  function final(end, seat) {
    const { table: all, moments, ...mine } = juego.summary(t.state, seat);
    return { winners: end.winners, reason: end.reason, ...all, moments, you: seat === null ? null : { ...prizes(end, seat, mine), calc: mine.calc } };
  }
  /** Lo que pagaría services/classics.js, sin topes del día: solo para que las cifras del ejemplo cuadren con premios.js. */
  function prizes(end, seat, { acts, calc }) {
    const real = (i) => juego.summary(t.state, i).acts >= PRIZES.real.acts, minutes = (t.now - t.startedAt) / 60_000, short = minutes < PRIZES.real.minutes, prize = short ? PRIZES.short : PRIZES.play, won = end.winners.includes(seat);
    const play = minutes >= PRIZES.short.minutes && acts >= PRIZES.real.acts, win = play && !short && won && people.some((_, i) => i !== seat && real(i)), each = calcPrize(people[seat].grade), right = Math.min(PRIZES.calc.perGame, calc?.right ?? 0);
    const coins = Math.round((play ? prize.coins : 0) + (win ? PRIZES.win.coins : 0) + right * each.coins), xp = (play ? prize.xp : 0) + right * each.xp;
    return { paid: { play, win, why: minutes < PRIZES.short.minutes ? 'tiny' : !play ? 'few' : short ? 'short' : won && !win ? 'rival' : null }, rewards: { ...emptyRewards(), coins, xp } };
  }
  return table;
}

// ═════════════════════════ Jugadores de mentira ═════════════════════════
/** Un paso de quien tenga que hacer algo. `how`: { right, call, doubt, bluff, hoard } probabilidades; `hoard`: el asiento 0 roba siempre. */
export function jugar(table, { right = 0.8, call = 0.7, pillar = 0.5, doubt = 0.4, hoard = false } = {}) {
  const { t } = table, { rnd } = t, { r, ops, askN } = t.state, seat = t.clock.seat;
  table.wait(t.animMs + 1500 + Math.floor(rnd() * 5000));
  if (t.phase !== 'playing' || t.state.r !== r || seat === null) return;                 // mientras pensaba, ha pasado algo: el siguiente paso ya lo ve
  const late = [...t.windows].find(([key, w]) => key.startsWith('late:') && w.from <= t.now);
  if (late && rnd() < pillar) { const by = r.hands.findIndex((_, i) => i !== late[1].seat && !r.gone[i] && !r.away[i]); if (by >= 0) return void table.act(by, { type: 'catch', window: late[0] }); }
  const can = R.playable(r, seat);
  if (r.phase === 'solve') { const { result } = ops[r.solving.card]; if (R.canCall(r, seat) && rnd() < call) table.act(seat, { type: 'call' }); return void table.act(seat, { type: 'answer', n: askN, value: rnd() < right ? result : result + 1 + Math.floor(rnd() * 3) }); }
  if (r.phase === 'color') return void table.act(seat, { type: 'color', color: R.bestColor(r, seat) });
  if (r.phase === 'doubt') return void table.act(seat, { type: rnd() < doubt ? 'doubt' : 'accept' });
  if (!can.length || (hoard && seat === 0)) return void table.act(seat, { type: r.phase === 'drawn' ? 'keep' : 'draw' });
  if (R.canCall(r, seat) && rnd() < call) table.act(seat, { type: 'call' });
  const plain = can.filter((id) => id[0] !== 'w'), from = plain.length && rnd() < 0.8 ? plain : can, id = from[Math.floor(rnd() * from.length)];
  table.act(seat, { type: 'play', card: id, color: R.bestColor(r, seat), swapWith: null });
}

// ═════════════════════════ Las 33 situaciones ═════════════════════════
const on = (table, name) => table.t.events.find((e) => e.t === name);
const hand = ({ t }, seat = 0) => t.state.r.hands[seat].length;
const quiet = ({ t }) => t.state.r.late.length === 0 && t.state.r.turns >= 6 && !t.state.r.away.some(Boolean) && hand({ t }) <= 9;
/** Se prueban partidas con otra semilla hasta que `when` dice que sí. `then`: lo último antes de mirar. */
function find(id, options, when, { play = {}, then = null, after = null, viewer = 'p1' } = {}) {
  for (let i = 1; i <= 6000; i++) {
    const table = mesaDeMentira({ seed: `${id}-${i}`, ...options }).start();
    for (let k = 0; k < 900 && !table.over(); k++) {
      if (when(table)) break;
      after?.(table, k);
      if (table.t.phase !== 'playing' || when(table)) break;
      jugar(table, play);
    }
    if (when(table)) { then?.(table); return { table, msg: table.room(viewer) }; }
  }
  throw new Error(`${id}: no ha salido en 6000 partidas`);
}
const lobby = (o) => { const table = mesaDeMentira({ seed: 'espera', ...o }); return { table, msg: table.room('p1', 'tkqzpwa-3') }; };
const phase = (name) => (T) => T.t.phase === 'playing' && T.t.state.r.phase === name;
const mine = (T) => T.t.state.r.turn === 0, others = (T) => T.t.state.r.turn !== 0;
const ends = (T) => T.t.phase === 'finished';
const calc = { calc: true };

/** id → [qué es, cómo se encuentra]. En todas mira Nora (p1, asiento 0), que manda en la sala; en «mirando», Sara, que no está sentada. */
export const SCENES = {
  'espera-sola': ['En la espera, sin nadie más', () => lobby({ n: 1 })],
  'espera-llena': ['En la espera, ocho personas', () => lobby({ n: 8, wins: [1, 0, 2] })],
  'espera-calculo': ['En la espera, con cálculo y cuatro personas: sale el consejo de las 5 cartas', () => lobby({ n: 4, config: { calc: true, kinds: ['tablas', 'division'], tables: [6, 7, 8] } })],
  'mi-turno': ['Me toca y tengo varias que valen', () => find('mi-turno', {}, (T) => phase('play')(T) && mine(T) && quiet(T) && hand(T) >= 5 && hand(T) <= 8 && R.playable(T.t.state.r, 0).length === 3)],
  'turno-ajeno': ['Le toca a Leo', () => find('turno-ajeno', {}, (T) => phase('play')(T) && T.t.state.r.turn === 1 && quiet(T) && hand(T) >= 5 && Boolean(on(T, 'play')))],
  'nada-que-echar': ['Me toca y no vale ninguna: a robar', () => find('nada-que-echar', {}, (T) => phase('play')(T) && mine(T) && quiet(T) && hand(T) >= 5 && !R.playable(T.t.state.r, 0).length)],
  'robada-vale': ['He robado una que vale: echarla o quedármela', () => find('robada-vale', {}, (T) => phase('drawn')(T) && mine(T) && quiet(T))],
  'color-de-salida': ['La primera carta es un cambia color: elijo yo', () => find('color-de-salida', {}, (T) => phase('color')(T) && mine(T))],
  'calcular-yo': ['He echado un número: me toca calcular', () => find('calcular-yo', { config: calc }, (T) => phase('solve')(T) && mine(T) && quiet(T) && hand(T) >= 4)],
  'calcula-otra-siguiente': ['Calcula otra persona y luego voy yo: puedo dejar elegida la mía, y tengo mi «¿Y tú?»', () => find('calcula-otra-siguiente', { config: calc }, (T) => phase('solve')(T) && others(T) && quiet(T) && T.t.state.sides[0]?.n === T.t.state.askN && R.preview(T.t.state.r)?.seat === 0 && R.preview(T.t.state.r).cards.length >= 2)],
  'calcula-otra': ['Calcula otra persona y no soy la siguiente: solo mi «¿Y tú?»', () => find('calcula-otra', { config: calc }, (T) => phase('solve')(T) && others(T) && quiet(T) && T.t.state.sides[0]?.n === T.t.state.askN && R.preview(T.t.state.r)?.seat !== 0)],
  'fallo-propio': ['He fallado: la solución, el truco y robo 2', () => find('fallo-propio', { config: calc }, (T) => { const e = on(T, 'solved'); return phase('play')(T) && e?.seat === 0 && !e.ok && e.value !== null && quiet(T); })],
  'fallo-ajeno': ['Ha fallado otra persona: solo se ve que roba 2', () => find('fallo-ajeno', { config: calc }, (T) => { const e = on(T, 'solved'); return phase('play')(T) && e && e.seat !== 0 && !e.ok && quiet(T); })],
  'me-echan-mas4': ['Me echan un +4: ¿me lo creo?', () => find('me-echan-mas4', {}, (T) => phase('doubt')(T) && mine(T) && quiet(T) && hand(T) >= 4)],
  'duda-otra': ['Otra persona se piensa el +4 de una tercera', () => find('duda-otra', {}, (T) => phase('doubt')(T) && others(T) && T.t.state.r.doubt.by !== 0 && quiet(T))],
  'farol-cazado': ['No me lo he creído, y era un farol: roba él y juego yo', () => find('farol-cazado', {}, (T) => { const e = on(T, 'doubted'); return e?.seat === 0 && e.ok && phase('play')(T); }, { play: { doubt: 1 } })],
  'duda-fallada': ['No me lo he creído, y era verdad: robo 6', () => find('duda-fallada', {}, (T) => { const e = on(T, 'doubted'); return e?.seat === 0 && !e.ok && phase('play')(T); }, { play: { doubt: 1 } })],
  'ventana-pillar': ['Una persona se ha quedado con una sin avisar: se la puede pillar', () => find('ventana-pillar', {}, (T) => phase('play')(T) && T.t.state.r.late.length === 1 && T.t.state.r.late[0].seat !== 0 && Boolean(on(T, 'play'))), { play: { call: 0 } }],
  'me-pillan': ['Me han pillado: robo 2', () => find('me-pillan', {}, (T) => on(T, 'caught')?.seat === 0, { play: { call: 0, pillar: 1 } })],
  'descansa-alguien': ['Hugo descansa: se le salta', () => find('descansa-alguien', {}, (T) => phase('play')(T) && T.t.resting[3] && mine(T) && hand(T) >= 4, { after: (T, k) => { if (k === 14 && T.t.state.r.phase === 'play') T.rest(3); } })],
  'dos-sin-avisar': ['Dos personas a la vez con una carta y sin avisar', () => find('dos-sin-avisar', {}, (T) => phase('play')(T) && T.t.state.r.late.length === 2 && T.t.state.r.late.every((x) => x.seat !== 0), { play: { call: 0, pillar: 0 } })],
  'penultima-calculo': ['Calculo con una sola carta en la mano: «¡Última!» está en el panel', () => find('penultima-calculo', { config: calc }, (T) => phase('solve')(T) && mine(T) && hand(T) === 1 && R.canCall(T.t.state.r, 0), { play: { call: 0 } })],
  'a-solas': ['Los demás descansan: la mesa está parada', () => find('a-solas', { n: 2 }, (T) => T.t.phase === 'paused' && mine(T), { after: (T, k) => { if (k === 9 && T.t.state.r.phase === 'play') T.rest(1); } })],
  'en-pausa': ['El servidor acaba de volver y falta gente', () => find('en-pausa', { config: calc }, (T) => phase('solve')(T) && mine(T) && quiet(T) && hand(T) >= 3, { then: (T) => T.restart([2, 3]) })],
  'entre-rondas': ['Se ha acabado una ronda de tres', () => find('entre-rondas', { config: { match: 'three' } }, (T) => phase('end')(T) && T.t.state.roundN === 2)],
  'ultima-vuelta': ['Ha sonado la última vuelta', () => find('ultima-vuelta', { config: { ...calc, pace: 'calm' } }, (T) => phase('play')(T) && Boolean(on(T, 'bell')) && mine(T) && quiet(T), { play: { right: 0.55 } })],
  'final-normal': ['Ha ganado Leo', () => find('final-normal', { wins: [1, 0, 0, 1] }, (T) => ends(T) && T.over().winners[0] === 1 && T.t.state.stats[0].doubts > 0 && hand(T) >= 2)],
  'final-calculo': ['He ganado yo, con cálculo, y dos se me han resistido', () => find('final-calculo', { config: calc }, (T) => ends(T) && T.over().winners[0] === 0 && T.over().reason === 'empty' && T.t.state.stats[0].missed.length === 2 && T.t.state.stats[0].best >= 4)],
  'final-puntos': ['Tres rondas a puntos: ha ganado Vega, y dos quieren otra', () => find('final-puntos', { config: { match: 'three' } }, (T) => ends(T) && T.over().winners.join() === '2', { then: (T) => T.again([null, true, true, false]) })],
  'final-medias': ['Se han ido los demás: a medias', () => find('final-medias', { n: 2, config: calc }, ends, { after: (T, k) => { if (k === 24) T.leave(1); } })],
  mirando: ['Miro una partida con cálculo: ninguna mano y ninguna operación', () => find('mirando', { config: calc, watching: [{ id: 'p9', name: 'Sara' }] }, (T) => phase('solve')(T) && quiet(T), { viewer: 'p9' })],
  'dos-personas': ['Una partida de dos, acumulando: me llega un +2 y tengo otro', () => find('dos-personas', { n: 2, config: { stack: true } }, (T) => phase('play')(T) && mine(T) && quiet(T) && hand(T) >= 4 && T.t.state.r.debt?.n === 2 && R.playable(T.t.state.r, 0).length >= 1)],
  'ocho-veinte': ['Ocho personas y yo con 20 cartas', () => find('ocho-veinte', { n: 8, config: { drawUntil: true } }, (T) => phase('play')(T) && mine(T) && hand(T) === 20 && R.playable(T.t.state.r, 0).length > 0, { play: { hoard: true } })],
};

/** Los 33, comprobados uno a uno. @returns {Record<string, object>} */
export function makeExamples() {
  return Object.fromEntries(Object.entries(SCENES).map(([id, [, make]]) => {
    const { table, msg } = make(), seat = msg.you.seat, bad = [...roomProblems(msg), sizeProblem(msg), ...(table.t.state ? leakProblems(msg, table.t.state, seat) : [])].filter(Boolean);
    if (bad.length) throw new Error(`${id}:\n  ${bad.join('\n  ')}`);
    return [id, msg];
  }));
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--escribir')) {
  const lines = Object.entries(makeExamples()).map(([id, msg]) => `  // ${SCENES[id][0]}\n  '${id}': ${JSON.stringify(msg)},`);
  writeFileSync(new URL('../public/dev/clasicos-ejemplos.js', import.meta.url), `// «Clásicos» en línea · ${lines.length} MENSAJES DE EJEMPLO: un \`tb_room\` de cada situación (docs/CLASICOS.md §6.2 y §16.1).
//
// HECHO A MÁQUINA: salen de partidas jugadas con las reglas de verdad y pasadas por view(). No se tocan a mano. Son el acuerdo entre quienes
// hacen las mesas, las cartas y las pantallas: tests/unit/clasicos-contrato.test.js vigila que cuadren con lo que manda el servidor.
// Se rehacen con  node tests/clasicos-ejemplos-kit.js --escribir
//
//   import { EXAMPLES } from '/dev/clasicos-ejemplos.js';      EXAMPLES['mi-turno'] → el \`tb_room\` que recibe Nora (p1, asiento 0)
// Las horas son de mentira: para que corra un reloj, súmale a todas (now, endsAt, from, until, alarmAt, since, canFinishAt) lo que haya entre \`now\` y Date.now().
export const EXAMPLES = {
${lines.join('\n')}
};
`);
  console.log(`${lines.length} ejemplos`);
}
