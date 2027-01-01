// Apodo del modo Online (design/online/ARCHITECTURE.md §3.2). Lo único «personal» que llega al servidor: un apodo elegido
// en el juego (2-12 letras), nunca el nombre de verdad. Filtro ligero de palabrotas (content.online.nick.blocklist).
// Puro.

export const NICK_DEFAULTS = { minLen: 2, maxLen: 12, maxDigits: 3, blocklist: [] };
const ALLOWED = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ]+$/;

/** Limpia el apodo: sin espacios de sobra y como mucho maxLen caracteres. */
export function sanitizeNick(s, maxLen = NICK_DEFAULTS.maxLen) {
  return String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen).trim();
}

// Plegado para comparar: minúsculas, sin acentos, «leet» básico (4→a, 3→e, 1→i, 0→o, 5→s, 7→t), v→u (pvta), sin
// letras repetidas de más (caaaca) y sin espacios. Se aplica igual al apodo y a la lista, así no cambia lo que vale.
export function foldNick(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/4/g, 'a').replace(/3/g, 'e').replace(/1/g, 'i').replace(/0/g, 'o').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/v/g, 'u').replace(/[^a-zñ ]/g, '').replace(/([a-zñ])\1{2,}/g, '$1');
}

// Apodos de ejemplo: animal + número (nunca el nombre de verdad). Todos pasan nickProblem.
const NICK_ANIMALS = ['Tigre', 'León', 'Delfín', 'Águila', 'Koala', 'Panda', 'Búho', 'Lince', 'Halcón', 'Pingüino', 'Castor',
  'Nutria', 'Ardilla', 'Gacela', 'Jaguar', 'Puma', 'Foca', 'Tortuga', 'Cometa', 'Rayo', 'Dragón', 'Pulpo', 'Ballena', 'Erizo'];
/** Apodo de ejemplo al azar («Lince 27»). rnd() → [0, 1). Puro si se le pasa rnd. */
export function suggestNick(rnd = Math.random) {
  const a = NICK_ANIMALS[Math.floor(rnd() * NICK_ANIMALS.length) % NICK_ANIMALS.length];
  return `${a} ${10 + Math.floor(rnd() * 90) % 90}`;
}

/** Motivo (en español) por el que el apodo no vale, o null si vale. cfg = content.online.nick. */
export function nickProblem(s, cfg = {}) {
  const c = { ...NICK_DEFAULTS, ...(cfg || {}) };
  const nick = sanitizeNick(s, 64);
  if (nick.length < c.minLen) return `El apodo necesita al menos ${c.minLen} letras.`;
  if (nick.length > c.maxLen) return `El apodo puede tener como mucho ${c.maxLen} letras.`;
  if (nick.includes('@')) return 'El apodo no puede llevar @.';
  if (!ALLOWED.test(nick)) return 'Usa solo letras, números y espacios.';
  if ((nick.match(/[0-9]/g) || []).length > c.maxDigits) return `Como mucho ${c.maxDigits} números en el apodo.`;
  const folded = foldNick(nick);
  const words = folded.split(' ').filter(Boolean);
  const joined = folded.replace(/ /g, '');
  for (const raw of c.blocklist || []) {
    const bad = foldNick(raw).replace(/ /g, '');
    if (!bad) continue;
    // Palabras cortas: solo la palabra entera o su plural (así «Penélope» o «Pedro» valen); largas: también dentro de otra.
    const forms = [bad, `${bad}s`, `${bad}es`];
    if (bad.length <= 4 ? forms.some((f) => words.includes(f) || joined === f) : joined.includes(bad)) return 'Ese apodo no se puede usar. Elige otro.';
  }
  return null;
}
