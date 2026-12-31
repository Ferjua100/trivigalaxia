// Torneo de ajedrez · LA BASE del torneo en marcha (docs/TORNEO-AJEDREZ.md §9.1). Lo acabado lo lee services/chessTournaments.js (parte C).
//
// Una línea por partida (o por descanso) y ronda; LOS PUNTOS NO SE GUARDAN, se cuentan. Una falta no tiene línea: quien lea tiene que pasar las líneas por
// fromBase() de shared/clasicos/ajedrez/torneo.js (lo hace views.js). Aquí una línea es:
//   { round, n, cup: ''|'semi'|'final'|'short', white, black, state: 'playing'|'saved'|'done', won: 'w'|'b'|'draw'|null, reason, moves, bank: [ms, ms]|null,
//     gameId, extra: { acts, playedMs, asked }|null, startedAt, endedAt }           una partida
//   { round, rest: id }                                                               quien descansa (en la base: n 0, state 'rest', white_id)
import { GAME_STATES } from '../../../shared/clasicos/ajedrez/torneo-online.js';
import { parseJson } from '../../db/index.js';

const [, SAVED, , REST] = GAME_STATES;

export function createStore(hub) {
  const { ctx } = hub, { db } = ctx;
  const sql = {
    insert: db.prepare(`INSERT INTO chess_tournaments (kind, host_user_id, group_id, title, mode, days, per_day, rounds, lesson, minutes, help, state, round, created_at, updated_at)
      VALUES (@kind, @hostUserId, @groupId, @title, @mode, @days, @perDay, @rounds, @lesson, @minutes, @help, 'waiting', 0, @now, @now)`),
    get: db.prepare('SELECT * FROM chess_tournaments WHERE id = ?'),
    live: db.prepare('SELECT id FROM chess_tournaments WHERE live IS NOT NULL ORDER BY id'),
    // ni el título ni los minutos ni los días: eso lo cambia quien lo creó por REST (services/chessTournaments.js), y el torneo abierto lo relee con hub.refresh()
    save: db.prepare('UPDATE chess_tournaments SET rounds = @rounds, state = @state, round = @round, live = @live, cup = @cup, updated_at = @now, finished_at = @finishedAt WHERE id = @id'),
    clearTitle: db.prepare("UPDATE chess_tournaments SET title = '' WHERE id = ?"),
    players: db.prepare('SELECT user_id AS id, luck, gone, place, paid FROM chess_tournament_players WHERE tournament_id = ? ORDER BY user_id'),
    addPlayer: db.prepare('INSERT OR IGNORE INTO chess_tournament_players (tournament_id, user_id, luck) VALUES (?, ?, ?)'),
    gone: db.prepare('UPDATE chess_tournament_players SET gone = ? WHERE tournament_id = ? AND user_id = ?'),
    games: db.prepare('SELECT * FROM chess_tournament_games WHERE tournament_id = ? ORDER BY round, n'),
    putGame: db.prepare(`INSERT INTO chess_tournament_games (tournament_id, round, n, cup, white_id, black_id, state, result, reason, moves, bank_w, bank_b, game_id, extra, started_at, ended_at)
      VALUES (@id, @round, @n, @cup, @white, @black, @state, @won, @reason, @moves, @bankW, @bankB, @gameId, @extra, @startedAt, @endedAt)
      ON CONFLICT (tournament_id, round, n) DO UPDATE SET cup = excluded.cup, white_id = excluded.white_id, black_id = excluded.black_id, state = excluded.state, result = excluded.result, reason = excluded.reason,
        moves = excluded.moves, bank_w = excluded.bank_w, bank_b = excluded.bank_b, game_id = excluded.game_id, extra = excluded.extra, started_at = excluded.started_at, ended_at = excluded.ended_at`),
    dropGame: db.prepare('DELETE FROM chess_tournament_games WHERE tournament_id = ? AND round = ? AND n = ?'),
    unfinishedOfHost: db.prepare("SELECT COUNT(*) AS n FROM chess_tournaments WHERE host_user_id = ? AND state IN ('waiting', 'playing')"),
    unfinishedOfGroup: db.prepare("SELECT COUNT(*) AS n FROM chess_tournaments WHERE group_id = ? AND state IN ('waiting', 'playing')"),
    isPlayer: db.prepare('SELECT 1 FROM chess_tournament_players WHERE tournament_id = ? AND user_id = ?'),
    inGroup: db.prepare('SELECT 1 FROM class_group_members WHERE group_id = ? AND user_id = ?'),
    groupIds: db.prepare('SELECT user_id AS id FROM class_group_members WHERE group_id = ?'),
    ownsGroup: db.prepare('SELECT 1 FROM class_groups WHERE id = ? AND teacher_id = ?'),
  };
  const lineOf = (row) => (row.state === REST ? { round: row.round, rest: row.white_id } : {
    round: row.round, n: row.n, cup: row.cup, white: row.white_id, black: row.black_id, state: row.state, won: row.result ?? null, reason: row.reason ?? null, moves: row.moves,
    bank: row.bank_w === null ? null : [row.bank_w, row.bank_b], gameId: row.game_id ?? null, extra: row.extra ? parseJson(row.extra, null) : null, startedAt: row.started_at ?? null, endedAt: row.ended_at ?? null,
  });

  return {
    /** Un torneo nuevo, cerrado. @returns {number} su id */
    create: (def) => Number(sql.insert.run({ ...def, help: def.help ? 1 : 0, now: ctx.now() }).lastInsertRowid),
    /** Tal como está en la base, o null. `lines`, sin las faltas. */
    load(id) {
      const row = sql.get.get(id);
      if (!row) return null;
      return { row, live: parseJson(row.live, null), cup: parseJson(row.cup, null), players: sql.players.all(id), lines: sql.games.all(id).map(lineOf) };
    },
    clearTitle: (id) => { sql.clearTitle.run(id); },
    liveIds: () => sql.live.all().map((row) => row.id),
    /** Lo del torneo: por dónde va, si está abierto (`live`) y su cuadro. */
    save(tour, { live, cup, state = tour.state, finishedAt = null }) {
      sql.save.run({ id: tour.id, rounds: tour.rounds ?? tour.want ?? null, state, round: tour.round, live: live ? JSON.stringify(live) : null, cup: cup ? JSON.stringify(cup) : null, now: ctx.now(), finishedAt });
    },
    addPlayer: (id, userId, luck) => { sql.addPlayer.run(id, userId, luck); },
    setGone: (id, userId, gone) => { sql.gone.run(gone ? 1 : 0, id, userId); },
    isPlayer: (id, userId) => Boolean(sql.isPlayer.get(id, userId)),
    putGame(id, line) {
      if (line.rest !== undefined) { sql.putGame.run({ id, round: line.round, n: 0, cup: '', white: line.rest, black: null, state: REST, won: null, reason: null, moves: '', bankW: null, bankB: null, gameId: null, extra: '', startedAt: null, endedAt: null }); return; }
      sql.putGame.run({ id, round: line.round, n: line.n, cup: line.cup ?? '', white: line.white, black: line.black, state: line.state, won: line.won ?? null, reason: line.reason ?? null, moves: line.moves ?? '', bankW: line.bank?.[0] ?? null, bankB: line.bank?.[1] ?? null,
        gameId: line.gameId ?? null, extra: line.extra && line.state !== 'done' ? JSON.stringify(line.extra) : '', startedAt: line.startedAt ?? null, endedAt: line.endedAt ?? null });
    },
    dropGame: (id, round, n) => { sql.dropGame.run(id, round, n); },
    inGroup: (groupId, userId) => Boolean(sql.inGroup.get(groupId, userId)),
    groupIds: (groupId) => sql.groupIds.all(groupId).map((row) => row.id),
    ownsGroup: (groupId, userId) => Boolean(sql.ownsGroup.get(groupId, userId)),
    unfinishedOfHost: (userId) => sql.unfinishedOfHost.get(userId).n,
    unfinishedOfGroup: (groupId) => sql.unfinishedOfGroup.get(groupId).n,
    SAVED,
  };
}
