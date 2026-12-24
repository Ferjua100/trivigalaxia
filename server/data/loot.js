// Botín de los cofres y sectores de la ruleta diaria (SPEC §6). Solo datos y funciones puras:
// quien tira (services/chests.js, services/daily.js) pasa el RNG del servidor y aplica el resultado.
import { CHESTS, POWERUPS } from '../../shared/constants.js';
import { CATALOG, RARITIES } from '../../shared/catalog.js';

/** Monedas que se dan cuando el cosmético que sale en un cofre ya lo tenías. */
export const DUPLICATE_COINS = Object.freeze({ comun: 60, raro: 150, epico: 300, legendario: 600 });

/** Formas de conseguir un cosmético que le permiten salir en un cofre (los de nivel/logro/liga se ganan jugando). */
export const DROPPABLE_OBTAIN = Object.freeze(['chest', 'coins', 'gems']);
// Los que SOLO salen en cofres pesan más: no hay otra forma de conseguirlos.
const CHEST_ONLY_WEIGHT = 2;

/**
 * Tabla de botín por tipo de cofre.
 *   coins: [mín, máx]                      siempre
 *   powerups: { chance, count: [mín, máx] } con probabilidad `chance`, entre mín y máx comodines al azar
 *   gems: { chance, amount: [mín, máx] }
 *   items: [{ chance, rarities }]          UNA sola tirada: las probabilidades son excluyentes y se miran en orden
 *   packChance                             probabilidad de un planeta de pago que aún no tengas
 */
export const CHEST_LOOT = Object.freeze({
  wood: {
    coins: [40, 120],
    powerups: { chance: 0.3, count: [1, 1] },
    gems: null,
    items: [],
    packChance: 0,
  },
  silver: {
    coins: [120, 300],
    powerups: { chance: 1, count: [1, 2] },
    gems: { chance: 0.2, amount: [1, 3] },
    items: [{ chance: 0.15, rarities: ['comun', 'raro'] }],
    packChance: 0,
  },
  gold: {
    coins: [300, 600],
    powerups: { chance: 1, count: [2, 3] },
    gems: { chance: 1, amount: [3, 8] },
    items: [{ chance: 0.08, rarities: ['legendario'] }, { chance: 0.4, rarities: ['raro', 'epico'] }],
    packChance: 0.04,
  },
});

/** Cosméticos que pueden salir en cofres con alguna de las rarezas dadas: [{ kind, id, name, rarity, weight }]. */
export function droppableItems(rarities) {
  const pool = [];
  for (const [kind, entries] of Object.entries(CATALOG)) {
    for (const item of entries) {
      if (!rarities.includes(item.rarity) || !DROPPABLE_OBTAIN.includes(item.obtain.type)) continue;
      pool.push({ kind, id: item.id, name: item.name, rarity: item.rarity, weight: item.obtain.type === 'chest' ? CHEST_ONLY_WEIGHT : 1 });
    }
  }
  return pool;
}

function rollItem(table, rng) {
  let roll = rng();
  for (const entry of table.items) {
    if (roll < entry.chance) return rng.weighted(droppableItems(entry.rarities)) ?? null;
    roll -= entry.chance;
  }
  return null;
}

/**
 * Tira el botín de un cofre. No toca la base de datos: devuelve el lote a otorgar y la lista
 * detallada (en orden de aparición) para que el cliente anime la apertura.
 * @param {'wood'|'silver'|'gold'} type
 * @param {ReturnType<import('../lib/rng.js').createRng>} rng
 * @param {{ ownsItem?: (kind: string, id: string) => boolean, lockedPackIds?: string[] }} [owner]
 *        ownsItem: ¿el jugador ya tiene ese cosmético?; lockedPackIds: planetas de pago que aún no tiene
 * @returns {{ bundle: { coins: number, gems: number, powerups: Record<string, number>, items: Array<{kind: string, id: string}>, packs: string[] },
 *             contents: Array<object> }}
 *   contents: { type: 'coins', amount } | { type: 'gems', amount } | { type: 'powerup', id, qty }
 *           | { type: 'item', kind, id, name, rarity, duplicate, coins } (coins > 0 solo si duplicate)
 *           | { type: 'pack', id }
 *   (services/chests.js añade detrás { type: 'help', id, qty, name } a quien juega a los crucigramas)
 */
