#!/usr/bin/env node
// Valida los paquetes de preguntas: los de texto (content/packs), los de imagen (content/image-questions,
// docs/IMAGENES.md §2), los de formatos nuevos: unir, ordenar y escribir (content/format-questions, docs/FORMATOS.md §1), los
// de sonido, de cualquier formato (content/sound-questions, docs/SONIDO.md §1), los de tocar el mapa (content/map-questions,
// docs/MAPAS.md §2) y los de contestar haciendo: poner el reloj y pagar (content/hands-questions, docs/HACER.md §2).
//   node tools/validate-packs.mjs [id ...] [--strict]    sin ids, todos los del manifiesto
//   node tools/validate-packs.mjs --file <ruta>          un borrador (se puede repetir); el tipo se ve por su contenido:
//        alguna pregunta con "t" clock o pay, o algún id del 501 al 600 → de contestar haciendo;
//        si no, alguna con "t" tap o con "map" → de tocar el mapa (vale aunque el mapa esté sin dibujar, si está en la lista cerrada);
//        si no, alguna con "snd" o algún id desde el 301 → con sonido;
//        si no, alguna con "t" match, order o write, o algún id desde el 201 → de formatos nuevos;
//        si no, alguna con "img" u "oi" → de imagen; si no, de texto
// Un planeta puede tener su archivo de hands-questions antes de estar en el manifiesto: sin ids se comprueba igual, y el juego lo ignora.
// Sin ids comprueba además los crucigramas: los bancos de content/crosswords y lo montado con ellos (docs/CRUCIGRAMAS.md §6.1).
// Sale con código 1 si hay errores (con --strict, también si hay avisos).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { DIFFICULTY_IDS } from '../shared/constants.js';
import { FORMAT_KEYS, FORMAT_LIMITS, FORMAT_NAMES, formatErrors, isNewFormat, normalizeWritten, redundantAlternatives } from '../shared/formats.js';
import { handsQuestionErrors, isHands, moneyText } from '../shared/hands.js';
import { mapQuestionErrors } from '../shared/maps.js';
import { SOUND_LIMITS } from '../shared/sounds.js';
import { NEW_MAPS, checkBank, readBanks } from './crosswords/bank.mjs';
import { checkRepeats } from './crosswords/repetidas.mjs';
import { buildPuzzles, checkPuzzles, mountedBanks, stringify } from './crosswords/build.mjs';
import { buildGiants, checkExpert, stringifyGiants } from './crosswords/especiales.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'content/packs.manifest.json'), 'utf8'));

// 100 preguntas por dificultad (1-4: Fácil, Media, Difícil y Experto) = 400 por planeta. Entre el 12 y el 28 %
// de cada dificultad son de verdadero/falso (de 100: entre 12 y 28), mezclando verdaderas y falsas.
// Las de texto escritas después para los contenidos con pocas (docs/DEBERES.md §23.1) van en el mismo archivo desde el 601, sin tope: las otras 100 siguen siendo 100.
export const EXTRA_TEXT = { firstNumber: 601 };
export const LIMITS = { q: 150, o: 42, x: 180, altMin: 4, alt: 120, perDifficulty: 100, minTrueFalseShare: 0.12, maxTrueFalseShare: 0.28 };
// Preguntas con imagen por planeta y dificultad: el mínimo (error si faltan) y lo que se busca (aviso); en los de `goalIn`, lo mismo en las cuatro. Ids desde el 101.
export const IMAGE_LIMITS = { min: { 1: 30, 2: 20, 3: 15, 4: 8 }, goal: { 1: 40, 2: 30, 3: 20, 4: 10 }, goalIn: { laboratorio: 30, monumentos: 30, superheroes: 30, magia: 30, cine: 30, videojuegos: 30, musica: 25, personajes: 30, futbol: 30, libros: 30 }, firstNumber: 101, maxFamilyShare: 0.4, maxUses: 2 };
// Fotos de verdad (`real:`, docs/IMAGENES.md §10): sus preguntas van en el mismo archivo, desde el 701, y no cuentan para el tope por familia: cada una es distinta.
export const REAL_PHOTOS = { prefix: 'real:', firstNumber: 701 };
// Formatos nuevos por planeta y dificultad: 10 de unir y 10 entre ordenar y escribir (aviso si faltan; error si faltan más de 2). Ids desde el 201.
export const FORMAT_PACK = { goal: 10, maxMissing: 2, firstNumber: 201, minEach: 8, easyPictures: 7 };
// Con sonido: no hay mínimo por planeta (docs/SONIDO.md §1). Ids desde el 301.
export const SOUND_PACK = { firstNumber: 301, maxUses: 3 };
// Tocar el mapa: en un planeta de mapas ("maps": true en el manifiesto), 50 por dificultad como mínimo y otras 50 de elegir con dibujo; en los demás,
// sin mínimo. Ids desde el 401. Por dificultad, avisa si un mapa sale en más de `perMap` o si una zona es la respuesta más de `perZone` veces.
export const MAP_PACK = { firstNumber: 401, perDifficulty: 50, perMap: 10, perZone: 2 };
// Contestar haciendo: 25 por dificultad en los planetas `goalIn` (aviso si faltan); en los demás, sin mínimo. Ids desde el 501. Por dificultad, avisa si
// una respuesta (o un monedero) sale más de `perAnswer` (o `perPurse`) veces.
export const HANDS_PACK = { firstNumber: 501, goal: 25, goalIn: ['relojes', 'dinero'], perAnswer: 2, perPurse: 2 };
/** Unir, ordenar y escribir: lo que va en content/format-questions y lo que puede llevar sonido. Tocar el mapa va en su propio archivo. */
const isCardFormat = (t) => ['match', 'order', 'write'].includes(t);
const DIFFICULTY_LIST = DIFFICULTY_IDS.join(', ').replace(/, (\d+)$/, ' o $1'); // «1, 2, 3 o 4»
const ID_DIGITS = `[${DIFFICULTY_IDS.join('')}]`;
// el signo menos cuenta: «−5 °C» no es «5 °C»
const norm = (s) => s.toLowerCase().replace(/(?<![\p{L}\d])[−-](?=\d)/gu, 'menos ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// «Todas las anteriores», «A y B»… El «a y b» va suelto: «Roja y blanca» o «Antigua y Barbuda» sí valen.
export const TRICK_OPTION = /todas las anteriores|ninguna de las anteriores|(?<![\p{L}\d])a y b(?![\p{L}\d])/iu;

const zeros = () => Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, 0]));
const isText = (s) => typeof s === 'string' && s.trim() !== '';

