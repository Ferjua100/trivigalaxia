// El propio jugador: estado completo para la pantalla principal, ajustes, curso, marcas y contraseña.
import { Router } from 'express';
import { errors } from '../lib/errors.js';
import { asyncHandler } from '../lib/http.js';
import { v } from '../lib/validate.js';
import { gameDay, gameWeek, msUntilNextGameDay, toIso } from '../lib/dates.js';
import { CLIENT_FLAGS } from '../services/users.js';

export default function register(ctx) {
  const router = Router();
  const { users } = ctx.services;
  const { requireAuth, optionalAuth } = ctx.auth;
  // GET /api/me?optional=1 admite no tener sesión (200 con user null, sin 401 en la consola del invitado).
  // Todo lo demás, y GET /api/me sin el parámetro, exige sesión como siempre.
  router.use((req, res, next) => {
    const optional = req.method === 'GET' && req.path === '/' && (req.query.optional === '1' || req.query.optional === 'true');
    return (optional ? optionalAuth : requireAuth)(req, res, next);
  });

  // Todo lo que necesita la pantalla principal en una sola llamada. `notices` lo rellenan las áreas
  // con ctx.registry.addMeNotice(); `newDay` solo viene en la primera petición autenticada de cada día.
  router.get('/', (req, res) => {
    const now = ctx.now();
    if (!req.user) {
      // Solo con ?optional=1 (el middleware de arriba deja pasar sin sesión únicamente en ese caso).
      return res.json({
        user: null,
        notices: {},
        control: ctx.services.control.view(),
        newDay: null,
        day: gameDay(now),
        week: gameWeek(now),
        nextDayInMs: msUntilNextGameDay(now),
        serverTime: toIso(now),
      });
    }
    return res.json({
      user: users.toMe(req.user),
      notices: ctx.registry.collectMeNotices(req.user),
      control: ctx.services.control.view(), // lo que el profe tiene apagado para todos (docs/CONTROL.md)
      newDay: users.toNewDay(req.loginDay),
      day: gameDay(now),
      week: gameWeek(now),
      nextDayInMs: msUntilNextGameDay(now),
      serverTime: toIso(now),
    });
  });

  router.patch('/settings', (req, res) => {
    // Una dificultad apagada no se puede elegir; la que ya tenía guardada no molesta aunque venga con otros ajustes.
    const difficulty = req.body?.difficulty;
    if (difficulty !== req.user.settings.difficulty) ctx.services.control.assertDifficulty(difficulty);
    res.json({ settings: users.updateSettings(req.user.id, req.body) });
  });

  router.patch('/grade', (req, res) => {
    const grade = v.int(v.object(req.body).grade, 'curso', { min: 1, max: 6, field: 'grade' });
    res.json({ grade: users.setGrade(req.user.id, grade) });
  });

  router.post('/flags', (req, res) => {
    const body = v.object(req.body);
    const key = v.oneOf(body.key, 'marca', CLIENT_FLAGS, { field: 'key' });
    const value = v.boolean(body.value, 'valor', { field: 'value' });
    res.json({ flags: users.setFlag(req.user.id, key, value) });
  });

  // Premios de su profe que ya ha visto: monedas (`ids`, de notices.gifts) y ayudas de crucigramas (`helpIds`, de notices.helpGifts).
  router.post('/gifts/seen', (req, res) => {
    const { teacherGifts, teacherHelps } = ctx.services;
    const body = v.object(req.body);
    const list = (field) => v.array(body[field], 'avisos', { field, max: teacherGifts.NOTICES_MAX * 2, unique: true, of: (id, name) => v.id(id, name, { field }) });
    const helpIds = body.helpIds === undefined ? [] : list('helpIds');
    const ids = body.ids === undefined && helpIds.length ? [] : list('ids');
    teacherHelps.markSeen(req.user.id, helpIds);
    res.json(teacherGifts.markSeen(req.user.id, ids));
  });

  // La novedad del Camino de niveles (notices.levelNews) ya se ha enseñado. Sin cuerpo; repetirlo no falla.
  router.post('/level-news/seen', (req, res) => {
    res.json(ctx.services.progression.markLevelNewsSeen(req.user.id));
  });

  router.post('/password', asyncHandler(async (req, res) => {
    ctx.limiter.consume('password-user', req.user.id, ctx.config.RATE_LIMIT_RULES.passwordUser);
    const body = v.object(req.body);
    const currentPassword = v.string(body.currentPassword, 'contraseña actual', { trim: false, max: 200, field: 'currentPassword' });
    const newPassword = ctx.auth.parsePassword(body.newPassword, 'contraseña nueva', 'newPassword');
    const { passwordHash } = users.getAuthById(req.user.id);
    const wrong = () => errors.validation('La contraseña actual no es correcta.', { field: 'currentPassword' });
    if (!(await ctx.auth.passwords.verify(currentPassword, passwordHash))) throw wrong();
    // Si un adulto le ha puesto otra mientras tanto, la que escribió como actual ya no lo es: vale la del adulto.
    if (!(await ctx.auth.setPassword(req.user.id, newPassword, passwordHash))) throw wrong();
    // Las demás sesiones (otros dispositivos) se cierran; esta sigue abierta.
    ctx.auth.sessions.destroyOthers(req.user.id, req.session.tokenHash);
    res.json({ ok: true });
  }));

  return { path: '/me', router };
}
