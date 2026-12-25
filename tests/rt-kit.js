// Utilidades de los tests del juego online (tests/**/rt-*.test.js): servidor con temporizadores
// acelerados, jugadores con su WebSocket ya abierto y esperas por fase de sala.
import assert from 'node:assert/strict';
import { startTestServer, correctAnswerFor, wrongAnswerFor } from './helpers.js';

/** Duraciones cómodas para tests: fases cortas, pero con margen para que varios clientes contesten. */
export const FAST_TIMINGS = Object.freeze({
  secondMs: 40,            // una pregunta de 10 «segundos» dura 400 ms
  countdownMs: 30,
  quickCountdownMs: 30,
  revealMs: 60,
  scoreboardMs: 30,
  answerGraceMs: 20,
  freezeMs: 300,
  matchmakingWaitMs: 80,
  reconnectGraceMs: 400,
  disconnectHoldMs: 30,
  classHostGraceMs: 400,
  inviteTtlMs: 500,
  restartWaitMs: 500,
  restartClassGraceMs: 1500,
  restartAnswerMs: 300,
});

/** Parámetros de la dirección del WebSocket: `formats=1` (o 2, con `formats: 2`) si el cliente admite los formatos nuevos (docs/FORMATOS.md §4) y `sounds=1` o `0` (docs/SONIDO.md §3). */
export const formatsQuery = (formats, sounds) => ({ ...(formats && { formats: String(Number(formats)) }), ...(sounds !== undefined && { sounds: String(sounds) }) });

/**
 * Servidor de pruebas con el módulo de tiempo real cargado y los tiempos acelerados.
 * @param {{ timings?: object } & Parameters<typeof startTestServer>[0]} [opts]
 */
export async function startOnlineServer({ timings = {}, ...opts } = {}) {
  const srv = await startTestServer({
    ...opts,
    async beforeListen(created) {
      created.services.online?.setTimings({ ...FAST_TIMINGS, ...timings }); // antes de escuchar: ahí se recuperan las salas
      await opts.beforeListen?.(created);
    },
  });
  assert.deepEqual(srv.ctx.loader.errors, [], 'todos los módulos deben cargar');
  const online = srv.services.online;

  /**
   * Registra un jugador y le abre el WebSocket (ya ha recibido hello y ha pedido su sesión).
   * `teacher: true` lo hace cuenta de profe (como desde la zona de adultos): solo así puede crear clases.
   * `formats: true` declara que sabe enseñar unir, ordenar y escribir (`2`, además tocar el mapa; `3`, además poner el reloj y pagar, como el cliente de ahora; sin ello, una pestaña antigua).
   * `sounds`: 1 = quiere preguntas con sonido; 0 = sabe, pero no las quiere; sin ello, una pestaña antigua.
   */
  async function player({ teacher = false, formats = false, sounds, ...overrides } = {}) {
    const account = await srv.registerUser(overrides);
    if (teacher) makeTeacher(account);
    const ws = await srv.connectWs({ client: account.client, query: formatsQuery(formats, sounds) });
    await ws.waitFor('hello');
    ws.send({ t: 'session_get' });
    const session = await ws.waitFor('session');
    return { ...account, ws, session };
  }

  /** Invitado del modo clase con el WebSocket abierto. */
  async function guest(token = true, { formats = false, sounds } = {}) {
    const ws = await srv.connectWs({ guest: token, query: formatsQuery(formats, sounds) });
    const hello = await ws.waitFor('hello');
    // Con un asiento que recuperar, el servidor manda la sesión sin pedirla; si no, hay que pedirla.
    if (token === true) ws.send({ t: 'session_get' });
    const session = await ws.waitFor('session');
    return { ws, hello, session, token: hello.guest.token };
  }

  /** Convierte una cuenta en cuenta de profe (lo mismo que PATCH /api/adults/teacher, sin pasar por la contraseña de adultos). */
  function makeTeacher(account, enabled = true) {
    srv.services.users.setTeacher(account.id, enabled);
    return account;
  }

  /** Hace amigos a dos jugadores escribiendo directamente en la tabla de la base. */
  function befriend(a, b) {
    const [low, high] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', ?, ?)")
      .run(low, high, a.id, Date.now(), Date.now());
  }

  return { ...srv, online, player, guest, befriend, makeTeacher };
}

/** Espera la siguiente instantánea de sala que cumpla `where(room, you, msg)`. */
export function waitRoom(ws, where = () => true, timeout = 4000) {
  return ws.waitFor('room', { timeout, where: (msg) => where(msg.room, msg.you, msg) });
}

/** Espera la instantánea de una fase (y, opcionalmente, de una pregunta concreta). */
export function waitPhase(ws, phase, index = null, timeout = 4000) {
  return waitRoom(ws, (room) => room.phase === phase && (index === null || room.round?.index === index), timeout);
}

/** Espera un error del servidor con ese código. */
export function waitError(ws, code, timeout = 3000) {
  return ws.waitFor('error', { timeout, where: (msg) => msg.code === code });
}

