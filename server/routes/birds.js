// Multiplica Birds (docs/BIRDS.md §4). Lógica en services/birds.js.
//
//   GET /api/birds/save                          { rev, save }      save: el guardado del juego, o null si aún no hay
//   PUT /api/birds/save?rev=&writer=&seq=        { rev }            el cuerpo, el JSON del guardado, comprimido con gzip o sin comprimir (application/octet-stream)
//
// Y lo que paga (§6). Todas contestan con `cuenta`, lo que tiene como ha quedado; las formas exactas, en docs/API.md §32:
//   GET  /api/birds/cuenta                       { cuenta }         solo mira: para la tienda, la colección y el perfil
//   POST /api/birds/entrar                       { reserva }        al abrir el juego: números para empezar sin red, y la primera vez su cofre de bienvenida
//   POST /api/birds/partidas                     { run }            empieza un nivel
//   POST /api/birds/partidas/:run                { pago, reserva? } lo cierra. Reenviarlo contesta lo mismo y no paga otra vez
//   POST /api/birds/contar                       { cofres, adornos } lo que solo sabe el navegador
//   POST /api/birds/cofres/:id                   { sale }           abre uno. Otra vez, lo mismo que salió
//   POST /api/birds/adornos/comprar · /buscar    { } · { junto }
//   POST /api/birds/ayudas/comprar · /gastar     { } · { gastada }
//
// Todas llevan además `user`, el número de la cuenta para la que se abrió el juego: en otra pestaña puede haber entrado otra persona, y la sesión ya es suya.
import { Router } from 'express';
import { BIRDS, PARTIDA } from '../../shared/birds/contrato.js';
import { AYUDAS, PARTIDAS } from '../../shared/birds/economia.js';
import { PAJAROS } from '../../shared/birds/niveles.js';
import { DIFICULTADES, MAX_RESPUESTAS, TOPES_DICHO } from '../../shared/birds/progreso.js';
import { asyncHandler, readBinary } from '../lib/http.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';

const WRITE_LIMIT = Object.freeze({ windowMs: 60_000, max: 40 }), READ_LIMIT = Object.freeze({ windowMs: 60_000, max: 40 }), DO_LIMIT = Object.freeze({ windowMs: 60_000, max: 90 });
const RUN = /^[0-9a-f]{16}$/, CORTO = { min: 1, max: 40 };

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

  // ───────────────────────── lo que paga ─────────────────────────
  const hace = (que) => (req, res) => { ctx.limiter.consume('birds-do', req.user.id, DO_LIMIT); res.json(que(req.user.id, v.object(req.body, 'datos', { optional: true }), req.params)); };
  const clave = (b) => v.string(b.clave, 'clave', { pattern: RUN }), ayuda = (b) => v.oneOf(b.ayuda, 'ayuda', Object.keys(AYUDAS)), adorno = (b) => v.string(b.adorno, 'adorno', CORTO);
  const partida = (b) => { const tipo = v.oneOf(b.tipo, 'tipo', PARTIDAS); return { tipo, nivel: tipo === 'entrenar' ? null : v.string(b.nivel, 'nivel', CORTO) }; };
  const cuantos = (b, k, max) => Math.min(max, v.int(b[k], k, { min: 0, default: 0 }));
  /** Una respuesta, con lo justo. Si los números no pueden ser lo decide el servicio: aquí solo la forma. */
  const respuesta = (x) => {
    const r = v.object(x, 'respuesta'), o = { a: v.int(r.a, 'a'), b: v.int(r.b, 'b'), dicho: v.int(r.dicho, 'dicho', { default: null }) };
    if (r.falta != null) o.falta = v.oneOf(r.falta, 'falta', ['a', 'b']);
    if (r.candado === true) o.candado = true;
    o.ms = Math.min(600_000, Math.max(0, Math.round(v.number(r.ms, 'ms', { default: 0 }))));
    return o;
  };
  const resultado = (b) => ({
    ...partida(b), fin: v.oneOf(b.fin, 'fin', ['gana', 'pierde', 'sale']), estrellas: cuantos(b, 'estrellas', 3), bote: cuantos(b, 'bote', 1000),
    respuestas: v.array(b.respuestas, 'respuestas', { max: MAX_RESPUESTAS, of: respuesta }), dificultad: v.oneOf(b.dificultad, 'dificultad', DIFICULTADES), tabla: v.oneOf(b.tabla, 'tabla', [10, 12]),
    enemigos: cuantos(b, 'enemigos', 100), objetos: cuantos(b, 'objetos', 20), pajaros: [...new Set(v.array(b.pajaros, 'pájaros', { default: [], max: 40, of: (x) => v.oneOf(x, 'pájaro', PAJAROS.map((p) => p.id)) }))],
  });
  const dicho = (b) => ({ ...Object.fromEntries(Object.keys(TOPES_DICHO).filter((k) => b[k] !== undefined).map((k) => [k, v.int(b[k], k, { min: 0 })])), album: v.array(b.album, 'álbum', { default: [], max: 60, of: (x) => v.string(x, 'premio', CORTO) }) });

  router.get('/cuenta', (req, res) => { ctx.limiter.consume('birds-read', req.user.id, READ_LIMIT); res.json({ cuenta: birds.ver(req.user.id) }); });
  router.post('/entrar', hace((id) => birds.entrar(id)));
  router.post('/partidas', hace((id, b) => birds.empezar(id, partida(b))));
  router.post('/partidas/:run', hace((id, b, { run }) => birds.cerrar(id, v.string(run, 'partida', { pattern: RUN }), resultado(b))));
  router.post('/contar', hace((id, b) => birds.contar(id, dicho(b))));
  router.post('/cofres/:id', hace((id, _b, p) => birds.abrirCofre(id, v.id(p.id, 'cofre'))));
  router.post('/adornos/comprar', hace((id, b) => birds.comprarAdorno(id, adorno(b))));
  router.post('/adornos/buscar', hace((id, b) => birds.buscarAdorno(id, adorno(b))));
  router.post('/ayudas/comprar', hace((id, b) => birds.comprarAyuda(id, ayuda(b), clave(b))));
  router.post('/ayudas/gastar', hace((id, b) => birds.gastarAyuda(id, ayuda(b), clave(b))));

  return { path: '/birds', router };
}
