// Clásicos · LA FORMA EXACTA de un `tb_room` y lo que no puede llevar: La Última Carta (docs/CLASICOS.md §6.2 a §6.4 y §14) y el ajedrez
// (docs/AJEDREZ.md §4.2 a §4.4). La raíz es la misma; cada juego pone sus opciones, su `state`, sus sucesos y su final, y se mira por `msg.game`.
//
//   roomProblems(msg)                 [] si el mensaje está bien; si no, qué campo falta, sobra o no es lo que tiene que ser, con su sitio
//   leakProblems(msg, state, seat)    solo cartas: lo que ese asiento no debería ver. Se busca en el TEXTO del mensaje, no en view(). `seat` null: quien mira
//   sizeProblem(msg)                  null, o cuánto se pasa
//
// Lo usan la prueba de contrato (con los ejemplos y con partidas nuevas) y quien haga las mesas, con lo que sale de verdad por el cable.
import { COLORS, deck } from '../shared/clasicos/cartas.js';
import { S2C, CARD_PHASES, DRAW_WHY, END_REASONS, EVENTS, LIMITS, MOMENTS, PAUSE_KINDS, RID, ROOM_PHASES } from '../shared/clasicos/online.js';
import { mergeConfig } from '../shared/clasicos/opciones.js';
import { BACKS, UNPAID } from '../shared/clasicos/premios.js';
import { ASKS, ENDS, EVENTS as CHESS_EVENTS, TIMES, UNPAID as CHESS_UNPAID } from '../shared/clasicos/ajedrez/opciones.js';
import { movesOf, replay } from '../shared/clasicos/ajedrez/partida.js';
import { PROMOTIONS, SQUARES, canMate, inCheck } from '../shared/clasicos/ajedrez/reglas.js';
import chess from '../server/realtime/tables-lib/games/chess.js';

const CARDS = new Set(deck());
// Cada pieza: (valor, sitio, apuntar) → nada. `apuntar` recibe lo que está mal.
const is = (name, test) => (v, at, bad) => { if (!test(v)) bad(`${at}: se esperaba ${name} y hay ${JSON.stringify(v)?.slice(0, 60)}`); };
const text = is('un texto', (v) => typeof v === 'string' && v.length > 0), flag = is('sí o no', (v) => typeof v === 'boolean');
const count = is('un entero desde cero', (v) => Number.isInteger(v) && v >= 0), time = is('una hora', (v) => Number.isInteger(v) && v > 1e12);
const seat = is('un asiento', (v) => Number.isInteger(v) && v >= 0 && v < 8), dir = is('1 o -1', (v) => v === 1 || v === -1), card = is('una carta', (v) => CARDS.has(v));
const oneOf = (list) => is(list.join('|'), (v) => list.includes(v));
const orNull = (what) => (v, at, bad) => { if (v !== null) what(v, at, bad); };
const listOf = (what) => (v, at, bad) => (Array.isArray(v) ? v.forEach((x, i) => what(x, `${at}[${i}]`, bad)) : bad(`${at}: se esperaba una lista`));
/** Ni un campo de más ni uno de menos. `extra`: los que pueden faltar. */
const object = (fields, extra = {}) => (v, at, bad) => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return void bad(`${at}: se esperaba un objeto y hay ${JSON.stringify(v)?.slice(0, 60)}`);
  for (const key of Object.keys(fields)) if (!Object.hasOwn(v, key)) bad(`${at}.${key}: falta`);
  for (const [key, value] of Object.entries(v)) { const what = fields[key] ?? extra[key]; if (what) what(value, `${at}.${key}`, bad); else bad(`${at}.${key}: sobra`); }
};
const flags = listOf(flag), seats = listOf(seat), color = oneOf(COLORS), mark = is('una posición', (v) => Number.isInteger(v) && v >= 0);

