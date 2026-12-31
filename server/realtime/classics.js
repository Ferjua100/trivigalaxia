// Clásicos: registra en la pasarela los mensajes `tb_…` (docs/CLASICOS.md §6) y los traduce a operaciones del hub (tables-lib/). Aquí solo hay
// validación, límites de frecuencia (RATES) y respuesta. Modelo: realtime/board.js. Solo cuentas: la pasarela rechaza a los invitados.
//
// OJO: se carga después de board.js y antes de crosswords.js y online.js (orden alfabético): los otros hubs, y services/classics.js, se miran al
// usarlos, no al registrar. El hub queda en ctx.services.tableRooms, para las rutas, los otros hubs y los tests:
//   srv.services.tableRooms.setTimings({ scale: 0.01 })
import { EMOTES, QUICK_PHRASES } from '../../shared/constants.js';
import { WIRE } from '../../shared/clasicos/dibuja/tinta.js';
import { C2S, CALM_EMOTES, RATES, S2C } from '../../shared/clasicos/online.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { parseRoomCode } from './lib/config.js';
import { tableError } from './tables-lib/errors.js';
import { createHub } from './tables-lib/hub.js';

// Códigos que no existen, por IP: el mismo contador que en las otras salas, para que probar a ciegas cueste igual.
const JOIN_MISSES_PER_IP = Object.freeze({ windowMs: 60_000, max: 60 });
const JOIN_MISS_MESSAGE = 'Has probado muchos códigos seguidos. Espera un poquito.';
const EMOTE_KINDS = Object.freeze({ emote: EMOTES, phrase: QUICK_PHRASES });
const TOO_FAST = '¡Qué deprisa! Espera un poquito y sigue.';

