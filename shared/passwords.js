// Contraseñas fáciles para un alumno: «tigre-azul-47» (dos palabras y dos cifras). Las usan el botón «Proponer una» de
// Cuentas (cliente) y las tarjetas de acceso (servidor, en bloque). Fáciles de leer y de escribir: cortas, sin tildes ni
// «ñ», y sin las cifras 0 y 1, que se confunden con la O y la l. El adjetivo vale para él y para ella, y ninguna palabra
// puede sonar a burla (nada de «ballena» o «gigante»). Las combinaciones pasan el filtro de palabras (tests/unit).
export const PASSWORD_NOUNS = Object.freeze(['tigre', 'luna', 'cometa', 'delfin', 'planeta', 'rana', 'panda', 'koala', 'leon', 'loro', 'pulpo', 'robot', 'limon', 'pera',
  'tren', 'pirata', 'dado', 'faro', 'sol', 'marte', 'saturno', 'canguro', 'nube', 'barco', 'pelota', 'guitarra', 'castillo', 'puente',
  'estrella', 'galaxia', 'nave', 'cohete', 'volcan', 'isla', 'bosque', 'playa', 'lago', 'girasol', 'cactus', 'trebol', 'castor', 'halcon', 'lince', 'puma', 'abeja',
  'violin', 'tambor', 'piano', 'cuaderno', 'pincel', 'mochila', 'globo', 'columpio', 'bici', 'molino', 'torre', 'puerto', 'ancla', 'mapa', 'tesoro', 'corona', 'diamante',
  'fresa', 'mango', 'kiwi', 'tomate', 'helado', 'queso', 'viento', 'trueno', 'invierno', 'verano']);
export const PASSWORD_ADJECTIVES = Object.freeze(['azul', 'rosa', 'gris', 'verde', 'naranja', 'celeste', 'violeta', 'turquesa', 'feliz', 'alegre', 'dulce', 'amable', 'valiente',
  'brillante', 'elegante', 'puntual', 'veloz', 'suave', 'genial', 'radiante', 'audaz', 'estelar', 'polar', 'tropical', 'musical', 'leal', 'noble', 'libre', 'especial', 'sonriente']);
const DIGITS = '23456789';

/** Número al azar de 0 a n-1, criptográfico y sin favorecer a ninguno. */
function random(n) {
  const limit = Math.floor(2 ** 32 / n) * n;
  const buffer = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(buffer); while (buffer[0] >= limit);
  return buffer[0] % n;
}
const pick = (list) => list[random(list.length)];

/** Una contraseña al azar que no esté en `taken`. @param {Set<string>} [taken] @param {number} [max] letras como mucho (con 15 quedan 64.000) */
export function proposePassword(taken = new Set(), max = Infinity) {
  let password;
  do password = `${pick(PASSWORD_NOUNS)}-${pick(PASSWORD_ADJECTIVES)}-${pick(DIGITS)}${pick(DIGITS)}`; while (taken.has(password) || password.length > max);
  return password;
}
