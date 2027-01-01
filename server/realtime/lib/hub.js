// Centro del juego online: guarda las salas, quién está sentado en cuál y los temporizadores, y
// ofrece las operaciones de sala (crear, unirse, salir, expulsar, reconectar...). El desarrollo de
// la partida está en engine.js, el final en results.js, la cola en matchmaking.js y las
// invitaciones en invites.js; todos comparten este objeto `hub`.
//
// Todo el estado vive en memoria dentro del hub (uno por servidor): nada en variables de módulo. Al apagarse
// ordenadamente, restart.js guarda las salas en la base y las recupera al arrancar (docs/AULA.md §4): lo que se añada a
// una sala o a un jugador tiene que poder ir en un JSON o tratarse allí.
import { leagueFor, levelFromXp } from '../../../shared/constants.js';
import { AVATARS, DEFAULT_EQUIPPED } from '../../../shared/catalog.js';
import { knowsFormat } from '../../../shared/formats.js';
import { errors } from '../../lib/errors.js';
import { normalizeUsername } from '../../lib/profanity.js';
import { createRng, hashSeed } from '../../lib/rng.js';
import { DEFAULT_TIMINGS, mergeTimings, scaledTimings } from './timings.js';
import { DUEL, applyConfigPatch, assertTeacher, defaultRoomConfig, describePacks, modeOf, parseGuestName, rtError } from './config.js';
import { reaches } from './emotes.js';
import { activePlayers, isPlaying, roomSummary, roomView, snapshotFor } from './views.js';
import { createEngine, questionsIn } from './engine.js';
import { createResults } from './results.js';
import { createMatchmaking } from './matchmaking.js';
import { createInvites } from './invites.js';
import { createRestart } from './restart.js';
import { newCode, releaseElsewhere, tournamentPlace } from './shared-seats.js';

const FREE_AVATARS = AVATARS.filter((avatar) => avatar.obtain.type === 'free').map((avatar) => avatar.id);
const BROADCAST_SOON_MS = 150;
const DUEL_OVER = 'duel_over';
const DELETED_PLAYER_NAME = 'Jugador eliminado'; // el mismo texto que usa services/accountData en el historial

const MESSAGES = Object.freeze({
  onlineOff: 'El juego online está desactivado en tu cuenta. Si quieres jugar, pídeselo a un adulto.',
  privateOnly: 'En tu cuenta solo se puede jugar en salas con código.',
  notInRoom: 'No estás en ninguna sala.',
  duelOver: 'Ese duelo ya ha terminado.',
  notHost: 'Eso solo lo puede hacer quien manda en la sala.',
  restarting: 'El juego se está actualizando. Volvemos enseguida.',
});

/**
 * @param {object} ctx contexto del servidor
 */