/** Envía la respuesta correcta (o una incorrecta) a la pregunta de una instantánea. */
export function answer(ws, snapshot, correct = true) {
  const { question, index } = snapshot.room.round;
  ws.send({ t: 'answer', index, answer: correct ? correctAnswerFor(question) : wrongAnswerFor(question) });
}

/** Crea una sala privada con `host` y mete a `others`. Devuelve el código. */
export async function privateRoom(host, others = [], config = {}) {
  host.ws.send({ t: 'room_create', mode: 'private', config });
  const { room } = await waitRoom(host.ws, (r) => r.phase === 'lobby');
  for (const other of others) {
    other.ws.send({ t: 'room_join', code: room.code });
    await waitRoom(other.ws, (r) => r.code === room.code);
  }
  return room.code;
}

/** Todos los jugadores (menos el anfitrión) se marcan listos y el anfitrión empieza. */
export async function readyAndStart(host, others = []) {
  for (const other of others) other.ws.send({ t: 'room_ready', ready: true });
  if (others.length) await waitRoom(host.ws, (room) => room.players.filter((p) => p.ready).length === others.length);
  host.ws.send({ t: 'room_start' });
}

/**
 * Juega una partida entera: en cada pregunta cada jugador contesta según `plan(index, playerIndex)`
 * (true = acierta, false = falla, null = no contesta). Devuelve la instantánea final de cada uno.
 */
export async function playMatch(players, plan = () => true, from = 0) {
  const nextStep = (index) => (room) => room.phase === 'finished' || (room.phase === 'question' && room.round.index === index);
  for (let index = from; ; index++) {
    const snapshots = await Promise.all(players.map((p) => waitRoom(p.ws, nextStep(index))));
    if (snapshots[0].room.phase === 'finished') return snapshots;
    snapshots.forEach((snapshot, i) => {
      const choice = plan(index, i);
      if (choice !== null) answer(players[i].ws, snapshot, choice);
    });
  }
}

/** Campos públicos que solo llevan los formatos nuevos. */
const OWN_FIELDS = { match: ['left', 'right'], order: ['items', 'ends'], write: ['kind', 'unit', 'maxLength'], clock: ['hands'], pay: ['hands'] };

/**
 * Comprueba que, hasta la revelación de cada pregunta, ningún mensaje recibido contiene la solución,
 * la explicación ni lo que contestaron los demás.
 * @param {object[]} messages todo lo recibido por un cliente
 * @param {string|null} myId   id de jugador del cliente (para permitirle ver SU propia respuesta)
 */
export function assertNoLeaks(messages, myId = null) {
  for (const msg of messages) {
    if (msg.t !== 'room') continue;
    const { room, you } = msg;
    const text = JSON.stringify(msg, (key, value) => (key === 'pin' && value ? { at: [value.x, value.y], look: value.look } : key === 'hands' && value?.say ? { ...value, say: undefined } : value)); // la chincheta sí lleva `x`, y el reloj, `say`
    if (room.phase === 'lobby' || room.phase === 'countdown') {
      assert.equal(room.round, null, 'antes de la primera pregunta no hay ronda');
    }
    if (room.phase === 'question') {
      assert.equal(room.round.reveal, undefined, 'la revelación no viaja con la pregunta abierta');
      assert.ok(!text.includes('Explicación'), 'la explicación no viaja antes de la revelación');
      assert.ok(!/"(correctAnswer|correct|share|key|a|x|l|r|ok|order|img|oi|li|ri|snd|say|base|shift|cost|paid|pieces|same|fewest|solution)":/.test(text), `la instantánea de pregunta no lleva claves de corrección: ${text.slice(0, 300)}`);
      for (const p of room.players) {
        assert.deepEqual(Object.keys(p).filter((k) => /answer$|points|ms$/i.test(k) && k !== 'lastPoints'), [], 'los jugadores no llevan su respuesta');
      }
      assert.deepEqual(Object.keys(room.round).sort(), ['answeredCount', 'durationMs', 'endsAt', 'index', 'isLast', 'leadMs', 'playerCount', 'question', 'startedAt', 'total']);
      assert.deepEqual(Object.keys(room.round.question).sort(), ['d', 'id', 'image', 'map', 'optionImages', 'options', 'packId', 'q', 'sound', 't', ...(OWN_FIELDS[room.round.question.t] ?? [])].sort());
      assert.ok(!you.near, '«casi» no se dice antes de la revelación');
      if (you.role === 'player' && !you.answered) assert.equal(you.answer, null);
    }
    if (myId && you.role === 'player') assert.equal(you.id, myId);
  }
  // Los avisos de «ha contestado» solo dicen QUIÉN, nunca QUÉ.
  for (const msg of messages.filter((m) => m.t === 'answered')) {
    assert.deepEqual(Object.keys(msg).sort(), ['answeredCount', 'index', 'playerCount', 'playerId', 't']);
  }
}
