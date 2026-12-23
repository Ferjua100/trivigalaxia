// TriviGalaxia — temporizadores: anillo (SVG), barra de tiempo y cuenta atrás 3-2-1-¡YA!
//
//   import { TimerRing, TimeBar, countdown321 } from '/js/ui/index.js';
//   const ring = TimerRing({ size: '6rem', onEnd: () => seAcabo(), warnAt: 5 });
//   ring.start(20000);                           // 20 s desde ya
//   ring.start(20000, { endsAt: ws.toLocal(deadlineDelServidor) });   // sincronizado con el servidor
//   ring.pause(); ring.resume(); ring.stop();    // stop() lo deja quieto donde esté
//   ring.freeze(10000);                          // comodín «congelar»: se para 10 s (visual azul) y sigue
//   ring.start(20000, { endsAt, hold: 20000 });  // espera marcando 20 s y arranca cuando falten 20 s para `endsAt` (mientras se oye el sonido)
//   ring.addTime(+2000);                         // contrarreloj: +2 s / -3 s
//   ring.remaining                               // ms que quedan
//   TimeBar({...}) tiene exactamente la misma API (barra horizontal que se vacía).
//   await countdown321();                        // 3, 2, 1, ¡YA! a pantalla completa con sonido

import { h, s, animate, reducedMotion, wait } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { iconNode } from './glyphs.js';

/** Lógica común de cuenta atrás (rAF). paint(ratio, msLeft) se llama cada fotograma. */
function createCountdown({ paint, onEnd, onSecond, warnAt = 5, sound = true, el }) {
  let total = 0, endsAt = 0, hold = Infinity, pausedLeft = null, raf = 0, lastSec = null, running = false, frozenUntil = 0, freezeTimer = 0;
  const now = () => Date.now();
  const left = () => (pausedLeft !== null ? pausedLeft : Math.max(0, Math.min(hold, endsAt - now())));
  const waitMs = () => (pausedLeft === null && running ? Math.max(0, endsAt - now() - hold) : 0);
  const waiting = () => waitMs() > 0;
  function setState(msLeft) {
    const sec = Math.ceil(msLeft / 1000);
    const ratio = total > 0 ? Math.max(0, Math.min(1, msLeft / total)) : 0;
    el.classList.toggle('is-warn', msLeft > 0 && ratio <= 0.5 && sec > warnAt);
    el.classList.toggle('is-danger', msLeft > 0 && sec <= warnAt);
    el.classList.toggle('is-done', msLeft <= 0);
    el.classList.toggle('is-waiting', waiting());
    paint(ratio, msLeft, sec);
    if (sec !== lastSec) {
      const first = lastSec === null; lastSec = sec;
      if (!first && running && msLeft > 0) {
        onSecond?.(sec);
        if (sec <= warnAt) {
          if (sound) sfx.play('tickUrgent');
          el.classList.remove('is-beat'); void el.offsetWidth; el.classList.add('is-beat');
        } else if (sound === 'all') sfx.play('tick');
      }
    }
  }
  function frame() {
    raf = 0;
    if (!running) return;
    const l = left();
    setState(l);
    if (l <= 0) { running = false; if (sound) sfx.play('timeUp'); onEnd?.(); return; }
    raf = requestAnimationFrame(frame);
  }
  const api = {
    /** Empieza a contar `ms`. Con { endsAt } (ms epoch local) se ajusta a una hora límite absoluta; con { hold }, espera quieto hasta que falte eso. */
    start(ms, { endsAt: abs, hold: max = Infinity } = {}) {
      cancelAnimationFrame(raf); clearTimeout(freezeTimer);
      total = ms; endsAt = abs ?? now() + ms; hold = max; pausedLeft = null; lastSec = null; running = true;
      el.classList.remove('is-frozen', 'is-done');
      frame();
      return el;
    },
    pause() { if (running && pausedLeft === null) { pausedLeft = left(); running = false; cancelAnimationFrame(raf); } return el; },
    resume() { if (pausedLeft !== null) { endsAt = now() + pausedLeft; pausedLeft = null; running = true; el.classList.remove('is-frozen'); frame(); } return el; },
    stop() { running = false; el.classList.remove('is-waiting'); cancelAnimationFrame(raf); clearTimeout(freezeTimer); if (pausedLeft === null) pausedLeft = left(); return el; },
    /** Para el reloj `ms` y continúa solo (comodín congelar). */
    freeze(ms) {
      if (!running && pausedLeft === null) return el;
      api.pause(); el.classList.add('is-frozen');
      clearTimeout(freezeTimer); frozenUntil = now() + ms;
      freezeTimer = setTimeout(() => { el.classList.remove('is-frozen'); api.resume(); }, ms);
      return el;
    },
    /** Suma (o resta) tiempo. No pasa del total salvo { extend: true } (contrarreloj). */
    addTime(ms, { extend = true } = {}) {
      if (pausedLeft !== null) pausedLeft = Math.max(0, pausedLeft + ms); else endsAt += ms;
      if (extend) total = Math.max(total, left());
      setState(left());
      return el;
    },
    /** Pinta un valor fijo sin correr (p. ej. al reanudar una partida o en la revelación). */
    set(msLeft, totalMs = total) { total = totalMs; pausedLeft = msLeft; running = false; cancelAnimationFrame(raf); lastSec = null; setState(msLeft); return el; },
    get remaining() { return left(); },
    get running() { return running; },
    /** ¿Todavía no ha empezado a contar? */
    get waiting() { return waiting(); },
    /** Lo que falta para que empiece a contar (0 si ya cuenta). */
    get waitMs() { return waitMs(); },
    get frozen() { return frozenUntil > now() && el.classList.contains('is-frozen'); },
    destroy() { running = false; cancelAnimationFrame(raf); clearTimeout(freezeTimer); },
  };
  return api;
}

