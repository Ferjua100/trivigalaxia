// Validación de paquetes propios (SPEC §9): mismos límites de formato que los planetas oficiales
// (tools/validate-packs.mjs), pero sin exigir 30 preguntas por dificultad ni el formato de los ids.
// Funciones puras: no tocan la base de datos. Devuelven { ok, value } o { ok: false, errors } para
// que la importación pueda informar fila a fila sin lanzar.
import { LIMITS as OFFICIAL_LIMITS } from '../../../tools/validate-packs.mjs';
import { findProfanity, findSplitProfanity } from '../../lib/profanity.js';

/** Dificultades de las preguntas de los paquetes propios (sin Experto, ver validateQuestion). */
export const CUSTOM_DIFFICULTY_IDS = Object.freeze([1, 2, 3]);

export const CUSTOM_LIMITS = Object.freeze({
  maxPacks: 20,
  maxQuestions: 200,
  minQuestionsToPlay: 5,
  nameMin: 2,
  nameMax: 40,
  descriptionMax: 200,
  questionMin: 3,
  questionMax: OFFICIAL_LIMITS.q,
  optionMax: OFFICIAL_LIMITS.o,
  explanationMax: OFFICIAL_LIMITS.x,
  options: 4,
  altMax: OFFICIAL_LIMITS.alt,
});

/** Texturas de planeta que sabe dibujar el cliente (las mismas que usa el manifiesto oficial). */
export const PLANET_STYLES = Object.freeze(['rings', 'stripes', 'continents', 'spots', 'gas', 'craters', 'crystals', 'lava', 'ice']);
export const DEFAULT_LOOK = Object.freeze({ emoji: '⭐', colors: Object.freeze(['#6C4DF6', '#3A1C71', '#FFD166']), style: 'spots' });

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const TRICK_OPTION = /todas las anteriores|ninguna de las anteriores|\ba y b\b/i;
// Fichas que son solo cuentas («53x0», «5+3=8»): el filtro lee los dígitos como letras y daría falsos positivos.
const ARITHMETIC = /^[\d.,+\-x×*÷/=:()%<>^]+$/i;
const WORD_BREAK = /[\s,;.:¿?¡()«»"“”…/\\–—]+/u;
const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });

const fail = (field, message) => ({ field, message });

/**
 * Clave para detectar textos repetidos: sin mayúsculas ni tildes (la ñ se conserva). Los signos SÍ
 * cuentan: en un paquete de mates «2+2» y «2-2», o «+5» y «-5», son cosas distintas.
 */
