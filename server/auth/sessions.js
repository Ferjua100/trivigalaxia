// Sesiones: token aleatorio de 32 bytes en la cookie tg_session (HttpOnly, SameSite=Lax, Secure en
// producción). En BD solo se guarda el SHA-256 del token. Caducidad deslizante de SESSION_DAYS días.
import { randomBytes, createHash } from 'node:crypto';
import { parseCookie, stringifySetCookie } from 'cookie';

export const SESSION_COOKIE = 'tg_session';
const DAY_MS = 86_400_000;
const REFRESH_AFTER_MS = 3_600_000; // la caducidad se renueva como mucho una vez por hora (menos escrituras)
const TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

/**
 * @param {{ db: import('better-sqlite3').Database, config: object, now: () => number }} ctx
 */
export function createSessions({ db, config, now }) {
  const ttlMs = config.SESSION_DAYS * DAY_MS;
  const insert = db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)');
  const find = db.prepare('SELECT token_hash AS tokenHash, user_id AS userId, created_at AS createdAt, last_used_at AS lastUsedAt, expires_at AS expiresAt FROM sessions WHERE token_hash = ?');
  const touch = db.prepare('UPDATE sessions SET last_used_at = ?, expires_at = ? WHERE token_hash = ?');
  const exists = db.prepare('SELECT 1 FROM sessions WHERE token_hash = ?');
  const remove = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const removeForUser = db.prepare('DELETE FROM sessions WHERE user_id = ?');
  const removeOthers = db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?');
  const removeExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');

  /** Crea una sesión y devuelve el token en claro (solo viaja en la cookie). */
  function create(userId) {
    const token = randomBytes(32).toString('base64url');
    const t = now();
    insert.run(hashToken(token), userId, t, t, t + ttlMs);
    return token;
  }

  /**
   * Valida un token. Devuelve { userId, tokenHash, expiresAt, refreshed } o null.
   * `refreshed` indica que se ha alargado la caducidad (hay que reenviar la cookie).
   */
  function resolve(token) {
    if (typeof token !== 'string' || !TOKEN_REGEX.test(token)) return null;
    const session = find.get(hashToken(token));
    if (!session) return null;
    const t = now();
    if (session.expiresAt <= t) {
      remove.run(session.tokenHash);
      return null;
    }
    let refreshed = false;
    if (t - session.lastUsedAt >= REFRESH_AFTER_MS) {
      session.expiresAt = t + ttlMs;
      touch.run(t, session.expiresAt, session.tokenHash);
      refreshed = true;
    }
    return { userId: session.userId, tokenHash: session.tokenHash, expiresAt: session.expiresAt, refreshed };
  }

  /** Extrae el token de una cabecera Cookie (peticiones HTTP y handshake del WebSocket). */
  function tokenFromCookieHeader(header) {
    if (typeof header !== 'string' || !header) return null;
    try {
      return parseCookie(header)[SESSION_COOKIE] ?? null;
    } catch {
      return null;
    }
  }

  const cookieOptions = () => ({ httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, path: '/' });

  function setCookie(res, token) {
    res.append('Set-Cookie', stringifySetCookie({ name: SESSION_COOKIE, value: token, ...cookieOptions(), maxAge: Math.floor(ttlMs / 1000) }));
  }

  function clearCookie(res) {
    res.append('Set-Cookie', stringifySetCookie({ name: SESSION_COOKIE, value: '', ...cookieOptions(), maxAge: 0, expires: new Date(0) }));
  }

  // Quien mantiene algo vivo ligado a una sesión (los WebSockets) se entera aquí de que ya no vale.
  const revokeListeners = [];
  const notifyRevoked = (info) => { for (const listener of revokeListeners) listener(info); };

  function destroy(token) {
    if (typeof token !== 'string' || !TOKEN_REGEX.test(token)) return false;
    const tokenHash = hashToken(token);
    const removed = remove.run(tokenHash).changes > 0;
    if (removed) notifyRevoked({ tokenHash });
    return removed;
  }

  function destroyAllForUser(userId) {
    const removed = removeForUser.run(userId).changes;
    notifyRevoked({ userId });
    return removed;
  }

  function destroyOthers(userId, keepTokenHash) {
    const removed = removeOthers.run(userId, keepTokenHash).changes;
    notifyRevoked({ userId, exceptTokenHash: keepTokenHash });
    return removed;
  }

  return {
    create,
    resolve,
    tokenFromCookieHeader,
    setCookie,
    clearCookie,
    /** Cierra una sesión concreta a partir de su token en claro. */
    destroy,
    /** Cierra todas las sesiones de un usuario (recuperación de cuenta, borrado). */
    destroyAllForUser,
    /** Cierra las demás sesiones del usuario (cambio de contraseña). */
    destroyOthers,
    /**
     * Avisa cuando se cierran sesiones a propósito (no al caducar).
     * @param {(info: { tokenHash?: string, userId?: number, exceptTokenHash?: string }) => void} listener
     */
    onRevoke: (listener) => { revokeListeners.push(listener); },
    /**
     * ¿Sigue existiendo la sesión con este hash? La pasarela lo mira en cada latido: así también se
     * enteran los WebSockets de las sesiones borradas desde fuera del servidor (tools/reset-password.mjs).
     */
    exists: (tokenHash) => exists.get(tokenHash) !== undefined,
    /** Borra las sesiones caducadas. Devuelve cuántas. */
    purgeExpired: () => removeExpired.run(now()).changes,
  };
}
