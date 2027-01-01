// Pantalla Tienda: ofertas del día, cofres, cartas, cosméticos, cambio de gemas y evento. Sin dinero real.
import { h, clear, imgWithFallback } from '../dom.js';
import { RARITY_LABEL, RARITY_COLOR, fmt } from '../../core/util.js';
import { formatDuration, timeLeftText } from '../../core/time.js';
import { cosmeticVisual, cosmeticPreview, sfx, cosRarityLabel } from './cosmeticArt.js';
import { TYPE_LABEL } from '../../progression/cosmetics.js';
import { revealCosmetics, revealItemsFromSummary } from './cosmeticReveal.js';
import { gemText, gemIco, GEM_HTML } from '../gemIcon.js';

// «Marco épico», «Torres legendarias», «Celebración mítica»: sustantivo + adjetivo de rareza concordado.
const COSMETIC_NOUN = { avatar: ['Avatar', 'm'], profileFrame: ['Marco de perfil', 'm'], profileBackground: ['Fondo de perfil', 'm'], towerSkin: ['Torres', 'fp'],
  battlefield: ['Campo de batalla', 'm'], cardFrame: ['Marco de carta', 'm'], emote: ['Emote', 'm'], victoryEffect: ['Efecto de victoria', 'm'],
  celebration: ['Celebración', 'f'], title: ['Título', 'm'], tdScoreEffect: ['Efecto de touchdown', 'm'], tdStadiumSkin: ['Decoración de estadio', 'f'] };
const RARITY_ADJ = { common: ['común', 'común', 'comunes', 'comunes'], special: ['especial', 'especial', 'especiales', 'especiales'],
  epic: ['épico', 'épica', 'épicos', 'épicas'], legendary: ['legendario', 'legendaria', 'legendarios', 'legendarias'], mythic: ['mítico', 'mítica', 'míticos', 'míticas'] };
export function cosmeticPhrase(def) {
  const [noun, g] = COSMETIC_NOUN[def.type] || [TYPE_LABEL[def.type] || 'Objeto', 'm'];
  const forms = RARITY_ADJ[def.rarity];
  if (!forms) return noun;
  const i = { m: 0, f: 1, mp: 2, fp: 3 }[g] ?? 0;
  return `${noun} ${forms[i]}`;
}

// ---------------------------------------------------------------- Ayudas compartidas (también las usan chests/chestOpen)

export const CURRENCY = {
  gold: { icon: 'assets/icons/gold.webp', emoji: '💰', label: 'oro', color: '#ffcc33' },
  gems: { icon: 'assets/icons/gems.webp', emoji: '💎', label: 'gemas', color: '#3ee07a' },
};

/** Icono de moneda con respaldo emoji. */
export function currencyIcon(kind, className = '') {
  const c = CURRENCY[kind] || CURRENCY.gold;
  return imgWithFallback(c.icon, { emoji: c.emoji, color: 'transparent', className: `eco-cur eco-cur-${kind} ${className}`, alt: c.label });
}

/** Etiqueta de precio (icono + cantidad) o "¡GRATIS!". */
export function priceEl(price = {}) {
  const parts = [];
  if (price.gold) parts.push(h('span.eco-price-part', {}, currencyIcon('gold'), h('b', {}, fmt(price.gold))));
  if (price.gems) parts.push(h('span.eco-price-part', {}, currencyIcon('gems'), h('b', {}, fmt(price.gems))));
  if (!parts.length) return h('span.eco-price-free', {}, '¡GRATIS!');
  return h('span.eco-price', {}, parts);
}

