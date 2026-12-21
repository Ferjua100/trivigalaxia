// Zona de adultos: puerta parental, PIN (por cuenta o, en modo maestro, el de la instalación) y, ya con
// sesión de adulto (cabecera X-Adult-Token), los ajustes sensibles de la cuenta. Lógica en
// services/adults.js y services/accountData.js.
import { Router } from 'express';
import { ONLINE_PERMISSIONS } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { asyncHandler } from '../lib/http.js';
import { gameDay } from '../lib/dates.js';
import { v } from '../lib/validate.js';
import { ADULT_RULES, ADULT_TOKEN_HEADER } from '../services/adults.js';

const GATE_LIMIT = { windowMs: 600_000, max: 30 };     // retos de la puerta por usuario cada 10 minutos
const SECRET_LIMIT = { windowMs: 900_000, max: 10 };   // comprobaciones de contraseña (borrar cuenta) por usuario

export default function register(ctx) {
  const router = Router();
  const adults = () => ctx.services.adults;
  const accountData = () => ctx.services.accountData;
  router.use(ctx.auth.requireAuth);

  const tokenOf = (req) => req.get(ADULT_TOKEN_HEADER);
  const sessionHash = (req) => req.session.tokenHash;

  /** Exige una sesión de adulto viva. Deja req.adult = { expiresAt }. */
  function requireAdult(req, res, next) {
    req.adult = adults().requireSession(req.user.id, sessionHash(req), tokenOf(req));
    next();
  }

  // ───────────── entrada (sin sesión de adulto) ─────────────

  router.get('/status', (req, res) => {
    res.json(adults().status(req.user, sessionHash(req), tokenOf(req), { ip: req.ip }));
  });

  router.post('/gate', (req, res) => {
    adults().assertAccountMode(); // modo maestro: 403 master_pin_mode (sin gastar el cupo)
    ctx.limiter.consume('adults-gate', req.user.id, GATE_LIMIT);
    res.json(adults().createChallenge(req.user.id));
  });

  router.post('/gate/answer', (req, res) => {
    adults().assertAccountMode();
    const body = v.object(req.body);
    const challengeId = v.string(body.challengeId, 'operación', { min: 1, max: 64, field: 'challengeId' });
    const answer = v.int(body.answer, 'resultado', { min: 0, max: 99_999, coerce: true, field: 'answer' });
    res.json(adults().answerChallenge(req.user, challengeId, answer));
  });

  router.post('/pin', asyncHandler(async (req, res) => {
    adults().assertAccountMode();
    const body = v.object(req.body);
    res.json(await adults().createPin(req.user, sessionHash(req), { gateToken: body.gateToken, pin: body.pin }));
  }));

  router.post('/unlock', asyncHandler(async (req, res) => {
    res.json(await adults().unlock(req.user, sessionHash(req), v.object(req.body).pin, { ip: req.ip }));
  }));

  router.post('/pin/reset', asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    adults().assertAccountMode(); // modo maestro: 403 master_pin_mode
    const recoveryCode = v.string(body.recoveryCode, 'código de recuperación', { min: 1, max: 60, field: 'recoveryCode' });
    res.json(await adults().resetPin(req.user, sessionHash(req), { gateToken: body.gateToken, recoveryCode, pin: body.pin }));
  }));

  router.post('/lock', (req, res) => {
    res.json(adults().closeSession(tokenOf(req)));
  });

  // ───────────── dentro de la zona (con sesión de adulto) ─────────────

  router.get('/overview', requireAdult, (req, res) => {
    res.json({ ...adults().overview(req.user), session: adults().status(req.user, sessionHash(req), tokenOf(req), { ip: req.ip }) });
  });

  router.patch('/settings', requireAdult, (req, res) => {
    const body = v.object(req.body);
    const patch = {
      onlinePermission: v.oneOf(body.onlinePermission, 'permiso de juego online', ONLINE_PERMISSIONS, { optional: true, field: 'onlinePermission' }),
      breakMinutes: v.int(body.breakMinutes, 'minutos de descanso', { min: 0, max: ADULT_RULES.breakMax, optional: true, field: 'breakMinutes' }),
    };
    v.check(patch.onlinePermission !== undefined || patch.breakMinutes !== undefined, 'No has cambiado ningún ajuste.');
    v.check(patch.breakMinutes === undefined || patch.breakMinutes === 0 || patch.breakMinutes >= ADULT_RULES.breakMin,
      `El aviso de descanso puede estar desactivado (0) o entre ${ADULT_RULES.breakMin} y ${ADULT_RULES.breakMax} minutos.`, 'breakMinutes');
    res.json({ settings: adults().updateSettings(req.user.id, patch) });
  });

  // Cuenta de profe (SPEC §10): solo desde aquí, con sesión de adulto. Nunca desde /api/me/settings.
  router.patch('/teacher', requireAdult, (req, res) => {
    const enabled = v.boolean(v.object(req.body).enabled, 'cuenta de profe', { field: 'enabled' });
    res.json({ teacher: adults().setTeacher(req.user.id, enabled) });
  });

  router.post('/pin/change', requireAdult, asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    res.json(await adults().changePin(req.user, tokenOf(req), { pin: body.pin, currentPin: body.currentPin }, { ip: req.ip }));
  }));

  router.post('/recovery-code', requireAdult, asyncHandler(async (req, res) => {
    // El código anterior deja de valer; este se enseña una sola vez.
    res.json({ recoveryCode: await ctx.auth.newRecoveryCode(req.user.id) });
  }));

  router.post('/password', requireAdult, asyncHandler(async (req, res) => {
    const newPassword = ctx.auth.parsePassword(v.object(req.body).newPassword, 'contraseña nueva', 'newPassword');
    await ctx.auth.setPassword(req.user.id, newPassword);
    // Los demás dispositivos tienen que volver a entrar; este sigue dentro.
    ctx.auth.sessions.destroyOthers(req.user.id, sessionHash(req));
    res.json({ ok: true });
  }));

  router.get('/learning', requireAdult, (req, res) => {
    res.json(adults().learning(req.user));
  });

  router.get('/export', requireAdult, (req, res) => {
    const filename = `trivigalaxia-datos-${gameDay(ctx.now())}.json`;
    res.set('Content-Disposition', `attachment; filename="${filename}"`).json(accountData().exportUser(req.user.id));
  });

  router.post('/delete-account', requireAdult, asyncHandler(async (req, res) => {
    ctx.limiter.consume('adults-delete', req.user.id, SECRET_LIMIT);
    const password = v.string(v.object(req.body).password, 'contraseña', { trim: false, min: 1, max: 200, field: 'password' });
    if (!(await ctx.auth.verifyPassword(req.user.id, password))) {
      throw errors.validation('La contraseña no es correcta.', { field: 'password' });
    }
    const result = accountData().deleteUser(req.user.id);
    ctx.auth.sessions.clearCookie(res);
    res.json({ ok: true, ...result });
  }));

  return { path: '/adults', router };
}
