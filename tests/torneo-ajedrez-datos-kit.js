// Utilidades de tests/**/torneo-ajedrez-datos*.test.js: torneos de ajedrez ESCRITOS A MANO en la base, como los dejaría tournament-chess-lib/store.js al
// entrar en `ceremony` (docs/TORNEO-AJEDREZ.md §9.1), para probar lo que queda de ellos sin el torneo en marcha: premios, vitrina, listas, cuenta y limpieza.
import { SHORT_N } from '../shared/clasicos/ajedrez/torneo-online.js';

/** 18 medias jugadas: 9 de cada cual, una partida de verdad. Y una de dos, que no lo es. */
export const REAL = 'e2e4e7e5g1f3b8c6f1c4f8c5c2c3g8f6d2d3d7d6e1g1e8g8h2h3a7a6a2a4h7h6b1d2f8e8';
export const TINY = 'e2e4e7e5';
const MIN = 60_000;

/** Escribe filas tal cual. `at`: cuándo empieza la primera partida; cada ronda, 20 minutos después. */
export function writer(db, at = Date.now() - 3_600_000) {
  const sql = {
    tour: db.prepare(`INSERT INTO chess_tournaments (kind, host_user_id, group_id, title, mode, days, per_day, rounds, lesson, minutes, help, state, round, live, cup, created_at, updated_at, finished_at)
      VALUES (@kind, @host, @group, @title, @mode, @days, @perDay, @rounds, @lesson, @minutes, 1, @state, @round, @live, @cup, @at, @updatedAt, @finishedAt)`),
    join: db.prepare('INSERT INTO chess_tournament_players (tournament_id, user_id, luck, gone) VALUES (?, ?, ?, ?)'),
    game: db.prepare(`INSERT INTO chess_tournament_games (tournament_id, round, n, cup, white_id, black_id, state, result, reason, moves, bank_w, bank_b, game_id, started_at, ended_at)
      VALUES (@id, @round, @n, @cup, @white, @black, @state, @result, @reason, @moves, @bankW, @bankB, @gameId, @startedAt, @endedAt)`),
    set: (cols) => db.prepare(`UPDATE chess_tournaments SET ${Object.keys(cols).map((key) => `${key} = @${key}`).join(', ')} WHERE id = @id`),
  };
  let luck = 0;
  const w = {
    tour: ({ kind = 'class', host = null, group = null, title = '', mode = 'days', days = '24', perDay = 2, rounds = null, lesson = 45, minutes = 7, state = 'playing', round = 0, live = null, cup = null, updatedAt = at, finishedAt = null } = {}) => Number(sql.tour.run({
      kind, host: host?.id ?? host, group: group?.id ?? group, title, mode, days, perDay, rounds, lesson, minutes, state, round, live: live && JSON.stringify(live), cup: cup && JSON.stringify(cup), at, updatedAt, finishedAt }).lastInsertRowid),
    join: (id, people, { gone = false } = {}) => { for (const user of [people].flat()) sql.join.run(id, user.id, ++luck * 7919 % 1000, Number(gone)); },
    /** Una partida. `result`: 'w' | 'b' | 'draw' (acabada), 'saved' o 'playing'. `minutes`: lo que ha durado. */
    game: (id, round, n, white, black, result, { cup = '', moves = REAL, reason = result === 'draw' ? 'agreed' : 'mate', minutes = 5, gameId = `ct-${id}-${round}-${n}` } = {}) => {
      const done = ['w', 'b', 'draw'].includes(result), startedAt = at + round * 20 * MIN;
      sql.game.run({ id, round, n, cup, white: white?.id ?? white, black: black?.id ?? black, state: done ? 'done' : result, result: done ? result : null, reason: done ? reason : null, moves,
        bankW: done ? null : 3 * MIN, bankB: done ? null : 3 * MIN, gameId, startedAt, endedAt: done ? startedAt + minutes * MIN : null });
      return gameId;
    },
    /** La cortita de la partida del tablero `n`: con los colores al revés. */
    short: (id, round, n, white, black, result, o = {}) => w.game(id, round, SHORT_N + n, white, black, result, { cup: 'short', minutes: 3, ...o }),
    rest: (id, round, user) => sql.game.run({ id, round, n: 0, cup: '', white: user.id, black: null, state: 'rest', result: null, reason: null, moves: '', bankW: null, bankB: null, gameId: null, startedAt: null, endedAt: null }),
    set: (id, cols) => sql.set(cols).run({ id, ...Object.fromEntries(Object.entries(cols).map(([key, value]) => [key, value !== null && typeof value === 'object' ? JSON.stringify(value) : value])) }),
  };
  return w;
}

