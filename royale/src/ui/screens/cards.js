// Pantalla «Cartas» (pestaña de la barra inferior): dos pestañas grandes arriba.
//  - 🃏 Mazos: tu mazo (2×4), tus torres y tu tropa de torre, y todas tus cartas para ponerlas en el mazo (cardsDeck.js).
//  - 🎨 Colección: avatares, marcos, emotes, torres, efectos… (cardsCollection.js). Las cartas no: esas están en Mazos.
// La pestaña va en los parámetros de la ruta (`cards` { tab: 'decks' | 'collection', cat }) para que los enlaces y
// «Atrás» la recuerden. Alias: `decks` → Mazos; `customize` { tab } → Colección en esa categoría.
import { h } from '../dom.js';
import { mountDecks, unmountDecks } from './cardsDeck.js';
import { mountCollection, unmountCollection, currentCategory } from './cardsCollection.js';

export { filterEntries, SORTS, STATUS_FILTERS } from './cardsDeck.js';

export const CARD_TABS = [
  { id: 'decks', label: 'Mazos', icon: '🃏' },
  { id: 'collection', label: 'Colección', icon: '🎨' },
];

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* audio opcional */ } };
let cur = null; // { ctx, root, tab, body, tabsEl, offs, params }

function badgeFor(ctx, id) {
  try {
    if (id === 'decks') return ctx.cards?.upgradableIds?.().length || 0;
    return ctx.cosmetics?.stats?.().newCount || 0;
  } catch { return 0; }
}

function renderTabs() {
  const { ctx } = cur;
  cur.tabsEl.replaceChildren(...CARD_TABS.map((t) => {
    const on = t.id === cur.tab;
    const n = badgeFor(ctx, t.id);
    return h(`button.ch-tab${on ? '.is-active' : ''}`, {
      role: 'tab', 'aria-selected': on ? 'true' : 'false', dataset: { cardsTab: t.id },
      onclick: () => { if (!on) { sfx(ctx, 'click'); showTab(t.id); } },
    }, h('span.ch-tab-i', { 'aria-hidden': 'true' }, t.icon), h('span.ch-tab-l', {}, t.label),
    n ? h(`span.ch-tab-dot${t.id === 'decks' ? '.is-up' : ''}`, { title: t.id === 'decks' ? `${n} cartas para mejorar` : `${n} cosas nuevas` }, n > 99 ? '99+' : String(n)) : null);
  }));
}

function showTab(tab, params = {}) {
  const { ctx, root } = cur;
  unmountDecks(); unmountCollection();
  if (cur.tab !== tab) ctx.ui.toast?.dismiss?.(); // los avisos de una pestaña (equipar, misiones…) no se quedan tapando la otra
  cur.tab = tab;
  root.dataset.cardsTab = tab;
  renderTabs();
  root.scrollTop = 0;
  const body = h('div.ch-body');
  cur.body.replaceWith(body); cur.body = body;
  const routeParams = (extra) => ctx.router.setParams?.({ tab, ...extra });
  if (tab === 'collection') {
    mountCollection(body, ctx, params, { onCategory: (cat) => routeParams({ cat }) });
    routeParams({ cat: currentCategory() }); // la ruta dice la categoría que se ve (al volver se reabre la última)
  } else {
    mountDecks(body, ctx, params, { openCollection: (cat) => showTab('collection', { cat }) });
    routeParams({});
  }
}

export default {
  id: 'cards',
  title: 'Cartas',
  showTopBar: true,
  showNav: true,
  mount(root, params = {}, ctx) {
    const tab = params.tab === 'collection' ? 'collection' : 'decks';
    const tabsEl = h('div.ch-tabs', { role: 'tablist', 'aria-label': 'Cartas' });
    const body = h('div.ch-body');
    root.appendChild(h('div.ch-page', {}, tabsEl, body));
    cur = { ctx, root, tab, body, tabsEl, offs: [] };
    showTab(tab, params);
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (cur?.root === root) renderTabs(); }, 80); };
    cur.offs = ['card:upgraded', 'card:unlocked', 'wallet:changed', 'cosmetic:unlocked', 'cosmetic:seen', 'cosmetic:granted'].map((e) => ctx.bus.on(e, refresh));
  },
  unmount() { unmountDecks(); unmountCollection(); cur?.ctx?.ui?.toast?.dismiss?.('cards-tab'); cur?.offs.forEach((off) => off?.()); cur = null; },
};
