// Modo torneo (docs/TORNEO.md): registra en la pasarela los mensajes `to_…` (§8.1) y los traduce a operaciones del torneo
// (tournament-lib/). Aquí solo van la validación, los límites de frecuencia (LIMITS) y la respuesta. Modelo: realtime/board.js.
//
// Se carga detrás de online.js (orden alfabético): sus duelos son salas del Trivial (ctx.services.online). Al apagar, los cierres van al
// revés, así que el torneo se guarda antes que sus duelos. El hub queda en ctx.services.tournaments, para las rutas, los otros juegos y los
// tests: srv.services.tournaments.setTimings({ scale: 0.01 }).
//
// Todos los mensajes admiten invitados, salvo crear e invitar: en un torneo de clase juegan sin cuenta. Lo que no pueden lo dice el torneo.
import { C2S, CHEERS, CUPS, HELLOS, HOST_DOES, KINDS, LIMITS, PACES, PHASES, S2C, SHAPES } from '../../shared/torneo/online.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { parseRoomCode, rtError } from './lib/config.js';
import { createHub } from './tournament-lib/hub.js';

// Códigos que no existen, por IP: el mismo contador que en las otras salas, para que probar a ciegas cueste igual.
const JOIN_MISSES_PER_IP = Object.freeze({ windowMs: 60_000, max: 60 });
const JOIN_MISS_MESSAGE = 'Has probado muchos códigos seguidos. Espera un poquito.';
const TOO_FAST = '¡Qué deprisa! Espera un poquito y sigue.';
const RATES = Object.freeze({
  create: { windowMs: 60_000, max: LIMITS.createPerMin }, join: { windowMs: 60_000, max: LIMITS.joinPerMin },
  cheer: { windowMs: 10_000, max: LIMITS.cheersPer10s }, other: { windowMs: 10_000, max: LIMITS.otherPer10s },
});

const oneOf = (value, label, field, list) => v.oneOf(value, label, list, { field });
const personId = (value, field = 'who') => v.string(value, 'persona', { field, min: 2, max: 6 });
const packId = (value) => v.string(value, 'planeta', { field: 'pack', min: 1, max: 60 });
const flag = (value) => v.boolean(value, 'sí o no', { field: 'on' });
/** Lo que lleva cada orden de quien manda, además de `do`. */
const HOST_ARGS = Object.freeze({
  next: (msg) => ({ phase: msg.phase === undefined ? null : oneOf(msg.phase, 'fase', 'phase', [...PHASES]) }),
  lock: (msg) => ({ on: flag(msg.on) }), galaxy: (msg) => ({ on: flag(msg.on) }), fast: (msg) => ({ on: flag(msg.on) }), kick: (msg) => ({ who: personId(msg.who) }),
  until: (msg) => ({ at: msg.at === null ? null : v.int(msg.at, 'hora', { field: 'at', min: 0, max: Number.MAX_SAFE_INTEGER }) }),
});

