// «A medida» (docs/DEBERES.md §3.2): qué receta de fáciles, medias, difíciles y experto le toca a cada persona, y qué preguntas.
// Funciones puras: ni base de datos ni reloj. El azar entra como semilla: con la misma, el mismo reparto (la vista previa y lo mandado
// coinciden). Los números salen de las simulaciones de §3.2; no se cambian sin repetirlas.
import { createRng } from '../../lib/rng.js';

/** Lo que cuesta cada dificultad y de dónde se parte en cada curso, en la misma escala. */
const COST = [null, 0, 1.4, 2.8, 4.2], START = [null, 0.6, 1.3, 1.9, 2.6, 3.2, 3.9];
const GUESS = 0.27, HALF_LIFE = 60 /* días */, TARGET = 0.8, LITTLE = 20, CAUTION = 0.2, MIN_ANSWERS = 8;
/** De cada 10: fáciles, medias, difíciles, experto. De una a la siguiente cambia poco: por eso se corrigen con − y +. */
export const RECIPES = Object.freeze([[10, 0, 0, 0], [7, 3, 0, 0], [4, 6, 0, 0], [2, 7, 1, 0], [1, 5, 4, 0], [0, 4, 6, 0], [0, 2, 8, 0], [0, 1, 6, 3], [0, 0, 4, 6]].map(Object.freeze));
/** La receta de cada curso, para quien aún no ha contestado casi nada. */
export const BASE = Object.freeze([null, 0, 0, 2, 2, 5, 6]);
/** La más difícil que se pone en ese curso. */
export const topOf = (grade) => (grade >= 5 ? 8 : 6);
const ALL = [1, 2, 3, 4];

const pOf = (theta, d) => GUESS + (1 - GUESS) / (1 + Math.exp(COST[d] - theta));
const STEPS = Array.from({ length: 86 }, (_, i) => {
  const theta = -2 + i * 0.1, right = [0], wrong = [0];
  for (const d of ALL) { right.push(Math.log(pOf(theta, d))); wrong.push(Math.log(1 - pOf(theta, d))); }
  return { theta, right, wrong };
});

/**
 * Lo que parece saber: el valor más probable, sin alejarse de `prior` si hay pocos datos. Lo de hace 60 días pesa la mitad.
 * @param {Array<{ d: number, answers: number, correct: number, ageDays?: number }>} rows @param {number} prior @param {number} sd @returns {number} theta
 */
export function estimate(rows, prior, sd) {
  const right = [0, 0, 0, 0, 0], wrong = [0, 0, 0, 0, 0];
  for (const { d, answers, correct, ageDays = 0 } of rows) {
    const k = 0.5 ** (Math.max(0, ageDays) / HALF_LIFE);
    right[d] += k * correct;
    wrong[d] += k * (answers - correct);
  }
  let best = prior, top = -Infinity;
  for (const step of STEPS) {
    let s = -((step.theta - prior) ** 2) / (2 * sd * sd);
    for (const d of ALL) s += right[d] * step.right[d] + wrong[d] * step.wrong[d];
    if (s > top) { top = s; best = step.theta; }
  }
  return best;
}

/** Las dificultades encendidas, de la más cercana a la más lejana de `d`: a igual distancia, primero la más fácil. */
const near = (d, allowed) => [...allowed].sort((a, b) => Math.abs(a - d) - Math.abs(b - d) || a - b);
/** La parte de una dificultad apagada pasa a la encendida más cercana. @param {number[]} list las cuatro cantidades @param {number[]} allowed */
export function fold(list, allowed = ALL) {
  const out = [0, 0, 0, 0];
  list.forEach((n, i) => { if (n) out[near(i + 1, allowed)[0] - 1] += n; });
  return out;
}
/** Aciertos que se esperan con la receta `r`, de 0 a 1. @param {number[]} [allowed] dificultades encendidas */
export const recipeP = (theta, r, allowed = ALL) => fold(RECIPES[r], allowed).reduce((sum, n, i) => sum + n * pOf(theta, i + 1), 0) / 10;

const answersIn = (rows) => rows.reduce((n, row) => n + row.answers, 0);
/**
 * La receta de una persona en un tema.
 * @param {{ grade: number, own?: object[], others?: object[], shift?: number, allowed?: number[] }} o own: filas de estimate() de este tema; others, de
 *   los demás · shift: todos sus ajustes sumados · allowed: dificultades encendidas
 * @returns {{ r: number, theta: number }} con menos de 8 respuestas, la de su curso (no «la baja»)
 */
