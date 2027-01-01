// Touchdown Royale (3.0) — misiones del modo y «Pizarra del entrenador» (spec 7.5).
// Las matemáticas viven FUERA del combate: misiones, la Pizarra (reto diario de 5 preguntas) y los cofres.
// Porción separada del guardado: save.touchdown.missions y save.touchdown.coachBoard. NUNCA lee ni escribe save.missions
// (misiones del modo clásico).
//
//  - Diarias (3) y semanales (2) elegidas con pickSeeded según dayKey()/weekKey() (core/time.js), como missions.js.
//  - Hitos (kind 'milestone'): siempre activos, progreso permanente.
//  - El progreso llega por el bus: touchdown:scored/won/lost/ended/coachBoard/stadium, math:answered, math:streak,
//    chest:opened… con matchesFilter/amountFor de missions.js. Las misiones de Touchdown completadas cuentan para los
//    hitos con el evento interno 'mission:completed' (payload { missionId, tags, mode:'touchdown' }); al bus se emite
//    'touchdown:missionCompleted' (no 'mission:completed', para no mover las misiones ni logros del clásico).
//  - Reclamar: oro/gemas/XP/cosméticos con ctx.rewards.grant; cofres con ctx.chests.add(…, {pendingIfFull:true}).
//    Nunca da trofeos de Touchdown (solo los partidos dan trofeos).
//  - Pizarra del entrenador (diaria): 5 preguntas con ctx.math.generate({context:'mission'}); con ≥ 4 aciertos queda
//    hecha hoy y da el «Bonus de jugada»: el próximo Cofre Touchdown que se está abriendo tarda un 50 % menos
//    (ctx.chests.applyTimeCut) o, si no hay ninguno, 15 gemas. Además se reparte la tabla td_coach_board.
//    Con menos aciertos se puede volver a intentar el mismo día.
import { matchesFilter, amountFor, pickSeeded } from './missions.js';
import { dayKey, weekKey, now as clockNow, msUntilNextDay } from '../core/time.js';
import { defaultTouchdownState } from './touchdown.js';

export const TD_MISSION_KIND_LABEL = { daily: 'Diarias', weekly: 'Semanales', milestone: 'Hitos' };
export const TD_COACH_DEFAULTS = { questions: 5, minCorrect: 4, context: 'mission', chestTimeCut: 0.5, gemsIfNoChest: 15, rewardTable: 'td_coach_board' };
/** Evento interno con el que las misiones completadas mueven los hitos. */
export const TD_INTERNAL_COMPLETED = 'mission:completed';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clone = (v) => JSON.parse(JSON.stringify(v));

/** Acepta content completo, content.touchdown ya construido o el JSON crudo. */
function tdOf(c) {
  if (!isObj(c)) return null;
  if (isObj(c.touchdown) && (c.touchdown.missions || c.touchdown.stadiums)) return c.touchdown;
  return c;
}

/** Lista de misiones de Touchdown (acepta {list} como en touchdown.json o un array). */
export function tdMissionDefs(td) {
  const t = tdOf(td);
  const m = t?.missions;
  const list = Array.isArray(m) ? m : (isObj(m) ? m.list || [] : []);
  return list.filter((d) => isObj(d) && d.id);
}
export function tdMissionById(td, id) { return tdMissionDefs(td).find((d) => d.id === id) || null; }
export function tdMissionCounts(td) {
  const t = tdOf(td) || {};
  const m = isObj(t.missions) ? t.missions : {};
  return {
    daily: Math.max(0, num(t.missionsConfig?.dailyCount ?? t.dailyCount ?? m.dailyCount, 3)),
    weekly: Math.max(0, num(t.missionsConfig?.weeklyCount ?? t.weeklyCount ?? m.weeklyCount, 2)),
  };
}
export function coachConfig(td) { return { ...TD_COACH_DEFAULTS, ...(tdOf(td)?.coachBoard || {}) }; }
/** Número de día (AAAAMMDD) a partir de un dayKey 'AAAA-MM-DD' (save.touchdown.coachBoard.day es numérico). */
export function dayNumber(dk) { return num(String(dk || '').replace(/\D/g, ''), 0); }

