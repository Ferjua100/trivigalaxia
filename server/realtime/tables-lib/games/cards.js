// Clásicos · La Última Carta: el ADAPTADOR para la base común de mesas (contrato: docs/CLASICOS.md §3, §4, §5.1 y §6).
//
// Funciones PURAS: ni reloj, ni sala, ni nombres, ni base de datos, y no modifican lo que reciben. Las reglas son de shared/clasicos/cartas.js
// y las operaciones, de calculo.js; aquí se juntan: cada número que entra en una mano estrena una operación del nivel de quien la tiene, el
// peldaño sube y baja, y se lleva la cuenta de lo que hace falta al acabar. Lo que hay que apuntar en la base sale en `notes` (calc, track y
// side, nada más); una respuesta sin conexión (`absent`) roba 2 pero no apunta nada ni mueve el peldaño.
//
// EL ESTADO (nunca viaja entero; ninguna hora dentro):
//   { config, r, match, ops: { carta: op }, tracks, recent, again, askN, sides: { asiento: { n, op } }, stats, said, table, rounds, roundN, result }
//   r        la ronda de cartas.js                       ops      operaciones enteras: las de las manos y la que se está haciendo
//   tracks   nivel y peldaño de cada cual                recent   las claves de las 6 últimas que ha hecho, para no repetirlas
//   again    las que se le resisten: vuelven a salir     askN     el número de la última pregunta: una respuesta tardía no contesta a la siguiente
//   sides    los «¿Y tú?» abiertos                       said     quién ha avisado y aún no se le ha contado
//   stats    por asiento, para el final y los premios    table    cambios de sentido y de color de la partida
//   rounds   las rondas acabadas                         result   null, o { winners, reason }: la partida ha acabado y ya no cambia
//
// PARA EL MOTOR, lo que no se ve en las firmas de §5.1:
//   · en 'answer', `move.ms` (lo que ha tardado) lo pone el servidor, nunca el cliente: solo sirve para la nota `calc`. Sin él, 0
//   · `waiting().own`: los segundos de una operación delatan el curso de quien la hace. A los demás, `clock` va sin hora ni segundos
//   · tras `over()`, nada cambia ya el resultado: irse o descansar devuelven el mismo estado · irse entre rondas también puede acabar la partida
//   · los momentos salen completos de aquí, también 'tamed' (la operación domada): no hay que añadir ninguno
//
// Lo que ve cada cual se escribe CAMPO A CAMPO: nunca se copia el estado quitándole cosas, porque lo que se olvidara quitar saldría por el cable.
import * as R from '../../../../shared/clasicos/cartas.js';
import * as C from '../../../../shared/clasicos/calculo.js';
import { LIMITS, LOOSE, MOMENTS, VALUE_MAX, eventMs } from '../../../../shared/clasicos/online.js';
import { defaultConfig, mergeConfig, rulesOf, variantOf } from '../../../../shared/clasicos/opciones.js';

const RECENT = 6, AGAIN_MAX = 12, MISSED_MAX = 10;         // §4.4. De las falladas se guardan unas pocas más que las que se enseñan
const TAMED = 2;                                           // dos veces bien y deja de resistirse, como en calc_resisted (§8.2)
const isNumber = (id) => R.card(id).number !== null;
const calmOf = (config) => config.pace === 'calm';
const chosen = ({ kinds, tables }) => ({ kinds: kinds.length ? kinds : null, tables: tables.length ? tables : null });
const without = (o, key) => { const { [key]: _, ...rest } = o; return rest; };
const still = (state) => ({ state, events: [] });
/** Cambia lo de un asiento en una de las listas. */
const patch = (state, seat, fields) => ({ ...state, ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, state[key].with(seat, value)])) });
const stat = (state, seat, fields) => patch(state, seat, { stats: { ...state.stats[seat], ...fields } });

