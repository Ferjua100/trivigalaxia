// 3.0 Touchdown Royale: pantalla de combate (TOUCHDOWN_SPEC.md §8.2). Hecha a partir de ui/screens/battle.js (montaje,
// bucle, pausa con ventanas, redimensionado, limpieza y window.__MR_BATTLE) pero SIN matemáticas en el combate (ni
// potenciación al desplegar, ni habilidades con pregunta, ni escudo de jefe), sin torres, sin entrenador del tutorial.
//   params: { practice?: boolean (amistoso: no cuenta para la progresión), difficulty? ('easy'|'normal'|'hard', amistoso),
//             stadiumId?, tdSkill?, tdTrophies?, seed?, playerStartElixir?, warmupBonus? (Calentamiento del entrenador) }
//   Partido por trofeos: los parámetros salen de ctx.touchdown.matchParams() (la IA mejora con los trofeos Touchdown).
// Al terminar: ctx.touchdown.finishMatch(summary) → pantalla touchdownResults. Salir a mitad = derrota (settleAbandoned).
import { h } from '../dom.js';
import { buildBattleConfig, createBattle } from '../../battle/battleSetup.js';
import { createLocalPlayerController } from '../../battle/ai.js';
import { createBattleRenderer } from '../../battle/battleRenderer.js';
import { createBattleHUD } from '../../battle/battleHUD.js';
import { createTouchdownFieldPainter, touchdownLookFromCtx, touchdownPreviewRects } from '../../battle/touchdown/touchdownRenderer.js';
import { TD_FIELD } from '../../battle/touchdown/field.js';
import { playVictoryEffect, victorySprites } from '../fx/victoryEffects.js';
import { registerFxLibrary, preload, FX_MAX_MS } from '../fx/fxCore.js';
import { emoteArt } from '../fx/emotes.js';
import { battleMusicLevel } from '../../audio/audio.js';
import { DRAFT_TEXT } from '../../draft/draftText.js';

export const TD_DIFFICULTIES = ['easy', 'normal', 'hard'];
/** Centro de la zona de anotación rival (arriba) y de la propia (abajo), en casillas: anclas del efecto de victoria. */
export const TD_VICTORY_ANCHORS = Object.freeze({ rival: Object.freeze({ x: 9, y: 1.5 }), own: Object.freeze({ x: 9, y: 30.5 }) });

let cleanup = null;

/**
 * Parámetros del combate. Amistoso: dificultad elegida (Fácil/Normal/Difícil), sin trofeos. Por trofeos: matchParams()
 * del sistema (habilidad de la IA según los trofeos Touchdown, estadio elegido y semilla). Pura salvo `matchParams`.
 */
export function touchdownBattleParams(params = {}, matchParams = null) {
  const practice = !!params.practice;
  // Calentamiento del entrenador: energía inicial del jugador (la IA no cambia) y el extra que se anuncia al empezar.
  const warm = Number.isFinite(params.playerStartElixir)
    ? { playerStartElixir: params.playerStartElixir, warmupBonus: Math.max(0, Math.floor(Number(params.warmupBonus) || 0)) } : {};
  const base = { modeId: params.modeId || 'touchdown' };
  if (practice) {
    const difficulty = TD_DIFFICULTIES.includes(params.difficulty) ? params.difficulty : 'normal';
    // Elección (design/draft §3.3): solo en amistosos; viajan los mazos de la elección y el nombre del rival que se vio allí.
    const draft = params.draft && typeof params.draft === 'object' ? { draft: params.draft, ...(typeof params.opponentName === 'string' && params.opponentName ? { opponentName: params.opponentName } : {}) } : {};
    return { ...base, ...warm, practice: true, difficulty, stadiumId: params.stadiumId || null, ...(params.seed != null ? { seed: params.seed } : {}), ...draft };
  }
  let mp = {};
  try { mp = (typeof matchParams === 'function' ? matchParams() : matchParams) || {}; } catch { mp = {}; }
  const out = { ...base, ...mp, ...warm, practice: false };
  if (params.stadiumId) out.stadiumId = params.stadiumId;
  if (Number.isFinite(params.tdSkill)) out.tdSkill = params.tdSkill;
  if (params.seed != null) out.seed = params.seed;
  delete out.difficulty;
  return out;
}

