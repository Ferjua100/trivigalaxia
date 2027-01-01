// Sumas (hasta params.max, por defecto 100). Clave 'add:23+45' (sumandos ordenados).
import { registerOperation, chooseDistractors, randInt, swapDigits } from './registry.js';
import { genAddDigits, digitCount, hasCarryAdd, CARRY_ANY, CARRY_YES } from '../digits.js';

export const addKey = (a, b) => `add:${Math.min(a, b)}+${Math.max(a, b)}`;
export function parseAddKey(key) { const m = /^add:(\d+)\+(\d+)$/.exec(key || ''); return m ? { a: Number(m[1]), b: Number(m[2]) } : null; }

registerOperation('addition', {
  random(cfg, rng) {
    // Ajustes de clase «Personalizar» (design/math_class/SPEC.md §3.3): cifras de cada sumando, llevadas y resultado máximo.
    if (cfg.digitsA) return genAddDigits(rng, { na: cfg.digitsA, nb: cfg.digitsB || cfg.digitsA, carry: cfg.carry || CARRY_ANY, max: cfg.maxResult || 0 });
    const max = cfg.max ?? 100; const min = cfg.min ?? 1;
    const a = randInt(rng, min, Math.max(min, max - min)); const b = randInt(rng, min, Math.max(min, max - a));
    return { a, b };
  },
  keyOf: ({ a, b }) => addKey(a, b),
  /** ¿Encaja un hecho (repaso de fallos) con la configuración personalizada? */
  matches({ a, b }, cfg) {
    if (!cfg.digitsA) return true;
    const na = cfg.digitsA; const nb = cfg.digitsB || na;
    const okDigits = (digitCount(a) === na && digitCount(b) === nb) || (digitCount(a) === nb && digitCount(b) === na);
    const okCarry = !cfg.carry || (cfg.carry === CARRY_YES) === hasCarryAdd(a, b);
    return okDigits && okCarry && (!cfg.maxResult || a + b <= cfg.maxResult);
  },
  parse: parseAddKey,
  build({ a, b }, cfg, rng) {
    let [x, y] = rng.next() < 0.5 ? [a, b] : [b, a];
    // Con cifras personalizadas, el primer número de la pantalla es el de «Cifras del primer número».
    if (cfg?.digitsA && digitCount(x) !== cfg.digitsA && digitCount(y) === cfg.digitsA) [x, y] = [y, x];
    return { text: `${x} + ${y}`, speech: `${x} más ${y}`, answer: x + y, operands: [x, y] };
  },
  distractors(q, rng, n) {
    const s = q.answer;
    return chooseDistractors(s, [{ v: s + 10, w: 3 }, { v: s - 10, w: 3 }, { v: s + 1, w: 2 }, { v: s - 1, w: 2 }, { v: swapDigits(s), w: 2 }, { v: s + 2, w: 1 }], rng, n, { min: 0 });
  },
  explain(q) {
    const [a, b] = q.operands;
    if (a >= 100 || b >= 100) return { lines: columnsAdd(a, b) };
    const t = Math.floor(b / 10) * 10; const u = b - t;
    if (t && u) return { lines: [`${a} + ${t} = ${a + t}`, `${a + t} + ${u} = ${a + b}`] };
    return { lines: [`${a} + ${b} = ${a + b}`] };
  },
  hint(q) {
    const [a, b] = q.operands;
    if (a >= 100 || b >= 100) return { text: 'Colócalos uno debajo del otro y empieza por las unidades.' };
    const t = Math.floor(b / 10) * 10; return { text: t ? `Primero suma las decenas: ${a} + ${t}` : `Cuenta ${b} hacia delante desde ${a}` }; },
});

const PLACE = ['unidades', 'decenas', 'centenas', 'millares', 'decenas de millar'];
/** Explicación por columnas para niños: «Unidades: 7 + 5 = 12, me llevo 1». */
export function columnsAdd(a, b) {
  const x = String(a).split('').reverse().map(Number); const y = String(b).split('').reverse().map(Number);
  const lines = []; let c = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const s = (x[i] || 0) + (y[i] || 0) + c;
    const parts = [x[i] || 0, y[i] || 0].concat(c ? [c] : []).join(' + ');
    lines.push(`${PLACE[i][0].toUpperCase()}${PLACE[i].slice(1)}: ${parts} = ${s}${s >= 10 ? ', me llevo 1' : ''}`);
    c = s >= 10 ? 1 : 0;
  }
  lines.push(`${a} + ${b} = ${a + b}`);
  return lines;
}
