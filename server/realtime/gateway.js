// Pasarela WebSocket (/ws): SOLO la infraestructura. Autentica, limita, reparte mensajes por tipo y
// ofrece utilidades de envío. La lógica (salas, emparejamiento, presencia, modo clase...) vive en
// otros módulos de server/realtime/*.js, que se cargan solos y se registran así:
//
//   export default function register(ctx) {
//     const { gateway } = ctx;
//     gateway.on('room_join', (conn, msg) => { ... conn.send({ t: 'room_state', ... }) });
//     gateway.onConnect((conn) => { ... });
//     gateway.onDisconnect((conn, { code }) => { ... });
//   }
//
// Protocolo base (el resto lo define el módulo de tiempo real en docs/API.md §WebSocket):
//   - Mensajes JSON { "t": "<tipo>", ... } en ambos sentidos.
//   - ?formats=N en la dirección: qué formatos nuevos sabe enseñar el cliente (shared/formats.js). 1 = unir, ordenar y escribir
//     (docs/FORMATOS.md §4); 2 = además, tocar el mapa (docs/MAPAS.md §9); 3 = además, poner el reloj y pagar (docs/HACER.md §11).
//   - ?sounds=1: sabe reproducir las preguntas con sonido y el jugador las quiere; ?sounds=0: sabe, pero no las quiere (docs/SONIDO.md §3).
//   - ?ajedrez=N: sabe enseñar el torneo de ajedrez (docs/TORNEO-AJEDREZ.md §11). Sin él, `client_outdated` al entrar en uno, y no recibe sus avisos.
//   - ?torneo=N: sabe enseñar el modo torneo. A estas se les pregunta cada 5 s, y a los 10 sin señales se avisa con onMute (docs/TORNEO.md §9).
//   - Al conectar el servidor envía { t: 'hello', user, guest, connId, serverTime }.
//   - { t: 'ping', c } → { t: 'pong', c, now: <ms del servidor> } (sincronización de reloj).
//   - ?canal=<nombre>: no es la conexión de la página sino otra aparte, con sus propios mensajes y su propio límite (channel(), más abajo).
//   - Errores: { t: 'error', code, message, re: '<tipo del mensaje que falló>', rid? }.
import { createHash, randomBytes } from 'node:crypto';
import { WebSocketServer } from 'ws';
import proxyaddr from 'proxy-addr'; // viene con express 4 (es lo que usa req.ip)
import { AppError, errors, toErrorResponse } from '../lib/errors.js';
import { isOriginAllowed, requestHost } from '../auth/middleware.js';
import { formatsLevel } from '../../shared/formats.js';
import { TIMINGS as TOURNAMENT_TIMINGS } from '../../shared/torneo/online.js';
import { knowsSounds, supportsSounds } from '../../shared/sounds.js';

export const WS_PATH = '/ws';
export const CLOSE_CODES = Object.freeze({
  GOING_AWAY: 1001,      // el servidor se apaga
  POLICY: 1008,          // demasiados mensajes
  REPLACED: 4001,        // demasiadas conexiones del mismo jugador: se cierra la más antigua
  KICKED: 4002,          // libre para los módulos (expulsado, sesión cerrada...)
});

const MAX_TYPE_LENGTH = 40;
const MAX_CONNECTIONS_PER_IDENTITY = 6;
const MAX_CONNECTIONS_PER_IP = 400;       // un colegio entero puede salir por la misma IP
const MESSAGE_RATE = { windowMs: 5_000, max: 60 };
const MAX_BUFFERED_BYTES = 1_000_000;     // cliente que no lee: se corta
const GUEST_TOKEN_REGEX = /^[a-f0-9]{32}$/;

/**
 * Igual que el ajuste 'trust proxy' de Express (express/lib/utils.js, compileTrust): la IP del cliente
 * se saca con el MISMO criterio en HTTP y en el WebSocket. Con TRUST_PROXY=1 cuenta el último salto de
 * X-Forwarded-For (el que añade el proxy), no el primero, que lo escribe el propio cliente.
 */
export function compileTrust(value) {
  if (typeof value === 'function') return value;
  if (value === true) return () => true;
  if (typeof value === 'number') return (addr, i) => i < value;
  return proxyaddr.compile(typeof value === 'string' ? value.split(',').map((part) => part.trim()) : value || []);
}

const guestIdOf = (token) => `g_${createHash('sha256').update(token).digest('hex').slice(0, 16)}`;

