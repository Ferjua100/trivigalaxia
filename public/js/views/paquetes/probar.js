// TriviGalaxia — «Probar paquete»: una partida de prueba LOCAL con las piezas reales de partida.
//
//   const trial = createTrial(ctx, { pack, questions, count: 5, onExit({ editId }) });
//   contenedor.append(trial.el);  trial.start();  ...  trial.destroy();
//
// Sin servidor de partidas y sin premios: es para que el autor vea cómo queda su paquete (las respuestas salen
// barajadas, igual que en una partida de verdad). Los puntos son solo orientativos (pointsForAnswer).
// Sigue la secuencia de docs/CLIENT.md §10.2: pausa → corrección → veredicto → explicación → «Siguiente».

import { h, wait, fx, fmtNumber } from '/js/core/dom.js';
import { DIFFICULTIES, pointsForAnswer } from '/shared/constants.js';
import {
  GameLayout, GameHud, QuestionProgress, ScoreCounter, showVerdict, QuestionCard, AnswerGrid, TrueFalse, TimerRing, ComboMeter,
  IconButton, Button, Chip, PictureThumb, preloadPictures,
} from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { createMascot } from '/js/art/index.js';
import { packArt, shuffled } from './comun.js';

/** Prepara una pregunta para jugarla: en las de 4 opciones baraja y recuerda dónde ha quedado la correcta. */
function playable(q) {
  const image = q.image ?? null;
  if (q.t === 'truefalse') return { id: q.id, d: q.d, t: q.t, text: q.q, image, optionImages: null, correct: q.a === true, explanation: q.x };
  const order = shuffled([0, 1, 2, 3]);
  return { id: q.id, d: q.d, t: q.t, text: q.q, image, options: order.map((i) => q.o[i]), optionImages: q.optionImages ? order.map((i) => q.optionImages[i]) : null, correct: order.indexOf(q.a), explanation: q.x };
}

