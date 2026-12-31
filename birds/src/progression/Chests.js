// NÚCLEO DE COFRES 4.0 (docs/V4_SPEC.md §7, docs/ECONOMY.md). Fundación + agente `chests-shop` (equilibrio, fuentes,
// escena de apertura scenes/ChestOpenScene.js). La API de la fundación NO ha cambiado; lo añadido por chests-shop:
//   Chests.grantOnce(key, tier, source, n) → bool     cofre que solo se da UNA vez por `key` (save.chests.claimed[key])
//   Chests.openMany(tier, n = todos, {max = 10}) → [resultados]     «abrir todos» (cada uno se aplica y se guarda)
//   Chests.info(tier) → ficha completa para la pantalla de probabilidades (botín, rarezas base y actuales, suerte)
//   Chests.sourcesList() → [{id, tier, label, group}]   de dónde sale cada cofre (pantalla de información)
//   recompensas nuevas: {type: 'powerup', id, amount, name, icon}; los duplicados dan monedas Y fragmentos
//   (rewards[i].fragments); los exclusivos de cofre (exclusive.source === 'chest') solo salen de épico y legendario.
//   Las FUENTES (qué evento da qué cofre) están en progression/index.js (CHEST_SOURCES).
//
// Cinco categorías: wood (madera) < silver (plata) < gold (oro) < epic (épico) < legend (legendario).
// Inventario (fuente de verdad): save.chests.inventory[tier] = cofres sin abrir. Se consiguen JUGANDO (nunca con
// dinero real): Chests.grant(tier, source). Abrir uno sortea el botín, lo APLICA y lo GUARDA.
//
//   Chests.TIERS / Chests.TIER_INFO[tier] → {id, name, short, texture ('chest_<tier>': + _closed / _ajar / _open), color, order}
//   Chests.grant(tier, source = '', n = 1) → total de esa categoría        evento 'chest:granted' {tier, source, count, total}
//   Chests.count(tier?) → nº (sin tier: todos)   ·   Chests.inventory() → {wood, silver, gold, epic, legend}
//   Chests.best() → la mejor categoría con cofres | null   ·   Chests.next() → la más baja con cofres | null
//   Chests.open(tier, {rng}) → {tier, rewards: [...], coins, gems, fragments, cosmetics: [ids], pity} | null
//        rewards[i] = {type: 'coins'|'gems'|'fragments', amount}
//                   | {type: 'cosmetic', id, rarity, slot, name, texture, pity: bool}
//                   | {type: 'coins', amount, rarity, duplicate: true}   (ya lo tenías todo de esa rareza → monedas)
//        evento 'chest:opened' {tier, result, chest: {type}, rewards: {coins, gems, skin: null, cosmetic}}  (los dos últimos
//        campos son el formato 1.0-3.0 que siguen leyendo logros y misiones)
//   Chests.roll(tier, {rng, pity}) → lo mismo SIN aplicar (pruebas y vistas previas)
//   Chests.odds(tier) → {itemChance, rolls, rarity: {common, rare, epic, legendary} (probabilidades por tirada, con el
//        pity actual ya aplicado), guaranteed: rareza mínima garantizada | null, pity: {...}}
//   Chests.opened(tier?) · Chests.history() · Chests.fragments() · Chests.spendFragments(n) → bool
//   Chests.registerSource(id, {tier, label}) / Chests.SOURCES   (catálogo de fuentes para la interfaz)
//
// BOTÍN por categoría (LOOT): monedas [mín, máx], gemas (probabilidad y rango), fragmentos de colección [mín, máx],
// nº de tiradas de objeto, probabilidad de que una tirada dé objeto y pesos de rareza.
//
// PROTECCIÓN CONTRA LA MALA SUERTE (pity progresivo). save.chests.pity = {rare, epic, legendary}: PUNTOS acumulados
// desde el último objeto de esa rareza o mejor. Cada cofre abierto suma sus `pityPoints` (madera 1, plata 2, oro 3,
// épico 5, legendario 8) a los tres contadores. Efecto:
//   1) suave: el peso de una rareza se multiplica por (1 + puntos / PITY[rareza].soft) → cada cofre sin suerte hace
//      más probable esa rareza en el siguiente;
//   2) garantía: al llegar a PITY[rareza].hard puntos, el siguiente cofre de categoría ≥ PITY[rareza].minTier da
//      seguro un objeto de esa rareza (si queda alguno por conseguir; si no, sus monedas de compensación).
// Conseguir un objeto de rareza R (o su compensación) pone a 0 los contadores de R y de las rarezas inferiores.
// Nunca salen repetidos: si ya tienes todos los de una rareza se baja a la anterior y, si no queda nada, monedas.
//
// COMPATIBILIDAD 1.0-3.0 (Logros, Tienda, Victoria, misiones): Chests.add(type, source), list(), pendingCount(),
// open(idDeLista | undefined) → {chest, coins, gems, skin, cosmetic, rewards} siguen funcionando sobre el inventario.
// Los cofres legendarios de exploración (save.exploration.legendaryChests) se pasan solos a la categoría 'legend'.

