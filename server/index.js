// Arranque de TriviGalaxia: HTTP (estáticos + /shared + /api) y WebSocket (/ws) en un solo proceso.
//   import { createServer } from './server/index.js';
//   const srv = await createServer({ PORT: 0, DATA_DIR: '/tmp/x' });   // options pisa a las variables de entorno
//   const { port, url } = await srv.listen();
//   ... await srv.close();
// Ejecutado directamente (`node server/index.js`) arranca con la configuración del entorno.
import http from 'node:http';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { constants as zlib } from 'node:zlib';
import express from 'express';
import compression from 'compression';
import { createContext, closeContext } from './lib/context.js';
import { GAME_NAME } from '../shared/constants.js';
import { VIEWS_VERSION } from '../shared/version.js';
import { AppError, errors, isAppError, toErrorResponse } from './lib/errors.js';
import { toIso } from './lib/dates.js';
import { startupModules, wantsPreloads, withPreloads } from './lib/preloads.js';
import { requestHost } from './auth/middleware.js';
import { createApiRouter } from './routes/index.js';
import { WS_PATH } from './realtime/gateway.js';

const JSON_LIMIT = '100kb';
const REVALIDATE = 'no-cache'; // se puede guardar, pero SIEMPRE se revalida (ETag): nunca una versión vieja
const REVALIDATED_EXTENSIONS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.map']);
const FONT_EXTENSIONS = new Set(['.woff2', '.woff', '.ttf', '.otf']);
const SAFE_HOST = /^[a-z0-9.\-:[\]]{1,255}$/i;

/** Política de caché de los estáticos según su extensión. */
export function cacheControlFor(filePath, isProduction) {
  const ext = extname(filePath).toLowerCase();
  // Dibujos, sonidos y mapas de las preguntas: el nombre es un hash del contenido, así que un fichero nunca cambia.
  if (isProduction && /\/(?:(?:img|snd)\/q\/|maps\/[0-9a-f]{12}\.json$)/.test(filePath.replaceAll('\\', '/'))) return 'public, max-age=31536000, immutable';
  // El código del cliente no lleva hash en el nombre: revalidar siempre evita versiones viejas rotas.
  if (!isProduction || REVALIDATED_EXTENSIONS.has(ext)) return REVALIDATE;
  // Los dibujos y la música de Multiplica Birds y de Operation Royale: si algo cambia, cambia su carpeta (v1, v2…), así que tampoco hace falta
  // volver a preguntar (docs/BIRDS.md §5, docs/ROYALE.md §5).
  if (FONT_EXTENSIONS.has(ext) || /\/(birds|royale)\/v\d+\//.test(filePath.replaceAll('\\', '/'))) return 'public, max-age=2592000';
  return 'public, max-age=86400';
}

/**
 * Cabeceras de seguridad + CSP estricta: sin scripts inline ni de terceros; permite módulos ES propios,
 * WebAudio y canvas (no necesitan permisos), SVG inline, imágenes y fuentes propias o data:, y
 * WebSocket solo contra el mismo host.
 */
function securityHeaders(config) {
  const base = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'", // estilos en línea de los SVG y de las plantillas del cliente
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' data: blob:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  return (req, res, next) => {
    const host = requestHost(req, config);
    // 'self' no cubre ws:/wss: en todos los navegadores: se añade el propio host de forma explícita.
    const sockets = SAFE_HOST.test(host) ? ` ws://${host} wss://${host}` : '';
    res.set({
      'Content-Security-Policy': [...base, `connect-src 'self'${sockets}`].join('; '),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()',
    });
    if (config.isProduction && req.secure) res.set('Strict-Transport-Security', 'max-age=15552000');
    next();
  };
}

function healthHandler(ctx, startedAt) {
  return (req, res) => {
    ctx.db.prepare('SELECT 1').get();
    res.set('Cache-Control', 'no-store').json({
      ok: true,
      name: 'trivigalaxia',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      packs: ctx.services.packs.list().length,
      time: toIso(Date.now()),
      // Responsable y contacto de privacidad (PRIVACY_CONTROLLER / PRIVACY_CONTACT); la página de privacidad los enseña.
      privacy: { controller: ctx.config.PRIVACY_CONTROLLER || null, contact: ctx.config.PRIVACY_CONTACT || null },
    });
  };
}

