// Cofres: abrir uno pendiente (botín con el RNG del servidor) y vistas para tienda e inventario.
// Guardar/borrar los cofres pendientes es de services/inventory.js; las tablas de botín, de data/loot.js.
import { CHESTS } from '../../shared/constants.js';
import { HELPS } from '../../shared/crosswords.js';
import { createRng } from '../lib/rng.js';
import { toIso } from '../lib/dates.js';
import { describeLoot, rollChest } from '../data/loot.js';
import { mergeRewards } from './rewards.js';

const PAID_UNLOCKS = ['coins', 'gems'];

/**
 * @param {{ tx: Function, services: any }} ctx
 */
export default function createChestsService(ctx) {
  /** Planetas de pago encendidos que el jugador todavía no tiene (candidatos al premio gordo del cofre de oro). */
  function lockedPaidPackIds(userId) {
    const { packs, control } = ctx.services;
    const owned = new Set(packs.ownedIds(userId));
    return control.activePacks().filter((pack) => PAID_UNLOCKS.includes(pack.unlock.type) && !owned.has(pack.id)).map((pack) => pack.id);
  }

  /** Tipo de cofre para el cliente: { id, name, icon, loot: [frases] }. */
  const typeView = (type) => ({ id: type, name: CHESTS[type].name, icon: CHESTS[type].icon, loot: describeLoot(type) });

  /** Cofres sin abrir del jugador: [{ id, type, name, icon, source, createdAt }]. */
  function listPending(userId) {
    return ctx.services.inventory.listChests(userId).map((chest) => ({
      id: chest.id, type: chest.type, name: CHESTS[chest.type]?.name ?? chest.type, icon: CHESTS[chest.type]?.icon ?? '🎁', source: chest.source, createdAt: toIso(chest.createdAt),
    }));
  }

  /** Un planeta del botín lleva también nombre y emoji, para animarlo sin otra petición. */
  function describeContent(entry) {
    if (entry.type !== 'pack') return entry;
    const pack = ctx.services.packs.get(entry.id);
    return { ...entry, name: pack?.name ?? entry.id, emoji: pack?.emoji ?? '🪐' };
  }

  /**
   * Abre un cofre del jugador: lo borra, tira el botín y lo entrega, todo en una transacción.
   * Los cosméticos repetidos se convierten en monedas (ya sumadas en rewards.coins).
   * @param {number} userId
   * @param {number} chestId id del cofre pendiente (inventory.listChests)
   * @param {{ rng?: Function }} [opts] rng con semilla solo para tests
   * @returns {{ chest: { id: number, type: string, name: string, icon: string }, contents: object[], rewards: object, wallet: object }}
   *          contents: ver data/loot.js rollChest. Lanza 'not_found' si el cofre no es suyo (o ya se abrió).
   */
  function open(userId, chestId, { rng = createRng() } = {}) {
    const { inventory, rewards, events, users, crosswordHelps } = ctx.services;
    return ctx.tx(() => {
      const chest = inventory.removeChest(userId, chestId);
      const { bundle, contents } = rollChest(chest.type, rng, {
        ownsItem: (kind, id) => inventory.ownsItem(userId, kind, id),
        lockedPackIds: lockedPaidPackIds(userId),
      });
      const granted = rewards.grant(userId, bundle, { reason: `chest:${chest.type}` });
      // A quien juega a los crucigramas, además alguna ayuda (docs/CRUCIGRAMAS.md §6.12). Se sortea al final: lo de siempre no cambia.
      const helps = crosswordHelps?.fromChest(userId, chest, rng);
      for (const [id, qty] of Object.entries(helps ?? {})) contents.push({ type: 'help', id, qty, name: HELPS[id].name });
      // Y después, a veces, un emote que le falte (docs/EMOTES.md §6): con los mismos dados, cuando ya ha salido todo lo demás.
      const emote = ctx.services.emotes?.fromChest(userId, chest, rng);
      if (emote) contents.push({ type: 'emote', id: emote.id, name: emote.name, rarity: emote.rarity });
      const fromEvent = events.emit('chest_opened', userId, { chestId: chest.type, type: chest.type });
      return {
        chest: { id: chest.id, type: chest.type, name: CHESTS[chest.type].name, icon: CHESTS[chest.type].icon },
        contents: contents.map(describeContent),
        rewards: mergeRewards(granted, helps && { helps }, emote && { emotes: [emote.id] }, fromEvent),
        wallet: users.getWallet(userId),
      };
    });
  }

  return { open, listPending, typeView, lockedPaidPackIds };
}