import SaveManager, { CHEST_TIERS, defaultChests } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import COSMETICS_ALL, { getCosmetic, randomCosmetic, own, RARITIES, textureKeyFor } from '../data/cosmetics.js';
import { POWERUP_ITEMS, WORLD_EXCLUSIVES } from '../data/shop.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import Progression, { ensureSchema, bumpCounter } from './Progression.js';

export const TIER_INFO = {
  wood: { id: 'wood', order: 0, name: 'Cofre de madera', short: 'Madera', texture: 'chest_wood', color: 0xa9713a },
  silver: { id: 'silver', order: 1, name: 'Cofre de plata', short: 'Plata', texture: 'chest_silver', color: 0xb8c4d0 },
  gold: { id: 'gold', order: 2, name: 'Cofre de oro', short: 'Oro', texture: 'chest_gold', color: 0xffc93c },
  epic: { id: 'epic', order: 3, name: 'Cofre épico', short: 'Épico', texture: 'chest_epic', color: 0x9c4dff },
  legend: { id: 'legend', order: 4, name: 'Cofre legendario', short: 'Legendario', texture: 'chest_legend', color: 0xff8a3d },
};

/**
 * Tablas de botín (equilibrio de chests-shop; números y simulación en docs/ECONOMY.md).
 *  coins [mín, máx] · gemChance + gems [mín, máx] · fragments [mín, máx] · rolls (tiradas de objeto) · itemChance
 *  (probabilidad de que una tirada dé objeto) · rarity (pesos base por tirada) · min (rareza mínima garantizada) ·
 *  powerupChance + powerups (potenciadores que pueden salir) · exclusive (¿pueden salir los exclusivos de cofre?) ·
 *  pityPoints (puntos de suerte que suma al abrirse) · xp
 */
export const LOOT = {
  wood: { coins: [25, 55], gemChance: 0.4, gems: [1, 2], fragments: [0, 1], rolls: 1, itemChance: 0.16, rarity: { common: 85, rare: 14, epic: 1, legendary: 0 }, powerupChance: 0.25, powerups: ['hint', 'shield'], pityPoints: 1, xp: 10 },
  silver: { coins: [60, 110], gemChance: 0.7, gems: [1, 3], fragments: [1, 2], rolls: 1, itemChance: 0.4, rarity: { common: 58, rare: 34, epic: 7.2, legendary: 0.8 }, powerupChance: 0.4, powerups: ['hint', 'shield', 'extraBird'], pityPoints: 2, xp: 20 },
  gold: { coins: [110, 190], gemChance: 1, gems: [3, 8], fragments: [2, 4], rolls: 1, itemChance: 0.75, rarity: { common: 32, rare: 46, epic: 19, legendary: 3 }, powerupChance: 0.5, powerups: ['extraBird', 'shield', 'doubleCoins'], pityPoints: 3, xp: 35 },
  epic: { coins: [200, 320], gemChance: 1, gems: [6, 12], fragments: [5, 8], rolls: 2, itemChance: 1, rarity: { common: 0, rare: 54, epic: 39, legendary: 7 }, min: 'epic', powerupChance: 0.6, powerups: ['extraBird', 'doubleCoins'], exclusive: true, pityPoints: 5, xp: 60 },
  legend: { coins: [350, 550], gemChance: 1, gems: [10, 18], fragments: [10, 14], rolls: 2, itemChance: 1, rarity: { common: 0, rare: 30, epic: 54, legendary: 16 }, min: 'legendary', powerupChance: 1, powerups: ['doubleCoins', 'extraBird'], exclusive: true, pityPoints: 8, xp: 100 },
};