// ═════════════════════════ Lo que se lleva por asiento ═════════════════════════
/**
 * acts: turnos en los que ha hecho algo (uno por turno; lo que hace el reloj no cuenta) · seen: el último contado · calls: avisos que han valido ·
 * wilds: rondas ganadas con un comodín · right, total, run, best: operaciones · byLevel: bien, por curso de la operación (1.º primero) · side: «¿Y tú?» bien ·
 * list: las últimas · missed: las falladas, enteras, sin repetir · hard: { clave: seguidas bien } de las que se le resisten · tamed: [cuántas, la última]
 */
const newStats = (again) => ({ acts: 0, seen: null, played: 0, calls: 0, caught: 0, doubts: 0, wilds: 0, right: 0, total: 0, run: 0, best: 0, byLevel: [0, 0, 0, 0, 0, 0], side: 0, list: [], missed: [], hard: Object.fromEntries(again.map((key) => [key, 0])), tamed: [0, null] });
/** Una jugada propia: cuenta el turno, una vez aunque se robe y luego se eche. */
function acted(state, seat, fields = {}) {
  const x = state.stats[seat], seen = `${state.roundN}.${state.r.turns}`;
  return stat(state, seat, { ...fields, seen, acts: x.acts + (x.seen === seen ? 0 : 1) });
}

// ═════════════════════════ Operaciones ═════════════════════════
/** Las de todas las manos. Se conserva la de una carta que sigue en la misma mano; la que entra estrena, y la que sale la pierde. */
function dealOps({ ops, tracks, recent, again, config, r: before }, r, rnd) {
  const next = {};
  if (r.solving) next[r.solving.card] = ops[r.solving.card];
  r.hands.forEach((hand, seat) => {
    const had = new Set(before?.hands[seat]), avoid = new Set(recent[seat]), fresh = [];
    for (const id of hand) if (isNumber(id)) { if (had.has(id) && ops[id]) { next[id] = ops[id]; avoid.add(ops[id].key); } else fresh.push(id); }
    for (const id of fresh) { next[id] = C.makeOp({ n: R.card(id).number, level: tracks[seat].level, step: tracks[seat].step, ...chosen(config), avoid, again: again[seat] }, rnd); avoid.add(next[id].key); }
  });
  return next;
}
/** «¿Y tú?»: al empezar a calcular alguien, a cada persona que espera, UNA suya con el mismo número; si aún tiene otra abierta, no. */
function openSides({ sides, tracks, recent, config }, r, ops, askN, rnd) {
  const { seat: solver, card } = r.solving, next = { ...sides };
  r.hands.forEach((hand, seat) => {
    if (seat === solver || r.gone[seat] || r.away[seat] || next[seat]) return;
    const avoid = [ops[card].key, ...recent[seat], ...hand.flatMap((id) => (ops[id] ? [ops[id].key] : []))];
    next[seat] = { n: askN, op: C.sideOp(R.card(card).number, { level: tracks[seat].level, step: tracks[seat].step, ...chosen(config), avoid }, rnd) };
  });
  return next;
}

