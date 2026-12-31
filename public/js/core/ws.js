// TriviGalaxia — cliente WebSocket genérico (agnóstico del protocolo del juego).
// Mensajes JSON { t: '<tipo>', ...datos }. Reconexión con espera creciente, cola de
// salida mientras reconecta, estados, sincronización de reloj y cierre limpio.
//
//   import { ws } from '/js/core/ws.js';            // socket compartido contra /ws
//   ws.connect();
//   const off = ws.on('room', (msg) => pintar(msg));          // msg = objeto completo (incluye t)
//   ws.on('*', (msg) => ...);                                 // todos los mensajes
//   ws.send('answer', { i: 2 });                              // envía { t: 'answer', i: 2 }
//   ws.onStatus((estado, anterior) => ...);   // 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'
//   ws.serverNow();                           // hora del servidor estimada (ms)
//   ws.toLocal(serverMs);                     // convierte una marca de tiempo del servidor a reloj local
//   ws.close();                               // cierre limpio (no reconecta)
//   ws.connectAsGuest();                      // invitado (modo clase sin cuenta): /ws?guest=1 y recuerda el token para reconectar
//   ws.restarting                             // true mientras el servidor se reinicia (avisó, o cerró con 1001) y aún no hemos vuelto
//   ws.hurry = () => hayPartida();            // si devuelve true, reconecta deprisa (como mucho 2 s entre intentos)
//   ws.hello                                  // último saludo del servidor: { user, guest, connId, serverTime } o null
//
// Reloj: cualquier mensaje con un campo numérico de hora del servidor (por defecto `now`, `serverTime`
// o `ts`) actualiza el desfase. Si además el servidor responde a pings ({t:'ping', c} → {t:'pong', c, now})
// se corrige con la mitad del viaje de ida y vuelta (más preciso). Todo configurable en createSocket().

import { FORMATS_VERSION } from '/shared/formats.js';
import { BOARD_CLIENT } from '/shared/tablero/version.js';
import { TABLES_CLIENT } from '/shared/clasicos/version.js';
import { TOURNAMENT_CLIENT } from '/shared/torneo/version.js';
import { CHESS_TOURNAMENT_CLIENT } from '/shared/clasicos/ajedrez/version.js';
import { store } from './store.js';
import { soundsWanted } from './settings.js';

const BACKOFF = [500, 1000, 2000, 4000, 8000, 15000];
// Con una partida a medias (`hurry`) no se deja a nadie mirando: reintentos seguidos, y ninguno se queda colgado
const HURRY = { gapMs: 2000, openMs: 8000, forMs: 15 * 60000 };

