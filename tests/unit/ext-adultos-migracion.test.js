// Contraseña de adultos (decisión del dueño, SPEC §10): la migración 420_adult_password borra lo del sistema
// anterior (PIN maestro guardado, PIN por cuenta y sus contadores) sobre una base con datos reales (el juego está
// publicado) sin tocar nada más.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { LEGACY_USER_KV_KEYS } from '../../server/db/migrations/420_adult_password.js';

const silent = { info() {}, warn() {} };
const MIGRATION = '420_adult_password';

test('migración 420: quita el PIN maestro, los PIN por cuenta y sus contadores sin tocar nada más', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  assert.ok(all.some((m) => m.name === MIGRATION));
  assert.equal(all.at(-1).name, MIGRATION, 'es la última');
  await runMigrations(db, { migrations: all.filter((m) => m.name !== MIGRATION), log: silent });

  // Una base «de producción»: cuentas con y sin PIN, una profe, PIN maestro guardado, contadores y otros datos.
  const now = Date.now() - 86_400_000;
  const user = (name, pinHash, teacher = 0) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins,
    equipped_avatar, equipped_frame, equipped_theme, equipped_title, adult_pin_hash, is_teacher, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'scrypt$x', 'scrypt$y', 3, 120, 'lumi', 'basico', 'galaxia', 'novato', ?, ?, ?, ?, ?)`).run(name, name.toLowerCase(), pinHash, teacher, now, now, now).lastInsertRowid);
  const ana = user('AnaAntigua', 'scrypt$pin-de-ana');
  const leo = user('LeoAntiguo', null);
  const profe = user('ProfeAntigua', 'scrypt$pin-de-profe', 1);
  const kv = db.prepare('INSERT INTO user_kv (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)');
  for (const key of LEGACY_USER_KV_KEYS) kv.run(ana, key, '{"fails":3}', now);
  kv.run(profe, 'adults:pin', '{"fails":0,"locks":1,"lockedUntil":0}', now);
  kv.run(ana, 'tutorial:visto', '{"ok":true}', now);
  kv.run(leo, 'adults:otra-cosa', '1', now);
  const appKv = db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?)');
  appKv.run('adults:master-pin', '{"hash":"scrypt$maestro","source":"env","updatedAt":1}', now);
  appKv.run('daily:wheel-seed', '"abc"', now);
  db.prepare("INSERT INTO owned_packs (user_id, pack_id, source, acquired_at) VALUES (?, 'gamma', 'coins', ?)").run(ana, now);
  db.prepare(`INSERT INTO class_reports (host_user_id, room_code, title, pack_ids, player_count, question_count, report, created_at)
    VALUES (?, 'ABCDE', 'Clase vieja', '["alfa"]', 3, 5, '{}', ?)`).run(profe, now);
  const before = db.prepare('SELECT * FROM users ORDER BY id').all();

  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [MIGRATION]);

  const after = db.prepare('SELECT * FROM users ORDER BY id').all();
  assert.deepEqual(after.map((row) => row.adult_pin_hash), [null, null, null], 'ningún PIN por cuenta');
  assert.deepEqual(after.map(({ adult_pin_hash: _, ...rest }) => rest), before.map(({ adult_pin_hash: _, ...rest }) => rest), 'el resto de cada fila (también updated_at e is_teacher) no cambia');
  assert.equal(db.pragma('table_info(users)').some((c) => c.name === 'adult_pin_hash'), true, 'la columna se queda, sin uso');
  assert.deepEqual(db.prepare('SELECT key FROM app_kv ORDER BY key').all().map((row) => row.key), ['daily:wheel-seed'], 'solo se va el PIN maestro');
  assert.deepEqual(db.prepare('SELECT user_id, key FROM user_kv ORDER BY user_id, key').all(), [{ user_id: ana, key: 'tutorial:visto' }, { user_id: leo, key: 'adults:otra-cosa' }]);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM owned_packs').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM class_reports WHERE host_user_id = ?').get(profe).n, 1);
  assert.equal(db.prepare('SELECT is_teacher FROM users WHERE id = ?').get(profe).is_teacher, 1, 'la profe sigue siendo profe');

  // Idempotente: otra pasada no aplica nada y volver a ejecutar up() no falla ni borra nada más.
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), []);
  appKv.run('adults:password', '{"hash":"scrypt$nueva","source":"env","updatedAt":2}', now);
  assert.doesNotThrow(() => all.find((m) => m.name === MIGRATION).up(db));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM app_kv WHERE key = 'adults:password'").get().n, 1, 'la contraseña nueva no se toca');
  db.close();
});
