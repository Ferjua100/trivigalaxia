// Tienda (sin dinero real): rotación determinista con semilla = fecha (core/time.js).
// buildOffers() es pura y está exportada para pruebas.
import { createRng, hashString } from '../core/rng.js';
import { dayKey, weekKey, now as timeNow } from '../core/time.js';
import { isEventActive } from '../core/contentLoader.js';
import { isFree, normalizePrice } from './wallet.js';
import { isShopEligible, isExclusive, sourceOf } from '../progression/cosmetics.js';

export const DEFAULT_GIFT = { id: 'gift_daily', section: 'daily', kind: 'reward', item: { gold: 50, gems: 1 }, title: 'Regalo diario', price: {}, stock: 1, icon: '🎁' };
const DEFAULT_COSMETIC_PRICE = { common: { gold: 500 }, special: { gold: 1500 }, epic: { gems: 80 }, legendary: { gems: 150 }, mythic: { gems: 250 } };
/** Modelo de precios en gemas (shop.json → pools.cosmetics.gemPriceModel; README §4). */
export const DEFAULT_GEM_PRICE_MODEL = { baseByRarity: { common: 25, special: 50, epic: 90, legendary: 160, mythic: 280 },
  categoryMult: { towerSkin: 1.3, celebration: 1.2, cardFrame: 1.1, victoryEffect: 1.1, emote: 0.8, tdScoreEffect: 1.1, tdStadiumSkin: 1.3 }, rounding: 5, chestItemMarkup: 1.25 };
/** Límites para niños: máx. compras de cosméticos al día y confirmación doble por encima de N gemas. */
export const DEFAULT_COSMETIC_LIMITS = { maxPurchasesPerDay: 3, confirmDialog: true, doubleConfirmAbove: 150 };

/** Precio en gemas de un cosmético: round5(base[rareza] × mult[categoría]) (× markup si es de cofre). */
export function gemPriceFor(def, model = DEFAULT_GEM_PRICE_MODEL) {
  if (!def) return 0;
  const m = { ...DEFAULT_GEM_PRICE_MODEL, ...(model || {}) };
  const base = (m.baseByRarity || DEFAULT_GEM_PRICE_MODEL.baseByRarity)[def.rarity || 'common'] ?? 50;
  const mult = (m.categoryMult || {})[def.type] ?? 1;
  const markup = sourceOf(def) === 'chest' || sourceOf(def) === 'tdChest' ? (m.chestItemMarkup ?? 1.25) : 1;   // 3.0: también los de cofres Touchdown
  const r = m.rounding || 5;
  return Math.max(r, Math.round((base * mult * markup) / r) * r);
}
/** Precio de venta de un cosmético: su `price` (los antiguos pueden ser de oro), o el modelo de gemas. */
export function cosmeticPrice(def, model) {
  if (def?.price && !isFree(def.price)) return normalizePrice(def.price);
  if (sourceOf(def) === 'shop' && Number(def?.gemPrice) > 0) return { gold: 0, gems: Math.round(def.gemPrice) };
  return { gold: 0, gems: gemPriceFor(def, model) };
}

/**
 * Cosméticos de la rotación diaria (pura y determinista). README §4 / shop.json → pools.cosmetics.rotation.
 * input: { content, cfg (pools.cosmetics), key, seed, isOwned(id), purchased, recent: Set (ids de los 3 días anteriores) }
 * → [{ def, slot, slotTitle, badge, price }]
 */
