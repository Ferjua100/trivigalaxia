// Contraseña de adultos de la instalación (decisión del dueño, SPEC §4 y §10).
//
// Una sola contraseña para todo el servidor: abre la zona de adultos desde CUALQUIER cuenta y es la que se pide
// para crear una cuenta de profe al registrarse. Sustituye por completo al PIN de 4 cifras (maestro o por cuenta),
// a la puerta aritmética y al restablecimiento con el código de recuperación del niño.
//
// - Valor inicial: la variable de entorno ADULT_PASSWORD (8 a 64 caracteres; con otro largo el servidor no
//   arranca). Es un SECRETO de la configuración del servidor: nunca va en el código ni en el repositorio.
// - Se guarda cifrada (scrypt) en app_kv, clave ADULT_PASSWORD_KEY. Al arrancar se siembra desde la variable si
//   no hay nada guardado. Si la guardada se cambió desde la zona, la variable NO la pisa; si vino de la variable
//   (o de la herramienta de rescate) y ADULT_PASSWORD ahora es otra, vale la nueva (cambiarla en el panel funciona).
// - Rescate: tools/reset-adult-password.mjs vuelve a poner el valor de ADULT_PASSWORD.
// - Sin variable ni contraseña guardada, la zona de adultos no se puede abrir (configured() === false) y no se
//   pueden crear cuentas de profe.
//
// Como una sola contraseña lo abre todo, cada intento se cuenta ANTES de comprobarlo (sin ningún await por medio,
// así una ráfaga en paralelo no se salta los límites) en tres sitios: la cuenta (si la hay; persiste en user_kv),
// la IP y el total del servidor (en memoria). Los espacios del principio y del final no cuentan.
//
// Las cuentas de PROFE solo tienen el límite de su propia cuenta: los fallos de los demás (todo el colegio comparte la
// IP) no las dejan fuera, y los suyos no suman en la IP ni en el total. Si la cuenta es de profe se mira en la base en
// cada intento; quien no llega con una cuenta (el registro de profe) nunca lo es.
import { errors } from '../lib/errors.js';
import { toIso } from '../lib/dates.js';

/** Clave de app_kv: JSON { hash (scrypt), source: 'env'|'zone'|'tool', updatedAt (ms) }. */
export const ADULT_PASSWORD_KEY = 'adults:password';
/** Clave del antiguo PIN maestro (ya no se usa; la migración 420 la borra). */
export const LEGACY_MASTER_PIN_KEY = 'adults:master-pin';
/** Clave de user_kv con los fallos de la contraseña de adultos escritos desde una cuenta. */
export const ACCOUNT_FAILS_KEY = 'adults:password-fails';

export const ADULT_PASSWORD_RULES = Object.freeze({
  min: 8,                      // caracteres (sin contar espacios del principio y del final)
  max: 64,
  accountMaxFails: 5,          // fallos seguidos desde una cuenta → bloqueo de esa cuenta
  accountLockMs: 900_000,      // primer bloqueo; cada bloqueo seguido dura el doble
  accountLockMaxMs: 86_400_000,
  ipMaxFails: 10,              // fallos por IP en la ventana; después, esa IP espera al final de la ventana
  ipWindowMs: 3_600_000,
  globalMaxFails: 30,          // fallos en total en la ventana; después, solo entran las cuentas de profe durante globalBlockMs
  globalWindowMs: 3_600_000,
  globalBlockMs: 900_000,
});

/** Texto que se guarda en app_kv (lo usa también tools/reset-adult-password.mjs). */
export const adultPasswordRecord = (hash, source, updatedAt) => JSON.stringify({ hash, source, updatedAt });

/** Recorta los espacios de los extremos (no cuentan) sin tocar los de dentro. */
export const normalizeAdultPassword = (value) => String(value ?? '').trim();

/**
 * Comprueba el formato de una contraseña de adultos (ya recortada).
 * @returns {string|null} mensaje de error, o null si vale
 */
