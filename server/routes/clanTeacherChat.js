// El chat del clan de la clase, para su profe (docs/CLAN.md §14 y §16.1): abrirlo y cerrarlo, leerlo entero, escribir, decidir y quién puede escribir.
// Cada ruta comprueba que la cuenta es de profe y que la clase es suya: la de otro «no existe», 404. Lo demás de la pestaña, en clanTeacher.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { assertTeacher } from '../services/groups/common.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 120 };

export default function register(ctx) {
  const { clanChat, clanChatTeacher, groups } = ctx.services;
  if (!clanChat || !clanChatTeacher) return undefined;
  const router = Router(), ruta = '/:id/clan';
  const mine = [ctx.auth.requireAuth, (req, res, next) => {
    assertTeacher(req.user);
    if (req.method !== 'GET') ctx.limiter.consume('clan-teacher-write', req.user.id, WRITE_LIMIT);
    groups.requireOwned(req.user.id, v.id(req.params.id, 'clase', { field: 'id' }));
    next();
  }];
  const groupId = (req) => Number(req.params.id);

  router.post(`${ruta}/open`, mine, (req, res) => { res.json({ chat: clanChat.open(groupId(req), v.oneOf(v.object(req.body).minutes, 'cuánto tiempo', [30, 60, 120, null], { field: 'minutes', default: null })) }); });
  router.post(`${ruta}/close`, mine, (req, res) => { res.json({ chat: clanChat.close(groupId(req), { stay: v.boolean(v.object(req.body).stay, 'Que no se abra', { field: 'stay', default: false }) }) }); });
  router.get(`${ruta}/messages`, mine, (req, res) => { res.json(clanChatTeacher.messages(req.user, groupId(req), { before: v.id(req.query.before, 'mensaje', { field: 'before', default: null }) })); });
  router.post(`${ruta}/messages`, mine, (req, res) => { res.json(clanChatTeacher.write(req.user, groupId(req), req.body)); });
  router.post(`${ruta}/review`, mine, (req, res) => { res.json(clanChatTeacher.review(req.user, groupId(req), req.body)); });
  router.get(`${ruta}/students`, mine, (req, res) => { res.json(clanChatTeacher.students(groupId(req))); });
  router.patch(`${ruta}/students/:userId`, mine, (req, res) => { res.json(clanChatTeacher.setStudent(groupId(req), v.id(req.params.userId, 'alumno', { field: 'userId' }), req.body)); });
  return { path: '/groups', router };
}
