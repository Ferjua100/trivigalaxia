// Panel del profe (docs/CONTROL.md): interruptores del juego (services/control.js), paquetes de los profes en la tienda
// (services/customPacks.js) y premios: monedas (services/teacherGifts.js) y ayudas de crucigramas (services/teacherHelps.js).
import { Router } from 'express';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { assertTeacher } from '../services/groups/common.js';

/** También el de las rutas de routes/questionReports.js. */
export const WRITE_LIMIT = { windowMs: 60_000, max: 120 }; // cambios por usuario y minuto
export const TEACHER_ONLY = 'El Panel del profe es para profes. La cuenta de profe se activa en la Zona de adultos.';

export default function register(ctx) {
  const router = Router();
  const { control } = ctx.services;
  router.use(ctx.auth.requireAuth);
  // En CADA petición: la cuenta puede haber dejado de ser de profe.
  router.use((req, res, next) => {
    assertTeacher(req.user, TEACHER_ONLY);
    if (req.method !== 'GET') ctx.limiter.consume('teacher-write', req.user.id, WRITE_LIMIT);
    next();
  });

  router.get('/control', (req, res) => {
    res.json(control.panel(req.user.id));
  });

  router.patch('/control', (req, res) => {
    control.update(req.user.id, v.object(req.body));
    res.json(control.panel(req.user.id));
  });

  // Encender o apagar un paquete que ya ha estado en la tienda, sea de quien sea.
  router.patch('/store-packs/:id', (req, res) => {
    const id = v.id(req.params.id, 'paquete', { field: 'id' });
    const on = v.boolean(v.object(req.body).on, 'en la tienda', { field: 'on' });
    res.json({ pack: ctx.services.customPacks.switchStore(req.user.id, id, on) });
  });

  router.get('/gifts', (req, res) => {
    const groupId = v.id(req.query.groupId, 'clase', { field: 'groupId' });
    // En dos listas: una pestaña con la versión anterior solo sabe pintar las monedas.
    res.json({ gifts: ctx.services.teacherGifts.list(req.user.id, groupId), helps: ctx.services.teacherHelps.list(req.user.id, groupId) });
  });

  // Con `help`, ayudas de crucigramas; sin él, monedas. Nunca las dos cosas en un envío.
  router.post('/gifts', (req, res) => {
    const { teacherGifts, teacherHelps } = ctx.services;
    const body = v.object(req.body);
    if (body.help !== undefined && body.coins !== undefined) throw errors.validation('Elige monedas o ayudas, no las dos cosas.', { field: 'help' });
    res.json((body.help === undefined ? teacherGifts : teacherHelps).send(req.user.id, body));
  });

  return { path: '/teacher', router };
}
