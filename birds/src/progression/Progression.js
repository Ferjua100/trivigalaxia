// Progresión del jugador: monedas, gemas, experiencia (XP) y nivel, desbloqueo de pájaros,
// aspectos (skins), inventario de potenciadores y compras de la Tienda.
//
// Reglas importantes (para no contar dos veces lo que ya hace GameScene):
//  - GameScene YA suma las monedas de cada nivel (estrellas×10 + 20 primera vez + puntos/5000)
//    y desbloquea los pájaros de tipo {type:'level'}. Aquí NO se repite eso.
//  - Aquí se añaden: XP, gemas, desbloqueos por mundo/tienda, premios de logros, cofres, misiones.
//  - Los cambios de monedas hechos aquí emiten 'coins:changed' con source:'progression'.
//
// Esquema extra del guardado (claves nuevas que SaveManager conserva):
//  player.totalXp, player.gems
//  inventory: {hint, extraBird, shield, doubleCoins}
//  chests: {pending, list:[{id, type, source, t}]}
//  progression: {bestStars:{levelId:n}, worldsDone:[ids], bossesBeaten:[levelIds], perfectLevels, streak, levelWrong}

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { BIRDS, getBird } from '../data/birds.js';
import { getShopItem, getSkin, SKIN_ITEMS } from '../data/shop.js';
import { isWorldUnlocked, isWorldComplete } from '../ui/MapProgress.js';
import { Overlay } from '../scenes/OverlayScene.js';

// ---------------------------------------------------------------------------
// Curva de niveles (la misma que usa la insignia del Menú: MapProgress.xpForLevel)
// ---------------------------------------------------------------------------
export function xpForLevel(level) {
  return 100 + (Math.max(1, level) - 1) * 50;
}

/** Recompensa por subir al nivel `level` */
export function levelUpReward(level) {
  return {
    coins: 30 + level * 10,
    gems: level % 5 === 0 ? 5 : 1,
    chest: level % 3 === 0 ? (level % 6 === 0 ? 'gold' : 'wood') : null,
  };
}

/** XP que da cada acción */
export const XP = {
  correct: 5,
  fast: 2, // extra si se responde en menos de 3 s
  kill: 2,
  boss: 40,
  levelComplete: 15,
  newStar: 20, // por cada estrella NUEVA (mejora respecto al récord del nivel)
  world: 100,
};

let persistTimer = null;

/** Guarda con un pequeño retraso (para eventos muy frecuentes como bloques rotos) */
export function persistSoon() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    SaveManager.save();
  }, 400);
}

/** Asegura que las claves extra del guardado existen (el guardado puede haberse reiniciado) */
export function ensureSchema() {
  const s = SaveManager.get();
  const p = s.player;
  if (!Number.isFinite(p.gems)) p.gems = 0;
  if (!Number.isFinite(p.totalXp)) p.totalXp = 0;
  if (!Number.isFinite(p.level) || p.level < 1) p.level = 1;
  if (!Number.isFinite(p.xp) || p.xp < 0) p.xp = 0;
  if (!s.inventory || typeof s.inventory !== 'object') s.inventory = {};
  for (const k of ['hint', 'extraBird', 'shield', 'doubleCoins']) if (!Number.isFinite(s.inventory[k])) s.inventory[k] = 0;
  if (!s.chests || typeof s.chests !== 'object') s.chests = { pending: 0 };
  if (!Array.isArray(s.chests.list)) {
    // guardados antiguos solo tenían un contador: se convierten en cofres de madera
    const n = Math.max(0, Math.min(50, Number(s.chests.pending) || 0));
    s.chests.list = Array.from({ length: n }, (_, i) => ({ id: `c${Date.now()}_${i}`, type: 'wood', source: 'old', t: Date.now() }));
  }
  s.chests.pending = s.chests.list.length;
  if (!s.skins || !Array.isArray(s.skins.owned)) s.skins = { owned: [] };
  if (!s.birds.selectedSkin || typeof s.birds.selectedSkin !== 'object') s.birds.selectedSkin = {};
  if (!s.achievements.counters || typeof s.achievements.counters !== 'object') s.achievements.counters = {};
  if (!s.achievements.unlocked || typeof s.achievements.unlocked !== 'object') s.achievements.unlocked = {};
  if (!s.progression || typeof s.progression !== 'object') {
    // primera vez: se toma el progreso existente como punto de partida (sin premios retroactivos de XP)
    const best = {};
    for (const [id, lv] of Object.entries(s.progress.levels || {})) best[id] = (lv && lv.stars) || 0;
    s.progression = { bestStars: best, worldsDone: [], bossesBeaten: [], perfectLevels: 0, streak: 0, levelWrong: 0 };
  }
  const pr = s.progression;
  if (!pr.bestStars) pr.bestStars = {};
  if (!Array.isArray(pr.worldsDone)) pr.worldsDone = [];
  if (!Array.isArray(pr.bossesBeaten)) pr.bossesBeaten = [];
  for (const k of ['perfectLevels', 'streak', 'levelWrong']) if (!Number.isFinite(pr[k])) pr[k] = 0;
  return s;
}

