// Zona de adultos (SPEC §10): se entra con la CONTRASEÑA DE ADULTOS de la instalación (decisión del dueño) y se
// abre una «sesión de adulto» de 10 minutos.
//
// La contraseña (una sola para todo el servidor, abre la zona desde cualquier cuenta) vive en auth/adultPassword.js
// (ctx.auth.adultPassword): siembra desde ADULT_PASSWORD, comprobación con límites de fallos por cuenta, IP y total,
// y cambio. Aquí están la sesión de adulto, los ajustes de la cuenta y la pestaña «Cuentas» (lista y borrado de
// cuentas de alumno de la instalación).
//
// La sesión de adulto es un token aleatorio que el cliente envía en la cabecera X-Adult-Token. Vale 10 minutos, solo
// para ese usuario y esa sesión de navegador. En el servidor se guarda su SHA-256, en memoria (reiniciar el servidor
// solo obliga a volver a escribir la contraseña).
import { createHash, randomBytes } from 'node:crypto';
import { DIFFICULTIES, ONLINE_PERMISSIONS, levelFromXp } from '../../shared/constants.js';
import { AppError, errors } from '../lib/errors.js';
import { addDays, gameDay, toIso } from '../lib/dates.js';
import { normalizeUsername } from '../lib/profanity.js';

export const ADULT_TOKEN_HEADER = 'x-adult-token';
export const ADULT_RULES = Object.freeze({
  sessionMs: 600_000,          // duración de la sesión de adulto
  sessionsPerUser: 5,
  breakMin: 15,                // aviso de descanso: 0 = desactivado, o entre 15 y 120 minutos
  breakMax: 120,
  accountsPageMax: 100,        // pestaña Cuentas: cuentas por página como mucho
  accountsPageDefault: 25,
  accountsDeleteMax: 50,       // cuentas que se pueden borrar en una sola petición
});
/** Orden de la lista de cuentas: clave de la API → expresión SQL. */
export const ACCOUNT_SORTS = Object.freeze({
  name: 'u.username_norm',
  createdAt: 'u.created_at',
  lastPlayedAt: 'last_played_at',
  level: 'u.xp',
  grade: 'u.grade',
});
/** Texto que hay que enviar en `confirm` para borrar cuentas desde la pestaña Cuentas. */
export const DELETE_CONFIRM_WORD = 'BORRAR';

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

const adultRequired = (reason) => new AppError('adult_required', 'Esta parte es solo para personas adultas. Hay que escribir la contraseña de adultos.', 403, { reason });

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
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, auth: any, registry: any, services: any, log: any }} ctx
 */
