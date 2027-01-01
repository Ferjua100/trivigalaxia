// «2 VS 2» online (design/two_v_two/SPEC.md §5-§7; ARCHITECTURE.md §10): combate EN DIRECTO de CUATRO compañeros de clase,
// dos contra dos. Los cuatro clientes simulan el mismo motor con «asientos» (misma semilla, cartas a nivel 9) y solo se
// envían los comandos (lockstep de 4, src/net/lockstep.js). onlineBattle.js (partidas de dos) NO se toca.
//   - SOLO PERSONAS: aquí no se crea ningún controlador de IA; si un compañero se va, el que queda sigue SOLO (energía ×1,5);
//   - cada niño juega con SU mazo, SU mano y SU energía; las torres son del EQUIPO; mi equipo siempre abajo (createSeatView);
//   - mis tropas en azul, las de mi compañero en verde discontinuo con ▲, las rivales en rojo (el renderer usa view.roleOf);
//   - preguntas de multiplicar de cada uno, SIN cámara lenta (el tiempo no se para online);
//   - el motor avanza con driver.frame(); si falta alguien: «⏳ Esperando a Hugo…» y, a los 5 s, cuánto queda para seguir sin él;
//   - «🏳️ Salir de la partida» (con confirmación) = abandono: derrota para mí; la partida sigue para los otros tres.
// Las copas 2 vs 2 cambian en UN solo sitio (ctx.duo.recordResult / settleAbandon, una vez por sala).
// params: { room, start: { setup, meta, startAt, info: [fichas ×4 en orden de asiento] }, classCode, me: { nick, avatar },
//           initial? (reincorporación tras recargar) }
import { h, imgWithFallback } from '../dom.js';
import { createDuoBattle, buildDuoBattleConfig } from '../../battle/duoSetup.js';
import { createSeatView } from '../../battle/mirrorView.js';
import { setDeterministicMath } from '../../battle/detMath.js';
import { createBattleRenderer } from '../../battle/battleRenderer.js';
import { createBattleHUD } from '../../battle/battleHUD.js';
import { TOWER_POS } from '../../battle/arenaLayout.js';
import { playVictoryEffect } from '../fx/victoryEffects.js';
import { registerFxLibrary, FX_MAX_MS } from '../fx/fxCore.js';
import { currentOnlineSession } from '../onlineClient.js';
import { BONUS_GAP_TICKS } from '../../net/protocol.js';
import { markOnlinePending, recordOnlineResult, clearOnlinePending, settleOnlinePending } from '../../progression/onlineStats.js';
import { battleMusicLevel } from '../../audio/audio.js';
import { DUO_TEXT, duoTeams, duoResultOf, duoAbandonNotice, joinNames } from '../duoView.js';

let cleanup = null;

function equipped(ctx, type) {
  let id = null;
  try { id = ctx.cosmetics?.resolveForBattle ? ctx.cosmetics.resolveForBattle(type) : null; } catch { id = null; }
  let def = id ? ctx.content.cosmeticsById?.[id] : null;
  if (!def) { try { def = ctx.cosmetics?.equippedDef?.(type) || null; } catch { def = null; } }
  return def || null;
}
const avatarOf = (content, id) => { const def = id ? content.cosmeticsById?.[id] : null; return { src: def?.image || def?.art?.[0]?.path || null, emoji: def?.emoji || '👥' }; };

