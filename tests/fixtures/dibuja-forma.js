// Dibuja y adivina · LA FORMA EXACTA de lo que sale por el cable y lo que no puede llevar (docs/DIBUJA.md §4 y §13). Es el acuerdo entre quien hace las mesas, las reglas y las pantallas.
//
//   roomProblems(msg)            [] si el `tb_room` está bien; si no, qué campo falta, sobra o no es lo que tiene que ser, con su sitio
//   classProblems(msg)           lo mismo con `tb_class_all` y `tb_class_one`, los del profe
//   leakProblems(msg, state)     lo que esa persona no debería ver: la palabra, las que han salido con faltas y lo que solo sabe el servidor. `state`: el del motor cuando salió el mensaje
//   sizeProblem(msg)             null, o cuánto se pasa
//   textsOf(x)                   los textos de un mensaje que podrían ser una palabra: ni los nombres de los campos ni lo que solo puede valer unas cosas («draw» es una fase y también una palabra en inglés)
import { S2C, LIMITS, PAUSE_KINDS, RID, ROOM_PHASES } from '../../shared/clasicos/online.js';
import { UNPAID } from '../../shared/clasicos/premios.js';
import { BEST, ENDS, EVENTS, MOMENTS, defaultConfig, mergeConfig } from '../../shared/clasicos/dibuja/opciones.js';

