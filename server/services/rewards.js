// Recompensas: aplicar un lote en una transacción y devolver el objeto `rewards` UNIFORME (SPEC §7)
// que el cliente anima. Forma (siempre con todas las claves):
//   { coins, gems, xp, levelUps: [{ level, rewards: { coins, gems, powerups, chests, items, packs } }],
//     powerups: { id: n }, chests: [tipo], items: [{ kind, id }], packs: [id],
//     achievements: [{ id, name, icon, tier }], missions: [{ id, ... }] }
// Notas:
//   - `chests` son TIPOS de cofre ('wood' | 'silver' | 'gold'), uno por cofre ganado.
//   - Los totales de primer nivel NO incluyen lo que va dentro de levelUps[].rewards (el cliente lo
//     anima aparte); para los saldos finales usa services.users.getWallet(userId).
//   - `helps` (ayudas de los crucigramas: { letter: 1 }) aparece solo si las hay: las dan logros, misiones y cofres.
//   - `guides` (guías conseguidos: ['olmo'], docs/GUIAS.md) aparece solo si los hay. Los da services/guides.js, no un lote.
//   - `emotes` (emotes conseguidos: ['risa'], docs/EMOTES.md), igual: solo si los hay, y los da services/emotes.js.
//   - `coinsCapped: true` aparece solo si el tope diario de monedas por partidas recortó el premio.
import { CHESTS, POWERUPS } from '../../shared/constants.js';
import { findItem } from '../../shared/catalog.js';

/**
 * @typedef {object} Rewards
 * @property {number} coins
 * @property {number} gems
 * @property {number} xp
 * @property {Array<{ level: number, rewards: { coins: number, gems: number, powerups: Record<string, number>, chests: string[], items: Array<{kind: string, id: string}>, packs: string[] } }>} levelUps
 * @property {Record<string, number>} powerups
 * @property {string[]} chests
 * @property {Array<{ kind: string, id: string }>} items
 * @property {string[]} packs
 * @property {Array<{ id: string, name: string, icon: string, tier: number }>} achievements
 * @property {Array<{ id: string }>} missions
 * @property {Record<string, number>} [helps]
 * @property {string[]} [guides]
 * @property {string[]} [emotes]
 * @property {boolean} [coinsCapped]
 */

/**
 * @typedef {object} Bundle  lote a otorgar (todas las claves opcionales)
 * @property {number} [coins]
 * @property {number} [gems]
 * @property {number} [xp]
 * @property {Record<string, number>} [powerups]  p. ej. { fifty: 1, shield: 2 }
 * @property {string[]} [chests]                  tipos de cofre, p. ej. ['wood']
 * @property {Array<{ kind: string, id: string }>} [items] cosméticos del catálogo
 * @property {string[]} [packs]                   ids de planetas
 */

/** @returns {Rewards} */
export function emptyRewards() {
  return { coins: 0, gems: 0, xp: 0, levelUps: [], powerups: {}, chests: [], items: [], packs: [], achievements: [], missions: [] };
}

const num = (value) => (Number.isFinite(value) ? value : 0);
const list = (value) => (Array.isArray(value) ? value : []);
const sameItem = (a, b) => a.kind === b.kind && a.id === b.id;

/**
 * Une varios objetos rewards (completos o parciales) en uno nuevo. Suma cantidades y comodines,
 * concatena listas (sin repetir cosméticos, planetas, logros ni misiones). No modifica los originales.
 * @param {...(Partial<Rewards>|null|undefined)} parts
 * @returns {Rewards}
 */
export function mergeRewards(...parts) {
  const out = emptyRewards();
  for (const part of parts) {
    if (!part || typeof part !== 'object') continue;
    out.coins += num(part.coins);
    out.gems += num(part.gems);
    out.xp += num(part.xp);
    out.levelUps.push(...list(part.levelUps));
    for (const [id, qty] of Object.entries(part.powerups ?? {})) out.powerups[id] = (out.powerups[id] ?? 0) + num(qty);
    out.chests.push(...list(part.chests));
    for (const item of list(part.items)) if (!out.items.some((i) => sameItem(i, item))) out.items.push(item);
    for (const id of list(part.packs)) if (!out.packs.includes(id)) out.packs.push(id);
    for (const a of list(part.achievements)) if (!out.achievements.some((x) => x.id === a.id && x.tier === a.tier)) out.achievements.push(a);
    for (const m of list(part.missions)) if (!out.missions.some((x) => x.id === m.id)) out.missions.push(m);
    for (const [kind, qty] of Object.entries(part.helps ?? {})) out.helps = { ...out.helps, [kind]: (out.helps?.[kind] ?? 0) + num(qty) };
    for (const key of ['guides', 'emotes']) for (const id of list(part[key])) if (!out[key]?.includes(id)) out[key] = [...(out[key] ?? []), id];
    if (part.coinsCapped) out.coinsCapped = true;
  }
  out.levelUps.sort((a, b) => a.level - b.level);
  return out;
}

