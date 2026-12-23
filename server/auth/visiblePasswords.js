// Contraseñas que ha puesto un adulto a un alumno desde Cuentas (docs/CONTROL.md §1.5): copia cifrada que se puede volver
// a ver. Las que elige el propio alumno NO pasan por aquí: de esas solo se guarda el hash.
//
// - AES-256-GCM con el id de la cuenta como dato autenticado: la copia de una cuenta no se abre en otra.
// - La clave es aleatoria, se crea al arrancar y vive en un archivo aparte de la carpeta de datos (KEY_FILENAME, permisos
//   600). No está en la base ni en las copias de tools/backup-db.mjs: con la base sola no se descifra ninguna. Eso no
//   las hace imposibles de adivinar: las propuestas (shared/passwords.js) son fáciles a propósito y tienen pocas
//   combinaciones, así que quien tenga la base puede acabar sacándolas probando contra el hash (docs/DEPLOY.md §9.1).
// - Sin clave, o con otra, la contraseña «no se puede ver»: ni errores ni caídas. La cuenta entra igual (el hash es otro).
// - La copia la borran los disparadores de la migración 470 en cuanto cambia el hash o la cuenta pasa a ser de profe.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Archivo de la clave, dentro de DATA_DIR. */
export const KEY_FILENAME = 'clave-contrasenas.key';
const KEY_BYTES = 32;
const KEY_FORMAT = /^[0-9a-f]{64}$/;
const CIPHER = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

const aad = (userId) => Buffer.from(`trivigalaxia:contrasena-de-alumno:${userId}`);

function readKey(file) {
  const text = readFileSync(file, 'utf8').trim();
  return KEY_FORMAT.test(text) ? Buffer.from(text, 'hex') : null;
}

const writeKey = (file, key) => writeFileSync(file, `${key.toString('hex')}\n`, { mode: 0o600, flag: 'wx' });

/**
 * Lee la clave o la crea si falta. Devuelve null si no se puede (sin permiso, disco lleno...): el juego sigue y las
 * contraseñas puestas por un adulto simplemente no se pueden volver a ver.
 */
function loadKey(dataDir, log) {
  if (dataDir === ':memory:') return randomBytes(KEY_BYTES);
  const file = join(dataDir, KEY_FILENAME);
  try {
    try {
      const key = readKey(file);
      if (key) {
        try { chmodSync(file, 0o600); } catch { /* de otro usuario: se lee igual */ }
        return key;
      }
      renameSync(file, `${file}.no-valida`);
      log.error(`${file} no es una clave válida: se ha renombrado a ${KEY_FILENAME}.no-valida y se crea otra. Las contraseñas de alumnos guardadas con la anterior no se pueden ver; hay que ponerles una nueva.`);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    const key = randomBytes(KEY_BYTES);
    writeKey(file, key);
    log.info(`Clave nueva para las contraseñas de alumno que ponen los adultos: ${file}`);
    return key;
  } catch (err) {
    log.error(`No se puede leer ni crear ${file} (${err.code ?? err.message}). Las contraseñas que se pongan desde Cuentas funcionan, pero no se podrán volver a ver.`);
    return null;
  }
}

/**
 * @param {{ db: import('better-sqlite3').Database, config: { DATA_DIR: string }, now: () => number, log: any }} ctx
 */
export function createVisiblePasswords(ctx) {
  const key = loadKey(ctx.config.DATA_DIR, ctx.log);
  const keyId = key && createHash('sha256').update('id:').update(key).digest('hex').slice(0, 16);
  const keyFile = key && ctx.config.DATA_DIR !== ':memory:' ? join(ctx.config.DATA_DIR, KEY_FILENAME) : null;
  const sql = {
    get: ctx.db.prepare('SELECT user_id AS userId, sealed, key_id AS keyId FROM adult_set_passwords WHERE user_id = ?'),
    all: ctx.db.prepare('SELECT user_id AS userId, sealed, key_id AS keyId FROM adult_set_passwords WHERE key_id = ?'),
    save: ctx.db.prepare(`INSERT INTO adult_set_passwords (user_id, sealed, key_id, created_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET sealed = excluded.sealed, key_id = excluded.key_id, created_at = excluded.created_at`),
    remove: ctx.db.prepare('DELETE FROM adult_set_passwords WHERE user_id = ?'),
    lost: ctx.db.prepare('SELECT COUNT(*) AS n FROM adult_set_passwords WHERE key_id IS NOT ?'),
  };
  const lost = key ? sql.lost.get(keyId).n : 0;
  if (lost) {
    ctx.log.warn(`Hay ${lost} ${lost === 1 ? 'contraseña de alumno guardada' : 'contraseñas de alumno guardadas'} con otra clave: en Cuentas saldrá «No se puede ver» (los alumnos entran igual). Si tienes el ${KEY_FILENAME} de antes, ponlo en la carpeta de datos con el juego parado; si no, ponles una nueva.`);
  }

  /** Si han borrado el archivo de la clave con el juego en marcha, se vuelve a escribir: sin él, todas se perderían al reiniciar. */
  function keepKeyFile() {
    if (!keyFile || existsSync(keyFile)) return;
    try {
      writeKey(keyFile, key);
      ctx.log.warn(`Faltaba ${keyFile}: se ha vuelto a crear con la misma clave.`);
    } catch (err) {
      ctx.log.error(`Falta ${keyFile} y no se puede volver a crear (${err.code ?? err.message}): al reiniciar el juego, las contraseñas puestas desde Cuentas dejarán de verse.`);
    }
  }

  function open(row) {
    if (!key || !row || row.keyId !== keyId) return null;
    try {
      const decipher = createDecipheriv(CIPHER, key, row.sealed.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
      decipher.setAAD(aad(row.userId));
      decipher.setAuthTag(row.sealed.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      return decipher.update(row.sealed.subarray(IV_BYTES + TAG_BYTES), undefined, 'utf8') + decipher.final('utf8');
    } catch {
      return null; // dato estropeado o de otra cuenta
    }
  }

  return {
    /** ¿Hay clave? Sin ella no se puede guardar ni ver ninguna. */
    available: () => key !== null,

    /**
     * Guarda la copia de una contraseña que acaba de poner un adulto. SIEMPRE en la misma transacción que el hash y
     * después de él (cambiar el hash borra la copia que hubiera). @returns {boolean} ¿se podrá volver a ver?
     */
    save(userId, password) {
      if (!key) return false;
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(CIPHER, key, iv, { authTagLength: TAG_BYTES });
      cipher.setAAD(aad(userId));
      const text = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
      sql.save.run(userId, Buffer.concat([iv, cipher.getAuthTag(), text]), keyId, ctx.now());
      keepKeyFile();
      return true;
    },

    /** La contraseña en claro, o null si no la puso un adulto o no se puede ver. */
    read: (userId) => open(sql.get.get(userId)),

    /**
     * Qué se puede hacer con la contraseña de una cuenta: 'visible' (la puso un adulto), 'unreadable' (la puso un adulto, pero
     * con una clave que ya no está, o la copia está estropeada) u 'own' (la eligió el alumno: no hay copia).
     */
    stateOf(userId) {
      const row = sql.get.get(userId);
      if (!row) return 'own';
      return open(row) === null ? 'unreadable' : 'visible';
    },

    /** Todas las que se pueden ver (para no repetir ninguna al crear en bloque). @returns {Set<string>} */
    all: () => new Set(keyId ? sql.all.all(keyId).map(open).filter((password) => password !== null) : []),

    /** Olvida la copia (la cuenta sigue entrando con la misma contraseña). */
    forget: (userId) => sql.remove.run(userId).changes > 0,
  };
}
