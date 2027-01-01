// Divisiones exactas derivadas de las tablas: 56 ÷ 8 = 7. Clave 'div:56:8'.
import { registerOperation, chooseDistractors, range, randInt, pick } from './registry.js';
import { digitCount } from '../digits.js';

export const divKey = (dividend, divisor) => `div:${dividend}:${divisor}`;
export function parseDivKey(key) {
  const m = /^div:(\d+):(\d+)$/.exec(key || '');
  return m ? { dividend: Number(m[1]), divisor: Number(m[2]) } : null;
}

registerOperation('division', {
  facts(cfg, opts = {}) {
    // Ajustes de clase: dividendo de 2 o 3 cifras entre una cifra (siempre exactas) → no enumerable (H3).
    if (cfg.divKind === 2 || cfg.divKind === 3) return null;
    const tables = opts.tables?.length ? opts.tables : (cfg.tables || range(1, 10));
    const out = [];
    for (const t of tables) for (let q = cfg.minQuotient ?? 1; q <= (cfg.maxQuotient ?? 10); q++) if (t > 0) out.push(divKey(t * q, t));
    return [...new Set(out)];
  },
  random(cfg, rng, opts = {}) {
    const tables = opts.tables?.length ? opts.tables : (cfg.tables || range(2, 10));
    if (cfg.divKind === 2 || cfg.divKind === 3) {
      const one = tables.filter((t) => t >= 2 && t <= 9);
      const divisor = pick(rng, one.length ? one : [2, 3, 4, 5, 6, 7, 8, 9]);
      const k = cfg.divKind;
      const qMin = Math.ceil(10 ** (k - 1) / divisor); const qMax = Math.floor((10 ** k - 1) / divisor);
      // Se evita el cociente de una cifra cuando hay otros (eso ya es «por tablas»)… salvo que con cociente ≥ 10 queden
      // muy pocas (divisores grandes con 2 cifras: 90 ÷ 9 y 99 ÷ 9): entonces se abren al menos 5 cocientes (63 ÷ 9…).
      const q = randInt(rng, Math.max(qMin, Math.min(10, qMax - 4)), qMax);
      return { dividend: divisor * q, divisor };
    }
    const divisor = pick(rng, tables.filter((t) => t > 0)); const q = randInt(rng, cfg.minQuotient ?? 1, cfg.maxQuotient ?? 10);
    return { dividend: divisor * q, divisor };
  },
  keyOf: ({ dividend, divisor }) => divKey(dividend, divisor),
  parse: parseDivKey,
  matches({ dividend, divisor }, cfg) {
    if (cfg.divKind === 2 || cfg.divKind === 3) return divisor >= 2 && divisor <= 9 && dividend % divisor === 0 && digitCount(dividend) === cfg.divKind;
    return !cfg.custom || dividend / divisor <= (cfg.maxQuotient ?? 10);
  },
  tablesOf(key) { const d = parseDivKey(key); return d ? [d.divisor] : []; },
  build({ dividend, divisor }) {
    return { text: `${dividend} ÷ ${divisor}`, speech: `${dividend} entre ${divisor}`, answer: dividend / divisor, operands: [dividend, divisor] };
  },
  distractors(q, rng, n) {
    const [D, d] = q.operands; const a = D / d;
    return chooseDistractors(a, [{ v: a + 1, w: 3 }, { v: a - 1, w: 3 }, { v: d, w: a === d ? 0 : 1.5 }, { v: a + 2, w: 1 }, { v: a - 2, w: 1 }, { v: D - d, w: 0.5 }], rng, n, { min: 0 });
  },
  explain(q) {
    const [D, d] = q.operands; const a = D / d;
    if (D > 100 && a > 12) {
      const t = Math.floor(a / 10) * 10;
      return { lines: [`Reparte por partes: ${D} = ${d * t} + ${D - d * t}`, `${d * t} ÷ ${d} = ${t} y ${D - d * t} ÷ ${d} = ${a - t}`, `${t} + ${a - t} = ${a}`] };
    }
    return { lines: [`Piensa al revés: ¿${d} × ? = ${D}?`, `${d} × ${a} = ${D}, así que ${D} ÷ ${d} = ${a}`], dots: D <= 40 ? { rows: d, cols: a } : null };
  },
  hint(q) { const [D, d] = q.operands; return { text: `Busca en la tabla del ${d}: ¿${d} × ? = ${D}?` }; },
});