/** Animación: un elemento "vuela" desde `fromEl` hasta la barra superior (oro/gemas) o el botón de cofres. */
export function flyFrom(fromEl, { target = 'gold', content = null, count = 1 } = {}) {
  if (!fromEl || typeof document === 'undefined') return;
  const r = fromEl.getBoundingClientRect();
  const sel = { gold: '.tb-gold', gems: '.tb-gems', chest: '[data-tab="chests"]', cards: '[data-tab="cards"]', xp: '.tb-player' }[target];
  const t = (sel && document.querySelector(sel)) || null;
  const tr = t ? t.getBoundingClientRect() : { left: window.innerWidth - 80, top: 10, width: 40, height: 40 };
  for (let i = 0; i < count; i++) {
    const node = typeof content === 'function' ? content() : content ? content.cloneNode(true) : fromEl.cloneNode(true);
    const fly = h('div.eco-fly', { style: { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px`,
      '--dx': `${tr.left + tr.width / 2 - (r.left + r.width / 2)}px`, '--dy': `${tr.top + tr.height / 2 - (r.top + r.height / 2)}px`,
      animationDelay: `${i * 70}ms` } }, node);
    document.body.appendChild(fly);
    setTimeout(() => { fly.remove(); t?.classList.add('eco-bump'); setTimeout(() => t?.classList.remove('eco-bump'), 400); }, 900 + i * 70);
  }
}

/** Ráfaga de destellos alrededor de un elemento. */
export function sparkle(host, { count = 14, colors = ['#ffcc33', '#fff', '#3ee07a'], symbols = ['✦', '★', '✨'] } = {}) {
  if (!host) return;
  const layer = h('div.eco-sparkle');
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count; const d = 50 + Math.random() * 70;
    layer.appendChild(h('span', { style: { color: colors[i % colors.length], '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d}px`, animationDelay: `${Math.random() * 100}ms` } }, symbols[i % symbols.length]));
  }
  host.appendChild(layer);
  setTimeout(() => layer.remove(), 1100);
}

// ---------------------------------------------------------------- Visual de una oferta

/** Arte, nombre y subtítulo para una oferta (para tiles y modal). */
export function offerVisual(ctx, o) {
  const c = ctx.content;
  const it = o.item || {};
  const rc = RARITY_COLOR[o.rarity] || RARITY_COLOR.common;
  switch (o.kind) {
    case 'cardShards': {
      const card = it.cardId ? c.cardsById?.[it.cardId] : null;
      if (card) {
        const owned = ctx.cards?.isOwned?.(card.id);
        return { art: imgWithFallback(card.art, { emoji: card.emoji || '🃏', color: card.color || rc, className: 'shop-art-card', alt: card.name }),
          amount: `×${it.amount}`, title: o.title || card.name, sub: owned ? `${RARITY_LABEL[card.rarity]} · fragmentos` : `¡Carta nueva! ${RARITY_LABEL[card.rarity]}`,
          desc: owned ? `${it.amount} fragmentos de ${card.name} para mejorarla.` : `¡Consigues la carta ${card.name} y ${it.amount} fragmentos!`, isNewCard: !owned, flyTo: 'cards' };
      }
      return { art: h('div.shop-art-mystery', { style: { '--rc': rc } }, h('span', {}, '🃏'), h('b', {}, '?')), amount: `×${it.amount}`,
        title: o.title || 'Fragmentos', sub: `Carta ${RARITY_LABEL[it.rarity] || ''} sorpresa`, desc: `${it.amount} fragmentos de una carta ${(RARITY_LABEL[it.rarity] || '').toLowerCase()} al azar.`, flyTo: 'cards' };
    }
    case 'chest': {
      const ch = c.rewards?.chestsById?.[it.chestId];
      return { art: imgWithFallback(ch?.image, { emoji: '🎁', color: ch?.color || rc, className: 'shop-art-chest', alt: ch?.name || 'Cofre' }),
        amount: null, title: o.title || ch?.name || 'Cofre', sub: ch?.mathLock ? '🔒 Con reto mágico' : `${Array.isArray(ch?.cards?.count) ? `${ch.cards.count[0]}–${ch.cards.count[1]}` : 'Varias'} cartas`, desc: ch?.description || 'Un cofre lleno de sorpresas.', flyTo: 'chest' };
    }
    case 'cosmetic': {
      const def = c.cosmeticsById?.[it.cosmeticId];
      return { art: cosmeticVisual(def, { size: 'l', ctx }), amount: null, title: o.title || def?.name || 'Cosmético', sub: def ? TYPE_LABEL[def.type] : '',
        desc: def ? (def.description || `${cosmeticPhrase(def)} para personalizar tu reino.`) : '', flyTo: null, def };
    }
    case 'gold':
      return { art: h('div.shop-art-coins', {}, currencyIcon('gold', 'big'), (it.gold || 0) >= 1000 ? currencyIcon('gold', 'big b2') : null, (it.gold || 0) >= 2000 ? currencyIcon('gold', 'big b3') : null),
        amount: `+${fmt(it.gold || 0)}`, title: o.title || 'Oro', sub: 'Oro', desc: `Cambia gemas por ${fmt(it.gold || 0)} monedas de oro.`, flyTo: 'gold' };
    case 'gems':
      return { art: h('div.shop-art-coins', {}, currencyIcon('gems', 'big')), amount: `+${fmt(it.gems || 0)}`, title: o.title || 'Gemas', sub: 'Gemas', desc: '', flyTo: 'gems' };
    case 'reward': default: {
      if (o.bundle && it.cosmetics?.length) {
        const defs = it.cosmetics.map((id) => c.cosmeticsById?.[id]).filter(Boolean);
        return { art: h('div.shop-bundle-art', {}, defs.slice(0, 3).map((d, i) => h(`div.shop-bundle-it.i${i}`, {}, cosmeticVisual(d, { size: 's', ctx })))),
          amount: o.discountPct ? `−${o.discountPct} %` : null, title: o.title || 'Lote', sub: `${defs.length} objetos a juego`,
          desc: `Contiene: ${defs.map((d) => d.name).join(', ')}.`, flyTo: null, defs };
      }
      const bits = [];
      if (it.gold) bits.push(`${fmt(it.gold)} de oro`);
      if (it.gems) bits.push(`${it.gems} ${it.gems === 1 ? 'gema' : 'gemas'}`);
      if (it.chest) bits.push(c.rewards?.chestsById?.[it.chest]?.name || 'un cofre');
      return { art: h('div.shop-art-gift', {}, h('span', {}, o.icon || '🎁')), amount: null, title: o.title || 'Regalo', sub: o.free ? '¡Gratis cada día!' : 'Lote', desc: bits.length ? `Contiene: ${bits.join(', ')}.` : 'Un regalo sorpresa.', flyTo: it.gems && !it.gold ? 'gems' : 'gold' };
    }
  }
}

