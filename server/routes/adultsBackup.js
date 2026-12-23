// Zona de adultos › Copia de seguridad (docs/AULA.md §1, docs/API.md §17.3): solo cuentas de profe. Lógica en services/backup.js.
import { Router } from 'express';
import { asyncHandler } from '../lib/http.js';
import { v } from '../lib/validate.js';
import { ADULT_TOKEN_HEADER } from '../services/adults.js';

export default function register(ctx) {
  const router = Router();
  const backup = () => ctx.services.backup;
  const sessionHash = (req) => req.session.tokenHash;
  router.use(ctx.auth.requireAuth);

  function requireAdult(req, res, next) {
    req.adult = ctx.services.adults.requireSession(req.user.id, sessionHash(req), req.get(ADULT_TOKEN_HEADER));
    next();
  }

  router.get('/', requireAdult, (req, res) => {
    res.json(backup().status(req.user, sessionHash(req)));
  });

  router.post('/', requireAdult, asyncHandler(async (req, res) => {
    res.status(202).json(await backup().start(req.user, sessionHash(req), v.object(req.body).password, { ip: req.ip, alive: req.adult.alive }));
  }));

  // Sin la cabecera de adulto: su id no se puede adivinar y solo contesta a la sesión que la pidió. Así, si los 10 minutos de
  // la zona se acaban mientras se prepara, la copia sigue adelante.
  router.get('/job/:id', (req, res) => {
    res.json(backup().job(req.user, sessionHash(req), req.params.id));
  });

  // La abre el navegador como una descarga normal (no hay que meter cientos de MB en la memoria de la página), así que no
  // puede llevar cabeceras: vale la cookie de sesión más un enlace de un solo uso.
  router.get('/file/:ticket', asyncHandler(async (req, res) => {
    if (req.method === 'HEAD') return res.status(405).end();   // no gasta el enlace
    return backup().download(req.user, sessionHash(req), req.params.ticket, res);
  }));

  return { path: '/adults/backup', router };
}
