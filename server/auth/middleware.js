// Middleware de autenticación y comprobación de Origin.
import { errors } from '../lib/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Host (con puerto) de una URL de origen, en minúsculas; null si no es una URL http(s) válida. */
function originHost(origin) {
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.host.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * ¿Se admite este Origin para una petición dirigida a `host`? Mismo host (el esquema no se compara:
 * detrás de un proxy TLS el servidor ve http) o uno de ALLOWED_ORIGINS. Sin cabecera Origin se admite
 * (clientes que no son navegadores; la cookie SameSite=Lax cubre el resto).
 */
export function isOriginAllowed(origin, host, config) {
  if (!origin) return true;
  const value = String(origin).toLowerCase().replace(/\/+$/, '');
  if (config.ALLOWED_ORIGINS.includes(value)) return true;
  const fromOrigin = originHost(value);
  return fromOrigin !== null && typeof host === 'string' && fromOrigin === host.toLowerCase();
}

/** Host efectivo de la petición (respeta X-Forwarded-Host solo si se confía en el proxy). */
export function requestHost(req, config) {
  const forwarded = config.TRUST_PROXY ? req.headers['x-forwarded-host'] : null;
  return String(forwarded ?? req.headers.host ?? '').split(',')[0].trim();
}

/**
 * @param {object} ctx contexto del servidor (usa ctx.config, ctx.auth.sessions, ctx.services.users, ctx.limiter)
 */
export function createAuthMiddleware(ctx) {
  const { config } = ctx;

  /** Rechaza peticiones que modifican datos si vienen de otro origen (CSRF). */
  function checkOrigin(req, res, next) {
    if (SAFE_METHODS.has(req.method)) return next();
    if (req.headers['sec-fetch-site'] === 'cross-site' && !config.ALLOWED_ORIGINS.includes(String(req.headers.origin ?? '').toLowerCase())) {
      return next(errors.forbidden('Esta petición viene de otro sitio y no está permitida.'));
    }
    if (!isOriginAllowed(req.headers.origin, requestHost(req, config), config)) {
      return next(errors.forbidden('Esta petición viene de otro sitio y no está permitida.'));
    }
    return next();
  }

  /** Carga req.user / req.session si la cookie es válida. No falla si no hay sesión. */
  function loadUser(req, res) {
    if (req.user !== undefined) return;
    req.user = null;
    req.session = null;
    const token = ctx.auth.sessions.tokenFromCookieHeader(req.headers.cookie);
    const session = token ? ctx.auth.sessions.resolve(token) : null;
    if (!session) return;
    const user = ctx.services.users.getById(session.userId);
    if (!user) return;
    if (session.refreshed) ctx.auth.sessions.setCookie(res, token);
    req.session = { ...session, token };
    req.user = user;
    // Camino de niveles: una cuenta de antes cobra aquí, una sola vez, lo que la tabla nueva da de más por los niveles
    // que ya tiene (docs/NIVELES.md §2.4). Va ANTES de lo del día nuevo: si no, los desbloqueos automáticos se
    // adelantarían y el resumen saldría sin sus premios. Con la cuenta al día es una lectura por clave y nada más.
    try {
      if (ctx.services.progression.settleLevels(user.id)) req.user = ctx.services.users.getById(user.id);
    } catch (err) {
      // Como contar el día: nunca debe impedir jugar. No se ha pagado nada (es una sola transacción) y se reintenta en la siguiente petición.
      ctx.log.error('no se ha podido poner al día la cuenta con el Camino de niveles:', err);
    }
    // Primera petición del día: suma un día a los que ha venido y emite 'login_day'. El resultado queda en
    // req.loginDay para que GET /api/me pueda enseñarlo.
    req.loginDay = null;
    try {
      const loginDay = ctx.services.users.registerLoginDay(user.id);
      if (loginDay.changed) {
        req.loginDay = loginDay;
        req.user = ctx.services.users.getById(user.id);
      }
    } catch (err) {
      // Contar el día nunca debe impedir jugar.
      ctx.log.error('no se ha podido registrar el día de entrada:', err);
    }
  }

  /** Límite global por usuario; cada petición cuenta UNA vez aunque pase por varios middlewares. */
  function limitUser(req) {
    if (req.apiUserCounted) return;
    req.apiUserCounted = true;
    ctx.limiter.consume('api-user', req.user.id, config.RATE_LIMIT_RULES.apiUser);
  }

  /**
   * Límite global de /api (va antes que todo lo demás). Con sesión válida cuenta solo el límite por
   * USUARIO; sin sesión, el límite por IP. Así un colegio entero detrás de una sola IP (NAT) no se
   * queda sin juego a mitad de partida, y un alumno con un bucle de peticiones solo se frena a sí
   * mismo, no a todo su colegio.
   */
  function limitApi(req, res, next) {
    try {
      loadUser(req, res);
      if (req.user) limitUser(req);
      else ctx.limiter.consume('api-ip', req.ip, config.RATE_LIMIT_RULES.apiIp);
      return next();
    } catch (err) {
      return next(err);
    }
  }

  /** Exige sesión: deja req.user (User interno, ver services/users.js) y req.session. */
  function requireAuth(req, res, next) {
    try {
      loadUser(req, res);
      if (!req.user) throw errors.unauthorized();
      limitUser(req);
      return next();
    } catch (err) {
      return next(err);
    }
  }

  /** Sesión opcional: req.user es el usuario o null. */
  function optionalAuth(req, res, next) {
    try {
      loadUser(req, res);
      if (req.user) limitUser(req);
      return next();
    } catch (err) {
      return next(err);
    }
  }

  /** Exige sesión de un apodo incluido en ADMIN_USERS. */
  function requireAdmin(req, res, next) {
    return requireAuth(req, res, (err) => {
      if (err) return next(err);
      return ctx.services.users.isAdmin(req.user) ? next() : next(errors.forbidden('Esta zona es solo para administradores.'));
    });
  }

  return { checkOrigin, limitApi, requireAuth, optionalAuth, requireAdmin };
}
