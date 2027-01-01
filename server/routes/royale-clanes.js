// Operation Royale en línea · los clanes de una clase, para su profe (docs/ROYALE-EN-LINEA.md §10). Solo cuentas de profe, y solo sus clases. Todas contestan cómo queda la clase:
//   { max, clanes: [{ id, nombre, escudo, entrar, guerra: { puesto, puntos, batallas } | null, miembros: [{ id, apodo, rango }] }], sueltos: [{ id, apodo }] }
//
//   GET    /api/royale/clanes/:id
//   PATCH  /api/royale/clanes/:id/:clan            { nombre }
//   DELETE /api/royale/clanes/:id/:clan
//   PUT    /api/royale/clanes/:id/alumnos/:alumno  { clan: id | null }      null: sin clan
import { Router } from 'express';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { assertTeacher } from '../services/groups/common.js';

const CLAN = /^[-_A-Za-z0-9]{1,40}$/;
const clanDe = (valor) => { if (typeof valor !== 'string' || !CLAN.test(valor)) throw errors.notFound('Ese clan ya no existe.'); return valor; };

export default function register(ctx) {
  const router = Router(), clanes = () => ctx.services.royaleLinea.clanes;
  router.use(ctx.auth.requireAuth, (req, res, next) => { assertTeacher(req.user); next(); });
  function clase(req) {
    ctx.limiter.consume('royale-clanes', req.user.id, { windowMs: 60_000, max: 60 });
    const id = v.id(req.params.id, 'clase', { field: 'id' });
    if (!ctx.services.royaleLinea.abierto() || !ctx.services.groups.list(req.user.id).some((una) => una.id === id)) throw errors.notFound('Esa clase no existe.');
    return id;
  }
  router.get('/:id', (req, res) => { res.json(clanes().lista(clase(req))); });
  router.patch('/:id/:clan', (req, res) => {
    const { nombre } = v.object(req.body);
    if (typeof nombre !== 'string' || nombre.length > 40) throw errors.validation('Escribe un nombre.', { field: 'nombre' });
    res.json(clanes().renombra(clase(req), clanDe(req.params.clan), nombre));
  });
  router.delete('/:id/:clan', (req, res) => { res.json(clanes().borra(clase(req), clanDe(req.params.clan))); });
  router.put('/:id/alumnos/:alumno', (req, res) => {
    const { clan } = v.object(req.body);
    res.json(clanes().mueve(clase(req), v.id(req.params.alumno, 'alumno', { field: 'alumno' }), clan === null ? null : clanDe(clan)));
  });
  return { path: '/royale/clanes', router };
}
