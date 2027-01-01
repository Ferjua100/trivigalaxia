// Logros: por estadística de la partida (stat + target) o por eventos del bus (event + filter + target).
import { getPath, matchesFilter, amountFor } from './missions.js';
import { exclaim, isExclusiveCard } from '../core/util.js';

export const TIERS = ['bronze', 'silver', 'gold', 'diamond'];
export const TIER_LABEL = { bronze: 'Bronce', silver: 'Plata', gold: 'Oro', diamond: 'Diamante' };

/**
 * Estadísticas DERIVADAS (1.1.0): se calculan con la partida + el contenido.
 *   cosmetics.ownedCount · cosmetics.ownedByType.<tipo> · cards.since_<x_y_z> · cards.categoryMinLevel.<categoría>
 * → número, o undefined si la ruta no es derivada.
 */
export function derivedStat(saveData, path, content = null) {
  const p = String(path || '');
  if (p === 'cosmetics.ownedCount' || p.startsWith('cosmetics.ownedByType.')) {
    const owned = new Set(saveData?.cosmetics?.owned || []);
    const list = content?.cosmetics;
    const type = p.startsWith('cosmetics.ownedByType.') ? p.slice('cosmetics.ownedByType.'.length) : null;
    if (!list) return type ? 0 : owned.size;
    return list.filter((c) => (!type || c.type === type) && (c.unlock?.type === 'default' || owned.has(c.id))).length;
  }
  if (p.startsWith('cards.since_')) {
    const since = p.slice('cards.since_'.length).replace(/_/g, '.');
    const byId = content?.cardsById || {};
    return Object.keys(saveData?.cards || {}).filter((id) => byId[id]?.since === since).length;
  }
  if (p.startsWith('cards.categoryMinLevel.')) {
    const cat = p.slice('cards.categoryMinLevel.'.length);
    // 3.3: una exclusiva del Camino Online que aún no se tiene no cuenta (no se puede conseguir jugando contra la IA).
    const defs = (content?.cards || []).filter((c) => c.category === cat && !c.token && !(isExclusiveCard(c) && !saveData?.cards?.[c.id]));
    if (!defs.length) return 0;
    let min = Infinity;
    for (const d of defs) min = Math.min(min, Number(saveData?.cards?.[d.id]?.level) || 0);
    return Number.isFinite(min) ? min : 0;
  }
  return undefined;
}

