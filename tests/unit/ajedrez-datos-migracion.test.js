// Ajedrez: la migración 570 (docs/AJEDREZ.md §8). Dos tablas nuevas y nada más; repetirla no pierde nada, y una versión anterior del juego convive con ellas.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {}, error() {} };
const NAME = '570_chess';
const TABLES = ['chess_games', 'chess_learned'];
const insert = (db, name) => db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, gems, xp, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
  VALUES (?, ?, 'x', 'x', 3, 150, 5, 0, 'lumi', 'basico', 'galaxia', 'novato', 1, 2, 3)`).run(name, name.toLowerCase()).lastInsertRowid;
const tablesOf = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all();
const schema = (db) => db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all();
const content = (db) => Object.fromEntries(tablesOf(db).filter((name) => name !== 'schema_migrations' && !name.startsWith('sqlite_')).map((name) => [name, db.prepare(`SELECT * FROM "${name}"`).all()]));

test('migración 570: añade sus dos tablas sin tocar nada; volver a la versión anterior y subir otra vez no pierde nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), mine = all.filter((m) => m.name <= NAME), previous = all.filter((m) => m.name < NAME);
  assert.equal(all.filter((m) => m.name.startsWith('570')).length, 1, 'el número no se repite');
  await runMigrations(db, { migrations: previous, log: silent });
  const ana = insert(db, 'Ana'), leo = insert(db, 'Leo'), before = schema(db), had = tablesOf(db);
  const paid = db.prepare(`INSERT INTO classic_games (user_id, game_id, game, variant, day, ended_at, duration_ms, players, won, reason, paid_win, coins, xp) VALUES (?, ?, 'cards', 'calc', '2026-01-01', 1, 1, 2, 1, 'empty', 1, 50, 20)`);
  paid.run(ana, 'p1');
  const data = content(db);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(tablesOf(db).filter((name) => !had.includes(name)), TABLES);
  const after = schema(db);
  assert.deepEqual(before.filter((row) => !after.some((x) => x.name === row.name && x.sql === row.sql)), [], 'lo de antes sigue igual');
  const { chess_games: games, chess_learned: learned, ...rest } = content(db);
  assert.deepEqual([games, learned, rest], [[], [], data]);

  const add = db.prepare(`INSERT INTO chess_games (user_id, game_id, ended_at, rival_id, color, result, reason, time, help, plies, moves) VALUES (?, 'x1', 5, ?, ?, 'open', 'adjourned', 'none', 1, 2, 'e2e4e7e5')`);
  add.run(ana, leo, 'w'); add.run(leo, ana, 'b');
  assert.throws(() => add.run(ana, leo, 'w'), /UNIQUE/, 'una partida, una fila por persona');
  db.prepare("INSERT INTO chess_learned VALUES (?, 'torre', 7)").run(ana);
  const full = content(db);
  // la versión anterior: arranca con la base ya subida, no hace nada, y sigue apuntando lo suyo
  assert.deepEqual(await runMigrations(db, { migrations: previous, log: silent }), []);
  assert.deepEqual(content(db), full);
  paid.run(leo, 'p2');
  // la nueva, otra vez; y también si la marca se hubiera perdido
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), []);
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(schema(db), after);
  const { classic_games: classics, ...others } = content(db), { classic_games: old, ...same } = full;
  assert.deepEqual([others, classics.length], [same, old.length + 1]);
  // una cuenta borrada con la versión anterior se lleva también lo suyo; la partida de la otra persona se queda sin saber con quién fue
  db.prepare('DELETE FROM users WHERE id = ?').run(ana);
  assert.deepEqual(db.prepare('SELECT user_id, rival_id, moves FROM chess_games').all(), [{ user_id: leo, rival_id: null, moves: 'e2e4e7e5' }]);
  assert.equal(db.prepare('SELECT COUNT(*) FROM chess_learned').pluck().get(), 0);
  assert.deepEqual(db.pragma('foreign_key_check'), []);
  db.close();
});
