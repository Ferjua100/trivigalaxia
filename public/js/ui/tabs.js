// TriviGalaxia — pestañas accesibles (roles tablist/tab/tabpanel, flechas, Inicio/Fin) con
// indicador deslizante, y tooltip.
//
//   import { Tabs, tooltip } from '/js/ui/index.js';
//   const tabs = Tabs({
//     tabs: [{ id: 'diarias', label: 'Diarias', icon: '☀️', content: () => listaDiarias() },   // content perezoso
//            { id: 'semanales', label: 'Semanales', badge: Badge({ count: 2 }), content: nodo }],
//     value: 'diarias', onChange: (id) => ..., fill: false, label: 'Tipo de misión',
//   });
//   tabs.select('semanales');  tabs.value;  tabs.setBadge('diarias', nodo|null);
//
//   const quitar = tooltip(botonEl, 'Elimina dos respuestas');     // al pasar el ratón o enfocar

import { h, uid, toNode, reducedMotion } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { iconNode } from './glyphs.js';

/** Mueve un «pulgar» absoluto para cubrir `target` dentro de `list`. */
export function moveThumb(thumb, list, target, instant = false) {
  if (!target) { thumb.style.opacity = '0'; return; }
  const x = target.offsetLeft, w = target.offsetWidth;
  if (!w) return;
  thumb.style.opacity = '1';
  if (instant || reducedMotion()) { thumb.style.transition = 'none'; requestAnimationFrame(() => { thumb.style.transition = ''; }); }
  thumb.style.width = `${w}px`;
  thumb.style.transform = `translateX(${x}px)`;
}

export function Tabs(o = {}) {
  const items = o.tabs ?? [];
  const baseId = uid('tabs');
  const thumb = h('span.tabs__thumb', { aria: { hidden: 'true' } });
  const list = h('div.tabs__list', { role: 'tablist', aria: { label: o.label, orientation: 'horizontal' } }, thumb);
  const panelHost = h('div.tabs__panels');
  const el = h('div', { class: ['tabs', { 'tabs--fill': o.fill }, o.class] }, list, panelHost);
  const btns = new Map(), panels = new Map(), badges = new Map();
  let value = null;

  for (const t of items) {
    const badgeSlot = h('span.tabs__badge', t.badge ?? null);
    const b = h('button.tabs__tab', {
      type: 'button', role: 'tab', id: `${baseId}-t-${t.id}`, tabindex: '-1',
      aria: { selected: 'false', controls: `${baseId}-p-${t.id}` },
      'on:click': () => { if (value !== t.id) { sfx.play('select'); select(t.id, true); } },
    }, t.icon ? iconNode(t.icon) : null, h('span', t.label), badgeSlot);
    btns.set(t.id, b); badges.set(t.id, badgeSlot); list.appendChild(b);
  }
  list.addEventListener('keydown', (e) => {
    const ids = items.map((t) => t.id); const i = ids.indexOf(value);
    let n = null;
    if (e.key === 'ArrowRight') n = (i + 1) % ids.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + ids.length) % ids.length;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = ids.length - 1;
    if (n === null) return;
    e.preventDefault(); sfx.play('select'); select(ids[n], true); btns.get(ids[n]).focus();
  });

  function ensurePanel(t) {
    if (panels.has(t.id)) return panels.get(t.id);
    const p = h('div.tabs__panel', { role: 'tabpanel', id: `${baseId}-p-${t.id}`, tabindex: '0', aria: { labelledby: `${baseId}-t-${t.id}` } }, toNode(t.content));
    panels.set(t.id, p); panelHost.appendChild(p);
    return p;
  }
  function select(id, user = false) {
    const t = items.find((x) => x.id === id); if (!t) return;
    const first = value === null;
    value = id;
    for (const [tid, b] of btns) { const on = tid === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
    const panel = ensurePanel(t);
    for (const [pid, p] of panels) p.hidden = pid !== id;
    if (!first && user) { panel.classList.remove('anim-slide-up'); void panel.offsetWidth; panel.classList.add('anim-slide-up'); }
    moveThumb(thumb, list, btns.get(id), first);
    if (!first) { const tb = btns.get(id); const dx = tb.offsetLeft - 12 < list.scrollLeft ? tb.offsetLeft - 12 - list.scrollLeft : Math.max(0, tb.offsetLeft + tb.offsetWidth + 12 - list.clientWidth - list.scrollLeft); if (dx) list.scrollBy({ left: dx, behavior: reducedMotion() ? 'auto' : 'smooth' }); }
    if (user) o.onChange?.(id);
  }
  // si no caben todas, la lista se desplaza: un degradado en el borde avisa de que hay más
  const syncOverflow = () => {
    const max = list.scrollWidth - list.clientWidth;
    const l = list.scrollLeft > 4, r = list.scrollLeft < max - 4;
    list.dataset.more = max > 4 ? (l && r ? 'both' : l ? 'left' : r ? 'right' : '') : '';
  };
  const ro = new ResizeObserver(() => { moveThumb(thumb, list, btns.get(value), true); syncOverflow(); });
  ro.observe(list);
  list.addEventListener('scroll', syncOverflow, { passive: true });

  el.select = (id) => select(id, false);
  Object.defineProperty(el, 'value', { get: () => value });
  el.setBadge = (id, node) => { badges.get(id)?.replaceChildren(...(node ? [node] : [])); requestAnimationFrame(() => moveThumb(thumb, list, btns.get(value), true)); };
  el.panel = (id) => panels.get(id) ?? null;
  select(o.value ?? items[0]?.id, false);
  return el;
}

