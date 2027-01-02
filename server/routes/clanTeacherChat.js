// El chat del clan de la clase, para su profe (docs/CLAN.md §14 y §16.1): abrirlo y cerrarlo, leerlo entero, escribir, decidir y quién puede escribir.
// Cada ruta comprueba que la cuenta es de profe y que la clase es suya: la de otro «no existe», 404. Lo demás de la pestaña, en clanTeacher.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { pending } from '../services/clan/pending.js';
import { assertTeacher } from '../services/groups/common.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 120 };

export default function register(ctx) {
  const { clanChat, groups } = ctx.services;
  if (!clanChat) return undefined;
  const router = Router(), ruta = '/:id/clan';
  const mine = [ctx.auth.requireAuth, (req, res, next) => {
    assertTeacher(req.user);
    if (req.method !== 'GET') ctx.limiter.consume('clan-teacher-write', req.user.id, WRITE_LIMIT);
    groups.requireOwned(req.user.id, v.id(req.params.id, 'clase', { field: 'id' }));
    next();
  }];
  const later = () => { throw pending(); };

  router.post(`${ruta}/open`, mine, later);
  router.post(`${ruta}/close`, mine, later);
  router.get(`${ruta}/messages`, mine, later);
  router.post(`${ruta}/messages`, mine, later);
  router.post(`${ruta}/review`, mine, later);
  router.get(`${ruta}/students`, mine, later);
  router.patch(`${ruta}/students/:userId`, mine, later);
  return { path: '/groups', router };
}
