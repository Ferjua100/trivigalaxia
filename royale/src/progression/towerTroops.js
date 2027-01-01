// Sistema de tropas de torre (ctx.towerTroops). Partida: save.towerTroops = { selected, levels: { [id]: nivel }, best }.
// - Una tropa se consigue (nivel 1) al llegar a su arena (unlockArena) → evento towerTroop:unlocked.
// - El nivel de la tropa ELEGIDA es el nivel de las 3 torres en combate.
// - Mejorar cuesta solo oro (ctx.wallet.spend) y tiene un tope según el nivel de jugador (troopLevelCap).
import {
  troopList, troopDef, defaultTroopId, troopMaxLevel, troopLevelCap, troopUpgradeCost, troopTowerStats, troopUnlockOrder,
  legacyTowerLevel, ladderTowerRange,
} from '../battle/towerTroops.js';

export function createTowerTroops(ctx) {
  const content = () => ctx.content || {};
  const save = () => ctx.store.get();
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const data = () => save().towerTroops || { selected: defaultTroopId(content()), levels: {} };

  const list = () => troopList(content());
  const def = (id) => troopDef(content(), id);
  const owned = () => list().filter((t) => (data().levels?.[t.id] || 0) > 0).map((t) => t.id);
  const isOwned = (id) => (data().levels?.[id] || 0) > 0;
  /** Nivel de una tropa (0 si no se tiene). Sin id: la elegida. */
  const level = (id = selected()) => Math.max(0, Math.round(Number(data().levels?.[id]) || 0));
  function selected() {
    const s = data().selected;
    return s && def(s) && isOwned(s) ? s : (owned()[0] || defaultTroopId(content()));
  }
  /** Nivel de las 3 torres en combate (= nivel de la tropa elegida). */
  const towerLevel = () => Math.max(1, level(selected()));
  const maxLevel = () => troopMaxLevel(content());
  const playerLevel = () => { try { return ctx.player?.level?.() || save().profile?.level || 1; } catch { return save().profile?.level || 1; } };
  /** Tope de nivel actual (según el nivel de jugador) y nivel de jugador que hace falta para el siguiente tope. */
  const levelCap = () => troopLevelCap(content(), playerLevel());
  function nextCapAt() {
    const cap = levelCap();
    if (cap >= maxLevel()) return null;
    for (let pl = playerLevel() + 1; pl <= 60; pl++) if (troopLevelCap(content(), pl) > cap) return pl;
    return null;
  }
  /** Orden de arena en la que se desbloquea y su arena. */
  const unlockArena = (id) => { const t = def(id); const a = content().arenasById?.[t?.unlockArena]; return a || null; };
  const unlockOrder = (id) => troopUnlockOrder(content(), def(id));
  /** ¿Ya se ha llegado a su arena? (aunque aún no se haya sincronizado). */
  const isUnlocked = (id) => isOwned(id) || (() => { const a = unlockArena(id); return !a || (save().arenas?.unlocked || []).includes(a.id); })();

  const upgradeCost = (id = selected()) => (isOwned(id) ? troopUpgradeCost(def(id), level(id), maxLevel()) : null);
  /** → { ok, reason: null|'locked'|'max'|'cap'|'gold', cost, missing, cap, nextCapAt } */
  function canUpgrade(id = selected()) {
    const cap = levelCap();
    const base = { cost: upgradeCost(id), cap, nextCapAt: nextCapAt(), missing: 0 };
    if (!def(id) || !isOwned(id)) return { ...base, ok: false, reason: 'locked' };
    if (level(id) >= maxLevel() || base.cost == null) return { ...base, ok: false, reason: 'max' };
    if (level(id) >= cap) return { ...base, ok: false, reason: 'cap' };
    const gold = ctx.wallet?.get?.().gold ?? save().wallet?.gold ?? 0;
    if (gold < base.cost) return { ...base, ok: false, reason: 'gold', missing: base.cost - gold };
    return { ...base, ok: true, reason: null };
  }

  /** Sube un nivel la tropa (cobra el oro). → { ok, level, cost, reason, towers: bool (si sube las torres) } */
  function upgrade(id = selected()) {
    const chk = canUpgrade(id);
    if (!chk.ok) return { ok: false, reason: chk.reason, cost: chk.cost, missing: chk.missing, level: level(id) };
    if (!ctx.wallet.spend({ gold: chk.cost }, `towerTroop:${id}`)) return { ok: false, reason: 'gold', cost: chk.cost, level: level(id) };
    const next = level(id) + 1;
    ctx.store.update((s) => {
      s.towerTroops ||= { selected: id, levels: {} };
      s.towerTroops.levels ||= {};
      s.towerTroops.levels[id] = next;
      s.towerTroops.best = Math.max(Number(s.towerTroops.best) || 0, next);
      s.stats ||= {};
      s.stats.towerUpgrades = (s.stats.towerUpgrades || 0) + 1;
    });
    const towers = id === selected();
    emit('towerTroop:upgraded', { id, level: next, towers, cost: chk.cost });
    return { ok: true, level: next, cost: chk.cost, towers, reason: null };
  }

  /** Elige la tropa que defenderá tus torres. → bool */
  function select(id) {
    if (!def(id) || !isOwned(id)) return false;
    if (id === data().selected) return true;
    const before = towerLevel();
    ctx.store.update((s) => { s.towerTroops ||= { levels: {} }; s.towerTroops.selected = id; });
    emit('towerTroop:selected', { id, level: level(id), before });
    return true;
  }

  /** Da (nivel 1) las tropas de las arenas alcanzadas. → [ids nuevos] */
  function syncUnlocks({ silent = false } = {}) {
    const reached = new Set(save().arenas?.unlocked || []);
    const fresh = list().filter((t) => !isOwned(t.id) && (!t.unlockArena || reached.has(t.unlockArena) || unlockOrder(t.id) <= 1)).map((t) => t.id);
    if (!fresh.length) return [];
    ctx.store.update((s) => {
      s.towerTroops ||= { selected: defaultTroopId(content()), levels: {} };
      s.towerTroops.levels ||= {};
      for (const id of fresh) s.towerTroops.levels[id] = Math.max(1, s.towerTroops.levels[id] || 0);
      if (!s.towerTroops.selected) s.towerTroops.selected = fresh[0];
      // «Nuevas sin ver»: insignia en el Inicio y aviso aunque el evento se pierda (p. ej. al cargar una partida
      // antigua, la sincronización de app:ready ocurre antes de que existan los avisos). Se limpia al abrir la pantalla.
      const unseen = new Set(Array.isArray(s.towerTroops.unseen) ? s.towerTroops.unseen : []);
      for (const id of fresh) if (!(silent || unlockOrder(id) <= 1)) unseen.add(id);
      if (unseen.size) s.towerTroops.unseen = [...unseen]; else delete s.towerTroops.unseen;
    });
    for (const id of fresh) emit('towerTroop:unlocked', { id, silent: silent || unlockOrder(id) <= 1 });
    return fresh;
  }

  /** Tropas conseguidas que el jugador aún no ha visto en la pantalla Tropa de torre. */
  const unseen = () => (Array.isArray(data().unseen) ? data().unseen : []).filter((id) => def(id) && isOwned(id));
  /** Marca como vistas todas (al abrir la pantalla). */
  function markSeen() {
    if (!Array.isArray(save().towerTroops?.unseen)) return;
    ctx.store.update((s) => { if (s.towerTroops) delete s.towerTroops.unseen; });
  }

  /** Niveles [mín, máx] de las torres de tus rivales de la Subida de trofeos si tus torres son nivel `lvl`. */
  const rivalTowerRange = (lvl = towerLevel()) => ladderTowerRange(Math.max(1, lvl), legacyTowerLevel(playerLevel(), content().progression?.towers?.scaling || {}), maxLevel());

  /** Estadísticas de UNA torre lateral con esa tropa (nivel por defecto: el suyo; si no se tiene, 1). */
  const stats = (id = selected(), lvl = null) => troopTowerStats(content(), def(id), lvl ?? Math.max(1, level(id)));

  ctx.bus?.on?.('app:ready', () => syncUnlocks());
  ctx.bus?.on?.('arena:unlocked', () => syncUnlocks());

  return {
    list, def, owned, isOwned, isUnlocked, selected, select, level, towerLevel, maxLevel, levelCap, nextCapAt,
    upgradeCost, canUpgrade, upgrade, syncUnlocks, stats, unlockArena, unlockOrder, unseen, markSeen, rivalTowerRange,
  };
}
