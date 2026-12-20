// Operaciones de credenciales reutilizables (rutas de auth, /api/me y zona de adultos).
import { ACCOUNT } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { generateRecoveryCode, normalizeRecoveryCode } from '../lib/recoveryCode.js';

const PIN_REGEX = /^\d{4}$/;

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

    /** Guarda una contraseña nueva (ya validada con parsePassword). */
    async setPassword(userId, password) {
      users().setPasswordHash(userId, await passwords().hash(password));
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

    /** Guarda el PIN de adultos (4 dígitos) o lo quita con null. Lanza 'validation' si no son 4 dígitos. */
    async setAdultPin(userId, pin) {
      if (pin === null) return users().setAdultPinHash(userId, null);
      if (typeof pin !== 'string' || !PIN_REGEX.test(pin)) throw errors.validation('El PIN debe tener 4 números.', { field: 'pin' });
      return users().setAdultPinHash(userId, await passwords().hash(pin));
    },

    /** ¿Es este el PIN de adultos? false si no hay PIN configurado. */
    async verifyAdultPin(userId, pin) {
      const row = users().getAuthById(userId);
      if (!row?.adultPinHash || typeof pin !== 'string' || !PIN_REGEX.test(pin)) return false;
      return passwords().verify(pin, row.adultPinHash);
    },
  };
}
