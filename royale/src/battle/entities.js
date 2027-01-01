// Fábricas de entidades de combate (unidades, edificios, torres, jefes, proyectiles). Lógica pura.
import { TOWER_POS } from './arenaLayout.js';
import { applyTroopToTower } from './towerTroops.js';
import { M } from './detMath.js';

export const SPEED_TILES = { slow: 0.75, medium: 1.0, fast: 1.5, veryFast: 2.0 };
export const speedOf = (s) => (typeof s === 'number' ? s : SPEED_TILES[s] ?? 1);
export const PROJECTILE_SPEED = { arrow: 14, fireball: 9, magic: 10, ice: 11, laser: 30, rock: 10, heal: 10, cannon: 12, boss: 9 };

export function levelMult(level = 1, mult = 1.1) { return M.pow(mult, Math.max(0, (level || 1) - 1)); }

// Escala hp/damage/spell.damage según el nivel (misma fórmula que cardSystem.statsAt).
export function scaledStats(def, level = 1, statMultiplier = 1.1) {
  const s = { ...(def.stats || {}) };
  const m = levelMult(level, statMultiplier);
  if (s.hp) s.hp = Math.round(s.hp * m);
  if (s.damage) s.damage = Math.round(s.damage * m);
  if (s.spell) s.spell = { ...s.spell, damage: Math.round((s.spell.damage || 0) * m) };
  return s;
}

let nextIdFallback = 1;

// Crea una tropa o edificio desde una definición de carta/enemigo.
export function createUnit(def, side, x, y, { id, level = 1, statMultiplier = 1.1, buff = null, hpMult = 1, deploy = true, isClone = false } = {}) {
  const st = scaledStats(def, level, statMultiplier);
  const bm = buff?.statMult || 1;
  const isBuilding = def.type === 'building';
  const air = def.movement === 'air';
  const hp = Math.max(1, Math.round((st.hp || 100) * bm * hpMult));
  const unit = {
    id: id ?? nextIdFallback++, kind: isBuilding ? 'building' : 'unit', side, defId: def.id, def,
    name: def.name || def.id, emoji: def.emoji || '❔', color: def.color || '#888',
    x, y, px: x, py: y, vx: 0, vy: 0,
    radius: st.radius ?? 0.45, mass: isBuilding ? 999 : (st.mass ?? 4),
    hp, maxHp: hp, shield: 0,
    damage: Math.round((st.damage || 0) * bm), baseDamage: Math.round((st.damage || 0) * bm),
    hitSpeed: st.hitSpeed || 1.2, speed: isBuilding ? 0 : speedOf(st.speed ?? 'medium'),
    range: st.range ?? 1, sightRange: Math.max(st.sightRange ?? 5.5, st.range ?? 1),
    splashRadius: st.splashRadius || 0, projectile: st.projectile || null,
    targets: Array.isArray(def.targets) && def.targets.length ? def.targets : ['ground'],
    air, isBuilding, lifetime: isBuilding ? (st.lifetime || 30) : 0, age: 0,
    deployTimer: deploy ? (st.deployTime ?? 1) : 0, deployTotal: deploy ? (st.deployTime ?? 1) : 0,
    attackCd: 0, targetId: null, retargetIn: 0, level, buffed: bm > 1, powered: bm > 1,
    statuses: {}, ab: {}, abilities: def.abilities || [], alive: true,
    facing: side === 0 ? -1 : 1, dirX: 1, attackAnim: 0, hitFlash: 0, moving: false,
    active: def.activeAbility ? { def: def.activeAbility, cd: (def.activeAbility.cooldown || 15) * 0.5 } : null,
    isClone, dmgMult: 1, speedMult: 1, auraSpeed: 0, auraDamage: 0, auraSlow: 0,
    buffMult: bm, token: !!def.token,
  };
  return unit;
}

