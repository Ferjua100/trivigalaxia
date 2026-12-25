// Inventario: cosméticos (avatar/marco/tema/título), comodines y cofres pendientes de abrir.
import { CATALOG, findItem } from '../../shared/catalog.js';
import { POWERUPS, CHESTS } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';

export const ITEM_KINDS = Object.freeze(Object.keys(CATALOG)); // ['avatar', 'frame', 'theme', 'title']
const EQUIP_COLUMNS = { avatar: 'equipped_avatar', frame: 'equipped_frame', theme: 'equipped_theme', title: 'equipped_title' };

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number }} ctx
 */
export default function createInventoryService(ctx) {
  const { db } = ctx;
  const sql = {
    ownsItem: db.prepare('SELECT 1 FROM owned_items WHERE user_id = ? AND kind = ? AND item_id = ?'),
    addItem: db.prepare('INSERT INTO owned_items (user_id, kind, item_id, source, acquired_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING'),
    listItems: db.prepare('SELECT kind, item_id AS id, source, acquired_at AS acquiredAt FROM owned_items WHERE user_id = ? ORDER BY acquired_at, kind, item_id'),
    getPowerups: db.prepare('SELECT powerup_id AS id, qty FROM powerups WHERE user_id = ?'),
    addPowerup: db.prepare('INSERT INTO powerups (user_id, powerup_id, qty) VALUES (?, ?, ?) ON CONFLICT (user_id, powerup_id) DO UPDATE SET qty = qty + excluded.qty RETURNING qty'),
    usePowerup: db.prepare('UPDATE powerups SET qty = qty - ? WHERE user_id = ? AND powerup_id = ? AND qty >= ? RETURNING qty'),
    addChest: db.prepare('INSERT INTO chests (user_id, chest_type, source, created_at) VALUES (?, ?, ?, ?)'),
    listChests: db.prepare('SELECT id, chest_type AS type, source, created_at AS createdAt FROM chests WHERE user_id = ? ORDER BY id'),
    getChest: db.prepare('SELECT id, chest_type AS type, source, created_at AS createdAt FROM chests WHERE id = ? AND user_id = ?'),
    removeChest: db.prepare('DELETE FROM chests WHERE id = ? AND user_id = ?'),
    countChests: db.prepare('SELECT COUNT(*) AS n FROM chests WHERE user_id = ?'),
  };
  const equipStatements = Object.fromEntries(Object.entries(EQUIP_COLUMNS).map(([kind, column]) => [kind, db.prepare(`UPDATE users SET ${column} = ?, updated_at = ? WHERE id = ?`)]));

  function assertItem(kind, itemId) {
    const item = findItem(kind, itemId);
    if (!item) throw errors.notFound('Ese objeto no existe.');
    return item;
  }

  function assertPowerup(powerupId, qty) {
    if (!Object.hasOwn(POWERUPS, powerupId)) throw errors.notFound('Ese comodín no existe.');
    if (!Number.isInteger(qty) || qty < 1) throw new TypeError(`cantidad de comodines no válida: ${qty}`);
  }

  /** Comodines del usuario como { fifty: n, freeze: n, double: n, shield: n, skip: n } (siempre todas las claves). */
  function getPowerups(userId) {
    const result = Object.fromEntries(Object.keys(POWERUPS).map((id) => [id, 0]));
    for (const row of sql.getPowerups.all(userId)) if (row.id in result) result[row.id] = row.qty;
    return result;
  }

  return {
    ITEM_KINDS,

    // ── Cosméticos ──
    /** ¿Tiene el cosmético? @param {number} userId @param {'avatar'|'frame'|'theme'|'title'} kind @param {string} itemId */
    ownsItem: (userId, kind, itemId) => Boolean(sql.ownsItem.get(userId, kind, itemId)),

    /**
     * Da un cosmético del catálogo. Devuelve true si es nuevo, false si ya lo tenía.
     * Lanza 'not_found' si no existe en shared/catalog.js.
     */
    grantItem(userId, kind, itemId, source = 'grant') {
      assertItem(kind, itemId);
      return sql.addItem.run(userId, kind, itemId, String(source), ctx.now()).changes > 0;
    },

    /** Lista de cosméticos del usuario: [{ kind, id, source, acquiredAt }]. */
    listItems: (userId) => sql.listItems.all(userId),

    /** Cosméticos agrupados: { avatar: [ids], frame: [ids], theme: [ids], title: [ids] }. */
    itemsByKind(userId) {
      const result = Object.fromEntries(ITEM_KINDS.map((kind) => [kind, []]));
      for (const row of sql.listItems.all(userId)) result[row.kind]?.push(row.id);
      return result;
    },

    /**
     * Equipa un cosmético que el usuario ya tiene (un profe, cualquiera). Lanza 'not_found' si no existe y 'locked' si no es suyo.
     * @returns {{ avatar: string, frame: string, theme: string, title: string }} lo equipado tras el cambio
     */
    equip(userId, kind, itemId) {
      assertItem(kind, itemId);
      if (!ctx.services.access.canWear(userId, kind, itemId)) throw errors.locked('Todavía no tienes ese objeto.');
      equipStatements[kind].run(itemId, ctx.now(), userId);
      return ctx.services.users.getById(userId).equipped;
    },

    // ── Comodines ──
    getPowerups,

    /** Suma comodines. Devuelve la cantidad nueva de ese comodín. */
    addPowerup(userId, powerupId, qty = 1) {
      assertPowerup(powerupId, qty);
      return sql.addPowerup.get(userId, powerupId, qty).qty;
    },

    /** Gasta comodines; lanza 'conflict' si no quedan. Devuelve la cantidad restante. */
    consumePowerup(userId, powerupId, qty = 1) {
      assertPowerup(powerupId, qty);
      const row = sql.usePowerup.get(qty, userId, powerupId, qty);
      if (!row) throw errors.conflict('No te quedan comodines de ese tipo.');
      return row.qty;
    },

    // ── Cofres pendientes ──
    /** Añade un cofre sin abrir. Devuelve su id numérico. @param {'wood'|'silver'|'gold'} chestType */
    addChest(userId, chestType, source = 'grant') {
      if (!Object.hasOwn(CHESTS, chestType)) throw errors.notFound('Ese cofre no existe.');
      return Number(sql.addChest.run(userId, chestType, String(source), ctx.now()).lastInsertRowid);
    },

    /** Cofres sin abrir: [{ id, type, source, createdAt }] (createdAt en ms). */
    listChests: (userId) => sql.listChests.all(userId),

    /** Un cofre concreto del usuario o null. */
    getChest: (userId, chestId) => sql.getChest.get(chestId, userId) ?? null,

    /** Quita un cofre (al abrirlo). Devuelve el cofre borrado; lanza 'not_found' si no es suyo. */
    removeChest(userId, chestId) {
      return ctx.tx(() => {
        const chest = sql.getChest.get(chestId, userId);
        if (!chest) throw errors.notFound('Ese cofre no está en tu colección.');
        sql.removeChest.run(chestId, userId);
        return chest;
      });
    },

    countChests: (userId) => sql.countChests.get(userId).n,
  };
}