export function createTrial(ctx, { pack, questions, count = 5, onExit }) {
  let set = [], n = 0, streak = 0, hits = 0, open = false, over = false, answers = null, alive = true;
  const results = [];                       // [{ q, ok }]
  const total = () => set.length;
  const cur = () => set[n];

  const progress = QuestionProgress({ total: Math.min(count, questions.length), index: 0 });
  const score = ScoreCounter({ value: 0 });
  const combo = ComboMeter({ value: 0 });
  const ring = TimerRing({ size: '5.6rem', seconds: 20, warnAt: 5, onEnd: () => correct(null) });
  const exitBtn = IconButton({ icon: 'close', label: 'Salir de la prueba', size: 'sm', round: true, onClick: () => exit() });
  const tag = Chip({ icon: 'info', label: 'Prueba · sin premios', variant: 'info' });
  tag.classList.add('pq-trial__tag');
  const hud = GameHud({ left: [exitBtn, progress], center: ring, right: [combo, score] });
  const doneMark = h('div.pq-trial__done', { 'aria-hidden': 'true' }, glyph('check')); doneMark.hidden = true;
  ring.parentNode?.append(doneMark);                                   // al terminar ocupa el hueco del temporizador

  const cardData = (q) => ({ text: q.text, image: q.image, category: pack.name, categoryIcon: packArt(pack, { size: 30 }), difficulty: q.d });
  const card = QuestionCard({ text: '', onSpeak: () => { const q = cur(); if (q) ctx.tts.speakQuestion(q.text, q.options ?? ['Verdadero', 'Falso'], { force: true, pictures: !!q.optionImages }); } });
  const answersHost = h('div.pq-trial__answers.partida-answers');              // la misma clase que en la partida: mismo reparto con imágenes (css/picture.css)
  const next = Button({ label: 'Siguiente', iconRight: 'next', size: 'lg', shine: true, onClick: () => advance() });
  next.hidden = true;
  const lumi = createMascot({ size: 170, mood: 'idle', bubble: 'top' });
  const endLumi = createMascot({ size: 92, mood: 'happy' });              // en el resumen, cuando el hueco lateral no se ve

  const layout = GameLayout({ hud, main: [h('div.pq-trial__tagrow', tag), card, answersHost], bottom: [next], side: lumi.el, class: 'pq-trial' });
  const summary = h('div.pq-trial__end'); summary.hidden = true;
  layout.col.appendChild(summary);

  function paintQuestion(animate) {
    const q = cur();
    card.hideExplanation(); card.closeZoom();
    layout.setMedia(q);
    preloadPictures([set[n + 1]?.image, ...(set[n + 1]?.optionImages ?? [])].map((img) => img?.src));
    const p = card.setQuestion(cardData(q), { animate });
    if (q.t === 'truefalse') answers = TrueFalse({ onSelect: (v) => correct(v) });
    else { answers = AnswerGrid({ onSelect: (i) => correct(i) }); answers.setOptions(q.options, { images: q.optionImages }); }
    answersHost.replaceChildren(answers);
    return p;
  }

  async function correct(chosen) {
    if (!open || !alive) return;
    open = false;
    const q = cur();
    const ratio = Math.max(0, ring.remaining / (DIFFICULTIES[q.d].seconds * 1000));
    ring.stop(); answers.lock(); card.closeZoom();
    const ok = chosen !== null && chosen === q.correct;
    try {
      if (chosen !== null) await wait(450, ctx.signal);                       // 1. pausa dramática
      if (!alive) return;
      answers.reveal({ correct: q.correct, chosen });                         // 2. corrección
      results.push({ q, ok });
      if (ok) {                                                               // 3a. acierto
        streak++; hits++;
        const pts = pointsForAnswer({ difficulty: q.d, remainingRatio: ratio, streak });
        ctx.sfx.play('correct', { combo: streak });
        combo.set(streak); progress.mark(n, true);
        lumi.setMood(streak >= 5 ? 'celebrate' : 'cheer', 2200);
        showVerdict(true, { points: pts, bonus: streak >= 3 ? `Racha ×${streak}` : null, at: card });
        const from = q.t === 'truefalse' ? answers.children[chosen ? 0 : 1] : answers.buttons[chosen];
        score.add(pts, { from });
      } else {                                                                // 3b. fallo o tiempo agotado
        streak = 0;
        ctx.sfx.play(chosen === null ? 'timeUp' : 'wrong');
        if (chosen !== null) ctx.fx.shake(card, { intensity: 5 });
        combo.set(0); progress.mark(n, false);
        lumi.setMood('sad-soft', 2400);
        showVerdict(chosen === null ? null : false, { at: card });
      }
      await wait(ok ? 650 : 500, ctx.signal);
      if (!alive) return;
      if (q.explanation) card.showExplanation(q.explanation, { correct: ok });   // 4. explicación (si el autor la escribió) + siguiente
      next.setLabel(n + 1 >= total() ? 'Ver cómo ha ido' : 'Siguiente');
      next.hidden = false;
      fx.popIn(next, { duration: 380 });
      next.focus({ preventScroll: true });
      requestAnimationFrame(() => next.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }));   // en móvil la explicación puede empujarlo fuera
    } catch { /* la vista se cerró */ }
  }

  async function advance() {
    if (open || over || !alive) return;
    next.hidden = true;
    n++;
    if (n >= total()) { finish(); return; }
    progress.setCurrent(n);
    await paintQuestion(true);
    if (!alive) return;
    ring.start(DIFFICULTIES[cur().d].seconds * 1000);
    open = true;
  }

  function finish() {
    over = true; open = false;
    ring.stop(); layout.setMedia(null);
    const all = total(), perfect = hits === all;
    ctx.sfx.play(perfect ? 'win' : 'achievement');
    if (perfect) ctx.particles.confetti({ count: 80 });
    lumi.setMood(perfect ? 'celebrate' : 'happy');
    endLumi.setMood(perfect ? 'celebrate' : 'happy');
    card.hidden = true; answersHost.hidden = true; tag.parentNode.hidden = true; ring.hidden = true; doneMark.hidden = false;
    const again = Button({ label: questions.length > count ? 'Probar con otras' : 'Repetir la prueba', icon: 'recargar', variant: 'secondary', onClick: () => begin(true) });
    const back = Button({ label: 'Volver al editor', icon: 'editar', variant: 'primary', attrs: { 'data-pq': 'trial-volver' }, onClick: () => exit() });
    summary.replaceChildren(
      h('div.pq-trial__end-head',
        h('div.pq-trial__end-lumi', { aria: { hidden: 'true' } }, endLumi.el),
        h('h2.pq-trial__end-title', perfect ? '¡Prueba perfecta!' : '¡Prueba terminada!'),
        h('p.pq-trial__end-sub', `Has acertado ${hits} de ${all}. Así verán tus preguntas los jugadores.`),
        h('p.pq-trial__end-note', 'Era solo una prueba: no cuenta para premios ni clasificaciones.')),
      h('div.pq-trial__end-actions', again, back),
      h('ol.pq-trial__list', { aria: { label: 'Preguntas de la prueba' } }, results.map(({ q, ok }, i) => h('li', { class: ['pq-trial__item', ok ? 'is-ok' : 'is-bad'] },
        h('span.pq-trial__mark', { aria: { hidden: 'true' } }, glyph(ok ? 'check' : 'cross')),
        q.image || q.optionImages ? PictureThumb(q.image ?? q.optionImages[q.correct], { size: 'xs', decorative: true }) : null,
        h('span.pq-trial__q', h('span.sr-only', ok ? 'Acertada: ' : 'Fallada: '), q.text),
        IconButton({ icon: 'editar', label: `Editar la pregunta ${i + 1}`, size: 'sm', onClick: () => exit({ editId: q.id }) })))));
    summary.hidden = false;
    summary.closest('.pq-trial')?.classList.add('is-over');
    fx.stagger([...summary.children], { step: 70 });
    back.focus({ preventScroll: true });
    // En móvil la última explicación pudo desplazar la vista: el resumen empieza arriba, con el marcador entero.
    for (const s of [document.scrollingElement, layout, layout.col]) if (s) s.scrollTop = 0;
  }

  function begin(animate = false) {
    set = shuffled(questions).slice(0, count).map(playable);
    n = 0; streak = 0; hits = 0; over = false; results.length = 0;
    progress.reset({ total: set.length, index: 0 });
    score.set(0, { animate: false }); combo.set(0, { sound: false });
    summary.closest('.pq-trial')?.classList.remove('is-over');
    ring.hidden = false; doneMark.hidden = true; summary.hidden = true; card.hidden = false; answersHost.hidden = false; tag.parentNode.hidden = false; next.hidden = true;
    paintQuestion(animate);
    ring.start(DIFFICULTIES[cur().d].seconds * 1000);
    open = true;
  }

  function exit(result = {}) {
    if (!alive) return;
    onExit?.(result);
  }

  const offKeys = ctx.keys({ Enter: () => { if (!next.hidden) next.press(); else return false; }, Escape: () => exit() });

  return {
    el: layout,
    get score() { return score.value; },
    start() {
      ctx.fx.starfield.setIntensity(.55);
      ctx.music.play('juego');
      begin(false);
      exitBtn.focus({ preventScroll: true });
    },
    destroy() {
      if (!alive) return;
      alive = false; open = false;
      ring.stop(); offKeys(); card.closeZoom(); lumi.destroy(); endLumi.destroy(); ctx.tts.cancel();
      ctx.fx.starfield.setIntensity(1);
      ctx.music.play('menu');
      layout.remove();
    },
    describe: () => `${fmtNumber(hits)} / ${total()}`,
  };
}
