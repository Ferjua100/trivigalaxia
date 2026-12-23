#!/usr/bin/env node
// Copia de seguridad de la base de datos de TriviGalaxia.
//
//   node tools/backup-db.mjs                      copia en <DATA_DIR>/backups/
//   node tools/backup-db.mjs --out /ruta/copias   copia en otra carpeta
//   node tools/backup-db.mjs --keep 30            conserva las 30 copias más recientes (por defecto 14; 0 = todas)
//   DATA_DIR=/data node tools/backup-db.mjs       indica dónde está la base de datos
//
// Usa la API de copia en caliente de SQLite, así que se puede lanzar con el servidor ENCENDIDO y con
// gente jugando: la copia es siempre coherente. (Copiar el archivo .db «a mano» con el servidor
// encendido NO es seguro.) Copia la base entera de una vez, dentro de una sola lectura: si la copiara
// a trozos, cada escritura del servidor entre trozo y trozo la haría empezar de nuevo y, con una base
// grande y gente jugando, no terminaría nunca. Se escribe primero en «<nombre>.db.partial» y solo
// recibe su nombre definitivo después de pasar PRAGMA integrity_check, así que una copia cortada a
// medias nunca se confunde con una buena (ni cuenta entre las que se conservan). Antes de empezar comprueba que la
// copia cabe en el disco: llenarlo dejaría también al juego sin poder guardar nada.
// Sale con código 0 si todo ha ido bien y 1 si no.
import Database from 'better-sqlite3';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, statfsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadConfig } from '../server/config.js';
import { DB_FILENAME } from '../server/db/index.js';

const BACKUP_NAME = /^trivigalaxia-\d{8}-\d{6}\.db$/;
const DEFAULT_KEEP = 14;
const PARTIAL_SUFFIX = '.partial';
// Una copia a medias de hace más de esto ya no la está haciendo nadie: se cortó de golpe (proceso matado, corte de luz).
const STALE_PARTIAL_MS = 3_600_000;
// Archivos que SQLite puede dejar junto a una base de datos.
const COMPANIONS = ['', '-journal', '-wal', '-shm'];
// Páginas por paso de la copia: todas de una vez (better-sqlite3 lo limita a este máximo).
const ALL_PAGES = 0x7fffffff;
const MB = 1024 * 1024;
// Lo que tiene que quedar libre después de la copia para que el juego siga guardando.
const RESERVE_BYTES = 20 * MB;

const pad = (n) => String(n).padStart(2, '0');
/** 20261220-173005 (hora local del servidor). */
function timestamp(date = new Date()) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/**
 * Comprueba que SQLite da la copia por buena y la deja como UN solo archivo: la copia hereda el modo
 * WAL del original y, si no se cambiara, al abrirla aparecerían a su lado archivos -wal y -shm.
 * (Al restaurarla, el servidor vuelve a activar el modo WAL él solo.)
 */
function verify(file) {
  const copy = new Database(file, { fileMustExist: true });
  try {
    copy.pragma('journal_mode = DELETE');
    const result = copy.pragma('integrity_check', { simple: true });
    if (result !== 'ok') throw new Error(`la copia no ha pasado la comprobación de integridad: ${result}`);
    return copy.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  } finally {
    copy.close();
  }
}

/** Bytes libres en el disco de esa carpeta, o Infinity si el sistema no lo dice (la copia se intenta igual). */
function freeBytesIn(dir) {
  try {
    const { bavail, bsize } = statfsSync(dir);
    return bsize > 0 ? bavail * bsize : Infinity;
  } catch {
    return Infinity;
  }
}

const megas = (bytes) => (bytes / MB).toLocaleString('es-ES', { maximumFractionDigits: 1 });
const HOW_TO_FREE = (dir) => `borra copias antiguas de ${dir} (guarda antes fuera las que quieras conservar) o haz la copia en otro disco con --out <carpeta>`;

/** Lanza un Error con un mensaje claro si no cabe una copia de `needed` bytes. */
function assertRoom(dir, needed, freeSpace) {
  const free = freeSpace(dir);
  if (free >= needed + RESERVE_BYTES) return;
  throw new Error(`no hay sitio en el disco: la copia ocupa ${megas(needed)} MB y quedan ${megas(free)} MB libres (hay que dejar ${megas(RESERVE_BYTES)} MB para que el juego siga guardando). `
    + `No se ha copiado nada; ${HOW_TO_FREE(dir)}.`);
}

