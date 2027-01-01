// Zona de adultos: se entra con la contraseña de adultos de la instalación y, ya con sesión de adulto (cabecera
// X-Adult-Token), los ajustes sensibles de la cuenta y la pestaña «Cuentas». Lógica en services/adults.js,
// auth/adultPassword.js y services/accountData.js.
import { Router } from 'express';
import { ONLINE_PERMISSIONS } from '../../shared/constants.js';
import { AppError, errors } from '../lib/errors.js';
import { asyncHandler } from '../lib/http.js';
import { gameDay } from '../lib/dates.js';
import { v } from '../lib/validate.js';
import { ACCOUNT_SORTS, ADULT_RULES, ADULT_TOKEN_HEADER, DELETE_CONFIRM_WORD } from '../services/adults.js';

const SECRET_LIMIT = { windowMs: 900_000, max: 10 };          // comprobaciones de contraseña (borrar cuenta) por usuario
const BULK_DELETE_LIMIT = { windowMs: 600_000, max: 20 };     // borrados de la pestaña Cuentas por usuario cada 10 minutos

// Contraseñas nuevas de la pestaña Cuentas, por usuario cada 10 minutos: da para una clase entera a principio de curso.
const ACCOUNT_PASSWORD_LIMIT = { windowMs: 600_000, max: 60 };
const VIEW_PASSWORDS_LIMIT = { windowMs: 600_000, max: 120 }; // ver contraseñas (cada petición, sea de una o de una clase entera)
const CHECK_ACCOUNTS_LIMIT = { windowMs: 600_000, max: 300 }; // repasar la lista de cuentas nuevas: una vez por cada casilla que se retoca
const BULK_PASSWORDS_LIMIT = { windowMs: 600_000, max: 20 };  // crear en bloque: contraseñas o cuentas

// Rutas del sistema anterior (PIN de 4 cifras, puerta aritmética, restablecimiento con el código de recuperación y
// PIN maestro), retiradas por decisión del dueño: responden 410 Gone con un mensaje claro, con o sin sesión.
export const REMOVED_ROUTES = ['/gate', '/gate/answer', '/pin', '/pin/reset', '/pin/change'];
const gone = () => new AppError('gone', 'Esto ya no existe: la zona de adultos se abre ahora con la contraseña de adultos del juego.', 410, { reason: 'adult_pin_removed' });

