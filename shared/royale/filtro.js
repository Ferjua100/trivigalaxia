// Filtro del chat de los clanes (design/clans/ARCHITECTURE.md §7.2). Puro. Los alumnos tienen 8 años: se bloquean
// palabrotas (también escritas con trucos: p.u.t.a, P U T 4, puuuta, put@), enlaces, correos, @usuarios, números largos
// (teléfonos), datos personales y símbolos raros. El mensaje bloqueado NO se envía y se explica con un aviso amable.
// Las reglas del servidor solo controlan longitudes y estructura: el filtro corre en el cliente (el profe ve las
// denuncias, borra mensajes y silencia; ver docs/GUIA_ONLINE.md › Clanes).
//
//   chatFilterConfig(content) → cfg        normalizeChat(texto) → texto limpio
//   chatProblem(texto, cfg) → null | { code, msg }
//   clanNameProblem(nombre, cfg) / clanDescProblem(desc, cfg) → null | texto del aviso       foldName(nombre) → clave única

export const CHAT_DEFAULTS = { maxLen: 80, nameMin: 3, nameMax: 16, nameMaxDigits: 3, descMax: 60, blocklist: [], allow: [], personal: [] };

export const CHAT_MESSAGES = {
  empty: 'Escribe algo antes de enviar.',
  long: 'Máximo 80 letras.',
  chars: 'Ese símbolo no se puede usar.',
  link: 'No se pueden enviar enlaces.',
  handle: 'No se pueden enviar correos ni nombres de usuario.',
  number: 'No se pueden enviar números largos (como teléfonos).',
  personal: 'No compartas datos personales en el chat.',
  bad: 'Ese mensaje tiene palabras que no se pueden usar. ¡Escribe algo amable!',
};

/** Emojis permitidos (todos de Emoji 12 o anteriores; nada en U+1FA70-1FAFF ni secuencias con ZWJ). */
export const CHAT_EMOJI = ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🙂', '😉', '😊', '😇', '😍', '🥳', '😎', '🤩', '😮', '😢', '😭', '😴', '🤔', '🤗',
  '👍', '👏', '🙌', '💪', '🤝', '👋', '✋', '✌', '🙏', '❤', '💙', '💚', '💛', '💜', '🧡', '⭐', '🌟', '✨', '🔥', '🏆', '🎉', '🎊', '👑', '⚡',
  '🛡', '⚔', '🃏', '🎯', '🎁', '🌈', '☀', '🌙', '💯', '⚽', '🎮', '🐱', '🐶', '🦁', '🐯', '🐼', '🦊', '🐸', '🐵', '🦄', '🐉', '🍕', '🍦', '🍪'];
const EMOJI_SET = new Set(CHAT_EMOJI.map((e) => e.codePointAt(0)));
const VS16 = 0xfe0f;

