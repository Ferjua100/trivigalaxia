// Cartas › Colección: los cosméticos (avatares, marcos, fondos, títulos, emotes, torres, campos, marcos de carta,
// efectos de victoria y celebraciones). Sin las cartas: esas están en la pestaña Mazos.
// Orden pensado para niños: 1) una rejilla compacta de categorías (icono + nombre corto, 2 filas); 2) lo que llevas
// equipado de esa categoría (tarjeta de perfil solo en las de perfil; los 6 huecos de emotes en Emotes);
// 3) los objetos. Tocar un objeto → ficha con UN botón grande «Equipar». Emotes: Equipar → toca un hueco (como el mazo).
// Filtros (estado, rareza, origen, arena, tipo de emote, favoritos) detrás de un solo botón.
import { h } from '../dom.js';
import { RARITIES, RARITY_COLOR } from '../../core/util.js';
import { COSMETIC_TYPES, MAX_EMOTES, SOURCE_LABEL } from '../../progression/cosmetics.js';
import { gemText } from '../gemIcon.js';
import { openCosmeticDetail, filterCosmetics, lockShort, SOURCE_ICON } from './customize.js';
import { shortTowerName } from './cardsDeck.js';
import { TYPE_ICON, sfx, cosmeticVisual, renderProfileCard, cosmeticPreview, arenaOf, cosRarityLabel } from './cosmeticArt.js';

/** Categorías de la Colección, en dos filas: perfil y batalla. `short` cabe en el botón; `label` es el título (empieza
 *  por la misma palabra que el botón, para que el niño sepa dónde está). */
export const COLLECTION_CATEGORIES = [
  { id: 'avatar', short: 'Avatares', label: 'Avatares' },
  { id: 'profileFrame', short: 'Marcos', label: 'Marcos de perfil' },
  { id: 'profileBackground', short: 'Fondos', label: 'Fondos' },
  { id: 'title', short: 'Títulos', label: 'Títulos' },
  { id: 'emote', short: 'Emotes', label: 'Emotes' },
  { id: 'towerSkin', short: 'Torres', label: 'Torres' },
  { id: 'battlefield', short: 'Campos', label: 'Campos de batalla' },
  { id: 'cardFrame', short: 'Marcos de carta', label: 'Marcos de carta' },
  { id: 'victoryEffect', short: 'Victoria', label: 'Victoria' },
  { id: 'celebration', short: 'Fiestas', label: 'Fiestas' },
  // 3.0 Touchdown Royale
  { id: 'tdScoreEffect', short: 'Touchdown', label: 'Touchdown' },
  { id: 'tdStadiumSkin', short: 'Estadios', label: 'Estadios' },
];
const PROFILE_TYPES = ['avatar', 'profileFrame', 'profileBackground', 'title'];
/** Nombre a mostrar en las casillas: en Torres sobra «Torres de…» (todas empiezan igual y se cortaba lo importante). */
const itemName = (def) => (def?.type === 'towerSkin' ? shortTowerName(def.name) : def?.name || '');
const catOf = (id) => COLLECTION_CATEGORIES.find((c) => c.id === id) || { id, short: id, label: id };
const HINT = {
  towerSkin: 'Tus torres en la batalla: la del rey y las dos de las princesas.',
  cardFrame: 'El marco de tus cartas en la mano, el mazo y los cofres.',
  victoryEffect: 'El efecto que sale a pantalla completa cuando ganas una batalla.',
  celebration: 'Tu fiesta en la pantalla de victoria, alrededor de tu avatar.',
  battlefield: 'El suelo de la arena donde juegas.',
  tdScoreEffect: 'Sale en Touchdown cuando TU tropa cruza la línea y anota.',
  tdStadiumSkin: 'Decora tu estadio de Touchdown: una decoración en cada hueco.',
};

