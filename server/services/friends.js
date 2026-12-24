// Amigos: solicitudes por apodo, aceptar/rechazar/cancelar, eliminar y listar con su estado de
// conexión. Sin mensajes entre jugadores (SPEC §1). Tabla `friends`: una fila por pareja con
// user_a < user_b; `requested_by` dice quién la pidió y `status`:
//   'pending'  solicitud normal; 'accepted' amigos;
//   'hidden'   solicitud silenciada: quien la envió la ve como pendiente (puede cancelarla), pero a
//              quien la recibe no le llega aviso ni le aparece. Así se envían las solicitudes de alguien
//              a quien el destinatario rechazó hace menos de REJECT_MUTE_MS o tiene bloqueado.
// Tabla `friend_blocks` (migración 100): (user_id silencia a other_id), kind 'rejected' | 'blocked'.
// Para que el apodo no sirva de mensaje repetido (acoso), además: el aviso 'request' por WebSocket sale
// como mucho una vez cada REQUEST_NOTICE_MS por pareja, 'cancelled' solo si salió el de esa solicitud,
// y quien tiene el online desactivado por sus padres (onlinePermission 'off') no recibe solicitudes.
import { errors } from '../lib/errors.js';
import { toIso } from '../lib/dates.js';
import { normalizeUsername } from '../lib/profanity.js';

