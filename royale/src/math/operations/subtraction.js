// Restas sin resultados negativos (hasta params.max). Clave 'sub:72-35'.
import { registerOperation, chooseDistractors, randInt, swapDigits } from './registry.js';
import { genSubDigits, digitCount, hasBorrow, CARRY_ANY, CARRY_YES } from '../digits.js';

export const subKey = (a, b) => `sub:${a}-${b}`;
export function parseSubKey(key) { const m = /^sub:(\d+)-(\d+)$/.exec(key || ''); return m ? { a: Number(m[1]), b: Number(m[2]) } : null; }

registerOperation('subtraction', {
  random(cfg, rng) {
    // Ajustes de clase «Personalizar»: cifras de arriba y de abajo y llevadas; nunca negativa.
    if (cfg.digitsA) return genSubDigits(rng, { na: cfg.digitsA, nb: Math.min(cfg.digitsB || cfg.digitsA, cfg.digitsA), carry: cfg.carry || CARRY_ANY });
    const max = cfg.max ?? 100; const a = randInt(rng, Math.min(10, max), max); const b = randInt(rng, 1, a);
    return { a, b };
  },
  keyOf: ({ a, b }) => subKey(a, b),
  matches({ a, b }, cfg) {
    if (!cfg.digitsA) return true;
    const na = cfg.digitsA; const nb = Math.min(cfg.digitsB || na, na);
    return (na >= 2 ? a > b : a >= b) && digitCount(a) === na && digitCount(b) === nb && (!cfg.carry || (cfg.carry === CARRY_YES) === hasBorrow(a, b));
  },
  parse: parseSubKey,
  build({ a, b }) { return { text: `${a} − ${b}`, speech: `${a} menos ${b}`, answer: a - b, operands: [a, b] }; },
  distractors(q, rng, n) {
    const d = q.answer;
    return chooseDistractors(d, [{ v: d + 10, w: 3 }, { v: d - 10, w: 2 }, { v: d + 1, w: 2 }, { v: d - 1, w: 2 }, { v: swapDigits(d), w: 2 }], rng, n, { min: 0 });
  },
  explain(q) {
    const [a, b] = q.operands;
    if (a >= 100) return { lines: [hasBorrow(a, b) ? 'Empieza por las unidades. Si arriba hay menos, pide 1 a la columna de al lado.' : 'Resta columna a columna, empezando por las unidades.', `${a} − ${b} = ${a - b}`, `Comprueba sumando: ${a - b} + ${b} = ${a}`] };
    const t = Math.floor(b / 10) * 10; const u = b - t;
    if (t && u) return { lines: [`${a} − ${t} = ${a - t}`, `${a - t} − ${u} = ${a - b}`] };
    return { lines: [`Comprueba sumando: ${a - b} + ${b} = ${a}`] };
  },
  hint(q) { const [a, b] = q.operands; return { text: `¿Cuánto le falta a ${b} para llegar a ${a}?` }; },
});