export const normalizeText = (text) => String(text).toLowerCase().replaceAll('ñ', '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replaceAll('\u0001', 'ñ').replace(/\s+/g, ' ').trim();

/** Recorta, une espacios y saltos de línea, y quita caracteres de control e invisibles. */
export function cleanText(value) {
  return String(value)
    .normalize('NFC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    // eslint-disable-next-line no-control-regex -- se eliminan a propósito
    .replace(/[\u0000-\u001F\u007F\s]+/g, ' ')
    .trim();
}

/**
 * Palabra malsonante dentro de una FRASE, o null. lib/profanity.js está pensado para apodos (junta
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

/** Valida un texto libre. Devuelve { value } o { error }. */
function checkText(value, field, label, { min = 0, max }) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') return { error: fail(field, `«${label}» debe ser un texto.`) };
  const text = cleanText(value);
  if (text.length < min) return { error: fail(field, text.length === 0 ? `Falta «${label}».` : `«${label}» es demasiado corto (mínimo ${min} letras).`) };
  if (text.length > max) return { error: fail(field, `«${label}» es demasiado largo: tiene ${text.length} letras y el máximo son ${max}.`) };
  if (findBadWord(text)) return { error: fail(field, `«${label}» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!`) };
  return { value: text };
}

/**
 * Imágenes de una pregunta: `img` + `alt` y, en las de opciones, `oi` (4 referencias). `checkImage(ref)` dice si quien la
 * escribe puede usarla: { name } o { error }.
 * @returns {{ img?: string, alt?: string, oi?: string[], names?: string[] }} names = texto por defecto de cada opción
 */
function checkImages(raw, checkImage, errors) {
  const out = {};
  const given = (value) => value !== undefined && value !== null && value !== '';
  if (given(raw.img)) {
    const { error } = checkImage(raw.img);
    if (error) errors.push(fail('img', error));
    const alt = checkText(raw.alt, 'alt', 'qué se ve en la imagen', { max: CUSTOM_LIMITS.altMax });
    if (alt.error) errors.push(alt.error);
    Object.assign(out, { img: raw.img, alt: alt.value });
  }
  if (!given(raw.oi)) return out;
  if (raw.t !== 'multiple') {
    errors.push(fail('oi', 'Las respuestas con imagen solo valen en las preguntas de 4 respuestas.'));
  } else if (!Array.isArray(raw.oi) || raw.oi.length !== CUSTOM_LIMITS.options) {
    errors.push(fail('oi', `Hacen falta exactamente ${CUSTOM_LIMITS.options} imágenes, una por respuesta.`));
  } else {
    out.oi = raw.oi;
    out.names = raw.oi.map((ref, i) => {
      const { error, name } = given(ref) ? checkImage(ref) : { name: '' };
      if (error) errors.push(fail(`oi[${i}]`, error));
      if (!given(ref)) errors.push(fail('oi', `Falta la imagen de la respuesta ${i + 1}.`));
      return name || `Foto ${i + 1}`;
    });
    if (new Set(raw.oi).size !== raw.oi.length && raw.oi.every(given)) errors.push(fail('oi', 'Hay imágenes repetidas en las respuestas.'));
  }
  return out;
}

/** Con respuestas de imagen el texto es opcional: donde falte, el nombre del dibujo o «Foto 1» (sin repetir). */
function fillOptions(options, names) {
  const texts = Array.isArray(options) ? options : options === undefined || options === null ? names.map(() => '') : options;
  if (!Array.isArray(texts) || texts.length !== names.length) return texts;
  const blank = (text) => text === undefined || text === null || (typeof text === 'string' && cleanText(text) === '');
  const used = new Set(texts.filter((text) => !blank(text)).map(normalizeText));
  return texts.map((text, i) => {
    if (!blank(text)) return text;
    let name = names[i].slice(0, CUSTOM_LIMITS.optionMax).trim();
    for (let n = 2; used.has(normalizeText(name)); n++) name = `${names[i].slice(0, CUSTOM_LIMITS.optionMax - 5).trim()} (${n})`;
    used.add(normalizeText(name));
    return name;
  });
}

/** `names`: nombres de los dibujos de las respuestas; los ha puesto el juego y no pasan el filtro de palabras. */
function checkOptions(options, errors, names = []) {
  if (!Array.isArray(options) || options.length !== CUSTOM_LIMITS.options) {
    errors.push(fail('o', `Hacen falta exactamente ${CUSTOM_LIMITS.options} respuestas.`));
    return null;
  }
  const cleaned = options.map((option, i) => {
    if (option && option === names[i]?.slice(0, CUSTOM_LIMITS.optionMax).trim()) return option;
    const result = checkText(option, `o[${i}]`, `respuesta ${i + 1}`, { min: 1, max: CUSTOM_LIMITS.optionMax });
    if (result.error) errors.push(result.error);
    return result.value ?? null;
  });
  if (cleaned.includes(null)) return null;
  if (new Set(cleaned.map(normalizeText)).size !== cleaned.length) errors.push(fail('o', 'Hay respuestas repetidas.'));
  if (cleaned.some((option) => TRICK_OPTION.test(option))) {
    errors.push(fail('o', 'No uses «todas las anteriores» ni «ninguna de las anteriores»: las respuestas se barajan.'));
  }
  return cleaned;
}

/**
 * Valida y limpia una pregunta { d, t, q, o?, a, x?, img?, alt?, oi? } (formato de los planetas oficiales; `id` y
 * `position` se ignoran). La explicación es opcional. Las claves de imagen solo salen si las hay.
 * @param {unknown} raw
 * @param {(ref: unknown) => { name: string }|{ error: string }} [checkImage] qué imágenes puede usar (services/images.js, check)
 * @returns {{ ok: true, value: { d: 1|2|3, t: 'multiple'|'truefalse', q: string, o: string[]|null, a: number|boolean, x: string, img?: string, alt?: string, oi?: string[] } }
 *          | { ok: false, errors: Array<{ field: string, message: string }> }}
 */
export function validateQuestion(raw, checkImage = () => ({ error: 'Esa imagen no vale.' })) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: [fail('question', 'La pregunta no tiene el formato correcto.')] };
  const errors = [];
  // Los paquetes propios se quedan con Fácil, Media y Difícil (sin Experto): la tabla custom_questions tiene
  // CHECK (d IN (1, 2, 3)) y rehacerla con datos reales no compensa. En una sala en Experto sus preguntas salen
  // igualmente: la selección completa con la dificultad más cercana (la 3).
  if (!CUSTOM_DIFFICULTY_IDS.includes(raw.d)) errors.push(fail('d', 'La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil).'));
  const question = checkText(raw.q, 'q', 'pregunta', { min: CUSTOM_LIMITS.questionMin, max: CUSTOM_LIMITS.questionMax });
  if (question.error) errors.push(question.error);
  const explanation = checkText(raw.x, 'x', 'explicación', { max: CUSTOM_LIMITS.explanationMax });
  if (explanation.error) errors.push(explanation.error);

  const { names, ...images } = checkImages(raw, checkImage, errors);
  let options = null;
  if (raw.t === 'multiple') {
    options = checkOptions(names ? fillOptions(raw.o, names) : raw.o, errors, names);
    if (!Number.isInteger(raw.a) || raw.a < 0 || raw.a >= CUSTOM_LIMITS.options) errors.push(fail('a', 'Marca cuál de las 4 respuestas es la correcta.'));
  } else if (raw.t === 'truefalse') {
    if (typeof raw.a !== 'boolean') errors.push(fail('a', 'Indica si la frase es verdadera o falsa.'));
    if (raw.o !== undefined && raw.o !== null) errors.push(fail('o', 'Las preguntas de verdadero o falso no llevan respuestas.'));
  } else {
    errors.push(fail('t', 'El tipo debe ser «multiple» o «truefalse».'));
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { d: raw.d, t: raw.t, q: question.value, o: options, a: raw.a, x: explanation.value, ...images } };
}