/** Borra lo que dejó una copia cortada de golpe: ocupa tanto como una buena y nadie más lo quita. */
function removeStalePartials(dir) {
  const isPartial = (name) => COMPANIONS.some((suffix) => name.endsWith(PARTIAL_SUFFIX + suffix) && BACKUP_NAME.test(name.slice(0, -(PARTIAL_SUFFIX + suffix).length)));
  for (const name of readdirSync(dir).filter(isPartial)) {
    const file = join(dir, name);
    if (Date.now() - (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? Infinity) > STALE_PARTIAL_MS) rmSync(file, { force: true });
  }
}

/** Borra las copias más antiguas dejando solo `keep`. Devuelve los nombres borrados. */
export function pruneBackups(dir, keep) {
  if (keep <= 0) return [];
  const old = readdirSync(dir).filter((name) => BACKUP_NAME.test(name)).sort().reverse().slice(keep);
  for (const name of old) {
    for (const suffix of COMPANIONS) rmSync(join(dir, name + suffix), { force: true });
  }
  return old;
}

/**
 * Hace una copia de `<dataDir>/trivigalaxia.db` en `outDir`.
 * @param {{ dataDir: string, outDir?: string, keep?: number, freeSpace?: (dir: string) => number }} options
 *        freeSpace = bytes libres en una carpeta (solo lo cambian los tests)
 * @returns {Promise<{ file: string, bytes: number, users: number, removed: string[] }>}
 */
export async function backupDatabase({ dataDir, outDir = join(dataDir, 'backups'), keep = DEFAULT_KEEP, freeSpace = freeBytesIn }) {
  const source = join(dataDir, DB_FILENAME);
  if (!existsSync(source)) throw new Error(`no existe la base de datos ${source} (¿DATA_DIR correcto?)`);
  mkdirSync(outDir, { recursive: true });
  removeStalePartials(outDir);
  const file = join(outDir, `trivigalaxia-${timestamp()}.db`);
  const partial = file + PARTIAL_SUFFIX;
  let users;
  try {
    // Solo lectura: la copia nunca puede estropear ni bloquear la base de datos que está en uso.
    const db = new Database(source, { readonly: true, fileMustExist: true });
    try {
      db.pragma('busy_timeout = 5000');
      assertRoom(outDir, db.pragma('page_count', { simple: true }) * db.pragma('page_size', { simple: true }), freeSpace);
      await db.backup(partial, { progress: () => ALL_PAGES });
    } finally {
      db.close();
    }
    users = verify(partial);
    renameSync(partial, file);
  } catch (err) {
    for (const suffix of COMPANIONS) rmSync(partial + suffix, { force: true });
    if (err.code === 'SQLITE_FULL' || err.code === 'ENOSPC') throw new Error(`el disco se ha llenado a mitad de la copia y se ha borrado lo copiado; ${HOW_TO_FREE(outDir)}.`, { cause: err });
    throw err;
  }
  return { file, bytes: statSync(file).size, users, removed: pruneBackups(outDir, keep) };
}

async function main() {
  const { values } = parseArgs({ options: { out: { type: 'string' }, keep: { type: 'string' }, 'data-dir': { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help) {
    console.log('Uso: node tools/backup-db.mjs [--out <carpeta>] [--keep <n>] [--data-dir <carpeta>]');
    return;
  }
  const keep = values.keep === undefined ? DEFAULT_KEEP : Number.parseInt(values.keep, 10);
  if (!Number.isInteger(keep) || keep < 0) throw new Error('--keep debe ser un número (0 = conservar todas)');
  const dataDir = values['data-dir'] ? resolve(values['data-dir']) : loadConfig().DATA_DIR;
  const result = await backupDatabase({ dataDir, outDir: values.out ? resolve(values.out) : undefined, keep });
  console.log(`✓ Copia creada: ${result.file}`);
  console.log(`  ${(result.bytes / 1024).toFixed(0)} kB, ${result.users} cuentas, comprobada.`);
  if (result.removed.length) console.log(`  Copias antiguas borradas: ${result.removed.length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`✗ No se ha podido hacer la copia: ${err.message}`);
    process.exit(1);
  });
}
