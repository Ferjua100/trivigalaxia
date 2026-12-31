// TriviGalaxia — SALA online · la PARTIDA desde el lado del jugador (fases countdown, question, reveal, scoreboard).
//
//   GameScreen(env) → { el, update(snap, prev), hold() (el juego se está actualizando), onEmote(msg), onAnswered(msg), onShow(), destroy() }
//   env: { ctx, rc, code, guest, memo (memoria de la partida, mutable), saveMemo(), exit(), duel? }
//   env.duel: un duelo del modo torneo (views/torneo-sala/duelo.js; docs/TORNEO.md §12). Cambia la cabecera, el pie y lo que se dice al corregir, no
//     hay cuenta atrás, clasificación ni final, y las respuestas van en el orden que diga order(). Sin él, todo es como siempre.
//
// El servidor manda: cada instantánea se pinta entera (se puede recargar la página en cualquier fase). Lo único que
// decide el cliente es la animación: «en vivo» (venimos de la fase anterior) o «restaurado» (recarga / reconexión).

import { h, mount, animate, fx, reducedMotion, fmtNumber, wait } from '/js/core/dom.js';
import {
  GameLayout, GameHud, QuestionProgress, ScoreCounter, PowerupBar, PowerupButton, showVerdict, QuestionCard, AnswerGrid, TrueFalse, preloadPictures,
  TimerRing, ComboMeter, Button, IconButton, toast, FormatBoard, NewVersion, isNewFormat, knowsQuestion, withTexts,
} from '/js/ui/index.js';
import { createGuide, planetEl, guideEl, icon } from '/js/art/index.js';
import { perchGuide } from '/js/ui/guides.js';
import { explainTitle, sharePart } from '/js/views/partida/textos.js';
import { line } from '/js/art/guias/frases/index.js';      // Lumi, en el online, no dice nada: solo salta
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { listen } from '/js/core/listen.js';
import { RankList, PhaseBar, UPDATING, backText, roomTray, seatAvatar } from './comun.js';
import { RankBadge } from '/js/ui/rank.js';
import { isHands } from '/shared/hands.js';

const MANY = 8;          // con más jugadores (modo clase) la lista enseña los 5 primeros y a ti

