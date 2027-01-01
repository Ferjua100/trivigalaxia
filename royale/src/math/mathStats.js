// Estadísticas matemáticas puras (sin DOM): estado por tabla, hechos débiles, historial y CSV.
import { mulKey, parseMulKey } from './operations/multiplication.js';
import { getOperation } from './operations/registry.js';
import { DEFAULT_ADAPTIVE } from './adaptive.js';

export const TABLE_STATUS_LABEL = { mastered: 'Dominada', learning: 'Aprendiendo', needs_practice: 'Necesita práctica', new: 'Nueva' };
// mlx = multiplicaciones de varias cifras y dc2 = decimales con centésimas (ajustes por clase, claves nuevas y compatibles).
export const TYPE_BY_PREFIX = { mul: 'multiplication', mlx: 'multiplication', div: 'division', add: 'addition', sub: 'subtraction', cmb: 'combined', men: 'mental', fra: 'fractions', dec: 'decimals', dc2: 'decimals', wp: 'word_problem' };
export const TYPE_LABEL = { multiplication: 'Multiplicación', division: 'División', addition: 'Suma', subtraction: 'Resta', combined: 'Combinada', mental: 'Cálculo mental', fractions: 'Fracciones', decimals: 'Decimales', word_problem: 'Problema' };

export const typeOfKey = (key) => TYPE_BY_PREFIX[String(key).split(':')[0]] || 'unknown';

const FIXED_RNG = { next: () => 0.99 };
// Texto legible de un hecho a partir de su clave ('mul:7x8' → '7 × 8').
export function factText(key) {
  const op = getOperation(typeOfKey(key));
  const data = op?.parse?.(key);
  if (!op || !data) return key;
  try { return op.build(data, {}, FIXED_RNG, {}).text; } catch { return key; }
}

export function tableFactKeys(n, maxFactor = 10) { const out = []; for (let f = 1; f <= maxFactor; f++) out.push(mulKey(n, f)); return [...new Set(out)]; }

// Estado de una tabla (1..12) a partir de los hechos.
export function tableStats(n, facts = {}, cfg = DEFAULT_ADAPTIVE, maxFactor = 10) {
  const keys = tableFactKeys(n, maxFactor);
  let seen = 0; let correct = 0; let totalMs = 0; let covered = 0; let recentWrong = 0; let boxSum = 0;
  for (const k of keys) {
    const r = facts[k];
    if (!r || !r.seen) continue;
    seen += r.seen; correct += r.correct || 0; totalMs += r.totalMs || 0; covered++; boxSum += r.box || 0;
    if (r.lastOk === false) recentWrong++;
  }
  const accuracy = seen ? correct / seen : 0;
  const avgMs = seen ? totalMs / seen : 0;
  const coverage = covered / keys.length;
  let status = 'learning';
  // Dominada: suficientes respuestas (al menos 1,5 por hecho), casi todos los hechos vistos, buena precisión y rapidez,
  // y los hechos ya repasados varias veces (caja media ≥ 2). Así una sola sesión rápida no basta.
  const minSeen = Math.max(cfg.masteryMinSeen || 8, Math.ceil(keys.length * 1.5));
  const avgBox = covered ? boxSum / covered : 0;
  if (seen < 3) status = 'new';
  else if (seen >= minSeen && accuracy >= cfg.masteryAccuracy && avgMs <= cfg.maxResponseMsForMastery && coverage >= 0.8 && avgBox >= 2 && recentWrong <= 1) status = 'mastered';
  else if (seen >= 4 && (accuracy < 0.7 || recentWrong >= 2)) status = 'needs_practice';
  let stars = 0;
  if (status === 'mastered') stars = 3;
  else if (status !== 'new') stars = accuracy >= 0.75 && coverage >= 0.5 ? 2 : 1;
  return { table: n, seen, correct, wrong: seen - correct, accuracy, avgMs, coverage, status, stars, avgBox, factCount: keys.length };
}

export function factRow(key, r = {}) {
  const seen = r.seen || 0;
  return { key, type: typeOfKey(key), text: factText(key), seen, correct: r.correct || 0, wrong: r.wrong || 0,
    accuracy: seen ? (r.correct || 0) / seen : 0, avgMs: seen ? (r.totalMs || 0) / seen : 0, box: r.box || 0, lastSeen: r.lastSeen || 0, lastOk: r.lastOk ?? null };
}