/** Errores en lo que es común a todas: claves, id, dificultad, enunciado y explicación. @param {string[]} keys las que puede llevar */
function baseErrors(qu, id, keys) {
  const errors = [], E = (m) => errors.push(m);
  const extra = Object.keys(qu).filter((k) => !['id', 'd', 't', 'q', 'x', ...keys].includes(k));
  if (extra.length) E(`claves desconocidas ${extra.join(',')}`);
  if (typeof qu.id !== 'string' || !new RegExp(`^${id}-${ID_DIGITS}-\\d{3}$`).test(qu.id)) E(`id debe ser "${id}-<d>-<NNN>"`);
  if (!DIFFICULTY_IDS.includes(qu.d)) { E(`"d" debe ser ${DIFFICULTY_LIST}`); return errors; }
  if (typeof qu.id === 'string' && qu.id.split('-').at(-2) !== String(qu.d)) E(`el id no coincide con la dificultad d=${qu.d}`);
  if (typeof qu.q !== 'string' || qu.q.trim().length < 8) E('pregunta "q" vacía o muy corta');
  else {
    if (qu.q.length > LIMITS.q) E(`"q" supera ${LIMITS.q} caracteres (${qu.q.length})`);
    if (qu.q !== qu.q.trim()) E('"q" con espacios al inicio/final');
  }
  if (typeof qu.x !== 'string' || qu.x.trim().length < 10) E('falta la explicación "x"');
  else if (qu.x.length > LIMITS.x) E(`"x" supera ${LIMITS.x} caracteres (${qu.x.length})`);
  return errors;
}

/** Errores de una pregunta suelta de las de siempre, de texto o de imagen. @param {string[]} extraKeys */
function questionErrors(qu, id, extraKeys = []) {
  const errors = baseErrors(qu, id, ['o', 'a', ...extraKeys]), E = (m) => errors.push(m);
  if (!DIFFICULTY_IDS.includes(qu.d)) return errors;
  if (qu.t === 'multiple') {
    if (!Array.isArray(qu.o) || qu.o.length !== 4) { E('"o" debe tener exactamente 4 opciones'); return errors; }
    qu.o.forEach((o, j) => {
      if (!isText(o)) E(`opción ${j} vacía`);
      else if (o.length > LIMITS.o) E(`opción ${j} supera ${LIMITS.o} caracteres (${o.length})`);
      else if (o !== o.trim()) E(`opción ${j} con espacios al inicio/final`);
    });
    if (new Set(qu.o.map((o) => norm(String(o)))).size !== 4) E('hay opciones repetidas');
    if (!Number.isInteger(qu.a) || qu.a < 0 || qu.a > 3) E('"a" debe ser el índice 0-3 de la opción correcta');
    if (qu.o.some((o) => TRICK_OPTION.test(String(o)))) E('no uses "todas/ninguna de las anteriores" (las opciones se barajan)');
  } else if (qu.t === 'truefalse') {
    if (typeof qu.a !== 'boolean') E('en truefalse "a" debe ser true o false');
    if ('o' in qu) E('truefalse no lleva "o"');
  } else E('"t" debe ser "multiple" o "truefalse"');
  return errors;
}

/** ¿Es de las escritas después para un contenido con pocas? */
const isExtraText = (qu) => Number(/-(\d{3})$/.exec(qu?.id)?.[1]) >= EXTRA_TEXT.firstNumber;

/** Recuento por dificultad: todas, las de verdadero/falso y, de esas, las verdaderas. */
function tally(questions) {
  const count = zeros(), tf = zeros(), tfTrue = zeros();
  for (const qu of questions) {
    if (!DIFFICULTY_IDS.includes(qu?.d)) continue;
    count[qu.d]++;
    if (qu.t === 'truefalse') { tf[qu.d]++; if (qu.a === true) tfTrue[qu.d]++; }
  }
  return { count, tf, tfTrue };
}

/** Aviso si la correcta cae casi siempre en el mismo sitio. */
function warnPositions(questions, W) {
  const multi = questions.filter((q) => q?.t === 'multiple' && Number.isInteger(q.a));
  const pos = [0, 0, 0, 0]; multi.forEach((q) => pos[q.a]++);
  if (multi.length >= 40 && Math.max(...pos) > multi.length * 0.45) W(`la respuesta correcta está casi siempre en la misma posición (${pos.join('/')}); varíala`);
}

/** Paquete de texto (content/packs/<id>.json). */
export function validatePack(pack, id) {
  const errors = [], warnings = [];
  const E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pack || typeof pack !== 'object') return { errors: ['no es un objeto JSON'], warnings };
  if (pack.id !== id) E(`"id" debe ser "${id}" (es "${pack.id}")`);
  if (!Array.isArray(pack.questions)) return { errors: [...errors, 'falta el array "questions"'], warnings };
  const seenIds = new Set(), seenQ = new Map();
  pack.questions.forEach((qu, i) => {
    const at = `[${i}] ${qu?.id ?? '(sin id)'}`;
    if (!qu || typeof qu !== 'object') return E(`${at}: no es un objeto`);
    if (seenIds.has(qu.id)) E(`${at}: id repetido`);
    seenIds.add(qu.id);
    questionErrors(qu, id).forEach((m) => E(`${at}: ${m}`));
    if (!isText(qu.q)) return;
    const k = norm(qu.q);
    if (seenQ.has(k)) E(`${at}: pregunta duplicada de ${seenQ.get(k)}`);
    seenQ.set(k, qu.id);
  });
  const { count, tf, tfTrue } = tally(pack.questions), base = tally(pack.questions.filter((qu) => !isExtraText(qu))).count;
  for (const d of DIFFICULTY_IDS) {
    if (base[d] !== LIMITS.perDifficulty) E(`dificultad ${d}: hay ${base[d]} preguntas, deben ser ${LIMITS.perDifficulty} (las de más, desde el ${EXTRA_TEXT.firstNumber})`);
    const share = count[d] ? tf[d] / count[d] : 0;
    if (share < LIMITS.minTrueFalseShare || share > LIMITS.maxTrueFalseShare) {
      E(`dificultad ${d}: ${tf[d]} de verdadero/falso de ${count[d]} (${Math.round(share * 100)} %; deben ser entre el ${LIMITS.minTrueFalseShare * 100} y el ${LIMITS.maxTrueFalseShare * 100} %)`);
    }
    else if (tfTrue[d] === 0 || tfTrue[d] === tf[d]) E(`dificultad ${d}: los verdadero/falso deben mezclar verdaderas y falsas`);
  }
  warnPositions(pack.questions, W);
  return { errors, warnings };
}

/** ¿Es una foto de verdad? */
const isRealPhoto = (ref) => isText(ref) && ref.startsWith(REAL_PHOTOS.prefix);