// Estado de la vista (se recuerda durante la sesión).
const state = { cat: 'avatar', rarity: null, status: 'all', source: null, arena: null, emoteCat: null, favOnly: false, emoteSlot: null, chooseEmote: null };
const resetFilters = () => Object.assign(state, { rarity: null, status: 'all', source: null, arena: null, emoteCat: null, favOnly: false });
const filterCount = () => (state.status !== 'all' ? 1 : 0) + (state.rarity ? 1 : 0) + (state.source ? 1 : 0) + (state.arena ? 1 : 0) + (state.emoteCat ? 1 : 0) + (state.favOnly ? 1 : 0);

let cur = null; // { ctx, host, offs, onTap, onKey, api }
// Orden de la rejilla congelado mientras ves una categoría con los mismos filtros: al equipar o al abrir un «¡Nuevo!»
// la casilla no salta a otro sitio (solo se mueve la marca ✔).
let frozen = { key: null, order: new Map() };
const orderKey = () => [state.cat, state.rarity, state.status, state.source, state.arena, state.emoteCat, state.favOnly].join('|');

// ---------------------------------------------------------------- Piezas

function categoryGrid(ctx, st) {
  return h('div.cc-cats', { role: 'tablist', 'aria-label': 'Categorías de la colección' },
    COLLECTION_CATEGORIES.filter((c) => (st.byType?.[c.id]?.total || 0) > 0).map((c) => {
      const b = st.byType[c.id];
      const on = c.id === state.cat;
      return h(`button.cc-cat${on ? '.is-active' : ''}`, {
        role: 'tab', 'aria-selected': on ? 'true' : 'false', 'aria-label': `${c.label}: ${b.owned} de ${b.total}${b.new ? `, ${b.new} nuevos` : ''}`,
        dataset: { colTab: c.id }, onclick: () => pickCategory(ctx, c.id),
      }, h('span.cc-cat-i', { 'aria-hidden': 'true' }, TYPE_ICON[c.id] || '✨'), h(`span.cc-cat-l${c.short.length > 9 ? '.is-2l' : c.short.length === 9 ? '.is-long' : ''}`, {}, c.short),
      b.new ? h('span.cc-cat-new', {}, b.new > 9 ? '9+' : String(b.new)) : null);
    }));
}

function pickCategory(ctx, id) {
  if (id === state.cat) return;
  sfx(ctx, 'tap');
  ctx.ui.toast?.dismiss?.('cards-tab'); // la confirmación de la otra categoría no se queda tapando esta
  state.cat = id; state.emoteSlot = null; state.chooseEmote = null; resetFilters();
  cur?.api?.onCategory?.(id);
  render();
}

/** Lo equipado ahora en esta categoría (una franja compacta). */
function equippedStrip(ctx, type) {
  const cos = ctx.cosmetics;
  if (PROFILE_TYPES.includes(type)) {
    return h('div.cc-equip.cc-equip-profile', {}, renderProfileCard(ctx, { compact: true, animate: false }));
  }
  if (type === 'emote') return emoteSlots(ctx);
  if (type === 'tdStadiumSkin') return stadiumSkinSlots(ctx);
  const def = cos.equippedDef(type);
  const canReplay = ['victoryEffect', 'celebration', 'tdScoreEffect'].includes(type);
  const random = cos.isRandom(type);
  const ownedCount = cos.all(type).filter((c) => cos.isOwned(c.id)).length;
  // En reposo, el dibujo del objeto (nunca un recuadro vacío); ▶ reproduce el efecto ahí mismo y luego vuelve el dibujo.
  const vis = h('div.cc-equip-vis', {}, cosmeticVisual(def, { size: 's', ctx, lazy: false }));
  let back = null;
  const playHere = () => {
    clearTimeout(back);
    const pv = cosmeticPreview(ctx, def, { label: false });
    vis.classList.add('is-preview'); vis.replaceChildren(pv.el);
    back = setTimeout(() => { if (!vis.isConnected) return; vis.classList.remove('is-preview'); vis.replaceChildren(cosmeticVisual(def, { size: 's', ctx, lazy: false })); }, 3600);
  };
  return h('div.cc-equip', {},
    vis,
    h('div.cc-equip-txt', {}, h('small', {}, random ? '🎲 Al azar entre los tuyos' : 'Equipado'), h('b', {}, def ? itemName(def) : '—'), h('span.cc-equip-hint', {}, HINT[type] || '')),
    h('div.cc-equip-btns', {},
      canReplay && def ? h('button.cc-mini-btn', { 'aria-label': 'Ver el efecto', title: 'Ver el efecto', onclick: () => { sfx(ctx, 'click'); playHere(); } }, '▶') : null,
      ownedCount > 1 ? h(`button.cc-mini-btn.col-random${random ? '.is-on' : ''}`, { 'aria-pressed': random ? 'true' : 'false', 'aria-label': 'Aleatorio', title: 'Aleatorio: uno de los tuyos en cada batalla', onclick: () => {
        sfx(ctx, 'tap'); cos.setRandom(type, !random);
        ctx.ui.toast.show(!random ? '🎲 ¡En cada batalla saldrá uno de los tuyos al azar!' : 'Aleatorio desactivado', { icon: '🎲', type: 'info', tag: 'cards-tab', replace: true });
        render();
      } }, '🎲') : null));
}