export function pickCosmeticRotation({ content = {}, cfg = {}, key = 'x', seed = 0, isOwned = () => false, purchased = {}, recent = new Set() } = {}) {
  const slots = cfg.rotation?.slots || [{ id: 'standard', title: 'Personalización', count: 3, pool: 'shopOnly' }];
  const all = (content.cosmetics || []).filter(isShopEligible).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const shopOnly = all.filter((c) => sourceOf(c) === 'shop');
  // Lo comprado hoy se queda en su hueco (agotado); lo conseguido por otra vía no vuelve a ofrecerse.
  const available = (c) => !isOwned(c.id) || (purchased[`cos_${c.id}`] || 0) > 0;
  const used = new Set();
  const out = [];
  for (const slot of slots) {
    const base = (slot.pool === 'shopOnly' ? shopOnly : all).filter((c) => (!slot.rarities || slot.rarities.includes(c.rarity)) && (!slot.categories || slot.categories.includes(c.type)));
    const rng = createRng(`shopcos:${key}:${seed}:${slot.id}`);
    // El orden del día NO depende de lo que tenga el jugador (se baraja antes de filtrar): conseguir un cosmético
    // (en un cofre, en el Camino o comprándolo) no reordena los demás huecos de la tienda de hoy.
    const order = [...rng.shuffle(base.filter((c) => !recent.has(c.id))), ...rng.shuffle(base.filter((c) => recent.has(c.id)))];
    const fresh = order.filter((c) => available(c) && !used.has(c.id) && !recent.has(c.id));
    const cands = fresh.length >= (slot.count || 1) ? fresh : order.filter((c) => available(c) && !used.has(c.id));
    for (const c of cands.slice(0, slot.count || 1)) {
      used.add(c.id);
      out.push({ def: c, slot: slot.id, slotTitle: slot.title || 'Personalización', badge: slot.badge || null, price: cosmeticPrice(c, cfg.gemPriceModel) });
    }
  }
  return out;
}

/** Lote semanal (3 objetos de un tema sin conseguir, −25 %). → { id, items: [defs], price, title } | null */
export function pickWeeklyBundle({ content = {}, cfg = {}, week = 'w', seed = 0, isOwned = () => false, purchased = {} } = {}) {
  const wb = cfg.weeklyBundle;
  if (!wb?.themes?.length) return null;
  const byId = content.cosmeticsById || Object.fromEntries((content.cosmetics || []).map((c) => [c.id, c]));
  const themes = wb.themes.map((ids, i) => ({ i, items: ids.map((id) => byId[id]).filter(Boolean) }))
    .filter((t) => t.items.length >= 2 && t.items.every((d) => !isExclusive(d) && isShopEligible(d)));
  const idOf = (t) => `bundle_${week}_${t.i}`;
  const ok = themes.filter((t) => (purchased[idOf(t)] || 0) > 0 || t.items.every((d) => !isOwned(d.id)));
  if (!ok.length) return null;
  // Orden fijo de la semana (no depende de lo conseguido): el lote no cambia porque el jugador gane otro cosmético.
  const okSet = new Set(ok);
  const t = createRng(`shopbundle:${week}:${seed}`).shuffle(themes).find((x) => okSet.has(x));
  const full = t.items.reduce((s, d) => s + cosmeticPrice(d, cfg.gemPriceModel).gems + Math.ceil(cosmeticPrice(d, cfg.gemPriceModel).gold / 25), 0);
  const r = cfg.gemPriceModel?.rounding || 5;
  const gems = Math.max(r, Math.round((full * (1 - (wb.discountPct ?? 25) / 100)) / r) * r);
  return { id: idOf(t), items: t.items, price: { gems }, fullPrice: { gems: full }, title: wb.title || 'Lote del Festival', discountPct: wb.discountPct ?? 25 };
}

/** Clave de rotación: el día (rotationHours=24) o día + franja. */
export function rotationKeyFor(date, rotationHours = 24) {
  const h = Math.max(1, Math.min(24, rotationHours || 24));
  if (h >= 24) return dayKey(date);
  return `${dayKey(date)}#${Math.floor(date.getHours() / h)}`;
}

/** Milisegundos hasta la próxima rotación. */
export function msUntilRotation(date, rotationHours = 24) {
  const h = Math.max(1, Math.min(24, rotationHours || 24));
  const n = new Date(date);
  const nextSlotHour = h >= 24 ? 24 : (Math.floor(date.getHours() / h) + 1) * h;
  n.setHours(nextSlotHour, 0, 0, 0);
  return Math.max(0, n - date);
}

