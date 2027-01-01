// Generación por CIFRAS (ajustes de matemáticas por clase, design/math_class/SPEC.md §3.3 y §4.3). Puro, sin DOM.
// Un número de 1 cifra es 1..9; de n ≥ 2 cifras, 10^(n−1)..10^n − 1. «Llevadas»: 0 = da igual · 1 = sin llevar · 2 = llevando.
import { randInt } from './operations/registry.js';

export const CARRY_ANY = 0;
export const CARRY_NO = 1;
export const CARRY_YES = 2;

/** Menor y mayor número de `n` cifras (1 cifra: 1..9). */
export const minWithDigits = (n) => (n <= 1 ? 1 : 10 ** (n - 1));
export const maxWithDigits = (n) => 10 ** Math.max(1, n) - 1;
/** Número de cifras de un entero positivo (0 → 1). */
export const digitCount = (x) => String(Math.abs(Math.floor(Number(x) || 0))).length;
/** Cifras de un número, de las unidades hacia arriba: 347 → [7, 4, 3]. */
export const digitsLow = (x) => String(Math.abs(Math.floor(Number(x) || 0))).split('').reverse().map(Number);
/** Número aleatorio de exactamente `n` cifras. */
export const numberWithDigits = (rng, n) => randInt(rng, minWithDigits(n), maxWithDigits(n));

/** ¿La suma a + b lleva en alguna columna? */
export function hasCarryAdd(a, b) {
  const x = digitsLow(a); const y = digitsLow(b); let c = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const s = (x[i] || 0) + (y[i] || 0) + c; if (s >= 10) return true; c = 0; }
  return false;
}
/** ¿La resta a − b (a ≥ b) necesita «llevar» (préstamo) en alguna columna? */
export function hasBorrow(a, b) {
  const x = digitsLow(a); const y = digitsLow(b);
  for (let i = 0; i < x.length; i++) if ((x[i] || 0) < (y[i] || 0)) return true;
  return false;
}
/** ¿La multiplicación a × m (m de 1 cifra) lleva? (alguna cifra de a × m ≥ 10). */
export function hasCarryMul(a, m) {
  return digitsLow(a).some((d) => d * m >= 10);
}

// Construye por columnas una pareja de `na` y `nb` cifras sin llevar (cada columna: cifra a + cifra b ≤ 9).
function addNoCarry(rng, na, nb) {
  const n = Math.max(na, nb); const xs = []; const ys = [];
  for (let i = 0; i < n; i++) {
    const inA = i < na; const inB = i < nb;
    const topA = i === na - 1 && na > 1; const topB = i === nb - 1 && nb > 1;
    // cifra mínima: la cifra más alta de un número de varias cifras no puede ser 0; un número de 1 cifra va de 1 a 9
    const minA = inA ? (topA || na === 1 ? 1 : 0) : 0; const minB = inB ? (topB || nb === 1 ? 1 : 0) : 0;
    let da = inA ? randInt(rng, minA, 9 - minB) : 0;
    let db = inB ? randInt(rng, minB, 9 - da) : 0;
    if (inA && inB && rng.next() < 0.5) { db = randInt(rng, minB, 9 - minA); da = randInt(rng, minA, 9 - db); }
    xs.push(da); ys.push(db);
  }
  const val = (ds) => ds.reduceRight((s, d) => s * 10 + d, 0);
  return [val(xs), val(ys)];
}

/**
 * Sumandos con cifras y llevadas: { a, b } con a de `na` cifras y b de `nb` cifras. `max` (0 = sin límite) acota a + b
 * (se prioriza sobre «llevando» cuando no hay otra forma).
 */
