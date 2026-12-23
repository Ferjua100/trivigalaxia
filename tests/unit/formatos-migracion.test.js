// Migración 460 (docs/FORMATOS.md §5): rehace custom_questions para admitir unir, ordenar y escribir sin perder nada.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {} };
const MIGRATION = '460_question_formats';

/** Base como la dejaba la versión anterior, con preguntas de los dos tipos, huecos en los ids y otro orden. */
async function oldDatabase() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = (await loadMigrations()).filter((m) => m.name <= MIGRATION);
  await runMigrations(db, { migrations: all.filter((m) => m.name < MIGRATION), log: silent });
  const user = Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES ('Profe', 'profe', 'x', 'x', 3, 'lumi', 'basico', 'galaxia', 'novato', 0, 0, 0)`).run().lastInsertRowid);
  const pack = Number(db.prepare("INSERT INTO custom_packs (user_id, name, created_at, updated_at) VALUES (?, 'Ríos', 5, 6)").run(user).lastInsertRowid);
  const add = db.prepare(`INSERT INTO custom_questions (pack_id, position, d, t, q, o, a, x, img, alt, oi, created_at, updated_at)
    VALUES (@pack, @position, @d, @t, @q, @o, @a, 'Porque sí.', @img, @alt, @oi, @n, @n + 1)`);
  for (let n = 1; n <= 9; n++) {
    const multiple = n % 2 === 1;
    add.run({
      pack, position: 10 - n, d: 1 + (n % 3), t: multiple ? 'multiple' : 'truefalse', q: `¿Pregunta ${n}?`, o: multiple ? '["a","b","c","d"]' : null, a: multiple ? '2' : 'false',
      img: n === 3 ? 'foto:0123456789abcdef0123456789abcdef' : null, alt: n === 3 ? 'Un río' : null, oi: n === 5 ? '["x:1","x:2","x:3","x:4"]' : null, n,
    });
  }
  db.prepare('DELETE FROM custom_questions WHERE id IN (4, 9)').run();
  return { db, all, user, pack, mine: all.at(-1), rows: () => db.prepare('SELECT * FROM custom_questions ORDER BY id').all() };
}

test('migración 460: conserva ids, orden, fechas e imágenes, admite los tipos nuevos y repetirla no hace nada', async () => {
  const { db, all, user, pack, mine, rows } = await oldDatabase();
  const before = rows();
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [MIGRATION]);
  assert.deepEqual(rows(), before.map((row) => ({ ...row, extra: null })));
  mine.up(db);
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), []);
  assert.deepEqual(rows(), before.map((row) => ({ ...row, extra: null })));
  assert.deepEqual(db.pragma('index_info(idx_custom_questions_pack)').map((c) => c.name), ['pack_id', 'position', 'id']);

  const add = (t) => Number(db.prepare("INSERT INTO custom_questions (pack_id, d, t, q, a, created_at, updated_at) VALUES (?, 1, ?, 'q', 'null', 0, 0)").run(pack, t).lastInsertRowid);
  assert.equal(add('match'), 10, 'el id 9, borrado, no se vuelve a dar');
  for (const t of ['order', 'write']) add(t);
  assert.throws(() => add('dibujar'), /CHECK/);
  assert.deepEqual(db.pragma('foreign_key_check'), []);
  db.prepare('DELETE FROM users WHERE id = ?').run(user);
  assert.equal(rows().length, 0, 'se siguen yendo con la cuenta');
  db.close();
});

test('migración 460: si falla a la mitad, la base se queda como estaba y a la siguiente se completa', async () => {
  const { db, all, mine, rows } = await oldDatabase();
  const schema = () => db.prepare('SELECT type, name, sql FROM sqlite_master ORDER BY name').all();
  const seq = () => db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'custom_questions'").pluck().get();
  const before = [rows(), schema(), seq()];
  const broken = { name: MIGRATION, up(real) { mine.up(real); throw new Error('corte de luz'); } };
  await assert.rejects(runMigrations(db, { migrations: [...all.slice(0, -1), broken], log: silent }), /corte de luz/);
  assert.deepEqual([rows(), schema(), seq()], before);
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [MIGRATION]);
  assert.deepEqual([rows().length, seq()], [7, 9]);
  db.close();
});

test('migración 460: sin ninguna pregunta, y con una suelta de un paquete que ya no existe', async () => {
  const empty = new Database(':memory:');
  empty.pragma('foreign_keys = ON');
  await runMigrations(empty, { log: silent });
  assert.equal(empty.prepare('SELECT COUNT(*) AS n FROM custom_questions').get().n, 0);
  empty.close();
  const { db, all, rows } = await oldDatabase();
  db.pragma('foreign_keys = OFF');
  db.prepare("INSERT INTO custom_questions (pack_id, d, t, q, a, created_at, updated_at) VALUES (999, 1, 'truefalse', 'q', 'true', 0, 0)").run();
  db.pragma('foreign_keys = ON');
  await runMigrations(db, { migrations: all, log: silent });
  assert.equal(rows().length, 7);
  db.close();
});