export function adultPasswordProblem(value) {
  if (value.length < ADULT_PASSWORD_RULES.min) return `La contraseña de adultos debe tener al menos ${ADULT_PASSWORD_RULES.min} caracteres.`;
  if (value.length > ADULT_PASSWORD_RULES.max) return `La contraseña de adultos no puede tener más de ${ADULT_PASSWORD_RULES.max} caracteres.`;
  if (/[\u0000-\u001f\u007f]/.test(value)) return 'La contraseña de adultos no puede llevar saltos de línea ni caracteres de control.';
  return null;
}

/**
 * Lee ADULT_PASSWORD de la configuración. Vacía = sin contraseña. Con un formato que no vale, lanza un Error que
 * lo explica SIN repetir el valor (el servidor no arranca).
 */
export function parseAdultPasswordSetting(value) {
  const password = normalizeAdultPassword(value);
  if (!password) return '';
  const problem = adultPasswordProblem(password);
  if (problem) {
    throw new Error(`ADULT_PASSWORD no vale: tiene que tener entre ${ADULT_PASSWORD_RULES.min} y ${ADULT_PASSWORD_RULES.max} caracteres, sin saltos de línea (ahora tiene ${password.length}). Corrígela en la configuración del servidor (panel de la plataforma o archivo .env) o déjala vacía.`);
  }
  return password;
}

const seconds = (ms) => Math.max(1, Math.ceil(ms / 1000));

const LOCK_TEXT = {
  account: 'Se ha escrito mal la contraseña de adultos demasiadas veces seguidas. Inténtalo más tarde.',
  ip: 'Se han escrito demasiadas contraseñas de adultos equivocadas desde esta conexión. Inténtalo más tarde. Con una cuenta de profe se puede entrar sin esperar.',
  global: 'La entrada a la zona de adultos está en pausa por demasiadas contraseñas equivocadas. Inténtalo más tarde. Con una cuenta de profe se puede entrar sin esperar.',
};

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, config: any, log: any, auth: any, services: any, registry: any }} ctx
 */
