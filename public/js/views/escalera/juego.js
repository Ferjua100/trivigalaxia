// TriviGalaxia — ESCALERA ESTELAR · la partida (modo `ladder`, docs/ESCALERA.md §4.12).
//
// No tiene ruta propia: se entra por #/partida. partida.js carga la partida y, si es una Escalera, nos entrega la pantalla:
//
//   const { ladderGame } = await import('/js/views/escalera/juego.js');
//   const juego = await ladderGame(ctx, { root, state, packs, from, body, whenShown });      // juego.onShow() al acabar la transición
//
// El servidor manda (él corrige, decide los comodines y reparte los premios). Aquí se pinta y se pone el suspense.
//
//   fases del cliente:  intro → question (sin marcar | marcada) → sending (confirmada: suspense) → feedback → … → ended
//
//   · question  los cuatro botones de siempre: tocar uno lo MARCA (se puede cambiar o quitar); «¡Confirmo!» lo envía. Sin reloj.
//   · sending   todo bloqueado; se espera LADDER.suspenseMs[tramo] desde el toque (nada con «menos movimiento») y se corrige.
//   · feedback  acierto: la nave sube, explicación, «Siguiente pregunta» y «Me planto».
//   · ended     fallo (la nave baja a la estación), cima, plantarse o salir: «Ver resultados».
//
// La marca sin confirmar es solo de este dispositivo (sessionStorage): no compromete a nada. Todo lo demás (pregunta, tachadas,
// lo que enseñaron los comodines) lo devuelve el servidor igual al recargar.
//
// Piezas: escalera.js (la escalera y su barra plegada), publico.js (las barras del público), pausa.js y textos.js.

import { h, useCss, wait, fx, animate, reducedMotion } from '/js/core/dom.js';
import { LADDER, SOLO_MODES, ladderTier, ladderCoins, ladderSafeStep } from '/shared/constants.js';
import { gameById } from '/js/core/games.js';
import {
  GameLayout, GameHud, QuestionProgress, ScoreCounter, showVerdict, QuestionCard, AnswerGrid, IconButton, Button, Chip,
  confirmDialog, alertDialog, openModal, closeAllModals, toast, NewVersion, isOutdated, knowsQuestion, preloadPictures,
} from '/js/ui/index.js';
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { artIcon } from '/js/ui/glyphs.js';
import { planetEl, coinEl, lumiEl } from '/js/art/index.js';
import { createGuide, guideEl, currentGuide } from '/js/art/guias/index.js';
import { ladderIcon, lifelineIcon, LADDER_SFX, LADDER_LUMI, LADDER_ART_CSS } from '/js/art/escalera.js';
import { setLastResult } from '/js/core/launch.js';
import { soundsWanted } from '/js/core/sounds-wanted.js';
import { FORMATS_VERSION } from '/shared/formats.js';
import { VIEWS_VERSION } from '/shared/version.js';
import { explainTitle } from '/js/views/partida/textos.js';
import { loadMemo, saveMemo, clearMemo } from '/js/views/partida/memoria.js';
import { LadderPanel, LadderBar } from './escalera.js';
import { CrowdPanel } from './publico.js';
import { openLadderPause } from './pausa.js';
import {
  say, presentLine, rightLine, callText, crowdText, lifelineInfo, walkDialog, leaveDialog, fallText, takeHome, coinsText, optionName,
  isStation, isSummit, payable, carriedLine, standingLine, stationKeep,
} from './textos.js';

const FALLBACK_PACK = { id: 'galaxia', name: gameById('trivia').name, colors: ['#8B5CF6', '#4361EE', '#FFD166'], style: 'spots' };
const NUMBER_WORDS = ['Uno', 'Dos', 'Tres', 'Cuatro'];
const GONE = ['already_answered', 'not_current', 'no_question', 'no_game'];
const LADDER_NAME = SOLO_MODES.ladder.name;