export function recipeFor({ grade, own = [], others = [], shift = 0, allowed = ALL }) {
  const top = topOf(grade), some = answersIn(own), more = answersIn(others);
  let theta = START[grade], r = BASE[grade];
  if (some + more >= MIN_ANSWERS) {
    theta = more ? estimate(own, estimate(others, START[grade], 0.9), 0.6) : estimate(own, START[grade], 1);
    if (some < LITTLE) theta -= CAUTION;
    const far = (i) => Math.abs(recipeP(theta, i, allowed) - TARGET);
    r = 0;
    for (let i = 1; i <= top; i += 1) if (far(i) < far(r) - 1e-9) r = i;
  }
  return { r: Math.max(0, Math.min(top, r + shift)), theta };
}

/** Reparte `n` preguntas según la receta (mayores restos). @returns {number[]} [fáciles, medias, difíciles, experto], que suman n */
export function counts(r, n) {
  const raw = RECIPES[r].map((x) => (x * n) / 10), out = raw.map(Math.floor);
  const order = raw.map((x, k) => [x - out[k], k]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let left = n - out.reduce((a, b) => a + b, 0), j = 0; left > 0; left -= 1, j += 1) out[order[j][1]] += 1;
  return out;
}

/** Lo que falta por poner de cada dificultad después de las comunes: cada una gasta un hueco de la suya o, si la receta no lleva, del más cercano. */
export function without(list, common) {
  const out = [...list];
  for (const { d } of common) {
    const from = near(d, ALL).find((x) => out[x - 1] > 0);
    if (from) out[from - 1] -= 1;
  }
  return out;
}

/** Empieza por la más fácil, acaba por la segunda más fácil y las demás van en medio, barajadas. */
function inOrder(keys, levelOf, rng) {
  const list = rng.shuffle(keys).map((key, i) => ({ key, d: levelOf.get(key), i })).sort((a, b) => a.d - b.d || a.i - b.i);
  if (list.length < 3) return list.map(({ key }) => key);
  const [first, last, ...rest] = list;
  return [first.key, ...rng.shuffle(rest.map(({ key }) => key)), last.key];
}

/**
 * Reparte. Siempre salen `count` distintas mientras entre todo haya bastantes.
 * @param {object} o
 * @param {Array<{ userId: number, r: number, s?: number, seen?: Set<string>, own?: Array<{ key: string, d: number }> }>} o.people
 *   seen: las que ya ha visto · own: sus fallos, por orden de preferencia · s: el ajuste de esta vez (solo se apunta)
 * @param {Record<number, string[]>} o.bag claves de la bolsa, por dificultad @param {Array<{ key: string, d: number }>} [o.common] iguales para toda la tanda
 * @param {number} o.count @param {string|number} o.seed @param {number} [o.ownMax] cuántas de sus fallos, como mucho @param {number[]} [o.allowed]
 * @returns {Map<number, { keys: string[], r: number, own: number, s: number }>} lo que se guarda en assignment_people.picks
 */
export function deal({ people, bag, common = [], count, seed, ownMax = 0, allowed = ALL }) {
  const levelOf = new Map(), handed = new Map(), out = new Map(), shared = common.slice(0, count);
  for (const d of ALL) for (const key of bag[d] ?? []) levelOf.set(key, d);
  for (const { key, d } of common) levelOf.set(key, d);
  for (const { userId, r, s = 0, seen = new Set(), own = [] } of people) {
    const rng = createRng(`${seed}:${userId}`), used = new Set(shared.map(({ key }) => key)), keys = [...used];
    const need = without(fold(counts(r, count), allowed), shared);
    let mine = 0;
    const add = (key) => { used.add(key); keys.push(key); };
    // Primero sus fallos, cada uno en el hueco de su dificultad.
    for (const { key, d } of own) {
      if (mine >= ownMax) break;
      if (used.has(key) || need[d - 1] <= 0) continue;
      levelOf.set(key, d);
      need[d - 1] -= 1;
      mine += 1;
      add(key);
    }
    // Luego la bolsa: las que no ha visto y, de esas, las que menos se han repartido. Si una dificultad no llega, de la más cercana.
    const take = (d, n) => {
      const list = (bag[d] ?? []).filter((key) => !used.has(key)).map((key) => [key, (seen.has(key) ? 100 : 0) + (handed.get(key) ?? 0) + rng() * 0.9]);
      const got = list.sort((a, b) => a[1] - b[1]).slice(0, n);
      for (const [key] of got) { handed.set(key, (handed.get(key) ?? 0) + 1); add(key); }
      return n - got.length;
    };
    const short = need.map((n, i) => (n > 0 ? take(i + 1, n) : 0));
    short.forEach((n, i) => { for (const d of near(i + 1, ALL)) if (n > 0) n = take(d, n); });
    for (const { key, d } of own) if (keys.length < count && !used.has(key)) { levelOf.set(key, d); mine += 1; add(key); }
    out.set(userId, { keys: inOrder(keys, levelOf, rng), r, own: mine, s });
  }
  return out;
}
