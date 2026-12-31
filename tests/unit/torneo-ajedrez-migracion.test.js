// Torneo de ajedrez: la migración 640 (docs/TORNEO-AJEDREZ.md §9.1). Tres tablas nuevas y nada más; ir a la versión anterior y volver no pierde nada, y lo
// que se lee de ellas, por fromBase(), da los puntos que tocan: una falta no tiene línea, y la cortita no cuenta.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { GAME_CUP, GAME_STATES, SHORT_N, TOUR_STATES } from '../../shared/clasicos/ajedrez/torneo-online.js';
import { before as beforeCup, fromBase, seeds, standing } from '../../shared/clasicos/ajedrez/torneo.js';

const silent = { info() {}, warn() {}, error() {} };
const NAME = '640_chess_tournaments';
const TABLES = ['chess_tournament_games', 'chess_tournament_players', 'chess_tournaments'];
const INDEXES = ['idx_chess_tournament_games_black', 'idx_chess_tournament_games_white', 'idx_chess_tournament_players_user', 'idx_chess_tournaments_group', 'idx_chess_tournaments_host'];
const insert = (db, name) => db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, gems, xp, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
  VALUES (?, ?, 'x', 'x', 3, 150, 5, 0, 'lumi', 'basico', 'galaxia', 'novato', 1, 2, 3)`).run(name, name.toLowerCase()).lastInsertRowid;
const tablesOf = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all();
const schema = (db) => db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all();
const content = (db) => Object.fromEntries(tablesOf(db).filter((name) => name !== 'schema_migrations' && !name.startsWith('sqlite_')).map((name) => [name, db.prepare(`SELECT * FROM "${name}"`).all()]));
const columns = (db, table) => db.prepare(`SELECT name FROM pragma_table_info('${table}')`).pluck().all();

test('migración 640: añade sus tres tablas sin tocar nada; volver a la versión anterior y subir otra vez no pierde nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), mine = all.filter((m) => m.name <= NAME), previous = all.filter((m) => m.name < NAME);
  assert.equal(all.filter((m) => /^640/.test(m.name)).length, 1, 'el número no se repite');
  assert.ok(all.some((m) => m.name === NAME), 'la migración está');
  await runMigrations(db, { migrations: previous, log: silent });
  const profe = insert(db, 'Profe'), [ana, leo, sol, teo, uma] = ['Ana', 'Leo', 'Sol', 'Teo', 'Uma'].map((name) => insert(db, name)), before = schema(db), had = tablesOf(db);
  const group = db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, '3.º B', 'azul', 'ABCDEF', 1, 1)").run(profe).lastInsertRowid;
  const data = content(db);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(tablesOf(db).filter((name) => !had.includes(name)), TABLES);
  assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_chess_tournament%' ORDER BY name").pluck().all(), INDEXES);
  const after = schema(db);
  assert.deepEqual(before.filter((row) => !after.some((x) => x.name === row.name && x.sql === row.sql)), [], 'lo de antes sigue igual');
  const { chess_tournaments: tours, chess_tournament_players: players, chess_tournament_games: games, ...rest } = content(db);
  assert.deepEqual([tours, players, games, rest], [[], [], [], data]);
  // las columnas de §9.1, ni una más ni una menos
  assert.deepEqual(columns(db, 'chess_tournaments'), ['id', 'kind', 'host_user_id', 'group_id', 'title', 'mode', 'days', 'per_day', 'rounds', 'lesson', 'minutes', 'help', 'state', 'round', 'live', 'cup', 'created_at', 'updated_at', 'finished_at']);
  assert.deepEqual(columns(db, 'chess_tournament_players'), ['tournament_id', 'user_id', 'luck', 'gone', 'place', 'paid', 'finished_at']);
  assert.deepEqual(columns(db, 'chess_tournament_games'), ['tournament_id', 'round', 'n', 'cup', 'white_id', 'black_id', 'state', 'result', 'reason', 'moves', 'bank_w', 'bank_b', 'game_id', 'extra', 'started_at', 'ended_at']);

  // ── un torneo de cinco, escrito como lo escribirá el juego
  const tour = db.prepare("INSERT INTO chess_tournaments (kind, host_user_id, group_id, title, mode, days, per_day, minutes, created_at, updated_at) VALUES ('class', ?, ?, '3.º B', 'days', '24', 2, 7, 10, 10)").run(profe, group).lastInsertRowid;
  assert.deepEqual(db.prepare('SELECT rounds, lesson, help, state, round, live, cup, finished_at FROM chess_tournaments WHERE id = ?').get(tour), { rounds: null, lesson: 45, help: 1, state: 'waiting', round: 0, live: null, cup: null, finished_at: null });
  assert.ok(TOUR_STATES.includes('waiting'));
  assert.throws(() => db.prepare("INSERT INTO chess_tournaments (kind, mode, minutes, created_at, updated_at) VALUES ('liga', 'days', 7, 1, 1)").run(), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO chess_tournaments (kind, mode, minutes, created_at, updated_at) VALUES ('class', 'siempre', 7, 1, 1)").run(), /CHECK/);
  const join = db.prepare('INSERT INTO chess_tournament_players (tournament_id, user_id, luck) VALUES (?, ?, ?)');
  [ana, leo, sol, teo, uma].forEach((id, i) => join.run(tour, id, 100 + i));
  assert.throws(() => join.run(tour, ana, 7), /UNIQUE|PRIMARY/, 'una persona, una vez');
  const game = db.prepare("INSERT INTO chess_tournament_games (tournament_id, round, n, cup, white_id, black_id, state, result, reason, moves, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'e2e4e7e5', 20, 30)");
  // ronda 1: Uma descansa (tablero 0). Ronda 2: falta Teo, y no tiene línea. Ronda 3: la final, con su cortita en el tablero 100 + 1; falta Teo otra vez, y la otra partida se queda a medias
  game.run(tour, 1, 1, '', ana, leo, 'done', 'w', 'mate'); game.run(tour, 1, 2, '', sol, teo, 'done', 'draw', 'agreed'); game.run(tour, 1, 0, '', uma, null, 'rest', null, null);
  game.run(tour, 2, 1, '', uma, leo, 'done', 'w', 'time'); game.run(tour, 2, 2, '', ana, sol, 'done', 'b', 'host');
  game.run(tour, 3, 1, 'final', sol, uma, 'done', 'draw', 'stalemate'); game.run(tour, 3, SHORT_N + 1, 'short', uma, sol, 'done', 'b', 'mate'); game.run(tour, 3, 2, '', ana, leo, 'saved', null, null);
  assert.throws(() => game.run(tour, 3, 1, '', teo, leo, 'done', 'w', 'mate'), /UNIQUE|PRIMARY/, 'un tablero, una partida por ronda');
  for (const row of db.prepare('SELECT cup, state FROM chess_tournament_games').all()) assert.ok(GAME_CUP.includes(row.cup) && GAME_STATES.includes(row.state));

  // ── leído como manda §9.1: por fromBase, con las faltas rehechas y la cortita fuera
  const ids = db.prepare('SELECT user_id FROM chess_tournament_players WHERE tournament_id = ? ORDER BY user_id').pluck().all(tour);
  const line = (row) => (row.state === 'rest' ? { round: row.round, rest: row.white_id } : { round: row.round, white: row.white_id, black: row.black_id, won: row.state === 'done' ? row.result : null, ...(row.cup && { cup: row.cup }) });
  const rows = db.prepare('SELECT * FROM chess_tournament_games WHERE tournament_id = ? ORDER BY round DESC, n DESC').all(tour).map(line);
  const log = fromBase(ids, rows, 3), table = standing(ids, log, 3), half = (id) => table.get(id).half;
  assert.deepEqual(log.filter((l) => l.off !== undefined), [{ round: 2, off: teo }, { round: 3, off: teo }], 'las faltas de Teo, rehechas');
  assert.ok(!log.some((l) => l.cup === 'short'));
  assert.deepEqual([ana, leo, sol, teo, uma].map(half), [3, 1, 4, 3, 5], 'Ana: gana, pierde y una a medias · Leo: pierde dos y una a medias · Sol: tablas, gana y tablas · Teo: tablas y dos faltas · Uma: descansa, gana y tablas');
  assert.equal(table.get(sol).games, 3, 'la cortita no es otra partida');
  // los puestos de la final salen solo de las dos rondas de antes
  const old = beforeCup(log, 2), luck = new Map(db.prepare('SELECT user_id, luck FROM chess_tournament_players WHERE tournament_id = ?').all(tour).map((p) => [p.user_id, p.luck]));
  assert.deepEqual(seeds(ids, standing(ids, old, 2), old, luck, 2, 2).seeds, [uma, sol], 'Uma lleva 2 puntos y Sol, 1½');

  const full = content(db);
  // la versión anterior: arranca con la base ya subida, no hace nada, y lo suyo sigue igual
  assert.deepEqual(await runMigrations(db, { migrations: previous, log: silent }), []);
  assert.deepEqual(content(db), full);
  // la nueva, otra vez; y también si la marca se hubiera perdido
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), []);
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(schema(db), after);
  assert.deepEqual(content(db), full);

  // ── borrar, también con la versión anterior, que no sabe nada de estas tablas (§9.2)
  // una cuenta que juega: se va de la lista; sus partidas quedan sin nombre, y el punto del rival se conserva
  db.prepare('DELETE FROM users WHERE id = ?').run(leo);
  assert.equal(db.prepare('SELECT COUNT(*) FROM chess_tournament_players WHERE user_id = ?').pluck().get(leo), 0);
  assert.deepEqual(db.prepare('SELECT round, white_id, black_id, result FROM chess_tournament_games WHERE tournament_id = ? AND round < 3 AND n = 1 ORDER BY round').all(tour), [{ round: 1, white_id: ana, black_id: null, result: 'w' }, { round: 2, white_id: uma, black_id: null, result: 'w' }]);
  assert.deepEqual(db.prepare('SELECT white_id, black_id, state FROM chess_tournament_games WHERE tournament_id = ? AND round = 3 AND n = 2').get(tour), { white_id: ana, black_id: null, state: 'saved' });
  const left = ids.filter((id) => id !== leo), again = fromBase(left, db.prepare('SELECT * FROM chess_tournament_games WHERE tournament_id = ?').all(tour).map(line), 3);
  assert.deepEqual([ana, sol, teo, uma].map((id) => standing(left, again, 3).get(id).half), [3, 4, 3, 5], 'los puntos de los demás no cambian');
  // la clase: el torneo queda sin clase. Quien lo creó: sin dueño (el título lo vacía el servicio)
  db.prepare('DELETE FROM class_groups WHERE id = ?').run(group);
  db.prepare('DELETE FROM users WHERE id = ?').run(profe);
  assert.deepEqual(db.prepare('SELECT host_user_id, group_id, state FROM chess_tournaments WHERE id = ?').get(tour), { host_user_id: null, group_id: null, state: 'waiting' });
  // el torneo: se lleva a su gente y sus partidas
  db.prepare('DELETE FROM chess_tournaments WHERE id = ?').run(tour);
  assert.deepEqual([db.prepare('SELECT COUNT(*) FROM chess_tournament_players').pluck().get(), db.prepare('SELECT COUNT(*) FROM chess_tournament_games').pluck().get()], [0, 0]);
  assert.deepEqual(db.pragma('foreign_key_check'), []);
  db.close();
});
