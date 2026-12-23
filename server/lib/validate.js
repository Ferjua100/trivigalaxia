// Validación ligera de parámetros de entrada. Cada helper devuelve el valor ya saneado o lanza
// un AppError 'validation' con un mensaje en español. Uso:
//   const body = v.object(req.body);
//   const grade = v.int(body.grade, 'curso', { min: 1, max: 6 });
//   const mode  = v.oneOf(body.mode, 'modo', ['classic', 'survival']);
//   const ids   = v.array(body.packIds, 'planetas', { min: 1, max: 60, of: (x, n) => v.string(x, n, { max: 40 }) });
// El segundo argumento es el nombre que se enseña en el mensaje. Opciones comunes:
//   { optional: true } o { default: valor } → si el valor es undefined/null devuelve `default` (o undefined)
//   { field: 'grade' } → clave que viaja en error.details.field (por defecto, el mismo nombre del mensaje)
import { errors } from './errors.js';

const fail = (message, field) => { throw errors.validation(message, field ? { field } : undefined); };
const missing = (value) => value === undefined || value === null;

const fieldOf = (name, opts) => opts.field ?? name;

function absent(value, name, opts) {
  if (!missing(value)) return false;
  if (opts.optional || 'default' in opts) return true;
  return fail(`Falta el dato «${name}».`, fieldOf(name, opts));
}

/** Objeto JSON plano (no array). Sin valor → {} si optional. */
export function object(value, name = 'datos', opts = {}) {
  if (absent(value, name, opts)) return opts.default ?? {};
  if (typeof value !== 'object' || Array.isArray(value)) fail(`«${name}» no tiene el formato correcto.`, fieldOf(name, opts));
  return value;
}

/** Cadena. opts: { min, max, trim = true, pattern, patternMessage } */
export function string(value, name, opts = {}) {
  if (absent(value, name, opts)) return opts.default;
  if (typeof value !== 'string') fail(`«${name}» debe ser un texto.`, fieldOf(name, opts));
  const text = opts.trim === false ? value : value.trim();
  const { min = 0, max = 1000 } = opts;
  if (text.length < min) fail(text.length === 0 ? `Falta el dato «${name}».` : `«${name}» debe tener al menos ${min} caracteres.`, fieldOf(name, opts));
  if (text.length > max) fail(`«${name}» no puede tener más de ${max} caracteres.`, fieldOf(name, opts));
  if (opts.pattern && !opts.pattern.test(text)) fail(opts.patternMessage ?? `«${name}» tiene caracteres que no valen.`, fieldOf(name, opts));
  return text;
}

/** Entero. Acepta number entero; con { coerce: true } también cadenas numéricas (para query strings). */
export function int(value, name, opts = {}) {
  if (absent(value, name, opts)) return opts.default;
  let num = value;
  if (opts.coerce && typeof value === 'string' && /^-?\d{1,15}$/.test(value.trim())) num = Number(value.trim());
  if (typeof num !== 'number' || !Number.isInteger(num)) fail(`«${name}» debe ser un número entero.`, fieldOf(name, opts));
  const { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = opts;
  if (num < min || num > max) {
    const range = opts.min !== undefined && opts.max !== undefined ? `entre ${min} y ${max}` : opts.min !== undefined ? `${min} o más` : `${max} o menos`;
    fail(`«${name}» debe ser ${range}.`, fieldOf(name, opts));
  }
  return num;
}

/** Identificador numérico de BD (entero ≥ 1). Acepta cadenas numéricas (parámetros de ruta). */
export const id = (value, name = 'id', opts = {}) => int(value, name, { min: 1, coerce: true, ...opts });

/** Número (entero o decimal) finito. */
export function number(value, name, opts = {}) {
  if (absent(value, name, opts)) return opts.default;
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`«${name}» debe ser un número.`, fieldOf(name, opts));
  const { min = -Infinity, max = Infinity } = opts;
  if (value < min || value > max) fail(`«${name}» está fuera de los límites.`, fieldOf(name, opts));
  return value;
}

/** Booleano. Con { coerce: true } acepta 'true'/'false'/'1'/'0' (query strings). */
export function boolean(value, name, opts = {}) {
  if (absent(value, name, opts)) return opts.default;
  if (opts.coerce && typeof value === 'string') {
    if (value === 'true' || value === '1') return true;
    if (value === 'false' || value === '0') return false;
  }
  if (typeof value !== 'boolean') fail(`«${name}» debe ser verdadero o falso.`, fieldOf(name, opts));
  return value;
}

/** Uno de los valores permitidos (comparación estricta; mezcla números y cadenas sin problema). */
export function oneOf(value, name, allowed, opts = {}) {
  if (absent(value, name, opts)) return opts.default;
  if (!allowed.includes(value)) fail(`«${name}» no es una opción válida.`, fieldOf(name, opts));
  return value;
}

/** Array. opts: { min, max, of: (item, itemName) => saneado, unique } */
export function array(value, name, opts = {}) {
  if (absent(value, name, opts)) return opts.default;
  if (!Array.isArray(value)) fail(`«${name}» debe ser una lista.`, fieldOf(name, opts));
  const { min = 0, max = 100 } = opts;
  if (value.length < min) fail(min === 1 ? `Tienes que elegir al menos un elemento en «${name}».` : `«${name}» necesita al menos ${min} elementos.`, fieldOf(name, opts));
  if (value.length > max) fail(`«${name}» no puede tener más de ${max} elementos.`, fieldOf(name, opts));
  const items = opts.of ? value.map((item, i) => opts.of(item, `${name}[${i}]`)) : [...value];
  if (opts.unique && new Set(items).size !== items.length) fail(`«${name}» tiene elementos repetidos.`, fieldOf(name, opts));
  return items;
}

/** Lanza 'validation' con un mensaje propio (para reglas de negocio sencillas). */
export function check(condition, message, field) {
  if (!condition) fail(message, field);
}

export const v = { object, string, int, id, number, boolean, oneOf, array, check };
export default v;
