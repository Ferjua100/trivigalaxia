// Perfil público de un jugador (nada sensible). Lógica en services/profile.js.
import { Router } from 'express';
import { ACCOUNT } from '../../shared/constants.js';
import { v } from '../lib/validate.js';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/:username', (req, res) => {
    const username = v.string(req.params.username, 'apodo', { min: 1, max: ACCOUNT.usernameMax, field: 'username' });
    res.json({ profile: ctx.services.profile.get(req.user, username) });
  });

  return { path: '/profile', router };
}
