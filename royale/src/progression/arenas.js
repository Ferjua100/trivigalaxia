// Arenas: trofeos, desbloqueo por umbral, jefes derrotados, Carrera de arenas y camino de trofeos.
import { effectiveFloor } from '../battle/ladder.js';

/** Ids de arenas que deberían estar desbloqueadas con estos trofeos (nunca se vuelven a bloquear). */
export function arenasForTrophies(arenas = [], trophies = 0) {
  return arenas.filter((a) => (a.trophiesRequired || 0) <= trophies).map((a) => a.id);
}

/**
 * Estado de los hitos del camino de trofeos (puro). best = récord de trofeos; claimed = [trofeos de hitos reclamados].
 * isOwned(id): para los cosméticos EXCLUSIVOS (reward.cosmetics) añadidos en 1.1.0 a hitos antiguos: si el hito ya se
 * reclamó antes de la actualización, queda «listo para reclamar» solo esos cosméticos (bonusOnly) — nadie los pierde.
 * → [{ index, trophies, reward, arena, reached, claimed, claimable, bonusOnly, exclusive, existing, cosmetics: [ids], exclusiveCosmetics: [ids],
 *      pendingCosmetics: [ids], segment (tramo de 1.000: 0, 1, …) }]
 */
export function roadState(road = [], best = 0, claimed = [], isOwned = () => false) {
  const set = new Set(claimed);
  return road.map((m, index) => {
    const t = m.trophies || 0;
    const reached = best >= t;
    const reward = m.reward || {};
    const exclusiveCosmetics = [...(reward.cosmetics || [])];
    const cosmetics = [...new Set([reward.cosmetic, ...exclusiveCosmetics].filter(Boolean))];
    const isClaimed = set.has(m.trophies);
    const pendingCosmetics = isClaimed && reached ? exclusiveCosmetics.filter((id) => !isOwned(id)) : [];
    const bonusOnly = isClaimed && pendingCosmetics.length > 0;
    return { index, trophies: t, reward, arena: m.arena || null, reached, claimed: isClaimed && !bonusOnly, claimable: reached && (!isClaimed || bonusOnly), bonusOnly,
      exclusive: !!m.exclusive || exclusiveCosmetics.length > 0, existing: m.existing !== false, cosmetics, exclusiveCosmetics, pendingCosmetics, segment: Math.floor(t / 1000) };
  });
}

