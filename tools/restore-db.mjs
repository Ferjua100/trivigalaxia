#!/usr/bin/env node
// Restaura una copia de seguridad de TriviGalaxia.
//
//   node tools/restore-db.mjs copia.db                    con el juego PARADO: la comprueba y la pone en su sitio
//   node tools/restore-db.mjs copia.db --al-reiniciar     con el juego encendido (Render, Fly.io, Railway: la consola solo
//                                                         existe con él encendido): la deja preparada; reinicia después
//   DATA_DIR=/data node tools/restore-db.mjs copia.db     indica dónde está la base de datos (o --data-dir <carpeta>)
//
// Vale la copia que se descarga desde la Zona de adultos y las de tools/backup-db.mjs, también comprimidas (.gz). Antes de
// tocar nada comprueba que está entera, que es de TriviGalaxia y que no la hizo una versión del juego más nueva que esta.
// Nunca borra: la base que había queda al lado como «trivigalaxia-antes-de-restaurar-<fecha>.db», y el archivo que se
// restaura no se toca. Se trabaja siempre sobre «restaurar.db»: si algo se corta a medias, o no ha cambiado nada o lo termina
// el próximo arranque (server/db/index.js). Las sesiones abiertas de la copia se quitan: todos vuelven a entrar. Tampoco se recupera ninguna sala online.
// Sale con código 0 si todo ha ido bien y 1 si no.
import Database from 'better-sqlite3';
import { closeSync, copyFileSync, createReadStream, createWriteStream, existsSync, fsyncSync, openSync, readSync, realpathSync, renameSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createGunzip } from 'node:zlib';
import { GAME_NAME } from '../shared/constants.js';
import { loadConfig } from '../server/config.js';
import { DB_FILENAME, RESTORE_FILENAME, swapInRestore } from '../server/db/index.js';
import { CopyError, PARTIAL_SUFFIX, assertIntegrity, assertRoom, assertUsable, assertWholePages, emptySavedRooms, emptySessions, isDiskFull, removeCopy } from '../server/lib/dbCopy.js';

const LATER_FLAG = '--al-reiniciar';
const SQLITE_HEADER = 'SQLite format 3\0';

/** Qué es el archivo por su contenido (la extensión no cuenta: Safari descomprime solo) y cuánto ocupará. */
function inspectFile(file) {
  const size = statSync(file).size;
  const head = Buffer.alloc(16);
  const tail = Buffer.alloc(4);
  const fd = openSync(file, 'r');
  try {
    readSync(fd, head, 0, 16, 0);
    if (size > 18) readSync(fd, tail, 0, 4, size - 4);
  } finally {
    closeSync(fd);
  }
  if (head[0] === 0x1f && head[1] === 0x8b) return { gzip: true, bytes: Math.max(size, tail.readUInt32LE(0)) };   // el .gz acaba con el tamaño original
  if (head.toString('latin1') !== SQLITE_HEADER) throw new CopyError('not_trivigalaxia', `el archivo no es una copia de ${GAME_NAME} (ni una base de datos SQLite ni un .gz)`);
  return { gzip: false, bytes: size + (statSync(`${file}-wal`, { throwIfNoEntry: false })?.size ?? 0) };
}

/**
 * ¿Hay alguien usando la base? En modo WAL, cada programa que la tiene abierta mantiene un bloqueo y SQLite no deja salir de ese
 * modo. De paso, si no la usa nadie, lo que quedase en su -wal pasa a la base y se aparta en un solo archivo.
 */
function inUse(current) {
  let db;
  try {
    db = new Database(current, { fileMustExist: true, timeout: 1000 });
    db.pragma('journal_mode = DELETE');
    return false;
  } catch (err) {
    if (/^SQLITE_(BUSY|LOCKED)/.test(err.code ?? '')) return true;
    return false;   // estropeada (quizá por eso se restaura): se aparta tal cual, con su -wal
  } finally {
    db?.close();
  }
}

/** Trae la copia a `partial` (descomprimiendo si hace falta) y comprueba que sirve. Devuelve cuántas cuentas tiene. */
async function prepare(file, { gzip }, partial) {
  if (gzip) {
    await pipeline(createReadStream(file), createGunzip(), createWriteStream(partial, { mode: 0o600 }));
  } else {
    copyFileSync(file, partial);
    if (existsSync(`${file}-wal`)) copyFileSync(`${file}-wal`, `${partial}-wal`);   // una base apartada puede llevar el suyo
  }
  assertWholePages(partial);
  const db = new Database(partial, { fileMustExist: true });
  let users;
  try {
    db.pragma('journal_mode = DELETE');
    assertIntegrity(db);
    ({ users } = assertUsable(db));
    emptySessions(db);
    emptySavedRooms(db);
  } finally {
    db.close();
  }
  const fd = openSync(partial, 'r+');
  try { fsyncSync(fd); } finally { closeSync(fd); }
  return users;
}

