// Camino de niveles: la migración 500 (docs/NIVELES.md §4.6) y cómo nace cada cuenta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { createTestContext } from '../helpers.js';

const silent = { info() {}, warn() {}, error() {} };
const NAME = '500_level_track';

test('migración 500: añade levels_paid (0) y level_news (NULL) sin tocar nada de lo que había, y repetirla no hace nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = (await loadMigrations()).filter((m) => m.name <= NAME);     // las de después tienen sus propios tests
  assert.equal(all.at(-1).name, NAME);
  await runMigrations(db, { migrations: all.filter((m) => m.name < NAME), log: silent });
  const insert = db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, gems, xp, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'x', 'x', 3, ?, ?, ?, 'lumi', 'basico', 'galaxia', 'novato', 1, 2, 3)`);
  insert.run('Ana', 'ana', 150, 5, 0);
  insert.run('Beto', 'beto', 2340, 41, 35_100);
  const before = db.prepare('SELECT * FROM users ORDER BY id').all();
  const wallet = db.prepare('SELECT COUNT(*) FROM wallet_log').pluck().get();

  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [NAME]);
  assert.deepEqual(db.prepare('SELECT * FROM users ORDER BY id').all(), before.map((row) => ({ ...row, levels_paid: 0, level_news: null })), 'ni una moneda ni un dato cambian: el pago se hace al entrar');
  assert.equal(db.prepare('SELECT COUNT(*) FROM wallet_log').pluck().get(), wallet);
  const columns = Object.fromEntries(db.pragma('table_info(users)').map((column) => [column.name, column]));
  assert.deepEqual([columns.levels_paid.type, columns.levels_paid.notnull, columns.levels_paid.dflt_value], ['INTEGER', 1, '0']);
  assert.deepEqual([columns.level_news.type, columns.level_news.notnull, columns.level_news.dflt_value], ['TEXT', 0, null]);

  // Repetirla (base restaurada a mano, o vuelta a la versión anterior y regreso) no hace nada ni borra lo apuntado.
  db.prepare("UPDATE users SET levels_paid = 42, level_news = '{}' WHERE username = 'Beto'").run();
  const migration = all.find((m) => m.name === NAME);
  migration.up(db);
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [NAME]);
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), []);
  assert.deepEqual(db.prepare('SELECT username, levels_paid, level_news FROM users ORDER BY id').all(), [{ username: 'Ana', levels_paid: 0, level_news: null }, { username: 'Beto', levels_paid: 42, level_news: '{}' }]);
  // Una cuenta que crease una versión anterior del juego (no conoce las columnas) nace sin ajustar.
  insert.run('Caro', 'caro', 150, 5, 0);
  assert.deepEqual(db.prepare("SELECT levels_paid, level_news FROM users WHERE username = 'Caro'").get(), { levels_paid: 0, level_news: null });
  db.close();
});

test('una cuenta nueva nace con el Camino: nivel 1 pagado, sin novedad y sin nada que ajustar', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const user = tc.createUser();
  const teacher = tc.createUser({ teacher: true });
  assert.deepEqual(tc.db.prepare('SELECT levels_paid, level_news FROM users ORDER BY id').all(), [{ levels_paid: 1, level_news: null }, { levels_paid: 1, level_news: null }]);
  for (const account of [user, teacher]) {
    assert.equal(tc.services.progression.settleLevels(account.id), null);
    assert.equal(tc.services.progression.levelNews(account.id), null);
  }
  assert.equal(tc.services.progression.settleLevels(9999), null, 'una cuenta que no existe no rompe nada');
  assert.equal(tc.ctx.registry.collectMeNotices(user).levelNews, null);
  // La novedad guardada con una forma que no es la suya se trata como si no hubiera.
  for (const junk of ['no es json', '{"fromLevel":"1"}', '[]', 'null']) {
    tc.db.prepare('UPDATE users SET level_news = ? WHERE id = ?').run(junk, user.id);
    assert.equal(tc.services.progression.levelNews(user.id), null, junk);
  }
  assert.deepEqual(tc.services.progression.markLevelNewsSeen(user.id), { ok: true });
  assert.equal(tc.db.prepare('SELECT level_news FROM users WHERE id = ?').pluck().get(user.id), null);
});
