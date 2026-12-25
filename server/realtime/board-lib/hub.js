// «El Gran Viaje» en línea · EL HUB: salas, asientos, conexiones y permisos (docs/TABLERO-ONLINE.md §3, §4 y §6). No sabe de reglas del
// juego: eso es game.js. Modelo: crosswords-lib/hub.js, con las mismas palabras para lo mismo.
//
// Lo que otros módulos usan de él (con estos nombres; no cambiarlos):
//   rooms                    Map código → sala. Los otros hubs la miran para no repetir un código
//   seatOfKey(key)           { room, member } | null
//   releaseOwn(key)          suelta el asiento de aquí; si está jugando lanza `already_in_room` con details { code, game:'board' }
//   roomInfo(code)           lo que ve quien escribe el código: { code, game:'board', mode:'board', phase, title, hostName, players, maxPlayers, joinable, reason, guestsAllowed:false } | null
//   permissionChanged(userId) · forgetUser(userId) · controlChanged()
//   questionsInPlay()        [preguntas internas en juego]: para no borrar una foto que se está usando
//   recover() · serving() · close() · setTimings(patch)
//
// Todo vive en memoria. Lo que se añada a una sala o a un jugador tiene que caber en un JSON o tratarse en restart.js.
import { randomInt } from 'node:crypto';
import { ROOM, levelFromXp } from '../../../shared/constants.js';
import { BOARD_MODE, CROWD, S2C, boardDifficulty, defaultConfig, mergeConfig } from '../../../shared/tablero/online.js';
import { errors } from '../../lib/errors.js';
import { containsProfanity } from '../../lib/profanity.js';
import { createRng } from '../../lib/rng.js';
import { rtError } from '../lib/config.js';
import { createGame, newStats } from './game.js';
import { createInvites } from './invites.js';
import { gameOf, miniOrder, preloadOf } from './minis/index.js';
import { createMaterial } from './minis/material.js';
import { createPrizes } from './prizes.js';
import { createQuestions } from './questions.js';
import { createRestart } from './restart.js';
import { BOARD_TIMINGS, mergeTimings } from './timings.js';
import { activePlayers, createViews, isPlaying } from './views.js';

const CODE_ATTEMPTS = 50;
const DELETED_PLAYER_NAME = 'Jugador eliminado';     // el mismo texto que en las otras salas

