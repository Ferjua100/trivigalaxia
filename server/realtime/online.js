// Juego online en tiempo real: registra en la pasarela todos los mensajes del protocolo
// (docs/API.md §20.2) y los traduce a operaciones del hub (server/realtime/lib/). Aquí solo hay
// validación de la entrada y respuesta al cliente; las reglas están en lib/.
//
// Al apagarse el servidor las salas se guardan y al arrancar se recuperan (lib/restart.js, docs/AULA.md §4).
//
// El hub queda en ctx.services.online para las rutas REST (/api/online) y para los tests:
//   srv.services.online.setTimings({ scale: 0.01 })   // acelerar los temporizadores
//   srv.services.online.stats()                       // { rooms, players, queue, timers... }
import { MUTE_MESSAGES } from '../../shared/emotes.js';
import { TOURNAMENT_MODE } from '../../shared/torneo/online.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { createHub } from './lib/hub.js';
import { ONLINE_RULES, parseRoomCode, rtError } from './lib/config.js';
import { createEmotes, fellowIn, mute } from './lib/emotes.js';
import { emoteMoment } from './lib/views.js';

// Límites de frecuencia por identidad (además del límite general de mensajes de la pasarela).
const RATES = Object.freeze({
  create: { windowMs: 60_000, max: 10 },
  join: { windowMs: 60_000, max: 20 },
  queue: { windowMs: 60_000, max: 20 },
  invite: { windowMs: 60_000, max: 12 },
  emote: { windowMs: 10_000, max: 5 },
  mute: { windowMs: 10_000, max: 20 },
});

// Códigos que no existen, por IP: un invitado estrena identidad en cada conexión (?guest=1), así que
// el límite por identidad no frena a quien prueba códigos a ciegas. Solo cuentan los fallos
// (room_not_found), para no frenar a 40 alumnos que entran a la vez desde la IP del colegio.
const JOIN_MISSES_PER_IP = Object.freeze({ windowMs: 60_000, max: 60 });
const JOIN_MISS_MESSAGE = 'Has probado muchos códigos seguidos. Espera un poquito.';

/** Lo que no se le puede hacer a un duelo del modo torneo: manda el torneo, con sus mensajes `to_` (docs/TORNEO.md §5.2). */
const NOT_IN_A_DUEL = new Set(['room_join', 'room_resume', 'room_leave', 'room_ready', 'room_config', 'room_start', 'room_kick', 'room_host', 'room_again',
  'host_next', 'host_pause', 'host_resume', 'host_skip', 'host_end', 'host_lock', 'powerup']);

