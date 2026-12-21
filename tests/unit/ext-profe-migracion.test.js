// Cuenta de profe (decisión del dueño, SPEC §5 y §10): la migración 410_teacher_accounts añade
// users.is_teacher sobre una base que ya tiene datos reales (el juego está publicado) sin tocar nada más.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {} };
const MIGRATION = '410_teacher_accounts';

test('migración 410: añade is_teacher (0 para todos) a una base con datos sin perder nada', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  assert.ok(all.some((m) => m.name === MIGRATION));
  await runMigrations(db, { migrations: all.filter((m) => m.name !== MIGRATION), log: silent });
  assert.equal(db.pragma('table_info(users)').some((c) => c.name === 'is_teacher'), false, 'antes de la migración no existe');

  // Una base «de producción»: jugadores con monedas, planetas comprados y un informe de clase.
  const now = Date.now();
  const user = (name, coins) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins,
    equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'x', 'x', 3, ?, 'lumi', 'basico', 'galaxia', 'novato', ?, ?, ?)`).run(name, name.toLowerCase(), coins, now, now, now).lastInsertRowid);
  const profe = user('ProfeAntigua', 321);
  const nina = user('NinaAntigua', 45);
  db.prepare("INSERT INTO owned_packs (user_id, pack_id, source, acquired_at) VALUES (?, 'gamma', 'coins', ?)").run(nina, now);
  db.prepare(`INSERT INTO class_reports (host_user_id, room_code, title, pack_ids, player_count, question_count, report, created_at)
    VALUES (?, 'ABCDE', 'Clase vieja', '["alfa"]', 3, 5, '{}', ?)`).run(profe, now);
  const before = db.prepare('SELECT * FROM users ORDER BY id').all();

  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [MIGRATION]);

  const column = db.pragma('table_info(users)').find((c) => c.name === 'is_teacher');
  assert.ok(column, 'la columna existe');
  assert.deepEqual([column.notnull, column.dflt_value], [1, '0']);
  const after = db.prepare('SELECT * FROM users ORDER BY id').all();
  assert.deepEqual(after.map((row) => row.is_teacher), [0, 0], 'nadie pasa a ser profe solo');
  assert.deepEqual(after.map(({ is_teacher: _, ...rest }) => rest), before, 'el resto de la fila no cambia');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM owned_packs').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM class_reports WHERE host_user_id = ?').get(profe).n, 1, 'los informes siguen ahí');

  // Solo 0 o 1; las cuentas nuevas empiezan en 0.
  assert.throws(() => db.prepare('UPDATE users SET is_teacher = 2 WHERE id = ?').run(profe), /CHECK/);
  db.prepare('UPDATE users SET is_teacher = 1 WHERE id = ?').run(profe);
  assert.equal(db.prepare('SELECT is_teacher FROM users WHERE id = ?').get(profe).is_teacher, 1);
  assert.equal(db.prepare('SELECT is_teacher FROM users WHERE id = ?').get(user('NuevaCuenta', 0)).is_teacher, 0);

  // Idempotente: otra pasada no aplica nada y volver a ejecutar up() con la columna ya puesta no falla.
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), []);
  assert.doesNotThrow(() => all.find((m) => m.name === MIGRATION).up(db));
  assert.equal(db.prepare('SELECT is_teacher FROM users WHERE id = ?').get(profe).is_teacher, 1, 'no se pisa lo guardado');
  db.close();
});