/**
 * Resumen que recibe ctx.touchdown.finishMatch: el del motor (score, enemyScore, touchdowns propios, overtime, stadiumId,
 * result, reason, durationSec) + la línea de tiempo completa (allTouchdowns, para remontadas y tiempos), rival y clave.
 */
export function touchdownSummary(engineSummary = {}, state = {}, { key = null, opponent = null, stadiumId = null, practice = false, difficulty = null } = {}) {
  const md = state?.modeData || {};
  const all = Array.isArray(md.touchdowns) ? md.touchdowns.map((t) => ({ ...t })) : [];
  return {
    ...engineSummary,
    score: engineSummary.score ?? (md.score?.[0] || 0),
    enemyScore: engineSummary.enemyScore ?? (md.score?.[1] || 0),
    allTouchdowns: all,
    stadiumId: engineSummary.stadiumId ?? md.stadiumId ?? stadiumId ?? null,
    opponent, key, practice: !!practice, difficulty: difficulty || null, modeId: 'touchdown', handlerId: 'touchdown',
  };
}

/** Letrero del inicio: «⚡ +2 de energía del calentamiento». */
export function warmupBannerText(bonus = 0) {
  const n = Math.max(0, Math.floor(Number(bonus) || 0));
  return `⚡ +${n} de energía del calentamiento`;
}

/** Carga útil del evento del bus touchdown:scored (solo anotaciones del jugador, bando 0). */
export function scoredPayload(e = {}, stadiumId = null) {
  return {
    side: 0, air: !!e.air, cardId: e.cardId || null, unitDefId: e.unitDefId || null, overtime: !!e.overtime,
    round: e.round || 1, score: Array.isArray(e.score) ? [e.score[0] | 0, e.score[1] | 0] : null, stadiumId,
  };
}

/**
 * ¿Por qué no se puede soltar ahí? En Touchdown las cartas «a cualquier sitio» y el Excavador no pueden ir a la franja
 * delante de la línea rival: «¡Muy cerca de la zona rival!». Para el resto, el aviso normal del HUD. → texto | null
 */
export function invalidDropText(def, x, y, field = TD_FIELD) {
  const z = touchdownPreviewRects(field, def, 0);
  if (z?.kind === 'anywhere' && Number.isFinite(y) && y < (z.rects?.[0]?.y0 ?? 0)) return '¡Muy cerca de la zona rival!';
  return null;
}

function playerInfo(ctx) {
  const save = ctx.store.get();
  let deck = [];
  try { deck = ctx.decks?.getActive?.() || []; } catch { /* nada */ }
  if (!deck?.length) deck = save.decks?.list?.[save.decks?.active || 0] || ctx.content.progression?.newPlayer?.deck || [];
  const levels = {};
  for (const id of deck) {
    let l = null;
    try { l = ctx.cards?.level?.(id); } catch { /* nada */ }
    levels[id] = l || save.cards?.[id]?.level || 1;
  }
  let level = save.profile?.level || 1;
  try { level = ctx.player?.level?.() || level; } catch { /* nada */ }
  return { deck, levels, level, name: save.profile?.name || 'Tú', unlockedArenas: save.arenas?.unlocked || [], trophies: 0, towerTroop: null };
}

/** Cosméticos del jugador en el combate: avatar (marcador), emotes, efecto de victoria y celebración. */
function battleCosmetics(ctx) {
  const content = ctx.content;
  const cz = ctx.cosmetics;
  const one = (type) => {
    let id = null;
    try { id = cz?.resolveForBattle ? cz.resolveForBattle(type) : null; } catch { id = null; }
    let def = id ? content.cosmeticsById?.[id] : null;
    if (!def) { try { def = cz?.equippedDef?.(type) || null; } catch { def = null; } }
    return def || null;
  };
  let emotes = [];
  try { emotes = (cz?.emoteSlots?.() || cz?.equipped?.('emote') || []).filter(Boolean); } catch { emotes = ctx.store.get()?.cosmetics?.equipped?.emotes || []; }
  return { avatar: one('avatar'), victoryEffect: one('victoryEffect'), celebration: one('celebration'), title: one('title'), scoreEffect: one('tdScoreEffect'), emotes };
}

