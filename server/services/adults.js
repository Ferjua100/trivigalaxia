// Zona de adultos (SPEC §10): se entra con la CONTRASEÑA DE ADULTOS de la instalación (decisión del dueño) y se
// abre una «sesión de adulto» de 10 minutos.
//
// La contraseña (una sola para todo el servidor, abre la zona desde cualquier cuenta) vive en auth/adultPassword.js
// (ctx.auth.adultPassword): siembra desde ADULT_PASSWORD, comprobación con límites de fallos por cuenta, IP y total,
// y cambio. Aquí están la sesión de adulto, los ajustes de la cuenta y la pestaña «Cuentas» (lista y borrado de
// cuentas de alumno de la instalación, y sus contraseñas: poner, ver las que ha puesto un adulto y crearlas en bloque).
// Crear las cuentas de una clase de una vez está en adults/newAccounts.js.
//
// La sesión de adulto es un token aleatorio que el cliente envía en la cabecera X-Adult-Token. Vale 10 minutos, solo
// para ese usuario y esa sesión de navegador. En el servidor se guarda su SHA-256, en memoria (reiniciar el servidor
// solo obliga a volver a escribir la contraseña).
import { createHash, randomBytes } from 'node:crypto';
import { DIFFICULTIES, ONLINE_PERMISSIONS, levelFromXp } from '../../shared/constants.js';
import { proposePassword } from '../../shared/passwords.js';
import { AppError, errors } from '../lib/errors.js';
import { addDays, gameDay, toIso } from '../lib/dates.js';
import { lastPlayedSql } from '../lib/lastPlayed.js';
import { normalizeUsername } from '../lib/profanity.js';
import { createNewAccounts } from './adults/newAccounts.js';
import { assertTeacher } from './groups/common.js';

