// Pantalla de combate. params: { modeId, arenaId, difficulty, bossId?, raceStage?, dailyId?, targetWave?, aiDeck?, modifiers?,
//   onFinish?(summary, granted) → {screen, params}|void, onFinishRoute? ('screen' | {screen, params}), next?, seed? }
import { h } from '../dom.js';
import { buildBattleConfig, createBattle } from '../../battle/battleSetup.js';
import { createLocalPlayerController } from '../../battle/ai.js';
import { createBattleRenderer } from '../../battle/battleRenderer.js';
import { createBattleHUD } from '../../battle/battleHUD.js';
import { processBattleResult, markBattleStarted, settleAbandonedBattle } from '../../battle/battleResults.js';
import { startBattleCoach } from '../tutorial/battleCoach.js';
import { TOWER_POS } from '../../battle/arenaLayout.js';
import { playVictoryEffect, victorySprites } from '../fx/victoryEffects.js';
import { registerFxLibrary, preload, FX_MAX_MS } from '../fx/fxCore.js';
import { pickOpponentTitle, opponentMayWear } from '../fx/titles.js';
import { emoteArt } from '../fx/emotes.js';
import { battleMusicLevel } from '../../audio/audio.js';
import { DRAFT_TEXT } from '../../draft/draftText.js';

let cleanup = null;

function playerInfo(ctx, params = {}) {
  const save = ctx.store.get();
  let deck = [];
  // Batallas de práctica: mazo fijo (y niveles fijos) para que el tutorial sea siempre igual.
  if (params.playerDeck?.length) deck = params.playerDeck.slice();
  else { try { deck = ctx.decks?.getActive?.() || []; } catch { /* nada */ } }
  if (!deck?.length) deck = save.decks?.list?.[save.decks?.active || 0] || ctx.content.progression?.newPlayer?.deck || [];
  const levels = {};
  for (const id of deck) {
    if (params.playerLevels) { levels[id] = params.playerLevels[id] || 1; continue; }
    let l = null;
    try { l = ctx.cards?.level?.(id); } catch { /* nada */ }
    levels[id] = l || save.cards?.[id]?.level || 1;
  }
  let level = save.profile?.level || 1;
  try { level = ctx.player?.level?.() || level; } catch { /* nada */ }
  let trophies = save.trophies || 0;
  try { trophies = ctx.arenas?.trophies?.() ?? trophies; } catch { /* nada */ }
  // Tropa de torre elegida: su nivel es el de las 3 torres.
  let towerTroop = null;
  try { towerTroop = ctx.towerTroops ? { id: ctx.towerTroops.selected(), level: ctx.towerTroops.towerLevel() } : null; } catch { /* nada */ }
  return { deck, levels, level, name: save.profile?.name || 'Tú', unlockedArenas: save.arenas?.unlocked || [], trophies, towerTroop };
}

