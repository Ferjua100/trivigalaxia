// ctx.onlineLeague — LIGA ONLINE / Competitivo Online (design/competitive_online/ARCHITECTURE.md §4). La lógica pura está en
// onlineLeague.js; aquí solo se guarda (save.onlineLeague) y se entregan los premios PROPIOS de la liga:
//   - oro, gemas y experiencia con ctx.rewards.grant(…, { modifiers: false });
//   - cofres con ctx.chests.add(…, { instant: true, pendingIfFull: true }) (con el inventario lleno esperan en el buzón);
//   - títulos exclusivos con ctx.cosmetics.grant(…, 'onlineLeague').
// Es un sistema DISTINTO del Competitivo contra la IA: NUNCA escribe save.competitive, save.online.roads (copas Online),
// save.trophies ni save.clanWar. El único sitio que cambia los puntos de liga por una partida es recordResult (una vez por
// sala: el id de la sala es la clave de idempotencia); el abandono lo cobra settleAbandon (desde settleOnlinePending).
// Eventos: onlineLeague:unlocked {} · onlineLeague:result { …outcome } · onlineLeague:seasonEnded { …cierre } ·
//          onlineLeague:claimed { kind: 'first'|'season', leagueId? }.
import {
  leagueConfig, normalizeLeagueState, leagueUnlockProgress, leagueFor, leagueProgress, leagueSeasonIndex, leagueSeasonInfo, rolloverLeagueSeason,
  applyLeagueResult, markLeagueBattle, claimLeagueFirstReward, claimLeagueSeasonReward, leagueRewardsState, leagueRow, leagueStatsLine,
} from './onlineLeague.js';

const emptySum = () => ({ gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], convertedChests: [], pendingChests: [], chestsPending: 0 });

