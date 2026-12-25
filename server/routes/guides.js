// Guías: cuáles tiene, cuál le acompaña y lo que le falta para los demás. Lógica en services/guides.js. Se compra por /api/shop/buy.
import { Router } from 'express';
import { GUIDES } from '../../shared/guides.js';
import { v } from '../lib/validate.js';

export default function register(ctx) {
  const router = Router();
  const { guides } = ctx.services;
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => { res.json(guides.list(req.user)); });

  router.post('/choose', (req, res) => {
    const id = v.string(v.object(req.body).id, 'guía', { min: 1, max: 40, field: 'id' });
    res.json(guides.choose(req.user.id, id));
  });

  // Ya se le han celebrado. Devuelve lo que quede por celebrar (otra pestaña puede haberse adelantado).
  router.post('/seen', (req, res) => {
    const ids = v.array(v.object(req.body).ids, 'guías', { field: 'ids', max: GUIDES.length, unique: true, of: (id, name) => v.string(id, name, { min: 1, max: 40, field: 'ids' }) });
    res.json(guides.markSeen(req.user.id, ids));
  });

  return { path: '/guides', router };
}
