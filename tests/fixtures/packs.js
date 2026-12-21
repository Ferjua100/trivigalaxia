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
  };
}

/**
 * Escribe un CONTENT_DIR de prueba. Cada definición admite, además de los campos del manifiesto:
 *   - questions: array de preguntas propio (por defecto, 400 generadas)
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
    writeFileSync(file, def.raw ?? JSON.stringify({ id: def.id, questions: def.questions ?? makeQuestions(def.id) }));
  }
  return dir;
}
