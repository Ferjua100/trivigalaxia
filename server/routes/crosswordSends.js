// Crucigramas entre amigos (docs/CRUCIGRAMAS.md §6.7): enviar, bandeja y gestos. Lógica en services/crosswordSends.js.
// Se monta antes que routes/crosswords.js (orden alfabético), que tiene el resto de /api/crosswords.
import { Router } from 'express';
import { SEND_GESTURES } from '../../shared/crosswords.js';
import { v } from '../lib/validate.js';

const CHANGES = { windowMs: 60_000, max: 30 };        // envíos, gestos y descartes por jugador y minuto

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);
  const sends = () => ctx.services.crosswordSends;
  const sendId = (req) => v.id(req.params.id, 'envío', { field: 'id' });
  const limit = (req) => ctx.limiter.consume('crossword-sends', req.user.id, CHANGES);

  router.get('/', (req, res) => { res.json(sends().list(req.user)); });

  router.post('/', (req, res) => {
    limit(req);
    const body = v.object(req.body);
    res.json(sends().send(req.user, v.string(body.play, 'crucigrama', { field: 'play', min: 3, max: 40 }), v.id(body.to, 'amigo', { field: 'to' })));
  });

  router.post('/seen', (req, res) => { res.json(sends().markSeen(req.user)); });

  router.post('/:id/gesture', (req, res) => {
    limit(req);
    res.json(sends().gesture(req.user, sendId(req), v.int(v.object(req.body).i, 'gesto', { field: 'i', min: 0, max: SEND_GESTURES.length - 1 })));
  });

  router.delete('/:id', (req, res) => {
    limit(req);
    res.json(sends().discard(req.user, sendId(req)));
  });

  return { path: '/crosswords/sends', router };
}