function hashStr(str) { let x = 2166136261; for (const c of String(str)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }
const RARITY_RANK = { common: 0, special: 1, epic: 2, legendary: 3, mythic: 4 };

/**
 * Aspecto de torre del rival. Fuera de la Subida de trofeos: el de la arena. En la Subida: el de la arena o uno que un
 * jugador con esos trofeos podría tener (rareza según trofeos; exclusivos del Camino solo si ya los alcanzó). Determinista.
 */
export function pickOpponentSkin(content, { arena = {}, opponent = null, avoid = null } = {}) {
  const arenaSkin = content.cosmeticsById?.[arena.towerSkin] || (arena.towerSkin ? { id: arena.towerSkin } : null);
  if (!opponent) return arenaSkin;
  const tro = Math.max(0, opponent.trophies || 0);
  const maxRank = tro >= 5000 ? 4 : tro >= 2500 ? 3 : tro >= 1000 ? 2 : tro >= 300 ? 1 : 0;
  const skins = (content.cosmetics || []).filter((d) => d.type === 'towerSkin' && d.images?.king && d.id !== avoid
    && (RARITY_RANK[d.rarity] ?? 0) <= maxRank && d.unlock?.type !== 'default' && opponentMayWear(content, d, tro));
  const hh = hashStr(`${opponent.name || ''}|${tro}`);
  if (!skins.length || hh % 10 < 4) return arenaSkin;
  return skins[(hh >>> 4) % skins.length];
}

/** Cosméticos del jugador para este combate (con «Aleatorio» resuelto una vez por combate). */
function battleCosmetics(ctx) {
  const content = ctx.content;
  const save = ctx.store.get();
  const cz = ctx.cosmetics;
  const one = (type) => {
    let id = null;
    try { id = cz?.resolveForBattle ? cz.resolveForBattle(type) : null; } catch { id = null; }
    let def = id ? content.cosmeticsById?.[id] : null;
    if (!def) { try { def = cz?.equippedDef?.(type) || null; } catch { def = null; } }
    return def || null;
  };
  let emotes = [];
  try { emotes = (cz?.emoteSlots?.() || cz?.equipped?.('emote') || []).filter(Boolean); } catch { emotes = save.cosmetics?.equipped?.emotes || []; }
  if (!emotes.length) { try { emotes = cz?.equipped?.('emote') || []; } catch { /* nada */ } }
  const towerSkin = one('towerSkin') || content.cosmeticsById?.[save.cosmetics?.equipped?.towerSkin] || null;
  const cardFrame = one('cardFrame');
  return {
    towerSkin, cardFrame: cardFrame && cardFrame.unlock?.type !== 'default' ? cardFrame : null,
    victoryEffect: one('victoryEffect'), celebration: one('celebration'), title: one('title'), emotes,
  };
}

// Emotes del rival (IA): solo pegatinas amables, nunca de burla ni de enfado. Por situación.
const AI_EMOTES = {
  hello: ['emote_fantasma_hola', 'emote_hola'],
  proud: ['emote_rey_celebra', 'emote_dragon_salta', 'emote_maga_confeti', 'emote_dragon_fuerza', 'emote_golem_musculos'],
  surprised: ['emote_dragon_boca', 'emote_caballero_increible', 'emote_rey_ojos', 'emote_hechicero_explota', 'emote_uy'],
  losing: ['emote_caballero_derrotado', 'emote_dragon_lagrimas', 'emote_rey_concentrado', 'emote_hechicero_piensa'],
  goodGame: ['emote_guerrero_mano', 'emote_duende_pulgar', 'emote_bien_jugado'],
};

function normalizeNext(r) {
  if (!r) return null;
  if (typeof r === 'string') return { screen: r, params: {} };
  if (r.screen) return { screen: r.screen, params: r.params || {} };
  return null;
}

export default {
  id: 'battle', title: 'Combate', showTopBar: false, showNav: false,

  mount(root, params = {}, ctx) {
    const content = ctx.content;
    const save = ctx.store.get();
    const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
    const modeId = params.modeId || 'classic';
    let arenaId = params.arenaId;
    if (!arenaId || !content.arenasById?.[arenaId]) { try { arenaId = ctx.arenas?.current?.()?.id; } catch { /* nada */ } }
    arenaId ||= content.arenas?.[0]?.id;
    const player = playerInfo(ctx, params);
    const config = buildBattleConfig(content, { ...params, modeId, arenaId }, player);
    const engine = createBattle(config);
    const local = engine.addController(createLocalPlayerController({ side: 0 }));
    const arena = config.arena;
    const st = engine.state;
    const rules = st.rules;
    const reducedMotion = !!save.settings?.reducedMotion;
    const isTutorial = config.handlerId === 'tutorial';
    // Pausa del entrenador del tutorial (mientras habla, la simulación se para de verdad).
    let coachPaused = false;
    const tutHooks = new Set();
    const tutHook = (name, data) => { for (const fn of tutHooks) { try { fn(name, data); } catch (e) { console.warn(e); } } };
    const mathCtx = content.math?.contexts || {};

    // ---------- DOM ----------
    root.classList.add('bt-root');
    const stage = h('div.bt-stage');
    const canvas = h('canvas.bt-canvas');
    stage.append(canvas);
    root.append(stage);

    // Cosméticos del combate. Torres: aspecto equipado (o aleatorio) para el jugador; el rival, el de la arena o
    // (Subida de trofeos) uno acorde a sus trofeos.
    registerFxLibrary(content);
    const cosm = battleCosmetics(ctx);
    const mySkin = cosm.towerSkin;
    const enemySkin = pickOpponentSkin(content, { arena, opponent: config.opponent ? { ...config.opponent, name: config.names?.[1] } : null, avoid: mySkin?.id });
    cosm.oppTitle = config.opponent ? pickOpponentTitle(content, { name: config.names?.[1], trophies: config.opponent.trophies || 0 }) : null;
    // Precarga de lo que se verá al final (efecto de victoria) y de las pegatinas de emotes, sin bloquear el arranque.
    try { preload([...victorySprites(cosm.victoryEffect), ...cosm.emotes.map((id) => emoteArt(content.cosmeticsById?.[id]))], 50); } catch { /* nada */ }
    // Campo: por defecto el de cada arena; cualquier otro campo equipado lo sustituye.
    let fieldImage = arena.field || null;
    let bf = null;
    try { bf = ctx.cosmetics?.equippedDef?.('battlefield') || null; } catch { /* nada */ }
    if (bf?.image && bf.unlock?.type !== 'default') fieldImage = bf.image;
    const emoteLookup = (id) => content.cosmeticsById?.[id] || null;

    const fxPath = (id) => content.fxLibraryById?.[id]?.path || `assets/cosmetics/fx/${id}.webp`;
    const renderer = createBattleRenderer({ canvas, engine, arena, towerSkins: [mySkin, enemySkin], fieldImage, reducedMotion, emoteLookup, fxPath });

    // ---------- Matemáticas ----------
    let mathBusy = false; let shieldBusy = false;
    let lastGateAt = -Infinity;
    let mathCorrect = 0; let mathWrong = 0; let bonusCounter = 0;
    let timeScale = 1;
    const promptCtl = {};
    const gateCooldown = rules.mathGateCooldown ?? 18;
    const mathGateReady = () => !mathBusy && st.time - lastGateAt >= gateCooldown;
    const tables = config.mathTables || undefined;
    const record = (res) => {
      if (!res || res.cancelled) return;
      const list = res.results || [res];
      for (const r of list) { if (r.cancelled) continue; if (r.correct) mathCorrect++; else mathWrong++; }
      const mb = rules.mathBonus;
      if (mb && res.correct) {
        bonusCounter += res.results ? res.correctCount : 1;
        while (bonusCounter >= (mb.every || 3)) { bonusCounter -= (mb.every || 3); local.send('bonusElixir', { amount: mb.elixir || 2 }); hud.banner(`¡Bonus matemático! +${mb.elixir || 2} ⚡`, 'bt-banner-good', 1400); }
      }
    };
    async function askMath(opts, slow) {
      mathBusy = true;
      timeScale = slow ?? 0.25;
      root.classList.add('bt-slowmo');
      let res = null;
      try { res = await ctx.ui.mathPrompt.ask({ compact: true, tables, controller: promptCtl, ...opts }); }
      catch (e) { console.warn('[battle] mathPrompt', e); res = { correct: false, quality: 0, cancelled: true }; }
      timeScale = 1; mathBusy = false;
      root.classList.remove('bt-slowmo');
      record(res);
      return res;
    }

    async function onDeploy(cardId, x, y, slot) {
      const def = content.cardsById?.[cardId] || content.unitsById?.[cardId];
      if (!def || st.ended) return;
      if (def.mathGate && mathGateReady() && ctx.ui?.mathPrompt?.ask) {
        lastGateAt = st.time;
        hud.setLocked(true);
        renderer.setPreview({ def, x, y, valid: true, pending: true });
        tutHook('deployStart', { cardId, gate: true });
        const res = await askMath({ context: def.mathGate.context || 'deploy', title: `¡Potencia: ${def.name}!`, subtitle: 'Acierta y saldrá más fuerte' }, mathCtx.deploy?.slowMotion);
        tutHook('gateResult', { cardId, correct: !!res.correct, cancelled: !!res.cancelled, text: res.question?.text || '', answer: res.question?.answer ?? '' });
        renderer.setPreview(null);
        if (st.ended || disposed) return;
        hud.setLocked(false);
        const statMult = def.mathGate.bonus?.statMult || 1.2;
        local.deploy(cardId, x, y, res.correct ? { statMult } : null);
        if (!res.correct && !res.cancelled) hud.banner('Sale sin potenciar. ¡La próxima vez!', 'bt-banner-info', 1600);
        return;
      }
      local.deploy(cardId, x, y, null);
    }

    async function onAbility(unit) {
      if (mathBusy || st.ended || !unit.active) return;
      const label = unit.active.def.label || 'Habilidad';
      const res = await askMath({ context: unit.active.def.mathContext || 'ability', title: label, subtitle: `${unit.name}: ¡acierta para lanzarla!` }, mathCtx.ability?.slowMotion);
      if (st.ended || disposed) return;
      const q = res.correct ? (res.quality || 1) : 0;
      local.ability(unit.id, q);
      if (!res.correct && !res.cancelled) hud.banner('La habilidad falló… ¡se recarga rápido!', 'bt-banner-info', 1500);
    }

    async function onBreakShield() {
      if (mathBusy || st.ended || !st.bossCtl?.shield?.active) return;
      shieldBusy = true;
      const n = st.bossCtl.shield.questions || 1;
      const res = await askMath({ context: 'boss', title: '¡Rompe el escudo!', subtitle: n > 1 ? `Acierta ${n} operaciones` : 'Acierta la operación', ...(n > 1 ? { questions: n, minCorrect: n } : {}) }, mathCtx.boss?.slowMotion);
      shieldBusy = false;
      if (st.ended || disposed) return;
      const success = n > 1 ? !!res.passed : !!res.correct;
      local.send('bossShield', { success });
      if (!success && !res.cancelled) hud.banner('¡El escudo aguanta! Inténtalo otra vez', 'bt-banner-info', 1600);
    }

    async function onSurrender() {
      if (st.ended) return;
      const ok = await ctx.ui.modal.confirm('¿Rendirse?', 'Si te rindes, perderás este combate. ¿Seguro?', { okLabel: 'Rendirme', cancelLabel: 'Seguir luchando' });
      if (ok && !st.ended) local.send('surrender', {});
    }

    const hud = createBattleHUD({ root, stage, ctx, engine, renderer, config, callbacks: {
      onDeploy, onAbility, onBreakShield, onSurrender, mathGateReady,
      onInvalidDrop: () => !!tutorialCoach?.invalidDrop?.(),
      // Durante la cuenta atrás el motor aún no avanza: la pegatina se muestra ya (es solo decorativa) en vez de quedarse
      // en cola sin respuesta mientras el botón entra en enfriamiento.
      onEmote: (em) => { if (running || st.ended) local.emote(em.id); else { play('tap'); hud.showEmote(0, em.id); } },
      canInteract: () => running && !st.ended,
      shieldBusy: () => shieldBusy || mathBusy,
    }, cosmetics: cosm });

    // ---------- Sonidos y eventos ----------
    const offs = [];
    const on = (evt, fn) => offs.push(engine.on(evt, fn));
    const throttle = {};
    const playedCardIds = [];
    const snd = (name, gap = 0.08) => { const t = performance.now() / 1000; if ((throttle[name] || 0) + gap > t) return; throttle[name] = t; play(name); };
    on('deploy', (e) => {
      if (e.side === 0) {
        snd('deploy', 0.05); hud.flashCard(e.slot);
        if (e.cardId) playedCardIds.push(e.cardId);
        ctx.bus.emit('battle:cardPlayed', { cardId: e.cardId, rarity: e.def?.rarity, category: e.def?.category, buffed: e.buffed });
      } else snd('whoosh', 0.2);
    });
    on('rejected', (e) => { if (e.side === 0) { if (e.reason === 'elixir') hud.notEnough(); else play('error'); } });
    on('projectile', (e) => { const k = e.proj.kind; snd(k === 'arrow' ? 'arrow' : k === 'magic' || k === 'heal' || k === 'laser' ? 'magic' : k === 'ice' ? 'freeze' : 'arrow', 0.12); });
    on('hit', (e) => { if (e.kind === 'melee') snd('hit', 0.09); });
    on('spell', (e) => { if (e.impact || e.effect === 'meteor' || e.effect === 'explosion') snd(e.effect === 'freeze' ? 'freeze' : e.effect === 'heal' ? 'heal' : 'explosion', 0.1); else if (e.effect === 'heal') snd('heal', 0.3); else if (e.effect === 'freeze') snd('freeze', 0.2); });
    on('towerDestroyed', (e) => {
      play('towerDestroyed'); hud.crownFly(e.side, renderer.fieldToScreen(e.entity.x, e.entity.y - 1));
      ctx.bus.emit('battle:towerDestroyed', { side: e.side, tower: e.tower });
      // El rival reacciona con un emote amable (no afecta a la simulación).
      if (e.side === 0 && !st.ended) aiEmote('proud', 0.7, 700);
      else if (e.side === 1 && !st.ended) {
        hud.banner(e.tower === 'king' ? '¡Torre del Rey derribada!' : '¡Torre derribada! 👑', 'bt-banner-good', 1500);
        aiEmote('surprised', 0.5, 900);
      }
    });
    on('doubleElixir', () => { hud.bigBanner('<b>x2</b> Energía', 'bt-x2', 1800); play('levelUp'); });
    on('overtime', () => { hud.bigBanner(config.handlerId === 'boss' ? '¡Tiempo extra!<small>¡Derrota al jefe para ganar!</small>' : '¡Tiempo extra!<small>¡La próxima torre gana!</small>', 'bt-overtime', 2400); play('unlock'); });
    on('emote', (e) => { play('tap'); hud.showEmote(e.side, e.emoteId); });
    on('ability', () => play('magic'));
    on('heal', () => snd('heal', 0.5));
    on('status', (e) => { if (e.type === 'freeze') snd('freeze', 0.3); });
    on('boss:speech', (e) => hud.speech(e.text, e.kind === 'intro' ? 5000 : 4200, e.boss?.def?.emoji || e.boss?.emoji));
    on('boss:shield', (e) => { if (e.active) { hud.banner('¡El jefe levanta un escudo mágico!', 'bt-banner-boss', 1800); play('magic'); } });
    on('boss:shieldBroken', () => { play('explosion'); play('correct'); });
    on('boss:phase', (e) => { hud.bigBanner(`¡Fase ${e.phase + 1}!`, 'bt-phase', 1600); play('unlock'); });
    on('boss:attack', () => snd('whoosh', 0.3));
    on('telegraph', () => snd('tick', 0.4));
    on('wave', (e) => { hud.bigBanner(`Oleada ${e.wave}${e.boss ? '<small>¡Viene un jefe!</small>' : ''}`, e.boss ? 'bt-phase' : 'bt-wave', 1800); play(e.boss ? 'unlock' : 'countdown'); });
    on('waveCleared', () => { hud.banner('¡Oleada superada!', 'bt-banner-good', 1500); play('correct'); });
    on('kingActivated', (e) => { if (e.tower.side === 1) snd('whoosh', 0.5); });
    on('end', (r) => onEnd(r));

    // ---------- Emotes de la IA (limitados: ≥ 9 s entre uno y otro, máx. 4 por combate) ----------
    const aiEmoteOn = !!config.usesAI && !isTutorial && config.handlerId !== 'survival';
    let aiEmoteCount = 0; let aiEmoteLast = -Infinity; let aiLosingSaid = false; let aiHelloSaid = false;
    function aiEmote(kind, chance = 1, delay = 600, { direct = false } = {}) {
      if (!aiEmoteOn || disposed || aiEmoteCount >= 4) return;
      const now = performance.now() / 1000;
      if (now - aiEmoteLast < 9 || Math.random() > chance) return;
      const list = (AI_EMOTES[kind] || []).filter((id) => content.cosmeticsById?.[id]?.type === 'emote');
      if (!list.length) return;
      aiEmoteCount++; aiEmoteLast = now;
      const id = list[Math.floor(Math.random() * list.length)];
      setTimeout(() => {
        if (disposed) return;
        if (direct || st.ended) hud.showEmote(1, id);   // terminado el combate el motor ya no procesa comandos
        else engine.enqueue({ side: 1, type: 'emote', payload: { emoteId: id } });
      }, delay);
    }
    function aiEmoteTick() {
      if (!aiEmoteOn || !running || st.ended) return;
      if (!aiHelloSaid && st.time > 2) { aiHelloSaid = true; aiEmote('hello', 0.35, 0); }
      // Va perdiendo al final: un emote de ánimo o de «pensando», nunca de enfado.
      if (!aiLosingSaid && st.timeLeft != null && st.timeLeft < 40 && st.players[0].crowns > st.players[1].crowns) { aiLosingSaid = true; aiEmote('losing', 0.6, 300); }
    }

    // ---------- Bucle ----------
    let running = false; let disposed = false; let raf = 0; let last = performance.now();
    let tutorialCoach = null;
    let endShownAt = 0;
    // Música más emocionante con la energía x2, el tiempo extra y los últimos 10 segundos (entra al empezar un compás).
    let musicLvl = 0;
    // Música orquestal épica; con la energía x2, el tiempo extra y el final pasa al tema final, más intenso.
    const baseMusic = config.handlerId === 'boss' ? 'boss' : 'battleEpic';
    try { ctx.audio?.setMusicIntensity?.(0); } catch { /* nada */ }
    function musicTick() {
      const l = battleMusicLevel(st);
      if (l !== musicLvl) { musicLvl = l; try { ctx.audio?.setBattleMusic?.(baseMusic, l); } catch { /* nada */ } }
    }
    function frame(now) {
      if (disposed) return;
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      // Pausa mientras hay una ventana modal abierta (rendirse, avisos...): un niño no debe perder por leer.
      const paused = ((ctx.ui?.modal?.count || 0) > 0 || coachPaused) && !st.ended;
      if (running && !st.ended && !paused) { engine.step(dt * timeScale); aiEmoteTick(); }
      root.classList.toggle('bt-paused', paused);
      renderer.render(st.ended || !running ? 1 : engine.alpha, paused ? 0 : dt * (running ? timeScale : 1));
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

    // ---------- Fin ----------
    let finished = false;
    function onEnd(r) {
      if (finished) return;
      finished = true;
      endShownAt = performance.now();
      try { promptCtl.cancel?.(); } catch { /* nada */ }
      timeScale = 1;
      hud.setLocked(true);
      const s = engine.summary(0);
      const summary = { ...s, modeId, arenaId, difficulty: config.difficulty, handlerId: config.handlerId, mathCorrect, mathWrong,
        bossId: config.boss?.id || null, raceStage: params.raceStage ?? null, dailyId: params.dailyId || null, targetWave: params.targetWave || null,
        opponent: config.names[1], aiLevel: config.aiLevel, playedCardIds: playedCardIds.slice(),
        ...(config.draft ? { draft: true } : {}),
        towerLevels: config.towerLevels.slice(), towerTroopIds: (config.towerTroopIds || []).slice(),
        ...(config.opponent ? { opponentTrophies: config.opponent.trophies, opponentLevel: config.opponent.level, opponentDeck: config.decks[1].slice(),
          opponentArchetype: config.opponent.archetype || null, aiSkill: config.opponent.skill } : {}) };
      if (config.handlerId === 'survival') {
        summary.result = 'lose';
        // Oleadas superadas = las que aguantaste hasta que empezó la siguiente (aunque quedaran monstruos vivos).
        summary.wavesCleared = Math.max(summary.wavesCleared || 0, (summary.wave || 1) - 1);
      }
      try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
      play(summary.result === 'win' ? 'victory' : summary.result === 'lose' ? 'defeat' : 'reveal');
      hud.showEnd(summary.result, [st.players[0].crowns, st.players[1].crowns]);
      // Efecto de victoria equipado, a pantalla completa sobre la arena (≤ 4 s; un toque lo salta).
      let victoryFx = null;
      if (summary.result === 'win' && cosm.victoryEffect && config.handlerId !== 'survival') {
        try {
          const kingAt = (side) => { const k = TOWER_POS[side].king; return renderer.fieldToLocal(k.x, k.y - 1.2); };
          const deckArt = (config.decks?.[0] || []).map((id) => content.cardsById?.[id]?.art).filter(Boolean);
          victoryFx = playVictoryEffect(stage, cosm.victoryEffect, { reduced: reducedMotion, anchors: { enemyKing: kingAt(1), myKing: kingAt(0) }, deckArt, play, className: 'bt-victory-fx' });
          window.__MR_BATTLE && (window.__MR_BATTLE.victoryFx = victoryFx);
        } catch (e) { console.warn('[battle] efecto de victoria', e); }
      }
      if (summary.result !== 'draw') aiEmote(summary.result === 'win' ? 'goodGame' : 'proud', summary.result === 'win' ? 0.8 : 0.5, 500, { direct: true });
      if (r?.reason === 'towerHp') hud.banner('¡Empate a coronas! Gana quien tiene más vida en sus torres', 'bt-banner-info', 3000);
      else if (r?.reason === 'time' && config.handlerId === 'boss') hud.banner('¡Se acabó el tiempo! Había que derrotar al jefe', 'bt-banner-info', 3000);
      let granted = null;
      try {
        // Las batallas de práctica no cuentan como batallas normales (ni trofeos, ni estadísticas, ni misiones de victoria).
        granted = isTutorial && ctx.tutorial ? ctx.tutorial.onPracticeEnd(summary, params.tutorial || {}) : processBattleResult(ctx, summary);
      } catch (e) { console.error('[battle] resultados', e); granted = { gold: 0, gems: 0, xp: 0, cards: [], chests: [], items: [], trophyDelta: 0, newArenas: [] }; }
      // A resultados cuando acaba el efecto de victoria (o a los 3,2 s si no hay); saltarlo adelanta la salida.
      const minWait = 3200;
      let left = false;
      const goResults = () => {
        if (disposed || left) return;
        left = true;
        let next = normalizeNext(params.next) || normalizeNext(params.onFinishRoute);
        try { const r2 = params.onFinish?.(summary, granted); if (r2 && typeof r2 === 'object' && r2.screen) next = normalizeNext(r2); } catch (e) { console.warn(e); }
        // Elección: «🃏 Otra Elección» vuelve a la pantalla de elección (mazos y semilla nuevos); no se repite esta batalla.
        const { onFinish, ...restAll } = params;
        let rest = restAll;
        if (config.draft) { const { draft: _d, opponentName: _o, seed: _s, ...r } = restAll; rest = r; }
        const shownCosmetics = { victoryEffect: cosm.victoryEffect?.id || null, celebration: cosm.celebration?.id || null, title: cosm.title?.id || null,
          towerSkin: mySkin?.id || null, oppTitle: cosm.oppTitle?.id || null };
        ctx.router.go('results', { summary, granted, modeId, arenaId, next, battleParams: { ...rest, onFinish }, cosmetics: shownCosmetics,
          ...(config.draft ? { draft: { mode: 'classic', difficulty: config.difficulty, arenaId } } : {}) }, { replace: true });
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
    ctx.bus.emit('battle:started', { modeId, arenaId, difficulty: config.difficulty });
    try { ctx.audio?.playMusic?.(baseMusic); } catch { /* nada */ }
    if (config.boss && config.handlerId === 'boss') setTimeout(() => !disposed && hud.speech(config.boss.personality?.intro || `¡Soy ${config.boss.name}!`, 5000), 200);
    // Subida de trofeos: presentación «Tú contra rival» con los trofeos de los dos.
    if (config.opponent) hud.versus?.({ me: { name: config.names[0], trophies: config.playerTrophies ?? 0, troopId: config.towerTroopIds?.[0], towerLevel: config.towerLevels[0] },
      opp: { ...config.opponent, troopId: config.towerTroopIds?.[1], towerLevel: config.towerLevels[1] }, portrait: config.opponentPortrait });
    hud.setLocked(true);
    // Elección: letrero al empezar (todos a nivel 9, sin trofeos).
    if (config.draft) setTimeout(() => { if (!disposed) hud.banner(DRAFT_TEXT.banner, 'bt-banner-info bt-draft-banner', 3200); }, 500);
    setTimeout(() => {
      if (disposed) return;
      hud.countdown(() => {
        if (disposed) return;
        running = true; last = performance.now(); hud.setLocked(false);
        // Si la página se recarga o se cierra a mitad de combate, contará como derrota (las de práctica, no).
        if (!isTutorial) markBattleStarted(ctx, { modeId, arenaId, difficulty: config.difficulty, raceStage: params.raceStage ?? null, opponentTrophies: config.opponent?.trophies ?? null });
        if (isTutorial && !st.ended) {
          tutorialCoach = startBattleCoach({ ctx, engine, hud, renderer, index: params.tutorial?.index ?? 0, replay: !!params.tutorial?.replay,
            setPaused: (v) => { coachPaused = !!v; },
            onHook: (fn) => { tutHooks.add(fn); return () => tutHooks.delete(fn); } });
        }
      });
    }, config.boss ? 1200 : config.opponent ? 2300 : 350);

    const onVis = () => { if (document.hidden) last = performance.now(); };
    document.addEventListener('visibilitychange', onVis);

    cleanup = () => {
      disposed = true; try { ctx.audio?.setMusicIntensity?.(0); } catch { /* nada */ }
      cancelAnimationFrame(raf);
      try { tutorialCoach?.destroy(); } catch { /* nada */ }
      try { promptCtl.cancel?.(); } catch { /* nada */ }
      for (const o of offs) o();
      ro?.disconnect();
      window.removeEventListener('resize', layout);
      document.removeEventListener('visibilitychange', onVis);
      hud.destroy(); renderer.destroy();
      if (!finished) {
        try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
        // Salir de un combate empezado sin terminarlo cuenta como derrota.
        if (running) { try { settleAbandonedBattle(ctx); } catch (e) { console.warn(e); } }
      }
      void endShownAt;
    };
    // Depuración / e2e
    window.__MR_BATTLE = { engine, config, renderer, hud, local, cosmetics: cosm, get coachPaused() { return coachPaused; } };
  },

  unmount() { cleanup?.(); cleanup = null; if (window.__MR_BATTLE) window.__MR_BATTLE = null; },
};