/** Huecos de decoración del estadio de Touchdown (césped, postes, pancartas, mascota, banderines, marcador). Tocar uno con
 *  decoración abre su ficha (Equipar / Desequipar); uno vacío explica cómo llenarlo. */
function stadiumSkinSlots(ctx) {
  const cos = ctx.cosmetics;
  const eq = cos.stadiumSkins?.() || {};
  const slots = cos.stadiumSkinSlots || [];
  const labels = cos.stadiumSkinSlotLabel || {};
  return h('div.cc-equip.cc-equip-emotes', {},
    h('div.cc-ehint', {}, '🏟️ Tu estadio de Touchdown'),
    h('div.cc-eslots.cc-eslots-td', {}, slots.map((slot) => {
      const def = eq[slot] ? ctx.content.cosmeticsById[eq[slot]] : null;
      return h(`button.cc-eslot${def ? '' : '.is-empty'}`, {
        'aria-label': `${labels[slot] || slot}${def ? `: ${def.name}` : ', sin decoración'}`, dataset: { skinSlot: slot },
        onclick: () => { sfx(ctx, 'tap'); if (def) openDetail(ctx, def.id); else ctx.ui.toast.show(`Elige abajo una decoración de «${labels[slot] || slot}» y pulsa «Equipar»`, { icon: '🏟️', type: 'info', tag: 'cards-tab', replace: true }); },
      }, def ? cosmeticVisual(def, { size: 's', ctx, lazy: false }) : h('span.cc-eslot-plus', {}, '+'), h('small.cc-eslot-n', {}, labels[slot] || slot));
    })));
}

