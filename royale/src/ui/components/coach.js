// Entrenador del tutorial («Profe Búho»): oscurece la pantalla salvo lo que hay que mirar, señala con una mano
// que late y explica con un bocadillo. Nunca tapa su objetivo y se recoloca solo en cada fotograma.
//
//   const coach = createCoach(ctx);
//   const r = await coach.step({ targets, text, mode, ... });   // r: 'next' | 'tap' | 'event' | 'lost' | 'cancel' | 'skip'
//
// targets: selector | Element | () => Element|Rect|null | { x, y, w, h } (o una lista de ellos). El primero es el principal.
// mode:  'next'  → botón «Siguiente» (lo de debajo no se puede tocar).
//        'tap'   → espera a que se toque el objetivo (los huecos dejan pasar los toques).
//        'wait'  → espera a until() o a coach.resolve() (los huecos dejan pasar toques y arrastres).
//        'tip'   → solo el bocadillo, sin oscurecer ni bloquear nada (until() o resolve() lo cierran).
// Otras opciones: title, nextLabel, pointer (true en 'tap'/'wait'; en 'next' no hay mano: ahí solo se mira), wrongHint
// (aviso si se toca fuera de los huecos), gesture { from, to } (mano que arrastra), until(), placement
// ('auto'|'top'|'bottom'), skippable (true), lostAfter (ms sin objetivo → 'lost'), compact, wide, html (texto con <b>),
// pointerFrom ('below'|'above': lado preferido de la mano).
import { h } from '../dom.js';

export const COACH_NAME = 'Profe Búho';
export const COACH_AVATAR = 'assets/avatars/avatar_sabio_buho.webp';
const SVG_NS = 'http://www.w3.org/2000/svg';
const PAD = 8;

/** Rectángulo de un objetivo (o null si no está en pantalla). */
export function resolveRect(t) {
  let v = t;
  if (typeof v === 'function') { try { v = v(); } catch { v = null; } }
  if (typeof v === 'string') v = document.querySelector(v);
  if (!v) return null;
  if (v instanceof Element) {
    if (!v.isConnected) return null;
    const r = v.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    const cs = getComputedStyle(v);
    if (cs.visibility === 'hidden' || cs.display === 'none') return null;
    return { left: r.left, top: r.top, width: r.width, height: r.height, el: v };
  }
  if (typeof v === 'object' && v.width != null) return { left: v.left ?? v.x, top: v.top ?? v.y, width: v.width, height: v.height };
  if (typeof v === 'object' && v.w != null) return { left: v.x, top: v.y, width: v.w, height: v.h };
  return null;
}
const union = (rs) => {
  if (!rs.length) return null;
  const l = Math.min(...rs.map((r) => r.left)); const t = Math.min(...rs.map((r) => r.top));
  const rr = Math.max(...rs.map((r) => r.left + r.width)); const b = Math.max(...rs.map((r) => r.top + r.height));
  return { left: l, top: t, width: rr - l, height: b - t };
};
const overlap = (a, b) => Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

/**
 * Dónde poner el bocadillo (w×h) para no tapar los huecos. Pura: vw/vh = ventana, holes = rectángulos.
 * → { left, top, side }
 */
