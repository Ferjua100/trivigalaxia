// Generador pseudoaleatorio con semilla (mulberry32) para todo lo que deba ser reproducible:
// reto diario, misiones del día, oferta de la tienda, barajado de opciones en tests...
import { randomBytes } from 'node:crypto';

/** Hash de cadena → entero de 32 bits sin signo (FNV-1a con mezcla final). */
export function hashSeed(seed) {
  const text = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export const randomSeed = () => randomBytes(8).toString('hex');

/**
 * Crea un RNG. Con la misma semilla devuelve siempre la misma secuencia; sin semilla usa una aleatoria.
 * El valor devuelto es una función `rng()` → [0, 1) con utilidades:
 *   rng.int(min, max)      entero en [min, max] (ambos incluidos)
 *   rng.chance(p)          true con probabilidad p
 *   rng.pick(array)        un elemento (undefined si está vacío)
 *   rng.shuffle(array)     copia barajada (Fisher-Yates), no modifica el original
 *   rng.sample(array, n)   n elementos distintos (o todos si hay menos)
 *   rng.weighted(items, weightOf)  un elemento con probabilidad proporcional a su peso
 * @param {string|number} [seed]
 */
export function createRng(seed = randomSeed()) {
  let state = typeof seed === 'number' && Number.isInteger(seed) ? seed >>> 0 : hashSeed(seed);
  const rng = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.seed = seed;
  rng.int = (min, max) => min + Math.floor(rng() * (max - min + 1));
  rng.chance = (p) => rng() < p;
  rng.pick = (array) => (array.length ? array[Math.floor(rng() * array.length)] : undefined);
  rng.shuffle = (array) => {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  rng.sample = (array, n) => rng.shuffle(array).slice(0, Math.max(0, n));
  rng.weighted = (items, weightOf = (item) => item.weight ?? 1) => {
    const total = items.reduce((sum, item) => sum + Math.max(0, weightOf(item)), 0);
    if (!items.length || total <= 0) return undefined;
    let roll = rng() * total;
    for (const item of items) {
      roll -= Math.max(0, weightOf(item));
      if (roll < 0) return item;
    }
    return items.at(-1);
  };
  return rng;
}
