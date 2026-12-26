// Clásicos · LA FORMA EXACTA de un `tb_room` de La Última Carta y lo que no puede llevar (docs/CLASICOS.md §6.2 a §6.4 y §14).
//
//   roomProblems(msg)                 [] si el mensaje está bien; si no, qué campo falta, sobra o no es lo que tiene que ser, con su sitio
//   leakProblems(msg, state, seat)    lo que ese asiento no debería ver: se busca en el TEXTO del mensaje, no en view(). `seat` null: quien mira
//   sizeProblem(msg)                  null, o cuánto se pasa
//
// Lo usan la prueba de contrato (con los ejemplos y con partidas nuevas) y quien haga las mesas, con lo que sale de verdad por el cable.
import { COLORS, deck } from '../shared/clasicos/cartas.js';
import { S2C, CARD_PHASES, DRAW_WHY, END_REASONS, EVENTS, LIMITS, MOMENTS, PAUSE_KINDS, RID, ROOM_PHASES } from '../shared/clasicos/online.js';
import { mergeConfig } from '../shared/clasicos/opciones.js';
import { BACKS, UNPAID } from '../shared/clasicos/premios.js';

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
const personId = is('un id de la mesa', (v) => /^p[1-9]\d{0,2}$/.test(v));
const ROOM = {
  t: oneOf([S2C.room]), now: time, code: is('un código', (v) => /^[A-HJ-NP-Z2-9]{5}$/.test(v)), game: oneOf(['cards']), phase: oneOf(ROOM_PHASES), seq: count, turnSeq: count, quick: flag,
  config: (v, at, bad) => { const { problem } = mergeConfig(v ?? null); if (problem) bad(`${at}: ${problem.message}`); object({ calc: flag, hand: count, match: text, stack: flag, drawUntil: flag, sevenZero: flag, freeFour: flag, kinds: listOf(text), tables: listOf(count), pace: text, watch: flag })(v, at, bad); },
  host: personId,
  people: listOf(object({ id: personId, seat, name: text, avatar: text, frame: text, guide: text, back: oneOf(BACKS.map((b) => b.id)), level: count, connected: flag, resting: flag, again: orNull(flag), wins: count })),
  watching: listOf(object({ id: personId, name: text, again: flag })),
  clock: orNull(object({ seat: orNull(seat), kind: oneOf([...CARD_PHASES, ...PAUSE_KINDS]), endsAt: orNull(time), ms: count, bank: orNull(listOf(count)) })),
  windows: listOf(object({ key: is('una ventana', (v) => /^(late|side):\d:\d+$/.test(v)), seat, from: time, until: time })), alarmAt: orNull(time), alone: orNull(object({ since: time, canFinishAt: time })),
  events: listOf(event), animMs: count, you: object({ id: personId, seat: orNull(seat), host: flag, calcLevel: orNull(is('un curso', (v) => v >= 1 && v <= 6)), muted: listOf(personId) }), state: orNull(object(STATE)), final: orNull(object(FINAL)),
};

export function roomProblems(msg) {
  const out = [], bad = (line) => out.push(line);
  object(ROOM, { rid: is('un rid', (v) => RID.test(v)) })(msg, 'tb_room', bad);
  if (out.length) return out;
  const { phase, state, final, clock, people, you, config, alone, windows } = msg, sits = you.seat !== null;
  const must = (ok, line) => { if (!ok) bad(line); };
  must((state !== null) === (phase !== 'lobby'), 'state: lo hay siempre, menos en la espera');
  must((final !== null) === (phase === 'finished'), 'final: solo en `finished`');
  must(phase === 'finished' ? clock === null || clock.kind === 'again' : (clock !== null) === (phase !== 'lobby'), 'clock: con la partida en marcha o, al acabar, el de la revancha');
  must(!clock || (clock.seat === null) === PAUSE_KINDS.includes(clock.kind), 'clock.seat: null solo si no se espera a nadie');
  must(phase !== 'paused' || clock.endsAt === null, 'clock.endsAt: en pausa está parado');
  must(clock?.kind !== 'solve' || clock.seat === you.seat || (clock.endsAt === null && clock.ms === 0), 'clock: los segundos de una operación dicen el curso de quien la hace; a los demás, sin hora');
  must(alone === null || phase === 'paused', 'alone: solo en pausa');
  must(people.some((p) => p.id === msg.host), 'host: no está en la mesa');
  must(!sits || people.find((p) => p.id === you.id)?.seat === you.seat, 'you: no cuadra con people');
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

export function sizeProblem(msg) {
  const bytes = Buffer.byteLength(JSON.stringify(msg)), max = msg.phase === 'finished' ? LIMITS.finalBytes : LIMITS.roomBytes;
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
