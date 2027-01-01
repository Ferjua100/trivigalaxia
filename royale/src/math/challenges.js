// Reglas puras de los retos matemáticos y del entrenamiento (sin DOM): variantes, puntuación, estrellas y recompensas.
import { mulKey } from './operations/multiplication.js';

export const CHALLENGE_VARIANTS = {
  time_attack: { id: 'time_attack', name: 'Contrarreloj 60 s', icon: '⏱️', cls: 'time', duration: 60, stars: [8, 15, 22],
    description: '¿Cuántas aciertas en 60 segundos? Cada acierto suma un punto.', scoreLabel: 'aciertos' },
  perfect_streak: { id: 'perfect_streak', name: 'Racha perfecta', icon: '🔥', cls: 'streak', stars: [5, 10, 20], questionTime: 'auto',
    description: 'Responde sin fallar. ¡El primer error termina la racha!', scoreLabel: 'seguidas' },
  table_master: { id: 'table_master', name: 'Tabla maestra', icon: '👑', cls: 'table', stars: [6, 8, 10], needsTable: true, questionTime: 'auto',
    description: 'Las 10 operaciones de una tabla. ¡Acierta todas para ser maestro!', scoreLabel: 'de 10' },
};
const ALIASES = { timeattack: 'time_attack', contrarreloj: 'time_attack', time: 'time_attack', speed: 'time_attack', math_time_attack: 'time_attack',
  streak: 'perfect_streak', perfect: 'perfect_streak', racha: 'perfect_streak', survival_math: 'perfect_streak', math_streak: 'perfect_streak',
  table: 'table_master', master: 'table_master', tabla: 'table_master', math_table_master: 'table_master' };

export function normalizeVariant(v) {
  if (!v) return null;
  const k = String(v).toLowerCase();
  if (CHALLENGE_VARIANTS[k]) return k;
  if (ALIASES[k]) return ALIASES[k];
  for (const [a, id] of Object.entries(ALIASES)) if (k.includes(a)) return id;
  return null;
}

// Combina una variante base con un modo de game_modes.json (rules: variant/challenge, duration, stars, questions...).
export function resolveChallenge(mode, variantId) {
  const id = normalizeVariant(variantId) || normalizeVariant(mode?.rules?.variant) || normalizeVariant(mode?.rules?.challenge)
    || normalizeVariant(mode?.handler) || normalizeVariant(mode?.id);
  if (!id) return null;
  const base = CHALLENGE_VARIANTS[id];
  const r = mode?.rules || {};
  const fromMode = !!mode && (normalizeVariant(r.variant) === id || normalizeVariant(r.challenge) === id || normalizeVariant(mode.id) === id);
  return { ...base, modeId: mode?.id || null, name: fromMode && mode.name ? mode.name : base.name,
    description: fromMode && mode.description ? mode.description : base.description, icon: fromMode && mode.icon ? mode.icon : base.icon,
    duration: r.duration ?? base.duration, stars: Array.isArray(r.stars) && r.stars.length === 3 ? r.stars : base.stars,
    questionTime: r.questionTime ?? base.questionTime, rewards: mode?.rewards || null };
}

// Lista de variantes disponibles: las de game_modes.json con screen 'mathChallenge' y, si no hay, las de base.
export function availableChallenges(modes = []) {
  const out = []; const seen = new Set();
  for (const m of modes) {
    if (m.screen !== 'mathChallenge' || m.enabled === false) continue;
    const c = resolveChallenge(m);
    if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }
  for (const id of Object.keys(CHALLENGE_VARIANTS)) if (!seen.has(id)) out.push(resolveChallenge(null, id));
  return out;
}

export function starsFor(score, thresholds = [1, 2, 3]) {
  let s = 0;
  for (const t of thresholds) if (score >= t) s++;
  return s;
}

// Hechos de una tabla en orden aleatorio (para "Tabla maestra"): t × 1..10.
export function tableQueue(table, rng, maxFactor = 10) {
  const list = [];
  for (let f = 1; f <= maxFactor; f++) list.push(mulKey(table, f));
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

// Decide la recompensa de un reto. Devuelve { tableId } | { reward } | null.
// mode.rewards admite: { byStars: { "1": {table|reward}, ... } } | { win: { table } } | { stars1/2/3 }.
export function challengeReward(challenge, stars, tables = {}, correct = 0) {
  if (stars <= 0) return null;
  const rw = challenge?.rewards || {};
  const entry = rw.byStars?.[stars] || rw.byStars?.[String(stars)] || rw[`stars${stars}`] || rw.win || rw.complete || null;
  if (entry?.table && tables[entry.table]) return { tableId: entry.table, mult: entry.mult || 1, bonus: perCorrectBonus(challenge, correct, tables) };
  if (entry && !entry.table && typeof entry === 'object' && Object.keys(entry).length) return { reward: entry };
  for (const id of [`challenge_${stars}star`, `challenge_${stars}`, `math_challenge_${stars}`, 'challenge_win', 'math_challenge', 'challenge']) if (tables[id]) return { tableId: id };
  return { reward: { gold: 10 + stars * 10, xp: 5 * stars } };
}

// Entrenamiento: recompensa pequeña con límite diario para evitar "granjear".
export const TRAINING_DAILY_REWARDS = 5;
export const TRAINING_MIN_CORRECT = 5;
// tables: content.rewards.tables; mode: modo 'training' de game_modes.json (rewards.complete / perCorrect).
export function trainingCap(tables = {}, tableId = 'training_session') { return tables[tableId]?.dailyCap ?? TRAINING_DAILY_REWARDS; }
export function trainingRewardDecision({ correct, todayCount = 0, tables = {}, mode = null }) {
  const tableId = mode?.rewards?.complete?.table || 'training_session';
  if (correct < TRAINING_MIN_CORRECT) return { eligible: false, reason: 'few' };
  if (todayCount >= trainingCap(tables, tableId)) return { eligible: false, reason: 'cap' };
  const bonus = perCorrectBonus(mode, correct, tables);
  if (tables[tableId]) return { eligible: true, tableId, bonus };
  return { eligible: true, reward: { gold: Math.min(30, 2 * correct), xp: Math.min(20, correct) } };
}

// Bonus por acierto (rewards.perCorrect.table → tabla con gold/xp fijos). Con tope para no disparar la economía.
export function perCorrectBonus(mode, correct, tables = {}, cap = 20) {
  const t = tables[mode?.rewards?.perCorrect?.table];
  if (!t || !correct) return null;
  const n = Math.min(correct, cap);
  const val = (v) => (Array.isArray(v) ? v[0] : Number(v) || 0);
  const bonus = { gold: val(t.gold) * n, xp: val(t.xp) * n };
  return bonus.gold || bonus.xp ? bonus : null;
}
