// Emotes: la migración 600 (docs/EMOTES.md §12), en cualquier orden con las del clan, y repetida.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {}, error() {} };
const NAME = '600_emotes';
const insert = (db, name) => db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, gems, xp, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
  VALUES (?, ?, 'x', 'x', 3, 150, 5, 0, 'lumi', 'basico', 'galaxia', 'novato', 1, 2, 3)`).run(name, name.toLowerCase()).lastInsertRowid;
const schema = (db) => ({
  users: db.pragma('table_info(users)').map(({ name, type, notnull, dflt_value }) => [name, type, notnull, dflt_value]).sort(),
  tables: db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name <> 'users' ORDER BY name").all(),
});

test('migración 600: una tabla vacía y una columna, sin tocar nada; repetirla no hace nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), published = all.filter((m) => m.name < '590');
  await runMigrations(db, { migrations: published, log: silent });
  const ana = insert(db, 'Ana'), before = db.prepare('SELECT * FROM users').all();
  const mine = [...published, all.find((m) => m.name === NAME)];
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(db.prepare('SELECT * FROM users').all(), before.map((row) => ({ ...row, emote_wheel: null })), 'NULL = los de entrada');
  assert.equal(db.prepare('SELECT COUNT(*) FROM owned_emotes').pluck().get(), 0);

  const wheel = JSON.stringify(['risa', 'choca']);
  db.prepare('UPDATE users SET emote_wheel = ?').run(wheel);
  db.prepare("INSERT INTO owned_emotes (user_id, emote_id, source, acquired_at) VALUES (?, 'risa', 'logro:antes', 5)").run(ana);
  mine.at(-1).up(db);                                   // base restaurada a mano, o vuelta a la versión publicada y regreso
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(db.prepare('SELECT emote_wheel AS wheel, (SELECT COUNT(*) FROM owned_emotes) AS n FROM users').get(), { wheel, n: 1 });
  assert.deepEqual(await runMigrations(db, { migrations: published, log: silent }), [], 'la versión publicada no la conoce, y no le estorba');
  insert(db, 'Beto');                                   // quien se apunta con la versión publicada nace con los de entrada
  assert.equal(db.prepare("SELECT emote_wheel FROM users WHERE username = 'Beto'").pluck().get(), null);
  db.prepare('DELETE FROM users WHERE id = ?').run(ana); // y si allí se borra la cuenta, se va también esto
  assert.equal(db.prepare('SELECT COUNT(*) FROM owned_emotes').pluck().get(), 0);
  db.close();
});

test('migración 600: antes, después o en medio de la 590 y la 610, queda lo mismo', async () => {
  const all = await loadMigrations(), base = all.filter((m) => m.name < '590'), emotes = all.find((m) => m.name === NAME);
  // Las del clan aún no existen: dos de mentira que también tocan users y añaden su tabla.
  const fake = (name, column, table) => ({ name, up(db) { db.exec(`ALTER TABLE users ADD COLUMN ${column} INTEGER; CREATE TABLE ${table} (user_id INTEGER REFERENCES users(id) ON DELETE CASCADE)`); } });
  const chat = fake('590_de_mentira', 'mentira_a', 'cosa_a'), clan = fake('610_de_mentira', 'mentira_b', 'cosa_b');
  const results = [];
  for (const order of [[[emotes], [chat, clan]], [[chat, emotes, clan]], [[chat, clan], [emotes]], [[clan], [emotes], [chat]], [[emotes, clan], [chat]]]) {
    const db = new Database(':memory:');
    await runMigrations(db, { migrations: base, log: silent });
    insert(db, 'Ana');
    const known = [...base];
    for (const batch of order) {
      known.push(...batch);
      assert.deepEqual(await runMigrations(db, { migrations: known, log: silent }), batch.map((m) => m.name), 'solo las que faltan, y cada una una vez');
    }
    assert.deepEqual(db.prepare('SELECT emote_wheel AS wheel, mentira_a AS a, mentira_b AS b FROM users').get(), { wheel: null, a: null, b: null });
    results.push(schema(db));
    db.close();
  }
  for (const other of results.slice(1)) assert.deepEqual(other, results[0]);
});
