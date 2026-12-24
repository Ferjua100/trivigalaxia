// Migración 510 (crucigramas) y las salas guardadas en las copias. docs/CRUCIGRAMAS.md §6.3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { emptySavedRooms } from '../../server/lib/dbCopy.js';
import { createTestContext } from '../helpers.js';

const NAME = '510_crosswords';
const silent = { info() {}, warn() {}, error() {}, debug() {} };

test('migración 510: solo añade tablas, y repetirla no hace nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  await runMigrations(db, { migrations: all.filter((m) => m.name < NAME), log: silent });
  const schema = () => db.prepare("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE '%crossword%' ORDER BY name").all();
  const before = schema();
  assert.deepEqual(await runMigrations(db, { migrations: all.filter((m) => m.name <= NAME), log: silent }), [NAME]);
  assert.deepEqual(schema(), before, 'ninguna tabla de antes cambia: la versión anterior arranca igual');
  db.prepare("INSERT INTO crossword_saved_rooms (version, saved_at, state) VALUES (1, 1, '{}')").run();
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  await runMigrations(db, { migrations: all.filter((m) => m.name <= NAME), log: silent });
  assert.equal(db.prepare('SELECT COUNT(*) FROM crossword_saved_rooms').pluck().get(), 1);
});

test('las salas guardadas no van en las copias, y borrar una cuenta se lleva lo suyo', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { db } = tc.ctx ?? tc;
  const [a, b] = [tc.createUser(), tc.createUser()];
  db.prepare("INSERT INTO crossword_saved_rooms (version, saved_at, state) VALUES (1, 1, '{}')").run();
  assert.equal(emptySavedRooms(db), true);
  assert.equal(emptySavedRooms(db), false);
  const play = db.prepare("INSERT INTO crossword_plays (user_id, play, puzzle, created_at, updated_at) VALUES (?, 'pirata-01', 'pirata-01', 1, 1)");
  play.run(a.id); play.run(b.id);
  const send = db.prepare("INSERT INTO crossword_sends (from_user, to_user, puzzle, day, from_result, created_at, expires_at) VALUES (?, ?, 'pirata-01', '2026-12-24', '{}', 1, 2)");
  send.run(a.id, b.id); send.run(b.id, a.id);
  assert.throws(() => send.run(a.id, a.id), /CHECK/);
  db.prepare('DELETE FROM users WHERE id = ?').run(a.id);
  assert.deepEqual([db.prepare('SELECT COUNT(*) FROM crossword_plays').pluck().get(), db.prepare('SELECT COUNT(*) FROM crossword_sends').pluck().get()], [1, 0]);
});
