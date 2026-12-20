// Campaña: mapa galáctico con el progreso del jugador (niveles, estrellas, qué está abierto).
// Las partidas de Campaña se crean en POST /api/games con mode 'adventure'.
import { Router } from 'express';
import { v } from '../lib/validate.js';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    res.json(ctx.services.adventure.getMap(req.user.id));
  });

  router.get('/:packId', (req, res) => {
    const packId = v.string(req.params.packId, 'planeta', { min: 1, max: 40, field: 'packId' });
    res.json({ planet: ctx.services.adventure.getPlanet(req.user.id, packId) });
  });

  return { path: '/adventure', router };
}