export function createArenas(ctx) {
  const content = () => ctx.content || {};
  const save = () => ctx.store.get();
  const emit = (e, p) => ctx.bus?.emit?.(e, p);

  function list() { return content().arenas || []; }
  function def(id) { return content().arenasById?.[id] || null; }
  function unlockedIds() { return save().arenas?.unlocked || []; }
  function isUnlocked(id) { return unlockedIds().includes(id); }
  function current() {
    const un = list().filter((a) => isUnlocked(a.id));
    return un[un.length - 1] || list()[0] || null;
  }
  function trophies() { return save().trophies || 0; }
  function bestTrophies() { return Math.max(save().arenas?.bestTrophies || 0, trophies()); }
  function nextArena() { return list().find((a) => !isUnlocked(a.id)) || null; }
  /** Suelo de la Subida de trofeos: nunca se baja del umbral de la arena más alta alcanzada. */
  function trophyFloor() {
    let f = 0;
    for (const a of list()) if (isUnlocked(a.id)) f = Math.max(f, a.trophiesRequired || 0);
    // Partidas migradas con trofeos por debajo del suelo: el suelo es el de la arena de sus trofeos (ver ladder.effectiveFloor).
    return effectiveFloor(list(), Math.max(f, Number(save().arenas?.floor) || 0), trophies());
  }

  function progress(id) {
    const p = save().arenas?.progress?.[id] || {};
    return { bossDefeated: !!p.bossDefeated, raceStage: p.raceStage || 0, wins: p.wins || 0, raceCompletions: p.raceCompletions || 0 };
  }

  function ensureProgress(s, id) {
    s.arenas ||= { unlocked: [], progress: {} };
    s.arenas.progress ||= {};
    return (s.arenas.progress[id] ||= { bossDefeated: false, raceStage: 0, wins: 0 });
  }

  /** Desbloquea las arenas que correspondan a los trofeos actuales. → [ids nuevos] */
  function syncUnlocks() {
    // 2.0 (migración 6 → 7): arenas que la migración ya añadió a «unlocked» con los umbrales nuevos → avisar como cualquier
    // arena nueva (sus cartas ya no se regalan: salen en cofres). La celebración ya está en justUnlocked.
    const pending = (save().arenas?.pendingCardSync || []).filter((id) => def(id));
    if ((save().arenas?.pendingCardSync || []).length) {
      // pendingCelebrations: la ventana «¡Nueva arena!» de cada una sigue pendiente hasta que se enseña (aunque se recargue).
      ctx.store.update((s) => { s.arenas.pendingCardSync = []; s.arenas.pendingCelebrations = [...new Set([...(s.arenas.pendingCelebrations || []), ...pending])]; });
      for (const id of pending) {
        // (desde 4.x las cartas de una arena NO se regalan al llegar: solo pueden salir en cofres y recompensas)
        emit('arena:unlocked', { arenaId: id, migrated: true });
      }
    }
    const should = arenasForTrophies(list(), bestTrophies());
    const fresh = should.filter((id) => !isUnlocked(id));
    if (!fresh.length) return [];
    ctx.store.update((s) => {
      s.arenas ||= { unlocked: [], progress: {} };
      s.arenas.unlocked = [...new Set([...(s.arenas.unlocked || []), ...fresh])];
      s.arenas.justUnlocked = [...new Set([...(s.arenas.justUnlocked || []), ...fresh])];
    });
    for (const id of fresh) {
      // Las cartas de la arena NO se regalan al llegar (petición de la profe): desde ahora pueden salir en cofres, en la tienda
      // y en recompensas (cards.unlockedAvailable cuenta las arenas desbloqueadas). Las que ya se tenían no se tocan.
      emit('arena:unlocked', { arenaId: id });
      // Sin aviso aparte: la pantalla de resultados y la ventana «¡Nueva arena!» ya lo celebran (con sus cartas).
    }
    return fresh;
  }

  function addTrophies(delta) {
    const d = Math.round(Number(delta) || 0);
    const before = trophies();
    const after = Math.max(0, before + d);
    ctx.store.update((s) => {
      s.trophies = after;
      s.arenas ||= { unlocked: [], progress: {} };
      s.arenas.bestTrophies = Math.max(s.arenas.bestTrophies || 0, after);
    });
    emit('trophies:changed', { trophies: after, delta: after - before });
    const newArenas = syncUnlocks();
    return { newArenas, trophies: after, delta: after - before };
  }

  function markBossDefeated(id) {
    if (!def(id)) return false;
    const was = progress(id).bossDefeated;
    ctx.store.update((s) => { ensureProgress(s, id).bossDefeated = true; });
    return !was;
  }

  function raceStages(id) { return def(id)?.race?.stages || []; }
  function raceStage(id) { return Math.min(progress(id).raceStage, raceStages(id).length); }
  function raceComplete(id) { const n = raceStages(id).length; return n > 0 && raceStage(id) >= n; }

  /** Avanza una etapa (al ganar la etapa actual). → nº de etapas completadas */
  function advanceRace(id) {
    const total = raceStages(id).length;
    let stage = raceStage(id);
    if (!total || stage >= total) return stage;
    stage += 1;
    ctx.store.update((s) => {
      const p = ensureProgress(s, id);
      p.raceStage = stage;
      if (stage >= total) p.raceCompletions = (p.raceCompletions || 0) + 1;
    });
    emit('race:advanced', { arenaId: id, stage, total });
    if (stage >= total) emit('race:completed', { arenaId: id });
    return stage;
  }

  /** Vuelve a empezar una carrera ya completada. */
  function resetRace(id) {
    if (!raceComplete(id)) return false;
    ctx.store.update((s) => { ensureProgress(s, id).raceStage = 0; });
    return true;
  }

  // ---- Camino de trofeos
  function road() { return roadState(content().progression?.trophyRoad || [], bestTrophies(), save().arenas?.roadClaimed || [], (id) => !!ctx.cosmetics?.isOwned?.(id)); }
  /**
   * Reclama un hito (manual, como siempre; retroactivo: cuenta el récord bestTrophies, también por encima de la última arena).
   * Hito ya reclamado antes de 1.1.0 con cosméticos exclusivos nuevos → solo entrega esos cosméticos (bonusOnly).
   * → GrantedSummary + { trophies, bonusOnly } | null
   */
  function claimRoad(index) {
    const m = road()[index];
    if (!m || !m.claimable) return null;
    const reward = m.bonusOnly ? { cosmetics: m.pendingCosmetics } : m.reward;
    ctx.store.update((s) => { s.arenas ||= { unlocked: [], progress: {} }; s.arenas.roadClaimed = [...new Set([...(s.arenas.roadClaimed || []), m.trophies])]; });
    let sum = null;
    try { sum = ctx.rewards?.grant?.(reward, `trophyRoad:${m.trophies}`) || null; } catch (e) { console.warn('[arenas] road', e); }
    // Con un evento activo (p. ej. oro ×1,25) el hito paga más que su valor base: se guarda lo recibido de verdad para que
    // la tarjeta del hito reclamado enseñe lo que se cobró (no el valor base).
    if (sum && !m.bonusOnly) {
      const got = {};
      for (const k of ['gold', 'gems', 'xp']) if (typeof reward?.[k] === 'number' && Number(sum[k]) > reward[k]) got[k] = Number(sum[k]);
      if (Object.keys(got).length) ctx.store.update((s) => { s.arenas.roadGot = { ...(s.arenas.roadGot || {}), [m.trophies]: got }; });
    }
    emit('trophyRoad:claimed', { trophies: m.trophies, bonusOnly: m.bonusOnly, cosmetics: m.bonusOnly ? m.pendingCosmetics : m.cosmetics });
    return { ...(sum || { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], cosmeticItems: [] }), trophies: m.trophies, bonusOnly: m.bonusOnly };
  }
  function roadClaimableCount() { return road().filter((m) => m.claimable).length; }
  /** Barra de progreso del camino: { best, prev, next (hito o null), pct (0..1 hacia el siguiente), last, done, segment } */
  function roadProgress() {
    const r = road(); const best = bestTrophies();
    const next = r.find((m) => !m.reached) || null;
    const prevM = [...r].reverse().find((m) => m.reached);
    const prev = prevM ? prevM.trophies : 0;
    const last = r.length ? r[r.length - 1].trophies : 0;
    const pct = next ? Math.max(0, Math.min(1, (best - prev) / Math.max(1, next.trophies - prev))) : 1;
    return { best, prev, next, pct, last, done: !next, segment: Math.floor(best / 1000) };
  }
  /** Hitos agrupados en tramos de `size` trofeos (para el scroll por tramos de 1.000). → [{ from, to, milestones }] */
  function roadSegments(size = 1000) {
    const out = [];
    for (const m of road()) {
      const k = Math.floor(m.trophies / size);
      let seg = out.find((x) => x.key === k);
      if (!seg) { seg = { key: k, from: k * size, to: (k + 1) * size - 1, milestones: [] }; out.push(seg); }
      seg.milestones.push(m);
    }
    return out;
  }
  /** Hito del Camino que concede un cosmético exclusivo (o null). */
  function roadMilestoneFor(cosmeticId) { return road().find((m) => m.cosmetics.includes(cosmeticId)) || null; }

  /** Arenas recién desbloqueadas que aún no se han visto en la pantalla de arenas (para animarlas). */
  function consumeJustUnlocked() {
    const ids = save().arenas?.justUnlocked || [];
    if (ids.length) ctx.store.update((s) => { s.arenas.justUnlocked = []; }, { silent: true });
    return ids;
  }

  /** La ventana «¡Nueva arena!» ya se ha enseñado: fuera de las celebraciones pendientes de la migración. */
  function markCelebrated(ids = []) {
    const left = save().arenas?.pendingCelebrations;
    if (!Array.isArray(left) || !left.some((id) => ids.includes(id))) return;
    ctx.store.update((s) => { s.arenas.pendingCelebrations = left.filter((id) => !ids.includes(id)); if (!s.arenas.pendingCelebrations.length) delete s.arenas.pendingCelebrations; });
  }

  ctx.bus?.on?.('app:ready', () => { syncUnlocks(); });

  return {
    list, def, isUnlocked, current, trophies, bestTrophies, trophyFloor, addTrophies, progress, markBossDefeated,
    raceStage, raceStages, raceComplete, advanceRace, resetRace, nextArena,
    road, claimRoad, roadClaimableCount, roadProgress, roadSegments, roadMilestoneFor, consumeJustUnlocked, syncUnlocks, markCelebrated,
  };
}
