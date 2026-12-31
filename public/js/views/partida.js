// TriviGalaxia — PARTIDA INDIVIDUAL · #/partida
//
// La pantalla más importante del juego. Sirve para los siete modos (classic, timeattack, survival, adventure —con
// jefe en el nivel 10—, daily, review y homework). No recibe parámetros: toma la partida recién creada con takeLaunch()
// (core/launch.js) o, si no hay, la que esté en curso con GET /api/games/current (reanudar tras recargar). Si al recargar
// la partida ya ha terminado (se recargó en la corrección de la última pregunta), va a #/resultados: ver endedMeanwhile().
//
// El servidor manda (docs/API.md §10): él lleva el tiempo, corrige y reparte los premios. Aquí solo se pinta.
//
//   fases del cliente:  loading → intro (cuenta atrás; el reloj del servidor aún no corre) → question ⇄ feedback → ended
//
//   · question  reloj en marcha (TimerRing sincronizado con remainingMs); al llegar a 0 se envía answer:null.
//   · feedback  corrección con veredicto, puntos volando, racha, explicación con Lumi y botón «Siguiente».
//   · unir, ordenar, escribir, tocar el mapa, poner el reloj y pagar: la pieza FormatBoard; su «Comprobar» va en el pie, junto a los comodines. Al agotarse el
//     tiempo se manda lo hecho hasta entonces, y lo hecho se recuerda por si se recarga la página.
//   · contrarreloj: no hay «feedback» (el reloj global no para): corrección breve y siguiente pregunta sola;
//     al llegar a 0 se llama a /finish. Al llegar al tope de la partida se avisa una sola vez y el anillo sigue sin saltos.
//   · con sonido (docs/SONIDO.md): suena solo al salir la pregunta y el anillo espera quieto hasta que acaba (`leadMs`). Después se
//     lee en voz alta, si está puesto. «Ahora no puedo oír» la cambia por otra sin sonido, una vez por partida.
//   · deberes: sin reloj ni comodines; el título va donde iría el anillo y la cuenta es la del intento entero (lo
//     contestado otro día sale en gris). Salir a medias los guarda: nunca se avisa de perder nada.
//   · deberes nuevos (modo `assignment`, docs/DEBERES.md §15.4 y §15.7): igual, sin puntos y con «Parada 1 de 3» arriba; la voz es la de
//     dentro de los deberes (deberes/datos.js); en el repaso, antes de probar con otra se mira la suya (deberes/repaso.js). El final
//     no va a #/resultados: va al camino, con ?fin=1.
//
// Piezas propias en views/partida/: textos.js (frases), jefe.js (panel y escenas del jefe), pausa.js (menú de
// pausa), memoria.js (lo que hace falta recordar para repintar tras una recarga).
//
// La Escalera estelar (modo `ladder`) entra por esta misma ruta, pero se juega de otra manera (sin reloj, marcar y confirmar,
// sus tres comodines): en cuanto se sabe que la partida es suya, esta pantalla se la entrega a views/escalera/juego.js.

import { h, useCss, wait, fx, animate, reducedMotion, fmtNumber } from '/js/core/dom.js';
import { TRIVIA_NAME, POWERUPS, POWERUP_LIMITS, SCORING, DIFFICULTIES } from '/shared/constants.js';
import { FORMATS_VERSION } from '/shared/formats.js';
import { VIEWS_VERSION } from '/shared/version.js';
import {
  GameLayout, GameHud, QuestionProgress, ScoreCounter, PowerupBar, showVerdict, QuestionCard, AnswerGrid, TrueFalse, TimerRing,
  ComboMeter, Hearts, PowerupButton, IconButton, Button, Chip, confirmDialog, alertDialog, toast, LoadingScreen, EmptyState, countdown321,
  FormatBoard, NewVersion, isNewFormat, isOutdated, knowsQuestion, preloadPictures,
} from '/js/ui/index.js';
import { artIcon } from '/js/ui/glyphs.js';
import { createGuide, planetEl, guideEl, currentGuide, guideInfo } from '/js/art/index.js';
import { perchGuide } from '/js/ui/guides.js';
import { takeLaunch, setLastResult, recallLastResult, wasResultSeen } from '/js/core/launch.js';
import { soundsWanted } from '/js/core/sounds-wanted.js';
import { listen } from '/js/core/listen.js';
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { introFor, cheer, cheerWrong, explainTitle, sharePart, difficultyNotice, powerupBlock, fmtDelta, modeName, MODE_ICONS, bossName } from './partida/textos.js';
import { BossPanel, bossIntro, bossOutro } from './partida/jefe.js';
import { openPause } from './partida/pausa.js';
import { loadMemo, saveMemo, clearMemo, pendingMemo } from './partida/memoria.js';
import { trackPlay } from './inicio/descanso.js';
import { putFinish, voice, load as loadDeberes } from './deberes/datos.js';
import { Truco, lookAt, spoken } from './deberes/repaso.js';
import { VoiceButton } from './deberes/comun.js';
import * as DT from './deberes/textos.js';

const PW_ICON = { fifty: '50-50', freeze: 'copo', double: 'x2', shield: 'escudo', skip: 'saltar' };
const WINDOW = 10;                 // pastillas de la tira de progreso en los modos sin fin
const FALLBACK_PACK = { id: 'galaxia', name: TRIVIA_NAME, colors: ['#8B5CF6', '#4361EE', '#FFD166'], style: 'spots' };
const loadingTips = () => ['Responde rápido para ganar más puntos.', 'Con 3 aciertos seguidos empieza la racha.', 'Las teclas 1, 2, 3 y 4 también responden.', `Si fallas, ${guideInfo(currentGuide()).name} te explica la respuesta.`, 'Al unir y al ordenar, cada acierto te da puntos.', 'En un mapa puedes cambiar de sitio hasta que pulses Comprobar.'];

