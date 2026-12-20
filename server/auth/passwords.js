// Hash de contraseñas, códigos de recuperación y PIN con scrypt + sal aleatoria.
// Formato almacenado: scrypt$N$r$p$<sal base64url>$<hash base64url> (lleva sus parámetros, así se
// puede subir el coste sin invalidar los hashes antiguos).
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
const R = 8;
const P = 1;
const MAX_COST = 2 ** 20;

function derive(secret, salt, cost, r = R, p = P, length = KEY_LENGTH) {
  return new Promise((resolve, reject) => {
    // maxmem holgado: scrypt necesita ~128·N·r bytes.
    scrypt(secret.normalize('NFKC'), salt, length, { N: cost, r, p, maxmem: 256 * cost * r + 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/**
 * @param {string} secret   contraseña, código de recuperación canónico o PIN
 * @param {number} [cost]   parámetro N de scrypt (config.SCRYPT_COST)
 * @returns {Promise<string>} cadena para guardar en BD
 */
export async function hashSecret(secret, cost = 16384) {
  const salt = randomBytes(SALT_LENGTH);
  const key = await derive(String(secret), salt, cost);
  return ['scrypt', cost, R, P, salt.toString('base64url'), key.toString('base64url')].join('$');
}

/**
 * Comprueba un secreto contra su hash en tiempo constante. Devuelve false ante cualquier hash mal formado.
 * @returns {Promise<boolean>}
 */
export async function verifySecret(secret, stored) {
  const parts = String(stored ?? '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [cost, r, p] = parts.slice(1, 4).map(Number);
  if (![cost, r, p].every(Number.isInteger) || cost < 2 || cost > MAX_COST || r < 1 || r > 16 || p < 1 || p > 4) return false;
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  if (!salt.length || !expected.length) return false;
  try {
    const actual = await derive(String(secret), salt, cost, r, p, expected.length);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Crea las funciones ligadas al coste configurado. `fakeVerify` gasta el mismo tiempo que una
 * verificación real: se usa cuando el apodo no existe para no delatar qué cuentas hay.
 */
export function createPasswords(config) {
  const cost = config.SCRYPT_COST;
  let dummy = null;
  return {
    hash: (secret) => hashSecret(secret, cost),
    verify: verifySecret,
    async fakeVerify(secret) {
      dummy ??= await hashSecret('contraseña-que-no-existe', cost);
      await verifySecret(secret, dummy);
      return false;
    },
  };
}
