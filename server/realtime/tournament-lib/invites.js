// Modo torneo · INVITACIONES a amigos conectados (docs/TORNEO.md §8.1): solo con amigos y en la espera. Como board-lib/invites.js.
//   send(conn, userId) · reply(conn, id, accept) · pendingFor(userId) · closeFor(code) · forgetUser(userId) · clear() · size()
import { randomBytes } from 'node:crypto';
import { LIMITS, S2C, TOURNAMENT_MODE } from '../../../shared/torneo/online.js';
import { errors } from '../../lib/errors.js';
import { rtError } from '../lib/config.js';

export function createInvites(hub) {
  const { ctx } = hub;
  const { users, friends } = ctx.services;
  /** @type {Map<string, { id: string, code: string, from: number, to: number, expiresAt: number, timer: object }>} */
  const invites = new Map();
  const list = () => [...invites.values()];
  const wired = (userId) => ctx.gateway.connectionsOfUser(userId).filter((conn) => conn.tournament);

  function view({ id, code, from, expiresAt }) {
    const user = users.getById(from);
    return { id, code, game: TOURNAMENT_MODE.id, mode: TOURNAMENT_MODE.id, from: user && { id: user.id, username: user.username, avatar: user.equipped.avatar }, expiresAt };
  }
  const forget = (invite) => { invite.timer.cancel(); invites.delete(invite.id); };
  /** Ya no vale: se quita de la pantalla de quien la recibió. @param {'expired'|'gone'} reason */
  function close(invite, reason) {
    forget(invite);
    for (const conn of wired(invite.to)) conn.send({ t: S2C.inviteClosed, inviteId: invite.id, reason });
  }
  const pendingFor = (userId) => list().filter((invite) => invite.to === userId && hub.rooms.get(invite.code)?.phase === 'lobby').map(view);

  function send(conn, to) {
    const { tour, member } = hub.seatOf(conn);
    if (tour.kind !== 'friends') throw rtError('wrong_phase', 'A un torneo de clase se entra con el código.');
    hub.inLobby(tour);
    hub.assertOn(tour.kind);
    hub.assertAllowed(ctx.services.online.freshUser(conn));
    const target = users.getById(to);
    if (!target || !friends.areFriends(member.userId, to)) throw rtError('not_friends', 'Solo puedes invitar a tus amigos.', 403);
    if (target.onlinePermission === 'off') throw rtError('friend_unavailable', 'Ese amigo no puede jugar online ahora.');
    if (!ctx.gateway.isUserOnline(to)) throw rtError('friend_offline', 'Ese amigo no está conectado ahora.');
    if (!wired(to).length) throw rtError('friend_unavailable', 'Ese amigo tiene que recargar la página para jugar a esto.');
    if (hub.seatOfKey(`u${to}`)?.room === tour) throw rtError('already_in_room', 'Ese amigo ya está en el torneo.', 409, { code: tour.code, game: TOURNAMENT_MODE.id });
    if (tour.locked) throw rtError('room_locked', 'La sala está cerrada: ya no puede entrar nadie más.', 403);
    if (hub.peopleOf(tour).length >= TOURNAMENT_MODE.maxPlayers) throw rtError('room_full', 'La sala está llena.');
    const mine = list().filter((invite) => invite.from === member.userId), again = mine.filter((invite) => invite.to === to && invite.code === tour.code);
    if (mine.length - again.length >= LIMITS.invitesPending) throw errors.rateLimited('Has enviado muchas invitaciones. Espera a que te contesten.');
    again.forEach(forget);
    const { inviteMs } = hub.timings, invite = { id: randomBytes(8).toString('hex'), code: tour.code, from: member.userId, to, expiresAt: ctx.now() + inviteMs, timer: null };
    invite.timer = hub.later(inviteMs, () => close(invite, 'expired'));
    invites.set(invite.id, invite);
    for (const other of wired(to)) other.send({ t: S2C.invite, now: ctx.now(), invite: view(invite) });
    hub.send(conn, { t: S2C.inviteSent, inviteId: invite.id, userId: to, expiresAt: invite.expiresAt });
  }

  function reply(conn, id, accept) {
    const invite = invites.get(id);
    if (!invite || invite.to !== conn.userId || invite.expiresAt < ctx.now()) throw rtError('invite_expired', 'Esa invitación ya no vale.', 410);
    if (accept) hub.join(conn, invite.code);                        // si no se puede entrar, sigue en pie hasta que caduque
    forget(invite);
    for (const other of wired(conn.userId)) if (other !== conn) other.send({ t: S2C.inviteClosed, inviteId: id, reason: 'answered' });
    ctx.gateway.sendToUser(invite.from, { t: S2C.inviteResult, inviteId: id, userId: conn.userId, username: users.getById(conn.userId)?.username ?? null, accepted: accept });
  }

  return {
    send, reply, pendingFor, size: () => invites.size,
    /** El torneo ha empezado o se ha cerrado. */
    closeFor(code) { for (const invite of list()) if (invite.code === code) close(invite, 'gone'); },
    clear() { list().forEach(forget); },
    /** Las que ha mandado o recibido una cuenta que se borra. */
    forgetUser(userId) { for (const invite of list()) if (invite.from === userId || invite.to === userId) close(invite, 'gone'); },
  };
}
