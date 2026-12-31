// Torneo de ajedrez · ROBOTS para las pruebas del servidor (docs/TORNEO-AJEDREZ.md §16, «Servidor»): un servidor de verdad con el hub del torneo, cuentas
// con su WebSocket (?ajedrez=1) y MESAS DE MENTIRA con la firma de §7.1, para probar el torneo sin depender de la base de mesas (parte A).
//
//   startTourServer({ scale, fake, prizes })   el servidor. `fake: true` (lo normal) cambia startBatch, batch… de ctx.services.tableRooms por las de mentira;
//                                        `prizes: 'real'` deja los premios de verdad (tournament-chess-lib/prizes.js, parte C) en vez de los de mentira
//   fakeTables(srv)                      { games, move(code, jugadas), finish(code, 'w'|'b'|'draw', { reason, moves }), of(userId) }
//   kit.teacher() · kit.people(n) · kit.group(profe, gente) · kit.connect(quien)
//   ask · ok · fails                     hablar por WebSocket (de mesas-kit.js)
//   state(quien) · until(quien, fn)      el último `ct_state`, y esperar a que cumpla algo · got(quien, fn): a que llegue un mensaje, del tipo que sea
//   audit(kit, …)                        TODO lo que ha recibido cada cual pasa stateProblems, leakProblems, boardsProblems y sizeProblem
//   playRound(kit, gente, { result })    acaba las mesas en juego (las cortitas también) · day/whole: un día entero y un torneo entero
import assert from 'node:assert/strict';
import { S2C, C2S, CHESS_TOURNAMENT_CLIENT } from '../shared/clasicos/ajedrez/torneo-online.js';
import { TABLES_CLIENT } from '../shared/clasicos/version.js';
import { newCode } from '../server/realtime/lib/shared-seats.js';
import { openWs } from './helpers.js';
import { ask, fails, ok, sleep, startTableServer } from './mesas-kit.js';
import { boardsProblems, leakProblems, sizeProblem, stateProblems } from './torneo-ajedrez-forma.js';

export { ask, fails, ok, sleep, C2S, S2C };
/** Partidas de verdad: mate de blancas (París, 1858), mate de negras (el del loco) y unas tablas por repetición. */
export const GAMES = Object.freeze({
  w: 'e2e4e7e5g1f3d7d6d2d4c8g4d4e5g4f3d1f3d6e5f1c4g8f6f3b3d8e7b1c3c7c6c1g5b7b5c3b5c6b5c4b5b8d7e1c1a8d8d1d7d8d7h1d1e7e6b5d7f6d7b3b8d7b8d1d8',
  b: 'f2f3e7e5g2g4d8h4', draw: 'g1f3g8f6f3g1f6g8g1f3g8f6f3g1f6g8',
});

