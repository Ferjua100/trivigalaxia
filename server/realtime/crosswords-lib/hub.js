// Centro de los crucigramas en línea (docs/CRUCIGRAMAS.md §6.6): las salas, quién está sentado en cuál y los temporizadores. El
// desarrollo de la partida está en engine.js, la cola en queue.js, las invitaciones en invites.js y lo que pasa al actualizar el
// juego en restart.js. Va al lado del hub del Trivial (realtime/lib/hub.js), que es otro motor; de él usa los permisos, y entre
// los dos se cuidan de que nadie esté sentado en dos salas a la vez ni haya dos con el mismo código.
//
// Todo vive en memoria. Lo que se añada a una sala o a un jugador tiene que caber en un JSON o tratarse en restart.js.
import { randomInt } from 'node:crypto';
import { ROOM, levelFromXp } from '../../../shared/constants.js';
import { CROSSWORD_ONLINE } from '../../../shared/crosswords.js';
import { errors } from '../../lib/errors.js';
import { containsProfanity } from '../../lib/profanity.js';
import { createRng } from '../../lib/rng.js';
import { rtError } from '../lib/config.js';
import { createEngine } from './engine.js';
import { createInvites } from './invites.js';
import { createQueue } from './queue.js';
import { createRestart } from './restart.js';
import { CROSSWORD_TIMINGS, mergeTimings } from './timings.js';
import { activePlayers, isPlaying, roomView, snapshotFor } from './views.js';

const CODE_ATTEMPTS = 50;
const DELETED_PLAYER_NAME = 'Jugador eliminado';     // el mismo texto que en el Trivial
const SWITCHES = Object.freeze(['crosswords', 'crosswords-online']);