// ---------------------------------------------------------------- Pantalla

const SECTION_META = {
  daily: { title: 'Ofertas del día', icon: '🌞' },
  event: { title: 'Evento', icon: '🎉' },
  chests: { title: 'Cofres', icon: '🎁' },
  cards: { title: 'Cartas', icon: '🃏' },
  cosmetics: { title: 'Cosméticos', icon: '🎨' },
  gems: { title: 'Gemas → Oro', icon: '💎' },
  touchdown: { title: 'Rincón Touchdown', icon: '🏈' },
};
const SECTION_ORDER = ['daily', 'event', 'chests', 'cards', 'cosmetics', 'touchdown', 'gems'];

let rootEl = null;
let timer = null;
let offs = [];
let lastKey = null;

function tile(ctx, o) {
  const v = offerVisual(ctx, o);
  const afford = ctx.wallet.canAfford(o.price);
  // Límite infantil de compras de cosméticos al día: los huecos se ven «Vuelve mañana» (no un botón de precio que luego falla).
  const capped = !o.soldOut && isCosmeticOffer(o) && cosmeticCapReached(ctx);
  const btnLabel = o.owned ? (o.purchased > 0 ? '✔ ¡Comprado!' : '¡Ya lo tienes!') : o.soldOut ? (o.free ? '✔ ¡Vuelve mañana!' : 'Agotado') : capped ? '⏳ Vuelve mañana' : null;
  const el = h(`button.shop-tile.r-${o.rarity || 'common'}.k-${o.kind}`, {
    class: [o.soldOut ? 'is-soldout' : '', capped ? 'is-soldout is-capped' : '', o.free && !o.soldOut ? 'is-free' : '', !afford && !o.soldOut && !capped ? 'is-poor' : '', v.isNewCard ? 'is-newcard' : ''].join(' '),
    style: { '--rc': RARITY_COLOR[o.rarity] || RARITY_COLOR.common }, dataset: { offer: o.id },
    'aria-label': `${v.title}${o.soldOut ? ', agotado' : ''}`,
    onclick: (e) => onTile(ctx, o, e.currentTarget),
  },
  h('div.shop-tile-glow'),
  o.free && !o.soldOut ? h('div.shop-tile-rays') : null,
  o.section === 'cosmetics' && o.slotTitle ? h(`div.shop-slot-badge.s-${o.slot || 'x'}`, {}, `${o.badge || (o.slot === 'emote' ? '💬' : '✨')} ${o.slotTitle}`) : null,
  o.bundle && o.fullPrice?.gems ? h('div.shop-tile-was', {}, gemText(`Antes ${fmt(o.fullPrice.gems)} 💎`)) : null,
  h('div.shop-tile-art', {}, v.art, v.amount ? h('div.shop-tile-amount', {}, v.amount) : null),
  h('div.shop-tile-title', {}, v.title),
  h('div.shop-tile-sub', {}, o.free && o.soldOut && !o.owned ? '¡Ya lo has recogido hoy!' : v.sub),
  !o.soldOut && (o.stock || 1) > 1 ? h('div.shop-tile-stock', {}, `Quedan ${o.remaining}`) : null,
  v.isNewCard && !o.soldOut ? h('div.shop-tile-new', {}, '¡NUEVA!') : null,
  h('div.shop-tile-price', {}, btnLabel ? h('span.shop-soldout', {}, btnLabel) : priceEl(o.price)));
  return el;
}

