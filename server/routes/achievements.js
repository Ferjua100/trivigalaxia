// Logros: lista con progreso y marcar los nuevos como vistos. Lógica en services/achievements.js.
import { Router } from 'express';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    res.json(ctx.services.achievements.list(req.user.id));
  });

  router.post('/seen', (req, res) => {
    res.json({ seen: ctx.services.achievements.markSeen(req.user.id) });
  });

  return { path: '/achievements', router };
}
