// Validación de paquetes propios (SPEC §9): mismos límites de formato que los planetas oficiales
// (tools/validate-packs.mjs), pero sin exigir 30 preguntas por dificultad ni el formato de los ids.
// Funciones puras: no tocan la base de datos. Devuelven { ok, value } o { ok: false, errors } para
// que la importación pueda informar fila a fila sin lanzar.
import { LIMITS as OFFICIAL_LIMITS, TRICK_OPTION } from '../../../tools/validate-packs.mjs';
import { FORMAT_LIMITS, FORMAT_NAMES, TEACHER_FORMATS, isNewFormat } from '../../../shared/formats.js';
import { SOUND_LIMITS } from '../../../shared/sounds.js';
import { checkFormat } from './formats.js';
import { checkText, cleanText, fail, fillNames, normalizeText, shownName } from './text.js';

export { cleanText, findBadWord, normalizeText } from './text.js';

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
  sayMin: SOUND_LIMITS.say.min,
  sayMax: SOUND_LIMITS.say.max,
});

/** Texturas de planeta que sabe dibujar el cliente (las mismas que usa el manifiesto oficial). */
export const PLANET_STYLES = Object.freeze(['rings', 'stripes', 'continents', 'spots', 'gas', 'craters', 'crystals', 'lava', 'ice']);
export const DEFAULT_LOOK = Object.freeze({ emoji: '⭐', colors: Object.freeze(['#6C4DF6', '#3A1C71', '#FFD166']), style: 'spots' });

/** «elegir respuesta, verdadero o falso, unir parejas… y pagar con monedas» */
const TYPE_NAMES = ['multiple', 'truefalse', ...TEACHER_FORMATS].map((t) => FORMAT_NAMES[t].toLowerCase()).join(', ').replace(/, ([^,]+)$/, ' y $1');
const noMaps = (raw, errors) => { errors.push(fail('map', 'Ahora mismo no hay mapas.')); return {}; };

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });

/**
 * Imágenes de una pregunta: `img` + `alt` y, en las de opciones, `oi` (4 referencias; las de las tarjetas las mira
 * custom/formats.js). `checkImage(ref)` dice si quien la escribe puede usarla: { name } o { error }.
 * @returns {{ img?: string, alt?: string, oi?: string[], names?: string[] }} names = texto por defecto de cada opción
 */