const isCosmeticOffer = (o) => (o?.section === 'cosmetics' || o?.section === 'touchdown') && (o.kind === 'cosmetic' || o.bundle);
function cosmeticCapReached(ctx) {
  const lim = ctx.shop.limits?.() || {};
  return (ctx.shop.cosmeticPurchasesToday?.() || 0) >= (lim.maxPurchasesPerDay ?? 3);
}

const SHOP_REASON = { funds: '¡Te faltan gemas! Gánalas en misiones, logros, cofres y el regalo diario.', soldOut: '¡Agotado!', owned: '¡Ya lo tienes!',
  chestsFull: '¡Tu cofrera está llena! Abre algún cofre primero.', unknown: 'Esta oferta ya no está disponible.',
  dailyLimit: '¡Ya has comprado 3 cosméticos hoy! Vuelve mañana: así las gemas te duran más.' };

/** Compra de cosméticos por gemas: comprobación, confirmación (doble si es caro) y revelación con «Equipar». */
async function onCosmeticTile(ctx, o, tileEl) {
  sfx(ctx, 'click');
  const pre = ctx.shop.check ? ctx.shop.check(o.id) : { ok: true };
  if (!pre.ok && pre.reason !== 'funds') { sfx(ctx, 'error'); ctx.ui.toast.show(SHOP_REASON[pre.reason] || 'No se pudo comprar.', { icon: '⚠️', type: 'warn' }); render(ctx); return; }
  const v = offerVisual(ctx, o);
  const gems = o.price?.gems || 0;
  const have = ctx.store.get().wallet?.gems || 0;
  const afford = ctx.wallet.canAfford(o.price);
  const left = pre.purchasesLeftToday;
  const preview = v.def ? cosmeticPreview(ctx, v.def, { label: false }) : null;
  const body = h('div.shop-confirm.shop-cos-confirm', { style: { '--rc': RARITY_COLOR[o.rarity] || RARITY_COLOR.common } },
    h('div.shop-confirm-art', {}, h('div.shop-confirm-rays'), preview ? preview.el : v.art),
    // Efectos animados: «▶ Ver» lo repite (como en la colección).
    preview && ['victoryEffect', 'celebration', 'emote', 'tdScoreEffect', 'tdStadiumSkin'].includes(v.def?.type)
      ? h('button.btn.btn-small.btn-blue.shop-replay', { type: 'button', onclick: () => { sfx(ctx, 'click'); preview.play(); } }, '▶ Ver') : null,
    h('div.shop-confirm-rarity', {}, `${v.def ? TYPE_LABEL[v.def.type] + ' · ' : ''}${v.def ? cosRarityLabel(o.rarity, v.def.type) : RARITY_LABEL[o.rarity] || ''}`),
    // Precio y gemas restantes arriba: en pantallas bajas se ven sin tener que desplazar la ventana.
    h('div.shop-confirm-price', {}, h('span', {}, 'Precio:'), priceEl(o.price), o.bundle && o.fullPrice?.gems ? h('s.dim', {}, `${fmt(o.fullPrice.gems)}`) : null),
    afford ? h('p.dim.shop-confirm-left', {}, gemText(`Tienes ${fmt(have)} 💎 → te quedarán ${fmt(have - gems)} 💎.${left != null ? ` Puedes comprar ${left} cosmético${left === 1 ? '' : 's'} más hoy.` : ''}`))
      : h('p.shop-confirm-missing', {}, gemText(`¡Te faltan ${fmt(gems - have)} 💎! Las gemas se ganan jugando: misiones, logros, cofres y el regalo diario.`)),
    h('p.shop-confirm-desc', {}, v.desc),
    o.bundle && v.defs ? h('div.shop-bundle-list', {}, v.defs.map((d) => h('div.shop-bundle-row', {}, cosmeticVisual(d, { size: 's', ctx }), h('span', {}, d.name), ctx.cosmetics.isOwned(d.id) ? h('small', {}, '✔ ya lo tienes') : null))) : null,
    h('p.shop-cos-note', {}, gemText('💎 Las gemas son del juego: ¡nunca se paga con dinero de verdad!')));
  if (!afford) {
    sfx(ctx, 'error');
    ctx.ui.modal.open({ title: v.title, content: body, className: 'shop-modal', actions: [{ label: 'Cerrar' }, { label: '📜 Ver misiones', primary: true, onClick: () => ctx.router.go('missions') }] });
    return;
  }
  const ok1 = await new Promise((resolve) => ctx.ui.modal.open({ title: v.title, content: body, className: 'shop-modal', onClose: (val) => resolve(val === true),
    actions: [{ label: 'Cancelar', value: false }, { label: gemText(`¡Comprar por ${fmt(gems)} 💎!`), primary: true, className: 'btn-green', value: true }] }));
  if (!ok1) return;
  if (o.confirm?.double || pre.doubleConfirm) {
    const ok2 = await ctx.ui.modal.confirm('¿Seguro que lo quieres?', `Cuesta <b>${fmt(gems)} gemas</b>, ¡es mucho! Te quedarán ${fmt(have - gems)} ${GEM_HTML}.`, { okLabel: 'Sí, ¡lo quiero!', cancelLabel: 'Mejor no' });
    if (!ok2) return;
  }
  const r = ctx.shop.buy(o.id);
  if (!r.ok) { sfx(ctx, 'error'); ctx.ui.toast.show(SHOP_REASON[r.reason] || 'No se pudo comprar.', { icon: '⚠️', type: 'warn' }); render(ctx); return; }
  const artEl = tileEl?.querySelector('.shop-tile-art') || tileEl;
  if (artEl) sparkle(artEl.closest('.shop-tile') || artEl, { colors: [RARITY_COLOR[o.rarity] || '#ffcc33', '#fff', '#3ee07a'] });
  sfx(ctx, 'unlock');
  const items = revealItemsFromSummary(r.summary || {}, ctx.content);
  await revealCosmetics(ctx, items.length ? items : [{ id: o.item?.cosmeticId, rarity: o.rarity }], { title: '🏪 ¡Comprado!', source: 'shop' });
  render(ctx);
}

