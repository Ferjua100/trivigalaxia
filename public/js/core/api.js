// TriviGalaxia — cliente de la API REST (/api). JSON, cookies same-origin, timeout,
// errores uniformes (SPEC §7) y avisos globales.
//
//   import { api, ApiError } from '/js/core/api.js';
//   const me = await api.get('/me');
//   const r = await api.post('/shop/buy', { kind: 'pack', id: 'animales' });
//   try { ... } catch (e) { if (e instanceof ApiError && e.code === 'not_enough_coins') ... ; toast(e.message) }
//
// Eventos en window:
//   'tg:unauthorized'  → una petición devolvió 401 con code 'unauthorized' (la app vuelve a la portada)
//   'tg:offline' / 'tg:online' → se perdió / recuperó la conexión (store.online también cambia)
//   'tg:rate-limited'  → 429 (detail: { retryAfter })

import { store } from './store.js';

const BASE = '/api';
const DEFAULT_TIMEOUT = 12000;
const RETRIES_GET = 2;

const MESSAGES = {
  network: 'No hay conexión. Comprueba el wifi y vuelve a intentarlo.',
  timeout: 'El servidor tarda mucho en contestar. Inténtalo otra vez.',
  unauthorized: 'Tu sesión ha terminado. Vuelve a entrar.',
  forbidden: 'No tienes permiso para hacer eso.',
  not_found: 'No hemos encontrado lo que buscabas.',
  validation: 'Hay algo que no está bien escrito. Revísalo.',
  rate_limited: '¡Vas muy rápido! Espera un momentito.',
  payload_too_large: 'Eso es demasiado grande para enviarlo.',
  conflict: 'Eso ya no se puede hacer. Actualiza y prueba otra vez.',
  server: 'Algo ha fallado en la nave nodriza. Inténtalo de nuevo.',
  bad_response: 'El servidor ha contestado algo raro. Inténtalo de nuevo.',
};

/** Error de API. `code` en snake_case (SPEC §7), `message` apto para enseñar a un niño. */
export class ApiError extends Error {
  constructor({ status = 0, code = 'server', message, details = null, path = '' } = {}) {
    super(message || MESSAGES[code] || MESSAGES.server);
    this.name = 'ApiError';
    this.status = status;       // código HTTP (0 = sin respuesta)
    this.code = code;           // 'unauthorized', 'validation', 'not_enough_coins', 'network', 'timeout'...
    this.details = details;     // `details` del servidor o null: { field } en validation, { retryAfterSeconds } en rate_limited
    this.path = path;
  }
  /** Fallo de red o de tiempo: tiene sentido ofrecer «Reintentar». */
  get isNetwork() { return this.code === 'network' || this.code === 'timeout'; }
}

function setOnline(v) {
  if (store.get('online') === v) return;
  store.set('online', v);
  window.dispatchEvent(new CustomEvent(v ? 'tg:online' : 'tg:offline'));
  if (!v) scheduleProbe();
}

// Sin conexión: se sondea el servidor (GET /healthz, que no pasa por la caché del service worker) con espera
// creciente de 2 a 15 s, así «Sin conexión. Reintentando…» reintenta de verdad y se quita solo al volver.
let probeTimer = 0, probeGap = 2000, probing = false;
function scheduleProbe(delay = probeGap) {
  if (typeof window === 'undefined' || probeTimer || store.get('online') === true) return;
  probeTimer = setTimeout(() => { probeTimer = 0; probe(); }, delay);
}
/** Comprueba ya si el servidor contesta (p. ej. al reconectar el WebSocket o volver a la pestaña). */
export async function probe() {
  if (probing || store.get('online') === true) return store.get('online') === true;
  probing = true;
  clearTimeout(probeTimer); probeTimer = 0;
  try {
    const res = await fetch('/healthz', { cache: 'no-store', credentials: 'same-origin' });
    if (res.ok) { probeGap = 2000; setOnline(true); return true; }
  } catch { /* sigue sin conexión */ } finally { probing = false; }
  probeGap = Math.min(15000, Math.round(probeGap * 1.6));
  scheduleProbe();
  return false;
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { if (store.get('online') !== true) probe(); });
  window.addEventListener('offline', () => setOnline(false));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && store.get('online') === false) probe(); });
  if (store.get('online') === false) scheduleProbe();
}

