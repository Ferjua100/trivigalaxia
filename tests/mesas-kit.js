// Utilidades de los tests de las mesas de «Clásicos» (tests/unit/clasicos-motor.test.js y tests/integration/clasicos-mesas*.test.js).
//
//   mesa(juego, n, { config, seed })     el motor solo (engine.js) con un reloj inventado: { e, count, now(), add(ms) … }. Sin red ni servidor
//   startTableServer({ timings, … })     un servidor con el juego de prueba (raya) apuntado, y premios de mentira si services/classics.js aún no está
//   ask · ok · fails · last · until      hablar por WebSocket como lo hace la pantalla
//   nextMove(estado, asiento, rnd)       un paso legal de cartas, el que sea. Mira el estado del servidor: solo para tests
import assert from 'node:assert/strict';
import * as R from '../shared/clasicos/cartas.js';
import { C2S, S2C } from '../shared/clasicos/online.js';
import { TABLES_CLIENT } from '../shared/clasicos/version.js';
import { createRng } from '../server/lib/rng.js';
import { createEngine } from '../server/realtime/tables-lib/engine.js';
import cards from '../server/realtime/tables-lib/games/cards.js';
import { TABLE_TIMINGS } from '../server/realtime/tables-lib/timings.js';
import { emptyRewards } from '../server/services/rewards.js';
import { raya } from './fixtures/juego-raya.js';
import { openWs, startTestServer } from './helpers.js';

export { cards, raya };
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ═════════════════════════ El motor solo ═════════════════════════
/** @param {object} game adaptador @param {number} n personas */
export function mesa(game, n, { config = {}, seed = 'a', starter = 0, times = TABLE_TIMINGS, saved = null, at = 1_800_000_000_000, count = { seq: 0, turnSeq: 0 }, notes = [] } = {}) {
  let clock = at;
  const rnd = createRng(seed), { config: merged, problem } = game.config.merge(game.config.defaults(), config);
  assert.equal(problem, null);
  const opts = { config: merged, seats: Array.from({ length: n }, () => ({ base: 3, track: null, step: 2, again: [] })), starter, count, rnd, now: () => clock, times: () => times, notes: (list) => { notes.push(...list); } };
  const m = {
    e: createEngine(game, { ...opts, saved }), count, rnd, notes, now: () => clock,
    /** Pasa el tiempo, a pasitos, como si el temporizador de la mesa saltara a su hora. */
    add(ms) {
      const until = clock + ms;
      for (;;) {
        const next = m.e.nextAt();
        if (next === null || next > until) break;
        clock = Math.max(clock, next);
        if (m.e.tick() === 'empty') return 'empty';
      }
      clock = until;
      return null;
    },
    /** Se apaga y se vuelve a encender, pasados `ms`. */
    restart(ms = 5000) {
      const json = JSON.stringify(m.e.save());
      clock += ms;
      m.e = createEngine(game, { ...opts, saved: JSON.parse(json) });
      m.e.serving();
      return m;
    },
    state: () => m.e.t.state,
  };
  return m;
}
/** El siguiente paso legal de quien tenga el turno, en cartas. `right`: probabilidad de acertar. */
export function nextMove(state, seat, rnd, { right = 0.8 } = {}) {
  const { r, ops, askN } = state, can = R.playable(r, seat);
  if (r.phase === 'solve') return { type: 'answer', n: askN, value: rnd() < right ? ops[r.solving.card].result : 99_999 };
  if (r.phase === 'color') return { type: 'color', color: 'red' };
  if (r.phase === 'doubt') return { type: rnd() < 0.5 ? 'accept' : 'doubt' };
  if (!can.length) return { type: r.phase === 'drawn' ? 'keep' : 'draw' };
  const others = r.hands.map((_, i) => i).filter((i) => i !== seat && !r.gone[i] && !r.away[i]);
  return { type: 'play', card: can[Math.floor(rnd() * can.length)], color: R.bestColor(r, seat), swapWith: others[0] ?? null };
}