/** Errores de `img`, `alt` y `oi`. `hasImage(ref)` dice si la referencia se puede dibujar; `required`, si hace falta alguna. */
function pictureErrors(qu, hasImage, required) {
  const errors = [], E = (m) => errors.push(m);
  const check = (ref, where) => {
    if (!isText(ref)) E(`${where} debe ser una referencia («bandera:it»)`);
    else if (!hasImage(ref)) E(`${where}: no existe la imagen «${ref}»`);
  };
  if (required && !('img' in qu) && !('oi' in qu)) E('no lleva ninguna imagen ("img" u "oi")');
  if ('img' in qu) {
    check(qu.img, '"img"');
    if (!isText(qu.alt)) E('con "img" hace falta "alt" (qué se ve, sin dar la respuesta)');
    else if (qu.alt.length < LIMITS.altMin || qu.alt.length > LIMITS.alt) E(`"alt" debe tener entre ${LIMITS.altMin} y ${LIMITS.alt} caracteres (${qu.alt.length})`);
    else if (qu.alt !== qu.alt.trim()) E('"alt" con espacios al inicio/final');
  } else if ('alt' in qu) E('"alt" sin "img"');
  if ('oi' in qu) {
    if (qu.t !== 'multiple') E('"oi" solo vale en "multiple"');
    if (!Array.isArray(qu.oi) || qu.oi.length !== 4) E('"oi" debe tener exactamente 4 imágenes');
    else {
      qu.oi.forEach((ref, j) => check(ref, `"oi" ${j}`));
      if (new Set(qu.oi).size !== 4) E('"oi" tiene imágenes repetidas');
      if (new Set(qu.oi.map(isRealPhoto)).size > 1) E('"oi" mezcla fotos de verdad con dibujos, y así se adivina');
    }
  }
  return errors;
}

/** Repeticiones y reparto de las imágenes (docs/IMAGENES.md §6): solo avisos. */
function warnPictures(questions, W, imageOnly) {
  const uses = new Map(), families = new Map();
  for (const qu of questions) {
    const refs = [qu.img, ...(qu.oi ?? [])].filter(isText);
    // En Banderas la misma bandera sale muchas veces como respuesta de relleno: ahí solo se cuentan las de la pregunta.
    for (const ref of imageOnly ? [qu.img].filter(isText) : refs) uses.set(ref, (uses.get(ref) ?? 0) + 1);
    for (const family of new Set(refs.map((ref) => ref.split(':')[0]))) families.set(family, (families.get(family) ?? 0) + 1);
    const right = qu.t === 'multiple' ? norm(qu.o[qu.a]) : '';
    const says = (text) => right.length > 2 && ` ${norm(text)} `.includes(` ${right} `);
    if (qu.img && says(qu.alt)) W(`${qu.id}: el "alt" dice la respuesta («${qu.o[qu.a]}»)`);
    if (qu.oi && says(qu.q)) W(`${qu.id}: el texto de la respuesta correcta ya está en el enunciado; en "o" describe lo que se ve`);
  }
  const often = [...uses].filter(([, n]) => n > IMAGE_LIMITS.maxUses);
  if (often.length) W(`imágenes usadas más de ${IMAGE_LIMITS.maxUses} veces: ${often.map(([ref, n]) => `${ref} (${n})`).join(', ')}`);
  if (!imageOnly) for (const [family, n] of families) if (`${family}:` !== REAL_PHOTOS.prefix && n > questions.length * IMAGE_LIMITS.maxFamilyShare) W(`la familia «${family}» sale en ${n} de ${questions.length} preguntas (máximo recomendado, el ${IMAGE_LIMITS.maxFamilyShare * 100} %)`);
}

/**
 * Preguntas con imagen de un planeta (content/image-questions/<id>.json).
 * @param {unknown} pack @param {string} id @param {(ref: string) => boolean} hasImage
 * @param {{ imageOnly?: boolean }} [opts] imageOnly = el planeta no tiene otro archivo (Banderas): aquí van sus 100 o más por
 *        dificultad, desde la 001, y alguna puede no llevar imagen
 *        `maps` = es un planeta de mapas (docs/MAPAS.md §2): 50 por dificultad como mínimo, y todas con dibujo
 * @returns {{ errors: string[], warnings: string[], valid: object[] }} valid = las preguntas sin ningún error propio (el
 *          servidor juega con esas aunque el archivo tenga otras mal o no llegue a los mínimos)
 */
export function validateImagePack(pack, id, hasImage, { imageOnly = false, maps = false } = {}) {
  const perDifficulty = maps ? MAP_PACK.perDifficulty : LIMITS.perDifficulty;
  const errors = [], warnings = [], valid = [];
  const E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pack || typeof pack !== 'object') return { errors: ['no es un objeto JSON'], warnings, valid };
  if (pack.id !== id || !Array.isArray(pack.questions)) return { errors: [pack.id !== id ? `"id" debe ser "${id}" (es "${pack.id}")` : 'falta el array "questions"'], warnings, valid };
  const seenIds = new Set(), seenQ = new Map();
  pack.questions.forEach((qu, i) => {
    const at = `[${i}] ${qu?.id ?? '(sin id)'}`;
    if (!qu || typeof qu !== 'object') return E(`${at}: no es un objeto`);
    const mine = [...questionErrors(qu, id, ['img', 'alt', 'oi']), ...pictureErrors(qu, hasImage, !imageOnly || maps)];
    if (!imageOnly && Number(String(qu.id).slice(-3)) < IMAGE_LIMITS.firstNumber) mine.push(`los ids de las preguntas con imagen empiezan en el ${IMAGE_LIMITS.firstNumber}`);
    if (!imageOnly && Number(String(qu.id).slice(-3)) >= REAL_PHOTOS.firstNumber && ![qu.img, ...(Array.isArray(qu.oi) ? qu.oi : [])].some(isRealPhoto)) mine.push(`del ${REAL_PHOTOS.firstNumber} en adelante solo van las de fotos de verdad`);
    if (seenIds.has(qu.id)) mine.push('id repetido');
    seenIds.add(qu.id);
    // «¿De qué país es esta bandera?» se repite con razón: lo que no se puede repetir es el enunciado con la misma imagen.
    const k = [norm(String(qu.q)), qu.img, ...(Array.isArray(qu.oi) ? [...qu.oi].sort() : [])].join('|');
    if (seenQ.has(k)) mine.push(`pregunta duplicada de ${seenQ.get(k)}`);
    seenQ.set(k, qu.id);
    mine.forEach((m) => E(`${at}: ${m}`));
    if (!mine.length) valid.push(qu);
  });
  const { count, tf } = tally(pack.questions), goal = (d) => IMAGE_LIMITS.goalIn[id] ?? IMAGE_LIMITS.goal[d];
  for (const d of DIFFICULTY_IDS) {
    if (imageOnly || maps) { if (count[d] < perDifficulty) E(`dificultad ${d}: hay ${count[d]} preguntas, el mínimo es ${perDifficulty}`); }
    else if (count[d] < IMAGE_LIMITS.min[d]) E(`dificultad ${d}: hay ${count[d]} preguntas con imagen, el mínimo es ${IMAGE_LIMITS.min[d]}`);
    else if (count[d] < goal(d)) W(`dificultad ${d}: hay ${count[d]} preguntas con imagen, se buscan ${goal(d)}`);
    if (tf[d] > count[d] * LIMITS.maxTrueFalseShare) E(`dificultad ${d}: ${tf[d]} de verdadero/falso de ${count[d]} (como mucho el ${LIMITS.maxTrueFalseShare * 100} %)`);
  }
  // Las banderas de países van todas en su planeta (docs/IMAGENES.md §7).
  const flags = imageOnly ? [] : valid.filter((qu) => [qu.img, ...(qu.oi ?? [])].some((ref) => ref?.startsWith('bandera:')));
  if (flags.length) E(`las banderas solo van en el planeta Banderas: ${flags.map((qu) => qu.id).join(', ')}`);
  warnPositions(pack.questions, W);
  warnPictures(valid, W, imageOnly);
  return { errors, warnings, valid };
}