export const MAX_FRIENDS = 100;
export const MAX_PENDING_REQUESTS = 30; // solicitudes enviadas sin contestar
export const SEARCH_LIMIT = 10;
export const SEARCH_MIN_LENGTH = 2;
export const REJECT_MUTE_MS = 30 * 86_400_000;   // tras rechazar, sus nuevas solicitudes no llegan durante 30 días
export const REQUEST_NOTICE_MS = 86_400_000;     // un aviso 'request' por WebSocket por pareja y día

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
    insertHidden: db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at) VALUES (?, ?, ?, 'hidden', ?)"),
    accept: db.prepare("UPDATE friends SET status = 'accepted', accepted_at = ? WHERE user_a = ? AND user_b = ? AND status IN ('pending', 'hidden')"),
    remove: db.prepare('DELETE FROM friends WHERE user_a = ? AND user_b = ?'),
    all: db.prepare(`SELECT ${COLUMNS} FROM friends WHERE user_a = @me OR user_b = @me ORDER BY COALESCE(accepted_at, created_at) DESC`),
    friendIds: db.prepare(`SELECT CASE WHEN user_a = @me THEN user_b ELSE user_a END AS id FROM friends WHERE status = 'accepted' AND (user_a = @me OR user_b = @me)`),
    countFriends: db.prepare("SELECT COUNT(*) AS n FROM friends WHERE status = 'accepted' AND (user_a = @me OR user_b = @me)"),
    countOutgoing: db.prepare("SELECT COUNT(*) AS n FROM friends WHERE status IN ('pending', 'hidden') AND requested_by = ?"),
    countIncoming: db.prepare("SELECT COUNT(*) AS n FROM friends WHERE status = 'pending' AND requested_by <> @me AND (user_a = @me OR user_b = @me)"),
    // Quien tiene el online apagado por sus padres no sale en la búsqueda (salvo para quien ya tiene relación con él).
    search: db.prepare(`SELECT id FROM users WHERE username_norm LIKE @prefix ESCAPE '\\' AND id <> @me
        AND id NOT IN (SELECT user_id FROM friend_blocks WHERE other_id = @me AND kind = 'blocked')
        AND (online_permission <> 'off' OR EXISTS (SELECT 1 FROM friends f WHERE (f.user_a = @me AND f.user_b = users.id) OR (f.user_b = @me AND f.user_a = users.id)))
      ORDER BY (username_norm = @exact) DESC, LENGTH(username_norm), username_norm LIMIT @limit`),
    mute: db.prepare('SELECT kind, created_at AS createdAt FROM friend_blocks WHERE user_id = ? AND other_id = ?'),
    setMute: db.prepare(`INSERT INTO friend_blocks (user_id, other_id, kind, created_at) VALUES (@me, @other, @kind, @now)
      ON CONFLICT (user_id, other_id) DO UPDATE SET kind = excluded.kind, created_at = excluded.created_at
      WHERE friend_blocks.kind <> 'blocked' OR excluded.kind = 'blocked'`),
    forgetRejection: db.prepare("DELETE FROM friend_blocks WHERE user_id = ? AND other_id = ? AND kind = 'rejected'"),
    unblock: db.prepare('DELETE FROM friend_blocks WHERE user_id = ? AND other_id = ?'),
    blocked: db.prepare("SELECT other_id AS id, created_at AS createdAt FROM friend_blocks WHERE user_id = ? AND kind = 'blocked' ORDER BY created_at DESC"),
  };

  /** Avisos 'request' enviados por WebSocket: «de>a» → { at, createdAt } (createdAt = la solicitud avisada). */
  const requestNotices = new Map();
  ctx.registry.onClose(() => requestNotices.clear());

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
    if (row.requestedBy === userId) return 'outgoing';
    return row.status === 'hidden' ? 'none' : 'incoming';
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
      else if (row.requestedBy === userId) outgoing.push({ ...profile, requestedAt: toIso(row.createdAt) });
      else if (row.status === 'pending') incoming.push({ ...profile, requestedAt: toIso(row.createdAt) });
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

  /** ¿Tiene `userId` silenciado a `otherId`? (bloqueado, le rechazó una solicitud hace menos de REJECT_MUTE_MS, o se quejó de un mensaje suyo y su profe aún no lo ha visto) */
  function hasMuted(userId, otherId) {
    if (ctx.services.crosswordMessages?.isQuiet(otherId, userId)) return true;
    const mute = sql.mute.get(userId, otherId);
    return Boolean(mute && (mute.kind === 'blocked' || ctx.now() - mute.createdAt < REJECT_MUTE_MS));
  }

  /**
   * Se acaba la amistad de estos dos. Si uno se había quejado de un mensaje del otro, la queja puede acabar con ella: sus solicitudes quedan
   * silenciadas como tras un rechazo, la quite quien la quite. Se llama antes de borrar la fila.
   */
  function muteAfterReport(a, b) {
    for (const [me, other] of [[a, b], [b, a]]) {
      if (ctx.services.crosswordMessages?.isQuiet(other, me)) sql.setMute.run({ me, other, kind: 'rejected', now: ctx.now() });
    }
  }

  const hasBlocked = (userId, otherId) => sql.mute.get(userId, otherId)?.kind === 'blocked';

  /** Aviso 'request' por WebSocket, como mucho uno cada REQUEST_NOTICE_MS por pareja. */
  function notifyRequest(fromId, toId, createdAt) {
    const now = ctx.now();
    const key = `${fromId}>${toId}`;
    const last = requestNotices.get(key);
    if (last && now - last.at < REQUEST_NOTICE_MS) return;
    if (requestNotices.size > 5000) for (const [k, entry] of requestNotices) if (now - entry.at >= REQUEST_NOTICE_MS) requestNotices.delete(k);
    requestNotices.set(key, { at: now, createdAt });
    notify('request', fromId, toId);
  }

  /**
   * Envía una solicitud de amistad por apodo. Si ese jugador ya me la había enviado a mí, se acepta
   * directamente (status 'accepted', con rewards).
   * Si el destinatario me tiene silenciado (rechazo reciente o bloqueo), la respuesta es la misma
   * ('pending') pero la solicitud queda oculta para él y no se le avisa.
   * Lanza not_found (apodo), validation (uno mismo) o conflict (ya amigos, ya enviada, listas llenas,
   * lo tengo bloqueado, o sus padres han desactivado el online).
   */
  function request(userId, username) {
    const result = ctx.tx(() => {
      const target = ctx.services.users.getByUsername(username);
      if (!target) throw errors.notFound('No encontramos a ningún jugador con ese apodo. ¿Está bien escrito?');
      if (target.id === userId) throw errors.validation('¡Ese eres tú! Escribe el apodo de otro jugador.', { field: 'username' });
      if (hasBlocked(userId, target.id)) throw errors.conflict('Has bloqueado a ese jugador. Si quieres ser su amigo, antes desbloquéalo.');
      const row = pairRow(userId, target.id);
      if (row?.status === 'accepted') throw errors.conflict('¡Ya sois amigos!');
      if (row && row.requestedBy === userId) throw errors.conflict('Ya le has enviado una solicitud. Ahora tiene que aceptarla.');
      // Si yo le pido amistad a quien había rechazado, ya no lo tengo silenciado.
      sql.forgetRejection.run(userId, target.id);
      if (row) return { ...becomeFriends(userId, target.id), event: 'accepted' };
      const muted = hasMuted(target.id, userId);
      if (!muted && target.onlinePermission === 'off') throw errors.conflict('Ese jugador no puede recibir solicitudes de amistad.');
      assertRoom(userId, `Ya tienes ${MAX_FRIENDS} amigos, que es el máximo.`);
      if (sql.countOutgoing.get(userId).n >= MAX_PENDING_REQUESTS) throw errors.conflict('Tienes muchas solicitudes sin contestar. Espera a que te respondan o cancela alguna.');
      const now = ctx.now();
      (muted ? sql.insertHidden : sql.insert).run(...pairOf(userId, target.id), userId, now);
      return { status: 'pending', user: { ...ctx.services.users.toPublic(target), requestedAt: toIso(now) }, event: muted ? null : 'request', createdAt: now };
    });
    const { event, createdAt, ...response } = result;
    if (event === 'request') notifyRequest(userId, response.user.id, createdAt);
    else if (event) notify(event, userId, response.user.id);
    return response;
  }

  /**
   * Solicitud pendiente que `fromId` envió a `toId`, o lanza not_found. Las silenciadas ('hidden') solo
   * existen para quien las envió (`includeHidden`, al cancelar); para el destinatario no existen.
   */
  function pendingFrom(fromId, toId, message, { includeHidden = false } = {}) {
    const row = pairRow(fromId, toId);
    const pending = row?.status === 'pending' || (includeHidden && row?.status === 'hidden');
    if (!pending || row.requestedBy !== fromId) throw errors.notFound(message);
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

  /**
   * Rechaza la solicitud que me envió `otherId` (se borra sin avisarle). Durante REJECT_MUTE_MS sus
   * nuevas solicitudes no me llegarán (él no lo nota), salvo que antes se la envíe yo.
   */
  function reject(userId, otherId) {
    ctx.tx(() => {
      pendingFrom(otherId, userId, 'No tienes ninguna solicitud de ese jugador.');
      sql.remove.run(...pairOf(userId, otherId));
      sql.setMute.run({ me: userId, other: otherId, kind: 'rejected', now: ctx.now() });
    });
    return { status: 'rejected' };
  }

  /** Cancela la solicitud que yo envié a `otherId`. Solo se avisa al otro si le llegó el aviso de esa solicitud. */
  function cancel(userId, otherId) {
    const row = ctx.tx(() => {
      const pending = pendingFrom(userId, otherId, 'No le has enviado ninguna solicitud a ese jugador.', { includeHidden: true });
      sql.remove.run(...pairOf(userId, otherId));
      return pending;
    });
    const notice = requestNotices.get(`${userId}>${otherId}`);
    if (row.status === 'pending' && notice?.createdAt === row.createdAt) {
      notice.createdAt = null; // un solo 'cancelled' por aviso 'request'
      notify('cancelled', userId, otherId);
    }
    return { status: 'cancelled' };
  }

  /**
   * Bloquea a `otherId`: deja de ser mi amigo, se borra cualquier solicitud entre los dos (sin avisar),
   * sus nuevas solicitudes no me llegan y no me encuentra en la búsqueda. Repetirlo no hace nada nuevo.
   */
  function block(userId, otherId) {
    ctx.tx(() => {
      if (otherId === userId) throw errors.validation('No puedes bloquearte a ti mismo.', { field: 'userId' });
      if (!ctx.services.users.getById(otherId)) throw errors.notFound('No encontramos a ese jugador.');
      muteAfterReport(userId, otherId);
      sql.remove.run(...pairOf(userId, otherId));
      sql.setMute.run({ me: userId, other: otherId, kind: 'blocked', now: ctx.now() });
    });
    return { status: 'blocked' };
  }

  /** Desbloquea a `otherId` (también olvida un rechazo reciente). */
  function unblock(userId, otherId) {
    if (!hasBlocked(userId, otherId)) throw errors.notFound('No tienes bloqueado a ese jugador.');
    sql.unblock.run(userId, otherId);
    return { status: 'unblocked' };
  }

  /** Jugadores que he bloqueado: perfil público + { blockedAt }, los más recientes primero. */
  function blockedList(userId) {
    return sql.blocked.all(userId)
      .map((row) => { const profile = publicOf(row.id); return profile && { ...profile, blockedAt: toIso(row.createdAt) }; })
      .filter(Boolean);
  }

  /** Deja de ser amigo de `otherId`. */
  function remove(userId, otherId) {
    ctx.tx(() => {
      if (pairRow(userId, otherId)?.status !== 'accepted') throw errors.notFound('Ese jugador no está en tu lista de amigos.');
      muteAfterReport(userId, otherId);
      sql.remove.run(...pairOf(userId, otherId));
    });
    notify('removed', userId, otherId);
    return { status: 'removed' };
  }

  const countIncoming = (userId) => sql.countIncoming.get({ me: userId }).n;

  ctx.registry.addMeNotice('friendRequests', (user) => countIncoming(user.id));

  return {
    list, search, request, accept, reject, cancel, remove, block, unblock, blockedList, hasMuted, relation, areFriends, friendIds, countFriends, countIncoming, isOnline,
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