export function placeBubble(w, h, holes, vw, vh, pref = 'auto', margin = 12, gap = 18) {
  const u = union(holes);
  const clampX = (x) => Math.max(margin, Math.min(vw - w - margin, x));
  const clampY = (y) => Math.max(margin, Math.min(vh - h - margin, y));
  if (!u) return { left: clampX((vw - w) / 2), top: clampY(pref === 'top' ? margin : pref === 'bottom' ? vh - h - margin : (vh - h) / 2), side: 'center' };
  const cx = u.left + u.width / 2; const cy = u.top + u.height / 2;
  const cands = [];
  const below = { left: clampX(cx - w / 2), top: u.top + u.height + gap, side: 'below' };
  const above = { left: clampX(cx - w / 2), top: u.top - h - gap, side: 'above' };
  const right = { left: u.left + u.width + gap, top: clampY(cy - h / 2), side: 'right' };
  const left = { left: u.left - w - gap, top: clampY(cy - h / 2), side: 'left' };
  if (pref === 'top') cands.push(above, below); else if (pref === 'bottom') cands.push(below, above);
  else if (cy > vh * 0.5) cands.push(above, below); else cands.push(below, above);
  cands.push(right, left);
  const fits = (p) => p.left >= margin - 0.5 && p.top >= margin - 0.5 && p.left + w <= vw - margin + 0.5 && p.top + h <= vh - margin + 0.5;
  const box = (p) => ({ left: p.left, top: p.top, width: w, height: h });
  for (const p of cands) if (fits(p) && holes.every((r) => overlap(box(p), r) < 1)) return p;
  // No cabe limpio: el sitio de la pantalla que menos tape los huecos (primero una rejilla gruesa; si ahí todo tapa
  // algo, una más fina, que encuentra huecos estrechos, p. ej. entre las torres del rival y tu campo).
  const search = (fys, fxs) => {
    let best = null; let bestO = Infinity;
    for (const fy of fys) for (const fx of fxs) {
      const p = { left: clampX(margin + fx * (vw - w - 2 * margin)), top: clampY(margin + fy * (vh - h - 2 * margin)), side: 'free' };
      const o = holes.reduce((s, r) => s + overlap(box(p), r), 0);
      if (o < bestO - 1) { bestO = o; best = p; }
    }
    return { best, bestO };
  };
  const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
  // Preferencia 'top': el primer sitio libre empezando por arriba (y por el centro), con rejilla fina, antes que
  // uno libre más abajo (en batalla, abajo está el campo del niño).
  if (pref === 'top') {
    const fxs = steps(8).sort((a, b) => Math.abs(a - 0.5) - Math.abs(b - 0.5));
    for (const fy of steps(16)) for (const fx of fxs) {
      const p = { left: clampX(margin + fx * (vw - w - 2 * margin)), top: clampY(margin + fy * (vh - h - 2 * margin)), side: 'free' };
      if (holes.every((r) => overlap(box(p), r) < 1)) return p;
    }
  }
  const coarse = search([0, 0.25, 0.5, 0.75, 1], [0, 0.5, 1]);
  if (coarse.bestO < 1) return coarse.best;
  const fine = search(steps(16), steps(8));
  return fine.bestO < coarse.bestO - 1 ? fine.best : coarse.best;
}

/** ¿Lleva mano que señala? La mano significa «toca aquí», así que en los pasos de «Siguiente» solo si se pide. */
const wantsPointer = (opts) => (opts.mode === 'next' ? opts.pointer === true : opts.pointer !== false);

function roundRectPath(r, rad) {
  const x = r.left; const y = r.top; const w = r.width; const hh = r.height;
  const k = Math.max(0, Math.min(rad, w / 2, hh / 2));
  return `M${x + k} ${y}H${x + w - k}A${k} ${k} 0 0 1 ${x + w} ${y + k}V${y + hh - k}A${k} ${k} 0 0 1 ${x + w - k} ${y + hh}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + hh - k}V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}Z`;
}

