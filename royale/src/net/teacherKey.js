// CLAVE DEL PROFE (design/clans/ARCHITECTURE.md §8.1). El servidor reconoce al profe por una clave que solo está en SUS
// reglas: la Zona del profesor genera la clave en este dispositivo y copia las reglas del juego con ella; el profe las pega
// en la consola de Firebase (a la que solo entra él). Un dispositivo modera si escribe esa misma clave en mods/$uid.
// Las reglas publicadas no se pueden leer desde el juego, así que un alumno no puede averiguarla.
// Puro (sin DOM): el almacenamiento local está en src/ui/onlineClient.js.

/** Letras sin las que se confunden (sin I, L, O, 0, 1). Igual que KEY_RE en tools/rules/clans.mjs. */
export const KEY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const KEY_LENGTH = 16;

/** Clave nueva al azar (crypto si existe). */
export function newTeacherKey(randomBytes = null) {
  let bytes = randomBytes;
  if (!bytes) {
    bytes = new Uint8Array(KEY_LENGTH * 2);
    try { globalThis.crypto.getRandomValues(bytes); } catch { for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256); }
  }
  let out = ''; let i = 0;
  while (out.length < KEY_LENGTH) {
    const b = bytes[i++ % bytes.length] ?? Math.floor(Math.random() * 256);
    if (b < 248) out += KEY_ALPHABET[b % KEY_ALPHABET.length];   // 248 = 8 × 31: sin sesgo
    else if (i > bytes.length * 4) out += KEY_ALPHABET[b % KEY_ALPHABET.length];
  }
  return out;
}

/** Lo que escribe el profe («abcd-efgh jkmn pqrs») → clave de 16 letras, o null si no vale. */
export function normalizeKey(input) {
  const s = String(input || '').toUpperCase().replace(/[\s\-_.·]/g, '');
  if (s.length !== KEY_LENGTH) return null;
  for (const ch of s) if (!KEY_ALPHABET.includes(ch)) return null;
  return s;
}

/** ABCD-EFGH-JKMN-PQRS (para leerla y apuntarla). */
export function formatKey(key) {
  const k = normalizeKey(key);
  return k ? k.match(/.{4}/g).join('-') : '';
}

/** Reglas para pegar en la consola con la clave de este dispositivo. */
export function rulesForKey(template, token, key) {
  const k = normalizeKey(key);
  if (!k) throw new Error('Clave no válida');
  if (!template.includes(token)) throw new Error('Las reglas no tienen el marcador de la clave');
  return template.split(token).join(k);
}

/** Reglas del juego con esta clave (carga la copia generada solo cuando hace falta). */
export async function gameRulesForKey(key) {
  const { RULES_TEMPLATE, TEACHER_KEY_TOKEN } = await import('./rulesTemplate.js');
  return rulesForKey(RULES_TEMPLATE, TEACHER_KEY_TOKEN, key);
}
