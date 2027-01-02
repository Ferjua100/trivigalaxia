// El clan de la clase por WebSocket (docs/CLAN.md §16.2): quién tiene el chat abierto y cómo se reparte. Deja ctx.services.clanLive:
//
//   send(groupId, msg, { authorId, except })   a quien tiene el chat abierto Y está en clanAccess.recipients(), leído de la base en ESE envío
//   state(groupId)                             `clan_state` nuevo para cada quien lo tiene abierto
//   dot(groupId, what, authorId)               `clan_dot`, el único aviso de punto: 'chat' a quien puede leerlo, 'clan' a toda la clase. Sin contenido ni motivo
//
// La lista de aquí solo sirve para NO mandar de más: a quien no lo tiene abierto no le llega lo escrito. Quién puede recibirlo lo dice clanAccess.js cada vez.
import { CLAN } from '../../shared/clan.js';
import { v } from '../lib/validate.js';
import { pending } from '../services/clan/pending.js';

export default function register(ctx) {
  const { clanAccess, clanChat } = ctx.services, { gateway } = ctx;
  if (!clanAccess || !clanChat) return;
  /** @type {Map<number, Set<any>>} clase → conexiones con su chat abierto */
  const open = new Map();
  const dots = new Map();      // `${groupId} ${what}` → { timer, again }

  function leave(groupId, conn) {
    const conns = open.get(groupId);
    if (conns?.delete(conn) && !conns.size) open.delete(groupId);
  }
  /** Las conexiones de esa clase cuya persona está en `ids`. De paso se sueltan las de quien ya no puede estar. */
  const watching = (groupId, ids) => { const can = new Set(ids); return [...(open.get(groupId) ?? [])].filter((conn) => can.has(conn.userId)); };

  function send(groupId, msg, { authorId = null, except = [] } = {}) {
    if (!open.has(groupId)) return;
    gateway.broadcast(watching(groupId, clanAccess.recipients(groupId, authorId)).filter((conn) => !except.includes(conn.userId)), { ...msg, groupId });
  }
  const stateMessage = (userId, groupId) => ({ t: 'clan_state', groupId, ...clanChat.stateFor(userId, groupId) });
  function state(groupId) {
    for (const conn of watching(groupId, clanAccess.audience(groupId))) conn.send(stateMessage(conn.userId, groupId));
  }

  function sendDot(groupId, what, authorId) {
    const now = clanAccess.stateOf(groupId);
    if (!now.on) return;
    const ids = what === 'chat' ? clanAccess.recipients(groupId, authorId) : ctx.services.groups.memberIds(groupId);
    for (const id of ids) if (id !== authorId && id !== now.group.teacherId) gateway.sendToUser(id, { t: 'clan_dot', groupId });
  }
  /** Como mucho uno cada CLAN.chat.dotMs por clase; si llega otro mientras, sale uno al acabar. */
  function dot(groupId, what, authorId = null) {
    const key = `${groupId} ${what}`, waiting = dots.get(key);
    if (waiting) { waiting.again = true; waiting.authorId = waiting.authorId === authorId ? authorId : null; return; }
    sendDot(groupId, what, authorId);
    const entry = { again: false, authorId, timer: setTimeout(() => { dots.delete(key); if (entry.again) dot(groupId, what, entry.authorId); }, CLAN.chat.dotMs) };
    entry.timer.unref();
    dots.set(key, entry);
  }

  gateway.on('clan_watch', (conn, msg) => {
    const groupId = v.id(msg.groupId, 'clan', { field: 'groupId' });
    clanAccess.check({ id: conn.userId }, groupId, 'chat');
    if (!open.has(groupId)) open.set(groupId, new Set());
    open.get(groupId).add(conn);
    conn.send({ ...stateMessage(conn.userId, groupId), rid: msg.rid });
  });
  gateway.on('clan_leave', (conn, msg) => { leave(v.id(msg.groupId, 'clan', { field: 'groupId' }), conn); });
  for (const type of ['clan_say', 'clan_read']) {
    gateway.on(type, (conn, msg) => { clanAccess.check({ id: conn.userId }, v.id(msg.groupId, 'clan', { field: 'groupId' }), 'chat'); throw pending(); });
  }
  gateway.onDisconnect((conn) => { for (const groupId of [...open.keys()]) leave(groupId, conn); });
  clanAccess.onGone((groupId, userId) => { for (const conn of [...(open.get(groupId) ?? [])]) if (conn.userId === userId) leave(groupId, conn); });
  ctx.registry.onClose(() => { for (const { timer } of dots.values()) clearTimeout(timer); dots.clear(); });

  ctx.services.clanLive = { send, state, dot, watchers: (groupId) => open.get(groupId)?.size ?? 0 };
}
