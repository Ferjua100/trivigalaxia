// Código de clase del modo Online (6 caracteres, lo crea el profe). Sin letras ni números que se confundan (I, L, O, 0, 1).
// Puro.
export const CLASS_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CLASS_CODE_LENGTH = 6;
export const CLASS_CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;

/** Código nuevo. rng: () → [0,1) (por defecto, aleatorio criptográfico si existe). */
export function generateClassCode(rng = null) {
  const pick = rng || (() => {
    const c = globalThis.crypto;
    if (c?.getRandomValues) { const a = new Uint32Array(1); c.getRandomValues(a); return a[0] / 4294967296; }
    return Math.random();
  });
  let s = '';
  for (let i = 0; i < CLASS_CODE_LENGTH; i++) s += CLASS_CODE_ALPHABET[Math.floor(pick() * CLASS_CODE_ALPHABET.length)];
  return s;
}
/** Mayúsculas y sin espacios ni guiones («ab3 k-7q» → «AB3K7Q»). */
export function normalizeClassCode(s) { return String(s ?? '').toUpperCase().replace(/[\s\-_.]/g, ''); }
export function isClassCode(s) { return CLASS_CODE_RE.test(String(s ?? '')); }
