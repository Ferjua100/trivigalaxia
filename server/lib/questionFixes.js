// Los cambios que hace el profe en las preguntas del juego (docs/AVISOS.md §3, §5 y §6). Funciones puras: la huella, comprobar lo que escribe, juzgar una
// fila guardada contra lo que se publica ahora y componer las preguntas de un planeta. Quién puede cambiarlas y dónde se guarda: services/questionReports.js.
//
// `rules` = con qué se comprueba ({ hasImage, hasSound, mapOf, checkMap }): lo da services/packs.js, que es quien tiene los catálogos.
import { createHash } from 'node:crypto';
import { questionProblems } from '../../tools/validate-packs.mjs';
import { FORMAT_LIMITS } from '../../shared/formats.js';
import { isHands } from '../../shared/hands.js';
import { applyChanges, changesOf, contentText, editableKeys, floorProblem, isPictureKey, sameSet } from '../../shared/question-reports.js';
import { tidyHands } from '../../shared/teacher-formats.js';
import { CUSTOM_DIFFICULTY_IDS, cleanText, validateQuestion } from '../services/custom/validate.js';
import { isFiltered } from '../services/custom/text.js';
import { parseJson } from '../db/index.js';

const HASH_LENGTH = 32;
/** Huella del contenido de una pregunta: no depende del orden de sus campos, ni de su id. */
export const hashOf = (q) => createHash('sha256').update(contentText(q)).digest('hex').slice(0, HASH_LENGTH);

/**
 * Qué versión de una pregunta es la que se ha enseñado: viaja con su solución y vuelve con el aviso, para no apuntarle a la ya arreglada lo que se dijo de la de antes.
 * @param {object} original la publicada  @param {object} q la enseñada, que puede ser la copia de una partida empezada o de unos deberes ya mandados
 * @returns {string} '' si es la publicada; '?' si no se puede saber (un minijuego que enseña solo algunas de sus parejas)
 */
export function markOf(original, q) {
  if (q === original) return '';
  if (['l', 'o'].some((key) => original[key]?.length !== q[key]?.length)) return '?';
  const changes = changesOf(original, Object.fromEntries(editableKeys(original).map((key) => [key, q[key] ?? null])));
  return changes ? createHash('sha256').update(JSON.stringify(changes)).digest('hex').slice(0, 12) : '';
}

// ───────────────────────── lo que escribe el profe ─────────────────────────

const isLoose = (value) => value === null || ['string', 'boolean'].includes(typeof value) || Number.isFinite(value);
/** Un dato suelto o una lista de datos sueltos: nada de objetos ni de listas dentro de listas. */
const isPlain = (value) => isLoose(value) || (Array.isArray(value) && value.length <= 200 && value.every(isLoose));
const isBlank = (value) => value === null || (typeof value === 'string' && cleanText(value) === '');

/** Ordena lo que llega en un campo: textos sin espacios de más, números como texto donde toca, y vacío (null) lo que se deja en blanco. Lo que ya estaba escrito así no se toca. */
function tidyField(original, key, value, had) {
  if (isPictureKey(key)) return value;
  const isIndex = key === 'a' && ['multiple', 'truefalse', 'clock', 'pay'].includes(original.t);
  const tidy = (one) => {
    if (typeof one === 'string') return had.has(one) ? one : cleanText(one);
    return typeof one === 'number' && !isIndex ? String(one) : one;
  };
  if (key === 'a' && original.t === 'tap') {
    const zones = [value].flat().filter((one) => !isBlank(one)).map(tidy);
    return sameSet(zones, original.a) ? original.a : zones; // las mismas zonas en otro orden son la misma respuesta
  }
  const out = Array.isArray(value) ? value.map(tidy) : tidy(value);
  if (key === 'ok') { const kept = Array.isArray(out) ? out.filter((one) => !isBlank(one)) : out; return Array.isArray(kept) && !kept.length ? null : kept; }
  if (key === 'unit') return isBlank(out) ? null : out;
  if (key === 'ends') return Array.isArray(out) && out.every(isBlank) ? null : out;
  if (key === 'a' && isHands(original)) {
    const read = (a) => tidyHands({ ...original, a }).value?.a; // «16:35», «3,40 €»: como en el editor de los paquetes
    const good = read(out);
    return good === undefined ? out : JSON.stringify(good) === JSON.stringify(read(original.a)) ? original.a : good;
  }
  return out;
}

/** Los textos que ya había en un campo, publicados o cambiados antes: ni se limpian ni pasan el filtro de palabras. */
const textsIn = (key, ...questions) => new Set(questions.flatMap((q) => [q[key]].flat()).filter((one) => typeof one === 'string'));