/** Los 6 huecos de emotes de batalla (Equipar → tocar un hueco, o tocar un hueco → tocar un emote). */
function emoteSlots(ctx) {
  const cos = ctx.cosmetics;
  const slots = cos.emoteSlots();
  const choosing = state.chooseEmote ? ctx.content.cosmeticsById[state.chooseEmote] : null;
  const grid = h('div.cc-eslots', {}, slots.map((id, i) => {
    const def = id ? ctx.content.cosmeticsById[id] : null;
    const sel = state.emoteSlot === i;
    return h(`button.cc-eslot${sel ? '.is-selected' : ''}${def ? '' : '.is-empty'}${choosing ? '.is-target' : ''}`, {
      'aria-label': `Hueco ${i + 1}${def ? `: ${def.name}` : ', vacío'}`, dataset: { eslot: i },
      onclick: () => onSlot(ctx, i, def),
    }, def ? cosmeticVisual(def, { size: 's', ctx, lazy: false }) : h('span.cc-eslot-plus', {}, '+'), h('small.cc-eslot-n', {}, i + 1));
  }));
  const hint = choosing ? h('div.cc-ebanner.ch-banner', {}, h('span.cc-ebanner-vis', { 'aria-hidden': 'true' }, cosmeticVisual(choosing, { size: 's', ctx, lazy: false })), h('span', {}, `Elige un hueco para «${choosing.name}»`), h('button.ch-banner-x', { 'aria-label': 'Cancelar', onclick: (e) => { e.stopPropagation(); sfx(ctx, 'click'); state.chooseEmote = null; render(); } }, '✕'))
    : state.emoteSlot != null ? h('div.cc-ebanner.ch-banner', {}, h('span', {}, `Toca un emote para el hueco ${state.emoteSlot + 1}`), h('button.ch-banner-x', { 'aria-label': 'Cancelar', onclick: (e) => { e.stopPropagation(); sfx(ctx, 'click'); state.emoteSlot = null; render(); } }, '✕'))
      : h('div.cc-ehint', {}, `💬 Tus ${MAX_EMOTES} emotes de batalla`);
  return h(`div.cc-equip.cc-equip-emotes${choosing || state.emoteSlot != null ? '.is-choosing' : ''}`, {}, hint, grid);
}

function onSlot(ctx, i, def) {
  const cos = ctx.cosmetics;
  if (state.chooseEmote) {
    const id = state.chooseEmote;
    cos.equip(id, { slot: i });
    if (cos.isNew?.(id)) cos.markSeen(id);
    sfx(ctx, 'unlock');
    ctx.ui.toast.show(`¡Listo! ${ctx.content.cosmeticsById[id]?.name || 'El emote'} está en el hueco ${i + 1}`, { icon: '💬', type: 'success', tag: 'cards-tab', replace: true });
    state.chooseEmote = null;
    render();
    return;
  }
  sfx(ctx, 'tap');
  if (def && state.emoteSlot == null) { openDetail(ctx, def.id); return; }
  state.emoteSlot = state.emoteSlot === i ? null : i;
  render();
}

function openDetail(ctx, id) {
  openCosmeticDetail(ctx, id, {
    onChange: () => render(),
    emoteSlot: state.emoteSlot,
    onEquipEmote: (eid) => { state.chooseEmote = eid; state.emoteSlot = null; sfx(ctx, 'tap'); render(); cur?.host.querySelector('.cc-equip-emotes')?.scrollIntoView?.({ block: 'nearest' }); },
  });
}

function itemTile(ctx, e) {
  const def = e.def;
  const slotNum = def.type === 'emote' && e.equipped ? ctx.cosmetics.emoteSlots().indexOf(def.id) + 1 : null;
  return h(`button.col-item.cc-item.r-${e.rarity}`, {
    class: [e.owned ? 'is-owned' : 'is-locked', e.equipped ? 'is-equipped' : '', e.isNew ? 'is-new' : '', state.chooseEmote === def.id ? 'is-picking' : ''].join(' '),
    style: { '--rc': RARITY_COLOR[e.rarity] || RARITY_COLOR.common }, dataset: { cosId: def.id },
    'aria-label': `${def.name}${e.equipped ? ', equipado' : ''}${e.owned ? '' : ', bloqueado'}${e.isNew ? ', nuevo' : ''}`,
    onclick: () => onItem(ctx, e),
  },
  h('div.col-item-vis', {}, cosmeticVisual(def, { size: def.type === 'title' ? 's' : 'm', ctx })),
  h('div.col-item-name', { title: def.name }, itemName(def)),
  e.owned ? null : h('div.col-item-foot', {}, h('span.col-item-lock', {}, gemText(lockShort(def)))),
  e.exclusive ? h('span.col-excl', {}, 'EXCLUSIVO') : null,
  e.isNew ? h('span.col-new', {}, '¡Nuevo!') : null,
  e.favorite ? h('span.col-fav', { 'aria-hidden': 'true' }, '★') : null,
  e.equipped ? h('span.col-check', {}, slotNum ? String(slotNum) : '✔') : null,
  e.owned ? null : h('span.col-lock-ic', { 'aria-hidden': 'true' }, '🔒'));
}

