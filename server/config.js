// Configuración del servidor. Cada valor sale, por este orden, de: options de createServer() →
// variables de entorno → valor por defecto. Las claves son las mismas en los tres sitios.
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { ADULT_RULES } from './services/adults.js';

export const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const toInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};
/** Texto que se publica tal cual (GET /healthz): sin caracteres de control, espacios juntados y como mucho 200 caracteres. */
const toPublicText = (value) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200).trim();
const toList = (value) => (Array.isArray(value) ? value : String(value ?? '').split(',')).map((s) => String(s).trim()).filter(Boolean);

/** 'trust proxy' de Express: false, true, nº de saltos o lista de subredes ('loopback, 10.0.0.0/8'). */
function parseTrustProxy(value) {
  if (value === undefined || value === null || value === '' || value === 'false' || value === false) return false;
  if (value === 'true' || value === true) return true;
  if (typeof value === 'number') return value;
  return /^\d+$/.test(value) ? Number(value) : value;
}

/**
 * PIN de adultos de la instalación (ADULT_MASTER_PIN). Es un SECRETO: se pone en la configuración del
 * servidor (panel de la plataforma o archivo .env que no se sube a ningún sitio), nunca en el código.
 * Vacío = sin PIN maestro. Con otro formato que no sean exactamente ADULT_RULES.pinLength cifras, el
 * servidor no arranca (el mensaje explica por qué, sin repetir el valor).
 */
export function parseAdultMasterPin(value) {
  const pin = String(value ?? '').trim();
  if (!pin) return '';
  if (!new RegExp(`^\\d{${ADULT_RULES.pinLength}}$`).test(pin)) {
    throw new Error(`ADULT_MASTER_PIN tiene que ser exactamente ${ADULT_RULES.pinLength} cifras (solo números del 0 al 9, sin letras, espacios ni signos). Corrígela en la configuración del servidor (panel de la plataforma o archivo .env) o déjala vacía.`);
  }
  return pin;
}

/**
 * Límites de frecuencia (ventana en ms, máximo de intentos). Se pueden ajustar con options.RATE_LIMIT_RULES
 * o, solo el máximo, con variables de entorno RATE_LIMIT_<NOMBRE> (apiIp → RATE_LIMIT_API_IP).
 */
export const DEFAULT_RATE_LIMIT_RULES = {
  apiIp: { windowMs: 60_000, max: 3000 },       // global por IP, solo peticiones SIN sesión (con sesión cuenta apiUser)
  apiUser: { windowMs: 60_000, max: 300 },      // global por usuario
  registerIp: { windowMs: 3_600_000, max: 60 }, // registros por IP (una clase registrándose a la vez)
  loginIp: { windowMs: 300_000, max: 100 },     // intentos de login FALLIDOS por IP (acertar no cuenta)
  loginUser: { windowMs: 600_000, max: 8 },     // intentos de login por apodo desde una misma IP (acertar los borra)
  loginUserAll: { windowMs: 600_000, max: 50 }, // intentos de login por apodo desde todas las IP juntas
  recoverIp: { windowMs: 3_600_000, max: 30 },  // intentos de recuperación por IP
  recoverUser: { windowMs: 3_600_000, max: 5 }, // intentos de recuperación por apodo desde una misma IP (acertar los borra)
  recoverUserAll: { windowMs: 3_600_000, max: 25 }, // intentos de recuperación por apodo desde todas las IP juntas
  availableIp: { windowMs: 60_000, max: 60 },   // comprobaciones de apodo por IP
  passwordUser: { windowMs: 3_600_000, max: 10 }, // cambios de contraseña por usuario
};

/** Variable de entorno que ajusta el máximo de una regla: apiIp → RATE_LIMIT_API_IP. */
export const rateLimitEnvName = (rule) => `RATE_LIMIT_${rule.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}`;

/** Máximos de los límites de frecuencia que vienen del entorno (enteros > 0; lo demás se ignora). */
function rateLimitRulesFromEnv(env) {
  const out = {};
  for (const [rule, value] of Object.entries(DEFAULT_RATE_LIMIT_RULES)) {
    const raw = env[rateLimitEnvName(rule)];
    const max = /^\s*\d+\s*$/.test(raw ?? '') ? Number.parseInt(raw, 10) : 0;
    if (max > 0) out[rule] = { ...value, max };
  }
  return out;
}