function buildUrl(path, query) {
  let url = /^https?:|^\//.test(path) && path.startsWith(BASE) ? path : BASE + (path.startsWith('/') ? path : '/' + path);
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === '') continue;
      qs.set(k, Array.isArray(v) ? v.join(',') : String(v));
    }
    const str = qs.toString();
    if (str) url += (url.includes('?') ? '&' : '?') + str;
  }
  return url;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function once(method, url, { body, signal, timeout, headers }) {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeout);
  const onAbort = () => ctrl.abort();
  if (signal) { if (signal.aborted) ctrl.abort(); else signal.addEventListener('abort', onAbort, { once: true }); }
  try {
    const init = {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...headers },
      signal: ctrl.signal,
      cache: 'no-store',
    };
    if (body !== undefined) {
      if (body instanceof FormData || body instanceof Blob || typeof body === 'string') init.body = body;
      else { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json'; }
    }
    let res;
    try { res = await fetch(url, init); }
    catch (err) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (timedOut) throw new ApiError({ code: 'timeout', path: url });
      throw new ApiError({ code: 'network', path: url, details: { cause: String(err?.message ?? err) } });
    }
    setOnline(true);
    let data = null;
    const type = res.headers.get('content-type') || '';
    if (res.status !== 204) {
      try { data = type.includes('json') ? await res.json() : res.ok ? await res.text() : null; } catch (err) {
        // El cuerpo no ha llegado entero (se ha cambiado de pantalla, se ha cortado la red) o no se entiende. Nunca se da por buena una respuesta
        // vacía: quien la guardara se quedaría roto. En un error basta con su código.
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        if (res.ok) throw new ApiError({ code: timedOut ? 'timeout' : err instanceof SyntaxError ? 'bad_response' : 'network', path: url, details: { cause: String(err?.message ?? err) } });
      }
    }
    if (res.ok) return data ?? {};
    const errObj = data && typeof data === 'object' ? (data.error ?? data) : null;
    const code = (errObj && typeof errObj.code === 'string' && errObj.code)
      || ({ 400: 'validation', 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 413: 'payload_too_large', 429: 'rate_limited' }[res.status])
      || 'server';
    const message = (errObj && typeof errObj.message === 'string' && errObj.message) || MESSAGES[code] || MESSAGES.server;
    const error = new ApiError({ status: res.status, code, message, details: (errObj && typeof errObj.details === 'object' && errObj.details) || null, path: url });
    if (res.status === 429) error.retryAfter = Number(res.headers.get('retry-after')) || Number(error.details?.retryAfterSeconds) || null;
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Petición genérica.
 * opts: { query, body, signal, timeout=12000, retries (solo GET; 2 por defecto), headers, silent401=false, silent429=false (la vista explica ella misma la espera) }
 */
export async function request(method, path, opts = {}) {
  method = method.toUpperCase();
  const url = buildUrl(path, opts.query);
  const idempotent = method === 'GET' || method === 'HEAD';
  const retries = idempotent ? (opts.retries ?? RETRIES_GET) : 0;
  const timeout = opts.timeout ?? DEFAULT_TIMEOUT;
  let attempt = 0;
  for (;;) {
    try {
      return await once(method, url, { body: opts.body, signal: opts.signal, timeout, headers: opts.headers });
    } catch (err) {
      if (!(err instanceof ApiError)) throw err; // AbortError
      if (err.isNetwork && attempt < retries) {      // solo GET idempotentes y solo ante fallo de red
        attempt++;
        await sleep(350 * attempt * attempt);
        if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        continue;
      }
      if (err.code === 'network' && (typeof navigator === 'undefined' || navigator.onLine === false || idempotent)) setOnline(false);
      // solo «hace falta sesión»: un 401 de contraseña incorrecta (invalid_credentials) NO es sesión caducada
      if (err.status === 401 && err.code === 'unauthorized' && !opts.silent401) window.dispatchEvent(new CustomEvent('tg:unauthorized', { detail: { path: url } }));
      if (err.status === 429 && !opts.silent429) window.dispatchEvent(new CustomEvent('tg:rate-limited', { detail: { retryAfter: err.retryAfter } }));
      throw err;
    }
  }
}

export const api = {
  request,
  get: (path, opts) => request('GET', path, opts),
  post: (path, body, opts) => request('POST', path, { ...opts, body: body ?? {} }),
  put: (path, body, opts) => request('PUT', path, { ...opts, body: body ?? {} }),
  patch: (path, body, opts) => request('PATCH', path, { ...opts, body: body ?? {} }),
  del: (path, opts) => request('DELETE', path, opts),
  /** ¿Es un ApiError con ese código? api.is(e, 'not_enough_coins') */
  is: (err, code) => err instanceof ApiError && (code === undefined || err.code === code),
  /** Mensaje apto para enseñar, venga el error de donde venga. */
  messageOf: (err) => (err instanceof ApiError ? err.message : MESSAGES.server),
  ApiError,
  /** Sondea el servidor si estamos «sin conexión» (no hace nada si no). */
  probe,
};