function onItem(ctx, e) {
  sfx(ctx, 'tap');
  // Con un hueco de emote elegido, tocar un emote conseguido lo pone ahí directamente.
  if (e.def.type === 'emote' && state.emoteSlot != null && e.owned) {
    ctx.cosmetics.equip(e.def.id, { slot: state.emoteSlot });
    if (e.isNew) ctx.cosmetics.markSeen(e.def.id);
    sfx(ctx, 'unlock');
    const nextEmpty = ctx.cosmetics.emoteSlots().indexOf(null);
    state.emoteSlot = nextEmpty >= 0 ? nextEmpty : null;
    render();
    return;
  }
  state.chooseEmote = null;
  openDetail(ctx, e.def.id);
}

/** Hoja «Filtrar»: estado, rareza, origen, arena, tipo de emote, favoritos y acciones de la categoría. */
function openFilterSheet(ctx) {
  const type = state.cat;
  const cos = ctx.cosmetics;
  const box = h('div.ch-sheet');
  const set = (patch) => { sfx(ctx, 'tap'); Object.assign(state, patch); draw(); render(); };
  const chip = (on, label, onclick, extra = '') => h(`button.chip.ch-chip${on ? '.on' : ''}${extra}`, { onclick }, label);
  // Lo de todos los días a la vista (mostrar, rareza); el resto (origen, arena, tipo de emote) plegado en «Más filtros».
  let more = !!(state.source || state.arena || state.emoteCat);
  const draw = () => {
    const entries = cos.list(type);
    const counts = { owned: entries.filter((e) => e.owned).length, locked: entries.filter((e) => !e.owned).length, new: entries.filter((e) => e.isNew).length };
    const rarities = RARITIES.filter((r) => entries.some((e) => e.rarity === r));
    const sources = [...new Set(entries.map((e) => e.source))].filter((s) => s !== 'default');
    const arenas = (ctx.content.arenas || []).filter((a) => entries.some((e) => arenaOf(e.def) === a.id));
    const cats = type === 'emote' ? (ctx.content.emoteCategories || []).filter((c) => entries.some((e) => e.def.emoteCategory === c.id)) : [];
    const favs = type === 'emote' ? cos.favorites() : [];
    const hasMore = sources.length > 1 || arenas.length > 0 || cats.length > 0;
    // replaceChildren nativo escribiría «null» como texto: solo las filas que existen.
    box.replaceChildren(...[
      h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Mostrar'), h('div.ch-sheet-chips', {},
        chip(state.status === 'all' && !state.favOnly, `Todos (${entries.length})`, () => set({ status: 'all', favOnly: false })),
        counts.owned ? chip(state.status === 'owned', `✔ Conseguidos (${counts.owned})`, () => set({ status: 'owned' })) : null,
        counts.locked ? chip(state.status === 'locked', `🔒 Bloqueados (${counts.locked})`, () => set({ status: 'locked' })) : null,
        counts.new || state.status === 'new' ? chip(state.status === 'new', `✨ ¡Nuevos! (${counts.new})`, () => set({ status: 'new' }), '.is-new') : null,
        type === 'emote' ? chip(state.favOnly, `★ Favoritos (${favs.length})`, () => set({ favOnly: !state.favOnly })) : null)),
      rarities.length > 1 ? h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Rareza'), h('div.ch-sheet-chips', {},
        rarities.map((r) => h(`button.chip.ch-chip.ch-rar.r-${r}${state.rarity === r ? '.on' : ''}`, { style: { '--rc': RARITY_COLOR[r] }, onclick: () => set({ rarity: state.rarity === r ? null : r }) }, h('span.ch-rar-gem'), cosRarityLabel(r))))) : null,
      more && sources.length > 1 ? h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Cómo se consigue'), h('div.ch-sheet-chips', {},
        sources.map((s) => chip(state.source === s, gemText(`${SOURCE_ICON[s] || ''} ${SOURCE_LABEL[s] || s}`), () => set({ source: state.source === s ? null : s }))))) : null,
      more && arenas.length ? h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Arena'), h('div.ch-sheet-chips', {},
        arenas.map((a) => chip(state.arena === a.id, `🏟️ ${a.name}`, () => set({ arena: state.arena === a.id ? null : a.id }))))) : null,
      more && cats.length ? h('div.ch-sheet-row', {}, h('div.ch-sheet-l', {}, 'Tipo de emote'), h('div.ch-sheet-chips', {},
        cats.map((c) => h(`button.chip.ch-chip${state.emoteCat === c.id ? '.on' : ''}`, { style: { '--cc': c.color }, onclick: () => set({ emoteCat: state.emoteCat === c.id ? null : c.id }) }, c.name)))) : null,
      (counts.new || favs.length) ? h('div.ch-sheet-row.ch-sheet-acts', {},
        counts.new ? h('button.btn.btn-small.btn-blue.col-seen', { onclick: () => { sfx(ctx, 'tap'); cos.markAllSeen(type); draw(); render(); } }, '👀 Marcar todo como visto') : null,
        favs.length ? h('button.btn.btn-small.btn-green', { onclick: () => {
          sfx(ctx, 'unlock');
          favs.slice(0, MAX_EMOTES).forEach((id, i) => cos.equip(id, { slot: i }));
          ctx.ui.toast.show('¡Tus favoritos están en la rueda de emotes!', { icon: '★', type: 'success' });
          draw(); render();
        } }, '⚡ Usar mis favoritos') : null) : null,
      hasMore && !more ? h('button.ch-sheet-more', { onclick: () => { sfx(ctx, 'tap'); more = true; draw(); } }, type === 'emote' ? '➕ Más filtros (tipo, arena…)' : '➕ Más filtros (arena, origen…)') : null,
    ].filter(Boolean));
  };
  draw();
  ctx.ui.modal.open({ title: `🔎 Filtrar ${catOf(type).label.toLowerCase()}`, content: box, className: 'ch-sheet-modal',
    actions: [{ label: 'Quitar filtros', onClick: () => { resetFilters(); sfx(ctx, 'tap'); render(); } }, { label: '¡Listo!', primary: true }] });
}

