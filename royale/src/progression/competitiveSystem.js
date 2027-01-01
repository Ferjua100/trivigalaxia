// ctx.competitive — sistema del modo Competitivo — Arena de Campeones (2.0).
// Desbloqueo con 10.000 trofeos de récord (celebración una vez), ligas y puntos, temporadas por calendario (core/time.js),
// recompensas (primera vez en cada liga, fin de temporada, cofre cada 3 victorias), emparejamiento contra Rivales IA,
// clasificación local y estadísticas. La lógica pura está en competitive.js; aquí solo se guarda y se conceden premios.
// NUNCA toca los trofeos de la Subida. Todo es contra la IA (LocalAIProvider); nada online.
import { now as clockNow } from '../core/time.js';
import {
  normalizeCompetitiveState, migrateCompetitive, bestTrophiesOf, applyResult, rolloverSeason, seasonInfo, seasonIndexFor,
  progressFor, rankFor, divisionFor, dayNumber, personalBests, favoriteCard, seasonRewardFor, UNLOCK_TROPHIES_DEFAULT,
} from './competitive.js';
import { getCompetitiveProvider, competitiveArena } from './competitiveProvider.js';

export const COMPETITIVE_MODE_ID = 'competitive';

export function createCompetitive(ctx) {
  const comp = () => ctx.content?.competitive || null;
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const provider = getCompetitiveProvider();
  const raw = () => ctx.store.get().competitive;
  const state = () => normalizeCompetitiveState(raw());
  const need = () => Number(comp()?.mode?.unlock?.trophies) || UNLOCK_TROPHIES_DEFAULT;
  const write = (st) => ctx.store.update((s) => { s.competitive = st; });
  const modeId = () => (ctx.content?.modesById?.[COMPETITIVE_MODE_ID] ? COMPETITIVE_MODE_ID : ((ctx.content?.modes || []).find((m) => m.handler === 'competitive')?.id || COMPETITIVE_MODE_ID));

  function enabled() { return !!comp()?.ranks?.length; }
  function bestTrophies() { return bestTrophiesOf(ctx.store.get()); }
  function isUnlocked() { return !!raw()?.unlocked || bestTrophies() >= need(); }
  /** { best, need, left, pct } para la tarjeta con candado. */
  function unlockProgress() { const best = bestTrophies(); const n = need(); return { best, need: n, left: Math.max(0, n - best), pct: Math.max(0, Math.min(1, best / n)) }; }

  /** Concede los premios de llegar por primera vez a unas ligas (monedas, cofre y cosméticos de liga). → resumen */
  function grantFirstReach(ids = []) {
    const out = { gold: 0, chests: [], chestsPending: 0, cosmetics: [], ranks: [] };
    for (const id of ids) {
      const r = comp()?.ranksById?.[id]; if (!r) continue;
      out.ranks.push(id);
      const fr = r.firstReachReward || {};
      if (fr.gold > 0) { try { out.gold += ctx.rewards.grant({ gold: fr.gold }, `competitive:rank:${id}`, { modifiers: false }).gold; } catch (e) { console.warn('[competitive] monedas', e); } }
      if (fr.chest) { const a = addChest(fr.chest, `competitive:rank:${id}`); if (a) out.chests.push(fr.chest); if (a === 'pending') out.chestsPending++; }
      for (const cid of r.cosmetics || []) {
        if (!ctx.content?.cosmeticsById?.[cid] || ctx.cosmetics?.isOwned?.(cid)) continue;
        try { ctx.cosmetics?.grant?.(cid, 'competitive', { applyCompensation: false }); out.cosmetics.push(cid); } catch (e) { console.warn('[competitive] cosmético', e); }
      }
    }
    return out;
  }
  /**
   * Cofre competitivo: llega listo (sin espera) y, si el inventario está lleno, espera en el buzón (nunca se pierde).
   * → true (ya en tus cofres) · 'pending' (esperando hueco en el buzón) · false (no se pudo dar).
   */
  function addChest(chestId, source) {
    try { const r = ctx.chests?.add?.(chestId, source, { instant: true, pendingIfFull: true }); return r === 'pending' ? 'pending' : !!r; } catch (e) { console.warn('[competitive] cofre', e); return false; }
  }
  /** Cosméticos de ligas ya alcanzadas que falten (p. ej. si se añadieron después): se conceden sin repetir el resto. */
  function syncRankCosmetics(st) {
    for (const id of st.ranksReached || []) for (const cid of comp()?.ranksById?.[id]?.cosmetics || []) {
      if (ctx.content?.cosmeticsById?.[cid] && !ctx.cosmetics?.isOwned?.(cid)) { try { ctx.cosmetics?.grant?.(cid, 'competitive', { applyCompensation: false }); } catch { /* nada */ } }
    }
  }

  /**
   * Pone el estado al día: lo crea si falta, desbloquea con 10.000 trofeos de récord, cierra la temporada si cambió el
   * calendario (soft reset + recompensa pendiente, idempotente) y liquida una batalla abandonada. Seguro de llamar a menudo.
   * → { unlockedNow, closedSeason }
   */
  function ensure({ settle = true } = {}) {
    if (!enabled()) return { unlockedNow: false, closedSeason: null };
    const save = ctx.store.get();
    const had = !!save.competitive;
    let st = normalizeCompetitiveState(save.competitive);
    let unlockedNow = false;
    if (!st.unlocked && bestTrophiesOf(save) >= need()) { st.unlocked = true; st.unlockedAt = Date.now(); unlockedNow = true; }
    let closedSeason = null;
    let newRanks = [];
    if (st.unlocked) {
      const idx = seasonIndexFor(comp(), clockNow());
      const r = rolloverSeason(comp(), st, idx);
      if (r.changed) { st = r.state; closedSeason = r.closed; }
      const first = comp().ranks[0]?.id;
      if (first && !st.ranksReached.includes(first)) { st.ranksReached.push(first); newRanks = [first]; }
    }
    const changed = !had || unlockedNow || closedSeason || newRanks.length || JSON.stringify(st) !== JSON.stringify(save.competitive);
    if (changed) write(st);
    if (newRanks.length) grantFirstReach(newRanks);
    if (st.unlocked) syncRankCosmetics(st);
    if (unlockedNow) emit('competitive:unlocked', { trophies: bestTrophies() });
    if (closedSeason) emit('competitive:seasonEnded', { season: closedSeason });
    if (settle) settleAbandoned();
    return { unlockedNow, closedSeason };
  }

  // ---------------------------------------------------------------- Celebración del desbloqueo (una sola vez)
  function shouldCelebrate() { const s = raw(); return !!s?.unlocked && !s.celebrated; }
  function markCelebrated() { ctx.store.update((s) => { s.competitive = normalizeCompetitiveState(s.competitive); s.competitive.celebrated = true; }); }

  // ---------------------------------------------------------------- Consultas
  function season() { return seasonInfo(comp(), clockNow(), { minIndex: raw()?.season?.index ?? 0 }); }
  function progress() { return progressFor(comp(), state().points); }
  function rank() { return rankFor(comp(), state().points); }
  function division() { return divisionFor(comp(), state().points); }
  function leaderboard() { return provider.leaderboardSync(ctx); }
  function bests() { return personalBests(comp(), state()); }
  function seasonStats() {
    const s = state().season;
    return { ...s, mathAccuracy: s.mathTotal ? Math.round((s.mathCorrect / s.mathTotal) * 100) : null, favoriteCardId: favoriteCard(s.cards) };
  }
  function nextSeasonReward() { return seasonRewardFor(comp(), state().season.bestRankIndex); }
  function arena() { return competitiveArena(ctx.content || {}); }

  // ---------------------------------------------------------------- Emparejamiento y batalla
  /** Busca un Rival IA nuevo (determinista) y lo guarda como próximo rival. */
  function findOpponent() {
    ensure();
    const match = provider.findOpponentSync(ctx);
    ctx.store.update((s) => { s.competitive = normalizeCompetitiveState(s.competitive); s.competitive.match = match; });
    return match;
  }
  function currentMatch() { return raw()?.match || null; }

  /** Parámetros de la pantalla de combate para un rival. onFinish lleva el resultado a la pantalla Competitivo. */
  function battleParams(match = currentMatch()) {
    const m = match || findOpponent();
    const a = arena();
    const params = {
      modeId: modeId(), arenaId: a?.id, difficulty: 'hard', aiDeck: m.deck?.length ? m.deck.slice() : undefined, opponentName: m.name,
      rules: { compSkill: m.skill, compLevel: m.level, compMatchId: m.id, compRankName: comp()?.ranksById?.[m.rankId]?.name || null },
      onFinish: (summary, granted) => {
        const lr = raw()?.lastResult;
        if (lr && granted && typeof granted === 'object') {
          const sign = lr.delta > 0 ? '+' : '';
          const extra = lr.protectedBy === 'shield' ? ' · 🛡️ ¡Tu escudo te protegió!' : lr.protectedBy === 'cap' ? ' · ¡Descansa y vuelve mañana!' : lr.protectedBy === 'league' || lr.protectedBy === 'division' ? ' · 🛡️ Protegido' : '';
          granted.trophyNote = `🏆 Competitivo: ${sign}${lr.delta} puntos → ${lr.divisionName} (${lr.after} pts)${extra}. Los trofeos no cambian.`;
          granted.competitive = lr;
          if (lr.chestEarned) (granted.chests ||= []).push(lr.chestEarned);
          for (const c of lr.firstReach?.chests || []) (granted.chests ||= []).push(c);
        }
        return { screen: 'competitive', params: { fromBattle: true } };
      },
    };
    return params;
  }
  /** Lanza la batalla contra el rival guardado (o uno nuevo). */
  function startBattle(match = null) {
    if (!isUnlocked()) return false;
    ctx.competitive.ensure();
    const params = battleParams(match || currentMatch() || findOpponent());
    ctx.router?.go?.('battle', params);
    return true;
  }

  /**
   * Registra el resultado de una batalla competitiva (lo llama battle:ended). Aplica puntos con las protecciones,
   * premios de liga nueva y cofre cada 3 victorias. → lastResult
   */
  function recordResult(summary = {}) {
    if (!enabled()) return null;
    ensure({ settle: false });
    const save = ctx.store.get();
    const st0 = normalizeCompetitiveState(save.competitive);
    if (!st0.unlocked) return null;
    const match = st0.match || null;
    const hist = save.battleHistory?.[0];
    const cards = !summary.abandoned && hist && hist.modeId === summary.modeId ? (hist.cardsPlayed || []) : [];
    const { state: st, outcome } = applyResult(comp(), st0, {
      result: summary.result, opponentRating: match?.rating ?? null, mmr: match?.mmr ?? null, day: dayNumber(clockNow()),
      crowns: summary.crowns, mathCorrect: summary.mathCorrect, mathTotal: (summary.mathCorrect || 0) + (summary.mathWrong || 0), cards, t: Date.now(),
    });
    st.active = null;
    if (match?.archetype) st.lastArchetype = match.archetype;
    const div = divisionFor(comp(), outcome.after);
    const lastResult = { ...outcome, divisionName: div?.name || '', opponent: match?.name || summary.opponent || 'Rival IA', opponentRankId: match?.rankId || null,
      abandoned: !!summary.abandoned, t: Date.now(), shown: false, chestEarned: null, chestPending: false, firstReach: null };
    st.lastResult = lastResult;
    write(st);
    if (outcome.chestEarned) { const id = winChestId(); const a = id ? addChest(id, 'competitive:win') : false; if (a) lastResult.chestEarned = id; if (a === 'pending') lastResult.chestPending = true; }
    if (outcome.newRanks.length) lastResult.firstReach = grantFirstReach(outcome.newRanks);
    ctx.store.update((s) => { if (s.competitive) s.competitive.lastResult = lastResult; });
    emit('competitive:result', lastResult);
    if (outcome.rankUp) emit('competitive:rankUp', { rankId: outcome.rankAfter });
    try { ctx.store.saveNow?.(); } catch { /* nada */ }
    return lastResult;
  }
  function winChestId() { const ch = comp()?.chests || []; return (ch.find((c) => c.id === 'comp_victoria') || ch[0])?.id || null; }

  /** Una batalla competitiva empezada y nunca terminada (recarga, salir a mitad) cuenta como derrota, con las protecciones. */
  function settleAbandoned() {
    const st = raw();
    if (!st?.active) return null;
    if (ctx.router?.current === 'battle') return null;
    return recordResult({ modeId: modeId(), result: 'lose', crowns: 0, mathCorrect: 0, mathWrong: 0, abandoned: true });
  }

  function lastResult() { return raw()?.lastResult || null; }
  function markResultShown() { ctx.store.update((s) => { if (s.competitive?.lastResult) s.competitive.lastResult.shown = true; }); }

  // ---------------------------------------------------------------- Recompensa de fin de temporada (una sola vez)
  function pendingSeasonReward() { return raw()?.pendingSeasonReward || null; }
  /** Reclama la recompensa de temporada pendiente (y las acumuladas). Idempotente: la segunda vez devuelve null. */
  function claimSeasonReward() {
    const p = pendingSeasonReward();
    if (!p) return null;
    ctx.store.update((s) => {
      s.competitive.pendingSeasonReward = null;
      const idx = new Set([p.seasonIndex, ...(p.extra || []).map((x) => x.seasonIndex)]);
      for (const h of s.competitive.history || []) if (idx.has(h.index)) h.rewardsClaimed = true;
    });
    const out = { gold: 0, gems: 0, chests: [], chestsPending: 0, seasons: [] };
    for (const r of [p, ...(p.extra || [])]) {
      out.seasons.push(r.seasonName || '');
      if (r.gold || r.gems) { try { const g = ctx.rewards?.grant?.({ gold: r.gold || 0, gems: r.gems || 0 }, `competitive:season:${r.seasonIndex}`, { modifiers: false }); out.gold += g?.gold ?? r.gold ?? 0; out.gems += g?.gems ?? r.gems ?? 0; } catch (e) { console.warn('[competitive] temporada', e); } }
      if (r.chest) { const a = addChest(r.chest, `competitive:season:${r.seasonIndex}`); if (a) out.chests.push(r.chest); if (a === 'pending') out.chestsPending++; }
    }
    try { ctx.store.saveNow?.(); } catch { /* nada */ }
    emit('competitive:seasonRewardClaimed', out);
    return out;
  }

  // ---------------------------------------------------------------- Eventos
  ctx.bus?.on?.('app:ready', () => { try { ensure(); } catch (e) { console.warn('[competitive] ensure', e); } });
  ctx.bus?.on?.('trophies:changed', () => { try { if (!raw()?.unlocked) ensure({ settle: false }); } catch (e) { console.warn(e); } });
  ctx.bus?.on?.('battle:started', (p = {}) => {
    if (p.modeId !== modeId()) return;
    ctx.store.update((s) => { s.competitive = normalizeCompetitiveState(s.competitive); s.competitive.active = { matchId: s.competitive.match?.id || null, t: Date.now() }; });
  });
  ctx.bus?.on?.('battle:ended', (p = {}) => { if (p.modeId === modeId()) { try { recordResult(p); } catch (e) { console.warn('[competitive] resultado', e); } } });
  ctx.bus?.on?.('ui:navigate', (p = {}) => { if (p.screen !== 'battle' && !p.inPlace && raw()?.active) { try { ctx.competitive.settleAbandoned(); } catch (e) { console.warn(e); } } });

  return {
    provider, enabled, config: comp, state, ensure, isUnlocked, unlockProgress, bestTrophies, need,
    shouldCelebrate, markCelebrated, season, progress, rank, division, leaderboard, bests, seasonStats, nextSeasonReward, arena,
    findOpponent, currentMatch, battleParams, startBattle, recordResult, settleAbandoned, lastResult, markResultShown,
    pendingSeasonReward, claimSeasonReward, modeId,
    migrate: (save) => migrateCompetitive(save, { unlockTrophies: need() }),
  };
}