/** @param {object} ctx contexto del servidor */
export function createHub(ctx) {
  const envScale = Number(process.env.ONLINE_TIME_SCALE);
  const hub = {
    ctx, closed: false, rng: createRng(),
    timings: mergeTimings(CROSSWORD_TIMINGS, envScale > 0 && Number.isFinite(envScale) ? { scale: envScale } : {}),
    /** @type {Map<string, object>} código → sala */
    rooms: new Map(),
    /** @type {Map<string, { room: object, member: object }>} identidad ('u7') → asiento */
    seats: new Map(),
    timers: new Set(),
  };
  const online = () => ctx.services.online;            // se carga después que este módulo: hay que mirarlo al usarlo

  // ───────── temporizadores y envío ─────────

  /** Programa `fn`. Un fallo dentro se registra y no tumba el servidor; con `room`, se cancela solo al cerrarla. */
  hub.later = (ms, fn, room = null) => {
    let timer = null;
    const handle = { dueAt: ctx.now() + ms, cancel() { clearTimeout(timer); hub.timers.delete(handle); room?.timers.delete(handle); } };
    if (hub.closed || room?.closed) return handle;
    timer = setTimeout(() => {
      hub.timers.delete(handle);
      room?.timers.delete(handle);
      if (hub.closed || room?.closed) return;
      try { fn(); } catch (err) { ctx.log.error('crucigramas en línea: fallo en un temporizador:', err); }
    }, Math.max(0, ms));
    timer.unref();
    hub.timers.add(handle);
    room?.timers.add(handle);
    return handle;
  };
  hub.setTimings = (patch) => { hub.timings = mergeTimings(hub.timings, patch); return hub.timings; };

  /** Lo que se está atendiendo ahora: { conn, rid, reply }. El primer mensaje de tipo `reply` a esa conexión lleva su `rid` de vuelta. */
  let asking = null;
  /** Atiende un mensaje del cliente. Con el servidor apagándose, no: las salas ya están guardadas. */
  hub.attend = (conn, msg, reply, fn) => {
    if (hub.closed) throw rtError('server_restarting', 'El juego se está actualizando. Volvemos enseguida.', 503);
    asking = typeof msg.rid === 'string' || typeof msg.rid === 'number' ? { conn, rid: msg.rid, reply } : null;
    try { return fn(conn, msg); } finally { asking = null; }
  };
  hub.send = (conn, msg) => {
    if (!conn) return;
    if (asking?.conn !== conn || asking.reply !== msg.t) { conn.send(msg); return; }
    const { rid } = asking;
    asking = null;
    conn.send({ ...msg, rid });
  };
  hub.broadcastRoom = (room) => {
    if (room.closed) return;
    const shared = roomView(ctx, room);
    for (const member of activePlayers(room)) hub.send(member.conn, snapshotFor(ctx, room, member, shared));
  };
  hub.broadcast = (room, msg) => { for (const member of activePlayers(room)) hub.send(member.conn, msg); };
  /** Un gesto o una frase: no le sale a quien se ha quejado de un mensaje suyo (docs/CRUCIGRAMAS.md §12.1). Quien lo manda no lo nota. */
  hub.broadcastFrom = (room, from, msg) => { for (const member of activePlayers(room)) if (!ctx.services.crosswordMessages?.isQuiet(from, member.userId)) hub.send(member.conn, msg); };

  // ───────── permisos ─────────

  hub.freshUser = (conn) => online().freshUser(conn);
  hub.assertAllowed = (user, kind) => online().assertAllowed(user, kind);
  /** El profe tiene dos interruptores: el juego entero y su parte en línea. Hacen falta los dos. */
  hub.isOn = () => SWITCHES.every((mode) => ctx.services.control.isModeOn(mode)) && ctx.services.crosswordContent.available;
  hub.assertOn = () => { for (const mode of SWITCHES) ctx.services.control.assertMode(mode); };

  // ───────── salas y asientos ─────────

  function newCode() {
    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
      const code = Array.from({ length: ROOM.codeLength }, () => ROOM.codeAlphabet[randomInt(ROOM.codeAlphabet.length)]).join('');
      if (!hub.rooms.has(code) && !online()?.rooms.has(code) && !ctx.services.boardRooms?.rooms.has(code) && !containsProfanity(code)) return code;
    }
    throw errors.internal('Ahora mismo no se pueden crear más salas. Inténtalo dentro de un momento.');
  }

  /** Una sala vacía en espera, sin meterla en el hub. */
  hub.blankRoom = ({ code, mode, level, quick = false, hostKey = null }) => ({
    code, mode, level, quick, hostKey, phase: 'lobby', players: new Map(), nextNumber: 1, banned: new Set(), used: [], match: null,
    timers: new Set(), timer: null, activityAt: ctx.now(), closed: false,
    // solo en las recuperadas tras una actualización (restart.js)
    restart: null, seatsUntil: 0, savedAt: null, leftMs: null,
  });
  function openRoom(opts) {
    const room = hub.blankRoom({ code: newCode(), ...opts });
    hub.rooms.set(room.code, room);
    return room;
  }

  function addPlayer(room, user, key) {
    const number = room.nextNumber++;
    const player = {
      id: `p${number}`, number, key, userId: user.id, name: user.username, avatar: user.equipped.avatar, frame: user.equipped.frame, guide: user.equipped.guide, level: levelFromXp(user.xp).level,
      clues: hub.engine.cluesOf(user), conn: null, connected: false, disconnectedAt: null, graceTimer: null, restart: null, ready: false, left: false,
      board: null, finishedAt: null, rowAt: null, focus: 0, prize: null,
    };
    room.players.set(player.id, player);
    hub.seats.set(key, { room, member: player });
    room.activityAt = ctx.now();
    return player;
  }

  hub.seatOfKey = (key) => hub.seats.get(key) ?? null;
  /** Asiento que controla ESTA conexión. Lanza si no tiene. */
  hub.seatOf = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) throw rtError('not_in_room', 'No estás en ninguna sala.', 409);
    return seat;
  };
  hub.hostSeatOf = (conn) => {
    const seat = hub.seatOf(conn);
    if (seat.room.quick || seat.room.hostKey !== conn.key) throw rtError('not_host', 'Solo quien ha creado la sala puede hacer eso.', 403);
    return seat;
  };

  const hostMissing = (room) => {
    const host = [...room.players.values()].find((player) => player.key === room.hostKey);
    return !host || host.left || !(host.connected || host.restart === 'away');
  };
  /** Pasa el mando al primero que esté conectado; si no hay nadie, a quien llegue (hub.bind). */
  function transferHost(room) {
    const next = !room.quick && activePlayers(room).find((player) => player.connected && player.key !== room.hostKey);
    if (next) room.hostKey = next.key;
  }

  /** Enlaza una conexión a un asiento. Si lo tenía otra pestaña, esa deja de jugar. */
  hub.bind = (room, member, conn) => {
    const previous = member.conn;
    if (previous && previous !== conn) previous.send({ t: 'cw_room_left', code: room.code, reason: 'replaced' });
    member.graceTimer?.cancel();
    Object.assign(member, { graceTimer: null, conn, connected: true, disconnectedAt: null });
    room.activityAt = ctx.now();
    if (!room.quick && hostMissing(room)) room.hostKey = member.key;
    room.savedAt = null;
    if (member.restart === 'away') member.restart = 'back';
    hub.restart.returned(room);
  };

  /** Suelta lo que tenga AQUÍ esa identidad (cola y sala). Lanza si está jugando. Lo llama también el hub del Trivial. */
  hub.releaseOwn = (key, { keepQueue = false, except = null } = {}) => {
    const seat = hub.seats.get(key);
    if (seat && seat.room !== except) {
      if (isPlaying(seat.room)) {
        throw rtError('already_in_room', 'Ya estás en una partida. Termínala o sal de ella antes de entrar en otra.', 409, { code: seat.room.code, game: 'crosswords' });
      }
      hub.leave(seat.room, seat.member, 'left');
    }
    if (!keepQueue) hub.queue.leave(key);
  };
  /** Antes de sentarse: suelta lo que tenga en cualquiera de los tres hubs. */
  hub.releaseSeat = (key, opts) => {
    hub.releaseOwn(key, opts);
    online()?.matchmaking.leave(key, 'left');
    online()?.releaseOwn(key);
    ctx.services.boardRooms?.releaseOwn(key);
  };

  hub.createRoom = (conn, { mode, level }) => {
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'room');
    hub.assertOn();
    hub.releaseSeat(conn.key);
    const room = openRoom({ mode, level, hostKey: conn.key });
    hub.bind(room, addPlayer(room, user, conn.key), conn);
    hub.broadcastRoom(room);
    return room;
  };

  /** Una carrera rápida ya emparejada: se sientan los dos y empieza. */
  hub.quickRoom = (pair, level) => {
    const room = openRoom({ mode: 'race', level, quick: true });
    for (const { conn, user } of pair) hub.bind(room, addPlayer(room, user, conn.key), conn);
    for (const { conn } of pair) hub.queue.tell(conn, { status: 'matched', code: room.code });
    try {
      hub.engine.begin(room);
    } catch (err) {
      hub.closeRoom(room, 'idle');
      throw err;
    }
    return room;
  };

  /** Entra por el código. Quien ya tenía sitio lo recupera, con su tablero; en una rápida, quien se fue no vuelve. */
  hub.joinRoom = (conn, code) => {
    const room = hub.rooms.get(code);
    if (!room) throw rtError('room_not_found', 'No hay ninguna sala con ese código. Revisa que esté bien escrito.', 404);
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'room');
    const known = [...room.players.values()].find((player) => player.key === conn.key) ?? null;
    const mine = known && (!known.left || (!room.quick && isPlaying(room))) ? known : null;
    if (!mine) {
      if (room.banned.has(conn.key)) throw rtError('banned', 'Quien manda te ha sacado de esta sala.', 403);
      if (room.quick) throw rtError('room_not_found', 'No hay ninguna sala con ese código.', 404);
      if (room.phase !== 'lobby') throw rtError('game_in_progress', room.phase === 'finished' ? 'Esa partida ya ha terminado.' : 'Esa partida ya ha empezado.', 409);
      hub.assertOn();
      if (activePlayers(room).length >= CROSSWORD_ONLINE.modes[room.mode].max) throw rtError('room_full', 'La sala está llena.', 409);
    }
    hub.releaseSeat(conn.key, { except: room });
    const member = mine ?? addPlayer(room, user, conn.key);
    if (member.left) {
      member.left = false;
      hub.seats.set(conn.key, { room, member });
      ctx.services.presence?.setPlaying(member.userId, { mode: 'crosswords', code: room.code });
    }
    hub.bind(room, member, conn);
    hub.broadcastRoom(room);
    return room;
  };

  /** Vuelve a enlazar la conexión con el asiento que ya tenía (reconexión, u otra pestaña). */
  hub.resume = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat) throw rtError('not_in_room', 'No estás en ninguna sala.', 409);
    if (seat.member.conn === conn) return hub.send(conn, snapshotFor(ctx, seat.room, seat.member));
    hub.bind(seat.room, seat.member, conn);
    return hub.broadcastRoom(seat.room);
  };

  hub.configure = (room, { mode = room.mode, level = room.level }) => {
    if (room.phase !== 'lobby') throw rtError('wrong_phase', 'Eso solo se cambia mientras se espera.');
    if (activePlayers(room).length > CROSSWORD_ONLINE.modes[mode].max) throw rtError('room_full', 'A dúo solo caben dos.', 409);
    Object.assign(room, { mode, level, activityAt: ctx.now() });
    hub.broadcastRoom(room);
  };

  /**
   * Deja la sala. En espera se borra su ficha; con partida, se queda marcada como `left`: sale en la clasificación, y solo gana si
   * ya había terminado.
   * @param {'left'|'timeout'|'kicked'|'not_allowed'} reason
   */
  hub.leave = (room, member, reason = 'left') => {
    if (room.closed || member.left) return;
    member.graceTimer?.cancel();
    const { conn } = member;
    Object.assign(member, { graceTimer: null, conn: null, connected: false, ready: false });
    hub.send(conn, { t: 'cw_room_left', code: room.code, reason });
    ctx.services.presence?.setPlaying(member.userId, null);
    if (hub.seats.get(member.key)?.room === room) hub.seats.delete(member.key);
    if (room.phase === 'lobby') room.players.delete(member.id); else member.left = true;
    if (!room.quick && hostMissing(room)) transferHost(room);
    if (!hub.engine.checkOver(room)) {
      hub.restart.returned(room);                       // quizá era el único al que se esperaba
      if (activePlayers(room).length) hub.broadcastRoom(room);
    }
    if (!activePlayers(room).length) hub.closeRoom(room, 'idle');
  };

  hub.kick = (room, playerId) => {
    if (isPlaying(room)) throw rtError('wrong_phase', 'En plena partida no se puede echar a nadie.');
    const target = room.players.get(playerId);
    if (!target || target.left) throw errors.notFound('Ese jugador ya no está en la sala.');
    if (target.key === room.hostKey) throw errors.validation('No puedes echarte a ti.', { field: 'playerId' });
    room.banned.add(target.key);
    hub.leave(room, target, 'kicked');
  };

  /** Cierra una sala: avisa a quien quede, suelta los asientos y cancela sus temporizadores. */
  hub.closeRoom = (room, reason) => {
    if (room.closed) return;
    room.closed = true;
    for (const handle of [...room.timers]) handle.cancel();
    for (const member of activePlayers(room)) {
      hub.send(member.conn, { t: 'cw_room_left', code: room.code, reason });
      member.conn = null;
      if (hub.seats.get(member.key)?.room === room) hub.seats.delete(member.key);
      ctx.services.presence?.setPlaying(member.userId, null);
    }
    hub.rooms.delete(room.code);
  };

  // ───────── conexiones ─────────

  /** Se ha cerrado una conexión: empieza el tiempo para volver. */
  hub.disconnected = (conn) => {
    if (hub.closed) return;
    hub.queue.dropConnection(conn);
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) return;
    const { room, member } = seat;
    Object.assign(member, { conn: null, connected: false, disconnectedAt: ctx.now() });
    member.graceTimer = hub.later(Math.max(hub.timings.reconnectGraceMs, room.seatsUntil - ctx.now()), () => hub.leave(room, member, 'timeout'), room);
    if (room.hostKey === member.key) transferHost(room);
    hub.later(hub.timings.disconnectHoldMs, () => hub.engine.checkOver(room), room);   // quizá solo se le esperaba a él
    hub.broadcastRoom(room);
  };

  /** Conexión nueva: si tenía un asiento sin nadie, lo recupera sola. Sin nada que contar, no se manda nada. */
  hub.connected = (conn) => {
    if (hub.closed || conn.userId === null) return;
    hub.queue.rejoin(conn);
    hub.restart.tellLost(conn);
    const seat = hub.seats.get(conn.key);
    if (seat && !seat.member.conn?.open) {
      hub.bind(seat.room, seat.member, conn);
      conn.send(hub.sessionFor(conn));
      hub.broadcastRoom(seat.room);
      return;
    }
    const session = hub.sessionFor(conn);
    if (session.room || session.queue || session.invites.length) conn.send(session);
  };

  hub.sessionFor = (conn) => {
    const user = ctx.services.users.getById(conn.userId);
    const seat = hub.seats.get(conn.key);
    return {
      t: 'cw_session', now: ctx.now(), on: hub.isOn(), canRooms: Boolean(user) && user.onlinePermission !== 'off', canQuick: user?.onlinePermission === 'all',
      room: seat ? { code: seat.room.code, mode: seat.room.mode, phase: seat.room.phase, here: seat.member.conn === conn } : null,   // here: en ESTA pestaña
      queue: hub.queue.statusOf(conn.key), invites: hub.invites.pendingFor(conn.userId),
    };
  };

  // ───────── cambios desde fuera ─────────

  /** El control parental ha cambiado: vale desde ya. */
  hub.permissionChanged = (userId) => {
    const user = ctx.services.users.getById(userId);
    if (!user) return;
    const key = `u${userId}`;
    if (user.onlinePermission !== 'all') hub.queue.leave(key, 'not_allowed');
    const seat = hub.seats.get(key);
    if (seat && user.onlinePermission === 'off') hub.leave(seat.room, seat.member, 'not_allowed');
    for (const conn of ctx.gateway.connectionsOfUser(userId)) conn.send(hub.sessionFor(conn));
  };
  /** El profe ha tocado los interruptores: se vacía la cola y se cierran las salas en espera; lo que se juega, termina. */
  hub.controlChanged = () => {
    if (hub.closed || hub.isOn()) return;
    hub.queue.leaveAll('mode_off');
    for (const room of [...hub.rooms.values()]) if (room.phase === 'lobby') hub.closeRoom(room, 'mode_off');
  };
  hub.anonymize = (member) => { member.userId = null; member.name = DELETED_PLAYER_NAME; };
  /** Se va a borrar una cuenta: fuera de la cola y de su sala, y sin nombre ni premio en lo que se esté jugando. */
  hub.forgetUser = (userId) => {
    const key = `u${userId}`;
    hub.queue.leave(key);
    hub.invites.forgetUser(userId);
    const seat = hub.seats.get(key);
    if (seat) hub.leave(seat.room, seat.member, 'left');
    for (const room of [...hub.rooms.values()]) {
      const gone = [...room.players.values()].filter((player) => player.userId === userId);
      gone.forEach(hub.anonymize);
      if (gone.length) hub.broadcastRoom(room);
    }
  };

  // ───────── consultas y cierre ─────────

  /** Datos públicos de una sala para la pantalla de unirse, o null. Los mismos campos que en el Trivial. */
  hub.roomInfo = (code) => {
    const room = hub.rooms.get(code);
    if (!room || room.quick) return null;
    const players = activePlayers(room), { max } = CROSSWORD_ONLINE.modes[room.mode];
    const reason = room.phase === 'finished' ? 'finished' : room.phase !== 'lobby' ? 'in_progress' : players.length >= max ? 'full' : null;
    return {
      code: room.code, game: 'crosswords', mode: room.mode, phase: room.phase, title: null, hostName: players.find((player) => player.key === room.hostKey)?.name ?? null,
      players: players.length, maxPlayers: max, guestsAllowed: false, joinable: reason === null, reason,
    };
  };
  hub.stats = () => ({ rooms: hub.rooms.size, seats: hub.seats.size, queue: hub.queue.size(), invites: hub.invites.size(), timers: hub.timers.size });

  /** Salas en espera que nadie toca. */
  hub.sweep = () => {
    for (const room of [...hub.rooms.values()]) if (room.phase === 'lobby' && ctx.now() - room.activityAt > hub.timings.lobbyIdleMs) hub.closeRoom(room, 'idle');
  };

  /** Apagado: guarda las salas. El aviso (`server_restarting`) ya lo ha mandado el hub del Trivial, que se cierra antes. */
  hub.close = () => {
    if (hub.closed) return;
    const kept = hub.restart.save();
    for (const room of [...hub.rooms.values()]) {
      if (kept.has(room)) continue;
      if (isPlaying(room)) hub.engine.finish(room, 'time');      // no se ha podido guardar: que al menos cobren lo jugado
      hub.closeRoom(room, 'server_closing');
    }
    hub.closed = true;
    clearInterval(sweepTimer);
    for (const handle of [...hub.timers]) handle.cancel();
    hub.queue.clear();
    hub.invites.clear();
    hub.rooms.clear();
    hub.seats.clear();
  };
  hub.recover = () => hub.restart.recover();
  hub.serving = () => hub.restart.serving();

  hub.engine = createEngine(hub);
  hub.queue = createQueue(hub);
  hub.invites = createInvites(hub);
  hub.restart = createRestart(hub);

  const sweepTimer = setInterval(() => {
    try { hub.sweep(); } catch (err) { ctx.log.error('crucigramas en línea: fallo en el barrido de salas:', err); }
  }, CROSSWORD_TIMINGS.sweepMs);
  sweepTimer.unref();
  return hub;
}
