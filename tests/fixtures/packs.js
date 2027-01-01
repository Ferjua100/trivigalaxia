// Generador de contenido de prueba: un CONTENT_DIR completo (manifiesto + paquetes) con preguntas
// válidas según tools/validate-packs.mjs y respuestas PREDECIBLES:
//   - opción múltiple: la opción correcta es la única que empieza por «Correcta».
//   - verdadero/falso: el enunciado termina en «es verdadera.» o «es falsa.».
//   - formatos nuevos (solo si el planeta lleva `formatQuestions`; docs/FORMATOS.md): al unir, «Izquierda 2» va con «Derecha 2»;
//     al ordenar, las tarjetas son «Paso 1», «Paso 2»…; al escribir, el enunciado dice qué hay que poner: «Escribe: palabra».
// Usa correctAnswerFor()/wrongAnswerFor() de tests/helpers.js para acertar o fallar a voluntad.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIFFICULTY_IDS } from '../../shared/constants.js';
import { makeHandsQuestions } from './hands.js';
import { makeMapQuestions, writeMaps } from './maps.js';

/** Planetas de prueba por defecto: dos gratuitos y uno de cada tipo de desbloqueo. */
export const DEFAULT_TEST_PACKS = Object.freeze([
  { id: 'alfa', unlock: { type: 'free' } },
  { id: 'beta', unlock: { type: 'free' } },
  { id: 'gamma', unlock: { type: 'coins', price: 100 } },
  { id: 'delta', unlock: { type: 'gems', price: 5 } },
  { id: 'nivel', unlock: { type: 'level', value: 2 } },
  { id: 'estrellas', unlock: { type: 'stars', value: 3 } },
  { id: 'racha', unlock: { type: 'streak', value: 2 } },
  { id: 'logro', unlock: { type: 'achievement', value: 'aciertos-500' } },
]);

const PER_DIFFICULTY = 100;
const TRUE_FALSE_PER_DIFFICULTY = 20; // 20 %: dentro del 12-28 % que pide el validador
const pad = (n) => String(n).padStart(3, '0');

function makeQuestion(packId, d, n) {
  const id = `${packId}-${d}-${pad(n)}`;
  const x = `Explicación de la pregunta ${d}-${n} del paquete ${packId}.`;
  if (n <= TRUE_FALSE_PER_DIFFICULTY) {
    const truth = n % 2 === 1;
    return { id, d, t: 'truefalse', q: `[${packId}] Afirmación ${d}-${n}: esta frase es ${truth ? 'verdadera' : 'falsa'}.`, a: truth, x };
  }
  const a = n % 4;
  const o = ['Falsa A', 'Falsa B', 'Falsa C', 'Falsa D'].map((label) => `${label} ${d}.${n}`);
  o[a] = `Correcta ${d}.${n}`;
  return { id, d, t: 'multiple', q: `[${packId}] Pregunta ${d}-${n}: ¿cuál es la opción correcta?`, o, a, x };
}

/** 400 preguntas válidas (100 por dificultad 1-4, 20 de verdadero/falso en cada una). */
export function makeQuestions(packId) {
  const questions = [];
  for (const d of DIFFICULTY_IDS) for (let n = 1; n <= PER_DIFFICULTY; n++) questions.push(makeQuestion(packId, d, n));
  return questions;
}

/** images.json de prueba: figura:0 … figura:59 (docs/IMAGENES.md §3). */
export const TEST_IMAGES = Object.freeze(Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`figura:${i}`, { f: `${i.toString(16).padStart(12, '0')}.svg`, w: 400, h: 300 + i }])));
/** biblioteca.json de prueba: las mismas, con nombre («Figura 0»…). */
export const TEST_LIBRARY = Object.freeze(Object.entries(TEST_IMAGES).map(([ref, { f }]) => ({ ref, src: `/img/q/${f}`, name: ref.replace('figura:', 'Figura '), tags: [], cat: 'Figuras' })));
/** Referencia del dibujo con esa dirección ('/img/q/00000000000a.svg' → 'figura:10'). */
export const refOfSrc = (src) => `figura:${parseInt(src.match(/([0-9a-f]{12})\.svg$/)[1], 16)}`;

/**
 * Preguntas con imagen: las impares y las de verdadero o falso llevan dibujo en la pregunta; las demás, en las 4 respuestas
 * (el dibujo correcto es siempre un múltiplo de 4: figura:0, figura:4…, y los demás no).
 * @param {string} packId @param {Record<number, number>} [counts] cuántas por dificultad @param {number} [from] primer número
 */
