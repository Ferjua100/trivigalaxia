// Conexión SQLite (better-sqlite3): WAL, claves foráneas activas y migraciones al abrir.
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { runMigrations } from './migrate.js';

export const DB_FILENAME = 'trivigalaxia.db';
/** Copia de seguridad dejada en la carpeta de datos para que se restaure al arrancar (docs/DEPLOY.md §9.1). */
export const RESTORE_FILENAME = 'restaurar.db';

const pad = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

/**
 * Restaurar una copia sin tener que copiar archivos con el juego apagado (en Render, Fly.io o Railway
 * la consola solo existe con el servidor encendido): si en la carpeta de datos hay un `restaurar.db`
 * válido, pasa a ser la base de datos al arrancar. La que había se aparta, con su -wal, como
 * `trivigalaxia-antes-de-restaurar-<fecha>.db`, y nunca se mezcla con la copia. Si `restaurar.db` no
 * es una base de TriviGalaxia sana (por ejemplo, una copia a medias), se renombra a
 * `restaurar.db.no-valida` y se arranca con la de siempre: así no se entra en un bucle de reinicios.
 */
function applyPendingRestore(dataDir, log) {
  const staged = join(dataDir, RESTORE_FILENAME);
  if (!existsSync(staged)) return;
  try {
    const check = new Database(staged, { fileMustExist: true });
    try {
      const result = check.pragma('integrity_check', { simple: true });
      if (result !== 'ok') throw new Error(`no pasa la comprobación de integridad: ${result}`);
      check.prepare('SELECT COUNT(*) AS n FROM users').get();
    } finally {
      check.close();
    }
  } catch (err) {
    renameSync(staged, `${staged}.no-valida`);
    log.error?.(`${staged} no es una copia válida de TriviGalaxia (${err.message}). Se ha renombrado a ${RESTORE_FILENAME}.no-valida y se sigue con la base de datos de siempre.`);
    return;
  }
  const current = join(dataDir, DB_FILENAME);
  const aside = join(dataDir, `trivigalaxia-antes-de-restaurar-${stamp()}.db`);
  if (existsSync(current)) {
    renameSync(current, aside);
    if (existsSync(`${current}-wal`)) renameSync(`${current}-wal`, `${aside}-wal`);
  }
  for (const suffix of ['-wal', '-shm', '-journal']) rmSync(current + suffix, { force: true });
  renameSync(staged, current);
  log.warn?.(`Copia de seguridad restaurada desde ${RESTORE_FILENAME}.${existsSync(aside) ? ` La base de datos anterior se ha guardado como ${aside}.` : ''}`);
}

/**
 * Abre (y crea si hace falta) la base de datos y aplica las migraciones pendientes.
 * @param {{ DATA_DIR: string }} config
 * @param {{ info: Function, warn: Function }} [log]
 * @returns {Promise<import('better-sqlite3').Database>}
 */
export async function openDatabase(config, log = console) {
  const inMemory = config.DATA_DIR === ':memory:';
  if (!inMemory) {
    mkdirSync(config.DATA_DIR, { recursive: true });
    applyPendingRestore(config.DATA_DIR, log);
  }
  const file = inMemory ? ':memory:' : join(config.DATA_DIR, DB_FILENAME);
  const db = new Database(file);
  try {
    db.pragma('journal_mode = WAL');
  } catch (err) {
    db.close();
    // Típico tras restaurar una copia desde una consola de root: el archivo queda de otro usuario.
    if (err?.code === 'SQLITE_READONLY') {
      throw new Error(`no se puede escribir en ${file}: el usuario que ejecuta el servidor no tiene permiso sobre ese archivo (o sobre su carpeta). Haz que sean suyos (chown) y vuelve a arrancar.`, { cause: err });
    }
    throw err;
  }
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  db.pragma('busy_timeout = 5000');
  await runMigrations(db, { log });
  return db;
}

/**
 * Crea el helper de transacciones `tx(fn)`: ejecuta fn dentro de una transacción y devuelve su resultado.
 * Se puede anidar (las internas son SAVEPOINT): si fn lanza, se deshace solo su parte y el error sube.
 * fn debe ser SÍNCRONA (better-sqlite3 no admite await dentro de una transacción).
 * @param {import('better-sqlite3').Database} db
 * @returns {<T>(fn: () => T) => T}
 */
export function createTx(db) {
  return (fn) => db.transaction(fn)();
}

/** JSON.parse tolerante para columnas JSON (devuelve `fallback` si está vacío o corrupto). */
export function parseJson(text, fallback = null) {
  if (text === null || text === undefined || text === '') return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}