const isNumber = (text) => normalizeWritten('number', String(text)) !== '';
/** Lo que en una pregunta de formato nuevo no es un error de forma, pero en el contenido oficial no puede pasar. */
function officialFormatErrors(qu, hasImage) {
  const errors = [], E = (m) => errors.push(m);
  const check = (ref, where) => { if (isText(ref) && !hasImage(ref)) E(`${where}: no existe la imagen «${ref}»`); };
  for (const field of ['li', 'ri', 'oi']) if (Array.isArray(qu[field])) qu[field].forEach((ref, j) => check(ref, `"${field}" ${j}`));
  if (qu.t === 'order' && qu.o.every(isNumber)) {
    const values = qu.o.map((text) => Number(normalizeWritten('number', text)));
    const steps = values.slice(1).map((value, i) => Math.sign(value - values[i]));
    if (steps.some((step) => step === 0 || step !== steps[0])) E('los números de "o" no están ordenados (o hay dos iguales)');
  }
  if (qu.t === 'write' && qu.kind === 'text' && qu.d === 1) {
    const letters = [...normalizeWritten('text', qu.a)].length;
    if (letters > FORMAT_LIMITS.easyLetters) E(`en Fácil solo se escriben palabras de hasta ${FORMAT_LIMITS.easyLetters} letras («${qu.a}» tiene ${letters})`);
  }
  return errors;
}

/** Todas las referencias de una pregunta de formato nuevo. */
const refsOf = (qu) => [qu.img, qu.li, qu.ri, qu.oi].flat().filter(isText);

/** Clave para ver si se repite: enunciado + tarjetas. Los signos cuentan: «3 + 4» y «3 × 4» son dos preguntas. */
function formatKey(qu) {
  const plain = (text) => String(text).toLowerCase().replace(/\s+/g, ' ').trim();
  const cards = qu.t === 'match' ? qu.l.map((text, i) => `${plain(text)}→${plain(qu.r[i])}`).sort() : qu.t === 'order' ? qu.o.map(plain) : [plain(qu.a)];
  return [qu.t, plain(qu.q), ...cards, ...refsOf(qu).sort()].join('|');
}

/** Avisos de una pregunta: tarjetas que dicen su pareja, alternativas que sobran, la imagen que da la respuesta. */
function warnFormat(qu, W) {
  const says = (text, answer) => norm(answer).length > 2 && ` ${norm(text)} `.includes(` ${norm(answer)} `);
  if (qu.t === 'match') qu.l.forEach((text, i) => { if (says(text, qu.r[i]) || says(qu.r[i], text)) W(`${qu.id}: la tarjeta «${text}» dice cuál es su pareja («${qu.r[i]}»)`); });
  if (qu.t !== 'write') return;
  for (const i of redundantAlternatives(qu)) W(`${qu.id}: la alternativa «${qu.ok[i]}» sobra, ya valía sin ponerla`);
  if (qu.img && says(qu.alt, qu.a)) W(`${qu.id}: el "alt" dice la respuesta («${qu.a}»)`);
  if (qu.kind === 'text' && says(qu.q, qu.a)) W(`${qu.id}: el enunciado ya dice la respuesta («${qu.a}»)`);
}

/** Errores de una pregunta de formato nuevo: `shape`, si no se puede ni jugar, y todos. @param {string[]} extraKeys */
function formatQuestionErrors(qu, id, hasImage, extraKeys = []) {
  const shape = formatErrors(qu);
  const { oi, ...rest } = qu; // las de las tarjetas las miran formatErrors y officialFormatErrors
  return { shape, errors: [
    ...baseErrors(qu, id, [...FORMAT_KEYS[qu.t], 'img', 'alt', ...extraKeys]),
    ...shape.map(({ field, message }) => `"${field}": ${message}`),
    ...pictureErrors(rest, hasImage, false),
    ...(shape.length ? [] : officialFormatErrors(qu, hasImage)),
  ] };
}

/**
 * Preguntas de unir, ordenar y escribir de un planeta (content/format-questions/<id>.json, docs/FORMATOS.md §1).
 * @param {unknown} pack @param {string} id @param {(ref: string) => boolean} hasImage
 * @param {{ maps?: boolean }} [opts] maps = es un planeta de mapas: todas llevan algún dibujo
 * @returns {{ errors: string[], warnings: string[], valid: object[] }} como validateImagePack: el servidor juega con las `valid`
 */