export default function register(ctx) {
  const router = Router();
  const adults = () => ctx.services.adults;
  const accountData = () => ctx.services.accountData;

  for (const path of REMOVED_ROUTES) router.all(path, () => { throw gone(); });
  router.use(ctx.auth.requireAuth);

  const tokenOf = (req) => req.get(ADULT_TOKEN_HEADER);
  const sessionHash = (req) => req.session.tokenHash;

  /** Exige una sesión de adulto viva. Deja req.adult = { expiresAt, alive }. */
  function requireAdult(req, res, next) {
    req.adult = adults().requireSession(req.user.id, sessionHash(req), tokenOf(req));
    next();
  }

  // ───────────── entrada (sin sesión de adulto) ─────────────

  router.get('/status', (req, res) => {
    res.json(adults().status(req.user, sessionHash(req), tokenOf(req), { ip: req.ip }));
  });

  router.post('/unlock', asyncHandler(async (req, res) => {
    res.json(await adults().unlock(req.user, sessionHash(req), v.object(req.body).password, { ip: req.ip }));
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

  // Contraseña de adultos de TODA la instalación (no la de la cuenta del jugador: esa es POST /password).
  router.post('/adult-password', requireAdult, asyncHandler(async (req, res) => {
    const body = v.object(req.body);
    res.json(await adults().changePassword(req.user, tokenOf(req), { currentPassword: body.currentPassword, newPassword: body.newPassword }, { ip: req.ip }));
  }));

  // ───────────── pestaña «Cuentas»: cuentas de alumno de la instalación ─────────────

  router.get('/accounts', requireAdult, (req, res) => {
    const query = req.query;
    res.json(adults().listAccounts(req.user, {
      q: v.string(query.q, 'búsqueda', { max: 40, default: '', field: 'q' }),
      grade: v.int(query.grade, 'curso', { min: 1, max: 6, coerce: true, optional: true, field: 'grade' }),
      groupId: v.id(query.groupId, 'clase', { optional: true, field: 'groupId' }),
      sort: v.oneOf(query.sort, 'orden', Object.keys(ACCOUNT_SORTS), { default: 'name', field: 'sort' }),
      dir: v.oneOf(query.dir, 'sentido del orden', ['asc', 'desc'], { default: 'asc', field: 'dir' }),
      page: v.int(query.page, 'página', { min: 1, max: 100_000, coerce: true, default: 1, field: 'page' }),
      pageSize: v.int(query.pageSize, 'cuentas por página', { min: 1, max: ADULT_RULES.accountsPageMax, coerce: true, default: ADULT_RULES.accountsPageDefault, field: 'pageSize' }),
    }));
  });

  router.post('/accounts/delete', requireAdult, (req, res) => {
    const body = v.object(req.body);
    const userIds = v.array(body.userIds, 'cuentas', { min: 1, max: ADULT_RULES.accountsDeleteMax, unique: true, field: 'userIds', of: (x, n) => v.id(x, n, { coerce: false, field: 'userIds' }) });
    v.check(body.confirm === DELETE_CONFIRM_WORD, `Para confirmar, escribe ${DELETE_CONFIRM_WORD}.`, 'confirm');
    ctx.limiter.consume('adults-accounts-delete', req.user.id, BULK_DELETE_LIMIT);
    res.json(adults().deleteAccounts(req.user, userIds));
  });

  // Contraseña nueva para un alumno que la ha olvidado (docs/CONTROL.md §1.5).
  router.post('/accounts/:id/password', requireAdult, asyncHandler(async (req, res) => {
    const accountId = v.id(req.params.id, 'cuenta', { field: 'id' });
    ctx.limiter.consume('adults-account-password', req.user.id, ACCOUNT_PASSWORD_LIMIT);
    res.json(await adults().resetPassword(req.user, accountId, v.object(req.body).newPassword, { ip: req.ip, alive: req.adult.alive }));
  }));

  // Contraseñas que ha puesto un adulto: se piden por POST (los ids no quedan en ninguna dirección) y no se guardan en caché.
  const passwordIds = (req) => v.array(v.object(req.body).userIds, 'cuentas', { min: 1, max: ADULT_RULES.passwordsMax, unique: true, field: 'userIds', of: (x, n) => v.id(x, n, { coerce: false, field: 'userIds' }) });

  router.post('/accounts/passwords/view', requireAdult, (req, res) => {
    const userIds = passwordIds(req);
    ctx.limiter.consume('adults-passwords-view', req.user.id, VIEW_PASSWORDS_LIMIT);
    res.set('Cache-Control', 'no-store').json(adults().readPasswords(req.user, userIds));
  });

  // Tarjetas de acceso: contraseña al azar para quienes no tienen una que se pueda ver. La respuesta no las lleva.
  router.post('/accounts/passwords', requireAdult, asyncHandler(async (req, res) => {
    const userIds = passwordIds(req);
    ctx.limiter.consume('adults-passwords-create', req.user.id, BULK_PASSWORDS_LIMIT);
    res.set('Cache-Control', 'no-store').json(await adults().createPasswords(req.user, userIds, { ip: req.ip, alive: req.adult.alive }));
  }));

  // Cuentas nuevas para toda una clase: primero se repasa la lista (no guarda nada) y luego se crean todas o ninguna.
  const newAccount = (row, name) => {
    const { LIMITS } = adults().newAccounts, body = v.object(row, name, { field: 'accounts' });
    const text = (key, max) => v.string(body[key], name, { trim: key !== 'password', max, default: '', field: 'accounts' });
    return { alias: text('alias', 200).replace(/\s+/g, ' '), username: text('username', LIMITS.username), password: text('password', LIMITS.password) };
  };
  const newAccountsOf = (body, opts) => v.array(body.accounts, 'cuentas', { min: 1, max: adults().newAccounts.LIMITS.accounts, field: 'accounts', of: newAccount, ...opts });

  router.post('/accounts/new/check', requireAdult, (req, res) => {
    const body = v.object(req.body), groupId = v.id(body.groupId, 'clase', { field: 'groupId' });
    const accounts = newAccountsOf(body, { optional: true });
    const text = accounts ? undefined : v.string(body.text, 'lista', { max: adults().newAccounts.LIMITS.text, field: 'text' });
    ctx.limiter.consume('adults-accounts-check', req.user.id, CHECK_ACCOUNTS_LIMIT);
    res.set('Cache-Control', 'no-store').json(adults().newAccounts.check(req.user, { groupId, text, accounts }));
  });

  router.post('/accounts/new', requireAdult, asyncHandler(async (req, res) => {
    const body = v.object(req.body), groupId = v.id(body.groupId, 'clase', { field: 'groupId' });
    const grade = v.int(body.grade, 'curso', { min: 1, max: 6, optional: true, field: 'grade' });
    const accounts = newAccountsOf(body);
    ctx.limiter.consume('adults-accounts-new', req.user.id, BULK_PASSWORDS_LIMIT);
    res.json(await adults().newAccounts.create(req.user, { groupId, grade, accounts }, { alive: req.adult.alive }));
  }));

  router.post('/recovery-code', requireAdult, asyncHandler(async (req, res) => {
    // El código anterior deja de valer; este se enseña una sola vez.
    res.json({ recoveryCode: await ctx.auth.newRecoveryCode(req.user.id) });
  }));

  router.post('/password', requireAdult, asyncHandler(async (req, res) => {
    const newPassword = ctx.auth.parsePassword(v.object(req.body).newPassword, 'contraseña nueva', 'newPassword');
    if (!(await ctx.auth.setPassword(req.user.id, newPassword))) throw errors.conflict('La contraseña de esta cuenta acaba de cambiar por otro lado, así que no se ha cambiado otra vez.');
    // Los demás dispositivos tienen que volver a entrar; este sigue dentro.
    ctx.auth.sessions.destroyOthers(req.user.id, sessionHash(req));
    res.json({ ok: true });
  }));

  router.get('/learning', requireAdult, (req, res) => {
    res.json(adults().learning(req.user));
  });

  router.get('/export', requireAdult, (req, res) => {
    const filename = `multigalaxia-datos-${gameDay(ctx.now())}.json`;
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