// ---------------------------------------------------------------- Render

function render() {
  if (!cur) return;
  const { ctx, host } = cur;
  const scroller = host.closest('.screen');
  const keep = scroller?.scrollTop || 0;
  const cos = ctx.cosmetics;
  const type = state.cat;
  const st = cos.stats();
  const tabSt = st.byType[type] || { owned: 0, total: 0, pct: 0, new: 0 };
  const entries = cos.list(type);
  let shown = filterCosmetics(entries, state);
  const key = orderKey();
  if (frozen.key !== key) frozen = { key, order: new Map(shown.map((e, i) => [e.def.id, i])) };
  else shown = shown.slice().sort((a, b) => (frozen.order.get(a.def.id) ?? 1e6) - (frozen.order.get(b.def.id) ?? 1e6));
  const nf = filterCount();
  const cat = catOf(type);
  host.replaceChildren(h(`div.cc${state.chooseEmote ? '.is-choosing' : ''}`, {},
    h('div.cc-top', {},
      h('div.cc-total', { title: 'Cosméticos conseguidos' }, h('span', {}, 'Tu colección'), h('b', {}, `${st.owned}/${st.total}`), h('span.cc-total-pct', {}, `${st.pct} %`)),
      categoryGrid(ctx, st)),
    h('section.cc-main', { dataset: { cat: type } },
      h('div.cc-head', {},
        h('h2.cc-title', {}, h('span', { 'aria-hidden': 'true' }, TYPE_ICON[type] || ''), ` ${cat.label}`),
        h('div.cc-stat', {}, h('span', {}, `${tabSt.owned}/${tabSt.total}`), h('div.col-bar.is-small', {}, h('div.col-bar-fill', { style: { width: `${tabSt.pct}%` } })), h('b', {}, `${tabSt.pct} %`)),
        h(`button.ch-filter-btn${nf ? '.is-on' : ''}`, { 'aria-label': 'Filtrar', onclick: () => { sfx(ctx, 'click'); openFilterSheet(ctx); } }, nf ? `🔎 Filtros (${nf})` : '🔎 Filtrar'),
        nf ? h('button.ch-filter-x', { 'aria-label': 'Quitar filtros', onclick: () => { sfx(ctx, 'tap'); resetFilters(); render(); } }, '✕') : null),
      equippedStrip(ctx, type),
      shown.length ? h('div.col-grid.cc-grid', { class: `is-${type}` }, shown.map((e) => itemTile(ctx, e)))
        : h('div.ch-empty', {}, h('span', { 'aria-hidden': 'true' }, '🔍'), h('p', {}, state.favOnly ? 'Aún no tienes emotes favoritos: abre un emote y pulsa «☆ Favorito».' : 'No hay nada con estos filtros.'),
          nf ? h('button.btn.btn-primary', { onclick: () => { sfx(ctx, 'tap'); resetFilters(); render(); } }, 'Ver todo') : null))));
  if (scroller) scroller.scrollTop = keep;
}

