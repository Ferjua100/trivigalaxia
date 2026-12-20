// Limitador de frecuencia en memoria con ventanas fijas. Un solo proceso → no hace falta nada externo.
// Cada «cubo» (bucket) es un nombre lógico ('login', 'api-user', 'ws-emote'...) y dentro se cuenta por clave
// (IP, id de usuario, apodo...).
import { errors } from './errors.js';

/**
 * @param {{ now?: () => number, enabled?: boolean }} [opts]
 */
export function createRateLimiter({ now = Date.now, enabled = true } = {}) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const windows = new Map();
  const id = (bucket, key) => `${bucket}\u0000${key}`;

  /**
   * Cuenta un intento. Devuelve { allowed, remaining, retryAfterMs }.
   * @param {string} bucket @param {string|number} key @param {{ windowMs: number, max: number }} rule
   */
  function hit(bucket, key, { windowMs, max }) {
    if (!enabled) return { allowed: true, remaining: max, retryAfterMs: 0 };
    const t = now();
    const k = id(bucket, key);
    let entry = windows.get(k);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      windows.set(k, entry);
    }
    entry.count++;
    const allowed = entry.count <= max;
    return { allowed, remaining: Math.max(0, max - entry.count), retryAfterMs: allowed ? 0 : entry.resetAt - t };
  }

  /** Como hit(), pero lanza AppError 'rate_limited' si se supera el límite. */
  function consume(bucket, key, rule, message) {
    const result = hit(bucket, key, rule);
    if (!result.allowed) throw errors.rateLimited(message, { retryAfterSeconds: Math.ceil(result.retryAfterMs / 1000) });
    return result;
  }

  /** Consulta sin contar. */
  function peek(bucket, key, { max }) {
    const entry = windows.get(id(bucket, key));
    if (!enabled || !entry || entry.resetAt <= now()) return { allowed: true, remaining: max, retryAfterMs: 0 };
    return { allowed: entry.count < max, remaining: Math.max(0, max - entry.count), retryAfterMs: entry.count < max ? 0 : entry.resetAt - now() };
  }

  /** Descuenta un intento ya contado con hit() (p. ej. un login que ha acertado y no debe gastar cupo). */
  function refund(bucket, key) {
    const entry = windows.get(id(bucket, key));
    if (entry && entry.count > 0) entry.count--;
  }

  /** Olvida una clave (p. ej. los fallos de login tras entrar bien). */
  function reset(bucket, key) {
    windows.delete(id(bucket, key));
  }

  function sweep() {
    const t = now();
    for (const [k, entry] of windows) if (entry.resetAt <= t) windows.delete(k);
  }

  /**
   * Middleware de Express. `by`: 'ip' | 'user' (usa req.user.id; si no hay usuario, la IP) | (req) => clave.
   * @param {{ name: string, windowMs: number, max: number, by?: 'ip'|'user'|((req: any) => string), message?: string }} rule
   */
  function middleware({ name, windowMs, max, by = 'ip', message }) {
    const keyOf = typeof by === 'function' ? by : by === 'user' ? (req) => (req.user ? `u${req.user.id}` : `ip${req.ip}`) : (req) => req.ip;
    return (req, res, next) => {
      const result = hit(name, keyOf(req), { windowMs, max });
      if (result.allowed) return next();
      res.set('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)));
      return next(errors.rateLimited(message, { retryAfterSeconds: Math.ceil(result.retryAfterMs / 1000) }));
    };
  }

  const timer = setInterval(sweep, 60_000);
  timer.unref();

  return { hit, consume, peek, refund, reset, sweep, middleware, size: () => windows.size, stop: () => clearInterval(timer), enabled };
}
