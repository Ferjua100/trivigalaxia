// Mensajes secretos (docs/CRUCIGRAMAS.md §12): escribir, vista previa, enviar, «Esto no me ha gustado» y volver a recibir de alguien, y lo que ve el profe en «Mis clases».
// Lógica en services/crosswordMessages.js y services/messageReviews.js. Se monta antes que routes/crosswords.js y routes/groups.js (orden alfabético).
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { assertTeacher } from '../services/groups/common.js';

// Por jugador y minuto. Montar uno cuesta unos milisegundos de servidor; probar textos a ver cuál cuela, también se frena aquí.
const PREVIEWS = { windowMs: 60_000, max: 30 };
const SENDS = { windowMs: 60_000, max: 10 };
const REPORTS = { windowMs: 60_000, max: 20 };
const TEACHER_WRITES = { windowMs: 60_000, max: 120 };
const TEXT_MAX = 400;      // lo que se admite; el filtro busca en todo si pide ayuda, y lo demás, en los primeros 120

/** @param {any} ctx */
export default function register(ctx) {
  const messages = () => ctx.services.crosswordMessages;
  const mapOf = (body) => (body.map === undefined || body.map === null ? null : v.string(body.map, 'fondo', { field: 'map', min: 1, max: 40 }));

  const player = Router();
  player.use(ctx.auth.requireAuth);

  player.get('/', (req, res) => { res.json(messages().options(req.user)); });

  player.post('/preview', (req, res) => {
    ctx.limiter.consume('message-preview', req.user.id, PREVIEWS);
    const body = v.object(req.body);
    // sin mínimo: un texto vacío lo contesta el filtro, con su aviso
    res.json(messages().preview(req.user, { to: v.id(body.to, 'amigo', { field: 'to' }), text: v.string(body.text, 'mensaje', { field: 'text', min: 0, max: TEXT_MAX }), map: mapOf(body) }));
  });

  player.post('/', (req, res) => {
    ctx.limiter.consume('message-send', req.user.id, SENDS);
    const body = v.object(req.body);
    res.json(messages().send(req.user, { token: v.string(body.token, 'vista previa', { field: 'token', min: 8, max: 80 }), map: mapOf(body) }));
  });

  player.post('/:id/report', (req, res) => {
    ctx.limiter.consume('message-report', req.user.id, REPORTS);
    res.json(messages().report(req.user, v.id(req.params.id, 'envío', { field: 'id' })));
  });

  player.delete('/quiet/:userId', (req, res) => {
    ctx.limiter.consume('message-report', req.user.id, REPORTS);
    res.json(messages().endQuiet(req.user, v.id(req.params.userId, 'amigo', { field: 'userId' })));
  });

  // ───────── profe ─────────
  // El permiso va en cada ruta y no con router.use(): este router se monta en /groups antes que el de «Mis clases», y por él pasan
  // también las peticiones de los alumnos ('/mine', '/join').

  const teacher = Router();
  const reviews = () => ctx.services.messageReviews;
  const only = [ctx.auth.requireAuth, (req, res, next) => {
    assertTeacher(req.user);
    if (req.method !== 'GET') ctx.limiter.consume('groups-write', req.user.id, TEACHER_WRITES);
    next();
  }];
  const groupId = (req) => v.id(req.params.id, 'clase', { field: 'id' });
  const messageId = (req) => v.id(req.params.messageId, 'mensaje', { field: 'messageId' });
  const studentId = (req, field) => v.id(req.params[field], 'alumno', { field });

  teacher.get('/:id/messages', only, (req, res) => { res.json(reviews().overview(req.user.id, groupId(req))); });

  teacher.get('/:id/messages/:a/:b', only, (req, res) => {
    const before = req.query.before === undefined ? null : v.id(req.query.before, 'mensaje', { field: 'before' });
    res.json(reviews().conversation(req.user.id, groupId(req), studentId(req, 'a'), studentId(req, 'b'), before));
  });

  teacher.post('/:id/messages/:messageId/reviewed', only, (req, res) => { res.json(reviews().review(req.user.id, groupId(req), messageId(req))); });

  teacher.delete('/:id/messages/:messageId', only, (req, res) => { res.json(reviews().remove(req.user.id, groupId(req), messageId(req))); });

  teacher.put('/:id/members/:userId/messages', only, (req, res) => {
    res.json(reviews().setStopped(req.user.id, groupId(req), studentId(req, 'userId'), v.boolean(v.object(req.body).stopped, 'mensajes parados', { field: 'stopped' })));
  });

  return [{ path: '/crosswords/messages', router: player }, { path: '/groups', router: teacher }];
}