/** Valor de una estadística: número tal cual, array → longitud, objeto → nº de claves. content (opcional) para las derivadas. */
export function statValue(saveData, path, content = null) {
  const dv = derivedStat(saveData, path, content);
  if (dv !== undefined) return dv;
  const v = getPath(saveData, path);
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return v.length;
  if (v && typeof v === 'object') return Object.keys(v).length;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Progreso actual (sin tope) de un logro. */
export function achievementProgress(def, saveData, content = null) {
  if (def.stat) return statValue(saveData, def.stat, content);
  return saveData?.achievements?.[def.id]?.progress || 0;
}

/** Actualiza los contadores de combate de save.stats con el payload de battle:ended (pura sobre el objeto). */
export function bumpBattleStats(sv, p = {}) {
  sv.stats ||= {};
  const st = sv.stats;
  for (const k of ['threeCrownWins', 'perfectWins', 'winStreak', 'bestWinStreak', 'spellsCast']) st[k] = Number(st[k]) || 0;
  if (p.result === 'win') {
    if ((p.crowns || 0) >= 3) st.threeCrownWins++;
    if ((p.enemyCrowns || 0) === 0) st.perfectWins++;
    st.winStreak++;
    st.bestWinStreak = Math.max(st.bestWinStreak, st.winStreak);
  } else if (p.result) st.winStreak = 0;
  return st;
}

/** Valores iniciales de esos contadores a partir del historial (migración a 1.1.0; historial = últimas 50, más reciente primero). */
export function battleStatsFromHistory(history = []) {
  const h = Array.isArray(history) ? history : [];
  const wins = h.filter((b) => b?.result === 'win');
  let cur = 0; for (const b of h) { if (b?.result === 'win') cur++; else break; }
  let best = 0; let run = 0; for (const b of [...h].reverse()) { if (b?.result === 'win') { run++; best = Math.max(best, run); } else run = 0; }
  return { threeCrownWins: wins.filter((b) => (b.crowns || 0) >= 3).length, perfectWins: wins.filter((b) => (b.enemyCrowns || 0) === 0).length, winStreak: cur, bestWinStreak: best };
}

/** Estadísticas cuyo objetivo crece al añadir contenido (cartas nuevas): nunca se rellenan a la fuerza. */
const GROWING_STATS = new Set(['cards']);

export function createAchievements(ctx) {
  const content = () => ctx.content || {};
  const save = () => ctx.store.get();
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const defs = () => content().achievements || [];
  const def = (id) => content().achievementsById?.[id] || null;
  let ready = false;
  let timer = null;

  function entry(d) {
    const s = save();
    const st = s.achievements?.[d.id] || {};
    const target = Math.max(1, d.target || 1);
    const raw = achievementProgress(d, s, content());
    const unlocked = !!st.unlockedAt;
    // Un logro conseguido se queda conseguido (y reclamado), pero si su objetivo crece con el contenido (la colección:
    // 63 → 111 cartas en la 2.0) la barra enseña el progreso real (63/111), no un 111/111 que no es verdad.
    const grows = GROWING_STATS.has(d.stat);
    return { def: d, progress: Math.min(target, unlocked && !grows ? Math.max(raw, target) : raw), target, unlocked, unlockedAt: st.unlockedAt || null, claimed: !!st.claimed };
  }

  function list() { return defs().map(entry); }

  function summary() {
    const l = list();
    const byTier = {};
    for (const t of TIERS) byTier[t] = { unlocked: 0, total: 0 };
    for (const e of l) { const t = byTier[e.def.tier || 'bronze'] ||= { unlocked: 0, total: 0 }; t.total++; if (e.unlocked) t.unlocked++; }
    return { unlocked: l.filter((e) => e.unlocked).length, total: l.length, claimable: l.filter((e) => e.unlocked && !e.claimed).length, byTier };
  }

  function claimableCount() { return list().filter((e) => e.unlocked && !e.claimed).length; }

  /** Marca como desbloqueados los que ya cumplen su objetivo. */
  function check({ silent = false } = {}) {
    const s = save();
    const newly = [];
    for (const d of defs()) {
      if (s.achievements?.[d.id]?.unlockedAt) continue;
      if (achievementProgress(d, s, content()) >= Math.max(1, d.target || 1)) newly.push(d);
    }
    if (!newly.length) return [];
    const t = Date.now();
    ctx.store.update((sv) => {
      sv.achievements ||= {};
      for (const d of newly) { const a = (sv.achievements[d.id] ||= { progress: 0, claimed: false }); a.unlockedAt = t; }
    }, { silent: true });
    for (const d of newly) {
      emit('achievement:unlocked', { achievementId: d.id });
      if (!silent) {
        try { ctx.ui?.toast?.show?.(exclaim('Logro desbloqueado', d.title), { icon: d.icon || '🏅', type: 'reward', duration: 3200 }); } catch { /* sin UI */ }
        try { ctx.audio?.play?.('unlock'); } catch { /* sin audio */ }
      }
    }
    return newly.map((d) => d.id);
  }

  function scheduleCheck() {
    if (!ready || timer) return;
    timer = setTimeout(() => { timer = null; check(); }, 400);
  }

  function handle(evt, payload) {
    const s = save();
    const hits = defs().filter((d) => !d.stat && d.event === evt && !s.achievements?.[d.id]?.unlockedAt && matchesFilter(d.filter, payload, evt));
    if (!hits.length) return;
    ctx.store.update((sv) => {
      sv.achievements ||= {};
      for (const d of hits) {
        const a = (sv.achievements[d.id] ||= { progress: 0, claimed: false });
        a.progress = Math.min(Math.max(1, d.target || 1), (a.progress || 0) + amountFor(d, payload));
      }
    }, { silent: true });
    check();
  }

  function claim(id) {
    const d = def(id); if (!d) return null;
    let ok = false;
    ctx.store.update((sv) => {
      const a = sv.achievements?.[id];
      if (!a?.unlockedAt || a.claimed) return;
      a.claimed = true; ok = true;
    });
    if (!ok) return null;
    let sum = null;
    try { sum = ctx.rewards?.grant?.(d.reward || {}, `achievement:${id}`) || null; } catch (e) { console.warn('[achievements] grant', e); }
    emit('achievement:claimed', { achievementId: id });
    return sum || { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [] };
  }

  // ---- Estadísticas de combate nuevas (1.1.0) para los logros de títulos: 3 coronas, victorias perfectas, rachas, hechizos.
  ctx.bus?.on?.('battle:ended', (p = {}) => {
    ctx.store.update((sv) => { bumpBattleStats(sv, p); }, { silent: true });
  });
  ctx.bus?.on?.('battle:cardPlayed', (p = {}) => {
    const d = content().cardsById?.[p.cardId];
    if (p.category !== 'spell' && d?.type !== 'spell') return;
    ctx.store.update((sv) => { sv.stats ||= {}; sv.stats.spellsCast = (Number(sv.stats.spellsCast) || 0) + 1; }, { silent: true });
  });

  const events = new Set(defs().filter((d) => !d.stat && d.event).map((d) => d.event));
  for (const evt of events) ctx.bus?.on?.(evt, (p) => handle(evt, p || {}));
  ctx.bus?.on?.('state:changed', scheduleCheck);
  ctx.bus?.on?.('app:ready', () => { ready = true; check({ silent: true }); });

  return { list, claim, check, summary, claimableCount, def, TIER_LABEL };
}