/** Pity: divisor del efecto suave, puntos de la garantía y categoría mínima en la que se cobra */
export const PITY = {
  rare: { soft: 10, hard: 10, minTier: 'wood' },
  epic: { soft: 20, hard: 26, minTier: 'silver' },
  legendary: { soft: 40, hard: 60, minTier: 'gold' },
};

/** Monedas de compensación cuando ya no queda ningún objeto por conseguir de esa rareza (ni inferior) */
export const DUPLICATE_COINS = { common: 50, rare: 120, epic: 320, legendary: 800 };
/** …y fragmentos de colección por el mismo motivo (duplicado → monedas + fragmentos) */
export const DUPLICATE_FRAGMENTS = { common: 1, rare: 2, epic: 5, legendary: 12 };

const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'];
const COSMETIC_LIST = () => COSMETICS_ALL;
const SOURCES = {};

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const int = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));

/** Sección de cofres con la forma v4 garantizada (repara guardados reiniciados o dañados en caliente) */
function sec(s = SaveManager.get()) {
  if (!obj(s.chests)) s.chests = { pending: 0, list: [] };
  const ch = s.chests;
  const def = defaultChests();
  for (const [k, v] of Object.entries(def)) {
    if (Array.isArray(v)) {
      if (!Array.isArray(ch[k])) ch[k] = [];
    } else if (obj(v)) {
      if (!obj(ch[k])) ch[k] = { ...v };
      for (const [k2, v2] of Object.entries(v)) if (!Number.isFinite(ch[k][k2])) ch[k][k2] = v2;
    } else if (!Number.isFinite(ch[k])) ch[k] = v;
  }
  // restos del formato antiguo creados en caliente (Progression.ensureSchema) y cofres legendarios de exploración
  if (Array.isArray(ch.list) && ch.list.length) {
    for (const c of ch.list) ch.inventory[c && CHEST_TIERS.includes(c.type) ? c.type : 'wood'] += 1;
    ch.list = [];
  }
  if (!Array.isArray(ch.list)) ch.list = [];
  ch.pending = 0;
  if (!obj(ch.claimed)) ch.claimed = {}; //  chests-shop: cofres de «una sola vez» ya entregados {[clave]: fecha}
  if (!obj(ch.sources)) ch.sources = {}; //  chests-shop: contadores de las fuentes (niveles nuevos…) y cofres por fuente
  const ex = s.exploration;
  if (obj(ex) && Number(ex.legendaryChests) > 0) {
    ch.inventory.legend += Math.floor(Number(ex.legendaryChests));
    ex.legendaryChests = 0;
  }
  return ch;
}

function weightsFor(tier, pity) {
  const L = LOOT[tier];
  const w = {};
  for (const r of RARITY_ORDER) {
    const base = L.rarity[r] || 0;
    const p = PITY[r];
    w[r] = base > 0 && p ? base * (1 + (Number(pity[r]) || 0) / p.soft) : base;
  }
  return w;
}

