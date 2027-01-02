// La pestaña «Clan» de cada clase, para su profe (docs/CLAN.md §14 y §16.1): prepararlo, encenderlo, apagarlo, el escudo y la votación. Lo del chat, en clanTeacherChat.js.
// Cada ruta comprueba que la cuenta es de profe y que la clase es suya: la de otro «no existe», 404.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { pending } from '../services/clan/pending.js';
import { assertTeacher } from '../services/groups/common.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 120 };

export default function register(ctx) {
  const { clan, groups } = ctx.services;
  if (!clan) return undefined;
  const router = Router(), ruta = '/:id/clan';
  const mine = [ctx.auth.requireAuth, (req, res, next) => {
    assertTeacher(req.user);
    if (req.method !== 'GET') ctx.limiter.consume('clan-teacher-write', req.user.id, WRITE_LIMIT);
    groups.requireOwned(req.user.id, v.id(req.params.id, 'clase', { field: 'id' }));
    next();
  }];
  const groupId = (req) => Number(req.params.id);

  router.get(ruta, mine, (req, res) => { res.json(clan.teacherView(req.user.id, groupId(req))); });
  router.post(ruta, mine, (req, res) => { res.json(clan.prepare(req.user.id, groupId(req), req.body)); });
  router.patch(ruta, mine, (req, res) => { res.json(clan.update(req.user.id, groupId(req), req.body)); });
  router.get(`${ruta}/vote`, mine, () => { throw pending(); });
  router.post(`${ruta}/vote`, mine, () => { throw pending(); });
  return { path: '/groups', router };
}
