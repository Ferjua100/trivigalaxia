// Deberes nuevos, para quien los manda (docs/DEBERES.md §7.1). La lógica está en services/assignments/. Aquí: quién puede, de quién es
// cada cosa y el límite, RUTA A RUTA (createGuards): hay tres archivos montados en /assignments. Los `:id` solo casan con números.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { createGuards } from '../services/assignments/common.js';

export default function register(ctx) {
  const router = Router(), { read, write, search } = createGuards(ctx);
  const parts = () => ctx.services.assignments.parts;
  const idOf = (req) => v.id(req.params.id, 'deberes', { field: 'id' });
  const ownGroup = (req, value) => ctx.services.groups.requireOwned(req.user.id, v.id(value, 'clase', { field: 'groupId' })).id;
  const own = (req) => parts().access.owned(req.user.id, idOf(req)).id;
  const ownPlan = (req) => parts().access.ownPlan(req.user.id, idOf(req)).id;
  const ownSubgroup = (req) => parts().access.ownSubgroup(req.user.id, idOf(req)).id;
  /** La receta tal como llega, con sus clases comprobadas: lo demás lo mira recipe.check. */
  function recipeOf(req) {
    const recipe = v.object(v.object(req.body).recipe, 'receta', { field: 'recipe' });
    if (Array.isArray(recipe.groupIds)) for (const id of recipe.groupIds.slice(0, 50)) ownGroup(req, id);
    return recipe;
  }
  const list = (value) => (value === undefined || value === '' ? [] : String(value).split(',').slice(0, 50));

  // ───────── abrir la pantalla, elegir y buscar ─────────

  router.get('/start', read, (req, res) => {
    res.json(parts().start.start(req.user, { groupId: req.query.groupId === undefined ? null : ownGroup(req, req.query.groupId) }));
  });
  router.post('/preview', write, (req, res) => {
    res.json(parts().build.preview(req.user, recipeOf(req), { exclude: v.array(req.body.exclude, 'preguntas', { field: 'exclude', max: 200, default: [] }) }));
  });
  router.get('/questions', search, (req, res) => {
    const { q, packIds, difficulty, types, fresh, groupId, after } = req.query;
    res.json(parts().search.questions(req.user, {
      q: v.string(q, 'lo que buscas', { field: 'q', min: 0, max: 60, default: '' }), packIds: list(packIds), difficulty: list(difficulty).map(Number), types: list(types), fresh: fresh === '1',
      groupId: groupId === undefined ? null : ownGroup(req, groupId), after: v.int(after, 'desde', { field: 'after', min: 0, max: 100_000, coerce: true, default: 0 }),
    }));
  });
  router.post('/own-question', write, (req, res) => {
    res.json(parts().search.ownQuestion(req.user, v.object(v.object(req.body).question, 'pregunta', { field: 'question' })));
  });

  // ───────── crucigramas con tus palabras: verlos montados, los que guarda y el de la pizarra ─────────

  router.post('/words/preview', write, (req, res) => { res.json(parts().words.preview(req.user, v.object(req.body))); });
  router.get('/words', read, (req, res) => { res.json(parts().words.list(req.user)); });
  router.post('/words', write, (req, res) => { res.json(parts().words.save(req.user, v.object(req.body))); });
  router.delete('/words/:id(\\d+)', write, (req, res) => { parts().words.remove(req.user, v.id(req.params.id, 'crucigrama', { field: 'id' })); res.json({ ok: true }); });
  router.get('/words/:id(\\d+)/board', read, (req, res) => { res.json(parts().words.ofSaved(req.user, v.id(req.params.id, 'crucigrama', { field: 'id' }))); });

  // ───────── mandar y lo mandado ─────────

  router.post('/', write, (req, res) => {
    const recipe = recipeOf(req), { requestId, planId } = req.body;
    res.status(201).json(parts().manage.create(req.user, {
      recipe, requestId: v.string(requestId, 'número de envío', { field: 'requestId', min: 8, max: 64 }), planId: v.id(planId, 'borrador', { field: 'planId', default: null }),
    }));
  });
  router.post('/withdraw', write, (req, res) => {
    const ids = v.array(v.object(req.body).ids, 'deberes', { field: 'ids', min: 1, max: 50, unique: true, of: (id, name) => v.id(id, name, { field: 'ids' }) });
    for (const id of ids) parts().access.owned(req.user.id, id);
    res.json(parts().manage.withdraw(req.user, ids));
  });
  router.get('/', read, (req, res) => {
    res.json(parts().manage.list(req.user, { groupId: ownGroup(req, req.query.groupId), before: v.id(req.query.before, 'desde', { field: 'before', default: null }) }));
  });
  // Todos los de una clase, a final de curso: de una vez, para que un corte no lo deje a medias
  router.delete('/', write, (req, res) => { res.json(parts().manage.removeAll(req.user, ownGroup(req, req.query.groupId))); });

  // «No lo hemos dado»
  router.get('/not-yet', read, (req, res) => { res.json(parts().manage.notYetList(req.user, ownGroup(req, req.query.groupId))); });
  router.put('/not-yet', write, (req, res) => {
    const { groupId, ids, on } = v.object(req.body);
    res.json(parts().manage.notYet(req.user, { groupId: ownGroup(req, groupId), ids: v.array(ids, 'preguntas', { field: 'ids', min: 1, max: 100, unique: true }), on: v.boolean(on, 'quitarlas', { field: 'on' }) }));
  });

  // ───────── borradores, guardados y programados ─────────

  router.get('/plans', read, (req, res) => {
    res.json(parts().plans.list(req.user, { kind: v.oneOf(req.query.kind, 'clase de plan', ['draft', 'kept', 'schedule'], { field: 'kind', default: null }), groupId: req.query.groupId === undefined ? null : ownGroup(req, req.query.groupId) }));
  });
  router.post('/plans', write, (req, res) => { recipeOf(req); res.json(parts().plans.create(req.user, req.body)); });
  router.patch('/plans/:id(\\d+)', write, (req, res) => { res.json(parts().plans.update(req.user, ownPlan(req), v.object(req.body))); });
  router.delete('/plans/:id(\\d+)', write, (req, res) => { parts().plans.remove(req.user, ownPlan(req)); res.json({ ok: true }); });

  router.get('/holidays', read, (req, res) => { res.json(parts().plans.holidays(req.user)); });
  router.put('/holidays', write, (req, res) => { res.json(parts().plans.setHolidays(req.user, v.object(req.body))); });

  // ───────── grupos y ajuste de cada persona ─────────

  router.post('/subgroups', write, (req, res) => {
    const body = v.object(req.body);
    res.json(parts().subgroups.create(req.user, { ...body, groupId: ownGroup(req, body.groupId) }));
  });
  router.patch('/subgroups/:id(\\d+)', write, (req, res) => { res.json(parts().subgroups.update(req.user, ownSubgroup(req), v.object(req.body))); });
  router.delete('/subgroups/:id(\\d+)', write, (req, res) => { res.json(parts().subgroups.remove(req.user, ownSubgroup(req))); });
  router.put('/prefs', write, (req, res) => {
    const { groupId, userId, shift } = v.object(req.body);
    parts().subgroups.setPref(req.user, { groupId: ownGroup(req, groupId), userId: v.id(userId, 'alumno', { field: 'userId' }), shift: v.int(shift, 'ajuste', { field: 'shift', min: -1, max: 1 }) });
    res.json({ ok: true });
  });

  // ───────── unos deberes (GET /:id está en assignments-report.js) ─────────

  router.patch('/:id(\\d+)', write, (req, res) => { res.json(parts().manage.update(req.user, own(req), v.object(req.body))); });
  router.put('/:id(\\d+)/tasks', write, (req, res) => { const id = own(req); res.json(parts().manage.setTasks(req.user, id, recipeOf(req))); });
  router.delete('/:id(\\d+)', write, (req, res) => { parts().manage.remove(req.user, own(req)); res.json({ ok: true }); });
  router.get('/:id(\\d+)/recipe', read, (req, res) => {
    const classic = req.query.classic === '1', id = classic ? parts().access.ownClassic(req.user.id, idOf(req)).id : own(req);
    res.json(parts().recipe.ofAssignment(req.user, id, { classic, same: req.query.same === '1', groupId: req.query.groupId === undefined ? null : ownGroup(req, req.query.groupId) }));
  });

  return { path: '/assignments', router };
}
