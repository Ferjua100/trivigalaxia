// Clásicos · INVITACIONES a amigos conectados (docs/CLASICOS.md §7). Igual que board-lib/invites.js:
//   send(conn, userId) · reply(conn, id, accept) · pendingFor(userId, tables) · forgetUser(userId) · clear() · size()
import { randomBytes } from 'node:crypto';
import { CLASSICS_MODE, LIMITS, S2C } from '../../../shared/clasicos/online.js';
import { errors } from '../../lib/errors.js';
import { tableError } from './errors.js';
import { seated } from './views.js';

export function createInvites(hub) {
  const { ctx } = hub, { users, friends } = ctx.services;
  /** @type {Map<string, { id: string, code: string, game: string, from: number, to: number, expiresAt: number, timer: object }>} */
  const invites = new Map();
  const list = () => [...invites.values()];

  function view({ id, code, game, from: userId, expiresAt }) {
    const from = users.getById(userId);
    return { id, code, game, mode: CLASSICS_MODE, from: from && users.toPublic(from), expiresAt };
  }
  function discard(invite) { invite.timer.cancel(); invites.delete(invite.id); }
  /** `tables`: lo que sabe enseñar esa pestaña; de un juego que no conoce, ni se le dice. */
  const pendingFor = (userId, tables) => list().filter((invite) => invite.to === userId && tables >= (hub.games[invite.game]?.client ?? 1) && hub.rooms.get(invite.code)?.phase === 'lobby').map(view);

  function send(conn, to) {
    const { room, member } = hub.seatOf(conn), game = hub.gameOf(room);
    if (room.phase !== 'lobby') throw tableError('wrong_phase', { message: 'Solo se puede invitar mientras se espera.' });
    hub.assertOn(room.game);
    hub.assertAllowed(hub.freshUser(conn), 'room');
    const target = users.getById(to);
    if (!target || !friends.areFriends(member.userId, to)) throw tableError('not_friends');
    hub.extra(room, 'gate', target, 'invite');
    if (target.onlinePermission === 'off') throw tableError('friend_unavailable');
    if (!ctx.gateway.isUserOnline(to)) throw tableError('friend_offline');
    const tabs = ctx.gateway.connectionsOfUser(to).filter((other) => other.tables >= game.client);
    if (!tabs.length) throw tableError('friend_unavailable', { message: 'Dile que recargue la página.' });
    if (hub.seatOfKey(`u${to}`)?.room === room) throw tableError('already_in_room', { message: 'Ya está en tu sala.', details: { code: room.code, game: CLASSICS_MODE } });
    if (room.banned.has(`u${to}`)) throw tableError('banned', { message: `${target.username} no puede volver a entrar en esta sala.` });      // no se avisa a quien luego no podría pasar
    if (seated(room).length >= game.seats.max(room.config)) throw tableError('room_full', { message: 'La sala está llena.' });
    const mine = list().filter((invite) => invite.from === member.userId), again = mine.filter((invite) => invite.to === to && invite.code === room.code);
    if (mine.length - again.length >= LIMITS.invites) throw errors.rateLimited('Has enviado muchas invitaciones. Espera a que te contesten.');
    again.forEach(discard);
    const { inviteMs } = hub.timings, invite = { id: randomBytes(8).toString('hex'), code: room.code, game: room.game, from: member.userId, to, expiresAt: ctx.now() + inviteMs, timer: null };
    invite.timer = hub.later(inviteMs, () => invites.delete(invite.id));
    invites.set(invite.id, invite);
    for (const other of tabs) other.send({ t: S2C.invite, now: ctx.now(), invite: view(invite) });
    return invite;
  }

  /** @returns {boolean} si ha entrado en la sala (con ESTA conexión) */
  function reply(conn, id, accept) {
    const invite = invites.get(id);
    if (!invite || invite.to !== conn.userId || invite.expiresAt < ctx.now()) throw tableError('invite_expired');
    if (accept) hub.joinRoom(conn, invite.code);      // si no se puede entrar, la invitación sigue en pie hasta que caduque
    discard(invite);
    ctx.gateway.sendToUser(invite.from, { t: S2C.inviteResult, id, userId: conn.userId, username: users.getById(conn.userId)?.username ?? null, accepted: accept });
    return accept;
  }

  return {
    send, reply, pendingFor, size: () => invites.size,
    clear() { list().forEach(discard); },
    /** Las que ha mandado o recibido una cuenta que se borra. */
    forgetUser(userId) { list().filter((invite) => invite.from === userId || invite.to === userId).forEach(discard); },
  };
}
