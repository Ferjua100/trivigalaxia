// OFERTAS DIARIAS de la Tienda y compra de COSMÉTICOS (dueño: agente shop-collection).
//  - Cada día (fecha local AAAAMMDD = semilla) se eligen con un generador pseudoaleatorio determinista:
//    3 cosméticos rebajados (20-40 %) + 1 LEGENDARIO destacado (rebaja del 15 %). Se prefieren artículos
//    que el jugador aún no tiene. Se guardan en save.shop.offers = {seed, date, items:[{id, discount,
//    price, featured}]}; al cambiar el día se regeneran. Mismo día = mismas ofertas (aunque recargue).
//  - buyCosmetic(id): paga con monedas del juego (precio rebajado si está de oferta), concede el cosmético
//    (data/cosmetics.own) y lo cuenta en save.shop.purchases. NUNCA dinero real.
//  - Para pruebas: ShopOffers.setClock(() => new Date('2026-12-24')) cambia la fecha usada.
//
// API: ShopOffers.current() → items, featured(), discounted(), offerFor(id), priceFor(item) → {coins}|null,
//      msUntilRefresh(), buyCosmetic(id) → {ok, reason:'owned'|'exclusive'|'afford'|'unknown', price, missing},
//      seedFor(date), generate(seed)

//
// 4.0 (agente chests-shop; números en docs/ECONOMY.md):
//  - ROTACIÓN DIARIA «Escaparate de hoy»: 6 cosméticos distintos de las ofertas, un 10 % más baratos (misma semilla
//    del día → mismo escaparate aunque se recargue). save.shop.offers.rotation = [{id, discount, price}].
//  - OFERTA ESPECIAL DE LA SEMANA: un cosmético épico o legendario a MITAD de precio (semilla = nº de semana).
//    save.shop.special = {week, id, discount, price}.
//  - EXCLUSIVOS DE MUNDO (data/shop.js WORLD_EXCLUSIVES): la Tienda no los vende hasta completar su mundo.
//    worldLockOf(id) → mundo | null · isWorldLocked(id) · buyCosmetic → reason 'world' (+ world).
//  - MERCADO LEGENDARIO (LEGEND_MARKET): abierto con el endgame; se paga con FRAGMENTOS de colección (solo salen de
//    los cofres). marketOpen() · marketItems() → [{id, kind: 'cosmetic'|'chest', cosmetic?, chest?, name, price:
//    {fragments}, owned, rotating}] · marketPrice(id) · buyMarket(id) → {ok, reason: 'closed'|'afford'|'owned'|
//    'unknown', price, missing, cosmetic?, chest?} · marketRefreshText()
//  API añadida: rotation(), special(), bestOffer(id), worldLockOf, isWorldLocked, weekFor(date).

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { NEW_COSMETICS, getCosmetic, isOwned, own } from '../data/cosmetics.js';
import { WORLD_EXCLUSIVES, LEGEND_MARKET } from '../data/shop.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import Progression, { bumpCounter } from './Progression.js';

const WORLD_OF = {};
for (const [w, ids] of Object.entries(WORLD_EXCLUSIVES)) for (const id of ids) WORLD_OF[id] = Number(w);

const DAY_MS = 86400000;

let clock = () => new Date();

function dateKey(d) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** Generador determinista (mulberry32) */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, r) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function discounted(price, pct) {
  return { coins: Math.max(10, Math.round((price.coins * (100 - pct)) / 100 / 5) * 5) };
}

