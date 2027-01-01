// Tropas de torre (content/tower_troops.json): el personaje que defiende las dos torres laterales.
// La torre del rey no cambia; el nivel de las 3 torres = nivel de la tropa elegida. Lógica pura y testeable
// (la usan el motor, battleSetup, la IA, el sistema ctx.towerTroops y las pantallas).
import { createRng } from '../core/rng.js';
import { M } from './detMath.js';

export const DEFAULT_TROOP_ID = 'arquera_vigia';
export const DEFAULT_LEVEL_CAP = { base: 2, playerLevelsPerLevel: 3 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Lista de tropas (ordenada) y búsqueda por id. */
export const troopList = (content) => content?.towerTroops || [];
export const troopDef = (content, id) => content?.towerTroopsById?.[id] || troopList(content).find((t) => t.id === id) || null;
export const defaultTroopId = (content) => content?.towerTroopsConfig?.default || troopList(content)[0]?.id || DEFAULT_TROOP_ID;
export const DEFAULT_TROOP_MAX_LEVEL = 12;
export const troopMaxLevel = (content) => content?.towerTroopsConfig?.maxLevel || content?.progression?.towers?.scaling?.maxLevel || DEFAULT_TROOP_MAX_LEVEL;

/** Orden de la arena en la que se desbloquea una tropa (1 = desde el principio). */
export function troopUnlockOrder(content, troop) {
  if (!troop) return 99;
  if (typeof troop.unlockArena === 'number') return troop.unlockArena;
  return content?.arenasById?.[troop.unlockArena]?.order ?? (troop.unlockArena ? 99 : 1);
}
/** Tropas desbloqueadas al llegar a una arena (objeto arena, id u orden). */
export function troopsUpToArena(content, arena) {
  const order = typeof arena === 'number' ? arena : (typeof arena === 'string' ? content?.arenasById?.[arena]?.order : arena?.order) ?? 1;
  return troopList(content).filter((t) => troopUnlockOrder(content, t) <= order);
}

/**
 * Tope de nivel de la tropa según el nivel de jugador (para que el reto sea justo: nadie se adelanta demasiado a sus
 * rivales). cap = min(máx., base + floor((nivelJugador − 1) / playerLevelsPerLevel)) → nivel 1-3: 2, 4-6: 3 … 25-27: 10, 28-30: 11, 31+: 12.
 */
export function troopLevelCap(content, playerLevel = 1) {
  const cfg = { ...DEFAULT_LEVEL_CAP, ...(content?.towerTroopsConfig?.levelCap || {}) };
  return clamp(cfg.base + Math.floor((Math.max(1, playerLevel) - 1) / Math.max(1, cfg.playerLevelsPerLevel)), 1, troopMaxLevel(content));
}

/** Nivel automático de las torres antes de las tropas (schema ≤ 3): 1 nivel cada N niveles de jugador. */
export function legacyTowerLevel(playerLevel = 1, scaling = {}) {
  return Math.min(scaling.maxLevel || DEFAULT_TROOP_MAX_LEVEL, 1 + Math.floor((Math.max(1, Number(playerLevel) || 1) - 1) / (scaling.playerLevelsPerTowerLevel || 3)));
}

/**
 * Nivel de torres de un rival de la Subida de trofeos. Se empareja con el nivel REAL de tus torres (tropa elegida, ±1):
 * el nivel «esperado» para tu nivel de jugador (expected, el automático de antes) solo lo empuja un poco, así que una
 * tropa nueva de nivel bajo no es una trampa (el rival trae como mucho +1) y mejorarla por encima de lo normal da
 * algo de ventaja (el rival trae como poco −1). skill 0..1 sube un poco el nivel; jitter en [−0.3, 0.3].
 */
export const LADDER_EXPECTED_PULL = 0.3;
export function ladderTowerLevel(towerLevel = 1, expected = null, skill = 0.5, jitter = 0, maxLevel = Infinity) {
  const p = Math.max(1, Math.round(Number(towerLevel) || 1));
  const top = Math.max(1, Number(maxLevel) || Infinity);
  const e = Math.max(1, Number(expected) || p);
  const target = p + (e - p) * LADDER_EXPECTED_PULL + (-0.4 + clamp(Number(skill) || 0, 0, 1)) + clamp(jitter, -0.3, 0.3);
  return clamp(Math.round(target), Math.min(top, Math.max(1, p - 1)), Math.min(top, p + 1));
}
/** Niveles posibles [mín, máx] de las torres del rival de la Subida de trofeos (para avisar en la interfaz; maxLevel = tope de la tropa). */
export function ladderTowerRange(towerLevel = 1, expected = null, maxLevel = Infinity) {
  return [ladderTowerLevel(towerLevel, expected, 0, -0.3, maxLevel), ladderTowerLevel(towerLevel, expected, 1, 0.3, maxLevel)];
}

/** Oro para subir la tropa del nivel `level` al siguiente (null si ya está al máximo). */
export function troopUpgradeCost(troop, level = 1, maxLevel = DEFAULT_TROOP_MAX_LEVEL) {
  if (!troop || level >= maxLevel) return null;
  const table = troop.upgradeGold || [];
  const v = table[level - 1];
  return Number.isFinite(v) ? v : null;
}

/** Multiplicador de nivel de las torres (mismo que usa el motor: progression.towers.scaling.statMultiplier). */
export const towerStatMult = (content) => content?.progression?.towers?.scaling?.statMultiplier || 1.07;

/**
 * Estadísticas de UNA torre lateral con esta tropa y nivel (para la interfaz y los tests). La torre del rey no usa tropa.
 * → { hp, damage, hitSpeed, range, dps, splashRadius, targets, air, targetsCount }
 */
export function troopTowerStats(content, troop, level = 1) {
  const base = content?.progression?.towers?.princess || { hp: 1400, damage: 55, hitSpeed: 0.8, range: 7.5 };
  const m = M.pow(towerStatMult(content), Math.max(0, level - 1));
  const st = troop?.stats || {};
  // Mismo redondeo que el motor (entities.createTower + applyTroopToTower): primero el nivel, luego la tropa.
  const hp = Math.max(1, Math.round(Math.round(base.hp * m) * (st.hpMult ?? 1)));
  const damage = Math.max(1, Math.round(Math.round(base.damage * m) * (st.damageMult ?? 1)));
  const hitSpeed = st.hitSpeed ?? base.hitSpeed;
  const mt = (troop?.abilities || []).find((a) => a.id === 'multi_target')?.params || null;
  const multi = mt?.targets || 1;
  const secondaryDamage = multi > 1 ? Math.max(1, Math.round(damage * clamp(mt.secondaryMult ?? 1, 0, 1))) : null;
  const targets = st.targets?.length ? st.targets : ['ground', 'air'];
  const airMult = Number.isFinite(st.airDamageMult) ? st.airDamageMult : null;
  const airDamage = targets.includes('air') ? (airMult != null ? Math.max(1, Math.round(damage * airMult)) : damage) : 0;
  return { hp, damage, hitSpeed, range: st.range ?? base.range, dps: Math.round((damage / hitSpeed) * 10) / 10, splashRadius: st.splashRadius || 0,
    targets, air: targets.includes('air'), weakAir: airMult != null && airMult < 1 && targets.includes('air'), airDamage, targetsCount: multi, secondaryDamage };
}

/** Aplica la tropa a una torre lateral recién creada (entities.createTower). Muta y devuelve la torre. */
export function applyTroopToTower(tower, troop) {
  if (!tower || !troop || tower.towerType === 'king') return tower;
  const st = troop.stats || {};
  const hp = Math.max(1, Math.round(tower.maxHp * (st.hpMult ?? 1)));
  const dmg = Math.max(1, Math.round(tower.damage * (st.damageMult ?? 1)));
  Object.assign(tower, {
    hp, maxHp: hp, damage: dmg, baseDamage: dmg,
    hitSpeed: st.hitSpeed ?? tower.hitSpeed,
    range: st.range ?? tower.range, sightRange: st.range ?? tower.sightRange,
    splashRadius: st.splashRadius || 0,
    // Golpes contra voladores (p. ej. el Artillero: flojos y sin área). null = igual que contra tierra.
    airDamageMult: Number.isFinite(st.airDamageMult) ? st.airDamageMult : null,
    projectile: st.projectile || tower.projectile,
    targets: Array.isArray(st.targets) && st.targets.length ? st.targets.slice() : tower.targets,
    abilities: (troop.abilities || []).map((a) => ({ id: a.id, params: { ...(a.params || {}) } })),
    troopId: troop.id, troopEmoji: troop.emoji || '🏹', troopColor: troop.color || '#43a047',
    troopArt: { front: troop.artFront || null, back: troop.artBack || null },
  });
  return tower;
}

/**
 * Tropa de torre de un rival de la IA. Solo entre las desbloqueadas en su arena. Cada tropa recibe un peso según su
 * mazo (sin área → artillero; tanques → chef; hechizos/rompetorres → centinela; baratas o poca defensa aérea → duende)
 * y se sortea con esos pesos: el mazo inclina la elección, pero ninguna tropa domina (con 3 o más disponibles,
 * ninguna sale mucho más del ~40 % de las veces). Más habilidad → el encaje con el mazo pesa algo más.
 * Determinista: rng (o seed) → mismo resultado.
 * → id de tropa
 */
export function pickAiTowerTroop(content, { arena = null, deck = [], skill = 0.5, rng = null, seed = 1, roleOf = null } = {}) {
  const r = rng || createRng(((seed >>> 0) ^ 0x7a3d1c55) >>> 0);
  const cands = troopsUpToArena(content, arena || content?.arenas?.[0] || 1);
  if (!cands.length) return defaultTroopId(content);
  if (cands.length === 1) return cands[0].id;
  const defOf = (id) => content?.cardsById?.[id] || content?.unitsById?.[id];
  const n = {};
  if (roleOf) for (const id of deck) for (const role of roleOf(defOf(id)) || []) n[role] = (n[role] || 0) + 1;
  const c = (k) => n[k] || 0;
  // Encaje con el mazo: 0 (nada especial) … ~1 (encaja muy bien). Todos los términos están acotados.
  const fitOf = (t) => {
    switch (t.role) {
      case 'splash': return (c('splash') === 0 ? 0.6 : 0) + Math.min(4, c('cheap')) * 0.1;
      case 'support': return Math.min(2, c('tank')) * 0.25 + (c('winCondition') ? 0.1 : 0);
      case 'control': return Math.min(3, c('spell')) * 0.15 + (c('winCondition') ? 0.25 : 0);
      case 'rapid': return Math.min(4, c('cheap')) * 0.1 + (c('airDefense') < 2 ? 0.4 : 0);
      default: return 0.35; // la equilibrada vale para cualquier mazo
    }
  };
  const s = clamp(Number(skill) || 0, 0, 1);
  const beta = 0.9 + 0.8 * s;               // cuánto pesa el encaje (peso = e^(beta·encaje), máx. ≈ ×2,3 entre tropas)
  const scored = cands.map((t) => ({ id: t.id, w: Math.exp(beta * Math.min(1, fitOf(t))) }));
  const total = scored.reduce((a, x) => a + x.w, 0);
  let pick = r.next() * total;
  for (const x of scored) { pick -= x.w; if (pick <= 0) return x.id; }
  return scored[scored.length - 1].id;
}
