// Invitar a un amigo conectado a una sala de crucigramas. Caducan solas y no llevan texto. Mismas reglas que en lib/invites.js,
// con mensajes propios (cw_invite…): una pestaña de la versión anterior no sabría qué hacer con ellas.
import { randomBytes } from 'node:crypto';
import { CROSSWORD_ONLINE } from '../../../shared/crosswords.js';
import { errors } from '../../lib/errors.js';
import { rtError } from '../lib/config.js';
import { activePlayers } from './views.js';

const MAX_PENDING_PER_SENDER = 8;

export function createInvites(hub) {
  const { ctx } = hub;
  const { users, friends } = ctx.services;
  /** @type {Map<string, { id: string, code: string, from: number, to: number, expiresAt: number, timer: object }>} */
  const invites = new Map();

  function view(invite) {
    const from = users.getById(invite.from);
    return { id: invite.id, code: invite.code, mode: hub.rooms.get(invite.code)?.mode ?? 'race', from: from && users.toPublic(from), expiresAt: invite.expiresAt };
  }
  function discard(invite) { invite.timer.cancel(); invites.delete(invite.id); }
  /** Se quejó de un mensaje de quien le invita: no le llega, y quien invita ve lo mismo que si no le contestaran. */
  const isQuiet = (invite) => Boolean(ctx.services.crosswordMessages?.isQuiet(invite.from, invite.to));
  const pendingFor = (userId) => [...invites.values()].filter((invite) => invite.to === userId && !isQuiet(invite) && hub.rooms.get(invite.code)?.phase === 'lobby').map(view);

  function send(conn, to) {
    const { room, member } = hub.seatOf(conn);
    if (room.phase !== 'lobby') throw rtError('wrong_phase', 'Solo se puede invitar mientras se espera.');
    hub.assertOn();
    hub.assertAllowed(hub.freshUser(conn), 'room');
    const target = users.getById(to);
    if (!target || !friends.areFriends(member.userId, to)) throw rtError('not_friends', 'Solo puedes invitar a tus amigos.', 403);
    if (target.onlinePermission === 'off') throw rtError('friend_unavailable', 'Ese amigo no puede jugar online ahora.');
    if (!ctx.gateway.isUserOnline(to)) throw rtError('friend_offline', 'Ese amigo no está conectado ahora.');
    if (hub.seatOfKey(`u${to}`)?.room === room) throw rtError('already_in_room', 'Ese amigo ya está en tu sala.', 409, { code: room.code, game: 'crosswords' });
    if (activePlayers(room).length >= CROSSWORD_ONLINE.modes[room.mode].max) throw rtError('room_full', 'La sala está llena.');
    const mine = [...invites.values()].filter((invite) => invite.from === member.userId);
    const again = mine.filter((invite) => invite.to === to && invite.code === room.code);
    if (mine.length - again.length >= MAX_PENDING_PER_SENDER) throw errors.rateLimited('Has enviado muchas invitaciones. Espera a que te contesten.');
    again.forEach(discard);
    const { inviteTtlMs } = hub.timings;
    const invite = { id: randomBytes(8).toString('hex'), code: room.code, from: member.userId, to, expiresAt: ctx.now() + inviteTtlMs, timer: hub.later(inviteTtlMs, () => invites.delete(invite.id)) };
    invites.set(invite.id, invite);
    if (!isQuiet(invite)) ctx.gateway.sendToUser(to, { t: 'cw_invite', now: ctx.now(), invite: view(invite) });
    return invite;
  }

  /** @returns {boolean} si ha entrado en la sala (con ESTA conexión) */
  function reply(conn, id, accept) {
    const invite = invites.get(id);
    if (!invite || invite.to !== conn.userId || invite.expiresAt < ctx.now()) throw rtError('invite_expired', 'Esa invitación ya no vale.', 410);
    if (accept) hub.joinRoom(conn, invite.code);      // si no se puede entrar, la invitación sigue en pie hasta que caduque
    discard(invite);
    ctx.gateway.sendToUser(invite.from, { t: 'cw_invite_result', inviteId: id, userId: conn.userId, username: users.getById(conn.userId)?.username ?? null, accepted: accept });
    return accept;
  }

  return {
    send, reply, pendingFor, size: () => invites.size,
    clear() { [...invites.values()].forEach(discard); },
    /** Las que ha mandado o recibido una cuenta que se borra. */
    forgetUser(userId) { [...invites.values()].filter((invite) => invite.from === userId || invite.to === userId).forEach(discard); },
  };
}
