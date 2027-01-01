// Registro de generadores de operaciones matemáticas.
// Cada generador es un objeto puro (sin DOM, sin estado) con esta forma:
// {
//   type: 'multiplication',
//   facts?(cfg, opts) → [factKey]           // espacio de hechos enumerable (permite selección adaptativa por hecho)
//   random(cfg, rng, opts) → data            // genera datos aleatorios (si no hay facts o para variar)
//   keyOf(data) → factKey                    // clave estable (p. ej. 'mul:7x8')
//   parse(factKey) → data | null             // reconstruye los datos desde la clave (para repasar fallos)
//   build(data, cfg, rng, opts) → { text, answer, operands, speech?, choices?, answerKind?, display? }
//   distractors(question, rng, n) → [answers]   // respuestas erróneas plausibles
//   explain(question) → { lines: [string], dots?: { rows, cols } }   // explicación tras un fallo
//   hint?(question) → { text, dots? }        // pista (modo fácil)
//   tablesOf?(factKey) → [n]                 // tablas a las que pertenece el hecho (estadísticas)
// }
// cfg = { ...op.params, ...op.difficulty[d] } (fusionado por el motor).
import { createRegistry } from '../../core/registry.js';

export const operationRegistry = createRegistry('mathOperation');
export const registerOperation = (type, impl) => operationRegistry.register(type, { type, ...impl });
export const getOperation = (type) => operationRegistry.get(type);

// ---------- utilidades compartidas por los generadores ----------
export const fmtNum = (n) => {
  if (typeof n === 'string') return n;
  if (Number.isInteger(n)) return String(n);
  return String(Math.round(n * 100) / 100).replace('.', ',');
};
export const parseAnswer = (v) => {
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return v;
  return Number(String(v).trim().replace(/\s/g, '').replace(',', '.'));
};
export const sameAnswer = (a, b) => {
  const x = parseAnswer(a); const y = parseAnswer(b);
  if (Number.isNaN(x) || Number.isNaN(y)) return String(a).trim() === String(b).trim();
  return Math.abs(x - y) < 1e-6;
};
export const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
export const randInt = (rng, a, b) => Math.floor(rng.next() * (b - a + 1)) + a;
export const pick = (rng, arr) => arr[Math.floor(rng.next() * arr.length)];
export const swapDigits = (n) => {
  const s = String(Math.abs(n));
  if (s.length !== 2 || s[0] === s[1] || s[1] === '0') return null;
  return Number(s[1] + s[0]);
};

// Elige n distractores únicos de una lista de candidatos (con pesos opcionales), descartando la respuesta.
// candidates: [{ v, w }]; fallback: función que genera valores cercanos si faltan.
export function chooseDistractors(answer, candidates, rng, n, { min = 0, fallbackSpread = 5, decimals = false } = {}) {
  const ans = parseAnswer(answer);
  const seen = new Set([String(ans)]);
  const pool = [];
  for (const c of candidates) {
    const v = typeof c === 'object' ? c.v : c; const w = typeof c === 'object' ? (c.w ?? 1) : 1;
    const num = parseAnswer(v);
    if (Number.isNaN(num) || num < min || seen.has(String(num))) continue;
    if (!decimals && !Number.isInteger(num)) continue;
    seen.add(String(num)); pool.push({ v: num, w });
  }
  const out = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, p) => s + p.w, 0);
    let r = rng.next() * total; let idx = 0;
    for (; idx < pool.length; idx++) { r -= pool[idx].w; if (r < 0) break; }
    idx = Math.min(idx, pool.length - 1);
    out.push(pool[idx].v); pool.splice(idx, 1);
  }
  let spread = 1; let guard = 0;
  const step = decimals ? 0.1 : 1;
  while (out.length < n && guard++ < 200) {
    const sign = rng.next() < 0.5 ? -1 : 1;
    const v = Math.round((ans + sign * spread * step) * 100) / 100;
    if (v >= min && !seen.has(String(v))) { seen.add(String(v)); out.push(v); }
    if (guard % 2 === 0) spread = spread < fallbackSpread ? spread + 1 : spread + 1;
  }
  return out;
}

// Mezcla respuesta + distractores en un array de opciones.
export function shuffleChoices(answer, distractors, rng) {
  const all = [answer, ...distractors];
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all;
}
