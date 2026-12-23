// Panel del profe (docs/CONTROL.md §3): la migración 440 sobre una base que ya tiene datos reales.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {} };
const MIGRATION = '440_teacher_control';
const NEW_TABLES = ['owned_custom_packs', 'teacher_gifts'];

test('migración 440: solo añade, no toca los datos que había, y repetirla no hace nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = (await loadMigrations()).filter((m) => m.name <= MIGRATION);
  await runMigrations(db, { migrations: all.filter((m) => m.name < MIGRATION), log: silent });
  const user = (name, teacher) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, is_teacher,
    equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'x', 'x', 3, 99, ?, 'lumi', 'basico', 'galaxia', 'novato', 0, 0, 0)`).run(name, name.toLowerCase(), teacher).lastInsertRowid);
  const profe = user('ProfeAntigua', 1);
  const nina = user('NinaAntigua', 0);
  const pack = Number(db.prepare("INSERT INTO custom_packs (user_id, name, created_at, updated_at) VALUES (?, 'Los ríos', 5, 6)").run(profe).lastInsertRowid);
  db.prepare("INSERT INTO custom_questions (pack_id, d, t, q, a, created_at, updated_at) VALUES (?, 1, 'truefalse', '¿El Ebro es un río?', 'true', 0, 0)").run(pack);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%migrations%' AND name <> 'custom_packs' ORDER BY name").all().map((r) => r.name);
  const dump = () => tables.map((name) => db.prepare(`SELECT * FROM "${name}"`).all());
  const before = dump();
  const packBefore = db.prepare('SELECT * FROM custom_packs').get();

  assert.ok((await runMigrations(db, { migrations: all, log: silent })).includes(MIGRATION));
  assert.deepEqual(dump(), before);
  assert.deepEqual(db.prepare('SELECT * FROM custom_packs').get(), { ...packBefore, store_price: null, store_on: 0, store_since: null }, 'nada se pone a la venta solo');
  for (const table of NEW_TABLES) assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0);
  assert.doesNotThrow(() => all.find((m) => m.name === MIGRATION).up(db), 'se puede repetir');
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), []);

  // Cada clave foránea tiene un índice que empieza por ella.
  for (const table of NEW_TABLES) {
    const firstColumns = db.pragma(`index_list(${table})`).filter((i) => !i.partial).map((i) => db.pragma(`index_info(${i.name})`)[0].name);
    for (const fk of db.pragma(`foreign_key_list(${table})`)) assert.ok(firstColumns.includes(fk.from), `${table}.${fk.from} sin índice`);
  }

  // Un paquete se compra una vez, y un doble clic no da dos veces el mismo premio.
  const buy = db.prepare('INSERT INTO owned_custom_packs (user_id, pack_id, price_paid, acquired_at) VALUES (?, ?, 50, 0)');
  buy.run(nina, pack);
  assert.throws(() => buy.run(nina, pack), /UNIQUE/);
  const gift = db.prepare("INSERT INTO teacher_gifts (teacher_id, user_id, coins, reason, request_id, day, created_at) VALUES (?, ?, ?, 'trabajo', 'abc', '2026-01-01', 0)");
  gift.run(profe, nina, 50);
  assert.throws(() => gift.run(profe, nina, 50), /UNIQUE/);
  assert.throws(() => db.prepare("INSERT INTO teacher_gifts (teacher_id, user_id, coins, reason, request_id, day, created_at) VALUES (?, ?, -5, 'trabajo', 'otro', '2026-01-01', 0)").run(profe, nina), /CHECK/);

  // Al borrar al profe se va su paquete (y quién lo tenía); el premio que dio se queda en la alumna, sin su nombre.
  db.prepare('DELETE FROM users WHERE id = ?').run(profe);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM owned_custom_packs').get().n, 0);
  assert.deepEqual(db.prepare('SELECT teacher_id AS teacher, user_id AS user, coins FROM teacher_gifts').all(), [{ teacher: null, user: nina, coins: 50 }]);
  db.prepare('DELETE FROM users WHERE id = ?').run(nina);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM teacher_gifts').get().n, 0);
  db.close();
});