export function GameScreen(env) {
  const { ctx, rc, memo } = env;
  const sfx = ctx.sfx;
  const meId = rc.you?.id;
  let destroyed = false;
  let shownIndex = -1;        // pregunta pintada
  let revealedIndex = -1;     // corrección pintada
  let boardIndex = -1;        // clasificación pintada
  let lastPhase = null;
  let kind = null;            // 'multiple' | 'truefalse' | 'format' (unir, ordenar, escribir, tocar el mapa, poner el reloj y pagar)
  let sent = null;            // lo enviado en una pregunta de unir, ordenar o escribir
  let timeUpLocal = false;
  let byClock = false;        // `sent` se envió solo, al acabarse el tiempo
  let lost = false;           // se contestó justo cuando el juego se paraba para actualizarse: se manda otra vez al seguir
  let restoring = false;
  let sending = false;
  let lateIndex = -1;         // pregunta en la que entré tarde (modo clase): se mira, no se contesta
  let eliminatedFor = -1;
  let clockKey = '';
  let pwBusy = false;
  let oldPlaces = new Map();
  const timers = new Set();
  let shown;
  const onScreen = new Promise((resolve) => { shown = resolve; });      // la llama onShow()
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!destroyed) fn(); }, ms); timers.add(t); return t; };

  const room0 = rc.room;
  const duel = env.duel ?? null;
  const inClass = room0?.mode === 'class';      // en clase, los sonidos salen de la pizarra (docs/SONIDO.md §3)
  const total0 = room0?.round?.total ?? room0?.config.questionCount ?? 10;
  const memoResults = (total) => Array.from({ length: total }, (_, i) => memo.items[i]?.correct ?? undefined);
  const mePlayer = (room) => room.players.find((p) => p.id === meId);
  // modo clase: en la clasificación de cada alumno solo se ve si acertó él (no se señala a los compañeros) [equipo clase]
  const shownReveal = (rev) => (rev && rc.room?.mode === 'class' ? { ...rev, results: rev.results.filter((x) => x.playerId === meId) } : rev);

  /* ---------- cabecera ---------- */
  const exitBtn = IconButton({ icon: 'salir', label: 'Salir de la partida', size: 'sm', round: true, variant: 'secondary', dataset: { act: 'salir' }, onClick: () => env.exit() });
  const progress = QuestionProgress({ total: total0, index: Math.max(0, room0?.round?.index ?? 0), results: memoResults(total0) });
  const ring = TimerRing({ size: duel?.ringSize ?? '5.6rem', warnAt: 5, sound: true, onEnd: onTimeEnd });
  const combo = ComboMeter({ value: 0 });
  const score = ScoreCounter({ value: mePlayer(room0)?.score ?? 0 });
  combo.set(mePlayer(room0)?.streak ?? 0, { sound: false });
  const hud = duel ? duel.hud(ring) : GameHud({ left: [exitBtn, progress], center: ring, right: [combo, score] });

  /* ---------- pregunta y respuestas ---------- */
  const packOf = (id) => (duel ? duel.pack(id, rc.room) : (rc.room?.config.packs ?? []).find((p) => p.id === id));
  const qData = (q) => { const p = packOf(q.packId); return { text: q.q, image: q.image, category: p?.name ?? null, categoryIcon: p ? planetEl(p, { size: 30, animated: false }) : null, difficulty: q.d, sound: q.sound, soundTimed: () => ring.waitMs, soundTyping: q.t === 'write', soundRemote: inClass, soundId: rc.room?.round?.index }; };
  const card = QuestionCard({ text: '', onSpeak: () => { const q = rc.room?.round?.question; if (q) { listen.stop(); speak(q, { force: true }); } } });
  let turn = 0;               // solo vale la última vez
  /** Primero el sonido y luego, si está puesta, la voz que lee la pregunta: nunca a la vez. Ya en pantalla: al entrar, el router calla lo que suene. */
  async function present(q, index) {
    const mine = ++turn;
    const here = () => !destroyed && mine === turn && shownIndex === index && revealedIndex !== index && chosenNow() == null;
    await onScreen;
    if (q.sound?.src && !inClass) { if (here() && await card.sound.auto() !== 'stopped' && here()) speak(q); return; }
    // en clase suena en la pizarra: se lee cuando el sonido ha acabado allí (y aquí, si lo está oyendo)
    while (here() && (rc.room?.paused || rc.updating || listen.playing || rc.remaining(rc.room?.round?.startedAt) > 0)) await wait(250);
    if (here()) speak(q);
  }
  const hushAll = () => { listen.stop(); ctx.tts.cancel?.(); };
  const speak = (q, opts) => (isNewFormat(q.t) ? ctx.tts.speakFormat(q, opts) : ctx.tts.speakQuestion(q.q, inOrder(q.options) ?? ['Verdadero', 'Falso'], { ...opts, pictures: !!q.optionImages }));
  // en un duelo, cada pantalla tiene las respuestas en su orden: `order[sitio]` es el índice de siempre, que es el que se manda y el que se guarda
  let order = null;
  const inOrder = (list) => (order && list ? order.map((i) => list[i]) : list);
  const toIndex = (place) => (order && place != null ? order[place] : place), toPlace = (index) => (order && index != null ? order.indexOf(index) : index);
  const grid = AnswerGrid({ options: [], onSelect: (place) => submit(toIndex(place)) });
  const tf = TrueFalse({ onSelect: (v) => { if (!restoring) submit(v); } });
  // `draft`: lo hecho hasta ahora, para seguir igual si se recarga la página (como en la partida individual)
  const fmt = FormatBoard({ onSelect: (v) => submit(v), onChange: (v) => { const r = rc.room?.round; memo.draft = r && v !== null ? { index: r.index, id: r.question.id, value: v } : null; env.saveMemo(); } });
  tf.hidden = true; fmt.hidden = true; fmt.actions.hidden = true;
  const play = h('div.sala-play', card, h('div.sala-answers', grid, tf, fmt));

  /* ---------- clasificación ---------- */
  const rank = RankList({ meId, variant: 'side', label: 'Clasificación en vivo', tap: (id) => emotes.tap(id) });
  const teamChip = h('p.sala-rankbox__team'); teamChip.hidden = true;
  const answeredInfo = h('p.sala-rankbox__count', { aria: { hidden: 'true' } }); answeredInfo.hidden = true;
  const rankBox = h('aside.sala-rankbox', { aria: { label: 'Clasificación' } }, h('h2.sala-rankbox__title', icon('ranking', { size: 22 }), 'Clasificación'), teamChip, rank, answeredInfo);
  const boardRank = RankList({ meId, variant: 'board', label: 'Clasificación' });
  const boardSub = h('p.sala-board__sub');
  const teamsEl = h('ul.sala-teams'); teamsEl.hidden = true;
  const boardEl = h('div.sala-board', { role: 'region', aria: { label: 'Clasificación' } }, h('h2.sala-board__title', icon('ranking', { size: 34 }), 'Clasificación'), boardSub, teamsEl, boardRank);
  boardEl.hidden = true;

  /* ---------- pie ---------- */
  const status = h('p.sala-status', { role: 'status', aria: { live: 'polite' } });
  const phaseBar = PhaseBar({}); phaseBar.hidden = true;
  const pwButtons = new Map();
  let pwBar = null;
  if (rc.you?.powerups) {
    for (const id of rc.you.powerups.allowed ?? []) pwButtons.set(id, PowerupButton({ id, count: rc.you.powerups.inventory?.[id] ?? 0, onUse: usePower }));
    pwBar = PowerupBar({ items: [...pwButtons.values()], class: 'sala-pw' });
  }
  const anchorOf = (id) => (duel ? duel.anchorOf(id) : boardEl.hidden ? rank.anchorOf(id) : boardRank.anchorOf(id) ?? rank.anchorOf(id));
  const emotes = roomTray(rc, { variant: 'compact', anchor: anchorOf, avoid: '.qcard, .sala-answers > *, .timer-ring, .tor-hud, .sala-statusbox', soft: '.sala-rank__row, .sala-board__title, .ghud__right > *', quiet: () => inClass || Boolean(rc.room?.round?.question?.sound) }), tray = rc.room?.config.emotes ? emotes.el : null;
  if (duel && tray) duel.foot.append(tray);      // en un duelo, los emoticonos van en la fila de «Salir»: así no ocupan otra
  const lumi = duel ? { el: null, setMood() {}, say() {}, destroy() {} } : createGuide({ size: 150, mood: 'idle', bubble: 'top' });

  const layout = GameLayout({
    hud, main: duel ? [play] : [rankBox, play, boardEl],
    bottom: [fmt.actions, ...(duel ? [duel.foot] : [pwBar, h('div.sala-statusbox', status, phaseBar)]), duel ? null : tray].filter(Boolean),
    side: lumi.el, class: ['sala sala-game is-waiting', duel?.class],
  });
  if (!duel) perchGuide(ctx, lumi, card, layout.side);

  // La clasificación en vivo se coloca según el hueco REAL a la derecha de la columna de juego (en rem, así vale con
  // «texto grande» y con cualquier zoom): panel con nombres · columna mínima · tira encima de la pregunta.
  function fitRank() {
    if (duel || !layout.isConnected) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const free = (layout.getBoundingClientRect().right - layout.col.getBoundingClientRect().right) / rem;
    const tier = free >= 15.6 ? 'panel' : free >= 6.8 ? 'mini' : 'strip';
    if (layout.dataset.rank !== tier) layout.dataset.rank = tier;
    layout.style.setProperty('--rank-w', `${Math.min(19, Math.max(14, free - 2.6)).toFixed(1)}rem`);   // con hueco de sobra (pizarra, 1080p) caben los nombres enteros
  }
  const rankObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(fitRank) : null;
  rankObserver?.observe(layout);

  /* ================================================================ */
  /* cuenta atrás                                                      */
  /* ================================================================ */
  let cd = null;
  function paintCountdown(room) {
    if (!cd) {
      const many = room.players.length > MANY;
      const title = room.mode === 'quick' ? '¡Rivales encontrados!' : room.mode === 'class' ? '¡Atentos, que empieza!' : '¡Empieza la partida!';
      const num = h('div.sala-cd__num', { aria: { live: 'assertive' } });
      const el = h('div.sala-cd', { role: 'status' },
        h('h2.sala-cd__title', title),
        many
          ? h('p.sala-cd__many', `${room.players.length} jugadores`)
          : h('ul.sala-cd__players', room.players.map((p, i) => h('li.sala-cd__player', { class: { 'is-me': p.id === meId }, style: { '--i': i } },
            h('span.sala-cd__avatar', seatAvatar(p, null, { animated: p.id === meId }), RankBadge(p.level, { pin: true })), h('span.sala-cd__name', p.name ?? ''), p.id === meId ? h('span.chip', 'Tú') : null))),
        num,
        h('p.sala-cd__hint', `${room.round?.total ?? room.config.questionCount} preguntas · ${room.config.seconds} s para cada una`));
      layout.append(el);
      cd = { el, num, last: null, timer: 0 };
      if (!reducedMotion()) fx.stagger([...el.querySelectorAll('.sala-cd__player')], { step: 90 });
      const tick = () => {
        const r = rc.room;
        if (!cd || !r || r.phase !== 'countdown' || r.paused || rc.updating) return;
        const steps = r.mode === 'quick' ? 5 : 3;
        const unit = Math.max(1, (r.phaseDurationMs ?? 3000) / steps);
        const n = Math.ceil(rc.remaining(r.phaseEndsAt) / unit);
        if (n === cd.last) return;
        cd.last = n;
        if (n >= 1 && n <= 3) {
          cd.num.textContent = String(n);
          sfx.play('countdown', { n });
          animate(cd.num, [{ opacity: 0, transform: 'scale(2) rotate(-8deg)' }, { opacity: 1, transform: 'scale(.92) rotate(2deg)', offset: .4 }, { opacity: 1, transform: 'scale(1)' }], { duration: 320, easing: 'out', fill: 'none' });
        } else if (n > 3) cd.num.textContent = '';
      };
      cd.timer = setInterval(tick, 60);
      tick();
    }
  }
  function hideCountdown(go) {
    if (!cd) return;
    const c = cd; cd = null;
    clearInterval(c.timer);
    if (!go) { c.el.remove(); return; }
    c.num.textContent = '¡YA!'; c.num.classList.add('is-go');
    sfx.play('countdown', { n: 0 });
    animate(c.el, [{ opacity: 1 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 520, easing: 'linear' }).finished.then(() => c.el.remove());
  }

  /* ================================================================ */
  /* pausa (la del profe, y la de una actualización en cualquier modo)  */
  /* ================================================================ */
  let pauseEl = null;
  let pauseTimer = 0;
  let cut = null;             // pregunta cuyo sonido cortó la pausa (o que llegó ya en pausa): al seguir suena otra vez
  let unread = null;          // pregunta que la voz estaba leyendo cuando la cortó la pausa
  /** Por qué está todo parado: { title, text, resumesAt?, exit? }, o null si no lo está. */
  function pauseInfo(room) {
    if (rc.updating) {
      const slow = Date.now() - rc.updating.since >= UPDATING.slowMs;
      return { title: UPDATING.title, text: slow ? UPDATING.slow : UPDATING.text, exit: slow };
    }
    if (!room.paused) return null;
    if (room.pausedReason !== 'server_restarted') return { title: 'Pausa', text: room.pausedReason === 'host_disconnected' ? 'Tu profe vuelve enseguida. ¡No te vayas!' : 'Tu profe ha parado un momento. Mira la pizarra.' };
    const title = '¡Ya estamos otra vez!';
    if (room.mode === 'class') return { title, text: room.host?.connected === false ? 'El juego se ha actualizado. Esperamos a que vuelva tu profe.' : 'El juego se ha actualizado. Tu profe seguirá enseguida: mira la pizarra.' };
    return { title, text: `El juego se ha actualizado. ${room.restart ? `${backText(room.restart)} jugadores.` : ''}`, resumesAt: room.restart?.resumesAt };
  }
  function paintPause(room) {
    const info = pauseInfo(room);
    if (!info) {
      if (!pauseEl) return;
      const p = pauseEl.el; pauseEl = null;
      clearInterval(pauseTimer);
      const r = room.round;
      if (!inClass && r?.question && room.phase === 'question' && (cut === r.index || (r.leadMs > 0 && rc.remaining(r.startedAt) > 0))) present(r.question, r.index);
      else if (r?.question && room.phase === 'question' && unread === r.index && chosenNow() == null) { if (inClass) present(r.question, r.index); else speak(r.question); }
      cut = unread = null;
      card.inert = false;
      animate(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).finished.then(() => p.remove());
      if (room.phase === 'question' && !rc.you?.answered && !timeUpLocal && chosenNow() == null) { grid.unlock(); tf.unlock(); fmt.unlock(); }
      return;
    }
    if (!pauseEl) {
      const title = h('h2.sala-pause__title'), text = h('p.sala-pause__text');
      const count = h('p.sala-pause__count', { aria: { hidden: 'true' } });
      const exit = Button({ label: 'Salir', icon: 'salir', variant: 'secondary', size: 'md', dataset: { act: 'salir-pausa' }, onClick: () => env.exit() });
      const el = h('div.sala-pause', { role: 'status' }, guideEl({ size: 150, mood: 'sleep', animated: true }), title, text, count, exit);
      pauseEl = { el, title, text, count, exit, resumesAt: null };
      pauseTimer = setInterval(tickPause, 250);
      if (!duel) { layout.append(el); fx.fadeIn(el); }      // la pausa del torneo la pinta su sala; aquí solo se para todo
      if (listen.playing || card.sound.state === 'loading') cut = room.round?.index ?? null;
      else if (ctx.tts.speaking) unread = room.round?.index ?? null;
      hushAll();
      card.inert = true;      // tapada: que la tecla O no la haga sonar
      lockAnswers();
    }
    if (pauseEl.title.textContent !== info.title) pauseEl.title.textContent = info.title;
    if (pauseEl.text.textContent !== info.text) pauseEl.text.textContent = info.text;
    pauseEl.exit.hidden = !info.exit;
    pauseEl.resumesAt = info.resumesAt ?? null;
    tickPause();
  }
  function tickPause() {
    if (!pauseEl) return;
    const { count, resumesAt } = pauseEl;
    count.hidden = resumesAt == null;
    if (resumesAt == null) return;
    const left = Math.ceil(rc.remaining(resumesAt) / 1000);
    const text = left > 0 ? `Seguimos en ${left} s, o en cuanto estéis todos.` : '¡Seguimos enseguida!';
    if (count.textContent !== text) count.textContent = text;
  }
  /** El juego se está actualizando: relojes parados y respuestas quietas (con lo hecho a medias) hasta que vuelva la sala. */
  function hold() {
    const { room } = rc.snapshot ?? {};
    if (destroyed || !room) return;
    ring.stop(); phaseBar.stop();
    clockKey = ''; phaseKey = '';
    paintPause(room);
    paintPowerups(rc.snapshot);
    later(() => { if (rc.updating) paintPause(room); }, UPDATING.slowMs - (Date.now() - rc.updating.since) + 50);
  }

  /* ================================================================ */
  /* pregunta                                                          */
  /* ================================================================ */
  function setAnswers(q, anim, value = null) {
    kind = isNewFormat(q.t) ? 'format' : q.t === 'truefalse' ? 'truefalse' : 'multiple';
    grid.hidden = kind !== 'multiple'; tf.hidden = kind !== 'truefalse';
    fmt.hidden = fmt.actions.hidden = kind !== 'format'; fmt.actions.classList.remove('is-done');
    sent = null; lost = false; byClock = false;
    if (kind === 'format') fmt.setQuestion(q, { animate: anim, value });
    else if (kind === 'multiple') { order = duel?.order(q) ?? null; grid.setOptions(inOrder(q.options) ?? [], { animate: anim, images: inOrder(q.optionImages) }); }
    else { tf.reset(); if (anim) fx.popIn(tf); }
  }
  const chosenNow = () => (kind === 'format' ? sent : kind === 'truefalse' ? tf.chosen : toIndex(grid.chosen));
  function restoreChoice(answer) {
    if (answer == null) return;
    if (kind === 'format') { sent = answer; fmt.setValue(answer); fmt.lock(); fmt.actions.classList.add('is-done'); }
    else if (kind === 'multiple') grid.select(toPlace(answer));
    else if (typeof answer === 'boolean' && tf.chosen === null) { restoring = true; try { tf.press(answer); } finally { restoring = false; } }
  }
  function lockAnswers() { grid.lock(); tf.lock(); fmt.lock(); }

  function paintQuestion(s, { silent = false } = {}) {
    const { room, you } = s;
    const r = room.round; if (!r) return;
    const q = r.question;
    if (!knowsQuestion(q)) { newVersion(); return; }
    const fresh = r.index !== shownIndex;
    if (fresh) {
      const anim = !silent && (shownIndex !== -1 || lastPhase === 'countdown');
      shownIndex = r.index; timeUpLocal = false; sending = false; clockKey = ''; eliminatedFor = -1;
      layout.classList.remove('is-waiting');
      boardEl.hidden = true; play.hidden = false; layout.classList.remove('is-board');
      if (progress.total !== r.total) progress.reset({ total: r.total, index: r.index, results: memoResults(r.total) }); else progress.setCurrent(r.index);
      card.hideExplanation?.();
      layout.setMedia(q);
      card.setQuestion(qData(q), { animate: anim });
      const { draft } = memo;
      setAnswers(q, anim, draft?.index === r.index && draft.id === q.id && !you.answered ? draft.value : null);
      phaseBar.hidden = true; phaseBar.stop();
      if (!silent) { lumi.setMood('idle'); if (!inClass && (room.paused || rc.updating)) cut = r.index; else present(q, r.index); }
      // entré con la pregunta ya empezada y sin hora límite propia: la veo, contesto desde la siguiente
      if (you.deadline == null && room.phase === 'question' && !(duel && (room.paused || you.answered))) lateIndex = r.index;
      if (!silent) duel?.asked(card);
    }
    if (room.phase !== 'question') return;
    if (!duel) oldPlaces = new Map(room.players.map((p) => [p.id, p.place]));
    if (kind === 'multiple' && you.powerups?.removed?.length && eliminatedFor !== r.index) { eliminatedFor = r.index; grid.eliminate(you.powerups.removed); }
    if (you.answered && chosenNow() == null) restoreChoice(you.answer);
    if (lateIndex === r.index || room.paused) lockAnswers();
    if (room.pausedReason === 'server_restarted' && !you.answered) missedAnswer();
    syncClock(s);
    paintStatus(s);
  }

  /** Tras una actualización el servidor no tiene mi respuesta. Si la había enviado, se manda otra vez al seguir; si solo se
   *  me había acabado el tiempo, hay unos segundos más: se sigue con lo que estuviera a medias. */
  function missedAnswer() {
    sending = false; timeUpLocal = false;
    if (byClock) { byClock = false; sent = null; fmt.actions.classList.remove('is-done'); }
    lost = chosenNow() != null;
  }

  /** Pregunta de un tipo que esta versión del juego no conoce: a recargar (el sitio en la sala se guarda). */
  function newVersion() {
    ring.stop();
    layout.replaceChildren(NewVersion({ text: 'Recarga la página para seguir jugando. Tu sitio está guardado.' }));
    destroyed = true;
  }

  function syncClock(s) {
    const { room, you } = s;
    const r = room.round;
    const frozenUntil = you.powerups?.frozenUntil ?? 0;
    const key = [r.index, you.deadline, room.paused, you.answered, frozenUntil].join('|');
    if (key === clockKey) return;
    clockKey = key;
    const total = r.durationMs ?? room.phaseDurationMs, end = r.endsAt ?? room.phaseEndsAt;
    if (room.paused) { ring.set(Math.min(total, Math.max(0, (room.pauseRemainingMs ?? 0) - 500)), total); return; }
    if (you.answered) { if (ring.running) ring.stop(); else ring.set(Math.min(total, rc.remaining(you.deadline ?? end)), total); return; }
    const deadline = you.deadline ?? end;
    // mientras suena, el anillo espera quieto (y «Congelar» no gasta nada)
    if (r.leadMs > 0 && r.startedAt - rc.serverNow() > 80) { ring.start(total, { endsAt: rc.toLocal(deadline), hold: total }); return; }
    const frozenLeft = frozenUntil ? frozenUntil - rc.serverNow() : 0;
    if (frozenLeft > 80) { ring.start(total, { endsAt: rc.toLocal(deadline) - frozenLeft }); ring.freeze(frozenLeft); }
    else if (rc.remaining(deadline) <= 0) { ring.set(0, total); if (!timeUpLocal) onTimeEnd(true); }
    else ring.start(total, { endsAt: rc.toLocal(deadline) });
  }

  function onTimeEnd(quiet) {
    const s = rc.snapshot;
    if (destroyed || !s || s.room.phase !== 'question' || s.room.paused || rc.updating) return;
    timeUpLocal = true;
    card.closeZoom();
    if (chosenNow() == null) {
      lockAnswers();
      // unir, ordenar y escribir: cuenta lo que haya hecho (el servidor espera medio segundo más)
      const done = kind === 'format' && lateIndex !== s.room.round.index ? fmt.value() : null;
      if (done != null) { submit(done); byClock = true; return; }
    }
    paintStatus(s);
    paintPowerups(s);
    if (!quiet && chosenNow() == null) lumi.setMood('surprised', 1500);
  }

  function paintStatus(s) {
    const { room, you } = s;
    const r = room.round;
    if (duel) { duel.paint(s, { sending, timeUp: timeUpLocal, late: lateIndex === r?.index }); return; }
    if (room.phase !== 'question' || !r) return;
    const count = r.playerCount > 1 ? ` Han contestado ${r.answeredCount} de ${r.playerCount}.` : '';
    let text = '';
    let cls = '';
    if (room.paused) text = '';
    else if (lateIndex === r.index) text = 'Has llegado con la pregunta empezada. ¡Juegas desde la siguiente!';
    else if (you.answered) { text = kind === 'format' && timeUpLocal ? '¡Tiempo! Cuenta lo que has hecho.' : `¡Respuesta enviada!${count}`; cls = 'is-sent'; }
    else if (sending) text = 'Enviando tu respuesta…';
    else if (timeUpLocal) text = '¡Tiempo! Vamos a ver la respuesta…';
    else if (you.powerups?.double) { text = '¡Esta pregunta te vale el doble!'; cls = 'is-sent'; }
    else text = r.answeredCount > 0 && r.playerCount > 1 ? count.trim() : kind === 'format' ? '' : 'Elige una respuesta';
    status.textContent = text;
    status.className = `sala-status ${cls}`;
  }

  async function submit(value) {
    const s = rc.snapshot;
    const r = s?.room.round;
    if (!r || s.room.phase !== 'question') return;
    const index = r.index;
    ring.stop();
    hushAll();
    sending = true;
    if (kind === 'format') { sent = value; fmt.actions.classList.add('is-done'); }
    paintStatus(s); paintPowerups(s);
    lumi.setMood('think');
    const still = () => !destroyed && shownIndex === index && revealedIndex !== index;
    try {
      await rc.answer(index, value);
      sending = false;
      if (still()) { clockKey = ''; paintStatus(rc.snapshot); paintPowerups(rc.snapshot); }
    } catch (e) {
      sending = false;
      if (!still()) return;
      if (e.code === 'server_restarting') { lost = true; return; }
      if (e.code === 'already_answered') { paintStatus(rc.snapshot); return; }
      if (e.code === 'paused') {
        const q = rc.room?.round?.question;
        if (q) { setAnswers(q, false, kind === 'format' ? value : null); lockAnswers(); eliminatedFor = -1; }
        toast.info('La partida está en pausa. Contesta cuando siga.', { id: 'sala-pausa' });
        return;
      }
      if (e.code === 'too_late' || e.code === 'stale_question') { timeUpLocal = true; if (duel) duel.note('¡Uy! El tiempo se acabó justo antes.'); else status.textContent = '¡Uy! El tiempo se acabó justo antes.'; return; }
      if (e.code === 'wrong_phase' || e.code === 'not_player') { lateIndex = index; paintStatus(rc.snapshot); return; }
      const why = e.isNetwork ? 'Se ha ido la conexión. Tu respuesta saldrá en cuanto vuelva.' : e.message;
      if (duel) duel.note(why); else status.textContent = why;
    }
  }

  /* ================================================================ */
  /* comodines                                                         */
  /* ================================================================ */
  function paintPowerups(s) {
    if (!pwBar) return;
    const pw = s.you.powerups;
    const inQuestion = s.room.phase === 'question';
    pwBar.hidden = !pw || !(inQuestion || s.room.phase === 'countdown');
    if (!pw) return;
    const q = s.room.round?.question;
    const open = inQuestion && !s.room.paused && !rc.updating && !s.you.answered && !sending && chosenNow() == null && !timeUpLocal && lateIndex !== s.room.round?.index && !pwBusy;
    for (const [id, btn] of pwButtons) {
      btn.setCount(pw.inventory?.[id] ?? 0);
      btn.setDisabled(!open || pw.leftInGame <= 0 || !!pw.usedThisQuestion || (id === 'fifty' && q?.t !== 'multiple'));
      btn.setActive(inQuestion && (pw.usedThisQuestion === id || (id === 'double' && pw.double)));
    }
    pwBar.title = pw.leftInGame > 0 ? `Puedes usar ${pw.leftInGame} más en esta partida (uno por pregunta)` : 'Ya has usado todos los de esta partida';
  }
  async function usePower(id) {
    const r = rc.room?.round;
    if (!r || pwBusy) return;
    const btn = pwButtons.get(id);
    pwBusy = true; paintPowerups(rc.snapshot);
    try {
      const res = await rc.usePowerup(r.index, id);
      pwBusy = false;
      if (destroyed) return;
      btn.use();
      if (shownIndex === r.index && revealedIndex !== r.index) {
        if (id === 'fifty' && res.removed) { eliminatedFor = r.index; grid.eliminate(res.removed); }
        if (id === 'freeze') {
          const s = rc.snapshot;
          clockKey = [r.index, s.you.deadline, s.room.paused, s.you.answered, s.you.powerups?.frozenUntil ?? 0].join('|');
          const extra = res.freezeMs ?? 10000;
          if (ring.waiting) ring.start(r.durationMs, { endsAt: rc.toLocal(r.endsAt) + extra, hold: r.durationMs }); else ring.freeze(extra);
          lumi.say('¡Reloj congelado!', 1800);
        }
        if (id === 'double') { ctx.fx.floatText('¡Vale el doble!', card, { size: 'lg' }); lumi.setMood('cheer', 1400); }
      }
    } catch (e) {
      pwBusy = false;
      if (!destroyed && e.code !== 'server_restarting') toast.error(e.message, { id: 'sala-pw' });
    }
    if (!destroyed && rc.snapshot) paintPowerups(rc.snapshot);
  }

  /* ================================================================ */
  /* corrección                                                        */
  /* ================================================================ */
  function paintReveal(s, { silent = false } = {}) {
    const { room, you } = s;
    const r = room.round; const rev = duel ? duel.corrected(room) : r?.reveal;
    if (!rev || revealedIndex === r.index) return;
    const live = !silent && shownIndex === r.index && lastPhase === 'question';
    if (shownIndex !== r.index) paintQuestion(s, { silent: true });
    revealedIndex = r.index;
    ring.stop();
    hushAll();
    card.closeZoom();
    sending = false;
    const mine = rev.results.find((x) => x.playerId === you.id) ?? null;
    // lo que se escribe, se toca en el mapa, se pone en el reloj o se paga no viaja a los demás: lo mío llega en `you`
    const own = ['write', 'tap', 'clock', 'pay'].includes(r.question.t);
    const chosen = !mine ? null : own && !duel ? you.answer ?? memo.items[r.index]?.answer ?? null : mine.answer;
    if (kind === 'format') {
      fmt.reveal({ correct: rev.correctAnswer, chosen, ok: !!mine?.correct, near: !!you.near, texts: rev.texts, animate: live, ...(mine ? null : { tallies: rev.distribution?.counts, votes: isHands(r.question) ? rev.distribution : rev.distribution?.zones }) });
      fmt.actions.hidden = true;
    } else if (kind === 'multiple') { if (chosen != null && grid.chosen == null) grid.select(toPlace(chosen)); grid.reveal({ correct: toPlace(rev.correctAnswer), chosen: toPlace(chosen), texts: inOrder(rev.texts) }); }
    else tf.reveal({ correct: rev.correctAnswer, chosen });
    const verdict = !mine ? null : mine.correct ? true : chosen == null ? null : false;
    const part = mine && !duel ? sharePart(r.question, mine) : null;
    const written = own && verdict === false && !you.near;                                  // al escribir, «¡Casi!» solo si ha faltado poco
    const detail = part || you.near || written ? explainTitle({ ...mine, near: you.near }, r.question) : null;            // «2 de 4 parejas: +50»
    // sin explicación (hay profes que no la escriben), al menos qué parte estaba bien
    const report = mine && !env.guest ? ReportButton({ ctx, questionId: r.question.id, packId: r.question.packId, rev: rev.reportRev }) : null;
    const explain = () => (rev.explanation || !detail ? card.showExplanation(rev.explanation, { correct: verdict, title: detail ?? undefined, say: rev.say, report }) : card.showExplanation(part ? detail : you.near ? 'Fíjate en cómo se escribe.' : 'Mira cómo era.', { correct: verdict, title: written ? 'No pasa nada' : '¡Casi!', say: rev.say, report }));
    if (mine && !duel) {
      if (live) progress.mark(r.index, mine.correct); else { progress.reset({ total: r.total, index: r.index, results: Object.assign(memoResults(r.total), { [r.index]: mine.correct }) }); }
    }
    const q = withTexts(r.question, rev.texts);
    memo.draft = null;
    memo.items[r.index] = {
      id: q.id, reportRev: rev.reportRev, q: q.q, t: q.t, options: q.options, image: q.image, optionImages: q.optionImages, packId: q.packId, d: q.d,
      ...(kind === 'format' ? { left: q.left, right: q.right, items: q.items, kind: q.kind, unit: q.unit, ...(q.map && { map: q.map, names: q.names }), ...(q.hands && { hands: q.hands, solution: q.solution }) } : null),
      correctAnswer: rev.correctAnswer, explanation: rev.explanation, answer: chosen, correct: mine ? !!mine.correct : null, points: mine?.points ?? 0,
      ...(q.sound ? { sound: q.sound, say: rev.say } : null),
    };
    env.saveMemo();
    if (duel) { duel.reveal(s, { rev, mine, chosen, live, card, from: kind === 'format' ? fmt : kind === 'multiple' ? grid.buttons[toPlace(chosen)] : tf, timeUp: timeUpLocal, later }); return; }

    const meP = mePlayer(room);
    if (live && mine) {
      const from = kind === 'format' ? fmt : kind === 'multiple' ? grid.buttons[chosen] : tf;
      if (mine.correct) {
        sfx.play('correct', { combo: mine.streak });
        showVerdict(true, { points: mine.points, bonus: mine.double ? '¡Doble!' : mine.streak >= 3 ? `Racha ×${mine.streak}` : null, at: card });
        combo.set(mine.streak);
        score.add(mine.points, { from }).then(() => { if (!destroyed && rc.room) score.set(mePlayer(rc.room)?.score ?? score.value); });
        lumi.setMood(mine.streak >= 5 ? 'celebrate' : 'cheer', 2200); lumi.say(line(mine.streak >= 5 ? 'streak' : 'correct'), 1800);
      } else if (chosen == null) {
        if (!timeUpLocal) sfx.play('timeUp');
        showVerdict(null, { at: card });
        combo.set(0, { sound: false });
        lumi.setMood('sad-soft', 2200); lumi.say(line('timeout'), 2000);
      } else {
        sfx.play('wrong');
        ctx.fx.shake(card, { intensity: 5 });
        showVerdict(false, { at: card, ...(you.near ? { text: '¡Casi!' } : written ? { text: '¡La próxima sale!' } : part ? { text: '¡Casi!', points: mine.points || null, bonus: part } : null) });
        if (mine.points > 0) score.add(mine.points, { from }).then(() => { if (!destroyed && rc.room) score.set(mePlayer(rc.room)?.score ?? score.value); });   // parte bien
        combo.set(0, { sound: false });
        lumi.setMood('sad-soft', 2200); lumi.say(line('wrong'), 2000);
      }
      later(() => { if (revealedIndex === r.index && boardIndex !== r.index) explain(); }, 700);
    } else {
      score.set(meP?.score ?? 0, { animate: false });
      combo.set(meP?.streak ?? 0, { sound: false });
      explain();
    }
    status.className = 'sala-status';
    status.textContent = !mine ? '' : mine.points > 0 ? `¡Has ganado ${fmtNumber(mine.points)} puntos!` : r.isLast ? '¡Buen trabajo!' : '¡A por la siguiente!';
    runPhaseBar(room, r.isLast ? '¡Vamos a ver cómo ha quedado!' : 'Ahora, la clasificación…');
  }
  let phaseKey = '', phaseLabel = '';
  /** Sin `label`: solo la pone en hora si algo ha cambiado (una pausa). */
  function runPhaseBar(room, label) {
    const key = [room.phase, room.round?.index, room.phaseEndsAt, room.paused].join('|');
    if (!label && key === phaseKey) return;
    phaseKey = key; phaseLabel = label ??= phaseLabel;
    phaseBar.hidden = false;
    if (room.phaseEndsAt && !room.paused) { phaseBar.classList.remove('is-manual'); phaseBar.setLabel(label); phaseBar.run(rc.toLocal(room.phaseEndsAt), room.phaseDurationMs ?? 1); }
    else { phaseBar.classList.add('is-manual'); phaseBar.setLabel(room.paused ? '' : 'Tu profe pasará a la siguiente.'); phaseBar.stop(); }
  }

  /* ================================================================ */
  /* clasificación parcial                                             */
  /* ================================================================ */
  function limit(players) {
    if (players.length <= MANY) return players;
    const sorted = [...players].sort((a, b) => (a.place ?? 99) - (b.place ?? 99));
    const top = sorted.slice(0, 5);
    const me = sorted.find((p) => p.id === meId);
    return me && !top.includes(me) ? [...top, me] : top;
  }
  function paintBoard(s) {
    const { room } = s;
    const r = room.round; if (!r) return;
    if (boardIndex === r.index) { boardRank.set(limit(room.players), { phase: 'scoreboard' }); return; }
    if (revealedIndex !== r.index) paintReveal(s, { silent: true });
    boardIndex = r.index;
    const live = lastPhase === 'reveal';
    play.hidden = true; fmt.actions.hidden = true; boardEl.hidden = false;
    layout.classList.remove('is-waiting'); layout.classList.add('is-board');
    boardSub.textContent = `Pregunta ${r.index + 1} de ${r.total}`;
    paintTeams(room);
    if (live) {
      // primero el orden de antes de esta pregunta; después cada fila se desliza a su nuevo puesto
      const before = room.players.map((p) => ({ ...p, place: oldPlaces.get(p.id) ?? p.place, score: (p.score ?? 0) - (p.lastPoints ?? 0) }));
      boardRank.set(limit(before), { animate: false });
      fx.popIn(boardEl);
      sfx.play('whoosh');
      later(() => { if (rc.room && boardIndex === rc.room.round?.index) boardRank.set(limit(rc.room.players), { phase: 'scoreboard', reveal: shownReveal(rc.room.round?.reveal) }); }, 480);
    } else boardRank.set(limit(room.players), { animate: false, reveal: shownReveal(r.reveal) });
    const meP = mePlayer(room);
    status.className = 'sala-status';
    status.textContent = meP ? (meP.place === 1 ? '¡Vas en cabeza!' : `Vas en el puesto ${meP.place}.`) : '';
    runPhaseBar(room, 'Siguiente pregunta…');
    lumi.setMood(meP?.place === 1 ? 'cheer' : 'idle');
  }
  function paintTeams(room) {
    const teams = room.teams;
    teamsEl.hidden = !teams?.length;
    if (!teams?.length) return;
    mount(teamsEl, [...teams].sort((a, b) => a.place - b.place).map((t) => h('li.sala-team', { class: { 'is-mine': t.id === rc.you?.team }, style: { '--c': t.color } },
      h('span.sala-team__place', String(t.place)), h('span.sala-team__name', t.name), h('span.sala-team__score.t-num', fmtNumber(t.score)))));
  }

  function paintRank(s, first) {
    if (duel) return;
    const { room } = s;
    const phase = room.phase;
    const list = phase === 'reveal' ? room.players.map((p) => ({ ...p, place: oldPlaces.get(p.id) ?? p.place })) : room.players;
    rank.set(limit(list), { phase, reveal: phase === 'reveal' ? shownReveal(room.round?.reveal) : null, animate: !first });
    rankBox.classList.toggle('is-many', room.players.length > MANY);
    const team = room.teams?.find((t) => t.id === rc.you?.team);
    teamChip.hidden = !team;
    if (team) { teamChip.style.setProperty('--c', team.color); teamChip.textContent = team.name; }
    const r = room.round;
    answeredInfo.hidden = !(room.players.length > MANY && phase === 'question' && r);
    if (!answeredInfo.hidden) answeredInfo.textContent = `Han contestado ${r.answeredCount} de ${r.playerCount}`;
  }

  /* ================================================================ */
  /* ciclo                                                             */
  /* ================================================================ */
  let firstUpdate = true, suspense = -1;      // suspense: la pregunta del duelo que está a punto de corregirse
  function update(s) {
    if (destroyed) return;
    const { room } = s;
    const phase = room.phase;
    preloadPictures(room.preload);
    if (!inClass) listen.preload(room.preloadSounds);
    if (duel) { updateDuel(s); return; }
    if (phase === 'countdown') paintCountdown(room);
    else hideCountdown(lastPhase === 'countdown' && phase === 'question');
    paintPause(room);         // después de la cuenta atrás: la tapa
    if (phase === 'question') paintQuestion(s);
    else if (phase === 'reveal') paintReveal(s);
    else if (phase === 'scoreboard') paintBoard(s);
    if (phase === 'reveal' || phase === 'scoreboard') runPhaseBar(room);         // tras una pausa, con la hora nueva
    paintRank(s, firstUpdate);
    paintPowerups(s);
    if (lost && phase === 'question' && !room.paused && !rc.you.answered && chosenNow() != null) { lost = false; submit(chosenNow()); }
    lastPhase = phase;
    firstUpdate = false;
  }
  /** Un duelo: pregunta y corrección. Antes de enseñar la de la última hay un momento de suspense. */
  function updateDuel(s) {
    const { room } = s, { phase, round: r } = room;
    paintPause(room);
    if (phase === 'question') { suspense = -1; paintQuestion(s); }
    if ((phase === 'reveal' || phase === 'scoreboard') && r && suspense !== r.index) {
      const wait = lastPhase === 'question' && shownIndex === r.index && revealedIndex !== r.index ? duel.suspense(s) : 0;
      if (wait > 0) {
        suspense = r.index; ring.stop(); hushAll(); lockAnswers(); card.closeZoom();
        later(() => { if (suspense !== r.index) return; suspense = -1; if (rc.room?.round?.index === r.index && rc.snapshot) { paintReveal(rc.snapshot); duel.paint(rc.snapshot); } }, wait);
      } else paintReveal(s);
    }
    if (phase !== 'question') duel.paint(s, { hold: suspense === r?.index });
    if (lost && phase === 'question' && !room.paused && !rc.you.answered && chosenNow() != null) { lost = false; submit(chosenNow()); }
    lastPhase = r && suspense === r.index ? 'question' : phase;      // la corrección sigue «en vivo» cuando acaba el suspense
    firstUpdate = false;
  }
  if (rc.snapshot) update(rc.snapshot);

  return {
    el: layout, update, hold,
    onShow() { shown(); fitRank(); /* la cuenta atrás y la pregunta ya traen su propia entrada */ },
    onEmote: (msg) => emotes.show(msg),
    onAnswered(msg) {
      const s = rc.snapshot;
      if (!s || s.room.phase !== 'question' || s.room.round?.index !== msg.index) return;
      if (msg.playerId !== meId) sfx.play('rival');
      paintRank(s, false);
      paintStatus(s);
    },
    destroy() {
      destroyed = true;
      for (const t of timers) clearTimeout(t);
      clearInterval(pauseTimer);
      if (cd) { clearInterval(cd.timer); cd.el.remove(); cd = null; }
      ring.stop(); ring.destroy?.();
      rankObserver?.disconnect();
      lumi.destroy(); emotes.destroy();
      hushAll();
    },
  };
}
