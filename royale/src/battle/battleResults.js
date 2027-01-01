// Procesa el resultado de un combate: estadísticas, historial, trofeos, progreso de arena/jefe, recompensas y eventos.
// processBattleResult(ctx, summary) → granted
// summary: { modeId, arenaId, difficulty, result: 'win'|'lose'|'draw', crowns, enemyCrowns, durationSec, towersDestroyed,
//            unitsDeployed, mathCorrect, mathWrong, playedCardIds?, bossId?, wave?, wavesCleared?, raceStage?, dailyId?, targetWave?,
//            opponentTrophies? (Subida de trofeos), draft? (Elección: Batalla libre con mazos elegidos; nunca trofeos) }
// TROFEOS: solo los cambia la Subida de trofeos (handler 'ladder', ver src/battle/ladder.js). Ningún otro modo da ni quita.
import { ladderTrophyDelta, arenaFloor, arenaForTrophies, effectiveFloor } from './ladder.js';
import { DRAFT_TEXT } from '../draft/draftText.js';

const rint = (a, b, rnd = Math.random) => Math.floor(rnd() * (b - a + 1)) + a;
const rangeVal = (v, rnd) => (Array.isArray(v) ? rint(v[0], v[1], rnd) : (v || 0));

function emptyGranted() { return { gold: 0, gems: 0, xp: 0, trophies: 0, cards: [], chests: [], cosmetics: [], convertedChests: [], trophyDelta: 0, newArenas: [], items: [] }; }

/** Rendirse antes de este tiempo (s) no da «premio por intentarlo» (evita farmear oro rindiéndose). */
export const MIN_SURRENDER_REWARD_SEC = 30;

// Suma un GrantedSummary al acumulado y registra el orden de revelado (items) para la pantalla de resultados.
export function mergeGranted(acc, g, label = null) {
  if (!g) return acc;
  for (const k of ['gold', 'gems', 'xp', 'trophies']) acc[k] += g[k] || 0;
  for (const c of g.cards || []) acc.cards.push(c);
  for (const c of g.chests || []) acc.chests.push(c);
  for (const c of g.cosmetics || []) acc.cosmetics.push(c);
  for (const c of g.convertedChests || []) (acc.convertedChests ||= []).push(c);
  if (label) acc.items.push({ label, summary: g });
  return acc;
}

// Elige cofre del chestPool de la arena (pesos).
export function pickChest(pool = {}, rnd = Math.random) {
  const entries = Object.entries(pool).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total;
  for (const [k, w] of entries) { if ((r -= w) < 0) return k; }
  return entries[0]?.[0] || null;
}

/**
 * Factor por jugar en una arena inferior a la tuya (gap = arenas por debajo). En la Batalla libre se usa para no
 * «farmear» cofres: misma arena 1 · una por debajo 0.5 · dos o más 0 (sin cofre).
 */
export function arenaGapMult(gap) { return gap <= 0 ? 1 : gap === 1 ? 0.5 : 0; }

/** ¿Este modo cambia los trofeos? Solo la Subida de trofeos. */
export function modeGivesTrophies(mode) { return (mode?.handler || mode?.id) === 'ladder'; }

/** Suelo de trofeos del jugador: umbral de la arena más alta alcanzada (arenas desbloqueadas o récord). */
export function playerTrophyFloor(ctx) {
  const save = ctx.store.get();
  const arenas = ctx.content?.arenas || [];
  const reached = save.arenas?.unlocked || [];
  const full = Math.max(arenaFloor(arenas, reached), Number(save.arenas?.floor) || 0);
  return effectiveFloor(arenas, full, ctx.arenas?.trophies?.() ?? save.trophies ?? 0);
}

/**
 * Aplica el cambio de trofeos de una batalla de la Subida de trofeos (con suelo de arena) y registra el récord.
 * → { delta, before, after, floor, floorHit, newArenas, opponentTrophies }
 */
