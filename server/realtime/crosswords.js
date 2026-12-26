// Crucigramas en línea: registra en la pasarela los mensajes `cw_…` (docs/CRUCIGRAMAS.md §6.6) y los traduce a operaciones del hub
// (crosswords-lib/). Aquí solo hay validación, límites de frecuencia y respuesta; las reglas están en crosswords-lib/.
// Solo cuentas: la pasarela rechaza a los invitados en todo lo que no se registra con `guests: true`.
//
// OJO: se carga antes que online.js (orden alfabético), así que ctx.services.online se mira al usarlo, no al registrar.
// El hub queda en ctx.services.crosswordRooms, para las rutas, para el hub del Trivial y para los tests:
//   srv.services.crosswordRooms.setTimings({ countdownMs: 30 })
import { CROSSWORD_ONLINE } from '../../shared/crosswords.js';
import { MUTE_MESSAGES } from '../../shared/emotes.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { parseRoomCode, rtError } from './lib/config.js';
import { createEmotes, fellowIn, mute } from './lib/emotes.js';
import { createHub } from './crosswords-lib/hub.js';
import { emoteMoment, snapshotFor } from './crosswords-lib/views.js';

const RATES = Object.freeze({
  create: { windowMs: 60_000, max: 10 },
  join: { windowMs: 60_000, max: 20 },
  queue: { windowMs: 60_000, max: 20 },
  invite: { windowMs: 60_000, max: 12 },
  emote: { windowMs: 10_000, max: 5 },
  mute: { windowMs: 10_000, max: 20 },
  word: { windowMs: 60_000, max: 90 },
  focus: { windowMs: 10_000, max: 20 },
});
// Códigos que no existen, por IP: el mismo contador que en el Trivial (realtime/online.js), para que probar a ciegas cueste igual.
const JOIN_MISSES_PER_IP = Object.freeze({ windowMs: 60_000, max: 60 });
const JOIN_MISS_MESSAGE = 'Has probado muchos códigos seguidos. Espera un poquito.';
const MODES = Object.keys(CROSSWORD_ONLINE.modes);
const LEVELS = Object.keys(CROSSWORD_ONLINE.levels).map(Number);
const HELPS = ['letter', 'column', 'sweep'];

