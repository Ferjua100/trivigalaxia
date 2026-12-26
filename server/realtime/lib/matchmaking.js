// Cola de la Batalla rápida: SOLO personas, nunca bots (decisión del dueño, SPEC §5).
//   · Quien busca solo espera todo lo que haga falta (puede cancelar) hasta que llegue otra persona.
//   · En cuanto hay 2 o 3 en la cola se espera ROOM.matchmakingWaitMs más por si llegan más, y entonces
//     empieza la batalla con los que haya. Con 4 empieza al momento.
// Las preguntas salen de los planetas gratuitos más los que tengan TODOS los jugadores, y la dificultad
// es la media de sus cursos (sin lo que el profe haya apagado: services/control.js).
import { ONLINE_MODES, gradeToDifficulty } from '../../../shared/constants.js';
import { quickRoomConfig } from './config.js';
import { sitsElsewhere } from './shared-seats.js';

const { minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS } = ONLINE_MODES.quick;

export function createMatchmaking(hub) {
  const { ctx } = hub;
  /** @type {Map<string, { key: string, userId: number, conn: object, joinedAt: number }>} */
  const queue = new Map();
  /** Quien estaba en la cola al actualizarse el juego (restart.js): vuelve a ella solo, si se conecta a tiempo. key → { since, savedAt } */
  const expected = new Map();
  /** Espera corta para juntar a más gente; solo existe mientras hay al menos 2 en la cola. */
  let gather = null;

  /**
   * Estado de una identidad en la cola (para los mensajes `queue` y `session`), o null si no está.
   * `startsAt`: cuándo empieza la batalla con los que haya (null mientras espera solo).
   * `fillAt` es el nombre antiguo del mismo dato; se mantiene para los clientes que ya lo leen.
   */
  function statusOf(key) {
    const entry = queue.get(key);
    if (!entry) return null;
    const startsAt = gather?.dueAt ?? null;
    return { status: 'waiting', since: entry.joinedAt, startsAt, fillAt: startsAt, waiting: queue.size };
  }

  const notify = (entry) => entry.conn.send({ t: 'queue', now: ctx.now(), ...statusOf(entry.key) });
  const notifyAll = () => { for (const entry of queue.values()) notify(entry); };

  /** Arranca la espera corta al llegar a 2 en la cola y la anula si se vuelve a quedar uno solo. */
  function schedule() {
    if (queue.size >= MIN_PLAYERS) {
      gather ??= hub.later(hub.timings.matchmakingWaitMs, () => { gather = null; flush(); });
    } else if (gather) {
      gather.cancel();
      gather = null;
    }
  }

  function remove(key) {
    const entry = queue.get(key);
    if (!entry) return null;
    queue.delete(key);
    return entry;
  }

  /** Planetas con los que se juega: los gratuitos y los que tienen todos los jugadores (un profe, todos), si están encendidos. */
  function sharedPackIds(users) {
    const { access, control } = ctx.services;
    const owned = users.map((user) => new Set(access.playableIds(user.id)));
    return control.activePacks().map((pack) => pack.id).filter((id) => owned.every((set) => set.has(id)));
  }

  function averageDifficulty(users) {
    const mean = users.reduce((sum, user) => sum + user.grade, 0) / users.length;
    return ctx.services.control.effectiveDifficulty(gradeToDifficulty(Math.round(mean)));
  }

  /** Monta la sala con estos jugadores (ya comprobados: al menos 2, con conexión y cuenta). */
  function formRoom(seated) {
    const users = seated.map(({ user }) => user);
    const room = hub.createRoom({ mode: 'quick', config: quickRoomConfig({ packIds: sharedPackIds(users), difficulty: averageDifficulty(users) }) });
    hub.refreshPacksInfo(room, null);
    for (const { entry, user } of seated) {
      hub.bind(room, hub.addPlayer(room, { key: entry.key, user }), entry.conn);
      entry.conn.send({ t: 'queue', now: ctx.now(), status: 'matched', code: room.code });
    }
    try {
      hub.engine.start(room);
    } catch (err) {
      ctx.log.error('online: no se ha podido empezar una batalla rápida:', err);
      hub.closeRoom(room, 'error');
    }
  }

  /**
   * Saca de la cola a los más antiguos (hasta 4) y les monta la batalla. Antes se quita a quien ya no
   * puede jugar (conexión cerrada o cuenta borrada); si así queda menos de 2, siguen esperando.
   */
  function flush() {
    const candidates = [...queue.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((entry) => ({ entry, user: entry.conn.open ? ctx.services.users.getById(entry.userId) : null }));
    for (const { entry, user } of candidates) if (!user) remove(entry.key);
    // Justo antes de sentar: si alguien ya tiene sitio en otra partida o en un torneo, se queda allí y la batalla se hace con los demás.
    const busy = ({ entry }) => hub.seats.has(entry.key) || sitsElsewhere(ctx, entry.key, 'online');
    for (const { entry } of candidates.filter(({ user }) => user).filter(busy)) {
      remove(entry.key);
      entry.conn.send({ t: 'queue', now: ctx.now(), status: 'left', reason: 'left' });
    }
    const ready = candidates.filter(({ entry, user }) => user && queue.has(entry.key)).slice(0, MAX_PLAYERS);
    if (ready.length >= MIN_PLAYERS) {
      for (const { entry } of ready) remove(entry.key);
      formRoom(ready);
    }
    schedule();
    notifyAll();
  }

  /** Entra en la cola (requiere permiso 'all'). Si ya estaba, la conexión nueva sustituye a la vieja. */
  function join(conn, since = ctx.now()) {
    expected.delete(conn.key);
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'quick');
    ctx.services.control.assertMode('quick');
    hub.releaseSeat(conn.key);
    const existing = queue.get(conn.key);
    if (existing) {
      if (existing.conn !== conn) existing.conn.send({ t: 'queue', now: ctx.now(), status: 'left', reason: 'replaced' });
      existing.conn = conn;
      return notify(existing);
    }
    queue.set(conn.key, { key: conn.key, userId: user.id, conn, joinedAt: since });
    if (queue.size >= MAX_PLAYERS) return flush();
    schedule();
    return notifyAll();
  }

  /** Lo que se guarda al apagar: quién busca y desde cuándo, también quien aún no había vuelto del reinicio anterior. */
  const pack = (now) => [
    ...[...queue.values()].map(({ key, joinedAt }) => ({ key, since: joinedAt, savedAt: now })),
    ...[...expected].map(([key, entry]) => ({ key, ...entry })),
  ];

  /** Recupera lo de pack(), menos lo guardado antes de `oldest`. */
  function unpack(text, oldest) {
    try {
      for (const { key, since, savedAt } of JSON.parse(text)) if (savedAt >= oldest) expected.set(key, { since, savedAt });
    } catch (err) {
      ctx.log.error('online: no se ha podido recuperar la cola de Batalla rápida:', err);
    }
  }

  /** El que se conecta estaba buscando rival al actualizarse el juego: vuelve a la cola sin perder su turno. */
  function rejoin(conn) {
    const entry = expected.get(conn.key);
    if (!entry) return;
    expected.delete(conn.key);
    try {
      join(conn, entry.since);
    } catch (err) { // mientras tanto le han quitado el permiso, o el profe ha apagado la Batalla rápida
      conn.send({ t: 'queue', now: ctx.now(), status: 'left', reason: err.code === 'locked' ? 'mode_off' : 'not_allowed' });
    }
  }

  /** Pasado este rato, a quien no haya vuelto ya no se le espera (tampoco si el juego se actualiza otra vez). */
  const waitBack = (ms) => { if (expected.size) hub.later(ms, () => expected.clear()); };

  /** Sale de la cola. Devuelve true si estaba. */
  function leave(key, reason = 'left') {
    expected.delete(key);
    const entry = remove(key);
    if (!entry) return false;
    entry.conn.send({ t: 'queue', now: ctx.now(), status: 'left', reason });
    schedule();
    notifyAll();
    return true;
  }

  /** Salen todos de la cola con el mismo motivo (el profe ha apagado la Batalla rápida). */
  function leaveAll(reason) {
    const entries = [...queue.values()];
    clear();
    for (const { conn } of entries) conn.send({ t: 'queue', now: ctx.now(), status: 'left', reason });
  }

  /** La conexión que estaba en la cola se ha cerrado: fuera, sin tiempo de gracia. */
  function dropConnection(conn) {
    if (queue.get(conn.key)?.conn !== conn) return;
    remove(conn.key);
    schedule();
    notifyAll();
  }

  function clear() {
    queue.clear();
    expected.clear();
    gather?.cancel();
    gather = null;
  }

  return { join, leave, leaveAll, dropConnection, statusOf, clear, size: () => queue.size, holds: (conn) => queue.get(conn.key)?.conn === conn, pack, unpack, rejoin, waitBack };
}
