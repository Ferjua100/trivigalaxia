#!/usr/bin/env node
// Rescate de la contraseña de adultos de la instalación (docs/DEPLOY.md §9.3): para cuando quien gestiona el
// servidor la ha cambiado desde la zona de adultos y la ha olvidado.
//
//   node tools/reset-adult-password.mjs                    vuelve a poner la contraseña de la variable ADULT_PASSWORD
//   node tools/reset-adult-password.mjs --data-dir /data   indica dónde está la base de datos (o DATA_DIR=/data)
//
// La contraseña NO se escribe en el comando (quedaría en el historial de la terminal): se toma de la variable de
// entorno ADULT_PASSWORD, la misma que lee el servidor. En Render, Railway o Fly.io ya está definida en la consola
// del servicio si la pusiste en el panel; en local, `node --env-file=.env tools/reset-adult-password.mjs`.
//
// No hace falta apagar el juego: la base de datos está en modo WAL y el servidor lee la contraseña guardada cada
// vez que alguien la escribe, así que el cambio vale al momento. También quita los bloqueos por fallos guardados en
// cada cuenta. Las pausas por fallos desde una conexión o en total viven en la memoria del servidor y se acaban
// solas (o al reiniciarlo).
import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadConfig } from '../server/config.js';
import { DB_FILENAME } from '../server/db/index.js';
import { hashSecret } from '../server/auth/passwords.js';
import { ACCOUNT_FAILS_KEY, ADULT_PASSWORD_KEY, adultPasswordRecord, parseAdultPasswordSetting } from '../server/auth/adultPassword.js';

const USAGE = 'Uso: ADULT_PASSWORD=<contraseña> node tools/reset-adult-password.mjs [--data-dir <carpeta>]   (mejor: node --env-file=.env tools/reset-adult-password.mjs)';

/**
 * Guarda `password` como contraseña de adultos de la instalación (cifrada con scrypt) y borra los bloqueos por cuenta.
 * @param {{ dataDir: string, password: string, scryptCost?: number }} options
 * @returns {Promise<{ replaced: boolean, accountLocksCleared: number }>} replaced: ya había una contraseña guardada
 */
export async function resetAdultPassword({ dataDir, password, scryptCost = 16384 }) {
  const value = parseAdultPasswordSetting(password);
  if (!value) throw new Error('falta la variable ADULT_PASSWORD: defínela con la contraseña que quieres volver a poner (no se escribe en el comando).');
  const file = join(dataDir, DB_FILENAME);
  if (!existsSync(file)) throw new Error(`no existe la base de datos ${file} (¿DATA_DIR correcto?)`);
  const hash = await hashSecret(value, scryptCost);
  const db = new Database(file, { fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    return db.transaction(() => {
      const now = Date.now();
      const replaced = Boolean(db.prepare('SELECT 1 FROM app_kv WHERE key = ?').get(ADULT_PASSWORD_KEY));
      db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
        .run(ADULT_PASSWORD_KEY, adultPasswordRecord(hash, 'tool', now), now);
      const accountLocksCleared = db.prepare('DELETE FROM user_kv WHERE key = ?').run(ACCOUNT_FAILS_KEY).changes;
      return { replaced, accountLocksCleared };
    })();
  } finally {
    db.close();
  }
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'data-dir': { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help || positionals.length > 0) {
    if (positionals.length > 0) console.log('La contraseña no se escribe en el comando: ponla en la variable ADULT_PASSWORD.');
    console.log(USAGE);
    process.exit(values.help ? 0 : 1);
  }
  const config = loadConfig();
  const result = await resetAdultPassword({
    dataDir: values['data-dir'] ? resolve(values['data-dir']) : config.DATA_DIR,
    password: config.ADULT_PASSWORD,
    scryptCost: config.SCRYPT_COST,
  });
  console.log(`✓ Contraseña de adultos de la instalación ${result.replaced ? 'restablecida' : 'guardada'} con el valor de ADULT_PASSWORD.`);
  console.log('  Vale ya para entrar en la zona de adultos desde cualquier cuenta; no hace falta reiniciar.');
  if (result.accountLocksCleared) console.log(`  Bloqueos por fallos quitados: ${result.accountLocksCleared}.`);
  console.log('  Consejo: si quieres otra, entra en la zona de adultos y cámbiala (Cuenta › Cambiar la contraseña de adultos).');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  });
}
