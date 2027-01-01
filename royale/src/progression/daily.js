// Desafíos diarios: 3 cada día, elegidos de forma determinista con la fecha como semilla.
// Fuentes: game_modes.json → daily.rules.challengePool + desafíos generados (entrenamiento de una tabla, jefe de arena).
import { createRng } from '../core/rng.js';
import { dayKey, msUntilNextDay } from '../core/time.js';
import { tablesOf } from './missions.js';
import { exclaim } from '../core/util.js';

const DIFF_RANK = { easy: 0, normal: 1, hard: 2 };
const TRAIN_TABLES = [2, 3, 4, 5, 6, 7, 8, 9];
const TRAIN_TARGET = 15;

/** Día anterior a una clave AAAA-MM-DD. */
export function prevDayKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d); dt.setDate(dt.getDate() - 1);
  return dayKey(dt);
}

/** Tipo de lanzamiento / seguimiento de un desafío. */
export function challengeType(def) {
  if (!def) return null;
  if (def.kind === 'training') return 'training';
  if (def.kind === 'boss') return 'boss';
  if (def.kind === 'battle') return def.params?.modeId === 'survival' ? 'survival' : 'battle';
  if (def.params?.modeId) return 'challenge';
  return 'quiz';
}

/** Desafíos generados por código a partir de su id (estables: el id codifica los parámetros). */
export function builtinChallenge(id, content = {}) {
  let m = /^dc_train_(\d+)$/.exec(id || '');
  if (m) {
    const t = Number(m[1]);
    return { id, kind: 'training', title: `Entrena la tabla del ${t}`, description: `Resuelve ${TRAIN_TARGET} multiplicaciones de la tabla del ${t} en Entrenamiento.`,
      icon: '🎯', params: { table: t, target: TRAIN_TARGET }, reward: { gold: 60, xp: 30 } };
  }
  m = /^dc_boss_(.+)$/.exec(id || '');
  if (m) {
    const arena = content.arenasById?.[m[1]];
    const boss = arena ? content.bossesById?.[arena.boss] : null;
    if (!arena || !boss) return null;
    return { id, kind: 'boss', title: `Derrota a ${boss.name}`, description: `Derrota al jefe de ${arena.name}.`, icon: boss.emoji || '👑',
      params: { modeId: 'boss', arenaId: arena.id, bossId: boss.id, difficulty: 'normal' }, reward: { gold: 120, gems: 4 } };
  }
  return null;
}

/** Candidatos disponibles hoy (según nivel y arenas). */
export function candidatePool(content = {}, { level = 1, unlockedArenas = [], seed = 'x' } = {}) {
  const modes = content.modesById || {};
  const modeOk = (id) => !id || !modes[id] || (modes[id].unlock?.playerLevel || 1) <= level;
  const pool = (modes.daily?.rules?.challengePool || []).filter((c) => modeOk(c.params?.modeId));
  const rng = createRng(`builtin:${seed}`);
  pool.push(builtinChallenge(`dc_train_${rng.pick(TRAIN_TABLES)}`, content));
  if (modeOk('boss')) {
    const withBoss = (content.arenas || []).filter((a) => unlockedArenas.includes(a.id) && content.bossesById?.[a.boss]);
    if (withBoss.length) { const b = builtinChallenge(`dc_boss_${rng.pick(withBoss).id}`, content); if (b) pool.push(b); }
  }
  return pool.filter(Boolean);
}

/** Elige `count` desafíos con mezcla: uno de batalla, uno de mates y el resto de cualquiera. → [ids] */
export function selectChallenges(pool, count = 3, seed = 'x') {
  const rng = createRng(`daily:${seed}`);
  const sorted = [...pool].sort((a, b) => (a.id < b.id ? -1 : 1));
  const isBattle = (c) => c.kind === 'battle' || c.kind === 'boss';
  const picked = [];
  const take = (list) => { const l = list.filter((c) => !picked.includes(c)); if (l.length) picked.push(rng.pick(l)); };
  take(sorted.filter((c) => !isBattle(c)));
  take(sorted.filter(isBattle));
  while (picked.length < count && picked.length < sorted.length) take(sorted);
  return picked.slice(0, count).map((c) => c.id);
}

/** Racha tras completar hoy todos: consecutiva si el último día completo fue ayer. */
export function nextStreak(prev = 0, lastAllKey = null, today) {
  if (lastAllKey === today) return prev;
  return lastAllKey === prevDayKey(today) ? prev + 1 : 1;
}

/** Racha vigente (se rompe si no se completó ayer ni hoy). */
export function currentStreak(d = {}, today) {
  if (!d.lastAllKey) return 0;
  return d.lastAllKey === today || d.lastAllKey === prevDayKey(today) ? d.streak || 0 : 0;
}