/**
 * @typedef {object} Config
 * @property {number} PORT             puerto HTTP (0 = aleatorio)
 * @property {string} HOST             interfaz de escucha
 * @property {string} DATA_DIR         carpeta del archivo SQLite (':memory:' para BD en memoria)
 * @property {string} CONTENT_DIR      carpeta con packs.manifest.json y packs/
 * @property {string} PUBLIC_DIR       carpeta de estáticos del cliente
 * @property {string} SHARED_DIR       carpeta servida en /shared
 * @property {'development'|'production'|'test'} NODE_ENV
 * @property {boolean} isProduction
 * @property {number} SESSION_DAYS     duración (deslizante) de la sesión
 * @property {boolean|number|string} TRUST_PROXY
 * @property {string[]} ADMIN_USERS    apodos normalizados con acceso a /api/admin
 * @property {string[]} ALLOWED_ORIGINS orígenes extra admitidos (además del propio)
 * @property {boolean} RATE_LIMITS     false desactiva todos los límites (tests)
 * @property {typeof DEFAULT_RATE_LIMIT_RULES} RATE_LIMIT_RULES
 * @property {number} SCRYPT_COST      parámetro N de scrypt (potencia de 2)
 * @property {string} LOG_LEVEL        'debug' | 'info' | 'warn' | 'error' | 'silent'
 * @property {boolean} COOKIE_SECURE   atributo Secure de la cookie de sesión
 * @property {boolean} STRICT_LOAD     true = un módulo de servicios/rutas/tiempo real que falle al cargar tumba el arranque (por defecto solo en producción)
 * @property {number} WS_HEARTBEAT_MS  intervalo del ping del WebSocket
 * @property {{ services?: string, routes?: string, realtime?: string }} EXTRA_DIRS  carpetas adicionales de módulos (solo por options; para tests)
 * @property {number} WS_MAX_PAYLOAD   tamaño máximo (bytes) de un mensaje WebSocket
 * @property {string} PRIVACY_CONTROLLER responsable de los datos (nombre del centro, asociación o persona) que se publica en GET /healthz; vacío = sin publicar
 * @property {string} PRIVACY_CONTACT    contacto de privacidad (correo o dirección) que se publica en GET /healthz; vacío = sin publicar
 * @property {string} ADULT_MASTER_PIN   SECRETO. PIN inicial de la zona de adultos para TODA la instalación (modo maestro: abre la zona de
 *                                       cualquier cuenta). Solo se usa para sembrarlo en la base la primera vez (o con tools/reset-adult-pin.mjs):
 *                                       el que se cambie desde la zona prevalece. Vacío = cada cuenta crea su PIN (puerta parental). Nunca se publica ni se escribe en el log.
 * @property {boolean} CORE_ONLY       true = carga solo los servicios centrales y las rutas de la base, más EXTRA_DIRS (solo por options; para los tests de la base)
 */

/**
 * @param {Partial<Config>} [options]
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {Config}
 */
export function loadConfig(options = {}, env = process.env) {
  const pick = (key, fallback) => (options[key] !== undefined ? options[key] : env[key] !== undefined && env[key] !== '' ? env[key] : fallback);
  const NODE_ENV = pick('NODE_ENV', 'development');
  const isProduction = NODE_ENV === 'production';
  const dataDir = pick('DATA_DIR', join(ROOT_DIR, 'data'));
  const rateLimits = pick('RATE_LIMITS', true);
  const cookieSecure = pick('COOKIE_SECURE', isProduction);
  const toBool = (value) => !(value === false || value === 'false' || value === '0');
  return {
    PORT: toInt(pick('PORT', 3000), 3000),
    HOST: pick('HOST', '0.0.0.0'),
    DATA_DIR: dataDir === ':memory:' ? dataDir : resolve(dataDir),
    CONTENT_DIR: resolve(pick('CONTENT_DIR', join(ROOT_DIR, 'content'))),
    PUBLIC_DIR: resolve(pick('PUBLIC_DIR', join(ROOT_DIR, 'public'))),
    SHARED_DIR: resolve(pick('SHARED_DIR', join(ROOT_DIR, 'shared'))),
    NODE_ENV,
    isProduction,
    SESSION_DAYS: Math.max(1, toInt(pick('SESSION_DAYS', 30), 30)),
    TRUST_PROXY: parseTrustProxy(pick('TRUST_PROXY', false)),
    ADMIN_USERS: toList(pick('ADMIN_USERS', '')),
    ALLOWED_ORIGINS: toList(pick('ALLOWED_ORIGINS', '')).map((o) => o.replace(/\/+$/, '').toLowerCase()),
    RATE_LIMITS: toBool(rateLimits),
    RATE_LIMIT_RULES: { ...DEFAULT_RATE_LIMIT_RULES, ...rateLimitRulesFromEnv(env), ...(options.RATE_LIMIT_RULES ?? {}) },
    SCRYPT_COST: toInt(pick('SCRYPT_COST', 16384), 16384),
    LOG_LEVEL: pick('LOG_LEVEL', NODE_ENV === 'test' ? 'silent' : 'info'),
    COOKIE_SECURE: toBool(cookieSecure),
    STRICT_LOAD: toBool(pick('STRICT_LOAD', isProduction)),
    EXTRA_DIRS: { ...(options.EXTRA_DIRS ?? {}) },
    CORE_ONLY: options.CORE_ONLY === true,
    WS_HEARTBEAT_MS: Math.max(50, toInt(pick('WS_HEARTBEAT_MS', 30_000), 30_000)),
    WS_MAX_PAYLOAD: Math.max(256, toInt(pick('WS_MAX_PAYLOAD', 16 * 1024), 16 * 1024)),
    PRIVACY_CONTROLLER: toPublicText(pick('PRIVACY_CONTROLLER', '')),
    PRIVACY_CONTACT: toPublicText(pick('PRIVACY_CONTACT', '')),
    ADULT_MASTER_PIN: parseAdultMasterPin(pick('ADULT_MASTER_PIN', '')),
  };
}
