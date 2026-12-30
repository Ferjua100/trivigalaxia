// Formatos nuevos de pregunta: unir, ordenar y escribir (docs/FORMATOS.md §2), tocar el mapa (docs/MAPAS.md) y contestar haciendo: poner
// el reloj y pagar con monedas (docs/HACER.md). La ÚNICA fuente de estas reglas para el servidor, el cliente y las herramientas. Módulo puro: se
// sirve en /shared/formats.js. Lo que es propio de los mapas (el archivo, dónde se ha tocado, las zonas vecinas) está en shared/maps.js, y lo de
// los relojes y el dinero, en shared/hands.js.
//
// Una pregunta puede llegar en dos formas y las funciones de aquí entienden las dos:
//   · la interna (l/r, o, a): la respuesta va en índices ORIGINALES (al tocar el mapa, en claves de zona: 'aragon')
//   · la pública (left/right, items, options, map): la respuesta va en posiciones SERVIDAS (al tocar el mapa, en números de zona)
// Al poner el reloj y al pagar la respuesta es la misma en las dos: minutos desde las 12, o las piezas en céntimos.

import { HANDS_KEYS, handsErrors, handsText, isHands, rightHands } from './hands.js';

export const NEW_FORMATS = Object.freeze(['match', 'order', 'write', 'tap', 'clock', 'pay']);
export const FORMAT_NAMES = Object.freeze({ multiple: 'Elegir respuesta', truefalse: 'Verdadero o falso', match: 'Unir parejas', order: 'Ordenar', write: 'Escribir', tap: 'Tocar el mapa', clock: 'Poner el reloj', pay: 'Pagar con monedas' });
export const isNewFormat = (t) => NEW_FORMATS.includes(t);
/** Los que se pueden poner en un paquete de profe (docs/FORMATOS.md §5): todos. Uno nuevo no entra aquí hasta que lo admitan el servidor y el editor. */
export const TEACHER_FORMATS = Object.freeze(['match', 'order', 'write', 'tap', 'clock', 'pay']);

export const FORMAT_LIMITS = Object.freeze({
  q: Object.freeze({ multiple: 150, truefalse: 150, match: 110, order: 110, write: 150, tap: 110, clock: 110, pay: 110 }),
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
  mapKey: 40,           // clave de un mapa, de una zona o de un punto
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
  tap: Object.freeze(['map', 'a', 'pin', 'look']),
  ...HANDS_KEYS,
});

// Unir cuatro parejas y comprobar son nueve pulsaciones de un lado a otro: con un panel táctil, unos 18 segundos solo de apuntar.
const TIME_FACTORS = Object.freeze({ match: 2.5, order: 2, write: 1.5, tap: 1.5, clock: 2.5, pay: 3 });
/** Por cuánto se multiplica el tiempo normal de una pregunta. */
export const timeFactor = (t) => TIME_FACTORS[t] ?? 1;

/** Capacidad que declara el cliente (`formats: 3`): solo se le sirven los formatos que ya sabía enseñar esa versión. */
export const FORMATS_VERSION = 3;
/** Desde qué versión de la capacidad se sabe enseñar cada formato nuevo. */
const FORMAT_SINCE = Object.freeze({ match: 1, order: 1, write: 1, tap: 2, clock: 3, pay: 3 });
/** Nivel que declara el cliente, de 0 (nada) a FORMATS_VERSION. @param {unknown} value número, o texto en una dirección */
export function formatsLevel(value) {
  if (!['number', 'string'].includes(typeof value) || !(Number(value) >= 1)) return 0;
  return Math.min(FORMATS_VERSION, Math.floor(Number(value)));
}
/** ¿Sabe enseñar al menos unir, ordenar y escribir? */
export const supportsFormats = (value) => formatsLevel(value) >= 1;
/** Nivel guardado en una partida o una sala. Antes se guardaba `true`, que era el 1: nunca se lee como «sabe tocar mapas». */
export const savedFormats = (value) => (value === true ? 1 : formatsLevel(value));
/** ¿Se puede servir ese tipo a quien tiene ese nivel? Las de siempre, sí. @param {number} level @param {string} t */
export const knowsFormat = (level, t) => !isNewFormat(t) || level >= FORMAT_SINCE[t];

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

/** Respuesta correcta de una pregunta interna, en índices originales (o el texto, el índice, el booleano, las claves de las zonas buenas, las posiciones
 * del reloj que valen o una forma buena de pagar). */