/**
 * Fotos de los paquetes de profe (services/images.js). Públicas para quien tenga el enlace, que no se puede adivinar: los
 * invitados de una clase no tienen cuenta. El tipo es el que comprobó el servidor y no se deja ejecutar nada.
 */
function photoHandler(ctx) {
  return (req, res, next) => {
    const photo = ctx.services.images.photoFile(req.params.id);
    if (!photo) return next(errors.notFound('Esa foto ya no está.'));
    return res.set({
      'Content-Type': photo.type,
      'Content-Disposition': 'inline',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, max-age=2592000, immutable',
    }).send(photo.data);
  };
}

/**
 * Sonidos de los paquetes de profe (services/sounds.js), públicos como las fotos. Safari solo reproduce si se le contestan
 * los trozos que pide (Range → 206).
 */
function soundHandler(ctx) {
  return (req, res, next) => {
    const data = ctx.services.sounds.soundFile(req.params.id);
    if (!data) return next(errors.notFound('Ese sonido ya no está.'));
    res.set({
      'Content-Type': 'audio/wav',
      'Content-Disposition': 'inline',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, max-age=2592000, immutable',
      'Accept-Ranges': 'bytes',
      ETag: `"${req.params.id}"`, // la misma en todos los trozos: es el mismo sonido
    });
    const ranges = req.range(data.length);
    if (ranges === -1) return res.status(416).set('Content-Range', `bytes */${data.length}`).end();
    if (!Array.isArray(ranges) || ranges.length !== 1 || ranges.type !== 'bytes') return res.send(data);
    const [{ start, end }] = ranges;
    return res.status(206).set('Content-Range', `bytes ${start}-${end}/${data.length}`).send(data.subarray(start, end + 1));
  };
}

/** Lo que ve en cualquier pantalla una pestaña anterior (ui/update.js existe desde los formatos nuevos). */
/** Pantallas que ya no están y que una pestaña de la versión anterior aún puede pedir: también es «recarga», no «en construcción». Torres de la Galaxia, hasta la 22. */
const RETIRED_VIEWS = new Set(['torres', 'torres-batalla']);
const OUTDATED_VIEW = "import { NewVersion } from '/js/ui/index.js';\nexport default () => NewVersion();\n";

/** index.html tal cual (`plain`) y con la lista de lo que hay que bajar para arrancar (`full`, lib/preloads.js); null si no hay cliente. En producción se hace una vez. */
function indexPage(config) {
  const file = join(config.PUBLIC_DIR, 'index.html');
  const build = () => {
    const plain = existsSync(file) ? readFileSync(file, 'utf8') : null;
    return { plain, full: plain && withPreloads(plain, startupModules(config)) };
  };
  if (!config.isProduction) return build;
  const page = build();
  return () => page;
}

/**
 * Los paquetes juntados de Multiplica Birds (docs/BIRDS.md §5) y de Operation Royale (docs/ROYALE.md §5) ya vienen comprimidos: junto a cada archivo está su `.br`. Se manda ese a quien lo
 * entiende, y así una clase entera entrando a la vez no hace comprimir lo mismo 19 veces. A quien no, el de siempre, comprimido al vuelo.
 */
function mountPacked(app, config) {
  app.get('/:game(birds|royale)/:file', (req, res, next) => {
    const { game, file } = req.params, packed = join(config.PUBLIC_DIR, game, `${file}.br`);
    if (!/^[a-z][a-z0-9-]*\.(js|css|json)$/.test(file) || !existsSync(packed)) return next();
    res.vary('Accept-Encoding');
    if (!req.acceptsEncodings('br')) return next();
    return res.type(extname(file)).set({ 'Content-Encoding': 'br', 'Cache-Control': REVALIDATE }).sendFile(packed, { cacheControl: false }, (err) => { if (err && !res.headersSent) { res.removeHeader('Content-Encoding'); next(err); } });
  });
}