export default {
  id: 'duoBattle', title: '2 vs 2', showTopBar: false, showNav: false, music: null, blockBack: true,

  mount(root, params = {}, ctx) {
    const content = ctx.content;
    const save = ctx.store.get();
    const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
    const session = currentOnlineSession();
    const room = params.room;
    const toLobby = (notice, o = {}) => {
      ctx.router.go('online', { mode: 'duo', again: true }, { replace: true });
      if (notice) setTimeout(() => ctx.ui.toast?.show(notice, { icon: o.icon || '👫', type: 'warn', duration: o.duration || 4500 }), 300);
    };
    if (!session || !room || !params.start?.setup) { setTimeout(() => toLobby('No se pudo preparar la partida.'), 0); cleanup = () => {}; return; }
    const mySeat = room.mySeat; const mySide = room.mySide === 1 ? 1 : 0;
    const mateSeat = mySeat ^ 1;
    const classCode = params.classCode || room.code;

    // ---------- Motor de cuatro asientos (matemáticas deterministas SOLO durante la partida; nunca una IA) ----------
    let engine; let config;
    setDeterministicMath(true);
    try { config = buildDuoBattleConfig(content, params.start.setup); engine = createDuoBattle(content, params.start.setup); }
    catch (e) {
      setDeterministicMath(false);
      console.warn('[2v2] setup', e);
      room.leave?.().catch?.(() => {});
      setTimeout(() => toLobby('No se pudo preparar la partida. ¡Busca otro equipo!'), 0);
      cleanup = () => {};
      return;
    }
    const st = engine.state;
    const view = createSeatView(engine, mySeat);   // mi equipo abajo; players[0] = mi asiento + mi bando
    const level = config.onlineLevel || 9;
    const reducedMotion = !!save.settings?.reducedMotion;
    // Fichas de los cuatro (apodo, avatar, copas 2 vs 2), en orden de asiento. Los apodos del motor mandan si falta algo.
    const info = [0, 1, 2, 3].map((i) => { const p = params.start.info?.[i] || {}; return { seat: i, uid: p.uid || room.seats?.[i] || null, nick: p.nick || config.seatNames?.[i] || `Jugador ${i + 1}`, avatar: p.avatar || null, trophies: Number.isFinite(p.trophies) ? p.trophies : null, towerSkin: p.towerSkin || null }; });
    const me = { ...info[mySeat], nick: params.me?.nick || info[mySeat].nick };
    const mate = info[mateSeat];
    const rivals = view.team.rivals.map((i) => info[i]);
    const myDeck = (params.start.setup.seats?.[mySeat]?.deck || []).slice();

    // ---------- DOM ----------
    root.classList.add('bt-root', 'ob-root', 'duo-battle');
    const stage = h('div.bt-stage');
    const canvas = h('canvas.bt-canvas');
    stage.append(canvas);
    root.append(stage);
    registerFxLibrary(content);

    const emotes = (() => { try { return (ctx.cosmetics?.emoteSlots?.() || ctx.cosmetics?.equipped?.('emote') || []).filter(Boolean); } catch { return save.cosmetics?.equipped?.emotes || []; } })();
    const cosm = { towerSkin: null, victoryEffect: equipped(ctx, 'victoryEffect'), celebration: equipped(ctx, 'celebration'), title: equipped(ctx, 'title'), avatar: equipped(ctx, 'avatar'), emotes, cardFrame: null };
    const fr = equipped(ctx, 'cardFrame'); if (fr && fr.unlock?.type !== 'default') cosm.cardFrame = fr;
    const arena = content.arenasById?.[params.start.setup.arenaId] || config.arena || content.arenas?.[0] || {};
    // Torres del EQUIPO: el aspecto del primer jugador de cada equipo (asientos 0 y 2); si no existe aquí, las de la arena.
    const skinOf = (side) => content.cosmeticsById?.[info[side * 2].towerSkin] || content.cosmeticsById?.[arena.towerSkin] || null;
    cosm.towerSkin = skinOf(mySide);
    const emoteLookup = (id) => content.cosmeticsById?.[id] || null;
    const fxPath = (id) => content.fxLibraryById?.[id]?.path || `assets/cosmetics/fx/${id}.webp`;
    const renderer = createBattleRenderer({ canvas, engine, arena, towerSkins: [skinOf(mySide), skinOf(1 - mySide)], fieldImage: arena.field || null, reducedMotion, emoteLookup, fxPath, view });

    // ---------- Matemáticas (sin cámara lenta): las preguntas son de cada niño ----------
    const rules = st.rules;
    let mathBusy = false; let lastGateAt = -Infinity; let mathCorrect = 0; let mathWrong = 0; let bonusCounter = 0;
    let lastBonusTick = -Infinity; let bonusQueue = 0; let bonusTimer = 0;
    let driver = null; let rt = null;
    let running = false; let disposed = false; let finished = false; let raf = 0; let last = performance.now();
    const mySeatState = () => st.seats?.[mySeat] || null;
    const issue = (type, payload) => (!driver || finished || mySeatState()?.active === false ? null : driver.issue(type, payload));
    const flushBonus = () => {
      bonusTimer = 0;
      if (!bonusQueue || disposed || finished || st.ended) return;
      const gap = BONUS_GAP_TICKS + 20;
      if (st.tick - lastBonusTick < gap) { bonusTimer = setTimeout(flushBonus, 250); return; }
      const amount = rules.mathBonus?.elixir || 2;
      if (issue('bonusElixir', { amount })) { bonusQueue--; lastBonusTick = st.tick; hud.banner(`¡Bonus matemático! +${amount} ⚡`, 'bt-banner-good', 1400); }
      if (bonusQueue) bonusTimer = setTimeout(flushBonus, 250);
    };
    const promptCtl = {};
    const gateCooldown = rules.mathGateCooldown ?? 18;
    const mathGateReady = () => !mathBusy && st.time - lastGateAt >= gateCooldown;
    async function askMath(opts) {
      mathBusy = true;
      let res = null;
      try { res = await ctx.ui.mathPrompt.ask({ compact: true, controller: promptCtl, ...opts }); }
      catch (e) { console.warn('[2v2] mathPrompt', e); res = { correct: false, quality: 0, cancelled: true }; }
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
    const pendingCards = new Set();
    async function onDeploy(cardId, vx, vy) {
      const def = content.cardsById?.[cardId] || content.unitsById?.[cardId];
      if (!def || st.ended || pendingCards.has(cardId)) return;
      const { x, y } = renderer.viewToReal(vx, vy);
      let buff = null;
      if (def.mathGate && mathGateReady() && ctx.ui?.mathPrompt?.ask) {
        lastGateAt = st.time;
        pendingCards.add(cardId);
        renderer.setPreview({ def, x: vx, y: vy, valid: true, pending: true });
        const res = await askMath({ context: def.mathGate.context || 'deploy', title: `¡Potencia: ${def.name}!`, subtitle: 'Acierta y saldrá más fuerte (¡el tiempo sigue!)' });
        renderer.setPreview(null);
        pendingCards.delete(cardId);
        if (st.ended || disposed || finished) return;
        if (res.correct) buff = { statMult: def.mathGate.bonus?.statMult || 1.2 };
        else if (!res.cancelled) hud.banner('Sale sin potenciar. ¡La próxima vez!', 'bt-banner-info', 1600);
      }
      const m = issue('deploy', { cardId, x, y, buff });
      if (m && buff) lastGateAt = st.time;
      if (m) {
        pendingCards.add(cardId);
        renderer.fx?.ring?.(vx, vy, { radius: 1.1, color: '#ffffff', life: 0.5, width: 0.1 });
        setTimeout(() => pendingCards.delete(cardId), 1200);
      }
    }
    async function onAbility(unit) {
      if (mathBusy || st.ended || !unit.active) return;
      const label = unit.active.def.label || 'Habilidad';
      const res = await askMath({ context: unit.active.def.mathContext || 'ability', title: label, subtitle: `${unit.name}: ¡acierta para lanzarla!` });
      if (st.ended || disposed || finished) return;
      issue('ability', { unitId: unit.id, quality: res.correct ? (res.quality || 1) : 0 });
      if (!res.correct && !res.cancelled) hud.banner('La habilidad falló… ¡se recarga rápido!', 'bt-banner-info', 1500);
    }
    /** «🏳️ Salir de la partida» (SPEC §6.3): con confirmación; la partida sigue mientras decido. */
    async function onLeave() {
      if (st.ended || finished) return;
      const mateHere = st.seats?.[mateSeat]?.active !== false;
      const ok = await ctx.ui.modal.confirm(DUO_TEXT.leaveTitle, DUO_TEXT.leaveBody(mate.nick, mateHere), { okLabel: DUO_TEXT.leaveYes, cancelLabel: DUO_TEXT.leaveNo });
      if (!ok || st.ended || finished || disposed) return;
      abandon({ send: true });
    }

    const av = (p) => { const a = avatarOf(content, p.avatar); return { nick: p.nick, seat: p.seat, avatarSrc: a.src, avatarEmoji: a.emoji }; };
    const teams0 = duoTeams(info, null, mySeat);
    const hudConfig = { ...config, opponent: null, arena, onlineLevel: level, names: [me.nick, teams0.rivalsName],
      towerTroops: mySide === 1 ? [config.towerTroops[1], config.towerTroops[0]] : config.towerTroops,
      towerTroopIds: mySide === 1 ? [config.towerTroopIds[1], config.towerTroopIds[0]] : config.towerTroopIds,
      duo: { mate: av(mate), rivals: rivals.map(av) } };
    const hud = createBattleHUD({ root, stage, ctx, engine: view, renderer, config: hudConfig, cosmetics: cosm, callbacks: {
      onDeploy, onAbility, onBreakShield: () => {}, onSurrender: onLeave, mathGateReady,
      shieldBusy: () => mathBusy,
      onInvalidDrop: () => false,
      onEmote: (em) => {
        if (!running || st.ended) { play('tap'); hud.showEmote(0, em.id); return; }
        if (!issue('emote', { emoteId: em.id })) hud.banner('¡Espera un poco para otro emote!', 'bt-banner-info', 1000);
      },
      canInteract: () => running && !st.ended && !finished && mySeatState()?.active !== false,
    } });

    // Indicadores de red y etiqueta fija del modo (donde otras partidas dicen «🤝 Amistosa»).
    const waitText = h('span.duo-wait-text', {}, DUO_TEXT.waitingFor([]));
    const waitMore = h('small.duo-wait-more');
    const waitEl = h('div.ob-net.ob-waiting.duo-net-wait', { role: 'status' }, h('span.ob-dot'), h('span.duo-net-lines', {}, waitText, waitMore));
    const connEl = h('div.ob-net.ob-conn', { role: 'status' }, DUO_TEXT.lostConnection);
    stage.append(waitEl, connEl);
    root.classList.add('ob-is-friendly');
    stage.append(h('div.ob-friendly.duo-chip', { role: 'note', title: DUO_TEXT.chipTitle }, DUO_TEXT.chip));

    // ---------- Eventos (vista: bando 0 = mi equipo; el asiento dice de quién es) ----------
    const offs = [];
    const on = (evt, fn) => offs.push(view.on(evt, fn));
    const throttle = {};
    const snd = (name, gap = 0.08) => { const t = performance.now() / 1000; if ((throttle[name] || 0) + gap > t) return; throttle[name] = t; play(name); };
    const playedCardIds = [];
    on('deploy', (e) => {
      if (e.seat === mySeat) { snd('deploy', 0.05); hud.flashCard?.(e.slot); if (e.cardId) { playedCardIds.push(e.cardId); pendingCards.delete(e.cardId); } }
      else { snd('whoosh', 0.2); if (e.seat === mateSeat && e.cardId) { try { hud.mateCard?.(e.cardId); } catch { /* nada */ } } }
    });
    on('rejected', (e) => { if (e.seat === mySeat) { if (e.cardId) pendingCards.delete(e.cardId); if (e.reason === 'elixir') hud.notEnough(); else if (e.reason !== 'paused' && e.reason !== 'seat') play('error'); } });
    on('projectile', (e) => { const k = e.proj?.kind; snd(k === 'magic' || k === 'heal' || k === 'laser' ? 'magic' : k === 'ice' ? 'freeze' : 'arrow', 0.12); });
    on('hit', (e) => { if (e.kind === 'melee') snd('hit', 0.09); });
    on('spell', (e) => { if (e.impact || e.effect === 'meteor' || e.effect === 'explosion') snd(e.effect === 'freeze' ? 'freeze' : 'explosion', 0.1); });
    // Emotes: los ven LOS CUATRO, cada uno sobre la ficha de quien lo envía (el mío, sobre mi torre).
    on('emote', (e) => { play('tap'); if (e.seat === mySeat || !Number.isInteger(e.seat)) hud.showEmote(e.side, e.emoteId); else hud.showEmote(e.side, e.emoteId, { seat: e.seat }); });
    on('ability', () => snd('magic', 0.2));
    on('doubleElixir', () => { hud.bigBanner('<b>x2</b> Energía', 'bt-x2', 1800); play('levelUp'); });
    on('towerDestroyed', (e) => {
      play('towerDestroyed');
      try { hud.crownFly(e.side, renderer.fieldToScreen(e.entity.x, e.entity.y - 1)); } catch { /* nada */ }
      if (e.side === 1 && !st.ended) hud.banner(e.tower === 'king' ? '¡Torre del Rey derribada!' : '¡Torre derribada! 👑', 'bt-banner-good', 1500);
    });
    on('overtime', () => { hud.bigBanner('¡Tiempo extra!<small>¡La próxima torre gana!</small>', 'bt-overtime', 2400); play('unlock'); });
    // Alguien se va (salir, cerrar o más de 20 s sin red): aviso claro para los que siguen. Nunca entra una IA.
    const leftSeats = new Set();
    on('seatLeft', (e) => {
      if (leftSeats.has(e.seat)) return; leftSeats.add(e.seat);
      if (e.seat === mySeat) return;
      play('error');
      hud.banner(DUO_TEXT.left(info[e.seat]?.nick), 'bt-banner-info duo-left-banner', 2600);
    });
    on('seatSolo', (e) => {
      if (e.seat === mySeat) setTimeout(() => { if (!disposed && !st.ended) { hud.bigBanner(`${DUO_TEXT.alone}<small>${DUO_TEXT.aloneSub}</small>`, 'bt-x2 duo-alone', 2800); root.classList.add('duo-is-alone'); } }, 900);
      else if (view.roleOf(e.seat) === 'rival') setTimeout(() => { if (!disposed && !st.ended) hud.banner(DUO_TEXT.rivalAlone(info[e.seat]?.nick), 'bt-banner-info duo-rival-alone', 3000); }, 2700);
    });
    const offEnd = engine.on('end', () => onEnd());

    // ---------- Red (lockstep de 4) ----------
    let waitingSince = 0; let waitTimer = 0; let waitSeats = []; let waitShowAt = 0;
    const disconnectSec = Math.round((Number(content.online?.lockstep?.disconnectSec) || 20));
    const paintWait = () => {
      const names = waitSeats.map((i) => info[i]?.nick).filter(Boolean);
      waitText.textContent = DUO_TEXT.waitingFor(names);
      const secs = (Date.now() - waitingSince) / 1000;
      waitMore.textContent = secs >= 5 ? DUO_TEXT.waitingLong(names, Math.max(1, disconnectSec - secs)) : '';
      waitEl.classList.toggle('show', !finished && Date.now() >= waitShowAt);
    };
    const setWaiting = (w, seats) => {
      const show = !!w && !finished;
      const next = (seats || []).filter((i) => i !== mySeat);
      // Si cambia A QUIÉN se espera, la cuenta empieza de nuevo: el «si no vuelve en N s» es de esa persona, no de la anterior
      // (al dar de baja a alguien, un instante se espera a los demás: no puede heredar una cuenta atrás casi agotada).
      // Y el aviso con los nombres nuevos no sale hasta pasado un momento: casi siempre es un instante y no hay que alarmar.
      // (Si sigue faltando alguno de los de antes, la cuenta es la suya y no se toca.)
      if (!waitSeats.some((i) => next.includes(i))) { waitingSince = 0; waitShowAt = show && waitSeats.length ? Date.now() + 1500 : 0; }
      waitSeats = next;
      clearInterval(waitTimer); waitTimer = 0;
      if (show) { if (!waitingSince) waitingSince = Date.now(); paintWait(); waitTimer = setInterval(paintWait, 500); } else { waitingSince = 0; waitShowAt = 0; waitEl.classList.remove('show'); }
    };
    rt = session.createDuoRuntime(room, { engine, startAt: params.start.startAt, initial: params.initial || null,
      onWaiting: (w, x) => setWaiting(w, x?.seats),
      onKicked: (x) => { if (!finished && !disposed) abandon({ send: false, kicked: true, local: !!x?.local }); },
      onNotStarted: (x) => { if (!finished && !disposed) notStarted(x); },
      onEnd: () => onEnd(),
    });
    driver = rt.driver;
    // Sin red soy YO quien falta: solo se enseña «Conexión perdida» (no «Esperando a…», que señalaría a los demás).
    const offConn = session.fb.onConnected((c) => { connEl.classList.toggle('show', !c && !finished); root.classList.toggle('duo-offline', !c && !finished); });

    // Partida empezada (recargar o cerrar = abandono, salvo volver a tiempo) y señal de vida cada pocos segundos.
    function serverNowSafe() { try { const n = Number(session?.fb?.serverNow?.()); return Number.isFinite(n) && n > 0 ? n : null; } catch { return null; } }
    const rivalNicks = rivals.map((p) => p.nick);
    // started: false hasta el primer tick: cerrar en la cuenta atrás no es un abandono (la partida no llegó a empezar, SPEC §6.5).
    markOnlinePending(ctx, { duo: true, mode: 'classic', room: room.room, classCode, mate: mate.nick, rivals: rivalNicks, rivalNick: joinNames(rivalNicks), mySeat, started: !!params.initial });
    if (!params.initial) { try { ctx.duo.battleStarted({ room: room.room, code: classCode, mate: mate.nick, rivals: rivalNicks, now: serverNowSafe() }); } catch (e) { console.warn('[2v2] empezar', e); } }
    const alive = setInterval(() => { if (!finished) markOnlinePending(ctx, { ...(ctx.store.get().online?.pending || {}), at: Date.now() }); }, 4000);

    let musicLvl = 0;
    try { ctx.audio?.setMusicIntensity?.(0); } catch { /* nada */ }
    function musicTick() {
      const l = battleMusicLevel(st);
      if (l !== musicLvl) { musicLvl = l; try { ctx.audio?.setBattleMusic?.('battleEpic', l); } catch { /* nada */ } }
    }
    function frame(now) {
      if (disposed) return;
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
      if (!finished || st.ended) { try { driver.frame(); } catch (e) { console.error('[2v2] frame', e); } }
      if (!running && st.tick > 0 && !finished) {
        running = true; hud.setLocked(false);
        try { const p = ctx.store.get().online?.pending; if (p?.duo === true && p.room === room.room && p.started === false) markOnlinePending(ctx, { ...p, started: true, at: Date.now() }); } catch { /* nada */ }
      }
      renderer.render(1, dt);
      hud.update(dt);
      musicTick();
      raf = requestAnimationFrame(frame);
    }
    // Ficha de mi compañero: en vertical, sobre el césped abajo a la izquierda; en horizontal (móvil apaisado) el campo es
    // estrecho y taparía la esquina de mi torre, así que pasa al panel lateral, debajo de los rivales y el reloj.
    const mateChip = root.querySelector('.bt-duo-mate');
    const mateHome = mateChip?.parentElement || null;
    function placeMateChip(landscape) {
      if (!mateChip || !mateHome) return;
      const side = landscape ? root.querySelector('.bt-top') : null;
      const to = side || mateHome;
      if (mateChip.parentElement !== to) to.append(mateChip);
      mateChip.classList.toggle('is-side', !!side);
    }
    function layout() {
      const r = root.getBoundingClientRect();
      const landscape = r.width > r.height * 1.05;
      root.classList.toggle('bt-landscape', landscape);
      placeMateChip(landscape);
      renderer.resize();
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => renderer.resize()) : null;
    ro?.observe(stage);
    window.addEventListener('resize', layout);
    layout();
    raf = requestAnimationFrame(frame);

    // ---------- Inicio: presentación de los CUATRO y cuenta atrás hasta la hora de inicio del servidor ----------
    const msToStartRaw = () => (params.start.startAt || 0) - session.fb.serverNow();
    try { ctx.audio?.playMusic?.('battleEpic'); } catch { /* nada */ }
    hud.setLocked(true);
    if (!params.initial) {
      const card = (p, cls) => { const a = avatarOf(content, p.avatar); return h(`div.duo-vs-player${cls}`, {},
        h('div.duo-vs-avatar', {}, imgWithFallback(a.src, { emoji: a.emoji || '👥', color: cls.includes('rival') ? '#e53935' : '#3a8dff', className: 'duo-vs-img' })),
        h('b.duo-vs-nick', {}, p.nick), h('small.duo-vs-tr', {}, p.trophies != null ? `🏆 ${p.trophies}` : (p.seat === mySeat ? 'Tú' : ' '))); };
      const pres = h('div.bt-versus.duo-versus', { role: 'status' },
        h('div.duo-vs-team.is-mine', {}, card({ ...me, trophies: (() => { try { return ctx.duo.trophies(); } catch { return me.trophies; } })() }, '.is-me'), card(mate, '.is-mate')),
        h('div.bt-vs-mid.duo-vs-mid', {}, 'VS'),
        h('div.duo-vs-team.is-rivals', {}, rivals.map((p) => card(p, '.is-rival'))),
        h('div.duo-vs-extra', {}, DUO_TEXT.versusExtra(level)),
        h('div.duo-vs-towers', {}, DUO_TEXT.towersOf(info[mySide * 2].nick)));
      stage.append(pres);
      requestAnimationFrame(() => pres.classList.add('show'));
      setTimeout(() => { pres.classList.add('hide'); setTimeout(() => pres.remove(), 500); }, Math.max(2100, Math.min(3200, msToStartRaw() - 300)));
      const ms = msToStartRaw();
      if (ms > -500) setTimeout(() => { if (!disposed) hud.countdown(() => {}); }, Math.max(0, ms - 2400));
    }

    // ---------- Abandono: salir con el botón, baja por caída (onKicked) o sin red demasiado tiempo ----------
    async function abandon({ send = false, kicked = false } = {}) {
      if (finished || disposed) return;
      finished = true;
      setWaiting(false); connEl.classList.remove('show');
      try { promptCtl.cancel?.(); } catch { /* nada */ }
      hud.setLocked(true);
      clearInterval(alive);
      try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
      if (send) { try { await session.leaveDuoMatch(room, rt); } catch (e) { console.warn('[2v2] salir', e); } }
      else { try { rt.stop(); } catch { /* nada */ } room.leave?.().catch?.(() => {}); }
      session.leaveClass?.()?.catch?.(() => {});
      let out = null;
      try { out = settleOnlinePending(ctx, { now: serverNowSafe() })?.duoResult || null; } catch (e) { console.warn(e); clearOnlinePending(ctx); }
      if (window.__MR_BATTLE) window.__MR_BATTLE.final = { result: 'lose', abandoned: true, kicked, outcome: out };
      if (disposed) return;
      toLobby(`${kicked && !out?.notStarted ? `${DUO_TEXT.kicked} ` : ''}${duoAbandonNotice(out)}`, { icon: out?.notStarted ? '👫' : '🏳️', duration: 6000 });
    }

    // ---------- Alguien se fue en la cuenta atrás (nunca llegó a jugar): la partida no cuenta para nadie (SPEC §6.5) ----------
    function notStarted() {
      if (finished || disposed) return;
      finished = true;
      setWaiting(false); connEl.classList.remove('show');
      try { promptCtl.cancel?.(); } catch { /* nada */ }
      hud.setLocked(true);
      clearInterval(alive);
      try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
      try { rt.stop(); } catch { /* nada */ }
      // La sala se cierra: quien se fue, al volver, ve que no llegó a empezar (y no pierde copas por ello).
      Promise.resolve(room.setEnded?.()).catch(() => {}).then(() => room.leave?.()).catch(() => {});
      session.leaveClass?.()?.catch?.(() => {});
      clearOnlinePending(ctx);
      try { ctx.duo.cancelBattle?.(room.room); } catch { /* nada */ }
      if (window.__MR_BATTLE) window.__MR_BATTLE.final = { result: null, notStarted: true };
      if (disposed) return;
      toLobby(DUO_TEXT.notArrivedLobby, { icon: '👫', duration: 6000 });
    }

    // ---------- Fin normal ----------
    async function onEnd() {
      if (finished || disposed) return;
      if (!st.ended) return;
      finished = true;
      // Lo primero, ANTES de cualquier espera de red: el resultado de MI asiento (el motor es determinista y los cuatro lo
      // saben ya). Si la página se recarga mientras se apunta, la partida a medias se liquida con ESTE resultado y no como
      // abandono (SPEC §7: una sola vez, aunque se pierda la conexión justo al final).
      try {
        const sts = Array.isArray(st.result?.seats) ? st.result.seats : [null, null, null, null];
        const p = ctx.store.get().online?.pending;
        if (p?.duo === true && p.room === room.room) {
          markOnlinePending(ctx, { ...p, started: true, at: Date.now(), ended: { result: sts[mySeat] != null ? 'lose' : duoResultOf(st.result?.winner ?? null, mySide), iLeft: sts[mySeat] != null, mateLeft: sts[mateSeat] != null, reason: st.result?.reason || null } });
        }
      } catch (e) { console.warn('[2v2] apuntar el final', e); }
      setWaiting(false); connEl.classList.remove('show');
      try { promptCtl.cancel?.(); } catch { /* nada */ }
      hud.setLocked(true);
      clearInterval(alive);
      let final = { winner: st.result?.winner ?? null, reason: st.result?.reason || null, agreed: true, seats: Array.isArray(st.result?.seats) ? [...st.result.seats] : [null, null, null, null] };
      try { final = await session.finishDuoMatch(room, engine); } catch (e) { console.warn('[2v2] finishDuoMatch', e); }
      session.leaveClass?.()?.catch?.(() => {});
      const seats = Array.isArray(final.seats) ? final.seats : [null, null, null, null];
      const iLeft = seats[mySeat] != null;
      const mateLeft = seats[mateSeat] != null;
      const result = iLeft ? 'lose' : duoResultOf(final.winner, mySide);
      const reason = final.reason || st.result?.reason || null;
      const summary = { ...engine.summary(mySide, { seat: mySeat }), result, reason, towerTroopIds: hudConfig.towerTroopIds, towerLevels: [level, level] };
      // Lo mío de verdad en esta partida (el resumen del bando suma a los dos compañeros).
      const mine = st.seats?.[mySeat];
      if (mine) { summary.cardsPlayed = mine.cardsPlayed || 0; summary.unitsDeployed = mine.unitsDeployed || 0; }
      let outcome = null;
      try {
        outcome = iLeft ? ctx.duo.settleAbandon({ room: room.room }, { now: serverNowSafe() })
          : ctx.duo.recordResult({ room: room.room, result, mateLeft, solo: mateLeft, now: serverNowSafe() });
      } catch (e) { console.error('[2v2] copas', e); }
      try { recordOnlineResult(ctx, { mode: 'classic', result, reason, duo: { mate: mate.nick, rivals: rivalNicks } }); } catch (e) { console.warn(e); clearOnlinePending(ctx); }
      try { session.setPresenceDuo?.(0, ctx.duo.trophies())?.catch?.(() => {}); } catch { /* nada */ }
      try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
      play(result === 'win' ? 'victory' : result === 'lose' ? 'defeat' : 'reveal');
      const rivalsGone = reason === 'rivalLeft' && result === 'win';
      if (rivalsGone) hud.banner(mateLeft ? DUO_TEXT.rivalsGoneOne : DUO_TEXT.rivalsGone, 'bt-banner-good', 3000);
      hud.showEnd(result, [summary.crowns, summary.enemyCrowns]);
      let victoryFx = null;
      if (result === 'win' && cosm.victoryEffect) {
        try {
          const at = { enemyKing: renderer.fieldToLocal(TOWER_POS[1].king.x, TOWER_POS[1].king.y - 1.2), myKing: renderer.fieldToLocal(TOWER_POS[0].king.x, TOWER_POS[0].king.y - 1.2) };
          victoryFx = playVictoryEffect(stage, cosm.victoryEffect, { reduced: reducedMotion, anchors: at, deckArt: myDeck.map((id) => content.cardsById?.[id]?.art).filter(Boolean), play, className: 'bt-victory-fx' });
        } catch (e) { console.warn('[2v2] efecto de victoria', e); }
      }
      const teams = duoTeams(info, seats, mySeat);
      const granted = { gold: outcome?.granted?.gold || 0, gems: 0, xp: outcome?.granted?.xp || 0, cards: [], chests: [], items: [], trophyDelta: 0, newArenas: [], newStadiums: [], cosmetics: [], duo: outcome };
      let statsLine = null; try { statsLine = ctx.duo.statsLine(); } catch { statsLine = null; }
      const online = { mode: 'duo', myNick: me.nick, classCode, reason, agreed: final.agreed !== false, statsLine,
        duo: { level, outcome, rivalsGone, mateLeft, teams: { mine: teams.mine, rivals: teams.rivals, mineName: teams.mineName, rivalsName: teams.rivalsName },
          mate: teams.mate ? { uid: teams.mate.uid, nick: teams.mate.nick, avatar: teams.mate.avatar, left: teams.mate.left } : null } };
      if (window.__MR_BATTLE) window.__MR_BATTLE.final = { result, summary, granted, online, seats, winner: final.winner };
      let left = false;
      const goResults = () => {
        if (disposed || left) return;
        left = true;
        let arenaId = null; try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
        ctx.router.go('results', { summary: { ...summary, opponent: teams.rivalsName || 'Los rivales', opponentTrophies: null, mathCorrect, mathWrong, playedCardIds, online: true },
          granted, modeId: 'ladder', arenaId, next: null, online,
          cosmetics: { victoryEffect: cosm.victoryEffect?.id || null, celebration: cosm.celebration?.id || null, title: cosm.title?.id || null, towerSkin: cosm.towerSkin?.id || null } }, { replace: true });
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
    // Cerrar o recargar la pestaña NO envía la salida: quien recarga puede volver antes de 20 s (SPEC §6.2). Si no vuelve,
    // los otros tres le dan de baja por caída.

    cleanup = () => {
      disposed = true; try { ctx.audio?.setMusicIntensity?.(0); } catch { /* nada */ }
      cancelAnimationFrame(raf);
      clearInterval(alive); clearInterval(waitTimer);
      clearTimeout(bonusTimer);
      try { promptCtl.cancel?.(); } catch { /* nada */ }
      // Salir a mitad (otra pantalla): se envía la salida para que nadie espere 20 s, y abandono aquí.
      const midway = !finished && !st.ended;
      if (midway) { finished = true; session.leaveDuoMatch(room, rt).catch(() => {}); }
      else { try { rt.stop(); } catch { /* nada */ } }
      for (const o of offs) { try { o?.(); } catch { /* nada */ } }
      try { offEnd?.(); offConn?.(); } catch { /* nada */ }
      ro?.disconnect();
      window.removeEventListener('resize', layout);
      document.removeEventListener('visibilitychange', onVis);
      hud.destroy(); renderer.destroy();
      setDeterministicMath(false);
      if (midway) {
        try { ctx.audio?.stopMusic?.(); } catch { /* nada */ }
        try {
          const out = settleOnlinePending(ctx, { now: serverNowSafe() })?.duoResult || null;
          setTimeout(() => { try { ctx.ui.toast?.show(duoAbandonNotice(out), { icon: '🏳️', type: 'warn', duration: 5000 }); } catch { /* nada */ } }, 300);
        } catch (e) { console.warn(e); clearOnlinePending(ctx); }
      }
    };
    // Depuración / e2e
    window.__MR_BATTLE = { engine, config, hudConfig, renderer, hud, view, driver, online: true, duo: true, mySeat, mySide, mateSeat, mode: 'duo', cosmetics: cosm, info, towerLevels: [level, level],
      get running() { return running; }, get finished() { return finished; } };
  },

  unmount() { cleanup?.(); cleanup = null; if (window.__MR_BATTLE) window.__MR_BATTLE = null; },
};
