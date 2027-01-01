// Multiplica Birds (docs/BIRDS.md §4). Lógica en services/birds.js.
//
//   GET /api/birds/save                          { rev, save }      save: el guardado del juego, o null si aún no hay
//   PUT /api/birds/save?rev=&writer=&seq=        { rev }            el cuerpo, el JSON del guardado, comprimido con gzip o sin comprimir (application/octet-stream)
//
// Las dos llevan además `user`, el número de la cuenta para la que se abrió el juego: en otra pestaña puede haber entrado otra persona, y la sesión ya es suya.
import { Router } from 'express';
import { BIRDS, PARTIDA } from '../../shared/birds/contrato.js';
import { asyncHandler, readBinary } from '../lib/http.js';
import { errors } from '../lib/errors.js';

const WRITE_LIMIT = Object.freeze({ windowMs: 60_000, max: 40 }), READ_LIMIT = Object.freeze({ windowMs: 60_000, max: 40 });

export default function register(ctx) {
  // La clave va SIEMPRE: el mapa de juegos espera a tener la de todos los juegos (noticesReady(), en public/js/core/games.js).
  ctx.registry.addMeNotice(BIRDS, () => true);
  const { birds } = ctx.services;
  if (!birds) return undefined;
  const router = Router();
  router.use(ctx.auth.requireAuth);
  router.use((req, _res, next) => next(req.query.user === undefined || Number(req.query.user) === req.user.id ? undefined : errors.unauthorized()));

  router.get('/save', (req, res) => {
    ctx.limiter.consume('birds-read', req.user.id, READ_LIMIT);
    const { rev, save } = birds.read(req.user.id);
    res.type('json').send(`{"rev":${rev},"save":${save ?? 'null'}}`);      // ya es JSON: no se abre para volverlo a escribir
  });

  router.put('/save', asyncHandler(async (req, res) => {
    ctx.limiter.consume('birds-write', req.user.id, WRITE_LIMIT);
    const { writer } = req.query, rev = Number(req.query.rev), seq = Number(req.query.seq);
    if (!/^[0-9a-f]{16}$/.test(writer) || !Number.isSafeInteger(rev) || rev < 0 || !Number.isSafeInteger(seq) || seq < 1 || !req.is('application/octet-stream')) throw errors.validation();
    const body = await readBinary(req, res, { maxBytes: PARTIDA.maxZip, timeoutMs: 30_000, tooLarge: 'La partida ocupa demasiado.', tooSlow: 'La partida está tardando demasiado en llegar.' });
    res.json(await birds.write(req.user.id, { rev, writer, seq }, body));
  }));

  return { path: '/birds', router };
}
