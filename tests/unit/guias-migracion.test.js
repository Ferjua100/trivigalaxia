// Guías: la migración 550 (docs/GUIAS.md §4.2) y las reglas de shared/guides.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { mergeRewards, isEmptyRewards } from '../../server/services/rewards.js';
import { GUIDES, findGuide, guideOrDefault, isHalloween } from '../../shared/guides.js';
import { createTestContext } from '../helpers.js';

const silent = { info() {}, warn() {}, error() {} };
const NAME = '550_guides';
const insert = (db, name) => db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, gems, xp, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
  VALUES (?, ?, 'x', 'x', 3, 150, 5, 0, 'lumi', 'basico', 'galaxia', 'novato', 1, 2, 3)`).run(name, name.toLowerCase()).lastInsertRowid;

test('migración 550: añade el guía elegido (Lumi) y una tabla vacía, sin tocar nada; repetirla no hace nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  await runMigrations(db, { migrations: all.filter((m) => m.name < NAME), log: silent });
  const ana = insert(db, 'Ana');
  const before = db.prepare('SELECT * FROM users').all();
  const mine = all.filter((m) => m.name <= NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(db.prepare('SELECT * FROM users').all(), before.map((row) => ({ ...row, equipped_guide: 'lumi' })));
  assert.equal(db.prepare('SELECT COUNT(*) FROM owned_guides').pluck().get(), 0);

  db.prepare("UPDATE users SET equipped_guide = 'olmo'").run();
  db.prepare("INSERT INTO owned_guides (user_id, guide_id, source, acquired_at) VALUES (?, 'olmo', 'maps', 5)").run(ana);
  mine.at(-1).up(db);                                   // base restaurada a mano, o vuelta a la versión anterior y regreso
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(db.prepare('SELECT equipped_guide AS guide, (SELECT COUNT(*) FROM owned_guides) AS n FROM users').get(), { guide: 'olmo', n: 1 });
  insert(db, 'Beto');                                   // la versión anterior no conoce la columna: quien se apunte allí nace con Lumi
  assert.equal(db.prepare("SELECT equipped_guide FROM users WHERE username = 'Beto'").pluck().get(), 'lumi');
  db.prepare('DELETE FROM users WHERE id = ?').run(ana); // y si allí se borra la cuenta, se va también esto
  assert.equal(db.prepare('SELECT COUNT(*) FROM owned_guides').pluck().get(), 0);
  db.close();
});

test('migración 550: da igual que otra con un número menor llegue después, o antes', async () => {
  const all = (await loadMigrations()).filter((m) => m.name <= NAME);
  // Una de otra rama, que también toca users y añade su tabla.
  const other = { name: '540_de_otra_rama', up(db) { db.exec('ALTER TABLE users ADD COLUMN otra INTEGER NOT NULL DEFAULT 0; CREATE TABLE cosa_nueva (user_id INTEGER REFERENCES users(id) ON DELETE CASCADE)'); } };
  const schema = (db) => ({
    users: db.pragma('table_info(users)').map(({ name, type, notnull, dflt_value }) => [name, type, notnull, dflt_value]).sort(),
    tables: db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").pluck().all(),
  });
  const late = new Database(':memory:'), usual = new Database(':memory:');
  await runMigrations(late, { migrations: all, log: silent });
  insert(late, 'Ana');
  assert.deepEqual(await runMigrations(late, { migrations: [...all, other], log: silent }), [other.name], 'la que llega tarde se aplica, y la 550 no se repite');
  await runMigrations(usual, { migrations: [...all, other], log: silent });
  assert.deepEqual(schema(late), schema(usual));
  assert.deepEqual(late.prepare('SELECT equipped_guide, otra FROM users').get(), { equipped_guide: 'lumi', otra: 0 });
  late.close(); usual.close();
});

test('una cuenta nueva empieza con Lumi, y un id que no se conoce es Lumi', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const user = tc.createUser();
  assert.equal(tc.services.users.getById(user.id).equipped.guide, 'lumi');
  tc.db.prepare("UPDATE users SET equipped_guide = 'del-futuro' WHERE id = ?").run(user.id);
  assert.equal(tc.services.users.getById(user.id).equipped.guide, 'lumi');
  assert.equal(tc.services.users.toPublic(tc.services.users.getById(user.id)).equipped.guide, 'lumi');
  assert.deepEqual([guideOrDefault('olmo'), guideOrDefault(undefined), guideOrDefault('marciano')], ['olmo', 'lumi', 'lumi']);
});

test('los siete, con lo que decidió el dueño', () => {
  assert.deepEqual(GUIDES.map(({ id, obtain }) => [id, obtain]), [
    ['lumi', { type: 'free' }], ['cometa', { type: 'level', value: 10 }], ['tuerca', { type: 'coins', price: 900 }], ['tinta', { type: 'dailyStreak', value: 7, total: 20 }],
    ['olmo', { type: 'maps', value: 2 }], ['brasa', { type: 'bosses', value: 3 }], ['suspiro', { type: 'season' }],
  ]);
  assert.equal(findGuide('suspiro').hint, 'Llega en Halloween');
});

test('la temporada de Suspiro: del 24 de octubre al 8 de noviembre, los dos incluidos, todos los años', () => {
  for (const year of ['2026', '2027', '2040']) {
    assert.deepEqual(['10-23', '10-24', '10-31', '11-01', '11-08', '11-09', '01-01', '12-31'].map((day) => isHalloween(`${year}-${day}`)), [false, true, true, true, true, false, false, false]);
  }
});

test('premios: los guías se juntan sin repetir, y un premio con solo un guía no está vacío', () => {
  assert.deepEqual(mergeRewards({ guides: ['olmo'] }, null, { guides: ['olmo', 'tinta'] }, { coins: 5 }).guides, ['olmo', 'tinta']);
  assert.equal('guides' in mergeRewards({ coins: 5 }), false, 'sin guías no hay clave: lo de siempre');
  assert.equal(isEmptyRewards({ guides: ['olmo'] }), false);
  assert.equal(isEmptyRewards(mergeRewards({})), true);
});
