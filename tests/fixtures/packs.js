// Generador de contenido de prueba: un CONTENT_DIR completo (manifiesto + paquetes) con preguntas
// válidas según tools/validate-packs.mjs y respuestas PREDECIBLES:
//   - opción múltiple: la opción correcta es la única que empieza por «Correcta».
//   - verdadero/falso: el enunciado termina en «es verdadera.» o «es falsa.».
// Usa correctAnswerFor()/wrongAnswerFor() de tests/helpers.js para acertar o fallar a voluntad.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIFFICULTY_IDS } from '../../shared/constants.js';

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
  };
}

/**
 * Escribe un CONTENT_DIR de prueba. Cada definición admite, además de los campos del manifiesto:
 *   - questions: array de preguntas propio (por defecto, 400 generadas)
 *   - imageQuestions: preguntas con imagen (ver makeImageQuestions); si alguna las trae se escriben también images.json y biblioteca.json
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
      writeFileSync(join(dir, 'images.json'), JSON.stringify(TEST_IMAGES));
      writeFileSync(join(dir, 'biblioteca.json'), JSON.stringify(TEST_LIBRARY));
    }
    if (!def.imageOnly) writeFileSync(file, def.raw ?? JSON.stringify({ id: def.id, questions: def.questions ?? makeQuestions(def.id) }));
  }
  return dir;
}
