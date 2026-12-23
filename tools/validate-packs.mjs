#!/usr/bin/env node
// Valida los paquetes de preguntas: los de texto (content/packs) y los de imagen (content/image-questions,
// docs/IMAGENES.md §2).
//   node tools/validate-packs.mjs [id ...] [--strict]    sin ids, todos los del manifiesto
//   node tools/validate-packs.mjs --file <ruta>          un borrador (se puede repetir); el tipo se ve por su contenido
// Sale con código 1 si hay errores (con --strict, también si hay avisos).
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { DIFFICULTY_IDS } from '../shared/constants.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'content/packs.manifest.json'), 'utf8'));

// 100 preguntas por dificultad (1-4: Fácil, Media, Difícil y Experto) = 400 por planeta. Entre el 12 y el 28 %
// de cada dificultad son de verdadero/falso (de 100: entre 12 y 28), mezclando verdaderas y falsas.
export const LIMITS = { q: 150, o: 42, x: 180, altMin: 4, alt: 120, perDifficulty: 100, minTrueFalseShare: 0.12, maxTrueFalseShare: 0.28 };
// Preguntas con imagen por planeta y dificultad: el mínimo (error si faltan) y lo que se busca (aviso). Ids desde el 101.
export const IMAGE_LIMITS = { min: { 1: 30, 2: 20, 3: 15, 4: 8 }, goal: { 1: 40, 2: 30, 3: 20, 4: 10 }, firstNumber: 101, maxFamilyShare: 0.4, maxUses: 2 };
const DIFFICULTY_LIST = DIFFICULTY_IDS.join(', ').replace(/, (\d+)$/, ' o $1'); // «1, 2, 3 o 4»
const ID_DIGITS = `[${DIFFICULTY_IDS.join('')}]`;
// el signo menos cuenta: «−5 °C» no es «5 °C»
const norm = (s) => s.toLowerCase().replace(/(?<![\p{L}\d])[−-](?=\d)/gu, 'menos ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// «Todas las anteriores», «A y B»… El «a y b» va suelto: «Roja y blanca» o «Antigua y Barbuda» sí valen.
export const TRICK_OPTION = /todas las anteriores|ninguna de las anteriores|(?<![\p{L}\d])a y b(?![\p{L}\d])/iu;

const zeros = () => Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, 0]));
const isText = (s) => typeof s === 'string' && s.trim() !== '';

/** Errores de una pregunta suelta en lo que es común a las de texto y las de imagen. @param {string[]} extraKeys */
function questionErrors(qu, id, extraKeys = []) {
  const errors = [], E = (m) => errors.push(m);
  const extra = Object.keys(qu).filter((k) => !['id', 'd', 't', 'q', 'o', 'a', 'x', ...extraKeys].includes(k));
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
  const { count, tf, tfTrue } = tally(pack.questions);
  for (const d of DIFFICULTY_IDS) {
    if (count[d] !== LIMITS.perDifficulty) E(`dificultad ${d}: hay ${count[d]} preguntas, deben ser ${LIMITS.perDifficulty}`);
    const share = count[d] ? tf[d] / count[d] : 0;
    if (share < LIMITS.minTrueFalseShare || share > LIMITS.maxTrueFalseShare) {
      E(`dificultad ${d}: ${tf[d]} de verdadero/falso de ${count[d]} (${Math.round(share * 100)} %; deben ser entre el ${LIMITS.minTrueFalseShare * 100} y el ${LIMITS.maxTrueFalseShare * 100} %)`);
    }
    else if (tfTrue[d] === 0 || tfTrue[d] === tf[d]) E(`dificultad ${d}: los verdadero/falso deben mezclar verdaderas y falsas`);
  }
  warnPositions(pack.questions, W);
  return { errors, warnings };
}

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
  if (!imageOnly) for (const [family, n] of families) if (n > questions.length * IMAGE_LIMITS.maxFamilyShare) W(`la familia «${family}» sale en ${n} de ${questions.length} preguntas (máximo recomendado, el ${IMAGE_LIMITS.maxFamilyShare * 100} %)`);
}

/**
 * Preguntas con imagen de un planeta (content/image-questions/<id>.json).
 * @param {unknown} pack @param {string} id @param {(ref: string) => boolean} hasImage
 * @param {{ imageOnly?: boolean }} [opts] imageOnly = el planeta no tiene otro archivo (Banderas): aquí van sus 100 por
 *        dificultad, desde la 001, y alguna puede no llevar imagen
 * @returns {{ errors: string[], warnings: string[], valid: object[] }} valid = las preguntas sin ningún error propio (el
 *          servidor juega con esas aunque el archivo tenga otras mal o no llegue a los mínimos)
 */
