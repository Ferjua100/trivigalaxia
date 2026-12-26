// Clásicos (docs/CLASICOS.md §8.3): mis partidas, el repaso y el reverso. Lógica en services/classics.js; las mesas van por WebSocket.
//
//   GET  /api/classics/me                          { games, last, calc, backs, back }
//   POST /api/classics/review { key, value }       { right, result, trick, gone } · 404 si ya no está en su lista
//   POST /api/classics/back { id }                 { back } · 409 `not_owned` si aún no lo tiene
//
// Todo lo que sale es de quien pregunta. Con el juego apagado siguen valiendo: son sus datos.
import { Router } from 'express';
import { CLASSIC_GAMES } from '../../shared/clasicos/online.js';
import { v } from '../lib/validate.js';

const REVIEW_LIMIT = Object.freeze({ windowMs: 60_000, max: 60 });

export default function register(ctx) {
  const { classics } = ctx.services;
  // La clave va SIEMPRE, aunque valga null: el portal espera a tener la de todos los juegos (noticesReady(), en public/js/core/games.js).
  // null: en este servidor no hay Clásicos, y no sale en el portal.
  ctx.registry.addMeNotice('classics', (user) => (classics ? { games: Object.keys(CLASSIC_GAMES), table: ctx.services.tableRooms?.tableOf(user.id) ?? null } : null));

  if (!classics) return undefined;      // servidor de pruebas con solo la base
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/me', (req, res) => { res.json(classics.mine(req.user)); });

  router.post('/review', (req, res) => {
    const answer = classics.parseReview(v.object(req.body));
    ctx.limiter.consume('classics-review', req.user.id, REVIEW_LIMIT, '¡Qué deprisa! Espera un poquito y sigue.');
    res.json(classics.review(req.user.id, answer));
  });

  router.post('/back', (req, res) => { res.json(classics.chooseBack(req.user.id, v.string(v.object(req.body).id, 'reverso', { min: 1, max: 40, field: 'id' }))); });

  return { path: '/classics', router };
}