/** Rareza garantizada por el pity para un cofre de esta categoría (la más alta que toque) o null */
function guaranteedBy(tier, pity) {
  for (const r of ['legendary', 'epic', 'rare']) {
    const p = PITY[r];
    if ((Number(pity[r]) || 0) >= p.hard && TIER_INFO[tier].order >= TIER_INFO[p.minTier].order) return r;
  }
  return null;
}

function pickRarity(weights, rng) {
  const total = RARITY_ORDER.reduce((n, r) => n + weights[r], 0);
  if (total <= 0) return 'common';
  let x = rng() * total;
  for (const r of RARITY_ORDER) {
    x -= weights[r];
    if (x <= 0) return r;
  }
  return 'legendary';
}

// INTEGRACIÓN 4.0: los exclusivos de mundo (data/shop.js WORLD_EXCLUSIVES) no salen en los cofres hasta completar su
// mundo; así el premio de «completar el mundo» (poder comprarlos) no se adelanta por azar.
const WORLD_OF_ITEM = {};
for (const [w, ids] of Object.entries(WORLD_EXCLUSIVES || {})) for (const id of ids) WORLD_OF_ITEM[id] = Number(w);
const worldLocked = (c) => {
  const w = WORLD_OF_ITEM[c.id];
  try {
    return !!w && !isWorldComplete(w);
  } catch (e) {
    return false;
  }
};

/** Un cosmético que el jugador aún no tiene de esa rareza o, si no queda, de la más cercana por debajo */
function pickCosmetic(rarity, rng, taken, exclusive = true) {
  for (let i = RARITY_ORDER.indexOf(rarity); i >= 0; i--) {
    const r = RARITY_ORDER[i];
    for (let tries = 0; tries < 6; tries++) {
      const c = randomCosmetic({ maxRarity: r, minRarity: r, rng, notOwned: true, chest: !!exclusive, exclude: worldLocked });
      if (!c) break;
      if (!taken.has(c.id)) return c;
    }
  }
  return null;
}

