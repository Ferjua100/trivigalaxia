// Cálculo mental: dobles, mitades, ×10, ×100 y +9/−9. Clave 'men:<kind>:n'.
import { registerOperation, chooseDistractors, randInt, pick } from './registry.js';

export const MENTAL_KINDS = {
  double: { text: (n) => `Doble de ${n}`, value: (n) => n * 2, gen: (rng, max) => randInt(rng, 2, Math.max(2, Math.floor(max / 2))), explain: (n) => [`${n} + ${n} = ${n * 2}`] },
  half: { text: (n) => `Mitad de ${n}`, value: (n) => n / 2, gen: (rng, max) => randInt(rng, 1, Math.max(1, Math.floor(max / 2))) * 2, explain: (n) => [`${n / 2} + ${n / 2} = ${n}`, `La mitad de ${n} es ${n / 2}`] },
  times10: { text: (n) => `${n} × 10`, value: (n) => n * 10, gen: (rng, max) => randInt(rng, 2, Math.max(2, Math.min(99, max))), explain: (n) => [`Por 10, añade un 0: ${n} → ${n * 10}`] },
  times100: { text: (n) => `${n} × 100`, value: (n) => n * 100, gen: (rng) => randInt(rng, 2, 20), explain: (n) => [`Por 100, añade dos ceros: ${n} → ${n * 100}`] },
  plus9: { text: (n) => `${n} + 9`, value: (n) => n + 9, gen: (rng, max) => randInt(rng, 11, Math.max(11, max - 9)), explain: (n) => [`Suma 10 y quita 1: ${n} + 10 − 1 = ${n + 9}`] },
  minus9: { text: (n) => `${n} − 9`, value: (n) => n - 9, gen: (rng, max) => randInt(rng, 19, Math.max(19, max)), explain: (n) => [`Quita 10 y suma 1: ${n} − 10 + 1 = ${n - 9}`] },
};
export const menKey = ({ kind, n }) => `men:${kind}:${n}`;
export function parseMenKey(key) { const m = /^men:(\w+):(\d+)$/.exec(key || ''); return m && MENTAL_KINDS[m[1]] ? { kind: m[1], n: +m[2] } : null; }

registerOperation('mental', {
  random(cfg, rng) {
    const kinds = (cfg.kinds || Object.keys(MENTAL_KINDS)).filter((k) => MENTAL_KINDS[k]);
    const kind = pick(rng, kinds.length ? kinds : Object.keys(MENTAL_KINDS));
    return { kind, n: MENTAL_KINDS[kind].gen(rng, cfg.max ?? 100) };
  },
  keyOf: menKey,
  parse: parseMenKey,
  matches({ kind, n }, cfg) {
    if (!cfg.custom) return true;
    if (cfg.kinds?.length && !cfg.kinds.includes(kind)) return false;
    const max = cfg.max ?? 100;
    // Los mismos rangos que gen() de cada tipo.
    const top = { double: Math.max(2, Math.floor(max / 2)), half: Math.max(2, Math.floor(max / 2) * 2), times10: Math.max(2, Math.min(99, max)), times100: 20, plus9: Math.max(11, max - 9), minus9: Math.max(19, max) }[kind];
    return top != null && n <= top;
  },
  build(d) { const K = MENTAL_KINDS[d.kind]; return { text: K.text(d.n), answer: K.value(d.n), operands: [d.n], display: { kind: d.kind } }; },
  distractors(q, rng, n) {
    const a = q.answer; const x = q.operands[0]; const k = q.display.kind;
    const extra = k === 'times10' ? [x * 100, x + 10] : k === 'times100' ? [x * 10, x * 1000] : k === 'double' ? [x + 2, a + 2] : k === 'half' ? [x * 2, a + 1] : [a + 10, a - 10];
    return chooseDistractors(a, [...extra.map((v) => ({ v, w: 3 })), { v: a + 1, w: 1.5 }, { v: a - 1, w: 1.5 }, { v: a + 10, w: 1 }], rng, n, { min: 0 });
  },
  explain(q) { return { lines: MENTAL_KINDS[q.display.kind].explain(q.operands[0]) }; },
  hint(q) { const k = q.display.kind; return { text: { double: 'El doble es sumar el número consigo mismo.', half: 'La mitad es repartir en 2 partes iguales.', times10: 'Por 10 se añade un 0.', times100: 'Por 100 se añaden dos ceros.', plus9: 'Suma 10 y quita 1.', minus9: 'Quita 10 y suma 1.' }[k] }; },
});