export const ShopOffers = {
  setClock(fn) {
    clock = typeof fn === 'function' ? fn : () => new Date();
  },

  now() {
    return clock();
  },

  seedFor(d = clock()) {
    return dateKey(d);
  },

  // ---- 4.0: exclusivos de mundo ------------------------------------------------
  /** Mundo que hay que completar para que la Tienda venda este cosmético (null = se vende siempre) */
  worldLockOf(id) {
    return WORLD_OF[id] || null;
  },

  isWorldLocked(id) {
    const w = WORLD_OF[id];
    return !!w && !isWorldComplete(w);
  },

  /** Nº de semana (lunes a domingo, hora local) de una fecha: semilla de la oferta especial y del mercado */
  weekFor(d = clock()) {
    const local = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    // 5 de enero de 1970 fue lunes
    return Math.floor((local.getTime() - new Date(1970, 0, 5).getTime()) / (7 * DAY_MS));
  },

  /** Escaparate del día: `n` cosméticos comprables que no están ya de oferta, un 10 % más baratos (no guarda) */
  generateRotation(seed, exclude = [], n = 6) {
    const r = rng((seed ^ 0x5bd1e995) * 40503);
    const pool = NEW_COSMETICS.filter((c) => c.price && c.price.coins && !exclude.includes(c.id) && !this.isWorldLocked(c.id));
    const fresh = shuffle(pool.filter((c) => !isOwned(c.id)), r);
    const rest = shuffle(pool.filter((c) => isOwned(c.id)), r);
    // variedad: como mucho 2 de la misma ranura
    const out = [];
    const perSlot = {};
    for (const c of [...fresh, ...rest]) {
      if (out.length >= n) break;
      if ((perSlot[c.slot] || 0) >= 2) continue;
      perSlot[c.slot] = (perSlot[c.slot] || 0) + 1;
      out.push({ id: c.id, discount: 10, price: discounted(c.price, 10), rotation: true });
    }
    return out;
  },

  /** Oferta especial de una semana: épico o legendario a mitad de precio (no guarda) */
  generateSpecial(week) {
    const r = rng((week + 77) * 2246822519);
    const pool = NEW_COSMETICS.filter((c) => c.price && c.price.coins && (c.rarity === 'epic' || c.rarity === 'legendary') && !this.isWorldLocked(c.id));
    const fresh = shuffle(pool.filter((c) => !isOwned(c.id)), r);
    const c = fresh[0] || shuffle(pool, r)[0];
    return c ? { week, id: c.id, discount: 50, price: discounted(c.price, 50), special: true } : null;
  },

  /** Genera las ofertas de una semilla (no guarda). Prefiere artículos no poseídos. */
  generate(seed) {
    const r = rng(seed * 2654435761);
    const buyable = NEW_COSMETICS.filter((c) => c.price && c.price.coins && !this.isWorldLocked(c.id));
    const pick = (pool, n) => {
      const fresh = shuffle(pool.filter((c) => !isOwned(c.id)), r);
      const rest = shuffle(pool.filter((c) => isOwned(c.id)), r);
      return [...fresh, ...rest].slice(0, n);
    };
    const legendary = pick(buyable.filter((c) => c.rarity === 'legendary'), 1);
    const others = pick(buyable.filter((c) => c.rarity !== 'legendary' && !legendary.includes(c)), 3);
    const items = [];
    for (const c of legendary) items.push({ id: c.id, discount: 15, price: discounted(c.price, 15), featured: true });
    for (const c of others) {
      const pct = [20, 25, 30, 35, 40][Math.floor(r() * 5)];
      items.push({ id: c.id, discount: pct, price: discounted(c.price, pct), featured: false });
    }
    return items;
  },

  /** Ofertas de hoy (las regenera y guarda si cambió el día) */
  current() {
    const seed = this.seedFor();
    const s = SaveManager.get();
    const cur = (s.shop && s.shop.offers) || {};
    const valid = cur.seed === seed && Array.isArray(cur.items) && cur.items.length && cur.items.every((it) => getCosmetic(it.id));
    if (valid) return cur.items;
    const items = this.generate(seed);
    const rotation = this.generateRotation(seed, items.map((i) => i.id));
    SaveManager.update((sv) => {
      sv.shop = sv.shop || {};
      sv.shop.offers = { seed, date: clock().toISOString().slice(0, 10), items, rotation };
      sv.shop.purchases = sv.shop.purchases || {};
    });
    EventBus.emit('shop:offers', { seed, items, rotation });
    return items;
  },

  /** 4.0: escaparate de hoy (rotación diaria; se guarda con las ofertas del día) */
  rotation() {
    const items = this.current();
    const s = SaveManager.get();
    const cur = (s.shop && s.shop.offers) || {};
    if (Array.isArray(cur.rotation) && cur.rotation.length && cur.rotation.every((it) => getCosmetic(it.id))) return cur.rotation;
    // guardado de 2.0/3.0 con las ofertas de hoy ya generadas: se completa
    const rotation = this.generateRotation(this.seedFor(), items.map((i) => i.id));
    SaveManager.update((sv) => {
      sv.shop.offers.rotation = rotation;
    });
    return rotation;
  },

  /** 4.0: oferta especial de la semana {week, id, discount, price} | null */
  special() {
    const week = this.weekFor();
    const s = SaveManager.get();
    const cur = (s.shop && s.shop.special) || null;
    if (cur && cur.week === week && getCosmetic(cur.id)) return cur;
    const sp = this.generateSpecial(week);
    SaveManager.update((sv) => {
      sv.shop = sv.shop || {};
      sv.shop.special = sp;
    });
    return sp;
  },

  /** Días que faltan para la siguiente oferta especial y el siguiente surtido del mercado (cambian el lunes) */
  daysUntilWeek() {
    const n = clock();
    return ((8 - n.getDay()) % 7) || 7;
  },

  /** La mejor rebaja vigente de un cosmético: oferta del día, escaparate u oferta especial | null */
  bestOffer(id) {
    const all = [...this.current(), ...this.rotation()];
    const sp = this.special();
    if (sp) all.push(sp);
    return all.filter((o) => o.id === id).sort((a, b) => a.price.coins - b.price.coins)[0] || null;
  },

  featured() {
    return this.current().find((o) => o.featured) || null;
  },

  discounted() {
    return this.current().filter((o) => !o.featured);
  },

  offerFor(id) {
    return this.bestOffer(id);
  },

  /** Precio a pagar hoy por un cosmético (rebajado si está de oferta). null = no se vende */
  priceFor(item) {
    if (!item || !item.price) return null;
    const o = this.offerFor(item.id);
    return o ? { ...o.price } : { ...item.price };
  },

  /** Milisegundos hasta las nuevas ofertas (medianoche local) */
  msUntilRefresh() {
    const n = clock();
    const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 0, 0);
    return Math.max(0, next - n);
  },

  /** Texto "5 h 12 min" para la cuenta atrás */
  refreshText() {
    const ms = this.msUntilRefresh();
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    return h > 0 ? `${h} h ${m} min` : `${Math.max(1, m)} min`;
  },

  /** Compra un cosmético con monedas del juego */
  buyCosmetic(id) {
    const item = getCosmetic(id);
    if (!item) return { ok: false, reason: 'unknown' };
    if (isOwned(id)) return { ok: false, reason: 'owned' };
    if (!item.price) return { ok: false, reason: 'exclusive' };
    if (item.legacy && item.birdId && !Progression.isBirdUnlocked(item.birdId)) return { ok: false, reason: 'locked' };
    if (this.isWorldLocked(id)) return { ok: false, reason: 'world', world: WORLD_OF[id] };
    const price = this.priceFor(item);
    if (!Progression.canAfford(price)) return { ok: false, reason: 'afford', price, missing: Progression.missing(price) };
    Progression.spend(price);
    own(id);
    try {
      bumpCounter('purchases');
    } catch (e) {
      /* contador opcional */
    }
    SaveManager.update((s) => {
      s.shop.purchases[id] = (s.shop.purchases[id] || 0) + 1;
    });
    EventBus.emit('shop:purchase', { itemId: id, type: 'cosmetic', price });
    return { ok: true, price };
  },

  // ---- 4.0: MERCADO LEGENDARIO (fragmentos de colección) -------------------------
  marketOpen() {
    return !!((SaveManager.get().endgame || {}).unlocked);
  },

  fragments() {
    return Math.max(0, Math.floor(Number((SaveManager.get().chests || {}).fragments) || 0));
  },

  /** Surtido de la semana: ids de cosméticos (se guarda en save.shop.market para que no cambie al comprar) */
  marketRotation() {
    const week = this.weekFor();
    const s = SaveManager.get();
    const cur = (s.shop && s.shop.market) || null;
    // auditoría 4.0: los exclusivos de un mundo sin completar no se adelantan por fragmentos (ECONOMY §3.3); un surtido
    // guardado que contenga alguno (guardados anteriores al arreglo) se vuelve a sortear
    if (cur && cur.week === week && Array.isArray(cur.ids) && cur.ids.every((id) => getCosmetic(id) && (isOwned(id) || !this.isWorldLocked(id)))) return cur.ids;
    const r = rng((week + 13) * 3266489917);
    const cfg = LEGEND_MARKET.rotation;
    const pool = NEW_COSMETICS.filter((c) => c.price && c.price.coins && !this.isWorldLocked(c.id));
    const pick = (rar, n) => {
      const list = pool.filter((c) => c.rarity === rar);
      return [...shuffle(list.filter((c) => !isOwned(c.id)), r), ...shuffle(list.filter((c) => isOwned(c.id)), r)].slice(0, n).map((c) => c.id);
    };
    const ids = [...pick('legendary', cfg.legendary), ...pick('epic', cfg.n - cfg.legendary)];
    SaveManager.update((sv) => {
      sv.shop = sv.shop || {};
      sv.shop.market = { week, ids };
    });
    return ids;
  },

  /** Artículos del mercado: fijos + surtido de la semana */
  marketItems() {
    const out = [];
    for (const m of LEGEND_MARKET.fixed) {
      const c = m.cosmetic ? getCosmetic(m.cosmetic) : null;
      if (m.cosmetic && !c) continue;
      out.push({ id: m.id, kind: c ? 'cosmetic' : 'chest', cosmetic: m.cosmetic || null, chest: m.chest || null, name: c ? c.name : m.name, description: c ? c.description : m.description, price: { ...m.price }, owned: c ? isOwned(c.id) : false, rotating: false });
    }
    for (const id of this.marketRotation()) {
      const c = getCosmetic(id);
      out.push({ id: `lm_${id}`, kind: 'cosmetic', cosmetic: id, chest: null, name: c.name, description: c.description, price: { fragments: LEGEND_MARKET.rotation.prices[c.rarity] || LEGEND_MARKET.rotation.prices.epic }, owned: isOwned(id), rotating: true });
    }
    return out;
  },

  marketItem(id) {
    return this.marketItems().find((m) => m.id === id) || null;
  },

  /** Compra en el Mercado legendario con fragmentos. Los cofres van al inventario (se abren en la pantalla de cofres). */
  buyMarket(id) {
    if (!this.marketOpen()) return { ok: false, reason: 'closed' };
    const m = this.marketItem(id);
    if (!m) return { ok: false, reason: 'unknown' };
    if (m.kind === 'cosmetic' && m.owned) return { ok: false, reason: 'owned' };
    if (m.kind === 'cosmetic' && this.isWorldLocked(m.cosmetic)) return { ok: false, reason: 'world', world: WORLD_OF[m.cosmetic] };
    const need = m.price.fragments;
    const have = this.fragments();
    if (have < need) return { ok: false, reason: 'afford', price: m.price, missing: { fragments: need - have } };
    const api = Progression.chestsApi;
    if (!api || !api.spendFragments(need)) return { ok: false, reason: 'afford', price: m.price, missing: { fragments: need } };
    if (m.kind === 'cosmetic') own(m.cosmetic);
    else api.grant(m.chest, m.chest === 'legend' ? 'marketLegend' : 'marketEpic', 1);
    try {
      bumpCounter('purchases');
    } catch (e) {
      /* contador opcional */
    }
    SaveManager.update((s) => {
      s.shop = s.shop || {};
      s.shop.purchases = s.shop.purchases || {};
      s.shop.purchases[id] = (s.shop.purchases[id] || 0) + 1;
    });
    EventBus.emit('shop:purchase', { itemId: id, type: 'market', price: m.price });
    return { ok: true, price: m.price, cosmetic: m.cosmetic, chest: m.chest };
  },
};

export default ShopOffers;
