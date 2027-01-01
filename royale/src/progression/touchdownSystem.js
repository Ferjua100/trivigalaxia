// ctx.touchdown — sistema de Touchdown Royale (3.0, spec §7.8). Progresión SEPARADA del modo clásico:
// trofeos Touchdown, estadios (solo visuales), estadísticas, camino de trofeos, cofre cada 2 victorias (winChestEvery), historial,
// misiones y Pizarra del entrenador (touchdownMissions.js), introducción y partida pendiente (abandono = derrota).
// La lógica pura está en touchdown.js; aquí solo se guarda y se conceden premios con ctx.rewards / ctx.chests.
//
// Decisión documentada: finishMatch NUNCA llama a processBattleResult ni emite battle:ended, así que los trofeos clásicos,
// save.stats, las misiones clásicas, el Competitivo y el historial de batallas no cambian con una partida de Touchdown.
// Los logros de Touchdown (category 'touchdown', por stat path touchdown.*) se revisan solos con state:changed.
import { now as clockNow } from '../core/time.js';
import {
  TD_SCHEMA, defaultTouchdownState, normalizeTouchdownState, migrateTouchdown, unlockedStadiums, currentStadium, nextStadium,
  applyMatch, applyAbandon, startMatch, aiSkillFor, difficultyFor, winRate, topScoringCard, roadState as roadStateOf,
  claimRoadStep, claimableSteps,
} from './touchdown.js';
import { createTouchdownMissions } from './touchdownMissions.js';
import { tdMathConfig, stadiumTables, resolveTables, warmupStartElixir, warmupBonus, openPrizeRound, resolvePrizeRound, normalizePrizeRound } from './touchdownMath.js';

export const TOUCHDOWN_MODE_ID = 'touchdown';
/**
 * Pantallas en las que una partida de Touchdown sigue viva o se está cerrando (combate y resultados): mientras se esté en
 * ellas, la partida pendiente no se liquida como abandono. Al ir a cualquier otra pantalla sin finishMatch, cuenta como derrota.
 */
export const TD_BATTLE_SCREENS = ['touchdownBattle', 'touchdownResults', 'onlineBattle'];
/** Online: tras recargar, la partida se puede retomar durante este tiempo (no se liquida como abandono mientras). */
export const ONLINE_REJOIN_MS = 25000;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Separa los cofres de una recompensa (van al inventario con buzón) del resto (rewards.grant). Pura. */
export function splitChests(reward = {}) {
  const rest = { ...(reward || {}) };
  const chests = [rest.chest, ...(Array.isArray(rest.chests) ? rest.chests : [])].filter((x) => typeof x === 'string' && x);
  delete rest.chest; delete rest.chests; delete rest.chestChance; delete rest.description; delete rest.chestFrom;
  return { rest, chests };
}

