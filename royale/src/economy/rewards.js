// Recompensas: aplica recompensas genéricas (§6.8) y tira tablas/cofres con rng.js.
// Toda la lógica de tirada es pura y está exportada para pruebas sin DOM.
import { createRng } from '../core/rng.js';
import { isEventActive } from '../core/contentLoader.js';
import { RARITIES } from '../core/util.js';
import { isChestEligible, duplicateCompensationFor, LEGACY_DUPLICATE_GEMS } from '../progression/cosmetics.js';

/** Gemas que se daban al recibir un cosmético repetido (antes de 1.1.0). Hoy: rewards.json → duplicateCompensation. */
export const DUPLICATE_COSMETIC_GEMS = LEGACY_DUPLICATE_GEMS;
/** Categorías por defecto de las tiradas de cosméticos (README §3). Los títulos nunca salen en cofres. */
export const DEFAULT_COSMETIC_CATEGORY_WEIGHTS = { emote: 30, avatar: 13, profileFrame: 12, cardFrame: 12, profileBackground: 10, victoryEffect: 8, celebration: 8, towerSkin: 7 };

/** Número o rango [min, max] → entero. */
export function rollValue(v, rng) {
  if (Array.isArray(v)) {
    const a = Math.round(Number(v[0]) || 0); const b = Math.round(Number(v[1] ?? v[0]) || 0);
    return rng.int(Math.min(a, b), Math.max(a, b));
  }
  return Math.round(Number(v) || 0);
}

/** Combina modificadores de los eventos activos. */
export function combineModifiers(events = [], date = null) {
  const m = { goldMult: 1, gemsMult: 1, xpMult: 1, chestChanceBonus: 0, cardWeightBoost: [] };
  for (const ev of events || []) {
    if (date && !isEventActive(ev, date)) continue;
    const mod = ev.modifiers || {};
    if (mod.goldMult) m.goldMult *= mod.goldMult;
    if (mod.gemsMult) m.gemsMult *= mod.gemsMult;
    if (mod.xpMult) m.xpMult *= mod.xpMult;
    if (mod.chestChanceBonus) m.chestChanceBonus += mod.chestChanceBonus;
    if (mod.cardWeightBoost) m.cardWeightBoost.push(mod.cardWeightBoost);
  }
  return m;
}

/** Aplica multiplicadores de evento a una recompensa ya tirada (gold/gems/xp). */
export function applyModifiers(reward, mods) {
  if (!reward || !mods) return reward;
  const out = { ...reward };
  if (out.gold > 0 && mods.goldMult !== 1) out.gold = Math.round(out.gold * mods.goldMult);
  if (out.gems > 0 && mods.gemsMult !== 1) out.gems = Math.round(out.gems * mods.gemsMult);
  if (out.xp > 0 && mods.xpMult !== 1) out.xp = Math.round(out.xp * mods.xpMult);
  return out;
}

/**
 * Vista previa de una recompensa con los multiplicadores de evento aplicados (números o rangos [min, max]).
 * → { reward, boosted } — boosted = true si algún valor cambia (para marcarlo con 🎉 en la interfaz).
 */
export function boostReward(reward, mods) {
  if (!reward || typeof reward !== 'object' || !mods) return { reward, boosted: false };
  const out = { ...reward };
  let boosted = false;
  const mult = { gold: mods.goldMult || 1, gems: mods.gemsMult || 1, xp: mods.xpMult || 1 };
  for (const k of ['gold', 'gems', 'xp']) {
    const m = mult[k];
    if (m === 1 || out[k] == null) continue;
    if (Array.isArray(out[k])) { const r = out[k].map((v) => Math.round((Number(v) || 0) * m)); if (r.some((v, i) => v !== Number(out[k][i]))) boosted = true; out[k] = r; }
    else if (typeof out[k] === 'number' && out[k] > 0) { const v = Math.round(out[k] * m); if (v !== out[k]) boosted = true; out[k] = v; }
  }
  return { reward: out, boosted };
}

