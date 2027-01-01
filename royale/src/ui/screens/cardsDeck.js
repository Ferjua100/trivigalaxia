// Cartas › Mazos (como el mazo de los juegos de cartas de móvil):
//  arriba los huecos de mazo 1·2·3 y «Mazo automático»; el mazo de 8 cartas (2×4) con nivel y fragmentos; el coste medio;
//  tus torres (aspecto) y tu tropa de torre; debajo «Cartas encontradas» y «Cartas por descubrir».
// Crear un mazo: toca una carta → «Usar» → toca la carta del mazo que quieres cambiar (o arrástrala encima).
// Lo secundario (ordenar, rareza, arena, tipo, mejorables) está detrás de UN botón que abre una hoja pequeña.
import { h } from '../dom.js';
import { RARITIES, RARITY_LABEL, CATEGORY_LABEL, fmt, isRoadExclusiveCard, isEventExclusiveCard, isExclusiveCard } from '../../core/util.js';
import { renderCard, renderCardMini, openCardDetail, equippedCardFrame, CATEGORY_ICON, roadUnlockText, eventUnlockText } from '../components/cardView.js';
import { artImg } from './cosmeticArt.js';
import { cardMaxLevel } from '../../cards/cardSystem.js';

const RARITY_RANK = Object.fromEntries(RARITIES.map((r, i) => [r, i]));
export const SORTS = {
  cost: { label: 'Coste', icon: '💧', fn: (a, b) => a.def.cost - b.def.cost || RARITY_RANK[a.def.rarity] - RARITY_RANK[b.def.rarity] || a.def.name.localeCompare(b.def.name, 'es') },
  rarity: { label: 'Rareza', icon: '💎', fn: (a, b) => RARITY_RANK[b.def.rarity] - RARITY_RANK[a.def.rarity] || a.def.cost - b.def.cost || a.def.name.localeCompare(b.def.name, 'es') },
  level: { label: 'Nivel', icon: '⬆', fn: (a, b) => (b.owned - a.owned) || b.level - a.level || RARITY_RANK[b.def.rarity] - RARITY_RANK[a.def.rarity] || a.def.name.localeCompare(b.def.name, 'es') },
  name: { label: 'Nombre', icon: '🔤', fn: (a, b) => a.def.name.localeCompare(b.def.name, 'es') },
};
export const STATUS_FILTERS = { all: 'Todas', unlocked: 'Encontradas', locked: 'Por descubrir', upgradable: 'Mejorables' };