/**
 * Un torneo de clase de 8, entero y a punto de pagar: 3 rondas, semifinales (una, con cortita) y Gran Final. Gana `c`; plata, `a`; bronces, `g` y `e`.
 * @param {object} w writer() @param {object[]} people 8 cuentas @returns {{ id: number, expect: { champion: number, silver: number, bronze: number[] } }}
 */
export function classOf8(w, people, o = {}) {
  const [a, b, c, d, e, f, g, h] = people, id = w.tour({ rounds: 3, round: 5, cup: { semis: [[a.id, g.id], [c.id, e.id]], final: [a.id, c.id], minutes: 10, missed: [] }, ...o });
  w.join(id, people);
  w.game(id, 1, 1, a, b, 'w'); w.game(id, 1, 2, c, d, 'w'); w.game(id, 1, 3, e, f, 'w'); w.game(id, 1, 4, g, h, 'w');
  w.game(id, 2, 1, a, c, 'w'); w.game(id, 2, 2, e, g, 'w'); w.game(id, 2, 3, b, d, 'w'); w.game(id, 2, 4, f, h, 'draw');
  w.game(id, 3, 1, a, e, 'w'); w.game(id, 3, 2, c, b, 'w'); w.game(id, 3, 3, g, f, 'w'); w.game(id, 3, 4, d, h, 'w');
  w.game(id, 4, 1, a, g, 'w', { cup: 'semi' }); w.game(id, 4, 2, c, e, 'draw', { cup: 'semi' }); w.short(id, 4, 2, e, c, 'b');
  w.game(id, 4, 3, b, d, 'draw'); w.game(id, 4, 4, f, h, 'b');
  w.game(id, 5, 1, a, c, 'b', { cup: 'final', minutes: 12 }); w.game(id, 5, 2, g, e, 'w'); w.game(id, 5, 3, b, f, 'w'); w.game(id, 5, 4, d, h, 'draw');
  return { id, expect: { champion: c.id, silver: a.id, bronze: [g.id, e.id] } };
}

/** Un torneo de 4 amigos (todos contra todos, sin semifinales), entero: 3 rondas y la final entre `a` y `b`. Gana `a`. `moves`: con qué jugadas. */
export function friendsOf4(w, people, { moves = REAL, minutes = 5, ...o } = {}) {
  const [a, b, c, d] = people, id = w.tour({ kind: 'friends', mode: 'today', days: '', minutes: 5, rounds: 3, round: 4, host: a, cup: { semis: null, final: [a.id, b.id], minutes: 5, missed: [] }, ...o }), g = { moves, minutes };
  w.join(id, people);
  w.game(id, 1, 1, a, b, 'w', g); w.game(id, 1, 2, c, d, 'w', g);
  w.game(id, 2, 1, c, a, 'b', g); w.game(id, 2, 2, b, d, 'w', g);
  w.game(id, 3, 1, a, d, 'w', g); w.game(id, 3, 2, b, c, 'w', g);
  w.game(id, 4, 1, b, a, 'b', { ...g, cup: 'final' }); w.game(id, 4, 2, d, c, 'b', g);
  return { id, expect: { champion: a.id, silver: b.id, bronze: [c.id] } };
}
