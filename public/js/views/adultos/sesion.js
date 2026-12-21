// TriviGalaxia — SESIÓN DE ADULTO de la zona de adultos (docs/API.md §17).
//
//   const adult = createAdultSession(ctx, { reauth: () => pedirContrasenaOtraVez() });
//   adult.set(res);                                   // res = { adultToken, expiresAt, expiresInSeconds } de POST /adults/unlock
//   const ov = await adult.get('/adults/overview');   // añade la cabecera X-Adult-Token
//   await adult.patch('/adults/settings', { breakMinutes: 30 });
//   adult.remainingMs                                 // lo que le queda (reloj local, a partir de expiresInSeconds)
//   adult.onChange((activo) => ...)                   // se abre / se cierra / caduca
//   await adult.lock();                               // POST /adults/lock y olvida el token
//
// El token vive SOLO en esta variable (nunca en localStorage ni en la URL) y se olvida al salir de la zona.
// Si una petición protegida responde 403 `adult_required` (token caducado o inválido), se llama a `reauth()`
// (la vista pide la contraseña de adultos en un diálogo sin cambiar de pantalla) y, si es correcta, la petición se repite UNA vez.

import { api } from '/js/core/api.js';

export const ADULT_HEADER = 'X-Adult-Token';

export function createAdultSession(ctx, o = {}) {
  let token = null;
  let expiresAtLocal = 0;
  let reauthing = null;
  const subs = new Set();
  const emit = () => { for (const fn of subs) { try { fn(!!token); } catch { /* */ } } };

  const self = {
    get token() { return token; },
    get active() { return !!token && Date.now() < expiresAtLocal; },
    get remainingMs() { return token ? Math.max(0, expiresAtLocal - Date.now()) : 0; },
    get expiresAtLocal() { return expiresAtLocal; },

    /** Guarda el token recién emitido. Se usa expiresInSeconds (no la hora del servidor) para no depender del reloj del dispositivo. */
    set(res) {
      token = res?.adultToken ?? null;
      expiresAtLocal = token ? Date.now() + Math.max(1, Number(res.expiresInSeconds) || 600) * 1000 : 0;
      emit();
    },
    /** Olvida el token (sin avisar al servidor). */
    forget() { token = null; expiresAtLocal = 0; emit(); },
    /** Marca la sesión como caducada (se queda el token para nada: el servidor ya no lo acepta). */
    expire() { expiresAtLocal = 0; emit(); },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },

    /** Cierra la sesión de adulto en el servidor y la olvida. Nunca lanza. */
    async lock() {
      const t = token;
      self.forget();
      if (!t) return;
      try { await api.post('/adults/lock', {}, { headers: { [ADULT_HEADER]: t }, timeout: 5000 }); } catch { /* sin conexión: caduca sola en 10 min */ }
    },

    /** Petición protegida. opts como api.request (+ reauth = true). */
    async request(method, path, opts = {}) {
      const go = () => api.request(method, path, { signal: ctx.signal, ...opts, headers: { ...opts.headers, [ADULT_HEADER]: token ?? '' } });
      try {
        return await go();
      } catch (e) {
        if (!api.is(e, 'adult_required') || opts.reauth === false || !o.reauth) throw e;
        self.expire();
        if (!reauthing) reauthing = Promise.resolve(o.reauth(e.details?.reason ?? 'expired')).finally(() => { reauthing = null; });
        const ok = await reauthing;
        if (!ok) throw e;
        return go();
      }
    },
    get: (path, opts) => self.request('GET', path, opts),
    post: (path, body, opts) => self.request('POST', path, { ...opts, body: body ?? {} }),
    patch: (path, body, opts) => self.request('PATCH', path, { ...opts, body: body ?? {} }),
  };
  return self;
}

/** mm:ss a partir de milisegundos. */
export function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** «5 minutos», «1 hora y 30 minutos»… a partir de segundos (para bloqueos largos). */
export function fmtWait(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  if (s < 60) return `${s} ${s === 1 ? 'segundo' : 'segundos'}`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m} ${m === 1 ? 'minuto' : 'minutos'}`;
  const hh = Math.floor(m / 60), mm = m % 60;
  return `${hh} ${hh === 1 ? 'hora' : 'horas'}${mm ? ` y ${mm} ${mm === 1 ? 'minuto' : 'minutos'}` : ''}`;
}
