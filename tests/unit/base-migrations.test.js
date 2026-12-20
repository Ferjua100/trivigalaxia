import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appliedMigrations, loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { DB_FILENAME, openDatabase, createTx, parseJson } from '../../server/db/index.js';

const silent = { info() {}, warn() {} };
const EXPECTED_TABLES = [
  'users', 'sessions', 'user_kv', 'user_counters', 'owned_packs', 'owned_items', 'powerups', 'chests', 'wallet_log', 'purchases',
  'adventure_progress', 'game_history', 'solo_games', 'answer_stats', 'seen_questions', 'wrong_answers', 'missions_state',
  'achievements_state', 'daily_state', 'leaderboard_weekly', 'daily_challenge_scores', 'friends', 'custom_packs', 'custom_questions',
  'online_matches', 'online_match_players', 'class_reports', 'app_kv',
];

test('las migraciones crean el esquema completo y son idempotentes', async () => {
  const db = new Database(':memory:');
  const first = await runMigrations(db, { log: silent });
  assert.ok(first.includes('001_initial'));
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name);
  for (const table of EXPECTED_TABLES) assert.ok(tables.includes(table), `falta la tabla ${table}`);
  assert.deepEqual(await runMigrations(db, { log: silent }), [], 'la segunda pasada no aplica nada');
  assert.deepEqual(appliedMigrations(db), first);
  db.close();
});

test('las migraciones se aplican por nombre, en orden, y cada una una sola vez', async () => {
  const db = new Database(':memory:');
  const order = [];
  const migrations = [
    { name: '200_b', up: () => order.push('b') },
    { name: '100_a', sql: 'CREATE TABLE a (id INTEGER)' },
    { name: '100_a2', up: (d) => { order.push('a2'); d.exec('INSERT INTO a VALUES (1)'); } },
  ];
  assert.deepEqual(await runMigrations(db, { migrations, log: silent }), ['100_a', '100_a2', '200_b']);
  assert.deepEqual(order, ['a2', 'b']);
  // Una migración nueva con un número «anterior» (otro equipo) también entra.
  migrations.push({ name: '150_c', up: () => order.push('c') });
  assert.deepEqual(await runMigrations(db, { migrations, log: silent }), ['150_c']);
  db.close();
});

test('una migración que falla se deshace entera y no queda registrada', async () => {
  const db = new Database(':memory:');
  const migrations = [{ name: '001_rota', up: (d) => { d.exec('CREATE TABLE medio (id INTEGER)'); throw new Error('boom'); } }];
  await assert.rejects(runMigrations(db, { migrations, log: silent }), /boom/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'medio'").get().n, 0);
  assert.deepEqual(appliedMigrations(db), []);
  await assert.rejects(runMigrations(db, { migrations: [{ name: '002_vacia' }], log: silent }), /no exporta/);
  db.close();
});

test('los archivos de migración reales se cargan ordenados', async () => {
  const migrations = await loadMigrations();
  assert.equal(migrations[0].name, '001_initial');
  assert.deepEqual(migrations.map((m) => m.name), migrations.map((m) => m.name).sort());
});

test('openDatabase: archivo en DATA_DIR, WAL y claves foráneas activas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-db-'));
  try {
    const db = await openDatabase({ DATA_DIR: join(dir, 'nested', 'data') }, silent);
    assert.ok(existsSync(join(dir, 'nested', 'data', DB_FILENAME)));
    assert.equal(db.pragma('journal_mode', { simple: true }), 'wal');
    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    assert.throws(() => db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, last_used_at, expires_at) VALUES (?, 999, 0, 0, 0)').run('x'), /FOREIGN KEY/);
    db.close();
    // Reabrir no vuelve a migrar ni pierde datos.
    const again = await openDatabase({ DATA_DIR: join(dir, 'nested', 'data') }, silent);
    assert.ok(appliedMigrations(again).includes('001_initial'));
    again.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('restricciones del esquema: saldos no negativos y apodo único', async () => {
  const db = new Database(':memory:');
  await runMigrations(db, { log: silent });
  const insert = db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'h', 'r', ?, ?, 'lumi', 'basico', 'galaxia', 'novato', 0, 0, 0)`);
  insert.run('Ana', 'ana', 3, 10);
  assert.throws(() => insert.run('ANA', 'ana', 3, 10), /UNIQUE/);
  assert.throws(() => insert.run('Bea', 'bea', 3, -1), /CHECK/);
  assert.throws(() => insert.run('Bea', 'bea', 7, 0), /CHECK/);
  assert.throws(() => db.prepare('UPDATE users SET gems = -1').run(), /CHECK/);
  db.close();
});

test('tx: transacciones anidadas con savepoint y parseJson tolerante', () => {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE t (n INTEGER)');
  const tx = createTx(db);
  assert.equal(tx(() => { db.prepare('INSERT INTO t VALUES (1)').run(); return 'ok'; }), 'ok');
  tx(() => {
    db.prepare('INSERT INTO t VALUES (2)').run();
    try {
      tx(() => { db.prepare('INSERT INTO t VALUES (3)').run(); throw new Error('dentro'); });
    } catch { /* solo se deshace la interna */ }
  });
  assert.deepEqual(db.prepare('SELECT n FROM t ORDER BY n').all().map((r) => r.n), [1, 2]);
  assert.throws(() => tx(() => { db.prepare('INSERT INTO t VALUES (4)').run(); throw new Error('fuera'); }), /fuera/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM t').get().n, 2);
  assert.deepEqual(parseJson('{"a":1}'), { a: 1 });
  assert.equal(parseJson('{roto', 'x'), 'x');
  assert.equal(parseJson(null, 7), 7);
  db.close();
});