export function createAdultPassword(ctx) {
  const readKv = ctx.db.prepare('SELECT value FROM app_kv WHERE key = ?');
  const insertKv = ctx.db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO NOTHING');
  const upsertKv = ctx.db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at');
  const passwords = () => ctx.auth.passwords;
  const users = () => ctx.services.users;

  /** @type {Map<string, { fails: number, windowEnd: number, warned?: boolean }>} */
  const ipFails = new Map();
  /** @type {{ fails: number, windowEnd: number, blockedUntil: number }} */
  let global = { fails: 0, windowEnd: 0, blockedUntil: 0 };
  ctx.registry.onClose(() => ipFails.clear());

  /** Contraseña guardada, o null. Se lee en cada uso: así vale lo que escriba la herramienta de rescate sin reiniciar. */
  function stored() {
    const row = readKv.get(ADULT_PASSWORD_KEY);
    if (!row) return null;
    try {
      const value = JSON.parse(row.value);
      return typeof value?.hash === 'string' && value.hash ? value : null;
    } catch {
      return null;
    }
  }

  /** ¿Hay contraseña de adultos (guardada o en la configuración)? */
  const configured = () => stored() !== null || Boolean(ctx.config.ADULT_PASSWORD);

  /** Si no hay nada guardado y ADULT_PASSWORD está definida, la guarda cifrada. Nunca pisa una guardada. */
  async function seed() {
    if (stored() || !ctx.config.ADULT_PASSWORD) return false;
    const hash = await passwords().hash(ctx.config.ADULT_PASSWORD);
    return insertKv.run(ADULT_PASSWORD_KEY, adultPasswordRecord(hash, 'env', ctx.now()), ctx.now()).changes > 0;
  }

  async function currentHash() {
    if (!stored()) await seed();
    return stored()?.hash ?? null;
  }

  /** ¿Es esta la contraseña de adultos? (sin contar intentos: eso lo hace attempt()). */
  async function matches(input) {
    const hash = await currentHash();
    const value = normalizeAdultPassword(input);
    if (hash === null || !value || value.length > ADULT_PASSWORD_RULES.max) return false;
    return passwords().verify(value, hash);
  }

  const notConfigured = (field) => errors.conflict('Falta configurar la contraseña de adultos en el servidor. Quien lo gestiona tiene que poner la variable ADULT_PASSWORD.', {
    ...(field ? { field } : {}), reason: 'adult_password_missing',
  });

  /** Lanza 409 adult_password_missing si no hay contraseña de adultos. */
  function assertConfigured(field) {
    if (!configured()) throw notConfigured(field);
  }

  const locked = (scope, until, field) => errors.rateLimited(LOCK_TEXT[scope], {
    ...(field ? { field } : {}), reason: 'adult_password_locked', scope, lockedUntil: toIso(until), retryAfterSeconds: seconds(until - ctx.now()),
  });

  /** Ventanas vigentes, global y de una IP (empiezan de cero cuando caducan). */
  function windows(ip) {
    const now = ctx.now();
    if (global.windowEnd <= now && global.blockedUntil <= now) global = { fails: 0, windowEnd: now + ADULT_PASSWORD_RULES.globalWindowMs, blockedUntil: 0 };
    for (const [key, entry] of ipFails) if (entry.windowEnd <= now) ipFails.delete(key);
    let byIp = ipFails.get(ip);
    if (!byIp) ipFails.set(ip, byIp = { fails: 0, windowEnd: now + ADULT_PASSWORD_RULES.ipWindowMs });
    return { now, byIp };
  }

  /** ¿Es AHORA una cuenta de profe? Recién leído de la base: quien deja de serlo pierde la ventaja en ese momento. */
  const isTeacher = (userId) => Boolean(userId && users().getById(userId)?.isTeacher);

  const accountState = (userId) => ({ fails: 0, locks: 0, lockedUntil: 0, ...users().getData(userId, ACCOUNT_FAILS_KEY, {}) });

  /** Cuenta un fallo POSIBLE de la cuenta (en la BD, en una transacción). Lanza si la cuenta está bloqueada. */
  function countAccount(userId, field) {
    return ctx.tx(() => {
      const now = ctx.now();
      const state = accountState(userId);
      if (state.lockedUntil > now) throw locked('account', state.lockedUntil, field);
      state.fails++;
      if (state.fails >= ADULT_PASSWORD_RULES.accountMaxFails) {
        state.locks++;
        state.fails = 0;
        state.lockedUntil = now + Math.min(ADULT_PASSWORD_RULES.accountLockMs * 2 ** (state.locks - 1), ADULT_PASSWORD_RULES.accountLockMaxMs);
      }
      users().setData(userId, ACCOUNT_FAILS_KEY, state);
      return { attemptsLeft: state.lockedUntil > now ? 0 : ADULT_PASSWORD_RULES.accountMaxFails - state.fails, lockedUntil: state.lockedUntil };
    });
  }

  /**
   * Bloqueo vigente para esta cuenta (opcional) y esta IP: { until (0 si no hay), scope: 'global'|'ip'|'account'|null }.
   * Se devuelve el que más dura. A una cuenta de profe solo le afecta el suyo.
   */
  function lockState({ userId = null, ip = '' } = {}) {
    const now = ctx.now();
    const candidates = [];
    if (!isTeacher(userId)) {
      const { byIp } = windows(String(ip));
      if (global.blockedUntil > now) candidates.push({ until: global.blockedUntil, scope: 'global' });
      else if (global.fails >= ADULT_PASSWORD_RULES.globalMaxFails) candidates.push({ until: global.windowEnd, scope: 'global' });
      if (byIp.fails >= ADULT_PASSWORD_RULES.ipMaxFails) candidates.push({ until: byIp.windowEnd, scope: 'ip' });
    }
    if (userId) {
      const account = accountState(userId).lockedUntil;
      if (account > now) candidates.push({ until: account, scope: 'account' });
    }
    return candidates.sort((a, b) => b.until - a.until)[0] ?? { until: 0, scope: null };
  }

  const wrong = (field, attemptsLeft) => errors.validation(field === 'currentPassword' ? 'Esa no es la contraseña de adultos actual.' : 'Esa no es la contraseña de adultos.', {
    field, reason: 'wrong_adult_password', attemptsLeft,
  });

  /** Intento desde una cuenta de profe: solo mira y toca el contador de su cuenta. Mismas respuestas que attempt(). */
  function teacherAttempt(userId, field) {
    const account = countAccount(userId, field);   // lanza si la cuenta está bloqueada
    return {
      failed() {
        if (account.attemptsLeft > 0) return wrong(field, account.attemptsLeft);
        // No suma en los límites que avisan en el log, así que avisa aquí: puede que alguien esté usando la cuenta del profe.
        ctx.log.warn(`Zona de adultos: ${ADULT_PASSWORD_RULES.accountMaxFails} contraseñas de adultos equivocadas seguidas desde una cuenta de profe; esa cuenta queda en pausa hasta ${toIso(account.lockedUntil)}. Si no ha sido su profe, puede que alguien haya entrado con su cuenta: que cambie su contraseña.`);
        return locked('account', account.lockedUntil, field);
      },
      succeeded() { users().deleteData(userId, ACCOUNT_FAILS_KEY); },
    };
  }

  /**
   * Cuenta un intento ANTES de comprobarlo, en la cuenta (si la hay), en la IP y en el total, sin await por medio.
   * El de una cuenta de profe, solo en su cuenta.
   * Lanza 429 adult_password_locked (details.scope 'global' | 'ip' | 'account') si alguno está agotado.
   * @param {{ userId?: number|null, ip?: string, field?: string }} o
   * @returns {{ failed: () => Error, succeeded: () => void }}
   */
  function attempt({ userId = null, ip = '', field = 'password' } = {}) {
    if (isTeacher(userId)) return teacherAttempt(userId, field);
    const { now, byIp } = windows(String(ip));
    if (global.blockedUntil > now) throw locked('global', global.blockedUntil, field);
    if (global.fails >= ADULT_PASSWORD_RULES.globalMaxFails) throw locked('global', global.windowEnd, field);
    if (byIp.fails >= ADULT_PASSWORD_RULES.ipMaxFails) throw locked('ip', byIp.windowEnd, field);
    const account = userId ? countAccount(userId, field) : null;   // lanza si la cuenta está bloqueada
    global.fails++;
    byIp.fails++;
    return {
      /** Error que toca tras confirmar que la contraseña era incorrecta (al llegar al tope global, pausa y aviso en el log). */
      failed() {
        const at = ctx.now();
        if (global.fails >= ADULT_PASSWORD_RULES.globalMaxFails && !(global.blockedUntil > at)) {
          global.blockedUntil = at + ADULT_PASSWORD_RULES.globalBlockMs;
          global.windowEnd = global.blockedUntil;
          ctx.log.warn(`Zona de adultos: ${ADULT_PASSWORD_RULES.globalMaxFails} contraseñas de adultos equivocadas en menos de ${Math.round(ADULT_PASSWORD_RULES.globalWindowMs / 60_000)} minutos. La entrada queda en pausa para todos menos las cuentas de profe durante ${Math.round(ADULT_PASSWORD_RULES.globalBlockMs / 60_000)} minutos. Si no has sido tú, puede que alguien esté intentando adivinarla: cámbiala desde la zona de adultos.`);
        }
        // También para los intentos que ya estaban en marcha cuando empezó la pausa.
        if (global.blockedUntil > at) return locked('global', global.blockedUntil, field);
        if (byIp.fails >= ADULT_PASSWORD_RULES.ipMaxFails) {
          if (!byIp.warned) ctx.log.warn(`Zona de adultos: ${ADULT_PASSWORD_RULES.ipMaxFails} contraseñas de adultos equivocadas desde una misma conexión; queda en pausa hasta ${toIso(byIp.windowEnd)}, menos para las cuentas de profe.`);
          byIp.warned = true;
          return locked('ip', byIp.windowEnd, field);
        }
        if (account && account.attemptsLeft <= 0) return locked('account', account.lockedUntil, field);
        const attemptsLeft = Math.min(account ? account.attemptsLeft : Infinity, ADULT_PASSWORD_RULES.ipMaxFails - byIp.fails, ADULT_PASSWORD_RULES.globalMaxFails - global.fails);
        return wrong(field, attemptsLeft);
      },
      /** Era la buena: este intento no cuenta como fallo en ningún sitio. */
      succeeded() {
        global.fails = Math.max(0, global.fails - 1);
        byIp.fails = Math.max(0, byIp.fails - 1);
        if (userId) users().deleteData(userId, ACCOUNT_FAILS_KEY);
      },
    };
  }

  /**
   * Valida, cuenta y comprueba una contraseña de adultos escrita por alguien. Lanza 409 si no hay contraseña
   * configurada, 400 si falta o es incorrecta (con attemptsLeft) y 429 si hay bloqueo.
   * @param {unknown} input @param {{ userId?: number|null, ip?: string, field?: string, name?: string }} o
   */
  async function check(input, { userId = null, ip = '', field = 'password', name = 'contraseña de adultos' } = {}) {
    assertConfigured(field);
    if (input === undefined || input === null || (typeof input === 'string' && !normalizeAdultPassword(input))) {
      throw errors.validation(`Escribe la ${name}.`, { field });
    }
    if (typeof input !== 'string' || input.length > 200) throw errors.validation(`«${name}» no tiene el formato correcto.`, { field });
    const tried = attempt({ userId, ip, field });
    if (!(await matches(input))) throw tried.failed();
    tried.succeeded();
  }

  /**
   * Cambia la contraseña de adultos de TODA la instalación (desde la zona de adultos). Exige la actual (cuenta en los
   * mismos límites) y la nueva (8 a 64 caracteres, distinta de la actual). No toca las sesiones de adulto: eso lo hace
   * quien llama (services/adults.js).
   */
  async function change({ userId, ip, currentPassword, newPassword }) {
    assertConfigured('currentPassword');
    if (typeof newPassword !== 'string' || !normalizeAdultPassword(newPassword)) throw errors.validation('Escribe la contraseña de adultos nueva.', { field: 'newPassword' });
    const next = normalizeAdultPassword(newPassword);
    const problem = adultPasswordProblem(next);
    if (problem) throw errors.validation(problem, { field: 'newPassword' });
    await check(currentPassword, { userId, ip, field: 'currentPassword', name: 'contraseña de adultos actual' });
    if (next === normalizeAdultPassword(currentPassword)) throw errors.validation('La contraseña nueva es igual que la actual. Elige otra.', { field: 'newPassword' });
    const hash = await passwords().hash(next);
    upsertKv.run(ADULT_PASSWORD_KEY, adultPasswordRecord(hash, 'zone', ctx.now()), ctx.now());
  }

  /** Al arrancar: siembra desde ADULT_PASSWORD si hace falta y explica en el log cómo está la zona. */
  async function init() {
    if (ctx.config.LEGACY_ADULT_MASTER_PIN) {
      ctx.log.warn('ADULT_MASTER_PIN ya no se usa: la zona de adultos se abre ahora con una contraseña. Pon ADULT_PASSWORD (de 8 a 64 caracteres) en la configuración del servidor y borra ADULT_MASTER_PIN.');
    }
    if (await seed()) {
      ctx.log.info('Zona de adultos: contraseña de adultos de la instalación guardada a partir de ADULT_PASSWORD.');
      return;
    }
    const saved = stored();
    if (!saved) {
      ctx.log.warn('Zona de adultos: falta ADULT_PASSWORD. Hasta que se ponga en la configuración del servidor, nadie puede entrar en la zona de adultos ni crear cuentas de profe.');
      return;
    }
    if (ctx.config.ADULT_PASSWORD && !(await passwords().verify(ctx.config.ADULT_PASSWORD, saved.hash))) {
      // Nadie la ha cambiado desde la zona (vino de la variable o de la herramienta de rescate) y quien gestiona el
      // servidor ha puesto otra en ADULT_PASSWORD: vale la nueva. Así cambiarla en el panel de la plataforma funciona.
      if (saved.source !== 'zone') {
        const hash = await passwords().hash(ctx.config.ADULT_PASSWORD);
        upsertKv.run(ADULT_PASSWORD_KEY, adultPasswordRecord(hash, 'env', ctx.now()), ctx.now());
        ctx.log.info('Zona de adultos: ADULT_PASSWORD ha cambiado en la configuración del servidor; desde ahora vale la nueva.');
        return;
      }
      ctx.log.info('Zona de adultos: la contraseña de adultos se cambió desde la propia zona y se mantiene esa (ADULT_PASSWORD solo pone la inicial). Para volver a la de ADULT_PASSWORD: node tools/reset-adult-password.mjs');
    }
  }

  return { init, configured, assertConfigured, check, change, lockState, stored, RULES: ADULT_PASSWORD_RULES };
}
