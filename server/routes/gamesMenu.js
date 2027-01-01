// El mapa de juegos (docs/MAPA-JUEGOS.md §4). Lógica en services/gamesMenu.js; leerlo va en GET /api/me → notices.gamesMenu.
//
//   PUT    /api/games-menu/favorites { gameId, on }              { gamesMenu }
//   POST   /api/games-menu/visit { gameId, inside? }             { gamesMenu }
//   GET    /api/games-menu/featured                    (profe)   { classes }
//   PUT    /api/games-menu/featured/:groupId { gameId, days? }   (profe) { classes }
//   DELETE /api/games-menu/featured/:groupId           (profe)   { classes }
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { assertTeacher } from '../services/groups/common.js';

const WRITE_LIMIT = Object.freeze({ windowMs: 60_000, max: 120 });

export default function register(ctx) {
  const { gamesMenu } = ctx.services;
  if (!gamesMenu) return undefined;      // servidor de pruebas con solo la base
  const router = Router();
  router.use(ctx.auth.requireAuth);
  router.use((req, res, next) => {
    if (req.method !== 'GET') ctx.limiter.consume('games-menu', req.user.id, WRITE_LIMIT);
    next();
  });

  router.put('/favorites', (req, res) => { res.json({ gamesMenu: gamesMenu.setFavorite(req.user, v.object(req.body)) }); });
  router.post('/visit', (req, res) => { res.json({ gamesMenu: gamesMenu.visit(req.user, v.object(req.body)) }); });

  router.use('/featured', (req, res, next) => { assertTeacher(req.user); next(); });
  const groupId = (req) => v.id(req.params.groupId, 'clase', { field: 'groupId' });
  router.get('/featured', (req, res) => { res.json({ classes: gamesMenu.classes(req.user) }); });
  router.put('/featured/:groupId', (req, res) => { res.json({ classes: gamesMenu.feature(req.user, groupId(req), v.object(req.body)) }); });
  router.delete('/featured/:groupId', (req, res) => { res.json({ classes: gamesMenu.unfeature(req.user, groupId(req)) }); });

  return { path: '/games-menu', router };
}
