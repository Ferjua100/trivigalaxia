// Operaciones de credenciales reutilizables (rutas de auth, /api/me y zona de adultos). La contraseña de
// adultos de la instalación está en auth/adultPassword.js (ctx.auth.adultPassword).
import { ACCOUNT } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { generateRecoveryCode, normalizeRecoveryCode } from '../lib/recoveryCode.js';

/**
 * Valida una contraseña nueva (no se recorta: los espacios cuentan).
 * @param {unknown} value @param {string} [name] nombre para el mensaje @param {string} [field] clave para error.details.field
 */
export function parsePassword(value, name = 'contraseña', field = 'password') {
  const password = v.string(value, name, { trim: false, max: 200, field });
  if (password.length < ACCOUNT.passwordMin) throw errors.validation(`La ${name} debe tener al menos ${ACCOUNT.passwordMin} caracteres.`, { field });
  if (password.length > ACCOUNT.passwordMax) throw errors.validation(`La ${name} no puede tener más de ${ACCOUNT.passwordMax} caracteres.`, { field });
  return password;
}

/**
 * @param {object} ctx usa ctx.auth.passwords y ctx.services.users
 */
export function createAccountAuth(ctx) {
  const passwords = () => ctx.auth.passwords;
  const users = () => ctx.services.users;

  return {
    parsePassword,

    /** ¿Es esta la contraseña del usuario? @returns {Promise<boolean>} */
    async verifyPassword(userId, password) {
      const row = users().getAuthById(userId);
      if (!row || typeof password !== 'string') return false;
      return passwords().verify(password, row.passwordHash);
    },

    /**
     * Guarda una contraseña nueva (ya validada con parsePassword). Calcular el hash tarda: si mientras tanto la ha cambiado
     * otra persona (un adulto desde Cuentas, el código de recuperación...), manda la otra y esta no se guarda.
     * @param {string} [previousHash] el hash que se acaba de comprobar; sin él, el que haya al empezar
     * @returns {Promise<boolean>} ¿se ha guardado?
     */
    async setPassword(userId, password, previousHash = users().getAuthById(userId)?.passwordHash) {
      const hash = await passwords().hash(password);
      return users().replacePasswordHash(userId, hash, previousHash);
    },

    /**
     * Genera un código de recuperación nuevo, guarda su hash (el anterior deja de valer) y lo
     * devuelve en claro para enseñarlo UNA sola vez. @returns {Promise<string>} p. ej. 'LUNA-COMETA-4821'
     */
    async newRecoveryCode(userId) {
      const code = generateRecoveryCode();
      users().setRecoveryHash(userId, await passwords().hash(normalizeRecoveryCode(code)));
      return code;
    },

    /** ¿Es este el código de recuperación del usuario? Tolera minúsculas, espacios y guiones. */
    async verifyRecoveryCode(userId, code) {
      const row = users().getAuthById(userId);
      if (!row || typeof code !== 'string') return false;
      return passwords().verify(normalizeRecoveryCode(code), row.recoveryHash);
    },
  };
}