const letters = (n) => `${n} letras`;
/** Las reglas del contenido oficial que no son las de un paquete de profe, dichas para él: [lo que pone el validador, campo, mensaje]. */
const PLAIN = [
  [/^pregunta "q"/, 'q', () => `La pregunta es demasiado corta (mínimo ${letters(8)}).`],
  [/explicación "x"/, 'x', () => `Escribe la explicación (mínimo ${letters(10)}).`],
  [/^opción (\d) vacía/, 'o', ([, i]) => `Falta «respuesta ${Number(i) + 1}».`, ([, i]) => Number(i)],
  [/^hay opciones repetidas/, 'o', () => 'Hay dos respuestas que son casi iguales.'],
  [/"alt"/, 'alt', () => 'Escribe qué se ve en el dibujo: entre 4 y 120 letras.'],
  [/^"([qx])": el dinero/, null, () => 'El dinero se escribe así: 3,40 € o 3 €.'],
  [/^los números de "o"/, 'o', () => 'Los números no están en orden, o hay dos iguales.'],
  [/^en Fácil solo se escriben/, 'a', () => `En Fácil solo se escriben palabras de hasta ${letters(FORMAT_LIMITS.easyLetters)}.`],
  [/^"img": el reloj/, 'a', () => 'Esa hora no es la que marca el reloj del dibujo.'],
  [/^"purse": la respuesta es vaciar/, 'a', () => 'Se acertaría dando todas las monedas. Pon otra cantidad.'],
  [/^"purse": se contesta con una sola/, 'a', () => 'Se pagaría con una sola moneda o un solo billete. Pon otra cantidad.'],
  [/^"purse": solo hay una forma/, 'a', () => 'Solo habría una manera de pagarlo. Pon otra cantidad.'],
];
function inPlainWords(problem) {
  for (const [pattern, field, message, index] of PLAIN) {
    const found = pattern.exec(problem);
    if (found) return { field: field ?? found[1], ...(index && { index: index(found) }), message: message(found) };
  }
  return { field: 'question', message: 'Así no se puede guardar. Mira que no falte nada y que la respuesta sea la buena.' };
}

/** Fallos en algo que aquí no se puede cambiar (el monedero, los saltos del reloj): lo que hay que cambiar es la respuesta. */
const FIXED_PARTS = Object.freeze({
  purse: 'Con las monedas y los billetes que se dan no se puede pagar eso. Pon otra cantidad.', step: 'Con los saltos de este reloj no se llega a esa hora. Pon otra.', from: 'El reloj ya empieza en esa hora. Pon otra.',
  pieces: 'Eso no se puede pagar como pide la pregunta. Pon otra cantidad.', same: 'Eso no se puede pagar como pide la pregunta. Pon otra cantidad.', fewest: 'Eso no se puede pagar como pide la pregunta. Pon otra cantidad.',
});

/** «l[2]» → { field: 'l', index: 2 }. */
function placeOf(field) {
  const [, name, at] = /^(\w+)(?:\[(\d+)\])?$/.exec(field) ?? [null, field];
  return { field: name, ...(at !== undefined && { index: Number(at) }) };
}

/**
 * Errores de una pregunta ya compuesta, con las reglas de los paquetes de profe (que los dicen campo a campo) y las del contenido oficial.
 * @param {(field: string, text: unknown) => boolean} isOld ¿ese texto ya estaba? El filtro de palabras no lo mira
 * @returns {Array<{ field: string, index?: number, message: string }>}
 */
function errorsOf(q, rules, isOld) {
  const known = () => ({ name: q.say ?? '' }); // el dibujo y el sonido son los publicados: no se eligen aquí
  // Un planeta del juego puede tener preguntas de Experto; un paquete, no.
  const checked = validateQuestion({ ...q, d: Math.min(q.d, Math.max(...CUSTOM_DIFFICULTY_IDS)) }, () => ({ name: '' }), known, rules.checkMap);
  const found = (checked.errors ?? []).map((failure) => ({ ...placeOf(failure.field), message: failure.message, filtered: isFiltered(failure) }))
    .filter(({ field, index, filtered }) => !filtered || !isOld(field, index === undefined ? q[field] : q[field]?.[index]))
    .map(({ filtered, ...failure }) => (Object.hasOwn(FIXED_PARTS, failure.field) ? { field: 'a', message: FIXED_PARTS[failure.field] } : failure));
  if (found.length) return found;
  const { packId, ...official } = q;
  return questionProblems(official, packId, rules).map(inPlainWords);
}

