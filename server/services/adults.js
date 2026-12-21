// Zona de adultos (SPEC §10): puerta parental, PIN de 4 dígitos y «sesión de adulto» de 10 minutos.
//
// Hay dos formas de abrirla:
//
// A. MODO MAESTRO (decisión del dueño: él es el único adulto de la instalación, familia o clase). Activo
//    cuando la configuración trae ADULT_MASTER_PIN o ya hay un PIN maestro guardado en la base (app_kv,
//    clave MASTER_PIN_KEY). Un único PIN abre la zona de CUALQUIER cuenta; los PIN por cuenta se ignoran
//    y la puerta aritmética, la creación de PIN y el restablecimiento con el código de recuperación del
//    niño quedan desactivados (403 master_pin_mode). El PIN maestro se cambia desde dentro de la zona
//    (POST /pin/change con el PIN actual) y ese cambio persiste: ADULT_MASTER_PIN solo siembra el valor
//    inicial cuando no hay nada guardado (o al usar tools/reset-adult-pin.mjs). Como el PIN abre todas
//    las cuentas, además del bloqueo por cuenta hay límites de fallos por IP y globales.
//
// B. MODO POR CUENTA (sin ADULT_MASTER_PIN ni PIN maestro guardado, para otras instalaciones):
//   1. Puerta parental: el servidor propone una multiplicación de tres cifras por dos (p. ej. 347 × 68),
//      fuera de lo que un niño de primaria resuelve de cabeza. Caduca a los 2 minutos y admite 3 intentos.
//      Pedir «otra operación» tiene tope (5 cada 10 minutos): así no se puede ir cambiando hasta dar con
//      una fácil. Al acertar se entrega un `gateToken` (5 min, un solo uso).
//   2. PIN: la primera vez se crea con el gateToken; después se entra con el PIN. 5 fallos seguidos
//      bloquean el PIN 15 minutos (el doble en cada bloqueo sucesivo, hasta 24 h).
//
// En los dos modos, la sesión de adulto es un token aleatorio que el cliente envía en la cabecera
// X-Adult-Token. Vale 10 minutos, solo para ese usuario y esa sesión de navegador. En el servidor se
// guarda su SHA-256.
//
// Retos y tokens viven en memoria (son de vida corta: reiniciar el servidor solo obliga a volver a
// escribir el PIN). Los fallos del PIN por cuenta sí se guardan en la BD (user_kv) para que un reinicio
// no los borre; los límites por IP y globales del modo maestro viven en memoria.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { DIFFICULTIES, ONLINE_PERMISSIONS } from '../../shared/constants.js';
import { AppError, errors } from '../lib/errors.js';
import { addDays, gameDay, toIso } from '../lib/dates.js';

export const ADULT_TOKEN_HEADER = 'x-adult-token';
export const ADULT_RULES = Object.freeze({
  pinLength: 4,                // cifras del PIN (también el de ADULT_MASTER_PIN)
  gateTtlMs: 120_000,          // lo que dura un reto de la puerta
  gateAttempts: 3,             // intentos por reto
  gateMaxFails: 6,             // fallos en la ventana antes de bloquear la puerta
  gateFailWindowMs: 600_000,
  gateBlockMs: 300_000,
  gateMaxChallenges: 5,        // operaciones nuevas que se pueden pedir en la ventana (gateFailWindowMs)
  gateTokenTtlMs: 300_000,     // tiempo para crear/restablecer el PIN tras pasar la puerta
  sessionMs: 600_000,          // duración de la sesión de adulto
  sessionsPerUser: 5,
  pinMaxFails: 5,
  pinLockMs: 900_000,          // primer bloqueo; cada bloqueo seguido dura el doble
  pinLockMaxMs: 86_400_000,
  resetMaxFails: 5,            // códigos de recuperación equivocados en /pin/reset por ventana (contador propio)
  resetWindowMs: 3_600_000,
  breakMin: 15,                // aviso de descanso: 0 = desactivado, o entre 15 y 120 minutos
  breakMax: 120,
  // Modo maestro: el mismo PIN abre todas las cuentas, así que los fallos también se cuentan por IP y en total.
  masterIpMaxFails: 10,        // PIN maestros equivocados por IP en la ventana; después, esa IP espera al final de la ventana
  masterIpWindowMs: 3_600_000,
  masterGlobalMaxFails: 30,    // PIN maestros equivocados en total en la ventana; después, nadie puede entrar durante masterGlobalBlockMs
  masterGlobalWindowMs: 3_600_000,
  masterGlobalBlockMs: 900_000,
});

/** Clave de app_kv con el PIN maestro: JSON { hash (scrypt), source: 'env'|'zone'|'tool', updatedAt (ms) }. */
export const MASTER_PIN_KEY = 'adults:master-pin';
/** Texto que se guarda en app_kv para el PIN maestro (lo usa también tools/reset-adult-pin.mjs). */
export const masterPinRecord = (hash, source, updatedAt) => JSON.stringify({ hash, source, updatedAt });

