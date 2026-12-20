// Clasificaciones: XP total, puntos de la semana, trofeos y reto diario; globales o solo entre
// amigos. Siempre devuelve los 50 primeros y la posición del propio jugador.
import { errors } from '../lib/errors.js';
import { gameDay, isDay, isoWeek, msUntilNextGameDay, weekdayOf } from '../lib/dates.js';

export const LEADERBOARD_SIZE = 50;
export const LEADERBOARD_TYPES = Object.freeze(['xp', 'weekly', 'trophies', 'daily']);
export const LEADERBOARD_SCOPES = Object.freeze(['global', 'friends']);
const DAY_MS = 86_400_000;

const BOARD_INFO = Object.freeze({
  xp: { type: 'xp', name: 'Experiencia', icon: '⭐', unit: 'XP' },
  weekly: { type: 'weekly', name: 'Semana', icon: '📆', unit: 'puntos' },
  trophies: { type: 'trophies', name: 'Trofeos', icon: '🏆', unit: 'trofeos' },
  daily: { type: 'daily', name: 'Reto diario', icon: '📅', unit: 'puntos' },
});

// Subconsulta con los ids del ámbito «amigos»: el propio jugador y sus amigos aceptados.
const FRIEND_IDS = `(SELECT @me UNION SELECT CASE WHEN user_a = @me THEN user_b ELSE user_a END FROM friends
  WHERE status = 'accepted' AND (user_a = @me OR user_b = @me))`;

/**
 * @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx
 */