// ═════════════════════════ Después de cada cambio ═════════════════════════
/** El ÚNICO sitio por donde pasa un cambio de la ronda. `out`: lo que devuelve cartas.js, sin error. */
function apply(state, { r, events }, rnd, notes = []) {
  const before = state.r, next = { ...state, r };
  if (state.config.calc) {
    next.ops = dealOps(state, r, rnd);
    if (r.solving && before?.phase !== 'solve') { next.askN = state.askN + 1; next.sides = openSides(state, r, next.ops, next.askN, rnd); }
    // se cierran al tocarle, al descansar, al irse y al acabar la ronda
    const closed = Object.keys(next.sides).filter((seat) => r.phase === 'end' || Number(seat) === r.turn || r.gone[seat] || r.away[seat]);
    if (closed.length) next.sides = closed.reduce(without, next.sides);
  }
  const turns = events.filter((e) => e.t === 'direction').length, wilds = events.filter((e) => e.t === 'play' && R.card(e.card).wild).length;
  if (turns || wilds) next.table = { directions: state.table.directions + turns, wilds: state.table.wilds + wilds };
  // un aviso cuenta cuando se queda de verdad con una carta: avisar y acabar robando, no
  for (const e of events) if (e.t === 'call') next.said = next.said.with(e.seat, true);
  next.said.forEach((said, seat) => {
    if (!said) return;
    if (!r.called[seat]) next.said = next.said.with(seat, false);
    else if (r.hands[seat].length <= 1 && r.solving?.seat !== seat) { next.said = next.said.with(seat, false); next.stats = stat(next, seat, { calls: next.stats[seat].calls + 1 }).stats; }
  });
  if (r.phase === 'end' && before?.phase !== 'end') endRound(next, r);
  return { state: next, events, notes };
}
/** Se acaba una ronda: sus puntos y, si no queda otra, el resultado. `next` es nuestro. Una ronda cortada porque se han ido no se apunta. */
function endRound(next, r) {
  if (r.reason === 'alone') { next.result = { winners: [], reason: 'alone' }; return; }
  next.match = R.addRound(next.match, r);
  next.rounds = [...next.rounds, { winners: r.winners, points: R.roundPoints(r) }];
  if (r.reason === 'empty' && R.card(r.pile.at(-1)).wild) next.stats = stat(next, r.winners[0], { wilds: next.stats[r.winners[0]].wilds + 1 }).stats;
  const end = R.matchResult(next.match, next.config.match, r.gone);
  if (end) next.result = { winners: end.winners, reason: r.reason };
}
/** Reparte una ronda. */
function deal(state, dealer, rnd, { gone, away } = {}) {
  const none = state.stats.map(() => false), from = { ...state, r: null, ops: {}, sides: {}, said: none, roundN: state.roundN + 1 };
  return apply(from, R.newRound({ players: none.length, rules: rulesOf(state.config), dealer, gone, away }, rnd), rnd);
}
/** Quién reparte la siguiente: el asiento de al lado, sin contar a quien no está (si no, empezaría dos veces la misma persona). */
function nextDealer({ n, dealer, gone, away }) {
  const order = Array.from({ length: n }, (_, k) => (dealer + 1 + k) % n);
  return order.find((i) => !gone[i] && !away[i]) ?? order[0];
}

/** Se resuelve la operación. `value` null: se ha acabado el tiempo. `absent`: no estaba; roba 2, pero no se apunta nada ni se mueve su peldaño. */
function resolve(state, value, rnd, { absent = false, ms = 0 } = {}) {
  const { seat, card } = state.r.solving, op = state.ops[card], ok = value !== null && C.check(op, value), out = R.solve(state.r, seat, ok, rnd);
  out.events[0] = { ...out.events[0], text: op.text, result: op.result, value, ...(!ok && { trick: C.trick(op) }) };
  const next = patch(state, seat, { recent: [...state.recent[seat], op.key].slice(-RECENT) });
  if (absent) return apply(next, out, rnd);
  const track = C.nextStep(state.tracks[seat], ok, chosen(state.config)), x = state.stats[seat], run = ok ? x.run + 1 : 0;
  const hard = learn(x.hard, op.key, ok), tamed = ok && Object.hasOwn(x.hard, op.key) && !Object.hasOwn(hard, op.key), missed = x.missed.filter((o) => o.key !== op.key || (ok && !tamed));
  const again = state.again[seat].filter((key) => key !== op.key || (ok && !tamed));
  const scored = patch(next, seat, {
    tracks: track, again: ok ? again : [...again, op.key].slice(-AGAIN_MAX),
    stats: {
      ...x, right: x.right + ok, total: x.total + 1, run, best: Math.max(x.best, run), byLevel: ok ? x.byLevel.with(op.course - 1, x.byLevel[op.course - 1] + 1) : x.byLevel,
      list: [...x.list, { text: op.text, result: op.result, ok, value }].slice(-LIMITS.calcList), missed: ok ? missed : [...missed, op].slice(-MISSED_MAX), hard, tamed: tamed ? [x.tamed[0] + 1, op.text] : x.tamed,
    },
  });
  return apply(scored, out, rnd, [
    { t: 'calc', seat, skill: op.skill, key: op.key, fact: op.fact ?? null, level: op.course, op, ok, late: value === null, ms },
    { t: 'track', seat, track },
  ]);
}
/** Las que se le resisten: al fallar, a cero; dos veces bien, fuera. Lo que no se resistía y sale bien no entra. */
function learn(hard, key, ok) {
  if (!ok) return { ...hard, [key]: 0 };
  if (!Object.hasOwn(hard, key)) return hard;
  return hard[key] + 1 >= TAMED ? without(hard, key) : { ...hard, [key]: hard[key] + 1 };
}