/**
 * Construye las ofertas de una rotación.
 * input: { shop, content, key, availableCards, isCosmeticOwned(id), purchased: {offerId: n}, activeEvents }
 * → [{ id, section, kind, item, title, price, stock, purchased, soldOut, owned, icon, rarity }]
 */
export function buildOffers({ shop = {}, content = {}, key = 'x', availableCards = [], isCosmeticOwned = () => false, purchased = {}, activeEvents = [],
  cosmeticSeed = 0, recentCosmetics = new Set(), weekId = 'w' } = {}) {
  // Un rng por sección: así desbloquear una arena no cambia los cosméticos o cofres del día.
  const rngFor = (sec) => createRng(`shop:${key}:${sec}`);
  const slots = { daily: 2, cards: 3, cosmetics: 3, chests: 2, ...(shop.slots || {}) };
  const pools = shop.pools || {};
  const offers = [];
  const push = (o) => {
    if (!o || offers.some((x) => x.id === o.id)) return;
    offers.push({ stock: 1, price: {}, ...o, price: normalizePrice(o.price) });
  };

  // Fijas (incluye el regalo gratis diario).
  const fixed = [...(shop.fixedOffers || [])];
  if (!fixed.some((o) => isFree(o.price) && o.kind === 'reward')) fixed.unshift(DEFAULT_GIFT);
  const gift = fixed.filter((o) => isFree(o.price));
  const rest = fixed.filter((o) => !isFree(o.price));
  gift.forEach((o) => push({ ...o, section: o.section || 'daily', free: true }));

  // Ofertas del día (pool).
  // Los lotes de fragmentos «sorpresa» de una rareza solo salen si hay cartas de esa rareza en las arenas desbloqueadas
  // (si no, se pagaría por una carta épica y llegaría otra rareza).
  const rarityAvailable = (r) => !availableCards.length || availableCards.some((c) => (c.rarity || 'common') === r);
  const dailyPool = (pools.daily || []).filter((o) => !(o.kind === 'cardShards' && !o.item?.cardId && o.item?.rarity && !rarityAvailable(o.item.rarity)));
  rngFor('daily').shuffle(dailyPool).slice(0, slots.daily).forEach((o) => push({ ...o, section: 'daily' }));

  // Cartas: aleatorias de las arenas desbloqueadas, ponderadas por rareza.
  const pc = pools.cards || {};
  const cardPool = [...availableCards].sort((a, b) => a.id.localeCompare(b.id));
  const rng = rngFor('cards');
  const used = new Set();
  for (let i = 0; i < slots.cards && used.size < cardPool.length; i++) {
    const weights = {};
    for (const [r, w] of Object.entries(pc.rarityWeights || { common: 1 })) if (cardPool.some((c) => c.rarity === r && !used.has(c.id))) weights[r] = w;
    const rarity = rng.weighted(weights);
    const candidates = cardPool.filter((c) => (rarity ? c.rarity === rarity : true) && !used.has(c.id));
    if (!candidates.length) break;
    const card = rng.pick(candidates); used.add(card.id);
    const r = card.rarity || 'common';
    push({ id: `card_${card.id}`, section: 'cards', kind: 'cardShards', item: { cardId: card.id, amount: pc.shardsByRarity?.[r] ?? 5 },
      title: card.name, price: pc.priceByRarity?.[r] || { gold: 300 }, stock: pc.stock ?? 1, rarity: r });
  }

  // Cofres rotativos.
  const fixedChestIds = new Set(rest.filter((o) => o.kind === 'chest').map((o) => o.item?.chestId));
  rngFor('chests').shuffle((pools.chests || []).filter((o) => !fixedChestIds.has(o.chestId))).slice(0, slots.chests).forEach((o) => {
    const def = content.rewards?.chestsById?.[o.chestId];
    if (!def && content.rewards?.chests?.length) return;
    push({ id: `chest_${o.chestId}`, section: 'chests', kind: 'chest', item: { chestId: o.chestId }, title: def?.name || 'Cofre', price: o.price, stock: o.stock ?? 1, rarity: def?.rarity });
  });
  rest.filter((o) => o.section === 'chests').forEach((o) => push(o));

  // Cosméticos de tienda: orden estable por rotación; se mantiene el comprado (agotado) en su hueco.
  const cosCfg = pools.cosmetics || {};
  if (cosCfg.rotation?.slots?.length) {
    // 1.1.0: huecos «Destacado», «Personalización» y «Emote del día» (por GEMAS), sin repetir en 3 días, nunca exclusivos ni ya conseguidos.
    const limits = { ...DEFAULT_COSMETIC_LIMITS, ...(cosCfg.limits || {}) };
    const picks = pickCosmeticRotation({ content, cfg: cosCfg, key, seed: cosmeticSeed, isOwned: isCosmeticOwned, purchased, recent: recentCosmetics });
    picks.forEach(({ def: c, slot, slotTitle, badge, price }) => push({ id: `cos_${c.id}`, section: 'cosmetics', kind: 'cosmetic', item: { cosmeticId: c.id }, title: c.name,
      price, stock: cosCfg.stock ?? 1, rarity: c.rarity, slot, slotTitle, badge, cosmeticType: c.type,
      confirm: { required: !!limits.confirmDialog, double: normalizePrice(price).gems > (limits.doubleConfirmAbove ?? 150) } }));
    // Si no queda nada que ofrecer en un hueco (lo tiene todo), una bolsa de oro por gemas: la sección nunca queda vacía.
    const missing = (cosCfg.rotation.slots || []).reduce((n, sl) => n + (sl.count || 1), 0) - picks.length;
    for (let i = 0; i < missing; i++) push({ id: `cosfb_${i}`, section: 'cosmetics', kind: 'gold', item: { gold: 500 + 250 * i }, title: '¡Lo tienes todo! Bolsa de oro', price: { gems: 20 + 10 * i }, stock: 1, icon: '💰' });
    const bundle = pickWeeklyBundle({ content, cfg: cosCfg, week: weekId, seed: cosmeticSeed, isOwned: isCosmeticOwned, purchased });
    if (bundle) push({ id: bundle.id, section: 'cosmetics', kind: 'reward', item: { cosmetics: bundle.items.map((d) => d.id) }, title: bundle.title, price: bundle.price,
      fullPrice: bundle.fullPrice, discountPct: bundle.discountPct, stock: 1, bundle: true, slot: 'bundle', slotTitle: bundle.title, badge: '🎁',
      rarity: bundle.items.reduce((r, d) => (['common', 'special', 'epic', 'legendary', 'mythic'].indexOf(d.rarity) > ['common', 'special', 'epic', 'legendary', 'mythic'].indexOf(r) ? d.rarity : r), 'common'),
      confirm: { required: !!limits.confirmDialog, double: bundle.price.gems > (limits.doubleConfirmAbove ?? 150) } });
  } else {
    const cosPrice = cosCfg.priceByRarity || DEFAULT_COSMETIC_PRICE;
    const shopCos = (content.cosmetics || []).filter((c) => c.unlock?.type === 'shop').sort((a, b) => a.id.localeCompare(b.id));
    const picked = rngFor('cosmetics').shuffle(shopCos).filter((c) => !isCosmeticOwned(c.id) || (purchased[`cos_${c.id}`] || 0) > 0).slice(0, slots.cosmetics);
    picked.forEach((c) => push({ id: `cos_${c.id}`, section: 'cosmetics', kind: 'cosmetic', item: { cosmeticId: c.id }, title: c.name,
      price: c.price || cosPrice[c.rarity] || { gold: 1000 }, stock: cosCfg.stock ?? 1, rarity: c.rarity }));
  }

  // 3.0 Rincón Touchdown: el Cofre del Estadio (su shopPrice, máx. 1 al día) y los cosméticos de Touchdown que se venden
  // en la tienda, siempre a la vista (sin depender de la rotación diaria). Lo que ya está en la rotación de hoy no se repite.
  for (const o of touchdownShopOffers({ content, cfg: cosCfg, isCosmeticOwned, purchased })) push(o);

  // Resto de fijas (gemas → oro, etc.).
  rest.filter((o) => o.section !== 'chests').forEach((o) => push(o));

  // Eventos activos.
  for (const ev of activeEvents || []) {
    for (const o of ev.shopOffers || []) push({ ...o, section: 'event', eventId: ev.id, eventName: ev.name });
  }

  // Nunca se venden cartas de arenas que el jugador aún no ha alcanzado (p. ej. ofertas de evento):
  // si la carta no está disponible se cambia por fragmentos de su misma rareza de las arenas ya desbloqueadas;
  // si tampoco hay cartas de esa rareza, la oferta no aparece.
  const availIds = new Set(availableCards.map((c) => c.id));
  const RARITY_NAME = { common: 'comunes', special: 'especiales', epic: 'épicos', legendary: 'legendarios', mythic: 'míticos' };
  const safeOffers = offers.flatMap((o) => {
    const cardId = o.kind === 'cardShards' ? o.item?.cardId : null;
    if (!cardId || !availableCards.length || availIds.has(cardId)) return [o];
    const r = content.cardsById?.[cardId]?.rarity || (content.cards || []).find((c) => c.id === cardId)?.rarity || 'common';
    if (!rarityAvailable(r)) return [];
    return [{ ...o, item: { rarity: r, amount: o.item.amount || 1 }, title: `Fragmentos ${RARITY_NAME[r] || ''} de tus arenas`.replace('  ', ' '), rarity: r, lockedCardSwap: cardId }];
  });

  // Estado de compra.
  return safeOffers.map((o) => {
    const n = purchased[o.id] || 0;
    const owned = !!((o.kind === 'cosmetic' && isCosmeticOwned(o.item?.cosmeticId)) || (o.bundle && (o.item?.cosmetics || []).every((id) => isCosmeticOwned(id))));
    const stock = o.stock ?? 1;
    return { ...o, purchased: n, soldOut: n >= stock || owned, owned, remaining: Math.max(0, stock - n),
      rarity: o.rarity || rarityOf(o, content) };
  });
}