function onTile(ctx, o, tileEl) {
  if (isCosmeticOffer(o) && !o.soldOut && cosmeticCapReached(ctx)) { sfx(ctx, 'click'); ctx.ui.toast.show(SHOP_REASON.dailyLimit, { icon: '⏳', type: 'info' }); return; }
  if (isCosmeticOffer(o) && !o.soldOut) { onCosmeticTile(ctx, o, tileEl); return; }
  sfx(ctx, 'click');
  if (o.soldOut) { ctx.ui.toast.show(o.owned ? (o.purchased > 0 ? '¡Ya lo compraste hoy! Está en tu colección.' : '¡Ya tienes este objeto!') : '¡Agotado! Vuelve mañana para ver nuevas ofertas.', { icon: '⏳', type: 'info' }); return; }
  if (o.free) { doBuy(ctx, o, tileEl); return; }
  const v = offerVisual(ctx, o);
  const afford = ctx.wallet.canAfford(o.price);
  const missing = ctx.wallet.missing ? ctx.wallet.missing(o.price) : { gold: 0, gems: 0 };
  const body = h('div.shop-confirm', { style: { '--rc': RARITY_COLOR[o.rarity] || RARITY_COLOR.common } },
    h('div.shop-confirm-art', {}, h('div.shop-confirm-rays'), offerVisual(ctx, o).art, v.amount ? h('div.shop-tile-amount', {}, v.amount) : null),
    h('div.shop-confirm-rarity', {}, RARITY_LABEL[o.rarity] || ''),
    h('p.shop-confirm-desc', {}, v.desc),
    h('div.shop-confirm-price', {}, h('span', {}, 'Precio:'), priceEl(o.price)),
    afford ? null : h('p.shop-confirm-missing', {}, '¡Te falta ', missing.gold ? h('span', {}, currencyIcon('gold'), fmt(missing.gold)) : null,
      missing.gold && missing.gems ? ' y ' : '', missing.gems ? h('span', {}, currencyIcon('gems'), fmt(missing.gems)) : null, '!'));
  const actions = afford
    ? [{ label: 'Cancelar' }, { label: '¡Comprar!', primary: true, className: 'btn-green', onClick: () => { doBuy(ctx, o, tileEl); } }]
    : [{ label: 'Cerrar' }, missing.gold && !missing.gems && canExchange(ctx)
      ? { label: gemText('💎 → 💰 Cambiar gemas'), primary: true, onClick: () => { scrollToSection('gems'); } }
      : { label: '⚔️ ¡A ganar más!', primary: true, onClick: () => { ctx.router.go('play'); } }];
  if (!afford) sfx(ctx, 'error');
  ctx.ui.modal.open({ title: v.title, content: body, actions, className: 'shop-modal' });
}

