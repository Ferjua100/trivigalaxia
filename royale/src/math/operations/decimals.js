// Decimales con dinero/medidas sencillas: '1,5 + 0,5'. Respuesta como texto con coma. Clave 'dec:15+5' (décimas).
import { registerOperation, chooseDistractors, randInt, fmtNum, parseAnswer } from './registry.js';

// Con CENTÉSIMAS (ajustes de clase, «Centésimas»): clave propia 'dc2:1250+307' (en centésimas). Las 'dec:' no cambian.
export const decKey = ({ a, b, op, places }) => `${places === 2 ? 'dc2' : 'dec'}:${a}${op === 'sub' ? '-' : '+'}${b}`;
export function parseDecKey(key) {
  const m = /^(dec|dc2):(\d+)([+-])(\d+)$/.exec(key || '');
  if (!m) return null;
  const out = { a: +m[2], b: +m[4], op: m[3] === '-' ? 'sub' : 'add' };
  if (m[1] === 'dc2') out.places = 2;
  return out;
}
const d = (tenths) => fmtNum(tenths / 10);
const scaleOf = (places) => (places === 2 ? 100 : 10);
/** Número con `places` decimales y coma: 1,25 · 3,50 → «3,50» (en centésimas se enseñan siempre las dos cifras). */
const fmtPlaces = (units, places) => (places === 2 ? (units / 100).toFixed(2).replace('.', ',') : d(units));

registerOperation('decimals', {
  random(cfg, rng) {
    if (cfg.places === 2) {
      const max2 = Math.round((cfg.max ?? 10) * 100);
      const op2 = cfg.subtraction === false ? 'add' : (rng.next() < 0.5 ? 'add' : 'sub');
      let a2 = randInt(rng, 1, max2); let b2 = randInt(rng, 1, max2);
      if (op2 === 'sub' && b2 > a2) [a2, b2] = [b2, a2];
      return { a: a2, b: b2, op: op2, places: 2 };
    }
    const max = Math.round((cfg.max ?? 10) * 10);
    const op = cfg.subtraction === false ? 'add' : (rng.next() < 0.5 ? 'add' : 'sub');
    let a = randInt(rng, 1, max); let b = randInt(rng, 1, max);
    if (op === 'sub' && b > a) [a, b] = [b, a];
    if (op === 'add' && a + b > max * 2) b = randInt(rng, 1, Math.max(1, max - a));
    return { a, b, op };
  },
  keyOf: decKey,
  parse: parseDecKey,
  matches(x, cfg) {
    if ((x.places === 2) !== (cfg.places === 2)) return false;
    if (!cfg.custom) return true;
    if (cfg.subtraction === false && x.op === 'sub') return false;
    const top = Math.round((cfg.max ?? 10) * scaleOf(x.places));
    return x.a <= top && x.b <= top;
  },
  build({ a, b, op, places }) {
    const ans = op === 'sub' ? a - b : a + b;
    const sc = scaleOf(places);
    if (places === 2) return { text: `${fmtPlaces(a, 2)} ${op === 'sub' ? '−' : '+'} ${fmtPlaces(b, 2)}`, answer: fmtNum(ans / sc), operands: [a / sc, b / sc], answerKind: 'decimal', display: { op, places: 2 } };
    return { text: `${d(a)} ${op === 'sub' ? '−' : '+'} ${d(b)}`, answer: d(ans), operands: [a / 10, b / 10], answerKind: 'decimal', display: { op } };
  },
  distractors(q, rng, n) {
    const ans = parseAnswer(q.answer); const [a, b] = q.operands;
    if (q.display?.places === 2) {
      const r2 = (v) => Math.round(v * 100) / 100;
      const w2 = [ans + 0.01, ans - 0.01, ans + 0.1, ans - 0.1, ans + 1, q.display.op === 'sub' ? a + b : Math.abs(a - b)];
      return chooseDistractors(ans, w2.map(r2), rng, n, { min: 0, decimals: true }).map(fmtNum);
    }
    const wrongs = [ans + 0.1, ans - 0.1, ans + 1, ans - 1, q.display.op === 'sub' ? a + b : Math.abs(a - b), ans * 10 <= 999 ? ans + 0.5 : ans - 0.5];
    return chooseDistractors(ans, wrongs.map((v) => Math.round(v * 10) / 10), rng, n, { min: 0, decimals: true }).map(fmtNum);
  },
  explain(q) {
    const [a, b] = q.operands; const op = q.display.op === 'sub' ? '−' : '+';
    if (q.display?.places === 2) return { lines: ['Piensa en centésimas (como céntimos):', `${Math.round(a * 100)} ${op} ${Math.round(b * 100)} = ${Math.round(parseAnswer(q.answer) * 100)} centésimas`, `= ${q.answer}`] };
    return { lines: ['Piensa en décimas (como céntimos de 10 en 10):', `${Math.round(a * 10)} ${op} ${Math.round(b * 10)} = ${Math.round(parseAnswer(q.answer) * 10)} décimas`, `= ${q.answer}`] };
  },
  hint() { return { text: 'Suma o resta primero las unidades y luego las décimas.' }; },
});