/** ¿Es un cosmético de Touchdown? (los del catálogo de la 3.0 empiezan por «td_»). */
export const isTouchdownCosmetic = (def) => !!def && String(def.id || '').startsWith('td_');

/**
 * Ofertas fijas de la sección «touchdown» (pura): cofres de Touchdown con `shopPrice` (stock 1 al día) y cosméticos de
 * Touchdown de tienda (`unlock.type: 'shop'`) que aún no se tienen (o comprados hoy, para mostrarlos marcados).
 */
export function touchdownShopOffers({ content = {}, cfg = {}, isCosmeticOwned = () => false, purchased = {} } = {}) {
  const td = content.touchdown;
  if (!td) return [];
  const out = [];
  for (const ch of td.chests || []) {
    if (!ch?.shopPrice || isFree(ch.shopPrice)) continue;
    out.push({ id: `td_chest_${ch.id}`, section: 'touchdown', kind: 'chest', item: { chestId: ch.id }, title: ch.name || 'Cofre', price: ch.shopPrice,
      stock: Math.max(1, Number(ch.shopStock) || 1), rarity: ch.rarity || 'epic' });
  }
  const limits = { ...DEFAULT_COSMETIC_LIMITS, ...(cfg.limits || {}) };
  const list = (content.cosmetics || []).filter((c) => isTouchdownCosmetic(c) && sourceOf(c) === 'shop' && isShopEligible(c))
    .filter((c) => !isCosmeticOwned(c.id) || (purchased[`cos_${c.id}`] || 0) > 0)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const c of list) {
    const price = cosmeticPrice(c, cfg.gemPriceModel);
    out.push({ id: `cos_${c.id}`, section: 'touchdown', kind: 'cosmetic', item: { cosmeticId: c.id }, title: c.name, price, stock: cfg.stock ?? 1,
      rarity: c.rarity, cosmeticType: c.type, confirm: { required: !!limits.confirmDialog, double: normalizePrice(price).gems > (limits.doubleConfirmAbove ?? 150) } });
  }
  return out;
}