// ═════════════════════════ Jugar ═════════════════════════
/** En qué fases vale cada jugada de turno. Las demás (LOOSE) no miran el turno. */
const WHEN = Object.freeze({ play: ['play', 'drawn'], draw: ['play'], keep: ['drawn'], color: ['color'], answer: ['solve'], accept: ['doubt'], doubt: ['doubt'] });
const valid = (value) => Number.isInteger(value) && value >= 0 && value <= VALUE_MAX;

function act(state, seat, move, rnd) {
  const { r } = state, { type } = move;
  if (r.phase === 'end') return { error: 'not_now' };
  if (type === 'call') return callOut(state, seat, move, rnd);
  if (type === 'catch') return catchOut(state, seat, move, rnd);
  if (type === 'side') return answerSide(state, seat, move);
  if (!Object.hasOwn(WHEN, type)) return { error: 'not_now' };
  if (seat !== r.turn) return { error: 'not_your_turn' };
  if (!WHEN[type].includes(r.phase)) return { error: 'not_now' };
  if (type === 'answer') {
    if (move.n !== state.askN) return { error: 'not_now' };
    if (!valid(move.value)) return { error: 'validation' };                  // no gasta el intento
    const top = C.secondsOf(state.ops[r.solving.card], calmOf(state.config)) * 1000;
    return resolve(state, move.value, rnd, { ms: Number.isInteger(move.ms) ? Math.min(top, Math.max(0, move.ms)) : 0 });
  }
  const x = state.stats[seat];
  const [out, fields] = {
    play: () => [R.play(r, seat, move, rnd), { played: x.played + 1 }],
    draw: () => [R.draw(r, seat, rnd)],
    keep: () => [R.keep(r, seat)],
    color: () => [R.pickColor(r, seat, move.color)],
    accept: () => [R.accept(r, seat, rnd)],
    doubt: () => [R.doubt(r, seat, rnd), { doubts: x.doubts + (r.doubt.guilty ? 1 : 0) }],
  }[type]();
  return out.error ? out : apply(acted(state, seat, fields), out, rnd);
}
const lateKey = ({ seat, at }) => `late:${seat}:${at}`;
/** «¡Última!»: con dos en la mano, mientras calcula, o después, en su rato. */
function callOut(state, seat, move, rnd) {
  const { r } = state;
  if (move.window && !r.late.some((x) => x.seat === seat && lateKey(x) === move.window)) return { error: 'late' };
  const out = R.call(r, seat);
  return out.error ? { error: 'not_now' } : apply(state, out, rnd);
}
/** «¡Te pillé!» sobre el rato de otra persona. Si ese rato ya no está, ha llegado tarde: no cuesta nada. */
function catchOut(state, seat, move, rnd) {
  const late = state.r.late.find((x) => lateKey(x) === move.window);
  if (!late) return { error: 'late' };
  const out = R.catchLate(state.r, seat, late.seat, rnd);
  return out.error ? { error: 'not_now' } : apply(stat(state, seat, { caught: state.stats[seat].caught + 1 }), out, rnd);
}
/** «¿Y tú?»: solo lo ve quien contesta. Se cierra acierte o no, y fallarla no se apunta en ningún sitio más. */
function answerSide(state, seat, { n, value }) {
  const mine = state.sides[seat];
  if (!mine || mine.n !== n) return { error: 'late' };
  if (!valid(value)) return { error: 'validation' };
  const right = C.check(mine.op, value), next = { ...state, sides: without(state.sides, seat) };
  return { quiet: { right, result: mine.op.result }, state: right ? stat(next, seat, { side: state.stats[seat].side + 1 }) : next, notes: [{ t: 'side', seat, ok: right }] };
}

