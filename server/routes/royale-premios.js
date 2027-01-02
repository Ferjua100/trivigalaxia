// Operation Royale en línea · qué ha pasado con una batalla (docs/ROYALE-EN-LINEA.md §10). Lo mira la pantalla al acabar, y se cobra con la partida, como todo lo demás.
//
//   GET /api/royale/encargos?sala=   { encargos: [{ id, tipo, … }], nada?: 'llenas' | 'noVale' | 'sinAcabar' }    encargos: los que aún no ha cobrado · nada: esa batalla no da nada, y por qué
//                                    mazo?: { carta } | { guerra: true } | { liga: true }   no le ha dejado entrar en esa sala, y por qué
import { Router } from 'express';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);
  router.get('/', (req, res) => {
    ctx.limiter.consume('royale-encargos', req.user.id, { windowMs: 60_000, max: 90 });
    const sala = typeof req.query.sala === 'string' ? req.query.sala.slice(0, 60) : '';
    res.json(ctx.services.royaleLinea.premios.deSala(req.user.id, sala));
  });
  return { path: '/royale/encargos', router };
}