/**
 * @typedef {object} Connection
 * @property {string} id                 id único de la conexión
 * @property {number|null} userId        id del usuario, o null si es un invitado
 * @property {object|null} user          perfil público al conectar (services.users.toPublic); pide datos frescos con users.getById(conn.userId)
 * @property {{ id: string, token: string }|null} guest  identidad de invitado (modo clase) o null
 * @property {boolean} isGuest
 * @property {string|null} sessionHash   hash de la sesión con la que se abrió (null en invitados); si esa sesión se cierra, se corta con 4002 'session_closed'
 * @property {string} key                identidad estable para salas y reconexión: 'u<id>' o 'g_<hash>'
 * @property {string} ip
 * @property {number} formats            nivel de formatos nuevos que ha declarado el cliente (?formats=N, formatsLevel); 0 = ninguno
 * @property {boolean} sounds            quiere preguntas con sonido (?sounds=1)
 * @property {boolean} knowsSounds       sabe reproducirlas, las quiera o no (?sounds=1 o ?sounds=0)
 * @property {number} board              qué versión de «El Gran Viaje» sabe enseñar (?board=1); 0 = ninguna (docs/TABLERO-ONLINE.md §4.1)
 * @property {number} tables             qué versión de las mesas de «Clásicos» sabe enseñar (?mesas=1); 0 = ninguna (docs/CLASICOS.md §15)
 * @property {number} tournament         qué versión del modo torneo sabe enseñar (?torneo=1); 0 = ninguna (docs/TORNEO.md §9.2)
 * @property {number} chessTournament    qué versión del torneo de ajedrez sabe enseñar (?ajedrez=1); 0 = ninguna (docs/TORNEO-AJEDREZ.md §11)
 * @property {boolean} muted              lleva un rato sin dar señales (solo se mira con ?torneo=N); la conexión sigue abierta
 * @property {Record<string, any>} data  espacio libre para los módulos (sala actual, etc.)
 * @property {(msg: object) => boolean} send   envía un mensaje JSON; false si la conexión ya no está abierta
 * @property {(code?: number, reason?: string) => void} close
 * @property {boolean} open
 * @property {string|null} channel       canal por el que ha entrado (?canal=), o null si es la conexión de una página
 */

/**
 * @param {object} ctx contexto del servidor
 */
