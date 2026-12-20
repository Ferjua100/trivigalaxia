// Clasificaciones por tipo (xp, weekly, trophies, daily) y ámbito (global o amigos).
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { LEADERBOARD_SCOPES, LEADERBOARD_TYPES } from '../services/leaderboards.js';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  const scopeOf = (req) => v.oneOf(req.query.scope, 'ámbito', LEADERBOARD_SCOPES, { default: 'global', field: 'scope' });

  router.get('/', (req, res) => {
    res.json(ctx.services.leaderboards.overview(req.user, { scope: scopeOf(req) }));
  });

  router.get('/:type', (req, res) => {
    const type = v.oneOf(req.params.type, 'clasificación', LEADERBOARD_TYPES, { field: 'type' });
    const day = v.string(req.query.day, 'día', { optional: true, max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/, patternMessage: 'El día debe tener la forma AAAA-MM-DD.', field: 'day' });
    res.json(ctx.services.leaderboards.get(req.user, type, { scope: scopeOf(req), day }));
  });

  return { path: '/leaderboards', router };
}
