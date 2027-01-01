// Online (design/online/ARCHITECTURE.md §10.3-10.4): combate EN DIRECTO contra un compañero de clase, Clásico o Touchdown.
// Los dos clientes simulan el mismo motor (misma semilla, cartas a nivel 9) y solo se envían los comandos (lockstep de
// src/net/lockstep.js). Diferencias con el combate de un jugador (battle.js / touchdownBattle.js, que no cambian):
//   - el motor avanza con driver.frame() (nunca engine.step): si falta la jugada del rival se espera («Esperando al rival…»);
//   - matemáticas deterministas mientras dura la partida (setDeterministicMath, try/finally al salir);
//   - el invitado (bando 1) se ve abajo: el renderer y el HUD dibujan una vista espejo (mirrorView.js);
//   - las preguntas de las cartas «×» y de los poderes se hacen SIN cámara lenta y sin pausa (el tiempo no se para online);
//   - el rival es «👥 Compañero» con su apodo y avatar (nunca «🤖 IA»); emotes por la red (con límite);
//   - rendirse = comando; si el rival se va más de 20 s, ganas («Tu rival se ha ido»); recargar a tiempo = volver.
// Al terminar: Clásico → processBattleResult (premios de la partida; con summary.online NO da trofeos clásicos) → results;
// Touchdown → ctx.touchdown.finishMatch (premios, cofre cada N victorias y Ronda de premio; sin trofeos Touchdown) →
// touchdownResults. Las copas Online de la modalidad cambian en UN solo sitio: ctx.onlineRoad.recordResult (granted.onlineRoad).
// Además, estadísticas online.
// AMISTOSA (room.meta.friendly, fijado al crear la sala): mismo combate (nivel 9, preguntas sin cámara lenta, emotes,
// rendirse, desconexión), con la etiqueta «🤝 Amistosa» en pantalla, pero SIN nada de lo anterior: ni trofeos, ni premios, ni
// estadísticas de la Subida de trofeos, ni Ronda de premio; no se marca como combate empezado (salir a mitad = derrota
// amistosa, sin trofeos). Solo cuenta en las estadísticas de amistosas y en el historial (marcada «Amistosa»).
// ELECCIÓN (room.meta.draft, design/draft §4.5): una amistosa (todo lo anterior) cuyos mazos salen de la fase de elección
// (semilla de la sala + elecciones; buildOnlineBattleConfig ignora los mazos publicados). Etiqueta «🃏 Elección».
// GUERRA DE CLANES (room.meta.war, design/clan_wars §9.5): la única partida online con los niveles REALES de cada jugador
// (cartas y torres; manejador 'onlineWar'). Etiqueta «⚔️ Guerra»; al empezar gasta el mazo de guerra (ctx.clanWar.battleStarted)
// y al terminar apunta los puntos de guerra del clan (ctx.clanWar.recordResult). No cambia ningún trofeo ni copa; da el oro y
// la experiencia de una partida online. Los resultados vuelven a la pestaña Guerra del clan.
// COMPETITIVO ONLINE (room.meta.lg, design/competitive_online §5.3): partida clásica con las reglas del Competitivo (3 min +
// prórroga, nivel 9, Arena de Campeones; las pone buildOnlineBattleConfig). lg 1 = POR LIGA: etiqueta «🏆 Liga Online»; no da
// copas Online ni premios de las tablas de batalla: los puntos de liga y su premio propio los da ctx.onlineLeague.recordResult
// (una sola vez por sala) y después se publica mi fila del ranking. lg 2 = amistosa de Competitivo: una amistosa más.
// params: { mode, room, start: { setup, meta, players, startAt }, classCode, me, rival: { uid, nick, avatar, trophies, cosmetics, code? },
//           war? ({ code, cid, wk, deck }: batalla de guerra recién emparejada; al reincorporarse se usa la pendiente guardada),
//           initial? (reincorporación), origin? ('lobby' | 'clan': adónde vuelve «Otra amistosa») }
import { h } from '../dom.js';
import { buildOnlineBattleConfig } from '../../battle/onlineSetup.js';
import { createBattle } from '../../battle/battleSetup.js';
import { setDeterministicMath } from '../../battle/detMath.js';
import { createBattleRenderer } from '../../battle/battleRenderer.js';
import { createBattleHUD } from '../../battle/battleHUD.js';
import { processBattleResult, markBattleStarted, settleAbandonedBattle } from '../../battle/battleResults.js';
import { TOWER_POS } from '../../battle/arenaLayout.js';
import { createTouchdownFieldPainter, touchdownLookFromCtx } from '../../battle/touchdown/touchdownRenderer.js';
import { TD_FIELD } from '../../battle/touchdown/field.js';
import { playVictoryEffect } from '../fx/victoryEffects.js';
import { registerFxLibrary, FX_MAX_MS } from '../fx/fxCore.js';
import { touchdownSummary, invalidDropText, TD_VICTORY_ANCHORS } from './touchdownBattle.js';
import { currentOnlineSession, publishLeagueRow } from '../onlineClient.js';
import { avatarOf } from './online.js';
import { BONUS_GAP_TICKS } from '../../net/protocol.js';
import { markOnlinePending, recordOnlineResult, clearOnlinePending, settleOnlinePending, onlineStatsLine, friendlyStatsLine, friendlyGranted, onlineMatchStakes } from '../../progression/onlineStats.js';
import { isFriendlyMeta, isWarMeta, isEventMeta, eventKeyOf, isDraftMeta, leagueKind } from '../../net/room.js';
import { leagueResultLine } from '../../progression/onlineLeague.js';
import { LEAGUE_TEXT } from '../onlineLeagueView.js';
import { DRAFT_TEXT } from '../../draft/draftText.js';
import { challengeResultData } from '../../progression/eventChallenge.js';
import { warOutcome, warPoints, warConfig, WAR_MESSAGES } from '../../net/clanWarLogic.js';
import { battleMusicLevel } from '../../audio/audio.js';