/** Se acaba un tiempo: el del turno, el de una ventana o la pausa entre rondas. Nunca devuelve error. */
function timeout(state, { window = null, absent = false }, rnd) {
  const { r, config } = state;
  if (window) {
    const late = r.late.find((x) => lateKey(x) === window), side = Object.keys(state.sides).find((seat) => sideKey(seat, state.sides[seat]) === window);
    if (late) return apply(state, R.closeLate(r, late.seat), rnd);
    return still(side ? { ...state, sides: without(state.sides, side) } : state);
  }
  if (state.result) return still(state);
  if (r.phase === 'end') return deal(state, nextDealer(r), rnd, r);
  if (r.phase === 'solve') return resolve(state, null, rnd, { absent, ms: C.secondsOf(state.ops[r.solving.card], calmOf(config)) * 1000 });
  return apply(state, R.timeout(r, rnd), rnd);
}
const sideKey = (seat, { n }) => `side:${seat}:${n}`;

/** Se va. Entre rondas también puede quedar una sola persona: ya no hay siguiente. */
function leave(state, seat, rnd) {
  if (state.result || state.r.gone[seat]) return still(state);
  const out = apply(state, R.leave(state.r, seat, rnd), rnd);
  if (out.state.result || out.state.r.gone.filter((gone) => !gone).length > 1) return out;
  const result = { winners: [], reason: 'alone' };
  return { ...out, state: { ...out.state, result }, events: [...out.events, { t: 'end', ...result }] };
}
/** Descansa. Si estaba calculando cuenta como sin tiempo, sin apuntarlo. Entre rondas, la siguiente ya empieza sin contar con ella. */
function rest(state, seat, rnd) {
  const { r } = state;
  if (state.result || r.gone[seat] || r.away[seat]) return still(state);
  if (r.phase === 'end') return { state: { ...state, r: { ...r, away: r.away.with(seat, true) } }, events: [{ t: 'rest', seat }] };
  if (r.solving?.seat !== seat) return apply(state, R.rest(r, seat, rnd), rnd);
  const late = resolve(state, null, rnd, { absent: true });
  const then = rest(late.state, seat, rnd);
  return { ...then, events: [...late.events, ...then.events] };
}
function unrest(state, seat) {
  const { r } = state;
  if (state.result || r.gone[seat] || !r.away[seat]) return still(state);
  if (r.phase === 'end') return { state: { ...state, r: { ...r, away: r.away.with(seat, false) } }, events: [{ t: 'back', seat }] };
  return apply(state, R.unrest(r, seat), null);              // no reparte nada: no hace falta azar
}

// ═════════════════════════ A quién se espera ═════════════════════════
/** `own`: ese tiempo dice el nivel de quien calcula (30 s son de 1.º), así que solo lo puede ver esa persona. */
function waiting({ config, r, ops }) {
  if (r.phase === 'end') return { seat: null, kind: 'between', ms: R.TIMES.betweenRounds };
  if (r.phase === 'solve') return { seat: r.solving.seat, kind: 'solve', ms: C.secondsOf(ops[r.solving.card], calmOf(config)) * 1000, own: true };
  const ms = { play: R.TIMES.turn, drawn: R.TIMES.drawn, color: R.TIMES.color, doubt: R.TIMES.doubt }[r.phase];
  return { seat: r.turn, kind: r.phase, ms: ms * (calmOf(config) ? R.TIMES.calm : 1) };
}
/** Los ratos que corren a la vez que el turno. Con cálculo y un número, el de pillar empieza cuando se quita el «¡Bien!». */
const windows = ({ config, r, sides }) => [
  ...r.late.map((x) => ({ key: lateKey(x), seat: x.seat, delayMs: config.calc && isNumber(r.pile.at(-1)) ? R.TIMES.right : 0, graceMs: R.TIMES.lateGrace, ms: R.TIMES.late, hold: ['catch'], quiet: false })),
  ...Object.entries(sides).map(([seat, side]) => ({ key: sideKey(seat, side), seat: Number(seat), delayMs: 0, graceMs: 0, ms: C.secondsOf(side.op, calmOf(config)) * 1000, hold: [], quiet: true })),
];

