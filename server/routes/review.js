// Repaso: cuántas preguntas falladas tiene pendientes el jugador, por planeta.
// La partida de repaso se crea en POST /api/games con mode 'review'.
import { Router } from 'express';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    res.json(ctx.services.review.summary(req.user.id));
  });

  return { path: '/review', router };
}