/** Jugando, como el ajedrez; al acabar van la galería y los premios. */
export const DRAW_BYTES = 6144;
const is = (name, test) => (v, at, bad) => { if (!test(v)) bad(`${at}: se esperaba ${name} y hay ${JSON.stringify(v)?.slice(0, 60)}`); };
const text = is('un texto', (v) => typeof v === 'string' && v.length > 0), flag = is('sí o no', (v) => typeof v === 'boolean'), count = is('un entero desde cero', (v) => Number.isInteger(v) && v >= 0);
const time = is('una hora', (v) => Number.isInteger(v) && v > 1e12), seat = is('un asiento', (v) => Number.isInteger(v) && v >= 0 && v < 12), team = is('un equipo', (v) => Number.isInteger(v) && v >= 0 && v < 4);
const oneOf = (list) => is(list.join('|'), (v) => list.includes(v)), orNull = (what) => (v, at, bad) => { if (v !== null) what(v, at, bad); };
const listOf = (what) => (v, at, bad) => (Array.isArray(v) ? v.forEach((x, i) => what(x, `${at}[${i}]`, bad)) : bad(`${at}: se esperaba una lista`));
const object = (fields, extra = {}) => (v, at, bad) => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return void bad(`${at}: se esperaba un objeto y hay ${JSON.stringify(v)?.slice(0, 60)}`);
  for (const key of Object.keys(fields)) if (!Object.hasOwn(v, key)) bad(`${at}.${key}: falta`);
  for (const [key, value] of Object.entries(v)) { const what = fields[key] ?? extra[key]; if (what) what(value, `${at}.${key}`, bad); else bad(`${at}.${key}: sobra`); }
};
const seats = listOf(seat), flags = listOf(flag), words = listOf(text), PHASES = ['look', 'draw', 'roll', 'show', 'end'], personId = is('un id de la mesa', (v) => /^p[1-9]\d{0,2}$/.test(v)), sheet = is('una lámina', (v) => /^\d{1,3}\.\d{1,2}$/.test(v));
const verdict = { verdict: text, why: text };
const EVENT = {
  deal: {}, turn: { n: count, team: orNull(team), drawers: seats, all: flag, type: text }, change: { seat, type: text }, draw: { n: count }, guess: { seat, word: text }, try: { seat }, got: { seat }, letters: { to: seat },
  right: { seat: orNull(seat), n: count, word: text }, skip: { seat, word: text }, show: { n: count, word: text, ok: flag, also: seats }, roll: { team, seat: orNull(seat), n: count, from: count, to: count }, pencil: { from: seat, to: orNull(seat) },
  halt: { n: count }, wait: { team }, move: { seat, team }, join: { team, to: team }, merge: { team }, bell: {}, tie: { teams: listOf(team) }, left: { seat }, rest: { seat }, back: { seat },
  end: { winners: seats, reason: oneOf(Object.keys(ENDS)), team: orNull(team) }, claim: { seat, team }, undo: { seat, team: orNull(team) },
};
const EXTRA = { guess: verdict, try: verdict, got: { points: count }, right: { team, all: flag, also: seats } };
const event = (v, at, bad) => (EVENTS.includes(v?.t) && EVENT[v.t] ? object({ t: text, ...EVENT[v.t] }, EXTRA[v.t] ?? {})(v, at, bad) : bad(`${at}.t: no hay ningún suceso «${v?.t}»`));
const said = listOf(object({ seat, w: text })), card = object({ w: text }, { es: text });      // `es`: en inglés, lo que quiere decir
const STATE = {
  mode: oneOf(['teams', 'all', 'duo']), n: count, phase: oneOf(PHASES), all: flag, turn: orNull(team), drawers: seats, type: text, types: words, len: count, teams: listOf(object({ seats, at: count, out: flag })),
  resting: flags, gone: flags, word: orNull(card), said, also: seats, letters: orNull(seats), halt: orNull(count), aside: orNull(listOf(object({ n: count, seat, w: text }))), got: seats, ready: seats, hint: count, clue: orNull(object({ boxes: listOf(count), tray: orNull(words), first: orNull(text) })), claims: seats,
  die: orNull(object({ team, seat: orNull(seat), n: count, from: count, to: count })), run: orNull(object({ team, n: count })), bell: flag, tie: orNull(listOf(team)), solo: flag, left: count, hits: orNull(listOf(count)),
  you: orNull(object({
    team: orNull(team), drawing: flag, how: oneOf(['write', 'tiles']), draws: flag, pencil: flag, points: orNull(count), got: flag, secret: flag, knows: flag,
    can: object({ ready: flag, claim: flag, undo: orNull(count), change: flag, guess: orNull(oneOf(['play', 'secret'])), roll: flag, pass: flag }),
  })),
  end: orNull(object({ winners: seats, reason: oneOf(Object.keys(ENDS)), team: orNull(team) })),
  log: orNull(listOf(object({ n: count, w: text, type: text, all: flag, ok: flag, team: orNull(team), said: words, drawers: seats, tries: count, secs: orNull(count), mine: flag }))),
};
const moment = (v, at, bad) => (MOMENTS[v?.id] ? object({ id: text, n: count, ...(MOMENTS[v.id].own ? { seat } : { text, said: words }) })(v, at, bad) : bad(`${at}.id: no hay ningún momento «${v?.id}»`));
const best = (v, at, bad) => (BEST[v?.id] ? object({ id: text, seat: orNull(seat), ...(v.id === 'mix' ? { word: text, said: words } : { n: count }) }, v.id === 'fast' ? { word: text } : {})(v, at, bad) : bad(`${at}.id: no hay ninguna frase «${v?.id}»`));
const any = () => {}, FINAL = {
  winners: seats, reason: oneOf(Object.keys(ENDS)), at: listOf(count), len: count, best: listOf(best), moments: listOf(moment),
  you: orNull(object({ paid: object({ play: flag, win: flag, why: orNull(oneOf(Object.keys(UNPAID))) }), rewards: any, calc: is('null', (v) => v === null) })),
};
const config = (v, at, bad) => { const { problem } = mergeConfig(defaultConfig(), v ?? 0); if (problem) bad(`${at}: ${problem.message}`); object(Object.fromEntries(Object.keys(defaultConfig()).map((key) => [key, any])))(v, at, bad); };
const CLOCK = orNull(object({ seat: orNull(seat), kind: is('un reloj', (v) => [...PHASES, ...PAUSE_KINDS, 'teacher', 'again'].includes(v) || /^look\d$/.test(v)), endsAt: orNull(time), ms: count, bank: is('null', (v) => v === null) }));
const WINDOW = /^(absent:\d+:\d+:\d+|(half|late):\d+|(idle|claim|undo):\d+:\d+)$/;
/** `you.moment`: qué emotes y frases puede mandar (docs/EMOTES.md §8). Lo lleva quien está sentado; quien mira, no. Lo que no pasa no viaja. */
const emotes = object({}, { delante: is('sí, o nada', (v) => v === true), solo: oneOf(['animos', 'nada']) });
const you = (v, at, bad) => object({ id: personId, seat: orNull(seat), host: flag, calcLevel: is('null', (x) => x === null), muted: listOf(personId), ...(v?.seat !== null && { moment: emotes }) })(v, at, bad);
const ROOM = {
  t: oneOf([S2C.room]), now: time, code: is('un código', (v) => /^[A-HJ-NP-Z2-9]{5}$/.test(v)), game: oneOf(['draw']), phase: oneOf(ROOM_PHASES), seq: count, turnSeq: count, quick: is('no', (v) => v === false), config, host: personId,
  people: listOf(object({ id: personId, seat, name: text, avatar: text, frame: text, guide: text, back: text, level: count, connected: flag, resting: flag, again: orNull(flag), wins: count }, { team: orNull(team) })),
  watching: listOf(object({ id: personId, name: text, again: flag })), clock: CLOCK, windows: listOf(object({ key: is('una ventana', (v) => WINDOW.test(v)), seat: orNull(seat), from: time, until: time })), alarmAt: orNull(time),
  alone: orNull(object({ since: time, canFinishAt: time })), events: listOf(event), animMs: count, you,
  state: orNull(object(STATE)), final: orNull(object(FINAL)),
  draw: object({ group: orNull(object({ id: count, name: text })), sign: orNull(text), batch: flag, stopped: flag, enough: flag, you: object({ team: orNull(team), draws: flag, how: orNull(oneOf(['write', 'tiles'])), tiles: flag, tells: count }) }),
};
const TABLE = {
  code: text, game: oneOf(['draw']), sign: orNull(text), batch: flag, phase: oneOf(ROOM_PHASES), stopped: flag, config, clock: CLOCK, notes: count, missing: listOf(count), watching: listOf(count), enough: flag, state: orNull(object(STATE)),
  people: listOf(object({ id: personId, seat, userId: count, name: text, avatar: text, frame: text, connected: flag, left: flag, pencil: flag })),
};
const ALL = { t: oneOf([S2C.classAll]), now: time, group: orNull(count), stopped: flag, notes: count, tables: listOf(object(TABLE)), people: listOf(object({ id: count, name: text, allowed: flag, online: flag, table: orNull(text) })) };
const ONE = { t: oneOf([S2C.classOne]), now: time, group: count, code: text, table: orNull(object(TABLE)) };
const rid = { rid: is('un rid', (v) => RID.test(v)) };
const look = (what, msg, name) => { const out = []; what(msg, name, (line) => out.push(line)); return out; };