export default function register(ctx) {
  const { gateway } = ctx;
  if (!ctx.services.crosswordContent) return;                 // sin contenido de crucigramas (CORE_ONLY) no hay salas
  if (ctx.services.crosswordRooms) throw new Error('El servicio «crosswordRooms» ya existe');
  const hub = createHub(ctx);
  ctx.services.crosswordRooms = hub;
  ctx.registry.onClose(() => hub.close());
  ctx.services.control.onChange(() => hub.controlChanged());

  const limit = (conn, name, message) => ctx.limiter.consume(`cw-${name}`, conn.key, RATES[name], message);
  const takeEmote = createEmotes(ctx, { bucket: 'cw-emote', rule: RATES.emote, by: 'i', word: 'gesto' });
  /** `reply`: tipo del mensaje que contesta a este; es el que lleva de vuelta el `rid`. */
  const on = (type, reply, handler) => gateway.on(type, (conn, msg) => hub.attend(conn, msg, reply, handler));
  const parseMode = (value, opts) => v.oneOf(value, 'modo', MODES, { field: 'mode', ...opts });
  const parseLevel = (value, opts) => v.oneOf(value, 'nivel', LEVELS, { field: 'level', ...opts });
  const parseRow = (value) => v.int(value, 'fila', { field: 'row', min: 0, max: 20 });
  const parseWord = (value) => v.string(value, 'palabra', { field: 'word', min: 1, max: 24 });
  const parsePlayer = (value) => v.string(value, 'jugador', { field: 'playerId', min: 2, max: 8 });

  gateway.onConnect((conn) => hub.connected(conn));
  gateway.onDisconnect((conn) => hub.disconnected(conn));

  on('cw_session_get', 'cw_session', (conn) => hub.send(conn, hub.sessionFor(conn)));

  // ───────── buscar rival ─────────

  on('cw_queue_join', 'cw_queue', (conn) => { limit(conn, 'queue'); hub.queue.join(conn); });
  on('cw_queue_leave', 'cw_queue', (conn) => { if (!hub.queue.leave(conn.key)) hub.queue.tell(conn, { status: 'left', reason: 'left' }); });

  // ───────── salas ─────────

  on('cw_room_create', 'cw_room', (conn, msg) => {
    limit(conn, 'create', 'Has creado muchas salas seguidas. Espera un poquito.');
    hub.createRoom(conn, { mode: parseMode(msg.mode), level: parseLevel(msg.level) });
  });
  on('cw_room_join', 'cw_room', (conn, msg) => {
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
  on('cw_room_resume', 'cw_room', (conn) => hub.resume(conn));
  on('cw_room_leave', 'cw_room_left', (conn) => {
    const seat = hub.seatOfKey(conn.key);
    if (!seat) throw rtError('not_in_room', 'No estás en ninguna sala.', 409);
    // Salir desde otra pestaña también vale: el asiento es de la cuenta, no de la conexión.
    if (seat.member.conn !== conn) hub.send(conn, { t: 'cw_room_left', code: seat.room.code, reason: 'left' });
    hub.leave(seat.room, seat.member, 'left');
  });
  on('cw_room_config', 'cw_room', (conn, msg) => hub.configure(hub.hostSeatOf(conn).room, { mode: parseMode(msg.mode, { optional: true }), level: parseLevel(msg.level, { optional: true }) }));
  on('cw_ready', 'cw_room', (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    hub.engine.setReady(room, member, v.boolean(msg.ready, 'listo', { field: 'ready', default: true }));
  });
  on('cw_start', 'cw_room', (conn) => hub.engine.start(hub.hostSeatOf(conn).room));
  on('cw_again', 'cw_room', (conn) => hub.engine.again(hub.hostSeatOf(conn).room));
  on('cw_kick', 'cw_room', (conn, msg) => hub.kick(hub.hostSeatOf(conn).room, parsePlayer(msg.playerId)));

  // ───────── invitaciones ─────────

  on('cw_invite', 'cw_invite_sent', (conn, msg) => {
    const to = v.id(msg.userId, 'jugador', { field: 'userId' });
    limit(conn, 'invite', 'Has enviado muchas invitaciones. Espera un poquito.');
    const invite = hub.invites.send(conn, to);
    hub.send(conn, { t: 'cw_invite_sent', inviteId: invite.id, userId: to, expiresAt: invite.expiresAt });
  });
  on('cw_invite_reply', 'cw_room', (conn, msg) => {
    hub.invites.reply(conn, v.string(msg.inviteId, 'invitación', { field: 'inviteId', min: 1, max: 40 }), v.boolean(msg.accept, 'aceptar', { field: 'accept' }));
  });

  // ───────── partida ─────────

  on('cw_word', 'cw_board', (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'word', '¡Qué deprisa! Piensa un poquito y sigue.');
    hub.engine.word(room, member, parseRow(msg.row), parseWord(msg.word));
  });
  on('cw_help', 'cw_board', (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    hub.engine.help(room, member, {
      kind: v.oneOf(msg.kind, 'ayuda', HELPS, { field: 'kind' }), row: parseRow(msg.row),
      cell: v.int(msg.cell, 'casilla', { field: 'cell', min: 0, max: 20, optional: true }), seen: v.int(msg.seen, 'ayudas usadas', { field: 'seen', min: 0, max: 100 }),
    });
  });
  on('cw_secret', 'cw_board', (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'word', '¡Qué deprisa! Piensa un poquito y sigue.');
    hub.engine.secret(room, member, parseWord(msg.word));
  });
  // Va y viene muy a menudo y no pasa nada si se pierde uno: lo que sobra se descarta callando.
  on('cw_focus', null, (conn, msg) => {
    const seat = hub.seatOfKey(conn.key);
    if (seat?.member.conn !== conn || !ctx.limiter.hit('cw-focus', conn.key, RATES.focus).allowed) return;
    hub.engine.focus(seat.room, seat.member, parseRow(msg.row));
  });
  on('cw_emote', 'cw_emote', (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    const what = takeEmote(conn, msg, member, { moment: emoteMoment(room, member), game: room.match?.startsAt ?? null, fellow: fellowIn(room.players) });
    hub.broadcastFrom(room, member, { t: 'cw_emote', playerId: member.id, ...what });
  });
  on(MUTE_MESSAGES.crosswords, 'cw_room', (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'mute', '¡Qué deprisa! Espera un poquito y sigue.');
    mute(member, msg, fellowIn(room.players));
    hub.send(conn, snapshotFor(ctx, room, member));
  });
}
