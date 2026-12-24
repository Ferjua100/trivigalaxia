// Buscar rival (docs/CRUCIGRAMAS.md §6.6): una carrera de dos entre personas, nunca bots. En cuanto hay dos, empieza, al nivel
// del curso más bajo.
import { gradeToDifficulty } from '../../../shared/constants.js';

/** Nivel de crucigramas (1-3) de un curso: 1.º-2.º, 3.º-4.º, 5.º-6.º, como la dificultad del Trivial. */
export const levelOf = (user) => gradeToDifficulty(user.grade);

export function createQueue(hub) {
  const { ctx } = hub;
  const { users } = ctx.services;
  /** @type {Map<string, { key: string, userId: number, conn: object, since: number }>} */
  const queue = new Map();
  /** Quien buscaba al actualizarse el juego: vuelve a la cola solo si se conecta a tiempo. key → { since, savedAt } */
  const expected = new Map();

  const tell = (conn, data) => hub.send(conn, { t: 'cw_queue', now: ctx.now(), ...data });
  const statusOf = (key) => { const entry = queue.get(key); return entry ? { status: 'waiting', since: entry.since } : null; };

  function join(conn, since = ctx.now()) {
    expected.delete(conn.key);
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'quick');
    hub.assertOn();
    hub.releaseSeat(conn.key, { keepQueue: true });
    const mine = queue.get(conn.key);
    if (mine) {
      if (mine.conn !== conn) tell(mine.conn, { status: 'left', reason: 'replaced' });
      mine.conn = conn;
      return tell(conn, statusOf(conn.key));
    }
    // En la cola hay como mucho uno: en cuanto llega el segundo, juegan.
    const [rival] = queue.values();
    const other = rival?.conn.open ? users.getById(rival.userId) : null;
    if (rival) queue.delete(rival.key);
    if (!other) {
      queue.set(conn.key, { key: conn.key, userId: user.id, conn, since });
      return tell(conn, statusOf(conn.key));
    }
    return hub.quickRoom([{ conn: rival.conn, user: other }, { conn, user }], Math.min(levelOf(other), levelOf(user)));
  }

  /** @returns {boolean} si estaba en la cola */
  function leave(key, reason = 'left') {
    expected.delete(key);
    const entry = queue.get(key);
    if (!entry) return false;
    queue.delete(key);
    tell(entry.conn, { status: 'left', reason });
    return true;
  }

  /** Vuelve a la cola quien buscaba rival al actualizarse el juego. */
  function rejoin(conn) {
    const entry = expected.get(conn.key);
    if (!entry) return;
    try {
      join(conn, entry.since);
    } catch (err) {           // mientras tanto le han quitado el permiso o el profe lo ha apagado
      tell(conn, { status: 'left', reason: err.code === 'locked' ? 'mode_off' : 'not_allowed' });
    }
  }

  return {
    tell, join, leave, rejoin, statusOf, size: () => queue.size,
    leaveAll(reason) { for (const key of [...queue.keys()]) leave(key, reason); expected.clear(); },
    /** Se ha cerrado su conexión: fuera, sin tiempo de gracia. */
    dropConnection(conn) { if (queue.get(conn.key)?.conn === conn) queue.delete(conn.key); },
    clear() { queue.clear(); expected.clear(); },
    pack: (now) => [...[...queue.values()].map(({ key, since }) => ({ key, since, savedAt: now })), ...[...expected].map(([key, entry]) => ({ key, ...entry }))],
    unpack(list, oldest) { for (const { key, since, savedAt } of list) if (savedAt >= oldest) expected.set(key, { since, savedAt }); },
    waitBack(ms) { if (expected.size) hub.later(ms, () => expected.clear()); },
  };
}