export function createGateway(ctx) {
  const { config, log } = ctx;
  const trustProxy = compileTrust(config.TRUST_PROXY);
  /** @type {Map<string, (conn: Connection, msg: object) => any>} */
  const handlers = new Map();
  /** @type {Map<string, Connection>} */
  const connections = new Map();
  /** @type {Map<string, Set<Connection>>} */
  const byKey = new Map();
  const perIp = new Map();
  const connectHooks = [];
  const disconnectHooks = [];
  const muteHooks = [];
  const unmuteHooks = [];
  /** @type {Map<string, { handlers: Map<string, object>, byUser: Map<number, Set<Connection>>, connectHooks: Function[], disconnectHooks: Function[], rate: object, perUser: number }>} */
  const channels = new Map();
  /** Cada cuánto se pregunta a las conexiones con ?torneo=N y cuánto silencio aguantan. */
  let pulse = { pingMs: TOURNAMENT_TIMINGS.pingMs, muteMs: TOURNAMENT_TIMINGS.muteMs };
  let pulseTimer = null;
  let pulsedAt = 0;
  let wss = null;
  let heartbeatTimer = null;
  let nextId = 1;
  let closing = false;

  // ───────── registro de manejadores ─────────

  /**
   * Registra el manejador de un tipo de mensaje del cliente. Un solo manejador por tipo.
   * `handler(conn, msg)` puede ser async. Si lanza un AppError se le envía al cliente como
   * { t: 'error', code, message, re: msg.t }; cualquier otro error se registra y se envía 'internal'.
   * @param {string} type
   * @param {(conn: Connection, msg: object) => any} handler
   * @param {{ guests?: boolean }} [opts] guests: true para aceptar también conexiones de invitado (por defecto solo usuarios con cuenta)
   */
  function on(type, handler, { guests = false } = {}) {
    if (typeof type !== 'string' || !type || type.length > MAX_TYPE_LENGTH || typeof handler !== 'function') throw new TypeError('gateway.on(type, handler)');
    if (handlers.has(type)) throw new Error(`El tipo de mensaje «${type}» ya tiene manejador`);
    handlers.set(type, { handler, guests });
  }

  /** `fn(conn)` se llama cuando una conexión queda lista (después de enviar 'hello'). */
  const onConnect = (fn) => { connectHooks.push(fn); };
  /** `fn(conn, { code, reason })` se llama cuando una conexión se cierra por cualquier motivo. */
  const onDisconnect = (fn) => { disconnectHooks.push(fn); };

  /** `fn(conn)`: lleva 10 s sin contestar (tableta apagada, wifi perdido). Sigue abierta: si vuelve a dar señales se llama a los de onUnmute. */
  const onMute = (fn) => { muteHooks.push(fn); };
  const onUnmute = (fn) => { unmuteHooks.push(fn); };

  /**
   * Otra puerta de la misma pasarela, para lo que no cabe en el límite de mensajes de una página (docs/ROYALE-EN-LINEA.md §2): `/ws?canal=<name>`.
   * Solo entran cuentas. Sus conexiones NO son de la página: no salen en connections() ni en connectionsOfUser(), no cuentan para estar conectado, no
   * pasan por onConnect() y solo entienden los mensajes del canal. Sí se cortan al cerrar la sesión y al apagar el servidor.
   * @param {string} name
   * @param {{ rate: { windowMs: number, max: number }, perUser?: number }} opts perUser: cuántas a la vez de la misma cuenta (al pasarse, 4001 a la más antigua)
   */
  function channel(name, { rate, perUser = 1 }) {
    if (channels.has(name)) throw new Error(`El canal «${name}» ya existe`);
    const own = { name, rate, perUser, handlers: new Map([['ping', handlers.get('ping')]]), byUser: new Map(), connectHooks: [], disconnectHooks: [] };
    channels.set(name, own);
    return {
      on(type, handler) {
        if (own.handlers.has(type)) throw new Error(`El tipo de mensaje «${type}» ya tiene manejador en «${name}»`);
        own.handlers.set(type, { handler, guests: false });
      },
      onConnect: (fn) => { own.connectHooks.push(fn); },
      onDisconnect: (fn) => { own.disconnectHooks.push(fn); },
      connectionsOfUser: (userId) => [...(own.byUser.get(userId) ?? [])],
      size: () => [...own.byUser.values()].reduce((n, set) => n + set.size, 0),
    };
  }

  // ───────── envío ─────────

  function rawSend(conn, text) {
    const { ws } = conn;
    if (ws.readyState !== ws.OPEN) return false;
    if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      ws.terminate();
      return false;
    }
    ws.send(text);
    return true;
  }

  /** Envía un mensaje a una conexión. */
  const send = (conn, msg) => rawSend(conn, JSON.stringify(msg));

  /** Envía el mismo mensaje a varias conexiones (serializa una sola vez). Devuelve cuántas lo recibieron. */
  function broadcast(conns, msg) {
    const text = JSON.stringify(msg);
    let sent = 0;
    for (const conn of conns) if (rawSend(conn, text)) sent++;
    return sent;
  }

  /** Conexiones abiertas de una identidad ('u<id>' o 'g_<hash>'). */
  const connectionsOfKey = (key) => [...(byKey.get(key) ?? [])];
  /** Conexiones abiertas de un usuario con cuenta. */
  const connectionsOfUser = (userId) => connectionsOfKey(`u${userId}`);
  /** Envía un mensaje a todas las conexiones de un usuario. Devuelve cuántas (0 = no está conectado). */
  const sendToUser = (userId, msg) => broadcast(connectionsOfUser(userId), msg);
  /** ¿Tiene el usuario alguna conexión abierta? */
  const isUserOnline = (userId) => (byKey.get(`u${userId}`)?.size ?? 0) > 0;
  /** ids de los usuarios con cuenta conectados ahora mismo. */
  const onlineUserIds = () => [...byKey.keys()].filter((key) => key.startsWith('u')).map((key) => Number(key.slice(1)));

  // ───────── entrada ─────────

  function sendError(conn, err, msg) {
    const { body } = toErrorResponse(err);
    const out = { t: 'error', code: body.error.code, message: body.error.message, re: typeof msg?.t === 'string' ? msg.t.slice(0, MAX_TYPE_LENGTH) : null };
    if (body.error.details !== undefined) out.details = body.error.details;
    if (msg && (typeof msg.rid === 'string' || typeof msg.rid === 'number')) out.rid = msg.rid;
    send(conn, out);
    if (!(err instanceof AppError)) log.error(`ws: error en el manejador de «${msg?.t}»:`, err);
  }

  function parseMessage(data, isBinary) {
    if (isBinary) throw errors.validation('Mensaje no válido.');
    let msg;
    try {
      msg = JSON.parse(data.toString('utf8'));
    } catch {
      throw errors.validation('Mensaje no válido.');
    }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.t !== 'string' || !msg.t || msg.t.length > MAX_TYPE_LENGTH) {
      throw errors.validation('Mensaje no válido.');
    }
    return msg;
  }

  function handleMessage(conn, data, isBinary) {
    const own = channels.get(conn.channel), limit = own?.rate ?? MESSAGE_RATE;
    const rate = ctx.limiter.hit('ws-msg', conn.id, limit);
    if (!rate.allowed) {
      // Un cliente que insiste muy por encima del límite se desconecta.
      if (++conn.overLimit > limit.max) return conn.close(CLOSE_CODES.POLICY, 'rate_limited');
      return sendError(conn, errors.rateLimited(), null);
    }
    let msg = null;
    try {
      msg = parseMessage(data, isBinary);
      const entry = (own?.handlers ?? handlers).get(msg.t);
      if (!entry) throw new AppError('unknown_type', 'El servidor no entiende ese mensaje.', 400);
      if (conn.isGuest && !entry.guests) throw errors.unauthorized();
      const result = entry.handler(conn, msg);
      if (result && typeof result.then === 'function') result.catch((err) => sendError(conn, err, msg));
    } catch (err) {
      sendError(conn, err, msg);
    }
    return undefined;
  }

  // ───────── ciclo de vida ─────────

  function runHooks(hooks, ...args) {
    for (const hook of hooks) {
      try {
        const result = hook(...args);
        if (result && typeof result.catch === 'function') result.catch((err) => log.error('ws: fallo en un hook:', err));
      } catch (err) {
        log.error('ws: fallo en un hook:', err);
      }
    }
  }

  function register(ws, identity, ip, capabilities, own = null) {
    /** @type {Connection} */
    const conn = {
      id: `c${nextId++}_${randomBytes(4).toString('hex')}`,
      ws,
      userId: identity.user?.id ?? null,
      user: identity.user ?? null,
      guest: identity.guest ?? null,
      isGuest: !identity.user,
      sessionHash: identity.sessionHash ?? null, // sesión con la que se abrió (null en invitados)
      key: identity.user ? `u${identity.user.id}` : identity.guest.id,
      ip,
      channel: own?.name ?? null,
      ...capabilities, // formats, sounds, knowsSounds, board, tables, tournament, chessTournament
      data: {},
      alive: true,
      muted: false,
      heardAt: performance.now(),
      askedAt: 0,
      overLimit: 0,
      connectedAt: ctx.now(),
      send: (msg) => send(conn, msg),
      close: (code = 1000, reason = '') => { try { ws.close(code, reason); } catch { ws.terminate(); } },
      get open() { return ws.readyState === ws.OPEN; },
    };
    connections.set(conn.id, conn);
    const group = own ? own.byUser : byKey, groupKey = own ? conn.userId : conn.key, most = own?.perUser ?? MAX_CONNECTIONS_PER_IDENTITY;
    if (!group.has(groupKey)) group.set(groupKey, new Set());
    const siblings = group.get(groupKey);
    siblings.add(conn);
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    if (siblings.size > most) [...siblings][0].close(CLOSE_CODES.REPLACED, 'replaced');

    ws.on('pong', () => { conn.alive = true; heard(conn); });
    ws.on('message', (data, isBinary) => { heard(conn); handleMessage(conn, data, isBinary); });
    ws.on('error', (err) => log.debug('ws: error de socket:', err.message));
    ws.on('close', (code, reason) => {
      connections.delete(conn.id);
      siblings.delete(conn);
      if (!siblings.size && group.get(groupKey) === siblings) group.delete(groupKey);
      const left = (perIp.get(ip) ?? 1) - 1;
      if (left > 0) perIp.set(ip, left); else perIp.delete(ip);
      ctx.limiter.reset('ws-msg', conn.id);
      runHooks(own?.disconnectHooks ?? disconnectHooks, conn, { code, reason: reason?.toString() ?? '' });
    });

    conn.send({ t: 'hello', user: conn.user, guest: conn.guest, connId: conn.id, serverTime: ctx.now() });
    runHooks(own?.connectHooks ?? connectHooks, conn);
    return conn;
  }

  /** Ha dado señales: si se la daba por ausente, ha vuelto. */
  function heard(conn) {
    conn.heardAt = performance.now();
    if (!conn.muted) return;
    conn.muted = false;
    runHooks(unmuteHooks, conn);
  }

  /** Pregunta a las conexiones del modo torneo y da por ausentes a las que no contestan. Las demás siguen con el latido de siempre. */
  function takePulse() {
    const now = performance.now();
    // Si el que se ha quedado parado es el servidor, no han tenido ocasión de contestar: se vuelve a empezar a contar.
    const stalled = now - pulsedAt > pulse.pingMs;
    pulsedAt = now;
    for (const conn of connections.values()) {
      if (!conn.tournament || !conn.open) continue;
      if (stalled) conn.heardAt = Math.max(conn.heardAt, now - pulse.pingMs);
      if (!conn.muted && now - conn.heardAt >= pulse.muteMs) {
        conn.muted = true;
        runHooks(muteHooks, conn);
      }
      if (now - conn.askedAt < pulse.pingMs) continue;
      conn.askedAt = now;
      try { conn.ws.ping(); } catch { conn.ws.terminate(); }
    }
  }
  /** Mira cinco veces por cada pregunta, para que el silencio se note a su hora. Los tests lo aceleran. */
  function setPulse(patch) {
    pulse = { ...pulse, ...patch };
    clearInterval(pulseTimer);
    pulsedAt = performance.now();
    pulseTimer = setInterval(takePulse, Math.max(5, Math.round(pulse.pingMs / 5)));
    pulseTimer.unref();
  }

  /** Decide quién es el que conecta: usuario por cookie, invitado por ?guest=, o nadie (null). */
  function identify(req, url) {
    const token = ctx.auth.sessions.tokenFromCookieHeader(req.headers.cookie);
    const session = token ? ctx.auth.sessions.resolve(token) : null;
    const user = session ? ctx.services.users.getById(session.userId) : null;
    const guestParam = url.searchParams.get('guest');
    // ?guest= fuerza identidad de invitado aunque haya sesión (un alumno en el ordenador de otro).
    if (guestParam !== null) {
      const guestToken = GUEST_TOKEN_REGEX.test(guestParam) ? guestParam : randomBytes(16).toString('hex');
      return { guest: { id: guestIdOf(guestToken), token: guestToken } };
    }
    return user ? { user: ctx.services.users.toPublic(user), sessionHash: session.tokenHash } : null;
  }

  // Salir, cambiar la contraseña o recuperar la cuenta también corta los WebSockets abiertos con
  // esas sesiones: sin esto, una pestaña olvidada seguiría jugando online con la sesión ya cerrada.
  ctx.auth.sessions.onRevoke(({ tokenHash, userId, exceptTokenHash }) => {
    for (const conn of connections.values()) {
      if (conn.sessionHash === null) continue;
      const revoked = tokenHash ? conn.sessionHash === tokenHash : conn.userId === userId && conn.sessionHash !== exceptTokenHash;
      if (revoked) conn.close(CLOSE_CODES.KICKED, 'session_closed');
    }
  });

  function clientIp(req) {
    try {
      return proxyaddr(req, trustProxy) || 'unknown';
    } catch {
      return req.socket.remoteAddress || 'unknown';
    }
  }

  function reject(socket, status, text) {
    socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.destroy();
  }

  const versionOf = (value) => (/^[1-9]\d{0,3}$/.test(value ?? '') ? Number(value) : 0);
  /** Lo que el cliente dice que sabe enseñar. */
  const capabilitiesOf = (query) => ({ formats: formatsLevel(query.get('formats')), sounds: supportsSounds(query.get('sounds')), knowsSounds: knowsSounds(query.get('sounds')), board: versionOf(query.get('board')), tables: versionOf(query.get('mesas')), tournament: versionOf(query.get('torneo')), chessTournament: versionOf(query.get('ajedrez')) });

  function handleUpgrade(req, socket, head) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return reject(socket, 400, 'Bad Request');
    }
    if (url.pathname !== WS_PATH) return reject(socket, 404, 'Not Found');
    if (closing) return reject(socket, 503, 'Service Unavailable');
    if (!isOriginAllowed(req.headers.origin, requestHost(req, config), config)) return reject(socket, 403, 'Forbidden');
    const ip = clientIp(req);
    if ((perIp.get(ip) ?? 0) >= MAX_CONNECTIONS_PER_IP) return reject(socket, 429, 'Too Many Requests');
    let identity;
    try {
      identity = identify(req, url);
    } catch (err) {
      log.error('ws: fallo al autenticar:', err);
      return reject(socket, 500, 'Internal Server Error');
    }
    const name = url.searchParams.get('canal'), own = name === null ? null : channels.get(name);
    if (own === undefined) return reject(socket, 404, 'Not Found');
    if (!identity || (own && !identity.user)) return reject(socket, 401, 'Unauthorized');
    return wss.handleUpgrade(req, socket, head, (ws) => register(ws, identity, ip, capabilitiesOf(url.searchParams), own));
  }

  /**
   * ¿Se ha cerrado la sesión con la que se abrió la conexión? onRevoke solo avisa de lo que se cierra
   * DENTRO del servidor; tools/reset-password.mjs borra las sesiones desde otro proceso.
   * `checked` evita mirar la misma sesión varias veces en un latido.
   */
  function sessionGone(conn, checked) {
    if (conn.sessionHash === null) return false;
    if (!checked.has(conn.sessionHash)) {
      let alive = true;
      try {
        alive = ctx.auth.sessions.exists(conn.sessionHash);
      } catch (err) {
        log.error('ws: no se ha podido comprobar una sesión:', err);
      }
      checked.set(conn.sessionHash, alive);
    }
    return !checked.get(conn.sessionHash);
  }

  function heartbeat() {
    const checked = new Map();
    for (const conn of connections.values()) {
      if (!conn.alive) {
        conn.ws.terminate();
        continue;
      }
      if (sessionGone(conn, checked)) {
        conn.close(CLOSE_CODES.KICKED, 'session_closed');
        continue;
      }
      conn.alive = false;
      try { conn.ws.ping(); } catch { conn.ws.terminate(); }
    }
  }

  /**
   * Engancha la pasarela a un servidor HTTP (lo hace server/index.js). Devuelve el WebSocketServer.
   * @param {import('node:http').Server} server
   */
  function attach(server) {
    if (wss) throw new Error('La pasarela ya está enganchada');
    wss = new WebSocketServer({ noServer: true, maxPayload: config.WS_MAX_PAYLOAD, perMessageDeflate: false });
    server.on('upgrade', handleUpgrade);
    heartbeatTimer = setInterval(heartbeat, config.WS_HEARTBEAT_MS);
    heartbeatTimer.unref();
    setPulse({});
    return wss;
  }

  /** El servidor se apaga: no entra nadie más; los que están siguen conectados hasta close(). */
  const stopAccepting = () => { closing = true; };

  /** Cierra todas las conexiones y para el latido (lo llama el cierre ordenado del servidor). */
  async function close() {
    stopAccepting();
    clearInterval(heartbeatTimer);
    clearInterval(pulseTimer);
    if (!wss) return;
    for (const conn of connections.values()) conn.close(CLOSE_CODES.GOING_AWAY, 'server_closing');
    // Margen breve para el cierre limpio; lo que quede se corta.
    const deadline = Date.now() + 500;
    while (connections.size && Date.now() < deadline) await new Promise((resolve) => { setTimeout(resolve, 10); });
    for (const conn of connections.values()) conn.ws.terminate();
    await new Promise((resolve) => { wss.close(() => resolve()); });
    wss = null;
  }

  // Sincronización de reloj: el cliente manda su marca `c` y recibe la hora del servidor en `now`.
  on('ping', (conn, msg) => conn.send({ t: 'pong', c: typeof msg.c === 'number' ? msg.c : null, now: ctx.now() }), { guests: true });

  return {
    on, channel, onConnect, onDisconnect, onMute, onUnmute, setPulse, send, broadcast, sendToUser, connectionsOfUser, connectionsOfKey, isUserOnline, onlineUserIds,
    attach, stopAccepting, close,
    /** Conexión por id (o null). */
    getConnection: (id) => connections.get(id) ?? null,
    /** Todas las conexiones abiertas de las páginas (las de un canal, no). */
    connections: () => [...connections.values()].filter((conn) => conn.channel === null),
    /** ¿Hay manejador para ese tipo? */
    hasHandler: (type) => handlers.has(type),
    stats: () => ({ connections: connections.size, identities: byKey.size, users: onlineUserIds().length }),
    CLOSE_CODES,
  };
}
