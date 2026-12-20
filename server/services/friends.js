// Amigos: solicitudes por apodo, aceptar/rechazar/cancelar, eliminar y listar con su estado de
// conexión. Sin mensajes entre jugadores (SPEC §1). Tabla `friends`: una fila por pareja con
// user_a < user_b; `requested_by` dice quién la pidió y `status` si está pendiente o aceptada.
import { errors } from '../lib/errors.js';
import { toIso } from '../lib/dates.js';
import { normalizeUsername } from '../lib/profanity.js';

export const MAX_FRIENDS = 100;
export const MAX_PENDING_REQUESTS = 30; // solicitudes enviadas sin contestar
export const SEARCH_LIMIT = 10;
export const SEARCH_MIN_LENGTH = 2;

const pairOf = (x, y) => (x < y ? [x, y] : [y, x]);
const otherOf = (row, userId) => (row.userA === userId ? row.userB : row.userA);
const likePrefix = (text) => `${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any, registry: any, gateway: any, log: any }} ctx
 */
export default function createFriendsService(ctx) {
  const { db } = ctx;
  const COLUMNS = 'user_a AS userA, user_b AS userB, requested_by AS requestedBy, status, created_at AS createdAt, accepted_at AS acceptedAt';
  const sql = {
    pair: db.prepare(`SELECT ${COLUMNS} FROM friends WHERE user_a = ? AND user_b = ?`),
    insert: db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, 'pending', ?)"),
    accept: db.prepare("UPDATE friends SET status = 'accepted', accepted_at = ? WHERE user_a = ? AND user_b = ? AND status = 'pending'"),
    remove: db.prepare('DELETE FROM friends WHERE user_a = ? AND user_b = ?'),
    all: db.prepare(`SELECT ${COLUMNS} FROM friends WHERE user_a = @me OR user_b = @me ORDER BY COALESCE(accepted_at, created_at) DESC`),
    friendIds: db.prepare(`SELECT CASE WHEN user_a = @me THEN user_b ELSE user_a END AS id FROM friends WHERE status = 'accepted' AND (user_a = @me OR user_b = @me)`),
    countFriends: db.prepare("SELECT COUNT(*) AS n FROM friends WHERE status = 'accepted' AND (user_a = @me OR user_b = @me)"),
    countOutgoing: db.prepare("SELECT COUNT(*) AS n FROM friends WHERE status = 'pending' AND requested_by = ?"),
    countIncoming: db.prepare("SELECT COUNT(*) AS n FROM friends WHERE status = 'pending' AND requested_by <> @me AND (user_a = @me OR user_b = @me)"),
    search: db.prepare(`SELECT id FROM users WHERE username_norm LIKE @prefix ESCAPE '\\' AND id <> @me
      ORDER BY (username_norm = @exact) DESC, LENGTH(username_norm), username_norm LIMIT @limit`),
  };

  let presenceProvider = null;
  const changeListeners = [];

  /**
   * ¿Está conectado ese jugador? Pregunta al proveedor registrado con setPresenceProvider; si no
   * hay ninguno, a la pasarela WebSocket; si tampoco existe, false.
   */
  function isOnline(userId) {
    try {
      if (presenceProvider) return Boolean(presenceProvider(userId));
      return Boolean(ctx.gateway?.isUserOnline?.(userId));
    } catch (err) {
      ctx.log.error('friends: el proveedor de presencia ha fallado:', err);
      return false;
    }
  }

  /** Avisa de un cambio a quien se haya apuntado con onChange y, por WebSocket, al otro jugador. */
  function notify(type, fromUserId, toUserId) {
    const { users } = ctx.services;
    const from = users.getById(fromUserId);
    for (const listener of changeListeners) {
      try { listener({ type, fromUserId, toUserId }); } catch (err) { ctx.log.error('friends: un oyente de cambios ha fallado:', err); }
    }
    try {
      if (from) ctx.gateway?.sendToUser?.(toUserId, { t: 'friends_update', reason: type, user: users.toPublic(from) });
    } catch (err) {
      ctx.log.error('friends: no se ha podido avisar por WebSocket:', err);
    }
  }

  const countFriends = (userId) => sql.countFriends.get({ me: userId }).n;
  const pairRow = (x, y) => sql.pair.get(...pairOf(x, y)) ?? null;

  /** Relación de `otherId` conmigo: 'self' | 'friend' | 'incoming' (me lo ha pedido) | 'outgoing' (se lo he pedido) | 'none'. */
  function relation(userId, otherId) {
    if (userId === otherId) return 'self';
    const row = pairRow(userId, otherId);
    if (!row) return 'none';
    if (row.status === 'accepted') return 'friend';
    return row.requestedBy === userId ? 'outgoing' : 'incoming';
  }

  const areFriends = (userId, otherId) => relation(userId, otherId) === 'friend';

  /** ids de mis amigos (aceptados). */
  const friendIds = (userId) => sql.friendIds.all({ me: userId }).map((row) => row.id);

  function publicOf(userId) {
    const user = ctx.services.users.getById(userId);
    return user ? ctx.services.users.toPublic(user) : null;
  }

  /**
   * Amigos y solicitudes del jugador.
   * @returns {{ friends: object[], incoming: object[], outgoing: object[], counts: object, max: number }}
   *   friends: perfil público + { online, since }; incoming/outgoing: perfil público + { requestedAt }.
   */
  function list(userId) {
    const friends = [];
    const incoming = [];
    const outgoing = [];
    for (const row of sql.all.all({ me: userId })) {
      const profile = publicOf(otherOf(row, userId));
      if (!profile) continue;
      if (row.status === 'accepted') friends.push({ ...profile, online: isOnline(profile.id), since: toIso(row.acceptedAt) });
      else (row.requestedBy === userId ? outgoing : incoming).push({ ...profile, requestedAt: toIso(row.createdAt) });
    }
    // Conectados primero; después por apodo.
    friends.sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username, 'es'));
    return { friends, incoming, outgoing, counts: { friends: friends.length, incoming: incoming.length, outgoing: outgoing.length }, max: MAX_FRIENDS };
  }

  /**
   * Busca jugadores cuyo apodo empieza por `query` (sin distinguir mayúsculas ni tildes); el que
   * coincide exactamente sale el primero. Nunca devuelve al propio jugador.
   * @returns {Array<object>} perfil público + { relation }
   */
  function search(userId, query) {
    const norm = normalizeUsername(String(query ?? '').trim());
    if (norm.length < SEARCH_MIN_LENGTH) throw errors.validation(`Escribe al menos ${SEARCH_MIN_LENGTH} letras del apodo.`, { field: 'q' });
    return sql.search.all({ prefix: likePrefix(norm), exact: norm, me: userId, limit: SEARCH_LIMIT })
      .map((row) => publicOf(row.id))
      .filter(Boolean)
      .map((profile) => ({ ...profile, relation: relation(userId, profile.id) }));
  }

  function assertRoom(userId, message) {
    if (countFriends(userId) >= MAX_FRIENDS) throw errors.conflict(message);
  }

  /** Convierte en amistad una solicitud pendiente y emite 'friend_added' para los dos. */
  function becomeFriends(userId, otherId) {
    assertRoom(userId, `Ya tienes ${MAX_FRIENDS} amigos, que es el máximo. Para añadir a alguien, antes tienes que quitar a otro.`);
    assertRoom(otherId, 'Ese jugador ya tiene la lista de amigos llena.');
    const now = ctx.now();
    if (!sql.accept.run(now, ...pairOf(userId, otherId)).changes) throw errors.conflict('Esa solicitud ya no está pendiente.');
    const { events } = ctx.services;
    const rewards = events.emit('friend_added', userId, { totalFriends: countFriends(userId) });
    // Lo que gane el otro jugador (un logro, por ejemplo) le aparecerá como novedad la próxima vez que entre.
    events.emit('friend_added', otherId, { totalFriends: countFriends(otherId) });
    return { status: 'accepted', user: { ...publicOf(otherId), online: isOnline(otherId), since: toIso(now) }, rewards, wallet: ctx.services.users.getWallet(userId) };
  }

  /**
   * Envía una solicitud de amistad por apodo. Si ese jugador ya me la había enviado a mí, se acepta
   * directamente (status 'accepted', con rewards).
   * Lanza not_found (apodo), validation (uno mismo) o conflict (ya amigos, ya enviada, listas llenas).
   */
  function request(userId, username) {
    const result = ctx.tx(() => {
      const target = ctx.services.users.getByUsername(username);
      if (!target) throw errors.notFound('No encontramos a ningún jugador con ese apodo. ¿Está bien escrito?');
      if (target.id === userId) throw errors.validation('¡Ese eres tú! Escribe el apodo de otro jugador.', { field: 'username' });
      const row = pairRow(userId, target.id);
      if (row?.status === 'accepted') throw errors.conflict('¡Ya sois amigos!');
      if (row && row.requestedBy === userId) throw errors.conflict('Ya le has enviado una solicitud. Ahora tiene que aceptarla.');
      if (row) return { ...becomeFriends(userId, target.id), event: 'accepted' };
      assertRoom(userId, `Ya tienes ${MAX_FRIENDS} amigos, que es el máximo.`);
      if (sql.countOutgoing.get(userId).n >= MAX_PENDING_REQUESTS) throw errors.conflict('Tienes muchas solicitudes sin contestar. Espera a que te respondan o cancela alguna.');
      const now = ctx.now();
      sql.insert.run(...pairOf(userId, target.id), userId, now);
      return { status: 'pending', user: { ...ctx.services.users.toPublic(target), requestedAt: toIso(now) }, event: 'request' };
    });
    const { event, ...response } = result;
    notify(event, userId, response.user.id);
    return response;
  }

  /** Solicitud pendiente que `fromId` envió a `toId`, o lanza not_found. */
  function pendingFrom(fromId, toId, message) {
    const row = pairRow(fromId, toId);
    if (!row || row.status !== 'pending' || row.requestedBy !== fromId) throw errors.notFound(message);
    return row;
  }

  /** Acepta la solicitud que me envió `otherId`. Devuelve { status: 'accepted', user, rewards, wallet }. */
  function accept(userId, otherId) {
    const result = ctx.tx(() => {
      pendingFrom(otherId, userId, 'No tienes ninguna solicitud de ese jugador.');
      return becomeFriends(userId, otherId);
    });
    notify('accepted', userId, otherId);
    return result;
  }

  /** Rechaza la solicitud que me envió `otherId` (se borra sin avisarle). */
  function reject(userId, otherId) {
    ctx.tx(() => {
      pendingFrom(otherId, userId, 'No tienes ninguna solicitud de ese jugador.');
      sql.remove.run(...pairOf(userId, otherId));
    });
    return { status: 'rejected' };
  }

  /** Cancela la solicitud que yo envié a `otherId`. */
  function cancel(userId, otherId) {
    ctx.tx(() => {
      pendingFrom(userId, otherId, 'No le has enviado ninguna solicitud a ese jugador.');
      sql.remove.run(...pairOf(userId, otherId));
    });
    notify('cancelled', userId, otherId);
    return { status: 'cancelled' };
  }

  /** Deja de ser amigo de `otherId`. */
  function remove(userId, otherId) {
    ctx.tx(() => {
      if (pairRow(userId, otherId)?.status !== 'accepted') throw errors.notFound('Ese jugador no está en tu lista de amigos.');
      sql.remove.run(...pairOf(userId, otherId));
    });
    notify('removed', userId, otherId);
    return { status: 'removed' };
  }

  const countIncoming = (userId) => sql.countIncoming.get({ me: userId }).n;

  ctx.registry.addMeNotice('friendRequests', (user) => countIncoming(user.id));

  return {
    list, search, request, accept, reject, cancel, remove, relation, areFriends, friendIds, countFriends, countIncoming, isOnline,
    /**
     * Registra quién sabe si un jugador está conectado: fn(userId) → boolean. Pensado para el módulo
     * de tiempo real; sin proveedor se usa gateway.isUserOnline. Pasar null lo quita.
     */
    setPresenceProvider(fn) { presenceProvider = typeof fn === 'function' ? fn : null; },
    /**
     * Apunta un oyente de cambios: fn({ type: 'request'|'accepted'|'cancelled'|'removed', fromUserId, toUserId }).
     * Se llama después de confirmar la transacción. Devuelve la función para darse de baja.
     */
    onChange(fn) {
      changeListeners.push(fn);
      return () => { const i = changeListeners.indexOf(fn); if (i >= 0) changeListeners.splice(i, 1); };
    },
    MAX_FRIENDS,
  };
}
