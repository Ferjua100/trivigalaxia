// Informes del modo clase, solo para su autor (el profesor que creó la sala):
//   GET    /api/class-reports                 lista (más recientes primero)
//   GET    /api/class-reports/:id             informe completo en JSON
//   GET    /api/class-reports/:id/csv         descarga en CSV (?section=students|questions|all)
//   DELETE /api/class-reports/:id             borrar
import { Router } from 'express';
import { v } from '../lib/validate.js';

const LIST_MAX = 50;
const CSV_SECTIONS = ['all', 'students', 'questions'];

export default function register(ctx) {
  const router = Router();
  const reports = () => ctx.services.classReports;
  router.use(ctx.auth.requireAuth);

  router.get('/', (req, res) => {
    const limit = v.int(req.query.limit, 'límite', { field: 'limit', coerce: true, min: 1, max: LIST_MAX, default: 20 });
    const before = v.int(req.query.before, 'antes de', { field: 'before', coerce: true, min: 1, default: Number.MAX_SAFE_INTEGER });
    const list = reports().list(req.user.id, { limit, before });
    res.json({ reports: list, total: reports().count(req.user.id), nextBefore: list.length === limit ? list.at(-1).id : null });
  });

  router.get('/:id', (req, res) => {
    res.json({ report: reports().get(req.user.id, v.id(req.params.id)) });
  });

  router.get('/:id/csv', (req, res) => {
    const section = v.oneOf(req.query.section, 'sección', CSV_SECTIONS, { field: 'section', default: 'all' });
    const report = reports().get(req.user.id, v.id(req.params.id));
    const suffix = section === 'all' ? '' : `-${section === 'students' ? 'alumnos' : 'preguntas'}`;
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="informe-clase-${report.roomCode}-${report.id}${suffix}.csv"`,
    });
    res.send(reports().toCsv(report, section));
  });

  router.delete('/:id', (req, res) => {
    reports().remove(req.user.id, v.id(req.params.id));
    res.json({ ok: true });
  });

  return { path: '/class-reports', router };
}