export function validateFormatPack(pack, id, hasImage, { maps = false } = {}) {
  const errors = [], warnings = [], valid = [];
  const E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pack || typeof pack !== 'object') return { errors: ['no es un objeto JSON'], warnings, valid };
  if (pack.id !== id || !Array.isArray(pack.questions)) return { errors: [pack.id !== id ? `"id" debe ser "${id}" (es "${pack.id}")` : 'falta el array "questions"'], warnings, valid };
  const seenIds = new Set(), seenQ = new Map();
  pack.questions.forEach((qu, i) => {
    const at = `[${i}] ${qu?.id ?? '(sin id)'}`;
    if (!qu || typeof qu !== 'object') return E(`${at}: no es un objeto`);
    if (!isCardFormat(qu.t)) return E(`${at}: "t" debe ser "match", "order" o "write"`);
    const { shape, errors: mine } = formatQuestionErrors(qu, id, hasImage);
    if (maps && !refsOf(qu).length) mine.push('en un planeta de mapas todas llevan un mapa o un plano');
    if (Number(String(qu.id).slice(-3)) < FORMAT_PACK.firstNumber) mine.push(`los ids de los formatos nuevos empiezan en el ${FORMAT_PACK.firstNumber}`);
    if (id !== 'banderas' && refsOf(qu).some((ref) => ref.startsWith('bandera:'))) mine.push('las banderas solo van en el planeta Banderas');
    if (seenIds.has(qu.id)) mine.push('id repetido');
    seenIds.add(qu.id);
    if (!shape.length) {
      const k = formatKey(qu);
      if (seenQ.has(k)) mine.push(`pregunta duplicada de ${seenQ.get(k)}`);
      seenQ.set(k, qu.id);
    }
    mine.forEach((m) => E(`${at}: ${m}`));
    if (mine.length) return undefined;
    warnFormat(qu, W);
    valid.push(qu);
    return undefined;
  });
  const all = pack.questions.filter((qu) => isCardFormat(qu?.t));
  for (const d of DIFFICULTY_IDS) {
    const mine = all.filter((qu) => qu.d === d);
    const match = mine.filter((qu) => qu.t === 'match');
    for (const [name, n] of [['de unir', match.length], ['de ordenar o escribir', mine.length - match.length]]) {
      if (n < FORMAT_PACK.goal - FORMAT_PACK.maxMissing) E(`dificultad ${d}: hay ${n} ${name}, el mínimo es ${FORMAT_PACK.goal - FORMAT_PACK.maxMissing}`);
      else if (n < FORMAT_PACK.goal) W(`dificultad ${d}: hay ${n} ${name}, se buscan ${FORMAT_PACK.goal}`);
    }
    const drawn = match.filter((qu) => qu.li || qu.ri).length;
    if (d === 1 && drawn < FORMAT_PACK.easyPictures) W(`en Fácil llevan dibujos ${drawn} de las ${match.length} de unir (al menos ${FORMAT_PACK.easyPictures})`);
  }
  for (const t of ['order', 'write']) {
    const n = all.filter((qu) => qu.t === t).length;
    if (n < FORMAT_PACK.minEach) W(`hay ${n} de «${FORMAT_NAMES[t]}» en total, se buscan al menos ${FORMAT_PACK.minEach} si el tema da para ello`);
  }
  const uses = new Map();
  for (const qu of valid) for (const ref of refsOf(qu)) uses.set(ref, (uses.get(ref) ?? 0) + 1);
  const often = [...uses].filter(([, n]) => n > IMAGE_LIMITS.maxUses);
  if (often.length) W(`imágenes usadas más de ${IMAGE_LIMITS.maxUses} veces: ${often.map(([ref, n]) => `${ref} (${n})`).join(', ')}`);
  return { errors, warnings, valid };
}

/** Errores de `snd` y `say`. */
function soundErrors(qu, hasSound) {
  const errors = [], E = (m) => errors.push(m);
  const { min, max } = SOUND_LIMITS.say;
  if (!isText(qu.snd)) E('falta "snd" (la referencia del sonido, «voz-en:umbrella»)');
  else if (!hasSound(qu.snd)) E(`"snd": no existe el sonido «${qu.snd}»`);
  if (!isText(qu.say)) E('falta "say" (qué se oye)');
  else if (qu.say.length < min || qu.say.length > max) E(`"say" debe tener entre ${min} y ${max} caracteres (${qu.say.length})`);
  else if (qu.say !== qu.say.trim()) E('"say" con espacios al inicio/final');
  return errors;
}

/**
 * Preguntas con sonido de un planeta, de cualquier formato (content/sound-questions/<id>.json, docs/SONIDO.md §1).
 * @param {unknown} pack @param {string} id @param {(ref: string) => boolean} hasImage @param {(ref: string) => boolean} hasSound
 * @returns {{ errors: string[], warnings: string[], valid: object[] }} como validateImagePack: el servidor juega con las `valid`
 */
export function validateSoundPack(pack, id, hasImage, hasSound) {
  const errors = [], warnings = [], valid = [];
  const E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pack || typeof pack !== 'object') return { errors: ['no es un objeto JSON'], warnings, valid };
  if (pack.id !== id || !Array.isArray(pack.questions)) return { errors: [pack.id !== id ? `"id" debe ser "${id}" (es "${pack.id}")` : 'falta el array "questions"'], warnings, valid };
  const seenIds = new Set(), seenQ = new Map(), uses = new Map();
  pack.questions.forEach((qu, i) => {
    const at = `[${i}] ${qu?.id ?? '(sin id)'}`;
    if (!qu || typeof qu !== 'object') return E(`${at}: no es un objeto`);
    if (qu.t === 'tap') return E(`${at}: las de tocar el mapa van en content/map-questions, sin sonido`);
    if (isHands(qu)) return E(`${at}: las de poner el reloj y pagar van en content/hands-questions, sin sonido`);
    const asNew = isNewFormat(qu.t) ? formatQuestionErrors(qu, id, hasImage, ['snd', 'say']) : null;
    const mine = [...(asNew?.errors ?? [...questionErrors(qu, id, ['img', 'alt', 'oi', 'snd', 'say']), ...pictureErrors(qu, hasImage, false)]), ...soundErrors(qu, hasSound)];
    if (Number(String(qu.id).slice(-3)) < SOUND_PACK.firstNumber) mine.push(`los ids de las preguntas con sonido empiezan en el ${SOUND_PACK.firstNumber}`);
    if (id !== 'banderas' && refsOf(qu).some((ref) => ref.startsWith('bandera:'))) mine.push('las banderas solo van en el planeta Banderas');
    if (seenIds.has(qu.id)) mine.push('id repetido');
    seenIds.add(qu.id);
    // «¿Qué instrumento suena?» se repite con razón: lo que no se puede repetir es el enunciado con el mismo sonido.
    const k = [norm(String(qu.q)), qu.snd, ...refsOf(qu).sort()].join('|');
    if (seenQ.has(k)) mine.push(`pregunta duplicada de ${seenQ.get(k)}`);
    seenQ.set(k, qu.id);
    mine.forEach((m) => E(`${at}: ${m}`));
    if (mine.length) return undefined;
    if (norm(qu.say).length > 2 && ` ${norm(qu.q)} `.includes(` ${norm(qu.say)} `)) W(`${qu.id}: el enunciado ya dice lo que se oye («${qu.say}»)`);
    uses.set(qu.snd, (uses.get(qu.snd) ?? 0) + 1);
    valid.push(qu);
    return undefined;
  });
  const { count, tf } = tally(valid);
  for (const d of DIFFICULTY_IDS) if (tf[d] > Math.max(2, count[d] * LIMITS.maxTrueFalseShare)) W(`dificultad ${d}: ${tf[d]} de verdadero/falso de ${count[d]}`);
  const often = [...uses].filter(([, n]) => n > SOUND_PACK.maxUses);
  if (often.length) W(`sonidos usados más de ${SOUND_PACK.maxUses} veces: ${often.map(([ref, n]) => `${ref} (${n})`).join(', ')}`);
  warnPositions(valid, W);
  return { errors, warnings, valid };
}