export function createHub(ctx) {
  const envScale = Number(process.env.ONLINE_TIME_SCALE);
  const hub = {
    ctx,
    timings: Number.isFinite(envScale) && envScale > 0 ? scaledTimings(envScale) : { ...DEFAULT_TIMINGS },
    /** @type {Map<string, object>} código → sala */
    rooms: new Map(),
    /** @type {Map<string, { room: object, member: object }>} identidad ('u7', 'g_ab…') → asiento */
    seats: new Map(),
    timers: new Set(),
    rng: createRng(),
    closed: false,
    /**
     * Lo que el modo torneo pone en sus duelos (docs/TORNEO.md §5.2; tournament-lib/duels.js cambia estas funciones por las suyas). Un duelo es
     * una sala con `room.duel`: { t: código del torneo, id: 'r2d3', timings, view }, que se guarda con ella y solo admite datos de JSON.
     */
    duels: {
      scored(room, round, results) {},      // pregunta corregida, antes de enseñarla: aquí se ponen al día room.duel.view y room.duel.timings
      extra: (room) => null,                // tras la última: otra pregunta (desempate) o null
      finished(room, ended) {},             // 'completed' | 'opponents_left'. Una sola vez por duelo
      sent(room, view) {},                  // lo que se acaba de mandar a la sala, tal como lo ve la pizarra
      view: (room, member) => null,         // el mensaje `room` entero de esa persona, hecho por lista blanca; member null: la pizarra
      waits: (room, player) => true,        // ¿se espera a que conteste?
      plays: (room, player) => true,        // ¿es suya la pregunta que se abre? Si no, la mira: ni contesta, ni se le apunta nada
    },
  };

  /** Llama a un gancho de los duelos. Si falla se apunta y se sigue con `fallback`: un duelo no se queda parado. */
  hub.duel = (hook, fallback, ...args) => {
    try {
      return hub.duels[hook](...args) ?? fallback;
    } catch (err) {
      ctx.log.error(`online: ha fallado «${hook}» en un duelo del torneo:`, err);
      return fallback;
    }
  };

  // ───────── temporizadores ─────────

  /**
   * Programa `fn` dentro de `ms`. Devuelve { cancel(), dueAt }. Un fallo dentro de `fn` se registra
   * y no tumba el servidor. Si se pasa `room`, el temporizador se cancela solo al cerrar la sala.
   */
  hub.later = (ms, fn, room = null) => {
    let timer = null;
    const handle = { dueAt: ctx.now() + ms, cancel() { clearTimeout(timer); hub.timers.delete(handle); room?.timers.delete(handle); } };
    // Con el servidor cerrándose (o la sala ya cerrada) no se programa nada nuevo.
    if (hub.closed || room?.closed) return handle;
    timer = setTimeout(() => {
      hub.timers.delete(handle);
      room?.timers.delete(handle);
      if (hub.closed || room?.closed) return;
      try {
        fn();
      } catch (err) {
        ctx.log.error('online: fallo en un temporizador:', err);
      }
    }, Math.max(0, ms));
    timer.unref(); // el servidor HTTP mantiene vivo el proceso; un temporizador de sala no debe impedir que se apague
    hub.timers.add(handle);
    room?.timers.add(handle);
    return handle;
  };

  hub.setTimings = (patch) => { hub.timings = mergeTimings(hub.timings, patch); return hub.timings; };

  /** Lanza si el servidor se está apagando: las salas ya están guardadas y nada de lo que llegue ahora se quedaría en ellas. */
  hub.assertOpen = () => { if (hub.closed) throw rtError('server_restarting', MESSAGES.restarting, 503); };

  // ───────── permisos ─────────

  /** Usuario fresco de una conexión con cuenta (los permisos pueden cambiar en cualquier momento). */
  hub.freshUser = (conn) => {
    const user = conn.userId === null ? null : ctx.services.users.getById(conn.userId);
    if (conn.userId !== null && !user) throw errors.unauthorized();
    return user;
  };

  /** Lanza si el control parental no deja jugar en salas con código (kind 'room') o en Batalla rápida ('quick'). */
  hub.assertAllowed = (user, kind) => {
    if (!user) return;
    if (user.onlinePermission === 'off') throw rtError('online_off', MESSAGES.onlineOff, 403);
    if (kind === 'quick' && user.onlinePermission !== 'all') throw rtError('online_private_only', MESSAGES.privateOnly, 403);
  };

  /**
   * ¿Puede esta conexión enseñar lo que queda de la partida? Una pestaña abierta con la versión anterior del juego no sabe
   * pintar las preguntas de unir, ordenar y escribir (docs/FORMATOS.md §4) o no sabe reproducir las de sonido
   * (docs/SONIDO.md §3): tiene que recargar antes de entrar. Quien solo las tiene apagadas puede volver a su sitio.
   */
  const canShow = (room, conn) => !isPlaying(room)
    || !room.match.questions.slice(Math.max(0, room.match.index)).flatMap(questionsIn).some((q) => !knowsFormat(conn.formats, q.t) || (!conn.knowsSounds && ctx.services.sounds.has(q)));
  const assertCanShow = (room, conn) => { if (!canShow(room, conn)) throw errors.clientOutdated(); };

  // ───────── envío ─────────

  /** Todos los de una sala: jugadores y, en clase, el profesor. */
  hub.membersOf = (room) => [...room.players.values(), ...(room.host ? [room.host] : [])];

  /** Miembros de una sala con conexión abierta. */
  hub.connectedMembers = (room) => hub.membersOf(room).filter((member) => member.conn?.open);

  /** Envía la instantánea completa a todos los de la sala (cada uno con su `you`). */
  hub.broadcastRoom = (room) => {
    if (room.closed) return;
    if (room.duel) {
      for (const member of hub.connectedMembers(room)) hub.sendSnapshot(room, member);
      hub.tellBoard(room);
      return;
    }
    const shared = roomView(room);
    for (const member of hub.connectedMembers(room)) member.conn.send(snapshotFor(ctx, room, member, shared));
  };

  /** Lo mismo dentro de un momento, para juntar en un solo envío los cambios de toda una clase que vuelve a la vez. */
  hub.broadcastSoon = (room) => {
    room.soonTimer ??= hub.later(BROADCAST_SOON_MS, () => { room.soonTimer = null; hub.broadcastRoom(room); }, room);
  };

  /** Envía un mensaje corto a todos los de la sala. */
  hub.broadcast = (room, msg) => ctx.gateway.broadcast(hub.connectedMembers(room).map((member) => member.conn), msg);
  /** Un emote o una frase de `from`: no le sale a quien no quiere ver los suyos. Quien lo manda no lo nota. */
  hub.broadcastFrom = (room, from, msg) => ctx.gateway.broadcast(hub.connectedMembers(room)
    .filter((member) => reaches(ctx, member, from, room.players.get(msg.with))).map((member) => member.conn), msg);

  /** Preguntas de las partidas en marcha (services/images.js y sounds.js: sus fotos y sonidos no se pueden borrar todavía). */
  hub.questionsInPlay = () => [...hub.rooms.values()].flatMap((room) => room.match?.questions ?? []).flatMap(questionsIn);

  /** Un duelo no usa la instantánea de siempre: la suya la escribe el torneo, y no se manda a una pestaña que no sabe pintarla. */
  const duelView = (room, member) => (member.conn?.tournament ? hub.duel('view', null, room, member) : null);
  hub.sendSnapshot = (room, member) => {
    const view = room.duel ? duelView(room, member) : snapshotFor(ctx, room, member);
    if (view) member.conn?.send(view);
  };

  /** Lo que ve la pizarra de un duelo (en la Gran Final se la manda el torneo). */
  hub.tellBoard = (room) => {
    const view = hub.duel('view', null, room, null);
    if (view) hub.duel('sent', null, room, view);
  };
  /**
   * Alguien ha contestado en un duelo. En la Gran Final contesta toda la clase: solo se dice de los finalistas, que son los que se ven
   * (`finals` en lo que el torneo guarda de la sala). En la Copa Galaxia, igual, de quienes llevan un equipo (`teams`). De los demás, nada: ni quién ni cuántos.
   */
  hub.tellAnswered = (room, player, index) => {
    const { finals, teams } = room.duel.view ?? {};
    if (finals && !finals.some(({ who }) => who.includes(player.id))) return;
    if (teams && !teams.some(({ lead }) => lead === player.id)) return;
    hub.broadcast(room, { t: 'answered', index, playerId: player.id });
    if (finals || teams) hub.tellBoard(room);
  };

  // ───────── salas ─────────

  /** Una sala vacía en fase de espera ('lobby'), sin meterla en el hub. */
  hub.blankRoom = ({ code, mode, config, hostKey = null }) => {
    const now = ctx.now();
    return {
      code, mode, phase: 'lobby', config, packsInfo: [], hostKey, host: null,
      players: new Map(), nextNumber: 1, banned: new Set(), bannedNames: new Set(), locked: false, timers: new Set(),
      createdAt: now, activityAt: now, phaseStartedAt: now, phaseEndsAt: null, phaseDurationMs: null,
      paused: null, timer: null, idleTimer: null, idleEndsAt: null, lingerTimer: null, soonTimer: null, preload: [], preloadSounds: [],
      match: null, results: null, ended: null, reportId: null, teamCount: 0, departures: 0, usedQuestionIds: new Set(), closed: false, closedReason: null,
      // Solo en las recuperadas tras un reinicio (restart.js): la espera a los que vuelven, hasta cuándo se les guarda el sitio y,
      // mientras no vuelva nadie, cuándo se apagó el servidor.
      restart: null, seatsUntil: 0, savedAt: null,
    };
  };

  /** Crea una sala vacía en fase de espera. */
  hub.createRoom = ({ mode, config, hostKey = null }) => {
    const room = hub.blankRoom({ code: newCode(ctx), mode, config, hostKey });
    hub.rooms.set(room.code, room);
    return room;
  };

  hub.refreshPacksInfo = (room, hostUserId) => { room.packsInfo = describePacks(ctx, room.config.packIds, hostUserId); };

  const nameKey = (name) => normalizeUsername(name);
  const nameTaken = (room, name, except = null) => [...room.players.values()].some((player) => player !== except && nameKey(player.name) === nameKey(name));

  function profileOf(user) {
    return {
      userId: user.id, name: user.username, grade: user.grade,
      equipped: { avatar: user.equipped.avatar, frame: user.equipped.frame, title: user.equipped.title, guide: user.equipped.guide },
      level: levelFromXp(user.xp).level, league: leagueFor(user.trophies).id,
    };
  }

  function guestProfile(name) {
    // Avatar gratuito elegido por el nombre: el mismo invitado se ve siempre igual.
    const avatar = FREE_AVATARS[hashSeed(nameKey(name)) % FREE_AVATARS.length];
    return { userId: null, name, grade: null, equipped: { avatar, frame: DEFAULT_EQUIPPED.frame, title: null }, level: null, league: null };
  }

  /** Añade un jugador (persona con cuenta o invitado) a la sala y devuelve su ficha. */
  hub.addPlayer = (room, { key, user = null, guestName = null }) => {
    const profile = user ? profileOf(user) : guestProfile(guestName);
    // Un invitado que se puso el apodo de una cuenta no se lo queda: cuando llega la cuenta de verdad,
    // el que cambia es el invitado («Lucía (2)»), y la cuenta conserva su apodo en el proyector y el informe.
    if (user) {
      for (const guest of [...room.players.values()].filter((player) => player.isGuest && nameKey(player.name) === nameKey(profile.name))) {
        let renamed = `${guest.name} (2)`;
        for (let n = 3; nameTaken(room, renamed, guest); n++) renamed = `${guest.name} (${n})`;
        guest.name = renamed;
      }
    }
    // Si aun así el nombre está cogido (no debería con apodos únicos), se distingue con un número.
    let { name } = profile;
    for (let n = 2; nameTaken(room, name); n++) name = `${profile.name} (${n})`;
    const number = room.nextNumber++;
    const player = {
      role: 'player', id: `p${number}`, number, key, ...profile, name, guestName: user ? null : guestName,
      isGuest: !user,
      formats: 0, sounds: false, knowsSounds: false, // lo que admite su última conexión (hub.bind)
      conn: null, connected: false, disconnectedAt: null, graceTimer: null, restart: null,
      ready: false, team: null, joinedAt: ctx.now(), left: false, leftAt: null, leftOrder: 0,
      ownerKey: null, // invitados: de quién era este sitio (takeSeatBack)
      muted: ctx.services.emotes.hiddenFrom(key),
      ...hub.engine.freshStats(),
    };
    room.players.set(player.id, player);
    hub.seats.set(key, { room, member: player });
    room.activityAt = ctx.now();
    return player;
  };

  /** Asiento de una identidad, o null. */
  hub.seatOfKey = (key) => hub.seats.get(key) ?? null;

  /** Asiento que controla ESTA conexión (la que está enlazada a la sala). Lanza si no tiene. */
  hub.seatOf = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) throw rtError('not_in_room', MESSAGES.notInRoom, 409);
    return seat;
  };

  /** Igual que seatOf pero exigiendo ser el anfitrión (jugador anfitrión en privada, profesor en clase). */
  hub.hostSeatOf = (conn) => {
    const seat = hub.seatOf(conn);
    if (seat.room.hostKey !== conn.key) throw rtError('not_host', MESSAGES.notHost, 403);
    return seat;
  };

  /** De un duelo no se sale: se cierra, y el cliente no lo enseña. Lo que ha pasado lo cuenta el torneo (`to_left`, `to_state`). */
  const goneFrom = (room, reason) => (room.duel ? { t: 'room_closed', code: room.code, reason: DUEL_OVER } : { t: 'room_left', code: room.code, reason });

  /**
   * Enlaza una conexión a un asiento. Si el asiento tenía otra conexión abierta (otra pestaña), la
   * nueva la sustituye: la vieja recibe room_left con reason 'replaced' y deja de jugar.
   * En un duelo, a una conexión que ya estaba muda (la tableta se apagó en el duelo anterior) no se la da por conectada ni se le guarda la
   * pregunta: onMute ya saltó y no volverá a avisar. En cuanto dé señales, `hub.unmuted` la pone como conectada.
   */
  hub.bind = (room, member, conn) => {
    const previous = member.conn;
    if (previous && previous !== conn) {
      previous.data.room = null;
      previous.send(goneFrom(room, 'replaced'));
    }
    member.graceTimer?.cancel();
    member.graceTimer = null;
    member.conn = conn;
    member.formats = conn.formats;
    member.sounds = conn.sounds;
    member.knowsSounds = conn.knowsSounds;
    member.connected = !(room.duel && conn.muted);
    member.disconnectedAt = null;
    conn.data.room = room.code;
    room.activityAt = ctx.now();
    // Una sala privada cuyo anfitrión se cayó sin nadie a quien pasar el mando: lo coge quien llegue.
    if (room.mode === 'private' && member.role === 'player' && hostMissing(room)) room.hostKey = member.key;
    room.savedAt = null;
    if (member.restart === 'away') member.restart = 'back';
    hub.restart.returned(room);
    if (room.duel) hub.engine.afterRosterChange(room); // vuelve a haber a quien esperar
  };

  const hostPlayer = (room) => [...room.players.values()].find((player) => player.key === room.hostKey) ?? null;

  /** ¿Falta quien manda en una sala privada? A quien está volviendo tras una actualización del juego se le guarda el mando. */
  const hostMissing = (room) => {
    const host = hostPlayer(room);
    return !host || host.left || !(host.connected || host.restart === 'away');
  };

  /** Pasa el mando de una sala privada a `target` o, sin él, al primer jugador conectado. */
  hub.transferHost = (room, target = null) => {
    if (room.mode !== 'private') return;
    const next = target ?? activePlayers(room).find((player) => player.connected && player.key !== room.hostKey);
    if (!next) return;
    room.hostKey = next.key;
    if (room.phase === 'lobby') hub.engine.dropSwitchedOff(room); // un paquete apagado solo lo puede usar su autor
  };

  /**
   * Si el asiento es de otra sala que ya no está en juego, se abandona sola; si está jugando, error. En un duelo manda el torneo: no lo suelta
   * nadie, y al propio torneo (`by`) no le estorba.
   */
  hub.releaseOwn = (key, { except = null, by = null } = {}) => {
    const seat = hub.seats.get(key);
    if (!seat || seat.room === except) return;
    if (seat.room.duel) {
      if (by === 'tournaments') return;
      throw rtError('already_in_room', 'Estás en un torneo. Termínalo o sal de él antes de entrar en otra partida.', 409, tournamentPlace(ctx, key, seat.room.duel.t));
    }
    if (isPlaying(seat.room)) {
      throw rtError('already_in_room', 'Ya estás en una partida. Termínala o sal de ella antes de entrar en otra.', 409, { code: seat.room.code });
    }
    hub.leave(seat.room, seat.member, 'left');
  };

  /** Lo mismo en todos los juegos: nadie se sienta aquí mientras juega en otro (crucigramas, tablero, clásicos, torneo), ni al revés (shared-seats.js). */
  hub.releaseSeat = (key, exceptRoom = null) => {
    releaseElsewhere(ctx, key, 'online');
    hub.releaseOwn(key, { except: exceptRoom });
  };

  /** Crea una sala privada o de clase y sienta (o pone al mando) a quien la crea. */
  hub.createHostedRoom = (conn, mode, patch) => {
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'room');
    // Solo una cuenta de profe crea clases (se activa en la zona de adultos). Los alumnos entran con el código sin ella.
    if (mode === 'class') assertTeacher(ctx, user?.id);
    else ctx.services.control.assertMode(mode);
    hub.matchmaking.leave(conn.key, 'left');
    hub.releaseSeat(conn.key);
    const config = applyConfigPatch(ctx, { mode, hostUserId: user.id, current: defaultRoomConfig(ctx, mode), patch: patch ?? {} });
    const room = hub.createRoom({ mode, config, hostKey: conn.key });
    hub.refreshPacksInfo(room, user.id);
    if (mode === 'class') {
      room.host = { role: 'host', id: 'host', key: conn.key, userId: user.id, name: user.username, formats: 0, sounds: false, knowsSounds: false, conn: null, connected: false, disconnectedAt: null, graceTimer: null, restart: null };
      hub.seats.set(conn.key, { room, member: room.host });
      hub.bind(room, room.host, conn);
    } else {
      hub.bind(room, hub.addPlayer(room, { key: conn.key, user }), conn);
    }
    hub.broadcastRoom(room);
    return room;
  };

  function assertJoinable(room, conn) {
    if (room.banned.has(conn.key)) throw rtError('banned', 'Quien manda en la sala te ha sacado.', 403);
    if (room.mode === 'quick') throw rtError('room_not_found', 'No hay ninguna sala con ese código.', 404);
    if (conn.isGuest && room.mode !== 'class') throw rtError('guests_not_allowed', 'Para entrar en esta sala necesitas tu cuenta.', 403);
    if (room.mode === 'private' && room.phase !== 'lobby') throw rtError('game_in_progress', 'Esa partida ya ha empezado.', 409);
    if (room.mode === 'class' && room.phase === 'finished') throw rtError('game_in_progress', 'Esa partida ya ha terminado.', 409);
  }

  /** Invitado que vuelve sin su identidad (otra pestaña, datos borrados): recupera su sitio por el nombre si nadie lo ocupa. */
  function reclaimGuestSeat(room, conn, name) {
    const ghost = [...room.players.values()].find((player) => player.isGuest && nameKey(player.name) === nameKey(name) && !player.conn?.open);
    if (!ghost) return null;
    if (ghost.restart === 'away') ghost.ownerKey ??= ghost.key; // quizá su dueño aún está volviendo tras una actualización
    hub.seats.delete(ghost.key);
    ghost.key = conn.key;
    hub.seats.set(conn.key, { room, member: ghost });
    return ghost;
  }

  /**
   * Tras una actualización todos los invitados están fuera a la vez, y otro ha podido sentarse antes con su nombre: si llega el
   * dueño de verdad, el sitio es suyo (el otro sale de él al enlazarse esta conexión, hub.bind).
   * @returns {boolean} si lo ha recuperado
   */
  function takeSeatBack(conn) {
    if (!conn.isGuest || hub.seats.has(conn.key)) return false;
    for (const room of hub.rooms.values()) {
      const member = [...room.players.values()].find((player) => player.ownerKey === conn.key);
      if (!member) continue;
      hub.seats.delete(member.key);
      Object.assign(member, { key: conn.key, ownerKey: null });
      if (!member.left) hub.seats.set(conn.key, { room, member });
      return !member.left;
    }
    return false;
  }

  /**
   * Entra en una sala por su código. Si la identidad ya tenía sitio en ella (reconexión, otra
   * pestaña o vuelta tras abandonar), lo recupera con su puntuación.
   * @returns {object} la sala
   */
  hub.joinRoom = (conn, code, { name } = {}) => {
    const room = hub.rooms.get(code);
    if (!room || room.duel) throw rtError('room_not_found', 'No hay ninguna sala con ese código. Revisa que esté bien escrito.', 404);
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'room');
    hub.matchmaking.leave(conn.key, 'left');
    hub.releaseSeat(conn.key, room);

    let member = hub.seats.get(conn.key)?.member ?? [...room.players.values()].find((player) => player.key === conn.key) ?? null;
    if (member?.left && room.mode === 'quick') throw rtError('game_in_progress', 'Ya saliste de esa batalla.', 409, { mode: 'quick' });
    if (!member) assertJoinable(room, conn);
    assertCanShow(room, conn);
    if (!member) {
      const guestName = conn.isGuest ? parseGuestName(name) : null;
      // Al invitado expulsado le basta una pestaña nueva (?guest=1) para tener otra identidad: por eso
      // también se veta su nombre en esta sala.
      if (guestName && room.bannedNames.has(nameKey(guestName))) throw rtError('banned', 'Quien manda en la sala te ha sacado.', 403);
      member = guestName ? reclaimGuestSeat(room, conn, guestName) : null;
      if (!member) {
        if (room.locked) throw rtError('room_locked', 'La sala está cerrada: ya no puede entrar nadie más.', 403);
        if (activePlayers(room).length >= modeOf(room.mode).maxPlayers) throw rtError('room_full', 'La sala está llena.', 409);
        if (guestName && nameTaken(room, guestName)) throw rtError('name_taken', 'Ya hay alguien con ese nombre en la sala. Añade una inicial o un número.', 409, { field: 'name' });
        member = hub.addPlayer(room, { key: conn.key, user, guestName });
      }
    }
    if (member.left) {
      member.left = false;
      member.leftAt = null;
      hub.seats.set(conn.key, { room, member });
    }
    hub.bind(room, member, conn);
    if (member.role === 'host') hub.engine.hostReturned(room);
    else if (isPlaying(room)) hub.engine.enrollLatePlayer(room, member);
    if (isPlaying(room)) ctx.services.presence?.setPlaying(member.userId, { mode: room.mode, code: room.code });
    hub.broadcastRoom(room);
    return room;
  };

  // ───────── duelos del modo torneo (docs/TORNEO.md §5.2) ─────────

  /** Sienta en un duelo a alguien del torneo. Lo que tuviera en otra sala (o el duelo anterior, si quedó abierto) se suelta. */
  function seatInDuel(room, { key, user = null, guestName = null, conn = null }) {
    hub.matchmaking.leave(key, 'left');
    const old = hub.seats.get(key);
    if (old) hub.leave(old.room, old.member, 'left');
    const member = hub.addPlayer(room, { key, user, guestName });
    if (conn?.open) hub.bind(room, member, conn);
    return member;
  }

  /**
   * Abre un duelo y lo empieza. Lo llama el torneo, que ya ha elegido a quiénes, las preguntas y la dificultad.
   * @param {object} opts
   * @param {{ t: string, id: string, timings?: object, view?: object }} opts.duel datos de JSON: se guardan con la sala
   * @param {{ seconds: number, emotes?: boolean, packIds?: string[] }} opts.config
   * @param {object[]} opts.questions internas, en su orden. La sala se queda con su copia de la lista: el desempate la alarga
   * @param {number} opts.difficulty
   * @param {{ key: string, user?: object|null, guestName?: string|null, conn?: object|null }[]} opts.people sin `conn`: ahora no está
   * @returns {object} la sala
   */
  hub.openDuel = ({ duel, config, questions, difficulty, people }) => {
    if (!questions.length || !people.length) throw new TypeError('openDuel: faltan preguntas o gente');
    const room = hub.createRoom({
      mode: DUEL,
      config: { packIds: [], difficulty, questionCount: questions.length, powerups: false, teams: false, teamCount: 2, pace: 'auto', emotes: false, title: '', ...config },
    });
    room.duel = duel;
    for (const person of people) seatInDuel(room, person);
    hub.engine.begin(room, questions.slice(), difficulty);
    return room;
  };

  /** Entra en un duelo ya empezado (la Gran Final): juega desde la pregunta siguiente. Quien ya estaba conserva lo suyo. */
  hub.joinDuel = (room, person) => {
    if (!room.duel || room.closed || !isPlaying(room)) throw rtError('wrong_phase', MESSAGES.duelOver);
    const known = [...room.players.values()].find((player) => player.key === person.key && !player.left);
    const member = known ?? seatInDuel(room, person);
    if (known && person.conn?.open) hub.bind(room, known, person.conn);
    hub.sendSnapshot(room, member);
    return member;
  };

  /**
   * Cambia la identidad de quien está en un duelo: ha vuelto desde otro ordenador y el torneo ya le ha reconocido. Con `conn`, la conexión nueva
   * se enlaza en el mismo paso. Sin ella, la anterior se suelta igual (ya no se la encuentra por su clave, y al cerrarse no avisaría a nadie) y
   * la persona cuenta como caída hasta que se llame a bind().
   */
  hub.rekeyDuel = (from, to, conn = null) => {
    const seat = hub.seats.get(from);
    if (!seat?.room.duel || hub.seats.has(to)) return false;
    hub.seats.delete(from);
    const { room, member } = seat;
    member.key = to;
    hub.seats.set(to, seat);
    if (conn?.open) hub.bind(room, member, conn);
    else if (member.conn) {
      member.conn.data.room = null;
      member.conn.send(goneFrom(room, 'replaced'));
      member.conn = null;
      if (member.connected) dropOut(room, member);
    }
    return true;
  };

  /** Un duelo ha terminado, por lo que sea. Se le dice al torneo una sola vez. */
  hub.duelFinished = (room, ended) => {
    if (room.duelOver) return;
    room.duelOver = true;
    hub.duel('finished', null, room, ended);
  };

  /**
   * La conexión no contesta (gateway.onMute): una tableta apagada o un wifi que se va no avisan. En un duelo cuenta como caída, sin cerrar el
   * socket, y en cuanto vuelva a dar señales (onUnmute) está otra vez. Las demás salas siguen como siempre: esperan al cierre.
   */
  hub.muted = (conn) => {
    const { room, member } = duelSeatOf(conn);
    if (!member?.connected) return;
    dropOut(room, member);
    hub.broadcastRoom(room);
  };
  hub.unmuted = (conn) => {
    const { room, member } = duelSeatOf(conn);
    if (!member || member.connected) return;
    Object.assign(member, { connected: true, disconnectedAt: null });
    hub.engine.afterRosterChange(room);
    hub.broadcastRoom(room);
  };
  const duelSeatOf = (conn) => {
    const seat = hub.closed ? null : hub.seats.get(conn.key);
    return seat?.room.duel && seat.member.conn === conn ? seat : {};
  };
  /** Ya no está. La pregunta abierta le espera un momento; si no vuelve, deja de contar para «han contestado todos». */
  function dropOut(room, member) {
    member.connected = false;
    member.disconnectedAt = ctx.now();
    hub.later(hub.timings.disconnectHoldMs + 20, () => hub.engine.afterRosterChange(room), room); // justo después de que deje de contar
  }

  /** Vuelve a enlazar la conexión con el asiento que ya tenía esta identidad (reconexión). */
  hub.resume = (conn) => {
    const seat = hub.seats.get(conn.key);
    if (!seat) throw rtError('not_in_room', MESSAGES.notInRoom, 409);
    // Ya era su conexión: solo quiere la instantánea otra vez; a los demás no les cambia nada.
    if (seat.member.conn === conn) {
      hub.sendSnapshot(seat.room, seat.member);
      return seat.room;
    }
    assertCanShow(seat.room, conn);
    hub.bind(seat.room, seat.member, conn);
    if (seat.member.role === 'host') hub.engine.hostReturned(seat.room);
    hub.broadcastRoom(seat.room);
    return seat.room;
  };

  /** Quita del todo a un jugador de la sala (sin dejar rastro en la clasificación). */
  function dropPlayer(room, player) {
    player.graceTimer?.cancel();
    room.players.delete(player.id);
    if (hub.seats.get(player.key)?.room === room) hub.seats.delete(player.key);
  }

  function detach(room, member, reason) {
    member.graceTimer?.cancel();
    member.graceTimer = null;
    const { conn } = member;
    member.conn = null;
    member.connected = false;
    if (conn) {
      conn.data.room = null;
      conn.send(goneFrom(room, reason));
    }
    if (!room.duel) ctx.services.presence?.donePlaying(member.userId, room.code); // en un torneo, la presencia la pone él
  }

  /** ¿Queda alguien (conectado o con tiempo para volver) en la sala? */
  const anyoneLeft = (room) => activePlayers(room).length > 0 || Boolean(room.host);

  /** Tras irse alguien: cerrar la sala vacía, terminar si no quedan rivales o seguir jugando. */
  function afterDeparture(room) {
    if (room.closed) return;
    if (!anyoneLeft(room)) return room.duel && isPlaying(room) ? hub.results.finish(room, 'opponents_left') : hub.closeRoom(room, 'empty');
    if (room.mode === 'private' && hostMissing(room)) hub.transferHost(room);
    if (isPlaying(room) && room.mode !== 'class' && !room.duel && activePlayers(room).length < 2) return hub.results.finish(room, 'opponents_left');
    hub.restart.returned(room); // quizá era el único al que se esperaba
    hub.engine.afterRosterChange(room);
    return hub.broadcastRoom(room);
  }

  /**
   * Un miembro deja la sala. En plena partida su ficha se conserva marcada como `left` (cuenta para
   * la clasificación; en Batalla rápida pierde como último). En espera o al terminar, se borra.
   * @param {'left'|'timeout'|'kicked'|'not_allowed'} reason
   */
  hub.leave = (room, member, reason = 'left') => {
    if (room.closed) return;
    if (member.role === 'host') return hub.engine.hostLeft(room, reason);
    detach(room, member, reason);
    if (isPlaying(room) && reason !== 'kicked') {
      member.left = true;
      member.leftAt = ctx.now();
      member.leftOrder = ++room.departures;
      hub.seats.delete(member.key);
      if (room.mode === 'quick') hub.results.penalizeLeaver(room, member);
    } else {
      // Expulsado en plena partida: fuera de la clasificación y, con él, sus respuestas del informe.
      if (isPlaying(room) && reason === 'kicked') hub.engine.forgetPlayer(room, member.id);
      dropPlayer(room, member);
    }
    return afterDeparture(room);
  };

  /**
   * El anfitrión expulsa a un jugador: no puede volver a entrar en esa sala, ni con su identidad ni
   * (como invitado) con su nombre. No se veta la IP: en un colegio toda la clase comparte la misma.
   */
  hub.kick = (room, playerId) => {
    const target = room.players.get(playerId);
    if (!target || target.left) throw errors.notFound('Ese jugador ya no está en la sala.');
    if (target.key === room.hostKey) throw errors.validation('No puedes expulsarte a ti mismo.');
    room.banned.add(target.key);
    for (const name of [target.name, target.guestName]) if (name) room.bannedNames.add(nameKey(name));
    target.conn?.send({ t: 'kicked', code: room.code });
    hub.leave(room, target, 'kicked');
  };

  /**
   * El anfitrión cierra (o abre) la sala a gente nueva. Quien ya tiene sitio (también quien se cayó
   * o salió y vuelve con su identidad o, si es invitado, con su nombre) puede seguir entrando.
   */
  hub.setLocked = (room, locked) => {
    room.locked = locked;
    room.activityAt = ctx.now();
    hub.broadcastRoom(room);
  };

  /** Una conexión enlazada a una sala se ha cerrado: empieza el tiempo de gracia para volver. */
  hub.disconnected = (conn) => {
    if (hub.closed) return undefined;
    hub.matchmaking.dropConnection(conn);
    const seat = hub.seats.get(conn.key);
    if (!seat || seat.member.conn !== conn) return undefined;
    const { room, member } = seat;
    member.conn = null;
    if (room.duel) { // su sitio no caduca: es del torneo
      if (member.connected) dropOut(room, member);
      return hub.broadcastRoom(room);
    }
    member.connected = false;
    member.disconnectedAt = ctx.now();
    if (member.role === 'host') return hub.engine.hostDisconnected(room);
    member.graceTimer = hub.later(Math.max(hub.timings.reconnectGraceMs, room.seatsUntil - ctx.now()), () => hub.leave(room, member, 'timeout'), room);
    if (room.mode === 'private' && room.hostKey === member.key) hub.transferHost(room);
    // La pregunta abierta le espera un momento; si no vuelve, deja de contar para «han contestado todos».
    hub.later(hub.timings.disconnectHoldMs, () => hub.engine.afterRosterChange(room), room);
    return hub.broadcastRoom(room);
  };

  /**
   * El control parental (o la cuenta de profe) ha cambiado (services/adults): el permiso nuevo vale desde
   * ya, no desde la próxima vez. Sin permiso para Batalla rápida sale de la cola; con el online apagado sale también
   * de su sala. Sus conexiones reciben un `session` nuevo para que el cliente actualice los botones.
   */
  hub.permissionChanged = (userId) => {
    const user = ctx.services.users.getById(userId);
    if (!user) return;
    const key = `u${userId}`;
    if (user.onlinePermission !== 'all') hub.matchmaking.leave(key, 'not_allowed');
    const seat = hub.seats.get(key);
    if (seat && user.onlinePermission === 'off') hub.leave(seat.room, seat.member, 'not_allowed');
    for (const conn of ctx.gateway.connectionsOfUser(userId)) conn.send(hub.sessionFor(conn));
    ctx.services.crosswordRooms?.permissionChanged(userId);
    ctx.services.boardRooms?.permissionChanged(userId);
    ctx.services.tableRooms?.permissionChanged(userId);
    ctx.services.tournaments?.permissionChanged(userId);
    ctx.services.chessTournaments?.permissionChanged(userId);
    ctx.services.royaleLinea?.permissionChanged(userId);
  };

  /**
   * El profe ha encendido o apagado algo (services/control). Lo que ya se juega termina como empezó; lo que está
   * esperando se adapta: sin Batalla rápida se vacía la cola, sin salas privadas se cierran las que no han empezado
   * (las terminadas siguen a la vista, sin revancha) y en las demás se quitan los planetas y la dificultad apagados.
   */
  hub.controlChanged = () => {
    const { control } = ctx.services;
    if (!control.isModeOn('quick')) hub.matchmaking.leaveAll('mode_off');
    for (const room of [...hub.rooms.values()]) {
      if (room.phase !== 'lobby' || room.mode === 'quick') continue;
      if (room.mode === 'private' && !control.isModeOn('private')) hub.closeRoom(room, 'mode_off');
      else if (hub.engine.dropSwitchedOff(room)) hub.broadcastRoom(room);
    }
  };

  /** La ficha de una cuenta borrada: sin cuenta que premiar ni nombre que enseñar. */
  hub.anonymize = (member) => {
    member.userId = null;
    member.name = DELETED_PLAYER_NAME;
  };

  /**
   * La cuenta de un jugador va a borrarse (services/accountData): sale de la cola y de su sala como
   * si se hubiera ido, y su ficha en la partida en curso queda anónima para que el final de la
   * partida no intente premiar ni apuntar en el historial a alguien que ya no existe.
   * Hay que llamarlo ANTES de borrar al usuario de la base de datos.
   */
  hub.forgetUser = (userId) => {
    const key = `u${userId}`;
    hub.matchmaking.leave(key);
    const seat = hub.seats.get(key);
    if (seat) hub.leave(seat.room, seat.member, 'left');
    for (const room of [...hub.rooms.values()]) {
      const gone = [...room.players.values()].filter((player) => player.userId === userId);
      gone.forEach(hub.anonymize);
      if (gone.length && !room.closed) hub.broadcastRoom(room);
    }
  };

  /** Cierra una sala: avisa a todos, suelta sus asientos y cancela sus temporizadores. */
  hub.closeRoom = (room, reason) => {
    if (room.closed) return;
    // Una clase que se cierra a medias (pausa larguísima, o no se pudo recuperar tras un reinicio) con algo ya jugado
    // termina antes como si el profesor la hubiera acabado: así no se pierden el informe ni el
    // historial y las recompensas de los alumnos.
    if (room.mode === 'class' && room.host && isPlaying(room) && room.match?.history.some((entry) => !entry.skipped)) hub.engine.end(room, 'ended_by_host');
    hub.results.persistAbandoned(room);
    if (room.duel) hub.duelFinished(room, 'opponents_left');
    if (room.closed) return; // lo ha cerrado el propio torneo al enterarse
    room.closed = true;
    room.closedReason = reason;
    for (const handle of [...room.timers]) handle.cancel();
    for (const member of hub.membersOf(room)) {
      if (member.conn) {
        member.conn.data.room = null;
        member.conn.send(room.duel ? goneFrom(room, reason) : { t: 'room_closed', code: room.code, reason });
      }
      member.conn = null;
      if (hub.seats.get(member.key)?.room === room) hub.seats.delete(member.key);
      if (!room.duel) ctx.services.presence?.donePlaying(member.userId, room.code);
    }
    hub.rooms.delete(room.code);
    room.phase = 'closed';
  };

  /**
   * Barrido periódico: salas olvidadas en espera, terminadas hace mucho o pausadas sin fin. Una pausa
   * se mide desde que empezó (no desde el último cambio de fase) y aguanta `pausedIdleMs` (3 h): una
   * clase en pausa durante el recreo sigue ahí al volver.
   */
  hub.sweep = () => {
    const now = ctx.now();
    for (const room of [...hub.rooms.values()]) {
      if (room.duel) continue; // los abre y los cierra el torneo
      let since = room.activityAt;
      let limit = hub.timings.lobbyIdleMs;
      if (room.phase === 'finished') limit = room.mode === 'quick' ? hub.timings.quickLingerMs : hub.timings.finishedLingerMs;
      else if (room.paused) {
        since = Math.max(room.activityAt, room.paused.at);
        limit = hub.timings.pausedIdleMs;
      }
      if ((room.phase === 'lobby' || room.phase === 'finished' || room.paused) && now - since > limit) hub.closeRoom(room, 'idle');
    }
  };

  // ───────── estado de sesión ─────────

  /** Mensaje `session`: lo que el cliente necesita saber nada más conectar. */
  hub.sessionFor = (conn) => {
    const seat = hub.seats.get(conn.key);
    const user = conn.userId === null ? null : ctx.services.users.getById(conn.userId);
    const summary = seat && (seat.room.duel ? { code: seat.room.code, mode: seat.room.mode, phase: seat.room.phase, tournament: seat.room.duel.t } : roomSummary(seat.room));
    return {
      t: 'session',
      now: ctx.now(),
      onlinePermission: user?.onlinePermission ?? null,
      canQuick: user?.onlinePermission === 'all',
      canRooms: user ? user.onlinePermission !== 'off' : true,
      canClass: Boolean(user?.isTeacher) && user.onlinePermission !== 'off',
      room: seat && (!seat.room.duel || conn.tournament) ? { ...summary, role: seat.member.role, here: seat.member.conn === conn } : null,
      queue: hub.matchmaking.statusOf(conn.key),
      invites: conn.userId === null ? [] : hub.invites.pendingFor(conn.userId),
    };
  };

  /**
   * Conexión nueva: si esta identidad tenía un asiento sin conexión (se cayó la red, recargó la
   * página), lo recupera sola y recibe `session` y la instantánea de la sala. Si no, solo recibe
   * `session` cuando hay algo que contar (sala en otra pestaña, cola o invitaciones pendientes).
   */
  hub.connected = (conn) => {
    if (hub.closed) return;
    hub.matchmaking.rejoin(conn);
    hub.restart.tellLost(conn);
    const takenBack = takeSeatBack(conn);
    const seat = hub.seats.get(conn.key);
    if (seat?.room.duel) return; // quien vuelve a un torneo entra por él, que enlaza también su duelo
    if (seat && (takenBack || !seat.member.conn?.open)) {
      if (!canShow(seat.room, conn)) { // su sitio le espera lo de siempre: si recarga a tiempo, lo recupera
        const { code, message, details } = errors.clientOutdated();
        conn.send(hub.sessionFor(conn));
        conn.send({ t: 'error', code, message, re: null, details });
        return;
      }
      const { room, member } = seat;
      const wholeClass = room.mode === 'class' && member.restart === 'away';
      hub.bind(room, member, conn);
      if (member.role === 'host') hub.engine.hostReturned(room);
      conn.send(hub.sessionFor(conn));
      if (!wholeClass) {
        hub.broadcastRoom(room);
        return;
      }
      // Vuelven 40 a la vez: cada uno ve la suya ya, y los demás se enteran juntos (si no, 40 × 40 instantáneas en un segundo).
      hub.sendSnapshot(room, member);
      hub.broadcastSoon(room);
      return;
    }
    // Sin nada pendiente no se envía nada por iniciativa propia (el WebSocket también lo usan otras
    // pantallas del juego); el cliente pide su sesión con `session_get` cuando la necesita.
    const session = hub.sessionFor(conn);
    if (session.room || session.queue || session.invites.length) conn.send(session);
  };

  // ───────── consultas ─────────

  /** Datos públicos de una sala para la pantalla «unirse» (REST), o null si no existe. */
  hub.roomInfo = (code) => {
    const room = hub.rooms.get(code);
    if (!room || room.mode === 'quick' || room.duel) return null;
    const max = modeOf(room.mode).maxPlayers;
    const count = activePlayers(room).length;
    // 'locked': el anfitrión ha cerrado la entrada. Quien ya tenía sitio puede volver igualmente (por WebSocket,
    // con su identidad; o el invitado sin ella, con su mismo nombre): el cliente lo comprueba antes de rendirse.
    const reason = room.phase === 'finished' ? 'finished'
      : room.mode === 'private' && room.phase !== 'lobby' ? 'in_progress'
        : room.locked ? 'locked'
          : count >= max ? 'full' : null;
    return {
      code: room.code, mode: room.mode, phase: room.phase, title: room.config.title,
      hostName: room.host?.name ?? hostPlayer(room)?.name ?? null,
      players: count, maxPlayers: max, guestsAllowed: room.mode === 'class', joinable: reason === null, reason,
    };
  };

  hub.stats = () => {
    const byMode = { quick: 0, private: 0, class: 0 };
    let players = 0;
    let duels = 0; // los del torneo van aparte, y solo salen si los hay
    for (const room of hub.rooms.values()) {
      if (room.duel) { duels++; continue; }
      byMode[room.mode]++;
      players += activePlayers(room).length;
    }
    return { rooms: hub.rooms.size - duels, byMode, ...(duels > 0 && { duels }), players, seats: hub.seats.size, queue: hub.matchmaking.size(), invites: hub.invites.size(), timers: hub.timers.size };
  };

  /**
   * Cierre del servidor: guarda las salas para el próximo arranque y avisa a todos los conectados de que es una
   * actualización. Nadie sale de su sala. Las que no se hayan podido guardar se cierran y cobran ya.
   */
  hub.close = () => {
    if (hub.closed) return;
    const kept = hub.restart.save();
    for (const room of [...hub.rooms.values()]) if (!kept.has(room)) hub.closeRoom(room, 'server_closing');
    for (const conn of ctx.gateway.connections()) {
      const seat = hub.seats.get(conn.key);
      const code = seat?.member.conn === conn ? seat.room.code : null;
      conn.send({ t: 'server_restarting', now: ctx.now(), code, queue: hub.matchmaking.holds(conn) });
    }
    hub.closed = true;
    clearInterval(sweepTimer);
    for (const handle of [...hub.timers]) handle.cancel();
    hub.matchmaking.clear();
    hub.invites.clear();
    hub.rooms.clear();
    hub.seats.clear();
  };

  /** Antes de escuchar: recupera las salas que guardó el apagado anterior. */
  hub.recover = () => hub.restart.recover();
  /** El servidor ya escucha: empieza a contar el tiempo para volver a ellas. */
  hub.serving = () => hub.restart.serving();

  hub.engine = createEngine(hub);
  hub.results = createResults(hub);
  hub.matchmaking = createMatchmaking(hub);
  hub.invites = createInvites(hub);
  hub.restart = createRestart(hub);

  const sweepTimer = setInterval(() => {
    try { hub.sweep(); } catch (err) { ctx.log.error('online: fallo en el barrido de salas:', err); }
  }, DEFAULT_TIMINGS.sweepMs);
  sweepTimer.unref();

  return hub;
}
