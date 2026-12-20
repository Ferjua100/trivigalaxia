// Conexión SQLite (better-sqlite3): WAL, claves foráneas activas y migraciones al abrir.
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { runMigrations } from './migrate.js';

export const DB_FILENAME = 'trivigalaxia.db';

/**
 * Abre (y crea si hace falta) la base de datos y aplica las migraciones pendientes.
 * @param {{ DATA_DIR: string }} config
 * @param {{ info: Function, warn: Function }} [log]
 * @returns {Promise<import('better-sqlite3').Database>}
 */
export async function openDatabase(config, log = console) {
  const inMemory = config.DATA_DIR === ':memory:';
  if (!inMemory) mkdirSync(config.DATA_DIR, { recursive: true });
  const db = new Database(inMemory ? ':memory:' : join(config.DATA_DIR, DB_FILENAME));
  db.pragma('journal_mode = WAL');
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