const EVENT = {
  deal: { n: count }, flip: { card }, turn: { seat }, play: { seat, card, color }, solved: { seat, ok: flag }, draw: { seat, n: count, why: oneOf(DRAW_WHY) }, keep: { seat }, color: { seat, color },
  skipped: { seat, why: oneOf(['skip', 'turn', '+2', '+4']) }, direction: { dir }, swap: { seat, with: seat }, rotate: { dir }, reshuffle: { n: count }, call: { seat }, caught: { seat, by: seat },
  doubt: { seat, by: seat }, doubted: { seat, by: seat, ok: flag }, bell: { turns: count }, left: { seat }, rest: { seat }, back: { seat }, end: { winners: seats, reason: oneOf(END_REASONS) },
};
const event = (v, at, bad) => {
  if (!EVENTS.includes(v?.t) || !EVENT[v.t]) return void bad(`${at}.t: no hay ningún suceso «${v?.t}»`);
  object({ t: text, ...EVENT[v.t] }, v.t === 'solved' ? { text, result: count, value: orNull(count), trick: text } : {})(v, at, bad);
};
const moment = (v, at, bad) => {
  if (!MOMENTS[v?.id]) return void bad(`${at}.id: no hay ningún momento «${v?.id}»`);
  object({ id: text, n: count, ...(v.id === 'tamed' && { text }) }, { seat })(v, at, bad);
};
const opInHand = object({ text, mark, short: text, shortMark: mark });
const STATE = {
  phase: oneOf(CARD_PHASES), turn: seat, dir, top: card, topOp: orNull(text), color: orNull(color), deck: count, debt: orNull(object({ sign: oneOf(['+2', '+4']), n: count })),
  counts: listOf(count), called: flags, resting: flags, gone: flags, lap: orNull(seats), round: object({ n: count, of: orNull(count), scores: listOf(count), winners: orNull(seats) }),
  ask: orNull(object({ n: count, seat, card }, { text, mark })), doubt: orNull(object({ by: seat, color })), next: orNull(object({ cards: listOf(card) })), side: orNull(object({ n: count, text, mark })),
  you: orNull(object({ hand: listOf(object({ id: card }, { op: opInHand })), can: listOf(card), drawn: orNull(card), canCall: flag, bluff: flag })),
};
const REWARDS = { coins: count, gems: count, xp: count, levelUps: listOf(() => {}), powerups: () => {}, chests: listOf(() => {}), items: listOf(() => {}), packs: listOf(() => {}), achievements: listOf(() => {}), missions: listOf(() => {}) };
const FINAL = {
  winners: seats, reason: oneOf(END_REASONS), counts: listOf(count), scores: listOf(count), rounds: listOf(object({ winners: seats, points: listOf(count) })), moments: listOf(moment),
  you: orNull(object({
    paid: object({ play: flag, win: flag, why: orNull(oneOf(Object.keys(UNPAID))) }), rewards: object(REWARDS, { coinsCapped: flag, guides: () => {} }),
    calc: orNull(object({ right: count, total: count, list: listOf(object({ text, result: count, ok: flag, value: orNull(count) })), resisted: listOf(object({ key: text, text, result: count, trick: text })) })),
  })),
};
const personId = is('un id de la mesa', (v) => /^p[1-9]\d{0,2}$/.test(v)), yes = is('sí, o nada', (v) => v === true);
/** `you.moment`: qué emotes puede mandar ahora (docs/EMOTES.md §8). Lo lleva quien está sentado; quien mira, no. La fase, siempre; de lo demás, lo que no pasa no viaja. */
const emotes = object({ fase: oneOf(['espera', 'partida', 'final']) }, { calma: yes, hasta: time, culpa: yes, delante: yes, fiestas: is('0 o 1', (v) => v === 0 || v === 1) });
const you = (v, at, bad) => object({
  id: personId, seat: orNull(seat), host: flag, calcLevel: orNull(is('un curso', (n) => n >= 1 && n <= 6)), muted: listOf(personId), ...(v?.seat !== null && { moment: emotes }),
})(v, at, bad);
const ROOM = {
  t: oneOf([S2C.room]), now: time, code: is('un código', (v) => /^[A-HJ-NP-Z2-9]{5}$/.test(v)), game: oneOf(['cards']), phase: oneOf(ROOM_PHASES), seq: count, turnSeq: count, quick: flag,
  config: (v, at, bad) => { const { problem } = mergeConfig(v ?? null); if (problem) bad(`${at}: ${problem.message}`); object({ calc: flag, hand: count, match: text, stack: flag, drawUntil: flag, sevenZero: flag, freeFour: flag, kinds: listOf(text), tables: listOf(count), pace: text, watch: flag })(v, at, bad); },
  host: personId,
  people: listOf(object({ id: personId, seat, name: text, avatar: text, frame: text, guide: text, back: oneOf(BACKS.map((b) => b.id)), level: count, connected: flag, resting: flag, again: orNull(flag), wins: count })),
  watching: listOf(object({ id: personId, name: text, again: flag })),
  clock: orNull(object({ seat: orNull(seat), kind: oneOf([...CARD_PHASES, ...PAUSE_KINDS]), endsAt: orNull(time), ms: count, bank: orNull(listOf(count)) })),
  windows: listOf(object({ key: is('una ventana', (v) => /^(late|side):\d:\d+$/.test(v)), seat, from: time, until: time })), alarmAt: orNull(time), alone: orNull(object({ since: time, canFinishAt: time })),
  events: listOf(event), animMs: count, you, state: orNull(object(STATE)), final: orNull(object(FINAL)),
};

