// Filtro de palabras malsonantes en español (apodos, nombres de invitados, paquetes propios).
// Normaliza mayúsculas, tildes, separadores, letras repetidas y «leet» básico (4→a, 3→e, 1→i, 0→o, 5→s, 7→t).
// También lee como latinas las letras que se disfrazan de ellas: ancho completo y negritas matemáticas
// (NFKC) y las gemelas cirílicas y griegas más habituales («рuta» con р cirílica = «puta»), y las
// letras tapadas con «*» («p*ta»). Para frases, findSplitProfanity() junta palabras partidas («mi erda»).
// Tres tipos de palabra:
//   - ANYWHERE: se detecta en cualquier parte del texto (salvo dentro de palabras inocentes de ALLOWED).
//   - WHOLE: solo si aparece como palabra completa («Calculo», «Penelope» o «Torpedo» NO deben saltar).
//   - PREFIX: palabras de WHOLE que además saltan al EMPEZAR una palabra («pollagorda», «tetasgrandes»),
//     salvo las inocentes de PREFIX_ALLOWED («Penelope», «penetrar», «culombio»).
// La ñ se conserva al normalizar para no confundir «cono» con su versión malsonante.

const ANYWHERE = [
  'puta', 'puto', 'putit', 'putill', 'puton', 'putero', 'joputa', 'hijueputa',
  'mierd', 'gilipol', 'jilipol', 'gilipoy', 'jilipoy', 'cabron', 'kabron', 'joder', 'jodid', 'jodete', 'coño', 'conio',
  'maricon', 'marikon', 'bollera', 'zorra', 'guarra', 'guarro', 'furcia', 'ramera',
  'idiota', 'imbecil', 'estupid', 'subnormal', 'retrasad', 'mongolo', 'anormal', 'tontolaba',
  'capullo', 'pendej', 'cojon', 'carajo', 'hostia', 'ostias', 'cagon', 'cagad', 'cagar', 'mecago',
  'follar', 'follad', 'follame', 'follando', 'tefollo', 'chupame', 'chupala', 'pajero', 'pajillero', 'hacerpajas',
  'chupapolla', 'comepolla', 'soplapolla', 'mamapolla', 'lameculo', 'caraculo',
  'sexo', 'porno', 'pornhub', 'violador', 'violacion', 'pederast', 'pedofil', 'tevoyamatar', 'cagoendios',
  'nazi', 'hitler', 'negrata', 'sudaca',
  'cocaina', 'droga', 'suicid', 'muerete', 'matate',
  'fuck', 'fvck', 'pvta', 'pvto', 'bigdick', 'shit', 'bitch', 'nigger', 'nigga', 'asshole', 'bastard', 'whore', 'slut', 'pussy', 'dildo',
  'malparid', 'gonorrea', 'culero', 'culiao', 'weon', 'huevon', 'boludo', 'pelotudo',
];

const WHOLE = [
  'pene', 'penes', 'polla', 'pollas', 'pollon', 'picha', 'verga', 'vergas',
  'culo', 'culos', 'culazo', 'caca', 'cacas', 'kaka', 'pedo', 'pedos', 'teta', 'tetas', 'tetona',
  'chocho', 'chochito', 'coñazo', 'ojete', 'mamon', 'mamona', 'mamones', 'marica', 'maricas',
  'tonto', 'tonta', 'tontos', 'tontas', 'lerdo', 'lerda', 'puerco', 'puerca', 'vagina', 'semen',
  'ostia', 'hdp', 'ptm', 'mrd', 'wtf', 'stfu', 'xxx', 'sex', 'ass', 'dick', 'cock', 'cum',
  'mamada', 'mamadas', 'comemela', 'violar', 'violada', 'violado', 'teviolo', 'porn', 'penis', 'fuk', 'fck', 'kys',
];

// Palabras de WHOLE que también saltan al principio de otra («pollagorda», «culogordo», «tontodelculo»).
const PREFIX = ['polla', 'tetas', 'pene', 'culo', 'tonto', 'porn'];
// Palabras inocentes que EMPIEZAN por una de PREFIX.
const PREFIX_ALLOWED = ['pollada', 'pollastr', 'pollanc', 'penel', 'penetr', 'culomb', 'culot'];

