// Clásicos · AJEDREZ · TORNEO · LO QUE QUEDA Y LO QUE SE VE FUERA DE ÉL (docs/TORNEO-AJEDREZ.md §8.4, §9 y §12): las listas del menú del Ajedrez y de
// Mis clases, el detalle para el docente, la vitrina, cambiar o borrar uno cerrado y la limpieza. Lee las tres tablas de la migración 640.
//
// Se llama ctx.services.chessTournamentRecords: `chessTournaments` es el hub de los que están abiertos (realtime/tournament-chess.js), que es el nombre que
// miran los demás juegos (realtime/lib/shared-seats.js). Por eso se apunta sola y no devuelve nada (lib/context.js), como services/tournaments.js.
// El torneo EN MARCHA lo escribe tournament-chess-lib/store.js; aquí solo se escribe al pagar (`close`), al cambiarlo, al borrarlo y al limpiar.
//
// LEER LA BASE: una falta no tiene fila. Aquí se lee SIEMPRE con read(), que pasa las filas por fromBase(); y los puestos del cuadro no se calculan:
// se leen de la columna `cup`, que fijó el torneo con before(log, rounds). Nada de aquí vuelve a decidir quién entra.
//
// Para las pantallas (routes/chessTournaments.js):
//   mine(user)                     los suyos sin acabar: creados, apuntado o de una de sus clases → { tournaments: [Tarjeta] }
//   ofGroup(teacherId, groupId)    docente de esa clase → { running: [Tarjeta], finished: [Acabado], people }
//   detail(userId, id)             docente que lo creó → { tournament, rounds, table, people }
//   update(userId, id, body)       quien lo creó: days, perDay, lesson, minutes, title → { tournament }
//   remove(userId, id)             quien lo creó; abierto, 409
// Para la vitrina (services/tournaments.js): showcase(userId) · publicCups(userId, max)
// Para los premios (tournament-chess-lib/prizes.js): read(id) · podium(data) · realGames(data) · paidToday(userId, kind) · close(id, userId, row) · rowOf(id, userId)
//   placed(data)                   el podio que ya esté apuntado en chess_tournament_players (lo escribe el torneo al enseñarlo), o null
// Limpieza (una vez al día): tidy() → { moves, stale }
import { fromBase, hasCup, medals, orderOf, standing, winner } from '../../shared/clasicos/ajedrez/torneo.js';
import { CHESS_TOURNAMENT, CREATE, PLACES, SHORT_N, TIMINGS } from '../../shared/clasicos/ajedrez/torneo-online.js';
import { movesOf } from '../../shared/clasicos/ajedrez/partida.js';
import { PRIZES as TABLE_PRIZES } from '../../shared/clasicos/premios.js';
import { parseJson } from '../db/index.js';
import { gameDay, toIso } from '../lib/dates.js';
import { AppError, errors } from '../lib/errors.js';
import { containsProfanity } from '../lib/profanity.js';
import { v } from '../lib/validate.js';

/** Con este nombre va la Copa entre las de los demás torneos (`tournamentCups` del perfil): una pestaña anterior no lo conoce y no la pinta. */
export const PUBLIC_CUP = 'ajedrez';
/** Lo que dice la vitrina de un torneo sin clase ni título. */
export const SHOWCASE_FALLBACK = Object.freeze({ class: 'En clase', friends: 'Con amigos' });
const UNFINISHED = ['waiting', 'playing'];
const DAY_MS = 86_400_000, MINUTE = 60_000, RECENT_MS = 30 * 3_600_000;      // más de un día natural, también en los cambios de hora
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const LISTED = 30;                    // acabados que se enseñan de una clase

/** «enero»; de otro año, «enero de 2026». */
export function monthText(at, now) {
  const [year, month] = gameDay(at).split('-').map(Number);
  return `${MONTHS[month - 1]}${year === Number(gameDay(now).slice(0, 4)) ? '' : ` de ${year}`}`;
}
/** Una fila de chess_tournament_games, como la quieren las reglas (la misma cuenta que tests/unit/torneo-ajedrez-migracion.test.js). */
export const lineOf = (row) => (row.state === 'rest' ? { round: row.round, rest: row.white_id }
  : { round: row.round, white: row.white_id, black: row.black_id, won: row.state === 'done' ? row.result : null, ...(row.cup && { cup: row.cup }) });
