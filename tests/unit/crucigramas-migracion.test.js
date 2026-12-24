// Mensajes secretos (docs/CRUCIGRAMAS.md §12.6): la migración 530 sobre una base que ya tiene clases con alumnos, y la vuelta atrás.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {} };
const MIGRATION = '530_crossword_messages';

test('migración 530: quien ya estaba en una clase queda sin visto bueno, repetirla no hace nada y la versión publicada sigue escribiendo', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), before = all.filter((m) => m.name < MIGRATION);
  await runMigrations(db, { migrations: before, log: silent });
  const user = (name, teacher = 0) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, is_teacher,
    equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'x', 'x', 3, ?, 'lumi', 'basico', 'galaxia', 'novato', 1, 1, 1)`).run(name, name.toLowerCase(), teacher).lastInsertRowid);
  const profe = user('ProfeAntigua', 1), nina = user('NinaAntigua'), leo = user('LeoAntiguo');
  const group = Number(db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'A', '#fff', 'ABCDEF', 0, 0)").run(profe).lastInsertRowid);
  const publishedJoin = db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-01-01')");
  publishedJoin.run(group, nina);
  const send = "INSERT INTO crossword_sends (id, from_user, to_user, puzzle, day, from_result, created_at, expires_at) VALUES (?, ?, ?, 'barrio-01', '2026-01-01', '{}', 0, 1)";
  db.prepare(send).run(1, nina, leo);

  assert.ok((await runMigrations(db, { migrations: all, log: silent })).includes(MIGRATION));
  assert.deepEqual(db.prepare('SELECT user_id AS id, joined_day AS day, message_ok_at AS ok FROM class_group_members').all(), [{ id: nina, day: '2026-01-01', ok: null }]);
  assert.deepEqual(db.prepare('SELECT to_hidden AS hidden, gesture_held AS held FROM crossword_sends').all(), [{ hidden: 0, held: 0 }]);
  const migration = all.find((m) => m.name === MIGRATION);
  db.exec('UPDATE class_group_members SET message_ok_at = 7');
  assert.doesNotThrow(() => (migration.up ? migration.up(db) : db.exec(migration.sql)));
  assert.equal(db.prepare('SELECT message_ok_at FROM class_group_members').pluck().get(), 7, 'repetirla no quita vistos buenos');

  // La versión publicada no conoce las columnas: apunta a alguien, manda un crucigrama y borra una cuenta como siempre.
  publishedJoin.run(group, leo);
  assert.equal(db.prepare('SELECT message_ok_at FROM class_group_members WHERE user_id = ?').pluck().get(leo), null);
  db.prepare(send).run(2, leo, nina);
  const quiet = db.prepare('INSERT INTO crossword_message_quiet (user_id, other_id, created_at) VALUES (?, ?, 1)');
  quiet.run(nina, leo);
  assert.throws(() => quiet.run(nina, nina), /CHECK/);
  db.prepare('DELETE FROM users WHERE id = ?').run(leo);
  assert.equal(db.prepare('SELECT COUNT(*) FROM crossword_message_quiet').pluck().get(), 0);
  assert.deepEqual(db.pragma('foreign_key_check'), []);
  db.close();
});
