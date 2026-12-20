// Monta la API en /api cargando AUTOMÁTICAMENTE todos los server/routes/*.js (menos este).
// Cada archivo exporta por defecto una función `register(ctx)` que devuelve una de estas cosas:
//   - un express.Router            → se monta en /api (define tú las rutas completas: router.get('/shop', ...))
//   - { path: '/shop', router }    → se monta en /api/shop
//   - un array de lo anterior, o nada (si el módulo no tiene rutas)
// Ejemplo mínimo (server/routes/shop.js):
//   import { Router } from 'express';
//   export default function register(ctx) {
//     const router = Router();
//     router.get('/', ctx.auth.requireAuth, (req, res) => res.json({ ... }));
//     return { path: '/shop', router };
//   }
import { Router } from 'express';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { errors } from '../lib/errors.js';
import { listModuleFiles } from '../lib/loader.js';

export const ROUTES_DIR = dirname(fileURLToPath(import.meta.url));

const isRouter = (value) => typeof value === 'function' && typeof value.use === 'function';

function mount(api, result, file) {
  if (!result) return;
  if (Array.isArray(result)) {
    result.forEach((item) => mount(api, item, file));
  } else if (isRouter(result)) {
    api.use(result);
  } else if (typeof result === 'object' && typeof result.path === 'string' && result.path.startsWith('/') && isRouter(result.router)) {
    api.use(result.path, result.router);
  } else {
    throw new TypeError(`${file}: register(ctx) debe devolver un Router o { path, router }`);
  }
}

/**
 * Crea el router de /api con los middlewares comunes (límite por IP y comprobación de Origin),
 * todos los routers de las áreas y el 404 final en JSON.
 * @param {object} ctx
 * @returns {Promise<import('express').Router>}
 */
export async function createApiRouter(ctx) {
  const api = Router();
  api.use(ctx.limiter.middleware({ name: 'api-ip', by: 'ip', ...ctx.config.RATE_LIMIT_RULES.apiIp }));
  api.use(ctx.auth.checkOrigin);
  // Las respuestas de la API dependen de la sesión: nunca se guardan en caché.
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  const use = async ({ file, module }) => {
    if (typeof module.default !== 'function') return;
    mount(api, await module.default(ctx), file);
  };
  const required = ['auth.js', 'me.js', 'packs.js'];
  // CORE_ONLY (tests de la base): solo las rutas de la base.
  const exclude = ctx.config.CORE_ONLY ? listModuleFiles(ROUTES_DIR).filter((file) => !required.includes(file)) : ['index.js'];
  await ctx.loader.each(ROUTES_DIR, { exclude, required }, use);
  if (ctx.config.EXTRA_DIRS.routes) await ctx.loader.each(ctx.config.EXTRA_DIRS.routes, {}, use);

  api.use((req, res, next) => next(errors.notFound('Esa dirección de la API no existe.')));
  return api;
}
