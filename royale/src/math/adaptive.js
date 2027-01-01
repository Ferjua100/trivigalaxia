// Lógica adaptativa pura (sin DOM, sin store): cajas de Leitner, selección ponderada y nivel progresivo.

export const DEFAULT_ADAPTIVE = {
  enabled: true, promoteAfterCorrect: 3, masteryAccuracy: 0.85, masteryMinSeen: 8,
  maxResponseMsForMastery: 6000, wrongRepeatBoost: 4, boxes: 5,
  // Extensiones (opcionales en JSON):
  levelWindow: 12, demoteAccuracy: 0.5, maxLevel: 10, reviewChance: 0.3, recentAvoid: 2,
};
export const adaptiveConfig = (json = {}) => ({ ...DEFAULT_ADAPTIVE, ...(json || {}) });

// Orden de "facilidad" de las tablas para desbloquearlas progresivamente.
export const TABLE_EASE_ORDER = [1, 10, 2, 5, 3, 4, 11, 6, 9, 12, 7, 8];
export const sortByEase = (tables) => [...tables].sort((a, b) => {
  const ia = TABLE_EASE_ORDER.indexOf(a); const ib = TABLE_EASE_ORDER.indexOf(b);
  return (ia < 0 ? 99 + a : ia) - (ib < 0 ? 99 + b : ib);
});

// Tablas desbloqueadas según el nivel matemático dentro de las tablas de la dificultad elegida.
// Nivel 1 → las 4 más fáciles (o todas si hay ≤ 4); cada nivel añade una tabla.
export function tablesForLevel(tables, level = 1, { start = 4 } = {}) {
  const sorted = sortByEase(tables || []);
  const n = Math.min(sorted.length, Math.max(1, start + Math.max(0, level - 1)));
  return sorted.slice(0, n).sort((a, b) => a - b);
}

export function newFactRecord() { return { seen: 0, correct: 0, wrong: 0, totalMs: 0, box: 0, lastSeen: 0, lastWrong: 0, lastOk: null, run: 0 }; }

// Actualiza el registro de un hecho tras responder (muta y devuelve rec).
// Caja Leitner: acierto → +1 (si fue a tiempo), fallo → vuelve a la caja 1.
export function updateFact(rec, { correct, ms = 0, now = Date.now(), fastEnough = true }, cfg = DEFAULT_ADAPTIVE) {
  const r = rec || newFactRecord();
  r.seen = (r.seen || 0) + 1; r.totalMs = (r.totalMs || 0) + Math.max(0, ms); r.lastSeen = now;
  if (correct) {
    r.correct = (r.correct || 0) + 1; r.run = (r.run || 0) + 1;
    if (fastEnough || (r.box || 0) < 1) r.box = Math.min(cfg.boxes, (r.box || 0) + 1);
  } else {
    r.wrong = (r.wrong || 0) + 1; r.run = 0; r.lastWrong = now; r.box = 1;
  }
  r.lastOk = !!correct;
  return r;
}

// Peso de selección de un hecho. Cajas bajas y fallos recientes pesan más.
export function factWeight(rec, cfg = DEFAULT_ADAPTIVE, { now = Date.now(), focusBoost = 1 } = {}) {
  const boxes = cfg.boxes || 5;
  let w;
  if (!rec || !rec.seen) w = 2.5; // nuevo: interesante, pero sin dominar la sesión
  else {
    const box = Math.max(1, rec.box || 1);
    w = Math.pow(2, boxes - box) / Math.pow(2, boxes - 2); // caja1=2, caja2=1, caja3=.5 ... (boxes=5)
    if (rec.lastOk === false) w *= cfg.wrongRepeatBoost || 4;
    else if (rec.wrong > rec.correct) w *= 1 + (cfg.wrongRepeatBoost || 4) / 3;
    // Repaso espaciado: lo que no se ve hace tiempo gana algo de peso.
    const ageH = (now - (rec.lastSeen || 0)) / 3600000;
    if (ageH > 24) w *= 1 + Math.min(1.5, ageH / 96);
  }
  return w * focusBoost;
}

// Selección ponderada evitando repeticiones inmediatas.
export function pickFact(keys, facts, cfg, rng, { recent = [], focusKeys = null, focusBoost = 2.5, now = Date.now() } = {}) {
  if (!keys.length) return null;
  const avoid = new Set(recent.slice(-(cfg.recentAvoid ?? 2)));
  let pool = keys.filter((k) => !avoid.has(k));
  if (!pool.length) pool = keys.filter((k) => k !== recent[recent.length - 1]);
  if (!pool.length) pool = keys;
  const ws = pool.map((k) => factWeight(facts?.[k], cfg, { now, focusBoost: focusKeys?.has(k) ? focusBoost : 1 }));
  const total = ws.reduce((s, w) => s + w, 0);
  let r = rng.next() * total;
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r < 0) return pool[i]; }
  return pool[pool.length - 1];
}

// Decide si el nivel matemático sube, baja o se mantiene, a partir de las últimas respuestas desde el último cambio.
// history: [{ ok }]; sinceChange: nº de respuestas desde el último cambio de nivel.
export function levelDelta(history, sinceChange, level, cfg = DEFAULT_ADAPTIVE) {
  const win = cfg.levelWindow || 12;
  if (sinceChange < win) return 0;
  const last = history.slice(-win);
  if (last.length < win) return 0;
  const acc = last.filter((h) => h.ok).length / last.length;
  if (acc >= cfg.masteryAccuracy && level < (cfg.maxLevel || 10)) return 1;
  if (acc < (cfg.demoteAccuracy ?? 0.5) && level > 1) return -1;
  return 0;
}

// Calidad de la respuesta: 0 fallo, 1 acierto, 1.25 acierto muy rápido.
export function fastThresholdMs(timeLimitSec) {
  if (!timeLimitSec) return 3500;
  return Math.min(4500, Math.max(1800, timeLimitSec * 1000 * 0.35));
}
export function qualityOf(correct, ms, timeLimitSec) {
  if (!correct) return { quality: 0, fast: false };
  const fast = ms <= fastThresholdMs(timeLimitSec);
  return { quality: fast ? 1.25 : 1, fast };
}

// Hitos de racha que emiten math:streak.
export const isStreakMilestone = (s) => s === 3 || s === 5 || (s >= 10 && s % 5 === 0);