/* ------------------------------ tooltip ------------------------------ */
let tipEl = null, tipFor = null, tipTimer = 0;
function place(target) {
  const r = target.getBoundingClientRect();
  const t = tipEl.getBoundingClientRect();
  let side = 'top';
  let y = r.top - t.height - 10;
  if (y < 6) { side = 'bottom'; y = r.bottom + 10; }
  let x = r.left + r.width / 2 - t.width / 2;
  const clamped = Math.max(8, Math.min(window.innerWidth - t.width - 8, x));
  tipEl.style.setProperty('--arrow-x', `${Math.max(14, Math.min(t.width - 14, r.left + r.width / 2 - clamped))}px`);
  tipEl.dataset.side = side;
  tipEl.style.transform = `translate(${Math.round(clamped)}px, ${Math.round(y)}px)`;
}
function hideTip() { clearTimeout(tipTimer); if (tipEl) tipEl.classList.remove('is-on'); tipFor = null; }

/**
 * Añade un tooltip a `target` (ratón: tras 350 ms; teclado: al enfocar). Devuelve la función que lo quita.
 * `text` puede ser una función para calcularlo al mostrar.
 */
export function tooltip(target, text, { delay = 350 } = {}) {
  const id = uid('tip');
  const show = () => {
    if (!tipEl) { tipEl = h('div.tooltip', { role: 'tooltip' }); document.body.appendChild(tipEl); }
    tipFor = target; tipEl.id = id;
    tipEl.textContent = typeof text === 'function' ? text() : text;
    place(target);
    tipEl.classList.add('is-on');
  };
  const enter = (e) => { if (e.pointerType === 'touch') return; clearTimeout(tipTimer); tipTimer = setTimeout(show, delay); };
  const leave = () => { if (tipFor === target || tipTimer) hideTip(); };
  const focus = () => { if (target.matches(':focus-visible')) show(); };
  target.setAttribute('aria-describedby', id);
  target.addEventListener('pointerenter', enter); target.addEventListener('pointerleave', leave);
  target.addEventListener('focus', focus); target.addEventListener('blur', leave);
  target.addEventListener('pointerdown', leave);
  return () => {
    leave(); target.removeAttribute('aria-describedby');
    target.removeEventListener('pointerenter', enter); target.removeEventListener('pointerleave', leave);
    target.removeEventListener('focus', focus); target.removeEventListener('blur', leave); target.removeEventListener('pointerdown', leave);
  };
}
if (typeof window !== 'undefined') {
  window.addEventListener('scroll', hideTip, { passive: true, capture: true });
  window.addEventListener('tg:route', hideTip);
}