export default function createLeaderboardsService(ctx) {
  const { db } = ctx;

  /**
   * Cada tablero se define con: de dónde salen las filas, el valor, el orden de desempate y la
   * condición «va por delante de mí». De ahí salen las tres consultas (top, mi fila, mi puesto)
   * para cada ámbito.
   */
  function prepareBoard({ from, idColumn, where = '1 = 1', value, extra = '', orderBy, ahead, mine }) {
    const scopes = {};
    for (const scope of LEADERBOARD_SCOPES) {
      const scopeFilter = scope === 'friends' ? `AND ${idColumn} IN ${FRIEND_IDS}` : '';
      scopes[scope] = {
        top: db.prepare(`SELECT ${idColumn} AS userId, ${value} AS value ${extra} FROM ${from} WHERE ${where} ${scopeFilter} ORDER BY ${orderBy} LIMIT @limit`),
        ahead: db.prepare(`SELECT COUNT(*) AS n FROM ${from} WHERE ${where} ${scopeFilter} AND (${ahead})`),
        total: db.prepare(`SELECT COUNT(*) AS n FROM ${from} WHERE ${where} ${scopeFilter}`),
      };
    }
    return { scopes, mine: db.prepare(mine) };
  }

  const boards = {
    xp: prepareBoard({
      from: 'users', idColumn: 'id', value: 'xp', orderBy: 'xp DESC, id ASC',
      ahead: 'xp > @value OR (xp = @value AND id < @me)',
      mine: 'SELECT xp AS value FROM users WHERE id = @me',
    }),
    trophies: prepareBoard({
      from: 'users', idColumn: 'id', value: 'trophies', orderBy: 'trophies DESC, id ASC',
      ahead: 'trophies > @value OR (trophies = @value AND id < @me)',
      mine: 'SELECT trophies AS value FROM users WHERE id = @me',
    }),
    weekly: prepareBoard({
      from: 'leaderboard_weekly', idColumn: 'user_id', where: 'week = @period', value: 'points',
      orderBy: 'points DESC, updated_at ASC, user_id ASC',
      ahead: 'points > @value OR (points = @value AND (updated_at < @tie OR (updated_at = @tie AND user_id < @me)))',
      mine: 'SELECT points AS value, updated_at AS tie FROM leaderboard_weekly WHERE week = @period AND user_id = @me',
    }),
    daily: prepareBoard({
      from: 'daily_challenge_scores', idColumn: 'user_id', where: 'day = @period', value: 'score',
      extra: ', correct, total, duration_ms AS durationMs',
      orderBy: 'score DESC, duration_ms ASC, finished_at ASC, user_id ASC',
      ahead: `score > @value OR (score = @value AND (duration_ms < @tie OR (duration_ms = @tie AND (finished_at < @tie2
        OR (finished_at = @tie2 AND user_id < @me)))))`,
      mine: 'SELECT score AS value, duration_ms AS tie, finished_at AS tie2, correct, total, duration_ms AS durationMs FROM daily_challenge_scores WHERE day = @period AND user_id = @me',
    }),
  };

  /** Periodo de un tablero: semana o día actuales (o el día pedido); null en los que no caducan. */
  function periodOf(type, day) {
    const today = gameDay(ctx.now());
    if (type === 'weekly') return isoWeek(today);
    if (type === 'daily') return day ?? today;
    return null;
  }

  function resetsInMs(type, period) {
    const now = ctx.now();
    const today = gameDay(now);
    if (type === 'weekly') return msUntilNextGameDay(now) + (7 - weekdayOf(today)) * DAY_MS;
    if (type === 'daily') return period === today ? msUntilNextGameDay(now) : 0;
    return null;
  }

  /** Entrada visible: perfil público del jugador + puesto y valor. */
  function entry(row, rank, meId) {
    const user = ctx.services.users.getById(row.userId);
    if (!user) return null;
    const extra = row.total !== undefined ? { correct: row.correct, total: row.total, durationMs: row.durationMs } : {};
    return { rank, ...ctx.services.users.toPublic(user), value: row.value, isMe: row.userId === meId, ...extra };
  }

  /**
   * Una clasificación.
   * @param {object} user User interno (quien la pide)
   * @param {'xp'|'weekly'|'trophies'|'daily'} type
   * @param {{ scope?: 'global'|'friends', day?: string }} [opts] day: solo en 'daily' (por defecto, hoy)
   * @returns {{ type: string, name: string, icon: string, unit: string, scope: string, period: string|null, resetsInMs: number|null,
   *             total: number, entries: object[], me: object }}
   *   me: mi entrada con `rank` (null y value 0 si aún no tengo puntuación en ese periodo).
   */
  function get(user, type, { scope = 'global', day } = {}) {
    const board = boards[type];
    if (!board) throw errors.validation('Esa clasificación no existe.', { field: 'type' });
    if (!LEADERBOARD_SCOPES.includes(scope)) throw errors.validation('Ese ámbito no existe.', { field: 'scope' });
    if (day !== undefined && (type !== 'daily' || !isDay(day))) throw errors.validation('Esa fecha no es válida.', { field: 'day' });
    const period = periodOf(type, day);
    const statements = board.scopes[scope];
    const params = { me: user.id, period, limit: LEADERBOARD_SIZE };
    // Cada sentencia recibe solo los parámetros con nombre que usa.
    const bind = (statement, extra = {}) => {
      const all = { ...params, ...extra };
      return Object.fromEntries(Object.entries(all).filter(([key]) => new RegExp(`@${key}\\b`).test(statement.source)));
    };
    const entries = statements.top.all(bind(statements.top)).map((row, i) => entry(row, i + 1, user.id)).filter(Boolean);
    const total = statements.total.get(bind(statements.total)).n;
    const mine = board.mine.get(bind(board.mine));
    const profile = ctx.services.users.toPublic(user);
    let me = { rank: null, ...profile, value: 0, isMe: true };
    if (mine) {
      const aheadParams = { value: mine.value, tie: mine.tie, tie2: mine.tie2 };
      const rank = statements.ahead.get(bind(statements.ahead, aheadParams)).n + 1;
      me = entry({ userId: user.id, ...mine }, rank, user.id);
    }
    return { ...BOARD_INFO[type], scope, period, resetsInMs: resetsInMs(type, period), total, entries, me };
  }

  /** Mis puestos en todos los tableros (para la portada de clasificaciones). */
  function overview(user, { scope = 'global' } = {}) {
    if (!LEADERBOARD_SCOPES.includes(scope)) throw errors.validation('Ese ámbito no existe.', { field: 'scope' });
    return {
      scope,
      boards: LEADERBOARD_TYPES.map((type) => {
        const board = get(user, type, { scope });
        return { ...BOARD_INFO[type], period: board.period, resetsInMs: board.resetsInMs, total: board.total, rank: board.me.rank, value: board.me.value };
      }),
    };
  }

  return { get, overview, LEADERBOARD_TYPES, LEADERBOARD_SCOPES, LEADERBOARD_SIZE };
}
