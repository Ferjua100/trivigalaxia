// Textos de los paquetes de profe: limpiarlos, filtrar palabras malsonantes y poner nombre a las imágenes. Funciones puras.
import { findBadWord } from '../../lib/profanity.js';

export { findBadWord };

export const fail = (field, message) => ({ field, message });

const filtered = new WeakSet();
/** Como fail(), para lo que para el filtro de palabras: isFiltered() lo distingue de los demás fallos. */
export function failFiltered(field, message) {
  const failure = fail(field, message);
  filtered.add(failure);
  return failure;
}
export const isFiltered = (failure) => filtered.has(failure);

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
    .replace(/[\u00AD\u115F\u1160\u200B-\u200F\u202A-\u202E\u2060-\u2069\u2800\u3164\uFEFF\uFFA0]/g, '')          // no se ven o le dan la vuelta al texto
    // eslint-disable-next-line no-control-regex -- se eliminan a propósito
    .replace(/[\u0000-\u001F\u007F\s]+/g, ' ')
    .trim();
}

/** Valida un texto libre. Devuelve { value } o { error }. */
export function checkText(value, field, label, { min = 0, max }) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') return { error: fail(field, `«${label}» debe ser un texto.`) };
  const text = cleanText(value);
  if (text.length < min) return { error: fail(field, text.length === 0 ? `Falta «${label}».` : `«${label}» es demasiado corto (mínimo ${min} letras).`) };
  if (text.length > max) return { error: fail(field, `«${label}» es demasiado largo: tiene ${text.length} letras y el máximo son ${max}.`) };
  if (findBadWord(text)) return { error: failFiltered(field, `«${label}» tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!`) };
  return { value: text };
}

/**
 * Donde hay imagen el texto es opcional: el que falte es el nombre del dibujo o «Foto 1» (sin repetir).
 * @param {unknown} texts lo escrito  @param {string[]} names nombre de cada imagen  @param {number} max letras que caben
 */
export function fillNames(texts, names, max) {
  const given = texts === undefined || texts === null ? names.map(() => '') : texts;
  if (!Array.isArray(given) || given.length !== names.length) return given;
  const blank = (text) => text === undefined || text === null || (typeof text === 'string' && cleanText(text) === '');
  const used = new Set(given.filter((text) => !blank(text)).map(normalizeText));
  return given.map((text, i) => {
    if (!blank(text)) return text;
    let name = shownName(names[i], max);
    for (let n = 2; used.has(normalizeText(name)); n++) name = `${shownName(names[i], max - 5)} (${n})`;
    used.add(normalizeText(name));
    return name;
  });
}

/** El nombre de un dibujo, recortado a lo que cabe. */
export const shownName = (name, max) => name.slice(0, max).trim();