export function makeImageQuestions(packId, counts = { 1: 30, 2: 20, 3: 15, 4: 8 }, from = 101) {
  const questions = [];
  for (const [d, count] of Object.entries(counts)) for (let n = from; n < from + count; n++) {
    const question = makeQuestion(packId, Number(d), n);
    if (n % 2 || question.t === 'truefalse') Object.assign(question, { img: `figura:${n % 60}`, alt: `Figura de prueba ${n}` });
    else {
      const right = (n * 2) % 60; // múltiplo de 4
      const others = [1, 2, 3].map((k) => `figura:${right + k}`);
      question.oi = question.o.map((_, i) => (i === question.a ? `figura:${right}` : others.pop()));
    }
    questions.push(question);
  }
  return questions;
}

/** Una pregunta de formato nuevo. Con `pictures`, dibujos en las tarjetas (la columna izquierda, o todas las de ordenar). */
export function makeFormatQuestion(packId, d, n, t, { pictures = false } = {}) {
  const base = { id: `${packId}-${d}-${pad(n)}`, d, t, x: `Explicación de la pregunta ${d}-${n} del paquete ${packId}.` };
  const figures = (count) => Array.from({ length: count }, (_, i) => `figura:${(n * 5 + i) % 60}`);
  if (t === 'match') {
    const size = 3 + (n % 2);
    const side = (name) => Array.from({ length: size }, (_, i) => `${name} ${i + 1}`);
    return { ...base, q: `[${packId}] Une ${d}-${n}: cada tarjeta con la suya`, l: side('Izquierda'), r: side('Derecha'), ...(pictures && { li: figures(size) }) };
  }
  if (t === 'order') {
    const size = 3 + (n % 3);
    const o = Array.from({ length: size }, (_, i) => `Paso ${i + 1}`);
    return { ...base, q: `[${packId}] Ordena ${d}-${n}: del primero al último`, o, ...(n % 2 && { ends: ['Primero', 'Último'] }), ...(pictures && { oi: figures(size) }) };
  }
  if (n % 2) return { ...base, q: `[${packId}] Pregunta ${d}-${n}. Escribe: ${n * d}`, kind: 'number', a: String(n * d), unit: 'cm' };
  const word = d === 1 ? 'camión' : 'murciélago';
  return { ...base, q: `[${packId}] Pregunta ${d}-${n}. Escribe: ${word}`, kind: 'text', a: word, ok: ['autobús'] };
}

/** Las 80 de un planeta: por dificultad, 10 de unir (8 con dibujos), 5 de ordenar (2 con dibujos) y 5 de escribir. */
export function makeFormatQuestions(packId, difficulties = DIFFICULTY_IDS) {
  return difficulties.flatMap((d) => Array.from({ length: 20 }, (_, i) => makeFormatQuestion(
    packId, d, 201 + i, i < 10 ? 'match' : i < 15 ? 'order' : 'write', { pictures: i < 8 || (i >= 10 && i < 12) },
  )));
}

/** sounds.json de prueba: ruido:1 … ruido:40, de 1 a 4 segundos (docs/SONIDO.md §2). */
export const TEST_SOUNDS = Object.freeze(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`ruido:${i + 1}`, { f: `5${(i + 1).toString(16).padStart(11, '0')}.mp3`, ms: 1000 + (i % 4) * 1000 }])));

/**
 * Preguntas con sonido: `counts` por dificultad, desde la 301, de opciones (o de `types`, por turnos). El `say` es «Suena el ruido N».
 */
export function makeSoundQuestions(packId, counts = { 1: 10, 2: 10, 3: 10, 4: 10 }, types = ['multiple']) {
  const questions = [];
  for (const [d, count] of Object.entries(counts)) for (let i = 0; i < count; i++) {
    const t = types[i % types.length];
    const base = t === 'multiple' ? makeQuestion(packId, Number(d), 301 + i) : makeFormatQuestion(packId, Number(d), 301 + i, t);
    const number = ((Number(d) - 1) * 10 + i) % 40 + 1;
    questions.push({ ...base, snd: `ruido:${number}`, say: `Suena el ruido ${number}` });
  }
  return questions;
}

/** Entrada de manifiesto completa a partir de una definición mínima { id, unlock, ... }. */
export function makeManifestEntry(def, index) {
  return {
    id: def.id,
    order: def.order ?? index + 1,
    name: def.name ?? `Planeta ${def.id}`,
    subject: def.subject ?? `Asignatura ${def.id}`,
    description: def.description ?? `Planeta de prueba ${def.id}.`,
    emoji: def.emoji ?? '🪐',
    colors: def.colors ?? ['#4CC9F0', '#4361EE', '#B5E48C'],
    style: def.style ?? 'rings',
    unlock: def.unlock ?? { type: 'free' },
    ...(def.imageOnly && { imageOnly: true }),
    ...(def.maps && { maps: true }),
    ...(def.hands && { hands: true }),
    ...(def.sounds && { sounds: true }),
  };
}

