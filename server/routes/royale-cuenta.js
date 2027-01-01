// Operation Royale en línea · lo que un profe ve y cambia de sus clases (docs/ROYALE-EN-LINEA.md §6). Solo cuentas de profe, y solo las suyas.
//
//   GET  /api/royale/linea             { abierto, cursoNuevo, clases: [{ id, nombre, cerrada, curso, dentro: [{ apodo, estado: 'sala' | 'buscando' | 'jugando', con: [apodo…] }] }] }
//   PUT  /api/royale/linea/:id         { cerrada: true | false } → la clase     cerrada: nadie entra ni busca rival; las batallas en marcha se acaban
//   POST /api/royale/linea/:id/curso   → la clase                               las copas en línea de todos, a cero (solo si `cursoNuevo`)
import { Router } from 'express';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { assertTeacher } from '../services/groups/common.js';

export default function register(ctx) {
  const router = Router(), linea = () => ctx.services.royaleLinea;
  router.use(ctx.auth.requireAuth, (req, res, next) => { assertTeacher(req.user); next(); });
  const vista = ({ id, name }) => ({ id, nombre: name, ...linea().cuenta.resumen(id) });
  /** La clase de la dirección, si es suya. Con el juego en línea sin abrir no hay nada que cambiar. */
  function suya(req) {
    ctx.limiter.consume('royale-linea', req.user.id, { windowMs: 60_000, max: 40 });
    const id = v.id(req.params.id, 'clase', { field: 'id' }), clase = ctx.services.groups.list(req.user.id).find((una) => una.id === id);
    if (!clase || !linea().abierto()) throw errors.notFound('Esa clase no existe.');
    return clase;
  }

  router.get('/', (req, res) => {
    const abierto = linea().abierto();
    res.json({ abierto, cursoNuevo: abierto && linea().cuenta.hayCursoNuevo(), clases: abierto ? ctx.services.groups.list(req.user.id).map(vista) : [] });
  });
  router.put('/:id', (req, res) => {
    const clase = suya(req), cerrada = v.boolean(v.object(req.body).cerrada, 'cerrada');
    linea().cuenta.cierra(clase.id, cerrada);
    res.json(vista(clase));
  });
  router.post('/:id/curso', (req, res) => {
    const clase = suya(req);
    if (!linea().cuenta.hayCursoNuevo()) throw errors.conflict('Todavía no se puede empezar un curso nuevo.');
    linea().cuenta.cursoNuevo(clase.id);
    res.json(vista(clase));
  });
  return { path: '/royale/linea', router };
}