export function validateImagePack(pack, id, hasImage, { imageOnly = false } = {}) {
  const errors = [], warnings = [], valid = [];
  const E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pack || typeof pack !== 'object') return { errors: ['no es un objeto JSON'], warnings, valid };
  if (pack.id !== id || !Array.isArray(pack.questions)) return { errors: [pack.id !== id ? `"id" debe ser "${id}" (es "${pack.id}")` : 'falta el array "questions"'], warnings, valid };
  const seenIds = new Set(), seenQ = new Map();
  pack.questions.forEach((qu, i) => {
    const at = `[${i}] ${qu?.id ?? '(sin id)'}`;
    if (!qu || typeof qu !== 'object') return E(`${at}: no es un objeto`);
    const mine = [...questionErrors(qu, id, ['img', 'alt', 'oi']), ...pictureErrors(qu, hasImage, !imageOnly)];
    if (!imageOnly && Number(String(qu.id).slice(-3)) < IMAGE_LIMITS.firstNumber) mine.push(`los ids de las preguntas con imagen empiezan en el ${IMAGE_LIMITS.firstNumber}`);
    if (seenIds.has(qu.id)) mine.push('id repetido');
    seenIds.add(qu.id);
    // «¿De qué país es esta bandera?» se repite con razón: lo que no se puede repetir es el enunciado con la misma imagen.
    const k = [norm(String(qu.q)), qu.img, ...(Array.isArray(qu.oi) ? [...qu.oi].sort() : [])].join('|');
    if (seenQ.has(k)) mine.push(`pregunta duplicada de ${seenQ.get(k)}`);
    seenQ.set(k, qu.id);
    mine.forEach((m) => E(`${at}: ${m}`));
    if (!mine.length) valid.push(qu);
  });
  const { count, tf } = tally(pack.questions);
  for (const d of DIFFICULTY_IDS) {
    if (imageOnly) { if (count[d] !== LIMITS.perDifficulty) E(`dificultad ${d}: hay ${count[d]} preguntas, deben ser ${LIMITS.perDifficulty}`); }
    else if (count[d] < IMAGE_LIMITS.min[d]) E(`dificultad ${d}: hay ${count[d]} preguntas con imagen, el mínimo es ${IMAGE_LIMITS.min[d]}`);
    else if (count[d] < IMAGE_LIMITS.goal[d]) W(`dificultad ${d}: hay ${count[d]} preguntas con imagen, se buscan ${IMAGE_LIMITS.goal[d]}`);
    if (tf[d] > count[d] * LIMITS.maxTrueFalseShare) E(`dificultad ${d}: ${tf[d]} de verdadero/falso de ${count[d]} (como mucho el ${LIMITS.maxTrueFalseShare * 100} %)`);
  }
  // Las banderas de países van todas en su planeta (docs/IMAGENES.md §7).
  const flags = imageOnly ? [] : valid.filter((qu) => [qu.img, ...(qu.oi ?? [])].some((ref) => ref?.startsWith('bandera:')));
  if (flags.length) E(`las banderas solo van en el planeta Banderas: ${flags.map((qu) => qu.id).join(', ')}`);
  warnPositions(pack.questions, W);
  warnPictures(valid, W, imageOnly);
  return { errors, warnings, valid };
}

/** ¿Se puede dibujar esa referencia? Las de content/images.json y, si están instaladas las herramientas de dibujo, cualquiera que sepan hacer. */
async function imageChecker() {
  const file = join(root, 'content/images.json');
  const built = new Set(existsSync(file) ? Object.keys(JSON.parse(readFileSync(file, 'utf8'))) : []);
  if (!existsSync(join(root, 'tools/images/node_modules'))) return (ref) => built.has(ref);
  const { cargarFamilias, dibujar } = await import('./images/build.mjs');
  const families = await cargarFamilias();
  return (ref) => {
    if (built.has(ref)) return true;
    try { dibujar(families, ref); return true; } catch { return false; }
  };
}

/** Un borrador es de un planeta de solo imágenes si lo dice el manifiesto o, si aún no está ahí, si empieza por la 001. */
function isImageOnly(pack, id) {
  const entry = manifest.packs.find((p) => p.id === id);
  return entry ? entry.imageOnly === true : Boolean(pack?.questions?.some((q) => /-001$/.test(q?.id)));
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { strict: { type: 'boolean' }, file: { type: 'string', multiple: true } } });
  const hasImage = await imageChecker();
  const byId = (id) => (isImageOnly(null, id) ? [] : [{ id, name: id, file: join(root, 'content/packs', `${id}.json`) }])
    .concat({ id, name: `${id} (con imagen)`, file: join(root, 'content/image-questions', `${id}.json`), pictures: true });
  const targets = values.file ? values.file.map((file) => ({ name: file, file })) : (positionals.length ? positionals : manifest.packs.map((p) => p.id)).flatMap(byId);
  let bad = 0, seen = 0, total = 0;
  for (const { name, file, id, pictures } of targets) {
    if (!existsSync(file)) {
      if (!pictures || isImageOnly(null, id)) { console.log(`✗ ${name}: no existe ${file}`); bad++; seen++; }
      continue; // que falte el de imágenes no es un error
    }
    seen++;
    let pack;
    try { pack = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.log(`✗ ${name}: JSON inválido — ${e.message}`); bad++; continue; }
    const withImages = pictures ?? (Array.isArray(pack?.questions) && pack.questions.some((q) => q && ('img' in q || 'oi' in q)));
    const { errors, warnings } = withImages ? validateImagePack(pack, id ?? pack?.id, hasImage, { imageOnly: isImageOnly(pack, id ?? pack?.id) }) : validatePack(pack, id ?? pack?.id);
    const n = pack?.questions?.length ?? 0;
    total += n;
    if (errors.length || (values.strict && warnings.length)) bad++;
    console.log(`${errors.length ? '✗' : '✓'} ${name}: ${n} preguntas, ${errors.length} errores, ${warnings.length} avisos`);
    errors.forEach((e) => console.log(`    ERROR ${e}`));
    warnings.forEach((w) => console.log(`    aviso ${w}`));
  }
  console.log(`\n${seen - bad}/${seen} archivos correctos, ${total} preguntas`);
  process.exit(bad ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