/** Las mesas de mentira: la firma de §7.1 sobre el hub de mesas de verdad, que sigue sirviendo sus mesas de siempre. */
export function fakeTables(srv) {
  const tables = srv.services.tableRooms, games = new Map(), fake = { games, calls: [], real: {} };
  for (const name of ['startBatch', 'batchPause', 'batchResume', 'batchTime', 'batchEnd', 'batchTake', 'batchPeek', 'glance']) fake.real[name] = tables[name];
  tables.batches ??= new Map();
  const snap = (g) => ({ moves: g.moves, bank: [...g.bank], acts: [...g.acts], playedMs: g.playedMs, gameId: g.gameId, asked: null });
  const get = (code) => { const g = games.get(code); if (!g) throw new Error(`mesa de mentira: no hay ninguna ${code}`); return g; };
  const tell = (g, what, info) => tables.batches.get(g.batch)?.[what]({ code: g.code, batch: g.batch }, info);
  let seq = 0;
  Object.assign(tables, {
    startBatch({ batch, game, config, users, resume = null }) {
      assert.equal(game, 'chess'); assert.match(config.time, /^(3|5|7|10)\+0$/); assert.equal(users.length, 2); assert.ok(tables.batches.has(batch), 'el lote está apuntado antes de abrir mesas');
      const code = newCode(srv.ctx), ms = Number(config.time.split('+')[0]) * 60_000;
      const g = { code, batch, config, users: [...users], moves: resume?.moves ?? '', bank: resume?.bank ? [...resume.bank] : [ms, ms], acts: resume?.acts ? [...resume.acts] : [0, 0], playedMs: resume?.playedMs ?? 0, gameId: resume?.gameId ?? `g${++seq}`, paused: false, over: null, resume };
      games.set(code, g); fake.calls.push(['start', code, users.join('-'), config.time, resume ? 'resume' : 'new']);
      return { code };
    },
    batchPause(code) { get(code).paused = true; },
    batchResume(code) { get(code).paused = false; },
    batchTime(code, ms) { const g = get(code); g.bank = g.bank.map((x) => x + ms); },
    batchEnd(code, won) { const g = get(code); if (g.over) return; g.over = won; fake.calls.push(['end', code, won]); tell(g, 'ended', { won, reason: won === 'draw' ? 'hostDraw' : 'host' }); },
    batchTake(code) { const g = get(code), data = snap(g); games.delete(code); fake.calls.push(['take', code]); return data; },
    batchPeek(code) { return snap(get(code)); },
    glance: undefined,      // sin ella, el torneo saca el tablero de las jugadas: es lo que se prueba aquí
  });
  /** Se juegan esas jugadas (se añaden a las que hubiera). */
  fake.move = (code, moves) => { const g = get(code); assert.equal(g.over, null); g.moves += moves; g.acts = [g.acts[0] + 1, g.acts[1] + 1]; g.playedMs += 130_000; tell(g, 'moved'); };
  /** Acaba como lo haría la mesa: avisa con `ended`. Con jugadas de verdad, si no se dan otras. */
  fake.finish = (code, won, { reason = won === 'draw' ? 'repetition' : 'mate', moves = GAMES[won] } = {}) => { const g = get(code); if (g.over) return; if (moves !== null) g.moves = moves; g.over = won; g.bank = [g.bank[0] - 61_000, g.bank[1] - 75_000]; tell(g, 'ended', { won, reason }); };
  fake.of = (userId) => [...games.values()].find((g) => !g.over && g.users.includes(userId)) ?? null;
  fake.open = () => [...games.values()].filter((g) => !g.over);
  fake.restore = () => Object.assign(tables, fake.real);
  return fake;
}

/** Lo que hace de tournament-chess-lib/prizes.js (parte C): apunta que le han pedido pagar y da a cada cual lo de terminar. */
export function fakePrizes(srv) {
  const calls = [];
  return { calls, podiums: [], pay(id, podium = null) {
    calls.push(id); this.podiums.push(podium);
    const { db } = srv.ctx, placeOf = (userId) => (userId === podium?.champion ? 1 : userId === podium?.silver ? 2 : podium?.bronze?.includes(userId) ? 3 : null);
    const rows = db.prepare('SELECT user_id AS id FROM chess_tournament_players WHERE tournament_id = ?').all(id);
    for (const row of rows) db.prepare('UPDATE chess_tournament_players SET place = ?, paid = ?, finished_at = COALESCE(finished_at, ?) WHERE tournament_id = ? AND user_id = ?').run(placeOf(row.id), placeOf(row.id) === 1 ? 2 : 1, Date.now(), id, row.id);
    return new Map(rows.map((row) => [row.id, { coins: 40 + (placeOf(row.id) === 1 ? 40 : 0), xp: 60, finish: true, cup: placeOf(row.id) === 1, place: placeOf(row.id), why: null }]));
  } };
}

/**
 * @param {{ scale?: number, timings?: object, fake?: boolean }} [opts] scale: cuánto más deprisa va el torneo (0.004: 15 s son 60 ms)
 */