export function applyLadderTrophies(ctx, result, opponentTrophies = null) {
  const before = ctx.arenas?.trophies?.() ?? ctx.store.get().trophies ?? 0;
  const arenas = ctx.content?.arenas || [];
  const floor = playerTrophyFloor(ctx);
  const arena = arenaForTrophies(arenas, before);
  const r = ladderTrophyDelta({ result, trophies: before, opponentTrophies, arena, floor });
  let newArenas = [];
  if (r.delta) {
    const res = ctx.arenas?.addTrophies ? ctx.arenas.addTrophies(r.delta) : (ctx.store.update((s) => { s.trophies = Math.max(0, (s.trophies || 0) + r.delta); }), { newArenas: [] });
    newArenas = res?.newArenas || [];
  }
  const after = before + r.delta;
  ctx.store.update((s) => {
    s.stats ||= {};
    s.stats.highestTrophies = Math.max(s.stats.highestTrophies || 0, after);
    s.arenas ||= { unlocked: [], progress: {} };
    s.arenas.floor = Math.max(Number(s.arenas.floor) || 0, arenaFloor(arenas, s.arenas.unlocked || []));
  });
  return { delta: r.delta, before, after, floor, floorHit: r.floorHit, newArenas, opponentTrophies };
}

// Concede una recompensa genérica usando los sistemas si existen (fallback mínimo si no).
function grant(ctx, reward, source) {
  if (!reward) return null;
  try {
    if (ctx.rewards?.grant) return ctx.rewards.grant(reward, source);
  } catch (e) { console.warn('[battleResults] grant', e); }
  const g = emptyGranted();
  const gold = rangeVal(reward.gold); const gems = rangeVal(reward.gems); const xp = rangeVal(reward.xp);
  try { if (gold || gems) ctx.wallet?.add?.({ gold, gems }, source); } catch (e) { console.warn(e); }
  try { if (xp) ctx.player?.addXp?.(xp); } catch (e) { console.warn(e); }
  try { if (reward.chest && ctx.chests?.add?.(reward.chest, source)) g.chests.push(reward.chest); } catch (e) { console.warn(e); }
  g.gold = gold; g.gems = gems; g.xp = xp;
  return g;
}

function rollTable(ctx, tableId, arenaId, extra = {}) {
  if (!tableId) return null;
  try { if (ctx.rewards?.rollTable) return ctx.rewards.rollTable(tableId, { arenaId, ...extra }); } catch (e) { console.warn('[battleResults] rollTable', e); }
  const t = ctx.content?.rewards?.tables?.[tableId];
  if (!t) return null;
  const mult = t.perWave ? Math.max(0, extra.waves ?? 1) : 1;
  const r = { gold: rangeVal(t.gold) * mult, gems: rangeVal(t.gems), xp: rangeVal(t.xp) * mult };
  if (t.perWave && extra.waves) {
    if (t.bigChestEvery && extra.waves >= t.bigChestEvery) r.chest = t.bigChest;
    else if (t.chestEvery && extra.waves >= t.chestEvery) r.chest = t.chest;
    return r;
  }
  if (t.chestChance && Math.random() < t.chestChance) {
    const arena = ctx.content?.arenasById?.[arenaId];
    r.chest = t.chestFrom === 'arena' ? pickChest(arena?.chestPool) : t.chestFrom === 'boss' ? ctx.content?.bossesById?.[arena?.boss]?.rewards?.chest : t.chestFrom === 'race' ? arena?.race?.reward : t.chestFrom;
  }
  return r;
}