export function rollChest(type, rng, { ownsItem = () => false, lockedPackIds = [] } = {}) {
  const table = CHEST_LOOT[type];
  if (!table) throw new TypeError(`cofre desconocido: ${type}`);
  const bundle = { coins: rng.int(...table.coins), gems: 0, powerups: {}, items: [], packs: [] };
  const contents = [{ type: 'coins', amount: bundle.coins }];

  if (table.powerups && rng.chance(table.powerups.chance)) {
    const count = rng.int(...table.powerups.count);
    for (let i = 0; i < count; i++) {
      const id = rng.pick(Object.keys(POWERUPS));
      bundle.powerups[id] = (bundle.powerups[id] ?? 0) + 1;
    }
    for (const [id, qty] of Object.entries(bundle.powerups)) contents.push({ type: 'powerup', id, qty });
  }

  if (table.gems && rng.chance(table.gems.chance)) {
    bundle.gems = rng.int(...table.gems.amount);
    contents.push({ type: 'gems', amount: bundle.gems });
  }

  const item = rollItem(table, rng);
  if (item) {
    const duplicate = Boolean(ownsItem(item.kind, item.id));
    const coins = duplicate ? DUPLICATE_COINS[item.rarity] : 0;
    if (duplicate) bundle.coins += coins; else bundle.items.push({ kind: item.kind, id: item.id });
    contents.push({ type: 'item', kind: item.kind, id: item.id, name: item.name, rarity: item.rarity, duplicate, coins });
  }

  if (table.packChance > 0 && rng.chance(table.packChance) && lockedPackIds.length) {
    const packId = rng.pick(lockedPackIds);
    bundle.packs.push(packId);
    contents.push({ type: 'pack', id: packId });
  }
  return { bundle, contents };
}

const percent = (p) => `${Math.round(p * 100)} %`;
const range = ([min, max]) => (min === max ? `${min}` : `${min}-${max}`);
const rarityNames = (ids) => ids.map((id) => RARITIES[id].name.toLowerCase()).join(' o ');

/** Texto para la tienda: qué puede tocar en cada cofre (una frase por premio). */
export function describeLoot(type) {
  const table = CHEST_LOOT[type];
  if (!table) return [];
  const lines = [`${range(table.coins)} monedas`];
  if (table.powerups) {
    const n = range(table.powerups.count);
    const what = n === '1' ? '1 comodín' : `${n} comodines`;
    lines.push(table.powerups.chance >= 1 ? what : `${what} (${percent(table.powerups.chance)})`);
  }
  if (table.gems) {
    const what = `${range(table.gems.amount)} gemas`;
    lines.push(table.gems.chance >= 1 ? what : `${what} (${percent(table.gems.chance)})`);
  }
  for (const entry of table.items) lines.push(`Objeto ${rarityNames(entry.rarities)} (${percent(entry.chance)})`);
  if (table.packChance > 0) lines.push(`¡Un planeta nuevo! (${percent(table.packChance)})`);
  return lines;
}

// ───────────────────────── Ruleta diaria ─────────────────────────

export const WHEEL = Object.freeze({ freeSpinsPerDay: 1 });

const coinSector = (amount, weight, label = `${amount} monedas`) => ({ kind: 'coins', amount, label, icon: '🪙', weight, bundle: { coins: amount } });
const powerupSector = (id, weight) => ({ kind: 'powerup', powerup: id, amount: 1, label: `Comodín ${POWERUPS[id].name}`, icon: POWERUPS[id].icon, weight, bundle: { powerups: { [id]: 1 } } });

/**
 * Los 8 sectores de la ruleta, en el orden en que se dibujan (sentido horario desde arriba).
 * `weight` = probabilidad relativa (suman 100). El servidor elige el sector; el cliente solo gira hasta él.
 */
export const WHEEL_SECTORS = Object.freeze([
  coinSector(40, 22),
  powerupSector('skip', 13),
  coinSector(80, 18),
  { kind: 'gems', amount: 2, label: '2 gemas', icon: '💎', weight: 8, bundle: { gems: 2 } },
  coinSector(150, 12),
  powerupSector('fifty', 12),
  { kind: 'chest', chest: 'wood', amount: 1, label: CHESTS.wood.name, icon: CHESTS.wood.icon, weight: 9, bundle: { chests: ['wood'] } },
  coinSector(300, 6, '¡300 monedas!'),
].map((sector, index) => Object.freeze({ index, ...sector })));

/** Sector tal como lo ve el cliente (sin el peso ni el lote interno). */
export function publicSector(sector) {
  const { index, kind, amount, label, icon, powerup, chest } = sector;
  return { index, kind, amount, label, icon, ...(powerup ? { powerup } : {}), ...(chest ? { chest } : {}) };
}

/** Elige el sector ganador con el RNG del servidor. */
export const spinWheel = (rng) => rng.weighted(WHEEL_SECTORS, (sector) => sector.weight);