export function createTouchdown(ctx) {
  const content = () => ctx.content || {};
  const td = () => content().touchdown || null;
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const nowMs = () => clockNow().getTime();
  const raw = () => ctx.store.get()?.touchdown;
  const state = () => normalizeTouchdownState(raw(), content());
  const write = (st, opts) => ctx.store.update((s) => { s.touchdown = st; }, opts);
  const save = () => { try { ctx.store.saveNow?.(); } catch { /* nada */ } };
  let abandonNotice = null;
  let lastGranted = null;

  function enabled() { return !!td()?.stadiums?.length && (!content().modesById || !!content().modesById[TOUCHDOWN_MODE_ID]); }
  function modeId() { return content().modesById?.[TOUCHDOWN_MODE_ID] ? TOUCHDOWN_MODE_ID : ((content().modes || []).find((m) => m.handler === 'touchdown')?.id || TOUCHDOWN_MODE_ID); }

  /** Crea o sanea save.touchdown (idempotente). Nunca toca los campos del clásico. */
  function ensure() {
    const s = ctx.store.get();
    if (!s) return null;
    const st = normalizeTouchdownState(s.touchdown, content());
    if (!isObj(s.touchdown) || JSON.stringify(st) !== JSON.stringify(s.touchdown)) write(st, { silent: true });
    return st;
  }

  // ---------------------------------------------------------------- Consultas
  function stadiums() {
    const st = state();
    const un = new Set(unlockedStadiums(st, content()).map((x) => x.id));
    const cur = currentStadium(st, content())?.id || null;
    return (td()?.stadiums || []).map((x) => ({ ...x, unlocked: un.has(x.id), selected: x.id === cur, missing: Math.max(0, num(x.trophies) - st.bestTrophies) }));
  }
  function stadium() { return currentStadium(state(), content()); }
  function next() { return nextStadium(state(), content()); }
  /** Elige estadio (solo desbloqueados). null = «el más alto desbloqueado». → true si se aplicó. */
  function selectStadium(id = null) {
    const st = state();
    if (id != null && !unlockedStadiums(st, content()).some((x) => x.id === id)) return false;
    st.stadiumSelected = id || null;
    write(st);
    emit('touchdown:stadiumSelected', { stadiumId: currentStadium(st, content())?.id || null });
    return true;
  }
  function trophies() { return state().trophies; }
  function bestTrophies() { return state().bestTrophies; }
  function aiSkill() { return aiSkillFor(state(), content()); }
  function difficulty() { return difficultyFor(aiSkill(), content()); }
  /** Estadísticas con derivados (porcentaje de victorias, carta que más anota). */
  function stats() {
    const st = state();
    return { ...st.stats, winRate: winRate(st), topCard: topScoringCard(st), trophies: st.trophies, bestTrophies: st.bestTrophies, chestWins: st.chestWins,
      chestEvery: num(td()?.winChestEvery, 3), stadiumsUnlocked: unlockedStadiums(st, content()).length, stadiumsTotal: (td()?.stadiums || []).length };
  }
  function history() { return state().history; }
  function lastMatch() { return state().lastMatch; }
  function chestProgress() { const st = state(); const every = Math.max(1, num(td()?.winChestEvery, 3)); return { wins: st.chestWins, every, left: every - st.chestWins, chestId: td()?.winChest || null }; }

  // ---------------------------------------------------------------- Introducción y celebraciones de estadio
  function introSeen() { return !!raw()?.introSeen; }
  function markIntroSeen() { const st = state(); if (st.introSeen) return; st.introSeen = true; write(st); }
  /** Estadio desbloqueado cuya celebración aún no se ha mostrado (o null). */
  function pendingStadiumCelebration() {
    const st = state();
    return unlockedStadiums(st, content()).find((x) => !st.celebratedStadiums.includes(x.id)) || null;
  }
  function markStadiumCelebrated(id) {
    const st = state();
    if (!id || st.celebratedStadiums.includes(id)) return;
    st.celebratedStadiums.push(id); write(st);
  }

  // ---------------------------------------------------------------- Entrega de premios
  /** Concede una recompensa: cofres al inventario (buzón si está lleno, nunca se pierden), el resto con ctx.rewards.grant. */
  function deliver(reward, source, { modifiers = false } = {}) {
    const { rest, chests } = splitChests(reward);
    const out = { gold: 0, gems: 0, xp: 0, cards: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], chests: [], chestsPending: 0 };
    if (Object.keys(rest).some((k) => rest[k] != null && rest[k] !== 0 && !(Array.isArray(rest[k]) && !rest[k].length))) {
      try {
        const g = ctx.rewards?.grant?.(rest, source, { modifiers }) || null;
        if (g) {
          out.gold += num(g.gold); out.gems += num(g.gems); out.xp += num(g.xp);
          out.cards.push(...(g.cards || [])); out.cosmetics.push(...(g.cosmetics || []));
          out.cosmeticItems.push(...(g.cosmeticItems || [])); out.cosmeticDuplicates.push(...(g.cosmeticDuplicates || []));
        }
      } catch (e) { console.warn('[touchdown] grant', e); }
    }
    for (const chestId of chests) {
      const r = addChest(chestId, source);
      if (r) out.chests.push(chestId);
      if (r === 'pending') out.chestsPending++;
    }
    return out;
  }
  /** Cofre Touchdown con su reloj normal; si el inventario está lleno espera en el buzón. → true | 'pending' | false */
  function addChest(chestId, source) {
    try { const r = ctx.chests?.add?.(chestId, source, { instant: false, pendingIfFull: true }); return r === 'pending' ? 'pending' : !!r; } catch (e) { console.warn('[touchdown] cofre', e); return false; }
  }
  const mergeInto = (a, b) => {
    a.gold += b.gold; a.gems += b.gems; a.xp += b.xp; a.cards.push(...b.cards); a.cosmetics.push(...b.cosmetics);
    a.cosmeticItems.push(...b.cosmeticItems); a.cosmeticDuplicates.push(...b.cosmeticDuplicates); a.chests.push(...b.chests); a.chestsPending += b.chestsPending;
    return a;
  };

  // ---------------------------------------------------------------- Camino de trofeos
  function roadState() { return roadStateOf(state(), content()); }
  function claimableCount() { return claimableSteps(state(), content()).length; }
  /** Reclama un paso del camino (una sola vez). → resumen concedido | null */
  function claimRoad(stepId) {
    const r = claimRoadStep(state(), stepId, content());
    if (!r.ok) return null;
    write(r.state);
    const sum = deliver(r.reward, `touchdown:road:${r.step.id}`);
    sum.stepId = r.step.id; sum.trophies = num(r.step.trophies);
    emit('touchdown:roadClaimed', { stepId: r.step.id, trophies: sum.trophies });
    save();
    return sum;
  }
  /** Reclama todos los pasos disponibles. → resumen combinado (steps: ids) */
  function claimAllRoad() {
    const total = { gold: 0, gems: 0, xp: 0, cards: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], chests: [], chestsPending: 0, steps: [] };
    for (const st of claimableSteps(state(), content())) { const s = claimRoad(st.id); if (s) { mergeInto(total, s); total.steps.push(st.id); } }
    return total;
  }
  /** Al desbloquear un estadio se entregan una vez el cofre y los cosméticos de su paso del camino. */
  function grantStadiumSteps(stadiumIds = []) {
    const total = { gold: 0, gems: 0, xp: 0, cards: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], chests: [], chestsPending: 0, steps: [] };
    const road = td()?.road || td()?.trophyRoad || [];
    for (const sid of stadiumIds) {
      const sd = td()?.stadiumsById?.[sid] || (td()?.stadiums || []).find((x) => x.id === sid);
      const step = road.find((x) => x.stadium === sid) || (sd ? road.find((x) => num(x.trophies) === num(sd.trophies) && num(x.trophies) > 0) : null);
      if (!step) continue;
      const s = claimRoad(step.id);
      if (s) { mergeInto(total, s); total.steps.push(step.id); }
    }
    return total;
  }

  // ---------------------------------------------------------------- Partida
  /** Parámetros de la pantalla de combate de Touchdown. */
  function matchParams(extra = {}) {
    const st = state();
    const sd = currentStadium(st, content());
    const seed = ((nowMs() % 2147483647) ^ Math.imul(st.stats.battles + 1, 2654435761)) >>> 0;
    return { modeId: modeId(), stadiumId: sd?.id || null, tdSkill: aiSkillFor(st, content()), tdTrophies: st.trophies, seed: seed || 1, ...extra };
  }
  /** Marca el inicio (abandonar = derrota). → clave de la partida */
  function markStarted({ stadiumId = null, opponent = null, online = null } = {}) {
    const st0 = state();
    const st = startMatch(st0, { now: nowMs(), stadiumId: stadiumId || currentStadium(st0, content())?.id || null, opponent }, content());
    // Online: partida contra un compañero (para no liquidarla mientras aún se puede volver tras recargar).
    if (online) st.pendingMatch.online = { mode: 'touchdown', ...(typeof online === 'object' ? online : {}) };
    st.pendingMatch.key = `td_${st.pendingMatch.t.toString(36)}_${st.stats.battles}`;
    write(st, { silent: true });
    save();
    emit('touchdown:started', { stadiumId: st.pendingMatch.stadiumId, key: st.pendingMatch.key });
    return st.pendingMatch.key;
  }
  function isPending() { return !!raw()?.pendingMatch; }

  /**
   * Cierra una partida de Touchdown. Orden (spec §7.8): partida pendiente fuera, estadísticas, trofeos + suelo + estadios
   * nuevos (+ touchdown:stadium y sus premios del camino), tabla de recompensa (no si fue una rendición temprana), cofre cada
   * N victorias, historial, eventos touchdown:ended / won / lost y guardado. → resumen concedido
   */
  function finishMatch(summary = {}) {
    if (!td()) return null;
    summary = ctx.caja.batalla(summary);   // [web]
    if (summary?.key && lastGranted?.key === summary.key) return lastGranted;   // llamada repetida: mismo resumen
    const before = state();
    const key = summary?.key || before.pendingMatch?.key || null;
    // 3.2: partida online con copas → ni trofeos Touchdown, ni estadios, ni suelo, ni pasos de estadio (las copas Online las
    // cambia ctx.onlineRoad.recordResult desde onlineBattle.js). Cofre cada N victorias, tabla, Ronda de premio y eventos, igual.
    const onlineRanked = !!summary?.online && !summary.online.friendly;
    const r = applyMatch(before, { ...summary, stadiumId: summary.stadiumId ?? before.pendingMatch?.stadiumId ?? currentStadium(before, content())?.id ?? null },
      content(), { now: nowMs(), ...(onlineRanked ? { noTrophies: true } : {}) });
    write(r.state);
    const granted = {
      key, modeId: modeId(), result: r.result, score: r.historyEntry.score[0], enemyScore: r.historyEntry.score[1],
      trophiesBefore: r.trophiesBefore, trophiesAfter: r.trophiesAfter, trophyDelta: r.delta, protected: r.protected, floorApplied: r.floorApplied,
      shutout: r.shutout, comeback: r.comeback, overtimeWin: r.overtimeWin, overtime: !!summary.overtime, scored: r.scored,
      newStadiums: r.newStadiums.map((id) => td()?.stadiumsById?.[id]).filter(Boolean), stadiumId: r.historyEntry.stadiumId,
      gold: 0, gems: 0, xp: 0, cards: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], chests: [], chestsPending: 0,
      chestEarned: null, chestPending: false, chestProgress: null, roadSteps: [], rewardsEligible: r.rewardsEligible, abandoned: !!summary.abandoned,
      ...(onlineRanked ? { online: true } : {}),
    };
    // Estadios nuevos: evento (misiones) y los premios de su paso del camino, una sola vez.
    for (const id of r.newStadiums) emit('touchdown:stadium', { stadiumId: id });
    if (r.newStadiums.length && !onlineRanked) { const g = grantStadiumSteps(r.newStadiums); mergeInto(granted, g); granted.roadSteps = g.steps; }
    // Recompensa de la tabla (td_win / td_lose / td_draw). Su oro es el «oro del partido» de la Ronda de premio.
    let matchGold = 0;
    if (r.rewardTable) {
      let rw = {};
      try { rw = ctx.rewards?.rollTable?.(r.rewardTable) || {}; } catch (e) { console.warn('[touchdown] tabla', e); }
      const d = deliver(rw, `touchdown:${r.result}`, { modifiers: true });
      matchGold = num(d.gold);
      mergeInto(granted, d);
    }
    // Ronda de premio (resultados): solo si el partido dio oro. Una por partido (la clave evita dar el oro extra dos veces).
    {
      const prKey = key || `td_${nowMs().toString(36)}`;
      write(openPrizeRound(state(), { key: prKey, baseGold: matchGold, stadiumId: r.historyEntry.stadiumId }), { silent: true });
      granted.matchGold = matchGold;
      granted.prizeRound = matchGold > 0 ? { key: prKey, baseGold: matchGold, stadiumId: r.historyEntry.stadiumId } : null;
    }
    // Cofre cada N victorias.
    if (r.chestEarned) {
      const a = addChest(r.chestEarned, 'touchdown:win');
      if (a) { granted.chestEarned = r.chestEarned; granted.chests.push(r.chestEarned); }
      if (a === 'pending') { granted.chestPending = true; granted.chestsPending++; }
    }
    granted.chestProgress = chestProgress();
    granted.stats = stats();
    // Eventos propios (las anotaciones touchdown:scored las emite la pantalla de combate en directo).
    const payload = { result: r.result, score: granted.score, enemyScore: granted.enemyScore, shutout: r.shutout, overtime: granted.overtime,
      comeback: r.comeback, stadiumId: granted.stadiumId, trophies: r.trophiesAfter, trophyDelta: r.delta, abandoned: granted.abandoned };
    emit('touchdown:ended', payload);
    if (r.result === 'win') emit('touchdown:won', payload);
    else if (r.result === 'lose') emit('touchdown:lost', payload);
    if (r.delta) emit('touchdown:trophies', { trophies: r.trophiesAfter, delta: r.delta });
    try { ctx.achievements?.check?.(); } catch { /* el programador de logros lo revisará con state:changed */ }
    save();
    lastGranted = granted;
    return granted;
  }

  /** Partida empezada y nunca terminada (recarga o cierre): cuenta como derrota solo en Touchdown. → resumen | null */
  function settleAbandoned({ force = false } = {}) {
    const st = state();
    if (!st.pendingMatch) return null;
    if (!force && TD_BATTLE_SCREENS.includes(ctx.router?.current)) return null;
    // Online recién cortado (recarga): aún se puede volver a la partida; la pantalla Online la liquida si no se vuelve.
    if (!force && st.pendingMatch.online) {
      const op = ctx.store?.get?.()?.online?.pending;
      if (op && Date.now() - (Number(op.at) || 0) < ONLINE_REJOIN_MS) return null;
    }
    const r = applyAbandon(st, content(), { now: nowMs() });
    if (!r) return null;
    write(r.state);
    const payload = { result: 'lose', score: 0, enemyScore: 0, shutout: false, overtime: false, comeback: false, stadiumId: r.historyEntry.stadiumId,
      trophies: r.trophiesAfter, trophyDelta: r.delta, abandoned: true };
    emit('touchdown:ended', payload);
    emit('touchdown:lost', payload);
    if (r.delta) emit('touchdown:trophies', { trophies: r.trophiesAfter, delta: r.delta });
    save();
    // Online (3.2): sin trofeos Touchdown; el aviso de copas Online lo da quien liquida save.online.pending.
    abandonNotice = { trophyDelta: r.delta, trophies: r.trophiesAfter, ...(st.pendingMatch.online ? { online: true } : {}) };
    return abandonNotice;
  }
  /** Aviso de abandono liquidado (una sola vez, para el toast de main.js). */
  function consumeAbandonNotice() { const n = abandonNotice; abandonNotice = null; return n; }

  // ---------------------------------------------------------------- Multiplicaciones antes y después del partido
  /** Tablas que permite el profe (dificultad fijada en Ajustes del profe o en la operación de multiplicar) o null. */
  function teacherTables() {
    const m = ctx.math;
    if (!m?.getOperations) return null;
    try {
      const op = m.getOperations().find((o) => o.type === 'multiplication' && o.enabled) || m.getOperations().find((o) => o.type === 'multiplication');
      if (!op) return null;
      // Ajustes por clase/ordenador: tablas personalizadas de las multiplicaciones (de una cifra) mandan (design/math_class §8).
      if (op.custom?.tables?.length && !(op.custom.digitsA > 1)) return op.custom.tables.slice();
      const d = op.lockedDifficulty || (m.isDifficultyLocked?.() ? m.getDifficulty?.() : null);
      if (!d) return null;
      const t = op.difficulty?.[d]?.tables || op.params?.tables || null;
      return Array.isArray(t) && t.length ? t.slice() : null;
    } catch { return null; }
  }
  /** Tablas del estadio (cruzadas con las del profe si las ha limitado). */
  function mathTables(stadiumId = null) {
    const id = stadiumId || stadium()?.id || null;
    return resolveTables(stadiumTables(content(), id), teacherTables());
  }
  function mathConfig() { return tdMathConfig(content()); }
  /** Multiplicaciones acertadas en Touchdown (calentamientos, rondas de premio y retos de cofres Touchdown). */
  function mathCorrect() { return num(raw()?.mathCorrect); }
  function addMathCorrect(n = 1) {
    const k = Math.max(0, Math.floor(num(n)));
    if (!k) return mathCorrect();
    const st = state();
    st.mathCorrect = num(st.mathCorrect) + k;
    write(st);
    emit('touchdown:mathCorrect', { total: st.mathCorrect, delta: k });
    return st.mathCorrect;
  }
  /** Energía inicial del jugador con `correct` aciertos en el calentamiento (y el extra). */
  function warmup(correct = 0) { return { startElixir: warmupStartElixir(correct, content()), bonus: warmupBonus(correct, content()) }; }
  /** Ronda de premio pendiente del partido `key` (o la última si no se da clave) → { key, baseGold, stadiumId } | null */
  function prizeRound(key = null) {
    const pr = normalizePrizeRound(raw()?.prizeRound);
    if (!pr || pr.done || (key && pr.key !== key)) return null;
    return { key: pr.key, baseGold: pr.baseGold, stadiumId: pr.stadiumId };
  }
  /**
   * Cobra la Ronda de premio (una sola vez por partido). correct = aciertos (0..3) o null = «Cobrar sin jugar».
   * El oro base ya se dio al terminar el partido; aquí solo se suma el extra. → { base, mult, total, bonus, correct, already? } | null
   */
  function claimPrizeRound(key, correct = null) {
    const r = resolvePrizeRound(state(), key, correct, content());
    if (!r.ok) return r.reason === 'done' ? { ...r.result, already: true } : null;
    write(r.state);   // primero se cierra (así nunca se cobra dos veces) y después se da el oro extra
    save();
    if (r.result.bonus > 0) {
      if (ctx.rewards?.grant) deliver({ gold: r.result.bonus }, `touchdown:prizeRound:${key}`);
      else { try { ctx.wallet?.add?.({ gold: r.result.bonus }, 'touchdown:prizeRound'); } catch { /* nada */ } }
    }
    emit('touchdown:prizeRound', { key, ...r.result });
    save();
    return r.result;
  }

  // ---------------------------------------------------------------- Misiones y Pizarra
  const missions = createTouchdownMissions(ctx);

  ctx.bus?.on?.('app:ready', () => {
    try { ensure(); } catch (e) { console.warn('[touchdown] ensure', e); }
    try { settleAbandoned(); } catch (e) { console.warn('[touchdown] abandono', e); }
  });
  ctx.bus?.on?.('ui:navigate', (p = {}) => {
    if (TD_BATTLE_SCREENS.includes(p.screen) || p.inPlace || !raw()?.pendingMatch) return;
    try { ctx.touchdown.settleAbandoned(); } catch (e) { console.warn(e); }
  });

  return {
    TD_SCHEMA, enabled, modeId, config: td, ensure, state, stadiums, currentStadium: stadium, nextStadium: next, selectStadium,
    trophies, bestTrophies, aiSkill, difficulty, stats, history, lastMatch, chestProgress,
    matchParams, markStarted, isPending, finishMatch, settleAbandoned, consumeAbandonNotice, deliver,
    roadState, claimRoad, claimAllRoad, claimableCount,
    missions, coachBoard: missions.coachBoard,
    mathConfig, mathTables, teacherTables, mathCorrect, addMathCorrect, warmup, prizeRound, claimPrizeRound,
    introSeen, markIntroSeen, pendingStadiumCelebration, markStadiumCelebrated,
    defaultState: () => defaultTouchdownState(content()),
    migrate: (sv) => migrateTouchdown(sv, content()),
  };
}
