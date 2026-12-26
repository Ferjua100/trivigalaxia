// Ajedrez (docs/AJEDREZ.md §8.3): lecciones, retos y partidas guardadas. Lógica en services/chess.js; las mesas van por WebSocket.
//
//   GET  /api/classics/chess/content                    { groups, lessons, batch, mate, cometela }: lo de content/ajedrez/, tal cual. Con ETag y una hora de caché
//   GET  /api/classics/chess/me                         { games: [las 20 últimas], open, learned: [ids], stats: { games, lessons, mates, takes } }
//   GET  /api/classics/chess/games/:id                  una partida suya, con `moves` · 404 si es de otra persona
//   POST /api/classics/chess/games/:id/reviewed         { first }     al llegar al final repasando
//   POST /api/classics/chess/learned { id, answers }    { first, rewards }     `answers`: una lista por paso; un reto es un solo paso. 400 si no lo resuelve
//
// Todo lo que sale es de quien pregunta. Con el ajedrez apagado, las lecciones y los retos también lo están (403, `reason: 'mode_off'`); las partidas siguen siendo suyas.
// Quien no tiene permiso para jugar en línea sí puede hacer lecciones y retos: no hay nadie al otro lado.
import { Router } from 'express';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';

const LEARN_LIMIT = Object.freeze({ windowMs: 60_000, max: 30 });

export default function register(ctx) {
  const { chess, control } = ctx.services;
  if (!chess) return undefined;      // servidor de pruebas con solo la base
  const router = Router();
  router.use(ctx.auth.requireAuth);
  const gameId = (req) => v.string(req.params.id, 'partida', { min: 1, max: 80, field: 'id' });
  const assertOn = () => { control.assertMode('classics'); control.assertMode('chess'); };

  router.get('/content', (req, res) => {
    assertOn();
    const text = chess.content();
    if (!text) throw errors.notFound('Las lecciones no están disponibles.');
    res.set('Cache-Control', 'private, max-age=3600').type('json').send(text);      // el ETag lo pone express
  });

  router.get('/me', (req, res) => { res.json(chess.mine(req.user)); });

  router.get('/games/:id', (req, res) => { res.json(chess.game(req.user.id, gameId(req))); });

  router.post('/games/:id/reviewed', (req, res) => { res.json(chess.review(req.user.id, gameId(req))); });

  router.post('/learned', (req, res) => {
    assertOn();
    ctx.limiter.consume('chess-learned', req.user.id, LEARN_LIMIT, '¡Qué deprisa! Espera un poquito y sigue.');
    const body = v.object(req.body);
    res.json(chess.learn(req.user.id, v.string(body.id, 'lección', { min: 1, max: 40, field: 'id' }), body.answers));
  });

  return { path: '/classics/chess', router };
}
