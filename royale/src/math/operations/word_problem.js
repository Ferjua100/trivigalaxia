// Problemas de enunciado cortos para 8-9 años. Clave 'wp:<plantilla>:a:b'.
import { registerOperation, chooseDistractors, randInt, pick, range } from './registry.js';

export const WORD_TEMPLATES = {
  boxes: { op: 'mul', text: (a, b) => `Hay ${a} cofres con ${b} monedas cada uno. ¿Cuántas monedas hay en total?`, unit: 'monedas' },
  dragons: { op: 'mul', text: (a, b) => `${a} dragones ponen ${b} huevos cada uno. ¿Cuántos huevos hay?`, unit: 'huevos' },
  rows: { op: 'mul', text: (a, b) => `El ejército forma ${a} filas de ${b} soldados. ¿Cuántos soldados hay?`, unit: 'soldados' },
  share: { op: 'div', text: (a, b) => `Repartimos ${a * b} gemas entre ${a} magos a partes iguales. ¿Cuántas gemas recibe cada mago?`, unit: 'gemas' },
  groups: { op: 'div', text: (a, b) => `Tenemos ${a * b} flechas y metemos ${b} en cada carcaj. ¿Cuántos carcajs llenamos?`, unit: 'carcajs', swap: true },
  potions: { op: 'add', text: (a, b) => `Una bruja tiene ${a} pociones y prepara ${b} más. ¿Cuántas tiene ahora?`, unit: 'pociones' },
  goblins: { op: 'sub', text: (a, b) => `Había ${a + b} duendes en el castillo y se van ${b}. ¿Cuántos quedan?`, unit: 'duendes' },
};
const value = (t, a, b) => ({ mul: a * b, div: t.swap ? a : b, add: a + b, sub: a })[t.op];

export const wpKey = ({ tpl, a, b }) => `wp:${tpl}:${a}:${b}`;
export function parseWpKey(key) { const m = /^wp:(\w+):(\d+):(\d+)$/.exec(key || ''); return m && WORD_TEMPLATES[m[1]] ? { tpl: m[1], a: +m[2], b: +m[3] } : null; }

registerOperation('word_problem', {
  random(cfg, rng) {
    const tpls = (cfg.templates || Object.keys(WORD_TEMPLATES)).filter((t) => WORD_TEMPLATES[t]);
    const tpl = pick(rng, tpls.length ? tpls : Object.keys(WORD_TEMPLATES));
    const T = WORD_TEMPLATES[tpl]; const tables = cfg.tables || range(2, 6);
    if (T.op === 'add' || T.op === 'sub') return { tpl, a: randInt(rng, 5, cfg.maxAdd ?? 50), b: randInt(rng, 2, cfg.maxAdd ?? 30) };
    return { tpl, a: pick(rng, tables), b: randInt(rng, 2, cfg.maxFactor ?? 10) };
  },
  keyOf: wpKey,
  parse: parseWpKey,
  matches({ tpl, a, b }, cfg) {
    if (!cfg.custom) return true;
    if (cfg.templates?.length && !cfg.templates.includes(tpl)) return false;
    const T = WORD_TEMPLATES[tpl]; if (!T) return false;
    if (T.op === 'add' || T.op === 'sub') return a <= (cfg.maxAdd ?? 50) && b <= (cfg.maxAdd ?? 30);
    return (cfg.tables || range(2, 6)).includes(a) && b <= (cfg.maxFactor ?? 10);
  },
  build({ tpl, a, b }) {
    const T = WORD_TEMPLATES[tpl];
    return { text: T.text(a, b), answer: value(T, a, b), operands: [a, b], display: { tpl, long: true, unit: T.unit } };
  },
  distractors(q, rng, n) {
    const [a, b] = q.operands; const ans = q.answer; const op = WORD_TEMPLATES[q.display.tpl].op;
    const typical = { mul: [a + b, a * (b + 1), (a - 1) * b], div: [ans + 1, ans - 1, a * b - (op === 'div' ? Math.min(a, b) : 0)], add: [Math.abs(a - b), a + b + 10, a + b - 10], sub: [a + 2 * b, a + 10, a - 10] }[op];
    return chooseDistractors(ans, [...typical.map((v) => ({ v, w: 3 })), { v: ans + 1, w: 1.5 }, { v: ans - 1, w: 1.5 }, { v: ans + 2, w: 1 }], rng, n, { min: 0 });
  },
  explain(q) {
    const T = WORD_TEMPLATES[q.display.tpl]; const [a, b] = q.operands;
    const line = { mul: `${a} × ${b} = ${a * b}`, div: `${a * b} ÷ ${T.swap ? b : a} = ${q.answer}`, add: `${a} + ${b} = ${a + b}`, sub: `${a + b} − ${b} = ${a}` }[T.op];
    const how = { mul: 'Son grupos iguales: multiplicamos.', div: 'Repartimos en partes iguales: dividimos.', add: 'Juntamos: sumamos.', sub: 'Quitamos: restamos.' }[T.op];
    return { lines: [how, `${line} ${T.unit}`] };
  },
  hint(q) { const T = WORD_TEMPLATES[q.display.tpl]; return { text: { mul: '¿Son grupos iguales? Multiplica.', div: '¿Hay que repartir? Divide.', add: '¿Se juntan cosas? Suma.', sub: '¿Se quitan cosas? Resta.' }[T.op] }; },
});
