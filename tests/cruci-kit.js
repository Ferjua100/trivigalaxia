// Utilidades de los tests de crucigramas en línea y de envíos (tests/integration/crucigramas-{online,envios,reinicio}.test.js):
// servidor con los tableros de prueba y los tiempos acelerados, jugadores con su WebSocket y las soluciones a mano.
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';
import { solutionOf } from './fixtures/crosswords.js';

export const FAST = Object.freeze({ countdownMs: 40, reconnectGraceMs: 500, disconnectHoldMs: 60, lastCallMs: 400, inviteTtlMs: 400, restartWaitMs: 500, restartMinMs: 300 });
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Servidor con crucigramas de prueba. Lo que devuelve startTestServer y, además, `rooms` (el hub), player() y befriend(). */
export async function startCruciServer({ timings = {}, ...opts } = {}) {
  const srv = await startTestServer({
    crosswords: true, ...opts,
    async beforeListen(created) {
      created.services.crosswordRooms.setTimings({ ...FAST, ...timings });      // antes de escuchar: ahí se recuperan las salas
      await opts.beforeListen?.(created);
    },
  });
  assert.deepEqual(srv.ctx.loader.errors, [], 'todos los módulos deben cargar');
  const online = { ...srv, rooms: srv.services.crosswordRooms };

  /** Una cuenta con su WebSocket abierto. */
  online.player = async (overrides = {}) => {
    const account = await srv.registerUser(overrides);
    return online.connect({ ...account });
  };
  /** Otra conexión de la misma cuenta (la deja en who.ws). */
  online.connect = async (who) => {
    who.ws = await srv.connectWs({ client: who.client });
    await who.ws.waitFor('hello');
    return who;
  };
  online.befriend = (a, b) => {
    const [low, high] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', ?, ?)").run(low, high, a.id, Date.now(), Date.now());
  };
  /** Lo que se está jugando en esa sala: { secret, rows }. */
  online.solution = (code) => solutionOf(srv.services.crosswordContent.get(online.rooms.rooms.get(code).match.puzzle));
  /** Monedas que ha cobrado por jugar en línea, sin contar subidas de nivel ni logros. */
  online.earned = (who) => srv.db.prepare("SELECT COALESCE(SUM(delta), 0) AS n FROM wallet_log WHERE user_id = ? AND reason = 'crossword_online' AND currency = 'coins'").get(who.id).n;
  return online;
}

export const waitRoom = (ws, where = () => true, timeout = 4000) => ws.waitFor('cw_room', { timeout, where: (msg) => where(msg.room, msg.you) });
export const waitPhase = (ws, phase, timeout) => waitRoom(ws, (room) => room.phase === phase, timeout);
export const waitError = (ws, code, timeout = 3000) => ws.waitFor('error', { timeout, where: (msg) => msg.code === code });

let rid = 0;
/** Manda un mensaje y espera lo que lo contesta (por su `rid`), sea la respuesta o un error. */
export async function ask(ws, t, data = {}) {
  const id = `r${++rid}`, from = ws.messages.length;
  ws.send({ t, rid: id, ...data });
  for (let waited = 0; waited < 4000; waited += 4) {
    const reply = ws.messages.slice(from).find((msg) => msg.rid === id);
    if (reply) return reply;
    await sleep(4);
  }
  throw new Error(`sin respuesta a «${t}»`);
}

/** Sala con esta gente dentro. Devuelve el código. */
export async function openRoom(host, others = [], { mode = 'race', level = 2 } = {}) {
  const created = await ask(host.ws, 'cw_room_create', { mode, level });
  assert.equal(created.t, 'cw_room', JSON.stringify(created));
  const { code } = created.room;
  for (const other of others) assert.equal((await ask(other.ws, 'cw_room_join', { code })).t, 'cw_room');
  return code;
}
/** Todos listos y a jugar. Devuelve la primera instantánea de la partida de cada uno. */
export async function startGame(host, others = []) {
  for (const who of [host, ...others]) who.ws.drain();
  for (const other of others) other.ws.send({ t: 'cw_ready', ready: true });
  await waitRoom(host.ws, (room) => room.players.filter((p) => p.ready).length === others.length);
  host.ws.send({ t: 'cw_start' });
  return Promise.all([host, ...others].map((who) => waitPhase(who.ws, 'playing')));
}
/** Escribe bien estas filas (por defecto, todas). */
export async function solve(who, solution, rows = solution.rows.map((_, i) => i)) {
  let last = null;
  for (const row of rows) {
    last = await ask(who.ws, 'cw_word', { row, word: solution.rows[row] });
    assert.equal(last.outcome?.status, 'right', JSON.stringify(last).slice(0, 200));
  }
  return last;
}

/** Termina por la API una jugada en solitario ('barrio-01', 'd-…', 's-…'). `skip`: palabras que falla antes. Devuelve la última respuesta. */
export async function finishPlay(srv, who, play) {
  const opened = await who.client.post('/api/crosswords/plays', { play });
  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  const { rows } = solutionOf(srv.services.crosswordContent.get(opened.body.puzzle));
  let last = opened;
  for (const [row, word] of rows.entries()) last = await who.client.post(`/api/crosswords/plays/${play}/word`, { row, word });
  assert.ok(last.body.finished, JSON.stringify(last.body).slice(0, 300));
  return last.body;
}