export async function startTourServer({ scale = 0.004, timings = {}, fake = true, prizes: which = 'fake', ...opts } = {}) {
  let tables = null, prizes = null;
  const srv = await startTableServer({ ...opts, async beforeListen(created) {
    created.services.chessTournaments.setTimings({ scale, ...timings });
    if (fake) tables = fakeTables(created);
    if (which === 'fake') { prizes = fakePrizes(created); created.services.chessTournaments.prizes = prizes; }
    await opts.beforeListen?.(created);
  } });
  const kit = { ...srv, tour: srv.services.chessTournaments, fake: tables, prizes, everyone: [] };
  kit.connect = async (who, query = {}) => {
    who.id ??= who.user.id;
    who.ws = await openWs(srv.wsUrl, { client: who.client, query: { mesas: String(TABLES_CLIENT), ajedrez: String(CHESS_TOURNAMENT_CLIENT), torneo: '1', board: '1', formats: '1', sounds: '1', ...query } });
    await who.ws.waitFor('hello');
    if (!kit.everyone.includes(who)) kit.everyone.push(who);
    return who;
  };
  kit.person = async (overrides = {}) => kit.connect({ ...(await srv.registerUser(overrides)), role: 'player' });
  kit.people = async (n) => { const list = []; for (let i = 0; i < n; i++) list.push(await kit.person()); return list; };
  kit.teacher = async () => { const who = await kit.person({ teacher: true }); who.role = 'host'; return who; };
  /** Otra conexión de la misma cuenta: la pizarra. */
  kit.boardOf = async (teacher) => kit.connect({ client: teacher.client, user: teacher.user, id: teacher.id, role: 'board' });
  kit.drop = async (who) => { who.ws.ws.terminate(); await who.ws.closed; await sleep(5); };
  /** Una clase de ese profe con esa gente. @returns {number} su id */
  kit.group = (teacher, people, name = '3.º B') => {
    const { db } = srv, now = Date.now();
    const id = Number(db.prepare('INSERT INTO class_groups (teacher_id, name, grade, color, code, join_open, created_at, updated_at) VALUES (?, ?, 3, ?, ?, 1, ?, ?)').run(teacher.id, name, 'azul', `G${String(now).slice(-4)}${Math.floor(Math.random() * 9)}`, now, now).lastInsertRowid);
    for (const who of people) db.prepare('INSERT INTO class_group_members (group_id, user_id, alias, joined_at, joined_day) VALUES (?, ?, NULL, ?, ?)').run(id, who.id, now, '2026-01-01');
    return id;
  };
  kit.hubTour = (id) => kit.tour.byId.get(id);
  return kit;
}

// ═════════════════════════ hablar y mirar ═════════════════════════
export const state = (who) => who.ws.messages.findLast((m) => m.t === S2C.state) ?? null;
export async function until(who, where, { timeout = 8000, label = where.toString().slice(0, 140) } = {}) {
  for (let waited = 0; waited < timeout; waited += 3) { const msg = state(who); if (msg && where(msg)) return msg; await sleep(3); }
  throw new Error(`no ha pasado: ${label}. Lo último: ${JSON.stringify(state(who))?.slice(0, 600)}`);
}
/** Espera a haber recibido un mensaje (de cualquier tipo) que cumpla algo. */
export async function got(who, where, { timeout = 8000, label = where.toString().slice(0, 140) } = {}) {
  for (let waited = 0; waited < timeout; waited += 3) { const msg = who.ws.messages.find(where); if (msg) return msg; await sleep(3); }
  throw new Error(`no ha llegado: ${label}`);
}
/** Espera a que el torneo (en el servidor) cumpla algo. */
export async function untilTour(kit, id, where, { timeout = 8000, label = where.toString().slice(0, 140) } = {}) {
  for (let waited = 0; waited < timeout; waited += 3) { const tour = kit.tour.byId.get(id); if (where(tour)) return tour; await sleep(3); }
  const tour = kit.tour.byId.get(id);
  throw new Error(`no ha pasado en el torneo: ${label}. Está en ${tour?.phase}/${tour?.stage}, ronda ${tour?.round}`);
}
/**
 * Todo lo recibido por cada cual desde `from` cumple la forma, no lleva lo que no debe y cabe en su tope. Con amigos, quien lo lleva juega: su papel es 'player'.
 * @returns {number} cuántos mensajes se han mirado
 */