/** @param {object} ctx contexto del servidor */
export function createHub(ctx) {
  const envScale = ctx.config?.isProduction ? NaN : Number(process.env.ONLINE_TIME_SCALE);      // acelerar es para los tests: el juego publicado no lo admite
  const hub = {
    ctx, closed: false, rng: createRng(),
    timings: mergeTimings(BOARD_TIMINGS, envScale > 0 && Number.isFinite(envScale) ? { scale: envScale } : {}),
    /** De dónde salen los minijuegos. Los tests ponen aquí uno de mentira. */
    minis: { gameOf, miniOrder, preloadOf, createMaterial },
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
      try { fn(); } catch (err) { ctx.log.error('El Gran Viaje: fallo en un temporizador:', err); }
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
    if (!conn.board) throw errors.clientOutdated();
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
    const shared = hub.views.sharedOf(room);
    for (const member of activePlayers(room)) if (member.conn) hub.send(member.conn, hub.views.roomFor(room, member, shared));
  };
  hub.broadcast = (room, msg) => { for (const member of activePlayers(room)) hub.send(member.conn, msg); };

  // ───────── permisos ─────────

  hub.freshUser = (conn) => online().freshUser(conn);
  hub.assertAllowed = (user, kind) => online().assertAllowed(user, kind);
  hub.isOn = () => ctx.services.control.isModeOn(BOARD_MODE.id);
  hub.assertOn = () => ctx.services.control.assertMode(BOARD_MODE.id);

  // ───────── salas y asientos ─────────

  function newCode() {
    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
      const code = Array.from({ length: ROOM.codeLength }, () => ROOM.codeAlphabet[randomInt(ROOM.codeAlphabet.length)]).join('');
      if (!hub.rooms.has(code) && !online()?.rooms.has(code) && !ctx.services.crosswordRooms?.rooms.has(code) && !containsProfanity(code)) return code;
    }
    throw errors.internal('Ahora mismo no se pueden crear más salas. Inténtalo dentro de un momento.');
  }

  /** Una sala vacía en espera, sin meterla en el hub. */
  hub.blankRoom = ({ code, config, hostKey = null }) => ({
    code, config, hostKey, phase: 'lobby', players: new Map(), nextNumber: 1, banned: new Set(), packsInfo: [], map: null, game: null, games: 0, pending: [],
    timers: new Set(), timer: null, clockTimer: null, beat: null, miniNews: null, activityAt: ctx.now(), closesAt: null, closed: false,
    // solo mientras está parada (nadie conectado, todos descansando, una actualización) o se espera a quien juega: game.js
    halted: null, held: null, waitedMs: 0, pausedFrom: null,
    // el reloj que propone el servidor cuando son muchos (hub.pace)
    paceChosen: false, clockAuto: false,
    // solo en las recuperadas tras una actualización (restart.js)
    restart: null, seatsUntil: 0, savedAt: null,
  });

  function addPlayer(room, user, key) {
    const number = room.nextNumber++;
    const player = {
      id: `p${number}`, key, userId: user.id, name: user.username, avatar: user.equipped.avatar, frame: user.equipped.frame, guide: user.equipped.guide, level: levelFromXp(user.xp).level,
      difficulty: boardDifficulty(user.grade), conn: null, connected: false, disconnectedAt: null, graceTimer: null, restart: null, left: false,
      board: 0, formats: 1, sounds: false, idle: 0, stats: newStats(), earned: { coins: 0, xp: 0, rewards: null }, prize: null, settled: false,
    };
    room.players.set(player.id, player);
    hub.seats.set(key, { room, member: player });
    room.activityAt = ctx.now();
    return player;
  }

  hub.seatOfKey = (key) => hub.seats.get(key) ?? null;
  /** ¿Tiene sitio en una sala de otro juego? Aquí solo puede pasar al recuperar salas (restart.js). */
  hub.sitsElsewhere = (key) => Boolean(online()?.seatOfKey(key) || ctx.services.crosswordRooms?.seatOfKey(key));
  /** Asiento que controla ESTA conexión. Lanza si no tiene. */
  hub.seatOf = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) throw rtError('not_in_room', 'No estás en ninguna sala.', 409);
    return seat;
  };
  hub.hostSeatOf = (conn) => {
    const seat = hub.seatOf(conn);
    if (seat.room.hostKey !== conn.key) throw rtError('not_host', 'Solo quien manda en la sala puede hacer eso.', 403);
    return seat;
  };

  const hostMissing = (room) => {
    const host = [...room.players.values()].find((player) => player.key === room.hostKey);
    return !host || host.left || !(host.connected || host.restart === 'away');
  };
  /** Pasa el mando al primero que esté conectado; si no hay nadie, a quien llegue (hub.bind). */
  function transferHost(room) {
    const next = activePlayers(room).find((player) => player.connected && player.key !== room.hostKey);
    if (next) room.hostKey = next.key;
  }

  /**
   * Con cinco o seis se hace largo (CROWD): en la espera se pone solo un reloj, a la vista, y se quita si vuelven a ser menos o si se enciende la
   * partida rápida, que ya acorta. En cuanto quien manda toca el reloj, manda lo suyo.
   */
  hub.pace = (room) => {
    if (room.phase !== 'lobby' || room.paceChosen) return;
    const clock = !room.config.quick && activePlayers(room).length >= CROWD.people ? CROWD.clock : 0;
    room.clockAuto = clock > 0;
    if (room.config.clock !== clock) room.config = { ...room.config, clock };
  };

  /** Enlaza una conexión a un asiento. Si lo tenía otra pestaña, esa deja de jugar. @returns {boolean} si ya se ha avisado a todos */
  hub.bind = (room, member, conn) => {
    const previous = member.conn;
    if (previous && previous !== conn) previous.send({ t: S2C.left, code: room.code, reason: 'replaced' });
    member.graceTimer?.cancel();
    Object.assign(member, { graceTimer: null, conn, connected: true, disconnectedAt: null, board: conn.board, formats: conn.formats, sounds: conn.sounds });
    room.activityAt = ctx.now();
    if (hostMissing(room)) room.hostKey = member.key;
    room.savedAt = null;
    if (member.restart === 'away') member.restart = 'back';
    return hub.game.memberBack(room, member) || hub.restart.returned(room);
  };

  /** Suelta lo que tenga AQUÍ esa identidad. Lanza si está jugando. Lo llaman también los otros dos hubs. */
  hub.releaseOwn = (key, { except = null } = {}) => {
    const seat = hub.seats.get(key);
    if (!seat || seat.room === except) return;
    if (isPlaying(seat.room)) throw rtError('already_in_room', 'Ya estás en una partida. Termínala o sal de ella antes de entrar en otra.', 409, { code: seat.room.code, game: BOARD_MODE.id });
    hub.leave(seat.room, seat.member, 'left');
  };
  /** Antes de sentarse: suelta lo que tenga en cualquiera de los tres hubs. */
  hub.releaseSeat = (key, opts) => {
    hub.releaseOwn(key, opts);
    online()?.matchmaking.leave(key, 'left');
    online()?.releaseOwn(key);
    ctx.services.crosswordRooms?.releaseOwn(key);
  };

  /** Sin decir planetas, se sortean entre los que puede usar: tantos como emblemas. Si no tiene bastantes, se dirá que faltan. */
  function withPacks(userId, base, patch = {}) {
    if (patch === null || typeof patch !== 'object' || patch.packs !== undefined) return patch;
    const { emblems = base.emblems } = patch, left = hub.questions.usablePacks(userId), packs = [];
    while (packs.length < emblems && left.length) packs.push(...left.splice(Math.floor(hub.rng() * left.length), 1));
    return { ...patch, packs };
  }
  hub.createRoom = (conn, patch) => {
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'room');
    hub.assertOn();
    const base = defaultConfig(ctx.services.control.effectiveDifficulty(boardDifficulty(user.grade))), { config, problem } = mergeConfig(base, withPacks(user.id, base, patch));
    if (problem) throw errors.validation(problem.message, { field: problem.field });
    hub.questions.assertPacks(user.id, config.packs);
    hub.releaseSeat(conn.key);
    const room = Object.assign(hub.blankRoom({ code: newCode(), config, hostKey: conn.key }), { paceChosen: config.clock > 0 });
    hub.rooms.set(room.code, room);
    const member = addPlayer(room, user, conn.key);
    hub.refreshPacks(room);
    hub.bind(room, member, conn);
    hub.broadcastRoom(room);
    return room;
  };

  /** Entra por el código. Quien ya tenía sitio lo recupera; quien se fue en plena partida ya no puede volver a ella. */
  hub.joinRoom = (conn, code) => {
    const room = hub.rooms.get(code);
    if (!room) throw rtError('room_not_found', 'No hay ninguna sala con ese código. Revisa que esté bien escrito.', 404);
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'room');
    const mine = activePlayers(room).find((player) => player.key === conn.key) ?? null;
    if (!mine) {
      if (room.banned.has(conn.key)) throw rtError('banned', 'Quien manda te ha sacado de esta sala.', 403);
      if (room.phase !== 'lobby') throw rtError('game_in_progress', room.phase === 'finished' ? 'Esa partida ya ha terminado.' : 'Esa partida ya ha empezado.', 409);
      hub.assertOn();
      if (activePlayers(room).length >= BOARD_MODE.maxPlayers) throw rtError('room_full', 'La sala está llena.', 409);
    }
    hub.releaseSeat(conn.key, { except: room });
    const seat = mine ?? addPlayer(room, user, conn.key);
    hub.pace(room);
    if (!hub.bind(room, seat, conn)) hub.broadcastRoom(room);
    return room;
  };

  /** Vuelve a enlazar la conexión con el asiento que ya tenía (reconexión, u otra pestaña). */
  hub.resume = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat) throw rtError('not_in_room', 'No estás en ninguna sala.', 409);
    if (seat.member.conn === conn) return hub.send(conn, hub.views.roomFor(seat.room, seat.member));
    return hub.bind(seat.room, seat.member, conn) || hub.broadcastRoom(seat.room);
  };

  const onlyInLobby = (room) => { if (room.phase !== 'lobby') throw rtError('wrong_phase', 'Eso solo se cambia mientras se espera.'); };
  hub.configure = (room, member, patch) => {
    onlyInLobby(room);
    const { config, problem } = mergeConfig(room.config, patch);
    if (problem) throw errors.validation(problem.message, { field: problem.field });
    if (patch?.packs !== undefined) hub.questions.assertPacks(member.userId, config.packs, { kept: room.config.packs });
    Object.assign(room, { config, activityAt: ctx.now() });
    if (patch?.clock !== undefined) Object.assign(room, { paceChosen: true, clockAuto: false });
    hub.pace(room);
    hub.refreshPacks(room);
    hub.broadcastRoom(room);
  };
  hub.setDifficulty = (room, member, difficulty) => {
    onlyInLobby(room);
    member.difficulty = difficulty;                    // si el profe la tiene apagada, juega con la permitida más cercana (questions.levelOf)
    room.activityAt = ctx.now();
    hub.broadcastRoom(room);
  };

  /**
   * Deja la sala. En espera se borra su ficha; con partida, se queda marcada como `left`: para tener su nombre hasta el final.
   * @param {'left'|'timeout'|'kicked'|'not_allowed'} reason
   */
  hub.leave = (room, member, reason = 'left') => {
    if (room.closed || member.left) return;
    member.graceTimer?.cancel();
    const { conn } = member;
    Object.assign(member, { graceTimer: null, conn: null, connected: false, left: true });
    hub.send(conn, { t: S2C.left, code: room.code, reason });
    if (!hub.sitsElsewhere(member.key)) ctx.services.presence?.setPlaying(member.userId, null);
    if (hub.seats.get(member.key)?.room === room) hub.seats.delete(member.key);
    if (hostMissing(room)) transferHost(room);
    const told = hub.game.memberLeft(room, member);
    if (room.closed) return;
    if (['lobby', 'map'].includes(room.phase) || !room.game) room.players.delete(member.id);
    if (!activePlayers(room).length) { hub.closeRoom(room, 'closed'); return; }
    hub.pace(room);
    if (!told && !hub.restart.returned(room)) hub.broadcastRoom(room);       // quizá era el único al que se esperaba
  };

  hub.kick = (room, playerId) => {
    const target = room.players.get(playerId);
    if (!target || target.left) throw errors.notFound('Ese jugador ya no está en la sala.');
    if (target.key === room.hostKey) throw errors.validation('No puedes echarte a ti.', { field: 'playerId' });
    if (isPlaying(room) && target.connected && !(room.game && hub.game.pawnOf(room, target).away)) throw rtError('wrong_phase', 'En plena partida solo se puede sacar a quien no está.');
    room.banned.add(target.key);
    hub.leave(room, target, 'kicked');
  };

  /** Cierra una sala: avisa a quien quede, suelta los asientos y cancela sus temporizadores. */
  hub.closeRoom = (room, reason) => {
    if (room.closed) return;
    room.closed = true;
    for (const handle of [...room.timers]) handle.cancel();
    for (const member of activePlayers(room)) {
      hub.send(member.conn, { t: S2C.left, code: room.code, reason });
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
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) return;
    const { room, member } = seat;
    Object.assign(member, { conn: null, connected: false, disconnectedAt: ctx.now() });
    waitBack(room, member, Math.max(hub.timings.reconnectGraceMs, room.seatsUntil - ctx.now()));
    if (room.hostKey === member.key) transferHost(room);
    hub.game.memberDropped(room);
    hub.broadcastRoom(room);
  };
  /** El tiempo para volver. Jugando, su ficha se queda y se salta su turno; si no hay partida, deja la sala. Si ya no queda nadie, se cierra. */
  function waitBack(room, member, ms) {
    member.graceTimer = hub.later(ms, () => {
      member.graceTimer = null;
      if (!room.game || !['playing', 'paused'].includes(room.phase)) { hub.leave(room, member, 'timeout'); return; }
      const told = hub.game.memberAway(room, member);
      const others = activePlayers(room);
      if (others.some((other) => other.connected || other.graceTimer)) { if (!told && !hub.restart.returned(room)) hub.broadcastRoom(room); return; }
      hub.game.abandon(room);
      hub.closeRoom(room, 'timeout');
    }, room);
  }
  hub.waitBack = waitBack;

  /** Conexión nueva: si tenía un asiento sin nadie, lo recupera sola. Sin nada que contar, no se manda nada. */
  hub.connected = (conn) => {
    if (hub.closed || conn.userId === null || !conn.board) return;
    hub.restart.tellLost(conn);
    const seat = hub.seats.get(conn.key);
    if (seat && !seat.member.conn?.open) {
      const told = hub.bind(seat.room, seat.member, conn);
      conn.send(hub.views.sessionFor(conn));
      if (!told) hub.broadcastRoom(seat.room);
      return;
    }
    const session = hub.views.sessionFor(conn);
    if (session.room || session.invites.length) conn.send(session);
  };

  // ───────── cambios desde fuera ─────────

  /** El control parental ha cambiado: vale desde ya. */
  hub.permissionChanged = (userId) => {
    const user = ctx.services.users.getById(userId);
    if (!user) return;
    const seat = hub.seats.get(`u${userId}`);
    if (seat && user.onlinePermission === 'off') hub.leave(seat.room, seat.member, 'not_allowed');
    for (const conn of ctx.gateway.connectionsOfUser(userId)) if (conn.board) conn.send(hub.views.sessionFor(conn));
  };
  /** El profe ha tocado los interruptores. Apagado el modo, se cierran las salas en espera; lo que se juega, termina. */
  hub.controlChanged = () => {
    if (hub.closed) return;
    hub.questions.forget();
    const on = hub.isOn();
    for (const room of [...hub.rooms.values()]) {
      if (room.phase !== 'lobby') continue;
      if (on) hub.broadcastRoom(room); else hub.closeRoom(room, 'mode_off');    // encendido: quizá han cambiado las dificultades
    }
  };
  hub.anonymize = (member) => { member.userId = null; member.name = DELETED_PLAYER_NAME; };
  /** Se va a borrar una cuenta: fuera de su sala, y sin nombre ni premio en lo que se esté jugando. */
  hub.forgetUser = (userId) => {
    hub.invites.forgetUser(userId);
    const seat = hub.seats.get(`u${userId}`);
    if (seat) hub.leave(seat.room, seat.member, 'left');
    for (const room of [...hub.rooms.values()]) {
      const gone = [...room.players.values()].filter((player) => player.userId === userId);
      gone.forEach(hub.anonymize);
      if (gone.length) hub.broadcastRoom(room);
    }
  };

  // ───────── consultas y cierre ─────────

  /** Datos públicos de una sala para la pantalla de unirse, o null. Los mismos campos que en las otras salas. */
  hub.roomInfo = (code) => {
    const room = hub.rooms.get(code);
    if (!room) return null;
    const players = activePlayers(room), { maxPlayers } = BOARD_MODE;
    const reason = room.phase === 'finished' ? 'finished' : room.phase !== 'lobby' ? 'in_progress' : players.length >= maxPlayers ? 'full' : null;
    return {
      code: room.code, game: BOARD_MODE.id, mode: BOARD_MODE.id, phase: room.phase, title: null, hostName: players.find((player) => player.key === room.hostKey)?.name ?? null,
      players: players.length, maxPlayers, guestsAllowed: false, joinable: reason === null, reason,
    };
  };
  /** Todo lo que guarda la dirección de una foto o de un audio de las preguntas que se están jugando. */
  hub.questionsInPlay = () => [...hub.rooms.values()].filter((room) => room.game).flatMap(({ game }) => [
    ...Object.values(game.question?.served ?? {}).map(({ q }) => q), ...(game.mini ? [game.mini.state, game.mini.solutions] : []),
  ].filter(Boolean));
  hub.stats = () => ({ rooms: hub.rooms.size, seats: hub.seats.size, invites: hub.invites.size(), timers: hub.timers.size });

  /** Salas en espera que nadie toca, y partidas en las que todos llevan mucho rato descansando. */
  hub.sweep = () => {
    for (const room of [...hub.rooms.values()]) {
      if (ctx.now() - room.activityAt <= hub.timings.lobbyIdleMs || !(room.phase === 'lobby' || (room.phase === 'playing' && room.halted))) continue;
      if (room.game) hub.game.abandon(room);
      hub.closeRoom(room, 'timeout');
    }
  };

  /** Apagado: guarda las salas. El aviso (`server_restarting`) ya lo ha mandado el hub del Trivial, que se cierra antes. */
  hub.close = () => {
    if (hub.closed) return;
    const kept = hub.restart.save([...hub.rooms.values()]);
    for (const room of [...hub.rooms.values()]) {
      if (kept.has(room)) continue;
      if (room.game && isPlaying(room)) hub.game.abandon(room);          // no se ha podido guardar: que al menos cobren lo contestado
      hub.closeRoom(room, 'closed');
    }
    hub.closed = true;
    clearInterval(sweepTimer);
    for (const handle of [...hub.timers]) handle.cancel();
    hub.invites.clear();
    hub.rooms.clear();
    hub.seats.clear();
  };
  hub.recover = () => hub.restart.recover();
  hub.serving = () => hub.restart.serving();

  hub.views = createViews(hub);
  hub.questions = createQuestions(hub);
  hub.prizes = createPrizes(hub);
  hub.invites = createInvites(hub);
  hub.game = createGame(hub);
  hub.restart = createRestart(hub);

  const sweepTimer = setInterval(() => {
    try { hub.sweep(); } catch (err) { ctx.log.error('El Gran Viaje: fallo en el barrido de salas:', err); }
  }, BOARD_TIMINGS.sweepMs);
  sweepTimer.unref();
  return hub;
}
