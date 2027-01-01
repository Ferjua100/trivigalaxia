// «👀 Ver ejemplos» de 🧮 Operaciones (design/math_class/SPEC.md §4.4): genera preguntas con un documento de ajustes SIN
// tocar la partida ni las estadísticas de nadie (motor con un almacén en memoria, adaptativo apagado y semilla). Puro.
import { createMathEngine } from './mathEngine.js';
import { normalizeClassMath, OP_NAMES, TYPE_KEY } from './classMath.js';
import { createRng } from '../core/rng.js';

/**
 * → { items: [{ text, answer, opLabel, type, factKey }], warnings: [{ key, text }] }   (items vacío si no hay ninguna activa)
 * content = contenido del juego (content.math). Usa la capa «este ordenador» del motor en memoria.
 */
export function previewQuestions(content, doc, { n = 5, seed = Date.now(), context = 'challenge', difficulty = null } = {}) {
  const { ok, doc: clean, warnings } = normalizeClassMath(doc, content);
  if (!ok || !Object.values(clean.ops).some((e) => e.on)) return { items: [], warnings };
  // Sin contexto («Ver ejemplos» de la profe): todas las activadas salen en todas partes, con su peso. Si no, una operación
  // que solo sale en la batalla (o en Retos) no aparecería en los ejemplos y el motor tiraría de las multiplicaciones de
  // respaldo aunque estén desactivadas.
  if (!context) {
    for (const e of Object.values(clean.ops)) if (e.on) { e.in = 255; e.fb = true; }
    context = 'training';
  }
  const save = { math: { settings: { difficulty: 'normal', adaptive: false, answerMode: 'auto', deviceMath: clean }, facts: {} }, settings: {}, online: {} };
  const ctx = { content, store: { get: () => save, update: (fn) => fn(save) }, bus: null };
  let t = 1_700_000_000_000;
  const eng = createMathEngine(ctx, { rng: createRng(seed), now: () => (t += 1000) });
  const items = [];
  for (let i = 0; i < n; i++) {
    const q = eng.generate({ context, ...(difficulty ? { difficulty } : {}) });
    items.push({ text: q.text, answer: String(q.answer), opLabel: OP_NAMES[TYPE_KEY[q.type]] || '', type: q.type, factKey: q.factKey });
  }
  return { items, warnings };
}