const isId = (x) => Number.isInteger(x) && x > 0;
const pairOf = (x) => (Array.isArray(x) && x.length === 2 && x.every(isId) && x[0] !== x[1] ? [x[0], x[1]] : null);
/** La columna `cup`, sin fiarse de lo escrito: { semis: [[a, b], [c, d]] | null, final: [a, b] | null, minutes, missed: [ids] }, o null si aún no hay cuadro. */
function cupColumn(text) {
  const doc = parseJson(text, null);
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
  const semis = Array.isArray(doc.semis) && doc.semis.length === 2 && doc.semis.every(pairOf) ? doc.semis.map(pairOf) : null;
  return { semis, final: pairOf(doc.final), minutes: [5, 7, 10].includes(doc.minutes) ? doc.minutes : null, missed: Array.isArray(doc.missed) ? doc.missed.filter(isId) : [] };
}
const same = (row, [a, b]) => (row.white_id === a && row.black_id === b) || (row.white_id === b && row.black_id === a);

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, log: any, registry: any, services: any }} ctx */
export default function createChessTournamentRecordsService(ctx) {
  const { db } = ctx;
  const sql = {
    one: db.prepare('SELECT t.*, g.name AS group_name FROM chess_tournaments t LEFT JOIN class_groups g ON g.id = t.group_id WHERE t.id = ?'),
    players: db.prepare('SELECT user_id AS id, luck, gone, place, paid, finished_at AS finishedAt FROM chess_tournament_players WHERE tournament_id = ? ORDER BY user_id'),
    games: db.prepare('SELECT * FROM chess_tournament_games WHERE tournament_id = ? ORDER BY round, n'),
    player: db.prepare('SELECT place, paid, finished_at AS finishedAt FROM chess_tournament_players WHERE tournament_id = ? AND user_id = ?'),
    mine: db.prepare(`SELECT t.id FROM chess_tournaments t WHERE t.state IN ('waiting', 'playing') AND (t.host_user_id = @userId
        OR EXISTS (SELECT 1 FROM chess_tournament_players p WHERE p.tournament_id = t.id AND p.user_id = @userId)
        OR (t.kind = 'class' AND t.group_id IN (SELECT group_id FROM class_group_members WHERE user_id = @userId)))
      ORDER BY (t.live IS NOT NULL) DESC, t.updated_at DESC, t.id DESC LIMIT 12`).pluck(),
    ofGroup: db.prepare(`SELECT id FROM chess_tournaments WHERE group_id = @groupId AND host_user_id = @teacherId AND state IN ('waiting', 'playing') ORDER BY updated_at DESC, id DESC`).pluck(),
    doneOfGroup: db.prepare(`SELECT id FROM chess_tournaments WHERE group_id = @groupId AND host_user_id = @teacherId AND state IN ('done', 'stopped')
      ORDER BY COALESCE(finished_at, updated_at) DESC, id DESC LIMIT ${LISTED}`).pluck(),
    people: db.prepare('SELECT COUNT(*) FROM chess_tournament_players WHERE tournament_id = ?').pluck(),
    aliases: db.prepare('SELECT user_id AS id, alias FROM class_group_members WHERE group_id = ?'),
    update: db.prepare('UPDATE chess_tournaments SET days = @days, per_day = @perDay, lesson = @lesson, minutes = @minutes, title = @title, updated_at = @now WHERE id = @id'),
    remove: db.prepare('DELETE FROM chess_tournaments WHERE id = ?'),
    placed: db.prepare('SELECT 1 FROM chess_tournament_players WHERE tournament_id = ? AND place IS NOT NULL LIMIT 1'),
    unfinishedOfGroup: db.prepare("SELECT id FROM chess_tournaments WHERE group_id = ? AND state IN ('waiting', 'playing')"),
    stop: db.prepare("UPDATE chess_tournaments SET state = 'stopped', live = NULL, finished_at = @now, updated_at = @now WHERE id = @id"),
    // uno acabado no se borra: se suelta de su docente y de su clase, y se queda lo que hay en las vitrinas
    detach: db.prepare("UPDATE chess_tournaments SET host_user_id = NULL, group_id = NULL, title = '', updated_at = ? WHERE id = ?"),
    dropGames: db.prepare('DELETE FROM chess_tournament_games WHERE tournament_id = ?'),
    // la marca de «ya ha cobrado» es `paid`, no `finished_at`: el torneo puede haber apuntado ya el puesto y la hora al enseñar el podio
    close: db.prepare('UPDATE chess_tournament_players SET place = @place, paid = @paid, finished_at = COALESCE(finished_at, @at) WHERE tournament_id = @id AND user_id = @userId AND paid = 0'),
    recent: db.prepare(`SELECT p.paid, p.finished_at AS at, t.kind FROM chess_tournament_players p JOIN chess_tournaments t ON t.id = p.tournament_id
      WHERE p.user_id = ? AND p.finished_at > ? AND p.paid > 0`),
    showcase: db.prepare(`SELECT p.place, p.finished_at AS at, t.kind, t.title, g.name AS groupName FROM chess_tournament_players p JOIN chess_tournaments t ON t.id = p.tournament_id
      LEFT JOIN class_groups g ON g.id = t.group_id WHERE p.user_id = ? AND p.place IN (1, 2, 3) AND p.finished_at IS NOT NULL ORDER BY p.finished_at DESC, p.tournament_id DESC LIMIT 60`),
    publicCups: db.prepare(`SELECT finished_at AS at FROM chess_tournament_players WHERE user_id = ? AND place = ${PLACES.gold} AND finished_at IS NOT NULL ORDER BY finished_at DESC, tournament_id DESC LIMIT ?`),
    oldMoves: db.prepare(`UPDATE chess_tournament_games SET moves = '', extra = '' WHERE moves <> '' AND tournament_id IN
      (SELECT id FROM chess_tournaments WHERE state IN ('done', 'stopped') AND COALESCE(finished_at, updated_at) < ?)`),
    stale: db.prepare("UPDATE chess_tournaments SET state = 'stopped', updated_at = @now WHERE state IN ('waiting', 'playing') AND live IS NULL AND updated_at < @before"),
  };

  // ───────── leer uno ─────────

  /**
   * Todo lo de un torneo, ya con las faltas rehechas. null si no existe.
   * `closed`: rondas cerradas (la de ahora cuenta si ya no se juega ninguna mesa) · `log`: las líneas de las reglas, con una `off` por falta · `ids`: quienes están apuntados
   */
  function read(id) {
    const tour = sql.one.get(id);
    if (!tour) return null;
    const players = sql.players.all(id), rows = sql.games.all(id), ids = players.map((p) => p.id);
    const closed = Math.max(0, tour.round - (rows.some((row) => row.round === tour.round && row.state === 'playing') ? 1 : 0));
    return { tour, players, rows, ids, closed, log: fromBase(ids, rows.map(lineOf), closed), cup: cupColumn(tour.cup), luck: new Map(players.map((p) => [p.id, p.luck])) };
  }
  const tableOf = ({ ids, log, closed }) => standing(ids, log, closed);
  /** ¿Hay semifinales? Se sabe desde la ronda 1, por cuánta gente jugó o descansó en ella (§4.2). Antes, null. */
  function semisOf({ tour, rows, cup }) {
    if (cup) return cup.semis !== null;
    if (tour.rounds === null) return null;
    return hasCup(new Set(rows.filter((row) => row.round === 1).flatMap((row) => [row.white_id, row.black_id]).filter(isId)).size);
  }

  /** Una partida del cuadro, como en `ct_state` (§8.2): las personas van por colores, o por número de cuenta si aún no se ha sentado nadie; nunca por orden de llegada. */
  function cupGame({ rows }, pair, kind) {
    if (!pair) return { n: null, ids: [null, null], state: 'wait', leg: 1, first: null, won: null };
    const main = rows.filter((row) => row.cup === kind && same(row, pair)).at(-1) ?? null;
    if (!main) return { n: null, ids: [...pair].sort((a, b) => a - b), state: 'wait', leg: 1, first: null, won: null };
    const short = rows.find((row) => row.cup === 'short' && row.round === main.round && row.n === SHORT_N + main.n) ?? null, game = { n: main.n, ids: [main.white_id, main.black_id] };
    if (main.state !== 'done') return { ...game, state: main.state === 'saved' ? 'saved' : 'playing', leg: 1, first: null, won: null };
    if (main.result !== 'draw') return { ...game, state: 'done', leg: 1, first: null, won: main.result === 'w' ? main.white_id : main.black_id };
    if (!short) return { ...game, state: 'tie', leg: 1, first: pair[0], won: null };
    if (short.state !== 'done') return { ...game, state: short.state === 'saved' ? 'saved' : 'playing', leg: 2, first: pair[0], won: null };
    return { ...game, state: 'done', leg: 2, first: null, won: winner({ first: pair[0], white: main.white_id, black: main.black_id }, ['draw', short.result]).id };
  }
  /** El cuadro para pintarlo con cuadroDe() de las piezas. `final.won` no va hasta que el torneo ha acabado: nadie se entera aquí antes que en la pizarra. */
  function bracket(data) {
    const { tour, cup } = data;
    if (!cup) return null;
    const semis = cup.semis?.map((pair) => cupGame(data, pair, 'semi')) ?? null, final = cupGame(data, cup.final, 'final');
    // cada hueco de la final, para quien viene de esa semifinal; si entró otra persona en su lugar, donde quede sitio
    if (semis) {
      const from = semis.map(({ ids, won }) => (cup.final ? cup.final.find((id) => ids.includes(id)) ?? null : won));
      const loose = (cup.final ?? []).filter((id) => !from.includes(id));
      if (final.state === 'wait') final.ids = from.map((id) => id ?? loose.shift() ?? null);
    }
    if (tour.state !== 'done') final.won = null;
    return { semis, final, minutes: cup.minutes ?? tour.minutes, why: null };
  }
  /**
   * Copa, plata y bronce, sacados de la base: la final (y su cortita) dicen quién gana; lo demás, medals() de las reglas. Sin final acabada no hay nadie.
   * @returns {{ champion: number|null, silver: number|null, bronze: number[] }}
   */
  function podium(data) {
    const { cup, ids, players, luck } = data, none = { champion: null, silver: null, bronze: [] };
    if (!cup?.final) return none;
    const final = cupGame(data, cup.final, 'final');
    if (final.state !== 'done' || !isId(final.won)) return none;
    const [first, second] = cup.final, played = (cup.semis ?? []).map(([won, lost]) => ({ won, lost }));
    const here = ids.filter((id) => !players.find((p) => p.id === id).gone), line = played.length ? [] : orderOf(here, tableOf(data), data.log, luck);
    const { gold, silver, bronze } = medals(final.won, { first, second }, played, line, cup.missed);
    return { champion: gold, silver, bronze: bronze.filter((id) => ids.includes(id)) };
  }
  /**
   * El podio ya apuntado en las filas de la gente: manda sobre el que se saque de las partidas (una partida del cuadro puede haberse decidido sin jugarla, §6.3).
   * Solo vale si está quien gana: sin esa fila puede ser un pago que se cortó a medias, y entonces se vuelve a sacar de las partidas.
   */
  function placed({ players }) {
    const at = (n) => players.filter((p) => p.place === n).map((p) => p.id);
    return at(PLACES.gold).length === 1 ? { champion: at(PLACES.gold)[0], silver: at(PLACES.silver)[0] ?? null, bronze: at(PLACES.bronze) } : null;
  }
  /**
   * Cuántas partidas DE VERDAD ha jugado cada cual (§12): acabadas, sin contar las cortitas, con 4 jugadas propias y 2 minutos, que es lo de siempre
   * (PRIZES.real de las mesas). El tiempo solo se mira si la fila dice cuándo empezó y cuándo acabó. @returns {Map<number, number>}
   */
  function realGames({ rows, ids }) {
    const out = new Map(ids.map((id) => [id, 0])), { acts, minutes } = TABLE_PRIZES.real;
    for (const row of rows) {
      if (row.state !== 'done' || row.cup === 'short') continue;
      if (Number.isInteger(row.started_at) && Number.isInteger(row.ended_at) && row.ended_at - row.started_at < minutes * MINUTE) continue;
      const plies = movesOf(row.moves ?? '').length;
      for (const [id, own] of [[row.white_id, Math.ceil(plies / 2)], [row.black_id, Math.floor(plies / 2)]]) if (out.has(id) && own >= acts) out.set(id, out.get(id) + 1);
    }
    return out;
  }

  // ───────── lo que ve cada cual ─────────

  const publicOf = (id) => { const user = ctx.services.users.getById(id); return user ? { id, username: user.username, equipped: { avatar: user.equipped.avatar, frame: user.equipped.frame, title: user.equipped.title, guide: user.equipped.guide } } : null; };
  /** La gente de un torneo, como en `ct_state`. `names`: además, el nombre que le ha puesto su docente (solo para él). */
  function peopleOf(ids, groupId = null, names = false) {
    const alias = names && groupId !== null ? new Map(sql.aliases.all(groupId).map((row) => [row.id, row.alias])) : null;
    return [...new Set(ids)].map(publicOf).filter(Boolean).map((person) => (alias ? { ...person, name: alias.get(person.id) || person.username } : person));
  }
  const liveOf = (tour) => { const live = parseJson(tour.live, null); return live && typeof live === 'object' ? live : null; };
  const stageOf = (data) => { const { tour, rows } = data, now = rows.filter((row) => row.round === tour.round); return now.some((row) => row.cup === 'final') ? 'final' : now.some((row) => row.cup === 'semi') ? 'semis' : 'rounds'; };

  /**
   * Los días que ya se han jugado, con la forma de `tour.days` (§8.2): qué día fue, y qué se empezó ese día. Lo que queda por jugar no está escrito en ningún
   * sitio: lo cuenta quien lo pinta, con `days`, `perDay`, `round` y `rounds`. Una ronda de más (se esperaba a alguien del cuadro) va con las rondas.
   */
  function playedDays({ rows }) {
    const days = new Map();
    for (const row of rows) {
      if (!Number.isInteger(row.started_at) || row.cup === 'short') continue;
      const day = gameDay(row.started_at), one = days.get(day) ?? { day, rounds: [], semis: false, final: false };
      if (row.cup === 'semi') one.semis = true; else if (row.cup === 'final') one.final = true; else if (!one.rounds.includes(row.round)) one.rounds.push(row.round);
      days.set(day, one);
    }
    // mientras se juega el cuadro, las demás mesas van en la misma ronda: esa no es «la ronda 4»
    return [...days.values()].sort((a, b) => a.day.localeCompare(b.day)).map((one) => ({ ...one, rounds: one.rounds.filter((round) => !rows.some((row) => row.round === round && (row.cup === 'semi' || row.cup === 'final'))).sort((a, b) => a - b) }));
  }

  /**
   * Tarjeta de un torneo sin acabar. Nada de nadie más: de quien pregunta, sus puntos (`you`); el cuadro, como lo ve toda la clase.
   * @returns {object} { id, kind, mode, title, group, hostId, mine, joined, state, open, code, days, perDay, lesson, minutes, help, round, rounds, semis, stage, people, saved, played, cup, createdAt, updatedAt, you }
   */
  function card(data, userId) {
    const { tour, players, rows, ids } = data, live = liveOf(tour), me = players.find((p) => p.id === userId) ?? null, mineToo = tour.host_user_id === userId;
    const seen = me ? tableOf(data).get(userId) : null, made = data.cup !== null;
    return {
      id: tour.id, kind: tour.kind, mode: tour.mode, title: tour.title, group: tour.group_id === null ? null : { id: tour.group_id, name: tour.group_name ?? '' }, hostId: tour.host_user_id,
      mine: mineToo, joined: me !== null, state: tour.state, open: live !== null, code: live !== null && (mineToo || me) && typeof live.code === 'string' ? live.code : null,
      days: [...tour.days].map(Number).filter((d) => CREATE.days.includes(d)), perDay: tour.per_day, lesson: tour.lesson, minutes: tour.minutes, help: tour.help === 1,
      round: tour.round, rounds: tour.rounds, semis: semisOf(data), stage: stageOf(data), people: ids.length, saved: rows.filter((row) => row.state === 'saved').length,
      played: playedDays(data), cup: bracket(data), createdAt: toIso(tour.created_at), updatedAt: toIso(tour.updated_at),
      // desde que hay cuadro no se dicen los puntos, sino las partidas ganadas (§6.5)
      you: me ? { ...(made ? {} : { half: seen.half }), wins: seen.wins, games: seen.games, gone: me.gone === 1 } : null,
    };
  }
  /** La gente que hace falta para pintar esas tarjetas: la del cuadro, nada más. */
  const cupPeople = (cards) => cards.flatMap(({ cup }) => (cup ? [...(cup.semis ?? []).flatMap((g) => g.ids), ...cup.final.ids] : [])).filter(isId);

  /** GET /api/chess-tournaments/mine */
  function mine(user) {
    const tournaments = sql.mine.all({ userId: user.id }).map((id) => card(read(id), user.id));
    return { tournaments, people: peopleOf(cupPeople(tournaments)) };
  }
  /** Uno acabado, para la lista de la clase: quién ganó y las medallas. */
  function finishedOf(data) {
    const { tour, players, ids } = data, at = (n) => players.filter((p) => p.place === n).map((p) => p.id);
    return {
      id: tour.id, title: tour.title, mode: tour.mode, state: tour.state, people: ids.length, rounds: tour.rounds, finishedAt: toIso(tour.finished_at ?? tour.updated_at),
      champion: at(PLACES.gold)[0] ?? null, medals: { silver: at(PLACES.silver)[0] ?? null, bronze: at(PLACES.bronze) }, cup: bracket(data),
    };
  }
  /** GET /api/chess-tournaments/group/:id */
  function ofGroup(teacherId, groupId) {
    ctx.services.groups.requireOwned(teacherId, groupId);
    const running = sql.ofGroup.all({ groupId, teacherId }).map((id) => card(read(id), teacherId)), finished = sql.doneOfGroup.all({ groupId, teacherId }).map((id) => finishedOf(read(id)));
    const ids = [...cupPeople(running), ...cupPeople(finished), ...finished.flatMap(({ champion, medals: m }) => [champion, m.silver, ...m.bronze])].filter(isId);
    return { running, finished, people: peopleOf(ids, groupId, true) };
  }
  /** Solo quien lo creó. Para lo demás, no existe. */
  function requireHosted(userId, id) {
    const data = Number.isInteger(id) ? read(id) : null;
    if (!data || data.tour.host_user_id !== userId) throw errors.notFound('Ese torneo no existe.');
    return data;
  }
  /**
   * GET /api/chess-tournaments/:id — rondas, resultados y puntos. Solo el docente que lo montó, y solo si es de clase (§9.2): entre amigos, quien lo
   * crea es una persona más y no ve los puntos de nadie.
   */
  function detail(userId, id) {
    const data = requireHosted(userId, id), { tour, rows, ids, players, log, closed, luck } = data;
    if (tour.kind !== 'class' || !ctx.services.users.getById(userId)?.isTeacher) throw errors.notFound('Ese torneo no existe.');
    const table = tableOf(data), order = orderOf(ids, table, log, luck), numbers = [...new Set(rows.map((row) => row.round))].sort((a, b) => a - b);
    const rounds = numbers.map((round) => {
      const mine = rows.filter((row) => row.round === round), seated = new Set(mine.flatMap((row) => [row.white_id, row.black_id]));
      return {
        round, stage: mine.some((row) => row.cup === 'final') ? 'final' : mine.some((row) => row.cup === 'semi') ? 'semis' : 'rounds',
        games: mine.filter((row) => row.state !== 'rest').map((row) => ({ n: row.n, cup: row.cup, white: row.white_id, black: row.black_id, state: row.state, won: row.state === 'done' ? row.result : null, reason: row.reason, plies: movesOf(row.moves ?? '').length,
          startedAt: toIso(row.started_at), endedAt: toIso(row.ended_at) })),
        rest: mine.find((row) => row.state === 'rest')?.white_id ?? null, off: round <= closed ? ids.filter((who) => !seated.has(who)) : [],
      };
    });
    return {
      tournament: tour.state === 'done' || tour.state === 'stopped' ? { ...card(data, userId), finishedAt: toIso(tour.finished_at ?? tour.updated_at) } : card(data, userId), rounds,
      table: order.map((who) => { const one = table.get(who), row = players.find((p) => p.id === who); return { id: who, half: one.half, wins: one.wins, games: one.games, here: one.here, gone: row.gone === 1, place: row.place }; }),
      people: peopleOf([...ids, ...rows.flatMap((row) => [row.white_id, row.black_id]).filter(isId)], tour.group_id, true),
    };
  }

  // ───────── cambiarlo y borrarlo ─────────

  /** Lo que se puede cambiar (§8.4), con las mismas listas que al crearlo. Lo que no venga se queda como está. */
  function parsePatch(body, tour) {
    if (body === null || typeof body !== 'object' || Array.isArray(body)) throw errors.validation('Ese cambio no vale.');
    const KEYS = ['days', 'perDay', 'lesson', 'minutes', 'title'], other = Object.keys(body).find((key) => !KEYS.includes(key)), days = tour.mode === 'days';
    if (other !== undefined) throw errors.validation('Eso no se puede cambiar.', { field: other.slice(0, 30) });
    const next = { days: tour.days, perDay: tour.per_day, lesson: tour.lesson, minutes: tour.minutes, title: tour.title };
    if (body.days !== undefined) {
      if (!days || !Array.isArray(body.days) || body.days.length > 7 || !body.days.every((d) => CREATE.days.includes(d)) || new Set(body.days).size !== body.days.length) throw errors.validation('Elige qué días jugáis.', { field: 'days' });
      next.days = [...body.days].sort((a, b) => a - b).join('');
    }
    if (body.perDay !== undefined) { if (!days || !CREATE.perDay.includes(body.perDay)) throw errors.validation('Elige una ronda al día o dos.', { field: 'perDay' }); next.perDay = body.perDay; }
    if (body.lesson !== undefined) {
      const { min, max, step } = CREATE.lesson;
      if (!days || tour.kind !== 'class' || !Number.isInteger(body.lesson) || body.lesson < min || body.lesson > max || body.lesson % step) throw errors.validation(`Tu clase dura entre ${min} y ${max} minutos.`, { field: 'lesson' });
      next.lesson = body.lesson;
    }
    if (body.minutes !== undefined) { if (!CREATE.minutes.includes(body.minutes)) throw errors.validation('Elige 5, 7 o 10 minutos por persona.', { field: 'minutes' }); next.minutes = body.minutes; }
    if (body.title !== undefined) {
      if (tour.kind !== 'class') throw errors.validation('Solo los torneos de clase llevan título.', { field: 'title' });
      next.title = v.string(body.title, 'título', { field: 'title', max: CREATE.titleMax }).trim();
      if ([...next.title].length > CREATE.titleMax) throw errors.validation(`El título tiene ${CREATE.titleMax} letras como mucho.`, { field: 'title' });
      if (containsProfanity(next.title)) throw errors.validation('Ese título no vale. Prueba con otro.', { field: 'title' });
    }
    return next;
  }
  const hub = () => ctx.services[CHESS_TOURNAMENT.hub];
  /** PATCH /api/chess-tournaments/:id. Los minutos valen desde la ronda siguiente: si está abierto, se avisa al torneo (`refresh`), que es quien los lee. */
  function update(userId, id, body) {
    const { tour } = requireHosted(userId, id);
    if (!UNFINISHED.includes(tour.state)) throw errors.conflict('Ese torneo ya ha terminado.');
    sql.update.run({ id, ...parsePatch(body, tour), now: ctx.now() });
    try { hub()?.refresh?.(id); } catch (err) { ctx.log.error(`torneo de ajedrez ${id}: no se ha podido avisar del cambio:`, err); }
    return { tournament: card(read(id), userId) };
  }
  /**
   * DELETE /api/chess-tournaments/:id. Abierto, 409. Uno ACABADO no se borra de verdad: deja de ser de su docente y de su clase y pierde sus partidas,
   * pero las Copas y las medallas siguen en las vitrinas («Una copa ganada se queda aquí para siempre»).
   */
  function remove(userId, id) {
    const { tour } = requireHosted(userId, id);
    if (tour.live !== null) throw new AppError('conflict', 'Ese torneo está abierto. Acaba por hoy y bórralo después.', 409, { reason: 'open' });
    ctx.tx(() => {
      if (tour.state === 'done' || sql.placed.get(id)) { sql.dropGames.run(id); sql.detach.run(ctx.now(), id); } else sql.remove.run(id);      // con algún puesto apuntado hay Copa o medallas en alguna vitrina: no se borra
    });
    return { removed: true };
  }

  /**
   * Se va a borrar una clase: sus torneos sin acabar se terminan (sin Copa; quien jugó cobra lo suyo). Sin clase, un torneo de clase pasaría a ser «con
   * código» y entraría cualquiera que lo tuviera, viendo los nombres de la clase.
   */
  function groupRemoved(groupId) {
    for (const { id } of sql.unfinishedOfGroup.all(groupId)) {
      try {
        const open = hub()?.byId?.get(id);
        if (open) { hub().flow.stop(open, 'stopped'); continue; }
        sql.stop.run({ id, now: ctx.now() });
        hub()?.prizes?.pay(id, { champion: null, silver: null, bronze: [] });
      } catch (err) { ctx.log.error(`torneo de ajedrez ${id}: no se ha podido terminar al borrar su clase:`, err); }
    }
  }

  // ───────── la vitrina ─────────

  /** Su Copa y sus medallas, lo último primero: { place: 1|2|3, at, month, title }. `title`: su clase (o el título, o «Con amigos»). Solo para su dueño. */
  const showcase = (userId) => sql.showcase.all(userId).map(({ place, at, kind, title, groupName }) => ({ place, at: toIso(at), month: monthText(at, ctx.now()), title: groupName || title || SHOWCASE_FALLBACK[kind] }));
  /** Para cualquiera: solo que tiene la Copa, y cuándo (services/tournaments.js lo deja en el mes). Las medallas no salen de aquí. */
  const publicCups = (userId, max = 12) => sql.publicCups.all(userId, max).map(({ at }) => ({ cup: PUBLIC_CUP, at }));

  // ───────── para los premios ─────────

  function paidToday(userId, kind) {
    const today = gameDay(ctx.now()), mineToday = sql.recent.all(userId, ctx.now() - RECENT_MS).filter(({ at }) => gameDay(at) === today);
    return { finished: mineToday.length, cups: mineToday.filter((row) => row.paid === 2 && row.kind === kind).length };
  }
  /**
   * Cierra el torneo para una persona: su puesto y lo que cobra. false si ya había cobrado: no se cobra dos veces. Quien no cobró nada (`paid` 0) se puede
   * volver a mirar las veces que haga falta: solo se da algo al pasar de 0 a cobrado, y eso pasa una vez.
   */
  const close = (id, userId, { place = null, paid = 0 }) => sql.close.run({ id, userId, place, paid, at: ctx.now() }).changes > 0;
  const rowOf = (id, userId) => sql.player.get(id, userId) ?? null;

  // ───────── limpieza ─────────

  /** Las jugadas se borran a los 60 días de acabar; un torneo cerrado y sin tocar en 120 días pasa a `stopped` (§9.1). */
  function tidy() {
    const now = ctx.now();
    return ctx.tx(() => ({ moves: sql.oldMoves.run(now - TIMINGS.movesDays * DAY_MS).changes, stale: sql.stale.run({ now, before: now - TIMINGS.staleDays * DAY_MS }).changes }));
  }
  function init() {
    const run = () => { try { const { moves, stale } = tidy(); if (moves || stale) ctx.log.info(`torneos de ajedrez: ${moves} partidas sin jugadas y ${stale} torneos parados`); } catch (err) { ctx.log.error('torneos de ajedrez: fallo en la limpieza:', err); } };
    run();
    const timer = setInterval(run, DAY_MS);
    timer.unref();
    ctx.registry.onClose(() => clearInterval(timer));
  }

  ctx.services.chessTournamentRecords = { read, podium, placed, realGames, bracket, mine, ofGroup, detail, update, remove, groupRemoved, showcase, publicCups, paidToday, close, rowOf, tidy, init };
}
