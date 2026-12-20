// Cuentas (SPEC §4): registro, login, logout, recuperación con código y disponibilidad de apodo.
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
   * hoy, `newDay` trae la racha y lo desbloqueado (igual que en GET /api/me); si no, null.
   */
  function startSession(res, userId) {
    sessions.setCookie(res, sessions.create(userId));
    const newDay = users.toNewDay(users.registerLoginDay(userId));
    return { user: users.toMe(users.getById(userId)), newDay };
  }

  // Los fallos se cuentan por apodo: frena los ataques a UNA cuenta sin bloquear a toda una clase que comparte IP.
  function assertNotLocked(bucket, rule, usernameNorm) {
    const state = ctx.limiter.peek(bucket, usernameNorm, rule);
    if (!state.allowed) {
      throw errors.rateLimited('Demasiados intentos. Espera unos minutos y vuelve a probar.', { retryAfterSeconds: Math.ceil(state.retryAfterMs / 1000) });
    }
  }

  router.get('/available', limit('available-ip', rules.availableIp), (req, res) => {
    const username = v.string(req.query.username, 'apodo', { max: 40, field: 'username' });
    const { available, reason, message } = users.usernameAvailability(username);
    res.json(available ? { available } : { available, reason, message });
  });

  router.post('/register', limit('register-ip', rules.registerIp), asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    const username = v.string(body.username, 'apodo', { max: 40, field: 'username' });
    const password = parsePassword(body.password);
    const grade = v.int(body.grade, 'curso', { min: 1, max: 6, field: 'grade' });
    const avatar = v.string(body.avatar, 'avatar', { max: 40, default: DEFAULT_EQUIPPED.avatar, field: 'avatar' });

    // Comprobación barata antes de gastar CPU en los hashes (users.create vuelve a validar dentro de la transacción).
    const availability = users.usernameAvailability(username);
    if (!availability.available) {
      throw new AppError(availability.reason === 'taken' ? 'conflict' : 'validation', availability.message, availability.reason === 'taken' ? 409 : 400, { field: 'username' });
    }
    const recoveryCode = generateRecoveryCode();
    const [passwordHash, recoveryHash] = await Promise.all([passwords.hash(password), passwords.hash(normalizeRecoveryCode(recoveryCode))]);
    const user = users.create({ username, passwordHash, recoveryHash, grade, avatar });
    res.json({ ...startSession(res, user.id), recoveryCode });
  }));

  router.post('/login', limit('login-ip', rules.loginIp), asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    const username = v.string(body.username, 'apodo', { max: 40, field: 'username' });
    const password = v.string(body.password, 'contraseña', { trim: false, max: 200, field: 'password' });
    const norm = normalizeUsername(username);
    assertNotLocked('login-user', rules.loginUser, norm);

    const account = users.getAuthByUsername(username);
    const ok = account ? await passwords.verify(password, account.passwordHash) : await passwords.fakeVerify(password);
    if (!ok) {
      ctx.limiter.hit('login-user', norm, rules.loginUser);
      throw badCredentials();
    }
    ctx.limiter.reset('login-user', norm);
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
    const norm = normalizeUsername(username);
    assertNotLocked('recover-user', rules.recoverUser, norm);

    const account = users.getAuthByUsername(username);
    const canonical = normalizeRecoveryCode(code);
    const ok = account ? await passwords.verify(canonical, account.recoveryHash) : await passwords.fakeVerify(canonical);
    if (!ok) {
      ctx.limiter.hit('recover-user', norm, rules.recoverUser);
      throw badRecovery();
    }
    ctx.limiter.reset('recover-user', norm);
    ctx.limiter.reset('login-user', norm);
    await ctx.auth.setPassword(account.id, newPassword);
    const recoveryCode = await ctx.auth.newRecoveryCode(account.id);
    sessions.destroyAllForUser(account.id);
    res.json({ ...startSession(res, account.id), recoveryCode });
  }));

  return { path: '/auth', router };
}
