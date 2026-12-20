// TriviGalaxia — efectos de pantalla: sacudida suave, destello, texto flotante y
// transición «salto al hiperespacio».
//
//   import { shake, flash, floatText, hyperspace } from '/js/fx/screen.js';
//   shake();                                   // sacudida suave de toda la vista (al fallar)
//   shake(tarjetaEl, { intensity: 10 });       // o de un elemento
//   flash({ color: '#fff', opacity: .7 });     // destello a pantalla completa
//   floatText('+150', botonEl, { color: 'var(--coin)' });
//   const hs = hyperspace();  await hs.peak;  /* cambiar la pantalla aquí */  await hs.done;

import { h, animate, centerOf, reducedMotion } from '../core/dom.js';
import { particles } from './particles.js';
import { starfield } from './starfield.js';

const overlayRoot = () => document.getElementById('fx-layer') ?? document.body;

/** Sacudida suave. target por defecto: la vista actual. opts: { intensity=7 (px), duration=380 } */
export function shake(target, opts = {}) {
  const el = target instanceof Element ? target : (document.getElementById('view') ?? document.body);
  if (target && !(target instanceof Element)) opts = target;
  if (reducedMotion()) return Promise.resolve();
  const i = opts.intensity ?? 7;
  const frames = [0, -1, 0.9, -0.7, 0.5, -0.3, 0.15, 0].map((k, n) => ({
    transform: `translate(${k * i}px, ${(n % 2 ? 0.35 : -0.35) * k * i}px) rotate(${k * 0.35}deg)`,
  }));
  return animate(el, frames, { duration: opts.duration ?? 380, easing: 'linear', fill: 'none' }).finished;
}

/** Destello a pantalla completa. opts: { color='#fff', opacity=.6, duration=420 } */
export function flash(opts = {}) {
  const el = h('div.fx-flash', { style: { background: opts.color ?? '#fff' }, aria: { hidden: 'true' } });
  overlayRoot().appendChild(el);
  const max = reducedMotion() ? Math.min(0.25, opts.opacity ?? 0.6) : (opts.opacity ?? 0.6);
  return animate(el, [{ opacity: 0 }, { opacity: max, offset: 0.18 }, { opacity: 0 }], { duration: opts.duration ?? 420, easing: 'linear' })
    .finished.then(() => el.remove());
}

/**
 * Texto que sube flotando y se desvanece («+150», «¡Combo x3!»).
 * at: elemento o { x, y }. opts: { color, size ('sm'|'md'|'lg'|'xl'), rise=70, duration=1100, icon: nodo }
 */
export function floatText(text, at, opts = {}) {
  const { x, y } = centerOf(at);
  const el = h('div.fx-float', { class: `fx-float--${opts.size ?? 'md'}`, style: { left: `${x}px`, top: `${y}px`, color: opts.color }, aria: { hidden: 'true' } },
    opts.icon ?? null, h('span', text));
  overlayRoot().appendChild(el);
  const rise = opts.rise ?? 70;
  return animate(el, [
    { opacity: 0, transform: 'translate(-50%, -50%) scale(.4)' },
    { opacity: 1, transform: `translate(-50%, calc(-50% - ${rise * 0.3}px)) scale(1.15)`, offset: 0.18 },
    { opacity: 1, transform: `translate(-50%, calc(-50% - ${rise * 0.6}px)) scale(1)`, offset: 0.6 },
    { opacity: 0, transform: `translate(-50%, calc(-50% - ${rise}px)) scale(.95)` },
  ], { duration: opts.duration ?? 1100, easing: 'out' }).finished.then(() => el.remove());
}

/**
 * Salto al hiperespacio: las estrellas se estiran, rayas de luz, destello y... nueva pantalla.
 * Devuelve { peak, done }: `peak` se cumple en el momento de máximo destello (cambia ahí el contenido),
 * `done` cuando todo ha terminado. opts: { duration=900 }
 */
export function hyperspace(opts = {}) {
  const total = opts.duration ?? 900;
  if (reducedMotion()) {
    const el = h('div.fx-flash', { style: { background: 'var(--bg-deep)' }, aria: { hidden: 'true' } });
    overlayRoot().appendChild(el);
    const a = animate(el, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 2 });
    return { peak: Promise.resolve(), done: a.finished.then(() => el.remove()) };
  }
  const tPeak = total * 0.52;
  starfield.warp(1, tPeak + 60);
  particles.warpLines({ duration: (tPeak + 120) / 1000 });
  const el = h('div.fx-hyper', { aria: { hidden: 'true' } }, h('div.fx-hyper__core'));
  overlayRoot().appendChild(el);
  const core = el.firstChild;
  animate(core, [
    { transform: 'scale(.05)', opacity: 0 },
    { transform: 'scale(.5)', opacity: 0.55, offset: 0.35 },
    { transform: 'scale(3.2)', opacity: 1, offset: 0.52 },
    { transform: 'scale(4)', opacity: 0 },
  ], { duration: total, easing: 'linear' });
  const anim = animate(el, [
    { opacity: 0 }, { opacity: 0.25, offset: 0.3 }, { opacity: 1, offset: 0.52 }, { opacity: 1, offset: 0.58 }, { opacity: 0 },
  ], { duration: total, easing: 'linear' });
  const peak = new Promise((r) => setTimeout(r, tPeak));
  const done = anim.finished.then(() => el.remove());
  return { peak, done };
}
