// «El Gran Viaje» en línea · INVITACIONES a amigos conectados (docs/TABLERO-ONLINE.md §4.4). Igual que crosswords-lib/invites.js:
//   send(conn, userId) · reply(conn, id, accept) · pendingFor(userId) · forgetUser(userId) · clear() · size()
// y además invitedBy(userId, code): a quién ha invitado a esta sala y aún no ha contestado (you.invited).
import { randomBytes } from 'node:crypto';
import { BOARD_MODE, S2C } from '../../../shared/tablero/online.js';
import { errors } from '../../lib/errors.js';
import { rtError } from '../lib/config.js';
import { activePlayers } from './views.js';

const MAX_PENDING_PER_SENDER = 8;

export function createInvites(hub) {
  const { ctx } = hub;
  const { users, friends } = ctx.services;
  /** @type {Map<string, { id: string, code: string, from: number, to: number, expiresAt: number, timer: object }>} */
  const invites = new Map();
  const list = () => [...invites.values()];

  function view(invite) {
    const from = users.getById(invite.from);
    return { id: invite.id, code: invite.code, game: BOARD_MODE.id, mode: BOARD_MODE.id, from: from && users.toPublic(from), expiresAt: invite.expiresAt };
  }
  function discard(invite) { invite.timer.cancel(); invites.delete(invite.id); }
  const pendingFor = (userId) => list().filter((invite) => invite.to === userId && hub.rooms.get(invite.code)?.phase === 'lobby').map(view);
  const invitedBy = (userId, code) => list().filter((invite) => invite.from === userId && invite.code === code).map((invite) => invite.to);
  /** Quien invitó ve en su pantalla que ya no está pendiente. */
  function refresh(invite) {
    const seat = hub.seatOfKey(`u${invite.from}`);
    if (seat?.room.code === invite.code && !seat.room.closed) hub.send(seat.member.conn, hub.views.roomFor(seat.room, seat.member));
  }

  function send(conn, to) {
    const { room, member } = hub.seatOf(conn);
    if (room.phase !== 'lobby') throw rtError('wrong_phase', 'Solo se puede invitar mientras se espera.');
    hub.assertOn();
    hub.assertAllowed(hub.freshUser(conn), 'room');
    const target = users.getById(to);
    if (!target || !friends.areFriends(member.userId, to)) throw rtError('not_friends', 'Solo puedes invitar a tus amigos.', 403);
    if (target.onlinePermission === 'off') throw rtError('friend_unavailable', 'Ese amigo no puede jugar online ahora.');
    if (!ctx.gateway.isUserOnline(to)) throw rtError('friend_offline', 'Ese amigo no está conectado ahora.');
    if (ctx.gateway.connectionsOfUser(to).every((other) => !other.board)) throw rtError('friend_unavailable', 'Ese amigo tiene que recargar la página para jugar a esto.');
    if (hub.seatOfKey(`u${to}`)?.room === room) throw rtError('already_in_room', 'Ese amigo ya está en tu sala.', 409, { code: room.code, game: BOARD_MODE.id });
    if (activePlayers(room).length >= BOARD_MODE.maxPlayers) throw rtError('room_full', 'La sala está llena.');
    const mine = list().filter((invite) => invite.from === member.userId);
    const again = mine.filter((invite) => invite.to === to && invite.code === room.code);
    if (mine.length - again.length >= MAX_PENDING_PER_SENDER) throw errors.rateLimited('Has enviado muchas invitaciones. Espera a que te contesten.');
    again.forEach(discard);
    const { inviteTtlMs } = hub.timings;
    const invite = { id: randomBytes(8).toString('hex'), code: room.code, from: member.userId, to, expiresAt: ctx.now() + inviteTtlMs, timer: null };
    invite.timer = hub.later(inviteTtlMs, () => { invites.delete(invite.id); refresh(invite); });
    invites.set(invite.id, invite);
    for (const other of ctx.gateway.connectionsOfUser(to)) if (other.board) other.send({ t: S2C.invite, now: ctx.now(), invite: view(invite) });
    return invite;
  }

  /** @returns {boolean} si ha entrado en la sala (con ESTA conexión) */
  function reply(conn, id, accept) {
    const invite = invites.get(id);
    if (!invite || invite.to !== conn.userId || invite.expiresAt < ctx.now()) throw rtError('invite_expired', 'Esa invitación ya no vale.', 410);
    if (accept) hub.joinRoom(conn, invite.code);      // si no se puede entrar, la invitación sigue en pie hasta que caduque
    discard(invite);
    ctx.gateway.sendToUser(invite.from, { t: S2C.inviteResult, inviteId: id, userId: conn.userId, username: users.getById(conn.userId)?.username ?? null, accepted: accept });
    refresh(invite);
    return accept;
  }

  return {
    send, reply, pendingFor, invitedBy, size: () => invites.size,
    clear() { list().forEach(discard); },
    /** Las que ha mandado o recibido una cuenta que se borra. */
    forgetUser(userId) { list().filter((invite) => invite.from === userId || invite.to === userId).forEach(discard); },
  };
}
