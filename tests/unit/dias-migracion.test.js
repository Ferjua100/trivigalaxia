// Los días que ha venido: la migración 585 (docs/SPEC.md §6). Con cuántos empieza cada cuenta de antes, que no toca nada más y que
// repetirla no hace nada.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { addDays } from '../../server/lib/dates.js';

const silent = { info() {}, warn() {}, error() {} }, NAME = '585_login_days';
const days = (from, n, step = 1) => Array.from({ length: n }, (_, i) => addDays(from, i * step));

/** Una base como la que deja la versión publicada, y `add` para meter en ella cuentas con su historia. */
async function oldBase() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  await runMigrations(db, { migrations: all.filter(({ name }) => name < NAME), log: silent });
  const user = db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, equipped_avatar, equipped_frame, equipped_theme, equipped_title,
    login_streak, best_login_streak, last_login_day, streak_shield_month, created_at, updated_at, last_seen_at) VALUES (@name, lower(@name), 'x', 'x', 3, 99, 'lumi', 'basico', 'galaxia', 'novato', @streak, @best, @last, @shield, 1, 1, 1)`);
  const state = db.prepare('INSERT INTO daily_state (user_id, day, login_reward_day) VALUES (?, ?, ?)');
  const answers = db.prepare('INSERT INTO answer_stats (user_id, pack_id, difficulty, day, answers) VALUES (?, ?, ?, ?, 3)');
  const add = (name, { streak = 1, best = streak, last = null, shield = null, entered = [], answered = [] }) => {
    const id = Number(user.run({ name, streak, best, last, shield }).lastInsertRowid);
    for (const day of entered) state.run(id, day, 1);
    for (const day of answered) for (const [pack, difficulty] of [['mates', 1], ['mates', 2], ['lengua', 1]]) answers.run(id, pack, difficulty, day);
    return id;
  };
  return { db, all, add };
}

test('migración 585: cada cuenta empieza con el mayor de su racha, su mejor racha y los días en los que consta que jugó', async () => {
  const { db, all, add } = await oldBase();
  const loose = days('2026-10-01', 12, 7);      // doce jueves
  const want = new Map([
    [add('MejorCinco', { streak: 1, best: 5, last: '2026-12-22' }), 5],
    [add('RachaNueve', { streak: 9, best: 9, last: '2026-12-22', entered: days('2026-12-20', 3) }), 9],
    // Ocho días por un lado y ocho por otro, con cuatro en los dos: doce
    [add('DoceJueves', { streak: 1, best: 1, last: loose[11], entered: loose.slice(0, 8), answered: loose.slice(4) }), 12],
    [add('ElUltimoNoConsta', { streak: 1, best: 1, last: '2026-12-22', entered: ['2026-12-01'], answered: ['2026-12-08'] }), 3],
    [add('ConProtector', { streak: 4, best: 6, last: '2026-12-22', shield: '2026-12', entered: ['2026-12-22'] }), 6],
    [add('SoloElPrimerDia', { streak: 1, last: '2026-12-22' }), 1],
    [add('NuncaHaEntrado', { streak: 0 }), 0],
  ]);
  const read = () => db.prepare('SELECT id, login_streak AS now, best_login_streak AS best FROM users ORDER BY id').all();
  const rest = () => [db.prepare('SELECT * FROM users ORDER BY id').all().map(({ login_streak, best_login_streak, ...row }) => row), db.prepare('SELECT * FROM daily_state').all(), db.prepare('SELECT * FROM answer_stats').all()];
  const others = rest(), shape = db.pragma('table_info(users)');
  const mine = all.filter(({ name }) => name <= NAME);

  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  const got = read();
  assert.deepEqual(got.map(({ id, now, best }) => [id, now, best]), [...want].map(([id, n]) => [id, n, n]));
  assert.deepEqual([rest(), db.pragma('table_info(users)')], [others, shape], 'ni otras columnas, ni otras tablas');

  // Repetirla (una copia restaurada, o volver a la versión anterior y regresar) no cambia nada.
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), []);
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(read(), got);
  assert.deepEqual([rest(), db.pragma('integrity_check', { simple: true })], [others, 'ok']);
  db.close();
});