function rarityOf(o, content) {
  if (o.kind === 'chest') return content.rewards?.chestsById?.[o.item?.chestId]?.rarity || 'common';
  if (o.kind === 'cosmetic') return content.cosmeticsById?.[o.item?.cosmeticId]?.rarity || 'common';
  if (o.kind === 'cardShards') return o.item?.rarity || content.cardsById?.[o.item?.cardId]?.rarity || 'common';
  if (o.kind === 'gold') return (o.item?.gold || 0) >= 2000 ? 'epic' : (o.item?.gold || 0) >= 1000 ? 'special' : 'common';
  return 'common';
}

/** Convierte una oferta en una recompensa genérica (§6.8). */
export function offerReward(o) {
  const it = o.item || {};
  switch (o.kind) {
    case 'gold': return { gold: it.gold || 0 };
    case 'gems': return { gems: it.gems || 0 };
    case 'chest': return { chest: it.chestId };
    case 'cosmetic': return { cosmetic: it.cosmeticId };
    case 'cardShards': return it.cardId ? { cards: [{ id: it.cardId, shards: it.amount || 1 }] } : { shards: { rarity: it.rarity || 'common', amount: it.amount || 1 } };
    case 'reward': default: return { ...it };
  }
}

export function createShop(ctx) {
  const content = () => ctx.content || {};
  const cfg = () => content().shop || {};
  const current = () => timeNow();
  const key = () => rotationKeyFor(current(), cfg().rotationHours);

  function ensureRotation() {
    const k = key();
    const s = ctx.store.get().shop;
    if (!s || s.rotationKey !== k) ctx.store.update((sv) => { sv.shop = { rotationKey: k, purchased: {} }; }, { silent: true });
  }

  /** Semilla por jugador (README §4: «dayIndex + saveSeed»): cada partida ve su propia rotación. */
  function cosmeticSeed() { const s = ctx.store.get() || {}; return hashString(String(s.createdAt || s.profile?.name || 'mr')); }
  /** Ids de cosméticos ofrecidos los N días anteriores (sin repetir en noRepeatDays). Determinista: se recalcula en cadena. */
  let recentCache = { k: null, v: null };
  function recentCosmetics(date = current()) {
    const ck = `${rotationKeyFor(date, cfg().rotationHours)}|${cosmeticSeed()}`;
    if (recentCache.k === ck && recentCache.c === content()) return recentCache.v;
    const v = computeRecent(date);
    recentCache = { k: ck, v, c: content() };
    return v;
  }
  function computeRecent(date) {
    const c = content(); const cosCfg = cfg().pools?.cosmetics || {};
    const days = Math.max(0, Number(cosCfg.rotation?.noRepeatDays ?? 3));
    if (!days || !cosCfg.rotation?.slots?.length) return new Set();
    const isOwned = () => false;   // el historial no depende de lo conseguido (así comprar no reordena la tienda de hoy)
    const seed = cosmeticSeed();
    const window = [];
    for (let k = days * 2; k >= 1; k--) {
      const d = new Date(date); d.setDate(d.getDate() - k);
      const recent = new Set(window.slice(-days).flat());
      window.push(pickCosmeticRotation({ content: c, cfg: cosCfg, key: rotationKeyFor(d, cfg().rotationHours), seed, isOwned, recent }).map((p) => p.def.id));
    }
    return new Set(window.slice(-days).flat());
  }

  function getOffers() {
    ensureRotation();
    const events = (content().activeEvents || []).filter((e) => isEventActive(e, current()));
    return buildOffers({
      shop: cfg(), content: content(), key: key(),
      availableCards: ctx.cards?.unlockedAvailable?.() || content().cards || [],
      isCosmeticOwned: (id) => !!ctx.cosmetics?.isOwned?.(id),
      purchased: ctx.store.get().shop?.purchased || {}, activeEvents: events,
      cosmeticSeed: cosmeticSeed(), recentCosmetics: recentCosmetics(), weekId: weekKey(current()),
    });
  }

  const isCosmeticOffer = (o) => !!o && (o.section === 'cosmetics' || o.section === 'touchdown') && (o.kind === 'cosmetic' || o.bundle);
  function limits() { return { ...DEFAULT_COSMETIC_LIMITS, ...(cfg().pools?.cosmetics?.limits || {}) }; }
  /** Cosméticos comprados hoy (para el límite diario infantil). */
  function cosmeticPurchasesToday() {
    const p = ctx.store.get().shop?.purchased || {};
    return Object.entries(p).filter(([id]) => id.startsWith('cos_') || id.startsWith('bundle_')).reduce((s, [, n]) => s + (n || 0), 0);
  }

  /**
   * Comprobación previa (para el diálogo de confirmación de la UI). No cobra nada.
   * → { ok, reason?: 'unknown'|'soldOut'|'owned'|'chestsFull'|'funds'|'dailyLimit', offer, price, missing: {gold, gems},
   *     needsConfirm, doubleConfirm, purchasesLeftToday }
   */
  function check(offerId) {
    const offer = getOffers().find((o) => o.id === offerId);
    if (!offer) return { ok: false, reason: 'unknown' };
    const lim = limits();
    const cos = isCosmeticOffer(offer);
    const left = cos ? Math.max(0, (lim.maxPurchasesPerDay ?? 3) - cosmeticPurchasesToday()) : null;
    const base = { offer, price: offer.price, missing: ctx.wallet?.missing?.(offer.price) || { gold: 0, gems: 0 },
      needsConfirm: cos ? !!lim.confirmDialog : false, doubleConfirm: cos ? normalizePrice(offer.price).gems > (lim.doubleConfirmAbove ?? 150) : false, purchasesLeftToday: left };
    if (offer.owned) return { ...base, ok: false, reason: 'owned' };
    if (offer.soldOut) return { ...base, ok: false, reason: 'soldOut' };
    if (cos && left <= 0) return { ...base, ok: false, reason: 'dailyLimit' };
    const reward = offerReward(offer);
    if (reward.chest && ctx.chests?.isFull?.()) return { ...base, ok: false, reason: 'chestsFull' };
    if (!isFree(offer.price) && !ctx.wallet?.canAfford?.(offer.price)) return { ...base, ok: false, reason: 'funds' };
    return { ...base, ok: true };
  }

  /** Compra → { ok, reason?: 'unknown'|'soldOut'|'owned'|'chestsFull'|'funds'|'dailyLimit', summary?, offer } */
  function buy(offerId) {
    const pre = check(offerId);
    const offer = pre.offer;
    if (!pre.ok && pre.reason !== 'funds') return { ok: false, reason: pre.reason, ...(offer ? { offer } : {}) };
    const reward = offerReward(offer);
    if (!isFree(offer.price) && !ctx.wallet.spend(offer.price, `shop:${offer.id}`)) return { ok: false, reason: 'funds', offer };
    ctx.store.update((s) => { s.shop.purchased[offer.id] = (s.shop.purchased[offer.id] || 0) + 1; });
    // Lo que se compra es exactamente lo que se anuncia: sin multiplicadores de evento.
    const summary = ctx.rewards?.grant?.(reward, `shop:${offer.id}`, { modifiers: false }) || null;
    ctx.bus?.emit?.('shop:purchased', { offerId: offer.id, kind: offer.kind, price: offer.price, section: offer.section, cosmeticId: offer.item?.cosmeticId, cosmetics: offer.item?.cosmetics });
    return { ok: true, summary, offer };
  }

  function nextRotationMs() { return msUntilRotation(current(), cfg().rotationHours); }
  function hasFreeGift() { return getOffers().some((o) => o.free && !o.soldOut); }

  return { getOffers, buy, check, nextRotationMs, hasFreeGift, rotationKey: key, cosmeticPurchasesToday, limits,
    cosmeticOffers: () => getOffers().filter((o) => o.section === 'cosmetics') };
}