/** ¿Hay algún cambio de gemas por oro disponible que el jugador pueda pagar? */
function canExchange(ctx) {
  return ctx.shop.getOffers().some((x) => x.section === 'gems' && x.kind === 'gold' && !x.soldOut && ctx.wallet.canAfford(x.price));
}

// Alias de foco: el «+» del oro de la barra superior lleva al cambio de gemas; el de gemas, al regalo diario.
const FOCUS_ALIAS = { gold: 'gems', gems: 'daily', gift: 'daily' };

function scrollToSection(id) {
  const el = rootEl?.querySelector(`[data-section="${FOCUS_ALIAS[id] || id}"]`) || rootEl?.querySelector(`[data-section="${id}"]`);
  if (!el) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el.classList.remove('is-pulse'); void el.offsetWidth; el.classList.add('is-pulse');
  return true;
}

function doBuy(ctx, o, tileEl) {
  const r = ctx.shop.buy(o.id);
  if (!r.ok) {
    sfx(ctx, 'error');
    const msg = { funds: 'No tienes suficiente para comprarlo.', soldOut: '¡Agotado!', owned: '¡Ya lo tienes!', chestsFull: '¡Tu cofrera está llena! Abre algún cofre primero.', unknown: 'Esta oferta ya no está disponible.' }[r.reason] || 'No se pudo comprar.';
    ctx.ui.toast.show(msg, { icon: r.reason === 'chestsFull' ? '🎁' : '⚠️', type: 'warn' });
    if (r.reason === 'chestsFull') ctx.ui.modal.open({ title: '¡Cofrera llena!', content: `Solo caben ${ctx.chests.max || 4} cofres. Abre uno (su hueco queda libre) y vuelve a por este.`, actions: [{ label: 'Vale' }, { label: '🎁 Ver mis cofres', primary: true, onClick: () => ctx.router.go('chests') }] });
    render(ctx);
    return;
  }
  const v = offerVisual(ctx, o);
  const artEl = tileEl?.querySelector('.shop-tile-art') || tileEl;
  const s = r.summary || {};
  sfx(ctx, o.kind === 'chest' ? 'whoosh' : 'coin');
  if (o.kind === 'gold' || (o.kind === 'reward' && s.gold)) flyFrom(artEl, { target: 'gold', content: () => currencyIcon('gold', 'fly'), count: 6 });
  if (s.gems && !s.gold) flyFrom(artEl, { target: 'gems', content: () => currencyIcon('gems', 'fly'), count: 4 });
  if (o.kind === 'chest' || o.kind === 'cardShards') flyFrom(artEl, { target: v.flyTo === 'chest' ? 'chest' : 'cards' });
  if (artEl) sparkle(artEl.closest('.shop-tile') || artEl, { colors: [RARITY_COLOR[o.rarity] || '#ffcc33', '#fff', '#ffcc33'] });
  const newCard = (s.cards || []).find((c) => c.newCard);
  if (newCard) { sfx(ctx, 'unlock'); ctx.ui.toast.show(`¡Carta nueva: ${ctx.content.cardsById?.[newCard.id]?.name || ''}!`, { icon: '🃏', type: 'reward' }); }
  else if (o.kind === 'cardShards') ctx.ui.toast.show(`+${(s.cards || [])[0]?.shards || o.item.amount} fragmentos de ${ctx.content.cardsById?.[(s.cards || [])[0]?.id]?.name || 'carta'}`, { icon: '🧩', type: 'reward' });
  else if (o.kind === 'cosmetic') {
    sfx(ctx, 'unlock');
    const def = ctx.content.cosmeticsById?.[o.item.cosmeticId];
    ctx.ui.modal.open({ title: '¡Nuevo cosmético!', content: h('div.shop-confirm', {}, h('div.shop-confirm-art', {}, h('div.shop-confirm-rays'), cosmeticVisual(def, { size: 'l', ctx })), h('p.shop-confirm-desc', {}, def?.name || '')),
      actions: [{ label: 'Seguir comprando' }, { label: '🎨 ¡Equipar!', primary: true, onClick: () => { ctx.cosmetics.equip(def.id); ctx.router.go('customize', { tab: def.type, open: def.id }); } }] });
  } else if (o.kind === 'chest') {
    const uid = (ctx.chests.list() || []).filter((c) => c.chestId === o.item.chestId).pop()?.uid;
    ctx.ui.modal.open({ title: '¡Cofre conseguido!', content: h('div.shop-confirm', {}, h('div.shop-confirm-art', {}, h('div.shop-confirm-rays'), v.art), h('p.shop-confirm-desc', {}, `${v.title} está ya en tu cofrera.`)),
      actions: [{ label: 'Seguir comprando' }, { label: '🎁 ¡Abrir ahora!', primary: true, onClick: () => ctx.router.go(uid ? 'chestOpen' : 'chests', uid ? { uid } : {}) }] });
  } else ctx.ui.toast.show(o.free ? '¡Regalo recogido! Vuelve mañana a por otro.' : '¡Comprado!', { icon: o.free ? '🎁' : '✅', type: 'reward' });
  setTimeout(() => render(ctx), 380);
}

