// Sistema de cartas: colección, niveles, fragmentos (shards) y mejoras.
// La lógica pura (escalado, costes, XP) se exporta aparte para poder probarla sin DOM.
import { RARITIES, isExclusiveCard } from '../core/util.js';

export const DEFAULT_CARD_LEVELS = { max: 12, statMultiplier: 1.1, upgrade: {}, xpPerUpgrade: [], rarityXpMult: {}, duplicateShardsOnUnlock: 0 };

/** Nivel máximo de carta del contenido (progression.cardLevels.max; 12 desde la ampliación de niveles). */
export const cardMaxLevel = (content) => Number(content?.progression?.cardLevels?.max) || DEFAULT_CARD_LEVELS.max;

export function cardLevelsConfig(content) {
  return { ...DEFAULT_CARD_LEVELS, ...(content?.progression?.cardLevels || {}) };
}

/** Multiplicador de estadística para un nivel: statMultiplier^(level-1). */
export function levelMultiplier(level, cfg = DEFAULT_CARD_LEVELS) {
  const lv = Math.max(1, Math.min(cfg.max || DEFAULT_CARD_LEVELS.max, Math.floor(level || 1)));
  return Math.pow(cfg.statMultiplier || 1, lv - 1);
}

/** Devuelve una copia de def.stats con hp, damage y spell.damage escalados al nivel. */
export function scaleStats(def, level, cfg = DEFAULT_CARD_LEVELS) {
  const base = def?.stats || {};
  const m = levelMultiplier(level, cfg);
  const out = { ...base };
  if (typeof base.hp === 'number') out.hp = Math.round(base.hp * m);
  if (typeof base.damage === 'number') out.damage = Math.round(base.damage * m);
  if (base.spell && typeof base.spell === 'object') {
    out.spell = { ...base.spell };
    if (typeof base.spell.damage === 'number') out.spell.damage = Math.round(base.spell.damage * m);
  }
  return out;
}

/** Coste para subir del nivel `level` al siguiente, o null si ya está al máximo / sin datos. */
export function upgradeCostFor(rarity, level, cfg = DEFAULT_CARD_LEVELS) {
  const max = cfg.max || DEFAULT_CARD_LEVELS.max;
  if (level >= max) return null;
  const table = cfg.upgrade?.[rarity] || cfg.upgrade?.common;
  if (!table) return null;
  const i = Math.max(0, level - 1);
  const shards = table.shards?.[i]; const gold = table.gold?.[i];
  if (shards == null || gold == null) return null;
  return { shards, gold };
}

/** XP de jugador al alcanzar `newLevel` con una carta de rareza dada. */
export function upgradeXp(rarity, newLevel, cfg = DEFAULT_CARD_LEVELS) {
  const arr = cfg.xpPerUpgrade || [];
  const base = arr[Math.max(0, Math.min(arr.length - 1, newLevel - 2))] ?? 0;
  const mult = cfg.rarityXpMult?.[rarity] ?? 1;
  return Math.round(base * mult);
}

/**
 * Estado de mejora (para UI y para upgrade()).
 * → { ok, reason: null|'locked'|'max'|'shards'|'gold', cost, shards, needShards, missingShards, missingGold }
 */
export function upgradeCheck({ owned, level, shards, rarity, gold }, cfg = DEFAULT_CARD_LEVELS) {
  if (!owned) return { ok: false, reason: 'locked', cost: null };
  const cost = upgradeCostFor(rarity, level, cfg);
  if (!cost) return { ok: false, reason: 'max', cost: null, shards };
  const missingShards = Math.max(0, cost.shards - (shards || 0));
  const missingGold = Math.max(0, cost.gold - (gold || 0));
  const reason = missingShards > 0 ? 'shards' : missingGold > 0 ? 'gold' : null;
  return { ok: !reason, reason, cost, shards, needShards: cost.shards, missingShards, missingGold };
}

export const RARITY_RANK = Object.fromEntries(RARITIES.map((r, i) => [r, i]));

