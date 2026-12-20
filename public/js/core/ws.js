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
//
// Reloj: cualquier mensaje con un campo numérico de hora del servidor (por defecto `now`, `serverTime`
// o `ts`) actualiza el desfase. Si además el servidor responde a pings ({t:'ping', c} → {t:'pong', c, now})
// se corrige con la mitad del viaje de ida y vuelta (más preciso). Todo configurable en createSocket().

import { store } from './store.js';

const BACKOFF = [500, 1000, 2000, 4000, 8000, 15000];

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
  const handlers = new Map();   // tipo → Set<fn>
  const statusSubs = new Set();
  let queue = [];

  const urlNow = () => opt.url ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${opt.path}`;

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

  function open() {
    clearTimeout(retryTimer);
    if (!wantOpen) return;
    setStatus(everOpened || attempt > 0 ? 'reconnecting' : 'connecting');
    let s;
    try { s = new WebSocket(urlNow()); }
    catch { scheduleRetry(); return; }
    sock = s;
    s.onopen = () => {
      if (sock !== s) return;
      attempt = 0; everOpened = true;
      setStatus('open');
      startPing();
      flush();
    };
    s.onmessage = (ev) => { if (sock === s) onMessage(ev); };
    s.onerror = () => { /* onclose se encarga */ };
    s.onclose = (ev) => {
      if (sock !== s) return;
      sock = null; stopPing();
      // 4001/4003/4401: el servidor nos echa (sin sesión, expulsado...). No insistir.
      const fatal = [1008, 4001, 4002, 4003, 4401, 4403].includes(ev.code);
      if (!wantOpen || fatal) { wantOpen = false; setStatus('closed', { code: ev.code, reason: ev.reason }); return; }
      scheduleRetry({ code: ev.code, reason: ev.reason });
    };
  }

  function scheduleRetry(info) {
    setStatus('reconnecting', info);
    const base = BACKOFF[Math.min(attempt, BACKOFF.length - 1)];
    const delay = base * (0.75 + Math.random() * 0.5); // con algo de azar para no reconectar todos a la vez
    attempt++;
    retryTimer = setTimeout(open, delay);
  }

  function onVisible() {
    if (document.visibilityState === 'visible' && wantOpen && !sock) { attempt = 0; open(); }
  }
  function onOnline() { if (wantOpen && !sock) { attempt = 0; open(); } }

  const api = {
    get status() { return status; },
    get connected() { return status === 'open'; },
    /** Desfase estimado en ms: horaServidor − horaLocal. */
    get clockOffset() { return offset; },
    /** Latencia de ida y vuelta medida (ms) o null. */
    get rtt() { return bestRtt === Infinity ? null : bestRtt; },

    /** Abre (o reabre) la conexión. Idempotente. */
    connect() {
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
      clearTimeout(retryTimer); retryTimer = 0; stopPing();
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
      stopPing(); wantOpen = true; attempt = 0; open();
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

/** Socket compartido de la app contra /ws. Refleja su estado en store.ws. No conecta solo. */
export const ws = createSocket({ storeKey: 'ws' });