// ═════════════════════════ El servidor ═════════════════════════
/** Cien veces más deprisa y sin esperar a las animaciones; lo que depende de la red de verdad, con más aire. */
export const FAST = Object.freeze({ scale: 0.01, animScale: 0, lobbySeatMs: 500, inviteMs: 400, restartWaitMs: 500, resumeTurnMs: 200, finishedMs: 20_000, quickFinishedMs: 5000, lobbyIdleMs: 60_000, awayShownMs: 60, absentTurnMs: 300 });
/** Con calma: nada se acaba solo, salvo lo que diga el test. */
export const SLOW = Object.freeze({ animScale: 0 });

/** Lo que hace de services/classics.js (parte C) mientras no está: apunta lo que le piden y «paga» una moneda por turno. */
export function fakeClassics() {
  const calls = { settle: [], calc: [], side: [], track: [] }, tracks = new Map();
  return {
    calls, tracks,
    settle(game) { calls.settle.push(game); return new Map(game.people.map((p) => [p.userId, { paid: { play: p.acts >= 5, win: game.winners.includes(p.seat), why: null }, rewards: { ...emptyRewards(), coins: p.acts } }])); },
    noteCalc(userId, data) { calls.calc.push({ userId, ...data }); },
    noteSide(userId, ok) { calls.side.push({ userId, ok }); return { xp: ok ? 1 : 0 }; },
    trackOf: (userId) => tracks.get(userId) ?? null,
    saveTrack(userId, track) { calls.track.push({ userId, track }); tracks.set(userId, track); },
    againOf: () => [], backOf: () => 'galaxia',
  };
}
/**
 * startTestServer con las mesas a mano: `hub`, player(), players(n), connect(), room(code), befriend() y `warnings` (los fallos registrados).
 * `classics`: 'fake' (los premios de mentira), 'real' (services/classics.js) o un objeto.
 */
export async function startTableServer({ timings = FAST, classics = 'fake', games = {}, extras = {}, ...opts } = {}) {
  const warnings = [];
  const prepare = (created) => {
    const { error } = created.ctx.log, hub = created.services.tableRooms;
    created.ctx.log.error = (...args) => { if (process.env.MESAS_DEBUG) console.error(...args); warnings.push(args.map((arg) => arg?.stack ?? String(arg)).join(' ')); error?.(...args); };
    // la migración 565 es de la parte C: mientras no esté, su tabla
    created.ctx.db.exec('CREATE TABLE IF NOT EXISTS classic_saved_tables (id INTEGER PRIMARY KEY, version INTEGER NOT NULL, saved_at INTEGER NOT NULL, state TEXT NOT NULL)');
    Object.assign(hub.games, { raya }, games);
    Object.assign(hub.extras, extras);
    if (classics !== 'real') created.services.classics = classics === 'fake' ? fakeClassics() : classics;
    hub.setTimings(timings);
  };
  const srv = await startTestServer({ rateLimits: false, ...opts, async beforeListen(created) { prepare(created); await opts.beforeListen?.(created); } });
  assert.deepEqual(srv.ctx.loader.errors, [], 'todos los módulos deben cargar');
  const kit = { ...srv, hub: srv.services.tableRooms, classics: srv.services.classics, warnings };
  kit.player = async (overrides = {}) => kit.connect(await srv.registerUser(overrides));
  kit.players = async (n, overrides = {}) => { const list = []; for (let i = 0; i < n; i++) list.push(await kit.player(overrides)); return list; };
  /** Otra conexión de la misma cuenta (la deja en who.ws). */
  kit.connect = async (who, query = {}) => {
    who.id ??= who.user.id;
    who.ws = await openWs(kit.wsUrl, { client: who.client, query: { mesas: String(TABLES_CLIENT), board: '1', formats: '1', sounds: '1', ...query } });
    await who.ws.waitFor('hello');
    return who;
  };
  kit.drop = async (who) => { who.ws.ws.terminate(); await who.ws.closed; await sleep(5); };
  kit.befriend = (a, b) => {
    const [low, high] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', ?, ?)").run(low, high, a.id, Date.now(), Date.now());
  };
  kit.room = (code) => kit.hub.rooms.get(code);
  /** Sala con esta gente dentro. @returns {Promise<string>} el código */
  kit.open = async (host, others = [], { game = 'raya', config = {} } = {}) => {
    const { code } = await ok(host, C2S.create, { game, config });
    for (const other of others) await ok(other, C2S.join, { code });
    return code;
  };
  /** … y empezada. Con `starter`, el asiento que empieza. */
  kit.play = async (host, others, opts2 = {}) => {
    const code = await kit.open(host, others, opts2), room = kit.room(code);
    if (opts2.starter !== undefined) { const { startWith } = kit.hub; kit.hub.startWith = (r, players, s = null) => startWith(r, players, r === room ? opts2.starter : s); await ok(host, C2S.start); kit.hub.startWith = startWith; } else await ok(host, C2S.start);
    return code;
  };
  return kit;
}