function checkImages(raw, checkImage, errors) {
  const out = {};
  const given = (value) => value !== undefined && value !== null && value !== '';
  if (given(raw.img) && raw.t !== 'tap') { // al tocar, lo que se ve es el mapa: la imagen no es de este tipo y se ignora
    const { error } = checkImage(raw.img);
    if (error) errors.push(fail('img', error));
    const alt = checkText(raw.alt, 'alt', 'qué se ve en la imagen', { max: CUSTOM_LIMITS.altMax });
    if (alt.error) errors.push(alt.error);
    Object.assign(out, { img: raw.img, alt: alt.value });
  }
  if (!given(raw.oi) || isNewFormat(raw.t)) return out;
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

/**
 * Sonido de una pregunta: `snd` + `say` (qué se oye). Con un sonido de la biblioteca, si no se escribe nada vale su nombre, que lo ha
 * puesto el juego y no pasa el filtro de palabras. Sin `snd`, `say` no pinta nada y se ignora.
 */
function checkSoundOf(raw, checkSound, errors) {
  if (raw.snd === undefined || raw.snd === null || raw.snd === '') return {};
  const { error, name = '' } = checkSound(raw.snd);
  if (error) { errors.push(fail('snd', error)); return {}; }
  const given = typeof raw.say === 'string' ? cleanText(raw.say) : raw.say;
  if (name && (given === name || given === '' || given === undefined || given === null)) return { snd: raw.snd, say: name };
  const say = checkText(raw.say, 'say', 'qué se oye', { min: CUSTOM_LIMITS.sayMin, max: CUSTOM_LIMITS.sayMax });
  if (say.error) errors.push(say.error);
  return { snd: raw.snd, say: say.value };
}

/** `names`: nombres de los dibujos de las respuestas; los ha puesto el juego y no pasan el filtro de palabras. */
function checkOptions(options, errors, names = []) {
  if (!Array.isArray(options) || options.length !== CUSTOM_LIMITS.options) {
    errors.push(fail('o', `Hacen falta exactamente ${CUSTOM_LIMITS.options} respuestas.`));
    return null;
  }
  const cleaned = options.map((option, i) => {
    if (option && names[i] && option === shownName(names[i], CUSTOM_LIMITS.optionMax)) return option;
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
 * Valida y limpia una pregunta { d, t, q, o?, a, x?, img?, alt?, oi?, snd?, say? } o de cualquiera de los formatos nuevos (como en los planetas
 * oficiales; `id` y `position` se ignoran). La explicación es opcional. Las claves de imagen y de sonido solo salen si las hay.
 * @param {unknown} raw
 * @param {(ref: unknown) => { name: string }|{ error: string }} [checkImage] qué imágenes puede usar (services/images.js, check)
 * @param {(ref: unknown) => { name: string }|{ error: string }} [checkSound] qué sonidos puede usar (services/sounds.js, check)
 * @param {(raw: object, errors: object[]) => object} [checkMap] las reglas de las de tocar el mapa (services/maps.js, check)
 * @returns {{ ok: true, value: { d: 1|2|3, t: 'multiple'|'truefalse', q: string, o: string[]|null, a: number|boolean, x: string, img?: string, alt?: string, oi?: string[] } }
 *          | { ok: true, value: object } en los formatos nuevos, sin las claves que no tenga (shared/formats.js, FORMAT_KEYS)
 *          | { ok: false, errors: Array<{ field: string, message: string }> }}
 */
export function validateQuestion(raw, checkImage = () => ({ error: 'Esa imagen no vale.' }), checkSound = () => ({ error: 'Ese sonido no vale.' }), checkMap = noMaps) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: [fail('question', 'La pregunta no tiene el formato correcto.')] };
  const errors = [];
  // Los paquetes propios se quedan con Fácil, Media y Difícil (la tabla custom_questions tampoco admite Experto). En una sala
  // en Experto sus preguntas salen igualmente: la selección completa con la dificultad más cercana (la 3).
  if (!CUSTOM_DIFFICULTY_IDS.includes(raw.d)) errors.push(fail('d', 'La dificultad debe ser 1 (fácil), 2 (media) o 3 (difícil).'));
  const question = checkText(raw.q, 'q', 'pregunta', { min: CUSTOM_LIMITS.questionMin, max: isNewFormat(raw.t) ? FORMAT_LIMITS.q[raw.t] : CUSTOM_LIMITS.questionMax });
  if (question.error) errors.push(question.error);
  const explanation = checkText(raw.x, 'x', 'explicación', { max: CUSTOM_LIMITS.explanationMax });
  if (explanation.error) errors.push(explanation.error);

  const { names, ...images } = checkImages(raw, checkImage, errors);
  const sound = checkSoundOf(raw, checkSound, errors);
  if (isNewFormat(raw.t)) {
    const content = checkFormat(raw, checkImage, errors, checkMap);
    return errors.length ? { ok: false, errors } : { ok: true, value: { d: raw.d, t: raw.t, q: question.value, ...content, x: explanation.value, ...images, ...sound } };
  }
  let options = null;
  if (raw.t === 'multiple') {
    options = checkOptions(names ? fillNames(raw.o, names, CUSTOM_LIMITS.optionMax) : raw.o, errors, names);
    if (!Number.isInteger(raw.a) || raw.a < 0 || raw.a >= CUSTOM_LIMITS.options) errors.push(fail('a', 'Marca cuál de las 4 respuestas es la correcta.'));
  } else if (raw.t === 'truefalse') {
    if (typeof raw.a !== 'boolean') errors.push(fail('a', 'Indica si la frase es verdadera o falsa.'));
    if (raw.o !== undefined && raw.o !== null) errors.push(fail('o', 'Las preguntas de verdadero o falso no llevan respuestas.'));
  } else {
    errors.push(fail('t', `Ese tipo de pregunta no existe. Los que hay son: ${TYPE_NAMES}.`));
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { d: raw.d, t: raw.t, q: question.value, o: options, a: raw.a, x: explanation.value, ...images, ...sound } };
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
