// Inventario / colección: cosméticos, comodines y cofres del jugador; equipar y abrir cofres.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { ITEM_KINDS } from '../services/shop.js';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    const { shop, inventory, chests, access } = ctx.services;
    const items = shop.itemsFor(req.user);
    res.json({
      equipped: req.user.equipped,
      items,
      counts: Object.fromEntries(ITEM_KINDS.map((kind) => [kind, { owned: items[kind].filter(access.isOwn).length, total: items[kind].length }])),
      powerups: inventory.getPowerups(req.user.id),
      chests: chests.listPending(req.user.id),
    });
  });

  router.post('/equip', (req, res) => {
    const body = v.object(req.body);
    const kind = v.oneOf(body.kind, 'tipo', ITEM_KINDS, { field: 'kind' });
    const id = v.string(body.id, 'objeto', { min: 1, max: 40, field: 'id' });
    res.json({ equipped: ctx.services.inventory.equip(req.user.id, kind, id) });
  });

  router.post('/chests/:id/open', (req, res) => {
    const chestId = v.id(req.params.id, 'cofre', { field: 'id' });
    res.json(ctx.services.chests.open(req.user.id, chestId));
  });

  return { path: '/inventory', router };
}