export function createOnlineLeague(ctx) {
  let cfgCache = null; let cfgFor = null;
  const config = () => { if (cfgFor !== ctx.content) { cfgFor = ctx.content; cfgCache = leagueConfig(ctx.content || {}); } return cfgCache; };
  const emit = (e, p) => { try { ctx.bus?.emit?.(e, p); } catch { /* nada */ } };
  const saveNow = () => { try { ctx.store.saveNow?.(); } catch { /* nada */ } };
  const state = () => normalizeLeagueState(ctx.store.get()?.onlineLeague);
  const write = (st) => ctx.store.update((s) => { s.onlineLeague = normalizeLeagueState(st); });
  const clock = (now) => (Number(now) > 0 ? Number(now) : (ctx.onlineRoad?.serverNow?.() || Date.now()));
  const enabled = () => config().enabled;

  function unlockProgress() { return leagueUnlockProgress(config(), ctx.store.get() || {}); }
  function isUnlocked() { return enabled() && unlockProgress().unlocked; }

  /**
   * Pone el estado al día: fija el desbloqueo (pegajoso: no se pierde con «Empezar curso nuevo») y, si se pasa `now` (hora
   * del servidor), cierra la temporada si ha cambiado. Solo escribe si algo cambia (un guardado que nunca llega a 5.000 copas no gana el campo).
   * → { unlockedNow, closedSeason }
   */
  function ensure({ now = null } = {}) {
    if (!enabled()) return { unlockedNow: false, closedSeason: null };
    const cfg = config();
    let st = state(); let changed = false; let unlockedNow = false; let closedSeason = null;
    const t = clock(now);
    if (!st.unlocked && unlockProgress().unlocked) { st.unlocked = true; st.unlockedAt = t; changed = true; unlockedNow = true; }
    // La temporada solo cambia con la hora DEL SERVIDOR (now explícito, de fb.serverNow()): sin ella (p. ej. al arrancar) no
    // se cierra nada, así un reloj del dispositivo adelantado no cierra temporadas ni reparte premios antes de tiempo.
    if (st.unlocked && Number(now) > 0) {
      const r = rolloverLeagueSeason(cfg, st, leagueSeasonIndex(cfg, t));
      if (r.changed) { st = r.state; changed = true; closedSeason = r.closed; }
    }
    if (changed) {
      write(st);
      if (unlockedNow) emit('onlineLeague:unlocked', {});
      if (closedSeason) emit('onlineLeague:seasonEnded', closedSeason);
      saveNow();
    }
    return { unlockedNow, closedSeason };
  }

  function shouldCelebrate() { const st = state(); return enabled() && st.unlocked && !st.celebrated; }
  /** Marca la celebración como vista y entrega el regalo de bienvenida (premio de primera vez de la primera liga). → resumen | null */
  function markCelebrated() {
    const st = state();
    if (!st.unlocked || st.celebrated) return null;
    st.celebrated = true;
    write(st);
    const gift = claimFirst(config().leagues[0].id);
    saveNow();
    return gift;
  }

  function season(now = null) { return leagueSeasonInfo(config(), clock(now), { minIndex: Math.max(0, state().season.index) }); }
  function progress() { return leagueProgress(config(), state().points); }
  function league() { return leagueFor(config(), state().points); }

  /** Empieza una partida por liga (informativo; la liquidación del abandono usa save.online.pending). */
  function battleStarted({ room, opp = null, now = null } = {}) {
    if (!enabled() || !room) return;
    ensure({ now });
    write(markLeagueBattle(state(), { room, opp, at: clock(now) }));
    saveNow();
  }

  /**
   * Resultado de una partida POR LIGA ('win' | 'lose' | 'draw'). Idempotente por sala: la segunda vez no cambia nada ni da
   * premio (outcome.duplicate). now = hora del servidor. → outcome (+ granted: { gold, xp })
   */
  function recordResult({ room, result, opp = null, now = null, abandoned = false } = {}) {
    const cfg = config();
    const t = clock(now);
    const r = applyLeagueResult(cfg, state(), { room, result, opp, now: t, abandoned, trusted: Number(now) > 0 });
    if (!enabled() || r.duplicate) return { ...r.outcome, duplicate: !!r.duplicate, granted: { gold: 0, xp: 0 } };
    write(r.state);
    const granted = { gold: 0, xp: 0 };
    const rw = r.outcome.reward || {};
    if (rw.gold > 0 || rw.xp > 0) {
      try {
        const g = ctx.rewards?.grant?.({ ...(rw.gold > 0 ? { gold: rw.gold } : {}), ...(rw.xp > 0 ? { xp: rw.xp } : {}) }, 'onlineLeague:match', { modifiers: false });
        granted.gold = g?.gold ?? rw.gold ?? 0; granted.xp = g?.xp ?? rw.xp ?? 0;
      } catch (e) { console.warn('[onlineLeague] premio de la partida', e); }
    }
    if (r.outcome.seasonClosed) emit('onlineLeague:seasonEnded', r.outcome.seasonClosed);
    emit('onlineLeague:result', { ...r.outcome });
    saveNow();
    return { ...r.outcome, duplicate: false, granted };
  }

  /** Partida por liga abandonada (recarga o cierre sin volver): derrota, sin premio, una sola vez por sala. → outcome | null */
  function settleAbandon(pending, { now = null } = {}) {
    if (!pending?.room) return null;
    return recordResult({ room: pending.room, result: 'lose', opp: pending.rivalUid || null, now, abandoned: true });
  }

  function addChest(sum, chestId, source) {
    if (!chestId || !ctx.chests?.add) return;
    try {
      const a = ctx.chests.add(chestId, source, { instant: true, pendingIfFull: true });
      if (a === 'pending') { sum.pendingChests.push(chestId); sum.chestsPending++; } else if (a) sum.chests.push(chestId);
    } catch (e) { console.warn('[onlineLeague] cofre', e); }
  }
  function addCurrency(sum, rw, source) {
    const gold = Number(rw.gold) > 0 ? Number(rw.gold) : 0; const gems = Number(rw.gems) > 0 ? Number(rw.gems) : 0;
    if (!gold && !gems) return;
    try { const g = ctx.rewards?.grant?.({ ...(gold ? { gold } : {}), ...(gems ? { gems } : {}) }, source, { modifiers: false }); sum.gold += g?.gold ?? gold; sum.gems += g?.gems ?? gems; }
    catch (e) { console.warn('[onlineLeague] monedas', e); }
  }
  function addCosmetics(sum, ids) {
    for (const cid of ids || []) {
      if (!ctx.content?.cosmeticsById?.[cid] || ctx.cosmetics?.isOwned?.(cid)) continue;
      try { ctx.cosmetics?.grant?.(cid, 'onlineLeague', { applyCompensation: false }); sum.cosmetics.push(cid); } catch (e) { console.warn('[onlineLeague] cosmético', e); }
    }
  }

  /** Títulos de ligas YA cobradas que aún no se tienen (p. ej. añadidos después): solo añade. → [ids] */
  function syncCosmetics() {
    if (!enabled() || !ctx.cosmetics?.grant) return [];
    const sum = emptySum();
    const st = state();
    for (const id of st.claimed) addCosmetics(sum, config().leaguesById[id]?.firstReward?.cosmetics);
    if (sum.cosmetics.length) saveNow();
    return sum.cosmetics;
  }

  function rewards() { return leagueRewardsState(config(), state()); }
  function claimableCount() { return isUnlocked() ? rewards().count : 0; }

  /** Reclama el premio de primera vez de una liga (una sola vez). → resumen entregado (+ leagueId) | null si no se puede. */
  function claimFirst(leagueId) {
    if (!enabled()) return null;
    let r;
    try { r = claimLeagueFirstReward(config(), state(), leagueId); } catch { return null; }
    write(r.state);
    const sum = emptySum();
    const rw = r.league.firstReward || {};
    const source = `onlineLeague:league:${r.league.id}`;
    addCurrency(sum, rw, source);
    addChest(sum, rw.chest, source);
    addCosmetics(sum, rw.cosmetics);
    sum.leagueId = r.league.id;
    emit('onlineLeague:claimed', { kind: 'first', leagueId: r.league.id });
    saveNow();
    return sum;
  }

  /** Reclama los premios de fin de temporada pendientes (todos). → resumen (+ rewards: [...]) | null si no hay ninguno. */
  function claimSeason() {
    if (!enabled()) return null;
    const r = claimLeagueSeasonReward(state());
    if (!r.rewards.length) return null;
    write(r.state);
    const sum = emptySum();
    for (const rw of r.rewards) {
      const source = `onlineLeague:season:${rw.seasonIndex}`;
      addCurrency(sum, rw, source);
      addChest(sum, rw.chest, source);
    }
    sum.rewards = r.rewards;
    emit('onlineLeague:claimed', { kind: 'season' });
    saveNow();
    return sum;
  }

  /** Mi fila del ranking con el estado actual (o null si no he jugado esta temporada). */
  function row({ nick, avatar = null } = {}) { return isUnlocked() ? leagueRow(config(), state(), { nick, avatar }) : null; }
  /** Apunta lo último publicado (tope de subida y limpieza al cambiar de clase). null = fila quitada. */
  function notePublished(pub) {
    const st = state();
    st.pub = pub && typeof pub.code === 'string' ? { code: pub.code, season: Number(pub.season) || 0, p: Number(pub.p) || 0, at: Number(pub.at) || 0 } : null;
    write(st);
  }
  function lastPublished() { return state().pub; }

  try {
    ctx.bus?.on?.('app:ready', () => { try { ensure(); syncCosmetics(); } catch (e) { console.warn('[onlineLeague] arranque', e); } });
    ctx.bus?.on?.('onlineRoad:trophies', () => { try { ensure(); } catch (e) { console.warn('[onlineLeague] copas', e); } });
  } catch { /* nada */ }

  return {
    config, enabled, state, unlockProgress, isUnlocked, ensure, shouldCelebrate, markCelebrated, season, progress, league,
    battleStarted, recordResult, settleAbandon, rewards, claimableCount, claimFirst, claimSeason, syncCosmetics,
    row, notePublished, lastPublished,
    statsLine: () => leagueStatsLine(config(), state()), lastResult: () => state().lastResult,
  };
}
