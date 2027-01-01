// Operaciones combinadas sencillas: 'a × b + c', 'a × b − c' o '(a + b) × c'. Clave 'cmb:<forma>:a:b:c'.
import { registerOperation, chooseDistractors, randInt, pick, range } from './registry.js';

const FORMS = {
  mulAdd: { text: (a, b, c) => `${a} × ${b} + ${c}`, value: (a, b, c) => a * b + c, wrong: (a, b, c) => [a * (b + c), a * b, a * b + c + 1, a * b + c - 1, a * b - c] },
  mulSub: { text: (a, b, c) => `${a} × ${b} − ${c}`, value: (a, b, c) => a * b - c, wrong: (a, b, c) => [a * (b - c), a * b, a * b - c + 1, a * b - c - 1, a * b + c] },
  parenMul: { text: (a, b, c) => `(${a} + ${b}) × ${c}`, value: (a, b, c) => (a + b) * c, wrong: (a, b, c) => [a + b * c, a * c + b, (a + b) * c + c, (a + b) * c - c, (a + b) + c] },
};
export const cmbKey = ({ form, a, b, c }) => `cmb:${form}:${a}:${b}:${c}`;
export function parseCmbKey(key) { const m = /^cmb:(\w+):(\d+):(\d+):(\d+)$/.exec(key || ''); return m && FORMS[m[1]] ? { form: m[1], a: +m[2], b: +m[3], c: +m[4] } : null; }

registerOperation('combined', {
  random(cfg, rng) {
    const forms = (cfg.forms || Object.keys(FORMS)).filter((f) => FORMS[f]);
    const form = pick(rng, forms.length ? forms : Object.keys(FORMS));
    const tables = cfg.tables || range(2, 6);
    const a = pick(rng, tables); const b = randInt(rng, 1, cfg.maxFactor ?? 6);
    let c = randInt(rng, 1, cfg.maxAddend ?? 9);
    if (form === 'mulSub') {
      // Personalizado (el número que se resta llega a 99): que el resultado no sea 0 casi siempre → c < a × b.
      if (cfg.custom && a * b > 1) c = randInt(rng, 1, Math.max(1, Math.min(cfg.maxAddend ?? 9, a * b - 1)));
      else c = Math.min(c, a * b);
    }
    if (form === 'parenMul') return { form, a: randInt(rng, 1, 5), b: randInt(rng, 1, 5), c: pick(rng, tables) };
    return { form, a, b, c };
  },
  keyOf: cmbKey,
  parse: parseCmbKey,
  /** ¿Encaja un hecho (repaso de fallos) con lo que eligió la profe? (sin personalizar, todo vale) */
  matches(d, cfg) {
    if (!cfg.custom) return true;
    if (cfg.forms?.length && !cfg.forms.includes(d.form)) return false;
    const tables = cfg.tables || range(2, 6);
    if (d.form === 'parenMul') return d.a <= 5 && d.b <= 5 && tables.includes(d.c);
    if (!tables.includes(d.a) || d.b > (cfg.maxFactor ?? 6) || d.c > (cfg.maxAddend ?? 9)) return false;
    return d.form !== 'mulSub' || d.c < d.a * d.b || d.a * d.b <= 1;
  },
  build(d) { const F = FORMS[d.form]; return { text: F.text(d.a, d.b, d.c), answer: F.value(d.a, d.b, d.c), operands: [d.a, d.b, d.c], display: { form: d.form } }; },
  distractors(q, rng, n) { const F = FORMS[q.display.form]; return chooseDistractors(q.answer, F.wrong(...q.operands).map((v, i) => ({ v, w: i === 0 ? 3 : 1.5 })), rng, n, { min: 0 }); },
  explain(q) {
    const [a, b, c] = q.operands;
    if (q.display.form === 'parenMul') return { lines: ['Primero el paréntesis:', `${a} + ${b} = ${a + b}`, `${a + b} × ${c} = ${q.answer}`] };
    return { lines: ['Primero la multiplicación:', `${a} × ${b} = ${a * b}`, q.display.form === 'mulAdd' ? `${a * b} + ${c} = ${q.answer}` : `${a * b} − ${c} = ${q.answer}`] };
  },
  hint(q) { return { text: q.display.form === 'parenMul' ? 'Resuelve primero lo que hay dentro del paréntesis.' : 'Haz primero la multiplicación.' }; },
});
