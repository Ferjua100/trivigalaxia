// Reto diario: estado de hoy para el jugador (¿ya lo ha jugado?, su puntuación, cuándo se reinicia).
// La partida se crea en POST /api/games con mode 'daily'. La ruta es /api/daily-challenge porque
// /api/daily es la recompensa diaria y la ruleta (otra área).
import { Router } from 'express';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    res.json(ctx.services.dailyChallenge.status(req.user.id));
  });

  return { path: '/daily-challenge', router };
}
