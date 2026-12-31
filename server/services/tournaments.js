// Lo que queda de un torneo (docs/TORNEO.md §10 y §11.3): la vitrina, las copas de los perfiles, los cielos anteriores y los topes del día.
//
// Se llama ctx.services.tournamentRecords: `tournaments` es el hub de los que están en marcha (realtime/tournament.js), que es el nombre que
// miran los demás juegos (realtime/lib/shared-seats.js). Por eso se apunta sola y no devuelve nada (lib/context.js).
//
//   open(tournament, players)        apunta el torneo, una sola vez → { id, fresh }        (tournament-lib/prizes.js)
//   add(id, userId, row)             la fila de una persona; false si ya la tenía: no se cobra dos veces
//   paidToday(userId, kind)          lo que ha cobrado hoy → { finished, cups, galaxy }
//   showcase(userId, before)         GET /api/tournaments/mine: su vitrina, con la clase y el día; con la Copa de Ajedrez entre las copas y, en `chess`, lo de los torneos de ajedrez (services/chessTournaments.js)
//   publicCups(userId)               GET /api/profile/:username: solo la copa y el mes, y nada que diga la clase. Con la Copa de Ajedrez, si la tiene
//   past(hostId, title)              los tres últimos cielos de esa clase, para la espera (`tour.past`)
//   La Copa Galaxia (§24.8) sale en las dos listas de copas con `cup: 'galaxia'`: solo la de quien llevaba el equipo (galaxy = 2)
//   lastShapes(hostId, n)            las últimas figuras de quien crea, para no repetirlas en el sorteo (§4.8)
import { parseJson } from '../db/index.js';
import { gameDay } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { GALAXY, MENTIONS, TITLES_FALLBACK } from '../../shared/torneo/online.js';
import { PUBLIC_CUP as CHESS_CUP } from './chessTournaments.js';

export const PAGE = 24;                              // estampas de una vez
const PUBLIC_CUPS = 12, PAST_SKIES = 3, RECENT_MS = 30 * 3_600_000;   // más de un día natural, también en los cambios de hora
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Menciones cuyo dato es otra persona: se guardan sin él, y se leen sin él. */
const ABOUT_SOMEONE = Object.freeze({ puente: 'Cruzó el Puente en equipo', igualado: 'Un duelo igualadísimo', duelo: 'Un buen duelo' });

/** «9 de enero»; de otro año, «9 de enero de 2026». */
export function longDay(at, now) {
  const [year, month, day] = gameDay(at).split('-').map(Number);
  return `${day} de ${MONTHS[month - 1]}${year === Number(gameDay(now).slice(0, 4)) ? '' : ` de ${year}`}`;
}
const monthName = (at) => MONTHS[Number(gameDay(at).slice(5, 7)) - 1];

/** Lo que se guarda de una mención: `id`, o `id:dato` si el dato no es una persona. */
export const mentionKey = ({ id, arg = null }) => (arg === null || Object.hasOwn(ABOUT_SOMEONE, id) ? id : `${id}:${arg}`);