/**
 * leakProblems, con una salvedad: si el empate por entrar lo deshicieron las suertes, `cup.why` es 'luck' (uno de WHYS, y la pizarra lo dice: «… lo hemos echado a
 * suertes»), y la forma lo toma por el número de las suertes de alguien. Solo se perdona esa palabra, una vez, y ahí.
 */
export function leaks(msg, role) {
  const { host, ...rest } = msg, all = leakProblems(msg, role), once = JSON.stringify(rest).split('"luck"').length - 1 === 1 && msg.tour?.cup?.why === 'luck';      // sin lo de `host`, como hace la forma
  return once ? all.filter((what) => what !== 'no viaja: "luck"') : all;
}
export function audit(kit, people = kit.everyone, marks = new Map()) {
  let n = 0;
  for (const who of people) {
    const from = marks.get(who) ?? 0, list = who.ws.messages;
    for (const msg of list.slice(from)) {
      if (msg.t === S2C.state) { assert.deepEqual(stateProblems(msg), [], `forma (${who.role}): ${JSON.stringify(msg).slice(0, 500)}`); assert.deepEqual(leaks(msg, who.role), [], `se cuela algo (${who.role}, ${msg.tour.phase})`); assert.equal(sizeProblem(msg), null); n += 1; }
      if (msg.t === S2C.boards) { assert.deepEqual(boardsProblems(msg), [], `forma de ct_boards: ${JSON.stringify(msg).slice(0, 300)}`); assert.equal(sizeProblem(msg), null); n += 1; }
    }
    marks.set(who, list.length);
  }
  return n;
}

// ═════════════════════════ jugar ═════════════════════════
/** Crea el torneo y abre el primer día. @returns {Promise<{ id: number, code: string }>} */
export async function createAndOpen(host, data) {
  const { id } = await ok(host, C2S.create, data), opened = await ok(host, C2S.open, { id });
  return { id, code: opened.tour.code };
}
/**
 * Acaba las mesas que estén en juego, y sus cortitas, hasta que el torneo salga de la ronda. `result(mesa)`: 'w' | 'b' | 'draw' | null (se deja jugando).
 * @returns {Promise<object>} el torneo, ya fuera de la ronda (o con lo que se ha dejado jugando)
 */
export async function playRound(kit, id, { result = () => 'w', reason, leave = false } = {}) {
  const done = new Set();
  for (let guard = 0; guard < 400; guard++) {
    const tour = kit.tour.byId.get(id);
    if (!tour || !['round', 'semis', 'final', 'resume'].includes(tour.phase)) return tour;
    let acted = false;
    for (const x of tour.tables) {
      if (x.state !== 'playing' || !x.code || done.has(x.code) || tour.paused) continue;
      const won = result(x, tour);
      done.add(x.code);
      if (won === null) continue;
      kit.fake.finish(x.code, won, reason ? { reason: reason(x) } : undefined);
      acted = true;
    }
    if (!acted && leave && tour.tables.every((x) => x.state !== 'playing' || done.has(x.code)) && ![...(tour.cup?.semis ?? []), ...(tour.cup ? [tour.cup.final] : [])].some((g) => g.state === 'tie')) return tour;
    await sleep(4);
  }
  throw new Error('la ronda no acaba');
}
/** Juega hasta que el día se cierra o llega la ceremonia. @returns {Promise<'dayend'|'ceremony'|'missing'>} */
export async function playDay(kit, id, { result, onPhase = null } = {}) {
  let last = null;
  for (let guard = 0; guard < 3000; guard++) {
    const tour = kit.tour.byId.get(id);
    if (!tour) return 'dayend';
    if (tour.phase !== last) { last = tour.phase; await onPhase?.(tour); }
    if (tour.phase === 'ceremony' || tour.over) return 'ceremony';
    if (tour.missing) return 'missing';
    if (['round', 'semis', 'final', 'resume'].includes(tour.phase)) await playRound(kit, id, { result });
    else await sleep(4);
  }
  throw new Error('el día no acaba');
}
