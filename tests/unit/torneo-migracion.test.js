// Modo torneo: la migración 560 (docs/TORNEO.md §10.1).
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { EXAMPLES } from '../../public/dev/torneo-ejemplos.js';

const silent = { info() {}, warn() {}, error() {} }, NAME = '560_tournaments';
const insertUser = (db, name) => db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, gems, xp, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
  VALUES (?, ?, 'x', 'x', 3, 150, 5, 0, 'lumi', 'basico', 'galaxia', 'novato', 1, 2, 3)`).run(name, name.toLowerCase()).lastInsertRowid;

test('migración 560: dos tablas nuevas y vacías, sin tocar nada; repetirla no hace nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), mine = all.filter(({ name }) => name <= NAME);
  await runMigrations(db, { migrations: all.filter(({ name }) => name < NAME), log: silent });
  const [profe, ana, leo] = ['Profe', 'Ana', 'Leo'].map((name) => insertUser(db, name)), before = db.prepare('SELECT * FROM users').all();
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(db.prepare('SELECT * FROM users').all(), before);
  const count = (table) => db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get();
  assert.deepEqual([count('tournaments'), count('tournament_players')], [0, 0]);

  const { tournament: t } = EXAMPLES.result;
  const id = db.prepare('INSERT INTO tournaments (kind, host_user_id, title, pack_ids, difficulty, pace, players, lights, shape, stage, colors, started_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, 25, ?, ?, ?, ?, ?, ?)')
    .run(t.kind, profe, t.title, JSON.stringify(t.packs), String(t.difficulty), t.pace, t.lights, t.shape, t.stage, JSON.stringify(t.colors), t.startedAt, t.finishedAt).lastInsertRowid;
  const player = db.prepare('INSERT INTO tournament_players (tournament_id, user_id, cup, mention, seal, star, duels, lights, paid, finished_at) VALUES (?, ?, ?, ?, 1, 4, 6, 25, ?, ?)');
  player.run(id, ana, 'luna', 'remontada', 2, t.finishedAt); player.run(id, leo, null, 'luz:100', 1, t.finishedAt);
  assert.throws(() => player.run(id, ana, null, 'racha', 1, t.finishedAt), /UNIQUE/, 'la clave impide cobrar dos veces');
  assert.throws(() => db.prepare("UPDATE tournaments SET kind = 'otro'").run(), /CHECK/);

  mine.at(-1).up(db);                                   // base restaurada a mano, o vuelta a la versión anterior y regreso
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual([count('tournaments'), count('tournament_players')], [1, 2]);

  db.prepare('DELETE FROM users WHERE id = ?').run(ana);        // su vitrina se va con la cuenta; el torneo se queda, sin nombres
  assert.deepEqual([count('tournaments'), count('tournament_players')], [1, 1]);
  db.prepare('DELETE FROM users WHERE id = ?').run(profe);
  assert.deepEqual(db.prepare('SELECT host_user_id AS host, shape FROM tournaments').get(), { host: null, shape: t.shape });
  db.close();
});
