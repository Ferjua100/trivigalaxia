// Fracciones de una cantidad (3.º de Primaria): '1/4 de 20'. Clave 'fra:n/d:q'.
import { registerOperation, chooseDistractors, randInt, pick } from './registry.js';

const NAMES = { 2: 'medio', 3: 'tercio', 4: 'cuarto', 5: 'quinto', 6: 'sexto', 8: 'octavo', 10: 'décimo' };
export const fraKey = ({ num, den, qty }) => `fra:${num}/${den}:${qty}`;
export function parseFraKey(key) { const m = /^fra:(\d+)\/(\d+):(\d+)$/.exec(key || ''); return m ? { num: +m[1], den: +m[2], qty: +m[3] } : null; }

registerOperation('fractions', {
  random(cfg, rng) {
    const den = pick(rng, cfg.denominators || [2, 3, 4, 5, 10]);
    const num = cfg.unitOnly === false ? randInt(rng, 1, den - 1) : 1;
    const qty = den * randInt(rng, 1, cfg.maxGroups ?? 10);
    return { num, den, qty };
  },
  keyOf: fraKey,
  parse: parseFraKey,
  matches({ num, den, qty }, cfg) {
    if (!cfg.custom) return true;
    if (!(cfg.denominators || [2, 3, 4, 5, 10]).includes(den)) return false;
    if (cfg.unitOnly !== false && num !== 1) return false;
    return qty % den === 0 && qty / den <= (cfg.maxGroups ?? 10);
  },
  build({ num, den, qty }) {
    const label = num === 1 && den === 2 ? `La mitad de ${qty}` : `${num}/${den} de ${qty}`;
    return { text: label, speech: `${num} ${NAMES[den] || 'partes'} de ${qty}`, answer: (qty / den) * num, operands: [num, den, qty] };
  },
  distractors(q, rng, n) {
    const [num, den, qty] = q.operands; const part = qty / den;
    return chooseDistractors(q.answer, [{ v: part, w: num > 1 ? 3 : 0 }, { v: qty - q.answer, w: 2 }, { v: q.answer + 1, w: 1.5 }, { v: q.answer - 1, w: 1.5 }, { v: qty / Math.max(1, den - 1), w: 1 }, { v: qty * num, w: 0.5 }, { v: q.answer + part, w: 1.5 }], rng, n, { min: 0 });
  },
  explain(q) {
    const [num, den, qty] = q.operands; const part = qty / den;
    const lines = [`Reparte ${qty} en ${den} partes iguales: ${qty} ÷ ${den} = ${part}`];
    if (num > 1) lines.push(`Toma ${num} partes: ${part} × ${num} = ${q.answer}`);
    return { lines, dots: qty <= 40 ? { rows: den, cols: part } : null };
  },
  hint(q) { const [, den, qty] = q.operands; return { text: `Divide ${qty} entre ${den}.`, dots: qty <= 40 ? { rows: den, cols: qty / den } : null }; },
});
