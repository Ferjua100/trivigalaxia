// Migraciones versionadas. Cada archivo de server/db/migrations/*.js exporta `up(db)` (o `sql`).
// Se registran POR NOMBRE de archivo en schema_migrations y se aplican en orden alfabético, cada una
// en su transacción. Rangos de numeración por equipo (para no chocar): ver docs/ARCHITECTURE.md.
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

export const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'migrations');

/** Nombres de las migraciones que trae el programa, en orden. */
export const migrationNames = (dir = MIGRATIONS_DIR) => readdirSync(dir).filter((f) => /^\d+.*\.js$/.test(f)).sort().map((f) => f.replace(/\.js$/, ''));

/** Carga los módulos de migración de un directorio, ordenados por nombre. */
export async function loadMigrations(dir = MIGRATIONS_DIR) {
  const migrations = [];
  for (const name of migrationNames(dir)) {
    const mod = await import(pathToFileURL(join(dir, `${name}.js`)).href);
    migrations.push({ name, up: mod.up, sql: mod.sql });
  }
  return migrations;
}

/**
 * Aplica las migraciones que falten. Devuelve los nombres aplicados en esta llamada.
 * @param {import('better-sqlite3').Database} db
 * @param {{ migrations?: Array<{ name: string, up?: Function, sql?: string }>, dir?: string, log?: any }} [opts]
 */
export async function runMigrations(db, { migrations, dir, log = console } = {}) {
  const list = migrations ?? (await loadMigrations(dir));
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
  const done = new Set(db.prepare('SELECT name FROM schema_migrations').all().map((r) => r.name));
  const mark = db.prepare('INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)');
  const applied = [];
  for (const migration of [...list].sort((a, b) => a.name.localeCompare(b.name))) {
    if (done.has(migration.name)) continue;
    if (typeof migration.up !== 'function' && typeof migration.sql !== 'string') {
      throw new Error(`La migración ${migration.name} no exporta up(db) ni sql`);
    }
    db.transaction(() => {
      if (migration.sql) db.exec(migration.sql);
      if (migration.up) migration.up(db);
      mark.run(migration.name, Date.now());
    })();
    applied.push(migration.name);
    log.info?.(`migración aplicada: ${migration.name}`);
  }
  return applied;
}

/** Nombres de las migraciones ya aplicadas, en orden. */
export function appliedMigrations(db) {
  return db.prepare('SELECT name FROM schema_migrations ORDER BY name').all().map((r) => r.name);
}
