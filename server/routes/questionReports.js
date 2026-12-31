// «Esta pregunta está mal» (docs/AVISOS.md §4): avisar, con cualquier cuenta, y lo que hace el profe con las preguntas avisadas. Todo en services/questionReports.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { assertTeacher } from '../services/groups/common.js';
import { TEACHER_ONLY, WRITE_LIMIT } from './teacher.js';

const LISTS = ['open', 'fixed'];

export default function register(ctx) {
  const service = ctx.services.questionReports;

  const reports = Router();
  reports.post('/', ctx.auth.requireAuth, (req, res) => {
    res.json(service.report(req.user, req.body));
  });

  const teacher = Router();
  teacher.use(ctx.auth.requireAuth);
  // En CADA petición, como en routes/teacher.js y con el mismo límite de cambios.
  teacher.use((req, res, next) => {
    assertTeacher(req.user, TEACHER_ONLY);
    if (req.method !== 'GET') ctx.limiter.consume('teacher-write', req.user.id, WRITE_LIMIT);
    next();
  });
  const idOf = (req) => v.string(req.params.id, 'pregunta', { field: 'id', min: 1, max: 80 });

  teacher.get('/', (req, res) => {
    res.json(service.list(req.user.id, {
      list: v.oneOf(req.query.list, 'lista', LISTS, { field: 'list', default: 'open' }),
      after: v.int(req.query.after, 'desde', { field: 'after', min: 0, coerce: true, default: 0 }),
    }));
  });
  teacher.get('/:id', (req, res) => { res.json({ item: service.get(req.user.id, idOf(req)) }); });
  teacher.put('/:id', (req, res) => { res.json({ item: service.edit(req.user.id, idOf(req), req.body) }); });
  teacher.put('/:id/off', (req, res) => { res.json({ item: service.setOff(req.user.id, idOf(req), req.body) }); });
  teacher.delete('/:id/fix', (req, res) => { res.json({ item: service.restore(req.user.id, idOf(req), req.body) }); });
  teacher.post('/:id/ok', (req, res) => { res.json({ item: service.dismiss(req.user.id, idOf(req)) }); });

  return [{ path: '/question-reports', router: reports }, { path: '/teacher/questions', router: teacher }];
}
