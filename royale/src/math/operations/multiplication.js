// Multiplicaciones (tablas). Hechos conmutativos agrupados: 7×8 y 8×7 comparten la clave 'mul:7x8'.
import { registerOperation, chooseDistractors, swapDigits, range, randInt, pick } from './registry.js';
import { genMulBig, numberWithDigits, digitCount, hasCarryMul, CARRY_ANY, CARRY_NO, CARRY_YES } from '../digits.js';

export const mulKey = (a, b) => `mul:${Math.min(a, b)}x${Math.max(a, b)}`;
export function parseMulKey(key) {
  const m = /^mul:(\d+)x(\d+)$/.exec(key || '');
  return m ? { a: Number(m[1]), b: Number(m[2]) } : null;
}
// Multiplicaciones de VARIAS cifras (ajustes de clase, design/math_class/SPEC.md §3.3 y H2): clave propia 'mlx:347x6'
// (primero el número grande, sin ordenar) para no mezclarlas con los hechos de las tablas ('mul:') ni con las tablas dominadas.
export const mlxKey = (x, y) => `mlx:${x}x${y}`;
export function parseMlxKey(key) {
  const m = /^mlx:(\d+)x(\d+)$/.exec(key || '');
  return m ? { big: true, x: Number(m[1]), y: Number(m[2]) } : null;
}
/** ¿La configuración pide varias cifras? (primer número de 2–3 cifras o multiplicador de 2 cifras) */
export const isMultiDigitMul = (cfg = {}) => (cfg.digitsA || 1) > 1 || (cfg.digitsB || 1) > 1;
const ONE_DIGIT = [2, 3, 4, 5, 6, 7, 8, 9];
export const NO_CARRY_MUL = [2, 3, 4];

// Hechos de un conjunto de tablas: t × f con f en 1..maxFactor (deduplicados por conmutatividad).
export function factsForTables(tables, maxFactor = 10, minFactor = 1) {
  const set = new Set();
  for (const t of tables) for (let f = minFactor; f <= maxFactor; f++) set.add(mulKey(t, f));
  return [...set];
}

// Estrategia de explicación "amable" para un hecho a × b.
export function explainMul(a, b) {
  const p = a * b;
  const lines = [];
  let dots = null;
  if (a <= 6 && b <= 10 && p <= 40) dots = { rows: Math.min(a, b), cols: Math.max(a, b) };
  const big = Math.max(a, b); const small = Math.min(a, b);
  if (small === 0) lines.push(`Cualquier número por 0 da 0.`);
  else if (small === 1) lines.push(`Multiplicar por 1 deja el número igual: ${big} × 1 = ${big}.`);
  else if (small === 10 || big === 10) { const o = big === 10 ? small : big; lines.push(`Por 10, añade un 0: ${o} → ${o * 10}.`); }
  else if (big === 9 || small === 9) { const o = big === 9 ? small : big; lines.push(`${o} × 9 = ${o} × 10 − ${o} = ${o * 10} − ${o} = ${p}`); }
  else if (big === 5 || small === 5) { const o = big === 5 ? small : big; lines.push(`${o} × 5 es la mitad de ${o} × 10: ${o * 10} ÷ 2 = ${p}`); }
  else if (small === 2) lines.push(`Por 2 es el doble: ${big} + ${big} = ${p}`);
  else if (big % 2 === 0 && big >= 4) { const h = big / 2; lines.push(`${small} × ${big} = ${small} × ${h} × 2 = ${small * h} × 2 = ${p}`); }
  else if (small % 2 === 0 && small >= 4) { const h = small / 2; lines.push(`${big} × ${small} = ${big} × ${h} × 2 = ${big * h} × 2 = ${p}`); }
  else if (big > 5) { const r = big - 5; lines.push(`${small} × ${big} = ${small} × 5 + ${small} × ${r} = ${small * 5} + ${small * r} = ${p}`); }
  else lines.push(`${small} × ${big} = ${Array(small).fill(big).join(' + ')} = ${p}`);
  if (small > 1 && small <= 5 && !lines[0].includes('+ ' + big)) lines.push(`Son ${small} grupos de ${big}: ${Array(small).fill(big).join(' + ')} = ${p}`);
  return { lines, dots };
}

// Quita el resultado final de una línea de explicación para usarla como pista.
export function hideResult(line, result) {
  if (/Por 10/.test(line)) return 'Por 10, añade un 0 al final del número.';
  return line.replace(new RegExp(`= ${result}\\.?$`), '= ?');
}

export function mulDistractors(a, b, rng, n) {
  const p = a * b;
  const cands = [
    { v: a * (b + 1), w: 3 }, { v: a * (b - 1), w: 3 }, { v: (a + 1) * b, w: 3 }, { v: (a - 1) * b, w: 3 },
    { v: p + 1, w: 1.2 }, { v: p - 1, w: 1.2 }, { v: p + 10, w: 1 }, { v: p - 10, w: 1 },
    { v: swapDigits(p), w: 2.5 }, { v: a + b, w: 0.8 }, { v: a * (b + 2), w: 1 }, { v: (a + 2) * b, w: 0.6 },
  ].filter((c) => c.v != null && c.v > 0);
  return chooseDistractors(p, cands, rng, n, { min: 0 });
}

