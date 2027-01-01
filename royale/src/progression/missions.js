// Misiones: diarias (rotan cada día), semanales (cada semana), permanentes (colección/combate/mates/progreso)
// y especiales (solo mientras su evento está activo). El progreso se alimenta de los eventos del bus.
import { createRng } from '../core/rng.js';
import { dayKey, weekKey } from '../core/time.js';
import { exclaim } from '../core/util.js';

export const MISSION_KINDS = ['daily', 'weekly', 'collection', 'combat', 'math', 'progression', 'special'];
export const PERMANENT_KINDS = ['collection', 'combat', 'math', 'progression', 'special'];
export const KIND_LABEL = { daily: 'Diarias', weekly: 'Semanales', collection: 'Colección', combat: 'Combate', math: 'Matemáticas', progression: 'Progreso', special: 'Especiales' };

// ---------------------------------------------------------------- Lógica pura (compartida con logros)

/** Lee una ruta con puntos ('question.type') de un objeto. */
export function getPath(obj, path) {
  if (obj == null || !path) return undefined;
  let cur = obj;
  for (const k of String(path).split('.')) { if (cur == null) return undefined; cur = cur[k]; }
  return cur;
}

/** Valor numérico principal de un evento (para el filtro `min`). */
export function primaryValue(evt, p = {}) {
  switch (evt) {
    case 'math:streak': return p.streak;
    case 'battle:ended': case 'battle:won': case 'battle:lost': return p.wave ?? p.crowns;
    case 'player:levelUp': return p.level;
    case 'trophies:changed': return p.trophies;
    case 'challenge:completed': return p.score;
    case 'training:finished': return p.correct;
    case 'card:upgraded': return p.level;
    default: return p.value ?? p.amount ?? p.count ?? p.score ?? p.level;
  }
}

/** Tablas a las que pertenece un evento (pregunta de multiplicar, entrenamiento, tabla dominada…). */
export function tablesOf(p = {}) {
  const out = new Set();
  const q = p.question;
  if (q) {
    if (Array.isArray(q.tables)) q.tables.forEach((t) => out.add(Number(t)));
    if (q.table != null) out.add(Number(q.table));
    if (Array.isArray(q.operands) && (!q.type || q.type === 'multiplication' || q.type === 'division')) {
      const ops = q.type === 'division' ? q.operands.slice(1, 2) : q.operands;
      ops.forEach((t) => { if (typeof t === 'number') out.add(t); });
    }
  }
  if (p.table != null && p.table !== '') out.add(isNaN(Number(p.table)) ? p.table : Number(p.table));
  if (Array.isArray(p.tables)) p.tables.forEach((t) => out.add(Number(t)));
  return out;
}

const eq = (a, b) => a === b || (a != null && b != null && String(a) === String(b));
const anyOf = (expected, actual) => (Array.isArray(expected) ? expected.some((e) => eq(e, actual)) : eq(expected, actual));

/**
 * ¿El evento cumple el filtro? Todas las claves deben cumplirse.
 * Especiales: min (valor principal ≥ min), table (pregunta/payload de esa tabla). Arrays = "cualquiera de".
 */
export function matchesFilter(filter, payload = {}, evt = '') {
  if (!filter) return true;
  for (const [key, expected] of Object.entries(filter)) {
    if (key === 'min') {
      const v = Number(primaryValue(evt, payload));
      if (!(v >= Number(expected))) return false;
    } else if (key === 'max') {
      const v = Number(primaryValue(evt, payload));
      if (!(v <= Number(expected))) return false;
    } else if (key === 'table') {
      const tabs = tablesOf(payload);
      const exp = Array.isArray(expected) ? expected : [expected];
      if (!exp.some((t) => tabs.has(Number(t)) || tabs.has(t))) return false;
    } else {
      let actual = getPath(payload, key);
      if (actual === undefined && payload.question) actual = getPath(payload.question, key);
      if (Array.isArray(actual)) { if (!actual.some((a) => anyOf(expected, a))) return false; }
      else if (!anyOf(expected, actual)) return false;
    }
  }
  return true;
}

/** Cuánto suma un evento al progreso (1, o el campo amountField). */
export function amountFor(def, payload = {}) {
  if (def.amountField) { const v = Number(getPath(payload, def.amountField)); return Number.isFinite(v) ? Math.max(0, v) : 0; }
  return 1;
}

