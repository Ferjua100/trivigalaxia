// «El Gran Viaje» en línea: registra en la pasarela los mensajes `bd_…` (docs/TABLERO-ONLINE.md §4) y los traduce a operaciones del
// hub (board-lib/). Aquí solo hay validación, límites de frecuencia (BOARD_RATES) y respuesta. Modelo: realtime/crosswords.js.
// Solo cuentas: la pasarela rechaza a los invitados en todo lo que no se registra con `guests: true`.
//
// OJO: se carga antes que crosswords.js y online.js (orden alfabético): ctx.services.crosswordRooms y ctx.services.online se miran al
// usarlos, no al registrar. El hub queda en ctx.services.boardRooms, para las rutas, los otros dos hubs y los tests:
//   srv.services.boardRooms.setTimings({ scale: 0.01 })
import { MUTE_MESSAGES } from '../../shared/emotes.js';
import { MAPS } from '../../shared/tablero/mapas/datos.js';
import { ITEMS, LEVERS } from '../../shared/tablero/mecanicas.js';
import { BOARD_CONFIG, BOARD_RATES, C2S, S2C } from '../../shared/tablero/online.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { createHub } from './board-lib/hub.js';
import { parseRoomCode, rtError } from './lib/config.js';
import { createEmotes, fellowIn, mute } from './lib/emotes.js';

// Códigos que no existen, por IP: el mismo contador que en las otras salas, para que probar a ciegas cueste igual.
const JOIN_MISSES_PER_IP = Object.freeze({ windowMs: 60_000, max: 60 });
const JOIN_MISS_MESSAGE = 'Has probado muchos códigos seguidos. Espera un poquito.';
const TOO_FAST = '¡Qué deprisa! Espera un poquito y sigue.';

const cell = (value, field) => v.int(value, 'casilla', { field, min: 0, max: 200 });
const id = (value, label, field) => v.string(value, label, { field, min: 1, max: 64 });
const oneOf = (value, label, field, list) => v.oneOf(value, label, list, { field });
/** Lo que lleva cada mensaje de partida, además de `seq`. Lo que no está aquí no pasa. */
const PLAYS = Object.freeze({
  roll: () => ({}),
  retry: () => ({}),
  item: (msg) => ({ id: oneOf(msg.id, 'objeto', 'id', Object.keys(ITEMS)), n: v.int(msg.n, 'número', { field: 'n', min: 1, max: 6, optional: msg.id === 'dados' }) }),
  number: (msg) => ({ n: v.int(msg.n, 'número', { field: 'n', min: 1, max: 6 }) }),
  go: (msg) => ({ to: cell(msg.to, 'to') }),
  lever: (msg) => ({ lever: oneOf(msg.lever, 'palanca', 'lever', [...LEVERS]) }),
  planet: (msg) => ({ packId: id(msg.packId, 'planeta', 'packId') }),
  answer: (msg) => ({ answer: msg.answer }),                                    // la mira services/questions.js, que sabe de qué clase es
  next: () => ({}),
  station: (msg) => ({ cell: msg.cell === null ? null : cell(msg.cell, 'cell') }),
  play: (msg) => ({ n: v.int(msg.n, 'jugada', { field: 'n', min: 1, max: 10_000 }), play: msg.play }),
  card: (msg) => ({ id: oneOf(msg.id, 'objeto', 'id', Object.keys(ITEMS)) }),
  here: () => ({}),
  guess: (msg) => ({ n: v.int(msg.n, 'número', { field: 'n', min: 1, max: 6 }) }),
});
/** Con qué se contesta a cada uno. Los demás, con la instantánea. */
const REPLIES = Object.freeze({ answer: S2C.taken, play: S2C.mini, card: S2C.mini, guess: S2C.guess });