export function mergeSummaries(a, b) {
  if (!a) return b; if (!b) return a;
  const out = { ...a };
  for (const k of ['gold', 'gems', 'xp', 'trophies']) out[k] = (a[k] || 0) + (b[k] || 0);
  for (const k of ['cards', 'chests', 'cosmetics']) out[k] = [...(a[k] || []), ...(b[k] || [])];
  return out;
}

export function createDaily(ctx) {
  const content = () => ctx.content || {};
  const save = () => ctx.store.get();
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const rules = () => content().modesById?.daily?.rules || {};

  function def(id) {
    return (rules().challengePool || []).find((c) => c.id === id) || builtinChallenge(id, content());
  }

  function ensure() {
    const today = dayKey();
    const d = save().daily || {};
    if (d.key === today && Array.isArray(d.list) && d.list.length) return false;
    const s = save();
    const pool = candidatePool(content(), { level: s.profile?.level || 1, unlockedArenas: s.arenas?.unlocked || [], seed: today });
    const list = selectChallenges(pool, rules().challengesPerDay || 3, today);
    ctx.store.update((sv) => {
      const old = sv.daily || {};
      sv.daily = { key: today, list, completed: [], progress: {}, bonusClaimed: false, streak: old.streak || 0, lastAllKey: old.lastAllKey || null, totalCompleted: old.totalCompleted || 0 };
    }, { silent: true });
    return true;
  }

  function getChallenges() {
    ensure();
    const d = save().daily;
    return d.list.map((id) => {
      const cd = def(id);
      if (!cd) return null;
      const target = cd.kind === 'training' ? cd.params.target : 1;
      const done = d.completed.includes(id);
      return { id, def: cd, done, type: challengeType(cd), progress: done ? target : Math.min(target, d.progress?.[id] || 0), target };
    }).filter(Boolean);
  }

  function allDone() { const l = getChallenges(); return l.length > 0 && l.every((c) => c.done); }
  function streak() { ensure(); return currentStreak(save().daily, dayKey()); }
  function bonus() { return rules().allCompleteBonus || null; }
  function bonusClaimed() { ensure(); return !!save().daily.bonusClaimed; }

  /** ¿La puntuación basta para el desafío? (score opcional) */
  function scoreOk(cd, score) {
    if (score == null) return true;
    const p = cd.params || {};
    if (p.targetWave) return score >= p.targetWave;
    if (cd.kind === 'math' && p.minCorrect) return score >= p.minCorrect;
    return true;
  }

  /** Completa un desafío de hoy. Concede su premio + tabla daily_complete (+ bonus si son los 3). → resumen | null */
  function complete(id, score) {
    ensure();
    const d = save().daily;
    if (!d.list.includes(id) || d.completed.includes(id)) return null;
    const cd = def(id); if (!cd) return null;
    if (!scoreOk(cd, score)) return null;
    const today = dayKey();
    let all = false;
    ctx.store.update((sv) => {
      sv.daily.completed = [...sv.daily.completed, id];
      sv.daily.totalCompleted = (sv.daily.totalCompleted || 0) + 1;
      if (sv.daily.list.every((x) => sv.daily.completed.includes(x)) && !sv.daily.bonusClaimed) {
        all = true;
        sv.daily.bonusClaimed = true;
        sv.daily.streak = nextStreak(sv.daily.streak || 0, sv.daily.lastAllKey, today);
        sv.daily.lastAllKey = today;
      }
    });
    let sum = null;
    const grant = (rw, src) => { try { return ctx.rewards?.grant?.(rw, src) || null; } catch (e) { console.warn('[daily] grant', e); return null; } };
    if (cd.reward) sum = mergeSummaries(sum, grant(cd.reward, `daily:${id}`));
    const tableId = content().modesById?.daily?.rewards?.complete?.table || 'daily_complete';
    let tableReward = null;
    try { tableReward = ctx.rewards?.rollTable?.(tableId, { arenaId: ctx.arenas?.current?.()?.id }); } catch { /* nada */ }
    if (tableReward && Object.keys(tableReward).length) sum = mergeSummaries(sum, grant(tableReward, 'daily:complete'));
    if (all && bonus()) { sum = mergeSummaries(sum, grant(bonus(), 'daily:allComplete')); }
    if (sum) sum.dailyAll = all;
    emit('daily:completed', { challengeId: id, score: score ?? null, all });
    try { ctx.ui?.toast?.show?.(all ? '¡Has completado los 3 desafíos de hoy!' : exclaim('Desafío completado', cd.title), { icon: all ? '🏆' : (cd.icon || '🌟'), type: 'reward', duration: 3200 }); } catch { /* sin UI */ }
    return sum || { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], dailyAll: all };
  }

  /** Parámetros de navegación para jugar un desafío. → { screen, params } | { quiz: true } */
  function launch(id) {
    const cd = def(id); if (!cd) return null;
    const p = cd.params || {};
    const arenaId = p.arenaId || ctx.arenas?.current?.()?.id;
    switch (challengeType(cd)) {
      case 'training': return { screen: 'training', params: { table: p.table, dailyId: id } };
      case 'challenge': return { screen: 'mathChallenge', params: { modeId: p.modeId, dailyId: id } };
      case 'boss': return { screen: 'battle', params: { modeId: 'boss', arenaId, bossId: p.bossId, difficulty: p.difficulty || 'normal', dailyId: id, onFinishRoute: 'daily' } };
      case 'battle': case 'survival':
        return { screen: 'battle', params: { modeId: p.modeId || 'classic', arenaId, difficulty: p.difficulty || 'normal', modifiers: p.modifiers || undefined, targetWave: p.targetWave || undefined, dailyId: id, onFinishRoute: 'daily' } };
      default: return { quiz: true, params: { context: 'daily', questions: p.questions || 10, minCorrect: p.minCorrect ?? p.questions ?? 8, table: p.table, totalTime: p.totalTime, weakOnly: !!p.weakOnly } };
    }
  }

  // ---- Seguimiento por eventos (cuenta aunque no se lance desde la pantalla de desafíos)
  function pending() { ensure(); const d = save().daily; return d.list.filter((x) => !d.completed.includes(x)).map((x) => def(x)).filter(Boolean); }

  ctx.bus?.on?.('battle:won', (p = {}) => {
    for (const cd of pending()) {
      const t = challengeType(cd); const q = cd.params || {};
      if (t === 'battle' && (q.modeId || 'classic') === p.modeId && !q.modifiers && (DIFF_RANK[p.difficulty] ?? 1) >= (DIFF_RANK[q.difficulty] ?? 0)) ctx.daily.complete(cd.id);
    }
  });
  ctx.bus?.on?.('battle:ended', (p = {}) => {
    for (const cd of pending()) if (challengeType(cd) === 'survival' && p.modeId === 'survival' && (p.wave || 0) >= (cd.params?.targetWave || 1)) ctx.daily.complete(cd.id, p.wave);
  });
  // Diferido: si el combate se lanzó desde aquí, battleResults lo completa (con dailyId) y muestra el premio.
  ctx.bus?.on?.('boss:defeated', (p = {}) => {
    const run = () => { for (const cd of pending()) if (challengeType(cd) === 'boss' && (cd.params?.bossId === p.bossId || cd.params?.arenaId === p.arenaId)) ctx.daily.complete(cd.id); };
    if (typeof setTimeout === 'function') setTimeout(run, 0); else run();
  });
  ctx.bus?.on?.('challenge:completed', (p = {}) => {
    for (const cd of pending()) if (challengeType(cd) === 'challenge' && cd.params?.modeId === p.challengeId) ctx.daily.complete(cd.id, p.score);
  });
  ctx.bus?.on?.('math:answered', (p = {}) => {
    if (!p.correct || p.context !== 'training') return;
    const tabs = tablesOf(p);
    for (const cd of pending()) {
      if (cd.kind !== 'training' || !tabs.has(Number(cd.params.table))) continue;
      let reached = false;
      ctx.store.update((sv) => {
        sv.daily.progress ||= {};
        const v = (sv.daily.progress[cd.id] || 0) + 1;
        sv.daily.progress[cd.id] = v;
        reached = v >= cd.params.target;
      }, { silent: true });
      if (reached) ctx.daily.complete(cd.id);
    }
  });
  ctx.bus?.on?.('app:ready', () => { ensure(); });

  /** Premio total que se recibirá al completar un desafío: el suyo + la tabla daily_complete (rangos). */
  function rewardPreview(id) {
    const cd = def(id); if (!cd) return null;
    const out = { ...(cd.reward || {}) };
    const tableId = content().modesById?.daily?.rewards?.complete?.table || 'daily_complete';
    const t = content().rewards?.tables?.[tableId];
    if (t) {
      const asRange = (v) => (Array.isArray(v) ? [Number(v[0]) || 0, Number(v[1] ?? v[0]) || 0] : [Number(v) || 0, Number(v) || 0]);
      for (const k of ['gold', 'gems', 'xp']) {
        if (t[k] == null) continue;
        const [a1, b1] = asRange(out[k] || 0); const [a2, b2] = asRange(t[k]);
        const r = [a1 + a2, b1 + b2];
        if (r[1] > 0) out[k] = r[0] === r[1] ? r[0] : r;
      }
    }
    return out;
  }

  return { rewardPreview, getChallenges, complete, launch, def, streak, allDone, bonus, bonusClaimed, ensure, msUntilReset: () => msUntilNextDay(), totalCompleted: () => save().daily?.totalCompleted || 0 };
}