export function createCardSystem(ctx) {
  const cfg = () => cardLevelsConfig(ctx.content);
  const content = () => ctx.content || {};
  const save = () => ctx.store.get();
  const emit = (e, p) => ctx.bus?.emit?.(e, p);

  function def(id) { return content().cardsById?.[id] || null; }
  function all() { return content().cards || []; }
  function state(id) { return save().cards?.[id] || null; }
  function isOwned(id) { return !!state(id); }
  function level(id) { return state(id)?.level || 1; }

  /**
   * Nivel inicial de una carta NUEVA de una expansión (def.since): para quien ya iba por la mitad del juego, empieza cerca
   * del nivel de su mazo (media de sus 8 mejores cartas − 1), así probarla no es un castigo. Un jugador nuevo (todo a
   * nivel 1) no nota nada. Las cartas de siempre empiezan a nivel 1, como antes.
   */
  function catchUpLevel(d) {
    if (!d?.since) return 1;
    const levels = Object.entries(save().cards || {}).filter(([cid]) => cid !== d.id && def(cid)).map(([, c]) => Number(c?.level) || 1).sort((a, b) => b - a).slice(0, 8);
    if (levels.length < 4) return 1;
    const avg = levels.reduce((n, v) => n + v, 0) / levels.length;
    return Math.max(1, Math.min(maxLevel() - 1, Math.floor(avg) - 1));
  }

  function unlock(id, { shards = 0 } = {}) {
    const d = def(id);
    if (!d || isOwned(id)) return false;
    const extra = cfg().duplicateShardsOnUnlock || 0;
    const startLevel = catchUpLevel(d);
    ctx.store.update((s) => {
      s.cards = s.cards || {};
      s.cards[id] = { level: startLevel, shards: Math.max(0, shards + extra), obtainedAt: Date.now(), skin: null };
    });
    emit('card:unlocked', { cardId: id, rarity: d.rarity });
    return true;
  }

  /** Añade fragmentos. Si la carta no se tenía, se desbloquea (y conserva todos los fragmentos). */
  function addShards(id, n = 0) {
    if (!def(id)) return { newCard: false };
    const amount = Math.max(0, Math.floor(n));
    if (!isOwned(id)) { unlock(id, { shards: amount }); return { newCard: true }; }
    if (amount) ctx.store.update((s) => { s.cards[id].shards = (s.cards[id].shards || 0) + amount; });
    return { newCard: false };
  }

  function upgradeCost(id) {
    const d = def(id); if (!d) return null;
    return upgradeCostFor(d.rarity, level(id), cfg());
  }

  function upgradeStatus(id) {
    const d = def(id); const st = state(id);
    const gold = ctx.wallet?.get?.().gold ?? save().wallet?.gold ?? 0;
    return upgradeCheck({ owned: !!st, level: st?.level || 1, shards: st?.shards || 0, rarity: d?.rarity || 'common', gold }, cfg());
  }

  function canUpgrade(id) { return upgradeStatus(id).ok; }

  function upgrade(id) {
    const d = def(id);
    const status = upgradeStatus(id);
    if (!d || !status.ok) return false;
    const { cost } = status;
    const paid = ctx.wallet ? ctx.wallet.spend({ gold: cost.gold }, `upgrade:${id}`) : true;
    if (!paid) return false;
    let newLevel = 1;
    ctx.store.update((s) => {
      const c = s.cards[id];
      c.shards = Math.max(0, (c.shards || 0) - cost.shards);
      c.level = (c.level || 1) + 1;
      newLevel = c.level;
      s.stats = s.stats || {};
      s.stats.cardsUpgraded = (s.stats.cardsUpgraded || 0) + 1;
    });
    emit('card:upgraded', { cardId: id, level: newLevel, rarity: d.rarity });
    const xp = upgradeXp(d.rarity, newLevel, cfg());
    if (xp > 0) ctx.player?.addXp?.(xp);
    return true;
  }

  function statsAt(id, lv) {
    const d = def(id); if (!d) return null;
    return scaleStats(d, lv ?? level(id), cfg());
  }

  function maxLevel() { return cfg().max || DEFAULT_CARD_LEVELS.max; }

  function collectionProgress() {
    const byRarity = Object.fromEntries(RARITIES.map((r) => [r, { owned: 0, total: 0 }]));
    let owned = 0;
    for (const c of all()) {
      const b = byRarity[c.rarity] || (byRarity[c.rarity] = { owned: 0, total: 0 });
      b.total++;
      if (isOwned(c.id)) { b.owned++; owned++; }
    }
    return { owned, total: all().length, byRarity };
  }

  /**
   * Cartas disponibles en recompensas: las de arenas desbloqueadas (hasta arenaId si se indica) y las exclusivas del Camino
   * Online que ya se tienen (3.3).
   */
  function unlockedAvailable(arenaId) {
    const byId = content().arenasById || {};
    const unlocked = new Set(save().arenas?.unlocked || []);
    const maxOrder = arenaId && byId[arenaId] ? byId[arenaId].order : Infinity;
    return all().filter((c) => {
      // 3.3: una exclusiva del Camino Online solo entra en cofres/tienda/recompensas cuando el jugador ya la tiene.
      if (isExclusiveCard(c)) return isOwned(c.id);
      if (!c.unlockArena) return true;
      const a = byId[c.unlockArena];
      if (!a) return true;
      if (!unlocked.has(a.id)) return false;
      return (a.order ?? 0) <= maxOrder;
    });
  }

  function ownedIds() { return all().filter((c) => isOwned(c.id)).map((c) => c.id); }
  function upgradableIds() { return ownedIds().filter((id) => canUpgrade(id)); }
  /** Cartas a las que ya les sobran fragmentos (aunque falte oro). */
  function readyShardsIds() {
    return ownedIds().filter((id) => { const c = upgradeCost(id); return c && (state(id)?.shards || 0) >= c.shards; });
  }

  return {
    def, all, isOwned, state, level, unlock, addShards, upgradeCost, upgradeStatus, canUpgrade, upgrade,
    statsAt, maxLevel, collectionProgress, unlockedAvailable, ownedIds, upgradableIds, readyShardsIds,
  };
}
