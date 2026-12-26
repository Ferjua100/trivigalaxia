// Emotes: cuáles tiene, su rueda y lo que le falta para los demás. Lógica en services/emotes.js. Se compran por /api/shop/buy.
import { Router } from 'express';
import { EMOTES, WHEEL_SIZE } from '../../shared/emotes.js';
import { v } from '../lib/validate.js';

const parseIds = (body, limits) => v.array(v.object(body).ids, 'emotes', { field: 'ids', unique: true, ...limits, of: (id, name) => v.string(id, name, { min: 1, max: 40, field: 'ids' }) });

export default function register(ctx) {
  const router = Router();
  const { emotes } = ctx.services;
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => { res.json(emotes.list(req.user)); });

  router.put('/wheel', (req, res) => { res.json(emotes.setWheel(req.user.id, parseIds(req.body, { min: WHEEL_SIZE, max: WHEEL_SIZE }))); });

  // Ya se le han celebrado. Devuelve lo que quede por celebrar (otra pestaña puede haberse adelantado).
  router.post('/seen', (req, res) => { res.json(emotes.markSeen(req.user.id, parseIds(req.body, { max: EMOTES.length }))); });

  return { path: '/emotes', router };
}
