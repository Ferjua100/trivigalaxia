// Modo torneo: las migraciones 560 (docs/TORNEO.md §10.1) y 587, la de la Copa Galaxia (§24.8).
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

test('migración 587: dos columnas a 0, sin tocar ninguna fila; repetirla no hace nada, y la versión anterior sigue escribiendo', async () => {
  const db = new Database(':memory:'), LAST = '587_tournament_galaxy', all = await loadMigrations(), mine = all.filter(({ name }) => name <= LAST);
  await runMigrations(db, { migrations: all.filter(({ name }) => name < LAST), log: silent });
  const [ana, leo] = ['Ana', 'Leo'].map((name) => insertUser(db, name));
  const id = db.prepare("INSERT INTO tournaments (kind, title, pack_ids, difficulty, pace, players, lights, shape, stage, colors, started_at, finished_at) VALUES ('class', '4.º B', '[]', '2', 'normal', 25, 400, 'gato', 2, '[]', 1, 2)").run().lastInsertRowid;
  // el INSERT de la versión anterior, letra por letra
  const player = db.prepare('INSERT INTO tournament_players (tournament_id, user_id, cup, mention, seal, star, duels, lights, paid, finished_at) VALUES (?, ?, ?, ?, 1, 4, 6, 25, ?, ?)');
  player.run(id, ana, 'luna', 'remontada', 2, 5);
  const before = db.prepare('SELECT * FROM tournament_players').all();
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [LAST]);
  assert.deepEqual(db.prepare('SELECT * FROM tournament_players').all(), before.map((row) => ({ ...row, galaxy: 0, galaxy_paid: 0 })));
  db.prepare('UPDATE tournament_players SET galaxy = 2, galaxy_paid = 1').run();
  mine.at(-1).up(db);
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(LAST);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [LAST]);
  player.run(id, leo, null, 'luz:100', 1, 6);
  assert.deepEqual(db.prepare('SELECT galaxy, galaxy_paid AS paid FROM tournament_players ORDER BY user_id').all(), [{ galaxy: 2, paid: 1 }, { galaxy: 0, paid: 0 }]);
  db.close();
});
