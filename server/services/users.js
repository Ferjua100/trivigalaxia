// Usuarios: lectura del perfil, alta, ajustes, curso, marcas, días que ha venido y vistas para la API.
import { ACCOUNT, DIFFICULTY_AUTO, DIFFICULTY_IDS, ECONOMY, GRADES, ONLINE_PERMISSIONS, POWERUP_LIMITS, leagueFor, levelFromXp } from '../../shared/constants.js';
import { CATALOG, DEFAULT_EQUIPPED, findItem } from '../../shared/catalog.js';
import { BACKS, DEFAULT_BACK } from '../../shared/clasicos/premios.js';
import { CLUE_SETTINGS } from '../../shared/crosswords.js';
import { EMOTE_VIEWS } from '../../shared/emotes.js';
import { guideOrDefault } from '../../shared/guides.js';
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { gameDay, toIso } from '../lib/dates.js';
import { isBadName } from '../lib/names.js';
import { normalizeUsername } from '../lib/profanity.js';
import { isEmptyRewards, mergeRewards } from './rewards.js';
import { CHOSEN_MODE_IDS } from './solo/rules.js';

/**
 * Ajustes del jugador: lista blanca con su valor por defecto y su validador.
 * PATCH /api/me/settings solo admite estas claves.
 */
export const SETTINGS_SCHEMA = Object.freeze({
  sound: { default: true, parse: (x, n) => v.boolean(x, n) },                       // efectos de sonido
  music: { default: true, parse: (x, n) => v.boolean(x, n) },                       // música
  sfxVolume: { default: 80, parse: (x, n) => v.int(x, n, { min: 0, max: 100 }) },
  musicVolume: { default: 50, parse: (x, n) => v.int(x, n, { min: 0, max: 100 }) },
  voice: { default: false, parse: (x, n) => v.boolean(x, n) },                      // leer las preguntas en voz alta
  questionSounds: { default: true, parse: (x, n) => v.boolean(x, n) },              // que salgan preguntas con sonido (docs/SONIDO.md §3)
  emotes: { default: 'move', parse: (x, n) => v.oneOf(x, n, EMOTE_VIEWS) },         // los de los demás: moviéndose, quietos o no verlos (docs/EMOTES.md §7)
  emoteSounds: { default: true, parse: (x, n) => v.boolean(x, n) },                 // el sonido de los emotes
  reduceMotion: { default: false, parse: (x, n) => v.boolean(x, n) },
  dyslexiaFont: { default: false, parse: (x, n) => v.boolean(x, n) },
  highContrast: { default: false, parse: (x, n) => v.boolean(x, n) },
  largeText: { default: false, parse: (x, n) => v.boolean(x, n) },
  difficulty: { default: DIFFICULTY_AUTO, parse: (x, n) => v.oneOf(x, n, [...DIFFICULTY_IDS, DIFFICULTY_AUTO]) }, // dificultad preferida
  crosswordClues: { default: 'auto', parse: (x, n) => v.oneOf(x, n, CLUE_SETTINGS) }, // pistas de los crucigramas: según el curso, fáciles o de reto
  classicsBack: { default: DEFAULT_BACK, parse: (x, n) => v.oneOf(x, n, BACKS.map(({ id }) => id)) },      // el reverso de sus cartas; si no es suyo, se enseña el de siempre
  lastMode: { default: null, parse: (x, n) => (x === null ? null : v.oneOf(x, n, CHOSEN_MODE_IDS)) },
  lastPacks: { default: [], parse: (x, n) => v.array(x, n, { max: 60, unique: true, of: (id, name) => v.string(id, name, { min: 1, max: 40 }) }) },
});

/** Marcas que el cliente puede cambiar con POST /api/me/flags (todas booleanas). */
export const CLIENT_FLAGS = Object.freeze(['tutorialDone', 'adventureIntroSeen', 'onlineIntroSeen', 'shopIntroSeen', 'classIntroSeen', 'reviewIntroSeen', 'customPacksIntroSeen', 'crosswordsIntroSeen', 'classicsCardsSeen', 'classicsCalcSeen']);

export const defaultSettings = () => Object.fromEntries(Object.entries(SETTINGS_SCHEMA).map(([key, def]) => [key, structuredClone(def.default)]));

/**
 * Valida un apodo. Devuelve { ok: true, username, norm } o { ok: false, reason, message }.
 * reason: 'invalid' (formato) | 'bad_word' (malsonante, o un mensaje en vez de un apodo).
 */