/** Sirve public/ y, para las rutas de la SPA (sin extensión), index.html. */
function mountStatic(app, config) {
  const page = indexPage(config);
  const sendIndex = (req, res, next) => {
    const html = page()[wantsPreloads(req) ? 'full' : 'plain'];
    return html === null ? next(errors.notFound()) : res.type('html').set('Cache-Control', REVALIDATE).vary('User-Agent').send(html);
  };
  const setHeaders = (res, filePath) => res.set('Cache-Control', cacheControlFor(filePath, config.isProduction));
  app.use('/shared', express.static(config.SHARED_DIR, { index: false, fallthrough: false, setHeaders }));
  // Una pestaña de la versión anterior no puede abrir las pantallas de esta: que recargue (shared/version.js).
  app.get('/js/views/:file.js', (req, res, next) => {
    const { file } = req.params;
    if (req.query.v === VIEWS_VERSION || !(RETIRED_VIEWS.has(file) || existsSync(join(config.PUBLIC_DIR, 'js', 'views', `${file}.js`)))) return next();
    return res.type('text/javascript').set('Cache-Control', REVALIDATE).send(OUTDATED_VIEW);
  });
  mountPacked(app, config);
  app.get(['/', '/index.html'], sendIndex);
  app.use(express.static(config.PUBLIC_DIR, { index: false, setHeaders }));
  app.get('*', (req, res, next) => {
    // Un archivo que no existe (con extensión) es un 404 de verdad, no la SPA.
    if (extname(req.path) || req.path.startsWith(WS_PATH)) return next(errors.notFound());
    return sendIndex(req, res, next);
  });
}

const BODY_PARSER_TYPES = new Set(['entity.too.large', 'entity.parse.failed', 'encoding.unsupported', 'charset.unsupported', 'request.aborted']);

/**
 * Errores de Express/send/zlib que en realidad son culpa de la petición (URL mal codificada, «..» o un
 * byte nulo en /shared, cuerpo gzip roto...): un 4xx con el formato de la SPEC §7, nunca un 500.
 * 403 se contesta como 404 para no dar pistas de qué rutas existen. Devuelve null si no es uno de ellos.
 */
function requestError(err) {
  const status = err?.status ?? err?.statusCode;
  if (status === 403 || status === 404) return errors.notFound();
  // Un trozo de archivo que no existe: algunos navegadores lo piden al llegar al final de un sonido y con 416 saben que ha acabado.
  if (status === 416) return new AppError('validation', 'Ese trozo del archivo no existe.', 416);
  if ((Number.isInteger(status) && status >= 400 && status < 500) || err instanceof URIError || String(err?.code ?? '').startsWith('Z_')) {
    return errors.validation('No hemos entendido la petición.');
  }
  return null;
}

/** Manejador central de errores: formato de la SPEC §7, sin trazas ni detalles internos. */
function errorHandler(ctx) {
  // eslint-disable-next-line no-unused-vars -- Express reconoce el manejador de errores por sus 4 argumentos
  return (err, req, res, next) => {
    // express.static (fallthrough: false) y sendFile señalan los 404 con err.status.
    const fromRequest = isAppError(err) || BODY_PARSER_TYPES.has(err?.type) ? null : requestError(err);
    const { status, body } = toErrorResponse(fromRequest ?? err);
    if (status >= 500) ctx.log.error(`${req.method} ${req.originalUrl} →`, err);
    else if (fromRequest) ctx.log.debug(`${req.method} ${req.originalUrl} → ${status} (${err?.name ?? 'Error'}: ${err?.message ?? ''})`);
    if (res.headersSent) return res.destroy();
    const retryAfter = body.error.details?.retryAfterSeconds;
    if (Number.isInteger(retryAfter)) res.set('Retry-After', String(retryAfter));
    return res.status(status).set('Cache-Control', 'no-store').json(body);
  };
}

async function createApp(ctx) {
  const { config } = ctx;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);
  app.use(securityHeaders(config));
  app.get('/healthz', healthHandler(ctx, Date.now()));
  // Ventana de 128 KB en vez de 4 MB: pesa lo mismo por la red y, con una clase entera entrando de cero, el servidor necesita unos 75 MB menos (docs/ROYALE-EN-LINEA.md §11)
  app.use(compression({ brotli: { params: { [zlib.BROTLI_PARAM_QUALITY]: 4, [zlib.BROTLI_PARAM_LGWIN]: 17 } } }));
  app.use('/api', express.json({ limit: JSON_LIMIT }), await createApiRouter(ctx));
  app.get('/img/foto/:id', photoHandler(ctx));
  app.get('/snd/audio/:id', soundHandler(ctx));
  mountStatic(app, config);
  app.use((req, res, next) => next(errors.notFound()));
  app.use(errorHandler(ctx));
  return app;
}

