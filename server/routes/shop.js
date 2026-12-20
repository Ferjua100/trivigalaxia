// Tienda: catálogo con el estado del jugador y compras. Lógica en services/shop.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { MAX_POWERUP_QTY, SHOP_KINDS } from '../services/shop.js';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    res.json(ctx.services.shop.catalog(req.user));
  });

  router.post('/buy', (req, res) => {
    const body = v.object(req.body);
    const kind = v.oneOf(body.kind, 'tipo', SHOP_KINDS, { field: 'kind' });
    const id = v.string(body.id, 'artículo', { min: 1, max: 40, field: 'id' });
    const qty = v.int(body.qty, 'cantidad', { min: 1, max: MAX_POWERUP_QTY, default: 1, field: 'qty' });
    res.json(ctx.services.shop.buy(req.user.id, { kind, id, qty }));
  });

  return { path: '/shop', router };
}
