// Amigos: buscar por apodo, solicitudes y lista. Lógica en services/friends.js.
import { Router } from 'express';
import { ACCOUNT } from '../../shared/constants.js';
import { v } from '../lib/validate.js';

const SEARCH_LIMIT = { windowMs: 60_000, max: 40 };      // búsquedas por usuario y minuto
const REQUEST_LIMIT = { windowMs: 3_600_000, max: 40 };  // solicitudes enviadas por usuario y hora

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);
  const otherId = (req) => v.id(req.params.userId, 'jugador', { field: 'userId' });

  router.get('/', (req, res) => {
    res.json(ctx.services.friends.list(req.user.id));
  });

  router.get('/search', (req, res) => {
    ctx.limiter.consume('friends-search', req.user.id, SEARCH_LIMIT);
    const q = v.string(req.query.q, 'apodo', { min: 1, max: ACCOUNT.usernameMax, field: 'q' });
    res.json({ results: ctx.services.friends.search(req.user.id, q) });
  });

  router.post('/requests', (req, res) => {
    ctx.limiter.consume('friends-request', req.user.id, REQUEST_LIMIT, 'Has enviado muchas solicitudes. Espera un rato antes de enviar más.');
    const username = v.string(v.object(req.body).username, 'apodo', { min: 1, max: ACCOUNT.usernameMax, field: 'username' });
    res.json(ctx.services.friends.request(req.user.id, username));
  });

  router.post('/requests/:userId/accept', (req, res) => {
    res.json(ctx.services.friends.accept(req.user.id, otherId(req)));
  });

  router.post('/requests/:userId/reject', (req, res) => {
    res.json(ctx.services.friends.reject(req.user.id, otherId(req)));
  });

  router.delete('/requests/:userId', (req, res) => {
    res.json(ctx.services.friends.cancel(req.user.id, otherId(req)));
  });

  // Bloqueos (para cortar a quien molesta): lista, bloquear y desbloquear.
  router.get('/blocked', (req, res) => {
    res.json({ blocked: ctx.services.friends.blockedList(req.user.id) });
  });

  router.post('/:userId/block', (req, res) => {
    res.json(ctx.services.friends.block(req.user.id, otherId(req)));
  });

  router.delete('/:userId/block', (req, res) => {
    res.json(ctx.services.friends.unblock(req.user.id, otherId(req)));
  });

  router.delete('/:userId', (req, res) => {
    res.json(ctx.services.friends.remove(req.user.id, otherId(req)));
  });

  return { path: '/friends', router };
}