function sectionEl(ctx, id, offersIn) {
  let offers = offersIn;
  const meta = SECTION_META[id] || { title: id, icon: '🛒' };
  const cfgSec = (ctx.content.shop?.sections || []).find((s) => s.id === id);
  let title = cfgSec?.title || meta.title; let icon = cfgSec?.icon || meta.icon;
  let extra = null;
  if (id === 'daily') extra = h('div.shop-countdown', {}, h('span', {}, '⏳'), h('span.js-rotation', {}, formatDuration(ctx.shop.nextRotationMs())));
  if (id === 'event') {
    const ev = (ctx.content.activeEvents || []).find((e) => e.id === offers[0]?.eventId);
    if (ev) {
      title = ev.name; icon = ev.emoji || icon;
      const end = ev.end ? Date.parse(ev.end) - Date.now() : 0;
      if (end > 0) extra = h('div.shop-countdown.is-event', {}, h('span', {}, '⏳'), h('span', {}, timeLeftText(ev.end)));
    }
  }
  if (id === 'gems') extra = h('div.shop-sec-note', {}, 'Cambia gemas por oro');
  let note = null;
  if (id === 'touchdown') {
    // Siempre a la vista (no rota): lo que ya tienes desaparece; el cofre se repone cada día.
    note = h('div.shop-cos-head.shop-td-head', {},
      h('span', {}, gemText('🏈 Cosméticos y cofres de Touchdown Royale · Siempre a la venta · Solo con gemas del juego')),
      h('button.btn.btn-small.btn-ghost', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('touchdown'); } }, '🏈 Ir a Touchdown'));
    offers = offers.filter((o) => o.kind !== 'cosmetic' || !o.owned || o.purchased > 0);
  }
  if (id === 'cosmetics' && offers.some((o) => o.slot)) {
    title = 'Cosméticos por gemas'; icon = '🎨';
    const lim = ctx.shop.limits?.() || {};
    const bought = ctx.shop.cosmeticPurchasesToday?.() || 0;
    extra = h('div.shop-countdown', { title: 'Nuevos cosméticos en' }, h('span', {}, '⏳'), h('span.js-rotation', {}, formatDuration(ctx.shop.nextRotationMs())));
    note = h('div.shop-cos-head', {},
      h(`span.shop-cos-limit${bought >= (lim.maxPurchasesPerDay ?? 3) ? '.is-full' : ''}`, {}, bought >= (lim.maxPurchasesPerDay ?? 3)
        ? `🛍️ Compras de hoy: ${bought}/${lim.maxPurchasesPerDay ?? 3} · ¡Vuelve mañana!` : `🛍️ Compras de hoy: ${bought}/${lim.maxPurchasesPerDay ?? 3}`),
      h('span', {}, gemText('💎 Solo con gemas del juego · Cambian cada día · Lo que compras hoy se queda marcado')),
      h('button.btn.btn-small.btn-ghost', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('customize'); } }, '🎨 Mi colección'));
    // Lo comprado hoy se queda en su hueco marcado «¡Comprado!»; lo conseguido por otra vía no se ofrece (no sale en la rotación).
    offers = offers.filter((o) => !o.owned || o.purchased > 0);
    if (!offers.length) {
      offers = [];
      note.appendChild(h('div.shop-cos-empty', {}, h('b', {}, '¡Ya tienes todo lo de hoy!'), ' Mañana habrá cosméticos nuevos.'));
    }
  }
  const ev = id === 'event' ? (ctx.content.activeEvents || []).find((e) => e.id === offers[0]?.eventId) : null;
  return h(`section.shop-section.sec-${id}`, { dataset: { section: id }, style: ev?.theme ? { '--ev1': ev.theme.primary || '#0288d1', '--ev2': ev.theme.secondary || ev.theme.primary || '#e1f5fe' } : {} },
    h('div.shop-sec-head', {}, h('span.shop-sec-icon', {}, icon === '💎' ? gemIco() : icon), h('h2.shop-sec-title', {}, title), extra),
    ev?.description ? h('p.shop-sec-desc', {}, ev.description) : null,
    note,
    offers.length ? h('div.shop-grid', {}, offers.map((o) => tile(ctx, o))) : null);
}