registerOperation('multiplication', {
  facts(cfg, opts = {}) {
    if (isMultiDigitMul(cfg)) return null;   // no enumerable: rama aleatoria del motor (H3)
    const tables = opts.tables?.length ? opts.tables : (cfg.tables || range(1, 10));
    return factsForTables(tables, cfg.maxFactor ?? 10, cfg.minFactor ?? 1);
  },
  random(cfg, rng, opts = {}) {
    const tables = opts.tables?.length ? opts.tables : (cfg.tables || range(1, 10));
    if (isMultiDigitMul(cfg)) {
      const na = cfg.digitsA || 1;
      if ((cfg.digitsB || 1) === 2) {
        // «Primer número: 1 cifra» de verdad: solo las tablas del 2 al 9 (ni 10–12, que tienen 2 cifras, ni la trivial 1 × N).
        const oneDigit = tables.filter((t) => t >= 2 && t <= 9);
        const x = na === 1 ? pick(rng, oneDigit.length ? oneDigit : ONE_DIGIT) : numberWithDigits(rng, na);
        return { big: true, x, y: randInt(rng, 11, 99) };
      }
      // «Sin llevar» con multiplicadores de 5 a 9 solo permite cifras 0 y 1 (10 × 7, 11 × 7…): se usan las tablas del 2, 3 y 4.
      const noCarry = cfg.carry === CARRY_NO;
      const pool = noCarry ? NO_CARRY_MUL : ONE_DIGIT;
      const small = tables.filter((t) => pool.includes(t));
      const m = pick(rng, small.length ? small : pool);
      return { big: true, x: genMulBig(rng, na, m, cfg.carry || CARRY_ANY), y: m };
    }
    return { a: pick(rng, tables), b: randInt(rng, cfg.minFactor ?? 1, cfg.maxFactor ?? 10) };
  },
  keyOf: (d) => (d.big ? mlxKey(d.x, d.y) : mulKey(d.a, d.b)),
  parse: (key) => parseMulKey(key) || parseMlxKey(key),
  matches(d, cfg) {
    if (!isMultiDigitMul(cfg)) return !d.big;
    if (!d.big) return false;
    const na = cfg.digitsA || 1; const nb = cfg.digitsB || 1;
    if (nb === 2) return digitCount(d.y) === 2 && (na === 1 ? d.x >= 2 && d.x <= 9 : digitCount(d.x) === na);
    if (cfg.carry === CARRY_NO && !NO_CARRY_MUL.includes(d.y)) return false;
    return digitCount(d.x) === na && digitCount(d.y) === 1 && (!cfg.carry || (cfg.carry === CARRY_YES) === hasCarryMul(d.x, d.y));
  },
  // Las de varias cifras ('mlx:') no cuentan para las tablas dominadas.
  tablesOf(key) { const d = parseMulKey(key); return d ? [...new Set([d.a, d.b])] : []; },
  build(d, cfg, rng, opts = {}) {
    if (d.big) return { text: `${d.x} × ${d.y}`, speech: `${d.x} por ${d.y}`, answer: d.x * d.y, operands: [d.x, d.y], display: { big: true } };
    const { a, b } = d;
    // Orden de presentación: si se practica una tabla concreta, primero la tabla ("7 × 3" en la tabla del 7).
    let x = a; let y = b;
    const focus = opts.tables || [];
    if (focus.length === 1 && (a === focus[0] || b === focus[0])) { x = focus[0]; y = x === a ? b : a; }
    else if (rng.next() < 0.5) { x = b; y = a; }
    return { text: `${x} × ${y}`, speech: `${x} por ${y}`, answer: x * y, operands: [x, y] };
  },
  distractors(q, rng, n) { return mulDistractors(q.operands[0], q.operands[1], rng, n); },
  explain(q) { return q.display?.big ? explainBigMul(q.operands[0], q.operands[1]) : explainMul(q.operands[0], q.operands[1]); },
  hint(q) {
    const [a, b] = q.operands;
    if (q.display?.big) return { text: b >= 10 ? `Multiplica ${a} por las decenas y por las unidades de ${b} y suma.` : `Multiplica ${b} por cada cifra de ${a}, empezando por las unidades.` };
    if (a * b <= 50 && Math.min(a, b) >= 2 && Math.min(a, b) <= 6) return { text: `Cuenta ${Math.min(a, b)} filas de ${Math.max(a, b)} puntos`, dots: { rows: Math.min(a, b), cols: Math.max(a, b) } };
    return { text: hideResult(explainMul(a, b).lines[0], a * b) };
  },
});

/** «347 × 6 = 300 × 6 + 40 × 6 + 7 × 6» (breve, para niños). */
export function explainBigMul(x, y) {
  const p = x * y;
  if (y >= 10) {
    const t = Math.floor(y / 10) * 10; const u = y - t;
    return { lines: [`${x} × ${y} = ${x} × ${t} + ${x} × ${u}`, `= ${x * t} + ${x * u} = ${p}`] };
  }
  const parts = String(x).split('').map((d, i, arr) => Number(d) * 10 ** (arr.length - 1 - i)).filter((v) => v > 0);
  return { lines: [`${x} × ${y} = ${parts.map((v) => `${v} × ${y}`).join(' + ')}`, `= ${parts.map((v) => v * y).join(' + ')} = ${p}`] };
}
