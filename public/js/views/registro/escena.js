// TriviGalaxia — piezas comunes de las pantallas de acceso (registro, entrar, recuperar, código secreto).
//
//   import { AuthScene, StepBar, REGISTRO_PASOS, cooldown, safeReturnPath, pendingCode, rememberNewDay } from './registro/escena.js';
//
//   const escena = AuthScene(ctx, { mood: 'wave', say: '¡Hola!', back: () => ctx.back('/'), title: 'Entrar', content: [...], footer: [...] });
//   return { el: escena.el, onShow: escena.onShow };
//   escena.say('¡Casi!', 'sad-soft');           // Lumi cambia de frase (y de gesto un momento)
//
// CSS: /css/views/registro.css (clases .registro-*), que cargan las cuatro pantallas.

import { h, fx, fmtTime, animate } from '../../core/dom.js';
import { BackButton, IconButton, Panel, SpeechBubble, tooltip } from '../../ui/index.js';
import { glyph } from '../../ui/glyphs.js';
import { createMascot, logoEl, planetEl } from '../../art/index.js';

const DECO = [
  { id: 'lengua', colors: ['#FF9ECD', '#F0569A', '#FFE66D'], style: 'stripes' },
  { id: 'cultura', colors: ['#FFD166', '#FF9F1C', '#EF476F'], style: 'spots' },
  { id: 'espacio', colors: ['#B79CFF', '#5E60CE', '#FFD166'], style: 'rings' },
];

/** Pasos del asistente de registro (#/registro + #/codigo-secreto). «Adulto»: PIN de la zona de adultos (SPEC §10). */
export const REGISTRO_PASOS = ['Apodo', 'Contraseña', 'Curso', 'Avatar', 'Adulto', 'Código'];

/** Solo rutas internas de la app («/tienda»); cualquier otra cosa se descarta. */
export function safeReturnPath(volver) {
  if (typeof volver !== 'string') return null;
  if (!/^\/[A-Za-z0-9_\-/:.?=&%]*$/.test(volver) || volver.startsWith('//')) return null;
  if (['/', '/entrar', '/registro', '/recuperar'].includes(volver.split('?')[0])) return null;
  return volver;
}