export default function createAdultsService(ctx) {
  const users = () => ctx.services.users;
  const password = () => ctx.auth.adultPassword;
  /** @type {Map<string, { userId: number, sessionHash: string, expiresAt: number }>} hash del token de adulto → sesión */
  const sessions = new Map();
  ctx.registry.onClose(() => sessions.clear());

  function prune() {
    const now = ctx.now();
    for (const [key, entry] of sessions) if (entry.expiresAt <= now) sessions.delete(key);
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

  /** Olvida las sesiones de adulto de un usuario (al borrar la cuenta). */
  function forgetUser(userId) {
    for (const [key, entry] of sessions) if (entry.userId === userId) sessions.delete(key);
  }

  // ───────────────────────── entrar y cambiar la contraseña ─────────────────────────

  /**
   * Entra con la contraseña de adultos de la instalación (vale desde cualquier cuenta). El intento se cuenta antes
   * de comprobarlo en la cuenta, en la IP y en el total (auth/adultPassword.js).
   * @returns {Promise<{ adultToken: string, expiresAt: string, expiresInSeconds: number }>}
   */
  async function unlock(user, sessionHash, input, { ip = '' } = {}) {
    await password().check(input, { userId: user.id, ip: String(ip), field: 'password' });
    return openSession(user.id, sessionHash);
  }

  /**
   * Cambia la contraseña de adultos de TODA la instalación (ya con sesión de adulto). Exige la actual y cierra todas
   * las demás sesiones de adulto abiertas, de esta y de las demás cuentas (la de esta petición sigue).
   * @returns {Promise<{ ok: true, sessionsClosed: number }>}
   */
  async function changePassword(user, token, { currentPassword, newPassword }, { ip = '' } = {}) {
    await password().change({ userId: user.id, ip: String(ip), currentPassword, newPassword });
    const keep = typeof token === 'string' && TOKEN_REGEX.test(token) ? hashToken(token) : null;
    let sessionsClosed = 0;
    for (const hashKey of [...sessions.keys()]) {
      if (hashKey === keep) continue;
      sessions.delete(hashKey);
      sessionsClosed++;
    }
    ctx.log.info(`Zona de adultos: contraseña de adultos de la instalación cambiada desde la zona (${sessionsClosed} ${sessionsClosed === 1 ? 'sesión de adulto cerrada' : 'sesiones de adulto cerradas'}).`);
    return { ok: true, sessionsClosed };
  }

  /**
   * Estado para pintar la entrada: ¿hay contraseña de adultos en el servidor?, ¿hay bloqueo por fallos (de esta
   * cuenta, de esta conexión o de todos)?, ¿sigue abierta la sesión de adulto?
   */
  function status(user, sessionHash, token, { ip = '' } = {}) {
    const lock = password().lockState({ userId: user.id, ip: String(ip) });
    const now = ctx.now();
    let session = null;
    try {
      session = requireSession(user.id, sessionHash, token);
    } catch {
      // sin sesión de adulto válida
    }
    return {
      configured: password().configured(),
      lockedUntil: lock.until > now ? toIso(lock.until) : null,
      lockScope: lock.until > now ? lock.scope : null,
      unlocked: session !== null,
      expiresAt: session ? toIso(session.expiresAt) : null,
      expiresInSeconds: session ? seconds(session.expiresAt - ctx.now()) : 0,
    };
  }

  // ───────────────────────── pestaña «Cuentas» ─────────────────────────

  const lastPlayed = '(SELECT MAX(g.finished_at) FROM game_history g WHERE g.user_id = u.id)';
  const escapeLike = (text) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

  /**
   * Cuentas de alumno (no de profe) de toda la instalación, con búsqueda por apodo, filtro por curso, orden y páginas.
   * La propia cuenta sale marcada con `self: true` (no se puede borrar desde aquí).
   * @param {{ id: number }} user quien mira
   * @param {{ q?: string, grade?: number, sort?: keyof typeof ACCOUNT_SORTS, dir?: 'asc'|'desc', page?: number, pageSize?: number }} o ya validado
   */
  function listAccounts(user, { q = '', grade, sort = 'name', dir = 'asc', page = 1, pageSize = ADULT_RULES.accountsPageDefault } = {}) {
    const where = ['u.is_teacher = 0'];
    const params = [];
    const needle = q ? normalizeUsername(q) : '';
    if (needle) { where.push("u.username_norm LIKE ? ESCAPE '\\'"); params.push(`%${escapeLike(needle)}%`); }
    if (grade) { where.push('u.grade = ?'); params.push(grade); }
    const whereSql = where.join(' AND ');
    const total = ctx.db.prepare(`SELECT COUNT(*) AS n FROM users u WHERE ${whereSql}`).get(...params).n;
    const totalStudents = ctx.db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_teacher = 0').get().n;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(Math.max(1, page), pages);
    const order = `${ACCOUNT_SORTS[sort] ?? ACCOUNT_SORTS.name} ${dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, u.id ${dir === 'desc' ? 'DESC' : 'ASC'}`;
    const rows = ctx.db.prepare(`SELECT u.id, u.username, u.username_norm, u.equipped_avatar AS avatar, u.equipped_frame AS frame, u.grade, u.xp,
        u.created_at, u.last_seen_at, ${lastPlayed} AS last_played_at
      FROM users u WHERE ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, pageSize, (current - 1) * pageSize);
    return {
      accounts: rows.map((row) => ({
        id: row.id,
        username: row.username,
        avatar: row.avatar,
        frame: row.frame,
        grade: row.grade,
        level: levelFromXp(row.xp).level,
        createdAt: toIso(row.created_at),
        lastPlayedAt: row.last_played_at ? toIso(row.last_played_at) : null,
        lastSeenAt: toIso(row.last_seen_at),
        self: row.id === user.id,
        protected: row.id === user.id || users().isAdmin({ usernameNorm: row.username_norm }), // no se le puede poner contraseña desde aquí
      })),
      total, totalStudents, page: current, pages, pageSize, q: q || '', grade: grade ?? null, sort, dir,
    };
  }

  /**
   * Borra varias cuentas de alumno con el MISMO borrado completo que «Borrar la cuenta» (accountData.deleteUser:
   * todas las tablas, sesiones y WebSockets). Todo o nada en las comprobaciones: si alguna es de profe o es la
   * propia, no se borra ninguna (400). Las que ya no existen se devuelven en `notFound`. Al log solo va cuántas.
   * @param {{ id: number }} user quien borra @param {number[]} userIds sin repetidos (validado en la ruta)
   */
  function deleteAccounts(user, userIds) {
    if (userIds.includes(user.id)) {
      throw errors.validation('No puedes borrar desde aquí la cuenta con la que has entrado. Para eso está «Cuenta › Borrar la cuenta».', { field: 'userIds', reason: 'self' });
    }
    const found = userIds.map((id) => users().getById(id)).filter(Boolean);
    const teachers = found.filter((account) => account.isTeacher).map((account) => account.id);
    if (teachers.length) {
      throw errors.validation('Las cuentas de profe no se pueden borrar desde aquí.', { field: 'userIds', reason: 'teacher', userIds: teachers });
    }
    const deletedIds = [];
    for (const account of found) if (ctx.services.accountData.deleteUser(account.id).deleted) deletedIds.push(account.id);
    const notFound = userIds.filter((id) => !deletedIds.includes(id));
    ctx.log.info(`Zona de adultos: ${deletedIds.length} ${deletedIds.length === 1 ? 'cuenta de alumno borrada' : 'cuentas de alumno borradas'} desde la pestaña Cuentas.`);
    return { ok: true, deleted: deletedIds.length, deletedIds, notFound };
  }

  /** Cuenta de alumno a la que se le puede poner otra contraseña desde Cuentas. Ni la propia, ni las de profe o administración. */
  function requireResettable(user, accountId) {
    const account = users().getById(accountId);
    if (!account) throw errors.notFound('Esa cuenta ya no existe.');
    if (account.id === user.id || account.isTeacher || users().isAdmin(account)) {
      throw errors.locked(account.id === user.id
        ? 'Tu propia contraseña se cambia en «Cuenta».'
        : 'La contraseña de las cuentas de profe y de administración no se puede cambiar desde aquí.', { reason: 'protected_account' });
    }
    return account;
  }

  /**
   * Pone una contraseña nueva a un alumno (docs/CONTROL.md §1.5): cierra todas sus sesiones y sus WebSockets. Su código de
   * recuperación sigue valiendo. La contraseña no se devuelve ni va al log, y tampoco de quién era.
   * @param {{ id: number }} user quien lo hace  @param {number} accountId
   * @param {unknown} newPassword sin validar  @param {{ ip?: string }} [from]
   * @returns {Promise<{ ok: true, username: string }>}
   */
  async function resetPassword(user, accountId, newPassword, { ip = '' } = {}) {
    requireResettable(user, accountId);
    const hash = await ctx.auth.passwords.hash(ctx.auth.parsePassword(newPassword, 'contraseña nueva', 'newPassword'));
    // Calcular el hash tarda: mientras tanto la cuenta puede haberse borrado o haber pasado a ser de profe.
    const account = requireResettable(user, accountId);
    users().setPasswordHash(account.id, hash);
    ctx.auth.sessions.destroyAllForUser(account.id);
    // Los intentos fallidos con la contraseña olvidada ya no cuentan: puede entrar enseguida con la nueva.
    ctx.limiter.reset('login-user', `${account.usernameNorm}|${ip}`);
    ctx.limiter.reset('login-user-all', account.usernameNorm);
    ctx.log.info('Zona de adultos: contraseña nueva para una cuenta de alumno desde la pestaña Cuentas.');
    return { ok: true, username: account.username };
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
    // Los paquetes de quien deja de ser profe se comportan como apagados, y vuelven si se le devuelve.
    if (ctx.services.customPacks?.hasPacks(userId)) ctx.services.control.announce();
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
      reviewPending: ctx.services.review?.count(user.id) ?? ctx.services.activity.wrongCount(user.id),
      generatedAt: toIso(ctx.now()),
      ...(fromStats ? stats.forUser(user) : learningFromAnswerStats(ctx, user)),
    };
  }

  return {
    unlock, changePassword, status,
    requireSession, closeSession, forgetUser,
    listAccounts, deleteAccounts, resetPassword,
    overview, updateSettings, setTeacher, learning,
    RULES: ADULT_RULES,
  };
}
