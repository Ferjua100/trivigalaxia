// Touchdown Royale (3.0): multiplicaciones ANTES y DESPUÉS de cada partido (nunca durante el combate). LÓGICA PURA.
//  - Calentamiento del entrenador (antes de jugar): N preguntas; cada acierto da +perCorrect de energía inicial SOLO al
//    jugador (baseElixir → máximo maxElixir). Los fallos no quitan nada. «Saltar» = baseElixir. La IA no recibe nada.
//  - Ronda de premio (resultados): N preguntas; aciertos → multiplicador del oro del partido (multipliers[aciertos]).
//  - Tablas por estadio (stadiums[].mathTables); si el profe ha fijado la dificultad, se cruzan con las de esa dificultad
//    (y si el cruce queda vacío, mandan las del profe).
// Configuración: content/touchdown.json → math. La usan touchdownSystem.js, ui/screens/touchdownMath.js y las pruebas.

export const TD_MATH_DEFAULTS = Object.freeze({
  warmup: Object.freeze({ questions: 3, baseElixir: 5, perCorrect: 1, maxElixir: 8, context: 'mission' }),
  prizeRound: Object.freeze({ questions: 3, multipliers: Object.freeze([1, 1.25, 1.5, 2]), context: 'mission' }),
  defaultTables: Object.freeze([2, 3, 4, 5, 6, 7, 8, 9, 10]),
});
/** Tablas de cada estadio si el contenido no trae mathTables. */
export const TD_STADIUM_TABLES = Object.freeze({
  td_estadio_real: [2, 5, 10], td_estadio_volcanico: [3, 4, 6], td_estadio_glacial: [7, 8, 9], td_estadio_futurista: [2, 3, 4, 5, 6, 7, 8, 9, 10],
});

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const tablesOf = (arr) => (Array.isArray(arr) ? [...new Set(arr.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12))].sort((a, b) => a - b) : []);
function tdOf(c) { return isObj(c?.touchdown) && (c.touchdown.stadiums || c.touchdown.math) ? c.touchdown : c; }

/** Configuración de las matemáticas de Touchdown (content.touchdown.math + valores por defecto). */
export function tdMathConfig(content = null) {
  const m = isObj(tdOf(content)?.math) ? tdOf(content).math : {};
  const w = { ...TD_MATH_DEFAULTS.warmup, ...(isObj(m.warmup) ? m.warmup : {}) };
  const p = { ...TD_MATH_DEFAULTS.prizeRound, ...(isObj(m.prizeRound) ? m.prizeRound : {}) };
  const q = (v, d) => Math.max(1, Math.min(10, Math.round(num(v, d))));
  const warmup = { ...w, questions: q(w.questions, 3), baseElixir: num(w.baseElixir, 5), perCorrect: Math.max(0, num(w.perCorrect, 1)) };
  warmup.maxElixir = Math.max(warmup.baseElixir, num(w.maxElixir, 8));
  const questions = q(p.questions, 3);
  const mult = Array.isArray(p.multipliers) && p.multipliers.length ? p.multipliers.map((x) => Math.max(1, num(x, 1))) : [...TD_MATH_DEFAULTS.prizeRound.multipliers];
  const prizeRound = { ...p, questions, multipliers: mult };
  const defaultTables = tablesOf(m.defaultTables).length ? tablesOf(m.defaultTables) : [...TD_MATH_DEFAULTS.defaultTables];
  return { warmup, prizeRound, defaultTables };
}

/** Tablas del estadio (mathTables del contenido → tabla fija → las de por defecto). */
export function stadiumTables(content, stadiumId) {
  const td = tdOf(content);
  const sd = td?.stadiumsById?.[stadiumId] || (td?.stadiums || []).find((s) => s?.id === stadiumId) || null;
  const own = tablesOf(sd?.mathTables);
  if (own.length) return own;
  if (TD_STADIUM_TABLES[stadiumId]) return [...TD_STADIUM_TABLES[stadiumId]];
  return tdMathConfig(content).defaultTables;
}

/**
 * Tablas finales: las del estadio cruzadas con las que permite el profe (teacherTables: null = sin restricción).
 * Si el cruce queda vacío, mandan las del profe.
 */
export function resolveTables(stadium = [], teacherTables = null) {
  const s = tablesOf(stadium);
  const t = teacherTables == null ? null : tablesOf(teacherTables);
  if (!t || !t.length) return s.length ? s : [...TD_MATH_DEFAULTS.defaultTables];
  const both = s.filter((x) => t.includes(x));
  return both.length ? both : t;
}