/**
 * Preguntas de tocar el mapa de un planeta (content/map-questions/<id>.json, docs/MAPAS.md §2).
 * @param {unknown} pack @param {string} id
 * @param {(map: string) => { zones: object, points?: object, d?: number[], draft?: boolean }|null} mapOf la ficha de cada mapa (content/maps.json)
 * @param {{ maps?: boolean }} [opts] maps = es un planeta de mapas: 50 por dificultad como mínimo
 * @returns {{ errors: string[], warnings: string[], valid: object[] }} como validateImagePack: el servidor juega con las `valid`
 */
export function validateMapPack(pack, id, mapOf, { maps = false } = {}) {
  const errors = [], warnings = [], valid = [];
  const E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pack || typeof pack !== 'object') return { errors: ['no es un objeto JSON'], warnings, valid };
  if (pack.id !== id || !Array.isArray(pack.questions)) return { errors: [pack.id !== id ? `"id" debe ser "${id}" (es "${pack.id}")` : 'falta el array "questions"'], warnings, valid };
  const seenIds = new Set(), seenQ = new Map(), drafts = new Set();
  pack.questions.forEach((qu, i) => {
    const at = `[${i}] ${qu?.id ?? '(sin id)'}`;
    if (!qu || typeof qu !== 'object') return E(`${at}: no es un objeto`);
    if (qu.t !== 'tap') return E(`${at}: "t" debe ser "tap"`);
    const shape = formatErrors(qu).map(({ field, message }) => `"${field}": ${message}`), map = mapOf(qu.map);
    const mine = [...baseErrors(qu, id, FORMAT_KEYS.tap), ...shape, ...(shape.length ? [] : mapQuestionErrors(qu, map))];
    if (Number(String(qu.id).slice(-3)) < MAP_PACK.firstNumber) mine.push(`los ids de tocar el mapa empiezan en el ${MAP_PACK.firstNumber}`);
    if (seenIds.has(qu.id)) mine.push('id repetido');
    seenIds.add(qu.id);
    const k = [norm(String(qu.q)), qu.map, qu.pin, qu.look].join('|');
    if (seenQ.has(k)) mine.push(`pregunta duplicada de ${seenQ.get(k)}`);
    seenQ.set(k, qu.id);
    mine.forEach((m) => E(`${at}: ${m}`));
    if (mine.length) return undefined;
    if (map.draft) drafts.add(qu.map);
    if (map.d && !map.d.includes(qu.d)) W(`${qu.id}: el mapa «${qu.map}» está pensado para las dificultades ${map.d.join(', ')}`);
    valid.push(qu);
    return undefined;
  });
  const tooMany = (key, most, what) => {
    for (const d of DIFFICULTY_IDS) for (const [name, list] of Map.groupBy(valid.filter((qu) => qu.d === d), key)) if (list.length > most) W(`dificultad ${d}: ${what} «${name}» sale en ${list.length} (como mucho, ${most})`);
  };
  tooMany((qu) => qu.map, MAP_PACK.perMap, 'el mapa');
  tooMany((qu) => `${qu.map}: ${[...qu.a].sort().join('+')}`, MAP_PACK.perZone, 'la respuesta');
  if (maps) for (const [d, n] of Object.entries(tally(pack.questions).count)) if (n < MAP_PACK.perDifficulty) E(`dificultad ${d}: hay ${n} de tocar, el mínimo es ${MAP_PACK.perDifficulty}`);
  if (drafts.size) W(`mapas de la lista que aún no están dibujados: ${[...drafts].join(', ')}`);
  return { errors, warnings, valid };
}

/**
 * Preguntas de contestar haciendo de un planeta: poner el reloj y pagar con monedas (content/hands-questions/<id>.json, docs/HACER.md §2).
 * @param {unknown} pack @param {string} id @param {(ref: string) => boolean} hasImage
 * @returns {{ errors: string[], warnings: string[], valid: object[] }} como validateImagePack: el servidor juega con las `valid`
 */
export function validateHandsPack(pack, id, hasImage) {
  const errors = [], warnings = [], valid = [];
  const E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pack || typeof pack !== 'object') return { errors: ['no es un objeto JSON'], warnings, valid };
  if (pack.id !== id || !Array.isArray(pack.questions)) return { errors: [pack.id !== id ? `"id" debe ser "${id}" (es "${pack.id}")` : 'falta el array "questions"'], warnings, valid };
  const seenIds = new Set(), seenQ = new Map();
  pack.questions.forEach((qu, i) => {
    const at = `[${i}] ${qu?.id ?? '(sin id)'}`;
    if (!qu || typeof qu !== 'object') return E(`${at}: no es un objeto`);
    if (!isHands(qu)) return E(`${at}: "t" debe ser "clock" o "pay"`);
    const shape = formatErrors(qu).map(({ field, message }) => `"${field}": ${message}`), rules = shape.length ? { errors: [], warnings: [] } : handsQuestionErrors(qu);
    const mine = [...baseErrors(qu, id, [...FORMAT_KEYS[qu.t], 'img', 'alt']), ...shape, ...rules.errors, ...pictureErrors(qu, hasImage, false)];
    if (Number(String(qu.id).slice(-3)) < HANDS_PACK.firstNumber) mine.push(`los ids de contestar haciendo empiezan en el ${HANDS_PACK.firstNumber}`);
    if (seenIds.has(qu.id)) mine.push('id repetido');
    seenIds.add(qu.id);
    // «Pon la hora que marca este reloj» se repite con razón: lo que no se puede repetir es el enunciado con el mismo dibujo y la misma respuesta.
    const k = [norm(String(qu.q)), qu.img, qu.face, qu.a, qu.purse].join('|');
    if (seenQ.has(k)) mine.push(`pregunta duplicada de ${seenQ.get(k)}`);
    seenQ.set(k, qu.id);
    mine.forEach((m) => E(`${at}: ${m}`));
    if (mine.length) return undefined;
    rules.warnings.forEach((m) => W(`${qu.id}: ${m}`));
    valid.push(qu);
    return undefined;
  });
  const tooMany = (list, key, most, what) => {
    for (const d of DIFFICULTY_IDS) for (const [name, same] of Map.groupBy(list.filter((qu) => qu.d === d), key)) if (same.length > most) W(`dificultad ${d}: ${what} «${name}» sale en ${same.length} (como mucho, ${most})`);
  };
  tooMany(valid, (qu) => (qu.t === 'pay' ? moneyText(qu.a) : [...qu.a].sort().join(' o ')), HANDS_PACK.perAnswer, 'la respuesta');
  tooMany(valid.filter((qu) => qu.t === 'pay'), (qu) => qu.purse, HANDS_PACK.perPurse, 'el monedero');
  if (HANDS_PACK.goalIn.includes(id)) for (const [d, n] of Object.entries(tally(pack.questions).count)) if (n < HANDS_PACK.goal) W(`dificultad ${d}: hay ${n} de contestar haciendo, se buscan ${HANDS_PACK.goal}`);
  return { errors, warnings, valid };
}

