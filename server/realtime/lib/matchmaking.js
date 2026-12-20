// Cola de la Batalla rápida: junta de 2 a 4 jugadores y, si pasado ROOM.matchmakingWaitMs no hay
// suficientes, rellena con bots (siempre marcados con 🤖). Las preguntas salen de los planetas
// gratuitos más los que tengan TODOS los jugadores, y la dificultad es la media de sus cursos.
import { ONLINE_MODES, gradeToDifficulty } from '../../../shared/constants.js';
import { quickRoomConfig } from './config.js';
import { createBots, pickBotCount } from './bots.js';

const MAX_PLAYERS = ONLINE_MODES.quick.maxPlayers;

export function createMatchmaking(hub) {
  const { ctx } = hub;
  /** @type {Map<string, { key: string, userId: number, conn: object, joinedAt: number, fillAt: number, timer: object }>} */
  const queue = new Map();

  /** Estado de una identidad en la cola (para los mensajes `queue` y `session`), o null si no está. */
  function statusOf(key) {
    const entry = queue.get(key);
    return entry ? { status: 'waiting', since: entry.joinedAt, fillAt: entry.fillAt, waiting: queue.size } : null;
  }

  const notify = (entry) => entry.conn.send({ t: 'queue', now: ctx.now(), ...statusOf(entry.key) });
  const notifyAll = () => { for (const entry of queue.values()) notify(entry); };

  function remove(key) {
    const entry = queue.get(key);
    if (!entry) return null;
    entry.timer.cancel();
    queue.delete(key);
    return entry;
  }

  /** Planetas con los que se juega: los gratuitos y los que poseen todos los humanos. */
  function sharedPackIds(users) {
    const { packs } = ctx.services;
    const owned = users.map((user) => new Set(packs.ownedIds(user.id)));
    return packs.list().map((pack) => pack.id).filter((id) => owned.every((set) => set.has(id)));
  }

  function averageDifficulty(users) {
    const mean = users.reduce((sum, user) => sum + user.grade, 0) / users.length;
    return gradeToDifficulty(Math.round(mean));
  }

  function formRoom(entries) {
    const seated = entries.map((entry) => ({ entry, user: ctx.services.users.getById(entry.userId) })).filter(({ user }) => user);
    if (!seated.length) return;
    const users = seated.map(({ user }) => user);
    const room = hub.createRoom({ mode: 'quick', config: quickRoomConfig({ packIds: sharedPackIds(users), difficulty: averageDifficulty(users) }) });
    hub.refreshPacksInfo(room, null);
    for (const { entry, user } of seated) {
      hub.bind(room, hub.addPlayer(room, { key: entry.key, user }), entry.conn);
      entry.conn.send({ t: 'queue', now: ctx.now(), status: 'matched', code: room.code });
    }
    const bots = createBots(Math.min(pickBotCount(users.length, hub.rng), MAX_PLAYERS - users.length), hub.rng);
    bots.forEach((bot, i) => hub.addPlayer(room, { key: `bot:${room.code}:${i}`, bot }));
    try {
      hub.engine.start(room);
    } catch (err) {
      ctx.log.error('online: no se ha podido empezar una batalla rápida:', err);
      hub.closeRoom(room, 'error');
    }
  }

  /** Saca de la cola a los más antiguos (hasta 4) y les monta la batalla. */
  function flush() {
    const ready = [...queue.values()].sort((a, b) => a.joinedAt - b.joinedAt).slice(0, MAX_PLAYERS);
    for (const entry of ready) remove(entry.key);
    formRoom(ready.filter((entry) => entry.conn.open));
    notifyAll();
  }

  /** Entra en la cola (requiere permiso 'all'). Si ya estaba, la conexión nueva sustituye a la vieja. */
  function join(conn) {
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'quick');
    hub.releaseSeat(conn.key);
    const existing = queue.get(conn.key);
    if (existing) {
      if (existing.conn !== conn) existing.conn.send({ t: 'queue', now: ctx.now(), status: 'left', reason: 'replaced' });
      existing.conn = conn;
      return notify(existing);
    }
    const now = ctx.now();
    const entry = { key: conn.key, userId: user.id, conn, joinedAt: now, fillAt: now + hub.timings.matchmakingWaitMs, timer: hub.later(hub.timings.matchmakingWaitMs, flush) };
    queue.set(conn.key, entry);
    if (queue.size >= MAX_PLAYERS) return flush();
    return notifyAll();
  }

  /** Sale de la cola. Devuelve true si estaba. */
  function leave(key, reason = 'left') {
    const entry = remove(key);
    if (!entry) return false;
    entry.conn.send({ t: 'queue', now: ctx.now(), status: 'left', reason });
    notifyAll();
    return true;
  }

  /** La conexión que estaba en la cola se ha cerrado: fuera, sin tiempo de gracia. */
  function dropConnection(conn) {
    if (queue.get(conn.key)?.conn !== conn) return;
    remove(conn.key);
    notifyAll();
  }

  function clear() {
    for (const key of [...queue.keys()]) remove(key);
  }

  return { join, leave, dropConnection, statusOf, clear, size: () => queue.size };
}