/** Elige n ids de forma determinista con una semilla (sin repetición). */
export function pickSeeded(ids, n, seed) {
  const rng = createRng(seed);
  return rng.shuffle([...ids].sort()).slice(0, Math.max(0, n));
}

// Eventos que solo se producen en un modo concreto (para saber si la misión se puede hacer ya).
const EVENT_MODE = { 'boss:defeated': 'boss', 'challenge:completed': 'mathChallenge' };

/** Modo de juego que hace falta para cumplir la misión (o null si vale cualquiera). */
export function requiredModeOf(def) {
  if (!def) return null;
  if (def.requiresMode) return def.requiresMode;
  const m = def.filter?.modeId;
  if (typeof m === 'string') return m;
  return EVENT_MODE[def.event] || null;
}

/** Nivel de jugador a partir del que la misión se puede cumplir (según el modo que pide). */
export function requiredLevelOf(def, modesById = {}) {
  const mode = requiredModeOf(def);
  return Math.max(1, Number(def?.minLevel) || 1, (mode && modesById?.[mode]?.unlock?.playerLevel) || 1);
}

/** ¿La misión especial está activa? (su evento debe estar activo). */
export function isMissionActive(def, activeEvents = []) {
  if (def.kind !== 'special' && !def.eventId) return true;
  return activeEvents.some((e) => e.id === def.eventId || (e.missions || []).includes(def.id));
}

// ---------------------------------------------------------------- Sistema

