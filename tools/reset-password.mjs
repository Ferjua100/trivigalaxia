#!/usr/bin/env node
// Restablece la contraseña de una cuenta de TriviGalaxia desde el servidor (para cuando un niño ha
// olvidado la contraseña Y el código de recuperación). No hace falta parar el juego.
//
//   node tools/reset-password.mjs <apodo>                    pone una contraseña nueva al azar y la enseña
//   node tools/reset-password.mjs <apodo> <contraseña>       pone esa contraseña (mínimo 6 caracteres)
//   node tools/reset-password.mjs <apodo> --new-code         además genera un código de recuperación nuevo
//   node tools/reset-password.mjs <apodo> --clear-pin        además quita el PIN de la zona de adultos
//                                                            (el propio de la cuenta; el PIN de adultos de la instalación,
//                                                            ADULT_MASTER_PIN, se restablece con tools/reset-adult-pin.mjs)
//   DATA_DIR=/data node tools/reset-password.mjs <apodo>     indica dónde está la base de datos
//
// Cierra todas las sesiones abiertas de esa cuenta: tendrá que entrar con la contraseña nueva.
import Database from 'better-sqlite3';
import { randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ACCOUNT } from '../shared/constants.js';
import { loadConfig } from '../server/config.js';
import { DB_FILENAME } from '../server/db/index.js';
import { hashSecret } from '../server/auth/passwords.js';
import { normalizeUsername } from '../server/lib/profanity.js';
import { RECOVERY_WORDS, generateRecoveryCode, normalizeRecoveryCode } from '../server/lib/recoveryCode.js';

const USAGE = 'Uso: node tools/reset-password.mjs <apodo> [contraseña-nueva] [--new-code] [--clear-pin] [--data-dir <carpeta>]';

/** Contraseña fácil de dictar y de teclear: «cometa-panda-47». */
function friendlyPassword() {
  const word = () => RECOVERY_WORDS[randomInt(RECOVERY_WORDS.length)].toLowerCase();
  return `${word()}-${word()}-${randomInt(10, 100)}`;
}

/**
 * @param {{ dataDir: string, username: string, password?: string, newCode?: boolean, clearPin?: boolean, scryptCost?: number }} options
 * @returns {Promise<{ username: string, password: string, recoveryCode: string|null, pinCleared: boolean, sessionsClosed: number }>}
 */
export async function resetPassword({ dataDir, username, password = friendlyPassword(), newCode = false, clearPin = false, scryptCost = 16384 }) {
  if (password.length < ACCOUNT.passwordMin || password.length > ACCOUNT.passwordMax) {
    throw new Error(`la contraseña debe tener entre ${ACCOUNT.passwordMin} y ${ACCOUNT.passwordMax} caracteres`);
  }
  const file = join(dataDir, DB_FILENAME);
  if (!existsSync(file)) throw new Error(`no existe la base de datos ${file} (¿DATA_DIR correcto?)`);
  const db = new Database(file, { fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    db.pragma('foreign_keys = ON');
    const user = db.prepare('SELECT id, username FROM users WHERE username_norm = ?').get(normalizeUsername(username));
    if (!user) throw new Error(`no hay ninguna cuenta con el apodo «${username}»`);
    const passwordHash = await hashSecret(password, scryptCost);
    const recoveryCode = newCode ? generateRecoveryCode() : null;
    const recoveryHash = recoveryCode ? await hashSecret(normalizeRecoveryCode(recoveryCode), scryptCost) : null;
    const sessionsClosed = db.transaction(() => {
      const now = Date.now();
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(passwordHash, now, user.id);
      if (recoveryHash) db.prepare('UPDATE users SET recovery_hash = ? WHERE id = ?').run(recoveryHash, user.id);
      if (clearPin) {
        db.prepare('UPDATE users SET adult_pin_hash = NULL WHERE id = ?').run(user.id);
        db.prepare("DELETE FROM user_kv WHERE user_id = ? AND key = 'adults:pin'").run(user.id);
      }
      return db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id).changes;
    })();
    return { username: user.username, password, recoveryCode, pinCleared: clearPin, sessionsClosed };
  } finally {
    db.close();
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { 'new-code': { type: 'boolean' }, 'clear-pin': { type: 'boolean' }, 'data-dir': { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help || positionals.length < 1 || positionals.length > 2) {
    console.log(USAGE);
    process.exit(values.help ? 0 : 1);
  }
  const config = loadConfig();
  const result = await resetPassword({
    dataDir: values['data-dir'] ? resolve(values['data-dir']) : config.DATA_DIR,
    username: positionals[0],
    password: positionals[1],
    newCode: values['new-code'],
    clearPin: values['clear-pin'],
    scryptCost: config.SCRYPT_COST,
  });
  console.log(`✓ Contraseña cambiada para «${result.username}».`);
  console.log(`  Contraseña nueva: ${result.password}`);
  if (result.recoveryCode) console.log(`  Código de recuperación nuevo: ${result.recoveryCode}  (apúntalo: no se vuelve a enseñar)`);
  if (result.pinCleared) console.log('  PIN de la zona de adultos eliminado: se creará uno nuevo al entrar.');
  console.log(`  Sesiones cerradas: ${result.sessionsClosed}. Ya puede entrar con la contraseña nueva.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  });
}
