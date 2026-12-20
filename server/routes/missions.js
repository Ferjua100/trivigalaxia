// Misiones diarias y semanales: listar y recoger premios. Lógica en services/missions.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    res.json(ctx.services.missions.list(req.user.id));
  });

  router.post('/claim-all', (req, res) => {
    res.json(ctx.services.missions.claimAll(req.user.id));
  });

  router.post('/:id/claim', (req, res) => {
    const id = v.string(req.params.id, 'misión', { min: 1, max: 40, pattern: /^[a-z0-9-]+$/, field: 'id' });
    res.json(ctx.services.missions.claim(req.user.id, id));
  });

  return { path: '/missions', router };
}