// Palabras inocentes que CONTIENEN una malsonante de la lista ANYWHERE.
const ALLOWED = [
  'computa', 'computo', 'disputa', 'disputo', 'reputa', 'reputo', 'diputa', 'diputo', 'imputa', 'imputo',
  'amputa', 'amputo', 'decagon', 'glucagon', 'drogueria', 'ignazi', 'nazir', 'shiitake', 'shitake', 'follon',
];

const LEET = { 4: 'a', 3: 'e', 1: 'i', 0: 'o', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '€': 'e' };
const ENYE = '\u0001';
const MIN_SQUEEZED = 4; // «xxx»→«x» o «ass»→«as» comprimidas darían falsos positivos absurdos

// Gemelas cirílicas y griegas de letras latinas (mayúsculas y minúsculas, para no romper el camelCase).
const LOOKALIKES = {
  а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
  і: 'i', ї: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l', ԛ: 'q', ԝ: 'w', ү: 'y',
  А: 'A', В: 'B', Е: 'E', Ё: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X',
  І: 'I', Ї: 'I', Ј: 'J', Ѕ: 'S', Ԁ: 'D', Һ: 'H', Ӏ: 'I', Ү: 'Y',
  α: 'a', β: 'b', γ: 'y', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w',
  Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X',
};
const LOOKALIKE_RE = new RegExp(`[${Object.keys(LOOKALIKES).join('')}]`, 'g');

/** Letras disfrazadas → latinas: NFKC («ｐｕｔａ», «𝐩𝐮𝐭𝐚» → «puta») y gemelas cirílicas/griegas. */
const latinize = (text) => String(text ?? '').normalize('NFKC').replace(LOOKALIKE_RE, (c) => LOOKALIKES[c]);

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
const badPrefix = (token) => PREFIX.find((word) => token.length > word.length && token.startsWith(word) && !PREFIX_ALLOWED.some((ok) => token.startsWith(ok)));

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
      const prefix = badPrefix(token);
      if (prefix) return prefix;
      const squeezed = squeeze(token);
      if (squeezed !== token && WHOLE_SQUEEZED.has(squeezed)) return squeezed;
    }
  }
  return null;
}

// Letras tapadas con «*» («p*ta», «m*erda», «c*lo»): el asterisco vale por una letra cualquiera.
// Solo en palabras de 4 letras o más y con pocos asteriscos (1, o 2 en las largas), para no leer
// palabrotas en cuentas como «3*4» o en un «*» suelto de una nota.
const MASK = '*';
const maxMasked = (word) => Math.max(1, Math.floor((word.length - 1) / 3));
const MASKABLE_ANYWHERE = ANYWHERE.filter((word) => word.length >= 4);
const MASKABLE_WHOLE = WHOLE.filter((word) => word.length >= 4);

function maskedMatch(text, word) {
  let masked = 0;
  for (let i = 0; i < word.length; i++) {
    if (text[i] === MASK) masked++;
    else if (text[i] !== word[i]) return false;
  }
  return masked > 0 && masked <= maxMasked(word);
}

