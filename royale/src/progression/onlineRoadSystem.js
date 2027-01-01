// ctx.onlineRoad — Caminos Online (design/online_road/SPEC.md): copas Online Clásico y Touchdown (save.online.roads) y sus
// caminos de premios (content/online_road.json). La lógica pura está en onlineRoad.js; aquí solo se guarda y se entregan premios:
//   - Clásico: ctx.rewards.grant (los cofres, como en el Camino de trofeos clásico);
//   - Touchdown: ctx.touchdown.deliver (sus cofres van al inventario con buzón si está lleno, nunca se pierden).
// El ÚNICO sitio que cambia las copas por una partida es recordResult (lo llama onlineBattle.js una vez por partida con copas);
// el abandono lo cobra penalizeAbandon (desde settleOnlinePending). processBattleResult y finishMatch NO las tocan.
// Eventos: onlineRoad:trophies { mode, before, after, delta, protected } · onlineRoad:claimed { mode, stepId, trophies } ·
//          onlineRoad:season { season, reset }.
import {
  ONLINE_ROAD_MODES, normalizeOnlineRoads, onlineTrophyRules, applyOnlineRoadResult, onlineRoadState, claimOnlineRoadStep, onlineRoadSteps,
  applySeason as applySeasonPure, defaultOnlineRoads,
} from './onlineRoad.js';
import { normalizeOnline } from './onlineStats.js';

const OFFSET_KEY = 'mr_server_offset';
function readOffset() {
  try { const n = Number(globalThis.localStorage?.getItem?.(OFFSET_KEY)); return Number.isFinite(n) && Math.abs(n) < 7 * 86400000 ? n : 0; } catch { return 0; }
}
const modeOf = (m) => (m === 'touchdown' ? 'touchdown' : 'classic');
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const emptySum = () => ({ gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], convertedChests: [], pendingChests: [], chestsPending: 0 });

function mergeSum(a, b) {
  if (!b) return a;
  a.gold += num(b.gold); a.gems += num(b.gems); a.xp += num(b.xp);
  for (const k of ['cards', 'chests', 'cosmetics', 'cosmeticItems', 'cosmeticDuplicates', 'convertedChests', 'pendingChests']) if (Array.isArray(b[k])) a[k].push(...b[k]);
  a.chestsPending += num(b.chestsPending) + (Array.isArray(b.pendingChests) ? b.pendingChests.length : 0);
  return a;
}

