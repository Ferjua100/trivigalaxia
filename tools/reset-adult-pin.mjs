#!/usr/bin/env node
// Rescate del PIN de adultos de la instalación (modo maestro, docs/DEPLOY.md §9.3): para cuando quien
// gestiona el servidor ha cambiado el PIN desde la zona de adultos y lo ha olvidado.
//
//   node tools/reset-adult-pin.mjs                       vuelve a poner el PIN de la variable ADULT_MASTER_PIN
//   node tools/reset-adult-pin.mjs --data-dir /data      indica dónde está la base de datos (o DATA_DIR=/data)
//
// El PIN NO se escribe en el comando (quedaría en el historial de la terminal): se toma de la variable de
// entorno ADULT_MASTER_PIN, la misma que lee el servidor. En Render, Railway o Fly.io ya está definida en la
// consola del servicio si la pusiste en el panel; en local, `ADULT_MASTER_PIN=… node tools/reset-adult-pin.mjs`
// o `node --env-file=.env tools/reset-adult-pin.mjs`.
//
// No hace falta apagar el juego: la base de datos está en modo WAL y el servidor lee el PIN guardado cada vez
// que alguien lo escribe, así que el cambio vale al momento. También quita los bloqueos por fallos guardados
// en cada cuenta. Las pausas por fallos desde una conexión o en total viven en la memoria del servidor y se
// acaban solas (o al reiniciarlo).
import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadConfig, parseAdultMasterPin } from '../server/config.js';
import { DB_FILENAME } from '../server/db/index.js';
import { hashSecret } from '../server/auth/passwords.js';
import { MASTER_PIN_KEY, masterPinRecord } from '../server/services/adults.js';

const USAGE = 'Uso: ADULT_MASTER_PIN=<cifras> node tools/reset-adult-pin.mjs [--data-dir <carpeta>]';

/**
 * Guarda `pin` como PIN de adultos de la instalación (lo cifra con scrypt) y borra los bloqueos por cuenta.
 * @param {{ dataDir: string, pin: string, scryptCost?: number }} options
 * @returns {Promise<{ replaced: boolean, accountLocksCleared: number }>} replaced: había ya un PIN guardado
 */
export async function resetAdultPin({ dataDir, pin, scryptCost = 16384 }) {
  const value = parseAdultMasterPin(pin);
  if (!value) throw new Error('falta la variable ADULT_MASTER_PIN: defínela con el PIN que quieres volver a poner (no se escribe en el comando).');
  const file = join(dataDir, DB_FILENAME);
  if (!existsSync(file)) throw new Error(`no existe la base de datos ${file} (¿DATA_DIR correcto?)`);
  const hash = await hashSecret(value, scryptCost);
  const db = new Database(file, { fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    return db.transaction(() => {
      const now = Date.now();
      const replaced = Boolean(db.prepare('SELECT 1 FROM app_kv WHERE key = ?').get(MASTER_PIN_KEY));
      db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
        .run(MASTER_PIN_KEY, masterPinRecord(hash, 'tool', now), now);
      const accountLocksCleared = db.prepare("DELETE FROM user_kv WHERE key = 'adults:pin'").run().changes;
      return { replaced, accountLocksCleared };
    })();
  } finally {
    db.close();
  }
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'data-dir': { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (values.help || positionals.length > 0) {
    if (positionals.length > 0) console.log('El PIN no se escribe en el comando: ponlo en la variable ADULT_MASTER_PIN.');
    console.log(USAGE);
    process.exit(values.help ? 0 : 1);
  }
  const config = loadConfig();
  const result = await resetAdultPin({
    dataDir: values['data-dir'] ? resolve(values['data-dir']) : config.DATA_DIR,
    pin: config.ADULT_MASTER_PIN,
    scryptCost: config.SCRYPT_COST,
  });
  console.log(`✓ PIN de adultos de la instalación ${result.replaced ? 'restablecido' : 'guardado'} con el valor de ADULT_MASTER_PIN.`);
  console.log('  Vale ya para entrar en la zona de adultos de cualquier jugador; no hace falta reiniciar.');
  if (result.accountLocksCleared) console.log(`  Bloqueos por fallos quitados: ${result.accountLocksCleared}.`);
  console.log('  Consejo: entra en la zona de adultos y cámbialo por uno que solo sepas tú (Cuenta › Cambiar el PIN de adultos).');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  });
}