/**
 * Errores de UNA pregunta del juego suelta, del tipo que sea y sin mirar las demás de su planeta: con estas reglas se guarda la que cambia un profe
 * (docs/AVISOS.md §6). @param {object} qu con su `id` y sin `packId` @param {string} id el planeta
 * @param {{ hasImage: (ref: string) => boolean, hasSound: (ref: string) => boolean, mapOf: (map: string) => object|null }} has
 * @returns {string[]}
 */
export function questionProblems(qu, id, { hasImage, hasSound, mapOf }) {
  const heard = 'snd' in qu ? ['snd', 'say'] : [], sound = heard.length ? soundErrors(qu, hasSound) : [];
  if (isCardFormat(qu.t)) return [...formatQuestionErrors(qu, id, hasImage, heard).errors, ...sound];
  if (!isNewFormat(qu.t)) return [...questionErrors(qu, id, ['img', 'alt', 'oi', ...heard]), ...pictureErrors(qu, hasImage, false), ...sound];
  const shape = formatErrors(qu), own = shape.length ? [] : isHands(qu) ? handsQuestionErrors(qu).errors : mapQuestionErrors(qu, mapOf(qu.map));
  return [...baseErrors(qu, id, isHands(qu) ? [...FORMAT_KEYS[qu.t], 'img', 'alt'] : FORMAT_KEYS.tap), ...shape.map(({ field, message }) => `"${field}": ${message}`), ...own, ...(isHands(qu) ? pictureErrors(qu, hasImage, false) : [])];
}

/** La ficha de un mapa: la de content/maps.json o, si aún no está dibujado, la de la lista cerrada (tools/images/maps/claves.mjs). */
async function mapFinder() {
  const file = join(root, 'content/maps.json');
  const built = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const { MAPS } = await import('./images/maps/claves.mjs');
  return (id) => {
    const listed = Object.hasOwn(MAPS, id) ? MAPS[id] : null;
    if (Object.hasOwn(built, id)) return { ...built[id], d: listed?.d };
    return listed && { zones: listed.zones, points: Object.fromEntries((listed.points ?? []).map((key) => [key, true])), d: listed.d, draft: true };
  };
}

/** ¿Existe ese sonido? Los de content/sounds.json. */
function soundChecker() {
  const file = join(root, 'content/sounds.json');
  const built = new Set(existsSync(file) ? Object.keys(JSON.parse(readFileSync(file, 'utf8'))) : []);
  return (ref) => built.has(ref);
}

/**
 * ¿Se puede dibujar esa referencia? Las de content/images.json y, si están instaladas las herramientas de dibujo, cualquiera que sepan hacer. También
 * `plano:` de un mapa de la lista cerrada aún sin dibujar, si sus zonas y sus puntos están en la lista: quedan apuntadas en `pending`.
 */
async function imageChecker() {
  const file = join(root, 'content/images.json');
  const built = new Set(existsSync(file) ? Object.keys(JSON.parse(readFileSync(file, 'utf8'))) : []);
  const pending = new Set();
  if (!existsSync(join(root, 'tools/images/node_modules'))) return Object.assign((ref) => built.has(ref), { pending });
  const { cargarFamilias, dibujar } = await import('./images/build.mjs');
  const families = await cargarFamilias();
  return Object.assign((ref) => {
    if (built.has(ref)) return true;
    if (ref.startsWith('plano:') && families.get('plano').pending(ref.slice(6))) { pending.add(ref); return true; }
    try { dibujar(families, ref); return true; } catch { return false; }
  }, { pending });
}

/** Un borrador es de un planeta de solo imágenes si lo dice el manifiesto o, si aún no está ahí, si empieza por la 001. */
function isImageOnly(pack, id) {
  const entry = manifest.packs.find((p) => p.id === id);
  return entry ? entry.imageOnly === true : Boolean(pack?.questions?.some((q) => /-001$/.test(q?.id)));
}

/** ¿Es un planeta de mapas? Lo dice el manifiesto; el borrador de Brújula lo es aunque aún no esté ahí. */
const isMapPlanet = (id) => manifest.packs.some((p) => p.id === id && p.maps === true) || id === 'mapas';

/** ¿Es un planeta de contestar haciendo (docs/HACER.md §6)? Lo dice el manifiesto. */
const isHandsPlanet = (id) => manifest.packs.some((p) => p.id === id && p.hands === true);

/** Tipo de un borrador, por lo que lleva dentro (ver la cabecera). @returns {'hands'|'maps'|'sounds'|'formats'|'pictures'|'text'} */
export function kindOfPack(pack) {
  const questions = Array.isArray(pack?.questions) ? pack.questions.filter((q) => q && typeof q === 'object') : [];
  const from = (number) => questions.some((q) => Number(/-(\d{3})$/.exec(q.id)?.[1]) >= number && !isExtraText(q));
  if (questions.some((q) => isHands(q)) || from(HANDS_PACK.firstNumber)) return 'hands';
  if (questions.some((q) => q.t === 'tap' || 'map' in q)) return 'maps';
  if (questions.some((q) => 'snd' in q) || from(SOUND_PACK.firstNumber)) return 'sounds';
  if (questions.some((q) => isNewFormat(q.t)) || from(FORMAT_PACK.firstNumber)) return 'formats';
  return questions.some((q) => 'img' in q || 'oi' in q) ? 'pictures' : 'text';
}