export function genAddDigits(rng, { na = 2, nb = 2, carry = CARRY_ANY, max = 0 } = {}) {
  const fits = (a, b) => !max || a + b <= max;
  const ok = (a, b) => fits(a, b) && (carry === CARRY_ANY || (carry === CARRY_YES) === hasCarryAdd(a, b));
  const minA = minWithDigits(na); const minB = minWithDigits(nb);
  // Rango de `a` que deja sitio a un `b` de nb cifras sin pasar del resultado máximo.
  const aHi = max ? Math.min(maxWithDigits(na), max - minB) : maxWithDigits(na);
  const bHiFor = (a) => (max ? Math.min(maxWithDigits(nb), max - a) : maxWithDigits(nb));
  if (carry === CARRY_NO) {
    for (let i = 0; i < 40; i++) { const [a, b] = addNoCarry(rng, na, nb); if (fits(a, b)) return { a, b }; }
  }
  if (aHi >= minA) {
    for (let i = 0; i < 80; i++) {
      const a = randInt(rng, minA, aHi); const bHi = bHiFor(a);
      if (bHi < minB) continue;
      let b = randInt(rng, minB, bHi);
      // «Llevando»: la mitad de las veces se fuerza que las unidades sumen 10 o más (con un máximo justo, casi nunca
      // saldría al azar).
      if (carry === CARRY_YES && i % 2 === 1 && a % 10 > 0) {
        const ub = randInt(rng, 10 - (a % 10), 9);
        b = nb === 1 ? ub : b - (b % 10) + ub;
        if (b < minB || b > bHi) continue;
      }
      if (ok(a, b)) return { a, b };
    }
  }
  if (carry === CARRY_YES) {
    // La pareja más pequeña que lleva (unidades que suman 10): 1 + 9, 11 + 19, 101 + 19… Es la que usa normalizeCustom
    // para decidir si caben llevadas, así que con un ajuste aceptado siempre cabe.
    const base = (n) => (n <= 1 ? 0 : 10 ** (n - 1));
    const start = randInt(rng, 1, 9);
    for (let k = 0; k < 9; k++) {
      const ua = ((start + k - 1) % 9) + 1; const ub = 10 - ua;
      if (ub < 1 || ub > 9) continue;
      const a = base(na) + ua; const b = base(nb) + ub;
      if (fits(a, b) && hasCarryAdd(a, b)) return { a, b };
    }
  }
  // Último recurso (límite muy justo): la pareja más pequeña posible, que siempre cumple el número de cifras.
  return { a: minA, b: minB };
}

/** Resta con cifras: { a, b } con a de `na` cifras, b de `nb` cifras (nb ≤ na) y SIEMPRE a ≥ b (nunca negativa). */
export function genSubDigits(rng, { na = 2, nb = 2, carry = CARRY_ANY } = {}) {
  nb = Math.min(nb, na);
  // Resultado 0 solo con números de 1 cifra (SPEC §3.3): con varias cifras, a > b.
  const differ = (a, b) => (na >= 2 ? a > b : a >= b);
  const okCarry = (a, b) => carry === CARRY_ANY || (carry === CARRY_YES) === hasBorrow(a, b);
  if (carry === CARRY_NO) {
    // Por columnas: cifra de arriba ≥ cifra de abajo.
    for (let i = 0; i < 40; i++) {
      const xs = []; const ys = [];
      for (let k = 0; k < na; k++) {
        const topA = k === na - 1; const inB = k < nb; const topB = k === nb - 1;
        const minB = inB ? (topB || nb === 1 ? 1 : 0) : 0;
        const minA = Math.max(topA ? 1 : 0, minB);
        const da = randInt(rng, minA, 9); const db = inB ? randInt(rng, minB, da) : 0;
        xs.push(da); ys.push(db);
      }
      const val = (ds) => ds.reduceRight((s, d) => s * 10 + d, 0);
      const a = val(xs); const b = val(ys);
      if (differ(a, b) && digitCount(a) === na && digitCount(b) === nb) return { a, b };
    }
  }
  for (let i = 0; i < 60; i++) {
    let a = numberWithDigits(rng, na); let b = numberWithDigits(rng, nb);
    if (b > a) [a, b] = [b, a];
    if (digitCount(a) !== na || digitCount(b) !== nb || !differ(a, b)) continue;
    if (okCarry(a, b)) return { a, b };
  }
  if (carry === CARRY_YES && na >= 2) {
    for (let i = 0; i < 60; i++) {
      const a0 = numberWithDigits(rng, na); const ua = randInt(rng, 0, 8); const a = a0 - (a0 % 10) + ua;
      let b = nb === 1 ? randInt(rng, ua + 1, 9) : numberWithDigits(rng, nb);
      if (nb > 1) b = b - (b % 10) + randInt(rng, ua + 1, 9);
      if (differ(a, b) && digitCount(a) === na && digitCount(b) === nb && hasBorrow(a, b)) return { a, b };
    }
  }
  const a = maxWithDigits(na); const b = minWithDigits(nb);
  return { a, b };
}

/** Número de `na` cifras (≥ 2) que, multiplicado por m (1 cifra), lleva o no según `carry`. */
export function genMulBig(rng, na, m, carry = CARRY_ANY) {
  if (carry === CARRY_NO) {
    const lim = Math.floor(9 / m);   // cada cifra × m ≤ 9
    if (lim >= 1) {
      let v = 0;
      for (let k = na - 1; k >= 0; k--) v = v * 10 + randInt(rng, k === na - 1 ? 1 : 0, lim);
      return v;
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = numberWithDigits(rng, na);
    if (carry !== CARRY_YES || hasCarryMul(a, m)) return a;
  }
  return maxWithDigits(na);
}