/**
 * Tira una tabla de recompensas (rewards.json → tables).
 * opts: { rng, arena (def), boss (def), chestsById, modifiers, waves }
 */
export function rollTableReward(table, opts = {}) {
  const rng = opts.rng || createRng();
  if (!table) return {};
  const mods = opts.modifiers || combineModifiers([]);
  const mult = table.perWave ? Math.max(0, Math.floor(opts.waves ?? 1)) : 1;
  const out = {};
  const gold = rollValue(table.gold, rng) * mult; if (gold) out.gold = gold;
  const gems = rollValue(table.gems, rng) * (table.perWave ? 0 : 1); if (gems) out.gems = gems;
  const xp = rollValue(table.xp, rng) * mult; if (xp) out.xp = xp;
  const trophies = rollValue(table.trophies, rng); if (trophies) out.trophies = trophies;
  // Supervivencia: cofres por hitos de oleada.
  if (table.perWave && opts.waves) {
    if (table.bigChestEvery && opts.waves >= table.bigChestEvery && table.bigChest) out.chest = table.bigChest;
    else if (table.chestEvery && opts.waves >= table.chestEvery && table.chest) out.chest = table.chest;
  }
  if (!out.chest && table.chestFrom) {
    const chance = table.chestChance == null ? 1 : table.chestChance;
    if (chance > 0 && rng.chance(Math.min(1, chance + (mods.chestChanceBonus || 0)))) {
      const chest = chestFromSource(table.chestFrom, { ...opts, rng });
      if (chest) out.chest = chest;
    }
  }
  return out;
}

/** Resuelve `chestFrom` (arena | boss | race | id de cofre) → chestId o null. */
export function chestFromSource(from, { arena, boss, chestsById = {}, rng = createRng() } = {}) {
  if (from === 'arena') {
    const pool = arena?.chestPool;
    if (pool && Object.keys(pool).length) return rng.weighted(pool);
    return chestsById.wood ? 'wood' : Object.keys(chestsById)[0] || null;
  }
  if (from === 'boss') return boss?.rewards?.chest || (chestsById.epic ? 'epic' : null);
  if (from === 'race') return arena?.race?.reward || (chestsById.gold ? 'gold' : null);
  return (chestsById[from] || !Object.keys(chestsById).length) ? from : null;
}

/** Rango de fragmentos para una rareza dentro de un cofre. */
export function shardRangeFor(chest, rarity) {
  if (chest.shardsByRarity?.[rarity]) return chest.shardsByRarity[rarity];
  const base = chest.shardsPerCard || [2, 5];
  const div = { common: 1, special: 2, epic: 5, legendary: 10, mythic: 10 }[rarity] || 1;
  return [Math.max(1, Math.round(base[0] / div)), Math.max(1, Math.round((base[1] ?? base[0]) / div))];
}

/** Elige una rareza con cartas disponibles: la pedida, o la más cercana por debajo, o por encima. */
export function nearestAvailableRarity(rarity, byRarity) {
  const i = Math.max(0, RARITIES.indexOf(rarity));
  for (let k = i; k >= 0; k--) if (byRarity[RARITIES[k]]?.length) return RARITIES[k];
  for (let k = i + 1; k < RARITIES.length; k++) if (byRarity[RARITIES[k]]?.length) return RARITIES[k];
  return null;
}

/** Elige una carta de la lista ponderando por cardWeightBoost (categoría) y evitando repetir si se puede. */
function pickCard(list, rng, boosts, used, newCards = null) {
  const fresh = list.filter((c) => !used.has(c.id));
  const pool = fresh.length ? fresh : list;
  const weights = {};
  for (const c of pool) {
    let w = 1;
    for (const b of boosts || []) if (b?.category && c.category === b.category) w *= b.mult || 1;
    if (newCards?.since && c.since === newCards.since) w *= newCards.weightMult || 1;
    weights[c.id] = w;
  }
  const id = rng.weighted(weights);
  return pool.find((c) => c.id === id) || pool[0];
}

