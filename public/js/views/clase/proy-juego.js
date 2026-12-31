// TriviGalaxia — MODO CLASE (profesor) · PARTIDA proyectada: cuenta atrás, pregunta y opciones a lo grande (con sus
// formas y colores, como en la pantalla de los alumnos), reloj, cuántos han respondido, corrección con el reparto de
// respuestas por opción, explicación y clasificación parcial (por defecto solo los 5 primeros).
//
//   GameScreen(env) → { el, update(snap, prev), onAnswered(msg), onShow(), primary(), pauseToggle(), skip(), end(),
//                       speak(), prefsChanged(), hold() (el juego se está actualizando), destroy() }
//
// Con sonido (docs/SONIDO.md §3): suena aquí, solo al salir la pregunta y otra vez con el botón o la tecla O; el reloj espera a que acabe.
//
// El servidor manda: cada instantánea se pinta entera (se puede recargar en cualquier fase). El cliente solo decide la
// animación («en vivo» si venimos de la fase anterior, «restaurado» si no) y cuenta lo que ya trae `reveal`.

import { h, mount, animate, fx, reducedMotion, fmtNumber, plural } from '/js/core/dom.js';
import { QuestionCard, AnswerGrid, TrueFalse, TimerRing, ProgressBar, Button, confirmDialog, toast, setMedia, preloadPictures, FormatBoard, NewVersion, isNewFormat, knowsQuestion } from '/js/ui/index.js';
import { createMascot, planetEl, lumiEl, icon } from '/js/art/index.js';
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { listen } from '/js/core/listen.js';
import { RankList, PhaseBar, UPDATING, backText, seatAvatar } from '/js/views/sala/comun.js';
import { LETTERS } from './comun.js';
import { isHands } from '/shared/hands.js';

const RANK_LIMIT = { top5: 5, all: 10, hidden: 0 };