/** Los bancos de crucigramas y lo montado con ellos. Sin ningún banco no hay nada que comprobar. @returns {number} archivos con errores */
function checkCrosswords(hasImage) {
  const { banks: all, missing } = readBanks(join(root, 'content/crosswords'));
  const file = join(root, 'content/crosswords.puzzles.json');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : null;
  const banks = text ? mountedBanks(all, JSON.parse(text)) : all;      // un mapa nuevo sin montar no existe para el juego
  const ids = Object.keys(banks);
  if (!ids.length) return 0;
  let bad = 0;
  const say = (name, text, errors, warnings = []) => {
    if (errors.length) bad++;
    console.log(`${errors.length ? '✗' : '✓'} ${name}: ${text}, ${errors.length} errores, ${warnings.length} avisos`);
    errors.forEach((e) => console.log(`    ERROR ${e}`));
    warnings.forEach((w) => console.log(`    aviso ${w}`));
  };
  console.log('');
  for (const id of ids) { const { errors, warnings } = checkBank(banks[id], id, hasImage); say(`crucigramas ${id}`, `${banks[id].words?.length ?? 0} palabras`, errors, warnings); }
  if (missing.length) { say('crucigramas', `faltan bancos: ${missing.join(', ')}`, ['los doce primeros tienen que estar']); return bad; }
  if (bad) return bad;
  const notYet = NEW_MAPS.filter((id) => !banks[id]);
  if (notYet.length) console.log(`· crucigramas: mapas nuevos sin montar (no salen en el juego): ${notYet.join(', ')}`);
  if (!text) { say('crucigramas montados', 'no están', ['móntalos con node tools/crosswords/build.mjs']); return bad; }
  const errors = checkPuzzles(banks, JSON.parse(text)).errors;
  if (!errors.length && text !== stringify(buildPuzzles(banks))) errors.push('no es lo que sale de los bancos: vuelve a montar con node tools/crosswords/build.mjs');
  say('crucigramas montados', `${Math.round(text.length / 1024)} KB`, errors);
  // nivel experto y gigantes (§13): lo que falte por escribir no es un error, solo no se ofrece
  const { maps } = JSON.parse(text);
  for (const id of ids) {
    const { errors: wrong, warnings, written, needed } = checkExpert(id, banks[id], maps[id]);
    if (written || wrong.length) say(`crucigramas ${id}, experto`, `${written} de ${needed} pistas`, wrong, warnings);
  }
  const giantsFile = join(root, 'content/crosswords.giants.json'), special = buildGiants(banks, { maps });
  if ((existsSync(giantsFile) ? readFileSync(giantsFile, 'utf8') : stringifyGiants({ ...special.giants, maps: {} })) !== stringifyGiants(special.giants)) special.errors.push('lo montado no es lo que sale de los bancos: vuelve a montar con node tools/crosswords/build.mjs');
  if (notYet.length < NEW_MAPS.length) {
    const repeats = checkRepeats(banks, { puzzles: JSON.parse(text), giants: JSON.parse(readFileSync(giantsFile, 'utf8')) });
    say('crucigramas, palabras repetidas', `${NEW_MAPS.length - notYet.length} mapas nuevos`, repeats.errors, repeats.warnings);
  }
  say('crucigramas gigantes', `${Object.keys(special.giants.maps).length} de ${ids.length}`, special.errors, special.warnings);
  return bad;
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { strict: { type: 'boolean' }, file: { type: 'string', multiple: true } } });
  const hasImage = await imageChecker();
  const hasSound = soundChecker();
  const mapOf = await mapFinder();
  const handsDir = join(root, 'content/hands-questions');
  const handsOf = (id, note = '') => ({ id, name: `${id} (contestar haciendo)${note}`, file: join(handsDir, `${id}.json`), kind: 'hands' });
  const byId = (id) => (isImageOnly(null, id) ? [] : [{ id, name: id, file: join(root, 'content/packs', `${id}.json`), kind: 'text' }])
    .concat({ id, name: `${id} (con imagen)`, file: join(root, 'content/image-questions', `${id}.json`), kind: 'pictures' })
    .concat({ id, name: `${id} (unir, ordenar y escribir)`, file: join(root, 'content/format-questions', `${id}.json`), kind: 'formats' })
    .concat({ id, name: `${id} (con sonido)`, file: join(root, 'content/sound-questions', `${id}.json`), kind: 'sounds' })
    .concat({ id, name: `${id} (tocar el mapa)`, file: join(root, 'content/map-questions', `${id}.json`), kind: 'maps' })
    .concat(handsOf(id));
  const validators = {
    text: validatePack,
    pictures: (pack, id) => validateImagePack(pack, id, hasImage, { imageOnly: isImageOnly(pack, id), maps: isMapPlanet(id) }),
    formats: (pack, id) => validateFormatPack(pack, id, hasImage, { maps: isMapPlanet(id) }),
    sounds: (pack, id) => validateSoundPack(pack, id, hasImage, hasSound),
    maps: (pack, id) => validateMapPack(pack, id, mapOf, { maps: isMapPlanet(id) }),
    hands: (pack, id) => validateHandsPack(pack, id, hasImage),
  };
  const targets = values.file ? values.file.map((file) => ({ name: file, file })) : (positionals.length ? positionals : manifest.packs.map((p) => p.id)).flatMap(byId);
  if (!values.file && !positionals.length && existsSync(handsDir)) { // las de un planeta que aún no está dado de alta
    const listed = new Set(manifest.packs.map((p) => p.id));
    for (const id of readdirSync(handsDir).filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5))) if (!listed.has(id)) targets.push(handsOf(id, ', planeta aún sin dar de alta'));
  }
  let bad = 0, seen = 0, total = 0;
  for (const { name, file, id, kind } of targets) {
    if (!existsSync(file)) {
      if (!kind || kind === 'text' || (kind === 'pictures' && isImageOnly(null, id)) || (kind === 'maps' && isMapPlanet(id)) || (kind === 'hands' && isHandsPlanet(id))) { console.log(`✗ ${name}: no existe ${file}`); bad++; seen++; }
      continue; // que falte el de imágenes, el de formatos nuevos, el de sonidos, el de mapas o el de contestar haciendo no es un error
    }
    seen++;
    let pack;
    try { pack = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.log(`✗ ${name}: JSON inválido — ${e.message}`); bad++; continue; }
    const { errors, warnings } = validators[kind ?? kindOfPack(pack)](pack, id ?? pack?.id);
    const n = pack?.questions?.length ?? 0;
    total += n;
    if (errors.length || (values.strict && warnings.length)) bad++;
    console.log(`${errors.length ? '✗' : '✓'} ${name}: ${n} preguntas, ${errors.length} errores, ${warnings.length} avisos`);
    errors.forEach((e) => console.log(`    ERROR ${e}`));
    warnings.forEach((w) => console.log(`    aviso ${w}`));
  }
  if (hasImage.pending.size) console.log(`    aviso ${hasImage.pending.size} dibujos de mapas aún sin dibujar: ${[...hasImage.pending].join(', ')}`);
  console.log(`\n${seen - bad}/${seen} archivos correctos, ${total} preguntas`);
  if (!values.file && !positionals.length) bad += checkCrosswords(hasImage);
  process.exit(bad ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
