// ctx.duo — modo 2 VS 2 online (design/two_v_two/ARCHITECTURE.md §7.2): copas 2 vs 2, Camino 2 vs 2 y estadísticas PROPIAS
// (save.duo). La lógica pura está en duoRoad.js; aquí solo se guarda y se entregan los premios:
//   - oro, gemas y experiencia con ctx.rewards.grant(…, { modifiers: false });
//   - cofres con ctx.chests.add(…, { instant: true, pendingIfFull: true }) (con el inventario lleno esperan en el buzón);
//   - cosméticos exclusivos con ctx.cosmetics.grant(…, 'duoRoad').
// Sistema INDEPENDIENTE: nunca escribe save.online.roads (copas Online), save.onlineLeague, save.trophies, save.competitive
// ni save.clanWar, y no emite onlineRoad:trophies (estas copas NO cuentan para desbloquear la Liga Online).
// El ÚNICO sitio que cambia las copas por una partida es recordResult, una vez por sala (el id de la sala es la clave de
// idempotencia: recargar, un doble final o volver a entrar no cambian nada); el abandono lo cobra settleAbandon.
// Eventos: duo:trophies { before, after, delta, protectedBy, season? } · duo:result { …outcome } · duo:claimed { stepId, trophies }
//          · duo:season { season, reset }.
import {
  duoConfig, defaultDuoState, normalizeDuoState, duoRoadState, claimDuoStep, markDuoBattle, applyDuoResult, applyDuoSeason, duoStatsLine, duoResultLine, hasDuoGames,
} from './duoRoad.js';

const emptySum = () => ({ gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], convertedChests: [], pendingChests: [], chestsPending: 0 });

