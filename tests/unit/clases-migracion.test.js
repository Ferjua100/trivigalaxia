// «Mis clases» (docs/CLASES.md): la migración 430_groups sobre una base que ya tiene datos reales.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {} };
const MIGRATION = '430_groups';
const NEW_TABLES = ['class_group_members', 'class_groups', 'homework', 'homework_attempts'];

test('migración 430: crea las tablas de las clases sin tocar los datos que había, y repetirla no hace nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  await runMigrations(db, { migrations: all.filter((m) => m.name < MIGRATION), log: silent });
  const now = Date.now();
  const user = (name, teacher) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, is_teacher,
    equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'x', 'x', 3, 99, ?, 'lumi', 'basico', 'galaxia', 'novato', ?, ?, ?)`).run(name, name.toLowerCase(), teacher, now, now, now).lastInsertRowid);
  const profe = user('ProfeAntigua', 1);
  const nina = user('NinaAntigua', 0);
  db.prepare("INSERT INTO answer_stats (user_id, pack_id, difficulty, day, answers, correct, total_ms) VALUES (?, 'alfa', 1, '2026-01-01', 5, 4, 9000)").run(nina);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%migrations%' ORDER BY name").all().map((r) => r.name);
  const dump = () => tables.map((name) => db.prepare(`SELECT * FROM "${name}"`).all());
  const before = dump();

  assert.ok((await runMigrations(db, { migrations: all.filter((m) => m.name <= MIGRATION), log: silent })).includes(MIGRATION));
  assert.deepEqual(dump(), before);
  await runMigrations(db, { migrations: all, log: silent });   // las de después (la 500 añade dos columnas a users)
  for (const table of NEW_TABLES) assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0);
  assert.doesNotThrow(() => db.exec(all.find((m) => m.name === MIGRATION).sql));
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), []);

  // Cada clave foránea tiene un índice que empieza por ella (si no, los borrados en cascada recorren la tabla entera).
  for (const table of NEW_TABLES) {
    const firstColumns = db.pragma(`index_list(${table})`).filter((i) => !i.partial).map((i) => db.pragma(`index_info(${i.name})`)[0].name);
    for (const fk of db.pragma(`foreign_key_list(${table})`)) assert.ok(firstColumns.includes(fk.from), `${table}.${fk.from} sin índice`);
  }

  // Un solo intento abierto por alumno y deber; al borrar al profe se va todo lo suyo y la alumna se queda.
  const group = Number(db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'A', '#fff', 'ABCDEF', 0, 0)").run(profe).lastInsertRowid);
  db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-01-01')").run(group, nina);
  const homework = Number(db.prepare(`INSERT INTO homework (group_id, title, difficulty, question_count, due_day, created_at, pack_ids, packs, question_ids, questions)
    VALUES (?, 'T', 1, 5, '2026-01-01', 0, '[]', '[]', '[]', '[]')`).run(group).lastInsertRowid);
  const attempt = db.prepare("INSERT INTO homework_attempts (homework_id, user_id, number, total, started_at, updated_at, question_order) VALUES (?, ?, ?, 5, 0, 0, '[]')");
  attempt.run(homework, nina, 1);
  assert.throws(() => attempt.run(homework, nina, 2), /UNIQUE/);
  db.prepare('DELETE FROM users WHERE id = ?').run(profe);
  for (const table of NEW_TABLES) assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, table);
  assert.ok(db.prepare('SELECT 1 FROM users WHERE id = ?').get(nina));
  db.close();
});