export function createSocket(options = {}) {
  const opt = {
    url: null,                    // por defecto ws(s)://<host>/ws
    path: '/ws',
    typeKey: 't',
    timeKeys: ['now', 'serverTime', 'ts'],
    pingType: 'ping',             // null = sin pings de aplicación
    pongType: 'pong',
    pingIntervalMs: 20000,
    queueMax: 50,
    queueMaxAgeMs: 15000,         // lo que lleve más en la cola se descarta al reconectar
    storeKey: null,               // clave del store donde reflejar el estado
    query: null,                  // parámetros de la URL: objeto o función que lo devuelve (se evalúa en cada intento)
    restartType: null,            // mensaje con el que el servidor avisa de que se reinicia
    onRetry: null,                // (intentosSeguidos, info) cada vez que se programa un reintento
    ...options,
  };
  let sock = null;
  let status = 'idle';
  let wantOpen = false;
  let attempt = 0;
  let retryTimer = 0;
  let pingTimer = 0;
  let offset = 0;               // serverNow ≈ Date.now() + offset
  let bestRtt = Infinity;
  let everOpened = false;
  let restarting = false;
  let lostAt = 0;               // desde cuándo no hay conexión
  let openTimer = 0;
  const handlers = new Map();   // tipo → Set<fn>
  const statusSubs = new Set();
  let queue = [];

  const urlNow = () => {
    let url = opt.url ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${opt.path}`;
    const q = typeof opt.query === 'function' ? opt.query() : opt.query;
    if (q && typeof q === 'object') {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== false) qs.set(k, v === true ? '1' : String(v));
      const str = qs.toString();
      if (str) url += (url.includes('?') ? '&' : '?') + str;
    }
    return url;
  };

  function setStatus(s, info) {
    if (status === s) return;
    const prev = status;
    status = s;
    if (opt.storeKey) store.set(opt.storeKey, s);
    for (const fn of [...statusSubs]) { try { fn(s, prev, info); } catch (e) { console.error('[ws]', e); } }
  }

  function dispatch(type, msg) {
    for (const fn of [...(handlers.get(type) ?? [])]) { try { fn(msg); } catch (e) { console.error('[ws] manejador', type, e); } }
    for (const fn of [...(handlers.get('*') ?? [])]) { try { fn(msg); } catch (e) { console.error('[ws] manejador *', e); } }
  }

  function onMessage(ev) {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const type = msg[opt.typeKey];
    const local = Date.now();
    if (opt.pongType && type === opt.pongType) {
      const sent = Number(msg.c);
      const srv = opt.timeKeys.map((k) => msg[k]).find((v) => typeof v === 'number');
      if (Number.isFinite(sent) && typeof srv === 'number') {
        const rtt = Math.max(0, local - sent);
        if (rtt <= bestRtt * 1.5 || bestRtt === Infinity) { // nos quedamos con las muestras de menor latencia
          bestRtt = Math.min(bestRtt, rtt);
          offset = srv + rtt / 2 - local;
        }
      }
    } else if (bestRtt === Infinity) {
      const srv = opt.timeKeys.map((k) => msg[k]).find((v) => typeof v === 'number' && v > 1e12);
      if (typeof srv === 'number') offset = srv - local; // aproximación sin RTT hasta que haya pongs
    }
    if (opt.restartType && type === opt.restartType) restarting = true;
    if (typeof type === 'string') dispatch(type, msg);
  }

  function flush() {
    const now = Date.now();
    const pending = queue; queue = [];
    for (const item of pending) {
      if (now - item.at > opt.queueMaxAgeMs) continue;
      try { sock.send(item.data); } catch { queue.push(item); }
    }
  }

  function startPing() {
    stopPing();
    if (!opt.pingType || !opt.pingIntervalMs) return;
    const ping = () => { if (sock?.readyState === 1) { try { sock.send(JSON.stringify({ [opt.typeKey]: opt.pingType, c: Date.now() })); } catch { /* */ } } };
    ping();
    setTimeout(ping, 1200); // dos muestras rápidas al conectar para afinar el reloj
    pingTimer = setInterval(ping, opt.pingIntervalMs);
  }
  function stopPing() { clearInterval(pingTimer); pingTimer = 0; }

  const hurried = () => !!api.hurry?.() && (!lostAt || Date.now() - lostAt < HURRY.forMs);

  function open() {
    clearTimeout(retryTimer); clearTimeout(openTimer);
    if (!wantOpen) return;
    setStatus(everOpened || attempt > 0 ? 'reconnecting' : 'connecting');
    let s;
    try { s = new WebSocket(urlNow()); }
    catch { scheduleRetry(); return; }
    sock = s;
    if (hurried()) {
      openTimer = setTimeout(() => {      // ni abre ni falla (pasa mientras el servidor arranca): se deja y se prueba otra vez
        if (sock !== s || s.readyState !== 0) return;
        s.onclose = s.onmessage = s.onopen = s.onerror = null; sock = null;
        try { s.close(); } catch { /* */ }
        scheduleRetry();
      }, HURRY.openMs);
    }
    s.onopen = () => {
      if (sock !== s) return;
      clearTimeout(openTimer);
      const restarted = restarting;
      attempt = 0; everOpened = true; restarting = false; lostAt = 0;
      if (restarted) bestRtt = Infinity;  // es otro servidor: su reloj se mide de nuevo
      setStatus('open', { restarted });
      startPing();
      flush();
    };
    s.onmessage = (ev) => { if (sock === s) onMessage(ev); };
    s.onerror = () => { /* onclose se encarga */ };
    s.onclose = (ev) => {
      if (sock !== s) return;
      sock = null; stopPing(); clearTimeout(openTimer);
      if (ev.code === 1001) restarting = true;
      // 4001/4003/4401: el servidor nos echa (sin sesión, expulsado...). No insistir.
      const fatal = [1008, 4001, 4002, 4003, 4401, 4403].includes(ev.code);
      if (!wantOpen || fatal) { wantOpen = restarting = false; setStatus('closed', { code: ev.code, reason: ev.reason }); return; }
      scheduleRetry({ code: ev.code, reason: ev.reason });
    };
  }

  function scheduleRetry(info) {
    lostAt ||= Date.now();
    setStatus('reconnecting', info);
    const base = Math.min(BACKOFF[Math.min(attempt, BACKOFF.length - 1)], hurried() ? HURRY.gapMs : Infinity);
    const delay = base * (0.75 + Math.random() * 0.5); // con algo de azar para no reconectar todos a la vez
    attempt++;
    try { opt.onRetry?.(attempt, info); } catch (e) { console.error('[ws]', e); }
    retryTimer = setTimeout(open, delay);
  }

  function onVisible() {
    if (document.visibilityState === 'visible' && wantOpen && !sock) { attempt = 0; open(); }
  }
  function onOnline() { if (wantOpen && !sock) { attempt = 0; open(); } }

  const api = {
    get status() { return status; },
    get connected() { return status === 'open'; },
    /** El servidor se está reiniciando (una actualización del juego) y todavía no hemos vuelto a conectar. */
    get restarting() { return restarting; },
    /** Función que dice si hay prisa por volver (una partida a medias). La pone online/room-client.js. */
    hurry: null,
    /** Desfase estimado en ms: horaServidor − horaLocal. */
    get clockOffset() { return offset; },
    /** Latencia de ida y vuelta medida (ms) o null. */
    get rtt() { return bestRtt === Infinity ? null : bestRtt; },

    /**
     * Abre (o reabre) la conexión. Idempotente. Con `{ query }` (objeto o función) cambia los parámetros
     * de la URL (p. ej. { guest: 1 }); si ya había conexión con otros parámetros, reconecta con los nuevos.
     */
    connect(o = {}) {
      if (o.query !== undefined && o.query !== opt.query) {
        opt.query = o.query;
        if (wantOpen && (sock || retryTimer)) { api.reconnect(); return api; }
      }
      if (wantOpen && (sock || retryTimer)) return api;
      wantOpen = true; attempt = 0;
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('online', onOnline);
      open();
      return api;
    },
    /** Cierre limpio: no reconecta y vacía la cola. */
    close(code = 1000, reason = 'bye') {
      wantOpen = false;
      clearTimeout(retryTimer); clearTimeout(openTimer); retryTimer = 0; stopPing();
      restarting = false; lostAt = 0;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      queue = [];
      const s = sock; sock = null;
      if (s) { s.onclose = s.onmessage = s.onopen = s.onerror = null; try { s.close(code, reason); } catch { /* */ } }
      everOpened = false; bestRtt = Infinity;
      setStatus('closed', { code, reason });
    },
    /** Fuerza una reconexión inmediata (p. ej. tras iniciar sesión, para que el WS lleve la cookie nueva). */
    reconnect() {
      const s = sock; sock = null;
      if (s) { s.onclose = s.onmessage = s.onopen = s.onerror = null; try { s.close(1000, 'reconnect'); } catch { /* */ } }
      clearTimeout(retryTimer); retryTimer = 0;
      stopPing(); wantOpen = true; attempt = 0;
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('online', onOnline);
      open();
    },
    /**
     * Envía { t: type, ...data }. Si no hay conexión se encola (salvo { queue: false })
     * y sale al reconectar. Devuelve true si salió ya.
     */
    send(type, data = {}, { queue: doQueue = true } = {}) {
      const payload = JSON.stringify({ [opt.typeKey]: type, ...data });
      if (sock?.readyState === 1) {
        try { sock.send(payload); return true; } catch { /* cae a la cola */ }
      }
      if (doQueue) {
        queue.push({ data: payload, at: Date.now() });
        if (queue.length > opt.queueMax) queue.shift();
      }
      return false;
    },
    /** Escucha un tipo de mensaje ('*' = todos). Devuelve cancelación. */
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
      return () => handlers.get(type)?.delete(fn);
    },
    /** Escucha una sola vez; con timeout opcional devuelve promesa: await ws.once('joined', 5000) */
    once(type, timeoutMs) {
      return new Promise((resolve, reject) => {
        let timer = 0;
        const off = api.on(type, (msg) => { off(); clearTimeout(timer); resolve(msg); });
        if (timeoutMs) timer = setTimeout(() => { off(); reject(new Error('timeout')); }, timeoutMs);
      });
    },
    off(type, fn) { handlers.get(type)?.delete(fn); },
    /** fn(estado, anterior, info). Devuelve cancelación. */
    onStatus(fn, { immediate = false } = {}) {
      statusSubs.add(fn);
      if (immediate) fn(status, status);
      return () => statusSubs.delete(fn);
    },
    /** Hora actual del servidor estimada (ms epoch). */
    serverNow() { return Date.now() + offset; },
    /** Marca de tiempo del servidor → reloj local (para comparar con Date.now()). */
    toLocal(serverMs) { return serverMs - offset; },
    /** Milisegundos que faltan para una hora límite del servidor. */
    msUntil(serverDeadlineMs) { return serverDeadlineMs - (Date.now() + offset); },
    /** Fija el desfase a mano si el protocolo lo calcula de otro modo. */
    setClockOffset(ms) { offset = Number(ms) || 0; },
  };
  return api;
}

const GUEST_KEY = 'tg:ws:guest';
const guestToken = () => { try { return sessionStorage.getItem(GUEST_KEY); } catch { return null; } };

// Este cliente sabe enseñar unir, ordenar y escribir, poner sonidos y jugar a «El Gran Viaje» (`board`), al torneo (`torneo`) y al torneo de ajedrez (`ajedrez`): se dice en cada conexión (API.md §20.1). Es una función
// porque el jugador puede encender o apagar las preguntas con sonido: lo último que se dijo queda en ws.saidSounds.
const userQuery = () => ({ formats: FORMATS_VERSION, sounds: (ws.saidSounds = soundsWanted()), board: BOARD_CLIENT, mesas: TABLES_CLIENT, torneo: TOURNAMENT_CLIENT, ajedrez: CHESS_TOURNAMENT_CLIENT });
/** Socket compartido de la app contra /ws. Refleja su estado en store.ws. No conecta solo. */
export const ws = createSocket({ storeKey: 'ws', query: userQuery, restartType: 'server_restarting' });

// Identidad: el servidor saluda con { t: 'hello', user, guest: { id, token } | null, connId, serverTime }.
// Guardamos el último saludo en ws.hello y el token de invitado en sessionStorage para reconectar como el mismo
// (el servidor deriva la identidad del propio token, así que nunca caduca).
ws.hello = null;
ws.on('hello', (msg) => {
  ws.hello = msg;
  if (msg.guest?.token) { try { sessionStorage.setItem(GUEST_KEY, msg.guest.token); } catch { /* modo privado */ } }
});
/** Conecta como INVITADO (modo clase sin cuenta): /ws?guest=1, o /ws?guest=<token> para recuperar la misma identidad. */
ws.connectAsGuest = () => ws.connect({ query: guestQuery });
/** Conecta como JUGADOR con sesión (cookie). Úsalo en lugar de connect() si antes pudo haberse conectado como invitado. */
ws.connectAsUser = () => ws.connect({ query: userQuery });
function guestQuery() { return { ...userQuery(), guest: guestToken() || '1' }; }