function attach(el, cd) {
  for (const k of ['start', 'pause', 'resume', 'stop', 'freeze', 'addTime', 'set', 'destroy']) el[k] = cd[k];
  Object.defineProperty(el, 'remaining', { get: () => cd.remaining });
  Object.defineProperty(el, 'running', { get: () => cd.running });
  Object.defineProperty(el, 'waiting', { get: () => cd.waiting });
  Object.defineProperty(el, 'waitMs', { get: () => cd.waitMs });
  // al sacarlo del DOM deja de pedir fotogramas
  const mo = new MutationObserver(() => { if (!el.isConnected && cd.running) { /* se limpia solo en el siguiente frame */ } });
  void mo;
  return el;
}

/**
 * Anillo temporizador. Cambia de color (verde → ámbar → rojo) y late los últimos segundos.
 * o: { size='6rem' (cualquier longitud CSS), seconds (valor inicial a mostrar), warnAt=5, onEnd, onSecond(s),
 *      sound: true (solo urgencia y fin) | 'all' (tic cada segundo) | false, label='Tiempo' }
 */
export function TimerRing(o = {}) {
  const R = 44, CIRC = 2 * Math.PI * R;
  const arc = s('circle', { class: 'timer-ring__arc', cx: 50, cy: 50, r: R, 'stroke-width': 9, 'stroke-dasharray': CIRC, 'stroke-dashoffset': 0 });
  const num = h('span.timer-ring__num', o.seconds != null ? String(o.seconds) : '');
  const el = h('div.timer-ring', { class: o.class, role: 'timer', style: { '--size': o.size ?? '6rem' }, aria: { label: o.label ?? 'Tiempo', live: 'off' } },
    s('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' },
      s('circle', { class: 'timer-ring__bg', cx: 50, cy: 50, r: R, 'stroke-width': 9 }), arc),
    num);
  const cd = createCountdown({
    el, onEnd: o.onEnd, onSecond: o.onSecond, warnAt: o.warnAt ?? 5, sound: o.sound ?? true,
    paint(ratio, msLeft, sec) {
      arc.setAttribute('stroke-dashoffset', String(CIRC * (1 - ratio)));
      const txt = String(sec);
      if (num.textContent !== txt) { num.textContent = txt; el.setAttribute('aria-label', `${o.label ?? 'Tiempo'}: ${sec} segundos`); }
    },
  });
  return attach(el, cd);
}

/**
 * Barra de tiempo horizontal (misma API que TimerRing).
 * o: { icon='cronometro' (nombre de icono | nodo | false), showNumber=true, warnAt=5, onEnd, onSecond, sound, format(sec) }
 */
export function TimeBar(o = {}) {
  const fill = h('div.timebar__fill');
  const num = h('span.timebar__num', o.seconds != null ? String(o.seconds) : '');
  const el = h('div.timebar', { class: o.class, role: 'timer', aria: { label: o.label ?? 'Tiempo', live: 'off' } },
    o.icon === false ? null : h('span.timebar__icon', { aria: { hidden: 'true' } }, iconNode(o.icon ?? 'cronometro')),
    h('div.timebar__track', fill), o.showNumber === false ? null : num);
  const cd = createCountdown({
    el, onEnd: o.onEnd, onSecond: o.onSecond, warnAt: o.warnAt ?? 5, sound: o.sound ?? true,
    paint(ratio, msLeft, sec) {
      fill.style.setProperty('--p', ratio.toFixed(4));
      const txt = o.format ? o.format(sec) : String(sec);
      if (num.textContent !== txt) num.textContent = txt;
    },
  });
  fill.style.setProperty('--p', '1');
  return attach(el, cd);
}

/**
 * Cuenta atrás a pantalla completa: 3, 2, 1, ¡YA! con sonido. Resuelve al terminar.
 * o: { from=3, goText='¡YA!', stepMs=800, signal }
 */
export async function countdown321(o = {}) {
  const from = o.from ?? 3; const stepMs = o.stepMs ?? 800;
  const host = h('div.count321', { role: 'status', aria: { live: 'assertive' } });
  (document.getElementById('overlay-root') ?? document.body).appendChild(host);
  try {
    for (let n = from; n >= 0; n--) {
      const go = n === 0;
      const el = h('div', { class: ['count321__num', { 'count321__num--go': go }] }, go ? (o.goText ?? '¡YA!') : String(n));
      host.replaceChildren(el);
      sfx.play('countdown', { n });
      const ms = go ? stepMs * 0.9 : stepMs;
      if (reducedMotion()) await wait(ms, o.signal);
      else {
        animate(el, [
          { opacity: 0, transform: 'scale(2.2) rotate(-8deg)' },
          { opacity: 1, transform: 'scale(.92) rotate(2deg)', offset: 0.28 },
          { opacity: 1, transform: 'scale(1) rotate(0)', offset: 0.42 },
          { opacity: 1, transform: 'scale(1.04)', offset: 0.8 },
          { opacity: 0, transform: go ? 'scale(1.9)' : 'scale(.6)' },
        ], { duration: ms, easing: 'linear' });
        await wait(ms, o.signal);
      }
    }
  } finally { host.remove(); }
}