// ───────── el ajedrez ─────────

const side = is('un asiento de los dos', (v) => v === 0 || v === 1), kind = oneOf(Object.keys(ASKS)), square = is('una casilla', (v) => SQUARES.includes(v)), piece = is('una pieza', (v) => /^[KQRBNPkqrbnp]$/.test(v));
const CHESS_EVENT = {
  deal: { white: side }, move: { seat: side, from: square, to: square, piece, take: orNull(piece), promo: orNull(oneOf(PROMOTIONS)), castle: orNull(oneOf(['K', 'Q'])), ep: flag, check: flag },
  ask: { seat: side, kind }, yes: { seat: side, kind }, no: { seat: side, kind }, resign: { seat: side }, flag: { seat: side }, late: { seat: side }, still: { seat: side }, left: { seat: side },
  end: { winners: listOf(side), reason: oneOf(Object.keys(ENDS)) },
};
const chessEvent = (v, at, bad) => {
  if (!CHESS_EVENTS.includes(v?.t) || !CHESS_EVENT[v.t]) return void bad(`${at}.t: no hay ningún suceso «${v?.t}»`);
  object({ t: text, ...CHESS_EVENT[v.t] })(v, at, bad);
};
const CHESS_STATE = { white: side, moves: is('una lista de jugadas', (v) => typeof v === 'string'), ask: orNull(object({ n: count, kind, seat: side })), late: orNull(side), can: orNull(object({ draw: flag, later: flag })), left: orNull(object({ draw: count, later: count })) };
const CHESS_FINAL = {
  winners: listOf(side), reason: oneOf(Object.keys(ENDS)), moments: is('una lista vacía', (v) => Array.isArray(v) && !v.length),
  you: orNull(object({ paid: object({ play: flag, win: flag, why: orNull(oneOf(Object.keys(CHESS_UNPAID))) }), rewards: object(REWARDS, { coinsCapped: flag, guides: () => {}, helps: () => {} }), calc: is('null', (v) => v === null) })),
};
const CHESS_ROOM = {
  ...ROOM, game: oneOf(['chess']),
  config: (v, at, bad) => { const { problem } = chess.config.merge(chess.config.defaults(), v ?? 0); if (problem) bad(`${at}: ${problem.message}`); object({ time: oneOf(Object.keys(TIMES)), help: flag, white: orNull(side), watch: flag, from: orNull(text) })(v, at, bad); },
  clock: orNull(object({ seat: orNull(side), kind: oneOf(['move', 'first', 'again']), endsAt: orNull(time), ms: count, bank: orNull(listOf(count)) })),
  events: listOf(chessEvent), state: orNull(object(CHESS_STATE)), final: orNull(object(CHESS_FINAL, { bank: listOf(count) })),
};
/** Lo que tiene que cuadrar entre unos campos y otros. */
function chessProblems({ phase, state, final, clock, people, you, config, alone, windows, alarmAt, events }, must) {
  const sits = you.seat !== null, timed = TIMES[config.time].min > 0, playing = phase === 'playing' || phase === 'paused';
  must(people.length <= 2, 'people: es de dos'); must(!windows.length && alarmAt === null, 'windows, alarmAt: en ajedrez no hay');
  must(people.every((p) => !p.resting), 'people.resting: en ajedrez no se descansa'); must(you.calcLevel === null, 'you.calcLevel: es de las cartas');
  must(alone === null || playing, 'alone: solo con la partida en marcha');
  if (clock && playing) {
    must((clock.bank !== null) === timed && (clock.bank?.length ?? 2) === 2, 'clock.bank: uno por persona, si hay reloj');
    must(clock.kind !== 'first' || timed, 'clock.kind: la primera jugada va aparte solo con reloj');
    must(clock.endsAt !== null || phase === 'paused' || !timed, 'clock.endsAt: con reloj, corre');
  }
  if (!state) return;
  let game = null;
  try { game = replay(state.moves); } catch { must(false, 'state.moves: no se puede rehacer'); return; }
  must((state.left !== null) === sits, 'state.left: solo quien está sentado'); must((state.can !== null) === (sits && playing), 'state.can: solo quien está sentado, y mientras se juega');
  for (const [id, { max }] of Object.entries(ASKS)) must(!state.left || state.left[id] <= max, `state.left.${id}: como mucho, ${max}`);
  must(!state.ask || (playing && (!state.can || !(state.can.draw || state.can.later))), 'state.ask: de una en una, y mientras se juega');
  must(state.late === null || (!timed && playing && state.late === clock?.seat), 'state.late: sin reloj, y a quien le toca');
  if (playing) must(clock.seat === (game.pos.turn === 'w' ? state.white : 1 - state.white), 'clock.seat: no es de quien le toca');
  const moved = events.findLast((e) => e.t === 'move'), last = movesOf(state.moves).at(-1);
  if (moved) { must(moved.from === last?.from && moved.to === last.to && moved.promo === last.promo, 'events: su última jugada es la última de moves'); must(moved.check === inCheck(game.pos), 'events: check'); }
  if (!final) return;
  must((final.you !== null) === sits, 'final.you: solo quien está sentado'); must(final.winners.length === (ENDS[final.reason].won ? 1 : 0), 'final.winners: uno si gana alguien; si no, ninguno');
  must(('bank' in final) === timed && (final.bank?.length ?? 2) === 2, 'final.bank: uno por persona, si había reloj');
  if (game.end) { must(game.end.reason === final.reason, `final.reason: en el tablero es «${game.end.reason}»`); must(!game.end.winner || final.winners[0] === (game.end.winner === 'w' ? state.white : 1 - state.white), 'final.winners: no cuadra con el tablero'); }
  if (/Material$/.test(final.reason)) must(!canMate(game.pos, 'w') || !canMate(game.pos, 'b'), 'final.reason: las dos personas podían dar mate');
  const end = events.find((e) => e.t === 'end');
  must(!end || (end.reason === final.reason && end.winners.join() === final.winners.join()), 'events: el final no es el de final');
}