/**
 * Tira el contenido de un cofre → recompensa genérica { gold, gems, cards:[{id, shards}], cosmetic? }.
 * opts: { rng, cards (defs disponibles), cosmetics (defs de cosméticos de cofre que NO se tienen), modifiers }
 */
export function rollChestReward(chest, opts = {}) {
  const rng = opts.rng || createRng();
  if (!chest) return { gold: 0, gems: 0, cards: [] };
  const mods = opts.modifiers || combineModifiers([]);
  const byRarity = {};
  for (const c of opts.cards || []) (byRarity[c.rarity || 'common'] ||= []).push(c);
  const out = { gold: rollValue(chest.gold, rng), gems: rollValue(chest.gems, rng), cards: [] };
  const count = rollValue(chest.cards?.count ?? [2, 3], rng);
  const weights = chest.cards?.rarityWeights || { common: 1 };
  const rarities = [];
  for (let i = 0; i < count; i++) rarities.push(rng.weighted(weights) || 'common');
  // Garantía: al menos `count` cartas de esa rareza (o superior).
  const g = chest.cards?.guaranteed;
  if (g?.rarity) {
    const gRank = RARITIES.indexOf(g.rarity);
    const have = rarities.filter((r) => RARITIES.indexOf(r) >= gRank).length;
    for (let k = 0, j = rarities.length - 1; k < (g.count || 1) - have && j >= 0; j--) {
      if (RARITIES.indexOf(rarities[j]) < gRank) { rarities[j] = g.rarity; k++; }
    }
  }
  const used = new Set();
  const amounts = new Map();
  for (const r of rarities) {
    const real = nearestAvailableRarity(r, byRarity);
    if (!real) break;
    const card = pickCard(byRarity[real], rng, mods.cardWeightBoost, used, opts.newCardsBoost);
    used.add(card.id);
    const shards = Math.max(1, rollValue(shardRangeFor(chest, real), rng));
    amounts.set(card.id, (amounts.get(card.id) || 0) + shards);
  }
  out.cards = [...amounts.entries()].map(([id, shards]) => ({ id, shards }));
  // Cosméticos: tiradas EXTRA (nunca sustituyen cartas, oro ni gemas).
  if (chest.cosmetics && opts.cosmeticPool) {
    const drops = rollCosmeticDrops(chest, { rng, ...opts.cosmeticPool });
    if (drops.ids.length) out.cosmetics = drops.ids;
    out.cosmeticRoll = { items: drops.items, pity: drops.pity, pityTriggered: drops.pityTriggered };
  } else if (chest.cosmeticChance > 0 && (opts.cosmetics || []).length && rng.chance(chest.cosmeticChance)) {
    out.cosmetic = rng.pick(opts.cosmetics).id;   // formato antiguo (cofres sin bloque «cosmetics»)
  }
  return out;
}

/**
 * Tiradas de cosméticos de un cofre (pura, determinista con rng). README §3 + rewards.json → chests[].cosmetics.
 * opts: { rng, cosmetics: [defs] (todo el contenido), owned: Set|[ids], pool: rewards.cosmeticPool, pityCfg: rewards.pity,
 *         pity: contador actual, boostIds: Set (pesan ×2: nuevos sin ver del Festival), chestId? }
 * → { ids: [cosmeticId], items: [{ id, rarity, type, duplicate }], pity: contador nuevo, pityTriggered, hits }
 *   duplicate=true solo si ya se tenía TODO lo elegible de las rarezas del cofre (el id es uno ya conseguido → compensación).
 */