// ------------------------------------------------------------------ Lógica pura de misiones

/** Ids de las diarias y semanales de un día/semana (deterministas). */
export function pickTouchdownMissions(td, dk, wk) {
  const defs = tdMissionDefs(td);
  const { daily, weekly } = tdMissionCounts(td);
  return {
    daily: pickSeeded(defs.filter((d) => d.kind === 'daily').map((d) => d.id), daily, `td_daily:${dk}`),
    weekly: pickSeeded(defs.filter((d) => d.kind === 'weekly').map((d) => d.id), weekly, `td_weekly:${wk}`),
  };
}

/** Estado de misiones saneado (copia). Conserva claves desconocidas. */
export function normalizeMissionsState(m) {
  const src = isObj(m) ? clone(m) : {};
  const slot = (v) => ({ ...(isObj(v) ? v : {}), key: isObj(v) ? v.key ?? null : null, list: isObj(v) && Array.isArray(v.list) ? v.list.filter((e) => isObj(e) && e.id) : [] });
  return { ...src, daily: slot(src.daily), weekly: slot(src.weekly), milestone: isObj(src.milestone) ? src.milestone : {} };
}

/** Asegura la selección del día y de la semana. → { missions (nuevo), changed } */
export function refreshMissions(missions, td, { dk, wk }) {
  const m = normalizeMissionsState(missions);
  let changed = !isObj(missions) || !isObj(missions.milestone);
  const picks = (m.daily.key !== dk || m.weekly.key !== wk) ? pickTouchdownMissions(td, dk, wk) : null;
  if (m.daily.key !== dk) { m.daily = { key: dk, list: picks.daily.map((id) => ({ id, progress: 0, claimed: false })) }; changed = true; }
  if (m.weekly.key !== wk) { m.weekly = { key: wk, list: picks.weekly.map((id) => ({ id, progress: 0, claimed: false })) }; changed = true; }
  return { missions: m, changed };
}

/** Registro mutable de una misión dentro del estado (crea el del hito si falta). */
function slotOf(m, def) {
  if (!def) return null;
  if (def.kind === 'daily') return m.daily.list.find((e) => e.id === def.id) || null;
  if (def.kind === 'weekly') return m.weekly.list.find((e) => e.id === def.id) || null;
  if (def.kind === 'milestone') { m.milestone[def.id] ||= { progress: 0, claimed: false }; return m.milestone[def.id]; }
  return null;
}

/** Ids que siguen el progreso ahora (diarias y semanales elegidas + hitos). */
export function trackedIds(m, td) {
  return [...m.daily.list.map((e) => e.id), ...m.weekly.list.map((e) => e.id),
    ...tdMissionDefs(td).filter((d) => d.kind === 'milestone').map((d) => d.id)];
}

/**
 * Aplica un evento. Las misiones que se completan mueven a su vez los hitos (evento interno 'mission:completed').
 * → { missions (nuevo), completed: [def], changed }
 */
export function applyMissionEvent(missions, td, evt, payload = {}) {
  const m = normalizeMissionsState(missions);
  const completed = [];
  let changed = false;
  const queue = [[evt, payload || {}]];
  let guard = 0;
  while (queue.length && guard++ < 50) {
    const [e, p] = queue.shift();
    for (const id of trackedIds(m, td)) {
      const def = tdMissionById(td, id);
      if (!def || def.event !== e || !matchesFilter(def.filter, p, e)) continue;
      const amount = amountFor(def, p);
      if (!(amount > 0)) continue;
      const slot = slotOf(m, def);
      if (!slot || slot.claimed) continue;
      const target = Math.max(1, num(def.target, 1));
      const before = num(slot.progress);
      if (before >= target) continue;
      slot.progress = Math.min(target, before + amount);
      changed = true;
      if (slot.progress >= target) {
        completed.push(def);
        queue.push([TD_INTERNAL_COMPLETED, { missionId: def.id, tags: def.tags || [], mode: 'touchdown', kind: def.kind }]);
      }
    }
  }
  return { missions: m, completed, changed };
}