/** Las copas de una persona y, con la Copa Galaxia, otra línea: del mismo torneo, delante de la suya (g). */
const WON = `SELECT cup, finished_at AS at, tournament_id AS id, 0 AS g FROM tournament_players WHERE user_id = @userId AND cup IS NOT NULL
      UNION ALL SELECT '${GALAXY.id}', finished_at, tournament_id, 1 FROM tournament_players WHERE user_id = @userId AND galaxy = 2`;

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx */
export default function createTournamentRecordsService(ctx) {
  const { db } = ctx;
  const sql = {
    find: db.prepare('SELECT id FROM tournaments WHERE kind = @kind AND host_user_id IS @hostId AND started_at = @startedAt AND shape = @shape').pluck(),
    insert: db.prepare(`INSERT INTO tournaments (kind, host_user_id, title, pack_ids, difficulty, pace, players, lights, shape, stage, colors, started_at, finished_at)
      VALUES (@kind, @hostId, @title, @packIds, @difficulty, @pace, @players, @lights, @shape, @stage, @colors, @startedAt, @finishedAt)`),
    add: db.prepare(`INSERT INTO tournament_players (tournament_id, user_id, cup, mention, seal, star, duels, lights, paid, galaxy, galaxy_paid, finished_at)
      VALUES (@id, @userId, @cup, @mention, @seal, @star, @duels, @lights, @paid, @galaxy, @galaxyPaid, @finishedAt) ON CONFLICT (tournament_id, user_id) DO NOTHING`),
    get: db.prepare('SELECT * FROM tournament_players WHERE tournament_id = ? AND user_id = ?'),
    recent: db.prepare(`SELECT p.paid, p.galaxy_paid AS galaxy, p.finished_at AS at, t.kind FROM tournament_players p JOIN tournaments t ON t.id = p.tournament_id
      WHERE p.user_id = ? AND p.finished_at > ? AND (p.paid > 0 OR p.galaxy_paid > 0)`),
    cups: db.prepare(`SELECT won.cup, won.at, t.kind, t.title, t.shape, t.stage, t.colors FROM (${WON}) won JOIN tournaments t ON t.id = won.id ORDER BY won.at DESC, won.id DESC, won.g DESC`),
    stamps: db.prepare(`SELECT p.tournament_id AS id, p.cup, p.mention, p.seal, p.star, p.finished_at AS at, t.kind, t.title, t.shape, t.stage, t.colors, t.lights
      FROM tournament_players p JOIN tournaments t ON t.id = p.tournament_id
      WHERE p.user_id = @userId AND (p.finished_at, p.tournament_id) < (@at, @id) ORDER BY p.finished_at DESC, p.tournament_id DESC LIMIT @limit`),
    publicCups: db.prepare(`SELECT cup, at FROM (${WON}) ORDER BY at DESC, id DESC, g DESC LIMIT @limit`),
    past: db.prepare('SELECT shape, stage, colors, finished_at AS at FROM tournaments WHERE host_user_id = ? AND title = ? AND kind = \'class\' ORDER BY finished_at DESC, id DESC LIMIT ?'),
    shapes: db.prepare('SELECT shape FROM tournaments WHERE host_user_id = ? ORDER BY finished_at DESC, id DESC LIMIT ?').pluck(),
  };

  /** Una persona dirige un solo torneo a la vez: con cuándo empezó basta para saber que es el mismo, aunque se pida cobrar otra vez tras un reinicio. */
  function open({ kind, title, hostId, packs, difficulty, pace, lights, shape, stage, colors, startedAt, finishedAt }, players) {
    return ctx.tx(() => {
      const host = Number.isInteger(hostId) && ctx.services.users.getById(hostId) ? hostId : null;
      const known = sql.find.get({ kind, hostId: host, startedAt, shape });
      if (known) return { id: known, fresh: false };
      const id = Number(sql.insert.run({
        kind, hostId: host, title: kind === 'class' && host ? title ?? '' : '', packIds: JSON.stringify(packs), difficulty: String(difficulty), pace, players, lights, shape, stage,
        colors: JSON.stringify(colors), startedAt, finishedAt,
      }).lastInsertRowid);
      return { id, fresh: true };
    });
  }

  const add = (id, userId, { cup, mention, seal, star, duels, lights, paid, galaxy = 0, galaxyPaid = 0 }) => sql.add.run({
    id, userId, cup, mention: mentionKey(mention), seal: seal ? 1 : 0, star: Number.isInteger(star) ? star : -1, duels, lights, paid, galaxy, galaxyPaid, finishedAt: ctx.now(),
  }).changes > 0;

  function paidToday(userId, kind) {
    const today = gameDay(ctx.now()), mine = sql.recent.all(userId, ctx.now() - RECENT_MS).filter(({ at }) => gameDay(at) === today);
    return { finished: mine.filter(({ paid }) => paid > 0).length, cups: mine.filter((row) => row.paid === 2 && row.kind === kind).length, galaxy: mine.filter(({ galaxy }) => galaxy > 0).length };
  }

  /** La mención, ya en palabras: el nombre de un planeta de profe no lo puede averiguar el navegador de quien mira. */
  function mentionText(key) {
    const cut = key.indexOf(':'), id = cut < 0 ? key : key.slice(0, cut), arg = cut < 0 ? null : key.slice(cut + 1);
    if (Object.hasOwn(ABOUT_SOMEONE, id)) return ABOUT_SOMEONE[id];
    const text = MENTIONS.find((mention) => mention.id === id)?.text ?? null;
    if (id !== 'planeta') return text?.replace('{n}', arg ?? '') ?? null;
    const name = ctx.services.packs.get(arg)?.name ?? customName(arg);
    return name ? text.replace('{planeta}', name) : 'Luces en otro planeta';
  }
  function customName(packId) {
    try { return ctx.services.customPacks?.lookOf(packId)?.name ?? null; } catch { return null; }      // su profe ya lo ha borrado
  }

  const drawing = ({ shape, stage, colors }) => ({ shape, stage, colors: parseJson(colors, []) });
  const when = ({ kind, title, at }) => ({ title: title || TITLES_FALLBACK[kind], day: longDay(at, ctx.now()) });

  /** @param {string|null} [before] el `next` de la página anterior: solo trae más estampas. Las copas van todas en la primera */
  function showcase(userId, before = null) {
    const from = before === null ? [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER] : /^\d{1,15}-\d{1,15}$/.test(before) ? before.split('-').map(Number) : null;
    if (!from) throw errors.validation('Esa página de la vitrina no existe.', { field: 'before' });
    const rows = sql.stamps.all({ userId, at: from[0], id: from[1], limit: PAGE + 1 }), page = rows.slice(0, PAGE), last = page.at(-1);
    // Lo de los torneos de ajedrez (docs/TORNEO-AJEDREZ.md §8.4 y §12), entero en la primera página: en `chess`, la Copa y las medallas; y la Copa, además,
    // entre las demás copas y por fecha, con `cup: 'ajedrez'`, su clase y el mes. Una pestaña anterior no conoce esa copa y no la pinta.
    const chess = before === null ? ctx.services.chessTournamentRecords?.showcase(userId) ?? [] : [];
    const cups = before === null ? [...sql.cups.all({ userId }).map((row) => [row.at, { cup: row.cup, ...drawing(row), ...when(row) }]),
      ...chess.filter(({ place }) => place === 1).map(({ at, title, month }) => [Date.parse(at), { cup: CHESS_CUP, title, day: month }])].sort((a, b) => b[0] - a[0]).map(([, cup]) => cup) : [];
    return {
      cups, chess,
      stamps: page.map((row) => ({ ...drawing(row), lights: row.lights, mention: mentionText(row.mention), seal: row.seal === 1, star: row.star < 0 ? null : row.star, cup: row.cup, ...when(row) })),
      next: rows.length > PAGE ? `${last.at}-${last.id}` : null,
    };
  }

  /** Con la Copa de Ajedrez entre las demás (`cup: 'ajedrez'`), por fecha. Sus medallas no salen de aquí. */
  const publicCups = (userId) => [...sql.publicCups.all({ userId, limit: PUBLIC_CUPS }), ...(ctx.services.chessTournamentRecords?.publicCups(userId, PUBLIC_CUPS) ?? [])]
    .sort((a, b) => b.at - a.at).slice(0, PUBLIC_CUPS).map(({ cup, at }) => ({ cup, month: monthName(at) }));
  const past = (hostId, title) => sql.past.all(hostId, title, PAST_SKIES).map((row) => ({ ...drawing(row), day: longDay(row.at, ctx.now()) }));
  const lastShapes = (hostId, n = 4) => sql.shapes.all(hostId, n);

  ctx.services.tournamentRecords = { open, add, get: (id, userId) => sql.get.get(id, userId) ?? null, paidToday, showcase, publicCups, past, lastShapes };
}