// ═════════════════════════ Lo que ve cada cual ═════════════════════════
const inHand = ({ text, mark, short, shortMark }) => ({ text, mark, short, shortMark });

/** Lo que ve un asiento; con null, quien mira. */
function view(state, seat) {
  const { config, r, match, ops, askN, sides, roundN } = state;
  const sits = seat !== null, mine = r.solving && r.solving.seat === seat, op = mine ? ops[r.solving.card] : null, ahead = sits ? R.preview(r) : null;
  return {
    phase: r.phase, turn: r.turn, dir: r.dir, top: r.pile.at(-1), topOp: op?.text ?? null, color: r.color, deck: r.deck.length,
    debt: r.debt && { sign: r.debt.sign, n: r.debt.n },
    counts: r.hands.map((hand) => hand.length), called: [...r.called], resting: [...r.away], gone: [...r.gone], lap: r.lap && [...r.lap],
    round: { n: roundN, of: R.MATCHES[config.match].rounds, scores: [...match.scores], winners: r.winners && [...r.winners] },
    ask: r.solving && { n: askN, seat: r.solving.seat, card: r.solving.card, ...(op && { text: op.text, mark: op.mark }) },
    doubt: r.doubt && { by: r.doubt.by, color: r.doubt.color },
    next: ahead?.seat === seat ? { cards: ahead.cards } : null,
    side: sits && sides[seat] ? { n: sides[seat].n, text: sides[seat].op.text, mark: sides[seat].op.mark } : null,
    you: sits ? youOf(state, seat) : null,
  };
}
function youOf({ r, ops }, seat) {
  const can = R.playable(r, seat);
  return {
    hand: r.hands[seat].map((id) => ({ id, ...(ops[id] && { op: inHand(ops[id]) }) })), can, drawn: r.turn === seat ? r.drawn : null, canCall: R.canCall(r, seat),
    bluff: can.some((id) => R.card(id).sign === '+4') && R.bluffing(r, seat) && asked(r, seat),
  };
}
/** ¿Se le preguntaría al siguiente si se cree un +4? No, acumulando, con «cuando quieras» o si ya no le queda turno en la última vuelta. */
function asked(r, seat) {
  const victim = R.nextSeat(r, seat);
  return !r.rules.stack && !r.rules.freeFour && victim !== seat && (r.lap === null || r.lap.includes(victim));
}

/** Lo que se ve de cada suceso: a todos, esto y nada más. */
const SHOWN = Object.freeze({
  deal: ['n'], flip: ['card'], turn: ['seat'], play: ['seat', 'card', 'color'], solved: ['seat', 'ok'], draw: ['seat', 'n', 'why'], keep: ['seat'], color: ['seat', 'color'],
  skipped: ['seat', 'why'], direction: ['dir'], swap: ['seat', 'with'], rotate: ['dir'], reshuffle: ['n'], call: ['seat'], caught: ['seat', 'by'], doubt: ['seat', 'by'],
  doubted: ['seat', 'by', 'ok'], bell: ['turns'], left: ['seat'], rest: ['seat'], back: ['seat'], end: ['winners', 'reason'],
});
/** … y a quien ha hecho la operación, además: cuál era, lo que ha puesto (null: se acabó el tiempo) y, si ha fallado, el truco. */
const OWN_SOLVED = Object.freeze(['text', 'result', 'value', 'trick']);
function showEvent(event, seat) {
  if (!Object.hasOwn(SHOWN, event.t)) return null;
  const keys = event.t === 'solved' && seat !== null && event.seat === seat ? [...SHOWN.solved, ...OWN_SOLVED] : SHOWN[event.t];
  return Object.fromEntries([['t', event.t], ...keys.filter((key) => event[key] !== undefined).map((key) => [key, event[key]])]);
}