/** Energía inicial del jugador tras el calentamiento (correct aciertos). Saltar = 0 aciertos = baseElixir. */
export function warmupStartElixir(correct = 0, content = null) {
  const w = tdMathConfig(content).warmup;
  const n = Math.max(0, Math.min(w.questions, Math.floor(num(correct))));
  return Math.min(w.maxElixir, w.baseElixir + n * w.perCorrect);
}
/** Energía extra (+N) del calentamiento. */
export function warmupBonus(correct = 0, content = null) {
  return warmupStartElixir(correct, content) - tdMathConfig(content).warmup.baseElixir;
}

/** Multiplicador del oro de la Ronda de premio según los aciertos. */
export function prizeMultiplier(correct = 0, content = null) {
  const p = tdMathConfig(content).prizeRound;
  const n = Math.max(0, Math.min(p.questions, Math.floor(num(correct))));
  return p.multipliers[Math.min(n, p.multipliers.length - 1)] ?? 1;
}
/** Oro final de la Ronda de premio: { base, mult, total, bonus }. correct null = «Cobrar sin jugar». */
export function prizeGold(baseGold = 0, correct = null, content = null) {
  const base = Math.max(0, Math.round(num(baseGold)));
  const mult = correct == null ? 1 : prizeMultiplier(correct, content);
  const total = Math.round(base * mult);
  return { base, mult, total, bonus: total - base };
}

/** Texto del premio para la tabla de la Ronda de premio: «¡Oro x2!», «+50 % de oro», «+25 % de oro», «el oro normal». */
export function prizeLabel(mult = 1) {
  const m = num(mult, 1);
  if (m >= 2 && Number.isInteger(m)) return `¡Monedas x${m}!`;
  if (m > 1) return `+${Math.round((m - 1) * 100)} % de monedas`;
  return 'las monedas normales';
}

/** «2, 5 y 10» o «2 al 10» (lista de tablas en español, tras «tablas del»). */
export function tablesText(tables = []) {
  const t = tablesOf(tables);
  if (t.length <= 1) return t.join('');
  if (t.length >= 9) return `${t[0]} al ${t[t.length - 1]}`;
  return `${t.slice(0, -1).join(', ')} y ${t[t.length - 1]}`;
}

/**
 * Ronda de premio guardada en save.touchdown.prizeRound (saneada): { key, baseGold, stadiumId, done, correct, total, bonus, mult }
 * o null. La crea finishMatch y la cierra claimPrizeRound (una sola vez por partido: el oro extra nunca se da dos veces).
 */
export function normalizePrizeRound(v) {
  if (!isObj(v) || typeof v.key !== 'string' || !v.key) return null;
  const out = { ...v, baseGold: Math.max(0, Math.round(num(v.baseGold))), stadiumId: typeof v.stadiumId === 'string' ? v.stadiumId : null, done: !!v.done };
  if (out.correct != null) out.correct = Math.max(0, Math.floor(num(out.correct)));
  return out;
}

/** Abre la Ronda de premio de un partido (PURA sobre el estado de Touchdown). Sin oro no hay ronda. → estado */
export function openPrizeRound(state, { key, baseGold = 0, stadiumId = null } = {}) {
  const st = { ...(state || {}) };
  const base = Math.max(0, Math.round(num(baseGold)));
  st.prizeRound = key && base > 0 ? { key: String(key), baseGold: base, stadiumId: stadiumId || null, done: false } : null;
  return st;
}

/**
 * Cierra la Ronda de premio de `key` (PURA). correct null = «Cobrar sin jugar» (el oro normal).
 * → { ok:true, state, result:{ base, mult, total, bonus, correct } } | { ok:false, reason:'none'|'key'|'done', result? }
 */
export function resolvePrizeRound(state, key, correct = null, content = null) {
  const pr = normalizePrizeRound(state?.prizeRound);
  if (!pr) return { ok: false, reason: 'none' };
  if (pr.key !== key) return { ok: false, reason: 'key' };
  if (pr.done) return { ok: false, reason: 'done', result: { base: pr.baseGold, mult: pr.mult ?? 1, total: pr.total ?? pr.baseGold, bonus: pr.bonus ?? 0, correct: pr.correct ?? null } };
  const g = prizeGold(pr.baseGold, correct, content);
  const result = { ...g, correct: correct == null ? null : Math.max(0, Math.floor(num(correct))) };
  return { ok: true, state: { ...(state || {}), prizeRound: { ...pr, done: true, correct: result.correct, mult: g.mult, total: g.total, bonus: g.bonus } }, result };
}