export function weakFacts(facts = {}, limit = 8) {
  return Object.entries(facts)
    .filter(([, r]) => r && r.seen && r.wrong)
    .map(([k, r]) => ({ row: factRow(k, r), score: (r.wrong / r.seen) * 2 + (r.lastOk === false ? 1.2 : 0) + (5 - (r.box || 0)) * 0.15 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.row);
}

// Agrupa el historial en bloques para la gráfica (precisión por bloque de `size` respuestas).
export function historyBuckets(history = [], size = 10, maxBuckets = 12) {
  const out = [];
  for (let i = 0; i < history.length; i += size) {
    const chunk = history.slice(i, i + size);
    const ok = chunk.filter((h) => h.ok).length;
    out.push({ count: chunk.length, correct: ok, accuracy: chunk.length ? ok / chunk.length : 0, avgMs: chunk.reduce((s, h) => s + (h.ms || 0), 0) / (chunk.length || 1), t: chunk[chunk.length - 1]?.t || 0 });
  }
  return out.slice(-maxBuckets);
}

const pad = (n) => String(n).padStart(2, '0');
const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export function historyByDay(history = [], maxDays = 7) {
  const map = new Map();
  for (const h of history) { const k = dayOf(h.t || 0); const e = map.get(k) || { day: k, correct: 0, wrong: 0 }; if (h.ok) e.correct++; else e.wrong++; map.set(k, e); }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-maxDays);
}

// Estadísticas completas (forma del contrato math.getStats()).
export function computeStats(math = {}, cfg = DEFAULT_ADAPTIVE, { tables = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], maxFactor = 10 } = {}) {
  const totals = math.totals || { correct: 0, wrong: 0, totalMs: 0 };
  const answered = (totals.correct || 0) + (totals.wrong || 0);
  const tablesOut = {};
  const ever = new Set((math.masteredTables || []).map(Number));
  for (const n of tables) {
    const t = tableStats(n, math.facts || {}, cfg, maxFactor);
    // Una tabla ya conquistada conserva su corona salvo que vuelva a necesitar práctica (no se "pierde" por un fallo suelto).
    if (ever.has(n) && t.status === 'learning') { t.status = 'mastered'; t.stars = 3; t.kept = true; }
    tablesOut[n] = t;
  }
  const byType = {};
  for (const [k, r] of Object.entries(math.facts || {})) {
    const t = typeOfKey(k); const e = byType[t] || (byType[t] = { seen: 0, correct: 0, totalMs: 0 });
    e.seen += r.seen || 0; e.correct += r.correct || 0; e.totalMs += r.totalMs || 0;
  }
  for (const e of Object.values(byType)) { e.accuracy = e.seen ? e.correct / e.seen : 0; e.avgMs = e.seen ? e.totalMs / e.seen : 0; }
  const list = Object.values(tablesOut);
  return {
    totals: { correct: totals.correct || 0, wrong: totals.wrong || 0, totalMs: totals.totalMs || 0, answered },
    accuracy: answered ? (totals.correct || 0) / answered : 0,
    avgMs: answered ? (totals.totalMs || 0) / answered : 0,
    tables: tablesOut,
    masteredTables: list.filter((t) => t.status === 'mastered').map((t) => t.table),
    needsPractice: list.filter((t) => t.status === 'needs_practice').map((t) => t.table),
    byType,
    streak: math.streak || 0, bestStreak: math.bestStreak || 0, level: math.level || 1,
    weakFacts: weakFacts(math.facts || {}),
    recent: (math.history || []).slice(-20),
    buckets: historyBuckets(math.history || []),
    days: historyByDay(math.history || []),
  };
}

// Matriz 10×10 (a, b de 1..size) con la precisión de cada hecho de multiplicar (para el mapa de calor).
export function heatmap(facts = {}, size = 10) {
  const rows = [];
  for (let a = 1; a <= size; a++) {
    const row = [];
    for (let b = 1; b <= size; b++) { const r = facts[mulKey(a, b)]; row.push({ a, b, seen: r?.seen || 0, accuracy: r?.seen ? (r.correct || 0) / r.seen : null, box: r?.box || 0 }); }
    rows.push(row);
  }
  return rows;
}

// CSV (separador ';' y coma decimal para Excel en español).
const csvCell = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const dec = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',');
export function statsToCsv(math = {}, cfg = DEFAULT_ADAPTIVE) {
  const s = computeStats(math, cfg);
  const lines = [];
  lines.push(['Resumen'].join(';'));
  lines.push(['Aciertos', 'Fallos', 'Precisión %', 'Tiempo medio (s)', 'Racha', 'Mejor racha', 'Nivel'].join(';'));
  lines.push([s.totals.correct, s.totals.wrong, dec(s.accuracy * 100), dec(s.avgMs / 1000), s.streak, s.bestStreak, s.level].join(';'));
  lines.push('');
  lines.push(['Tabla', 'Estado', 'Vistas', 'Aciertos', 'Precisión %', 'Tiempo medio (s)', 'Estrellas'].join(';'));
  for (const t of Object.values(s.tables)) lines.push([t.table, TABLE_STATUS_LABEL[t.status], t.seen, t.correct, dec(t.accuracy * 100), dec(t.avgMs / 1000), t.stars].join(';'));
  lines.push('');
  // Por operación (sumas, restas, divisiones…): solo los tipos con respuestas.
  lines.push(['Por operación', 'Vistas', 'Aciertos', 'Precisión %', 'Tiempo medio (s)'].join(';'));
  for (const [t, e] of Object.entries(s.byType)) if (e.seen) lines.push([TYPE_LABEL[t] || t, e.seen, e.correct, dec(e.accuracy * 100), dec(e.avgMs / 1000)].join(';'));
  lines.push('');
  lines.push(['Operación', 'Tipo', 'Vistas', 'Aciertos', 'Fallos', 'Precisión %', 'Tiempo medio (s)', 'Caja', 'Última vez'].join(';'));
  const rows = Object.entries(math.facts || {}).map(([k, r]) => factRow(k, r)).sort((a, b) => a.key.localeCompare(b.key, 'es', { numeric: true }));
  for (const r of rows) lines.push([csvCell(r.text), TYPE_LABEL[r.type] || r.type, r.seen, r.correct, r.wrong, dec(r.accuracy * 100), dec(r.avgMs / 1000), r.box, r.lastSeen ? new Date(r.lastSeen).toISOString().slice(0, 16).replace('T', ' ') : ''].join(';'));
  lines.push('');
  lines.push(['Historial: fecha', 'Operación', 'Correcta', 'Tiempo (s)', 'Contexto'].join(';'));
  for (const h of math.history || []) lines.push([new Date(h.t || 0).toISOString().slice(0, 19).replace('T', ' '), csvCell(factText(h.k)), h.ok ? 'sí' : 'no', dec((h.ms || 0) / 1000), h.ctx || ''].join(';'));
  return lines.join('\r\n');
}

export { parseMulKey };