const Chests = {
  TIERS: CHEST_TIERS,
  TIER_INFO,
  LOOT,
  PITY,
  DUPLICATE_COINS,
  DUPLICATE_FRAGMENTS,
  SOURCES,
  /** Compatibilidad 1.0-3.0 */
  TYPES: TIER_INFO,

  inventory() {
    return { ...sec().inventory };
  },

  count(tier) {
    const inv = sec().inventory;
    if (tier) return Math.max(0, Math.floor(inv[tier] || 0));
    return CHEST_TIERS.reduce((n, t) => n + Math.max(0, Math.floor(inv[t] || 0)), 0);
  },

  best() {
    const inv = sec().inventory;
    return [...CHEST_TIERS].reverse().find((t) => inv[t] > 0) || null;
  },

  next() {
    const inv = sec().inventory;
    return CHEST_TIERS.find((t) => inv[t] > 0) || null;
  },

  opened(tier) {
    const o = sec().opened;
    return tier ? o[tier] || 0 : CHEST_TIERS.reduce((n, t) => n + (o[t] || 0), 0);
  },

  history() {
    return sec().history.slice();
  },

  fragments() {
    return sec().fragments || 0;
  },

  spendFragments(n) {
    const ch = sec();
    if (!(n > 0) || ch.fragments < n) return false;
    ch.fragments -= n;
    SaveManager.save();
    EventBus.emit('chest:fragments', { fragments: ch.fragments, delta: -n });
    return true;
  },

  /** Catálogo de fuentes (solo informativo: la interfaz enseña «cómo se consiguen») */
  registerSource(id, def) {
    SOURCES[id] = { id, ...def };
    return SOURCES[id];
  },

  /** Da `n` cofres de una categoría. Devuelve cuántos hay ahora de esa categoría. */
  grant(tier = 'wood', source = '', n = 1) {
    const t = CHEST_TIERS.includes(tier) ? tier : 'wood';
    const k = Math.max(1, Math.floor(Number(n) || 1));
    const ch = sec();
    ch.inventory[t] += k;
    if (source) ch.sources[`n:${source}`] = (Number(ch.sources[`n:${source}`]) || 0) + k; // estadística: cofres por fuente
    SaveManager.save();
    EventBus.emit('chest:granted', { tier: t, source, count: k, total: ch.inventory[t] });
    // evento 1.0-3.0
    EventBus.emit('chest:earned', { chest: { id: `${t}:${ch.inventory[t] - 1}`, type: t, source, t: Date.now() } });
    return ch.inventory[t];
  },

  /** Probabilidades actuales (con pity) de una categoría, para la interfaz */
  odds(tier) {
    const L = LOOT[tier];
    if (!L) return null;
    const pity = { ...sec().pity };
    const w = weightsFor(tier, pity);
    const total = RARITY_ORDER.reduce((n, r) => n + w[r], 0) || 1;
    const rarity = {};
    for (const r of RARITY_ORDER) rarity[r] = w[r] / total;
    return { itemChance: L.itemChance, rolls: L.rolls, rarity, guaranteed: guaranteedBy(tier, pity) || L.min || null, pity };
  },

  /**
   * Cofre de UNA sola vez: lo da solo si `key` no se había cobrado (save.chests.claimed[key]). Devuelve true si lo dio.
   * Pasa por Progression.grantChest para que salga en «¡Novedades!» de la pantalla de Victoria.
   */
  grantOnce(key, tier = 'wood', source = '', n = 1) {
    if (!key) return false;
    const ch = sec();
    if (ch.claimed[key]) return false;
    ch.claimed[key] = Date.now();
    const k = Math.max(1, Math.floor(Number(n) || 1));
    for (let i = 0; i < k; i++) Progression.grantChest(CHEST_TIERS.includes(tier) ? tier : 'wood', source || key);
    SaveManager.save();
    return true;
  },

  isClaimed(key) {
    return !!sec().claimed[key];
  },

  /** Abre varios cofres de una categoría (por defecto todos, como mucho `max`). Cada uno se aplica y se guarda. */
  openMany(tier, n, opts = {}) {
    const have = this.count(tier);
    const k = Math.min(have, Math.max(1, Math.floor(Number(n) || have)), opts.max || 10);
    const out = [];
    for (let i = 0; i < k; i++) {
      const r = this.open(tier, opts);
      if (!r) break;
      out.push(r);
    }
    return out;
  },

  /**
   * Ficha completa de una categoría para la pantalla de probabilidades (todo VISIBLE para el jugador):
   * {tier, name, coins, gemChance, gems, fragments, rolls, itemChance, base (rarezas sin suerte), now (con la suerte
   *  actual), min, guaranteed (lo que asegura el PRÓXIMO cofre), powerupChance, exclusive: [cosméticos solo de cofre],
   *  luck: [{rarity, points, hard, soft, minTier, applies (¿esta categoría cobra la garantía?), pct}]}
   */
  info(tier) {
    const L = LOOT[tier];
    if (!L) return null;
    const pity = { ...sec().pity };
    const norm = (w) => {
      const total = RARITY_ORDER.reduce((n, r) => n + (w[r] || 0), 0) || 1;
      const out = {};
      for (const r of RARITY_ORDER) out[r] = (w[r] || 0) / total;
      return out;
    };
    const luck = ['rare', 'epic', 'legendary'].map((r) => {
      const p = PITY[r];
      const points = Number(pity[r]) || 0;
      return { rarity: r, points, hard: p.hard, soft: p.soft, minTier: p.minTier, applies: TIER_INFO[tier].order >= TIER_INFO[p.minTier].order, pct: Math.min(1, points / p.hard) };
    });
    return {
      tier,
      name: TIER_INFO[tier].name,
      coins: L.coins.slice(),
      gemChance: L.gemChance,
      gems: L.gems.slice(),
      fragments: L.fragments.slice(),
      rolls: L.rolls,
      itemChance: L.itemChance,
      base: norm(L.rarity),
      now: norm(weightsFor(tier, pity)),
      min: L.min || null,
      guaranteed: guaranteedBy(tier, pity) || L.min || null,
      powerupChance: L.powerupChance || 0,
      powerups: (L.powerups || []).slice(),
      exclusive: L.exclusive ? COSMETIC_LIST().filter((c) => c.exclusive && c.exclusive.source === 'chest').map((c) => c.id) : [],
      pityPoints: L.pityPoints,
      luck,
    };
  },

  /** Fuentes registradas, ordenadas por categoría de cofre */
  sourcesList() {
    return Object.values(SOURCES).sort((a, b) => (TIER_INFO[a.tier] || { order: 9 }).order - (TIER_INFO[b.tier] || { order: 9 }).order);
  },

  /**
   * Sortea el contenido SIN aplicarlo. opts: {rng, pity (por defecto el guardado)}.
   * Devuelve {tier, rewards, coins, gems, fragments, cosmetics, pity (contadores resultantes)}.
   */
  roll(tier, opts = {}) {
    const L = LOOT[tier];
    if (!L) return null;
    const rng = opts.rng || Math.random;
    const pity = { rare: 0, epic: 0, legendary: 0, ...(opts.pity || sec().pity) };
    const rewards = [];
    let coins = int(rng, L.coins[0], L.coins[1]);
    const gems = rng() < L.gemChance ? int(rng, L.gems[0], L.gems[1]) : 0;
    let fragments = int(rng, L.fragments[0], L.fragments[1]);
    const pick = opts.pickCosmetic || pickCosmetic; // las simulaciones pasan un catálogo virtual
    const cosmetics = [];
    const taken = new Set();
    const got = new Set(); // rarezas conseguidas en este cofre (objeto o compensación)
    const forced = guaranteedBy(tier, pity);
    const minIdx = Math.max(L.min ? RARITY_ORDER.indexOf(L.min) : -1, forced ? RARITY_ORDER.indexOf(forced) : -1);
    const weights = weightsFor(tier, pity);
    for (let i = 0; i < L.rolls; i++) {
      // la primera tirada cobra la garantía (pity o mínimo de la categoría)
      const guaranteed = i === 0 && minIdx >= 0;
      if (!guaranteed && rng() >= L.itemChance) continue;
      let rarity = pickRarity(weights, rng);
      if (guaranteed && RARITY_ORDER.indexOf(rarity) < minIdx) rarity = RARITY_ORDER[minIdx];
      const c = pick(rarity, rng, taken, !!L.exclusive);
      if (c) {
        taken.add(c.id);
        cosmetics.push(c.id);
        got.add(c.rarity || 'common');
        rewards.push({ type: 'cosmetic', id: c.id, rarity: c.rarity || 'common', slot: c.slot, name: c.name, texture: textureKeyFor(c), pity: guaranteed && !!forced });
      } else {
        // colección de esa rareza completa: monedas (cuenta como «suerte» para el pity)
        const amount = DUPLICATE_COINS[rarity] || 50;
        const frag = DUPLICATE_FRAGMENTS[rarity] || 1;
        coins += amount;
        fragments += frag;
        got.add(rarity);
        rewards.push({ type: 'coins', amount, rarity, duplicate: true, fragments: frag });
      }
    }
    // contadores de pity resultantes
    const top = Math.max(-1, ...[...got].map((r) => RARITY_ORDER.indexOf(r)));
    for (const r of ['rare', 'epic', 'legendary']) {
      if (top >= RARITY_ORDER.indexOf(r)) pity[r] = 0;
      else pity[r] = (Number(pity[r]) || 0) + L.pityPoints;
    }
    const base = coins - rewards.filter((x) => x.duplicate).reduce((n, x) => n + x.amount, 0);
    rewards.unshift({ type: 'coins', amount: base });
    if (gems) rewards.splice(1, 0, { type: 'gems', amount: gems });
    const baseFrag = fragments - rewards.filter((x) => x.duplicate).reduce((n, x) => n + (x.fragments || 0), 0);
    if (baseFrag) rewards.push({ type: 'fragments', amount: baseFrag });
    // potenciador de regalo (según la categoría)
    const powerups = [];
    if (L.powerupChance && Array.isArray(L.powerups) && L.powerups.length && rng() < L.powerupChance) {
      const id = L.powerups[Math.floor(rng() * L.powerups.length) % L.powerups.length];
      const def = POWERUP_ITEMS.find((p) => p.id === id);
      if (def) {
        const amount = tier === 'legend' ? 2 : 1;
        powerups.push({ id, amount });
        rewards.push({ type: 'powerup', id, amount, name: def.name, icon: def.icon });
      }
    }
    return { tier, rewards, coins, gems, fragments, cosmetics, powerups, pity };
  },

  /**
   * Abre un cofre de `tier` (sin tier: el de menor categoría que haya). Aplica y guarda el botín.
   * Acepta también un id de la lista antigua ('gold:0') → devuelve además el formato 1.0-3.0.
   */
  open(tierOrId, opts = {}) {
    ensureSchema();
    const ch = sec();
    let tier = typeof tierOrId === 'string' ? tierOrId.split(':')[0] : null;
    if (!tier || !CHEST_TIERS.includes(tier)) tier = this.next();
    if (!tier || !(ch.inventory[tier] > 0)) return null;
    const res = this.roll(tier, opts);
    ch.inventory[tier] -= 1;
    ch.opened[tier] = (ch.opened[tier] || 0) + 1;
    ch.pity = { ...ch.pity, ...res.pity };
    ch.fragments = (ch.fragments || 0) + res.fragments;
    ch.history.unshift({ tier, t: Date.now(), source: opts.source || '', rewards: res.rewards.map((r) => ({ type: r.type, id: r.id || null, amount: r.amount || 0, rarity: r.rarity || null, ...(r.duplicate ? { duplicate: true } : {}) })) });
    if (ch.history.length > 30) ch.history.length = 30;
    bumpCounter('chestsOpened');
    bumpCounter(`chestsOpened_${tier}`);
    SaveManager.save();
    Progression.addCoins(res.coins, 'chest');
    if (res.gems) Progression.addGems(res.gems, 'chest');
    for (const id of res.cosmetics) own(id);
    for (const p of res.powerups || []) Progression.addItem(p.id, p.amount);
    if (LOOT[tier].xp) Progression.addXP(LOOT[tier].xp, 'chest');
    if (res.fragments) EventBus.emit('chest:fragments', { fragments: ch.fragments, delta: res.fragments });
    const chest = { id: `${tier}:${ch.inventory[tier]}`, type: tier, source: opts.source || '', t: Date.now() };
    // formato 1.0-3.0: {coins, gems, skin, cosmetic}
    const legacy = { coins: res.coins, gems: res.gems, skin: null, cosmetic: res.cosmetics[0] || null };
    EventBus.emit('chest:opened', { tier, result: res, chest, rewards: legacy });
    return { ...res, chest, ...legacy, rewards: res.rewards };
  },

  // ---------------------------------------------------------------------------
  // Compatibilidad 1.0-3.0
  // ---------------------------------------------------------------------------
  /** Lista «uno por cofre» (los mejores primero): [{id: 'gold:0', type, name, source: '', t: 0}] */
  list() {
    const inv = sec().inventory;
    const out = [];
    for (const t of [...CHEST_TIERS].reverse()) for (let i = 0; i < inv[t]; i++) out.push({ id: `${t}:${i}`, type: t, name: TIER_INFO[t].name, source: '', t: 0 });
    return out;
  },

  pendingCount() {
    return this.count();
  },

  add(type = 'wood', source = '') {
    const t = CHEST_TIERS.includes(type) ? type : 'wood';
    const total = this.grant(t, source, 1);
    return { id: `${t}:${total - 1}`, type: t, source, t: Date.now() };
  },
};

