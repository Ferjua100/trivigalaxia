#!/usr/bin/env node
// Aprende cuánto pesa cada palabra y cada idea para reconocer una petición de ayuda en un mensaje, y escribe server/lib/helpWeights.js.
//
//   node tools/learn-help.mjs            prueba dejando fuera una quinta parte cada vez, y escribe los pesos
//   node tools/learn-help.mjs --dry-run  solo la prueba
//
// Aprende de tests/fixtures/mensajes-ayuda.txt (tienen que avisar) y mensajes-corrientes.txt (no). Para que aprenda algo nuevo, se añaden
// ahí los mensajes y se vuelve a lanzar. Hace falta también si cambian las ideas (helpIdeas.js) o la forma de leer (messageFilter.js).
// Es una regresión logística: tarda unos segundos y siempre da lo mismo con los mismos ficheros.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { helpClues } from '../server/lib/messageFilter.js';

const FOLDS = 5;
const STEPS = 250;
const SHRINK = 2;         // cuánto se frenan los pesos: con menos, se aprende las frases de memoria
const KEEP = 2000;        // pesos que se guardan, los que más cuentan
const SCALE = 10;         // se guardan enteros: 1 aquí son 0,1
const FALSE_ALARMS = 0.006; // de los mensajes corrientes que no ha visto, cuántos puede dar por petición de ayuda: con el doble coge poco más y molesta bastante más

const read = (name) => readFileSync(new URL(`../tests/fixtures/${name}.txt`, import.meta.url), 'utf8').split('\n').filter((line) => line && !line.startsWith('#'));

/** @param {{ clues: string[], help: boolean }[]} examples @returns {{ weights: Map<string, number>, start: number }} */
export function learn(examples) {
  const times = new Map();
  for (const { clues } of examples) for (const clue of clues) times.set(clue, (times.get(clue) ?? 0) + 1);
  const names = [...times.keys()].filter((clue) => times.get(clue) > 1).sort();
  const index = new Map(names.map((name, i) => [name, i]));
  const rows = examples.map(({ clues }) => clues.map((clue) => index.get(clue)).filter((i) => i !== undefined));
  const size = names.length + 1;                       // el último es el punto de partida
  const [weight, mean, square] = [new Float64Array(size), new Float64Array(size), new Float64Array(size)];
  for (let step = 1; step <= STEPS; step++) {
    const slope = new Float64Array(size);
    rows.forEach((row, n) => {
      let sum = weight[size - 1];
      for (const i of row) sum += weight[i];
      const miss = 1 / (1 + Math.exp(-sum)) - (examples[n].help ? 1 : 0);
      for (const i of row) slope[i] += miss;
      slope[size - 1] += miss;
    });
    const pace = step < 0.6 * STEPS ? 0.1 : 0.03;
    for (let i = 0; i < size; i++) {
      if (i < size - 1) slope[i] += SHRINK * weight[i];
      mean[i] = 0.9 * mean[i] + 0.1 * slope[i];
      square[i] = 0.999 * square[i] + 0.001 * slope[i] ** 2;
      weight[i] -= pace * (mean[i] / (1 - 0.9 ** step)) / (Math.sqrt(square[i] / (1 - 0.999 ** step)) + 1e-8);
    }
  }
  const best = names.map((name, i) => [name, weight[i]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, KEEP);
  return { weights: new Map(best.map(([name, w]) => [name, Math.round(w * SCALE)]).filter(([, w]) => w)), start: Math.round(weight[size - 1] * SCALE) };
}

const weigh = ({ weights, start }, clues) => clues.reduce((sum, clue) => sum + (weights.get(clue) ?? 0), start);

/** Deja fuera cada vez una quinta parte de los mensajes y los pesa con lo aprendido del resto. */
function tryOut(examples) {
  const scores = examples.map(() => 0);
  for (let fold = 0; fold < FOLDS; fold++) {
    const model = learn(examples.filter((_, i) => i % FOLDS !== fold));
    examples.forEach(({ clues }, i) => { if (i % FOLDS === fold) scores[i] = weigh(model, clues); });
  }
  return scores;
}

function main() {
  const load = (name, help) => read(name).map((text) => ({ text, help, clues: helpClues(text)[0] ?? [] })).filter(({ clues }) => clues.length);
  const examples = [...load('mensajes-ayuda', true), ...load('mensajes-corrientes', false)];
  const scores = tryOut(examples);
  const calm = scores.filter((_, i) => !examples[i].help).sort((a, b) => b - a);
  const enough = calm[Math.floor(calm.length * FALSE_ALARMS)] + 1;
  const pleas = scores.filter((_, i) => examples[i].help);
  const share = (n, all) => `${n} de ${all} (${(100 * n / all).toFixed(1)} %)`;
  console.log(`Sin haberlos visto, y sin las reglas: ${share(pleas.filter((s) => s >= enough).length, pleas.length)} peticiones y ${share(calm.filter((s) => s >= enough).length, calm.length)} mensajes corrientes.`);
  if (process.argv.includes('--dry-run')) return;

  const { weights, start } = learn(examples);
  const byWeight = Map.groupBy([...weights.keys()].sort(), (clue) => weights.get(clue));
  const rows = [...byWeight.entries()].sort(([a], [b]) => b - a).map(([weight, clues]) => `${weight} ${clues.join(' ')}`);
  writeFileSync(new URL('../server/lib/helpWeights.js', import.meta.url), `// Lo que pesa cada pista de una petición de ayuda (helpIdeas.js). Generado por tools/learn-help.mjs: no se toca a mano.
// Palabras tal como suenan; dos seguidas, unidas con «_» (^ principio, $ final); «=» delante de una idea.

/** Lo que tienen que sumar las pistas de un mensaje para que avise. */
export const ENOUGH = ${enough - start};
export const WEIGHTS = \`
${rows.join('\n')}
\`;
`);
  console.log(`${weights.size} pesos escritos en server/lib/helpWeights.js`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