export default {
  id: 'touchdownBattle', title: 'Touchdown', showTopBar: false, showNav: false, music: null, blockBack: true,

  mount(root, rawParams = {}, ctx) {
    const content = ctx.content;
    const save = ctx.store.get();
    const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
    const params = touchdownBattleParams(rawParams, () => ctx.touchdown?.matchParams?.());
    const practice = params.practice;
    let arenaId = null;
    try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
    arenaId ||= content.arenas?.[0]?.id;
    const player = playerInfo(ctx);
    const config = buildBattleConfig(content, { ...params, arenaId }, player);
    const engine = createBattle(config);
    const local = engine.addController(createLocalPlayerController({ side: 0 }));
    const st = engine.state;
    const reducedMotion = !!save.settings?.reducedMotion;
    const stadiumId = config.stadiumId || params.stadiumId || null;
    const warmupBonus = Math.max(0, Math.floor(Number(params.warmupBonus) || 0));
    const stadium = content.touchdown?.stadiumsById?.[stadiumId] || (content.touchdown?.stadiums || []).find((x) => x.id === stadiumId) || content.touchdown?.stadiums?.[0] || null;

    // ---------- DOM ----------
    root.classList.add('bt-root', 'td-battle');
    if (reducedMotion) root.classList.add('td-reduced');
    const stage = h('div.bt-stage');
    const canvas = h('canvas.bt-canvas');
    stage.append(canvas);
    root.append(stage);

    // ---------- Estadio (pintor del campo con las decoraciones y el efecto de anotación equipados) ----------
    registerFxLibrary(content);
    const cosm = battleCosmetics(ctx);
    try { preload([...victorySprites(cosm.victoryEffect), ...cosm.emotes.map((id) => emoteArt(content.cosmeticsById?.[id]))], 50); } catch { /* nada */ }
    const look = touchdownLookFromCtx(ctx, { stadiumId: stadium?.id || null });
    const painter = createTouchdownFieldPainter({ ...look, stadiumId: stadium?.id || null, reducedMotion, field: st.field || TD_FIELD, mySide: 0 });
    const arena = { id: 'touchdown', name: stadium?.name || 'Touchdown Royale', theme: { ...painter.arenaTheme, ambience: null } };
    const emoteLookup = (id) => content.cosmeticsById?.[id] || null;
    const fxPath = (id) => content.fxLibraryById?.[id]?.path || `assets/cosmetics/fx/${id}.webp`;
    const renderer = createBattleRenderer({ canvas, engine, arena, fieldPainter: painter, fieldImage: painter.fieldImage, reducedMotion, emoteLookup, fxPath });

    // Gradas a los lados del campo en horizontal (portátil, móvil girado): el lienzo solo mide lo que el campo, así que la
    // afición del estadio (crowd A/B) llena los huecos de la página y se anima al mismo ritmo que la del lienzo.
    const crowdSrc = (painter.look?.crowd || []).filter(Boolean);
    const stands = crowdSrc.length ? h('div.td-stands', { 'aria-hidden': 'true' }, ['l', 'r'].map((k) => h(`div.td-stand.td-stand-${k}`, {},
      crowdSrc.slice(0, 2).map((src, i) => h(`div.td-stand-layer.td-stand-${i ? 'b' : 'a'}`, { style: { backgroundImage: `url("${src}")` } }))))) : null;
    if (stands) root.prepend(stands);
    let standFrame = -1;
    function placeStands() {
      if (!stands) return;
      const rr = root.getBoundingClientRect(); const sr = stage.getBoundingClientRect();
      const l = Math.max(0, sr.left - rr.left); const r = Math.max(0, rr.right - sr.right);
      stands.style.setProperty('--td-stand-l', `${Math.round(l)}px`);
      stands.style.setProperty('--td-stand-r', `${Math.round(r)}px`);
    }

    async function onSurrender() {
      if (st.ended) return;
      const ok = await ctx.ui.modal.confirm('¿Rendirse?', practice ? 'Es un partido amistoso: no pierdes nada. ¿Quieres terminarlo?' : 'Si te rindes, perderás este partido de Touchdown. ¿Seguro?', { peligro: true, okLabel: 'Rendirme', cancelLabel: 'Seguir jugando' });
      if (ok && !st.ended) local.send('surrender', {});
    }

    // El HUD usa la configuración del combate con el «arena» del estadio (nombre y ambiente), nunca el de la arena clásica.
    const hudConfig = { ...config, arena };
    const hud = createBattleHUD({ root, stage, ctx, engine, renderer, config: hudConfig, callbacks: {
      // R19: nunca hay preguntas en el combate de Touchdown. Las cartas salen tal cual (sin potenciar).
      onDeploy: (cardId, x, y) => { if (!st.ended) local.deploy(cardId, x, y, null); },
      onAbility: () => {}, onBreakShield: () => {},
      onSurrender,
      mathGateReady: () => false,
      shieldBusy: () => false,
      onInvalidDrop: (def, x, y) => {
        const txt = invalidDropText(def, x, y, st.field || TD_FIELD);
        if (!txt) return false;
        hud.banner(txt, 'bt-banner-warn', 1100);
        return true;
      },
      onEmote: (em) => { if (running || st.ended) local.emote(em.id); else { play('tap'); hud.showEmote(0, em.id); } },
      canInteract: () => running && !st.ended,
    }, cosmetics: cosm });

    // ---------- Eventos en vivo ----------
    const offs = [];
    const on = (evt, fn) => offs.push(engine.on(evt, fn));
    const throttle = {};
    const snd = (name, gap = 0.08) => { const t = performance.now() / 1000; if ((throttle[name] || 0) + gap > t) return; throttle[name] = t; play(name); };
    let scoredFlash = 0;
    on('deploy', (e) => { if (e.side === 0) { snd('deploy', 0.05); hud.flashCard?.(e.slot); } else snd('whoosh', 0.2); });
    on('rejected', (e) => { if (e.side === 0) { if (e.reason === 'elixir') hud.notEnough(); else if (e.reason !== 'paused') play('error'); } });
    on('projectile', (e) => { const k = e.proj.kind; snd(k === 'magic' || k === 'heal' || k === 'laser' ? 'magic' : k === 'ice' ? 'freeze' : 'arrow', 0.12); });
    on('hit', (e) => { if (e.kind === 'melee') snd('hit', 0.09); });
    on('spell', (e) => { if (e.impact || e.effect === 'meteor' || e.effect === 'explosion') snd(e.effect === 'freeze' ? 'freeze' : e.effect === 'heal' ? 'heal' : 'explosion', 0.1); else if (e.effect === 'heal') snd('heal', 0.3); else if (e.effect === 'freeze') snd('freeze', 0.2); });
    on('ability', () => snd('magic', 0.2));
    on('emote', (e) => { play('tap'); hud.showEmote(e.side, e.emoteId); });
    // ¡Touchdown! (el letrero y el giro del marcador los pone el HUD; aquí el silbato, la grada y el bus para las misiones).
    on('touchdown', (e) => {
      play('whistle');
      play(e.side === 0 ? 'crowdCheer' : 'crowdAww');
      root.classList.remove('td-scored-0', 'td-scored-1'); void root.offsetWidth;
      root.classList.add(`td-scored-${e.side === 1 ? 1 : 0}`);
      clearTimeout(scoredFlash); scoredFlash = setTimeout(() => root.classList.remove('td-scored-0', 'td-scored-1'), 1600);
      if (e.side === 0 && !practice) ctx.bus.emit('touchdown:scored', scoredPayload(e, stadiumId));
    });
    on('kickoff', () => { play('countdown'); });
    on('roundStart', () => { play('whistle'); });
    on('overtime', () => { play('unlock'); });
    on('doubleElixir', () => { hud.bigBanner('<b>x2</b> Energía', 'bt-x2', 1800); play('levelUp'); });
    on('end', (r) => onEnd(r));

    // ---------- Bucle ----------
    let running = false; let disposed = false; let raf = 0; let last = performance.now();
    let matchKey = null;
    // Música más emocionante con la energía x2, el tiempo extra y los últimos 10 segundos (entra al empezar un compás).
    let musicLvl = 0;
    // Música orquestal épica; con la energía x2, el tiempo extra y el final pasa al tema final, más intenso.
    const baseMusic = 'touchdown';
    try { ctx.audio?.setMusicIntensity?.(0); } catch { /* nada */ }
    function musicTick() {
      const l = battleMusicLevel(st);
      if (l !== musicLvl) { musicLvl = l; try { ctx.audio?.setBattleMusic?.(baseMusic, l); } catch { /* nada */ } }
    }
    function frame(now) {
      if (disposed) return;
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      // Pausa mientras hay una ventana abierta (rendirse…): un niño no debe perder por leer.
      const paused = (ctx.ui?.modal?.count || 0) > 0 && !st.ended;
      if (running && !st.ended && !paused) engine.step(dt);
      root.classList.toggle('bt-paused', paused);
      renderer.render(st.ended || !running ? 1 : engine.alpha, paused ? 0 : dt);
      if (stands) { const f = painter.crowdFrame?.(0) || 0; if (f !== standFrame) { standFrame = f; stands.classList.toggle('td-stands-b', f === 1); } }
      hud.update(dt);
      musicTick();
      raf = requestAnimationFrame(frame);
    }
    function layout() {
      const r = root.getBoundingClientRect();
      root.classList.toggle('bt-landscape', r.width > r.height * 1.05);
      renderer.resize();
      placeStands();
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { renderer.resize(); placeStands(); }) : null;
    ro?.observe(stage);
    window.addEventListener('resize', layout);
    layout();
    raf = requestAnimationFrame(frame);

    // ---------- Fin ----------
    let finished = false;
    let victoryFx = null;
    function onEnd(r) {
      if (finished) return;
      finished = true;
      hud.setLocked(true);
      const summary = touchdownSummary(engine.summary(0), st, { key: matchKey, opponent: config.names?.[1] || null, stadiumId, practice, difficulty: config.difficulty });
      summary.reason = summary.reason || r?.reason || null;
      try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
      play(summary.result === 'win' ? 'victory' : summary.result === 'lose' ? 'defeat' : 'reveal');
      if (summary.result === 'win') play('crowdCheer');
      hud.showEnd(summary.result, [summary.score, summary.enemyScore]);
      // Efecto de victoria equipado: anclas en el centro de la zona de anotación rival (arriba) y de la propia.
      if (summary.result === 'win' && cosm.victoryEffect) {
        try {
          const at = (p) => renderer.fieldToLocal(p.x, p.y);
          victoryFx = playVictoryEffect(stage, cosm.victoryEffect, { reduced: reducedMotion, anchors: { enemyKing: at(TD_VICTORY_ANCHORS.rival), myKing: at(TD_VICTORY_ANCHORS.own) },
            deckArt: (config.decks?.[0] || []).map((id) => content.cardsById?.[id]?.art).filter(Boolean), play, className: 'bt-victory-fx' });
          if (window.__MR_BATTLE) window.__MR_BATTLE.victoryFx = victoryFx;
        } catch (e) { console.warn('[touchdown] efecto de victoria', e); }
      }
      let granted = null;
      if (config.draft) summary.draft = true;
      if (practice) granted = { practice: true, result: summary.result, score: summary.score, enemyScore: summary.enemyScore, trophyDelta: 0, newStadiums: [], chests: [], cosmetics: [] };
      else {
        try { granted = ctx.touchdown?.finishMatch?.(summary) || null; } catch (e) { console.error('[touchdown] finishMatch', e); }
        granted ||= { result: summary.result, score: summary.score, enemyScore: summary.enemyScore, trophyDelta: 0, newStadiums: [], chests: [], cosmetics: [] };
      }
      const minWait = 3200;
      let left = false;
      const goResults = () => {
        if (disposed || left) return;
        left = true;
        ctx.router.go('touchdownResults', {
          summary, granted, practice, difficulty: practice ? params.difficulty : null, stadiumId,
          ...(config.draft ? { draft: true } : {}),
          cosmetics: { celebration: cosm.celebration?.id || null, victoryEffect: cosm.victoryEffect?.id || null, title: cosm.title?.id || null },
          deck: (config.decks?.[0] || []).slice(),
        }, { replace: true });
      };
      const t0 = performance.now();
      setTimeout(() => { if (!victoryFx || victoryFx.ended) goResults(); }, minWait);
      if (victoryFx) {
        victoryFx.done.then((reason) => {
          const wait = reason === 'skipped' ? Math.max(0, 900 - (performance.now() - t0)) : Math.max(0, minWait - (performance.now() - t0));
          setTimeout(goResults, Math.min(wait, minWait));
        });
        setTimeout(goResults, FX_MAX_MS + 1200);   // red de seguridad
      }
    }

    // ---------- Inicio ----------
    try { ctx.audio?.playMusic?.(baseMusic); } catch { /* nada */ }
    play('whistle');
    hud.setLocked(true);
    setTimeout(() => {
      if (disposed) return;
      hud.countdown(() => {
        if (disposed) return;
        running = true; last = performance.now(); hud.setLocked(false);
        play('whistle');
        // Calentamiento del entrenador: se anuncia la energía extra con la que empieza el jugador.
        if (warmupBonus > 0) hud.banner(warmupBannerText(warmupBonus), 'bt-banner-good td-warmup-banner', 2800);
        // Elección: letrero al empezar (después del de calentamiento, si lo hay).
        if (config.draft) setTimeout(() => { if (!disposed) hud.banner(DRAFT_TEXT.banner, 'bt-banner-info td-draft-banner', 3000); }, warmupBonus > 0 ? 3000 : 200);
        // Desde aquí, cerrar o recargar la página a mitad cuenta como derrota de Touchdown (el amistoso no cuenta).
        if (!practice) { try { matchKey = ctx.touchdown?.markStarted?.({ stadiumId, opponent: config.names?.[1] || null }) || null; } catch (e) { console.warn('[touchdown] markStarted', e); } }
      });
    }, 350);

    const onVis = () => { if (document.hidden) last = performance.now(); };
    document.addEventListener('visibilitychange', onVis);

    cleanup = () => {
      disposed = true; try { ctx.audio?.setMusicIntensity?.(0); } catch { /* nada */ }
      cancelAnimationFrame(raf);
      clearTimeout(scoredFlash);
      for (const o of offs) { try { o?.(); } catch { /* nada */ } }
      ro?.disconnect();
      window.removeEventListener('resize', layout);
      document.removeEventListener('visibilitychange', onVis);
      try { victoryFx?.stop?.(); } catch { /* nada */ }
      hud.destroy(); renderer.destroy();
      try { painter.destroy?.(); } catch { /* nada */ }
      if (!finished) {
        try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
        // Salir de un partido por trofeos empezado sin terminarlo cuenta como derrota (solo en Touchdown). Se liquida
        // cuando el router ya está en la pantalla nueva (settleAbandoned no actúa mientras sigue en el combate).
        if (running && !practice) setTimeout(() => { try { ctx.touchdown?.settleAbandoned?.(); } catch (e) { console.warn(e); } }, 0);
      }
    };
    // Depuración / e2e
    window.__MR_BATTLE = { engine, config, renderer, hud, local, painter, stands, cosmetics: cosm, practice, touchdown: true, warmupBonus, startElixir: st.players[0]?.elixir ?? null, get matchKey() { return matchKey; }, get running() { return running; } };
  },

  unmount() { cleanup?.(); cleanup = null; if (window.__MR_BATTLE) window.__MR_BATTLE = null; },
};