/**
 * Catálogo de FUENTES (lo enseña la pantalla de información de cofres). Los ganchos reales que entregan cada cofre
 * están en progression/index.js (y en Tower.js, Survival.js, DailyMissions.js, Exploration.js, que ya existían).
 */
[
  // madera
  ['stars', 'wood', 'Tres estrellas en un nivel por primera vez'],
  ['levels', 'wood', 'Cada 5 niveles nuevos superados'],
  ['bossMid', 'wood', 'Vencer por primera vez a un jefe intermedio'],
  ['levelup', 'wood', 'Subir de nivel (cada 3 niveles)'],
  ['mission', 'wood', 'Misiones diarias'],
  ['challengeBronze', 'wood', 'Medalla de bronce en un Desafío'],
  ['shopWood', 'wood', 'Tienda: 150 monedas'],
  // plata
  ['stars2', 'silver', 'Tres estrellas por primera vez en un mundo legendario'],
  ['levels2', 'silver', 'Cada 3 niveles nuevos de los mundos legendarios'],
  ['ascendedLevel', 'silver', 'Superar un nivel ascendido por primera vez'],
  ['tower', 'silver', 'Torre del Caos: cada 5 pisos'],
  ['survival', 'silver', 'Supervivencia: cada 5 oleadas'],
  ['challengeSilver', 'silver', 'Medalla de plata en un Desafío'],
  ['rankLow', 'silver', 'Alcanzar los rangos Bronce y Plata'],
  ['shopSilver', 'silver', 'Tienda: 400 monedas'],
  // oro
  ['boss', 'gold', 'Vencer por primera vez al jefe final de un mundo'],
  ['world', 'gold', 'Completar un mundo'],
  ['levelup6', 'gold', 'Subir de nivel (cada 6 niveles)'],
  ['weekly', 'gold', 'Misión diaria difícil y misiones semanales'],
  ['tower10', 'gold', 'Torre del Caos: cada 10 pisos'],
  ['survival10', 'gold', 'Supervivencia: cada 10 oleadas'],
  ['challengeGold', 'gold', 'Medalla de oro en un Desafío'],
  ['ascendedStars', 'gold', 'Tres estrellas en un nivel ascendido'],
  ['collection', 'gold', 'Completar una colección del álbum'],
  ['rankMid', 'gold', 'Alcanzar los rangos Oro y Platino'],
  ['shop', 'gold', 'Tienda: 20 gemas'],
  // épico
  ['boss2', 'epic', 'Vencer por primera vez al jefe final de un mundo legendario'],
  ['lair', 'epic', 'Vencer por primera vez a un jefe en su guarida'],
  ['tower20', 'epic', 'Torre del Caos: cada 20 pisos'],
  ['legendary', 'epic', 'Superar un Desafío legendario'],
  ['levelup10', 'epic', 'Subir de nivel (cada 10 niveles)'],
  ['rankHigh', 'epic', 'Alcanzar los rangos Diamante y Maestro'],
  ['marketEpic', 'epic', 'Mercado legendario: fragmentos de colección'],
  // legendario
  ['world2', 'legend', 'Completar un mundo legendario'],
  ['ascendedWorld', 'legend', 'Completar un mundo ascendido'],
  ['lairLegend', 'legend', 'Vencer a un jefe legendario o ascendido en su guarida'],
  ['rankTop', 'legend', 'Alcanzar los rangos Leyenda y Leyenda Suprema'],
  ['exploration', 'legend', 'Insignias de explorador, llaves y secretos'],
  ['marketLegend', 'legend', 'Mercado legendario: fragmentos de colección'],
].forEach(([id, tier, label]) => Chests.registerSource(id, { tier, label }));

// Progression usa esta referencia para crear cofres sin importar este archivo (evita ciclos)
Progression.chestsApi = Chests;

export const CHEST_TYPES = TIER_INFO; // nombre 1.0-3.0
export { RARITIES, getCosmetic };
export default Chests;
export { Chests };