export function checkUsername(input) {
  const username = typeof input === 'string' ? input.trim() : '';
  if (!ACCOUNT.usernameRegex.test(username)) {
    return { ok: false, reason: 'invalid', message: `El apodo debe tener entre ${ACCOUNT.usernameMin} y ${ACCOUNT.usernameMax} letras o números, sin espacios.` };
  }
  if (isBadName(username)) return { ok: false, reason: 'bad_word', message: 'Ese apodo no vale. ¡Elige otro más simpático!' };
  return { ok: true, username, norm: normalizeUsername(username) };
}

/**
 * @typedef {object} User  usuario interno (lo que hay en req.user). Nunca contiene hashes.
 * @property {number} id
 * @property {string} username
 * @property {string} usernameNorm
 * @property {number} grade            curso 1-6
 * @property {number} coins
 * @property {number} gems
 * @property {number} xp
 * @property {number} trophies
 * @property {number} bestTrophies
 * @property {{ avatar: string, frame: string, theme: string, title: string, guide: string }} equipped  guide: services/guides.js
 * @property {object} settings         ajustes completos (con valores por defecto)
 * @property {Record<string, any>} flags
 * @property {'all'|'private-only'|'off'} onlinePermission
 * @property {number} breakMinutes
 * @property {boolean} isTeacher      cuenta de profe: puede crear clases (se cambia solo en la zona de adultos)
 * @property {number} loginDays        días que ha venido, seguidos o no: nunca baja (registerLoginDay)
 * @property {string|null} lastLoginDay
 * @property {number} createdAt        ms epoch
 * @property {number} lastSeenAt       ms epoch
 */

const USER_COLUMNS = `id, username, username_norm, grade, coins, gems, xp, trophies, best_trophies,
  equipped_avatar, equipped_frame, equipped_theme, equipped_title, equipped_guide, settings, flags, online_permission,
  break_minutes, login_streak, best_login_streak, last_login_day, is_teacher, created_at, last_seen_at`;

function sanitizeSettings(stored) {
  const settings = defaultSettings();
  for (const [key, def] of Object.entries(SETTINGS_SCHEMA)) {
    if (!(key in stored)) continue;
    try {
      settings[key] = def.parse(stored[key], key);
    } catch {
      // valor antiguo que ya no es válido: se queda el valor por defecto
    }
  }
  return settings;
}

/**
 * Los días que ha venido. Las dos columnas guardan lo mismo; se mira la mayor porque la versión anterior del juego, si se
 * vuelve a ella un tiempo, pone `login_streak` a 1 cuando alguien falta un día (migración 585).
 */
const loginDaysOf = (row) => Math.max(row.login_streak, row.best_login_streak);

/** @returns {User|null} */
function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    usernameNorm: row.username_norm,
    grade: row.grade,
    coins: row.coins,
    gems: row.gems,
    xp: row.xp,
    trophies: row.trophies,
    bestTrophies: row.best_trophies,
    equipped: { avatar: row.equipped_avatar, frame: row.equipped_frame, theme: row.equipped_theme, title: row.equipped_title, guide: guideOrDefault(row.equipped_guide) },
    settings: sanitizeSettings(parseJson(row.settings, {})),
    flags: parseJson(row.flags, {}),
    onlinePermission: row.online_permission,
    breakMinutes: row.break_minutes,
    isTeacher: Boolean(row.is_teacher),
    loginDays: loginDaysOf(row),
    lastLoginDay: row.last_login_day,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
  };
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, config: object, services: any }} ctx
 */