/** Filas para la pantalla. */
export function missionRows(missions, td) {
  const m = normalizeMissionsState(missions);
  const row = (def, st) => {
    const target = Math.max(1, num(def.target, 1));
    const progress = Math.min(target, num(st?.progress));
    return { def, kind: def.kind, progress, target, done: progress >= target, claimed: !!st?.claimed };
  };
  const pick = (list) => list.map((e) => { const d = tdMissionById(td, e.id); return d ? row(d, e) : null; }).filter(Boolean);
  return {
    daily: pick(m.daily.list), weekly: pick(m.weekly.list),
    milestone: tdMissionDefs(td).filter((d) => d.kind === 'milestone').map((d) => row(d, m.milestone[d.id])),
  };
}

/** Recompensa de misión sin trofeos y separada en cofres / resto. */
export function splitMissionReward(reward = {}) {
  const rest = { ...(isObj(reward) ? reward : {}) };
  delete rest.trophies; delete rest.tdTrophies;
  const chests = [rest.chest, ...(Array.isArray(rest.chests) ? rest.chests : [])].filter(Boolean);
  delete rest.chest; delete rest.chests;
  return { rest, chests };
}

// ------------------------------------------------------------------ Pizarra del entrenador (pura)

/** Estado de hoy de la Pizarra (si es de otro día, empieza de cero). */
export function coachBoardToday(cb, day) {
  const s = isObj(cb) ? cb : {};
  if (num(s.day) !== day) return { ...s, day, done: false, answered: 0, correct: 0, attempts: 0, bonus: null };
  return { ...s, day, done: !!s.done, answered: Math.max(0, num(s.answered)), correct: Math.max(0, num(s.correct)), attempts: Math.max(0, num(s.attempts)), bonus: s.bonus ?? null };
}

/**
 * Registra una respuesta. → { coachBoard, finished, success }. Al terminar las preguntas: con minCorrect aciertos queda
 * hecha; si no, se reinicia el intento (se puede repetir el mismo día). Si ya estaba hecha, no cambia nada.
 */
export function recordCoachAnswer(cb, correct, cfg, day) {
  const c = { ...TD_COACH_DEFAULTS, ...(cfg || {}) };
  const s = coachBoardToday(cb, day);
  if (s.done) return { coachBoard: s, finished: false, success: false, ignored: true };
  s.answered += 1;
  if (correct) s.correct += 1;
  if (s.answered < c.questions) return { coachBoard: s, finished: false, success: false };
  const success = s.correct >= c.minCorrect;
  const last = { answered: s.answered, correct: s.correct };
  s.attempts += 1;
  s.last = last;
  if (success) s.done = true;
  else { s.answered = 0; s.correct = 0; }
  return { coachBoard: s, finished: true, success, result: last };
}

/** Cofre Touchdown al que aplicar el recorte: el que se está abriendo y antes acabaría. entries = ctx.chests.list(). */
export function pickBonusChest(entries, tdChestIds) {
  const ids = new Set(tdChestIds || []);
  return (entries || [])
    .filter((e) => e && ids.has(e.chestId) && e.status !== 'ready' && num(e.remainingSec) > 0)
    .sort((a, b) => num(a.remainingSec) - num(b.remainingSec) || String(a.uid).localeCompare(String(b.uid)))[0] || null;
}

// ------------------------------------------------------------------ Sistema (ctx)