export async function ladderGame(ctx, o) {
  await Promise.all([useCss('/css/views/escalera.css'), useCss(LADDER_ART_CSS)]);
  const { api, sfx, signal } = ctx;
  const root = o.root;
  const packs = o.packs ?? {};
  let from = o.from ?? '/jugar/ladder', body = o.body ?? null;

  /* ------------------------------------------------------------------ */
  /* Estado                                                              */
  /* ------------------------------------------------------------------ */
  let G = null;                 // estado público de la partida
  let Q = null;                 // pregunta en juego
  let phase = 'intro';          // intro | question | sending | feedback | ended
  let busy = false;             // hay una petición de respuesta / siguiente / plantarse en vuelo
  let llBusy = false;           // hay un comodín en vuelo
  let finalData = null;         // { game, summary, rewards, wallet } al terminar
  let leaving = false;          // ya se puede salir sin preguntar
  let guardOpen = false;
  let pause = null;
  let memo = null;              // recuerdo local: aciertos, última pregunta y la respuesta marcada sin confirmar
  let pinned = false;           // el bocadillo de Lumi tiene puesta su respuesta a la llamada (no se pisa con frases sueltas)
  let ui = null;
  let sheet = null;             // la escalera entera abierta desde la barra (móvil)
  let shown = false;
  let nowQ = null;              // n.º de la pregunta que está a la vista y sin corregir (null mientras se lee la corrección o al terminar)
  let endPay = null;            // al terminar: las monedas que de verdad se lleva (el premio del peldaño, si cabe en la hucha de hoy)
  let moves = 0;                // jugadas hechas en esta pantalla: una puesta al día pedida antes de la última ya no vale
  let leaveAsked = false;       // quiso salir durante el suspense: se le pregunta cuando se vea qué ha pasado

  /* ------------------------------------------------------------------ */
  /* Toques seguidos en el mismo sitio                                   */
  /* ------------------------------------------------------------------ */
  // Un niño impaciente sigue tocando donde estaba «¡Confirmo!» mientras la pantalla cambia debajo de su dedo: ahí sale después
  // «Siguiente pregunta» (o «Me planto»), luego una respuesta de la pregunta nueva y, al marcarla, otra vez «¡Confirmo!». Sin
  // esto confirmaba una respuesta que no había elegido. Dos reglas, solo para toques y clics (el teclado no pasa por aquí):
  //   · lo que acaba de aparecer no atiende toques durante un instante (`settle`); si solo se ha movido (la página baja sola para
  //     enseñar «¡Confirmo!»), no atiende los que se repiten en el mismo sitio: quien va a buscarlo donde está ahora, sí puede;
  //   · una racha de toques seguidos en el mismo sitio (tres o más) que empezó ANTES de ese cambio no vale: hay que levantar el
  //     dedo algo más de un segundo (`gap`; no menos: hay quien toca de dos en dos, con una pausa corta) o tocar en otro sitio.
  //     Cuentan también los toques sobre botones apagados: la racha no se corta en el suspense. Dos toques no son racha: con
  //     «menos movimiento» no hay espera, y confirmar y pasar a la siguiente pueden ir seguidos en el mismo punto. «Siguiente
  //     pregunta» acaba cediendo (`free`): a quien no deja de tocar le parecería que el botón está roto. Es lo único: en la
  //     pregunta nueva la misma racha sigue sin marcar ni confirmar nada.
  const TAPS = { settle: 350, gap: 1200, near: 30, run: 3, free: 2500 };
  const changedAt = { answers: 0, bottom: 0 };      // cuándo cambió por última vez lo que hay en cada zona
  let movedAt = 0;                                  // cuándo se movieron por última vez los botones de abajo (sin cambiar)
  let lastTap = { at: -1e9, x: 0, y: 0, since: -1e9, n: 0 };      // último toque, cuándo empezó su racha y cuántos lleva
  /** Lo de esas zonas acaba de aparecer. */
  function settle(...zones) { for (const z of zones) changedAt[z] = performance.now(); }
  /** Los botones de abajo se han movido (o terminan de moverse dentro de `inMs`: la página bajando o subiendo sola). */
  function moved(inMs = reducedMotion() ? 0 : 250) { movedAt = Math.max(movedAt, performance.now() + inMs); }
  function onTapDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = e.touches?.[0] ?? e;
    const now = performance.now();
    const again = now - lastTap.at < TAPS.gap && Math.hypot(p.clientX - lastTap.x, p.clientY - lastTap.y) < TAPS.near;
    if (again && now - lastTap.at < 40) return;                 // el mismo toque, que llega dos veces (pointerdown y touchstart)
    lastTap = { at: now, x: p.clientX, y: p.clientY, since: again ? lastTap.since : now, n: again ? lastTap.n + 1 : 1 };
  }
  function onTapClick(e) {
    if (e.detail === 0) return;                                  // Intro o Espacio sobre el botón: no es un toque
    const el = e.target instanceof Element ? e.target : null;
    const zone = el?.closest('.answer') ? 'answers' : el?.closest('.esc-aid, .esc-confirm, .esc-next, .esc-walk') ? 'bottom' : null;
    if (!zone || !root.contains(el)) return;
    const now = performance.now();
    const since = now - changedAt[zone];
    const shifted = zone === 'bottom' && lastTap.n > 1 && now - movedAt < TAPS.settle;
    const run = lastTap.n >= TAPS.run && lastTap.since <= Math.max(changedAt[zone], zone === 'bottom' ? movedAt : 0) && !(since > TAPS.free && el.closest('.esc-next'));
    if (since < TAPS.settle || shifted || run) { e.stopPropagation(); e.preventDefault(); }
  }
  ctx.on(window, 'pointerdown', onTapDown, true);
  ctx.on(window, 'touchstart', onTapDown, { capture: true, passive: true });
  ctx.on(root, 'click', onTapClick, true);

  const aborted = (e) => e?.name === 'AbortError' || signal.aborted;
  const pack = (id) => packs[id] ?? { ...FALLBACK_PACK, id: id ?? FALLBACK_PACK.id };
  /** game.ladder con lo que falte deducido (así la pantalla se pinta aunque llegue a medias). */
  function ladderOf(g) {
    const l = g?.ladder ?? {};
    const table = l.table ?? 1, step = l.step ?? g?.correct ?? 0;
    const safeStep = l.safeStep ?? ladderSafeStep(step);
    const question = l.question === undefined ? (g?.phase === 'finished' ? null : Math.min(LADDER.steps, step + 1)) : l.question;
    return {
      table, step, question, safeStep,
      coins: l.coins ?? ladderCoins(table, step),
      nextCoins: question === null ? null : l.nextCoins ?? ladderCoins(table, question),
      safeCoins: l.safeCoins ?? ladderCoins(table, safeStep),
      canWalk: l.canWalk ?? (step >= 1 && ['question', 'feedback'].includes(g?.phase)),
      lifelines: { half: true, crowd: true, lumi: true, ...(l.lifelines ?? {}) },
      carried: l.carried ?? [],                // comodines que ya venían gastados de una escalera dejada hoy sin subir ningún peldaño
      plan: l.plan ?? null, outcome: l.outcome ?? null,
      // con qué peldaño se cobra: al caer, la última estación; plantándose, saliendo o en la cima, el último superado
      finalStep: l.finalStep ?? (l.outcome === 'fell' ? safeStep : l.outcome ? step : null),
      coinsLeftToday: Number.isFinite(l.coinsLeftToday) ? l.coinsLeftToday : Infinity,
    };
  }
  let L = ladderOf(o.state.game);
  function adopt(game) { if (game) { G = game; L = ladderOf(game); } }

  /* ------------------------------------------------------------------ */
  /* Red: reintentos sin perder la partida                               */
  /* ------------------------------------------------------------------ */
  // Todas las jugadas dicen de qué partida son (`gameId`): si en otro dispositivo se ha empezado otra, el servidor contesta
  // 'not_current' en vez de aplicarla a la nueva (docs/ESCALERA.md §4.9), y esta pantalla se pone al día.
  const call = (method, path, payload) => (method === 'get'
    ? api.get(path, { signal, retries: 0, timeout: 9000, query: payload })
    : api.post(path, { ...payload, gameId: G?.id }, { signal, timeout: 9000 }));
  const getCurrent = () => call('get', '/games/current', { formats: FORMATS_VERSION, sounds: soundsWanted(), views: VIEWS_VERSION });
  const LEAVE = { views: VIEWS_VERSION };          // salir: el servidor solo deja a quien conoce el modo (salir es plantarse)
  const isTransient = (e) => !!e && (e.isNetwork || e.status >= 500 || e.status === 429);

  let netRetry = null;
  function showNet(mode) {
    if (!ui) return;
    ui.netText.textContent = mode === 'manual' ? 'Seguimos sin conexión. Tu partida está a salvo.' : 'Sin conexión. Reintentando…';
    ui.netBtn.hidden = mode !== 'manual';
    ui.net.hidden = false;
    for (const el of [ui.aids, ui.confirmBtn, ui.nextBtn, ui.walkBtn]) el.hidden = true;
    if (mode === 'manual') ui.netBtn.focus({ preventScroll: true });
  }
  function hideNet() {
    if (!ui || ui.net.hidden) return;
    ui.net.hidden = true;
    syncControls();
  }
  /** Ejecuta `fn` reintentando ante fallos de red o del servidor (3 veces sola; después, con el botón «Reintentar»). */
  async function send(fn) {
    let attempt = 0;
    for (;;) {
      try { const r = await fn(); hideNet(); return r; }
      catch (e) {
        if (aborted(e)) throw e;
        if (!isTransient(e)) { hideNet(); throw e; }
        attempt++;
        if (attempt <= 3) { showNet('auto'); await wait(attempt * 1100, signal); }
        else { showNet('manual'); await new Promise((r) => { netRetry = r; }); netRetry = null; showNet('auto'); }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Montaje                                                             */
  /* ------------------------------------------------------------------ */
  function setup(state) {
    adopt(state.game);
    for (const p of G.teacherPacks ?? []) packs[p.id] ??= { ...p, custom: true };
    memo = loadMemo(G.id) ?? { gameId: G.id, results: [], question: null, from, body, mark: null };
    if (ctx.query.desde) from = ctx.query.desde;
    else if (!body && memo.from) { from = memo.from; body = memo.body ?? null; }
    memo.from = from; memo.body = body;
    saveMemo(memo);
    ctx.setTitle(LADDER_NAME);
    root.setAttribute('aria-label', `Partida: ${LADDER_NAME}`);

    /* ---------- cabecera ---------- */
    const pauseBtn = IconButton({ icon: 'pausa', label: 'Pausa (Esc)', size: 'sm', round: true, onClick: () => openPauseMenu() });
    const progress = QuestionProgress({ total: LADDER.steps, index: progressIndex(), results: progressResults() });
    const purse = ScoreCounter({ value: L.coins, label: 'Llevas', icon: coinEl({ size: null }), class: 'esc-purse' });
    const title = h('p.partida-hwtitle.esc-title', h('span', ladderIcon({ size: null }), LADDER_NAME), h('strong', 'Sin reloj: piensa con calma'));
    const hud = GameHud({ left: [pauseBtn, progress], center: title, right: [purse], class: 'partida-hud--calm esc-hud' });

    /* ---------- la escalera: entera (pantallas anchas) y plegada en una barra (móvil y tableta de pie) ---------- */
    nowQ = ['ready', 'question'].includes(state.game.phase) ? L.question : null;
    const ladder = LadderPanel(viewL());
    const side = h('aside.esc-side', { aria: { label: 'La escalera y sus premios' } }, h('h2.esc-side__title', ladderIcon({ size: null }), h('span', LADDER_NAME)), ladder);
    const bar = LadderBar({ onOpen: openSheet });

    /* ---------- Lumi presenta ---------- */
    const lumi = createGuide({ size: 62, mood: 'idle', bubble: 'right' });
    ctx.onCleanup(() => lumi.destroy());
    const hostIcon = h('span.esc-host__icon', { aria: { hidden: 'true' } }, lifelineIcon('lumi', { size: null }));
    const hostText = h('span.esc-host__text');
    const hostSayEl = h('p.esc-host__say', { role: 'status', aria: { live: 'polite' } }, hostIcon, hostText);
    const hostArt = h('span.esc-host__lumi', { aria: { hidden: 'true' } }, lumi.el);
    const hostEl = h('div.esc-host', hostArt, hostSayEl);
    // a la «Llamada a Lumi» contesta Lumi, acompañe quien acompañe
    const callLumi = lumiEl({ size: null, mood: LADDER_LUMI.calling, animated: true });
    const showHost = (byLumi) => { const who = byLumi && currentGuide() !== 'lumi' ? callLumi : lumi.el; if (hostArt.firstChild !== who) hostArt.replaceChildren(who); };

    /* ---------- pregunta y respuestas (las de siempre) ---------- */
    const card = QuestionCard({ text: LADDER_NAME, chips: [], onSpeak: () => speak(true) });
    const crowd = CrowdPanel();
    const grid = AnswerGrid({ options: ['', '', '', ''], animateIn: false, mark: true, markSound: LADDER_SFX.mark, onMark: onMark });
    grid.lock();
    const answers = h('div.partida-answers', grid);

    /* ---------- comodines, confirmar, siguiente y plantarse ---------- */
    const aid = {};
    for (const id of LADDER.lifelines) {
      const info = lifelineInfo(id, true);
      aid[id] = h('button.powerup.esc-aid', { type: 'button', dataset: { id }, title: info.desc, aria: { label: info.label }, 'on:click': () => useLifeline(id) },
        h('span.powerup__icon', lifelineIcon(id, { size: null })), h('span.powerup__name', info.name));
    }
    const aids = h('div.pwbar.esc-aids', { role: 'toolbar', aria: { label: 'Comodines de la Escalera estelar' } },
      h('span.pwbar__label', { aria: { hidden: 'true' } }, 'Comodines'), Object.values(aid));
    const confirmBtn = Button({ label: '¡Confirmo!', icon: 'check', size: 'lg', variant: 'success', sound: false, class: 'esc-confirm', title: 'Confirmar la respuesta marcada (Intro)', onClick: () => confirm() });
    const nextBtn = Button({ label: 'Siguiente pregunta', iconRight: 'next', size: 'lg', shine: true, class: 'esc-next', onClick: () => advance() });
    const walkBtn = Button({ label: 'Me planto', icon: 'bandera', variant: 'secondary', size: 'md', class: 'esc-walk', onClick: () => askWalk() });
    nextBtn.hidden = true; walkBtn.hidden = true;
    const netText = h('span');
    const netBtn = Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', onClick: () => netRetry?.() });
    const net = h('div.partida-net', { role: 'status', aria: { live: 'polite' } }, artIcon('sin-conexion'), netText, netBtn);
    net.hidden = true;

    // la barra y Lumi van juntas en una pieza: así, con imagen en la pregunta (tarjeta y respuestas en dos columnas), cada cosa tiene su fila
    const top = h('div.esc-top', bar, hostEl);
    const layout = GameLayout({ hud, main: [top, card, crowd, answers], bottom: [aids, confirmBtn, nextBtn, walkBtn, net], class: ['partida-play', 'partida-play--ladder', 'esc'], fit: false });      // se recoge a su manera: data-fit, más abajo
    layout.classList.remove('view--full');
    layout.querySelector('.gplay__stage').append(side);
    root.replaceChildren(layout);

    ui = { layout, hud, pauseBtn, progress, purse, ladder, side, bar, lumi, callLumi, showHost, hostEl, hostSayEl, hostText, card, crowd, grid, answers, aid, aids, confirmBtn, nextBtn, walkBtn, net, netText, netBtn };
    bar.update(viewL());
    syncControls();

    ctx.music.play('juego', { fade: 1.2 });
    ctx.fx.starfield.setIntensity(.55);
    ctx.onCleanup(() => { ctx.fx.starfield.setIntensity(1); hushAll(); sheet?.close(); });

    startFrom(state);
  }

  /** N.º de la pregunta que enseña la pantalla: la que está en juego; al corregir, la recién contestada; al caer, la fallada. */
  const shownNumber = () => nowQ ?? (L.outcome === 'fell' ? L.step + 1 : Math.max(1, L.step));
  const progressIndex = () => Math.max(0, Math.min(LADDER.steps - 1, shownNumber() - 1));
  const progressResults = () => [...Array(L.step).fill(true), ...(L.outcome === 'fell' ? [false] : [])];
  /**
   * game.ladder tal como se pinta: `question` es la que hay A LA VISTA sin corregir (el servidor, tras un acierto, ya manda la
   * siguiente: hasta que no sale, ni la cabecera ni la escalera la dan por empezada), y al terminar, lo que de verdad se lleva.
   */
  const viewL = () => ({ ...L, question: nowQ, nextCoins: nowQ === null ? null : ladderCoins(L.table, nowQ), finalCoins: endPay });

  /* ---------- lo que dice Lumi ---------- */
  /** Frase suelta de Lumi. Si en el bocadillo está su respuesta a la llamada, no se pisa (salvo con `force`). */
  function hostSay(text, { force = false, call = false, byLumi = call, mood = null, moodMs = 2200 } = {}) {
    if (!ui || (pinned && !force && !call)) return;
    pinned = call;
    ui.hostSayEl.classList.toggle('is-call', call);
    ui.hostText.textContent = text ?? '';
    ui.hostEl.classList.toggle('is-quiet', !text);
    ui.showHost(byLumi);
    if (mood) { ui.lumi.setMood(mood, moodMs); if (byLumi) ui.callLumi.setAttribute('data-mood', mood); }
    if (text && !reducedMotion()) animate(ui.hostSayEl, [{ opacity: .3, transform: 'translateX(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'out', fill: 'none' });
    fitSoon();                                           // una frase más larga puede ocupar otra línea
  }

  /* ---------- todo lo que depende de game.ladder ---------- */
  function syncLadder({ move = true } = {}) {
    if (!ui) return;
    const V = viewL();
    if (move) ui.ladder.update(V); else ui.ladder.set(V);
    if (sheet?.ladder) { if (move) sheet.ladder.update(V); else sheet.ladder.set(V); }
    ui.bar.update(V);
    ui.progress.reset({ total: LADDER.steps, index: progressIndex(), results: progressResults() });
  }
  function syncControls() {
    if (!ui) return;
    const inQuestion = phase === 'question';
    const free = inQuestion && !busy && !llBusy;
    const netUp = !ui.net.hidden;
    ui.aids.hidden = netUp || !(inQuestion || phase === 'sending' || phase === 'intro');
    for (const id of LADDER.lifelines) {
      const left = !!L.lifelines[id];
      const b = ui.aid[id];
      const info = lifelineInfo(id, left);
      b.disabled = !left || !free;
      b.classList.toggle('is-spent', !left);
      b.setAttribute('aria-label', info.label);
      b.title = left ? info.desc : 'Ya lo has gastado en esta partida.';
      b.querySelector('.powerup__icon').replaceChildren(lifelineIcon(id, { size: null, used: !left }));
    }
    ui.confirmBtn.hidden = netUp || !(inQuestion || phase === 'sending' || phase === 'intro');
    ui.confirmBtn.setDisabled(!(free && ui.grid.marked !== null));
    ui.confirmBtn.classList.toggle('is-ready', free && ui.grid.marked !== null);
    ui.nextBtn.hidden = netUp || !(phase === 'feedback' || (phase === 'ended' && !!finalData));
    ui.walkBtn.hidden = netUp || !L.canWalk || !(inQuestion || phase === 'feedback');
    ui.walkBtn.setDisabled(busy || llBusy);
    ui.walkBtn.title = L.canWalk ? takeHome(L.coins, L.coinsLeftToday) : '';
    root.classList.toggle('is-next', phase === 'feedback' || phase === 'ended');
  }

  /**
   * Que la pregunta quepa en la ventana, con «¡Confirmo!» a la vista. Si no cabe (enunciado largo, imagen, el público, la llamada,
   * texto grande, una ventana baja…), la pantalla se recoge por pasos (`data-fit` 1-3, en escalera.css): primero ceden los
   * adornos, luego el público pasa a dos filas y todo se aprieta. Se mide de verdad, así vale para cualquier tamaño.
   */
  const FIT_STEPS = 3;
  /** `reset`: pregunta nueva o ventana de otro tamaño, se empieza de cero. Si no, solo se recoge más (nada da saltos atrás a media pregunta). */
  function fit({ reset = false } = {}) {
    // Mientras la pantalla entra, su animación la hace medir unos píxeles de más: se mide cuando ha terminado (onShow). Si no,
    // al recargar con la pregunta a la vista se quedaba recogida del todo, sin hacer falta, hasta la pregunta siguiente.
    if (!ui || !shown) return;
    const el = ui.layout;
    if (reset) delete el.dataset.fit;
    const doc = document.documentElement;
    for (let step = Number(el.dataset.fit ?? 0) + 1; step <= FIT_STEPS && doc.scrollHeight > window.innerHeight + 1; step++) el.dataset.fit = String(step);
    ui.ladder.place(); sheet?.ladder?.place();
  }
  let fitQueued = false, fitReset = false;
  function fitSoon(reset = false) {
    fitReset ||= reset === true;
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => { const r = fitReset; fitQueued = false; fitReset = false; if (phase === 'question' || phase === 'intro') fit({ reset: r }); });
  }

  /** Chips de la tarjeta: lo que vale la pregunta que se está jugando. */
  function cardData(q) {
    const p = pack(q.packId);
    const n = q.number ?? L.question ?? 1;
    const prize = ladderCoins(L.table, n);
    return {
      text: q.q, image: q.image, category: p.name, categoryIcon: planetEl(p, { size: 30, animated: false }), difficulty: q.d,
      chips: [Chip({ icon: coinEl({ size: null }), label: `Peldaño ${n}: ${coinsText(prize)}`, variant: 'accent', class: 'esc-chip' })],
    };
  }

  /* ------------------------------------------------------------------ */
  /* Arranque según la fase del servidor                                 */
  /* ------------------------------------------------------------------ */
  async function startFrom(state) {
    try {
      const gphase = state.game.phase;
      if (gphase === 'ready') {
        phase = 'intro';
        ui.card.setQuestion({ text: `${LADDER.steps} peldaños hasta la cima`, chips: [] }, { animate: false });
        hostSay(say('welcome'), { mood: LADDER_LUMI.intro });
        if (!shown) await o.whenShown;
        if (signal.aborted) return;
        await wait(reducedMotion() ? 0 : 1300, signal);
        if (phase !== 'intro') return;               // se salió durante la presentación
        busy = true;
        const res = await send(() => call('post', '/games/current/next'));
        busy = false;
        if (res.finished) { adopt(res.game); endGame(res); return goResults(); }
        await showQuestion(res, { first: true });
      } else if (gphase === 'question') {
        await showQuestion(state, { first: true, resumed: state.receivedAt == null });
      } else if (gphase === 'feedback') {
        showFeedbackStatic(state);
      } else {
        await resync();
      }
    } catch (e) {
      if (aborted(e)) return;
      await recover(e);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Pregunta                                                            */
  /* ------------------------------------------------------------------ */
  /** `same`: la misma pregunta otra vez (se volvió a pedir el estado); se conserva lo marcado. */
  async function showQuestion(res, { first = false, same = false, resumed = false } = {}) {
    adopt(res.game);
    Q = res.question;
    if (!Q) return resync();
    if (!knowsQuestion(Q)) return showNewVersion();
    const q = Q;
    preloadPictures([Q.image, ...(Q.optionImages ?? [])].map((im) => im?.src));
    memo.question = Q;
    if (memo.mark && (memo.mark.seq !== Q.seq || memo.mark.id !== Q.id)) memo.mark = null;
    memo.results = progressResults(); saveMemo(memo);
    nowQ = Q.number ?? L.question ?? L.step + 1;
    if (window.scrollY > 4 && !same) window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    root.classList.remove('is-suspense', 'is-fallen', 'is-top');
    ui.layout.setMedia(Q);
    ui.answers.hidden = false;
    // Primero la tarjeta: las respuestas nuevas no salen (ni se pueden tocar) hasta que enseña SU pregunta. Con el fundido
    // tarda un instante, y bastante más en una tableta lenta; mientras, sigue todo bloqueado como al pedirla.
    const painted = ui.card.setQuestion(cardData(Q), { animate: !first && !same });
    if (!first && !same) {
      busy = true;
      try { await painted; } catch { /* la animación se canceló: la tarjeta ya está pintada */ }
      if (signal.aborted || Q !== q || !ui) return;
    }
    phase = 'question'; busy = false; llBusy = false;
    // Respuestas y botones nuevos bajo el dedo: un instante sin atender toques. (Las respuestas, solo aquí, que aún no hay
    // ninguna marcada: con una marcada, un toque sin atender dejaría puesta la de antes sin que el niño lo notara.)
    if (!same) settle('answers', 'bottom');
    ui.grid.setOptions(Q.options ?? [], { animate: !same, images: Q.optionImages });
    for (const i of Q.eliminated ?? []) ui.grid.buttons[i]?.setState('eliminated');
    if (memo.mark && !(Q.eliminated ?? []).includes(memo.mark.i)) ui.grid.mark(memo.mark.i);
    pinned = false;
    syncLadder();
    paintShown(Q.lifelines ?? []);
    let line = null;
    // comodines que ya venían gastados (los gastó hoy en una escalera que dejó sin subir ningún peldaño, §4.9): Lumi lo explica
    const carried = nowQ === 1 ? (L.carried ?? []) : [];
    if (!pinned && !same) {
      line = carried.length ? carriedLine(carried)
        : presentLine(nowQ, { resumed: resumed && ((L.step ?? 0) > 0 || (Q.lifelines ?? []).length > 0) });
      hostSay(line, { mood: LADDER_LUMI.ask, moodMs: 0 });      // moodMs 0: vuelve a ser su gesto de base (el del suspense era «pensando»)
    }
    syncControls();
    fit({ reset: !same });
    // quien juega con el teclado venía de «Siguiente pregunta», que ya no está: el foco pasa al enunciado (el siguiente Tab, las
    // respuestas). No a una respuesta: Intro sobre ella la marcaría, y con otro Intro quedaría confirmada sin haberla leído.
    if (!same && !first && [null, document.body, ui.nextBtn].includes(document.activeElement)) ui.card.textEl?.focus?.({ preventScroll: true });
    // Lumi también se oye cuando avisa de algo: el comienzo, una estación o la cima a un acierto
    if (!same) speak(false, line && (nowQ === 1 || isStation(nowQ) || isSummit(nowQ)) ? line : null);
  }

  /** Repinta lo que los comodines ya enseñaron en esta pregunta (recarga, o vuelta de otra pestaña). Sin animaciones ni sonidos. */
  function paintShown(list) {
    ui.crowd.clear();
    unhint();
    for (const e of list) {
      if (e.id === 'crowd') ui.crowd.show(e.votes ?? [], { eliminated: Q.eliminated ?? [] });
      else if (e.id === 'lumi') showCall(e, { animate: false });
    }
    root.classList.toggle('has-crowd', !ui.crowd.hidden);
  }
  /** La respuesta de Lumi a la llamada, fija en su bocadillo hasta que se confirme. */
  function showCall(effect, { animate: anim = true } = {}) {
    const text = callText(effect);
    hostSay(text, { call: true, mood: LADDER_LUMI[effect.kind] ?? LADDER_LUMI.discard, moodMs: anim ? 2600 : 0 });
    const hinted = effect.kind === 'sure' && Number.isInteger(effect.option) ? ui.grid.buttons[effect.option] : null;
    if (hinted && !hinted.classList.contains('esc-hinted')) {
      hinted.classList.add('esc-hinted');
      // la etiqueta «Lumi dice que es esta» es un adorno del CSS: quien usa lector de pantalla la oye en el nombre del botón
      hinted.setAttribute('aria-label', `${hinted.getAttribute('aria-label') ?? ''}${HINTED}`);
    }
    return text;
  }
  const HINTED = '. Lumi dice que es esta';
  function unhint() {
    for (const b of ui.grid.buttons) {
      if (!b.classList.contains('esc-hinted')) continue;
      b.classList.remove('esc-hinted');
      const name = b.getAttribute('aria-label') ?? '';
      if (name.endsWith(HINTED)) b.setAttribute('aria-label', name.slice(0, -HINTED.length));
    }
  }

  function hushAll() { try { ctx.tts.cancel(); } catch { /* sin voz */ } }
  /** Dice algo en voz alta si la lectura está encendida (o con `force`). Un fallo de la voz nunca para la partida. */
  function tell(text, opts) {
    try { if (opts?.force || ctx.tts.enabled) ctx.tts.speak(text, opts); } catch (e) { console.warn('[escalera] voz', e); }
  }
  /** Lee la pregunta y las respuestas que siguen en pie, cada una con su número (el de su tecla y su botón). `lead`: lo que dice Lumi antes. */
  function speak(force, lead = null) {
    if (!Q || !(force || ctx.tts.enabled)) return;
    const opts = force ? { force: true } : undefined;
    const head = [lead, Q.q].filter(Boolean);
    if (Q.optionImages) { tell([...head, 'Mira las imágenes.'].join(' ... '), opts); return; }
    const out = (Q.eliminated ?? []);
    const parts = [...head, ...(Q.options ?? []).map((t, i) => (out.includes(i) ? null : `${NUMBER_WORDS[i] ?? i + 1}: ${String(t ?? '').replace(/[.!?…]+$/, '')}.`)).filter(Boolean)];
    tell(parts.join(' ... '), opts);
  }

  /** Se ha marcado, cambiado o quitado una respuesta (aún no compromete a nada). */
  function onMark(i) {
    if (!Q) return;
    const before = memo.mark?.i ?? null;
    const focused = document.activeElement;
    memo.mark = i === null ? null : { seq: Q.seq, id: Q.id, i };
    saveMemo(memo);
    syncControls();
    // Marcada con su tecla: el foco va a «¡Confirmo!», así Intro confirma ESA y no pulsa otro botón. También si el foco estaba en
    // OTRA respuesta (se tocó o se llegó a ella con Tab, o lo dejó ahí un comodín): Intro la «pulsaba», la marca saltaba a ella y
    // un segundo Intro la confirmaba. Si el foco ya está en la que se marca (se ha tocado o pulsado ella), no se mueve.
    if (i !== null && focused !== ui.grid.buttons[i]) ui.confirmBtn.focus({ preventScroll: true });
    // Quitada (con su tecla): «¡Confirmo!» se apaga y el foco, si estaba en él, se perdía; vuelve a la respuesta que se ha quitado
    else if (i === null && (focused === ui.confirmBtn || [null, document.body].includes(document.activeElement))) {
      const out = Q.eliminated ?? [];                          // si la ha tachado un comodín, a la primera que siga en pie
      const standing = (k) => !!ui.grid.buttons[k] && !ui.grid.buttons[k].disabled && !out.includes(k);
      (standing(before) ? ui.grid.buttons[before] : ui.grid.buttons.find((x, k) => standing(k)))?.focus({ preventScroll: true });
    }
    hostSay(say(i === null ? 'unmarked' : 'marked'), { mood: i === null ? LADDER_LUMI.ask : LADDER_LUMI.marked, moodMs: 1600 });
    if (i !== null) {
      revealConfirm();
      tellMarked();
    }
  }
  /**
   * Quien aún no lee oye la pregunta y las respuestas, toca una… y tiene que saber que falta un paso. La primera vez de cada
   * partida se dice entero, detrás de lo que se esté leyendo (sin cortarlo); después, corto y solo si la voz está callada.
   */
  function tellMarked() {
    let on = false, talking = false;
    try { on = !!ctx.tts.enabled; talking = !!ctx.tts.speaking; } catch { /* sin voz */ }
    if (!on) return;
    if (!memo.toldMark) { memo.toldMark = true; saveMemo(memo); tell('Marcada. Puedes cambiarla. Para contestar, pulsa el botón Confirmo.', { interrupt: false }); }
    else if (!talking) tell('Marcada. Pulsa Confirmo.', { interrupt: false });
  }
  /** Falta un paso: si «¡Confirmo!» no cabe en la ventana (móviles pequeños), la página baja lo justo para que se vea entero. */
  function revealConfirm() {
    requestAnimationFrame(() => {
      if (!ui || ui.confirmBtn.hidden || phase !== 'question') return;
      const over = ui.confirmBtn.getBoundingClientRect().bottom + 10 - window.innerHeight;
      if (over <= 0) return;
      // la página baja y deja «¡Confirmo!» (y lo de su fila) donde estaba el dedo: no atiende toques hasta que termina de moverse.
      // Las respuestas sí: con una ya marcada, un toque que no se atendiera dejaría marcada la de antes sin que el niño lo notara.
      moved();
      window.scrollBy({ top: over, behavior: reducedMotion() ? 'auto' : 'smooth' });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Confirmar: suspense y corrección                                    */
  /* ------------------------------------------------------------------ */
  async function confirm() {
    if (phase !== 'question' || busy || llBusy || !Q || ui.grid.marked === null) return;
    const q = Q;
    const answer = ui.grid.commit();
    if (answer === null) return;
    leaveAsked = false;
    busy = true; phase = 'sending'; moves++;
    const tappedAt = performance.now();
    const calm = reducedMotion();
    hushAll();
    ui.card.closeZoom();
    ui.grid.lock();
    sfx.play(LADDER_SFX.confirm);
    root.classList.add('is-suspense');
    hostSay(say('suspense'), { force: true, mood: LADDER_LUMI.suspense, moodMs: 0 });
    syncControls();
    const tier = ladderTier(q.number ?? L.question ?? 1);
    const hold = calm ? 0 : (LADDER.suspenseMs[tier] ?? LADDER.suspenseMs[0]);
    if (hold) sfx.play(LADDER_SFX.suspense);
    try {
      // la espera se cuenta desde el toque: si la red tarda, no se suma
      const [res] = await Promise.all([
        send(() => call('post', '/games/current/answer', { seq: q.seq, answer })),
        hold ? wait(hold, signal) : null,
      ]);
      const left = hold - (performance.now() - tappedAt);
      if (left > 30) await wait(left, signal);
      busy = false;
      await applyAnswer(res, q, answer);
    } catch (e) {
      if (aborted(e)) return;
      root.classList.remove('is-suspense');
      leaveAsked = false;
      await recover(e, { q, chosen: answer });
    }
  }

  /** Pinta la corrección que devuelve el servidor. */
  async function applyAnswer(res, q, chosen) {
    const before = L;
    const r = res.result;
    if (!r) return resync();
    adopt(res.game);
    nowQ = null;                                          // corregida: ya no es «la de ahora» (y la siguiente aún no ha salido)
    // Lo que cabía hoy en la hucha ANTES de esta jugada: si la partida termina aquí, el servidor ya ha cobrado el premio y su
    // `coinsLeftToday` nuevo lo lleva descontado (con él, «te llevas 20» saldría como «tu hucha ya está llena»).
    const room = res.finished ? before.coinsLeftToday : L.coinsLeftToday;
    if (res.finished) endPay = payable(ladderCoins(L.table, L.finalStep ?? 0), room);
    root.classList.remove('is-suspense');
    memo.mark = null;
    const given = r.answer ?? chosen;
    ui.grid.reveal({ correct: r.correctAnswer, chosen: given, texts: r.texts });
    unhint();
    pinned = false;
    const calm = reducedMotion();
    if (res.finished) endGame(res);                       // el final ya está a salvo antes de enseñar nada más
    else { memo.results = progressResults(); saveMemo(memo); }

    if (r.correct) {
      const step = L.step || before.step + 1;
      const top = isSummit(step) || L.outcome === 'top';
      const station = isStation(step);
      sfx.play(top ? LADDER_SFX.summit : station ? LADDER_SFX.station : LADDER_SFX.right);
      showVerdict(true, { text: top ? '¡La cima!' : station ? '¡Estación espacial!' : undefined, bonus: `Peldaño ${step}: ${coinsText(ladderCoins(L.table, step))}`, at: ui.card, duration: top ? 1700 : 1250 });
      // moodMs 0: se queda contenta hasta la pregunta siguiente (si no, volvería al gesto de «pensando» del suspense)
      hostSay(rightLine(step), { force: true, mood: top ? LADDER_LUMI.summit : station ? LADDER_LUMI.station : LADDER_LUMI.right, moodMs: 0 });
      ui.progress.mark(step - 1, true);
      syncLadder({ move: false });
      ui.purse.set(L.coins || ladderCoins(L.table, step));
      await Promise.all([ui.ladder.climbTo(step), sheet?.ladder?.climbTo(step)]);
      if (signal.aborted) return;
      syncLadder();
      if ((top || station) && !calm) { ctx.particles.starBurst(ui.purse.target, { count: top ? 22 : 12 }); }
      if (top) {
        root.classList.add('is-top');
        if (!calm) { ctx.particles.confetti({ count: 140 }); ctx.particles.fireworks?.({ bursts: 3 }); }
      }
    } else {
      const safe = L.finalStep ?? L.safeStep ?? ladderSafeStep(before.step);
      sfx.play(LADDER_SFX.fall);
      showVerdict(false, { text: '¡Casi!', at: ui.card, duration: 1150 });
      root.classList.add('is-fallen');
      ui.progress.mark(Math.min(LADDER.steps - 1, before.step), false);
      // «has llegado muy alto» solo si de verdad ha pasado una estación; con uno a cuatro peldaños (y cero monedas) sonaba hueco
      hostSay(`${say(before.step >= LADDER.safeSteps[0] ? 'fall' : before.step > 0 ? 'fallLow' : 'fallFirst')} ${fallText({ ...L, safeStep: safe, safeCoins: ladderCoins(L.table, safe), coinsLeftToday: room }, before.step)}`, { force: true, mood: LADDER_LUMI.fall, moodMs: 0 });
      syncLadder({ move: false });
      await Promise.all([ui.ladder.fallTo(safe), sheet?.ladder?.fallTo(safe)]);
      if (signal.aborted) return;
      ui.purse.set(payable(ladderCoins(L.table, safe), room), { animate: !calm });
    }

    await wait(calm ? 0 : 350, signal);
    phase = res.finished ? 'ended' : 'feedback';
    root.classList.remove('has-crowd'); ui.crowd.clear();
    ui.card.showExplanation(r.explanation, { correct: r.correct, title: explainTitle(r, q), report: ReportButton({ ctx, questionId: q.id, packId: q.packId, rev: r.reportRev }) });
    showNext(res.finished);                               // el botón, antes que la voz: pase lo que pase se puede seguir
    tell([ui.hostText.textContent, r.explanation].filter(Boolean).join(' ... '));
    // quiso salir durante el suspense: ahora que se ve lo que ha pasado, se le pregunta con los datos de verdad
    if (leaveAsked) { leaveAsked = false; if (!res.finished) askLeave(); }
  }

  function showNext(finished) {
    ui.nextBtn.setLabel(finished ? 'Ver resultados' : 'Siguiente pregunta');
    settle('bottom');                                       // sale donde estaba «¡Confirmo!»: los toques repetidos de antes no lo pulsan
    syncControls();
    if (!reducedMotion()) fx.popIn(ui.nextBtn, { duration: 380 });
    ui.nextBtn.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      const bottom = ui?.nextBtn.parentElement;
      if (!bottom || ui.nextBtn.hidden) return;
      root.classList.toggle('is-long', document.documentElement.scrollHeight > window.innerHeight + 8);
      const smooth = reducedMotion() ? 'auto' : 'smooth';
      if (getComputedStyle(bottom).position === 'sticky') {
        // Pantallas bajas (la barra de abajo va pegada): al fallar, que la respuesta buena se vea entera por encima de la barra.
        // Si no, el niño veía su ✗ y «¡Casi! Mira:», pero no cuál era.
        const good = ui.grid.buttons.find((b) => b.state === 'correct');
        if (!good || L.outcome !== 'fell') return;
        const r = good.getBoundingClientRect(), top = Math.max(0, ui.hud?.getBoundingClientRect().bottom ?? 0), floor = bottom.getBoundingClientRect().top - 10;
        const move = r.bottom > floor ? r.bottom - floor : r.top < top + 6 ? r.top - top - 6 : 0;
        if (move) { moved(); window.scrollBy({ top: move, behavior: smooth }); }
        return;
      }
      const over = ui.nextBtn.getBoundingClientRect().bottom + 12 - window.innerHeight;
      if (over > 0) { moved(); window.scrollBy({ top: over, behavior: smooth }); }
    });
  }

  /** Reanudación tras un acierto ya corregido: se repinta sin repetir el suspense. */
  function showFeedbackStatic(res) {
    adopt(res.game);
    phase = 'feedback'; busy = false; Q = null;
    const r = res.result;
    const q = memo.question && r && memo.question.id === r.questionId ? memo.question
      : res.lastQuestion && r && res.lastQuestion.id === r.questionId ? res.lastQuestion : null;
    syncLadder();
    ui.purse.set(L.coins, { animate: false });
    ui.crowd.clear(); root.classList.remove('has-crowd', 'is-suspense');
    pinned = false;
    if (q && r) {
      ui.layout.setMedia(q);
      ui.card.setQuestion(cardData(q), { animate: false });
      ui.grid.setOptions(q.options ?? [], { animate: false, images: q.optionImages });
      for (const i of q.eliminated ?? []) ui.grid.buttons[i]?.setState('eliminated');
      ui.grid.reveal({ correct: r.correctAnswer, chosen: r.answer, texts: r.texts });
      ui.card.showExplanation(r.explanation, { correct: r.correct, title: explainTitle(r, q), report: ReportButton({ ctx, questionId: q.id, packId: q.packId, rev: r.reportRev }) });
    } else {
      ui.layout.setMedia(null);
      ui.card.setQuestion({ text: '¡Seguimos donde lo dejaste!', chips: [] }, { animate: false });
      ui.answers.hidden = true; ui.grid.lock();
      if (r?.explanation) ui.card.showExplanation(r.explanation, { correct: r.correct, title: r.correct ? 'La última la acertaste' : 'Sobre la última pregunta', report: ReportButton({ ctx, questionId: r.questionId, rev: r.reportRev }) });
    }
    // en una estación (o tras recargar durante el suspense al llegar a ella) se dice lo que importa: ese premio ya es suyo
    hostSay(`¡Seguimos donde lo dejaste! Vas por el peldaño ${L.step}.${isStation(L.step) ? ` ${stationKeep(L)}` : ''}`, { force: true, mood: 'happy' });
    showNext(false);
  }

  /* ------------------------------------------------------------------ */
  /* Comodines                                                           */
  /* ------------------------------------------------------------------ */
  async function useLifeline(id) {
    if (phase !== 'question' || busy || llBusy || !Q) return;
    if (!L.lifelines[id]) { toast(say('lifelineGone'), { type: 'info', id: 'comodin', sound: false }); return; }
    llBusy = true; moves++;
    const q = Q;
    const hadFocus = document.activeElement === ui.aid[id];
    ui.grid.lock(); syncControls();
    let res;
    try {
      res = await call('post', '/games/current/lifeline', { lifeline: id, seq: q.seq });
    } catch (e) {
      if (aborted(e)) { llBusy = false; return; }
      if (isOutdated(e)) { llBusy = false; return showNewVersion(); }
      // La respuesta se ha perdido por el camino: puede que el servidor SÍ lo haya gastado. Se le pregunta antes de decir nada.
      if (isTransient(e)) {
        res = await lifelineAfterCut(id, q);
        if (!res) return;
      } else {
        llBusy = false;
        const reason = e.details?.reason;
        if (!GONE.includes(reason)) toast(api.messageOf(e), { type: 'warn', id: 'comodin' });
        if (GONE.includes(reason) || reason === 'lifeline_used' || reason === 'not_allowed' || e.status === 404) return resync();
        if (phase === 'question' && Q === q) ui.grid.unlock();
        syncControls();
        return;
      }
    }
    if (phase !== 'question' || signal.aborted) { llBusy = false; return; }
    adopt(res.game);
    Q = res.question ?? Q; memo.question = Q; saveMemo(memo);
    const effect = res.effect ?? (Q.lifelines ?? []).filter((x) => x.id === id).at(-1) ?? { id };
    const b = ui.aid[id];
    sfx.play(LADDER_SFX.lifeline);
    if (!reducedMotion()) { b.classList.remove('is-used'); void b.offsetWidth; b.classList.add('is-used'); ctx.particles.sparks(b, { count: 14 }); }
    ui.bar.update(viewL());
    try {
      if (id === 'half') {
        const gone = effect.removed ?? (Q.eliminated ?? []);
        sfx.play(LADDER_SFX.half);
        ui.grid.unlock();
        ui.grid.eliminate(gone);
        // cuáles quedan, también escrito: el bocadillo es lo que oye un lector de pantalla (la voz del juego puede estar apagada)
        const standing = standingLine([0, 1, 2, 3].filter((i) => !(Q.eliminated ?? []).includes(i)));
        hostSay(`${say(gone.length === 1 ? 'halfOne' : 'half')} ${standing}`, { mood: 'surprised', moodMs: 1600 });
        tell(standing);
      } else if (id === 'crowd') {
        root.classList.add('has-crowd');
        hostSay(say('crowd'), { mood: 'point', moodMs: 2400 });
        const shownCrowd = ui.crowd.show(effect.votes ?? [], { eliminated: Q.eliminated ?? [], animate: true, sfx, signal });
        fit();                                             // el panel ya ocupa su sitio: si no cabe, se recoge antes de animarse
        await shownCrowd;
        tell(`Así han votado los habitantes de la galaxia. ${crowdText(effect.votes ?? [], Q.eliminated ?? [])}`);
        ui.grid.unlock();
      } else {
        if (!reducedMotion()) {
          hostSay(say('calling'), { force: true, byLumi: true, mood: LADDER_LUMI.calling, moodMs: 0 });
          ui.hostSayEl.classList.add('is-ringing');
          await wait(1100, signal);
          ui.hostSayEl.classList.remove('is-ringing');
        }
        sfx.play(LADDER_SFX.lumi);
        const text = showCall(effect);
        fit();
        ui.grid.unlock();
        if (effect.kind === 'discard' && Number.isInteger(effect.option)) ui.grid.eliminate([effect.option]);
        tell(text);
        revealCall();
      }
    } catch (e) { if (aborted(e)) return; }
    llBusy = false;
    moved(0);                                               // el público o la llamada han podido mover los botones de abajo
    // lo que se tacha puede llevarse por delante la marcada: grid ya la ha quitado y avisado (onMark)
    syncControls();
    // el botón del comodín se ha apagado: quien juega con el teclado sigue en las respuestas, no al principio de la página
    if (hadFocus && [null, document.body, b].includes(document.activeElement)) focusAnswers();
  }
  /** Lleva el foco a donde se sigue jugando: a «¡Confirmo!» si hay una marcada; si no, a la primera respuesta en pie. */
  function focusAnswers() {
    // las recién tachadas aún no están apagadas (se tachan una a una, con su animación): se saltan por su posición
    const out = Q?.eliminated ?? [];
    const target = ui.grid.marked !== null ? ui.confirmBtn : ui.grid.buttons.find((x, i) => !x.disabled && !out.includes(i));
    target?.focus({ preventScroll: true });
  }
  /** Lo que contesta Lumi sale en su bocadillo, arriba: donde ha habido que bajar para tocar el comodín, la página sube a enseñarlo. */
  function revealCall() {
    requestAnimationFrame(() => {
      if (!ui || phase !== 'question') return;
      const r = ui.hostSayEl.getBoundingClientRect(), top = Math.max(0, ui.hud?.getBoundingClientRect().bottom ?? 0);
      if (r.height && r.top < top + 4) { moved(); window.scrollBy({ top: r.top - top - 8, behavior: reducedMotion() ? 'auto' : 'smooth' }); }
    });
  }
  /**
   * Se cortó la conexión al gastar un comodín. Se pide el estado (con los reintentos y el aviso de siempre): si el servidor lo
   * gastó, devuelve la jugada como habría llegado, para enseñarla; si no, lo deja como estaba y dice que se pruebe otra vez.
   */
  async function lifelineAfterCut(id, q) {
    let cur;
    try { cur = await send(getCurrent); }
    catch (e) { llBusy = false; if (!aborted(e) && isOutdated(e)) showNewVersion(); return null; }
    const mine = cur.game?.id === G.id && cur.game.phase === 'question' && cur.question?.seq === q.seq && phase === 'question' && Q === q;
    const effect = mine ? (cur.question.lifelines ?? []).filter((x) => x.id === id).at(-1) : null;
    if (effect && L.lifelines[id]) return { ...cur, effect };
    llBusy = false;
    if (!mine) { await applyCurrent(cur); return null; }
    toast.error('No hemos podido usar el comodín. ¡Prueba otra vez!', { id: 'comodin' });
    ui.grid.unlock(); syncControls();
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Siguiente pregunta                                                  */
  /* ------------------------------------------------------------------ */
  async function advance() {
    if (busy) return;
    if (phase === 'ended' && finalData) return goResults();
    if (phase !== 'feedback') return;
    busy = true; moves++; syncControls();
    hushAll();
    try {
      const res = await send(() => call('post', '/games/current/next'));
      if (res.finished) { busy = false; adopt(res.game); endGame(res); return goResults(); }
      await showQuestion(res);
    } catch (e) {
      if (aborted(e)) return;
      await recover(e);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Cuando algo no cuadra: se mira qué dice el servidor                 */
  /* ------------------------------------------------------------------ */
  async function recover(e, pending) {
    busy = false; llBusy = false;
    if (isOutdated(e)) return showNewVersion();
    const reason = e?.details?.reason;
    if (e?.status === 400 && e?.details?.field === 'answer') toast(api.messageOf(e), { type: 'warn', id: 'partida' });
    else if (e && !GONE.includes(reason) && e.status !== 404) console.warn('[escalera]', e);
    return resync(pending);
  }

  async function resync(pending) {
    let res;
    try { res = await send(getCurrent); }
    catch (e) { if (!aborted(e) && isOutdated(e)) showNewVersion(); return; }
    return applyCurrent(res, pending);
  }
  /** Pone la pantalla como dice el servidor (`res` = lo que contesta GET /games/current). */
  async function applyCurrent(res, pending) {
    busy = false; llBusy = false;
    if (!res.game) return gameGone();
    if (res.game.id !== G.id || res.game.mode !== 'ladder') {
      // en otro dispositivo se ha empezado otra partida: la de esta pantalla ya se cerró allí (plantada, con lo ganado)
      leaving = true; clearMemo();
      toast('Esta partida ya se cerró en otro dispositivo. ¡Seguimos con la que tienes en marcha!', { type: 'info', id: 'partida' });
      return ctx.navigate('/partida', { replace: true, force: true });
    }
    adopt(res.game);
    ui.purse.set(L.coins, { animate: false });
    if (res.game.phase === 'question') {
      const same = !!Q && !!res.question && Q.id === res.question.id && phase === 'question';
      return showQuestion(res, { same, first: !same, resumed: !same });
    }
    if (res.game.phase === 'feedback') {
      if (res.result && pending && res.result.seq === pending.q.seq) return applyAnswer(res, pending.q, pending.chosen);
      return showFeedbackStatic(res);
    }
    if (res.game.phase === 'ready') return startFrom(res);
    return gameGone();
  }
  /**
   * Al volver a la pestaña: se comprueba, sin molestar, que la pregunta sigue siendo la misma (otra pestaña, o media hora
   * parada). Si mientras llega la respuesta el niño hace una jugada, manda la jugada: lo que diga esta consulta ya no vale.
   */
  async function softSync() {
    const at = moves;
    let res;
    try { res = await getCurrent(); }
    catch (e) { if (!aborted(e) && isOutdated(e)) showNewVersion(); return; }
    if (signal.aborted || !ui || moves !== at || busy || llBusy || guardOpen || phase !== 'question') return;
    return applyCurrent(res);
  }

  /** La partida ya no está en el servidor: terminó (fallo, cima, o la cerró por llevar media hora parada) y la respuesta se perdió. */
  async function gameGone() {
    phase = 'ended'; leaving = true;
    // el recuerdo se borra cuando ya se sabe cómo acabó (endGame): si se recarga mientras llega, partida.js aún sabe qué partida era
    try {
      const last = await api.get('/games/last', { signal });
      if (last?.result?.summary?.gameId === G.id) { endGame({ game: G, ...last.result, wallet: null }); return goResults(); }
    } catch (e) { if (aborted(e)) return; }
    clearMemo();
    await alertDialog({
      title: 'La partida se ha cerrado',
      message: L.step > 0
        ? 'Llevaba mucho rato parada y se ha guardado sola con lo que tenías ganado. ¡Empieza otra cuando quieras!'
        : 'Llevaba mucho rato parada y se ha cerrado sola. No pasa nada: ¡empieza otra cuando quieras!',
      hero: guideEl({ size: 110, mood: 'sleep', animated: true }), okLabel: 'Vale',
    });
    ctx.session.refresh();
    ctx.navigate(from || '/jugar', { replace: true });
  }

  function showNewVersion() {
    phase = 'intro'; leaving = true; busy = true;
    ui = null;
    hushAll();
    root.replaceChildren(NewVersion({ text: 'Recarga la página para seguir jugando. Tu partida está guardada.' }));
    root.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------ */
  /* La escalera entera, desde la barra (móvil y tableta de pie)         */
  /* ------------------------------------------------------------------ */
  function openSheet() {
    if (sheet || !ui) return;
    const ladder = LadderPanel({ ...viewL(), class: 'esc-ladder--sheet' });
    const m = openModal({
      title: LADDER_NAME, size: 'sm', class: 'esc-sheet',
      content: [ladder],
      actions: [Button({ label: 'Seguir jugando', icon: 'jugar', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })],
      onClose: () => { sheet = null; },
    });
    sheet = { close: () => m.close(), ladder };
    // en ventanas bajas la escalera se desplaza dentro del aviso: que empiece por donde va el niño
    const reveal = () => { ladder.place(); ladder.querySelector('[data-state="now"]')?.scrollIntoView?.({ block: 'center', behavior: 'instant' }); };
    requestAnimationFrame(reveal);
    ctx.timeout(reveal, 480);                        // el modal entra con rebote: la nave se recoloca al acabar
  }

  /* ------------------------------------------------------------------ */
  /* Plantarse, pausa y salida                                           */
  /* ------------------------------------------------------------------ */
  async function askWalk() {
    if (phase === 'ended' || busy || llBusy || !L.canWalk) return;
    const d = walkDialog(L);
    tell(`${d.title} ${d.message}`);                    // quien aún no lee oye qué se lleva antes de decidir
    // el foco nace en «Sigo jugando»: plantarse no se puede deshacer, y con «Sí, me planto» delante dos Intro seguidos plantaban
    const ok = await confirmDialog({
      title: d.title, confirmLabel: d.confirmLabel, cancelLabel: d.cancelLabel, focus: 'cancel',
      message: h('div.esc-walkmsg', h('p.esc-walkmsg__big', d.lead), h('p', d.ask)),
      hero: coinEl({ size: 84, animated: true }),
    });
    hushAll();
    if (!ok || signal.aborted || phase === 'ended' || busy) return;
    await closeGame('/games/current/finish', { walked: true });
  }

  async function closeGame(path, { walked = false } = {}) {
    const prev = phase;
    const room = L.coinsLeftToday;        // lo que cabía hoy antes de cobrar (la respuesta ya lo trae descontado)
    phase = 'ended'; busy = true; moves++; hushAll(); ui.grid.lock(); syncControls();
    try {
      const res = await send(() => call('post', path, walked ? undefined : LEAVE));
      busy = false;
      adopt(res.game);
      nowQ = null; endPay = payable(res.summary?.ladder?.coins ?? L.coins, room);
      endGame(res);
      if (walked && !res.abandoned) {
        sfx.play(LADDER_SFX.walk);
        syncLadder();
        const line = `${say('walk')} ${takeHome(res.summary?.ladder?.coins ?? L.coins, room)}`;
        hostSay(line, { force: true, mood: LADDER_LUMI.walk, moodMs: 0 });
        tell(line);
        if (!reducedMotion()) { ctx.particles.starBurst(ui.purse.target, { count: 14 }); await wait(1100, signal); }
      }
      goResults();
    } catch (e) {
      if (aborted(e)) return;
      busy = false;
      if (isOutdated(e)) return showNewVersion();
      if (e.status === 404) return gameGone();
      phase = prev;
      // 'not_current': esta pantalla iba por detrás (otra pestaña u otro dispositivo): se pone al día sin más
      if (!GONE.includes(e.details?.reason)) toast.error(api.messageOf(e), { id: 'partida' });
      resync();
    }
  }

  async function openPauseMenu() {
    if (!ui || pause || guardOpen || phase === 'intro' || phase === 'sending') return;
    if (phase === 'ended') { if (finalData) goResults(); return; }
    pause = openLadderPause(ctx, { ladder: L, canWalk: L.canWalk && !busy && !llBusy });
    const choice = await pause.closed;
    pause = null;
    if (signal.aborted) return;
    if (choice === 'walk') askWalk();
    else if (choice === 'leave') askLeave();
    else if (phase === 'feedback' && !ui.nextBtn.hidden) ui.nextBtn.focus({ preventScroll: true });
  }

  /** Lo que avisa al salir, también en voz alta para quien aún no lee. */
  function leaveAsk() {
    const d = leaveDialog(L);
    tell(`${d.title} ${d.message}`);
    return confirmDialog({ ...d, focus: 'cancel', hero: guideEl({ size: 100, mood: L.step > 0 ? 'happy' : 'sad-soft', animated: true }) }).finally(hushAll);
  }

  /** Salir desde el menú: es plantarse (o, sin ningún peldaño, cerrar sin premio). */
  async function askLeave() {
    if (phase === 'ended' || busy) return;
    const ok = await leaveAsk();
    if (!ok || signal.aborted || phase === 'ended') return;
    await closeGame('/games/current/abandon');
  }

  ctx.setLeaveGuard(async () => {
    if (leaving || !G || !ctx.session.authed) return true;
    if (guardOpen) return false;
    // Respuesta confirmada y aún sin corregir (suspense): ya no se puede deshacer, y lo que se lleva depende de lo que salga.
    // No se pregunta con datos viejos: se espera a ver la corrección. Si la partida sigue, entonces se le pregunta.
    // (Si lo que pasa es que no hay conexión y la respuesta no termina de salir, sí se le deja irse, con el aviso de siempre.)
    if (phase === 'sending' && ui?.net.hidden !== false) { leaveAsked = true; return false; }
    guardOpen = true;
    pause?.close('resume'); sheet?.close();
    closeAllModals();            // el aviso de «Me planto», si estaba abierto: salir pregunta lo mismo, y dos avisos apilados confunden
    const ok = await leaveAsk();
    guardOpen = false;
    if (!ok) return false;
    if (phase !== 'ended') {
      phase = 'ended'; moves++;
      try {
        const res = await api.post('/games/current/abandon', { ...LEAVE, gameId: G.id }, { timeout: 6000 });
        // salir con algún peldaño es plantarse: en vez de irse sin más, se enseña lo que se lleva
        if (res?.finished && res.summary && !res.abandoned && res.summary.counted !== false) {
          adopt(res.game); endGame(res);
          setTimeout(() => goResults(), 60);
          return false;
        }
      } catch (e) {
        if (e?.isNetwork) toast('Sin conexión: la partida se cerrará sola dentro de un rato, con lo que tienes ganado.', { type: 'warn', id: 'partida' });
        else if (e?.status === 404 || GONE.includes(e?.details?.reason)) {
          // ya estaba cerrada (caducó, o terminó mientras se leía el aviso): si contó, se enseña cómo acabó de verdad
          const last = await api.get('/games/last').catch(() => null);
          const sum = last?.result?.summary;
          if (sum?.gameId === G.id && sum.counted !== false) {
            endGame({ game: G, ...last.result, wallet: null });
            setTimeout(() => goResults(), 60);
            return false;
          }
        }
      }
    }
    leaving = true; clearMemo();
    ctx.session.refresh();
    return true;
  });

  /* ------------------------------------------------------------------ */
  /* Final                                                               */
  /* ------------------------------------------------------------------ */
  function endGame(res) {
    if (finalData) return;
    finalData = { game: res.game ?? G, summary: res.summary, rewards: res.rewards, wallet: res.wallet ?? null };
    phase = 'ended'; leaving = true;
    clearMemo();
    setLastResult({ ...finalData, from, body, uid: ctx.session.me?.id ?? null });
  }

  let going = false;
  function goResults() {
    if (going || !finalData) return;
    going = true;
    pause?.close('resume'); sheet?.close();
    ctx.navigate('/resultados', { replace: true });
  }

  /* ------------------------------------------------------------------ */
  /* Teclado: 1-4 marcan (la rejilla), Intro o Espacio confirman o pasan a la siguiente, Esc abre la pausa */
  /* ------------------------------------------------------------------ */
  const mainKey = () => {
    if (!ui) return false;
    const a = document.activeElement;
    const inside = a && root.contains(a) && a.closest?.('button, a, input, [role="button"]') && !a.disabled;
    if (phase === 'question') {
      if (ui.grid.marked === null || busy || llBusy) return false;
      // Intro sobre la respuesta marcada la confirma (si no, la quitaría); sobre cualquier otro botón, la tecla es para ese botón
      if (inside && a !== ui.confirmBtn && a !== ui.grid.buttons[ui.grid.marked]) return false;
      if (a === ui.confirmBtn) return false;
      confirm();
      return true;
    }
    if (ui.nextBtn.hidden || inside) return false;
    ui.nextBtn.press();
    return true;
  };
  const bindKeys = () => ctx.keys({ Enter: mainKey, Space: mainKey, Escape: () => { openPauseMenu(); }, p: () => { openPauseMenu(); } });
  let offKeys = bindKeys();

  // al volver a la pestaña se comprueba que la pregunta sigue siendo la misma (otra pestaña, o media hora parada)
  ctx.on(document, 'visibilitychange', () => {
    if (document.hidden || !ui || busy || llBusy || guardOpen) return;
    if (phase === 'question') softSync();
  });

  ctx.on(window, 'resize', () => fitSoon(true));
  document.fonts?.ready?.then(() => fitSoon(true)).catch(() => {});

  setup(o.state);
  return {
    onShow() { offKeys?.(); offKeys = bindKeys(); shown = true; fitSoon(true); },
    destroy() {},
  };
}
