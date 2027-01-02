// El clan de la clase por WebSocket (docs/CLAN.md §16.2): quién tiene el chat abierto y cómo se reparte. Deja ctx.services.clanLive:
//
//   send(groupId, msg, { authorId, except })   a quien tiene el chat abierto Y está en clanAccess.recipients(), leído de la base en ESE envío
//   toUser(groupId, userId, msg)               solo a esa persona, si lo tiene abierto y puede
//   state(groupId, userId)                     `clan_state` nuevo para quien lo tiene abierto (o solo para esa persona)
//   dot(groupId, what, authorId)               `clan_dot`, el único aviso de punto: 'chat' a quien puede leerlo, 'clan' a toda la clase. Sin contenido ni motivo; con 'clan' lleva
//                                              `front`, para que quien tiene la portada abierta la ponga al día sin pedirla con cada mensaje del chat
//
// La lista de aquí solo sirve para NO mandar de más: a quien no lo tiene abierto no le llega lo escrito. Quién puede recibirlo lo dice clanAccess.js cada vez.
import { CLAN } from '../../shared/clan.js';
import { v } from '../lib/validate.js';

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
  function toUser(groupId, userId, msg) {
    if (open.has(groupId)) gateway.broadcast(watching(groupId, clanAccess.audience(groupId)).filter((conn) => conn.userId === userId), { ...msg, groupId });
  }
  const stateMessage = (userId, groupId) => ({ t: 'clan_state', groupId, ...clanChat.stateFor(userId, groupId) });
  function state(groupId, userId = null) {
    for (const conn of watching(groupId, clanAccess.audience(groupId))) if (userId === null || conn.userId === userId) conn.send(stateMessage(conn.userId, groupId));
  }

  function sendDot(groupId, what, authorId) {
    const now = clanAccess.stateOf(groupId);
    if (!now.on) return;
    // por el chat no se avisa a quien ha pedido «No avisarme»
    const not = new Set(what === 'chat' ? clanChat.dotOff(groupId) : []), ids = what === 'chat' ? clanAccess.recipients(groupId, authorId) : ctx.services.groups.memberIds(groupId);
    for (const id of ids) if (!not.has(id) && id !== authorId && id !== now.group.teacherId) gateway.sendToUser(id, { t: 'clan_dot', groupId, ...(what === 'clan' && { front: true }) });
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
    if (clanAccess.check({ id: conn.userId }, groupId, 'chat').teacher) clanChat.look(groupId);
    if (!open.has(groupId)) open.set(groupId, new Set());
    open.get(groupId).add(conn);
    // al volver de un corte: antes, lo que falta; si es demasiado, que recargue
    const after = v.int(msg.after, 'último mensaje', { field: 'after', min: 0, default: null }), missed = after === null ? [] : clanChat.missed(conn.userId, groupId, after);
    for (const m of missed ?? []) conn.send({ t: 'clan_msg', groupId, m });
    conn.send({ ...stateMessage(conn.userId, groupId), ...(missed === null && { reload: true }), rid: msg.rid });
  });
  gateway.on('clan_leave', (conn, msg) => { leave(v.id(msg.groupId, 'clan', { field: 'groupId' }), conn); });
  gateway.on('clan_say', (conn, msg) => {
    const groupId = v.id(msg.groupId, 'clan', { field: 'groupId' }), cid = v.string(msg.cid, 'cid', { max: 60, default: null });
    const sent = clanChat.say(conn.userId, groupId, { kind: msg.kind, body: msg.body, sure: msg.sure === true, cid });
    conn.send({ t: 'clan_said', groupId, cid, id: sent.id, wait: clanChat.stateFor(conn.userId, groupId).me.wait, rid: msg.rid });
    sent.deliver();
  });
  gateway.on('clan_read', (conn, msg) => {
    const groupId = v.id(msg.groupId, 'clan', { field: 'groupId' });
    clanAccess.check({ id: conn.userId }, groupId, 'chat');
    clanChat.markRead(conn.userId, groupId, v.id(msg.id, 'mensaje', { field: 'id' }));
  });
  gateway.onDisconnect((conn) => { for (const groupId of [...open.keys()]) leave(groupId, conn); });
  clanAccess.onGone((groupId, userId) => { for (const conn of [...(open.get(groupId) ?? [])]) if (conn.userId === userId) leave(groupId, conn); });
  ctx.registry.onClose(() => { for (const { timer } of dots.values()) clearTimeout(timer); dots.clear(); });

  ctx.services.clanLive = {
    send, toUser, state, dot, watchers: (groupId) => open.get(groupId)?.size ?? 0, openGroups: () => [...open.keys()],
    isWatching: (groupId, userId) => [...(open.get(groupId) ?? [])].some((conn) => conn.userId === userId),
  };
}