function render(ctx) {
  const root = rootEl; if (!root) return;
  const scroll = root.scrollTop;
  clear(root);
  const offers = ctx.shop.getOffers();
  lastKey = ctx.shop.rotationKey?.();
  const bySec = {};
  for (const o of offers) (bySec[o.section] ||= []).push(o);
  const order = [...SECTION_ORDER, ...Object.keys(bySec).filter((k) => !SECTION_ORDER.includes(k))];
  root.appendChild(h('div.eco-page.shop-page', {},
    h('div.eco-head', {},
      h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🏪'), 'Tienda'),
      h('button.btn.btn-small.btn-blue.shop-head-btn', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('chests'); } }, '🎁 Mis cofres')),
    h('div.shop-banner', {}, h('span.shop-banner-merchant', {}, '🧙‍♂️'),
      h('div.shop-banner-text', {}, h('b', {}, '¡Bienvenido a la tienda del reino!'), h('span', {}, 'Aquí todo se paga con oro y gemas que ganas jugando. ¡Nada de dinero de verdad!'))),
    order.filter((id) => bySec[id]?.length).map((id) => sectionEl(ctx, id, bySec[id]))));
  root.scrollTop = scroll;
}

export default {
  id: 'shop', title: 'Tienda', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    rootEl = root;
    render(ctx);
    if (params.focus) {
      // Doble rAF: la pantalla entra con una transición; así el desplazamiento se hace con el diseño ya calculado.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!rootEl) return;
        const found = scrollToSection(params.focus);
        if (params.focus === 'gems') ctx.ui.toast.show('Las gemas se ganan en misiones, logros, cofres y el regalo diario. ¡Sigue jugando!', { icon: gemIco(), type: 'info' });
        else if (!found && params.focus === 'event') ctx.ui.toast.show('Ahora mismo no hay ningún evento en la tienda.', { icon: '🎉', type: 'info' });
      }));
    }
    timer = setInterval(() => {
      if (!rootEl) return;
      if (ctx.shop.rotationKey?.() !== lastKey) { render(ctx); return; }
      rootEl.querySelectorAll('.js-rotation').forEach((el) => { el.textContent = formatDuration(ctx.shop.nextRotationMs()); });
    }, 1000);
    offs = [ctx.bus.on('wallet:changed', () => { if (!rootEl) return; const all = ctx.shop.getOffers(); rootEl.querySelectorAll('.shop-tile').forEach((t) => { const o = all.find((x) => x.id === t.dataset.offer); if (o) t.classList.toggle('is-poor', !o.soldOut && !ctx.wallet.canAfford(o.price)); }); })];
  },
  unmount() { clearInterval(timer); timer = null; offs.forEach((f) => f?.()); offs = []; rootEl = null; },
};
