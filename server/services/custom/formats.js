// Los formatos nuevos en los paquetes de profe (docs/FORMATOS.md §5). Unir, ordenar y escribir: las reglas son las de shared/formats.js; aquí se
// limpian los textos, se pone nombre a las tarjetas que solo llevan imagen y se filtran las palabras. Tocar el mapa: custom/maps.js. Poner el reloj y
// pagar: shared/teacher-formats.js, que también usa el editor.
import { FORMAT_LIMITS, formatErrors } from '../../../shared/formats.js';
import { isHands } from '../../../shared/hands.js';
import { tidyHands } from '../../../shared/teacher-formats.js';
import { cleanText, fail, failFiltered, fillNames, findBadWord, shownName } from './text.js';

/** Las columnas de tarjetas de cada tipo: dónde va el texto, dónde la imagen y cuánto cabe. */
const COLUMNS = {
  match: [{ texts: 'l', refs: 'li', max: FORMAT_LIMITS.card }, { texts: 'r', refs: 'ri', max: FORMAT_LIMITS.card }],
  order: [{ texts: 'o', refs: 'oi', max: FORMAT_LIMITS.item }],
  write: [],
};
const BAD_WORD = {
  l: 'Esa tarjeta', r: 'Esa tarjeta', o: 'Esa tarjeta', ends: 'Ese rótulo', unit: 'La unidad', a: 'La respuesta', ok: 'Esa respuesta',
};

/** Texto limpio. Los números de un JSON escrito a mano valen como texto; lo demás se deja para que falle la validación. */
const clean = (value) => (typeof value === 'string' || Number.isFinite(value) ? cleanText(value) : value);
const cleanAll = (list) => (Array.isArray(list) ? list.map(clean) : list);
const isBlank = (value) => value === undefined || value === null || value === '';
/** Lo que el editor deja sin rellenar: nada, o una lista entera de huecos. */
const isEmpty = (value) => isBlank(value) || (Array.isArray(value) && value.every(isBlank));

/** Nombre de la imagen de cada tarjeta. Apunta las que ese profe no puede usar (de las que faltan avisa formatErrors). */
const namesOf = (refs, field, checkImage, errors) => refs.map((ref, i) => {
  const { error, name } = isBlank(ref) ? {} : checkImage(ref);
  if (error) errors.push(fail(`${field}[${i}]`, error));
  return name || `Foto ${i + 1}`;
});

/** Las tarjetas de una columna, con sus imágenes si las lleva. `given` = textos que ha puesto el juego (no se filtran). */
function readColumn(raw, { texts, refs, max }, checkImage, errors) {
  const written = cleanAll(raw[texts]);
  if (isEmpty(raw[refs])) return { [texts]: written };
  if (!Array.isArray(raw[refs]) || raw[refs].length > FORMAT_LIMITS.items.max) return { [texts]: written, [refs]: raw[refs] };
  const names = namesOf(raw[refs], refs, checkImage, errors);
  return { [texts]: fillNames(written, names, max), [refs]: raw[refs], given: new Set(names.map((name) => shownName(name, max))) };
}

/** Lo propio de «escribir»; lo que esté en blanco no se guarda. */
function readWritten({ kind, unit, a, ok }) {
  const others = Array.isArray(ok) ? cleanAll(ok).filter((text) => !isBlank(text)) : ok;
  return { kind: typeof kind === 'string' ? kind : null, ...(!isEmpty(clean(unit)) && { unit: clean(unit) }), a: clean(a), ...(!isEmpty(others) && { ok: others }) };
}

/**
 * Valida y limpia lo propio de una pregunta de formato nuevo (sin d, q, x, img ni alt). Los fallos se añaden a `errors`; el
 * campo de una tarjeta suelta es `l[2]`, `oi[0]`…
 * @param {object} raw  @param {(ref: unknown) => { name: string }|{ error: string }} checkImage  @param {Array<{ field: string, message: string }>} errors
 * @param {(raw: object, errors: object[]) => object} checkMap reglas de las de tocar (services/maps.js, check)
 * @returns {object} solo las claves de su tipo que tenga
 */
export function checkFormat(raw, checkImage, errors, checkMap) {
  if (raw.t === 'tap') return checkMap(raw, errors);
  if (isHands(raw)) {
    const tidy = tidyHands(raw);
    errors.push(...tidy.errors);
    return tidy.value ?? {};
  }
  const given = {};
  const content = raw.t === 'write' ? readWritten(raw) : {};
  for (const column of COLUMNS[raw.t]) {
    const { given: names, ...cards } = readColumn(raw, column, checkImage, errors);
    Object.assign(content, cards);
    given[column.texts] = names;
  }
  const ends = cleanAll(raw.ends);
  if (raw.t === 'order' && !isEmpty(ends)) content.ends = ends;

  const found = formatErrors({ t: raw.t, ...content }).map(({ field, index, message }) => fail(index === undefined ? field : `${field}[${index}]`, message));
  errors.push(...found);
  // Con algo mal ya se va a rechazar: el filtro solo mira lo que cumple las reglas.
  const failed = new Set(found.map(({ field }) => field));
  for (const [field, name] of Object.entries(BAD_WORD)) {
    if (failed.has(field) || content[field] === undefined) continue;
    [content[field]].flat().forEach((text, i) => {
      const at = Array.isArray(content[field]) ? `${field}[${i}]` : field;
      if (failed.has(at) || given[field]?.has(text) || !findBadWord(text)) return;
      errors.push(failFiltered(at, `${name} tiene alguna palabra que no vale aquí. ¡Cámbiala por otra!`));
    });
  }
  return content;
}
