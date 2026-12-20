// Recompensa diaria y ruleta. Lógica en services/daily.js.
import { Router } from 'express';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    res.json(ctx.services.daily.state(req.user));
  });

  router.post('/claim', (req, res) => {
    res.json(ctx.services.daily.claim(req.user.id));
  });

  router.post('/wheel/spin', (req, res) => {
    res.json(ctx.services.daily.spin(req.user.id));
  });

  return { path: '/daily', router };
}