/** Busca palabras malsonantes con alguna letra tapada por «*». */
function findMasked(original) {
  if (!String(original ?? '').includes(MASK)) return null;
  const folded = fold(original);
  for (const reading of [leet(folded), folded]) {
    const compact = reading.replace(/[^a-zñ*]/g, '');
    for (const word of MASKABLE_ANYWHERE) {
      for (let i = 0; i + word.length <= compact.length; i++) if (maskedMatch(compact.slice(i, i + word.length), word)) return word;
    }
    for (const token of reading.split(/[^a-zñ*]+/)) {
      if (!token.includes(MASK)) continue;
      const hit = MASKABLE_WHOLE.find((word) => word.length === token.length && maskedMatch(token, word));
      if (hit) return hit;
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
  const latin = latinize(text);
  return findAnywhere(latin) ?? findWhole(latin) ?? findMasked(latin);
}

// Palabras malsonantes partidas en dos palabras seguidas («mi erda», «su bnormal», «pu.ta»). Para no
// inventarlas entre palabras normales solo cuenta si la palabrota EMPIEZA justo al principio de la
// primera palabra (así «vaca garrapata» o «es exótico» no saltan) y la primera tiene 2 letras o más.
// Cortes en los que las dos mitades son palabras normales («por no», «cara joven», «put on»): no cuentan.
const SPLIT_IGNORED = new Set([
  'por|porno', 'cara|carajo', 'cojo|cojon', 'huevo|huevon', 'viola|violador', 'negra|negrata', 'mata|matate',
  'muere|muerete', 'suda|sudaca', 'retrasa|retrasad', 'pen|pendej', 'bit|bitch', 'who|whore', 'we|weon',
  'put|puta', 'put|puto', 'put|putit', 'put|putill', 'put|puton', 'put|putero',
]);
const SPLIT_ROOTS = ANYWHERE.filter((word) => word.length >= 4);

/**
 * Palabra malsonante repartida entre dos palabras seguidas de una frase, o null. Pensado para textos
 * que se revisan palabra a palabra (paquetes propios): `words` son las palabras en orden; una cadena
 * vacía corta la secuencia (p. ej. una cuenta como «53x0» entre medias).
 * @param {string[]} words
 * @returns {string|null}
 */
export function findSplitProfanity(words) {
  const readings = words.map((word) => {
    const folded = fold(latinize(word));
    return [lettersOnly(leet(folded)), lettersOnly(folded)];
  });
  for (let i = 0; i + 1 < readings.length; i++) {
    for (let r = 0; r < 2; r++) {
      const first = readings[i][r];
      const second = readings[i + 1][r];
      if (first.length < 2 || !second) continue;
      const joined = first + second;
      const hit = SPLIT_ROOTS.find((root) => root.length > first.length && joined.startsWith(root) && !SPLIT_IGNORED.has(`${first}|${root}`));
      if (hit) return hit;
    }
  }
  return null;
}

/** ¿El texto contiene alguna palabra malsonante? */
export const containsProfanity = (text) => findProfanity(text) !== null;

// ── Frases ──────────────────────────────────────────────────────────────────────────────────────
// Fichas que son solo cuentas («53x0», «5+3=8»): el filtro lee los dígitos como letras y daría falsos positivos.
const ARITHMETIC = /^[\d.,+\-x×*÷/=:()%<>^]+$/i;
const WORD_BREAK = /[\s,;.:¿?¡()«»"“”…/\\–—]+/u;

/**
 * Palabra malsonante dentro de una FRASE, o null. findProfanity() está pensado para apodos (junta
 * todo el texto), y en una frase eso inventa palabrotas entre palabras («es exótico», «vaca
 * garrapata»): aquí se mira palabra a palabra. Las letras sueltas seguidas («p u t a») se juntan, y
 * las palabrotas partidas entre dos palabras («mi erda», «pu.ta») se buscan con findSplitProfanity.
 * @param {string} text
 * @returns {string|null}
 */
export function findBadWord(text) {
  const tokens = String(text).split(WORD_BREAK).map((token) => token.replace(/^[!'-]+|[!'-]+$/g, '')).filter(Boolean);
  const words = [];
  let spelled = '';
  for (const token of tokens) {
    if ([...token].length === 1 && /\p{L}/u.test(token)) { spelled += token; continue; }
    if (spelled) { words.push(spelled); spelled = ''; }
    words.push(token);
  }
  if (spelled) words.push(spelled);
  for (const word of words) {
    if (ARITHMETIC.test(word)) continue;
    const hit = findProfanity(word);
    if (hit) return hit;
  }
  // Palabrotas partidas por un espacio o un signo («mi erda», «pu.ta»). Las cuentas cortan la secuencia.
  return findSplitProfanity(words.map((word) => (ARITHMETIC.test(word) ? '' : word)));
}

// ── Apodos y nombres de invitado ────────────────────────────────────────────────────────────────
// Un nombre se ve en las clasificaciones, en la pizarra de la clase y en el móvil de los compañeros.
// Por eso, además de las palabrotas de arriba, findNameProfanity():
//   1. Lee los disfraces de sonido: «k»/«q» por «c» («Kulo»), «v» por «b» («Kavron»), «y» por «ll»
//      («Kapuyo»), «j» por «g» («Jili») y la «k» de los mensajes que vale por «ca» («Kbron» = cabrón).
//   2. Veta, solo en nombres, las burlas típicas del patio (físico, origen, «pringado»...) y palabras
//      que en un texto son inocentes pero en un nombre no («Cono», «Mariquita»). En los paquetes de
//      preguntas siguen valiendo: «el cono tiene una base».
//   3. Mira esas burlas también pegadas a un nombre («Lucía Gorda», «LuciaGorda», «luciagorda»).
const NAME_WHOLE = [
  'gili', 'gilis', 'cono', 'conos', 'mariquita', 'mariquitas', 'mariposon', 'nenaza', 'nenazas',
  'gordo', 'gorda', 'gordos', 'gordas', 'gordito', 'gordita', 'gorditos', 'gorditas', 'gordi', 'fofo', 'fofa',
  'feo', 'fea', 'feos', 'feas', 'feucho', 'feucha', 'asco', 'asqueroso', 'asquerosa', 'asquerosos', 'asquerosas',
  'cerdo', 'cerda', 'cerdos', 'cerdas', 'marrano', 'marrana', 'marranos', 'marranas', 'cochino', 'cochina',
  'meon', 'meona', 'meones', 'meonas', 'pedorro', 'pedorra', 'mocoso', 'mocosa', 'piojoso', 'piojosa',
  'apestoso', 'apestosa', 'pestoso', 'pestosa', 'pringado', 'pringada', 'pringados', 'pringao', 'pringa',
  'pardillo', 'pardilla', 'perdedor', 'perdedora', 'loser', 'paleto', 'paletos', 'cateto', 'cateta',
  'bobo', 'boba', 'memo', 'mema', 'zoquete', 'zopenco', 'zopenca', 'torpe', 'inutil', 'tarado', 'tarada',
  'lloron', 'llorona', 'llorica', 'chivato', 'chivata', 'moro', 'moros', 'moraco', 'moraca', 'panchito', 'panchita',
  'enano', 'enana', 'cuatroojos', 'gafotas', 'orejon', 'orejona', 'orejotas', 'narizotas', 'narigon', 'narigona',
  'bizco', 'bizca', 'dientudo', 'dientuda',
];
// Raíces que cuentan al principio o al final de una palabra, o del nombre escrito todo junto.
const NAME_STEMS = ['gordo', 'gorda', 'gordinfl', 'asquero', 'apestos', 'marran', 'pringad', 'pringao', 'cerdo', 'cerda', 'mongolic'];
// Nombres inocentes que empiezan o acaban por una de esas raíces.
const NAME_STEM_ALLOWED = ['gordon', 'gordana', 'cerdanya', 'cerdaña', 'lacerda'];

/** Lectura «por el sonido» de un texto ya plegado (solo a-z y ñ). */
function phonetic(text) {
  return text
    .replaceAll('ch', '\u0002')
    .replace(/qu(?=[ei])/g, 'k')
    .replace(/c(?![ei])/g, 'k')
    .replace(/q/g, 'k')
    .replace(/g(?=[ei])/g, 'j')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/k+/g, 'k')
    .replaceAll('\u0002', 'ch');
}
/** La «k» o la «q» delante de consonante se leen «ka»/«ku», como en los mensajes («Kbron», «Qlo»). */
const smsReading = (text) => text.replace(/k(?![aeiouy]|$)/g, 'ka').replace(/q(?![aeiouy]|$)/g, 'ku');
const readingsOf = (word) => [...new Set([phonetic(word), phonetic(smsReading(word)), smsReading(phonetic(word))])];

const phoneticList = (words) => [...new Set(words.map(phonetic))];
const WHOLE_PHONETIC = new Set(phoneticList(WHOLE));
const NAME_WHOLE_PHONETIC = new Set(phoneticList([...WHOLE, ...NAME_WHOLE]));
const NAME_WHOLE_SQUEEZED = new Set(squeezedList([...NAME_WHOLE_PHONETIC]));
const NAME_PREFIX_PHONETIC = phoneticList(PREFIX);
const NAME_PREFIX_ALLOWED = phoneticList(PREFIX_ALLOWED);
const NAME_ANYWHERE_PHONETIC = phoneticList(ANYWHERE).filter((word) => word.length >= 4);
const NAME_ALLOWED_PHONETIC = phoneticList(ALLOWED_COMPACT);
const NAME_STEMS_PHONETIC = phoneticList(NAME_STEMS);
const NAME_STEM_ALLOWED_PHONETIC = phoneticList(NAME_STEM_ALLOWED);

function stemOf(word) {
  if (NAME_STEM_ALLOWED_PHONETIC.some((ok) => word.startsWith(ok) || word.endsWith(ok))) return null;
  return NAME_STEMS_PHONETIC.find((stem) => word.startsWith(stem) || word.endsWith(stem)) ?? null;
}

function findNameWord(word) {
  if (NAME_WHOLE_PHONETIC.has(word)) return word;
  const squeezed = squeeze(word);
  if (squeezed !== word && NAME_WHOLE_SQUEEZED.has(squeezed)) return squeezed;
  const prefix = NAME_PREFIX_PHONETIC.find((p) => word.length > p.length && word.startsWith(p) && !NAME_PREFIX_ALLOWED.some((ok) => word.startsWith(ok)));
  return prefix ?? stemOf(word) ?? (squeezed !== word ? stemOf(squeezed) : null);
}

/** Palabrota de las de siempre (sin las burlas) escrita como suena: «kulo», «kbron», «pvta». `word` es UNA palabra. */
function findDisguised(word) {
  for (const reading of readingsOf(lettersOnly(fold(leet(latinize(word)))))) {
    const prefix = NAME_PREFIX_PHONETIC.find((bad) => reading.startsWith(bad) && !NAME_PREFIX_ALLOWED.some((ok) => reading.startsWith(ok)));
    if (WHOLE_PHONETIC.has(reading) || prefix) return prefix ?? reading;
    const raw = NAME_ALLOWED_PHONETIC.reduce((text, ok) => text.replaceAll(ok, '·'), reading);
    const hit = NAME_ANYWHERE_PHONETIC.find((bad) => raw.includes(bad));
    if (hit) return hit;
  }
  return null;
}

/**
 * Palabrota en lo que un alumno ha escrito como respuesta, o null. Más permisivo que el de los apodos, para que el profe vea el
 * fallo de verdad: «cono», «cerdo» o «455» son respuestas normales. Los disfraces («kulo») sí cuentan.
 * @param {string} text
 * @returns {string|null}
 */
export function findAnswerProfanity(text) {
  const words = String(text).split(WORD_BREAK).filter((word) => /\p{L}/u.test(word));
  return findBadWord(text) ?? words.map(findDisguised).find(Boolean) ?? null;
}

/**
 * Como findProfanity(), pero más estricto, para apodos y nombres de invitado (ver arriba).
 * No usar en textos largos (preguntas, títulos): ahí «cono» o «moro» son palabras normales.
 * @param {string} text
 * @returns {string|null}
 */
export function findNameProfanity(text) {
  const base = findProfanity(text);
  if (base) return base;
  const latin = latinize(text);
  const spaced = latin.replace(/([a-zñáéíóúü])([A-ZÑÁÉÍÓÚÜ])/g, '$1 $2');
  for (const reading of [spaced, leet(spaced)]) {
    const folded = fold(reading);
    // Palabra a palabra (y por separado las de un nombre en camelCase).
    for (const token of folded.split(/[^a-zñ]+/)) {
      if (!token) continue;
      for (const word of readingsOf(token)) {
        const hit = findNameWord(word);
        if (hit) return hit;
      }
    }
    // Y el nombre todo junto: «luciagorda», «kbr0n» o «Ka Bron».
    const compact = lettersOnly(folded);
    if (!compact) continue;
    for (const word of readingsOf(compact)) {
      const stem = stemOf(word);
      if (stem) return stem;
      let raw = word;
      for (const ok of NAME_ALLOWED_PHONETIC) raw = raw.replaceAll(ok, '·');
      const hit = NAME_ANYWHERE_PHONETIC.find((bad) => raw.includes(bad));
      if (hit) return hit;
    }
  }
  return null;
}

/** ¿El apodo o nombre de invitado lleva palabrotas o burlas? */
export const nameHasProfanity = (text) => findNameProfanity(text) !== null;

/**
 * Normalización de apodos para la unicidad: minúsculas y sin tildes («Lucía» = «lucia»).
 * La ñ se distingue de la n.
 */
export const normalizeUsername = (username) => fold(String(username).trim());