const PIN_KEY = 'adults:pin';
const RESET_KEY = 'adults:reset';
// Fecha (ms) del último PIN restablecido con el código de recuperación. El niño ve ese código al
// registrarse: si lo usa para cambiar el PIN, el adulto lo ve en la entrada de la zona (status.pinResetAt).
const PIN_RESET_AT_KEY = 'adults:pin-reset-at';
const PIN_REGEX = new RegExp(`^\\d{${ADULT_RULES.pinLength}}$`);
const TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;
const HISTORY_DAYS = 14;
const PERMISSION_TEXTS = {
  all: { name: 'Todo permitido', description: 'Puede jugar batallas rápidas contra otros jugadores y entrar en salas con código.' },
  'private-only': { name: 'Solo salas con código', description: 'Solo puede jugar con quien le dé un código de sala (familia, amigos, clase).' },
  off: { name: 'Sin juego online', description: 'Solo puede jugar a los modos individuales y no recibe solicitudes de amistad nuevas.' },
};

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
const seconds = (ms) => Math.max(1, Math.ceil(ms / 1000));
const percent = (correct, answers) => (answers > 0 ? Math.round((correct / answers) * 100) : 0);
const average = (totalMs, answers) => (answers > 0 ? Math.round(totalMs / answers) : 0);

const adultRequired = (reason) => new AppError('adult_required', 'Esta parte es solo para personas adultas. Hay que escribir el PIN.', 403, { reason });

/**
 * Resumen de aprendizaje calculado directamente de answer_stats. Es el plan B de learning() cuando
 * el servicio de estadísticas (services/stats.js, otra área) no está cargado; devuelve las mismas
 * claves principales: totals, byPack, bestPack, weakestPack, byDifficulty y days.
 * @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx
 * @param {{ id: number }} user
 */
export function learningFromAnswerStats(ctx, user) {
  const sums = 'COALESCE(SUM(answers), 0) AS answers, COALESCE(SUM(correct), 0) AS correct, COALESCE(SUM(total_ms), 0) AS totalMs';
  const summarize = (row) => ({ answers: row?.answers ?? 0, correct: row?.correct ?? 0, accuracy: percent(row?.correct ?? 0, row?.answers ?? 0), avgMs: average(row?.totalMs ?? 0, row?.answers ?? 0) });
  const totals = ctx.db.prepare(`SELECT ${sums}, COUNT(DISTINCT day) AS days FROM answer_stats WHERE user_id = ?`).get(user.id);
  const packRows = new Map(ctx.db.prepare(`SELECT pack_id AS packId, ${sums} FROM answer_stats WHERE user_id = ? GROUP BY pack_id`).all(user.id).map((row) => [row.packId, row]));
  const difficultyRows = new Map(ctx.db.prepare(`SELECT difficulty, ${sums} FROM answer_stats WHERE user_id = ? GROUP BY difficulty`).all(user.id).map((row) => [row.difficulty, row]));
  const from = addDays(gameDay(ctx.now()), -(HISTORY_DAYS - 1));
  const dayRows = new Map(ctx.db.prepare(`SELECT day, ${sums} FROM answer_stats WHERE user_id = ? AND day >= ? GROUP BY day`).all(user.id, from).map((row) => [row.day, row]));

  const byPack = ctx.services.packs.list().filter((pack) => packRows.has(pack.id))
    .map((pack) => ({ packId: pack.id, name: pack.name, emoji: pack.emoji, ...summarize(packRows.get(pack.id)) }));
  const rated = byPack.filter((pack) => pack.answers >= 10).sort((a, b) => b.accuracy - a.accuracy || b.answers - a.answers);
  return {
    totals: { ...summarize(totals), daysPlayed: totals.days },
    byPack,
    bestPack: rated[0]?.packId ?? null,
    weakestPack: rated.length > 1 ? rated.at(-1).packId : null,
    byDifficulty: Object.values(DIFFICULTIES).map((d) => ({ difficulty: d.id, name: d.name, icon: d.icon, ...summarize(difficultyRows.get(d.id)) })),
    days: Array.from({ length: HISTORY_DAYS }, (_, i) => addDays(from, i)).map((day) => ({ day, ...summarize(dayRows.get(day)) })),
  };
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, auth: any, registry: any, services: any }} ctx
 */