export function processBattleResult(ctx, summary) {
  const content = ctx.content || {};
  const mode = content.modesById?.[summary.modeId] || { id: summary.modeId, rules: {}, rewards: {} };
  const handler = mode.handler || summary.handlerId || 'classic';
  const arena = content.arenasById?.[summary.arenaId] || null;
  const result = summary.result;
  const granted = emptyGranted();
  const now = Date.now();
  const isSurvival = handler === 'survival';
  const isBoss = handler === 'boss';
  const isRace = summary.raceStage != null || mode.screen === 'arenaRace';
  // 3.2 Caminos Online: una partida online con copas (summary.online, no amistosa) da los premios de la partida de siempre,
  // pero NO trofeos clásicos, ni estadísticas de la Subida de trofeos, ni progreso de arena, ni récord: sus copas son las
  // Online (ctx.onlineRoad.recordResult, desde onlineBattle.js). Sus eventos salen con ladder:false y trophyDelta:0.
  const isOnlineRanked = !!summary.online && !summary.online.friendly;
  const isLadder = handler === 'ladder' && !isRace && !isOnlineRanked;
  const isFriendly = handler === 'classic' && !isRace && mode.screen !== 'arenaRace';
  // Elección (design/draft): una Batalla libre con los mazos de la elección. Mismos premios (friendly_*), nunca trofeos.
  const isDraft = !!summary.draft && isFriendly;
  const firstBossWin = isBoss && result === 'win' && !!summary.bossId && !(ctx.store.get().stats?.bossesDefeated || []).includes(summary.bossId);
  granted.firstBossWin = firstBossWin;

  // 1) Estadísticas + historial
  ctx.store.update((s) => {
    delete s.pendingBattle; // el combate ha terminado de verdad (ver markBattleStarted)
    s.stats ||= {};
    const st = s.stats;
    st.battles = (st.battles || 0) + 1;
    if (!isSurvival) {
      if (result === 'win') st.wins = (st.wins || 0) + 1;
      else if (result === 'lose') st.losses = (st.losses || 0) + 1;
      else st.draws = (st.draws || 0) + 1;
    }
    st.crowns = (st.crowns || 0) + (summary.crowns || 0);
    st.towersDestroyed = (st.towersDestroyed || 0) + (summary.towersDestroyed || 0);
    st.unitsDeployed = (st.unitsDeployed || 0) + (summary.unitsDeployed || 0);
    if (isSurvival) st.survivalBestWave = Math.max(st.survivalBestWave || 0, summary.wavesCleared ?? summary.wave ?? 0);
    if (isBoss && result === 'win' && summary.bossId) {
      st.bossesDefeated ||= [];
      if (!st.bossesDefeated.includes(summary.bossId)) st.bossesDefeated.push(summary.bossId);
    }
    if (isDraft) {
      st.draftBattles = (st.draftBattles || 0) + 1;
      if (result === 'win') st.draftWins = (st.draftWins || 0) + 1;
    }
    if (isLadder) {
      st.ladderBattles = (st.ladderBattles || 0) + 1;
      if (result === 'win') st.ladderWins = (st.ladderWins || 0) + 1;
      else if (result === 'lose') st.ladderLosses = (st.ladderLosses || 0) + 1;
    }
    if (arena && !isOnlineRanked) {
      s.arenas ||= { unlocked: [], progress: {} };
      s.arenas.progress ||= {};
      const pr = (s.arenas.progress[arena.id] ||= { bossDefeated: false, raceStage: 0, wins: 0 });
      if (result === 'win') pr.wins = (pr.wins || 0) + 1;
    }
  });

  // 2) Trofeos: solo la Subida de trofeos (rendirse también cuenta como derrota; empate = 0).
  let arenaGap = 0;
  try {
    const cur = ctx.arenas?.current?.();
    if (cur && arena && cur.order != null && arena.order != null) arenaGap = Math.max(0, cur.order - arena.order);
  } catch { /* nada */ }
  if (isOnlineRanked) {
    granted.online = true;
    granted.trophyDelta = 0;
    granted.opponentTrophies = summary.opponentTrophies ?? null;
  } else if (isLadder) {
    granted.ladder = true;
    granted.opponentTrophies = summary.opponentTrophies ?? null;
    if (result !== 'draw') {
      try {
        const t = applyLadderTrophies(ctx, result, summary.opponentTrophies ?? null);
        granted.trophyDelta = t.delta;
        granted.newArenas = t.newArenas;
        granted.trophiesBefore = t.before; granted.trophiesAfter = t.after; granted.trophyFloor = t.floor;
        if (t.floorHit) granted.trophyNote = t.delta === 0
          ? `🛡️ ¡Tu arena te protege! Nunca bajarás de ${Number(t.floor).toLocaleString('es-ES', { useGrouping: 'always' })} 🏆.`
          : `🛡️ Tu arena te protege: no bajas de ${Number(t.floor).toLocaleString('es-ES', { useGrouping: 'always' })} 🏆.`;
      } catch (e) { console.warn('[battleResults] trofeos', e); }
    } else {
      const now = ctx.arenas?.trophies?.() ?? ctx.store.get().trophies ?? 0;
      granted.trophiesBefore = now; granted.trophiesAfter = now;
    }
  } else if (isFriendly && !summary.dailyId) {
    if (isDraft) granted.draft = true;
    granted.trophyNote = isDraft ? DRAFT_TEXT.trophyNote : arenaGap >= 2 && result === 'win'
      ? 'Batalla libre en una arena mucho más baja: sin cofre ni trofeos. ¡Para subir copas, juega la 🏆 Subida de trofeos!'
      : 'Batalla libre: no da trofeos. ¡Para subir copas, juega la 🏆 Subida de trofeos!';
  }

  // 3) Jefe derrotado
  if (isBoss && result === 'win' && arena) {
    try { ctx.arenas?.markBossDefeated?.(arena.id); } catch (e) { console.warn(e); }
    ctx.store.update((s) => { const pr = s.arenas?.progress?.[arena.id]; if (pr) pr.bossDefeated = true; });
    ctx.bus?.emit('boss:defeated', { bossId: summary.bossId, arenaId: arena.id });
  }

  // 4) Recompensas
  const rw = mode.rewards || {};
  if (isSurvival) {
    const waves = summary.wavesCleared ?? Math.max(0, (summary.wave || 1) - 1);
    const tableId = rw.wave?.table || 'survival_wave';
    if (waves > 0) {
      const reward = rollTable(ctx, tableId, summary.arenaId, { waves }) || {};
      mergeGranted(granted, grant(ctx, reward, 'battle:survival'), `¡${waves} oleada${waves === 1 ? '' : 's'} superada${waves === 1 ? '' : 's'}!`);
    } else {
      mergeGranted(granted, grant(ctx, rollTable(ctx, rw.end?.table || 'battle_lose', summary.arenaId), 'battle:survival'), 'Premio por intentarlo');
    }
  } else if (isRace) {
    if (result === 'win') {
      let stage = summary.raceStage ?? 0;
      try { stage = ctx.arenas?.advanceRace?.(summary.arenaId) ?? stage + 1; } catch (e) { console.warn(e); }
      const total = arena?.race?.stages?.length || 3;
      granted.raceStage = stage; granted.raceTotal = total;
      mergeGranted(granted, grant(ctx, rollTable(ctx, rw.stage?.table || 'race_stage', summary.arenaId), 'battle:race'), 'Etapa superada');
      if (stage >= total) {
        const r = rollTable(ctx, rw.complete?.table || 'race_complete', summary.arenaId) || {};
        if (!r.chest && arena?.race?.reward) r.chest = arena.race.reward;
        mergeGranted(granted, grant(ctx, r, 'battle:raceComplete'), '¡Carrera completada!');
        granted.raceComplete = true;
      }
    } else {
      mergeGranted(granted, grant(ctx, rollTable(ctx, rw.lose?.table || 'battle_lose', summary.arenaId), 'battle:race'), 'Premio por intentarlo');
    }
  } else if (result === 'lose' && summary.reason === 'surrender' && (summary.durationSec || 0) < MIN_SURRENDER_REWARD_SEC) {
    // Rendirse nada más empezar no da premio (si no, se podría conseguir oro sin jugar).
    granted.noReward = 'early_surrender';
  } else if (isBoss && result === 'win' && !firstBossWin) {
    // Revancha contra un jefe ya derrotado: premio de una victoria normal (el gran premio del jefe es solo la primera vez).
    const r = rollTable(ctx, rw.repeat?.table || 'battle_win', summary.arenaId) || {};
    delete r.trophies; // los trofeos solo salen de la Subida de trofeos
    granted.bossRepeat = true;
    mergeGranted(granted, grant(ctx, r, `battle:${summary.modeId}`), '¡Jefe derrotado otra vez!');
  } else {
    const key = result === 'win' ? 'win' : result === 'lose' ? 'lose' : 'draw';
    const tableId = rw[key]?.table || (key === 'win' ? 'battle_win' : key === 'lose' ? 'battle_lose' : 'battle_draw');
    const r = rollTable(ctx, tableId, summary.arenaId, isBoss ? { bossId: summary.bossId } : {}) || {};
    // Los trofeos solo los da la Subida de trofeos (paso 2): ninguna tabla de premios los concede.
    delete r.trophies;
    // Victoria: si la tabla no dio cofre pero siempre debe darlo (chestChance 1), el cofre sale del chestPool de la arena.
    if (result === 'win' && !r.chest && !isBoss && arena?.chestPool && (content.rewards?.tables?.[tableId]?.chestChance ?? 1) >= 1) r.chest = pickChest(arena.chestPool);
    // Batalla libre en una arena mucho más baja: sin cofre (no se «farmean» cofres fáciles).
    if (result === 'win' && !isBoss && isFriendly && arenaGapMult(arenaGap) === 0) delete r.chest;
    if (isBoss && result === 'win') {
      const bossDef = content.bossesById?.[summary.bossId];
      if (bossDef?.rewards) {
        r.gold = (r.gold || 0) + rangeVal(bossDef.rewards.gold); r.gems = (r.gems || 0) + rangeVal(bossDef.rewards.gems); r.xp = (r.xp || 0) + rangeVal(bossDef.rewards.xp);
        if (!r.chest && bossDef.rewards.chest) r.chest = bossDef.rewards.chest;
      }
    }
    const g = grant(ctx, r, isBoss && result === 'win' ? `jefe:${summary.bossId}` : `battle:${summary.modeId}`);
    mergeGranted(granted, g, result === 'win' ? (isBoss ? '¡Jefe derrotado!' : '¡Victoria!') : result === 'draw' ? 'Empate' : 'Premio por intentarlo');
  }

  // 5) Bonus por respuestas correctas
  if (summary.mathCorrect > 0) {
    const perId = rw.perCorrect?.table || 'math_correct';
    const t = content.rewards?.tables?.[perId];
    if (t) {
      const reward = { gold: rangeVal(t.gold) * summary.mathCorrect, xp: rangeVal(t.xp) * summary.mathCorrect };
      mergeGranted(granted, grant(ctx, reward, 'battle:math'), `Bonus por ${summary.mathCorrect} acierto${summary.mathCorrect === 1 ? '' : 's'}`);
    }
  }

  // 6) Desafío diario
  if (summary.dailyId) {
    const ok = isSurvival ? (summary.wavesCleared ?? 0) >= (summary.targetWave || 1) : result === 'win';
    granted.dailyDone = false;
    if (ok) {
      // Solo cuenta si se completa ahora (una revancha de un desafío ya hecho no lo vuelve a mostrar ni a premiar).
      try { const g = ctx.daily?.complete?.(summary.dailyId, isSurvival ? summary.wavesCleared : summary.crowns); if (g) { granted.dailyDone = true; mergeGranted(granted, g, '¡Desafío diario completado!'); } } catch (e) { console.warn(e); }
    }
  }

  // 7) Historial
  ctx.store.update((s) => {
    s.battleHistory ||= [];
    s.battleHistory.unshift({ t: now, modeId: summary.modeId, arenaId: summary.arenaId, result, crowns: summary.crowns || 0, enemyCrowns: summary.enemyCrowns || 0,
      durationSec: summary.durationSec || 0, rewards: { gold: granted.gold, gems: granted.gems, xp: granted.xp, trophies: granted.trophyDelta, chests: granted.chests },
      mathCorrect: summary.mathCorrect || 0, mathWrong: summary.mathWrong || 0, wave: summary.wave ?? undefined, bossId: summary.bossId || undefined,
      opponent: summary.opponent || undefined, opponentTrophies: summary.opponentTrophies ?? undefined,
      ...(isDraft ? { draft: true } : {}),
      cardsPlayed: Array.isArray(summary.playedCardIds) ? summary.playedCardIds.slice(0, 60) : [] });
    if (s.battleHistory.length > 50) s.battleHistory.length = 50;
  });

  // 8) Eventos
  const payload = { modeId: summary.modeId, arenaId: summary.arenaId, result, crowns: summary.crowns || 0, enemyCrowns: summary.enemyCrowns || 0,
    durationSec: summary.durationSec || 0, towersDestroyed: summary.towersDestroyed || 0, unitsDeployed: summary.unitsDeployed || 0,
    mathCorrect: summary.mathCorrect || 0, mathWrong: summary.mathWrong || 0, difficulty: summary.difficulty,
    ...(isLadder ? { ladder: true, trophyDelta: granted.trophyDelta || 0, opponentTrophies: summary.opponentTrophies ?? null } : {}),
    ...(isOnlineRanked ? { ladder: false, trophyDelta: 0, online: true } : {}),
    ...(isDraft ? { draft: true } : {}),
    ...(summary.bossId ? { bossId: summary.bossId } : {}), ...(isSurvival ? { wave: summary.wavesCleared ?? summary.wave ?? 0 } : {}) };
  ctx.bus?.emit('battle:ended', payload);
  if (result === 'win') ctx.bus?.emit('battle:won', payload);
  else if (result === 'lose') ctx.bus?.emit('battle:lost', payload);
  try { ctx.store.saveNow?.(); } catch { /* nada */ }
  return granted;
}