export function roomProblems(msg) {
  const out = [], bad = (line) => out.push(line), isChess = msg?.game === 'chess';
  object(isChess ? CHESS_ROOM : ROOM, { rid: is('un rid', (v) => RID.test(v)) })(msg, 'tb_room', bad);
  if (out.length) return out;
  const { phase, state, final, clock, people, you, config, alone, windows } = msg, sits = you.seat !== null;
  const must = (ok, line) => { if (!ok) bad(line); };
  must((state !== null) === (phase !== 'lobby'), 'state: lo hay siempre, menos en la espera');
  must((final !== null) === (phase === 'finished'), 'final: solo en `finished`');
  must(phase === 'finished' ? clock === null || clock.kind === 'again' : (clock !== null) === (phase !== 'lobby'), 'clock: con la partida en marcha o, al acabar, el de la revancha');
  must(!clock || (clock.seat === null) === PAUSE_KINDS.includes(clock.kind), 'clock.seat: null solo si no se espera a nadie');
  must(phase !== 'paused' || clock.endsAt === null, 'clock.endsAt: en pausa está parado');
  must(people.some((p) => p.id === msg.host), 'host: no está en la mesa');
  must(!sits || people.find((p) => p.id === you.id)?.seat === you.seat, 'you: no cuadra con people');
  if (isChess) { chessProblems(msg, must); return out; }
  must(clock?.kind !== 'solve' || clock.seat === you.seat || (clock.endsAt === null && clock.ms === 0), 'clock: los segundos de una operación dicen el curso de quien la hace; a los demás, sin hora');
  must(alone === null || phase === 'paused', 'alone: solo en pausa');
  must((you.calcLevel !== null) === (config.calc && sits), 'you.calcLevel: con cálculo y sentado');
  for (const w of windows) must(!w.key.startsWith('side:') || w.seat === you.seat, `windows ${w.key}: es de otra persona`);
  if (!state) return out;
  must((state.you !== null) === sits, 'state.you: solo quien está sentado');
  must(state.ask === null || ('text' in state.ask) === (state.ask.seat === you.seat && 'mark' in state.ask), 'state.ask.text: solo a quien la hace');
  must(state.topOp === (state.ask?.text ?? null), 'state.topOp: la misma que ask.text');
  for (const c of state.you?.hand ?? []) must(Boolean(c.op) === (config.calc && /^[rygb]\d\./.test(c.id)), `${c.id}: con cálculo llevan operación los números, y solo ellos`);
  for (const [i, e] of msg.events.entries()) if (e.t === 'solved') { must(('text' in e) === (e.seat === you.seat) && ('value' in e) === ('text' in e) && ('result' in e) === ('text' in e), `events[${i}]: la operación, solo a quien la ha hecho`); must(('trick' in e) === ('text' in e && !e.ok), `events[${i}].trick: solo al fallar, y a quien falla`); }
  for (const m of final?.moments ?? []) must(('seat' in m) === MOMENTS[m.id].own && (!('seat' in m) || m.seat === you.seat), `final.moments ${m.id}: los propios llevan mi asiento; los de la mesa, ninguno`);
  if (final) { must((final.you !== null) === sits, 'final.you: solo quien está sentado'); must(!sits || (final.you.calc !== null) === config.calc, 'final.you.calc: solo con cálculo'); }
  return out;
}