export default function createAdultsService(ctx) {
  const users = () => ctx.services.users;
  /** @type {Map<number, { id: string, answer: number, expiresAt: number, attemptsLeft: number }>} un reto vivo por usuario */
  const challenges = new Map();
  /** @type {Map<number, { fails: number, windowEnd: number, blockedUntil: number }>} */
  const gateFails = new Map();
  /** @type {Map<number, { count: number, windowEnd: number }>} operaciones pedidas por usuario en la ventana */
  const gateRequests = new Map();
  /** @type {Map<string, { userId: number, expiresAt: number }>} hash del gateToken → dueño */
  const gateTokens = new Map();
  /** @type {Map<string, { userId: number, sessionHash: string, expiresAt: number }>} hash del token de adulto → sesión */
  const sessions = new Map();

  /** Modo maestro: fallos de PIN por IP y en total (en memoria). @type {Map<string, { fails: number, windowEnd: number, warned?: boolean }>} */
  const masterIpFails = new Map();
  /** @type {{ fails: number, windowEnd: number, blockedUntil: number }} */
  let masterGlobal = { fails: 0, windowEnd: 0, blockedUntil: 0 };

  ctx.registry.onClose(() => { challenges.clear(); gateFails.clear(); gateRequests.clear(); gateTokens.clear(); sessions.clear(); masterIpFails.clear(); });

  function prune() {
    const now = ctx.now();
    for (const map of [gateTokens, sessions]) for (const [key, entry] of map) if (entry.expiresAt <= now) map.delete(key);
    for (const [userId, challenge] of challenges) if (challenge.expiresAt <= now) challenges.delete(userId);
    for (const [userId, entry] of gateFails) if (entry.windowEnd <= now && entry.blockedUntil <= now) gateFails.delete(userId);
    for (const [userId, entry] of gateRequests) if (entry.windowEnd <= now) gateRequests.delete(userId);
    for (const [ip, entry] of masterIpFails) if (entry.windowEnd <= now) masterIpFails.delete(ip);
  }

  // ───────────────────────── PIN maestro (modo maestro) ─────────────────────────

  const readKv = ctx.db.prepare('SELECT value FROM app_kv WHERE key = ?');
  const insertKv = ctx.db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO NOTHING');
  const upsertKv = ctx.db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at');

  /** PIN maestro guardado en la base, o null. Se lee en cada uso: así vale lo que escriba tools/reset-adult-pin.mjs sin reiniciar. */
  function storedMaster() {
    const row = readKv.get(MASTER_PIN_KEY);
    if (!row) return null;
    try {
      const value = JSON.parse(row.value);
      return typeof value?.hash === 'string' && value.hash ? value : null;
    } catch {
      return null;
    }
  }

  /** ¿Se entra con el PIN maestro? Sí si la configuración trae ADULT_MASTER_PIN o ya hay uno guardado. */
  const masterMode = () => Boolean(ctx.config.ADULT_MASTER_PIN) || storedMaster() !== null;

  /** Si no hay PIN maestro guardado y ADULT_MASTER_PIN está definida, la guarda (cifrada). Nunca pisa uno guardado. */
  async function seedMaster() {
    if (storedMaster() || !ctx.config.ADULT_MASTER_PIN) return false;
    const hash = await ctx.auth.passwords.hash(ctx.config.ADULT_MASTER_PIN);
    return insertKv.run(MASTER_PIN_KEY, masterPinRecord(hash, 'env', ctx.now()), ctx.now()).changes > 0;
  }

  async function masterHash() {
    if (!storedMaster()) await seedMaster();
    return storedMaster()?.hash ?? null;
  }

  async function verifyMaster(pin) {
    const hash = await masterHash();
    return hash !== null && typeof pin === 'string' && PIN_REGEX.test(pin) && ctx.auth.passwords.verify(pin, hash);
  }

  const masterModeError = () => errors.forbidden('En este servidor la zona de adultos se abre con el PIN de adultos de la instalación. Escríbelo para entrar.', { reason: 'master_pin_mode' });
  function assertAccountMode() {
    if (masterMode()) throw masterModeError();
  }

  const MASTER_LOCK_TEXT = {
    ip: 'Se han escrito demasiados PIN equivocados desde esta conexión. Inténtalo más tarde.',
    global: 'La entrada a la zona de adultos está en pausa por demasiados PIN equivocados. Inténtalo más tarde.',
  };
  const masterLocked = (scope, lockedUntil, field) => errors.rateLimited(MASTER_LOCK_TEXT[scope], {
    ...(field ? { field } : {}), reason: 'pin_locked', scope, lockedUntil: toIso(lockedUntil), retryAfterSeconds: seconds(lockedUntil - ctx.now()),
  });

  /** Estado vigente de la ventana global y de la de una IP (empiezan de cero cuando caducan). */
  function masterWindows(ip) {
    const now = ctx.now();
    if (masterGlobal.windowEnd <= now && masterGlobal.blockedUntil <= now) masterGlobal = { fails: 0, windowEnd: now + ADULT_RULES.masterGlobalWindowMs, blockedUntil: 0 };
    let byIp = masterIpFails.get(ip);
    if (!byIp || byIp.windowEnd <= now) masterIpFails.set(ip, byIp = { fails: 0, windowEnd: now + ADULT_RULES.masterIpWindowMs });
    return { now, global: masterGlobal, byIp };
  }

  /** Bloqueo vigente de la entrada con el PIN maestro para esa IP: { until (0 si no lo hay), scope: 'global' | 'ip' | null }. */
  function masterLock(ip) {
    const { now, global, byIp } = masterWindows(ip);
    if (global.blockedUntil > now) return { until: global.blockedUntil, scope: 'global' };
    if (global.fails >= ADULT_RULES.masterGlobalMaxFails) return { until: global.windowEnd, scope: 'global' };
    return byIp.fails >= ADULT_RULES.masterIpMaxFails ? { until: byIp.windowEnd, scope: 'ip' } : { until: 0, scope: null };
  }

  /**
   * Cuenta un intento con el PIN maestro ANTES de comprobarlo, en la cuenta, en la IP y en el total, sin
   * ningún await por medio: así una ráfaga de peticiones en paralelo no se salta los límites. Lanza
   * 429 pin_locked (details.scope 'global' | 'ip' | 'account') si alguno está agotado.
   * @returns {{ attemptsLeft: number, failed: () => Error, succeeded: () => void }}
   */
  function countMasterAttempt(userId, ip, field) {
    const { now, global, byIp } = masterWindows(ip);
    if (global.blockedUntil > now) throw masterLocked('global', global.blockedUntil, field);
    if (global.fails >= ADULT_RULES.masterGlobalMaxFails) throw masterLocked('global', global.windowEnd, field);
    if (byIp.fails >= ADULT_RULES.masterIpMaxFails) throw masterLocked('ip', byIp.windowEnd, field);
    const account = countPinAttempt(userId);   // lanza pin_locked (cuenta) si esa cuenta está bloqueada
    global.fails++;
    byIp.fails++;
    return {
      /** Error que toca tras confirmar que el PIN era incorrecto (y, si se llega al tope global, bloquea y avisa en el log). */
      failed() {
        const at = ctx.now();
        if (global.fails >= ADULT_RULES.masterGlobalMaxFails && !(global.blockedUntil > at)) {
          global.blockedUntil = at + ADULT_RULES.masterGlobalBlockMs;
          global.windowEnd = global.blockedUntil;
          ctx.log.warn(`Zona de adultos: ${ADULT_RULES.masterGlobalMaxFails} PIN de adultos equivocados en menos de ${Math.round(ADULT_RULES.masterGlobalWindowMs / 60_000)} minutos. La entrada queda en pausa para todos durante ${Math.round(ADULT_RULES.masterGlobalBlockMs / 60_000)} minutos. Si no has sido tú, puede que alguien esté intentando adivinar el PIN: cámbialo desde la zona de adultos.`);
        }
        // También para los intentos que ya estaban en marcha cuando empezó la pausa.
        if (global.blockedUntil > at) return masterLocked('global', global.blockedUntil, field);
        if (byIp.fails >= ADULT_RULES.masterIpMaxFails) {
          if (!byIp.warned) ctx.log.warn(`Zona de adultos: ${ADULT_RULES.masterIpMaxFails} PIN de adultos equivocados desde una misma conexión; queda en pausa hasta ${toIso(byIp.windowEnd)}.`);
          byIp.warned = true;
          return masterLocked('ip', byIp.windowEnd, field);
        }
        if (account.attemptsLeft <= 0) return pinLocked(account.lockedUntil);
        const attemptsLeft = Math.min(account.attemptsLeft, ADULT_RULES.masterIpMaxFails - byIp.fails, ADULT_RULES.masterGlobalMaxFails - global.fails);
        return errors.validation(field === 'currentPin' ? 'Ese no es el PIN de adultos actual.' : 'Ese PIN no es correcto.', { field: field ?? 'pin', reason: 'wrong_pin', attemptsLeft });
      },
      /** El PIN era el bueno: este intento no cuenta como fallo en ningún sitio. */
      succeeded() {
        global.fails = Math.max(0, global.fails - 1);
        byIp.fails = Math.max(0, byIp.fails - 1);
        clearPinAttempts(userId);
      },
    };
  }

  /** Al arrancar: siembra el PIN maestro desde ADULT_MASTER_PIN si hace falta y cuenta en el log en qué modo está la zona. */
  async function init() {
    if (await seedMaster()) {
      ctx.log.info('Zona de adultos: PIN de adultos de la instalación guardado a partir de ADULT_MASTER_PIN.');
      return;
    }
    const stored = storedMaster();
    if (!stored) return;
    if (ctx.config.ADULT_MASTER_PIN && !(await ctx.auth.passwords.verify(ctx.config.ADULT_MASTER_PIN, stored.hash))) {
      ctx.log.info('Zona de adultos: el PIN de adultos se cambió desde la propia zona y se mantiene ese (ADULT_MASTER_PIN solo pone el inicial). Para volver al de ADULT_MASTER_PIN: node tools/reset-adult-pin.mjs');
    } else if (!ctx.config.ADULT_MASTER_PIN) {
      ctx.log.info('Zona de adultos: se entra con el PIN de adultos de la instalación guardado en la base de datos.');
    }
  }

  // ───────────────────────── puerta parental ─────────────────────────

  function assertGateOpen(userId) {
    const entry = gateFails.get(userId);
    const wait = (entry?.blockedUntil ?? 0) - ctx.now();
    if (wait > 0) throw errors.rateLimited('Demasiados intentos. Espera unos minutos antes de volver a probar.', { reason: 'gate_blocked', retryAfterSeconds: seconds(wait) });
  }

  function countGateFail(userId) {
    const now = ctx.now();
    let entry = gateFails.get(userId);
    if (!entry || entry.windowEnd <= now) entry = { fails: 0, windowEnd: now + ADULT_RULES.gateFailWindowMs, blockedUntil: 0 };
    entry.fails++;
    if (entry.fails >= ADULT_RULES.gateMaxFails) Object.assign(entry, { fails: 0, blockedUntil: now + ADULT_RULES.gateBlockMs });
    gateFails.set(userId, entry);
  }

  /** Cuenta una operación pedida; pasado el tope de la ventana, la puerta se bloquea como con los fallos. */
  function countGateRequest(userId) {
    const now = ctx.now();
    let entry = gateRequests.get(userId);
    if (!entry || entry.windowEnd <= now) entry = { count: 0, windowEnd: now + ADULT_RULES.gateFailWindowMs };
    if (entry.count >= ADULT_RULES.gateMaxChallenges) {
      throw errors.rateLimited('Has pedido muchas operaciones seguidas. Espera unos minutos antes de volver a probar.', { reason: 'gate_blocked', retryAfterSeconds: seconds(entry.windowEnd - now) });
    }
    entry.count++;
    gateRequests.set(userId, entry);
  }

  /**
   * Genera el reto de la puerta parental (sustituye al anterior de ese usuario): un número de tres cifras
   * por uno de dos, sin ceros ni unos en las decenas y las unidades, que harían la cuenta fácil (nada de
   * 300 × 20, 211 × 11 o 125 × 41). El resultado cabe en 5 cifras (como mucho 999 × 98).
   * @returns {{ challengeId: string, a: number, b: number, question: string, attempts: number, expiresInSeconds: number }}
   */
  function createChallenge(userId) {
    assertAccountMode();
    prune();
    assertGateOpen(userId);
    countGateRequest(userId);
    const digit = () => randomInt(2, 10);
    const a = randomInt(1, 10) * 100 + digit() * 10 + digit();
    let b;
    do b = digit() * 10 + digit(); while (b % 11 === 0); // 33, 77... son más fáciles
    const challenge = { id: randomUUID(), answer: a * b, expiresAt: ctx.now() + ADULT_RULES.gateTtlMs, attemptsLeft: ADULT_RULES.gateAttempts };
    challenges.set(userId, challenge);
    return { challengeId: challenge.id, a, b, question: `${a} × ${b}`, attempts: challenge.attemptsLeft, expiresInSeconds: seconds(ADULT_RULES.gateTtlMs) };
  }

  /**
   * Comprueba la respuesta del reto. Si acierta, entrega el gateToken para crear o restablecer el PIN.
   * @returns {{ ok: true, gateToken: string, expiresInSeconds: number, hasPin: boolean }}
   */
  function answerChallenge(user, challengeId, answer) {
    assertAccountMode();
    prune();
    assertGateOpen(user.id);
    const challenge = challenges.get(user.id);
    if (!challenge || challenge.id !== challengeId) {
      throw errors.conflict('Esa operación ha caducado. Pide otra.', { reason: 'gate_expired' });
    }
    if (answer !== challenge.answer) {
      challenge.attemptsLeft--;
      countGateFail(user.id);
      if (challenge.attemptsLeft <= 0) challenges.delete(user.id);
      throw errors.validation('Ese resultado no es correcto.', { field: 'answer', reason: 'wrong_answer', attemptsLeft: Math.max(0, challenge.attemptsLeft) });
    }
    challenges.delete(user.id);
    gateFails.delete(user.id);
    gateRequests.delete(user.id);
    const gateToken = newToken();
    gateTokens.set(hashToken(gateToken), { userId: user.id, expiresAt: ctx.now() + ADULT_RULES.gateTokenTtlMs });
    return { ok: true, gateToken, expiresInSeconds: seconds(ADULT_RULES.gateTokenTtlMs), hasPin: user.hasAdultPin };
  }

  /** Comprueba (sin gastarlo) que el gateToken es de ese usuario y sigue vivo. Devuelve su hash. */
  function requireGateToken(userId, gateToken) {
    prune();
    const hash = typeof gateToken === 'string' && TOKEN_REGEX.test(gateToken) ? hashToken(gateToken) : null;
    if (!hash || gateTokens.get(hash)?.userId !== userId) {
      throw errors.forbidden('Primero hay que resolver la operación de la puerta.', { reason: 'gate_required' });
    }
    return hash;
  }

  // ───────────────────────── PIN ─────────────────────────

  function parsePin(pin, field = 'pin') {
    if (typeof pin !== 'string' || !PIN_REGEX.test(pin)) throw errors.validation(`El PIN debe tener ${ADULT_RULES.pinLength} números.`, { field });
    return pin;
  }

  const pinState = (userId) => ({ fails: 0, locks: 0, lockedUntil: 0, ...users().getData(userId, PIN_KEY, {}) });

  const pinLocked = (lockedUntil) => errors.rateLimited('El PIN está bloqueado por demasiados fallos. Inténtalo más tarde.', {
    reason: 'pin_locked', lockedUntil: toIso(lockedUntil), retryAfterSeconds: seconds(lockedUntil - ctx.now()),
  });

  /**
   * Cuenta un intento ANTES de comprobarlo (así varias peticiones a la vez no se saltan el límite).
   * Si el PIN resulta correcto, clearPinAttempts() lo borra todo. Lanza 'rate_limited' si está bloqueado.
   * @returns {{ attemptsLeft: number, lockedUntil: number }} estado si este intento resulta ser un fallo
   */
  function countPinAttempt(userId) {
    return ctx.tx(() => {
      const now = ctx.now();
      const state = pinState(userId);
      if (state.lockedUntil > now) throw pinLocked(state.lockedUntil);
      state.fails++;
      if (state.fails >= ADULT_RULES.pinMaxFails) {
        state.locks++;
        state.fails = 0;
        state.lockedUntil = now + Math.min(ADULT_RULES.pinLockMs * 2 ** (state.locks - 1), ADULT_RULES.pinLockMaxMs);
      }
      users().setData(userId, PIN_KEY, state);
      return { attemptsLeft: state.lockedUntil > now ? 0 : ADULT_RULES.pinMaxFails - state.fails, lockedUntil: state.lockedUntil };
    });
  }

  const clearPinAttempts = (userId) => users().deleteData(userId, PIN_KEY);

  /**
   * Como countPinAttempt, pero para el código de recuperación de /pin/reset y con su PROPIO contador:
   * si compartiera el del PIN, bastaría con fallar el PIN a propósito para que el adulto que SÍ tiene
   * el código tampoco pudiera ponerlo nuevo. Cuenta ANTES de comprobar. 5 fallos por hora.
   * @returns {{ attemptsLeft: number, lockedUntil: number }} estado si este intento resulta ser un fallo
   */
  function countResetAttempt(userId) {
    return ctx.tx(() => {
      const now = ctx.now();
      let state = users().getData(userId, RESET_KEY, null);
      if (!state || !(state.windowEnd > now)) state = { fails: 0, windowEnd: now + ADULT_RULES.resetWindowMs };
      if (state.fails >= ADULT_RULES.resetMaxFails) throw resetLocked(state.windowEnd);
      state.fails++;
      users().setData(userId, RESET_KEY, state);
      const attemptsLeft = ADULT_RULES.resetMaxFails - state.fails;
      return { attemptsLeft, lockedUntil: attemptsLeft > 0 ? 0 : state.windowEnd };
    });
  }

  const resetLocked = (lockedUntil) => errors.rateLimited('Demasiados códigos de recuperación equivocados. Inténtalo más tarde.', {
    field: 'recoveryCode', reason: 'reset_locked', lockedUntil: toIso(lockedUntil), retryAfterSeconds: seconds(lockedUntil - ctx.now()),
  });

  /** Lanza el error que toca tras un intento fallido (bloqueado, o «te quedan N intentos»). */
  function pinFailure(attempt, message, field, reason) {
    if (attempt.attemptsLeft <= 0) return pinLocked(attempt.lockedUntil);
    return errors.validation(message, { field, reason, attemptsLeft: attempt.attemptsLeft });
  }

  // ───────────────────────── sesión de adulto ─────────────────────────

  function openSession(userId, sessionHash) {
    prune();
    const mine = [...sessions].filter(([, entry]) => entry.userId === userId);
    for (const [hash] of mine.slice(0, Math.max(0, mine.length - ADULT_RULES.sessionsPerUser + 1))) sessions.delete(hash);
    const adultToken = newToken();
    const expiresAt = ctx.now() + ADULT_RULES.sessionMs;
    sessions.set(hashToken(adultToken), { userId, sessionHash, expiresAt });
    return { adultToken, expiresAt: toIso(expiresAt), expiresInSeconds: seconds(ADULT_RULES.sessionMs) };
  }

  /**
   * Valida el token de adulto de una petición. Lanza 'adult_required' (403) con
   * details.reason = 'missing' | 'invalid' | 'expired'.
   * @param {number} userId @param {string} sessionHash hash de la sesión de navegador (req.session.tokenHash)
   * @param {unknown} token valor de la cabecera X-Adult-Token
   * @returns {{ expiresAt: number }}
   */
  function requireSession(userId, sessionHash, token) {
    if (token === undefined || token === null || token === '') throw adultRequired('missing');
    if (typeof token !== 'string' || !TOKEN_REGEX.test(token)) throw adultRequired('invalid');
    const hash = hashToken(token);
    const entry = sessions.get(hash);
    if (!entry || entry.userId !== userId || entry.sessionHash !== sessionHash) throw adultRequired('invalid');
    if (entry.expiresAt <= ctx.now()) {
      sessions.delete(hash);
      throw adultRequired('expired');
    }
    return { expiresAt: entry.expiresAt };
  }

  /** Cierra la sesión de adulto (botón «Salir de la zona de adultos»). */
  function closeSession(token) {
    if (typeof token === 'string' && TOKEN_REGEX.test(token)) sessions.delete(hashToken(token));
    return { ok: true };
  }

  /** Olvida todo lo de un usuario (al borrar la cuenta). */
  function forgetUser(userId) {
    challenges.delete(userId);
    gateFails.delete(userId);
    for (const map of [gateTokens, sessions]) for (const [key, entry] of map) if (entry.userId === userId) map.delete(key);
  }

  // ───────────────────────── entrar ─────────────────────────

  /** Primera vez: crea el PIN (hace falta el gateToken) y abre la sesión de adulto. */
  async function createPin(user, sessionHash, { gateToken, pin }) {
    assertAccountMode();
    parsePin(pin);
    const gateHash = requireGateToken(user.id, gateToken);
    if (users().requireById(user.id).hasAdultPin) {
      throw errors.conflict('Esta cuenta ya tiene PIN de adultos. Escríbelo para entrar.', { reason: 'pin_exists' });
    }
    await ctx.auth.setAdultPin(user.id, pin);
    gateTokens.delete(gateHash);
    clearPinAttempts(user.id);
    return openSession(user.id, sessionHash);
  }

  /**
   * Entra con el PIN. En modo maestro vale el PIN maestro para cualquier cuenta (el PIN propio de la
   * cuenta, si lo tuviera, no cuenta) y los fallos se limitan también por IP (`ip`) y en total.
   */
  async function unlock(user, sessionHash, pin, { ip = '' } = {}) {
    if (masterMode()) {
      parsePin(pin);
      const attempt = countMasterAttempt(user.id, String(ip));
      if (!(await verifyMaster(pin))) throw attempt.failed();
      attempt.succeeded();
      return openSession(user.id, sessionHash);
    }
    if (!user.hasAdultPin) throw errors.conflict('Todavía no hay PIN de adultos. Hay que crearlo primero.', { reason: 'no_pin' });
    parsePin(pin);
    const attempt = countPinAttempt(user.id);
    if (!(await ctx.auth.verifyAdultPin(user.id, pin))) throw pinFailure(attempt, 'Ese PIN no es correcto.', 'pin', 'wrong_pin');
    clearPinAttempts(user.id);
    return openSession(user.id, sessionHash);
  }

  /**
   * PIN olvidado: puerta parental + código de recuperación de la cuenta → PIN nuevo y sesión de adulto.
   * Funciona aunque el PIN esté bloqueado por fallos: los códigos equivocados tienen su propio límite
   * (countResetAttempt), y acertar borra ese contador y el del PIN.
   */
  async function resetPin(user, sessionHash, { gateToken, recoveryCode, pin }) {
    // En modo maestro, no: el niño ve el código de recuperación al registrarse y con él se colaría.
    assertAccountMode();
    parsePin(pin);
    const gateHash = requireGateToken(user.id, gateToken);
    const attempt = countResetAttempt(user.id);
    if (!(await ctx.auth.verifyRecoveryCode(user.id, recoveryCode))) {
      if (attempt.attemptsLeft <= 0) throw resetLocked(attempt.lockedUntil);
      throw errors.validation('Ese código de recuperación no es correcto.', { field: 'recoveryCode', reason: 'wrong_code', attemptsLeft: attempt.attemptsLeft });
    }
    await ctx.auth.setAdultPin(user.id, pin);
    gateTokens.delete(gateHash);
    users().deleteData(user.id, RESET_KEY);
    users().setData(user.id, PIN_RESET_AT_KEY, ctx.now());
    clearPinAttempts(user.id);
    forgetSessions(user.id);
    return openSession(user.id, sessionHash);
  }

  function forgetSessions(userId) {
    for (const [hash, entry] of sessions) if (entry.userId === userId) sessions.delete(hash);
  }

  /**
   * Cambia el PIN desde dentro de la zona (ya con sesión de adulto).
   * - Modo por cuenta: el PIN de esa cuenta (`currentPin` no hace falta). → { ok: true }
   * - Modo maestro: el PIN de TODA la instalación. Exige además el PIN maestro actual (`currentPin`, con los
   *   mismos límites de fallos que /unlock) y cierra todas las demás sesiones de adulto abiertas, de esta y de
   *   las demás cuentas. → { ok: true, pinMode: 'master', sessionsClosed }
   * @param {{ id: number }} user @param {unknown} token X-Adult-Token de esta petición (su sesión sigue abierta)
   * @param {{ pin: unknown, currentPin?: unknown }} body @param {{ ip?: string }} [opts]
   */
  async function changePin(user, token, { pin, currentPin }, { ip = '' } = {}) {
    if (!masterMode()) {
      await ctx.auth.setAdultPin(user.id, parsePin(pin));
      clearPinAttempts(user.id);
      return { ok: true };
    }
    if (currentPin === undefined || currentPin === null || currentPin === '') {
      throw errors.validation('Escribe el PIN de adultos actual.', { field: 'currentPin' });
    }
    parsePin(currentPin, 'currentPin');
    parsePin(pin);
    const attempt = countMasterAttempt(user.id, String(ip), 'currentPin');
    if (!(await verifyMaster(currentPin))) throw attempt.failed();
    attempt.succeeded();
    const hash = await ctx.auth.passwords.hash(pin);
    upsertKv.run(MASTER_PIN_KEY, masterPinRecord(hash, 'zone', ctx.now()), ctx.now());
    const keep = typeof token === 'string' && TOKEN_REGEX.test(token) ? hashToken(token) : null;
    let sessionsClosed = 0;
    for (const hashKey of [...sessions.keys()]) {
      if (hashKey === keep) continue;
      sessions.delete(hashKey);
      sessionsClosed++;
    }
    ctx.log.info(`Zona de adultos: PIN de adultos de la instalación cambiado desde la zona (${sessionsClosed} ${sessionsClosed === 1 ? 'sesión de adulto cerrada' : 'sesiones de adulto cerradas'}).`);
    return { ok: true, pinMode: 'master', sessionsClosed };
  }

  /**
   * Estado para pintar la entrada: ¿hay PIN?, ¿está bloqueado?, ¿sigue abierta la sesión de adulto?,
   * ¿cuándo se cambió el PIN por última vez con el código de recuperación? (no se borra al cambiar el
   * PIN desde dentro: si fue el niño quien lo restableció, también podría cambiarlo después).
   */
  function status(user, sessionHash, token, { ip = '' } = {}) {
    const master = masterMode();
    const now = ctx.now();
    // El bloqueo que más dura, y de qué tipo es (para que la entrada lo explique bien: una cuenta nueva detrás
    // de una conexión bloqueada no ha fallado nada).
    const accountUntil = pinState(user.id).lockedUntil;
    let lockedUntil = accountUntil > now ? accountUntil : 0;
    let lockScope = lockedUntil ? 'account' : null;
    if (master) {
      const lock = masterLock(String(ip));
      if (lock.until > lockedUntil) ({ until: lockedUntil, scope: lockScope } = lock);
    }
    let session = null;
    try {
      session = requireSession(user.id, sessionHash, token);
    } catch {
      // sin sesión de adulto válida
    }
    return {
      pinMode: master ? 'master' : 'account',
      hasPin: master || user.hasAdultPin,
      pinLockedUntil: lockedUntil > now ? toIso(lockedUntil) : null,
      // 'account' (esta cuenta), 'ip' (esta conexión, modo maestro) o 'global' (todos, modo maestro); null sin bloqueo
      pinLockScope: lockedUntil > now ? lockScope : null,
      // En modo maestro no se puede restablecer con el código: un aviso antiguo de otro modo no aplica.
      pinResetAt: master ? null : toIso(users().getData(user.id, PIN_RESET_AT_KEY, null)),
      unlocked: session !== null,
      expiresAt: session ? toIso(session.expiresAt) : null,
      expiresInSeconds: session ? seconds(session.expiresAt - ctx.now()) : 0,
    };
  }

  // ───────────────────────── ajustes y aprendizaje ─────────────────────────

  const settingsOf = (user) => ({ onlinePermission: user.onlinePermission, breakMinutes: user.breakMinutes });
  const teacherOf = (user) => ({ enabled: Boolean(user.isTeacher) });

  /** Lo que enseña la portada de la zona de adultos. */
  function overview(user) {
    return {
      account: { username: user.username, grade: user.grade, createdAt: toIso(user.createdAt) },
      settings: settingsOf(user),
      teacher: teacherOf(user),
      options: {
        onlinePermissions: ONLINE_PERMISSIONS.map((id) => ({ id, ...PERMISSION_TEXTS[id] })),
        breakMinutes: { off: 0, min: ADULT_RULES.breakMin, max: ADULT_RULES.breakMax },
      },
    };
  }

  /**
   * Cambia el permiso de juego online y/o los minutos del aviso de descanso.
   * @param {number} userId @param {{ onlinePermission?: string, breakMinutes?: number }} patch ya validado por la ruta
   */
  function updateSettings(userId, patch) {
    const settings = ctx.tx(() => {
      if (patch.onlinePermission !== undefined) users().setOnlinePermission(userId, patch.onlinePermission);
      if (patch.breakMinutes !== undefined) users().setBreakMinutes(userId, patch.breakMinutes);
      return settingsOf(users().requireById(userId));
    });
    // El permiso nuevo se aplica también a lo que el jugador tenga abierto ahora mismo (cola, sala).
    if (patch.onlinePermission !== undefined) ctx.services.online?.permissionChanged?.(userId);
    return settings;
  }

  /**
   * Activa o desactiva la «cuenta de profe» (decisión del dueño, SPEC §10): con ella se pueden crear clases
   * (modo clase) y elegir en ellas cualquier planeta del juego. Los informes de clase ya guardados se
   * conservan aunque se desactive. Las conexiones del jugador reciben un `session` nuevo (canClass).
   * @returns {{ enabled: boolean }}
   */
  function setTeacher(userId, enabled) {
    const teacher = ctx.tx(() => {
      users().setTeacher(userId, enabled);
      return teacherOf(users().requireById(userId));
    });
    ctx.services.online?.permissionChanged?.(userId);
    return teacher;
  }

  /**
   * Resumen de aprendizaje para las familias. Usa el servicio de estadísticas si está cargado;
   * si no, lo calcula de answer_stats.
   */
  function learning(user) {
    const stats = ctx.services.stats;
    const fromStats = typeof stats?.forUser === 'function';
    return {
      source: fromStats ? 'stats' : 'answer_stats',
      username: user.username,
      grade: user.grade,
      reviewPending: ctx.services.activity.wrongCount(user.id),
      generatedAt: toIso(ctx.now()),
      ...(fromStats ? stats.forUser(user) : learningFromAnswerStats(ctx, user)),
    };
  }

  return {
    init, masterMode, assertAccountMode,
    createChallenge, answerChallenge, createPin, unlock, resetPin, changePin, status,
    requireSession, closeSession, forgetUser,
    overview, updateSettings, setTeacher, learning,
    RULES: ADULT_RULES,
  };
}
