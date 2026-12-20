// Filtro de palabras malsonantes en español (apodos, nombres de invitados, paquetes propios).
// Normaliza mayúsculas, tildes, separadores, letras repetidas y «leet» básico (4→a, 3→e, 1→i, 0→o, 5→s, 7→t).
// Dos tipos de palabra:
//   - ANYWHERE: se detecta en cualquier parte del texto (salvo dentro de palabras inocentes de ALLOWED).
//   - WHOLE: solo si aparece como palabra completa («Calculo», «Penelope» o «Torpedo» NO deben saltar).
// La ñ se conserva al normalizar para no confundir «cono» con su versión malsonante.

const ANYWHERE = [
  'puta', 'puto', 'putit', 'putill', 'puton', 'putero', 'joputa', 'hijueputa',
  'mierd', 'gilipoll', 'jilipoll', 'cabron', 'kabron', 'joder', 'jodid', 'jodete', 'coño', 'conio',
  'maricon', 'marikon', 'bollera', 'zorra', 'guarra', 'guarro', 'furcia', 'ramera',
  'idiota', 'imbecil', 'estupid', 'subnormal', 'retrasad', 'mongolo', 'anormal', 'tontolaba',
  'capullo', 'pendej', 'cojon', 'carajo', 'hostia', 'ostias', 'cagon', 'cagad', 'cagar', 'mecago',
  'follar', 'follad', 'follame', 'chupame', 'chupala', 'pajero', 'pajillero',
  'sexo', 'porno', 'violador', 'pederast', 'pedofil',
  'nazi', 'hitler', 'negrata', 'sudaca',
  'cocaina', 'droga', 'suicid', 'muerete', 'matate',
  'fuck', 'shit', 'bitch', 'nigger', 'nigga', 'asshole', 'bastard', 'whore', 'slut', 'pussy', 'dildo',
  'malparid', 'gonorrea', 'culero', 'culiao', 'weon', 'huevon', 'boludo', 'pelotudo',
];

const WHOLE = [
  'pene', 'penes', 'polla', 'pollas', 'pollon', 'picha', 'verga', 'vergas',
  'culo', 'culos', 'culazo', 'caca', 'cacas', 'kaka', 'pedo', 'pedos', 'teta', 'tetas', 'tetona',
  'chocho', 'chochito', 'coñazo', 'ojete', 'mamon', 'mamona', 'mamones', 'marica', 'maricas',
  'tonto', 'tonta', 'tontos', 'tontas', 'lerdo', 'lerda', 'puerco', 'puerca', 'vagina', 'semen',
  'ostia', 'hdp', 'ptm', 'mrd', 'wtf', 'stfu', 'xxx', 'sex', 'ass', 'dick', 'cock', 'cum',
];

// Palabras inocentes que CONTIENEN una malsonante de la lista ANYWHERE.
const ALLOWED = [
  'computa', 'computo', 'disputa', 'disputo', 'reputa', 'reputo', 'diputa', 'diputo', 'imputa', 'imputo',
  'amputa', 'amputo', 'drogueria', 'ignazi', 'nazir', 'shiitake', 'shitake',
];

const LEET = { 4: 'a', 3: 'e', 1: 'i', 0: 'o', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '€': 'e' };
const ENYE = '\u0001';
const MIN_SQUEEZED = 4; // «xxx»→«x» o «ass»→«as» comprimidas darían falsos positivos absurdos

/** minúsculas + sin tildes (conservando la ñ). */
function fold(text) {
  return String(text ?? '')
    .replace(/ñ/gi, ENYE)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll(ENYE, 'ñ');
}

const leet = (text) => text.replace(/[4310@$!€57]/g, (c) => LEET[c] ?? c);
const squeeze = (text) => text.replace(/(.)\1+/g, '$1');
const lettersOnly = (text) => text.replace(/[^a-zñ]/g, '');
const squeezedList = (words) => [...new Set(words.map(squeeze).filter((w) => w.length >= MIN_SQUEEZED))];

const ALLOWED_COMPACT = [...new Set(ALLOWED.flatMap((w) => [w, squeeze(w)]))];
const ANYWHERE_SQUEEZED = squeezedList(ANYWHERE);
const WHOLE_SET = new Set(WHOLE);
const WHOLE_SQUEEZED = new Set(squeezedList(WHOLE));

function stripAllowed(text) {
  let out = text;
  for (const word of ALLOWED_COMPACT) out = out.replaceAll(word, '·');
  return out;
}

/** Busca subcadenas malsonantes en el texto «todo junto». */
function findAnywhere(original) {
  const folded = fold(original);
  // Dos lecturas: los dígitos como letras (leet) y los dígitos ignorados.
  for (const compact of [lettersOnly(leet(folded)), lettersOnly(folded)]) {
    const raw = stripAllowed(compact);
    const hit = ANYWHERE.find((word) => raw.includes(word));
    if (hit) return hit;
    const squeezed = squeeze(compact);
    // Las listas comprimidas solo se usan si el texto tenía letras repetidas («puuuta»); así
    // «Pola» no se confunde con la forma comprimida de otra palabra.
    if (squeezed !== compact) {
      const cleaned = stripAllowed(squeezed);
      const squeezedHit = ANYWHERE_SQUEEZED.find((word) => cleaned.includes(word));
      if (squeezedHit) return squeezedHit;
    }
  }
  return null;
}

/** Busca palabras completas: separa por no-letras y por saltos minúscula→Mayúscula (camelCase). */
function findWhole(original) {
  const spaced = String(original ?? '').replace(/([a-zñáéíóúü])([A-ZÑÁÉÍÓÚÜ])/g, '$1 $2');
  for (const text of [spaced, leet(spaced)]) {
    for (const token of fold(text).split(/[^a-zñ]+/)) {
      if (!token) continue;
      if (WHOLE_SET.has(token)) return token;
      const squeezed = squeeze(token);
      if (squeezed !== token && WHOLE_SQUEEZED.has(squeezed)) return squeezed;
    }
  }
  return null;
}

/**
 * Devuelve la palabra malsonante encontrada (normalizada) o null si el texto está limpio.
 * @param {string} text
 * @returns {string|null}
 */
export function findProfanity(text) {
  return findAnywhere(text) ?? findWhole(text);
}

/** ¿El texto contiene alguna palabra malsonante? */
export const containsProfanity = (text) => findProfanity(text) !== null;

/**
 * Normalización de apodos para la unicidad: minúsculas y sin tildes («Lucía» = «lucia»).
 * La ñ se distingue de la n.
 */
export const normalizeUsername = (username) => fold(String(username).trim());