// Torres: type 'king' | 'left' | 'right'. troop = tropa de torre (content/tower_troops.json) para las laterales.
export function createTower(side, type, towerDefs = {}, { id, level = 1, statMultiplier = 1.07, hpMult = 1, troop = null } = {}) {
  const base = type === 'king' ? (towerDefs.king || { hp: 2400, damage: 90, hitSpeed: 1, range: 7, radius: 1.6 })
    : (towerDefs.princess || { hp: 1400, damage: 55, hitSpeed: 0.8, range: 7.5, radius: 1.2 });
  const m = levelMult(level, statMultiplier);
  const pos = TOWER_POS[side][type];
  const hp = Math.round(base.hp * m * hpMult);
  const tower = {
    id: id ?? nextIdFallback++, kind: 'tower', towerType: type, side, defId: `tower_${type}`,
    name: type === 'king' ? 'Torre del Rey' : 'Torre Princesa', emoji: type === 'king' ? '👑' : '🏰',
    x: pos.x, y: pos.y, px: pos.x, py: pos.y, vx: 0, vy: 0,
    radius: base.radius ?? (type === 'king' ? 1.6 : 1.2), mass: 9999,
    hp, maxHp: hp, shield: 0, damage: Math.round(base.damage * m), baseDamage: Math.round(base.damage * m),
    hitSpeed: base.hitSpeed || 1, speed: 0, range: base.range || 7, sightRange: base.range || 7,
    splashRadius: 0, projectile: type === 'king' ? 'cannon' : 'arrow', targets: ['ground', 'air'],
    air: false, isBuilding: true, lifetime: 0, age: 0, deployTimer: 0, deployTotal: 0,
    attackCd: 0, targetId: null, retargetIn: 0, level, statuses: {}, ab: {}, abilities: [], alive: true,
    active: null, kingActive: type !== 'king', facing: 1, dirX: 1, attackAnim: 0, hitFlash: 0,
    dmgMult: 1, speedMult: 1, auraSpeed: 0, auraDamage: 0, auraSlow: 0,
  };
  if (troop && type !== 'king') applyTroopToTower(tower, troop);
  return tower;
}

// Jefe: sustituye a la torre del rey del rival. Usa los campos del bosses.json.
export function createBoss(def, side, x, y, { id, hpMult = 1, level = 1, statMultiplier = 1.1, mobile = false } = {}) {
  const m = levelMult(level, statMultiplier);
  const hp = Math.round((def.hp || 5000) * hpMult * m);
  return {
    id: id ?? nextIdFallback++, kind: 'boss', side, defId: def.id, def, name: def.name || def.id,
    emoji: def.emoji || '👹', color: def.color || '#c62828',
    x, y, px: x, py: y, vx: 0, vy: 0, homeX: x, homeY: y, leash: mobile ? Infinity : 4.5, mobile,
    radius: def.radius || 1.5, mass: 999, hp, maxHp: hp, shield: 0,
    damage: Math.round((def.damage || 150) * m), baseDamage: Math.round((def.damage || 150) * m),
    hitSpeed: def.hitSpeed || 1.5, speed: speedOf(def.speed ?? 'slow'),
    range: def.range || 1.5, sightRange: Math.max(6, (def.range || 1.5) + 4),
    splashRadius: def.splashRadius || 0, projectile: (def.range || 1.5) > 2.5 ? (def.projectile || 'boss') : null,
    targets: def.targets || ['ground'], air: false, isBuilding: false, lifetime: 0, age: 0,
    deployTimer: 0, deployTotal: 0, attackCd: 1, targetId: null, retargetIn: 0, level,
    statuses: {}, ab: {}, abilities: def.abilities || [], alive: true, active: null,
    facing: 1, dirX: 1, attackAnim: 0, hitFlash: 0, isBoss: true, shieldPct: 0, shieldT: 0,
    dmgMult: 1, speedMult: 1, auraSpeed: 0, auraDamage: 0, auraSlow: 0,
  };
}

export function createProjectile({ id, kind, side, from, target, x, y, tx, ty, speed, damage, splash = 0, onHit = null, air = false, homing = true, sourceDefId = null }) {
  return { id, kind: kind || 'arrow', side, sourceId: from?.id ?? null, sourceDefId, targetId: target?.id ?? null,
    x, y, px: x, py: y, sx: x, sy: y, tx, ty, speed: speed || PROJECTILE_SPEED[kind] || 10, damage, splash, onHit, homing, air, alive: true, t: 0 };
}