export function rollCosmeticDrops(chest, opts = {}) {
  const rng = opts.rng || createRng();
  const block = chest?.cosmetics || {};
  const owned = opts.owned instanceof Set ? opts.owned : new Set(opts.owned || []);
  // 3.0: un cofre puede tener su propia reserva (cofres Touchdown: chest.cosmetics.eligibleSources = ['tdChest']).
  const pool = Array.isArray(block.eligibleSources) ? { ...(opts.pool || {}), eligibleSources: block.eligibleSources, alsoIncludeLegacy: [] } : (opts.pool || {});
  const eligible = (opts.cosmetics || []).filter((c) => isChestEligible(c, pool));
  const catWeights = { ...(block.categoryWeights || DEFAULT_COSMETIC_CATEGORY_WEIGHTS) };
  delete catWeights.title;
  const rarityWeights = block.rarityWeights || { common: 1 };
  const allowed = RARITIES.filter((r) => (rarityWeights[r] || 0) > 0);
  const pityCfg = opts.pityCfg || null;
  const counted = !!pityCfg && (pityCfg.chestsCounted || []).includes(chest.id ?? opts.chestId);
  let hits = 0;
  for (const roll of block.rolls || []) if (rng.next() < Math.max(0, Math.min(1, Number(roll.chance) || 0))) hits++;
  let pity = Math.max(0, Math.floor(Number(opts.pity) || 0));
  let pityTriggered = false;
  let minRank = 0;
  if (counted && !hits && pity >= (pityCfg.guaranteeAfter || 12)) { hits = 1; pityTriggered = true; minRank = Math.max(0, RARITIES.indexOf(pityCfg.guaranteedMinRarity || 'special')); }
  const picked = new Set();
  const items = [];
  const candidates = (rarity, type) => eligible.filter((c) => c.type === type && (c.rarity || 'common') === rarity && !owned.has(c.id) && !picked.has(c.id));
  const pickIn = (rarity) => {
    const types = Object.keys(catWeights).filter((t) => catWeights[t] > 0 && candidates(rarity, t).length);
    if (!types.length) return null;
    const w = {}; for (const t of types) w[t] = catWeights[t];
    const type = rng.weighted(w);
    const list = candidates(rarity, type).sort((a, b) => a.id.localeCompare(b.id));
    const iw = {}; for (const c of list) iw[c.id] = opts.boostIds?.has?.(c.id) ? 2 : 1;
    const pickedId = rng.weighted(iw);
    return list.find((c) => c.id === pickedId) || list[0];
  };
  for (let i = 0; i < hits; i++) {
    let rw = rarityWeights;
    if (minRank > 0) { rw = {}; for (const r of allowed) if (RARITIES.indexOf(r) >= minRank) rw[r] = rarityWeights[r]; if (!Object.keys(rw).length) rw = { [RARITIES[minRank]]: 1 }; }
    const rolled = rng.weighted(rw) || allowed[0] || 'common';
    const rank = RARITIES.indexOf(rolled);
    // Orden de búsqueda: la rareza tirada, luego inferiores (sin bajar del mínimo de pity), luego superiores (solo rarezas del cofre).
    const order = [rolled];
    for (let k = rank - 1; k >= minRank; k--) if (allowed.includes(RARITIES[k]) || k === minRank) order.push(RARITIES[k]);
    for (let k = rank + 1; k < RARITIES.length; k++) if (allowed.includes(RARITIES[k])) order.push(RARITIES[k]);
    let got = null;
    for (const r of order) { got = pickIn(r); if (got) break; }
    if (got) { picked.add(got.id); items.push({ id: got.id, rarity: got.rarity || 'common', type: got.type, duplicate: false }); continue; }
    // Lo tiene todo: repetido (se paga la compensación de su rareza). Se muestra un objeto ya conseguido de esa rareza.
    const dupPool = eligible.filter((c) => (c.rarity || 'common') === rolled && !picked.has(c.id)).sort((a, b) => a.id.localeCompare(b.id));
    const dup = dupPool.length ? rng.pick(dupPool) : null;
    if (dup) { picked.add(dup.id); items.push({ id: dup.id, rarity: dup.rarity || 'common', type: dup.type, duplicate: true }); }
  }
  // Pity: cualquier cosmético de cofre reinicia el contador; si no, suma 1 en los cofres contados.
  if (items.length) pity = 0; else if (counted) pity += 1;
  return { ids: items.map((x) => x.id), items, pity, pityTriggered, hits };
}

