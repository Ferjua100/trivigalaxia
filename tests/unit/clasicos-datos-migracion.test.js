// Clásicos: la migración 565 (docs/CLASICOS.md §8.1). Siete tablas nuevas y nada más; repetirla no hace nada, y da igual el orden con la de otra rama.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {}, error() {} };
const NAME = '565_classics';
const TABLES = ['calc_facts', 'calc_resisted', 'calc_stats', 'calc_track', 'classic_games', 'classic_pairs', 'classic_saved_tables'];
const insert = (db, name) => db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, gems, xp, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
  VALUES (?, ?, 'x', 'x', 3, 150, 5, 0, 'lumi', 'basico', 'galaxia', 'novato', 1, 2, 3)`).run(name, name.toLowerCase()).lastInsertRowid;
const tablesOf = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all();
const schema = (db) => db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all();

test('migración 565: añade sus siete tablas sin tocar nada; repetirla no borra lo que haya', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), mine = all.filter((m) => m.name <= NAME);
  await runMigrations(db, { migrations: all.filter((m) => m.name < NAME), log: silent });
  const ana = insert(db, 'Ana'), beto = insert(db, 'Beto'), users = db.prepare('SELECT * FROM users').all(), before = schema(db), had = tablesOf(db);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(tablesOf(db).filter((name) => !had.includes(name)), TABLES);
  const after = schema(db);
  assert.deepEqual(before.filter((row) => !after.some((x) => x.name === row.name && x.sql === row.sql)), [], 'lo de antes sigue igual');
  assert.deepEqual(db.prepare('SELECT * FROM users').all(), users);

  db.prepare('INSERT INTO classic_pairs VALUES (?, ?, ?, 2, 5)').run(ana, beto, '2026-01-01');
  db.prepare("INSERT INTO calc_facts VALUES (?, '7x8', 1, 1, '1', 5)").run(ana);
  const game = db.prepare(`INSERT INTO classic_games (user_id, game_id, game, variant, day, ended_at, duration_ms, players, won, reason, paid_win, coins, xp) VALUES (?, 'p1', 'cards', 'calc', '2026-01-01', 1, 1, 2, 1, 'empty', 1, 50, 20)`);
  game.run(ana);
  assert.throws(() => game.run(ana), /UNIQUE/, 'una partida, una fila por persona');
  game.run(beto);
  db.exec(all.find((m) => m.name === NAME).sql ?? '');
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);      // vuelta a la versión anterior y regreso
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), []);
  assert.deepEqual(schema(db), after);
  assert.equal(db.prepare('SELECT COUNT(*) FROM classic_games').pluck().get(), 2);
  db.prepare('DELETE FROM users WHERE id = ?').run(beto);                    // si la cuenta se borra con la versión anterior, se va también esto
  assert.deepEqual([db.prepare('SELECT COUNT(*) FROM classic_games').pluck().get(), db.prepare('SELECT COUNT(*) FROM classic_pairs').pluck().get(), db.prepare('SELECT COUNT(*) FROM calc_facts').pluck().get()], [1, 0, 1]);
  db.close();
});

test('migración 565: la de otra rama con un número menor puede llegar después o antes', async () => {
  const all = (await loadMigrations()).filter((m) => m.name <= NAME && !m.name.startsWith('560'));
  const other = { name: '560_de_otra_rama', up(db) { db.exec('CREATE TABLE cosa_nueva (user_id INTEGER REFERENCES users(id) ON DELETE CASCADE)'); } };
  const late = new Database(':memory:'), usual = new Database(':memory:');
  await runMigrations(late, { migrations: all, log: silent });
  assert.deepEqual(await runMigrations(late, { migrations: [...all, other], log: silent }), [other.name]);
  await runMigrations(usual, { migrations: [...all, other], log: silent });
  assert.deepEqual(schema(late), schema(usual));
  late.close(); usual.close();
});
