// El chat del clan de la clase (docs/CLAN.md §7 a §13). Quién puede y a quién le llega NO se decide aquí: clanAccess.js, en cada mensaje.
// Las tablas son de la migración 590. El horario irá en clanHours.js, y el filtro de «su propio texto» en clanFilter.js.
import { CLAN } from '../../shared/clan.js';
import { parseJson } from '../db/index.js';
import { v } from '../lib/validate.js';

/** @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx */
export default function createClanChatService(ctx) {
  const { db } = ctx;
  const sql = {
    create: db.prepare('INSERT INTO clan_chat (group_id, enabled, hours, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'),
    enable: db.prepare('UPDATE clan_chat SET enabled = ?, updated_at = ? WHERE group_id = ?'),
  };

  const parseSettings = (input) => ({ chat: v.boolean(input.chat, 'El chat de la clase', { field: 'chat', default: null }) });

  /** La fila de una clase que acaba de preparar su clan. Dentro de la transacción de clan.prepare(). Nace con frases y con el horario de fábrica. */
  function create(groupId, input = {}) {
    const { chat } = parseSettings(input), now = ctx.now();
    sql.create.run(groupId, chat === false ? 0 : 1, JSON.stringify(CLAN.chat.hours), now, now);
  }
  /** Lo que cambia el profe. Dentro de la transacción de clan.update(), que luego llama a clanAccess.gone(). */
  function update(groupId, patch) {
    const { chat } = parseSettings(patch);
    if (chat !== null) sql.enable.run(chat ? 1 : 0, ctx.now(), groupId);
  }

  /** Lo del chat en la pestaña «Clan» del profe. */
  function settingsOf(row) {
    return { on: row.enabled === 1, textMode: row.text_mode, fallback: row.fallback === 1, hours: parseJson(row.hours, CLAN.chat.hours) };
  }

  /** `clan_state` para una persona (§16.2). Sin decir quién más está mirando, ni cuántos. */
  function stateFor(userId, groupId) {
    void userId; void groupId;
    return { open: false, by: 'hours', until: null, next: null, mode: 'phrases', me: { own: false, muted: false, mutedUntil: null, wait: 0 } };
  }
  /** ¿Tiene algo del chat sin leer? Para el punto del escudo. */
  const hasNew = (userId, groupId) => { void userId; void groupId; return false; };

  return { create, update, settingsOf, stateFor, hasNew };
}