let counter = 0;
export const rid = () => `tprueba-${++counter}`;
/** Manda un mensaje y espera lo que lo contesta (por su `rid`), sea la respuesta o un error. */
export async function ask(who, t, data = {}) {
  const ws = who.ws?.messages ? who.ws : who, id = data.rid ?? rid(), from = ws.messages.length;
  ws.send({ t, rid: id, ...data });
  for (let waited = 0; waited < 4000; waited += 2) {
    const reply = ws.messages.slice(from).find((msg) => msg.rid === id);
    if (reply) return reply;
    await sleep(2);
  }
  throw new Error(`sin respuesta a «${t}»: ${ws.messages.slice(-4).map((msg) => `${msg.t}/${msg.code ?? msg.phase ?? ''}`).join(', ')}`);
}
export async function ok(who, t, data) { const reply = await ask(who, t, data); assert.notEqual(reply.t, 'error', `${t}: ${JSON.stringify(reply)}`); return reply; }
export async function fails(who, t, data, code) { const reply = await ask(who, t, data); assert.deepEqual([reply.t, reply.code], ['error', code], `${t}: ${JSON.stringify(reply).slice(0, 300)}`); return reply; }
/** Lo mismo, al juego de siempre (Trivial), que contesta sin `rid`: espera un mensaje de ese tipo. */
export async function trivia(who, t, data, reply = 'room') {
  const from = who.ws.messages.length;
  who.ws.send({ t, ...data });
  for (let waited = 0; waited < 4000; waited += 2) { const msg = who.ws.messages.slice(from).find((m) => m.t === reply); if (msg) return msg; await sleep(2); }
  throw new Error(`sin respuesta a «${t}»`);
}
/** La última mesa que ha recibido (o el último mensaje de otro tipo). */
export const last = (who, t = S2C.room) => who.ws.messages.findLast((msg) => msg.t === t);
/** Espera a que lo último que ha recibido cumpla algo. */
export async function until(who, where, { t = S2C.room, timeout = 5000, label = where.toString().slice(0, 120) } = {}) {
  for (let waited = 0; waited < timeout; waited += 3) { const msg = last(who, t); if (msg && where(msg)) return msg; await sleep(3); }
  const msg = last(who, t);
  throw new Error(`no ha pasado: ${label}. Lo último: ${JSON.stringify(msg)?.slice(0, 400)}`);
}
/** Una jugada de turno, con el turnSeq que está viendo. */
export const act = (who, move, turnSeq = last(who).turnSeq) => ask(who, C2S.act, { turnSeq, move });
/** La persona de `people` que tiene el turno en la mesa. */
export const onTurn = (people) => people.find((who) => { const msg = last(who); return msg.clock?.seat === msg.you.seat; });