export function GameScreen(env) {
  const { ctx, rc, prefs } = env;
  const sfx = ctx.sfx;
  let destroyed = false;
  let shownIndex = -1, revealedIndex = -1, boardIndex = -1;
  let lastPhase = null;
  let kind = null;                 // 'multiple' | 'truefalse' | 'format' (unir, ordenar, escribir, tocar el mapa, poner el reloj y pagar)
  let oldPlaces = new Map();
  let busy = false;                // petición del profesor en vuelo
  const timers = new Set();
  let shown;
  const onScreen = new Promise((resolve) => { shown = resolve; });      // la llama onShow()
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!destroyed) fn(); }, ms); timers.add(t); return t; };

  /* ---------- cabecera de la partida ---------- */
  const qNum = h('b.clase-game__num.t-num', '1');
  const qTotal = h('span.clase-game__total.t-num', '/ 10');
  const packChip = h('span.clase-game__pack');
  const dots = h('ol.clase-game__dots', { aria: { hidden: 'true' } });
  const head = h('div.clase-game__head', h('p.clase-game__count', h('span.sr-only', 'Pregunta '), qNum, qTotal), packChip, dots);

  /* ---------- pregunta ---------- */
  const card = QuestionCard({ guide: 'lumi', text: '', projector: true, onSpeak: () => speak(true) });
  const grid = AnswerGrid({ options: [], keys: false, keyHint: false, sound: false, class: 'clase-answers' });
  const tf = TrueFalse({ keys: false, keyHint: false, sound: false, class: 'clase-answers' });
  const fmt = FormatBoard({ readOnly: true });          // tarjetas con letras y números, sin tocar
  tf.hidden = true; fmt.hidden = true;
  const play = h('div.clase-play', card, h('div.clase-play__answers', grid, tf, fmt));

  /* ---------- lateral: reloj y respuestas en vivo ---------- */
  const ring = TimerRing({ size: '8.5rem', warnAt: 5, sound: true, label: 'Tiempo de la pregunta' });
  const ansNum = h('b.t-num', '0');
  const ansOf = h('span.t-num', '/ 0');
  const ansBar = ProgressBar({ value: 0, color: 'ok', size: 'lg', ariaLabel: 'Alumnos que han respondido' });
  const ansText = h('span.clase-live__label', 'han respondido');
  const live = h('div.clase-live', { role: 'status', aria: { live: 'polite', atomic: 'true' } }, h('p.clase-live__num', ansNum, ansOf), ansText, ansBar);
  const who = h('ul.clase-who', { aria: { label: 'Quién ha respondido ya' } });
  const whoBox = h('div.clase-whobox', h('p.clase-whobox__title', 'Quién falta por responder'), who);
  const truth = h('div.clase-truth', { role: 'status' }); truth.hidden = true;
  const side = h('aside.clase-side', h('div.clase-side__ring', ring), live, truth, whoBox);

  /* ---------- clasificación parcial ---------- */
  const boardRank = RankList({ variant: 'board', label: 'Clasificación' });
  const boardSub = h('p.clase-board__sub');
  const teamsEl = h('ol.clase-teams'); teamsEl.hidden = true;
  const hiddenNote = h('div.clase-board__hidden', lumiEl({ size: 130, mood: 'cheer', animated: true }), h('p', '¡Seguimos! La clasificación se verá al final.')); hiddenNote.hidden = true;
  const moreNote = h('p.clase-board__more'); moreNote.hidden = true;
  const boardEl = h('section.clase-board', { aria: { label: 'Clasificación' } },
    h('h2.clase-board__title', icon('ranking', { size: 46 }), 'Clasificación'), boardSub, teamsEl, boardRank, moreNote, hiddenNote);
  boardEl.hidden = true;

  /* ---------- controles del profesor ---------- */
  const key = (k) => h('kbd.kbd.kbd--auto', k);
  const pauseBtn = Button({ label: h('span', 'Pausar ', key('P')), icon: 'pausa', variant: 'secondary', size: 'md', dataset: { act: 'pausa' }, onClick: () => pauseToggle() });
  const skipBtn = Button({ label: h('span', 'Saltar ', key('S')), icon: 'saltar', variant: 'secondary', size: 'md', dataset: { act: 'saltar' }, onClick: () => skip() });
  const endBtn = Button({ label: h('span', 'Terminar ', key('E')), icon: 'bandera', variant: 'ghost', size: 'md', dataset: { act: 'terminar' }, onClick: () => end() });
  const nextBtn = Button({ label: 'Cerrar la pregunta', iconRight: 'siguiente', size: 'lg', dataset: { act: 'siguiente' }, onClick: () => next() });
  const nextKey = h('span.clase-controls__key', key('Espacio'));
  const phaseBar = PhaseBar({ class: 'clase-phase' }); phaseBar.hidden = true;
  const controls = h('footer.clase-controls', { role: 'toolbar', aria: { label: 'Controles del profesor' } },
    h('div.clase-controls__left', pauseBtn, skipBtn, endBtn),
    h('div.clase-controls__mid', phaseBar),
    h('div.clase-controls__right', nextKey, nextBtn));

  const lumi = createMascot({ size: 120, mood: 'idle', bubble: 'top' });
  const main = h('div.clase-game__main', h('div.clase-game__col', head, play, boardEl), side);
  const el = h('section.clase-game.is-waiting', main, h('div.clase-game__lumi', lumi.el), controls);

  /* ================================================================ */
  /* cuenta atrás                                                      */
  /* ================================================================ */
  let cd = null;
  function paintCountdown(room) {
    if (cd) return;
    const num = h('div.clase-cd__num', { aria: { live: 'assertive' } });
    const total = room.round?.total ?? room.config.questionCount;
    const cdEl = h('div.clase-cd', { role: 'status' },
      h('h2.clase-cd__title', '¡Atentos, que empieza!'),
      num,
      h('p.clase-cd__hint', `${plural(total, 'pregunta', 'preguntas')} · ${room.config.seconds} s para cada una · ${plural(room.players.length, 'alumno', 'alumnos')}`));
    el.append(cdEl);
    cd = { el: cdEl, num, last: null, timer: 0 };
    const tick = () => {
      const r = rc.room;
      if (!cd || !r || r.phase !== 'countdown' || r.paused || rc.updating) return;
      const unit = Math.max(1, (r.phaseDurationMs ?? 3000) / 3);
      const n = Math.ceil(rc.remaining(r.phaseEndsAt) / unit);
      if (n === cd.last) return;
      cd.last = n;
      if (n >= 1 && n <= 3) {
        cd.num.textContent = String(n);
        sfx.play('countdown', { n });
        animate(cd.num, [{ opacity: 0, transform: 'scale(2.2) rotate(-8deg)' }, { opacity: 1, transform: 'scale(.92) rotate(2deg)', offset: .4 }, { opacity: 1, transform: 'scale(1)' }], { duration: 340, easing: 'out', fill: 'none' });
      }
    };
    cd.timer = setInterval(tick, 60);
    tick();
  }
  function hideCountdown(go) {
    if (!cd) return;
    const c = cd; cd = null;
    clearInterval(c.timer);
    if (!go) { c.el.remove(); return; }
    c.num.textContent = '¡YA!'; c.num.classList.add('is-go');
    sfx.play('countdown', { n: 0 });
    animate(c.el, [{ opacity: 1 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 560, easing: 'linear' }).finished.then(() => c.el.remove());
  }

  /* ================================================================ */
  /* pausa                                                             */
  /* ================================================================ */
  let pauseEl = null;
  let cut = null;                  // pregunta cuyo sonido cortó la pausa (o que llegó ya en pausa)
  let unread = null;               // pregunta que la voz estaba leyendo cuando la cortó la pausa
  /** Por qué está todo parado: { title, text, back?, hint?, wait (aún no se puede seguir) }, o null si no lo está. */
  function pauseInfo(room) {
    if (rc.updating) return { title: UPDATING.title, text: Date.now() - rc.updating.since >= UPDATING.slowMs ? 'Está tardando un poco más de lo normal. La clase está guardada y volverá sola.' : UPDATING.text, wait: true };
    if (!room.paused) return null;
    if (room.pausedReason === 'server_restarted') {
      const r = room.restart?.expected ? room.restart : null;
      return {
        title: '¡Ya estamos otra vez!', text: 'El juego se ha actualizado y la clase sigue donde estaba.',
        back: r ? `${backText(r, r.expected === 1 ? 'alumno' : 'alumnos')}` : null,
        hint: !r ? null : r.back >= r.expected ? '¡Ya están todos! Seguid cuando queráis.' : 'Podéis esperar a quien falta o seguir ya: podrá entrar después.',
      };
    }
    return { title: 'Pausa', text: room.pausedReason === 'host_disconnected' ? 'Se ha cortado la conexión con la pizarra. Seguimos en cuanto vuelva.' : 'Nadie puede contestar mientras tanto. El reloj está parado.' };
  }
  /** El juego se está actualizando: relojes parados hasta que vuelva la clase. */
  function hold() {
    const { room } = rc;
    if (destroyed || !room) return;
    ring.stop(); phaseBar.stop();
    paintPause(room);
    paintControls(room);
    later(() => { if (rc.updating) paintPause(room); }, UPDATING.slowMs - (Date.now() - rc.updating.since) + 50);
  }
  function paintPause(room) {
    const info = pauseInfo(room);
    if (info && !pauseEl) {
      const title = h('h2.clase-pause__title'), text = h('p.clase-pause__text');
      const back = h('p.clase-pause__back'), hint = h('p.clase-pause__hint');
      const go = Button({ label: h('span', 'Seguir ', key('P')), icon: 'jugar', size: 'lg', shine: true, dataset: { act: 'seguir' }, onClick: () => pauseToggle() });
      go.hidden = true;
      const box = h('div.clase-pause', { role: 'status' }, h('div.clase-pause__card', lumiEl({ size: 150, mood: 'sleep', animated: true }), title, text, back, hint, go));
      pauseEl = { el: box, title, text, back, hint, go };
      el.append(box);
      fx.fadeIn(box);
      if (listen.playing || card.sound.state === 'loading') cut = room.round?.index ?? null;
      else if (ctx.tts.speaking) unread = room.round?.index ?? null;
      hushAll();
      card.inert = true;           // tapada: que la tecla O no la haga sonar
    } else if (!info && pauseEl) {
      const p = pauseEl.el; pauseEl = null;
      const r = room.round;
      if (r?.question && room.phase === 'question' && (cut === r.index || (r.leadMs > 0 && rc.remaining(r.startedAt) > 0))) present(r.question, r.index);   // se cortó a medias: otra vez
      else if (r?.question && room.phase === 'question' && unread === r.index) speak(false);
      cut = unread = null;
      card.inert = false;
      animate(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).finished.then(() => p.remove());
    }
    if (info) {
      for (const part of ['title', 'text', 'back', 'hint']) {
        const text = info[part] ?? '';
        if (pauseEl[part].textContent !== text) { if (part === 'back' && pauseEl.back.textContent) fx.bump(pauseEl.back); pauseEl[part].textContent = text; }
        pauseEl[part].hidden = !text;
      }
      const appears = pauseEl.go.hidden && !info.wait;
      pauseEl.go.hidden = !!info.wait;
      if (appears) pauseEl.go.focus?.();
    }
    pauseBtn.setLabel(h('span', room.paused ? 'Seguir ' : 'Pausar ', key('P')));
    pauseBtn.setIcon(room.paused ? 'jugar' : 'pausa');
  }

  /* ================================================================ */
  /* pregunta                                                          */
  /* ================================================================ */
  const packOf = (id) => (rc.room?.config.packs ?? []).find((p) => p.id === id);
  function setAnswers(q, anim) {
    play.querySelectorAll('.clase-ans__count, .clase-ans__bar').forEach((n) => n.remove());     // reparto de la pregunta anterior
    kind = isNewFormat(q.t) ? 'format' : q.t === 'truefalse' ? 'truefalse' : 'multiple';
    grid.hidden = kind !== 'multiple'; tf.hidden = kind !== 'truefalse'; fmt.hidden = kind !== 'format';
    if (kind === 'format') fmt.setQuestion(q, { animate: anim });
    else if (kind === 'multiple') {
      grid.setOptions(q.options ?? [], { animate: anim, images: q.optionImages });
      grid.buttons.forEach((b) => { b.disabled = true; b.classList.add('clase-ans'); });   // en la pizarra no se contesta
    } else {
      tf.reset();
      tf.querySelectorAll('.answer').forEach((b, i) => { b.disabled = true; b.classList.add('clase-ans'); b.setAttribute('aria-label', i === 0 ? 'Verdadero' : 'Falso'); });
      if (anim) fx.popIn(tf);
    }
  }
  function paintDots(r) {
    if (dots.children.length !== r.total) mount(dots, Array.from({ length: r.total }, (_, i) => h('li', { dataset: { i: String(i) } })));
    [...dots.children].forEach((d, i) => { d.classList.toggle('is-done', i < r.index); d.classList.toggle('is-now', i === r.index); });
  }
  function paintQuestion(s, { silent = false } = {}) {
    const { room } = s;
    const r = room.round; if (!r) return;
    const q = r.question;
    if (!knowsQuestion(q)) { ring.stop(); destroyed = true; el.replaceChildren(NewVersion({ text: 'Recarga la página para seguir. La clase os espera en pausa.' })); return; }
    if (r.index !== shownIndex) {
      const anim = !silent && (shownIndex !== -1 || lastPhase === 'countdown');
      shownIndex = r.index;
      el.classList.remove('is-waiting', 'is-board', 'is-reveal');
      boardEl.hidden = true; play.hidden = false; truth.hidden = true; live.hidden = false; ring.parentNode.hidden = false;
      qNum.textContent = String(r.index + 1); qTotal.textContent = `/ ${r.total}`;
      const p = packOf(q.packId);
      mount(packChip, p ? h('span.clase-game__planet', planetEl(p, { size: null, animated: false })) : null, p?.name ?? '');
      paintDots(r);
      card.hideExplanation?.();
      setMedia(el, q);
      card.setQuestion({ text: q.q, image: q.image, difficulty: q.d, sound: q.sound, soundTimed: () => ring.waitMs, soundId: r.index }, { animate: anim });
      setAnswers(q, anim);
      ring.hidden = false;
      lumi.setMood('think');
      if (!silent) { if (room.paused || rc.updating) cut = r.index; else present(q, r.index); }
    }
    if (room.phase !== 'question') return;
    oldPlaces = new Map(room.players.map((p) => [p.id, p.place]));
    syncClock(room);
    paintLive(room);
    paintControls(room);
  }
  function syncClock(room) {
    const r = room.round;
    const total = r.durationMs;
    if (room.paused) { ring.set(Math.min(total, Math.max(0, (room.pauseRemainingMs ?? 0) - 500)), total); return; }
    if (rc.remaining(r.endsAt) <= 0) { ring.set(0, total); return; }
    ring.start(total, { endsAt: rc.toLocal(r.endsAt), hold: r.leadMs > 0 ? total : undefined });
  }
  function paintLive(room) {
    const r = room.round;
    const n = r?.answeredCount ?? 0, of = r?.playerCount ?? room.players.length;
    if (ansNum.textContent !== String(n) && n > 0) fx.bump(ansNum);
    ansNum.textContent = String(n); ansOf.textContent = `/ ${of}`;
    ansText.textContent = n === of && of > 0 ? '¡han respondido todos!' : n === 1 ? 'ha respondido' : 'han respondido';
    ansBar.setValue(of ? n / of : 0);
    live.classList.toggle('is-all', n === of && of > 0);
    paintWho(room);
  }
  const whoNodes = new Map();
  function paintWho(room) {
    const show = prefs.who !== false && room.phase === 'question';
    whoBox.hidden = !show;
    if (!show) return;
    const players = room.players.filter((p) => !p.left);
    const ids = new Set(players.map((p) => p.id));
    for (const [id, n] of whoNodes) if (!ids.has(id)) { n.remove(); whoNodes.delete(id); }
    for (const p of players) {
      let n = whoNodes.get(p.id);
      if (!n) { n = h('li.clase-who__kid', { dataset: { id: p.id } }, h('span.clase-who__avatar', seatAvatar(p, null)), h('span.clase-who__name', p.name)); whoNodes.set(p.id, n); who.append(n); }
      const was = n.classList.contains('is-done');
      n.classList.toggle('is-done', !!p.answered);
      n.classList.toggle('is-off', p.connected === false);
      if (p.answered && !was && !reducedMotion()) animate(n, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'spring', fill: 'none' });
    }
    const missing = players.filter((p) => !p.answered).length;
    whoBox.querySelector('.clase-whobox__title').textContent = missing ? `${missing === 1 ? 'Falta 1' : `Faltan ${missing}`} por responder` : '¡Ya han respondido todos!';
    who.classList.toggle('is-many', players.length > 18);
  }
  let turn = 0;                    // solo vale la última vez (al saltar una pregunta en pausa se pide dos veces)
  /** Primero el sonido y luego, si está puesta, la voz que lee la pregunta: nunca a la vez. Ya en pantalla: al entrar, el router calla lo que suene. */
  async function present(q, index) {
    const mine = ++turn;
    const here = () => !destroyed && mine === turn && !rc.room?.paused && !rc.updating && shownIndex === index && revealedIndex !== index;
    await onScreen;
    if (here() && (!q.sound?.src || await card.sound.auto() !== 'stopped') && here()) speak(false);
  }
  const hushAll = () => { listen.stop(); ctx.tts.cancel?.(); };
  function speak(force) {
    const q = rc.room?.round?.question;
    if (!q) return;
    if (force) listen.stop();
    if (isNewFormat(q.t)) ctx.tts.speakFormat(q, { force: !!force });
    else ctx.tts.speakQuestion(q.q, q.options ?? ['Verdadero', 'Falso'], { force: !!force, pictures: !!q.optionImages });
  }

  /* ================================================================ */
  /* corrección                                                        */
  /* ================================================================ */
  function answerButtons() { return kind === 'format' ? [] : kind === 'multiple' ? grid.buttons : [...tf.querySelectorAll('.answer')]; }
  function paintReveal(s, { silent = false } = {}) {
    const { room } = s;
    const r = room.round; const rev = r?.reveal;
    if (!rev || revealedIndex === r.index) { paintControls(room); return; }
    const live2 = !silent && shownIndex === r.index && lastPhase === 'question';
    if (shownIndex !== r.index) paintQuestion(s, { silent: true });
    revealedIndex = r.index;
    ring.stop();
    hushAll();
    whoBox.hidden = true;
    el.classList.add('is-reveal');
    // al unir y ordenar, `tallies` son los aciertos de cada tarjeta (salen en ella); lo que alguien escribe no se enseña aquí nunca
    // al tocar el mapa, cuántos han tocado cada zona (en globos sobre el mapa), y al poner el reloj o pagar, cuántos han puesto cada cosa: nunca quién
    const format = kind === 'format', byParts = ['match', 'order'].includes(r.question.t), tallies = byParts ? rev.distribution?.counts : null;
    const counts = format ? [rev.results.filter((x) => x.correct).length, rev.results.filter((x) => x.answered && !x.correct).length] : kind === 'multiple' ? (rev.distribution?.counts ?? []) : [rev.distribution?.counts?.true ?? 0, rev.distribution?.counts?.false ?? 0];
    const none = rev.distribution?.none ?? 0;
    const answered = counts.reduce((a, b) => a + b, 0);
    const players = answered + none;
    const rightIdx = format ? 0 : kind === 'multiple' ? rev.correctAnswer : (rev.correctAnswer ? 0 : 1);
    const right = counts[rightIdx] ?? 0;
    const max = Math.max(1, ...counts);

    // se proyecta: solo con la cuenta de profe, en pequeño, y sin decir quién ha avisado ni cuántos
    const explain = () => card.showExplanation(rev.explanation, { correct: null, title: '¿Sabías que…?', say: rev.say, report: ReportButton({ ctx, questionId: r.question.id, packId: r.question.packId, rev: rev.reportRev, compact: true, onlyTeacher: true }) });
    const doReveal = () => {
      if (destroyed || shownIndex !== r.index) return;      // si el profe ya ha pasado a otra pregunta, esta solución no es la suya
      if (format) fmt.reveal({ correct: rev.correctAnswer, chosen: null, texts: rev.texts, tallies, votes: r.question.t === 'tap' ? rev.distribution?.zones ?? {} : isHands(r.question) ? rev.distribution : null, total: players, animate: live2 });
      else if (kind === 'multiple') grid.reveal({ correct: rev.correctAnswer, chosen: null, texts: rev.texts });
      else tf.reveal({ correct: rev.correctAnswer, chosen: null });
      answerButtons().forEach((b, i) => {
        const n = counts[i] ?? 0;
        b.querySelector('.clase-ans__count')?.remove();
        b.querySelector('.clase-ans__bar')?.remove();
        const face = b.querySelector('.answer__face');
        const label = kind === 'multiple' ? `${LETTERS[i]}: ${n}` : `${i === 0 ? 'Verdadero' : 'Falso'}: ${n}`;
        face.append(h('span.clase-ans__count.t-num', { aria: { label: `${label} ${n === 1 ? 'respuesta' : 'respuestas'}` } }, String(n)),
          h('span.clase-ans__bar', { aria: { hidden: 'true' } }, h('i', { style: { '--w': (n / max).toFixed(3) } })));
        b.setAttribute('aria-label', `${b.getAttribute('aria-label') ?? ''} · ${plural(n, 'respuesta', 'respuestas')}${i === rightIdx ? ' · correcta' : ''}`);
      });
      truth.hidden = false; live.hidden = true; ring.parentNode.hidden = true;
      mount(truth,
        h('p.clase-truth__num', h('b.t-num', String(right)), h('span.t-num', `/ ${players}`)),
        h('p.clase-truth__label', byParts ? (right === 1 ? 'lo tiene todo bien' : 'lo tienen todo bien') : right === 1 ? 'ha acertado' : 'han acertado'),
        ProgressBar({ value: players ? right / players : 0, color: 'ok', size: 'lg', ariaLabel: 'Alumnos que han acertado' }),
        none ? h('p.clase-truth__none', `${none} sin responder`) : null);
      if (live2) fx.popIn(truth);
      const good = players > 0 && right / players >= .6;
      if (live2) {
        const rb = format ? fmt : answerButtons()[rightIdx];
        if (rb && !reducedMotion()) { ctx.particles.sparks(rb, { color: '#6FE9A6', count: 22, power: 1.3 }); ctx.particles.ring(rb, { color: '#6FE9A6', radius: 170, width: 7 }); }
        sfx.play(good ? 'correct' : 'pop', good ? { combo: 2 } : undefined);
        lumi.setMood(good ? 'cheer' : 'point', 2400);
        if (good && players >= 3 && right === players) { lumi.say('¡Toda la clase lo ha acertado!', 2600); if (!reducedMotion()) ctx.particles.confetti({ count: 70 }); }
        later(() => { if (revealedIndex === r.index && boardIndex !== r.index) explain(); }, 650);
      } else explain();
    };
    if (live2) { sfx.play('reveal'); later(doReveal, 420); } else doReveal();
    paintControls(room);
  }

  /* ================================================================ */
  /* clasificación parcial                                             */
  /* ================================================================ */
  function limitPlayers(players) {
    const n = RANK_LIMIT[prefs.rank] ?? 5;
    return [...players].filter((p) => !p.left).sort((a, b) => (a.place ?? 99) - (b.place ?? 99)).slice(0, n);
  }
  function paintBoard(s) {
    const { room } = s;
    const r = room.round; if (!r) return;
    const hidden = prefs.rank === 'hidden';
    if (boardIndex === r.index) { if (!hidden) boardRank.set(limitPlayers(room.players), { phase: 'scoreboard', animate: false }); paintControls(room); return; }
    if (revealedIndex !== r.index) paintReveal(s, { silent: true });
    boardIndex = r.index;
    const live2 = lastPhase === 'reveal';
    play.hidden = true; boardEl.hidden = false;
    el.classList.remove('is-reveal'); el.classList.add('is-board');
    boardSub.textContent = `Tras la pregunta ${r.index + 1} de ${r.total}`;
    paintTeams(room);
    boardRank.hidden = hidden; hiddenNote.hidden = !hidden || !!room.teams?.length;
    const active = room.players.filter((p) => !p.left).length;
    const shownN = Math.min(active, RANK_LIMIT[prefs.rank] ?? 5);
    moreNote.hidden = hidden || active <= shownN;
    moreNote.textContent = `y ${plural(active - shownN, 'alumno más', 'alumnos más')}: ¡cada pregunta cuenta!`;
    if (!hidden) {
      if (live2) {
        const before = room.players.map((p) => ({ ...p, place: oldPlaces.get(p.id) ?? p.place, score: (p.score ?? 0) - (p.lastPoints ?? 0) }));
        boardRank.set(limitPlayers(before), { animate: false });
        later(() => { if (rc.room && boardIndex === rc.room.round?.index) boardRank.set(limitPlayers(rc.room.players), { phase: 'scoreboard' }); }, 520);
      } else boardRank.set(limitPlayers(room.players), { animate: false });
    }
    if (live2) { fx.popIn(boardEl); sfx.play('whoosh'); }
    lumi.setMood('happy', 1800);
    paintControls(room);
  }
  function paintTeams(room) {
    const teams = room.teams;
    teamsEl.hidden = !teams?.length;
    if (!teams?.length) return;
    const max = Math.max(1, ...teams.map((t) => t.score));
    mount(teamsEl, [...teams].sort((a, b) => a.place - b.place).map((t) => h('li.clase-team', { style: { '--c': t.color, '--w': (t.score / max).toFixed(3) } },
      h('span.clase-team__place', String(t.place)), h('span.clase-team__name', t.name), h('span.clase-team__bar', { aria: { hidden: 'true' } }, h('i')), h('b.clase-team__score.t-num', fmtNumber(t.score)))));
  }

  /* ================================================================ */
  /* controles                                                         */
  /* ================================================================ */
  function paintControls(room) {
    const phase = room.phase;
    const r = room.round;
    const inQ = phase === 'question';
    pauseBtn.hidden = phase === 'countdown';
    skipBtn.hidden = !inQ;
    const off = busy || !!rc.updating;
    pauseBtn.setDisabled(off); skipBtn.setDisabled(off || room.paused); endBtn.setDisabled(off);
    let label = null;
    if (inQ) label = 'Cerrar la pregunta';
    else if (phase === 'reveal') label = r?.isLast ? 'Ver el podio' : prefs.rank === 'hidden' && !room.teams?.length ? 'Siguiente' : 'Ver clasificación';
    else if (phase === 'scoreboard') label = 'Siguiente pregunta';
    nextBtn.hidden = !label; nextKey.hidden = !label;
    if (label) nextBtn.setLabel(label);
    nextBtn.setDisabled(off || room.paused || phase === 'countdown');
    // barra de tiempo hasta la fase siguiente (ritmo automático) o aviso de que espera al profesor
    if ((phase === 'reveal' || phase === 'scoreboard') && !room.paused) {
      phaseBar.hidden = false;
      if (room.phaseEndsAt) { phaseBar.classList.remove('is-manual'); phaseBar.setLabel(phase === 'reveal' ? 'Sigue solo en…' : 'Siguiente pregunta en…'); phaseBar.run(rc.toLocal(room.phaseEndsAt), room.phaseDurationMs ?? 1); }
      else { phaseBar.classList.add('is-manual'); phaseBar.setLabel('Cuando queráis, pulsa el botón'); phaseBar.stop(); }
    } else { phaseBar.hidden = true; phaseBar.stop(); }
  }
  async function act(fn, okMsg) {
    if (busy) return;
    busy = true; if (rc.snapshot) paintControls(rc.room);
    try { await fn(); if (okMsg) toast.info(okMsg, { id: 'clase-acc' }); } catch (e) {
      if (!destroyed && !['wrong_phase'].includes(e.code)) toast.error(e.message, { id: 'clase-acc' });
    } finally { busy = false; if (!destroyed && rc.room) paintControls(rc.room); }
  }
  function next() {
    const room = rc.room;
    if (!room || rc.updating || room.paused || room.phase === 'countdown') return;
    act(() => rc.hostNext());
  }
  function pauseToggle() {
    const room = rc.room;
    if (!room || rc.updating || (room.phase === 'countdown' && !room.paused) || room.phase === 'finished') return;
    act(() => (room.paused ? rc.hostResume() : rc.hostPause()));
  }
  async function skip() {
    const room = rc.room;
    if (!room || rc.updating || room.phase !== 'question' || busy) return;
    if (!await confirmDialog({ title: '¿Saltar esta pregunta?', message: 'No contará para nadie y pasaréis a la siguiente.', confirmLabel: 'Saltar', cancelLabel: 'No' })) return;
    act(() => rc.hostSkip(), 'Pregunta saltada.');
  }
  async function end() {
    const room = rc.room;
    if (!room || rc.updating || busy || room.phase === 'finished') return;
    if (!await confirmDialog({ title: '¿Terminar la partida ya?', message: 'Contarán las preguntas jugadas hasta ahora y se guardará el informe. Después podrás jugar otra ronda.', confirmLabel: 'Terminar', cancelLabel: 'Seguir jugando', danger: true })) return;
    act(() => rc.hostEnd());
  }

  /* ================================================================ */
  /* ciclo                                                             */
  /* ================================================================ */
  function update(s) {
    if (destroyed) return;
    const { room } = s;
    const phase = room.phase;
    preloadPictures(room.preload);
    listen.preload(room.preloadSounds);
    if (phase === 'countdown') { paintCountdown(room); paintControls(room); } else hideCountdown(lastPhase === 'countdown' && phase === 'question');
    paintPause(room);         // después de la cuenta atrás: la tapa
    if (phase === 'question') paintQuestion(s);
    else if (phase === 'reveal') paintReveal(s);
    else if (phase === 'scoreboard') paintBoard(s);
    if (phase !== 'question') { live.classList.remove('is-all'); if (phase === 'reveal' || phase === 'scoreboard') whoBox.hidden = true; }
    lastPhase = phase;
  }
  if (rc.snapshot) update(rc.snapshot);
  fx.stagger([head, card, side, controls], { step: 60 });

  return {
    el, update, hold,
    onShow() { shown(); },
    onAnswered(msg) {
      const room = rc.room;
      if (!room || room.phase !== 'question' || room.round?.index !== msg.index) return;
      sfx.play('pop', { volume: .5 });
      paintLive(room);
    },
    primary() {
      const room = rc.room;
      if (!room) return;
      if (room.paused) { pauseToggle(); return; }
      if (!nextBtn.hidden) nextBtn.press();
    },
    pauseToggle, skip, end, speak: () => speak(true),
    prefsChanged() {
      const s = rc.snapshot; if (!s) return;
      if (s.room.phase === 'question') paintWho(s.room);
      if (s.room.phase === 'scoreboard') { boardIndex = -1; lastPhase = 'scoreboard'; paintBoard(s); }
      paintControls(s.room);
    },
    destroy() {
      destroyed = true;
      for (const t of timers) clearTimeout(t);
      if (cd) { clearInterval(cd.timer); cd.el.remove(); cd = null; }
      ring.stop(); ring.destroy?.();
      phaseBar.stop();
      lumi.destroy();
      hushAll();
    },
  };
}