/**
 * Monta la pestaña Colección en `host`.
 * params: { cat (tipo de cosmético), open (id a abrir) } · api: { onCategory(type) }
 */
export function mountCollection(host, ctx, params = {}, api = {}) {
  unmountCollection();
  cur = { ctx, host, api, offs: [] };
  if (params.cat && COSMETIC_TYPES.includes(params.cat) && params.cat !== state.cat) { resetFilters(); state.cat = params.cat; }
  state.emoteSlot = null; state.chooseEmote = null;
  frozen = { key: null, order: new Map() }; // al volver a entrar, orden normal (equipados y nuevos primero)
  // Tocar fuera de los huecos cancela «elige un hueco».
  cur.onTap = (e) => {
    if (!state.chooseEmote && state.emoteSlot == null) return;
    if (e.target.closest('#modal-layer, .coach-layer, .coach, .cc-eslot, .ch-banner, .cc-item, .ch-filter-btn')) return;
    state.chooseEmote = null; state.emoteSlot = null; render();
  };
  document.addEventListener('click', cur.onTap);
  cur.onKey = (e) => {
    if (e.key !== 'Escape' || ctx.ui.modal?.count || (!state.chooseEmote && state.emoteSlot == null)) return;
    e.preventDefault(); sfx(ctx, 'click'); state.chooseEmote = null; state.emoteSlot = null; render();
  };
  document.addEventListener('keydown', cur.onKey);
  render();
  if (params.open) setTimeout(() => { if (cur?.host === host) openDetail(ctx, params.open); }, 120);
  let t = null;
  const rerender = () => { clearTimeout(t); t = setTimeout(() => { if (cur?.host !== host) return; if (!ctx.ui.modal?.count) render(); else rerender(); }, 60); };
  cur.offs = ['cosmetic:unlocked', 'cosmetic:equipped', 'cosmetic:favorite', 'cosmetic:seen'].map((e) => ctx.bus.on(e, rerender));
}

export function unmountCollection() {
  if (!cur) return;
  cur.offs.forEach((f) => f?.());
  document.removeEventListener('click', cur.onTap);
  document.removeEventListener('keydown', cur.onKey);
  cur = null;
}

/** Categoría que se ve ahora (para los parámetros de la ruta). */
export const currentCategory = () => state.cat;