/**
 * Crea el servidor completo SIN ponerlo a escuchar.
 * @param {Partial<import('./config.js').Config> & { now?: () => number, log?: object }} [options]
 *        cualquier clave de config.js (PORT, DATA_DIR, CONTENT_DIR, ...) además de `now` (reloj) y `log`
 * @returns {Promise<{ app: import('express').Express, server: http.Server, wss: import('ws').WebSocketServer,
 *   db: import('better-sqlite3').Database, ctx: object, config: object, services: object,
 *   listen: (port?: number, host?: string) => Promise<{ port: number, url: string }>, close: () => Promise<void> }>}
 */
export async function createServer(options = {}) {
  const ctx = await createContext(options);
  const app = await createApp(ctx);
  const server = http.createServer(app);
  const wss = ctx.gateway.attach(server);
  let closing = null;

  /**
   * Antes de escuchar se recuperan las salas que guardó el último apagado (docs/AULA.md §4): es lo último del arranque, para que
   * un fallo anterior las deje donde estaban. Si falla el puerto, hay que llamar a close(): las vuelve a guardar.
   */
  function listen(port = ctx.config.PORT, host = ctx.config.HOST) {
    const tournaments = ctx.services.online?.recover() ?? []; // las filas de los torneos: van después, con sus duelos ya en memoria
    ctx.services.crosswordRooms?.recover();
    ctx.services.boardRooms?.recover();
    ctx.services.tableRooms?.recover();
    ctx.services.chessTournaments?.recover(); // después de las mesas: cada partida del torneo es una de ellas (docs/TORNEO-AJEDREZ.md §10)
    ctx.services.tournaments?.recover(tournaments);
    ctx.services.royaleLinea?.recover();
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        ctx.services.online?.serving();
        ctx.services.crosswordRooms?.serving();
        ctx.services.boardRooms?.serving();
        ctx.services.tableRooms?.serving();
        ctx.services.chessTournaments?.serving();
        ctx.services.tournaments?.serving();
        ctx.services.royaleLinea?.serving();
        ctx.services.games?.serving();
        const actualPort = server.address().port;
        resolve({ port: actualPort, url: `http://${host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host}:${actualPort}` });
      });
    });
  }

  /**
   * Cierre ordenado: deja de escuchar, tareas de las áreas, WebSockets, HTTP y base de datos.
   * Las áreas cierran con los WebSockets aún abiertos: así las salas se guardan y cada conectado recibe
   * `server_restarting` («es una actualización») antes del corte 1001. Mientras tanto no entra nadie: quien
   * reconecta deprisa espera al servidor nuevo, no se cuela en el que se apaga.
   */
  async function doClose() {
    const stopped = new Promise((resolve) => { if (server.listening) server.close(resolve); else resolve(); });
    ctx.gateway.stopAccepting();
    await ctx.registry.runClosers();
    await ctx.gateway.close();
    server.closeAllConnections();
    await stopped;
    await closeContext(ctx);
  }
  /** Se puede llamar varias veces: todas esperan al mismo cierre. */
  const close = () => (closing ??= doClose());

  return { app, server, wss, db: ctx.db, ctx, config: ctx.config, services: ctx.services, listen, close };
}

async function main() {
  const srv = await createServer();
  let stopping = false;
  const shutdown = (signal) => {
    if (stopping) return;
    stopping = true;
    srv.ctx.log.info(`${signal} recibido: cerrando...`);
    // Si algo se queda colgado, se sale igualmente.
    setTimeout(() => process.exit(1), 10_000).unref();
    srv.close().then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });
  };
  // Una promesa sin capturar no debe tirar las partidas en curso: se registra y se sigue.
  process.on('unhandledRejection', (reason) => srv.ctx.log.error('promesa rechazada sin capturar:', reason));
  // Antes de listen(), que recupera las salas: un apagado en ese momento las perdería.
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  try {
    const { port } = await srv.listen();
    if (!stopping) srv.ctx.log.info(`${GAME_NAME} escuchando en http://${srv.config.HOST}:${port} (${srv.config.NODE_ENV})`);
  } catch (err) {
    await srv.close(); // el puerto está ocupado: las salas recuperadas se guardan otra vez
    throw err;
  }
}

/** ¿Se ha lanzado este archivo directamente (`node server/index.js`, `node server` o `npm start`)? */
function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    const entry = realpathSync(process.argv[1]);
    const self = fileURLToPath(import.meta.url);
    return entry === self || join(entry, 'index.js') === self;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  main().catch((err) => {
    console.error(`No se ha podido arrancar ${GAME_NAME}:`, err);
    process.exit(1);
  });
}
