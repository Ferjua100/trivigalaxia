// Piezas comunes de las copias de seguridad: tools/backup-db.mjs (copia en el servidor), tools/restore-db.mjs y la copia
// que descarga un profe (services/backup.js). Casi todo es SÍNCRONO y con una base grande tarda: en el servidor encendido solo
// se usa dentro de un proceso aparte (lib/backupProcess.js).
import Database from 'better-sqlite3';
import { closeSync, existsSync, openSync, readSync, readdirSync, rmSync, statSync, statfsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { GAME_NAME } from '../../shared/constants.js';
import { migrationNames } from '../db/migrate.js';

export const PARTIAL_SUFFIX = '.partial';
/** Archivos que SQLite puede dejar junto a una base de datos (el primero es la propia base). */
export const COMPANIONS = ['', '-journal', '-wal', '-shm'];
export const MB = 1024 * 1024;
/** Lo que tiene que quedar libre en el disco después de una copia para que el juego siga guardando. */
export const RESERVE_BYTES = 20 * MB;

export const megas = (bytes) => (bytes / MB).toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** Fallo de una copia. `reason`: 'no_space' (con needed y free, en bytes) | 'damaged' | 'not_trivigalaxia' | 'newer'. */
export class CopyError extends Error {
  constructor(reason, message, extra = {}) {
    super(message, extra.cause ? { cause: extra.cause } : undefined);
    this.reason = reason;
    this.needed = extra.needed;
    this.free = extra.free;
  }
}

/** Borra una copia y lo que SQLite haya dejado a su lado. */
export function removeCopy(file) {
  for (const suffix of COMPANIONS) rmSync(file + suffix, { force: true });
}

/** Lo mismo sin parar el proceso: borrar de golpe un archivo de cientos de MB tarda décimas de segundo. */
export async function removeCopyAsync(file) {
  for (const suffix of COMPANIONS) await rm(file + suffix, { force: true });
}

/** Bytes libres en el disco de esa carpeta, o Infinity si el sistema no lo dice (la copia se intenta igual). */
export function freeBytesIn(dir) {
  try {
    const { bavail, bsize } = statfsSync(dir);
    return bsize > 0 ? bavail * bsize : Infinity;
  } catch {
    return Infinity;
  }
}

/** Lanza CopyError 'no_space' si en `dir` no caben `needed` bytes dejando la reserva. */
export function assertRoom(dir, needed, freeSpace = freeBytesIn) {
  const free = freeSpace(dir);
  if (free >= needed + RESERVE_BYTES) return;
  throw new CopyError('no_space', `no hay sitio en el disco: la copia ocupa ${megas(needed)} MB y quedan ${megas(free)} MB libres (hay que dejar ${megas(RESERVE_BYTES)} MB para que el juego siga guardando)`, { needed, free });
}

export const isDiskFull = (err) => err?.code === 'SQLITE_FULL' || err?.code === 'ENOSPC';

/** Lo que ocupa la base abierta en `db`, con lo que aún está en su -wal. */
export const databaseBytes = (db) => db.pragma('page_count', { simple: true }) * db.pragma('page_size', { simple: true });

/**
 * Lanza CopyError 'damaged' si al archivo le falta un trozo de su última página (una base ocupa páginas enteras). SQLite lo
 * rellena con ceros sin avisar; si faltan páginas enteras sí lo nota (assertIntegrity).
 */
export function assertWholePages(file) {
  const head = Buffer.alloc(18);
  const fd = openSync(file, 'r');
  try { readSync(fd, head, 0, 18, 0); } finally { closeSync(fd); }
  const pageSize = head.readUInt16BE(16) === 1 ? 65536 : head.readUInt16BE(16);
  if (!pageSize || statSync(file).size % pageSize) throw new CopyError('damaged', 'le falta el final');
}

/** Lanza CopyError 'damaged' si SQLite no da la base por buena. */
export function assertIntegrity(db) {
  const result = db.pragma('integrity_check', { simple: true });
  if (result !== 'ok') throw new CopyError('damaged', `la copia no ha pasado la comprobación de integridad: ${result}`);
}

/**
 * ¿Es una base de TriviGalaxia que este programa sabe usar? Lanza CopyError si no lo es o si la hizo una versión más nueva
 * (tiene migraciones que aquí no existen). Una más antigua vale: se pone al día sola al arrancar.
 * @param {{ newerIsFine?: boolean }} [opts] para copiar la base con la que ya se está jugando: tras volver a una versión anterior del
 *   juego es «más nueva», y una copia hace más falta que nunca
 * @returns {{ users: number }}
 */
export function assertUsable(db, { newerIsFine = false } = {}) {
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").pluck().all());
  // Otros programas también tienen una tabla con este nombre (y otras columnas): cuenta que esté nuestra primera migración.
  const applied = tables.has('schema_migrations') ? db.prepare('SELECT * FROM schema_migrations').all().map((row) => row.name) : [];
  const known = new Set(migrationNames());
  if (!tables.has('users') || !applied.includes([...known][0])) throw new CopyError('not_trivigalaxia', `no es una base de datos de ${GAME_NAME}`);
  if (!newerIsFine && applied.some((name) => !known.has(name))) throw new CopyError('newer', 'es de una versión del juego más nueva que esta: actualiza antes el juego');
  return { users: db.prepare('SELECT COUNT(*) FROM users').pluck().get() };
}

/** Quita las sesiones abiertas y sobrescribe con ceros el sitio que ocupaban, para que no queden legibles en el archivo. */
export function emptySessions(db) {
  db.pragma('secure_delete = ON');
  db.prepare('DELETE FROM sessions').run();
}

/** De qué tablas de salas guardadas (las del Trivial, las de los crucigramas, las del tablero, las mesas de los clásicos y las batallas de Operation Royale) hay algo en esta base. Y los dibujos avisados (docs/DIBUJA.md §9.4), que tampoco son para ninguna copia. */
export const fullRoomTables = (db) => ['saved_rooms', 'crossword_saved_rooms', 'board_saved_rooms', 'classic_saved_tables', 'draw_reports', 'royale_vivo'].filter((table) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)
  && db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get());