const ALLOWED_CHAR = /[\p{L}\p{N} .,;:¡!¿?()'"\-+=×÷*/%…ºª]/u;
const ZW_RANGES = [[0x00, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x2064], [0xfeff, 0xfeff]];
const ZERO_WIDTH = new RegExp(`[${ZW_RANGES.map(([a, b]) => String.fromCharCode(a) + (b > a ? `-${String.fromCharCode(b)}` : '')).join('')}]`, 'g');

/** Limpia: NFC, sin caracteres de control ni invisibles, espacios simples, sin espacios al principio/final. */
export function cleanChat(s) {
  return String(s ?? '').normalize('NFC').replace(ZERO_WIDTH, '').replace(/\s+/g, ' ').trim();
}

/** Limpia y normaliza (no bloquea): más de 3 caracteres iguales seguidos → 3 (salvo cifras); MAYÚSCULAS a gritos → minúsculas. */
export function normalizeChat(s) {
  let t = cleanChat(s).replace(/(\D)\1{3,}/gu, '$1$1$1');
  const letters = t.match(/\p{L}/gu) || [];
  const upper = letters.filter((c) => c !== c.toLowerCase() && c === c.toUpperCase()).length;
  if (letters.length > 10 && upper / letters.length > 0.7) {
    t = t.toLowerCase();
    t = t.replace(/\p{L}/u, (c) => c.toUpperCase());
  }
  return t;
}

const stripMarks = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');

// Letras de otros alfabetos que parecen latinas (рuta con «р» cirílica, ρuta con «ρ» griega…). Solo para COMPROBAR: el
// mensaje se envía tal cual lo escribió el alumno.
const CONFUSABLE = {
  а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ї: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ԛ: 'q', ԝ: 'w', ь: 'b', п: 'n', г: 'r', и: 'u', л: 'n', з: '3', ч: '4',
  α: 'a', β: 'b', γ: 'y', δ: 'd', ε: 'e', ζ: 'z', η: 'n', ι: 'i', κ: 'k', μ: 'u', ν: 'v', ο: 'o', π: 'n', ρ: 'p', σ: 'o', ς: 's', τ: 't', υ: 'u', φ: 'f', χ: 'x', ω: 'w',
  ı: 'i', ɑ: 'a', ɡ: 'g', ɩ: 'i', ʀ: 'r', ᴀ: 'a', ʙ: 'b', ᴄ: 'c', ᴅ: 'd', ᴇ: 'e', ɢ: 'g', ʜ: 'h', ɪ: 'i', ᴊ: 'j', ᴋ: 'k', ʟ: 'l', ᴍ: 'm', ɴ: 'n', ᴏ: 'o', ᴘ: 'p', ꜱ: 's', ᴛ: 't', ᴜ: 'u', ᴠ: 'v', ᴡ: 'w', ʏ: 'y', ᴢ: 'z',
};
/**
 * «Esqueleto» para comprobar: NFKC (letras y cifras de ancho completo ｐｕｔａ / ６１２, en círculo ⓟ… → normales) y las
 * letras de otros alfabetos que parecen latinas → latinas.
 */
export function skeleton(s) {
  return [...String(s ?? '').normalize('NFKC').toLowerCase()].map((c) => CONFUSABLE[c] ?? c).join('');
}
const LEET = { 4: 'a', 3: 'e', 1: 'i', 0: 'o', 5: 's', 7: 't', '@': 'a', $: 's' };

/**
 * Pliega UNA palabra para comparar con la lista: minúsculas, sin acentos (ñ → n), «leet» (4 → a, 3 → e, 1 → i, 0 → o,
 * 5 → s, 7 → t, @ → a, $ → s), ph → f, k → c, h muda fuera (salvo en «ch»), v → u, vocales repetidas → una,
 * consonantes repetidas 3+ → 2, ll → y. Se aplica igual al mensaje y a la lista (así no cambia lo que vale).
 */
export function foldChat(w) {
  let s = stripMarks(String(w ?? '').toLowerCase()).replace(/[431057@$]/g, (c) => LEET[c] ?? c);
  s = s.replace(/ph/g, 'f').replace(/k/g, 'c').replace(/(^|[^c])h/g, '$1').replace(/v/g, 'u').replace(/[^a-z]/g, '');
  s = s.replace(/([aeiou])\1+/g, '$1').replace(/([b-df-hj-np-tv-z])\1{2,}/g, '$1$1').replace(/ll/g, 'y');
  return s;
}

const tokensOf = (s) => String(s ?? '').match(/[\p{L}\p{N}@$]+/gu) || [];

/** Configuración del filtro a partir del contenido (clans.chat + la lista de apodos de Online). */
export function chatFilterConfig(content) {
  const cl = content?.clans || {};
  const ch = cl.chat || {};
  return {
    maxLen: ch.maxLen ?? CHAT_DEFAULTS.maxLen,
    nameMin: cl.name?.minLen ?? CHAT_DEFAULTS.nameMin,
    nameMax: cl.name?.maxLen ?? CHAT_DEFAULTS.nameMax,
    nameMaxDigits: cl.name?.maxDigits ?? CHAT_DEFAULTS.nameMaxDigits,
    descMax: cl.descMaxLen ?? CHAT_DEFAULTS.descMax,
    blocklist: [...new Set([...(content?.online?.nick?.blocklist || []), ...(ch.blocklist || [])])],
    allow: ch.allow || [],
    personal: ch.personal || [],
  };
}

const COMPILED = new WeakMap();
function compiled(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : CHAT_DEFAULTS;
  let k = COMPILED.get(c);
  if (k) return k;
  const short = new Set(); const long = [];
  for (const raw of c.blocklist || []) {
    const f = tokensOf(raw).map(foldChat).join('');
    if (!f) continue;
    if (f.length <= 4) {
      // la palabra, su plural y sus diminutivos/aumentativos (puto → putos, putito, putaza…)
      const stems = /[aeiou]$/.test(f) ? [f, f.slice(0, -1)] : [f];
      for (const st of stems) for (const suf of ['', 's', 'es', 'ito', 'ita', 'itos', 'itas', 'azo', 'aza', 'ote', 'ota']) short.add(foldChat(st + suf));
      short.delete(stems[1]);   // la raíz sola (put, cac…) no
      short.add(f);
    }
    else long.push(f);
  }
  const allow = new Set((c.allow || []).map(foldChat).filter(Boolean));
  const personal = (c.personal || []).map((p) => tokensOf(stripMarks(p.toLowerCase())).join(' ')).filter(Boolean);
  k = { short, long, allow, personal, cfg: { ...CHAT_DEFAULTS, ...c } };
  COMPILED.set(c, k);
  return k;
}

/** ¿Tiene palabras de la lista? (tres vistas: palabras, todo junto y letras sueltas seguidas). */
export function hasBadWords(text, cfg) {
  const k = compiled(cfg);
  const toks = tokensOf(text);
  const words = toks.map(foldChat).filter(Boolean);
  if (words.some((w) => k.short.has(w))) return true;
  const joinedAll = words.join('');
  if (k.short.has(joinedAll)) return true;
  // letras sueltas seguidas (p u t a, p.u.t.a, p-u-t-a)
  const runs = []; let cur = '';
  for (const w of words) { if (w.length === 1) cur += w; else { if (cur.length > 1) runs.push(cur); cur = ''; } }
  if (cur.length > 1) runs.push(cur);
  for (const r of runs) {
    if (k.short.has(r)) return true;
    for (const bad of k.short) if (bad.length >= 3 && r.includes(bad) && r.length <= bad.length + 2) return true;
    if (k.long.some((bad) => r.includes(bad))) return true;
  }
  const joined = words.filter((w) => !k.allow.has(w)).join('');
  return k.long.some((bad) => joined.includes(bad));
}

const TLD_DOT = '(com|es|net|org|io|gg|ly|me|tv|app|xyz|info|eu|co|cat|online|site|fun|top|club|shop|store|live|link|ws|us|uk|fr|it|de|pt|ar|mx|cl|gl|games|game|win|vip|biz|pro|dev)';
const TLD_WORD = '(com|net|org|io|gg|app|xyz|info|es|fun|online|site)';
// Palabras que van delante de «punto» en una frase normal («el punto es que…»): ahí «punto es» no es un enlace.
const NOT_DOMAIN = new Set(['el', 'un', 'este', 'ese', 'aquel', 'mi', 'tu', 'su', 'del', 'al', 'cada', 'otro', 'buen', 'mal', 'primer', 'ultimo', 'un', 'y', 'o', 'que', 'en', 'de', 'a', 'medio']);
const SOCIAL = /\b(ig|insta|instagram|tiktok|tik tok|youtube|yt|discord|snap|snapchat|whatsapp|wasap|wassap|guasap|wsp|telegram|roblox|email|e mail|mail|correo|gmail|hotmail|outlook|facebook|fb|twitch|twitter|fortnite|free fire|freefire|minecraft|brawl stars|brawlstars|among us|steam|xbox|playstation|psn|epic games|tinyurl|tiny url|kick|threads)\b/;
const NUM_WORDS = new Set(['cero', 'uno', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']);

function hasLink(t) {
  const low = stripMarks(t.toLowerCase());
  if (/https?\s*:|:\/\/|\bwww\b|www\./.test(low)) return true;
  const letters = low.replace(/[^a-z]/g, '');
  if (letters.includes('www') || letters.includes('http')) return true;
  if (new RegExp(`[a-z0-9-]{2,}\\.${TLD_DOT}\\b`).test(low)) return true;
  if (new RegExp(`[a-z0-9-]{2,}\\s*\\.\\s*(c\\s*o\\s*m|n\\s*e\\s*t|o\\s*r\\s*g)\\b`).test(low)) return true;
  // «pepe,com», «juegos(punto)com», «juegos [punto] com»
  if (/[a-z0-9-]{2,}\s*,\s*(com|net|org)\b/.test(low)) return true;
  if (new RegExp(`[a-z0-9-]{2,}\\s*[([{]\\s*(punto|dot)\\s*[)\\]}]\\s*${TLD_WORD}\\b`).test(low)) return true;
  // «miweb punto es» / «pepe dot com» (salvo «el punto es que…»)
  for (const m of low.matchAll(new RegExp(`([a-z0-9-]{2,})\\s+(punto|dot)\\s+${TLD_WORD}\\b`, 'g'))) if (!NOT_DOMAIN.has(m[1])) return true;
  return false;
}

function hasHandle(t) {
  const low = stripMarks(t.toLowerCase());
  if (low.includes('@') || /#\w/.test(low) || /\barroba\b/.test(low)) return true;
  return SOCIAL.test(tokensOf(low).join(' '));
}

// Un número redondo de 5-6 cifras («12000 de oro», «100000 puntos») no es un teléfono.
const ROUND = /^\d{2,3}000$/;
/**
 * ¿Hay un número largo (como un teléfono)? Se juntan los trozos de cifras separados SOLO por espacios, puntos, guiones o
 * paréntesis («612 34 56 78», «612.345.678»); una operación o una lista los separa («10 x 10 = 100», «10, 20, 30»).
 * También cuenta cifras escritas con palabras («seis uno dos tres cuatro»).
 */
function hasLongNumber(t) {
  const low = stripMarks(t.toLowerCase());
  const joined = low.replace(/(\d)[ .\-()]+(?=\(?\d)/g, '$1');
  for (const m of joined.match(/\d{5,}/g) || []) if (!ROUND.test(m)) return true;
  // Palabras y cifras sueltas seguidas (un operador, una coma o una palabra cualquiera cortan la cuenta).
  let run = 0;
  for (const w of low.split(/([^\p{L}\p{N}]+)/u)) {
    if (!w) continue;
    if (/^\d+$/.test(w)) run += w.length;
    else if (NUM_WORDS.has(w)) run += 1;
    else if (/^[ .\-()]+$/.test(w)) continue;   // separador «de teléfono»
    else run = 0;
    if (run >= 5 && !ROUND.test(w)) return true;
  }
  return false;
}

/** Palabras tapadas con asteriscos (p*t*, m**rda) o «hijo de p…». */
function hasMaskedBadWord(t) {
  const low = stripMarks(t.toLowerCase());
  if (/\p{L}\*+(\p{L}|\*|$|\s)/u.test(low)) return true;
  return /\bhij[oa]s? de (una? )?(p|pu|put\p{L}*)\b/u.test(low);
}

function hasPersonal(t, k) {
  const words = ` ${tokensOf(stripMarks(t.toLowerCase())).join(' ')} `;
  return k.personal.some((p) => words.includes(` ${p} `));
}

/** ¿Solo letras, números, puntuación normal y los emojis permitidos? */
export function allowedChars(t) {
  for (const ch of t) {
    const cp = ch.codePointAt(0);
    if (ALLOWED_CHAR.test(ch) || EMOJI_SET.has(cp) || cp === VS16) continue;
    return false;
  }
  return true;
}

const problem = (code, msg = CHAT_MESSAGES[code]) => ({ code, msg });

/** Motivo por el que un mensaje NO se puede enviar (o null si se puede). El texto se normaliza antes. */
export function chatProblem(text, cfg = CHAT_DEFAULTS) {
  const k = compiled(cfg);
  const raw = normalizeChat(text);
  if (!raw) return problem('empty');
  if ([...raw].length > k.cfg.maxLen) return problem('long', `Máximo ${k.cfg.maxLen} letras.`);
  const t = skeleton(raw);   // ｐｕｔａ, рuta, ６１２… se comprueban como puta, 612…
  if (hasLink(t)) return problem('link');
  if (hasHandle(t)) return problem('handle');
  if (hasLongNumber(t)) return problem('number');
  if (hasPersonal(t, k)) return problem('personal');
  if (!allowedChars(raw)) return problem('chars');
  if (hasMaskedBadWord(t) || hasBadWords(t, cfg) || hasBadWords(raw, cfg)) return problem('bad');
  return null;
}

/** Clave única del nombre de un clan («Los Pumas», «los  pumas» y «L0s Pumas» → «lospumas»). Solo [a-z0-9]. */
export function foldName(s) {
  return stripMarks(String(s ?? '').toLowerCase()).replace(/[013457]/g, (c) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[c] ?? c)
    .replace(/[^a-z0-9]/g, '').replace(/([a-z])\1+/g, '$1').slice(0, 16);
}

/** Aviso (en español) si el nombre del clan no vale, o null. */
export function clanNameProblem(s, cfg = CHAT_DEFAULTS) {
  const k = compiled(cfg); const c = k.cfg;
  const name = cleanChat(s);
  if ([...name].length < c.nameMin || foldName(name).length < c.nameMin) return `El nombre necesita al menos ${c.nameMin} letras.`;
  if ([...name].length > c.nameMax) return `El nombre puede tener como mucho ${c.nameMax} letras.`;
  if (!/^[\p{L}\p{N} ]+$/u.test(name)) return 'Usa solo letras, números y espacios.';
  if ((name.match(/\p{N}/gu) || []).length > c.nameMaxDigits) return `Como mucho ${c.nameMaxDigits} números en el nombre.`;
  const sk = skeleton(name);
  if (hasLink(sk) || hasHandle(sk) || hasLongNumber(sk) || hasPersonal(sk, k) || hasBadWords(sk, cfg) || hasBadWords(name, cfg)) return 'Ese nombre no se puede usar. Elige otro.';
  return null;
}

/** Aviso si la descripción no vale (0-60 letras con el filtro completo del chat), o null. */
export function clanDescProblem(s, cfg = CHAT_DEFAULTS) {
  const k = compiled(cfg);
  const d = normalizeChat(s);
  if (!d) return null;
  if ([...d].length > k.cfg.descMax) return `La descripción puede tener como mucho ${k.cfg.descMax} letras.`;
  const p = chatProblem(d, { ...cfg, maxLen: k.cfg.descMax });
  return p ? p.msg : null;
}
