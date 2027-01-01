// El mapa de juegos (docs/MAPA-JUEGOS.md): favoritos, último juego, «Nuevo» y el juego que destaca el profe en una clase.
// Lo que ya sabían otros (partida a medias, mesa, deberes, premio) no se repite aquí: sale de sus avisos en GET /api/me.
import { MENU, MENU_GAMES, menuGame, menuPart } from '../../shared/games-menu.js';
import { errors } from '../lib/errors.js';
import { addDays, gameDay } from '../lib/dates.js';
import { v } from '../lib/validate.js';

/** user_kv: { favs: [id], seen: [id], last: id|null, inside: id|null }. `inside`: cuál de los que lleva dentro `last`. Los ids que este servidor no conoce se guardan y no se enseñan: un juego puede volver. */
const USER_KEY = 'games:menu';
/** app_kv: { [id]: día en que ese juego llegó a este servidor }. Solo los que no estaban al estrenar el mapa. */
const ARRIVED_KEY = 'games:arrived';
const NO_GAME = 'Ese juego no existe.';

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, registry: any, gateway: any, services: any }} ctx */
export default function createGamesMenuService(ctx) {
  const { db } = ctx;
  const FEATURED = `SELECT f.group_id AS groupId, g.name AS groupName, f.game_id AS gameId, f.last_day AS lastDay
    FROM class_featured_games f JOIN class_groups g ON g.id = f.group_id`;
  const sql = {
    kvGet: db.prepare('SELECT value FROM app_kv WHERE key = ?').pluck(),
    kvSet: db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'),
    ofStudent: db.prepare(`${FEATURED} JOIN class_group_members m ON m.group_id = g.id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
      WHERE m.user_id = ? AND f.last_day >= ? ORDER BY f.set_at DESC, g.id DESC`),
    ofTeacher: db.prepare(`${FEATURED} WHERE g.teacher_id = ? AND f.last_day >= ? ORDER BY f.set_at DESC, g.id DESC`),
    set: db.prepare(`INSERT INTO class_featured_games (group_id, game_id, last_day, set_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (group_id) DO UPDATE SET game_id = excluded.game_id, last_day = excluded.last_day, set_at = excluded.set_at`),
    clear: db.prepare('DELETE FROM class_featured_games WHERE group_id = ?'),
    expired: db.prepare('DELETE FROM class_featured_games WHERE last_day < ?'),
  };
  const today = () => gameDay(ctx.now());
  const strings = (value) => (Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
  const parseGame = (value) => {
    const game = menuGame(v.string(value, 'juego', { field: 'gameId', min: 1, max: 40 }));
    if (!game) throw errors.notFound(NO_GAME);
    return game;
  };

  // ───────────────────────── lo de cada jugador ─────────────────────────

  let arrived = {};
  /** Al arrancar: el día en que llegó cada juego nuevo. Se apunta una vez, así que publicar otra versión no lo vuelve a estrenar. */
  function noteArrivals() {
    try { arrived = JSON.parse(sql.kvGet.get(ARRIVED_KEY) ?? '{}') ?? {}; } catch { arrived = {}; }
    const news = MENU_GAMES.filter(({ id, base }) => !base && !arrived[id]);
    if (!news.length) return;
    for (const { id } of news) arrived[id] = today();
    sql.kvSet.run(ARRIVED_KEY, JSON.stringify(arrived), ctx.now());
  }

  function stateOf(userId) {
    const saved = ctx.services.users.getData(userId, USER_KEY) ?? {};
    return { favs: strings(saved.favs), seen: strings(saved.seen), last: typeof saved.last === 'string' ? saved.last : null, inside: typeof saved.inside === 'string' ? saved.inside : null };
  }
  const save = (userId, state) => ctx.services.users.setData(userId, USER_KEY, state);

  const featuredOf = (user) => sql[user.isTeacher ? 'ofTeacher' : 'ofStudent'].all(user.id, today()).filter(({ gameId }) => menuGame(gameId));

  /** `notices.gamesMenu` de GET /api/me, y lo que contestan las escrituras. */
  function view(user) {
    const { favs, seen, last, inside } = stateOf(user.id), since = addDays(today(), 1 - MENU.freshDays);
    return {
      favorites: favs.filter(menuGame),
      last: menuGame(last)?.id ?? null,
      inside: menuPart(last, inside)?.id ?? null,
      fresh: MENU_GAMES.filter(({ id }) => arrived[id] >= since && !seen.includes(id)).map(({ id }) => id),
      crossword: ctx.services.crosswords?.halfDone(user.id) ?? null,
      featured: featuredOf(user),
    };
  }

  /** Dice cómo queda, no «cámbialo»: repetir la petición no lo deshace. */
  function setFavorite(user, input) {
    const { id } = parseGame(input.gameId), on = v.boolean(input.on, 'favorito', { field: 'on' });
    ctx.tx(() => {
      const state = stateOf(user.id);
      if (state.favs.includes(id) !== on) save(user.id, { ...state, favs: on ? [...state.favs, id] : state.favs.filter((other) => other !== id) });
    });
    return view(user);
  }

  /** Ha entrado en ese juego: es el último, y deja de ser «Nuevo» para esta cuenta en cualquier ordenador. Sin `inside`, sigue el que hubiera de ese mismo juego. */
  function visit(user, input) {
    const { id } = parseGame(input.gameId);
    ctx.tx(() => {
      const state = stateOf(user.id), seen = state.seen.includes(id), inside = menuPart(id, input.inside)?.id ?? (state.last === id ? state.inside : null);
      if (!seen || state.last !== id || state.inside !== inside) save(user.id, { ...state, last: id, inside, seen: seen ? state.seen : [...state.seen, id] });
    });
    return view(user);
  }

  // ───────────────────────── «Hoy jugamos a esto» (profe) ─────────────────────────

  const ready = (id) => id !== 'crosswords' || Boolean(ctx.services.crosswordContent?.available);

  /** Sus clases, con lo que tenga puesto cada una: para elegir sin pedir nada más. */
  function classes(teacher) {
    const set = new Map(featuredOf(teacher).map((row) => [row.groupId, row]));
    return ctx.services.groups.list(teacher.id).map(({ id, name, color, memberCount }) => {
      const row = set.get(id);
      return { groupId: id, name, color, memberCount, featured: row ? { gameId: row.gameId, lastDay: row.lastDay } : null };
    });
  }

  /** A los alumnos conectados, lo suyo entero: la pantalla no tiene que pedir nada, y son todos a la vez. */
  function tell(groupId, ids = ctx.services.groups.memberIds(groupId)) {
    for (const id of ids) {
      if (ctx.gateway.isUserOnline(id)) ctx.gateway.sendToUser(id, { t: 'games_featured', featured: featuredOf({ id }) });
    }
  }

  function feature(teacher, groupId, input) {
    const game = parseGame(input.gameId);
    const days = v.oneOf(input.days, 'días', MENU.featuredDays, { field: 'days', default: MENU.featuredDefault });
    ctx.services.groups.requireOwned(teacher.id, groupId);
    if (!ready(game.id)) throw errors.notFound('Ese juego no está disponible ahora.');
    if (game.mode) ctx.services.control.assertMode(game.mode, { teacher: true });
    ctx.tx(() => { sql.expired.run(today()); sql.set.run(groupId, game.id, addDays(today(), days - 1), ctx.now()); });
    tell(groupId);
    return classes(teacher);
  }

  function unfeature(teacher, groupId) {
    ctx.services.groups.requireOwned(teacher.id, groupId);
    if (sql.clear.run(groupId).changes) tell(groupId);
    return classes(teacher);
  }

  /** Esos alumnos han entrado en una clase o ya no están en ella: lo destacado se pone o se quita al momento. */
  const classesChanged = (ids) => tell(null, ids);

  function init() {
    noteArrivals();
    ctx.registry.addMeNotice('gamesMenu', view);
  }

  return { init, view, setFavorite, visit, classes, feature, unfeature, classesChanged };
}