// ═════════════════════════ Al acabar ═════════════════════════
/**
 * Para el final y los premios.
 *   table    va tal cual en la raíz de `final`, igual para todos     moments   tres como mucho: los suyos y los de la mesa (con `seat` null, solo los de la mesa)
 *   y, si es de alguien: leftCards (null si se ha ido) · counts, lo que suma en los contadores cl:cards:* (`wildwins`: 1 si ha ganado la partida con un comodín) ·
 *   side, los «¿Y tú?» bien · calc, lo que se enseña en `final.you.calc` · calcBy, operaciones bien por curso de la operación [1.º … 6.º], para pagar cada una a lo suyo
 */
function summary({ config, r, match, rounds, stats, table, result }, seat) {
  const all = { counts: r.hands.map((hand) => hand.length), scores: [...match.scores], rounds: rounds.map(({ winners, points }) => ({ winners: [...winners], points: [...points] })) };
  const x = seat === null ? null : stats[seat];
  const n = { ...(x && { streak: x.best >= 3 ? x.best : 0, tamed: x.tamed[0], doubts: x.doubts, caught: x.caught, calls: x.calls, played: x.played }), ...table };
  const moments = Object.keys(MOMENTS).filter((id) => n[id] > 0).slice(0, LIMITS.moments).map((id) => ({ id, n: n[id], ...(MOMENTS[id].own && { seat }), ...(id === 'tamed' && { text: x.tamed[1] }) }));
  if (!x) return { acts: 0, table: all, moments };
  return {
    acts: x.acts, table: all, moments, leftCards: r.gone[seat] ? null : r.hands[seat].length, points: config.match === 'one' ? null : all.scores[seat],
    counts: { calls: x.calls, caught: x.caught, doubts: x.doubts, wildwins: result?.winners.includes(seat) && x.wilds > 0 ? 1 : 0 }, side: x.side, calcBy: [...x.byLevel],
    calc: config.calc ? { right: x.right, total: x.total, list: x.list.map(({ text, result: solution, ok, value }) => ({ text, result: solution, ok, value })), resisted: C.resisted(x.missed, LIMITS.resisted) } : null,
  };
}

export default Object.freeze({
  id: 'cards', slug: 'cartas', client: 1,
  seats: Object.freeze({ min: R.SEATS.min, usual: 4, max: (config) => R.maxSeats(config) }),
  config: Object.freeze({ defaults: defaultConfig, merge: mergeConfig }),
  variantOf,
  clock: () => ({ kind: 'turn' }),
  loose: LOOSE,
  animMs: eventMs,
  /** seats: [{ base, track, step, again }] — `base`, el nivel elegido; `track`, por dónde iba (si es de otro nivel no cuenta); `step`, con qué peldaño se estrena; `again`, claves. */
  create({ config, seats, starter }, rnd) {
    const n = seats.length, first = Number.isInteger(starter) ? starter % n : Math.min(n - 1, Math.floor(rnd() * n)), again = seats.map((s) => (s.again ?? []).slice(-AGAIN_MAX));
    return deal({
      config, r: null, match: R.newMatch(n), ops: {}, tracks: seats.map((s) => C.resumeTrack(s.track, s.base ?? 1, s.step)), recent: seats.map(() => []), again, askN: 0, sides: {},
      stats: again.map(newStats), said: seats.map(() => false), table: { directions: 0, wilds: 0 }, rounds: [], roundN: 0, result: null,
    }, (first + n - 1) % n, rnd);
  },
  waiting, windows, act, timeout, leave, rest, unrest, view, showEvent, summary,
  roundKey: (state) => state.roundN,
  /** Desde que empieza la ronda. «Con calma» no lo dobla. */
  alarmAt: ({ config }) => R.TIMES.round[config.calc ? 'calc' : 'normal'],
  alarm: (state, rnd) => (state.r.phase === 'end' || state.r.lap ? still(state) : apply(state, R.ringBell(state.r), rnd)),
  over: ({ result }) => result,
  /** La revancha la empieza quien va detrás de quien empezó esta. */
  nextStarter: ({ r }) => nextDealer({ ...r, dealer: nextDealer(r) }),
  save: (state) => state,
  load: (json) => json,
});
