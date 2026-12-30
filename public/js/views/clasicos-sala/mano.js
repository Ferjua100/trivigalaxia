// Clásicos · MI MANO (contrato: docs/CLASICOS.md §10.4 y §11). Cada carta se crea una vez y se recoloca: nunca se repinta la mano entera.
//
//   createHand({ onTap, onWhy }) → { el, update({ cards, can, mode, chosen, room }), place(L), spot(id), at(id), hold(id), release(id), focus(id), ids, destroy() }
//     cards: [{ id, op? }] (state.you.hand) · can: las que valen · mode: 'mine' (se puede echar) · 'ahead' (se puede dejar elegida) · 'wait' (mirar)
//     onTap(id): tocar una que vale · onWhy(id): una que no · hold(id): no se ve, porque vuela una copia; release(id): ya está aquí
//     spot(id): dónde está, en píxeles de la mesa { x, y, w, r }, para que la copia salga de ahí o llegue ahí
import { h, animate, reducedMotion } from '/js/core/dom.js';
import { iconNode } from '/js/ui/index.js';
import { card } from '/shared/clasicos/cartas.js';
import { cartaEl } from '/js/art/clasicos/cartas.js';
import { sortHand } from './colocar.js';
import { sayCard, sayWhy } from './voz.js';

export function createHand({ onTap, onWhy }) {
  const items = new Map();                 // id → { li, button, op, label, x }
  let order = [], L = null, active = null, state = { can: [], mode: 'wait', chosen: null };
  const list = h('ol.cme__cartas', { role: 'group', aria: { label: 'Tus cartas' } });
  const view = h('div.cme__vista', list);
  const arrow = (dir, name) => h('button', { type: 'button', class: ['cme__flecha', dir < 0 ? 'is-left' : 'is-right'], aria: { label: name }, hidden: true, 'on:click': () => view.scrollBy({ left: dir * Math.max(120, view.clientWidth * 0.75), behavior: reducedMotion() ? 'auto' : 'smooth' }) }, iconNode(dir < 0 ? 'back' : 'next'));
  const left = arrow(-1, 'Ver las cartas de antes'), right = arrow(1, 'Ver más cartas');
  const el = h('div.cme__mano', left, view, right);

  const make = (c) => {
    const face = card(c.id), op = c.op ? { text: c.op.short, mark: c.op.shortMark } : null;
    const button = h('button.cme__carta', { type: 'button', tabindex: -1, dataset: { card: c.id } }, cartaEl({ color: face.color, sign: face.sign, op }, { title: false }));
    const li = h('li', { role: 'presentation' }, button, h('b.cme__elegida', { aria: { hidden: 'true' } }, 'Elegida'));
    return { li, button, op: c.op ?? null, label: '', put: '' };
  };
  const tap = (e) => {
    const id = e.target.closest?.('.cme__carta')?.dataset.card;
    if (!id) return;
    active = id; roving();
    if (state.mode !== 'wait' && state.can.includes(id)) onTap(id);
    else if (state.mode !== 'wait') { shake(id); onWhy(id); }
  };
  list.addEventListener('click', tap);
  list.addEventListener('focusin', (e) => { const id = e.target.closest?.('.cme__carta')?.dataset.card; if (id && id !== active) { active = id; roving(); } });
  const shake = (id) => animate(items.get(id).button, [{ transform: 'none' }, { transform: 'translateX(-5px) rotate(-1.5deg)' }, { transform: 'translateX(5px) rotate(1.5deg)' }, { transform: 'none' }], { duration: 260, easing: 'out', fill: 'none' });

  /** Un solo parada de tabulador: la carta activa. */
  function roving() {
    if (!items.has(active)) active = state.can.find((id) => items.has(id)) ?? order[0] ?? null;
    for (const [id, it] of items) { const t = id === active ? 0 : -1; if (it.button.tabIndex !== t) it.button.tabIndex = t; }
  }
  /** ← → entre cartas, ↑ ↓ entre filas, Inicio y Fin. */
  list.addEventListener('keydown', (e) => {
    const i = order.indexOf(e.target.closest?.('.cme__carta')?.dataset.card);
    if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    const spots = L.spots, row = (d) => { const mine = spots[i], pool = order.map((_, k) => k).filter((k) => spots[k].row === mine.row + d); return pool.length ? pool.reduce((a, b) => (Math.abs(spots[b].x - mine.x) < Math.abs(spots[a].x - mine.x) ? b : a)) : i; };
    const side = (d) => { const pool = order.map((_, k) => k).sort((a, b) => spots[a].row - spots[b].row || spots[a].x - spots[b].x), k = pool.indexOf(i) + d; return pool[Math.max(0, Math.min(pool.length - 1, k))]; };
    const to = { ArrowLeft: () => side(-1), ArrowRight: () => side(1), ArrowUp: () => row(-1), ArrowDown: () => row(1), Home: () => side(-999), End: () => side(999) }[e.key]?.();
    if (to === undefined) return;
    e.preventDefault(); focus(order[to]);
  });
  function focus(id = active) {
    if (!items.has(id)) { roving(); id = active; }
    const it = items.get(id); if (!it) return false;
    active = id; roving();
    it.button.focus({ preventScroll: true });
    if (L?.hand.slide) reveal(id);
    return true;
  }
  const reveal = (id) => { const s = L.spots[order.indexOf(id)], half = L.hand.cw / 2 + 8; if (s.x - half < view.scrollLeft) view.scrollLeft = s.x - half; else if (s.x + half > view.scrollLeft + view.clientWidth) view.scrollLeft = s.x + half - view.clientWidth; };
  const arrows = () => { const on = Boolean(L?.hand.slide); left.hidden = right.hidden = !on; if (on) { left.disabled = view.scrollLeft < 4; right.disabled = view.scrollLeft > view.scrollWidth - view.clientWidth - 4; } };
  view.addEventListener('scroll', arrows, { passive: true });

  return {
    el,
    get ids() { return order; },
    /** El orden en que se verán: hace falta antes de colocar. */
    update({ cards, can, mode, chosen = null, room }) {
      const had = document.activeElement?.closest?.('.cme__carta')?.dataset.card, slide = Boolean(L?.hand.slide), ids = cards.map((c) => c.id);
      for (const [id, it] of items) if (!ids.includes(id)) { it.li.remove(); items.delete(id); }
      for (const c of cards) {
        const it = items.get(c.id);
        if (!it) items.set(c.id, make(c));
        else if ((it.op?.text ?? null) !== (c.op?.text ?? null)) { const next = make(c); it.li.replaceWith(next.li); items.set(c.id, next); }     // las manos han cambiado de dueño: operaciones nuevas
      }
      state = { can, mode, chosen };
      if (el.dataset.mode !== mode) el.dataset.mode = mode;                                   // si no es mi turno, un velo sobre toda la mano
      this.sort(slide);
      const mineNow = mode === 'mine';
      for (const id of order) {
        const { li, button, op } = items.get(id), ok = can.includes(id), it = items.get(id);
        li.classList.toggle('is-ok', mineNow && ok); li.classList.toggle('is-off', mineNow && !ok); li.classList.toggle('is-ahead', mode === 'ahead' && ok); li.classList.toggle('is-chosen', id === chosen);
        const label = `${sayCard(id, op)}${id === chosen ? ', elegida' : ''}${mineNow ? (ok ? ', vale' : `, no vale: ${lower(sayWhy(room, id) ?? 'ahora no')}`) : mode === 'ahead' && ok && id !== chosen ? ', puedes dejarla elegida' : ''}`;
        if (label !== it.label) button.setAttribute('aria-label', it.label = label);
      }
      roving();
      if (had !== undefined && !(document.activeElement?.closest?.('.cme__carta'))) focus(items.has(had) ? had : null);       // el foco no se pierde
    },
    sort(slide) {
      const next = sortHand([...items.keys()], { first: slide && state.mode !== 'wait' ? state.can : [] });
      if (next.length === order.length && next.every((id, i) => id === order[i]) && list.children.length === next.length) return;
      order = next;
      order.forEach((id, i) => { const { li } = items.get(id); if (list.children[i] !== li) list.insertBefore(li, list.children[i] ?? null); });
    },
    place(layout) {
      const slideChanged = Boolean(L?.hand.slide) !== layout.hand.slide;
      L = layout;
      if (slideChanged) this.sort(layout.hand.slide);
      el.classList.toggle('is-slide', layout.hand.slide); el.dataset.rows = layout.hand.rows;
      order.forEach((id, i) => {
        const it = items.get(id), s = layout.spots[i]; if (!s) return;
        const put = `translate(${s.x}px,${s.y}px) rotate(${s.r}deg)`;
        if (put !== it.put) { it.li.style.transform = it.put = put; }
        const z = String(i + 1); if (it.li.style.zIndex !== z) it.li.style.zIndex = z;
      });
      if (slideChanged) view.scrollLeft = 0;
      arrows();
    },
    spot(id) {
      const s = L?.spots[order.indexOf(id)]; if (!s) return null;
      const lift = state.mode === 'mine' && state.can.includes(id) && L.hand.rows === 1 ? L.hand.cw * 0.13 : 0;
      return { x: L.hand.left + s.x - (L.hand.slide ? view.scrollLeft : 0), y: L.hand.top + s.y - lift, w: L.hand.cw, r: s.r };
    },
    hold(id) {
      const it = items.get(id); if (!it) return;
      const had = it.button === document.activeElement, i = order.indexOf(id), next = order[i + 1] ?? order[i - 1];
      it.li.classList.add('is-away'); if (had && next) focus(next);      // con el teclado: el foco pasa a la de al lado, para que en el turno siguiente las flechas sigan
    },
    release(id) { items.get(id)?.li.classList.remove('is-away'); },
    releaseAll() { for (const { li } of items.values()) li.classList.remove('is-away'); },
    reveal(id) { if (L?.hand.slide && items.has(id)) reveal(id); },
    focus,
    has: (id) => items.has(id),
    contains: (n) => list.contains(n),
  };
}
const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1).replace(/\.$/, '');
