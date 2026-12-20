// Estadísticas personales del jugador. Lógica en services/stats.js.
import { Router } from 'express';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    res.json(ctx.services.stats.forUser(req.user));
  });

  return { path: '/stats', router };
}