export default function register(ctx) {
  const { gateway } = ctx;
  if (ctx.services.online) throw new Error('El servicio «online» ya existe');
  const hub = createHub(ctx);
  ctx.services.online = hub;
  ctx.registry.onClose(() => hub.close());
  ctx.services.control.onChange(() => hub.controlChanged());

  const limit = (conn, name, message) => ctx.limiter.consume(`rt-${name}`, conn.key, RATES[name], message);
  const takeEmote = createEmotes(ctx, { bucket: 'rt-emote', rule: RATES.emote, by: 'i', word: 'emote' });
  const playerSeat = (conn) => {
    const seat = hub.seatOf(conn);
    if (seat.member.role !== 'player') throw rtError('not_player', 'El profesor no juega: solo dirige la partida.', 403);
    return seat;
  };
  /** Asiento del anfitrión, o error: en Batalla rápida no manda nadie. */
  const hostSeat = (conn) => hub.hostSeatOf(conn);
  const questionIndex = (msg) => v.int(msg.index, 'pregunta', { field: 'index', min: 0, max: 1000 });

  /** Con el servidor apagándose no se atiende nada: contestar «no tienes sala» sacaría de la suya a quien la va a recuperar. */
  const on = (type, handler, opts) => gateway.on(type, (conn, msg) => {
    hub.assertOpen();
    const duel = NOT_IN_A_DUEL.has(type) && hub.seatOfKey(conn.key)?.room.duel;
    if (duel) throw rtError('wrong_phase', 'Ahora estás en un duelo del torneo.', 409, { code: duel.t, game: TOURNAMENT_MODE.id }); // para llevarle a él
    return handler(conn, msg);
  }, opts);

  gateway.onConnect((conn) => hub.connected(conn));
  gateway.onDisconnect((conn) => hub.disconnected(conn));
  gateway.onMute((conn) => hub.muted(conn));
  gateway.onUnmute((conn) => hub.unmuted(conn));

  // ───────── sesión y presencia ─────────

  on('session_get', (conn) => conn.send(hub.sessionFor(conn)), { guests: true });

  on('presence_get', (conn) => conn.send({ t: 'presence_list', now: ctx.now(), friends: ctx.services.presence.friendsOf(conn.userId) }));

  // ───────── batalla rápida ─────────

  on('queue_join', (conn) => {
    limit(conn, 'queue');
    hub.matchmaking.join(conn);
  });

  on('queue_leave', (conn) => {
    if (!hub.matchmaking.leave(conn.key)) conn.send({ t: 'queue', now: ctx.now(), status: 'left', reason: 'left' });
  });

  // ───────── salas ─────────

  on('room_create', (conn, msg) => {
    limit(conn, 'create', 'Has creado muchas salas seguidas. Espera un poquito.');
    const mode = v.oneOf(msg.mode, 'modo', ['private', 'class'], { field: 'mode' });
    hub.createHostedRoom(conn, mode, msg.config);
  });

  on('room_join', (conn, msg) => {
    limit(conn, 'join', JOIN_MISS_MESSAGE);
    const code = parseRoomCode(msg.code);
    const misses = ctx.limiter.peek('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
    if (!misses.allowed) throw errors.rateLimited(JOIN_MISS_MESSAGE, { retryAfterSeconds: Math.ceil(misses.retryAfterMs / 1000) });
    try {
      hub.joinRoom(conn, code, { name: msg.name });
    } catch (err) {
      if (err?.code === 'room_not_found') ctx.limiter.hit('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
      throw err;
    }
  }, { guests: true });

  on('room_resume', (conn) => { hub.resume(conn); }, { guests: true });

  on('room_leave', (conn) => {
    const seat = hub.seatOfKey(conn.key);
    if (!seat) throw rtError('not_in_room', 'No estás en ninguna sala.', 409);
    // Salir desde otra pestaña también vale: el asiento es de la identidad, no de la conexión.
    if (seat.member.conn !== conn) conn.send({ t: 'room_left', code: seat.room.code, reason: 'left' });
    hub.leave(seat.room, seat.member, 'left');
  }, { guests: true });

  on('room_config', (conn, msg) => {
    const { room, member } = hostSeat(conn);
    hub.engine.configure(room, member.userId, msg.config);
  });

  on('room_ready', (conn, msg) => {
    const { room, member } = playerSeat(conn);
    hub.engine.setReady(room, member, v.boolean(msg.ready, 'listo', { field: 'ready', default: true }));
  }, { guests: true });

  on('room_start', (conn, msg) => {
    const { room } = hostSeat(conn);
    hub.engine.start(room, { force: v.boolean(msg.force, 'forzar', { field: 'force', default: false }) });
  });

  on('room_again', (conn) => {
    const { room } = hostSeat(conn);
    hub.engine.again(room);
  });

  on('room_kick', (conn, msg) => {
    const { room } = hostSeat(conn);
    hub.kick(room, v.string(msg.playerId, 'jugador', { field: 'playerId', min: 2, max: 8 }));
  });

  // Cerrar (o abrir) la sala a gente nueva: el profesor ya tiene a toda la clase dentro.
  on('host_lock', (conn, msg) => {
    const { room } = hostSeat(conn);
    hub.setLocked(room, v.boolean(msg.locked, 'cerrar', { field: 'locked', default: true }));
  });

  on('room_host', (conn, msg) => {
    const { room } = hostSeat(conn);
    if (room.mode !== 'private') throw rtError('wrong_phase', 'El mando solo se puede pasar en una sala privada.');
    const target = room.players.get(v.string(msg.playerId, 'jugador', { field: 'playerId', min: 2, max: 8 }));
    if (!target || target.left || !target.connected) throw errors.notFound('Ese jugador no está conectado en la sala.');
    hub.transferHost(room, target);
    hub.broadcastRoom(room);
  });

  // ───────── partida ─────────

  on('answer', (conn, msg) => {
    const { room, member } = playerSeat(conn);
    // La forma de la respuesta depende del tipo de pregunta: la comprueba el motor.
    conn.send({ t: 'answer_ack', ...hub.engine.submitAnswer(room, member, questionIndex(msg), msg.answer) });
    hub.engine.afterRosterChange(room);
  }, { guests: true });

  on('powerup', (conn, msg) => {
    const { room, member } = playerSeat(conn);
    const id = v.oneOf(msg.id, 'comodín', ONLINE_RULES.powerups, { field: 'id' });
    conn.send(hub.engine.usePowerup(room, member, questionIndex(msg), id));
  });

  on('emote', (conn, msg) => {
    const { room, member } = playerSeat(conn);
    if (!room.config.emotes) throw rtError('emotes_off', 'En esta sala no se pueden enviar emotes.', 403);
    const what = takeEmote(conn, msg, member, { moment: emoteMoment(room, member), game: room.phaseStartedAt, fellow: fellowIn(room.players) });
    hub.broadcastFrom(room, member, { t: 'emote', playerId: member.id, ...what });
  }, { guests: true });

  on(MUTE_MESSAGES.online, (conn, msg) => {
    const { room, member } = playerSeat(conn);
    limit(conn, 'mute', '¡Qué deprisa! Espera un poquito y sigue.');
    mute(member, msg, fellowIn(room.players));
    hub.sendSnapshot(room, member);
  }, { guests: true });

  // ───────── controles del profesor (modo clase) ─────────

  on('host_next', (conn) => hub.engine.next(hostSeat(conn).room));
  on('host_pause', (conn) => hub.engine.hostPause(hostSeat(conn).room));
  on('host_resume', (conn) => hub.engine.hostResume(hostSeat(conn).room));
  on('host_skip', (conn) => hub.engine.skip(hostSeat(conn).room));
  on('host_end', (conn) => hub.engine.end(hostSeat(conn).room));

  // ───────── invitaciones ─────────

  on('invite_send', (conn, msg) => {
    const toUserId = v.id(msg.userId, 'jugador', { field: 'userId' });
    limit(conn, 'invite', 'Has enviado muchas invitaciones. Espera un poquito.');
    const invite = hub.invites.send(conn, toUserId);
    conn.send({ t: 'invite_sent', inviteId: invite.id, userId: invite.userId, expiresAt: invite.expiresAt });
  });

  on('invite_reply', (conn, msg) => {
    const inviteId = v.string(msg.inviteId, 'invitación', { field: 'inviteId', min: 1, max: 40 });
    hub.invites.reply(conn, inviteId, v.boolean(msg.accept, 'aceptar', { field: 'accept' }));
  });
}
