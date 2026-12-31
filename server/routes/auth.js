// Cuentas (SPEC §4): registro (de alumno o, con la contraseña de adultos, de profe), login, logout, recuperación
// con código y disponibilidad de apodo.
import { Router } from 'express';
import { DEFAULT_EQUIPPED } from '../../shared/catalog.js';
import { AppError, errors } from '../lib/errors.js';
import { asyncHandler } from '../lib/http.js';
import { v } from '../lib/validate.js';
import { generateRecoveryCode, normalizeRecoveryCode } from '../lib/recoveryCode.js';
import { normalizeUsername } from '../lib/profanity.js';

const badCredentials = () => new AppError('invalid_credentials', 'El apodo o la contraseña no son correctos.', 401);
const badRecovery = () => new AppError('invalid_recovery', 'El apodo o el código de recuperación no son correctos.', 401);

export default function register(ctx) {
  const router = Router();
  const { users } = ctx.services;
  const { sessions, passwords, parsePassword } = ctx.auth;
  const rules = ctx.config.RATE_LIMIT_RULES;
  const limit = (name, rule) => ctx.limiter.middleware({ name, by: 'ip', ...rule });

  /**
   * Abre sesión y cuenta el día de entrada. Devuelve { user, newDay }: si es la primera vez que entra
   * hoy, `newDay` trae los días que ha venido y lo desbloqueado (igual que en GET /api/me); si no, null.
   */
  function startSession(res, userId) {
    sessions.setCookie(res, sessions.create(userId));
    // Como en cada petición con sesión (auth/middleware.js): primero el Camino de niveles y luego el día nuevo.
    try {
      ctx.services.progression.settleLevels(userId);
    } catch (err) {
      ctx.log.error('no se ha podido poner al día la cuenta con el Camino de niveles:', err);
    }
    const newDay = users.toNewDay(users.registerLoginDay(userId));
    return { user: users.toMe(users.getById(userId)), newDay };
  }

  /**
   * Cuenta un intento de entrar (o de recuperar) con un apodo ANTES de comprobar la contraseña: así una
   * ráfaga de peticiones a la vez no se salta el límite (todas cuentan aunque scrypt tarde). Dos cubos:
   *   - apodo + IP (`perIp`): el bloqueo normal. Quien prueba contraseñas desde OTRA red no deja sin
   *     entrar al dueño (los apodos son públicos: un compañero podría bloquear a otro a propósito).
   *   - solo apodo (`perName`): tope mucho más alto contra ataques repartidos entre muchas IP.
   * Lanza 'rate_limited' si alguno se pasa. Al acertar, el que llama borra el cubo apodo + IP.
   */
  function countAttempt(bucket, perIp, perName, usernameNorm, ip) {
    const key = `${usernameNorm}|${ip}`;
    for (const [name, k, rule] of [[bucket, key, perIp], [`${bucket}-all`, usernameNorm, perName]]) {
      const state = ctx.limiter.hit(name, k, rule);
      if (!state.allowed) {
        throw errors.rateLimited('Demasiados intentos. Espera unos minutos y vuelve a probar.', { retryAfterSeconds: Math.ceil(state.retryAfterMs / 1000) });
      }
    }
    return key;
  }

  router.get('/available', limit('available-ip', rules.availableIp), (req, res) => {
    const username = v.string(req.query.username, 'apodo', { max: 40, field: 'username' });
    const { available, reason, message } = users.usernameAvailability(username);
    res.json(available ? { available } : { available, reason, message });
  });

  // Opciones del registro: ¿se pueden crear cuentas de profe? Solo si el servidor tiene contraseña de adultos.
  router.get('/register-options', (req, res) => {
    res.json({ teacher: { available: ctx.auth.adultPassword.configured() } });
  });

  router.post('/register', limit('register-ip', rules.registerIp), asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    const username = v.string(body.username, 'apodo', { max: 40, field: 'username' });
    const password = parsePassword(body.password);
    const grade = v.int(body.grade, 'curso', { min: 1, max: 6, field: 'grade' });
    const avatar = v.string(body.avatar, 'avatar', { max: 40, default: DEFAULT_EQUIPPED.avatar, field: 'avatar' });
    // Cuenta de profe (decisión del dueño, SPEC §4): solo con la contraseña de adultos de la instalación.
    const teacher = v.boolean(body.teacher, 'cuenta de profe', { default: false, field: 'teacher' });
    if (teacher) ctx.auth.adultPassword.assertConfigured('teacher');

    // Comprobación barata antes de gastar CPU en los hashes (users.create vuelve a validar dentro de la transacción).
    const availability = users.usernameAvailability(username);
    if (!availability.available) {
      throw new AppError(availability.reason === 'taken' ? 'conflict' : 'validation', availability.message, availability.reason === 'taken' ? 409 : 400, { field: 'username' });
    }
    // Cuenta en los mismos límites que la entrada a la zona de adultos (por IP y en total), antes de comprobarla.
    if (teacher) await ctx.auth.adultPassword.check(body.adultPassword, { ip: req.ip, field: 'adultPassword' });
    const recoveryCode = generateRecoveryCode();
    const [passwordHash, recoveryHash] = await Promise.all([passwords.hash(password), passwords.hash(normalizeRecoveryCode(recoveryCode))]);
    const user = users.create({ username, passwordHash, recoveryHash, grade, avatar, teacher });
    res.json({ ...startSession(res, user.id), recoveryCode });
  }));

  router.post('/login', limit('login-ip', rules.loginIp), asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    const username = v.string(body.username, 'apodo', { max: 40, field: 'username' });
    const password = v.string(body.password, 'contraseña', { trim: false, max: 200, field: 'password' });
    const lockKey = countAttempt('login-user', rules.loginUser, rules.loginUserAll, normalizeUsername(username), req.ip);

    const account = users.getAuthByUsername(username);
    const ok = account ? await passwords.verify(password, account.passwordHash) : await passwords.fakeVerify(password);
    // Comprobarla tarda: si mientras tanto la han cambiado (un adulto le ha puesto otra), la de antes ya no abre sesión.
    if (!ok || users.getAuthByUsername(username)?.passwordHash !== account.passwordHash) throw badCredentials();
    ctx.limiter.reset('login-user', lockKey);
    // El límite por IP frena a quien prueba contraseñas: entrar bien no gasta cupo (si no, en un aula
    // de ordenadores detrás de una sola IP, el alumno 101 se quedaba fuera 5 minutos).
    ctx.limiter.refund('login-ip', req.ip);
    res.json(startSession(res, account.id));
  }));

  router.post('/logout', (req, res) => {
    const token = sessions.tokenFromCookieHeader(req.headers.cookie);
    if (token) sessions.destroy(token);
    sessions.clearCookie(res);
    res.json({ ok: true });
  });

  // Pone una contraseña nueva con el código de recuperación. El código usado deja de valer:
  // se devuelve uno NUEVO (hay que volver a apuntarlo) y se cierran las demás sesiones.
  router.post('/recover', limit('recover-ip', rules.recoverIp), asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    const username = v.string(body.username, 'apodo', { max: 40, field: 'username' });
    const code = v.string(body.recoveryCode, 'código de recuperación', { max: 60, field: 'recoveryCode' });
    const newPassword = parsePassword(body.newPassword, 'contraseña nueva', 'newPassword');
    const lockKey = countAttempt('recover-user', rules.recoverUser, rules.recoverUserAll, normalizeUsername(username), req.ip);

    const account = users.getAuthByUsername(username);
    const canonical = normalizeRecoveryCode(code);
    const ok = account ? await passwords.verify(canonical, account.recoveryHash) : await passwords.fakeVerify(canonical);
    if (!ok) throw badRecovery();
    ctx.limiter.reset('recover-user', lockKey);
    ctx.limiter.reset('login-user', lockKey);
    const recoveryCode = generateRecoveryCode();
    const [passwordHash, recoveryHash] = await Promise.all([passwords.hash(newPassword), passwords.hash(normalizeRecoveryCode(recoveryCode))]);
    // Todo de una vez, sin esperas en medio: si un adulto le pone otra contraseña, va antes o después, pero nunca deja viva
    // la sesión que se abre aquí. Y el mismo código no vale dos veces aunque lleguen dos peticiones juntas.
    ctx.tx(() => {
      if (users.getAuthById(account.id)?.recoveryHash !== account.recoveryHash) throw badRecovery();
      users.setPasswordHash(account.id, passwordHash);
      users.setRecoveryHash(account.id, recoveryHash);
    });
    sessions.destroyAllForUser(account.id);
    res.json({ ...startSession(res, account.id), recoveryCode });
  }));

  return { path: '/auth', router };
}
