// Deberes nuevos, para seguirlos (docs/DEBERES.md §7.2): resultados, personas, pizarra y ficha. Mismas reglas que assignments-teacher.js:
// permisos y límite RUTA A RUTA, y lo de otro docente contesta 404.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { createGuards } from '../services/assignments/common.js';

export default function register(ctx) {
  const router = Router(), { read, write } = createGuards(ctx);
  const parts = () => ctx.services.assignments.parts;
  const ownGroup = (req, value) => ctx.services.groups.requireOwned(req.user.id, v.id(value, 'clase', { field: 'groupId' })).id;
  const own = (req) => parts().access.owned(req.user.id, v.id(req.params.id, 'deberes', { field: 'id' })).id;
  const userOf = (value) => v.id(value, 'alumno', { field: 'userId' });
  const sayOf = (value) => v.string(value, 'frase', { field: 'say', max: 80, default: null });
  /** Unos deberes suyos y una persona que los tiene. */
  const ownPerson = (req) => { const id = own(req), userId = userOf(req.params.userId); parts().access.person(id, userId); return [id, userId]; };

  // ───────── toda la clase ─────────

  router.get('/idle', read, (req, res) => { res.json(parts().people.idle(req.user, ownGroup(req, req.query.groupId))); });
  router.post('/excuse', write, (req, res) => {
    const { groupId, userId } = v.object(req.body);
    res.json(parts().people.excuse(req.user, { groupId: ownGroup(req, groupId), userId: userOf(userId) }));
  });
  router.post('/away', write, (req, res) => {
    const { groupId, userId, dueDay } = v.object(req.body);
    res.json(parts().people.away(req.user, { groupId: ownGroup(req, groupId), userId: userOf(userId), dueDay }));
  });
  router.post('/board/similar', write, (req, res) => {
    const { groupId, id, op } = v.object(req.body);
    res.json(parts().board.similar(req.user, { groupId: ownGroup(req, groupId), id, op }));
  });
  router.get('/people/:groupId(\\d+)/:userId(\\d+)', read, (req, res) => {
    res.json(parts().report.person(req.user, ownGroup(req, req.params.groupId), userOf(req.params.userId), { from: req.query.from ?? null, to: req.query.to ?? null }));
  });

  // ───────── unos deberes ─────────

  router.get('/:id(\\d+)', read, (req, res) => { res.json(parts().report.get(req.user, own(req))); });
  router.get('/:id(\\d+)/people', read, (req, res) => { res.json(parts().people.list(req.user, own(req))); });
  router.get('/:id(\\d+)/next', read, (req, res) => {
    const id = own(req), { say, kind, to } = req.query;
    res.json(parts().report.next(req.user, id, {
      say: sayOf(say), kind: v.oneOf(kind, 'qué mandar', ['reinforce', 'challenge'], { field: 'kind', default: 'reinforce' }), to: v.oneOf(to, 'a quién', ['class', 'those'], { field: 'to', default: 'class' }),
    }));
  });
  router.get('/:id(\\d+)/board', read, (req, res) => { res.json(parts().board.items(req.user, own(req), { say: sayOf(req.query.say) })); });
  router.get('/:id(\\d+)/crossword', read, (req, res) => { res.json(parts().words.ofAssignment(own(req))); });
  router.get('/:id(\\d+)/csv', read, (req, res) => {
    const { filename, body } = parts().csv.csv(req.user, own(req));
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"` });
    res.send(body);
  });
  router.post('/:id(\\d+)/feedback', write, (req, res) => { const id = own(req); res.json(parts().people.feedback(req.user, id, v.object(req.body))); });
  router.post('/:id(\\d+)/feedback/undo', write, (req, res) => { parts().people.undoFeedback(req.user, own(req)); res.json({ ok: true }); });
  router.patch('/:id(\\d+)/people/:userId(\\d+)', write, (req, res) => { const [id, userId] = ownPerson(req); res.json(parts().people.update(req.user, id, userId, v.object(req.body))); });
  router.post('/:id(\\d+)/people/:userId(\\d+)/again', write, (req, res) => { const [id, userId] = ownPerson(req); res.json(parts().people.again(req.user, id, userId)); });

  return { path: '/assignments', router };
}
