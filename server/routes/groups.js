// «Mis clases» (docs/CLASES.md): grupos del profe, deberes y seguimiento, y la parte del alumno.
// La lógica está en services/groups.js, homework.js, groupProgress.js, groupCalc.js (el cálculo mental de los clásicos) y chess.js (el ajedrez).
// OJO con el orden: 'mine', 'join', 'homework' y 'waiting' van ANTES de '/:id'.
import { Router } from 'express';
import { GROUPS } from '../../shared/constants.js';
import { v } from '../lib/validate.js';
import { PROGRESS_DAYS } from '../services/groupProgress.js';
import { assertTeacher } from '../services/groups/common.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 120 }; // cambios por usuario y minuto

export default function register(ctx) {
  const router = Router();
  const groups = () => ctx.services.groups;
  const homework = () => ctx.services.homework;
  const progress = () => ctx.services.groupProgress;
  router.use(ctx.auth.requireAuth);
  router.use((req, res, next) => {
    if (req.method !== 'GET') ctx.limiter.consume('groups-write', req.user.id, WRITE_LIMIT);
    next();
  });

  const groupId = (req) => v.id(req.params.id, 'clase', { field: 'id' });
  const homeworkId = (req) => v.id(req.params.id, 'deberes', { field: 'id' });
  const memberId = (req) => v.id(req.params.userId, 'alumno', { field: 'userId' });
  function daysOf(req) {
    const raw = req.query.days;
    return v.oneOf(raw === undefined || raw === 'all' ? raw : Number(raw), 'días', PROGRESS_DAYS, { field: 'days', default: 30 });
  }
  function sendCsv(res, { filename, body }) {
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"` });
    res.send(body);
  }

  // ───────── alumno ─────────

  router.get('/mine', (req, res) => {
    res.json({ groups: groups().ofStudent(req.user.id), ...homework().forStudent(req.user.id) });
  });

  router.delete('/mine/:id', (req, res) => {
    groups().leave(req.user.id, groupId(req));
    res.json({ ok: true });
  });

  router.get('/join/:code', (req, res) => {
    res.json(groups().previewJoin(req.user, req.params.code, req.ip));
  });

  router.post('/join', (req, res) => {
    res.json({ group: groups().join(req.user, v.object(req.body).code, req.ip) });
  });

  // ───────── profe: de aquí en adelante, solo cuentas de profe ─────────

  router.use((req, res, next) => { assertTeacher(req.user); next(); });

  router.post('/homework/preview', (req, res) => {
    res.json(homework().preview(req.user.id, v.object(req.body)));
  });

  router.post('/homework', (req, res) => {
    res.json({ homework: homework().create(req.user.id, v.object(req.body)) });
  });

  router.get('/homework/:id', (req, res) => {
    res.json(homework().detail(req.user.id, homeworkId(req)));
  });

  router.get('/homework/:id/csv', (req, res) => {
    sendCsv(res, homework().csv(req.user.id, homeworkId(req)));
  });

  router.patch('/homework/:id', (req, res) => {
    res.json({ homework: homework().update(req.user.id, homeworkId(req), v.object(req.body)) });
  });

  router.delete('/homework/:id', (req, res) => {
    homework().remove(req.user.id, homeworkId(req));
    res.json({ ok: true });
  });

  router.get('/', (req, res) => {
    res.json({ groups: groups().list(req.user.id), limits: GROUPS, messageAlerts: ctx.services.messageReviews?.alertsByGroup(req.user.id) ?? {} });
  });

  router.get('/waiting', (req, res) => { res.json({ groups: groups().waiting(req.user.id) }); });

  router.post('/:id/approvals', (req, res) => { res.json(groups().approve(req.user.id, groupId(req), v.object(req.body).userIds)); });

  router.post('/', (req, res) => {
    res.json({ group: groups().create(req.user.id, v.object(req.body)) });
  });

  router.get('/:id', (req, res) => {
    const group = groups().requireOwned(req.user.id, groupId(req));
    res.json({ group, members: groups().members(group.id), homework: homework().rowsOfGroup(group.id) });
  });

  router.patch('/:id', (req, res) => {
    res.json({ group: groups().update(req.user.id, groupId(req), v.object(req.body)) });
  });

  router.post('/:id/code', (req, res) => {
    res.json({ group: groups().renewCode(req.user.id, groupId(req)) });
  });

  router.delete('/:id', (req, res) => {
    groups().remove(req.user.id, groupId(req));
    res.json({ ok: true });
  });

  router.get('/:id/progress', (req, res) => {
    res.json(progress().progress(req.user.id, groupId(req), daysOf(req)));
  });

  router.get('/:id/progress/csv', (req, res) => {
    sendCsv(res, progress().progressCsv(req.user.id, groupId(req), daysOf(req)));
  });

  router.get('/:id/calc', (req, res) => { res.json(ctx.services.groupCalc.group(req.user.id, groupId(req), daysOf(req))); });

  router.get('/:id/calc/:userId', (req, res) => { res.json(ctx.services.groupCalc.student(req.user.id, groupId(req), memberId(req), daysOf(req))); });

  router.get('/:id/chess', (req, res) => { res.json(ctx.services.chess.group(req.user.id, groupId(req), daysOf(req))); });

  router.get('/:id/members/:userId', (req, res) => {
    res.json(progress().student(req.user.id, groupId(req), memberId(req), daysOf(req)));
  });

  router.patch('/:id/members/:userId', (req, res) => {
    res.json({ member: groups().setAlias(req.user.id, groupId(req), memberId(req), v.object(req.body).alias) });
  });

  router.delete('/:id/members/:userId', (req, res) => {
    groups().removeMember(req.user.id, groupId(req), memberId(req));
    res.json({ ok: true });
  });

  // Su partida de Operation Royale, a cero (docs/ROYALE.md §4): { hecho: false } si aún no ha jugado
  router.delete('/:id/members/:userId/royale', (req, res) => {
    const group = groups().requireOwned(req.user.id, groupId(req)), { userId } = groups().requireMember(group.id, memberId(req));
    res.json({ hecho: ctx.services.royale.deCero(userId) });
  });

  return { path: '/groups', router };
}