// ---------------------------------------------------------------- Abandonos (recargar la página a mitad de combate)

/** Guarda que hay un combate en marcha. Si la página se recarga o se cierra antes de terminar, cuenta como derrota. */
export function markBattleStarted(ctx, { modeId, arenaId, difficulty, raceStage = null, opponentTrophies = null, online = false } = {}) {
  try {
    ctx.store.update((s) => { s.pendingBattle = { modeId, arenaId, difficulty: difficulty || null, raceStage, opponentTrophies, t: Date.now(), ...(online ? { online: true } : {}) }; });
    ctx.store.saveNow?.();
  } catch (e) { console.warn('[battleResults] markBattleStarted', e); }
}

/**
 * Si quedó un combate a medias (recarga, pestaña cerrada…), lo cuenta como derrota: estadísticas e historial,
 * y en la Subida de trofeos se pierden los trofeos de una derrota (con el suelo de arena). → { trophyDelta, modeId } | null
 */
export function settleAbandonedBattle(ctx) {
  const pending = ctx.store.get().pendingBattle;
  if (!pending) return null;
  const content = ctx.content || {};
  const mode = content.modesById?.[pending.modeId] || { rules: {} };
  const counts = mode.handler !== 'survival';
  // 3.2: un combate online con copas (pending.online) cuenta como derrota en las estadísticas, pero sin trofeos clásicos ni
  // estadísticas de la Subida de trofeos: sus copas Online las cobra settleOnlinePending.
  const isLadder = mode.handler === 'ladder' && pending.raceStage == null && !pending.online;
  ctx.store.update((s) => {
    delete s.pendingBattle;
    s.stats ||= {};
    s.stats.battles = (s.stats.battles || 0) + 1;
    if (counts) s.stats.losses = (s.stats.losses || 0) + 1;
    if (isLadder) { s.stats.ladderBattles = (s.stats.ladderBattles || 0) + 1; s.stats.ladderLosses = (s.stats.ladderLosses || 0) + 1; }
    s.battleHistory ||= [];
    s.battleHistory.unshift({ t: pending.t || Date.now(), modeId: pending.modeId, arenaId: pending.arenaId, result: 'lose', abandoned: true, crowns: 0, enemyCrowns: 0,
      durationSec: 0, rewards: { gold: 0, gems: 0, xp: 0, trophies: 0, chests: [] }, mathCorrect: 0, mathWrong: 0, cardsPlayed: [] });
    if (s.battleHistory.length > 50) s.battleHistory.length = 50;
  });
  let trophyDelta = 0;
  if (isLadder) {
    try { trophyDelta = applyLadderTrophies(ctx, 'lose', pending.opponentTrophies ?? null).delta; } catch (e) { console.warn('[battleResults] abandono', e); }
  }
  try { ctx.store.saveNow?.(); } catch { /* nada */ }
  return { trophyDelta, modeId: pending.modeId, ...(pending.online ? { online: true } : {}) };
}