/** Contadores generales (answers correctos, racha, gremlins…) en achievements.counters */
export function counters() {
  return ensureSchema().achievements.counters;
}

export function bumpCounter(key, n = 1) {
  const c = counters();
  c[key] = (c[key] || 0) + n;
  return c[key];
}

// ---------------------------------------------------------------------------
// Informe de la partida en curso (lo muestra VictoryScene)
// ---------------------------------------------------------------------------
function freshSession() {
  return { xp: 0, levelUps: [], chests: [], achievements: [], birds: [], bonusCoins: 0, gems: 0, xpStart: null };
}

const Progression = {
  session: freshSession(),
  lastReport: null,
  /** true mientras se procesa level:complete (los avisos los enseña la escena Victoria) */
  quiet: false,

  // ---- consultas -----------------------------------------------------------
  get coins() {
    return ensureSchema().player.coins;
  },
  get gems() {
    return ensureSchema().player.gems;
  },
  get level() {
    return ensureSchema().player.level;
  },
  get xp() {
    return ensureSchema().player.xp;
  },
  xpForLevel,

  /** Resumen para la interfaz */
  getSummary() {
    const s = ensureSchema();
    const need = xpForLevel(s.player.level);
    return {
      coins: s.player.coins,
      gems: s.player.gems,
      level: s.player.level,
      xp: s.player.xp,
      xpNeeded: need,
      xpFrac: Math.min(1, s.player.xp / need),
      totalXp: s.player.totalXp,
      birdsUnlocked: s.birds.unlocked.length,
      birdsTotal: BIRDS.length,
      skinsOwned: s.skins.owned.length,
      skinsTotal: SKIN_ITEMS.length,
      pendingChests: this.chestsApi ? this.chestsApi.count() : s.chests.list.length, // 4.0: inventario por categoría
      inventory: { ...s.inventory },
    };
  },

  // ---- monedas y gemas -----------------------------------------------------
  addCoins(n, reason = '') {
    if (!n) return;
    const s = ensureSchema();
    s.player.coins = Math.max(0, s.player.coins + n);
    if (n > 0) bumpCounter('coinsEarned', n);
    SaveManager.save();
    EventBus.emit('coins:changed', { coins: s.player.coins, delta: n, source: 'progression', reason });
  },

  addGems(n, reason = '') {
    if (!n) return;
    const s = ensureSchema();
    s.player.gems = Math.max(0, s.player.gems + n);
    if (n > 0) this.session.gems += n;
    SaveManager.save();
    EventBus.emit('gems:changed', { gems: s.player.gems, delta: n, reason });
  },

  canAfford(price) {
    if (!price) return true;
    const s = ensureSchema();
    return (price.coins || 0) <= s.player.coins && (price.gems || 0) <= s.player.gems;
  },

  /** Lo que falta para poder pagar {coins, gems} */
  missing(price) {
    const s = ensureSchema();
    return { coins: Math.max(0, (price.coins || 0) - s.player.coins), gems: Math.max(0, (price.gems || 0) - s.player.gems) };
  },

  spend(price) {
    if (!this.canAfford(price)) return false;
    if (price.coins) this.addCoins(-price.coins, 'spend');
    if (price.gems) this.addGems(-price.gems, 'spend');
    return true;
  },

  // ---- experiencia ---------------------------------------------------------
  /**
   * Suma XP y aplica subidas de nivel (con su recompensa). Devuelve los niveles alcanzados.
   */
  addXP(n, reason = '') {
    if (!n || n < 0) return [];
    const s = ensureSchema();
    const p = s.player;
    if (this.session.xpStart == null) this.session.xpStart = { level: p.level, xp: p.xp };
    p.xp += n;
    p.totalXp += n;
    this.session.xp += n;
    const ups = [];
    while (p.xp >= xpForLevel(p.level)) {
      p.xp -= xpForLevel(p.level);
      p.level += 1;
      ups.push(p.level);
    }
    persistSoon();
    EventBus.emit('xp:changed', { xp: p.xp, level: p.level, delta: n, reason });
    ups.forEach((lvl) => this.onLevelUp(lvl));
    return ups;
  },

  onLevelUp(level) {
    const r = levelUpReward(level);
    this.session.levelUps.push({ level, reward: r });
    this.addCoins(r.coins, 'levelup');
    this.addGems(r.gems, 'levelup');
    if (r.chest) this.grantChest(r.chest, 'levelup');
    SaveManager.save();
    EventBus.emit('player:levelup', { level, reward: r });
    if (!this.quiet) {
      const parts = [`+${r.coins} monedas`, `+${r.gems} ${r.gems === 1 ? 'gema' : 'gemas'}`];
      if (r.chest) parts.push(r.chest === 'gold' ? 'cofre dorado' : 'cofre');
      Overlay.notify({ kind: 'levelup', title: `¡Nivel ${level}!`, text: parts.join('  ·  '), icon: 'icon_medal' });
    }
  },

  /** Cofre ganado (lo guarda Chests; aquí solo se registra para el informe) */
  grantChest(type, source) {
    // import circular evitado: Chests se registra a sí mismo en Progression.chestsApi
    const chest = this.chestsApi ? this.chestsApi.add(type, source) : null;
    this.session.chests.push({ type, source, id: chest ? chest.id : null });
    return chest;
  },

  // ---- pájaros -------------------------------------------------------------
  isBirdUnlocked(id) {
    return ensureSchema().birds.unlocked.includes(id);
  },

  unlockBird(id, source = '') {
    const s = ensureSchema();
    if (s.birds.unlocked.includes(id)) return false;
    s.birds.unlocked.push(id);
    if (!s.birds.selectedSkin[id]) s.birds.selectedSkin[id] = 'default';
    SaveManager.save();
    this.session.birds.push(id);
    EventBus.emit('bird:unlocked', { id, source });
    if (!this.quiet) Overlay.notify({ kind: 'bird', title: '¡Nuevo pájaro!', text: getBird(id).name, icon: getBird(id).texture });
    return true;
  },

  /**
   * Pájaros de tipo {type:'world', value:N}: se consiguen al llegar al mundo N
   * (desbloquearlo con estrellas) o al completar el mundo N-1.
   */
  checkWorldBirds() {
    const got = [];
    for (const b of BIRDS) {
      if (!b.unlock || this.isBirdUnlocked(b.id)) continue;
      const w = Number(b.unlock.value);
      // INTEGRACIÓN 2.0: los pájaros nuevos se ganan al COMPLETAR un mundo (unlock.type 'worldComplete')
      if (b.unlock.type === 'worldComplete') {
        if (isWorldComplete(w) && this.unlockBird(b.id, 'world')) got.push(b.id);
        continue;
      }
      if (b.unlock.type !== 'world') continue;
      if (isWorldUnlocked(w) || (w > 1 && isWorldComplete(w - 1))) {
        if (this.unlockBird(b.id, 'world')) got.push(b.id);
      }
    }
    return got;
  },

  // ---- aspectos ------------------------------------------------------------
  ownsSkin(skinId) {
    return skinId === 'default' || ensureSchema().skins.owned.includes(skinId);
  },

  grantSkin(skinId) {
    const s = ensureSchema();
    if (s.skins.owned.includes(skinId)) return false;
    s.skins.owned.push(skinId);
    SaveManager.save();
    EventBus.emit('skin:owned', { skinId });
    return true;
  },

  equipSkin(birdId, skinId) {
    if (!this.ownsSkin(skinId)) return false;
    SaveManager.update((s) => {
      s.birds.selectedSkin = s.birds.selectedSkin || {};
      s.birds.selectedSkin[birdId] = skinId;
    });
    EventBus.emit('skin:changed', { birdId, skinId });
    return true;
  },

  /** Aspecto equipado de un pájaro (objeto de data/shop.js) o null si lleva el normal */
  getEquippedSkin(birdId) {
    const id = (ensureSchema().birds.selectedSkin || {})[birdId];
    if (!id || id === 'default') return null;
    return getSkin(id);
  },

  // ---- inventario ----------------------------------------------------------
  getInventory() {
    return { ...ensureSchema().inventory };
  },

  addItem(id, n = 1) {
    const s = ensureSchema();
    s.inventory[id] = (s.inventory[id] || 0) + n;
    SaveManager.save();
    EventBus.emit('inventory:changed', { id, count: s.inventory[id] });
  },

  /** Gasta una unidad de un potenciador. Devuelve true si había. */
  consumeItem(id) {
    const s = ensureSchema();
    if (!(s.inventory[id] > 0)) return false;
    s.inventory[id] -= 1;
    SaveManager.save();
    EventBus.emit('inventory:changed', { id, count: s.inventory[id] });
    EventBus.emit('powerup:used', { id });
    return true;
  },

  // ---- tienda --------------------------------------------------------------
  /**
   * Compra un artículo de data/shop.js. useAlt=true paga con el precio alternativo (gemas).
   * Devuelve {ok, reason:'owned'|'locked'|'afford'|'unknown', missing, chest}
   */
  buy(itemId, useAlt = false) {
    const item = getShopItem(itemId);
    if (!item) return { ok: false, reason: 'unknown' };
    const price = useAlt ? item.altPrice : item.price;
    if (!price) return { ok: false, reason: 'unknown' };
    if (item.type === 'bird' && this.isBirdUnlocked(item.birdId)) return { ok: false, reason: 'owned' };
    if (item.type === 'skin') {
      if (this.ownsSkin(item.id)) return { ok: false, reason: 'owned' };
      if (!this.isBirdUnlocked(item.birdId)) return { ok: false, reason: 'locked' };
    }
    if (!this.canAfford(price)) return { ok: false, reason: 'afford', missing: this.missing(price) };
    this.spend(price);
    let chest = null;
    if (item.type === 'bird') this.unlockBird(item.birdId, 'shop');
    else if (item.type === 'skin') {
      this.grantSkin(item.id);
      this.equipSkin(item.birdId, item.id);
    } else if (item.type === 'powerup') this.addItem(item.id, 1);
    else if (item.type === 'chest') chest = this.chestsApi ? this.chestsApi.add(item.chest, 'shop') : null;
    bumpCounter('purchases');
    SaveManager.save();
    EventBus.emit('shop:purchase', { itemId, type: item.type });
    return { ok: true, chest };
  },

  // ---- informe para Victoria ----------------------------------------------
  resetSession() {
    this.session = freshSession();
  },

  /** Informe del último nivel superado (lo rellena index.js en level:complete) */
  takeLevelReport() {
    return this.lastReport;
  },
};

export default Progression;
export { Progression };