export function createMissions(ctx) {
  const content = () => ctx.content || {};
  const save = () => ctx.store.get();
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const byId = (id) => content().missionsById?.[id] || null;
  const cfg = () => content().missionsConfig || {};

  const listeners = new Map(); // evento → off()

  function defsOfKind(kind) { return (content().missions || []).filter((m) => m.kind === kind); }
  const playerLevel = () => Math.max(1, save()?.profile?.level || 1);
  const levelOf = (def) => requiredLevelOf(def, content().modesById || {});

  /** Ids que el jugador puede cumplir ya (si no hay bastantes, se completan con las más cercanas). */
  function pool(kind, n) {
    const lv = playerLevel();
    const defs = defsOfKind(kind);
    const ok = defs.filter((d) => levelOf(d) <= lv).map((d) => d.id);
    if (ok.length >= n) return ok;
    const rest = defs.filter((d) => levelOf(d) > lv).sort((a, b) => levelOf(a) - levelOf(b)).slice(0, n - ok.length).map((d) => d.id);
    return [...ok, ...rest];
  }

  /** Garantiza que existe la selección de hoy y de esta semana. Devuelve true si cambió algo. */
  function ensure() {
    const s = save();
    const dk = dayKey(); const wk = weekKey();
    let changed = false;
    const needDaily = s.missions?.daily?.key !== dk;
    const needWeekly = s.missions?.weekly?.key !== wk;
    if (needDaily || needWeekly || !s.missions?.permanent) {
      ctx.store.update((sv) => {
        sv.missions ||= { daily: { key: null, list: [] }, weekly: { key: null, list: [] }, permanent: {} };
        sv.missions.permanent ||= {};
        if (needDaily) {
          const n = cfg().dailyCount ?? 3;
          const ids = pickSeeded(pool('daily', n), n, `daily:${dk}`);
          sv.missions.daily = { key: dk, list: ids.map((id) => ({ id, progress: 0, claimed: false })) };
        }
        if (needWeekly) {
          const n = cfg().weeklyCount ?? 3;
          const ids = pickSeeded(pool('weekly', n), n, `weekly:${wk}`);
          sv.missions.weekly = { key: wk, list: ids.map((id) => ({ id, progress: 0, claimed: false })) };
        }
      }, { silent: true });
      changed = true;
    }
    return changed;
  }

  function permanentDefs() {
    const active = content().activeEvents || [];
    return (content().missions || []).filter((m) => PERMANENT_KINDS.includes(m.kind) && isMissionActive(m, active));
  }

  function row(def, st) {
    const target = Math.max(1, def.target || 1);
    const progress = Math.min(target, st?.progress || 0);
    const needLevel = levelOf(def);
    const locked = !st?.claimed && progress < target && needLevel > playerLevel();
    return { def, progress, target, done: progress >= target, claimed: !!st?.claimed, locked, needLevel };
  }

  function getActive() {
    ensure();
    const s = save();
    const daily = (s.missions.daily.list || []).map((e) => byId(e.id) && row(byId(e.id), e)).filter(Boolean);
    const weekly = (s.missions.weekly.list || []).map((e) => byId(e.id) && row(byId(e.id), e)).filter(Boolean);
    const permanent = permanentDefs().map((d) => row(d, s.missions.permanent[d.id]));
    return { daily, weekly, permanent };
  }

  /** Todas las filas activas en una lista plana. */
  function all() { const a = getActive(); return [...a.daily, ...a.weekly, ...a.permanent]; }

  /** Nº de misiones completadas sin reclamar (para insignias en el menú). */
  function claimableCount() { return all().filter((r) => r.done && !r.claimed).length; }

  // Localiza el registro mutable de una misión dentro de la partida.
  function slotIn(sv, id) {
    const def = byId(id); if (!def) return null;
    if (def.kind === 'daily') return sv.missions.daily.list.find((e) => e.id === id) || null;
    if (def.kind === 'weekly') return sv.missions.weekly.list.find((e) => e.id === id) || null;
    sv.missions.permanent[id] ||= { progress: 0, claimed: false };
    return sv.missions.permanent[id];
  }

  function handle(evt, payload) {
    ensure();
    const s = save();
    const active = content().activeEvents || [];
    const tracked = [
      ...(s.missions.daily.list || []).map((e) => e.id),
      ...(s.missions.weekly.list || []).map((e) => e.id),
      ...permanentDefs().map((d) => d.id),
    ];
    const updates = [];
    for (const id of tracked) {
      const def = byId(id);
      if (!def || def.event !== evt || !isMissionActive(def, active)) continue;
      if (!matchesFilter(def.filter, payload, evt)) continue;
      const amount = amountFor(def, payload);
      if (amount > 0) updates.push({ id, def, amount });
    }
    if (!updates.length) return;
    const completed = [];
    ctx.store.update((sv) => {
      for (const u of updates) {
        const slot = slotIn(sv, u.id);
        if (!slot || slot.claimed) continue;
        const target = Math.max(1, u.def.target || 1);
        const before = slot.progress || 0;
        if (before >= target) continue;
        slot.progress = Math.min(target, before + u.amount);
        if (slot.progress >= target) completed.push(u.def);
      }
    }, { silent: false });
    for (const def of completed) {
      emit('mission:completed', { missionId: def.id });
      try { ctx.ui?.toast?.show?.(exclaim('Misión completada', def.title), { icon: def.icon || '📜', type: 'success' }); } catch { /* sin UI */ }
    }
  }

  function subscribe() {
    for (const off of listeners.values()) off?.();
    listeners.clear();
    const events = new Set((content().missions || []).map((m) => m.event).filter(Boolean));
    for (const evt of events) {
      if (!ctx.bus?.on) break;
      listeners.set(evt, ctx.bus.on(evt, (p) => handle(evt, p || {})));
    }
  }

  /** Reclama la recompensa de una misión completada. → resumen concedido | null */
  function claim(id) {
    ensure();
    const def = byId(id); if (!def) return null;
    let ok = false;
    ctx.store.update((sv) => {
      const slot = slotIn(sv, id);
      if (!slot || slot.claimed || (slot.progress || 0) < Math.max(1, def.target || 1)) return;
      slot.claimed = true; ok = true;
    });
    if (!ok) return null;
    let summary = null;
    try { summary = ctx.rewards?.grant?.(def.reward || {}, `mission:${id}`) || null; } catch (e) { console.warn('[missions] grant', e); }
    emit('mission:claimed', { missionId: id });
    return summary || { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [] };
  }

  /** Milisegundos hasta el próximo cambio diario/semanal. */
  function resetTimes(d = null) {
    const now = d ? new Date(d) : new Date();
    const nextDay = new Date(now); nextDay.setHours(24, 0, 0, 0);
    const nextWeek = new Date(now); const dow = now.getDay() || 7; nextWeek.setDate(now.getDate() + (8 - dow)); nextWeek.setHours(0, 0, 0, 0);
    return { daily: nextDay - now, weekly: nextWeek - now };
  }

  subscribe();
  ctx.bus?.on?.('app:ready', () => { ensure(); });
  // Comprobación periódica del cambio de día con la app abierta.
  if (typeof setInterval === 'function' && typeof window !== 'undefined') setInterval(() => { if (ensure()) emit('state:changed', {}); }, 60000);

  return { getActive, all, claim, claimableCount, ensure, resetTimes, handle, def: byId, KIND_LABEL };
}