export const ADULT_TOKEN_HEADER = 'x-adult-token';
export const ADULT_RULES = Object.freeze({
  sessionMs: 600_000,          // duración de la sesión de adulto
  sessionsPerUser: 5,
  breakMin: 15,                // aviso de descanso: 0 = desactivado, o entre 15 y 120 minutos
  breakMax: 120,
  accountsPageMax: 100,        // pestaña Cuentas: cuentas por página como mucho
  accountsPageDefault: 25,
  accountsDeleteMax: 50,       // cuentas que se pueden borrar en una sola petición
  passwordsMax: 60,            // contraseñas que se pueden ver o crear en una sola petición (una clase entera)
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
  // Sin los deberes nuevos, como en stats.js (docs/DEBERES.md §3.3)
  const difficultyRows = new Map(ctx.db.prepare(`SELECT s.difficulty, MAX(0, s.answers - COALESCE(l.answers, 0)) AS answers, MAX(0, s.correct - COALESCE(l.correct, 0)) AS correct, MAX(0, s.totalMs - COALESCE(l.total_ms, 0)) AS totalMs
    FROM (SELECT user_id, difficulty, ${sums} FROM answer_stats WHERE user_id = ? GROUP BY difficulty) s LEFT JOIN assignment_levels l ON l.user_id = s.user_id AND l.difficulty = s.difficulty`).all(user.id).map((row) => [row.difficulty, row]));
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
  const visible = () => ctx.auth.visiblePasswords;
  /** @type {Map<string, { userId: number, sessionHash: string, expiresAt: number, closed: boolean }>} hash del token de adulto → sesión */
  const sessions = new Map();
  ctx.registry.onClose(() => sessions.clear());
  const aliasesOf = ctx.db.prepare(`SELECT m.user_id AS userId, m.alias FROM class_groups g JOIN class_group_members m ON m.group_id = g.id
    WHERE g.teacher_id = ? AND m.alias IS NOT NULL`);
  const aliasIn = ctx.db.prepare(`SELECT m.alias FROM class_groups g JOIN class_group_members m ON m.group_id = g.id
    WHERE g.teacher_id = ? AND m.user_id = ? AND m.alias IS NOT NULL ORDER BY g.id LIMIT 1`);

  function prune() {
    const now = ctx.now();
    for (const [key, entry] of sessions) if (entry.expiresAt <= now) sessions.delete(key);
  }

  // ───────────────────────── sesión de adulto ─────────────────────────

  /** Cierra una sesión de adulto a propósito: también corta lo que estuviera haciendo (requireSession → alive). */
  function drop(key) {
    const entry = sessions.get(key);
    if (entry) entry.closed = true;
    return sessions.delete(key);
  }

  function openSession(userId, sessionHash) {
    prune();
    const mine = [...sessions].filter(([, entry]) => entry.userId === userId);
    for (const [hash] of mine.slice(0, Math.max(0, mine.length - ADULT_RULES.sessionsPerUser + 1))) drop(hash);
    const adultToken = newToken();
    const expiresAt = ctx.now() + ADULT_RULES.sessionMs;
    sessions.set(hashToken(adultToken), { userId, sessionHash, expiresAt, closed: false });
    return { adultToken, expiresAt: toIso(expiresAt), expiresInSeconds: seconds(ADULT_RULES.sessionMs) };
  }

  /**
   * Valida el token de adulto de una petición. Lanza 'adult_required' (403) con
   * details.reason = 'missing' | 'invalid' | 'expired'.
   * @param {number} userId @param {string} sessionHash hash de la sesión de navegador (req.session.tokenHash)
   * @param {unknown} token valor de la cabecera X-Adult-Token
   * @returns {{ expiresAt: number, alive: () => boolean }} alive: para los trabajos largos, ¿sigue teniendo permiso quien los
   *   pidió? Que se le acaben los 10 minutos a medias no los corta; salir, cambiar la contraseña de adultos o perder la cuenta, sí.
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
    return { expiresAt: entry.expiresAt, alive: () => !entry.closed && ctx.auth.sessions.exists(sessionHash) };
  }

  /** Cierra la sesión de adulto (botón «Salir de la zona de adultos»). */
  function closeSession(token) {
    if (typeof token === 'string' && TOKEN_REGEX.test(token)) drop(hashToken(token));
    return { ok: true };
  }

  /** Olvida las sesiones de adulto de un usuario (al borrar la cuenta). */
  function forgetUser(userId) {
    for (const [key, entry] of sessions) if (entry.userId === userId) drop(key);
  }

  // ───────────────────────── entrar y cambiar la contraseña ─────────────────────────

  /**
   * Entra con la contraseña de adultos de la instalación (vale desde cualquier cuenta). El intento se cuenta antes
   * de comprobarlo en la cuenta, en la IP y en el total; el de un profe, solo en su cuenta (auth/adultPassword.js).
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
      drop(hashKey);
      sessionsClosed++;
    }
    ctx.log.info(`Zona de adultos: contraseña de adultos de la instalación cambiada desde la zona (${sessionsClosed} ${sessionsClosed === 1 ? 'sesión de adulto cerrada' : 'sesiones de adulto cerradas'}).`);
    return { ok: true, sessionsClosed };
  }

  /**
   * Estado para pintar la entrada: ¿hay contraseña de adultos en el servidor?, ¿hay bloqueo por fallos (de esta
   * cuenta, de esta conexión o del total; a un profe solo le afecta el suyo)?, ¿sigue abierta la sesión de adulto?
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

  const escapeLike = (text) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

  /**
   * Cuentas de alumno (no de profe) de toda la instalación, con búsqueda por apodo (o por el «nombre en clase» que les ha puesto quien mira), filtro por curso, orden y páginas.
   * La propia cuenta sale marcada con `self: true` (no se puede borrar desde aquí). De la contraseña solo va el ESTADO.
   * @param {{ id: number, isTeacher: boolean }} user quien mira
   * @param {{ q?: string, grade?: number, groupId?: number (clase suya de «Mis clases»), sort?: keyof typeof ACCOUNT_SORTS, dir?: 'asc'|'desc', page?: number, pageSize?: number }} o ya validado
   */
  function listAccounts(user, { q = '', grade, groupId, sort = 'name', dir = 'asc', page = 1, pageSize = ADULT_RULES.accountsPageDefault } = {}) {
    const where = ['u.is_teacher = 0'];
    const params = [];
    const needle = q ? normalizeUsername(q) : '';
    if (needle) {
      const named = user.isTeacher ? aliasesOf.all(user.id).filter((row) => normalizeUsername(row.alias).includes(needle)).map((row) => row.userId) : [];
      where.push("(u.username_norm LIKE ? ESCAPE '\\' OR u.id IN (SELECT value FROM json_each(?)))");
      params.push(`%${escapeLike(needle)}%`, JSON.stringify(named));
    }
    if (grade) { where.push('u.grade = ?'); params.push(grade); }
    if (groupId) {
      assertTeacher(user);
      ctx.services.groups.requireOwned(user.id, groupId);
      where.push('u.id IN (SELECT m.user_id FROM class_group_members m WHERE m.group_id = ?)');
      params.push(groupId);
    }
    const whereSql = where.join(' AND ');
    const total = ctx.db.prepare(`SELECT COUNT(*) AS n FROM users u WHERE ${whereSql}`).get(...params).n;
    const totalStudents = ctx.db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_teacher = 0').get().n;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(Math.max(1, page), pages);
    const order = `${ACCOUNT_SORTS[sort] ?? ACCOUNT_SORTS.name} ${dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, u.id ${dir === 'desc' ? 'DESC' : 'ASC'}`;
    const rows = ctx.db.prepare(`SELECT u.id, u.username, u.username_norm, u.equipped_avatar AS avatar, u.equipped_frame AS frame, u.grade, u.xp,
        u.created_at, u.last_seen_at, ${lastPlayedSql('u.id')} AS last_played_at
      FROM users u WHERE ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, pageSize, (current - 1) * pageSize);
    const toAccount = (row) => {
      const locked = row.id === user.id || users().isAdmin({ usernameNorm: row.username_norm });
      return {
        id: row.id,
        username: row.username,
        alias: aliasOf(user, row.id),
        avatar: row.avatar,
        frame: row.frame,
        grade: row.grade,
        level: levelFromXp(row.xp).level,
        createdAt: toIso(row.created_at),
        lastPlayedAt: row.last_played_at ? toIso(row.last_played_at) : null,
        lastSeenAt: toIso(row.last_seen_at),
        self: row.id === user.id,
        protected: locked,                                        // no se le puede poner contraseña desde aquí
        password: locked ? null : visible().stateOf(row.id),      // 'visible' | 'own' | 'unreadable': nunca la contraseña
      };
    };
    return {
      accounts: rows.map(toAccount),
      total, totalStudents, page: current, pages, pageSize, q: q || '', grade: grade ?? null, groupId: groupId ?? null, sort, dir,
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

  // ───────────────────────── contraseñas de los alumnos (docs/CONTROL.md §1.5) ─────────────────────────

  /** Por qué no se puede ver ni cambiar la contraseña de una cuenta: 'not_found' | 'protected_account' | null (sí se puede). */
  function passwordBlock(user, account) {
    if (!account) return 'not_found';
    return account.id === user.id || account.isTeacher || users().isAdmin(account) ? 'protected_account' : null;
  }

  /** Cuenta de alumno a la que se le puede poner otra contraseña desde Cuentas. Ni la propia, ni las de profe o administración. */
  function requireResettable(user, accountId) {
    const account = users().getById(accountId);
    const reason = passwordBlock(user, account);
    if (reason === 'not_found') throw errors.notFound('Esa cuenta ya no existe.');
    if (reason) {
      throw errors.locked(account.id === user.id
        ? 'Tu propia contraseña se cambia en «Cuenta».'
        : 'La contraseña de las cuentas de profe y de administración no se puede cambiar desde aquí.', { reason });
    }
    return account;
  }

  /**
   * «Nombre en clase» que quien mira le ha puesto en alguna de SUS clases (nunca el de otro profe), o null.
   * @param {{ id: number, isTeacher: boolean }} user
   */
  const aliasOf = (user, accountId) => (user.isTeacher ? aliasIn.get(user.id, accountId)?.alias ?? null : null);

  /**
   * Hash y copia legible, juntos o ninguno; después se cierran las sesiones y los WebSockets del alumno.
   * @returns {boolean} ¿se podrá volver a ver?
   */
  function applyPassword(account, hash, newPassword, ip) {
    const saved = ctx.tx(() => {
      users().setPasswordHash(account.id, hash);   // borra la copia anterior
      return visible().save(account.id, newPassword);
    });
    ctx.auth.sessions.destroyAllForUser(account.id);
    // Los intentos fallidos con la contraseña olvidada ya no cuentan: puede entrar enseguida con la nueva.
    ctx.limiter.reset('login-user', `${account.usernameNorm}|${ip}`);
    ctx.limiter.reset('login-user-all', account.usernameNorm);
    return saved;
  }

  /** Una contraseña que se va a leer en la lista o en la tarjeta: un espacio en la punta no se vería, y el alumno no podría entrar. */
  function parseVisible(value, name = 'contraseña') {
    const parsed = ctx.auth.parsePassword(value, name, 'newPassword');
    if (parsed !== parsed.trim()) throw errors.validation('La contraseña no puede empezar ni acabar con un espacio.', { field: 'newPassword' });
    return parsed;
  }

  /**
   * Pone una contraseña nueva a un alumno: cierra todas sus sesiones y sus WebSockets. Su código de recuperación sigue
   * valiendo. La contraseña no se devuelve ni va al log, y tampoco de quién era.
   * @param {{ id: number }} user quien lo hace  @param {number} accountId
   * @param {unknown} newPassword sin validar  @param {{ ip?: string, alive?: () => boolean }} [from] alive: el de requireSession()
   * @returns {Promise<{ ok: true, username: string, visible: boolean }>} visible: se podrá volver a ver en Cuentas
   */
  async function resetPassword(user, accountId, newPassword, { ip = '', alive = () => true } = {}) {
    requireResettable(user, accountId);
    const parsed = parseVisible(newPassword, 'contraseña nueva');
    const hash = await ctx.auth.passwords.hash(parsed);
    // Calcular el hash tarda: mientras tanto la cuenta puede haberse borrado o haber pasado a ser de profe.
    if (!alive()) throw adultRequired('invalid');
    const account = requireResettable(user, accountId);
    const saved = applyPassword(account, hash, parsed, ip);
    ctx.log.info('Zona de adultos: contraseña nueva para una cuenta de alumno desde la pestaña Cuentas.');
    return { ok: true, username: account.username, visible: saved };
  }

  /**
   * Las contraseñas que puso un adulto a una o varias cuentas. Las que no se pueden enseñar van en `unavailable` con el
   * motivo: 'own' (la eligió el alumno), 'unreadable' (falta la clave), 'protected_account' o 'not_found'.
   * @param {{ id: number, isTeacher: boolean }} user @param {number[]} userIds sin repetidos (validado en la ruta)
   */
  function readPasswords(user, userIds) {
    const accounts = [], unavailable = [];
    for (const id of userIds) {
      const account = users().getById(id);
      const reason = passwordBlock(user, account);
      const text = reason ? null : visible().read(id);
      if (text !== null) accounts.push({ id, username: account.username, alias: aliasOf(user, id), password: text });
      else unavailable.push({ id, reason: reason ?? visible().stateOf(id) });
    }
    // Que se han visto queda en el registro; de quién y cuáles, no.
    if (accounts.length) ctx.log.info(`Zona de adultos: ${accounts.length} ${accounts.length === 1 ? 'contraseña de alumno vista' : 'contraseñas de alumno vistas'} desde la pestaña Cuentas.`);
    return { accounts, unavailable };
  }

  // Calcular un hash es lento a propósito. En bloque se hacen de uno en uno, también entre peticiones distintas, para que
  // siempre queden hilos libres y nadie note que un profe está preparando las tarjetas de su clase. El turno es por alumno,
  // no por petición: con varios profes a la vez se van alternando, y quien pide una no espera a que acabe una clase entera.
  let bulkTurn = Promise.resolve();
  function inTurn(job) {
    const result = bulkTurn.then(job);
    bulkTurn = result.catch(() => {});
    return result;
  }

  /**
   * Contraseñas al azar para varios alumnos (tarjetas de acceso). No toca a quien ya tiene una que se puede ver, así que
   * repetir la petición no cambia nada. Cada alumno, entero o nada; si uno falla, los demás siguen. Las contraseñas NO se
   * devuelven: se piden después con readPasswords(). Si a quien lo pidió se le retira el permiso a medias, se para ahí
   * ('adult_required'): lo hecho, hecho está, y al repetir la petición sigue por donde iba.
   * @param {{ id: number }} user @param {number[]} userIds sin repetidos (validado en la ruta)
   * @param {{ ip?: string, alive?: () => boolean }} [from] alive: el de requireSession()
   * @returns {Promise<{ created: number[], kept: number[], failed: Array<{ id: number, reason: string }> }>}
   */
  async function createPasswords(user, userIds, { ip = '', alive = () => true } = {}) {
    if (!visible().available()) {
      throw errors.conflict('Ahora mismo no se pueden guardar contraseñas para volver a verlas, así que no se ha cambiado ninguna. Avisa a quien gestiona el servidor.', { reason: 'no_password_key' });
    }
    const taken = visible().all();
    const created = [], kept = [], failed = [];
    /** La cuenta, si hay que ponerle una; si no, la apunta donde toque y devuelve null. */
    const pending = (id) => {
      const account = users().getById(id);
      const reason = passwordBlock(user, account);
      if (reason) failed.push({ id, reason });
      else if (visible().read(id) !== null) kept.push(id);
      else return account;
      return null;
    };
    const createOne = async (id) => {
      if (!alive() || !pending(id)) return;
      const text = proposePassword(taken);
      const hash = await ctx.auth.passwords.hash(text);
      const account = alive() ? pending(id) : null;   // otra vez: puede haber cambiado mientras se calculaba el hash
      if (!account) return;
      applyPassword(account, hash, text, ip);
      taken.add(text);
      created.push(id);
    };
    for (const id of userIds) {
      if (!alive()) break;
      try {
        await inTurn(() => createOne(id));
      } catch (err) {
        ctx.log.error('Zona de adultos: no se ha podido poner una de las contraseñas en bloque:', err);
        failed.push({ id, reason: 'error' });
      }
    }
    ctx.log.info(`Zona de adultos: ${created.length} ${created.length === 1 ? 'contraseña nueva' : 'contraseñas nuevas'} en bloque desde la pestaña Cuentas.`);
    if (!alive()) throw adultRequired('invalid');
    return { created, kept, failed };
  }

  const newAccounts = createNewAccounts(ctx, { inTurn, parsePassword: parseVisible, adultRequired });

  /** Al arrancar: una cuenta que ahora es de administración (ADMIN_USERS) no conserva ninguna copia legible. */
  function init() {
    for (const { id } of ctx.db.prepare('SELECT user_id AS id FROM adult_set_passwords').all()) {
      if (users().isAdmin(users().getById(id))) visible().forget(id);
    }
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
    if (patch.onlinePermission !== undefined) {
      ctx.services.online?.permissionChanged?.(userId);
      ctx.services.clanAccess?.userChanged(userId);      // sin el juego en línea no hay chat del clan
    }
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
    init, listAccounts, deleteAccounts, resetPassword, readPasswords, createPasswords, newAccounts,
    overview, updateSettings, setTeacher, learning,
    RULES: ADULT_RULES,
  };
}