/** Probabilidades legibles de las tiradas de cosméticos de un cofre (modal de información). */
export function cosmeticOdds(chest) {
  const b = chest?.cosmetics;
  if (!b) return { expected: chest?.cosmeticChance || 0, pct: Math.round((chest?.cosmeticChance || 0) * 100), rolls: chest?.cosmeticChance ? [chest.cosmeticChance] : [], rarities: [] };
  const rolls = (b.rolls || []).map((r) => Number(r.chance) || 0);
  const anyChance = 1 - rolls.reduce((p, c) => p * (1 - c), 1);
  const w = b.rarityWeights || {}; const total = Object.values(w).reduce((s, v) => s + (v || 0), 0) || 1;
  return { expected: rolls.reduce((s, c) => s + c, 0), pct: Math.round(anyChance * 100), rolls,
    rarities: RARITIES.filter((r) => w[r] > 0).map((r) => ({ rarity: r, pct: Math.round((w[r] / total) * 1000) / 10 })) };
}

/** Resumen vacío de una concesión. */
export function emptySummary() {
  return { gold: 0, gems: 0, xp: 0, trophies: 0, cards: [], chests: [], cosmetics: [], cosmeticDuplicates: [], cosmeticItems: [], convertedChests: [], newArenas: [] };
}

export function createRewards(ctx) {
  const rng = Object.fromEntries(['next', 'int', 'range', 'pick', 'chance', 'shuffle', 'weighted'].map((k) => [k, (...a) => createRng()[k](...a)]));   // [web] los dados de cada orden
  const content = () => ctx.content || {};
  const mods = () => combineModifiers(content().activeEvents || [], new Date());

  function rarityRank(id) { return RARITIES.indexOf(content().cardsById?.[id]?.rarity || 'common'); }

  /** Carta aleatoria de una rareza: primero entre las que se tienen, si no entre las disponibles. */
  function randomCardOfRarity(rarity) {
    const avail = ctx.cards?.unlockedAvailable?.() || content().cards || [];
    const ofR = avail.filter((c) => c.rarity === rarity);
    const owned = ofR.filter((c) => ctx.cards?.isOwned?.(c.id));
    const list = owned.length ? owned : ofR;
    if (list.length) return rng.pick(list).id;
    const any = avail.filter((c) => ctx.cards?.isOwned?.(c.id));
    return any.length ? rng.pick(any).id : null;
  }

  /**
   * Aplica una recompensa genérica. opts.modifiers=false evita multiplicadores de evento (compras de oro, etc.).
   * → { gold, gems, xp, trophies, cards:[{id, shards, newCard, fromDuplicate?}], chests:[chestId], cosmetics:[id nuevos],
   *     cosmeticDuplicates:[{id, gems, gold, shards, rarity}], cosmeticItems:[{id, rarity, type, name, exclusive, source, duplicate, compensation}],
   *     convertedChests:[{chestId, gold}], newArenas:[id] }
   * reward acepta cosmetic (id) y cosmetics ([ids]), card (id: una carta concreta, p. ej. exclusiva del Camino Online) y cards.
   */
  function grant(reward, source = 'unknown', opts = {}) {
    const sum = emptySummary();
    if (!reward) return sum;
    let rw = { ...reward };
    for (const k of ['gold', 'gems', 'xp', 'trophies']) if (Array.isArray(rw[k])) rw[k] = rollValue(rw[k], rng);
    if (opts.modifiers !== false) rw = applyModifiers(rw, mods());
    const currency = { gold: Math.max(0, Math.round(rw.gold || 0)), gems: Math.max(0, Math.round(rw.gems || 0)) };

    // Cartas concretas. 3.3: `card: "id"` (premio del Camino Online Clásico) = esa carta por el camino normal de «carta
    // nueva» (addShards → card:unlocked); si ya se tenía, 1 fragmento.
    const cardList = [...(rw.card ? [{ id: rw.card, shards: 1 }] : []), ...(rw.cards || [])];
    for (const c of cardList) {
      if (!c?.id || !content().cardsById?.[c.id]) continue;
      const n = Math.max(1, Math.round(c.shards ?? c.amount ?? 1));
      const r = ctx.cards?.addShards?.(c.id, n) || { newCard: false };
      sum.cards.push({ id: c.id, shards: n, newCard: !!r.newCard });
    }
    // Fragmentos de una rareza (o de una carta concreta)
    if (rw.shards) {
      const id = rw.shards.cardId || randomCardOfRarity(rw.shards.rarity || 'common');
      if (id) {
        const n = Math.max(1, Math.round(rw.shards.amount || 1));
        const r = ctx.cards?.addShards?.(id, n) || { newCard: false };
        sum.cards.push({ id, shards: n, newCard: !!r.newCard });
      }
    }
    sum.cards.sort((a, b) => rarityRank(a.id) - rarityRank(b.id));
    // Cofres
    const chestList = [rw.chest, ...(rw.chests || [])].filter(Boolean);
    for (const chestId of chestList) {
      if (!ctx.chests) continue;
      // 3.0: los cofres de Touchdown (logros, camino…) nunca se cambian por oro: con el inventario lleno esperan en el buzón
      // (TOUCHDOWN_SPEC §7.4). El resto de cofres se comporta igual que antes.
      const pending = opts.pendingIfFull || (content().touchdown?.chests || []).some((c) => c.id === chestId);
      const r = pending ? ctx.chests.add(chestId, source, { pendingIfFull: true }) : ctx.chests.add(chestId, source);
      if (r === 'pending') (sum.pendingChests ||= []).push(chestId);
      else if (r) sum.chests.push(chestId);
      else sum.convertedChests.push({ chestId, gold: ctx.chests.lleno ?? 0 });
    }
    // Cosméticos (cosmetic: id | cosmetics: [ids]). Repetido → compensación (oro + gemas + fragmentos, rewards.duplicateCompensation).
    const cosList = [...new Set([rw.cosmetic, ...(rw.cosmetics || [])].filter(Boolean))];
    const dupShards = [];
    for (const id of cosList) {
      const def = content().cosmeticsById?.[id];
      if (!def) continue;
      let res;
      if (ctx.cosmetics?.grant) res = ctx.cosmetics.grant(id, source, { applyCompensation: false });
      else {
        const dup = !!ctx.cosmetics?.isOwned?.(id);
        if (!dup) ctx.cosmetics?.unlock?.(id);
        res = { ok: true, duplicate: dup, compensation: dup ? duplicateCompensationFor(def.rarity, content()) : null };
      }
      if (!res?.ok) continue;
      const item = { id, rarity: def.rarity || 'common', type: def.type, name: def.name, exclusive: def.exclusive === true || def.unlock?.type === 'trophyRoad', source: def.unlock?.type || def.source || null, duplicate: !!res.duplicate, compensation: res.compensation || null };
      sum.cosmeticItems.push(item);
      if (res.duplicate) {
        const c = res.compensation || { gold: 0, gems: 0, shards: null };
        currency.gold += c.gold || 0; currency.gems += c.gems || 0;
        if (c.shards) dupShards.push(c.shards);
        sum.cosmeticDuplicates.push({ id, gems: c.gems || 0, gold: c.gold || 0, shards: c.shards || null, rarity: item.rarity });
      } else {
        sum.cosmetics.push(id);
      }
    }
    for (const sh of dupShards) {
      const cid = randomCardOfRarity(sh.rarity || 'common');
      if (!cid) continue;
      const n = Math.max(1, Math.round(sh.amount || 1));
      const r = ctx.cards?.addShards?.(cid, n) || { newCard: false };
      sum.cards.push({ id: cid, shards: n, newCard: !!r.newCard, fromDuplicate: true });
    }
    // Monedas
    if (currency.gold) currency.gold = ctx.wallet.add(currency, source).dado;   // [web] lo que se ha pagado de verdad
    sum.gold = currency.gold + sum.convertedChests.reduce((s, c) => s + c.gold, 0);
    sum.gems = currency.gems;
    // Trofeos
    if (rw.trophies) {
      const r = ctx.arenas?.addTrophies?.(Math.round(rw.trophies));
      sum.trophies = Math.round(rw.trophies);
      sum.newArenas = r?.newArenas || [];
    }
    // XP (al final: puede subir de nivel y conceder otra recompensa)
    if (rw.xp > 0) { sum.xp = Math.round(rw.xp); ctx.player?.addXp?.(sum.xp); }
    ctx.bus?.emit?.('rewards:granted', { source, summary: sum });
    return sum;
  }

  function rollTable(tableId, { arenaId, bossId, waves } = {}) {
    const c = content();
    const table = c.rewards?.tables?.[tableId];
    if (!table) return {};
    const arena = c.arenasById?.[arenaId] || ctx.arenas?.current?.() || c.arenas?.[0];
    const boss = c.bossesById?.[bossId] || (arena?.boss ? c.bossesById?.[arena.boss] : null);
    return rollTableReward(table, { rng, arena, boss, waves, chestsById: c.rewards?.chestsById || {}, modifiers: mods() });
  }

  function rollChestContents(chestId, { arenaId } = {}) {
    const c = content();
    const chest = c.rewards?.chestsById?.[chestId];
    if (!chest) return { gold: 0, gems: 0, cards: [] };
    const cards = ctx.cards?.unlockedAvailable?.(arenaId) || c.cards || [];
    const pool = c.rewards?.cosmeticPool || {};
    const cosmetics = (c.cosmetics || []).filter((x) => isChestEligible(x, pool) && !ctx.cosmetics?.isOwned?.(x.id));
    const s = ctx.store?.get?.() || {};
    const owned = new Set((c.cosmetics || []).filter((x) => ctx.cosmetics?.isOwned?.(x.id)).map((x) => x.id));
    const cosmeticPool = chest.cosmetics ? { cosmetics: c.cosmetics || [], owned, pool, pityCfg: c.rewards?.pity || null, pity: s.cosmetics?.pity || 0, chestId, boostIds: festivalBoostIds() } : null;
    return rollChestReward(chest, { rng, cards, cosmetics, cosmeticPool, modifiers: mods(), newCardsBoost: newCardsBoost() });
  }

  /** Llegada de la actualización a esta partida: save.meta[startKey] (1.1.0: festivalAt; 2.0: update2At); partidas nuevas: su creación. */
  function festivalAt(key = content().rewards?.newCardsBoost?.startKey || 'festivalAt') { const s = ctx.store?.get?.() || {}; return Number(s.meta?.[key]) || Number(s.createdAt) || 0; }
  function boostActive(days) { const t0 = festivalAt(); return t0 > 0 && Date.now() - t0 < (Number(days) || 14) * 86400000; }
  /** Cartas nuevas (since) ×weightMult en cofres durante durationDays (rewards.newCardsBoost). */
  function newCardsBoost() {
    const b = content().rewards?.newCardsBoost;
    return b && boostActive(b.durationDays) ? { since: b.since || '1.1.0', weightMult: b.weightMult || 1.5 } : null;
  }
  /** Cosméticos del Festival sin conseguir pesan ×2 en su categoría/rareza durante 14 días (README §3). */
  function festivalBoostIds() {
    const b = content().rewards?.newCardsBoost;
    if (!b || !boostActive(b.durationDays)) return null;
    return new Set((content().cosmetics || []).filter((x) => x.since === (b.since || '1.1.0')).map((x) => x.id));
  }

  /** Recompensa tal y como se recibirá ahora (con el bonus del evento activo). → { reward, boosted, eventName } */
  function preview(reward) {
    const r = boostReward(reward, mods());
    const ev = (content().activeEvents || []).find((e) => e.modifiers && (e.modifiers.goldMult || e.modifiers.gemsMult || e.modifiers.xpMult));
    return { ...r, eventName: ev?.name || null };
  }

  return { grant, rollTable, rollChestContents, modifiers: mods, preview, randomCardOfRarity, newCardsBoost };
}