/**
 * Quita las salas online guardadas al apagar el servidor (docs/AULA.md §4), igual de a fondo: llevan nombres de niños y no son
 * para ninguna copia, ni vuelven al restaurar una. Una base de antes de la migración 480 no tiene esa tabla.
 * @returns {boolean} si había algo
 */
export function emptySavedRooms(db) {
  const full = fullRoomTables(db);
  if (!full.length) return false;
  db.pragma('secure_delete = ON');
  for (const table of full) db.prepare(`DELETE FROM ${table}`).run();
  return true;
}

/**
 * Copia para llevarse fuera del servidor: entera, compacta, comprobada, en UN solo archivo y sin sesiones ni salas abiertas.
 * VACUUM INTO lee la base de una vez (vale con gente jugando) y no copia las páginas libres: lo que se borró del juego
 * (cuentas, por ejemplo) no viaja dentro. Si algo falla, no deja nada.
 * @param {{ source: string, target: string, dir: string, freeSpace?: (dir: string) => number }} o  dir = carpeta de target
 * @returns {{ bytes: number, users: number }}
 */
export function makeCleanCopy({ source, target, dir, freeSpace }) {
  try {
    const db = new Database(source, { readonly: true, fileMustExist: true });
    try {
      db.pragma('busy_timeout = 5000');
      assertRoom(dir, databaseBytes(db), freeSpace);
      db.prepare('VACUUM INTO ?').run(target);
    } finally {
      db.close();
    }
    const copy = new Database(target, { fileMustExist: true });
    try {
      copy.pragma('journal_mode = MEMORY');   // sin -journal en el disco: llevaría las sesiones que se borran
      emptySessions(copy);
      emptySavedRooms(copy);
      assertIntegrity(copy);
      return { users: assertUsable(copy, { newerIsFine: true }).users, bytes: statSync(target).size };
    } finally {
      copy.close();
    }
  } catch (err) {
    removeCopy(target);
    if (isDiskFull(err)) throw new CopyError('no_space', 'el disco se ha llenado a mitad de la copia y se ha borrado lo copiado', { cause: err });
    throw err;
  }
}

/** Vacía una carpeta que solo tiene copias temporales (si existe). */
export function clearTempDir(dir) {
  if (!existsSync(dir)) return 0;
  const names = readdirSync(dir);
  rmSync(dir, { recursive: true, force: true });
  return names.length;
}