function checkEmoji(value) {
  if (typeof value !== 'string') return { error: fail('emoji', 'Elige un emoji para tu planeta.') };
  const text = value.trim();
  const count = [...graphemes.segment(text)].length;
  if (count !== 1 || text.length > 16 || !EMOJI.test(text)) return { error: fail('emoji', 'Elige un solo emoji para tu planeta.') };
  return { value: text };
}

function checkColors(value) {
  if (!Array.isArray(value) || value.length !== 3 || value.some((color) => typeof color !== 'string' || !HEX_COLOR.test(color))) {
    return { error: fail('colors', 'Hacen falta 3 colores con el formato #RRGGBB.') };
  }
  return { value: value.map((color) => color.toUpperCase()) };
}

const META_CHECKS = {
  name: (x) => checkText(x, 'name', 'nombre', { min: CUSTOM_LIMITS.nameMin, max: CUSTOM_LIMITS.nameMax }),
  description: (x) => checkText(x, 'description', 'descripción', { max: CUSTOM_LIMITS.descriptionMax }),
  emoji: checkEmoji,
  colors: checkColors,
  style: (x) => (PLANET_STYLES.includes(x) ? { value: x } : { error: fail('style', 'Ese estilo de planeta no existe.') }),
};

/**
 * Valida los datos de un paquete { name, description?, emoji?, colors?, style? }.
 * Con `partial` solo se comprueban (y devuelven) las claves presentes; sin él, `name` es obligatorio
 * y el resto toma el aspecto por defecto.
 * @param {unknown} raw @param {{ partial?: boolean }} [opts]
 * @returns {{ ok: true, value: object } | { ok: false, errors: Array<{ field: string, message: string }> }}
 */
export function validateMeta(raw, { partial = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: [fail('pack', 'Los datos del paquete no tienen el formato correcto.')] };
  const errors = [];
  const value = partial ? {} : { description: '', emoji: DEFAULT_LOOK.emoji, colors: [...DEFAULT_LOOK.colors], style: DEFAULT_LOOK.style };
  for (const [key, check] of Object.entries(META_CHECKS)) {
    const present = raw[key] !== undefined && raw[key] !== null;
    if (!present && (partial || key !== 'name')) continue;
    const result = check(raw[key]);
    if (result.error) errors.push(result.error); else value[key] = result.value;
  }
  return errors.length ? { ok: false, errors } : { ok: true, value };
}
