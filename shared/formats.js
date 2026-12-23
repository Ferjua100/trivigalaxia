// Formatos nuevos de pregunta: unir, ordenar y escribir (docs/FORMATOS.md §2). La ÚNICA fuente de estas reglas para el
// servidor, el cliente y las herramientas. Módulo puro: sin dependencias, se sirve en /shared/formats.js.
//
// Una pregunta puede llegar en dos formas y las funciones de aquí entienden las dos:
//   · la interna (l/r, o, a): la respuesta va en índices ORIGINALES
//   · la pública (left/right, items, options): la respuesta va en posiciones SERVIDAS

export const NEW_FORMATS = Object.freeze(['match', 'order', 'write']);
export const FORMAT_NAMES = Object.freeze({ multiple: 'Elegir respuesta', truefalse: 'Verdadero o falso', match: 'Unir parejas', order: 'Ordenar', write: 'Escribir' });
export const isNewFormat = (t) => NEW_FORMATS.includes(t);

export const FORMAT_LIMITS = Object.freeze({
  q: Object.freeze({ multiple: 150, truefalse: 150, match: 110, order: 110, write: 150 }),
  pairs: Object.freeze({ min: 3, max: 4 }),
  items: Object.freeze({ min: 3, max: 5 }),
  card: 28,             // texto de una tarjeta de unir
  item: 34,             // texto de una tarjeta de ordenar
  end: 14,              // rótulos del principio y del final
  unit: 10,
  written: 24,          // respuesta de escribir (y cada alternativa)
  alternatives: 8,
  answer: 40,           // lo que se admite que escriba el jugador
  nearMinLetters: 5,    // «¡Casi!» solo en palabras así de largas
  easyLetters: 6,       // en Fácil, palabras cortas (contenido oficial)
});
/** Tope del campo de escribir. Fijo: no delata la longitud de la respuesta. */
export const WRITE_MAX_LENGTH = Object.freeze({ number: 12, text: 30 });

/** Campos propios de cada tipo, además de id, d, t, q, x, img y alt. */
export const FORMAT_KEYS = Object.freeze({
  multiple: Object.freeze(['o', 'oi', 'a']),
  truefalse: Object.freeze(['a']),
  match: Object.freeze(['l', 'r', 'li', 'ri']),
  order: Object.freeze(['o', 'oi', 'ends']),
  write: Object.freeze(['kind', 'unit', 'a', 'ok']),
});

const TIME_FACTORS = Object.freeze({ match: 2, order: 2, write: 1.5 });
/** Por cuánto se multiplica el tiempo normal de una pregunta. */
export const timeFactor = (t) => TIME_FACTORS[t] ?? 1;

/** Capacidad que declara el cliente (`formats: 1`): sin ella no se le sirven estos formatos. */
export const FORMATS_VERSION = 1;
/** @param {unknown} value lo que ha mandado el cliente (número, o texto en una dirección) */
export const supportsFormats = (value) => ['number', 'string'].includes(typeof value) && Number(value) >= FORMATS_VERSION;

// ───────────────────────── lo que se escribe ─────────────────────────

const INVISIBLE = /[\p{Cf}\p{Cc}\p{Cs}]+/gu;
const ARTICLE = /^(?:el|la|los|las|un|una|unos|unas|the|a|an) (?=.)/;
/** Sin mayúsculas ni tildes; la ñ se conserva. */
const fold = (text) => text.normalize('NFC').toLowerCase().replaceAll('ñ', '\u0001').normalize('NFD').replace(/\p{M}+/gu, '').replaceAll('\u0001', 'ñ');
const oneSpace = (text) => text.replace(/\s+/g, ' ').trim();

