// TriviGalaxia — utilidades de DOM, animación y formato. Sin dependencias.

const SVG_NS = 'http://www.w3.org/2000/svg';
const root = document.documentElement;

/* ------------------------------------------------------------------ */
/* Creación de nodos                                                    */
/* ------------------------------------------------------------------ */

/** Une clases: cx('a', cond && 'b', ['c'], { d: true }) → 'a b c d' */
export function cx(...parts) {
  const out = [];
  for (const p of parts) {
    if (!p) continue;
    if (typeof p === 'string') out.push(p);
    else if (Array.isArray(p)) { const s = cx(...p); if (s) out.push(s); }
    else if (typeof p === 'object') { for (const k in p) if (p[k]) out.push(k); }
  }
  return out.join(' ');
}

function setStyle(el, style) {
  if (typeof style === 'string') { el.style.cssText = style; return; }
  for (const k in style) {
    const v = style[k];
    if (v == null || v === false) continue;
    if (k.startsWith('--') || k.includes('-')) el.style.setProperty(k, String(v));
    else el.style[k] = v;
  }
}

function appendChildren(el, children) {
  for (const c of children) {
    if (c == null || c === false || c === true) continue;
    if (Array.isArray(c)) appendChildren(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

function applyProps(el, props, isSvg) {
  for (const key in props) {
    const v = props[key];
    if (v == null || v === false) continue;
    if (key === 'class' || key === 'className') {
      const c = cx(v);
      if (c) el.setAttribute('class', c);
    } else if (key === 'style') setStyle(el, v);
    else if (key === 'dataset') { for (const d in v) if (v[d] != null && v[d] !== false) el.dataset[d] = v[d]; }
    else if (key === 'aria') { for (const a in v) if (v[a] != null) el.setAttribute(`aria-${a}`, String(v[a])); }
    else if (key === 'ref') { if (typeof v === 'function') v(el); else v.current = el; }
    else if (key === 'text') el.textContent = String(v);
    else if (key.startsWith('on:')) el.addEventListener(key.slice(3), v);
    else if (key.startsWith('on') && typeof v === 'function') el.addEventListener(key.slice(2).toLowerCase(), v);
    else if (key === 'attrs') { for (const a in v) if (v[a] != null && v[a] !== false) el.setAttribute(a, v[a] === true ? '' : String(v[a])); }
    else if (!isSvg && key in el && typeof v !== 'string') { try { el[key] = v; } catch { el.setAttribute(key, String(v)); } }
    else el.setAttribute(key, v === true ? '' : String(v));
  }
}

/**
 * Crea un elemento HTML.
 *   h('button', { class: ['btn', { big }], dataset: { id: 3 }, style: { '--x': 1 },
 *                 'on:click': fn, ref: (el) => ..., aria: { label: 'Cerrar' } }, 'Texto', nodo)
 * `tag` admite atajo de clases e id: h('div.panel.panel--glass#caja').
 * props es opcional: h('p', 'hola') también vale. Los hijos null/false se ignoran.
 * Nunca interpreta HTML: las cadenas son siempre texto (seguro frente a XSS).
 */
export function h(tag, props, ...children) {
  let id = null; const classes = [];
  const name = tag.replace(/([.#])([\w-]+)/g, (_, kind, val) => { if (kind === '.') classes.push(val); else id = val; return ''; }) || 'div';
  const el = document.createElement(name);
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  if (props != null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    children.unshift(props); props = null;
  }
  if (props) {
    if (classes.length && (props.class || props.className)) {
      props = { ...props, class: [classes, props.class ?? props.className] }; delete props.className;
    }
    applyProps(el, props, false);
  }
  appendChildren(el, children);
  return el;
}

/** Igual que h() pero en el espacio de nombres SVG: s('svg', { viewBox: '0 0 24 24' }, s('path', { d })) */
export function s(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  if (props != null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    children.unshift(props); props = null;
  }
  if (props) applyProps(el, props, true);
  appendChildren(el, children);
  return el;
}

/** Fragmento con varios hijos. */
export function frag(...children) {
  const f = document.createDocumentFragment();
  appendChildren(f, children);
  return f;
}

/** Vacía un nodo. */
export function clear(el) {
  if (el) el.replaceChildren();
  return el;
}

/** Sustituye el contenido de `parent` por `nodes`. Devuelve parent. */
export function mount(parent, ...nodes) {
  const f = document.createDocumentFragment();
  appendChildren(f, nodes);
  parent.replaceChildren(f);
  return parent;
}

/** Añade hijos (mismas reglas que h). */
export function append(parent, ...nodes) {
  appendChildren(parent, nodes);
  return parent;
}

/** addEventListener que devuelve la función para quitarlo. */
export function on(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  return () => target.removeEventListener(type, fn, opts);
}

let uidN = 0;
/** Id único para enlazar label/aria. */
export const uid = (prefix = 'tg') => `${prefix}-${(++uidN).toString(36)}`;

/* ------------------------------------------------------------------ */
/* Movimiento                                                           */
/* ------------------------------------------------------------------ */

/** ¿Hay que reducir el movimiento? (clase .reduce-motion en <html>, la gestiona settings.js) */
export const reducedMotion = () => root.classList.contains('reduce-motion');

/** Curvas disponibles por nombre para animate(): 'out', 'in', 'inOut', 'back', 'spring', 'bounce', 'elastic'. */
export const EASE = {
  linear: 'linear',
  out: 'cubic-bezier(.22, 1, .36, 1)',
  in: 'cubic-bezier(.55, 0, .9, .3)',
  inOut: 'cubic-bezier(.65, 0, .35, 1)',
  back: 'cubic-bezier(.34, 1.56, .64, 1)',
  backIn: 'cubic-bezier(.36, 0, .66, -.56)',
  spring: 'cubic-bezier(.34, 1.56, .64, 1)',
  bounce: 'cubic-bezier(.34, 1.56, .64, 1)',
  elastic: 'cubic-bezier(.34, 1.8, .5, 1)',
};
if (typeof CSS !== 'undefined' && CSS.supports?.('animation-timing-function', 'linear(0, 1)')) {
  EASE.spring = 'linear(0, .009, .035 2.1%, .141 4.4%, .723 12.9%, .938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, .991, .977 51%, .974 53.8%, .975 57.1%, .997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)';
  EASE.bounce = 'linear(0, .004, .016, .035, .063, .098, .141 13.6%, .25, .391, .563, .765, 1, .891 40.9%, .848, .813, .785, .766, .754, .75, .754, .766, .785, .813, .848, .891 68.2%, 1 72.7%, .973, .953, .941, .938, .941, .953, .973, 1, .988, .984, .988, 1)';
  EASE.elastic = 'linear(0, .218 2.1%, .862 6.5%, 1.114, 1.296 10.7%, 1.346, 1.37 12.9%, 1.373, 1.364 14.5%, 1.315 16.2%, 1.032 21.8%, .941 24%, .891 25.9%, .877, .869 27.8%, .87, .882 30.7%, .907 32.4%, .981 36.4%, 1.012 38.3%, 1.036, 1.046 42.7%, 1.042 44.7%, .998 53.3%, .988, .984 57.5%, .985 60.7%, 1.001 68.1%, 1.006 72.2%, .998 86.7%, 1)';
}

/**
 * Animación WAAPI que respeta «reducir movimiento» (salta al estado final en 1 ms).
 *   await animate(el, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }],
 *                 { duration: 300, easing: 'spring', delay: 0, fill: 'both' }).finished;
 * `easing` admite un nombre de EASE o cualquier valor CSS. Devuelve el objeto Animation
 * (con .finished que nunca rechaza). Si se pasa `opts.signal`, se cancela al abortar.
 */
export function animate(el, keyframes, opts = {}) {
  const o = typeof opts === 'number' ? { duration: opts } : { ...opts };
  o.easing = EASE[o.easing] ?? o.easing ?? EASE.out;
  o.fill = o.fill ?? 'both';
  o.duration = o.duration ?? 260;
  const signal = o.signal; delete o.signal;
  if (reducedMotion()) { o.duration = 1; o.delay = 0; o.iterations = 1; o.endDelay = 0; }
  let anim;
  try { anim = el.animate(keyframes, o); }
  catch { o.easing = EASE.out; anim = el.animate(keyframes, o); }
  const fin = anim.finished.catch(() => anim);
  Object.defineProperty(anim, 'finished', { value: fin, configurable: true });
  if (signal) {
    if (signal.aborted) anim.cancel();
    else signal.addEventListener('abort', () => anim.cancel(), { once: true });
  }
  return anim;
}

/* ---------- entradas de pantalla ----------
 * Regla: lo que el niño YA está viendo no se vuelve a ocultar para animarlo (se vería dos veces: aparece, parpadea y
 * aparece). Por eso las entradas (`fx.stagger`, `fx.enter`) se comportan así:
 *   · nodos que aún no están en la página: esperan a que el router monte la vista y entran desde invisible, en el mismo
 *     fotograma (flushEntrances);
 *   · nodos dentro de una vista que ya se ve (p. ej. los datos sustituyen al esqueleto): se quedan visibles y solo se
 *     asientan con un pequeño desplazamiento;
 *   · nodos fuera de una vista (diálogos): entran desde invisible.
 */
let entrances = [];
function entrance(els, hidden, settle) {
  const list = [...els].filter(Boolean);
  if (!list.length) return Promise.resolve();
  const isIn = () => list.some((el) => el.isConnected);
  const run = () => (list.some((el) => el.closest?.('.view')) ? settle(list) : hidden(list));
  if (isIn()) return run();
  const job = { list, hidden };
  entrances.push(job);
  // si quien llama lo monta él mismo a continuación (una pantalla dentro de otra, un diálogo), no hay que esperar al router
  queueMicrotask(() => { if (isIn() && entrances.includes(job)) { entrances = entrances.filter((j) => j !== job); run(); } });
  return Promise.resolve();
}
/** Lo llama el router justo al montar una vista: lanza sus entradas pendientes. Devuelve true si había alguna. */
export function flushEntrances(root) {
  const jobs = entrances.filter((j) => j.list.some((el) => root.contains(el)));
  entrances = [];
  for (const j of jobs) j.hidden(j.list);
  return jobs.length > 0;
}
const hiddenStagger = (o) => (list) => Promise.all(list.map((el, i) => fx.slideUp(el, { delay: (o.delay ?? 0) + i * (o.step ?? 55), ...o, step: undefined })));

/** Atajos habituales. Todos devuelven una promesa que se cumple al terminar. */
export const fx = {
  popIn: (el, o = {}) => animate(el, [
    { opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' },
  ], { duration: 420, easing: 'spring', ...o }).finished,
  popOut: (el, o = {}) => animate(el, [
    { opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.7)' },
  ], { duration: 180, easing: 'in', ...o }).finished,
  fadeIn: (el, o = {}) => animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, ...o }).finished,
  fadeOut: (el, o = {}) => animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, ...o }).finished,
  slideUp: (el, o = {}) => animate(el, [
    { opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' },
  ], { duration: 380, easing: 'spring', ...o }).finished,
  /** «boing»: aplasta y estira (para llamar la atención sobre algo que cambia) */
  bump: (el, o = {}) => animate(el, [
    { transform: 'scale(1)' }, { transform: 'scale(1.28, .82)', offset: .25 },
    { transform: 'scale(.9, 1.14)', offset: .55 }, { transform: 'scale(1)' },
  ], { duration: 420, easing: 'out', fill: 'none', ...o }).finished,
  wiggle: (el, o = {}) => animate(el, [
    { transform: 'translateX(0)' }, { transform: 'translateX(-7px) rotate(-2deg)' },
    { transform: 'translateX(6px) rotate(2deg)' }, { transform: 'translateX(-4px)' },
    { transform: 'translateX(2px)' }, { transform: 'translateX(0)' },
  ], { duration: 380, easing: 'out', fill: 'none', ...o }).finished,
  /** Asienta algo que ya se ve: un pequeño desplazamiento, sin ocultarlo nunca. */
  settle: (els, o = {}) => Promise.all([...(els?.nodeType ? [els] : els)].filter(Boolean).map((el) => animate(el, [
    { transform: 'translateY(10px)' }, { transform: 'none' },
  ], { duration: 260, easing: 'out', fill: 'none', ...o }).finished)),
  /** Entrada escalonada de una lista de nodos. Llámala al construir la vista (no en onShow): ver «entradas de pantalla». */
  stagger: (els, o = {}) => entrance(els, hiddenStagger(o), (list) => fx.settle(list)),
  /** Entrada de UN nodo con otro efecto ('popIn' | 'fadeIn' | 'slideUp'). Si la vista ya se ve, no hace nada. */
  enter: (el, kind = 'popIn', o = {}) => entrance([el], () => fx[kind](el, o), () => Promise.resolve()),
};

/** Promesa que se cumple en el siguiente fotograma. */
export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

/** Espera `ms`. Con `signal` abortado rechaza con AbortError (para cortar secuencias al salir de la vista). */
export function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    function onAbort() { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/* ------------------------------------------------------------------ */
/* Formato                                                              */
/* ------------------------------------------------------------------ */

/** 1234 → '1.234' · 1234567 → '1.234.567' · -50 → '−50' */
export function fmtNumber(n) {
  n = Math.round(Number(n) || 0);
  const s = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return n < 0 ? `−${s}` : s;
}

/** Con signo: 150 → '+150', -3 → '−3' */
export const fmtSigned = (n) => (n > 0 ? `+${fmtNumber(n)}` : fmtNumber(n));

/** Compacto para contadores estrechos: 950 → '950', 12500 → '12,5 k', 3400000 → '3,4 M' */
export function fmtCompact(n) {
  n = Number(n) || 0;
  const a = Math.abs(n);
  if (a < 10000) return fmtNumber(n);
  const [div, suf] = a >= 1e6 ? [1e6, 'M'] : [1e3, 'k'];
  const v = a / div;
  const str = (v >= 100 ? Math.floor(v).toString() : (Math.floor(v * 10) / 10).toString().replace('.', ',')).replace(/,0$/, '');
  return `${n < 0 ? '−' : ''}${str} ${suf}`;
}

/** Segundos → 'm:ss' (75 → '1:15'). Con horas: 'h:mm:ss'. */
export function fmtTime(seconds) {
  let sec = Math.max(0, Math.ceil(Number(seconds) || 0));
  const hh = Math.floor(sec / 3600); sec -= hh * 3600;
  const mm = Math.floor(sec / 60); const ss = sec - mm * 60;
  const p2 = (x) => String(x).padStart(2, '0');
  return hh ? `${hh}:${p2(mm)}:${p2(ss)}` : `${mm}:${p2(ss)}`;
}

/** Milisegundos → texto corto: 950 → '0,9 s', 65000 → '1 min 5 s', 3.7e6 → '1 h 1 min' */
export function fmtDuration(ms) {
  const sTot = Math.max(0, (Number(ms) || 0) / 1000);
  if (sTot < 10) return `${(Math.floor(sTot * 10) / 10).toString().replace('.', ',')} s`;
  const sec = Math.round(sTot);
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60), r = sec % 60;
  if (m < 60) return r ? `${m} min ${r} s` : `${m} min`;
  const hh = Math.floor(m / 60), mr = m % 60;
  return mr ? `${hh} h ${mr} min` : `${hh} h`;
}

/** 1 → '1.º', 2 → '2.º' */
export const fmtOrdinal = (n) => `${n}.º`;

/** 0.756 → '76 %' */
export const fmtPercent = (ratio) => `${Math.round((Number(ratio) || 0) * 100)} %`;

/** Plural sencillo: plural(1, 'moneda', 'monedas') → '1 moneda' */
export const plural = (n, one, many) => `${fmtNumber(n)} ${Math.abs(n) === 1 ? one : many}`;

const LIST = new Intl.ListFormat('es');
/** «Lengua, Historia y Arte», «Matemáticas e Inglés» (la «y» cambia sola delante de «i»). */
export const listText = (names) => LIST.format(names);

/**
 * Anima un número dentro de `el` de `from` a `to` en `ms` (frenando al final).
 *   await countUp(el, 0, 1500, 900, { format: fmtNumber, onTick: (v) => ... })
 * Con «reducir movimiento» escribe el valor final directamente.
 */
export function countUp(el, from, to, ms = 800, opts = {}) {
  const format = opts.format ?? fmtNumber;
  el._countRaf && cancelAnimationFrame(el._countRaf);
  if (reducedMotion() || ms <= 0 || from === to) {
    el.textContent = format(to);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const t0 = performance.now();
    let last = null;
    const lo = Math.min(from, to), hi = Math.max(from, to);
    const step = (now) => {
      // el sello de tiempo de requestAnimationFrame puede ser ANTERIOR a t0 (inicio del fotograma): sin el tope,
      // p saldría negativo y el contador bajaría de `from` (p. ej. «−4 / 400 XP»)
      const p = Math.max(0, Math.min(1, (now - t0) / ms));
      const e = 1 - Math.pow(1 - p, 3);
      const v = Math.max(lo, Math.min(hi, Math.round(from + (to - from) * e)));
      if (v !== last) { el.textContent = format(v); last = v; opts.onTick?.(v); }
      if (p < 1 && el.isConnected !== false) el._countRaf = requestAnimationFrame(step);
      else { el.textContent = format(to); el._countRaf = 0; if (last !== to) opts.onTick?.(to); resolve(); }
    };
    el._countRaf = requestAnimationFrame(step);
  });
}

/* ------------------------------------------------------------------ */
/* Varios                                                               */
/* ------------------------------------------------------------------ */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** Centro de un elemento (o punto {x,y}) en coordenadas de ventana. */
export function centerOf(target) {
  if (!target) return { x: innerWidth / 2, y: innerHeight / 2 };
  if (target instanceof Element) {
    const r = target.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: target.x, y: target.y };
}

/** Elementos enfocables dentro de un contenedor (para trampas de foco). */
export function focusables(container) {
  return [...container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )].filter((el) => !el.hasAttribute('inert') && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
}

/** Convierte lo que sea en nodo: cadena → texto, función → su resultado, nodo → tal cual. */
export function toNode(x) {
  if (x == null || x === false) return null;
  if (typeof x === 'function') return toNode(x());
  if (x instanceof Node) return x;
  return document.createTextNode(String(x));
}

/**
 * Carga una hoja de estilos una sola vez (para el CSS propio de una pantalla) y espera a que esté lista.
 *   await useCss('/css/views/tienda.css');      // al principio de la vista; llamadas repetidas no hacen nada
 */
const cssLoads = new Map();
export function useCss(href) {
  if (cssLoads.has(href)) return cssLoads.get(href);
  const existing = [...document.querySelectorAll('link[rel="stylesheet"]')].find((l) => l.getAttribute('href') === href);
  const p = existing ? Promise.resolve(existing) : new Promise((res) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = href;
    link.addEventListener('load', () => res(link), { once: true });
    link.addEventListener('error', () => { cssLoads.delete(href); link.remove(); res(link); }, { once: true });      // un corte: la próxima vez se vuelve a pedir
    document.head.appendChild(link);
  });
  cssLoads.set(href, p);
  return p;
}