export function roomProblems(msg) {
  const out = look(object(ROOM, rid), msg, 'tb_room'), must = (ok, line) => { if (!ok) out.push(line); };
  if (out.length) return out;
  const { phase, state, final, clock, people, you, draw } = msg;
  must((state !== null) === (phase !== 'lobby'), 'state: lo hay siempre, menos en la espera'); must((final !== null) === (phase === 'finished'), 'final: solo en `finished`');
  must(people.every((p) => ('team' in p) === (phase === 'lobby')), 'people.team: solo en la espera'); must(phase !== 'paused' || clock?.endsAt === null, 'clock.endsAt: en pausa está parado');
  must(!draw.stopped || phase === 'paused' || phase === 'finished', 'draw.stopped: solo en pausa');
  if (you.seat !== null) {
    const own = state?.you, hush = ['look', 'draw'].includes(state?.phase) && (own.drawing || own.got || own.secret || own.knows) ? 'nada' : state && (phase === 'finished' || state.phase !== 'roll') ? 'animos' : undefined;
    must(you.moment.solo === hush, `you.moment.solo: ${you.moment.solo} y tocaba ${hush}`);
  }
  if (!state) return out;
  must((state.you !== null) === (you.seat !== null), 'state.you: solo quien está sentado'); must((state.log !== null) === (state.end !== null), 'state.log: solo al acabar');
  must(!state.clue || (state.you?.can.guess && !state.word), 'state.clue: solo a quien puede adivinar'); must(state.letters === null && state.halt === null && state.aside === null, 'state.letters, halt y aside: son del profe');
  must(!state.claims.length || msg.config.answer === 'voice', 'state.claims: solo en voz alta');
  if (final) must(new Set(final.best.filter((x) => x.seat !== null).map((x) => x.seat)).size === final.best.filter((x) => x.seat !== null).length && final.best.length <= 4, 'final.best: cuatro como mucho, y de personas distintas');
  return out;
}
export const classProblems = (msg) => look(msg.t === S2C.classAll ? object(ALL, rid) : object(ONE), msg, msg.t);

/** Palabras que solo existen dentro del servidor. */
const SECRET = /"(deck|mark|spent|seen|tried|quiet|queue|todo|put|stats|inked|looks|idles|guessAt|told|key|userId)"\s*:(?!"(absent|half|late|idle|claim|undo):)/;
const FIXED = new Set(['t', 'phase', 'mode', 'how', 'guess', 'type', 'types', 'reason', 'verdict', 'why']);
export const textsOf = (x) => (typeof x === 'string' ? [x] : x === null || typeof x !== 'object' ? [] : Object.entries(x).flatMap(([key, value]) => (FIXED.has(key) ? [] : textsOf(value))));
export function leakProblems(msg, state) {
  const out = [], { you, state: seen, final } = msg, raw = JSON.stringify({ ...msg, final: null }), secret = SECRET.exec(raw);
  if (secret) out.push(`sale ${secret[1]}, que es del servidor`);
  if (!seen || !state?.card || state.n !== seen.n || final) return out;
  const { w } = state.card, own = seen.you, knows = seen.drawers.includes(you.seat) || own?.got || own?.secret || own?.knows, open = ['roll', 'show', 'end'].includes(seen.phase);
  const about = textsOf([{ ...seen, said: [], log: null }, msg.events.filter((e) => !['right', 'skip', 'show'].includes(e.t))]);
  if (!knows && !open && about.includes(w)) out.push(`se ve la palabra (${seen.phase}) sin haberla acertado`);
  if (!knows && !open && seen.said.some((x) => x.w === w)) out.push('se ve la palabra entre lo que ha dicho la gente');
  if (own && !own.drawing && !open && !msg.config.help && seen.clue) out.push('hay una pista sin ayudas');
  for (const e of msg.events) if ((e.t === 'guess' || e.t === 'try') && e.seat !== you.seat && ('verdict' in e || 'why' in e)) out.push('se ve qué le han contestado a otra persona');
  return out;
}
export function sizeProblem(msg) {
  const bytes = Buffer.byteLength(JSON.stringify(msg)), max = msg.phase === 'finished' ? LIMITS.finalBytes : DRAW_BYTES;
  return bytes > max ? `ocupa ${bytes} y el tope son ${max}` : null;
}
