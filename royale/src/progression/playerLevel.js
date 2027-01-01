// Nivel de jugador: curva de XP y recompensas por nivel de progression.json → playerLevels.

/** Configuración de niveles con valores por defecto. */
export function levelConfig(content) {
  const pl = content?.progression?.playerLevels || {};
  const xp = Array.isArray(pl.xp) && pl.xp.length ? pl.xp : Array.from({ length: 29 }, (_, i) => 40 + i * 60);
  return { xp, maxLevel: pl.maxLevel || xp.length + 1, rewards: pl.rewards || [] };
}

/** XP necesaria para pasar de `level` a `level + 1` (0 si es el máximo). */
export function xpForLevel(level, cfg) {
  if (level >= cfg.maxLevel) return 0;
  return cfg.xp[level - 1] ?? cfg.xp[cfg.xp.length - 1] ?? 100;
}

/** Aplica XP: → { level, xp, gained: [niveles alcanzados] }. En el nivel máximo la XP se queda a 0. */
export function applyXp(level, xp, amount, cfg) {
  let lv = Math.max(1, level || 1); let x = Math.max(0, (xp || 0) + Math.max(0, amount || 0));
  const gained = [];
  while (lv < cfg.maxLevel) {
    const need = xpForLevel(lv, cfg);
    if (x < need) break;
    x -= need; lv++; gained.push(lv);
  }
  if (lv >= cfg.maxLevel) x = 0;
  return { level: lv, xp: x, gained };
}

/** XP total acumulada desde el nivel 1. */
export function totalXp(level, xp, cfg) {
  let t = xp || 0;
  for (let l = 1; l < level; l++) t += xpForLevel(l, cfg);
  return t;
}

/** Recompensa (genérica) del nivel indicado o null. */
export function levelReward(level, cfg) {
  const r = cfg.rewards.find((x) => x.level === level);
  if (!r) return null;
  const { level: _l, ...reward } = r;
  return reward;
}

export function createPlayerLevel(ctx) {
  const cfg = () => levelConfig(ctx.content);
  const prof = () => ctx.store.get().profile || { level: 1, xp: 0 };

  function level() { return prof().level || 1; }
  function xp() { return prof().xp || 0; }
  function xpToNext() { return xpForLevel(level(), cfg()); }
  function isMax() { return level() >= cfg().maxLevel; }
  function progress() { const need = xpToNext(); return need ? Math.min(1, xp() / need) : 1; }

  /** Suma XP; sube de nivel las veces necesarias, concede las recompensas y emite player:levelUp. → [{level, reward}] */
  function addXp(n) {
    const amount = Math.round(Number(n) || 0);
    if (amount <= 0) return [];
    const c = cfg();
    const r = applyXp(level(), xp(), amount, c);
    ctx.store.update((s) => { s.profile ||= {}; s.profile.level = r.level; s.profile.xp = r.xp; });
    const ups = [];
    for (const lv of r.gained) {
      const reward = levelReward(lv, c);
      let summary = null;
      if (reward) { try { summary = ctx.rewards?.grant?.(reward, `level:${lv}`) || null; } catch (e) { console.warn('[playerLevel] recompensa', e); } }
      ups.push({ level: lv, reward, summary });
      ctx.bus?.emit?.('player:levelUp', { level: lv, reward, summary });
    }
    if (ups.length) {
      try { ctx.audio?.play?.('levelUp'); } catch { /* sin audio */ }
      try { ctx.ui?.toast?.show?.(`¡Has subido al nivel ${r.level}!`, { icon: '⭐', type: 'reward', duration: 3200 }); } catch { /* sin UI */ }
    }
    return ups;
  }

  return { level, xp, xpToNext, addXp, isMax, progress, maxLevel: () => cfg().maxLevel, rewardFor: (lv) => levelReward(lv, cfg()), totalXp: () => totalXp(level(), xp(), cfg()) };
}
