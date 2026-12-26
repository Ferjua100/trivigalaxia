// Deberes nuevos, para quien los hace (docs/DEBERES.md §7.3). TODO lo que sale de aquí pasa por publicAssignment(): una lista cerrada de
// campos. Lo ajeno, lo que aún no ha salido y un número inventado contestan el mismo 404. Permisos y límite, RUTA A RUTA.
import { Router } from 'express';
import { publicAssignment } from '../../shared/assignments.js';
import { v } from '../lib/validate.js';
import { createGuards } from '../services/assignments/common.js';

export default function register(ctx) {
  const router = Router(), { studentRead, studentWrite } = createGuards(ctx);
  const parts = () => ctx.services.assignments.parts;
  const send = (res, body) => res.json(publicAssignment(body));
  const mine = (req) => parts().access.mine(req.user.id, v.id(req.params.id, 'deberes', { field: 'id' })).id;

  router.get('/mine', studentRead, (req, res) => { send(res, parts().student.forStudent(req.user.id)); });
  router.post('/mine/notice', studentWrite, (req, res) => {
    parts().notices.seen(req.user.id, v.string(v.object(req.body).id, 'aviso', { field: 'id', max: 40 }));
    send(res, { ok: true });
  });
  router.post('/mine/voice', studentWrite, (req, res) => {
    parts().student.setVoice(req.user.id, v.boolean(v.object(req.body).on, 'voz', { field: 'on' }));
    send(res, { ok: true });
  });
  router.get('/mine/:id(\\d+)', studentRead, (req, res) => { send(res, parts().student.card(req.user.id, mine(req))); });
  router.post('/mine/:id(\\d+)/message', studentWrite, (req, res) => { parts().student.readMessage(req.user.id, mine(req)); send(res, { ok: true }); });

  return { path: '/assignments', router };
}