export default function register(ctx) {
  const { gateway } = ctx;
  if (ctx.services.boardRooms) throw new Error('El servicio «boardRooms» ya existe');
  const hub = createHub(ctx);
  ctx.services.boardRooms = hub;
  ctx.registry.onClose(() => hub.close());
  ctx.services.control.onChange(() => hub.controlChanged());

  const limit = (conn, name, message) => ctx.limiter.consume(`bd-${name}`, conn.key, BOARD_RATES[name], message);
  const takeEmote = createEmotes(ctx, { bucket: 'bd-emote', rule: BOARD_RATES.emote, by: 'i', word: 'gesto' });
  /** `reply`: tipo del mensaje que contesta a este; es el que lleva de vuelta el `rid`. */
  const on = (type, reply, handler) => gateway.on(type, (conn, msg) => hub.attend(conn, msg, reply, handler));

  gateway.onConnect((conn) => hub.connected(conn));
  gateway.onDisconnect((conn) => hub.disconnected(conn));

  on(C2S.session, S2C.session, (conn) => hub.send(conn, hub.views.sessionFor(conn)));

  // ───────── salas ─────────

  on(C2S.create, S2C.room, (conn, msg) => {
    limit(conn, 'create', 'Has creado muchas salas seguidas. Espera un poquito.');
    hub.createRoom(conn, msg.config);
  });
  on(C2S.join, S2C.room, (conn, msg) => {
    limit(conn, 'join', JOIN_MISS_MESSAGE);
    const code = parseRoomCode(msg.code);
    const misses = ctx.limiter.peek('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
    if (!misses.allowed) throw errors.rateLimited(JOIN_MISS_MESSAGE, { retryAfterSeconds: Math.ceil(misses.retryAfterMs / 1000) });
    try {
      hub.joinRoom(conn, code);
    } catch (err) {
      if (err?.code === 'room_not_found') ctx.limiter.hit('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
      throw err;
    }
  });
  on(C2S.resume, S2C.room, (conn) => hub.resume(conn));
  on(C2S.leave, S2C.left, (conn) => {
    const seat = hub.seatOfKey(conn.key);
    if (!seat) throw rtError('not_in_room', 'No estás en ninguna sala.', 409);
    // Salir desde otra pestaña también vale: el asiento es de la cuenta, no de la conexión.
    if (seat.member.conn !== conn) hub.send(conn, { t: S2C.left, code: seat.room.code, reason: 'left' });
    hub.leave(seat.room, seat.member, 'left');
  });
  on(C2S.config, S2C.room, (conn, msg) => {
    const { room, member } = hub.hostSeatOf(conn);
    limit(conn, 'config', TOO_FAST);
    hub.configure(room, member, msg.config);
  });
  on(C2S.difficulty, S2C.room, (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'config', TOO_FAST);
    hub.setDifficulty(room, member, oneOf(msg.difficulty, 'dificultad', 'difficulty', [...BOARD_CONFIG.difficulties]));
  });
  on(C2S.start, S2C.room, (conn) => hub.game.start(hub.hostSeatOf(conn).room));
  on(C2S.again, S2C.room, (conn) => hub.game.again(hub.hostSeatOf(conn).room));
  on(C2S.skip, S2C.room, (conn) => hub.game.skip(hub.hostSeatOf(conn).room));
  on(C2S.vote, S2C.room, (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'act', TOO_FAST);
    hub.game.vote(room, member, oneOf(msg.mapa, 'mapa', 'mapa', MAPS.map((map) => map.id)));
  });
  on(C2S.kick, S2C.room, (conn, msg) => hub.kick(hub.hostSeatOf(conn).room, v.string(msg.playerId, 'jugador', { field: 'playerId', min: 2, max: 8 })));

  // ───────── invitaciones y gestos ─────────

  on(C2S.invite, S2C.inviteSent, (conn, msg) => {
    const to = v.id(msg.userId, 'jugador', { field: 'userId' });
    limit(conn, 'invite', 'Has enviado muchas invitaciones. Espera un poquito.');
    const invite = hub.invites.send(conn, to);
    hub.send(conn, { t: S2C.inviteSent, inviteId: invite.id, userId: to, expiresAt: invite.expiresAt });
    const { room, member } = hub.seatOf(conn);
    hub.send(conn, hub.views.roomFor(room, member));                            // `you.invited` ha cambiado
  });
  on(C2S.inviteReply, S2C.room, (conn, msg) => {
    hub.invites.reply(conn, v.string(msg.inviteId, 'invitación', { field: 'inviteId', min: 1, max: 40 }), v.boolean(msg.accept, 'aceptar', { field: 'accept' }));
  });
  on(C2S.emote, S2C.emote, (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    const what = takeEmote(conn, msg, member, { moment: hub.views.emoteMoment(room, member), game: room.game?.id ?? null, fellow: fellowIn(room.players) });
    hub.broadcastFrom(room, member, { t: S2C.emote, playerId: member.id, ...what });
  });
  on(MUTE_MESSAGES.board, S2C.room, (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'config', TOO_FAST);
    mute(member, msg, fellowIn(room.players));
    hub.send(conn, hub.views.roomFor(room, member));
  });

  // ───────── partida ─────────

  for (const [action, read] of Object.entries(PLAYS)) {
    on(C2S[action], REPLIES[action] ?? S2C.room, (conn, msg) => {
      const { room, member } = hub.seatOf(conn);
      limit(conn, action === 'play' ? 'play' : 'act', TOO_FAST);
      const seq = ['here', 'guess'].includes(action) ? 0 : v.int(msg.seq, 'movimiento', { field: 'seq', min: 0, max: 1_000_000_000 });
      hub.game.act(room, member, action, { ...read(msg), seq });
    });
  }
}