function normalizeWords(raw) {
  const text = oneSpace(fold(raw.replace(/[\t\n\r]/g, ' ').replace(INVISIBLE, '')).replace(/[‘’´`]/g, "'").replace(/[‐‑–—−]/g, '-'));
  // Si solo hay signos («<», «%»), son ellos la respuesta.
  const words = text.replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '') || text;
  return words.replace(ARTICLE, '');
}

/** «1.234,50» → «1234.5». Cadena vacía si no es un número. Se compara como texto: sin errores de coma flotante. */
function normalizeNumber(raw, unit) {
  // «º» es la tecla del teclado español con la que se escriben los grados. Los exponentes («2⁵») no son cifras: no pueden acabar en 25.
  const compact = (text) => fold(text.replace(/[\t\n\r]/g, ' ').replace(INVISIBLE, '').replaceAll('º', '°').replace(/(\d)(?=[⁰¹²³⁴-⁹])/g, '$1^').normalize('NFKC')).replace(/\s+/g, '').replace(/[‐‑‒–—−]/g, '-');
  let text = compact(raw);
  const suffix = typeof unit === 'string' ? compact(unit) : '';
  if (suffix) for (const end of [suffix, `${suffix}.`]) if (text.length > end.length && text.endsWith(end)) { text = text.slice(0, -end.length); break; }
  const [, sign, body] = /^([+-]?)([\d.,]+?)\.?$/.exec(text) ?? []; // el punto final de la frase no cuenta
  if (!body || !/\d/.test(body)) return '';
  let whole, decimals = '';
  if (body.includes(',')) {              // a la española: la coma separa los decimales y el punto, los millares
    const parts = body.split(',');
    if (parts.length > 2 || parts[1].includes('.')) return '';
    if (parts[0].includes('.') && !/^\d{1,3}(?:\.\d{3})+$/.test(parts[0])) return '';
    [whole, decimals] = [parts[0].replaceAll('.', ''), parts[1]];
  } else if (/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(body)) whole = body.replaceAll('.', ''); // «1.000» es mil
  else {
    const parts = body.split('.');
    if (parts.length > 2) return '';
    [whole, decimals = ''] = parts;     // «1.5» es uno y medio
  }
  whole = whole.replace(/^0+/, '') || '0';
  decimals = decimals.replace(/0+$/, '');
  const value = decimals ? `${whole}.${decimals}` : whole;
  return sign === '-' && value !== '0' ? `-${value}` : value;
}

/**
 * Lo escrito, listo para compararlo. En `number`, cadena vacía si no es un número.
 * @param {'number'|'text'} kind @param {string} text @param {string} [unit] la de la pregunta: se admite escrita detrás
 */
export function normalizeWritten(kind, text, unit) {
  if (typeof text !== 'string') return '';
  return kind === 'number' ? normalizeNumber(text, unit) : normalizeWords(text);
}

// «¿De qué país…?», «¿En qué ciudad…?»: contestar «de Suecia» o «en París» es contestar bien.
const ASKED_WITH = /(?:^|[^\p{L}])(a|ante|bajo|con|contra|de|desde|en|entre|hacia|hasta|para|por|sobre|tras) (?:que|cual|cuales|quien|quienes|donde|cuanto|cuanta|cuantos|cuantas)(?!\p{L})/u;
const CONTRACTIONS = Object.freeze({ de: 'del', a: 'al' });

/** Lo que puede haber querido decir: lo escrito y, si empieza por la preposición con la que se pregunta, también sin ella. */
function readings(q, text) {
  const given = normalizeWritten(q.kind, text, q.unit);
  const [, asked] = (q.kind === 'text' && ASKED_WITH.exec(fold(String(q.q ?? '')))) || [];
  const [, first, rest] = /^(\p{L}+) (.+)$/u.exec(given) ?? [];
  const same = asked && rest && (first === asked || first === CONTRACTIONS[asked]);
  return [given, same ? normalizeWords(rest) : ''].filter(Boolean);
}

/** Respuestas buenas, ya normalizadas y sin repetir. */
const accepted = (q) => [...new Set([q.a, ...(Array.isArray(q.ok) ? q.ok : [])].map((text) => normalizeWritten(q.kind, text, q.unit)).filter(Boolean))];

/** ¿Vale lo escrito? @param {{ kind: string, a: string, q?: string, ok?: string[], unit?: string }} q pregunta interna */
export function isWrittenRight(q, text) {
  const right = accepted(q);
  return readings(q, text).some((given) => right.includes(given));
}

/** ¿Se pasa de una palabra a otra cambiando, quitando o poniendo una sola letra? */
function oneLetterApart(a, b) {
  const [short, long] = [[...a], [...b]].sort((x, y) => x.length - y.length);
  if (long.length - short.length > 1 || a === b) return false;
  let i = 0;
  while (i < short.length && short[i] === long[i]) i += 1;
  return short.slice(short.length === long.length ? i + 1 : i).join('') === long.slice(i + 1).join('');
}

/** «¡Casi!»: es un fallo, pero por una sola letra de una palabra de 5 o más. */
export function isWrittenNear(q, text) {
  if (q.kind !== 'text' || isWrittenRight(q, text)) return false;
  const long = accepted(q).filter((right) => (right.match(/\p{L}/gu)?.length ?? 0) >= FORMAT_LIMITS.nearMinLetters);
  return readings(q, text).some((given) => long.some((right) => oneLetterApart(given, right)));
}

/** Alternativas que sobran porque ya valían sin ponerlas (solo cambian tildes, mayúsculas, artículo…): sus posiciones en `ok`. */
export function redundantAlternatives(q) {
  const ok = Array.isArray(q.ok) ? q.ok : [];
  return ok.map((_, i) => i).filter((i) => isWrittenRight({ ...q, ok: ok.slice(0, i) }, ok[i]));
}

// ───────────────────────── la respuesta en palabras ─────────────────────────

const textsOf = (cards) => (cards ?? []).map((card) => (typeof card === 'string' ? card : card?.text ?? ''));

/** Respuesta correcta de una pregunta interna, en índices originales (o el texto, el índice o el booleano). */
export function rightAnswer(q) {
  if (q.t === 'match') return q.l.map((_, i) => i);
  if (q.t === 'order') return q.o.map((_, i) => i);
  return q.a;
}

/**
 * Una respuesta en palabras: «Gallina → Huevos · Vaca → Leche», «12 → 21 → 35», «56 cm», «Verdadero» o la opción elegida.
 * Con la pregunta interna, `answer` va en índices originales; con la pública, en posiciones servidas. Sin contestar, ''.
 */
export function answerText(q, answer) {
  if (answer === null || answer === undefined) return '';
  if (q.t === 'truefalse') return answer ? 'Verdadero' : 'Falso';
  if (q.t === 'write') {
    const text = String(answer);
    const plain = q.kind === 'number' && q.unit && /^\s*[+−-]?[\d.,\s]+$/.test(text); // si ya ha escrito la unidad, no se repite
    return plain ? `${text}${q.unit === '°' || q.unit === 'º' ? '' : ' '}${q.unit}` : text;
  }
  if (q.t === 'match') {
    if (!Array.isArray(answer)) return '';
    const left = textsOf(q.l ?? q.left), right = textsOf(q.r ?? q.right);
    return answer.map((to, i) => (to === null ? '' : `${left[i] ?? ''} → ${right[to] ?? ''}`)).filter(Boolean).join(' · ');
  }
  if (q.t === 'order') {
    if (!Array.isArray(answer)) return '';
    const items = textsOf(q.o ?? q.items);
    return answer.filter((i) => i !== null).map((i) => items[i] ?? '').join(' → ');
  }
  return (q.o ?? q.options)?.[answer] ?? '';
}

// ───────────────────────── validar una pregunta ─────────────────────────

const isText = (value) => typeof value === 'string' && value.trim() !== '';
/** Para ver si dos tarjetas son iguales. Las tildes y los signos cuentan: «papa» y «papá», o «<» y «>», son distintas. */
const sameKey = (text) => oneSpace(String(text).normalize('NFC').toLowerCase());

/**
 * Errores de formato de una pregunta de unir, ordenar o escribir. No mira la explicación, ni `img`/`alt`, ni si existen los
 * dibujos: eso lo hace cada uno (tools/validate-packs.mjs, paquetes de profe).
 * @param {object} q pregunta interna
 * @returns {Array<{ field: string, index?: number, message: string }>} `index` = tarjeta o alternativa que falla
 */
export function formatErrors(q) {
  const errors = [];
  const E = (field, message, index) => errors.push(index === undefined ? { field, message } : { field, index, message });
  if (!isNewFormat(q?.t)) { E('t', 'El tipo de pregunta no vale.'); return errors; }
  const maxQ = FORMAT_LIMITS.q[q.t];
  if (typeof q.q === 'string' && q.q.length > maxQ) E('q', `El enunciado no puede pasar de ${maxQ} caracteres (tiene ${q.q.length}).`);

  /** Lista de textos cortos y distintos. @returns {boolean} si al menos es una lista del tamaño que toca */
  function texts(field, name, { min, max, length }) {
    const list = q[field];
    if (!Array.isArray(list) || list.length < min || list.length > max) { E(field, `Hacen falta entre ${min} y ${max} tarjetas en ${name}.`); return false; }
    const seen = new Set();
    list.forEach((text, i) => {
      if (!isText(text)) return E(field, `Falta el texto de la tarjeta ${i + 1} de ${name}.`, i);
      if (text.length > length) E(field, `La tarjeta ${i + 1} de ${name} no puede pasar de ${length} caracteres (tiene ${text.length}).`, i);
      if (text !== text.trim()) E(field, `La tarjeta ${i + 1} de ${name} tiene espacios al principio o al final.`, i);
      if (seen.has(sameKey(text))) E(field, `La tarjeta «${text}» está repetida en ${name}.`, i);
      seen.add(sameKey(text));
      return undefined;
    });
    return true;
  }
  /** Un dibujo por tarjeta: todas o ninguna, y distintos. */
  function pictures(field, name, count) {
    const refs = q[field];
    if (refs === undefined || refs === null) return;
    if (!Array.isArray(refs) || refs.length !== count) { E(field, `En ${name}, o llevan dibujo todas las tarjetas o ninguna.`); return; }
    refs.forEach((ref, i) => {
      if (!isText(ref)) E(field, `Falta el dibujo de la tarjeta ${i + 1} de ${name}.`, i);
      else if (refs.indexOf(ref) !== i) E(field, `El dibujo de la tarjeta ${i + 1} de ${name} está repetido.`, i);
    });
  }

  if (q.t === 'match') {
    const { pairs: { min, max }, card } = FORMAT_LIMITS;
    const left = texts('l', 'la columna izquierda', { min, max, length: card });
    const right = texts('r', 'la columna derecha', { min, max, length: card });
    if (left && right && q.l.length !== q.r.length) E('r', 'Las dos columnas tienen que tener las mismas tarjetas.');
    if (left) pictures('li', 'la columna izquierda', q.l.length);
    if (right) pictures('ri', 'la columna derecha', q.r.length);
  } else if (q.t === 'order') {
    const { items: { min, max }, item, end } = FORMAT_LIMITS;
    if (texts('o', 'la lista', { min, max, length: item })) pictures('oi', 'la lista', q.o.length);
    if (q.ends !== undefined && q.ends !== null) {
      if (!Array.isArray(q.ends) || q.ends.length !== 2 || !q.ends.every(isText)) E('ends', 'Hacen falta los dos rótulos, el del principio y el del final.');
      else q.ends.forEach((text, i) => { if (text.length > end) E('ends', `El rótulo «${text}» no puede pasar de ${end} caracteres.`, i); });
    }
  } else writeErrors(q, E);
  return errors;
}

function writeErrors(q, E) {
  const { unit, written, alternatives } = FORMAT_LIMITS;
  if (!Object.hasOwn(WRITE_MAX_LENGTH, q.kind)) { E('kind', 'Elige si se escribe un número o una palabra.'); return; }
  if (q.unit !== undefined && q.unit !== null) {
    if (q.kind !== 'number') E('unit', 'Solo los números llevan unidad.');
    else if (!isText(q.unit) || q.unit.length > unit) E('unit', `La unidad tiene que ser un texto de hasta ${unit} caracteres.`);
    else if (/\d$|^[\d.,-]/.test(q.unit.trim())) E('unit', 'La unidad no puede empezar ni acabar con una cifra.');
  }
  const max = Math.min(written, WRITE_MAX_LENGTH[q.kind]);
  const check = (field, name, text, index) => {
    if (!isText(text)) return E(field, `Falta ${name}.`, index);
    if (text.length > max) return E(field, `${name[0].toUpperCase()}${name.slice(1)} no puede pasar de ${max} caracteres (tiene ${text.length}).`, index);
    if (text !== text.trim()) return E(field, `${name[0].toUpperCase()}${name.slice(1)} tiene espacios al principio o al final.`, index);
    if (normalizeWritten(q.kind, text, q.unit) === '') return E(field, q.kind === 'number' ? `«${text}» no es un número.` : `«${text}» no se puede escribir.`, index);
    return undefined;
  };
  check('a', 'la respuesta', q.a);
  if (q.ok === undefined || q.ok === null) return;
  if (!Array.isArray(q.ok) || q.ok.length > alternatives) { E('ok', `Puede haber hasta ${alternatives} respuestas más que también valgan.`); return; }
  q.ok.forEach((text, i) => check('ok', 'la respuesta alternativa', text, i));
}