export default function register(ctx) {
  const { gateway } = ctx;
  if (ctx.services.tournaments) throw new Error('El servicio «tournaments» ya existe');
  const hub = createHub(ctx);
  ctx.services.tournaments = hub;
  ctx.registry.onClose(() => hub.close());
  ctx.services.control.onChange(() => hub.controlChanged());

  gateway.onConnect((conn) => hub.connected(conn));
  gateway.onDisconnect((conn) => hub.disconnected(conn));
  gateway.onMute((conn) => hub.muted(conn));
  gateway.onUnmute((conn) => hub.unmuted(conn));

  const limit = (conn, name, message = TOO_FAST) => ctx.limiter.consume(`to-${name}`, conn.key, RATES[name], message);
  /** `reply`: tipo del mensaje que contesta a este; es el que lleva de vuelta el `rid`. `rate`: con qué límite cuenta. */
  const on = (type, reply, handler, { guests = true, rate = 'other' } = {}) => gateway.on(type, (conn, msg) => {
    if (rate) limit(conn, rate);
    hub.attend(conn, msg, reply, handler);
  }, { guests });
  const ok = (conn) => hub.send(conn, { t: S2C.ok });

  on(C2S.session, S2C.session, (conn) => hub.send(conn, { t: S2C.session, ...hub.sessionFor(conn) }));

  // ───────── entrar y salir ─────────

  on(C2S.create, S2C.state, (conn, msg) => {
    limit(conn, 'create', 'Has creado muchos torneos seguidos. Espera un poquito.');
    hub.create(conn, oneOf(msg.kind, 'tipo de torneo', 'kind', [...KINDS]), msg.config ?? {});
  }, { guests: false, rate: null });
  on(C2S.join, S2C.state, (conn, msg) => {
    limit(conn, 'join', JOIN_MISS_MESSAGE);
    const code = parseRoomCode(msg.code), misses = ctx.limiter.peek('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
    if (!misses.allowed) throw errors.rateLimited(JOIN_MISS_MESSAGE, { retryAfterSeconds: Math.ceil(misses.retryAfterMs / 1000) });
    try {
      hub.join(conn, code, msg.name);
    } catch (err) {
      if (err?.code === 'room_not_found') ctx.limiter.hit('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
      throw err;
    }
  }, { rate: null });
  on(C2S.resume, S2C.state, (conn) => hub.resume(conn));
  on(C2S.leave, S2C.left, (conn) => {
    const seat = hub.seatOfKey(conn.key);
    if (!seat) throw rtError('not_in_room', 'No estás en ningún torneo.', 409);
    // Salir desde otra pestaña también vale: el sitio es de la persona, no de la conexión.
    if (seat.member.conn !== conn) hub.send(conn, { t: S2C.left, code: seat.room.code, reason: 'left' });
    hub.leave(seat.room, seat.member, 'left');
  });
  on(C2S.private, S2C.closed, (conn) => hub.toPrivate(conn, hub.bossOf(conn).tour));

  // ───────── la espera ─────────

  on(C2S.config, S2C.state, (conn, msg) => hub.configure(hub.bossOf(conn).tour, msg.config));
  on(C2S.hello, S2C.ok, (conn, msg) => {
    const { tour, person } = hub.playerOf(conn);
    hub.inLobby(tour);
    person.hello = v.int(msg.i, 'saludo', { field: 'i', min: 0, max: HELLOS.length - 1 });
    ok(conn);
    hub.tellPeople(tour);
  });
  on(C2S.start, S2C.state, (conn) => {
    const { tour } = hub.bossOf(conn);
    hub.inLobby(tour);
    hub.flow.start(tour);
  });
  on(C2S.again, S2C.state, (conn, msg) => {
    const pace = msg.pace === undefined ? null : oneOf(msg.pace, 'ritmo', 'pace', Object.keys(PACES).filter((id) => !PACES[id].legs));
    hub.flow.again(hub.bossOf(conn).tour, pace);
  });
  on(C2S.invite, S2C.inviteSent, (conn, msg) => hub.invites.send(conn, v.id(msg.userId, 'jugador', { field: 'userId' })), { guests: false });
  on(C2S.inviteReply, S2C.state, (conn, msg) => {
    const accept = v.boolean(msg.accept, 'aceptar', { field: 'accept' });
    hub.invites.reply(conn, v.string(msg.inviteId, 'invitación', { field: 'inviteId', min: 1, max: 40 }), accept);
    if (!accept) ok(conn);
  }, { guests: false });

  // ───────── jugando ─────────

  const play = (type, reply, handler, opts) => on(type, reply, (conn, msg) => { const { tour, person } = hub.playerOf(conn); handler(tour, person, msg, conn); }, opts);
  play(C2S.pick, S2C.ok, (tour, person, msg, conn) => { hub.flow.pick(tour, person, packId(msg.pack)); ok(conn); });
  play(C2S.ready, S2C.ok, (tour, person, msg, conn) => { hub.flow.ready(tour, person, v.int(msg.index, 'pregunta', { field: 'index', min: 0, max: 50 })); ok(conn); });
  play(C2S.extra, S2C.extra, (tour, person, msg, conn) => {
    hub.send(conn, { t: S2C.extra, ...hub.flow.answerExtra(tour, person, v.string(msg.id, 'pregunta', { field: 'id', min: 1, max: 120 }), msg.answer) });
  });
  play(C2S.guess, S2C.ok, (tour, person, msg, conn) => { hub.flow.guess(tour, person, oneOf(msg.shape, 'dibujo', 'shape', [...SHAPES])); ok(conn); });
  play(C2S.fan, S2C.ok, (tour, person, msg, conn) => { hub.flow.chooseFan(tour, person, { cup: oneOf(msg.cup, 'copa', 'cup', [...CUPS.ids]), who: personId(msg.who) }); ok(conn); });
  play(C2S.here, S2C.state, (tour, person) => hub.flow.here(tour, person));
  play(C2S.cheer, S2C.ok, (tour, person, msg, conn) => {
    const i = v.int(msg.i, 'ánimo', { field: 'i', min: 0, max: CHEERS.length - 1 }), duel = v.string(msg.duel, 'duelo', { field: 'duel', min: 2, max: 8 });
    if (!tour.config.cheers) throw rtError('wrong_phase', 'En este torneo no hay ánimos.');
    if (tour.phase !== 'duels' || !hub.flow.isFree(tour, person)) throw rtError('wrong_phase', 'Los ánimos, desde la grada.');
    hub.moments.cheerFor(tour, person, duel, i);
    ok(conn);
  }, { rate: 'cheer' });

  // ───────── quien manda ─────────

  on(C2S.host, S2C.state, (conn, msg) => {
    const { tour } = hub.bossOf(conn), what = oneOf(msg.do, 'orden', 'do', [...HOST_DOES.class]);
    if (!HOST_DOES[tour.kind].includes(what)) throw rtError('not_host', 'Eso solo se puede en un torneo de clase.', 403);
    hub.flow.command(tour, what, HOST_ARGS[what]?.(msg) ?? {});
  });
}
