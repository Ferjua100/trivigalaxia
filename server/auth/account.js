// Operaciones de credenciales reutilizables (rutas de auth, /api/me y zona de adultos).
import { ACCOUNT } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { generateRecoveryCode, normalizeRecoveryCode } from '../lib/recoveryCode.js';
import { isAdultPin, parseAdultPin } from '../services/adults.js';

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
  /** Hash del PIN de adultos (el mismo que guarda setAdultPin). Lanza 'validation' si el formato no vale. */
  const hashAdultPin = async (pin, field = 'pin') => passwords().hash(parseAdultPin(pin, { field }));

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

    hashAdultPin,

    /** Guarda el PIN de adultos (ADULT_RULES.pinLength dígitos) o lo quita con null. Lanza 'validation' si el formato no vale. */
    async setAdultPin(userId, pin) {
      if (pin === null) return users().setAdultPinHash(userId, null);
      return users().setAdultPinHash(userId, await hashAdultPin(pin));
    },

    /** ¿Es este el PIN de adultos? false si no hay PIN configurado. */
    async verifyAdultPin(userId, pin) {
      const row = users().getAuthById(userId);
      if (!row?.adultPinHash || !isAdultPin(pin)) return false;
      return passwords().verify(pin, row.adultPinHash);
    },
  };
}