/** Filtro + orden puro sobre entradas { def, owned, level, upgradable }. */
export function filterEntries(entries, { status = 'all', rarity = null, category = null, arena = null, sort = 'cost' } = {}) {
  return entries.filter((e) => {
    if (status === 'unlocked' && !e.owned) return false;
    if (status === 'locked' && e.owned) return false;
    if (status === 'upgradable' && !e.upgradable) return false;
    if (rarity && e.def.rarity !== rarity) return false;
    if (category && e.def.category !== category) return false;
    if (arena && e.def.unlockArena !== arena) return false;
    return true;
  }).sort((SORTS[sort] || SORTS.cost).fn);
}

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* audio opcional */ } };
const fmtAvg = (n) => n.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const reduced = (ctx) => { try { return !!ctx.store.get().settings?.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// Filtros y orden de la lista: se recuerdan durante la sesión (un filtro que llega por parámetro solo vale esa visita).
const view = { status: 'all', rarity: null, category: null, arena: null, sort: 'cost', fromParam: false };
const activeFilters = () => (view.status !== 'all' ? 1 : 0) + (view.rarity ? 1 : 0) + (view.category ? 1 : 0) + (view.arena ? 1 : 0);

let wideMql = null;
const WIDE = () => { try { return (wideMql = wideMql || window.matchMedia('(orientation: landscape) and (min-width: 900px)')); } catch { return null; } };

let st = null; // { ctx, host, deckIndex, pop, sel, placed, deal, offs, dragging, api }

// ---------------------------------------------------------------- Datos

function entriesOf(ctx) {
  return (ctx.cards?.all?.() || ctx.content.cards || []).map((def) => {
    const s = ctx.cards?.state?.(def.id);
    const cost = s ? ctx.cards.upgradeCost(def.id) : null;
    return { def, owned: !!s, level: s?.level || 1, shards: s?.shards || 0, cost, upgradable: !!s && !!ctx.cards.canUpgrade(def.id) };
  });
}
const viewedDeck = () => st.ctx.decks.getDeck(st.deckIndex);
const arenaOrder = (ctx, id) => ctx.content.arenasById?.[id]?.order ?? 99;
/** ¿Ya puedes encontrar cartas de esa arena en los cofres? (sin arena: siempre). */
export const arenaReached = (ctx, id) => { if (!id) return true; try { return !!ctx.arenas?.isUnlocked?.(id); } catch { return false; } };
/** «Torres de Volcán de los Dragones» → «Volcán de los Dragones» (la etiqueta de encima ya dice «Torres»). */
export const shortTowerName = (name) => String(name || '').replace(/^Torres? del? /i, '').replace(/^./, (c) => c.toUpperCase());

// ---------------------------------------------------------------- Acciones

function place(slot, cardId) {
  const { ctx } = st;
  const from = viewedDeck().indexOf(cardId);
  if (!ctx.decks.setCard(st.deckIndex, slot, cardId)) { sfx(ctx, 'error'); ctx.ui.toast.show('No se puede usar esa carta', { type: 'warn', icon: '⚠️' }); return; }
  sfx(ctx, from >= 0 ? 'whoosh' : 'deploy');
  st.placed = new Set([slot, ...(from >= 0 ? [from] : [])]);
  st.sel = null; st.pop = null;
  render();
}

function cancel() { if (!st || (!st.sel && !st.pop)) return; st.sel = null; st.pop = null; render(); }

/** Pone `id` en modo «elige qué carta cambiar» y sube al mazo. */
function startUse(id) {
  const { ctx } = st;
  const deck = viewedDeck();
  if (deck.includes(id)) { st.pop = { kind: 'deck', slot: deck.indexOf(id) }; st.sel = null; ctx.ui.toast.show('¡Esa carta ya está en tu mazo!', { icon: '🃏' }); render(); return; }
  sfx(ctx, 'tap');
  st.sel = { kind: 'col', id }; st.pop = null;
  render();
  // scroll-margin-top (CSS) deja sitio a las pestañas fijas: el aviso «Elige qué carta cambiar» queda a la vista.
  st.host.querySelector('.ch-deck')?.scrollIntoView?.({ block: 'nearest', behavior: reduced(ctx) ? 'auto' : 'smooth' });
}

/** Desde una carta del mazo: «Cambiar» → elige una carta de abajo (o del mazo para moverla). */
function startSwap(slot) {
  sfx(st.ctx, 'tap');
  st.sel = { kind: 'deck', slot }; st.pop = null;
  render();
  // La cabecera de «Cartas encontradas» se convierte en el aviso fijo «Elige la carta que quieres poner».
  st.host.querySelector('.ch-found')?.scrollIntoView?.({ block: 'start', behavior: reduced(st.ctx) ? 'auto' : 'smooth' });
}

/** ¿Hay alguna carta conseguida fuera del mazo que se vea? (si no, «Cambiar» no tendría nada que elegir). */
const hasSpareCards = () => { const deck = new Set(viewedDeck()); return st.ctx.cards.ownedIds().some((id) => !deck.has(id)); };

function openInfo(id, { upgradeNow = false } = {}) {
  const { ctx } = st;
  sfx(ctx, 'click');
  st.pop = null; render();
  openCardDetail(ctx, id, { onChange: () => render(), onUseInDeck: (cid) => { if (st) startUse(cid); }, hideUse: viewedDeck().includes(id), upgradeNow });
}

function onDeckTap(slot) {
  const deck = viewedDeck();
  const sel = st.sel;
  if (sel?.kind === 'col') { place(slot, sel.id); return; }
  if (sel?.kind === 'deck') { if (sel.slot === slot) cancel(); else place(slot, deck[sel.slot]); return; }
  sfx(st.ctx, 'tap');
  st.pop = st.pop?.kind === 'deck' && st.pop.slot === slot ? null : { kind: 'deck', slot };
  render();
}

function onFoundTap(id) {
  const sel = st.sel;
  if (sel?.kind === 'deck') {
    place(sel.slot, id);
    // Como con «Usar»: vuelve al mazo para que se vea la carta nueva entrando.
    st?.host.querySelector('.ch-deck')?.scrollIntoView?.({ block: 'nearest', behavior: reduced(st.ctx) ? 'auto' : 'smooth' });
    return;
  }
  sfx(st.ctx, 'tap');
  if (sel?.kind === 'col') { st.sel = sel.id === id ? null : { kind: 'col', id }; render(); return; }
  st.pop = st.pop?.kind === 'col' && st.pop.id === id ? null : { kind: 'col', id };
  render();
}

function selectDeck(i) {
  const { ctx } = st;
  if (i === st.deckIndex && ctx.decks.activeIndex === i) return;
  sfx(ctx, 'click');
  st.deckIndex = i; st.sel = null; st.pop = null; st.placed = new Set(); st.deal = true;
  // Como en los juegos del género: el hueco que eliges es tu mazo de batalla (si está completo).
  const errors = ctx.decks.errors ? ctx.decks.errors(viewedDeck()) : [];
  if (!errors.length && ctx.decks.activeIndex !== i) ctx.decks.setActive(i);
  else if (errors.length) ctx.ui.toast.show(`${errors[0].text} Tu mazo de batalla sigue siendo el ${ctx.decks.activeIndex + 1}.`, { type: 'warn', icon: '⚠️' });
  render();
}

/** «Mazo automático»: si el mazo ya tiene cartas, pregunta antes (un toque sin querer no borra un mazo hecho a mano). */
async function askAutoDeck() {
  const { ctx } = st;
  sfx(ctx, 'click');
  if (!viewedDeck().some(Boolean)) { autoDeck(); return; }
  const ok = await ctx.ui.modal.confirm('✨ Mazo automático', `¿Cambiar las cartas del mazo ${st.deckIndex + 1} por un mazo hecho con tus mejores cartas?`, { okLabel: '✨ Sí, cambiar', cancelLabel: 'No' });
  if (ok && st) autoDeck();
}

function autoDeck() {
  const { ctx } = st;
  const ids = ctx.decks.autoBuild();
  if (ids.length < 8 || !ctx.decks.setDeck(st.deckIndex, ids)) { sfx(ctx, 'error'); ctx.ui.toast.show('Necesitas al menos 8 cartas', { type: 'warn', icon: '⚠️' }); return; }
  sfx(ctx, 'reveal'); st.sel = null; st.pop = null; st.placed = new Set(); st.deal = true;
  ctx.ui.toast.show('¡Mazo automático listo! Lo hemos hecho con tus mejores cartas.', { type: 'success', icon: '✨', tag: 'cards-tab' });
  render();
}

// ---------------------------------------------------------------- Arrastrar y soltar (ratón y pulsación larga en táctil)

function enableDrag(el, payload) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.closest('.ch-pop')) return;
    const start = { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType };
    let timer = null; let dragging = false; let ghost = null; let lastOver = null;
    // Destinos: un hueco del mazo; y, si arrastras una carta del mazo, también una carta de la lista (se intercambian).
    const dropTarget = (ev) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest(payload.kind === 'deck' ? '[data-slot], [data-card-cell]' : '[data-slot]') || null;
    const begin = (ev) => {
      if (!st) return;
      dragging = true; st.dragging = true;
      const def = st.ctx.cards.def(payload.id);
      ghost = h('div.deck-ghost', {}, renderCardMini(def, { level: st.ctx.cards.level(payload.id) }));
      document.body.appendChild(ghost);
      move(ev);
      el.classList.add('is-dragging');
      st.host.classList.add('drag-active');
      sfx(st.ctx, 'tap');
    };
    const move = (ev) => {
      if (!ghost) return;
      ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`;
      const over = dropTarget(ev);
      if (over !== lastOver) { lastOver?.classList.remove('drop-over'); over?.classList.add('drop-over'); lastOver = over; }
    };
    const onMove = (ev) => {
      if (ev.pointerId !== start.id) return;
      const dist = Math.hypot(ev.clientX - start.x, ev.clientY - start.y);
      if (!dragging) {
        if (start.type === 'mouse' && dist > 8) begin(ev);
        else if (start.type !== 'mouse' && dist > 12) cleanup(); // está desplazando la pantalla
        return;
      }
      move(ev);
    };
    const onTouchMove = (ev) => { if (dragging) ev.preventDefault(); };
    const onUp = (ev) => {
      if (ev.pointerId !== start.id) return;
      if (dragging) {
        const over = dropTarget(ev);
        const swallow = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 50);
        cleanup();
        if (over && st) {
          if (over.dataset.cardCell) place(payload.slot, over.dataset.cardCell); // carta del mazo soltada sobre una de la lista: se cambian
          else {
            const slot = Number(over.dataset.slot);
            if (!(payload.kind === 'deck' && payload.slot === slot)) place(slot, payload.id);
          }
        }
        return;
      }
      cleanup();
    };
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('touchmove', onTouchMove);
      ghost?.remove(); ghost = null;
      lastOver?.classList.remove('drop-over');
      el.classList.remove('is-dragging');
      st?.host?.classList.remove('drag-active');
      if (st) st.dragging = false;
      dragging = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    if (start.type !== 'mouse') timer = setTimeout(() => begin(e), 320);
  });
}

// ---------------------------------------------------------------- Piezas

/** Botones que salen encima de la carta tocada. */
function popFor(e, kind, slot) {
  const id = e.def.id;
  const info = h('button.ch-pop-btn.cpop-info', { onclick: (ev) => { ev.stopPropagation(); openInfo(id); } }, 'Info');
  // «Mejorar» sube el nivel de verdad (la ficha se abre celebrándolo).
  const up = e.upgradable ? h('button.ch-pop-btn.cpop-up.is-up', { onclick: (ev) => { ev.stopPropagation(); openInfo(id, { upgradeNow: true }); } }, '⬆ Mejorar') : null;
  const use = kind === 'deck'
    ? (hasSpareCards() ? h('button.ch-pop-btn.cpop-use', { onclick: (ev) => { ev.stopPropagation(); startSwap(slot); } }, 'Cambiar') : null)
    : h('button.ch-pop-btn.cpop-use', { onclick: (ev) => { ev.stopPropagation(); startUse(id); } }, 'Usar');
  return h('div.ch-pop', { role: 'group', 'aria-label': e.def.name }, (kind === 'deck' ? [info, use, up] : [use, info, up]).filter(Boolean));
}

/** Los botones salen ENCIMA de la carta (se ve cuál has tocado); si arriba no caben (pestañas, borde), debajo. */
function placePop() {
  const pop = st?.host.querySelector('.ch-pop');
  if (!pop) return;
  const cell = pop.parentElement.getBoundingClientRect();
  const tabs = document.querySelector('.ch-tabs')?.getBoundingClientRect().bottom ?? 0;
  const right = pop.closest('.ch-right');
  const top = Math.max(tabs, right && WIDE()?.matches ? right.getBoundingClientRect().top : 0, 0);
  if (cell.top - pop.offsetHeight - 6 < top) pop.classList.add('is-below');
}

function cardEntry(ctx, id) {
  const s = ctx.cards.state(id);
  const cost = s ? ctx.cards.upgradeCost(id) : null;
  return { def: ctx.cards.def(id), owned: !!s, level: s?.level || 1, shards: s?.shards || 0, cost, upgradable: !!s && !!ctx.cards.canUpgrade(id) };
}

function cardEl(ctx, e, { onClick, frame, maxLevel }) {
  return renderCard(e.def, {
    level: e.level, size: 'm', maxLevel, frame, tilt: false, onClick,
    progress: { shards: e.shards, need: e.cost?.shards || 0, ready: e.cost ? e.shards >= e.cost.shards : false },
    className: e.upgradable ? 'is-upgradable' : '',
  });
}

function avgPill(ctx, deck) {
  const avg = ctx.decks.averageCost(deck);
  const avgClass = avg > 4.6 ? 'high' : avg < 2.6 ? 'low' : 'ok';
  return h(`div.ch-avg.deck-avg.${avgClass}`, { title: 'Coste medio de energía' }, h('span.ch-avg-drop', { 'aria-hidden': 'true' }), h('b', {}, fmtAvg(avg)), h('span.ch-avg-l', {}, 'Coste medio'));
}

/** Aviso del modo «elige» (con la carta elegida y una ✕ para cancelar). */
function chooseBanner(ctx, deck, extraClass = '') {
  const sel = st.sel;
  const chosen = sel.kind === 'col' ? ctx.cards.def(sel.id) : ctx.cards.def(deck[sel.slot]);
  return h(`div.ch-banner${extraClass}`, { role: 'status' },
    chosen ? renderCardMini(chosen, { level: ctx.cards.level(chosen.id), showLevel: false }) : null,
    h('span.ch-banner-text', {}, sel.kind === 'col' ? 'Elige qué carta cambiar' : 'Elige la carta que quieres poner'),
    h('button.ch-banner-x', { 'aria-label': 'Cancelar', onclick: (ev) => { ev.stopPropagation(); sfx(ctx, 'click'); cancel(); } }, '✕'));
}

function deckBar(ctx, deck, wide) {
  const activeIndex = ctx.decks.activeIndex;
  // Mientras eliges, la fila de huecos se cambia por la instrucción (misma altura fija: nada salta).
  // Cambiando una carta del mazo («Cambiar»), el aviso va solo en la lista (donde eliges): uno, no dos.
  if (st.sel?.kind === 'col') return h('div.ch-deckbar.is-banner', {}, chooseBanner(ctx, deck));
  return h('div.ch-deckbar', {},
    h('div.ch-dslots', { role: 'tablist', 'aria-label': 'Tus mazos' }, Array.from({ length: ctx.decks.count || 3 }, (_, i) => h(`button.ch-dslot${i === st.deckIndex ? '.on' : ''}${i === activeIndex ? '.is-battle' : ''}`, {
      role: 'tab', 'aria-selected': i === st.deckIndex ? 'true' : 'false', 'aria-label': `Mazo ${i + 1}${i === activeIndex ? ' (mazo de batalla)' : ''}`,
      dataset: { deck: i }, onclick: () => selectDeck(i),
    }, h('span.ch-dslot-n', {}, i + 1)))),
    // En horizontal el coste medio sube a esta fila: así el mazo tiene más alto y las cartas salen más grandes.
    wide ? avgPill(ctx, deck) : null,
    h('button.ch-auto.deck-auto', { onclick: askAutoDeck, 'aria-label': 'Mazo automático: hace un mazo con tus mejores cartas' }, h('span.ch-auto-i', { 'aria-hidden': 'true' }, '✨'), h('span.ch-auto-l', {}, 'Mazo automático')));
}

function deckSection(ctx, deck, frame, maxLevel, wide) {
  const sel = st.sel;
  const slots = [];
  for (let i = 0; i < 8; i++) {
    const id = deck[i];
    const e = id ? cardEntry(ctx, id) : null;
    const isSel = sel?.kind === 'deck' && sel.slot === i;
    const target = (sel?.kind === 'col') || (sel?.kind === 'deck' && !isSel);
    const cls = ['ch-slot', 'deck-slot', st.placed.has(i) ? 'just-placed' : '', st.deal ? 'deal' : '', target ? 'target' : '', isSel ? 'is-chosen' : '', st.pop?.kind === 'deck' && st.pop.slot === i ? 'has-pop' : ''].filter(Boolean).join(' ');
    const card = e?.def ? cardEl(ctx, e, { frame, maxLevel, onClick: () => onDeckTap(i) }) : renderCardMini(null, { onClick: () => onDeckTap(i) });
    if (e?.def) enableDrag(card, { kind: 'deck', slot: i, id });
    slots.push(h('div', { class: cls, dataset: { slot: i }, style: { '--i': i } }, card, st.pop?.kind === 'deck' && st.pop.slot === i && e?.def ? popFor(e, 'deck', i) : null));
  }
  const errors = ctx.decks.errors ? ctx.decks.errors(deck) : [];
  const tip = errors[0] || (ctx.decks.tips ? ctx.decks.tips(deck) : [])[0] || null;
  const isActive = ctx.decks.activeIndex === st.deckIndex;
  const tipEl = tip ? h(`div.ch-tip${errors.length ? '.bad' : ''}`, {}, h('span.ch-tip-i', { 'aria-hidden': 'true' }, errors.length ? '⚠️' : tip.icon || '💡'), h('span', {}, tip.text))
    : h('div.ch-tip.ok', {}, h('span.ch-tip-i', { 'aria-hidden': 'true' }, isActive ? '⭐' : '✅'), h('span', {}, isActive ? '¡Es tu mazo de batalla!' : '¡Mazo completo!'));
  return h(`section.ch-deck${isActive ? '.is-battle' : ''}`, { 'aria-label': `Mazo ${st.deckIndex + 1}` },
    deckBar(ctx, deck, wide),
    h('div.deck-grid.ch-grid8', {}, slots),
    // En vertical: coste medio + consejo debajo. En horizontal (coste ya arriba) solo se avisa si el mazo tiene un problema.
    wide ? (errors.length ? h('div.ch-deckfoot', {}, tipEl) : null) : h('div.ch-deckfoot', {}, avgPill(ctx, deck), tipEl));
}

function towersSection(ctx) {
  const skin = ctx.cosmetics?.equippedDef?.('towerSkin');
  const tt = ctx.towerTroops;
  const troop = tt?.def?.(tt.selected?.());
  const img = (src, cls) => artImg(src, { emoji: '🏰', color: skin?.data?.color || '#4f7ad8', className: cls, lazy: false });
  const skinBtn = h('button.ch-tower.ch-tower-skin', { dataset: { nav: 'towerSkin' }, 'aria-label': `Torres: ${skin?.name || 'clásicas'}. Cambiar aspecto`, title: skin?.name || '',
    onclick: () => { sfx(ctx, 'click'); st.api?.openCollection?.('towerSkin'); } },
  h('div.ch-tower-art', {}, img(skin?.images?.princess || skin?.image, 'ch-tw-p'), img(skin?.images?.king || skin?.image, 'ch-tw-k'), img(skin?.images?.princess || skin?.image, 'ch-tw-p')),
  h('div.ch-tower-txt', {}, h('small', {}, 'Torres'), h('b', {}, skin?.name ? shortTowerName(skin.name) : 'Clásicas')));
  let troopBtn = null;
  if (troop) {
    const chk = tt.canUpgrade?.(troop.id) || {};
    let fresh = 0; try { fresh = tt.unseen?.().length || 0; } catch { /* sin tropas nuevas */ }
    troopBtn = h('button.ch-tower.ch-troop.deck-tower-btn', { dataset: { nav: 'towerTroops' }, 'aria-label': `Tropa de torre: ${troop.name}, nivel ${tt.level(troop.id)}${fresh ? `. ${fresh} tropas nuevas` : ''}`,
      onclick: () => { sfx(ctx, 'click'); ctx.router.go('towerTroops'); } },
    h('div.ch-troop-art', {}, artImg(troop.art, { emoji: troop.emoji || '🏹', color: troop.color || '#43a047', className: 'ch-troop-img', lazy: false }),
      h('span.ch-troop-lvl', {}, `Nv ${tt.level(troop.id)}`), chk.ok ? h('span.ch-troop-up', { title: '¡Se puede mejorar!' }, '⬆') : null),
    h('div.ch-tower-txt', {}, h('small', {}, 'Tropa de torre'), h('b', {}, troop.name)),
    // Como el botón «Tropa» del Inicio: avisa de las tropas nuevas por elegir.
    fresh ? h('span.ch-troop-new', {}, fresh > 1 ? `¡${fresh} nuevas!` : '¡Nueva!') : null);
  }
  return h('section.ch-towers', { 'aria-label': 'Tus torres' }, skinBtn, troopBtn);
}

function chip(on, label, onclick, extra = '') { return h(`button.chip.ch-chip${on ? '.on' : ''}${extra}`, { onclick }, label); }
const clearFilters = () => Object.assign(view, { status: 'all', rarity: null, category: null, arena: null, fromParam: false });

/** Hoja «Ordenar y filtrar»: lo secundario en un solo sitio. Arena y tipo, plegados en «Más filtros». */
function openSortSheet(ctx) {
  const box = h('div.ch-sheet');
  const deck = new Set(viewedDeck());
  // Las mejorables que se listan abajo (las del mazo ya llevan su barra verde ⬆ arriba).
  const upCount = entriesOf(ctx).filter((e) => e.upgradable && !deck.has(e.def.id)).length;
  const prog = ctx.cards?.collectionProgress?.() || { byRarity: {} };
  let more = !!(view.arena || view.category);
  const set = (patch) => { sfx(ctx, 'tap'); Object.assign(view, patch, { fromParam: false }); draw(); render(); };
  const draw = () => box.replaceChildren(...[
    h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Ordenar por'),
      h('div.ch-sheet-chips', {}, Object.entries(SORTS).map(([k, s]) => chip(view.sort === k, `${s.icon} ${s.label}`, () => set({ sort: k }))))),
    h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Mostrar'),
      h('div.ch-sheet-chips', {}, Object.entries(STATUS_FILTERS).map(([k, label]) => chip(view.status === k, k === 'upgradable' ? `⬆ ${label} (${upCount})` : label, () => set({ status: k }), k === 'upgradable' ? '.is-up' : '')))),
    h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Rareza'),
      h('div.ch-sheet-chips', {}, RARITIES.map((r) => {
        const b = prog.byRarity?.[r] || { owned: 0, total: 0 };
        return h(`button.chip.ch-chip.ch-rar.r-${r}${view.rarity === r ? '.on' : ''}`, { onclick: () => set({ rarity: view.rarity === r ? null : r }) }, h('span.ch-rar-gem'), `${RARITY_LABEL[r]} ${b.owned}/${b.total}`);
      }))),
    more ? h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Arena'),
      h('div.ch-sheet-chips', {}, (ctx.content.arenas || []).map((a, i) => chip(view.arena === a.id, `🏟️ Arena ${a.order ?? i + 1}`, () => set({ arena: view.arena === a.id ? null : a.id })))),
      view.arena ? h('div.ch-sheet-note', {}, ctx.content.arenasById?.[view.arena]?.name || '') : null) : null,
    more ? h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Tipo'),
      h('div.ch-sheet-chips', {}, Object.entries(CATEGORY_LABEL).map(([c, label]) => chip(view.category === c, `${CATEGORY_ICON[c] || ''} ${label}`, () => set({ category: view.category === c ? null : c }))))) : null,
    more ? null : h('button.ch-sheet-more', { onclick: () => { sfx(ctx, 'tap'); more = true; draw(); } }, '➕ Más filtros (arena y tipo)'),
  ].filter(Boolean));
  draw();
  ctx.ui.modal.open({ title: '🔎 Ordenar y filtrar', content: box, className: 'ch-sheet-modal',
    actions: [{ label: 'Quitar filtros', onClick: () => { clearFilters(); sfx(ctx, 'tap'); render(); } }, { label: '¡Listo!', primary: true }] });
}

// Grupos de «Cartas por descubrir» abiertos o cerrados por el niño (por arena), durante la sesión.
const openArenas = new Map();

// 3.3: grupo de las cartas exclusivas del Camino Online Clásico (no salen en cofres hasta que son tuyas).
const ROAD_GROUP = '_onlineRoad';
// 3.5: grupo de las cartas exclusivas de los eventos (se consiguen en el Camino de cada evento).
const EVENT_GROUP = '_events';

function lockedSection(ctx, lockedAll) {
  const groups = [];
  for (const e of lockedAll) {
    const road = isRoadExclusiveCard(e.def);
    const event = isEventExclusiveCard(e.def);
    const id = road ? ROAD_GROUP : event ? EVENT_GROUP : e.def.unlockArena || '_';
    let g = groups.find((x) => x.id === id);
    if (!g) { g = { id, order: road ? 98 : event ? 99 : arenaOrder(ctx, e.def.unlockArena), items: [], road, event }; groups.push(g); }
    g.items.push(e);
  }
  if (groups.find((g) => g.road)) groups.find((g) => g.road).items.sort((a, b) => (a.def.unlock?.value || 0) - (b.def.unlock?.value || 0));
  // Arenas ya alcanzadas con TODAS sus cartas encontradas: una fila «✓ ¡Todas encontradas!» (que no parezca que falta la arena).
  const done = [];
  if (!activeFilters()) {
    const owned = new Set(ctx.cards?.ownedIds?.() || []);
    for (const a of ctx.content.arenas || []) {
      if (groups.some((g) => g.id === a.id) || !arenaReached(ctx, a.id)) continue;
      const defs = (ctx.cards?.all?.() || []).filter((d) => d.unlockArena === a.id);
      if (defs.length && defs.every((d) => owned.has(d.id))) done.push({ id: a.id, order: arenaOrder(ctx, a.id), n: defs.length });
    }
  }
  groups.sort((a, b) => a.order - b.order);
  const single = groups.length === 1;
  // Por defecto solo se abre el primer grupo que ya puedes encontrar en cofres: la lista no se hace eterna.
  const firstReached = groups.find((g) => !g.road && !g.event && arenaReached(ctx, ctx.content.arenasById?.[g.id]?.id))?.id;
  const doneRow = (g) => {
    const arena = ctx.content.arenasById?.[g.id];
    return h('div.ch-lgroup.is-reached.is-done', { dataset: { arena: g.id } },
      h('div.ch-lgroup-head', {},
        h('span.ch-lgroup-i', { 'aria-hidden': 'true' }, '✅'),
        h('span.ch-lgroup-t', {}, h('b', {}, `Arena ${g.order}`), arena?.name ? h('small', {}, arena.name) : null),
        h('span.ch-lgroup-n', {}, `¡Todas encontradas! ${g.n}/${g.n}`)));
  };
  const rows = [...groups.map((g) => ({ ...g, kind: 'todo' })), ...done.map((g) => ({ ...g, kind: 'done' }))].sort((a, b) => a.order - b.order);
  if (!rows.length) return null;
  return h('section.ch-locked', {},
    h('div.ch-sec-head', {}, h('div.ch-sec-tblock', {}, h('h2.ch-sec-title', {}, 'Cartas por descubrir')), h('span.ch-count.is-dim', {}, String(lockedAll.length))),
    rows.map((g) => {
      if (g.kind === 'done') return doneRow(g);
      if (g.road) return roadGroup(ctx, g, single);
      if (g.event) return eventGroup(ctx, g, single);
      const arena = ctx.content.arenasById?.[g.id];
      const reached = arenaReached(ctx, arena?.id);
      const open = single || (openArenas.has(g.id) ? openArenas.get(g.id) : g.id === firstReached);
      const toggle = () => { sfx(ctx, 'tap'); openArenas.set(g.id, !open); render(); };
      return h(`div.ch-lgroup${open ? '.is-open' : ''}${reached ? '.is-reached' : ''}`, { dataset: { arena: g.id } },
        h('button.ch-lgroup-head', { 'aria-expanded': open ? 'true' : 'false', onclick: single ? null : toggle, disabled: single ? true : null },
          h('span.ch-lgroup-i', { 'aria-hidden': 'true' }, reached ? '🎁' : '🔒'),
          h('span.ch-lgroup-t', {}, h('b', {}, arena ? `Arena ${g.order}` : 'Otras'), arena?.name ? h('small', {}, arena.name) : null),
          !reached && arena?.trophiesRequired ? h('span.ch-lgroup-tr', { title: `Necesitas ${arena.trophiesRequired} trofeos` }, `🏆 ${fmt(arena.trophiesRequired)}`) : null,
          h('span.ch-lgroup-n', {}, `${g.items.length} ${g.items.length === 1 ? 'carta' : 'cartas'}`),
          single ? null : h('span.ch-lgroup-chev', { 'aria-hidden': 'true' }, open ? '▲' : '▼')),
        open ? h('p.ch-lgroup-hint', {}, reached ? 'Salen en los cofres: ¡ábrelos para descubrirlas!' : 'Sube trofeos para llegar a esta arena.') : null,
        open ? h('div.ch-lcards.ch-cards', {}, g.items.map((e) => h('div.ch-cell.is-locked', {}, renderCard(e.def, {
          owned: false, reveal: true, size: 'm', tilt: false,
          onClick: () => { if (st.sel) { cancel(); return; } sfx(ctx, 'tap'); openCardDetail(ctx, e.def.id); },
        })))) : null);
    }));
}

/** 3.5: «🎉 Eventos»: cartas exclusivas de los eventos aún sin conseguir, cada una con «Evento: <nombre>» y botón a Eventos. */
function eventGroup(ctx, g, single) {
  const open = single || (openArenas.has(g.id) ? openArenas.get(g.id) : false);
  const toggle = () => { sfx(ctx, 'tap'); openArenas.set(g.id, !open); render(); };
  const liveId = (def) => { try { return ctx.events?.get?.(def.unlock?.value) ? def.unlock.value : null; } catch { return null; } };
  return h(`div.ch-lgroup.ch-lgroup-road.ch-lgroup-event${open ? '.is-open' : ''}`, { dataset: { arena: g.id } },
    h('button.ch-lgroup-head', { 'aria-expanded': open ? 'true' : 'false', onclick: single ? null : toggle, disabled: single ? true : null },
      h('span.ch-lgroup-i', { 'aria-hidden': 'true' }, '🎉'),
      h('span.ch-lgroup-t', {}, h('b', {}, 'Eventos'), h('small', {}, 'Cartas exclusivas')),
      h('span.ch-lgroup-n', {}, `${g.items.length} ${g.items.length === 1 ? 'carta' : 'cartas'}`),
      single ? null : h('span.ch-lgroup-chev', { 'aria-hidden': 'true' }, open ? '▲' : '▼')),
    open ? h('p.ch-lgroup-hint', {}, 'Cada una se consigue en el Camino de su evento. Los eventos vuelven cada año. Cuando sean tuyas, también saldrán en tus cofres.') : null,
    open ? h('div.ch-lcards.ch-cards', {}, g.items.map((e) => h('div.ch-cell.is-locked.is-road.is-event', { dataset: { cardCell: e.def.id } },
      renderCard(e.def, { owned: false, reveal: true, size: 'm', tilt: false,
        onClick: () => { if (st.sel) { cancel(); return; } sfx(ctx, 'tap'); openCardDetail(ctx, e.def.id); } }),
      h('span.ch-ev-label', {}, eventUnlockText(e.def, ctx))))) : null,
    open ? h('button.btn.btn-small.btn-blue.ch-road-go', { onclick: () => { sfx(ctx, 'click'); const first = g.items.map((e) => liveId(e.def)).find(Boolean); ctx.router?.go?.('events', first ? { event: first, tab: 'road' } : {}); } }, '🎪 Ver eventos') : null);
}

/** 3.3: «🌐 Camino Online Clásico»: cartas exclusivas aún sin conseguir, con las copas de su paso y botón al camino. */
function roadGroup(ctx, g, single) {
  const open = single || (openArenas.has(g.id) ? openArenas.get(g.id) : false);
  const toggle = () => { sfx(ctx, 'tap'); openArenas.set(g.id, !open); render(); };
  const goRoad = (value) => { sfx(ctx, 'click'); ctx.router?.go?.('onlineRoad', { mode: 'classic', ...(value ? { focus: value } : {}) }); };
  return h(`div.ch-lgroup.ch-lgroup-road${open ? '.is-open' : ''}`, { dataset: { arena: g.id } },
    h('button.ch-lgroup-head', { 'aria-expanded': open ? 'true' : 'false', onclick: single ? null : toggle, disabled: single ? true : null },
      h('span.ch-lgroup-i', { 'aria-hidden': 'true' }, '🌐'),
      h('span.ch-lgroup-t', {}, h('b', {}, 'Camino Online Clásico'), h('small', {}, 'Cartas exclusivas')),
      h('span.ch-lgroup-n', {}, `${g.items.length} ${g.items.length === 1 ? 'carta' : 'cartas'}`),
      single ? null : h('span.ch-lgroup-chev', { 'aria-hidden': 'true' }, open ? '▲' : '▼')),
    open ? h('p.ch-lgroup-hint', {}, 'Solo se consiguen subiendo el Camino Online Clásico (partidas online «Con trofeos» contra tus compañeros). Cuando sean tuyas, también saldrán en tus cofres.') : null,
    open ? h('div.ch-lcards.ch-cards', {}, g.items.map((e) => h('div.ch-cell.is-locked.is-road', { dataset: { cardCell: e.def.id } },
      renderCard(e.def, { owned: false, reveal: true, size: 'm', tilt: false,
        onClick: () => { if (st.sel) { cancel(); return; } sfx(ctx, 'tap'); openCardDetail(ctx, e.def.id); } }),
      h('small.ch-road-cap', {}, roadUnlockText(e.def))))) : null,
    open ? h('button.btn.btn-blue.btn-small.ch-road-go', { onclick: () => goRoad(g.items[0]?.def.unlock?.value) }, '🛣️ Ver el Camino Online') : null);
}

function listSections(ctx, deck, frame, maxLevel) {
  const entries = entriesOf(ctx);
  const inDeck = new Set(deck);
  const shown = filterEntries(entries.filter((e) => !inDeck.has(e.def.id)), view);
  const found = shown.filter((e) => e.owned);
  const lockedAll = shown.filter((e) => !e.owned).sort((a, b) => arenaOrder(ctx, a.def.unlockArena) - arenaOrder(ctx, b.def.unlockArena) || (SORTS[view.sort] || SORTS.cost).fn(a, b));
  const prog = ctx.cards?.collectionProgress?.() || { owned: 0, total: 0 };
  const pct = prog.total ? Math.floor((prog.owned / prog.total) * 100) : 0;
  const nf = activeFilters();
  const sel = st.sel;
  const filterLabel = nf ? (view.status === 'upgradable' && nf === 1 ? '⬆ Mejorables' : `🔎 Filtros (${nf})`) : `${SORTS[view.sort]?.icon || '💧'} ${SORTS[view.sort]?.label || 'Coste'}`;
  // Cambiando una carta del mazo, la cabecera de la lista es el aviso (fijo bajo las pestañas mientras bajas).
  const head = sel?.kind === 'deck' ? chooseBanner(ctx, deck, '.ch-found-banner') : h('div.ch-sec-head', {},
    h('div.ch-sec-tblock', {}, h('h2.ch-sec-title', {}, 'Cartas encontradas'),
      h('span.ch-count', { title: `${pct} % de la colección de cartas` }, `${prog.owned}/${prog.total}`, h('small', {}, ` · ${pct} %`))),
    h(`button.ch-filter-btn${nf ? '.is-on' : ''}`, { 'aria-label': 'Ordenar y filtrar las cartas', onclick: () => { sfx(ctx, 'click'); openSortSheet(ctx); } }, filterLabel),
    nf ? h('button.ch-filter-x', { 'aria-label': 'Quitar filtros', onclick: () => { sfx(ctx, 'tap'); clearFilters(); render(); } }, '✕') : null);

  const showFound = view.status !== 'locked';
  const showLocked = view.status === 'all' || view.status === 'locked';
  const foundCells = found.map((e) => {
    const isPop = st.pop?.kind === 'col' && st.pop.id === e.def.id;
    const chosen = sel?.kind === 'col' && sel.id === e.def.id;
    const card = cardEl(ctx, e, { frame, maxLevel, onClick: () => onFoundTap(e.def.id) });
    enableDrag(card, { kind: 'col', id: e.def.id });
    return h(`div.ch-cell${isPop ? '.has-pop' : ''}${chosen ? '.is-chosen' : ''}${sel?.kind === 'deck' ? '.target' : ''}`, { dataset: { cardCell: e.def.id } }, card, isPop ? popFor(e, 'col') : null);
  });
  const emptyText = !found.length ? (activeFilters() ? 'No hay cartas con estos filtros.' : emptyCollectionText(ctx)) : null;
  const foundSec = showFound ? h('section.ch-found', {}, head,
    foundCells.length ? h('div.ch-cards', {}, foundCells) : h('div.ch-empty', {}, h('span', { 'aria-hidden': 'true' }, view.status === 'upgradable' ? '🧩' : '🃏'), h('p', {}, view.status === 'upgradable' && !found.length ? '¡Ninguna carta lista para mejorar! Consigue fragmentos en cofres y monedas en batallas.' : emptyText))) : h('section.ch-found', {}, head);
  const lockedSec = showLocked && (lockedAll.length || !activeFilters()) ? lockedSection(ctx, lockedAll) : null;
  return [foundSec, lockedSec];
}

/** Mensaje de lista vacía según de dónde pueden salir cartas nuevas. */
export function emptyCollectionText(ctx) {
  const ownedSet = new Set(ctx.cards.ownedIds());
  const findable = ctx.cards.all().some((d) => !ownedSet.has(d.id) && !isExclusiveCard(d) && arenaReached(ctx, d.unlockArena));
  if (findable) return '¡Todas tus cartas están en el mazo! Abre cofres para descubrir cartas nuevas.';
  const next = ctx.arenas?.nextArena?.();
  if (next) return `¡Todas tus cartas están en el mazo! Gana trofeos para llegar a «${next.name}» y descubrir cartas nuevas.`;
  return '¡Todas tus cartas están en el mazo! Abre cofres para subirlas de nivel.';
}

// ---------------------------------------------------------------- Render

function render() {
  if (!st) return;
  const { ctx, host } = st;
  const deck = viewedDeck();
  const frame = equippedCardFrame(ctx);
  const maxLevel = ctx.cards.maxLevel?.() || cardMaxLevel(ctx.content);
  const scroller = host.closest('.screen');
  const keep = scroller?.scrollTop || 0;
  const right = host.querySelector('.ch-right');
  const keepRight = right?.scrollTop || 0;
  const wide = !!WIDE()?.matches;
  host.replaceChildren(h(`div.ch-decks${st.sel ? '.is-choosing' : ''}${st.sel?.kind === 'deck' ? '.is-swapping' : ''}`, {},
    // En horizontal ancho el mazo llena la columna izquierda y las torres encabezan la de la derecha (todo a la vista).
    h('div.ch-left', {}, deckSection(ctx, deck, frame, maxLevel, wide), wide ? null : towersSection(ctx)),
    h('div.ch-right', {}, wide ? towersSection(ctx) : null, listSections(ctx, deck, frame, maxLevel))));
  if (scroller) scroller.scrollTop = keep;
  const r2 = host.querySelector('.ch-right'); if (r2) r2.scrollTop = keepRight;
  st.deal = false;
  placePop();
  clearTimeout(st.placedTimer);
  st.placedTimer = setTimeout(() => { if (st) st.placed = new Set(); }, 600);
}

/**
 * Monta la pestaña Mazos en `host`.
 * params: { deckIndex, use|selectCardId (carta a poner en el mazo), filter ('upgradable'|'locked'|'unlocked'), openCardId, focus ('list') }
 * api: { openCollection(type) }
 */
export function mountDecks(host, ctx, params = {}, api = {}) {
  unmountDecks();
  st = { ctx, host, api, deckIndex: ctx.decks.activeIndex, pop: null, sel: null, placed: new Set(), deal: true, offs: [], dragging: false };
  if (typeof params.deckIndex === 'number' && params.deckIndex >= 0 && params.deckIndex < (ctx.decks.count || 3)) st.deckIndex = params.deckIndex;
  if (params.filter && STATUS_FILTERS[params.filter]) Object.assign(view, { status: params.filter, rarity: null, category: null, arena: null, fromParam: true });
  else if (view.fromParam) Object.assign(view, { status: 'all', fromParam: false });
  const pre = params.use || params.selectCardId;
  if (pre) {
    const deck = viewedDeck();
    if (!ctx.cards.isOwned(pre)) ctx.ui.toast.show('Aún no tienes esa carta', { type: 'warn', icon: '🔒' });
    else if (deck.includes(pre)) { st.pop = { kind: 'deck', slot: deck.indexOf(pre) }; ctx.ui.toast.show('¡Esa carta ya está en este mazo!', { icon: '🃏' }); }
    else st.sel = { kind: 'col', id: pre };
  }
  // Tocar fuera de las cartas cierra los botones o cancela el cambio.
  // (en todo el documento, salvo ventanas y el Profe Búho del tutorial).
  st.onTap = (e) => {
    if (!st || (!st.sel && !st.pop) || !e.target?.closest) return;
    if (e.target.closest('#modal-layer, .coach-layer, .coach, .mrc, .ch-pop, .ch-banner, .ch-dslot, .ch-auto, .ch-tower, .ch-filter-btn, .ch-filter-x')) return;
    cancel();
  };
  document.addEventListener('click', st.onTap);
  // Escape cancela el modo «elige» o cierra los botones de la carta (si no hay una ventana abierta: esa la cierra el modal).
  st.onKey = (e) => { if (e.key === 'Escape' && st && (st.sel || st.pop) && !ctx.ui.modal?.count) { e.preventDefault(); sfx(ctx, 'click'); cancel(); } };
  document.addEventListener('keydown', st.onKey);
  render();
  const rerender = () => { if (st && !st.dragging) render(); };
  st.onWide = () => { if (st && !st.dragging) render(); };
  WIDE()?.addEventListener?.('change', st.onWide);
  st.offs = ['card:upgraded', 'card:unlocked', 'deck:changed', 'towerTroop:selected', 'towerTroop:upgraded', 'cosmetic:equipped'].map((e) => ctx.bus.on(e, rerender));
  if (params.focus === 'list' || params.filter) requestAnimationFrame(() => host.querySelector('.ch-found')?.scrollIntoView?.({ block: 'start' }));
  if (params.openCardId) openCardDetail(ctx, params.openCardId, { onChange: () => render(), onUseInDeck: (cid) => { if (st) startUse(cid); }, hideUse: viewedDeck().includes(params.openCardId) });
}

export function unmountDecks() {
  if (!st) return;
  st.offs.forEach((off) => off?.());
  document.removeEventListener('click', st.onTap);
  document.removeEventListener('keydown', st.onKey);
  WIDE()?.removeEventListener?.('change', st.onWide);
  clearTimeout(st.placedTimer);
  document.querySelectorAll('.deck-ghost').forEach((g) => g.remove());
  st = null;
}