export default function createUsersService(ctx) {
  const { db } = ctx;
  const adminNames = new Set(ctx.config.ADMIN_USERS.map(normalizeUsername));
  const upToDate = new Set();      // a quién se le ha repasado ya lo que tiene ganado, desde que arrancó el servidor (registerLoginDay)
  const sql = {
    byId: db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`),
    byNorm: db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE username_norm = ?`),
    authByNorm: db.prepare('SELECT id, username, password_hash AS passwordHash, recovery_hash AS recoveryHash FROM users WHERE username_norm = ?'),
    authById: db.prepare('SELECT id, username, password_hash AS passwordHash, recovery_hash AS recoveryHash FROM users WHERE id = ?'),
    exists: db.prepare('SELECT 1 FROM users WHERE username_norm = ?'),
    // levels_paid = 1: la cuenta nace ya con el Camino de niveles (docs/NIVELES.md §4.6); el 0 por defecto de la columna
    // es para las de antes, que se ponen al día al entrar (progression.settleLevels).
    insert: db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade,
      equipped_avatar, equipped_frame, equipped_theme, equipped_title, settings, is_teacher, levels_paid, created_at, updated_at, last_seen_at)
      VALUES (@username, @norm, @passwordHash, @recoveryHash, @grade, @avatar, @frame, @theme, @title, @settings, @teacher, 1, @now, @now, @now)`),
    setSettings: db.prepare('UPDATE users SET settings = ?, updated_at = ? WHERE id = ?'),
    setFlags: db.prepare('UPDATE users SET flags = ?, updated_at = ? WHERE id = ?'),
    setGrade: db.prepare('UPDATE users SET grade = ?, updated_at = ? WHERE id = ?'),
    setPassword: db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?'),
    replacePassword: db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ? AND password_hash = ?'),
    setRecovery: db.prepare('UPDATE users SET recovery_hash = ?, updated_at = ? WHERE id = ?'),
    setOnlinePermission: db.prepare('UPDATE users SET online_permission = ?, updated_at = ? WHERE id = ?'),
    setBreakMinutes: db.prepare('UPDATE users SET break_minutes = ?, updated_at = ? WHERE id = ?'),
    setTeacher: db.prepare('UPDATE users SET is_teacher = ?, updated_at = ? WHERE id = ?'),
    setLoginDay: db.prepare('UPDATE users SET login_streak = ?, best_login_streak = ?, last_login_day = ?, last_seen_at = ? WHERE id = ?'),
    remove: db.prepare('DELETE FROM users WHERE id = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM users'),
    kvGet: db.prepare('SELECT value FROM user_kv WHERE user_id = ? AND key = ?'),
    kvSet: db.prepare('INSERT INTO user_kv (user_id, key, value, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'),
    kvDelete: db.prepare('DELETE FROM user_kv WHERE user_id = ? AND key = ?'),
  };

  /** @returns {User|null} */
  const getById = (userId) => toUser(sql.byId.get(userId));

  /** Busca por apodo sin distinguir mayúsculas ni tildes. @returns {User|null} */
  const getByUsername = (username) => (typeof username === 'string' ? toUser(sql.byNorm.get(normalizeUsername(username))) : null);

  /** Como getById pero lanza 'not_found' si no existe. @returns {User} */
  function requireById(userId) {
    const user = getById(userId);
    if (!user) throw errors.notFound('No encontramos a ese jugador.');
    return user;
  }

  // Los apodos de ADMIN_USERS que aún no existen quedan RESERVADOS: nadie puede registrarlos desde la web.
  // Ser administrador se decide por el apodo, así que si no, el primero que lo registrase (al desplegar,
  // o si la cuenta se borra) lo sería. La cuenta de administración se crea ANTES de añadirla a ADMIN_USERS.
  for (const norm of adminNames) {
    if (!sql.exists.get(norm)) ctx.log?.warn?.(`ADMIN_USERS: el apodo «${norm}» no existe y queda reservado (nadie puede registrarlo). Quítalo de ADMIN_USERS, regístralo en el juego y vuelve a ponerlo.`);
  }

  /**
   * Comprueba formato, palabras malsonantes y si el apodo está libre. Los apodos de ADMIN_USERS que aún
   * no existen salen como 'taken' (reservados), salvo con `allowReserved` (altas desde el propio servidor).
   * @param {unknown} input
   * @param {{ allowReserved?: boolean }} [opts]
   * @returns {{ available: boolean, reason?: 'invalid'|'bad_word'|'taken', message?: string, username?: string, norm?: string }}
   */
  function usernameAvailability(input, { allowReserved = false } = {}) {
    const check = checkUsername(input);
    if (!check.ok) return { available: false, reason: check.reason, message: check.message };
    if (sql.exists.get(check.norm) || (!allowReserved && adminNames.has(check.norm))) {
      return { available: false, reason: 'taken', message: 'Ese apodo ya lo tiene otro jugador. ¡Prueba con otro!' };
    }
    return { available: true, username: check.username, norm: check.norm };
  }

  /**
   * Crea la cuenta con todo lo inicial (SPEC §4): monedas y gemas de ECONOMY, comodines de
   * POWERUP_LIMITS.startInventory, planetas y cosméticos 'free' y el avatar elegido equipado.
   * Los hashes llegan ya calculados (auth/passwords.js). Lanza 'validation' o 'conflict'.
   * No mira la reserva de ADMIN_USERS: eso lo hace quien da de alta desde la web (POST /api/auth/register
   * comprueba antes usernameAvailability); aquí solo llegan esas altas y las del propio servidor.
   * `teacher: true` la crea ya como cuenta de profe: SOLO lo usa POST /api/auth/register después de comprobar la
   * contraseña de adultos de la instalación (decisión del dueño, SPEC §4).
   * @param {{ username: string, passwordHash: string, recoveryHash: string, grade: number, avatar: string, teacher?: boolean }} input
   * @returns {User}
   */
  function create({ username, passwordHash, recoveryHash, grade, avatar, teacher = false }) {
    const availability = usernameAvailability(username, { allowReserved: true });
    if (!availability.available) {
      throw availability.reason === 'taken' ? errors.conflict(availability.message, { field: 'username' }) : errors.validation(availability.message, { field: 'username' });
    }
    if (!GRADES.includes(grade)) throw errors.validation('Elige tu curso, de 1.º a 6.º.', { field: 'grade' });
    if (findItem('avatar', avatar)?.obtain.type !== 'free') throw errors.validation('Elige uno de los avatares iniciales.', { field: 'avatar' });
    const { wallet, inventory, packs } = ctx.services;
    return ctx.tx(() => {
      let userId;
      try {
        userId = Number(sql.insert.run({
          username: availability.username, norm: availability.norm, passwordHash, recoveryHash, grade,
          ...DEFAULT_EQUIPPED, avatar, settings: '{}', teacher: teacher === true ? 1 : 0, now: ctx.now(),
        }).lastInsertRowid);
      } catch (err) {
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') throw errors.conflict('Ese apodo ya lo tiene otro jugador. ¡Prueba con otro!', { field: 'username' });
        throw err;
      }
      wallet.addCoins(userId, ECONOMY.startCoins, 'welcome');
      wallet.addGems(userId, ECONOMY.startGems, 'welcome');
      for (const [powerupId, qty] of Object.entries(POWERUP_LIMITS.startInventory)) inventory.addPowerup(userId, powerupId, qty);
      grantFreeStuff(userId);
      for (const pack of packs.list()) if (pack.unlock.type === 'free') packs.addOwned(userId, pack.id, 'free');
      return getById(userId);
    });
  }

  /** Da los cosméticos gratuitos del catálogo que falten (alta y, por si el catálogo crece, cada día). */
  function grantFreeStuff(userId) {
    for (const [kind, entries] of Object.entries(CATALOG)) {
      for (const item of entries) if (item.obtain.type === 'free') ctx.services.inventory.grantItem(userId, kind, item.id, 'free');
    }
  }

  /**
   * Actualiza ajustes (mezcla parcial). Solo claves de SETTINGS_SCHEMA; lanza 'validation' si hay
   * claves desconocidas o valores incorrectos. Devuelve los ajustes completos.
   */
  function updateSettings(userId, patch) {
    const input = v.object(patch, 'ajustes');
    const keys = Object.keys(input);
    v.check(keys.length > 0, 'No has cambiado ningún ajuste.');
    const changes = {};
    for (const key of keys) {
      if (!Object.hasOwn(SETTINGS_SCHEMA, key)) throw errors.validation(`El ajuste «${key}» no existe.`, { field: key });
      changes[key] = SETTINGS_SCHEMA[key].parse(input[key], key);
    }
    return ctx.tx(() => {
      const settings = { ...requireById(userId).settings, ...changes };
      sql.setSettings.run(JSON.stringify(settings), ctx.now(), userId);
      return settings;
    });
  }

  /** Cambia el curso (1-6). Devuelve el curso guardado. */
  function setGrade(userId, grade) {
    if (!GRADES.includes(grade)) throw errors.validation('Elige tu curso, de 1.º a 6.º.', { field: 'grade' });
    if (!sql.setGrade.run(grade, ctx.now(), userId).changes) throw errors.notFound('No encontramos a ese jugador.');
    return grade;
  }

  /** Guarda una marca (clave corta → valor JSON pequeño). Devuelve todas las marcas. */
  function setFlag(userId, key, value) {
    if (typeof key !== 'string' || !/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key)) throw new TypeError(`marca no válida: ${key}`);
    return ctx.tx(() => {
      const flags = { ...requireById(userId).flags, [key]: value };
      if (value === undefined || value === null) delete flags[key];
      sql.setFlags.run(JSON.stringify(flags), ctx.now(), userId);
      return flags;
    });
  }

  /** Control parental del juego online: 'all' | 'private-only' | 'off'. */
  function setOnlinePermission(userId, permission) {
    if (!ONLINE_PERMISSIONS.includes(permission)) throw errors.validation('Ese permiso no existe.', { field: 'onlinePermission' });
    if (!sql.setOnlinePermission.run(permission, ctx.now(), userId).changes) throw errors.notFound('No encontramos a ese jugador.');
    return permission;
  }

  /** Minutos para el aviso de descanso (0 = desactivado, máximo 240). */
  function setBreakMinutes(userId, minutes) {
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 240) throw errors.validation('Elige un tiempo entre 0 y 240 minutos.', { field: 'breakMinutes' });
    if (!sql.setBreakMinutes.run(minutes, ctx.now(), userId).changes) throw errors.notFound('No encontramos a ese jugador.');
    return minutes;
  }

  /**
   * Cuenta de profe (SPEC §10, decisión del dueño): puede crear salas del modo clase. Solo la llama la zona
   * de adultos (services/adults.js) con una sesión de adulto; nada accesible al niño la cambia.
   */
  function setTeacher(userId, enabled) {
    if (typeof enabled !== 'boolean') throw errors.validation('«cuenta de profe» tiene que ser sí o no.', { field: 'enabled' });
    if (!sql.setTeacher.run(enabled ? 1 : 0, ctx.now(), userId).changes) throw errors.notFound('No encontramos a ese jugador.');
    if (!enabled) ctx.services.access.takeOff(userId);
    ctx.services.crosswordMessages?.takeBackApart();      // sus clases dejan de contar: lo que solo vale entre compañeros
    ctx.services.clanAccess?.userChanged(userId);      // y sus clanes: los de sus clases, o los de las clases en las que estaba
    return enabled;
  }

  /**
   * Registra que el usuario ha entrado hoy. La primera vez de cada día de juego suma uno a los días que ha venido (da igual
   * los que pasen entre uno y otro), repone cosméticos gratuitos y emite 'login_day' { days }.
   * Con el día ya contado, la primera vez que ve a cada uno desde que arrancó el servidor le entrega lo que ya tenga ganado:
   * quien entró por la mañana, antes de publicar, no espera al jueves que viene por lo que le da la migración 585.
   * Lo llama el middleware de autenticación en cada petición; es barata si el día no ha cambiado.
   * @returns {{ changed: boolean, days?: number, rewards?: import('./rewards.js').Rewards }}
   */
  function registerLoginDay(userId) {
    const today = gameDay(ctx.now());
    const row = sql.byId.get(userId);
    if (!row) return { changed: false };
    if (row.last_login_day >= today) {         // hoy ya está contado, o el reloj va hacia atrás: no se toca
      if (upToDate.has(userId)) return { changed: false };
      const { achievements, progression } = ctx.services;
      const rewards = ctx.tx(() => mergeRewards(achievements?.evaluateAll(userId), progression.checkUnlocks(userId)));
      upToDate.add(userId);
      return isEmptyRewards(rewards) ? { changed: false } : { changed: true, days: loginDaysOf(row), rewards };
    }
    upToDate.add(userId);
    return ctx.tx(() => {
      const days = loginDaysOf(row) + 1;
      sql.setLoginDay.run(days, days, today, ctx.now(), userId);
      grantFreeStuff(userId);
      return { changed: true, days, rewards: ctx.services.events.emit('login_day', userId, { days }) };
    });
  }

  /**
   * Convierte el resultado de registerLoginDay en el objeto `newDay` de la API, o null si no hay nada que contar.
   * `streak` son los días que ha venido. `shieldUsed` y `streakLost` ya no pasan nunca: los leen las pestañas que se
   * quedaron abiertas con la versión 13.
   */
  function toNewDay(loginDay) {
    if (!loginDay?.changed) return null;
    return { streak: loginDay.days, previousStreak: loginDay.days - 1, shieldUsed: false, streakLost: false, rewards: loginDay.rewards };
  }

  /** Saldos y nivel para acompañar a un objeto rewards: { coins, gems, xp, level, xpInLevel, xpToNext, trophies }. */
  function getWallet(userId) {
    const user = requireById(userId);
    return { coins: user.coins, gems: user.gems, xp: user.xp, ...levelFromXp(user.xp), trophies: user.trophies };
  }

  /** ¿Es administrador (apodo en ADMIN_USERS)? */
  const isAdmin = (user) => Boolean(user) && adminNames.has(user.usernameNorm);

  /**
   * Perfil público (lo que pueden ver otros jugadores; nada sensible):
   * { id, username, level, equipped, trophies, league }.
   */
  function toPublic(user) {
    const league = leagueFor(user.trophies);
    return {
      id: user.id,
      username: user.username,
      level: levelFromXp(user.xp).level,
      equipped: user.equipped,
      trophies: user.trophies,
      league: league.id,
    };
  }

  /** Vista completa del propio jugador para GET /api/me (ver docs/API.md). */
  function toMe(user) {
    const { access, inventory, packs, progression } = ctx.services;
    return {
      id: user.id,
      username: user.username,
      grade: user.grade,
      coins: user.coins,
      gems: user.gems,
      xp: user.xp,
      ...levelFromXp(user.xp),
      trophies: user.trophies,
      bestTrophies: user.bestTrophies,
      league: leagueFor(user.trophies).id,
      equipped: user.equipped,
      // `current`: los días que ha venido. `best` y `shieldAvailable` son para las pestañas de la versión 13.
      streak: { current: user.loginDays, best: user.loginDays, lastDay: user.lastLoginDay, shieldAvailable: true },
      stars: progression.totalStars(user.id),
      ownedPacks: packs.ownedIds(user.id),
      ...(access.opensAll(user) && { openPacks: access.playableIds(user.id) }),      // los que puede jugar; ownedPacks sigue siendo los suyos
      powerups: inventory.getPowerups(user.id),
      settings: user.settings,
      flags: user.flags,
      permissions: { online: user.onlinePermission, breakMinutes: user.breakMinutes },
      isAdmin: isAdmin(user),
      isTeacher: user.isTeacher,
      createdAt: toIso(user.createdAt),
    };
  }

  return {
    getById,
    getByUsername,
    requireById,
    usernameAvailability,
    create,
    updateSettings,
    setGrade,
    setFlag,
    setOnlinePermission,
    setBreakMinutes,
    setTeacher,
    registerLoginDay,
    toNewDay,
    getWallet,
    isAdmin,
    toPublic,
    toMe,

    // ── Credenciales (uso de auth y de la zona de adultos) ──
    /** Fila con hashes para comprobar credenciales por apodo: { id, username, passwordHash, recoveryHash } o null. */
    getAuthByUsername: (username) => (typeof username === 'string' ? sql.authByNorm.get(normalizeUsername(username)) ?? null : null),
    /** Igual por id. */
    getAuthById: (userId) => sql.authById.get(userId) ?? null,
    /** Al cambiar el hash se borra la copia de la contraseña puesta por un adulto (disparador de la migración 470). */
    setPasswordHash: (userId, hash) => sql.setPassword.run(hash, ctx.now(), userId).changes > 0,
    /** Igual, pero solo si el hash sigue siendo `previous`. @returns {boolean} false: la contraseña ha cambiado entretanto */
    replacePasswordHash: (userId, hash, previous) => sql.replacePassword.run(hash, ctx.now(), userId, previous).changes > 0,
    setRecoveryHash: (userId, hash) => sql.setRecovery.run(hash, ctx.now(), userId).changes > 0,

    /** Borra la cuenta y todo lo que cuelga de ella (ON DELETE CASCADE). */
    remove: (userId) => sql.remove.run(userId).changes > 0,
    count: () => sql.count.get().n,

    // ── Datos sueltos por usuario (tabla user_kv): cualquier valor JSON pequeño ──
    /** Lee un dato de user_kv (devuelve `fallback` si no existe). */
    getData: (userId, key, fallback = null) => parseJson(sql.kvGet.get(userId, key)?.value, fallback),
    /** Guarda un dato JSON en user_kv. */
    setData: (userId, key, value) => { sql.kvSet.run(userId, key, JSON.stringify(value), ctx.now()); },
    deleteData: (userId, key) => sql.kvDelete.run(userId, key).changes > 0,

  };
}