export function createTouchdownMissions(ctx) {
  const content = () => ctx.content || {};
  const td = () => content().touchdown || null;
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const keys = () => { const d = clockNow(); return { dk: dayKey(d), wk: weekKey(d) }; };
  const tdSave = () => ctx.store.get()?.touchdown || null;
  const listeners = [];

  /** Crea save.touchdown si aún no existe (nunca toca save.missions). */
  function ensureSlice(sv) {
    if (!isObj(sv.touchdown)) sv.touchdown = defaultTouchdownState(content());
    return sv.touchdown;
  }

  /** Garantiza la selección del día y la semana. → true si cambió algo. */
  function ensure() {
    if (!td()) return false;
    const k = keys();
    const r = refreshMissions(tdSave()?.missions, td(), k);
    if (!r.changed && isObj(tdSave())) return false;
    ctx.store.update((sv) => { ensureSlice(sv).missions = r.missions; }, { silent: true });
    return true;
  }

  function getActive() {
    ensure();
    return missionRows(tdSave()?.missions, td());
  }
  function all() { const a = getActive(); return [...a.daily, ...a.weekly, ...a.milestone]; }
  function claimableCount() { return all().filter((r) => r.done && !r.claimed).length; }

  function handle(evt, payload = {}) {
    if (!td()) return [];
    ensure();
    const r = applyMissionEvent(tdSave()?.missions, td(), evt, payload);
    if (!r.changed) return [];
    ctx.store.update((sv) => { ensureSlice(sv).missions = r.missions; });
    for (const def of r.completed) {
      emit('touchdown:missionCompleted', { missionId: def.id, kind: def.kind, tags: def.tags || [] });
      try { ctx.ui?.toast?.show?.(`¡Misión de Touchdown completada! ${def.title || ''}`.trim(), { icon: def.icon || '🏈', type: 'success' }); } catch { /* sin UI */ }
    }
    return r.completed;
  }

  function subscribe() {
    while (listeners.length) listeners.pop()?.();
    if (!ctx.bus?.on) return;
    const events = new Set(tdMissionDefs(td()).map((m) => m.event).filter(Boolean));
    events.delete(TD_INTERNAL_COMPLETED); // se mueve por dentro (las misiones clásicas no cuentan para los hitos de Touchdown)
    for (const evt of events) listeners.push(ctx.bus.on(evt, (p) => handle(evt, p || {})));
  }

  /** Reclama una misión completada. → resumen concedido | null */
  function claim(id) {
    if (!td()) return null;
    ensure();
    const def = tdMissionById(td(), id); if (!def) return null;
    let ok = false;
    ctx.store.update((sv) => {
      const t = ensureSlice(sv);
      const m = normalizeMissionsState(t.missions);
      const slot = slotOf(m, def);
      if (!slot || slot.claimed || num(slot.progress) < Math.max(1, num(def.target, 1))) return;
      slot.claimed = true; ok = true;
      t.missions = m;
    });
    if (!ok) return null;
    const { rest, chests } = splitMissionReward(def.reward);
    const source = `touchdown:mission:${id}`;
    let summary = null;
    try { summary = Object.keys(rest).length ? ctx.rewards?.grant?.(rest, source) || null : null; } catch (e) { console.warn('[touchdownMissions] grant', e); }
    summary = { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], ...(summary || {}) };
    summary.chests = [...(summary.chests || [])];
    for (const chestId of chests) {
      let res = false;
      try { res = ctx.chests?.add?.(chestId, source, { instant: false, pendingIfFull: true }); } catch (e) { console.warn('[touchdownMissions] chest', e); }
      if (res) summary.chests.push(chestId);
    }
    emit('touchdown:missionClaimed', { missionId: id, kind: def.kind });
    return summary;
  }

  function resetTimes(d = null) {
    const t = d ? new Date(d) : clockNow();
    const nextWeek = new Date(t); const dow = t.getDay() || 7; nextWeek.setDate(t.getDate() + (8 - dow)); nextWeek.setHours(0, 0, 0, 0);
    return { daily: msUntilNextDay(t), weekly: nextWeek - t };
  }

  // ---------------------------------------------------------------- Pizarra del entrenador
  const today = () => dayNumber(keys().dk);

  function coachState() {
    const cfg = coachConfig(td());
    const s = coachBoardToday(tdSave()?.coachBoard, today());
    return { ...s, questions: cfg.questions, minCorrect: cfg.minCorrect, left: s.done ? 0 : Math.max(0, cfg.questions - s.answered),
      title: cfg.title || 'Pizarra del entrenador', description: cfg.description || '', available: !!td() && !s.done };
  }

  /** Siguiente pregunta (null si ya está hecha hoy). Usa el sistema de matemáticas configurable (context 'mission'). */
  function coachQuestion(opts = {}) {
    if (!td() || coachState().done || !ctx.math?.generate) return null;
    const cfg = coachConfig(td());
    return ctx.math.generate({ ...opts, context: cfg.context || 'mission' });
  }

  function applyBonus(cfg) {
    const ids = (td()?.chests || []).map((c) => c.id);
    let entries = [];
    try { entries = ctx.chests?.list?.() || []; } catch { entries = []; }
    const chest = pickBonusChest(entries, ids);
    if (chest && ctx.chests?.applyTimeCut) {
      const seconds = ctx.chests.applyTimeCut(chest.uid, cfg.chestTimeCut);
      if (seconds > 0) return { type: 'chestCut', uid: chest.uid, chestId: chest.chestId, seconds, fraction: cfg.chestTimeCut };
    }
    const gems = Math.max(0, Math.round(num(cfg.gemsIfNoChest, 15)));
    if (ctx.rewards?.grant) ctx.rewards.grant({ gems }, 'touchdown:coachBoard', { modifiers: false });
    else ctx.wallet?.add?.({ gems }, 'touchdown:coachBoard');
    return { type: 'gems', gems };
  }

  /**
   * Responde una pregunta de la Pizarra. Con ctx.math.submit se registra como cualquier respuesta (emite math:answered,
   * que también mueve las misiones de multiplicaciones). → { correct, correctAnswer, state, finished, success, bonus, reward } | null
   */
  function coachAnswer(question, answer, ms = 0) {
    if (!td() || !question) return null;
    if (coachState().done) return null;
    const cfg = coachConfig(td());
    let res;
    if (ctx.math?.submit) res = ctx.math.submit(question, answer, ms);
    else { const correct = answer != null && answer !== '' && String(answer) === String(question.answer); res = { correct, correctAnswer: question.answer }; }
    const correct = !!res?.correct;
    const day = today();
    const r = recordCoachAnswer(tdSave()?.coachBoard, correct, cfg, day);
    let bonus = null; let reward = null;
    if (r.finished && r.success) {
      bonus = applyBonus(cfg);
      r.coachBoard.bonus = bonus;
      if (cfg.rewardTable && ctx.rewards?.rollTable && ctx.rewards?.grant) {
        try {
          const rw = splitMissionReward(ctx.rewards.rollTable(cfg.rewardTable) || {}).rest;
          delete rw.chestChance; delete rw.description;
          if (Object.keys(rw).length) reward = ctx.rewards.grant(rw, 'touchdown:coachBoard');
        } catch (e) { console.warn('[touchdownMissions] coach reward', e); }
      }
    }
    ctx.store.update((sv) => { ensureSlice(sv).coachBoard = r.coachBoard; });
    if (r.finished) emit('touchdown:coachBoard', { done: r.success, correct: r.result.correct, answered: r.result.answered, bonus });
    return { correct, correctAnswer: res?.correctAnswer ?? question.answer, state: coachState(), finished: r.finished, success: r.success, bonus, reward };
  }

  subscribe();
  ctx.bus?.on?.('app:ready', () => { ensure(); });
  if (typeof setInterval === 'function' && typeof window !== 'undefined') setInterval(() => { if (ensure()) emit('state:changed', {}); }, 60000);

  return {
    getActive, all, claim, claimableCount, ensure, handle, resetTimes, subscribe,
    def: (id) => tdMissionById(td(), id), KIND_LABEL: TD_MISSION_KIND_LABEL,
    coachBoard: { state: coachState, question: coachQuestion, answer: coachAnswer, config: () => coachConfig(td()) },
  };
}