/** ¿El objeto rewards no trae nada? */
export function isEmptyRewards(r) {
  return !r || (!r.coins && !r.gems && !r.xp && !r.levelUps?.length && !Object.keys(r.powerups ?? {}).length
    && !r.chests?.length && !r.items?.length && !r.packs?.length && !r.achievements?.length && !r.missions?.length && !r.helps && !r.guides?.length && !r.emotes?.length);
}

function assertBundle(bundle) {
  const bad = (what) => { throw new TypeError(`rewards.grant: ${what}`); };
  for (const key of ['coins', 'gems', 'xp']) {
    if (bundle[key] !== undefined && (!Number.isInteger(bundle[key]) || bundle[key] < 0)) bad(`${key} debe ser un entero ≥ 0`);
  }
  for (const [id, qty] of Object.entries(bundle.powerups ?? {})) {
    if (!Object.hasOwn(POWERUPS, id) || !Number.isInteger(qty) || qty < 0) bad(`comodín no válido ${id}=${qty}`);
  }
  for (const type of list(bundle.chests)) if (!Object.hasOwn(CHESTS, type)) bad(`cofre no válido ${type}`);
  for (const item of list(bundle.items)) if (!findItem(item?.kind, item?.id)) bad(`cosmético no válido ${item?.kind}/${item?.id}`);
  for (const id of list(bundle.packs)) if (typeof id !== 'string') bad('id de planeta no válido');
}

/**
 * @param {{ tx: Function, services: any }} ctx
 */
export default function createRewardsService(ctx) {
  /**
   * Aplica un lote de recompensas en UNA transacción y devuelve el objeto rewards uniforme.
   * - Los cosméticos y planetas que el usuario ya tenía se omiten (no aparecen en el resultado).
   * - `xp` puede provocar subidas de nivel: sus premios van en `levelUps` (ya aplicados).
   * - Emite 'pack_owned' y 'level_up'; lo que devuelvan los oyentes (logros, misiones...) viene incluido.
   * @param {number} userId
   * @param {Bundle} bundle
   * @param {{ reason?: string, gameCoins?: boolean }} [opts]
   *        reason: etiqueta para wallet_log y `source` de inventario ('game', 'daily_reward', 'chest'...).
   *        gameCoins: true si las monedas vienen de jugar partidas → aplica el tope diario.
   * @returns {Rewards}
   */
  function grant(userId, bundle = {}, { reason = 'grant', gameCoins = false } = {}) {
    assertBundle(bundle);
    const { wallet, inventory, packs, progression, events } = ctx.services;
    return ctx.tx(() => {
      let out = emptyRewards();
      if (bundle.coins) {
        if (gameCoins) {
          const result = wallet.addGameCoins(userId, bundle.coins, reason);
          out.coins = result.granted;
          if (result.capped) out.coinsCapped = true;
        } else {
          wallet.addCoins(userId, bundle.coins, reason);
          out.coins = bundle.coins;
        }
      }
      if (bundle.gems) {
        wallet.addGems(userId, bundle.gems, reason);
        out.gems = bundle.gems;
      }
      for (const [id, qty] of Object.entries(bundle.powerups ?? {})) {
        if (qty <= 0) continue;
        inventory.addPowerup(userId, id, qty);
        out.powerups[id] = (out.powerups[id] ?? 0) + qty;
      }
      for (const type of list(bundle.chests)) {
        inventory.addChest(userId, type, reason);
        out.chests.push(type);
      }
      for (const item of list(bundle.items)) {
        if (inventory.grantItem(userId, item.kind, item.id, reason)) out.items.push({ kind: item.kind, id: item.id });
      }
      for (const packId of list(bundle.packs)) {
        if (!packs.addOwned(userId, packId, reason)) continue;
        out.packs.push(packId);
        out = mergeRewards(out, events.emit('pack_owned', userId, { packId, totalOwned: packs.ownedIds(userId).length }));
      }
      if (bundle.xp) out = mergeRewards(out, progression.addXp(userId, bundle.xp));
      return out;
    });
  }

  return { grant, mergeRewards, emptyRewards, isEmptyRewards };
}