let cleanup = null;
const swap = (a, mySide) => (Array.isArray(a) && a.length === 2 && mySide === 1 ? [a[1], a[0]] : a);

/** Configuración que ven el renderer y el HUD: «yo» en el índice 0 (la vista espejo del invitado ya cambia los bandos). */
export function viewConfig(config, mySide, extra = {}) {
  const out = { ...config };
  for (const k of ['names', 'levels', 'decks', 'towerLevels', 'towerTroops', 'towerTroopIds', 'startElixirBySide']) if (k in config) out[k] = swap(config[k], mySide);
  return { ...out, opponent: null, ...extra };
}

/** Resultado final para este jugador cuando el anfitrión decide (resultados distintos al final). */
export function resultForSide(winner, mySide) { return winner == null ? 'draw' : winner === mySide ? 'win' : 'lose'; }

function equipped(ctx, type) {
  let id = null;
  try { id = ctx.cosmetics?.resolveForBattle ? ctx.cosmetics.resolveForBattle(type) : null; } catch { id = null; }
  let def = id ? ctx.content.cosmeticsById?.[id] : null;
  if (!def) { try { def = ctx.cosmetics?.equippedDef?.(type) || null; } catch { def = null; } }
  return def || null;
}

export default {
  id: 'onlineBattle', title: 'Online', showTopBar: false, showNav: false, music: null, blockBack: true,

  mount(root, params = {}, ctx) {
    const content = ctx.content;
    const save = ctx.store.get();
    const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
    const session = currentOnlineSession();
    const room = params.room;
    const isTd = params.mode === 'touchdown';
    const rival = params.rival || {};
    const warRoom = isWarMeta(room?.meta) || isWarMeta(params.start?.meta);
    // Desafío online de un evento (room.meta.ev, inmutable): sin trofeos; el progreso va en ctx.eventChallenge.
    const evRoom = !warRoom && (isEventMeta(room?.meta) || isEventMeta(params.start?.meta));
    const evInfo = evRoom ? (params.ev || (() => {
      const key = eventKeyOf(room?.meta) || eventKeyOf(params.start?.meta) || null;
      try { const p = save.online?.pending; if (p?.evId && (!key || p.ev === key)) return { eventId: p.evId, key: p.ev }; } catch { /* nada */ }
      try { const c = (ctx.eventChallenge?.list?.() || []).find((x) => x.key === key); return c ? { eventId: c.eventId, key } : null; } catch { return null; }
    })()) : null;
    const back = (notice) => {
      if (evRoom) ctx.router.go('events', { ...(evInfo?.eventId ? { event: evInfo.eventId } : {}), tab: 'challenge' }, { replace: true });
      else if (warRoom) ctx.router.go('clan', { tab: 'war' }, { replace: true }); else ctx.router.go('online', { mode: leagueKind(room?.meta) || leagueKind(params.start?.meta) ? 'league' : params.mode, again: true }, { replace: true });
      if (notice) setTimeout(() => ctx.ui.toast?.show(notice, { icon: '🌐', type: 'warn', duration: 4000 }), 300);
    };
    if (!session || !room || !params.start?.setup) { setTimeout(() => back('No se pudo preparar la partida.'), 0); cleanup = () => {}; return; }
    const mySide = room.mySide === 1 ? 1 : 0;
    // Tipo de partida: el de la sala (inmutable; el invitado ya comprobó que es el acordado).
    // Elección: SIEMPRE amistosa (la sala de la cola de Elección no lleva friendly: las reglas lo atan a un reto).
    const draft = !warRoom && !evRoom && (isDraftMeta(room.meta) || isDraftMeta(params.start?.meta));
    // Competitivo Online: 1 = por liga, 2 = amistosa de Competitivo (0 en salas de guerra, desafío, Elección o Touchdown).
    const league = !warRoom && !evRoom && !isTd ? (leagueKind(room.meta) || leagueKind(params.start?.meta)) : 0;
    const friendly = isFriendlyMeta(room.meta) || isFriendlyMeta(params.start?.meta) || draft || league === 2;
    // Guerra de clanes: también lo dice la sala (meta.war, inmutable). Los datos de la batalla: los del emparejamiento o,
    // al reincorporarse, la pendiente guardada en la partida.
    const war = warRoom && !isTd;
    const warInfo = war ? (params.war || (() => { try { const p = ctx.clanWar?.pending?.(); return p && p.room === room.room ? p : null; } catch { return null; } })()) : null;
    const evc = evRoom && !isTd;
    const stakes = onlineMatchStakes(friendly, { war, ev: evc, league });

    // ---------- Motor (matemáticas deterministas SOLO durante la partida online) ----------
    let engine; let config;
    setDeterministicMath(true);
    try { config = buildOnlineBattleConfig(content, params.start.setup); engine = createBattle(config); }
    catch (e) {
      setDeterministicMath(false);
      console.warn('[online] setup', e);
      room.leave?.().catch?.(() => {});
      setTimeout(() => back('No se pudo preparar la partida. ¡Busca otro rival!'), 0);
      cleanup = () => {};
      return;
    }
    const st = engine.state;
    // Mi mazo de verdad en esta partida (en Elección no es el publicado en la sala, sino el que sale de la elección).
    const myDeck = (config.decks?.[mySide] || params.start.setup.players?.[mySide]?.deck || []).slice();
    const reducedMotion = !!save.settings?.reducedMotion;
    const level = params.start.setup.level || content.online?.level || 9;
    // Nivel de torre de cada uno: en guerra, el suyo de verdad; en el resto de partidas online, el nivel igualado.
    const myTower = war ? (Number(config.towerLevels?.[mySide]) || 1) : level;
    const rivalTower = war ? (Number(config.towerLevels?.[1 - mySide]) || 1) : level;

    // ---------- DOM ----------
    root.classList.add('bt-root', 'ob-root');
    if (isTd) root.classList.add('td-battle');
    const stage = h('div.bt-stage');
    const canvas = h('canvas.bt-canvas');
    stage.append(canvas);
    root.append(stage);
    registerFxLibrary(content);

    // Cosméticos: los míos (equipados) y la torre del rival (la que lleva equipada; si no existe aquí, la de la arena).
    const emotes = (() => { try { return (ctx.cosmetics?.emoteSlots?.() || ctx.cosmetics?.equipped?.('emote') || []).filter(Boolean); } catch { return save.cosmetics?.equipped?.emotes || []; } })();
    const cosm = { towerSkin: equipped(ctx, 'towerSkin') || content.cosmeticsById?.[save.cosmetics?.equipped?.towerSkin] || null, victoryEffect: equipped(ctx, 'victoryEffect'), celebration: equipped(ctx, 'celebration'), title: equipped(ctx, 'title'),
      avatar: equipped(ctx, 'avatar'), scoreEffect: isTd ? equipped(ctx, 'tdScoreEffect') : null, emotes, cardFrame: null };
    const fr = equipped(ctx, 'cardFrame'); if (fr && fr.unlock?.type !== 'default') cosm.cardFrame = fr;
    const arena = content.arenasById?.[params.start.setup.arenaId] || config.arena || content.arenas?.[0] || {};
    const rivalSkin = content.cosmeticsById?.[rival.cosmetics?.towerSkin] || content.cosmeticsById?.[arena.towerSkin] || null;
    const emoteLookup = (id) => content.cosmeticsById?.[id] || null;
    const fxPath = (id) => content.fxLibraryById?.[id]?.path || `assets/cosmetics/fx/${id}.webp`;
    let painter = null; let rArena = arena;
    if (isTd) {
      const stadiumId = config.stadiumId || null;
      const look = touchdownLookFromCtx(ctx, { stadiumId });
      painter = createTouchdownFieldPainter({ ...look, stadiumId, reducedMotion, field: st.field || TD_FIELD, mySide: 0 });
      const sd = content.touchdown?.stadiumsById?.[stadiumId] || null;
      rArena = { id: 'touchdown', name: sd?.name || 'Touchdown Royale', theme: { ...painter.arenaTheme, ambience: null } };
    }
    const renderer = createBattleRenderer({ canvas, engine, arena: rArena, towerSkins: [cosm.towerSkin, rivalSkin], fieldImage: isTd ? painter.fieldImage : (arena.field || null),
      fieldPainter: painter, reducedMotion, emoteLookup, fxPath, viewSide: mySide });
    const view = renderer.view;   // el motor visto desde mi lado (bando 0 = yo)

    // ---------- Matemáticas (sin cámara lenta) ----------
    const rules = st.rules;
    const mathCtx = content.math?.contexts || {}; void mathCtx;
    let mathBusy = false; let lastGateAt = -Infinity; let mathCorrect = 0; let mathWrong = 0; let bonusCounter = 0;
    // La guardia de comandos (protocol.js) descarta un bonus demasiado seguido: aquí se espera lo justo para no perderlo.
    let lastBonusTick = -Infinity; let bonusQueue = 0; let bonusTimer = 0;
    const flushBonus = () => {
      bonusTimer = 0;
      if (!bonusQueue || disposed || finished || st.ended) return;
      const gap = BONUS_GAP_TICKS + 20;   // + margen por el retraso de entrada que cambia
      if (st.tick - lastBonusTick < gap) { bonusTimer = setTimeout(flushBonus, 250); return; }
      const amount = rules.mathBonus?.elixir || 2;
      if (issue('bonusElixir', { amount })) { bonusQueue--; lastBonusTick = st.tick; hud.banner(`¡Bonus matemático! +${amount} ⚡`, 'bt-banner-good', 1400); }
      if (bonusQueue) bonusTimer = setTimeout(flushBonus, 250);
    };
    const promptCtl = {};
    const gateCooldown = rules.mathGateCooldown ?? 18;
    const mathGateReady = () => !isTd && !mathBusy && st.time - lastGateAt >= gateCooldown;
    async function askMath(opts) {
      mathBusy = true;
      let res = null;
      try { res = await ctx.ui.mathPrompt.ask({ compact: true, controller: promptCtl, ...opts }); }
      catch (e) { console.warn('[online] mathPrompt', e); res = { correct: false, quality: 0, cancelled: true }; }
      mathBusy = false;
      if (res && !res.cancelled) {
        for (const r of res.results || [res]) { if (r.cancelled) continue; if (r.correct) mathCorrect++; else mathWrong++; }
        const mb = rules.mathBonus;
        if (mb && res.correct) {
          bonusCounter += res.results ? res.correctCount : 1;
          while (bonusCounter >= (mb.every || 3)) { bonusCounter -= (mb.every || 3); bonusQueue++; }
          if (bonusQueue && !bonusTimer) flushBonus();
        }
      }
      return res;
    }

    // ---------- Entrada ----------
    let driver = null;
    const pendingCards = new Set();
    function issue(type, payload) {
      if (!driver || finished) return null;
      return driver.issue(type, payload);
    }
    async function onDeploy(cardId, vx, vy) {
      const def = content.cardsById?.[cardId] || content.unitsById?.[cardId];
      if (!def || st.ended || pendingCards.has(cardId)) return;
      const { x, y } = renderer.viewToReal(vx, vy);
      let buff = null;
      if (!isTd && def.mathGate && mathGateReady() && ctx.ui?.mathPrompt?.ask) {
        lastGateAt = st.time;
        pendingCards.add(cardId);
        renderer.setPreview({ def, x: vx, y: vy, valid: true, pending: true });
        const res = await askMath({ context: def.mathGate.context || 'deploy', title: `¡Potencia: ${def.name}!`, subtitle: 'Acierta y saldrá más fuerte (¡el tiempo sigue!)' });
        renderer.setPreview(null);
        pendingCards.delete(cardId);
        if (st.ended || disposed) return;
        if (res.correct) buff = { statMult: def.mathGate.bonus?.statMult || 1.2 };
        else if (!res.cancelled) hud.banner('Sale sin potenciar. ¡La próxima vez!', 'bt-banner-info', 1600);
      }
      const m = issue('deploy', { cardId, x, y, buff });
      // La siguiente potencia cuenta desde que sale esta (la guardia de comandos mira los ticks de los comandos).
      if (m && buff) lastGateAt = st.time;
      if (m) {
        pendingCards.add(cardId);
        renderer.fx?.ring?.(vx, vy, { radius: 1.1, color: '#ffffff', life: 0.5, width: 0.1 });
        setTimeout(() => pendingCards.delete(cardId), 1200);
      }
    }
    async function onAbility(unit) {
      if (mathBusy || st.ended || !unit.active || isTd) return;
      const label = unit.active.def.label || 'Habilidad';
      const res = await askMath({ context: unit.active.def.mathContext || 'ability', title: label, subtitle: `${unit.name}: ¡acierta para lanzarla!` });
      if (st.ended || disposed) return;
      issue('ability', { unitId: unit.id, quality: res.correct ? (res.quality || 1) : 0 });
      if (!res.correct && !res.cancelled) hud.banner('La habilidad falló… ¡se recarga rápido!', 'bt-banner-info', 1500);
    }
    async function onSurrender() {
      if (st.ended || finished) return;
      const ok = await ctx.ui.modal.confirm('¿Rendirse?', 'La partida sigue mientras decides. Si te rindes, gana tu compañero. ¿Seguro?', { okLabel: 'Rendirme', cancelLabel: 'Seguir jugando' });
      if (ok && !st.ended) issue('surrender', {});
    }

    const rAv = avatarOf(content, rival.avatar);
    // HUD de Touchdown: copas Online Touchdown (no los trofeos Touchdown contra la IA).
    let tdTrophies = null; try { tdTrophies = isTd ? ctx.onlineRoad?.trophies?.('touchdown') ?? null : null; } catch { /* nada */ }
    const hudConfig = viewConfig(config, mySide, { arena: rArena, onlineRival: { nick: rival.nick, avatarSrc: rAv.src, avatarEmoji: rAv.emoji }, onlineLevel: rivalTower,
      ...(isTd && Number.isFinite(tdTrophies) ? { tdTrophies } : {}) });
    hudConfig.names = [params.me?.nick || hudConfig.names?.[0] || 'Tú', rival.nick || hudConfig.names?.[1] || 'Rival'];
    const hud = createBattleHUD({ root, stage, ctx, engine: view, renderer, config: hudConfig, cosmetics: cosm, callbacks: {
      onDeploy, onAbility, onBreakShield: () => {}, onSurrender, mathGateReady,
      shieldBusy: () => mathBusy,
      onInvalidDrop: isTd ? (def, x, y) => { const t = invalidDropText(def, x, y, st.field || TD_FIELD); if (!t) return false; hud.banner(t, 'bt-banner-warn', 1100); return true; } : () => false,
      onEmote: (em) => {
        if (!running || st.ended) { play('tap'); hud.showEmote(0, em.id); return; }
        if (!issue('emote', { emoteId: em.id })) hud.banner('¡Espera un poco para otro emote!', 'bt-banner-info', 1000);
      },
      canInteract: () => running && !st.ended && !finished,
    } });

    // Indicadores de red
    const waitEl = h('div.ob-net.ob-waiting', { role: 'status' }, h('span.ob-dot'), 'Esperando al rival…');
    const connEl = h('div.ob-net.ob-conn', { role: 'status' }, '📡 Conexión perdida, reconectando…');
    stage.append(waitEl, connEl);
    // Amistosa: etiqueta siempre visible (no se juegan trofeos).
    if (draft) { root.classList.add('ob-is-friendly', 'ob-is-draft'); stage.append(h('div.ob-friendly.ob-draft', { role: 'note', title: 'Elección: cartas a nivel 9 para todos, sin trofeos' }, DRAFT_TEXT.chip)); }
    else if (league === 2) { root.classList.add('ob-is-friendly', 'ob-is-league'); stage.append(h('div.ob-friendly.ob-league-friendly', { role: 'note', title: LEAGUE_TEXT.friendlyNote }, LEAGUE_TEXT.chipFriendly)); }
    else if (friendly) { root.classList.add('ob-is-friendly'); stage.append(h('div.ob-friendly', { role: 'note', title: 'Amistosa: no se ganan ni se pierden trofeos' }, '🤝 Amistosa')); }
    // Competitivo Online por liga: etiqueta siempre visible (puntos de la Liga Online; las copas no cambian).
    if (league === 1) { root.classList.add('ob-is-league'); stage.append(h('div.ob-friendly.ob-league', { role: 'note', title: 'Liga Online: cuenta para tus puntos de liga' }, LEAGUE_TEXT.battleRanked)); }
    // Guerra de clanes: etiqueta siempre visible (puntos para el clan, sin trofeos).
    if (evc) { root.classList.add('ob-is-ev'); stage.append(h('div.ob-friendly.ob-ev', { role: 'note', title: 'Desafío online: sin trofeos' }, '🏆 Desafío')); }
    if (war) { root.classList.add('ob-is-war'); stage.append(h('div.ob-friendly.ob-war', { role: 'note', title: 'Batalla de guerra: puntos para tu clan, sin trofeos' }, '⚔️ Guerra')); }

    // ---------- Eventos (vista: bando 0 = yo) ----------
    const offs = [];
    const on = (evt, fn) => offs.push(view.on(evt, fn));
    const throttle = {};
    const snd = (name, gap = 0.08) => { const t = performance.now() / 1000; if ((throttle[name] || 0) + gap > t) return; throttle[name] = t; play(name); };
    const playedCardIds = [];
    on('deploy', (e) => { if (e.side === 0) { snd('deploy', 0.05); hud.flashCard?.(e.slot); if (e.cardId) { playedCardIds.push(e.cardId); pendingCards.delete(e.cardId); } } else snd('whoosh', 0.2); });
    on('rejected', (e) => { if (e.side === 0) { if (e.cardId) pendingCards.delete(e.cardId); if (e.reason === 'elixir') hud.notEnough(); else if (e.reason !== 'paused') play('error'); } });
    on('projectile', (e) => { const k = e.proj?.kind; snd(k === 'magic' || k === 'heal' || k === 'laser' ? 'magic' : k === 'ice' ? 'freeze' : 'arrow', 0.12); });
    on('hit', (e) => { if (e.kind === 'melee') snd('hit', 0.09); });
    on('spell', (e) => { if (e.impact || e.effect === 'meteor' || e.effect === 'explosion') snd(e.effect === 'freeze' ? 'freeze' : 'explosion', 0.1); });
    on('emote', (e) => { play('tap'); hud.showEmote(e.side, e.emoteId); });
    on('ability', () => snd('magic', 0.2));
    on('doubleElixir', () => { hud.bigBanner('<b>x2</b> Energía', 'bt-x2', 1800); play('levelUp'); });
    if (!isTd) {
      on('towerDestroyed', (e) => {
        play('towerDestroyed');
        try { hud.crownFly(e.side, renderer.fieldToScreen(e.entity.x, e.entity.y - 1)); } catch { /* nada */ }
        if (e.side === 1 && !st.ended) hud.banner(e.tower === 'king' ? '¡Torre del Rey derribada!' : '¡Torre derribada! 👑', 'bt-banner-good', 1500);
      });
      on('overtime', () => { hud.bigBanner('¡Tiempo extra!<small>¡La próxima torre gana!</small>', 'bt-overtime', 2400); play('unlock'); });
    } else {
      on('touchdown', (e) => { play('whistle'); play(e.side === 0 ? 'crowdCheer' : 'crowdAww'); });
      on('kickoff', () => play('countdown'));
      on('roundStart', () => play('whistle'));
      on('overtime', () => play('unlock'));
    }
    const offEnd = engine.on('end', () => onEnd());

    // ---------- Red (lockstep) ----------
    let running = false; let disposed = false; let finished = false; let raf = 0; let last = performance.now();
    let rivalLeft = false;
    const rt = session.createMatchRuntime(room, { engine, initial: params.initial || null,
      onWaiting: (w) => { waitEl.classList.toggle('show', !!w && !finished); },
      onRivalGone: () => { rivalLeft = true; hud.banner('Tu rival se ha ido. ¡Ganas tú!', 'bt-banner-good', 3000); },
      onLostByDisconnect: () => { rivalLeft = true; hud.banner('Estuviste sin conexión demasiado tiempo: gana tu rival.', 'bt-banner-info', 3000); },
      onEnd: () => onEnd(),
    });
    driver = rt.driver;
    const offConn = session.fb.onConnected((c) => { connEl.classList.toggle('show', !c && !finished); });

    // Marca de partida empezada (recargar o cerrar = derrota, salvo volver a tiempo) y señal de vida cada pocos segundos.
    let tdKey = null;
    const markStart = () => {
      const pend = { mode: params.mode, room: room.room, classCode: params.classCode || room.code, rivalNick: rival.nick || null, ...(friendly ? { friendly: true } : {}), ...(draft ? { draft: true } : {}), ...(war ? { war: true } : {}),
        ...(league ? { league, rivalUid: rival.uid || room.rivalUid || null } : {}),
        ...(evc && evInfo ? { ev: evInfo.key, evId: evInfo.eventId } : {}) };
      markOnlinePending(ctx, pend);
      if (params.initial) return;   // reincorporación: ya estaba marcada
      // Liga Online: la partida por liga ha empezado (si se queda así, es un abandono = derrota en la liga, una sola vez).
      if (league === 1) { try { ctx.onlineLeague?.battleStarted?.({ room: room.room, opp: rival.uid || room.rivalUid || null, now: serverNowSafe() }); } catch (e) { console.warn('[liga] empezar', e); } }
      // Desafío: la partida ha empezado (si se queda así, es un abandono = derrota del desafío).
      if (evc && evInfo) { try { ctx.eventChallenge?.battleStarted?.(evInfo.eventId, { room: room.room, opp: rival.uid || room.rivalUid || null }); } catch (e) { console.warn('[desafío] empezar', e); } }
      // Guerra: la batalla ha empezado → el mazo queda gastado hoy (se guarda en la partida y se apunta en el servidor;
      // si la escritura falla se reintenta sola sin parar la partida).
      if (war && params.war) { try { ctx.clanWar?.battleStarted?.(session, room, params.war)?.catch?.((e) => console.warn('[guerra] empezar', e)); } catch (e) { console.warn('[guerra] empezar', e); } }
      if (!stakes.abandonPenalty) return;   // amistosa: sin combate empezado (salir a mitad no quita trofeos)
      // Marcas etiquetadas online: su liquidación cuenta la derrota, pero sin trofeos clásicos / Touchdown (copas Online: settleOnlinePending).
      if (isTd) { try { tdKey = ctx.touchdown?.markStarted?.({ stadiumId: config.stadiumId || null, opponent: rival.nick || null, online: true }) || null; } catch (e) { console.warn(e); } }
      else { let arenaId = null; try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ } markBattleStarted(ctx, { modeId: 'ladder', arenaId, opponentTrophies: Number.isFinite(rival.trophies) ? rival.trophies : null, online: true }); }
    };
    markStart();
    const alive = setInterval(() => { if (!finished) markOnlinePending(ctx, { ...(ctx.store.get().online?.pending || {}), at: Date.now() }); }, 4000);

    // Música más emocionante con la energía x2, el tiempo extra y los últimos 10 segundos (entra al empezar un compás).
    let musicLvl = 0;
    // Música orquestal épica; con la energía x2, el tiempo extra y el final pasa al tema final, más intenso.
    const baseMusic = isTd ? 'touchdown' : 'battleEpic';
    try { ctx.audio?.setMusicIntensity?.(0); } catch { /* nada */ }
    function musicTick() {
      const l = battleMusicLevel(st);
      if (l !== musicLvl) { musicLvl = l; try { ctx.audio?.setBattleMusic?.(baseMusic, l); } catch { /* nada */ } }
    }
    function frame(now) {
      if (disposed) return;
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      try { driver.frame(); } catch (e) { console.error('[online] frame', e); }
      if (!running && st.tick > 0 && !finished) { running = true; hud.setLocked(false); }
      renderer.render(1, dt);
      if (painter && painter.crowdFrame) painter.crowdFrame(0);
      hud.update(dt);
      musicTick();
      raf = requestAnimationFrame(frame);
    }
    function layout() {
      const r = root.getBoundingClientRect();
      root.classList.toggle('bt-landscape', r.width > r.height * 1.05);
      renderer.resize();
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => renderer.resize()) : null;
    ro?.observe(stage);
    window.addEventListener('resize', layout);
    layout();
    raf = requestAnimationFrame(frame);

    // ---------- Inicio: presentación y cuenta atrás hasta la hora de inicio del servidor ----------
    /** Hora del servidor (copas Online: updatedAt se compara con meta.season, que es hora del servidor). null si no hay. */
    function serverNowSafe() { try { const n = Number(session?.fb?.serverNow?.()); return Number.isFinite(n) && n > 0 ? n : null; } catch { return null; } }
    function msToStartRaw() { return (params.start.startAt || 0) - session.fb.serverNow(); }
    try { ctx.audio?.playMusic?.(baseMusic); } catch { /* nada */ }
    hud.setLocked(true);
    if (!isTd && !params.initial) hud.versus?.({ me: { name: hudConfig.names[0], trophies: (() => { try { return ctx.onlineRoad?.trophies?.('classic') ?? 0; } catch { return 0; } })(), troopId: hudConfig.towerTroopIds?.[0], towerLevel: myTower },
      opp: { name: rival.nick, trophies: rival.trophies ?? 0, extra: war ? `⚔️ Guerra · Torre Nv ${rivalTower} (tú: Nv ${myTower})` : `👥 Compañero · Nv ${level}${league === 1 ? ` · ${LEAGUE_TEXT.battleRanked}` : league === 2 ? ` · ${LEAGUE_TEXT.chipFriendly}` : draft ? ` · ${DRAFT_TEXT.chip}` : friendly ? ' · 🤝 Amistosa' : ''}${evc ? ' · 🏆 Desafío' : ''}`, troopId: hudConfig.towerTroopIds?.[1], towerLevel: rivalTower } });
    // Competitivo: la presentación no enseña copas Online (aquí no se juegan).
    if (league) { try { root.querySelectorAll('.bt-versus .bt-vs-trophies').forEach((el) => el.remove()); } catch { /* nada */ } }
    if (league === 1 && !params.initial) setTimeout(() => { if (!disposed) hud.banner('🏆 Liga Online: ¡cuenta para tus puntos de liga!', 'bt-banner-info ob-friendly-banner ob-league-banner', 2600); }, Math.max(400, msToStartRaw() + 300));
    if (war && !params.initial) setTimeout(() => { if (!disposed) hud.banner('⚔️ Guerra de clanes: puntos para tu clan', 'bt-banner-info ob-friendly-banner ob-war-banner', 2600); }, Math.max(400, msToStartRaw() + 300));
    if (evc && !params.initial) setTimeout(() => { if (!disposed) hud.banner('🏆 Desafío online: ¡a por la victoria!', 'bt-banner-info ob-friendly-banner ob-ev-banner', 2600); }, Math.max(400, msToStartRaw() + 300));
    if (friendly && !params.initial) setTimeout(() => { if (!disposed) hud.banner(league === 2 ? `🤝 ${LEAGUE_TEXT.friendlyNote}` : draft ? DRAFT_TEXT.banner : '🤝 Amistosa: no se ganan ni se pierden trofeos', `bt-banner-info ob-friendly-banner${draft ? ' ob-draft-banner' : ''}`, 2600); }, Math.max(400, msToStartRaw() + (isTd ? 3200 : 300)));
    const msToStart = msToStartRaw();
    if (!params.initial && msToStart > -500) setTimeout(() => { if (!disposed) hud.countdown(() => {}); }, Math.max(0, msToStart - 2400));
    if (isTd) {
      const se = st.players[mySide]?.elixir;
      const base = content.touchdown?.math?.warmup?.baseElixir ?? 5;
      if (Number.isFinite(se) && se > base) setTimeout(() => !disposed && hud.banner(`⚡ +${Math.round(se - base)} de energía del calentamiento`, 'bt-banner-good td-warmup-banner', 2800), Math.max(0, msToStart + 200));
    }

    // ---------- Fin ----------
    async function onEnd() {
      if (finished || disposed) return;
      if (!st.ended) return;
      finished = true;
      waitEl.classList.remove('show'); connEl.classList.remove('show');
      try { promptCtl.cancel?.(); } catch { /* nada */ }
      hud.setLocked(true);
      clearInterval(alive);
      const reason = st.result?.reason || null;
      let summary;
      if (isTd) summary = touchdownSummary(engine.summary(mySide), view.state, { key: tdKey, opponent: rival.nick || null, stadiumId: config.stadiumId || null, practice: false });
      else summary = { ...engine.summary(mySide), towerTroopIds: swap(config.towerTroopIds, mySide), towerLevels: [myTower, rivalTower] };
      // Acuerdo con el rival (el anfitrión manda si hubiera diferencias).
      let final = { winner: st.result?.winner ?? null, agreed: true };
      try { final = await session.finishMatch(room, engine); } catch (e) { console.warn('[online] finishMatch', e); }
      // Fuera de la sala de la clase hasta que vuelva a Online («Buscar otro rival» entra otra vez solo): así nadie le ve
      // «en la sala» mientras está en los resultados o en el inicio.
      session.leaveClass?.()?.catch?.(() => {});
      if (!final.agreed) summary.result = resultForSide(final.winner, mySide);
      // Guerra de clanes: puntos de guerra para el clan (una vez). Sin red, se guardan en la partida y se apuntan al volver.
      let warResult = null;
      if (war) {
        const oc = warOutcome({ winner: final.winner ?? null, reason: final.reason || reason }, mySide);
        const fallback = { ...oc, points: warInfo ? warPoints(oc.outcome, oc.left, warConfig(content)) : 0, saved: false, text: warInfo ? WAR_MESSAGES.pendingScore : '' };
        try {
          warResult = await Promise.race([
            ctx.clanWar.recordResult(session, room, { winner: final.winner ?? null, reason: final.reason || reason }, { mySide }),
            new Promise((res) => setTimeout(() => res(null), 6000)),
          ]);
        } catch (e) { console.warn('[guerra] puntos', e); }
        warResult ||= fallback;
        let clanName = null; try { clanName = ctx.store.get().clan?.name || null; } catch { /* nada */ }
        warResult = { outcome: warResult.outcome, left: !!warResult.left, points: Number(warResult.points) || 0, saved: !!warResult.saved, text: warResult.text || '', cid: warInfo?.cid || null, clanName };
      }
      if (rivalLeft || reason === 'rivalLeft' || final.reason === 'rivalLeft') summary.reason = 'rivalLeft';
      const result = summary.result;
      try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
      play(result === 'win' ? 'victory' : result === 'lose' ? 'defeat' : 'reveal');
      hud.showEnd(result, isTd ? [summary.score, summary.enemyScore] : [summary.crowns, summary.enemyCrowns]);
      let victoryFx = null;
      if (result === 'win' && cosm.victoryEffect) {
        try {
          const at = isTd ? { enemyKing: renderer.fieldToLocal(TD_VICTORY_ANCHORS.rival.x, TD_VICTORY_ANCHORS.rival.y), myKing: renderer.fieldToLocal(TD_VICTORY_ANCHORS.own.x, TD_VICTORY_ANCHORS.own.y) }
            : { enemyKing: renderer.fieldToLocal(TOWER_POS[1].king.x, TOWER_POS[1].king.y - 1.2), myKing: renderer.fieldToLocal(TOWER_POS[0].king.x, TOWER_POS[0].king.y - 1.2) };
          victoryFx = playVictoryEffect(stage, cosm.victoryEffect, { reduced: reducedMotion, anchors: at, deckArt: myDeck.map((id) => content.cardsById?.[id]?.art).filter(Boolean), play, className: 'bt-victory-fx' });
        } catch (e) { console.warn('[online] efecto de victoria', e); }
      }
      const onlineInfo = { mode: params.mode, rivalNick: rival.nick || null, myNick: params.me?.nick || null, classCode: params.classCode || room.code, reason: summary.reason || null,
        ...(draft ? { draft: true } : {}),
        ...(league ? { league } : {}),
        ...(friendly ? { friendly: true, origin: params.origin === 'clan' ? 'clan' : 'lobby',
          rival: { uid: rival.uid || room.rivalUid, nick: rival.nick || null, avatar: rival.avatar || null, code: rival.code || null } } : {}),
        ...(war ? { war: true } : {}), ...(evc ? { ev: true } : {}) };
      let granted = null;
      try {
        if (league === 1) {
          // Liga Online: puntos de liga y premio propio de la partida, UNA vez por sala (la repetición devuelve lo guardado).
          const lg = ctx.onlineLeague.recordResult({ room: room.room, result, opp: rival.uid || room.rivalUid || null, now: serverNowSafe() });
          granted = { ...friendlyGranted(), friendly: false, gold: lg.granted?.gold || 0, xp: lg.granted?.xp || 0, league: lg, trophyNote: leagueResultLine(ctx.onlineLeague.config(), lg) };
        } else if (!stakes.rewards) {
          granted = friendlyGranted();   // amistosa: ni trofeos ni premios (ni misiones, logros o Ronda de premio)
        } else if (isTd) {
          granted = ctx.touchdown?.finishMatch?.({ ...summary, online: onlineInfo }) || null;
        } else {
          let arenaId = null; try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
          granted = processBattleResult(ctx, { ...summary, modeId: 'ladder', handlerId: 'online', arenaId, mathCorrect, mathWrong, opponent: rival.nick || 'Compañero',
            opponentTrophies: Number.isFinite(rival.trophies) ? rival.trophies : null, playedCardIds: playedCardIds.slice(), towerLevels: [myTower, rivalTower], online: onlineInfo });
        }
      } catch (e) { console.error('[online] premios', e); }
      // Copas Online de la modalidad: una sola vez por partida con copas (nunca en amistosas).
      let onlineRoad = null;
      if (stakes.onlineRoad) { try { onlineRoad = ctx.onlineRoad?.recordResult?.(params.mode, result, serverNowSafe()) || null; } catch (e) { console.warn('[online] copas Online', e); } }
      try { recordOnlineResult(ctx, { mode: params.mode, result, rivalNick: rival.nick || null, reason: summary.reason || null, friendly, war, ev: evc, draft, league }); } catch (e) { console.warn(e); }
      // Mi fila del ranking de la clase (solo la mía), sin esperar: si falla se reintenta al entrar en la sala.
      if (league === 1) { try { publishLeagueRow(ctx, session, { code: params.classCode || room.code, nick: params.me?.nick, avatar: params.me?.avatar || null }).catch(() => {}); } catch { /* nada */ } }
      // Desafío online: victoria / derrota / empate (no cuenta) y los premios por victorias recién ganados (una sola vez).
      let evResult = null;
      if (evc && evInfo) {
        try {
          const r = ctx.eventChallenge.recordResult(evInfo.eventId, { result, opp: rival.uid || room.rivalUid || null, room: room.room, session });
          evResult = { eventId: evInfo.eventId, key: evInfo.key, result, view: r.view, paid: r.paid, completed: r.completed, out: r.out, counted: r.counted, data: challengeResultData(r) };
        } catch (e) { console.warn('[desafío] resultado', e); }
      }
      granted ||= { gold: 0, gems: 0, xp: 0, cards: [], chests: [], items: [], trophyDelta: 0, newArenas: [], newStadiums: [], cosmetics: [] };
      if (onlineRoad) granted.onlineRoad = onlineRoad;
      const online = { ...onlineInfo, statsLine: war ? null : league === 1 ? (() => { try { return ctx.onlineLeague.statsLine(); } catch { return null; } })() : friendly ? friendlyStatsLine(ctx.store.get().online, params.mode) : onlineStatsLine(ctx.store.get().online, params.mode), agreed: final.agreed !== false,
        ...(war ? { war: warResult, origin: 'clan' } : {}), ...(evc ? { ev: evResult || { eventId: evInfo?.eventId || null }, origin: 'events', statsLine: null } : {}) };
      if (window.__MR_BATTLE) window.__MR_BATTLE.final = { result, summary, granted, online };
      let left = false;
      const goResults = () => {
        if (disposed || left) return;
        left = true;
        if (isTd) {
          ctx.router.go('touchdownResults', { summary, granted, practice: false, stadiumId: config.stadiumId || null, online,
            cosmetics: { celebration: cosm.celebration?.id || null, victoryEffect: cosm.victoryEffect?.id || null, title: cosm.title?.id || null },
            deck: myDeck.slice() }, { replace: true });
        } else {
          let arenaId = null; try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
          ctx.router.go('results', { summary: { ...summary, opponent: rival.nick || 'Compañero', opponentTrophies: !league && Number.isFinite(rival.trophies) ? rival.trophies : null, mathCorrect, mathWrong, playedCardIds, online: true },
            granted, modeId: 'ladder', arenaId, next: null, online,
            cosmetics: { victoryEffect: cosm.victoryEffect?.id || null, celebration: cosm.celebration?.id || null, title: cosm.title?.id || null, towerSkin: cosm.towerSkin?.id || null } }, { replace: true });
        }
      };
      const minWait = 3000; const t0 = performance.now();
      setTimeout(() => { if (!victoryFx || victoryFx.ended) goResults(); }, minWait);
      if (victoryFx) {
        victoryFx.done.then(() => setTimeout(goResults, Math.max(0, minWait - (performance.now() - t0))));
        setTimeout(goResults, FX_MAX_MS + 1200);
      }
    }

    const onVis = () => { last = performance.now(); };
    document.addEventListener('visibilitychange', onVis);

    cleanup = () => {
      disposed = true; try { ctx.audio?.setMusicIntensity?.(0); } catch { /* nada */ }
      cancelAnimationFrame(raf);
      clearInterval(alive);
      clearTimeout(bonusTimer);
      try { promptCtl.cancel?.(); } catch { /* nada */ }
      if (!finished) {
        // Salir a mitad (atrás del navegador…): rendición para que el compañero no espere, y derrota aquí.
        try { driver?.issue('surrender', {}); } catch { /* nada */ }
      }
      try { rt.stop(); } catch { /* nada */ }
      for (const o of offs) { try { o?.(); } catch { /* nada */ } }
      try { offEnd?.(); offConn?.(); } catch { /* nada */ }
      ro?.disconnect();
      window.removeEventListener('resize', layout);
      document.removeEventListener('visibilitychange', onVis);
      hud.destroy(); renderer.destroy();
      try { painter?.destroy?.(); } catch { /* nada */ }
      setDeterministicMath(false);
      if (!finished) {
        try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
        room.leave?.().catch?.(() => {});
        session.leaveClass?.()?.catch?.(() => {});
        try {
          if (stakes.abandonPenalty) {
            if (isTd) setTimeout(() => { try { ctx.touchdown?.settleAbandoned?.({ force: true }); } catch (e) { console.warn(e); } }, 0);
            else settleAbandonedBattle(ctx);
          }
          const settled = settleOnlinePending(ctx, { now: serverNowSafe() });   // con copas: −copas Online (protección <300); amistosa: derrota amistosa
          // Guerra: salir a mitad = 0 puntos de guerra (el mazo ya está gastado). Se apunta en cuanto la sala lo confirma.
          if (war) setTimeout(() => { try { ctx.clanWar?.settle?.(session); } catch { /* se liquidará al volver al clan */ } }, 1500);
          if (settled?.evResult) setTimeout(() => { try { ctx.ui.toast?.show(ctx.eventChallenge?.messages?.abandoned || 'Saliste del desafío antes de terminar: cuenta como derrota.', { icon: '🏳️', type: 'warn', duration: 4500 }); } catch { /* nada */ } }, 300);
          // Liga Online: salir a mitad de una partida por liga = derrota en la liga (una sola vez); las copas no cambian.
          if (league === 1) {
            setTimeout(() => { try { ctx.ui.toast?.show(LEAGUE_TEXT.left, { icon: '🏳️', type: 'warn', duration: 4500 }); } catch { /* nada */ } }, 300);
            try { publishLeagueRow(ctx, session, { code: params.classCode || room.code, nick: params.me?.nick, avatar: params.me?.avatar || null }).catch(() => {}); } catch { /* nada */ }
          }
          const d = settled?.onlineRoad?.delta;
          if (d) setTimeout(() => { try { ctx.ui.toast?.show(`Saliste de la partida online: cuenta como derrota (${d} copas Online).`, { icon: '🏳️', type: 'warn', duration: 4500 }); } catch { /* nada */ } }, 300);
        } catch (e) { console.warn(e); clearOnlinePending(ctx); }
      }
    };
    // Depuración / e2e
    window.__MR_BATTLE = { engine, config, hudConfig, renderer, hud, view, driver, online: true, mySide, mode: params.mode, cosmetics: cosm, touchdown: isTd, friendly, draft, war, league, ev: evc ? evInfo : null, towerLevels: [myTower, rivalTower],
      get running() { return running; }, get finished() { return finished; } };
  },

  unmount() { cleanup?.(); cleanup = null; if (window.__MR_BATTLE) window.__MR_BATTLE = null; },
};