export function rightAnswer(q) {
  if (q.t === 'match') return q.l.map((_, i) => i);
  if (q.t === 'order') return q.o.map((_, i) => i);
  if (isHands(q)) return rightHands(q);
  return q.a;
}

const NAMES_SHOWN = 3;
/** «Francia», «Francia o Suiza», «Francia, Suiza, Austria o 5 sitios más». Sin nombre, ''. */
function zoneText(names, answer) {
  const found = [answer].flat().map((zone) => names?.[zone]).filter(Boolean).map((name) => name[0].toUpperCase() + name.slice(1));
  if (found.length <= 1) return found[0] ?? '';
  const more = found.length - NAMES_SHOWN;
  const shown = more > 1 ? [...found.slice(0, NAMES_SHOWN), `${more} sitios más`] : found;
  return `${shown.slice(0, -1).join(', ')} ${/^h?[oó]/i.test(shown.at(-1)) ? 'u' : 'o'} ${shown.at(-1)}`;
}

/**
 * Una respuesta en palabras: «Gallina → Huevos · Vaca → Leche», «12 → 21 → 35», «56 cm», «Verdadero», la opción elegida o el sitio
 * del mapa («Aragón»), la hora («Las cinco y veinte») o lo pagado («3,40 € (2 € + 1 € + 2 × 20 cént.)»). Con la pregunta interna, `answer` va en índices originales; con la pública, en posiciones servidas. Sin contestar, ''.
 * Al tocar el mapa hace falta `q.names` ({ zona: nombre }, con las mismas zonas que `answer`): los nombres solo los sabe el servidor.
 */
export function answerText(q, answer) {
  if (answer === null || answer === undefined) return '';
  if (q.t === 'truefalse') return answer ? 'Verdadero' : 'Falso';
  if (q.t === 'write') {
    const text = String(answer);
    const plain = q.kind === 'number' && q.unit && /^\s*[+−-]?[\d.,\s]+$/.test(text); // si ya ha escrito la unidad, no se repite
    return plain ? `${text}${q.unit === '°' || q.unit === 'º' ? '' : ' '}${q.unit}` : text;
  }
  if (q.t === 'tap') return zoneText(q.names, answer);
  if (isHands(q)) return handsText(q, answer);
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

/** Clave de un mapa, de una zona o de un punto: minúsculas sin tildes, cifras y guiones («castilla-la-mancha», «b4»). */
export const isMapKey = (value) => typeof value === 'string' && value.length <= FORMAT_LIMITS.mapKey && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
/** Hacia dónde mira quien está en la chincheta «Estás aquí». */
export const LOOKS = Object.freeze({ n: 'el norte', ne: 'el noreste', e: 'el este', se: 'el sureste', s: 'el sur', so: 'el suroeste', o: 'el oeste', no: 'el noroeste' });

/**
 * Errores de formato de una pregunta de formato nuevo. No mira la explicación, ni `img`/`alt`, ni si existen los
 * dibujos, el mapa o sus zonas: eso lo hace cada uno (tools/validate-packs.mjs, paquetes de profe).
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
  } else if (q.t === 'tap') tapErrors(q, E);
  else if (isHands(q)) errors.push(...handsErrors(q));
  else writeErrors(q, E);
  return errors;
}

function tapErrors(q, E) {
  if (!isMapKey(q.map)) E('map', 'Falta el mapa («espana-comunidades»).');
  if (!Array.isArray(q.a) || !q.a.length) E('a', 'Hace falta una lista con las zonas que valen (al menos una).');
  else {
    q.a.forEach((key, i) => {
      if (!isMapKey(key)) E('a', `La zona ${i + 1} no está bien escrita: minúsculas, sin tildes y con guiones.`, i);
      else if (q.a.indexOf(key) !== i) E('a', `La zona «${key}» está repetida.`, i);
    });
  }
  if (q.pin !== undefined && !isMapKey(q.pin)) E('pin', 'La chincheta va en un punto o en una zona del mapa.');
  if (q.look !== undefined && q.pin === undefined) E('look', 'Para mirar hacia un lado hace falta la chincheta.');
  else if (q.look !== undefined && !Object.hasOwn(LOOKS, q.look)) E('look', `Se mira hacia ${Object.keys(LOOKS).join(', ')}.`);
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