export function createOnlineRoad(ctx) {
  const content = () => ctx.content || {};
  const emit = (e, p) => { try { ctx.bus?.emit?.(e, p); } catch { /* nada */ } };
  const save = () => { try { ctx.store.saveNow?.(); } catch { /* nada */ } };
  const roads = () => normalizeOnlineRoads(ctx.store.get()?.online?.roads);
  const write = (rs) => ctx.store.update((s) => { s.online = normalizeOnline(s.online); s.online.roads = normalizeOnlineRoads(rs); });
  const rules = () => onlineTrophyRules(content());

  // Reloj del SERVIDOR para updatedAt: se compara con meta.season (hora del servidor), así un reloj del dispositivo adelantado
  // o atrasado no decide si «Empezar curso nuevo» pone las copas a 0. Quien tiene sesión pasa fb.serverNow() (o llama a
  // syncClock); sin sesión (p. ej. al arrancar) se usa la última diferencia conocida (guardada fuera de la partida).
  let serverOffset = readOffset();
  function syncClock(serverNow) {
    const n = Number(serverNow);
    if (!Number.isFinite(n) || n <= 0) return;
    serverOffset = n - Date.now();
    try { globalThis.localStorage?.setItem?.(OFFSET_KEY, String(Math.round(serverOffset))); } catch { /* nada */ }
  }
  function clock(now) {
    const n = Number(now);
    if (now != null && Number.isFinite(n) && n > 0) { syncClock(n); return n; }
    return Date.now() + serverOffset;
  }

  /**
   * 3.3 (design/online_road/CARDS_SPEC.md): cartas exclusivas de pasos YA reclamados del Camino Online Clásico que el jugador
   * aún no tiene (p. ej. los reclamó antes de esta actualización) → se le dan ahora por el camino normal de «carta nueva»
   * (ctx.cards.unlock → card:unlocked). Idempotente y solo añade: nunca quita nada. → [ids concedidos]
   */
  function syncExclusiveCards() {
    if (!ctx.cards?.unlock || !ctx.cards?.isOwned) return [];
    const claimed = new Set(roads().classic.claimed);
    if (!claimed.size) return [];
    const out = [];
    for (const st of onlineRoadSteps(content(), 'classic')) {
      const id = st.reward?.card;
      if (!id || !claimed.has(st.id) || !content().cardsById?.[id] || ctx.cards.isOwned(id)) continue;
      try { if (ctx.cards.unlock(id)) out.push(id); } catch (e) { console.warn('[onlineRoad] carta exclusiva', e); }
    }
    if (out.length) save();
    return out;
  }
  // Al arrancar (después de instalar las celebraciones, para que salga el aviso de «¡Carta nueva!»).
  try { ctx.bus?.on?.('app:ready', () => syncExclusiveCards()); } catch { /* nada */ }

  function trophies(mode) { return roads()[modeOf(mode)].trophies; }
  function best(mode) { return roads()[modeOf(mode)].best; }
  function state(mode) {
    if (modeOf(mode) === 'classic') syncExclusiveCards();
    return onlineRoadState(roads(), modeOf(mode), content());
  }
  function claimableCount(mode) {
    if (mode) return state(mode).claimableCount;
    return ONLINE_ROAD_MODES.reduce((n, m) => n + state(m).claimableCount, 0);
  }

  /** Entrega el premio de un paso. Clásico: ctx.rewards.grant; Touchdown: ctx.touchdown.deliver (cofres con buzón). */
  function deliver(mode, reward, source) {
    if (mode === 'touchdown' && ctx.touchdown?.deliver) return ctx.touchdown.deliver(reward, source);
    try { return ctx.rewards?.grant?.(reward, source) || null; } catch (e) { console.warn('[onlineRoad] grant', e); return null; }
  }

  /**
   * Reclama un paso (una sola vez). → resumen concedido (para showRewardModal) + { mode, stepId, trophies } | null si no se puede.
   */
  function claim(mode, stepId) {
    const m = modeOf(mode);
    let r;
    try { r = claimOnlineRoadStep(roads(), m, stepId, content()); } catch { return null; }
    write(r.roads);
    const sum = mergeSum(emptySum(), deliver(m, { ...(r.step.reward || {}) }, `${m === 'touchdown' ? 'onlineTdRoad' : 'onlineRoad'}:${r.step.id}`));
    sum.mode = m; sum.stepId = r.step.id; sum.trophies = num(r.step.trophies);
    emit('onlineRoad:claimed', { mode: m, stepId: r.step.id, trophies: sum.trophies });
    save();
    return sum;
  }
  /** Reclama todos los pasos disponibles de una modalidad. → resumen combinado (steps: ids) */
  function claimAll(mode) {
    const m = modeOf(mode);
    const total = { ...emptySum(), mode: m, steps: [] };
    for (const st of state(m).steps.filter((x) => x.claimable)) {
      const s = claim(m, st.id);
      if (s) { mergeSum(total, s); total.steps.push(st.id); }
    }
    return total;
  }

  function applyResult(mode, result, now) {
    const m = modeOf(mode);
    const r = applyOnlineRoadResult(roads(), m, result, rules(), clock(now));
    write(r.roads);
    const out = { mode: m, before: r.before, after: r.after, delta: r.delta, protected: r.protected };
    emit('onlineRoad:trophies', out);
    save();
    return out;
  }
  /**
   * Resultado de una partida online CON copas ('win' | 'lose' | 'draw'). now = hora del servidor (fb.serverNow()), opcional.
   * → { mode, before, after, delta, protected }
   */
  function recordResult(mode, result, now = null) { return applyResult(mode, result === 'win' || result === 'lose' ? result : 'draw', now); }
  /** Abandono / conexión perdida en una partida con copas: como una derrota (misma protección). now: como en recordResult. */
  function penalizeAbandon(mode, now = null) { return applyResult(mode, 'lose', now); }

  /** Curso nuevo del profe (classes/$code/meta.season). → { reset } */
  function applySeason(season) {
    const before = roads();
    const r = applySeasonPure(before, season);
    if (r.roads.season !== before.season || r.reset) {
      write(r.roads);
      emit('onlineRoad:season', { season: r.roads.season, reset: r.reset });
      if (r.reset) for (const m of ONLINE_ROAD_MODES) emit('onlineRoad:trophies', { mode: m, before: before[m].trophies, after: 0, delta: -before[m].trophies, protected: false, season: true });
      save();
    }
    return { reset: r.reset };
  }

  /** Solo para pruebas: copas y premios cobrados de este dispositivo a cero. */
  function resetLocal() { write(defaultOnlineRoads()); }

  return { modes: ONLINE_ROAD_MODES, trophies, best, state, syncExclusiveCards, claim, claimAll, claimableCount, recordResult, penalizeAbandon, applySeason, syncClock, serverNow: () => clock(null), resetLocal, rules };
}