export default async function partida(ctx) {
  await useCss('/css/views/partida.css');
  if (ctx.session.me?.id != null) trackPlay(ctx.session.me.id);   // el rato de juego cuenta aunque se entre directo a jugar (aviso de descanso)
  ctx.setTitle('Partida');

  const root = h('section.view--full.partida', { aria: { label: 'Partida' } });
  const { api, sfx, signal } = ctx;

  /* ------------------------------------------------------------------ */
  /* Estado                                                              */
  /* ------------------------------------------------------------------ */
  let G = null;                 // estado público de la partida (game)
  let Q = null;                 // pregunta en juego
  let packs = {};               // id → datos del planeta
  let phase = 'loading';        // loading | intro | question | sending | feedback | ended
  let busy = false;             // hay una petición de respuesta / siguiente en vuelo
  let pwBusy = false;           // hay una petición de comodín en vuelo
  let timeoutDeferred = false;  // el reloj llegó a 0 con un comodín en vuelo
  let clockOver = false;        // contrarreloj: el reloj global llegó a 0
  let ringEnded = false;        // el anillo ya ha sonado «tiempo»
  let finalData = null;         // { game, summary, rewards, wallet } al terminar
  let leaving = false;          // ya se puede salir sin preguntar
  let guardOpen = false;
  let pause = null;             // menú de pausa abierto
  let memo = null;              // recuerdo local (resultados por pregunta, última pregunta)
  let from = '/jugar', body = null;
  let tfBlocked = null;         // verdadero/falso: opción ya fallada con el escudo
  let ui = null;                // piezas de la pantalla (se crean cuando llega la partida)
  let shown = false, resolveShown;
  const whenShown = new Promise((r) => { resolveShown = r; });

  const isTA = () => G?.mode === 'timeattack';
  const isDbr = () => G?.mode === 'assignment';                          // una parada de los deberes nuevos (o su repaso)
  const isHw = () => G?.mode === 'homework' || isDbr();
  const before = () => (isDbr() ? Math.max(0, G.assignment.answered - G.answered) : G?.homework?.answeredBefore ?? 0);     // deberes: contestadas en otros ratos
  const fullTotal = () => (isDbr() ? G.assignment.total : G.homework?.totalQuestions ?? G.total);         // preguntas del intento entero
  const inDbr = () => isDbr() || /^\/deberes\//.test(ctx.query.desde ?? pendingMemo()?.from ?? '');       // aún sin partida: ¿se venía de ahí?
  const reads = () => (isDbr() ? voice.on(ctx, G.assignment.id) : ctx.tts.enabled);
  const isBoss = () => !!G?.adventure?.boss;
  const endless = () => G?.total == null;
  const pack = (id) => packs[id] ?? { ...FALLBACK_PACK, id: id ?? FALLBACK_PACK.id };
  const mainPack = () => pack(G?.adventure?.packId ?? (G?.packIds?.length === 1 ? G.packIds[0] : null));
  const aborted = (e) => e?.name === 'AbortError' || signal.aborted;

  /* ------------------------------------------------------------------ */
  /* Red: llamadas con marca de tiempo y reintentos sin perder la partida */
  /* ------------------------------------------------------------------ */
  /** Llama a la API y anota en `_at` el instante local al que corresponde la respuesta (para los relojes). */
  async function call(method, path, payload) {
    const sentAt = Date.now();
    // Todas las jugadas dicen de qué partida son (`gameId`): si en otro dispositivo se ha empezado otra, el servidor contesta
    // 'not_current' en vez de aplicarla a la nueva, y esta pantalla se pone al día (recover → resync).
    const res = method === 'get'
      ? await api.get(path, { signal, retries: 0, timeout: 9000, query: payload })
      : await api.post(path, G ? { ...payload, gameId: G.id } : payload, { signal, timeout: 9000 });
    const recvAt = Date.now();
    res._at = recvAt - Math.min(400, Math.max(0, (recvAt - sentAt) / 2));
    return res;
  }

  // `views`: la versión de estas pantallas. Con ella el servidor sabe que aquí se puede jugar una Escalera estelar (docs/ESCALERA.md §4.9)
  const getCurrent = () => call('get', '/games/current', { formats: FORMATS_VERSION, sounds: soundsWanted(), views: VIEWS_VERSION });

  let netRetry = null;   // resolve del «Reintentar» manual
  function showNet(mode) {
    if (!ui) return;
    ui.netText.textContent = isDbr() ? DT.OFFLINE.text : mode === 'manual' ? 'Seguimos sin conexión. Tu partida está a salvo.' : 'Sin conexión. Reintentando…';
    ui.netBtn.hidden = mode !== 'manual';
    ui.net.hidden = false; ui.pwZone.hidden = true; ui.nextBtn.hidden = true; ui.fmt.actions.hidden = true;
    if (mode === 'manual') ui.netBtn.focus({ preventScroll: true });
  }
  function hideNet() {
    if (!ui || ui.net.hidden) return;
    ui.net.hidden = true;
    ui.pwZone.hidden = phase === 'feedback' || phase === 'ended';
    ui.fmt.actions.hidden = ui.pwZone.hidden || !isNewFormat(Q?.t);
    ui.nextBtn.hidden = !(phase === 'feedback' || (phase === 'ended' && finalData));
  }
  /** Ejecuta `fn` reintentando ante fallos de red o del servidor (3 veces sola; después, con el botón «Reintentar»). */
  async function send(fn) {
    let attempt = 0;
    for (;;) {
      try { const r = await fn(); hideNet(); return r; }
      catch (e) {
        if (aborted(e)) throw e;
        const transient = e.isNetwork || e.status >= 500 || e.status === 429;
        if (!transient) { hideNet(); throw e; }
        attempt++;
        if (attempt <= 3) { showNet('auto'); await wait(attempt * 1100, signal); }
        else { showNet('manual'); await new Promise((r) => { netRetry = r; }); netRetry = null; showNet('auto'); }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Carga                                                               */
  /* ------------------------------------------------------------------ */
  root.append(LoadingScreen({ inline: true, title: 'Preparando la partida…', tips: loadingTips() }));

  async function load() {
    phase = 'loading';
    const launch = takeLaunch();
    let state;
    try {
      const packsReq = api.get('/packs', { signal }).then((r) => r.packs ?? [], () => []);
      if (launch) {
        // lo creó startGame hace un instante: el tiempo transcurrido desde entonces ya está descontado
        state = { ...launch, _at: Date.now() - Math.max(0, performance.now() - launch.receivedAt) };
        from = launch.from ?? from; body = launch.body ?? null;
      } else {
        state = await getCurrent();
      }
      for (const p of await packsReq) packs[p.id] = p;
    } catch (e) {
      if (aborted(e)) return;
      return isOutdated(e) ? showNewVersion() : showLoadError();
    }
    if (signal.aborted) return;
    if (!state?.game) {
      // Sin partida en el servidor: o no hay ninguna, o la de esta pestaña ya ha terminado y falta enseñar cómo ha ido.
      let ended;
      try { ended = await endedMeanwhile(); }
      catch (e) { return aborted(e) ? undefined : showLoadError(); }
      if (signal.aborted) return;
      leaving = true;
      if (ended === 'saved') return ctx.navigate('/resultados', { replace: true });
      if (ended) return goResults();
      if (!inDbr()) toast('No tienes ninguna partida en marcha. ¡Elige una!', { type: 'info', id: 'partida' });
      ctx.navigate(ctx.query.desde || '/jugar', { replace: true });
      return;
    }
    if (state.finished && state.summary) { adopt(state.game); endGame(state); return goResults(); }
    if (state.game.mode === 'ladder') return handOver(state);
    setup(state);
  }

  /**
   * Al cargar no hay partida en el servidor: ¿es porque la de esta pestaña acaba de terminar? El servidor la cierra al
   * corregir la última pregunta (o al agotarse el reloj), antes de que el niño pulse «Ver resultados». Si recarga en ese
   * momento, lo que toca es enseñarle sus resultados, no decirle que no tiene partida.
   *   · 'server'  el final no llegó a esta pestaña (se recargó con la respuesta de camino): queda el recuerdo de la partida
   *               y `GET /api/games/last` dice que es la última que contó. Se guarda el final como hace gameGone().
   *   · 'saved'   el final llegó y está guardado (endGame), pero sus premios aún no se han enseñado.
   * Los premios se enseñan una sola vez: #/resultados marca el final como visto y, desde entonces, aquí ya no hay nada.
   */
  async function endedMeanwhile() {
    const pending = pendingMemo();
    if (pending) {
      const last = (await api.get('/games/last', { signal })).result ?? null;
      clearMemo();                                           // esa partida ya no existe: su recuerdo no sirve para nada más
      // …salvo que esta pestaña ya los haya enseñado (se dejó desde «Jugar», que la cierra y enseña sus resultados): no se repiten
      if (last?.summary?.gameId === pending.gameId && !wasResultSeen(pending.gameId)) {
        from = ctx.query.desde || pending.from || from; body = pending.body ?? null;
        endGame({ game: null, ...last, wallet: null });
        return 'server';
      }
    }
    const saved = recallLastResult();
    const meId = ctx.session.me?.id ?? null;
    return saved && !saved.seen && saved.uid != null && saved.uid === meId ? 'saved' : null;
  }

  /** Escalera estelar: su pantalla de juego (views/escalera/) se queda con esta, con la partida y los planetas ya cargados. */
  let handed = null;            // { onShow() } de la pantalla de la Escalera, cuando se le ha entregado
  let handing = false;
  async function handOver(state) {
    handing = true;
    offKeys?.(); offKeys = null;
    try {
      const { ladderGame } = await import('/js/views/escalera/juego.js');
      if (signal.aborted) return;
      handed = await ladderGame(ctx, { root, state, packs, from, body, whenShown });
      if (shown) handed.onShow();
    } catch (e) {
      if (aborted(e)) return;
      console.error('[partida]', e);
      handing = false; offKeys = bindKeys();
      return isOutdated(e) ? showNewVersion() : showLoadError();
    }
  }

  /** Una pregunta que esta versión no conoce (o el servidor avisa de que la pestaña es vieja): a recargar, sin gastar nada. */
  function showNewVersion() {
    phase = 'loading'; leaving = true; busy = true;
    ui?.ring.stop(); ui = null;
    hushAll();
    root.replaceChildren(NewVersion({ text: 'Recarga la página para seguir jugando. Tu partida está guardada.' }));
    root.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
  }

  function showLoadError() {
    root.replaceChildren(h('div.partida-fallo',
      EmptyState({
        kind: 'conexion', title: inDbr() ? DT.FAILED.title : 'No hemos podido cargar la partida',
        text: inDbr() ? DT.OFFLINE.text : 'Parece que falla la conexión. Tu partida sigue guardada: inténtalo otra vez.',
        action: h('div.partida-fallo__actions',
          Button({ label: 'Reintentar', icon: 'recargar', attrs: { 'data-autofocus': '' }, onClick: () => { root.replaceChildren(LoadingScreen({ inline: true, title: 'Preparando la partida…', tips: loadingTips() })); return load(); } }),
          Button({ label: 'Volver', variant: 'ghost', sound: 'back', onClick: () => { leaving = true; ctx.navigate('/jugar', { replace: true }); } })),
      })));
  }

  /* ------------------------------------------------------------------ */
  /* Montaje de la pantalla                                              */
  /* ------------------------------------------------------------------ */
  function adopt(game) { if (game) G = game; }

  function setup(state) {
    adopt(state.game);
    for (const p of G.homework?.packs ?? []) packs[p.id] ??= p;          // los paquetes del profe no están en /packs
    for (const p of G.teacherPacks ?? []) packs[p.id] ??= { ...p, custom: true };
    memo = loadMemo(G.id) ?? { gameId: G.id, results: [], question: null, from, body };
    if (ctx.query.desde) from = ctx.query.desde;
    else if (!body && memo.from) { from = memo.from; body = memo.body ?? null; }
    memo.from = from; memo.body = body;
    // sin recuerdo local (otro dispositivo): se reparte lo que dice el marcador para que la tira no quede vacía
    if (memo.results.length !== G.answered) {
      const known = memo.results.filter((x) => x === true || x === false).slice(0, G.answered);
      memo.results = known.length === G.answered ? known : [...Array(G.correct).fill(true), ...Array(Math.max(0, G.answered - G.correct)).fill(false)];
    }
    saveMemo(memo);

    const p = mainPack();
    ctx.setTitle(isBoss() ? bossName(p) : modeName(G.mode));
    if (isDbr()) {
      from = `/deberes/${G.assignment.id}`; memo.from = from;
      useCss('/css/views/deberes.css');
      if (!voice.knows(G.assignment.id)) loadDeberes(ctx).then(() => ui?.voz?.paint(), () => {});      // recargó aquí: si la voz viene puesta lo dice la agenda
    }

    /* ---------- cabecera ---------- */
    const pauseBtn = IconButton({ icon: 'pausa', label: 'Pausa (Esc)', size: 'sm', round: true, onClick: () => openPauseMenu() });
    const tallyNum = h('b', String(G.answered + 1));
    const tally = endless() ? h('span.qprog__count.partida-tally', { aria: { label: `Pregunta ${G.answered + 1}` } }, tallyNum) : null;
    const progress = endless()
      ? QuestionProgress({ total: WINDOW, label: false, class: 'partida-window' })
      : QuestionProgress({ total: fullTotal(), index: Math.min(fullTotal() - 1, before() + G.answered), results: [...Array(before()).fill('done'), ...memo.results] });
    const ring = TimerRing({
      size: '5.6rem', warnAt: isTA() ? 10 : 5, label: isTA() ? 'Tiempo de la partida' : 'Tiempo para responder',
      onEnd: () => { ringEnded = true; root.classList.remove('is-urgent'); if (isTA()) onClockOver(); else onTimeout(); },
      onSecond: (s) => { root.classList.toggle('is-urgent', s <= (isTA() ? 10 : 5)); },
    });
    const combo = ComboMeter({ value: G.streak });
    const hearts = G.maxLives ? Hearts({ max: G.maxLives, value: G.lives ?? G.maxLives }) : null;
    const score = isDbr() ? null : ScoreCounter({ value: G.score });          // en los deberes nuevos no hay puntos
    const voz = isDbr() ? VoiceButton(ctx, G.assignment.id, { onlyMute: true, read: () => { speak(true); return null; } }) : null;
    const head = isDbr() ? DT.headText(G.assignment) : null;
    const hud = GameHud({ left: [pauseBtn, tally, progress], center: isHw() ? h('p.partida-hwtitle', h('span', head?.top ?? 'Deberes'), h('strong', head?.name ?? G.homework.title)) : ring, right: isDbr() ? [voz] : [combo, hearts, score], class: isHw() ? 'partida-hud--calm' : hearts ? 'partida-hud--lives' : null });
    if (!isHw()) hud.center.append(h('span.partida-ice', { aria: { hidden: 'true' } }, artIcon('copo')));

    /* ---------- pregunta y respuestas ---------- */
    const intro = isDbr() ? DT.introOf(G.assignment) : introFor(G, p);
    const card = QuestionCard({ text: intro.title, chips: isHw() ? [] : modeChips(), onSpeak: () => speak(true), onCannotHear: () => cannotHear() });
    const grid = AnswerGrid({ options: ['', '', '', ''], animateIn: false, onSelect: (i) => submit(i) });
    grid.lock();
    const tf = TrueFalse({ onSelect: (v) => submit(v) });
    tf.hidden = true;
    // `draft`: lo hecho hasta ahora, para seguir igual si se recarga la página
    const fmt = FormatBoard({ onSelect: (v) => submit(v), onChange: (v) => { memo.draft = Q ? { seq: Q.seq, id: Q.id, value: v } : null; saveMemo(memo); } });
    fmt.hidden = true; fmt.actions.hidden = true;
    const answers = h('div.partida-answers', grid, tf, fmt);

    /* ---------- comodines, «Siguiente» y avisos de red ---------- */
    const pw = {}, pwWhy = {};
    const slots = Object.keys(POWERUPS).map((id) => {
      pw[id] = PowerupButton({ id, count: G.powerups.inventory?.[id] ?? 0, onUse: usePowerup });
      pwWhy[id] = h('button.partida-pw__why', { type: 'button', tabindex: '-1', aria: { hidden: 'true' }, 'on:click': () => explainBlocked(id) });
      return h('span.partida-pw__slot', pw[id], pwWhy[id]);
    });
    const bar = PowerupBar({ items: slots });
    const pips = h('span.partida-pw__pips', { aria: { hidden: 'true' } }, Array.from({ length: POWERUP_LIMITS.perGame }, () => h('i')));
    bar.querySelector('.pwbar__label')?.append(pips);
    const noPw = isDbr() ? h('p.partida-nopw', artIcon(MODE_ICONS.homework), 'Aquí no hay reloj: piensa con calma.') : isHw()
      ? h('p.partida-nopw', artIcon(MODE_ICONS.homework), 'Sin reloj y sin comodines: piensa con calma.')
      : h('p.partida-nopw', artIcon(MODE_ICONS.daily), 'Reto diario: hoy se juega sin comodines.');
    const pwZone = h('div.partida-pw', G.powerups.allowed ? bar : noPw);
    const nextBtn = Button({ label: 'Siguiente', iconRight: 'next', size: 'lg', shine: true, onClick: () => advance() });
    nextBtn.hidden = true;
    const netText = h('span');
    const netBtn = Button({ label: isDbr() ? DT.OFFLINE.button : 'Reintentar', icon: 'recargar', size: 'sm', onClick: () => netRetry?.() });
    const net = h('div.partida-net', { role: 'status', aria: { live: 'polite' } }, artIcon('sin-conexion'), netText, netBtn);
    net.hidden = true;

    /* ---------- Lumi y jefe ---------- */
    const lumi = createGuide({ size: 170, mood: 'idle', bubble: 'top' });
    ctx.onCleanup(() => lumi.destroy());
    const boss = isBoss() ? BossPanel(p, { energy: bossEnergy() }) : null;

    const layout = GameLayout({ hud, main: [boss, card, answers], bottom: [fmt.actions, pwZone, nextBtn, net], side: lumi.el, class: ['partida-play', isBoss() ? 'partida-play--boss' : null, `partida-play--${G.mode}`] });
    layout.classList.remove('view--full');
    perchGuide(ctx, lumi, card, layout.side);
    root.replaceChildren(layout);

    ui = { voz, layout, hud, pauseBtn, tally, tallyNum, progress, ring, combo, hearts, score, card, grid, tf, fmt, answers, pw, pwWhy, bar, pips, pwZone, nextBtn, net, netText, netBtn, lumi, boss };
    paintWindow();
    card.showExplanation(intro.text, { correct: null, title: 'Así se juega' });
    paintClockIdle(state);
    refreshPowerups();

    /* ---------- ambiente ---------- */
    ctx.music.play(isBoss() ? 'jefe' : 'juego', { fade: 1.2 });
    ctx.fx.starfield.setIntensity(.55);
    ctx.onCleanup(() => { ui?.ring.stop(); ctx.fx.starfield.setIntensity(1); hushAll(); });

    startFrom(state);
  }

  /** Chips fijos del modo (en la tarjeta de la pregunta). */
  function modeChips(q) {
    const out = [];
    const a = G.adventure;
    if (a) out.push(Chip({ icon: a.boss ? 'corona' : 'aventura', label: a.boss ? 'Jefe' : `Nivel ${a.level}`, class: a.boss ? 'partida-chip-boss' : null }));
    else if (G.mode === 'daily') out.push(Chip({ icon: 'calendario', label: 'Reto diario' }));
    else if (isDbr()) { if (G.assignment.review && q) out.push(Chip({ icon: 'cerebro', label: DT.fixSays(G.assignment), class: 'partida-chip-hw' })); }
    else if (isHw()) out.push(Chip({ icon: MODE_ICONS.homework, label: G.homework.title, class: 'partida-chip-hw' }));
    else if (G.mode === 'review') out.push(Chip({ icon: 'cerebro', label: 'Repaso' }));
    else if (G.trial) out.push(Chip({ icon: 'regalo', label: 'Prueba del día' }));
    if (q?.double) out.push(Chip({ icon: 'x2', label: 'Vale el doble', variant: 'accent', class: 'partida-chip-fx' }));
    if (q?.shield) out.push(Chip({ icon: 'escudo', label: 'Escudo puesto', variant: 'info', class: 'partida-chip-fx' }));
    if (q?.secondChance) out.push(Chip({ icon: 'escudo', label: 'Segunda oportunidad', variant: 'info', class: 'partida-chip-fx' }));
    return out;
  }
  const cardData = (q) => {
    const p = pack(q.packId);
    // En los deberes la asignatura ya está arriba («Parada 1 de 3 · Matemáticas»): ponerle otro nombre en la tarjeta («Planeta Númerix») lía
    return { text: q.q, image: q.image, category: isDbr() ? null : p.name, categoryIcon: isDbr() ? null : planetEl(p, { size: 30, animated: false }), difficulty: isDbr() ? null : q.d, chips: modeChips(q),
      sound: q.sound, canSkipSound: q.canSkipSound, soundTimed: isHw() ? null : () => ui.ring.waitMs, soundTyping: q.t === 'write', soundId: q.seq ?? q.id };
  };

  /** Energía del jefe: baja con cada acierto (y cae a cero con el golpe final de la victoria). */
  const bossEnergy = () => Math.max(0, 1 - (G.correct / Math.max(1, G.total ?? 12)));

  /* ---------- tira de progreso ---------- */
  function paintWindow() {
    if (!ui) return;
    if (!endless()) { ui.progress.setCurrent(Math.min(fullTotal() - 1, before() + G.answered)); return; }
    const last = memo.results.slice(-(WINDOW - 1));
    ui.progress.reset({ total: WINDOW, index: last.length, results: last });
    ui.tallyNum.textContent = String(G.answered + 1);
    ui.tally.setAttribute('aria-label', `Pregunta ${G.answered + 1}`);
  }
  function markProgress(number, ok) {
    memo.results[number - 1] = ok; saveMemo(memo);
    if (endless()) ui.progress.mark(Math.min(WINDOW - 1, ui.progress.index), ok);
    else ui.progress.mark(before() + number - 1, ok);
  }

  /* ---------- relojes ---------- */
  function paintClockIdle(state) {
    if (isTA()) { const c = state.game.clock; ui.ring.set(c?.remainingMs ?? 60000, Math.max(c?.totalMs ?? 60000, c?.remainingMs ?? 0)); }
    else ui.ring.set(DIFFICULTIES[G.currentDifficulty]?.seconds * 1000 || 20000, DIFFICULTIES[G.currentDifficulty]?.seconds * 1000 || 20000);
  }
  /** Pone en marcha el reloj con lo que dice el servidor (`frozenMs`: tramo que el anillo pasa congelado). */
  function startClock(res, frozenMs = 0) {
    if (isHw()) return;                          // los deberes no llevan reloj
    const at = res._at ?? Date.now();
    ringEnded = false;
    if (isTA()) {
      const c = res.game?.clock;
      if (!c) return;
      if (!c.running) { ui.ring.set(c.remainingMs, Math.max(c.totalMs, c.remainingMs)); return; }
      const endsAt = at + c.remainingMs - frozenMs;
      // si el tiempo no ha cambiado, el anillo sigue como va: volver a ponerlo en hora por unos milisegundos lo haría saltar
      const same = res.result?.clockDeltaMs === 0 || Math.abs(endsAt - Date.now() - ui.ring.remaining) < 250;
      if (!ui.ring.running || !same) {
        memo.clockTotal = Math.max(memo.clockTotal ?? 0, c.totalMs, c.remainingMs - frozenMs);   // el anillo entero = lo más que ha llegado a marcar
        ui.ring.start(memo.clockTotal, { endsAt });
      }
      tellMaxTime(c);
    } else if (res.question) {
      const q = res.question;
      const lead = q.leadMs ?? 0, left = q.remainingMs - frozenMs;       // `lead`: lo que falta para que acabe el sonido y empiece a correr
      // congelar mientras suena no gasta nada: el anillo espera también esos segundos
      if (lead > 0) { ui.ring.start(Math.max(q.timeLimitMs ?? 0, left), { endsAt: at + lead + q.remainingMs, hold: left }); return; }
      ui.ring.start(Math.max(q.timeLimitMs ?? 0, left), { endsAt: at + left });
    }
    if (frozenMs > 0) ui.ring.freeze(frozenMs);
  }
  /** Contrarreloj: el primer acierto (o «Congelar») que llega al tope lo cuenta, y no se repite aunque se recargue. */
  function tellMaxTime(clock) {
    if (clock.roomMs !== 0 || memo.maxTold) return;
    memo.maxTold = true; saveMemo(memo);
    toast('¡Tiempo máximo! Ya no se suman segundos', { type: 'info', icon: MODE_ICONS.timeattack, id: 'tiempo-maximo', duration: 3200 });
  }
  const clockRunning = () => !isHw() && phase !== 'ended' && phase !== 'loading' && (isTA() ? !!G?.clock?.running && !clockOver : (phase === 'question' || phase === 'sending'));

  /* ------------------------------------------------------------------ */
  /* Arranque según la fase del servidor                                 */
  /* ------------------------------------------------------------------ */
  async function startFrom(state) {
    try {
      const gphase = state.game.phase;
      if (gphase === 'ready') {
        phase = 'intro';
        root.classList.toggle('sin-pregunta', isDbr());              // sin cuenta atrás, los botones aún vacíos no se enseñan
        if (!shown) await whenShown;
        if (signal.aborted) return;
        if (isBoss()) await bossIntro(ctx, { host: root, pack: mainPack(), game: G });
        if (signal.aborted) return;
        ui.lumi.setMood('cheer', 2400);
        if (!isDbr()) await countdown321({ signal });                       // en los deberes no hay reloj: se entra directamente a la pregunta
        if (phase !== 'intro') return;          // se abandonó durante la cuenta atrás
        busy = true;
        const res = await send(() => call('post', '/games/current/next'));
        busy = false;
        if (res.finished) { adopt(res.game); endGame(res); return goResults(); }
        ui.lumi.say(cheer('start'), 1800);
        showQuestion(res);
      } else if (gphase === 'question') {
        if (state.game.answered > 0 || state.question?.number > 1 || !takeFresh(state)) toast(isDbr() && !G.assignment.review ? DT.resumeText(G.assignment) : '¡Seguimos donde lo dejaste!', { type: 'info', id: 'partida', icon: 'jugar' });
        showQuestion(state, { first: true });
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
  const takeFresh = (state) => state.receivedAt != null;

  /* ------------------------------------------------------------------ */
  /* Pregunta                                                            */
  /* ------------------------------------------------------------------ */
  /** `same`: la misma pregunta otra vez (escudo, volver a la pestaña); con `keep`, además, lo que ya se había hecho. */
  function showQuestion(res, { first = false, same = false, keep = false } = {}) {
    adopt(res.game);
    Q = res.question;
    if (!Q) return resync();
    root.classList.remove('sin-pregunta');
    if (!knowsQuestion(Q)) return showNewVersion();
    if (G.assignment?.review?.about && memo.looked !== Q.seq) {           // repaso: primero la suya, con calma; luego, otra
      const q = Q;
      phase = 'look'; memo.looked = Q.seq;
      ui.nextBtn.hidden = true;
      lookAt(ctx, { playing: G.assignment, root, onLeave: () => askAbandon() }).then(() => { saveMemo(memo); if (!signal.aborted && phase === 'look' && Q === q) showQuestion(res, { first, same, keep }); });
      return undefined;
    }
    if (!keep && memo.draft && (same || memo.draft.seq !== Q.seq || memo.draft.id !== Q.id)) memo.draft = null;
    const draft = memo.draft?.value ?? null;
    preloadPictures([Q.image, ...(Q.optionImages ?? []), ...[...(Q.left ?? []), ...(Q.right ?? []), ...(Q.items ?? [])].map((c) => c.image), Q.map].map((im) => im?.src));
    memo.question = Q; saveMemo(memo);
    phase = 'question'; busy = false; timeoutDeferred = false; tfBlocked = same ? tfBlocked : null;
    ui.nextBtn.hidden = true; ui.pwZone.hidden = false; ui.net.hidden = true; ui.answers.hidden = false;
    root.classList.remove('is-urgent', 'is-frozen', 'is-next', 'is-long', 'is-resumed', 'con-pasos');
    if (window.scrollY > 4 && !same) window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    root.classList.toggle('is-double', !!Q.double);
    root.classList.toggle('is-shield', !!Q.shield);
    root.classList.toggle('es-cuenta', isDbr() && !packs[Q.packId]);              // «93 − 6» se lee en grande
    paintWindow();
    ui.layout.setMedia(Q);
    ui.card.setQuestion(cardData(Q), { animate: !first && !same });
    showWidget(Q.t);
    if (isNewFormat(Q.t)) ui.fmt.setQuestion(Q, { animate: !same, value: draft });
    else if (Q.t === 'truefalse') {
      ui.tf.reset(); applyTfBlock();
      if (!same && !reducedMotion()) [...ui.tf.children].forEach((b, i) => animate(b, [{ opacity: 0, transform: 'translateY(26px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 60 + i * 80, easing: 'spring', fill: 'backwards' }));
    } else {
      ui.grid.setOptions(Q.options ?? [], { animate: !same, images: Q.optionImages });
      for (const i of Q.eliminated ?? []) ui.grid.buttons[i]?.setState('eliminated');
    }
    for (const b of Object.values(ui.pw)) b.setActive(false);
    if (Q.double) ui.pw.double.setActive(true);
    if (Q.shield) ui.pw.shield.setActive(true);
    startClock(res);
    refreshPowerups();
    if (!same) present();
  }
  /** Enseña la pieza de respuesta que toca y devuelve cuál es. */
  function showWidget(t) {
    const w = isNewFormat(t) ? ui.fmt : t === 'truefalse' ? ui.tf : ui.grid;
    for (const x of [ui.grid, ui.tf, ui.fmt]) x.hidden = x !== w;
    ui.fmt.actions.hidden = w !== ui.fmt;
    return w;
  }
  function applyTfBlock() {
    if (tfBlocked === null || !ui) return;
    const b = ui.tf.querySelector(tfBlocked ? '.answer--true' : '.answer--false');
    if (b) { b.disabled = true; b.classList.add('is-dim'); }
  }
  function lockAnswers() { ui.grid.lock(); ui.tf.lock(); ui.fmt.lock(); }
  function unlockAnswers() { ui.grid.unlock(); ui.tf.unlock(); ui.fmt.unlock(); applyTfBlock(); }

  /** Primero el sonido y luego, si está puesta, la voz que lee la pregunta: nunca a la vez. */
  function present() {
    if (!Q.sound?.src) { speak(false); return; }
    const q = Q;
    ui.card.sound.auto().then((how) => { if (how !== 'stopped' && Q?.seq === q.seq && phase === 'question') speak(false); });
  }
  function hushAll() { listen.stop(); ctx.tts.cancel(); }

  function speak(asked) {
    if (!Q || phase === 'loading') return;
    const force = asked || (isDbr() && reads());
    if (isDbr() && !force) return;                                  // aquí manda su botón de la voz
    if (force) listen.stop();
    const says = isDbr() ? spoken : (text) => text;                // «42 − 17», dicho como se dice
    if (isNewFormat(Q.t)) { ctx.tts.speakFormat(isDbr() ? { ...Q, q: says(Q.q) } : Q, { force: !!force }); return; }
    // V/F: se lee igual con el botón que con la lectura automática (sin numerar «¿Verdadero o falso?» como opción A)
    if (Q.t === 'truefalse') { if (force || ctx.tts.enabled) ctx.tts.speak(`${says(Q.q)} ... ¿Verdadero o falso?`, force ? { force: true } : undefined); return; }
    ctx.tts.speakQuestion(says(Q.q), (Q.options ?? []).map((x) => (typeof x === 'string' ? says(x) : x)), { force: !!force, pictures: !!Q.optionImages, shapes: isDbr() });
  }

  /** «Ahora no puedo oír»: otra pregunta sin sonido, gratis y una vez por partida. De paso se pueden quitar para siempre. */
  async function cannotHear() {
    if (phase !== 'question' || busy || pwBusy || !Q?.canSkipSound) return;
    busy = true; phase = 'sending';
    const q = Q;
    ui.ring.stop(); hushAll(); lockAnswers(); ui.card.closeZoom(); refreshPowerups();
    try {
      const res = await send(() => call('post', '/games/current/no-sound', { seq: q.seq }));
      busy = false;
      if (res.finished) { adopt(res.game); endGame(res); toast.info(isHw() ? 'No quedaban más preguntas: hemos terminado aquí.' : 'Las que quedaban llevaban sonido: hemos terminado aquí.', { id: 'sonidos', icon: 'sonido-off' }); return goResults(); }
      sfx.play('whoosh');
      showQuestion(res);
      if (isHw()) toast.info('Quitada. No cuenta en tus deberes.', { id: 'sonidos', icon: 'sonido-off' });
      else toast.info('Cambiada. En esta partida no saldrán más.', { id: 'sonidos', icon: 'sonido-off', duration: 8000, action: { label: 'Quitarlas siempre', onClick: soundsOff } });
    } catch (e) {
      if (aborted(e)) return;
      if (['already_used', 'not_allowed'].includes(e.details?.reason)) toast.info(api.messageOf(e), { id: 'sonidos', icon: 'sonido-off' });
      await recover(e);
    }
  }
  function soundsOff() {
    ctx.settings.set('questionSounds', false);
    ctx.session.saveSettings();
    toast.success('Hecho. Si cambias de idea, están en Ajustes.', { id: 'sonidos' });
  }

  /** El tiempo de la pregunta ha llegado a cero. */
  function onTimeout() {
    if (phase !== 'question') return;
    if (pwBusy) { timeoutDeferred = true; return; }
    pause?.close('timeout');
    submitDone();
  }
  /** Se acabó el tiempo: en unir, ordenar y escribir cuenta lo que haya hecho; en las demás, nada. */
  const submitDone = () => submit(isNewFormat(Q?.t) ? ui.fmt.value() : null, { late: true });

  /* ------------------------------------------------------------------ */
  /* Responder                                                           */
  /* ------------------------------------------------------------------ */
  async function submit(answer, { late = false } = {}) {
    if (phase !== 'question' || busy || pwBusy || !Q) return;
    busy = true; phase = 'sending';
    const q = Q;
    if (!isTA()) ui.ring.stop();
    hushAll();
    root.classList.remove('is-urgent', 'is-frozen');
    lockAnswers();
    ui.card.closeZoom();
    refreshPowerups();
    try {
      const [res] = await Promise.all([
        send(() => call('post', '/games/current/answer', { seq: q.seq, answer })),
        answer === null || late ? null : wait(450, signal),                       // pausa dramática: la elegida late
      ]);
      busy = false;
      await applyAnswer(res, q, answer);
    } catch (e) {
      if (aborted(e)) return;
      await recover(e, { q, chosen: answer });
    }
  }

  /** Algo no ha ido como se esperaba (doble envío, pregunta que ya no es la actual, partida caducada...): se mira qué dice el servidor. */
  async function recover(e, pending) {
    busy = false;
    if (isOutdated(e)) return showNewVersion();
    const reason = e?.details?.reason;
    if (e?.status === 400 && e?.details?.field === 'answer') toast(api.messageOf(e), { type: 'warn', id: 'partida' });
    else if (e && !['already_answered', 'not_current', 'no_question', 'no_game'].includes(reason) && e.status !== 404) console.warn('[partida]', e);
    return resync(pending);
  }

  /** Vuelve a pedir el estado al servidor y se pone en el punto exacto (también tras una respuesta que no llegó de vuelta). */
  async function resync(pending) {
    let res;
    try { res = await send(getCurrent); }
    catch (e) { if (!aborted(e) && isOutdated(e)) showNewVersion(); return; }
    busy = false;
    if (!res.game) return gameGone();
    if (res.game.id !== G.id && isDbr()) return elsewhere();
    if (res.game.id !== G.id) { leaving = true; return ctx.navigate('/partida', { replace: true, force: true }); }
    adopt(res.game);
    syncHud();
    if (res.game.phase === 'question') {
      const same = Q && res.question && Q.id === res.question.id;
      showQuestion(res, { same, first: !same, keep: true });
    } else if (res.game.phase === 'feedback') {
      if (res.result && pending && res.result.seq === pending.q.seq) {
        ui.score?.set(Math.max(0, G.score - (res.result.points ?? 0)), { animate: false });   // los puntos de esta respuesta los suma applyAnswer
        await applyAnswer(res, pending.q, pending.chosen);
      }
      else showFeedbackStatic(res);
    } else if (res.game.phase === 'ready') {
      startFrom(res);
    }
  }

  /** Ha seguido estos deberes en otra pantalla: todo está guardado allí. */
  async function elsewhere() {
    phase = 'ended'; leaving = true; hushAll(); clearMemo();
    await alertDialog({ title: 'Tus deberes están guardados', message: DT.ELSEWHERE.text, hero: guideEl({ size: 110, mood: 'happy', animated: true }), okLabel: DT.ELSEWHERE.button });
    if (!signal.aborted) ctx.navigate(from, { replace: true, force: true });
  }

  /** La partida ya no existe en el servidor: o terminó (y la respuesta se perdió) o caducó por inactividad. */
  async function gameGone() {
    phase = 'ended'; leaving = true; ui?.ring.stop();
    // El recuerdo de la partida se borra cuando ya se sabe cómo acabó (endGame lo hace al guardar el final): si se recarga
    // mientras llega esa respuesta, al volver aún se sabe qué partida era y se enseñan sus resultados (endedMeanwhile).
    try {
      const last = await api.get('/games/last', { signal });
      if (last?.result?.summary?.gameId === G.id) { endGame({ game: G, ...last.result, wallet: null }); return goResults(); }
    } catch (e) { if (aborted(e)) return; }
    if (isDbr()) return elsewhere();
    clearMemo();
    await alertDialog({
      ...(isHw() ? { title: 'Tus deberes están guardados', message: 'Llevabas un buen rato sin contestar y los hemos guardado. Sigue por donde ibas cuando quieras.' }
        : { title: 'La partida se ha cerrado', message: 'Llevaba mucho rato parada y se ha guardado sola. No pasa nada: ¡empieza otra cuando quieras!' }),
      hero: guideEl({ size: 110, mood: 'sleep', animated: true }), okLabel: 'Vale',
    });
    ctx.session.refresh();
    ctx.navigate(from || '/jugar', { replace: true });
  }

  function syncHud() {
    if (!ui) return;
    ui.score?.set(G.score, { animate: false });
    ui.combo.set(G.streak, { sound: false });
    ui.hearts?.set(G.lives ?? 0, { sound: false });
    ui.boss?.setEnergy(bossEnergy());
    paintWindow();
    refreshPowerups();
  }

  /** Pinta la corrección que devuelve el servidor. */
  async function applyAnswer(res, q, chosen) {
    adopt(res.game);
    const r = res.result;
    if (!r) {                                    // contrarreloj: la respuesta llegó con el reloj agotado y no cuenta
      if (res.finished) { showVerdict(null, { text: '¡Tiempo!', at: ui.card }); endGame(res); await wait(900, signal); return goResults(); }
      return resync();
    }
    if (r.retry) return shieldRetry(res, q, chosen);

    const given = r.timedOut ? null : (r.answer ?? chosen);
    const widget = isNewFormat(q.t) ? ui.fmt : q.t === 'truefalse' ? ui.tf : ui.grid;
    const fromEl = widget === ui.fmt ? ui.fmt : q.t === 'truefalse' ? ui.tf.querySelector(given ? '.answer--true' : '.answer--false') : ui.grid.buttons[given];
    root.classList.toggle('con-pasos', isDbr() && !r.correct && !!r.steps?.lines?.length);      // los pasos ya acaban en la respuesta: el recuadro «La respuesta es» sobra
    widget.reveal({ correct: r.correctAnswer, chosen: given, ok: r.correct, near: r.near, texts: r.texts });
    ui.fmt.actions.hidden = true;
    const part = sharePart(q, r);
    root.classList.remove('is-double', 'is-shield');
    for (const b of Object.values(ui.pw)) b.setActive(false);
    markProgress(q.number, r.correct);

    if (r.correct) {
      sfx.play('correct', { combo: r.streak });
      ui.combo.set(r.streak);
      const bonus = q.double ? '¡Doble!' : r.secondChance ? '¡A la segunda!' : r.streak >= SCORING.comboStart ? `Racha ×${r.streak}` : null;
      showVerdict(true, { ...(G.assignment?.review ? { text: DT.FIX_RIGHT } : {}), points: r.points, bonus: isDbr() ? null : bonus, at: ui.card, above: isDbr(), duration: isTA() ? 600 : 1150 });
      ui.lumi.setMood(r.streak >= 5 ? 'celebrate' : 'cheer', 2200);
      if (r.streak === 5 || (r.streak > 5 && r.streak % 5 === 0)) ui.lumi.say(cheer('streak'), 1800);
      else if (currentGuide() !== 'lumi') ui.lumi.say(cheer('correct'), 1800);      // Lumi solo salta; los demás guías también lo dicen, cada cual a su manera
      ui.score?.add(r.points, { from: fromEl ?? ui.card }).then(() => ui?.score?.set(G.score));
      if (ui.boss) { ui.boss.hit(bossEnergy()); ctx.particles.sparks(ui.boss.artEl, { count: 14, color: '#FFD23F' }); }
    } else {
      if (r.timedOut && !isHw()) { if (!ringEnded) sfx.play('timeUp'); showVerdict(null, { at: ui.card, duration: isTA() ? 600 : 1150 }); }
      else {
        sfx.play('wrong'); ctx.fx.shake(ui.card, { intensity: 5 });
        // Con los pasos delante no hace falta nada más; y en los deberes, nunca encima de lo que hay que leer
        if (isDbr()) { if (!r.steps?.lines?.length) showVerdict(false, { at: ui.card, above: true, duration: 1000, text: r.near ? '¡Casi!' : cheerWrong(q.number) }); }
        else showVerdict(false, { at: ui.card, duration: isTA() ? 600 : 1150, ...(r.near ? { text: '¡Casi!' } : ['write', 'tap', 'clock', 'pay'].includes(q.t) ? { text: '¡La próxima sale!' } : part ? { text: '¡Casi!', points: r.points || null, bonus: part } : {}) });
      }
      ui.combo.set(0, { sound: false });
      ui.lumi.setMood('sad-soft', 2400);
      if (r.lifeLost && ui.hearts) {
        ui.hearts.set(G.lives ?? 0);
        if (G.lives === 1) ui.lumi.say(cheer('lastLife'), 2200); else ui.lumi.say(cheer(r.timedOut && !isHw() ? 'timeout' : 'wrong'), 2000);
      } else ui.lumi.say(cheer(r.timedOut && !isHw() ? 'timeout' : 'wrong'), 2000);
      ui.boss?.taunt();
      if (r.points > 0) ui.score?.add(r.points, { from: ui.fmt }).then(() => ui?.score?.set(G.score));     // parte bien al unir u ordenar
      else ui.score?.set(G.score, { animate: false });
    }
    ringEnded = false;

    if (isTA()) return afterAnswerTimeattack(res, r);

    if (res.finished) endGame(res);                                        // el final ya está a salvo antes de enseñar nada más
    await wait(r.correct ? 650 : 500, signal);
    phase = res.finished ? 'ended' : 'feedback';
    explain(r, q);
    if (reads() && (r.steps?.lines?.length || r.explanation)) ctx.tts.speak(isDbr() ? spoken(!r.correct && r.steps?.lines?.length ? r.steps.lines.join('. ') : r.explanation) : r.explanation, { force: true });
    notices(r);
    showNext(res.finished);
  }

  /** La explicación; tras fallar una cuenta de los deberes, además, los bloques y los pasos (§15.4). */
  function explain(r, q) {
    const again = G.assignment?.review && !r.correct, steps = isDbr() && !r.correct ? Truco(r.steps) : null;
    ui.card.showExplanation(steps ? null : r.explanation, { correct: r.correct, title: again ? DT.FIX_WRONG : G.assignment?.review ? DT.FIX_RIGHT : explainTitle(r, q, { calm: isHw() }), say: r.say, report: isTA() ? null : ReportButton({ ctx, questionId: r.reportId ?? q.id, packId: q.packId, rev: r.reportRev }) });
    if (steps) ui.card.querySelector('.qcard__explain')?.append(h('div.partida-truco', h('p.partida-truco__op', q.q, ' = ', h('b', String(r.correctAnswer ?? ''))), steps));
  }

  function notices(r) {
    if (isDbr()) {
      if (DT.isHalfway(G.assignment) && !memo.half) { memo.half = true; saveMemo(memo); toast(DT.HALFWAY, { type: 'success', icon: MODE_ICONS.homework, id: 'partida', duration: 7000 }); }
      return;
    }
    if (r.difficultyChange) {
      const up = r.difficultyChange > 0;
      toast(difficultyNotice(r.difficultyChange, G.currentDifficulty, G.mode), { type: up ? 'success' : 'info', icon: up ? 'flecha-arriba' : 'cerebro', id: 'dificultad', duration: 3200, sound: up ? 'pop' : false });
    }
    if (r.clearedFromReview) toast('¡Dominada! Esta pregunta sale de tu Repaso.', { type: 'success', icon: 'cerebro', id: 'repaso', duration: 3000, sound: 'pop' });
  }

  function showNext(finished) {
    ui.pwZone.hidden = true; ui.net.hidden = true;
    ui.nextBtn.setLabel(finished ? (isBoss() ? 'Continuar' : isDbr() ? 'Terminar' : 'Ver resultados') : 'Siguiente');
    ui.nextBtn.hidden = false;
    root.classList.add('is-next');
    fx.popIn(ui.nextBtn, { duration: 380 });
    ui.nextBtn.focus({ preventScroll: true });
    // Lo corregido se tiene que ver: cuál era la buena, por qué, y «Siguiente». Casi siempre cabe, porque la pantalla se recoge sola (css/hub.css,
    // «Pantallas bajas»); si aun así no, baja lo justo: hasta el botón o, si va pegado abajo, hasta que no tape la buena ni la explicación.
    requestAnimationFrame(() => {
      const bottom = ui?.nextBtn.parentElement;
      if (!bottom || ui.nextBtn.hidden) return;
      ui.layout.fit();
      root.classList.toggle('is-long', document.documentElement.scrollHeight > window.innerHeight + 8);   // el velo tras el botón solo hace falta si hay que desplazarse
      const box = (node) => node.getBoundingClientRect(), stuck = getComputedStyle(bottom).position === 'sticky';
      const shown = stuck ? [...root.querySelectorAll('.answer.is-correct, .qcard__explain:not([hidden])')] : [ui.nextBtn];
      // Una respuesta con dibujo aún viene deslizándose a su sitio (ui/picture.js, glide): cuenta dónde va a quedar, no dónde se pinta en ese instante
      const rest = (node) => { let y = node.offsetHeight - window.scrollY; for (let n = node; n; n = n.offsetParent) y += n.offsetTop; return y; };
      const over = Math.max(0, ...shown.map((node) => (stuck ? rest(node) : box(node).bottom))) - (stuck ? box(bottom).top - 10 : window.innerHeight - 12);      // lo oculto mide 0
      if (over > 0) window.scrollBy({ top: over, behavior: reducedMotion() ? 'auto' : 'smooth' });
    });
  }

  /** Contrarreloj: el reloj global no para, así que la corrección es breve y la siguiente pregunta llega sola. */
  async function afterAnswerTimeattack(res, r) {
    const delta = fmtDelta(r.clockDeltaMs);
    if (delta) {
      const up = r.clockDeltaMs > 0;
      const rr = ui.ring.getBoundingClientRect();
      ctx.fx.floatText(delta, { x: rr.left + rr.width / 2, y: rr.bottom + 46 }, { color: up ? '#6FE9A6' : '#FF9BB0', size: 'lg', rise: 34 });
      ui.ring.classList.remove('partida-ring--up', 'partida-ring--down'); void ui.ring.offsetWidth; ui.ring.classList.add(up ? 'partida-ring--up' : 'partida-ring--down');
    }
    notices(r);
    if (res.finished) { ui.ring.stop(); endGame(res); await wait(800, signal); return goResults(); }
    startClock(res);
    phase = 'feedback';
    await wait(r.correct ? 620 : 1250, signal);
    if (phase !== 'feedback') return;            // se abandonó o terminó mientras tanto
    if (clockOver) return finishByClock();
    showQuestion(res);
  }

  /** Fallo perdonado por el escudo: la misma pregunta sigue en juego con el tiempo completo. */
  function shieldRetry(res, q, chosen) {
    sfx.play('shield');
    showVerdict(null, { text: '¡Escudo!', bonus: 'Otra oportunidad', at: ui.card, duration: 1000 });
    ctx.particles.ring(ui.card, { color: '#5CE1FF', radius: 220, width: 10 });
    ui.lumi.setMood('surprised', 1600); ui.lumi.say(cheer('shield'), 2000);
    if (q.t === 'truefalse' && typeof chosen === 'boolean') tfBlocked = chosen;
    ringEnded = false;
    showQuestion(res, { same: true });
  }

  /* ------------------------------------------------------------------ */
  /* Siguiente pregunta                                                  */
  /* ------------------------------------------------------------------ */
  async function advance() {
    if (busy) return;
    if (phase === 'ended' && finalData) return goResults();
    if (phase !== 'feedback') return;
    busy = true;
    hushAll();
    try {
      const res = await send(() => call('post', '/games/current/next'));
      busy = false;
      if (res.finished) { adopt(res.game); endGame(res); return goResults(); }
      ui.lumi.hush();
      showQuestion(res);
    } catch (e) {
      if (aborted(e)) return;
      await recover(e);
    }
  }

  /** Reanudación en la fase «feedback»: se repinta la última corrección (con la pregunta recordada, si la hay). */
  function showFeedbackStatic(res) {
    adopt(res.game);
    phase = 'feedback'; busy = false; Q = null;
    const r = res.result;
    // la pregunta recordada en este dispositivo o, si no está (otro dispositivo, memoria borrada), la que manda el servidor
    const q = memo.question && r && memo.question.id === r.questionId ? memo.question
      : res.lastQuestion && r && res.lastQuestion.id === r.questionId ? res.lastQuestion : null;
    syncHud();
    if (!endless()) ui.progress.setCurrent(Math.min(fullTotal() - 1, Math.max(0, before() + G.answered - 1)));
    // el reloj de la pregunta no corre en la corrección: no se enseña un «0» engañoso (en contrarreloj, el reloj global)
    if (isTA()) paintClockIdle(res); else { ui.ring.set(0, 1); root.classList.add('is-resumed'); }
    if (q && r) {
      ui.layout.setMedia(q);
      ui.card.setQuestion(cardData({ ...q, double: false, shield: false, secondChance: false }), { animate: false });
      showWidget(q.t);
      if (isNewFormat(q.t)) { ui.fmt.setQuestion(q, { animate: false }); ui.fmt.reveal({ correct: r.correctAnswer, chosen: r.answer, ok: r.correct, near: r.near, texts: r.texts, animate: false }); ui.fmt.actions.hidden = true; }
      else if (q.t === 'truefalse') { ui.tf.reset(); ui.tf.reveal({ correct: r.correctAnswer, chosen: r.answer }); }
      else { ui.grid.setOptions(q.options ?? [], { animate: false, images: q.optionImages }); ui.grid.reveal({ correct: r.correctAnswer, chosen: r.answer, texts: r.texts }); }
      explain(r, q);
    } else {
      // sin la pregunta (servidor antiguo o datos que no cuadran): solo el mensaje y «Siguiente», sin botones vacíos
      ui.layout.setMedia(null);
      ui.card.setQuestion({ text: isDbr() ? DT.resumeText(G.assignment) : '¡Seguimos donde lo dejaste!', chips: modeChips() }, { animate: false });
      ui.answers.hidden = true; ui.fmt.actions.hidden = true; ui.grid.lock();
      if (r?.explanation) ui.card.showExplanation(r.explanation, { correct: r.correct, title: r.correct ? 'La última la acertaste' : 'Sobre la última pregunta', say: r.say, report: isTA() ? null : ReportButton({ ctx, questionId: r.reportId ?? r.questionId, rev: r.reportRev }) });
    }
    refreshPowerups();
    showNext(false);
  }

  /* ------------------------------------------------------------------ */
  /* Comodines                                                           */
  /* ------------------------------------------------------------------ */
  function refreshPowerups() {
    if (!ui || !G.powerups.allowed) return;
    const p = G.powerups;
    for (const [id, b] of Object.entries(ui.pw)) {
      const n = p.inventory?.[id] ?? 0;
      const why = powerupBlock(id, { game: G, question: phase === 'question' ? Q : null, busy: busy || pwBusy });
      b.setCount(n);
      b.setDisabled(!!why);
      b.title = why ?? POWERUPS[id].desc;
      b.setAttribute('aria-label', `${POWERUPS[id].name}: ${POWERUPS[id].desc} Tienes ${n}.${why ? ` Ahora no se puede usar: ${why}` : ''}`);
      ui.pwWhy[id].hidden = !why;
      ui.pwWhy[id].dataset.why = why ?? '';
    }
    [...ui.pips.children].forEach((dot, i) => dot.classList.toggle('is-on', i < p.remainingInGame));
    ui.bar.title = p.remainingInGame > 0 ? `Puedes usar ${p.remainingInGame} ${p.remainingInGame === 1 ? 'comodín más' : 'comodines más'} en esta partida (uno por pregunta).` : 'Ya has usado los 3 comodines de esta partida.';
  }
  function explainBlocked(id) {
    const why = ui.pwWhy[id].dataset.why;
    if (!why) return;
    sfx.play('error');
    fx.wiggle(ui.pw[id].parentNode);
    toast(why, { type: 'info', id: 'comodin', icon: PW_ICON[id], sound: false, duration: 2600 });
  }

  async function usePowerup(id) {
    if (phase !== 'question' || busy || pwBusy || !Q) return;
    const blocked = powerupBlock(id, { game: G, question: Q, busy: false });
    if (blocked) { toast(blocked, { type: 'info', id: 'comodin', icon: PW_ICON[id] }); return; }
    pwBusy = true;
    const q = Q;
    lockAnswers(); refreshPowerups();
    let res;
    try {
      res = await call('post', '/games/current/powerup', { powerup: id, seq: q.seq });
    } catch (e) {
      pwBusy = false;
      if (aborted(e)) return;
      const reason = e.details?.reason;
      if (e.isNetwork) toast.error('No hemos podido usar el comodín. ¡Prueba otra vez!', { id: 'comodin' });
      else if (reason !== 'time_over') toast(api.messageOf(e), { type: 'warn', id: 'comodin', icon: PW_ICON[id] });
      if (['not_current', 'no_question', 'no_game'].includes(reason) || e.status === 404) return resync();
      if (phase === 'question' && Q === q) unlockAnswers();
      refreshPowerups();
      if (timeoutDeferred) { timeoutDeferred = false; if (ui.ring.remaining <= 0) submitDone(); }
      return;
    }
    pwBusy = false;
    if (phase !== 'question' || signal.aborted) return;
    adopt(res.game);
    ui.pw[id].use();                                        // sonido y chispas propios del comodín
    const effect = res.effect ?? {};
    ui.lumi.setMood('surprised', 1200);
    if (id === 'skip') {
      sfx.play('whoosh');
      ctx.fx.floatText('¡Pregunta nueva!', ui.card, { size: 'lg', color: '#BFEFFF' });
      showQuestion(res);
      return;
    }
    Q = res.question ?? Q; memo.question = Q; saveMemo(memo);
    unlockAnswers();
    if (id === 'fifty') {
      ui.grid.eliminate(effect.eliminated ?? Q.eliminated ?? []);
      ctx.fx.floatText('50/50', ui.grid, { size: 'xl', color: '#FFD23F' });
    } else if (id === 'freeze') {
      const added = effect.addedMs ?? 10000;
      startClock(res, added);
      root.classList.add('is-frozen');
      ctx.timeout(() => root.classList.remove('is-frozen'), added + (Q.leadMs ?? 0));
      ctx.fx.flash({ color: '#9BE8FF', opacity: .3, duration: 520 });
      const rr = ui.ring.getBoundingClientRect();
      ctx.fx.floatText(fmtDelta(added), { x: rr.left + rr.width / 2, y: rr.bottom + 46 }, { size: 'lg', color: '#9BE8FF', rise: 34 });
      ui.lumi.say('¡Reloj congelado!', 1800);
    } else if (id === 'double') {
      ui.pw.double.setActive(true);
      root.classList.add('is-double');
      ui.card.setQuestion(cardData(Q), { animate: false });
      ctx.fx.floatText('×2', ui.score, { size: 'xl', color: '#FFD23F' });
      ctx.particles.sparks(ui.score.target, { color: '#FFD23F', count: 18 });
    } else if (id === 'shield') {
      ui.pw.shield.setActive(true);
      root.classList.add('is-shield');
      ui.card.setQuestion(cardData(Q), { animate: false });
      ctx.particles.ring(ui.card, { color: '#5CE1FF', radius: 240, width: 10 });
      ui.lumi.say('Si fallas, tienes otra oportunidad.', 2200);
    }
    for (const i of Q.eliminated ?? []) if (id !== 'fifty') ui.grid.buttons[i]?.setState('eliminated');
    refreshPowerups();
    if (timeoutDeferred) { timeoutDeferred = false; if (ui.ring.remaining <= 0 && !ui.ring.classList.contains('is-frozen')) submitDone(); }
  }

  /* ------------------------------------------------------------------ */
  /* Contrarreloj: el reloj global llega a cero                          */
  /* ------------------------------------------------------------------ */
  function onClockOver() {
    if (phase === 'ended' || phase === 'loading') return;
    clockOver = true;
    pause?.close('timeout');
    if (busy || pwBusy) return;                  // la petición en vuelo decidirá (el servidor ya sabe que no hay tiempo)
    if (phase === 'question' || phase === 'feedback') finishByClock();
  }
  async function finishByClock() {
    if (phase === 'ended') return;
    phase = 'ended'; busy = true;
    lockAnswers(); refreshPowerups();
    hushAll(); ui.card.closeZoom();
    showVerdict(null, { text: '¡Tiempo!', at: ui.card, duration: 1100 });
    ui.lumi.setMood('cheer', 2000);
    try {
      const [res] = await Promise.all([send(() => call('post', '/games/current/finish')), wait(900, signal)]);
      busy = false;
      endGame(res);
      goResults();
    } catch (e) {
      if (aborted(e)) return;
      busy = false;
      gameGone();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Pausa, abandono y salida                                            */
  /* ------------------------------------------------------------------ */
  const abandonText = () => {
    if (G.mode === 'daily') return 'Si la dejas ahora, el reto de hoy cuenta como jugado y te quedas sin su premio.';
    if (G.trial) return 'Si la dejas ahora, la prueba de hoy se da por usada.';
    if (G.mode === 'adventure') return 'Si la dejas ahora, este nivel no cuenta y no ganas monedas ni estrellas.';
    return 'Si la dejas ahora, te quedas sin las monedas y los puntos de esta partida.';
  };

  /** Aviso al salir. Los deberes no se pierden: se dejan para luego. */
  const leaveDialog = (o) => confirmDialog(isDbr()
    ? { title: '¿Lo dejamos para luego?', message: DT.PAUSE.text, confirmLabel: DT.PAUSE.leave, cancelLabel: 'Seguir ahora', hero: guideEl({ size: 100, mood: 'happy', animated: true }) }
    : isHw()
    ? {
      title: '¿Lo dejamos para luego?', message: `Tus respuestas ya están guardadas. Cuando vuelvas, seguirás por la pregunta ${Math.min(fullTotal(), before() + G.answered + 1)} de ${fullTotal()}.`,
      confirmLabel: 'Dejarlo para luego', cancelLabel: 'Seguir ahora', hero: guideEl({ size: 100, mood: 'happy', animated: true }),
    }
    : {
      title: o.title, message: abandonText() + (clockRunning() ? ' (El reloj sigue corriendo mientras lo piensas.)' : ''),
      confirmLabel: o.confirmLabel, cancelLabel: 'Seguir jugando', danger: true, hero: guideEl({ size: 100, mood: 'sad-soft', animated: true }),
    });
  const savedToast = () => toast(isDbr() ? DT.SAVED : 'Deberes guardados. Sigue cuando quieras en «Mis clases».', { type: 'success', icon: MODE_ICONS.homework, id: 'partida' });

  async function openPauseMenu() {
    if (!ui || pause || guardOpen || phase === 'loading' || phase === 'intro') return;
    if (phase === 'ended') { if (finalData) goResults(); return; }
    pause = openPause(ctx, {
      running: clockRunning, remaining: () => ui.ring.remaining, timeattack: isTA(), homework: isHw(), calm: isDbr() ? DT.PAUSE : null,
      canFinish: !!G.canFinish && G.answered > 0,
    });
    const choice = await pause.closed;
    pause = null;
    if (signal.aborted) return;
    if (choice === 'abandon') askAbandon();
    else if (choice === 'finish') cashOut();
    else if (phase === 'feedback' && !ui.nextBtn.hidden) ui.nextBtn.focus({ preventScroll: true });
  }

  async function askAbandon() {
    if (phase === 'ended') return;
    // en los deberes el propio menú ya ha dicho que se guardan: no se pregunta dos veces
    const ok = isHw() || await leaveDialog({ title: '¿Abandonar la partida?', confirmLabel: 'Abandonar' });
    if (!ok || signal.aborted || phase === 'ended') return;
    await closeGame('/games/current/abandon');
  }

  /** Contrarreloj y supervivencia: terminar ya, cobrando lo ganado. */
  async function cashOut() {
    if (phase === 'ended' || !G.canFinish) return;
    await closeGame('/games/current/finish');
  }

  async function closeGame(path) {
    const prevPhase = phase;
    phase = 'ended'; ui.ring.stop(); hushAll(); lockAnswers();
    root.classList.remove('is-urgent', 'is-frozen');
    try {
      const res = await send(() => call('post', path, path.endsWith('/abandon') ? { views: VIEWS_VERSION } : undefined));
      endGame(res);
      goResults({ skipScene: true });
    } catch (e) {
      if (aborted(e)) return;
      if (e.status === 404) return gameGone();
      phase = prevPhase;
      toast.error(api.messageOf(e), { id: 'partida' });
      resync();
    }
  }

  ctx.setLeaveGuard(async () => {
    if (leaving || phase === 'loading' || !G || !ctx.session.authed) return true;
    if (guardOpen) return false;
    guardOpen = true;
    pause?.close('resume');
    const ok = await leaveDialog({ title: '¿Salir de la partida?', confirmLabel: 'Salir' });
    guardOpen = false;
    if (!ok) return false;
    if (phase !== 'ended') {
      phase = 'ended'; ui?.ring.stop();
      try { await api.post('/games/current/abandon', { gameId: G.id, views: VIEWS_VERSION }, { timeout: 6000 }); if (isHw()) savedToast(); }
      catch (e) { if (e?.isNetwork) toast('Sin conexión: la partida se cerrará sola dentro de un rato.', { type: 'warn', id: 'partida' }); }
    }
    leaving = true; clearMemo();
    ctx.session.refresh();
    return true;
  });

  /* ------------------------------------------------------------------ */
  /* Final                                                               */
  /* ------------------------------------------------------------------ */
  /** Guarda el final en cuanto llega (así no se pierde aunque se cierre la pestaña) y deja salir sin preguntar. */
  function endGame(res) {
    if (finalData) return;
    finalData = { game: res.game ?? G, summary: res.summary, rewards: res.rewards, wallet: res.wallet ?? null };
    phase = 'ended'; leaving = true;
    ui?.ring.stop();
    clearMemo();
    if (isDbr() || finalData.summary?.assignment) {
      const { assignment: finish, answers } = finalData.summary ?? {}, a = G?.assignment;
      const uid = ctx.session.me?.id ?? null;
      if (finish && !finalData.summary.abandoned) putFinish({ uid, finish, kind: a?.kind ?? 'questions', label: a?.label ?? '', review: !!(a?.review ?? body?.review), answers: answers ?? [], words: [], rewards: finalData.rewards, wallet: finalData.wallet });
      return;
    }
    setLastResult({ ...finalData, from, body, uid: ctx.session.me?.id ?? null });
  }

  let going = false;
  async function goResults({ skipScene = false } = {}) {
    if (going || !finalData) return;
    going = true;
    pause?.close('resume');
    const s = finalData.summary;
    if (isDbr() || s?.assignment) {                                          // al camino: con el fin de la parada, o tal cual si se deja para luego
      const id = s?.assignment?.id ?? G.assignment.id, over = s?.assignment && !s.abandoned;
      if (!over) savedToast();
      ctx.session.refresh();
      return ctx.navigate(`/deberes/${id}`, { replace: true, force: true, query: over ? { fin: 1 } : undefined });
    }
    if (s?.homework && !s.homework.finished && !s.answers?.length) {        // salió sin contestar nada: no hay resultados que enseñar
      setLastResult(null); savedToast(); ctx.session.refresh();
      return ctx.navigate('/mis-clases', { replace: true });
    }
    if (ui && isBoss() && !skipScene && s && !s.abandoned && s.counted) {
      const won = !!s.adventure?.passed;
      if (won) ui.boss?.defeat();
      await bossOutro(ctx, { host: root, pack: mainPack(), won, summary: s });
      if (signal.aborted) return;
      setLastResult({ ...finalData, from, body, uid: ctx.session.me?.id ?? null, celebrated: won });
    }
    ctx.navigate('/resultados', { replace: true });
  }

  /* ------------------------------------------------------------------ */
  /* Teclado                                                             */
  /* ------------------------------------------------------------------ */
  const nextKey = () => {
    if (!ui || ui.nextBtn.hidden) return false;
    const a = document.activeElement;
    if (a && a !== ui.nextBtn && a.closest?.('button, a, input, [role="button"]') && root.contains(a) && !a.disabled) return false;   // esa tecla es para lo que tiene el foco
    if (a === ui.nextBtn) return false;                                    // el propio botón ya responde a Intro / Espacio
    ui.nextBtn.press();
    return true;
  };
  // Los atajos se registran en onShow (ya con la pantalla puesta): ctx.keys los cuelga de la capa de teclado activa y, si
  // se llega aquí con un modal de la pantalla anterior aún abierto, se irían con él al cerrarse.
  const bindKeys = () => ctx.keys({ Enter: nextKey, ' ': nextKey, Escape: () => { openPauseMenu(); },
    p: () => { if (phase === 'question' && Q?.t === 'write') return false; openPauseMenu(); return true; } });     // al escribir una palabra, la «p» es una letra
  let offKeys = bindKeys();        // ya durante la transición de entrada; en onShow se vuelven a colgar de la capa buena

  // al volver a la pestaña, el reloj se vuelve a poner en hora con el servidor (los temporizadores del navegador se duermen)
  ctx.on(document, 'visibilitychange', () => {
    if (document.hidden || !ui || busy || pwBusy || isHw()) return;
    if (phase === 'question' && !ui.ring.classList.contains('is-frozen')) resync();
  });

  // deberes nuevos: «en cuanto vuelva, seguimos», sin que haya que tocar nada
  ctx.on(window, 'online', () => { if (isDbr()) netRetry?.(); });
  ctx.interval(() => { if (isDbr() && navigator.onLine !== false) netRetry?.(); }, 7000);

  load();
  return {
    el: root,
    onShow() {
      shown = true; resolveShown();
      if (handed) handed.onShow();
      else if (!handing) { offKeys?.(); offKeys = bindKeys(); }
    },
    destroy() { ui?.ring.destroy?.(); },
  };
}

void fmtNumber;
