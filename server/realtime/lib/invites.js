// Invitaciones a una sala privada: un jugador de la sala avisa en tiempo real a un AMIGO conectado,
// que puede aceptar (entra en la sala) o rechazar. Caducan solas. Sin texto libre.
import { randomBytes } from 'node:crypto';
import { ONLINE_MODES } from '../../../shared/constants.js';
import { errors } from '../../lib/errors.js';
import { rtError } from './config.js';
import { activePlayers } from './views.js';

const MAX_PENDING_PER_SENDER = 8;

export function createInvites(hub) {
  const { ctx } = hub;
  /** @type {Map<string, { id: string, code: string, fromUserId: number, toUserId: number, expiresAt: number, timer: object }>} */
  const invites = new Map();

  function view(invite) {
    const { users } = ctx.services;
    const from = users.getById(invite.fromUserId);
    return { id: invite.id, code: invite.code, mode: 'private', from: from ? users.toPublic(from) : null, expiresAt: invite.expiresAt };
  }

  function discard(invite) {
    invite.timer.cancel();
    invites.delete(invite.id);
  }

  const pendingOf = (predicate) => [...invites.values()].filter(predicate);

  /** Se quejó de un mensaje de quien le invita (docs/CRUCIGRAMAS.md §12.1): no le llega, y quien invita ve lo mismo que si no le contestaran. */
  const isQuiet = (invite) => Boolean(ctx.services.crosswordMessages?.isQuiet(invite.fromUserId, invite.toUserId));

  /** Invitaciones vivas que ha recibido un jugador (para el mensaje `session`). */
  const pendingFor = (userId) => pendingOf((invite) => invite.toUserId === userId && hub.rooms.has(invite.code) && !isQuiet(invite)).map(view);

  function assertCanInvite(room, inviter, toUserId) {
    const { users, presence } = ctx.services;
    const target = users.getById(toUserId);
    if (!target) throw errors.notFound('No encontramos a ese jugador.');
    if (!presence.areFriends(inviter.userId, toUserId)) throw rtError('not_friends', 'Solo puedes invitar a tus amigos.', 403);
    if (target.onlinePermission === 'off') throw rtError('friend_unavailable', 'Ese amigo no puede jugar online ahora.', 409);
    if (!presence.isOnline(toUserId)) throw rtError('friend_offline', 'Ese amigo no está conectado ahora.', 409);
    if (hub.seatOfKey(`u${toUserId}`)?.room === room) throw rtError('already_in_room', 'Ese amigo ya está en tu sala.', 409);
    if (activePlayers(room).length >= ONLINE_MODES[room.mode].maxPlayers) throw rtError('room_full', 'La sala está llena.', 409);
  }

  /**
   * Envía una invitación desde la sala privada (en espera) del que invita.
   * @returns {{ id: string, userId: number, expiresAt: number }}
   */
  function send(conn, toUserId) {
    const { room, member } = hub.seatOf(conn);
    if (room.mode !== 'private' || room.phase !== 'lobby') throw rtError('wrong_phase', 'Solo se puede invitar desde una sala privada que aún no ha empezado.');
    hub.assertAllowed(hub.freshUser(conn), 'room');
    assertCanInvite(room, member, toUserId);
    const mine = pendingOf((invite) => invite.fromUserId === member.userId);
    // Volver a invitar al mismo amigo a la misma sala renueva la invitación en vez de duplicarla.
    for (const invite of mine.filter((old) => old.toUserId === toUserId && old.code === room.code)) discard(invite);
    if (mine.length >= MAX_PENDING_PER_SENDER) throw errors.rateLimited('Has enviado muchas invitaciones. Espera a que te contesten.');
    const invite = { id: randomBytes(8).toString('hex'), code: room.code, fromUserId: member.userId, toUserId, expiresAt: ctx.now() + hub.timings.inviteTtlMs, timer: null };
    invite.timer = hub.later(hub.timings.inviteTtlMs, () => invites.delete(invite.id));
    invites.set(invite.id, invite);
    if (!isQuiet(invite)) ctx.gateway.sendToUser(toUserId, { t: 'invite', now: ctx.now(), invite: view(invite) });
    return { id: invite.id, userId: toUserId, expiresAt: invite.expiresAt };
  }

  /**
   * El invitado contesta. Si acepta, entra en la sala con ESTA conexión (mismas reglas que room_join).
   * @returns {object|null} la sala si ha entrado
   */
  function reply(conn, inviteId, accept) {
    const invite = invites.get(inviteId);
    if (!invite || invite.toUserId !== conn.userId || invite.expiresAt < ctx.now()) throw rtError('invite_expired', 'Esa invitación ya no vale.', 410);
    discard(invite);
    const { users } = ctx.services;
    const notifyInviter = (accepted) => ctx.gateway.sendToUser(invite.fromUserId, {
      t: 'invite_result', inviteId: invite.id, userId: conn.userId, username: users.getById(conn.userId)?.username ?? null, accepted,
    });
    if (!accept) {
      notifyInviter(false);
      return null;
    }
    const room = hub.joinRoom(conn, invite.code);
    notifyInviter(true);
    return room;
  }

  function clear() {
    for (const invite of [...invites.values()]) discard(invite);
  }

  return { send, reply, pendingFor, clear, size: () => invites.size };
}