/* ------------------------------------------------------------------ */
/* Código de recuperación pendiente de guardar                          */
/* ------------------------------------------------------------------ */
// El servidor enseña el código UNA sola vez (registro / recuperación). Se guarda en sessionStorage (solo esta pestaña)
// hasta que el jugador marca «Lo he guardado», para que una recarga accidental no lo pierda. Lo pinta #/codigo-secreto.
const PENDING_KEY = 'tg:codigo-pendiente';
export const pendingCode = {
  /** @returns {{ username: string, code: string, origin: 'registro'|'recuperar', volver: string|null } | null} */
  get() {
    try { const o = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null'); return o && typeof o.code === 'string' && typeof o.username === 'string' ? o : null; } catch { return null; }
  },
  set(data) { try { sessionStorage.setItem(PENDING_KEY, JSON.stringify(data)); } catch { /* modo privado: seguimos con lo que hay en memoria */ } memory = data; },
  clear() { try { sessionStorage.removeItem(PENDING_KEY); } catch { /* */ } memory = null; },
  /** Lo guardado para este jugador (o null). Si la pestaña no deja usar sessionStorage, lo que haya en memoria. */
  for(username) {
    const p = this.get() ?? memory;
    return p && username && p.username.toLowerCase() === String(username).toLowerCase() ? p : null;
  },
};
let memory = null;

/** La respuesta de registro / login / recuperación trae `newDay` (racha del día): lo deja donde lo espera el inicio. */
export function rememberNewDay(ctx, res) {
  const meta = ctx.store.get('meta') ?? {};
  ctx.store.set('meta', { notices: {}, ...meta, newDay: res?.newDay ?? meta.newDay ?? null });
}

/* ------------------------------------------------------------------ */
/* Barra de pasos                                                       */
/* ------------------------------------------------------------------ */

/**
 * Barra de pasos de un asistente. o: { steps: ['Apodo', ...], current = 0, label }
 * Métodos: setCurrent(i) · Propiedad: current
 */
export function StepBar(o = {}) {
  const steps = o.steps ?? [];
  let current = o.current ?? 0;
  const items = steps.map((name, i) => h('li.registro-steps__item',
    h('span.registro-steps__dot', h('span.registro-steps__num', String(i + 1)), h('span.registro-steps__check', glyph('check'))),
    h('span.registro-steps__name', name)));
  const el = h('ol.registro-steps', { aria: { label: o.label ?? 'Pasos' } }, items);
  const sr = h('span.sr-only', { role: 'status' });
  const wrap = h('div.registro-steps-wrap', el, sr);
  function sync(announce) {
    items.forEach((li, i) => {
      li.classList.toggle('is-done', i < current);
      li.classList.toggle('is-current', i === current);
      if (i === current) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    wrap.style.setProperty('--registro-progress', String(steps.length > 1 ? current / (steps.length - 1) : 1));
    if (announce) sr.textContent = `Paso ${current + 1} de ${steps.length}: ${steps[current]}`;
  }
  wrap.setCurrent = (i) => {
    const prev = current; current = Math.max(0, Math.min(steps.length - 1, i)); sync(true);
    if (current !== prev) fx.bump(items[current].firstChild, { duration: 360 });
    return wrap;
  };
  Object.defineProperty(wrap, 'current', { get: () => current });
  sync(false);
  return wrap;
}

/* ------------------------------------------------------------------ */
/* Escena de acceso: Lumi que guía + panel                              */
/* ------------------------------------------------------------------ */

/**
 * @param {object} ctx  contexto de la vista
 * @param {object} o    { mood, say, back: fn | false, title, subtitle, steps: nodo (StepBar), content: [nodos], footer: [nodos],
 *                        logoHref = '#/', settings = true, class }
 * @returns {{ el, panel, lumi, bubble, titleEl, body, footer, say(texto, gesto?, ms?), setTitle(t, sub?), onShow() }}
 */
export function AuthScene(ctx, o = {}) {
  const lumi = createMascot({ size: 190, mood: o.mood ?? 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const bubble = SpeechBubble({ text: o.say ?? '', tail: 'left', class: 'registro-guide__bubble' });

  const back = o.back === false ? h('span.registro-top__gap') : BackButton({ onClick: o.back ?? (() => ctx.back('/')) });
  const logo = h('a.registro-top__logo', { href: o.logoHref ?? '#/', aria: { label: 'TriviGalaxia: portada' } }, logoEl({ size: null, variant: 'horizontal', title: '' }));
  const ajustes = o.settings === false ? h('span.registro-top__gap') : IconButton({ icon: 'ajustes', label: 'Ajustes de sonido y accesibilidad', round: true, onClick: () => ctx.navigate('/ajustes') });
  if (o.settings !== false) tooltip(ajustes, 'Ajustes');
  const top = h('header.registro-top', back, logo, ajustes);

  const titleEl = h('h1.registro-title', o.title ?? '');
  const subEl = h('p.registro-sub', o.subtitle ?? ''); subEl.hidden = !o.subtitle;
  const body = h('div.registro-content', o.content ?? null);
  const footer = h('div.registro-footer', o.footer ?? null);
  const panel = Panel({ variant: 'glass', pad: 'lg', class: 'registro-panel', tag: 'div' },
    o.steps ?? null, h('div.registro-head', titleEl, subEl), body, footer);

  const guide = h('aside.registro-guide', { aria: { label: 'Lumi te ayuda' } }, h('div.registro-guide__lumi', lumi.el), bubble);
  const deco = h('div.registro-deco', { aria: { hidden: 'true' } },
    h('span.registro-deco__p.registro-deco__p--a', planetEl(DECO[0], { size: null, animated: false })),
    h('span.registro-deco__p.registro-deco__p--b', planetEl(DECO[1], { size: null, animated: false, face: true })),
    h('span.registro-deco__p.registro-deco__p--c', planetEl(DECO[2], { size: null, animated: false })));

  const el = h('section', { class: ['registro-scene', o.class] }, deco, top, h('div.registro-body', guide, panel));

  return {
    el, panel, lumi, bubble, titleEl, body, footer, top,
    /** Lumi dice otra cosa; `gesto` dura `ms` y vuelve al anterior (0 = se queda). */
    say(text, mood, ms = 2400) {
      if (text != null && bubble.textContent !== text) bubble.setText(text);
      if (mood) lumi.setMood(mood, ms);
    },
    setTitle(t, sub) { titleEl.textContent = t ?? ''; subEl.textContent = sub ?? ''; subEl.hidden = !sub; },
    onShow() {
      fx.fadeIn(deco, { duration: 600 });
      fx.popIn(bubble, { duration: 420, delay: 120 });
    },
  };
}

/* ------------------------------------------------------------------ */
/* Bloqueo con cuenta atrás (límite de frecuencia del servidor)         */
/* ------------------------------------------------------------------ */

/**
 * Cuenta atrás de «demasiados intentos». Guarda el final en sessionStorage para que una recarga no la reinicie.
 *   const lock = cooldown(ctx, { key: 'entrar', button, note, text: (t) => `Podrás probar otra vez en ${t}.`, onEnd });
 *   lock.start(segundos, { scope: apodo });   lock.active;   lock.scope;   lock.clear();
 * `note` es un nodo (role="status") donde se escribe el mensaje; se oculta al terminar.
 */
export function cooldown(ctx, { key, button, note, text, onEnd, onTick }) {
  const storeKey = `tg:espera:${key}`;
  let until = 0, scope = null, timer = 0;
  const paint = () => {
    const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    if (left <= 0) { stop(true); return; }
    note.textContent = text(fmtTime(left), left);
    onTick?.(left);
  };
  function stop(finished) {
    clearInterval(timer); timer = 0; until = 0;
    try { sessionStorage.removeItem(storeKey); } catch { /* */ }
    note.hidden = true; note.textContent = '';
    button?.setDisabled(false);
    if (finished) onEnd?.();
  }
  const api = {
    get active() { return until > Date.now(); },
    get scope() { return scope; },
    start(seconds, opts = {}) {
      const s = Math.max(1, Math.min(3600, Math.ceil(Number(seconds) || 60)));
      until = opts.until ?? Date.now() + s * 1000; scope = opts.scope ?? null;
      try { sessionStorage.setItem(storeKey, JSON.stringify({ until, scope })); } catch { /* */ }
      note.hidden = false; button?.setDisabled(true);
      clearInterval(timer); timer = setInterval(paint, 500); paint();
      if (!opts.silent) animate(note, [{ transform: 'scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'spring', fill: 'none' });
    },
    clear() { if (until) stop(false); },
  };
  ctx.onCleanup(() => clearInterval(timer));
  // ¿quedaba una espera a medias de antes de recargar?
  try {
    const saved = JSON.parse(sessionStorage.getItem(storeKey) ?? 'null');
    if (saved && saved.until > Date.now() + 900) api.start(0, { until: saved.until, scope: saved.scope, silent: true });
    else sessionStorage.removeItem(storeKey);
  } catch { /* */ }
  return api;
}

/** Segundos de espera que pide un 429 (cabecera Retry-After o details.retryAfterSeconds). */
export const retrySeconds = (err) => Number(err?.retryAfter) || Number(err?.details?.retryAfterSeconds) || 60;