/**
 * Lo que quiere dejar puesto un profe, comprobado.
 * @param {object} original la publicada  @param {object|null} stored los cambios que ya tiene puestos  @param {object} input los campos que manda; los demás se quedan como están
 * @returns {{ changes: object|null }|{ errors: Array<{ field: string, index?: number, message: string }> }} `changes`: solo lo distinto de la publicada; null, nada
 */
export function checkChange(original, stored, input, rules) {
  const before = applyChanges(original, stored), given = {}, errors = [];
  for (const key of editableKeys(original)) {
    if (!Object.hasOwn(input, key) || input[key] === undefined) continue;
    if (!isPlain(input[key])) errors.push({ field: key, message: 'Esto no tiene la forma que toca.' });
    else given[key] = tidyField(original, key, input[key], textsIn(key, original, before));
  }
  if (errors.length) return { errors };
  const changes = changesOf(original, { ...stored, ...given });
  if (!changes) return { changes: null };
  const q = applyChanges(original, changes);
  for (const key of ['li', 'ri', 'oi']) if (key in changes && !sameSet(q[key], original[key])) errors.push({ field: key, message: 'Los dibujos se pueden cambiar de sitio, pero no por otros.' });
  for (const key of original.t === 'match' ? ['l', 'r'] : original.t === 'order' ? ['o'] : []) {
    if (q[key]?.length !== original[key].length) errors.push({ field: key, message: `Tienen que seguir siendo ${original[key].length} tarjetas.` });
  }
  if (!errors.length) errors.push(...errorsOf(q, rules, (field, text) => textsIn(field, original, before).has(text)));
  return errors.length ? { errors } : { changes };
}

// ───────────────────────── lo guardado, sobre lo que se publica ahora ─────────────────────────

/** ¿Siguen valiendo unos cambios guardados? El filtro de palabras ya se miró al guardarlos. */
function stillGood(original, changes, rules) {
  const kept = changesOf(original, changes);
  if (!kept || JSON.stringify(kept) !== JSON.stringify(changes)) return false;
  return errorsOf(applyChanges(original, changes), rules, () => true).length === 0;
}

/**
 * Cómo queda una pregunta con su fila de question_fixes.
 *   stale   la publicada ya no es la que se cambió, o el cambio ya no cumple las reglas: manda la publicada
 *   off     se ha pedido apagarla (composeQuestions puede decir que no)
 *   changes los cambios en vigor, o null    current   la pregunta que sale (o saldría, si está apagada)
 * @param {object} [before] lo que dio la última vez: si es la misma fila, no se vuelve a comprobar
 */
export function judgeFix(original, row, rules, before) {
  if (before && before.original === original && before.row.baseHash === row.baseHash && before.row.changes === row.changes) {
    return { ...before, row, off: !before.stale && Boolean(row.off) };
  }
  let changes = parseJson(row.changes, null), good = row.baseHash === hashOf(original) && (changes ? typeof changes === 'object' : Boolean(row.off) && row.changes === null);
  try {
    good &&= !changes || stillGood(original, changes, rules);
  } catch {
    good = false; // un cambio de otra versión que ya no se entiende no puede impedir que arranque el juego
  }
  if (!good) changes = null;
  return { original, row, stale: !good, off: good && Boolean(row.off), changes, current: changes ? deepFreeze(structuredClone({ ...applyChanges(original, changes) })) : original };
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(deepFreeze); }
  return value;
}

/** ¿Qué le faltaría a ese planeta si se apaga esa pregunta? null: nada (shared/question-reports.js, FIX_FLOORS). @param {object[]} list las encendidas del planeta */
export const missingWithout = (list, { id, d }, pack) => floorProblem(list.filter((q) => q.d === d && q.id !== id), pack);

/**
 * Las preguntas de un planeta con sus cambios: las cambiadas, en su sitio, y sin las apagadas. Las apagadas van en el orden en que vienen y mientras al planeta le
 * queden bastantes; a la que no cabe se le pone `off: false`.
 * @param {{ questions: object[], maps?: boolean, hands?: boolean }} pack publicado  @param {object[]} fixes lo que da judgeFix, por fecha
 * @returns {{ questions: object[], refused: object[] }}
 */
export function composeQuestions(pack, fixes) {
  const byId = new Map(fixes.map((fix) => [fix.original.id, fix])), refused = [];
  let questions = pack.questions.map((q) => byId.get(q.id)?.current ?? q);
  for (const fix of fixes) {
    if (!fix.off) continue;
    if (missingWithout(questions, fix.original, pack)) { fix.off = false; refused.push(fix); } else questions = questions.filter((q) => q.id !== fix.original.id);
  }
  return { questions, refused };
}