const DAMAGED = 'el archivo está incompleto o estropeado: vuelve a descargarlo o usa otra copia';
function explain(err, dataDir) {
  if (err.reason === 'no_space') return `${err.message}. Libera sitio en ${dataDir} (por ejemplo, copias antiguas que ya tengas guardadas fuera) y repite.`;
  if (isDiskFull(err)) return `el disco se ha llenado al traer la copia y se ha borrado lo copiado. Libera sitio en ${dataDir} y repite.`;
  if (err.reason === 'damaged' || /^(SQLITE_(CORRUPT|NOTADB|IOERR_SHORT_READ)|Z_|ERR_)/.test(err.code ?? '') || /malformed|not a database/.test(err.message)) return `${DAMAGED} (${err.message}).`;
  return err.message;
}

/**
 * @param {{ dataDir: string, file: string, later?: boolean, freeSpace?: (dir: string) => number }} o
 *        later = no exige que el juego esté parado y deja la copia preparada para el próximo arranque
 * @returns {Promise<{ users: number, aside: string|null, pending: boolean }>} aside = dónde ha quedado la base que había
 */
export async function restoreDatabase({ dataDir, file, later = false, freeSpace }) {
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error(`no existe el archivo ${file}`);
  if (!existsSync(dataDir)) throw new Error(`no existe la carpeta de datos ${dataDir} (¿DATA_DIR correcto?)`);
  const current = join(dataDir, DB_FILENAME);
  const staged = join(dataDir, RESTORE_FILENAME);
  const partial = staged + PARTIAL_SUFFIX;
  const source = realpathSync(file);
  if (existsSync(current) && source === realpathSync(current)) throw new Error('ese archivo es la base de datos que ya usa el juego, no una copia');
  if (existsSync(staged)) throw new Error(`ya hay una copia preparada (${staged}): reinicia el juego para ponerla o, si no la quieres, cámbiale el nombre y repite`);
  if (!later && existsSync(current) && inUse(current)) {
    throw new Error(`el juego está encendido. Páralo y repite. Si no puedes pararlo sin perder esta consola (Render, Fly.io, Railway), añade ${LATER_FLAG} al final y después reinicia el juego`);
  }
  removeCopy(partial);   // de una vez anterior que se cortó
  let users;
  try {
    const what = inspectFile(source);
    assertRoom(dataDir, what.bytes, freeSpace);
    users = await prepare(source, what, partial);
    renameSync(partial, staged);
  } catch (err) {
    removeCopy(partial);
    throw new Error(explain(err, dataDir), { cause: err });
  }
  return { users, aside: later ? null : swapInRestore(dataDir), pending: later };
}

const USAGE = `Uso: node tools/restore-db.mjs <archivo.db o .db.gz> [${LATER_FLAG}] [--data-dir <carpeta>]`;
function readArgs() {
  try {
    return parseArgs({ allowPositionals: true, options: { 'al-reiniciar': { type: 'boolean' }, 'data-dir': { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  } catch {
    throw new Error(`hay una opción mal escrita.\n${USAGE}`);
  }
}

async function main() {
  const { values, positionals } = readArgs();
  if (values.help || positionals.length !== 1) {
    console.log(USAGE);
    if (!values.help) process.exitCode = 1;
    return;
  }
  const dataDir = values['data-dir'] ? resolve(values['data-dir']) : loadConfig().DATA_DIR;
  const result = await restoreDatabase({ dataDir, file: resolve(positionals[0]), later: values['al-reiniciar'] });
  const accounts = `${result.users} ${result.users === 1 ? 'cuenta' : 'cuentas'}`;
  if (result.pending) {
    console.log(`✓ Copia comprobada (${accounts}) y preparada en ${join(dataDir, RESTORE_FILENAME)}.`);
    console.log('  Todavía no ha cambiado nada: REINICIA el juego para ponerla. La base de ahora quedará apartada, sin borrar.');
  } else {
    console.log(`✓ Copia restaurada: ${accounts}. Ya puedes encender el juego; todos tendrán que volver a entrar con su contraseña.`);
    if (result.aside) console.log(`  La base que había está en ${result.aside} (bórrala cuando veas que todo va bien).`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`✗ No se ha podido restaurar: ${err.message}`);
    process.exit(1);
  });
}