/**
 * Escribe un CONTENT_DIR de prueba. Cada definición admite, además de los campos del manifiesto:
 *   - questions: array de preguntas propio (por defecto, 400 generadas)
 *   - imageQuestions: preguntas con imagen (ver makeImageQuestions); si alguna las trae se escriben también images.json y biblioteca.json
 *   - formatQuestions: preguntas de unir, ordenar y escribir (ver makeFormatQuestions), o true para las 80 de prueba
 *   - soundQuestions: preguntas con sonido (ver makeSoundQuestions), o true para las 40 de prueba; se escribe también sounds.json
 *   - mapQuestions: preguntas de tocar el mapa (ver fixtures/maps.js), o true para las 40 de prueba; se escriben también maps.json y, en
 *     ../public, el archivo del mapa
 *   - handsQuestions: preguntas de poner el reloj y pagar (ver fixtures/hands.js), o true para las 40 de prueba
 *   - maps: true → planeta de mapas (docs/MAPAS.md §7)
 *   - hands: true → planeta de contestar haciendo, como Tictac y Hucha (docs/HACER.md §6)
 *   - sounds: true → planeta de escuchar, como Compás (docs/SONIDO.md §3)
 *   - imageOnly: true → planeta de solo imágenes (docs/IMAGENES.md §7): 400 preguntas, todas con imagen
 *   - missing: true  → aparece en el manifiesto pero no se escribe su archivo
 *   - raw: 'texto'   → contenido literal del archivo (para probar JSON roto)
 *   - manifest: {...} → sustituye la entrada del manifiesto tal cual (para probar entradas inválidas)
 * @param {string} dir
 * @param {Array<object>} [defs]
 * @returns {string} dir
 */
export function writeContentDir(dir, defs = DEFAULT_TEST_PACKS) {
  mkdirSync(join(dir, 'packs'), { recursive: true });
  const manifest = { version: 1, packs: defs.map((def, i) => def.manifest ?? makeManifestEntry(def, i)) };
  writeFileSync(join(dir, 'packs.manifest.json'), JSON.stringify(manifest, null, 2));
  for (const def of defs) {
    if (def.missing) continue;
    const file = join(dir, 'packs', `${def.id}.json`);
    const imageQuestions = def.imageQuestions ?? (def.imageOnly && makeImageQuestions(def.id, { 1: 100, 2: 100, 3: 100, 4: 100 }, 1));
    if (imageQuestions) {
      mkdirSync(join(dir, 'image-questions'), { recursive: true });
      writeFileSync(join(dir, 'image-questions', `${def.id}.json`), JSON.stringify({ id: def.id, questions: imageQuestions }));
    }
    const formatQuestions = def.formatQuestions === true ? makeFormatQuestions(def.id) : def.formatQuestions;
    if (formatQuestions) {
      mkdirSync(join(dir, 'format-questions'), { recursive: true });
      writeFileSync(join(dir, 'format-questions', `${def.id}.json`), JSON.stringify({ id: def.id, questions: formatQuestions }));
    }
    const soundQuestions = def.soundQuestions === true ? makeSoundQuestions(def.id) : def.soundQuestions;
    if (soundQuestions) {
      mkdirSync(join(dir, 'sound-questions'), { recursive: true });
      writeFileSync(join(dir, 'sound-questions', `${def.id}.json`), JSON.stringify({ id: def.id, questions: soundQuestions }));
      writeFileSync(join(dir, 'sounds.json'), JSON.stringify(TEST_SOUNDS));
    }
    const handsQuestions = def.handsQuestions === true ? makeHandsQuestions(def.id) : def.handsQuestions;
    if (handsQuestions) {
      mkdirSync(join(dir, 'hands-questions'), { recursive: true });
      writeFileSync(join(dir, 'hands-questions', `${def.id}.json`), JSON.stringify({ id: def.id, questions: handsQuestions }));
    }
    const mapQuestions = def.mapQuestions === true ? makeMapQuestions(def.id) : def.mapQuestions;
    if (mapQuestions) writeMaps({ contentDir: dir, publicDir: join(dir, '..', 'public'), packs: { [def.id]: mapQuestions } });
    if (imageQuestions || formatQuestions) {
      writeFileSync(join(dir, 'images.json'), JSON.stringify(TEST_IMAGES));
      writeFileSync(join(dir, 'biblioteca.json'), JSON.stringify(TEST_LIBRARY));
    }
    if (!def.imageOnly) writeFileSync(file, def.raw ?? JSON.stringify({ id: def.id, questions: def.questions ?? makeQuestions(def.id) }));
  }
  return dir;
}
