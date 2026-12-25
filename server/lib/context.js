// Construye el contexto compartido `ctx` que reciben TODOS los servicios, rutas y módulos de
// tiempo real. Ver docs/ARCHITECTURE.md §Contexto para la descripción completa.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadConfig } from '../config.js';
import { openDatabase, createTx } from '../db/index.js';
import { createLogger } from './logger.js';
import { createRateLimiter } from './rateLimit.js';
import { createRegistry } from './registry.js';
import { createLoader, listModuleFiles } from './loader.js';
import { createPasswords } from '../auth/passwords.js';
import { createSessions } from '../auth/sessions.js';
import { createAuthMiddleware } from '../auth/middleware.js';
import { createAccountAuth } from '../auth/account.js';
import { createAdultPassword } from '../auth/adultPassword.js';
import { createVisiblePasswords } from '../auth/visiblePasswords.js';
import { createGateway } from '../realtime/gateway.js';

const SERVER_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SERVICES_DIR = join(SERVER_DIR, 'services');
export const REALTIME_DIR = join(SERVER_DIR, 'realtime');

// Servicios centrales, en orden de carga. El resto de server/services/*.js se carga después, por orden alfabético.
const CORE_SERVICES = ['events', 'users', 'wallet', 'inventory', 'packs', 'access', 'maps', 'images', 'sounds', 'control', 'questions', 'progression', 'rewards', 'activity'];
const CORE_FILES = CORE_SERVICES.map((name) => `${name}.js`);

async function loadServices(ctx) {
  const use = async ({ key, module }) => {
    const factory = module.default;
    if (typeof factory !== 'function') return; // módulo auxiliar sin fábrica: no es un servicio
    if (ctx.services[key]) throw new Error(`Servicio duplicado: ${key}`);
    const service = await factory(ctx);
    if (service && typeof service === 'object') ctx.services[key] = service;
  };
  // CORE_ONLY (tests de la base): los servicios de las demás áreas no se cargan.
  const exclude = ctx.config.CORE_ONLY ? listModuleFiles(SERVICES_DIR).filter((file) => !CORE_FILES.includes(file)) : [];
  await ctx.loader.each(SERVICES_DIR, { order: CORE_FILES, required: CORE_FILES, exclude }, use);
  if (ctx.config.EXTRA_DIRS.services) await ctx.loader.each(ctx.config.EXTRA_DIRS.services, {}, use);
  // Segunda fase: cuando TODOS los servicios existen, se llama a init() de los que lo tengan.
  for (const [key, service] of Object.entries(ctx.services)) {
    if (typeof service.init !== 'function') continue;
    try {
      await service.init();
    } catch (error) {
      ctx.loader.report(`${key}.js`, 'init', error, CORE_SERVICES.includes(key));
    }
  }
}

async function loadRealtimeModules(ctx) {
  const use = async ({ file, module }) => {
    if (typeof module.default !== 'function') return;
    await module.default(ctx);
    ctx.log.debug(`módulo de tiempo real cargado: ${file}`);
  };
  if (!ctx.config.CORE_ONLY) await ctx.loader.each(REALTIME_DIR, { exclude: ['gateway.js'] }, use);
  if (ctx.config.EXTRA_DIRS.realtime) await ctx.loader.each(ctx.config.EXTRA_DIRS.realtime, {}, use);
}

/**
 * @param {Partial<import('../config.js').Config> & { now?: () => number, log?: object }} [options]
 */
export async function createContext(options = {}) {
  const config = loadConfig(options);
  const log = options.log ?? createLogger(config.LOG_LEVEL);
  let clock = typeof options.now === 'function' ? options.now : Date.now;
  const now = () => clock();

  const db = await openDatabase(config, log);
  const registry = createRegistry(log);
  const limiter = createRateLimiter({ now, enabled: config.RATE_LIMITS });
  registry.onClose(() => limiter.stop());

  const ctx = {
    config,
    log,
    db,
    tx: createTx(db),
    now,
    /** Cambia el reloj del servidor (solo tests): setClock(() => ms) o setClock(null) para volver al real. */
    setClock(fn) { clock = typeof fn === 'function' ? fn : Date.now; },
    limiter,
    registry,
    loader: createLoader({ strict: config.STRICT_LOAD }),
    services: {},
    auth: null,
    gateway: null,
  };

  const sessions = createSessions(ctx);
  ctx.auth = { passwords: createPasswords(config), sessions, ...createAuthMiddleware(ctx), ...createAccountAuth(ctx) };
  ctx.auth.adultPassword = createAdultPassword(ctx);
  ctx.auth.visiblePasswords = createVisiblePasswords(ctx);   // las que ponen los adultos a los alumnos (docs/CONTROL.md §1.5)
  sessions.purgeExpired();
  const purgeTimer = setInterval(() => sessions.purgeExpired(), 3_600_000);
  purgeTimer.unref();
  registry.onClose(() => clearInterval(purgeTimer));

  ctx.gateway = createGateway(ctx);
  await loadServices(ctx);
  await ctx.auth.adultPassword.init();   // contraseña de adultos (SPEC §10): se siembra desde ADULT_PASSWORD si hace falta
  registry.addMeNotice('chests', (user) => ctx.services.inventory.countChests(user.id));
  await loadRealtimeModules(ctx);
  return ctx;
}

/** Libera todo lo que creó createContext (WebSockets, temporizadores de las áreas y base de datos). */
export async function closeContext(ctx) {
  // Las áreas primero (las salas avisan con room_closed por los WebSockets aún abiertos) y luego el corte.
  await ctx.registry.runClosers();
  await ctx.gateway.close();
  await ctx.registry.runLastClosers();
  if (ctx.db.open) ctx.db.close();
}