/** Lo que cabe en un `tb_room` de ajedrez, jugando; al acabar, 1 KB más, que son los premios y los logros (docs/AJEDREZ.md §4.2). */
export const CHESS_BYTES = 6144;
export function sizeProblem(msg) {
  const bytes = Buffer.byteLength(JSON.stringify(msg)), max = msg.game === 'chess' ? CHESS_BYTES + (msg.phase === 'finished' ? 1024 : 0) : msg.phase === 'finished' ? LIMITS.finalBytes : LIMITS.roomBytes;
  return bytes > max ? `ocupa ${bytes} y el tope son ${max}` : null;
}

/** Palabras que solo existen dentro del servidor. */
const SECRET = /"(guilty|solving|skill|step|track|tracks|recent|sides|ops|hands|pile|r|fact|seconds|late|dealer|stats)"\s*:/;
/** `state`: el de §5.1 ({ r, ops, sides, … }), de donde ha salido el mensaje. */
export function leakProblems(msg, { r, ops = {}, sides = {} }, me) {
  const raw = JSON.stringify(msg), out = [], says = (x) => raw.includes(JSON.stringify(x));
  const open = new Set([r.pile.at(-1), ...(me === null ? [] : r.hands[me]), ...msg.events.flatMap((e) => (e.card ? [e.card] : []))]);
  for (const id of CARDS) if (says(id) && !open.has(id)) out.push(`se ve la carta ${id}, que está ${r.deck.includes(id) ? 'en el mazo' : r.pile.includes(id) ? 'debajo del montón' : 'en otra mano'}`);
  // operaciones: las suyas son las de su mano, la que está haciendo, su «¿Y tú?» y las que ya ha hecho
  const holder = (id) => r.hands.findIndex((hand) => hand.includes(id)), own = new Set();
  const note = (op) => { own.add(op.text); own.add(op.short); };
  const foreign = [];
  for (const [id, op] of Object.entries(ops)) { const who = r.solving?.card === id ? r.solving.seat : holder(id); if (who === me && me !== null) note(op); else foreign.push(op); }
  for (const [s, x] of Object.entries(sides)) if (Number(s) === me && me !== null) note(x.op); else foreign.push(x.op);
  for (const e of msg.events) if (e.t === 'solved' && e.seat === me && me !== null && e.text) own.add(e.text);
  for (const o of [...(msg.final?.you?.calc?.list ?? []), ...(msg.final?.you?.calc?.resisted ?? [])]) own.add(o.text);
  for (const op of foreign) for (const t of [op.text, op.short]) if (!own.has(t) && says(t)) out.push(`se ve la operación ajena «${t}»`);
  if (me === null && /"(text|short|op|result|trick)":/.test(JSON.stringify({ ...msg, final: null }))) out.push('quien mira no ve ninguna operación');
  if (!msg.final && /"result":/.test(JSON.stringify({ ...msg, events: msg.events.filter((e) => !(e.t === 'solved' && e.seat === me)) }))) out.push('hay un resultado sin contestar');
  const secret = SECRET.exec(raw);
  if (secret) out.push(`sale ${secret[1]}, que es del servidor`);
  return out;
}