const personId = (msg) => v.string(msg.id, 'jugador', { field: 'id', min: 2, max: 8 });
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export default function register(ctx) {
  const { gateway } = ctx;
  if (ctx.services.tableRooms) throw new Error('El servicio «tableRooms» ya existe');
  const hub = createHub(ctx);
  ctx.services.tableRooms = hub;
  ctx.registry.onClose(() => hub.close());
  ctx.services.control.onChange(() => hub.controlChanged());

  const limit = (conn, name, message = TOO_FAST) => ctx.limiter.consume(`tb-${name}`, conn.key, RATES[name], message);
  /**
   * `reply`: tipo del mensaje que contesta; es el que lleva de vuelta el `rid`. Lo que cambia algo va con `once`: repetido con el mismo `rid` no se
   * hace dos veces. Lo que devuelva `handler` es lo que se ha contestado con `tb_did`; nada, si se contesta con la mesa.
   */
  const on = (type, reply, handler, once = true) => gateway.on(type, (conn, msg) => hub.attend(conn, msg, { reply, once }, handler));
  const did = (conn, result) => { hub.send(conn, { t: S2C.did, ...result }); return result; };

  gateway.onConnect((conn) => hub.connected(conn));
  gateway.onDisconnect((conn) => hub.disconnected(conn));

  on(C2S.session, S2C.session, (conn) => { hub.send(conn, hub.views.sessionFor(conn)); }, false);

  // ───────── salas ─────────

  on(C2S.create, S2C.room, (conn, msg) => {
    limit(conn, 'create', 'Has creado muchas salas seguidas. Espera un poquito.');
    hub.createRoom(conn, msg.game, msg.config, { group: msg.group });
  });
  function enter(conn, msg, how) {
    limit(conn, 'join', JOIN_MISS_MESSAGE);
    const code = parseRoomCode(msg.code), misses = ctx.limiter.peek('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
    if (!misses.allowed) throw errors.rateLimited(JOIN_MISS_MESSAGE, { retryAfterSeconds: Math.ceil(misses.retryAfterMs / 1000) });
    try {
      hub.joinRoom(conn, code, how);
    } catch (err) {
      if (err?.code === 'room_not_found' || err?.code === 'other_class') ctx.limiter.hit('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
      throw err;
    }
  }
  on(C2S.join, S2C.room, (conn, msg) => enter(conn, msg));
  on(C2S.watch, S2C.room, (conn, msg) => enter(conn, msg, { watch: true }));
  on(C2S.resume, S2C.room, (conn, msg) => hub.resume(conn, msg.code === undefined || msg.code === null ? null : parseRoomCode(msg.code)), false);
  on(C2S.leave, S2C.left, (conn) => {
    const seat = hub.seatOfKey(conn.key);
    if (!seat) throw tableError('not_in_room');
    // Salir desde otra pestaña también vale: el asiento es de la cuenta, no de la conexión.
    if (seat.member.conn !== conn) hub.send(conn, { t: S2C.left, code: seat.room.code, reason: 'left' });
    hub.leave(seat.room, seat.member, 'left');
  }, false);
  on(C2S.config, S2C.room, (conn, msg) => {
    const { room } = hub.hostSeatOf(conn);
    limit(conn, 'config');
    hub.configure(room, msg.patch, conn.userId);
  });
  on(C2S.level, S2C.room, (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'config');
    hub.setLevel(room, member, msg.level);
  });
  on(C2S.start, S2C.room, (conn) => hub.start(hub.hostSeatOf(conn).room, conn.userId));
  on(C2S.kick, S2C.room, (conn, msg) => hub.kick(hub.hostSeatOf(conn).room, personId(msg), conn.userId));
  on(C2S.again, S2C.room, (conn, msg) => {
    const { room, member } = hub.memberOf(conn);
    limit(conn, 'config');
    hub.wantAgain(room, member, v.boolean(msg.yes, 'otra partida', { field: 'yes' }));
  });

  // ───────── invitaciones, cola y gestos ─────────

  on(C2S.invite, S2C.inviteSent, (conn, msg) => {
    const userId = v.id(msg.userId, 'jugador', { field: 'userId' });
    limit(conn, 'invite', 'Has enviado muchas invitaciones. Espera un poquito.');
    const { id, expiresAt } = hub.invites.send(conn, userId);
    hub.send(conn, { t: S2C.inviteSent, id, userId, expiresAt });
  }, false);
  on(C2S.inviteReply, S2C.room, (conn, msg) => {
    hub.invites.reply(conn, v.string(msg.id, 'invitación', { field: 'id', min: 1, max: 40 }), v.boolean(msg.accept, 'aceptar', { field: 'accept' }));
  });
  on(C2S.queue, S2C.queue, (conn, msg) => {
    limit(conn, 'join');
    const all = hub.variantsOf(msg.game), { variants = all } = msg;
    if (!Array.isArray(variants) || !variants.length || variants.length > all.length || variants.some((x) => !all.includes(x))) throw errors.validation('Elige a qué quieres jugar.', { field: 'variants' });
    hub.queue.join(conn, { game: msg.game, variants: all.filter((x) => variants.includes(x)) });
  }, false);
  on(C2S.queueLeave, S2C.queue, (conn) => { if (!hub.queue.leave(conn.key)) hub.queue.out(conn); }, false);
  on(C2S.emote, S2C.emote, (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    const kind = v.oneOf(msg.kind ?? 'emote', 'tipo', Object.keys(EMOTE_KINDS), { field: 'kind' }), id = v.oneOf(msg.id, 'gesto', EMOTE_KINDS[kind], { field: 'id' });
    limit(conn, 'emote', '¡Cuántos gestos! Espera un momento.');
    hub.emote(room, member, { kind, id, calmOnes: CALM_EMOTES });
  }, false);
  on(C2S.mute, S2C.did, (conn, msg) => {
    const { room, member } = hub.memberOf(conn);
    limit(conn, 'config');
    hub.mute(member, room, personId(msg), v.boolean(msg.on, 'silenciar', { field: 'on' }));
    return did(conn, { ok: true });
  });

  // ───────── lo de cada cual en la espera, avisar y el profe ─────────

  on(C2S.me, S2C.room, (conn, msg) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'config');
    if (!hub.extras[room.game]?.me) throw tableError('not_now');
    hub.run(room, () => { hub.extra(room, 'me', member, msg); hub.changed(room); });
  });
  on(C2S.tell, S2C.did, (conn, msg) => {
    const { room, member } = hub.memberOf(conn);
    limit(conn, 'config');
    if (!hub.extras[room.game]?.tell) throw tableError('not_now');
    return did(conn, hub.extra(room, 'tell', member, msg));
  });
  on(C2S.class, S2C.classAll, (conn, msg) => { limit(conn, 'class'); hub.teacher.look(conn, msg.group ?? null); }, false);
  on(C2S.classDo, S2C.did, (conn, msg) => { limit(conn, 'class'); return did(conn, hub.teacher.order(conn, msg)); }, false);

  // ───────── partida ─────────

  on(C2S.here, S2C.room, (conn) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'act');
    if (room.phase === 'playing') hub.run(room, () => room.engine.here(member.seat));
  });
  on(C2S.finish, S2C.room, (conn) => {
    const { room, member } = hub.seatOf(conn);
    limit(conn, 'act');
    hub.play(room, () => room.engine.finish(member.seat));
  });
  on(C2S.act, S2C.room, (conn, msg) => {
    const { room, member } = hub.seatOf(conn), { move } = msg;
    limit(conn, 'act');
    if (!isObject(move) || typeof move.type !== 'string') throw errors.validation('Esa jugada no vale.', { field: 'move' });
    const loose = hub.gameOf(room).loose?.includes(move.type) ?? false;
    if (loose) hub.replyWith(S2C.did);
    if (loose && room.phase !== 'playing') return did(conn, { ok: false, why: move.window === undefined ? 'not_now' : 'late' });       // llegar tarde no es un error
    const ready = loose ? hub.extra(room, 'move', member, move) ?? move : move;                 // lo que el juego mira antes de hacer caso: ni reloj ni ritmo son cosa de sus reglas
    if (ready.ok === false) return did(conn, ready);
    const result = hub.play(room, () => room.engine.act(member.seat, ready, msg.turnSeq));
    return loose ? did(conn, result ? { ...result, ...(result.ok && ready.answer) } : { ok: false, why: 'not_now' }) : undefined;
  });

  // ───────── la tinta (docs/DIBUJA.md): por fuera de la mesa, sin `rid` ─────────

  gateway.on(WIRE.put, hub.ink.put);
  gateway.on(WIRE.get, hub.ink.get);
}
