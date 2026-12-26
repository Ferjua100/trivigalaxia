// Presencia: quién está conectado y quién está jugando una partida online ahora mismo.
//   'offline'  sin ninguna conexión WebSocket abierta
//   'online'   conectado
//   'playing'  conectado y dentro de una partida online en marcha
// El módulo de tiempo real marca las partidas con setPlaying() y donePlaying(); la lista de amigos pregunta aquí
// (se registra como proveedor de presencia del servicio de amigos si existe) y cada cambio se avisa
// por WebSocket a los amigos conectados con { t: 'presence', userId, status }.

export const PRESENCE = Object.freeze({ offline: 'offline', online: 'online', playing: 'playing' });

/**
 * @param {{ db: import('better-sqlite3').Database, gateway: any, services: any, log: any }} ctx
 */
export default function createPresenceService(ctx) {
  const { db, gateway } = ctx;
  /** @type {Map<number, { mode: string, code: string }>} */
  const playing = new Map();
  const sql = {
    // La tabla `friends` es de la base (una fila por pareja, user_a < user_b).
    friendIds: db.prepare(`SELECT CASE WHEN user_a = @me THEN user_b ELSE user_a END AS id FROM friends
      WHERE status = 'accepted' AND (user_a = @me OR user_b = @me)`),
    areFriends: db.prepare("SELECT 1 FROM friends WHERE user_a = ? AND user_b = ? AND status = 'accepted'"),
  };

  /** ¿Tiene el jugador alguna conexión abierta? */
  const isOnline = (userId) => gateway.isUserOnline(userId);

  /** 'offline' | 'online' | 'playing' */
  function statusOf(userId) {
    if (!isOnline(userId)) return PRESENCE.offline;
    return playing.has(userId) ? PRESENCE.playing : PRESENCE.online;
  }

  /** ids de los amigos aceptados de un jugador. */
  const friendIds = (userId) => sql.friendIds.all({ me: userId }).map((row) => row.id);

  /** ¿Son amigos (solicitud aceptada)? */
  function areFriends(userId, otherId) {
    if (userId === otherId) return false;
    const [a, b] = userId < otherId ? [userId, otherId] : [otherId, userId];
    return Boolean(sql.areFriends.get(a, b));
  }

  /** Avisa del estado actual de `userId` a sus amigos conectados. */
  function notifyFriends(userId) {
    const msg = { t: 'presence', userId, status: statusOf(userId) };
    for (const friendId of friendIds(userId)) gateway.sendToUser(friendId, msg);
  }

  /**
   * Marca (o desmarca con null) que un jugador está en una partida online en marcha.
   * @param {number|null} userId  los invitados (null) se ignoran
   * @param {{ mode: string, code: string }|null} info
   */
  function setPlaying(userId, info) {
    if (userId === null || userId === undefined) return;
    const before = statusOf(userId);
    if (info) playing.set(userId, { mode: info.mode, code: info.code }); else playing.delete(userId);
    if (statusOf(userId) !== before) notifyFriends(userId);
  }

  /** Ha acabado o ha dejado la partida `code`. Si ya está jugando a otra cosa, sigue «jugando»: una sala vieja puede cerrarse mucho después. */
  function donePlaying(userId, code) {
    if (playing.get(userId)?.code === code) setPlaying(userId, null);
  }

  /** Estado de cada amigo: [{ id, status }] (para pintar la lista de amigos). */
  const friendsOf = (userId) => friendIds(userId).map((id) => ({ id, status: statusOf(id) }));

  gateway.onConnect((conn) => {
    // Solo la primera conexión cambia el estado (otra pestaña no es noticia).
    if (conn.userId !== null && gateway.connectionsOfUser(conn.userId).length === 1) notifyFriends(conn.userId);
  });
  gateway.onDisconnect((conn) => {
    if (conn.userId !== null && !isOnline(conn.userId)) notifyFriends(conn.userId);
  });

  return {
    statusOf, isOnline, setPlaying, donePlaying, friendsOf, friendIds, areFriends, notifyFriends,
    /** ids de los jugadores marcados como «jugando» (para estadísticas). */
    playingCount: () => playing.size,
    init() {
      // El servicio de amigos es de otra área: si existe, la lista de amigos usará esta presencia.
      ctx.services.friends?.setPresenceProvider?.((userId) => isOnline(userId));
    },
    PRESENCE,
  };
}