export function createDuo(ctx) {
  let cfgCache = null; let cfgFor = null;
  const config = () => { if (cfgFor !== ctx.content) { cfgFor = ctx.content; cfgCache = duoConfig(ctx.content || {}); } return cfgCache; };
  const emit = (e, p) => { try { ctx.bus?.emit?.(e, p); } catch { /* nada */ } };
  const saveNow = () => { try { ctx.store.saveNow?.(); } catch { /* nada */ } };
  const state = () => normalizeDuoState(ctx.store.get()?.duo);
  const write = (st) => ctx.store.update((s) => { s.duo = normalizeDuoState(st); });
  // Reloj del servidor (el de los Caminos Online): updatedAt se compara con el «curso nuevo» del profe.
  const clock = (now) => (Number(now) > 0 ? Number(now) : (ctx.onlineRoad?.serverNow?.() || Date.now()));
  /** ¿Hay modo 2 vs 2 en el contenido de este juego? */
  const enabled = () => !!ctx.content?.duo;

  function trophies() { return state().trophies; }
  function best() { return state().best; }
  function road() { return duoRoadState(config(), state()); }
  function claimableCount() { return enabled() ? road().claimableCount : 0; }

  function addChest(sum, chestId, source) {
    if (!chestId || !ctx.chests?.add) return;
    try {
      const a = ctx.chests.add(chestId, source, { instant: true, pendingIfFull: true });
      if (a === 'pending') { sum.pendingChests.push(chestId); sum.chestsPending++; } else if (a) sum.chests.push(chestId);
    } catch (e) { console.warn('[duo] cofre', e); }
  }
  function addCurrency(sum, rw, source) {
    const gold = Number(rw.gold) > 0 ? Number(rw.gold) : 0; const gems = Number(rw.gems) > 0 ? Number(rw.gems) : 0;
    if (!gold && !gems) return;
    try { const g = ctx.rewards?.grant?.({ ...(gold ? { gold } : {}), ...(gems ? { gems } : {}) }, source, { modifiers: false }); sum.gold += g?.gold ?? gold; sum.gems += g?.gems ?? gems; }
    catch (e) { console.warn('[duo] monedas', e); }
  }
  function addCosmetics(sum, ids) {
    for (const cid of Array.isArray(ids) ? ids : []) {
      if (!ctx.content?.cosmeticsById?.[cid] || ctx.cosmetics?.isOwned?.(cid)) continue;
      try { ctx.cosmetics?.grant?.(cid, 'duoRoad', { applyCompensation: false }); sum.cosmetics.push(cid); } catch (e) { console.warn('[duo] cosmético', e); }
    }
  }

  /** Reclama un paso del Camino 2 vs 2 (una sola vez). → resumen concedido (para showRewardModal) + { stepId, trophies } | null. */
  function claim(stepId) {
    if (!enabled()) return null;
    let r;
    try { r = claimDuoStep(config(), state(), stepId); } catch { return null; }
    write(r.state);
    const sum = emptySum();
    const rw = r.step.reward || {};
    const source = `duoRoad:${r.step.id}`;
    addCurrency(sum, rw, source);
    addChest(sum, rw.chest, source);
    addCosmetics(sum, rw.cosmetics);
    sum.stepId = r.step.id; sum.trophies = Number(r.step.trophies) || 0; sum.duo = true;
    emit('duo:claimed', { stepId: r.step.id, trophies: sum.trophies });
    saveNow();
    return sum;
  }
  /** Reclama todos los pasos disponibles. → resumen combinado (steps: ids) */
  function claimAll() {
    const total = { ...emptySum(), duo: true, steps: [] };
    for (const st of road().steps.filter((x) => x.claimable)) {
      const s = claim(st.id);
      if (!s) continue;
      total.gold += s.gold; total.gems += s.gems;
      for (const k of ['chests', 'cosmetics', 'pendingChests']) total[k].push(...s[k]);
      total.chestsPending += s.chestsPending; total.steps.push(st.id);
    }
    return total;
  }

  /** Cosméticos de pasos YA cobrados que aún no se tienen (p. ej. el contenido llegó después que el guardado): solo añade. → [ids] */
  function syncCosmetics() {
    if (!enabled() || !ctx.cosmetics?.grant) return [];
    const sum = emptySum();
    const claimed = new Set(state().claimed);
    for (const st of config().road) if (claimed.has(st.id)) addCosmetics(sum, st.reward?.cosmetics);
    if (sum.cosmetics.length) saveNow();
    return sum.cosmetics;
  }
  try { ctx.bus?.on?.('app:ready', () => syncCosmetics()); } catch { /* nada */ }

  /** Empieza una partida 2 vs 2 (la liquidación del abandono usa además save.online.pending con duo: true). */
  function battleStarted({ room, code = null, mate = null, rivals = null, now = null } = {}) {
    if (!room) return;
    write(markDuoBattle(state(), { room, code, mate, rivals, at: clock(now) }));
    saveNow();
  }

  /** Oro y experiencia de la partida (los de una partida online normal). Solo esos dos: ni cofres ni cartas. */
  function matchReward(result) {
    const out = { gold: 0, xp: 0 };
    try {
      const table = result === 'win' ? 'battle_win' : result === 'lose' ? 'battle_lose' : 'battle_draw';
      let arenaId = null; try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
      const r = ctx.rewards?.rollTable?.(table, { arenaId }) || {};
      const gold = Number(r.gold) > 0 ? Math.floor(Number(r.gold)) : 0; const xp = Number(r.xp) > 0 ? Math.floor(Number(r.xp)) : 0;
      if (gold || xp) {
        const g = ctx.rewards?.grant?.({ ...(gold ? { gold } : {}), ...(xp ? { xp } : {}) }, 'duo:match', { modifiers: false });
        out.gold = g?.gold ?? gold; out.xp = g?.xp ?? xp;
      }
    } catch (e) { console.warn('[duo] premio de la partida', e); }
    return out;
  }

  /**
   * Resultado de una partida 2 vs 2. o = { room, result: 'win'|'lose'|'draw', now?, mateLeft?, solo?, abandoned? }.
   * Idempotente por sala: la segunda vez no cambia nada ni da premio (duplicate: true).
   * → { result, before, after, delta, protectedBy, abandoned, solo, mateLeft, room, at, duplicate, granted: { gold, xp }, line }
   */
  function recordResult(o = {}) {
    const cfg = config();
    const before = state();
    const r = applyDuoResult(cfg, before, { ...o, now: clock(o.now) });
    if (r.duplicate) return { ...(r.outcome || { result: null, before: before.trophies, after: before.trophies, delta: 0, protectedBy: null, abandoned: false, solo: false, mateLeft: false, room: o.room || null }), duplicate: true, granted: { gold: 0, xp: 0 }, line: duoResultLine(r.outcome, cfg) };
    write(r.state);
    const granted = r.outcome.abandoned ? { gold: 0, xp: 0 } : matchReward(r.outcome.result);
    emit('duo:trophies', { before: r.outcome.before, after: r.outcome.after, delta: r.outcome.delta, protectedBy: r.outcome.protectedBy });
    emit('duo:result', { ...r.outcome });
    saveNow();
    return { ...r.outcome, duplicate: false, granted, line: duoResultLine(r.outcome, cfg) };
  }

  /** Partida 2 vs 2 abandonada (salir, baja por caída, recarga sin volver): derrota, sin premio, una sola vez por sala. → outcome | null */
  function settleAbandon(pending, { now = null } = {}) {
    const room = pending?.room || state().pending?.room || null;
    if (!room) return null;
    return recordResult({ room, result: 'lose', now, abandoned: true });
  }

  /** La partida no llegó a empezar (alguien se fue en la cuenta atrás): se olvida, sin resultado ni copas. */
  function cancelBattle(room) {
    const st = state();
    if (!st.pending || (room && st.pending.room !== room)) return;
    write({ ...st, pending: null });
    saveNow();
  }

  /** ¿Se aplicó ya esa sala? (la pantalla lo usa para no enseñar dos veces los resultados). */
  function wasApplied(room) { return !!room && state().rooms.includes(room); }

  /** «Empezar curso nuevo» del profe (classes/$code/meta.season): copas 2 vs 2 y récord a 0; lo cobrado se conserva. → { reset } */
  function applySeason(season) {
    const before = state();
    const r = applyDuoSeason(before, season);
    if (r.state.season !== before.season || r.reset) {
      write(r.state);
      emit('duo:season', { season: r.state.season, reset: r.reset });
      if (r.reset) emit('duo:trophies', { before: before.trophies, after: 0, delta: -before.trophies, protectedBy: null, season: true });
      saveNow();
    }
    return { reset: r.reset };
  }
  // El curso nuevo llega por la sala Online (ctx.onlineRoad.applySeason): se aplica aquí a la vez, sin depender de la pantalla.
  try { ctx.bus?.on?.('onlineRoad:season', (e) => { try { applySeason(e?.season); } catch (err) { console.warn('[duo] curso', err); } }); } catch { /* nada */ }

  /** Solo para pruebas: copas y premios cobrados de este dispositivo a cero. */
  function resetLocal() { write(defaultDuoState()); }

  return {
    config, enabled, state, trophies, best, road, claimableCount, claim, claimAll, syncCosmetics, battleStarted, cancelBattle, recordResult, settleAbandon, wasApplied,
    applySeason, statsLine: () => duoStatsLine(state()), hasGames: () => hasDuoGames(state()), lastResult: () => state().lastResult,
    resultLine: (outcome) => duoResultLine(outcome, config()), resetLocal,
  };
}