export function createCoach(ctx) {
  const sfx = (n) => { try { ctx.audio?.play?.(n); } catch { /* nada */ } };
  let layer = null; let svg = null; let path = null; let blocker = null; let bubble = null; let hand = null; let ghost = null;
  const rings = [];
  let cur = null;          // { opts, resolve, raf, lostSince, onClick }
  let onSkip = null;

  function ensureLayer() {
    if (layer?.isConnected) return;
    layer = h('div.coach-layer', { 'aria-live': 'polite' });
    svg = document.createElementNS(SVG_NS, 'svg');
    svg.classList.add('coach-dim');
    path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('fill-rule', 'evenodd');
    svg.appendChild(path);
    blocker = h('div.coach-blocker');
    hand = h('div.coach-hand', { 'aria-hidden': 'true' }, h('span', {}, '👆'));
    ghost = h('div.coach-gesture', { 'aria-hidden': 'true' }, h('span', {}, '👆'));
    bubble = h('div.coach-bubble', { role: 'dialog', 'aria-label': COACH_NAME });
    layer.append(svg, blocker, hand, ghost, bubble);
    path.addEventListener('pointerdown', () => nudge());
    blocker.addEventListener('pointerdown', () => nudge());
    document.body.appendChild(layer);
  }

  function finish(result) {
    const c = cur; if (!c) return;
    cur = null;
    cancelAnimationFrame(c.raf);
    document.removeEventListener('click', c.onClick, true);
    document.removeEventListener('keydown', c.onKey, true);
    layer?.classList.remove('show', 'is-tip', 'is-block', 'is-dim', 'has-gesture');
    c.resolve(result);
  }

  function renderBubble(opts) {
    const skipRow = opts.skippable !== false && onSkip ? h('button.coach-skip', { type: 'button', onclick: () => askSkip() }, 'Saltar tutorial') : null;
    const nextBtn = opts.mode === 'next' ? h('button.btn.btn-primary.coach-next', { type: 'button', onclick: () => { sfx('click'); finish('next'); } }, opts.nextLabel || 'Siguiente ▶') : null;
    const waitHint = opts.mode === 'tap' ? h('div.coach-hint', {}, opts.hint || '👆 ¡Toca donde señala la mano!')
      : opts.mode === 'wait' && opts.hint ? h('div.coach-hint', {}, opts.hint) : null;
    // Un paso nuevo aparece directamente en su sitio (si se deslizara desde el anterior podría pasar por encima del objetivo).
    bubble.className = `coach-bubble no-move${opts.compact ? ' is-compact' : ''}${opts.wide ? ' is-wide' : ''}`;
    requestAnimationFrame(() => requestAnimationFrame(() => bubble.classList.remove('no-move')));
    bubble.replaceChildren(
      h('div.coach-mascot', {}, h('img', { src: COACH_AVATAR, alt: COACH_NAME, draggable: 'false', onerror: (e) => { e.target.replaceWith(h('span.coach-mascot-emoji', {}, '🦉')); } })),
      h('div.coach-body', {},
        opts.title ? h('div.coach-title', {}, opts.title) : h('div.coach-name', {}, COACH_NAME),
        h('div.coach-text', { html: opts.text || '' }),
        opts.extra || null,
        waitHint,
        (nextBtn || skipRow) ? h('div.coach-actions', {}, skipRow, nextBtn) : null),
    );
  }

  /** Toque fuera de lo que toca (la zona oscura o, en «Siguiente», cualquier sitio): el bocadillo avisa y se agita. */
  let nudgeT = 0;
  function nudge(custom) {
    const c = cur; if (!c || c.opts.mode === 'tip' || !bubble) return false;
    if (bubble.querySelector('.coach-confirm')) return false;
    const nextBtn = bubble.querySelector('.coach-next');
    const msg = custom || c.opts.wrongHint || (c.opts.mode === 'next'
      ? `👉 Pulsa «${(c.opts.nextLabel || 'Siguiente ▶').replace(/\s*▶$/, '')}» para seguir`
      : c.opts.gesture ? '✋ ¡Esa no! Usa la carta que brilla ✨' : '👆 ¡Ahí no! Toca donde brilla ✨');
    let hint = bubble.querySelector('.coach-hint');
    if (!hint) {
      hint = h('div.coach-hint');
      const body = bubble.querySelector('.coach-body');
      const actions = body?.querySelector('.coach-actions');
      if (actions) body.insertBefore(hint, actions); else body?.appendChild(hint);
    }
    if (!hint.dataset.orig) hint.dataset.orig = hint.textContent || ' ';
    hint.textContent = msg;
    hint.classList.add('is-wrong');
    bubble.classList.remove('is-nudge'); void bubble.offsetWidth; bubble.classList.add('is-nudge');
    nextBtn?.classList.remove('is-nudge'); if (nextBtn) { void nextBtn.offsetWidth; nextBtn.classList.add('is-nudge'); }
    sfx('error');
    clearTimeout(nudgeT);
    nudgeT = setTimeout(() => {
      if (cur !== c || !hint.isConnected) return;
      hint.classList.remove('is-wrong');
      if (hint.dataset.orig.trim()) hint.textContent = hint.dataset.orig; else hint.remove();
      position(true);
    }, 2200);
    position(true);
    return true;
  }

  function askSkip() {
    if (!cur) return;
    sfx('click');
    const body = bubble.querySelector('.coach-body');
    const keep = [...body.children];
    const box = h('div.coach-confirm', {},
      h('div.coach-text', {}, '¿Seguro que quieres saltar el tutorial? Te perderás las lecciones que faltan (y sus regalos). Si cambias de idea antes de jugar por trofeos, podrás retomarlo en ⚙️ Ajustes → Ver tutorial.'),
      h('div.coach-actions', {},
        h('button.btn.btn-blue.coach-confirm-no', { type: 'button', onclick: () => { sfx('click'); body.replaceChildren(...keep); position(true); } }, 'No, seguir'),
        h('button.btn.btn-red.coach-confirm-yes', { type: 'button', onclick: () => { sfx('click'); const fn = onSkip; finish('skip'); hide(); fn?.(); } }, 'Sí, saltar')));
    body.replaceChildren(box);
    position(true);
    box.querySelector('.coach-confirm-no')?.focus();
  }

  let lastKey = '';
  function position(force = false) {
    const c = cur; if (!c || !layer) return;
    const opts = c.opts;
    const vw = window.innerWidth; const vh = window.innerHeight;
    const list = (Array.isArray(opts.targets) ? opts.targets : opts.targets != null ? [opts.targets] : []);
    const rects = list.map(resolveRect).filter(Boolean);
    const holes = rects.map((r) => ({ left: r.left - PAD, top: r.top - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 }));
    // Objetivo perdido (pantalla cambiada, ventana cerrada…): tras un rato se avisa con 'lost'.
    if (list.length && !rects.length && opts.mode !== 'tip') {
      c.lostSince ||= performance.now();
      if (performance.now() - c.lostSince > (opts.lostAfter ?? 2500)) { finish('lost'); return; }
    } else c.lostSince = 0;
    const key = `${vw}x${vh}|${holes.map((r) => `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`).join(';')}|${bubble.offsetWidth}x${bubble.offsetHeight}`;
    if (key === lastKey && !force) return;
    lastKey = key;
    // Oscurecido con huecos (evenodd: los huecos no se pintan ni reciben toques).
    svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    svg.setAttribute('width', vw); svg.setAttribute('height', vh);
    // Con evenodd, donde dos huecos se solapan se volvería a pintar (y a bloquear toques): se añade su intersección
    // para que esa zona quede también abierta (p. ej. un cofre del Inicio justo encima de su botón de la barra).
    const inter = [];
    for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) {
      const a = holes[i]; const c = holes[j];
      const l = Math.max(a.left, c.left); const t = Math.max(a.top, c.top);
      const r = Math.min(a.left + a.width, c.left + c.width); const btm = Math.min(a.top + a.height, c.top + c.height);
      if (r - l > 0.5 && btm - t > 0.5) inter.push({ left: l, top: t, width: r - l, height: btm - t });
    }
    path.setAttribute('d', `M0 0H${vw}V${vh}H0Z ${holes.map((r) => roundRectPath(r, 14)).concat(inter.map((r) => roundRectPath(r, 0))).join(' ')}`);
    while (rings.length < holes.length) { const r = h('div.coach-ring'); rings.push(r); layer.insertBefore(r, hand); }
    rings.forEach((r, i) => {
      const hole = holes[i];
      r.style.display = hole && opts.ring !== false ? '' : 'none';
      if (hole) Object.assign(r.style, { left: `${hole.left}px`, top: `${hole.top}px`, width: `${hole.width}px`, height: `${hole.height}px` });
      r.classList.toggle('is-main', i === 0);
    });
    // Mano que señala el objetivo principal (por debajo si está arriba; por encima si está abajo).
    const main = holes[0];
    if (main && wantsPointer(opts) && !opts.gesture) {
      // pointerFrom 'below'|'above': de qué lado viene la mano (p. ej. 'below' cuando justo encima del botón hay
      // un texto que leer); si por ese lado no cabe, el lado de siempre.
      const roomBelow = main.top + main.height + 52 <= vh; const roomAbove = main.top - 52 >= 0;
      const fromBelow = opts.pointerFrom === 'below' && roomBelow ? true : opts.pointerFrom === 'above' && roomAbove ? false
        : main.top + main.height / 2 < vh * 0.55;
      const hx = Math.max(10, Math.min(vw - 60, main.left + main.width / 2 - 24));
      const hy = fromBelow ? Math.min(vh - 60, main.top + main.height - 6) : Math.max(4, main.top - 52);
      hand.style.display = '';
      hand.style.left = `${hx}px`; hand.style.top = `${hy}px`;
      hand.classList.toggle('is-down', !fromBelow);
    } else hand.style.display = 'none';
    // Gesto de arrastrar: la mano viaja de «from» a «to».
    if (opts.gesture) {
      const a = resolveRect(opts.gesture.from); const b = resolveRect(opts.gesture.to);
      if (a && b) {
        ghost.style.display = 'block';
        ghost.style.setProperty('--gx0', `${a.left + a.width / 2 - 20}px`); ghost.style.setProperty('--gy0', `${a.top + a.height / 2 - 10}px`);
        ghost.style.setProperty('--gx1', `${b.left + b.width / 2 - 20}px`); ghost.style.setProperty('--gy1', `${b.top + b.height / 2 - 10}px`);
      } else ghost.style.display = 'none';
    } else ghost.style.display = 'none';
    // Bocadillo
    const bw = bubble.offsetWidth; const bh = bubble.offsetHeight;
    const avoid = holes.concat(opts.avoid ? [].concat(opts.avoid).map(resolveRect).filter(Boolean) : []);
    // Con la mano visible se deja sitio para ella entre el objetivo y el bocadillo.
    const avoidHand = hand.style.display !== 'none' ? [{ left: parseFloat(hand.style.left) - 4, top: parseFloat(hand.style.top) - 4, width: 56, height: 56 }] : [];
    const p = placeBubble(bw, bh, avoid.concat(avoidHand), vw, vh, opts.placement || 'auto', 12, 18);
    bubble.style.left = `${Math.round(p.left)}px`; bubble.style.top = `${Math.round(p.top)}px`;
    bubble.dataset.side = p.side;
  }

  function loop() {
    const c = cur; if (!c) return;
    try {
      if (c.opts.until && c.opts.until()) { finish('event'); return; }
    } catch (e) { console.warn('[coach] until', e); }
    position();
    if (cur === c) c.raf = requestAnimationFrame(loop);
  }

  /** Muestra un paso. → Promise del resultado. Cancela el paso anterior si lo había. */
  function step(opts = {}) {
    if (cur) finish('cancel');
    ensureLayer();
    const mode = opts.mode || 'next';
    opts = { ...opts, mode };
    renderBubble(opts);
    const dim = mode !== 'tip' && opts.dim !== false;
    const block = mode === 'next' || opts.block === true;
    layer.classList.toggle('is-tip', mode === 'tip');
    layer.classList.toggle('is-dim', dim);
    layer.classList.toggle('is-block', block);
    layer.classList.toggle('has-gesture', !!opts.gesture);
    svg.style.display = dim ? '' : 'none';
    lastKey = '';
    return new Promise((resolve) => {
      const c = { opts, resolve, raf: 0, lostSince: 0 };
      // 'tap': el toque en el objetivo pasa a la pantalla y después se resuelve el paso.
      c.onClick = (e) => {
        if (cur !== c || mode !== 'tap') return;
        const list = (Array.isArray(opts.targets) ? opts.targets : [opts.targets]);
        const els = list.map((t) => { let v = t; if (typeof v === 'function') { try { v = v(); } catch { v = null; } } if (typeof v === 'string') v = document.querySelector(v); return v instanceof Element ? v : null; }).filter(Boolean);
        if (els.some((el) => el.contains(e.target))) setTimeout(() => { if (cur === c) finish('tap'); }, 0);
      };
      c.onKey = (e) => {
        if (cur !== c) return;
        // Escape no cierra ventanas por debajo del entrenador (evita perder el hilo).
        if (e.key === 'Escape' && mode !== 'tip') { e.stopPropagation(); e.preventDefault(); }
      };
      document.addEventListener('click', c.onClick, true);
      document.addEventListener('keydown', c.onKey, true);
      cur = c;
      // El objetivo principal, a la vista (p. ej. un botón al fondo de una ventana con scroll).
      if (mode !== 'tip') {
        const first = (Array.isArray(opts.targets) ? opts.targets : [opts.targets])[0];
        const r = resolveRect(first);
        if (r?.el && (r.top < 0 || r.top + r.height > window.innerHeight || r.left < 0 || r.left + r.width > window.innerWidth)) {
          try { r.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* nada */ }
        }
      }
      layer.classList.remove('show'); void layer.offsetWidth; layer.classList.add('show');
      position(true);
      c.raf = requestAnimationFrame(loop);
      if (opts.sound !== false && mode !== 'tip') sfx('whoosh');
      if (mode === 'next') setTimeout(() => { if (cur === c) bubble.querySelector('.coach-next')?.focus({ preventScroll: true }); }, 60);
    });
  }

  function hide() { if (cur) finish('cancel'); layer?.classList.remove('show'); }

  return {
    step,
    hide,
    /** Avisa en el bocadillo (en rojo, agitándolo) de que eso no vale. → true si se ha mostrado. */
    nudge: (msg) => nudge(msg),
    /** Resuelve el paso actual desde fuera (p. ej. llegó un evento). */
    resolve(v = 'event') { if (cur) finish(v); },
    cancel() { hide(); },
    destroy() { hide(); layer?.remove(); layer = null; rings.length = 0; },
    setOnSkip(fn) { onSkip = fn; },
    get active() { return !!cur; },
    get mode() { return cur?.opts.mode || null; },
    /** Elemento del bocadillo (para animaciones dentro del paso). */
    get bubble() { return bubble; },
  };
}
